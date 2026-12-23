// Offers (Phase 9, DECISIONS D80): the rules over the real store, with a fake
// clock, fake timers and fake facts. Nothing real runs, no program is started
// and no request leaves the process.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore, collections } = require("../app/store");
const {
  createSuggester,
  candidates,
  hold,
  dailyLimit,
  stateOf,
  callFact,
  gameFact,
  inUse,
  digest,
  KINDS,
  WARNINGS,
} = require("../app/suggest");

const at = (...parts) => new Date(...parts).getTime();
const MINUTE = 60e3;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
// The hourly look: a little more than the hour between two offers.
const LOOK = HOUR + MINUTE;
// Nothing in the way: every fact says it is a good moment.
const calm = () => ({
  busy: false,
  resting: true,
  line: { x: 0, y: 0, width: 42, height: 42 },
  pointer: { x: 500, y: 500 },
  typing: false,
  idle: 10,
  here: "active",
  front: "no",
  quiet: false,
  fullScreen: false,
  mode: null,
  lowResource: false,
  power: { onBattery: false, percent: null },
  level: 20,
  game: "no",
  call: "no",
});
// An offer of a kind whose own rule comes with a later step.
const other = (kind, key = "", more = {}) => ({
  kind,
  about: digest(kind, key),
  values: {},
  ...more,
});

function setup(
  t,
  {
    on = true,
    canRun = true,
    daily,
    facts = calm,
    start = at(2026, 11, 21, 10, 0),
    // What store.json holds already.
    data,
  } = {},
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-suggest-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "store.json");
  if (data) fs.writeFileSync(file, JSON.stringify(data));
  // `set` is how far somebody moved the clock; the time the computer is on
  // doesn't move with it.
  const clock = { now: start, set: 0 };
  const store = createStore({ dir, now: () => clock.now });
  const log = { facts: 0, asked: [], changes: 0, timers: [], looked: [] };
  const state = {
    on,
    asks: false,
    canResume: () => true,
    daily,
    canRun,
    others: [],
    facts,
  };
  const make = () =>
    createSuggester({
      store,
      now: () => clock.now,
      uptime: () => clock.now - clock.set,
      on: () => state.on,
      asks: () => state.asks,
      canResume: (id) => state.canResume(id),
      daily: () => state.daily,
      canRun: () => state.canRun,
      hours: () => 24,
      others: () => state.others,
      facts: async (asked) => {
        log.facts++;
        log.asked.push(asked);
        return state.facts();
      },
      changed: () => log.changes++,
      looked: (again) => log.looked.push(again),
      setTimer: (fn, ms) => {
        const timer = { fn, at: clock.now + ms, ms, unref() {} };
        log.timers.push(timer);
        return timer;
      },
      clearTimer: (timer) => {
        log.timers = log.timers.filter((each) => each !== timer);
      },
    });
  const s = { store, file, clock, log, state, suggester: make() };
  // Aether starts again: the store stays, memory doesn't.
  s.restart = () => {
    log.timers = [];
    s.suggester = make();
  };
  // The clock is set to another time. Timers don't notice.
  s.setClock = (to) => {
    const moved = to - clock.now;
    clock.now = to;
    clock.set += moved;
    for (const timer of log.timers) timer.at += moved;
  };
  // Moves the clock and runs each timer when its time comes.
  s.pass = async (ms) => {
    const end = clock.now + ms;
    for (;;) {
      const next = log.timers
        .filter((timer) => timer.at <= end)
        .sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      log.timers = log.timers.filter((each) => each !== next);
      clock.now = Math.max(clock.now, next.at);
      next.fn();
      await new Promise(setImmediate);
    }
    clock.now = end;
  };
  s.waiting = () => s.suggester.view().pending[0];
  // The person looks at what waits, and answers it a second later.
  s.answer = (choice, id = s.waiting()?.id) => {
    s.suggester.seen([id]);
    clock.now += 1000;
    return s.suggester.answer(id, choice, { origin: "owner" });
  };
  s.shown = () =>
    store.list("suggestions").filter((r) => r.outcome === "shown");
  // A finished task in the history: the same codes app/checkpoint.js keeps.
  s.done = (tools, startedAt, extra = {}) =>
    store.add("tasks", {
      status: "done",
      startedAt,
      endedAt: startedAt + 60e3,
      tools,
      steps: tools.length,
      ...extra,
    });
  s.paused = (ago = 2 * HOUR) =>
    store.add("tasks", {
      status: "paused",
      startedAt: clock.now - ago - HOUR,
      pausedAt: clock.now - ago,
      steps: 0,
    });
  s.procedure = (name, tools, extra = {}) =>
    store.add("procedures", {
      name,
      source: "learned",
      approved: true,
      tools: [...new Set(tools)],
      steps: tools.length,
      plan: tools.map((tool) => ({ tool, role: "button" })),
      ...extra,
    });
  return s;
}

// Three runs of the same steps on three days, the way "repeat" sees them.
function threeRepeats({ done, clock }) {
  for (const days of [3, 2, 1])
    done(["open", "click", "type"], clock.now - days * DAY);
}

test("off until a plain yes: nothing runs, nothing is read, no timer", async (t) => {
  // An older list of kinds, or anything else that isn't true, is no yes.
  for (const on of [undefined, null, false, ["repeat"], "true", 1]) {
    const s = setup(t);
    s.state.on = on;
    threeRepeats(s);
    let reads = 0;
    const list = s.store.list.bind(s.store);
    s.store.list = (name) => (reads++, list(name));
    s.suggester.start();
    for (const event of ["start", "wake", "finished", "tick"])
      assert.deepEqual(await s.suggester.poke(event), { reason: "off" });
    assert.equal(s.suggester.enabled(), false);
    assert.equal(s.log.timers.length + s.log.facts + s.log.changes + reads, 0);
    assert.deepEqual(s.suggester.view().pending, []);
  }
});

test("switched off: what waits is gone, no answer counts and no timer is left", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  s.suggester.start();
  await s.suggester.poke("start");
  const { id } = s.waiting();
  s.suggester.seen([id]);
  s.clock.now += 1000;
  s.state.on = false;
  assert.equal(
    s.suggester.answer(id, "accept", { origin: "owner" }).reason,
    "not-found",
  );
  assert.equal((await s.suggester.poke("tick")).reason, "off");
  assert.equal(s.log.timers.length, 0);
  // On again: it isn't still waiting.
  s.state.on = true;
  assert.equal(s.waiting(), undefined);
  // Switched off while the facts were read: nothing is shown.
  const s2 = setup(t);
  threeRepeats(s2);
  s2.state.facts = () => ((s2.state.on = false), calm());
  assert.equal((await s2.suggester.poke("start")).reason, "off");
  assert.equal(s2.shown().length, 0);
});

test("the daily number: 10 unless set, 1 to 10", () => {
  for (const value of [undefined, 0, 11, 1.5, "3"])
    assert.equal(dailyLimit(value), 10);
  assert.equal(dailyLimit(5), 5);
});

test("the same steps three times suggests showing Aether once", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  const out = await s.suggester.poke("start");
  assert.equal(out.shown, "repeat");
  const [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "repeat");
  assert.deepEqual(pending.values, { count: 3, steps: 3 });
  assert.equal(s.log.changes, 1);
  const [record] = s.store.list("suggestions");
  assert.equal(record.kind, "repeat");
  assert.equal(record.outcome, "shown");
  assert.match(record.about, /^[0-9a-f]{16}$/);
  // Only codes are stored: no tool names, no counts, no words.
  assert.deepEqual(Object.keys(record).sort(), [
    "about",
    "createdAt",
    "id",
    "kind",
    "outcome",
  ]);
});

test("repeat needs three finished runs and skips steps a procedure already has", () => {
  const now = at(2026, 11, 21, 10, 0);
  const task = (tools, ago, status = "done") => ({
    id: String(ago),
    status,
    startedAt: now - ago,
    tools,
  });
  const base = { now, hours: 24 };
  // Twice is not enough; a failed run doesn't count; one step is too few.
  assert.deepEqual(
    candidates({
      ...base,
      tasks: [
        task(["open", "click"], DAY),
        task(["open", "click"], 2 * DAY),
        task(["open", "click"], 3 * DAY, "failed"),
        task(["open"], DAY),
        task(["open"], 2 * DAY),
        task(["open"], 3 * DAY),
      ],
      procedures: [],
    }),
    [],
  );
  // Older than 30 days doesn't count.
  assert.deepEqual(
    candidates({
      ...base,
      tasks: [
        task(["open", "click"], DAY),
        task(["open", "click"], 2 * DAY),
        task(["open", "click"], 31 * DAY),
      ],
      procedures: [],
    }),
    [],
  );
  const three = [1, 2, 3].map((d) => task(["open", "click"], d * DAY));
  assert.equal(
    candidates({ ...base, tasks: three, procedures: [] })[0].kind,
    "repeat",
  );
  // A learned procedure with the same steps (desktop.* names) covers it.
  assert.deepEqual(
    candidates({
      ...base,
      tasks: three,
      procedures: [
        {
          id: "p",
          name: "Notes",
          approved: true,
          plan: [{ tool: "desktop.open" }, { tool: "desktop.click" }],
        },
      ],
    }),
    [],
  );
});

test("a task paused at least an hour ago suggests carrying it on", async (t) => {
  const s = setup(t);
  assert.ok(s.paused().ok);
  await s.suggester.poke("start");
  const [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "resume");
  assert.deepEqual(pending.values, { hours: 2 });
  // A pause too recent, or older than checkpoints last, says nothing.
  const fresh = candidates({
    now: s.clock.now,
    hours: 24,
    canResume: () => true,
    tasks: [
      { id: "a", status: "paused", pausedAt: s.clock.now - 10 * 60e3 },
      { id: "b", status: "paused", pausedAt: s.clock.now - 25 * HOUR },
    ],
    procedures: [],
  });
  assert.deepEqual(fresh, []);
});

test("a paused task Aether has no words for any more is not offered", async (t) => {
  const s = setup(t);
  const { id } = s.paused();
  const asked = [];
  s.state.canResume = (task) => (asked.push(task), false);
  assert.equal((await s.suggester.poke("start")).reason, "none");
  assert.deepEqual(asked, [id]);
  // Its words go while the offer waits: a yes does nothing.
  s.state.canResume = () => true;
  await s.suggester.poke("tick");
  const paused = s.waiting().id;
  s.suggester.seen([paused]);
  s.clock.now += 1000;
  s.state.canResume = () => false;
  assert.equal(
    s.suggester.answer(paused, "accept", { origin: "owner" }).reason,
    "untrue",
  );
});

test("the first question: once a day on three days at most, and nothing else before a yes", async (t) => {
  const s = setup(t, { on: undefined });
  s.state.on = undefined;
  s.state.asks = true;
  threeRepeats(s);
  s.paused();
  const lists = [];
  const list = s.store.list.bind(s.store);
  s.store.list = (name) => (lists.push(name), list(name));
  // The same good moment as every offer, and no hourly look of its own.
  s.suggester.start();
  s.state.facts = () => ({ ...calm(), call: "yes" });
  assert.equal((await s.suggester.poke("start")).reason, "call");
  assert.equal(s.shown().length, 0);
  s.state.facts = calm;
  for (const day of [1, 2, 3]) {
    assert.equal((await s.suggester.poke("start")).shown, "hello", day);
    assert.equal((await s.suggester.poke("tick")).shown, undefined);
    await s.pass(2 * HOUR);
    assert.equal(s.waiting(), undefined);
    assert.equal((await s.suggester.poke("tick")).reason, "none", day);
    await s.pass(DAY);
  }
  assert.equal((await s.suggester.poke("start")).reason, "none");
  assert.equal(s.log.timers.length, 0);
  // Before the yes it looks at nothing but its own showings and Nevers.
  assert.deepEqual([...new Set(lists)].sort(), ["offersOff", "suggestions"]);
});

test("the first question has a yes and a no, never a Never", async (t) => {
  const s = setup(t);
  s.state.on = undefined;
  s.state.asks = true;
  await s.suggester.poke("start");
  assert.equal(s.answer("never").reason, "choice");
  assert.deepEqual(s.answer("accept"), {
    ok: true,
    handoff: { kind: "hello" },
  });
  s.state.on = true;
  s.state.asks = false;
  assert.equal(s.waiting(), undefined);
  assert.equal(s.store.list("offersOff").length, 0);
});

test("usual: a learned procedure run around this time on three days", async (t) => {
  // Only the procedure's own runs count: 8D names it as the task's parent.
  const s = setup(t);
  const made = s.procedure("Weekly report", ["desktop.open", "desktop.click"]);
  for (const days of [7, 5, 2])
    s.done(["open", "click"], s.clock.now - days * DAY + 20 * 60e3, {
      parent: made.id,
    });
  await s.suggester.poke("start");
  const [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "usual");
  assert.equal(pending.values.name, "Weekly report");
  assert.equal(pending.values.days, 3);
  // Already run today: nothing.
  const s2 = setup(t);
  const made2 = s2.procedure("Weekly report", [
    "desktop.open",
    "desktop.click",
  ]);
  for (const days of [7, 5, 2])
    s2.done(["open", "click"], s2.clock.now - days * DAY, { parent: made2.id });
  s2.done(["open", "click"], s2.clock.now - HOUR, { parent: made2.id });
  await s2.suggester.poke("start");
  assert.equal(s2.suggester.view().pending.length, 0);
  // Far from this time of day: nothing.
  const s3 = setup(t);
  const made3 = s3.procedure("Weekly report", [
    "desktop.open",
    "desktop.click",
  ]);
  for (const days of [7, 5, 2])
    s3.done(["open", "click"], s3.clock.now - days * DAY + 4 * HOUR, {
      parent: made3.id,
    });
  await s3.suggester.poke("start");
  assert.equal(s3.suggester.view().pending.length, 0);
  // The same steps without a parent are never counted.
  const s4 = setup(t);
  s4.procedure("Weekly report", ["desktop.open", "desktop.click"]);
  for (const days of [7, 5, 2])
    s4.done(["open", "click"], s4.clock.now - days * DAY + 20 * 60e3);
  await s4.suggester.poke("start");
  assert.equal(s4.suggester.view().pending.length, 0);
});

test("usual needs a computer that can run a saved procedure", () => {
  const now = at(2026, 11, 21, 10, 0);
  const procedures = [
    {
      id: "p",
      name: "Save notes",
      approved: true,
      tools: ["desktop.click", "desktop.type"],
    },
  ];
  const tasks = [2, 3, 4].map((days) => ({
    status: "done",
    parent: "p",
    startedAt: now - days * DAY,
    tools: ["click", "type"],
  }));
  const kinds = (canRun) =>
    candidates({ tasks, procedures, now, canRun }).map((each) => each.kind);
  assert.deepEqual(kinds(true), ["usual"]);
  assert.deepEqual(kinds(false), []);
});

// Ten different ordinary offers, each due all day.
const plenty = (count = 12) =>
  Array.from({ length: count }, (_, i) => other("missed", "schedule " + i));

test("at most ten a day: eight ordinary, the rest only for warnings", async (t) => {
  const s = setup(t, { start: at(2026, 11, 21, 8, 0) });
  s.state.others = plenty();
  // A yes each time, so three in a row never stop it.
  for (let i = 0; i < 8; i++) {
    assert.equal((await s.suggester.poke("tick")).shown, "missed", String(i));
    assert.ok(s.answer("accept").ok);
    await s.pass(HOUR);
    // Aether starting again doesn't start the count again.
    s.restart();
  }
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  s.state.others.push(other("disk"), other("battery", "", { since: 0 }));
  assert.equal((await s.suggester.poke("tick")).shown, "battery");
  s.answer("accept");
  await s.pass(10 * MINUTE);
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
  s.answer("accept");
  assert.equal(s.shown().length, 10);
  // Ten is the end of it, for a warning as well.
  s.state.others.push(other("disk", "another"));
  await s.pass(HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  // Midnight starts a new day.
  s.clock.now = at(2026, 11, 21, 23, 59);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  s.clock.now = at(2026, 11, 22, 0, 0);
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
  // A lower number holds.
  const s2 = setup(t, { daily: 1 });
  s2.state.others = plenty();
  await s2.suggester.poke("start");
  s2.answer("accept");
  await s2.pass(2 * HOUR);
  assert.equal((await s2.suggester.poke("tick")).reason, "budget");
});

test("an ordinary one is an hour after any other, a warning ten minutes", async (t) => {
  const s = setup(t);
  s.state.others = plenty();
  await s.suggester.poke("start");
  s.answer("accept");
  await s.pass(59 * MINUTE - 1000);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  await s.pass(MINUTE);
  assert.equal((await s.suggester.poke("tick")).shown, "missed");
  s.answer("accept");
  s.state.others = [other("disk"), ...plenty()];
  await s.pass(9 * MINUTE - 1000);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  await s.pass(MINUTE);
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
  s.answer("accept");
  // The hour counts from the warning too.
  await s.pass(55 * MINUTE);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  await s.pass(5 * MINUTE);
  assert.equal((await s.suggester.poke("tick")).shown, "missed");
});

test("a habit keeps its time: ten minutes after any other, in an ordinary one's place, once", async (t) => {
  const s = setup(t);
  s.state.others = [other("brief")];
  await s.suggester.poke("start");
  const habit = (key) => other("habit", key, { since: s.clock.now });
  s.state.others.push(habit("a"));
  await s.pass(9 * MINUTE);
  assert.equal((await s.suggester.poke("time")).reason, "budget");
  await s.pass(MINUTE);
  assert.equal((await s.suggester.poke("time")).shown, "habit");
  // A second one ten minutes later, and the first isn't said twice.
  s.state.others.push(habit("b"));
  await s.pass(10 * MINUTE);
  assert.equal((await s.suggester.poke("time")).shown, "habit");
  await s.pass(10 * MINUTE);
  assert.equal((await s.suggester.poke("time")).reason, "none");
  assert.equal(s.shown().filter((r) => r.kind === "habit").length, 2);
  // The others still wait an hour after it.
  s.state.others = plenty();
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
});

test("a brief that is read and closed is no refusal, and one that has to wait isn't shown", async (t) => {
  const s = setup(t);
  s.state.others = [other("brief", "", { later: true })];
  assert.equal((await s.suggester.poke("start")).reason, "none");
  s.state.others = [other("brief")];
  assert.equal((await s.suggester.poke("tick")).shown, "brief");
  // What waits stays, also when it would have to wait now.
  s.state.others = [other("brief", "", { later: true })];
  await s.suggester.poke("tick");
  assert.equal(s.waiting().kind, "brief");
  assert.ok(s.answer("later").ok);
  s.state.others = plenty();
  for (let i = 0; i < 3; i++) {
    await s.pass(HOUR);
    assert.equal((await s.suggester.poke("tick")).shown, "missed", String(i));
    s.answer("later");
  }
  await s.pass(HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
});

test("one new habit is asked about in a day", async (t) => {
  const s = setup(t);
  s.state.others = [other("spot", "a"), other("spot", "b")];
  assert.equal((await s.suggester.poke("tick")).shown, "spot");
  s.answer("accept");
  await s.pass(2 * HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  s.clock.now = at(2026, 11, 22, 10, 0);
  assert.equal((await s.suggester.poke("tick")).shown, "spot");
});

test("a look says whether another one follows", async (t) => {
  const s = setup(t);
  s.state.facts = () => ({ ...calm(), typing: true });
  s.state.others = plenty();
  await s.suggester.poke("start");
  await s.pass(HOUR / 2);
  assert.deepEqual(s.log.looked, [true, true, true, true, true]);
  await s.pass(HOUR / 2);
  assert.deepEqual(s.log.looked.slice(5), [false]);
});

test("three ordinary ones in a row without a yes: none until tomorrow", async (t) => {
  const s = setup(t);
  s.state.others = plenty();
  // Not now, no answer at all, Never: none of them is a yes.
  for (const choice of ["later", null, "never"]) {
    assert.equal((await s.suggester.poke("tick")).shown, "missed");
    if (choice) assert.ok(s.answer(choice).ok);
    await s.pass(HOUR);
  }
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  // A warning still comes, and a yes to it changes nothing for the others.
  s.state.others.push(other("disk"));
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
  s.answer("accept");
  await s.pass(3 * HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  s.clock.now = at(2026, 11, 22, 9, 0);
  s.state.others = plenty();
  assert.equal((await s.suggester.poke("tick")).shown, "missed");
  // A yes between them starts the row again.
  const s2 = setup(t);
  s2.state.others = plenty();
  for (const choice of ["later", "later", "accept", "later", "later"]) {
    assert.equal((await s2.suggester.poke("tick")).shown, "missed");
    s2.answer(choice);
    await s2.pass(HOUR);
  }
  assert.equal((await s2.suggester.poke("tick")).shown, "missed");
});

test("one waits at a time: a warning takes an ordinary one's place, never the other way", async (t) => {
  const s = setup(t);
  s.state.others = [other("brief")];
  await s.suggester.poke("start");
  const brief = s.waiting().id;
  s.state.others.push(other("disk"));
  assert.equal((await s.suggester.poke("tick")).reason, "budget");
  await s.pass(10 * MINUTE);
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
  assert.deepEqual(
    s.suggester.view().pending.map((each) => each.kind),
    ["disk"],
  );
  // The one it replaced can't be answered any more.
  assert.equal(s.answer("accept", brief).reason, "not-found");
  s.state.others = [...s.state.others, ...plenty()];
  await s.pass(HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "waiting");
  assert.equal(s.waiting().kind, "disk");
  // An ordinary one takes another's place after an hour, unanswered.
  const s2 = setup(t);
  s2.state.others = plenty(2);
  await s2.suggester.poke("start");
  const first = s2.waiting().id;
  await s2.pass(HOUR);
  assert.equal((await s2.suggester.poke("tick")).shown, "missed");
  assert.notEqual(s2.waiting().id, first);
  assert.deepEqual(
    s2.store.list("suggestions").map((r) => r.outcome),
    ["shown", "shown"],
  );
});

test("the most useful one comes first, warnings before everything", async (t) => {
  assert.deepEqual([...KINDS].slice(0, 2), [...WARNINGS]);
  const s = setup(t);
  threeRepeats(s);
  s.paused();
  s.state.others = [other("spot"), other("back"), other("battery")];
  const seen = [];
  for (let i = 0; i < 5; i++) {
    seen.push((await s.suggester.poke("tick")).shown);
    s.answer("accept");
    await s.pass(HOUR);
  }
  assert.deepEqual(seen, ["battery", "back", "resume", "spot", "repeat"]);
});

test("no answer: it leaves after two hours, a habit or usual time after 45 minutes, the brief at 14:00", async (t) => {
  for (const [kind, minutes] of [
    ["missed", 120],
    ["disk", 120],
    ["habit", 45],
    ["usual", 45],
    ["brief", 240],
  ]) {
    const s = setup(t);
    s.state.others = [other(kind)];
    assert.equal((await s.suggester.poke("start")).shown, kind);
    const { changes } = s.log;
    await s.pass(minutes * MINUTE - 1);
    assert.equal(s.waiting()?.kind, kind, kind);
    // The dot has to go by itself, so the caller is told.
    await s.pass(1);
    assert.equal(s.log.changes, changes + 1, kind);
    assert.equal(s.waiting(), undefined, kind);
    assert.equal(s.log.timers.length, 0);
  }
  // The laptop slept past that time: gone when it is looked at.
  const s = setup(t);
  s.state.others = [other("missed")];
  await s.suggester.poke("start");
  s.clock.now += 5 * HOUR;
  assert.equal(s.waiting(), undefined);
});

test("no longer true: it leaves at the next look, and a yes does nothing", async (t) => {
  const s = setup(t);
  s.state.others = [other("battery")];
  await s.suggester.poke("start");
  s.state.others = [];
  const { changes } = s.log;
  await s.suggester.poke("finished");
  assert.equal(s.waiting(), undefined);
  assert.equal(s.log.changes, changes + 1);
  const s2 = setup(t);
  s2.state.others = [other("missed", "a")];
  await s2.suggester.poke("start");
  const { id } = s2.waiting();
  s2.suggester.seen([id]);
  s2.clock.now += 1000;
  s2.state.others = [];
  assert.deepEqual(s2.suggester.answer(id, "accept", { origin: "owner" }), {
    ok: false,
    reason: "untrue",
  });
  assert.equal(s2.waiting(), undefined);
  assert.deepEqual(
    s2.store.list("suggestions").map((r) => r.outcome),
    ["shown"],
  );
});

test("a held look uses nothing up: the next one comes a minute later", async (t) => {
  let held = true;
  const s = setup(t, { facts: () => ({ ...calm(), typing: held }) });
  threeRepeats(s);
  assert.equal((await s.suggester.poke("tick")).reason, "typing");
  assert.equal(s.store.list("suggestions").length, 0);
  assert.equal(s.log.changes, 0);
  // The last reason stays in memory, for Settings.
  assert.deepEqual(s.suggester.view().held, {
    reason: "typing",
    at: s.clock.now,
  });
  held = false;
  await s.pass(MINUTE);
  assert.equal(s.waiting()?.kind, "repeat");
  // No later look is left behind; only the two hours of the offer.
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [2 * HOUR],
  );
});

test("held all the time: five later looks, then only a new moment looks again", async (t) => {
  const s = setup(t, { facts: () => ({ ...calm(), call: "yes" }) });
  threeRepeats(s);
  await s.suggester.poke("start");
  const times = [];
  while (s.log.timers.length) {
    assert.equal(s.log.timers.length, 1);
    times.push(s.log.timers[0].ms / MINUTE);
    await s.pass(s.log.timers[0].ms);
  }
  assert.deepEqual(times, [1, 2, 5, 10, 15]);
  assert.equal(s.log.facts, 6);
  // A new moment starts five new ones. A moment between them adds none.
  await s.suggester.poke("wake");
  await s.suggester.poke("finished");
  assert.equal(s.log.timers.length, 1);
  assert.equal(s.log.timers[0].ms, MINUTE);
  // Nothing due any more: no later look.
  s.store.clear("tasks");
  await s.pass(MINUTE);
  assert.equal(s.log.timers.length, 0);
  assert.equal((await s.suggester.poke("tick")).reason, "none");
  assert.equal(s.log.timers.length, 0);
  // Stop at quit ends the one that waits.
  threeRepeats(s);
  await s.suggester.poke("wake");
  s.suggester.stop();
  assert.equal(s.log.timers.length, 0);
});

test("one hourly look while offers are on, and it ends when they are off", async (t) => {
  const s = setup(t);
  s.suggester.start();
  s.suggester.start();
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [LOOK],
  );
  await s.pass(LOOK);
  assert.equal(s.log.timers.length, 1);
  s.state.on = false;
  await s.pass(LOOK);
  assert.equal(s.log.timers.length, 0);
  s.state.on = true;
  s.suggester.start();
  s.suggester.stop();
  assert.equal(s.log.timers.length, 0);
});

test("every hold alone stops an offer, and so does a fact that is missing or unclear", () => {
  assert.equal(hold(calm()), null);
  const cases = [
    [{ busy: true }, "busy"],
    [{ busy: undefined }, "busy"],
    // Only beside a visible orb at rest.
    [{ resting: false }, "open"],
    [{ resting: undefined }, "open"],
    // A letter was typed or the mouse moved less than 3 seconds ago.
    [{ typing: true }, "typing"],
    [{ typing: undefined }, "typing"],
    [{ idle: 0 }, "typing"],
    [{ idle: 2 }, "typing"],
    [{ idle: undefined }, "typing"],
    [{ here: "idle" }, "away"],
    [{ here: "locked" }, "away"],
    [{ here: "unknown" }, "away"],
    [{ here: undefined }, "away"],
    [{ pointer: { x: 20, y: 20 } }, "pointer"],
    [{ pointer: { x: 101, y: 20 } }, "pointer"],
    [{ pointer: null }, "pointer"],
    [{ line: undefined }, "pointer"],
    [{ front: "yes" }, "excluded"],
    [{ front: "unknown" }, "excluded"],
    [{ quiet: true }, "quiet"],
    [{ quiet: "yes" }, "quiet"],
    [{ fullScreen: true }, "full-screen"],
    [{ fullScreen: undefined }, "full-screen"],
    [{ mode: "gaming" }, "mode"],
    [{ mode: "presentation" }, "mode"],
    [{ lowResource: true }, "mode"],
    [{ power: { onBattery: true, percent: 10 } }, "battery"],
    // Unknown battery level on battery counts as low (as schedules do).
    [{ power: { onBattery: true, percent: null } }, "battery"],
    [{ power: null }, "battery"],
    [{ game: "yes" }, "game"],
    [{ game: "unknown" }, "game"],
    [{ game: undefined }, "game"],
    // A call or a shared screen that can't be ruled out holds it (Q15).
    [{ call: "yes" }, "call"],
    [{ call: "unknown" }, "call"],
    [{ call: undefined }, "call"],
  ];
  for (const [change, reason] of cases)
    for (const warn of [false, true])
      assert.equal(
        hold({ ...calm(), ...change }, { warn }),
        // A low battery is no reason to hold a warning about it.
        warn && reason === "battery" ? null : reason,
        JSON.stringify(change),
      );
  assert.equal(hold({ ...calm(), pointer: { x: 102, y: 20 } }), null);
  assert.equal(hold({ ...calm(), idle: 3 }), null);
  assert.equal(
    hold({ ...calm(), power: { onBattery: true, percent: 50 } }),
    null,
  );
  assert.equal(hold(null), "unknown");
});

test("a fact reader that throws holds, and the caller hears which offer it is for", async (t) => {
  const s = setup(t, {
    facts: () => {
      throw Error("no");
    },
  });
  threeRepeats(s);
  assert.equal((await s.suggester.poke("start")).reason, "unknown");
  assert.equal(s.store.list("suggestions").length, 0);
  s.state.others = [other("battery")];
  await s.suggester.poke("start");
  assert.deepEqual(s.log.asked, [{ warn: false }, { warn: true }]);
});

test("unanswered twice in a row: that offer rests 14 days, the brief after five", () => {
  const now = at(2026, 11, 21, 10, 0);
  const about = digest("x", "");
  const rows = (...days) =>
    days.map((day) => ({
      about,
      outcome: "shown",
      createdAt: now - day * DAY,
    }));
  const state = (kind, records) => stateOf(records, { kind, about }, now);
  assert.equal(state("missed", rows(1)), null);
  assert.equal(state("missed", rows(2, 1)), "ignored");
  assert.equal(state("missed", rows(16, 14)), null);
  // After its rest it counts from the start again.
  assert.equal(state("missed", rows(17, 16, 1)), null);
  assert.equal(state("missed", rows(18, 17, 2, 1)), "ignored");
  // An answer between them ends the row.
  const [first, last] = rows(4, 2);
  const no = { about, outcome: "snoozed", createdAt: now - 3 * DAY };
  assert.equal(state("missed", [first, no, last]), null);
  for (const kind of ["brief", "habit"]) {
    assert.equal(state(kind, rows(4, 3, 2, 1)), null, kind);
    assert.equal(state(kind, rows(5, 4, 3, 2, 1)), "ignored", kind);
  }
  // A warning is never given up, but it isn't said every day.
  assert.equal(state("disk", rows(9, 6, 3)), null);
  assert.equal(state("disk", rows(2)), "rests");
});

test("an answer about a check is for that run, and it comes once a day", () => {
  const about = digest("missed", "one");
  const then = at(2026, 11, 21, 21, 46);
  for (const outcome of ["shown", "snoozed", "accepted"]) {
    const state = (now, since) =>
      stateOf(
        [{ about, outcome, createdAt: then }],
        { kind: "missed", about, since },
        now,
      );
    // Not the next morning about the evening before.
    assert.equal(state(at(2026, 11, 22, 8, 1), then - 4 * HOUR), "today");
    // The next run is a new one, less than a day later.
    assert.equal(state(at(2026, 11, 22, 18, 1), at(2026, 11, 22, 18, 0)), null);
    assert.equal(state(then + HOUR, then + 1), "today");
  }
});

test("Not now rests a day, disk three days, the brief until tomorrow", () => {
  const then = at(2026, 11, 21, 10, 0);
  const about = digest("x", "");
  const state = (kind, outcome, now, more) =>
    stateOf(
      [{ about, outcome, createdAt: then }],
      { kind, about, ...more },
      now,
    );
  assert.equal(state("back", "snoozed", then + DAY - 1), "snoozed");
  assert.equal(state("back", "snoozed", then + DAY), null);
  // Free up space a week. Another 2 GB gone ends it, but not the same day.
  for (const [outcome, days] of [
    ["shown", 3],
    ["snoozed", 3],
    ["accepted", 7],
  ]) {
    assert.equal(state("disk", outcome, then + days * DAY - 1), "rests");
    assert.equal(state("disk", outcome, then + days * DAY), null);
    const less = { since: then + HOUR };
    assert.equal(state("disk", outcome, then + 2 * HOUR, less), "today");
    assert.equal(state("disk", outcome, then + DAY, less), null);
  }
  // The brief comes once a day, whatever the answer was.
  const midnight = at(2026, 11, 22, 0, 0);
  for (const outcome of ["shown", "snoozed", "accepted"]) {
    assert.equal(state("brief", outcome, midnight - 1), "today", outcome);
    assert.equal(state("brief", outcome, midnight), null, outcome);
  }
  // A yes: once a day, repeated steps a week.
  assert.equal(state("back", "accepted", midnight - 1), "accepted");
  assert.equal(state("back", "accepted", midnight), null);
  assert.equal(state("repeat", "accepted", then + 7 * DAY - 1), "accepted");
  assert.equal(state("repeat", "accepted", then + 7 * DAY), null);
  // The battery warning: once per discharge, and not at all without knowing
  // when that one began.
  for (const outcome of ["shown", "snoozed", "accepted"]) {
    assert.equal(
      state("battery", outcome, then + HOUR, { since: then - HOUR }),
      "discharge",
    );
    assert.equal(
      state("battery", outcome, then + HOUR, { since: then + 1 }),
      null,
    );
    assert.equal(state("battery", outcome, then + 9 * DAY), "discharge");
  }
});

test("Never is kept in its own list, which later answers can't push out", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  await s.suggester.poke("start");
  assert.deepEqual(s.answer("never"), { ok: true });
  assert.deepEqual(
    s.store.list("suggestions").map((r) => r.outcome),
    ["shown", "never"],
  );
  // The history drops its oldest at 1000. Here it holds 1000 later answers.
  const data = JSON.parse(fs.readFileSync(s.file, "utf8"));
  const [row] = data.collections.suggestions.records;
  data.collections.suggestions.records = Array.from({ length: 1000 }, () => ({
    ...row,
    kind: "missed",
    about: digest("missed", "x"),
  }));
  const later = setup(t, { data, start: s.clock.now + 60 * DAY });
  threeRepeats(later);
  assert.equal(later.store.list("suggestions").length, 1000);
  assert.equal((await later.suggester.poke("tick")).reason, "none");
  // Allowed again (removed from the list): it may come back.
  const [kept] = later.store.list("offersOff");
  assert.equal(kept.kind, "repeat");
  assert.ok(later.store.remove("offersOff", kept.id).ok);
  assert.equal((await later.suggester.poke("tick")).shown, "repeat");
});

test("a Never from before the list moves over once, and an old store file still opens", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  await s.suggester.poke("start");
  s.answer("never");
  const data = JSON.parse(fs.readFileSync(s.file, "utf8"));
  delete data.collections.offersOff;
  const { records } = data.collections.suggestions;
  // The same Never twice, and one of a kind that no longer exists.
  records.push(
    { ...records[1], id: records[1].id.replace(/^./, "0") },
    { ...records[1], id: records[1].id.replace(/^./, "1"), kind: "simpler" },
  );
  const old = setup(t, { data, start: s.clock.now + HOUR });
  assert.equal(old.store.list("suggestions").length, 4);
  assert.deepEqual(
    old.store.list("offersOff").map((r) => [r.kind, r.about]),
    [["repeat", records[1].about]],
  );
  assert.equal((await old.suggester.poke("tick")).reason, "none");
  // Allowed again stays allowed: the old record isn't read a second time.
  assert.ok(old.store.clear("offersOff").ok);
  const again = setup(t, {
    data: JSON.parse(fs.readFileSync(old.file, "utf8")),
  });
  assert.deepEqual(again.store.list("offersOff"), []);
});

test("Never for a spotted habit stops the habit too", async (t) => {
  const s = setup(t);
  const about = digest("habit", "same code");
  s.state.others = [{ kind: "spot", about, values: {} }];
  await s.suggester.poke("start");
  assert.ok(s.answer("never").ok);
  s.state.others = [{ kind: "habit", about, values: {} }];
  await s.pass(HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "none");
});

test("a Never that can't be kept: the answer says why, the offer goes and rests a day", async (t) => {
  const s = setup(t);
  s.state.others = [other("back")];
  await s.suggester.poke("start");
  for (let i = 0; i < 300; i++)
    s.store.add("offersOff", { kind: "missed", about: digest("x", "" + i) });
  assert.deepEqual(s.answer("never"), { ok: false, reason: "full" });
  assert.equal(s.waiting(), undefined);
  assert.equal(s.store.list("offersOff").length, 300);
  await s.pass(DAY - MINUTE);
  assert.equal((await s.suggester.poke("tick")).reason, "none");
  await s.pass(MINUTE);
  assert.equal((await s.suggester.poke("tick")).shown, "back");
  // Nothing can be written: whatever the answer, it goes and nothing starts.
  for (const choice of ["accept", "later", "never"]) {
    const s2 = setup(t);
    s2.state.others = [other("missed")];
    await s2.suggester.poke("start");
    s2.store.add = () => ({ ok: false, reason: "write-failed" });
    assert.deepEqual(s2.answer(choice), { ok: false, reason: "store" }, choice);
    assert.equal(s2.waiting(), undefined, choice);
  }
});

test("Never for a paused task rests that task and takes no place in the list", async (t) => {
  const s = setup(t);
  s.paused();
  await s.suggester.poke("start");
  assert.deepEqual(s.answer("never"), { ok: true });
  assert.equal(s.store.list("offersOff").length, 0);
  await s.pass(20 * HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "none");
  // Another paused task is another matter.
  s.paused();
  assert.equal((await s.suggester.poke("tick")).shown, "resume");
  // One from before the list stays where it was, and still counts.
  const data = JSON.parse(fs.readFileSync(s.file, "utf8"));
  data.collections.tasks.records.pop();
  data.collections.suggestions.records.pop();
  delete data.collections.offersOff;
  const old = setup(t, { data, start: s.clock.now });
  assert.equal((await old.suggester.poke("tick")).reason, "none");
  assert.equal(old.store.list("offersOff").length, 0);
});

test("the clock was ahead and is put right: records from the future hold nothing", async (t) => {
  for (const ahead of [365 * DAY, DAY, 3 * HOUR]) {
    const s = setup(t);
    const right = s.clock.now;
    s.setClock(right + ahead);
    s.state.others = plenty();
    for (let i = 0; i < 3; i++) {
      assert.equal((await s.suggester.poke("tick")).shown, "missed");
      s.answer("later");
      await s.pass(HOUR);
    }
    s.state.others = [other("disk")];
    assert.equal((await s.suggester.poke("tick")).shown, "disk");
    s.answer("later");
    s.setClock(right);
    s.restart();
    assert.equal((await s.suggester.poke("start")).shown, "disk", ahead);
    s.answer("accept");
    s.state.others = plenty();
    await s.pass(HOUR);
    assert.equal((await s.suggester.poke("tick")).shown, "missed", ahead);
  }
  // A Never holds whatever the clock says.
  for (const add of [threeRepeats, (s) => s.paused(5 * HOUR)]) {
    const s = setup(t);
    add(s);
    await s.suggester.poke("start");
    assert.ok(s.answer("never").ok);
    s.setClock(s.clock.now - HOUR);
    assert.equal((await s.suggester.poke("tick")).reason, "none");
  }
});

test("two warnings: the battery takes the drive's place, never the other way", async (t) => {
  const battery = other("battery", "", { since: 0 });
  const s = setup(t);
  s.state.others = [battery];
  await s.suggester.poke("start");
  s.state.others = [battery, other("disk")];
  await s.pass(HOUR);
  assert.equal((await s.suggester.poke("tick")).reason, "waiting");
  assert.equal(s.waiting().kind, "battery");
  // It left without an answer: now the drive.
  await s.pass(HOUR);
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
  const s2 = setup(t);
  s2.state.others = [other("disk")];
  await s2.suggester.poke("start");
  s2.state.others.push(battery);
  await s2.pass(10 * MINUTE);
  assert.equal((await s2.suggester.poke("tick")).shown, "battery");
});

test("a full drive nobody answers comes once a day, and leaves room for the others and the battery", async (t) => {
  const s = setup(t, { start: at(2026, 11, 21, 7, 0) });
  s.state.others = [other("disk"), ...plenty()];
  const seen = [];
  for (let i = 0; i < 60; i++) {
    const { shown } = await s.suggester.poke("tick");
    if (shown) seen.push([shown, new Date(s.clock.now).getHours()]);
    if (shown === "missed") s.answer("accept");
    await s.pass(15 * MINUTE);
  }
  assert.deepEqual(
    seen.filter(([kind]) => kind === "disk").map(([, hour]) => hour),
    [7],
  );
  assert.equal(seen.length, 9, String(seen));
  s.state.others.push(other("battery", "", { since: s.clock.now }));
  s.clock.now += MINUTE;
  assert.equal((await s.suggester.poke("tick")).shown, "battery");
  s.answer("later");
  // Three days later, not every day.
  s.state.others = [other("disk")];
  s.clock.now = at(2026, 11, 23, 7, 0);
  assert.equal((await s.suggester.poke("tick")).reason, "none");
  s.clock.now = at(2026, 11, 24, 7, 0);
  assert.equal((await s.suggester.poke("tick")).shown, "disk");
});

test("the hourly look alone brings one an hour, also when the facts take a moment", async (t) => {
  const s = setup(t, { start: at(2026, 11, 21, 8, 0) });
  s.state.facts = async () => ((s.clock.now += 100), calm());
  s.state.others = plenty();
  s.suggester.start();
  for (let i = 1; i <= 5; i++) {
    await s.pass(LOOK);
    assert.equal(s.shown().length, i);
    s.answer("accept");
  }
});

test("stopped or forgotten during a look: nothing is shown and no timer is left", async (t) => {
  for (const held of [false, true])
    for (const [end, left] of [
      ["forget", [LOOK]],
      ["stop", []],
    ]) {
      const s = setup(t);
      threeRepeats(s);
      s.suggester.start();
      s.state.facts = () => {
        s.suggester[end]();
        return { ...calm(), typing: held };
      };
      assert.deepEqual(await s.suggester.poke("tick"), { reason: "stopped" });
      assert.equal(s.waiting(), undefined);
      assert.equal(s.shown().length, 0);
      assert.deepEqual(
        s.log.timers.map((timer) => timer.ms),
        left,
      );
      // The next moment looks as always.
      s.state.facts = calm;
      assert.equal((await s.suggester.poke("wake")).shown, "repeat");
    }
});

test("the half second starts again each time it is opened, and no clock change touches it", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  await s.suggester.poke("start");
  const { id } = s.waiting();
  const later = () => s.suggester.answer(id, "later", { origin: "owner" });
  s.suggester.seen([id]);
  s.clock.now += 5;
  // Closed: no answer counts. Opened again an hour later: not at once.
  s.suggester.seen([]);
  s.clock.now += HOUR;
  assert.equal(later().reason, "unseen");
  s.suggester.seen([id]);
  s.clock.now += 10;
  assert.equal(later().reason, "early");
  // The clock goes back while it is open.
  s.setClock(s.clock.now - HOUR);
  s.clock.now += 490;
  assert.ok(later().ok);
});

test("usual: a run 20 minutes ago was the usual one, also across midnight", () => {
  const procedures = [
    {
      id: "p",
      name: "Night backup",
      approved: true,
      tools: ["desktop.open", "desktop.click"],
    },
  ];
  const run = (day) => ({
    status: "done",
    parent: "p",
    startedAt: at(2026, 11, day, 23, 50),
    tools: ["open", "click"],
  });
  const kinds = (days) =>
    candidates({
      tasks: days.map(run),
      procedures,
      now: at(2026, 11, 23, 0, 10),
      canRun: true,
    }).map((each) => each.kind);
  assert.deepEqual(kinds([20, 21, 22]), []);
  // Not done yet this time.
  assert.deepEqual(kinds([19, 20, 21]), ["usual"]);
});

test("a damaged store file starts empty, and the kept copy still holds the Never", async (t) => {
  // The limit PROACT-4 and PROACT-7 name (STORE-5).
  const s = setup(t);
  s.state.others = [other("missed")];
  await s.suggester.poke("start");
  s.answer("never");
  const whole = fs.readFileSync(s.file, "utf8");
  fs.writeFileSync(s.file, whole.slice(0, -5));
  const store = createStore({
    dir: path.dirname(s.file),
    now: () => s.clock.now,
  });
  assert.equal(store.list("offersOff").length, 0);
  const kept = fs
    .readdirSync(path.dirname(s.file))
    .find((name) => name.includes(".corrupt-"));
  assert.match(
    fs.readFileSync(path.join(path.dirname(s.file), kept), "utf8"),
    /"outcome":"never"/,
  );
  assert.deepEqual(store.aside(), { name: kept, at: s.clock.now });
});

test("after a damaged store file there are no offers until the next day", async (t) => {
  const s = setup(t);
  s.state.others = [other("missed")];
  const lost = { name: "store.json.corrupt-1", at: s.clock.now };
  s.store.aside = () => lost;
  assert.equal((await s.suggester.poke("start")).reason, "lost");
  s.clock.now += DAY;
  assert.equal((await s.suggester.poke("wake")).shown, "missed");
  // Kept aside while the clock was a year ahead: it holds nothing.
  const s2 = setup(t);
  s2.state.others = [other("missed")];
  s2.store.aside = () => ({ ...lost, at: s2.clock.now + 365 * DAY });
  assert.equal((await s2.suggester.poke("start")).shown, "missed");
});

test("the emergency stop says so when something waited", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  await s.suggester.poke("start");
  const changes = s.log.changes;
  s.suggester.forget();
  assert.equal(s.waiting(), undefined);
  assert.equal(s.log.changes, changes + 1);
  s.suggester.forget();
  assert.equal(s.log.changes, changes + 1);
});

test("only the person's own click on a card open for half a second answers", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  await s.suggester.poke("start");
  const { id } = s.waiting();
  const answer = (choice, origin = "owner", which = id) =>
    s.suggester.answer(which, choice, { origin });
  s.clock.now += HOUR;
  // Not yet seen: refused, even from the owner.
  for (const choice of ["accept", "later", "never"])
    assert.deepEqual(answer(choice), { ok: false, reason: "unseen" });
  s.suggester.seen([id]);
  assert.deepEqual(answer("accept"), { ok: false, reason: "early" });
  s.clock.now += 499;
  assert.deepEqual(answer("accept"), { ok: false, reason: "early" });
  s.clock.now += 1;
  // No origin, or any origin but the owner's click: refused.
  for (const origin of [null, "timer", "model", "toast", "voice", "screen"])
    assert.deepEqual(answer("accept", origin), {
      ok: false,
      reason: "not-owner",
    });
  assert.deepEqual(answer("approve"), { ok: false, reason: "choice" });
  assert.deepEqual(answer("toString"), { ok: false, reason: "choice" });
  for (const which of ["nope", undefined, 1])
    assert.equal(
      s.suggester.answer(which, "accept", { origin: "owner" }).reason,
      "not-found",
    );
  // A hand-off only names what to start. It carries no step, no tool call
  // and no approval: main.js starts it as the person's own request.
  assert.deepEqual(answer("accept"), {
    ok: true,
    handoff: { kind: "repeat" },
  });
  assert.deepEqual(
    s.store.list("suggestions").map((r) => r.outcome),
    ["shown", "accepted"],
  );
  // Answered once only.
  assert.equal(answer("accept").reason, "not-found");
});

test("no timer, look or event ever answers", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  s.paused();
  s.state.others = [...plenty(), other("disk"), other("battery")];
  s.suggester.start();
  for (let i = 0; i < 48; i++) {
    await s.suggester.poke(["tick", "finished", "wake", "start"][i % 4]);
    s.suggester.seen(s.suggester.view().pending.map((each) => each.id));
    await s.pass(HOUR);
  }
  assert.ok(s.shown().length > 5);
  assert.equal(s.shown().length, s.store.list("suggestions").length);
  assert.equal(s.store.list("offersOff").length, 0);
  // The object has no way to add an offer from outside, or to accept one
  // without a choice.
  assert.deepEqual(Object.keys(s.suggester).sort(), [
    "active",
    "answer",
    "enabled",
    "forget",
    "poke",
    "renew",
    "seen",
    "start",
    "stop",
    "view",
  ]);
});

test("a habit comes again the next day after Not now, and leaves when its time is over", async (t) => {
  const s = setup(t, { start: at(2026, 11, 21, 9, 10) });
  const due = () => other("habit", "code", { until: at(2026, 11, 21, 9, 45) });
  s.state.others = [due()];
  assert.equal((await s.suggester.poke("time")).shown, "habit");
  // At 9:45, not 45 minutes after it came.
  await s.pass(34 * MINUTE);
  assert.equal(s.suggester.view().pending.length, 1);
  await s.pass(2 * MINUTE);
  assert.equal(s.suggester.view().pending.length, 0);
  const start = at(2026, 11, 22, 9, 0);
  for (const outcome of ["shown", "snoozed", "accepted"]) {
    const state = (createdAt) =>
      stateOf(
        [{ about: "x", outcome, createdAt }],
        { kind: "habit", about: "x", since: start },
        start + 40 * MINUTE,
      );
    assert.equal(state(start + 10 * MINUTE), "today");
    // The day before, later than the time it is now.
    assert.equal(state(start - 23 * HOUR), null);
  }
});

test("an opened card says what is so now, and a yes asks once more", async (t) => {
  const s = setup(t);
  s.state.others = [
    other("battery", "", { since: 1, values: { percent: 20 } }),
  ];
  await s.suggester.poke("power");
  s.state.others = [
    other("battery", "", { since: 1, values: { percent: 17 } }),
  ];
  assert.equal(s.suggester.view().pending[0].values.percent, 20);
  s.suggester.seen([s.waiting().id]);
  assert.equal(s.suggester.view().pending[0].values.percent, 17);
  // The charger came: it leaves without a look.
  s.state.others = [];
  const before = s.log.facts;
  s.suggester.renew();
  assert.deepEqual(s.suggester.view().pending, []);
  assert.equal(s.log.facts, before);
  // Not true any more when it is opened: no card with what was so before.
  const s2 = setup(t);
  s2.state.others = [other("disk")];
  await s2.suggester.poke("start");
  s2.state.others = [];
  s2.suggester.seen([s2.waiting().id]);
  assert.equal(s2.waiting(), undefined);
});

test("hand-offs: resume names the stored task, usual the procedure", async (t) => {
  const s = setup(t);
  const paused = s.paused();
  await s.suggester.poke("start");
  assert.deepEqual(s.answer("accept"), {
    ok: true,
    handoff: { kind: "resume", ref: paused.id },
  });
  const made = s.procedure("Save notes", ["desktop.click", "desktop.type"]);
  await s.pass(HOUR);
  for (const days of [4, 3, 2])
    s.done(["click", "type"], s.clock.now - days * DAY, { parent: made.id });
  assert.equal((await s.suggester.poke("finished")).shown, "usual");
  assert.deepEqual(s.answer("accept"), {
    ok: true,
    handoff: { kind: "usual", ref: made.id, name: "Save notes" },
  });
});

test("deleting everything removes the history, every Never and what waits", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  s.state.others = [other("missed")];
  await s.suggester.poke("start");
  s.answer("never");
  await s.pass(HOUR);
  await s.suggester.poke("tick");
  assert.equal(s.waiting().kind, "repeat");
  assert.ok(s.store.clearAll().ok);
  assert.equal(s.waiting(), undefined);
  assert.equal(s.store.list("suggestions").length, 0);
  assert.equal(s.store.list("offersOff").length, 0);
  // forget(): the emergency stop. The hourly look goes on.
  s.state.others = [];
  threeRepeats(s);
  s.suggester.start();
  await s.suggester.poke("tick");
  assert.equal(s.waiting().kind, "repeat");
  s.suggester.forget();
  assert.equal(s.waiting(), undefined);
  assert.deepEqual(
    s.log.timers.map((timer) => timer.ms),
    [LOOK],
  );
});

test("the store refuses suggestion records with other keys or words", (t) => {
  const s = setup(t);
  // Every kind has a place, the first question too. "simpler" is gone, but a
  // record of it must not make an older store file look damaged.
  const { values } = collections.suggestions.fields.kind;
  assert.deepEqual([...values].sort(), [...KINDS, "hello", "simpler"].sort());
  assert.deepEqual(collections.offersOff.fields.kind.values, [...KINDS]);
  assert.equal(collections.offersOff.full, "refuse");
  assert.equal(
    s.store.add("offersOff", { kind: "repeat", about: "Open the bank" }).ok,
    false,
  );
  const bad = [
    { kind: "repeat", about: "0123456789abcdef", outcome: "shown", text: "x" },
    {
      kind: "repeat",
      about: "0123456789abcdef",
      outcome: "shown",
      title: "Notepad",
    },
    { kind: "repeat", about: "Open the bank", outcome: "shown" },
    { kind: "uninstall", about: "0123456789abcdef", outcome: "shown" },
    { kind: "repeat", about: "0123456789abcdef", outcome: "approved" },
    { kind: "repeat", outcome: "shown" },
  ];
  for (const record of bad)
    assert.equal(s.store.add("suggestions", record).ok, false);
  assert.ok(
    s.store.add("suggestions", {
      kind: "repeat",
      about: "0123456789abcdef",
      outcome: "never",
    }).ok,
  );
});

test("the call fact: microphone or camera in use, or unknown", async () => {
  const none = [
    "HKEY_CURRENT_USER\\...\\microphone\\NonPackaged\\C:#Program Files#App#app.exe",
    "    LastUsedTimeStop    REG_QWORD    0x1d9a3b2c4d5e6f7",
    "",
    "End of search: 1 match(es) found.",
  ].join("\r\n");
  const live = none.replace("0x1d9a3b2c4d5e6f7", "0x0");
  assert.equal(inUse(none), "no");
  assert.equal(inUse(live), "yes");
  assert.equal(inUse(""), "unknown");
  assert.equal(inUse(null), "unknown");
  assert.equal(inUse("garbage"), "unknown");
  const calls = [];
  const run = (outputs) => async (file, args) => {
    calls.push([file, args]);
    return outputs.shift();
  };
  assert.equal(
    await callFact({ run: run([none, none]), platform: "win32" }),
    "no",
  );
  // reg.exe from System32 with a constant argv, one query per device.
  assert.equal(calls.length, 2);
  for (const [file, args] of calls) {
    assert.match(file, /\\System32\\reg\.exe$/i);
    assert.equal(args[0], "query");
    assert.match(
      args[1],
      /^HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\(microphone|webcam)$/,
    );
    assert.deepEqual(args.slice(2), ["/s", "/v", "LastUsedTimeStop"]);
  }
  assert.equal(
    await callFact({ run: run([none, live]), platform: "win32" }),
    "yes",
  );
  assert.equal(
    await callFact({ run: run([none, ""]), platform: "win32" }),
    "unknown",
  );
  assert.equal(
    await callFact({
      run: async () => {
        throw Error("no");
      },
      platform: "win32",
    }),
    "unknown",
  );
  assert.equal(await callFact({ run: run([]), platform: "linux" }), "unknown");
});

test("the game fact: the program in front is in Windows' own list of games", async () => {
  const list = [
    "",
    "HKEY_CURRENT_USER\\System\\GameConfigStore\\Children\\a",
    "    MatchedExeFullPath    REG_SZ    C:\\Program Files\\Roblox\\Versions\\v 1\\RobloxPlayerBeta.exe",
    "",
    "HKEY_CURRENT_USER\\System\\GameConfigStore\\Children\\b",
    "    MatchedExeFullPath    REG_SZ    C:\\Program Files\\Roblox\\Versions\\v 1\\RobloxStudioBeta.exe",
    "",
    "End of search: 2 match(es) found.",
    "",
  ].join("\r\n");
  const calls = [];
  const ask = (program, output = list, platform = "win32") =>
    gameFact({
      program,
      platform,
      run: async (...call) => {
        calls.push(call);
        if (output instanceof Error) throw output;
        return output;
      },
    });
  assert.equal(await ask("robloxplayerbeta.exe"), "yes");
  assert.equal(await ask("RobloxPlayerBeta.exe"), "yes");
  // Part of a name is another program.
  assert.equal(await ask("beta.exe"), "no");
  assert.equal(await ask("notepad.exe"), "no");
  // Where the person makes games, not where they play them.
  assert.equal(await ask("RobloxStudioBeta.exe"), "no");
  for (const [file, args] of calls) {
    assert.match(file, /\\System32\\reg\.exe$/i);
    assert.deepEqual(args, [
      "query",
      "HKCU\\System\\GameConfigStore\\Children",
      "/s",
      "/v",
      "MatchedExeFullPath",
    ]);
  }
  for (const program of [undefined, null, ""])
    assert.equal(await ask(program), "unknown");
  for (const output of ["", null, "garbage", Error("no")])
    assert.equal(await ask("notepad.exe", output), "unknown");
  assert.equal(await ask("notepad.exe", list, "linux"), "unknown");
  assert.equal(await gameFact({ program: "notepad.exe" }), "unknown");
});

test("the module reaches no network, no model and no program of its own", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "suggest.js"),
    "utf8",
  );
  const required = [
    ...source.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g),
  ].map((m) => m[1]);
  assert.deepEqual(required.sort(), ["./schedule", "node:crypto"]);
  for (const word of [
    "fetch(",
    "http",
    "child_process",
    "claude",
    "electron",
    "net.",
  ])
    assert.ok(!source.includes(word), word);
});

test("what waits holds only counts, hours and the owner's own procedure name", async (t) => {
  const s = setup(t);
  const made = s.procedure("Save notes", ["desktop.click", "desktop.type"]);
  for (const days of [4, 3, 2])
    s.done(["click", "type"], s.clock.now - days * DAY, {
      parent: made.id,
      app: "notepad.exe",
    });
  await s.suggester.poke("finished");
  assert.deepEqual(s.waiting().values, { name: "Save notes", days: 3 });
  assert.ok(!JSON.stringify(s.suggester.view()).includes("notepad"));
});
