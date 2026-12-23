const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { readFileSync } = require("node:fs");
const { runInNewContext } = require("node:vm");
const {
  Working,
  message,
  placeBy,
  size,
  windowOptions,
} = require("../app/working");
const { tr } = require("../app/i18n");

// A fake BrowserWindow that records what was asked of it.
function fakeWindow(options) {
  const win = new EventEmitter();
  const page = new EventEmitter();
  Object.assign(win, {
    options,
    calls: [],
    shown: false,
    destroyed: false,
    sent: [],
    webContents: Object.assign(page, {
      send: (channel, value) => win.sent.push([channel, value]),
    }),
    setIgnoreMouseEvents: (...a) => win.calls.push(["ignoreMouse", ...a]),
    setFocusable: (...a) => win.calls.push(["focusable", ...a]),
    setContentProtection: (...a) => win.calls.push(["contentProtection", ...a]),
    setAlwaysOnTop: (...a) => win.calls.push(["onTop", ...a]),
    setBounds: (b) => (win.bounds = b),
    setShape: (rects) => (win.shape = rects),
    isDestroyed: () => win.destroyed,
    isVisible: () => win.shown,
    showInactive: () => (win.shown = true),
    show: () => assert.fail("the indicator never takes focus"),
    focus: () => assert.fail("the indicator never takes focus"),
    hide: () => (win.shown = false),
    destroy: () => {
      win.destroyed = true;
      win.shown = false;
      win.emit("closed");
    },
  });
  return win;
}

const primary = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
};
const left = {
  id: 2,
  bounds: { x: -1280, y: -200, width: 1280, height: 1024 },
  workArea: { x: -1280, y: -200, width: 1280, height: 984 },
};
const screen = {
  getPrimaryDisplay: () => primary,
  getDisplayMatching: (r) => (r.x < 0 ? left : primary),
};

// leftOut answers for Windows: a value, or a function of the window.
function indicator({
  leftOut = true,
  keys = "Ctrl + Alt + Shift + S",
  clicks = false,
} = {}) {
  const made = [];
  const waits = [];
  const working = new Working({
    create: (options) => {
      const win = fakeWindow(options);
      made.push(win);
      return win;
    },
    screen,
    barBounds: () => ({ x: 840, y: 7, width: 240, height: 42 }),
    tr,
    keys: () => keys,
    leftOut: typeof leftOut === "function" ? leftOut : () => leftOut,
    delay: async (ms) => waits.push(ms),
    clicks,
  });
  return {
    working,
    made,
    waits,
    load: () => made.at(-1).webContents.emit("did-finish-load"),
  };
}
const thinking = {
  state: "thinking",
  text: "Opening Sam’s email",
  progress: null,
};
const executing = {
  state: "executing",
  text: "Typing “hello”",
  progress: { step: 2, of: 4 },
};

test("without a Stop its window can't be clicked, and it is never focused or seen in a picture", () => {
  const options = windowOptions();
  assert.equal(options.focusable, false);
  assert.equal(options.skipTaskbar, true);
  assert.equal(options.alwaysOnTop, true);
  assert.equal(options.show, false);
  assert.equal(options.movable, false);
  const { working, made } = indicator();
  working.bar(false);
  working.update(thinking, true);
  const win = made[0];
  assert.deepEqual(
    win.calls.find(([name]) => name === "ignoreMouse"),
    ["ignoreMouse", true],
  );
  assert.deepEqual(
    win.calls.find(([name]) => name === "contentProtection"),
    ["contentProtection", true],
  );
  assert.deepEqual(
    win.calls.find(([name]) => name === "onTop"),
    ["onTop", true, "screen-saver"],
  );
  assert.equal(win.options.focusable, false);
  assert.equal(win.shown, true);
});

test("it shows only while a task runs and the bar is out of the way", () => {
  const { working, made } = indicator();
  // The bar is on screen: it shows the state itself.
  working.update(thinking, true);
  assert.equal(made.length, 0);
  // The bar is parked for a click or a picture.
  working.bar(false);
  assert.equal(made.length, 1);
  assert.equal(made[0].shown, true);
  // A review brings the bar back: the strip steps aside.
  working.bar(true);
  assert.equal(made[0].shown, false);
  assert.equal(made[0].destroyed, false);
  working.bar(false);
  assert.equal(made[0].shown, true);
  // Not a task: idle, listening, completed, an error.
  for (const state of ["idle", "listening", "completed", "error", "speaking"]) {
    working.update({ state }, true);
    assert.equal(made.at(-1).destroyed, true, state);
  }
  // A state with words, but nothing in progress.
  working.update(thinking, false);
  assert.equal(made.length, 1);
  // With nothing running, hiding the bar shows nothing.
  working.bar(true);
  working.bar(false);
  assert.equal(made.length, 1);
});

test("there is only ever one, and every end destroys it", () => {
  const { working, made } = indicator();
  working.bar(false);
  working.update(thinking, true);
  working.update(executing, true);
  working.update({ state: "awaitingApproval" }, true);
  assert.equal(made.length, 1);
  assert.equal(working.passes(made[0]), true);
  working.close();
  assert.equal(made[0].destroyed, true);
  assert.equal(working.passes(made[0]), false);
  working.close();
  // The next task makes a fresh one.
  working.update(thinking, true);
  assert.equal(made.length, 2);
  // The window closing by itself is forgotten too.
  made[1].destroy();
  assert.equal(working.visible, false);
  working.update(thinking, true);
  assert.equal(made.length, 3);
});

test("it says only fixed words, the step count and the stop keys", () => {
  const { working, made, load } = indicator();
  working.bar(false);
  working.update(executing, true);
  // Nothing is sent before its page can hear it, then only the latest.
  assert.deepEqual(made[0].sent, []);
  working.update(thinking, true);
  load();
  assert.deepEqual(made[0].sent, [
    [
      "working:state",
      {
        kind: "working",
        title: "Working",
        step: "",
        ring: null,
        key: "Ctrl + Alt + Shift + S",
        stops: "stops",
        button: false,
      },
    ],
  ]);
  working.update(executing, true);
  assert.equal(made[0].sent.at(-1)[1].step, "2 of 4");
  assert.deepEqual(made[0].sent.at(-1)[1].ring, { step: 2, of: 4 });
  // Claude's steps are counted, and its long keys get the wider strip.
  working.update(
    { state: "executing", progress: { step: 3, of: null } },
    true,
    "Opening Chrome",
  );
  const { title, step, ring } = made[0].sent.at(-1)[1];
  assert.deepEqual([title, step, ring], ["Opening Chrome", "Step 3", null]);
  assert.equal(made[0].bounds.width, 400);
  const all = JSON.stringify(made[0].sent);
  assert.ok(!all.includes("Sam"), "no status text from the task");
  assert.ok(!all.includes("hello"), "no typed text");
});

test("each state has its own words", () => {
  const seen = new Set();
  for (const state of ["executing", "awaitingApproval", "paused"]) {
    const said = message({ state, progress: { step: 1, of: 3 } }, tr, "F12");
    assert.deepEqual([said.key, said.stops], ["F12", "stops"]);
    seen.add(said.title);
  }
  assert.equal(seen.size, 3);
  assert.equal(
    message({ state: "awaitingApproval" }, tr).title,
    "Waiting for you",
  );
  assert.equal(message({ state: "paused" }, tr).title, "Paused");
  // No emergency stop registered: it names none rather than guess.
  const none = message({ state: "thinking" }, tr, null);
  assert.deepEqual([none.key, none.stops], ["", ""]);
  // A step count that doesn't add up isn't shown.
  for (const progress of [
    { step: 5, of: 4 },
    { step: 0, of: 4 },
    { step: "2", of: 4 },
    { step: 1, of: 1 },
  ])
    assert.equal(message({ state: "executing", progress }, tr).step, "");
  assert.equal(message({ state: "idle" }, tr), null);
});

test("it hangs where the bar is, on the bar's display, inside its work area", () => {
  // Top center of the bar.
  assert.deepEqual(placeBy(screen, { x: 840, y: 7, width: 240, height: 42 }), {
    x: 800,
    y: 7,
    width: size.width,
    height: size.height,
  });
  // A display left of and above the primary one.
  assert.deepEqual(
    placeBy(screen, { x: -700, y: -193, width: 400, height: 42 }),
    { x: -660, y: -193, width: 320, height: 42 },
  );
  // A bar at the right edge: kept inside.
  assert.equal(
    placeBy(screen, { x: 1673, y: 7, width: 240, height: 42 }).x,
    1920 - 320,
  );
  // At the bottom edge.
  assert.equal(
    placeBy(screen, { x: 840, y: 1100, width: 240, height: 42 }).y,
    7,
  );
  // The bar's display is gone: the primary display's top center.
  const gone = {
    getPrimaryDisplay: () => primary,
    getDisplayMatching: () => primary,
  };
  assert.deepEqual(
    placeBy(gone, { x: 5000, y: 5000, width: 240, height: 42 }),
    {
      x: 800,
      y: 7,
      width: 320,
      height: 42,
    },
  );
});

test("it stays on screen for a picture the system leaves it out of", async () => {
  // Windows says no for a window it has never shown, and yes once it shows.
  const { working, made, waits } = indicator({ leftOut: (win) => win.shown });
  working.bar(false);
  working.update(thinking, true);
  let hides = 0;
  const { hide } = made[0];
  made[0].hide = () => (hides++, hide());
  let during;
  const result = await working.look(async () => {
    during = made[0].shown;
    return "picture";
  });
  assert.equal(result, "picture");
  assert.equal(during, true);
  assert.equal(hides, 0);
});

test("the first picture after the bar steps away waits for a fresh frame, the next doesn't", async (t) => {
  // A shared screen can still hand out a frame with the bar and its text in it.
  let now = 5000;
  t.mock.method(performance, "now", () => now);
  const { working, waits } = indicator();
  working.delay = async (ms) => {
    waits.push(ms);
    now += ms;
  };
  working.update(thinking, true);
  const look = () => working.look(async () => now);
  assert.equal(await look(), 5000);
  // The bar hides and the strip shows. Other work took 50 ms of the wait.
  working.bar(false);
  now += 50;
  assert.equal(await look(), 5120);
  assert.equal(await look(), 5120);
  assert.deepEqual(waits, [70]);
  // Told again that it is hidden, or another state: nothing moved.
  working.bar(false);
  working.update({ state: "executing" }, true);
  await look();
  assert.equal(waits.length, 1);
  // Windows is asked again after that wait. By now it says no.
  working.bar(true);
  working.bar(false);
  let asked = 0;
  working.leftOut = () => !asked++;
  await look();
  assert.deepEqual(waits, [70, 120, 120]);
  assert.equal(asked, 2);
  // Without a strip, the bar that just hid still counts.
  working.update(thinking, false);
  now += 1000;
  working.bar(true);
  working.bar(false);
  await look();
  assert.deepEqual(waits.slice(3), [120]);
});

test("Windows is asked at every picture, and never for a hidden strip", async (t) => {
  // Long after the bar or the strip last came or went.
  let now = 0;
  t.mock.method(performance, "now", () => (now += 1000));
  let answer = true;
  const asked = [];
  const { working, made, waits } = indicator({
    leftOut: (win) => (asked.push(win.shown), answer),
  });
  working.bar(false);
  working.update(thinking, true);
  const shown = () => working.look(async () => made[0].shown);
  assert.equal(await shown(), true);
  // It can stop leaving the window out, and start again.
  answer = false;
  assert.equal(await shown(), false);
  answer = true;
  assert.equal(await shown(), true);
  assert.deepEqual(asked, [true, true, true]);
  assert.deepEqual(waits, [120]);
  working.bar(true);
  assert.equal(await shown(), false);
  assert.equal(asked.length, 3);
});

test("where it can't be left out, it hides for the picture and comes back", async () => {
  const { working, made, waits } = indicator({ leftOut: false });
  working.bar(false);
  working.update(thinking, true);
  let during;
  await working.look(async () => {
    during = made[0].shown;
    // A state change during the picture doesn't bring it back early.
    working.update(executing, true);
    assert.equal(made[0].shown, false);
  });
  assert.equal(during, false);
  assert.equal(made[0].shown, true);
  assert.deepEqual(waits, [120]);
  // A failed picture brings it back as well.
  await assert.rejects(
    working.look(async () => {
      throw Error("Cancelled");
    }),
  );
  assert.equal(made[0].shown, true);
  assert.deepEqual(waits, [120, 120]);
  // With nobody to ask, it hides as well.
  working.leftOut = undefined;
  assert.equal(await working.look(async () => made[0].shown), false);
  assert.equal(made[0].shown, true);
  // A second picture meanwhile waits too: the first frames can still show it.
  waits.length = 0;
  await Promise.all([
    working.look(async () => {}),
    working.look(async () => {}),
  ]);
  assert.deepEqual(waits, [120, 120]);
  assert.equal(made[0].shown, true);
  // Nothing on screen: the picture is taken as it is.
  working.close();
  assert.equal(await working.look(async () => 7), 7);
});

// L16: while a task ran there was no Stop to click.
test("on Windows it has a Stop: clicks count on the glass, and it never takes the keyboard", () => {
  const { working, made, load } = indicator({ clicks: true, keys: "Esc" });
  working.bar(false);
  working.update(executing, true);
  load();
  const [win] = made;
  assert.deepEqual(
    win.calls.find(([name]) => name === "ignoreMouse"),
    ["ignoreMouse", false],
  );
  assert.equal(win.options.focusable, false);
  assert.ok(win.calls.some(([name, on]) => name === "contentProtection" && on));
  const { button, key, stops } = win.sent.at(-1)[1];
  assert.deepEqual([button, key, stops], [true, "Esc", ""]);
  // Stop is there without a key as well, also when it waits or is paused.
  for (const state of ["awaitingApproval", "paused"])
    assert.equal(message({ state }, tr, null, "", true).button, true);
  const on = (x, y) =>
    win.shape.some(
      (r) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height,
    );
  assert.deepEqual([on(160, 21), on(300, 21), on(1, 1)], [true, true, false]);
  // A click there is refused for Aether itself, like in any window of its own.
  assert.equal(working.passes(win), false);
});

test("a Stop already on its way counts for 35 ms after the strip steps aside", (t) => {
  let now = 100;
  t.mock.method(performance, "now", () => now);
  const { working, made } = indicator({ clicks: true });
  const under = { x: 900, y: 20 };
  working.bar(false);
  working.update(executing, true);
  const [win] = made;
  win.webContents.mainFrame = {};
  const press = (from = win) => ({
    sender: from.webContents,
    senderFrame: from.webContents.mainFrame,
  });
  assert.equal(working.pressed(press()), true);
  assert.equal(working.pressed({ ...press(), senderFrame: {} }), false);
  assert.equal(working.pressed({ ...press(), sender: {} }), false);
  assert.equal(working.stepAside({ x: 900, y: 400 }), false);
  assert.equal(win.shown, true);
  assert.equal(working.stepAside(under), true);
  assert.equal(win.shown, false);
  assert.equal(working.pressed(press()), true);
  now += 20;
  assert.equal(working.pressed(press()), true);
  assert.equal(working.pressed({ ...press(), senderFrame: {} }), false);
  now += 15;
  // By the time Aether clicks, it stays away and takes no press.
  working.update(thinking, true);
  working.bar(true);
  working.bar(false);
  assert.equal(win.shown, false);
  assert.equal(working.pressed(press()), false);
  working.stepBack();
  assert.equal(win.shown, true);
  // The bar can hide for this very click. The strip doesn't take its place.
  working.bar(true);
  assert.equal(working.stepAside(under), false);
  working.bar(false);
  assert.equal(win.shown, false);
  working.stepBack();
  assert.equal(win.shown, true);
  // The next task starts with a strip that shows.
  working.stepAside(under);
  working.close();
  working.update(thinking, true);
  assert.equal(made[1].shown, true);
});

test("its page tells only of a real press of Stop", () => {
  const nodes = {};
  const node = () => ({
    classList: { toggle() {}, add() {} },
    dataset: {},
    append() {},
    querySelector: () => null,
  });
  let stops = 0;
  runInNewContext(
    readFileSync(require.resolve("../app/working-page.js"), "utf8"),
    {
      document: {
        documentElement: node(),
        getElementById: (id) => (nodes[id] ??= node()),
      },
      navigator: { platform: "Win32" },
      window: { working: { state() {}, stop: () => stops++ } },
      draw: () => ({}),
      ring: () => ({}),
    },
  );
  const { onpointerdown, onclick } = nodes.stop;
  for (const event of [undefined, {}, { isTrusted: false }]) {
    onpointerdown(event);
    onclick(event);
  }
  onpointerdown({ isTrusted: true, button: 2 });
  assert.equal(stops, 0);
  onpointerdown({ isTrusted: true, button: 0 });
  assert.equal(stops, 1);
});

test("a window that can't be made leaves the task running", () => {
  const working = new Working({
    create: () => {
      throw Error("no window");
    },
    screen,
    barBounds: () => ({ x: 0, y: 0, width: 240, height: 42 }),
    tr: (t) => t,
    keys: () => null,
  });
  working.bar(false);
  assert.doesNotThrow(() => working.update(thinking, true));
  assert.equal(working.visible, false);
});
