const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { compile, words, clean } = require("../app/record/compile");
const { roles } = require("../app/record/watch");
const { collections } = require("../app/store");
const { registry, createRegistry } = require("../app/tools/registry");

// Phase 8B (PRODUCT.md LEARN-10 to LEARN-14): golden drafts in, procedures
// out. Drafts are what app/record/session.js hands back on Stop.
const secretText = "hunter2-correct-horse";
const fakeTitle = "Quarterly plan - Notepad";
const fakeFile = "Budget 2027.xlsx";

const ev = (kind, at, role, name, id) => {
  const e = { kind, at, role };
  if (name !== undefined) e.name = name;
  if (id) e.id = id;
  return e;
};
const notepadSaveAs = {
  app: "notepad.exe",
  seconds: 21,
  events: [
    ev("focus", 0, "document", ""),
    ev("typed", 400, "document", ""),
    ev("focus", 3000, "menuitem", "File", "File"),
    ev("invoke", 3200, "menuitem", "File", "File"),
    ev("select", 3300, "menuitem", "File", "File"),
    ev("invoke", 4000, "menuitem", "Save as", "SaveAs"),
    { kind: "opened", at: 4300, role: "dialog" },
    ev("focus", 4400, "edit", "File name:"),
    ev("typed", 5000, "edit", "File name:"),
    ev("focus", 6000, "button", "Save", "1"),
    ev("typed", 6500, "edit", "File name:"),
    ev("invoke", 7000, "button", "Save", "1"),
    { kind: "closed", at: 7300, role: "window" },
  ],
};

test("a recording becomes version 2 registry steps: noise gone, typing a parameter, outcomes added", () => {
  const result = compile(notepadSaveAs);
  assert.equal(result.ok, true);
  assert.deepEqual(JSON.parse(JSON.stringify(result.procedure)), {
    v: 2,
    app: "notepad.exe",
    tier: "1",
    steps: [
      { tool: "desktop.type", role: "document", field: "input1" },
      {
        tool: "workflow.click_named",
        role: "menuitem",
        name: "File",
        auto: "File",
      },
      {
        tool: "workflow.click_named",
        role: "menuitem",
        name: "Save as",
        auto: "SaveAs",
        expect: "dialog",
      },
      {
        tool: "desktop.type",
        role: "edit",
        name: "File name:",
        field: "input2",
      },
      {
        tool: "workflow.click_named",
        role: "button",
        name: "Save",
        auto: "1",
        expect: "closed",
      },
    ],
    fields: [
      { key: "input1", role: "document" },
      { key: "input2", role: "edit", name: "File name:" },
    ],
  });
  // Every step is a registry call check() accepts.
  assert.ok(Object.isFrozen(result.procedure));
});

test("a dialog opened and cancelled straight away is a mis-click and goes", () => {
  const result = compile({
    app: "notepad.exe",
    seconds: 9,
    events: [
      ev("invoke", 0, "menuitem", "Print", "Print"),
      { kind: "opened", at: 300, role: "dialog" },
      ev("invoke", 900, "button", "Cancel", "2"),
      { kind: "closed", at: 1000, role: "window" },
      ev("invoke", 2000, "button", "Bold", "Bold"),
      { kind: "opened", at: 2100, role: "window" },
      { kind: "closed", at: 2200, role: "window" },
    ],
  });
  assert.deepEqual(
    result.procedure.steps.map((s) => s.name),
    ["Bold"],
  );
  assert.equal(result.procedure.steps[0].expect, undefined);
});

test("a compile never emits a step found only by position without marking it last resort and asking", () => {
  const result = compile({
    app: "explorer.exe",
    seconds: 5,
    events: [
      ev("select", 0, "listitem", ""),
      ev("select", 1500, "tab", ""),
      ev("invoke", 2000, "button", "Delete", "Delete"),
      ev("invoke", 3000, "button", "Send now", ""),
    ],
  });
  const steps = result.procedure.steps;
  for (const step of steps)
    if (!step.name && !step.auto) {
      assert.equal(step.tool, "desktop.click");
      assert.equal(step.last, true);
      assert.equal(step.ask, true);
    } else assert.notEqual(step.tool, "desktop.click");
  assert.equal(steps.filter((s) => s.last).length, 2);
  // Consequential names always ask first (app/controls/cost.js).
  assert.equal(steps[2].ask, true);
  assert.equal(steps[3].ask, true);
});

test("nothing typed, no title, no file name and no address survive a compile", () => {
  const result = compile({
    app: "notepad.exe",
    seconds: 4,
    // A draft that somehow carries what it must not: extra keys, a path as a
    // name, an address, a title, typed text.
    events: [
      {
        ...ev("typed", 0, "edit", "Name"),
        text: secretText,
        value: secretText,
      },
      ev("invoke", 500, "button", fakeFile),
      ev("invoke", 1600, "button", "C:\\Users\\me\\x.txt"),
      ev("invoke", 2700, "link", "https://example.com/a"),
      { kind: "opened", at: 2800, role: "dialog", title: fakeTitle },
      { kind: "weird", at: 2900, role: "button", name: "x" },
      ev("invoke", 3000, "button", "OK", "1"),
    ],
  });
  assert.equal(result.ok, true);
  const text = JSON.stringify(result.procedure);
  for (const banned of [
    secretText,
    fakeTitle,
    fakeFile,
    "Users",
    "example.com",
    "weird",
  ])
    assert.ok(!text.includes(banned), banned);
  // The names that could not be kept become last-resort steps.
  assert.equal(result.procedure.steps.filter((s) => s.last).length, 3);
});

test("an empty, a broken or a too-long draft gives no procedure", () => {
  assert.deepEqual(compile(null), { ok: false, reason: "empty" });
  assert.deepEqual(compile({ app: "notepad.exe", events: [] }), {
    ok: false,
    reason: "empty",
  });
  assert.deepEqual(
    compile({
      app: "C:\\x\\notepad.exe",
      events: [ev("invoke", 0, "button", "OK")],
    }),
    { ok: false, reason: "app" },
  );
  const only = compile({
    app: "notepad.exe",
    events: [
      ev("focus", 0, "button", "OK"),
      { kind: "opened", at: 1, role: "window" },
    ],
  });
  assert.deepEqual(only, { ok: false, reason: "empty" });
  const many = Array.from({ length: 41 }, (_, i) =>
    ev("invoke", i * 1000, "button", "Next", "next"),
  );
  assert.deepEqual(compile({ app: "setup.exe", events: many }), {
    ok: false,
    reason: "long",
  });
});

test("every step is checked by the registry: a registry without the tool refuses the whole compile", () => {
  const without = createRegistry(
    registry.list().filter((t) => t.name !== "desktop.type"),
  );
  assert.deepEqual(compile(notepadSaveAs, { tools: without }), {
    ok: false,
    reason: "refused",
  });
  for (const step of compile(notepadSaveAs).procedure.steps)
    assert.ok(registry.has(step.tool), step.tool);
});

test("noise: focus moves, double reports and split typing", () => {
  const out = clean([
    { kind: "focus", at: 0, role: "edit", name: "", id: "" },
    { kind: "typed", at: 10, role: "edit", name: "A", id: "" },
    { kind: "focus", at: 20, role: "button", name: "B", id: "" },
    { kind: "typed", at: 30, role: "edit", name: "A", id: "" },
    { kind: "invoke", at: 40, role: "button", name: "B", id: "b" },
    { kind: "select", at: 100, role: "button", name: "B", id: "b" },
    { kind: "invoke", at: 2000, role: "button", name: "B", id: "b" },
  ]);
  assert.deepEqual(
    out.map((e) => e.kind + ":" + e.at),
    ["typed:10", "invoke:40", "invoke:2000"],
  );
});

test("the preview in words names each step, its outcome and when it asks", () => {
  const lines = words(compile(notepadSaveAs).procedure);
  assert.equal(lines.length, 5);
  assert.equal(lines[0].key, "Type into a field: you fill this in each time.");
  assert.equal(lines[2].key, "Click “{name}”.");
  assert.equal(lines[2].then, "Then wait for a dialog.");
  assert.equal(lines[4].then, "Then wait for it to close.");
  assert.deepEqual(lines[3].vars, { name: "File name:" });
});

test("the store's control kinds are the helper's, and compile.js is pure", () => {
  assert.deepEqual(collections.procedures.fields.plan.of.role.values, [
    ...roles,
  ]);
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "record", "compile.js"),
    "utf8",
  );
  for (const banned of [
    "child_process",
    "node:fs",
    'require("fs")',
    "electron",
    "fetch(",
    "http",
    "Date.now",
    "../store",
  ])
    assert.ok(!source.includes(banned), banned);
});
