const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  createLearned,
  learnCommand,
  procedureName,
} = require("../app/record/procedures");
const { createStore, validate } = require("../app/store");

// Phase 8C (PRODUCT.md LEARN-15 to LEARN-20): the preview, Save with a name
// the person typed, the stored allow-list, list and delete.
const secretText = "hunter2-correct-horse";
const fakeTitle = "Quarterly plan - Notepad";
const fakeFile = "Budget 2027.xlsx";

function tempStore() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-learn-"));
  return { dir, store: createStore({ dir }) };
}
function fakeTimers() {
  const pending = [];
  return {
    pending,
    setTimeout(fn, ms) {
      const t = { fn, ms, cleared: false };
      pending.push(t);
      return t;
    },
    clearTimeout(t) {
      if (t) t.cleared = true;
    },
    fire() {
      for (const t of pending.splice(0)) if (!t.cleared) t.fn();
    },
  };
}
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

test("nothing reaches the store before Save", () => {
  const { store } = tempStore();
  const learned = createLearned({ store, timers: fakeTimers() });
  const offered = learned.offer(draft);
  assert.equal(offered.ok, true);
  assert.equal(offered.steps, 5);
  assert.deepEqual(store.list("procedures"), []);
  const shown = learned.preview();
  assert.equal(shown.app, "notepad");
  assert.equal(shown.tier, "1");
  assert.equal(shown.steps.length, 5);
  learned.shown(shown.id);
  assert.deepEqual(store.list("procedures"), []);
  learned.discard();
  assert.equal(learned.preview(), null);
  assert.deepEqual(store.list("procedures"), []);
});

test("Save needs the person's own typed words, a preview they have seen and a name", () => {
  const { store } = tempStore();
  const learned = createLearned({ store, timers: fakeTimers() });
  assert.deepEqual(learned.save({ name: "Save notes", origin: "typed" }), {
    ok: false,
    reason: "none",
  });
  const { id } = learned.offer(draft);
  // Not seen yet.
  assert.deepEqual(learned.save({ name: "Save notes", origin: "typed" }), {
    ok: false,
    reason: "unseen",
  });
  learned.shown(id);
  // Any other origin: a model reply, voice, a schedule, screen text.
  for (const origin of [undefined, "model", "voice", "schedule", "screen"])
    assert.deepEqual(learned.save({ name: "Save notes", origin }), {
      ok: false,
      reason: "not-owner",
    });
  for (const bad of [
    "",
    "   ",
    "C:\\x",
    fakeFile,
    "https://a.b",
    "a/b",
    "x".repeat(49),
    "{{x}}",
  ])
    assert.deepEqual(learned.save({ name: bad, origin: "typed" }), {
      ok: false,
      reason: "name",
    });
  assert.deepEqual(store.list("procedures"), []);
  const saved = learned.save({ name: "Save notes", origin: "typed" });
  assert.equal(saved.ok, true);
  assert.equal(learned.preview(), null);
  assert.equal(store.list("procedures").length, 1);
  // Saving again needs a new recording.
  assert.equal(learned.save({ name: "Other", origin: "typed" }).reason, "none");
});

test("the stored record is an allow-list: no typed text, title, path, address or time", () => {
  const { store, dir } = tempStore();
  const learned = createLearned({ store, timers: fakeTimers() });
  const tainted = {
    ...draft,
    events: [
      ...draft.events,
      { kind: "typed", at: 6000, role: "edit", name: "To", text: secretText },
      { kind: "invoke", at: 7000, role: "button", name: fakeFile },
      { kind: "opened", at: 7100, role: "dialog", title: fakeTitle },
    ],
  };
  const { id } = learned.offer(tainted);
  learned.shown(id);
  assert.equal(learned.save({ name: "Save notes", origin: "typed" }).ok, true);
  const [record] = store.list("procedures");
  assert.deepEqual(Object.keys(record).sort(), [
    "app",
    "approved",
    "createdAt",
    "id",
    "inputs",
    "name",
    "plan",
    "source",
    "steps",
    "tier",
    "tools",
    "v",
  ]);
  const allowedStep = [
    "tool",
    "role",
    "name",
    "auto",
    "field",
    "expect",
    "ask",
    "last",
  ];
  for (const step of record.plan)
    for (const key of Object.keys(step))
      assert.ok(allowedStep.includes(key), key);
  assert.deepEqual(record.tools, [
    "desktop.type",
    "workflow.click_named",
    "desktop.click",
  ]);
  const file = fs.readFileSync(path.join(dir, "store.json"), "utf8");
  for (const banned of [secretText, fakeTitle, fakeFile, "seconds", '"at"'])
    assert.ok(!file.includes(banned), banned);
});

test("the store refuses a procedure row with a key outside the schema or a bad value", () => {
  const base = {
    name: "x",
    source: "learned",
    approved: true,
    v: 2,
    app: "notepad.exe",
    tier: "1",
    plan: [{ tool: "workflow.click_named", role: "button", name: "OK" }],
  };
  assert.equal(validate("procedures", base), null);
  for (const plan of [
    [{ tool: "desktop.type", role: "edit", field: "input1", text: secretText }],
    [{ tool: "desktop.type", role: "edit", field: "input1", value: "x" }],
    [{ tool: "workflow.click_named", role: "window", title: fakeTitle }],
    [{ tool: "workflow.click_named", role: "button", path: "C:\\x" }],
    [{ tool: "workflow.click_named", role: "button", x: 10, y: 20 }],
    [{ tool: "workflow.click_named", role: "spaceship" }],
    [{ tool: "desktop.type", role: "edit", field: "../x" }],
  ])
    assert.notEqual(
      validate("procedures", { ...base, plan }),
      null,
      JSON.stringify(plan),
    );
  assert.notEqual(
    validate("procedures", { ...base, app: "C:\\notepad.exe" }),
    null,
  );
  assert.notEqual(validate("procedures", { ...base, tier: "never" }), null);
});

test("a name already used is refused; list and delete show and remove only learned procedures", () => {
  const { store } = tempStore();
  const learned = createLearned({ store, timers: fakeTimers() });
  learned.shown(learned.offer(draft).id);
  learned.save({ name: "Save notes", origin: "typed" });
  learned.shown(learned.offer(draft).id);
  assert.deepEqual(learned.save({ name: "save NOTES", origin: "typed" }), {
    ok: false,
    reason: "taken",
  });
  store.add("procedures", { name: "typed", source: "saved", approved: true });
  const list = learned.list();
  assert.equal(list.length, 1);
  assert.deepEqual(Object.keys(list[0]).sort(), [
    "app",
    "id",
    "name",
    "steps",
    "tier",
  ]);
  assert.deepEqual(
    { ...list[0], id: undefined },
    { id: undefined, name: "Save notes", steps: 5, tier: "1", app: "notepad" },
  );
  const other = store.list("procedures").find((r) => r.source === "saved");
  assert.equal(learned.remove(other.id).ok, false);
  assert.equal(learned.remove("nope").ok, false);
  assert.equal(learned.remove(list[0].id).ok, true);
  assert.deepEqual(learned.list(), []);
});

test("the preview ends on its own after ten minutes, and a new draft replaces it", () => {
  const { store } = tempStore();
  const timers = fakeTimers();
  let changes = 0;
  const learned = createLearned({ store, timers, onChange: () => changes++ });
  const first = learned.offer(draft);
  assert.equal(timers.pending[0].ms, 10 * 60_000);
  const second = learned.offer(draft);
  assert.notEqual(first.id, second.id);
  learned.shown(first.id);
  assert.equal(learned.save({ name: "A", origin: "typed" }).reason, "unseen");
  timers.fire();
  assert.equal(learned.preview(), null);
  assert.ok(changes >= 2);
  // A draft with nothing repeatable gives no preview.
  assert.deepEqual(learned.offer({ app: "notepad.exe", events: [] }), {
    ok: false,
    reason: "empty",
  });
});

test("the person's words: save this as, discard, in English, Korean and Chinese", () => {
  assert.deepEqual(learnCommand("save this as Save notes"), {
    act: "save",
    name: "Save notes",
  });
  assert.deepEqual(learnCommand("Save this as “Weekly report”."), {
    act: "save",
    name: "Weekly report",
  });
  assert.deepEqual(learnCommand("주간 보고서로 저장"), {
    act: "save",
    name: "주간 보고서",
  });
  assert.deepEqual(learnCommand("保存为 周报"), { act: "save", name: "周报" });
  assert.deepEqual(learnCommand("discard this"), { act: "discard" });
  assert.deepEqual(learnCommand("丢弃"), { act: "discard" });
  assert.equal(learnCommand("save workflow x"), null);
  assert.equal(learnCommand("open notepad"), null);
  assert.equal(learnCommand("x".repeat(300)), null);
  assert.equal(procedureName("주간 보고서"), "주간 보고서");
  assert.equal(procedureName("Tom's report"), "Tom's report");
  assert.equal(procedureName("report.docx"), null);
});

test("main.js saves only from the bar's typed command, and the stop paths drop the preview", () => {
  const main = fs.readFileSync(
    path.join(__dirname, "..", "app", "main.js"),
    "utf8",
  );
  // One save call, with the typed origin, inside learnedWords().
  const saves = [
    ...main.matchAll(/\.save\(\{ name: [^}]*origin: "([a-z]+)" \}\)/g),
  ];
  assert.deepEqual(
    saves.map((m) => m[1]),
    ["typed"],
  );
  assert.equal([...main.matchAll(/learnedWords\(/g)].length, 2);
  const handler = main.slice(main.indexOf('ipcMain.on("command"'));
  const body = handler.slice(0, handler.indexOf("\n});"));
  assert.ok(body.includes("learnCommand(input)"), "typed command");
  assert.ok(body.includes("learnedWords(words)"), "typed command");
  assert.equal([...main.matchAll(/learnCommand\(/g)].length, 1);
  const inBody = (name) => {
    const from = main.indexOf("function " + name + "(");
    return main.slice(from, main.indexOf("\n}\n", from));
  };
  assert.match(inBody("emergencyStop"), /learnedStore\?\.discard\(\)/);
  // The task list's acts can discard a preview or delete a procedure, never
  // save one.
  const acts = main.slice(main.indexOf("const learnActs"));
  assert.match(acts, /^const learnActs = \["learn-discard", "proc-delete"\];/);
  const preload = fs.readFileSync(
    path.join(__dirname, "..", "app", "preload.js"),
    "utf8",
  );
  assert.ok(
    preload.includes('"learn-discard"') && preload.includes('"proc-delete"'),
  );
  assert.ok(!/"(learn|proc)-save"/.test(main + preload));
  // The preview counts as seen only when the list is opened for the person.
  assert.match(inBody("showTasks"), /if \(open && shown\.learned\)/);
  // A refresh of the list (every request makes one) never opens the store:
  // only the person opening the list does (Windows CI, typed-command test).
  assert.match(inBody("showTasks"), /learnedView\(open\)/);
  assert.match(
    inBody("learnedView"),
    /const it = open \? book\(\(\) => learned\(\)\) : learnedStore;/,
  );
});
