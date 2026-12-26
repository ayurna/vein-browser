(function () {
  let state = null;
  let filter = "";
  let showAllTabs = false;
  let tabWorkspaces = {};

  const wsEl = document.getElementById("sbWs");
  const wsLabel = document.getElementById("sbWsLabel");
  const essEl = document.getElementById("sbEss");
  const coreEl = document.getElementById("sbCore");
  const tabList = document.getElementById("tabList");
  const bookmarkList = document.getElementById("bookmarkList");

  function currentWorkspace() {
    if (!state || !state.workspaces) return null;
    return state.workspaces.find((w) => w.id === state.active_workspace_id) || state.workspaces[0];
  }

  function renderWorkspaces() {
    wsEl.innerHTML = "";
    if (!state || !state.workspaces) return;

    for (const ws of state.workspaces) {
      const b = document.createElement("button");
      b.className = "ws-chip" + (!showAllTabs && ws.id === state.active_workspace_id ? " active" : "");
      b.textContent = `${ws.code} ${ws.name}`;
      b.addEventListener("click", async () => {
        showAllTabs = false;
        state.active_workspace_id = ws.id;
        renderWorkspaces();
        renderEssentials();
        try {
          const reply = await browser.runtime.sendMessage({ type: "vein:set-workspace", id: ws.id, focusTab: true });
          if (reply && reply.tabWorkspaces) tabWorkspaces = reply.tabWorkspaces;
        } catch {}
        renderTabs();
      });
      wsEl.appendChild(b);
    }

    const allBtn = document.createElement("button");
    allBtn.className = "ws-chip" + (showAllTabs ? " active" : "");
    allBtn.textContent = "ALL";
    allBtn.addEventListener("click", () => {
      showAllTabs = !showAllTabs;
      renderWorkspaces();
      renderTabs();
    });
    wsEl.appendChild(allBtn);
  }

  function renderEssentials() {
    const ws = currentWorkspace();
    essEl.innerHTML = "";
    if (!ws) return;
    wsLabel.textContent = `${ws.code} / ${ws.name.toUpperCase()}`;
    const list = ws.essentials || [];
    if (!list.length) {
      essEl.innerHTML = '<span class="v-eyebrow" style="grid-column:1/-1;">No pinned sites yet</span>';
      return;
    }
    list.forEach((site) => {
      const b = document.createElement("button");
      b.className = "ess-pill";
      b.innerHTML = `<span class="ess-pill-name">${site.title}</span><span class="ess-pill-code">${site.code || "--"}</span>`;
      b.addEventListener("click", async () => {
        const created = await browser.tabs.create({ url: site.url });
        if (created && created.id) {
          browser.runtime.sendMessage({ type: "vein:assign-tab", tabId: created.id, wsId: ws.id }).catch(() => {});
        }
      });
      essEl.appendChild(b);
    });
  }

  function nextWorkspaceId(cur) {
    if (!state || !state.workspaces || !state.workspaces.length) return "index";
    const idx = state.workspaces.findIndex((w) => w.id === cur);
    return state.workspaces[(idx + 1) % state.workspaces.length].id;
  }

  async function renderTabs() {
    if (!browser.tabs) return;
    const tabs = await browser.tabs.query({});
    tabList.innerHTML = "";
    const activeWsId = state ? state.active_workspace_id : "index";

    const filtered = tabs.filter((t) => {
      const tWs = tabWorkspaces[t.id] || "index";
      if (!showAllTabs && tWs !== activeWsId) return false;
      if (!filter) return true;
      return `${t.title || ""} ${t.url || ""}`.toLowerCase().includes(filter);
    });

    if (!filtered.length) {
      const empty = document.createElement("div");
      empty.className = "sb-row";
      empty.innerHTML = `<span class="sb-row-label">No tabs in ${showAllTabs ? "browser" : activeWsId.toUpperCase()}. Click + TAB or an essential above.</span>`;
      tabList.appendChild(empty);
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
      label.textContent = t.title || t.url;

      const move = document.createElement("button");
      move.className = "sb-move";
      move.title = "Move tab to next workspace";
      move.textContent = "->";
      move.addEventListener("click", async (e) => {
        e.stopPropagation();
        const target = nextWorkspaceId(tWs);
        tabWorkspaces[t.id] = target;
        await browser.runtime.sendMessage({ type: "vein:assign-tab", tabId: t.id, wsId: target });
        renderTabs();
      });

      const close = document.createElement("button");
      close.className = "sb-close";
      close.textContent = "x";
      close.addEventListener("click", async (e) => {
        e.stopPropagation();
        await browser.tabs.remove(t.id);
        renderTabs();
      });

      row.appendChild(idx);
      row.appendChild(label);
      row.appendChild(move);
      row.appendChild(close);
      row.addEventListener("click", () => browser.tabs.update(t.id, { active: true }));
      tabList.appendChild(row);
    });
  }

  function flattenBookmarks(nodes, out) {
    for (const n of nodes) {
      if (n.url && /^(https?|moz-extension):/.test(n.url)) out.push(n);
      if (n.children) flattenBookmarks(n.children, out);
    }
  }

  async function renderBookmarks() {
    if (!browser.bookmarks) return;
    const tree = await browser.bookmarks.getTree();
    const flat = [];
    flattenBookmarks(tree, flat);
    bookmarkList.innerHTML = "";
    const filtered = flat.filter((b) => {
      if (!filter) return true;
      return `${b.title || ""} ${b.url || ""}`.toLowerCase().includes(filter);
    });
    if (!filtered.length) {
      bookmarkList.innerHTML = '<div class="sb-row"><span class="sb-row-label">No bookmarks yet.</span></div>';
      return;
    }
    filtered.slice(0, 60).forEach((b, i) => {
      const a = document.createElement("a");
      a.className = "sb-row";
      a.href = b.url;
      a.target = "_blank";
      a.innerHTML = `<span class="sb-row-idx">${String(i + 1).padStart(2, "0")}</span><span class="sb-row-label">${b.title || b.url}</span>`;
      bookmarkList.appendChild(a);
    });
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
      renderTabs();
      renderBookmarks();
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
      const [active] = await browser.tabs.query({ active: true, currentWindow: true });
      if (!active || !active.url || !/^(https?|moz-extension):/.test(active.url)) {
        flashPin("WEB TAB");
        return;
      }
      const title = (active.title || active.url).replace(/\s*[—-]\s*Vein$/i, "").slice(0, 18).trim() || "Pin";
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

    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "vein:workspace-changed") {
        if (state && msg.id) state.active_workspace_id = msg.id;
        if (msg.tabWorkspaces) tabWorkspaces = msg.tabWorkspaces;
        renderWorkspaces();
        renderEssentials();
        renderTabs();
      } else if (msg && msg.type === "vein:workspaces-updated" && msg.workspaces && state) {
        state.workspaces = msg.workspaces;
        renderEssentials();
      }
    });

    browser.tabs.onCreated.addListener(renderTabs);
    browser.tabs.onRemoved.addListener(renderTabs);
    browser.tabs.onActivated.addListener(renderTabs);
    browser.tabs.onUpdated.addListener(() => renderTabs());
  }

  async function init() {
    bind();
    const res = await VeinAPI.getState();
    state = res.state;
    coreEl.textContent = res.online ? "ONLINE" : "LOCAL";
    if (state && state.settings) {
      VeinAPI.applyTheme(state.settings.appearance);
    }
    try {
      const wsState = await browser.runtime.sendMessage({ type: "vein:get-workspace-state" });
      if (wsState) {
        if (state && wsState.id) state.active_workspace_id = wsState.id;
        if (wsState.tabWorkspaces) tabWorkspaces = wsState.tabWorkspaces;
      }
    } catch {}
    renderWorkspaces();
    renderEssentials();
    renderTabs();
  }

  init();
})();
