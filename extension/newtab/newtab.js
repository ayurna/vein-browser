(function () {
  let state = null;
  let tabWorkspaces = {};
  let artEnabled = true;
  let dotDensity = 64;
  let animSpeed = 50;
  let pointerX = 0.5;
  let pointerY = 0.4;

  const els = {
    canvas: document.getElementById("halftoneCanvas"),
    pfpHeroCard: document.getElementById("pfpHeroCard"),
    statusLine: document.getElementById("statusLine"),
    footerMode: document.getElementById("footerMode"),
    cornerBtn: document.getElementById("btnCornerToggle"),
    themeBtn: document.getElementById("btnThemeToggle"),
    clock: document.getElementById("heroClock"),
    date: document.getElementById("heroDate"),
    searchForm: document.getElementById("searchForm"),
    searchInput: document.getElementById("searchInput"),
    wsBar: document.getElementById("wsBar"),
    wsCodeLabel: document.getElementById("wsCodeLabel"),
    wsHeading: document.getElementById("wsHeading"),
    essGrid: document.getElementById("essGrid"),
    tabsLabel: document.getElementById("tabsLabel"),
    tabCount: document.getElementById("tabCount"),
    tabList: document.getElementById("tabList")
  };

  function isLightMode() {
    return Boolean(state && state.settings && VeinAPI.isLightAppearance(state.settings.appearance));
  }

  function currentBoxStyle() {
    return (state && state.settings && state.settings.appearance && state.settings.appearance.box_style) || "soft";
  }

  function boxStyleLabel(style) {
    if (style === "sharp") return "BOX";
    if (style === "round") return "ROUND";
    return "CURVED";
  }

  function applyModeClasses() {
    const light = isLightMode();
    document.body.classList.toggle("mode-light", light);
    document.body.classList.toggle("mode-dark", !light);
    els.themeBtn.textContent = light ? "DARK" : "LIGHT";
    els.footerMode.textContent = light ? "LIGHT" : "DARK";
    if (els.cornerBtn) {
      els.cornerBtn.textContent = boxStyleLabel(currentBoxStyle());
    }
    const showPfp = !state || !state.settings || !state.settings.appearance || state.settings.appearance.pfp_home_art !== false;
    els.pfpHeroCard.style.display = showPfp ? "block" : "none";
  }

  function openExt(path) {
    browser.tabs.create({ url: browser.runtime.getURL(path) });
  }

  function updateClock() {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, "0");
    const mm = String(now.getMinutes()).padStart(2, "0");
    els.clock.textContent = `${hh}:${mm}`;
    els.date.textContent = now.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric"
    });
  }

  function smoothNoise(x, y, t) {
    const a = Math.sin(x * 0.85 + t * 0.55) * Math.cos(y * 0.72 - t * 0.41);
    const b = Math.sin((x * 0.48 - y * 0.62) + t * 0.37);
    const c = Math.cos((x * 1.15 + y * 0.92) - t * 0.63) * 0.55;
    const d = Math.sin(Math.hypot(x - 1.8, y + 0.9) * 0.78 - t * 0.48) * 0.65;
    return (a + b + c + d) / 3.2;
  }

  function roundedDot(ctx, x, y, size, radius) {
    const half = size * 0.5;
    const r = Math.min(radius, half);
    ctx.beginPath();
    ctx.moveTo(x - half + r, y - half);
    ctx.lineTo(x + half - r, y - half);
    ctx.quadraticCurveTo(x + half, y - half, x + half, y - half + r);
    ctx.lineTo(x + half, y + half - r);
    ctx.quadraticCurveTo(x + half, y + half, x + half - r, y + half);
    ctx.lineTo(x - half + r, y + half);
    ctx.quadraticCurveTo(x - half, y + half, x - half, y + half - r);
    ctx.lineTo(x - half, y - half + r);
    ctx.quadraticCurveTo(x - half, y - half, x - half + r, y - half);
    ctx.closePath();
    ctx.fill();
  }

  function startHalftoneArt() {
    const canvas = els.canvas;
    const ctx = canvas.getContext("2d");
    let w = 0;
    let h = 0;
    let t = 0;

    function resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    resize();
    window.addEventListener("resize", resize);
    window.addEventListener("mousemove", (e) => {
      pointerX = e.clientX / Math.max(1, window.innerWidth);
      pointerY = e.clientY / Math.max(1, window.innerHeight);
    });

    let lastDraw = 0;
    let rafId = null;

    function draw(now) {
      rafId = null;
      if (document.hidden) return;
      if (typeof now === "number" && now - lastDraw < 42) {
        rafId = requestAnimationFrame(draw);
        return;
      }
      lastDraw = typeof now === "number" ? now : 0;

      const light = isLightMode();
      const hasCustomBg = document.documentElement.classList.contains("has-custom-bg");
      if (hasCustomBg) {
        ctx.clearRect(0, 0, w, h);
        rafId = requestAnimationFrame(draw);
        return;
      }
      ctx.fillStyle = light ? "#f7f8fa" : "#000000";
      ctx.fillRect(0, 0, w, h);

      if (artEnabled) {
        const cell = Math.max(18, Math.round(28 - (dotDensity / 100) * 10));
        const cols = Math.ceil(w / cell) + 1;
        const rows = Math.ceil(h / cell) + 1;
        const pCol = pointerX * cols;
        const pRow = pointerY * rows;

        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const nx = c * 0.14;
            const ny = r * 0.14;
            const base = smoothNoise(nx, ny, t) * 0.5 + 0.5;
            const distP = Math.hypot(c - pCol, r - pRow);
            const hoverBoost = Math.max(0, 1 - distP / 12) * 0.25;
            const field = Math.min(1, Math.max(0, (base - 0.34) * 1.95 + hoverBoost));
            if (field <= 0.05) continue;

            const px = c * cell + cell * 0.5;
            const py = r * cell + cell * 0.5;
            const size = cell * (0.24 + field * 0.92);
            const roundness = size * (0.5 - field * 0.24);

            if (light) {
              if (field < 0.52) {
                const k = field / 0.52;
                const rCol = Math.round(40 + k * 70);
                const gCol = Math.round(138 + k * 56);
                const bCol = Math.round(234 + k * 21);
                ctx.fillStyle = `rgba(${rCol},${gCol},${bCol},${(0.55 + k * 0.38).toFixed(2)})`;
                roundedDot(ctx, px, py, size, roundness);
              } else {
                const k = (field - 0.52) / 0.48;
                const rCol = Math.round(110 + k * 140);
                const gCol = Math.round(194 + k * 58);
                ctx.fillStyle = `rgba(${rCol},${gCol},255,0.92)`;
                roundedDot(ctx, px, py, size * 1.06, roundness * 0.85);
                if (k > 0.45) {
                  ctx.fillStyle = `rgba(255,255,255,${((k - 0.45) * 1.3).toFixed(2)})`;
                  roundedDot(ctx, px, py, size * 0.65, size * 0.2);
                }
              }
            } else {
              if (field > 0.62) {
                ctx.fillStyle = `rgba(92,176,255,${((field - 0.5) * 0.55).toFixed(2)})`;
                roundedDot(ctx, px, py, size * 1.34, size * 0.45);
              }
              if (field < 0.58) {
                const k = field / 0.58;
                const rCol = Math.round(22 + k * 72);
                const gCol = Math.round(108 + k * 90);
                const bCol = Math.round(212 + k * 43);
                ctx.fillStyle = `rgb(${rCol},${gCol},${bCol})`;
                roundedDot(ctx, px, py, size, roundness);
              } else {
                const k = (field - 0.58) / 0.42;
                const rCol = Math.round(110 + k * 145);
                const gCol = Math.round(202 + k * 53);
                ctx.fillStyle = `rgb(${rCol},${gCol},255)`;
                roundedDot(ctx, px, py, size * 1.08, roundness * 0.8);
                if (k > 0.35) {
                  ctx.fillStyle = `rgba(255,255,255,${Math.min(1, (k - 0.35) * 1.5).toFixed(2)})`;
                  roundedDot(ctx, px, py, size * 0.86, size * 0.18);
                }
              }
            }
          }
        }
      }

      const speedFactor = Math.max(0.15, (animSpeed / 50) * 1.0);
      t += 0.022 * speedFactor;
      rafId = requestAnimationFrame(draw);
    }

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && rafId === null) {
        rafId = requestAnimationFrame(draw);
      }
    });

    rafId = requestAnimationFrame(draw);
  }

  function currentWorkspace() {
    if (!state || !state.workspaces) return null;
    return state.workspaces.find((w) => w.id === state.active_workspace_id) || state.workspaces[0];
  }

  function renderWorkspaces() {
    if (!state || !state.workspaces) return;
    els.wsBar.innerHTML = "";
    const activeId = state.active_workspace_id;

    for (const ws of state.workspaces) {
      const btn = document.createElement("button");
      btn.className = "ws-btn" + (ws.id === activeId ? " active" : "");
      if (ws.icon_url) {
        const ic = document.createElement("img");
        ic.className = "ws-btn-icon";
        ic.src = ws.icon_url;
        ic.alt = "";
        btn.appendChild(ic);
        btn.appendChild(document.createTextNode(ws.name));
      } else if (ws.emoji) {
        btn.textContent = `${ws.emoji} ${ws.name}`;
      } else {
        btn.textContent = `${ws.code} ${ws.name}`;
      }
      btn.addEventListener("click", async () => {
        state.active_workspace_id = ws.id;
        renderWorkspaces();
        try {
          const reply = await browser.runtime.sendMessage({ type: "vein:set-workspace", id: ws.id, focusTab: false });
          if (reply && reply.tabWorkspaces) tabWorkspaces = reply.tabWorkspaces;
        } catch {}
        renderTabs();
      });
      els.wsBar.appendChild(btn);
    }

    const activeWs = currentWorkspace();
    if (activeWs) {
      if (els.wsCodeLabel) els.wsCodeLabel.textContent = `${activeWs.code} / WORKSPACE`;
      if (els.wsHeading) els.wsHeading.textContent = activeWs.name;
      els.tabsLabel.textContent = `${activeWs.name.toUpperCase()} TABS`;
      els.essGrid.innerHTML = "";
      (activeWs.essentials || []).forEach((site, idx) => {
        const card = document.createElement("div");
        card.className = "ess-card";
        card.innerHTML = `
          <div class="ess-left">
            <span class="ess-code">${site.code || String(idx + 1).padStart(2, "0")}</span>
            <span class="ess-title">${site.title}</span>
          </div>
          <span class="ess-arrow">-&gt;</span>
          <button class="ess-del" title="Remove pin">x</button>
        `;
        card.addEventListener("click", () => {
          window.location.href = site.url;
        });
        card.querySelector(".ess-del").addEventListener("click", async (e) => {
          e.stopPropagation();
          activeWs.essentials.splice(idx, 1);
          try { await VeinAPI.saveWorkspaces(state.workspaces); } catch {}
          try { await browser.runtime.sendMessage({ type: "vein:workspaces-updated", workspaces: state.workspaces }); } catch {}
          renderWorkspaces();
        });
        els.essGrid.appendChild(card);
      });
    }
  }

  async function renderTabs() {
    if (typeof browser === "undefined" || !browser.tabs) return;
    try {
      const tabs = await browser.tabs.query({});
      const activeWsId = state ? state.active_workspace_id : "index";
      const list = tabs.filter((t) => {
        if (String(t.url || "").includes("newtab/index.html")) return false;
        return (tabWorkspaces[t.id] || "index") === activeWsId;
      });
      els.tabCount.textContent = String(list.length).padStart(2, "0");
      els.tabList.innerHTML = "";
      if (!list.length) {
        els.tabList.innerHTML = `<div class="dir-empty">No open tabs in ${activeWsId.toUpperCase()} yet.</div>`;
        return;
      }
      list.slice(0, 6).forEach((t, i) => {
        const b = document.createElement("button");
        b.className = "dir-row";
        b.innerHTML = `<span class="dir-idx">${String(i + 1).padStart(2, "0")}</span><span class="dir-name">${t.title || t.url}</span><span class="dir-act">JUMP</span>`;
        b.addEventListener("click", () => browser.tabs.update(t.id, { active: true }));
        els.tabList.appendChild(b);
      });
    } catch {}
  }

  function handleSlashCommand(q) {
    const low = q.toLowerCase();
    if (low === "/notes" || low === "/note") { openExt("notes/index.html"); return true; }
    if (low === "/prism" || low === "/dl" || low === "/downloads") { openExt("prism/index.html"); return true; }
    if (low === "/history" || low === "/hist" || low === "/restore") { openExt("history/index.html"); return true; }
    if (low === "/mods" || low === "/ext" || low === "/extensions") { openExt("extensions/index.html"); return true; }
    if (low === "/shield" || low === "/blocked") { openExt("blocked/index.html"); return true; }
    if (low === "/settings" || low === "/cfg") { openExt("settings/index.html"); return true; }
    if (low === "/split") { openExt("split/index.html"); return true; }
    if (low === "/01" || low === "/index") { browser.runtime.sendMessage({ type: "vein:set-workspace", id: "index", focusTab: true }); return true; }
    if (low === "/02" || low === "/reading" || low === "/read") { browser.runtime.sendMessage({ type: "vein:set-workspace", id: "read", focusTab: true }); return true; }
    if (low === "/03" || low === "/dev" || low === "/code") { browser.runtime.sendMessage({ type: "vein:set-workspace", id: "code", focusTab: true }); return true; }
    return false;
  }

  async function toggleLightDark() {
    if (!state || !state.settings) return;
    const next = isLightMode() ? "obsidian-glass" : "paper-light";
    state.settings.appearance.theme_preset = next;
    state.settings.appearance.theme_mode = next === "paper-light" ? "light" : "dark";
    VeinAPI.applyTheme(state.settings.appearance);
    applyModeClasses();
    try { await VeinAPI.saveSettings(state.settings); } catch {}
  }

  async function cycleBoxStyle() {
    if (!state || !state.settings) return;
    const order = ["soft", "round", "sharp"];
    const cur = currentBoxStyle();
    const next = order[(order.indexOf(cur) + 1) % order.length];
    state.settings.appearance.box_style = next;
    state.settings.appearance.window_radius = next === "sharp" ? 0 : (next === "round" ? 22 : 14);
    VeinAPI.applyTheme(state.settings.appearance);
    applyModeClasses();
    try { await VeinAPI.saveSettings(state.settings); } catch {}
  }

  function bind() {
    els.themeBtn.addEventListener("click", toggleLightDark);
    if (els.cornerBtn) els.cornerBtn.addEventListener("click", cycleBoxStyle);

    els.searchForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = els.searchInput.value.trim();
      if (!q) return;
      if (handleSlashCommand(q)) {
        els.searchInput.value = "";
        return;
      }
      const engine = state && state.settings && state.settings.general && state.settings.general.search_engine;
      window.location.href = VeinAPI.searchUrl(q, engine);
    });

    document.getElementById("navHome").addEventListener("click", () => els.searchInput.focus());
    document.getElementById("navNotes").addEventListener("click", () => openExt("notes/index.html"));
    document.getElementById("navPrism").addEventListener("click", () => openExt("prism/index.html"));
    document.getElementById("navSplit").addEventListener("click", () => openExt("split/index.html"));
    const navSidebar = document.getElementById("navSidebar");
    if (navSidebar) {
      navSidebar.addEventListener("click", () => {
        browser.runtime.sendMessage({ type: "vein:toggle-sidebar" }).catch(() => {});
      });
    }
    document.getElementById("navBlocked").addEventListener("click", () => openExt("blocked/index.html"));
    document.getElementById("navMods").addEventListener("click", () => openExt("extensions/index.html"));
    const navExt = document.getElementById("navExtensions");
    if (navExt) navExt.addEventListener("click", () => openExt("extensions/index.html#installed"));
    document.getElementById("navSettings").addEventListener("click", () => openExt("settings/index.html"));
    const btnAllMods = document.getElementById("btnAllMods");
    if (btnAllMods) btnAllMods.addEventListener("click", () => openExt("extensions/index.html"));

    const pinForm = document.getElementById("pinForm");
    const pinTitle = document.getElementById("pinTitle");
    const pinUrl = document.getElementById("pinUrl");
    const btnPinCancel = document.getElementById("btnPinCancel");
    const btnAddSite = document.getElementById("btnAddSite");

    function closePinForm() {
      if (!pinForm) return;
      pinForm.hidden = true;
      pinTitle.value = "";
      pinUrl.value = "";
    }

    btnAddSite.addEventListener("click", () => {
      if (!pinForm) return;
      const opening = pinForm.hidden;
      pinForm.hidden = !opening;
      if (opening) {
        pinTitle.focus();
      }
    });

    if (btnPinCancel) {
      btnPinCancel.addEventListener("click", closePinForm);
    }

    if (pinForm) {
      pinForm.addEventListener("keydown", (e) => {
        if (e.key === "Escape") closePinForm();
      });
      pinForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!state) {
          const fresh = await VeinAPI.getState();
          state = fresh.state;
        }
        const ws = currentWorkspace();
        if (!ws) return;
        const rawTitle = pinTitle.value.trim();
        const rawUrl = pinUrl.value.trim();
        if (!rawTitle || !rawUrl) return;
        const normalized = /^(https?|moz-extension):\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
        const code = rawTitle.replace(/[^a-zA-Z0-9]/g, "").slice(0, 2).toUpperCase() || "WS";
        ws.essentials = ws.essentials || [];
        ws.essentials.push({ title: rawTitle, url: normalized, code });
        closePinForm();
        renderWorkspaces();
        try { await VeinAPI.saveWorkspaces(state.workspaces); } catch {}
        try { await browser.runtime.sendMessage({ type: "vein:workspaces-updated", workspaces: state.workspaces }); } catch {}
      });
    }

    document.querySelectorAll("[data-page]").forEach((btn) => {
      btn.addEventListener("click", () => openExt(btn.dataset.page));
    });

    window.addEventListener("vein:theme-applied", (ev) => {
      if (ev && ev.detail) {
        state = ev.detail;
        applyModeClasses();
      }
    });

    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "vein:workspace-changed") {
        if (state && msg.id) state.active_workspace_id = msg.id;
        if (msg.tabWorkspaces) tabWorkspaces = msg.tabWorkspaces;
        renderWorkspaces();
        renderTabs();
      } else if (msg && msg.type === "vein:workspaces-updated" && msg.workspaces && state) {
        state.workspaces = msg.workspaces;
        renderWorkspaces();
      }
    });

    browser.tabs.onCreated.addListener(renderTabs);
    browser.tabs.onRemoved.addListener(renderTabs);
    browser.tabs.onUpdated.addListener(() => renderTabs());
  }

  async function init() {
    updateClock();
    setInterval(updateClock, 15000);
    bind();

    const res = await VeinAPI.getState();
    state = res.state;
    els.statusLine.textContent = `MADE FOR DEVELOPERS · ${res.online ? "CORE ONLINE" : "LOCAL MODE"}`;

    if (state && state.settings && state.settings.appearance) {
      const ap = state.settings.appearance;
      VeinAPI.applyTheme(ap);
      artEnabled = ap.ascii_background !== false;
      dotDensity = typeof ap.ascii_density === "number" ? ap.ascii_density : 64;
      animSpeed = typeof ap.halftone_speed === "number" ? ap.halftone_speed : 50;
      els.clock.style.display = ap.show_clock === false ? "none" : "block";
    }

    applyModeClasses();

    try {
      const wsState = await browser.runtime.sendMessage({ type: "vein:get-workspace-state" });
      if (wsState) {
        if (state && wsState.id) state.active_workspace_id = wsState.id;
        if (wsState.tabWorkspaces) tabWorkspaces = wsState.tabWorkspaces;
      }
    } catch {}

    startHalftoneArt();
    initDefaultBanner();
    initFirstRunPicker();
    renderWorkspaces();
    renderTabs();
  }

  async function initFirstRunPicker() {
    const modal = document.getElementById("firstRunModal");
    const finishBtn = document.getElementById("btnFinishOnboard");
    if (!modal || !finishBtn) return;

    try {
      const saved = await browser.storage.local.get("veinSearchPicked");
      if (saved && saved.veinSearchPicked) return;
    } catch {}

    let selectedEngine = (state && state.settings && state.settings.general && state.settings.general.search_engine) || "duckduckgo";
    let selectedTheme = (state && state.settings && state.settings.appearance && state.settings.appearance.theme_preset) || "obsidian-glass";
    let selectedBox = (state && state.settings && state.settings.appearance && state.settings.appearance.box_style) || "soft";

    const engineBtns = Array.from(document.querySelectorAll(".eng-opt[data-engine]"));
    const themeBtns = Array.from(document.querySelectorAll(".theme-opt[data-theme]"));
    const cornerBtns = Array.from(document.querySelectorAll(".corner-opt[data-box]"));

    function paintSelection() {
      engineBtns.forEach((b) => b.classList.toggle("active", b.dataset.engine === selectedEngine));
      themeBtns.forEach((b) => b.classList.toggle("active", b.dataset.theme === selectedTheme));
      cornerBtns.forEach((b) => b.classList.toggle("active", b.dataset.box === selectedBox));
    }

    engineBtns.forEach((b) => {
      b.addEventListener("click", () => {
        selectedEngine = b.dataset.engine;
        paintSelection();
      });
    });

    themeBtns.forEach((b) => {
      b.addEventListener("click", () => {
        selectedTheme = b.dataset.theme;
        if (state && state.settings && state.settings.appearance) {
          state.settings.appearance.theme_preset = selectedTheme;
          VeinAPI.applyTheme(state.settings.appearance);
          applyModeClasses();
        }
        paintSelection();
      });
    });

    cornerBtns.forEach((b) => {
      b.addEventListener("click", () => {
        selectedBox = b.dataset.box;
        if (state && state.settings && state.settings.appearance) {
          state.settings.appearance.box_style = selectedBox;
          state.settings.appearance.window_radius = selectedBox === "sharp" ? 0 : (selectedBox === "round" ? 22 : 14);
          VeinAPI.applyTheme(state.settings.appearance);
          applyModeClasses();
        }
        paintSelection();
      });
    });

    paintSelection();
    modal.hidden = false;

    finishBtn.addEventListener("click", async () => {
      if (state && state.settings) {
        state.settings.general.search_engine = selectedEngine;
        state.settings.appearance.theme_preset = selectedTheme;
        state.settings.appearance.theme_mode = selectedTheme === "paper-light" ? "light" : "dark";
        state.settings.appearance.box_style = selectedBox;
        state.settings.appearance.window_radius = selectedBox === "sharp" ? 0 : (selectedBox === "round" ? 22 : 14);
        VeinAPI.applyTheme(state.settings.appearance);
        applyModeClasses();
        try { await VeinAPI.saveSettings(state.settings); } catch {}
      }
      try { await browser.storage.local.set({ veinSearchPicked: true }); } catch {}
      modal.hidden = true;
    });
  }

  async function initDefaultBanner() {
    const banner = document.getElementById("defaultBanner");
    const textEl = document.getElementById("defaultBannerText");
    const btnSet = document.getElementById("btnBannerDefault");
    const btnDismiss = document.getElementById("btnBannerDismiss");
    if (!banner || !textEl || !btnSet || !btnDismiss) return;

    let dismissed = false;
    try {
      const saved = await browser.storage.local.get("veinDefaultBannerDismissed");
      dismissed = Boolean(saved && saved.veinDefaultBannerDismissed);
    } catch {}

    async function checkStatus() {
      try {
        const res = await fetch(`${VeinAPI.API_BASE}/api/system/platform`);
        if (!res.ok) return;
        const plat = await res.json();
        if (plat.is_default || dismissed) {
          banner.hidden = true;
          btnSet.hidden = true;
          return;
        }
        let osLabel = "your system";
        if (plat.os === "windows") osLabel = "Windows";
        else if (plat.os === "macos") osLabel = "macOS";
        else if (plat.os === "linux") osLabel = "Linux";
        else osLabel = `${plat.os.toUpperCase()} / Unix`;
        textEl.textContent = `Make Vein your default browser on ${osLabel}`;
        btnSet.hidden = false;
        banner.hidden = false;
      } catch {}
    }

    await checkStatus();
    window.addEventListener("focus", checkStatus);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) checkStatus();
    });

    btnSet.addEventListener("click", async () => {
      try {
        const res = await fetch(`${VeinAPI.API_BASE}/api/system/default-browser`, { method: "POST" });
        const data = await res.json();
        if (data && data.is_default) {
          banner.hidden = true;
          btnSet.hidden = true;
          return;
        }
        textEl.textContent = data.message || data.error || "Check OS default browser settings.";
      } catch {
        textEl.textContent = "Rust core offline.";
      }
    });

    btnDismiss.addEventListener("click", async () => {
      dismissed = true;
      banner.hidden = true;
      try { await browser.storage.local.set({ veinDefaultBannerDismissed: true }); } catch {}
    });
  }

  init();
})();
