(function () {
  let notes = [];
  let activeId = null;
  let search = "";
  let saveTimer = null;

  const listEl = document.getElementById("noteList");
  const titleEl = document.getElementById("noteTitle");
  const bodyEl = document.getElementById("noteBody");
  const wordCount = document.getElementById("wordCount");
  const saveState = document.getElementById("saveState");
  const rail = document.getElementById("notesRail");
  const resizeBar = document.getElementById("resizeBar");

  async function loadAll() {
    try {
      const res = await fetch(`${VeinAPI.API_BASE}/api/notes`);
      if (res.ok) {
        const data = await res.json();
        notes = data.notes || [];
        await browser.storage.local.set({ veinNotesCache: notes });
      }
    } catch {
      const cached = await browser.storage.local.get("veinNotesCache");
      notes = (cached && cached.veinNotesCache) || [];
    }
    if (!notes.length) {
      notes = [{
        id: `note-${Date.now()}`,
        title: "Scratchpad",
        body: "",
        updated_at: Math.floor(Date.now() / 1000)
      }];
    }
    activeId = notes[0].id;
  }

  async function persist() {
    saveState.textContent = "SAVING";
    try {
      await browser.storage.local.set({ veinNotesCache: notes });
      const res = await fetch(`${VeinAPI.API_BASE}/api/notes`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notes)
      });
      saveState.textContent = res.ok ? "SYNCED" : "LOCAL";
    } catch {
      saveState.textContent = "LOCAL";
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persist, 350);
  }

  function currentNote() {
    return notes.find((n) => n.id === activeId) || notes[0];
  }

  function updateWords() {
    const words = bodyEl.value.trim() ? bodyEl.value.trim().split(/\s+/).length : 0;
    wordCount.textContent = `${words} WORDS`;
  }

  function renderList() {
    listEl.innerHTML = "";
    const filtered = notes.filter((n) => {
      if (!search) return true;
      return `${n.title} ${n.body}`.toLowerCase().includes(search);
    });
    filtered.forEach((n) => {
      const b = document.createElement("button");
      b.className = "note-item" + (n.id === activeId ? " active" : "");
      const sub = (n.body || "").split("\n")[0] || "Empty note";
      b.innerHTML = `<span class="note-item-title">${n.title || "Untitled"}</span><span class="note-item-sub">${sub}</span>`;
      b.addEventListener("click", () => {
        activeId = n.id;
        renderEditor();
        renderList();
      });
      listEl.appendChild(b);
    });
  }

  function renderEditor() {
    const n = currentNote();
    if (!n) return;
    titleEl.value = n.title || "";
    bodyEl.value = n.body || "";
    updateWords();
  }

  function bindResize() {
    let dragging = false;
    resizeBar.addEventListener("mousedown", () => {
      dragging = true;
      resizeBar.classList.add("dragging");
      document.body.style.userSelect = "none";
    });
    window.addEventListener("mousemove", (e) => {
      if (!dragging) return;
      const w = Math.max(160, Math.min(480, e.clientX));
      rail.style.width = `${w}px`;
    });
    window.addEventListener("mouseup", () => {
      if (!dragging) return;
      dragging = false;
      resizeBar.classList.remove("dragging");
      document.body.style.userSelect = "";
    });
  }

  async function init() {
    const res = await VeinAPI.getState();
    if (res.state && res.state.settings) {
      VeinAPI.applyTheme(res.state.settings.appearance);
    }
    await loadAll();
    renderList();
    renderEditor();
    bindResize();

    titleEl.addEventListener("input", () => {
      const n = currentNote();
      if (!n) return;
      n.title = titleEl.value;
      n.updated_at = Math.floor(Date.now() / 1000);
      renderList();
      scheduleSave();
    });

    bodyEl.addEventListener("input", () => {
      const n = currentNote();
      if (!n) return;
      n.body = bodyEl.value;
      n.updated_at = Math.floor(Date.now() / 1000);
      updateWords();
      renderList();
      scheduleSave();
    });

    document.getElementById("noteSearch").addEventListener("input", (e) => {
      search = e.target.value.trim().toLowerCase();
      renderList();
    });

    document.getElementById("btnNewNote").addEventListener("click", () => {
      const created = {
        id: `note-${Date.now()}`,
        title: "Untitled",
        body: "",
        updated_at: Math.floor(Date.now() / 1000)
      };
      notes.unshift(created);
      activeId = created.id;
      renderList();
      renderEditor();
      titleEl.focus();
      scheduleSave();
    });

    document.getElementById("btnDelNote").addEventListener("click", () => {
      if (notes.length <= 1) {
        notes[0].title = "Scratchpad";
        notes[0].body = "";
      } else {
        notes = notes.filter((n) => n.id !== activeId);
        activeId = notes[0].id;
      }
      renderList();
      renderEditor();
      scheduleSave();
    });
  }

  init();
})();
