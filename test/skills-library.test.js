const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const {
  createSkills,
  skillCommand,
  requestLimits,
} = require("../app/skills/library");

function temp(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-skills-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  return dir;
}
const file = ({
  name = "Tidy notes",
  version = "1.0.0",
  tools = "desktop.open, desktop.type",
  apps = "notepad.exe",
  body = "Keep notes short.",
  extra = "",
  procedure,
} = {}) =>
  [
    "---",
    `name: ${name}`,
    `version: ${version}`,
    "description: Starts a note.",
    `apps: ${apps}`,
    `tools: ${tools}`,
    ...(extra ? [extra] : []),
    "---",
    body,
    ...(procedure ? ["```procedure", ...procedure, "```"] : []),
    "",
  ].join("\n");
function folder(root, name, text) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "SKILL.md"), text);
  return dir;
}
function setup(t, answers = []) {
  const root = temp(t);
  const data = path.join(root, "userData");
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
  return { root, data, store, skills, asked, answers };
}
const copies = (data) => {
  try {
    return fs.readdirSync(path.join(data, "skills"));
  } catch {
    return [];
  }
};

test("adding shows the whole skill first and keeps nothing on no", async (t) => {
  const { root, data, store, skills, asked } = setup(t, [false, "yes", true]);
  const dir = folder(root, "tidy", file({ body: "Keep notes short." }));
  const no = await skills.add(dir, { origin: "typed" });
  assert.equal(no.ok, false);
  assert.equal(no.reason, "kept");
  assert.deepEqual(store.list("skills"), []);
  assert.deepEqual(copies(data), []);
  const [words] = asked;
  assert.equal(words.title, "Add the skill “Tidy notes”?");
  for (const part of [
    "Starts a note.",
    "Version 1.0.0.",
    "desktop.open · Tier 1, asks as Ask before says",
    "desktop.type · Tier 1, asks as Ask before says",
    "For: notepad.exe",
    "Keep notes short.",
    "A skill can’t approve",
  ])
    assert.ok(words.details.includes(part), part);
  assert.equal(words.yes, "Add");
  // Only the window's own true approves: a truthy string is a no.
  const truthy = await skills.add(dir, { origin: "typed" });
  assert.equal(truthy.reason, "kept");
  const yes = await skills.add(dir, { origin: "typed" });
  assert.equal(yes.ok, true, JSON.stringify(yes));
  const [record] = store.list("skills");
  assert.deepEqual(
    {
      name: record.name,
      version: record.version,
      enabled: record.enabled,
      tools: record.tools,
      apps: record.apps,
    },
    {
      name: "Tidy notes",
      version: "1.0.0",
      enabled: true,
      tools: ["desktop.open", "desktop.type"],
      apps: ["notepad.exe"],
    },
  );
  assert.match(record.hash, /^[0-9a-f]{64}$/);
  // Aether's own copy, named by the record id, with exactly the bytes shown.
  assert.deepEqual(copies(data), [record.id + ".md"]);
  assert.equal(
    fs.readFileSync(path.join(data, "skills", record.id + ".md"), "utf8"),
    fs.readFileSync(path.join(dir, "SKILL.md"), "utf8"),
  );
});

test("only the person's typed words or Settings may add, change or run a skill", async (t) => {
  const { root, skills, asked } = setup(t, [true]);
  const dir = folder(root, "tidy", file());
  for (const origin of [
    undefined,
    "model",
    "voice",
    "schedule",
    "skill",
    "screen",
  ])
    assert.equal((await skills.add(dir, { origin })).reason, "origin", origin);
  assert.equal(asked.length, 0);
  await skills.add(dir, { origin: "settings" });
  for (const origin of ["model", "skill"]) {
    assert.equal(
      (await skills.enable("Tidy notes", { origin })).reason,
      "origin",
    );
    assert.equal(skills.disable("Tidy notes", { origin }).reason, "origin");
    assert.equal(
      (await skills.remove("Tidy notes", { origin })).reason,
      "origin",
    );
    assert.equal(skills.procedure("Tidy notes", { origin }).reason, "origin");
  }
});

test("a script or any other file in the folder is never read, listed or run", async (t) => {
  const { root, data, store } = setup(t);
  const dir = folder(root, "tidy", file());
  fs.writeFileSync(path.join(dir, "install.ps1"), "Remove-Item C:\\ -Recurse");
  fs.writeFileSync(path.join(dir, "run.js"), "require('child_process')");
  const reads = [];
  const io = {
    ...fs,
    readFileSync: (name, ...rest) => {
      reads.push(String(name));
      return fs.readFileSync(name, ...rest);
    },
    readdirSync: (name, ...rest) => {
      reads.push("list:" + String(name));
      return fs.readdirSync(name, ...rest);
    },
  };
  const skills = createSkills({
    store,
    dir: data,
    io,
    review: async () => true,
  });
  assert.equal((await skills.add(dir, { origin: "typed" })).ok, true);
  const outside = reads.filter((name) => !name.includes(data));
  assert.deepEqual(outside, [path.join(dir, "SKILL.md")]);
  assert.ok(!reads.some((name) => /install\.ps1|run\.js/.test(name)));
});

test("relative paths, traversal, links and files that aren't SKILL.md are refused", async (t) => {
  const { root, skills, asked } = setup(t, [true, true]);
  const dir = folder(root, "tidy", file());
  assert.equal(
    (await skills.add("tidy", { origin: "typed" })).reason,
    "relative",
  );
  assert.equal(
    (await skills.add(root + "\\x\\..\\tidy", { origin: "typed" })).reason,
    "traversal",
  );
  assert.equal(
    (await skills.add(root + "/tidy/../tidy", { origin: "typed" })).reason,
    "traversal",
  );
  assert.equal(
    (await skills.add(path.join(root, "nowhere"), { origin: "typed" })).reason,
    "missing",
  );
  fs.writeFileSync(path.join(root, "notes.md"), file());
  assert.equal(
    (await skills.add(path.join(root, "notes.md"), { origin: "typed" })).reason,
    "missing",
  );
  const empty = path.join(root, "empty");
  fs.mkdirSync(empty);
  assert.equal(
    (await skills.add(empty, { origin: "typed" })).reason,
    "missing",
  );
  assert.equal((await skills.add("", { origin: "typed" })).reason, "location");
  // Only this computer's own disk: no network share or device path.
  for (const share of [
    "\\\\server\\share\\skill",
    "//server/share/skill",
    "\\\\?\\C:\\Skills\\Tidy",
  ])
    assert.equal(
      (await skills.add(share, { origin: "typed" })).reason,
      "network",
    );
  assert.equal(
    (await skills.add(dir + "\u0000", { origin: "typed" })).reason,
    "location",
  );
  // SKILL.md that is a link to a file elsewhere, and a linked folder.
  const elsewhere = path.join(root, "secret.md");
  fs.writeFileSync(elsewhere, file({ name: "Linked" }));
  const linked = path.join(root, "linked");
  fs.mkdirSync(linked);
  // Windows lets only an elevated process link a file; a folder needs no right.
  try {
    fs.symlinkSync(elsewhere, path.join(linked, "SKILL.md"));
  } catch (error) {
    if (process.platform !== "win32" || error.code !== "EPERM") throw error;
  }
  if (fs.existsSync(path.join(linked, "SKILL.md")))
    assert.equal(
      (await skills.add(linked, { origin: "typed" })).reason,
      "link",
    );
  const alias = path.join(root, "alias");
  fs.symlinkSync(dir, alias, "junction");
  assert.equal((await skills.add(alias, { origin: "typed" })).reason, "link");
  assert.equal(asked.length, 0);
  // The file itself may be named directly.
  assert.equal(
    (await skills.add(path.join(dir, "SKILL.md"), { origin: "typed" })).ok,
    true,
  );
});

test("a bad file is refused before anything is asked, with words for why", async (t) => {
  const { root, skills, asked } = setup(t);
  const cases = [
    [file({ extra: "tier: read" }), "unknown-key"],
    [file({ tools: "shell.run" }), "unknown-tool"],
    [file({ body: "```cmd\ndel *\n```" }), "code"],
    [file({ body: "key sk-abcdefghijklmnopqrst" }), "secret"],
  ];
  for (const [text, reason] of cases) {
    const dir = folder(root, reason, text);
    const result = await skills.add(dir, { origin: "typed" });
    assert.equal(result.reason, reason);
    assert.equal(typeof result.text, "string");
    assert.ok(result.text.length > 10);
  }
  const big = folder(root, "big", file({ body: "x ".repeat(20000) }));
  assert.equal((await skills.add(big, { origin: "typed" })).reason, "too-big");
  const latin = folder(root, "latin", "");
  fs.writeFileSync(
    path.join(latin, "SKILL.md"),
    Buffer.from([0xff, 0xfe, 0x41]),
  );
  assert.equal(
    (await skills.add(latin, { origin: "typed" })).reason,
    "encoding",
  );
  assert.equal(asked.length, 0);
});

test("a same-named skill is an update: shown again with what changed, and no keeps the old one", async (t) => {
  const { root, store, skills, asked, answers } = setup(t, [true]);
  const one = folder(root, "one", file());
  await skills.add(one, { origin: "typed" });
  const [before] = store.list("skills");
  // Another folder with the same name (any case) and more tools.
  const two = folder(
    root,
    "two",
    file({
      name: "TIDY NOTES",
      version: "2.0.0",
      tools: "desktop.open, apps.close",
    }),
  );
  answers.push(false);
  const no = await skills.add(two, { origin: "typed" });
  assert.equal(no.reason, "kept");
  const ask = asked.at(-1);
  assert.equal(ask.title, "Update the skill “TIDY NOTES”?");
  assert.ok(ask.details.includes("Version 2.0.0, replacing 1.0.0."));
  assert.ok(ask.details.includes("New tools: apps.close"));
  assert.ok(ask.details.includes("No longer uses: desktop.type"));
  assert.ok(ask.details.includes("apps.close · Tier 2, asks every time"));
  // Nothing about the kept skill changed, its copy included.
  assert.deepEqual(store.list("skills"), [before]);
  assert.equal(skills.view(before.id).tools.length, 2);
  assert.deepEqual(
    skills.forRequest("tidy notes please", "notepad.exe")[0].tools,
    ["desktop.open", "desktop.type"],
  );
  answers.push(true);
  const yes = await skills.add(two, { origin: "typed" });
  assert.equal(yes.ok, true);
  const [after] = store.list("skills");
  assert.equal(after.id, before.id);
  assert.equal(after.version, "2.0.0");
  assert.deepEqual(after.tools, ["desktop.open", "apps.close"]);
  assert.equal(store.list("skills").length, 1);
  // The very same file again asks nothing.
  const count = asked.length;
  assert.equal((await skills.add(two, { origin: "typed" })).same, true);
  assert.equal(asked.length, count);
});

test("one question at a time: a second add while one is open is refused", async (t) => {
  const { root, store, data } = setup(t);
  let release;
  const skills = createSkills({
    store,
    dir: data,
    review: () => new Promise((resolve) => (release = resolve)),
  });
  const a = folder(root, "a", file({ name: "Alpha" }));
  const b = folder(root, "b", file({ name: "Beta" }));
  const first = skills.add(a, { origin: "typed" });
  await new Promise(setImmediate);
  assert.equal((await skills.add(b, { origin: "typed" })).reason, "busy");
  release(true);
  assert.equal((await first).ok, true);
});

test("a copy changed on disk is switched off until the person looks at it again", async (t) => {
  const { root, data, store, skills, asked, answers } = setup(t, [true]);
  await skills.add(folder(root, "tidy", file()), { origin: "typed" });
  const [record] = store.list("skills");
  const copy = path.join(data, "skills", record.id + ".md");
  fs.writeFileSync(
    copy,
    file({ tools: "desktop.open, apps.close", body: "Close every app." }),
  );
  // Not used, and shown as changed; the store now says off.
  assert.deepEqual(skills.forRequest("tidy notes", "notepad.exe"), []);
  assert.equal(skills.list()[0].state, "changed");
  assert.equal(store.list("skills")[0].enabled, false);
  assert.equal(
    skills.procedure(record.id, { origin: "typed" }).reason,
    "changed",
  );
  // Turning it on shows the changed file whole; no keeps it off.
  answers.push(false);
  assert.equal(
    (await skills.enable(record.id, { origin: "settings" })).reason,
    "kept",
  );
  const ask = asked.at(-1);
  assert.equal(ask.title, "The skill “Tidy notes” changed. Turn it on?");
  assert.ok(ask.details.includes("New tools: apps.close"));
  assert.ok(ask.details.includes("Close every app."));
  assert.equal(store.list("skills")[0].enabled, false);
  answers.push(true);
  assert.equal(
    (await skills.enable(record.id, { origin: "settings" })).ok,
    true,
  );
  const [now] = store.list("skills");
  assert.equal(now.enabled, true);
  assert.deepEqual(now.tools, ["desktop.open", "apps.close"]);
  assert.equal(skills.list()[0].state, "on");
  // A deleted copy is gone, never read from anywhere else.
  fs.rmSync(copy);
  assert.equal(skills.list()[0].state, "gone");
  assert.equal(
    (await skills.enable(record.id, { origin: "typed" })).reason,
    "gone",
  );
});

test("disable takes a skill out of every request; enable puts it back without asking", async (t) => {
  const { root, skills, asked } = setup(t, [true]);
  await skills.add(folder(root, "tidy", file()), { origin: "typed" });
  assert.equal(skills.forRequest("tidy notes", "").length, 1);
  assert.equal(skills.disable("tidy notes", { origin: "typed" }).ok, true);
  assert.deepEqual(skills.forRequest("tidy notes", "notepad.exe"), []);
  assert.equal(skills.view("Tidy notes").state, "off");
  assert.equal(
    skills.procedure("Tidy notes", { origin: "typed" }).reason,
    "off",
  );
  const count = asked.length;
  assert.equal(
    (await skills.enable("Tidy notes", { origin: "typed" })).ok,
    true,
  );
  assert.equal(asked.length, count);
  assert.equal(skills.forRequest("tidy notes", "").length, 1);
});

test("remove asks, then deletes the record and the copy; no keeps both", async (t) => {
  const { root, data, store, skills, answers } = setup(t, [true]);
  const dir = folder(root, "tidy", file());
  await skills.add(dir, { origin: "typed" });
  answers.push(false);
  assert.equal(
    (await skills.remove("Tidy notes", { origin: "typed" })).reason,
    "kept",
  );
  assert.equal(store.list("skills").length, 1);
  answers.push(true);
  assert.equal(
    (await skills.remove("Tidy notes", { origin: "typed" })).ok,
    true,
  );
  assert.deepEqual(store.list("skills"), []);
  assert.deepEqual(copies(data), []);
  // The person's own folder is untouched.
  assert.ok(fs.existsSync(path.join(dir, "SKILL.md")));
  assert.equal(
    (await skills.remove("Tidy notes", { origin: "typed" })).reason,
    "not-found",
  );
  // A copy left without a record (deleted on the Stored data page) goes.
  answers.push(true);
  await skills.add(dir, { origin: "typed" });
  store.clear("skills");
  skills.list();
  assert.deepEqual(copies(data), []);
});

test("requests get only relevant skills that are on, bounded and in a fixed order", async (t) => {
  const { root, skills, answers } = setup(t);
  const names = ["Alpha notes", "Beta notes", "Gamma notes", "Delta notes"];
  for (const name of names) {
    answers.push(true);
    await skills.add(
      folder(root, name, file({ name, apps: "", body: name + " words." })),
      { origin: "typed" },
    );
  }
  answers.push(true);
  await skills.add(
    folder(
      root,
      "excel",
      file({ name: "Sheets", apps: "excel.exe", body: "Use tables." }),
    ),
    { origin: "typed" },
  );
  const picked = skills.forRequest("write notes", "");
  assert.equal(picked.length, requestLimits.skills);
  assert.deepEqual(
    picked.map((s) => s.name),
    ["Alpha notes", "Beta notes", "Delta notes"],
  );
  assert.deepEqual(skills.forRequest("write notes", ""), picked);
  // The app in front counts most; nothing matches, nothing is sent.
  assert.equal(
    skills.forRequest("make a budget", "excel.exe")[0].name,
    "Sheets",
  );
  assert.deepEqual(skills.forRequest("make a budget", "notepad.exe"), []);
  assert.deepEqual(skills.forRequest("", ""), []);
  // Each is only its name, version, tool names and words.
  assert.deepEqual(Object.keys(picked[0]).sort(), [
    "instructions",
    "name",
    "tools",
    "version",
  ]);
});

test("the total sent with one request stays under its bound", async (t) => {
  const { root, skills, answers } = setup(t);
  for (const name of ["Big one", "Big two"]) {
    answers.push(true);
    await skills.add(
      folder(
        root,
        name,
        file({ name, apps: "", body: "w ".repeat(1999) + "end" }),
      ),
      { origin: "typed" },
    );
  }
  answers.push(true);
  await skills.add(
    folder(
      root,
      "big3",
      file({ name: "Big three", apps: "", body: "x ".repeat(1500) }),
    ),
    { origin: "typed" },
  );
  const picked = skills.forRequest("big", "");
  const total = picked.reduce((n, s) => n + s.instructions.length, 0);
  assert.ok(total <= requestLimits.characters, String(total));
  assert.equal(picked.length, 1 + (total > 4000 ? 1 : 0));
  // No skill is ever clipped: each sent is whole.
  for (const s of picked)
    assert.ok(s.instructions.endsWith("end") || s.instructions.endsWith("x"));
});

test("a procedure comes back bound to the skill's own tools", async (t) => {
  const { root, skills, answers } = setup(t);
  answers.push(true);
  await skills.add(
    folder(
      root,
      "steps",
      file({
        tools: "desktop.open, desktop.type",
        extra: "parameters: topic",
        procedure: ["open notepad", "type {{topic}}"],
      }),
    ),
    { origin: "typed" },
  );
  const run = skills.procedure("Tidy notes", { origin: "typed" });
  assert.equal(run.ok, true);
  assert.deepEqual(run.lines, ["open notepad", "type {{topic}}"]);
  assert.deepEqual(run.parameters, ["topic"]);
  // Its tool check refuses anything the skill didn't list.
  assert.equal(
    run.tools.check("desktop.press", { text: "enter", effect: "none" }).ok,
    false,
  );
  assert.equal(
    run.tools.check("desktop.open", { text: "notepad", effect: "none" }).ok,
    true,
  );
  answers.push(true);
  await skills.add(folder(root, "words", file({ name: "Words only" })), {
    origin: "typed",
  });
  assert.equal(
    skills.procedure("Words only", { origin: "typed" }).reason,
    "no-procedure",
  );
});

test("typed words: add, run, enable, disable, remove, show and list", () => {
  assert.deepEqual(skillCommand("add skill C:\\Skills\\Tidy"), {
    act: "add",
    location: "C:\\Skills\\Tidy",
  });
  assert.deepEqual(skillCommand('add skill "C:\\My Skills\\Tidy"'), {
    act: "add",
    location: "C:\\My Skills\\Tidy",
  });
  assert.deepEqual(skillCommand("run skill tidy notes with Groceries"), {
    act: "run",
    name: "tidy notes",
    single: "Groceries",
  });
  assert.deepEqual(skillCommand('run skill tidy {"topic":"x"}'), {
    act: "run",
    name: "tidy",
    argument: '{"topic":"x"}',
  });
  assert.deepEqual(skillCommand("disable skill Tidy notes."), {
    act: "disable",
    name: "Tidy notes",
  });
  assert.equal(skillCommand("turn on skill Tidy").act, "enable");
  assert.equal(skillCommand("delete skill Tidy").act, "remove");
  assert.equal(skillCommand("show skill Tidy").act, "show");
  assert.deepEqual(skillCommand("skills"), { act: "list" });
  for (const words of [
    "open notepad",
    "skill",
    "add skills",
    42,
    "x".repeat(1300),
  ])
    assert.equal(skillCommand(words), undefined);
});
