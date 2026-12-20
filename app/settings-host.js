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
// Electron reports window bounds and work areas in device-independent pixels.
const minimum = ({ width, height }) => ({
  minWidth: Math.min(360, width),
  minHeight: Math.min(420, height),
});
// How much of the window must stay on a display to count as reachable: its
// title bar, so it can still be dragged and closed.
const reach = 48;

// When a window straddles displays, use the one with most of its title
// bar, even if the primary display appears first in Electron's list.
function titleArea(win, displays) {
  let best = 0;
  let area;
  for (const display of displays) {
    const work = display.workArea ?? display.bounds;
    const width =
      Math.min(win.x + win.width, work.x + work.width) -
      Math.max(win.x, work.x);
    const height =
      Math.min(win.y + reach, work.y + work.height) - Math.max(win.y, work.y);
    if (width >= reach && width * height > best) {
      best = width * height;
      area = work;
    }
  }
  return area;
}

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
    this.returnTo = returnTo;
    this.page = pages.includes(page) ? page : "main";
    if (this.active) {
      this.send("open", this.page);
      if (this.window.isMinimized()) this.window.restore();
      this.fit();
      this.window.show();
      this.window.focus();
      return this.window;
    }
    const bounds = this.bounds();
    const win = (this.window = this.create({
      ...bounds,
      ...minimum(bounds),
      show: false,
      title: "Aether Settings",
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
    const area = titleArea(now, this.screen.getAllDisplays());
    const target = area ?? this.bounds();
    const { minWidth, minHeight } = minimum(target);
    const [oldWidth, oldHeight] = this.window.getMinimumSize();
    // Lower the minimum before resizing or Windows clamps the new bounds.
    if (oldWidth !== minWidth || oldHeight !== minHeight)
      this.window.setMinimumSize(minWidth, minHeight);
    if (!area) {
      this.window.setBounds(target);
      return;
    }
    // Preserve a reachable window the person positioned, unless the display
    // can no longer fit its size or the usual minimum has just come back.
    const width = Math.max(minWidth, Math.min(now.width, area.width));
    const height = Math.max(minHeight, Math.min(now.height, area.height));
    if (width === now.width && height === now.height) return;
    this.window.setBounds({
      width,
      height,
      x: Math.max(area.x, Math.min(now.x, area.x + area.width - width)),
      y: Math.max(area.y, Math.min(now.y, area.y + area.height - height)),
    });
  }
}

module.exports = { SettingsWindow, pages, calls, size };
