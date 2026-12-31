(function () {
  const EMOJIS = ["🚀", "⚡", "💻", "📚", "🎨", "🎮", "🎵", "🧠", "🌐", "🔥"];
  let state = null;
  let isNew = false;
  let iconDataUrl = null;
  let iconName = "icon.png";
  let clearFlag = false;

  const spPreview = document.getElementById("spPreview");
  const spName = document.getElementById("spName");
  const spEmoji = document.getElementById("spEmoji");
  const spModeEdit = document.getElementById("spModeEdit");
  const spModeNew = document.getElementById("spModeNew");
  const spEmojiPicks = document.getElementById("spEmojiPicks");
  const spIconFile = document.getElementById("spIconFile");
  const spStatus = document.getElementById("spStatus");

  function currentWorkspace() {
    if (!state || !Array.isArray(state.workspaces) || !state.workspaces.length) return null;
    return state.workspaces.find((w) => w.id === state.active_workspace_id) || state.workspaces[0];
  }

  function renderPreview() {
    spPreview.replaceChildren();
    const ws = currentWorkspace();
    const imgSrc = iconDataUrl || (!isNew && !clearFlag && ws && ws.icon_url ? ws.icon_url : "");
    if (imgSrc) {
      const img = document.createElement("img");
      img.src = imgSrc;
      img.alt = "";
      spPreview.appendChild(img);
    } else if (spEmoji.value.trim()) {
      spPreview.textContent = spEmoji.value.trim();
    } else {
      spPreview.textContent = isNew ? "+" : ((ws && ws.code) || "01");
    }
  }

  function setMode(newMode) {
    isNew = newMode;
    iconDataUrl = null;
    clearFlag = false;
    spStatus.textContent = "";
    spModeEdit.classList.toggle("active", !isNew);
    spModeNew.classList.toggle("active", isNew);
    const ws = currentWorkspace();
    if (isNew) {
      spName.value = "";
      spEmoji.value = "";
    } else if (ws) {
      spName.value = ws.name || "";
      spEmoji.value = ws.emoji || "";
    }
    renderPreview();
    spName.focus();
  }

  function closePanel() {
    if (window.close) {
      try { window.close(); } catch {}
    }
  }

  function buildEmojiPicks() {
    const frag = document.createDocumentFragment();
    EMOJIS.forEach((em) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "sp-em-btn";
      b.textContent = em;
      b.addEventListener("click", () => {
        spEmoji.value = em;
        iconDataUrl = null;
        clearFlag = true;
        renderPreview();
      });
      frag.appendChild(b);
    });
    spEmojiPicks.replaceChildren(frag);
  }

  function bind() {
    spModeEdit.addEventListener("click", () => setMode(false));
    spModeNew.addEventListener("click", () => setMode(true));
    document.getElementById("spCloseBtn").addEventListener("click", closePanel);
    document.getElementById("spCancelBtn").addEventListener("click", closePanel);
    spEmoji.addEventListener("input", renderPreview);

    spIconFile.addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      iconName = file.name || "icon.png";
      clearFlag = false;
      const fr = new FileReader();
      fr.onload = () => {
        iconDataUrl = String(fr.result || "");
        renderPreview();
      };
      fr.readAsDataURL(file);
      e.target.value = "";
    });

    document.getElementById("spClearIcon").addEventListener("click", () => {
      iconDataUrl = null;
      clearFlag = true;
      renderPreview();
    });

    document.getElementById("spSaveBtn").addEventListener("click", async () => {
      if (!state || !Array.isArray(state.workspaces)) return;
      const nameVal = spName.value.trim();
      if (!nameVal) {
        spName.focus();
        return;
      }
      const emojiVal = spEmoji.value.trim();
      let targetWs = null;
      if (isNew) {
        const id = `ws-${Date.now()}`;
        const code = String(state.workspaces.length + 1).padStart(2, "0");
        targetWs = { id, name: nameVal, code, default_url: "newtab", emoji: emojiVal, icon_url: "", essentials: [] };
        state.workspaces.push(targetWs);
        state.active_workspace_id = id;
      } else {
        targetWs = currentWorkspace();
        if (!targetWs) return;
        targetWs.name = nameVal;
        targetWs.emoji = emojiVal;
        if (clearFlag && !iconDataUrl) targetWs.icon_url = "";
      }

      if (clearFlag && !iconDataUrl && !isNew) {
        try { await fetch(`${VeinAPI.API_BASE}/api/workspaces/icon/${encodeURIComponent(targetWs.id)}`, { method: "DELETE" }); } catch {}
      }

      try { await VeinAPI.saveWorkspaces(state.workspaces); } catch {}

      if (iconDataUrl) {
        try {
          const res = await fetch(`${VeinAPI.API_BASE}/api/workspaces/icon`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ workspace_id: targetWs.id, filename: iconName, data_url: iconDataUrl })
          });
          const data = await res.json();
          if (data && data.ok && data.url) targetWs.icon_url = data.url;
          else targetWs.icon_url = iconDataUrl;
        } catch {
          targetWs.icon_url = iconDataUrl;
        }
      }

      try { await browser.runtime.sendMessage({ type: "vein:workspaces-updated", workspaces: state.workspaces }); } catch {}
      if (isNew) {
        try { await browser.runtime.sendMessage({ type: "vein:set-workspace", id: targetWs.id, focusTab: false }); } catch {}
      }
      spStatus.textContent = "Saved.";
      setTimeout(closePanel, 280);
    });
  }

  async function init() {
    buildEmojiPicks();
    bind();
    const res = await VeinAPI.getState();
    state = res.state;
    try {
      const wsState = await browser.runtime.sendMessage({ type: "vein:get-workspace-state" });
      if (wsState && wsState.id && state) state.active_workspace_id = wsState.id;
    } catch {}
    setMode(false);
  }

  init();
})();
