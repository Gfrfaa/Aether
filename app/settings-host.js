// The dedicated Settings window on Windows (Phase 2D, `pill-settings`). It
// shows the same pages and makes the same calls as Settings inside the bar,
// and nothing more: it can't listen, start or stop a task, capture the screen
// or answer a question. The main process owns the window; the page only shows
// things and reports what was pressed (app/settings-preload.js).
//
// One window at most. Opening it again brings it forward on the page asked
// for. Closing it hands the keyboard back to the bar when the bar was open
// with a draft in it. A display that goes away never strands it off screen.
const os = require("node:os");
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
  "ask",
  "access",
  "shortcut",
  "talk",
  // The name of a page that is gone: it opens where its rows went (SET-9).
  "more",
  "commands",
  "instructions",
  "updates",
  "data",
  "setup",
  "permissions",
  "start",
  "keys",
  "privacy",
  "servers",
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
  // Opens the card of meeting help. It starts nothing (MEET-1).
  "openMeeting",
]);
const size = Object.freeze({ width: 440, height: 640 });
// The height of the page's own title bar (.tbar in app/bar.css). Windows draws
// its three buttons over it.
const titleBar = 38;
// The colour of smoke-solid (design/tokens.json), behind the page wherever
// there is no blur, so nothing flashes white before the page draws.
const solid = "#20242d";
// Windows' own blur (SET-10): Windows 11 22H2 and later, and only while
// Windows is dark, because its light blur is too bright for white words.
// Windows stops it by itself when another window is in front or transparency
// is off. The page has the same tint over either.
const blurs = (theme, release = os.release()) =>
  Number(release.split(".")[2]) >= 22621 &&
  theme?.shouldUseDarkColors === true &&
  !theme.shouldUseHighContrastColors;
// Windows' three buttons: clear over the page, or solid in high contrast, where
// the page has the person's own colours.
const buttons = (theme) => ({
  color: theme?.shouldUseHighContrastColors ? solid : "#00000000",
  symbolColor: "#ffffff",
  height: titleBar,
});
// How much of the window must stay on a display to count as reachable: its
// title bar, so it can still be dragged and closed.
const reach = 48;

// Settings keeps this far from the bar, which stays above every window.
const gap = 7;
const least = Object.freeze({ width: 360, height: 420 });

const overlap = (a, b) =>
  Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x) >= reach &&
  Math.min(a.y + reach, b.y + b.height) - Math.max(a.y, b.y) > 0;

const crosses = (a, b) =>
  a.x < b.x + b.width &&
  b.x < a.x + a.width &&
  a.y < b.y + b.height &&
  b.y < a.y + a.height;
// The middle of `area`, never larger than it.
function middle(area) {
  const width = Math.min(size.width, area.width);
  const height = Math.min(size.height, area.height);
  return {
    width,
    height,
    x: Math.round(area.x + (area.width - width) / 2),
    y: Math.round(area.y + (area.height - height) / 2),
  };
}

class SettingsWindow {
  // create(options): a new BrowserWindow. screen: Electron's screen. prefs():
  // the Settings data (main.js settings()). bar(): where the bar or the orb is,
  // or nothing while it is hidden. closed(): after the window has gone. dir: where settings.html and its preload are.
  // ipcMain: where the page's own close arrives. theme: Electron's
  // nativeTheme. release: this Windows, for the tests.
  constructor({
    create,
    ipcMain,
    screen,
    prefs,
    bar,
    closed,
    theme,
    release,
    dir = __dirname,
  } = {}) {
    Object.assign(this, { create, screen, prefs, bar, closed });
    Object.assign(this, { theme, release, dir });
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
  guard(on) {
    if (this.guarded === on) return;
    this.guarded = on;
    if (this.active) this.window.setContentProtection(on);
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
  // Where a new window goes: the middle of the primary display's work area.
  // Where the bar would cover it, the middle of the room under the bar, above
  // it or beside it, whichever comes first that is large enough.
  bounds() {
    const display = this.screen.getPrimaryDisplay();
    const area = display.workArea ?? display.bounds;
    const centered = middle(area);
    const bar = this.bar?.();
    if (!bar || !crosses(centered, bar)) return centered;
    const right = bar.x + bar.width + gap;
    const under = bar.y + bar.height + gap;
    const room = [
      { ...area, y: under, height: area.y + area.height - under },
      { ...area, height: bar.y - gap - area.y },
      { ...area, x: right, width: area.x + area.width - right },
      { ...area, width: bar.x - gap - area.x },
    ].find((r) => r.width >= least.width && r.height >= least.height);
    return room ? middle(room) : centered;
  }
  open(page = "main", { returnTo = null } = {}) {
    this.page = pages.includes(page) ? page : "main";
    if (this.active) {
      this.send("open", this.page);
      this.fit();
      if (this.window.isMinimized()) this.window.restore();
      // Its title bar went under the bar since.
      const bar = this.bar?.();
      const now = this.window.getBounds();
      if (bar && crosses({ ...now, height: titleBar }, bar))
        this.window.setBounds(this.bounds());
      this.window.show();
      this.window.focus();
      return this.window;
    }
    this.returnTo = returnTo;
    const blurred = blurs(this.theme, this.release);
    const win = (this.window = this.create({
      ...this.bounds(),
      minWidth: least.width,
      minHeight: least.height,
      show: false,
      title: "Aether Settings",
      icon: path.join(this.dir, "../assets/icon.png"),
      backgroundColor: blurred ? "#00000000" : solid,
      backgroundMaterial: blurred ? "acrylic" : "none",
      titleBarStyle: "hidden",
      titleBarOverlay: buttons(this.theme),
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
    if (this.guarded) win.setContentProtection(true);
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
    // Windows turned light, dark or to high contrast while the window is open.
    const themed = () => {
      if (win.isDestroyed()) return;
      const on = blurs(this.theme, this.release);
      win.setBackgroundMaterial(on ? "acrylic" : "none");
      win.setBackgroundColor(on ? "#00000000" : solid);
      win.setTitleBarOverlay(buttons(this.theme));
    };
    this.theme?.on("updated", themed);
    win.on("closed", () => {
      this.theme?.off("updated", themed);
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

module.exports = {
  SettingsWindow,
  pages,
  calls,
  size,
  // The chat window has the same frame (app/chat-host.js).
  blurs,
  buttons,
  overlap,
  solid,
};
