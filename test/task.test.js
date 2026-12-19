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
  // Positions are compared in cells of 25 grid units (review fix 2), so
  // y: 2 and y: 3 are now the same step; a far position is not.
  assert.equal(
    fingerprint({ action: "click", x: 1, y: 2 }),
    fingerprint({ action: "click", x: 1, y: 3, effect: "none" }),
  );
  assert.notEqual(
    fingerprint({ action: "click", x: 1, y: 2 }),
    fingerprint({ action: "click", x: 1, y: 300 }),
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
  task.to(S.PLANNING);
  // Proposing a replan spends one for the chain (review fix 4). It has to be
  // a different approach: a click at (2, 2) is the same input as (1, 1) and
  // is now refused (second review, item 2), so this one is elsewhere.
  const second = task.propose({
    action: "click",
    x: 500,
    y: 500,
    replanOf: first,
  });
  assert.equal(task.replansLeft(second), 1);
  // replan() spends one without a proposal.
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

// Review fixes (Phase 1B-2/3): cancel never throws, uncertain steps never run
// again whatever their id, and budgets are enforced where steps are handed out.

test("cancel with a reason that isn't words still stops the task", () => {
  for (const reason of [new Error("x"), 42, {}, ["a"], Symbol("s")]) {
    for (const running of [false, true]) {
      const task = at(S.EXECUTING);
      if (running) task.start(task.propose({ action: "click", x: 5, y: 5 }));
      assert.equal(task.cancel(reason), true);
      assert.equal(task.status, S.CANCELLED);
      assert.ok(task.signal.aborted);
      assert.equal(task.reason, "Stopped.");
      if (running) {
        assert.equal(task.steps.at(-1).outcome, "interrupted");
        assert.equal(task.steps.at(-1).observed, "Stopped.");
      }
    }
  }
});

test("terminal moves never throw because of a bad reason", () => {
  for (const next of [S.FAILED, S.CANCELLED]) {
    const task = at(S.EXECUTING);
    task.start(task.propose({ action: "type", text: "x" }));
    task.to(next, new Error("boom"));
    assert.equal(task.status, next);
    assert.equal(typeof task.reason, "string");
    assert.ok(task.signal.aborted);
  }
  const done = at(S.PLANNING);
  done.to(S.COMPLETED, 7);
  assert.equal(done.status, S.COMPLETED);
});

test("a bad reason on a live move throws before anything changes", () => {
  const task = at(S.EXECUTING);
  const id = task.propose({ action: "click", x: 5, y: 5 });
  task.start(id);
  assert.throws(() => task.to(S.PAUSED, 42), { code: "type" });
  assert.equal(task.status, S.EXECUTING);
  assert.equal(task.step.id, id);
  assert.equal(task.steps.length, 0);
});

test("cancel aborts the signal first, even if the move then fails", () => {
  const task = at(S.EXECUTING);
  task.to = () => {
    throw new Error("broken");
  };
  assert.throws(() => task.cancel("Stop"));
  assert.ok(task.signal.aborted);
});

function finishedWith(outcome, step) {
  const task = at(S.EXECUTING);
  const id = task.propose(step, { consequence: null });
  task.start(id);
  task.to(S.VERIFYING);
  task.finish(id, outcome);
  task.to(S.EXECUTING);
  return { task, id };
}

test("the same step with a new id can't run after an uncertain outcome", () => {
  const steps = [
    { action: "click", x: 100, y: 200 },
    { action: "type", text: "hello" },
    { action: "press", text: "enter" },
  ];
  for (const outcome of ["unverified", "changed"])
    for (const step of steps) {
      const { task } = finishedWith(outcome, step);
      assert.throws(() => task.propose({ ...step }), { code: "repeat" });
      assert.throws(() => task.propose({ ...step, id: "fresh" }), {
        code: "repeat",
      });
      assert.equal(task.step, null);
    }
});

test("an interrupted step can't come back under a new id", () => {
  const task = at(S.EXECUTING);
  const step = { action: "type", text: "hi" };
  task.start(task.propose(step));
  task.to(S.PAUSED, "You took over.");
  task.to(S.PLANNING);
  assert.throws(() => task.propose({ ...step, id: "again" }), {
    code: "repeat",
  });
});

test("a verified or failed step may be repeated in an ordinary round", () => {
  for (const outcome of ["verified", "failed"]) {
    const { task } = finishedWith(outcome, { action: "press", text: "tab" });
    const id = task.propose({ action: "press", text: "tab" });
    task.start(id);
    assert.equal(task.step.id, id);
  }
});

test("coordinate jitter and annotations don't make a step new", () => {
  const near = [
    [{ x: 1.5 }, { x: 1 }],
    [
      { x: 100, y: 100 },
      { x: 125, y: 125 },
    ],
    [
      { x: 24, y: 500 },
      { x: 26, y: 500 },
    ],
    [
      { x: 49, y: 0 },
      { x: 51, y: 0 },
    ],
    [
      { x: 10, y: 10, w: 300, h: 40 },
      { x: 30, y: 5, w: 280, h: 60 },
    ],
  ];
  for (const [a, b] of near) {
    const { task } = finishedWith("unverified", { action: "click", ...a });
    assert.throws(() => task.propose({ action: "click", ...b }), {
      code: "repeat",
    });
    assert.throws(
      () => task.propose({ action: "click", ...b, effect: "none" }),
      { code: "repeat" },
    );
  }
  const { task } = finishedWith("changed", { action: "type", text: "hello" });
  assert.throws(
    () => task.propose({ action: "type", text: "hello", effect: "send" }),
    { code: "repeat" },
  );
  assert.ok(task.propose({ action: "type", text: "Hello" }));
});

test("a step far enough away is a different step", () => {
  const { task } = finishedWith("unverified", {
    action: "click",
    x: 100,
    y: 100,
  });
  assert.ok(task.propose({ action: "click", x: 200, y: 100 }));
  assert.ok(task.propose({ action: "click", x: 100, y: 160 }));
  // This used to assert that a double click on the same spot was allowed.
  // That pinned a way round D5 (second review, item 1b): the click family is
  // one step for matching, so it is now refused.
  assert.throws(
    () => task.propose({ action: "double_click", x: 100, y: 100 }),
    {
      code: "repeat",
    },
  );
  assert.ok(task.propose({ action: "double_click", x: 300, y: 300 }));
});

test("start refuses a step that matches an uncertain one", () => {
  const task = at(S.EXECUTING);
  const id = task.propose({ action: "click", x: 300, y: 300 });
  // A record the proposal didn't know about, as if written behind its back.
  const other = new Task({ objective: "x" });
  other.to(S.PLANNING).to(S.EXECUTING);
  const oid = other.propose({ action: "click", x: 301, y: 302 });
  other.start(oid);
  other.to(S.VERIFYING);
  task.steps.push(other.finish(oid, "unverified"));
  assert.throws(() => task.start(id), { code: "repeat" });
  assert.equal(task.step.started, false);
});

test("fingerprints match within 25 grid units on both axes", () => {
  const { same } = require("../app/task");
  for (let x = 0; x <= 1000; x += 7)
    for (const dx of [-25, -13, 0, 12, 25]) {
      const a = { action: "click", x, y: 500 };
      const b = { action: "click", x: x + dx, y: 500 + dx };
      assert.ok(same(a, b), `${x} ${dx}`);
      assert.ok(same(b, a), `${x} ${dx} reversed`);
    }
  assert.equal(
    same({ action: "click", x: 0, y: 0 }, { action: "click", x: 60, y: 0 }),
    false,
  );
  assert.equal(
    same({ action: "scroll", dy: 300 }, { action: "scroll", dy: 301 }),
    false,
  );
});

test("a replan is charged when it is proposed, and refused when none are left", () => {
  const { task, id: first } = finishedWith("failed", {
    action: "click",
    x: 1,
    y: 1,
  });
  assert.equal(task.replansLeft(first), 2);
  const second = task.propose(
    { action: "click", x: 500, y: 500, replanOf: first },
    { consequence: null },
  );
  assert.equal(task.replansLeft(first), 1);
  task.start(second);
  task.to(S.VERIFYING);
  task.finish(second, "failed");
  task.to(S.EXECUTING);
  const third = task.propose({
    action: "press",
    text: "tab",
    replanOf: second,
  });
  assert.equal(task.replansLeft(first), 0);
  task.start(third);
  task.to(S.VERIFYING);
  task.finish(third, "failed");
  task.to(S.PLANNING);
  assert.throws(
    () => task.propose({ action: "press", text: "enter", replanOf: third }),
    { code: "budget" },
  );
  assert.equal(task.step, null);
  assert.equal(task.replansLeft(first), 0);
});

test("a refused replan doesn't spend the budget", () => {
  const task = at(S.EXECUTING);
  const step = { action: "click", x: 9, y: 9 };
  const id = task.propose(step);
  task.start(id);
  task.to(S.VERIFYING);
  task.finish(id, "unverified");
  task.to(S.PLANNING);
  assert.throws(() => task.propose({ ...step, replanOf: id }), {
    code: "repeat",
  });
  assert.equal(task.replansLeft(id), 2);
});

test("no step is handed out once the rounds are spent", () => {
  const task = at(S.PLANNING);
  for (let i = 0; i < 20; i++) task.round();
  assert.throws(() => task.propose({ action: "scroll", dy: 100 }), {
    code: "budget",
  });
  assert.equal(task.step, null);
});

// Second independent review, item 1: ways round the uncertain-step check.
test("the click family is one step near the same place", () => {
  for (const first of ["click", "double_click", "right_click"])
    for (const next of ["click", "double_click", "right_click"]) {
      const { task } = finishedWith("unverified", {
        action: first,
        x: 500,
        y: 500,
      });
      assert.throws(() => task.propose({ action: next, x: 500, y: 500 }), {
        code: "repeat",
      });
      assert.throws(() => task.propose({ action: next, x: 510, y: 490 }), {
        code: "repeat",
      });
      assert.ok(task.propose({ action: next, x: 800, y: 500 }));
    }
});

test("a click with no place matches any uncertain click, after a move too", () => {
  const { task } = finishedWith("unverified", {
    action: "click",
    x: 500,
    y: 500,
  });
  // Moving there is no click, so it may run.
  const move = task.propose({ action: "move", x: 500, y: 500 });
  task.start(move);
  task.to(S.VERIFYING);
  task.finish(move, "verified");
  task.to(S.EXECUTING);
  for (const action of ["click", "double_click", "right_click"])
    assert.throws(() => task.propose({ action }), { code: "repeat" });
  assert.throws(() => task.propose({ action: "click", x: 500 }), {
    code: "repeat",
  });
  // An uncertain click with no place matches any click, wherever it is.
  const { task: other } = finishedWith("unverified", { action: "click" });
  assert.throws(() => other.propose({ action: "click", x: 10, y: 990 }), {
    code: "repeat",
  });
  assert.ok(other.propose({ action: "press", text: "tab" }));
});

test("a chord matches under any order or spelling of its modifiers", () => {
  const { task } = finishedWith("unverified", {
    action: "press",
    text: "ctrl+shift+s",
  });
  for (const text of [
    "shift+ctrl+s",
    "primary+shift+s",
    "Shift + Primary + S",
    "cmd+shift+s",
    "control+shift+s",
  ])
    assert.throws(
      () => task.propose({ action: "press", text }),
      {
        code: "repeat",
      },
      text,
    );
  assert.ok(task.propose({ action: "press", text: "ctrl+s" }));
  assert.ok(task.propose({ action: "press", text: "alt+shift+s" }));
  const { task: primary } = finishedWith("unverified", {
    action: "press",
    text: "primary+t",
  });
  for (const text of ["ctrl+t", "cmd+t"])
    assert.throws(() => primary.propose({ action: "press", text }), {
      code: "repeat",
    });
  // Typing is compared exactly: the canonical form is for chords only.
  const { task: typed } = finishedWith("unverified", {
    action: "type",
    text: "Ctrl+S",
  });
  assert.ok(typed.propose({ action: "type", text: "ctrl+s" }));
});

test("only the fields an action uses count", () => {
  const { same } = require("../app/task");
  // Not in the vocabulary, so they can't make a step new.
  for (const extra of [{ keys: "x" }, { dx: 400 }, { button: "right" }])
    assert.ok(
      same(
        { action: "click", x: 5, y: 5 },
        { action: "click", x: 5, y: 5, ...extra },
      ),
    );
  // A place on a typing step isn't used, so it can't make the step new.
  assert.ok(
    same(
      { action: "type", text: "hi" },
      { action: "type", text: "hi", x: 900, y: 900 },
    ),
  );
  assert.ok(
    same(
      { action: "press", text: "tab" },
      { action: "press", text: "tab", dy: 3 },
    ),
  );
  // Fields that are used still do.
  assert.equal(
    same({ action: "scroll", dy: 300 }, { action: "scroll", dy: -300 }),
    false,
  );
  assert.equal(
    same({ action: "record", seconds: 3 }, { action: "record", seconds: 5 }),
    false,
  );
  assert.equal(
    same(
      { action: "box", x: 0, y: 0, w: 100, h: 100 },
      { action: "box", x: 0, y: 0, w: 500, h: 100 },
    ),
    false,
  );
});

test("a step whose outcome was verified may still repeat, clicks included", () => {
  const { task } = finishedWith("verified", {
    action: "click",
    x: 500,
    y: 500,
  });
  const id = task.propose({ action: "double_click", x: 500, y: 500 });
  task.start(id);
  task.to(S.VERIFYING);
  task.finish(id, "verified");
  task.to(S.EXECUTING);
  assert.ok(task.propose({ action: "click" }));
});

// Item 2: a replan is a different approach.
test("a replan can't send the same input as any step of its chain", () => {
  const { task, id: first } = finishedWith("failed", {
    action: "type",
    text: "hello",
  });
  assert.throws(
    () => task.propose({ action: "type", text: "hello", replanOf: first }),
    { code: "repeat" },
  );
  assert.equal(task.replansLeft(first), 2);
  const second = task.propose(
    { action: "press", text: "ctrl+a", replanOf: first },
    { consequence: null },
  );
  task.start(second);
  task.to(S.VERIFYING);
  task.finish(second, "failed");
  task.to(S.EXECUTING);
  // Back to the first approach, two steps down the chain.
  assert.throws(
    () => task.propose({ action: "type", text: "hello", replanOf: second }),
    { code: "repeat" },
  );
  assert.throws(
    () =>
      task.propose({ action: "press", text: "primary+a", replanOf: second }),
    { code: "repeat" },
  );
  assert.equal(task.replansLeft(first), 1);
});

// Item 3: the proposer can't pick a chain with replans left.
test("a replan must replace the last unconfirmed step or its chain", () => {
  const task = at(S.EXECUTING);
  const run = (step, outcome) => {
    const id = task.propose(step, { consequence: null });
    task.start(id);
    task.to(S.VERIFYING);
    task.finish(id, outcome);
    task.to(S.EXECUTING);
    return id;
  };
  const verified = run({ action: "press", text: "tab" }, "verified");
  // Nothing unconfirmed yet: there is nothing to replace.
  assert.throws(
    () => task.propose({ action: "press", text: "enter", replanOf: verified }),
    { code: "replan" },
  );
  const b = run({ action: "scroll", dy: 100 }, "failed");
  const b1 = run({ action: "scroll", dy: 200, replanOf: b }, "failed");
  const b2 = run({ action: "scroll", dy: 300, replanOf: b1 }, "failed");
  assert.equal(task.replansLeft(b), 0);
  // Chain B is spent. Naming the earlier verified step would open a fresh
  // budget, so it is refused.
  assert.throws(
    () => task.propose({ action: "scroll", dy: 400, replanOf: verified }),
    { code: "replan" },
  );
  for (const id of [b, b1, b2])
    assert.throws(
      () => task.propose({ action: "scroll", dy: 400, replanOf: id }),
      { code: "budget" },
    );
  assert.equal(task.step, null);
});

test("an older chain can't be replanned once a later step is unconfirmed", () => {
  const task = at(S.EXECUTING);
  const run = (step, outcome) => {
    const id = task.propose(step, { consequence: null });
    task.start(id);
    task.to(S.VERIFYING);
    task.finish(id, outcome);
    task.to(S.EXECUTING);
    return id;
  };
  const a = run({ action: "scroll", dy: 100 }, "failed");
  run({ action: "scroll", dy: 200, replanOf: a }, "verified");
  const c = run({ action: "scroll", dy: -50 }, "failed");
  assert.throws(
    () => task.propose({ action: "scroll", dy: 700, replanOf: a }),
    { code: "replan" },
  );
  assert.ok(task.propose({ action: "scroll", dy: 700, replanOf: c }));
});

// Item 5: the frozen record holds nothing mutable.
test("a step record can't be changed, its match list included", () => {
  const { task } = finishedWith("unverified", {
    action: "click",
    x: 500,
    y: 500,
  });
  const record = task.steps[0];
  assert.ok(Object.isFrozen(record));
  assert.ok(Array.isArray(record.near));
  assert.ok(Object.isFrozen(record.near));
  assert.throws(() => record.near.push("x"), TypeError);
  assert.equal(Reflect.set(record.near, "length", 0), false);
  for (const value of Object.values(record))
    if (value && typeof value === "object") assert.ok(Object.isFrozen(value));
  assert.throws(() => task.propose({ action: "click", x: 500, y: 500 }), {
    code: "repeat",
  });
});
