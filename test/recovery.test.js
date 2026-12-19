const test = require("node:test");
const assert = require("node:assert/strict");
const { Task, states } = require("../app/task");
const { allow, consequential, costly, decide } = require("../app/recovery");

const S = states;

// A task in VERIFYING whose last step ran with `consequence`. Passing
// undefined on purpose means "nobody checked", so it isn't a default here.
function ran(step, ...rest) {
  const consequence = rest.length ? rest[0] : null;
  const task = new Task({ objective: "Open the menu" });
  task.to(S.PLANNING).to(S.EXECUTING);
  const id = task.propose(step || { action: "click", x: 1, y: 1 }, {
    consequence,
  });
  task.start(id);
  task.to(S.VERIFYING);
  return { task, id };
}
function finished(verdict, ...rest) {
  const [consequence, step] = rest;
  const { task, id } = rest.length ? ran(step, consequence) : ran();
  task.finish(id, verdict, "seen");
  return { task, id };
}

test("the consequential classes are cost()'s six plus record and unknown", () => {
  for (const kind of ["pay", "delete", "send", "move", "run", "agree"])
    assert.ok(consequential.has(kind), kind);
  assert.ok(costly("record"));
  assert.ok(costly("unknown"));
  assert.ok(costly(undefined), "nobody checked");
  assert.equal(costly(null), false);
});

test("takeover and stop return stop at once, whatever the verdict", () => {
  for (const verdict of ["verified", "failed", "unverified", "changed"]) {
    const { task } = finished(verdict);
    const took = decide(task, { verdict }, { takeover: true });
    assert.equal(took.action, "stop");
    assert.equal(took.status, "CANCELLED");
    assert.match(took.reason, /took control/);
    assert.equal(decide(task, verdict, { stopped: true }).action, "stop");
  }
});

test("a cancelled or ended task returns stop", () => {
  const { task } = finished("failed");
  task.cancel();
  assert.equal(decide(task, "failed").action, "stop");
  assert.equal(decide(null, "failed").action, "stop");
  const done = new Task({ objective: "x" });
  done.to(S.PLANNING).to(S.COMPLETED);
  assert.equal(decide(done, "failed").action, "stop");
});

test("verified means done, without acting", () => {
  for (const consequence of [null, "pay", undefined]) {
    const { task } = finished("verified", consequence);
    const next = decide(task, {
      verdict: "verified",
      reason: "Notepad is in front.",
    });
    assert.deepEqual(next, {
      action: "done",
      reason: "Notepad is in front.",
      status: null,
    });
  }
});

test("a consequential step that may have happened is never retried: ask", () => {
  for (const kind of [...consequential, undefined])
    for (const verdict of ["unverified", "changed", "failed"]) {
      const { task } = finished(verdict, kind);
      const next = decide(task, {
        verdict,
        reason: "The field can't be read.",
      });
      assert.equal(next.action, "ask", `${kind} ${verdict}`);
      assert.equal(next.status, "PAUSED");
      assert.match(next.reason, /check before SkyFall continues/);
      assert.match(next.reason, /The field can't be read\./);
    }
});

test("an interrupted consequential step asks", () => {
  const { task } = ran({ action: "click", x: 9, y: 9 }, "send");
  task.to(S.PAUSED, "You took over.");
  assert.equal(task.steps.at(-1).outcome, "interrupted");
  assert.equal(decide(task, "unverified").action, "ask");
});

test("a harmless step that didn't work is replanned with a likely cause", () => {
  const cases = {
    failed: /expected result didn't happen/,
    unverified: /couldn't confirm/,
    changed: /screen changed/,
  };
  for (const [verdict, reason] of Object.entries(cases)) {
    const { task } = finished(verdict);
    const next = decide(task, { verdict });
    assert.equal(next.action, "replan", verdict);
    assert.equal(next.status, "PLANNING");
    assert.match(next.reason, reason);
  }
});

test("an unknown verdict proves nothing and is treated as unconfirmed", () => {
  const harmless = finished("unverified").task;
  assert.equal(decide(harmless, { verdict: "ok" }).action, "replan");
  assert.equal(decide(harmless, undefined).action, "replan");
  const costlyTask = finished("unverified", "pay").task;
  assert.equal(decide(costlyTask, "looks fine").action, "ask");
});

test("no step on record asks instead of guessing", () => {
  const task = new Task({ objective: "x" });
  task.to(S.PLANNING);
  assert.equal(decide(task, "failed").action, "ask");
});

test("two replans per step, then fail", () => {
  const { task, id } = finished("failed");
  assert.equal(decide(task, "failed").action, "replan");
  task.to(S.RECOVERING);
  // Proposing the replan below spends it (task.js review fix 4), so no
  // separate task.replan(id) here any more.
  task.to(S.PLANNING).to(S.EXECUTING);
  const second = task.propose(
    { action: "click", x: 2, y: 2, replanOf: id },
    { consequence: null },
  );
  task.start(second);
  task.to(S.VERIFYING);
  task.finish(second, "failed");
  assert.equal(decide(task, "failed").action, "replan");
  assert.ok(task.replan(second));
  const next = decide(task, "failed");
  assert.equal(next.action, "fail");
  assert.equal(next.status, "FAILED");
  assert.match(next.reason, /tried 2 other ways/);
});

test("twenty rounds per task, then fail", () => {
  const { task } = finished("failed");
  for (let i = 0; i < 20; i++) task.round();
  const next = decide(task, "failed");
  assert.equal(next.action, "fail");
  assert.match(next.reason, /all 20 reasoning rounds/);
});

test("budgets don't turn a consequential ask into a fail", () => {
  const { task } = finished("unverified", "delete");
  for (let i = 0; i < 20; i++) task.round();
  assert.equal(decide(task, "unverified").action, "ask");
});

test("works on a snapshot too", () => {
  const { task } = finished("failed");
  const snap = JSON.parse(JSON.stringify(task.snapshot()));
  assert.equal(decide(snap, "failed").action, "replan");
  const risky = finished("failed").task;
  risky.propose({ action: "click", x: 7, y: 7 });
  const unchecked = JSON.parse(JSON.stringify(risky.snapshot()));
  assert.equal(unchecked.step.consequence, "unknown");
  assert.equal(decide(unchecked, "failed").action, "ask");
  const spent = { ...snap, budget: { replans: 0, rounds: 5 } };
  assert.equal(decide(spent, "failed").action, "fail");
});

test("duplicate prevention: the same input is refused whatever its outcome", () => {
  const step = { action: "type", text: "hello" };
  for (const verdict of ["verified", "unverified", "changed", "failed"]) {
    const { task } = finished(verdict, null, step);
    const answer = allow(task, { ...step, id: "new", expected: "other words" });
    assert.equal(answer.ok, false, verdict);
    assert.match(answer.reason, /doesn't repeat input/);
  }
  const { task } = finished("failed", null, step);
  assert.deepEqual(allow(task, { action: "type", text: "hello world" }), {
    ok: true,
    reason: null,
  });
  assert.ok(allow(task, { action: "click", x: 1, y: 1 }).ok);
});

test("a step id that already ran is refused, and says so when uncertain", () => {
  const { task, id } = finished("unverified");
  const answer = allow(task, { id, action: "press", text: "enter" });
  assert.equal(answer.ok, false);
  assert.match(answer.reason, /may already have happened/);
  const sure = finished("failed");
  assert.match(
    allow(sure.task, { id: sure.id, action: "scroll" }).reason,
    /already run/,
  );
});

test("a running step that was started counts as run", () => {
  const { task } = ran({ action: "press", text: "enter" }, null);
  assert.equal(allow(task, { action: "press", text: "enter" }).ok, false);
});

test("allow refuses ended tasks, empty steps and spent rounds", () => {
  const { task } = finished("failed");
  assert.equal(allow(task, {}).ok, false);
  assert.equal(allow(task, null).ok, false);
  for (let i = 0; i < 20; i++) task.round();
  assert.match(allow(task, { action: "scroll" }).reason, /rounds/);
  task.cancel();
  assert.match(allow(task, { action: "scroll" }).reason, /ended/);
  assert.equal(allow(null, { action: "scroll" }).ok, false);
});

test("decide doesn't change the task", () => {
  const { task } = finished("failed");
  const before = JSON.stringify(task.snapshot());
  decide(task, "failed");
  decide(task, "unverified", { takeover: true });
  allow(task, { action: "click", x: 1, y: 1 });
  assert.equal(JSON.stringify(task.snapshot()), before);
});
