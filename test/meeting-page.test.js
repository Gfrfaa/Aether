const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = (name) =>
  fs.readFileSync(path.join(__dirname, "../app", name), "utf8");

// The meeting page with a made-up document, made-up streams and a made-up audio
// context: no microphone and no sound of the PC is opened.
function loadPage() {
  class Node {
    constructor(tag) {
      Object.assign(this, { tag, className: "", children: [], attributes: {} });
      Object.assign(this, { style: {}, hidden: false, value: "" });
      const names = () => new Set(this.className.split(" ").filter(Boolean));
      this.classList = {
        add: (name) => this.classList.toggle(name, true),
        contains: (name) => names().has(name),
        toggle: (name, on) => {
          const all = names();
          all[on ? "add" : "delete"](name);
          this.className = [...all].join(" ");
        },
      };
    }
    get textContent() {
      return this.children.map((c) => c.textContent ?? String(c)).join("");
    }
    set textContent(text) {
      this.children = [String(text)];
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    }
    getAttribute(name) {
      return this.attributes[name] ?? null;
    }
    append(...nodes) {
      this.children.push(...nodes);
    }
    replaceChildren(...nodes) {
      this.children = nodes;
    }
    all() {
      return this.children
        .filter((c) => c instanceof Node)
        .flatMap((c) => [c, ...c.all()]);
    }
    querySelector(tag) {
      return this.all().find((node) => node.tag === tag) ?? null;
    }
    getBoundingClientRect() {
      return { height: 120.2 };
    }
    focus() {}
  }
  const ids = {};
  for (const [, tag, id] of read("meeting.html").matchAll(
    /<(\w+)[^>]*\sid="(\w+)"/g,
  ))
    ids[id] = new Node(tag);
  for (let i = 0; i < 6; i++) ids.level.append(new Node("i"));
  const calls = [];
  const on = {};
  const events = {};
  const timers = [];
  const made = { streams: [], contexts: [], asked: [], fail: {} };
  const track = (kind) => ({
    kind,
    readyState: "live",
    stop() {
      this.readyState = "ended";
    },
  });
  const stream = (who, kinds) => {
    const tracks = kinds.map(track);
    const one = {
      who,
      tracks,
      getTracks: () => tracks,
      getVideoTracks: () => tracks.filter((x) => x.kind === "video"),
      getAudioTracks: () => tracks.filter((x) => x.kind === "audio"),
      removeTrack() {},
    };
    made.streams.push(one);
    return one;
  };
  const give = (who, kinds) => async (options) => {
    made.asked.push([who, structuredClone(options)]);
    await made.wait;
    if (made.fail[who]) throw Error("No");
    return stream(who, kinds);
  };
  const document = {
    title: "Help in a meeting",
    documentElement: new Node("html"),
    getElementById: (id) => ids[id],
    createElement: (tag) => new Node(tag),
    createElementNS: (_, tag) => new Node(tag),
    hasFocus: () => true,
  };
  const context = vm.createContext({
    document,
    navigator: {
      platform: "Win32",
      mediaDevices: {
        getDisplayMedia: give("call", ["video", "audio"]),
        getUserMedia: give("mic", ["audio"]),
      },
    },
    AudioContext: class {
      constructor({ sampleRate }) {
        Object.assign(this, { sampleRate, destination: {}, closed: false });
        this.audioWorklet = { addModule: async () => {} };
        made.contexts.push(this);
      }
      createMediaStreamSource() {
        return { connect() {} };
      }
      async resume() {}
      async close() {
        this.closed = true;
      }
    },
    AudioWorkletNode: class {
      constructor(context, name, options) {
        context.node = this;
        Object.assign(this, { options, port: {} });
      }
      connect() {}
    },
    setTimeout: (fn) => timers.push(fn),
    clearTimeout: () => (timers.length = 0),
    window: {
      addEventListener: (name, fn) => (events[name] = fn),
      meeting: {
        on: (name, fn) => (on[name] = fn),
        ...Object.fromEntries(
          ["act", "size", "hover", "sound", "lost", "quiet"].map((name) => [
            name,
            (...args) => calls.push([name, ...args]),
          ]),
        ),
      },
    },
  });
  for (const name of ["ui.js", "meeting-page.js"])
    vm.runInContext(read(name), context);
  const settle = async () => {
    for (let i = 0; i < 12; i++) await new Promise(setImmediate);
  };
  return {
    ids,
    calls,
    on,
    events,
    timers,
    made,
    settle,
    document,
    devices: context.navigator.mediaDevices,
    button: (words) =>
      ids.card.all().find((n) => n.tag === "button" && n.textContent === words),
    of: (name) => calls.filter(([x]) => x === name).map(([, ...rest]) => rest),
  };
}
const real = { isTrusted: true, button: 0 };
const strip = { say: "Listening", warn: "", ask: "Answer this", stop: "Stop" };

test("nothing is opened until main says so, and the picture ends at once (MEET-5)", async () => {
  const page = loadPage();
  page.on.view({ strip, card: null, most: 700 });
  await page.settle();
  assert.deepEqual(page.made.asked, []);
  page.on.listen(true);
  await page.settle();
  assert.deepEqual(
    page.made.asked.map(([who]) => who),
    ["call", "mic"],
  );
  const [, options] = page.made.asked[0];
  assert.deepEqual(options, {
    video: { frameRate: 1 },
    audio: {
      echoCancellation: false,
      noiseSuppression: false,
      autoGainControl: false,
    },
  });
  const [picture, sound] = page.made.streams[0].tracks;
  assert.equal(picture.readyState, "ended");
  assert.equal(sound.readyState, "live");
  for (const { sampleRate, node } of page.made.contexts) {
    assert.equal(sampleRate, 16000);
    assert.equal(node.options.channelCount, 1);
    assert.equal(node.options.channelCountMode, "explicit");
  }
  const block = new ArrayBuffer(640);
  page.made.contexts[0].node.port.onmessage({ data: block });
  page.made.contexts[1].node.port.onmessage({ data: block });
  assert.deepEqual(
    page
      .of("sound")
      .map(([who]) => who)
      .sort(),
    ["call", "mic"],
  );
});

test("Stop ends every track as the button goes down, before main answers (MEET-3)", async () => {
  const page = loadPage();
  page.on.view({ strip, card: null });
  page.on.listen(true);
  await page.settle();
  const { onmessage } = page.made.contexts[0].node.port;
  // A made-up press does nothing.
  page.ids.stop.onpointerdown({ isTrusted: false, button: 0 });
  page.ids.stop.onpointerdown({ isTrusted: true, button: 2 });
  assert.deepEqual(page.of("act"), []);
  page.ids.stop.onpointerdown(real);
  assert.deepEqual(page.of("act"), [["stop"]]);
  for (const { tracks } of page.made.streams)
    for (const { readyState } of tracks) assert.equal(readyState, "ended");
  assert.ok(page.made.contexts.every(({ closed }) => closed));
  onmessage({ data: new ArrayBuffer(640) });
  assert.deepEqual(page.of("sound"), []);
  assert.equal(page.devices.ondevicechange, null);
  assert.equal(page.of("quiet").length, 1);
});

test("a stream that arrives after the end is stopped at once", async () => {
  const page = loadPage();
  let open;
  page.made.wait = new Promise((resolve) => (open = resolve));
  page.on.listen(true);
  await page.settle();
  page.on.listen(false);
  open();
  await page.settle();
  assert.equal(page.made.streams.length, 2);
  for (const { tracks } of page.made.streams)
    for (const { readyState } of tracks) assert.equal(readyState, "ended");
  assert.equal(page.made.contexts.length, 0);
});

test("another device opens both again, and one that can't open is told", async () => {
  const page = loadPage();
  page.on.listen(true);
  await page.settle();
  page.made.fail.mic = true;
  page.devices.ondevicechange();
  page.timers.splice(0).forEach((fn) => fn());
  await page.settle();
  assert.equal(page.made.asked.length, 4);
  assert.deepEqual(page.of("lost"), [
    ["call", false],
    ["mic", false],
    ["mic", true],
  ]);
  assert.equal(page.made.streams[0].tracks[1].readyState, "ended");
  assert.equal(page.made.streams[2].tracks[1].readyState, "live");
  page.events.pagehide();
  assert.equal(page.made.streams[2].tracks[1].readyState, "ended");
});

test("Start sends the topic and the switch, and only for a real press", () => {
  const page = loadPage();
  page.on.view({
    strip: null,
    card: {
      id: "1",
      kind: "start",
      title: "Help in this meeting",
      topic: "What is it about?",
      points: [["chat", "Tell the others first.", "Their words"]],
      notes: { title: "Make notes at the end", on: "On", off: "Off" },
      buttons: [
        ["close", "Not now"],
        ["start", "I told them. Start"],
      ],
    },
  });
  assert.deepEqual(page.of("size"), [[121]]);
  page.ids.card.querySelector("input").value = "Bookings";
  const start = page.button("I told them. Start");
  assert.match(start.className, /pri/);
  start.onclick({ isTrusted: false, button: 0 });
  assert.deepEqual(page.of("act"), []);
  start.onclick(real);
  assert.deepEqual(structuredClone(page.of("act")), [
    ["start", { topic: "Bookings", notes: false }],
  ]);
  page.document.onkeydown({ key: "Escape", isTrusted: true });
  assert.deepEqual(page.of("act").at(-1), ["close"]);
});

test("a stream that fails is tried again a few times, and only while it still listens", async () => {
  const page = loadPage();
  page.made.fail.mic = true;
  page.on.listen(true);
  await page.settle();
  const again = async () => {
    page.timers.splice(0).forEach((fn) => fn());
    await page.settle();
  };
  assert.equal(page.timers.length, 1);
  await again();
  assert.deepEqual(
    page.made.asked.map(([who]) => who),
    ["call", "mic", "mic"],
  );
  page.made.fail.mic = false;
  await again();
  assert.equal(page.made.streams.at(-1).who, "mic");
  assert.equal(page.timers.length, 0);
  // Four times at most.
  const other = loadPage();
  other.made.fail.mic = true;
  other.on.listen(true);
  for (let n = 0; n < 6; n++) {
    await other.settle();
    other.timers.splice(0).forEach((fn) => fn());
  }
  assert.equal(other.made.asked.length, 5);
  // Stop: a try that was already on its way opens nothing.
  const stopped = loadPage();
  stopped.made.fail.mic = true;
  stopped.on.listen(true);
  await stopped.settle();
  const late = stopped.timers.splice(0);
  stopped.on.listen(false);
  late.forEach((fn) => fn());
  await stopped.settle();
  assert.equal(stopped.made.asked.length, 2);
});

test("a screen reader is told what changes, and nothing old stays", () => {
  const page = loadPage();
  const live = () => page.ids.live.textContent;
  const start = {
    id: "1",
    kind: "start",
    title: "Help in this meeting",
    topic: "What is it about?",
    points: [["chat", "Tell the others first.", "Their words become text."]],
  };
  page.on.view({ strip: null, card: start });
  assert.equal(
    live(),
    "Help in this meeting. Tell the others first. Their words become text.",
  );
  page.on.view({ strip, card: null });
  assert.equal(live(), "Listening.");
  page.on.view({ strip: { ...strip, say: "Thinking" }, card: null });
  assert.equal(live(), "Thinking.");
  const card = {
    id: "2",
    kind: "answer",
    quote: "“Why?”",
    say: "Most keep the bags",
    lines: ["Offer breakfast"],
    closes: true,
  };
  page.on.view({ strip, card });
  assert.equal(live(), "Most keep the bags. Offer breakfast.");
  page.on.view({ strip: { ...strip, warn: "Microphone gone" }, card });
  assert.equal(live(), "Microphone gone.");
  page.on.view({ strip, card });
  assert.equal(live(), "Listening.");
  page.on.view({ strip, card: null });
  assert.equal(live(), "");
  page.on.view({
    strip,
    card: {
      id: "3",
      kind: "still",
      title: "Still in the meeting?",
      text: "No.",
    },
  });
  assert.equal(live(), "Still in the meeting? No.");
});

test("the word in the strip brings the last answer back, only when there is one", () => {
  const page = loadPage();
  page.on.view({ strip, card: null });
  assert.equal(page.ids.say.disabled, true);
  page.on.view({
    strip: { ...strip, last: "Show the last answer" },
    card: null,
  });
  assert.equal(page.ids.say.disabled, false);
  assert.equal(
    page.ids.say.getAttribute("aria-label"),
    "Listening. Show the last answer.",
  );
  page.ids.say.onclick({ isTrusted: false, button: 0 });
  page.ids.say.onclick(real);
  assert.deepEqual(page.of("act"), [["last", undefined]]);
});

test("an answer is text, and Escape only gives the keyboard back in a meeting", () => {
  const page = loadPage();
  const said = '<img src="https://example.com/x" onerror="1">';
  page.on.view({
    strip,
    card: {
      id: "2",
      kind: "answer",
      quote: said,
      say: said,
      lines: [said],
      foot: "From Claude. It can be wrong.",
      earlier: "Earlier answer",
      newer: "Newer answer",
      closes: true,
    },
  });
  assert.equal(page.ids.card.querySelector("img"), null);
  assert.ok(page.ids.card.textContent.includes(said));
  page.document.onkeydown({ key: "Escape", isTrusted: true });
  assert.deepEqual(page.of("act"), [["leave"]]);
  page.button("Earlier answer").onclick(real);
  page.button("Newer answer").onclick(real);
  assert.deepEqual(page.of("act").slice(1), [
    ["earlier", undefined],
    ["newer", undefined],
  ]);
});

test("Escape closes a card that can be closed once no meeting runs", () => {
  const page = loadPage();
  const card = {
    id: "3",
    kind: "made",
    title: "The notes are ready",
    text: "They are in a new chat.",
    closes: true,
    buttons: [
      ["answers", "See the answers"],
      ["open", "Open the notes"],
    ],
  };
  const press = (isTrusted) =>
    page.document.onkeydown({ key: "Escape", isTrusted });
  page.on.view({ strip: null, card });
  press(false);
  assert.deepEqual(page.of("act"), []);
  press(true);
  assert.deepEqual(page.of("act"), [["close"]]);
  page.button("Open the notes").onclick(real);
  assert.deepEqual(page.of("act").at(-1), ["open", undefined]);
  // One that waits for a choice about the words stays.
  page.on.view({
    strip: null,
    card: {
      id: "4",
      kind: "notes",
      title: "Make notes now?",
      buttons: [
        ["delete", "Delete the words"],
        ["make", "Make notes"],
      ],
    },
  });
  press(true);
  assert.equal(page.of("act").length, 2);
});

test("the preload lets nothing else through", () => {
  const sent = [];
  let api;
  vm.runInNewContext(read("meeting-preload.js"), {
    require: () => ({
      contextBridge: { exposeInMainWorld: (_, value) => (api = value) },
      ipcRenderer: {
        on: (...args) => sent.push(["on", args[0]]),
        send: (...args) => sent.push(args),
      },
    }),
  });
  api.on("anything", () => {});
  api.act("approve");
  api.act("stop", { more: 1 });
  api.sound("screen", new ArrayBuffer(640));
  api.lost("screen", true);
  assert.deepEqual(sent, [["meeting:act", "stop"]]);
});
