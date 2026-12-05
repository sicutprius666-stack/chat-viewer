use rusqlite::{params, Connection};
use serde::Serialize;
use std::path::PathBuf;
use std::sync::Mutex;

pub struct Db(pub Mutex<Connection>);

#[derive(Serialize, Clone)]
pub struct ChatRow {
    pub id: i64,
    pub name: String,
    pub source_type: String, // "tg" | "wa"
    pub is_group: bool,
    pub my_user_id: Option<String>,
    pub last_preview: String,
    pub last_ts: i64,
    pub message_count: i64,
}

#[derive(Serialize, Clone)]
pub struct MessageRow {
    pub id: i64,
    pub direction: String, // "in" | "out"
    pub sender_name: Option<String>,
    pub forwarded_from: Option<String>,
    pub text: Option<String>,
    pub media_type: Option<String>,
    pub media_path: Option<String>,
    pub date: i64,
}

pub fn data_dir() -> PathBuf {
    let mut dir = dirs::data_local_dir().unwrap_or_else(std::env::temp_dir);
    dir.push("chat-viewer");
    std::fs::create_dir_all(&dir).ok();
    dir
}

pub fn open_db() -> Connection {
    let mut path = data_dir();
    path.push("archive.sqlite3");
    let conn = Connection::open(path).expect("failed to open sqlite db");
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS chats (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            source_type TEXT NOT NULL DEFAULT 'tg',
            is_group INTEGER NOT NULL DEFAULT 0,
            my_user_id TEXT,
            source_path TEXT,
            created_at INTEGER
        );
        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            chat_id INTEGER NOT NULL,
            tg_id INTEGER,
            direction TEXT NOT NULL,
            sender_name TEXT,
            sender_id TEXT,
            forwarded_from TEXT,
            text TEXT,
            media_type TEXT,
            media_path TEXT,
            date INTEGER NOT NULL,
            deleted INTEGER NOT NULL DEFAULT 0,
            FOREIGN KEY(chat_id) REFERENCES chats(id)
        );
        CREATE INDEX IF NOT EXISTS idx_messages_chat_date ON messages(chat_id, date);
        CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages(chat_id, id);
        CREATE INDEX IF NOT EXISTS idx_messages_text ON messages(text);
        ",
    )
    .expect("failed to init schema");

    // Light migrations for existing DBs created by previous versions.
    let _ = conn.execute("ALTER TABLE chats ADD COLUMN source_type TEXT NOT NULL DEFAULT 'tg'", []);
    let _ = conn.execute("ALTER TABLE chats ADD COLUMN is_group INTEGER NOT NULL DEFAULT 0", []);
    let _ = conn.execute("ALTER TABLE chats ADD COLUMN my_user_id TEXT", []);
    let _ = conn.execute("ALTER TABLE messages ADD COLUMN sender_name TEXT", []);
    let _ = conn.execute("ALTER TABLE messages ADD COLUMN sender_id TEXT", []);
    let _ = conn.execute("ALTER TABLE messages ADD COLUMN forwarded_from TEXT", []);
    conn
}

pub fn list_chats(conn: &Connection) -> rusqlite::Result<Vec<ChatRow>> {
    let mut stmt = conn.prepare(
        "SELECT c.id, c.name, c.source_type, COALESCE(c.is_group, 0), c.my_user_id,
                COALESCE((SELECT text FROM messages m WHERE m.chat_id = c.id AND m.deleted = 0 AND m.text IS NOT NULL AND m.text != '' ORDER BY date DESC LIMIT 1),
                         COALESCE((SELECT media_type FROM messages m WHERE m.chat_id = c.id AND m.deleted = 0 ORDER BY date DESC LIMIT 1), '')),
                COALESCE((SELECT date FROM messages m WHERE m.chat_id = c.id AND m.deleted = 0 ORDER BY date DESC LIMIT 1), c.created_at),
                (SELECT COUNT(*) FROM messages m WHERE m.chat_id = c.id AND m.deleted = 0)
         FROM chats c
         ORDER BY 4 DESC",
    )?;
    let rows = stmt.query_map([], |row| {
        Ok(ChatRow {
            id: row.get(0)?,
            name: row.get(1)?,
            source_type: row.get(2)?,
            is_group: row.get::<_, i64>(3)? != 0,
            my_user_id: row.get(4)?,
            last_preview: row.get(5)?,
            last_ts: row.get(6)?,
            message_count: row.get(7)?,
        })
    })?;
    rows.collect()
}

pub fn list_messages(
    conn: &Connection,
    chat_id: i64,
    before_id: Option<i64>,
    limit: i64,
) -> rusqlite::Result<Vec<MessageRow>> {
    let mut stmt = conn.prepare(
        "SELECT id, direction, sender_name, forwarded_from, text, media_type, media_path, date
         FROM messages
         WHERE chat_id = ?1 AND deleted = 0 AND (?2 IS NULL OR id < ?2)
         ORDER BY id DESC
         LIMIT ?3",
    )?;
    let rows = stmt.query_map(params![chat_id, before_id, limit], |row| {
        Ok(MessageRow {
            id: row.get(0)?,
            direction: row.get(1)?,
            sender_name: row.get(2)?,
            forwarded_from: row.get(3)?,
            text: row.get(4)?,
            media_type: row.get(5)?,
            media_path: row.get(6)?,
            date: row.get(7)?,
        })
    })?;
    rows.collect()
}

pub fn search_messages(
    conn: &Connection,
    query: &str,
    chat_id: Option<i64>,
    limit: i64,
) -> rusqlite::Result<Vec<MessageRow>> {
    let like = format!("%{}%", query);
    let mut stmt = conn.prepare(
        "SELECT id, direction, sender_name, forwarded_from, text, media_type, media_path, date
         FROM messages
         WHERE deleted = 0 AND text LIKE ?1 AND (?2 IS NULL OR chat_id = ?2)
         ORDER BY date DESC
         LIMIT ?3",
    )?;
    let rows = stmt.query_map(params![like, chat_id, limit], |row| {
        Ok(MessageRow {
            id: row.get(0)?,
            direction: row.get(1)?,
            sender_name: row.get(2)?,
            forwarded_from: row.get(3)?,
            text: row.get(4)?,
            media_type: row.get(5)?,
            media_path: row.get(6)?,
            date: row.get(7)?,
        })
    })?;
    rows.collect()
}

pub fn delete_message(conn: &Connection, message_id: i64) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE messages SET deleted = 1 WHERE id = ?1",
        params![message_id],
    )?;
    Ok(())
}

pub fn delete_chat(conn: &Connection, chat_id: i64) -> rusqlite::Result<()> {
    conn.execute("DELETE FROM messages WHERE chat_id = ?1", params![chat_id])?;
    conn.execute("DELETE FROM chats WHERE id = ?1", params![chat_id])?;
    Ok(())
}

pub fn set_my_user_id(
    conn: &Connection,
    chat_id: i64,
    my_user_id: &str,
) -> rusqlite::Result<()> {
    conn.execute(
        "UPDATE chats SET my_user_id = ?1 WHERE id = ?2",
        params![my_user_id, chat_id],
    )?;
    // Recompute direction for all messages in this chat:
    // - if sender_id == my_user_id → "out"
    // - else → "in"
    conn.execute(
        "UPDATE messages SET direction = CASE
            WHEN sender_id IS NOT NULL AND sender_id = ?1 THEN 'out'
            ELSE 'in'
         END
         WHERE chat_id = ?2",
        params![my_user_id, chat_id],
    )?;
    Ok(())
}


pub fn archive_page(conn: &Connection, chat_id: i64, anchor: i64, newer: bool) -> rusqlite::Result<Vec<MessageRow>> {
    let sql = if newer {
        "SELECT id,direction,sender_name,forwarded_from,text,media_type,media_path,date FROM messages WHERE chat_id=?1 AND deleted=0 AND id>?2 ORDER BY id ASC LIMIT 60"
    } else {
        "SELECT id,direction,sender_name,forwarded_from,text,media_type,media_path,date FROM messages WHERE chat_id=?1 AND deleted=0 AND id<=?2 ORDER BY id DESC LIMIT 60"
    };
    let mut stmt=conn.prepare(sql)?;
    let rows=stmt.query_map(params![chat_id,anchor], |r| Ok(MessageRow{id:r.get(0)?,direction:r.get(1)?,sender_name:r.get(2)?,forwarded_from:r.get(3)?,text:r.get(4)?,media_type:r.get(5)?,media_path:r.get(6)?,date:r.get(7)?}))?;
    rows.collect()
}

pub fn archive_find(conn: &Connection, chat_id:i64, query:&str, start:Option<i64>, end:Option<i64>) -> rusqlite::Result<Vec<i64>> {
    let mut stmt=conn.prepare("SELECT id,text FROM messages WHERE chat_id=?1 AND deleted=0 AND (?2 IS NULL OR date>=?2) AND (?3 IS NULL OR date<?3) ORDER BY date DESC,id DESC")?;
    let needle=query.to_lowercase();
    let rows=stmt.query_map(params![chat_id,start,end], |r| Ok((r.get::<_,i64>(0)?,r.get::<_,Option<String>>(1)?)))?;
    let mut ids=Vec::new();
    for row in rows { let (id,text)=row?; if needle.is_empty() || text.unwrap_or_default().to_lowercase().contains(&needle) { ids.push(id); } }
    Ok(ids)
}
