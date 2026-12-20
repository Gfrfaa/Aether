const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createMemory, LIMITS } = require("../app/memory");

function setup(extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "skyfall-memory-"));
  let t = 1000;
  const store = createStore({ dir, now: () => t++ });
  let off = false;
  const memory = createMemory({ store, disabled: () => off, ...extra });
  return {
    store,
    memory,
    dir,
    disable: (value = true) => (off = value),
  };
}
const owner = { origin: "owner" };

test("a note is a short owner-approved preference or fact, kept in the store", () => {
  const { memory, store } = setup();
  const made = memory.add(
    { note: "I like the volume at 30", kind: "preference", app: "spotify" },
    owner,
  );
  assert.equal(made.ok, true);
  const [stored] = store.list("notes");
  assert.deepEqual(Object.keys(stored).sort(), [
    "app",
    "createdAt",
    "id",
    "kind",
    "note",
  ]);
  assert.equal(memory.list().length, 1);
});

test("a note is written only by the person's own action", () => {
  const { memory, store } = setup();
  const record = { note: "likes dark mode", kind: "preference" };
  for (const origin of [undefined, "model", "screen", "owner ", "OWNER", 1]) {
    assert.equal(memory.add(record, { origin }).ok, false);
  }
  assert.equal(memory.add(record).ok, false);
  assert.equal(memory.add(record, null).ok, false);
  const kept = memory.add(record, owner).id;
  assert.equal(
    memory.update(kept, { note: "x" }, { origin: "model" }).ok,
    false,
  );
  assert.equal(memory.update(kept, { note: "x" }).ok, false);
  assert.equal(store.list("notes").length, 1);
  assert.equal(store.list("notes")[0].note, "likes dark mode");
});

test("a note with a secret-shaped value or an unknown or forbidden field is refused", () => {
  const { memory, store } = setup();
  for (const note of [
    "my key is sk-abcdefgh12345678",
    "ghp_abcdefgh12345678",
    "bearer abcdefghijkl",
    "data:image/png;base64,AAAA",
    "eyJhbGciOiJIUzI1.eyJzdWIiOiIx",
    "line\nbreak",
    "",
    "x".repeat(LIMITS.noteChars + 1),
  ]) {
    assert.equal(
      memory.add({ note, kind: "fact" }, owner).ok,
      false,
      JSON.stringify(note),
    );
  }
  for (const extra of [
    { password: "a" },
    { text: "a" },
    { path: "C:\\a" },
    { x: 1 },
  ]) {
    assert.equal(
      memory.add({ note: "fine", kind: "fact", ...extra }, owner).ok,
      false,
    );
  }
  assert.equal(memory.add({ note: "fine", kind: "other" }, owner).ok, false);
  assert.equal(
    memory.add({ note: "fine", kind: "fact", app: "Not An App!" }, owner).ok,
    false,
  );
  assert.equal(store.list("notes").length, 0);
});

test("an edit is checked as a whole and cannot add a secret or change the id", () => {
  const { memory, store } = setup();
  const id = memory.add({ note: "calls me Sam", kind: "fact" }, owner).id;
  assert.equal(
    memory.update(id, { note: "token sk-abcdefgh12345678" }, owner).ok,
    false,
  );
  assert.equal(memory.update(id, { id: "x" }, owner).ok, false);
  assert.equal(memory.update(id, { extra: 1 }, owner).ok, false);
  assert.equal(store.get("notes", id).note, "calls me Sam");
  assert.equal(memory.update(id, { note: "calls me Sammy" }, owner).ok, true);
  assert.equal(store.get("notes", id).note, "calls me Sammy");
});

test("at the cap a new note is refused and none is dropped", () => {
  const { memory } = setup();
  for (let i = 0; i < LIMITS.notes; i++)
    assert.equal(memory.add({ note: "n" + i, kind: "fact" }, owner).ok, true);
  const more = memory.add({ note: "one more", kind: "fact" }, owner);
  assert.equal(more.ok, false);
  assert.equal(more.reason, "full");
  assert.equal(memory.list().length, LIMITS.notes);
});

test("disabled returns nothing and writes nothing", () => {
  const { memory, store, disable } = setup();
  const id = memory.add(
    { note: "likes tea", kind: "fact", app: "edge" },
    owner,
  ).id;
  memory.working.set("app", "edge");
  disable();
  assert.deepEqual(memory.retrieve({ app: "edge", words: "tea" }), []);
  assert.equal(memory.working.get("app"), undefined);
  assert.deepEqual(memory.working.snapshot(), {});
  const added = memory.add({ note: "new", kind: "fact" }, owner);
  assert.deepEqual([added.ok, added.reason], [false, "disabled"]);
  assert.equal(memory.update(id, { note: "changed" }, owner).ok, false);
  assert.equal(memory.working.set("x", "y").ok, false);
  assert.equal(store.list("notes").length, 1);
  assert.equal(store.get("notes", id).note, "likes tea");
  // The person can still see, delete and export what was kept.
  assert.equal(memory.list().length, 1);
  assert.equal(
    JSON.parse(memory.exportNotes().json).collections.notes.records.length,
    1,
  );
  assert.equal(memory.remove(id).ok, true);
  assert.equal(memory.list().length, 0);
  disable(false);
  assert.equal(memory.working.get("app"), undefined);
});

test("retrieval is by app and words, bounded and deterministic", () => {
  const { memory } = setup();
  const add = (note, app) =>
    memory.add({ note, kind: "preference", ...(app ? { app } : {}) }, owner);
  add("Spotify volume stays at thirty", "spotify");
  add("Prefers dark playlists", "spotify");
  add("Likes the volume low at night");
  add("Weekly report goes to Dana", "excel");
  add("Unrelated lunch order");
  const a = memory.retrieve({ app: "spotify", words: "set the volume" });
  const b = memory.retrieve({ app: "spotify", words: "set the volume" });
  assert.deepEqual(a, b);
  assert.deepEqual(
    a.map((n) => n.note),
    [
      "Spotify volume stays at thirty",
      "Prefers dark playlists",
      "Likes the volume low at night",
    ],
  );
  assert.deepEqual(
    memory.retrieve({ words: "lunch" }).map((n) => n.note),
    ["Unrelated lunch order"],
  );
  assert.deepEqual(memory.retrieve({ app: "word", words: "zebra" }), []);
  assert.deepEqual(memory.retrieve({}), []);
  assert.equal(memory.retrieve({ app: "spotify", limit: 1 }).length, 1);
  assert.deepEqual(a[0], Object.freeze({ ...a[0] }));
});

test("retrieval never returns more than the limits, and returns only note, kind and app", () => {
  const { memory } = setup();
  for (let i = 0; i < 40; i++)
    memory.add({ note: "shared word number " + i, kind: "fact" }, owner);
  const found = memory.retrieve({ words: "shared", limit: 1000 });
  assert.equal(found.length, LIMITS.retrieved);
  const chars = found.reduce((n, f) => n + f.note.length, 0);
  assert.ok(chars <= LIMITS.retrievedChars);
  for (const f of found)
    assert.deepEqual(Object.keys(f).sort(), ["app", "kind", "note"]);
  assert.deepEqual(memory.retrieve({ words: "shared", limit: 0 }), []);
  assert.deepEqual(memory.retrieve({ words: "shared", limit: -3 }), []);
  assert.equal(
    memory.retrieve({ words: "shared", limit: "9" }).length,
    LIMITS.retrieved,
  );
  assert.deepEqual(memory.retrieve({ words: 5, app: {} }), []);
});

test("a private note is kept and shown to the person but never retrieved", () => {
  const { memory } = setup();
  memory.add(
    { note: "Dana is my manager", kind: "fact", private: true },
    owner,
  );
  memory.add({ note: "Dana likes short mail", kind: "fact" }, owner);
  assert.deepEqual(
    memory.retrieve({ words: "dana" }).map((n) => n.note),
    ["Dana likes short mail"],
  );
  assert.equal(memory.list().length, 2);
  assert.equal(memory.list().filter((n) => n.private).length, 1);
});

test("export returns exactly what is stored, notes only", () => {
  const { memory, store } = setup();
  memory.add({ note: "a", kind: "fact", private: true }, owner);
  memory.add({ note: "b", kind: "preference", app: "edge" }, owner);
  store.add("journal", { tool: "volume.set", tier: 1, outcome: "done" });
  const out = memory.exportNotes();
  assert.equal(out.ok, true);
  const parsed = JSON.parse(out.json);
  assert.deepEqual(Object.keys(parsed.collections), ["notes"]);
  assert.deepEqual(parsed.collections.notes.records, store.list("notes"));
  assert.deepEqual(
    parsed.collections,
    JSON.parse(store.exportJson("notes").json).collections,
  );
});

test("forget deletes every note and the working memory", () => {
  const { memory, store } = setup();
  memory.add({ note: "a", kind: "fact" }, owner);
  memory.working.set("task", "open edge");
  assert.equal(memory.forget().ok, true);
  assert.equal(store.list("notes").length, 0);
  assert.deepEqual(memory.working.snapshot(), {});
});

test("working memory is bounded, memory only and refuses secrets", () => {
  const { memory, store, dir } = setup();
  const w = memory.working;
  assert.equal(w.set("topic", "zebra").ok, true);
  assert.equal(w.get("topic"), "zebra");
  assert.equal(w.set("Bad Key", "x").ok, false);
  assert.equal(w.set("topic", "sk-abcdefgh12345678").ok, false);
  assert.equal(w.set("topic", {}).ok, false);
  assert.equal(w.set("topic", "x".repeat(LIMITS.workingChars + 1)).ok, false);
  assert.equal(w.set("__proto__", "x").ok, false);
  assert.equal(w.get("topic"), "zebra");
  for (let i = 0; i < LIMITS.working + 5; i++) w.set("k" + i, "v");
  assert.ok(Object.keys(w.snapshot()).length <= LIMITS.working);
  assert.equal(w.get("k" + (LIMITS.working + 4)), undefined);
  // Never written: the store file holds no working memory.
  store.add("journal", { tool: "volume.set", tier: 1, outcome: "done" });
  assert.equal(
    fs.readFileSync(path.join(dir, "store.json"), "utf8").includes("zebra"),
    false,
  );
  w.clear();
  assert.deepEqual(w.snapshot(), {});
});

test("the module takes nothing from outside the store and no model or screen text", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../app/memory.js"),
    "utf8",
  );
  const required = [...source.matchAll(/require\("([^"]+)"\)/g)].map(
    (m) => m[1],
  );
  assert.deepEqual(required, ["./store"]);
  for (const word of ["fetch(", "http", "process.", "fs."])
    assert.equal(source.includes(word), false, word);
});
