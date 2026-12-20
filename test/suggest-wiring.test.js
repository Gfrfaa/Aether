// Phase 9 wiring: the task list's words and buttons, the facts that hold a
// suggestion back, reg.exe's argv, and the static checks on main.js,
// preload.js and bar.js. Fakes only; nothing is started.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createSuggestWiring, suggestActs } = require("../app/suggest-wiring");
const { registry } = require("../app/tools/registry");
const { setOption } = require("../app/options");

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");
const calm = () => ({
  quiet: false,
  power: { onBattery: false, percent: null },
  level: 20,
  fullScreen: false,
  mode: null,
  lowResource: false,
  busy: false,
  typing: false,
  front: "no",
});
const none =
  "HKEY_CURRENT_USER\\x\r\n    LastUsedTimeStop    REG_QWORD    0x1d9a3b2c4d5e6f7\r\n\r\nEnd of search: 1 match(es) found.\r\n";

function setup(t, { config = {}, reg = () => none, facts = calm } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-sugwire-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: new Date(2026, 11, 21, 10, 0).getTime() };
  const store = createStore({ dir, now: () => clock.now });
  const log = {
    toasts: [],
    notes: [],
    resumed: [],
    refresh: [],
    reg: [],
    kinds: [],
  };
  const state = { config: { ...config } };
  const wire = createSuggestWiring({
    store,
    tr: (text, values = {}) =>
      "T:" + text.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m),
    now: () => clock.now,
    settings: () => state.config,
    setKinds: (next) => {
      log.kinds.push(next);
      state.config = setOption(state.config, "suggestKinds", next);
    },
    facts: async () => facts(),
    execFile: (file, args, options, done) => {
      log.reg.push({ file, args, options });
      done(null, reg(args));
    },
    platform: "win32",
    root: "C:\\Windows",
    toast: (body) => log.toasts.push(body),
    refresh: (open) => log.refresh.push(open),
    resume: (id) => (log.resumed.push(id), true),
    note: (text) => log.notes.push(text),
    setTimer: () => ({ unref() {} }),
    clearTimer: () => {},
  });
  const repeats = () => {
    for (const days of [3, 2, 1])
      store.add("tasks", {
        status: "done",
        startedAt: clock.now - days * DAY,
        endedAt: clock.now - days * DAY + 1,
        tools: ["open", "click", "type"],
        steps: 3,
      });
  };
  return { wire, store, clock, log, state, repeats };
}

test("off by default: the list shows the switch row, no suggestion, no reads", async (t) => {
  const s = setup(t);
  s.repeats();
  await s.wire.poke("start");
  const { suggest } = s.wire.view();
  assert.equal(suggest.on, 0);
  assert.equal(suggest.daily, 3);
  assert.deepEqual(suggest.pending, []);
  assert.equal(s.log.reg.length, 0);
  assert.equal(s.log.toasts.length, 0);
  assert.deepEqual(
    suggest.kinds.map((k) => [k.kind, k.on, k.available]),
    [
      ["repeat", false, true],
      ["resume", false, true],
      ["usual", false, false],
      ["simpler", false, false],
    ],
  );
});

test("only the switch turns a kind on, and usual waits for a runner", async (t) => {
  const s = setup(t);
  s.wire.action("sug-on", "usual");
  s.wire.action("sug-on", "simpler");
  s.wire.action("sug-on", "uninstall");
  s.wire.action("sug-on", "__proto__");
  assert.deepEqual(s.log.kinds, []);
  s.wire.action("sug-on", "resume");
  s.wire.action("sug-on", "repeat");
  assert.deepEqual(s.state.config.suggestKinds, ["repeat", "resume"]);
  s.wire.action("sug-off", "resume");
  assert.deepEqual(s.state.config.suggestKinds, ["repeat"]);
  s.wire.action("sug-off", "repeat");
  assert.deepEqual(s.state.config.suggestKinds, []);
  // Acts it doesn't know do nothing.
  s.wire.action("enable", "repeat");
  s.wire.action("sug-on", 5);
  assert.equal(s.log.kinds.length, 4);
  assert.deepEqual(suggestActs, [
    "sug-do",
    "sug-later",
    "sug-never",
    "sug-on",
    "sug-off",
    "sug-choose",
  ]);
});

test("a shown suggestion: generic toast, fixed sentences, reg.exe argv", async (t) => {
  const s = setup(t, { config: { suggestKinds: ["repeat"] } });
  s.repeats();
  await s.wire.poke("start");
  assert.deepEqual(s.log.toasts, [
    "T:SkyFall has a suggestion. Open Tasks to see it.",
  ]);
  const [item] = s.wire.view().suggest.pending;
  assert.equal(
    item.text,
    "T:You’ve done the same 3 steps 3 times. Show SkyFall once and keep them as a procedure?",
  );
  assert.equal(
    item.why,
    "T:Why: your task history has them 3 times in the last 30 days.",
  );
  assert.equal(item.accept, "T:Show how");
  assert.equal(s.log.reg.length, 2);
  for (const call of s.log.reg) {
    assert.equal(call.file, "C:\\Windows\\System32\\reg.exe");
    assert.equal(call.options.shell, false);
    assert.equal(call.options.windowsHide, true);
    assert.deepEqual(Object.keys(call.options.env), ["SystemRoot"]);
  }
});

test("a microphone in use, or reg.exe failing, holds it", async (t) => {
  const live = none.replace("0x1d9a3b2c4d5e6f7", "0x0");
  const s = setup(t, {
    config: { suggestKinds: ["repeat"] },
    reg: () => live,
  });
  s.repeats();
  assert.equal((await s.wire.poke("start")).reason, "call");
  const s2 = setup(t, {
    config: { suggestKinds: ["repeat"] },
    reg: () =>
      "ERROR: The system was unable to find the specified registry key",
  });
  s2.repeats();
  assert.equal((await s2.wire.poke("start")).reason, "call");
  assert.equal(s.log.toasts.length + s2.log.toasts.length, 0);
});

test("do it: repeat says what to type; resume hands the stored id to main", async (t) => {
  const s = setup(t, { config: { suggestKinds: ["repeat", "resume"] } });
  s.repeats();
  await s.wire.poke("start");
  let [item] = s.wire.view().suggest.pending;
  // Before the opened list showed it: refused, and the list opens again.
  s.wire.action("sug-do", item.id);
  assert.deepEqual(s.log.notes, []);
  assert.equal(s.log.refresh.at(-1), true);
  s.wire.seen(s.wire.view());
  s.wire.action("sug-do", item.id);
  assert.match(s.log.notes[0], /watch how I do this/);
  assert.deepEqual(s.log.resumed, []);
  const paused = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  s.clock.now += HOUR;
  await s.wire.poke("tick");
  [item] = s.wire.view().suggest.pending;
  s.wire.seen(s.wire.view());
  s.wire.action("sug-do", item.id);
  assert.deepEqual(s.log.resumed, [paused.id]);
});

test("the choosing view lists the history with each choice", async (t) => {
  const s = setup(t, { config: { suggestKinds: ["repeat"] } });
  s.repeats();
  await s.wire.poke("start");
  const [item] = s.wire.view().suggest.pending;
  s.wire.seen(s.wire.view());
  s.wire.action("sug-never", item.id);
  s.wire.action("sug-choose", "all");
  const { suggest } = s.wire.view();
  assert.equal(suggest.choosing, true);
  assert.deepEqual(
    suggest.history.map((h) => [h.label, h.detail]),
    [["T:Repeated steps", "T:Never again"]],
  );
});

test("turning every kind off forgets what is offered", async (t) => {
  const s = setup(t, { config: { suggestKinds: ["repeat"] } });
  s.repeats();
  await s.wire.poke("start");
  assert.equal(s.wire.view().suggest.pending.length, 1);
  s.wire.action("sug-off", "repeat");
  assert.equal(s.wire.view().suggest.pending.length, 0);
});

test("the settings check: known kinds once each, and a daily limit of 1 to 10", () => {
  for (const good of [[], ["repeat"], ["repeat", "resume", "usual", "simpler"]])
    assert.deepEqual(setOption({}, "suggestKinds", good).suggestKinds, good);
  for (const bad of [
    "repeat",
    ["repeat", "repeat"],
    ["enable"],
    [1],
    null,
    ["repeat", "resume", "usual", "simpler", "x"],
  ])
    assert.throws(() => setOption({}, "suggestKinds", bad));
  assert.equal(setOption({}, "suggestDaily", 5).suggestDaily, 5);
  for (const bad of [0, 11, 2.5, "3"])
    assert.throws(() => setOption({}, "suggestDaily", bad));
});

test("no registry tool can switch, make, accept or schedule a suggestion", () => {
  for (const name of [
    "suggest.enable",
    "suggest.on",
    "suggest.accept",
    "suggestions.enable",
    "suggestion.create",
    "schedule.create",
    "procedure.save",
  ])
    assert.equal(registry.check(name, {}).ok, false, name);
  for (const tool of registry.list?.() ?? [])
    assert.ok(!/suggest/i.test(tool.name ?? tool), String(tool.name ?? tool));
});

test("main.js: only the bar's task message reaches the suggestion acts", () => {
  const main = source("main.js");
  // The switch changes the setting in one place only.
  assert.equal([...main.matchAll(/"suggestKinds"/g)].length, 1);
  const handler = main.slice(main.indexOf('ipcMain.on("task"'));
  const body = handler.slice(0, handler.indexOf("\n});"));
  assert.match(body, /fromBar\(event\)/);
  assert.match(main, /\.\.\.suggestActs,/);
  const from = main.indexOf("function suggestions(");
  const wiring = main.slice(from, main.indexOf("\n}\n", from));
  // "Do it" never schedules, saves, approves or records.
  for (const word of [
    "schedules()",
    "learned()",
    "approve",
    "startRecording",
    "recording.start",
    "claude",
  ])
    assert.ok(!wiring.includes(word), word);
  // A suggestion is accepted only with the owner's origin, given in one
  // place: the wiring's action(), which main calls from taskAction().
  const wire = source("suggest-wiring.js");
  assert.equal([...wire.matchAll(/origin: "owner"/g)].length, 1);
  assert.match(
    main,
    /suggestActs\.includes\(act\)\) return suggestions\(\)\.action\(act, id\)/,
  );
});

test("preload and bar: the acts are listed, and the buttons need a real click", () => {
  const preload = source("preload.js");
  for (const act of suggestActs) assert.ok(preload.includes(`"${act}"`), act);
  const bar = source("bar.js");
  assert.match(bar, /trusted && event\?\.isTrusted !== true/);
  for (const act of suggestActs)
    assert.match(
      bar,
      new RegExp(`"${act}",[^)]*true,?\\s*\\)`),
      act + " is a trusted button",
    );
});

test("no suggestion text or store reaches a Claude prompt", () => {
  for (const name of [
    "intelligence/claude-prompt.js",
    "intelligence/claude-code.js",
    "intelligence/claude-client.js",
  ]) {
    const text = source(name);
    assert.ok(!/require\([^)]*(suggest|store)/.test(text), name);
    assert.ok(!/suggestKinds|sug-do|kindNames/.test(text), name);
  }
});
