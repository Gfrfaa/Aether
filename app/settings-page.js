// What app/settings.js expects from the bar, for the Settings window
// (app/settings.html). There is no prompt, sheet or microphone here: those
// stay in the bar. A minimal host until the Windows renderer replaces it.
const $ = (id) => document.getElementById(id);
const panel = $("bar");
const input = { lang: "", focus() {} };
let prefs,
  settled = false,
  // The page asked for before the first data arrived.
  waiting = null;
const onWindows = () => prefs?.platform === "win32";
function setRoom() {}
function refresh() {}
function closeSheet() {}
function offer() {}
async function listenOnOpen() {}
function fail(error) {
  $("settings").querySelector(".problem")?.remove();
  $("settings").append(h("p.problem", { role: "alert" }, tr(reason(error))));
}
