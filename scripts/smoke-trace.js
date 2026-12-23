// What happened to the windows, the app's focus and the global shortcuts while
// the smoke test ran. Printed only when a wait times out, so a failure on a
// hosted Mac or Windows machine says why the next time CI runs. It records
// names, results and timings, never what anyone typed, said or saw.
const { app, BrowserWindow, globalShortcut } = require("electron");
const path = require("node:path");

const start = performance.now();
const events = [];
// Shortcuts are kept apart, so those taken at start-up are still printed
// after a long run.
const keys = [];
const note = (...parts) => {
  const line = Math.round(performance.now() - start) + "ms " + parts.join(" ");
  const list = parts[0] === "shortcut" ? keys : events;
  list.push(line);
  // The first shortcuts stay: they are the ones taken at start-up.
  if (list.length > 400) list.splice(list === keys ? 20 : 0, 1);
};
const name = (win) => {
  try {
    if (win.isDestroyed()) return "a closed window";
    const url = win.webContents.getURL();
    return url ? path.basename(new URL(url).pathname) : "window " + win.id;
  } catch {
    return "window " + win.id;
  }
};

// The app's own global shortcuts, with whether the system accepted them.
for (const method of ["register", "unregister", "unregisterAll"]) {
  const real = globalShortcut[method].bind(globalShortcut);
  globalShortcut[method] = (...args) => {
    let result;
    try {
      result = real(...args);
    } catch (error) {
      note("shortcut", method, args[0] ?? "", "threw", error.message);
      throw error;
    }
    // Escape comes and goes with every task. Only a refusal is worth noting.
    if (args[0] !== "Escape" || result === false)
      note("shortcut", method, args[0] ?? "", "→", String(result));
    return result;
  };
}
for (const event of ["activate", "did-become-active", "did-resign-active"])
  app.on(event, () => note("app", event));
app.on("browser-window-created", (_, win) => {
  note("created", "window " + win.id);
  const page = win.webContents;
  page.once("did-start-loading", () => note(name(win), "loading"));
  page.once("did-finish-load", () => note(name(win), "loaded"));
  page.on("did-fail-load", (event, code) => note(name(win), "failed", code));
  page.on("render-process-gone", (event, { reason }) =>
    note(name(win), "process gone", reason),
  );
  for (const event of ["ready-to-show", "show", "hide", "focus", "blur"])
    win.on(event, () => note(name(win), event));
  win.once("closed", () => note("window " + win.id, "closed"));
});

// The names of the messages the bar receives, not their contents.
function watchBar(bar) {
  const send = bar.webContents.send.bind(bar.webContents);
  bar.webContents.send = (channel, ...args) => {
    note("bar ←", channel, channel === "ui" ? String(args[0]) : "");
    return send(channel, ...args);
  };
}

async function dump(bar) {
  const lines = [
    "Global shortcuts, oldest first:",
    ...keys.slice(0, 20),
    ...(keys.length > 40 ? ["…"] : []),
    ...keys.slice(Math.max(20, keys.length - 20)),
    "What the smoke test saw, oldest first:",
    ...events.slice(-80),
  ];
  lines.push("Windows now:");
  for (const win of BrowserWindow.getAllWindows()) {
    if (win.isDestroyed()) continue;
    lines.push(
      `  ${name(win)}: visible ${win.isVisible()}, focused ${win.isFocused()}, loading ${win.webContents.isLoading()}`,
    );
  }
  if (bar && !bar.isDestroyed())
    try {
      lines.push(
        "Bar: " +
          (await bar.webContents.executeJavaScript(
            'JSON.stringify({ mode, page, settings: !$("settings").hidden, sheet: $("sheet").dataset.kind || "", focused: document.hasFocus() })',
            true,
          )),
      );
    } catch (error) {
      lines.push("Bar: " + error.message);
    }
  return lines.join("\n");
}

module.exports = { note, watchBar, dump };
