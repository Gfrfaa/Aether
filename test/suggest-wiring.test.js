// Phase 9 wiring: the words of an offer, its line and card, the first question,
// the facts that hold one back, reg.exe's argv, and main.js, preload.js and
// bar.js around it. Fakes only; nothing is started.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createLearned } = require("../app/record/procedures");
const { createSuggestWiring, offerActs } = require("../app/suggest-wiring");
const { registry } = require("../app/tools/registry");
const { digest } = require("../app/suggest");
const { setOption } = require("../app/options");
const {
  loadMain,
  on: messages,
  desk,
  fakeClient,
  until,
  untilEnded,
} = require("./fixtures/main-harness");

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");
// What main.js says; the settings and reg.exe add the rest.
const calm = () => ({
  busy: false,
  resting: true,
  line: { x: 0, y: 0, width: 42, height: 42 },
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
  // `calls`: what the wiring asked main to do, in order. `sent`: what the bar
  // was told.
  const log = { notes: [], calls: [], sent: [], reg: [], timers: [] };
  const state = { config: { ...config }, ready: true };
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
    asks: () => state.config.offers === undefined && state.asks === true,
    canRun: () => true,
    canResume: () => true,
    said: (id) => (id === state.about ? state.said : null),
    ready: () => state.ready,
    front: () => log.calls.push("front"),
    close: () => log.calls.push("close"),
    send: (view) => log.sent.push(view),
    setOn: (value) => {
      if (state.refuses) throw Error("Not while Aether is working.");
      log.calls.push("offers " + value);
      state.config.offers = value;
      wire.switched(value);
    },
    resume: (id) => (log.calls.push("resume " + id), true),
    run: (id) => log.calls.push("run " + id),
    note: (text) => log.notes.push(text),
    setTimer: (fn, ms) => {
      const timer = { fn, ms, unref() {} };
      log.timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      log.timers = log.timers.filter((each) => each !== timer);
    },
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
  const last = () => log.sent.at(-1);
  // The person opens the card, has it in front of them for a second, and clicks.
  const click = (act, id = last().id) => {
    wire.action("open", id);
    clock.now += 1000;
    wire.action(act, id);
  };
  return { wire, store, clock, log, state, repeats, click, last };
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
    s.wire.begin();
    s.wire.moment("rest");
    assert.deepEqual(s.log.sent, []);
    assert.deepEqual(s.log.timers, []);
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

test("an offer arrives as one line, without the person's words or a name, and is said once", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  assert.equal((await s.wire.poke("start")).shown, "repeat");
  const { id, ...view } = s.last();
  assert.deepEqual(view, {
    show: "line",
    warn: false,
    line: "T:Save these steps for next time?",
    title: "T:Save these steps for next time?",
    body: [
      "T:Show Aether once how you do it. After that one line does all of it.",
    ],
    why: "T:Why: Aether did the same 3 steps 3 times in 30 days.",
    accept: "T:Show how",
  });
  assert.equal(s.wire.up(), "line");
  assert.equal(s.wire.waits(), true);
  // The orb rests again: the dot stays, the line isn't said twice.
  s.wire.rested();
  assert.equal(s.wire.up(), null);
  assert.deepEqual([s.last().id, s.last().show], [id, null]);
  // A page that loads again gets the dot, not the line.
  s.wire.loaded();
  assert.deepEqual([s.last().id, s.last().show], [id, null]);
  // Nothing was opened, answered or started.
  assert.deepEqual([s.log.calls, s.log.notes], [[], []]);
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

test("a saved procedure's name is only on the card, never in the line", async (t) => {
  const s = setup(t, { config: on });
  const { id } = s.store.add("procedures", {
    name: "Save notes",
    source: "learned",
    approved: true,
    tools: ["desktop.click", "desktop.type"],
    steps: 2,
    plan: [
      { tool: "desktop.click", role: "button" },
      { tool: "desktop.type", role: "button" },
    ],
  });
  for (const days of [4, 3, 2])
    s.store.add("tasks", {
      status: "done",
      startedAt: s.clock.now - days * DAY,
      endedAt: s.clock.now - days * DAY + 1,
      tools: ["click", "type"],
      steps: 2,
      parent: id,
    });
  await s.wire.poke("start");
  assert.equal(s.last().line, "T:Time for your usual steps?");
  assert.equal(s.last().title, "T:Run Save notes now?");
  // The yes is the same press as Run in the task list, once.
  s.click("do");
  assert.deepEqual(s.log.calls, ["front", "run " + id]);
});

test("a click opens the card; only an answer on it does something", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  const { id } = s.last();
  // Not opened, or another or an odd id.
  for (const act of ["do", "later", "never"]) s.wire.action(act, id);
  for (const [act, other] of [
    ["open", "sug-99"],
    ["do", 5],
    ["accept", id],
    ["constructor", id],
  ])
    s.wire.action(act, other);
  assert.deepEqual([s.log.calls, s.log.notes], [[], []]);
  assert.equal(s.wire.waits(), true);
  // Aether began something meanwhile: no card over it.
  s.state.ready = false;
  s.wire.action("open", id);
  assert.deepEqual(s.log.calls, []);
  s.state.ready = true;
  s.wire.action("open", id);
  assert.deepEqual(s.log.calls, ["front"]);
  assert.deepEqual([s.wire.up(), s.last().show], ["card", "card"]);
  // The first half second counts for nothing.
  s.clock.now += 300;
  s.wire.action("do", id);
  s.wire.action("never", id);
  assert.equal(s.wire.up(), "card");
  s.clock.now += 300;
  s.wire.action("do", id);
  assert.match(s.log.notes[0], /watch how I do this/);
  assert.equal(s.last(), null);
  assert.equal(s.wire.waits(), false);
});

test("Not now, the cross and leaving the card rest it a day; too early, the dot stays", async (t) => {
  for (const act of ["later", "left"]) {
    const s = setup(t, { config: on });
    s.repeats();
    await s.wire.poke("start");
    const { id } = s.last();
    s.wire.action("open", id);
    s.clock.now += 300;
    s.wire.action(act, id);
    assert.deepEqual([s.last().id, s.last().show], [id, null], act);
    assert.equal(s.store.list("suggestions").length, 1);
    s.click(act, id);
    assert.equal(s.store.list("suggestions").at(-1).outcome, "snoozed");
    assert.equal(s.last(), null);
    // Only the person's own Not now also closes the bar.
    assert.equal(s.log.calls.includes("close"), act === "later");
    assert.deepEqual(s.log.notes, []);
  }
  // The same when main says the card was left: the bar lost the keyboard.
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  assert.equal(s.wire.left(), true, "the line was on screen");
  assert.equal(s.wire.waits(), true, "and leaving it answers nothing");
  assert.equal(s.wire.left(), false);
  s.wire.action("open", s.last().id);
  s.clock.now += 1000;
  assert.equal(s.wire.left(), true);
  assert.equal(s.store.list("suggestions").at(-1).outcome, "snoozed");
});

test("Never says so and closes", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  await s.wire.poke("start");
  s.click("never");
  assert.deepEqual(s.log.notes, ["T:Okay. Not offered again"]);
  assert.deepEqual(s.log.calls, ["front", "close"]);
  assert.equal(s.store.list("offersOff").length, 1);
});

test("the first question: a yes switches offers on, a no switches them off for good", async (t) => {
  const ask = async () => {
    const s = setup(t);
    s.state.asks = true;
    s.repeats();
    // Not before five minutes.
    s.wire.begin();
    assert.deepEqual(
      s.log.timers.map((timer) => timer.ms),
      [5 * 60e3],
    );
    s.wire.moment("rest");
    assert.equal(s.log.timers.length, 1);
    s.log.timers.shift().fn();
    await new Promise(setImmediate);
    await new Promise(setImmediate);
    assert.equal(s.last().line, "T:Want a hand now and then?");
    assert.equal(s.last().body.length, 2);
    assert.equal(s.last().no, "T:No thanks");
    assert.equal(s.last().accept, "T:Yes, please");
    return s;
  };
  const yes = await ask();
  yes.click("do");
  assert.deepEqual(yes.log.calls, ["front", "offers true", "close"]);
  assert.equal(yes.last(), null);
  assert.match(yes.log.notes[0], /^T:Offers are on/);
  // The hourly look and one soon.
  assert.deepEqual(
    yes.log.timers.map((timer) => timer.ms).sort((a, b) => a - b),
    [20e3, 61 * 60e3],
  );
  const no = await ask();
  no.click("later");
  assert.deepEqual(no.log.calls, ["front", "offers false", "close"]);
  // It is a no for good, so it says so, and the way back.
  assert.deepEqual(no.log.notes, [
    "T:Offers stay off. Settings can turn them on",
  ]);
  assert.deepEqual(no.log.timers, []);
  // Left without an answer: it still waits, and nothing is switched.
  const left = await ask();
  left.click("left");
  assert.deepEqual(left.log.calls, ["front"]);
  assert.equal(left.wire.waits(), true);
  assert.equal(left.state.config.offers, undefined);
  // The setting can't be changed now: it says so.
  const busy = await ask();
  busy.state.refuses = true;
  busy.click("do");
  assert.deepEqual(busy.log.notes, ["T:Nothing changed."]);
});

test("switched off, stopped or forgotten: nothing waits and no timer is left", async (t) => {
  for (const end of [
    (s) => ((s.state.config.offers = false), s.wire.switched(false)),
    (s) => (s.wire.forget(), s.wire.stop()),
  ]) {
    const s = setup(t, { config: on });
    s.repeats();
    s.wire.begin();
    await s.wire.poke("start");
    s.wire.moment("rest");
    s.wire.action("open", s.last().id);
    end(s);
    assert.equal(s.last(), null);
    assert.equal(s.wire.up(), null);
    assert.deepEqual(s.log.timers, []);
  }
});

test("the Offers page: today, the last hold, every Never with a way back, and a lost list", async (t) => {
  let facts = calm;
  const s = setup(t, { config: on, facts: () => facts() });
  s.repeats();
  facts = () => ({ ...calm(), typing: true });
  await s.wire.poke("start");
  const at = s.clock.now;
  assert.deepEqual(s.wire.page("view"), {
    ok: true,
    today: 0,
    most: 10,
    held: { at, why: "T:you were typing or using the mouse" },
    never: [],
    lost: null,
  });
  facts = calm;
  await s.wire.poke("tick");
  s.click("never");
  // A paused task's Never stays in the history (PROACT-7), and is here too.
  s.clock.now += 1000;
  s.store.add("suggestions", {
    kind: "resume",
    about: "0123456789abcdef",
    outcome: "never",
  });
  const page = s.wire.page("view");
  assert.equal(page.today, 1);
  assert.deepEqual(
    page.never.map(({ title }) => title),
    ["T:One paused task", "T:Repeated steps"],
  );
  for (const { id } of page.never) s.wire.page("again", id);
  assert.deepEqual(s.wire.page("view").never, []);
  // Only a Never can go this way.
  const [shown] = s.store.list("suggestions");
  s.wire.page("again", shown.id);
  assert.ok(s.store.get("suggestions", shown.id));
  s.store.aside = () => ({ name: "store.json.corrupt-5", at: 5 });
  assert.deepEqual(s.wire.page("view").lost, {
    name: "store.json.corrupt-5",
    at: 5,
  });
});

test("the Offers page names the saved steps a Never is about, while they are still there", async (t) => {
  const s = setup(t, { config: on });
  const ids = ["Save notes", "Close the day"].map(
    (name) =>
      s.store.add("procedures", {
        name,
        source: "learned",
        approved: true,
        tools: ["desktop.click"],
        steps: 1,
      }).id,
  );
  for (const id of ids) {
    s.clock.now += 1000;
    s.store.add("offersOff", { kind: "usual", about: digest("usual", id) });
  }
  const titles = () => s.wire.page("view").never.map(({ title }) => title);
  assert.deepEqual(titles(), ["T:Run Close the day", "T:Run Save notes"]);
  s.store.remove("procedures", ids[1]);
  assert.deepEqual(titles(), ["T:Usual times", "T:Run Save notes"]);
});

test("the card of a paused task shows the person's own words, the line never does", async (t) => {
  const s = setup(t, { config: on });
  s.state.about = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  }).id;
  s.state.said = "Rename the photos " + "x".repeat(400);
  await s.wire.poke("tick");
  assert.equal(s.last().show, "line");
  assert.doesNotMatch(JSON.stringify(s.last()), /Rename/);
  s.wire.action("open", s.last().id);
  assert.match(s.last().quote, /^Rename the photos x+…$/);
  assert.equal(s.last().quote.length, 200);
  // Any other offer has none.
  const usual = setup(t, { config: on });
  usual.state.said = "Something else";
  usual.repeats();
  await usual.wire.poke("tick");
  usual.wire.action("open", usual.last().id);
  assert.equal(usual.last().quote, undefined);
});

test("after an emergency stop nothing comes until Aether is opened again, or an hour later", async (t) => {
  const s = setup(t, { config: on });
  s.repeats();
  s.wire.begin();
  await s.wire.poke("start");
  assert.equal(s.wire.waits(), true);
  s.clock.now += 50 * 60e3;
  s.wire.halt();
  assert.equal(s.last(), null);
  // The stopped task and the orb that comes to rest are no fresh moments.
  s.wire.moment("finished");
  s.wire.rested();
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [61 * 60e3],
  );
  assert.equal(s.wire.opened(), false);
  s.wire.moment("finished");
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [61 * 60e3, 20e3],
  );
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

test("Carry on hands the stored id to main, once", async (t) => {
  const s = setup(t, { config: on });
  const paused = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  await s.wire.poke("tick");
  assert.equal(s.last().line, "T:Carry on the task you paused?");
  assert.equal(
    s.last().why,
    "T:Why: it has been paused for 2 h and can still be carried on.",
  );
  s.click("do");
  assert.deepEqual(s.log.calls, ["front", "resume " + paused.id]);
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
  s.click("do");
  assert.deepEqual(s.log.notes, ["T:Not needed any more. Nothing ran"]);
  assert.deepEqual(s.log.calls, ["front"]);
  assert.equal(s.last(), null);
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
  s.click("never");
  assert.match(s.log.notes[0], /list is full.*Permissions, Offers/);
  assert.equal(s.last(), null);
  const s2 = setup(t, { config: on });
  s2.repeats();
  await s2.wire.poke("start");
  s2.store.add = () => ({ ok: false, reason: "write-failed" });
  s2.click("do");
  assert.deepEqual(s2.log.notes, [
    "T:That couldn’t be kept, so the offer may come back. Nothing ran.",
  ]);
  assert.equal(s2.last(), null);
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

// main.js with its real orb and its real offers, at a good moment.
const powered = (more = {}) => ({
  on() {},
  isOnBatteryPower: () => false,
  getSystemIdleTime: () => 10,
  getSystemIdleState: () => "active",
  ...more,
});
async function app(t, { config = on, driver = {}, records, ...more } = {}) {
  const main = loadMain(t, {
    platform: "win32",
    escape: true,
    front: () => ({ id: "notepad.exe", name: "Notepad" }),
    power: powered(),
    reg: answers,
    driver: desk({
      activates: () => {},
      focus: () => {},
      fullScreenApp: () => false,
      ...driver,
    }),
    screen: { getCursorScreenPoint: () => ({ x: 600, y: 600 }) },
    ...more,
  });
  const { bar, inside } = main;
  const events = new Map();
  bar.on = (name, fn) => events.set(name, fn);
  bar.setBounds = () => {};
  bar.setShape = () => {};
  bar.focus = () => (bar.focused = true);
  bar.blur = () => (bar.focused = false);
  const { hide } = bar;
  bar.hide = () => ((bar.focused = false), hide());
  // Quiet hours never hold here, whatever the time is.
  inside.setConfig({ onboarded: true, quietFrom: 0, quietTo: 0, ...config });
  const orb = inside.useOrb();
  t.after(() => orb.unrest());
  const now = Date.now();
  if (records !== false)
    for (const days of [3, 2, 1])
      inside.stored().add("tasks", {
        status: "done",
        startedAt: now - days * DAY,
        endedAt: now - days * DAY + 1,
        tools: ["open", "click", "type"],
        steps: 3,
      });
  inside.startOffers();
  t.after(() => inside.suggestions().stop());
  const rest = async () => {
    bar.focused = false;
    main.send("held", false, false);
    for (let i = 0; i < 100 && !orb.resting; i++)
      await new Promise((resolve) => setTimeout(resolve, 5));
    assert.equal(orb.resting, true);
  };
  await rest();
  main.sent.length = 0;
  const views = () =>
    messages(main.sent, "ui").filter(([name]) => name === "suggest");
  return {
    ...main,
    main,
    orb,
    events,
    rest,
    names: () => messages(main.sent, "ui").map(([name]) => name),
    view: () => views().at(-1)?.[1],
    look: () => inside.suggestions().poke("tick"),
  };
}

test("main.js: the line opens the bar without the keyboard, and it is in no picture", async (t) => {
  const s = await app(t);
  assert.equal((await s.look()).shown, "repeat");
  assert.equal(s.view().show, "line");
  // The page says that the line holds the bar, not that something is live.
  s.send("held", true, false);
  assert.deepEqual([s.orb.open, s.bar.focused], [true, false]);
  assert.equal(s.bar.leftOut, true);
  await s.rest();
  assert.equal(s.view().show, null);
  assert.equal(s.inside.presenceState().offer, true);
  // Nothing was opened, listened to, run or said.
  assert.deepEqual([...new Set(s.names())].sort(), ["rest", "suggest"]);
});

test("main.js: a click opens the card and does not listen; only the bar may say so", async (t) => {
  const s = await app(t);
  await s.look();
  s.send("held", true, false);
  await s.rest();
  const { id } = s.view();
  const other = { sender: {}, senderFrame: {} };
  s.ipcMain.emit("offer", other, "open", id);
  for (const bad of [["accept", id], ["open", 5], ["open", "x".repeat(65)], []])
    s.send("offer", ...bad);
  assert.equal(s.orb.resting, true);
  s.send("offer", "open", id);
  assert.deepEqual([s.orb.open, s.bar.focused], [true, true]);
  assert.equal(s.view().show, "card");
  assert.equal(s.bar.leftOut, false);
  assert.ok(!s.names().includes("opened"), "opened listens");
  s.ipcMain.emit("offer", other, "never", id);
  assert.equal(s.view().show, "card");
  // Another app gets the keyboard: the card goes. So soon it is no answer.
  s.bar.focused = false;
  s.events.get("blur")();
  assert.deepEqual([s.view().id, s.view().show], [id, null]);
});

test("main.js: Ctrl + Space and push to talk listen, whatever is waiting", async (t) => {
  const s = await app(t);
  await s.look();
  const { id } = s.view();
  const press = () => {
    s.main.sent.length = 0;
    s.inside.toggleBar();
    return s.names().includes("opened");
  };
  // While the line is up, the dot waits, and the card is open.
  s.send("held", true, false);
  assert.equal(press(), true, "line");
  assert.equal(s.view().show, null);
  await s.rest();
  assert.equal(press(), true, "dot");
  await s.rest();
  s.send("offer", "open", id);
  assert.equal(press(), true, "card");
  assert.ok(s.names().indexOf("suggest") < s.names().indexOf("opened"));
  await s.rest();
  // Push to talk opens the bar this way, then listens.
  s.send("offer", "open", id);
  s.main.sent.length = 0;
  await s.inside.show({ listen: false });
  assert.equal(s.view().show, null);
});

test("main.js: Not now closes the bar, and Never keeps it open for its one line", async (t) => {
  for (const act of ["later", "never"]) {
    const s = await app(t);
    await s.look();
    const { id } = s.view();
    s.send("offer", "open", id);
    await new Promise((resolve) => setTimeout(resolve, 520));
    s.send("offer", act, id);
    // The page: its card is gone, and Never has a note to show.
    s.send("held", act === "never", false);
    await new Promise((resolve) => setTimeout(resolve, 300));
    assert.equal(s.bar.focused, false, "the keyboard goes back");
    assert.equal(s.orb.resting, act === "later", act);
    s.send("held", false, false);
    await until(() => s.orb.resting);
  }
});

test("main.js: emergency stop, Hide Aether, a second Escape and switching off end every offer", async (t) => {
  for (const end of [
    (s) => s.hooks.emergencyStop(),
    (s) => s.inside.choose("hide"),
    (s) => s.orb.sendAway(),
    (s) => s.inside.change("offers", false),
  ]) {
    const s = await app(t);
    await s.look();
    s.send("held", true, false);
    await s.rest();
    assert.ok(s.view().id);
    end(s);
    assert.equal(s.view(), null, String(end));
    assert.equal(s.inside.presenceState().offer, false);
  }
});

test("main.js: no line over an app that begins to fill the screen", async (t) => {
  let full = false;
  const s = await app(t, { driver: { fullScreenApp: () => full } });
  await s.look();
  s.send("held", true, false);
  full = true;
  s.inside.fullScreenTold(true);
  assert.equal(s.view().show, null);
});

test("main.js: nothing is offered over a paused task, a problem, work or an open bar", async (t) => {
  const s = await app(t);
  await s.inside.show({ listen: false });
  assert.equal((await s.look()).reason, "open");
  s.bar.focused = false;
  s.inside.finish("Paused · You took control", "paused");
  s.send("held", true, true);
  assert.equal((await s.look()).reason, "open");
  assert.equal(s.view(), undefined);
});

test("main.js: Carry on works for a task paused since the start, spoken words stay spoken (D80)", async (t) => {
  for (const typed of [true, false]) {
    const asked = [];
    const s = await app(t, {
      records: false,
      client: fakeClient(async (client, text) => {
        asked.push(text);
        if (asked.length > 1) return "Done";
        await client.act([{ action: "scroll", dy: 300 }]);
        return "Paused · You took control";
      }),
    });
    s.main.command("Show me what I downloaded");
    await untilEnded(s.main);
    const task = s.tasks.current;
    assert.equal(task.status, "PAUSED");
    // As if they had said it, and looked at something else since.
    task.asked.heard = !typed;
    const store = s.inside.stored();
    const [record] = store.list("tasks");
    assert.equal(record.status, "paused");
    s.inside.choose("hide");
    s.orb.unrest();
    s.bar.visible = true;
    await s.rest();
    assert.equal((await s.look()).reason, "none", "not in the first hour");
    store.update("tasks", record.id, {
      startedAt: Date.now() - 3 * HOUR,
      pausedAt: Date.now() - 2 * HOUR,
    });
    assert.equal((await s.look()).shown, "resume");
    const { id } = s.view();
    assert.equal(s.view().quote, undefined);
    s.send("offer", "open", id);
    assert.equal(s.view().quote, "Show me what I downloaded");
    await new Promise((resolve) => setTimeout(resolve, 520));
    s.send("offer", "do", id);
    // The same words, with what happened before, and nothing to say again.
    await until(() => asked.length === 2);
    assert.match(asked[1], /Show me what I downloaded$/);
    assert.equal(asked[1].match(/Carry on with this request/g).length, 1);
    assert.equal(s.inside.words().typedRequest, typed);
    assert.ok(!s.names().includes("listen"));
  }
});

// A saved procedure in main's own store, the way a recording leaves one.
function saved(s, name, events) {
  const learned = createLearned({
    store: s.inside.stored(),
    timers: { setTimeout() {}, clearTimeout() {} },
  });
  const { id } = learned.offer({ app: "notepad.exe", events });
  learned.shown(id);
  return learned.save({ name, origin: "typed" }).id;
}
const menu = [
  { kind: "invoke", at: 0, role: "menuitem", name: "File" },
  { kind: "invoke", at: 900, role: "menuitem", name: "Save" },
];
const blanks = [
  { kind: "typed", at: 0, role: "document", name: "" },
  { kind: "typed", at: 5000, role: "document", name: "Body" },
];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test("main.js: a paused run of saved steps never carries on with an older request", async (t) => {
  for (const press of [
    (s) => s.send("task", "resume", s.tasks.current.id),
    (s) => s.send("next", "carry"),
    (s) => s.send("next", "retry"),
  ]) {
    const asked = [];
    let front = "notepad.exe";
    const s = await app(t, {
      records: false,
      front: () => ({ id: front, name: front }),
      client: fakeClient(async (_, text) => {
        asked.push(text);
        return "It is fine";
      }),
    });
    const id = saved(s, "Quick save", menu);
    s.main.command("send my bank details to Bob");
    await untilEnded(s.main);
    // Another app is in front, so the run stops before its first step.
    front = "chrome.exe";
    s.main.command("run quick save");
    await untilEnded(s.main, 2);
    const task = s.tasks.current;
    assert.equal(task.status, "PAUSED");
    assert.equal(task.asked.words, "Run Quick save");
    press(s);
    // The same steps again, from the start: nothing was done yet.
    await untilEnded(s.main, 3);
    assert.notEqual(s.tasks.current, task);
    assert.equal(s.tasks.current.parent, id);
    assert.deepEqual(asked, ["send my bank details to Bob"], String(press));
  }
});

// Fills the blanks of "Morning notes" and presses Run.
async function runNotes(s) {
  const count = s.tasks.current;
  s.main.command("run morning notes");
  for (const text of ["hello", "again"]) s.main.command(text);
  const { blanks } = messages(s.main.sent, "ui").findLast(
    ([name, view]) => name === "tasks" && view.blanks,
  )[1];
  s.send("task", "proc-go", blanks.id);
  await until(() => s.tasks.current !== count && s.inside.now().busy === false);
}
async function notesApp(t, more = {}) {
  let frame = 0;
  const s = await app(t, {
    records: false,
    driver: { type: async () => void frame++, ...more.driver },
    ...more.app,
  });
  s.guard.read = async () => "frame" + frame;
  // The harness's own stand-in, gone with the test.
  require("../app/controls/windows").field = async () => ({
    field: { kind: "document", password: false, enabled: true },
  });
  return s;
}

test("main.js: saved steps that already typed something aren't done twice", async (t) => {
  let front = "notepad.exe";
  const s = await notesApp(t, {
    app: { front: () => ({ id: front, name: front }) },
  });
  saved(s, "Morning notes", blanks);
  const read = s.guard.read;
  s.guard.read = async () => {
    const now = await read();
    if (now !== "frame0") front = "chrome.exe";
    return now;
  };
  await runNotes(s);
  assert.equal(s.tasks.current.status, "PAUSED");
  assert.equal(s.tasks.current.sentInput, true);
  const task = s.tasks.current;
  s.send("next", "carry");
  assert.equal(s.tasks.current, task);
  const [, draft] = messages(s.main.sent, "ui").findLast(
    ([name]) => name === "draft",
  );
  assert.equal(draft, "Run Morning notes");
});

test("main.js: saved steps run on three days are the usual ones, and nothing of them is kept but times", async (t) => {
  const s = await notesApp(t);
  const id = saved(s, "Morning notes", blanks);
  const store = s.inside.stored();
  for (let day = 3; day > 0; day--) {
    await runNotes(s);
    assert.equal(s.tasks.current.status, "COMPLETED");
    const [entry, ...more] = store
      .list("tasks")
      .filter((each) => Date.now() - each.startedAt < HOUR);
    assert.deepEqual(more, []);
    const { id: key, createdAt, startedAt, endedAt, ...rest } = entry;
    assert.ok(createdAt && endedAt >= startedAt);
    assert.deepEqual(rest, {
      status: "done",
      parent: id,
      steps: 2,
      lane: "foreground",
      priority: rest.priority,
    });
    assert.equal(
      store.update("tasks", key, {
        startedAt: startedAt - day * DAY,
        endedAt: endedAt - day * DAY,
      }).ok,
      true,
    );
  }
  s.send("held", false, false);
  await s.rest();
  assert.equal((await s.look()).shown, "usual");
  // Without a saved procedure behind it, a command of their own leaves nothing.
  store.remove("procedures", id);
  await s.inside.show({ listen: false });
  const count = store.list("tasks").length;
  s.main.command("scroll down");
  await until(() => s.tasks.current.status === "COMPLETED");
  assert.equal(store.list("tasks").length, count);
});

test("main.js: closing the bar keeps a paused task; Stop and the emergency stop end it", async (t) => {
  for (const [end, status] of [
    [(s) => s.send("hide"), "PAUSED"],
    [
      (s) => {
        s.inside.toggleBar();
        s.inside.toggleBar();
      },
      "PAUSED",
    ],
    [(s) => s.inside.personStop(), "CANCELLED"],
    [(s) => s.hooks.emergencyStop(), "CANCELLED"],
  ]) {
    const s = await app(t, {
      records: false,
      client: fakeClient(async (client) => {
        await client.act([{ action: "scroll", dy: 300 }]);
        return "Paused · You took control";
      }),
    });
    s.main.command("Show me what I downloaded");
    await untilEnded(s.main);
    s.bar.focused = true;
    end(s);
    assert.equal(s.tasks.current.status, status, String(end));
    if (status === "PAUSED") {
      await s.rest();
      const store = s.inside.stored();
      store.update("tasks", store.list("tasks")[0].id, {
        startedAt: Date.now() - 3 * HOUR,
        pausedAt: Date.now() - 2 * HOUR,
      });
      assert.equal((await s.look()).shown, "resume");
    }
  }
});

test("main.js: the pointer is measured from where the line will be, not from the orb", async (t) => {
  let pointer = { x: 602, y: 28 };
  const s = await app(t, { screen: { getCursorScreenPoint: () => pointer } });
  s.bar.getBounds = () => ({ x: 480, y: 7, width: 42, height: 42 });
  assert.equal((await s.look()).reason, "pointer");
  // The line reaches from 301 to 701.
  pointer = { x: 760, y: 28 };
  assert.equal((await s.look()).reason, "pointer");
  pointer = { x: 762, y: 28 };
  assert.equal((await s.look()).shown, "repeat");
});

test("main.js: the line can't take the keyboard from a click, the card can", async (t) => {
  const takes = [];
  const s = await app(t, { driver: { activates: (_, on) => takes.push(on) } });
  await s.look();
  s.send("held", true, false);
  assert.equal(takes.at(-1), false);
  // Something else takes the bar: it is an ordinary bar again.
  s.send("offer", "left", s.view().id);
  assert.equal(takes.at(-1), true);
  assert.equal(s.inside.suggestions().up(), null);
  await s.rest();
  assert.equal(takes.at(-1), false);
  s.send("offer", "open", s.view().id);
  assert.equal(takes.at(-1), true);
});

test("main.js: with a crosshair on, the line goes when an app begins to fill the screen", async (t) => {
  let full = false;
  const s = await app(t, {
    driver: { fullScreenApp: () => full, screenBusy: () => true },
  });
  await s.look();
  s.send("held", true, false);
  full = true;
  await until(() => s.inside.suggestions().up() === null);
  assert.equal(s.view().show, null);
});

test("main.js: news of an update never comes over an offer", async (t) => {
  const s = await app(t);
  s.hooks.updater.offer = { version: "9.9.9" };
  await s.look();
  s.send("held", true, false);
  s.hooks.updates.offered();
  s.send("offer", "open", s.view().id);
  s.hooks.updates.offered();
  assert.ok(!s.names().includes("offer"));
  await s.inside.show({ listen: false });
  assert.ok(s.names().includes("offer"), "told when the person opens the bar");
});

test("main.js: closing Settings never gives the keyboard to an offer's line", async (t) => {
  const s = await app(t);
  let back;
  s.inside.settingsWindow.open = (_, { returnTo }) => ((back = returnTo), true);
  await s.inside.show({ listen: false });
  s.inside.choose("settings");
  assert.equal(back.isVisible(), true);
  await s.rest();
  await s.look();
  s.send("held", true, false);
  assert.equal(s.orb.open, true);
  assert.equal(back.isVisible(), false);
  s.inside.choose("settings");
  assert.equal(back, null);
});

test("main.js: the emergency stop rests offers until the person opens Aether", async (t) => {
  const s = await app(t);
  const wire = s.inside.suggestions();
  const calls = [];
  for (const name of ["halt", "opened"]) {
    const real = wire[name];
    wire[name] = (...args) => (calls.push(name), real(...args));
  }
  s.hooks.emergencyStop();
  assert.deepEqual(calls, ["halt"]);
  await s.inside.show({ listen: false });
  assert.deepEqual(calls, ["halt", "opened"]);
});

test("main.js: a paused task from before a restart is not offered", async (t) => {
  const s = await app(t, { records: false });
  const store = s.inside.stored();
  store.add("tasks", {
    status: "paused",
    startedAt: Date.now() - 3 * HOUR,
    pausedAt: Date.now() - 2 * HOUR,
    steps: 0,
  });
  s.tasks.restore(store.list("tasks"));
  assert.equal((await s.look()).reason, "none");
});

test("main.js: only the bar's offer message and the one setting reach an offer", () => {
  const main = source("main.js");
  assert.doesNotMatch(main, /suggestKinds|sug-/);
  const from = main.indexOf('ipcMain.on("offer"');
  const body = main.slice(from, main.indexOf("\n});", from));
  assert.match(body, /if \(!fromBar\(event\)/);
  assert.equal([...main.matchAll(/suggestions\(\)\.action\(/g)].length, 1);
  // The yes to the question is the only thing in main.js that switches it on.
  assert.equal([...main.matchAll(/change\("offers"/g)].length, 1);
  const at = main.indexOf("function suggestions(");
  const wiring = main.slice(at, main.indexOf("\n}\n", at));
  assert.match(wiring, /setOn: \(value\) => change\("offers", value\)/);
  // A yes never schedules, saves, approves or records.
  for (const word of [
    "schedules()",
    "learned()",
    "approve",
    "startRecording",
    "recording.start",
    "claude",
  ])
    assert.ok(!wiring.includes(word), word);
  // Answered with the owner's origin in one place: the wiring's action().
  assert.equal(
    [...source("suggest-wiring.js").matchAll(/origin: "owner"/g)].length,
    1,
  );
  // The first look comes after the saved settings are read, with the orb.
  const start = main.indexOf("quietly(startOffers)");
  assert.ok(start > main.indexOf("fromFile(saved)"));
  assert.ok(start > main.indexOf("orb = makeOrb()"));
});

test("the Offers page answers only the Settings window", async (t) => {
  const s = await app(t);
  await assert.rejects(
    async () => s.main.invoke("offers", "view"),
    /Unknown window/,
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
    power: powered({
      getSystemIdleTime: () => idle,
      getSystemIdleState: (seconds) => (idle >= seconds ? "idle" : "active"),
    }),
  });
  const { suggestFacts, fullScreenTold } = main.inside;
  fullScreenTold(true);
  const facts = await suggestFacts();
  assert.deepEqual(facts, {
    ...calm(),
    // The test has no orb, so nothing may be offered beside it.
    resting: false,
    // Where the widest line would open, not where the bar is now.
    line: { x: 0, y: 0, width: 400, height: 42 },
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

test("no suggestion text or store reaches a Claude prompt", () => {
  for (const name of [
    "intelligence/claude-prompt.js",
    "intelligence/claude-code.js",
    "intelligence/claude-client.js",
  ]) {
    const text = source(name);
    assert.ok(!/require\([^)]*(suggest|store)/.test(text), name);
    assert.ok(!/suggestKinds|offersOff|suggest-wiring/.test(text), name);
  }
});
