use crate::config::{data_dir, VeinStore};
use crate::themecss::{generate_user_chrome, generate_user_content};
use std::fs;
use std::path::{Path, PathBuf};

pub fn profile_dir(root: &Path) -> PathBuf {
    data_dir(root).join("vein-profile")
}

pub fn find_gecko_binary(root: &Path, store: &VeinStore) -> Option<PathBuf> {
    let g = &store.settings.general;
    if g.engine == "custom" && !g.custom_engine_path.trim().is_empty() {
        let p = PathBuf::from(g.custom_engine_path.trim());
        if p.exists() {
            return Some(p);
        }
    }

    #[cfg(target_os = "macos")]
    {
        let mac_candidates = [
            root.join("runtime").join("VeinCore.app").join("Contents").join("MacOS").join("firefox"),
            root.join("runtime").join("firefox"),
            PathBuf::from("/Applications/Firefox.app/Contents/MacOS/firefox"),
            PathBuf::from("/Applications/Firefox Developer Edition.app/Contents/MacOS/firefox"),
        ];
        for p in mac_candidates {
            if p.exists() {
                return Some(p);
            }
        }
        if let Ok(home) = std::env::var("HOME") {
            let user_ff = PathBuf::from(home).join("Applications/Firefox.app/Contents/MacOS/firefox");
            if user_ff.exists() {
                return Some(user_ff);
            }
        }
        if g.engine == "zen" {
            let zen = PathBuf::from("/Applications/Zen.app/Contents/MacOS/zen");
            if zen.exists() {
                return Some(zen);
            }
        }
        return None;
    }

    #[cfg(all(unix, not(target_os = "macos")))]
    {
        let unix_candidates = [
            root.join("runtime").join("firefox"),
            PathBuf::from("/usr/lib/firefox/firefox"),
            PathBuf::from("/usr/local/lib/firefox/firefox"),
            PathBuf::from("/usr/bin/firefox"),
        ];
        for p in unix_candidates {
            if p.exists() {
                return Some(p);
            }
        }
        return None;
    }

    #[cfg(windows)]
    {
        let local_runtime = root.join("runtime").join("vein-core.exe");
        if local_runtime.exists() {
            return Some(local_runtime);
        }

    let firefox_candidates = [
        r"C:\Program Files\Mozilla Firefox\firefox.exe",
        r"C:\Program Files (x86)\Mozilla Firefox\firefox.exe",
    ];
    let zen_candidates = [
        r"C:\Program Files\Zen Browser\zen.exe",
        r"C:\Program Files (x86)\Zen Browser\zen.exe",
    ];

    let ordered: Vec<&str> = if g.engine == "zen" {
        zen_candidates
            .iter()
            .chain(firefox_candidates.iter())
            .copied()
            .collect()
    } else {
        firefox_candidates
            .iter()
            .chain(zen_candidates.iter())
            .copied()
            .collect()
    };

    for c in ordered {
        let p = PathBuf::from(c);
        if p.exists() {
            return Some(p);
        }
    }

    if let Ok(local) = std::env::var("LOCALAPPDATA") {
        let base = PathBuf::from(local);
        let extra = if g.engine == "zen" {
            vec![
                base.join("Zen Browser").join("zen.exe"),
                base.join("Mozilla Firefox").join("firefox.exe"),
            ]
        } else {
            vec![
                base.join("Mozilla Firefox").join("firefox.exe"),
                base.join("Zen Browser").join("zen.exe"),
            ]
        };
        for p in extra {
            if p.exists() {
                return Some(p);
            }
        }
    }

    None
    }
}

pub fn write_user_js(profile: &Path, store: &VeinStore) -> std::io::Result<()> {
    let s = &store.settings;
    let vertical = if s.tabs.vertical_tabs { "true" } else { "false" };
    let split = if s.tabs.split_view_enabled { "true" } else { "false" };
    let hover = if s.tabs.tab_hover_preview { "true" } else { "false" };
    let smooth = if s.general.smooth_scroll { "true" } else { "false" };
    let hw = if s.general.hardware_accel { "false" } else { "true" };
    let mica = if s.appearance.glass_backdrop != "none" { "true" } else { "false" };
    let backdrop_pref = match s.appearance.glass_backdrop.as_str() {
        "acrylic" => 3,
        "tabbed" => 4,
        "none" => 1,
        _ => 2,
    };
    let sidebar_pos = if s.appearance.sidebar_side == "right" { "false" } else { "true" };
    let is_light = s.appearance.theme_mode == "light"
        || (s.appearance.theme_mode != "dark" && s.appearance.theme_preset == "paper-light");
    let theme_int = if s.appearance.theme_mode == "auto" { 2 } else if is_light { 1 } else { 0 };
    let system_dark = if is_light { 0 } else { 1 };
    let doh_mode = if s.privacy.dns_over_https { 2 } else { 0 };
    let https_only = if s.privacy.https_only { "true" } else { "false" };
    let tracking = if s.privacy.tracking_protection == "strict" { "strict" } else { "standard" };
    let dnt = if s.privacy.send_dnt { "true" } else { "false" };
    let telemetry_off = if s.privacy.telemetry_disabled { "false" } else { "true" };
    let webgl_off = if s.privacy.webgl_enabled { "false" } else { "true" };
    let _startup_page = match s.general.startup_mode.as_str() {
        "restore" => 3,
        _ => 1,
    };

    let content = format!(
        r#"user_pref("toolkit.legacyUserProfileCustomizations.stylesheets", true);
user_pref("svg.context-properties.content.enabled", true);
user_pref("layout.css.backdrop-filter.enabled", true);
user_pref("layout.css.has-selector.enabled", true);
user_pref("sidebar.revamp", true);
user_pref("sidebar.verticalTabs", {vertical});
user_pref("sidebar.revamp.round-content-area", true);
user_pref("sidebar.position_start", {sidebar_pos});
user_pref("sidebar.visibility", "always-show");
user_pref("sidebar.main.tools", "bookmarks,history,vein@local.browser");
user_pref("sidebar.installed.extensions", "vein@local.browser");
user_pref("browser.ml.enable", false);
user_pref("browser.ml.chat.enabled", false);
user_pref("browser.ml.chat.sidebar", false);
user_pref("identity.fxaccounts.enabled", false);
user_pref("browser.tabs.splitView.enabled", {split});
user_pref("browser.tabs.groups.enabled", true);
user_pref("browser.tabs.hoverPreview.enabled", {hover});
user_pref("browser.tabs.inTitlebar", 1);
user_pref("browser.tabs.allow_transparent_browser", true);
user_pref("widget.windows.mica", {mica});
user_pref("widget.windows.mica.toplevel-backdrop", {backdrop_pref});
user_pref("widget.windows.mica.popups", 1);
user_pref("widget.transparent-windows", {mica});
user_pref("ui.systemUsesDarkTheme", {system_dark});
user_pref("layout.css.prefers-color-scheme.content-override", {theme_int});
user_pref("browser.theme.content-theme", {theme_int});
user_pref("browser.theme.toolbar-theme", {theme_int});
user_pref("general.smoothScroll", {smooth});
user_pref("general.smoothScroll.msdPhysics.enabled", {smooth});
user_pref("layers.acceleration.disabled", {hw});
user_pref("gfx.webrender.all", true);
user_pref("browser.startup.page", 0);
user_pref("browser.startup.homepage", "about:blank");
user_pref("browser.startup.homepage_override.mstone", "ignore");
user_pref("browser.newtabpage.activity-stream.feeds.topsites", false);
user_pref("browser.newtabpage.activity-stream.showSearch", false);
user_pref("browser.newtabpage.activity-stream.showWeather", false);
user_pref("browser.newtabpage.activity-stream.system.showWeather", false);
user_pref("browser.newtabpage.activity-stream.feeds.weatherfeed", false);
user_pref("browser.newtabpage.activity-stream.feeds.section.highlights", false);
user_pref("browser.newtabpage.activity-stream.feeds.system.topstories", false);
user_pref("browser.newtabpage.activity-stream.discoverystream.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.system.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.lists.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.focusTimer.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.worldClock.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.weather.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.system.weather.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.sportsWidget.enabled", false);
user_pref("browser.newtabpage.activity-stream.widgets.system.sportsWidget.enabled", false);
user_pref("browser.newtabpage.activity-stream.newtabWallpapers.enabled", false);
user_pref("browser.newtabpage.activity-stream.newtabWallpapers.v2.enabled", false);
user_pref("browser.newtabpage.activity-stream.trainhopAddon.enabled", false);
user_pref("browser.newtabpage.activity-stream.logo.enabled", false);
user_pref("extensions.systemAddon.update.enabled", false);
user_pref("app.normandy.enabled", false);
user_pref("app.shield.optoutstudies.enabled", false);
user_pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.addons", false);
user_pref("browser.newtabpage.activity-stream.asrouter.userprefs.cfr.features", false);
user_pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
user_pref("browser.newtabpage.activity-stream.default.sites", "");
user_pref("browser.newtabpage.activity-stream.improvesearch.handoffToAwesomebar", false);
user_pref("browser.newtabpage.activity-stream.showSponsoredCheckboxes", false);
user_pref("browser.urlbar.scotchBonnet.enableOverride", false);
user_pref("browser.urlbar.groupLabels.enabled", false);
user_pref("browser.urlbar.quicksuggest.enabled", false);
user_pref("browser.urlbar.quicksuggest.dataCollection.enabled", false);
user_pref("browser.urlbar.suggest.quicksuggest.nonsponsored", false);
user_pref("browser.urlbar.suggest.quicksuggest.sponsored", false);
user_pref("browser.urlbar.suggest.trending", false);
user_pref("browser.urlbar.suggest.weather", false);
user_pref("browser.urlbar.suggest.mdn", false);
user_pref("browser.urlbar.suggest.addons", false);
user_pref("browser.urlbar.suggest.yelp", false);
user_pref("browser.urlbar.suggest.engines", false);
user_pref("browser.urlbar.suggest.pocket", false);
user_pref("browser.urlbar.suggest.topsites", false);
user_pref("browser.urlbar.showSearchSuggestionsFirst", false);
user_pref("browser.urlbar.fakespot.featureGate", false);
user_pref("browser.shell.checkDefaultBrowser", false);
user_pref("browser.aboutwelcome.enabled", false);
user_pref("browser.startup.firstrunSkipsHomepage", true);
user_pref("browser.sessionstore.resume_from_crash", false);
user_pref("browser.sessionstore.max_resumed_crashes", 0);
user_pref("browser.toolbars.bookmarks.visibility", "never");
user_pref("network.http.max-connections", 400);
user_pref("network.http.max-persistent-connections-per-server", 12);
user_pref("network.http.max-urgent-start-excessive-connections-per-host", 6);
user_pref("network.http.pacing.requests.enabled", false);
user_pref("network.http.speculative-parallel-limit", 0);
user_pref("network.buffer.cache.size", 32768);
user_pref("network.buffer.cache.count", 64);
user_pref("network.dns.disablePrefetch", true);
user_pref("network.prefetch-next", false);
user_pref("network.predictor.enabled", false);
user_pref("dom.ipc.processCount", 2);
user_pref("dom.ipc.processPrelaunch.enabled", false);
user_pref("browser.tabs.unloadOnLowMemory", true);
user_pref("browser.cache.memory.capacity", 65536);
user_pref("browser.cache.disk.capacity", 262144);
user_pref("image.mem.decode_bytes_at_a_time", 65536);
user_pref("browser.sessionstore.interval", 60000);
user_pref("accessibility.force_disabled", 1);
user_pref("extensions.getAddons.cache.enabled", false);
user_pref("browser.download.useDownloadDir", true);
user_pref("extensions.pocket.enabled", false);
user_pref("browser.newtabpage.activity-stream.showSponsored", false);
user_pref("browser.newtabpage.activity-stream.showSponsoredTopSites", false);
user_pref("browser.newtabpage.activity-stream.feeds.telemetry", false);
user_pref("browser.newtabpage.activity-stream.telemetry", false);
user_pref("browser.contentblocking.category", "{tracking}");
user_pref("network.trr.mode", {doh_mode});
user_pref("dom.security.https_only_mode", {https_only});
user_pref("privacy.donottrackheader.enabled", {dnt});
user_pref("signon.rememberSignons", true);
user_pref("signon.autofillForms", true);
user_pref("signon.generation.enabled", true);
user_pref("network.cookie.lifetimePolicy", 0);
user_pref("privacy.sanitize.sanitizeOnShutdown", false);
user_pref("privacy.clearOnShutdown.cookies", false);
user_pref("privacy.clearOnShutdown.sessions", false);
user_pref("privacy.clearOnShutdown.offlineApps", false);
user_pref("privacy.clearOnShutdown.cache", false);
user_pref("privacy.clearOnShutdown.formdata", false);
user_pref("privacy.clearOnShutdown.history", false);
user_pref("privacy.clearOnShutdown.siteSettings", false);
user_pref("privacy.clearOnShutdown_v2.cookiesAndStorage", false);
user_pref("privacy.clearOnShutdown_v2.browsingHistoryAndDownloads", false);
user_pref("privacy.clearOnShutdown_v2.cache", false);
user_pref("privacy.clearOnShutdown_v2.formdata", false);
user_pref("privacy.clearOnShutdown_v2.siteSettings", false);
user_pref("datareporting.healthreport.uploadEnabled", {telemetry_off});
user_pref("toolkit.telemetry.enabled", {telemetry_off});
user_pref("webgl.disabled", {webgl_off});
user_pref("devtools.chrome.enabled", true);
user_pref("devtools.debugger.remote-enabled", true);
user_pref("devtools.debugger.force-local", true);
user_pref("devtools.debugger.prompt-connection", false);
"#
    );

    fs::write(profile.join("user.js"), content)
}

pub fn write_chrome_stylesheets(root: &Path, profile: &Path, store: &VeinStore) -> std::io::Result<()> {
    let chrome_dir = profile.join("chrome");
    fs::create_dir_all(&chrome_dir)?;
    fs::write(chrome_dir.join("userChrome.css"), generate_user_chrome(store))?;
    fs::write(chrome_dir.join("userContent.css"), generate_user_content(store))?;
    let icons_dir = chrome_dir.join("icons").join("default");
    let _ = fs::create_dir_all(&icons_dir);
    let src_ico = root.join("assets").join("vein-flower.ico");
    if src_ico.exists() {
        let _ = fs::copy(&src_ico, icons_dir.join("main-window.ico"));
    }
    let src_png = root.join("assets").join("icon-32.png");
    if src_png.exists() {
        let _ = fs::copy(&src_png, chrome_dir.join("vein-icon.png"));
    }
    Ok(())
}

pub fn prepare_profile(root: &Path, store: &VeinStore) -> std::io::Result<PathBuf> {
    let profile = profile_dir(root);
    fs::create_dir_all(&profile)?;
    let _ = fs::remove_file(profile.join("extensions").join("newtab@mozilla.org.xpi"));
    for cache_name in [
        "activity-stream.weather_feed.json",
        "activity-stream.frecency_boost_cache.json",
        "activity-stream.inferred_personalization_feed.json",
        "activity-stream.shortcut_cache.json",
    ] {
        let _ = fs::remove_file(profile.join(cache_name));
    }
    let _ = restore_credentials_vault(root, false);
    write_user_js(&profile, store)?;
    write_chrome_stylesheets(root, &profile, store)?;
    Ok(profile)
}

const VAULT_PROFILE_FILES: &[&str] = &[
    "cookies.sqlite",
    "cookies.sqlite-wal",
    "logins.json",
    "key4.db",
    "cert9.db",
    "places.sqlite",
    "places.sqlite-wal",
    "permissions.sqlite",
    "formhistory.sqlite",
    "webappsstore.sqlite",
];

const VAULT_DATA_FILES: &[&str] = &["store.json", "notes.json"];

pub fn vault_dir() -> PathBuf {
    #[cfg(windows)]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            return PathBuf::from(appdata).join("Vein").join("vault");
        }
    }
    #[cfg(target_os = "macos")]
    {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home)
                .join("Library")
                .join("Application Support")
                .join("Vein")
                .join("vault");
        }
    }
    #[cfg(not(any(windows, target_os = "macos")))]
    {
        if let Ok(home) = std::env::var("HOME") {
            return PathBuf::from(home).join(".config").join("vein").join("vault");
        }
    }
    PathBuf::from("data").join("vault")
}

pub fn backup_credentials_vault(root: &Path) -> Result<(usize, PathBuf), String> {
    let prof = profile_dir(root);
    let data = data_dir(root);
    let vdir = vault_dir();
    let vprof = vdir.join("profile");
    fs::create_dir_all(&vprof).map_err(|e| format!("Cannot create vault: {}", e))?;

    let mut count = 0usize;
    for name in VAULT_PROFILE_FILES {
        let src = prof.join(name);
        if src.exists() {
            if fs::copy(&src, vprof.join(name)).is_ok() {
                count += 1;
            }
        }
    }
    for name in VAULT_DATA_FILES {
        let src = data.join(name);
        if src.exists() {
            if fs::copy(&src, vdir.join(name)).is_ok() {
                count += 1;
            }
        }
    }

    let now = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    let _ = fs::write(vdir.join("lastbackup.txt"), now.to_string());
    Ok((count, vdir))
}

pub fn restore_credentials_vault(root: &Path, force: bool) -> Result<(usize, PathBuf), String> {
    let vdir = vault_dir();
    let vprof = vdir.join("profile");
    if !vprof.exists() {
        return Ok((0, vdir));
    }
    let prof = profile_dir(root);
    let data = data_dir(root);
    let already_has_logins = prof.join("cookies.sqlite").exists() || prof.join("key4.db").exists();
    if !force && already_has_logins {
        return Ok((0, vdir));
    }

    fs::create_dir_all(&prof).map_err(|e| format!("Cannot create profile dir: {}", e))?;
    fs::create_dir_all(&data).map_err(|e| format!("Cannot create data dir: {}", e))?;

    let mut count = 0usize;
    for name in VAULT_PROFILE_FILES {
        let src = vprof.join(name);
        if src.exists() {
            if fs::copy(&src, prof.join(name)).is_ok() {
                count += 1;
            }
        }
    }
    for name in VAULT_DATA_FILES {
        let src = vdir.join(name);
        if src.exists() && (force || !data.join(name).exists()) {
            if fs::copy(&src, data.join(name)).is_ok() {
                count += 1;
            }
        }
    }
    Ok((count, vdir))
}

pub fn vault_status() -> (String, usize, u64) {
    let vdir = vault_dir();
    let vprof = vdir.join("profile");
    let mut count = 0usize;
    for name in VAULT_PROFILE_FILES {
        if vprof.join(name).exists() {
            count += 1;
        }
    }
    for name in VAULT_DATA_FILES {
        if vdir.join(name).exists() {
            count += 1;
        }
    }
    let ts = fs::read_to_string(vdir.join("lastbackup.txt"))
        .ok()
        .and_then(|s| s.trim().parse::<u64>().ok())
        .unwrap_or(0);
    (vdir.to_string_lossy().to_string(), count, ts)
}
