use serde::Deserialize;
use serde_json::Value;
use std::collections::HashSet;
use std::path::{Path, PathBuf};

#[derive(Deserialize)]
struct RawExport {
    name: Option<String>,
    id: Option<i64>,
    #[serde(rename = "type")]
    chat_type: Option<String>,
    #[serde(default)]
    messages: Vec<Value>,
}

pub struct ParsedMessage {
    pub tg_id: i64,
    pub direction: String,
    pub sender_name: Option<String>,
    pub sender_id: Option<String>,
    pub forwarded_from: Option<String>,
    pub text: Option<String>,
    pub media_type: Option<String>,
    pub media_path: Option<String>,
    pub date: i64,
}

pub struct ParsedChat {
    pub name: String,
    pub is_group: bool,
    pub messages: Vec<ParsedMessage>,
}

/// Flattens Telegram's rich-text `text` field (string or array of
/// strings/entity-objects) into a plain string.
fn flatten_text(val: &Value) -> Option<String> {
    match val {
        Value::String(s) if !s.is_empty() => Some(s.clone()),
        Value::Array(parts) => {
            let mut out = String::new();
            for part in parts {
                match part {
                    Value::String(s) => out.push_str(s),
                    Value::Object(obj) => {
                        if let Some(Value::String(t)) = obj.get("text") {
                            out.push_str(t);
                        }
                    }
                    _ => {}
                }
            }
            if out.is_empty() {
                None
            } else {
                Some(out)
            }
        }
        _ => None,
    }
}

fn classify_media(msg: &serde_json::Map<String, Value>) -> (Option<String>, Option<String>) {
    if let Some(Value::String(photo)) = msg.get("photo") {
        return (Some("photo".into()), Some(photo.clone()));
    }
    let media_type_field = msg.get("media_type").and_then(|v| v.as_str());
    let file_field = msg.get("file").and_then(|v| v.as_str());

    if let Some(file) = file_field {
        let kind = match media_type_field {
            Some("voice_message") => "voice",
            Some("video_message") => "video_note",
            Some("video_file") => "video",
            Some("sticker") => "sticker",
            Some("animation") => "video",
            Some("audio_file") => "audio",
            _ => {
                let lower = file.to_lowercase();
                if lower.ends_with(".mp4") || lower.ends_with(".mov") {
                    "video"
                } else if lower.ends_with(".ogg") || lower.ends_with(".oga") {
                    "voice"
                } else if lower.ends_with(".webp") || lower.ends_with(".tgs") {
                    "sticker"
                } else {
                    "file"
                }
            }
        };
        return (Some(kind.to_string()), Some(file.to_string()));
    }
    (None, None)
}

/// Parses a Telegram Desktop `result.json` export. `json_dir` is the
/// directory containing the file, used to resolve relative media paths
/// (e.g. `photos/photo_1@...jpg`) to absolute paths on disk.
pub fn parse_export(json_path: &Path) -> anyhow::Result<ParsedChat> {
    let raw = std::fs::read_to_string(json_path)?;
    let parsed: RawExport = serde_json::from_str(&raw)?;
    let json_dir = json_path.parent().unwrap_or_else(|| Path::new("."));

    let peer_id = parsed.id.map(|id| format!("user{}", id));
    let chat_name = parsed.name.unwrap_or_else(|| "Без названия".to_string());
    let mut messages = Vec::with_capacity(parsed.messages.len());

    // Collect unique sender ids to detect a group chat (>2 distinct senders
    // means a group; personal chats have at most 2).
    let mut unique_senders: HashSet<String> = HashSet::new();
    let mut raw_entries: Vec<(i64, String, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, Option<String>, i64)> = Vec::new();

    for m in &parsed.messages {
        let obj = match m.as_object() {
            Some(o) => o,
            None => continue,
        };
        let msg_type = obj.get("type").and_then(|v| v.as_str()).unwrap_or("");
        if msg_type != "message" {
            continue;
        }

        let tg_id = obj.get("id").and_then(|v| v.as_i64()).unwrap_or(0);

        let date_unix = obj
            .get("date_unixtime")
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<i64>().ok())
            .unwrap_or(0);

        let from = obj.get("from").and_then(|v| v.as_str()).unwrap_or("");
        let from_id = obj
            .get("from_id")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        if let Some(ref fid) = from_id {
            unique_senders.insert(fid.clone());
        }

        let sender_name = if from.is_empty() { None } else { Some(from.to_string()) };

        let forwarded_from = obj
            .get("forwarded_from")
            .and_then(|v| v.as_str())
            .map(|s| s.to_string());

        let text = obj.get("text").and_then(flatten_text);

        let (media_type, media_rel) = classify_media(obj);
        let media_path = media_rel.map(|rel| {
            let p: PathBuf = json_dir.join(&rel);
            p.to_string_lossy().to_string()
        });

        if text.is_none() && media_path.is_none() {
            continue;
        }

        // Temporary direction — recomputed below once we know if it's a group.
        let direction = if from == chat_name { "in" } else { "out" };

        raw_entries.push((
            tg_id,
            direction.to_string(),
            from_id.clone(),
            sender_name.clone(),
            forwarded_from.clone(),
            text.clone(),
            media_type.clone(),
            media_path.clone(),
            date_unix,
        ));
    }

    let is_group = parsed.chat_type.as_deref().map(|t| t.contains("group") || t.contains("channel")).unwrap_or(false) || unique_senders.len() > 2;

    for (tg_id, _tmp_direction, from_id, sender_name, forwarded_from, text, media_type, media_path, date) in raw_entries {
        // Final direction logic:
        // - Group chat: every message defaults to "in" — the user can later
        //   mark their own sender_id via set_my_user_id, which flips matching
        //   messages to "out".
        // - Personal chat: legacy heuristic — from == chat_name → "in",
        //   everything else → "out" (i.e. "me").
        let direction = if is_group {
            "in".to_string()
        } else if peer_id.as_ref().zip(from_id.as_ref()).map(|(peer, sender)| peer == sender).unwrap_or_else(|| sender_name.as_deref() == Some(chat_name.as_str())) {
            "in".to_string()
        } else {
            "out".to_string()
        };

        messages.push(ParsedMessage {
            tg_id,
            direction,
            sender_name,
            sender_id: from_id,
            forwarded_from,
            text,
            media_type,
            media_path,
            date,
        });
    }

    Ok(ParsedChat {
        name: chat_name,
        is_group,
        messages,
    })
}
