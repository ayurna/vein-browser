use crate::config::VeinStore;
use crate::themecss::{generate_user_chrome, generate_user_content};
use std::fs;
use std::path::{Path, PathBuf};

pub fn profile_dir(root: &Path) -> PathBuf {
    root.join("data").join("vein-profile")
}

pub fn find_gecko_binary(root: &Path, store: &VeinStore) -> Option<PathBuf> {
    let g = &store.settings.general;
    if g.engine == "custom" && !g.custom_engine_path.trim().is_empty() {
        let p = PathBuf::from(g.custom_engine_path.trim());
        if p.exists() {
            return Some(p);
        }
    }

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
    let is_light = s.appearance.theme_preset == "paper-light";
    let theme_int = if is_light { 1 } else { 0 };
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
user_pref("sidebar.main.tools", "bookmarks,history");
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
user_pref("ui.systemUsesDarkTheme", {system_dark});
user_pref("layout.css.prefers-color-scheme.content-override", {theme_int});
user_pref("browser.theme.content-theme", {theme_int});
user_pref("browser.theme.toolbar-theme", {theme_int});
user_pref("general.smoothScroll", {smooth});
user_pref("general.smoothScroll.msdPhysics.enabled", {smooth});
user_pref("layers.acceleration.disabled", {hw});
user_pref("gfx.webrender.all", true);
user_pref("browser.startup.page", 0);
user_pref("browser.newtabpage.activity-stream.feeds.topsites", false);
user_pref("browser.newtabpage.activity-stream.showSearch", false);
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
user_pref("network.http.max-connections", 900);
user_pref("network.http.max-persistent-connections-per-server", 16);
user_pref("network.http.max-urgent-start-excessive-connections-per-host", 8);
user_pref("network.http.pacing.requests.enabled", false);
user_pref("network.buffer.cache.size", 65536);
user_pref("network.buffer.cache.count", 128);
user_pref("network.dns.disablePrefetch", false);
user_pref("network.prefetch-next", true);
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

pub fn write_chrome_stylesheets(profile: &Path, store: &VeinStore) -> std::io::Result<()> {
    let chrome_dir = profile.join("chrome");
    fs::create_dir_all(&chrome_dir)?;
    fs::write(chrome_dir.join("userChrome.css"), generate_user_chrome(store))?;
    fs::write(chrome_dir.join("userContent.css"), generate_user_content(store))?;
    let icons_dir = chrome_dir.join("icons").join("default");
    let _ = fs::create_dir_all(&icons_dir);
    if let Some(root) = profile.parent().and_then(|p| p.parent()) {
        let src_ico = root.join("assets").join("vein-flower.ico");
        if src_ico.exists() {
            let _ = fs::copy(&src_ico, icons_dir.join("main-window.ico"));
        }
        let src_png = root.join("assets").join("icon-32.png");
        if src_png.exists() {
            let _ = fs::copy(&src_png, chrome_dir.join("vein-icon.png"));
        }
    }
    Ok(())
}

pub fn prepare_profile(root: &Path, store: &VeinStore) -> std::io::Result<PathBuf> {
    let profile = profile_dir(root);
    fs::create_dir_all(&profile)?;
    write_user_js(&profile, store)?;
    write_chrome_stylesheets(&profile, store)?;
    Ok(profile)
}
