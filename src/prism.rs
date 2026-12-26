use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrismJobView {
    pub id: String,
    pub url: String,
    pub filename: String,
    pub save_path: String,
    pub total_bytes: u64,
    pub downloaded_bytes: u64,
    pub speed_bps: u64,
    pub segments: usize,
    pub status: String,
    pub error: String,
    pub created_at: u64,
}

struct PrismJobInner {
    id: String,
    url: String,
    filename: String,
    save_path: PathBuf,
    total_bytes: AtomicU64,
    downloaded_bytes: AtomicU64,
    speed_bps: AtomicU64,
    segments: usize,
    status: Mutex<String>,
    error: Mutex<String>,
    cancelled: AtomicBool,
    created_at: u64,
}

pub struct PrismManager {
    jobs: Mutex<Vec<Arc<PrismJobInner>>>,
    by_id: Mutex<HashMap<String, Arc<PrismJobInner>>>,
}

impl PrismManager {
    pub fn new() -> Self {
        Self {
            jobs: Mutex::new(Vec::new()),
            by_id: Mutex::new(HashMap::new()),
        }
    }

    pub fn list(&self) -> Vec<PrismJobView> {
        let guard = self.jobs.lock().unwrap();
        guard
            .iter()
            .map(|j| PrismJobView {
                id: j.id.clone(),
                url: j.url.clone(),
                filename: j.filename.clone(),
                save_path: j.save_path.to_string_lossy().to_string(),
                total_bytes: j.total_bytes.load(Ordering::Relaxed),
                downloaded_bytes: j.downloaded_bytes.load(Ordering::Relaxed),
                speed_bps: j.speed_bps.load(Ordering::Relaxed),
                segments: j.segments,
                status: j.status.lock().unwrap().clone(),
                error: j.error.lock().unwrap().clone(),
                created_at: j.created_at,
            })
            .collect()
    }

    pub fn cancel(&self, id: &str) -> bool {
        if let Some(job) = self.by_id.lock().unwrap().get(id).cloned() {
            job.cancelled.store(true, Ordering::Relaxed);
            *job.status.lock().unwrap() = "cancelled".to_string();
            return true;
        }
        false
    }

    pub fn start(&self, url: String, custom_name: Option<String>, requested_segments: usize) -> PrismJobView {
        let segments = requested_segments.clamp(1, 16);
        let now = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(0);
        let id = format!("prism-{}-{}", now, self.jobs.lock().unwrap().len() + 1);
        let filename = custom_name
            .filter(|s| !s.trim().is_empty())
            .unwrap_or_else(|| derive_filename(&url));
        let safe_name = sanitize_filename(&filename);
        let out_dir = downloads_dir();
        let _ = fs::create_dir_all(&out_dir);
        let save_path = unique_path(&out_dir, &safe_name);

        let inner = Arc::new(PrismJobInner {
            id: id.clone(),
            url: url.clone(),
            filename: save_path
                .file_name()
                .map(|n| n.to_string_lossy().to_string())
                .unwrap_or(safe_name),
            save_path: save_path.clone(),
            total_bytes: AtomicU64::new(0),
            downloaded_bytes: AtomicU64::new(0),
            speed_bps: AtomicU64::new(0),
            segments,
            status: Mutex::new("probing".to_string()),
            error: Mutex::new(String::new()),
            cancelled: AtomicBool::new(false),
            created_at: now,
        });

        self.jobs.lock().unwrap().insert(0, Arc::clone(&inner));
        self.by_id.lock().unwrap().insert(id.clone(), Arc::clone(&inner));

        let view = PrismJobView {
            id,
            url,
            filename: inner.filename.clone(),
            save_path: save_path.to_string_lossy().to_string(),
            total_bytes: 0,
            downloaded_bytes: 0,
            speed_bps: 0,
            segments,
            status: "probing".to_string(),
            error: String::new(),
            created_at: now,
        };

        let job_bg = Arc::clone(&inner);
        thread::spawn(move || {
            run_job(job_bg);
        });

        view
    }
}

fn downloads_dir() -> PathBuf {
    if let Ok(profile) = std::env::var("USERPROFILE") {
        let dl = PathBuf::from(profile).join("Downloads");
        if dl.exists() {
            return dl;
        }
    }
    std::env::temp_dir().join("vein-downloads")
}

fn derive_filename(url: &str) -> String {
    let without_q = url.split('?').next().unwrap_or(url);
    let without_f = without_q.split('#').next().unwrap_or(without_q);
    let last = without_f.rsplit('/').next().unwrap_or("download.bin");
    if last.trim().is_empty() || !last.contains('.') {
        "download.bin".to_string()
    } else {
        last.to_string()
    }
}

fn sanitize_filename(name: &str) -> String {
    let cleaned: String = name
        .chars()
        .map(|c| match c {
            '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*' => '_',
            _ => c,
        })
        .collect();
    let trimmed = cleaned.trim().trim_matches('.');
    if trimmed.is_empty() {
        "download.bin".to_string()
    } else {
        trimmed.to_string()
    }
}

fn unique_path(dir: &Path, filename: &str) -> PathBuf {
    let candidate = dir.join(filename);
    if !candidate.exists() {
        return candidate;
    }
    let p = Path::new(filename);
    let stem = p.file_stem().and_then(|s| s.to_str()).unwrap_or("download");
    let ext = p.extension().and_then(|s| s.to_str()).unwrap_or("");
    for i in 1..1000 {
        let next = if ext.is_empty() {
            dir.join(format!("{} ({})", stem, i))
        } else {
            dir.join(format!("{} ({}).{}", stem, i, ext))
        };
        if !next.exists() {
            return next;
        }
    }
    candidate
}

fn probe_url(url: &str) -> (u64, bool) {
    let output = Command::new("curl.exe")
        .args(["-sIL", "--max-time", "12", url])
        .output();
    let Ok(out) = output else {
        return (0, false);
    };
    let text = String::from_utf8_lossy(&out.stdout);
    let mut len = 0u64;
    let mut ranges = false;
    for line in text.lines() {
        let low = line.to_ascii_lowercase();
        if low.starts_with("http/") {
            len = 0;
            ranges = false;
        } else if let Some(rest) = low.strip_prefix("content-length:") {
            if let Ok(parsed) = rest.trim().parse::<u64>() {
                len = parsed;
            }
        } else if let Some(rest) = low.strip_prefix("accept-ranges:") {
            if rest.trim().contains("bytes") {
                ranges = true;
            }
        }
    }
    (len, ranges)
}

fn run_job(job: Arc<PrismJobInner>) {
    let (total, accept_ranges) = probe_url(&job.url);
    job.total_bytes.store(total, Ordering::Relaxed);
    *job.status.lock().unwrap() = "downloading".to_string();

    let use_parallel = accept_ranges && total > 512 * 1024 && job.segments > 1;
    let result = if use_parallel {
        run_parallel_chunks(&job, total)
    } else {
        run_single_stream(&job)
    };

    if job.cancelled.load(Ordering::Relaxed) {
        let _ = fs::remove_file(&job.save_path);
        *job.status.lock().unwrap() = "cancelled".to_string();
        job.speed_bps.store(0, Ordering::Relaxed);
        return;
    }

    match result {
        Ok(final_bytes) => {
            if job.total_bytes.load(Ordering::Relaxed) == 0 {
                job.total_bytes.store(final_bytes, Ordering::Relaxed);
            }
            job.downloaded_bytes.store(final_bytes, Ordering::Relaxed);
            job.speed_bps.store(0, Ordering::Relaxed);
            *job.status.lock().unwrap() = "completed".to_string();
        }
        Err(e) => {
            job.speed_bps.store(0, Ordering::Relaxed);
            *job.error.lock().unwrap() = e.to_string();
            *job.status.lock().unwrap() = "error".to_string();
        }
    }
}

fn run_single_stream(job: &Arc<PrismJobInner>) -> io::Result<u64> {
    let mut child = Command::new("curl.exe")
        .args(["-sL", "--fail", "-o"])
        .arg(&job.save_path)
        .arg(&job.url)
        .spawn()?;

    let start = Instant::now();
    loop {
        if job.cancelled.load(Ordering::Relaxed) {
            let _ = child.kill();
            return Ok(0);
        }
        let size = fs::metadata(&job.save_path).map(|m| m.len()).unwrap_or(0);
        job.downloaded_bytes.store(size, Ordering::Relaxed);
        let secs = start.elapsed().as_secs_f64().max(0.1);
        job.speed_bps.store((size as f64 / secs) as u64, Ordering::Relaxed);
        if let Some(status) = child.try_wait()? {
            if !status.success() {
                return Err(io::Error::new(io::ErrorKind::Other, "Download failed"));
            }
            return Ok(fs::metadata(&job.save_path).map(|m| m.len()).unwrap_or(size));
        }
        thread::sleep(std::time::Duration::from_millis(160));
    }
}

fn run_parallel_chunks(job: &Arc<PrismJobInner>, total: u64) -> io::Result<u64> {
    let count = job.segments.min(16).max(2);
    let chunk_size = (total + (count as u64) - 1) / (count as u64);
    let temp_dir = std::env::temp_dir().join(&job.id);
    fs::create_dir_all(&temp_dir)?;

    let mut part_paths = Vec::with_capacity(count);
    let mut handles = Vec::with_capacity(count);
    let progress_done = Arc::new(AtomicBool::new(false));

    for i in 0..count {
        let start_b = (i as u64) * chunk_size;
        if start_b >= total {
            break;
        }
        let end_b = ((start_b + chunk_size).min(total)) - 1;
        let part = temp_dir.join(format!("part-{}.bin", i));
        part_paths.push(part.clone());
        let range = format!("{}-{}", start_b, end_b);
        let url = job.url.clone();
        let job_ref = Arc::clone(job);

        handles.push(thread::spawn(move || -> io::Result<()> {
            let mut child = Command::new("curl.exe")
                .args(["-sL", "--fail", "--range", &range, "-o"])
                .arg(&part)
                .arg(&url)
                .spawn()?;
            loop {
                if job_ref.cancelled.load(Ordering::Relaxed) {
                    let _ = child.kill();
                    return Ok(());
                }
                if let Some(status) = child.try_wait()? {
                    if !status.success() {
                        return Err(io::Error::new(io::ErrorKind::Other, "Chunk failed"));
                    }
                    return Ok(());
                }
                thread::sleep(std::time::Duration::from_millis(120));
            }
        }));
    }

    let monitor_parts = part_paths.clone();
    let monitor_job = Arc::clone(job);
    let monitor_done = Arc::clone(&progress_done);
    let monitor = thread::spawn(move || {
        let start = Instant::now();
        while !monitor_done.load(Ordering::Relaxed) {
            let sum: u64 = monitor_parts
                .iter()
                .map(|p| fs::metadata(p).map(|m| m.len()).unwrap_or(0))
                .sum();
            monitor_job.downloaded_bytes.store(sum, Ordering::Relaxed);
            let secs = start.elapsed().as_secs_f64().max(0.1);
            monitor_job.speed_bps.store((sum as f64 / secs) as u64, Ordering::Relaxed);
            thread::sleep(std::time::Duration::from_millis(150));
        }
    });

    let mut failed = None;
    for h in handles {
        match h.join() {
            Ok(Ok(())) => {}
            Ok(Err(e)) => failed = Some(e),
            Err(_) => failed = Some(io::Error::new(io::ErrorKind::Other, "Worker panicked")),
        }
    }
    progress_done.store(true, Ordering::Relaxed);
    let _ = monitor.join();

    if job.cancelled.load(Ordering::Relaxed) {
        let _ = fs::remove_dir_all(&temp_dir);
        return Ok(0);
    }

    if let Some(err) = failed {
        let _ = fs::remove_dir_all(&temp_dir);
        return Err(err);
    }

    let mut out = File::create(&job.save_path)?;
    let mut total_written = 0u64;
    for p in &part_paths {
        let mut src = File::open(p)?;
        total_written += io::copy(&mut src, &mut out)?;
    }
    out.flush()?;
    let _ = fs::remove_dir_all(&temp_dir);
    Ok(total_written)
}
