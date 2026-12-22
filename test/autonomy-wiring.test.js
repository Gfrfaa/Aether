const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { compileFunction } = require("node:vm");
const { EventEmitter } = require("node:events");

// The real batch dispatcher, Guard and approval path with fake drivers:
// autonomous mode skips only the questions its policy allows (AUTO-3), and
// no click lands on one of Aether's own windows (final review 2, high 1).
function desktop() {
  const state = {
    focus: "editor",
    frame: 1,
    keys: [],
    approvals: [],
    clicks: [],
    windows: [],
    typing: false,
    handClicks: 0,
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
    type(text) {
      state.keys.push(String(text));
      state.afterType?.();
    },
    clicks: () => state.handClicks,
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
      guard.read = async () => String(state.frame);
      guard.delay = async () => {};
      return { act, guard, autonomy, change, type: (text) => ipcMain.emit("command", { sender: bar.webContents }, text), stop: () => ipcMain.emit("stop", { sender: bar.webContents }) };`,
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
const settings = (x, y, width, height) => ({
  isDestroyed: () => false,
  isVisible: () => true,
  getBounds: () => ({ x, y, width, height }),
});

test("off, every step asks as before", async () => {
  const desk = desktop();
  await desk.act([click]);
  assert.deepEqual(desk.approvals, ["click"]);
  assert.equal(desk.clicks.length, 1);
});

const write = { action: "type", text: "Dear Sam" };
test("typed on, ordinary typing goes without a question", async () => {
  const desk = desktop();
  desk.type("autonomous 30m");
  assert.equal(desk.autonomy.active(), true);
  await desk.act([write]);
  assert.deepEqual(desk.approvals, []);
  assert.equal(desk.keys.join(""), "Dear Sam");
  assert.equal(desk.autonomy.journal()[0].tool, "desktop.type");
});

test("a click on a control nobody can name still asks", async () => {
  const desk = desktop();
  desk.type("autonomous");
  await desk.act([click]);
  assert.deepEqual(desk.approvals, ["click"]);
});

test("a pay step still asks in autonomous mode", async () => {
  const desk = desktop();
  desk.type("autonomous");
  await desk.act([{ ...write, effect: "pay" }]);
  assert.deepEqual(desk.approvals, ["type"]);
});

test("Stop ends it at once and the next step asks", async () => {
  const desk = desktop();
  desk.type("autonomous");
  desk.stop();
  assert.equal(desk.autonomy.active(), false);
  await desk.act([write]);
  assert.deepEqual(desk.approvals, ["type"]);
});

test("takeover mid-batch ends it and nothing more is sent", async () => {
  const desk = desktop();
  desk.type("autonomous");
  // A key only makes it wait (D31). A click while it types is a takeover.
  desk.afterType = () => desk.handClicks++;
  await assert.rejects(desk.act([click, write]), /took control/);
  assert.equal(desk.clicks.length, 1);
  assert.deepEqual(desk.keys, ["D"]);
  assert.equal(desk.autonomy.active(), false);
});

test("no click lands inside a visible Aether window", async () => {
  for (const on of [false, true]) {
    const desk = desktop();
    if (on) desk.type("autonomous");
    desk.windows = [settings(400, 400, 300, 300)];
    await assert.rejects(desk.act([click]), /its own windows/);
    assert.deepEqual(desk.clicks, []);
  }
});

test("consent-lowering settings are refused while the mode is on", () => {
  const desk = desktop();
  desk.type("autonomous");
  assert.throws(() => desk.change("reviewMode", "never"), /Not while/);
  assert.throws(() => desk.change("deviceAllow", ["power.sleep"]), /Not while/);
});

test("only the bar's typed command turns it on", () => {
  const main = readFileSync(require.resolve("../app/main"), "utf8");
  assert.equal(main.match(/autonomy\.start\(/g).length, 1);
  assert.match(main, /autonomy\.start\(\{ origin: "typed"/);
  assert.equal(main.match(/autoWords\(/g).length, 2);
  const handler = main.slice(main.indexOf('ipcMain.on("command"'));
  assert.ok(handler.indexOf("autoWords(auto)") < handler.indexOf("\n});"));
});
