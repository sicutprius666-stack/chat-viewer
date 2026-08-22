use regex::Regex;
use std::path::{Path, PathBuf};

pub struct WhatsAppMessage {
    pub direction: String,
    pub sender_name: Option<String>,
    pub forwarded_from: Option<String>,
    pub text: Option<String>,
    pub media_type: Option<String>,
    pub media_path: Option<String>,
    pub date: i64,
}

pub struct WhatsAppChat {
    pub name: String,
    pub messages: Vec<WhatsAppMessage>,
}

/// A parsed single line from a WhatsApp export.
struct ParsedLine {
    date: i64,
    sender: String,
    body: String,
}

/// Tries to parse a single chat line into (timestamp, sender, body).
/// Returns None for system lines like "Messages and calls are end-to-end
/// encrypted..." that have no sender or for malformed lines.
fn parse_line(line: &str, re: &Regex) -> Option<ParsedLine> {
    let caps = re.captures(line)?;
    let date_str = format!(
        "{} {}",
        caps.name("date").unwrap().as_str(),
        caps.name("time").unwrap().as_str()
    );

    // Try a list of locale-aware date formats
    let date = try_parse_date(&date_str, caps.name("date").unwrap().as_str())?;
    let sender = caps.name("sender").unwrap().as_str().to_string();
    let body = caps
        .name("body")
        .map(|m| m.as_str().to_string())
        .unwrap_or_default();

    if sender.is_empty() {
        return None;
    }
    // skip system senders
    if sender.eq_ignore_ascii_case("system") {
        return None;
    }
    Some(ParsedLine {
        date,
        sender,
        body,
    })
}

/// Accepts both "dd.mm.yyyy" (RU/EU) and "mm/dd/yyyy" (US) plus
/// "dd/mm/yyyy". Returns a unix timestamp.
fn try_parse_date(full: &str, date_only: &str) -> Option<i64> {
    use chrono::{NaiveDateTime, TimeZone, Utc};

    // First try with the time portion using several common layouts.
    let candidates = [
        "%d.%m.%y %H:%M:%S",
        "%d.%m.%Y %H:%M:%S",
        "%d.%m.%y %H:%M",
        "%d.%m.%Y %H:%M",
        "%m/%d/%y %H:%M:%S",
        "%m/%d/%Y %H:%M:%S",
        "%m/%d/%y %H:%M",
        "%m/%d/%Y %H:%M",
        "%d/%m/%y %H:%M:%S",
        "%d/%m/%Y %H:%M:%S",
        "%d/%m/%y %H:%M",
        "%d/%m/%Y %H:%M",
        "%d.%m.%y, %H:%M:%S",
        "%d.%m.%Y, %H:%M:%S",
        "%d.%m.%y, %H:%M",
        "%d.%m.%Y, %H:%M",
        "%m/%d/%y, %H:%M:%S",
        "%m/%d/%Y, %H:%M:%S",
        "%m/%d/%y, %H:%M",
        "%m/%d/%Y, %H:%M",
    ];
    for fmt in candidates {
        if let Ok(ndt) = NaiveDateTime::parse_from_str(full, fmt) {
            return Some(Utc.from_utc_datetime(&ndt).timestamp());
        }
    }
    // Fallback: try chrono's parsing on the date only and assume 00:00.
    let _ = date_only;
    None
}

/// Classifies an attached media file by extension.
fn classify_wa_media(file_name: &str) -> &'static str {
    let lower = file_name.to_lowercase();
    if lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".png")
        || lower.ends_with(".webp")
        || lower.ends_with(".heic")
    {
        "photo"
    } else if lower.ends_with(".mp4")
        || lower.ends_with(".mov")
        || lower.ends_with(".mkv")
        || lower.ends_with(".3gp")
    {
        "video"
    } else if lower.ends_with(".opus")
        || lower.ends_with(".ogg")
        || lower.ends_with(".m4a")
        || lower.ends_with(".mp3")
        || lower.ends_with(".aac")
    {
        "voice"
    } else if lower.ends_with(".gif") {
        "video"
    } else {
        "file"
    }
}

/// Parse a WhatsApp `.txt` export. `media_dir` is the directory where
/// the extracted media files live (the .zip's contents); it is used to
/// resolve attachment references of the form `<attached: file.jpg>`.
pub fn parse_export(txt_path: &Path, media_dir: Option<&Path>) -> anyhow::Result<WhatsAppChat> {
    let raw = std::fs::read_to_string(txt_path)?;
    let base_name = txt_path
        .file_stem()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "WhatsApp Chat".to_string());

    // Chat name from the first line of the file: "WhatsApp Chat with Name"
    // or "Чат WhatsApp с Name". Fall back to filename stem.
    let mut chat_name = base_name.clone();
    for line in raw.lines().take(3) {
        let lower = line.to_lowercase();
        if lower.starts_with("whatsapp chat with") {
            if let Some(idx) = line.find("with") {
                chat_name = line[idx + 5..].trim().to_string();
            }
            break;
        }
        if lower.starts_with("чат whatsapp с") || lower.starts_with("чат whatsapp") {
            if let Some(idx) = line.find("с ") {
                chat_name = line[idx + 2..].trim().to_string();
            }
            break;
        }
    }

    // Build a flexible regex that handles both RU (dd.mm.yyyy, HH:MM) and
    // US (mm/dd/yyyy, HH:MM AM/PM) plus 24h formats.
    let re = Regex::new(
        r"^\s*(?P<date>\d{1,2}[./]\d{1,2}[./]\d{2,4})[, ]+\s*(?P<time>\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AP]M)?)\s*[-—]\s*(?P<sender>[^:]+?):\s*(?P<body>.*)$",
    )?;

    // The "owner" of the chat — outgoing messages — is whoever most often
    // appears as sender AND is NOT the contact name (chat_name). WhatsApp
    // iOS/Android both list the other person's name in the export, "You"
    // is the local user. So we collect senders, then pick the most common
    // one that is not chat_name as "me".
    let mut senders: std::collections::HashMap<String, usize> = std::collections::HashMap::new();
    let mut parsed_lines: Vec<ParsedLine> = Vec::new();

    for line in raw.lines() {
        if let Some(p) = parse_line(line, &re) {
            *senders.entry(p.sender.clone()).or_insert(0) += 1;
            parsed_lines.push(p);
        } else {
            // Continuation of previous message (multi-line body). Append.
            if let Some(last) = parsed_lines.last_mut() {
                last.body.push('\n');
                last.body.push_str(line);
            }
        }
    }

    // Pick "me" = the most frequent sender that is not the chat_name.
    let me_sender = senders
        .iter()
        .filter(|(k, _)| !k.eq_ignore_ascii_case(&chat_name))
        .max_by_key(|(_, v)| *v)
        .map(|(k, _)| k.clone());

    let mut messages: Vec<WhatsAppMessage> = Vec::with_capacity(parsed_lines.len());
    for p in parsed_lines {
        let is_me = match &me_sender {
            Some(me) => p.sender == *me,
            None => false,
        };
        // WhatsApp "Forwarded:" lines arrive as text — detect them so we
        // can render the forwarded badge instead of dumping raw text.
        let mut forwarded_from: Option<String> = None;
        let mut body = p.body.clone();
        let body_trim = body.trim();
        let lower = body_trim.to_lowercase();
        if lower.starts_with("forwarded:") || lower.starts_with("переслано:") {
            // First line of body might be the author: "Forwarded: <author>"
            let inner = body_trim
                .splitn(2, ':')
                .nth(1)
                .map(|s| s.trim())
                .unwrap_or("");
            // Often the actual author is the first line; the real content
            // begins after the first newline.
            let (author, rest) = match inner.find('\n') {
                Some(idx) => (inner[..idx].trim().to_string(), inner[idx + 1..].to_string()),
                None => (inner.to_string(), String::new()),
            };
            if !author.is_empty() {
                forwarded_from = Some(author);
                body = rest.trim().to_string();
            } else {
                forwarded_from = Some(String::new()); // signal "forwarded, no author"
                body = inner.to_string();
            }
        }

        // Detect attached media: "<attached: file.jpg>" or "<прикреплён: file.jpg>"
        let (text, media_type, media_path) = extract_attachment(&body, media_dir);

        if text.is_none() && media_path.is_none() {
            continue;
        }

        messages.push(WhatsAppMessage {
            direction: if is_me { "out".to_string() } else { "in".to_string() },
            sender_name: Some(p.sender.clone()),
            forwarded_from,
            text,
            media_type,
            media_path,
            date: p.date,
        });
    }

    Ok(WhatsAppChat {
        name: chat_name,
        messages,
    })
}

fn extract_attachment(
    body: &str,
    media_dir: Option<&Path>,
) -> (Option<String>, Option<String>, Option<String>) {
    let lower_body = body.to_lowercase();
    let prefixes = ["<attached: ", "<прикреплён: ", "<прикреплено: ", "<attached:"];
    let mut attached_idx: Option<usize> = None;
    for p in prefixes {
        if let Some(idx) = lower_body.find(p) {
            attached_idx = Some(idx);
            break;
        }
    }
    if let Some(idx) = attached_idx {
        // rest after the prefix
        let after = &body[idx..];
        let colon = after.find(':').map(|c| c + 1).unwrap_or(0);
        let rest = &after[colon..];
        // strip leading spaces
        let rest = rest.trim_start();
        // close on '>'
        let close = rest.find('>').map(|c| c).unwrap_or(rest.len());
        let file_name = rest[..close].trim().trim_matches('"').to_string();
        if !file_name.is_empty() {
            let kind = classify_wa_media(&file_name).to_string();
            let path = media_dir
                .map(|d| d.join(&file_name).to_string_lossy().to_string())
                .unwrap_or(file_name.clone());
            // text is everything before the attachment marker
            let text_part = body[..idx].trim();
            let text = if text_part.is_empty() {
                None
            } else {
                Some(text_part.to_string())
            };
            return (text, Some(kind), Some(path));
        }
    }
    // No attachment — text only, unless empty
    let t = body.trim();
    if t.is_empty() {
        (None, None, None)
    } else {
        (Some(t.to_string()), None, None)
    }
}
