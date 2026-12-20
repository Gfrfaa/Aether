const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const test = require("node:test");

// Load the Settings document with a narrow synthetic bridge. There is no bar,
// microphone, command, approval, warm-up, or desktop in this context.
async function load(initial, shortcut) {
  const calls = [],
    events = new Map();
  const saved = {
    platform: "win32",
    locale: "en",
    language: "en",
    languages: [{ id: "en", label: "English" }],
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
