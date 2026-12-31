use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VeinSettings {
    pub general: GeneralSettings,
    pub appearance: AppearanceSettings,
    pub tabs: TabSettings,
    pub privacy: PrivacySettings,
    pub shortcuts: Vec<ShortcutEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GeneralSettings {
    pub engine: String,
    pub custom_engine_path: String,
    pub search_engine: String,
    pub startup_mode: String,
    pub smooth_scroll: bool,
    pub hardware_accel: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CustomUiPack {
    pub id: String,
    pub name: String,
    pub css: String,
    pub enabled: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ThemeStop {
    pub x: f32,
    pub y: f32,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct AppearanceSettings {
    pub theme_preset: String,
    pub glass_backdrop: String,
    pub glass_opacity: u32,
    pub window_radius: u32,
    #[serde(default = "default_box_style")]
    pub box_style: String,
    pub content_padding: u32,
    pub sidebar_side: String,
    pub sidebar_width: u32,
    pub compact_mode: bool,
    pub floating_urlbar: bool,
    pub ascii_background: bool,
    pub ascii_density: u32,
    #[serde(default = "default_halftone_speed")]
    pub halftone_speed: u32,
    #[serde(default = "default_true")]
    pub pfp_home_art: bool,
    pub grain_overlay: bool,
    pub frame_border: bool,
    pub show_clock: bool,
    #[serde(default)]
    pub custom_css: String,
    #[serde(default)]
    pub custom_ui_packs: Vec<CustomUiPack>,
    #[serde(default)]
    pub background_url: String,
    #[serde(default)]
    pub background_file: String,
    #[serde(default = "default_bg_fit")]
    pub background_fit: String,
    #[serde(default)]
    pub background_blur: u32,
    #[serde(default = "default_bg_dim")]
    pub background_dim: u32,
    #[serde(default = "default_true")]
    pub background_on_sidebar: bool,
    #[serde(default = "default_theme_mode")]
    pub theme_mode: String,
    #[serde(default)]
    pub theme_stops: Vec<ThemeStop>,
    #[serde(default = "default_theme_angle")]
    pub theme_angle: u32,
    #[serde(default = "default_theme_strength")]
    pub theme_strength: u32,
    #[serde(default = "default_true")]
    pub theme_tint_web: bool,
}

fn default_theme_mode() -> String {
    "dark".to_string()
}

fn default_theme_angle() -> u32 {
    135
}

fn default_theme_strength() -> u32 {
    55
}

fn default_bg_fit() -> String {
    "cover".to_string()
}

fn default_bg_dim() -> u32 {
    38
}

fn default_halftone_speed() -> u32 {
    50
}

fn default_true() -> bool {
    true
}

fn default_box_style() -> String {
    "soft".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TabSettings {
    pub vertical_tabs: bool,
    pub split_view_enabled: bool,
    pub tab_hover_preview: bool,
    pub show_tab_close_on_hover_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PrivacySettings {
    pub tracking_protection: String,
    pub dns_over_https: bool,
    pub send_dnt: bool,
    pub telemetry_disabled: bool,
    pub webgl_enabled: bool,
    pub https_only: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ShortcutEntry {
    pub id: String,
    pub label: String,
    pub keys: String,
    pub category: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Workspace {
    pub id: String,
    pub name: String,
    pub code: String,
    pub default_url: String,
    pub essentials: Vec<PinnedSite>,
    #[serde(default)]
    pub emoji: String,
    #[serde(default)]
    pub icon_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PinnedSite {
    pub title: String,
    pub url: String,
    pub code: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VeinMod {
    pub id: String,
    pub name: String,
    pub author: String,
    pub version: String,
    pub category: String,
    pub description: String,
    pub enabled: bool,
    pub tags: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VeinStore {
    pub settings: VeinSettings,
    pub workspaces: Vec<Workspace>,
    pub active_workspace_id: String,
    pub mods: Vec<VeinMod>,
}

impl Default for VeinSettings {
    fn default() -> Self {
        Self {
            general: GeneralSettings {
                engine: "firefox".to_string(),
                custom_engine_path: String::new(),
                search_engine: "duckduckgo".to_string(),
                startup_mode: "newtab".to_string(),
                smooth_scroll: true,
                hardware_accel: true,
            },
            appearance: AppearanceSettings {
                theme_preset: "obsidian-glass".to_string(),
                glass_backdrop: "acrylic".to_string(),
                glass_opacity: 72,
                window_radius: 14,
                box_style: "soft".to_string(),
                content_padding: 6,
                sidebar_side: "left".to_string(),
                sidebar_width: 236,
                compact_mode: false,
                floating_urlbar: true,
                ascii_background: true,
                ascii_density: 64,
                halftone_speed: 50,
                pfp_home_art: true,
                grain_overlay: true,
                frame_border: true,
                show_clock: true,
                custom_css: String::new(),
                custom_ui_packs: Vec::new(),
                background_url: String::new(),
                background_file: String::new(),
                background_fit: "cover".to_string(),
                background_blur: 0,
                background_dim: 38,
                background_on_sidebar: true,
                theme_mode: "dark".to_string(),
                theme_stops: Vec::new(),
                theme_angle: 135,
                theme_strength: 55,
                theme_tint_web: true,
            },
            tabs: TabSettings {
                vertical_tabs: true,
                split_view_enabled: true,
                tab_hover_preview: true,
                show_tab_close_on_hover_only: true,
            },
            privacy: PrivacySettings {
                tracking_protection: "strict".to_string(),
                dns_over_https: true,
                send_dnt: true,
                telemetry_disabled: true,
                webgl_enabled: true,
                https_only: true,
            },
            shortcuts: default_shortcuts(),
        }
    }
}

pub fn default_shortcuts() -> Vec<ShortcutEntry> {
    vec![
        ShortcutEntry {
            id: "command-palette".into(),
            label: "Open Command Bar".into(),
            keys: "Ctrl+Shift+K".into(),
            category: "Navigation".into(),
        },
        ShortcutEntry {
            id: "toggle-sidebar".into(),
            label: "Toggle Vein Sidebar".into(),
            keys: "Ctrl+Shift+B".into(),
            category: "Layout".into(),
        },
        ShortcutEntry {
            id: "open-settings".into(),
            label: "Open Vein Settings".into(),
            keys: "Ctrl+Shift+Y".into(),
            category: "Browser".into(),
        },
        ShortcutEntry {
            id: "open-extensions".into(),
            label: "Open Extensions & Mods".into(),
            keys: "Ctrl+Shift+E".into(),
            category: "Extensions".into(),
        },
        ShortcutEntry {
            id: "open-split".into(),
            label: "Open Split View".into(),
            keys: "Ctrl+Shift+S".into(),
            category: "Layout".into(),
        },
        ShortcutEntry {
            id: "focus-urlbar".into(),
            label: "Focus Address Bar".into(),
            keys: "Ctrl+L".into(),
            category: "Navigation".into(),
        },
        ShortcutEntry {
            id: "new-tab".into(),
            label: "New Vein Tab".into(),
            keys: "Ctrl+T".into(),
            category: "Tabs".into(),
        },
    ]
}

pub fn default_workspaces() -> Vec<Workspace> {
    vec![
        Workspace {
            id: "index".into(),
            name: "Index".into(),
            code: "01".into(),
            default_url: "newtab".into(),
            emoji: String::new(),
            icon_url: String::new(),
            essentials: vec![
                PinnedSite { title: "GitHub".into(), url: "https://github.com".into(), code: "GH".into() },
                PinnedSite { title: "YouTube".into(), url: "https://www.youtube.com".into(), code: "YT".into() },
                PinnedSite { title: "Reddit".into(), url: "https://www.reddit.com".into(), code: "RD".into() },
                PinnedSite { title: "X".into(), url: "https://x.com".into(), code: "X".into() },
            ],
        },
        Workspace {
            id: "read".into(),
            name: "Reading".into(),
            code: "02".into(),
            default_url: "https://en.wikipedia.org".into(),
            emoji: String::new(),
            icon_url: String::new(),
            essentials: vec![
                PinnedSite { title: "Wikipedia".into(), url: "https://en.wikipedia.org".into(), code: "WK".into() },
                PinnedSite { title: "Hacker News".into(), url: "https://news.ycombinator.com".into(), code: "HN".into() },
                PinnedSite { title: "arXiv".into(), url: "https://arxiv.org".into(), code: "AX".into() },
            ],
        },
        Workspace {
            id: "code".into(),
            name: "Dev".into(),
            code: "03".into(),
            default_url: "https://github.com".into(),
            emoji: String::new(),
            icon_url: String::new(),
            essentials: vec![
                PinnedSite { title: "Rust Docs".into(), url: "https://doc.rust-lang.org/std/".into(), code: "RS".into() },
                PinnedSite { title: "Crates".into(), url: "https://crates.io".into(), code: "CR".into() },
                PinnedSite { title: "MDN".into(), url: "https://developer.mozilla.org".into(), code: "MD".into() },
                PinnedSite { title: "Extensions".into(), url: "https://addons.mozilla.org/en-US/firefox/".into(), code: "EX".into() },
            ],
        },
    ]
}

pub fn default_mods() -> Vec<VeinMod> {
    vec![
        VeinMod {
            id: "zen-glass-chrome".into(),
            name: "Translucent Glass Chrome".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Surface".into(),
            description: "Turns the toolbar and vertical tab sidebar into frosted monochrome glass with hairline dividers.".into(),
            enabled: true,
            tags: vec!["glass".into(), "zen".into(), "mono".into()],
        },
        VeinMod {
            id: "floating-urlbar".into(),
            name: "Centered Command URL Bar".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Layout".into(),
            description: "Floats the expanded address bar centered over the page with a crisp 1px monochrome frame.".into(),
            enabled: true,
            tags: vec!["urlbar".into(), "minimal".into()],
        },
        VeinMod {
            id: "zen-rounded-frame".into(),
            name: "Inset Viewport Frame".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Layout".into(),
            description: "Frames the web canvas inside a clean inset border with subtle rounded corners.".into(),
            enabled: true,
            tags: vec!["frame".into(), "zen".into()],
        },
        VeinMod {
            id: "hermes-perimeter".into(),
            name: "Perimeter Hairline Frame".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Editorial".into(),
            description: "Draws a crisp thin outer border around the browser shell echoing editorial monochrome design.".into(),
            enabled: true,
            tags: vec!["border".into(), "editorial".into()],
        },
        VeinMod {
            id: "compact-autohide".into(),
            name: "Compact Auto-Hide Sidebar".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Layout".into(),
            description: "Collapses the vertical tab strip to a narrow rail when idle and expands cleanly on hover.".into(),
            enabled: false,
            tags: vec!["compact".into(), "hover".into()],
        },
        VeinMod {
            id: "quiet-tabs".into(),
            name: "Quiet Tab Close Icons".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Tabs".into(),
            description: "Hides tab close buttons on inactive tabs until hovered for a calm minimal tab list.".into(),
            enabled: true,
            tags: vec!["tabs".into(), "clean".into()],
        },
        VeinMod {
            id: "sleek-scrollbars".into(),
            name: "Hairline Scrollbars".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Content".into(),
            description: "Replaces thick OS scrollbars with thin monochrome translucent bars across web pages.".into(),
            enabled: true,
            tags: vec!["scrollbar".into(), "css".into()],
        },
        VeinMod {
            id: "frosted-menus".into(),
            name: "Glass Context Menus".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Surface".into(),
            description: "Applies crisp hairline borders, flat monochrome fills, and sharp corners to popups and menus.".into(),
            enabled: true,
            tags: vec!["menus".into(), "sharp".into()],
        },
        VeinMod {
            id: "dim-inactive".into(),
            name: "Soften Inactive Window".into(),
            author: "expel.lol".into(),
            version: "1.0.0".into(),
            category: "Focus".into(),
            description: "Slightly dims chrome contrast when Vein is unfocused.".into(),
            enabled: false,
            tags: vec!["focus".into(), "dim".into()],
        },
    ]
}

impl Default for VeinStore {
    fn default() -> Self {
        Self {
            settings: VeinSettings::default(),
            workspaces: default_workspaces(),
            active_workspace_id: "index".into(),
            mods: default_mods(),
        }
    }
}

pub fn vein_root_dir() -> PathBuf {
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            if parent.join("extension").join("manifest.json").exists() {
                return parent.to_path_buf();
            }
            if let Some(contents) = parent.parent() {
                let resources = contents.join("Resources");
                if resources.join("extension").join("manifest.json").exists() {
                    return resources;
                }
                if let Some(p3) = contents.parent() {
                    if p3.join("extension").join("manifest.json").exists() {
                        return p3.to_path_buf();
                    }
                }
            }
        }
    }
    std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

pub fn data_dir(root: &Path) -> PathBuf {
    #[cfg(target_os = "macos")]
    {
        if root.to_string_lossy().contains(".app/Contents/Resources") {
            if let Ok(home) = std::env::var("HOME") {
                return PathBuf::from(home)
                    .join("Library")
                    .join("Application Support")
                    .join("Vein")
                    .join("data");
            }
        }
    }
    root.join("data")
}

pub fn store_path(root: &Path) -> PathBuf {
    data_dir(root).join("store.json")
}

pub fn load_store(root: &Path) -> VeinStore {
    let path = store_path(root);
    if let Ok(raw) = fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<VeinStore>(&raw) {
            return parsed;
        }
    }
    let store = VeinStore::default();
    let _ = save_store(root, &store);
    store
}

pub fn save_store(root: &Path, store: &VeinStore) -> std::io::Result<()> {
    let dir = data_dir(root);
    fs::create_dir_all(&dir)?;
    let path = store_path(root);
    let tmp = dir.join("store.json.tmp");
    let json = serde_json::to_string_pretty(store)
        .map_err(|e| std::io::Error::new(std::io::ErrorKind::Other, e))?;
    fs::write(&tmp, json)?;
    fs::rename(&tmp, &path)?;
    Ok(())
}
