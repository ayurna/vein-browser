(function () {
  let state = null;
  const saveBadge = document.getElementById("saveBadge");

  function flash(msg) {
    saveBadge.textContent = msg;
    setTimeout(() => { saveBadge.textContent = "SYNCED"; }, 1600);
  }

  function updateStats(disabledCount) {
    if (!state) return;
    const p = state.settings.privacy;
    document.getElementById("statTracking").textContent = p.tracking_protection.toUpperCase();
    document.getElementById("statHttps").textContent = p.https_only ? "ON" : "OFF";
    document.getElementById("statDoh").textContent = p.dns_over_https ? "ON" : "OFF";
    document.getElementById("statBlocked").textContent = String(disabledCount).padStart(2, "0");
  }

  function fillPrivacy() {
    const p = state.settings.privacy;
    document.getElementById("optTracking").value = p.tracking_protection;
    document.getElementById("optHttpsOnly").checked = Boolean(p.https_only);
    document.getElementById("optDoh").checked = Boolean(p.dns_over_https);
    document.getElementById("optTelemetry").checked = Boolean(p.telemetry_disabled);
  }

  async function savePrivacy() {
    const p = state.settings.privacy;
    p.tracking_protection = document.getElementById("optTracking").value;
    p.https_only = document.getElementById("optHttpsOnly").checked;
    p.dns_over_https = document.getElementById("optDoh").checked;
    p.telemetry_disabled = document.getElementById("optTelemetry").checked;
    try {
      await VeinAPI.saveSettings(state.settings);
      flash("APPLIED");
    } catch {
      flash("OFFLINE");
    }
    renderExtensions();
  }

  async function renderExtensions() {
    const el = document.getElementById("extList");
    el.innerHTML = "";
    if (!browser.management) {
      updateStats(0);
      return;
    }
    const all = await browser.management.getAll();
    const exts = all.filter((x) => x.type === "extension");
    const disabledCount = exts.filter((x) => !x.enabled).length;
    updateStats(disabledCount);

    for (const ext of exts) {
      const row = document.createElement("div");
      row.className = "v-glass blk-ext";
      const isCore = ext.id === "vein@local.browser";
      row.innerHTML = `
        <div>
          <div class="blk-title">${ext.name}</div>
          <div class="blk-desc">${isCore ? "Permanent system extension — cannot be removed or disabled." : (ext.description || "Installed extension")}</div>
        </div>
        <div class="blk-ext-right">
          <span class="blk-state">${isCore ? "PERMANENT" : (ext.enabled ? "ALLOWED" : "BLOCKED")}</span>
          <input type="checkbox" class="v-toggle" ${isCore || ext.enabled ? "checked" : ""} ${isCore ? "disabled" : ""}>
        </div>
      `;
      row.querySelector("input").addEventListener("change", async (e) => {
        if (isCore) {
          e.target.checked = true;
          return;
        }
        await browser.management.setEnabled(ext.id, e.target.checked);
        flash(e.target.checked ? "ALLOWED" : "BLOCKED");
        renderExtensions();
      });
      el.appendChild(row);
    }
  }

  let allowlist = [];
  let customRules = [];

  function normDomain(raw) {
    return String(raw || "")
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/^www\./, "")
      .split("/")[0]
      .replace(/^\|\|/, "")
      .replace(/\^.*$/, "");
  }

  function renderAllowlist() {
    const el = document.getElementById("allowList");
    if (!el) return;
    el.innerHTML = "";
    allowlist.forEach((d, idx) => {
      const chip = document.createElement("span");
      chip.className = "blk-chip";
      chip.innerHTML = `<span>${d}</span><button type="button" title="Remove">x</button>`;
      chip.querySelector("button").addEventListener("click", async () => {
        allowlist.splice(idx, 1);
        await persistAdblock();
        renderAllowlist();
      });
      el.appendChild(chip);
    });
  }

  async function persistAdblock() {
    const enabled = document.getElementById("optAdblock").checked;
    try {
      await browser.storage.local.set({
        veinAdblockEnabled: enabled,
        veinAdblockAllowlist: allowlist,
        veinAdblockCustomRules: customRules
      });
      const stats = await browser.runtime.sendMessage({ type: "vein:adblock-sync" });
      if (stats) {
        document.getElementById("statAds").textContent = String(stats.totalBlocked || 0);
        document.getElementById("statRules").textContent = String(stats.ruleCount || 224);
      }
      flash("UPDATED");
    } catch {
      flash("SAVED");
    }
  }

  async function loadAdblock() {
    try {
      const stored = await browser.storage.local.get([
        "veinAdblockEnabled",
        "veinAdblockAllowlist",
        "veinAdblockCustomRules",
        "veinAdblockTotalBlocked"
      ]);
      document.getElementById("optAdblock").checked = stored.veinAdblockEnabled !== false;
      allowlist = Array.isArray(stored.veinAdblockAllowlist) ? stored.veinAdblockAllowlist : [];
      customRules = Array.isArray(stored.veinAdblockCustomRules) ? stored.veinAdblockCustomRules : [];
      document.getElementById("customRulesBox").value = customRules.join("\n");
      renderAllowlist();

      const stats = await browser.runtime.sendMessage({ type: "vein:adblock-stats" });
      if (stats) {
        document.getElementById("statAds").textContent = String(stats.totalBlocked || 0);
        document.getElementById("statRules").textContent = String(stats.ruleCount || 224);
      } else {
        document.getElementById("statAds").textContent = String(stored.veinAdblockTotalBlocked || 0);
      }
    } catch {}
  }

  async function init() {
    document.getElementById("btnNativeReport").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("settings/index.html#privacy") });
    });
    document.getElementById("btnSettings").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("settings/index.html") });
    });

    document.getElementById("optAdblock").addEventListener("change", persistAdblock);
    document.getElementById("allowForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const input = document.getElementById("allowInput");
      const d = normDomain(input.value);
      if (!d || allowlist.includes(d)) return;
      allowlist.push(d);
      input.value = "";
      renderAllowlist();
      await persistAdblock();
    });
    document.getElementById("btnSaveCustom").addEventListener("click", async () => {
      const raw = document.getElementById("customRulesBox").value || "";
      customRules = Array.from(new Set(raw.split(/\r?\n/).map(normDomain).filter(Boolean)));
      document.getElementById("customRulesBox").value = customRules.join("\n");
      await persistAdblock();
    });
    document.getElementById("btnResetAds").addEventListener("click", async () => {
      try { await browser.runtime.sendMessage({ type: "vein:adblock-reset" }); } catch {}
      document.getElementById("statAds").textContent = "0";
      flash("RESET");
    });

    const res = await VeinAPI.getState();
    state = res.state;
    if (state) {
      VeinAPI.applyTheme(state.settings.appearance);
      fillPrivacy();
    }

    ["optTracking", "optHttpsOnly", "optDoh", "optTelemetry"].forEach((id) => {
      document.getElementById(id).addEventListener("change", savePrivacy);
    });

    await loadAdblock();
    renderExtensions();
  }

  init();
})();
