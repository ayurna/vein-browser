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
let adblockEnabled = true;
let adblockAllowlist = [];
let adblockCustomRules = [];
let adblockTotalBlocked = 0;
let adblockTabCounts = {};
const STATIC_RULE_COUNT = 224;

function normalizeDomain(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .split("/")[0]
    .replace(/^\|\|/, "")
    .replace(/\^.*$/, "");
}

function updateBadge(tabId) {
  if (!browser.action || !browser.action.setBadgeText) return;
  const count = adblockTabCounts[tabId] || 0;
  const text = !adblockEnabled || count === 0 ? "" : (count > 99 ? "99+" : String(count));
  browser.action.setBadgeText({ tabId, text }).catch(() => {});
  if (browser.action.setBadgeBackgroundColor) {
    browser.action.setBadgeBackgroundColor({ tabId, color: "#2f8be6" }).catch(() => {});
  }
}

async function syncAdblockState() {
  try {
    const stored = await browser.storage.local.get([
      "veinAdblockEnabled",
      "veinAdblockAllowlist",
      "veinAdblockCustomRules",
      "veinAdblockTotalBlocked"
    ]);
    adblockEnabled = stored.veinAdblockEnabled !== false;
    adblockAllowlist = Array.isArray(stored.veinAdblockAllowlist) ? stored.veinAdblockAllowlist.map(normalizeDomain).filter(Boolean) : [];
    adblockCustomRules = Array.isArray(stored.veinAdblockCustomRules) ? stored.veinAdblockCustomRules.map(normalizeDomain).filter(Boolean) : [];
    if (typeof stored.veinAdblockTotalBlocked === "number") {
      adblockTotalBlocked = stored.veinAdblockTotalBlocked;
    }
  } catch {}

  if (browser.declarativeNetRequest) {
    try {
      await browser.declarativeNetRequest.updateEnabledRulesets({
        enableRulesetIds: adblockEnabled ? ["vein-adblock"] : [],
        disableRulesetIds: adblockEnabled ? [] : ["vein-adblock"]
      });
    } catch {}
    try {
      const existing = await browser.declarativeNetRequest.getDynamicRules();
      const removeRuleIds = existing.map((r) => r.id);
      const addRules = [];
      let allowId = 10000;
      for (const domain of adblockAllowlist) {
        addRules.push({
          id: allowId++,
          priority: 10,
          action: { type: "allowAllRequests" },
          condition: {
            urlFilter: `||${domain}^`,
            resourceTypes: ["main_frame"]
          }
        });
      }
      if (adblockEnabled) {
        let blockId = 20000;
        for (const domain of adblockCustomRules) {
          addRules.push({
            id: blockId++,
            priority: 2,
            action: { type: "block" },
            condition: {
              urlFilter: `||${domain}^`,
              resourceTypes: ["script", "image", "sub_frame", "xmlhttprequest", "ping", "stylesheet", "font", "media", "other"]
            }
          });
        }
      }
      await browser.declarativeNetRequest.updateDynamicRules({ removeRuleIds, addRules });
    } catch {}
  }

  try {
    const tabs = await browser.tabs.query({});
    for (const tab of tabs) {
      if (tab.id) {
        updateBadge(tab.id);
        if (/^https?:/.test(tab.url || "")) {
          browser.tabs.sendMessage(tab.id, {
            type: "vein:adblock-changed",
            enabled: adblockEnabled,
            allowlist: adblockAllowlist
          }).catch(() => {});
        }
      }
    }
  } catch {}
}

if (browser.declarativeNetRequest && browser.declarativeNetRequest.onRuleMatchedDebug) {
  let saveCounter = 0;
  browser.declarativeNetRequest.onRuleMatchedDebug.addListener((info) => {
    if (!info || !info.rule) return;
    if (info.rule.id >= 10000 && info.rule.id < 20000) return;
    adblockTotalBlocked += 1;
    const tid = info.request && typeof info.request.tabId === "number" ? info.request.tabId : -1;
    if (tid >= 0) {
      adblockTabCounts[tid] = (adblockTabCounts[tid] || 0) + 1;
      updateBadge(tid);
    }
    saveCounter += 1;
    if (saveCounter % 5 === 0) {
      browser.storage.local.set({ veinAdblockTotalBlocked: adblockTotalBlocked }).catch(() => {});
    }
  });
}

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

function hexToRgbTuple(hex) {
  const h = String(hex || "#080a0f").replace("#", "").trim();
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
  const n = parseInt(full, 16);
  if (Number.isNaN(n)) return [8, 10, 15];
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHexColor(aHex, bHex, k) {
  const [r1, g1, b1] = hexToRgbTuple(aHex);
  const [r2, g2, b2] = hexToRgbTuple(bHex);
  const t = Math.max(0, Math.min(1, k));
  const h = (v) => Math.round(v).toString(16).padStart(2, "0");
  return `#${h(r1 + (r2 - r1) * t)}${h(g1 + (g2 - g1) * t)}${h(b1 + (b2 - b1) * t)}`;
}

async function syncBrowserTheme() {
  try {
    const res = await fetch(`${API_BASE}/api/state`);
    if (!res.ok) return;
    const state = await res.json();
    const ap = (state.settings && state.settings.appearance) || {};
    const key = ap.theme_preset || "obsidian-glass";
    const t = THEMES[key] || THEMES["obsidian-glass"];
    const modePref = ap.theme_mode || (key === "paper-light" ? "light" : "dark");
    const sysLight = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    const isLight = modePref === "dark" ? false : (modePref === "light" ? true : (modePref === "auto" ? sysLight : key === "paper-light"));
    const mode = isLight ? "light" : "dark";
    const fgCol = isLight ? "#0a0c10" : "#f5f8ff";
    const mutedCol = isLight ? "#475569" : "#a6b2c6";
    const lineCol = isLight ? "rgba(10, 12, 16, 0.18)" : "rgba(255, 255, 255, 0.18)";
    const frameHex = isLight ? "#f4f6fa" : t.frame;
    const toolbarHex = isLight ? "#ffffff" : t.toolbar;
    const frameCol = frameHex;
    const toolbarCol = toolbarHex;
    const popupCol = isLight ? "#ffffff" : "#0b0e14";
    const fieldCol = isLight ? "#eceff5" : t.field;
    const accentCol = isLight ? "#2f8be6" : "#5cb0ff";

    const webTheme = {
      mode,
      stops: [],
      angle: 135,
      strength: 0,
      tintWeb: false
    };

    try { await browser.storage.local.set({ veinThemeMode: mode, veinWebTheme: webTheme }); } catch {}
    try {
      const tabs = await browser.tabs.query({});
      for (const tab of tabs) {
        if (tab.id && /^https?:/.test(tab.url || "")) {
          browser.tabs.sendMessage(tab.id, { type: "vein:page-theme", mode, webTheme }).catch(() => {});
        }
      }
    } catch {}

    if (browser.theme && browser.theme.update) {
      await browser.theme.update({
        properties: {
          color_scheme: mode
        },
        colors: {
          frame: frameCol,
          frame_inactive: frameCol,
          tab_background_text: mutedCol,
          tab_selected: fieldCol,
          tab_text: fgCol,
          tab_line: accentCol,
          toolbar: toolbarCol,
          toolbar_text: fgCol,
          icons: fgCol,
          icons_attention: accentCol,
          toolbar_field: fieldCol,
          toolbar_field_text: fgCol,
          toolbar_field_text_focus: fgCol,
          toolbar_field_border: lineCol,
          toolbar_field_focus: isLight ? "#ffffff" : fieldCol,
          toolbar_field_border_focus: accentCol,
          toolbar_top_separator: "transparent",
          toolbar_bottom_separator: lineCol,
          popup: popupCol,
          popup_text: fgCol,
          popup_border: lineCol,
          popup_highlight: accentCol,
          popup_highlight_text: isLight ? "#ffffff" : "#04101e",
          sidebar: frameCol,
          sidebar_text: fgCol,
          sidebar_border: lineCol,
          sidebar_highlight: accentCol,
          sidebar_highlight_text: isLight ? "#ffffff" : "#04101e",
          ntp_background: frameHex,
          ntp_text: fgCol,
          button_background_hover: lineCol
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

async function redirectDefaultTabs(replaceBlank) {
  try {
    const tabs = await browser.tabs.query({});
    const onlyOneTab = tabs.length === 1;
    for (const t of tabs) {
      if (t.id && !tabWorkspaces[t.id]) {
        tabWorkspaces[t.id] = activeWorkspaceId;
      }
      const url = t.pendingUrl || t.url || "";
      if (url.startsWith("moz-extension://")) continue;
      const allowBlank = Boolean(replaceBlank && !t.openerTabId) || (onlyOneTab && !t.openerTabId);
      const target = redirectTargetFor(url, allowBlank);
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
  if (adblockTabCounts[tabId]) {
    delete adblockTabCounts[tabId];
  }
  if (tabWorkspaces[tabId]) {
    delete tabWorkspaces[tabId];
    await persistTabWorkspaces();
    broadcastWorkspace();
  }
});

browser.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "loading" && changeInfo.url && /^https?:/.test(changeInfo.url)) {
    adblockTabCounts[tabId] = 0;
    updateBadge(tabId);
  }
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
  redirectDefaultTabs(true);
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
  redirectDefaultTabs(true);
});

let lastThemeSeq = -1;
let lastWsSeq = -1;

async function pollPendingUrls() {
  try {
    const res = await fetch(`${API_BASE}/api/tabs/pending`);
    if (!res.ok) return;
    const data = await res.json();
    if (data && typeof data.theme_seq === "number") {
      if (lastThemeSeq !== -1 && data.theme_seq !== lastThemeSeq) {
        syncBrowserTheme().then(() => {
          browser.runtime.sendMessage({ type: "vein:theme-changed" }).catch(() => {});
        });
      }
      lastThemeSeq = data.theme_seq;
    }
    if (data && typeof data.ws_seq === "number") {
      if (lastWsSeq !== -1 && data.ws_seq !== lastWsSeq) {
        fetch(`${API_BASE}/api/state`).then((r) => r.ok ? r.json() : null).then((st) => {
          if (st && st.workspaces) {
            browser.runtime.sendMessage({ type: "vein:workspaces-updated", workspaces: st.workspaces }).catch(() => {});
          }
        }).catch(() => {});
      }
      lastWsSeq = data.ws_seq;
    }
    if (data && Array.isArray(data.urls)) {
      for (const raw of data.urls) {
        if (!raw || typeof raw !== "string") continue;
        if (raw === "__vein_new_window__") {
          if (browser.windows && browser.windows.create) {
            await browser.windows.create({ url: VEIN_NEWTAB_URL, focused: true }).catch(() => {});
          }
          continue;
        }
        const url = /^(https?|file):/i.test(raw) ? raw : `https://${raw}`;
        const created = await browser.tabs.create({ url, active: true });
        if (created && created.id) {
          tabWorkspaces[created.id] = activeWorkspaceId;
          if (created.windowId && browser.windows && browser.windows.update) {
            browser.windows.update(created.windowId, { focused: true }).catch(() => {});
          }
        }
      }
      if (data.urls.length) {
        await persistTabWorkspaces();
        broadcastWorkspace();
      }
    }
  } catch {}
}

setInterval(pollPendingUrls, 800);

loadWorkspaceState().then(() => {
  syncBrowserTheme();
  syncAdblockState();
  syncVeinBookmarks();
  redirectDefaultTabs(true);
  setTimeout(() => redirectDefaultTabs(false), 250);
  setTimeout(() => redirectDefaultTabs(false), 800);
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
    syncBrowserTheme().then(() => {
      browser.runtime.sendMessage({ type: "vein:theme-changed" }).catch(() => {});
      sendResponse({ ok: true });
    });
    return true;
  }

  if (msg.type === "vein:web-theme-preview" && msg.webTheme) {
    const wt = msg.webTheme;
    browser.storage.local.set({ veinThemeMode: wt.mode, veinWebTheme: wt }).catch(() => {});
    browser.tabs.query({}).then((tabs) => {
      for (const tab of tabs) {
        if (tab.id && /^https?:/.test(tab.url || "")) {
          browser.tabs.sendMessage(tab.id, { type: "vein:page-theme", mode: wt.mode, webTheme: wt }).catch(() => {});
        }
      }
    }).catch(() => {});
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "vein:adblock-sync") {
    syncAdblockState().then(() => sendResponse({
      ok: true,
      enabled: adblockEnabled,
      allowlist: adblockAllowlist,
      customRules: adblockCustomRules,
      totalBlocked: adblockTotalBlocked,
      ruleCount: STATIC_RULE_COUNT + adblockCustomRules.length
    }));
    return true;
  }

  if (msg.type === "vein:adblock-stats") {
    sendResponse({
      ok: true,
      enabled: adblockEnabled,
      allowlist: adblockAllowlist,
      customRules: adblockCustomRules,
      totalBlocked: adblockTotalBlocked,
      ruleCount: STATIC_RULE_COUNT + adblockCustomRules.length
    });
    return false;
  }

  if (msg.type === "vein:adblock-reset") {
    adblockTotalBlocked = 0;
    adblockTabCounts = {};
    browser.storage.local.set({ veinAdblockTotalBlocked: 0 }).catch(() => {});
    browser.tabs.query({}).then((tabs) => tabs.forEach((t) => t.id && updateBadge(t.id))).catch(() => {});
    sendResponse({ ok: true, totalBlocked: 0 });
    return false;
  }

  if (msg.type === "vein:open-page") {
    openExtensionPage(msg.path).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === "vein:toggle-sidebar") {
    if (browser.sidebarAction && browser.sidebarAction.toggle) {
      browser.sidebarAction.toggle().catch(() => {});
    }
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === "vein:open-theme-sidebar") {
    sendResponse({ ok: false });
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
