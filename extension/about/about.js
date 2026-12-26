(function () {
  async function init() {
    const res = await VeinAPI.getState();
    if (res && res.state && res.state.settings && res.state.settings.appearance) {
      VeinAPI.applyTheme(res.state.settings.appearance);
    }
  }
  init();
})();
