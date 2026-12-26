(function () {
  const closedList = document.getElementById("closedList");
  const historyList = document.getElementById("historyList");
  const searchInput = document.getElementById("histSearch");
  let query = "";

  function fmtTime(ms) {
    if (!ms) return "";
    const d = new Date(ms);
    return d.toLocaleString(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  }

  async function renderClosed() {
    closedList.innerHTML = "";
    if (!browser.sessions) {
      closedList.innerHTML = '<div class="v-glass hist-empty">Session restore API unavailable.</div>';
      return;
    }
    const items = await browser.sessions.getRecentlyClosed({ maxResults: 25 });
    const tabs = items.filter((i) => i.tab).map((i) => i.tab);
    const filtered = tabs.filter((t) => !query || `${t.title || ""} ${t.url || ""}`.toLowerCase().includes(query));
    if (!filtered.length) {
      closedList.innerHTML = '<div class="v-glass hist-empty">No recently closed tabs to restore.</div>';
      return;
    }
    filtered.forEach((t) => {
      const row = document.createElement("div");
      row.className = "v-glass hist-row";
      row.innerHTML = `
        <div class="hist-left">
          <div class="hist-title">${t.title || t.url}</div>
          <div class="hist-url">${t.url || ""}</div>
        </div>
        <div class="hist-right">
          <button class="v-btn v-btn-solid">RESTORE</button>
        </div>
      `;
      row.querySelector("button").addEventListener("click", async () => {
        if (t.sessionId) {
          await browser.sessions.restore(t.sessionId);
          renderClosed();
        } else if (t.url) {
          await browser.tabs.create({ url: t.url });
        }
      });
      closedList.appendChild(row);
    });
  }

  async function renderHistory() {
    historyList.innerHTML = "";
    if (!browser.history) {
      historyList.innerHTML = '<div class="v-glass hist-empty">History API unavailable.</div>';
      return;
    }
    const items = await browser.history.search({ text: query, maxResults: 80, startTime: 0 });
    if (!items.length) {
      historyList.innerHTML = '<div class="v-glass hist-empty">No browsing history entries match.</div>';
      return;
    }
    items.forEach((item) => {
      const row = document.createElement("div");
      row.className = "v-glass hist-row";
      row.innerHTML = `
        <div class="hist-left">
          <div class="hist-title">${item.title || item.url}</div>
          <div class="hist-url">${item.url || ""}</div>
        </div>
        <div class="hist-right">
          <span class="v-eyebrow">${fmtTime(item.lastVisitTime)}</span>
          <button class="v-btn" data-open="1">OPEN</button>
          <button class="v-btn" data-del="1">DEL</button>
        </div>
      `;
      row.querySelector("[data-open]").addEventListener("click", () => browser.tabs.create({ url: item.url }));
      row.querySelector("[data-del]").addEventListener("click", async () => {
        await browser.history.deleteUrl({ url: item.url });
        renderHistory();
      });
      historyList.appendChild(row);
    });
  }

  function showTab(name) {
    document.querySelectorAll(".htab").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    document.querySelectorAll(".hpane").forEach((p) => p.classList.toggle("active", p.id === `pane-${name}`));
    if (name === "history") renderHistory();
    else renderClosed();
  }

  async function init() {
    const res = await VeinAPI.getState();
    if (res.state && res.state.settings) {
      VeinAPI.applyTheme(res.state.settings.appearance);
      document.body.classList.toggle("mode-light", res.state.settings.appearance.theme_preset === "paper-light");
    }

    document.querySelectorAll(".htab").forEach((btn) => {
      btn.addEventListener("click", () => showTab(btn.dataset.tab));
    });

    searchInput.addEventListener("input", (e) => {
      query = e.target.value.trim().toLowerCase();
      renderClosed();
      renderHistory();
    });

    document.getElementById("btnRestoreAll").addEventListener("click", async () => {
      if (!browser.sessions) return;
      const items = await browser.sessions.getRecentlyClosed({ maxResults: 10 });
      for (const it of items) {
        if (it.tab && it.tab.sessionId) {
          try { await browser.sessions.restore(it.tab.sessionId); } catch {}
        }
      }
      renderClosed();
    });

    document.getElementById("btnClearHist").addEventListener("click", async () => {
      if (!browser.history) return;
      if (confirm("Clear all Vein browsing history?")) {
        await browser.history.deleteAll();
        renderHistory();
      }
    });

    const hash = (location.hash || "").replace("#", "");
    if (hash === "history") showTab("history");
    else showTab("recent");
  }

  init();
})();
