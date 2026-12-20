// Fixes from the P4b and 7A review (docs/overnight/REVIEW-p4b-7a.md), on the
// pure modules: app/task.js and app/checkpoint.js, with a real store in a
// temporary folder or a fake one that fails. Nothing is clicked or typed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Task, Tasks } = require("../app/task");
const { createStore } = require("../app/store");
const checkpoint = require("../app/checkpoint");

const { capture, restore, createCheckpoints } = checkpoint;

function folder(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-fixes-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
function clock(start = 1_000_000) {
  let time = start;
  const now = () => time;
  now.add = (ms) => (time += ms);
  return now;
}
// A model's step for `task`, proposed and started.
function startStep(task, step, extra = {}) {
  const id = task.propose(step, { consequence: null, expected: "x", ...extra });
  if (task.status !== "EXECUTING") task.to("EXECUTING");
  task.start(id);
  return id;
}

// Finding 5: a program whose name doesn't fit the pattern still holds input.
test("input stays with the program it was paused in, whatever its name (finding 5)", () => {
  for (const name of [
    "Notepad++.exe",
    "Adobe Premiere Pro.exe",
    "Code - Insiders.exe",
    "Bloc‑notes.exe",
  ]) {
    const now = clock();
    const tasks = new Tasks({ now });
    const task = tasks.create({ objective: "Write a note" });
    task.to("PLANNING");
    const id = startStep(task, { action: "type", text: "hello" });
    task.to("VERIFYING");
    task.finish(id, "verified");
    task.to("PAUSED", "Paused · You took control");
    const record = capture(task, { cause: "takeover", app: name, now });
    assert.equal(typeof record.app, "string", name);
    assert.ok(!record.app.includes(" "), "no raw name: " + record.app);
    const { checkpoint: found } = restore(record, { now });
    const resumed = new Task({ objective: "Carry on", resumedFrom: found });
    resumed.to("PLANNING");
    resumed.look();
    // Another program in front, or one that can't be told: refused.
    for (const other of ["chrome.exe", "notepad.exe", null])
      assert.throws(
        () =>
          resumed.propose(
            { action: "click", x: 5, y: 5 },
            { consequence: null, app: checkpoint.appKey(other) },
          ),
        { code: "changed" },
        name + " vs " + other,
      );
    resumed.propose(
      { action: "click", x: 5, y: 5 },
      { consequence: null, app: checkpoint.appKey(name) },
    );
  }
});

test("when the program in front can't be told, a resumed task sends no input (finding 5)", (t) => {
  const now = clock();
  const store = createStore({ dir: folder(t), now });
  const marks = createCheckpoints({ store, now, front: () => null });
  const tasks = new Tasks({ now, moved: (task) => marks.moved(task) });
  const task = tasks.create({ objective: "Write a note" });
  task.to("PLANNING");
  startStep(task, { action: "scroll", dy: 100 });
  task.to("PAUSED", "Paused · You took control");
  const found = marks.latest();
  assert.equal(found.ok, true);
  const resumed = new Task({
    objective: "Carry on",
    resumedFrom: found.checkpoint,
  });
  resumed.to("PLANNING");
  resumed.look();
  for (const app of [null, "notepad.exe", "x-unknown"])
    assert.throws(
      () =>
        resumed.propose(
          { action: "click", x: 5, y: 5 },
          { consequence: null, app: checkpoint.appKey(app) },
        ),
      { code: "changed" },
    );
});

// Finding 6: the write-ahead fails closed.
test("a step whose write-ahead can't be stored doesn't start (finding 6)", (t) => {
  const now = clock();
  const real = createStore({ dir: folder(t), now });
  let failing = false;
  const store = {
    list: (...a) => real.list(...a),
    remove: (...a) => real.remove(...a),
    add: (...a) =>
      failing ? { ok: false, reason: "write-failed" } : real.add(...a),
    update: (...a) =>
      failing ? { ok: false, reason: "write-failed" } : real.update(...a),
  };
  const problems = [];
  const marks = createCheckpoints({
    store,
    now,
    onProblem: (reason) => problems.push(reason),
  });
  const tasks = new Tasks({ now, moved: (task) => marks.moved(task) });
  const task = tasks.create({ objective: "Write a note" });
  task.to("PLANNING");
  const first = startStep(task, { action: "scroll", dy: 100 });
  task.to("VERIFYING");
  task.finish(first, "verified");
  task.to("PLANNING");
  failing = true;
  const id = task.propose(
    { action: "type", text: "hello" },
    { consequence: null, expected: "x" },
  );
  task.to("EXECUTING");
  assert.throws(() => task.start(id), { code: "checkpoint" });
  // It never counted as sent, so nothing says it may have happened.
  assert.equal(task.step.started, false);
  assert.ok(problems.includes("checkpoint-write"));
  // The person's own step isn't held to a checkpoint.
  const own = new Tasks({ now, moved: () => false });
  const mine = own.create({ objective: "scroll down" });
  mine.to("PLANNING");
  const step = mine.propose(
    { action: "scroll", dy: 100 },
    { consequence: null, own: true },
  );
  mine.to("EXECUTING");
  mine.start(step);
  assert.equal(mine.step.started, true);
});

// Finding 9: a paused foreground task in front holds the queue in Tasks too.
test("nothing begins while the foreground task in front is paused (finding 9)", () => {
  const tasks = new Tasks({ now: clock() });
  const a = tasks.create({ objective: "A" });
  a.to("PLANNING");
  a.to("PAUSED", "Paused · You took control");
  const b = tasks.enqueue({ objective: "B" });
  assert.deepEqual(tasks.startable(), []);
  assert.throws(() => tasks.begin(b), { code: "busy" });
  assert.equal(tasks.current, a);
  // Once it has ended, the next may begin.
  a.cancel("Stopped.");
  assert.deepEqual(tasks.startable(), [b]);
});

// Finding 10: a failed update leaves no second running record behind.
test("a failed update doesn't leave running records that return as paused tasks (finding 10)", (t) => {
  const now = clock();
  const real = createStore({ dir: folder(t), now });
  let failNext = 0;
  const store = {
    list: (...a) => real.list(...a),
    add: (...a) => real.add(...a),
    remove: (...a) => real.remove(...a),
    update: (...a) =>
      failNext-- > 0
        ? { ok: false, reason: "write-failed" }
        : real.update(...a),
  };
  const marks = createCheckpoints({ store, now });
  const tasks = new Tasks({ now, moved: (task) => marks.moved(task) });
  const task = tasks.create({ objective: "Write a note" });
  task.to("PLANNING");
  const one = startStep(task, { action: "scroll", dy: 100 });
  failNext = 1;
  task.to("VERIFYING");
  task.finish(one, "verified");
  task.to("PLANNING");
  const two = startStep(task, { action: "scroll", dy: -100 });
  task.to("VERIFYING");
  task.finish(two, "verified");
  task.to("COMPLETED");
  assert.deepEqual(
    real.list("tasks").map((record) => record.status),
    ["done"],
  );
  assert.equal(marks.recover(), 0);
  assert.equal(marks.latest().ok, false);
});

// Finding 11: Stop on a restored row ends its stored checkpoint.
test("stopping a restored row ends its checkpoint (finding 11)", (t) => {
  const now = clock();
  const dir = folder(t);
  const store = createStore({ dir, now });
  const marks = createCheckpoints({ store, now });
  const tasks = new Tasks({ now, moved: (task) => marks.moved(task) });
  const task = tasks.create({ objective: "Write a note" });
  task.to("PLANNING");
  startStep(task, { action: "type", text: "hi" });
  task.to("PAUSED", "Paused · You took control");
  const after = createCheckpoints({ store: createStore({ dir, now }), now });
  const fresh = new Tasks({ now });
  const [row] = fresh.restore(after.waiting());
  fresh.stop(row.id);
  after.stopped(row.id);
  assert.equal(after.latest().ok, false);
  assert.deepEqual(after.waiting(), []);
  // A row that never began leaves no history either (finding 17).
  const later = createCheckpoints({ store: createStore({ dir, now }), now });
  const queued = new Tasks({ now }).enqueue({ objective: "B" });
  later.queued(queued);
  const again = createCheckpoints({ store: createStore({ dir, now }), now });
  again.recover();
  const [never] = again.waiting();
  again.stopped(never.id);
  const statuses = createStore({ dir, now })
    .list("tasks")
    .map((record) => [record.status, record.steps]);
  assert.deepEqual(statuses, [["stopped", 1]]);
});

// Finding 12: a running background task can't be paused.
test("a running background task offers no Pause (finding 12)", () => {
  const tasks = new Tasks({ now: clock() });
  const side = tasks.enqueue({ objective: "battery", lane: "background" });
  tasks.begin(side);
  assert.deepEqual(tasks.pause(side.id), { ok: false, code: "running" });
  assert.equal(side.status, "PLANNING");
  const [row] = tasks.view().running;
  assert.equal(row.can.pause, false);
});

// Finding 13: the queue has a cap.
test("the queue refuses past 20 waiting tasks (finding 13)", () => {
  const tasks = new Tasks({ now: clock() });
  tasks.create({ objective: "A" });
  for (let i = 0; i < 20; i++) tasks.enqueue({ objective: "task " + i });
  assert.throws(() => tasks.enqueue({ objective: "one more" }), {
    code: "full",
  });
  assert.equal(tasks.waiting().length, 20);
});

// Finding 14 (a): within one run, a step that failed before the pause is
// refused after Carry on, like one that may have happened.
test("a resumed task refuses the parent's failed step again (finding 14)", () => {
  const now = clock();
  const tasks = new Tasks({ now });
  const task = tasks.create({ objective: "Write a note" });
  task.to("PLANNING");
  const id = startStep(task, { action: "click", x: 10, y: 10 });
  task.to("VERIFYING");
  task.finish(id, "failed");
  task.to("PAUSED", "Paused · You took control");
  const record = capture(task, { cause: "takeover", app: "notepad.exe", now });
  const { checkpoint: found } = restore(record, { now });
  const resumed = tasks.create({
    objective: "Carry on",
    resumedFrom: { ...found, prints: checkpoint.prints(task) },
  });
  resumed.to("PLANNING");
  resumed.look();
  assert.throws(
    () => {
      const again = resumed.propose(
        { action: "click", x: 10, y: 10 },
        { consequence: null, app: "notepad.exe" },
      );
      resumed.to("EXECUTING");
      resumed.start(again);
    },
    { code: "repeat" },
  );
});
