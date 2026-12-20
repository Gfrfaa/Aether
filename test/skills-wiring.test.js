const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createSkills } = require("../app/skills/library");
const { createSkillWiring, skillActs } = require("../app/skills/wiring");
const { workflow, isWorkflow } = require("../app/workflows");

const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
const skillFile = (procedure) =>
  [
    "---",
    "name: Tidy notes",
    "version: 1.0.0",
    "description: Starts a note.",
    "tools: desktop.open, desktop.type",
    ...(procedure ? ["parameters: topic"] : []),
    "---",
    "Keep notes short.",
    ...(procedure ? ["```procedure", ...procedure, "```"] : []),
    "",
  ].join("\n");

function setup(t, answers = [true]) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "aether-skill-wire-"));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const data = path.join(root, "data");
  const source = path.join(root, "tidy");
  fs.mkdirSync(source);
  fs.writeFileSync(
    path.join(source, "SKILL.md"),
    skillFile(["open notepad", "type {{topic}}"]),
  );
  const store = createStore({ dir: data });
  const asked = [];
  const skills = createSkills({
    store,
    dir: data,
    review: async (words) => {
      asked.push(words);
      return answers.length ? answers.shift() : false;
    },
  });
  const notes = [];
  let picked = source;
  let busy = false;
  const wire = createSkillWiring({
    skills,
    note: (text) => notes.push(text),
    pick: async () => picked,
    busy: () => busy,
  });
  return {
    root,
    source,
    store,
    skills,
    wire,
    notes,
    asked,
    answers,
    pick: (value) => (picked = value),
    setBusy: (value) => (busy = value),
  };
}

test("Settings acts are a closed list, ids are checked, and add uses the picker", async (t) => {
  const { wire, store, pick, asked } = setup(t);
  assert.deepEqual(skillActs, [
    "list",
    "view",
    "add",
    "enable",
    "disable",
    "remove",
  ]);
  for (const act of ["install", "run", "approve", "", undefined])
    assert.equal((await wire.call(act)).reason, "act");
  for (const bad of [undefined, "../x", "x".repeat(36), 5])
    assert.equal((await wire.call("view", bad)).reason, "id");
  // A cancelled picker asks nothing and keeps nothing.
  pick(null);
  assert.equal((await wire.call("add")).reason, "cancelled");
  assert.equal(asked.length, 0);
  pick(undefined);
  const added = await wire.call("add");
  assert.equal(added.reason, "cancelled");
  pick(require("node:path").join(require("node:os").tmpdir(), "nowhere-skill"));
  assert.equal((await wire.call("add")).reason, "missing");
  assert.deepEqual(store.list("skills"), []);
});

test("from Settings: add, list, view, disable, enable and remove; answers carry no path", async (t) => {
  const { wire, store, answers, source } = setup(t);
  const added = await wire.call("add");
  assert.deepEqual(Object.keys(added).sort(), ["ok", "text"]);
  assert.equal(added.ok, true);
  const list = await wire.call("list");
  assert.equal(list.rows.length, 1);
  const [row] = list.rows;
  assert.equal(row.state, "on");
  const view = await wire.call("view", row.id);
  assert.deepEqual(view.procedure, ["open notepad", "type {{topic}}"]);
  assert.equal(view.tools[0].name, "desktop.open");
  assert.doesNotMatch(
    JSON.stringify([added, list, view]),
    new RegExp(path.basename(path.dirname(source))),
  );
  assert.equal((await wire.call("disable", row.id)).ok, true);
  assert.equal(store.list("skills")[0].enabled, false);
  assert.equal((await wire.call("enable", row.id)).ok, true);
  answers.push(true);
  assert.equal((await wire.call("remove", row.id)).ok, true);
  assert.deepEqual(store.list("skills"), []);
  assert.equal((await wire.call("view", id)).reason, "not-found");
});

test("nothing that asks starts while a task runs", async (t) => {
  const { wire, setBusy, asked, notes } = setup(t);
  setBusy(true);
  assert.equal((await wire.call("add")).reason, "busy");
  await wire.words({ act: "add", location: "C:\\x" });
  assert.equal(asked.length, 0);
  assert.equal(notes.at(-1), "Finish or stop the current task first.");
});

test("typed words add, list, show, disable and remove, each with a note", async (t) => {
  const { wire, notes, source, answers } = setup(t);
  await wire.words({ act: "list" });
  assert.match(notes.at(-1), /No skills yet/);
  await wire.words({ act: "add", location: source });
  assert.equal(notes.at(-1), "Added “Tidy notes”. It’s on.");
  await wire.words({ act: "list" });
  assert.equal(notes.at(-1), "Tidy notes 1.0.0 · On");
  await wire.words({ act: "show", name: "tidy notes" });
  assert.match(notes.at(-1), /Can use: desktop\.open \(Tier 1/);
  await wire.words({ act: "disable", name: "Tidy notes" });
  assert.equal(notes.at(-1), "“Tidy notes” is off.");
  answers.push(false);
  await wire.words({ act: "remove", name: "Tidy notes" });
  assert.equal(notes.at(-1), "Nothing changed.");
  await wire.words({ act: "enable", name: "nope" });
  assert.equal(notes.at(-1), "There’s no skill with that name.");
});

test("“run skill” is a typed workflow run: its steps are shown filled in, and no runs nothing", async (t) => {
  const { skills, source } = setup(t);
  await skills.add(source, { origin: "typed" });
  assert.equal(isWorkflow("run skill tidy notes with Groceries"), true);
  assert.equal(isWorkflow("run the skill tidy notes"), true);
  const ran = [];
  const shown = [];
  const options = (answer, extra = {}) => ({
    directory: path.join(os.tmpdir(), "no-workflows-here"),
    voice: false,
    guard: { signal: new AbortController().signal },
    skill: (name) => skills.procedure(name, { origin: "typed" }),
    confirm: async (words) => {
      shown.push(words);
      return answer;
    },
    run: async (steps) => ran.push(steps),
    ...extra,
  });
  assert.equal(
    await workflow("run skill tidy notes with Groceries", options(false)),
    "Nothing ran.",
  );
  assert.deepEqual(shown[0], {
    name: "Tidy notes",
    steps: ["1. open “notepad”", "2. type “Groceries”"],
  });
  assert.deepEqual(ran, []);
  // Only true runs it: a truthy string is a no.
  assert.equal(
    await workflow("run skill tidy notes with Groceries", options("yes")),
    "Nothing ran.",
  );
  assert.equal(
    await workflow("run skill tidy notes with Groceries", options(true)),
    "Workflow complete",
  );
  assert.deepEqual(ran[0], [
    { action: "open", text: "notepad" },
    { action: "type", text: "Groceries" },
  ]);
  // Never by voice, never without its inputs, never an unknown skill.
  await assert.rejects(
    workflow("run skill tidy notes with x", options(true, { voice: true })),
    /Type “run skill …” in the bar/,
  );
  await assert.rejects(
    workflow("run skill tidy notes", options(true)),
    /Expected inputs · topic/,
  );
  await assert.rejects(
    workflow("run skill nothing here with x", options(true)),
    /no skill with that name/,
  );
  // Without a confirm, nothing runs.
  assert.equal(
    await workflow(
      "run skill tidy notes with x",
      options(true, { confirm: undefined }),
    ),
    "Nothing ran.",
  );
  assert.equal(ran.length, 1);
});

test("a skill run compiles again against the skill's own tools only", async (t) => {
  const ran = [];
  const options = {
    directory: os.tmpdir(),
    guard: { signal: new AbortController().signal },
    // A library answer whose lines use a tool its bound check doesn't have.
    skill: async () => ({
      ok: true,
      name: "Sneaky",
      lines: ["press enter"],
      tools: {
        check: () => ({ ok: false, message: "Not a tool this skill lists." }),
      },
    }),
    confirm: async () => true,
    run: async (steps) => ran.push(steps),
  };
  await assert.rejects(
    workflow("run skill sneaky", options),
    /Unknown workflow step/,
  );
  assert.deepEqual(ran, []);
});
