// Runs after app/settings.js. In its own window Settings closes only when the
// person closes it, never because the window lost focus.
window.removeEventListener("blur", leaveSettings);
function closeSettings() {
  if (recording) sky.invoke("shortcut", "cancel");
  stopRecording();
  sky.send("close");
}
sky.on("ui", (name, data) => {
  if (name === "prefs") {
    applyPrefs(data);
    if (waiting) openSettings(waiting);
    waiting = null;
  }
  if (name === "open") {
    if (prefs) openSettings(data);
    else waiting = data;
  }
});
