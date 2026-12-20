// The task queue (Phase 7A): app/task.js `Tasks`, extended. One foreground
// task at a time, background tasks together up to a limit, a limit on Claude
// requests in flight, pause, resume, cancel and reorder, the emergency stop
// for the whole queue, and history that keeps only what the store allows.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Tasks, TaskError, queueLimits, queueSetting } = require("../app/task");
const { createStore } = require("../app/store");
const { createLease } = require("../app/lease");
const checkpoint = require("../app/checkpoint");

function clock(start = 1_000_000) {
  let t = start;
  const now = () => t;
  now.add = (ms) => (t += ms);
  return now;
}
function folder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-queue-"));
}
const ids = (list) => list.map((task) => task.objective);

test("the person's own request still takes the fast path: one call, no queue", () => {
  const tasks = new Tasks();
  const task = tasks.create({ objective: "Open Notepad" });
  assert.equal(tasks.current, task);
  assert.equal(task.lane, "foreground");
  assert.equal(task.status, "CREATED");
  // Nothing waits in front of it and no role or extra state is added.
  assert.deepEqual(tasks.waiting(), []);
  task.to("PLANNING");
  task.to("EXECUTING");
  assert.equal(task.status, "EXECUTING");
});

test("a second foreground task queues behind the running one and never replaces it", () => {
  const tasks = new Tasks();
  const first = tasks.create({ objective: "Rename photos" });
  first.to("PLANNING");
  first.to("EXECUTING");
  const second = tasks.enqueue({ objective: "Open Spotify" });
  assert.equal(second.status, "CREATED");
  assert.equal(first.status, "EXECUTING");
  assert.equal(tasks.current, first);
  // Not while the first one is live.
  assert.deepEqual(ids(tasks.startable()), []);
  assert.throws(
    () => tasks.begin(second),
    (e) => e.code === "busy",
  );
  first.to("VERIFYING");
  first.to("COMPLETED");
  assert.deepEqual(ids(tasks.startable()), ["Open Spotify"]);
  tasks.begin(second);
  assert.equal(tasks.current, second);
  assert.equal(second.status, "PLANNING");
  // A third foreground task can't begin while the second is live either.
  const third = tasks.enqueue({ objective: "Close Spotify" });
  assert.deepEqual(ids(tasks.startable()), []);
  assert.equal(third.status, "CREATED");
});

test("only one foreground task is ever begun, even when several are due", () => {
  const tasks = new Tasks();
  tasks.enqueue({ objective: "a" });
  tasks.enqueue({ objective: "b" });
  assert.deepEqual(ids(tasks.startable()), ["a"]);
});

test("background tasks run together up to the limit (default 3)", () => {
  const tasks = new Tasks();
  const made = ["1", "2", "3", "4", "5"].map((objective) =>
    tasks.enqueue({ objective, lane: "background" }),
  );
  const ready = tasks.startable();
  assert.deepEqual(ids(ready), ["1", "2", "3"]);
  for (const task of ready) tasks.begin(task);
  assert.deepEqual(ids(tasks.startable()), []);
  assert.throws(
    () => tasks.begin(made[3]),
    (e) => e.code === "busy",
  );
  made[0].to("COMPLETED");
  assert.deepEqual(ids(tasks.startable()), ["4"]);
  // A foreground task is not held up by background work.
  tasks.enqueue({ objective: "fg" });
  assert.deepEqual(ids(tasks.startable()), ["4", "fg"]);
});

test("the limits are settings, checked like any other", () => {
  assert.equal(queueSetting("background", undefined), 3);
  assert.equal(queueSetting("claude", undefined), 2);
  assert.equal(queueSetting("background", 5), 5);
  for (const bad of [0, -1, 1.5, "3", 99, null, NaN])
    assert.equal(queueSetting("background", bad), 3);
  assert.equal(queueSetting("claude", 9), 2);
  assert.deepEqual(Object.keys(queueLimits).sort(), ["background", "claude"]);
  let limit = 1;
  const tasks = new Tasks({ limits: { background: () => limit } });
  tasks.enqueue({ objective: "x", lane: "background" });
  tasks.enqueue({ objective: "y", lane: "background" });
  assert.deepEqual(ids(tasks.startable()), ["x"]);
  limit = 2;
  assert.deepEqual(ids(tasks.startable()), ["x", "y"]);
  // A bad value from a hand-edited file falls back to the default.
  limit = 1000;
  assert.equal(tasks.limit("background"), 3);
});

test("at most two Claude requests are in flight; a slot is given back once", () => {
  const tasks = new Tasks();
  const a = tasks.enqueue({ objective: "a", lane: "background" });
  const b = tasks.enqueue({ objective: "b", lane: "background" });
  const c = tasks.enqueue({ objective: "c", lane: "background" });
  for (const task of [a, b, c]) tasks.begin(task);
  const one = tasks.claude(a);
  const two = tasks.claude(b);
  assert.throws(
    () => tasks.claude(c),
    (e) => e.code === "claude-limit",
  );
  assert.equal(tasks.inFlight(), 2);
  one();
  one();
  assert.equal(tasks.inFlight(), 1);
  const three = tasks.claude(c);
  // A task that ends gives its slot back.
  b.cancel();
  assert.equal(tasks.inFlight(), 1);
  three();
  two();
  assert.equal(tasks.inFlight(), 0);
});

test("a background task that needs input never gets the lease: it waits for you", async () => {
  let inputCalls = 0;
  const driver = { click: () => inputCalls++, key: () => inputCalls++ };
  const lease = createLease({ driver });
  const tasks = new Tasks();
  const task = tasks.enqueue({
    objective: "Tidy downloads",
    lane: "background",
  });
  tasks.begin(task);
  // Its next tool is an input tool (lane "input" in the registry).
  const refused = tasks.useTool(task, {
    ok: true,
    name: "desktop.click",
    lane: "input",
  });
  assert.equal(refused.ok, false);
  assert.equal(refused.code, "waiting");
  assert.equal(task.status, "PAUSED");
  assert.equal(task.waiting, true);
  assert.equal(tasks.group(task), "waiting");
  assert.match(task.reason, /^Waiting for you/);
  assert.equal(lease.state().held, false);
  // The lease itself refuses a background holder, so even a caller that tried
  // would get nothing.
  await assert.rejects(
    lease.acquire({ purpose: "task", lane: "background" }),
    (e) => e.code === "waiting",
  );
  assert.equal(inputCalls, 0);
  // Background tools pass.
  const other = tasks.enqueue({ objective: "Disk space", lane: "background" });
  tasks.begin(other);
  assert.equal(
    tasks.useTool(other, { ok: true, name: "device.disks", lane: "background" })
      .ok,
    true,
  );
  // A refused check is refused, whatever the lane.
  assert.equal(
    tasks.useTool(other, { ok: false, code: "unknown-tool" }).ok,
    false,
  );
  // A background task can't say it needs input.
  assert.throws(
    () =>
      tasks.enqueue({
        objective: "z",
        lane: "background",
        needs: ["keyboard"],
      }),
    (e) => e instanceof TaskError && e.code === "type",
  );
});

test("pause, resume, cancel and reorder", () => {
  const tasks = new Tasks();
  const a = tasks.enqueue({ objective: "a" });
  const b = tasks.enqueue({ objective: "b" });
  const c = tasks.enqueue({ objective: "c" });
  // Pausing a queued task holds it back; resuming lets it go again.
  assert.equal(tasks.pause(a.id).ok, true);
  assert.equal(tasks.group(a), "waiting");
  assert.deepEqual(ids(tasks.startable()), ["b"]);
  assert.equal(tasks.resume(a.id).ok, true);
  assert.deepEqual(ids(tasks.startable()), ["a"]);
  // Reorder: c to the front, then a down one.
  assert.equal(tasks.move(c.id, -2).ok, true);
  assert.deepEqual(ids(tasks.waiting()), ["c", "a", "b"]);
  assert.equal(tasks.move(a.id, 1).ok, true);
  assert.deepEqual(ids(tasks.waiting()), ["c", "b", "a"]);
  // Out of range is clamped, unknown ids are refused.
  assert.equal(tasks.move(c.id, -9).ok, true);
  assert.equal(tasks.move("nope", 1).ok, false);
  // Stop removes it from the queue for good.
  assert.equal(tasks.stop(b.id).ok, true);
  assert.equal(b.status, "CANCELLED");
  assert.deepEqual(ids(tasks.waiting()), ["c", "a"]);
  assert.equal(tasks.stop(b.id).ok, false);
  // A live task can't be reordered.
  tasks.begin(c);
  assert.equal(tasks.move(c.id, 1).ok, false);
  // Pausing a live task that isn't sending input pauses it; one that is
  // sending input is left to the caller to stop first.
  assert.equal(tasks.pause(c.id).ok, true);
  assert.equal(c.status, "PAUSED");
  // Resuming a paused task never continues it here: the person's Carry on
  // does that, from a checkpoint and a fresh look.
  const back = tasks.resume(c.id);
  assert.equal(back.ok, true);
  assert.equal(back.carry, true);
  assert.equal(c.status, "PAUSED");
  // A paused task in front holds the queue (QUEUE-1) until it ends.
  const d = tasks.enqueue({ objective: "d" });
  assert.throws(() => tasks.begin(a), { code: "busy" });
  tasks.stop(c.id);
  tasks.begin(a);
  a.to("EXECUTING");
  const busy = tasks.pause(a.id);
  assert.equal(busy.ok, false);
  assert.equal(busy.code, "running");
  assert.equal(a.status, "EXECUTING");
  assert.equal(d.status, "CREATED");
});

test("priority puts a task ahead; a scheduled task waits for its time", () => {
  const now = clock();
  const tasks = new Tasks({ clock: now });
  tasks.enqueue({ objective: "low" });
  tasks.enqueue({ objective: "high", priority: 5 });
  tasks.enqueue({
    objective: "later",
    lane: "background",
    scheduled: now() + 60_000,
  });
  assert.deepEqual(ids(tasks.waiting()), ["high", "low", "later"]);
  assert.deepEqual(ids(tasks.startable()), ["high"]);
  assert.equal(tasks.group(tasks.waiting()[2]), "scheduled");
  now.add(60_000);
  assert.deepEqual(ids(tasks.startable()), ["high", "later"]);
  assert.throws(
    () => tasks.enqueue({ objective: "x", priority: 99 }),
    /priority/i,
  );
});

test("the emergency stop cancels the whole queue, and nothing starts in the same tick", () => {
  const tasks = new Tasks();
  const fg = tasks.create({ objective: "fg" });
  fg.to("PLANNING");
  fg.to("EXECUTING");
  const bg = [1, 2].map((n) => {
    const task = tasks.enqueue({ objective: "bg" + n, lane: "background" });
    tasks.begin(task);
    return task;
  });
  const queued = [3, 4].map((n) => tasks.enqueue({ objective: "q" + n }));
  const release = tasks.claude(bg[0]);
  const all = [fg, ...bg, ...queued];
  assert.equal(all.length, 5);
  assert.equal(tasks.cancelAll("Stopped."), 5);
  for (const task of all) {
    assert.equal(task.status, "CANCELLED");
    assert.equal(task.signal.aborted, true);
  }
  assert.equal(tasks.inFlight(), 0);
  release();
  assert.deepEqual(tasks.startable(), []);
  assert.throws(
    () => tasks.enqueue({ objective: "new" }),
    (e) => e.code === "stopped",
  );
  assert.throws(
    () => tasks.create({ objective: "new" }),
    (e) => e.code === "stopped",
  );
  // The next request, in a later tick, may start again.
  tasks.reopen();
  assert.ok(tasks.create({ objective: "new" }));
});

test("the queue's view for the task sheet: running, waiting, scheduled, finished", () => {
  const now = clock();
  const tasks = new Tasks({ clock: now });
  const run = tasks.create({ objective: "Running one" });
  run.to("PLANNING");
  tasks.enqueue({ objective: "Queued one" });
  tasks.enqueue({ objective: "Later", scheduled: now() + 1000 });
  const done = tasks.enqueue({ objective: "Quick fact", lane: "background" });
  tasks.begin(done);
  done.to("COMPLETED", "Done.");
  const view = tasks.view();
  assert.deepEqual(
    view.running.map((each) => each.objective),
    ["Running one"],
  );
  assert.deepEqual(
    view.waiting.map((each) => each.objective),
    ["Queued one"],
  );
  assert.deepEqual(
    view.scheduled.map((each) => each.objective),
    ["Later"],
  );
  assert.deepEqual(
    view.finished.map((each) => each.objective),
    ["Quick fact"],
  );
  const [row] = view.running;
  assert.deepEqual(Object.keys(row).sort(), [
    "can",
    "id",
    "lane",
    "objective",
    "reason",
    "role",
    "status",
  ]);
  // Which role's Claude request is in flight (7C): none here.
  assert.equal(row.role, null);
  assert.deepEqual(row.can, {
    stop: true,
    pause: true,
    resume: false,
    up: false,
    down: false,
  });
  // Finished tasks are kept to a short list.
  for (let n = 0; n < 40; n++) {
    const task = tasks.enqueue({ objective: "f" + n, lane: "background" });
    tasks.begin(task);
    task.cancel();
  }
  assert.equal(tasks.view().finished.length, 20);
});

test("a queued task is stored, and after a restart it is paused, never run", () => {
  const dir = folder();
  const now = clock();
  const store = createStore({ dir, now });
  const marks = checkpoint.createCheckpoints({ store, now });
  const tasks = new Tasks({ now, moved: (task) => marks.moved(task) });
  const waiting = tasks.enqueue({ objective: "Email the report", priority: 2 });
  marks.queued(waiting);
  const [stored] = store.list("tasks");
  assert.equal(stored.status, "queued");
  assert.equal(stored.lane, "foreground");
  assert.equal(stored.priority, 2);
  assert.equal(JSON.stringify(stored).includes("Email"), false);
  // Restart: a new store over the same folder.
  const after = createStore({ dir, now });
  const again = checkpoint.createCheckpoints({ store: after, now });
  assert.equal(again.recover(), 1);
  const [record] = after.list("tasks");
  assert.equal(record.status, "paused");
  assert.equal(record.cause, "restart");
  const fresh = new Tasks({ now });
  const restored = fresh.restore(after.list("tasks"));
  assert.equal(restored.length, 1);
  const [task] = restored;
  assert.equal(task.status, "PAUSED");
  assert.match(task.reason, /restarted/);
  // Nothing in it may start on its own: it isn't startable, and resuming it
  // asks the person (Carry on) rather than running anything.
  assert.deepEqual(fresh.startable(), []);
  const back = fresh.resume(task.id);
  assert.equal(back.carry, true);
  assert.equal(task.status, "PAUSED");
  // A queued task that is cancelled before it starts leaves no record.
  const gone = tasks.enqueue({ objective: "x" });
  marks.queued(gone);
  assert.equal(
    store.list("tasks").filter((r) => r.status === "queued").length,
    2,
  );
  tasks.stop(gone.id);
  assert.equal(
    store.list("tasks").filter((r) => r.status === "queued").length,
    1,
  );
});

test("history keeps outcome, duration, evidence and tools, never words", () => {
  const dir = folder();
  const now = clock();
  const store = createStore({ dir, now });
  const marks = checkpoint.createCheckpoints({ store, now });
  const tasks = new Tasks({ now, moved: (task) => marks.moved(task) });
  const task = tasks.create({ objective: "Log in with hunter2" });
  task.to("PLANNING");
  const id = task.propose(
    { action: "type", text: "hunter2" },
    { consequence: null, expected: "The password hunter2 is typed" },
  );
  task.to("EXECUTING");
  task.start(id);
  now.add(1500);
  task.finish(id, "verified", "hunter2 appeared in the field");
  task.to("VERIFYING");
  task.to("COMPLETED");
  const records = store.list("tasks");
  assert.equal(records.length, 1);
  const [entry] = records;
  assert.equal(entry.status, "done");
  assert.equal(entry.endedAt - entry.startedAt, 1500);
  assert.deepEqual(entry.tools, ["type"]);
  assert.equal(entry.done[0].outcome, "verified");
  assert.equal(entry.done[0].observed, "result-seen");
  assert.equal(entry.lane, "foreground");
  const text = JSON.stringify(entry);
  for (const forbidden of [
    "hunter2",
    "Log in",
    "password",
    "objective",
    "text",
  ])
    assert.equal(text.includes(forbidden), false, forbidden);
  for (const key of ["cause", "pausedAt", "next", "roundsUsed", "app"])
    assert.equal(Object.hasOwn(entry, key), false, key);
  // A stopped task's checkpoint becomes a "stopped" history entry once it
  // can no longer be carried on.
  const stopped = tasks.create({ objective: "Type hunter2 again" });
  stopped.to("PLANNING");
  const two = stopped.propose(
    { action: "type", text: "hunter2" },
    { consequence: null },
  );
  stopped.to("EXECUTING");
  stopped.start(two);
  stopped.cancel();
  marks.forget();
  const kept = store
    .list("tasks")
    .map((record) => record.status)
    .sort();
  assert.deepEqual(kept, ["done", "stopped"]);
  assert.equal(JSON.stringify(store.list("tasks")).includes("hunter2"), false);
});
