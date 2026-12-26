use crate::config::{save_store, VeinSettings, VeinStore, Workspace};
use crate::notes::{save_notes, NoteEntry};
use crate::osdefault::{is_default_browser, platform_info, register_default_browser};
use crate::prism::PrismManager;
use crate::profile::{prepare_profile, profile_dir, write_chrome_stylesheets, write_user_js};
use crate::win32::apply_window_branding_and_effects;
use serde_json::{json, Value};
use std::fs;
use std::io::Read;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use tiny_http::{Header, Method, Request, Response, Server, StatusCode};

pub struct AppState {
    pub root: PathBuf,
    pub store: Mutex<VeinStore>,
    pub notes: Mutex<Vec<NoteEntry>>,
    pub gecko_pid: AtomicU32,
    pub baseline_hwnds: Mutex<Vec<isize>>,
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

fn read_body(req: &mut Request) -> String {
    let mut buf = String::new();
    let _ = req.as_reader().take(2 * 1024 * 1024).read_to_string(&mut buf);
    buf
}

fn content_type_for(name: &str) -> &'static str {
    if name.ends_with(".png") {
        "image/png"
    } else if name.ends_with(".jpg") || name.ends_with(".jpeg") {
        "image/jpeg"
    } else if name.ends_with(".ico") {
        "image/x-icon"
    } else if name.ends_with(".svg") {
        "image/svg+xml"
    } else {
        "application/octet-stream"
    }
}

fn reapply_effects(state: &AppState, store: &VeinStore) {
    let prof = profile_dir(&state.root);
    if prof.exists() {
        let _ = write_user_js(&prof, store);
        let _ = write_chrome_stylesheets(&prof, store);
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
            reapply_effects(&state, &snapshot);
            respond_json(req, 200, &json!({ "ok": true, "mods": snapshot.mods, "settings": snapshot.settings }));
            return;
        }
        respond_json(req, 400, &json!({ "error": "Invalid mod payload" }));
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
