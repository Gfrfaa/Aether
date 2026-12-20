const { runWords, planOf, fill } = require("./replay");

// The task list's side of learned procedures (8C second part and 8D,
// PRODUCT.md LEARN-21 to LEARN-30): Run, the blanks the person types for one
// run, the step editor, the dry run and versions. main.js gives it the store
// wrapper (app/record/procedures.js), words, and three doers: start() runs a
// checked plan as the person's own request, tryOut() does a dry run, and
// refresh() shows the list again. Nothing here sends input.
//
// - A run starts only from the person's typed "run <name>" (words()), or
//   their click on Run or, once every blank is typed, Run again (act()).
// - A blank's value is what the person typed in the bar for this run, kept
//   in memory until the run starts or is cancelled, never shown, stored or
//   sent anywhere.
// - The run checks the stored procedure again when it starts and before
//   every step (`same`): an edit, a restore or a delete stops it.

const procActs = Object.freeze([
  "proc-run",
  "proc-go",
  "run-cancel",
  "proc-edit",
  "edit-save",
  "edit-cancel",
  "proc-try",
  "try-close",
  "proc-versions",
  "proc-restore",
]);
const stepActs = Object.freeze([
  "step-up",
  "step-down",
  "step-remove",
  "step-ask",
]);
const cancelWords = new Set(["cancel", "cancel this", "취소", "取消"]);
const renameWords = [
  /^(?:rename (?:this |it )?to|call (?:this|it))\s+(.+)$/iu,
  /^이름을\s*(.+?)\s*(?:으로|로)\s*(?:바꾸기|바꿔|바꿔줘|변경)$/u,
  /^(?:重命名为|重新命名為|改名为|改名為)\s*(.+)$/u,
];
// Why a procedure can't run, in SkyFall's own words.
const refusals = {
  last: "Step {step} can only be found by where it was, and SkyFall never guesses a position. Delete it in Edit, then run again. Nothing ran.",
  unnamed:
    "Step {step} has no name SkyFall can find it by. Delete it in Edit, then run again. Nothing ran.",
  long: "This procedure is too long to run. Nothing ran.",
  refused: "SkyFall can’t run a step of this procedure. Nothing ran.",
  invalid: "This procedure can’t be run. Nothing ran.",
};
const editProblems = {
  empty: "A procedure needs at least one step.",
  changed: "The procedure changed. Open it again.",
  name: "Use a short name with letters, numbers, spaces or hyphens.",
  taken: "A procedure with that name already exists.",
  asks: "This step always asks first.",
  refused: "SkyFall can’t run a step of this procedure. Nothing ran.",
};
const tryWords = {
  found: "Found here and outlined.",
  missing: "Not in this window now. It may appear after an earlier step.",
  ambiguous: "More than one control fits. A run would stop here.",
  disabled: "Found, but it can’t be used now.",
  unsure: "Not sure enough to use it. A run would stop here.",
  blank: "Types the blank into the field that has the keyboard.",
};

function createReplayWiring({
  learned,
  tr,
  refresh = () => {},
  note = () => {},
  start = () => {},
  tryOut = async () => [],
  now = Date.now,
  ttl = 5 * 60_000,
}) {
  let pending = null,
    tried = null,
    versionsOf = null,
    serial = 0;

  const findByName = (name) =>
    learned
      .list()
      .find((p) => p.name.toLowerCase() === String(name).toLowerCase()) ?? null;
  const fresh = () => {
    if (pending && now() - pending.at > ttl) pending = null;
    return pending;
  };

  // Check the procedure as stored now, then ask for its blanks or start it.
  function prepare(id) {
    const record = learned.get(id);
    if (!record) {
      note(tr("That procedure no longer exists. Nothing ran."));
      return refresh(false);
    }
    const checked = planOf(record);
    if (!checked.ok)
      return note(
        tr(refusals[checked.reason] ?? refusals.invalid, {
          step: checked.step ?? 1,
        }),
      );
    const { plan } = checked;
    tried = null;
    if (plan.blanks.length) {
      pending = { id: "run-" + ++serial, plan, values: [], at: now() };
      refresh(true);
      return note(
        tr("Type blank {n} of {count} in the bar.", {
          n: 1,
          count: plan.blanks.length,
        }),
      );
    }
    go(plan, []);
  }
  function go(plan, values) {
    pending = null;
    const steps = fill(plan, values, { origin: "owner" });
    values.fill("");
    if (!steps.ok) return note(tr(refusals.refused));
    if (learned.revOf(plan.id) !== plan.rev)
      return note(tr("The procedure changed. Nothing ran."));
    start({
      plan,
      steps: steps.steps,
      same: () => learned.revOf(plan.id) === plan.rev,
    });
  }

  // The bar's typed words. True when they were for a procedure.
  function words(input) {
    if (typeof input !== "string") return false;
    const waiting = fresh();
    if (waiting && waiting.values.length < waiting.plan.blanks.length) {
      if (cancelWords.has(input.trim().toLowerCase())) {
        pending = null;
        note(tr("Cancelled. Nothing ran."));
        refresh(false);
        return true;
      }
      // The person's own text, as they typed it.
      waiting.values.push(input);
      const left = waiting.plan.blanks.length - waiting.values.length;
      refresh(true);
      note(
        left
          ? tr("Type blank {n} of {count} in the bar.", {
              n: waiting.values.length + 1,
              count: waiting.plan.blanks.length,
            })
          : tr("Every blank is filled. Press Run in Tasks."),
      );
      return true;
    }
    if (learned.editView()) {
      const text = input
        .normalize("NFKC")
        .trim()
        .replace(/[.!?。！？]+$/u, "");
      const match = renameWords.map((re) => re.exec(text)).find(Boolean);
      if (match) {
        const done = learned.rename(match[1].trim(), { origin: "typed" });
        note(
          done.ok
            ? tr("Renamed. Press Save to keep it.")
            : tr(editProblems[done.reason] ?? "SkyFall couldn’t save that."),
        );
        refresh(true);
        return true;
      }
    }
    const asked = runWords(input);
    if (!asked) return false;
    const found = findByName(asked.name);
    if (!found) return false;
    prepare(found.id);
    return true;
  }

  // The task list's buttons: an act and one id.
  function act(name, id) {
    if (!procActs.includes(name) || typeof id !== "string") return;
    if (name === "proc-run") return prepare(id);
    if (name === "proc-go") {
      const waiting = fresh();
      if (
        !waiting ||
        waiting.id !== id ||
        waiting.values.length !== waiting.plan.blanks.length
      )
        return refresh(false);
      return go(waiting.plan, waiting.values);
    }
    if (name === "run-cancel") {
      pending = null;
      return refresh(false);
    }
    if (name === "proc-edit") {
      tried = null;
      versionsOf = null;
      learned.edit(id, { origin: "owner" });
      return refresh(true);
    }
    if (name === "edit-save") {
      if (learned.editView()?.id !== id) return refresh(false);
      const done = learned.saveEdit({ origin: "owner" });
      if (!done.ok)
        note(tr(editProblems[done.reason] ?? "SkyFall couldn’t save that."));
      else if (!done.unchanged) note(tr("Saved. The earlier version is kept."));
      return refresh(true);
    }
    if (name === "edit-cancel") {
      learned.cancelEdit();
      return refresh(false);
    }
    if (name === "proc-try") {
      const record = learned.get(id);
      const checked = record && planOf(record);
      if (!checked?.ok)
        return note(
          tr(refusals[checked?.reason] ?? refusals.invalid, {
            step: checked?.step ?? 1,
          }),
        );
      const mine = { of: id, rows: null };
      tried = mine;
      return void Promise.resolve()
        .then(() => tryOut(checked.plan))
        .then(
          (rows) => {
            if (tried === mine) mine.rows = Array.isArray(rows) ? rows : [];
          },
          () => {
            if (tried === mine) tried = null;
          },
        )
        .then(() => refresh(true));
    }
    if (name === "try-close") {
      tried = null;
      return refresh(false);
    }
    if (name === "proc-versions") {
      versionsOf = versionsOf === id ? null : id;
      return refresh(true);
    }
    if (name === "proc-restore") {
      if (!versionsOf) return refresh(false);
      const done = learned.restore(versionsOf, id, { origin: "owner" });
      note(
        done.ok
          ? tr("Restored. The version it replaced is kept.")
          : tr("SkyFall couldn’t restore that version."),
      );
      return refresh(true);
    }
  }

  // The editor's buttons: an act and a step's place.
  function step(name, index) {
    if (!stepActs.includes(name) || !Number.isInteger(index)) return;
    const done = learned.editStep(name.slice(5), index);
    if (!done.ok && editProblems[done.reason])
      note(tr(editProblems[done.reason]));
    refresh(true);
  }

  // What the task list shows, in the person's language.
  function view(stepLine) {
    const out = {};
    const waiting = fresh();
    if (waiting) {
      const { plan, values } = waiting;
      const next = plan.blanks[values.length];
      out.blanks = {
        id: waiting.id,
        objective: tr("Run {name}", { name: plan.name }),
        reason: next
          ? tr(
              next.name
                ? "Blank {n} of {count}: what goes in “{field}”. Type it in the bar."
                : "Blank {n} of {count}. Type it in the bar.",
              {
                n: values.length + 1,
                count: plan.blanks.length,
                field: next.name ?? "",
              },
            )
          : tr("Every blank is filled. Each step still asks you first."),
        ready: !next,
      };
    }
    const editing = learned.editView();
    if (editing)
      out.editing = {
        id: editing.id,
        objective: tr("Editing {name}", { name: editing.name }),
        reason: tr("Type “rename to” and a name to rename it."),
        steps: editing.steps.map((line, i) => ({
          text: stepLine(line, i),
          ask: line.ask || line.fixed,
          fixed: line.fixed,
          up: i > 0,
          down: i < editing.steps.length - 1,
        })),
      };
    if (tried) {
      const record = learned.get(tried.of);
      out.tried = {
        id: tried.of,
        objective: tr("Dry run of {name}", { name: record?.name ?? "" }),
        reason: tried.rows
          ? tr("Nothing was clicked or typed.")
          : tr("Looking for each step’s target…"),
        rows: (tried.rows ?? []).map(
          (row) =>
            `${row.step}. ${tr(tryWords[row.state] ?? tryWords.missing)}`,
        ),
      };
    }
    if (versionsOf) {
      const record = learned.get(versionsOf);
      if (!record) versionsOf = null;
      else
        out.versions = {
          id: versionsOf,
          objective: tr("Versions of {name}", { name: record.name }),
          rows: learned.versions(versionsOf).map((v) => ({
            id: v.id,
            text: tr("Version {rev} · {count} steps", {
              rev: v.rev,
              count: v.steps ?? 0,
            }),
          })),
        };
    }
    return out;
  }

  return {
    acts: procActs,
    stepActs,
    words,
    act,
    step,
    view,
    // The emergency stop, hiding the bar and quitting: blanks are wiped.
    cancel() {
      if (pending) pending.values.fill("");
      pending = null;
      tried = null;
    },
    waiting: () => !!fresh(),
  };
}

module.exports = { createReplayWiring, procActs, stepActs, refusals, tryWords };
