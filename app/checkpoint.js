const { limits } = require("./task");

// Checkpoints (P4b): a task kept up to its last verified step, so it can be
// paused and carried on, even after SkyFall restarts. Only the person carries
// a task on, from SkyFall's own bar (Carry on); a model's reply or text on
// the screen can't, and nothing is carried on at start-up.
//
// A checkpoint is a record in the local store's `tasks` collection
// (app/store.js): why the task paused, when, which step comes next, the
// budgets spent, the program in front as a bare file name, and for each
// finished step its tool name and outcome codes. Never the request, typed
// text, keys, positions, a screenshot, a window title, a path or a model's
// words. The store refuses anything else.
//
// Carrying on (D5) never replays a step. The resumed task:
// - looks at the screen before any step that changes something (Task#look);
// - keeps the lock: any uncertain input step locks all input, and any
//   uncertain open locks every open. Fingerprints use a key that lives only
//   in one run of SkyFall, so across a restart the lock can't be narrower.
//   Within one run, the parent's prints are carried too (prints());
// - sends input only to the program it was paused in;
// - asks the person before each step that changes something (main.js).
// A step that was running when the task stopped is written ahead as
// "interrupted", before its input goes out, so a crash can't lift the lock.

const DEFAULT_HOURS = 24;
const causes = ["paused", "takeover", "stop", "lease", "restart", "ask"];
const outcomes = ["verified", "failed", "unverified", "changed", "interrupted"];
const uncertainOutcomes = new Set(["unverified", "interrupted"]);
const inputs = new Set([
  "click",
  "double_click",
  "right_click",
  "type",
  "press",
]);
const tool = /^[a-z][a-z0-9_.:-]{0,63}$/;
const appName = /^[a-z0-9][a-z0-9_.-]{0,63}$/;
// What a step was meant to do, as a code.
function expectedCode(action) {
  if (action === "open") return "opened";
  if (action === "type") return "typed";
  if (action === "press") return "keys";
  if (action === "scroll") return "scrolled";
  if (["click", "double_click", "right_click"].includes(action))
    return "clicked";
  return "none";
}
// What SkyFall observed, as a code, from the verdict.
const observedCodes = {
  verified: "result-seen",
  failed: "result-missing",
  changed: "screen-changed",
  unverified: "not-checked",
  interrupted: "interrupted",
};
// Why a task paused, from the reason the record keeps (main.js's own fixed
// words, never a model's).
function causeOf(task) {
  if (task.status === "CANCELLED") return "stop";
  const reason = typeof task.reason === "string" ? task.reason : "";
  if (reason === "Paused · You took control") return "takeover";
  if (
    reason === "Paused · Another action is pending." ||
    reason.startsWith("Paused · You were using the computer")
  )
    return "lease";
  if (reason === "Waiting for you to check the result.") return "ask";
  return "paused";
}

function row(step, outcome) {
  return {
    tool: tool.test(step.action) ? step.action : "unknown",
    outcome,
    uncertain: uncertainOutcomes.has(outcome),
    // Only null, "checked and harmless", is harmless (app/recovery.js).
    costly: step.consequence !== null,
    expected: expectedCode(step.action),
    observed: observedCodes[outcome],
  };
}
function cleanApp(app) {
  if (typeof app !== "string") return null;
  const name = app.toLowerCase();
  return appName.test(name) ? name : null;
}

// The store record for `task` now. `base` is the checkpoint it was resumed
// from, whose steps come first. A step that has started but not finished is
// in it as interrupted.
function capture(
  task,
  { cause, app = null, now = Date.now, status = "paused", base = null } = {},
) {
  const done = [
    ...(base?.done ?? []).map((each) => ({ ...each })),
    ...task.steps.map((step) => row(step, step.outcome)),
  ];
  if (task.step?.started) done.push(row(task.step, "interrupted"));
  let replans = base?.replansUsed ?? 0;
  for (const used of task.replans.values()) replans += used;
  // At most 40 rows are kept. A longer task keeps its newest steps, but never
  // loses the rows that hold a lock: the first uncertain input step and the
  // first uncertain open stay, so a shorter list can't lift the lock.
  let kept = done;
  if (done.length > 40) {
    const carriers = [
      done.find((each) => each.uncertain && inputs.has(each.tool)),
      done.find((each) => each.uncertain && each.tool === "open"),
    ].filter(Boolean);
    const recent = done.slice(-(40 - carriers.length));
    kept = [...carriers.filter((each) => !recent.includes(each)), ...recent];
    kept = kept.slice(-40);
  }
  const record = {
    status,
    cause: causes.includes(cause) ? cause : "paused",
    tools: kept.map((each) => each.tool),
    steps: kept.length,
    next: kept.length,
    roundsUsed: Math.min(
      limits.rounds,
      Math.max(0, limits.rounds - task.rounds),
    ),
    replansUsed: replans,
    startedAt: Math.min(base?.startedAt ?? task.created, task.created),
    pausedAt: now(),
    done: kept,
  };
  const clean = cleanApp(app);
  if (clean) record.app = clean;
  return record;
}

const flag = (value) => typeof value === "boolean";
const whole = (value) => Number.isSafeInteger(value) && value >= 0;
// The checkpoint a stored record holds, or why it can't be carried on:
// "finished" (it isn't paused), "stale" (older than `hours`) or "invalid"
// (its parts don't agree, so it would be unsafe to trust any of it).
function restore(record, { now = Date.now, hours = DEFAULT_HOURS } = {}) {
  if (!record || typeof record !== "object")
    return { ok: false, reason: "invalid" };
  if (record.status !== "paused") return { ok: false, reason: "finished" };
  const { done } = record;
  const time = now();
  const valid =
    causes.includes(record.cause) &&
    Array.isArray(done) &&
    done.length <= 40 &&
    whole(record.next) &&
    record.next === done.length &&
    record.steps === done.length &&
    whole(record.roundsUsed) &&
    record.roundsUsed <= limits.rounds &&
    (record.replansUsed === undefined || whole(record.replansUsed)) &&
    whole(record.pausedAt) &&
    whole(record.startedAt) &&
    record.startedAt <= record.pausedAt &&
    record.pausedAt <= time + 60 * 1000 &&
    (record.app === undefined || appName.test(record.app)) &&
    done.every(
      (each) =>
        each &&
        typeof each === "object" &&
        tool.test(each.tool) &&
        outcomes.includes(each.outcome) &&
        each.uncertain === uncertainOutcomes.has(each.outcome) &&
        flag(each.costly) &&
        each.expected === expectedCode(each.tool) &&
        each.observed === observedCodes[each.outcome],
    );
  if (!valid) return { ok: false, reason: "invalid" };
  const limit =
    (Number.isFinite(hours) && hours > 0 ? hours : DEFAULT_HOURS) * 3600 * 1000;
  if (time - record.pausedAt > limit) return { ok: false, reason: "stale" };
  const rows = Object.freeze(done.map((each) => Object.freeze({ ...each })));
  return {
    ok: true,
    checkpoint: Object.freeze({
      id: typeof record.id === "string" ? record.id : null,
      cause: record.cause,
      restarted: record.cause === "restart",
      done: rows,
      next: record.next,
      roundsUsed: record.roundsUsed,
      replansUsed: record.replansUsed ?? 0,
      startedAt: record.startedAt,
      pausedAt: record.pausedAt,
      app: record.app ?? null,
      lock: Object.freeze({
        input: rows.some((each) => each.uncertain && inputs.has(each.tool)),
        open: rows.some((each) => each.uncertain && each.tool === "open"),
      }),
    }),
  };
}

// The parent's step prints, for a resume within the same run of SkyFall
// (they mean nothing in another run). Hashes and names only.
function prints(task) {
  const uncertain = new Set(
    task.steps.filter((step) => step.uncertain).map((step) => step.id),
  );
  return [...task.prints.entries()].map(([id, print]) => ({
    ...print,
    uncertain: uncertain.has(id) || !task.steps.some((step) => step.id === id),
  }));
}

// What happened before the pause, for the model's first round after Carry on,
// in SkyFall's own fixed words: never a step's text or anyone's words.
const said = {
  verified: "ran, and SkyFall confirmed the result.",
  changed:
    "ran and changed the screen, but SkyFall couldn't confirm the result.",
  unverified: "ran, but SkyFall couldn't check it.",
  failed: "ran, but the expected result didn't happen.",
  interrupted: "was interrupted, so it may or may not have happened.",
};
function report(checkpoint) {
  const parts = checkpoint.done.map(
    (each, index) =>
      `Step ${index + 1} (${each.tool}) ${said[each.outcome] ?? said.unverified}`,
  );
  if (checkpoint.lock.input)
    parts.push(
      "An earlier step may already have happened, so SkyFall won't send more input in this task.",
    );
  if (checkpoint.lock.open)
    parts.push(
      "An app may already have opened, so SkyFall won't open apps in this task.",
    );
  return parts.join(" ");
}

// Keeps checkpoints in `store` as tasks move. `moved(task)` goes to
// Tasks({ moved }). `front()` names the program in front (a bare file name or
// null), read when a step starts. `hours()` is the age limit setting.
function createCheckpoints({
  store,
  now = Date.now,
  hours = () => DEFAULT_HOURS,
  front = () => null,
  onProblem = () => {},
} = {}) {
  // Per task: its record id, the checkpoint it came from, the program of its
  // last step.
  const bound = new WeakMap();
  const limit = () => {
    const value = hours();
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_HOURS;
  };
  function remove(id) {
    if (id) store.remove("tasks", id);
  }
  function write(task, entry, status, cause) {
    const record = capture(task, {
      cause,
      app: entry.app,
      now,
      status,
      base: entry.base,
    });
    if (!record.done.length) return;
    if (entry.id && store.update("tasks", entry.id, record).ok) return;
    const added = store.add("tasks", record);
    if (added.ok) entry.id = added.id;
    else onProblem("checkpoint-write");
  }
  function moved(task) {
    let entry = bound.get(task);
    if (!entry) {
      if (task.done && !task.steps.length) return;
      entry = { id: null, base: null, app: null };
      bound.set(task, entry);
    }
    if (entry.released) return;
    // Only a model's steps are kept: Carry on for the person's own command
    // or saved workflow runs it again as they asked (main.js).
    const model =
      task.steps.some((step) => !step.own) ||
      (task.step?.started && !task.step.own);
    if (!model && !entry.base) {
      remove(entry.id);
      entry.id = null;
      return;
    }
    if (task.step?.started) {
      const app = front();
      if (app) entry.app = app;
    }
    const own = task.steps.length + (task.step?.started ? 1 : 0);
    if (task.status === "COMPLETED" || task.status === "FAILED") {
      remove(entry.id);
      entry.id = null;
      return;
    }
    if (task.status === "CANCELLED") {
      // Asked something else: forgotten. Stopped mid-plan: kept to carry on.
      if (task.reason === "Replaced by a new request.") {
        remove(entry.id);
        entry.id = null;
      } else if (own || entry.base) write(task, entry, "paused", "stop");
      return;
    }
    if (task.status === "PAUSED") {
      if (own || entry.base) write(task, entry, "paused", causeOf(task));
      return;
    }
    if (own) write(task, entry, "running", "restart");
  }
  // Paused checkpoints in the store, newest first.
  function paused() {
    return store
      .list("tasks")
      .filter((record) => record.status === "paused")
      .sort((a, b) => (b.pausedAt ?? 0) - (a.pausedAt ?? 0));
  }
  return {
    moved,
    // The newest checkpoint that can be carried on, or why none can. A stale
    // one is removed; one whose parts don't agree is kept aside as
    // "refused" and never offered again.
    latest() {
      const [record] = paused();
      if (!record) return { ok: false, reason: "none" };
      const found = restore(record, { now, hours: limit() });
      if (found.ok) return found;
      if (found.reason === "stale") remove(record.id);
      else if (found.reason === "invalid") {
        store.update("tasks", record.id, { status: "refused" });
        onProblem("checkpoint-invalid");
      }
      return found;
    },
    // At start-up: a task that was running when SkyFall stopped is paused,
    // with "SkyFall restarted". Nothing is carried on and no task is made.
    recover() {
      let count = 0;
      for (const record of store.list("tasks"))
        if (record.status === "running") {
          if (
            store.update("tasks", record.id, {
              status: "paused",
              cause: "restart",
            }).ok
          )
            count++;
          else remove(record.id);
        }
      return count;
    },
    // The resumed task carries on the same record.
    adopt(task, checkpoint) {
      bound.set(task, {
        id: checkpoint.id,
        base: {
          ...checkpoint,
          done: checkpoint.done.map((each) => ({ ...each })),
        },
        app: checkpoint.app,
      });
    },
    // The task stops writing its checkpoint (it is being replaced by a resume).
    release(task) {
      if (!task) return;
      const entry = bound.get(task) ?? {};
      entry.released = true;
      bound.set(task, entry);
    },
    // Every paused or running checkpoint not of `keep` is removed.
    forget(keep = null) {
      const kept = keep ? bound.get(keep)?.id : null;
      for (const record of store.list("tasks"))
        if (
          (record.status === "paused" || record.status === "running") &&
          record.id !== kept
        )
          remove(record.id);
    },
    invalidate(id) {
      remove(id);
    },
    // Whether `task` writes the checkpoint with this id.
    owns(task, id) {
      const entry = bound.get(task);
      return !!id && !!entry && !entry.released && entry.id === id;
    },
  };
}

module.exports = {
  DEFAULT_HOURS,
  capture,
  causes,
  createCheckpoints,
  prints,
  report,
  restore,
};
