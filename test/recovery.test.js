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
  // Review fix 5: "changed" on a harmless step now continues, and an
  // unverified click asks. Fourth review (D5): an unverified non-input step
  // continues too, so only "failed" is replanned.
  for (const step of [
    undefined,
    { action: "wait" },
    { action: "open", text: "notes" },
  ]) {
    const { task } = step ? finished("failed", null, step) : finished("failed");
    const next = decide(task, { verdict: "failed" });
    assert.equal(next.action, "replan", step?.action);
    assert.equal(next.status, "PLANNING");
    assert.match(next.reason, /expected result didn't happen/);
  }
});

test("an unknown verdict proves nothing and is treated as unconfirmed", () => {
  // A non-input step, since an unverified click now asks (review fix 5).
  // Fourth review (D5): an unconfirmed non-input step continues; an
  // unconfirmed input step asks.
  const harmless = finished("unverified", null, { action: "wait" }).task;
  assert.equal(decide(harmless, { verdict: "ok" }).action, "continue");
  assert.equal(decide(harmless, undefined).action, "continue");
  const input = finished("unverified", null, { action: "click", x: 4, y: 4 });
  assert.equal(decide(input.task, { verdict: "ok" }).action, "ask");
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
  // A replan is a different approach: (2, 2) is the same input as (1, 1)
  // and is now refused (second review, item 2), so this one is elsewhere.
  const second = task.propose(
    { action: "click", x: 500, y: 500, replanOf: id },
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
  // Review fix 3: the proposed step isn't judged, the finished one is.
  assert.equal(decide(unchecked, "failed").action, "replan");
  const blind = finished("failed", undefined).task;
  const blindSnap = JSON.parse(JSON.stringify(blind.snapshot()));
  assert.equal(blindSnap.steps.at(-1).consequence, "unknown");
  assert.equal(decide(blindSnap, "failed").action, "ask");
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
  // Review fix 4: after a failed step a recovery step names what it replaces.
  const { task, id } = finished("failed", null, step);
  assert.deepEqual(
    allow(task, { action: "type", text: "hello world", replanOf: id }),
    { ok: true, reason: null },
  );
  assert.ok(allow(task, { action: "click", x: 1, y: 1, replanOf: id }).ok);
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

// Review fixes (Phase 1B-3).

test("costly is an allow-list: only a checked, harmless step is harmless", () => {
  assert.equal(costly(null), false);
  for (const value of [undefined, "unknown", "none", "harmless", "", "x", 0])
    assert.ok(costly(value), String(value));
});

test("decide judges the finished step, not one proposed after it", () => {
  const { task } = finished("failed");
  task.to(S.PLANNING);
  task.propose({ action: "click", x: 700, y: 700 }, { consequence: "pay" });
  assert.equal(decide(task, "failed").action, "replan");
  const snap = JSON.parse(JSON.stringify(task.snapshot()));
  assert.equal(decide(snap, "failed").action, "replan");

  const risky = finished("failed", "send").task;
  risky.to(S.PLANNING);
  risky.propose({ action: "scroll", dy: 100 }, { consequence: null });
  assert.equal(decide(risky, "failed").action, "ask");
});

test("decide judges an explicit step or id, and asks for an unknown id", () => {
  const { task, id } = finished("failed", "delete");
  assert.equal(decide(task, "failed", { step: id }).action, "ask");
  // The record wins over a step object that claims to be harmless.
  assert.equal(
    decide(task, "failed", { step: { id, consequence: null } }).action,
    "ask",
  );
  assert.equal(
    decide(task, "failed", { step: { consequence: null } }).action,
    "ask",
  );
  const plain = finished("failed");
  assert.equal(
    decide(plain.task, "failed", { step: plain.id }).action,
    "replan",
  );
  assert.equal(decide(task, "failed", { step: "nope" }).action, "ask");
  assert.equal(
    decide(task, "failed", { step: { id: "nope", consequence: null } }).action,
    "ask",
  );
  const snap = JSON.parse(JSON.stringify(task.snapshot()));
  assert.equal(decide(snap, "failed", { step: "nope" }).action, "ask");
});

test("a harmless step whose screen changed continues without a replan", () => {
  for (const step of [
    { action: "click", x: 3, y: 3 },
    { action: "type", text: "hi" },
    { action: "wait" },
  ]) {
    const { task } = finished("changed", null, step);
    const next = decide(task, { verdict: "changed", reason: "Pixels moved." });
    assert.equal(next.action, "continue", step.action);
    assert.equal(next.status, null);
    assert.match(next.reason, /Pixels moved\./);
    // This used to assert the step stays uncertain. "changed" isn't
    // uncertain any more (third review, lead's decision on D5), but a
    // recovery step still can't repeat it.
    assert.equal(task.steps.at(-1).uncertain, false);
    assert.equal(allow(task, { ...step }).ok, false, step.action);
  }
});

test("an unconfirmed harmless input asks; an unconfirmed non-input continues", () => {
  for (const step of [
    { action: "click", x: 3, y: 3 },
    { action: "double_click", x: 3, y: 3 },
    { action: "right_click", x: 3, y: 3 },
    { action: "type", text: "hi" },
    { action: "press", text: "enter" },
  ]) {
    const { task } = finished("unverified", null, step);
    const next = decide(task, "unverified");
    assert.equal(next.action, "ask", step.action);
    assert.equal(next.status, "PAUSED");
  }
  for (const step of [
    { action: "wait" },
    { action: "label", text: "Save" },
    { action: "open", text: "notes" },
  ]) {
    // Fourth review (D5): SkyFall couldn't check it, which isn't a failure.
    const { task } = finished("unverified", null, step);
    const next = decide(task, "unverified");
    assert.equal(next.action, "continue", step.action);
    assert.equal(next.status, null);
    assert.match(next.reason, /couldn't check/);
  }
});

test("costly and not verified always asks, even when the screen changed", () => {
  for (const verdict of ["changed", "unverified", "failed"]) {
    const { task } = finished(verdict, "pay", { action: "wait" });
    assert.equal(decide(task, verdict).action, "ask", verdict);
  }
});

function recovering(
  verdict = "failed",
  step = { action: "click", x: 1, y: 1 },
) {
  const { task, id } = finished(verdict, null, step);
  task.to(S.RECOVERING);
  return { task, id };
}

test("allow refuses a recovery step that doesn't say what it replaces", () => {
  const { task, id } = recovering();
  const answer = allow(task, { action: "press", text: "tab" });
  assert.equal(answer.ok, false);
  assert.match(answer.reason, /replaces/);
  assert.ok(allow(task, { action: "press", text: "tab", replanOf: id }).ok);
  // Also after a verdict that wasn't verified, once back in PLANNING.
  task.to(S.PLANNING);
  assert.equal(allow(task, { action: "press", text: "tab" }).ok, false);
  // After a verified step an ordinary next step needs no replanOf.
  const sure = finished("verified").task;
  sure.to(S.PLANNING);
  assert.ok(allow(sure, { action: "press", text: "tab" }).ok);
});

test("allow refuses a replan once the chain's budget is spent", () => {
  const { task, id } = recovering();
  task.to(S.PLANNING);
  task.replan(id);
  task.replan(id);
  const answer = allow(task, { action: "press", text: "tab", replanOf: id });
  assert.equal(answer.ok, false);
  assert.match(answer.reason, /replans/);
  assert.equal(
    allow(task, { action: "press", text: "tab", replanOf: "nope" }).ok,
    false,
  );
});

test("allow refuses near-identical input and annotations", () => {
  const { task, id } = recovering("failed", {
    action: "click",
    x: 100,
    y: 100,
  });
  for (const step of [
    { action: "click", x: 101.5, y: 99, replanOf: id },
    { action: "click", x: 120, y: 120, effect: "none", replanOf: id },
  ])
    assert.match(allow(task, step).reason, /doesn't repeat input/);
  assert.ok(allow(task, { action: "click", x: 300, y: 100, replanOf: id }).ok);
});

// Second independent review, item 3: the proposer can't pick the chain.
function settled(task, step, outcome) {
  const id = task.propose(step, { consequence: null });
  task.start(id);
  task.to(S.VERIFYING);
  task.finish(id, outcome);
  task.to(S.EXECUTING);
  return id;
}

test("allow refuses a replan that names an earlier verified step", () => {
  const task = new Task({ objective: "Find the setting" });
  task.to(S.PLANNING).to(S.EXECUTING);
  const verified = settled(task, { action: "press", text: "tab" }, "verified");
  const b = settled(task, { action: "scroll", dy: 100 }, "failed");
  const b1 = settled(
    task,
    { action: "scroll", dy: 200, replanOf: b },
    "failed",
  );
  settled(task, { action: "scroll", dy: 300, replanOf: b1 }, "failed");
  task.to(S.VERIFYING).to(S.RECOVERING);
  const sneaky = allow(task, { action: "scroll", dy: 400, replanOf: verified });
  assert.equal(sneaky.ok, false);
  assert.match(sneaky.reason, /last step that wasn't confirmed/);
  const spent = allow(task, { action: "scroll", dy: 400, replanOf: b1 });
  assert.equal(spent.ok, false);
  assert.match(spent.reason, /replans/);
});

test("allow refuses a replan of an older chain, and of a step not finished", () => {
  const task = new Task({ objective: "Find the setting" });
  task.to(S.PLANNING).to(S.EXECUTING);
  const a = settled(task, { action: "scroll", dy: 100 }, "failed");
  settled(task, { action: "scroll", dy: 200, replanOf: a }, "verified");
  const c = settled(task, { action: "scroll", dy: -50 }, "unverified");
  assert.equal(
    allow(task, { action: "scroll", dy: 700, replanOf: a }).ok,
    false,
  );
  assert.ok(allow(task, { action: "scroll", dy: 700, replanOf: c }).ok);
  const pending = task.propose({ action: "press", text: "tab", replanOf: c });
  assert.equal(
    allow(task, { action: "press", text: "enter", replanOf: pending }).ok,
    false,
  );
});

// Third independent review: allow() refuses what task.js would refuse after
// an uncertain input, with the same plain reason.
test("allow refuses any input after an uncertain input, and allows the rest", () => {
  const { task, id } = finished("unverified", null, {
    action: "press",
    text: "enter",
  });
  for (const step of [
    { action: "type", text: "\n", replanOf: id },
    { action: "click", x: 900, y: 100, replanOf: id },
    { action: "press", text: "tab", replanOf: id },
  ]) {
    const verdict = allow(task, step);
    assert.equal(verdict.ok, false, step.action);
    assert.match(verdict.reason, /won't send more input/);
  }
  assert.equal(allow(task, { action: "wait", replanOf: id }).ok, true);
  assert.equal(decide(task, "unverified").action, "ask");
});

test("allow refuses an uncertain open's app under another name", () => {
  const { task, id } = finished("unverified", null, {
    action: "open",
    text: "chrome",
  });
  const verdict = allow(task, {
    action: "open",
    text: "Google Chrome",
    replanOf: id,
  });
  assert.equal(verdict.ok, false);
  assert.equal(
    allow(task, { action: "open", text: "notepad", replanOf: id }).ok,
    true,
  );
});

// Fourth independent review: a harmless step that simply couldn't be checked
// isn't a failure.

test("text-only mode: three unconfirmed opens continue and spend no replan", () => {
  const task = new Task({ objective: "Open three apps" });
  task.to(S.PLANNING).to(S.EXECUTING);
  for (const app of ["notepad", "calculator", "paint"]) {
    const id = task.propose(
      { action: "open", text: app },
      { consequence: null },
    );
    task.start(id);
    task.to(S.VERIFYING);
    task.finish(id, "unverified", "No screenshot in text-only mode.");
    const before = { rounds: task.rounds, replans: task.replansLeft(id) };
    const next = decide(task, {
      verdict: "unverified",
      reason: "No screenshot in text-only mode.",
    });
    assert.equal(next.action, "continue", app);
    assert.equal(next.status, null);
    assert.match(next.reason, /couldn't check/);
    assert.doesNotMatch(next.reason, /didn't work/);
    assert.equal(task.rounds, before.rounds);
    assert.equal(task.replansLeft(id), before.replans);
    task.to(S.EXECUTING);
  }
  assert.notEqual(task.status, S.FAILED);
});

test("every harmless non-input step continues when unverified or changed", () => {
  for (const action of [
    "open",
    "move",
    "scroll",
    "label",
    "box",
    "line",
    "copy_region",
    "wait",
  ])
    for (const verdict of ["unverified", "changed"]) {
      const step = { action, text: "x", x: 5, y: 5, dy: 10 };
      const { task } = finished(verdict, null, step);
      const next = decide(task, verdict);
      assert.equal(next.action, "continue", `${action} ${verdict}`);
      assert.match(next.reason, /couldn't check/);
    }
});

test("an unconfirmed non-input step continues even with no budget left", () => {
  const { task } = finished("unverified", null, { action: "scroll", dy: 10 });
  for (let i = 0; i < 20; i++) task.round();
  assert.equal(decide(task, "unverified").action, "continue");
  assert.equal(decide(task, "failed").action, "fail");
});

test("checkable: false turns a stale failed into continue for non-input only", () => {
  const open = finished("failed", null, { action: "open", text: "notes" });
  assert.equal(decide(open.task, "failed").action, "replan");
  const next = decide(open.task, "failed", { checkable: false });
  assert.equal(next.action, "continue");
  assert.match(next.reason, /couldn't check/);
  // Input steps and costly steps are unchanged by it.
  const click = finished("failed", null, { action: "click", x: 2, y: 2 });
  assert.equal(
    decide(click.task, "failed", { checkable: false }).action,
    "replan",
  );
  assert.equal(
    decide(click.task, "unverified", { checkable: false }).action,
    "ask",
  );
  const paid = finished("failed", "pay", { action: "wait" });
  assert.equal(decide(paid.task, "failed", { checkable: false }).action, "ask");
  // Takeover and verified still win.
  assert.equal(
    decide(open.task, "failed", { checkable: false, takeover: true }).action,
    "stop",
  );
  assert.equal(
    decide(open.task, "verified", { checkable: false }).action,
    "done",
  );
});
