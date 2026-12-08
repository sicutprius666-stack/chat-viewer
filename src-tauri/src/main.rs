#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod db;
mod parser;
mod parser_whatsapp;

use db::{ChatRow, Db, MessageRow};
use rusqlite::params;
use std::path::PathBuf;
use tauri::State;

#[derive(serde::Serialize)]
struct ImportResult {
    chat_id: i64,
    imported: usize,
    source_type: String,
    is_group: bool,
}

#[tauri::command]
fn import_archive(json_path: String, db: State<Db>) -> Result<ImportResult, String> {
    let path = PathBuf::from(&json_path);
    let parsed = parser::parse_export(&path).map_err(|e| e.to_string())?;

    let mut conn = db.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64;

    let is_group_int: i64 = if parsed.is_group { 1 } else { 0 };
    tx.execute(
        "INSERT INTO chats (name, source_type, is_group, source_path, created_at) VALUES (?1, 'tg', ?2, ?3, ?4)",
        params![parsed.name, is_group_int, json_path, now],
    )
    .map_err(|e| e.to_string())?;
    let chat_id = tx.last_insert_rowid();

    let count = parsed.messages.len();
    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO messages (chat_id, tg_id, direction, sender_name, sender_id, forwarded_from, text, media_type, media_path, date)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            )
            .map_err(|e| e.to_string())?;
        for m in &parsed.messages {
            stmt.execute(params![
                chat_id,
                m.tg_id,
                m.direction,
                m.sender_name,
                m.sender_id,
                m.forwarded_from,
                m.text,
                m.media_type,
                m.media_path,
                m.date
            ])
            .map_err(|e| e.to_string())?;
        }
    }

    tx.commit().map_err(|e| e.to_string())?;

    Ok(ImportResult {
        chat_id,
        imported: count,
        source_type: "tg".to_string(),
        is_group: parsed.is_group,
    })
}

#[tauri::command]
fn import_whatsapp(txt_path: String, db: State<Db>) -> Result<ImportResult, String> {
    let path = PathBuf::from(&txt_path);
    let media_dir = path.parent().map(|p| p.to_path_buf());

    let parsed = parser_whatsapp::parse_export(&path, media_dir.as_deref())
        .map_err(|e| e.to_string())?;

    let mut conn = db.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap()
        .as_secs() as i64;

    tx.execute(
        "INSERT INTO chats (name, source_type, is_group, source_path, created_at) VALUES (?1, 'wa', 0, ?2, ?3)",
        params![parsed.name, txt_path, now],
    )
    .map_err(|e| e.to_string())?;
    let chat_id = tx.last_insert_rowid();

    let count = parsed.messages.len();
    {
        let mut stmt = tx
            .prepare(
                "INSERT INTO messages (chat_id, direction, sender_name, forwarded_from, text, media_type, media_path, date)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            )
            .map_err(|e| e.to_string())?;
        for m in &parsed.messages {
            stmt.execute(params![
                chat_id,
                m.direction,
                m.sender_name,
                m.forwarded_from,
                m.text,
                m.media_type,
                m.media_path,
                m.date
            ])
            .map_err(|e| e.to_string())?;
        }
    }

    tx.commit().map_err(|e| e.to_string())?;

    Ok(ImportResult {
        chat_id,
        imported: count,
        source_type: "wa".to_string(),
        is_group: false,
    })
}

#[tauri::command]
fn list_chats(db: State<Db>) -> Result<Vec<ChatRow>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    db::list_chats(&conn).map_err(|e| e.to_string())
}

#[tauri::command]
fn list_messages(
    chat_id: i64,
    before_id: Option<i64>,
    limit: i64,
    db: State<Db>,
) -> Result<Vec<MessageRow>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    db::list_messages(&conn, chat_id, before_id, limit).map_err(|e| e.to_string())
}

#[tauri::command]
fn search_messages(
    query: String,
    chat_id: Option<i64>,
    db: State<Db>,
) -> Result<Vec<MessageRow>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    db::search_messages(&conn, &query, chat_id, 200).map_err(|e| e.to_string())
}

#[tauri::command]
fn archive_page(chat_id:i64, anchor:i64, newer:bool, db:State<Db>) -> Result<Vec<MessageRow>,String> {
    let conn=db.0.lock().map_err(|e|e.to_string())?;
    db::archive_page(&conn,chat_id,anchor,newer).map_err(|e|e.to_string())
}
#[tauri::command]
fn archive_find(chat_id:i64, query:String, start:Option<i64>, end:Option<i64>, db:State<Db>) -> Result<Vec<i64>,String> {
    let conn=db.0.lock().map_err(|e|e.to_string())?;
    db::archive_find(&conn,chat_id,&query,start,end).map_err(|e|e.to_string())
}

#[tauri::command]
fn shared_media(chat_id:i64, kind:String, query:String, sender:String, start:Option<i64>, end:Option<i64>, before:Option<i64>, db:State<Db>) -> Result<Vec<MessageRow>,String> {
    let conn=db.0.lock().map_err(|e|e.to_string())?;
    let mut stmt=conn.prepare("SELECT id,direction,sender_name,forwarded_from,text,media_type,media_path,date FROM messages WHERE chat_id=?1 AND deleted=0 AND (?2 IS NULL OR id<?2) AND (?3 IS NULL OR date>=?3) AND (?4 IS NULL OR date<?4) AND (?5='' OR sender_id=?5 OR (sender_id IS NULL AND sender_name=?5)) AND (CASE ?6 WHEN 'media' THEN media_type IN ('photo','video','animation') WHEN 'voice' THEN media_type IN ('voice','video_note') WHEN 'audio' THEN media_type='audio' WHEN 'links' THEN lower(COALESCE(text,'')) LIKE '%http%' OR lower(COALESCE(text,'')) LIKE '%www.%' WHEN 'files' THEN media_path IS NOT NULL AND COALESCE(media_type,'') NOT IN ('photo','video','animation','voice','video_note','audio','sticker') ELSE media_type='sticker' END) AND (?7='' OR instr(lower(COALESCE(media_path,'')),lower(?7))>0 OR instr(lower(COALESCE(text,'')),lower(?7))>0) ORDER BY id DESC LIMIT 60").map_err(|e|e.to_string())?;
    let rows=stmt.query_map(params![chat_id,before,start,end,sender,kind,query], |r| Ok(MessageRow{id:r.get(0)?,direction:r.get(1)?,sender_name:r.get(2)?,forwarded_from:r.get(3)?,text:r.get(4)?,media_type:r.get(5)?,media_path:r.get(6)?,date:r.get(7)?})).map_err(|e|e.to_string())?;
    rows.collect::<Result<Vec<_>,_>>().map_err(|e|e.to_string())
}

#[tauri::command]
fn delete_message(message_id: i64, db: State<Db>) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    db::delete_message(&conn, message_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn delete_chat(chat_id: i64, db: State<Db>) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    db::delete_chat(&conn, chat_id).map_err(|e| e.to_string())
}

#[tauri::command]
fn set_my_user_id(chat_id: i64, my_user_id: String, db: State<Db>) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    db::set_my_user_id(&conn, chat_id, &my_user_id).map_err(|e| e.to_string())
}

#[derive(serde::Serialize)]
struct Participant { id: String, name: String }

#[tauri::command]
fn chat_participants(chat_id: i64, db: State<Db>) -> Result<Vec<Participant>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn.prepare("SELECT sender_id, COALESCE(MAX(NULLIF(sender_name,'')), sender_id) FROM messages WHERE chat_id=?1 AND deleted=0 AND sender_id IS NOT NULL AND sender_id<>'' GROUP BY sender_id ORDER BY 2,1").map_err(|e| e.to_string())?;
    let rows = stmt.query_map(params![chat_id], |r| Ok(Participant { id:r.get(0)?, name:r.get(1)? })).map_err(|e| e.to_string())?;
    rows.collect::<rusqlite::Result<Vec<_>>>().map_err(|e| e.to_string())
}

#[tauri::command]
fn save_chat_settings(chat_id: i64, name: String, my_user_id: Option<String>, db: State<Db>) -> Result<(), String> {
    if name.trim().is_empty() { return Err("Empty chat name".into()); }
    let mut conn = db.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;
    if let Some(ref id) = my_user_id {
        let count: i64 = tx.query_row("SELECT COUNT(*) FROM messages WHERE chat_id=?1 AND sender_id=?2 AND deleted=0", params![chat_id,id], |r| r.get(0)).map_err(|e| e.to_string())?;
        if count == 0 { return Err("Unknown participant".into()); }
        db::set_my_user_id(&tx, chat_id, id).map_err(|e| e.to_string())?;
    }
    tx.execute("UPDATE chats SET name=?1 WHERE id=?2", params![name.trim(),chat_id]).map_err(|e| e.to_string())?;
    tx.commit().map_err(|e| e.to_string())
}

/// Reads and decompresses a Telegram `.tgs` sticker file, returning the
/// inner Lottie JSON so the frontend can render it via lottie-web.
#[tauri::command]
fn read_tgs(path: String) -> Result<String, String> {
    use std::io::Read;
    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
    // .tgs is gzip-compressed Lottie JSON
    let mut decoder = flate2::read::GzDecoder::new(&bytes[..]);
    let mut out = String::new();
    decoder
        .read_to_string(&mut out)
        .map_err(|e| format!("gunzip failed: {}", e))?;
    Ok(out)
}

fn main() {
    let conn = db::open_db();

    tauri::Builder::default()
        .manage(Db(std::sync::Mutex::new(conn)))
        .invoke_handler(tauri::generate_handler![
            import_archive,
            import_whatsapp,
            list_chats,
            list_messages,
            search_messages,
            archive_page,
            archive_find,
            shared_media,
            delete_message,
            delete_chat,
            set_my_user_id,
            chat_participants,
            save_chat_settings,
            read_tgs
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
