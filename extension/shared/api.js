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

  function hexToRgb(hex) {
    const h = String(hex || "#080808").replace("#", "").trim();
    const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h;
    const n = parseInt(full, 16);
    if (Number.isNaN(n)) return [8, 8, 8];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }

  function hslToHex(h, s, l) {
    const hue = ((h % 360) + 360) % 360;
    const sat = Math.max(0, Math.min(1, s));
    const lig = Math.max(0, Math.min(1, l));
    const c = (1 - Math.abs(2 * lig - 1)) * sat;
    const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
    const m = lig - c / 2;
    let r = 0, g = 0, b = 0;
    if (hue < 60) [r, g, b] = [c, x, 0];
    else if (hue < 120) [r, g, b] = [x, c, 0];
    else if (hue < 180) [r, g, b] = [0, c, x];
    else if (hue < 240) [r, g, b] = [0, x, c];
    else if (hue < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];
    const toHex = (v) => Math.round((v + m) * 255).toString(16).padStart(2, "0");
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  function colorFromPadPoint(nx, ny) {
    const x = Math.max(0, Math.min(1, nx));
    const y = Math.max(0, Math.min(1, ny));
    const hue = x * 360;
    const sat = 0.72 - Math.abs(y - 0.5) * 0.28;
    const lig = 0.78 - y * 0.42;
    return hslToHex(hue, sat, lig);
  }

  function mixHex(aHex, bHex, t) {
    const [r1, g1, b1] = hexToRgb(aHex);
    const [r2, g2, b2] = hexToRgb(bHex);
    const k = Math.max(0, Math.min(1, t));
    const toHex = (v) => Math.round(v).toString(16).padStart(2, "0");
    return `#${toHex(r1 + (r2 - r1) * k)}${toHex(g1 + (g2 - g1) * k)}${toHex(b1 + (b2 - b1) * k)}`;
  }

  function isLightAppearance(appearance) {
    if (!appearance) return false;
    const m = appearance.theme_mode;
    if (m === "dark") return false;
    if (m === "light") return true;
    if (m === "auto" && typeof window !== "undefined" && window.matchMedia) {
      return window.matchMedia("(prefers-color-scheme: light)").matches;
    }
    return appearance.theme_preset === "paper-light";
  }

  function resolveThemePreset(appearance) {
    const light = isLightAppearance(appearance);
    const raw = (appearance && appearance.theme_preset) || "obsidian-glass";
    if (light) return "paper-light";
    return raw === "paper-light" ? "obsidian-glass" : raw;
  }

  function applyThemeWash(appearance) {
    const stops = appearance && Array.isArray(appearance.theme_stops) ? appearance.theme_stops.filter((s) => s && s.color) : [];
    const angle = appearance && typeof appearance.theme_angle === "number" ? appearance.theme_angle : 135;
    const strength = appearance && typeof appearance.theme_strength === "number" ? Math.max(0, Math.min(100, appearance.theme_strength)) : 55;
    const isLight = isLightAppearance(appearance);
    let washEl = document.getElementById("veinThemeWash");
    if (!stops.length) {
      if (washEl) washEl.remove();
      document.documentElement.classList.remove("has-theme-gradient");
      return;
    }
    if (!washEl && document.body) {
      washEl = document.createElement("div");
      washEl.id = "veinThemeWash";
      washEl.style.cssText = "position:fixed;inset:0;z-index:0;pointer-events:none;transition:opacity 180ms ease;";
      document.body.prepend(washEl);
    }
    if (washEl) {
      const layers = stops.map((s) => {
        const px = Math.round(Math.max(0, Math.min(1, s.x ?? 0.5)) * 100);
        const py = Math.round(Math.max(0, Math.min(1, s.y ?? 0.5)) * 100);
        return `radial-gradient(circle at ${px}% ${py}%, ${s.color} 0%, transparent 68%)`;
      });
      const linearColors = stops.length === 1 ? `${stops[0].color}, transparent` : stops.map((s) => s.color).join(", ");
      layers.push(`linear-gradient(${angle}deg, ${linearColors})`);
      washEl.style.background = layers.join(", ");
      washEl.style.opacity = ((strength / 100) * (isLight ? 0.14 : 0.10)).toFixed(2);
    }
    document.documentElement.classList.add("has-theme-gradient");
  }

  function applyCustomBackground(appearance) {
    const url = appearance && typeof appearance.background_url === "string" ? appearance.background_url.trim() : "";
    const isSidebar = Boolean(document.body && document.body.dataset && document.body.dataset.surface === "sidebar");
    const allowBg = Boolean(url) && (!isSidebar || !appearance || appearance.background_on_sidebar !== false);
    const fit = (appearance && appearance.background_fit) || "cover";
    const blur = appearance && typeof appearance.background_blur === "number" ? Math.max(0, Math.min(24, appearance.background_blur)) : 0;
    const dim = appearance && typeof appearance.background_dim === "number" ? Math.max(0, Math.min(90, appearance.background_dim)) : 38;
    const isLight = isLightAppearance(appearance);

    let bgEl = document.getElementById("veinCustomBg");
    let dimEl = document.getElementById("veinCustomBgDim");

    if (!allowBg) {
      if (bgEl) bgEl.remove();
      if (dimEl) dimEl.remove();
      document.documentElement.classList.remove("has-custom-bg");
      return;
    }

    if (!bgEl) {
      bgEl = document.createElement("div");
      bgEl.id = "veinCustomBg";
      bgEl.style.cssText = "position:fixed;inset:-18px;z-index:0;pointer-events:none;background-position:center;background-repeat:no-repeat;";
      document.body.prepend(bgEl);
    }
    if (!dimEl) {
      dimEl = document.createElement("div");
      dimEl.id = "veinCustomBgDim";
      dimEl.style.cssText = "position:fixed;inset:0;z-index:0;pointer-events:none;";
      bgEl.after(dimEl);
    }

    bgEl.style.backgroundImage = `url("${url.replace(/"/g, '\\"')}")`;
    bgEl.style.backgroundSize = fit === "center" ? "auto" : fit;
    bgEl.style.filter = blur > 0 ? `blur(${blur}px)` : "none";
    const dimRgb = isLight ? "247, 248, 250" : "5, 6, 8";
    dimEl.style.background = `rgba(${dimRgb}, ${(dim / 100).toFixed(2)})`;
    document.documentElement.classList.add("has-custom-bg");
  }

  function applyCustomCss(appearance) {
    let styleEl = document.getElementById("veinCustomCss");
    const chunks = [];
    if (appearance && Array.isArray(appearance.custom_ui_packs)) {
      for (const pack of appearance.custom_ui_packs) {
        if (pack && pack.enabled && typeof pack.css === "string" && pack.css.trim()) {
          chunks.push(pack.css);
        }
      }
    }
    if (appearance && typeof appearance.custom_css === "string" && appearance.custom_css.trim()) {
      chunks.push(appearance.custom_css);
    }
    const cssText = chunks.join("\n");
    if (!cssText) {
      if (styleEl) styleEl.remove();
      return;
    }
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = "veinCustomCss";
      document.head.appendChild(styleEl);
    }
    styleEl.textContent = cssText;
  }

  function applyTheme(appearance) {
    const root = document.documentElement;
    const isLight = isLightAppearance(appearance);
    const key = resolveThemePreset(appearance);
    const p = PRESETS[key] || PRESETS["obsidian-glass"];
    const stops = appearance && Array.isArray(appearance.theme_stops) ? appearance.theme_stops.filter((s) => s && s.color) : [];
    const primaryAccent = stops.length ? stops[0].color : null;
    const opPct = appearance && typeof appearance.glass_opacity === "number" ? Math.max(15, Math.min(100, appearance.glass_opacity)) : 72;
    const op = opPct / 100;
    const opStrong = Math.min(0.98, op + 0.16);
    const [br, bgc, bb] = hexToRgb(p.bg);
    const glassRgb = isLight ? "255, 255, 255" : `${br}, ${bgc}, ${bb}`;
    if (document.body) {
      document.body.classList.toggle("mode-light", isLight);
      document.body.classList.toggle("mode-dark", !isLight);
    }

    root.style.setProperty("--v-bg", p.bg);
    root.style.setProperty("--v-bg-elev", p.bgElev);
    root.style.setProperty("--v-glass", `rgba(${glassRgb}, ${op.toFixed(2)})`);
    root.style.setProperty("--v-glass-strong", `rgba(${glassRgb}, ${opStrong.toFixed(2)})`);
    root.style.setProperty("--v-fg", p.fg);
    root.style.setProperty("--v-fg-muted", p.muted);
    root.style.setProperty("--v-fg-dim", p.dim);
    root.style.setProperty("--v-line", p.line);
    root.style.setProperty("--v-line-strong", p.lineStrong);
    root.style.setProperty("--v-hover", p.hover);
    root.style.setProperty("--v-inv-bg", p.invBg);
    root.style.setProperty("--v-inv-fg", p.invFg);
    root.style.setProperty("--v-frame", p.frame);
    root.style.setProperty("--v-opacity", op.toFixed(2));
    if (primaryAccent) {
      root.style.setProperty("--v-sky", primaryAccent);
      root.style.setProperty("--v-sky-deep", primaryAccent);
      root.style.setProperty("--ac-accent", primaryAccent);
      root.style.setProperty("--ac-accent-hover", mixHex(primaryAccent, "#ffffff", 0.2));
    } else {
      root.style.setProperty("--v-sky", "#5cb0ff");
      root.style.setProperty("--v-sky-deep", "#2f8be6");
      root.style.removeProperty("--ac-accent");
      root.style.removeProperty("--ac-accent-hover");
    }

    const boxStyle = (appearance && appearance.box_style) || "soft";
    const radiusVal = boxStyle === "sharp" ? 0 : (boxStyle === "round" ? 22 : (typeof (appearance && appearance.window_radius) === "number" ? Math.max(0, Math.min(24, appearance.window_radius)) : 14));
    const smVal = radiusVal === 0 ? 0 : Math.min(16, Math.round(radiusVal * 0.72));
    const pillVal = radiusVal === 0 ? 0 : 999;
    root.style.setProperty("--v-radius", `${radiusVal}px`);
    root.style.setProperty("--v-radius-sm", `${smVal}px`);
    root.style.setProperty("--v-radius-pill", `${pillVal}px`);
    document.querySelectorAll(".v-grain").forEach((el) => {
      el.style.display = appearance && appearance.grain_overlay === false ? "none" : "block";
    });
    document.querySelectorAll(".v-frame").forEach((el) => {
      el.style.display = appearance && appearance.frame_border === false ? "none" : "block";
    });
    if (document.body) {
      applyCustomBackground(appearance);
      applyThemeWash(appearance);
    }
    applyCustomCss(appearance);
  }

  function readFileAsDataUrl(file) {
    return new Promise((resolve, reject) => {
      const fr = new FileReader();
      fr.onload = () => resolve(String(fr.result || ""));
      fr.onerror = () => reject(new Error("Could not read file"));
      fr.readAsDataURL(file);
    });
  }

  async function uploadBackground(file) {
    const dataUrl = await readFileAsDataUrl(file);
    const out = await req("/api/appearance/background", {
      method: "POST",
      body: JSON.stringify({ filename: file.name || "bg.png", data_url: dataUrl })
    });
    try { await browser.runtime.sendMessage({ type: "vein:theme-sync" }); } catch {}
    return out;
  }

  async function clearBackground() {
    const out = await req("/api/appearance/background", { method: "DELETE" });
    try { await browser.runtime.sendMessage({ type: "vein:theme-sync" }); } catch {}
    return out;
  }

  async function parseUiPackFile(file) {
    const text = await file.text();
    if (file.name.toLowerCase().endsWith(".json")) {
      const obj = JSON.parse(text);
      return {
        name: String(obj.name || file.name.replace(/\.json$/i, "")).slice(0, 48),
        css: String(obj.css || ""),
        background_url: typeof obj.background_url === "string" ? obj.background_url : null,
        glass_opacity: typeof obj.glass_opacity === "number" ? obj.glass_opacity : null,
        box_style: typeof obj.box_style === "string" ? obj.box_style : null,
        theme_preset: typeof obj.theme_preset === "string" ? obj.theme_preset : null
      };
    }
    return {
      name: file.name.replace(/\.css$/i, "").slice(0, 48) || "Custom UI",
      css: text,
      background_url: null,
      glass_opacity: null,
      box_style: null,
      theme_preset: null
    };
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

  if (typeof browser !== "undefined" && browser.runtime && browser.runtime.onMessage) {
    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "vein:theme-changed") {
        getState().then((fresh) => {
          if (fresh && fresh.state && fresh.state.settings && fresh.state.settings.appearance) {
            applyTheme(fresh.state.settings.appearance);
            window.dispatchEvent(new CustomEvent("vein:theme-applied", { detail: fresh.state }));
          }
        }).catch(() => {});
      }
    });
  }

  window.VeinAPI = {
    API_BASE,
    PRESETS,
    isLightAppearance,
    resolveThemePreset,
    applyTheme,
    getState,
    saveSettings,
    saveWorkspaces,
    setActiveWorkspace,
    toggleMod,
    exportProfile,
    importProfile,
    uploadBackground,
    clearBackground,
    parseUiPackFile,
    colorFromPadPoint,
    mixHex,
    searchUrl
  };
})();
