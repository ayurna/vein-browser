#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod config;
mod marionette;
mod notes;
mod osdefault;
mod prism;
mod profile;
mod server;
mod themecss;
mod win32;

use config::{data_dir, load_store, save_store, vein_root_dir};
use marionette::RdpClient;
use notes::load_notes;
use prism::PrismManager;
use profile::{backup_credentials_vault, find_gecko_binary, prepare_profile};
use server::{start_server, AppState};
use std::collections::HashSet;
use std::fs::OpenOptions;
use std::io::Write;
use std::net::{SocketAddr, TcpStream};
use std::path::Path;
use std::process::Command;
use std::sync::atomic::{AtomicU32, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;
use win32::{apply_window_branding_and_effects, set_app_user_model_id, snapshot_mozilla_windows};

const DEFAULT_PORT: u16 = 47891;
const RDP_PORT: u16 = 6000;

fn log_line(root: &Path, msg: &str) {
    let dir = data_dir(root);
    let _ = std::fs::create_dir_all(&dir);
    if let Ok(mut f) = OpenOptions::new().create(true).append(true).open(dir.join("vein.log")) {
        let _ = writeln!(f, "{}", msg);
    }
}

fn try_forward_to_running_instance(port: u16, open_url: Option<&str>) -> bool {
    let addr = SocketAddr::from(([127, 0, 0, 1], port));
    let mut stream = match TcpStream::connect_timeout(&addr, Duration::from_millis(300)) {
        Ok(s) => s,
        Err(_) => return false,
    };
    let _ = stream.set_read_timeout(Some(Duration::from_millis(800)));
    let _ = stream.set_write_timeout(Some(Duration::from_millis(800)));
    let (path, body) = match open_url {
        Some(u) => (
            "/api/tabs/open",
            serde_json::json!({ "url": u }).to_string(),
        ),
        None => ("/api/window/new", "{}".to_string()),
    };
    let req = format!(
        "POST {} HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{}",
        path,
        port,
        body.len(),
        body
    );
    if stream.write_all(req.as_bytes()).is_err() {
        return false;
    }
    let _ = stream.flush();
    true
}

fn main() {
    set_app_user_model_id();

    let args: Vec<String> = std::env::args().collect();
    let server_only = args.iter().any(|a| a == "--server-only");
    let prepare_only = args.iter().any(|a| a == "--prepare-only");
    let brand_only = args.iter().any(|a| a == "--brand-only");
    let open_url = args
        .windows(2)
        .find(|w| w[0] == "--url")
        .map(|w| w[1].clone())
        .or_else(|| {
            args.iter()
                .skip(1)
                .find(|a| a.starts_with("http://") || a.starts_with("https://") || a.ends_with(".htm") || a.ends_with(".html"))
                .cloned()
        });

    if !server_only && !prepare_only && !brand_only {
        if try_forward_to_running_instance(DEFAULT_PORT, open_url.as_deref()) {
            return;
        }
    }

    let root = vein_root_dir();
    let mut store = load_store(&root);
    let ico_path = root.join("assets").join("vein-flower.ico");
    let exe_path = std::env::current_exe().unwrap_or_else(|_| root.join("target").join("release").join("vein.exe"));

    if brand_only {
        let handles = apply_window_branding_and_effects(
            0,
            None,
            &ico_path,
            &exe_path,
            "firefox",
            &store.settings.appearance,
            true,
        );
        log_line(&root, &format!("brand-only applied to {} window(s)", handles.len()));
        return;
    }

    if let Some(pos) = args.iter().position(|a| a == "--engine") {
        if let Some(eng) = args.get(pos + 1) {
            if eng == "firefox" || eng == "zen" {
                store.settings.general.engine = eng.clone();
                let _ = save_store(&root, &store);
            }
        }
    }

    let profile = match prepare_profile(&root, &store) {
        Ok(p) => p,
        Err(e) => {
            eprintln!("Failed to prepare Vein profile: {}", e);
            std::process::exit(1);
        }
    };

    if prepare_only {
        println!("Prepared Vein profile at {}", profile.display());
        return;
    }

    let baseline = snapshot_mozilla_windows();

    let state = Arc::new(AppState {
        root: root.clone(),
        store: Mutex::new(store.clone()),
        notes: Mutex::new(load_notes(&root)),
        gecko_pid: AtomicU32::new(0),
        baseline_hwnds: Mutex::new(baseline.clone()),
        pending_urls: Mutex::new(Vec::new()),
        theme_seq: AtomicU64::new(0),
        ws_seq: AtomicU64::new(0),
        prism: PrismManager::new(),
    });

    let port = match start_server(Arc::clone(&state), DEFAULT_PORT) {
        Ok(p) => p,
        Err(e) => {
            eprintln!("{}", e);
            std::process::exit(1);
        }
    };

    if server_only {
        println!("Vein backend running on http://127.0.0.1:{}", port);
        loop {
            thread::sleep(Duration::from_secs(3600));
        }
    }

    let gecko_bin = match find_gecko_binary(&root, &store) {
        Some(bin) => bin,
        None => {
            eprintln!("Runtime binary was not found on this system.");
            std::process::exit(2);
        }
    };

    let mut cmd = Command::new(&gecko_bin);
    cmd.env("MOZ_APP_REMOTINGNAME", "vein-browser")
        .arg("--profile")
        .arg(&profile)
        .arg("--start-debugger-server")
        .arg(RDP_PORT.to_string())
        .arg("--new-instance");

    if let Some(u) = &open_url {
        cmd.arg(u);
    } else {
        cmd.arg("about:blank");
    }

    let child = match cmd.spawn() {
        Ok(c) => c,
        Err(e) => {
            eprintln!("Failed to launch runtime: {}", e);
            std::process::exit(3);
        }
    };

    let pid = child.id();
    state.gecko_pid.store(pid, Ordering::Relaxed);

    let ext_dir = root.join("extension");
    if ext_dir.join("manifest.json").exists() {
        let ext_clone = ext_dir.clone();
        let root_m = root.clone();
        let alive = Arc::clone(&state);
        thread::spawn(move || {
            let mut client_opt: Option<RdpClient> = None;
            let mut installed_once = false;
            loop {
                if alive.gecko_pid.load(Ordering::Relaxed) == 0 {
                    break;
                }
                if client_opt.is_none() {
                    match RdpClient::connect_with_retry(RDP_PORT, Duration::from_secs(20)) {
                        Ok(c) => client_opt = Some(c),
                        Err(e) => {
                            if !installed_once {
                                log_line(&root_m, &format!("rdp connect failed: {}", e));
                            }
                            thread::sleep(Duration::from_secs(5));
                            continue;
                        }
                    }
                }
                if let Some(client) = client_opt.as_mut() {
                    let needs_install = if !installed_once {
                        true
                    } else {
                        match client.is_addon_present("vein@local.browser") {
                            Ok(present) => !present,
                            Err(_) => {
                                client_opt = None;
                                thread::sleep(Duration::from_secs(3));
                                continue;
                            }
                        }
                    };
                    if needs_install {
                        match client.install_temp_addon(&ext_clone) {
                            Ok(addon_id) => {
                                if !installed_once {
                                    log_line(&root_m, &format!("installed addon {}", addon_id));
                                } else {
                                    log_line(&root_m, &format!("restored permanent addon {}", addon_id));
                                }
                                installed_once = true;
                            }
                            Err(e) => {
                                log_line(&root_m, &format!("addon install failed: {}", e));
                                client_opt = None;
                            }
                        }
                    }
                }
                thread::sleep(Duration::from_secs(15));
            }
        });
    }

    let mut branded_once: HashSet<isize> = HashSet::new();
    let mut ever_found = false;
    let mut empty_ticks = 0u32;
    let alive_flag = Arc::clone(&state);

    loop {
        let (engine, appearance) = {
            let guard = state.store.lock().unwrap();
            (guard.settings.general.engine.clone(), guard.settings.appearance.clone())
        };

        let handles = apply_window_branding_and_effects(
            pid,
            Some(&baseline),
            &ico_path,
            &exe_path,
            &engine,
            &appearance,
            false,
        );

        let mut new_hwnd = false;
        for h in &handles {
            if branded_once.insert(*h) {
                new_hwnd = true;
            }
        }

        if new_hwnd {
            apply_window_branding_and_effects(
                pid,
                Some(&baseline),
                &ico_path,
                &exe_path,
                &engine,
                &appearance,
                true,
            );
            log_line(&root, &format!("branded {} window(s)", handles.len()));
        }

        if !handles.is_empty() {
            ever_found = true;
            empty_ticks = 0;
        } else {
            empty_ticks += 1;
            if ever_found && empty_ticks > 8 {
                break;
            }
            if !ever_found && empty_ticks > 40 {
                break;
            }
        }

        thread::sleep(Duration::from_millis(900));
    }
    alive_flag.gecko_pid.store(0, Ordering::Relaxed);
    thread::sleep(Duration::from_millis(500));
    if let Ok((count, vdir)) = backup_credentials_vault(&root) {
        if count > 0 {
            log_line(&root, &format!("saved {} vault file(s) to {}", count, vdir.display()));
        }
    }
}
