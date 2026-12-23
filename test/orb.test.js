// Aether at rest (PRODUCT.md, ORB-1 to ORB-8): when the bar becomes the orb and
// the orb the bar, who has the keyboard, and what sends the orb away. The state
// itself (app/orb.js), its wiring in main.js, the window's shape and the page.
// Fake windows and fake drivers only.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { Orb } = require("../app/orb");
const { BarBounds, orb: orbSize, shape } = require("../app/bar-bounds");
const { entries } = require("../app/presence");
const { loadMain, desk, until } = require("./fixtures/main-harness");

function fakeOrb(t) {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const log = [];
  const now = { away: false, live: false, parked: false };
  const win = {
    visible: true,
    focused: false,
    isDestroyed: () => false,
    isVisible: () => win.visible,
    isFocused: () => win.focused,
    hide() {
      log.push("hide");
      win.visible = win.focused = false;
    },
    showInactive() {
      log.push("showInactive");
      win.visible = true;
    },
    focus: () => assert.fail("the orb never takes the keyboard"),
    show: () => assert.fail("the orb never takes the keyboard"),
  };
  const orb = new Orb({
    win,
    tell: (resting) => log.push(resting ? "orb" : "bar"),
    activates: (on) => log.push("activates " + on),
    protect: () => log.push("protected " + orb.resting),
    away: () => now.away,
    live: () => now.live,
    parked: () => now.parked,
    keyboardBack: () => (log.push("keyboard back"), (win.focused = false)),
    opened: () => log.push("opened"),
    rested: () => log.push("rested"),
  });
  return { orb, win, now, log, pass: (ms = 200) => t.mock.timers.tick(ms) };
}

test("a click elsewhere brings the orb back, and it can't take the keyboard or be in a picture", (t) => {
  const { orb, win, log, pass } = fakeOrb(t);
  win.focused = true;
  orb.settle();
  pass();
  assert.equal(orb.open, true, "a bar with the keyboard stays open");
  win.focused = false;
  orb.settle();
  pass();
  assert.equal(orb.open, false);
  assert.equal(win.visible, true);
  assert.deepEqual(log, ["activates false", "orb", "protected true", "rested"]);
});

test("what is live, or typed, keeps the bar open", (t) => {
  const { orb, now, pass } = fakeOrb(t);
  for (const key of ["live", "parked"]) {
    now[key] = true;
    orb.settle();
    pass();
    assert.equal(orb.resting, false, key);
    now[key] = false;
  }
  orb.hold(true, false);
  orb.settle();
  pass();
  assert.equal(orb.resting, false);
  // It looks again after the wait: something can begin meanwhile.
  orb.hold(false, false);
  now.live = true;
  pass();
  assert.equal(orb.resting, false);
  now.live = false;
  orb.settle();
  pass();
  assert.equal(orb.resting, true);
});

test("Escape gives the keyboard back at once, and typed words stay on screen", (t) => {
  const { orb, win, log, pass } = fakeOrb(t);
  win.focused = true;
  orb.hold(true, false);
  orb.close();
  assert.deepEqual(log, ["keyboard back"]);
  pass();
  assert.equal(orb.open, true);
  orb.hold(false, false);
  pass();
  assert.equal(orb.resting, true);
});

test("a keyboard Windows leaves with the bar is taken away, never kept by the orb", (t) => {
  const { orb, win, log, pass } = fakeOrb(t);
  win.focused = true;
  orb.keyboardBack = () => {};
  orb.close();
  pass();
  assert.equal(orb.resting, true);
  assert.equal(win.focused, false);
  assert.ok(log.indexOf("hide") < log.indexOf("showInactive"));
});

test("something live wakes it without the keyboard, a note only an orb in sight", (t) => {
  const { orb, win, log, pass } = fakeOrb(t);
  orb.rest();
  log.length = 0;
  orb.hold(true, true);
  assert.equal(orb.open, true);
  assert.deepEqual(log, ["activates true", "protected false", "bar", "opened"]);
  orb.hold(false, false);
  pass();
  orb.sendAway();
  assert.equal(win.visible, false);
  orb.hold(true, false);
  assert.equal(orb.resting, true, "a note leaves it away");
  orb.hold(true, true);
  assert.equal(orb.open, true, "anything live brings it back");
});

test("sent away, gaming mode or a full-screen app: out of sight until it may come back", (t) => {
  const { orb, win, now, pass } = fakeOrb(t);
  now.away = true;
  orb.settle();
  pass();
  assert.deepEqual([orb.resting, win.visible], [true, false]);
  now.away = false;
  orb.refresh();
  assert.equal(win.visible, true);
  orb.sendAway();
  orb.refresh();
  assert.equal(win.visible, false, "the person's wish stays");
  orb.unrest();
  win.visible = true;
  orb.settle();
  pass();
  assert.equal(win.visible, true, "until they open Aether");
});

test("at start it never takes the keyboard, and a problem already on it shows", (t) => {
  const { orb, win } = fakeOrb(t);
  win.visible = false;
  orb.hold(true, true);
  orb.begin();
  assert.deepEqual([orb.open, win.focused], [true, false]);
});

test("at rest it waits for nothing: no timer is left", (t) => {
  const { orb, win, pass } = fakeOrb(t);
  win.visible = false;
  orb.begin();
  assert.deepEqual([orb.resting, win.visible, orb.timer], [true, true, null]);
  orb.settle();
  assert.equal(orb.timer, null);
  pass();
  // Nothing in the page or its module repeats either.
  const source = fs.readFileSync(require.resolve("../app/orb"), "utf8");
  assert.doesNotMatch(source, /setInterval|requestAnimationFrame/);
});

// main.js with its real orb.
function real(t, driver = {}) {
  const calls = [];
  const main = loadMain(t, {
    platform: "win32",
    escape: true,
    driver: desk({
      activates: (_, on) => calls.push("activates " + on),
      focus: () => calls.push("focus"),
      ...driver,
    }),
  });
  const { bar } = main;
  bar.setBounds = () => {};
  bar.setShape = (rects) => (bar.shape = rects);
  bar.blur = () => (bar.focused = false);
  bar.focus = () => (bar.focused = true);
  const { hide } = bar;
  bar.hide = () => ((bar.focused = false), hide());
  const orb = main.inside.useOrb();
  // The page says so once its field is empty.
  main.send("held", false, false);
  const rested = async () => {
    for (let i = 0; i < 100 && !orb.resting; i++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    return orb.resting;
  };
  t.after(() => orb.unrest());
  return { main, bar, orb, calls, rested };
}

test("Escape in the bar: the orb, the keyboard back, and a second Escape hides it", async (t) => {
  const { main, bar, orb, calls, rested } = real(t);
  await main.inside.show({ listen: false });
  assert.equal(bar.focused, true);
  main.send("hide");
  assert.equal(await rested(), true);
  assert.deepEqual(
    [bar.focused, bar.visible, bar.leftOut],
    [false, true, true],
  );
  assert.ok(calls.includes("focus"), "the app before it has the keyboard");
  assert.equal(calls.at(-1), "activates false");
  main.shortcuts.held.get("Escape")();
  assert.deepEqual([orb.resting, bar.visible], [true, false]);
  // Ctrl + Space or the tray brings it back as the bar.
  await main.inside.show({ listen: false });
  assert.equal(orb.open, true);
  assert.equal(bar.leftOut, false);
  assert.equal(calls.at(-1), "activates true");
});

test("a click on the orb opens the bar, and nobody else can", async (t) => {
  const { main, orb, rested } = real(t);
  main.inside.setConfig({ onboarded: true });
  orb.settle();
  await rested();
  main.ipcMain.emit("open", { sender: {}, senderFrame: {} });
  assert.equal(orb.resting, true);
  main.send("open");
  assert.equal(orb.open, true);
  main.send("open");
  assert.equal(orb.open, true);
});

test("a request opens the bar before anything is looked at, and it rests afterwards", async (t) => {
  const { main, bar, orb, rested } = real(t);
  orb.settle();
  await rested();
  main.inside.setWorking({
    update: () => {},
    look: (read) => read(),
    close() {},
  });
  const done = main.command("scroll down");
  const during = orb.open;
  await done;
  assert.equal(during, true);
  assert.equal(bar.focused, false, "it never took the keyboard");
  main.send("held", false, false);
  assert.equal(await rested(), true);
});

test("an app that fills the screen hides the orb, also when the keyboard goes back to it", async (t) => {
  let full = true;
  const { main, bar, orb, rested } = real(t, { fullScreenApp: () => full });
  await main.inside.show({ listen: false });
  // Windows no longer calls it full screen while the bar has the keyboard.
  full = false;
  main.send("hide");
  await rested();
  assert.deepEqual([orb.resting, bar.visible], [true, false]);
  // Opened again after that app has gone: nothing remembers it.
  await main.inside.show({ listen: false });
  main.send("hide");
  await rested();
  assert.deepEqual([orb.resting, bar.visible], [true, true]);
});

test("gaming mode hides the orb, and leaving it brings the orb back", async (t) => {
  const { main, bar, orb, rested } = real(t);
  const store = main.inside.stored();
  const { ok, id } = store.add("modeOn", { mode: "gaming", changes: [] });
  assert.equal(ok, true);
  orb.settle();
  assert.equal(await rested(), true);
  assert.equal(bar.visible, false);
  store.remove("modeOn", id);
  await main.inside.show({ listen: false });
  main.send("hide");
  await rested();
  assert.equal(bar.visible, true);
  // At rest the bar isn't open: nothing about it counts as on screen.
  assert.equal(main.inside.perfState(), "hidden/idle");
});

test("the tray offers Hide Aether only when it can be hidden", () => {
  const state = { tr: (text) => text, keys: [], settings: true, updates: true };
  const ids = (extra) => entries({ ...state, ...extra }).map((item) => item.id);
  assert.deepEqual(ids({ hide: true }).slice(-3), [undefined, "hide", "quit"]);
  assert.ok(!ids({}).includes("hide"));
});

test("clicks count only on the glass: a circle at rest, the bar and its card when open", () => {
  const inside = (rects, x, y) =>
    rects.some(
      (r) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height,
    );
  const ring = shape(orbSize, 42);
  for (let y = 0; y < 42; y++)
    for (let x = 0; x < 42; x++) {
      const far = Math.hypot(x + 0.5 - 21, y + 0.5 - 21);
      // All of the glass and its margin, and no corner.
      if (far < 20.5) assert.ok(inside(ring, x, y), x + "," + y);
      if (far > 23) assert.ok(!inside(ring, x, y), x + "," + y);
    }
  // The dot of an offer: 10 across, 7 in from the window, and its two rings.
  const dot = 42 - 7 - 5;
  for (let y = 0; y < 42; y++)
    for (let x = 0; x < 42; x++)
      if (Math.hypot(x + 0.5 - dot, y + 0.5 - dot) < 7.5)
        assert.ok(inside(ring, x, y), "the dot at " + x + "," + y);
  const open = shape({ width: 352, height: 200 }, 320);
  for (const [x, y, counts] of [
    [176, 21, true],
    [18, 21, true],
    [8, 21, false], // beside the bar
    [176, 46, false], // between the bar and the card
    [4, 100, true],
    [0, 199, false], // the card's corner
  ])
    assert.equal(inside(open, x, y), counts, x + "," + y);
  // Settings in the bar has no bar row.
  assert.equal(inside(shape({ width: 352, height: 200 }, 0), 176, 2), true);
});

test("a warning's dot is the amber itself, which glass doesn't change", () => {
  const css = fs.readFileSync(path.join(__dirname, "../app/bar.css"), "utf8");
  assert.match(css, /:root \{\s+--offer-warn: var\(--color-warn\);/);
  const from = css.indexOf('[data-offer="warn"]::after');
  assert.match(css.slice(from, css.indexOf("}", from)), /var\(--offer-warn\)/);
});

test("the orb rests where the bar was, and doesn't creep at any scale", () => {
  const work = { x: -1440, y: 30, width: 1440, height: 850 };
  for (const scale of [1, 1.25, 1.5, 1.75, 2, 2.25]) {
    // Windows keeps whole pixels, so Electron can hand back another DIP.
    const back = (b) => ({
      ...b,
      x: Math.floor(Math.floor(b.x * scale) / scale),
      y: Math.floor(Math.floor(b.y * scale) / scale),
    });
    const bar = new BarBounds();
    const dropped = { x: -1100, y: 407, width: 320, height: 42 };
    let now = bar.place(work, dropped, dropped);
    const middle = now.x + 160;
    for (let i = 0; i < 50; i++) {
      now = bar.place(work, back(now), orbSize);
      assert.equal(now.width, 42);
      assert.equal(now.x + 21, middle, scale + " at rest");
      now = bar.place(work, back(now), { width: 320, height: 42 });
      assert.equal(now.x + 160, middle, scale + " open");
      assert.equal(now.y, 407);
    }
  }
  // At the very edge of a display it stays on it.
  const edge = new BarBounds();
  edge.place(work, { x: -300, y: 838, width: 320, height: 42 });
  const orb = edge.place(work, null, orbSize);
  assert.ok(orb.x >= work.x && orb.x + 42 <= work.x + work.width);
});

test("the page draws one named button at rest, and nothing that moves", () => {
  const read = (name) =>
    fs.readFileSync(path.join(__dirname, "../app", name), "utf8");
  assert.match(
    read("bar.html"),
    /<button id="orb" type="button" aria-label="Ask Aether"/,
  );
  const css = read("bar.css");
  assert.match(
    css,
    /\.windows\.orb #command > :not\(#bead, #orb\)[^{]*\{\s+display: none !important/,
  );
  // Dragging would swallow the click.
  assert.match(css, /\.windows\.orb #bead \{\s+-webkit-app-region: no-drag/);
  for (const [, body] of css.matchAll(/\.orb[^{}]*\{([^{}]*)\}/g))
    assert.doesNotMatch(body, /animation|transition/);
});

const pausedEnd = { kind: "paused", text: "Paused · You took control" };
const uiSent = (main) =>
  main.sent.filter(([channel]) => channel === "ui").map(([, name]) => name);

test("a pause ends when the person closes the bar, stops, or opens it again", async (t) => {
  const { main, bar, orb, rested } = real(t);
  const pause = async () => {
    await main.inside.show({ listen: false });
    main.inside.finish(pausedEnd.text, "paused");
    main.send("held", true, true);
    main.sent.length = 0;
  };
  // Escape: the page lets go of the pause, then the bar rests.
  await pause();
  assert.equal(main.inside.presenceState().hide, true, "the tray can hide it");
  main.send("hide");
  assert.ok(uiSent(main).includes("unpause"));
  main.send("held", false, false);
  assert.equal(await rested(), true);
  // Stop.
  await pause();
  main.send("stop");
  assert.ok(uiSent(main).includes("unpause"));
  // Ctrl + Space while another app has the keyboard starts something new.
  await pause();
  bar.focused = false;
  await main.inside.show();
  assert.equal(orb.open, true);
  assert.ok(uiSent(main).includes("opened"));
  // Said once: a bar that is open without a pause is only brought forward.
  main.sent.length = 0;
  bar.focused = false;
  await main.inside.show();
  main.send("stop");
  assert.ok(!uiSent(main).some((name) => /^(opened|unpause)$/.test(name)));
});

test("a full-screen app that has gone doesn't keep the orb away", async (t) => {
  let full = true;
  const { main, bar, orb, rested } = real(t, { fullScreenApp: () => full });
  orb.settle();
  await rested();
  await main.inside.show({ listen: false });
  main.send("held", true, true);
  // The person leaves full screen, then clicks into the bar, still open.
  bar.focused = false;
  full = false;
  await new Promise((resolve) => setTimeout(resolve, 260));
  bar.focused = true;
  main.send("held", false, false);
  main.send("hide");
  await rested();
  assert.deepEqual([orb.resting, bar.visible], [true, true]);
  // Gone while the bar had the keyboard: Aether looks once more, a moment
  // after the keyboard went back.
  full = true;
  await main.inside.show({ listen: false });
  full = false;
  main.send("hide");
  await rested();
  assert.equal(bar.visible, false);
  await until(() => bar.visible, 3000);
  assert.equal(orb.resting, true);
});

test("a crosshair over the screen leaves the orb in sight, and a real full-screen app doesn't", async (t) => {
  t.mock.timers.enable({ apis: ["setInterval"] });
  let busy = true,
    covers = false,
    looks = 0;
  const { main, bar, orb, rested } = real(t, {
    screenBusy: () => busy,
    fullScreenApp: () => (looks++, covers),
  });
  const { fullScreenTold } = main.inside;
  orb.settle();
  await rested();
  // Windows says “full screen” because of the crosshair: checked, not believed.
  fullScreenTold(true);
  assert.deepEqual([orb.resting, bar.visible], [true, true]);
  // It says nothing new when a video fills the screen, so the orb looks.
  covers = true;
  t.mock.timers.tick(2000);
  assert.equal(bar.visible, false);
  covers = false;
  t.mock.timers.tick(2000);
  assert.equal(bar.visible, true);
  // Opening Aether always shows it.
  covers = true;
  t.mock.timers.tick(2000);
  await main.inside.show({ listen: false });
  assert.deepEqual([orb.open, bar.visible], [true, true]);
  // Nothing looks any more once Windows calls the screen free.
  covers = busy = false;
  main.send("hide");
  await rested();
  fullScreenTold(false);
  const before = looks;
  t.mock.timers.tick(20_000);
  assert.equal(looks, before);
  assert.equal(bar.visible, true);
});

test("a click on the orb remembers the app in front, even if it takes the keyboard", async (t) => {
  let front = "Word";
  const back = [];
  const { main, bar, rested } = real(t, {
    active: () => front,
    focus: (window) => back.push(window),
  });
  await main.inside.show({ listen: false });
  main.send("hide");
  await rested();
  front = "Notepad";
  // Windows asks the orb before the click can activate it.
  main.inside.orbPressed();
  front = "Aether";
  bar.focused = true;
  await main.inside.show({ listen: false });
  back.length = 0;
  main.send("hide");
  assert.equal(back[0], "Notepad");
});

test("the bar stays open while numbers are on screen", async (t) => {
  const { main, orb, rested } = real(t);
  main.inside.numbers.targets = [{}];
  orb.settle();
  assert.equal(await rested(), false);
  main.inside.numbers.clear();
  main.inside.numbers.expire();
  main.send("held", false, false);
  assert.equal(await rested(), true);
});

test("a held Escape is one press: it never sends the orb away", async (t) => {
  let down = true;
  const { main, bar, orb, rested } = real(t, { escapeHeld: () => down });
  await main.inside.show({ listen: false });
  main.send("hide");
  await rested();
  const escape = main.shortcuts.held.get("Escape");
  escape();
  escape();
  assert.deepEqual([orb.resting, bar.visible], [true, true]);
  down = false;
  await new Promise((resolve) => setTimeout(resolve, 60));
  escape();
  assert.equal(bar.visible, false);
});

test("when Windows' taskbar starts again, the bar asks to be told again", (t) => {
  // The real driver over a fake Windows: which functions it calls, and with what.
  const calls = [];
  let quns = 3;
  const answers = {
    RegisterWindowMessageW: () => 0xc123,
    SHAppBarMessage: (message) => (calls.push(message), 1),
    SHQueryUserNotificationState: (out) => ((out[0] = quns), 0),
  };
  const koffi = {
    load: () => ({
      func: (signature) => {
        const name = /(\w+)\(/.exec(signature)[1];
        return answers[name] ?? (() => 0);
      },
    }),
  };
  const real = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: "win32" });
  const paths = [require.resolve("koffi"), require.resolve("../app/native")];
  const before = paths.map((id) => require.cache[id]);
  t.after(() => {
    Object.defineProperty(process, "platform", real);
    paths.forEach((id, i) =>
      before[i] ? (require.cache[id] = before[i]) : delete require.cache[id],
    );
  });
  require.cache[paths[0]] = { loaded: true, exports: koffi };
  delete require.cache[paths[1]];
  const driver = require("../app/native");
  const hooks = new Map();
  const told = [];
  const stop = driver.watchFullScreen(
    {
      getNativeWindowHandle: () => Buffer.alloc(8),
      hookWindowMessage: (id, fn) => hooks.set(id, fn),
    },
    (on) => told.push(on),
  );
  assert.deepEqual(calls, [0]);
  hooks.get(0xc123)();
  assert.deepEqual(calls, [0, 0]);
  assert.deepEqual(told, [true], "and what is true now is read again");
  quns = 5;
  hooks.get(0xc123)();
  assert.deepEqual(told, [true, false]);
  stop();
  assert.equal(calls.at(-1), 1);
});

test("Windows says when the battery changes, and what is left in it", (t) => {
  // The real driver over a fake Windows (as above), and only its own window.
  const calls = [];
  let power = [0, 0, 20];
  let handle = 77;
  const answers = {
    RegisterPowerSettingNotification: (...args) => (calls.push(args), handle),
    UnregisterPowerSettingNotification: (...args) => (calls.push(args), 1),
    GetSystemPowerStatus: (data) => (power.forEach((v, i) => (data[i] = v)), 1),
  };
  const real = Object.getOwnPropertyDescriptor(process, "platform");
  Object.defineProperty(process, "platform", { value: "win32" });
  const paths = [require.resolve("koffi"), require.resolve("../app/native")];
  const before = paths.map((id) => require.cache[id]);
  t.after(() => {
    Object.defineProperty(process, "platform", real);
    paths.forEach((id, i) =>
      before[i] ? (require.cache[id] = before[i]) : delete require.cache[id],
    );
  });
  require.cache[paths[0]] = {
    loaded: true,
    exports: {
      decode: () => "window",
      load: () => ({
        func: (signature) => {
          const name = /(\w+)\(/.exec(signature)[1];
          return answers[name] ?? (() => 0);
        },
      }),
    },
  };
  delete require.cache[paths[1]];
  const driver = require("../app/native");
  const plain = { onBattery: true, percent: 20, saving: false };
  assert.deepEqual(driver.powerStatus(), plain);
  // Energy saver is on.
  power = [0, 4, 20, 1];
  assert.deepEqual(driver.powerStatus(), { ...plain, saving: true });
  power = [1, 8, 100];
  assert.deepEqual(driver.powerStatus(), {
    onBattery: false,
    percent: 100,
    saving: false,
  });
  // A level or a charger that Windows doesn't know.
  power = [0, 0, 255];
  assert.equal(driver.powerStatus().percent, null);
  power = [255, 0, 50];
  assert.equal(driver.powerStatus(), null);
  const hooks = new Map();
  let told = 0;
  const win = {
    isDestroyed: () => false,
    getNativeWindowHandle: () => Buffer.alloc(8),
    hookWindowMessage: (id, fn) => hooks.set(id, fn),
    unhookWindowMessage: (id) => hooks.delete(id),
  };
  const end = driver.watchPower(win, () => told++);
  assert.deepEqual(calls[0].slice(0, 1).concat(calls[0].slice(2)), [
    "window",
    0,
  ]);
  assert.equal(calls[0][1].toString("hex"), "4180ada75ab4ae4c87a3eecbb468a9e1");
  hooks.get(0x218)();
  assert.equal(told, 1);
  end();
  assert.deepEqual([calls[1], hooks.size], [[77], 0]);
  handle = 0;
  assert.equal(
    driver.watchPower(win, () => {}),
    null,
  );
  assert.equal(hooks.size, 0);
});

test("the light behind the words is the soft one, and is off without motion", () => {
  const css = fs.readFileSync(path.join(__dirname, "../app/glass.css"), "utf8");
  const [, light] = /\.glass \.shim::before \{([^}]*)\}/.exec(css);
  assert.match(light, /var\(--color-iris-soft\) 50%/);
  // As specific as the rule that turns it on, and after it.
  const on = css.indexOf('.glass[data-state="thinking"] .shim::before {');
  const off = css.indexOf(".glass[data-state] .shim::before {\n    opacity: 0");
  assert.ok(on > 0 && off > css.lastIndexOf("prefers-reduced-motion: reduce"));
  assert.ok(off > on);
});
