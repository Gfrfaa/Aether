// Phase 7D: the scheduler over the real store, with a fake clock, fake
// timers, fake power and a fake runner. Nothing real runs.
process.env.TZ = "America/New_York";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore, collections } = require("../app/store");
const { createScheduler } = require("../app/scheduler");
const { createRegistry } = require("../app/tools/registry");
const { PROPOSAL_MS, GRACE, EVENT_GAP, parse } = require("../app/schedule");

const at = (...parts) => new Date(...parts).getTime();
const tool = (name, tier, lane, extra = {}) => ({
  name,
  tier,
  lane,
  verify: "none",
  undo: { reason: "Test." },
  schema: {},
  ...extra,
});
const registry = createRegistry([
  tool("device.battery", "read", "background"),
  tool("device.memory", "read", "background"),
  tool("device.disks", "read", "background"),
  tool("device.cleanup", "2", "background"),
  tool("device.restart", "2", "background", { noAllow: true }),
  tool("desktop.click", "1", "input"),
  tool("device.volume", "1", "background"),
]);

function setup(
  t,
  { plans = {}, power, run, start = at(2026, 11, 21, 8, 0) } = {},
) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-sched-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const clock = { now: start };
  const store = createStore({ dir, now: () => clock.now });
  const timers = [];
  const log = { runs: [], notes: [], powers: 0, changes: 0 };
  const known = {
    "device.battery": {
      procedure: "device.battery",
      version: "1",
      params: {},
      tools: ["device.battery"],
    },
    "device.memory": {
      procedure: "device.memory",
      version: "1",
      params: {},
      tools: ["device.memory"],
    },
    "device.disks": {
      procedure: "device.disks",
      version: "1",
      params: {},
      tools: ["device.disks"],
    },
    "workflow:tidy": {
      procedure: "workflow:tidy",
      version: "v1",
      params: {},
      tools: ["desktop.click"],
    },
    ...plans,
  };
  const scheduler = createScheduler({
    store,
    registry,
    resolve: (procedure) =>
      known[procedure] ? structuredClone(known[procedure]) : null,
    now: () => clock.now,
    setTimer: (fn, ms) => {
      const timer = { fn, at: clock.now + ms, cleared: false };
      timers.push(timer);
      return timer;
    },
    clearTimer: (timer) => timer && (timer.cleared = true),
    power: async () => {
      log.powers++;
      return power ? power() : { onBattery: false, percent: null };
    },
    battery: () => 20,
    run: async (schedule, plan, options) => {
      log.runs.push({
        procedure: schedule.procedure,
        tools: plan.tools,
        ...options,
      });
      return run
        ? run(schedule, plan)
        : { ok: true, answer: "Battery is at 80%." };
    },
    notify: (kind, schedule) => log.notes.push([kind, schedule.procedure]),
    changed: () => log.changes++,
  });
  const live = () => timers.filter((timer) => !timer.cleared);
  // Moves the fake clock and fires each timer that came due, the way the
  // one real timer would.
  async function advance(to) {
    clock.now = to;
    for (const timer of live())
      if (timer.at <= to) {
        timer.cleared = true;
        await timer.fn();
      }
  }
  const make = async (words) => {
    const parsed = parse(words, clock.now);
    const shown = scheduler.propose(parsed);
    assert.equal(shown.ok, true, JSON.stringify(shown));
    // Anything but a read-only schedule is approved in the review window
    // (A1); here the fake window says yes.
    const made = shown.proposal.review
      ? await scheduler.confirm(shown.proposal.id, async () => true)
      : scheduler.approve(shown.proposal.id);
    assert.equal(made.ok, true, JSON.stringify(made));
    return made.id;
  };
  return {
    scheduler,
    store,
    clock,
    log,
    timers,
    live,
    advance,
    make,
    known,
    dir,
  };
}

test("nothing is stored until the person approves what was shown back", (t) => {
  const { scheduler, store, clock } = setup(t);
  const shown = scheduler.propose(
    parse("schedule battery check daily at 9:00", clock.now),
  );
  assert.equal(shown.ok, true);
  assert.equal(shown.proposal.mode, "auto");
  assert.deepEqual(store.list("schedules"), []);
  assert.equal(scheduler.proposal().id, shown.proposal.id);
  assert.equal(scheduler.decline(shown.proposal.id).ok, true);
  assert.equal(scheduler.proposal(), null);
  assert.equal(scheduler.approve(shown.proposal.id).ok, false);
  assert.deepEqual(store.list("schedules"), []);
});

test("an approval is a hash of what was shown; the record holds codes only", (t) => {
  const { store, make } = setup(t);
  const id = make("schedule battery check daily at 9:00, if missed run once");
  return id.then((id) => {
    const record = store.get("schedules", id);
    assert.match(record.approval, /^[0-9a-f]{64}$/);
    assert.equal(record.late, "once");
    assert.equal(record.enabled, true);
    const allowed = new Set([
      "id",
      "createdAt",
      ...Object.keys(collections.schedules.fields),
    ]);
    for (const key of Object.keys(record)) assert.ok(allowed.has(key), key);
    assert.equal(store.update("schedules", id, { title: "x" }).ok, false);
    assert.equal(store.update("schedules", id, { approval: "yes" }).ok, false);
  });
});

test("a proposal is forgotten after a minute", (t) => {
  const { scheduler, clock } = setup(t);
  const shown = scheduler.propose(
    parse("schedule battery check daily at 9:00", clock.now),
  );
  clock.now += PROPOSAL_MS + 1;
  assert.equal(scheduler.approve(shown.proposal.id).reason, "expired");
  assert.equal(scheduler.proposal(), null);
});

test("a procedure changed between showing and approving is not approved", (t) => {
  const { scheduler, clock, known } = setup(t);
  const shown = scheduler.propose(
    parse("schedule battery check daily at 9:00", clock.now),
  );
  known["device.battery"].version = "2";
  assert.equal(scheduler.approve(shown.proposal.id).reason, "changed");
});

test("what can't be scheduled is refused before anything is shown", (t) => {
  const { scheduler, clock } = setup(t, {
    plans: {
      "workflow:search": {
        procedure: "workflow:search",
        version: "1",
        params: {},
        tools: ["desktop.click"],
        fields: ["query"],
      },
      "workflow:clean": {
        procedure: "workflow:clean",
        version: "1",
        params: {},
        tools: ["device.cleanup", "device.restart"],
      },
    },
  });
  const propose = (words) => scheduler.propose(parse(words, clock.now));
  assert.equal(propose("schedule workflow gone daily at 9:00").reason, "gone");
  assert.equal(
    propose("schedule workflow search daily at 9:00").reason,
    "inputs",
  );
  assert.equal(
    propose("schedule battery check daily at 9:00 allowing device.cleanup")
      .reason,
    "allow",
  );
  assert.equal(
    propose("schedule workflow clean daily at 9:00 allowing device.restart")
      .reason,
    "allow",
  );
  const named = propose(
    "schedule workflow clean daily at 9:00 allowing device.cleanup",
  );
  assert.equal(named.ok, true);
  // Restart is noAllow: it waits each time, whatever was named.
  assert.deepEqual(
    [named.proposal.mode, named.proposal.reason],
    ["ask", "each"],
  );
  assert.equal(scheduler.propose({ error: "time" }).reason, "words");
  assert.equal(scheduler.propose(undefined).reason, "words");
  assert.equal(
    scheduler.propose({
      procedure: "device.battery",
      repeat: "hourly",
      at: 1,
      late: "skip",
      allow: [],
    }).reason,
    "words",
  );
});

test("an approved device check runs at its time, once, and the one timer moves to the next day", async (t) => {
  const { scheduler, store, log, live, advance, make, clock } = setup(t);
  const id = await make("schedule battery check daily at 9:00");
  scheduler.start({ signIn: false });
  assert.equal(live().length, 1);
  assert.equal(live()[0].at, at(2026, 11, 21, 9, 0));
  await advance(at(2026, 11, 21, 9, 0, 5));
  assert.equal(log.runs.length, 1);
  assert.deepEqual(log.notes, [["done", "device.battery"]]);
  const record = store.get("schedules", id);
  assert.equal(record.lastOutcome, "done");
  assert.equal(record.lastDueAt, at(2026, 11, 21, 9, 0));
  assert.equal(live().length, 1, "one timer");
  // Six hours at most, then it looks again (the clock may have changed).
  assert.equal(live()[0].at, at(2026, 11, 21, 15, 0, 5));
  // A second tick at the same time runs nothing.
  await scheduler.tick();
  assert.equal(log.runs.length, 1);
  const [row] = scheduler.rows();
  assert.equal(row.next, at(2026, 11, 22, 9, 0));
  assert.equal(row.answer, "Battery is at 80%.");
  assert.equal("answer" in store.get("schedules", id), false);
  clock.now = at(2026, 11, 21, 12);
  scheduler.stop();
  assert.equal(live().length, 0);
});

test("the timer is never longer than six hours, and none is set with nothing to run", async (t) => {
  const { scheduler, live, make } = setup(t);
  scheduler.start({ signIn: false });
  assert.equal(live().length, 0);
  await make("schedule battery check weekly on friday at 9:00");
  scheduler.tick();
  assert.equal(live().length, 1);
  assert.ok(live()[0].at - at(2026, 11, 21, 8, 0) <= 6 * 3600e3);
});

test("a schedule that needs the mouse or keyboard waits for Run now (Q9)", async (t) => {
  const { scheduler, store, log, advance, make } = setup(t);
  const id = await make("schedule workflow tidy daily at 9:00");
  scheduler.start({ signIn: false });
  await advance(at(2026, 11, 21, 9, 1));
  assert.equal(log.runs.length, 0);
  assert.deepEqual(log.notes, [["waiting", "workflow:tidy"]]);
  assert.equal(store.get("schedules", id).lastOutcome, "waiting");
  const [row] = scheduler.rows();
  assert.equal(row.waiting, true);
  assert.equal(row.reason, "input");
  const now = scheduler.runNow(id);
  assert.equal(now.ok, true);
  assert.equal(now.handoff.procedure, "workflow:tidy");
  assert.equal(log.runs.length, 0, "the person's own request runs it");
  assert.equal(store.get("schedules", id).lastOutcome, "ran");
  assert.equal(scheduler.rows()[0].waiting, false);
});

test("Run now on a read-only check runs it here", async (t) => {
  const { scheduler, store, log, make } = setup(t);
  const id = await make("schedule battery check daily at 9:00");
  const now = scheduler.runNow(id);
  assert.equal(now.ok, true);
  assert.equal(now.handoff, undefined);
  await now.done;
  assert.equal(log.runs.length, 1);
  assert.equal(store.get("schedules", id).lastOutcome, "done");
  assert.equal(scheduler.runNow("nope").ok, false);
});

test("an edited procedure makes its schedule wait instead of running", async (t) => {
  const { scheduler, log, advance, make, known } = setup(t);
  await make("schedule battery check daily at 9:00");
  known["device.battery"].version = "2";
  scheduler.start({ signIn: false });
  await advance(at(2026, 11, 21, 9, 1));
  assert.equal(log.runs.length, 0);
  assert.deepEqual(log.notes, [["waiting", "device.battery"]]);
  assert.equal(scheduler.rows()[0].reason, "changed");
});

test("a deleted workflow makes its schedule wait, and says so", async (t) => {
  const { scheduler, log, advance, make, known } = setup(t);
  await make("schedule workflow tidy daily at 9:00");
  delete known["workflow:tidy"];
  scheduler.start({ signIn: false });
  await advance(at(2026, 11, 21, 9, 1));
  assert.equal(scheduler.rows()[0].reason, "gone");
  assert.equal(log.runs.length, 0);
});

test("after the laptop was off for days: skip, or run once, never more", async (t) => {
  const { scheduler, store, log, clock, make } = setup(t);
  const skip = await make("schedule battery check daily at 9:00");
  const once = await make(
    "schedule memory check daily at 9:00, if missed run once",
  );
  clock.now = at(2026, 11, 24, 12, 0); // three days and three hours later
  scheduler.start({ signIn: false });
  await scheduler.tick();
  await scheduler.tick();
  assert.equal(store.get("schedules", skip).lastOutcome, "missed");
  assert.equal(store.get("schedules", once).lastOutcome, "done");
  assert.deepEqual(
    log.runs.map((r) => [r.procedure, r.late]),
    [["device.memory", true]],
  );
  assert.ok(log.notes.some(([kind]) => kind === "missed"));
  assert.equal(store.get("schedules", once).lastDueAt, at(2026, 11, 24, 9, 0));
});

test("a missed run that needs the person is shown, never run late", async (t) => {
  const { scheduler, store, log, clock, make } = setup(t);
  const id = await make(
    "schedule workflow tidy daily at 9:00, if missed run once",
  );
  clock.now = at(2026, 11, 21, 9, 0) + GRACE + 1;
  scheduler.start({ signIn: false });
  await scheduler.tick();
  assert.equal(log.runs.length, 0);
  assert.equal(store.get("schedules", id).lastOutcome, "missed");
  assert.equal(scheduler.rows()[0].waiting, true);
});

test("never on battery below the level; power is read only when something would run", async (t) => {
  let level = 15;
  const { scheduler, store, log, advance, make } = setup(t, {
    power: () => ({ onBattery: true, percent: level }),
  });
  const id = await make("schedule battery check daily at 9:00");
  await make("schedule workflow tidy daily at 9:00");
  scheduler.start({ signIn: false });
  await advance(at(2026, 11, 21, 9, 1));
  assert.equal(log.runs.length, 0);
  assert.equal(log.powers, 1);
  assert.equal(store.get("schedules", id).lastOutcome, "skipped");
  assert.equal(scheduler.rows().find((r) => r.id === id).reason, "battery");
  level = 60;
  await advance(at(2026, 11, 22, 9, 1));
  assert.equal(log.runs.length, 1);
});

test("a failed run is recorded and said; nothing is retried", async (t) => {
  const { scheduler, store, log, advance, make } = setup(t, {
    run: async () => {
      throw Error("helper gone");
    },
  });
  const id = await make("schedule battery check daily at 9:00");
  scheduler.start({ signIn: false });
  await advance(at(2026, 11, 21, 9, 1));
  await scheduler.tick();
  assert.equal(log.runs.length, 1);
  assert.equal(store.get("schedules", id).lastOutcome, "failed");
  assert.deepEqual(log.notes, [["failed", "device.battery"]]);
});

test("wake, charger and sign-in schedules run on their event, at most every half hour", async (t) => {
  const { scheduler, log, clock, make } = setup(t);
  await make("schedule battery check when the laptop wakes");
  await make("schedule disk check when plugged in");
  await make("schedule memory check when I sign in");
  scheduler.start({ signIn: false });
  assert.equal(log.runs.length, 0, "SkyFall didn't start at sign-in");
  await scheduler.event("wake");
  await scheduler.event("wake");
  assert.deepEqual(
    log.runs.map((r) => r.procedure),
    ["device.battery"],
  );
  clock.now += EVENT_GAP + 1;
  await scheduler.event("wake");
  await scheduler.event("charger");
  await scheduler.event("unknown");
  assert.deepEqual(
    log.runs.map((r) => r.procedure),
    ["device.battery", "device.battery", "device.disks"],
  );
  await scheduler.start({ signIn: true });
  assert.equal(log.runs.at(-1).procedure, "device.memory");
});

test("a paused schedule doesn't run, and runs missed while paused don't count", async (t) => {
  const { scheduler, store, log, clock, advance, make } = setup(t);
  const id = await make(
    "schedule battery check daily at 9:00, if missed run once",
  );
  scheduler.start({ signIn: false });
  assert.equal(scheduler.pause(id).ok, true);
  await advance(at(2026, 11, 23, 9, 1));
  await scheduler.tick();
  assert.equal(log.runs.length, 0);
  clock.now = at(2026, 11, 23, 12);
  assert.equal(scheduler.resume(id).ok, true);
  await scheduler.tick();
  assert.equal(log.runs.length, 0);
  assert.equal(scheduler.rows()[0].next, at(2026, 11, 24, 9, 0));
  assert.equal(scheduler.remove(id).ok, true);
  assert.deepEqual(store.list("schedules"), []);
  assert.equal(scheduler.pause(id).ok, false);
});

test("a once schedule runs and then stays, switched off, with its result", async (t) => {
  const { scheduler, store, log, advance, make } = setup(t);
  const id = await make("schedule battery check at 9:30");
  scheduler.start({ signIn: false });
  await advance(at(2026, 11, 21, 9, 30));
  assert.equal(log.runs.length, 1);
  const record = store.get("schedules", id);
  assert.equal(record.enabled, false);
  assert.equal(record.lastOutcome, "done");
  assert.equal(scheduler.rows()[0].next, null);
});

test("a full store refuses a new schedule instead of dropping one", async (t) => {
  const { scheduler, store, clock } = setup(t);
  for (let i = 0; i < collections.schedules.cap; i++)
    store.add("schedules", {
      procedure: "device.battery",
      repeat: "daily",
      at: clock.now + 1000,
      enabled: false,
    });
  const shown = scheduler.propose(
    parse("schedule battery check daily at 9:00", clock.now),
  );
  assert.equal(scheduler.approve(shown.proposal.id).reason, "full");
});

test("two ticks at once don't run a schedule twice", async (t) => {
  let release;
  const { scheduler, log, clock, make } = setup(t, {
    run: () =>
      new Promise((resolve) => (release = () => resolve({ ok: true }))),
  });
  await make("schedule battery check daily at 9:00");
  clock.now = at(2026, 11, 21, 9, 1);
  const first = scheduler.tick();
  const second = scheduler.tick();
  await new Promise(setImmediate);
  release?.();
  await Promise.all([first, second]);
  assert.equal(log.runs.length, 1);
});

// Q28 (b), slice A1: a schedule that isn't read-only is approved in the
// review window, with the same approval hash, never by the Schedule button.
const tier2Plans = {
  "workflow:clean": {
    procedure: "workflow:clean",
    version: "v1",
    params: {},
    tools: ["device.cleanup"],
  },
};

test("a Tier 2 schedule never becomes active from the Schedule button; only the review window's yes stores it", async (t) => {
  const { scheduler, store, clock } = setup(t, { plans: tier2Plans });
  const shown = scheduler.propose(
    parse(
      "schedule workflow clean daily at 9:00 allowing device.cleanup",
      clock.now,
    ),
  );
  assert.equal(shown.ok, true);
  assert.equal(shown.proposal.review, true);
  assert.equal(shown.proposal.mode, "auto");
  // The task sheet is never offered it, so it has no Schedule button.
  assert.equal(scheduler.proposal(), null);
  assert.equal(scheduler.approve(shown.proposal.id).reason, "review");
  assert.deepEqual(store.list("schedules"), []);
  const seen = [];
  const made = await scheduler.confirm(shown.proposal.id, async (p) => {
    seen.push(p);
    return true;
  });
  assert.equal(made.ok, true, JSON.stringify(made));
  assert.equal(seen.length, 1);
  assert.equal(seen[0].id, shown.proposal.id);
  const record = store.get("schedules", made.id);
  assert.equal(record.approval, shown.proposal.approval);
  assert.deepEqual(record.allow, ["device.cleanup"]);
  // Done once: the same proposal can't be confirmed or approved again.
  assert.equal(
    (await scheduler.confirm(shown.proposal.id, async () => true)).ok,
    false,
  );
  assert.equal(scheduler.approve(shown.proposal.id).ok, false);
  assert.equal(store.list("schedules").length, 1);
});

test("a time-out, a no, or anything but exactly yes from the review window stores nothing", async (t) => {
  const { scheduler, store, clock } = setup(t, { plans: tier2Plans });
  for (const answer of [
    async () => false,
    async () => "yes",
    async () => 1,
    async () => ({ ok: true }),
    async () => {
      throw Error("window closed");
    },
  ]) {
    const shown = scheduler.propose(
      parse(
        "schedule workflow clean daily at 9:00 allowing device.cleanup",
        clock.now,
      ),
    );
    const made = await scheduler.confirm(shown.proposal.id, answer);
    assert.equal(made.ok, false);
    assert.equal(made.reason, "no");
    // Forgotten: a later Schedule button or confirm can't store it.
    assert.equal(scheduler.approve(shown.proposal.id).ok, false);
  }
  assert.deepEqual(store.list("schedules"), []);
});

test("a review that outlasts the proposal, or a second one at once, stores nothing", async (t) => {
  const { scheduler, store, clock } = setup(t, { plans: tier2Plans });
  const shown = scheduler.propose(
    parse(
      "schedule workflow clean daily at 9:00 allowing device.cleanup",
      clock.now,
    ),
  );
  let release;
  const first = scheduler.confirm(
    shown.proposal.id,
    () => new Promise((resolve) => (release = resolve)),
  );
  const second = await scheduler.confirm(shown.proposal.id, async () => true);
  assert.equal(second.ok, false);
  clock.now += PROPOSAL_MS + 1;
  release(true);
  assert.equal((await first).reason, "expired");
  assert.deepEqual(store.list("schedules"), []);
});

test("editing the procedure while the window is open, or after, makes it wait again", async (t) => {
  const { scheduler, store, clock, known, log, advance } = setup(t, {
    plans: tier2Plans,
  });
  const propose = () =>
    scheduler.propose(
      parse(
        "schedule workflow clean daily at 9:00 allowing device.cleanup",
        clock.now,
      ),
    );
  const during = await scheduler.confirm(propose().proposal.id, async () => {
    known["workflow:clean"].version = "v2";
    return true;
  });
  assert.equal(during.reason, "changed");
  assert.deepEqual(store.list("schedules"), []);
  scheduler.start();
  const made = await scheduler.confirm(propose().proposal.id, async () => true);
  assert.equal(made.ok, true);
  known["workflow:clean"].version = "v3";
  await advance(at(2026, 11, 21, 9, 0));
  assert.deepEqual(log.runs, []);
  assert.equal(store.get("schedules", made.id).lastOutcome, "waiting");
  assert.equal(scheduler.rows()[0].reason, "changed");
});

test("a noAllow tool is never in an unattended set, even in a record written by hand", async (t) => {
  const { scheduler, store, clock, log, advance } = setup(t, {
    plans: {
      "workflow:restart": {
        procedure: "workflow:restart",
        version: "v1",
        params: {},
        tools: ["device.restart"],
      },
    },
  });
  const named = scheduler.propose(
    parse(
      "schedule workflow restart daily at 9:00 allowing device.restart",
      clock.now,
    ),
  );
  assert.equal(named.reason, "allow");
  const plain = scheduler.propose(
    parse("schedule workflow restart daily at 9:00", clock.now),
  );
  assert.equal(plain.proposal.review, true);
  assert.equal(plain.proposal.mode, "ask");
  const { approvalOf } = require("../app/schedule");
  const plan = {
    procedure: "workflow:restart",
    version: "v1",
    params: {},
    tools: ["device.restart"],
  };
  const forged = store.add("schedules", {
    procedure: "workflow:restart",
    repeat: "daily",
    at: at(2026, 11, 21, 9, 0),
    enabled: true,
    late: "skip",
    allow: ["device.restart"],
    approval: approvalOf(plan, ["device.restart"], registry),
  });
  assert.equal(forged.ok, true);
  scheduler.start();
  await advance(at(2026, 11, 21, 9, 0));
  assert.deepEqual(log.runs, []);
  assert.equal(store.get("schedules", forged.id).lastOutcome, "waiting");
  assert.equal(
    scheduler.runNow(forged.id).handoff?.procedure,
    "workflow:restart",
  );
  assert.deepEqual(log.runs, []);
});

test("read-only schedules keep the Schedule button, and the review window isn't used for them", async (t) => {
  const { scheduler, store, clock } = setup(t);
  const shown = scheduler.propose(
    parse("schedule battery check daily at 9:00", clock.now),
  );
  assert.equal(shown.proposal.review, false);
  assert.equal(scheduler.proposal().id, shown.proposal.id);
  let asked = 0;
  const confirmed = await scheduler.confirm(shown.proposal.id, async () => {
    asked++;
    return true;
  });
  assert.equal(confirmed.ok, false);
  assert.equal(asked, 0);
  assert.equal(scheduler.approve(shown.proposal.id).ok, true);
  assert.equal(store.list("schedules").length, 1);
  // A Tier 1 or input schedule is not read-only: it goes to the window.
  for (const words of ["schedule workflow tidy daily at 9:00"]) {
    const next = scheduler.propose(parse(words, clock.now));
    assert.equal(next.proposal.review, true, words);
    assert.equal(scheduler.approve(next.proposal.id).reason, "review");
  }
});
