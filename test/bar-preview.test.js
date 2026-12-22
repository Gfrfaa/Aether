const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const test = require("node:test");
const assert = require("node:assert/strict");
const { tr } = require("../app/i18n");
const speak = require("../app/speak");

// The real bar script with just enough of a page around it.
function loadBar(options = {}) {
  const elements = new Map();
  const sent = [];
  // What the page said keeps the bar open (ORB-3), and the sizes it asked for.
  const held = [];
  const editing = [];
  const sizes = [];
  const processors = [];
  let emit, present, say;
  function element(id, children = []) {
    const classes = new Set();
    const attributes = {};
    return {
      id,
      value: "",
      placeholder: "",
      textContent: "",
      children,
      dataset: {},
      style: {},
      offsetHeight: 42,
      offsetWidth: 80,
      scrollTop: 0,
      hidden: ["sheet", "settings"].includes(id),
      classList: {
        toggle: (name, on) => classes[on ? "add" : "delete"](name),
        contains: (name) => classes.has(name),
      },
      get firstChild() {
        return this.children[0];
      },
      append(...nodes) {
        this.children.push(...nodes);
      },
      replaceChildren(...nodes) {
        this.children = nodes;
      },
      setAttribute: (name, value) => (attributes[name] = value),
      matches: () => false,
      querySelector() {
        return this.children.find((c) => c?.id?.startsWith?.(".prog"))
          ?.children[0];
      },
      getContext: () => ({ measureText: (t) => ({ width: t.length * 7 }) }),
      contains(node) {
        return (
          this === node ||
          this.children.some((child) => child?.contains?.(node))
        );
      },
      focus() {
        sandbox.document.activeElement = this;
      },
    };
  }
  const get = (id) => {
    if (!elements.has(id)) elements.set(id, element(id));
    return elements.get(id);
  };
  const h = (tag, all, ...children) => {
    const { style: _, ...props } = all || {};
    const localName = tag.split(/[.#]/)[0];
    const node = element(tag, children.flat().filter(Boolean));
    return Object.assign(node, { localName }, props);
  };
  const stream = {
    getAudioTracks: () => [{ onended: null }],
    getTracks: () => [],
  };
  const sandbox = {
    document: {
      documentElement: { lang: "en" },
      body: null,
      activeElement: null,
      addEventListener(name, fn) {
        this["on" + name] = fn;
      },
      hasFocus: () => options.focused === true,
      getElementById: get,
      querySelector: () => null,
      createElement: (tag) => options.createElement?.(tag) ?? element(tag),
    },
    screen: { availHeight: 900 },
    getComputedStyle: () => ({ font: "14px sans-serif" }),
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    performance: { now: options.now || (() => Date.now()) },
    ResizeObserver: class {
      observe() {}
    },
    navigator: {
      mediaDevices: {
        getUserMedia: options.getUserMedia || (async () => stream),
        getDisplayMedia: options.getDisplayMedia || (async () => stream),
      },
    },
    AudioContext: class {
      audioWorklet = { addModule: async () => {} };
      destination = {};
      createMediaStreamSource() {
        return { connect: () => ({ connect: () => ({}) }) };
      }
      async resume() {}
      async close() {}
    },
    AudioWorkletNode: class {
      port = {};
      constructor() {
        processors.push(this);
      }
    },
    Wave: class {
      start() {}
      stop() {}
      set() {}
    },
    loudness: () => 0,
    speak,
    ...(options.synth && {
      speechSynthesis: options.synth,
      SpeechSynthesisUtterance: class {
        constructor(text) {
          this.text = text;
        }
      },
    }),
    draw: (name) => element(name),
    ring: (step, of) => element("ring " + step + "/" + of),
    h,
    row: (title, detail, controls) => h(".ln", null, title, detail, controls),
    btn: (kind, label, onclick) => h("button." + kind, { onclick }, label),
    two: (...buttons) => h(".two", null, ...buttons),
    reason: (error) => error.message,
    sky: {
      send: (name, ...args) => {
        if (name === "resize") sizes.push(args);
        else if (name === "held") held.push(args);
        else if (name === "editing") editing.push(args);
        else sent.push([name, ...args]);
      },
      invoke:
        options.invoke ||
        (async (name) =>
          name === "voice" ? { rate: 24000, capture: false } : {}),
      on: (name, fn) => {
        if (name === "ui") emit = fn;
        if (name === "state") present = fn;
        if (name === "say") say = fn;
      },
    },
    tr,
    closeSettings() {},
    openSettings: options.openSettings || (() => {}),
  };
  const source = fs.readFileSync(path.join(__dirname, "../app/bar.js"), "utf8");
  vm.runInNewContext(source, sandbox, { filename: "bar.js" });
  if (options.windows)
    vm.runInNewContext('prefs = { platform:"win32" }; refresh()', sandbox);
  if (options.autoListen)
    vm.runInNewContext(
      'settled = true; prefs = { onboarded:true, configured:true, autoListen:true, permissions:{mic:"ready"} }',
      sandbox,
    );
  const text = (node) =>
    typeof node === "string"
      ? node
      : node.textContent + node.children.map(text).join("");
  return {
    get,
    sent,
    held,
    editing,
    sizes,
    processors,
    focused: () => sandbox.document.activeElement,
    text: (id) => text(get(id)),
    // The two buttons under a message.
    buttons: () => get("sheet").children.at(-1).children,
    ui: (name, data) => emit(name, data),
    state: (value) => present(value),
    say: (value) => say(value),
    setPrefs: (value) =>
      vm.runInNewContext("prefs = " + JSON.stringify(value), sandbox),
    screen: sandbox.screen,
    document: sandbox.document,
    key: (event) => sandbox.document.onkeydown(event),
    keyUp: (event) => sandbox.document.onkeyup?.(event),
    submit: () => get("command").onsubmit({ preventDefault() {} }),
  };
}

test("spoken words show in the bar and never land in the typed draft", async () => {
  const { get, sent, ui, submit } = loadBar();
  await submit();
  assert.equal(get("wave").hidden, false);
  assert.equal(get("stop").hidden, false);
  await ui("partial", "open calculator");
  assert.equal(get("words").textContent, "open calculator");
  assert.equal(get("prompt").value, "");
  await submit();
  assert.deepEqual(sent, [["stop"]]);
  await ui("reset");
  assert.equal(get("words").hidden, true);
  assert.equal(get("prompt").hidden, false);
});

test("a typed draft survives a voice session and submits as typed", async () => {
  const { get, sent, ui, submit } = loadBar();
  await submit();
  get("prompt").value = "my draft";
  await ui("partial", "click save");
  assert.equal(get("words").textContent, "click save");
  // A preview can turn out to be nothing.
  await ui("partial", "");
  assert.equal(get("words").hidden, true);
  await ui("reset");
  assert.equal(get("prompt").value, "my draft");
  await submit();
  assert.deepEqual(sent, [["command", "my draft"]]);
  assert.equal(get("prompt").value, "");
});

test("the bar waits while a question is open, whatever else arrives", async () => {
  const { get, ui, sent } = loadBar();
  await ui("busy", true);
  await ui("status", "Clicking");
  await ui("review", true);
  await ui("status", "Typing");
  assert.equal(get("words").textContent, "Waiting for you");
  assert.equal(get("stop").hidden, false);
  await ui("review", false);
  await ui("status", "Typing");
  assert.equal(get("words").textContent, "Typing");
  await ui("busy", false);
  assert.equal(get("prompt").hidden, false);
  // Nothing the bar can send answers the question.
  assert.deepEqual(sent, []);
});

test("a message names its way out and the bar only reports which button it was", async () => {
  const { get, ui, sent, buttons, text } = loadBar();
  await ui("end", {
    kind: "notice",
    notice: {
      title: "Not sent",
      text: "Everything is still as it was.",
      left: { label: "Discard", act: "dismiss" },
      right: { label: "Try again", act: "carry" },
    },
  });
  assert.equal(get("sheet").hidden, false);
  assert.match(text("sheet"), /Not sent.*DiscardTry again/);
  buttons()[1].onclick();
  assert.equal(get("sheet").hidden, true);
  assert.deepEqual(sent, [["next", "carry"]]);
});

test("a reply is shown as text, with only bold, lists and web addresses formatted", async () => {
  const { get, ui } = loadBar();
  await ui("end", {
    kind: "reply",
    text: "**Over** by 142\n- <img src=x onerror=alert(1)>\n- https://example.com/a.\nhttp://example.com",
  });
  const [reply] = get("sheet").children;
  const [first, list, last] = reply.children;
  assert.equal(first.children[0].localName, "b");
  assert.equal(list.localName, "ul");
  assert.deepEqual(
    [...list.children[0].children],
    ["<img src=x onerror=alert(1)>"],
  );
  assert.equal(list.children[1].children[0].localName, "a");
  assert.equal(list.children[1].children[1], ".");
  assert.deepEqual([...last.children], ["http://example.com"]);
});

test("a watch that is off says how to turn it on, and Open Settings opens More", async () => {
  const pages = [];
  const { get, ui, sent, buttons, text } = loadBar({
    windows: true,
    openSettings: (page) => pages.push(page),
  });
  await ui("end", {
    kind: "notice",
    notice: {
      title: "Watching is off",
      text: "To use this, turn on Let Claude watch video in Settings, Privacy and data.",
      strong: "Let Claude watch video",
      note: "Nothing was sent. Your request is still in the field.",
      left: { label: "Not now", act: "dismiss" },
      right: { label: "Open Settings", act: "settings", page: "more" },
    },
  });
  await ui("draft", "watch 5s what changed?");
  assert.equal(
    text("sheet"),
    "Watching is offTo use this, turn on Let Claude watch video in Settings, Privacy and data." +
      "Nothing was sent. Your request is still in the field.Not nowOpen Settings",
  );
  const [, words, note] = get("sheet").children;
  assert.equal(words.children[1].localName, "b");
  assert.equal(words.children[1].children[0], "Let Claude watch video");
  assert.equal(note.id, "p.tip");
  assert.equal(get("prompt").value, "watch 5s what changed?");
  buttons()[1].onclick();
  assert.deepEqual(pages, ["more"]);
  assert.deepEqual(sent, []);
});

test("an answer from a watch says what it is based on, under the answer", async () => {
  const { get, ui } = loadBar({ windows: true });
  await ui("end", { kind: "reply", text: "It moved.", note: "A few moments." });
  const [, reply] = get("sheet").children;
  assert.deepEqual(
    reply.children.map((node) => node.id),
    ["p", "p.tip"],
  );
  assert.equal(get("live").textContent, "It moved. A few moments.");
  assert.equal(reply.children[1].dir, "auto");
  await ui("end", { kind: "reply", text: "Plain." });
  assert.equal(get("sheet").children[1].children.length, 1);
});

test("the seconds of a watch count up on the pill, but are read out only once", async () => {
  const { get, ui, state } = loadBar({ windows: true });
  const read = [];
  let now = "";
  Object.defineProperty(get("live"), "textContent", {
    get: () => now,
    set: (text) => read.push((now = text)),
  });
  for (const second of [0, 1, 2]) {
    const text = `Watching, ${second} of 5 s. Goes to Claude`;
    await ui("status", text);
    state({
      state: "executing",
      text,
      progress: null,
      canStop: true,
      recovery: [],
      heard: false,
    });
    assert.equal(get("words").textContent, text);
    assert.equal(get("stop").hidden, false);
    assert.equal(get("rec").hidden, true);
  }
  assert.deepEqual(read.filter(Boolean), [
    "Watching, 0 of 5 s. Goes to Claude",
  ]);
});

test("any other status that counts is read out each time", async () => {
  const { get, ui } = loadBar({ windows: true });
  const read = [];
  let now = "";
  Object.defineProperty(get("live"), "textContent", {
    get: () => now,
    set: (text) => read.push((now = text)),
  });
  const said = ["Thinking · 1 queued", "Thinking · 2 queued"];
  for (const text of said) await ui("status", text);
  assert.deepEqual(read, said);
});

test("the words about what goes to Claude get the room of the autonomous button", async (t) => {
  const { get, ui, sizes, state: say } = loadBar({ windows: true });
  // Its minute counter would keep the test alive.
  t.after(() => ui("auto", null));
  await ui("auto", { endsAt: Date.now() + 45 * 60000 });
  assert.equal(get("auto").hidden, false);
  await ui("status", "Watching, 2 of 15 s. Goes to Claude");
  assert.equal(get("auto").hidden, true);
  assert.equal(get("stop").hidden, false, "Stop ends both");
  await ui("status", "Thinking");
  assert.equal(get("auto").hidden, false);
  // The app it waits for, beside Carry on and a Stop that ends both (LEASE-9).
  const waits = "Waiting until you’re in Notepad…";
  await ui("status", waits);
  await ui("goOn", waits);
  assert.equal(get("auto").hidden, true);
  assert.deepEqual([get("carry").hidden, get("stop").hidden], [false, false]);
  await ui("goOn", false);
  // And whatever else it waits for, which has no Carry on (LEASE-3).
  for (const why of ["you stop typing", "the full-screen app is closed"]) {
    await ui("status", `Waiting until ${why}… · 1 queued`);
    assert.equal(get("auto").hidden, true, why);
    assert.equal(get("stop").hidden, false);
  }
  await ui("status", "Thinking");
  assert.equal(get("auto").hidden, false);
  // And typed words get the room of Settings and the chat.
  await ui("reset");
  const buttons = () => [get("gear").hidden, get("chat").hidden];
  assert.deepEqual(buttons(), [false, false]);
  assert.equal(get("prompt").placeholder, "Ask…");
  await ui("draft", "why won’t my door open");
  assert.deepEqual(buttons(), [true, true]);
  assert.equal(get("auto").hidden, false);
  await ui("draft", "");
  // While it listens, the heard words share the bar with it at its widest.
  const now = (state) =>
    say({
      state,
      text: "",
      progress: null,
      canStop: state === "listening",
      recovery: [],
      heard: false,
    });
  now("listening");
  await new Promise((resolve) => setTimeout(resolve, 240));
  assert.equal(sizes.at(-1).at(-1), 400);
  now("idle");
  // A card makes the bar narrower: the field would have no room at all.
  await ui("end", { kind: "reply", text: "It is open now." });
  assert.deepEqual(buttons(), [true, true]);
  assert.equal(get("prompt").placeholder, "Ask…");
  await ui("auto", null);
  assert.equal(get("prompt").placeholder, "Ask a follow-up…");
  assert.equal(get("auto").hidden, true);
  assert.deepEqual(buttons(), [false, false]);
});

test("how a request ended is shown whole, in any script", async () => {
  // Widths as the real page measured them, in pixels.
  for (const [text, width, pill] of [
    ["Done", 34, 260],
    ["You stopped it. Nothing was sent.", 205, 320],
    ["중지했습니다. 아무것도 보내지 않았습니다.", 266, 352],
    ["A".repeat(90), 700, 400],
  ]) {
    const { get, ui } = loadBar({
      windows: true,
      createElement: () => ({
        getContext: () => ({ measureText: () => ({ width }) }),
      }),
    });
    await ui("end", { kind: "done", text });
    assert.equal(get("bar").style.width, pill + "px", text);
  }
});

test("download progress doesn't cover a reply or come back after it is closed", async () => {
  const { get, ui, text } = loadBar();
  const update = (percent) =>
    ui("update", { title: "Getting Aether 0.10", text: "", percent });
  await update(0);
  await update(40);
  assert.equal(get("sheet").querySelector(".prog i").style.width, "40%");
  await ui("end", { kind: "reply", text: "Here it is" });
  await update(80);
  assert.equal(text("sheet"), "Here it is");
});

test("voice stops if a microphone opens but never delivers audio", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const permission = Promise.withResolvers();
  const requested = Promise.withResolvers();
  let stopped = 0;
  const track = { stop: () => stopped++ };
  const { submit, sent, ui, get } = loadBar({
    getUserMedia: () => {
      requested.resolve();
      return permission.promise;
    },
  });
  const opening = submit();
  await requested.promise;
  t.mock.timers.tick(10000);
  assert.equal(get("stop").hidden, false);
  assert.deepEqual(sent, []);
  permission.resolve({
    getTracks: () => [track],
    getAudioTracks: () => [track],
  });
  await opening;
  t.mock.timers.tick(5000);
  assert.deepEqual(sent, [["stop", "microphone"]]);
  await ui("reset");
  assert.equal(stopped, 1);
});

test("silent PCM keeps voice active until the audio stream stalls", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { submit, processors, sent, ui } = loadBar({
    invoke: async () => ({ rate: 16000, capture: false }),
  });
  await submit();
  const data = new ArrayBuffer(640);
  t.mock.timers.tick(4000);
  processors[0].port.onmessage({ data });
  t.mock.timers.tick(4999);
  assert.deepEqual(sent, [["audio", data]]);
  t.mock.timers.tick(1);
  assert.deepEqual(sent, [
    ["audio", data],
    ["stop", "microphone"],
  ]);
  await ui("reset");
  t.mock.timers.tick(10000);
  assert.equal(sent.length, 2);
});

test("only the current worklet can report audio or stop a restarted session", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  const { submit, processors, sent, ui } = loadBar();
  await submit();
  t.mock.timers.tick(3000);
  await ui("reset");
  await submit();
  const data = new ArrayBuffer(960);
  processors[0].onprocessorerror?.();
  processors[0].port.onmessage({ data });
  t.mock.timers.tick(2000);
  processors[1].port.onmessage({ data });
  assert.deepEqual(sent, [["audio", data]]);
  processors[1].onprocessorerror?.();
  processors[1].port.onmessage({ data });
  await ui("reset");
  assert.deepEqual(sent, [
    ["audio", data],
    ["stop", "microphone"],
  ]);
});

test("voice reports a lost track or mismatched PCM without forwarding it", async () => {
  for (const reason of ["ended", "wrongRate"]) {
    const track = { stop() {} };
    const { submit, processors, sent, ui } = loadBar({
      getUserMedia: async () => ({
        getTracks: () => [track],
        getAudioTracks: () => [track],
      }),
    });
    await submit();
    if (reason === "ended") track.onended();
    else processors[0].port.onmessage({ data: new ArrayBuffer(640) });
    await ui("reset");
    assert.deepEqual(sent, [["stop", "microphone"]]);
  }
});

test("only the current voice startup error reaches the bar after reset", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  for (const [next, shown] of [
    ["none", true],
    ["retry", false],
    ["typed", false],
    ["working", false],
  ]) {
    let starts = 0;
    const { get, sent, submit, ui } = loadBar({
      invoke: async (name) => {
        if (name !== "voice") return {};
        if (++starts === 1) throw Error("Failed to start");
        return { rate: 24000, capture: false };
      },
    });
    await submit();
    assert.deepEqual(sent, [["stop"]]);
    await ui("reset");
    if (next === "retry") await submit();
    if (next === "typed") {
      get("prompt").value = "List workflows";
      await submit();
    }
    if (next === "working") await ui("status", "Thinking");
    t.mock.timers.tick(60);
    assert.equal(get("sheet").dataset.kind === "notice", shown, next);
    await ui("reset");
  }
});

test("a second press while voice connects opens no extra microphone", async () => {
  const connecting = Promise.withResolvers();
  let opened = 0;
  let stopped = 0;
  const { sent, ui, submit } = loadBar({
    invoke: (name) =>
      name === "voice" ? connecting.promise : Promise.resolve({}),
    getUserMedia: async () => {
      opened++;
      const track = { stop: () => stopped++ };
      return { getAudioTracks: () => [track], getTracks: () => [track] };
    },
  });
  const first = submit();
  const second = submit();
  connecting.resolve({ rate: 24000, capture: false });
  await Promise.all([first, second]);
  assert.equal(opened, 1);
  assert.deepEqual(sent, []);
  await ui("reset");
  assert.equal(stopped, 1);
});

test("the bar takes a new request after someone took over", async () => {
  const pause = async () => {
    const bar = loadBar();
    await bar.ui("end", { kind: "paused", text: "Paused. You took over." });
    assert.equal(bar.get("carry").hidden, false);
    assert.equal(bar.get("prompt").hidden, true);
    return bar;
  };
  // Opening it again.
  const opened = await pause();
  await opened.ui("opened");
  assert.equal(opened.get("carry").hidden, true);
  assert.equal(opened.get("prompt").hidden, false);
  // Typing. The first letter counts, and nothing has to be stopped.
  const typed = await pause();
  typed.key({ key: "h", target: {}, preventDefault() {} });
  assert.equal(typed.get("prompt").hidden, false);
  assert.equal(typed.get("prompt").value, "h");
  assert.deepEqual(typed.sent, []);
  // With the microphone still on, typing turns it off, as it does while
  // Aether listens.
  const heard = loadBar();
  await heard.submit();
  await heard.ui("end", { kind: "paused", text: "Paused. You took over." });
  assert.equal(heard.get("carry").hidden, false);
  heard.sent.length = 0;
  heard.key({ key: "h", target: {}, preventDefault() {} });
  assert.equal(heard.get("prompt").value, "h");
  assert.deepEqual(heard.sent, [["stop"]]);
});

test("on Windows a paused bar keeps its field, and takes whatever is put in it", async () => {
  const news = {
    state: "paused",
    text: "Paused. You took over.",
    progress: null,
    canStop: false,
    heard: false,
    recovery: [],
  };
  const pause = async () => {
    const bar = loadBar({ windows: true, focused: true });
    await bar.ui("busy", true);
    assert.equal(bar.get("prompt").hidden, true);
    await bar.ui("end", { kind: "paused", text: news.text });
    await bar.ui("busy", false);
    bar.state(news);
    return bar;
  };
  const bar = await pause();
  assert.equal(bar.get("prompt").hidden, false);
  assert.equal(bar.get("prompt").placeholder, "Paused. You took over.");
  assert.equal(bar.focused(), bar.get("prompt"), "the next letter goes there");
  for (const id of ["carry", "stop"]) assert.equal(bar.get(id).hidden, false);
  for (const id of ["words", "gear"]) assert.equal(bar.get(id).hidden, true);
  // An empty Enter neither carries on nor opens the microphone.
  await bar.submit();
  assert.deepEqual(bar.sent, []);
  // Pasted words, which come with no letter key.
  bar.get("prompt").value = "close calculator";
  bar.get("prompt").oninput();
  assert.deepEqual(bar.sent, [["next", "dismiss"]]);
  // What main says before it knows doesn't take them away.
  bar.state(news);
  assert.equal(bar.get("prompt").hidden, false);
  assert.equal(bar.get("carry").hidden, true);
  await bar.submit();
  assert.deepEqual(bar.sent.at(-1), ["command", "close calculator"]);
  // The same with the first letter of a key.
  const typed = await pause();
  typed.key({ key: "h", target: {}, preventDefault() {} });
  typed.state(news);
  assert.equal(typed.get("prompt").hidden, false);
  assert.equal(typed.get("prompt").value, "h");
});

test("the field has the keyboard again after an answer, if the bar still has it", async () => {
  for (const focused of [true, false]) {
    const bar = loadBar({ windows: true, focused });
    await bar.ui("busy", true);
    await bar.ui("end", { kind: "reply", text: "64% charged." });
    await bar.ui("busy", false);
    assert.equal(bar.get("prompt").hidden, false);
    assert.equal(bar.focused() === bar.get("prompt"), focused);
  }
});

// A screen of `width` × `height`, and every frame the bar draws from it.
function screenBar(width, height) {
  const drawn = [];
  const canvas = () => {
    const c = {
      width: 0,
      height: 0,
      getContext: () => ({
        drawImage: (...args) => drawn.push({ source: args.slice(1, 5) }),
        measureText: (t) => ({ width: t.length * 7 }),
      }),
      toDataURL: (type, quality) => {
        drawn.at(-1).out = { width: c.width, height: c.height, type, quality };
        return "data:image/jpeg;base64,AAAA";
      },
    };
    return c;
  };
  const video = {
    videoWidth: width,
    videoHeight: height,
    play: async () => {},
  };
  const display = {
    getTracks: () => [],
    getVideoTracks: () => [{ onended: null }],
  };
  const bar = loadBar({
    createElement: (tag) =>
      tag === "video" ? video : tag === "canvas" ? canvas() : undefined,
    getDisplayMedia: async () => display,
  });
  return { ...bar, drawn };
}
const frameResult = async (bar, data) => {
  await bar.ui("media", { id: 1, kind: "frame", ...data });
  await new Promise((resolve) => setTimeout(resolve, 0));
  return bar.drawn.at(-1).out;
};

test("a frame uses the size and quality the main process sends", async () => {
  const bar = screenBar(2880, 1800);
  assert.deepEqual(
    await frameResult(bar, { frame: { maxEdge: 1000, quality: 0.5 } }),
    { width: 1000, height: 625, type: "image/jpeg", quality: 0.5 },
  );
  assert.deepEqual(bar.sent.at(-1), [
    "result",
    1,
    "data:image/jpeg;base64,AAAA",
  ]);
});

test("without numbers, or with bad ones, a frame is 1440 px at 0.78 as before", async () => {
  for (const frame of [
    undefined,
    {},
    { maxEdge: -1, quality: 2 },
    { maxEdge: "1000", quality: 0 },
    { maxEdge: Infinity, quality: NaN },
  ]) {
    const bar = screenBar(2880, 1800);
    assert.deepEqual(await frameResult(bar, { frame }), {
      width: 1440,
      height: 900,
      type: "image/jpeg",
      quality: 0.78,
    });
  }
  // Today's numbers from main.js give the same frame as no numbers.
  const bar = screenBar(1800, 2880);
  assert.deepEqual(
    await frameResult(bar, { frame: { maxEdge: 1440, quality: 0.78 } }),
    { width: 900, height: 1440, type: "image/jpeg", quality: 0.78 },
  );
});

test("Declining automatic listening leaves ordinary typing alone", async () => {
  const calls = [];
  const bar = loadBar({
    autoListen: true,
    invoke: async (...args) => {
      calls.push(args);
      return undefined;
    },
  });
  await bar.ui("opened");
  await new Promise(setImmediate);
  assert.deepEqual(calls, [["voice", true]]);
  let prevented = false;
  bar.key({
    key: "a",
    preventDefault() {
      prevented = true;
    },
  });
  assert.equal(prevented, false);
  assert.deepEqual(bar.sent, []);
});

const snapshot = (state, extra = {}) => ({
  state,
  text: "",
  progress: null,
  canStop: [
    "thinking",
    "executing",
    "awaitingApproval",
    "listening",
    "speaking",
  ].includes(state),
  heard: false,
  recovery: [],
  ...extra,
});

test("Windows pill shows a new request immediately and cancels the old success timer", async () => {
  const { get, ui, state } = loadBar({ windows: true });
  await ui("end", { kind: "done", text: "Opened" });
  assert.equal(get("words").textContent, "Opened");
  await ui("busy", true);
  assert.equal(get("words").textContent, "Thinking");
  state(
    snapshot("executing", { text: "Opening", progress: { step: 2, of: 4 } }),
  );
  assert.equal(get("bar").dataset.state, "executing");
  assert.equal(get("progress").textContent, "2 of 4");
  assert.equal(get("stop").hidden, false);
  assert.equal(get("words").textContent, "Opening");
  await ui("reset");
  assert.equal(get("progress").hidden, true);
});

test("Windows review never accepts progress or offers approval in the pill", async () => {
  const { get, ui, state, sent } = loadBar({ windows: true });
  await ui("busy", true);
  await ui("review", true);
  state(snapshot("executing", { text: "Stale" }));
  assert.equal(get("words").textContent, "Waiting for you");
  assert.equal(get("stop").hidden, false);
  assert.equal(get("go").hidden, true);
  assert.deepEqual(sent, []);
  await ui("review", false);
  state(snapshot("executing", { text: "Checking the window" }));
  assert.equal(get("words").textContent, "Checking the window");
  assert.equal(get("wave").hidden, true);
  get("stop").onclick();
  assert.deepEqual(sent, [["stop"]]);
});
test("Windows presentation cannot start audio, inject markup, forge recovery or remove Stop", async () => {
  const { state, get, ui, sent } = loadBar({
    windows: true,
    invoke: async () => assert.fail("No privileged action"),
  });
  state(snapshot("listening"));
  assert.equal(get("words").textContent, "Listening");
  assert.equal(get("micActive").hidden, true);
  state(snapshot("thinking", { text: "<button>Allow</button>" }));
  assert.equal(get("words").textContent, "<button>Allow</button>");
  for (const bad of [
    null,
    {},
    snapshot("approve"),
    snapshot("executing", { text: 42 }),
    snapshot("executing", { progress: { step: 7, of: 2 } }),
    snapshot("error", { recovery: ["approve"] }),
    snapshot("thinking", { canStop: false }),
  ])
    state(bad);
  assert.equal(get("stop").hidden, false);
  assert.equal(get("words").textContent, "<button>Allow</button>");
  assert.deepEqual(sent, []);
  await ui("reset");
});
test("Windows offers Carry on next to Stop while Aether waits for a window", async () => {
  const { ui, state, get, sent } = loadBar({ windows: true });
  const waits = "Waiting until you’re in Notepad…";
  await ui("busy", true);
  await ui("status", waits);
  await ui("goOn", waits);
  const steps = { step: 3, of: null };
  const seen = () => [
    get("carry").hidden,
    get("stop").hidden,
    get("progress").hidden,
    get("words").textContent,
  ];
  state(snapshot("executing", { text: waits, progress: steps }));
  assert.deepEqual(seen(), [false, false, true, waits]);
  // Only the person's own press.
  get("carry").onclick();
  get("carry").onclick({ isTrusted: false });
  assert.deepEqual(sent, []);
  get("carry").onclick({ isTrusted: true });
  assert.deepEqual(sent, [["next", "goOn"]]);
  // Something they typed meanwhile was answered. The task still waits.
  for (const kind of ["note", "reply"]) {
    await ui("end", { kind, text: "Effort is Normal." });
    state(snapshot("executing", { text: "", progress: steps }));
    assert.deepEqual(seen(), [false, false, true, waits], kind);
  }
  // The wait is over, or another state came: the button goes, and it never
  // turns into the Carry on of a pause by itself.
  await ui("goOn", false);
  assert.equal(get("carry").hidden, true);
  await ui("goOn", waits);
  await ui("review", true);
  assert.equal(get("carry").hidden, true);
  await ui("review", false);
  await ui("cancel");
  await ui("reset");
  state(snapshot("idle"));
  assert.equal(get("carry").hidden, true);
});
test("Windows streamed replies and recovery sheets survive presentation updates", async () => {
  const { ui, state, get, sent } = loadBar({ windows: true });
  await ui("draft", "original");
  await ui("answering", "Sample answer");
  const sheet = get("sheet");
  const reply = sheet.children.at(-1);
  state(snapshot("thinking"));
  assert.equal(sheet.children.at(-1), reply);
  await ui("end", {
    kind: "notice",
    notice: {
      title: "Not sent",
      text: "Try later",
      right: { label: "Close", act: "dismiss" },
    },
  });
  const controls = sheet.children.at(-1);
  state(
    snapshot("error", {
      text: "Try later",
      title: "Not sent",
      recovery: ["dismiss"],
    }),
  );
  assert.equal(sheet.children.at(-1), controls);
  assert.equal(get("prompt").value, "original");
  assert.equal(get("bar").dataset.state, "error");
  assert.deepEqual(sent, []);
});
test("Windows sheet room follows the current work area, including the bar row", () => {
  const { get, screen } = loadBar({ windows: true });
  screen.availHeight = 600;
  screen.onchange();
  // The bar, the 8 under it and the card's own band of 4 on both sides.
  assert.equal(get("sheet").style.maxHeight, "518px");
  assert.equal(get("settings").style.maxHeight, "518px");
  get("bar").classList.toggle("paged", true);
  screen.onchange();
  assert.equal(get("settings").style.maxHeight, "568px");
});

test("L12 text takes over the bar once and waits for Enter", async () => {
  for (const [windows, start] of [
    [true, (bar) => bar.submit()],
    [true, (bar) => bar.ui("answering", "One")],
    [true, (bar) => bar.ui("end", { kind: "done", text: "Finished" })],
    [false, (bar) => bar.ui("end", { kind: "paused", text: "Paused" })],
    [true, (bar) => bar.ui("end", { kind: "error", text: "Failed" })],
  ]) {
    for (const name of ["paste", "drop", "beforeinput", "compositionend"]) {
      const bar = loadBar({ windows });
      await start(bar);
      try {
        const field = bar.get("prompt");
        assert.equal(field.hidden, true);
        const data = "開く\r\ncalculator";
        const transfer = {
          getData: (type) => (type === "text/plain" ? data : ""),
        };
        const event = {
          target: bar.get("bar"),
          clipboardData: transfer,
          dataTransfer: transfer,
          data,
          inputType: "insertText",
          preventDefault() {},
        };
        bar.document["on" + name]?.(event);
        assert.equal(field.value, "開く calculator", name);
        assert.equal(field.hidden, false);
        assert.equal(bar.focused(), field);
        assert.ok(bar.sent.every(([kind]) => kind === "stop"));
        await bar.submit();
        const outside = ["paste", "drop"].includes(name) ? [true] : [];
        assert.deepEqual(bar.sent.at(-1), [
          "command",
          "開く calculator",
          ...outside,
        ]);
      } finally {
        await bar.ui("reset");
      }
    }
  }
});

test("L12 a pending voice start cannot hide a long pasted draft", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const bar = loadBar({ windows: true, invoke: () => promise });
  const pending = bar.submit();
  const text = "a".repeat(4001);
  bar.document.onpaste?.({
    clipboardData: { getData: () => text },
    preventDefault() {},
  });
  resolve({ rate: 24000, capture: false });
  await pending;
  try {
    assert.equal(bar.get("prompt").value, text);
    assert.equal(bar.get("prompt").hidden, false);
    assert.deepEqual(bar.sent, [["stop"]]);
  } finally {
    await bar.ui("reset");
  }
});

test("typing while main starts the voice keeps the microphone closed and the draft visible", async () => {
  for (const windows of [true, false])
    for (const way of ["field", "key"]) {
      const { promise, resolve } = Promise.withResolvers();
      let opened = 0;
      const bar = loadBar({
        windows,
        invoke: () => promise,
        getUserMedia: async () => {
          opened++;
          throw Error("No microphone here");
        },
      });
      const pending = bar.submit();
      await bar.ui("busy", true);
      await bar.ui("status", "Starting voice…");
      if (windows)
        bar.state({
          state: "thinking",
          text: "Starting voice…",
          progress: null,
          canStop: true,
        });
      if (way === "field") {
        bar.get("prompt").value = "h";
        bar.get("prompt").oninput();
      } else bar.key({ key: "h", target: {}, preventDefault() {} });
      resolve({ rate: 24000, capture: false });
      await pending;
      assert.equal(opened, 0, way);
      assert.deepEqual(bar.sent[0], ["stop"]);
      assert.equal(bar.sent.filter(([name]) => name === "stop").length, 1);
      assert.equal(bar.get("prompt").value, "h");
      assert.equal(bar.get("prompt").hidden, false);
      await bar.ui("reset");
    }
});

test("L12 native editing, review, recording and settings keep their own input", async () => {
  const bar = loadBar({ windows: true });
  const paste = () =>
    bar.document.onpaste({
      clipboardData: { getData: () => "draft" },
      preventDefault: () => assert.fail("intercepted paste"),
    });
  paste();
  await bar.ui("review", true);
  paste();
  await bar.ui("review", false);
  bar.state(snapshot("recording", { canStop: true }));
  paste();
  bar.state(snapshot("listening"));
  bar.get("settings").hidden = false;
  paste();
  assert.equal(bar.get("prompt").value, "");
  assert.deepEqual(bar.sent, []);
});

test("L12 an IME gets the field before composition and commits only once", async () => {
  const bar = loadBar({ windows: true });
  await bar.submit();
  bar.key({ key: "Process" });
  const field = bar.get("prompt");
  assert.equal(bar.focused(), field);
  field.value = "日本語";
  bar.document.oncompositionend({ target: field, data: field.value });
  assert.equal(field.value, "日本語");
  assert.deepEqual(bar.sent, [["stop"]]);
});

test("L13 clicking Stop returns the keyboard to the empty prompt", async () => {
  const bar = loadBar({ windows: true, focused: true });
  await bar.submit();
  bar.get("stop").focus();
  bar.get("stop").onclick();
  await bar.ui("reset");
  assert.equal(bar.focused()?.id, "prompt");
  assert.equal(bar.get("prompt").value, "");
  assert.deepEqual(bar.sent, [["stop"]]);
});

test("Windows typing after a partial transcript stops voice and keeps only the typed draft", async () => {
  const { ui, get, key, sent, submit } = loadBar({ windows: true });
  await submit();
  await ui("partial", "open");
  const press = () =>
    key({ key: "x", target: get("bar"), preventDefault() {} });
  try {
    assert.equal(get("micActive").hidden, false);
    press();
    assert.equal(get("micActive").hidden, true);
    assert.equal(get("prompt").value, "x");
    assert.equal(get("prompt").hidden, false);
    assert.deepEqual(sent, [["stop"]]);
  } finally {
    await ui("reset");
  }
});
test("Windows typing during execution keeps the microphone and task alive", async () => {
  const { ui, get, key, sent, submit, state } = loadBar({ windows: true });
  await submit();
  try {
    state(snapshot("executing", { text: "Opening" }));
    key({ key: "x", target: get("bar"), preventDefault() {} });
    assert.equal(get("prompt").value, "x");
    assert.equal(get("micActive").hidden, false);
    assert.equal(get("stop").hidden, false);
    assert.equal(get("go").hidden, false);
    assert.deepEqual(sent, []);
  } finally {
    await ui("reset");
  }
});
test("a draft follows progress and the answer, without stopping either", async () => {
  const bar = loadBar({ windows: true, focused: true });
  const { get, ui, state, sent, editing } = bar;
  await ui("busy", true);
  await ui("focus");
  bar.key({ key: "x", target: get("bar"), preventDefault() {} });
  assert.deepEqual(sent, []);
  assert.equal(get("bar").dataset.state, "thinking");
  assert.equal(get("prompt").hidden, false);
  assert.equal(bar.focused(), get("prompt"));
  assert.equal(get("words").hidden, true);
  assert.equal(get("go").title, "Send");
  assert.equal(get("go").hidden, false);
  assert.equal(get("stop").hidden, false);
  await ui("status", "Opening");
  state(
    snapshot("executing", { text: "Opening", progress: { step: 2, of: 3 } }),
  );
  assert.equal(get("prompt").hidden, false);
  assert.equal(get("bar").dataset.state, "executing");
  // The words get the room; the ring keeps the step.
  assert.equal(get("progress").hidden, true);
  assert.equal(get("command").style.width, "400px");
  await ui("answering", "First");
  get("prompt").value += "y";
  get("prompt").oninput();
  await ui("answering", "First answer");
  assert.match(bar.text("sheet"), /First answer/);
  await ui("end", { kind: "reply", text: "First answer finished" });
  await ui("busy", false);
  assert.match(bar.text("sheet"), /First answer finished/);
  assert.equal(get("prompt").value, "xy");
  assert.equal(get("prompt").hidden, false);
  assert.equal(get("stop").hidden, true);
  assert.deepEqual(sent, []);
  assert.deepEqual(editing, [[true], [false]]);
});

test("paste, drop and composed text during work only queue on submit", async () => {
  for (const stage of ["thinking", "executing", "answering"]) {
    for (const name of ["paste", "drop", "beforeinput", "compositionend"]) {
      const bar = loadBar({ windows: true });
      const { get, ui, sent } = bar;
      bar.setPrefs({ platform: "win32", talkKeys: ["F8"] });
      await ui("busy", true);
      if (stage === "answering") await ui("answering", "One");
      else bar.state(snapshot(stage));
      const data = "開く\r\ncalculator";
      const transfer = { getData: () => data };
      bar.document["on" + name]({
        clipboardData: transfer,
        dataTransfer: transfer,
        data,
        inputType: "insertText",
        preventDefault() {},
      });
      assert.deepEqual(sent, [], stage + " " + name);
      assert.equal(get("prompt").value, "開く calculator");
      assert.equal(get("prompt").hidden, false);
      assert.equal(get("go").hidden, false);
      assert.equal(get("stop").hidden, false);
      if (stage === "answering") assert.match(bar.text("sheet"), /One/);
      if (name === "paste") get("go").onpointerdown({ button: 0 });
      await bar.submit();
      // Main hears that it was pasted or dropped (PROACT-15), once.
      const outside = ["paste", "drop"].includes(name) ? [true] : [];
      assert.deepEqual(sent, [["command", "開く calculator", ...outside]]);
      if (stage === "answering") assert.match(bar.text("sheet"), /One/);
      assert.equal(get("prompt").value, "");
      assert.equal(get("prompt").hidden, true);
      assert.equal(get("words").hidden, false);
      assert.equal(get("stop").hidden, false);
      assert.equal(get("go").hidden, true);
      get("stop").onclick();
      assert.deepEqual(sent.at(-1), ["stop"]);
    }
  }
});

test("main hears of a paste for as long as some of it can be in the field", async () => {
  const { get, sent, ui, submit, document } = loadBar({ windows: true });
  const field = get("prompt");
  const type = (value) => {
    field.value = value;
    field.oninput();
  };
  // Pasted into the field itself, then changed by hand.
  document.onpaste({ target: field });
  type("pasted words");
  type("pasted words, and mine");
  await submit();
  // Emptied, sent or closed: what comes next is typed.
  type("typed");
  await submit();
  document.ondrop({ target: field });
  type("dropped");
  type("");
  type("typed again");
  await submit();
  // Ctrl + Z brings the paste back after the field was empty.
  document.onpaste({ target: field });
  type("once more pasted");
  type("");
  field.value = "once more pasted";
  field.oninput({ inputType: "historyUndo" });
  await submit();
  // Words that came back could be either.
  await ui("draft", "came back");
  await submit();
  assert.deepEqual(
    sent.filter(([name]) => name === "command"),
    [
      ["command", "pasted words, and mine", true],
      ["command", "typed"],
      ["command", "typed again"],
      ["command", "once more pasted", true],
      ["command", "came back", true],
    ],
  );
});

test("Escape closes just the draft over a streaming reply, and clearing restores status", async () => {
  const bar = loadBar({ windows: true });
  const { get, ui, key, sent } = bar;
  await ui("busy", true);
  await ui("answering", "One");
  key({ key: "x", preventDefault() {} });
  key({ key: "Escape" });
  assert.equal(get("prompt").value, "");
  assert.equal(get("words").textContent, "Answering");
  assert.equal(get("words").hidden, false);
  assert.match(bar.text("sheet"), /One/);
  await ui("answering", "One two");
  assert.match(bar.text("sheet"), /One two/);
  key({ key: "Process" });
  const field = get("prompt");
  assert.equal(field.hidden, false);
  assert.equal(bar.focused(), field);
  for (const value of ["日", "日本語"]) {
    field.value = value;
    field.oninput();
  }
  bar.document.oncompositionend({ target: field, data: field.value });
  assert.equal(field.value, "日本語");
  field.value = "";
  field.oninput();
  assert.equal(field.hidden, true);
  assert.equal(get("go").hidden, true);
  assert.equal(get("stop").hidden, false);
  assert.deepEqual(sent, []);
});

test("elsewhere than Windows a draft opens beside the work too, and spaces send nothing", async () => {
  const { ui, get, key, submit, sent } = loadBar();
  await ui("busy", true);
  await ui("status", "Opening");
  key({ key: " ", preventDefault() {} });
  assert.equal(get("prompt").hidden, false);
  assert.equal(get("go").hidden, true);
  await submit();
  assert.deepEqual(sent, []);
  key({ key: "x", preventDefault() {} });
  assert.equal(get("go").hidden, false);
  assert.equal(get("stop").hidden, false);
  assert.equal(get("bar").style.width, "400px");
  await submit();
  assert.deepEqual(sent, [["command", " x"]]);
});

test("a draft stays put while the task ends with a tick", async () => {
  const { ui, get, key } = loadBar({ windows: true });
  await ui("busy", true);
  key({ key: "x", preventDefault() {} });
  await ui("busy", false);
  await ui("end", { kind: "done", text: "Opened Notepad" });
  try {
    assert.equal(get("prompt").hidden, false);
    assert.equal(get("prompt").value, "x");
    assert.equal(get("go").hidden, false);
    assert.equal(get("mark").hidden, false);
  } finally {
    await ui("reset");
  }
});

test("while Claude watches, no draft covers who gets the pictures", async () => {
  const { ui, get, key } = loadBar({ windows: true });
  await ui("busy", true);
  key({ key: "x", preventDefault() {} });
  await ui("status", "Watching, 2 of 5 s. Goes to Claude");
  key({ key: "y", preventDefault: assert.fail });
  assert.equal(get("prompt").hidden, true);
  assert.match(get("words").textContent, /Goes to Claude/);
  assert.equal(get("words").hidden, false);
  await ui("status", "Thinking");
  assert.equal(get("prompt").hidden, false);
  assert.equal(get("prompt").value, "x");
});

test("a review hides and protects a draft, then Stop still works beside Send", async () => {
  const { ui, state, get, key, submit, sent, document } = loadBar({
    windows: true,
  });
  await ui("busy", true);
  key({ key: "x", preventDefault() {} });
  await ui("review", true);
  state(snapshot("executing"));
  key({ key: "y", preventDefault: assert.fail });
  document.onpaste({
    clipboardData: { getData: () => "z" },
    preventDefault: assert.fail,
  });
  await submit();
  assert.equal(get("prompt").hidden, true);
  assert.equal(get("prompt").value, "x");
  assert.equal(get("go").hidden, true);
  assert.deepEqual(sent, []);
  await ui("review", false);
  assert.equal(get("prompt").hidden, false);
  assert.equal(get("stop").hidden, false);
  get("stop").onclick();
  assert.deepEqual(sent, [["stop"]]);
});
test("Windows closing a reply while it streams keeps it closed until a new request", async () => {
  const { get, ui, sent } = loadBar({ windows: true });
  await ui("busy", true);
  await ui("answering", "One");
  get("sheet").firstChild.children.at(-1).onclick();
  await ui("answering", "One two");
  assert.equal(get("sheet").hidden, true);
  assert.equal(get("stop").hidden, false);
  await ui("end", { kind: "reply", text: "One two three" });
  await ui("busy", false);
  assert.equal(get("sheet").hidden, true);
  assert.deepEqual(sent, []);
  await ui("busy", true);
  await ui("answering", "Next reply");
  assert.equal(get("sheet").hidden, false);
});

// Spoken replies in the bar: a fake speechSynthesis stands in for Windows.
function fakeSynth() {
  const synth = {
    spoken: [],
    cancels: 0,
    speaking: false,
    pending: false,
    getVoices: () => [
      { name: "Zira", lang: "en-US", localService: true, default: true },
    ],
    speak(u) {
      synth.spoken.push(u);
      synth.speaking = true;
    },
    cancel() {
      synth.cancels++;
      synth.spoken = [];
      synth.speaking = false;
    },
  };
  return synth;
}

test("a reply is said in order, microphone audio is held back meanwhile, and Stop silences it", async () => {
  const synth = fakeSynth();
  const { say, sent, submit, processors, ui } = loadBar({ synth });
  await submit();
  const data = new ArrayBuffer(960);
  processors[0].port.onmessage({ data });
  say({ id: 5, text: "One. Two." });
  assert.deepEqual(
    synth.spoken.map((u) => u.text),
    ["One.", "Two."],
  );
  synth.spoken[0].onstart();
  processors[0].port.onmessage({ data });
  assert.deepEqual(
    sent.filter(([name]) => name === "audio").length,
    1,
    "no audio while speaking",
  );
  assert.deepEqual(sent.at(-1), ["spoke", 5, "started"]);
  await ui("reset");
  assert.equal(synth.spoken.length, 0);
  assert.ok(synth.cancels >= 1);
  // The cut is reported once; Chromium's late events add nothing.
  assert.equal(sent.filter(([name, , what]) => what === "ended").length, 1);
});

test("typing over a spoken reply tells main it ended, so the microphone is heard again", async (t) => {
  const { loadMain, desk, fakeClient, on } = require("./fixtures/main-harness");
  const record = {};
  const main = loadMain(t, {
    platform: "linux",
    driver: desk(),
    client: fakeClient(async () => "Done", record),
  });
  const states = () =>
    main.sent.filter(([c]) => c === "state").map(([, v]) => v.state);
  await main.invoke("voice");
  record.instance.partial("What time is it?");
  record.instance.done("It is three o’clock. The sun is up.");
  await new Promise((resolve) => setImmediate(resolve));
  const [value] = on(main.sent, "say").map(([v]) => v);
  const synth = fakeSynth();
  const bar = loadBar({ synth });
  // The bar's reports reach main as the preload would pass them.
  let passed = 0;
  const forward = () => {
    for (const [name, ...args] of bar.sent.slice(passed))
      if (name === "spoke") main.send("spoke", ...args);
    passed = bar.sent.length;
  };
  bar.say(value);
  synth.spoken[0].onstart();
  forward();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(states().at(-1), "speaking");
  bar.get("prompt").value = "w";
  bar.get("prompt").oninput();
  forward();
  await new Promise((resolve) => setImmediate(resolve));
  assert.notEqual(states().at(-1), "speaking");
  const heard = [];
  record.instance.audio = (bytes) => heard.push(bytes);
  main.send("audio", new Uint8Array(960).buffer);
  assert.equal(heard.length, 1, "audio reaches the client again");
});

test("a question, a new request, a cancel and typing all silence speech", async () => {
  for (const act of [
    (b) => b.ui("review", true),
    (b) => b.ui("busy", true),
    (b) => b.ui("cancel"),
    (b) => b.get("prompt").oninput(),
  ]) {
    const synth = fakeSynth();
    const bar = loadBar({ synth });
    bar.say({ id: 1, text: "Hello there." });
    assert.equal(synth.spoken.length, 1);
    await act(bar);
    assert.equal(synth.spoken.length, 0, act.toString());
  }
});

test("with speak off, or no local voice, nothing is queued", async () => {
  const synth = fakeSynth();
  const bar = loadBar({ synth });
  bar.setPrefs({ speak: "off" });
  bar.say({ id: 1, text: "Hello there." });
  assert.equal(synth.spoken.length, 0);
  const none = fakeSynth();
  none.getVoices = () => [
    { name: "Cloud", lang: "en-US", localService: false, default: true },
  ];
  const other = loadBar({ synth: none });
  other.say({ id: 1, text: "Hello there." });
  assert.equal(none.spoken.length, 0);
  assert.deepEqual(other.sent, []);
});

// Barge-in (Phase 3B): the bar watches the microphone while it speaks and
// silences itself, with no round trip to the main process. A fake clock gives
// each 20 ms block its time.
function pcm(level) {
  const data = new Int16Array(480);
  for (let i = 0; i < data.length; i++) data[i] = i % 2 ? level : -level;
  return data.buffer;
}
async function speakingBar(t) {
  const synth = fakeSynth();
  const clock = { now: 0 };
  const bar = loadBar({ synth, now: () => clock.now });
  await bar.submit();
  // Stop listening at the end, or the microphone's deadline keeps waiting.
  t.after(() => bar.ui("reset"));
  const heard = (level) => {
    bar.processors[0].port.onmessage({ data: pcm(level) });
    clock.now += 20;
  };
  bar.say({ id: 6, text: "One. Two. Three." });
  synth.spoken[0].onstart();
  // The bar learns how loud its own voice is first.
  for (let i = 0; i < speak.bargeIn.learn; i++) heard(800);
  const audio = () => bar.sent.filter(([name]) => name === "audio").length;
  return { ...bar, synth, clock, heard, audio };
}

test("speaking over a reply silences it in the bar within 150 ms and tells main", async (t) => {
  const bar = await speakingBar(t);
  const before = bar.audio();
  const first = bar.clock.now;
  let cancelledAt;
  const cancel = bar.synth.cancel;
  bar.synth.cancel = () => {
    cancelledAt ??= bar.clock.now;
    cancel();
  };
  for (let i = 0; i < 10 && cancelledAt === undefined; i++) bar.heard(6000);
  assert.ok(cancelledAt !== undefined, "speech was cancelled");
  assert.ok(cancelledAt - first <= 150, `${cancelledAt - first} ms`);
  assert.equal(bar.synth.spoken.length, 0, "nothing more is queued");
  const [, id, what, after] = bar.sent
    .filter(([name]) => name === "spoke")
    .at(-1);
  assert.deepEqual([id, what], [6, "interrupted"]);
  // How long it took to notice goes to the trace (speech.cancel).
  assert.equal(after, cancelledAt - first);
  // The words that interrupted were said over Aether's own voice: they are
  // not passed on. The person going on is, as a new request.
  assert.equal(bar.audio(), before);
  // It was cut, so the longer guard applies.
  for (let i = 0; i < speak.bargeIn.cutGuard; i++) bar.heard(6000);
  assert.equal(bar.audio(), before);
  for (let i = 0; i < speak.bargeIn.confirm; i++) bar.heard(6000);
  assert.equal(bar.audio(), before + speak.bargeIn.confirm);
  bar.heard(6000);
  assert.equal(bar.audio(), before + speak.bargeIn.confirm + 1);
  // The interrupted reply is not resumed.
  assert.equal(bar.synth.spoken.length, 0);
});

test("one loud block or Aether's own steady level doesn't silence it, and its echo is never passed", async (t) => {
  const bar = await speakingBar(t);
  bar.heard(9000);
  for (let i = 0; i < 200; i++) bar.heard(700 + (i % 5) * 100);
  assert.equal(bar.synth.cancels, 0);
  assert.equal(bar.synth.spoken.length, 3);
  assert.equal(bar.audio(), 0);
  // It ends by itself; a burst of echo right after is dropped too.
  bar.synth.spoken.at(-1).onend();
  for (let i = 0; i < speak.bargeIn.guard; i++) bar.heard(3000);
  for (let i = 0; i < speak.bargeIn.window; i++) bar.heard(50);
  assert.equal(bar.audio(), 0);
  bar.heard(50);
  assert.equal(bar.audio(), 1);
  assert.ok(!bar.sent.some(([, , what]) => what === "interrupted"));
});

test("Stop, Esc and a typed request silence speech in the bar before main answers", async () => {
  for (const act of [
    (b) => b.get("stop").onclick(),
    (b) => b.key({ key: "Escape" }),
    (b) => {
      b.get("prompt").value = "next";
      return b.submit();
    },
  ]) {
    const synth = fakeSynth();
    const bar = loadBar({ synth });
    bar.say({ id: 2, text: "Hello there." });
    synth.spoken[0].onstart();
    await act(bar);
    assert.equal(synth.spoken.length, 0, act.toString());
    assert.ok(synth.cancels >= 1, act.toString());
  }
});

test("barge-in only ever sends spoke and audio: it can't answer or approve", async (t) => {
  const bar = await speakingBar(t);
  const names = () => new Set(bar.sent.map(([name]) => name));
  for (let i = 0; i < 40; i++) bar.heard(6000);
  for (const name of names())
    assert.ok(["spoke", "audio"].includes(name), name);
});

// If Windows never says the reply, or never says it has finished, the
// microphone must not stay discarded: the bar counts 20 ms blocks.
test("a reply Windows never starts is cancelled after 3 s and the microphone is heard again", async (t) => {
  const synth = fakeSynth();
  const bar = loadBar({ synth });
  await bar.submit();
  t.after(() => bar.ui("reset"));
  const heard = (level) =>
    bar.processors[0].port.onmessage({ data: pcm(level) });
  const audio = () => bar.sent.filter(([name]) => name === "audio").length;
  bar.say({ id: 8, text: "One. Two." });
  for (let i = 1; i < speak.watchdog.start; i++) heard(50);
  assert.equal(synth.cancels, 0);
  heard(50);
  assert.ok(synth.cancels >= 1, "speech was cancelled");
  assert.deepEqual(bar.sent.filter(([name]) => name === "spoke").at(-1), [
    "spoke",
    8,
    "ended",
  ]);
  assert.equal(audio(), 0);
  // After the handover, audio flows again.
  for (let i = 0; i < 60; i++) heard(50);
  assert.ok(audio() > 0, "audio passes again");
});

test("a reply that never ends is cancelled at the whole-reply cap", async (t) => {
  const bar = await speakingBar(t);
  const already = speak.bargeIn.learn;
  for (let i = already + 1; i < speak.watchdog.reply; i++) bar.heard(700);
  assert.equal(bar.synth.cancels, 0);
  bar.heard(700);
  assert.ok(bar.synth.cancels >= 1);
  assert.deepEqual(bar.sent.filter(([name]) => name === "spoke").at(-1), [
    "spoke",
    6,
    "ended",
  ]);
});

test("after a cut, Aether's own voice lingering at its level is never passed on", async (t) => {
  const bar = await speakingBar(t);
  // speakingBar taught it its own level of 800; Stop-like cut by typing.
  bar.get("prompt").oninput();
  for (let i = 0; i < 20; i++) bar.heard(1500);
  assert.equal(bar.audio(), 0);
});

test("the bar asks Windows for its voices as soon as it loads", () => {
  const synth = fakeSynth();
  let asked = 0,
    listening = false;
  const list = synth.getVoices;
  synth.getVoices = () => (asked++, list());
  synth.addEventListener = (name) => (listening ||= name === "voiceschanged");
  loadBar({ synth });
  assert.ok(asked >= 1);
  assert.equal(listening, true);
});

// Phase 3C: push-to-talk on the pill. Holding the microphone button listens
// until release, release sends, sliding off discards. The microphone is
// stopped when main says the utterance was sent.
// Each bar's microphone deadline timer is cleared when all are done.
const talkBars = [];
test.after(() => Promise.all(talkBars.map((bar) => bar.ui("reset"))));
function talkBar(extra = {}) {
  const tracks = { stopped: 0, opened: 0, closed: 0 };
  let clock = 1000;
  const bar = loadBar({
    now: () => clock,
    getUserMedia: async () => {
      tracks.opened++;
      const track = { stop: () => tracks.stopped++, onended: null };
      return { getAudioTracks: () => [track], getTracks: () => [track] };
    },
    ...extra,
  });
  bar.setPrefs({ talkKeys: "Control+Alt+T", voice: true });
  talkBars.push(bar);
  return { bar, tracks, wait: (ms) => (clock += ms) };
}
const settleBar = () => new Promise((resolve) => setImmediate(resolve));

test("holding the microphone button listens, and letting go sends", async () => {
  const { bar, wait } = talkBar();
  const go = bar.get("go");
  const down = go.onpointerdown({ button: 0, preventDefault() {} });
  await down;
  assert.equal(bar.sent.length, 0);
  wait(900);
  go.onpointerup({});
  await settleBar();
  assert.deepEqual(bar.sent, [["talk"]]);
});

test("a quick tap keeps listening, and its click doesn't stop it", async () => {
  const { bar, wait } = talkBar();
  const go = bar.get("go");
  await go.onpointerdown({ button: 0, preventDefault() {} });
  wait(120);
  go.onpointerup({});
  // The click that follows is not a second press.
  await bar.submit();
  await settleBar();
  assert.deepEqual(bar.sent, []);
});

test("sliding off the button while holding discards: Stop, nothing sent", async () => {
  const { bar, wait } = talkBar();
  const go = bar.get("go");
  await go.onpointerdown({ button: 0, preventDefault() {} });
  wait(900);
  go.onpointerleave({});
  go.onpointerup({});
  await settleBar();
  assert.deepEqual(bar.sent, [["stop"]]);
});

test("letting go before the microphone is ready still sends once it is", async () => {
  const ready = Promise.withResolvers();
  const { bar, wait } = talkBar({
    invoke: (name) => (name === "voice" ? ready.promise : Promise.resolve({})),
  });
  const go = bar.get("go");
  const down = go.onpointerdown({ button: 0, preventDefault() {} });
  wait(900);
  go.onpointerup({});
  assert.deepEqual(bar.sent, []);
  ready.resolve({ rate: 24000, capture: false });
  await down;
  await settleBar();
  assert.deepEqual(bar.sent, [["talk"]]);
});

test("without push-to-talk the button behaves as before", async () => {
  const bar = loadBar();
  talkBars.push(bar);
  assert.equal(bar.get("go").onpointerdown?.({ button: 0 }), undefined);
  await bar.submit();
  assert.deepEqual(bar.sent, []);
  await bar.submit();
  assert.deepEqual(bar.sent, [["stop"]]);
});

test("Space held on an empty text box listens until release", async () => {
  const { bar, wait } = talkBar();
  const target = { closest: () => null };
  let prevented = 0;
  const event = {
    key: " ",
    code: "Space",
    target,
    preventDefault: () => prevented++,
  };
  await bar.key(event);
  assert.equal(prevented, 1);
  // Key repeat is not a new press.
  await bar.key({ ...event, repeat: true });
  wait(900);
  bar.keyUp({ key: " ", code: "Space", target });
  await settleBar();
  assert.deepEqual(bar.sent, [["talk"]]);
});

test("Space does nothing special with text in the box, on a button or without push-to-talk", async () => {
  const { bar } = talkBar();
  bar.get("prompt").value = "hello";
  await bar.key({
    key: " ",
    target: { closest: () => null },
    preventDefault() {},
  });
  const button = { closest: () => ({}) };
  bar.get("prompt").value = "";
  await bar.key({ key: " ", target: button, preventDefault() {} });
  const plain = loadBar();
  await plain.key({
    key: " ",
    target: { closest: () => null },
    preventDefault() {},
  });
  await settleBar();
  assert.deepEqual(bar.sent, []);
  assert.deepEqual(plain.sent, []);
});

test("when main says the utterance was sent, the microphone track is stopped", async () => {
  const { bar, tracks } = talkBar();
  await bar.submit();
  assert.equal(tracks.opened, 1);
  assert.equal(tracks.stopped, 0);
  await bar.ui("talk", "done");
  assert.equal(tracks.stopped, 1);
  assert.equal(bar.get("micActive").hidden, true);
  // Anything else on that channel is ignored.
  await bar.ui("talk", "whatever");
  assert.equal(tracks.stopped, 1);
});

test("Task sheet refresh preserves scroll and the focused action across reordering", async () => {
  const { get, ui, sent, focused } = loadBar({ windows: true });
  const first = { id: "first", objective: "Same name", can: { stop: true } };
  const second = {
    id: "second",
    objective: "Same name",
    can: { pause: true, stop: true },
  };
  await ui("tasks", { open: true, waiting: [first, second] });
  const sheet = get("sheet");
  const action = (rowIndex) =>
    sheet.children[rowIndex].children.at(-1).children.at(-1);
  action(3).focus();
  sheet.scrollTop = 140;
  await ui("tasks", { running: [second], waiting: [first] });
  assert.equal(sheet.scrollTop, 140);
  assert.equal(focused(), action(2));
  assert.deepEqual(sent, []);
  focused().onclick();
  assert.deepEqual(sent, [["task", "stop", "second"]]);
});

test("Removing a task action returns focus to Close without acting on another task", async () => {
  const { get, ui, sent, focused } = loadBar({ windows: true });
  const sheet = get("sheet");
  const item = { id: "a", objective: "A", can: { pause: true, stop: true } };
  await ui("tasks", { open: true, waiting: [item] });
  sheet.children.at(-1).children.at(-1).children[0].focus();
  await ui("tasks", {
    waiting: [
      { ...item, id: "b" },
      { ...item, can: { resume: true, stop: true } },
    ],
  });
  assert.equal(focused(), sheet.firstChild.children.at(-1));
  assert.equal(focused()["aria-label"], "Close");
  focused().onclick();
  await ui("tasks", { waiting: [item] });
  assert.equal(sheet.hidden, true);
  assert.deepEqual(sent, []);
});

test("A task update leaves focus in the draft when the list has no focused control", async () => {
  const { get, ui, focused } = loadBar({ windows: true });
  await ui("tasks", { open: true });
  get("prompt").focus();
  get("sheet").scrollTop = 72;
  await ui("tasks", {
    waiting: [{ id: "a", objective: "Example", can: { stop: true } }],
  });
  assert.equal(focused(), get("prompt"));
  assert.equal(get("sheet").scrollTop, 72);
});

test("A task row says which role is working, before its reason, and sends nothing", async () => {
  const { ui, text, sent } = loadBar({ windows: true });
  await ui("tasks", {
    open: true,
    running: [
      {
        id: "a",
        objective: "Turn off Bluetooth",
        role: "doer",
        reason: "Looking",
        can: { stop: true },
      },
      { id: "b", objective: "Plan it", role: "planner", can: {} },
      { id: "c", objective: "Unknown", role: "approver", can: {} },
    ],
  });
  const sheet = text("sheet");
  assert.match(sheet, /Working on it · Looking/);
  assert.match(sheet, /Making a plan/);
  assert.doesNotMatch(sheet, /approver/);
  assert.deepEqual(sent, []);
});

// DM4 and DM6: the Device sheet.
test("The Device sheet says when it shows, sends only real clicks, and says when it closes", async () => {
  const { get, ui, sent, text } = loadBar({ windows: true });
  const view = {
    open: true,
    facts: [{ kind: "cpu", label: "Processor", words: "It is 12% busy." }],
    changed: [{ label: "Volume", detail: "Done · 14:02", undo: true }],
    history: [{ label: "Restart", detail: "Unknown · 17 Dec" }],
    older: 3,
    playbooks: [
      {
        id: "builtin-quiet-mode",
        name: "Quiet mode",
        detail: "Built in · 2 steps",
        can: { run: true, remove: false },
      },
    ],
    hint: "",
  };
  await ui("device", view);
  assert.deepEqual(sent, [["task", "dev-live", "on"]]);
  const sheet = get("sheet");
  assert.match(text("sheet"), /It is 12% busy\./);
  assert.match(text("sheet"), /3 older changes/);
  const find = (name, node = sheet) => {
    if (node?.dataset?.deviceAction === name) return node;
    for (const child of node?.children ?? []) {
      const found = find(name, child);
      if (found) return found;
    }
    return null;
  };
  // A script's click sends nothing.
  find("dev-undo").onclick();
  assert.equal(sent.length, 1);
  find("dev-undo").onclick({ isTrusted: true });
  assert.deepEqual(sent.at(-1), ["task", "dev-undo", "last"]);
  find("play-show").onclick({ isTrusted: true });
  assert.deepEqual(sent.at(-1), ["task", "play-show", "builtin-quiet-mode"]);
  // Shown whole: the steps, Run and Close; a built-in has no Delete.
  await ui("device", {
    ...view,
    open: false,
    playbooks: [
      {
        ...view.playbooks[0],
        steps: ["1. Turn sound mute on", "2. Turn microphone mute on"],
      },
    ],
  });
  assert.match(text("sheet"), /2\. Turn microphone mute on/);
  assert.equal(find("play-delete"), null);
  assert.ok(find("play-run"));
  // A refresh doesn't say it is showing again.
  assert.equal(sent.filter(([, act]) => act === "dev-live").length, 1);
  sheet.firstChild.children.at(-1).onclick();
  assert.deepEqual(sent.at(-1), ["task", "dev-close", "all"]);
  assert.equal(sheet.hidden, true);
  // Closed, an update doesn't open it again.
  await ui("device", { ...view, open: false });
  assert.equal(sheet.hidden, true);
});

test("the bar says what keeps it open, and what of that is live", async () => {
  const { get, ui, held } = loadBar({ windows: true });
  const last = () => [...held.at(-1)];
  assert.deepEqual(last(), [false, false]);
  await ui("draft", "half a thought");
  assert.deepEqual(last(), [true, false], "typed words hold it");
  await ui("draft", "");
  await ui("end", { kind: "note", text: "Stopped. Press Esc again to hide." });
  assert.deepEqual(last(), [true, false], "a note holds it while it shows");
  await ui("end", { kind: "reply", text: "An answer." });
  assert.deepEqual(last(), [true, true], "an answer until it is closed");
  get("sheet").firstChild.children.at(-1).onclick();
  assert.deepEqual(last(), [false, false]);
  await ui("busy", true);
  assert.deepEqual(last(), [true, true]);
  await ui("busy", false);
  await ui("auto", { task: true, endsAt: Date.now() + 60000 });
  assert.deepEqual(last(), [true, true], "autonomous mode is always seen");
  await ui("auto", null);
  assert.deepEqual(last(), [false, false]);
  // Elsewhere than on Windows there is no orb, and nothing is said.
  const mac = loadBar();
  await mac.ui("busy", true);
  assert.deepEqual(mac.held, []);
});

test("at rest the page is one small round window, and a click only opens the bar", async () => {
  const { get, ui, sent, sizes } = loadBar({ windows: true });
  assert.equal(get("orb").hidden, true);
  await ui("rest", true);
  assert.equal(get("orb").hidden, false);
  assert.equal(get("bar").classList.contains("orb"), true);
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.deepEqual([...sizes.at(-1)], [42, 42, 42]);
  get("orb").onclick();
  assert.deepEqual(sent, [["open"]]);
  // Only the main process turns it back into the bar.
  assert.equal(get("orb").hidden, false);
  await ui("rest", false);
  assert.equal(get("orb").hidden, true);
  await new Promise((resolve) => setTimeout(resolve, 260));
  assert.deepEqual([...sizes.at(-1)], [320, 42, 320]);
});

test("a pause goes when main says so, and not with anything else on screen", async () => {
  const { get, ui, held } = loadBar({ windows: true });
  await ui("end", { kind: "paused", text: "Paused. You took over." });
  assert.equal(get("carry").hidden, false);
  assert.deepEqual([...held.at(-1)], [true, true]);
  await ui("unpause");
  assert.equal(get("carry").hidden, true);
  assert.deepEqual([...held.at(-1)], [false, false]);
  await ui("draft", "half a thought");
  await ui("busy", true);
  await ui("unpause");
  assert.equal(get("prompt").value, "half a thought");
  assert.equal(get("stop").hidden, false, "work goes on");
});

test("a problem's Try again goes when main says that nothing is left to repeat", async () => {
  const { get, ui } = loadBar({ windows: true });
  const right = { label: "Try again", act: "retry" };
  await ui("end", {
    kind: "notice",
    notice: { title: "No", text: "x", right },
  });
  assert.equal(get("sheet").hidden, false);
  await ui("unpause");
  assert.equal(get("sheet").hidden, true);
});

test("a short message shows whole in the bar, a long one in the card", async () => {
  const { get, ui, sizes, text, setPrefs } = loadBar({ windows: true });
  const settled = async () => {
    await new Promise((resolve) => setTimeout(resolve, 240));
    return sizes.at(-1).at(-1);
  };
  // 7 px a letter here. The mark, the microphone and the space take 97.
  for (const note of [
    "Didn’t catch that. Try again?",
    "Stopped. Press Esc again to hide.",
    "Finish or stop the current task first.",
  ]) {
    await ui("end", { kind: "note", text: note });
    assert.equal(get("prompt").placeholder, note);
    assert.equal(get("gear").hidden, true, "Settings makes room");
    assert.equal(get("sheet").hidden, true);
    const wide = await settled();
    assert.ok(wide >= note.length * 7 + 97, note + " " + wide);
    assert.ok(wide <= 400 && wide >= 320);
  }
  const long =
    "Effort is Quick. Type “effort quick”, “effort normal” or “effort smart” to change it.";
  await ui("end", { kind: "note", text: long });
  assert.equal(get("sheet").hidden, false);
  assert.ok(text("sheet").includes(long));
  assert.equal(get("gear").hidden, false);
  // Words in the field hide the message, so nothing makes room for it.
  const typed = loadBar({ windows: true });
  await typed.ui("draft", "open notepad");
  await typed.ui("end", { kind: "note", text: "Nothing changed." });
  assert.equal(typed.get("gear").hidden, false);
  setPrefs({ platform: "win32" });
});

test("the chat button takes the typed words along and stands beside Settings", async () => {
  const { get, sent, ui } = loadBar({ windows: true });
  assert.equal(get("chat").hidden, false);
  get("prompt").value = "Plan level 8";
  get("chat").onclick();
  assert.deepEqual(sent.at(-1), ["chat:open", "Plan level 8"]);
  assert.equal(get("prompt").value, "");
  // It makes room with the gear, and only Windows has the window.
  await ui("end", { kind: "note", text: "Nothing changed." });
  assert.equal(get("chat").hidden, true);
  const mac = loadBar();
  await mac.ui("draft", "");
  assert.equal(mac.get("chat").hidden, true);
});

test("text too long for the bar goes to the chat with one button", async () => {
  const { get, sent, ui, buttons } = loadBar({ windows: true });
  await ui("draft", "a".repeat(4001));
  await ui("end", {
    kind: "notice",
    notice: {
      title: "Too long for the bar",
      text: "The bar takes 4,000 characters.",
      right: { label: "Open chat", act: "chat" },
    },
  });
  assert.equal(get("prompt").value.length, 4001);
  buttons()[0].onclick();
  assert.deepEqual(sent.at(-1), ["chat:open", "a".repeat(4001)]);
  assert.equal(get("sheet").hidden, true);
});

test("the outcome of a chat's task has the way back to it, once it ends", async () => {
  for (const [end, others] of [
    [{ kind: "done", text: "Done" }, 0],
    [{ kind: "reply", text: "I added both lines.", note: "Not checked." }, 0],
    [
      {
        kind: "notice",
        notice: {
          title: "Paused",
          text: "The target changed.",
          right: { label: "Carry on", act: "carry" },
        },
      },
      1,
    ],
  ]) {
    const { sent, ui, get } = loadBar({ windows: true });
    const nodes = (node) => [node, ...(node.children ?? []).flatMap(nodes)];
    const buttons = () =>
      nodes(get("sheet")).filter(
        (node) =>
          node.localName === "button" && node.children[0] === "Open chat",
      );
    await ui("end", end);
    assert.equal(buttons().length, 0);
    await ui("end", { ...end, chat: true });
    assert.equal(get("sheet").hidden, false);
    assert.equal(buttons().length, 1);
    // The step that carries on stays the main one.
    assert.equal(buttons()[0].id, others ? "button.sec" : "button.pri");
    buttons()[0].onclick();
    assert.deepEqual(sent.at(-1), ["chat:open", ""]);
    assert.equal(get("sheet").hidden, true);
  }
});

test("a chat task that worked is never drawn as a problem, and closing its card is told", async () => {
  const { get, ui, sent, key } = loadBar({ windows: true });
  const seen = [];
  get("bar").dataset = new Proxy(
    {},
    {
      set: (all, name, value) => (seen.push(value), (all[name] = value), true),
    },
  );
  await ui("status", "Typing");
  await ui("end", { kind: "done", text: "Done", chat: true });
  assert.equal(get("sheet").hidden, false);
  assert(!seen.includes("error"), seen.join());
  await key({ key: "Escape" });
  assert.equal(get("sheet").hidden, true);
  assert.deepEqual(sent.at(-1), ["next", "dismiss"]);
});

test("Open chat stands under a long answer, outside the part that scrolls", async () => {
  const { get, ui } = loadBar({ windows: true });
  await ui("end", { kind: "reply", text: "One.\nTwo.", chat: true });
  const [, answer, row] = get("sheet").children;
  assert.equal(answer.id, ".reply");
  assert.equal(answer.children.length, 2);
  assert.equal(row.children[0].children[0], "Open chat");
});

test("a pause of the chat's task keeps the chat button until the pause is over", async () => {
  const { get, ui } = loadBar({ windows: true });
  const shown = () => [get("chat").hidden, get("gear").hidden];
  const pause = { kind: "paused", text: "Paused. You took over." };
  await ui("end", pause);
  assert.deepEqual(shown(), [true, true]);
  await ui("end", { ...pause, chat: true });
  assert.deepEqual(shown(), [false, true]);
  await ui("status", "Typing");
  await ui("end", pause);
  assert.deepEqual(shown(), [true, true]);
});

test("a problem has a close button that does what Esc does, and says where the words are", async () => {
  const problem = {
    title: "Your server isn’t answering",
    text: "Check that it’s on.",
    left: { label: "Use another AI", act: "settings" },
    right: { label: "Try again", act: "retry" },
  };
  const { get, ui, sent, text } = loadBar({ windows: true });
  const kept = () =>
    get("sheet").children.find((node) =>
      /still in the field/.test(node.children),
    );
  await ui("end", { kind: "notice", notice: problem });
  assert.equal(kept().hidden, true, "the field is empty");
  await ui("draft", "where did I go over?");
  assert.equal(kept().hidden, false);
  get("prompt").value = "";
  get("prompt").oninput();
  assert.equal(kept().hidden, true);
  sent.length = 0;
  const close = get("sheet").children[0].children.at(-1);
  assert.equal(close["aria-label"], "Close");
  close.onclick();
  assert.equal(get("sheet").hidden, true);
  assert.deepEqual(sent, [["next", "dismiss"]]);
  // A message that says it itself doesn't say it twice.
  await ui("end", { kind: "notice", notice: { ...problem, note: "Kept." } });
  await ui("draft", "watch 5s");
  assert.doesNotMatch(text("sheet"), /still in the field/);
});

test("code in an answer keeps its lines and spaces, and loses its marks", async () => {
  const { get, ui } = loadBar();
  const show = async (text) => {
    await ui("end", { kind: "reply", text });
    return get("sheet").children[0].children;
  };
  const [words, code, after] = await show(
    "Set `CanCollide`:\n```lua\nif open then\n    door.CanCollide = **false**\n\nend\n```\nThen wait.",
  );
  assert.deepEqual(
    words.children.map((part) => part.localName || part),
    ["Set ", "code", ":"],
  );
  assert.equal(words.children[1].children[0], "CanCollide");
  assert.equal(code.localName, "pre");
  assert.deepEqual(
    [...code.children],
    ["if open then\n    door.CanCollide = **false**\n\nend"],
  );
  assert.equal(code.dir, "ltr");
  assert.equal(after.children[0], "Then wait.");
  // Still being written: the block is open.
  const [, open] = await show("Try:\n  ```\n  <b>x</b>");
  assert.deepEqual([...open.children], ["  <b>x</b>"]);
});

test("Space goes into a field of its own, such as the Settings search", async () => {
  const { bar } = talkBar();
  let prevented = 0;
  const field = (own) => ({
    closest: (selector) => (own && /input/.test(selector) ? {} : null),
  });
  const press = (target) =>
    bar.key({ key: " ", target, preventDefault: () => prevented++ });
  await press(field(true));
  assert.equal(prevented, 0);
  await press(field(false));
  assert.equal(prevented, 1);
});

// Offers (PROACT-8, PROACT-3): the line, the dot on the orb and the card.
const offered = (more = {}) => ({
  id: "sug-1",
  show: "line",
  warn: false,
  line: "Time for your usual steps?",
  title: "Run Save notes now?",
  body: ["Each step still asks you first."],
  why: "Why: it ran around this time on 3 days.",
  accept: "Run it",
  ...more,
});
const real = { isTrusted: true };
async function restingBar(options = {}) {
  const bar = loadBar({ windows: true, ...options });
  await bar.ui("rest", true);
  return bar;
}

test("an offer's line opens the orb without the keyboard for 8 seconds, then a dot stays", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  let now = 0;
  const { get, ui, held, sent, focused } = await restingBar({
    now: () => now,
  });
  assert.equal(get("orb").dataset.offer, undefined);
  await ui("suggest", offered());
  // It holds the bar, but it isn't live: a hidden orb stays away.
  assert.deepEqual(held.at(-1), [true, false]);
  await ui("rest", false);
  assert.equal(get("words").textContent, "Time for your usual steps?");
  assert.equal(get("words").hidden, false);
  assert.equal(get("peek").hidden, false);
  for (const id of ["prompt", "go", "gear", "chat", "stop", "signal"])
    assert.equal(get(id).hidden, true, id);
  assert.notEqual(focused(), get("prompt"));
  assert.equal(get("live").textContent, "Time for your usual steps?");
  // Its time is over: nothing holds the bar any more, but the line stays drawn
  // until the orb is back. The full bar never shows in between.
  t.mock.timers.tick(8000);
  now = 8000;
  assert.deepEqual(held.at(-1), [false, false]);
  const stays = () => {
    assert.equal(get("words").textContent, "Time for your usual steps?");
    assert.equal(get("peek").hidden, false);
    for (const id of ["prompt", "go", "gear", "chat"])
      assert.equal(get(id).hidden, true, id);
  };
  stays();
  get("command").onclick(real);
  assert.deepEqual(sent.splice(0), [["offer", "open", "sug-1"]]);
  await ui("rest", true);
  assert.equal(get("orb").dataset.offer, "on");
  assert.equal(get("peek").hidden, true);
  // Nothing was sent, and the dot goes with the offer.
  assert.deepEqual(sent, []);
  await ui("suggest", null);
  assert.equal(get("orb").dataset.offer, undefined);
});

test("the line stays longer only while the pointer has really moved on it", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const at = (screenX) => ({ screenX, screenY: 20 });
  for (const moved of [false, true]) {
    const { get, ui, held } = await restingBar();
    await ui("suggest", offered());
    await ui("rest", false);
    // It opened under a pointer that lies still: Windows says that it is there.
    get("bar").onmouseenter(at(850));
    get("bar").onmousemove(at(850));
    if (moved) get("bar").onmousemove(at(853));
    t.mock.timers.tick(20000);
    assert.deepEqual(held.at(-1), [moved, false]);
    get("bar").onmouseleave();
    assert.deepEqual(held.at(-1), [false, false]);
    // Not the full bar, here either.
    assert.equal(get("peek").hidden, false);
    assert.equal(get("go").hidden, true);
  }
});

test("main takes the line away: no full bar in between, unless the person opens it", async () => {
  const bar = await restingBar();
  const { get, ui, held } = bar;
  // Only the line, or the whole offer (switched off meanwhile).
  for (const [end, left] of [
    ["rest", offered({ show: null })],
    ["focus", offered({ show: null })],
    ["rest", null],
  ]) {
    await ui("suggest", offered());
    await ui("rest", false);
    await ui("suggest", left);
    assert.deepEqual(held.at(-1), [false, false]);
    assert.equal(get("peek").hidden, false);
    assert.equal(get("go").hidden, true);
    await ui(end, end === "rest" ? true : undefined);
    assert.equal(get("peek").hidden, true, end);
    if (end === "focus") assert.equal(get("go").hidden, false);
    await ui("rest", true);
    assert.equal(get("orb").dataset.offer, left ? "on" : undefined);
  }
  assert.deepEqual(bar.sent, []);
});

test("a click on the line in its first half second was meant for another app", async () => {
  let now = 1000;
  const { get, ui, sent } = await restingBar({ now: () => now });
  await ui("suggest", offered());
  now += 200;
  await ui("rest", false);
  now += 499;
  get("command").onclick(real);
  assert.deepEqual(sent, []);
  now += 1;
  get("command").onclick(real);
  assert.deepEqual(sent, [["offer", "open", "sug-1"]]);
});

test("Enter in the empty field does nothing while the card is open", async () => {
  const { get, ui, key, sent } = await restingBar();
  await ui("suggest", offered({ show: "card" }));
  await ui("rest", false);
  let stopped = 0;
  const enter = (target) =>
    key({ key: "Enter", target, preventDefault: () => stopped++ });
  enter(get("prompt"));
  assert.equal(stopped, 1);
  // The microphone button, and a request that is typed, work as always.
  enter(get("go"));
  get("prompt").value = "scroll down";
  enter(get("prompt"));
  assert.equal(stopped, 1);
  assert.equal(get("sheet").dataset.kind, "suggest");
  get("prompt").value = "";
  await ui("suggest", null);
  enter(get("prompt"));
  assert.equal(stopped, 1);
  assert.deepEqual(sent, []);
});

test("one Escape closes the card and the bar", async () => {
  const { ui, key, sent, get, held } = await restingBar();
  await ui("suggest", offered({ show: "card" }));
  await ui("rest", false);
  await key({ key: "Escape" });
  assert.deepEqual(sent, [["offer", "left", "sug-1"], ["hide"]]);
  assert.equal(get("sheet").hidden, true);
  assert.deepEqual(held.at(-1), [false, false]);
});

test("the card shows the person's own words where there are any, as plain text", async () => {
  const { ui, text, get } = await restingBar();
  const quote = "Rename <b>the photos</b>";
  await ui("suggest", offered({ show: "card", quote }));
  await ui("rest", false);
  assert.ok(text("sheet").includes(quote));
  assert.ok(get("live").textContent.includes(quote));
});

test("a warning has its sign in the line and on the dot", async () => {
  const { get, ui } = await restingBar();
  await ui("suggest", offered({ warn: true }));
  await ui("rest", false);
  assert.equal(get("signal").hidden, false);
  assert.equal(get("signal").dataset.icon, "warning");
  assert.equal(get("orb").dataset.offer, "warn");
});

test("the line gives way at once to anything else", async () => {
  for (const other of [
    (bar) => bar.ui("busy", true),
    (bar) => bar.ui("status", "Clicking"),
    (bar) => bar.ui("end", { kind: "note", text: "Something else" }),
    (bar) => bar.ui("end", { kind: "paused", text: "Paused" }),
    (bar) => bar.ui("tasks", { open: true }),
    (bar) => bar.ui("suggest", offered({ show: null })),
    (bar) => {
      bar.get("prompt").value = "a";
      bar.get("prompt").oninput();
    },
  ]) {
    const bar = await restingBar();
    await bar.ui("suggest", offered());
    await bar.ui("rest", false);
    assert.equal(bar.get("peek").hidden, false);
    await other(bar);
    // `suggest` is main's own: the page has nothing to tell it.
    const mine = String(other).includes('"suggest"');
    if (mine) await bar.ui("focus");
    assert.deepEqual(
      bar.sent.filter(([name]) => name === "offer"),
      mine ? [] : [["offer", "left", "sug-1"]],
      String(other),
    );
    assert.equal(bar.get("peek").hidden, true, String(other));
    assert.notEqual(
      bar.get("words").textContent,
      "Time for your usual steps?",
      String(other),
    );
  }
});

test("a click on the line or the orb only opens the card; without an offer the orb opens the bar", async () => {
  let now = 0;
  const { get, ui, sent } = await restingBar({ now: () => (now += 500) });
  get("orb").onclick(real);
  assert.deepEqual(sent.splice(0), [["open"]]);
  await ui("suggest", offered());
  get("orb").onclick({ isTrusted: false });
  assert.deepEqual(sent, []);
  get("orb").onclick(real);
  await ui("rest", false);
  get("command").onclick({});
  get("command").onclick(real);
  assert.deepEqual(sent, [
    ["offer", "open", "sug-1"],
    ["offer", "open", "sug-1"],
  ]);
});

test("the card: what, why and three answers, dead for half a second and for scripts", async () => {
  let now = 1000;
  const { get, ui, sent, text, buttons, held } = await restingBar({
    now: () => now,
  });
  const open = async () => {
    await ui("suggest", offered({ show: "card" }));
    await ui("rest", false);
    sent.length = 0;
  };
  await open();
  assert.equal(
    text("sheet").replace("close", ""),
    "Run Save notes now?Each step still asks you first.Why: it ran around this time on 3 days.NeverNot nowRun it",
  );
  // The bar stays open for it, and the field is there for something else.
  assert.deepEqual(held.at(-1), [true, true]);
  assert.equal(get("prompt").hidden, false);
  now += 499;
  for (const button of buttons()) button.onclick(real);
  now += 1;
  for (const button of buttons()) button.onclick({ isTrusted: false });
  assert.deepEqual(sent, []);
  for (const [i, act] of ["never", "later", "do"].entries()) {
    await open();
    now += 500;
    const button = buttons()[i];
    button.onclick(real);
    button.onclick(real);
    assert.deepEqual(sent, [["offer", act, "sug-1"]]);
    assert.equal(get("sheet").hidden, true);
  }
  // The cross is Not now.
  await open();
  now += 500;
  get("sheet").children[0].children[1].onclick(real);
  assert.deepEqual(sent, [["offer", "later", "sug-1"]]);
});

test("the brief of the day has a row for each thing, and all of it is read out", async () => {
  const { ui, text, get } = await restingBar();
  await ui(
    "suggest",
    offered({
      show: "card",
      title: "Good morning. Today in short",
      body: [],
      rows: [
        ["1 paused task", "Can be carried on until 15:20"],
        ["Battery 64%, 127 GB free on C:", ""],
      ],
      later: "Close",
      accept: "Plan my day",
    }),
  );
  assert.match(text("sheet"), /NeverClosePlan my day$/);
  assert.match(
    text("sheet"),
    /1 paused taskCan be carried on until 15:20Battery 64%, 127 GB free on C:Why/,
  );
  assert.match(
    text("live"),
    /1 paused task Can be carried on until 15:20 Battery 64%/,
  );
  assert.ok(get("sheet"));
});

test("a warning with nothing to do has only Never and OK", async () => {
  let now = 0;
  const { ui, buttons, text, sent } = await restingBar({ now: () => now });
  await ui(
    "suggest",
    offered({ show: "card", later: "OK", accept: undefined }),
  );
  assert.match(text("sheet"), /NeverOK$/);
  assert.equal(buttons().length, 2);
  now += 500;
  buttons()[1].onclick(real);
  assert.deepEqual(sent, [["offer", "later", "sug-1"]]);
});

test("the first question has two answers and no Never", async () => {
  const { ui, buttons, text } = await restingBar();
  await ui(
    "suggest",
    offered({
      show: "card",
      why: undefined,
      no: "No thanks",
      accept: "Yes, please",
    }),
  );
  assert.equal(buttons().length, 2);
  assert.match(text("sheet"), /No thanksYes, please$/);
});

test("a card that goes for something else says that it was left, before that begins", async () => {
  for (const [other, then] of [
    [
      (bar) => {
        bar.get("prompt").value = "scroll down";
        return bar.submit();
      },
      ["command", "scroll down"],
    ],
    [(bar) => bar.key({ key: "Escape" })],
    [(bar) => bar.ui("status", "Clicking")],
    [(bar) => bar.ui("tasks", { open: true })],
    [(bar) => bar.ui("listen")],
  ]) {
    const bar = await restingBar();
    await bar.ui("suggest", offered({ show: "card" }));
    await bar.ui("rest", false);
    bar.sent.length = 0;
    await other(bar);
    assert.deepEqual(
      bar.sent.filter(([name]) => ["offer", "command"].includes(name)),
      [["offer", "left", "sug-1"], then].filter(Boolean),
      String(other),
    );
    assert.notEqual(bar.get("sheet").dataset.kind, "suggest");
  }
  // Main took it away: there is nothing to say.
  const bar = await restingBar();
  await bar.ui("suggest", offered({ show: "card" }));
  await bar.ui("suggest", null);
  assert.deepEqual(bar.sent, []);
  assert.equal(bar.get("sheet").hidden, true);
});

test("the card is no answer, no problem and no news: those are never covered by an offer", async () => {
  const { ui, get, text } = await restingBar();
  await ui("rest", false);
  await ui("end", {
    kind: "notice",
    notice: { title: "Not sent", text: "Try again." },
  });
  await ui("suggest", offered());
  assert.equal(get("peek").hidden, true);
  assert.match(text("sheet"), /^Not sent/);
});
