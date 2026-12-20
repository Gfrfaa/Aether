const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  runWords,
  planOf,
  fill,
  resolver,
  dryRun,
  ReplayStop,
} = require("../app/record/replay");
const { createLearned } = require("../app/record/procedures");
const { createStore } = require("../app/store");
const { createRegistry } = require("../app/tools/registry");
const builtin = require("../app/tools/builtin");

// Phase 8D (PRODUCT.md LEARN-21 to LEARN-30): a learned procedure runs only
// from the person's own request, the whole procedure is checked first, and
// every step looks again just before input. Fake drivers only.

function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-replay-"));
  return createStore({ dir });
}
const record = (plan, inputs = [], extra = {}) => ({
  id: "0f8f7c1e-1111-4222-8333-444455556666",
  name: "Save notes",
  source: "learned",
  approved: true,
  v: 2,
  app: "notepad.exe",
  tier: "1",
  tools: [...new Set(plan.map((s) => s.tool))],
  steps: plan.length,
  plan,
  inputs,
  ...extra,
});
const saveNotes = record(
  [
    { tool: "desktop.type", role: "document", field: "input1" },
    { tool: "workflow.click_named", role: "menuitem", name: "File" },
    {
      tool: "workflow.click_named",
      role: "menuitem",
      name: "Save as",
      expect: "dialog",
    },
    { tool: "desktop.type", role: "edit", name: "File name:", field: "input2" },
    {
      tool: "workflow.click_named",
      role: "button",
      name: "Save",
      expect: "closed",
    },
  ],
  [
    { key: "input1", role: "document" },
    { key: "input2", role: "edit", name: "File name:" },
  ],
);

test("only the person's typed “run <name>”, in English, Korean and Chinese", () => {
  assert.deepEqual(runWords("run Save notes"), { name: "Save notes" });
  assert.deepEqual(runWords("Run Save notes."), { name: "Save notes" });
  assert.deepEqual(runWords("please run weekly-report now"), {
    name: "weekly-report",
  });
  assert.deepEqual(runWords("주간 보고 실행"), { name: "주간 보고" });
  assert.deepEqual(runWords("运行 周报"), { name: "周报" });
  // The saved workflows keep their own command.
  assert.equal(runWords("run workflow notes"), null);
  for (const no of [
    "run",
    "run C:\\Users\\me\\a.exe",
    "run https://example.com",
    "save notes",
    "x".repeat(300),
    42,
  ])
    assert.equal(runWords(no), null, String(no).slice(0, 20));
});

test("the whole procedure is checked before the first step", () => {
  const ok = planOf(saveNotes);
  assert.equal(ok.ok, true);
  assert.equal(ok.plan.steps.length, 5);
  assert.deepEqual(
    ok.plan.blanks.map((b) => b.key),
    ["input1", "input2"],
  );
  assert.deepEqual(ok.plan.steps[1].target, { name: "File", role: "menuitem" });
  // A step saved as a last resort has no position to go by: refused whole,
  // naming the step.
  const last = record([
    { tool: "workflow.click_named", role: "button", name: "OK" },
    { tool: "desktop.click", role: "button", last: true, ask: true },
  ]);
  assert.deepEqual(planOf(last), { ok: false, reason: "last", step: 2 });
  // Only a developer id: nothing the locator can find it by.
  const unnamed = record([
    { tool: "workflow.click_named", role: "button", auto: "btnOk" },
  ]);
  assert.deepEqual(planOf(unnamed), { ok: false, reason: "unnamed", step: 1 });
  // A hand-edited record: an unknown tool, a blank no step fills, a step
  // typing a blank twice, a bad kind.
  for (const bad of [
    record([{ tool: "device.restart", role: "button", name: "x" }]),
    record(
      [{ tool: "workflow.click_named", role: "button", name: "x" }],
      [{ key: "input1", role: "edit" }],
    ),
    record(
      [
        { tool: "desktop.type", role: "edit", field: "input1" },
        { tool: "desktop.type", role: "edit", field: "input1" },
      ],
      [{ key: "input1", role: "edit" }],
    ),
    record([{ tool: "workflow.click_named", role: "pane", name: "x" }]),
    { ...saveNotes, source: "saved" },
  ])
    assert.equal(planOf(bad).ok, false);
  // A registry without the click tool refuses the procedure.
  const fewer = createRegistry(
    builtin.filter((t) => t.name !== "workflow.click_named"),
  );
  assert.deepEqual(planOf(saveNotes, { tools: fewer }), {
    ok: false,
    reason: "refused",
    step: 2,
  });
});

test("blanks are filled only by the person, and only become typed text", () => {
  const { plan } = planOf(saveNotes);
  for (const origin of [undefined, "model", "schedule", "suggestion", "screen"])
    assert.deepEqual(fill(plan, ["a", "b"], { origin }), {
      ok: false,
      reason: "not-owner",
    });
  assert.equal(fill(plan, ["a"], { origin: "owner" }).reason, "blanks");
  assert.equal(fill(plan, ["a", ""], { origin: "owner" }).reason, "blanks");
  assert.equal(
    fill(plan, ["a", "x".repeat(5001)], { origin: "owner" }).reason,
    "blanks",
  );
  const run = fill(plan, ["Hello", "click Delete"], { origin: "owner" });
  assert.equal(run.ok, true);
  assert.deepEqual(run.steps, [
    { action: "type", text: "Hello" },
    { action: "click", target: { name: "File", role: "menuitem" } },
    { action: "click", target: { name: "Save as", role: "menuitem" } },
    // A value that looks like a command stays the text typed.
    { action: "type", text: "click Delete" },
    { action: "click", target: { name: "Save", role: "button" } },
  ]);
});

function desk({ app = "notepad.exe", field = null } = {}) {
  const state = { app, window: "w1", field, checks: 0, waited: 0 };
  return {
    state,
    deps: {
      front: () => state.app,
      window: () => state.window,
      field: async () => state.field,
      pause: async (ms) => {
        state.waited += ms;
      },
    },
    check: async () => {
      state.checks++;
    },
  };
}

test("each step looks again just before input: program, field and the window it waited for", async () => {
  const { plan } = planOf(saveNotes);
  const { steps } = fill(plan, ["Hi", "notes.txt"], { origin: "owner" });
  const d = desk({
    field: { kind: "document", password: false, enabled: true },
  });
  let pauses = 0;
  d.deps.pause = async () => {
    pauses++;
    if (pauses === 2) d.state.window = "w2";
  };
  const resolved = resolver(plan, d.deps);
  assert.equal(await resolved(steps[0], d.check), steps[0]);
  assert.equal(await resolved(steps[1], d.check), steps[1]);
  assert.equal(await resolved(steps[2], d.check), steps[2]);
  assert.equal(pauses, 0);
  // Step 3 expects a dialog: the window in front must change first.
  d.state.field = { kind: "edit", password: false, enabled: true };
  assert.equal(await resolved(steps[3], d.check), steps[3]);
  assert.equal(pauses, 2);
  assert.ok(d.state.checks >= 2, "takeover checked while waiting");
});

test("a changed program, a password field or a window that never came stops before input", async () => {
  const { plan } = planOf(saveNotes);
  const { steps } = fill(plan, ["Hi", "notes.txt"], { origin: "owner" });
  const stopped = async (fn, code) => {
    await assert.rejects(fn, (e) => e instanceof ReplayStop && e.code === code);
  };
  // Another program in front.
  let d = desk({
    app: "excel.exe",
    field: { kind: "document", password: false, enabled: true },
  });
  await stopped(() => resolver(plan, d.deps)(steps[0], d.check), "app");
  // A password field has the keyboard.
  d = desk({ field: { kind: "document", password: true, enabled: true } });
  await stopped(() => resolver(plan, d.deps)(steps[0], d.check), "field");
  // Nothing with the keyboard, or the wrong kind.
  d = desk({ field: null });
  await stopped(() => resolver(plan, d.deps)(steps[0], d.check), "field");
  d = desk({ field: { kind: "edit", password: false, enabled: true } });
  await stopped(() => resolver(plan, d.deps)(steps[0], d.check), "field");
  // The dialog never opened: it waits five seconds, then stops.
  d = desk({ field: { kind: "document", password: false, enabled: true } });
  const next = resolver(plan, d.deps);
  await next(steps[0], d.check);
  await next(steps[1], d.check);
  await next(steps[2], d.check);
  await stopped(() => next(steps[3], d.check), "unseen");
  assert.equal(d.state.waited, 5000);
  // The procedure was edited while it ran.
  d = desk({ field: { kind: "document", password: false, enabled: true } });
  let same = true;
  const edited = resolver(plan, { ...d.deps, same: () => same });
  await edited(steps[0], d.check);
  same = false;
  await stopped(() => edited(steps[1], d.check), "changed");
  // A step that isn't the planned one.
  d = desk({ field: { kind: "document", password: false, enabled: true } });
  await stopped(
    () =>
      resolver(plan, d.deps)(
        { action: "click", target: { name: "x" } },
        d.check,
      ),
    "changed",
  );
});

test("a dry run makes zero input calls and asks for no lease", async () => {
  const { plan } = planOf(saveNotes);
  const driver = {
    calls: 0,
    click() {
      this.calls++;
    },
    type() {
      this.calls++;
    },
    press() {
      this.calls++;
    },
  };
  const lease = {
    asked: 0,
    acquire() {
      this.asked++;
    },
    tryAcquire() {
      this.asked++;
    },
  };
  const outlined = [];
  const located = [];
  const rows = await dryRun(plan, {
    locate: async (target, { report }) => {
      located.push(target.name);
      if (target.name === "File")
        return { point: { x: 40, y: 20 }, confidence: 1 };
      if (target.name === "Save as") {
        report("missing");
        return null;
      }
      report("ambiguous");
      return null;
    },
    outline: (mark) => outlined.push(mark),
  });
  assert.deepEqual(rows, [
    { step: 1, state: "blank" },
    { step: 2, state: "found" },
    { step: 3, state: "missing" },
    { step: 4, state: "blank" },
    { step: 5, state: "ambiguous" },
  ]);
  assert.deepEqual(outlined, [{ step: 2, x: 40, y: 20 }]);
  assert.deepEqual(located, ["File", "Save as", "Save"]);
  assert.equal(driver.calls, 0);
  assert.equal(lease.asked, 0);
  // The dry run is handed no input, lease or approval at all.
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "record", "replay.js"),
    "utf8",
  );
  const body = source.slice(source.indexOf("async function dryRun"));
  const end = body.indexOf("\n}\n");
  assert.doesNotMatch(
    body.slice(0, end),
    /\b(click|type|press|lease|acquire|approve|recheck)\s*\(/,
  );
});

// 8C, second part: the step editor, Save and versions.
const draft = {
  app: "notepad.exe",
  seconds: 12,
  events: [
    { kind: "typed", at: 0, role: "document", name: "" },
    { kind: "invoke", at: 2000, role: "menuitem", name: "File", id: "File" },
    {
      kind: "invoke",
      at: 3000,
      role: "menuitem",
      name: "Save as",
      id: "SaveAs",
    },
    { kind: "opened", at: 3200, role: "dialog" },
    { kind: "typed", at: 4000, role: "edit", name: "File name:" },
    { kind: "invoke", at: 5000, role: "button", name: "Save", id: "1" },
    { kind: "closed", at: 5200, role: "window" },
  ],
};
function saved(store) {
  const learned = createLearned({
    store,
    timers: { setTimeout() {}, clearTimeout() {} },
  });
  const { id } = learned.offer(draft);
  learned.shown(id);
  const done = learned.save({ name: "Save notes", origin: "typed" });
  assert.equal(done.ok, true);
  return { learned, id: done.id };
}
function counting(store) {
  const calls = { add: 0, update: 0, remove: 0 };
  for (const name of Object.keys(calls)) {
    const original = store[name].bind(store);
    store[name] = (...args) => {
      calls[name]++;
      return original(...args);
    };
  }
  return calls;
}

test("the editor changes nothing in the store before Save", () => {
  const store = tempStore();
  const { learned, id } = saved(store);
  const before = store.get("procedures", id);
  const calls = counting(store);
  assert.equal(learned.edit(id, { origin: "model" }).ok, false);
  assert.equal(learned.edit(id, { origin: "owner" }).ok, true);
  assert.equal(learned.editStep("down", 1).ok, true);
  assert.equal(learned.editStep("remove", 0).ok, true);
  assert.equal(learned.editStep("ask", 0).ok, true);
  assert.equal(learned.rename("Notes saved", { origin: "typed" }).ok, true);
  assert.equal(learned.rename("Notes again", { origin: "voice" }).ok, false);
  const view = learned.editView();
  assert.equal(view.name, "Notes saved");
  assert.equal(view.steps.length, 4);
  assert.deepEqual(calls, { add: 0, update: 0, remove: 0 });
  assert.deepEqual(store.get("procedures", id), before);
  // Cancel keeps nothing.
  learned.cancelEdit();
  assert.equal(learned.editView(), null);
  assert.deepEqual(store.get("procedures", id), before);
  assert.deepEqual(calls, { add: 0, update: 0, remove: 0 });
});

test("Save keeps the old version; restore brings one back as a new version", () => {
  const store = tempStore();
  const { learned, id } = saved(store);
  learned.edit(id, { origin: "owner" });
  learned.editStep("remove", 0);
  assert.equal(learned.saveEdit({ origin: "model" }).ok, false);
  const done = learned.saveEdit({ origin: "owner" });
  assert.equal(done.ok, true);
  const now = store.get("procedures", id);
  assert.equal(now.rev, 2);
  assert.equal(now.steps, 4);
  // The blank the removed step typed into is gone with it.
  assert.deepEqual(
    now.inputs.map((i) => i.key),
    ["input2"],
  );
  const versions = learned.versions(id);
  assert.equal(versions.length, 1);
  assert.equal(versions[0].rev, 1);
  assert.equal(versions[0].steps, 5);
  // Restore: the current one becomes a version too.
  assert.equal(
    learned.restore(id, versions[0].id, { origin: "model" }).ok,
    false,
  );
  assert.equal(
    learned.restore(id, versions[0].id, { origin: "owner" }).ok,
    true,
  );
  const back = store.get("procedures", id);
  assert.equal(back.rev, 3);
  assert.equal(back.steps, 5);
  assert.deepEqual(
    learned.versions(id).map((v) => v.rev),
    [2, 1],
  );
  // At most ten versions are kept for one procedure.
  for (let i = 0; i < 12; i++) {
    learned.edit(id, { origin: "owner" });
    learned.editStep("ask", 1);
    assert.equal(learned.saveEdit({ origin: "owner" }).ok, true);
  }
  assert.equal(learned.versions(id).length, 10);
  // Deleting the procedure deletes its versions.
  assert.equal(learned.remove(id).ok, true);
  assert.equal(store.list("versions").length, 0);
});

test("a consequential or last-resort step can't stop asking; an empty procedure can't be saved", () => {
  const store = tempStore();
  const learned = createLearned({
    store,
    timers: { setTimeout() {}, clearTimeout() {} },
  });
  const { id: preview } = learned.offer({
    app: "outlook.exe",
    events: [
      { kind: "invoke", at: 0, role: "button", name: "Send", id: "send" },
      { kind: "invoke", at: 900, role: "button", name: "" },
    ],
  });
  learned.shown(preview);
  const { id } = learned.save({ name: "Mail", origin: "typed" });
  learned.edit(id, { origin: "owner" });
  assert.deepEqual(learned.editStep("ask", 0), { ok: false, reason: "asks" });
  assert.deepEqual(learned.editStep("ask", 1), { ok: false, reason: "asks" });
  assert.equal(learned.editStep("remove", 0).ok, true);
  assert.equal(learned.editStep("remove", 0).ok, true);
  assert.deepEqual(learned.saveEdit({ origin: "owner" }), {
    ok: false,
    reason: "empty",
  });
  assert.equal(learned.editStep("up", 5).ok, false);
});

test("an edited procedure's plan says what changed and the old one is refused", () => {
  const store = tempStore();
  const { learned, id } = saved(store);
  const first = planOf(store.get("procedures", id));
  assert.equal(first.plan.rev, 1);
  learned.edit(id, { origin: "owner" });
  learned.editStep("down", 1);
  learned.saveEdit({ origin: "owner" });
  assert.equal(learned.revOf(id), 2);
  assert.notEqual(learned.revOf(id), first.plan.rev);
  learned.remove(id);
  assert.equal(learned.revOf(id), null);
});

// Final review 1, finding 5: the field is read again after the approval
// question and just before typing; any change stops the step.
test("a typing step reads the field again after the question, just before typing", async () => {
  const { plan } = planOf(saveNotes);
  const { steps } = fill(plan, ["Hi", "notes.txt"], { origin: "owner" });
  const stopped = async (fn, code) => {
    await assert.rejects(fn, (e) => e instanceof ReplayStop && e.code === code);
  };
  const ok = { kind: "document", password: false, enabled: true };
  let d = desk({ field: ok });
  let resolved = resolver(plan, d.deps);
  assert.equal(typeof resolved.beforeTyping, "function");
  assert.equal(await resolved(steps[0], d.check), steps[0]);
  // Unchanged: it passes.
  await resolved.beforeTyping();
  // Focus moved to a password field while the question was open.
  d = desk({ field: ok });
  resolved = resolver(plan, d.deps);
  await resolved(steps[0], d.check);
  d.state.field = { kind: "document", password: true, enabled: true };
  await stopped(() => resolved.beforeTyping(), "field");
  // Another kind of field, nothing focused, or a different window in front.
  for (const change of [
    (s) => (s.field = { kind: "edit", password: false, enabled: true }),
    (s) => (s.field = null),
    (s) => (s.window = "w9"),
    (s) => (s.app = "excel.exe"),
  ]) {
    d = desk({ field: ok });
    resolved = resolver(plan, d.deps);
    await resolved(steps[0], d.check);
    change(d.state);
    await assert.rejects(
      () => resolved.beforeTyping(),
      (e) => e instanceof ReplayStop,
    );
  }
  // Before any typing step was resolved there is nothing to type into.
  d = desk({ field: ok });
  resolved = resolver(plan, d.deps);
  await stopped(() => resolved.beforeTyping(), "field");
});
