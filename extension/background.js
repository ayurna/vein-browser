const API_BASE = "http://127.0.0.1:47891";

const THEMES = {
  "obsidian-glass": { frame: "#07090d", toolbar: "#080a0f", field: "#12161e", text: "#f5f8ff", muted: "#a6b2c6", line: "rgba(255,255,255,0.18)", popup: "#0a0d13", sel: "#5cb0ff", selText: "#04101e" },
  "smoke-acrylic": { frame: "#0b0d12", toolbar: "#0f1219", field: "#181c26", text: "#f2f5fb", muted: "#a6b0c2", line: "rgba(255,255,255,0.18)", popup: "#0f1219", sel: "#5cb0ff", selText: "#04101e" },
  "pure-void": { frame: "#000000", toolbar: "#050608", field: "#0e1015", text: "#ffffff", muted: "#b4b9c2", line: "rgba(255,255,255,0.24)", popup: "#050608", sel: "#5cb0ff", selText: "#04101e" },
  "graphite": { frame: "#111318", toolbar: "#151820", field: "#1f242e", text: "#f0f3f8", muted: "#a8b2c2", line: "rgba(255,255,255,0.18)", popup: "#151820", sel: "#5cb0ff", selText: "#04101e" },
  "paper-light": { frame: "#ffffff", toolbar: "#ffffff", field: "#f2f4f8", text: "#0a0c10", muted: "#475569", line: "rgba(10,12,16,0.18)", popup: "#ffffff", sel: "#2f8be6", selText: "#ffffff" }
};

const VEIN_NEWTAB_URL = browser.runtime.getURL("newtab/index.html");
const VEIN_RESTORE_URL = browser.runtime.getURL("history/index.html");
const VEIN_SETTINGS_URL = browser.runtime.getURL("settings/index.html");
const VEIN_EXTENSIONS_URL = browser.runtime.getURL("extensions/index.html");
const VEIN_SHIELD_URL = browser.runtime.getURL("blocked/index.html");
const VEIN_PRISM_URL = browser.runtime.getURL("prism/index.html");
const VEIN_HELP_URL = browser.runtime.getURL("help/index.html");
const VEIN_CONTACT_URL = browser.runtime.getURL("contact/index.html");
const VEIN_ABOUT_URL = browser.runtime.getURL("about/index.html");

let activeWorkspaceId = "index";
let tabWorkspaces = {};

async function loadWorkspaceState() {
  try {
    const stored = await browser.storage.local.get(["veinActiveWs", "veinTabWorkspaces"]);
    if (stored.veinActiveWs) activeWorkspaceId = stored.veinActiveWs;
    if (stored.veinTabWorkspaces && typeof stored.veinTabWorkspaces === "object") {
      tabWorkspaces = stored.veinTabWorkspaces;
    }
  } catch {}
  try {
    const res = await fetch(`${API_BASE}/api/state`);
    if (res.ok) {
      const data = await res.json();
      if (data.active_workspace_id) activeWorkspaceId = data.active_workspace_id;
    }
  } catch {}
}

async function persistTabWorkspaces() {
  try {
    await browser.storage.local.set({
      veinActiveWs: activeWorkspaceId,
      veinTabWorkspaces: tabWorkspaces
    });
  } catch {}
}

function broadcastWorkspace() {
  browser.runtime.sendMessage({
    type: "vein:workspace-changed",
    id: activeWorkspaceId,
    tabWorkspaces
  }).catch(() => {});
}

async function switchWorkspace(id, focusTab) {
  activeWorkspaceId = id;
  await persistTabWorkspaces();
  fetch(`${API_BASE}/api/workspaces/active`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ id })
  }).catch(() => {});
  broadcastWorkspace();

  if (focusTab) {
    try {
      const tabs = await browser.tabs.query({ currentWindow: true });
      const match = [...tabs].reverse().find((t) => (tabWorkspaces[t.id] || "index") === id);
      if (match && match.id) {
        await browser.tabs.update(match.id, { active: true });
      } else {
        const created = await browser.tabs.create({ url: VEIN_NEWTAB_URL });
        if (created && created.id) {
          tabWorkspaces[created.id] = id;
          await persistTabWorkspaces();
          broadcastWorkspace();
        }
      }
    } catch {}
  }
}

async function syncBrowserTheme() {
  try {
    const res = await fetch(`${API_BASE}/api/state`);
    if (!res.ok) return;
    const state = await res.json();
    const key = (state.settings && state.settings.appearance && state.settings.appearance.theme_preset) || "obsidian-glass";
    const t = THEMES[key] || THEMES["obsidian-glass"];
    if (browser.theme && browser.theme.update) {
      const isLight = key === "paper-light";
      const mode = isLight ? "light" : "dark";
      try { await browser.storage.local.set({ veinThemeMode: mode }); } catch {}
      try {
        const tabs = await browser.tabs.query({});
        for (const tab of tabs) {
          if (tab.id && /^https?:/.test(tab.url || "")) {
            browser.tabs.sendMessage(tab.id, { type: "vein:page-theme", mode }).catch(() => {});
          }
        }
      } catch {}
      await browser.theme.update({
        properties: {
          color_scheme: mode,
          content_color_scheme: mode
        },
        colors: {
          frame: t.frame,
          frame_inactive: t.frame,
          tab_background_text: t.muted,
          tab_selected: t.field,
          tab_text: t.text,
          tab_line: isLight ? "#2f8be6" : "#5cb0ff",
          toolbar: t.toolbar,
          toolbar_text: t.text,
          icons: t.text,
          icons_attention: isLight ? "#2f8be6" : "#5cb0ff",
          toolbar_field: t.field,
          toolbar_field_text: t.text,
          toolbar_field_text_focus: t.text,
          toolbar_field_border: t.line,
          toolbar_field_focus: isLight ? "#ffffff" : t.field,
          toolbar_field_border_focus: isLight ? "#2f8be6" : "#5cb0ff",
          toolbar_top_separator: "transparent",
          toolbar_bottom_separator: t.line,
          popup: t.popup,
          popup_text: t.text,
          popup_border: t.line,
          popup_highlight: isLight ? "#2f8be6" : "#5cb0ff",
          popup_highlight_text: isLight ? "#ffffff" : "#04101e",
          sidebar: t.frame,
          sidebar_text: t.text,
          sidebar_border: t.line,
          sidebar_highlight: isLight ? "#2f8be6" : "#5cb0ff",
          sidebar_highlight_text: isLight ? "#ffffff" : "#04101e",
          ntp_background: t.frame,
          ntp_text: t.text,
          button_background_hover: t.line
        }
      });
    }
  } catch {}
}

function openExtensionPage(relPath) {
  return browser.tabs.create({ url: browser.runtime.getURL(relPath) });
}

function redirectTargetFor(url, allowBlank) {
  if (allowBlank && (!url || url === "about:blank")) {
    return VEIN_NEWTAB_URL;
  }
  if (url === "about:home" || url === "about:newtab" || url === "about:welcome") {
    return VEIN_NEWTAB_URL;
  }
  if (typeof url !== "string") return null;
  if (url.startsWith("about:sessionrestore")) return VEIN_RESTORE_URL;
  if (url.startsWith("about:preferences")) return VEIN_SETTINGS_URL;
  if (url.startsWith("about:addons")) return VEIN_EXTENSIONS_URL;
  if (url.startsWith("about:protections")) return VEIN_SHIELD_URL;
  if (url.startsWith("about:downloads")) return VEIN_PRISM_URL;
  if (url.startsWith("about:support")) return VEIN_HELP_URL;
  if (url.startsWith("about:mozilla") || url.startsWith("about:credits") || url.startsWith("about:about") || url.startsWith("about:rights")) {
    return VEIN_ABOUT_URL;
  }
  return null;
}

async function syncVeinBookmarks() {
  if (!browser.bookmarks || !browser.bookmarks.getTree) return;
  try {
    const tree = await browser.bookmarks.getTree();
    async function walk(nodes) {
      for (const n of nodes) {
        const title = String(n.title || "").trim();
        const url = String(n.url || "");
        if (!n.url && title === "Mozilla Firefox") {
          await browser.bookmarks.update(n.id, { title: "Vein" }).catch(() => {});
        } else if (url.includes("customize-firefox") || title === "Customize Firefox") {
          await browser.bookmarks.remove(n.id).catch(() => {});
          continue;
        } else if (title === "Get Help" && url.includes("mozilla.org")) {
          await browser.bookmarks.update(n.id, { title: "Help", url: VEIN_HELP_URL }).catch(() => {});
        } else if (title === "Get Involved" && url.includes("mozilla.org")) {
          await browser.bookmarks.update(n.id, { title: "Contact", url: VEIN_CONTACT_URL }).catch(() => {});
        } else if (title === "About Us" && url.includes("mozilla.org")) {
          await browser.bookmarks.update(n.id, { title: "About Us", url: VEIN_ABOUT_URL }).catch(() => {});
        }
        if (n.children) {
          await walk(n.children);
        }
      }
    }
    await walk(tree);
  } catch {}
}

async function redirectDefaultTabs() {
  try {
    const tabs = await browser.tabs.query({});
    const onlyOneTab = tabs.length === 1;
    for (const t of tabs) {
      if (t.id && !tabWorkspaces[t.id]) {
        tabWorkspaces[t.id] = activeWorkspaceId;
      }
      const url = t.pendingUrl || t.url || "";
      if (url.startsWith("moz-extension://")) continue;
      const target = redirectTargetFor(url, onlyOneTab && !t.openerTabId);
      if (target && t.id && url !== target) {
        browser.tabs.update(t.id, { url: target }).catch(() => {});
      }
    }
    await persistTabWorkspaces();
  } catch {}
}

browser.tabs.onCreated.addListener(async (tab) => {
  if (tab && tab.id) {
    if (!tabWorkspaces[tab.id]) {
      tabWorkspaces[tab.id] = activeWorkspaceId;
      await persistTabWorkspaces();
      broadcastWorkspace();
    }
    const pending = tab.pendingUrl || tab.url || "";
    if (!pending || pending === "about:blank" || pending.startsWith("moz-extension://")) {
      return;
    }
    const target = redirectTargetFor(pending, false);
    if (target && pending !== target) {
      browser.tabs.update(tab.id, { url: target }).catch(() => {});
    }
  }
});

browser.tabs.onRemoved.addListener(async (tabId) => {
  if (tabWorkspaces[tabId]) {
    delete tabWorkspaces[tabId];
    await persistTabWorkspaces();
    broadcastWorkspace();
  }
});

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  const url = changeInfo.url || (changeInfo.status === "loading" && tab && tab.url) || "";
  if (!url || url === "about:blank" || url.startsWith("moz-extension://")) return;
  const target = redirectTargetFor(url, false);
  if (target && url !== target) {
    browser.tabs.update(tabId, { url: target }).catch(() => {});
  }
});

async function triggerCommandPalette() {
  const tabs = await browser.tabs.query({ active: true, currentWindow: true });
  const active = tabs[0];
  if (!active || !active.id || !/^https?:/.test(active.url || "")) {
    openExtensionPage("newtab/index.html");
    return;
  }
  try {
    await browser.tabs.sendMessage(active.id, { type: "vein:toggle-palette" });
  } catch {
    try {
      await browser.scripting.executeScript({
        target: { tabId: active.id },
        files: ["content/commandpalette.js"]
      });
      await browser.tabs.sendMessage(active.id, { type: "vein:toggle-palette" });
    } catch {
      openExtensionPage("newtab/index.html");
    }
  }
}

browser.runtime.onInstalled.addListener(async () => {
  await loadWorkspaceState();
  syncBrowserTheme();
  syncVeinBookmarks();
  redirectDefaultTabs();
  browser.contextMenus.removeAll(() => {
    browser.contextMenus.create({
      id: "vein-open-split",
      title: "Open in Vein Split View",
      contexts: ["link", "page"]
    });
  });
});

browser.runtime.onStartup.addListener(async () => {
  await loadWorkspaceState();
  syncBrowserTheme();
  syncVeinBookmarks();
  redirectDefaultTabs();
});

loadWorkspaceState().then(() => {
  syncBrowserTheme();
  syncVeinBookmarks();
  redirectDefaultTabs();
  setTimeout(redirectDefaultTabs, 350);
  setTimeout(redirectDefaultTabs, 1100);
});

browser.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "vein-open-split") {
    const targetUrl = info.linkUrl || (tab && tab.url) || "";
    const splitUrl = browser.runtime.getURL(`split/index.html?right=${encodeURIComponent(targetUrl)}`);
    browser.tabs.create({ url: splitUrl });
  }
});

browser.commands.onCommand.addListener((cmd) => {
  if (cmd === "toggle-sidebar") {
    if (browser.sidebarAction && browser.sidebarAction.toggle) {
      browser.sidebarAction.toggle();
    }
  } else if (cmd === "open-command-palette") {
    triggerCommandPalette();
  } else if (cmd === "open-settings") {
    openExtensionPage("settings/index.html");
  } else if (cmd === "open-extensions") {
    openExtensionPage("extensions/index.html");
  } else if (cmd === "open-split") {
    openExtensionPage("split/index.html");
  }
});

browser.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (!msg || !msg.type) return false;

  if (msg.type === "vein:theme-sync") {
    syncBrowserTheme().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === "vein:open-page") {
    openExtensionPage(msg.path).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === "vein:toggle-sidebar") {
    if (browser.sidebarAction && browser.sidebarAction.toggle) {
      browser.sidebarAction.toggle();
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "vein:get-workspace-state") {
    sendResponse({ id: activeWorkspaceId, tabWorkspaces });
    return false;
  }

  if (msg.type === "vein:set-workspace" && msg.id) {
    switchWorkspace(msg.id, Boolean(msg.focusTab)).then(() => sendResponse({ ok: true, id: activeWorkspaceId, tabWorkspaces }));
    return true;
  }

  if (msg.type === "vein:assign-tab" && msg.tabId && msg.wsId) {
    tabWorkspaces[msg.tabId] = msg.wsId;
    persistTabWorkspaces().then(() => {
      broadcastWorkspace();
      sendResponse({ ok: true, tabWorkspaces });
    });
    return true;
  }

  if (msg.type === "vein:list-tabs") {
    browser.tabs.query({}).then((tabs) => {
      sendResponse({
        tabs: tabs.map((t) => ({
          id: t.id,
          title: t.title,
          url: t.url,
          favIconUrl: t.favIconUrl,
          active: t.active,
          wsId: tabWorkspaces[t.id] || "index"
        }))
      });
    });
    return true;
  }

  if (msg.type === "vein:focus-tab" && msg.tabId) {
    browser.tabs.update(msg.tabId, { active: true }).then(() => sendResponse({ ok: true }));
    return true;
  }

  return false;
});
