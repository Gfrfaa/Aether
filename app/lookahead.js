// Think ahead while acting (D19, R9). Pure: no timers, no I/O, no model.
//
// While the hands run a batch, the client may ask Claude for a DRAFT of the
// next batch, assuming every step of the current one does what it expects.
// A draft is only data. It is used only when:
//   - every step of the batch was verified by Aether itself, nothing
//     unexpected happened, and recovery let the task go on (not ask,
//     replan, stop or fail);
//   - the window in front now is the one that was in front when the batch
//     was judged (the state the draft assumed is still the state);
//   - nothing cancelled, paused or redirected the task meanwhile.
// Otherwise it is thrown away and Claude plans from a fresh observation.
// A used draft is NOT run here: it goes back through validate(), the
// registry, the tiers and the approval review exactly like a new plan, and
// never counts as a replan (D5).
//
// What is kept: per kind of task, how many drafts were used and thrown
// away, and the gap between batches with and without a draft (durations
// only). Never a step's text, a window title or anything from the screen.
const { createHash } = require("node:crypto");

// Look-ahead goes off for a kind once more than half its drafts were thrown
// away, after at least this many drafts.
const minSamples = 4;
const kindPattern = /^[a-z]{1,12}$/;

// The kind of task, from the batch's first action only ("open", "click").
function kindOf(steps) {
  const action = Array.isArray(steps) ? steps[0]?.action : undefined;
  return typeof action === "string" && kindPattern.test(action)
    ? action
    : "other";
}

// A digest of the batch the draft assumed would succeed.
function batchKey(steps) {
  return createHash("sha256")
    .update(JSON.stringify(Array.isArray(steps) ? steps : []))
    .digest("hex");
}

// Why a draft can't be used, or null when it can. Reasons are fixed codes.
//   draft      { key, generation }
//   actual     { key, generation, decision, stateAtJudge, stateNow }
function whyNot(draft, actual) {
  if (!draft || !actual) return "missing";
  if (draft.generation !== actual.generation) return "changed";
  if (draft.key !== actual.key) return "changed";
  const decision = actual.decision || {};
  // "done" reaches here only when the step was done but Claude gave no
  // final answer, so the task goes on like "continue".
  if (!["continue", "done"].includes(decision.action)) return "decision";
  if (decision.checked !== true) return "unverified";
  const before = actual.stateAtJudge;
  const now = actual.stateNow;
  if (typeof before !== "string" || !before || before !== now) return "screen";
  return null;
}

function createLookAhead({ min = minSamples } = {}) {
  const kinds = new Map();
  const entry = (kind) => {
    const name = kindPattern.test(kind) ? kind : "other";
    if (!kinds.has(name)) kinds.set(name, { used: 0, discarded: 0 });
    return kinds.get(name);
  };
  return {
    // Whether a draft may be asked for this kind of task right now.
    allowed(kind) {
      const { used, discarded } = entry(kind);
      const total = used + discarded;
      return total < min || discarded * 2 <= total;
    },
    record(kind, used) {
      const counts = entry(kind);
      if (used === true) counts.used++;
      else counts.discarded++;
    },
    // Counts only, per kind.
    stats() {
      return Object.fromEntries(
        [...kinds].map(([name, counts]) => [name, { ...counts }]),
      );
    },
  };
}

module.exports = { batchKey, createLookAhead, kindOf, minSamples, whyNot };
