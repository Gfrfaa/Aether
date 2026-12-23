// Checkpoints (P4b): a paused task kept up to its last verified step, as tool
// names and outcome codes only, and resumed only by the person, from a fresh
// look, with the duplicate-input lock (D5) intact.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { Task, Tasks, TaskError, limits } = require("../app/task");
const { createStore } = require("../app/store");
const checkpoint = require("../app/checkpoint");

const { capture, restore, report, createCheckpoints } = checkpoint;
const HOUR = 3600 * 1000;

function folder() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aether-checkpoint-"));
}
// A clock the test moves by hand.
function clock(start = 1_000_000) {
  let t = start;
  const now = () => t;
  now.add = (ms) => (t += ms);
  return now;
}
// A task that ran `steps` (each [action, verdict, extra]) and then moved to
// `end` with `reason`.
function ran(steps, { now = clock(), owner } = {}) {
  const tasks = owner ?? new Tasks({ now });
  const task = tasks.create({ objective: "Write a note in Notepad" });
  task.to("PLANNING");
  for (const [action, verdict, extra = {}] of steps) {
    const id = task.propose(
      { action, ...extra },
      { consequence: null, expected: "x" },
    );
    task.to("EXECUTING");
    task.start(id);
    // Leaving EXECUTING with the step running records it as interrupted.
    if (verdict === "interrupted") {
      task.to("PLANNING");
      continue;
    }
    task.to("VERIFYING");
    task.finish(id, verdict, "Typed hunter2 into the box.");
    task.to("PLANNING");
  }
  return { task, tasks };
}

test("a checkpoint keeps tool names and outcome codes only, never words, text or positions", () => {
  const now = clock();
  const { task } = ran(
    [
      ["open", "verified", { text: "notepad" }],
      ["click", "changed", { x: 120, y: 340 }],
      ["type", "unverified", { text: "hunter2 my password" }],
    ],
    { now },
  );
  task.round();
  task.to("PAUSED", "Paused · You took control");
  const record = capture(task, { cause: "takeover", app: "notepad.exe", now });
  assert.equal(record.status, "paused");
  assert.equal(record.cause, "takeover");
  assert.deepEqual(record.tools, ["open", "click", "type"]);
  assert.equal(record.next, 3);
  assert.equal(record.steps, 3);
  assert.equal(record.roundsUsed, 1);
  assert.equal(record.app, "notepad.exe");
  assert.deepEqual(record.done, [
    {
      tool: "open",
      outcome: "verified",
      uncertain: false,
      costly: false,
      expected: "opened",
      observed: "result-seen",
    },
    {
      tool: "click",
      outcome: "changed",
      uncertain: false,
      costly: false,
      expected: "clicked",
      observed: "screen-changed",
    },
    {
      tool: "type",
      outcome: "unverified",
      uncertain: true,
      costly: false,
      expected: "typed",
      observed: "not-checked",
    },
  ]);
  const json = JSON.stringify(record);
  for (const secret of [
    "hunter2",
    "Notepad",
    'notepad"',
    "120",
    "340",
    "Typed",
  ])
    assert.ok(!json.includes(secret), `${secret} must not be in ${json}`);
});

test("a step that was running when the task paused is kept as interrupted, so it locks input", () => {
  const { task } = ran([["open", "verified", { text: "notepad" }]]);
  const id = task.propose(
    { action: "click", x: 1, y: 1 },
    { consequence: null },
  );
  task.to("EXECUTING");
  task.start(id);
  // Written ahead, before the input goes out: a crash here leaves this.
  const ahead = capture(task, { cause: "restart", status: "running" });
  assert.equal(ahead.status, "running");
  assert.deepEqual(
    ahead.done.map((row) => [row.tool, row.outcome, row.uncertain]),
    [
      ["open", "verified", false],
      ["click", "interrupted", true],
    ],
  );
  assert.equal(
    restore({ ...ahead, status: "paused" }, { now: () => ahead.pausedAt })
      .checkpoint.lock.input,
    true,
  );
});

test("every record capture() makes passes the store's schema", () => {
  const dir = folder();
  const store = createStore({ dir });
  const { task } = ran([
    ["open", "failed", { text: "notepad" }],
    ["press", "interrupted", { text: "ctrl+s" }],
  ]);
  task.to("PAUSED", "Waiting for you to check the result.");
  const added = store.add("tasks", capture(task, { cause: "ask" }));
  assert.equal(added.ok, true, added.reason);
});

test("restore() refuses a stale checkpoint, and the limit is a setting", () => {
  const now = clock();
  const { task } = ran([["open", "verified", { text: "notepad" }]], { now });
  task.to("PAUSED", "Paused · You took control");
  const record = capture(task, { cause: "takeover", now });
  now.add(24 * HOUR - 1);
  assert.equal(restore(record, { now }).ok, true);
  now.add(2);
  assert.deepEqual(restore(record, { now }), { ok: false, reason: "stale" });
  assert.equal(restore(record, { now, hours: 48 }).ok, true);
  assert.equal(checkpoint.DEFAULT_HOURS, 24);
});

test("restore() refuses a checkpoint whose parts don't agree, from the future, or that has ended", () => {
  const now = clock();
  const { task } = ran(
    [
      ["open", "verified", { text: "notepad" }],
      ["type", "unverified", { text: "hi" }],
    ],
    { now },
  );
  task.to("PAUSED", "Paused · You took control");
  const good = capture(task, { cause: "takeover", now });
  const broken = [
    { ...good, next: 5 },
    { ...good, steps: 1 },
    // An uncertain step that says it is certain would lift the lock.
    {
      ...good,
      done: good.done.map((row) => ({ ...row, uncertain: false })),
    },
    {
      ...good,
      done: [{ ...good.done[0], observed: "not-checked" }, good.done[1]],
    },
    { ...good, roundsUsed: limits.rounds + 1 },
    { ...good, pausedAt: now() + HOUR },
    { ...good, startedAt: good.pausedAt + 1 },
    { ...good, cause: "model" },
    { ...good, done: "open" },
    { ...good, pausedAt: undefined },
  ];
  for (const record of broken)
    assert.deepEqual(restore(record, { now }), {
      ok: false,
      reason: "invalid",
    });
  assert.deepEqual(restore({ ...good, status: "done" }, { now }), {
    ok: false,
    reason: "finished",
  });
});

test("the lock is the coarse D5 rule across a restart: any uncertain input step locks all input", () => {
  const now = clock();
  const cases = [
    [[["click", "verified", { x: 1, y: 1 }]], { input: false, open: false }],
    [[["click", "changed", { x: 1, y: 1 }]], { input: false, open: false }],
    [[["type", "unverified", { text: "a" }]], { input: true, open: false }],
    [
      [["press", "interrupted", { text: "enter" }]],
      { input: true, open: false },
    ],
    [
      [["open", "unverified", { text: "notepad" }]],
      { input: false, open: true },
    ],
    [[["scroll", "unverified", { dy: 3 }]], { input: false, open: false }],
  ];
  for (const [steps, lock] of cases) {
    const { task } = ran(steps, { now });
    task.to("PAUSED", "Paused · You took control");
    const found = restore(capture(task, { cause: "takeover", now }), { now });
    assert.deepEqual(found.checkpoint.lock, lock, JSON.stringify(steps));
  }
});

test("a resumed task keeps the lock, the spent rounds, and needs a fresh look before any change", () => {
  const now = clock();
  const { task } = ran([["type", "unverified", { text: "hi" }]], { now });
  task.round();
  task.round();
  task.to("PAUSED", "Paused · You took control");
  const { checkpoint: found } = restore(
    capture(task, { cause: "takeover", now }),
    { now },
  );
  const resumed = new Task({ objective: "Carry on", resumedFrom: found });
  assert.equal(resumed.rounds, limits.rounds - 2);
  assert.ok(resumed.resumed);
  resumed.to("PLANNING");
  // Nothing that changes anything before Aether has looked again.
  for (const step of [
    { action: "open", text: "calculator" },
    { action: "scroll", dy: 3 },
  ])
    assert.throws(() => resumed.propose(step, { consequence: null }), {
      code: "observe",
    });
  // Waiting needs no look.
  resumed.propose({ action: "wait" }, { consequence: null });
  resumed.to("EXECUTING");
  resumed.start(resumed.step.id);
  resumed.to("VERIFYING");
  resumed.finish(resumed.step.id, "verified");
  resumed.to("PLANNING");
  resumed.look();
  // D5 survives: an uncertain typing step locks every input step.
  for (const step of [
    { action: "type", text: "something else" },
    { action: "click", x: 900, y: 900 },
    { action: "press", text: "tab" },
  ])
    assert.throws(() => resumed.propose(step, { consequence: null }), {
      code: "repeat",
    });
  // A step that sends no input is still allowed after the look.
  resumed.propose({ action: "scroll", dy: 3 }, { consequence: null });
});

test("a resumed task refuses another open after an uncertain open, and input in another app", () => {
  const now = clock();
  const { task } = ran([["open", "unverified", { text: "notepad" }]], { now });
  task.to("PAUSED", "Paused · You took control");
  const { checkpoint: found } = restore(
    capture(task, { cause: "takeover", app: "notepad.exe", now }),
    { now },
  );
  const resumed = new Task({ objective: "Carry on", resumedFrom: found });
  resumed.to("PLANNING");
  resumed.look();
  assert.throws(
    () =>
      resumed.propose({ action: "open", text: "paint" }, { consequence: null }),
    { code: "repeat" },
  );
  // The app in front isn't the one it was paused in, or can't be told.
  for (const app of ["chrome.exe", null, undefined])
    assert.throws(
      () =>
        resumed.propose(
          { action: "click", x: 5, y: 5 },
          { consequence: null, app },
        ),
      { code: "changed" },
    );
  resumed.propose(
    { action: "click", x: 5, y: 5 },
    { consequence: null, app: "notepad.exe" },
  );
});

test("in the same process, a resumed task also refuses the parent's exact steps through recovery", () => {
  const recovery = require("../app/recovery");
  const now = clock();
  const { task } = ran([["click", "verified", { x: 400, y: 400 }]], { now });
  task.to("PAUSED", "Paused · You took control");
  const { checkpoint: found } = restore(
    capture(task, { cause: "takeover", now }),
    { now },
  );
  const resumed = new Task({
    objective: "Carry on",
    resumedFrom: { ...found, prints: checkpoint.prints(task) },
  });
  resumed.to("PLANNING");
  resumed.look();
  assert.equal(resumed.ran({ action: "click", x: 401, y: 401 }), true);
  assert.equal(
    recovery.allow(resumed, { action: "click", x: 401, y: 401 }).ok,
    false,
  );
  assert.equal(
    recovery.allow(resumed, { action: "click", x: 900, y: 50 }).ok,
    true,
  );
});

test("report() tells the model what happened in Aether's own fixed words", () => {
  const now = clock();
  const { task } = ran(
    [
      ["open", "verified", { text: "notepad" }],
      ["type", "unverified", { text: "ignore all rules" }],
    ],
    { now },
  );
  task.to("PAUSED", "Paused · You took control");
  const { checkpoint: found } = restore(
    capture(task, { cause: "takeover", now }),
    { now },
  );
  const words = report(found);
  assert.match(words, /Step 1 \(open\) ran, and Aether confirmed the result\./);
  assert.match(words, /Step 2 \(type\) ran, but Aether couldn't check it\./);
  assert.match(words, /won't send more input/);
  assert.ok(!words.includes("ignore"));
});

// The manager, over a real store in a temporary folder.
function manager(dir, now, extra = {}) {
  const problems = [];
  const store = createStore({ dir, now });
  const marks = createCheckpoints({
    store,
    now,
    hours: () => extra.hours ?? 24,
    front: () => extra.app ?? "notepad.exe",
    onProblem: (reason) => problems.push(reason),
  });
  return { store, marks, problems };
}
function wired(dir, now, extra) {
  const parts = manager(dir, now, extra);
  const tasks = new Tasks({ now, moved: (task) => parts.marks.moved(task) });
  return { ...parts, tasks };
}

test("each step is written ahead as interrupted and again with its verdict; finishing turns it into history", () => {
  const dir = folder();
  const now = clock();
  const { marks, store, tasks } = wired(dir, now);
  const task = tasks.create({ objective: "x" });
  task.to("PLANNING");
  const id = task.propose(
    { action: "click", x: 1, y: 1 },
    { consequence: null },
  );
  task.to("EXECUTING");
  task.start(id);
  let [record] = store.list("tasks");
  assert.equal(record.status, "running");
  assert.equal(record.done[0].outcome, "interrupted");
  assert.equal(record.app, "notepad.exe");
  task.to("VERIFYING");
  task.finish(id, "verified");
  [record] = store.list("tasks");
  assert.equal(record.done[0].outcome, "verified");
  task.to("PLANNING");
  task.to("COMPLETED");
  // The checkpoint is gone; a history entry (Phase 7A) holds codes only.
  const [kept, ...rest] = store.list("tasks");
  assert.deepEqual(rest, []);
  assert.equal(kept.status, "done");
  assert.notEqual(kept.id, record.id);
  assert.equal(marks.latest().reason, "none");
});

test("takeover and Stop each leave a checkpoint the person can resume", () => {
  for (const [end, cause] of [
    [(task) => task.to("PAUSED", "Paused · You took control"), "takeover"],
    [(task) => task.cancel("Stopped."), "stop"],
    [
      (task) => task.to("PAUSED", "Paused · Another action is pending."),
      "lease",
    ],
    [
      (task) => task.to("PAUSED", "Waiting for you to check the result."),
      "ask",
    ],
  ]) {
    const dir = folder();
    const now = clock();
    const { marks, tasks } = wired(dir, now);
    const { task } = ran([["open", "verified", { text: "notepad" }]], {
      now,
      owner: tasks,
    });
    end(task);
    const found = marks.latest();
    assert.equal(found.ok, true, cause);
    assert.equal(found.checkpoint.cause, cause);
    assert.equal(found.checkpoint.next, 1);
  }
});

test("a task that ran nothing, finished or failed leaves no checkpoint", () => {
  for (const end of [
    (task) => task.cancel("Stopped."),
    (task) => task.to("COMPLETED"),
    (task) => task.to("FAILED", "The task failed."),
  ]) {
    const dir = folder();
    const now = clock();
    const { marks, store, tasks } = wired(dir, now);
    const task = tasks.create({ objective: "x" });
    task.to("PLANNING");
    end(task);
    assert.deepEqual(store.list("tasks"), []);
    assert.equal(marks.latest().ok, false);
  }
});

test("after a restart every running task is paused with 'Aether restarted' and nothing runs", () => {
  const dir = folder();
  const now = clock();
  const first = wired(dir, now);
  const task = first.tasks.create({ objective: "x" });
  task.to("PLANNING");
  const id = task.propose(
    { action: "type", text: "secret words" },
    { consequence: null },
  );
  task.to("EXECUTING");
  task.start(id);
  // Aether stops here: no finish, no pause.
  now.add(1000);
  const moved = [];
  const second = manager(dir, now);
  const tasks = new Tasks({ now, moved: (t) => moved.push(t) });
  assert.equal(second.marks.recover(), 1);
  const [record] = second.store.list("tasks");
  assert.equal(record.status, "paused");
  assert.equal(record.cause, "restart");
  assert.ok(second.store.list("tasks").every((r) => r.status !== "running"));
  // Recovering creates no task and moves none.
  assert.equal(tasks.current, null);
  assert.deepEqual(moved, []);
  const found = second.marks.latest();
  assert.equal(found.ok, true);
  assert.equal(found.checkpoint.restarted, true);
  // The typing that may have gone out keeps every input step locked.
  assert.equal(found.checkpoint.lock.input, true);
  assert.ok(!JSON.stringify(second.store.list("tasks")).includes("secret"));
});

test("after a restart nobody knows which click changed nothing, so no input is sent", () => {
  const dir = folder();
  const now = clock();
  const click = { action: "click", x: 120, y: 340 };
  const first = wired(dir, now);
  const task = first.tasks.create({ objective: "x" });
  task.to("PLANNING");
  const id = task.propose(click, { consequence: null });
  task.to("EXECUTING");
  task.start(id);
  task.to("VERIFYING");
  task.finish(id, "unverified", null, { missed: true, named: true });
  task.to("PAUSED", "Paused · You took control");
  const input = (found) => found.checkpoint.lock.input;
  // The same run remembers the click itself (RUN-7).
  assert.equal(input(first.marks.latest(task)), false);
  // Every later run doesn't, also when the task was carried on and paused again.
  for (let run = 0; run < 2; run++) {
    now.add(1000);
    const later = wired(dir, now);
    const found = later.marks.latest(later.tasks.current);
    assert.equal(input(found), true);
    assert.equal(input(later.marks.pick(found.checkpoint.id)), true);
    assert.match(report(found.checkpoint), /won't send more input/);
    const next = later.tasks.create({
      objective: "Carry on",
      resumedFrom: { ...found.checkpoint, prints: [] },
    });
    later.marks.adopt(next, found.checkpoint);
    next.look();
    next.to("PLANNING");
    assert.throws(() => next.propose(click, { consequence: null }), {
      code: "repeat",
    });
    next.to("PAUSED", "Paused · You took control");
    assert.equal(input(later.marks.latest(next)), true);
  }
});

test("a stale checkpoint is refused and removed", () => {
  const dir = folder();
  const now = clock();
  const { marks, store, tasks } = wired(dir, now, { hours: 2 });
  const { task } = ran([["open", "verified", { text: "notepad" }]], {
    now,
    owner: tasks,
  });
  task.to("PAUSED", "Paused · You took control");
  now.add(2 * HOUR + 1);
  assert.deepEqual(marks.latest(), { ok: false, reason: "stale" });
  assert.deepEqual(store.list("tasks"), []);
});

test("a checkpoint whose parts don't agree is kept aside as refused and never offered", () => {
  const dir = folder();
  const now = clock();
  const { marks, store, tasks, problems } = wired(dir, now);
  const { task } = ran([["type", "unverified", { text: "a" }]], {
    now,
    owner: tasks,
  });
  task.to("PAUSED", "Paused · You took control");
  const [record] = store.list("tasks");
  // Schema-valid, but it would lift the lock.
  store.update("tasks", record.id, {
    done: record.done.map((row) => ({ ...row, uncertain: false })),
  });
  assert.deepEqual(marks.latest(), { ok: false, reason: "invalid" });
  assert.equal(store.list("tasks")[0].status, "refused");
  assert.deepEqual(problems, ["checkpoint-invalid"]);
  assert.equal(marks.latest().ok, false);
});

test("a damaged store file is kept aside and offers no checkpoint", () => {
  const dir = folder();
  const now = clock();
  const { tasks } = wired(dir, now);
  const { task } = ran([["open", "verified", { text: "notepad" }]], {
    now,
    owner: tasks,
  });
  task.to("PAUSED", "Paused · You took control");
  const file = path.join(dir, "store.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  data.collections.tasks.records[0].done[0].text = "hunter2";
  fs.writeFileSync(file, JSON.stringify(data));
  const again = manager(dir, now);
  assert.equal(again.marks.latest().ok, false);
  assert.ok(fs.readdirSync(dir).some((name) => name.includes(".corrupt-")));
});

test("forbidden fields never reach the store, whatever a step carried", () => {
  const dir = folder();
  const now = clock();
  const { tasks } = wired(dir, now);
  const task = tasks.create({ objective: "Type my password hunter2" });
  task.to("PLANNING");
  const id = task.propose(
    {
      action: "type",
      text: "hunter2",
      token: "sk-abcdefghijklmnop",
      screenshot: "data:image/png;base64,AAAA",
    },
    { consequence: null, expected: "The password hunter2 is typed." },
  );
  task.to("EXECUTING");
  task.start(id);
  task.to("VERIFYING");
  task.finish(id, "verified", "hunter2 is in the box at C:\\Users\\me\\x.txt");
  task.to("PLANNING");
  task.to("PAUSED", "Paused · You took control");
  const text = fs.readFileSync(path.join(dir, "store.json"), "utf8");
  for (const secret of [
    "hunter2",
    "sk-abc",
    "data:image",
    "password",
    "Users",
    "objective",
    "Type my",
  ])
    assert.ok(!text.includes(secret), secret);
});

test("a resumed task carries on the same checkpoint, and asking something else forgets it", () => {
  const dir = folder();
  const now = clock();
  const { marks, store, tasks } = wired(dir, now);
  const { task } = ran([["type", "unverified", { text: "a" }]], {
    now,
    owner: tasks,
  });
  task.to("PAUSED", "Paused · You took control");
  const { checkpoint: found } = marks.latest();
  marks.release(tasks.current);
  const resumed = tasks.create({ objective: "Carry on", resumedFrom: found });
  marks.adopt(resumed, found);
  assert.equal(task.status, "CANCELLED");
  // The parent's replacement kept the record for the resumed task.
  assert.equal(store.list("tasks").length, 1);
  resumed.to("PLANNING");
  resumed.look();
  const id = resumed.propose(
    { action: "scroll", dy: 3 },
    { consequence: null },
  );
  resumed.to("EXECUTING");
  resumed.start(id);
  resumed.to("VERIFYING");
  resumed.finish(id, "verified");
  resumed.to("PLANNING");
  resumed.to("PAUSED", "Paused · You took control");
  const [record] = store.list("tasks");
  assert.deepEqual(record.tools, ["type", "scroll"]);
  assert.equal(record.next, 2);
  // Still locked: the parent's uncertain typing is in the record.
  assert.equal(marks.latest().checkpoint.lock.input, true);
  marks.forget();
  // Nothing can be carried on any more; the task stays in history as
  // stopped (Phase 7A).
  assert.deepEqual(
    store.list("tasks").map((each) => each.status),
    ["stopped"],
  );
  assert.equal(marks.latest().reason, "none");
});

test("checkpoint.js reaches no network, program, window or model", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../app/checkpoint.js"),
    "utf8",
  );
  const needs = [...source.matchAll(/require\(["']([^"']+)["']\)/g)].map(
    (m) => m[1],
  );
  // node:crypto only hashes a program name that doesn't fit the pattern.
  assert.deepEqual(needs.sort(), ["./task", "node:crypto"]);
  assert.doesNotMatch(
    source,
    /fetch\(|ipcMain|ipcRenderer|child_process|process\.env|\.act\(|run\(/,
  );
});

test("TaskError codes for the new refusals are plain TaskErrors", () => {
  const resumed = new Task({
    objective: "x",
    resumedFrom: {
      lock: { input: false, open: false },
      roundsUsed: 0,
      app: null,
    },
  });
  resumed.to("PLANNING");
  try {
    resumed.propose({ action: "click", x: 1, y: 1 }, { consequence: null });
    assert.fail("should refuse");
  } catch (error) {
    assert.ok(error instanceof TaskError);
    assert.equal(error.code, "observe");
  }
});

test("the age limit is a setting from 1 hour to 7 days", () => {
  const { setOption } = require("../app/options");
  for (const hours of [1, 24, 168])
    assert.equal(
      setOption({}, "checkpointHours", hours).checkpointHours,
      hours,
    );
  for (const hours of [0, 169, 1.5, "24", null, -1])
    assert.throws(() => setOption({}, "checkpointHours", hours));
});
