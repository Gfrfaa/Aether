const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createLearned } = require("../app/record/procedures");
const {
  createReplayWiring,
  procActs,
  stepActs,
} = require("../app/record/replay-wiring");
const { createStore } = require("../app/store");
const { Tasks } = require("../app/task");
const { placement } = require("../app/checkpoint");
const { candidates } = require("../app/suggest");

// Phase 8D wiring: Run, blanks, the editor's buttons, the dry run, and the
// static rules main.js, preload.js, the scheduler and suggestions keep.
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");

function tempDir() {
  return fs.mkdtempSync(path.join(os.tmpdir(), "aether-rwire-"));
}
const notes = {
  app: "notepad.exe",
  events: [
    { kind: "typed", at: 0, role: "document", name: "" },
    { kind: "invoke", at: 2000, role: "menuitem", name: "File", id: "File" },
    { kind: "invoke", at: 3000, role: "menuitem", name: "Save", id: "Save" },
  ],
};
function setup({ draft = notes, name = "Save notes" } = {}) {
  const store = createStore({ dir: tempDir() });
  const learned = createLearned({
    store,
    timers: { setTimeout() {}, clearTimeout() {} },
  });
  const { id: preview } = learned.offer(draft);
  learned.shown(preview);
  const { id } = learned.save({ name, origin: "typed" });
  const log = { started: [], notes: [], refresh: [], tried: [] };
  const wire = createReplayWiring({
    learned,
    tr: (text, values = {}) =>
      text.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m),
    refresh: (open) => log.refresh.push(open),
    note: (text) => log.notes.push(text),
    start: (run) => log.started.push(run),
    tryOut: async (plan) => {
      log.tried.push(plan.name);
      return [{ step: 1, state: "blank" }];
    },
  });
  return { store, learned, id, wire, log };
}

test("a run starts only after the person typed every blank and pressed Run", () => {
  const s = setup();
  assert.equal(s.wire.words("run Save notes"), true);
  assert.equal(s.log.started.length, 0);
  const { blanks } = s.wire.view(() => "");
  assert.equal(blanks.ready, false);
  // The next typed words are the blank's value, exactly as typed.
  assert.equal(s.wire.words("  Dear team, see you at 9  "), true);
  assert.equal(s.log.started.length, 0);
  assert.equal(s.wire.view(() => "").blanks.ready, true);
  // Run names the waiting run; anything else is ignored.
  s.wire.act("proc-go", "run-999");
  assert.equal(s.log.started.length, 0);
  s.wire.act("proc-go", blanks.id);
  assert.equal(s.log.started.length, 1);
  const [run] = s.log.started;
  assert.equal(run.plan.id, s.id);
  assert.deepEqual(run.steps[0], {
    action: "type",
    text: "  Dear team, see you at 9  ",
  });
  assert.equal(run.same(), true);
  // The values are gone from the wiring once the run started.
  assert.equal(s.wire.view(() => "").blanks, undefined);
  // An edit made while it runs stops it before its next step.
  s.learned.edit(s.id, { origin: "owner" });
  s.learned.editStep("ask", 1);
  s.learned.saveEdit({ origin: "owner" });
  assert.equal(run.same(), false);
});

test("cancel, an unknown name, the emergency stop and the time limit start nothing", () => {
  const s = setup();
  assert.equal(s.wire.words("run Something else"), false);
  assert.equal(s.wire.words("open notepad"), false);
  s.wire.words("run save notes");
  assert.equal(s.wire.words("cancel"), true);
  assert.equal(s.wire.waiting(), false);
  s.wire.words("run save notes");
  s.wire.words("text");
  s.wire.cancel();
  assert.equal(s.wire.waiting(), false);
  assert.equal(s.log.started.length, 0);
  let clock = 0;
  const timed = createReplayWiring({
    learned: s.learned,
    tr: (t) => t,
    now: () => clock,
    start: () => s.log.started.push("late"),
  });
  timed.words("run Save notes");
  timed.words("text");
  clock = 6 * 60_000;
  assert.equal(timed.waiting(), false);
  timed.act("proc-go", "run-1");
  assert.equal(s.log.started.length, 0);
});

test("a procedure with no blanks runs from the typed words; a last-resort step refuses with its number", () => {
  const s = setup({
    draft: {
      app: "notepad.exe",
      events: [
        { kind: "invoke", at: 0, role: "menuitem", name: "File" },
        { kind: "invoke", at: 900, role: "menuitem", name: "Save" },
      ],
    },
    name: "Quick save",
  });
  s.wire.words("run quick save");
  assert.equal(s.log.started.length, 1);
  assert.deepEqual(s.log.started[0].steps, [
    { action: "click", target: { name: "File", role: "menuitem" } },
    { action: "click", target: { name: "Save", role: "menuitem" } },
  ]);
  const t = setup({
    draft: {
      app: "notepad.exe",
      events: [
        { kind: "invoke", at: 0, role: "menuitem", name: "File" },
        { kind: "invoke", at: 900, role: "button", name: "" },
      ],
    },
    name: "Odd one",
  });
  t.wire.act("proc-run", t.id);
  assert.equal(t.log.started.length, 0);
  assert.match(t.log.notes.at(-1), /^Step 2 can only be found by where it was/);
  // A dry run says the same, and runs nothing.
  t.wire.act("proc-try", t.id);
  assert.equal(t.log.tried.length, 0);
});

test("the dry run calls tryOut only, and the editor's buttons change memory only", async () => {
  const s = setup();
  s.wire.act("proc-try", s.id);
  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(s.log.tried, ["Save notes"]);
  assert.equal(s.log.started.length, 0);
  assert.deepEqual(s.wire.view(() => "").tried.rows, [
    "1. Types the blank into the field that has the keyboard.",
  ]);
  const before = JSON.stringify(s.store.list("procedures"));
  s.wire.act("proc-edit", s.id);
  const { editing } = s.wire.view((line, i) => String(i));
  assert.equal(editing.steps.length, 3);
  s.wire.step("step-down", 0);
  s.wire.step("step-remove", 2);
  s.wire.step("step-nope", 0);
  s.wire.step("step-up", 1.5);
  assert.equal(s.wire.words("rename to Notes saved"), true);
  assert.equal(JSON.stringify(s.store.list("procedures")), before);
  s.wire.act("edit-save", editing.id);
  const after = s.store.get("procedures", s.id);
  assert.equal(after.name, "Notes saved");
  assert.equal(after.steps, 2);
  assert.equal(after.rev, 2);
  s.wire.act("proc-versions", s.id);
  const { versions } = s.wire.view(() => "");
  assert.equal(versions.rows.length, 1);
  s.wire.act("proc-restore", versions.rows[0].id);
  assert.equal(s.store.get("procedures", s.id).steps, 3);
  assert.equal(s.log.started.length, 0);
});

test("main.js: only the typed command and the task list's buttons reach the wiring", () => {
  const main = source("main.js");
  const handler = main.slice(main.indexOf('ipcMain.on("command"'));
  const body = handler.slice(0, handler.indexOf("\n});"));
  assert.match(body, /procedureRuns\(\)\.words\(input\)/);
  assert.equal([...main.matchAll(/\.words\(input\)/g)].length, 1);
  // The editor's channel: the bar, one known act and a step's place.
  const at = main.indexOf('ipcMain.on("procedure"');
  assert.ok(at > 0);
  const channel = main.slice(at, main.indexOf("\n});\n", at));
  assert.match(
    channel,
    /if \(!fromBar\(event\) \|\| !stepActs\.includes\(act\)\) return;/,
  );
  assert.match(channel, /!Number\.isInteger\(index\)/);
  assert.doesNotMatch(channel, /approve|review|permission|start/i);
  // A run goes through runBatch() with a resolver, so every input step asks
  // (Q12, option a), and names the procedure as the task's parent.
  const runner = main.slice(main.indexOf("function runLearned("));
  const fn = runner.slice(0, runner.indexOf("\n}\n"));
  assert.match(
    fn,
    /runBatch\(steps, false, resolveStep, \{ own: true, task \}\)/,
  );
  assert.match(
    main,
    /newTask\(input, resumed, learnedRun\?\.plan\.id \?\? null\)/,
  );
  // A dry run never takes the lease and never calls runBatch().
  const trying = main.slice(main.indexOf("async function tryLearned("));
  const tryBody = trying.slice(0, trying.indexOf("\n}\n"));
  assert.doesNotMatch(tryBody, /inputLease|runBatch|execute\(|act\(|release\(/);
  // None of these starts a run by itself. A click on an offer's card does, in
  // main.js, through the same act as Run in the task list.
  assert.match(main, /canRun: \(\) => process\.platform === "win32"/);
  for (const name of [
    "suggest.js",
    "suggest-wiring.js",
    "scheduler.js",
    "schedule.js",
  ]) {
    const text = source(name);
    assert.doesNotMatch(text, /replay|runLearned|procedureRuns|proc-go/, name);
  }
  const preload = source("preload.js");
  for (const act of [...procActs]) assert.ok(preload.includes(`"${act}"`), act);
  assert.match(preload, /name === "procedure"/);
  for (const act of stepActs) assert.ok(preload.includes(`"${act}"`), act);
});

test("a run's task names the procedure as its parent, and history keeps it", () => {
  const tasks = new Tasks();
  const task = tasks.create({
    objective: "Run Save notes",
    parent: "0f8f7c1e-1111-4222-8333-444455556666",
  });
  assert.equal(task.parent, "0f8f7c1e-1111-4222-8333-444455556666");
  assert.equal(placement(task).parent, task.parent);
});

test("usual times counts the procedure's own runs; a click by name is a click", () => {
  const DAY = 24 * 3600e3;
  const now = new Date(2026, 11, 21, 10, 0).getTime();
  const procedure = {
    id: "p1",
    name: "Save notes",
    approved: true,
    plan: [
      { tool: "workflow.click_named", role: "menuitem" },
      { tool: "desktop.type", role: "edit" },
    ],
  };
  const runs = [7, 5, 2].map((days) => ({
    status: "done",
    parent: "p1",
    tools: ["click"],
    startedAt: now - days * DAY + 10 * 60e3,
    endedAt: now - days * DAY + 11 * 60e3,
  }));
  const out = candidates({
    tasks: runs,
    procedures: [procedure],
    now,
    canRun: true,
  });
  assert.equal(out[0]?.kind, "usual");
  // The same steps done by hand are covered by the procedure: no "repeat".
  const byHand = [3, 2, 1].map((days) => ({
    status: "done",
    tools: ["click", "type"],
    startedAt: now - days * DAY,
    endedAt: now - days * DAY + 60e3,
  }));
  assert.deepEqual(
    candidates({
      tasks: byHand,
      procedures: [procedure],
      now,
    }),
    [],
  );
});

test("a store file written before `versions` existed loads, and gains it empty", () => {
  const dir = tempDir();
  const first = createStore({ dir });
  assert.equal(first.add("tasks", { status: "done", startedAt: 1 }).ok, true);
  const file = path.join(dir, "store.json");
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  delete data.collections.versions;
  fs.writeFileSync(file, JSON.stringify(data));
  const again = createStore({ dir });
  assert.equal(again.list("tasks").length, 1);
  assert.deepEqual(again.list("versions"), []);
});

test("an edit that the registry refuses can't be saved", () => {
  const s = setup();
  s.learned.edit(s.id, { origin: "owner" });
  s.learned.editStep("ask", 1);
  // A step made unrunnable behind the editor's back (a hand-edited copy).
  const view = s.learned.editView();
  assert.equal(view.steps.length, 3);
  const record = s.store.get("procedures", s.id);
  record.plan[1].tool = "device.restart";
  s.store.update("procedures", s.id, { plan: record.plan });
  s.learned.edit(s.id, { origin: "owner" });
  s.learned.editStep("ask", 2);
  assert.deepEqual(s.learned.saveEdit({ origin: "owner" }), {
    ok: false,
    reason: "refused",
  });
  assert.equal(s.store.get("procedures", s.id).rev, undefined);
});

// Final review 1, finding 5: a learned run's typing step hands the
// resolver's own field recheck to guard.before() as beforeTyping, which the
// guard calls after the approval and just before the keys.
test("main.js: a learned run's typing step reads its field again after the question", () => {
  const main = source("main.js");
  const at = main.indexOf("async function execute(");
  const body = main.slice(at, main.indexOf("\n}\n", at));
  assert.match(
    body,
    /a === "type" && typeof resolveStep\?\.beforeTyping === "function"\s*\? resolveStep\.beforeTyping/,
  );
  assert.match(body, /guard\.before\(s, check, \{[^}]*beforeTyping,/s);
  const guard = fs.readFileSync(
    path.join(__dirname, "../app/controls/guard.js"),
    "utf8",
  );
  // In the guard, beforeTyping runs after the question is answered.
  assert.ok(
    guard.indexOf("await beforeTyping();") >
      guard.indexOf("const answer = await this.approve(proposal);"),
  );
});
