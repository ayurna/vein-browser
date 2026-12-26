(async function () {
  const statusEl = document.getElementById("hubStatus");
  const modsEl = document.getElementById("hubMods");

  document.querySelectorAll(".hub-item").forEach((btn) => {
    btn.addEventListener("click", () => {
      const act = btn.dataset.action;
      if (act === "sidebar") {
        browser.runtime.sendMessage({ type: "vein:toggle-sidebar" });
      } else {
        browser.runtime.sendMessage({ type: "vein:open-page", path: `${act}/index.html` });
      }
      window.close();
    });
  });

  const { online, state } = await VeinAPI.getState();
  statusEl.textContent = online ? "RUST CORE ONLINE" : "LOCAL CACHE";
  if (state && state.settings) {
    VeinAPI.applyTheme(state.settings.appearance);
  }

  const quickIds = ["zen-glass-chrome", "floating-urlbar", "zen-rounded-frame", "compact-autohide"];
  const mods = ((state && state.mods) || []).filter((m) => quickIds.includes(m.id));
  for (const m of mods) {
    const row = document.createElement("div");
    row.className = "mod-mini";
    row.innerHTML = `<span>${m.name}</span><input type="checkbox" class="v-toggle" ${m.enabled ? "checked" : ""}>`;
    row.querySelector("input").addEventListener("change", async (e) => {
      try { await VeinAPI.toggleMod(m.id, e.target.checked); } catch {}
    });
    modsEl.appendChild(row);
  }
})();
