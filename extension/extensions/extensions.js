(function () {
  let state = null;
  let filterText = "";

  const CURATED = [
    { name: "uBlock Origin", category: "Privacy", desc: "Lightweight wide-spectrum content blocker for Vein.", url: "https://addons.mozilla.org/en-US/firefox/addon/ublock-origin/" },
    { name: "Dark Reader", category: "Theme", desc: "Dynamic dark theme override for websites.", url: "https://addons.mozilla.org/en-US/firefox/addon/darkreader/" },
    { name: "Bitwarden", category: "Security", desc: "Open-source password manager with autofill.", url: "https://addons.mozilla.org/en-US/firefox/addon/bitwarden-password-manager/" },
    { name: "SponsorBlock", category: "Media", desc: "Skip sponsor segments on YouTube videos.", url: "https://addons.mozilla.org/en-US/firefox/addon/sponsorblock/" },
    { name: "Stylus", category: "CSS", desc: "Apply custom user styles to any domain.", url: "https://addons.mozilla.org/en-US/firefox/addon/styl-us/" },
    { name: "Violentmonkey", category: "Scripts", desc: "Userscript manager for Vein.", url: "https://addons.mozilla.org/en-US/firefox/addon/violentmonkey/" },
    { name: "Privacy Badger", category: "Privacy", desc: "Learns to block invisible cross-site trackers.", url: "https://addons.mozilla.org/en-US/firefox/addon/privacy-badger17/" },
    { name: "Multi-Account Containers", category: "Workspaces", desc: "Separate logins and cookies into isolated containers.", url: "https://addons.mozilla.org/en-US/firefox/addon/multi-account-containers/" }
  ];

  function matches(text) {
    return !filterText || (text || "").toLowerCase().includes(filterText);
  }

  function renderMods() {
    const grid = document.getElementById("modsGrid");
    grid.innerHTML = "";
    const mods = (state && state.mods) || [];
    for (const m of mods) {
      if (!matches(`${m.name} ${m.description} ${m.category}`)) continue;
      const card = document.createElement("div");
      card.className = "v-glass item-card";
      card.innerHTML = `
        <div class="card-head">
          <div>
            <div class="v-eyebrow">${m.category}</div>
            <div class="card-title">${m.name}</div>
          </div>
          <input type="checkbox" class="v-toggle" ${m.enabled ? "checked" : ""}>
        </div>
        <div class="card-desc">${m.description}</div>
        <div class="tag-row">
          ${(m.tags || []).map((t) => `<span class="tag">${t}</span>`).join("")}
        </div>
      `;
      card.querySelector("input").addEventListener("change", async (e) => {
        m.enabled = e.target.checked;
        try { await VeinAPI.toggleMod(m.id, e.target.checked); } catch {}
      });
      grid.appendChild(card);
    }
  }

  async function renderInstalled() {
    const el = document.getElementById("installedList");
    el.innerHTML = "";
    if (!browser.management) return;
    const all = await browser.management.getAll();
    const exts = all.filter((x) => x.type === "extension");
    for (const ext of exts) {
      if (!matches(`${ext.name} ${ext.description || ""}`)) continue;
      const row = document.createElement("div");
      row.className = "v-glass ext-item";
      const iconUrl = ext.icons && ext.icons.length ? ext.icons[ext.icons.length - 1].url : "";
      const isCore = ext.id === "vein@local.browser";
      row.innerHTML = `
        <div class="ext-left">
          <div class="ext-avatar">${iconUrl ? `<img src="${iconUrl}">` : "EXT"}</div>
          <div>
            <div class="card-title">${ext.name} <span class="tag">v${ext.version}</span></div>
            <div class="card-desc">${isCore ? "Permanent system extension — cannot be removed or disabled." : (ext.description || "Installed Vein extension")}</div>
          </div>
        </div>
        <div class="ext-actions">
          ${ext.optionsUrl ? `<button class="v-btn" data-opt="1">OPTIONS</button>` : ""}
          ${isCore ? `<span class="tag">PERMANENT</span>` : `<button class="v-btn" data-un="1">REMOVE</button>`}
          <input type="checkbox" class="v-toggle" ${isCore || ext.enabled ? "checked" : ""} ${isCore ? "disabled" : ""}>
        </div>
      `;
      const optBtn = row.querySelector("[data-opt]");
      if (optBtn) optBtn.addEventListener("click", () => browser.tabs.create({ url: ext.optionsUrl }));
      const unBtn = row.querySelector("[data-un]");
      if (unBtn) unBtn.addEventListener("click", async () => {
        if (isCore) return;
        await browser.management.uninstall(ext.id, { showConfirmDialog: true });
        renderInstalled();
      });
      row.querySelector("input").addEventListener("change", async (e) => {
        if (isCore) {
          e.target.checked = true;
          return;
        }
        await browser.management.setEnabled(ext.id, e.target.checked);
      });
      el.appendChild(row);
    }
  }

  function renderCurated() {
    const grid = document.getElementById("curatedGrid");
    grid.innerHTML = "";
    for (const c of CURATED) {
      if (!matches(`${c.name} ${c.desc} ${c.category}`)) continue;
      const card = document.createElement("div");
      card.className = "v-glass item-card";
      card.innerHTML = `
        <div class="card-head">
          <div>
            <div class="v-eyebrow">${c.category}</div>
            <div class="card-title">${c.name}</div>
          </div>
        </div>
        <div class="card-desc">${c.desc}</div>
        <button class="v-btn v-btn-solid">INSTALL ADD-ON</button>
      `;
      card.querySelector("button").addEventListener("click", () => {
        browser.tabs.create({ url: c.url });
      });
      grid.appendChild(card);
    }
  }

  function activateTab(tab) {
    document.querySelectorAll(".pill-tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
    document.querySelectorAll(".tab-pane").forEach((p) => p.classList.toggle("active", p.id === `pane-${tab}`));
    if (tab === "installed") renderInstalled();
  }

  function bind() {
    document.querySelectorAll(".pill-tab").forEach((btn) => {
      btn.addEventListener("click", () => activateTab(btn.dataset.tab));
    });
    document.getElementById("searchBox").addEventListener("input", (e) => {
      filterText = e.target.value.trim().toLowerCase();
      renderMods();
      renderInstalled();
      renderCurated();
    });
    document.getElementById("btnAmo").addEventListener("click", () => {
      browser.tabs.create({ url: "https://addons.mozilla.org/en-US/firefox/" });
    });
    document.getElementById("btnSettings").addEventListener("click", () => {
      browser.runtime.sendMessage({ type: "vein:open-page", path: "settings/index.html" });
    });
  }

  async function init() {
    bind();
    const res = await VeinAPI.getState();
    state = res.state;
    if (state && state.settings) {
      VeinAPI.applyTheme(state.settings.appearance);
    }
    renderMods();
    renderCurated();
    const hash = (location.hash || "").replace("#", "");
    if (hash === "installed" || hash === "curated") activateTab(hash);
  }

  init();
})();
