(function () {
  let state = null;
  let filter = "";
  let showAllTabs = false;
  let tabWorkspaces = {};
  let renderSeq = 0;
  let renderTimer = null;

  const wsEl = document.getElementById("sbWs");
  const wsLabel = document.getElementById("sbWsLabel");
  const essEl = document.getElementById("sbEss");
  const coreEl = document.getElementById("sbCore");
  const tabList = document.getElementById("tabList");
  const bookmarkList = document.getElementById("bookmarkList");

  function currentWorkspace() {
    if (!state || !state.workspaces || !state.workspaces.length) return null;
    return state.workspaces.find((w) => w.id === state.active_workspace_id) || state.workspaces[0];
  }

  function scheduleRenderTabs() {
    clearTimeout(renderTimer);
    renderTimer = setTimeout(() => {
      renderTabs();
    }, 55);
  }

  async function refreshThemeFromState() {
    try {
      const res = await VeinAPI.getState();
      if (res.state) {
        state = res.state;
        coreEl.textContent = res.online ? "ONLINE" : "LOCAL";
        if (state.settings && state.settings.appearance) {
          VeinAPI.applyTheme(state.settings.appearance);
          syncUiPanel(state.settings.appearance);
        }
        renderWorkspaces();
        renderEssentials();
        scheduleRenderTabs();
      }
    } catch {}
  }

  function syncUiPanel(ap) {
    if (!ap) return;
    const isLight = ap.theme_preset === "paper-light";
    const themeBtn = document.getElementById("sbThemeBtn");
    const boxBtn = document.getElementById("sbBoxBtn");
    const op = document.getElementById("sbOpacity");
    const opVal = document.getElementById("sbOpacityVal");
    const bl = document.getElementById("sbBlur");
    const blVal = document.getElementById("sbBlurVal");
    const dm = document.getElementById("sbDim");
    const dmVal = document.getElementById("sbDimVal");
    const bgUrl = document.getElementById("sbBgUrl");
    const bgOnSb = document.getElementById("sbBgOnSidebar");
    if (themeBtn) themeBtn.textContent = isLight ? "DARK" : "LIGHT";
    if (boxBtn) boxBtn.textContent = ap.box_style === "sharp" ? "BOX" : (ap.box_style === "round" ? "ROUND" : "CURVED");
    const opNum = typeof ap.glass_opacity === "number" ? ap.glass_opacity : 72;
    if (op) op.value = opNum;
    if (opVal) opVal.textContent = `${opNum}%`;
    const blNum = typeof ap.background_blur === "number" ? ap.background_blur : 0;
    if (bl) bl.value = blNum;
    if (blVal) blVal.textContent = `${blNum}px`;
    const dmNum = typeof ap.background_dim === "number" ? ap.background_dim : 38;
    if (dm) dm.value = dmNum;
    if (dmVal) dmVal.textContent = `${dmNum}%`;
    if (bgUrl && document.activeElement !== bgUrl) bgUrl.value = ap.background_url || "";
    if (bgOnSb) bgOnSb.checked = ap.background_on_sidebar !== false;
  }

  function renderWorkspaces() {
    const frag = document.createDocumentFragment();
    if (state && Array.isArray(state.workspaces)) {
      for (const ws of state.workspaces) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ws-chip" + (!showAllTabs && ws.id === state.active_workspace_id ? " active" : "");
        if (ws.icon_url) {
          const ic = document.createElement("img");
          ic.className = "ws-chip-icon";
          ic.src = ws.icon_url;
          ic.alt = "";
          b.appendChild(ic);
          b.appendChild(document.createTextNode(ws.name));
        } else if (ws.emoji) {
          b.textContent = `${ws.emoji} ${ws.name}`;
        } else {
          b.textContent = `${ws.code} ${ws.name}`;
        }
        b.addEventListener("click", async () => {
          showAllTabs = false;
          state.active_workspace_id = ws.id;
          renderWorkspaces();
          renderEssentials();
          try {
            const reply = await browser.runtime.sendMessage({ type: "vein:set-workspace", id: ws.id, focusTab: true });
            if (reply && reply.tabWorkspaces) tabWorkspaces = reply.tabWorkspaces;
          } catch {}
          scheduleRenderTabs();
        });
        frag.appendChild(b);
      }
    }

    const allBtn = document.createElement("button");
    allBtn.type = "button";
    allBtn.className = "ws-chip" + (showAllTabs ? " active" : "");
    allBtn.textContent = "ALL";
    allBtn.addEventListener("click", () => {
      showAllTabs = !showAllTabs;
      renderWorkspaces();
      scheduleRenderTabs();
    });
    frag.appendChild(allBtn);
    wsEl.replaceChildren(frag);
  }

  function renderEssentials() {
    const ws = currentWorkspace();
    const frag = document.createDocumentFragment();
    if (!ws) {
      essEl.replaceChildren(frag);
      return;
    }
    wsLabel.textContent = ws.emoji ? `${ws.emoji} ${ws.name.toUpperCase()}` : `${ws.code} / ${ws.name.toUpperCase()}`;
    const list = ws.essentials || [];
    if (!list.length) {
      const empty = document.createElement("span");
      empty.className = "v-eyebrow";
      empty.style.gridColumn = "1 / -1";
      empty.textContent = "No pinned sites yet";
      frag.appendChild(empty);
      essEl.replaceChildren(frag);
      return;
    }
    list.forEach((site, idx) => {
      const b = document.createElement("div");
      b.className = "ess-pill";
      b.setAttribute("role", "button");
      b.tabIndex = 0;

      const nm = document.createElement("span");
      nm.className = "ess-pill-name";
      nm.textContent = site.title || site.url;

      const code = document.createElement("span");
      code.className = "ess-pill-code";
      code.textContent = site.code || "--";

      const del = document.createElement("button");
      del.type = "button";
      del.className = "ess-pill-del";
      del.title = "Unpin";
      del.textContent = "x";
      del.addEventListener("click", async (e) => {
        e.stopPropagation();
        ws.essentials.splice(idx, 1);
        renderEssentials();
        try { await VeinAPI.saveWorkspaces(state.workspaces); } catch {}
        try { await browser.runtime.sendMessage({ type: "vein:workspaces-updated", workspaces: state.workspaces }); } catch {}
      });

      const openPin = async () => {
        try {
          const created = await browser.tabs.create({ url: site.url });
          if (created && created.id) {
            browser.runtime.sendMessage({ type: "vein:assign-tab", tabId: created.id, wsId: ws.id }).catch(() => {});
          }
        } catch {}
      };

      b.addEventListener("click", openPin);
      b.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openPin();
        }
      });

      b.appendChild(nm);
      b.appendChild(code);
      b.appendChild(del);
      frag.appendChild(b);
    });
    essEl.replaceChildren(frag);
  }

  function nextWorkspaceId(cur) {
    if (!state || !state.workspaces || !state.workspaces.length) return "index";
    const idx = state.workspaces.findIndex((w) => w.id === cur);
    return state.workspaces[(idx + 1) % state.workspaces.length].id;
  }

  async function renderTabs() {
    if (!browser.tabs) return;
    const seq = ++renderSeq;
    let tabs = [];
    try {
      tabs = await browser.tabs.query({});
    } catch {
      return;
    }
    if (seq !== renderSeq) return;

    const activeWsId = state ? state.active_workspace_id : "index";
    const filtered = tabs.filter((t) => {
      const tWs = tabWorkspaces[t.id] || "index";
      if (!showAllTabs && tWs !== activeWsId) return false;
      if (!filter) return true;
      return `${t.title || ""} ${t.url || ""}`.toLowerCase().includes(filter);
    });

    const frag = document.createDocumentFragment();
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "sb-row";
      const label = document.createElement("span");
      label.className = "sb-row-label";
      label.textContent = `No tabs in ${showAllTabs ? "browser" : activeWsId.toUpperCase()}.`;
      empty.appendChild(label);
      frag.appendChild(empty);
      tabList.replaceChildren(frag);
      return;
    }

    filtered.forEach((t, i) => {
      const tWs = tabWorkspaces[t.id] || "index";
      const wsObj = state && state.workspaces ? state.workspaces.find((w) => w.id === tWs) : null;
      const row = document.createElement("div");
      row.className = "sb-row" + (t.active ? " active" : "");

      const idx = document.createElement("span");
      idx.className = "sb-row-idx";
      idx.textContent = showAllTabs && wsObj ? wsObj.code : String(i + 1).padStart(2, "0");

      const label = document.createElement("span");
      label.className = "sb-row-label";
      label.textContent = t.title || t.url || "Tab";
      label.title = t.title || t.url || "";

      const move = document.createElement("button");
      move.type = "button";
      move.className = "sb-move";
      move.title = "Move tab to next workspace";
      move.textContent = "->";
      move.addEventListener("click", async (e) => {
        e.stopPropagation();
        const target = nextWorkspaceId(tWs);
        tabWorkspaces[t.id] = target;
        try {
          await browser.runtime.sendMessage({ type: "vein:assign-tab", tabId: t.id, wsId: target });
        } catch {}
        scheduleRenderTabs();
      });

      const close = document.createElement("button");
      close.type = "button";
      close.className = "sb-close";
      close.title = "Close tab";
      close.textContent = "x";
      close.addEventListener("click", async (e) => {
        e.stopPropagation();
        try { await browser.tabs.remove(t.id); } catch {}
        scheduleRenderTabs();
      });

      row.appendChild(idx);
      row.appendChild(label);
      row.appendChild(move);
      row.appendChild(close);
      row.addEventListener("click", () => {
        browser.tabs.update(t.id, { active: true }).catch(() => {});
      });
      frag.appendChild(row);
    });
    tabList.replaceChildren(frag);
  }

  function flattenBookmarks(nodes, out) {
    for (const n of nodes) {
      if (n.url && /^(https?|moz-extension):/.test(n.url)) out.push(n);
      if (n.children) flattenBookmarks(n.children, out);
    }
  }

  async function renderBookmarks() {
    if (!browser.bookmarks) return;
    let tree = [];
    try {
      tree = await browser.bookmarks.getTree();
    } catch {
      return;
    }
    const flat = [];
    flattenBookmarks(tree, flat);
    const filtered = flat.filter((b) => {
      if (!filter) return true;
      return `${b.title || ""} ${b.url || ""}`.toLowerCase().includes(filter);
    });
    const frag = document.createDocumentFragment();
    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "sb-row";
      const lbl = document.createElement("span");
      lbl.className = "sb-row-label";
      lbl.textContent = "No bookmarks yet.";
      empty.appendChild(lbl);
      frag.appendChild(empty);
      bookmarkList.replaceChildren(frag);
      return;
    }
    filtered.slice(0, 80).forEach((b, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sb-row";
      const idx = document.createElement("span");
      idx.className = "sb-row-idx";
      idx.textContent = String(i + 1).padStart(2, "0");
      const lbl = document.createElement("span");
      lbl.className = "sb-row-label";
      lbl.textContent = b.title || b.url;
      lbl.title = b.url;
      btn.appendChild(idx);
      btn.appendChild(lbl);
      btn.addEventListener("click", async () => {
        try {
          const created = await browser.tabs.create({ url: b.url });
          if (created && created.id && state) {
            browser.runtime.sendMessage({ type: "vein:assign-tab", tabId: created.id, wsId: state.active_workspace_id }).catch(() => {});
          }
        } catch {}
      });
      frag.appendChild(btn);
    });
    bookmarkList.replaceChildren(frag);
  }

  function bind() {
    document.querySelectorAll(".sb-tab[data-pane]").forEach((t) => {
      t.addEventListener("click", () => {
        document.querySelectorAll(".sb-tab[data-pane]").forEach((x) => x.classList.remove("active"));
        document.querySelectorAll(".sb-pane").forEach((x) => x.classList.remove("active"));
        t.classList.add("active");
        const target = t.dataset.pane === "bookmarks" ? "paneBookmarks" : "paneTabs";
        document.getElementById(target).classList.add("active");
        if (target === "paneBookmarks") renderBookmarks();
      });
    });

    document.getElementById("btnOpenHistory").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("history/index.html") });
    });

    document.getElementById("sbFilter").addEventListener("input", (e) => {
      filter = e.target.value.trim().toLowerCase();
      scheduleRenderTabs();
      if (document.getElementById("paneBookmarks").classList.contains("active")) {
        renderBookmarks();
      }
    });

    const pinBtn = document.getElementById("btnPinActive");
    function flashPin(label) {
      pinBtn.textContent = label;
      clearTimeout(flashPin._t);
      flashPin._t = setTimeout(() => { pinBtn.textContent = "+ PIN"; }, 1400);
    }

    pinBtn.addEventListener("click", async () => {
      if (!state) {
        const fresh = await VeinAPI.getState();
        state = fresh.state;
      }
      const ws = currentWorkspace();
      if (!ws) {
        flashPin("NO WS");
        return;
      }
      let active = null;
      try {
        [active] = await browser.tabs.query({ active: true, currentWindow: true });
      } catch {}
      if (!active || !active.url || !/^(https?|moz-extension):/.test(active.url)) {
        flashPin("WEB TAB");
        return;
      }
      const title = (active.title || active.url).replace(/\s*[â€”-]\s*Vein$/i, "").slice(0, 18).trim() || "Pin";
      const code = title.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "WS";
      ws.essentials = ws.essentials || [];
      if (ws.essentials.some((x) => x.url === active.url)) {
        flashPin("EXISTS");
        return;
      }
      ws.essentials.push({ title, url: active.url, code });
      renderEssentials();
      try {
        await VeinAPI.saveWorkspaces(state.workspaces);
        flashPin("PINNED");
      } catch {
        flashPin("LOCAL");
      }
      try { await browser.runtime.sendMessage({ type: "vein:workspaces-updated", workspaces: state.workspaces }); } catch {}
    });

    document.getElementById("btnNewTab").addEventListener("click", async () => {
      const created = await browser.tabs.create({ url: browser.runtime.getURL("newtab/index.html") });
      if (created && created.id && state) {
        browser.runtime.sendMessage({ type: "vein:assign-tab", tabId: created.id, wsId: state.active_workspace_id }).catch(() => {});
      }
    });
    document.getElementById("btnNotes").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("notes/index.html") });
    });
    document.getElementById("btnPrism").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("prism/index.html") });
    });
    document.getElementById("btnSplit").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("split/index.html") });
    });
    document.getElementById("btnShield").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("blocked/index.html") });
    });
    document.getElementById("btnSettings").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("settings/index.html") });
    });

    const ctxMenu = document.getElementById("sbCtxMenu");
    const sbRoot = document.querySelector(".sb");
    if (sbRoot && ctxMenu) {
      sbRoot.addEventListener("contextmenu", (e) => {
        if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
        e.preventDefault();
        ctxMenu.hidden = false;
        const maxX = Math.max(8, window.innerWidth - 188);
        const maxY = Math.max(8, window.innerHeight - 250);
        ctxMenu.style.left = `${Math.min(e.clientX, maxX)}px`;
        ctxMenu.style.top = `${Math.min(e.clientY, maxY)}px`;
      });
      document.addEventListener("click", (e) => {
        if (!ctxMenu.hidden && !e.target.closest("#sbCtxMenu")) ctxMenu.hidden = true;
      });
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          ctxMenu.hidden = true;
        }
      });
      ctxMenu.querySelectorAll(".sb-ctx-item").forEach((item) => {
        item.addEventListener("click", async () => {
          ctxMenu.hidden = true;
          const act = item.dataset.act;
          if (act === "ui") {
            const p = document.getElementById("sbUiPanel");
            if (p) {
              p.hidden = false;
              if (state && state.settings) syncUiPanel(state.settings.appearance);
            }
          } else if (act === "newtab") {
            browser.tabs.create({ url: browser.runtime.getURL("newtab/index.html") });
          } else if (act === "reload") {
            const [active] = await browser.tabs.query({ active: true, currentWindow: true });
            if (active && active.id) browser.tabs.reload(active.id);
          } else if (act === "pin") {
            document.getElementById("btnPinActive").click();
          } else if (act === "mode") {
            const btn = document.getElementById("sbThemeBtn");
            if (btn) btn.click();
          } else if (act === "settings") {
            browser.tabs.create({ url: browser.runtime.getURL("settings/index.html#look") });
          }
        });
      });
    }

    const uiPanel = document.getElementById("sbUiPanel");
    const btnUiToggle = document.getElementById("btnUiToggle");
    if (btnUiToggle && uiPanel) {
      btnUiToggle.addEventListener("click", () => {
        uiPanel.hidden = !uiPanel.hidden;
        if (!uiPanel.hidden && state && state.settings) syncUiPanel(state.settings.appearance);
      });
    }

    async function saveAppearance() {
      if (!state || !state.settings) return;
      VeinAPI.applyTheme(state.settings.appearance);
      syncUiPanel(state.settings.appearance);
      try { await VeinAPI.saveSettings(state.settings); } catch {}
    }

    const sbThemeBtn = document.getElementById("sbThemeBtn");
    if (sbThemeBtn) {
      sbThemeBtn.addEventListener("click", async () => {
        if (!state || !state.settings) return;
        const next = state.settings.appearance.theme_preset === "paper-light" ? "obsidian-glass" : "paper-light";
        state.settings.appearance.theme_preset = next;
        state.settings.appearance.theme_mode = next === "paper-light" ? "light" : "dark";
        await saveAppearance();
      });
    }

    const sbBoxBtn = document.getElementById("sbBoxBtn");
    if (sbBoxBtn) {
      sbBoxBtn.addEventListener("click", async () => {
        if (!state || !state.settings) return;
        const order = ["soft", "round", "sharp"];
        const cur = state.settings.appearance.box_style || "soft";
        const next = order[(order.indexOf(cur) + 1) % order.length];
        state.settings.appearance.box_style = next;
        state.settings.appearance.window_radius = next === "sharp" ? 0 : (next === "round" ? 22 : 14);
        await saveAppearance();
      });
    }

    const sbStudioBtn = document.getElementById("sbStudioBtn");
    if (sbStudioBtn) {
      sbStudioBtn.addEventListener("click", () => {
        browser.tabs.create({ url: browser.runtime.getURL("settings/index.html#look") });
      });
    }

    const sbOpacity = document.getElementById("sbOpacity");
    if (sbOpacity) {
      sbOpacity.addEventListener("input", () => {
        if (!state || !state.settings) return;
        state.settings.appearance.glass_opacity = Number(sbOpacity.value);
        VeinAPI.applyTheme(state.settings.appearance);
        document.getElementById("sbOpacityVal").textContent = `${sbOpacity.value}%`;
      });
      sbOpacity.addEventListener("change", saveAppearance);
    }

    const sbBlur = document.getElementById("sbBlur");
    if (sbBlur) {
      sbBlur.addEventListener("input", () => {
        if (!state || !state.settings) return;
        state.settings.appearance.background_blur = Number(sbBlur.value);
        VeinAPI.applyTheme(state.settings.appearance);
        document.getElementById("sbBlurVal").textContent = `${sbBlur.value}px`;
      });
      sbBlur.addEventListener("change", saveAppearance);
    }

    const sbDim = document.getElementById("sbDim");
    if (sbDim) {
      sbDim.addEventListener("input", () => {
        if (!state || !state.settings) return;
        state.settings.appearance.background_dim = Number(sbDim.value);
        VeinAPI.applyTheme(state.settings.appearance);
        document.getElementById("sbDimVal").textContent = `${sbDim.value}%`;
      });
      sbDim.addEventListener("change", saveAppearance);
    }

    const sbBgFile = document.getElementById("sbBgFile");
    if (sbBgFile) {
      sbBgFile.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const out = await VeinAPI.uploadBackground(file);
          if (out && out.settings && state) {
            state.settings = out.settings;
            VeinAPI.applyTheme(state.settings.appearance);
            syncUiPanel(state.settings.appearance);
          }
        } catch {}
        e.target.value = "";
      });
    }

    const sbBgClear = document.getElementById("sbBgClear");
    if (sbBgClear) {
      sbBgClear.addEventListener("click", async () => {
        try {
          const out = await VeinAPI.clearBackground();
          if (out && out.settings && state) {
            state.settings = out.settings;
          } else if (state && state.settings) {
            state.settings.appearance.background_url = "";
            state.settings.appearance.background_file = "";
          }
          if (state && state.settings) {
            VeinAPI.applyTheme(state.settings.appearance);
            syncUiPanel(state.settings.appearance);
          }
        } catch {}
      });
    }

    const sbBgUrlApply = document.getElementById("sbBgUrlApply");
    if (sbBgUrlApply) {
      sbBgUrlApply.addEventListener("click", async () => {
        if (!state || !state.settings) return;
        const val = document.getElementById("sbBgUrl").value.trim();
        state.settings.appearance.background_url = val;
        if (!val) state.settings.appearance.background_file = "";
        await saveAppearance();
      });
    }

    const sbBgOnSidebar = document.getElementById("sbBgOnSidebar");
    if (sbBgOnSidebar) {
      sbBgOnSidebar.addEventListener("change", async () => {
        if (!state || !state.settings) return;
        state.settings.appearance.background_on_sidebar = sbBgOnSidebar.checked;
        await saveAppearance();
      });
    }

    const sbUiFile = document.getElementById("sbUiFile");
    if (sbUiFile) {
      sbUiFile.addEventListener("change", async (e) => {
        const file = e.target.files && e.target.files[0];
        if (!file || !state || !state.settings) return;
        try {
          const pack = await VeinAPI.parseUiPackFile(file);
          state.settings.appearance.custom_ui_packs = state.settings.appearance.custom_ui_packs || [];
          state.settings.appearance.custom_ui_packs.push({
            id: `ui-${Date.now()}`,
            name: pack.name,
            css: pack.css,
            enabled: true
          });
          if (pack.background_url !== null) state.settings.appearance.background_url = pack.background_url;
          if (pack.glass_opacity !== null) state.settings.appearance.glass_opacity = pack.glass_opacity;
          if (pack.box_style) state.settings.appearance.box_style = pack.box_style;
          if (pack.theme_preset) state.settings.appearance.theme_preset = pack.theme_preset;
          await saveAppearance();
        } catch {}
        e.target.value = "";
      });
    }

    browser.runtime.onMessage.addListener((msg) => {
      if (!msg || !msg.type) return;
      if (msg.type === "vein:workspace-changed") {
        if (state && msg.id) state.active_workspace_id = msg.id;
        if (msg.tabWorkspaces) tabWorkspaces = msg.tabWorkspaces;
        renderWorkspaces();
        renderEssentials();
        scheduleRenderTabs();
      } else if (msg.type === "vein:workspaces-updated" && msg.workspaces && state) {
        state.workspaces = msg.workspaces;
        renderEssentials();
      } else if (msg.type === "vein:theme-changed") {
        refreshThemeFromState();
      } else if (msg.type === "vein:open-theme-table") {
        const openBtn = document.getElementById("btnThemeTable");
        const bd = document.getElementById("themeTableBackdrop");
        if (openBtn && bd && bd.hidden) openBtn.click();
      }
    });

    browser.tabs.onCreated.addListener(scheduleRenderTabs);
    browser.tabs.onRemoved.addListener(scheduleRenderTabs);
    browser.tabs.onActivated.addListener(scheduleRenderTabs);
    browser.tabs.onUpdated.addListener((_id, info) => {
      if (info && (info.title || info.url || info.status === "complete")) {
        scheduleRenderTabs();
      }
    });
  }

  async function init() {
    bind();
    await refreshThemeFromState();
    try {
      const wsState = await browser.runtime.sendMessage({ type: "vein:get-workspace-state" });
      if (wsState) {
        if (state && wsState.id) state.active_workspace_id = wsState.id;
        if (wsState.tabWorkspaces) tabWorkspaces = wsState.tabWorkspaces;
      }
    } catch {}
    renderWorkspaces();
    renderEssentials();
    scheduleRenderTabs();
  }

  init();
})();

