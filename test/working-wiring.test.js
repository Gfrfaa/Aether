const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { createRequire } = require("node:module");
const { compileFunction } = require("node:vm");
const { EventEmitter } = require("node:events");
const { loadMain, desk: fakeDesk } = require("./fixtures/main-harness");
const { Working } = require("../app/working");
const { Unseen } = require("../app/pointer");

// The working indicator's wiring in main.js (WORK-4, WORK-5, WORK-7), with
// the real batch dispatcher and fake drivers: a click over a click-through
// indicator goes to the app below, one with a Stop steps aside first (WORK-9),
// a click over any other visible Aether window is still refused, every picture passes the indicator, and every end closes it.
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
    passes: (other) => other === win,
    stepAside: () => false,
    stepBack() {},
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

// WORK-9, with the real strip: Aether's own click never meets its Stop.
function realStrip(over = () => ({ x: 340, y: 480, width: 320, height: 42 })) {
  const log = [];
  let shown = false;
  const page = { mainFrame: {}, once() {}, send() {} };
  let box;
  const win = {
    webContents: page,
    on() {},
    isDestroyed: () => false,
    isVisible: () => shown,
    showInactive: () => ((shown = true), log.push("shows")),
    hide: () => ((shown = false), log.push("hides")),
    destroy: () => (shown = false),
    setBounds: (b) => (box = b),
    getBounds: () => box,
    setShape() {},
    setIgnoreMouseEvents() {},
    setContentProtection() {},
    setAlwaysOnTop() {},
  };
  const place = { x: 0, y: 0, width: 1000, height: 1000 };
  const display = { bounds: place, workArea: place };
  const strip = new Working({
    create: () => win,
    screen: {
      getDisplayMatching: () => display,
      getPrimaryDisplay: () => display,
    },
    barBounds: over,
    tr: (text) => text,
    delay: async () => {},
    clicks: true,
  });
  strip.update({ state: "executing" }, true);
  strip.bar(false);
  return {
    strip,
    win,
    log,
    press: { sender: page, senderFrame: page.mainFrame },
  };
}

test("the strip with a Stop is gone before Aether clicks there, and back after", async () => {
  const { strip, win, log } = realStrip();
  const desk = desktop({ working: strip });
  desk.windows = [win];
  let during;
  desk.afterClick = () => (during = win.isVisible());
  await desk.act([click]);
  assert.deepEqual([desk.clicks, during], [[[500, 500]], false]);
  assert.equal(log[1], "hides");
  // A strip that is there anyway gets no click.
  const stuck = realStrip();
  const other = desktop({ working: stuck.strip });
  other.windows = [stuck.win];
  stuck.strip.stepAside = () => false;
  await assert.rejects(other.act([click]), /its own windows/);
  assert.deepEqual(other.clicks, []);
  // A click elsewhere leaves it alone.
  const far = realStrip(() => ({ x: 340, y: 7, width: 320, height: 42 }));
  const third = desktop({ working: far.strip });
  third.windows = [far.win];
  await third.act([click]);
  assert.deepEqual([third.clicks.length, far.log], [1, ["shows"]]);
});

test("a press on its Stop ends the task, and only from its own page", async (t) => {
  const { on, until, fakeClient } = require("./fixtures/main-harness");
  const thinking = Promise.withResolvers();
  let clicks = 0;
  const main = loadMain(t, {
    platform: "win32",
    driver: fakeDesk({ clicks: () => clicks }),
    screen: { getCursorScreenPoint: () => ({ x: 500, y: 500 }) },
    client: fakeClient(async (client) => {
      client.arm();
      await thinking.promise;
      return client.act([{ action: "scroll", dy: 300 }]);
    }),
  });
  const { strip, press } = realStrip();
  main.inside.setWorking(strip);
  main.command("Look further down");
  await until(() => main.inside.now().busy);
  strip.update({ state: "thinking" }, true);
  const before = main.guard.hands().clicks;
  // Beside its Stop: not a hand on the mouse. Elsewhere it is one.
  clicks++;
  assert.equal(main.guard.hands().clicks, before);
  strip.barBounds = () => ({ x: 340, y: 7, width: 320, height: 42 });
  strip.sync();
  clicks++;
  assert.equal(main.guard.hands().clicks, before + 1);
  main.ipcMain.emit("working:stop", { ...press, senderFrame: {} });
  main.ipcMain.emit("working:stop", main.fromBar);
  assert.equal(main.inside.now().busy, true);
  main.ipcMain.emit("working:stop", press);
  assert.equal(main.inside.now().busy, false);
  assert.equal(strip.visible, false);
  assert.equal(on(main.sent, "ui").at(-1)[1].text, "Stopped.");
  thinking.resolve();
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.deepEqual(main.inside.now().executing, undefined);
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
  assert.match(body("overOwnWindow"), /working\?\.passes\(win\)/);
  // Windows is asked about both windows, by the same question, each time.
  assert.match(main, /new Working\(\{[\s\S]{0,900}\n\s+leftOut,\n/);
  assert.match(
    main,
    /new Unseen\(\{\s+win: overlay,\s+needed: \(\) => !leftOut\(overlay\),/,
  );
  assert.doesNotMatch(main, /needed: (?!\(\) =>)|const needed/);
  // One indicator, made in one place, told when the bar shows and hides.
  assert.equal(main.match(/new Working\(/g).length, 1);
  assert.match(main, /bar\.on\("show", \(\) => working\.bar\(true\)\)/);
  assert.match(main, /bar\.on\("hide", \(\) => working\.bar\(false\)\)/);
  // Its page has its own preload, not the bar's.
  assert.match(main, /windowFor\("working"[\s\S]{0,200}working-preload\.js/);
});

test("the strip and the pointer hide for a picture unless Windows says yes", async (t) => {
  const said = {};
  const main = loadMain(t, {
    platform: "win32",
    driver: fakeDesk({
      leftOut: () => {
        if (said.answer === "fails") throw Error("no answer");
        return said.answer;
      },
    }),
  });
  const { leftOut } = main.inside;
  // Long after the bar or the strip last came or went.
  let now = 0;
  t.mock.method(performance, "now", () => (now += 1000));
  for (const [answer, hides] of [
    [true, false],
    [false, true],
    [undefined, true],
    [1, true],
    ["fails", true],
  ]) {
    said.answer = answer;
    const log = [];
    const delay = async (ms) => log.push(ms);
    let shown = false;
    const win = {
      on() {},
      isDestroyed: () => false,
      isVisible: () => shown,
      showInactive: () => (shown = true),
      hide: () => ((shown = false), log.push("strip hides")),
      setBounds() {},
      setIgnoreMouseEvents() {},
      setContentProtection() {},
      setAlwaysOnTop() {},
      setOpacity: (value) => log.push("pointer " + value),
      getNativeWindowHandle: () => "handle",
      webContents: {},
    };
    const place = { x: 0, y: 0, width: 1000, height: 800 };
    const display = { bounds: place, workArea: place };
    const strip = new Working({
      create: () => win,
      screen: {
        getDisplayMatching: () => display,
        getPrimaryDisplay: () => display,
      },
      barBounds: () => place,
      tr: (text) => text,
      leftOut,
      delay,
    });
    strip.bar(false);
    strip.update({ state: "thinking" }, true);
    const pointer = new Unseen({
      win,
      needed: () => !leftOut(win),
      showing: () => true,
      delay,
    });
    main.inside.setWorking({
      look: (read) => strip.look(() => pointer.read(read)),
      update() {},
      bar() {},
      close() {},
    });
    assert.match(await main.inside.media("frame"), /^data:image/);
    assert.deepEqual(
      log,
      hides ? ["strip hides", 120, "pointer 0", 120, "pointer 1"] : [],
      String(answer),
    );
    assert.equal(shown, true);
  }
});

test("its preload listens on one channel and says only that Stop was pressed", () => {
  const source = readFileSync(
    require.resolve("../app/working-preload.js"),
    "utf8",
  );
  assert.deepEqual(source.match(/ipc\.(?!on\()\w+\([^)]*\)/g), [
    'ipc.send("working:stop")',
  ]);
  assert.equal(source.match(/ipc\.on\(/g).length, 1);
  assert.match(source, /"working:state"/);
});

test("the strip names the step in Aether's words, and an app only from its own list", async (t) => {
  const { fakeClient, untilEnded } = require("./fixtures/main-harness");
  const main = loadMain(t, {
    platform: "linux",
    driver: fakeDesk(),
    client: fakeClient(async (client) => {
      client.status("Looking…");
      await new Promise(setImmediate);
      client.status("I will tell Sam about the budget");
      await new Promise(setImmediate);
      await client.act([{ action: "open", text: "chrome" }]);
    }),
  });
  main.inside.setVerify(async () => ({ verdict: "verified", observed: true }));
  const said = [];
  main.inside.setWorking({
    update: (_state, active, words) => active && said.push(words),
    look: (read) => read(),
    close() {},
  });
  main.command("Get Chrome ready");
  await untilEnded(main);
  assert.ok(said.includes("Looking at your screen"));
  assert.ok(said.includes("Opening Chrome"));
  assert.ok(!said.join().includes("Sam"));
  const source = readFileSync(require.resolve("../app/main"), "utf8");
  const at = source.indexOf("const stripStep");
  const { programs, folders } = require("../app/commands");
  const stripStep = compileFunction(
    source.slice(at, source.indexOf(";\n", at) + 2) + "return stripStep;",
    ["programs", "folders", "tr", "doing"],
  )(
    programs,
    folders,
    (text) => text,
    (step) => step.action + " " + step.text,
  );
  assert.equal(stripStep({ action: "open", text: "chrome" }), "open chrome");
  assert.equal(
    stripStep({ action: "open", text: "Sam’s private app" }),
    "Opening an app",
  );
});

test("the strip names Esc only while Esc is registered", () => {
  const main = readFileSync(require.resolve("../app/main"), "utf8");
  const at = main.indexOf("keys: () => {");
  const keys = compileFunction(
    "return { " + main.slice(at, main.indexOf("\n        },", at) + 11) + " }",
    ["globalShortcut", "stopStatus", "spell", "chat"],
  );
  const named = (escape, shortcut, chat) =>
    keys(
      { isRegistered: (key) => key === "Escape" && escape },
      () => ({ shortcut }),
      (value) => value,
      { keepsEsc: () => chat === true },
    ).keys();
  assert.equal(named(true, "Ctrl + X"), "Esc");
  assert.equal(named(false, "Ctrl + X"), "Ctrl + X");
  assert.equal(named(false, null), null);
  // The chat in front takes it for itself (CHAT-7).
  assert.equal(named(true, "Ctrl + X", true), "Ctrl + X");
  assert.equal(named(true, null, true), null);
});

test("a task that waits for the person brings the bar back to say so (QUEUE-2)", async (t) => {
  const { on, until } = require("./fixtures/main-harness");
  const { Visibility } = require("../app/visibility");
  let down = true;
  const main = loadMain(t, {
    platform: "win32",
    driver: fakeDesk({ typing: () => down }),
  });
  // Parked for Claude's picture, as before its first step.
  const real = new Visibility(main.bar);
  for (const name of ["park", "restore", "review"])
    main.hooks.visibility[name] = real[name].bind(real);
  const said = () =>
    on(main.sent, "ui")
      .filter(([name]) => name === "status")
      .at(-1)?.[1];
  const waits = () => {
    main.bar.visible = true;
    main.sent.length = 0;
    assert.equal(real.park(), true);
    const { runBatch } = main.inside;
    return runBatch([{ action: "scroll", dy: 300 }], true, undefined, {
      own: true,
      wait: true,
    });
  };
  const batch = waits();
  await until(said);
  assert.equal(said(), "Waiting until you stop typing…");
  assert.equal(main.bar.visible, true);
  down = false;
  await batch;
  assert.equal(main.bar.visible, false, "out of the way again");
  // One that starts at once never brings it back.
  let shown = 0;
  main.bar.showInactive = () => shown++;
  await waits();
  assert.equal(shown, 0);
});
