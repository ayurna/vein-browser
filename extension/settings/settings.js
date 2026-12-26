(function () {
  let state = null;
  const saveStatus = document.getElementById("saveStatus");
  const statusBar = document.getElementById("statusBar");
  const statusBarText = document.getElementById("statusBarText");

  const PRESETS = [
    { id: "obsidian-glass", name: "Dark Halftone", swatch: "linear-gradient(135deg, #000000 50%, #5cb0ff 100%)" },
    { id: "paper-light", name: "Light Halftone", swatch: "linear-gradient(135deg, #f7f8fa 50%, #2f8be6 100%)" },
    { id: "smoke-acrylic", name: "Smoke Acrylic", swatch: "linear-gradient(135deg, #14171d 55%, #8ec8ff 100%)" },
    { id: "pure-void", name: "Pure Void", swatch: "linear-gradient(135deg, #000000 65%, #3b9eff 100%)" },
    { id: "graphite", name: "Graphite", swatch: "linear-gradient(135deg, #1c1f26 55%, #a8d8ff 100%)" }
  ];

  function flash(msg) {
    saveStatus.textContent = msg || "Saved";
    statusBarText.textContent = msg || "Changes saved and applied.";
    statusBar.hidden = false;
    clearTimeout(flash._t);
    flash._t = setTimeout(() => {
      saveStatus.textContent = "Synced";
      statusBar.hidden = true;
    }, 2000);
  }

  function applyLocalMode() {
    const light = Boolean(state && state.settings.appearance.theme_preset === "paper-light");
    document.body.classList.toggle("mode-light", light);
    document.getElementById("btnQuickLightDark").textContent = light ? "Switch to Dark" : "Switch to Light";
    document.querySelectorAll(".art-card").forEach((c) => {
      c.classList.toggle("active", c.dataset.preset === state.settings.appearance.theme_preset);
    });
  }

  function showSection(sec) {
    document.querySelectorAll(".category").forEach((b) => b.classList.toggle("active", b.dataset.sec === sec));
    document.querySelectorAll(".pref-pane").forEach((p) => p.classList.toggle("active", p.dataset.sec === sec));
    if (sec === "extensions") renderExtensions();
  }

  function bindNav() {
    document.querySelectorAll(".category").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!btn.dataset.sec) return;
        showSection(btn.dataset.sec);
        history.replaceState(null, "", `#${btn.dataset.sec}`);
      });
    });

    document.querySelectorAll("[data-open-url]").forEach((btn) => {
      btn.addEventListener("click", () => browser.tabs.create({ url: btn.dataset.openUrl }));
    });

    document.querySelectorAll("[data-open-ext]").forEach((btn) => {
      btn.addEventListener("click", () => browser.tabs.create({ url: browser.runtime.getURL(btn.dataset.openExt) }));
    });

    document.getElementById("btnQuickLightDark").addEventListener("click", async () => {
      state.settings.appearance.theme_preset = state.settings.appearance.theme_preset === "paper-light" ? "obsidian-glass" : "paper-light";
      applyLocalMode();
      renderPresets();
      await persist("Theme switched");
    });

    document.querySelectorAll(".art-card").forEach((card) => {
      card.addEventListener("click", async () => {
        state.settings.appearance.theme_preset = card.dataset.preset;
        applyLocalMode();
        renderPresets();
        await persist("Halftone theme applied");
      });
    });

    document.getElementById("prefSearch").addEventListener("input", (e) => {
      const q = e.target.value.trim().toLowerCase();
      document.querySelectorAll(".pref-pane").forEach((pane) => {
        if (!q) {
          pane.classList.toggle("active", pane.dataset.sec === (document.querySelector(".category.active")?.dataset.sec || "general"));
          pane.querySelectorAll(".setting-row, .setting-check, .kv-row").forEach((r) => { r.style.display = ""; });
          return;
        }
        let anyMatch = false;
        pane.querySelectorAll(".setting-row, .setting-check, .kv-row").forEach((r) => {
          const hit = r.textContent.toLowerCase().includes(q);
          r.style.display = hit ? "" : "none";
          if (hit) anyMatch = true;
        });
        pane.classList.toggle("active", anyMatch);
      });
    });
  }

  function renderPresets() {
    const grid = document.getElementById("presetGrid");
    grid.innerHTML = "";
    const cur = state.settings.appearance.theme_preset;
    PRESETS.forEach((p) => {
      const b = document.createElement("button");
      b.className = "preset-card" + (p.id === cur ? " active" : "");
      b.innerHTML = `<div class="preset-swatch" style="background:${p.swatch}"></div><div class="preset-name">${p.name}</div>`;
      b.addEventListener("click", async () => {
        state.settings.appearance.theme_preset = p.id;
        applyLocalMode();
        renderPresets();
        await persist("Theme applied");
      });
      grid.appendChild(b);
    });
  }

  function fillForm() {
    const s = state.settings;
    document.querySelectorAll('input[name="startupMode"]').forEach((r) => { r.checked = r.value === s.general.startup_mode; });
    document.getElementById("optEngine").value = s.general.engine;
    document.getElementById("optCustomEngine").value = s.general.custom_engine_path || "";
    document.getElementById("optSmoothScroll").checked = Boolean(s.general.smooth_scroll);
    document.getElementById("optHardwareAccel").checked = Boolean(s.general.hardware_accel);

    document.getElementById("optArtEnabled").checked = Boolean(s.appearance.ascii_background);
    document.getElementById("optDensity").value = s.appearance.ascii_density;
    document.getElementById("valDensity").textContent = s.appearance.ascii_density;
    document.getElementById("optSpeed").value = typeof s.appearance.halftone_speed === "number" ? s.appearance.halftone_speed : 50;
    document.getElementById("valSpeed").textContent = document.getElementById("optSpeed").value;
    document.getElementById("optPfpArt").checked = s.appearance.pfp_home_art !== false;
    document.getElementById("optShowClock").checked = Boolean(s.appearance.show_clock);
    document.getElementById("optGrain").checked = Boolean(s.appearance.grain_overlay);

    document.getElementById("optSearchEngine").value = s.general.search_engine;

    document.querySelectorAll('input[name="trackingMode"]').forEach((r) => { r.checked = r.value === s.privacy.tracking_protection; });
    document.getElementById("optHttpsOnly").checked = Boolean(s.privacy.https_only);
    document.getElementById("optDoh").checked = Boolean(s.privacy.dns_over_https);
    document.getElementById("optTelemetryOff").checked = Boolean(s.privacy.telemetry_disabled);
    document.getElementById("optDnt").checked = Boolean(s.privacy.send_dnt);
    document.getElementById("optWebgl").checked = Boolean(s.privacy.webgl_enabled);

    document.getElementById("optBackdrop").value = s.appearance.glass_backdrop;
    document.getElementById("optOpacity").value = s.appearance.glass_opacity;
    document.getElementById("valOpacity").textContent = s.appearance.glass_opacity;
    document.getElementById("optRadius").value = s.appearance.window_radius;
    document.getElementById("valRadius").textContent = s.appearance.window_radius;
    document.getElementById("optSidebarSide").value = s.appearance.sidebar_side;
    document.getElementById("optSidebarWidth").value = s.appearance.sidebar_width || 236;
    document.getElementById("valSidebarWidth").textContent = s.appearance.sidebar_width || 236;
    document.getElementById("optCompactMode").checked = Boolean(s.appearance.compact_mode);
    document.getElementById("optFloatingUrl").checked = Boolean(s.appearance.floating_urlbar);
    document.getElementById("optFrameBorder").checked = Boolean(s.appearance.frame_border);

    document.getElementById("optVerticalTabs").checked = Boolean(s.tabs.vertical_tabs);
    document.getElementById("optSplitView").checked = Boolean(s.tabs.split_view_enabled);
    document.getElementById("optHoverPreview").checked = Boolean(s.tabs.tab_hover_preview);
    document.getElementById("optQuietClose").checked = Boolean(s.tabs.show_tab_close_on_hover_only);

    applyLocalMode();
  }

  function readForm() {
    const s = state.settings;
    const startup = document.querySelector('input[name="startupMode"]:checked');
    if (startup) s.general.startup_mode = startup.value;
    s.general.engine = document.getElementById("optEngine").value;
    s.general.custom_engine_path = document.getElementById("optCustomEngine").value.trim();
    s.general.smooth_scroll = document.getElementById("optSmoothScroll").checked;
    s.general.hardware_accel = document.getElementById("optHardwareAccel").checked;
    s.general.search_engine = document.getElementById("optSearchEngine").value;

    s.appearance.ascii_background = document.getElementById("optArtEnabled").checked;
    s.appearance.ascii_density = Number(document.getElementById("optDensity").value);
    document.getElementById("valDensity").textContent = s.appearance.ascii_density;
    s.appearance.halftone_speed = Number(document.getElementById("optSpeed").value);
    document.getElementById("valSpeed").textContent = s.appearance.halftone_speed;
    s.appearance.pfp_home_art = document.getElementById("optPfpArt").checked;
    s.appearance.show_clock = document.getElementById("optShowClock").checked;
    s.appearance.grain_overlay = document.getElementById("optGrain").checked;

    const tracking = document.querySelector('input[name="trackingMode"]:checked');
    if (tracking) s.privacy.tracking_protection = tracking.value;
    s.privacy.https_only = document.getElementById("optHttpsOnly").checked;
    s.privacy.dns_over_https = document.getElementById("optDoh").checked;
    s.privacy.telemetry_disabled = document.getElementById("optTelemetryOff").checked;
    s.privacy.send_dnt = document.getElementById("optDnt").checked;
    s.privacy.webgl_enabled = document.getElementById("optWebgl").checked;

    s.appearance.glass_backdrop = document.getElementById("optBackdrop").value;
    s.appearance.glass_opacity = Number(document.getElementById("optOpacity").value);
    document.getElementById("valOpacity").textContent = s.appearance.glass_opacity;
    s.appearance.window_radius = Number(document.getElementById("optRadius").value);
    document.getElementById("valRadius").textContent = s.appearance.window_radius;
    s.appearance.sidebar_side = document.getElementById("optSidebarSide").value;
    s.appearance.sidebar_width = Number(document.getElementById("optSidebarWidth").value);
    document.getElementById("valSidebarWidth").textContent = s.appearance.sidebar_width;
    s.appearance.compact_mode = document.getElementById("optCompactMode").checked;
    s.appearance.floating_urlbar = document.getElementById("optFloatingUrl").checked;
    s.appearance.frame_border = document.getElementById("optFrameBorder").checked;

    s.tabs.vertical_tabs = document.getElementById("optVerticalTabs").checked;
    s.tabs.split_view_enabled = document.getElementById("optSplitView").checked;
    s.tabs.tab_hover_preview = document.getElementById("optHoverPreview").checked;
    s.tabs.show_tab_close_on_hover_only = document.getElementById("optQuietClose").checked;
  }

  async function persist(label) {
    readForm();
    try {
      await VeinAPI.saveSettings(state.settings);
      flash(label || "Changes saved and applied.");
    } catch {
      flash("Rust core offline — saved locally.");
    }
  }

  function renderWorkspaces() {
    const el = document.getElementById("wsList");
    el.innerHTML = "";
    state.workspaces.forEach((ws, idx) => {
      const card = document.createElement("div");
      card.className = "moz-card ws-card";
      card.innerHTML = `
        <div>
          <div class="setting-title">${ws.code} ${ws.name}</div>
          <div class="setting-desc">${(ws.essentials || []).length} pinned sites</div>
        </div>
        <button class="moz-button" data-del="${idx}">Remove</button>
      `;
      card.querySelector("[data-del]").addEventListener("click", async () => {
        if (state.workspaces.length <= 1) return;
        state.workspaces.splice(idx, 1);
        await VeinAPI.saveWorkspaces(state.workspaces);
        renderWorkspaces();
        flash("Workspace removed.");
      });
      el.appendChild(card);
    });
  }

  function renderMods() {
    const el = document.getElementById("modsList");
    el.innerHTML = "";
    state.mods.forEach((m) => {
      const row = document.createElement("div");
      row.className = "setting-row";
      row.innerHTML = `
        <div class="setting-copy">
          <div class="setting-title">${m.name}</div>
          <div class="setting-desc">${m.description}</div>
        </div>
        <input type="checkbox" class="moz-toggle" ${m.enabled ? "checked" : ""}>
      `;
      row.querySelector("input").addEventListener("change", async (e) => {
        m.enabled = e.target.checked;
        try {
          await VeinAPI.toggleMod(m.id, e.target.checked);
          flash(`${m.name} ${e.target.checked ? "enabled" : "disabled"}.`);
        } catch {
          flash("Rust core offline.");
        }
      });
      el.appendChild(row);
    });
  }

  async function renderExtensions() {
    const el = document.getElementById("extList");
    el.innerHTML = "";
    if (!browser.management) return;
    const items = (await browser.management.getAll()).filter((x) => x.type === "extension");
    items.forEach((ext) => {
      const row = document.createElement("div");
      row.className = "setting-row";
      const iconUrl = ext.icons && ext.icons.length ? ext.icons[ext.icons.length - 1].url : "../icons/icon-32.png";
      const isCore = ext.id === "vein@local.browser";
      row.innerHTML = `
        <div class="ext-row-left">
          <img class="ext-thumb" src="${iconUrl}" alt="">
          <div>
            <div class="setting-title">${ext.name}${isCore ? " (Permanent)" : ""}</div>
            <div class="setting-desc">${isCore ? "Permanent system extension — cannot be removed or disabled." : (ext.description || "Installed extension")}</div>
          </div>
        </div>
        <input type="checkbox" class="moz-toggle" ${isCore || ext.enabled ? "checked" : ""} ${isCore ? "disabled" : ""}>
      `;
      row.querySelector("input").addEventListener("change", async (e) => {
        if (isCore) {
          e.target.checked = true;
          return;
        }
        await browser.management.setEnabled(ext.id, e.target.checked);
        flash(`${ext.name} updated.`);
      });
      el.appendChild(row);
    });
  }

  function renderShortcuts() {
    const el = document.getElementById("shortcutsList");
    el.innerHTML = "";
    (state.settings.shortcuts || []).forEach((sc) => {
      const row = document.createElement("div");
      row.className = "setting-row";
      row.innerHTML = `
        <div>
          <div class="setting-title">${sc.label}</div>
          <div class="setting-desc">${sc.category}</div>
        </div>
        <span class="kbd-chip">${sc.keys}</span>
      `;
      el.appendChild(row);
    });
  }

  function bindInputs() {
    document.querySelectorAll("input, select").forEach((el) => {
      if (el.id === "prefSearch" || el.id === "fileImport") return;
      el.addEventListener("change", () => persist());
      if (el.type === "range") {
        el.addEventListener("input", () => readForm());
      }
    });

    document.getElementById("btnSetDefault").addEventListener("click", async () => {
      try {
        const res = await fetch(`${VeinAPI.API_BASE}/api/system/default-browser`, { method: "POST" });
        const data = await res.json();
        flash(data.message || data.error || "Done.");
        if (data && data.is_default) {
          applyDefaultUi({ is_default: true });
        }
      } catch {
        flash("Rust core offline.");
      }
    });

    document.getElementById("btnCopyDefaultCmd").addEventListener("click", async () => {
      const text = document.getElementById("platformCmd").textContent;
      try {
        await navigator.clipboard.writeText(text);
        flash("Command copied.");
      } catch {}
    });

    document.getElementById("btnAddWorkspace").addEventListener("click", async () => {
      const name = prompt("Workspace name:", "Study");
      if (!name) return;
      const code = String(state.workspaces.length + 1).padStart(2, "0");
      state.workspaces.push({
        id: `ws-${Date.now()}`,
        name: name.trim(),
        code,
        default_url: "newtab",
        essentials: []
      });
      await VeinAPI.saveWorkspaces(state.workspaces);
      renderWorkspaces();
      flash("Workspace created.");
    });

    document.getElementById("btnExport").addEventListener("click", async () => {
      const data = await VeinAPI.exportProfile();
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "vein-backup.json";
      a.click();
      URL.revokeObjectURL(url);
      flash("Exported vein-backup.json.");
    });

    document.getElementById("fileImport").addEventListener("change", async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const parsed = JSON.parse(await file.text());
        await VeinAPI.importProfile(parsed);
        const fresh = await VeinAPI.getState();
        state = fresh.state;
        fillForm();
        renderPresets();
        renderWorkspaces();
        renderMods();
        flash("Backup restored.");
      } catch {
        flash("Invalid JSON backup.");
      }
    });
  }

  function applyDefaultUi(plat) {
    const descEl = document.getElementById("platformDesc");
    const cmdEl = document.getElementById("platformCmd");
    const btn = document.getElementById("btnSetDefault");
    const row = document.getElementById("defaultBrowserRow");
    if (plat && plat.os) {
      if (plat.is_default) {
        if (descEl) descEl.textContent = `Vein is your default browser on ${plat.os.toUpperCase()} (${plat.arch}).`;
      } else if (descEl) {
        descEl.textContent = `Detected ${plat.os.toUpperCase()} (${plat.arch}) — opens Vein directly in OS Default Apps.`;
      }
      if (cmdEl && plat.command_hint) cmdEl.textContent = plat.command_hint;
    }
    if (plat && plat.is_default) {
      if (btn) btn.hidden = true;
      if (row) row.classList.add("is-default-done");
    } else if (btn) {
      btn.hidden = false;
      if (row) row.classList.remove("is-default-done");
    }
  }

  async function refreshPlatformDefault() {
    try {
      const plat = await (await fetch(`${VeinAPI.API_BASE}/api/system/platform`)).json();
      applyDefaultUi(plat);
    } catch {}
  }

  async function init() {
    bindNav();
    const res = await VeinAPI.getState();
    state = res.state;
    saveStatus.textContent = res.online ? "Synced" : "Local";
    if (!state) return;

    fillForm();
    renderPresets();
    renderWorkspaces();
    renderMods();
    renderShortcuts();
    bindInputs();
    await refreshPlatformDefault();
    window.addEventListener("focus", refreshPlatformDefault);
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) refreshPlatformDefault();
    });

    const hash = (location.hash || "").replace("#", "");
    const map = { appearance: "look", workspaces: "tabs", mods: "extensions" };
    const target = map[hash] || hash;
    if (target && document.querySelector(`.category[data-sec="${target}"]`)) {
      showSection(target);
    }
  }

  init();
})();
