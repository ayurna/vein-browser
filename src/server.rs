use crate::config::{data_dir, save_store, VeinSettings, VeinStore, Workspace};
use crate::notes::{save_notes, NoteEntry};
use crate::osdefault::{is_default_browser, platform_info, register_default_browser};
use crate::prism::PrismManager;
use crate::profile::{
    backup_credentials_vault, prepare_profile, profile_dir, restore_credentials_vault,
    vault_status, write_chrome_stylesheets, write_user_js,
};
use crate::win32::{apply_window_branding_and_effects, focus_vein_windows};
use serde_json::{json, Value};
use std::fs;
use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

pub struct AppState {
    pub root: PathBuf,
    pub store: Mutex<VeinStore>,
    pub notes: Mutex<Vec<NoteEntry>>,
    pub gecko_pid: AtomicU32,
    pub baseline_hwnds: Mutex<Vec<isize>>,
    pub pending_urls: Mutex<Vec<String>>,
    pub theme_seq: AtomicU64,
    pub ws_seq: AtomicU64,
    pub prism: PrismManager,
}

fn origin_allowed(req: &Request) -> bool {
    for h in req.headers() {
        if h.field.equiv("Origin") {
            let val = h.value.as_str();
            return val.starts_with("moz-extension://")
                || val.starts_with("http://127.0.0.1")
                || val.starts_with("http://localhost")
                || val == "null";
        }
    }
    true
}

fn respond_json(req: Request, status: u16, value: &Value) {
    let body = value.to_string();
    let mut resp = Response::from_string(body).with_status_code(StatusCode(status));
    if let Ok(h) = Header::from_bytes("Content-Type", "application/json; charset=utf-8") {
        resp = resp.with_header(h);
    }
    if let Ok(h) = Header::from_bytes("Access-Control-Allow-Origin", "*") {
        resp = resp.with_header(h);
    }
    if let Ok(h) = Header::from_bytes("Access-Control-Allow-Methods", "GET, POST, PUT, DELETE, OPTIONS") {
        resp = resp.with_header(h);
    }
    if let Ok(h) = Header::from_bytes("Access-Control-Allow-Headers", "Content-Type") {
        resp = resp.with_header(h);
    }
    let _ = req.respond(resp);
}

fn read_body_limit(req: &mut Request, limit: u64) -> String {
    let mut buf = String::new();
    let _ = req.as_reader().take(limit).read_to_string(&mut buf);
    buf
}

fn read_body(req: &mut Request) -> String {
    read_body_limit(req, 2 * 1024 * 1024)
}

fn decode_base64(input: &str) -> Result<Vec<u8>, String> {
    let mut out = Vec::with_capacity((input.len() * 3) / 4);
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for b in input.bytes() {
        let val = match b {
            b'A'..=b'Z' => (b - b'A') as u32,
            b'a'..=b'z' => (b - b'a' + 26) as u32,
            b'0'..=b'9' => (b - b'0' + 52) as u32,
            b'+' => 62,
            b'/' => 63,
            b'=' => break,
            b' ' | b'\n' | b'\r' | b'\t' => continue,
            _ => return Err("Invalid base64 character".to_string()),
        };
        buf = (buf << 6) | val;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push(((buf >> bits) & 0xFF) as u8);
        }
    }
    Ok(out)
}

fn sanitize_id(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '-' || *c == '_')
        .take(48)
        .collect()
}

fn find_ws_icon_file(root: &std::path::Path, safe_id: &str) -> Option<PathBuf> {
    let ddir = data_dir(root);
    let prefix = format!("wsicon-{}.", safe_id);
    if let Ok(entries) = fs::read_dir(&ddir) {
        for entry in entries.flatten() {
            let nm = entry.file_name().to_string_lossy().to_string();
            if nm.starts_with(&prefix) {
                return Some(entry.path());
            }
        }
    }
    None
}

fn clear_ws_icon_files(root: &std::path::Path, safe_id: &str) {
    let ddir = data_dir(root);
    let prefix = format!("wsicon-{}.", safe_id);
    if let Ok(entries) = fs::read_dir(&ddir) {
        for entry in entries.flatten() {
            let nm = entry.file_name().to_string_lossy().to_string();
            if nm.starts_with(&prefix) {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

fn clear_custom_bg_files(root: &std::path::Path) {
    let ddir = data_dir(root);
    if let Ok(entries) = fs::read_dir(&ddir) {
        for entry in entries.flatten() {
            let nm = entry.file_name().to_string_lossy().to_ascii_lowercase();
            if nm.starts_with("custombg.") {
                let _ = fs::remove_file(entry.path());
            }
        }
    }
}

fn content_type_for(name: &str) -> &'static str {
    let low = name.to_ascii_lowercase();
    if low.ends_with(".png") {
        "image/png"
    } else if low.ends_with(".jpg") || low.ends_with(".jpeg") {
        "image/jpeg"
    } else if low.ends_with(".webp") {
        "image/webp"
    } else if low.ends_with(".gif") {
        "image/gif"
    } else if low.ends_with(".avif") {
        "image/avif"
    } else if low.ends_with(".bmp") {
        "image/bmp"
    } else if low.ends_with(".ico") {
        "image/x-icon"
    } else if low.ends_with(".svg") {
        "image/svg+xml"
    } else {
        "application/octet-stream"
    }
}

fn reapply_effects(state: &AppState, store: &VeinStore) {
    let prof = profile_dir(&state.root);
    if prof.exists() {
        let _ = write_user_js(&prof, store);
        let _ = write_chrome_stylesheets(&state.root, &prof, store);
    } else {
        let _ = prepare_profile(&state.root, store);
    }
    let pid = state.gecko_pid.load(Ordering::Relaxed);
    if pid > 0 {
        let baseline = state.baseline_hwnds.lock().unwrap().clone();
        let ico = state.root.join("assets").join("vein-flower.ico");
        let exe = std::env::current_exe().unwrap_or_else(|_| state.root.join("target").join("release").join("vein.exe"));
        apply_window_branding_and_effects(
            pid,
            Some(&baseline),
            &ico,
            &exe,
            &store.settings.general.engine,
            &store.settings.appearance,
            true,
        );
    }
}

fn handle_request(mut req: Request, state: Arc<AppState>) {
    if req.method() == &Method::Options {
        respond_json(req, 200, &json!({ "ok": true }));
        return;
    }

    if !origin_allowed(&req) {
        respond_json(req, 403, &json!({ "error": "Origin not allowed" }));
        return;
    }

    let raw_url = req.url().to_string();
    let path = raw_url.split('?').next().unwrap_or("/").to_string();
    let method = req.method().clone();

    if method == Method::Get && path == "/api/health" {
        let pid = state.gecko_pid.load(Ordering::Relaxed);
        respond_json(
            req,
            200,
            &json!({
                "ok": true,
                "name": "Vein",
                "org": "expel.lol",
                "tagline": "Made for developers",
                "version": "1.0.0",
                "gecko_pid": pid
            }),
        );
        return;
    }

    if method == Method::Get && path.starts_with("/assets/") {
        let name = path.trim_start_matches("/assets/");
        if name.contains("..") || name.contains('/') || name.contains('\\') || name.is_empty() {
            respond_json(req, 400, &json!({ "error": "Invalid asset path" }));
            return;
        }
        let target = state.root.join("assets").join(name);
        if let Ok(bytes) = fs::read(&target) {
            let mut resp = Response::from_data(bytes).with_status_code(StatusCode(200));
            if let Ok(h) = Header::from_bytes("Content-Type", content_type_for(name)) {
                resp = resp.with_header(h);
            }
            if let Ok(h) = Header::from_bytes("Access-Control-Allow-Origin", "*") {
                resp = resp.with_header(h);
            }
            if let Ok(h) = Header::from_bytes("Cache-Control", "public, max-age=3600") {
                resp = resp.with_header(h);
            }
            let _ = req.respond(resp);
            return;
        }
        respond_json(req, 404, &json!({ "error": "Asset not found" }));
        return;
    }

    if method == Method::Get && path == "/api/state" {
        let store = state.store.lock().unwrap().clone();
        let val = serde_json::to_value(store).unwrap_or_else(|_| json!({}));
        respond_json(req, 200, &val);
        return;
    }

    if method == Method::Put && path == "/api/settings" {
        let body = read_body(&mut req);
        match serde_json::from_str::<VeinSettings>(&body) {
            Ok(settings) => {
                let snapshot = {
                    let mut guard = state.store.lock().unwrap();
                    guard.settings = settings;
                    let _ = save_store(&state.root, &guard);
                    guard.clone()
                };
                state.theme_seq.fetch_add(1, Ordering::Relaxed);
                reapply_effects(&state, &snapshot);
                respond_json(req, 200, &json!({ "ok": true, "settings": snapshot.settings }));
            }
            Err(e) => respond_json(req, 400, &json!({ "error": format!("Invalid settings: {}", e) })),
        }
        return;
    }

    if method == Method::Put && path == "/api/workspaces" {
        let body = read_body(&mut req);
        match serde_json::from_str::<Vec<Workspace>>(&body) {
            Ok(workspaces) => {
                let mut guard = state.store.lock().unwrap();
                guard.workspaces = workspaces;
                if !guard.workspaces.iter().any(|w| w.id == guard.active_workspace_id) {
                    if let Some(first) = guard.workspaces.first() {
                        guard.active_workspace_id = first.id.clone();
                    }
                }
                let _ = save_store(&state.root, &guard);
                state.ws_seq.fetch_add(1, Ordering::Relaxed);
                respond_json(
                    req,
                    200,
                    &json!({ "ok": true, "workspaces": guard.workspaces, "active_workspace_id": guard.active_workspace_id }),
                );
            }
            Err(e) => respond_json(req, 400, &json!({ "error": format!("Invalid workspaces: {}", e) })),
        }
        return;
    }

    if method == Method::Post && path == "/api/workspaces/active" {
        let body = read_body(&mut req);
        if let Ok(v) = serde_json::from_str::<Value>(&body) {
            if let Some(id) = v.get("id").and_then(|x| x.as_str()) {
                let mut guard = state.store.lock().unwrap();
                if guard.workspaces.iter().any(|w| w.id == id) {
                    guard.active_workspace_id = id.to_string();
                    let _ = save_store(&state.root, &guard);
                    state.ws_seq.fetch_add(1, Ordering::Relaxed);
                    respond_json(req, 200, &json!({ "ok": true, "active_workspace_id": id }));
                    return;
                }
            }
        }
        respond_json(req, 400, &json!({ "error": "Invalid workspace id" }));
        return;
    }

    if method == Method::Post && path == "/api/mods/toggle" {
        let body = read_body(&mut req);
        if let Ok(v) = serde_json::from_str::<Value>(&body) {
            let id = v.get("id").and_then(|x| x.as_str()).unwrap_or("");
            let enabled = v.get("enabled").and_then(|x| x.as_bool()).unwrap_or(false);
            let snapshot = {
                let mut guard = state.store.lock().unwrap();
                let mut found = false;
                for m in &mut guard.mods {
                    if m.id == id {
                        m.enabled = enabled;
                        found = true;
                        break;
                    }
                }
                if !found {
                    respond_json(req, 404, &json!({ "error": "Mod not found" }));
                    return;
                }
                if id == "compact-autohide" {
                    guard.settings.appearance.compact_mode = enabled;
                } else if id == "floating-urlbar" {
                    guard.settings.appearance.floating_urlbar = enabled;
                } else if id == "quiet-tabs" {
                    guard.settings.tabs.show_tab_close_on_hover_only = enabled;
                } else if id == "hermes-perimeter" {
                    guard.settings.appearance.frame_border = enabled;
                }
                let _ = save_store(&state.root, &guard);
                guard.clone()
            };
            state.theme_seq.fetch_add(1, Ordering::Relaxed);
            reapply_effects(&state, &snapshot);
            respond_json(req, 200, &json!({ "ok": true, "mods": snapshot.mods, "settings": snapshot.settings }));
            return;
        }
        respond_json(req, 400, &json!({ "error": "Invalid mod payload" }));
        return;
    }

    if method == Method::Get && path == "/api/appearance/background" {
        let fname = state.store.lock().unwrap().settings.appearance.background_file.clone();
        if fname.is_empty() || fname.contains("..") || fname.contains('/') || fname.contains('\\') {
            respond_json(req, 404, &json!({ "error": "No custom background" }));
            return;
        }
        let target = data_dir(&state.root).join(&fname);
        if let Ok(bytes) = fs::read(&target) {
            let mut resp = Response::from_data(bytes).with_status_code(StatusCode(200));
            if let Ok(h) = Header::from_bytes("Content-Type", content_type_for(&fname)) {
                resp = resp.with_header(h);
            }
            if let Ok(h) = Header::from_bytes("Access-Control-Allow-Origin", "*") {
                resp = resp.with_header(h);
            }
            if let Ok(h) = Header::from_bytes("Cache-Control", "no-store") {
                resp = resp.with_header(h);
            }
            let _ = req.respond(resp);
            return;
        }
        respond_json(req, 404, &json!({ "error": "Background file missing" }));
        return;
    }

    if method == Method::Post && path == "/api/appearance/background" {
        let body = read_body_limit(&mut req, 16 * 1024 * 1024);
        let parsed: Value = match serde_json::from_str(&body) {
            Ok(v) => v,
            Err(_) => {
                respond_json(req, 400, &json!({ "error": "Invalid JSON body" }));
                return;
            }
        };
        let filename = parsed.get("filename").and_then(|x| x.as_str()).unwrap_or("bg.png");
        let raw_ext = filename
            .rsplit('.')
            .next()
            .unwrap_or("png")
            .to_ascii_lowercase();
        let ext = match raw_ext.as_str() {
            "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "avif" | "bmp" => raw_ext,
            _ => "png".to_string(),
        };
        let data_url = parsed.get("data_url").and_then(|x| x.as_str()).unwrap_or("");
        let b64 = match data_url.split_once(",") {
            Some((_, rest)) => rest,
            None => data_url,
        };
        let bytes = match decode_base64(b64) {
            Ok(b) if !b.is_empty() => b,
            _ => {
                respond_json(req, 400, &json!({ "error": "Invalid image data" }));
                return;
            }
        };
        let ddir = data_dir(&state.root);
        let _ = fs::create_dir_all(&ddir);
        clear_custom_bg_files(&state.root);
        let saved_name = format!("custombg.{}", ext);
        if fs::write(ddir.join(&saved_name), bytes).is_err() {
            respond_json(req, 500, &json!({ "error": "Failed to save background file" }));
            return;
        }
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(1);
        let url = format!("http://127.0.0.1:47891/api/appearance/background?v={}", ts);
        let snapshot = {
            let mut guard = state.store.lock().unwrap();
            guard.settings.appearance.background_file = saved_name.clone();
            guard.settings.appearance.background_url = url.clone();
            let _ = save_store(&state.root, &guard);
            guard.clone()
        };
        state.theme_seq.fetch_add(1, Ordering::Relaxed);
        reapply_effects(&state, &snapshot);
        respond_json(req, 200, &json!({ "ok": true, "file": saved_name, "url": url, "settings": snapshot.settings }));
        return;
    }

    if method == Method::Get && path.starts_with("/api/workspaces/icon/") {
        let safe_id = sanitize_id(path.trim_start_matches("/api/workspaces/icon/"));
        if safe_id.is_empty() {
            respond_json(req, 400, &json!({ "error": "Invalid workspace id" }));
            return;
        }
        if let Some(target) = find_ws_icon_file(&state.root, &safe_id) {
            if let Ok(bytes) = fs::read(&target) {
                let name = target.file_name().and_then(|n| n.to_str()).unwrap_or("icon.png");
                let mut resp = Response::from_data(bytes).with_status_code(StatusCode(200));
                if let Ok(h) = Header::from_bytes("Content-Type", content_type_for(name)) {
                    resp = resp.with_header(h);
                }
                if let Ok(h) = Header::from_bytes("Access-Control-Allow-Origin", "*") {
                    resp = resp.with_header(h);
                }
                if let Ok(h) = Header::from_bytes("Cache-Control", "no-store") {
                    resp = resp.with_header(h);
                }
                let _ = req.respond(resp);
                return;
            }
        }
        respond_json(req, 404, &json!({ "error": "Workspace icon not found" }));
        return;
    }

    if method == Method::Post && path == "/api/workspaces/icon" {
        let body = read_body_limit(&mut req, 6 * 1024 * 1024);
        let parsed: Value = match serde_json::from_str(&body) {
            Ok(v) => v,
            Err(_) => {
                respond_json(req, 400, &json!({ "error": "Invalid JSON body" }));
                return;
            }
        };
        let ws_id = parsed.get("workspace_id").and_then(|x| x.as_str()).unwrap_or("");
        let safe_id = sanitize_id(ws_id);
        if safe_id.is_empty() {
            respond_json(req, 400, &json!({ "error": "Invalid workspace_id" }));
            return;
        }
        let filename = parsed.get("filename").and_then(|x| x.as_str()).unwrap_or("icon.png");
        let raw_ext = filename.rsplit('.').next().unwrap_or("png").to_ascii_lowercase();
        let ext = match raw_ext.as_str() {
            "png" | "jpg" | "jpeg" | "webp" | "gif" | "svg" | "avif" | "bmp" => raw_ext,
            _ => "png".to_string(),
        };
        let data_url = parsed.get("data_url").and_then(|x| x.as_str()).unwrap_or("");
        let b64 = match data_url.split_once(",") {
            Some((_, rest)) => rest,
            None => data_url,
        };
        let bytes = match decode_base64(b64) {
            Ok(b) if !b.is_empty() => b,
            _ => {
                respond_json(req, 400, &json!({ "error": "Invalid image data" }));
                return;
            }
        };
        let ddir = data_dir(&state.root);
        let _ = fs::create_dir_all(&ddir);
        clear_ws_icon_files(&state.root, &safe_id);
        let saved_name = format!("wsicon-{}.{}", safe_id, ext);
        if fs::write(ddir.join(&saved_name), bytes).is_err() {
            respond_json(req, 500, &json!({ "error": "Failed to save icon" }));
            return;
        }
        let ts = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|d| d.as_secs())
            .unwrap_or(1);
        let url = format!("http://127.0.0.1:47891/api/workspaces/icon/{}?v={}", safe_id, ts);
        let workspaces = {
            let mut guard = state.store.lock().unwrap();
            if let Some(ws) = guard.workspaces.iter_mut().find(|w| sanitize_id(&w.id) == safe_id) {
                ws.icon_url = url.clone();
                let _ = save_store(&state.root, &guard);
            }
            guard.workspaces.clone()
        };
        respond_json(req, 200, &json!({ "ok": true, "url": url, "workspaces": workspaces }));
        state.ws_seq.fetch_add(1, Ordering::Relaxed);
        return;
    }

    if method == Method::Delete && path.starts_with("/api/workspaces/icon/") {
        let safe_id = sanitize_id(path.trim_start_matches("/api/workspaces/icon/"));
        clear_ws_icon_files(&state.root, &safe_id);
        let workspaces = {
            let mut guard = state.store.lock().unwrap();
            if let Some(ws) = guard.workspaces.iter_mut().find(|w| sanitize_id(&w.id) == safe_id) {
                ws.icon_url.clear();
                let _ = save_store(&state.root, &guard);
            }
            guard.workspaces.clone()
        };
        state.ws_seq.fetch_add(1, Ordering::Relaxed);
        respond_json(req, 200, &json!({ "ok": true, "workspaces": workspaces }));
        return;
    }

    if method == Method::Delete && path == "/api/appearance/background" {
        clear_custom_bg_files(&state.root);
        let snapshot = {
            let mut guard = state.store.lock().unwrap();
            guard.settings.appearance.background_file.clear();
            guard.settings.appearance.background_url.clear();
            let _ = save_store(&state.root, &guard);
            guard.clone()
        };
        state.theme_seq.fetch_add(1, Ordering::Relaxed);
        reapply_effects(&state, &snapshot);
        respond_json(req, 200, &json!({ "ok": true, "settings": snapshot.settings }));
        return;
    }

    if method == Method::Post && path == "/api/window/apply-effects" {
        let store = state.store.lock().unwrap().clone();
        reapply_effects(&state, &store);
        respond_json(req, 200, &json!({ "ok": true }));
        return;
    }

    if method == Method::Get && path == "/api/profile/export" {
        let store = state.store.lock().unwrap().clone();
        let val = serde_json::to_value(store).unwrap_or_else(|_| json!({}));
        respond_json(req, 200, &val);
        return;
    }

    if method == Method::Post && path == "/api/profile/import" {
        let body = read_body(&mut req);
        match serde_json::from_str::<VeinStore>(&body) {
            Ok(imported) => {
                {
                    let mut guard = state.store.lock().unwrap();
                    *guard = imported.clone();
                    let _ = save_store(&state.root, &guard);
                }
                state.theme_seq.fetch_add(1, Ordering::Relaxed);
                state.ws_seq.fetch_add(1, Ordering::Relaxed);
                reapply_effects(&state, &imported);
                respond_json(req, 200, &json!({ "ok": true }));
            }
            Err(e) => respond_json(req, 400, &json!({ "error": format!("Invalid backup JSON: {}", e) })),
        }
        return;
    }

    if method == Method::Get && path == "/api/prism/list" {
        let jobs = state.prism.list();
        respond_json(req, 200, &json!({ "ok": true, "jobs": jobs }));
        return;
    }

    if method == Method::Post && path == "/api/prism/start" {
        let body = read_body(&mut req);
        if let Ok(v) = serde_json::from_str::<Value>(&body) {
            let url = v.get("url").and_then(|x| x.as_str()).unwrap_or("").trim().to_string();
            if url.starts_with("http://") || url.starts_with("https://") {
                let filename = v.get("filename").and_then(|x| x.as_str()).map(|s| s.to_string());
                let segments = v.get("segments").and_then(|x| x.as_u64()).unwrap_or(8) as usize;
                let job = state.prism.start(url, filename, segments);
                respond_json(req, 200, &json!({ "ok": true, "job": job }));
                return;
            }
        }
        respond_json(req, 400, &json!({ "error": "Provide a valid http/https URL" }));
        return;
    }

    if method == Method::Post && path == "/api/prism/cancel" {
        let body = read_body(&mut req);
        if let Ok(v) = serde_json::from_str::<Value>(&body) {
            if let Some(id) = v.get("id").and_then(|x| x.as_str()) {
                let ok = state.prism.cancel(id);
                respond_json(req, 200, &json!({ "ok": ok }));
                return;
            }
        }
        respond_json(req, 400, &json!({ "error": "Invalid job id" }));
        return;
    }

    if method == Method::Get && path == "/api/notes" {
        let list = state.notes.lock().unwrap().clone();
        respond_json(req, 200, &json!({ "ok": true, "notes": list }));
        return;
    }

    if method == Method::Put && path == "/api/notes" {
        let body = read_body(&mut req);
        match serde_json::from_str::<Vec<NoteEntry>>(&body) {
            Ok(list) => {
                let mut guard = state.notes.lock().unwrap();
                *guard = list;
                let _ = save_notes(&state.root, &guard);
                respond_json(req, 200, &json!({ "ok": true, "notes": guard.clone() }));
            }
            Err(e) => respond_json(req, 400, &json!({ "error": format!("Invalid notes: {}", e) })),
        }
        return;
    }

    if method == Method::Post && path == "/api/tabs/open" {
        let body = read_body(&mut req);
        if let Ok(v) = serde_json::from_str::<Value>(&body) {
            if let Some(u) = v.get("url").and_then(|x| x.as_str()) {
                let trimmed = u.trim();
                if !trimmed.is_empty() {
                    state.pending_urls.lock().unwrap().push(trimmed.to_string());
                }
            }
        }
        let pid = state.gecko_pid.load(Ordering::Relaxed);
        let baseline = state.baseline_hwnds.lock().unwrap().clone();
        let engine = state.store.lock().unwrap().settings.general.engine.clone();
        focus_vein_windows(pid, Some(&baseline), &engine);
        respond_json(req, 200, &json!({ "ok": true }));
        return;
    }

    if method == Method::Get && path == "/api/seq" {
        let active_ws = state.store.lock().unwrap().active_workspace_id.clone();
        respond_json(
            req,
            200,
            &json!({
                "ok": true,
                "theme_seq": state.theme_seq.load(Ordering::Relaxed),
                "ws_seq": state.ws_seq.load(Ordering::Relaxed),
                "active_workspace_id": active_ws
            }),
        );
        return;
    }

    if method == Method::Get && path == "/api/tabs/pending" {
        let urls: Vec<String> = {
            let mut guard = state.pending_urls.lock().unwrap();
            std::mem::take(&mut *guard)
        };
        respond_json(
            req,
            200,
            &json!({
                "ok": true,
                "urls": urls,
                "theme_seq": state.theme_seq.load(Ordering::Relaxed),
                "ws_seq": state.ws_seq.load(Ordering::Relaxed)
            }),
        );
        return;
    }

    if method == Method::Post && path == "/api/window/focus" {
        let pid = state.gecko_pid.load(Ordering::Relaxed);
        let baseline = state.baseline_hwnds.lock().unwrap().clone();
        let engine = state.store.lock().unwrap().settings.general.engine.clone();
        focus_vein_windows(pid, Some(&baseline), &engine);
        respond_json(req, 200, &json!({ "ok": true }));
        return;
    }

    if method == Method::Post && path == "/api/window/new" {
        state.pending_urls.lock().unwrap().push("__vein_new_window__".to_string());
        respond_json(req, 200, &json!({ "ok": true }));
        return;
    }

    if method == Method::Get && path == "/api/vault/status" {
        let (vault_path, files_count, last_backup) = vault_status();
        respond_json(
            req,
            200,
            &json!({
                "ok": true,
                "vault_path": vault_path,
                "files_count": files_count,
                "last_backup": last_backup
            }),
        );
        return;
    }

    if method == Method::Post && path == "/api/vault/backup" {
        match backup_credentials_vault(&state.root) {
            Ok((count, vdir)) => respond_json(
                req,
                200,
                &json!({
                    "ok": true,
                    "files_count": count,
                    "vault_path": vdir.to_string_lossy().to_string(),
                    "message": format!("Saved {} encrypted login/session file(s) to vault.", count)
                }),
            ),
            Err(err) => respond_json(req, 500, &json!({ "ok": false, "error": err })),
        }
        return;
    }

    if method == Method::Post && path == "/api/vault/restore" {
        match restore_credentials_vault(&state.root, true) {
            Ok((count, vdir)) => respond_json(
                req,
                200,
                &json!({
                    "ok": true,
                    "files_count": count,
                    "vault_path": vdir.to_string_lossy().to_string(),
                    "message": if count > 0 {
                        format!("Restored {} file(s). Restart Vein to reload all logins.", count)
                    } else {
                        "No saved vault backup found yet.".to_string()
                    }
                }),
            ),
            Err(err) => respond_json(req, 500, &json!({ "ok": false, "error": err })),
        }
        return;
    }

    if method == Method::Get && path == "/api/system/platform" {
        let info = platform_info();
        let val = serde_json::to_value(info).unwrap_or_else(|_| json!({}));
        respond_json(req, 200, &val);
        return;
    }

    if method == Method::Post && path == "/api/system/default-browser" {
        let exe = std::env::current_exe().unwrap_or_else(|_| state.root.join("target").join("release").join("vein.exe"));
        let ico = state.root.join("assets").join("vein-flower.ico");
        match register_default_browser(&exe, &ico) {
            Ok(msg) => respond_json(
                req,
                200,
                &json!({ "ok": true, "is_default": is_default_browser(), "message": msg }),
            ),
            Err(err) => respond_json(req, 500, &json!({ "ok": false, "error": err })),
        }
        return;
    }

    respond_json(req, 404, &json!({ "error": "Not found" }));
}

pub fn start_server(state: Arc<AppState>, port: u16) -> Result<u16, String> {
    let bind_addr = format!("127.0.0.1:{}", port);
    let server = Server::http(&bind_addr)
        .or_else(|_| Server::http("127.0.0.1:0"))
        .map_err(|e| format!("Failed to start Vein server: {}", e))?;

    let actual_port = server
        .server_addr()
        .to_ip()
        .map(|ip| ip.port())
        .unwrap_or(port);

    thread::spawn(move || {
        for req in server.incoming_requests() {
            let st = Arc::clone(&state);
            thread::spawn(move || {
                handle_request(req, st);
            });
        }
    });

    Ok(actual_port)
}
