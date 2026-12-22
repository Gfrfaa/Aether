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
const { loadMain } = require("./fixtures/main-harness");

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");
// What main.js says; the settings and reg.exe add the rest.
const calm = () => ({
  busy: false,
  resting: true,
  orb: { x: 0, y: 0, width: 42, height: 42 },
  pointer: { x: 500, y: 500 },
  typing: false,
  idle: 10,
  here: "active",
  front: "no",
  program: "notepad.exe",
  fullScreen: false,
  mode: null,
  power: { onBattery: false, percent: null },
});
const none =
  "HKEY_CURRENT_USER\\x\r\n    LastUsedTimeStop    REG_QWORD    0x1d9a3b2c4d5e6f7\r\n\r\nEnd of search: 1 match(es) found.\r\n";
const games =
  "HKEY_CURRENT_USER\\x\r\n    MatchedExeFullPath    REG_SZ    D:\\Games\\Some Game\\game.exe\r\n\r\nEnd of search: 1 match(es) found.\r\n";
const answers = (args) => (args[4] === "MatchedExeFullPath" ? games : none);

function setup(t, { config = {}, reg = answers, facts = calm } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-sugwire-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: new Date(2026, 11, 21, 10, 0).getTime() };
  const store = createStore({ dir, now: () => clock.now });
  const log = { notes: [], resumed: [], refresh: [], reg: [] };
  const state = { config: { ...config } };
  const wire = createSuggestWiring({
    store,
    tr: (text, values = {}) =>
      "T:" + text.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m),
    now: () => clock.now,
    uptime: () => clock.now,
    settings: () => state.config,
    facts: async () => facts(),
    execFile: (file, args, options, done) => {
      log.reg.push({ file, args, options });
      done(null, reg(args));
    },
    platform: "win32",
    root: "C:\\Windows",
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
  // The person has the open list in front of them for a second, and clicks.
  const click = (act, id = wire.view().suggest.pending[0].id) => {
    wire.seen(wire.view());
    clock.now += 1000;
    wire.action(act, id);
  };
  return { wire, store, clock, log, state, repeats, click };
}
const on = { offers: true };

test("off until a yes: no offer, no reads; the old switches count for nothing", async (t) => {
  for (const config of [
    {},
    { offers: false },
    { suggestKinds: ["repeat", "resume", "usual", "simpler"] },
  ]) {
    const s = setup(t, { config });
    s.repeats();
    assert.equal((await s.wire.poke("start")).reason, "off");
    assert.deepEqual(s.wire.view(), { suggest: { pending: [] } });
    assert.equal(s.wire.enabled(), false);
    assert.equal(s.log.reg.length, 0);
  }
  assert.equal(setOption({}, "offers", true).offers, true);
  assert.equal(setOption({}, "offers", false).offers, false);
  for (const bad of [["repeat"], "true", 1, null])
    assert.throws(() => setOption({}, "offers", bad));
  assert.throws(() => setOption({}, "suggestKinds", ["repeat"]));
  assert.equal(setOption({}, "suggestDaily", 5).suggestDaily, 5);
  for (const bad of [0, 11, 2.5, "3"])
    assert.throws(() => setOption({}, "suggestDaily", bad));
});

test("the task list has no switch left: only an answer to what waits", async (t) => {
  assert.deepEqual(suggestActs, ["sug-do", "sug-later", "sug-never"]);
  const s = setup(t);
  for (const act of ["sug-on", "sug-off", "sug-choose", "enable"])
    s.wire.action(act, "repeat");
  s.wire.action("sug-do", 5);
  assert.deepEqual(s.state.config, {});
  assert.deepEqual(s.log.refresh, []);
});

test("an offer that waits: fixed sentences, no notification, reg.exe argv", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  assert.equal((await s.wire.poke("start")).shown, "repeat");
  const [item] = s.wire.view().suggest.pending;
  assert.equal(
    item.text,
    "T:You’ve done the same 3 steps 3 times. Show Aether once and keep them as a procedure?",
  );
  assert.equal(
    item.why,
    "T:Why: your task history has them 3 times in the last 30 days.",
  );
  assert.equal(item.accept, "T:Show how");
  assert.deepEqual(s.log.refresh, [false]);
  // The games, the microphone and the camera, once each.
  assert.equal(s.log.reg.length, 3);
  for (const call of s.log.reg) {
    assert.equal(call.file, "C:\\Windows\\System32\\reg.exe");
    assert.equal(call.args[0], "query");
    assert.equal(call.options.shell, false);
    assert.equal(call.options.windowsHide, true);
    assert.deepEqual(Object.keys(call.options.env), ["SystemRoot"]);
  }
  assert.doesNotMatch(source("suggest-wiring.js"), /toast|Notification/);
});

test("a game, a microphone in use or reg.exe failing holds it", async (t) => {
  const held = async (options) => {
    const s = setup(t, { config: on, ...options });
    s.repeats();
    return (await s.wire.poke("start")).reason;
  };
  const live = none.replace("0x1d9a3b2c4d5e6f7", "0x0");
  const only = (field, output) => (args) =>
    args[4] === field ? output : answers(args);
  const missing =
    "ERROR: The system was unable to find the specified registry key";
  assert.equal(
    await held({ facts: () => ({ ...calm(), program: "game.exe" }) }),
    "game",
  );
  assert.equal(
    await held({ reg: only("MatchedExeFullPath", missing) }),
    "game",
  );
  assert.equal(await held({ reg: only("LastUsedTimeStop", live) }), "call");
  assert.equal(await held({ reg: only("LastUsedTimeStop", missing) }), "call");
  assert.equal(
    await held({
      facts: () => {
        throw Error("no");
      },
    }),
    "unknown",
  );
});

test("reg.exe starts only when nothing else holds, and the rest is read again after it", async (t) => {
  let typing = true;
  const s = setup(t, { config: on, facts: () => ({ ...calm(), typing }) });
  s.repeats();
  assert.equal((await s.wire.poke("start")).reason, "typing");
  assert.equal(s.log.reg.length, 0);
  // The person starts typing, or goes to another app, while reg.exe runs.
  for (const [change, reason] of [
    [{ typing: true }, "typing"],
    [{ program: "game.exe" }, "game"],
  ]) {
    let reads = 0;
    const s2 = setup(t, {
      config: on,
      facts: () => (++reads === 1 ? calm() : { ...calm(), ...change }),
    });
    s2.repeats();
    assert.equal((await s2.wire.poke("start")).reason, reason);
    assert.equal(reads, 2);
    assert.equal(s2.store.list("suggestions").length, 0);
  }
  typing = false;
  assert.equal((await s.wire.poke("wake")).shown, "repeat");
});

test("quiet hours are 22:00 to 7:00 unless set, and settings reach the holds", async (t) => {
  const look = async (hour, config) => {
    const s = setup(t, { config: { ...on, ...config } });
    s.clock.now = new Date(2026, 11, 21, hour, 0).getTime();
    s.repeats();
    return (await s.wire.poke("start")).reason ?? "shown";
  };
  assert.equal(await look(21), "shown");
  assert.equal(await look(22), "quiet");
  assert.equal(await look(6), "quiet");
  assert.equal(await look(7), "shown");
  const lunch = { quietFrom: 12 * 60, quietTo: 13 * 60 };
  assert.equal(await look(12, lunch), "quiet");
  assert.equal(await look(23, lunch), "shown");
  assert.equal(await look(10, { lowResource: true }), "mode");
});

test("do it: repeat says what to type; resume hands the stored id to main", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  const [item] = s.wire.view().suggest.pending;
  // Before the opened list showed it: refused, and the list opens again.
  s.wire.action("sug-do", item.id);
  assert.deepEqual(s.log.notes, []);
  assert.equal(s.log.refresh.at(-1), true);
  s.click("sug-do");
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
  s.click("sug-do");
  assert.deepEqual(s.log.resumed, [paused.id]);
});

test("not true any more at the click: it says so, and nothing ran", async (t) => {
  const s = setup(t, { config: on });
  const { id } = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  await s.wire.poke("start");
  s.store.remove("tasks", id);
  s.click("sug-do");
  assert.deepEqual(s.log.notes, ["T:Not needed any more. Nothing ran."]);
  assert.deepEqual(s.log.resumed, []);
  assert.deepEqual(s.wire.view().suggest.pending, []);
});

test("an answer that can't be kept is said, and the offer goes", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  for (let i = 0; i < 300; i++)
    s.store.add("offersOff", {
      kind: "missed",
      about: i.toString(16).padStart(16, "0"),
    });
  s.click("sug-never");
  assert.match(s.log.notes[0], /list is full.*Never offered again/);
  assert.deepEqual(s.wire.view().suggest.pending, []);
  const s2 = setup(t, { config: on });
  s2.repeats();
  await s2.wire.poke("start");
  s2.store.add = () => ({ ok: false, reason: "write-failed" });
  s2.click("sug-do");
  assert.deepEqual(s2.log.notes, [
    "T:That couldn’t be kept, so the offer may come back. Nothing ran.",
  ]);
  assert.deepEqual(s2.wire.view().suggest.pending, []);
});

test("a click in the first half second does nothing and doesn't start it again", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  const [{ id }] = s.wire.view().suggest.pending;
  s.wire.seen(s.wire.view());
  const refreshes = s.log.refresh.length;
  s.clock.now += 300;
  s.wire.action("sug-later", id);
  assert.equal(s.log.refresh.length, refreshes);
  s.clock.now += 300;
  s.wire.action("sug-later", id);
  assert.deepEqual(s.wire.view().suggest.pending, []);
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
  // Nothing in main.js says yes for the person.
  assert.doesNotMatch(main, /suggestKinds|change\("offers"/);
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
  for (const act of ["sug-on", "sug-off", "sug-choose"])
    assert.ok(!(preload + source("bar.js")).includes(act), act);
  const bar = source("bar.js");
  assert.match(bar, /trusted && event\?\.isTrusted !== true/);
  for (const act of suggestActs)
    assert.match(
      bar,
      new RegExp(`"${act}",[^)]*true,?\\s*\\)`),
      act + " is a trusted button",
    );
});

test("main.js: the facts are read plainly, and a crosshair is no full screen", async (t) => {
  let idle = 10;
  const reads = [];
  const driver = {
    typing: () => false,
    active: () => "window",
    // A see-through crosshair: Windows says "busy" all day (D52).
    screenBusy: () => true,
    fullScreen: () => false,
    fullScreenApp: () => reads.includes("app fills it"),
  };
  const main = loadMain(t, {
    platform: "win32",
    driver,
    front: () => ({ id: "notepad.exe", name: "Notepad" }),
    electron: {
      powerMonitor: {
        isOnBatteryPower: () => false,
        getSystemIdleTime: () => idle,
        getSystemIdleState: (seconds) => (idle >= seconds ? "idle" : "active"),
      },
    },
  });
  const { suggestFacts, fullScreenTold } = main.inside;
  fullScreenTold(true);
  const facts = await suggestFacts();
  assert.deepEqual(facts, {
    ...calm(),
    // The test has no orb, so nothing may be offered beside it.
    resting: false,
    orb: { x: 0, y: 0, width: 240, height: 42 },
    pointer: { x: 0, y: 0 },
    here: "active",
  });
  idle = 120;
  assert.equal((await suggestFacts()).here, "idle");
  reads.push("app fills it");
  assert.equal((await suggestFacts()).fullScreen, true);
  // What can't be read isn't guessed: it throws, and the offer waits.
  driver.fullScreenApp = () => {
    throw Error("no");
  };
  await assert.rejects(suggestFacts());
});

test("main.js: the first look comes after the saved settings are read", () => {
  const main = source("main.js");
  const start = main.indexOf("suggestions().start()");
  assert.ok(start > main.indexOf("fromFile(saved)"));
  assert.ok(start > main.indexOf("orb = makeOrb()"));
  assert.equal(start, main.lastIndexOf("suggestions().start()"));
});

test("no suggestion text or store reaches a Claude prompt", () => {
  for (const name of [
    "intelligence/claude-prompt.js",
    "intelligence/claude-code.js",
    "intelligence/claude-client.js",
  ]) {
    const text = source(name);
    assert.ok(!/require\([^)]*(suggest|store)/.test(text), name);
    assert.ok(!/suggestKinds|sug-do|offersOff/.test(text), name);
  }
});
