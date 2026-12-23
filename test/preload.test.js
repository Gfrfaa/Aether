const { test } = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const vm = require("node:vm");

// Exercise the actual preload scripts with a recording IPC transport.
function load(file, electron, document) {
  const filename = join(__dirname, "../app", file);
  vm.runInNewContext(
    readFileSync(filename, "utf8"),
    {
      document,
      require(name) {
        assert.equal(name, "electron");
        return electron;
      },
    },
    { filename },
  );
}

function bar() {
  const exposed = {};
  const calls = [];
  const ipcRenderer = {
    on: (...args) => calls.push(["on", ...args]),
    send: (...args) => calls.push(["send", ...args]),
    invoke: (...args) => calls.push(["invoke", ...args]),
  };
  load("preload.js", {
    ipcRenderer,
    contextBridge: {
      exposeInMainWorld: (key, value) => (exposed[key] = value),
    },
  });
  assert.deepEqual(Object.keys(exposed), ["sky"]);
  assert.deepEqual(Object.keys(exposed.sky).sort(), ["invoke", "on", "send"]);
  return { sky: exposed.sky, calls };
}

test("the bar cannot impersonate the approval panel or change IPC direction", () => {
  const { sky, calls } = bar();
  for (const channel of [
    "opensky:review",
    "opensky:painted",
    "proposal",
    "binding",
    "unknown",
  ]) {
    sky.send(channel, true);
    sky.invoke(channel, true);
    sky.on(channel, () => {});
  }
  sky.send("save", {});
  sky.invoke("command", "label sample");
  sky.on("stop", () => {});
  assert.deepEqual(calls, []);

  sky.send("stop");
  sky.invoke("settings");
  assert.deepEqual(calls, [
    ["send", "stop"],
    ["invoke", "settings"],
  ]);
});

test("an offer's answer is one act and an id, nothing else (PROACT-3)", () => {
  const { sky, calls } = bar();
  for (const bad of [
    ["accept", "sug-1"],
    ["open"],
    ["open", 1],
    ["do", "x".repeat(65)],
    ["do", "sug-1", true],
    [["do"], "sug-1"],
  ])
    sky.send("offer", ...bad);
  sky.invoke("offers", "view");
  assert.deepEqual(calls, []);
  for (const act of ["open", "do", "later", "never", "left"])
    sky.send("offer", act, "sug-1");
  assert.equal(calls.length, 5);
  assert.deepEqual(calls[0], ["send", "offer", "open", "sug-1"]);
});

test("the bar receives UI data without the privileged Electron event", () => {
  const { sky, calls } = bar();
  let received;
  sky.on("ui", (...args) => (received = args));
  const [[method, channel, dispatch]] = calls;
  assert.deepEqual([method, channel], ["on", "ui"]);
  dispatch({ sender: {} }, "status", "Ready");
  assert.deepEqual(received, ["status", "Ready"]);
});

function review(decode, tall = 0, room) {
  const sent = [];
  const handlers = {};
  const elements = { preview: { decode, naturalWidth: 240 } };
  const main = {
    style: {},
    getBoundingClientRect: () => ({ height: 180 }),
  };
  load(
    "controls/review-preload.js",
    {
      ipcRenderer: {
        on: () => {},
        once: (name, handler) => (handlers[name] = handler),
        send: (...args) => sent.push(args),
      },
    },
    {
      documentElement: { classList: { add() {} } },
      getElementById: (id) =>
        (elements[id] ??= Object.assign(elements[id] ?? {}, {
          setAttribute() {},
          style: {},
          scrollHeight: id === "details" ? tall : 0,
          clientHeight: 0,
          scrollTop: 0,
        })),
      querySelector: () => main,
    },
  );
  const ready = handlers.proposal(
    {},
    {
      picture: "sample",
      details: "<b>sample</b>",
      room,
    },
  );
  return { sent, elements, ready, main };
}

test("a broken preview cancels the action without enabling approval", async () => {
  const { sent, elements, ready } = review(async () => {
    throw Error("unreadable sample");
  });
  await ready;
  assert.deepEqual(sent, [["opensky:review", false]]);
  assert.equal(elements.allow.onclick, undefined);
});

test("approval waits for the preview and ignores synthetic clicks", async () => {
  const { promise, resolve } = Promise.withResolvers();
  const { sent, elements, ready } = review(() => promise);
  assert.deepEqual(sent, []);
  assert.equal(elements.allow.onclick, undefined);
  resolve();
  await ready;
  assert.equal(elements.details.textContent, "<b>sample</b>");
  elements.allow.onclick({ isTrusted: false });
  assert.deepEqual(sent, [["opensky:painted", 180], ["opensky:read"]]);
  elements.allow.onclick({ isTrusted: true });
  assert.deepEqual(sent.at(-1), ["opensky:review", true]);
});

test("long text has to be read to its end before Allow works", async () => {
  const { sent, elements, ready } = review(async () => {}, 900);
  await ready;
  assert.notEqual(elements.allow.disabled, false);
  assert(!sent.some(([name]) => name === "opensky:read"));
  elements.details.scrollTop = 900;
  elements.details.onscroll();
  assert.equal(elements.allow.disabled, false);
  assert.deepEqual(sent.at(-1), ["opensky:read"]);
});

test("on a small display the question fits, and what only a scroll shows is seen before Allow", async () => {
  const { sent, elements, ready, main } = review(async () => {}, 0, 320);
  elements.body = {
    scrollHeight: 240,
    clientHeight: 120,
    scrollTop: 0,
  };
  await ready;
  assert.equal(main.style.maxHeight, "320px");
  assert.notEqual(elements.allow.disabled, false);
  assert(!sent.some(([name]) => name === "opensky:read"));
  elements.body.scrollTop = 120;
  elements.body.onscroll();
  assert.equal(elements.allow.disabled, false);
  assert.deepEqual(sent.at(-1), ["opensky:read"]);
});

test("the bar can ask about, connect and disconnect Claude, cancel its sign-in, and nothing more", () => {
  const { sky, calls } = bar();
  for (const channel of [
    "intelligence",
    "connectClaude",
    "disconnectClaude",
    "cancelClaudeLogin",
  ])
    sky.invoke(channel);
  // Sending, not invoking, never reaches these handlers.
  sky.send("connectClaude");
  sky.invoke("claudeLogin");
  assert.deepEqual(calls, [
    ["invoke", "intelligence"],
    ["invoke", "connectClaude"],
    ["invoke", "disconnectClaude"],
    ["invoke", "cancelClaudeLogin"],
  ]);
});

test("say reaches the bar only in its shape, and spoke carries one of three words", () => {
  const { sky, calls } = bar();
  const heard = [];
  sky.on("say", (value) => heard.push(value));
  const handler = calls.find((c) => c[0] === "on" && c[1] === "say")[2];
  const good = { id: 3, text: "Hello there." };
  handler({}, good);
  for (const bad of [
    null,
    "Hello",
    [],
    { id: 0, text: "x" },
    { id: 1.5, text: "x" },
    { id: "1", text: "x" },
    { id: 1, text: "" },
    { id: 1, text: "   " },
    { id: 1, text: 5 },
    { id: 1, text: "x".repeat(1001) },
    { id: 1, text: "x", extra: true },
    { text: "x" },
  ])
    handler({}, bad);
  assert.equal(JSON.stringify(heard), JSON.stringify([good]));
  assert.notEqual(heard[0], good);

  calls.length = 0;
  sky.send("spoke", 3, "started");
  sky.send("spoke", 3, "ended");
  sky.send("spoke", 3, "interrupted");
  // An interruption may carry how long it took to notice, for the trace.
  sky.send("spoke", 3, "interrupted", 80);
  assert.deepEqual(calls, [
    ["send", "spoke", 3, "started"],
    ["send", "spoke", 3, "ended"],
    ["send", "spoke", 3, "interrupted"],
    ["send", "spoke", 3, "interrupted", 80],
  ]);
  calls.length = 0;
  for (const args of [
    [],
    [3],
    [3, "approved"],
    [3, "allow"],
    [3, "interrupted", "allow"],
    [3, "started", "text"],
    [0, "ended"],
    ["3", "ended"],
    [1.2, "ended"],
    [3, { toString: () => "ended" }],
    [3, "ended", 80],
    [3, "started", 80],
    [3, "interrupted", -1],
    [3, "interrupted", NaN],
    [3, "interrupted", Infinity],
    [3, "interrupted", 10001],
    [3, "interrupted", "80"],
    [3, "interrupted", 80, 1],
  ])
    sky.send("spoke", ...args);
  assert.deepEqual(calls, []);
});

test("talk is the word alone: the bar's release carries nothing else", () => {
  const { sky, calls } = bar();
  calls.length = 0;
  sky.send("talk");
  sky.send("talk", "approve", { allow: true });
  assert.deepEqual(calls, [
    ["send", "talk"],
    ["send", "talk"],
  ]);
});

test("the task sheet sends one act and a task id, and nothing that approves", () => {
  const { sky, calls } = bar();
  calls.length = 0;
  sky.send("task", "stop", "a1");
  sky.send("task", "list", "");
  sky.send("task", "up", "a1");
  // Anything else is dropped before it leaves the bar.
  sky.send("task", "approve", "a1");
  sky.send("task", "run", "a1");
  sky.send("task", "stop", { id: "a1" });
  sky.send("task", "stop", "a1", { allow: true });
  sky.send("task", "stop", "x".repeat(65));
  sky.send("task");
  assert.deepEqual(calls, [
    ["send", "task", "stop", "a1"],
    ["send", "task", "list", ""],
    ["send", "task", "up", "a1"],
  ]);
});

test("the bar can ask to open Settings with a page name, nothing else", () => {
  const { sky, calls } = bar();
  sky.send("settings:open", "voice");
  sky.send("settings:open");
  sky.send("settings:open", { page: "ai" });
  sky.send("settings:open", "x".repeat(65));
  sky.send("settings:open", "main", "extra");
  assert.deepEqual(calls, [
    ["send", "settings:open", "voice"],
    ["send", "settings:open", "main"],
  ]);
});

test("the draft reports only whether it is open, never its words", () => {
  const { sky, calls } = bar();
  sky.send("editing", true);
  sky.send("editing", false);
  for (const args of [[], ["words"], [true, "words"], [1], [null]])
    sky.send("editing", ...args);
  assert.deepEqual(calls, [
    ["send", "editing", true],
    ["send", "editing", false],
  ]);
});

test("the orb's click carries nothing, and what holds the bar open is two booleans", () => {
  const { sky, calls } = bar();
  sky.send("open", "anything", { approve: true });
  sky.send("held", true, false);
  for (const args of [[], [true], [true, "yes"], [true, false, true], ["a", 1]])
    sky.send("held", ...args);
  assert.deepEqual(calls, [
    ["send", "open"],
    ["send", "held", true, false],
  ]);
});
