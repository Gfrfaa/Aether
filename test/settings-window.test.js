const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const test = require("node:test");

// Load the Settings document with a narrow synthetic bridge. There is no bar,
// microphone, command, approval, warm-up, or desktop in this context.
async function load(initial, shortcut, store, skills, notes) {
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
  assert.equal(run("page"), "more");
  events.get("beforeunload")({
    preventDefault() {
      assert.fail("Already discarded");
    },
  });
  assert.deepEqual(calls, []);
});

test("More lets the person turn Claude's watching on and off, only with Claude on Windows", async () => {
  const { root, emit, calls, saved } = await load("more");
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

test("More has the web search switch, only for Claude, and says what can leave", async () => {
  const { root, emit, calls, saved } = await load("more");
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

test("Your AI has one Effort row, only for Claude", async () => {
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
  assert.equal(run("page"), "more");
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
  assert.equal(run("page"), "main");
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
  const { run, root, calls } = await load("main", undefined, store);
  // The main page has the row, in the Settings window only.
  assert.match(text(root), /Stored data/);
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
  const { root } = await load("main");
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
  const { run, root, calls } = await load("main", undefined, undefined, skills);
  assert.match(text(root), /Skills/);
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
    "main",
    undefined,
    store,
    undefined,
    notes,
  );
  assert.match(text(root), /My notes/);
  assert.match(
    text(root),
    /Claude sees up to 5 of your notes with each request/,
  );
  run("go('notes')");
  await tick();
  assert.match(text(root), /I use metric units/);
  assert.match(text(root), /Claude can see it/);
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
  assert.match(text(root), /Notes are off\. Claude sees none of them/);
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
