const { limits, states, terminal, verdicts } = require("./task");

// What to do after a step, given what the verifier saw. Pure: it reads the
// task record and returns a decision; the caller changes the record. D5 is
// the rule: nothing is replayed, recovery starts from a fresh observation,
// and a step that may have happened is never guessed at.
//
// Decisions, each with a reason in plain words and the task state the caller
// should move to:
//   done      the expected result is there (null: the caller decides between
//             the next step and COMPLETED).
//   continue  a harmless step changed the screen and nothing contradicts it,
//             or a harmless step that sends no input simply couldn't be
//             checked: go on to the next step without replanning (null, like
//             done) and without spending a replan or a round. The screen
//             changed, or nothing says it went wrong, so the step is not
//             treated as failed: task.js lets an ordinary round follow it
//             with a similar step, but allow() still refuses its repeat
//             during recovery, and task.js still refuses another open of the
//             same app after an uncertain open.
//   replan    plan a different approach (PLANNING). It names the step it
//             replaces and goes through permissions and allow() again. Only
//             a "failed" verdict (the step was checked and the expected
//             result isn't there) and a harmless click after which nothing
//             changed (`missed`, see task.js) lead here.
//   ask       put it to the person (PAUSED).
//   stop      takeover, Stop, or the task already ended (CANCELLED).
//   fail      the budget is spent (FAILED).
//
// Rule order, first match wins:
//   1. takeover or stop                      -> stop
//   2. the task has ended                    -> stop
//   3. verified                              -> done
//   4. no step to judge (or an unknown id)   -> ask
//   5. costly step, anything not verified    -> ask
//   6. harmless, changed                     -> continue
//   7. harmless, unverified input            -> ask (never guess after an
//                                               uncertain click or key; the
//                                               task refuses all further
//                                               input, see task.js), but a
//                                               missed click goes to 10
//   8. harmless non-input, unverified        -> continue (Aether couldn't
//                                               check it, which is not a
//                                               failure: in text-only mode
//                                               there is no screenshot)
//   9. harmless non-input, failed, but the   -> continue (a "failed" from
//      caller says `checkable: false`           stale facts proves nothing)
//  10. no rounds left                        -> fail
//  11. no replans left for the step's chain  -> fail
//  12. harmless, failed                      -> replan
//
// An unrecognised verdict proves nothing and is read as "unverified".
//
// `checkable` (third argument, default true): the caller sets it to false
// when it knows no observation was possible after the step (no screenshot,
// no readable field, nothing to compare). Then a harmless non-input step
// never yields replan, even if a verifier returned "failed" from facts left
// over from before the step. It changes nothing for input or costly steps.

// The cost() classes from controls/cost.js that can't be undone, plus the two
// readings that mean nobody knows. Kept for reference and tests: costly() is
// an allow-list and doesn't depend on this.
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
// Only null, "checked and harmless", is harmless. undefined (nobody checked),
// "unknown" and any other word are costly.
function costly(consequence) {
  return consequence !== null;
}

// Actions that don't press, click or type. An unconfirmed one of these can be
// replanned; any other action, including one not listed, counts as input.
const nonInput = new Set([
  "open",
  "move",
  "scroll",
  "label",
  "box",
  "line",
  "copy_region",
  "wait",
]);

const status = {
  done: null,
  continue: null,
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
    return `The screen changed, but Aether couldn't confirm the result.${detail}`;
  return `Aether couldn't confirm the result.${detail}`;
}

// The step a verdict is about: the one named (an id, or a step with an id),
// else the last finished step. Never a step that was only proposed unless it
// is named. Null when there is none or the id is unknown.
function judged(task, step) {
  const steps = Array.isArray(task.steps) ? task.steps : [];
  if (step === undefined || step === null) return steps.at(-1) ?? null;
  const id = typeof step === "string" ? step : step?.id;
  if (typeof id !== "string" || !id) return null;
  const known =
    steps.find((done) => done.id === id) ??
    (task.step?.id === id ? task.step : null);
  // The record wins: a step object passed in can't make a recorded step
  // look harmless.
  return known;
}

// `task` is a Task or its snapshot. `verdict` is { verdict, reason } from
// verify.js, or the bare word. `step` is the step (or its id) the verdict is
// about; it defaults to the last finished step.
function decide(
  task,
  verdict,
  { takeover = false, stopped = false, step, checkable = true } = {},
) {
  if (takeover) return decision("stop", "You took control, so Aether stopped.");
  if (stopped || task?.signal?.aborted)
    return decision("stop", "Stopped. Nothing else will run.");
  if (!task || terminal.has(task.status))
    return decision("stop", "This task has already ended.");
  const word = typeof verdict === "string" ? verdict : verdict?.verdict;
  const why = typeof verdict === "object" ? verdict?.reason : null;
  const result = verdicts.includes(word) ? word : "unverified";
  if (result === "verified")
    return decision("done", why || "The expected result is there.");

  const last = judged(task, step);
  // Anything that might have paid, sent, deleted, moved, run or agreed is
  // never tried again by itself. A "failed" check on such a step is still
  // a step that ran, so it is put to the person too.
  if (!last || costly(last.consequence))
    return decision(
      "ask",
      `${cause(result, why)} This step could have had consequences, so check before Aether continues.`,
    );
  if (result === "changed")
    return decision(
      "continue",
      `The screen changed, but Aether couldn't check the result. Nothing shows it went wrong, so it goes on.${why ? ` ${why}` : ""}`,
    );
  const missed = result === "unverified" && last.missed === true;
  if (result === "unverified" && !missed && !nonInput.has(last.action))
    return decision(
      "ask",
      `${cause(result, why)} Aether won't guess whether the input went through, so check before it continues.`,
    );
  if (
    nonInput.has(last.action) &&
    (result === "unverified" || checkable === false)
  )
    return decision(
      "continue",
      `Aether couldn't check this step, and nothing shows it went wrong, so it goes on.${why ? ` ${why}` : ""}`,
    );

  const rounds = task.budget?.rounds ?? task.rounds ?? 0;
  if (rounds <= 0)
    return decision(
      "fail",
      `Aether used all ${limits.rounds} reasoning rounds for this task. ${cause(result, why)}`,
    );
  let replans = 0;
  try {
    replans =
      typeof task.replansLeft === "function"
        ? task.replansLeft(last.id)
        : (task.budget?.replans ?? 0);
  } catch {
    return decision(
      "ask",
      `${cause(result, why)} Aether can't tell which step this was, so check before it continues.`,
    );
  }
  if (replans <= 0)
    return decision(
      "fail",
      `Aether tried ${limits.replans} other ways for this step. ${cause(result, why)}`,
    );
  return decision(
    "replan",
    missed
      ? "The click went out, but nothing on the screen changed."
      : cause(result, why),
  );
}

// Whether a step proposed during recovery may run. This is the stricter gate:
// a step that would send the same input as one that already ran (whatever
// its outcome, positions compared the way task.js does) is refused, and so is
// an id that already ran. Whatever task.js refuses because of an uncertain
// step (any input after an uncertain input, the same app after an uncertain
// open) is refused here too. During recovery, or after a step that wasn't
// verified, the step must name the one it replaces (`replanOf`): the last
// finished step that wasn't verified, or a step of its chain, never anything
// else. That chain must have a replan left. Takes a Task, not a snapshot.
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
        "That is the same step that already ran. Aether doesn't repeat input.",
    };
  const blocked =
    typeof task.blocked === "function" ? task.blocked(step) : null;
  if (blocked) return { ok: false, reason: blocked };
  if (task.rounds <= 0)
    return { ok: false, reason: "No reasoning rounds are left." };
  const last = task.steps.at(-1);
  if (step.replanOf == null) {
    if (
      task.status === states.RECOVERING ||
      (last && last.outcome !== "verified")
    )
      return {
        ok: false,
        reason: "A different approach has to say which step it replaces.",
      };
    return { ok: true, reason: null };
  }
  // The chain is the last unconfirmed step's, not the proposer's choice: a
  // replan that names an earlier verified step or an older chain would get a
  // fresh budget.
  const refused =
    typeof task.replanRefusal === "function"
      ? task.replanRefusal(step.replanOf)
      : { reason: "Aether can't tell which step this replaces." };
  if (refused) return { ok: false, reason: refused.reason };
  let left = 0;
  try {
    left = task.replansLeft(step.replanOf);
  } catch {
    return { ok: false, reason: "No step has that id." };
  }
  if (left <= 0)
    return {
      ok: false,
      reason: `Aether already tried ${limits.replans} other ways. No replans are left for this step.`,
    };
  return { ok: true, reason: null };
}

module.exports = { allow, consequential, costly, decide, nonInput };
