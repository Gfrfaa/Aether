const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { compileFunction } = require("node:vm");
const { EventEmitter } = require("node:events");

// The working indicator's wiring in main.js (WORK-4, WORK-5, WORK-7), with
// the real batch dispatcher and fake drivers: a click over the indicator goes
// through to the app below, a click over any other visible Aether window is
// still refused, every picture passes the indicator, and every end closes it.
function desktop(extra = {}) {
  const state = {
    ...extra,
    focus: "editor",
    frame: 1,
    keys: [],
    approvals: [],
    clicks: [],
    windows: [],
    typing: false,
    x: 500,
  };
  const driver = {
    typing: () => state.typing,
    move() {},
    pressing: () => false,
    click(p) {
      state.clicks.push([p.x, p.y]);
      state.frame++;
      state.afterClick?.();
    },
    press: (key) => state.keys.push(key),
    type: (text) => state.keys.push(String(text)),
    active: () => state.focus,
  };
  const ipcMain = new EventEmitter();
  ipcMain.handle = () => {};
  const bounds = { x: 0, y: 0, width: 1000, height: 1000 };
  const mocks = {
    electron: {
      app: { requestSingleInstanceLock: () => false, quit() {}, on() {} },
      ipcMain,
      BrowserWindow: { getAllWindows: () => state.windows },
      globalShortcut: { unregister() {}, isRegistered: () => false },
      systemPreferences: { isTrustedAccessibilityClient: () => true },
      screen: {
        getPrimaryDisplay: () => ({ bounds }),
        getDisplayMatching: () => ({ bounds }),
        getCursorScreenPoint: () => ({ x: state.x, y: 500 }),
        dipToScreenPoint: (point) => point,
        dipToScreenRect: (_, rect) => rect,
      },
    },
    "./native": driver,
    "./updates": { Updates: class {} },
    "./controls/platform": {
      platformAccess: () => ({ close() {}, run: async () => null }),
    },
    "./controls/windows": { facts: () => ({}) },
    "./controls/front": {
      ...require("../app/controls/front"),
      frontApp: () => null,
      frontWindow: () => state.focus,
    },
    "./controls/review": {
      reviewing: () => false,
      patchMatches: (a, b) => a === b,
      async approve({ step }) {
        state.approvals.push(step.action);
        return true;
      },
    },
    "node:timers/promises": { setTimeout: async () => {} },
  };
  const filename = require.resolve("../app/main");
  const load = createRequire(filename);
  const boot = compileFunction(
    readFileSync(filename, "utf8") +
      `\nconfig = { reviewMode: "all" };
      bar = { isDestroyed: () => false, isFocused: () => false, getBounds: () => ({ x: 0, y: 0, width: 240, height: 42 }), webContents: { send() {} } };
      visibility = { park: () => false, restore() {}, review() {} };
      working = state.working;
      guard.read = async () => String(state.frame);
      guard.delay = async () => {};
      return { act, guard, autonomy, change, media, cleanup, emergencyStop, type: (text) => ipcMain.emit("command", { sender: bar.webContents }, text), stop: () => ipcMain.emit("stop", { sender: bar.webContents }) };`,
    ["require", "process", "state"],
    { filename },
  );
  const api = boot(
    (name) => mocks[name] ?? load(name),
    { platform: "win32", env: {}, argv: [] },
    state,
  );
  return Object.assign(state, api);
}

const click = { action: "click", x: 500, y: 500 };
const covering = (x, y, width, height) => ({
  isDestroyed: () => false,
  isVisible: () => true,
  getBounds: () => ({ x, y, width, height }),
});
function fakeIndicator(win) {
  const calls = [];
  return {
    calls,
    owns: (other) => other === win,
    update: (...a) => calls.push(["update", ...a]),
    look: (picture) => {
      calls.push(["look"]);
      return picture();
    },
    close: () => calls.push(["close"]),
  };
}

test("a click over the working indicator goes through to the app below", async () => {
  const strip = covering(340, 480, 320, 42);
  const state = { working: fakeIndicator(strip) };
  const desk = desktop(state);
  desk.windows = [strip];
  await desk.act([click]);
  assert.deepEqual(desk.clicks, [[500, 500]]);
});

test("a click over any other visible Aether window is still refused", async () => {
  const strip = covering(340, 480, 320, 42);
  const desk = desktop({ working: fakeIndicator(strip) });
  desk.windows = [strip, covering(400, 400, 300, 300)];
  await assert.rejects(desk.act([click]), /its own windows/);
  assert.deepEqual(desk.clicks, []);
  // A window that only looks like the indicator is not passed over.
  const other = desktop({ working: fakeIndicator(strip) });
  other.windows = [covering(340, 480, 320, 42)];
  await assert.rejects(other.act([click]), /its own windows/);
  // With no indicator at all, the rule is as before.
  const none = desktop({ working: null });
  none.windows = [covering(340, 480, 320, 42)];
  await assert.rejects(none.act([click]), /its own windows/);
});

test("quit and the emergency stop close it", () => {
  const indicator = fakeIndicator(null);
  const desk = desktop({ working: indicator });
  desk.cleanup();
  assert.ok(indicator.calls.some(([name]) => name === "close"));
  indicator.calls.length = 0;
  desk.emergencyStop();
  assert.ok(indicator.calls.some(([name]) => name === "close"));
});

test("main.js wires it to every picture, every state and every end", () => {
  const main = readFileSync(require.resolve("../app/main"), "utf8");
  const body = (name) => {
    const at = main.indexOf("\nfunction " + name + "(");
    assert.ok(at >= 0, name);
    return main.slice(at, main.indexOf("\n}\n", at));
  };
  assert.match(body("media"), /working \? working\.look\(read\) : read\(\)/);
  assert.match(body("stop"), /working\?\.close\(\)/);
  assert.match(body("finish"), /working\?\.close\(\)/);
  assert.match(body("cleanup"), /working\?\.close\(\)/);
  assert.match(body("stateChanged"), /working\?\.update\(state, /);
  assert.match(body("overOwnWindow"), /working\?\.owns\(win\)/);
  // One indicator, made in one place, told when the bar shows and hides.
  assert.equal(main.match(/new Working\(/g).length, 1);
  assert.match(main, /bar\.on\("show", \(\) => working\.bar\(true\)\)/);
  assert.match(main, /bar\.on\("hide", \(\) => working\.bar\(false\)\)/);
  // Its page has its own one-way preload, not the bar's.
  assert.match(main, /windowFor\("working"[\s\S]{0,200}working-preload\.js/);
});

test("its preload only listens, on one channel", () => {
  const source = readFileSync(
    require.resolve("../app/working-preload.js"),
    "utf8",
  );
  assert.doesNotMatch(source, /\.send\(|\.invoke\(|sendSync/);
  assert.equal(source.match(/ipc\.on\(/g).length, 1);
  assert.match(source, /"working:state"/);
});
