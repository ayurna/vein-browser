(function () {
  const STYLE_ID = "vein-adaptive-theme";
  let currentMode = null;

  function parseRgb(str) {
    if (!str || str === "transparent") return null;
    const m = str.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([0-9.]+))?\)/i);
    if (!m) return null;
    const a = m[4] === undefined ? 1 : parseFloat(m[4]);
    if (a < 0.2) return null;
    return [parseInt(m[1], 10), parseInt(m[2], 10), parseInt(m[3], 10)];
  }

  function luminance(rgb) {
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  function removeStyle() {
    const old = document.getElementById(STYLE_ID);
    if (old) old.remove();
  }

  function injectInvertStyle(mode) {
    removeStyle();
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = mode === "dark"
      ? `html { background: #111318 !important; filter: invert(0.92) hue-rotate(180deg) !important; }
         img, video, picture, canvas, embed, object, iframe, svg image, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }
         html[data-vein-no-invert] { filter: none !important; }`
      : `html { background: #ffffff !important; filter: invert(0.94) hue-rotate(180deg) !important; }
         img, video, picture, canvas, embed, object, iframe, svg image, [style*="background-image"] { filter: invert(1) hue-rotate(180deg) !important; }
         html[data-vein-no-invert] { filter: none !important; }`;
    (document.head || document.documentElement).appendChild(style);
  }

  function applyNativeSiteHooks(mode) {
    const root = document.documentElement;
    if (!root) return false;
    root.style.colorScheme = mode;
    const host = (location.hostname || "").toLowerCase();

    if (host === "github.com" || host.endsWith(".github.com")) {
      removeStyle();
      root.setAttribute("data-color-mode", mode);
      if (mode === "dark") {
        root.setAttribute("data-dark-theme", "dark");
        root.setAttribute("data-light-theme", "dark");
      } else {
        root.setAttribute("data-light-theme", "light");
        root.setAttribute("data-dark-theme", "light");
      }
      return true;
    }

    if (host === "www.youtube.com" || host === "youtube.com") {
      removeStyle();
      if (mode === "dark") root.setAttribute("dark", "");
      else root.removeAttribute("dark");
      return true;
    }

    if (host === "developer.mozilla.org" || host === "crates.io" || host.endsWith(".wikipedia.org")) {
      removeStyle();
      if (host.endsWith(".wikipedia.org")) {
        root.classList.toggle("skin-theme-clientpref-night", mode === "dark");
        root.classList.toggle("skin-theme-clientpref-day", mode === "light");
        root.classList.remove("skin-theme-clientpref-os");
        return true;
      }
    }

    return false;
  }

  function evaluateFallback(mode) {
    if (!document.body) return;
    if (applyNativeSiteHooks(mode)) return;

    removeStyle();
    const bodyRgb = parseRgb(getComputedStyle(document.body).backgroundColor);
    const htmlRgb = parseRgb(getComputedStyle(document.documentElement).backgroundColor);
    const bg = bodyRgb || htmlRgb;

    if (mode === "dark") {
      const looksLight = !bg || luminance(bg) > 0.62;
      if (looksLight) {
        injectInvertStyle("dark");
      }
    } else {
      const looksDark = bg && luminance(bg) < 0.24;
      if (looksDark) {
        injectInvertStyle("light");
      }
    }
  }

  function applyMode(mode) {
    if (mode !== "dark" && mode !== "light") return;
    currentMode = mode;
    applyNativeSiteHooks(mode);
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => evaluateFallback(currentMode), { once: true });
    } else {
      evaluateFallback(mode);
      setTimeout(() => evaluateFallback(currentMode), 450);
    }
  }

  try {
    browser.storage.local.get("veinThemeMode").then((data) => {
      if (data && (data.veinThemeMode === "dark" || data.veinThemeMode === "light")) {
        applyMode(data.veinThemeMode);
      }
    }).catch(() => {});
  } catch {}

  try {
    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "vein:page-theme") {
        applyMode(msg.mode);
      }
    });
  } catch {}
})();
