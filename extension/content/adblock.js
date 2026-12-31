(function () {
  const COSMETIC_ID = "vein-adblock-cosmetic";
  const SELECTORS = [
    "ins.adsbygoogle",
    "[id^='google_ads_']",
    "[id^='div-gpt-ad']",
    ".adsbygoogle",
    ".ad-banner",
    ".ad-container",
    ".ad-wrapper",
    ".ad-slot",
    ".ad-box",
    ".ad-unit",
    ".advertisement",
    ".sponsored-ad",
    ".native-ad",
    ".taboola-widget",
    "#taboola-below-article-thumbnails",
    ".outbrain-widget",
    ".OUTBRAIN",
    "[data-ad-slot]",
    "[data-ad-unit]",
    "[data-testid='ad-slot']",
    "iframe[src*='doubleclick.net']",
    "iframe[src*='googlesyndication.com']",
    "iframe[src*='amazon-adsystem.com']",
    "iframe[src*='taboola.com']",
    "iframe[src*='outbrain.com']",
    "iframe[src*='criteo.com']",
    "iframe[src*='exoclick.com']",
    "iframe[src*='popads.net']",
    "ytd-ad-slot-renderer",
    "ytd-display-ad-renderer",
    "ytd-promoted-sparkles-web-renderer",
    "ytd-in-feed-ad-layout-renderer",
    "ytd-banner-promo-renderer",
    "ytd-player-legacy-desktop-watch-ads-renderer",
    "#masthead-ad",
    "#player-ads",
    ".ytp-ad-overlay-container",
    ".ytp-ad-message-container",
    ".video-ads.ytp-ad-module",
    "ytd-promoted-video-renderer",
    "ytd-compact-promoted-video-renderer",
    "ytd-rich-item-renderer:has(ytd-ad-slot-renderer)",
    "ytd-merch-shelf-renderer",
    "ytd-engagement-panel-section-list-renderer[target-id='engagement-panel-ads']",
    "ytm-promoted-sparkles-web-renderer",
    ".ytd-mealbar-promo-renderer",
    "#companion",
    "[data-testid='billboard-ad']",
    "[data-testid='sponsored-playlist-card']",
    "[data-testid='hpto-parent-container']",
    "[data-testid='ad-leaderboard']",
    ".sponsor-container",
    ".ad-slot-container",
    ".npv-ad",
    "a[href*='spotify.com/ad-click']"
  ];

  let ytTimer = null;

  function hostAllowed(list) {
    const host = (location.hostname || "").toLowerCase();
    if (!host || !Array.isArray(list)) return false;
    return list.some((entry) => {
      const d = String(entry || "").trim().toLowerCase().replace(/^www\./, "");
      return d && (host === d || host.endsWith("." + d));
    });
  }

  function removeCosmetic() {
    const el = document.getElementById(COSMETIC_ID);
    if (el) el.remove();
    if (ytTimer) {
      clearInterval(ytTimer);
      ytTimer = null;
    }
  }

  function injectCosmetic() {
    if (document.getElementById(COSMETIC_ID)) return;
    const style = document.createElement("style");
    style.id = COSMETIC_ID;
    style.textContent = SELECTORS.join(",") + "{display:none!important;visibility:hidden!important;height:0!important;min-height:0!important;overflow:hidden!important;}";
    (document.head || document.documentElement).appendChild(style);

    const host = (location.hostname || "").toLowerCase();
    if ((host === "www.youtube.com" || host === "youtube.com" || host === "m.youtube.com") && !ytTimer) {
      ytTimer = setInterval(() => {
        const player = document.querySelector(".html5-video-player");
        if (!player || !player.classList.contains("ad-showing")) return;
        const skipBtn = document.querySelector(".ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern");
        if (skipBtn) skipBtn.click();
        const video = player.querySelector("video");
        if (video && Number.isFinite(video.duration) && video.duration > 0) {
          video.muted = true;
          video.currentTime = video.duration;
        }
      }, 450);
    }
  }

  function applyState(enabled, allowlist) {
    if (!enabled || hostAllowed(allowlist)) {
      removeCosmetic();
    } else {
      injectCosmetic();
    }
  }

  try {
    browser.storage.local.get(["veinAdblockEnabled", "veinAdblockAllowlist"]).then((data) => {
      const enabled = !data || data.veinAdblockEnabled !== false;
      const allowlist = (data && data.veinAdblockAllowlist) || [];
      applyState(enabled, allowlist);
    }).catch(() => {});
  } catch {}

  try {
    browser.runtime.onMessage.addListener((msg) => {
      if (msg && msg.type === "vein:adblock-changed") {
        applyState(msg.enabled !== false, msg.allowlist || []);
      }
    });
  } catch {}
})();
