// The dedicated Settings window on Windows (Phase 2D, `pill-settings`). It
// shows the same pages and makes the same calls as Settings inside the bar,
// and nothing more: it can't listen, start or stop a task, capture the screen
// or answer a question. The main process owns the window; the page only shows
// things and reports what was pressed (app/settings-preload.js).
//
// One window at most. Opening it again brings it forward on the page asked
// for. Closing it hands the keyboard back to the bar when the bar was open
// with a draft in it. A display that goes away never strands it off screen.
const path = require("node:path");
const { fromWindow } = require("./ipc-guard");

// The pages of app/settings.js, by id.
const pages = Object.freeze([
  "main",
  "ai",
  "models",
  "switch",
  "claude",
  "voice",
  "language",
  "ask",
  "access",
  "shortcut",
  "talk",
  "more",
  "commands",
  "instructions",
  "updates",
  "data",
  "setup",
]);
// The calls the Settings pages make. The bar's "voice" is not one of them:
// Settings never starts listening.
const calls = Object.freeze([
  "settings",
  "set",
  "connect",
  "models",
  "permissions",
  "testAccess",
  "shortcut",
  "startAtLogin",
  "checkUpdates",
  "openLink",
  "openSetup",
  "intelligence",
  "connectClaude",
  "disconnectClaude",
  "cancelClaudeLogin",
  "setupItems",
]);
const size = Object.freeze({ width: 440, height: 640 });
// How much of the window must stay on a display to count as reachable: its
// title bar, so it can still be dragged and closed.
const reach = 48;

const overlap = (a, b) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) >= reach &&
  Math.min(a.y + reach, b.y + b.height) - Math.max(a.y, b.y) > 0;

class SettingsWindow {
  // create(options): a new BrowserWindow. screen: Electron's screen. prefs():
  // the Settings data (main.js settings()). closed(): after the window has
  // gone. dir: where settings.html and its preload are.
  // ipcMain: where the page's own close arrives.
  constructor({
    create,
    ipcMain,
    screen,
    prefs,
    closed,
    dir = __dirname,
  } = {}) {
    Object.assign(this, { create, screen, prefs, closed, dir });
    this.window = null;
    this.page = "main";
    this.returnTo = null;
    ipcMain?.on("settings:close", (event) => {
      if (this.owns(event)) this.close();
    });
  }
  get active() {
    return !!this.window && !this.window.isDestroyed();
  }
  // Only the window's own top frame, never a frame inside it or another
  // window.
  owns(event) {
    return this.active && fromWindow(event, this.window);
  }
  focused() {
    return this.active && this.window.isFocused();
  }
  send(name, data) {
    if (this.active) this.window.webContents.send("ui", name, data);
  }
  // Where a new window goes: the middle of the primary display's work area,
  // never larger than it.
  bounds() {
    const display = this.screen.getPrimaryDisplay();
    const workArea = display.workArea ?? display.bounds;
    const width = Math.min(size.width, workArea.width);
    const height = Math.min(size.height, workArea.height);
    return {
      width,
      height,
      x: Math.round(workArea.x + (workArea.width - width) / 2),
      y: Math.round(workArea.y + (workArea.height - height) / 2),
    };
  }
  open(page = "main", { returnTo = null } = {}) {
    this.page = pages.includes(page) ? page : "main";
    if (this.active) {
      this.send("open", this.page);
      this.fit();
      if (this.window.isMinimized()) this.window.restore();
      this.window.show();
      this.window.focus();
      return this.window;
    }
    this.returnTo = returnTo;
    const win = (this.window = this.create({
      ...this.bounds(),
      minWidth: 360,
      minHeight: 420,
      show: false,
      title: "SkyFall Settings",
      // The colour of smoke-solid (design/tokens.json), so nothing flashes white
      // before the page draws.
      backgroundColor: "#20242d",
      autoHideMenuBar: true,
      maximizable: false,
      fullscreenable: false,
      webPreferences: {
        preload: path.join(this.dir, "settings-preload.js"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
      },
    }));
    win.removeMenu?.();
    const { webContents } = win;
    webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    webContents.on("will-navigate", (event) => event.preventDefault());
    webContents.on("will-attach-webview", (event) => event.preventDefault());
    // Each load, the first one and any reload, starts with what it needs.
    webContents.on("did-finish-load", () => {
      if (win !== this.window) return;
      this.send("prefs", this.prefs());
      this.send("open", this.page);
    });
    win.once("ready-to-show", () => {
      if (win.isDestroyed() || win !== this.window) return;
      win.show();
      win.focus();
    });
    win.on("closed", () => {
      if (win !== this.window) return;
      this.window = null;
      const back = this.returnTo;
      this.returnTo = null;
      this.closed?.();
      if (back && !back.isDestroyed() && back.isVisible()) back.focus();
    });
    win.loadFile(path.join(this.dir, "settings.html"));
    return win;
  }
  // The person's close (the page's Close or the window's own) lets the page
  // keep what isn't saved. Quitting doesn't wait for it, and gives the
  // keyboard back to nobody.
  close({ quitting = false } = {}) {
    if (!this.active) return;
    if (quitting) {
      this.returnTo = null;
      this.window.destroy();
    } else this.window.close();
  }
  // After a display change: a window that is no longer reachable on any
  // display moves to the middle of the primary one.
  fit() {
    if (!this.active) return;
    const now = this.window.getBounds();
    const areas = this.screen
      .getAllDisplays()
      .map((d) => d.workArea ?? d.bounds);
    if (areas.some((area) => overlap(now, area))) return;
    this.window.setBounds(this.bounds());
  }
}

module.exports = { SettingsWindow, pages, calls, size };
