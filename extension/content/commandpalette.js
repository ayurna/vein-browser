(function () {
  if (window.__veinCmdLoaded) return;
  window.__veinCmdLoaded = true;

  let overlay = null;
  let input = null;
  let listEl = null;

  function ensureStyles() {
    if (document.getElementById("vein-cmd-style")) return;
    const style = document.createElement("style");
    style.id = "vein-cmd-style";
    style.textContent = `
      #vein-cmd-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483647;
        background: rgba(0, 0, 0, 0.56);
        backdrop-filter: blur(8px);
        display: flex;
        align-items: flex-start;
        justify-content: center;
        padding-top: 15vh;
        font-family: "JetBrains Mono", Consolas, monospace;
      }
      #vein-cmd-box {
        width: min(600px, 92vw);
        background: rgba(10, 10, 10, 0.92);
        border: 1px solid rgba(242, 242, 242, 0.36);
        border-radius: 3px;
        color: #f2f2f2;
        box-shadow: 0 28px 80px rgba(0, 0, 0, 0.72);
        overflow: hidden;
      }
      #vein-cmd-input {
        width: 100%;
        box-sizing: border-box;
        border: none;
        outline: none;
        background: transparent;
        color: #f2f2f2;
        font-family: inherit;
        font-size: 13.5px;
        padding: 15px 18px;
        border-bottom: 1px solid rgba(242, 242, 242, 0.14);
      }
      #vein-cmd-list {
        max-height: 340px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
      }
      .vein-cmd-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 10px 18px;
        border: none;
        border-bottom: 1px dotted rgba(242, 242, 242, 0.12);
        background: transparent;
        color: #e6e6e6;
        font-family: inherit;
        font-size: 12px;
        cursor: pointer;
        text-align: left;
        width: 100%;
      }
      .vein-cmd-row:hover {
        background: rgba(242, 242, 242, 0.10);
      }
      .vein-cmd-tag {
        font-size: 10px;
        letter-spacing: 0.1em;
        opacity: 0.52;
      }
    `;
    document.head.appendChild(style);
  }

  function closePalette() {
    if (overlay) {
      overlay.remove();
      overlay = null;
    }
  }

  async function renderRows(query) {
    const q = (query || "").trim();
    listEl.innerHTML = "";
    const actions = [];
    if (q) {
      actions.push({
        label: `GO: ${q}`,
        tag: "NAVIGATE",
        fn: () => {
          const url = /^https?:\/\//i.test(q)
            ? q
            : /^[\w-]+(\.[\w-]+)+/.test(q) && !q.includes(" ")
              ? `https://${q}`
              : `https://duckduckgo.com/?q=${encodeURIComponent(q)}`;
          window.location.href = url;
          closePalette();
        }
      });
    }
    actions.push(
      { label: "Toggle Vein Sidebar", tag: "LAYOUT", fn: () => { browser.runtime.sendMessage({ type: "vein:toggle-sidebar" }); closePalette(); } },
      { label: "Open Split View", tag: "LAYOUT", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "split/index.html" }); closePalette(); } },
      { label: "Open Developer Notes", tag: "NOTE", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "notes/index.html" }); closePalette(); } },
      { label: "Open Prism Download Accelerator", tag: "PRISM", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "prism/index.html" }); closePalette(); } },
      { label: "Open History and Session Restore", tag: "HIST", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "history/index.html" }); closePalette(); } },
      { label: "Open Shield and Blocker", tag: "SHIELD", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "blocked/index.html" }); closePalette(); } },
      { label: "Open Extensions and Mods", tag: "MODS", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "extensions/index.html" }); closePalette(); } },
      { label: "Open Vein Settings", tag: "CONFIG", fn: () => { browser.runtime.sendMessage({ type: "vein:open-page", path: "settings/index.html" }); closePalette(); } }
    );
    actions.forEach((item) => {
      const b = document.createElement("button");
      b.className = "vein-cmd-row";
      b.innerHTML = `<span>${item.label}</span><span class="vein-cmd-tag">${item.tag}</span>`;
      b.addEventListener("click", item.fn);
      listEl.appendChild(b);
    });

    try {
      const resp = await browser.runtime.sendMessage({ type: "vein:list-tabs" });
      const tabs = (resp && resp.tabs) || [];
      const needle = q.toLowerCase();
      tabs
        .filter((t) => !needle || `${t.title || ""} ${t.url || ""}`.toLowerCase().includes(needle))
        .slice(0, 6)
        .forEach((t) => {
          const b = document.createElement("button");
          b.className = "vein-cmd-row";
          b.innerHTML = `<span>${t.title || t.url}</span><span class="vein-cmd-tag">TAB</span>`;
          b.addEventListener("click", () => {
            browser.runtime.sendMessage({ type: "vein:focus-tab", tabId: t.id });
            closePalette();
          });
          listEl.appendChild(b);
        });
    } catch {}
  }

  function openPalette() {
    if (overlay) {
      closePalette();
      return;
    }
    ensureStyles();
    overlay = document.createElement("div");
    overlay.id = "vein-cmd-overlay";
    overlay.innerHTML = `
      <div id="vein-cmd-box">
        <input id="vein-cmd-input" type="text" placeholder="Type URL, search query, or command...">
        <div id="vein-cmd-list"></div>
      </div>
    `;
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closePalette();
    });
    document.body.appendChild(overlay);
    input = document.getElementById("vein-cmd-input");
    listEl = document.getElementById("vein-cmd-list");
    input.focus();
    renderRows("");
    input.addEventListener("input", () => renderRows(input.value));
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closePalette();
      if (e.key === "Enter") {
        const first = listEl.querySelector(".vein-cmd-row");
        if (first) first.click();
      }
    });
  }

  browser.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === "vein:toggle-palette") {
      openPalette();
    }
  });
})();
