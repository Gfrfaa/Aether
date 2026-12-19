const { limits, terminal, verdicts } = require("./task");

// What to do after a step, given what the verifier saw. Pure: it reads the
// task record and returns a decision; the caller changes the record. D5 is
// the rule: nothing is replayed, recovery starts from a fresh observation,
// and a costly step that may have happened is put to the person.
//
// Decisions: done, replan, ask, stop, fail. Each has a reason in plain words
// and the task state the caller should move to (null for done: the caller
// decides between the next step and COMPLETED).

// The cost() classes from controls/cost.js that can't be undone, plus the two
// readings that mean nobody knows: "unknown", and no reading at all.
const consequential = new Set([
  "pay",
  "delete",
  "run",
  "send",
  "move",
  "agree",
  "record",
  "unknown",
]);
function costly(consequence) {
  return consequence === undefined || consequential.has(consequence);
}

const status = {
  done: null,
  replan: "PLANNING",
  ask: "PAUSED",
  stop: "CANCELLED",
  fail: "FAILED",
};
function decision(action, reason) {
  return { action, reason, status: status[action] };
}

// Why a step most likely didn't do what was expected, for the person and the
// next plan.
function cause(verdict, why) {
  const detail = why ? ` ${why}` : "";
  if (verdict === "failed")
    return `The step ran but the expected result didn't happen.${detail}`;
  if (verdict === "changed")
    return `The screen changed, but SkyFall couldn't confirm the result.${detail}`;
  return `SkyFall couldn't confirm the result.${detail}`;
}

// `task` is a Task or its snapshot. `verdict` is { verdict, reason } from
// verify.js, or the bare word. `step` defaults to the last finished step.
function decide(
  task,
  verdict,
  { takeover = false, stopped = false, step } = {},
) {
  if (takeover)
    return decision("stop", "You took control, so SkyFall stopped.");
  if (stopped || task?.signal?.aborted)
    return decision("stop", "Stopped. Nothing else will run.");
  if (!task || terminal.has(task.status))
    return decision("stop", "This task has already ended.");
  const word = typeof verdict === "string" ? verdict : verdict?.verdict;
  const why = typeof verdict === "object" ? verdict?.reason : null;
  // A verdict nobody recognises proves nothing. Treat it as unconfirmed.
  const result = verdicts.includes(word) ? word : "unverified";
  if (result === "verified")
    return decision("done", why || "The expected result is there.");

  const last = step || task.step || task.steps?.at(-1);
  // Anything that might have paid, sent, deleted, moved, run or agreed is
  // never tried again by itself. A "failed" check on such a step is still
  // a step that ran, so it is put to the person too.
  if (!last || costly(last.consequence))
    return decision(
      "ask",
      `${cause(result, why)} This step could have had consequences, so check before SkyFall continues.`,
    );

  const rounds = task.budget?.rounds ?? task.rounds ?? 0;
  if (rounds <= 0)
    return decision(
      "fail",
      `SkyFall used all ${limits.rounds} reasoning rounds for this task. ${cause(result, why)}`,
    );
  const replans =
    typeof task.replansLeft === "function"
      ? task.replansLeft(last.id)
      : (task.budget?.replans ?? 0);
  if (replans <= 0)
    return decision(
      "fail",
      `SkyFall tried ${limits.replans} other ways for this step. ${cause(result, why)}`,
    );
  return decision("replan", cause(result, why));
}

// Whether a step proposed during recovery may run. It must be a different
// approach: a step that would send the same input as one that already ran
// (whatever its outcome) is refused, and so is an id that already ran.
function allow(task, step) {
  if (!task || terminal.has(task.status))
    return { ok: false, reason: "This task has already ended." };
  if (!step || typeof step.action !== "string")
    return { ok: false, reason: "The proposed step has no action." };
  if (
    step.id &&
    (task.steps.some((done) => done.id === step.id) ||
      task.prints?.has(step.id))
  )
    return {
      ok: false,
      reason: task.uncertain?.(step.id)
        ? "That step may already have happened, so it won't run again."
        : "That step has already run.",
    };
  if (task.ran(step))
    return {
      ok: false,
      reason:
        "That is the same step that already ran. SkyFall doesn't repeat input.",
    };
  if (task.rounds <= 0)
    return { ok: false, reason: "No reasoning rounds are left." };
  return { ok: true, reason: null };
}

module.exports = { allow, consequential, costly, decide };
