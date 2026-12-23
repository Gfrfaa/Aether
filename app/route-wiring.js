"use strict";

const { route, Counts } = require("./router");
const sorting = require("./sort");

// The router ladder (app/router.js) and sorting what the person says
// (app/sort.js), joined to main.js's recognizers and effects. main.js
// passes everything in; nothing here talks to a model, the screen or the
// store. The joins, the person's answers and the floor are memory only and
// the emergency stop clears them (SORT-7).
function createRouting(deps) {
  const {
    config,
    tr,
    ui,
    end,
    perf,
    tasks,
    recognize,
    personStop,
    pause,
    showTasks,
    rerun,
    state,
  } = deps;
  const counts = new Counts();
  const answers = new sorting.Answers();
  let joined = new WeakMap();
  let floor = 0;
  let last = null;

  // One request, one rung (ROUTE-1 to ROUTE-8). Counted, numbers only.
  function ladder(input, call) {
    const began = perf.now();
    const routed = route(
      { text: input, source: call ? "button" : "typed" },
      recognize,
      { call: call || undefined },
    );
    counts.add(routed);
    perf.record("route." + (routed.name ?? routed.why), perf.now() - began);
    return routed;
  }

  // A question back, in the reply sheet, with the words left in the bar to
  // send again: the router's "which did you mean" (ROUTE-4), half an
  // instruction (SORT-4) and "add it, or a new task?" (SORT-5). Nothing is
  // sent and nothing runs.
  function sayBack(input, said) {
    if (said.why === "not-yours") return;
    ui("draft", input);
    if (said.why === "ask")
      return end(
        "reply",
        tr(
          "These are built-in commands. Send them one at a time to run them here, or start with “use Claude for this:” to ask Claude for all of it.",
        ),
      );
    if (said.kind === sorting.kinds.WAIT)
      return end(
        "reply",
        tr("Go on. Send it when the instruction is finished."),
      );
    end(
      "reply",
      said.why === "two"
        ? tr(
            "More than one task fits. Start with “new task:” to keep it separate, or stop the other task first.",
          )
        : tr(
            "Add this to the last task, or start a new one? Start with “also” to add it, or “new task:” for a new one.",
          ),
    );
  }

  // Words that this computer served itself. They never go to an AI, also not
  // with a later request (ROUTE-2).
  const servedHere = (words) =>
    typeof words === "string" &&
    !!(
      recognize.peek(words) ||
      recognize.procedure(words) ||
      recognize.device(words)
    );

  // The person's own words against their own tasks (D20).
  function sortWords(input) {
    const list = [...tasks().queue, ...tasks().finished].filter(
      (task) => !(task?.done && servedHere(task.objective)),
    );
    const context = sorting.contextOf(list, {
      now: Date.now(),
      sameTaskMinutes: config().sameTaskMinutes ?? 2,
      answers,
      floor,
    });
    const sorted = sorting.sort({ text: input, source: "typed" }, context);
    if (servedHere(sorted.objective))
      return { kind: sorting.kinds.NEW, text: input };
    // The words that task was joined to come along, up to five requests in all:
    // the first and the newest.
    const was = joined.get(list.find((task) => task?.id === sorted.task));
    return was && sorting.joins.has(sorted.kind)
      ? { ...sorted, before: sorting.chain(was) }
      : sorted;
  }

  // Which task a request joined: shown on the pill while it is in front.
  function shown(join, input, runId, task) {
    if (!task || !sorting.joins.has(join?.kind)) return;
    joined.set(task, join);
    last = { join, input, runId, task };
    // Said at once, with how to undo it, before Claude is asked; then the
    // task's name leads every status line while it is in front.
    if (runId !== null)
      ui(
        "status",
        tr("Adding to: {task} · type “new task” to undo", {
          task: join.objective.slice(0, 24),
        }),
      );
  }
  const joinOf = (task) => (task && !task.done ? joined.get(task) : undefined);
  // The same for a task that ended or waits for Carry on: carried on, it is the
  // same request, so what it joined comes along.
  const carried = (task) => (task && joined.get(task)) || null;
  function label(text) {
    const join = joinOf(tasks().current);
    if (!join || typeof text !== "string" || !text) return text;
    return (
      tr("Adding to: {task}", { task: join.objective.slice(0, 24) }) +
      " · " +
      text
    );
  }

  // "new task" right after a join undoes it (SORT-6). A waiting task just
  // forgets it; a request in flight that hasn't acted is stopped and asked
  // again as a task of its own, by the person's own words. Once anything
  // was done, nothing is repeated: the person stops it and asks again.
  function separate() {
    const was = last;
    last = null;
    if (!was || was.task.done)
      return void end("note", tr("Nothing to separate."));
    answers.set(was.join.cue || "join", sorting.kinds.NEW);
    joined.delete(was.task);
    if (was.runId === null) {
      showTasks();
      return void end("note", tr("Kept as a new task."));
    }
    if (state().acted || state().runs !== was.runId)
      return void end(
        "note",
        tr("Aether has already acted on it. Stop it, then ask again."),
      );
    personStop();
    rerun("new task: " + was.input, was.input, was.task);
  }

  // Control words (SORT-3), handled at once with no model: pause words pause
  // the person's own task. Stop words never get here (stopCommand()).
  // Resume, skip, slower and undo pass on as before: carrying on stays with
  // Carry on (CHECKPOINT-1). A whole built-in command ("pause" is the media
  // key) wins, but not while their own task works: it would wait in the queue
  // while Aether goes on. None of them approves anything. `first` runs before
  // the note that there is nothing to pause: a spoken one ends its session.
  function control(text, first) {
    const word = sorting.control(text);
    if (word?.act !== "pause") return false;
    const task = tasks().current;
    const mine = !!task && !task.done && task.scheduled == null;
    if (!(mine && task.status !== "PAUSED") && recognize.peek(text))
      return false;
    if (mine) pause(task.id);
    else {
      first?.();
      end("note", tr("Nothing of yours is running."));
    }
    return true;
  }

  function clear() {
    joined = new WeakMap();
    answers.clear();
    floor = Date.now();
    last = null;
  }

  return {
    ladder,
    sayBack,
    sortWords,
    shown,
    joinOf,
    carried,
    label,
    separate,
    control,
    clear,
    counts,
    joins: sorting.joins,
    joinWords: sorting.joinWords,
    isSeparate: sorting.separate,
  };
}

module.exports = { createRouting };
