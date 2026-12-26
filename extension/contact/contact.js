(function () {
  async function init() {
    const res = await VeinAPI.getState();
    if (res && res.state && res.state.settings && res.state.settings.appearance) {
      VeinAPI.applyTheme(res.state.settings.appearance);
    }
    const copyBtn = document.getElementById("btnCopyEmail");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText("inquiry@expel.lol");
          copyBtn.textContent = "COPIED";
          setTimeout(() => { copyBtn.textContent = "COPY EMAIL"; }, 1200);
        } catch {}
      });
    }
  }
  init();
})();
