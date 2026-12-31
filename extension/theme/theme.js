(function () {
  const SWATCHES = [
    "#f5efe9", "#f497b6", "#9e679b", "#ef5b6c", "#f77e4e", "#f6d854",
    "#3ef095", "#6ec0e6", "#676d94", "#2f8be6", "#a78bfa", "#ffffff"
  ];
  const PALETTES = [
    [{ x: 0.22, y: 0.34, color: "#6ec0e6" }, { x: 0.76, y: 0.36, color: "#9e679b" }, { x: 0.5, y: 0.74, color: "#3ef095" }],
    [{ x: 0.24, y: 0.42, color: "#f77e4e" }, { x: 0.72, y: 0.32, color: "#ef5b6c" }, { x: 0.52, y: 0.76, color: "#f6d854" }],
    [{ x: 0.26, y: 0.3, color: "#a78bfa" }, { x: 0.74, y: 0.64, color: "#f497b6" }, { x: 0.34, y: 0.74, color: "#6ec0e6" }],
    [{ x: 0.28, y: 0.32, color: "#3ef095" }, { x: 0.76, y: 0.68, color: "#2f8be6" }],
    [{ x: 0.5, y: 0.48, color: "#5cb0ff" }],
    []
  ];

  let state = null;
  let selectedStopIdx = -1;
  let paletteIdx = 0;
  let saveTimer = null;

  const ttPad = document.getElementById("ttPad");
  const ttHint = document.getElementById("ttHint");
  const ttDots = document.getElementById("ttDots");
  const ttSwatches = document.getElementById("ttSwatches");
  const ttStrength = document.getElementById("ttStrength");
  const ttWaveFill = document.getElementById("ttWaveFill");
  const ttWaveTrack = document.getElementById("ttWaveTrack");
  const ttDial = document.getElementById("ttDial");
  const ttDialKnob = document.getElementById("ttDialKnob");
  const ttTintWeb = document.getElementById("ttTintWeb");

  function themeAp() {
    return state && state.settings && state.settings.appearance ? state.settings.appearance : null;
  }

  function resolvedMode(ap) {
    const m = (ap && ap.theme_mode) || (ap && ap.theme_preset === "paper-light" ? "light" : "dark");
    if (m === "auto") {
      return window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches ? "light" : "dark";
    }
    return m === "light" ? "light" : "dark";
  }

  function pushPreview() {
    const ap = themeAp();
    if (!ap) return;
    const webTheme = {
      mode: resolvedMode(ap),
      stops: Array.isArray(ap.theme_stops) ? ap.theme_stops : [],
      angle: typeof ap.theme_angle === "number" ? ap.theme_angle : 135,
      strength: typeof ap.theme_strength === "number" ? ap.theme_strength : 55,
      tintWeb: ap.theme_tint_web !== false
    };
    browser.runtime.sendMessage({ type: "vein:web-theme-preview", webTheme }).catch(() => {});
  }

  function schedulePersist() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(async () => {
      if (!state || !state.settings) return;
      try { await VeinAPI.saveSettings(state.settings); } catch {}
    }, 150);
  }

  function buildWavePath(amp) {
    const mid = 20;
    const step = 22;
    let d = `M 4 ${mid}`;
    for (let i = 0; i < 8; i++) {
      const cx = 4 + i * step + step * 0.5;
      const ex = 4 + (i + 1) * step;
      const cy = i % 2 === 0 ? mid - amp : mid + amp;
      d += ` Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${Math.min(176, ex).toFixed(1)} ${mid}`;
    }
    return d;
  }

  function render() {
    const ap = themeAp();
    if (!ap) return;
    const stops = Array.isArray(ap.theme_stops) ? ap.theme_stops : [];
    const modePref = ap.theme_mode || (ap.theme_preset === "paper-light" ? "light" : "dark");
    const strength = typeof ap.theme_strength === "number" ? ap.theme_strength : 55;
    const angle = typeof ap.theme_angle === "number" ? ap.theme_angle : 135;

    document.querySelectorAll(".tt-mode-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mode === modePref);
    });
    ttTintWeb.classList.toggle("active", ap.theme_tint_web !== false);
    ttHint.style.display = stops.length ? "none" : "flex";

    if (stops.length) {
      const rads = stops.map((s) => `radial-gradient(circle at ${Math.round(s.x * 100)}% ${Math.round(s.y * 100)}%, ${s.color}cc 0%, transparent 66%)`);
      const lin = stops.length === 1 ? `${stops[0].color}66, transparent` : stops.map((s) => `${s.color}88`).join(", ");
      ttPad.style.backgroundImage = `${rads.join(", ")}, linear-gradient(${angle}deg, ${lin}), radial-gradient(rgba(255,255,255,0.18) 1.25px, transparent 1.25px)`;
      ttPad.style.backgroundSize = `${stops.map(() => "100% 100%").join(", ")}, 100% 100%, 10px 10px`;
    } else {
      ttPad.style.backgroundImage = "radial-gradient(rgba(255,255,255,0.18) 1.25px, transparent 1.25px)";
      ttPad.style.backgroundSize = "10px 10px";
    }

    const frag = document.createDocumentFragment();
    stops.forEach((s, idx) => {
      const dot = document.createElement("button");
      dot.type = "button";
      dot.className = "tt-dot" + (idx === selectedStopIdx ? " selected" : "");
      dot.style.left = `${Math.max(8, Math.min(92, s.x * 100))}%`;
      dot.style.top = `${Math.max(16, Math.min(82, s.y * 100))}%`;
      dot.style.background = s.color;
      dot.addEventListener("pointerdown", (ev) => {
        ev.stopPropagation();
        selectedStopIdx = idx;
        render();
        const onMove = (mv) => {
          const rect = ttPad.getBoundingClientRect();
          const nx = Math.max(0.06, Math.min(0.94, (mv.clientX - rect.left) / rect.width));
          const ny = Math.max(0.14, Math.min(0.84, (mv.clientY - rect.top) / rect.height));
          stops[idx].x = Number(nx.toFixed(3));
          stops[idx].y = Number(ny.toFixed(3));
          stops[idx].color = VeinAPI.colorFromPadPoint(nx, ny);
          render();
          pushPreview();
        };
        const onUp = () => {
          window.removeEventListener("pointermove", onMove);
          window.removeEventListener("pointerup", onUp);
          schedulePersist();
        };
        window.addEventListener("pointermove", onMove);
        window.addEventListener("pointerup", onUp);
      });
      frag.appendChild(dot);
    });
    ttDots.replaceChildren(frag);

    ttStrength.value = strength;
    const amp = 4 + (strength / 100) * 12;
    const p = buildWavePath(amp);
    ttWaveFill.setAttribute("d", p);
    ttWaveTrack.setAttribute("d", p);
    ttWaveFill.style.opacity = String(0.28 + (strength / 100) * 0.72);
    ttDialKnob.style.transform = `rotate(${angle}deg)`;
  }

  function buildSwatches() {
    const frag = document.createDocumentFragment();
    SWATCHES.forEach((hex) => {
      const sw = document.createElement("button");
      sw.type = "button";
      sw.className = "tt-swatch";
      sw.style.background = hex;
      sw.title = hex;
      sw.addEventListener("click", () => {
        const ap = themeAp();
        if (!ap) return;
        ap.theme_stops = Array.isArray(ap.theme_stops) ? ap.theme_stops : [];
        if (selectedStopIdx >= 0 && ap.theme_stops[selectedStopIdx]) {
          ap.theme_stops[selectedStopIdx].color = hex;
        } else if (ap.theme_stops.length < 3) {
          const slots = [[0.24, 0.34], [0.74, 0.36], [0.5, 0.74]];
          const [nx, ny] = slots[ap.theme_stops.length];
          ap.theme_stops.push({ x: nx, y: ny, color: hex });
          selectedStopIdx = ap.theme_stops.length - 1;
        } else {
          ap.theme_stops[0].color = hex;
          selectedStopIdx = 0;
        }
        render();
        pushPreview();
        schedulePersist();
      });
      frag.appendChild(sw);
    });
    ttSwatches.replaceChildren(frag);
  }

  function bind() {
    document.getElementById("ttSwatchPrev").addEventListener("click", () => ttSwatches.scrollBy({ left: -90, behavior: "smooth" }));
    document.getElementById("ttSwatchNext").addEventListener("click", () => ttSwatches.scrollBy({ left: 90, behavior: "smooth" }));

    ttPad.addEventListener("click", (e) => {
      if (e.target.closest(".tt-modes") || e.target.closest(".tt-pad-actions") || e.target.closest(".tt-dot")) return;
      const ap = themeAp();
      if (!ap) return;
      const rect = ttPad.getBoundingClientRect();
      const nx = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));
      const ny = Math.max(0.14, Math.min(0.84, (e.clientY - rect.top) / rect.height));
      const color = VeinAPI.colorFromPadPoint(nx, ny);
      ap.theme_stops = Array.isArray(ap.theme_stops) ? ap.theme_stops : [];
      if (ap.theme_stops.length < 3) {
        ap.theme_stops.push({ x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)), color });
        selectedStopIdx = ap.theme_stops.length - 1;
      } else {
        const idx = selectedStopIdx >= 0 ? selectedStopIdx : 0;
        ap.theme_stops[idx] = { x: Number(nx.toFixed(3)), y: Number(ny.toFixed(3)), color };
        selectedStopIdx = idx;
      }
      render();
      pushPreview();
      schedulePersist();
    });

    document.querySelectorAll(".tt-mode-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const ap = themeAp();
        if (!ap) return;
        ap.theme_mode = btn.dataset.mode;
        if (btn.dataset.mode === "light") ap.theme_preset = "paper-light";
        else if (btn.dataset.mode === "dark") ap.theme_preset = "obsidian-glass";
        else {
          const sysLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
          ap.theme_preset = sysLight ? "paper-light" : "obsidian-glass";
        }
        render();
        pushPreview();
        schedulePersist();
      });
    });

    document.getElementById("ttAddStop").addEventListener("click", () => {
      const ap = themeAp();
      if (!ap) return;
      ap.theme_stops = Array.isArray(ap.theme_stops) ? ap.theme_stops : [];
      if (ap.theme_stops.length >= 3) return;
      const slots = [[0.24, 0.34, "#6ec0e6"], [0.74, 0.36, "#f497b6"], [0.5, 0.74, "#3ef095"]];
      const [x, y, color] = slots[ap.theme_stops.length];
      ap.theme_stops.push({ x, y, color });
      selectedStopIdx = ap.theme_stops.length - 1;
      render();
      pushPreview();
      schedulePersist();
    });

    document.getElementById("ttRemoveStop").addEventListener("click", () => {
      const ap = themeAp();
      if (!ap || !Array.isArray(ap.theme_stops) || !ap.theme_stops.length) return;
      const idx = selectedStopIdx >= 0 && selectedStopIdx < ap.theme_stops.length ? selectedStopIdx : ap.theme_stops.length - 1;
      ap.theme_stops.splice(idx, 1);
      selectedStopIdx = ap.theme_stops.length - 1;
      render();
      pushPreview();
      schedulePersist();
    });

    document.getElementById("ttCyclePreset").addEventListener("click", () => {
      const ap = themeAp();
      if (!ap) return;
      const next = PALETTES[paletteIdx % PALETTES.length];
      paletteIdx += 1;
      ap.theme_stops = next.map((s) => ({ ...s }));
      selectedStopIdx = ap.theme_stops.length ? 0 : -1;
      render();
      pushPreview();
      schedulePersist();
    });

    ttTintWeb.addEventListener("click", () => {
      const ap = themeAp();
      if (!ap) return;
      ap.theme_tint_web = ap.theme_tint_web === false;
      render();
      pushPreview();
      schedulePersist();
    });

    ttStrength.addEventListener("input", () => {
      const ap = themeAp();
      if (!ap) return;
      ap.theme_strength = Number(ttStrength.value);
      render();
      pushPreview();
    });
    ttStrength.addEventListener("change", schedulePersist);

    const updateAngle = (ev) => {
      const ap = themeAp();
      if (!ap) return;
      const r = ttDial.getBoundingClientRect();
      const dx = ev.clientX - (r.left + r.width / 2);
      const dy = ev.clientY - (r.top + r.height / 2);
      ap.theme_angle = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360);
      render();
      pushPreview();
    };
    ttDial.addEventListener("pointerdown", (ev) => {
      updateAngle(ev);
      const onMove = (mv) => updateAngle(mv);
      const onUp = () => {
        window.removeEventListener("pointermove", onMove);
        window.removeEventListener("pointerup", onUp);
        schedulePersist();
      };
      window.addEventListener("pointermove", onMove);
      window.addEventListener("pointerup", onUp);
    });
  }

  async function init() {
    buildSwatches();
    bind();
    const res = await VeinAPI.getState();
    state = res.state;
    if (state && state.settings && state.settings.appearance) {
      selectedStopIdx = Array.isArray(state.settings.appearance.theme_stops) && state.settings.appearance.theme_stops.length ? 0 : -1;
      render();
    }
  }

  init();
})();
