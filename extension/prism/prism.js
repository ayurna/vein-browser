(function () {
  const statusEl = document.getElementById("prismStatus");
  const jobList = document.getElementById("jobList");
  const jobCount = document.getElementById("jobCount");
  const nativeList = document.getElementById("nativeList");

  function fmtBytes(n) {
    if (!n || n <= 0) return "0 B";
    const units = ["B", "KB", "MB", "GB"];
    let i = 0;
    let v = n;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
  }

  async function startJob(url, filename, segments) {
    try {
      const res = await fetch(`${VeinAPI.API_BASE}/api/prism/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url, filename, segments: Number(segments) || 8 })
      });
      const data = await res.json();
      if (data.ok) {
        statusEl.textContent = `STARTED ${data.job.filename} (${data.job.segments} STREAMS)`;
        refreshJobs();
      } else {
        statusEl.textContent = data.error || "FAILED TO START";
      }
    } catch {
      statusEl.textContent = "RUST CORE OFFLINE";
    }
  }

  async function cancelJob(id) {
    try {
      await fetch(`${VeinAPI.API_BASE}/api/prism/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id })
      });
      refreshJobs();
    } catch {}
  }

  async function refreshJobs() {
    try {
      const res = await fetch(`${VeinAPI.API_BASE}/api/prism/list`);
      const data = await res.json();
      const jobs = (data && data.jobs) || [];
      jobCount.textContent = String(jobs.length).padStart(2, "0");
      jobList.innerHTML = "";
      if (!jobs.length) {
        jobList.innerHTML = '<div class="v-glass empty-row">Paste a URL above to download across 4-16 parallel streams into Downloads.</div>';
        return;
      }
      jobs.forEach((j) => {
        const pct = j.total_bytes > 0 ? Math.min(100, Math.round((j.downloaded_bytes / j.total_bytes) * 100)) : (j.status === "completed" ? 100 : 8);
        const card = document.createElement("div");
        card.className = "v-glass job-card";
        card.innerHTML = `
          <div class="job-top">
            <div style="min-width:0;flex:1;">
              <div class="job-name">${j.filename}</div>
              <div class="job-url">${j.url}</div>
            </div>
            ${j.status === "downloading" || j.status === "probing" ? `<button class="v-btn" data-cancel="${j.id}">STOP</button>` : `<span class="v-eyebrow">${j.status.toUpperCase()}</span>`}
          </div>
          <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
          <div class="job-meta">
            <span>${fmtBytes(j.downloaded_bytes)} / ${j.total_bytes > 0 ? fmtBytes(j.total_bytes) : "--"} (${pct}%)</span>
            <span>${j.segments} streams · ${j.speed_bps > 0 ? fmtBytes(j.speed_bps) + "/s" : (j.error || j.status)}</span>
          </div>
        `;
        const stopBtn = card.querySelector("[data-cancel]");
        if (stopBtn) stopBtn.addEventListener("click", () => cancelJob(j.id));
        jobList.appendChild(card);
      });
    } catch {
      statusEl.textContent = "RUST CORE OFFLINE";
    }
  }

  async function refreshNativeDownloads() {
    nativeList.innerHTML = "";
    if (!browser.downloads) return;
    const items = await browser.downloads.search({ limit: 12, orderBy: ["-startTime"] });
    if (!items.length) {
      nativeList.innerHTML = '<div class="v-glass empty-row">No recent browser downloads.</div>';
      return;
    }
    items.forEach((d) => {
      const card = document.createElement("div");
      card.className = "v-glass job-card";
      const name = (d.filename || d.url || "download").split(/[\\/]/).pop();
      card.innerHTML = `
        <div class="job-top">
          <div style="min-width:0;flex:1;">
            <div class="job-name">${name}</div>
            <div class="job-url">${d.url || ""}</div>
          </div>
          ${/^https?:/.test(d.url || "") ? `<button class="v-btn" data-accel="1">PRISM 8X</button>` : ""}
        </div>
        <div class="job-meta">
          <span>${fmtBytes(d.bytesReceived)} / ${d.totalBytes > 0 ? fmtBytes(d.totalBytes) : "--"}</span>
          <span>${(d.state || "").toUpperCase()}</span>
        </div>
      `;
      const acc = card.querySelector("[data-accel]");
      if (acc) acc.addEventListener("click", () => startJob(d.url, name, 8));
      nativeList.appendChild(card);
    });
  }

  async function init() {
    const res = await VeinAPI.getState();
    if (res.state && res.state.settings) {
      VeinAPI.applyTheme(res.state.settings.appearance);
      document.body.classList.toggle("mode-light", res.state.settings.appearance.theme_preset === "paper-light");
    }

    document.getElementById("prismForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const url = document.getElementById("dlUrl").value.trim();
      const name = document.getElementById("dlName").value.trim();
      const segs = document.getElementById("dlSegs").value;
      if (!url) return;
      startJob(url, name || undefined, segs);
      document.getElementById("dlUrl").value = "";
      document.getElementById("dlName").value = "";
    });

    document.getElementById("btnNativeDl").addEventListener("click", () => {
      browser.tabs.create({ url: "about:downloads" });
    });
    document.getElementById("btnSettings").addEventListener("click", () => {
      browser.tabs.create({ url: browser.runtime.getURL("settings/index.html") });
    });
    document.getElementById("btnRefreshNative").addEventListener("click", refreshNativeDownloads);

    refreshJobs();
    refreshNativeDownloads();
    setInterval(refreshJobs, 900);
  }

  init();
})();
