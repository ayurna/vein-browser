(function () {
  const grid = document.getElementById("panesGrid");
  const params = new URLSearchParams(location.search);
  const defaults = [
    params.get("left") || "https://en.wikipedia.org/wiki/Rust_(programming_language)",
    params.get("right") || "https://en.wikipedia.org/wiki/Gecko_(software)",
    "https://doc.rust-lang.org/std/",
    "https://developer.mozilla.org/en-US/"
  ];

  function createPane(initialUrl) {
    const pane = document.createElement("div");
    pane.className = "pane";
    pane.innerHTML = `
      <form class="pane-bar">
        <input class="pane-url" type="text" value="${initialUrl}">
        <button class="v-btn pane-btn" type="submit">GO</button>
        <button class="v-btn pane-btn" type="button" data-open="1">TAB</button>
      </form>
      <iframe src="${initialUrl}" sandbox="allow-scripts allow-same-origin allow-forms allow-popups"></iframe>
    `;
    const form = pane.querySelector("form");
    const input = pane.querySelector(".pane-url");
    const frame = pane.querySelector("iframe");
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const target = VeinAPI.searchUrl(input.value.trim(), "duckduckgo");
      input.value = target;
      frame.src = target;
    });
    pane.querySelector("[data-open]").addEventListener("click", () => {
      browser.tabs.create({ url: input.value.trim() || frame.src });
    });
    return pane;
  }

  function makeSplitter(leftPane, rightPane) {
    const bar = document.createElement("div");
    bar.className = "split-drag";
    bar.addEventListener("mousedown", (e) => {
      e.preventDefault();
      bar.classList.add("active");
      const startX = e.clientX;
      const lw = leftPane.getBoundingClientRect().width;
      const rw = rightPane.getBoundingClientRect().width;
      const total = lw + rw;
      grid.querySelectorAll("iframe").forEach((f) => { f.style.pointerEvents = "none"; });

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const newL = Math.max(160, Math.min(total - 160, lw + dx));
        const newR = total - newL;
        leftPane.style.flex = `0 0 ${newL}px`;
        rightPane.style.flex = `0 0 ${newR}px`;
      };

      const onUp = () => {
        bar.classList.remove("active");
        grid.querySelectorAll("iframe").forEach((f) => { f.style.pointerEvents = ""; });
        window.removeEventListener("mousemove", onMove);
        window.removeEventListener("mouseup", onUp);
      };

      window.addEventListener("mousemove", onMove);
      window.addEventListener("mouseup", onUp);
    });
    return bar;
  }

  function render(count) {
    grid.className = `panes layout-${count}`;
    grid.innerHTML = "";
    const created = [];
    for (let i = 0; i < count; i++) {
      const p = createPane(defaults[i] || "https://en.wikipedia.org");
      created.push(p);
      grid.appendChild(p);
      if (count !== 4 && i < count - 1) {
        const placeholder = document.createElement("div");
        grid.appendChild(placeholder);
      }
    }
    if (count !== 4) {
      grid.innerHTML = "";
      created.forEach((p, idx) => {
        grid.appendChild(p);
        if (idx < created.length - 1) {
          grid.appendChild(makeSplitter(p, created[idx + 1]));
        }
      });
    }
  }

  document.querySelectorAll(".layout-btns .v-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".layout-btns .v-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      render(Number(btn.dataset.layout));
    });
  });

  render(2);
  VeinAPI.getState().then((res) => {
    if (res.state && res.state.settings) {
      VeinAPI.applyTheme(res.state.settings.appearance);
    }
  });
})();
