// The Stored data page's main-process side (P5-screen, PRODUCT STORE-8 to
// STORE-12, MEMORY-1 to MEMORY-3). A real store in a temporary folder, a fake
// review and a fake save dialog. Nothing is shown, asked or sent anywhere.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore, names } = require("../app/store");
const { createStoredData, acts, shown } = require("../app/stored-data");

function setup(t, options = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-data-"));
  const out = fs.mkdtempSync(path.join(os.tmpdir(), "aether-export-"));
  t.after(() => {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.rmSync(out, { recursive: true, force: true });
  });
  let clock = 1_700_000_000_000;
  const store = options.store ?? createStore({ dir, now: () => clock++ });
  const asked = [];
  const picked = [];
  const data = createStoredData({
    store,
    dir,
    review: async (words) => {
      asked.push(words);
      if (options.review instanceof Error) throw options.review;
      return options.review ?? true;
    },
    saveTo: async (name) => {
      picked.push(name);
      return options.saveTo === undefined
        ? path.join(out, name)
        : options.saveTo;
    },
    busy: () => !!options.busy?.(),
    write: options.write,
    chats: options.chats,
    habits: options.habits,
  });
  return { dir, out, store, data, asked, picked };
}

function fill(store) {
  const ids = {};
  ids.task = store.add("tasks", {
    status: "done",
    startedAt: 1,
    steps: 3,
    tools: ["desktop.click"],
  }).id;
  ids.failed = store.add("tasks", { status: "failed", startedAt: 2 }).id;
  ids.schedule = store.add("schedules", {
    procedure: "device.battery",
    repeat: "daily",
    at: 3,
    enabled: true,
  }).id;
  ids.procedure = store.add("procedures", {
    name: "Tidy downloads",
    source: "learned",
    steps: 4,
    approved: true,
  }).id;
  ids.journal = store.add("journal", {
    tool: "device.volume",
    tier: 1,
    outcome: "done",
  }).id;
  ids.suggestion = store.add("suggestions", {
    kind: "repeat",
    about: "0123456789abcdef",
    outcome: "shown",
  }).id;
  return ids;
}

test("the summary gives a count per collection and nothing from a record", async (t) => {
  const { store, data } = setup(t);
  fill(store);
  const summary = await data.call("summary");
  assert.equal(summary.ok, true);
  assert.deepEqual(
    summary.collections.map((c) => c.name),
    names,
  );
  const tasks = summary.collections.find((c) => c.name === "tasks");
  assert.deepEqual(
    { records: tasks.records, dropped: tasks.dropped },
    { records: 2, dropped: 0 },
  );
  assert.equal(summary.total, 6);
  assert.equal(typeof tasks.label, "string");
  // No ids, no field values, no names.
  assert.doesNotMatch(
    JSON.stringify(summary),
    /Tidy downloads|device\.|[0-9a-f]{8}-/,
  );
});

test("a list shows only words Aether chose, the time and the id, newest first", async (t) => {
  const { store, data } = setup(t);
  const ids = fill(store);
  const list = await data.call("list", "tasks");
  assert.equal(list.ok, true);
  assert.equal(list.total, 2);
  assert.deepEqual(
    list.rows.map((r) => r.id),
    [ids.failed, ids.task],
  );
  for (const row of list.rows)
    assert.deepEqual(Object.keys(row).sort(), ["at", "detail", "id", "title"]);
  // A procedure keeps the name the person gave it; a journal row its tool.
  const procedures = await data.call("list", "procedures");
  assert.equal(procedures.rows[0].title, "Tidy downloads");
  const journal = await data.call("list", "journal");
  assert.equal(journal.rows[0].title, "device.volume");
  assert.equal(journal.oneByOne, false);
  assert.equal(procedures.oneByOne, true);
  // Every field a list may show is a field the schema has.
  for (const [name, fields] of Object.entries(shown))
    for (const field of fields)
      assert.ok(
        Object.hasOwn(require("../app/store").collections[name].fields, field),
        name + "." + field,
      );
});

test("a long collection lists its newest hundred and says how many there are", async (t) => {
  const { store, data } = setup(t);
  for (let i = 0; i < 130; i++)
    store.add("journal", { tool: "device.volume", tier: 1, outcome: "done" });
  const list = await data.call("list", "journal");
  assert.equal(list.rows.length, 100);
  assert.equal(list.total, 130);
});

test("anything not a known act, collection or id is refused without asking", async (t) => {
  const { store, data, asked } = setup(t);
  fill(store);
  for (const args of [
    ["add", "tasks", { status: "done", startedAt: 1 }],
    ["update", "tasks", "x"],
    ["remember", "tasks", "x"],
    ["list", "passwords"],
    ["list", "__proto__"],
    ["list", "all"],
    ["delete", "tasks", "../store.json"],
    ["delete", "tasks", 7],
    ["delete", "all", "00000000-0000-0000-0000-000000000000"],
    ["clear", "secrets"],
    ["export", "toString"],
    [{ act: "list" }],
  ]) {
    const result = await data.call(...args);
    assert.equal(result.ok, false, JSON.stringify(args));
  }
  assert.deepEqual(asked, []);
  assert.equal(store.counts().tasks.records, 2);
  assert.deepEqual(acts, ["summary", "list", "delete", "clear", "export"]);
});

test("delete one asks first; no keeps it, yes deletes it, and the list follows", async (t) => {
  const kept = setup(t, { review: false });
  const ids = fill(kept.store);
  const no = await kept.data.call("delete", "tasks", ids.task);
  assert.equal(no.ok, false);
  assert.equal(no.reason, "kept");
  assert.equal(kept.asked.length, 1);
  assert.ok(kept.store.get("tasks", ids.task));

  const yes = setup(t);
  const other = fill(yes.store);
  const done = await yes.data.call("delete", "tasks", other.task);
  assert.equal(done.ok, true);
  assert.equal(yes.store.get("tasks", other.task), undefined);
  const list = await yes.data.call("list", "tasks");
  assert.deepEqual(
    list.rows.map((r) => r.id),
    [other.failed],
  );
  // The question is Aether's own words: the collection's name, never a value.
  const [words] = yes.asked;
  assert.deepEqual(Object.keys(words).sort(), [
    "details",
    "no",
    "title",
    "yes",
  ]);
  assert.doesNotMatch(JSON.stringify(words), /desktop\.click|[0-9a-f]{8}-/);
});

test("a review that fails or was already open deletes nothing", async (t) => {
  const { store, data } = setup(t, { review: new Error("closed") });
  const ids = fill(store);
  const result = await data.call("delete", "procedures", ids.procedure);
  assert.equal(result.ok, false);
  assert.equal(result.reason, "kept");
  assert.ok(store.get("procedures", ids.procedure));
});

test("a write that fails deletes nothing and says so", async (t) => {
  const { store, data } = setup(t);
  const ids = fill(store);
  const broken = {
    ...store,
    remove: () => ({ ok: false, reason: "write-failed" }),
    clear: () => ({ ok: false, reason: "write-failed" }),
    clearAll: () => ({ ok: false, reason: "write-failed" }),
  };
  const again = createStoredData({
    store: broken,
    dir: "/nowhere",
    review: async () => true,
    saveTo: async () => null,
    busy: () => false,
  });
  for (const args of [
    ["delete", "tasks", ids.task],
    ["clear", "tasks"],
    ["clear", "all"],
  ]) {
    const result = await again.call(...args);
    assert.equal(result.ok, false);
    assert.equal(result.reason, "failed");
    assert.equal(typeof result.text, "string");
  }
  assert.equal(store.counts().tasks.records, 2);
  assert.ok(data);
});

test("the device journal is deleted all together, never one entry", async (t) => {
  const { store, data, asked } = setup(t);
  const ids = fill(store);
  const one = await data.call("delete", "journal", ids.journal);
  assert.equal(one.ok, false);
  assert.equal(one.reason, "together");
  assert.deepEqual(asked, []);
  assert.equal((await data.call("clear", "journal")).ok, true);
  assert.equal(store.counts().journal.records, 0);
});

test("delete all asks with the count, and an empty collection asks nothing", async (t) => {
  const { store, data, asked } = setup(t);
  fill(store);
  const result = await data.call("clear", "tasks");
  assert.equal(result.ok, true);
  assert.equal(store.counts().tasks.records, 0);
  assert.equal(store.counts().schedules.records, 1);
  assert.match(asked[0].title, /2/);
  const empty = await data.call("clear", "tasks");
  assert.equal(empty.ok, false);
  assert.equal(empty.reason, "empty");
  assert.equal(asked.length, 1);
  assert.equal((await data.call("clear", "all")).ok, true);
  for (const name of names) assert.equal(store.counts()[name].records, 0);
  // Final review 1, finding 10: the question names everything it deletes.
  assert.match(
    asked.at(-1).details,
    /task history, schedules, saved procedures and their earlier versions, playbooks, modes, device changes, suggestions, habits, notes, About me, what you said no to, skills and chats\./,
  );
});

test("the Offers page deletes its history and every Never together, and asks once", async (t) => {
  const { store, data, asked } = setup(t);
  fill(store);
  store.add("offersOff", { kind: "missed", about: "0123456789abcdef" });
  const before = store.counts();
  const count = before.suggestions.records + before.offersOff.records;
  assert.equal((await data.call("clear", "offers")).ok, true);
  assert.equal(asked.length, 1);
  assert.equal(asked[0].title, `Delete all ${count} from Offers?`);
  const after = store.counts();
  assert.equal(after.suggestions.records + after.offersOff.records, 0);
  assert.equal(after.tasks.records, before.tasks.records);
  // It is no list of its own.
  for (const act of ["list", "export"])
    assert.equal((await data.call(act, "offers")).reason, "unknown");
});

test("habits are counted, and go with the Offers page's list and with everything", async (t) => {
  let left = 3;
  let works = true;
  const habits = {
    count: () => left,
    clear() {
      if (works) left = 0;
      return works;
    },
  };
  const { store, data, asked } = setup(t, { habits });
  const { total, habits: kept } = await data.call("summary");
  assert.deepEqual([total, kept], [3, 3]);
  assert.equal((await data.call("clear", "offers")).ok, true);
  assert.equal(asked[0].title, "Delete all 3 from Offers?");
  assert.equal(left, 0);
  left = 2;
  assert.equal((await data.call("clear", "tasks")).reason, "empty");
  assert.equal((await data.call("clear", "all")).text, "Deleted 2.");
  assert.equal(left, 0);
  // Not deleted: said, and nothing else is.
  left = 1;
  works = false;
  fill(store);
  assert.equal((await data.call("clear", "all")).reason, "failed");
  assert.ok(store.counts().tasks.records);
});

test("nothing is deleted while Aether is working, and nothing is asked", async (t) => {
  const { store, data, asked } = setup(t, { busy: () => true });
  const ids = fill(store);
  for (const args of [
    ["delete", "tasks", ids.task],
    ["clear", "tasks"],
    ["clear", "all"],
  ]) {
    const result = await data.call(...args);
    assert.equal(result.reason, "busy");
  }
  assert.deepEqual(asked, []);
  assert.equal(store.counts().tasks.records, 2);
});

test("export writes exactly one collection to the file the person picked", async (t) => {
  const { store, data, picked, out } = setup(t);
  fill(store);
  const result = await data.call("export", "procedures");
  assert.equal(result.ok, true);
  assert.equal(picked.length, 1);
  assert.match(picked[0], /^aether-procedures-\d{4}-\d{2}-\d{2}\.json$/);
  const written = JSON.parse(
    fs.readFileSync(path.join(out, picked[0]), "utf8"),
  );
  assert.deepEqual(Object.keys(written.collections), ["procedures"]);
  assert.deepEqual(
    written.collections.procedures.records,
    store.list("procedures"),
  );
  // Never another collection's records.
  const text = JSON.stringify(written);
  assert.doesNotMatch(text, /device\.volume|device\.battery|0123456789abcdef/);
  // The page learns that it worked, not where the file is.
  assert.doesNotMatch(
    JSON.stringify(result),
    new RegExp(out.replace(/\\/g, "\\\\")),
  );

  const all = await data.call("export", "all");
  assert.equal(all.ok, true);
  const every = JSON.parse(fs.readFileSync(path.join(out, picked[1]), "utf8"));
  assert.deepEqual(Object.keys(every.collections), names);
});

test("the chats are counted, go with everything and are in no export", async (t) => {
  const chats = { kept: 2, left: 0, count: () => chats.kept };
  chats.clear = () => ((chats.kept = chats.left), !chats.left);
  const { data, asked, picked, out } = setup(t, { chats });
  const summary = await data.call("summary");
  assert.deepEqual([summary.chats, summary.total], [2, 2]);
  const exported = await data.call("export", "all");
  assert.equal(exported.text, "Exported, without your chats and habits.");
  const written = fs.readFileSync(path.join(out, picked[0]), "utf8");
  assert.equal(JSON.parse(written).collections.chats, undefined);
  // One collection never touches them.
  await data.call("clear", "notes");
  assert.equal(chats.kept, 2);
  assert.equal((await data.call("clear", "all")).text, "Deleted 2.");
  assert.equal(asked.length, 1);
  Object.assign(chats, { kept: 2, left: 1 });
  assert.match((await data.call("clear", "all")).text, /every chat/);
});

test("export cancelled, refused or failing writes nothing", async (t) => {
  const cancelled = setup(t, { saveTo: null });
  fill(cancelled.store);
  const none = await cancelled.data.call("export", "tasks");
  assert.equal(none.ok, false);
  assert.equal(none.reason, "cancelled");

  // A relative path, or one inside Aether's own folder, is refused.
  for (const where of ["relative.json", null]) {
    const bad = setup(t, { saveTo: where });
    fill(bad.store);
    const target = where ?? path.join(bad.dir, "store.json");
    const again = createStoredData({
      store: bad.store,
      dir: bad.dir,
      review: async () => true,
      saveTo: async () => target,
      busy: () => false,
    });
    const before = fs.readFileSync(path.join(bad.dir, "store.json"), "utf8");
    const result = await again.call("export", "tasks");
    assert.equal(result.ok, false);
    assert.equal(result.reason, "refused");
    assert.equal(
      fs.readFileSync(path.join(bad.dir, "store.json"), "utf8"),
      before,
    );
  }

  const failing = setup(t, {
    write: () => {
      throw Error("disk full");
    },
  });
  fill(failing.store);
  const failed = await failing.data.call("export", "tasks");
  assert.equal(failed.ok, false);
  assert.equal(failed.reason, "failed");
  assert.deepEqual(fs.readdirSync(failing.out), []);
});

test("nothing a page sends can write a record: there is no add or update", async (t) => {
  const { store, data } = setup(t);
  const before = JSON.stringify(store.counts());
  for (const act of ["add", "update", "set", "remember", "import"])
    await data.call(act, "procedures", {
      name: "Remember this",
      source: "saved",
      approved: true,
    });
  assert.equal(JSON.stringify(store.counts()), before);
  const source = fs.readFileSync(
    path.join(__dirname, "../app/stored-data.js"),
    "utf8",
  );
  assert.doesNotMatch(source, /store\.(add|update)\(/);
});
