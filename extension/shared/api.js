(function () {
  const API_BASE = "http://127.0.0.1:47891";

  const PRESETS = {
    "obsidian-glass": {
      bg: "#080808",
      bgElev: "#101010",
      glass: "rgba(14, 14, 14, 0.66)",
      glassStrong: "rgba(10, 10, 10, 0.88)",
      fg: "#f2f2f2",
      muted: "rgba(242, 242, 242, 0.58)",
      dim: "rgba(242, 242, 242, 0.36)",
      line: "rgba(242, 242, 242, 0.14)",
      lineStrong: "rgba(242, 242, 242, 0.42)",
      hover: "rgba(242, 242, 242, 0.08)",
      invBg: "#f2f2f2",
      invFg: "#080808",
      frame: "rgba(242, 242, 242, 0.20)"
    },
    "smoke-acrylic": {
      bg: "#0d0d0d",
      bgElev: "#171717",
      glass: "rgba(22, 22, 22, 0.54)",
      glassStrong: "rgba(18, 18, 18, 0.78)",
      fg: "#ededed",
      muted: "rgba(237, 237, 237, 0.58)",
      dim: "rgba(237, 237, 237, 0.35)",
      line: "rgba(237, 237, 237, 0.16)",
      lineStrong: "rgba(237, 237, 237, 0.40)",
      hover: "rgba(237, 237, 237, 0.09)",
      invBg: "#ededed",
      invFg: "#0d0d0d",
      frame: "rgba(237, 237, 237, 0.18)"
    },
    "pure-void": {
      bg: "#000000",
      bgElev: "#080808",
      glass: "rgba(0, 0, 0, 0.76)",
      glassStrong: "rgba(0, 0, 0, 0.94)",
      fg: "#ffffff",
      muted: "rgba(255, 255, 255, 0.62)",
      dim: "rgba(255, 255, 255, 0.38)",
      line: "rgba(255, 255, 255, 0.18)",
      lineStrong: "rgba(255, 255, 255, 0.55)",
      hover: "rgba(255, 255, 255, 0.10)",
      invBg: "#ffffff",
      invFg: "#000000",
      frame: "rgba(255, 255, 255, 0.28)"
    },
    "graphite": {
      bg: "#141414",
      bgElev: "#1c1c1c",
      glass: "rgba(26, 26, 26, 0.68)",
      glassStrong: "rgba(22, 22, 22, 0.88)",
      fg: "#e8e8e8",
      muted: "rgba(232, 232, 232, 0.58)",
      dim: "rgba(232, 232, 232, 0.36)",
      line: "rgba(232, 232, 232, 0.14)",
      lineStrong: "rgba(232, 232, 232, 0.38)",
      hover: "rgba(232, 232, 232, 0.08)",
      invBg: "#e8e8e8",
      invFg: "#141414",
      frame: "rgba(232, 232, 232, 0.18)"
    },
    "paper-light": {
      bg: "#f7f8fa",
      bgElev: "#eef1f5",
      glass: "rgba(255, 255, 255, 0.72)",
      glassStrong: "rgba(255, 255, 255, 0.90)",
      fg: "#0f172a",
      muted: "rgba(15, 23, 42, 0.62)",
      dim: "rgba(15, 23, 42, 0.40)",
      line: "rgba(15, 23, 42, 0.14)",
      lineStrong: "rgba(47, 139, 230, 0.45)",
      hover: "rgba(47, 139, 230, 0.08)",
      invBg: "#0f172a",
      invFg: "#f7f8fa",
      frame: "rgba(47, 139, 230, 0.22)"
    }
  };

  function applyTheme(appearance) {
    const root = document.documentElement;
    const key = (appearance && appearance.theme_preset) || "obsidian-glass";
    const p = PRESETS[key] || PRESETS["obsidian-glass"];
    root.style.setProperty("--v-bg", p.bg);
    root.style.setProperty("--v-bg-elev", p.bgElev);
    root.style.setProperty("--v-glass", p.glass);
    root.style.setProperty("--v-glass-strong", p.glassStrong);
    root.style.setProperty("--v-fg", p.fg);
    root.style.setProperty("--v-fg-muted", p.muted);
    root.style.setProperty("--v-fg-dim", p.dim);
    root.style.setProperty("--v-line", p.line);
    root.style.setProperty("--v-line-strong", p.lineStrong);
    root.style.setProperty("--v-hover", p.hover);
    root.style.setProperty("--v-inv-bg", p.invBg);
    root.style.setProperty("--v-inv-fg", p.invFg);
    root.style.setProperty("--v-frame", p.frame);
    document.querySelectorAll(".v-grain").forEach((el) => {
      el.style.display = appearance && appearance.grain_overlay === false ? "none" : "block";
    });
    document.querySelectorAll(".v-frame").forEach((el) => {
      el.style.display = appearance && appearance.frame_border === false ? "none" : "block";
    });
  }

  async function req(path, options) {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...((options && options.headers) || {})
      }
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return res.json();
  }

  async function getState() {
    try {
      const data = await req("/api/state");
      if (typeof browser !== "undefined" && browser.storage) {
        await browser.storage.local.set({ veinStateCache: data });
      }
      return { online: true, state: data };
    } catch {
      if (typeof browser !== "undefined" && browser.storage) {
        const cached = await browser.storage.local.get("veinStateCache");
        if (cached && cached.veinStateCache) {
          return { online: false, state: cached.veinStateCache };
        }
      }
      return { online: false, state: null };
    }
  }

  async function saveSettings(settings) {
    const out = await req("/api/settings", {
      method: "PUT",
      body: JSON.stringify(settings)
    });
    try { await browser.runtime.sendMessage({ type: "vein:theme-sync" }); } catch {}
    return out;
  }

  async function saveWorkspaces(workspaces) {
    if (typeof browser !== "undefined" && browser.storage) {
      try {
        const cached = await browser.storage.local.get("veinStateCache");
        if (cached && cached.veinStateCache) {
          cached.veinStateCache.workspaces = workspaces;
          await browser.storage.local.set({ veinStateCache: cached.veinStateCache });
        }
      } catch {}
    }
    return req("/api/workspaces", {
      method: "PUT",
      body: JSON.stringify(workspaces)
    });
  }

  async function setActiveWorkspace(id) {
    return req("/api/workspaces/active", {
      method: "POST",
      body: JSON.stringify({ id })
    });
  }

  async function toggleMod(id, enabled) {
    const out = await req("/api/mods/toggle", {
      method: "POST",
      body: JSON.stringify({ id, enabled })
    });
    try { await browser.runtime.sendMessage({ type: "vein:theme-sync" }); } catch {}
    return out;
  }

  async function exportProfile() {
    return req("/api/profile/export");
  }

  async function importProfile(data) {
    const out = await req("/api/profile/import", {
      method: "POST",
      body: JSON.stringify(data)
    });
    try { await browser.runtime.sendMessage({ type: "vein:theme-sync" }); } catch {}
    return out;
  }

  function searchUrl(query, engine) {
    const q = (query || "").trim();
    if (!q) return "about:newtab";
    if (/^https?:\/\//i.test(q) || /^about:/i.test(q)) return q;
    if (/^[\w-]+(\.[\w-]+)+(\/.*)?$/.test(q) && !q.includes(" ")) return `https://${q}`;
    const e = encodeURIComponent(q);
    switch (engine) {
      case "google": return `https://www.google.com/search?q=${e}`;
      case "brave": return `https://search.brave.com/search?q=${e}`;
      case "bing": return `https://www.bing.com/search?q=${e}`;
      case "ecosia": return `https://www.ecosia.org/search?q=${e}`;
      case "startpage": return `https://www.startpage.com/do/search?q=${e}`;
      default: return `https://duckduckgo.com/?q=${e}`;
    }
  }

  window.VeinAPI = {
    API_BASE,
    PRESETS,
    applyTheme,
    getState,
    saveSettings,
    saveWorkspaces,
    setActiveWorkspace,
    toggleMod,
    exportProfile,
    importProfile,
    searchUrl
  };
})();
