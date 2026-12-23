const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const test = require("node:test");
const { build } = require("../app/setup-items");
const { pages: hostPages } = require("../app/settings-host");

// Load the Settings document with a narrow synthetic bridge. There is no bar,
// microphone, command, approval, warm-up, or desktop in this context.
async function load(
  initial,
  shortcut,
  store,
  skills,
  notes,
  mcp,
  more,
  offers,
) {
  const calls = [],
    events = new Map();
  const saved = {
    platform: "win32",
    provider: "chatgpt",
    preferences: "saved",
    shortcutKeys: ["Control", "Space"],
    permissions: { mic: "ready" },
    voice: false,
    talkKeysLabels: [],
    show: "tray",
    startedAtLogin: false,
    autoListen: false,
    onboarded: true,
    ...more,
  };
  let emit;
  const node = (tag) => ({
    tag,
    children: [],
    scrollTop: 0,
    classList: { add() {}, toggle() {}, remove() {} },
    addEventListener() {},
    setAttribute(key, value) {
      this[key] = value;
    },
    getAttribute(key) {
      return this[key] ?? null;
    },
    append(...nodes) {
      this.children.push(...nodes);
    },
    replaceChildren(...nodes) {
      this.children = nodes;
    },
    after(...nodes) {
      root.append(...nodes);
    },
    querySelector(selector) {
      if (selector.includes("[role=heading]")) return this.children[0];
      return this.children.find(
        (child) =>
          child?.tag === selector || child?.className === selector.slice(1),
      );
    },
    querySelectorAll(selector) {
      return selector.includes("[role=heading]") ? [this.children[0]] : [];
    },
    focus() {
      document.activeElement = this;
    },
  });
  const root = node("main");
  const document = {
    body: { classList: { contains: (name) => name === "settings-window" } },
    documentElement: node("html"),
    getElementById: (id) =>
      ["bar", "gear", "settings"].includes(id) ? root : null,
    createElement: node,
    createElementNS: (_, tag) => node(tag),
  };
  const context = vm.createContext({
    document,
    setTimeout,
    clearTimeout,
    window: {
      addEventListener: (name, fn, capture) =>
        events.set(capture ? "capture" : name, fn),
      removeEventListener: (name, fn, capture) =>
        events.delete(capture ? "capture" : name),
    },
    sky: {
      ...(store && {
        async store(...args) {
          calls.push(["store", ...args]);
          return store(...args);
        },
      }),
      ...(skills && {
        async skills(...args) {
          calls.push(["skills", ...args]);
          return skills(...args);
        },
      }),
      ...(notes && {
        async notes(...args) {
          calls.push(["notes", ...args]);
          return notes(...args);
        },
      }),
      ...(mcp && {
        async mcp(...args) {
          calls.push(["mcp", ...args]);
          return mcp(...args);
        },
      }),
      ...(offers && {
        async offers(...args) {
          calls.push(["offers", ...args]);
          return offers(...args);
        },
      }),
      send(name) {
        calls.push([name]);
      },
      on(name, fn) {
        assert.equal(name, "ui");
        emit = fn;
      },
      async invoke(...args) {
        calls.push(args);
        if (args[0] === "settings") return saved;
        if (args[0] === "shortcut") return shortcut?.(args[1]);
        if (args[0] === "setupItems") return build({ claude: "ready" });
        if (args[0] === "set") return { ...saved, [args[1]]: args[2] };
        throw Error("Unexpected call");
      },
    },
  });
  const run = (source) => vm.runInContext(source, context);
  const read = (name) =>
    fs.readFileSync(path.join(__dirname, "../app", name), "utf8");
  for (const [, name] of read("settings.html").matchAll(
    /<script src="([^"]+)"/g,
  ))
    if (!name.startsWith("glass")) run(read(name));
  emit("open", initial);
  emit("prefs", saved);
  await new Promise(setImmediate);
  return { run, emit, root, calls, events, document, saved };
}

test("Settings opens the requested page without starting a session and ignores unrelated events", async () => {
  const { run, emit, calls, root, events } = await load("shortcut");
  assert.equal(run("page"), "shortcut");
  root.scrollTop = 120;
  emit("open", "shortcut");
  assert.equal(root.scrollTop, 120);
  for (const name of ["listen", "review", "answering", "opened", "record"])
    emit(name, true);
  assert.deepEqual(calls, []);
  assert.equal(run("page"), "shortcut");
  emit("open", "__proto__");
  assert.equal(run("page"), "main");
  events.get("keydown")({ key: "Escape", preventDefault() {} });
  assert.deepEqual(calls, [["close"]]);
});

test("Settings keeps unsaved instructions across open, back, preference refresh and native close", async () => {
  const { run, root, emit, calls, events, saved, document } =
    await load("instructions");
  const area = root.querySelector("textarea");
  area.value = "not saved";
  emit("prefs", { ...saved, voice: true });
  emit("open", "shortcut");
  run("settingsBack()");
  let prevented = false;
  events.get("beforeunload")({
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, true);
  assert.equal(document.activeElement, area);
  assert.equal(
    root.children.filter((n) => n.className === "unsaved").length,
    1,
  );
  assert.equal(run("page"), "instructions");
  assert.equal(area.value, "not saved");
  assert.deepEqual(calls, []);
  root.children.find((node) => node.className === "two").children[0].onclick();
  assert.equal(run("page"), "ai");
  events.get("beforeunload")({
    preventDefault() {
      assert.fail("Already discarded");
    },
  });
  assert.deepEqual(calls, []);
});

// Offers (PROACT-1, PROACT-10).
const offerPage = (more = {}) => ({
  ok: true,
  today: 3,
  most: 10,
  held: null,
  habits: [],
  never: [],
  lost: null,
  ...more,
});
const wordsOf = (node) =>
  typeof node === "string"
    ? node
    : [node?.textContent, ...(node?.children ?? []).map(wordsOf)].join("");
const everything = (node) => [
  node,
  ...(node?.children ?? []).flatMap(everything),
];
const named = (root, text) =>
  everything(root).find(
    (node) => /^button/.test(node?.tag) && wordsOf(node).startsWith(text),
  );
const loadOffers = (page, more, offers = () => offerPage(), store) =>
  load(
    page,
    undefined,
    store,
    undefined,
    undefined,
    undefined,
    { quietHours: [1320, 420], ...more },
    offers,
  );

test("Permissions has the one switch for offers, off at first, and the page only while it is on", async () => {
  const off = await loadOffers("permissions", { offers: false });
  const button = named(off.root, "Offer help");
  assert.equal(button["aria-checked"], "false");
  assert.equal(named(off.root, "Offers"), undefined);
  assert.match(wordsOf(button), /only shown until you click/);
  await button.onclick();
  assert.deepEqual(
    off.calls.find(([name]) => name === "set"),
    ["set", "offers", true],
  );
  await new Promise(setImmediate);
  const row = named(off.root, "Offers");
  assert.match(wordsOf(row), /Quiet from 22:00 to 7:00.*3 of 10 today/);
  row.onclick();
  assert.equal(off.run("page"), "offers");
  // Aether has offers on Windows only.
  const mac = await loadOffers("permissions", { platform: "darwin" });
  assert.equal(named(mac.root, "Offer help"), undefined);
});

test("the Offers page says why the last one was held, what Never is kept, and what was lost", async () => {
  const at = new Date();
  at.setHours(14, 20, 0, 0);
  const id = "0f8f7c1e-1111-4222-8333-444455556666";
  let never = [{ id, title: "Paused tasks", at: at.getTime() }];
  const asked = [];
  const page = await loadOffers(
    "permissions",
    { offers: true },
    (act, which) => {
      if (act === "again") {
        asked.push(which);
        never = [];
      }
      return offerPage({
        never,
        held: { at: at.getTime(), why: "a game was in front" },
        lost: { name: "store.json.corrupt-5", at: at.getTime() },
      });
    },
    async (act) =>
      act === "summary"
        ? { ok: true, collections: [], chats: 0, total: 0 }
        : { ok: false, reason: "kept", text: "Nothing deleted." },
  );
  await new Promise(setImmediate);
  page.run('go("offers")');
  await new Promise(setImmediate);
  const text = wordsOf(page.root);
  assert.match(text, /3 of 10 today/);
  assert.match(text, /Last held back at 14:20: a game was in front/);
  assert.match(text, /every Never from before is gone.*store\.json\.corrupt-5/);
  named(page.root, "Allow again").onclick();
  await new Promise(setImmediate);
  assert.deepEqual(asked, [id]);
  assert.equal(named(page.root, "Allow again"), undefined);
  // Deleting asks in its own window, through Stored data.
  named(page.root, "Delete all of this").onclick();
  await new Promise(setImmediate);
  assert.deepEqual(
    page.calls
      .filter(([name, act]) => name === "store" && act !== "summary")
      .map((call) => call.slice(0, 3)),
    [["store", "clear", "offers"]],
  );
  assert.match(wordsOf(page.root), /Nothing deleted\./);
});

test("the Offers page lists each habit by its words, and Remove takes one away", async () => {
  const id = "0123456789abcdef";
  let habits = [
    { id, title: "Open Spotify", detail: "Around 9:00, every day" },
  ];
  let problem = "Couldn’t delete. Nothing changed.";
  const asked = [];
  const page = await loadOffers(
    "permissions",
    { offers: true },
    (act, which) => {
      if (act !== "remove") return offerPage({ habits });
      asked.push(which);
      if (problem) return offerPage({ habits, problem });
      habits = [];
      return offerPage({ habits });
    },
  );
  page.run('go("offers")');
  await new Promise(setImmediate);
  const text = () => wordsOf(page.root);
  assert.match(
    text(),
    /Offered at their timeOpen SpotifyAround 9:00, every dayRemove/,
  );
  assert.match(text(), /Claude gets a habit’s words only when you press Do it/);
  named(page.root, "Remove").onclick();
  await new Promise(setImmediate);
  assert.match(text(), /Couldn’t delete\. Nothing changed\./);
  problem = "";
  named(page.root, "Remove").onclick();
  await new Promise(setImmediate);
  assert.deepEqual(asked, [id, id]);
  assert.doesNotMatch(text(), /Offered at their time|Couldn’t delete/);
});

test("quiet hours: four choices, and none of them is no choice at all", async () => {
  const page = await loadOffers("permissions", { offers: true });
  page.run('go("offers")');
  await new Promise(setImmediate);
  named(page.root, "Quiet hours").onclick();
  assert.equal(page.run("page"), "quiet");
  const choice = (text) => named(page.root, text);
  assert.equal(choice("22:00 to 7:00").ariaChecked, "true");
  for (const [text, from, to] of [
    ["21:00 to 8:00", 1260, 480],
    ["Midnight to 6:00", 0, 360],
    ["No quiet hours", 0, 0],
  ]) {
    page.calls.length = 0;
    await choice(text).onclick();
    assert.deepEqual(
      page.calls.filter(([name]) => name === "set"),
      [
        ["set", "quietFrom", from],
        ["set", "quietTo", to],
      ],
    );
  }
  // Only hours do that: none of them rest nothing.
  assert.match(
    wordsOf(page.root),
    /Hours you choose also rest Aether’s other notifications\./,
  );
});

test("with no quiet hours chosen, the row doesn't say that no offers come then", async () => {
  for (const [quietHours, says] of [
    [[1320, 420], /Quiet hoursNo offers then/],
    [[0, 0], /Quiet hoursOffers can come at any hour/],
  ]) {
    const page = await loadOffers("permissions", { offers: true, quietHours });
    page.run('go("offers")');
    await new Promise(setImmediate);
    assert.match(wordsOf(named(page.root, "Quiet hours")), says);
  }
});

test("Privacy and data lets the person turn Claude's watching on and off, only with Claude on Windows", async () => {
  const { root, emit, calls, saved } = await load("privacy");
  const words = (node) =>
    typeof node === "string"
      ? node
      : [node?.textContent, ...(node?.children ?? []).map(words)].join("");
  const label = "Let Claude watch video";
  const find = (node) =>
    node?.role === "switch" && words(node).startsWith(label)
      ? node
      : (node?.children ?? []).map(find).find(Boolean);
  assert.ok(!words(root).includes(label), "another AI");
  const claude = { ...saved, provider: "claude", shareVideo: false };
  emit("prefs", { ...claude, platform: "darwin" });
  assert.ok(!words(root).includes(label), "another system");
  emit("prefs", claude);
  assert.match(
    words(root),
    /Each time you type “watch”, a few moments of your whole screen go to Claude\. That includes anything on top, like a message that pops up\./,
  );
  for (const shareVideo of [false, true]) {
    emit("prefs", { ...claude, shareVideo });
    const button = find(root);
    assert.equal(String(button["aria-checked"]), String(shareVideo));
    await button.onclick();
    assert.deepEqual(calls.at(-1), ["set", "shareVideo", !shareVideo]);
  }
});

test("Privacy and data has the web search switch, only for Claude, and says what can leave", async () => {
  const { root, emit, calls, saved } = await load("privacy");
  const words = (node) =>
    typeof node === "string"
      ? node
      : [node?.textContent, ...(node?.children ?? []).map(words)].join("");
  const label = "Let Claude search the web";
  const find = (node) =>
    node?.role === "switch" && words(node).startsWith(label)
      ? node
      : (node?.children ?? []).map(find).find(Boolean);
  assert.ok(!words(root).includes(label), "another AI");
  for (const searchWeb of [true, false]) {
    emit("prefs", { ...saved, provider: "claude", searchWeb });
    assert.match(
      words(root),
      /What it searches for can include words from your screen or notes\. If it doesn’t search, start with “look up”\./,
    );
    const button = find(root);
    assert.equal(String(button["aria-checked"]), String(searchWeb));
    await button.onclick();
    assert.deepEqual(calls.at(-1), ["set", "searchWeb", !searchWeb]);
  }
});

test("AI has one Effort row, only for Claude", async () => {
  const { root, emit, calls, saved } = await load("ai");
  const words = (node) =>
    typeof node === "string"
      ? node
      : [node?.textContent, ...(node?.children ?? []).map(words)].join("");
  const all = (node) => [node, ...(node?.children ?? []).flatMap(all)];
  const group = () =>
    all(root).filter((node) => node?.["aria-label"] === "Effort");
  assert.equal(group().length, 0, "another AI");
  for (const brainTier of ["fast", "standard", "strongest"]) {
    emit("prefs", { ...saved, provider: "claude", claude: "ready", brainTier });
    assert.equal(group().length, 1);
    assert.match(words(root), /Smart uses more of your plan/);
    const buttons = group()[0].children;
    assert.deepEqual(buttons.map(words), ["Quick", "Normal", "Smart"]);
    assert.deepEqual(
      buttons.map((button) => button.ariaChecked),
      ["fast", "standard", "strongest"].map((tier) =>
        String(tier === brainTier),
      ),
    );
  }
  await group()[0].children[0].onclick();
  assert.deepEqual(calls.at(-1), ["set", "brainTier", "fast"]);
});

test("Settings saves through the same preferences call as the bar", async () => {
  const { run, root, calls } = await load("instructions");
  root.querySelector("textarea").value = "Use metric units.";
  await root.children
    .find((node) => node.className === "two")
    .children.at(-1)
    .onclick();
  assert.equal(run("page"), "ai");
  assert.deepEqual(calls, [["set", "preferences", "Use metric units."]]);
});

test("A second open leaves shortcut capture alone and closing releases it", async () => {
  const { run, emit, calls, events } = await load("shortcut");
  await run("recordShortcut()");
  emit("open", "main");
  assert.equal(run("page"), "shortcut");
  assert.ok(events.has("capture"));
  events.get("beforeunload")({});
  assert.equal(events.has("capture"), false);
  assert.deepEqual(calls, [
    ["shortcut", "record", "", undefined],
    ["shortcut", "cancel"],
  ]);
});

test("Leaving before shortcut capture starts cannot install a late key handler", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const { run, events, calls } = await load("shortcut", (act) =>
    act === "record" ? promise : undefined,
  );
  const pending = run("recordShortcut()");
  run("settingsBack()");
  resolve();
  await pending;
  assert.equal(events.has("capture"), false);
  assert.equal(run("page"), "keys");
  assert.deepEqual(calls, [
    ["shortcut", "record", "", undefined],
    ["shortcut", "cancel"],
  ]);
});

test("The title keeps keyboard focus when fresh preferences arrive", async () => {
  const { emit, saved, root, document } = await load("main");
  assert.equal(document.activeElement, root.children[0]);
  emit("prefs", saved);
  assert.equal(document.activeElement, root.children[0]);
});

test("The Settings voice test stops on navigation and when the window is hidden", async () => {
  const { run, events } = await load("voice");
  run(`
   let preview = null;
   globalThis.SpeechSynthesisUtterance = class {};
   globalThis.speechSynthesis = {
     getVoices:()=>[{lang:"en-US",name:"Sample",localService:true}],
     cancel:()=>{preview=null},
     speak:value=>{preview=value}
   };
   function testVoice(){speakingVoice().at(-2).children[0].onclick()}
   testVoice();
 `);
  assert.equal(run("preview.voice.name"), "Sample");
  run("settingsBack()");
  assert.equal(run("preview"), null);
  run("go('voice');testVoice()");
  assert.equal(run("preview.voice.name"), "Sample");
  events.get("pagehide")();
  assert.equal(run("preview"), null);
});

test("Push-to-talk uses its own recorder and Escape returns to its page", async () => {
  const { calls, events, run } = await load("talk");
  await run("recordShortcut('talk')");
  await events.get("capture")({
    code: "Escape",
    preventDefault() {},
    stopPropagation() {},
  });
  assert.equal(run("page"), "talk");
  assert.deepEqual(calls, [
    ["shortcut", "record", "", "talk"],
    ["shortcut", "cancel"],
  ]);
  assert.equal(events.has("capture"), false);
});

// P5-screen: the Stored data pages, with a fake store in main.
function text(node) {
  if (node == null || node === false) return "";
  if (typeof node !== "object") return String(node);
  return (node.children || []).map(text).join(" ");
}
function find(node, check) {
  if (!node || typeof node !== "object") return null;
  if (check(node)) return node;
  for (const child of node.children || []) {
    const found = find(child, check);
    if (found) return found;
  }
  return null;
}
const tick = () => new Promise(setImmediate);

test("Stored data shows counts, opens a list and deletes through main", async () => {
  const id = "11111111-2222-4333-8444-555555555555";
  let deleted = false;
  const store = (act, name) => {
    if (act === "summary")
      return {
        ok: true,
        total: deleted ? 0 : 1,
        collections: [
          {
            name: "procedures",
            label: "Saved procedures",
            records: deleted ? 0 : 1,
            dropped: 0,
          },
        ],
      };
    if (act === "list")
      return {
        ok: true,
        name,
        label: "Saved procedures",
        total: deleted ? 0 : 1,
        dropped: 0,
        oneByOne: true,
        rows: deleted
          ? []
          : [{ id, at: 0, title: "Tidy downloads", detail: "Saved" }],
      };
    if (act === "delete") {
      deleted = true;
      return { ok: true, text: "Deleted." };
    }
    return { ok: false, reason: "kept", text: "Nothing deleted." };
  };
  const { run, root, calls } = await load("privacy", undefined, store);
  // The row is there, in the Settings window only, with what is kept.
  assert.match(text(root), /Stored data/);
  await tick();
  assert.match(text(root), /1 entry\b/);
  calls.length = 0;
  run("go('data')");
  await tick();
  assert.match(text(root), /Saved procedures/);
  assert.match(text(root), /1 entry\b/);
  find(root, (n) => n["data-stored"] === "procedures").onclick();
  await tick();
  assert.equal(run("page"), "datalist");
  assert.match(text(root), /Tidy downloads/);
  find(root, (n) => n["aria-label"] === "Delete Tidy downloads").onclick();
  await tick();
  await tick();
  assert.match(text(root), /Deleted\./);
  assert.doesNotMatch(text(root), /Tidy downloads/);
  assert.deepEqual(
    calls.filter(([name]) => name === "store"),
    [
      ["store", "summary"],
      ["store", "list", "procedures"],
      ["store", "delete", "procedures", id],
      ["store", "summary"],
      ["store", "list", "procedures"],
    ],
  );
  // Nothing the page sends adds or changes a record.
  assert.ok(
    calls.every(([name, act]) => name !== "store" || !/add|update/.test(act)),
  );
});

test("Stored data says so when a delete was kept or failed", async () => {
  const store = (act, name) =>
    act === "summary"
      ? { ok: true, total: 1, collections: [] }
      : act === "list"
        ? {
            ok: true,
            name,
            label: "Task history",
            total: 1,
            dropped: 0,
            oneByOne: true,
            rows: [],
          }
        : {
            ok: false,
            reason: "failed",
            text: "Couldn’t delete. Nothing changed.",
          };
  const { run, root } = await load("data", undefined, store);
  await tick();
  run("storedAct('clear', 'all')");
  await tick();
  await tick();
  assert.match(text(root), /Couldn’t delete\. Nothing changed\./);
  assert.equal(run("storedView.warn"), true);
});

test("Without the store bridge, Settings has no Stored data row", async () => {
  const { root } = await load("privacy");
  assert.doesNotMatch(text(root), /Stored data/);
});

// Phase 6: the Skills pages, with a fake library in main.
test("Skills lists, opens what a skill can do, turns it off and removes it through main", async () => {
  const id = "11111111-2222-4333-8444-555555555555";
  let on = true;
  let removed = false;
  const skills = (act) => {
    if (act === "list")
      return {
        ok: true,
        rows: removed
          ? []
          : [
              {
                id,
                name: "Tidy notes",
                version: "1.0.0",
                state: on ? "on" : "off",
                tools: [{ name: "desktop.open", tier: "1", words: "Tier 1" }],
              },
            ],
      };
    if (act === "view")
      return {
        ok: true,
        id,
        name: "Tidy notes",
        version: "1.0.0",
        state: on ? "on" : "off",
        description: "Starts a note.",
        apps: ["notepad.exe"],
        mcp: [],
        tools: [
          {
            name: "desktop.open",
            tier: "1",
            words: "Tier 1, asks as Ask before says",
          },
        ],
        instructions: "Keep notes short.\nDate them.",
        procedure: ["open notepad"],
        parameters: [],
      };
    if (act === "disable") {
      on = false;
      return { ok: true, text: "“Tidy notes” is off." };
    }
    if (act === "remove") {
      removed = true;
      return { ok: true, text: "Removed “Tidy notes”." };
    }
    return { ok: false, reason: "cancelled", text: "Nothing changed." };
  };
  const { run, root, calls } = await load("keys", undefined, undefined, skills);
  assert.match(text(root), /Skills Saved ways of doing a job\s+1\b/);
  calls.length = 0;
  run("go('skills')");
  await tick();
  assert.match(text(root), /Tidy notes/);
  assert.match(text(root), /Version 1\.0\.0 · On · 1 tool/);
  find(root, (n) => n["data-skill"] === id).onclick();
  await tick();
  await tick();
  assert.equal(run("page"), "skill");
  for (const part of [
    "Starts a note.",
    "desktop.open",
    "Tier 1, asks as Ask before says",
    "notepad.exe",
    "Keep notes short.",
    "Date them.",
    "1. open notepad",
    "Sent to Claude only as a hint, never as rules.",
  ])
    assert.ok(text(root).includes(part), part);
  find(root, (n) => n.role === "switch").onclick();
  await tick();
  await tick();
  assert.match(text(root), /“Tidy notes” is off\./);
  find(root, (n) => n.tag === "button" && text(n) === "Remove").onclick();
  await tick();
  await tick();
  assert.equal(run("page"), "skills");
  assert.doesNotMatch(text(root), /Version 1\.0\.0/);
  // Add asks main, which opens the picker: the page sends no path.
  find(root, (n) => n.tag === "button" && text(n) === "Add a skill…").onclick();
  await tick();
  await tick();
  assert.match(text(root), /Nothing changed\./);
  const sent = calls.filter(([name]) => name === "skills");
  assert.deepEqual(
    sent.map(([, act]) => act),
    [
      "list",
      "list",
      "view",
      "disable",
      "list",
      "view",
      "remove",
      "list",
      "add",
      "list",
    ],
  );
  assert.ok(sent.every((call) => call.length <= 3));
  assert.deepEqual(
    sent.find(([, act]) => act === "add"),
    ["skills", "add", undefined],
  );
});

// My notes (M2): the page lists, adds, marks private and turns notes off on
// the notes channel; Remove, Delete all and Export use the store channel,
// which asks first in main.
test("My notes lists, adds, marks private, turns off and removes through main", async () => {
  const id = "11111111-2222-4333-8444-555555555555";
  const rows = [{ id, note: "I use metric units", private: false, at: 1 }];
  let on = true;
  const notes = (act, _id, value) => {
    if (act === "list") return { ok: true, on, rows: rows.slice() };
    if (act === "add") {
      rows.push({ id: "x", note: value, private: false, at: 2 });
      return { ok: true, text: `Saved to your notes: “${value}”` };
    }
    if (act === "private") {
      rows[0].private = value;
      return { ok: true, text: "Private: Claude never sees this note." };
    }
    if (act === "off") {
      on = false;
      return { ok: true, text: "Notes are off." };
    }
    return { ok: false, reason: "act" };
  };
  const store = (act, name, storeId) => {
    assert.equal(name, "notes");
    if (act === "delete" && storeId === id) {
      rows.shift();
      return { ok: true, text: "Deleted." };
    }
    return { ok: false, reason: "kept", text: "Nothing deleted." };
  };
  const { run, root, calls } = await load(
    "privacy",
    undefined,
    store,
    undefined,
    notes,
  );
  await tick();
  assert.match(text(root), /My notes/);
  assert.match(text(root), /1 note\b/);
  assert.match(text(root), /Claude gets About me and up to 5 notes that fit/);
  calls.length = 0;
  run("go('notes')");
  await tick();
  assert.match(text(root), /I use metric units/);
  assert.match(text(root), /You wrote this/);
  const field = find(root, (n) => n.tag === "input");
  field.value = "Keep emails short";
  find(root, (n) => n.tag === "button" && text(n) === "Add").onclick();
  await tick();
  await tick();
  assert.match(text(root), /Saved to your notes: “Keep emails short”/);
  find(root, (n) => n["data-note"] === id).onclick();
  await tick();
  await tick();
  assert.equal(run("page"), "note");
  find(root, (n) => n.role === "switch").onclick();
  await tick();
  await tick();
  assert.match(text(root), /Private: Claude never sees this note\./);
  find(root, (n) => n.tag === "button" && text(n) === "Remove").onclick();
  await tick();
  await tick();
  assert.equal(run("page"), "notes");
  assert.doesNotMatch(text(root), /I use metric units/);
  find(root, (n) => n.role === "switch").onclick();
  await tick();
  await tick();
  assert.match(text(root), /Off\. Claude gets no notes and no About me\./);
  assert.deepEqual(
    calls
      .filter(([name]) => name === "notes" || name === "store")
      .map((call) => call.slice(0, 3)),
    [
      ["notes", "list"],
      ["notes", "add", undefined],
      ["notes", "list"],
      ["notes", "private", id],
      ["notes", "list"],
      ["store", "delete", "notes"],
      ["notes", "list"],
      ["notes", "off", undefined],
      ["notes", "list"],
    ],
  );
});

// D31: six groups, each with its state in one line, and one search field.
const claudePrefs = {
  provider: "claude",
  configured: true,
  claude: "ready",
  packaged: true,
  voice: true,
  hears: "here",
  reviewMode: "matters",
  shortcutKeys: ["Ctrl", "Space"],
  stopShortcutKeys: ["Ctrl", "Alt", "Shift", "S"],
  startAtLoginAvailable: true,
  startAtLogin: true,
  updatesOn: true,
  updatesNewest: true,
  automaticUpdates: true,
  updateProgress: "",
  gets: ["pictures", "notes", "search"],
  searchWeb: true,
  controlNames: true,
  speechWords: [],
  speechModel: "base",
  speechPause: 900,
  speechModels: [{ name: "base", available: true }],
  credentials: {},
  version: "0.9.2",
  slow: false,
};
const withClaude = (page, more) =>
  load(
    page,
    undefined,
    async () => ({ ok: true, total: 174, collections: [] }),
    async () => ({ ok: true, rows: [] }),
    async () => ({ ok: true, on: true, rows: [] }),
    async () => [],
    { ...claudePrefs, ...more },
  );
const lines = (root) =>
  root.children
    .find((node) => node?.className === "homes")
    .children.filter((node) => node["data-page"])
    .map((node) => {
      const detail = find(node, (n) => n.tag === "small");
      return [
        node["data-page"],
        text(detail),
        ...(detail.className === "warn" ? ["warn"] : []),
      ];
    });

test("the first page is six groups, each with its state", async () => {
  const { root } = await withClaude("main");
  assert.deepEqual(lines(root), [
    ["ai", "Claude, connected"],
    ["voice", "On. Speech becomes text on this PC"],
    ["permissions", "Asks before moving, sending, buying, deleting"],
    ["start", "Opens at login. Up to date"],
    ["keys", "Ctrl + Space opens Aether"],
    ["privacy", "Claude can get: screen pictures, notes, web search"],
  ]);
  assert.match(text(root), /Aether 0\.9\.2/);
});

test("each group says what is true, and something off is in amber", async () => {
  const { root, emit, saved } = await withClaude("main");
  const says = (page, more) => {
    emit("prefs", { ...saved, ...more });
    return lines(root)
      .find(([name]) => name === page)
      .slice(1);
  };
  const never = "Nothing goes to Claude until it’s connected";
  for (const [page, more, ...line] of [
    ["ai", { claude: "notSignedIn" }, "Claude, not signed in", "warn"],
    ["ai", { claude: "" }, "Claude, checking…"],
    ["ai", { configured: false }, "Not set up yet", "warn"],
    [
      "ai",
      { provider: "here", model: "qwen3-vl-4b" },
      "On-device AI, Qwen3-VL 4B",
    ],
    ["voice", { voice: false }, "Off. You can still type", "warn"],
    ["voice", { provider: "chatgpt", hears: "ai" }, "On. ChatGPT hears you"],
    [
      "voice",
      { permissions: { mic: "settings" } },
      "On, but the microphone is off",
      "warn",
    ],
    [
      "permissions",
      { reviewMode: "never" },
      "Rarely asks before acting",
      "warn",
    ],
    // Both facts: one must not hide the other.
    [
      "permissions",
      { reviewMode: "never", permissions: { mic: "settings" } },
      "Rarely asks before acting. Microphone is off",
      "warn",
    ],
    [
      "permissions",
      { reviewMode: "all" },
      "Asks before every click and keystroke",
    ],
    [
      "permissions",
      { permissions: { mic: "allow" } },
      "Microphone is off",
      "warn",
    ],
    [
      "start",
      { updatesNewest: false },
      "Opens at login. Checks for updates every day",
    ],
    [
      "start",
      { updatesNewest: false, updatesOn: false, startAtLogin: false },
      "Doesn’t open at login. Doesn’t check for updates yet",
    ],
    [
      "start",
      {
        updatesNewest: false,
        startAtLoginAvailable: false,
        automaticUpdates: false,
      },
      "Updates are off",
      "warn",
    ],
    [
      "start",
      { automaticUpdates: false },
      "Opens at login. Up to date. Automatic updates are off",
      "warn",
    ],
    [
      "start",
      { updatesNewest: false, updateWaiting: "1.0.0" },
      "Opens at login. Aether 1.0.0 is available",
    ],
    ["keys", { shortcutKeys: [] }, "No keys open Aether", "warn"],
    [
      "keys",
      { talkKeysState: "taken" },
      "Another app uses the push-to-talk keys",
      "warn",
    ],
    ["keys", { stopShortcutKeys: [] }, "No keys stop everything", "warn"],
    ["privacy", { gets: [] }, "Nothing extra goes to Claude"],
    ["privacy", { gets: null }, "Checking what Claude can get…"],
    ["privacy", { gets: ["notes"], claude: "disconnected" }, never],
    [
      "privacy",
      { gets: ["pictures", "notes", "search", "names", "video"] },
      "Claude can get: screen pictures, notes, web search, button names, video",
    ],
    [
      "privacy",
      { gets: ["instructions", "skills", "voice"], provider: "chatgpt" },
      "ChatGPT can get: instructions, skills, your voice",
    ],
    [
      "privacy",
      { configured: false },
      "Nothing goes out until you choose an AI",
    ],
  ])
    assert.deepEqual(says(page, more), line, JSON.stringify(more));
});

test("every page name main may ask for opens a page, and the old ones where their rows went", async () => {
  for (const name of hostPages) {
    const { run, emit, document } = await withClaude("main");
    emit("open", name);
    assert.equal(run("page"), name === "more" ? "privacy" : name);
    if (name === "more")
      assert.match(text(document.activeElement), /^\s*Let Claude watch video/);
  }
  // Without that row, the page opens all the same.
  const { run } = await load("more");
  assert.equal(run("page"), "privacy");
  // Asked for again while the page is open, the row gets the keyboard.
  const again = await withClaude("privacy");
  again.emit("open", "more");
  assert.match(text(again.document.activeElement), /Let Claude watch video/);
});

test("a setting has one home, and none got lost", async () => {
  const { run } = await withClaude("main");
  const homes = run(
    'Object.fromEntries(Object.entries(pages).map(([name, page]) => [name, [...String(page).matchAll(/\\bset\\(\\s*"(\\w+)"/g)].map(([, option]) => option)]))',
  );
  const all = Object.values(homes).flat();
  assert.equal(new Set(all).size, all.length, String(all));
  assert.deepEqual(
    JSON.parse(JSON.stringify({ ...homes, voice: undefined })),
    JSON.parse(
      JSON.stringify({
        ...Object.fromEntries(Object.keys(homes).map((name) => [name, []])),
        voice: undefined,
        ai: ["brainTier", "speed"],
        speechwords: ["speechWords"],
        speechmodel: ["speechModel"],
        speechpause: ["speechPause"],
        ask: ["reviewMode"],
        permissions: ["offers", "slow", "pointerMode"],
        quiet: ["quietFrom", "quietTo"],
        start: ["show"],
        privacy: ["shareVideo", "searchWeb", "shareControls"],
        instructions: ["preferences"],
        updates: ["automaticUpdates"],
      }),
    ),
  );
  assert.deepEqual([...homes.voice], ["voice", "autoListen", "speak"]);
});

const results = (root) =>
  root.children.find((node) => node?.className === "homes").children;
async function searching(page, more) {
  const loaded = await withClaude(page, more);
  const look = async (words) => {
    const field = find(loaded.root, (n) => n.className === "find");
    field.value = words;
    field.oninput();
    await tick();
    return results(loaded.root);
  };
  return { ...loaded, look };
}

test("search finds every row on every page, by title and by description", async () => {
  const { run, look } = await searching("main");
  await look("x");
  const shown = JSON.parse(
    run(
      'JSON.stringify(searched.flatMap(([, ...names]) => names).flatMap((name) => rowsOf(pages[name]()).map(({ about }) => [about.title, about.detail || ""])))',
    ),
  );
  assert.ok(shown.length > 45, String(shown.length));
  for (const [title, detail] of shown)
    for (const words of [title, detail].filter(Boolean)) {
      const found = (await look(words)).map((node) => node.about?.title);
      assert.ok(found.includes(title), title + " by “" + words + "”");
    }
  // Each page that has rows of its own is searched.
  const skipped = run(
    "Object.keys(pages).filter((name) => !searched.flat().includes(name)).join()",
  );
  assert.equal(
    skipped,
    "main,quiet,servers,skills,notes,note,skill,models,claude,speechwords,shortcut,talk,instructions,data,datalist",
  );
});

test("search draws the pages once, and again only when something changed", async () => {
  const { run, look, emit, saved } = await searching("main");
  run(
    "var drawn_ = []; for (const name of Object.keys(pages)) { const page = pages[name]; pages[name] = () => (drawn_.push(name), page()); }",
  );
  const drew = () => JSON.parse(run("JSON.stringify(drawn_.splice(0))"));
  const video = async (words) => text((await look(words))[0]);
  // The lists it reads for a new search come in one by one.
  await look("v");
  await tick();
  drew();
  assert.match(await video("video"), /Off/);
  assert.deepEqual(drew(), []);
  emit("prefs", { ...saved, shareVideo: true });
  await tick();
  const again = drew();
  assert.ok(again.length > 6);
  assert.deepEqual(again, [...new Set(again)]);
  assert.match(await video("watch video"), /On/);
  assert.deepEqual(drew(), []);
  // A search that begins anew looks anew.
  await look("");
  await look("v");
  assert.ok(drew().length >= again.length);
});

test("a result shows its value and place, opens its page on that row, and changes nothing", async () => {
  const { run, look, calls, document, root } = await searching("main");
  const [video, say] = await look("VIDEO");
  assert.equal(
    text(video).replace(/\s+/g, " ").trim(),
    "Let Claude watch video Privacy and data Off",
  );
  assert.equal(
    text(say).replace(/\s+/g, " ").trim(),
    "What you can say Shortcuts and skills. “Record 10”: Seconds of video",
  );
  video.onclick();
  assert.equal(run("page"), "privacy");
  assert.match(text(document.activeElement), /Let Claude watch video/);
  // Back to what was found, then Enter opens the first one.
  run("settingsBack()");
  assert.equal(results(root).length, 2);
  // A straight apostrophe finds a curved one, and all words must match.
  assert.equal((await look("claude's characters"))[0].about, undefined);
  assert.ok((await look("game's characters"))[0].about);
  await look("slower mouse");
  find(root, (n) => n.className === "find").onkeydown({
    key: "Enter",
    preventDefault() {},
  });
  assert.equal(run("page"), "permissions");
  assert.match(text(document.activeElement), /Slower mouse/);
  assert.ok(!calls.some(([name]) => name === "set"));
});

test("nothing found says so, and Escape clears the search before it closes", async () => {
  const { look, run, root, calls, events } = await searching("main");
  const [none] = await look("wallpaper");
  assert.equal(
    none.children[0],
    "No setting called “wallpaper”. Clear the search to see all six groups.",
  );
  calls.length = 0;
  const escape = () =>
    events.get("keydown")({ key: "Escape", preventDefault() {} });
  escape();
  assert.equal(lines(root).length, 6);
  assert.deepEqual(calls, []);
  assert.equal(run("page"), "main");
  escape();
  assert.deepEqual(calls, [["close"]]);
});

test("the keys page names the keys that stop everything, as they are now", async () => {
  const { root, emit, saved } = await withClaude("keys");
  await tick();
  const all = () => text(root).replace(/\s+/g, " ");
  assert.match(
    all(),
    /Stop everything From any app\. Esc stops a task Ctrl \+ Alt \+ Shift \+ S/,
  );
  assert.match(all(), /Tool servers Programs that give Aether more tools None/);
  emit("prefs", { ...saved, stopShortcutKeys: [] });
  assert.match(all(), /Stop everything .* Not set/);
});

test("Privacy and data tells what can leave from what stays", async () => {
  const { root, emit, saved } = await withClaude("privacy");
  await tick();
  const all = () => text(root).replace(/\s+/g, " ");
  assert.match(
    all(),
    /Can go to Claude Your request, and screen pictures when it needs to look\..*My notes.*Stays on this PC.*Stored data.*174 entries/,
  );
  emit("prefs", { ...saved, gets: ["notes", "instructions"] });
  assert.match(
    all(),
    /Your request, in words\. Claude can’t see your screen yet\. Also: instructions\./,
  );
  // Notes go only to Claude, so with another AI they stay.
  emit("prefs", { ...saved, provider: "chatgpt" });
  assert.match(all(), /Can go to ChatGPT.*Stays on this PC.*My notes/);
});

test("search finds only what its page offers now, and the notes switch by its name", async () => {
  const titles = async (words, more) => {
    const { look } = await searching("main", more);
    return (await look(words)).map((node) => node.about?.title);
  };
  assert.ok((await titles("speech model")).includes("Speech model"));
  assert.ok((await titles("longer")).length);
  // Voice off, or an AI that hears you itself: those pages don't apply.
  for (const more of [{ voice: false }, { provider: "chatgpt", hears: "ai" }]) {
    assert.deepEqual(await titles("longer", more), [undefined]);
    assert.ok(!(await titles("speech model", more)).includes("Speech model"));
    assert.deepEqual(await titles("wait after", more), [undefined]);
  }
  assert.deepEqual(await titles("use my notes"), ["My notes"]);
});

test("Privacy and data asks Claude Code when nobody has yet", async () => {
  for (const name of ["more", "privacy"]) {
    const { calls } = await withClaude(name, { claude: "", gets: null });
    assert.equal(
      calls.filter(([call]) => call === "intelligence").length,
      1,
      name,
    );
  }
  const { calls } = await withClaude("privacy");
  assert.ok(!calls.some(([call]) => call === "intelligence"));
});

test("Ask before says when Aether asks, whatever access is off", async () => {
  const { root, emit, saved } = await withClaude("permissions");
  const ask = (more) => {
    emit("prefs", { ...saved, permissions: { mic: "settings" }, ...more });
    const row = root.children.find((node) => node["data-page"] === "ask");
    const detail = find(row, (node) => node.tag === "small");
    return [text(detail), detail.className === "warn"];
  };
  assert.deepEqual(ask({ reviewMode: "never" }), [
    "Rarely asks before acting",
    true,
  ]);
  assert.deepEqual(ask({ reviewMode: "matters" }), [
    "Asks before moving, sending, buying, deleting",
    false,
  ]);
});

test("Privacy and data says when nothing goes out, and names no AI before one is chosen", async () => {
  const { root, emit, saved } = await withClaude("privacy");
  const all = () => text(root).replace(/\s+/g, " ");
  emit("prefs", { ...saved, configured: false, provider: "chatgpt" });
  assert.match(
    all(),
    /Can go to your AI Nothing goes out until you choose an AI/,
  );
  assert.doesNotMatch(all(), /ChatGPT|Your request/);
  emit("prefs", { ...saved, claude: "notSignedIn" });
  assert.match(
    all(),
    /Can go to Claude Nothing goes to Claude until it’s connected/,
  );
  assert.doesNotMatch(all(), /Your request/);
});

test("the Shortcut row is amber when no keys open Aether", async () => {
  const { root, emit, saved } = await withClaude("keys");
  const detail = (more) => {
    emit("prefs", { ...saved, ...more });
    const row = root.children.find((node) => node["data-page"] === "shortcut");
    return find(row, (node) => node.tag === "small");
  };
  assert.equal(detail({}).className, undefined);
  const none = detail({ shortcutKeys: [] });
  assert.deepEqual(
    [text(none), none.className],
    ["No keys open Aether", "warn"],
  );
  assert.equal(
    detail({ shortcutKeys: [], shortcutFixed: true }).className,
    undefined,
  );
});

test("the examples name keys this computer has, and really are quick commands", async () => {
  const { LocalCommands } = require("../app/commands");
  const { root, emit, saved } = await withClaude("commands");
  for (const [platform, example, keys] of [
    ["win32", "Press Ctrl + A", "ctrl+a"],
    ["darwin", "Press Command + A", "primary+a"],
  ]) {
    emit("prefs", { ...saved, platform });
    assert.ok(text(root).includes("“" + example + "”"), platform);
    assert.equal(new LocalCommands().match(example).text, keys);
  }
});
