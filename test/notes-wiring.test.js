// M2: how main.js reaches My notes. Only the bar's typed words and the
// Settings window's own page change a note; heard words are told to type;
// no registry tool, model-driven path or other window reaches them.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { registry } = require("../app/tools/registry");

const read = (...parts) =>
  fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");
const main = read("app", "main.js");

test("no registry tool names a note or memory", () => {
  // device.memory reads how much RAM is in use; it is no note.
  for (const name of registry.names())
    if (name !== "device.memory")
      assert.doesNotMatch(name, /note|memor|remember/i, name);
});

test("only app/notes.js opens memory, and only main.js opens notes", () => {
  const files = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith(".js")) files.push(full);
    }
  };
  walk(path.join(__dirname, "..", "app"));
  for (const file of files) {
    const text = fs.readFileSync(file, "utf8");
    const rel = path.relative(path.join(__dirname, ".."), file);
    if (/require\("\.\.?\/memory"\)/.test(text))
      assert.equal(rel, path.join("app", "notes.js"), rel);
    if (/require\("\.\.?\/notes"\)/.test(text))
      assert.equal(rel, path.join("app", "main.js"), rel);
  }
});

test("the notes invoke is the Settings window's own, with its acts only", () => {
  const at = main.indexOf('ipcMain.handle("notes"');
  assert.ok(at > 0);
  const body = main.slice(at, at + 400);
  assert.match(body.split("\n")[1], /settingsWindow\.owns\(event\)/);
  assert.match(body, /noteActs\.includes\(act\)/);
  assert.equal(main.split('ipcMain.handle("notes"').length, 2);
});

test("only the bar's typed command handler writes; heard words are told to type", () => {
  const handler = main.indexOf('handle("command"');
  const fallback = main.indexOf('ipcMain.on("command"');
  const start = handler > 0 ? handler : fallback;
  assert.ok(start > 0, "the command handler");
  const typed = main.indexOf("noteCommand(input)", start);
  const ends = main.indexOf("return ask(input, ", start);
  assert.ok(typed > start && typed < ends, "typed words are matched");
  assert.match(main.slice(typed, typed + 200), /notesWired\(\)\.words\(/);
  // The one other call is a message typed in Ask (chat-host.js, noted).
  assert.match(
    main,
    /noted: \(text\) => \{[\s\S]{0,200}notesWired\(\)\.words\(/,
  );
  assert.equal(main.split("notesWired().words(").length, 3);
  // run(): heard (or queued, scheduled or replayed) words never write.
  const runAt = main.indexOf("async function run(");
  const runHead = main.slice(runAt, runAt + 4000);
  assert.match(
    runHead,
    /noteCommand\(input\)\)\n\s+return void end\("note", tr\(notesTypeIt\)\);/,
  );
  assert.match(
    main,
    /const notesTypeIt =\s+"To see or change your notes, type it in the bar or use Settings\.";/,
  );
  // Heard words reach the client's workflow callback first: run() tells them to
  // type (test/fix-voice.test.js hears it).
  assert.match(
    main,
    /noteCommand\(text\) \|\|[\s\S]{0,200}\) \{\n\s+stop\(\);\n\s+void run\(text\);\n\s+return Promise\.resolve\(""\);/,
  );
  // The reader goes to the Claude client only.
  assert.match(main, /notes: notesFor,/);
  assert.equal(main.split("notesFor").length, 3);
  // About me too, and nothing else in main reads it.
  assert.equal(main.split("notesWired().aboutMe()").length, 2);
});

test("delete and export of a note use the Stored data path", () => {
  assert.match(main, /storedData: storedDataOf\(\)/);
  assert.match(
    main,
    /ipcMain\.handle\("store"[\s\S]{0,200}storedDataOf\(\)\.call\(act, collection, id\)/,
  );
  const preload = read("app", "settings-preload.js");
  assert.match(
    preload,
    /const noteActs = \[\s+"list",\s+"add",\s+"edit",\s+"private",\s+"about",\s+"suggest",\s+"on",\s+"off",\s+\]/,
  );
});
