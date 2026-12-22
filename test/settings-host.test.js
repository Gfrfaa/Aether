// Phase 2D: the dedicated Settings window on Windows (app/settings-host.js),
// its preload and its wiring in main.js. Fake windows, fake drivers, no
// Electron and no AI.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { EventEmitter } = require("node:events");
const { SettingsWindow, calls, pages } = require("../app/settings-host");
const {
  loadMain,
  on,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");

const primary = {
  bounds: { x: 0, y: 0, width: 1000, height: 800 },
  workArea: { x: 0, y: 0, width: 1000, height: 760 },
};
function fakeScreen(displays = [primary]) {
  return {
    displays,
    getPrimaryDisplay() {
      return this.displays[0];
    },
    getAllDisplays() {
      return this.displays;
    },
  };
}
// A BrowserWindow with only what the Settings window uses.
function windows() {
  const made = [];
  const create = (options) => {
    const mainFrame = { name: "top" };
    const win = Object.assign(new EventEmitter(), {
      options,
      bounds: { x: options.x, y: options.y, width: 440, height: 640 },
      destroyed: false,
      focused: false,
      minimized: false,
      shown: 0,
      focuses: 0,
      restores: 0,
      loaded: null,
      sent: [],
      openHandler: null,
      isDestroyed: () => win.destroyed,
      isFocused: () => win.focused,
      isMinimized: () => win.minimized,
      isVisible: () => win.shown > 0,
      getBounds: () => ({ ...win.bounds }),
      setBounds: (b) => (win.bounds = { ...b }),
      show: () => win.shown++,
      focus: () => {
        win.focuses++;
        win.focused = true;
      },
      restore: () => {
        win.restores++;
        win.minimized = false;
      },
      removeMenu() {},
      loadFile: (file) => (win.loaded = file),
      close() {
        win.emit("close");
        win.destroy();
      },
      destroy() {
        if (win.destroyed) return;
        win.destroyed = true;
        win.emit("closed");
      },
    });
    win.webContents = Object.assign(new EventEmitter(), {
      mainFrame,
      send: (...args) => win.sent.push(args),
      setWindowOpenHandler: (fn) => (win.openHandler = fn),
    });
    made.push(win);
    return win;
  };
  return { made, create };
}
function host(extra = {}) {
  const fake = windows();
  const screen = fakeScreen();
  let closed = 0;
  const settings = new SettingsWindow({
    create: fake.create,
    screen,
    prefs: () => ({ platform: "win32", sample: true }),
    closed: () => closed++,
    dir: "/app",
    ...extra,
  });
  return { settings, fake, screen, closed: () => closed };
}
const fromWin = (win, frame = win.webContents.mainFrame) => ({
  sender: win.webContents,
  senderFrame: frame,
});

test("Settings opens one sandboxed window with its own preload", () => {
  const { settings, fake } = host();
  settings.open();
  assert.equal(fake.made.length, 1);
  const [win] = fake.made;
  const prefs = win.options.webPreferences;
  assert.equal(prefs.sandbox, true);
  assert.equal(prefs.contextIsolation, true);
  assert.equal(prefs.nodeIntegration, false);
  assert.equal(prefs.preload, path.join("/app", "settings-preload.js"));
  assert.equal(win.loaded, path.join("/app", "settings.html"));
  assert.equal(win.options.show, false);
  // New windows and navigation are refused.
  assert.deepEqual(win.openHandler(), { action: "deny" });
  let prevented = 0;
  win.webContents.emit("will-navigate", { preventDefault: () => prevented++ });
  win.webContents.emit("will-attach-webview", {
    preventDefault: () => prevented++,
  });
  assert.equal(prevented, 2);
  win.emit("ready-to-show");
  assert.equal(win.shown, 1);
  assert.equal(win.focuses, 1);
});

test("opening Settings again reuses the window, on the page asked for", () => {
  const { settings, fake } = host();
  settings.open("main");
  const [win] = fake.made;
  win.minimized = true;
  settings.open("voice");
  settings.open("shortcut");
  assert.equal(fake.made.length, 1);
  assert.equal(win.restores, 1);
  assert.deepEqual(
    win.sent.filter(([, name]) => name === "open"),
    [
      ["ui", "open", "voice"],
      ["ui", "open", "shortcut"],
    ],
  );
  // A page that doesn't exist opens the first one.
  settings.open("../../etc");
  assert.deepEqual(win.sent.at(-1), ["ui", "open", "main"]);
});

test("each load of the page gets the data and the page to open", () => {
  const { settings, fake } = host();
  settings.open("ai");
  const [win] = fake.made;
  win.webContents.emit("did-finish-load");
  // A reload: everything again.
  win.webContents.emit("did-finish-load");
  assert.deepEqual(win.sent, [
    ["ui", "prefs", { platform: "win32", sample: true }],
    ["ui", "open", "ai"],
    ["ui", "prefs", { platform: "win32", sample: true }],
    ["ui", "open", "ai"],
  ]);
});

test("only the Settings window's own top frame counts as it", () => {
  const { settings, fake } = host();
  assert.equal(settings.owns(null), false);
  settings.open();
  const [win] = fake.made;
  const other = fake.create({ x: 0, y: 0 });
  assert.equal(settings.owns(fromWin(win)), true);
  assert.equal(settings.owns(fromWin(win, { name: "inner" })), false);
  assert.equal(settings.owns(fromWin(other)), false);
  assert.equal(
    settings.owns({ sender: win.webContents, senderFrame: undefined }),
    false,
  );
  win.close();
  assert.equal(settings.owns(fromWin(win)), false);
});

test("closing hands the keyboard back to an open bar, and only then", () => {
  const { settings, fake, closed } = host();
  let barFocus = 0;
  const bar = {
    isDestroyed: () => false,
    isVisible: () => true,
    focus: () => barFocus++,
  };
  settings.open("main", { returnTo: bar });
  fake.made[0].close();
  assert.equal(barFocus, 1);
  assert.equal(closed(), 1);
  assert.equal(settings.active, false);
  // A hidden bar isn't brought back.
  settings.open("main", { returnTo: { ...bar, isVisible: () => false } });
  fake.made[1].close();
  assert.equal(barFocus, 1);
  // Opening after a close makes a new window.
  assert.equal(fake.made.length, 2);
});

test("quitting closes Settings at once and focuses nothing", () => {
  const { settings, fake } = host();
  let barFocus = 0;
  const bar = {
    isDestroyed: () => false,
    isVisible: () => true,
    focus: () => barFocus++,
  };
  settings.open("main", { returnTo: bar });
  let asked = 0;
  fake.made[0].on("close", () => asked++);
  settings.close({ quitting: true });
  assert.equal(fake.made[0].destroyed, true);
  assert.equal(asked, 0, "quit doesn't wait for the page");
  assert.equal(barFocus, 0);
  // Closing again, or with no window, is harmless.
  settings.close();
  settings.close({ quitting: true });
});

test("a Settings window on a display that went away comes back", () => {
  const { settings, fake, screen } = host();
  const second = {
    bounds: { x: 1000, y: 0, width: 1920, height: 1080 },
    workArea: { x: 1000, y: 0, width: 1920, height: 1040 },
  };
  screen.displays = [primary, second];
  settings.open();
  const [win] = fake.made;
  win.bounds = { x: 1800, y: 200, width: 440, height: 640 };
  settings.fit();
  assert.equal(win.bounds.x, 1800, "still on a display");
  screen.displays = [primary];
  settings.fit();
  assert.deepEqual(win.bounds, { x: 280, y: 60, width: 440, height: 640 });
  // Only its title bar left on a display still counts as reachable.
  win.bounds = { x: 900, y: 700, width: 440, height: 640 };
  settings.fit();
  assert.equal(win.bounds.x, 900);
  win.bounds = { x: 980, y: 700, width: 440, height: 640 };
  settings.fit();
  assert.equal(win.bounds.x, 280);
});

test("a small display never gets a window larger than its work area", () => {
  const { settings, fake, screen } = host();
  screen.displays = [
    {
      bounds: { x: 0, y: 0, width: 800, height: 500 },
      workArea: { x: 0, y: 0, width: 800, height: 460 },
    },
  ];
  settings.open();
  const { options } = fake.made[0];
  assert.ok(options.height <= 460 && options.width <= 800);
  assert.ok(options.y >= 0);
});

// SET-10: Windows' own blur, only where white words stay readable on it.
test("the window asks for Windows' blur only on a dark Windows 11 22H2 or later", () => {
  const theme = (more) =>
    Object.assign(new EventEmitter(), {
      shouldUseDarkColors: true,
      shouldUseHighContrastColors: false,
      ...more,
    });
  const look = (extra) => {
    const { settings, fake } = host(extra);
    settings.open();
    const { options } = fake.made[0];
    return [options.backgroundMaterial, options.backgroundColor];
  };
  const solid = ["none", "#20242d"];
  const release = "10.0.22621";
  assert.deepEqual(look({ theme: theme(), release }), ["acrylic", "#00000000"]);
  assert.deepEqual(look({ theme: theme(), release: "10.0.22000" }), solid);
  assert.deepEqual(look({ theme: theme(), release: "10.0.19045" }), solid);
  assert.deepEqual(look({ release }), solid);
  for (const more of [
    { shouldUseDarkColors: false },
    { shouldUseHighContrastColors: true },
  ])
    assert.deepEqual(look({ theme: theme(more), release }), solid);
  // The solid colour is smoke-solid, as in the page's own solid look.
  const tokens = fs.readFileSync(
    path.join(__dirname, "../app/tokens.css"),
    "utf8",
  );
  assert.match(tokens, /--color-smoke-solid: #20242d;/);
});

test("the page draws the title bar, and Windows its buttons over it", () => {
  const { settings, fake } = host();
  settings.open();
  const { options } = fake.made[0];
  assert.equal(options.titleBarStyle, "hidden");
  assert.deepEqual(options.titleBarOverlay, {
    color: "#00000000",
    symbolColor: "#ffffff",
    height: 38,
  });
  const styles = fs.readFileSync(
    path.join(__dirname, "../app/bar.css"),
    "utf8",
  );
  const bar = styles.slice(styles.indexOf(".settings-window .tbar {"));
  assert.match(bar.slice(0, bar.indexOf("}")), /height: 38px;[\s\S]*drag;/);
});

test("a change of Windows' colours changes an open window, and is let go of after", () => {
  const theme = Object.assign(new EventEmitter(), {
    shouldUseDarkColors: true,
    shouldUseHighContrastColors: false,
  });
  const { settings, fake } = host({ theme, release: "10.0.26100" });
  settings.open();
  const [win] = fake.made;
  const seen = [];
  win.setBackgroundMaterial = (value) => seen.push(value);
  win.setBackgroundColor = (value) => seen.push(value);
  win.setTitleBarOverlay = ({ color }) => seen.push(color);
  theme.shouldUseDarkColors = false;
  theme.emit("updated");
  assert.deepEqual(seen.splice(0), ["none", "#20242d", "#00000000"]);
  theme.shouldUseDarkColors = theme.shouldUseHighContrastColors = true;
  theme.emit("updated");
  assert.deepEqual(seen.splice(0), ["none", "#20242d", "#20242d"]);
  theme.shouldUseHighContrastColors = false;
  theme.emit("updated");
  assert.deepEqual(seen.splice(0), ["acrylic", "#00000000", "#00000000"]);
  win.close();
  assert.equal(theme.listenerCount("updated"), 0);
});

// The preload, run with a recording IPC transport.
function preload() {
  const exposed = {};
  const calls = [];
  const ipcRenderer = {
    on: (...args) => calls.push(["on", ...args]),
    send: (...args) => calls.push(["send", ...args]),
    invoke: (...args) => calls.push(["invoke", ...args]),
  };
  const filename = path.join(__dirname, "../app/settings-preload.js");
  vm.runInNewContext(
    fs.readFileSync(filename, "utf8"),
    {
      require(name) {
        assert.equal(name, "electron");
        return {
          ipcRenderer,
          contextBridge: {
            exposeInMainWorld: (key, value) => (exposed[key] = value),
          },
        };
      },
    },
    { filename },
  );
  assert.deepEqual(Object.keys(exposed), ["sky"]);
  return { sky: exposed.sky, calls };
}

test("the Settings page can make the Settings calls and close, nothing else", () => {
  const { sky, calls: sent } = preload();
  for (const name of [
    "voice",
    "command",
    "stop",
    "audio",
    "result",
    "resize",
    "hide",
    "next",
    "warm",
    "quit",
    "state",
    "opensky:review",
    "setup",
    "getKey",
    "account",
    "forgetKey",
  ]) {
    sky.send(name, true);
    sky.invoke(name, true);
  }
  for (const name of ["state", "mark", "clear", "setup", "opensky:review"])
    sky.on(name, () => {});
  assert.deepEqual(sent, []);
  sky.send("close", "extra");
  sky.invoke("set", "voice", false);
  assert.deepEqual(sent, [
    ["send", "settings:close"],
    ["invoke", "set", "voice", false],
  ]);
  for (const name of calls) sky.invoke(name);
  assert.equal(sent.length, 2 + calls.length);
});

test("the Offers page sends three acts, each with an id of the right kind (PROACT-10)", () => {
  const { sky, calls: sent } = preload();
  const never = "0f8f7c1e-1111-4222-8333-444455556666";
  const habit = "0123456789abcdef";
  for (const bad of [
    ["add", habit],
    ["again", habit],
    ["again"],
    ["remove", never],
    ["remove", "0123456789ABCDEF"],
    ["remove"],
    ["remove", [habit]],
  ])
    sky.offers(...bad);
  assert.deepEqual(sent, []);
  sky.offers("view", never);
  sky.offers("again", never);
  sky.offers("remove", habit);
  assert.deepEqual(sent, [
    ["invoke", "offers", "view", undefined],
    ["invoke", "offers", "again", never],
    ["invoke", "offers", "remove", habit],
  ]);
});

// The Stored data page (P5-screen): five acts on one channel, nothing else.
test("the Settings page reaches the store only with its five acts", () => {
  const { sky, calls: sent } = preload();
  assert.equal(typeof sky.store, "function");
  for (const act of ["add", "update", "remember", "import", "", 1, null])
    sky.store(act, "tasks", "x");
  sky.invoke("store", "summary");
  assert.deepEqual(sent, []);
  sky.store("summary");
  sky.store("list", "tasks");
  sky.store("delete", "tasks", "id", "extra");
  sky.store("clear", "all");
  sky.store("export", "procedures");
  assert.deepEqual(sent, [
    ["invoke", "store", "summary", undefined, undefined],
    ["invoke", "store", "list", "tasks", undefined],
    ["invoke", "store", "delete", "tasks", "id"],
    ["invoke", "store", "clear", "all", undefined],
    ["invoke", "store", "export", "procedures", undefined],
  ]);
});

// The Skills page (Phase 6): six acts and an id on one channel, no path.
test("the Settings page reaches skills only with its six acts and an id", () => {
  const { sky, calls: sent } = preload();
  assert.equal(typeof sky.skills, "function");
  for (const act of ["install", "run", "approve", "update", "", 1, null])
    sky.skills(act, "x");
  sky.skills("add", { path: "C:\\evil" });
  sky.skills("view", 5);
  sky.invoke("skills", "list");
  assert.deepEqual(sent, []);
  sky.skills("list");
  sky.skills("add", undefined, "C:\\extra");
  sky.skills("enable", "id");
  assert.deepEqual(sent, [
    ["invoke", "skills", "list", undefined],
    ["invoke", "skills", "add", undefined],
    ["invoke", "skills", "enable", "id"],
  ]);
});

// My notes (M2): seven acts, an id and one value on one channel. Nothing
// here deletes or exports a note: that is the store channel's.
test("the Settings page reaches notes only with its seven acts", () => {
  const { sky, calls: sent } = preload();
  assert.equal(typeof sky.notes, "function");
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  for (const act of ["remove", "delete", "export", "import", "", 1, null])
    sky.notes(act, id, "x");
  sky.notes("add", id, "text");
  sky.notes("add", undefined, { note: "x" });
  sky.notes("add", undefined, "x".repeat(401));
  sky.notes("about", id, "text");
  sky.notes("about", undefined, "x".repeat(1201));
  sky.notes("about", undefined, { about: "x" });
  sky.notes("edit", "../x", "text");
  sky.notes("private", id, "yes");
  sky.notes("list", undefined, "extra");
  sky.invoke("notes", "list");
  assert.deepEqual(sent, []);
  sky.notes("list");
  sky.notes("on");
  sky.notes("off");
  sky.notes("add", undefined, "I use metric units");
  sky.notes("edit", id, "I use metric units, always");
  sky.notes("private", id, true);
  sky.notes("about", undefined, "I make Roblox games.");
  assert.deepEqual(sent, [
    ["invoke", "notes", "list", undefined, undefined],
    ["invoke", "notes", "on", undefined, undefined],
    ["invoke", "notes", "off", undefined, undefined],
    ["invoke", "notes", "add", undefined, "I use metric units"],
    ["invoke", "notes", "edit", id, "I use metric units, always"],
    ["invoke", "notes", "private", id, true],
    ["invoke", "notes", "about", undefined, "I make Roblox games."],
  ]);
});

// The Set up page's tool servers (Phase 6, K6): four acts and a plain
// server name, nothing that adds a server or marks a tool.
test("the Settings page reaches the tool servers only with its four acts", () => {
  const { sky, calls: sent } = preload();
  assert.equal(typeof sky.mcp, "function");
  for (const act of ["add", "mark", "call", "", 1, null]) sky.mcp(act, "files");
  sky.mcp("remove", "../x");
  sky.mcp("on", "Files");
  sky.mcp("off", ["files"]);
  sky.invoke("mcp", "list");
  assert.deepEqual(sent, []);
  sky.mcp("list", "ignored");
  sky.mcp("off", "files");
  sky.mcp("on", "files");
  sky.mcp("remove", "files");
  assert.deepEqual(sent, [
    ["invoke", "mcp", "list"],
    ["invoke", "mcp", "off", "files"],
    ["invoke", "mcp", "on", "files"],
    ["invoke", "mcp", "remove", "files"],
  ]);
});

test("the Settings page only receives its data and the page to open", () => {
  const { sky, calls: sent } = preload();
  const got = [];
  sky.on("ui", (...args) => got.push(args));
  const [[, channel, deliver]] = sent;
  assert.equal(channel, "ui");
  deliver({ sender: {} }, "prefs", { a: 1 });
  deliver({ sender: {} }, "open", "voice");
  for (const name of ["listen", "review", "media", "status", "end", "busy"])
    deliver({ sender: {} }, name, true);
  assert.deepEqual(got, [
    ["prefs", { a: 1 }],
    ["open", "voice"],
  ]);
});

test("the Settings calls are the bar's, without listening", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../app/preload.js"),
    "utf8",
  );
  const invoke = source.slice(source.indexOf("invoke:"));
  const bar = [...invoke.matchAll(/"(\w+)"/g)].map(([, name]) => name);
  assert.deepEqual(
    [...calls].sort(),
    bar.filter((name) => name !== "voice").sort(),
  );
  // Every page the window can open is one of app/settings.js's pages, or an
  // old name with a page that is one. settings-window.test.js opens each.
  const pagesSource = fs.readFileSync(
    path.join(__dirname, "../app/settings.js"),
    "utf8",
  );
  const titles = pagesSource.slice(pagesSource.indexOf("const titles = {"));
  const named = titles.slice(0, titles.indexOf("\n};"));
  for (const page of pages.filter((p) => p !== "main" && p !== "more"))
    assert.match(named, new RegExp(`^ {2}${page}: \\[`, "m"));
  assert.match(pagesSource, /const aliases = \{ more: \["privacy", /);
});

// The wiring in main.js.
function withSettings(t, options = {}) {
  const main = loadMain(t, { platform: "win32", driver: desk(), ...options });
  const fake = windows();
  main.inside.settingsWindow.create = fake.create;
  return { main, fake, settings: main.inside.settingsWindow };
}

test("the tray's Settings opens the window and leaves the bar alone", async (t) => {
  const { main, fake } = withSettings(t);
  const before = main.sent.length;
  main.inside.choose("settings");
  main.inside.choose("settings");
  assert.equal(fake.made.length, 1);
  // Nothing was sent to the bar: no page opened in it, no reset, no listening.
  assert.deepEqual(main.sent.slice(before), []);
  assert.equal(main.inside.now().voice, false);
  assert.equal(main.inside.now().busy, false);
});

test("Settings stays inside the bar on other systems", (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  const fake = windows();
  main.inside.settingsWindow.create = fake.create;
  main.inside.choose("settings");
  assert.equal(fake.made.length, 0);
  assert.deepEqual(on(main.sent, "ui").at(-1), ["open", "main"]);
});

test("the Settings window gets only the Settings calls", async (t) => {
  const driver = desk();
  const { main, fake, settings } = withSettings(t, { driver });
  main.inside.choose("settings");
  const [win] = fake.made;
  const event = fromWin(win);
  const handlers = main.ipcMain;
  const call = (name, ...args) => main.invokeAs(event, name, ...args);
  assert.equal(typeof (await call("settings")), "object");
  await call("set", "slow", true);
  // Its data follows the change.
  assert.ok(
    win.sent.some(([channel, name]) => channel === "ui" && name === "prefs"),
  );
  for (const name of [
    "account",
    "setup",
    "getKey",
    "forgetKey",
    "connector",
    "onDevice",
    "inspectServer",
  ])
    await assert.rejects(call(name), /Unknown window/, name);
  // The bar's microphone is not one of them.
  assert.equal(await call("voice"), undefined);
  assert.equal(main.inside.now().voice, false);
  // A frame inside it is not it.
  await assert.rejects(
    main.invokeAs(fromWin(win, { name: "inner" }), "set", "slow", false),
    /Unknown window/,
  );
  // Nor can it send a command, Stop, audio or a capture result.
  const sentBefore = main.sent.length;
  handlers.emit("command", event, "scroll down");
  handlers.emit("hide", event);
  handlers.emit("quit", event);
  handlers.emit("audio", event, new Uint8Array(960));
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.equal(main.bar.visible, true);
  assert.deepEqual(driver.log.scrolls, []);
  assert.deepEqual(main.sent.slice(sentBefore), []);
  // Its own close is the only thing it can send.
  handlers.emit("settings:close", fromWin(win, { name: "inner" }));
  assert.equal(settings.active, true);
  handlers.emit("settings:close", main.fromBar);
  assert.equal(settings.active, true);
  handlers.emit("settings:close", event);
  assert.equal(settings.active, false);
});

// P5-screen: the store's one invoke answers the Settings window's own top
// frame only. Delete asks in the approval window; no keeps it.
test("only the Settings window reaches the stored data, and delete asks first", async (t) => {
  const os = require("node:os");
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "aether-export-"));
  t.after(() => fs.rmSync(out, { recursive: true, force: true }));
  const answers = [false, true];
  const saves = [];
  const { main, fake } = withSettings(t, {
    approve: async () => answers.shift(),
    save: async (options) => {
      saves.push(options);
      return { canceled: false, filePath: path.join(out, "export.json") };
    },
  });
  const store = main.inside.stored();
  const { id } = store.add("procedures", {
    name: "Tidy downloads",
    source: "saved",
    approved: true,
  });
  store.add("journal", { tool: "device.volume", tier: 1, outcome: "done" });
  main.inside.choose("settings");
  const [win] = fake.made;
  const call = (...args) => main.invokeAs(fromWin(win), "store", ...args);
  // Not the bar, not a frame inside the window.
  await assert.rejects(main.invoke("store", "summary"), /Unknown window/);
  await assert.rejects(
    main.invokeAs(fromWin(win, { name: "inner" }), "store", "summary"),
    /Unknown window/,
  );
  const summary = await call("summary");
  assert.equal(summary.total, 2);
  // No, then yes, both through the approval window with Aether's words.
  assert.equal((await call("delete", "procedures", id)).reason, "kept");
  assert.ok(store.get("procedures", id));
  assert.equal((await call("delete", "procedures", id)).ok, true);
  assert.equal(store.get("procedures", id), undefined);
  assert.deepEqual(main.approvals.slice(-2), ["device", "device"]);
  // Export goes to the file the save dialog gave, and only that collection.
  assert.equal((await call("export", "journal")).ok, true);
  assert.equal(saves.length, 1);
  const written = JSON.parse(
    fs.readFileSync(path.join(out, "export.json"), "utf8"),
  );
  assert.deepEqual(Object.keys(written.collections), ["journal"]);
  // The handler checks for the Settings window itself, first.
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  const body = source.slice(source.indexOf('ipcMain.handle("store"'));
  assert.match(
    body.split("\n").slice(0, 3).join("\n"),
    /if \(!settingsWindow\.owns\(event\)\) throw Error\("Unknown window\."\)/,
  );
});

test("the Settings window never receives the interface state", async (t) => {
  const { main, fake } = withSettings(t);
  main.inside.choose("settings");
  const [win] = fake.made;
  win.webContents.emit("did-finish-load");
  main.command("scroll down");
  await untilEnded(main);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(on(main.sent, "state").length > 0);
  for (const [channel, name] of win.sent) {
    assert.equal(channel, "ui");
    assert.ok(["prefs", "open"].includes(name), name);
  }
});

test("input waits while the Settings window has the keyboard", async (t) => {
  const driver = desk({
    active: () => (fake.made[0]?.focused ? "settings" : "window"),
  });
  const { main, fake } = withSettings(t, {
    driver,
    client: fakeClient((client) =>
      client.act([{ action: "type", text: "hello" }]),
    ),
  });
  // The bar was opened in their app, so that is the window to go back to.
  await main.inside.show({ listen: false });
  main.inside.choose("settings");
  fake.made[0].focused = true;
  main.command("Fill in my name");
  const said = () =>
    main.sent.some(
      ([, name, text]) =>
        name === "status" && text === "Waiting until you go back to your app…",
    );
  for (let i = 0; i < 300 && !said(); i++)
    await new Promise((resolve) => setTimeout(resolve, 10));
  assert.ok(said());
  assert.deepEqual(driver.log.typed, []);
  // It goes on by itself once they are back in their app (D32).
  fake.made[0].focused = false;
  await untilEnded(main);
  assert.equal(driver.log.typed.join(""), "hello");
});

test("closing Settings while recording keys gives the shortcut back", async (t) => {
  const { main, fake } = withSettings(t);
  const hotkey = { paused: 0, resumed: 0 };
  main.inside.setHotkey({
    pause: () => hotkey.paused++,
    resume: () => hotkey.resumed++,
  });
  main.inside.choose("settings");
  const [win] = fake.made;
  await main.invokeAs(fromWin(win), "shortcut", "record");
  assert.equal(hotkey.paused, 1);
  win.close();
  assert.equal(hotkey.resumed, 1);
  // Recording in the bar isn't cut short by a Settings window closing.
  main.inside.choose("settings");
  await main.invoke("shortcut", "record");
  fake.made[1].close();
  assert.equal(hotkey.resumed, 1);
});

test("quitting closes the Settings window", (t) => {
  const { main, fake } = withSettings(t);
  main.inside.choose("settings");
  main.appEvents.emit("before-quit");
  assert.equal(fake.made[0].destroyed, true);
});

// The gear in the pill asks main to open the window (settings:open).
test("the bar's gear asks for the Settings window, and only the bar can", (t) => {
  const { main, fake, settings } = withSettings(t);
  const before = main.sent.length;
  main.ipcMain.emit("settings:open", main.fromBar, "voice");
  assert.equal(fake.made.length, 1);
  assert.equal(settings.page, "voice");
  // The bar stays as it is: nothing opens in it.
  assert.deepEqual(on(main.sent.slice(before), "ui"), []);
  // Another window, a frame inside the bar or the Settings window itself
  // cannot ask.
  main.ipcMain.emit("settings:close", fromWin(fake.made[0]));
  assert.equal(settings.active, false);
  const other = fromWin(fake.made[0], { name: "inner" });
  main.ipcMain.emit("settings:open", other, "main");
  main.ipcMain.emit("settings:open", { sender: {}, senderFrame: {} }, "main");
  assert.equal(fake.made.length, 1);
});

test("the gear's request takes a page name and nothing else", (t) => {
  const { main, fake, settings } = withSettings(t);
  main.ipcMain.emit("settings:open", main.fromBar, { page: "ai" });
  main.ipcMain.emit("settings:open", main.fromBar, "x".repeat(100));
  main.ipcMain.emit("settings:open", main.fromBar, "not-a-page");
  assert.equal(fake.made.length, 1);
  assert.equal(settings.page, "main");
});

test("if the window cannot open, the gear opens Settings in the bar", (t) => {
  const { main, fake } = withSettings(t);
  main.inside.settingsWindow.create = () => {
    throw Error("no window");
  };
  const before = main.sent.length;
  main.ipcMain.emit("settings:open", main.fromBar, "ai");
  assert.equal(fake.made.length, 0);
  assert.deepEqual(on(main.sent.slice(before), "ui").at(-1), ["open", "ai"]);
});

test("off Windows the gear's request does nothing", (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  const fake = windows();
  main.inside.settingsWindow.create = fake.create;
  const before = main.sent.length;
  main.ipcMain.emit("settings:open", main.fromBar, "main");
  assert.equal(fake.made.length, 0);
  assert.deepEqual(main.sent.slice(before), []);
});

test("the gear on Windows sends the request; elsewhere it opens in the bar", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "settings.js"),
    "utf8",
  );
  assert.match(
    source,
    /\$\("gear"\)\.onclick = \(\) =>[\s\S]{0,300}sky\.send\("settings:open"/,
  );
});

// SET-7: the Privacy line's list comes from what really decides each thing.
test("what Claude can get follows each real switch and check", async (t) => {
  const { main } = withSettings(t);
  const gets = () => main.inside.settings().gets;
  const { setConfig } = main.inside;
  setConfig({ provider: "claude", voice: true });
  assert.equal(gets(), null, "nobody has asked Claude Code yet");
  await main.invoke("intelligence");
  assert.deepEqual(gets(), ["notes", "search"], "no picture check yet");
  setConfig({ shareVideo: true });
  assert.ok(!gets().includes("video"), "a watch can't start without pictures");
  main.claude.instance.imageVerified = true;
  assert.deepEqual(gets(), ["pictures", "notes", "search", "video"]);
  setConfig({ shareControls: true, preferences: "Use metric units." });
  assert.deepEqual(gets(), [
    "pictures",
    "notes",
    "search",
    "names",
    "video",
    "instructions",
  ]);
  setConfig({
    shareVideo: false,
    shareControls: false,
    preferences: "",
    searchWeb: false,
    notesOff: true,
  });
  main.claude.instance.imageVerified = false;
  assert.deepEqual(gets(), []);
  // A skill's words go too, while it is on.
  const { id } = main.inside.stored().add("skills", {
    name: "Tidy notes",
    version: "1.0.0",
    hash: "a".repeat(64),
    enabled: true,
    tools: [],
  });
  assert.ok(id, "the skill was kept");
  assert.deepEqual(gets(), ["skills"]);
  main.inside.stored().update("skills", id, { enabled: false });
  assert.deepEqual(gets(), []);
  // Another AI: it sees the screen, and gets nothing that is only for Claude.
  setConfig({ provider: "openai", searchWeb: true, notesOff: false });
  assert.deepEqual(gets(), ["pictures"]);
  setConfig({ provider: "api" });
  assert.deepEqual(gets(), ["pictures", "voice"]);
});

test("typed words about tool servers open their own page", async (t) => {
  const { main, settings } = withSettings(t);
  main.command("mcp servers");
  await untilEnded(main).catch(() => {});
  assert.equal(settings.page, "servers");
});
