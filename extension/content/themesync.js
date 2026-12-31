(function () {
  const TINT_STYLE_ID = "vein-web-tint";
  const WASH_ID = "vein-web-wash";

  function removeTint() {
    const oldStyle = document.getElementById(TINT_STYLE_ID);
    if (oldStyle) oldStyle.remove();
    const oldWash = document.getElementById(WASH_ID);
    if (oldWash) oldWash.remove();
  }

  function applyWebTint(webTheme) {
    if (!webTheme || !webTheme.tintWeb || !Array.isArray(webTheme.stops) || !webTheme.stops.length) {
      removeTint();
      return;
    }
    const stops = webTheme.stops.filter((s) => s && s.color);
    if (!stops.length) {
      removeTint();
      return;
    }
    const primary = stops[0].color;
    const angle = typeof webTheme.angle === "number" ? webTheme.angle : 135;
    const strength = typeof webTheme.strength === "number" ? Math.max(0, Math.min(100, webTheme.strength)) : 55;
    const op = ((strength / 100) * (webTheme.mode === "dark" ? 0.14 : 0.20)).toFixed(3);
    const gradient = stops.length === 1
      ? `radial-gradient(circle at ${Math.round((stops[0].x ?? 0.5) * 100)}% ${Math.round((stops[0].y ?? 0.5) * 100)}%, ${stops[0].color} 0%, transparent 80%), linear-gradient(${angle}deg, ${stops[0].color}, transparent)`
      : `linear-gradient(${angle}deg, ${stops.map((s) => s.color).join(", ")})`;

    let styleEl = document.getElementById(TINT_STYLE_ID);
    if (!styleEl) {
      styleEl = document.createElement("style");
      styleEl.id = TINT_STYLE_ID;
      (document.head || document.documentElement).appendChild(styleEl);
    }
    styleEl.textContent = `:root { accent-color: ${primary}; scrollbar-color: ${primary} transparent; }
::selection { background: ${primary} !important; color: #050608 !important; }
a:focus-visible, button:focus-visible, input:focus-visible { outline-color: ${primary} !important; }`;

    let wash = document.getElementById(WASH_ID);
    if (!wash && document.body) {
      wash = document.createElement("div");
      wash.id = WASH_ID;
      wash.style.cssText = "position:fixed;inset:0;z-index:2147483640;pointer-events:none;mix-blend-mode:soft-light;transition:opacity 140ms ease;";
      document.body.appendChild(wash);
    }
    if (wash) {
      wash.style.background = gradient;
      wash.style.opacity = op;
    }
  }

  try {
    browser.storage.local.get(["veinWebTheme"]).then((data) => {
      if (data && data.veinWebTheme) {
        if (document.readyState === "loading") {
          document.addEventListener("DOMContentLoaded", () => applyWebTint(data.veinWebTheme), { once: true });
        } else {
          applyWebTint(data.veinWebTheme);
        }
      }
    }).catch(() => {});
  } catch {}

  try {
    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "vein:page-theme" && "webTheme" in msg) {
        applyWebTint(msg.webTheme);
      }
    });
  } catch {}
})();
