const test = require("node:test");
const assert = require("node:assert/strict");
const {
  Task,
  TaskError,
  Tasks,
  fingerprint,
  limits,
  states,
  terminal,
  transitions,
} = require("../app/task");

const S = states;
const all = Object.values(S);

// Drives a fresh task to `status` along legal moves.
const paths = {
  CREATED: [],
  PLANNING: [S.PLANNING],
  WAITING_FOR_APPROVAL: [S.PLANNING, S.WAITING_FOR_APPROVAL],
  EXECUTING: [S.PLANNING, S.EXECUTING],
  VERIFYING: [S.PLANNING, S.EXECUTING, S.VERIFYING],
  RECOVERING: [S.PLANNING, S.EXECUTING, S.VERIFYING, S.RECOVERING],
  PAUSED: [S.PLANNING, S.PAUSED],
  COMPLETED: [S.PLANNING, S.COMPLETED],
  FAILED: [S.FAILED],
  CANCELLED: [S.CANCELLED],
};
function at(status, options = {}) {
  const task = new Task({ objective: "Open Notepad", ...options });
  for (const next of paths[status]) task.to(next);
  assert.equal(task.status, status);
  return task;
}

test("a new task starts CREATED with the person's own words and full budgets", () => {
  const task = new Task({
    objective: "  open notepad and type hi ",
    permissions: ["input"],
  });
  assert.equal(task.status, S.CREATED);
  assert.equal(task.objective, "  open notepad and type hi ");
  assert.match(task.id, /^[0-9a-f-]{36}$/);
  assert.deepEqual(task.budget, { replans: 2, rounds: 20 });
  assert.deepEqual(limits, { replans: 2, rounds: 20 });
  assert.deepEqual(task.permissions, ["input"]);
  assert.equal(task.signal.aborted, false);
});

test("ids are unique", () => {
  const ids = new Set();
  for (let i = 0; i < 100; i++) ids.add(new Task({ objective: "x" }).id);
  assert.equal(ids.size, 100);
});

test("a task needs an objective", () => {
  for (const objective of [undefined, "", "   ", 3])
    assert.throws(() => new Task({ objective }), { code: "type" });
});

test("every state has a row and terminal states have no way out", () => {
  assert.deepEqual(Object.keys(transitions).sort(), [...all].sort());
  for (const state of terminal) assert.deepEqual(transitions[state], []);
  for (const state of all)
    if (!terminal.has(state)) {
      assert.ok(transitions[state].includes(S.CANCELLED), state);
      assert.ok(transitions[state].includes(S.FAILED), state);
    }
});

test("every legal transition works and every other one throws", () => {
  let legal = 0;
  let illegal = 0;
  for (const from of all)
    for (const to of all) {
      const task = at(from);
      if (transitions[from].includes(to)) {
        task.to(to);
        assert.equal(task.status, to);
        legal++;
      } else {
        assert.throws(
          () => task.to(to),
          (error) =>
            error instanceof TaskError &&
            error.code === "illegal" &&
            task.status === from,
          `${from} -> ${to}`,
        );
        illegal++;
      }
    }
  assert.ok(legal > 0 && illegal > 0);
});

test("recovery can't go straight back to EXECUTING", () => {
  assert.throws(() => at(S.RECOVERING).to(S.EXECUTING), { code: "illegal" });
  assert.throws(() => at(S.PAUSED).to(S.EXECUTING), { code: "illegal" });
});

test("unknown states throw", () => {
  assert.throws(() => at(S.PLANNING).to("RUNNING"), { code: "illegal" });
});

test("cancel aborts the signal from any live state and is idempotent", () => {
  for (const status of all) {
    const task = at(status);
    const was = task.done;
    assert.equal(task.cancel("Stop pressed."), !was, status);
    assert.ok(task.signal.aborted, status);
    if (!was) {
      assert.equal(task.status, S.CANCELLED);
      assert.equal(task.reason, "Stop pressed.");
    }
    assert.equal(task.cancel(), false);
  }
});

test("listeners on the signal hear the cancellation", () => {
  const task = at(S.EXECUTING);
  let heard = 0;
  task.signal.addEventListener("abort", () => heard++);
  task.cancel();
  assert.equal(heard, 1);
  assert.equal(task.signal.reason.code, "cancelled");
});

test("finishing or failing also aborts the signal, so waits end", () => {
  assert.ok(at(S.COMPLETED).signal.aborted);
  assert.ok(at(S.FAILED).signal.aborted);
  assert.ok(!at(S.PAUSED).signal.aborted);
});

test("steps get ids, run once and are recorded with their verdict", () => {
  const task = at(S.EXECUTING);
  const id = task.propose(
    { action: "type", text: "hunter2" },
    { consequence: null, expected: "The text is in the field" },
  );
  assert.equal(id, `${task.id}:1`);
  assert.equal(task.expected, "The text is in the field");
  task.start(id);
  task.to(S.VERIFYING);
  const record = task.finish(id, "verified", "The field reads the text");
  assert.equal(record.outcome, "verified");
  assert.equal(record.uncertain, false);
  assert.equal(task.observed, "The field reads the text");
  assert.equal(task.step, null);
  assert.equal(task.steps.length, 1);
  task.to(S.EXECUTING);
  assert.throws(() => task.start(id), { code: "unknown" });
  assert.throws(() => task.propose({ id, action: "type" }), {
    code: "repeat",
  });
  assert.equal(task.propose({ action: "press", text: "tab" }), `${task.id}:2`);
});

test("a caller's own step id is kept", () => {
  const task = at(S.EXECUTING);
  assert.equal(task.propose({ id: "s-1", action: "click" }), "s-1");
});

test("a step can only start while EXECUTING and only once", () => {
  const task = at(S.PLANNING);
  const id = task.propose({ action: "click", x: 1, y: 2 });
  assert.throws(() => task.start(id), { code: "illegal" });
  task.to(S.EXECUTING);
  assert.throws(() => task.start("other"), { code: "unknown" });
  task.start(id);
  assert.throws(() => task.start(id), { code: "repeat" });
  assert.throws(() => task.propose({ action: "click" }), { code: "busy" });
});

test("verdicts are the verifier's four words", () => {
  const task = at(S.EXECUTING);
  const id = task.propose({ action: "scroll" });
  task.start(id);
  assert.throws(() => task.finish(id, "ok"), { code: "type" });
  for (const [outcome, uncertain] of [
    ["unverified", true],
    ["changed", true],
  ]) {
    const t = at(S.EXECUTING);
    const sid = t.propose({ action: "scroll" });
    t.start(sid);
    assert.equal(t.finish(sid, outcome).uncertain, uncertain);
    assert.ok(t.uncertain(sid));
  }
  const failed = at(S.EXECUTING);
  const fid = failed.propose({ action: "scroll" });
  failed.start(fid);
  assert.equal(failed.finish(fid, "failed").uncertain, false);
});

test("a step interrupted mid-run is recorded as uncertain and never runs again", () => {
  for (const leave of [S.CANCELLED, S.PAUSED, S.FAILED]) {
    const task = at(S.EXECUTING);
    const id = task.propose({ action: "click", x: 5, y: 5 });
    task.start(id);
    task.to(leave, "You took over.");
    assert.equal(task.steps.at(-1).outcome, "interrupted");
    assert.ok(task.uncertain(id));
    assert.equal(task.step, null);
    if (leave === S.PAUSED) {
      task.to(S.PLANNING);
      assert.throws(() => task.propose({ id, action: "click" }), {
        code: "repeat",
      });
    }
  }
});

test("a step that was only proposed and never started isn't recorded", () => {
  const task = at(S.WAITING_FOR_APPROVAL);
  task.propose({ action: "click", x: 1, y: 1 });
  task.cancel();
  assert.equal(task.steps.length, 0);
});

test("ran() tells when the same input already went out", () => {
  const task = at(S.EXECUTING);
  const step = { action: "type", text: "hello" };
  assert.equal(task.ran(step), false);
  const id = task.propose(step);
  assert.equal(task.ran(step), false, "only proposed, not started");
  task.start(id);
  assert.ok(task.ran({ ...step, id: "other", expected: "different words" }));
  assert.equal(task.ran({ action: "type", text: "hello!" }), false);
});

test("fingerprints ignore key order and bookkeeping but not input", () => {
  assert.equal(
    fingerprint({ action: "click", x: 1, y: 2 }),
    fingerprint({ y: 2, x: 1, action: "click", id: "a", replanOf: "b" }),
  );
  assert.notEqual(
    fingerprint({ action: "click", x: 1, y: 2 }),
    fingerprint({ action: "click", x: 1, y: 3 }),
  );
  assert.notEqual(
    fingerprint({ action: "type", text: "secret" }),
    fingerprint({ action: "type", text: "Secret" }),
  );
  assert.doesNotMatch(
    fingerprint({ action: "type", text: "secret" }),
    /secret/,
  );
});

test("replans are counted per chain, not per new step id", () => {
  const task = at(S.EXECUTING);
  const first = task.propose({ action: "click", x: 1, y: 1 });
  task.start(first);
  task.to(S.VERIFYING);
  task.finish(first, "failed");
  task.to(S.RECOVERING);
  assert.equal(task.replansLeft(first), 2);
  assert.ok(task.replan(first));
  task.to(S.PLANNING);
  const second = task.propose({ action: "click", x: 2, y: 2, replanOf: first });
  assert.equal(task.replansLeft(second), 1);
  assert.ok(task.replan(second));
  assert.equal(task.replansLeft(first), 0);
  assert.equal(task.replan(second), false);
  assert.equal(task.budget.replans, 0);
  assert.throws(() => task.replan("nope"), { code: "unknown" });
  const other = at(S.PLANNING);
  assert.throws(() => other.propose({ action: "click", replanOf: "nope" }), {
    code: "unknown",
  });
});

test("rounds run out after 20", () => {
  const task = at(S.PLANNING);
  for (let i = 0; i < 20; i++) assert.ok(task.round());
  assert.equal(task.round(), false);
  assert.equal(task.budget.rounds, 0);
});

test("outcomes must be plain words and are kept short", () => {
  const task = at(S.EXECUTING);
  assert.throws(() => task.propose({ action: "click" }, { expected: {} }), {
    code: "type",
  });
  const id = task.propose({ action: "click" });
  task.start(id);
  assert.throws(() => task.finish(id, "verified", Buffer.from("png")), {
    code: "type",
  });
  assert.equal(
    task.finish(id, "verified", "x".repeat(1000)).observed.length,
    300,
  );
});

test("the snapshot is plain JSON without typed text or images", () => {
  let clock = 1000;
  const task = new Task({
    objective: "Log in",
    permissions: ["input"],
    now: () => clock++,
  });
  task.to(S.PLANNING).to(S.EXECUTING);
  const id = task.propose(
    {
      action: "type",
      text: "correct horse battery staple",
      image: "data:image/png;base64,AAAA",
    },
    { consequence: null, expected: "The password field is filled" },
  );
  task.start(id);
  const running = task.snapshot();
  assert.equal(running.step.running, true);
  task.to(S.VERIFYING);
  task.finish(id, "unverified", "The field can't be read");
  const id2 = task.propose({ action: "click", x: 3, y: 4 });
  const snap = task.snapshot();
  assert.deepEqual(JSON.parse(JSON.stringify(snap)), snap);
  const text = JSON.stringify(snap);
  assert.doesNotMatch(text, /horse|data:image|base64/);
  assert.equal(snap.status, S.VERIFYING);
  assert.equal(snap.objective, "Log in");
  assert.deepEqual(snap.steps, [
    {
      id,
      action: "type",
      consequence: null,
      expected: "The password field is filled",
      outcome: "unverified",
      uncertain: true,
      observed: "The field can't be read",
    },
  ]);
  assert.deepEqual(snap.step, {
    id: id2,
    action: "click",
    consequence: "unknown",
    expected: null,
    running: false,
  });
  assert.deepEqual(snap.budget, { replans: 2, rounds: 20 });
  assert.deepEqual(snap.permissions, ["input"]);
  assert.equal(snap.cancelled, false);
  assert.equal(snap.created, 1000);
  assert.ok(snap.updated > snap.created);
  assert.equal("fingerprint" in snap.steps[0], false);
});

test("the snapshot is a copy", () => {
  const task = at(S.PLANNING, { permissions: ["input"] });
  const snap = task.snapshot();
  snap.permissions.push("all");
  snap.status = S.COMPLETED;
  assert.deepEqual(task.permissions, ["input"]);
  assert.equal(task.status, S.PLANNING);
});

test("only one task controls the desktop", () => {
  const tasks = new Tasks();
  const first = tasks.create({ objective: "one" });
  first.to(S.PLANNING).to(S.EXECUTING);
  assert.throws(() => tasks.create({ objective: "two" }), { code: "busy" });
  assert.equal(tasks.current, first);
  for (const busy of [S.VERIFYING, S.RECOVERING]) {
    const t = new Tasks();
    const task = t.create({ objective: "one" });
    for (const next of paths[busy]) task.to(next);
    assert.throws(() => t.create({ objective: "two" }), { code: "busy" });
  }
});

test("a new request replaces a waiting task, which is cancelled", () => {
  for (const waiting of [
    S.CREATED,
    S.PLANNING,
    S.WAITING_FOR_APPROVAL,
    S.PAUSED,
  ]) {
    const tasks = new Tasks();
    const old = tasks.create({ objective: "one" });
    for (const next of paths[waiting]) old.to(next);
    const fresh = tasks.create({ objective: "two" });
    assert.equal(tasks.current, fresh);
    assert.equal(old.status, S.CANCELLED);
    assert.ok(old.signal.aborted);
    assert.throws(() => old.to(S.EXECUTING), { code: "illegal" });
  }
});

test("a finished task doesn't block the next one", () => {
  const tasks = new Tasks();
  const old = tasks.create({ objective: "one" });
  old.to(S.PLANNING).to(S.COMPLETED);
  tasks.create({ objective: "two" });
  assert.equal(old.status, S.COMPLETED);
});

test("a task that isn't current can't take the desktop", () => {
  const a = new Tasks();
  const b = new Tasks();
  const task = a.create({ objective: "one" });
  task.owner = b;
  task.to(S.PLANNING);
  assert.throws(() => task.to(S.EXECUTING), { code: "busy" });
  assert.equal(task.status, S.PLANNING);
});

test("the registry cancels and reports the current task", () => {
  const tasks = new Tasks({ now: () => 5 });
  assert.equal(tasks.snapshot(), null);
  assert.equal(tasks.cancel(), false);
  const task = tasks.create({ objective: "one" });
  assert.equal(tasks.snapshot().created, 5);
  task.to(S.PLANNING).to(S.EXECUTING);
  assert.ok(tasks.cancel("Stop"));
  assert.equal(tasks.snapshot().status, S.CANCELLED);
  assert.equal(tasks.snapshot().cancelled, true);
  tasks.create({ objective: "two" });
});
