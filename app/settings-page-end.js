// The native host sends preferences and a page on each load. Reopening
// sends only a page. Do not start the bar's voice or warm-up sequence.
let requestedPage;
sky.on("ui", (name, data) => {
  if (name === "prefs") {
    if (!prefs) {
      setPlatform(data.platform);
      setUiLanguage(data.locale);
      document.title = "SkyFall · " + tr("Settings");
    }
    applyPrefs(data);
    if (requestedPage !== undefined) {
      openSettings(requestedPage);
      requestedPage = undefined;
    }
  } else if (name === "open") {
    if (prefs) openSettings(data);
    else requestedPage = data;
  }
});
window.addEventListener("keydown", (event) => {
  if (event.key !== "Escape" || event.isComposing || event.defaultPrevented)
    return;
  event.preventDefault();
  settingsBack();
});
window.addEventListener("beforeunload", (event) => {
  if (keepEditing()) {
    event.preventDefault();
    event.returnValue = false;
    return;
  }
  if (recording || shortcutPending) cancelShortcut();
});
