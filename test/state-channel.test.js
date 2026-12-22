// Phase 2C: the main-to-bar "state" channel. The bar may only receive it, only
// a presentation value that passes the preload's shape check reaches the page,
// the bar gets the current snapshot each time its page loads, and the plan's
// length is passed on while a known batch runs. Fake drivers and a fake AI.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const {
  loadMain,
  on,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");

function preload(file, frames = []) {
  const exposed = {};
  const calls = [];
  const ipcRenderer = {
    on: (...args) => calls.push(["on", ...args]),
    send: (...args) => calls.push(["send", ...args]),
    invoke: (...args) => calls.push(["invoke", ...args]),
  };
  const filename = path.join(__dirname, "../app", file);
  vm.runInNewContext(
    fs.readFileSync(filename, "utf8"),
    {
      Uint8Array,
      requestAnimationFrame: (fn) => frames.push(fn),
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
  return { exposed, calls };
}

const idle = () => ({
  state: "idle",
  text: "",
  progress: null,
  canStop: false,
  recovery: [],
  heard: false,
});

function received() {
  const { exposed, calls } = preload("preload.js");
  const got = [];
  const raw = [];
  // The preload runs in its own realm: compare plain copies.
  exposed.sky.on("state", (value) => {
    raw.push(value);
    got.push(structuredClone(value));
  });
  const listeners = calls.filter(([m, c]) => m === "on" && c === "state");
  assert.equal(listeners.length, 1);
  const deliver = (...args) => listeners[0][2]({ sender: {} }, ...args);
  return { got, raw, deliver, calls };
}

test("the strip behind the bar only comes in, whole or as null", () => {
  const { exposed, calls } = preload("preload.js");
  const got = [];
  // The page gets a copy, as it does from Electron.
  exposed.sky.on("behind", (value) => got.push(structuredClone(value)));
  const [[, , deliver]] = calls.filter(
    ([m, c]) => m === "on" && c === "behind",
  );
  const picture = () => ({
    ...{ width: 3, height: 2 },
    data: new Uint8Array(24).fill(77),
  });
  const strip = picture();
  exposed.sky.send("behind", null);
  exposed.sky.invoke("behind");
  assert.equal(calls.length, 1, "nothing goes out on it");
  deliver({}, null);
  deliver({}, strip);
  for (const wrong of [
    undefined,
    {},
    { ...strip, width: 0 },
    { ...strip, height: 2.5 },
    { ...strip, width: 9000, height: 9000 },
    { ...strip, data: new Uint8Array(23) },
    { ...strip, data: "x".repeat(24) },
  ])
    deliver({}, wrong);
  assert.deepEqual(got, [null, picture()]);
  assert.ok(
    strip.data.every((byte) => byte === 0),
    "its own copy is blanked",
  );
});

test("the bar receives a valid state, without the Electron event", () => {
  const { got, raw, deliver } = received();
  const value = {
    ...idle(),
    state: "executing",
    text: "Typing",
    progress: { step: 1, of: 3 },
    canStop: true,
  };
  deliver(value);
  assert.equal(got.length, 1);
  assert.deepEqual(got[0], value);
  // A copy: the page can't hold on to the main process's own value.
  assert.notEqual(raw[0], value);
  const error = {
    ...idle(),
    state: "error",
    title: "That didn’t work",
    text: "Try again.",
    recovery: ["retry", "dismiss"],
  };
  deliver(error);
  assert.deepEqual(got[1], error);
});

test("the preload drops a state of the wrong shape", () => {
  const { got, deliver } = received();
  const bad = [
    undefined,
    null,
    "idle",
    [],
    { ...idle(), state: "approved" },
    { ...idle(), state: "__proto__" },
    { ...idle(), text: 7 },
    { ...idle(), text: "x".repeat(70 * 1024) },
    { ...idle(), canStop: "yes" },
    { ...idle(), state: "executing", canStop: false },
    { ...idle(), heard: 1 },
    { ...idle(), recovery: ["retry", "run"] },
    { ...idle(), recovery: "retry" },
    { ...idle(), recovery: new Array(20).fill("retry") },
    { ...idle(), progress: { step: 1, of: 2 } },
    {
      ...idle(),
      state: "executing",
      canStop: true,
      progress: { step: 3, of: 2 },
    },
    {
      ...idle(),
      state: "executing",
      canStop: true,
      progress: { step: 0, of: 2 },
    },
    {
      ...idle(),
      state: "executing",
      canStop: true,
      progress: { step: 1.5, of: 2 },
    },
    { ...idle(), state: "executing", canStop: true, progress: [1, 2] },
    { ...idle(), title: 3 },
    { ...idle(), approve: true },
    { ...idle(), extra: "x" },
  ];
  for (const value of bad) deliver(value);
  // Only the first argument counts: nothing rides along.
  deliver(idle(), "approve");
  assert.equal(got.length, 1);
  assert.deepEqual(got[0], idle());
});

test("the state channel only goes from the main process to the bar", () => {
  const { exposed, calls } = preload("preload.js");
  exposed.sky.send("state", idle());
  exposed.sky.invoke("state", idle());
  for (const channel of ["approve", "approval", "state:set", "review"]) {
    exposed.sky.send(channel, true);
    exposed.sky.invoke(channel, true);
  }
  assert.deepEqual(calls, []);
  // Setup and the tray menu have their own preloads and never get it.
  const setup = preload("setup-preload.js");
  setup.exposed.sky.on(() => {});
  setup.exposed.sky.send("state", idle());
  setup.exposed.sky.invoke("state");
  assert.deepEqual(
    setup.calls.map(([m, c]) => [m, c]),
    [["on", "setup"]],
  );
  const menu = preload("menu-preload.js");
  menu.exposed.menuBridge.items(() => {});
  assert.deepEqual(
    menu.calls.map(([m, c]) => [m, c]),
    [["on", "menu:items"]],
  );
});

test("the main process takes no state or approval from any renderer", (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  for (const channel of ["state", "approve", "approval"])
    assert.equal(main.ipcMain.listenerCount(channel), 0, channel);
  // Every "state" message main.js sends goes to the bar's own page.
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  const sends = [...source.matchAll(/(\w+(?:\.\w+)*)\(\s*"state"/g)].map(
    ([, fn]) => fn,
  );
  assert.deepEqual([...new Set(sends)], ["toBar"]);
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 10));

test("the bar gets the current state each time its page loads", async (t) => {
  const main = loadMain(t, { platform: "linux", driver: desk() });
  assert.equal(typeof main.inside.barLoaded, "function");
  const before = on(main.sent, "state").length;
  main.inside.barLoaded();
  await settle();
  const first = on(main.sent, "state");
  assert.equal(first.length, before + 1);
  assert.equal(first.at(-1)[0].state, "idle");
  // A reload: the page lost what it had, so it is sent again.
  main.inside.barLoaded();
  await settle();
  assert.equal(on(main.sent, "state").length, before + 2);
  // The startup wiring listens on every load, not only the first one.
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  assert.match(source, /bar\.webContents\.on\("did-finish-load", barLoaded\)/);
});

test("Claude's steps are counted without a total, a quick command has one", async (t) => {
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    approve: async () => true,
    client: fakeClient((client) =>
      client.act([
        { action: "open", text: "chrome" },
        { action: "open", text: "notes" },
      ]),
    ),
  });
  main.inside.setConfig({ reviewMode: "all" });
  main.inside.setVerify(async () => ({ verdict: "verified", observed: true }));
  main.command("Get two apps ready");
  await untilEnded(main);
  await settle();
  const progress = on(main.sent, "state")
    .map(([value]) => value.progress)
    .filter(Boolean);
  assert.ok(progress.length > 0, "no progress was sent");
  // The model may still ask for more, so nobody knows how many there will be.
  assert.deepEqual(progress[0], { step: 1, of: null });
  assert.ok(progress.every((p) => p.of === null));
  // The second number shows while the second step is worked on, not after it.
  assert.equal(progress.at(-1).step, 2);
  // Every state the main process sent passes the preload's check.
  const { got, deliver } = received();
  for (const [value] of on(main.sent, "state")) deliver(value);
  assert.equal(got.length, on(main.sent, "state").length);
  // Once the request has ended, no plan length is left over.
  assert.equal(on(main.sent, "state").at(-1)[0].progress, null);
  // The person's own two steps are the whole plan. One step is never "1 of 1".
  const first = { action: "open", text: "chrome" };
  for (const [steps, expected] of [
    [
      [first, first],
      [1, 2],
    ],
    [[first], []],
  ]) {
    main.sent.length = 0;
    await main.inside.runBatch(steps, true, undefined, {
      own: true,
      task: main.tasks.create({ objective: "own" }),
    });
    await settle();
    const own = on(main.sent, "state")
      .map(([value]) => value.progress)
      .filter(Boolean);
    assert.deepEqual([...new Set(own.map((p) => p.step))], expected);
    assert.ok(own.every((p) => p.of === 2));
  }
});

test("only the preload acknowledges a clear after a plain frame", () => {
  const frames = [];
  const { exposed, calls } = preload("preload.js", frames);
  let plain = false;
  exposed.sky.on("behind", (v) => (plain = v === null));
  const [[, , deliver]] = calls;
  exposed.sky.send("glass-cleared", 7);
  deliver({}, null, 7);
  assert.ok(plain);
  frames.shift()();
  assert.equal(calls.length, 1);
  frames.shift()();
  assert.deepEqual(calls[1], ["send", "glass-cleared", 7]);
});

test("the page can ask for the picture again, with nothing in it", () => {
  const { exposed, calls } = preload("preload.js");
  const again = exposed.sky.on("behind", () => {});
  exposed.sky.send("glass-again");
  assert.equal(calls.length, 1);
  again("words", new Uint8Array(4));
  assert.deepEqual(calls[1], ["send", "glass-again"]);
});

test("a throwing page cannot skip the preload wipe", () => {
  const { exposed, calls } = preload("preload.js");
  exposed.sky.on("behind", () => {
    throw Error("page");
  });
  const [[, , deliver]] = calls;
  const data = new Uint8Array(4).fill(5);
  assert.throws(() => deliver({}, { width: 1, height: 1, data }));
  assert.ok(data.every((n) => n === 0));
});
