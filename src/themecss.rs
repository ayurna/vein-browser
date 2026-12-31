use crate::config::VeinStore;

fn mod_enabled(store: &VeinStore, id: &str) -> bool {
    store.mods.iter().any(|m| m.id == id && m.enabled)
}

pub fn generate_user_chrome(store: &VeinStore) -> String {
    let s = &store.settings;
    let a = &s.appearance;
    let t = &s.tabs;

    let floating_url = mod_enabled(store, "floating-urlbar") || a.floating_urlbar;
    let rounded_frame = mod_enabled(store, "zen-rounded-frame");
    let perimeter = mod_enabled(store, "hermes-perimeter") && a.frame_border;
    let compact_hover = mod_enabled(store, "compact-autohide") || a.compact_mode;
    let quiet_tabs = mod_enabled(store, "quiet-tabs") || t.show_tab_close_on_hover_only;
    let frosted_menus = mod_enabled(store, "frosted-menus");
    let dim_inactive = mod_enabled(store, "dim-inactive");

    let radius = match a.box_style.as_str() {
        "sharp" => 0,
        "round" => a.window_radius.max(18).min(24),
        _ => a.window_radius.min(24),
    };
    let ui_radius = if radius == 0 { 0 } else { (radius / 2 + 2).min(12) };
    let pad = if rounded_frame { a.content_padding.min(14) } else { 0 };
    let sb_width = a.sidebar_width.clamp(180, 360);
    let alpha = if a.glass_backdrop == "none" {
        1.0
    } else {
        (a.glass_opacity.clamp(15, 100) as f32) / 100.0
    };
    let dark_panel = format!("rgba(8, 10, 15, {:.2})", alpha);
    let dark_base = format!("rgba(7, 9, 13, {:.2})", alpha);
    let light_panel = format!("rgba(255, 255, 255, {:.2})", alpha);
    let light_base = format!("rgba(247, 248, 250, {:.2})", alpha);
    let sb_pct = if a.glass_backdrop == "none" {
        100
    } else {
        (a.glass_opacity.clamp(12, 100) as f32 * 0.42).round().clamp(10.0, 58.0) as u32
    };
    let dark_sb = format!("rgba(8, 10, 15, {:.2})", (sb_pct as f32) / 100.0);
    let light_sb = format!("rgba(255, 255, 255, {:.2})", (sb_pct as f32) / 100.0);
    let is_light_start = a.theme_mode == "light" || (a.theme_mode != "dark" && a.theme_preset == "paper-light");
    let (init_base, init_panel, init_sb, init_field, init_drop, init_fg, init_muted, init_line, init_hover, init_sel, init_accent, init_accent_h, init_inv) = if is_light_start {
        (light_base.as_str(), light_panel.as_str(), light_sb.as_str(), "#eceff5", "#ffffff", "#0a0c10", "rgba(10, 12, 16, 0.74)", "rgba(10, 12, 16, 0.18)", "rgba(47, 139, 230, 0.12)", "rgba(47, 139, 230, 0.22)", "#2f8be6", "#2174c9", "#ffffff")
    } else {
        (dark_base.as_str(), dark_panel.as_str(), dark_sb.as_str(), "#12161e", "#0d1017", "#f5f8ff", "rgba(240, 245, 255, 0.78)", "rgba(255, 255, 255, 0.18)", "rgba(92, 176, 255, 0.16)", "rgba(92, 176, 255, 0.28)", "#5cb0ff", "#85c5ff", "#04101e")
    };
    let custom_grad = String::new();

    let mut css = format!(
        r#":root {{
  --vein-radius: {radius}px;
  --vein-ui-radius: {ui_radius}px;
  --vein-pad: {pad}px;
  --vein-sidebar-w: {sb_width}px;
  --vein-bg-base: {init_base};
  --vein-bg-glass: {init_base};
  --vein-panel: {init_panel};
  --vein-sb-glass: {init_sb};
  --vein-field: {init_field};
  --vein-url-drop: {init_drop};
  --vein-fg: {init_fg};
  --vein-fg-muted: {init_muted};
  --vein-line: {init_line};
  --vein-hover: {init_hover};
  --vein-sel: {init_sel};
  --vein-accent: {init_accent};
  --vein-accent-hover: {init_accent_h};
  --vein-inv-fg: {init_inv};
}}

:root {{
  --chrome-content-separator-color: var(--vein-line) !important;
  --focus-outline-color: var(--vein-accent) !important;
  --color-accent-primary: var(--vein-accent) !important;
  --color-accent-primary-hover: var(--vein-accent-hover) !important;
}}

#sidebar-box,
#sidebar-container,
#sidebar-main,
sidebar-main,
#sidebar,
#sidebar-header,
#navigator-toolbox,
#PersonalToolbar,
#vertical-tabs,
sidebar-panel-customize,
sidebar-panel-header,
.tools-and-extensions {{
  --text-color: var(--sidebar-text-color, var(--lwt-text-color, var(--vein-fg)));
  --text-color-deemphasized: var(--vein-fg-muted);
}}

#sidebar-container {{
  background-color: color-mix(in srgb, var(--sidebar-background-color, var(--lwt-accent-color, var(--vein-panel))) {sb_pct}%, transparent) !important;
  border-right: 1px solid var(--vein-line) !important;
}}

sidebar-main,
#sidebar-main {{
  --sidebar-background-color: transparent !important;
  --background-color-canvas: transparent !important;
  background: transparent !important;
}}

#sidebar-box {{
  background-color: color-mix(in srgb, var(--sidebar-background-color, var(--lwt-accent-color, var(--vein-panel))) {sb_pct}%, transparent) !important;
}}

#sidebar-header {{
  background-color: transparent !important;
}}

#sidebar-container moz-button,
#sidebar-container toolbarbutton,
sidebar-main moz-button,
sidebar-main toolbarbutton,
#sidebar-main moz-button,
#sidebar-main toolbarbutton,
#vertical-tabs-newtab-button,
#tabs-newtab-button,
.tools-and-extensions moz-button,
#sidebar-box label,
#sidebar-box h1,
#sidebar-box h2,
#sidebar-box h3,
#sidebar-box span,
#sidebar-header * {{
  color: var(--sidebar-text-color, var(--lwt-text-color, var(--vein-fg))) !important;
}}

#sidebar-box a[href*="preferences"],
#sidebar-box [data-l10n-id*="firefox-settings"],
#sidebar-box [data-l10n-id*="manage-settings"],
#appMenu-fxa-status2,
#appMenu-fxa-label2,
#appMenu-help-button2,
.unified-extensions-item[data-extensionid="vein@local.browser"] .unified-extensions-item-menu-button,
.unified-extensions-item[data-extensionid="vein@local.browser"] .unified-extensions-item-action-button,
#unified-extensions-context-menu-remove-extension,
menuitem[data-l10n-id="unified-extensions-context-menu-remove-extension"] {{
  display: none !important;
}}

#manage-settings a[data-l10n-id="sidebar-customize-firefox-settings"],
a[data-l10n-id="sidebar-customize-firefox-settings"] {{
  font-size: 0 !important;
  text-decoration: none !important;
}}

#manage-settings a[data-l10n-id="sidebar-customize-firefox-settings"]::after,
a[data-l10n-id="sidebar-customize-firefox-settings"]::after {{
  content: "Manage Vein settings" !important;
  font-size: 13px !important;
  color: var(--vein-accent) !important;
  text-decoration: underline !important;
}}

[data-l10n-id="trustpanel-header-enabled"],
[data-l10n-id="security-privacy-status-ok-header"] {{
  font-size: 0 !important;
}}

[data-l10n-id="trustpanel-header-enabled"]::after,
[data-l10n-id="security-privacy-status-ok-header"]::after {{
  content: "Vein is on guard" !important;
  font-size: 14px !important;
  font-weight: 600 !important;
  color: var(--vein-fg) !important;
}}

[data-l10n-id="trustpanel-blocker-description"],
[data-l10n-id="trustpanel-etp-description-disabled"] {{
  font-size: 0 !important;
}}

[data-l10n-id="trustpanel-blocker-description"]::after,
[data-l10n-id="trustpanel-etp-description-disabled"]::after {{
  content: "Vein blocks trackers automatically so fewer companies follow you." !important;
  font-size: 12px !important;
  color: var(--vein-fg-muted) !important;
}}

[data-l10n-id="trustpanel-blocked-header"] {{
  font-size: 0 !important;
}}

[data-l10n-id="trustpanel-blocked-header"]::after {{
  content: "Vein blocked these for you:" !important;
  font-size: 12px !important;
  color: var(--vein-fg) !important;
}}

[data-l10n-id="trustpanel-tracking-header"] {{
  font-size: 0 !important;
}}

[data-l10n-id="trustpanel-tracking-header"]::after {{
  content: "Vein allowed these so sites work:" !important;
  font-size: 12px !important;
  color: var(--vein-fg) !important;
}}

@-moz-document url-prefix("chrome://browser/content/sidebar/") {{
  html, body, sidebar-panel-customize, sidebar-customize, .sidebar-panel {{
    background-color: var(--vein-panel) !important;
    color: var(--vein-fg) !important;
    --text-color: var(--vein-fg) !important;
    --text-color-deemphasized: var(--vein-fg-muted) !important;
    --background-color-box: var(--vein-panel) !important;
    --background-color-canvas: var(--vein-bg-base) !important;
    --link-color: var(--vein-accent) !important;
  }}
  h1, h2, h3, label, span, p, button, moz-checkbox, moz-button, .customize-group, .sidebar-panel-header {{
    color: var(--vein-fg) !important;
  }}
  #manage-settings a[data-l10n-id="sidebar-customize-firefox-settings"],
  a[data-l10n-id="sidebar-customize-firefox-settings"] {{
    font-size: 0 !important;
    text-decoration: none !important;
  }}
  #manage-settings a[data-l10n-id="sidebar-customize-firefox-settings"]::after,
  a[data-l10n-id="sidebar-customize-firefox-settings"]::after {{
    content: "Manage Vein settings" !important;
    font-size: 13px !important;
    color: var(--vein-accent) !important;
    text-decoration: underline !important;
  }}
  [data-l10n-id*="tabs-sidebar"],
  moz-button[view="viewTabsSidebar"],
  moz-checkbox[value="viewTabsSidebar"] {{
    display: none !important;
  }}
}}

#urlbar .urlbarView,
.urlbarView-body-inner,
.urlbarView-body-outer,
#PopupSearchAutoComplete {{
  background-color: var(--arrowpanel-background, var(--vein-url-drop)) !important;
  color: var(--arrowpanel-color, var(--lwt-text-color, var(--vein-fg))) !important;
  border-color: var(--arrowpanel-border-color, var(--vein-line)) !important;
}}

.urlbarView-row-inner,
.urlbarView-title,
.urlbarView-url,
.urlbarView-action,
.search-one-offs {{
  color: var(--arrowpanel-color, var(--lwt-text-color, var(--vein-fg))) !important;
}}

.search-one-offs {{
  background-color: var(--arrowpanel-background, var(--vein-panel)) !important;
  border-top: 1px solid var(--arrowpanel-border-color, var(--vein-line)) !important;
}}

.urlbarView-row[selected] {{
  background-color: var(--vein-sel) !important;
}}

.urlbarView-row[label]::before,
.urlbarView-group-label,
.urlbarView-row[type="tip"],
.urlbarView-row[label*="Firefox"]::before {{
  display: none !important;
}}

#remote-control-box,
#urlbar[remote-control] #remote-control-box,
#firefox-view-button,
#fxa-toolbar-menu-button,
#save-to-pocket-button,
#import-button,
#whats-new-menu-button,
#identity-icon-label[value="Firefox"],
#urlbar .searchmode-switcher,
#urlbar-searchmode-switcher,
.searchmode-switcher,
moz-button[view="viewGenaiChatSidebar"],
moz-button[view="viewTabsSidebar"],
button[view="viewGenaiChatSidebar"],
button[view="viewTabsSidebar"],
.tools-and-extensions > moz-button[view="viewGenaiChatSidebar"],
.tools-and-extensions > moz-button[view="viewTabsSidebar"],
#protections-popup-footer,
#protections-popup-milestones,
#protections-popup-trackers-blocker-description,
#protections-popup-main-header-banner,
.protections-popup-banner-image,
#protections-popup-info-button,
#protections-popup-main-header-description,
#protections-popup-no-trackers-found-description,
#protections-popup-settings-button,
#protections-popup-full-report-link,
.protections-popup-milestones-content,
.protections-popup-footer-button,
#protections-popup-trackers-blocked-counter-description,
#protections-popup-tp-switch-label-off,
.panel-header .header-image {{
  display: none !important;
}}

#protections-popup-mainView-panel-header-span,
#protections-popup-main-header-label {{
  font-size: 0 !important;
}}

#protections-popup-mainView-panel-header-span::after,
#protections-popup-main-header-label::after {{
  content: "Vein Shield" !important;
  font-size: 13px !important;
  font-weight: 600 !important;
  color: var(--vein-fg) !important;
}}

#places,
#placesView,
#placesToolbar,
#placesList,
#history-panel,
#bookmarksPanel,
#sidebar-search-container,
#bookmarks-view,
#historyTree,
#downloadsPanel,
#downloadsListBox,
#PanelUI-history,
#PanelUI-bookmarks,
#PanelUI-downloads,
#protections-popup,
#identity-popup,
#unified-extensions-panel,
#appMenu-popup,
#editBookmarkPanel,
#permission-popup {{
  --panel-background: var(--vein-panel) !important;
  --panel-color: var(--vein-fg) !important;
  --panel-border-color: var(--vein-line) !important;
  --panel-border-radius: 6px !important;
  --arrowpanel-background: var(--vein-panel) !important;
  --arrowpanel-color: var(--vein-fg) !important;
  --arrowpanel-border-color: var(--vein-line) !important;
  --button-bgcolor: var(--vein-hover) !important;
  --button-hover-bgcolor: var(--vein-sel) !important;
  --button-primary-bgcolor: var(--vein-accent) !important;
  --button-primary-color: var(--vein-inv-fg) !important;
  --color-accent-primary: var(--vein-accent) !important;
  --color-accent-primary-hover: var(--vein-accent-hover) !important;
  --focus-outline-color: var(--vein-accent) !important;
  background-color: var(--vein-panel) !important;
  color: var(--vein-fg) !important;
}}

#places treechildren::-moz-tree-row(selected),
#historyTree treechildren::-moz-tree-row(selected) {{
  background-color: var(--vein-accent) !important;
  color: var(--vein-inv-fg) !important;
}}

#protections-popup-mainView,
#protections-popup-multiView,
#protections-popup .panel-subview-body,
#unified-extensions-view,
#appMenu-mainView {{
  background: var(--vein-panel) !important;
  color: var(--vein-fg) !important;
}}

#protections-popup button,
#protections-popup .subviewbutton,
#protections-popup-settings-button,
#protections-popup-trackers-blocked-counter-box,
#protections-popup-category-list .protections-popup-category {{
  border-radius: 3px !important;
  color: var(--vein-fg) !important;
}}

#protections-popup-show-report-stack,
#protections-popup-tp-switch,
#tracking-protection-icon-box,
#tracking-protection-icon-container {{
  filter: grayscale(1) contrast(1.1) !important;
}}

.protections-popup-section-header {{
  color: var(--vein-fg) !important;
}}

#sidebar-box {{
  border-radius: var(--vein-radius) !important;
  margin: 0 6px var(--vein-pad) 4px !important;
  overflow: hidden !important;
  border: 1px solid var(--vein-line) !important;
  background-color: color-mix(in srgb, var(--sidebar-background-color, var(--lwt-accent-color, var(--vein-panel))) {sb_pct}%, transparent) !important;
  color: var(--sidebar-text-color, var(--lwt-text-color, var(--vein-fg))) !important;
  box-shadow: none !important;
}}

#sidebar-container {{
  padding: 4px 4px 6px 6px !important;
}}

#navigator-toolbox {{
  background-color: color-mix(in srgb, var(--toolbar-bgcolor, var(--lwt-accent-color, var(--vein-panel))) {sb_pct}%, transparent) !important;
  border-bottom: 1px solid var(--vein-line) !important;
  padding: 4px 6px 2px 6px !important;
}}

#sidebar-header {{
  background-color: transparent !important;
  color: var(--sidebar-text-color, var(--lwt-text-color, var(--vein-fg))) !important;
  border-bottom: 1px solid var(--vein-line) !important;
  padding: 6px 10px !important;
  font-size: 11px !important;
  letter-spacing: 0.1em !important;
  text-transform: uppercase !important;
}}

:root[remotecontrol] #urlbar > .urlbar-background,
:root[remotecontrol] #urlbar > #urlbar-background,
:root[remotecontrol] #urlbar-background,
:root[remotecontrol] #urlbar-input-container,
:root[remotecontrol] #navigator-toolbox #urlbar-background,
#urlbar[remote-control] > #urlbar-background,
#urlbar[remote-control] > .urlbar-background,
#urlbar > .urlbar-background,
#urlbar-background,
#urlbar-input-container,
.urlbar-background {{
  background-image: none !important;
  background-color: var(--toolbar-field-background-color, var(--vein-field)) !important;
  box-shadow: none !important;
  color: var(--toolbar-field-color, var(--lwt-text-color, var(--vein-fg))) !important;
}}

#urlbar-background::before,
#urlbar-background::after,
.urlbar-background::before,
.urlbar-background::after,
#urlbar-input-container::before,
#urlbar-input-container::after {{
  display: none !important;
  background-image: none !important;
}}

#urlbar-input,
#urlbar-input::placeholder,
#identity-box,
#page-action-buttons {{
  color: var(--toolbar-field-color, var(--lwt-text-color, var(--vein-fg))) !important;
}}

#urlbar:hover > #urlbar-background,
#urlbar:hover > .urlbar-background {{
  background-image: none !important;
  background-color: var(--toolbar-field-background-color, var(--vein-field)) !important;
  border-color: var(--toolbar-field-focus-border-color, var(--vein-accent)) !important;
}}

#urlbar[focused="true"] > #urlbar-background,
#urlbar[focused="true"] > .urlbar-background {{
  background-image: none !important;
  background-color: var(--toolbar-field-focus-background-color, var(--vein-panel)) !important;
  border-color: var(--toolbar-field-focus-border-color, var(--vein-accent)) !important;
  box-shadow: 0 12px 36px rgba(0, 0, 0, 0.25) !important;
}}

.tab-icon-image[src^="chrome://branding"],
.tab-icon-image[src="chrome://browser/skin/window.svg"],
.tab-icon-image[src^="chrome://activity-stream"],
.tab-icon-image[src^="resource://newtab"],
.tab-icon-image[src*="firefox"],
.tab-icon-image[src*="newtab"],
.tabbrowser-tab[label="New Tab"] .tab-icon-image,
.tabbrowser-tab[label="Vein"] .tab-icon-image {{
  content: url("vein-icon.png") !important;
  list-style-image: url("vein-icon.png") !important;
  border-radius: 50% !important;
}}

#titlebar-buttonbox .titlebar-button {{
  transition: background-color 140ms ease !important;
  color: var(--toolbar-color, var(--lwt-text-color, var(--vein-fg))) !important;
}}

#urlbar-container {{
  max-width: 680px !important;
  margin-inline: auto !important;
}}

#main-window {{
  background: transparent !important;
  color: var(--lwt-text-color, var(--vein-fg)) !important;
}}

#browser {{
  background-color: transparent !important;
  border: none !important;
}}

#appcontent,
#tabbrowser-tabbox,
#tabbrowser-tabpanels,
browser[type="content"] {{
  background-color: var(--vein-bg-base) !important;
  border: none !important;
}}

#nav-bar {{
  background: transparent !important;
  border: none !important;
  box-shadow: none !important;
  min-height: 38px !important;
  padding-inline: 6px !important;
  color: var(--toolbar-color, var(--lwt-text-color, var(--vein-fg))) !important;
}}

#main-window[tabsintitlebar] #TabsToolbar:not([customizing]),
#TabsToolbar[collapsed="true"] {{
  min-height: 0 !important;
}}

toolbar .toolbarbutton-1 > .toolbarbutton-icon,
toolbar .toolbarbutton-1 > .toolbarbutton-badge-stack {{
  border-radius: 4px !important;
  color: var(--toolbar-color, var(--lwt-text-color, var(--vein-fg))) !important;
  transition: background-color 140ms ease, opacity 140ms ease !important;
}}

toolbar .toolbarbutton-1:not([disabled]):hover > .toolbarbutton-icon,
toolbar .toolbarbutton-1:not([disabled]):hover > .toolbarbutton-badge-stack {{
  background-color: var(--vein-hover) !important;
}}

#urlbar-background {{
  border-radius: var(--vein-ui-radius) !important;
  border: 1px solid var(--vein-line) !important;
  box-shadow: none !important;
  transition: border-color 150ms ease, background-color 150ms ease !important;
}}

#urlbar-input {{
  font-size: 13px !important;
  letter-spacing: 0.01em !important;
}}

#tabbrowser-tabs[orient="vertical"] {{
  gap: 2px !important;
}}

.tabbrowser-tab[orient="vertical"] .tab-background,
#vertical-tabs .tab-background {{
  border-radius: var(--vein-ui-radius) !important;
  margin: 1px 4px !important;
  border: 1px solid transparent !important;
  transition: background-color 140ms ease, border-color 140ms ease !important;
}}

.tabbrowser-tab:hover .tab-background {{
  background-color: var(--vein-hover) !important;
  border-color: var(--vein-line) !important;
}}

.tabbrowser-tab[selected="true"] .tab-background {{
  background-color: var(--vein-sel) !important;
  border-color: var(--vein-line) !important;
  box-shadow: none !important;
}}

.tabbrowser-tab[pinned="true"] .tab-background {{
  background-color: var(--vein-hover) !important;
}}

#sidebar-splitter,
#sidebar-launcher-splitter {{
  width: 5px !important;
  min-width: 5px !important;
  margin-inline: 0 !important;
  border: none !important;
  background: transparent !important;
  cursor: ew-resize !important;
}}

#sidebar-splitter:hover,
#sidebar-launcher-splitter:hover {{
  background: var(--vein-accent) !important;
  opacity: 0.5 !important;
}}

.split-view-splitter,
#tabbrowser-tabpanels[splitview] splitter {{
  background: var(--vein-line) !important;
  width: 5px !important;
  cursor: ew-resize !important;
}}

.split-view-splitter:hover {{
  background: var(--vein-accent) !important;
}}

findbar {{
  border-radius: 4px !important;
  margin: 4px 10px !important;
  border: 1px solid var(--vein-line) !important;
  background: var(--vein-panel) !important;
  color: var(--vein-fg) !important;
}}
"#
    );

    if perimeter {
        css.push_str(
            r#"
#main-window {
  box-shadow: inset 0 0 0 1px var(--vein-line) !important;
}
"#,
        );
    }

    if rounded_frame {
        css.push_str(
            r#"
#tabbrowser-tabbox {
  margin: 0 var(--vein-pad) var(--vein-pad) var(--vein-pad) !important;
  border-radius: var(--vein-radius) !important;
  clip-path: inset(0 round var(--vein-radius)) !important;
  border: 1px solid var(--vein-line) !important;
  overflow: hidden !important;
}
"#,
        );
    }

    if floating_url {
        css.push_str(
            r#"
#urlbar[breakout][breakout-extend] {
  position: fixed !important;
  top: 16vh !important;
  left: 50% !important;
  transform: translateX(-50%) !important;
  width: min(640px, 74vw) !important;
  z-index: 9999 !important;
}

#urlbar[breakout][breakout-extend] > #urlbar-background {
  border-radius: 6px !important;
  border: 1px solid var(--vein-fg-muted) !important;
  box-shadow: 0 28px 80px rgba(0, 0, 0, 0.35) !important;
}

#urlbar[breakout][breakout-extend] > #urlbar-input-container {
  height: 48px !important;
  padding: 4px 14px !important;
  font-size: 15px !important;
}

.urlbarView-row {
  border-radius: 4px !important;
  margin-inline: 6px !important;
}
"#,
        );
    }

    if compact_hover {
        css.push_str(
            r#"
#sidebar-main {
  min-width: 50px !important;
  max-width: 50px !important;
  overflow: hidden !important;
}

#sidebar-main:hover,
#sidebar-main:focus-within {
  min-width: var(--vein-sidebar-w) !important;
  max-width: var(--vein-sidebar-w) !important;
}
"#,
        );
    }

    if quiet_tabs {
        css.push_str(
            r#"
.tabbrowser-tab:not(:hover) .tab-close-button {
  opacity: 0 !important;
  transition: opacity 140ms ease !important;
}

.tabbrowser-tab:hover .tab-close-button {
  opacity: 0.78 !important;
}
"#,
        );
    }

    if frosted_menus {
        css.push_str(
            r#"
menupopup,
panel {
  --panel-background: var(--vein-panel) !important;
  --panel-color: var(--vein-fg) !important;
  --panel-border-color: var(--vein-line) !important;
  --panel-border-radius: 4px !important;
  --panel-padding: 5px !important;
}

menuitem:hover,
menu:hover {
  border-radius: 3px !important;
  background-color: var(--vein-sel) !important;
}
"#,
        );
    }

    if dim_inactive {
        css.push_str(
            r#"
#main-window:-moz-window-inactive #navigator-toolbox,
#main-window:-moz-window-inactive #sidebar-main {
  opacity: 0.74 !important;
  transition: opacity 220ms ease !important;
}
"#,
        );
    }

    if a.sidebar_side == "right" {
        css.push_str(
            r#"
#browser {
  flex-direction: row-reverse !important;
}
"#,
        );
    }

    if !custom_grad.is_empty() {
        css.push_str(&custom_grad);
    }

    for pack in &a.custom_ui_packs {
        if pack.enabled && !pack.css.trim().is_empty() {
            css.push('\n');
            css.push_str(&pack.css);
            css.push('\n');
        }
    }
    if !a.custom_css.trim().is_empty() {
        css.push('\n');
        css.push_str(&a.custom_css);
        css.push('\n');
    }

    css
}

pub fn generate_user_content(store: &VeinStore) -> String {
    let slim_scroll = mod_enabled(store, "sleek-scrollbars");

    let mut css = String::new();
    css.push_str(
        r#":root {
  --vc-bg: #050608;
  --vc-box: #0b0d12;
  --vc-border: rgba(255, 255, 255, 0.16);
  --vc-ink: #f5f8ff;
  --vc-ink-muted: rgba(240, 245, 255, 0.78);
  --vc-ink-inv: #050608;
  --vc-accent: #5cb0ff;
  --vc-accent-hover: #85c5ff;
  --vc-thumb: rgba(242, 242, 242, 0.28);
  --vc-thumb-hover: rgba(242, 242, 242, 0.55);
}

@media (prefers-color-scheme: light) {
  :root {
    --vc-bg: #ffffff;
    --vc-box: #f6f7fa;
    --vc-border: rgba(10, 12, 16, 0.16);
    --vc-ink: #0a0c10;
    --vc-ink-muted: rgba(10, 12, 16, 0.72);
    --vc-ink-inv: #ffffff;
    --vc-accent: #2f8be6;
    --vc-accent-hover: #2174c9;
    --vc-thumb: rgba(10, 10, 10, 0.28);
    --vc-thumb-hover: rgba(10, 10, 10, 0.55);
  }
}
"#,
    );

    if slim_scroll {
        css.push_str(
            r#"* {
  scrollbar-width: thin !important;
  scrollbar-color: var(--vc-thumb) transparent !important;
}

::-webkit-scrollbar {
  width: 6px !important;
  height: 6px !important;
}

::-webkit-scrollbar-thumb {
  background: var(--vc-thumb) !important;
  border-radius: 2px !important;
}

::-webkit-scrollbar-thumb:hover {
  background: var(--vc-thumb-hover) !important;
}
"#,
        );
    }

    css.push_str(
        r#"@-moz-document url("about:blank"), url("about:newtab"), url("about:home"), url("about:welcome"), url("about:privatebrowsing"), url-prefix("about:newtab"), url-prefix("about:home"), url-prefix("chrome://newtab/"), url-prefix("resource://newtab/") {
  html, body {
    background-color: var(--vc-bg) !important;
    background-image: none !important;
    color: transparent !important;
    overflow: hidden !important;
  }
  body > *,
  #root,
  main,
  section,
  header,
  aside,
  .logo-and-wordmark,
  .logo-and-wordmark-wrapper,
  .logo,
  .wordmark,
  .personalize-button,
  .customize-menu-button,
  .top-sites-list,
  .outer-wrapper,
  .activity-stream,
  .search-inner-wrapper,
  .private-browsing-logo {
    display: none !important;
    visibility: hidden !important;
    opacity: 0 !important;
  }
}

@-moz-document url-prefix("about:protections"), url-prefix("about:blocked"), url-prefix("about:neterror"), url-prefix("about:certerror"), url-prefix("about:addons"), url-prefix("about:preferences"), url-prefix("about:logins"), url-prefix("about:downloads"), url-prefix("about:sessionrestore"), url-prefix("about:welcome"), url-prefix("about:config"), url-prefix("about:support"), url-prefix("about:profiles"), url-prefix("about:policies"), url-prefix("about:processes"), url-prefix("about:performance"), url-prefix("about:networking"), url-prefix("about:cache"), url-prefix("about:studies"), url-prefix("about:memory"), url-prefix("about:telemetry"), url-prefix("about:rights"), url-prefix("about:about"), url-prefix("chrome://browser/content/sidebar/"), url-prefix("chrome://browser/content/places/") {
  :root {
    --in-content-page-background: var(--vc-bg) !important;
    --in-content-box-background: var(--vc-box) !important;
    --in-content-box-border-color: var(--vc-border) !important;
    --in-content-primary-button-background: var(--vc-accent) !important;
    --in-content-primary-button-background-hover: var(--vc-accent-hover) !important;
    --in-content-primary-button-text-color: var(--vc-ink-inv) !important;
    --in-content-button-background: rgba(128, 128, 128, 0.16) !important;
    --in-content-button-background-hover: rgba(128, 128, 128, 0.28) !important;
    --in-content-page-color: var(--vc-ink) !important;
    --in-content-accent-color: var(--vc-accent) !important;
    --text-color: var(--vc-ink) !important;
    --text-color-deemphasized: var(--vc-ink-muted) !important;
    --color-accent-primary: var(--vc-accent) !important;
    --color-accent-primary-hover: var(--vc-accent-hover) !important;
    --color-accent-primary-active: var(--vc-accent) !important;
    --background-color-canvas: var(--vc-bg) !important;
    --background-color-box: var(--vc-box) !important;
    --border-color-card: var(--vc-border) !important;
    --brand-color-accent: var(--vc-accent) !important;
    --link-color: var(--vc-accent) !important;
  }
  html, body {
    background-color: var(--vc-bg) !important;
    color: var(--vc-ink) !important;
  }
  h1, h2, h3, p, span, label, div, li, button, a, moz-checkbox, moz-button, fieldset, legend {
    color: var(--vc-ink);
  }
  a[href*="about:preferences"],
  button[data-l10n-id*="firefox-settings"],
  [data-l10n-id="sidebar-customize-firefox-settings"],
  [data-category="paneMoreFromMozilla"],
  [data-category="paneExperimental"],
  [data-category="paneSync"],
  #category-more-from-mozilla,
  #category-experimental,
  #category-sync,
  #help-button,
  .help-button,
  .manage-settings,
  #manage-settings,
  moz-checkbox[view="viewTabsSidebar"],
  .tools-and-extensions [view="viewTabsSidebar"],
  .promo-card,
  .fxa-signin-card,
  .sync-promo,
  .illustration-container,
  .illustrated-message-image,
  img[src*="fox-"],
  img[src*="branding/"],
  img[src*="firefox"],
  addon-card[addon-id="vein@local.browser"] [action="remove"],
  addon-card[addon-id="vein@local.browser"] [action="toggle-disabled"],
  addon-card[addon-id="vein@local.browser"] moz-toggle,
  addon-card[addon-id="vein@local.browser"] .more-options-button,
  .debug-target-item[data-qa-id="vein@local.browser"] .qa-temporary-extension-remove-button {
    display: none !important;
  }
}

@-moz-document url-prefix("chrome://browser/content/sidebar/") {
  html, body, sidebar-panel-customize, .sidebar-panel {
    background-color: var(--vc-box) !important;
    color: var(--vc-ink) !important;
    --text-color: var(--vc-ink) !important;
    --text-color-deemphasized: var(--vc-ink-muted) !important;
    --background-color-box: var(--vc-box) !important;
    --background-color-canvas: var(--vc-bg) !important;
  }
  h1, h2, h3, label, span, p, a, button, moz-checkbox, moz-button, .customize-group, .sidebar-panel-header {
    color: var(--vc-ink) !important;
  }
  #manage-settings a[data-l10n-id="sidebar-customize-firefox-settings"],
  a[data-l10n-id="sidebar-customize-firefox-settings"] {
    font-size: 0 !important;
    text-decoration: none !important;
  }
  #manage-settings a[data-l10n-id="sidebar-customize-firefox-settings"]::after,
  a[data-l10n-id="sidebar-customize-firefox-settings"]::after {
    content: "Manage Vein settings" !important;
    font-size: 13px !important;
    color: var(--vc-accent) !important;
    text-decoration: underline !important;
  }
  [data-l10n-id*="tabs-sidebar"],
  moz-button[view="viewTabsSidebar"],
  moz-checkbox[value="viewTabsSidebar"] {
    display: none !important;
  }
}
"#,
    );

    css
}
