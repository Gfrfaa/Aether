// DM4 · The Device screen (PRODUCT.md DEVICE-27 to DEVICE-31): the six facts,
// what SkyFall changed since it started with Undo where Windows still allows
// it, the journal's history and the playbooks. Facts are read only while the
// sheet is showing; the view never carries a value, a name or a path.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createDeviceScreen,
  screenActs,
  deviceScreenCommand,
  kinds,
} = require("../app/device/screen");

const tr = (text, values = {}) =>
  "T:" + text.replace(/\{(\w+)\}/g, (_, key) => String(values[key]));

function setup({ entries = [], last = null, books, platform = "win32" } = {}) {
  const log = { reads: [], sent: [], removed: [] };
  const timers = new Set();
  const clock = {
    setInterval(fn, ms) {
      const timer = { fn, ms };
      timers.add(timer);
      return timer;
    },
    clearInterval(timer) {
      timers.delete(timer);
    },
    tick: async () => {
      for (const timer of [...timers]) await timer.fn();
    },
  };
  const playbooks = books ?? {
    list: () => [
      {
        id: "builtin-quiet-mode",
        name: "Quiet mode",
        builtin: true,
        steps: [{ tool: "sound.set_mute", on: true }],
      },
      {
        id: "0000000a-0000-0000-0000-000000000000",
        name: "Mine",
        builtin: false,
        steps: [{ tool: "device.cpu" }, { tool: "temp.clean" }],
      },
    ],
    remove: (id, options) => {
      log.removed.push([id, options]);
      return { ok: true };
    },
  };
  const screen = createDeviceScreen({
    read: async (kind) => {
      log.reads.push(kind);
      return { kind };
    },
    say: (kind) => kind + " words.",
    journal: { list: () => entries },
    lastChange: () => last,
    playbooks,
    send: (view) => log.sent.push(view),
    tr,
    platform,
    startedAt: 1000,
    now: () => Date.UTC(2026, 11, 20, 14, 2),
    interval: 10000,
    clock,
  });
  return { screen, log, timers, clock };
}
const settle = () => new Promise((resolve) => setImmediate(resolve));

test("its acts are a short fixed list, and typed words open it", () => {
  assert.deepEqual(screenActs, [
    "dev-open",
    "dev-live",
    "dev-close",
    "dev-undo",
    "play-show",
    "play-hide",
    "play-run",
    "play-delete",
  ]);
  for (const words of ["device", "Device", "open device", "show my device"])
    assert.equal(deviceScreenCommand(words), true, words);
  for (const words of ["playbooks", "show playbooks"])
    assert.equal(deviceScreenCommand(words), true, words);
  for (const words of ["device driver update", "what's using my memory", ""])
    assert.equal(deviceScreenCommand(words), false, words);
  assert.deepEqual(kinds, [
    "cpu",
    "memory",
    "gpu",
    "disks",
    "battery",
    "uptime",
  ]);
});

test("nothing is read until the sheet says it is showing, and nothing once it is hidden", async () => {
  const s = setup();
  s.screen.action("dev-open", "all");
  await settle();
  assert.deepEqual(s.log.reads, []);
  assert.equal(s.log.sent.at(-1).open, true);
  s.screen.action("dev-live", "on");
  await settle();
  await settle();
  assert.deepEqual(s.log.reads, kinds);
  assert.equal(s.timers.size, 1);
  assert.equal([...s.timers][0].ms, 10000);
  s.screen.action("dev-live", "off");
  assert.equal(s.timers.size, 0);
  const before = s.log.reads.length;
  await s.clock.tick();
  await settle();
  assert.equal(s.log.reads.length, before);
  // Live without the sheet open does nothing either.
  s.screen.action("dev-close", "all");
  s.screen.action("dev-live", "on");
  await settle();
  assert.equal(s.log.reads.length, before);
  assert.equal(s.timers.size, 0);
});

test("stop (emergency stop, hiding the bar, quitting) ends the reading at once", async () => {
  const s = setup();
  s.screen.action("dev-open", "all");
  s.screen.action("dev-live", "on");
  await settle();
  s.screen.stop();
  assert.equal(s.timers.size, 0);
  const before = s.log.reads.length;
  await s.clock.tick();
  await settle();
  assert.equal(s.log.reads.length, before);
  s.screen.action("dev-live", "on");
  await settle();
  assert.equal(s.log.reads.length, before);
});

test("facts appear in SkyFall's words; a failed read says so", async () => {
  const s = setup();
  s.screen.action("dev-open", "all");
  s.screen.action("dev-live", "on");
  await settle();
  await settle();
  const { facts } = s.log.sent.at(-1);
  assert.deepEqual(
    facts.map((f) => f.words),
    kinds.map((k) => k + " words."),
  );
  assert.equal(facts[0].label, "T:Processor");
  const broken = createDeviceScreen({
    read: async () => {
      throw Error("boom C:\\Users\\me\\secret.txt");
    },
    say: () => "never",
    journal: { list: () => [] },
    lastChange: () => null,
    playbooks: { list: () => [], remove: () => ({ ok: false }) },
    send: (view) => s.log.sent.push(view),
    tr,
    platform: "win32",
    startedAt: 0,
    clock: s.clock,
  });
  broken.action("dev-open", "all");
  broken.action("dev-live", "on");
  await settle();
  await settle();
  const shown = JSON.stringify(s.log.sent.at(-1));
  assert.match(shown, /SkyFall couldn’t read that from Windows/);
  assert.doesNotMatch(shown, /secret|boom/);
});

test("off Windows it says so and reads nothing", async () => {
  const s = setup({ platform: "linux" });
  s.screen.action("dev-open", "all");
  s.screen.action("dev-live", "on");
  await settle();
  assert.deepEqual(s.log.reads, []);
  assert.match(
    JSON.stringify(s.log.sent.at(-1)),
    /SkyFall reads device facts on Windows only/,
  );
});

const entries = [
  {
    id: "1",
    createdAt: 500,
    tool: "network.set_wifi",
    tier: 1,
    outcome: "intended",
  },
  {
    id: "2",
    createdAt: 501,
    tool: "network.set_wifi",
    tier: 1,
    outcome: "undone",
    undoable: false,
    intent: "1",
  },
  {
    id: "3",
    createdAt: 600,
    tool: "power.restart",
    tier: 2,
    outcome: "intended",
  },
  {
    id: "4",
    createdAt: 700,
    tool: "power.restart",
    tier: 2,
    outcome: "unknown",
    undoable: false,
    intent: "3",
  },
  {
    id: "5",
    createdAt: 1100,
    tool: "recyclebin.empty",
    tier: 2,
    outcome: "intended",
  },
  {
    id: "6",
    createdAt: 1101,
    tool: "recyclebin.empty",
    tier: 2,
    outcome: "done",
    undoable: false,
    intent: "5",
  },
  {
    id: "7",
    createdAt: 1200,
    tool: "sound.set_volume",
    tier: 1,
    outcome: "intended",
  },
  {
    id: "8",
    createdAt: 1201,
    tool: "sound.set_volume",
    tier: 1,
    outcome: "done",
    undoable: true,
    intent: "7",
  },
];

test("what SkyFall changed since it started, newest first, with Undo on the last change only", () => {
  const s = setup({ entries, last: "sound.set_volume" });
  s.screen.action("dev-open", "all");
  const view = s.log.sent.at(-1);
  assert.deepEqual(
    view.changed.map((row) => [row.label, row.undo === true]),
    [
      ["T:Volume", true],
      ["T:Empty the Recycle Bin", false],
    ],
  );
  assert.match(view.changed[1].detail, /T:Done/);
  assert.match(view.changed[1].detail, /T:Can’t be undone/);
  assert.deepEqual(
    view.history.map((row) => row.label),
    ["T:Restart", "T:Wi-Fi"],
  );
  assert.match(
    view.history[0].detail,
    /T:Unknown: SkyFall stopped before it heard back/,
  );
  assert.match(view.history[1].detail, /T:Put back/);
  // No intended entry is shown on its own.
  assert.equal(view.changed.length + view.history.length, 4);
  // Undo after the value changed elsewhere: no button.
  const t = setup({ entries, last: null });
  t.screen.action("dev-open", "all");
  assert.equal(
    t.log.sent.at(-1).changed.some((row) => row.undo),
    false,
  );
});

test("Undo and Run hand main the person's own request; nothing here runs them", () => {
  const s = setup({ entries, last: "sound.set_volume" });
  s.screen.action("dev-open", "all");
  assert.deepEqual(s.screen.action("dev-undo", "last"), {
    call: { tool: "changes.undo", args: {} },
    words: "T:Undo the last change",
  });
  assert.deepEqual(s.screen.action("play-run", "builtin-quiet-mode"), {
    call: { playbook: "builtin-quiet-mode" },
    words: "T:Run “Quiet mode”",
  });
  // Unknown ids and acts do nothing.
  assert.equal(s.screen.action("play-run", "nope"), undefined);
  assert.equal(s.screen.action("play-run", "__proto__"), undefined);
  assert.equal(s.screen.action("shell", "x"), undefined);
  const u = setup({ entries, last: null });
  u.screen.action("dev-open", "all");
  assert.equal(u.screen.action("dev-undo", "last"), undefined);
});

test("a playbook is shown whole on Show; only the person's own can be deleted", () => {
  const s = setup();
  s.screen.action("dev-open", "all");
  let view = s.log.sent.at(-1);
  assert.deepEqual(
    view.playbooks.map((b) => [b.id, b.detail, b.can.remove, b.steps]),
    [
      ["builtin-quiet-mode", "T:Built in · 1 steps", false, undefined],
      [
        "0000000a-0000-0000-0000-000000000000",
        "T:Yours · 2 steps",
        true,
        undefined,
      ],
    ],
  );
  s.screen.action("play-show", "0000000a-0000-0000-0000-000000000000");
  view = s.log.sent.at(-1);
  assert.deepEqual(view.playbooks[1].steps, [
    "1. T:Check how busy the processor is",
    "2. T:Clean temporary files (shown first)",
  ]);
  s.screen.action("play-delete", "builtin-quiet-mode");
  assert.deepEqual(s.log.removed, []);
  s.screen.action("play-delete", "0000000a-0000-0000-0000-000000000000");
  assert.deepEqual(s.log.removed, [
    ["0000000a-0000-0000-0000-000000000000", { origin: "owner" }],
  ]);
});

test("the view holds labels, outcomes and times only", async () => {
  const s = setup({ entries, last: "sound.set_volume" });
  s.screen.action("dev-open", "all");
  s.screen.action("dev-live", "on");
  await settle();
  await settle();
  const keys = new Set();
  const walk = (value) => {
    if (Array.isArray(value)) return value.forEach(walk);
    if (value && typeof value === "object")
      for (const [key, inner] of Object.entries(value)) {
        keys.add(key);
        walk(inner);
      }
  };
  walk(s.log.sent.at(-1));
  for (const key of keys)
    assert.ok(
      [
        "open",
        "facts",
        "kind",
        "label",
        "words",
        "changed",
        "history",
        "older",
        "detail",
        "undo",
        "playbooks",
        "id",
        "name",
        "can",
        "run",
        "remove",
        "steps",
        "hint",
      ].includes(key),
      key,
    );
});
