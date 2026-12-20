// Phase 9: proactive suggestions over the real store, with a fake clock,
// fake timers and fake facts. Nothing real runs, no program is started and
// no request leaves the process.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const suggest = require("../app/suggest");
const {
  createSuggester,
  candidates,
  hold,
  kindsOn,
  dailyLimit,
  stateOf,
  callFact,
  inUse,
  KINDS,
  GAP,
  SNOOZE,
} = suggest;

const at = (...parts) => new Date(...parts).getTime();
const HOUR = 3600e3;
const DAY = 24 * HOUR;
// Nothing in the way: every fact says it is a good moment.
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
  call: "no",
});

function setup(
  t,
  {
    kinds = [...KINDS],
    canRun = true,
    daily,
    facts = calm,
    start = at(2026, 11, 21, 10, 0),
  } = {},
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-suggest-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: start };
  const store = createStore({ dir, now: () => clock.now });
  const log = { facts: 0, notes: 0, changes: 0, timers: [] };
  const state = { kinds, daily, canRun };
  const suggester = createSuggester({
    store,
    now: () => clock.now,
    kinds: () => state.kinds,
    daily: () => state.daily,
    canRun: () => state.canRun,
    hours: () => 24,
    facts: async () => {
      log.facts++;
      return facts();
    },
    notify: () => log.notes++,
    changed: () => log.changes++,
    setTimer: (fn, ms) => {
      const timer = { fn, ms, unref() {} };
      log.timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => {
      log.timers = log.timers.filter((each) => each !== timer);
    },
  });
  // A finished task in the history: the same codes app/checkpoint.js keeps.
  const done = (tools, startedAt, extra = {}) =>
    store.add("tasks", {
      status: "done",
      startedAt,
      endedAt: startedAt + 60e3,
      tools,
      steps: tools.length,
      ...extra,
    });
  const procedure = (name, tools, extra = {}) =>
    store.add("procedures", {
      name,
      source: "learned",
      approved: true,
      tools: [...new Set(tools)],
      steps: tools.length,
      plan: tools.map((tool) => ({ tool, role: "button" })),
      ...extra,
    });
  return { store, clock, log, state, suggester, done, procedure };
}

// Three runs of the same steps on three days, the way "repeat" sees them.
function threeRepeats({ done, clock }) {
  for (const days of [3, 2, 1])
    done(["open", "click", "type"], clock.now - days * DAY);
}

test("everything is off by default and per kind", () => {
  assert.deepEqual(kindsOn(undefined), []);
  assert.deepEqual(kindsOn(null), []);
  assert.deepEqual(kindsOn("repeat"), []);
  assert.deepEqual(kindsOn(["repeat", "nope", "repeat"]), ["repeat"]);
  assert.deepEqual(kindsOn(["resume", "repeat"]), ["repeat", "resume"]);
  // The two kinds that run a learned procedure need its runner (Phase 8D).
  assert.deepEqual(kindsOn(["usual", "simpler", "repeat"]), ["repeat"]);
  assert.deepEqual(kindsOn(["usual", "simpler"], { canRun: true }), [
    "usual",
    "simpler",
  ]);
  assert.equal(dailyLimit(undefined), 3);
  assert.equal(dailyLimit(0), 3);
  assert.equal(dailyLimit(11), 3);
  assert.equal(dailyLimit(1.5), 3);
  assert.equal(dailyLimit(5), 5);
});

test("with every kind off no rule runs and no fact is read", async (t) => {
  const s = setup(t, { kinds: [] });
  threeRepeats(s);
  s.store.list = (() => {
    const list = s.store.list.bind(s.store);
    return (name) => {
      s.log.reads = (s.log.reads ?? 0) + 1;
      return list(name);
    };
  })();
  for (let i = 0; i < 30; i++) {
    await s.suggester.poke("tick");
    s.clock.now += 2 * HOUR;
  }
  assert.equal(s.log.facts, 0);
  assert.equal(s.log.notes, 0);
  assert.equal(s.log.reads ?? 0, 0);
  assert.equal(s.store.list("suggestions").length, 0);
  assert.equal(s.suggester.view().pending.length, 0);
});

test("a kind that is off never suggests even when its rule would", async (t) => {
  const s = setup(t, { kinds: ["resume"] });
  threeRepeats(s);
  await s.suggester.poke("start");
  assert.equal(s.suggester.view().pending.length, 0);
  assert.equal(s.log.facts, 0);
});

test("the same steps three times suggests showing SkyFall once", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  const out = await s.suggester.poke("start");
  assert.equal(out.shown, "repeat");
  const [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "repeat");
  assert.deepEqual(pending.values, { count: 3, steps: 3 });
  assert.equal(s.log.notes, 1);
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
  const base = { now, kinds: ["repeat"], hours: 24, schedules: [] };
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
  const s = setup(t, { kinds: ["resume"] });
  const paused = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    tools: ["open"],
    steps: 1,
  });
  await s.suggester.poke("start");
  const [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "resume");
  assert.deepEqual(pending.values, { hours: 2 });
  // A pause too recent, or older than checkpoints last, says nothing.
  const fresh = candidates({
    now: s.clock.now,
    kinds: ["resume"],
    hours: 24,
    tasks: [
      { id: "a", status: "paused", pausedAt: s.clock.now - 10 * 60e3 },
      { id: "b", status: "paused", pausedAt: s.clock.now - 25 * HOUR },
    ],
    procedures: [],
    schedules: [],
  });
  assert.deepEqual(fresh, []);
  assert.ok(paused.ok);
});

test("usual: a learned procedure run around this time on three days", async (t) => {
  // Only the procedure's own runs count: 8D names it as the task's parent.
  const s = setup(t, { kinds: ["usual"] });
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
  const s2 = setup(t, { kinds: ["usual"] });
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
  const s3 = setup(t, { kinds: ["usual"] });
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
  const s4 = setup(t, { kinds: ["usual"] });
  s4.procedure("Weekly report", ["desktop.open", "desktop.click"]);
  for (const days of [7, 5, 2])
    s4.done(["open", "click"], s4.clock.now - days * DAY + 20 * 60e3);
  await s4.suggester.poke("start");
  assert.equal(s4.suggester.view().pending.length, 0);
});

test("simpler: the last task did what a learned procedure does", async (t) => {
  const s = setup(t, { kinds: ["simpler"] });
  s.procedure("Save notes", ["desktop.click", "desktop.type"]);
  s.done(["click", "type"], s.clock.now - 3 * 60e3);
  await s.suggester.poke("finished");
  const [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "simpler");
  assert.equal(pending.values.name, "Save notes");
  // A run of the procedure itself (8D marks it as its parent) says nothing.
  const s2 = setup(t, { kinds: ["simpler"] });
  const made = s2.procedure("Save notes", ["desktop.click", "desktop.type"]);
  s2.done(["click", "type"], s2.clock.now - 3 * 60e3, { parent: made.id });
  await s2.suggester.poke("finished");
  assert.equal(s2.suggester.view().pending.length, 0);
});

test("usual and simpler stay off without a procedure runner", async (t) => {
  const s = setup(t, { kinds: ["usual", "simpler"], canRun: false });
  s.procedure("Save notes", ["desktop.click", "desktop.type"]);
  s.done(["click", "type"], s.clock.now - 3 * 60e3);
  await s.suggester.poke("finished");
  assert.equal(s.suggester.view().pending.length, 0);
  assert.equal(s.log.facts, 0);
  const kinds = s.suggester.view().kinds;
  assert.deepEqual(
    kinds.map((k) => [k.kind, k.on, k.available]),
    [
      ["repeat", false, true],
      ["resume", false, true],
      ["usual", false, false],
      ["simpler", false, false],
    ],
  );
});

test("at most three a day, an hour apart, and a new day starts again", async (t) => {
  const s = setup(t, { kinds: ["resume"] });
  // Six paused tasks: six different suggestions are possible.
  for (let i = 0; i < 6; i++)
    s.store.add("tasks", {
      status: "paused",
      startedAt: s.clock.now - 3 * HOUR - i,
      pausedAt: s.clock.now - 2 * HOUR - i,
      steps: 0,
    });
  let shown = 0;
  for (let i = 0; i < 12; i++) {
    const out = await s.suggester.poke("tick");
    if (out.shown) {
      shown++;
      // Answered "not now", so pending doesn't block the next one.
      const [pending] = s.suggester.view().pending;
      s.suggester.seen([pending.id]);
      s.suggester.answer(pending.id, "later", { origin: "owner" });
    }
    s.clock.now += 20 * 60e3;
  }
  // 10:00 to 13:40: three a day, never two within an hour.
  assert.equal(shown, 3);
  const times = s.store
    .list("suggestions")
    .filter((r) => r.outcome === "shown")
    .map((r) => r.createdAt);
  for (let i = 1; i < times.length; i++)
    assert.ok(times[i] - times[i - 1] >= GAP);
  // Tomorrow at 10:00 there is room again.
  s.clock.now = at(2026, 11, 22, 10, 0);
  s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  assert.equal((await s.suggester.poke("tick")).shown, "resume");
  // The daily limit can be lowered.
  const one = setup(t, { kinds: ["resume"], daily: 1 });
  for (let i = 0; i < 3; i++)
    one.store.add("tasks", {
      status: "paused",
      startedAt: one.clock.now - 3 * HOUR - i,
      pausedAt: one.clock.now - 2 * HOUR - i,
      steps: 0,
    });
  await one.suggester.poke("start");
  one.clock.now += 2 * HOUR;
  const [p] = one.suggester.view().pending;
  one.suggester.seen([p.id]);
  one.suggester.answer(p.id, "later", { origin: "owner" });
  assert.equal((await one.suggester.poke("tick")).reason, "budget");
});

test("rules run on events and at most hourly otherwise", async (t) => {
  const s = setup(t, { kinds: ["repeat"] });
  await s.suggester.poke("tick");
  s.clock.now += 30 * 60e3;
  assert.equal((await s.suggester.poke("tick")).reason, "soon");
  // An event can run them sooner, but not twice within five minutes.
  assert.notEqual((await s.suggester.poke("finished")).reason, "soon");
  s.clock.now += 60e3;
  assert.equal((await s.suggester.poke("finished")).reason, "soon");
  // start() keeps one hourly timer; stop() clears it.
  s.suggester.start();
  assert.equal(s.log.timers.length, 1);
  assert.equal(s.log.timers[0].ms, HOUR);
  s.suggester.stop();
  assert.equal(s.log.timers.length, 0);
});

test("held: quiet hours, battery, full screen, modes, calls, typing, excluded apps, busy", async () => {
  assert.equal(hold(calm()), null);
  const cases = [
    [{ quiet: true }, "quiet"],
    [{ power: { onBattery: true, percent: 10 } }, "battery"],
    // Unknown battery level on battery counts as low (as schedules do).
    [{ power: { onBattery: true, percent: null } }, "battery"],
    [{ power: null }, "battery"],
    [{ fullScreen: true }, "full-screen"],
    [{ mode: "gaming" }, "mode"],
    [{ mode: "presentation" }, "mode"],
    [{ lowResource: true }, "mode"],
    [{ call: "yes" }, "call"],
    // A call or a shared screen that can't be ruled out holds it (Q15).
    [{ call: "unknown" }, "call"],
    [{ call: undefined }, "call"],
    [{ typing: true }, "typing"],
    [{ front: "yes" }, "excluded"],
    [{ front: "unknown" }, "excluded"],
    [{ busy: true }, "busy"],
  ];
  for (const [change, reason] of cases)
    assert.equal(hold({ ...calm(), ...change }), reason, reason);
  assert.equal(
    hold({ ...calm(), power: { onBattery: true, percent: 50 } }),
    null,
  );
  assert.equal(hold(null), "unknown");
  assert.equal(hold({ ...calm(), quiet: "yes" }), "quiet");
});

test("a hold records nothing and the suggestion can come later", async (t) => {
  let facts = { ...calm(), call: "unknown" };
  const s = setup(t, { kinds: ["repeat"], facts: () => facts });
  threeRepeats(s);
  assert.equal((await s.suggester.poke("start")).reason, "call");
  assert.equal(s.store.list("suggestions").length, 0);
  assert.equal(s.log.notes, 0);
  facts = calm();
  s.clock.now += HOUR;
  assert.equal((await s.suggester.poke("tick")).shown, "repeat");
});

test("a throwing fact reader holds instead of showing", async (t) => {
  const s = setup(t, {
    kinds: ["repeat"],
    facts: () => {
      throw Error("no");
    },
  });
  threeRepeats(s);
  assert.equal((await s.suggester.poke("start")).reason, "unknown");
  assert.equal(s.store.list("suggestions").length, 0);
});

test("ignored twice stops that suggestion", async (t) => {
  const s = setup(t, { kinds: ["repeat"] });
  threeRepeats(s);
  assert.equal((await s.suggester.poke("start")).shown, "repeat");
  // Not answered; SkyFall restarts, so the pending one is gone from memory.
  s.suggester.forget();
  s.clock.now += 2 * HOUR;
  assert.equal((await s.suggester.poke("tick")).shown, "repeat");
  s.suggester.forget();
  s.clock.now += 2 * HOUR;
  const third = await s.suggester.poke("tick");
  assert.equal(third.shown, undefined);
  const records = s.store.list("suggestions");
  assert.equal(stateOf(records, records[0].about, s.clock.now), "ignored");
});

test("not now snoozes a day; never is stored and holds for good", async (t) => {
  const s = setup(t, { kinds: ["repeat"] });
  threeRepeats(s);
  await s.suggester.poke("start");
  let [pending] = s.suggester.view().pending;
  s.suggester.seen([pending.id]);
  assert.deepEqual(
    s.suggester.answer(pending.id, "later", { origin: "owner" }),
    { ok: true },
  );
  s.clock.now += 2 * HOUR;
  assert.equal((await s.suggester.poke("tick")).shown, undefined);
  s.clock.now += SNOOZE;
  assert.equal((await s.suggester.poke("tick")).shown, "repeat");
  [pending] = s.suggester.view().pending;
  s.suggester.seen([pending.id]);
  assert.deepEqual(
    s.suggester.answer(pending.id, "never", { origin: "owner" }),
    { ok: true },
  );
  const outcomes = s.store.list("suggestions").map((r) => r.outcome);
  assert.deepEqual(outcomes, ["shown", "snoozed", "shown", "never"]);
  for (let i = 0; i < 10; i++) {
    s.clock.now += 3 * DAY;
    assert.equal((await s.suggester.poke("tick")).shown, undefined);
  }
});

test("accepting needs the person's own click on a suggestion they saw", async (t) => {
  const s = setup(t, { kinds: ["repeat"] });
  threeRepeats(s);
  await s.suggester.poke("start");
  const [pending] = s.suggester.view().pending;
  // Not yet seen in the list: refused, even from the owner.
  assert.deepEqual(
    s.suggester.answer(pending.id, "accept", { origin: "owner" }),
    { ok: false, reason: "unseen" },
  );
  s.suggester.seen([pending.id]);
  // No origin, or any origin but the owner's click: refused.
  for (const origin of [undefined, "timer", "model", "toast", "voice"])
    assert.deepEqual(s.suggester.answer(pending.id, "accept", { origin }), {
      ok: false,
      reason: "not-owner",
    });
  assert.deepEqual(
    s.suggester.answer(pending.id, "approve", { origin: "owner" }),
    {
      ok: false,
      reason: "choice",
    },
  );
  assert.deepEqual(s.suggester.answer("nope", "accept", { origin: "owner" }), {
    ok: false,
    reason: "not-found",
  });
  const done = s.suggester.answer(pending.id, "accept", { origin: "owner" });
  // A hand-off only names what to start. It carries no step, no tool call
  // and no approval: main.js starts it as the person's own request.
  assert.deepEqual(done, { ok: true, handoff: { kind: "repeat" } });
  assert.deepEqual(
    s.store.list("suggestions").map((r) => r.outcome),
    ["shown", "accepted"],
  );
  // Answered once only.
  assert.equal(
    s.suggester.answer(pending.id, "accept", { origin: "owner" }).ok,
    false,
  );
});

test("no timer, tick or event ever accepts", async (t) => {
  const s = setup(t);
  threeRepeats(s);
  s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  s.suggester.start();
  for (let i = 0; i < 48; i++) {
    s.log.timers.at(-1).fn();
    await s.suggester.poke(i % 2 ? "tick" : "finished");
    s.clock.now += HOUR;
  }
  s.suggester.stop();
  const outcomes = new Set(s.store.list("suggestions").map((r) => r.outcome));
  assert.ok(!outcomes.has("accepted"));
  // The object has no way to add a suggestion from outside, or to accept
  // without a choice.
  assert.deepEqual(Object.keys(s.suggester).sort(), [
    "answer",
    "enabled",
    "forget",
    "poke",
    "seen",
    "start",
    "stop",
    "view",
  ]);
});

test("hand-offs: resume names the stored task, usual and simpler the procedure", async (t) => {
  const s = setup(t, { kinds: ["resume", "simpler"] });
  const paused = s.store.add("tasks", {
    status: "paused",
    startedAt: s.clock.now - 3 * HOUR,
    pausedAt: s.clock.now - 2 * HOUR,
    steps: 0,
  });
  await s.suggester.poke("start");
  let [pending] = s.suggester.view().pending;
  s.suggester.seen([pending.id]);
  assert.deepEqual(
    s.suggester.answer(pending.id, "accept", { origin: "owner" }),
    { ok: true, handoff: { kind: "resume", ref: paused.id } },
  );
  const made = s.procedure("Save notes", ["desktop.click", "desktop.type"]);
  s.clock.now += HOUR;
  s.done(["click", "type"], s.clock.now - 60e3);
  await s.suggester.poke("finished");
  [pending] = s.suggester.view().pending;
  assert.equal(pending.kind, "simpler");
  s.suggester.seen([pending.id]);
  assert.deepEqual(
    s.suggester.answer(pending.id, "accept", { origin: "owner" }),
    {
      ok: true,
      handoff: { kind: "simpler", ref: made.id, name: "Save notes" },
    },
  );
});

test("the history lists each suggestion with the choice made", async (t) => {
  const s = setup(t, { kinds: ["repeat"] });
  threeRepeats(s);
  await s.suggester.poke("start");
  const [pending] = s.suggester.view().pending;
  s.suggester.seen([pending.id]);
  s.suggester.answer(pending.id, "never", { origin: "owner" });
  const { history } = s.suggester.view();
  assert.deepEqual(
    history.map((h) => [h.kind, h.outcome]),
    [["repeat", "never"]],
  );
  assert.equal(typeof history[0].at, "number");
});

test("one local data wipe covers suggestions, pending ones included", async (t) => {
  const s = setup(t, { kinds: ["repeat"] });
  threeRepeats(s);
  await s.suggester.poke("start");
  assert.equal(s.suggester.view().pending.length, 1);
  assert.ok(s.store.clearAll().ok);
  const view = s.suggester.view();
  assert.equal(view.pending.length, 0);
  assert.equal(view.history.length, 0);
  assert.equal(s.store.list("suggestions").length, 0);
});

test("the store refuses suggestion records with other keys or words", (t) => {
  const s = setup(t);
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

test("sentences are SkyFall's own templates with codes, counts and the owner's procedure names", async (t) => {
  const s = setup(t, { kinds: ["simpler"] });
  s.procedure("Save notes", ["desktop.click", "desktop.type"]);
  s.done(["click", "type"], s.clock.now - 60e3, { app: "notepad.exe" });
  await s.suggester.poke("finished");
  const [pending] = s.suggester.view().pending;
  for (const [key, value] of Object.entries(pending.values))
    assert.ok(
      typeof value === "number" || (key === "name" && value === "Save notes"),
      key,
    );
  assert.ok(!JSON.stringify(s.suggester.view()).includes("notepad"));
});
