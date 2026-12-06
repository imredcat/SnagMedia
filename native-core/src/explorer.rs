use napi_derive::napi;
use std::fs;
use std::path::Path;
use std::time::UNIX_EPOCH;

#[napi(object)]
pub struct FileEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: f64,
    pub modified_ms: f64,
    pub media_type: String,
}

fn classify_media(ext: &str, is_dir: bool) -> String {
    if is_dir {
        return "folder".to_string();
    }
    match ext.to_lowercase().as_str() {
        "mp4" | "mkv" | "webm" | "mov" | "avi" | "flv" | "m4v" => "video".to_string(),
        "mp3" | "wav" | "flac" | "aac" | "ogg" | "m4a" | "opus" => "audio".to_string(),
        "jpg" | "jpeg" | "png" | "gif" | "webp" | "svg" | "avif" | "bmp" => "image".to_string(),
        _ => "other".to_string(),
    }
}

/// Lists immediate entries of a directory for the file explorer.
#[napi]
pub async fn list_directory(dir_path: String) -> napi::Result<Vec<FileEntry>> {
    let path = Path::new(&dir_path);
    if !path.exists() || !path.is_dir() {
        return Err(napi::Error::from_reason(format!(
            "Directory does not exist: {}",
            dir_path
        )));
    }

    let mut entries = Vec::new();
    let read_dir = fs::read_dir(path)
        .map_err(|e| napi::Error::from_reason(format!("Failed to read directory: {}", e)))?;

    for item in read_dir.flatten() {
        let item_path = item.path();
        let name = item.file_name().to_string_lossy().to_string();
        if name.starts_with('.') {
            continue;
        }
        let meta = match item.metadata() {
            Ok(m) => m,
            Err(_) => continue,
        };
        let is_dir = meta.is_dir();
        let size = if is_dir { 0.0 } else { meta.len() as f64 };
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
            .map(|d| d.as_millis() as f64)
            .unwrap_or(0.0);
        let ext = item_path
            .extension()
            .and_then(|e| e.to_str())
            .unwrap_or("");

        entries.push(FileEntry {
            name,
            path: item_path.to_string_lossy().to_string(),
            is_dir,
            size,
            modified_ms,
            media_type: classify_media(ext, is_dir),
        });
    }

    entries.sort_by(|a, b| match b.is_dir.cmp(&a.is_dir) {
        std::cmp::Ordering::Equal => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
        other => other,
    });

    Ok(entries)
}
