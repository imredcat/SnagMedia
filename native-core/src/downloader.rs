use futures_util::StreamExt;
use napi::threadsafe_function::{ErrorStrategy, ThreadsafeFunction, ThreadsafeFunctionCallMode};
use napi_derive::napi;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Instant;
use tokio::fs::OpenOptions;
use tokio::io::AsyncWriteExt;

#[napi(object)]
#[derive(Clone)]
pub struct DownloadProgressEvent {
    pub id: String,
    pub status: String,
    pub downloaded_bytes: f64,
    pub total_bytes: f64,
    pub speed_bps: f64,
    pub file_path: String,
    pub error: Option<String>,
}

static CANCEL_FLAGS: OnceLock<Mutex<HashMap<String, Arc<AtomicBool>>>> = OnceLock::new();

fn cancel_registry() -> &'static Mutex<HashMap<String, Arc<AtomicBool>>> {
    CANCEL_FLAGS.get_or_init(|| Mutex::new(HashMap::new()))
}

fn unique_dest_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }

    let stem = candidate
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("file");
    let ext = candidate
        .extension()
        .and_then(|e| e.to_str())
        .map(|e| format!(".{}", e))
        .unwrap_or_default();

    for idx in 1..10000 {
        let next = dir.join(format!("{} ({}){}", stem, idx, ext));
        if !next.exists() {
            return next;
        }
    }
    candidate
}

#[napi]
pub fn cancel_download(id: String) -> bool {
    let registry = cancel_registry().lock().unwrap();
    if let Some(flag) = registry.get(&id) {
        flag.store(true, Ordering::SeqCst);
        return true;
    }
    false
}

#[napi(ts_args_type = "id: string, url: string, destDir: string, filename: string, referer: string | null | undefined, onProgress: (event: DownloadProgressEvent) => void")]
pub async fn download_file(
    id: String,
    url: String,
    dest_dir: String,
    filename: String,
    referer: Option<String>,
    on_progress: ThreadsafeFunction<DownloadProgressEvent, ErrorStrategy::Fatal>,
) -> napi::Result<String> {
    let cancel_flag = Arc::new(AtomicBool::new(false));
    {
        let mut registry = cancel_registry().lock().unwrap();
        registry.insert(id.clone(), cancel_flag.clone());
    }

    let result = run_download(
        id.clone(),
        url,
        dest_dir,
        filename,
        referer,
        cancel_flag,
        &on_progress,
    )
    .await;

    {
        let mut registry = cancel_registry().lock().unwrap();
        registry.remove(&id);
    }

    result
}

async fn run_download(
    id: String,
    url: String,
    dest_dir: String,
    filename: String,
    referer: Option<String>,
    cancel_flag: Arc<AtomicBool>,
    on_progress: &ThreadsafeFunction<DownloadProgressEvent, ErrorStrategy::Fatal>,
) -> napi::Result<String> {
    let dir_path = Path::new(&dest_dir);
    tokio::fs::create_dir_all(dir_path)
        .await
        .map_err(|e| napi::Error::from_reason(format!("Failed to create directory: {}", e)))?;

    let safe_name = crate::sanitize_filename(filename);
    let final_path = unique_dest_path(dir_path, &safe_name);
    let part_path = PathBuf::from(format!("{}.part", final_path.to_string_lossy()));

    let existing_size = tokio::fs::metadata(&part_path)
        .await
        .map(|m| m.len())
        .unwrap_or(0);

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36")
        .build()
        .map_err(|e| napi::Error::from_reason(format!("HTTP client error: {}", e)))?;

    let mut req = client.get(&url);
    if let Some(ref_url) = referer.as_deref() {
        if !ref_url.is_empty() {
            req = req.header(reqwest::header::REFERER, ref_url);
        }
    }
    if existing_size > 0 {
        req = req.header(reqwest::header::RANGE, format!("bytes={}-", existing_size));
    }

    let response = req.send().await.map_err(|e| {
        let msg = format!("Request failed: {}", e);
        on_progress.call(
            DownloadProgressEvent {
                id: id.clone(),
                status: "error".to_string(),
                downloaded_bytes: 0.0,
                total_bytes: 0.0,
                speed_bps: 0.0,
                file_path: final_path.to_string_lossy().to_string(),
                error: Some(msg.clone()),
            },
            ThreadsafeFunctionCallMode::NonBlocking,
        );
        napi::Error::from_reason(msg)
    })?;

    let status = response.status();
    if !status.is_success() {
        let msg = format!("HTTP error {}", status.as_u16());
        on_progress.call(
            DownloadProgressEvent {
                id: id.clone(),
                status: "error".to_string(),
                downloaded_bytes: 0.0,
                total_bytes: 0.0,
                speed_bps: 0.0,
                file_path: final_path.to_string_lossy().to_string(),
                error: Some(msg.clone()),
            },
            ThreadsafeFunctionCallMode::NonBlocking,
        );
        return Err(napi::Error::from_reason(msg));
    }

    let is_resumed = status == reqwest::StatusCode::PARTIAL_CONTENT && existing_size > 0;
    let mut downloaded: u64 = if is_resumed { existing_size } else { 0 };
    let total_bytes: u64 = response
        .content_length()
        .map(|len| if is_resumed { len + existing_size } else { len })
        .unwrap_or(0);

    let mut file = OpenOptions::new()
        .create(true)
        .write(true)
        .append(is_resumed)
        .truncate(!is_resumed)
        .open(&part_path)
        .await
        .map_err(|e| napi::Error::from_reason(format!("File open error: {}", e)))?;

    let mut stream = response.bytes_stream();
    let start_time = Instant::now();
    let mut last_emit = Instant::now();
    let mut bytes_since_emit: u64 = 0;

    on_progress.call(
        DownloadProgressEvent {
            id: id.clone(),
            status: "downloading".to_string(),
            downloaded_bytes: downloaded as f64,
            total_bytes: total_bytes as f64,
            speed_bps: 0.0,
            file_path: final_path.to_string_lossy().to_string(),
            error: None,
        },
        ThreadsafeFunctionCallMode::NonBlocking,
    );

    while let Some(chunk_res) = stream.next().await {
        if cancel_flag.load(Ordering::SeqCst) {
            let _ = file.flush().await;
            drop(file);
            let _ = tokio::fs::remove_file(&part_path).await;
            on_progress.call(
                DownloadProgressEvent {
                    id: id.clone(),
                    status: "canceled".to_string(),
                    downloaded_bytes: downloaded as f64,
                    total_bytes: total_bytes as f64,
                    speed_bps: 0.0,
                    file_path: final_path.to_string_lossy().to_string(),
                    error: None,
                },
                ThreadsafeFunctionCallMode::NonBlocking,
            );
            return Err(napi::Error::from_reason("Download canceled"));
        }

        let chunk = chunk_res.map_err(|e| napi::Error::from_reason(format!("Stream error: {}", e)))?;
        file.write_all(&chunk)
            .await
            .map_err(|e| napi::Error::from_reason(format!("Write error: {}", e)))?;

        downloaded += chunk.len() as u64;
        bytes_since_emit += chunk.len() as u64;

        let elapsed = last_emit.elapsed().as_secs_f64();
        if elapsed >= 0.25 {
            let speed = bytes_since_emit as f64 / elapsed;
            on_progress.call(
                DownloadProgressEvent {
                    id: id.clone(),
                    status: "downloading".to_string(),
                    downloaded_bytes: downloaded as f64,
                    total_bytes: total_bytes as f64,
                    speed_bps: speed,
                    file_path: final_path.to_string_lossy().to_string(),
                    error: None,
                },
                ThreadsafeFunctionCallMode::NonBlocking,
            );
            last_emit = Instant::now();
            bytes_since_emit = 0;
        }
    }

    file.flush()
        .await
        .map_err(|e| napi::Error::from_reason(format!("Flush error: {}", e)))?;
    drop(file);

    tokio::fs::rename(&part_path, &final_path)
        .await
        .map_err(|e| napi::Error::from_reason(format!("Rename error: {}", e)))?;

    let total_elapsed = start_time.elapsed().as_secs_f64().max(0.001);
    let final_path_str = final_path.to_string_lossy().to_string();

    on_progress.call(
        DownloadProgressEvent {
            id,
            status: "completed".to_string(),
            downloaded_bytes: downloaded as f64,
            total_bytes: if total_bytes > 0 {
                total_bytes as f64
            } else {
                downloaded as f64
            },
            speed_bps: downloaded as f64 / total_elapsed,
            file_path: final_path_str.clone(),
            error: None,
        },
        ThreadsafeFunctionCallMode::NonBlocking,
    );

    Ok(final_path_str)
}
