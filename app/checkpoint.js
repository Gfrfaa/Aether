const { createHash } = require("node:crypto");
const { limits } = require("./task");

// Checkpoints (P4b): a task kept up to its last verified step, so it can be
// paused and carried on, even after Aether restarts. Only the person carries
// a task on, from Aether's own bar (Carry on); a model's reply or text on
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
//   in one run of Aether, so across a restart the lock can't be narrower.
//   Within one run, the parent's prints are carried too (prints());
// - sends input only to the program it was paused in, and none at all when
//   that program couldn't be told (appKey(), UNKNOWN_APP);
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
// What Aether observed, as a code, from the verdict.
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

// Whether a row holds the lock on input. A harmless click after which nothing
// changed doesn't, as in the task itself (task.js `missed`).
const locks = (each) =>
  each.uncertain &&
  inputs.has(each.tool) &&
  !(each.tool === "click" && each.outcome === "unverified" && !each.costly);
function row(step, outcome) {
  return {
    tool: tool.test(step.action) ? step.action : "unknown",
    outcome,
    uncertain: uncertainOutcomes.has(outcome),
    // Only null, "checked and harmless", is harmless (app/recovery.js). A click
    // that couldn't be confirmed is, only when nothing changed after it.
    costly:
      step.consequence !== null ||
      (step.action === "click" && outcome === "unverified" && !step.missed),
    expected: expectedCode(step.action),
    observed: observedCodes[outcome],
  };
}
// The program in front as the store keeps it: a bare lower-case file name
// ("notepad.exe"). A name that doesn't fit the pattern ("Notepad++.exe", a
// space, a non-ASCII letter) becomes "x-" and a SHA-256 prefix of it, so input
// is still held to that program and the name itself isn't kept. Names that
// begin with "x-" are hashed too, so no program's key is ever UNKNOWN_APP.
// Null when there is no name.
const UNKNOWN_APP = "x-unknown";
function appKey(app) {
  if (typeof app !== "string" || !app) return null;
  const name = app.toLowerCase();
  if (appName.test(name) && !name.startsWith("x-")) return name;
  return "x-" + createHash("sha256").update(name).digest("hex").slice(0, 32);
}
function cleanApp(app) {
  if (typeof app !== "string") return null;
  return app === UNKNOWN_APP || appName.test(app) ? app : appKey(app);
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
      done.find(locks),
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
  Object.assign(record, placement(task));
  return record;
}
// Where a task sits in the queue (Phase 7A), as the store keeps it.
function placement(task) {
  const out = {};
  if (task.lane === "foreground" || task.lane === "background")
    out.lane = task.lane;
  if (
    Number.isInteger(task.priority) &&
    task.priority >= 0 &&
    task.priority <= 9
  )
    out.priority = task.priority;
  if (Number.isSafeInteger(task.scheduled) && task.scheduled >= 0)
    out.scheduledAt = task.scheduled;
  if (
    typeof task.parent === "string" &&
    /^[A-Za-z0-9_.:-]{1,64}$/.test(task.parent)
  )
    out.parent = task.parent;
  return out;
}
// A history entry (Phase 7A): the outcome, when it started and ended, and per
// step its tool and outcome codes, from a checkpoint record or a task. Never
// the request, typed text, positions, a window title or a model's words.
function history(status, from, endedAt) {
  const entry = {
    status,
    startedAt: from.startedAt,
    endedAt: Math.max(from.startedAt, endedAt),
    tools: [...(from.tools ?? [])],
    steps: from.steps ?? 0,
    done: (from.done ?? []).map((each) => ({ ...each })),
  };
  for (const key of ["lane", "priority", "scheduledAt", "parent"])
    if (from[key] !== undefined) entry[key] = from[key];
  return entry;
}

const flag = (value) => typeof value === "boolean";
const whole = (value) => Number.isSafeInteger(value) && value >= 0;
// The checkpoint a stored record holds, or why it can't be carried on:
// "finished" (it isn't paused), "stale" (older than `hours`) or "invalid"
// (its parts don't agree, so it would be unsafe to trust any of it).
// `forgotten` says that its task isn't in memory any more: then nobody knows
// which harmless click it was that changed nothing, so that one counts as costly
// and holds the lock like any other, from here on.
function restore(
  record,
  { now = Date.now, hours = DEFAULT_HOURS, forgotten = false } = {},
) {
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
  const rows = Object.freeze(
    done.map((each) =>
      Object.freeze({
        ...each,
        costly: each.costly || (forgotten && each.uncertain),
      }),
    ),
  );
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
        input: rows.some(locks),
        open: rows.some((each) => each.uncertain && each.tool === "open"),
      }),
    }),
  };
}

// The parent's step prints, for a resume within the same run of Aether
// (they mean nothing in another run). Hashes and names only.
function prints(task) {
  // A step that failed is held like one that may have happened: the same
  // input is never sent again (D5).
  const uncertain = new Set(
    task.steps
      .filter((step) => step.uncertain || step.outcome === "failed")
      .map((step) => step.id),
  );
  return [...task.prints.entries()].map(([id, print]) => ({
    ...print,
    uncertain: uncertain.has(id) || !task.steps.some((step) => step.id === id),
  }));
}

// What happened before the pause, for the model's first round after Carry on,
// in Aether's own fixed words: never a step's text or anyone's words.
const said = {
  verified: "ran, and Aether confirmed the result.",
  changed:
    "ran and changed the screen, but Aether couldn't confirm the result.",
  unverified: "ran, but Aether couldn't check it.",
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
      "An earlier step may already have happened, so Aether won't send more input in this task.",
    );
  if (checkpoint.lock.open)
    parts.push(
      "An app may already have opened, so Aether won't open apps in this task.",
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
    if (!record.done.length) return true;
    if (entry.id && store.update("tasks", entry.id, record).ok) return true;
    // The old record goes first, so a failed update can't leave a second
    // running record behind; one that can't be removed is removed when the
    // task ends.
    if (entry.id && !gone(entry.id)) (entry.stale ??= []).push(entry.id);
    entry.id = null;
    const added = store.add("tasks", record);
    if (added.ok) {
      entry.id = added.id;
      return true;
    }
    onProblem("checkpoint-write");
    return false;
  }
  function gone(id) {
    try {
      const out = store.remove("tasks", id);
      return !!out?.ok || out?.reason === "not-found";
    } catch {
      return false;
    }
  }
  function sweep(entry) {
    for (const id of entry.stale ?? []) gone(id);
    entry.stale = [];
  }
  // Returns false only when a step that started couldn't be written ahead:
  // Task#start then refuses the step (CHECKPOINT-5).
  function moved(task) {
    let entry = bound.get(task);
    if (!entry) {
      if (task.done && !task.steps.length) return true;
      entry = { id: null, base: null, app: null };
      bound.set(task, entry);
    }
    // A queued task that began, or ended before it began: its queued record
    // goes, and a checkpoint takes over from its first step.
    if (entry.queued && task.status !== "CREATED") {
      entry.queued = false;
      remove(entry.id);
      entry.id = null;
    }
    if (entry.released) return true;
    // Only a model's steps are kept: Carry on for the person's own command
    // or saved workflow runs it again as they asked (main.js). A finished run of
    // a saved procedure leaves its times, for the usual ones (Phase 9).
    const model =
      task.steps.some((step) => !step.own) ||
      (task.step?.started && !task.step.own);
    if (!model && !entry.base) {
      remove(entry.id);
      entry.id = null;
      if (
        task.status === "COMPLETED" &&
        task.parent &&
        store.get("procedures", task.parent) &&
        !store.add("tasks", {
          status: "done",
          startedAt: task.created,
          endedAt: Math.max(task.created, now()),
          steps: task.steps.length,
          ...placement(task),
        }).ok
      )
        onProblem("history-write");
      return true;
    }
    // The program in front when a step starts. When it can't be told, a
    // resumed task sends no input at all (fails closed). A step that opens an
    // app starts in front of another one, so it holds the task to none: each
    // step after Carry on asks first, and the question names the app.
    if (task.step?.started && task.step.action === "open") entry.app = null;
    else if (task.step?.started) {
      let app = null;
      try {
        app = appKey(front());
      } catch {
        app = null;
      }
      entry.app = app ?? UNKNOWN_APP;
    }
    const own = task.steps.length + (task.step?.started ? 1 : 0);
    // Ended: the checkpoint becomes a history entry (Phase 7A). Asked
    // something else: the same, as stopped. Stopped mid-plan: kept as a
    // checkpoint to carry on.
    const ended =
      task.status === "COMPLETED"
        ? "done"
        : task.status === "FAILED"
          ? "failed"
          : task.status === "CANCELLED" &&
              task.reason === "Replaced by a new request."
            ? "stopped"
            : null;
    if (ended) {
      const record = capture(task, { cause: "paused", now, base: entry.base });
      remove(entry.id);
      entry.id = null;
      sweep(entry);
      if (!record.done.length) return true;
      const added = store.add("tasks", history(ended, record, now()));
      if (!added.ok) onProblem("history-write");
      return true;
    }
    if (task.status === "CANCELLED") {
      if (own || entry.base) write(task, entry, "paused", "stop");
      sweep(entry);
      return true;
    }
    if (task.status === "PAUSED") {
      if (own || entry.base) write(task, entry, "paused", causeOf(task));
      sweep(entry);
      return true;
    }
    if (own) return write(task, entry, "running", "restart");
    return true;
  }
  // Paused checkpoints in the store, newest first.
  function paused() {
    return store
      .list("tasks")
      .filter(
        (record) =>
          record.status === "paused" &&
          Array.isArray(record.done) &&
          record.done.length > 0,
      )
      .sort((a, b) => (b.pausedAt ?? 0) - (a.pausedAt ?? 0));
  }
  // Whether `task` writes the checkpoint with this id.
  function owns(task, id) {
    const entry = bound.get(task);
    return !!id && !!entry && !entry.released && entry.id === id;
  }
  return {
    moved,
    owns,
    // Every paused record, newest first, for the task list after a restart
    // (Phase 7A): ids, lanes and codes, never words.
    waiting() {
      return store
        .list("tasks")
        .filter((record) => record.status === "paused")
        .sort((a, b) => (b.pausedAt ?? 0) - (a.pausedAt ?? 0));
    },
    // The newest checkpoint that can be carried on, or why none can. A stale
    // one is removed; one whose parts don't agree is kept aside as
    // "refused" and never offered again. `task` is the one in memory, which may
    // be the one that wrote it.
    latest(task) {
      const [record] = paused();
      if (!record) return { ok: false, reason: "none" };
      const found = restore(record, {
        now,
        hours: limit(),
        forgotten: !owns(task, record.id),
      });
      if (found.ok) return found;
      if (found.reason === "stale") remove(record.id);
      else if (found.reason === "invalid") {
        store.update("tasks", record.id, { status: "refused" });
        onProblem("checkpoint-invalid");
      }
      return found;
    },
    // At start-up: a task that was running when Aether stopped is paused,
    // with "Aether restarted". Nothing is carried on and no task is made.
    recover() {
      let count = 0;
      for (const record of store.list("tasks"))
        if (record.status === "queued") {
          // A task that never began: paused, with nothing done and no words.
          if (
            store.update("tasks", record.id, {
              status: "paused",
              cause: "restart",
              next: 0,
              steps: 0,
              done: [],
              tools: [],
              roundsUsed: 0,
              pausedAt: Math.max(record.startedAt ?? 0, now()),
            }).ok
          )
            count++;
          else remove(record.id);
        } else if (record.status === "running") {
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
    // Every paused or running checkpoint not of `keep` can no longer be
    // carried on: it becomes a "stopped" history entry (Phase 7A).
    forget(keep = null) {
      const kept = keep ? bound.get(keep)?.id : null;
      for (const record of store.list("tasks"))
        if (
          (record.status === "paused" || record.status === "running") &&
          record.id !== kept
        ) {
          remove(record.id);
          // A task that never began is no history (QUEUE-7).
          if (
            Number.isSafeInteger(record.startedAt) &&
            Array.isArray(record.done) &&
            record.done.length > 0
          )
            store.add(
              "tasks",
              history("stopped", record, record.pausedAt ?? now()),
            );
        }
    },
    // A task waiting its turn (Phase 7A) is kept, so a restart shows it as
    // paused. Lane, priority and times only; never the request's words.
    queued(task) {
      if (!task || task.status !== "CREATED" || bound.has(task)) return;
      const record = {
        status: "queued",
        startedAt: task.created,
        tools: [],
        steps: 0,
        ...placement(task),
      };
      const added = store.add("tasks", record);
      if (!added.ok) return onProblem("queue-write");
      bound.set(task, { id: added.id, base: null, app: null, queued: true });
    },
    invalidate(id) {
      remove(id);
    },
    // The checkpoint with this id (a row of the task list after a restart),
    // or why it can't be carried on: "none", "empty" (a queued task that
    // never began, so there is nothing to carry on), "stale" or "invalid",
    // handled as latest() does.
    pick(id, task) {
      const record =
        typeof id === "string"
          ? store.list("tasks").find((each) => each.id === id)
          : null;
      if (!record || record.status !== "paused")
        return { ok: false, reason: "none" };
      if (Array.isArray(record.done) && record.done.length === 0)
        return { ok: false, reason: "empty" };
      const found = restore(record, {
        now,
        hours: limit(),
        forgotten: !owns(task, record.id),
      });
      if (found.ok) return found;
      if (found.reason === "stale") remove(record.id);
      else if (found.reason === "invalid") {
        store.update("tasks", record.id, { status: "refused" });
        onProblem("checkpoint-invalid");
      }
      return found;
    },
    // The person stopped a row of the task list that came back after a
    // restart: its checkpoint can't be carried on any more. One whose task
    // did something becomes "stopped" history (Phase 7A).
    stopped(id) {
      const record =
        typeof id === "string"
          ? store.list("tasks").find((each) => each.id === id)
          : null;
      if (!record || !["paused", "running", "queued"].includes(record.status))
        return;
      remove(record.id);
      if (
        Number.isSafeInteger(record.startedAt) &&
        Array.isArray(record.done) &&
        record.done.length > 0
      )
        store.add(
          "tasks",
          history("stopped", record, record.pausedAt ?? now()),
        );
    },
  };
}

module.exports = {
  DEFAULT_HOURS,
  UNKNOWN_APP,
  appKey,
  capture,
  history,
  placement,
  causes,
  createCheckpoints,
  prints,
  report,
  restore,
};
