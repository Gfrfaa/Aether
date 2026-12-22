// What Aether may offer to remember (MEMORY-15, MEMORY-16): the fixed rule, what
// is kept after a yes and a no, and the switch on My notes. Made-up sentences.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { createStore } = require("../app/store");
const { createNotes } = require("../app/notes");
const { pick } = require("../app/remember");
const { createStoredData } = require("../app/stored-data");
const { loadSettings } = require("./fixtures/settings-page");

test("the 24 sentences the plan tried", () => {
  for (const [said, want] of [
    [
      "I play Fortnite and I’m new to Marvel Rivals. Who should I play first?",
      "I play Fortnite",
    ],
    [
      "My game is called Lava Hop. Give me 3 ideas",
      "My game is called Lava Hop",
    ],
    [
      "I'm making an obby for phones, how big should the buttons be?",
      "I'm making an obby for phones",
    ],
    ["i use a controller. best settings for rivals", "i use a controller"],
    ["I prefer short answers", "I prefer short answers"],
    ["I don't play Fortnite any more", ""],
    ["I don't think I like horror games", ""],
    ["I use this script but it breaks", ""],
    ["Why does my door not open?", ""],
    ["I like it, make it longer", ""],
    ["I play as Punisher when my friend is healer", ""],
    ["My password is Sunny-day-42", ""],
    ["My name is Sam", ""],
    ["Should I play Jeff?", ""],
    ["my brother says I play Fortnite too much", ""],
    ["Fix the bug in line 3", ""],
    ["i mostly play rivals now", "i mostly play rivals now"],
    ["Fortnite player here, new to rivals", ""],
    ["my favourite character is Jeff", "my favourite character is Jeff"],
    ["I never play support", ""],
    [
      "I make Roblox games in Luau. Plan level 8.",
      "I make Roblox games in Luau",
    ],
    ["My mum is sick", ""],
    ["My friend is really annoying", ""],
    ["we are making a tycoon with my cousin", ""],
  ])
    assert.equal(pick(said), want, said);
});

test("sentences it was not tuned on", () => {
  for (const [said, want] of [
    ["Hi! I’m new to Blender, where do I start?", "I’m new to Blender"],
    ["I main Luna; who counters her?", "I main Luna"],
    [
      "Plan a boss fight.\nMy project is a horror game for two players.",
      "My project is a horror game for two players",
    ],
    ["I use VS Code 2.1 because I like it", "I use VS Code 2.1"],
    ["I am working on a racing map", "I am working on a racing map"],
    // One that turns, or that points at something else.
    ["I cannot play tonight. I use nothing special", ""],
    ["I prefer neither of them", ""],
    ["I play Fortnite if my ping is low", ""],
    ["I make those maps", ""],
    // A question says nothing about the person.
    ["I use Luau?", ""],
    // Too short, too long.
    ["I play", ""],
    ["I use " + "very ".repeat(12) + "old things", ""],
    // Secrets, links, numbers and other people.
    ["I use ghp_" + "aB3dE5fG7h".repeat(4), ""],
    ["I use sam@example.com for Roblox", ""],
    ["I use the number 98765 43210", ""],
    ["I use www.example.com for music", ""],
    ["I use https://example.org/x for music", ""],
    ["I play Roblox with my sister Ana", ""],
    ["I use the pin 4821 for my bank", ""],
    ["", ""],
  ])
    assert.equal(pick(said), want, said);
});

test("sentences about accounts, codes, health and other people, and other people's sentences", () => {
  for (const said of [
    "I use Fluffy for my bank login",
    "I use the code tiger blue for my safe",
    "I use 4821 for my door",
    "I use 4821 every day",
    "I always use mothers maiden Sharma for security questions",
    "I use insulin every morning before school",
    "I play with Ana from class 9B",
    "I use tr1ckyPw for my roblox account",
    "I use tr1ckyPw for everything",
    "i use abc123xyz to log in",
    "I use my school login 4412 for roblox",
    "I use Rahul's Netflix account",
    "I use Rahul’s old controller",
    "Translate to Spanish: I use the bus every day",
    "Translate to Spanish:\nI use the bus every day",
    "Translate this to Spanish. I use the bus every day",
    "Fix this sentence: I play football since 5 years",
    "Pretend you are a pirate. I use a sword",
  ])
    assert.equal(pick(said), "", said);
  for (const said of [
    "I play Baldur's Gate 3",
    "I use VS Code 2.1",
    "I play Forza Horizon since 2021",
    "I use an RTX 4060 laptop",
  ])
    assert.equal(pick(said), said);
});

function open(t, extra = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-remember-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  let clock = 1000;
  const store = createStore({ dir, now: () => clock++ });
  const world = { off: false, ask: true };
  const notes = createNotes({
    store,
    isOff: () => world.off,
    setOff: (value) => (world.off = value),
    mayAsk: () => world.ask,
    setAsk: (value) => (world.ask = value),
    ...extra,
  });
  return { dir, store, notes, world };
}

test("Yes saves exactly the words, as a fact, and they aren't offered again", async (t) => {
  const { notes, store } = open(t);
  const words = notes.suggest("I play Fortnite. Who first?");
  assert.equal(words, "I play Fortnite");
  assert.equal(store.list("notes").length, 0, "nothing is saved by itself");
  assert.equal(notes.keep(words).ok, true);
  const [note] = store.list("notes");
  assert.deepEqual([note.note, note.kind], ["I play Fortnite", "fact"]);
  assert.equal(notes.suggest("i play FORTNITE!"), "");
  assert.equal((await notes.call("list")).rows[0].yes, true);
  // Also when a longer note or About me says it already.
  notes.keep("I use a controller in racing games");
  assert.equal(notes.suggest("I use a controller"), "");
  await notes.call("about", undefined, "I make Roblox games. Be brief.");
  assert.equal(notes.suggest("I make Roblox games"), "");
  assert.equal(notes.suggest("I make Roblox"), "");
  assert.equal(notes.suggest("I make Robl games"), "I make Robl games");
});

test("Save refuses what a note can't hold, and saves nothing", (t) => {
  const { notes, store } = open(t);
  for (const bad of [
    "",
    "it",
    "a".repeat(201),
    "one\ntwo",
    "my token = ghp_" + "aB3dE5fG7h".repeat(4),
    'password: "Sunny-day-42"',
    undefined,
    7,
  ]) {
    const done = notes.keep(bad);
    assert.equal(done.ok, false, String(bad));
    assert.ok(done.text && !done.text.includes("Sunny"));
  }
  assert.equal(store.list("notes").length, 0);
});

test("No keeps a code and never the words", async (t) => {
  const { dir, notes, store } = open(t);
  assert.equal(notes.decline("I play Fortnite").ok, true);
  assert.equal(notes.suggest("Hello. i play fortnite."), "");
  assert.equal(notes.suggest("I play Rivals"), "I play Rivals");
  const file = fs.readFileSync(path.join(dir, "store.json"), "utf8");
  assert.doesNotMatch(file, /fortnite/i);
  // Two PCs, or two refusals, give two codes for the same words.
  store.clear("refusals");
  const [before] = JSON.parse(file).collections.refusals.records;
  notes.decline("I play Fortnite");
  notes.decline("I play Fortnite");
  const after = store.list("refusals");
  assert.equal(after.length, 1, "once is enough");
  assert.notEqual(after[0].code, before.code);
  assert.equal((await notes.call("list")).refused, 1);
});

test("at 500 refusals nothing is offered, and none is dropped", (t) => {
  const { notes, store } = open(t);
  const { list } = store;
  store.list = (name) =>
    name === "refusals"
      ? Array(500).fill({ salt: "0".repeat(32), code: "0".repeat(64) })
      : list(name);
  assert.equal(notes.suggests(), false);
  assert.equal(notes.suggest("I play Fortnite"), "");
  assert.equal(createStore({ dir: "x" }).names.includes("refusals"), true);
});

test("the switch and notes off both end it", async (t) => {
  const { notes, world, store } = open(t);
  assert.equal((await notes.call("suggest", undefined, "yes")).ok, false);
  assert.equal((await notes.call("suggest", "x", false)).ok, false);
  assert.equal((await notes.call("suggest", undefined, false)).ok, true);
  assert.equal(world.ask, false);
  assert.equal(notes.suggest("I play Fortnite"), "");
  await notes.call("suggest", undefined, true);
  world.off = true;
  assert.equal(notes.suggest("I play Fortnite"), "");
  assert.equal(notes.keep("I play Fortnite").ok, false);
  assert.equal(notes.decline("I play Fortnite").ok, false);
  assert.equal(store.list("notes").length + store.list("refusals").length, 0);
});

test("“Forget what I said no to” asks first, through Stored data", async (t) => {
  const { dir, notes, store } = open(t);
  notes.decline("I play Fortnite");
  let yes = false;
  const asked = [];
  const data = createStoredData({
    store,
    dir,
    review: async (words) => (asked.push(words), yes),
  });
  assert.equal((await data.call("list", "refusals")).rows[0].detail, "");
  assert.equal((await data.call("clear", "refusals")).ok, false);
  assert.match(asked[0].title, /from What you said no to/);
  yes = true;
  assert.equal((await data.call("clear", "refusals")).ok, true);
  assert.equal(notes.suggest("I play Fortnite"), "I play Fortnite");
});

test("the page: the switch, what was refused, and a note from a yes", async () => {
  const calls = [];
  const state = { on: true, suggest: true, refused: 3 };
  const page = loadSettings({
    bridges: {
      notes: async (act, _id, value) => {
        calls.push([act, value]);
        if (act === "suggest") state.suggest = value;
        if (act === "off") state.on = false;
        return {
          ok: true,
          ...state,
          about: "",
          rows: [
            {
              id: "n1",
              note: "I play Fortnite",
              private: false,
              yes: true,
              at: new Date(2026, 11, 22).getTime(),
            },
          ],
        };
      },
      store: async (...args) => {
        calls.push(args);
        state.refused = 0;
        return { ok: true, text: "Deleted 3." };
      },
    },
  });
  await page.open("notes");
  assert.match(page.text(), /You said yes on (?:22 December|December 22)/);
  assert.match(page.text(), /From what you type in the chat, if you say yes\./);
  await page.press("Suggest things to remember");
  assert.deepEqual(
    calls.find(([act]) => act === "suggest"),
    ["suggest", false],
  );
  await page.press("Forget what I said no to");
  assert.deepEqual(calls.find(([act]) => act === "clear").slice(0, 2), [
    "clear",
    "refusals",
  ]);
  assert.doesNotMatch(page.text(), /Forget what I said no to/);
  state.refused = 500;
  await page.press("Use my notes");
  assert.match(page.text(), /Off, because notes are off\./);
  assert.match(page.text(), /The list is full, so Aether suggests nothing/);
});
