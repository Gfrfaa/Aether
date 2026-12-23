const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const { spawn, spawnSync } = require("node:child_process");
const { readFileSync } = require("node:fs");
const { win32 } = require("node:path");
const {
  createAdapter,
  createKeys,
  requestLine,
  facts,
} = require("../app/controls/windows");

const window = "a".repeat(64);
const control = {
  id: "b".repeat(64),
  role: "button",
  name: "Save '日本語' $(example)",
  x: -279.5,
  y: 50,
  width: 101,
  height: 37,
};
const target = { window, control };
const snapshot = { window, controls: [control] };

// The Windows CI job prints these, so the cost of each call can be compared
// between runs (D6). They are times on the runner's desktop, not a benchmark.
function timing(name, ms) {
  console.log(`UIA timing: ${name} ${Math.round(ms)} ms`);
}
const since = (started) => performance.now() - started;

// Start the real helper and note when each line of its answer arrives.
function timeLines(file, args, options, input, count) {
  return new Promise((resolve, reject) => {
    const started = performance.now();
    const child = spawn(file, args, { ...options, stdio: "pipe" });
    const times = [];
    let buffer = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(Error("The helper didn’t answer in time."));
    }, 30_000);
    child.once("error", reject);
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      buffer += chunk;
      const lines = buffer.split("\n");
      buffer = lines.pop();
      for (const line of lines) {
        times.push({ line: line.trim(), ms: performance.now() - started });
        if (times.length === count) {
          clearTimeout(timer);
          child.stdin.end();
          resolve(times);
        }
      }
    });
    child.stdin.write(input);
  });
}

const turn = () => new Promise(setImmediate);

// No UI Automation calls. The test plays the helper's side of every line. Each
// start of the helper makes a new fake child; `desk` speaks for the newest.
function bridge(limits) {
  const children = [];
  const adapter = createAdapter((file, args, options) => {
    const child = new EventEmitter();
    child.exitCode = null;
    child.command = { file, args, options };
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.lines = [];
    child.stdin.on("data", (chunk) =>
      child.lines.push(...chunk.toString().split("\n").filter(Boolean)),
    );
    child.kill = () => {
      child.killed = true;
    };
    children.push(child);
    return child;
  }, limits);
  const latest = () => children.at(-1);
  const desk = {
    adapter,
    children,
    get command() {
      return latest()?.command;
    },
    get lines() {
      return latest()?.lines ?? [];
    },
    get killed() {
      return latest()?.killed;
    },
    get stdout() {
      return latest().stdout;
    },
    get asked() {
      return desk.lines.map(JSON.parse);
    },
    emit: (...args) => latest().emit(...args),
    close(code = 0) {
      latest().exitCode = code;
      latest().emit("close", code);
    },
    // Split inside a multibyte character, as a pipe may.
    send(value) {
      const bytes = Buffer.from(JSON.stringify(value) + "\r\n");
      const split = Math.max(1, bytes.indexOf("日") + 1);
      latest().stdout.write(bytes.subarray(0, split));
      latest().stdout.write(bytes.subarray(split));
    },
    hello() {
      if (latest().hello) return;
      latest().hello = true;
      desk.send({ ready: true });
    },
    // The id of the newest request (not a press decision) this child was sent.
    get id() {
      return desk.asked.filter((line) => line.self).at(-1).id;
    },
    started(id = desk.id) {
      desk.hello();
      desk.send({ id, started: true });
    },
    view(view, id = desk.id) {
      desk.started(id);
      desk.send({ id, view });
    },
    pressed(pressed, id = desk.id) {
      desk.send({ id, pressed });
    },
  };
  return desk;
}

test("Windows returns only visible control metadata and filters sensitive labels", async () => {
  const child = bridge();
  const result = child.adapter.snapshot();
  const { file, args, options } = child.command;
  assert.match(file, /\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe$/i);
  assert.equal(options.windowsHide, true);
  assert.equal(options.shell, false);
  assert.ok(args.includes("-NoProfile"));
  assert.ok(args.includes("-NonInteractive"));
  assert.ok(!args.at(-1).includes("Add-Type -AssemblyName"));
  assert.match(options.env.PSModulePath, /WindowsPowerShell\\v1\.0\\Modules$/i);
  assert.equal(options.env.OPENAI_API_KEY, undefined);
  assert.equal(options.env.OPENSKY_CUSTOM_API_KEY, undefined);
  assert.ok(!args.join(" ").includes(control.name));
  assert.deepEqual(child.lines, [
    JSON.stringify({ id: 1, kind: "snapshot", self: process.pid }),
  ]);
  child.view({
    window,
    title: "Window title",
    controls: [
      { ...control, value: "private", help: "unneeded" },
      { ...control, role: "edit" },
      { ...control, name: "Password" },
      { ...control, name: "token: 123456" },
      { ...control, name: "person@example.com" },
      { ...control, name: "A".repeat(80) },
      { ...control, width: 0 },
      { ...control, x: "0" },
      { ...control, id: "" },
    ],
  });
  assert.deepEqual(await result, snapshot);
  // It stays for the next request.
  assert.equal(child.killed, undefined);
  child.adapter.close();
  assert.equal(child.killed, true);
});

test("Windows compares the entire control before acknowledging a press", async () => {
  for (const method of ["matches", "press"]) {
    const child = bridge();
    const result = child.adapter[method]({
      ...target,
      check: async () => true,
    });
    assert.deepEqual(child.asked, [
      { id: 1, kind: method, self: process.pid, window, x: -229, y: 68 },
    ]);
    assert.ok(!child.command.args.join(" ").includes(control.name));
    child.view(snapshot);
    if (method === "press") {
      assert.equal(child.lines.length, 1);
      await turn();
      assert.deepEqual(child.asked.slice(1), [{ id: 1, kind: "invoke" }]);
      child.pressed(true);
    } else assert.equal(child.lines.length, 1);
    assert.equal(await result, true);
    child.adapter.close();
  }
});

test("Windows rejects stale, missing and ambiguous hits before invoking", async () => {
  for (const response of [
    { ...snapshot, window: "f".repeat(64) },
    { window, controls: [] },
    { window, controls: [control, control] },
    ...[
      { id: "c".repeat(64) },
      { role: "link" },
      { name: "Save" },
      { x: 0 },
      { y: 0 },
      { width: 2 },
      { height: 2 },
    ].map((change) => ({ window, controls: [{ ...control, ...change }] })),
  ]) {
    const child = bridge();
    const result = child.adapter.press(target);
    child.view(response);
    assert.equal(await result, false);
    // The helper hears that nothing is to be pressed, and it never was.
    assert.deepEqual(child.asked.slice(1), [{ id: 1, kind: "skip" }]);
  }
  // The helper itself found nothing, or the window changed: no more lines.
  const child = bridge();
  const result = child.adapter.press(target);
  child.view(null);
  assert.equal(await result, false);
  assert.equal(child.lines.length, 1);
});

test("Windows never presses non-buttons or retries an uncertain invocation", async () => {
  for (const role of [
    "link",
    "tab",
    "menuitem",
    "radio",
    "switch",
    "checkbox",
    "edit",
  ]) {
    const child = bridge();
    assert.equal(
      await child.adapter.press({ window, control: { ...control, role } }),
      false,
    );
    assert.equal(child.command, undefined);
  }
  for (const ending of [
    (child) => child.pressed(false),
    (child) => child.pressed("true"),
    (child) => child.close(1),
    (child) => child.close(0),
    (child) => child.send({ id: 1, view: snapshot }),
  ]) {
    const child = bridge();
    const result = child.adapter.press(target);
    child.view(snapshot);
    await turn();
    ending(child);
    assert.equal(await result, false);
    assert.deepEqual(child.asked.slice(1), [{ id: 1, kind: "invoke" }]);
    // Nothing is sent again, and no other helper is started to try again.
    await turn();
    assert.equal(child.children.length, 1);
    assert.equal(child.lines.length, 2);
  }
});

test("Windows suppresses malformed, oversized and duplicate snapshots", async () => {
  for (const payload of [
    "no JSON",
    "x".repeat(98_305),
    JSON.stringify({ id: 1, view: { window, controls: [control, control] } }),
    JSON.stringify({ id: 1, view: { window, controls: Array(97).fill(null) } }),
    JSON.stringify({ id: 1, view: { window, controls: [control] }, more: 1 }),
  ]) {
    const child = bridge();
    const result = child.adapter.snapshot();
    child.started();
    child.stdout.write(payload + "\n");
    assert.equal(await result, null);
  }
});

test("Windows kills a cancelled press and ignores late data", async () => {
  const child = bridge();
  const controller = new AbortController();
  const result = child.adapter.press({ ...target, signal: controller.signal });
  controller.abort();
  child.view(snapshot);
  assert.equal(await result, false);
  assert.equal(child.killed, true);
  assert.equal(child.lines.length, 1);
  const fresh = bridge();
  assert.equal(
    await fresh.adapter.snapshot({ signal: controller.signal }),
    null,
  );
  assert.equal(fresh.command, undefined);
});

test("Windows bounds unresponsive helpers and doesn't take silence for a no", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  for (const [method, answer] of [
    ["snapshot", null],
    ["matches", "late"],
    ["press", "unsent"],
  ]) {
    // Still starting. That says nothing about the control, and it may keep
    // starting for the next request, but not for ever.
    const child = bridge();
    const result = child.adapter[method](target);
    t.mock.timers.tick(1999);
    assert.equal(await result, answer);
    assert.equal(child.killed, undefined);
    assert.equal(child.lines.length, 1);
    t.mock.timers.tick(30_000);
    assert.equal(child.killed, true);
    // PowerShell that can't be started says nothing about the button either.
    const broken = bridge();
    const failed = broken.adapter[method](target);
    broken.emit("error", Error("spawn"));
    assert.equal(await failed, answer);
    // It started in time and the app hasn't answered since. That isn't a slow
    // computer, and the button may be gone. A stuck helper goes.
    const stuck = bridge();
    const silent = stuck.adapter[method](target);
    stuck.started();
    await turn();
    t.mock.timers.tick(1999);
    assert.equal(await silent, method === "snapshot" ? null : false);
    assert.equal(stuck.killed, true);
    // It started with too little time left to tell.
    const slow = bridge();
    const tardy = slow.adapter[method](target);
    t.mock.timers.tick(1500);
    slow.stdout.write('{"rea');
    slow.stdout.write('dy":true}\r\n');
    slow.send({ id: 1, started: true });
    await turn();
    t.mock.timers.tick(499);
    assert.equal(await tardy, answer);
    // The answer still counts after it said that it's ready.
    if (method === "press") continue;
    const fine = bridge();
    const good = fine.adapter[method](target);
    fine.view(snapshot);
    assert.deepEqual(await good, method === "snapshot" ? snapshot : true);
  }
  // An answer with too little time left to hear how the press went: don't
  // press, and say so.
  const tight = bridge({ timeout: 300 });
  const pressed = tight.adapter.press(target);
  tight.view(snapshot);
  await turn();
  assert.equal(await pressed, "unsent");
  assert.deepEqual(tight.asked.slice(1), [{ id: 1, kind: "skip" }]);
  // Once the press may have gone out, or while somebody is taking over, silence
  // is never an invitation to click again.
  for (const check of [async () => true, () => new Promise(() => {})]) {
    const child = bridge();
    const result = child.adapter.press({ ...target, check });
    child.view(snapshot);
    await turn();
    t.mock.timers.tick(1999);
    assert.equal(await result, false);
    assert.ok(!child.asked.slice(2).some((line) => line.kind === "invoke"));
  }
});

// Send real newline-delimited requests that the helper must refuse, and one
// that asks about a window that can't be in front. That exercises the
// compiler, the checks on both sides and both directions of the pipe even on
// a runner with no active foreground window. Nothing is pressed.
test(
  "Windows compiles the fixed UIA script and refuses odd requests",
  { skip: process.platform !== "win32" },
  async () => {
    const child = bridge();
    const pending = child.adapter.snapshot();
    child.adapter.close();
    await pending;
    const { file, args, options } = child.command;
    const self = process.pid;
    const odd = [
      { id: 1, kind: "run", self },
      { id: 2, kind: "snapshot", self, path: "C:\\Windows" },
      { id: 3, kind: "invoke" },
      { id: 4, kind: "matches", self, window: "zz", x: 0, y: 0 },
      { id: 5, kind: "press", self, window, x: 1.5, y: 0 },
      { id: 6, kind: ["snapshot"], self },
      { id: 7, kind: "SNAPSHOT", self },
      { id: 8, kind: "snapshot", self: "1" },
      { id: 10, kind: "snapshot", self, wide: false },
      { id: 11, kind: "snapshot", self, wide: "true" },
      { id: 12, kind: "snapshot", self, wide: 1 },
      { id: 13, kind: "matches", self, window, x: 0, y: 0, wide: true },
      { id: 14, kind: "field" },
      { id: 15, kind: "field", self, window },
      { id: 16, kind: "field", self: 0 },
      { id: 17, kind: "Field", self },
      { id: 18, kind: "field", self, value: false },
      { id: 19, kind: "field", self, value: "true" },
      { id: 20, kind: "field", self, value: 1 },
      { id: 21, kind: "field", self, value: null },
      { id: 22, kind: "snapshot", self, value: true },
      { id: 23, kind: "field", self, value: true, wide: true },
      { id: 24, kind: "field", value: true },
    ];
    const asked = { id: 9, kind: "matches", self, window, x: 0, y: 0 };
    const input = [...odd.map((line) => JSON.stringify(line)), "[1]", "x"]
      .concat(JSON.stringify(asked))
      .join("\n");
    const started = performance.now();
    const result = spawnSync(file, args, {
      ...options,
      stdio: "pipe",
      input: input + "\n",
      encoding: "utf8",
      timeout: 30_000,
    });
    timing("compile", since(started));
    assert.equal(
      result.status,
      0,
      [result.error?.code, result.stderr, result.stdout]
        .filter(Boolean)
        .join("\n"),
    );
    assert.deepEqual(result.stdout.trim().split(/\r?\n/).map(JSON.parse), [
      { ready: true },
      ...odd.map(({ id }) => ({ id, error: true })),
      { id: 0, error: true },
      { id: 0, error: true },
      { id: 9, started: true },
      // No window has this token, so nothing is looked at more closely.
      { id: 9, view: null },
    ]);
  },
);

test("Windows checks for takeover after startup and before invocation", async () => {
  const child = bridge();
  let checks = 0;
  const result = child.adapter.press({
    ...target,
    async check() {
      checks++;
      throw Error("User moved the pointer");
    },
  });
  assert.equal(checks, 0);
  child.view(snapshot);
  assert.equal(await result, false);
  assert.equal(checks, 1);
  assert.deepEqual(child.asked.slice(1), [{ id: 1, kind: "skip" }]);
});

test("Windows cannot proceed after cancellation during an async check", async () => {
  const child = bridge();
  const controller = new AbortController();
  const { promise, resolve } = Promise.withResolvers();
  const result = child.adapter.press({
    ...target,
    signal: controller.signal,
    check: () => promise,
  });
  child.view(snapshot);
  assert.equal(child.lines.length, 1);
  controller.abort();
  resolve(true);
  assert.equal(await result, false);
  await turn();
  assert.equal(child.lines.length, 1);
  assert.equal(child.killed, true);
});

test("Windows answers many requests from one helper", async () => {
  const child = bridge();
  const first = child.adapter.snapshot();
  child.view(snapshot);
  assert.deepEqual(await first, snapshot);
  const same = child.adapter.matches(target);
  child.view(snapshot);
  assert.equal(await same, true);
  const press = child.adapter.press(target);
  child.view(snapshot);
  await turn();
  child.pressed(true);
  assert.equal(await press, true);
  const again = child.adapter.snapshot();
  child.view({ window, controls: [] });
  assert.deepEqual(await again, { window, controls: [] });
  assert.equal(child.children.length, 1);
  assert.deepEqual(
    child.asked.map(({ id, kind }) => [id, kind]),
    [
      [1, "snapshot"],
      [2, "matches"],
      [3, "press"],
      [3, "invoke"],
      [4, "snapshot"],
    ],
  );
  // It said it was ready once, and only once.
  const late = child.adapter.snapshot();
  child.send({ ready: true });
  assert.equal(await late, null);
  assert.equal(child.killed, true);
});

test("Windows only ever sends the fixed kinds of request", async () => {
  const self = process.pid;
  const good = [
    { id: 1, kind: "snapshot", self },
    { id: 2, kind: "matches", self, window, x: -5, y: 6 },
    { id: 3, kind: "press", self, window, x: 0, y: 0 },
    { id: 4, kind: "invoke" },
    { id: 5, kind: "skip" },
  ];
  for (const request of good)
    assert.equal(requestLine(request), JSON.stringify(request) + "\n");
  for (const request of [
    null,
    [],
    "snapshot",
    { id: 1, kind: "run", self },
    { id: 1, kind: "toString", self },
    { id: 1, kind: ["snapshot"], self },
    { id: 1, kind: "snapshot", self, script: "Get-Process" },
    { id: 1, kind: "snapshot" },
    { id: 0, kind: "snapshot", self },
    { id: 1.5, kind: "snapshot", self },
    { id: 2 ** 31, kind: "snapshot", self },
    { id: "1", kind: "snapshot", self },
    { id: 1, kind: "snapshot", self: -1 },
    { id: 1, kind: "invoke", self },
    { id: 1, kind: "matches", self, window: "A".repeat(64), x: 0, y: 0 },
    { id: 1, kind: "matches", self, window, x: 0 },
    { id: 1, kind: "matches", self, window, x: 0.5, y: 0 },
    { id: 1, kind: "press", self, window, x: 1_000_001, y: 0 },
    { id: 1, kind: "press", self, window, x: 0, y: "0" },
  ])
    assert.equal(requestLine(request), null, JSON.stringify(request));
  // A control far outside any screen is never asked about.
  const child = bridge();
  const far = { ...control, x: 999_999, width: 999_999 };
  assert.equal(await child.adapter.matches({ window, control: far }), false);
  assert.equal(child.lines.length, 0);
});

test("Windows asks for the wider map only when told to, and checks every row", async () => {
  const self = process.pid;
  const wide = { id: 1, kind: "snapshot", self, wide: true };
  assert.equal(requestLine(wide), JSON.stringify(wide) + "\n");
  for (const request of [
    { ...wide, wide: false },
    { ...wide, wide: "true" },
    { ...wide, wide: 1 },
    { ...wide, wide: null },
    { id: 1, kind: "matches", self, window, x: 0, y: 0, wide: true },
    { id: 1, kind: "invoke", wide: true },
    { id: 1, kind: "snapshot", wide: true },
  ])
    assert.equal(requestLine(request), null, JSON.stringify(request));
  // Without `wide`, the request and the answer are as they always were.
  const plain = bridge();
  const before = plain.adapter.snapshot({ wide: "yes" });
  assert.deepEqual(plain.asked, [{ id: 1, kind: "snapshot", self }]);
  plain.view({
    window,
    hasTitle: true,
    controls: [
      { ...control, enabled: false },
      { ...control, role: "edit", id: "c".repeat(64), enabled: true },
    ],
  });
  assert.deepEqual(await before, snapshot);
  const desk = bridge();
  const result = desk.adapter.snapshot({ wide: true });
  assert.deepEqual(desk.asked, [wide]);
  const row = (role, change = {}) => ({
    ...control,
    id: "c".repeat(64),
    role,
    name: "Label",
    enabled: true,
    ...change,
  });
  const good = [
    { ...control, enabled: false },
    row("edit", { name: "" }),
    row("combobox", { id: "d".repeat(64) }),
    row("list", { id: "e".repeat(64), name: "" }),
    row("listitem", { id: "f".repeat(64) }),
    row("scroll", { id: "1".repeat(64), name: "" }),
  ];
  desk.view({
    window,
    hasTitle: true,
    title: "Window title",
    controls: [
      ...good.map((c) => ({ ...c, value: "private", text: "private" })),
      row("password", { id: "2".repeat(64) }),
      row("document", { id: "3".repeat(64) }),
      row("edit", { id: "4".repeat(64), enabled: "true" }),
      row("edit", { id: "5".repeat(64), enabled: undefined }),
      row("edit", { id: "6".repeat(64), name: "person@example.com" }),
      row("edit", { id: "7".repeat(64), name: 1 }),
      row("button", { id: "8".repeat(64), name: "" }),
      row("list", { id: "9".repeat(64), width: 0 }),
      row("list", { id: "zz" }),
    ],
  });
  const seen = await result;
  assert.deepEqual(seen, { window, hasTitle: true, controls: good });
  assert.doesNotMatch(JSON.stringify(seen), /private|Window title/);
  // Not one of them can be pressed or matched.
  for (const c of good.slice(1)) {
    assert.equal(await desk.adapter.press({ window, control: c }), false);
    assert.equal(await desk.adapter.matches({ window, control: c }), false);
  }
  assert.equal(desk.lines.length, 1);
  // An odd whole answer is no answer.
  for (const view of [
    { window, controls: [] },
    { window, hasTitle: "yes", controls: [] },
    { window, hasTitle: true, controls: Array(97).fill(null) },
    { window, hasTitle: true, controls: [good[1], good[1]] },
    { window: "x", hasTitle: true, controls: [] },
  ]) {
    const odd = bridge();
    const asked = odd.adapter.snapshot({ wide: true });
    odd.view(view);
    assert.equal(await asked, null, JSON.stringify(view));
  }
});

// The helper itself can't run here, so its fixed C# is read instead. The
// wider map's own kinds (text fields, combo boxes, lists, list items, areas
// that scroll) take a name only from the element that labels them: their own
// Name is often their text, such as a file name or a mail subject.
test("Windows never reads a list's, an item's or a field's own name for the wider map", () => {
  const source = readFileSync(
    require.resolve("../app/controls/windows"),
    "utf8",
  );
  const script = source.slice(0, source.indexOf("\n`;\n"));
  const body = (start, end) => {
    const from = script.indexOf(start);
    const to = script.indexOf(end, from);
    assert.ok(from > 0 && to > from, start);
    return script.slice(from, to);
  };
  const read = body("KindInfo ReadKind(", "KindInfo Row(");
  assert.doesNotMatch(read, /\.Name\b|ValuePattern|TextPattern|Selection/);
  assert.match(read, /string name = Label\(element\);/);
  // Label() reads only the labelling element's Name.
  const label = body("static string Label(", "bool Within(");
  assert.deepEqual(
    [...label.matchAll(/([\w.]+)\.Name\b/g)].map((m) => m[1]),
    ["label.Current"],
  );
  // The whole walk asks for an element's own Name in one place only: Read(),
  // which only the plain map's kinds (buttons and their like) reach.
  const walk = body("public void WalkAll()", "// The focused element");
  assert.deepEqual(
    [...walk.matchAll(/([\w.]+)\.Name\b/g)].map((m) => m[1]),
    ["label.Current"],
  );
  assert.match(
    body("KindInfo Row(", "void VisitAll("),
    /if \(Role\(element\.Cached\.ControlType\) != null\) \{\s+var row = Read\(element\);/,
  );
});

const field = {
  id: "c".repeat(64),
  kind: "edit",
  enabled: true,
  password: false,
  value: "Dear team,\nthanks",
  scroll: { v: 25, h: null },
};
// What the helper answers when it wasn't asked for the value.
const fact = { ...field, value: null };

test("Windows asks only for the focused field's facts, checked on both sides", async () => {
  const self = process.pid;
  const asked = { id: 1, kind: "field", self };
  assert.equal(requestLine(asked), JSON.stringify(asked) + "\n");
  for (const request of [
    { id: 1, kind: "field" },
    { id: 1, kind: "field", self, window },
    { id: 1, kind: "field", self, wide: true },
    { id: 1, kind: "field", self: "1" },
    { id: 1, kind: "field", self, value: "x" },
    { id: 1, kind: "field", self, value: false },
    { id: 1, kind: "field", self, value: "true" },
    { id: 1, kind: "field", self, value: 1 },
    { id: 1, kind: "field", self, value: null },
    { id: 1, kind: "field", value: true },
    { id: 1, kind: "field", self, value: true, wide: true },
    { id: 1, kind: "snapshot", self, value: true },
    { id: 1, kind: "matches", self, window, x: 0, y: 0, value: true },
    { id: 1, kind: ["field"], self, value: true },
    { id: 1, kind: ["snapshot"], self, wide: true },
  ])
    assert.equal(requestLine(request), null, JSON.stringify(request));
  const valued = { ...asked, value: true };
  assert.equal(requestLine(valued), JSON.stringify(valued) + "\n");
  const desk = bridge();
  const result = desk.adapter.field({ value: true });
  // The adapter's field() never asks for the value, whatever it's told.
  assert.deepEqual(desk.asked, [asked]);
  desk.view({ window, field: { ...fact, name: "private", title: "private" } });
  // The adapter itself never hands the value out.
  const seen = await result;
  assert.deepEqual(seen, {
    window,
    field: {
      id: field.id,
      kind: "edit",
      enabled: true,
      password: false,
      scroll: { v: 25, h: null },
    },
  });
  assert.doesNotMatch(JSON.stringify(seen), /Dear|private/);
  // A value nobody asked for makes the answer odd, so unknown.
  const unasked = desk.adapter.field();
  desk.view({ window, field });
  assert.equal(await unasked, null);
  // Focus elsewhere: a window and no field.
  const none = desk.adapter.field();
  desk.view({ window, field: null });
  assert.deepEqual(await none, { window, field: null });
  // Nothing in front, or nothing the helper could look at.
  const empty = desk.adapter.field();
  desk.view(null);
  assert.equal(await empty, null);
  assert.equal(desk.children.length, 1);
  desk.adapter.close();
});

test("Windows hands a field's value only to the verifier, and only for a readable text field", async () => {
  const cases = [
    [field, "Dear team,\nthanks"],
    [{ ...field, kind: "document", value: "" }, ""],
    // A password box's value is never passed on, whatever the helper says.
    [{ ...field, password: true }, null],
    [{ ...field, password: true, value: null }, null],
    // Not a text field: no value.
    [{ ...field, kind: "button" }, null],
    [{ ...field, kind: "combobox" }, null],
    [{ ...field, kind: "other" }, null],
    // Too long to be the whole text: unknown, never cut.
    [{ ...field, value: "x".repeat(20_001) }, null],
    [{ ...field, value: "<".repeat(20_000) }, "<".repeat(20_000)],
    [{ ...field, value: null }, null],
  ];
  for (const [reply, expected] of cases) {
    const desk = bridge();
    const read = facts(desk.adapter);
    const value = read.fieldValue();
    // Only this request asks for the value.
    assert.deepEqual(desk.asked, [
      { id: 1, kind: "field", self: process.pid, value: true },
    ]);
    // As ConvertTo-Json may escape it: each "<" as six characters.
    desk.hello();
    desk.send({ id: desk.id, started: true });
    const line = JSON.stringify({
      id: desk.id,
      view: { window, field: reply },
    });
    desk.stdout.write(line.replace(/</g, "\\u003c") + "\r\n");
    assert.equal(await value, expected, reply.kind);
    assert.equal(desk.killed, undefined);
  }
});

test("Windows treats an odd field answer as unknown", async () => {
  for (const reply of [
    { window: "x", field },
    { window, field: { ...field, id: "zz" } },
    { window, field: { ...field, kind: "password" } },
    { window, field: { ...field, enabled: "true" } },
    { window, field: { ...field, password: undefined } },
    { window, field: { ...field, value: 5 } },
    { window, field: { ...field, scroll: { v: 101, h: null } } },
    { window, field: { ...field, scroll: { v: -1, h: null } } },
    { window, field: { ...field, scroll: { v: "1", h: null } } },
    { window, field: { ...field, scroll: null } },
    { window, field: [field] },
    { window },
  ]) {
    const desk = bridge();
    const read = facts(desk.adapter);
    const asked = read.fieldValue();
    desk.view(reply);
    assert.equal(await asked, null, JSON.stringify(reply));
    const again = desk.adapter.field();
    desk.view(reply);
    assert.equal(await again, null, JSON.stringify(reply));
  }
  // Longer than any value could be, escaped: the helper goes.
  const desk = bridge();
  const huge = facts(desk.adapter).fieldValue();
  desk.started();
  desk.stdout.write("x".repeat(192 * 1024 + 1));
  assert.equal(await huge, null);
  assert.equal(desk.killed, true);
  // A request for a value may take a long line, up to that limit.
  const roomy = bridge();
  const fits = facts(roomy.adapter).fieldValue();
  roomy.started();
  roomy.stdout.write("x".repeat(96 * 1024 + 1));
  await turn();
  assert.equal(roomy.killed, undefined);
  roomy.adapter.close();
  assert.equal(await fits, null);
  // A snapshot and a field request with no value keep the smaller limit.
  for (const ask of [(a) => a.snapshot(), (a) => a.field()]) {
    const small = bridge();
    const shot = ask(small.adapter);
    small.started();
    small.stdout.write("x".repeat(96 * 1024 + 1));
    assert.equal(await shot, null);
    assert.equal(small.killed, true);
  }
});

test("Windows field facts ignore stale answers, time out and can be cancelled", async (t) => {
  const desk = bridge();
  const controller = new AbortController();
  const old = desk.adapter.field({ signal: controller.signal });
  desk.started();
  controller.abort();
  assert.equal(await old, null);
  const read = facts(desk.adapter);
  const next = read.fieldValue();
  // The answer to the request given up on is never taken for this one.
  desk.send({ id: 1, view: { window, field: { ...field, value: "old" } } });
  desk.send({ id: 2, started: true });
  desk.send({ id: 2, view: { window, field } });
  assert.equal(await next, field.value);
  assert.equal(desk.children.length, 1);
  assert.equal(await desk.adapter.field({ signal: AbortSignal.abort() }), null);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const slow = bridge();
  const silent = slow.adapter.field();
  slow.started();
  await turn();
  t.mock.timers.tick(1850);
  assert.equal(await silent, null);
  assert.equal(slow.killed, true);
});

test("Windows pairs the field identity with the value even if focus moves", async () => {
  const desk = bridge();
  const read = facts(desk.adapter);
  const value = read.fieldValue();
  desk.view({ window, field });
  assert.equal(await value, field.value);
  const id = read.fieldId();
  assert.equal(desk.asked.length, 1);
  assert.equal(await id, field.id);
  const next = read.fieldId();
  desk.view({ window, field: null });
  assert.equal(await next, null);
});

test("Windows gives the verifier its facts from the field answer", async () => {
  const answer = async (reply, ask) => {
    const desk = bridge();
    const asked = ask(facts(desk.adapter));
    // Only fieldValue() asks for the value.
    const valued = ask === value;
    assert.deepEqual(desk.asked, [
      {
        id: 1,
        kind: "field",
        self: process.pid,
        ...(valued && { value: true }),
      },
    ]);
    desk.view(reply);
    return asked;
  };
  const value = (f) => f.fieldValue();
  const front = { window, field: fact };
  assert.equal(await answer(front, (f) => f.frontWindow()), window);
  assert.equal(await answer(front, (f) => f.fieldId()), field.id);
  assert.equal(await answer(front, (f) => f.scrollPosition()), 25);
  assert.equal(await answer({ window, field }, value), field.value);
  // The other facts never take a value, even one the helper sent.
  assert.equal(await answer({ window, field }, (f) => f.fieldId()), null);
  const both = { ...fact, scroll: { v: 10, h: 40 } };
  assert.deepEqual(
    await answer({ window, field: both }, (f) => f.scrollPosition()),
    { x: 40, y: 10 },
  );
  const across = { ...fact, scroll: { v: null, h: 40 } };
  assert.deepEqual(
    await answer({ window, field: across }, (f) => f.scrollPosition()),
    { x: 40, y: 0 },
  );
  const still = { ...fact, scroll: { v: null, h: null } };
  assert.equal(
    await answer({ window, field: still }, (f) => f.scrollPosition()),
    null,
  );
  const away = { window, field: null };
  assert.equal(await answer(away, (f) => f.frontWindow()), window);
  assert.equal(await answer(away, (f) => f.fieldId()), null);
  assert.equal(await answer(away, value), null);
  assert.equal(await answer(null, (f) => f.frontWindow()), null);
  // Another adapter, such as a test's fake, never gives a value.
  const fake = facts({ field: async () => ({ window, field }) });
  assert.equal(await fake.fieldValue(), null);
  assert.equal(await fake.fieldId(), field.id);
  assert.equal(
    await facts({
      field: () => {
        throw Error("x");
      },
    }).fieldId(),
    null,
  );
  assert.equal(await facts(null).frontWindow(), null);
  // The module's own adapter works the same way.
  assert.equal(typeof facts().fieldValue, "function");
});

test("Windows passes a field's value on from one function only", () => {
  const source = readFileSync(
    require.resolve("../app/controls/windows"),
    "utf8",
  );
  // The Node side, after the helper's fixed script.
  const code = source.slice(source.indexOf("\n`;\n"));
  assert.ok(code.length > 1000);
  const body = (name) => {
    const start = code.indexOf(name);
    assert.notEqual(start, -1, name);
    return [start, code.indexOf("\n}\n", start)];
  };
  const within = ([from, to], at) => at > from && at < to;
  const all = (pattern) => [...code.matchAll(pattern)].map((m) => m.index);
  // The value is taken from the helper's answer only inside fieldData().
  const parse = body("function fieldData(");
  assert.ok(all(/\bfield\.value\b/g).length > 0);
  for (const at of all(/\bfield\.value\b|\.value\b/g))
    assert.ok(within(parse, at), code.slice(at - 40, at + 20));
  // It's kept apart as `typed`, and read back only in fieldValue().
  const reads = all(/\.typed\b/g);
  assert.equal(reads.length, 1);
  const start = code.indexOf("async fieldValue()");
  assert.ok(reads[0] > start && reads[0] < code.indexOf("\n    },", start));
  // Only fieldValue() asks the reader that keeps it.
  const asks = all(/readers\.get\(/g);
  assert.equal(asks.length, 2);
  assert.ok(asks[0] > start && asks[0] < reads[0]);
  assert.match(
    code.slice(asks[1] - 40),
    /^[^\n]*readers\.set\(module\.exports, readers\.get\(shared\)\);/m,
  );
  // Nothing on this side writes anything anywhere.
  assert.doesNotMatch(
    code,
    /console\.|process\.std(?:out|err)|writeFile|appendFile/,
  );
});

test("Windows ignores an answer to a request it gave up on", async () => {
  const child = bridge();
  const controller = new AbortController();
  const old = child.adapter.matches({ ...target, signal: controller.signal });
  child.started();
  controller.abort();
  assert.equal(await old, false);
  // A cancelled look doesn't end the helper. It finishes and is ignored.
  assert.equal(child.killed, undefined);
  const next = child.adapter.matches(target);
  assert.equal(child.asked[1].id, 2);
  child.send({ id: 1, view: snapshot });
  child.send({ id: 2, started: true });
  child.send({ id: 2, view: { ...snapshot, window: "e".repeat(64) } });
  assert.equal(await next, false);
  const third = child.adapter.snapshot();
  child.send({ id: 2, view: snapshot });
  child.send({ id: 3, started: true });
  child.send({ id: 3, view: { window, controls: [] } });
  assert.deepEqual(await third, { window, controls: [] });
  assert.equal(child.children.length, 1);
  // A refused request is a no, and the helper stays.
  const refused = child.adapter.snapshot();
  child.send({ id: 4, error: true });
  assert.equal(await refused, null);
  assert.equal(child.killed, undefined);
  // One request at a time. Another while one is out is a no, unsent.
  const busy = child.adapter.snapshot();
  assert.equal(await child.adapter.matches(target), false);
  assert.equal(child.lines.length, 5);
  child.view(null);
  assert.equal(await busy, null);
});

test("Windows starts a broken helper again once, then stops trying", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const child = bridge();
  const first = child.adapter.matches(target);
  child.started();
  t.mock.timers.tick(1850);
  assert.equal(await first, false);
  assert.equal(child.children[0].killed, true);
  const second = child.adapter.matches(target);
  assert.equal(child.children.length, 2);
  child.started();
  t.mock.timers.tick(1850);
  assert.equal(await second, false);
  assert.equal(child.children[1].killed, true);
  // The second failure is reported and nothing starts again, however often
  // it is asked.
  for (let i = 0; i < 5; i++) {
    assert.equal(await child.adapter.matches(target), false);
    assert.equal(await child.adapter.press(target), false);
    assert.equal(await child.adapter.snapshot(), null);
  }
  assert.equal(child.children.length, 2);
  // Ending the request starts afresh next time.
  child.adapter.close();
  const fresh = child.adapter.snapshot();
  assert.equal(child.children.length, 3);
  child.view(snapshot);
  assert.deepEqual(await fresh, snapshot);
});

test("Windows fails as before where the helper can't run", async () => {
  // Such as Constrained Language Mode: PowerShell starts and stops at Add-Type.
  const blocked = bridge();
  for (let i = 0; i < 4; i++) {
    const asked = blocked.adapter.press(target);
    blocked.close(1);
    assert.equal(await asked, false);
  }
  assert.equal(blocked.children.length, 2);
  assert.equal(await blocked.adapter.matches(target), false);
  assert.equal(await blocked.adapter.snapshot(), null);
  // No PowerShell at all: nothing is known about the button.
  const missing = bridge();
  for (const [method, answer] of [
    ["press", "unsent"],
    ["matches", "late"],
    ["snapshot", null],
    ["press", "unsent"],
  ]) {
    const asked = missing.adapter[method](target);
    missing.emit("error", Error("ENOENT"));
    missing.close(-4058);
    assert.equal(await asked, answer);
  }
  assert.equal(missing.children.length, 2);
  // Starting can also fail at once.
  const thrown = createAdapter(() => {
    throw Error("EPERM");
  });
  assert.equal(await thrown.press(target), false);
  assert.equal(await thrown.snapshot(), null);
});

test("Windows ends the helper after a minute without work", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const child = bridge();
  const first = child.adapter.snapshot();
  child.view(snapshot);
  await first;
  t.mock.timers.tick(59_999);
  assert.equal(child.killed, undefined);
  const busy = child.adapter.snapshot();
  // Not while it's working.
  t.mock.timers.tick(1000);
  child.view(snapshot);
  await busy;
  t.mock.timers.tick(59_999);
  assert.equal(child.killed, undefined);
  t.mock.timers.tick(1);
  assert.equal(child.killed, true);
  // The next request starts another, and that isn't counted as a failure.
  for (let i = 0; i < 3; i++) {
    const next = child.adapter.snapshot();
    assert.equal(child.children.length, i + 2);
    child.view(snapshot);
    assert.deepEqual(await next, snapshot);
    t.mock.timers.tick(60_000);
  }
});

test("Windows kills the helper on close, even mid-request", async () => {
  const child = bridge();
  const { promise, resolve } = Promise.withResolvers();
  const pending = child.adapter.press({ ...target, check: () => promise });
  child.view(snapshot);
  await turn();
  child.adapter.close();
  resolve(true);
  assert.equal(await pending, false);
  assert.equal(child.killed, true);
  await turn();
  assert.equal(child.lines.length, 1);
  // Closing twice, or with nothing running, is fine.
  child.adapter.close();
  bridge().adapter.close();
});

// The helper that says where keys go. It stays ready between questions.
function keys(idle) {
  const children = [];
  const adapter = createKeys((file, args, options) => {
    const child = new EventEmitter();
    Object.assign(child, { exitCode: null, file, args, options, asked: [] });
    child.stdin = new PassThrough();
    child.stdout = new PassThrough();
    child.stdin.on("data", (chunk) =>
      child.asked.push(...chunk.toString().trim().split("\n").map(JSON.parse)),
    );
    child.kill = () => {
      child.killed = true;
    };
    child.answer = (focus, id = child.asked.at(-1).id) =>
      child.stdout.write(JSON.stringify({ id, focus }) + "\r\n");
    children.push(child);
    return child;
  }, idle);
  return { adapter, children };
}
const focus = {
  window,
  frame: { x: 0, y: 0, width: 900, height: 700 },
  field: { id: "c".repeat(64), x: 10, y: 20, width: 300, height: 30 },
};

test("Windows says which control gets the keys from one helper", async () => {
  const { adapter, children } = keys();
  adapter.warm();
  await turn();
  const [child] = children;
  assert.equal(child.options.env.OPENAI_API_KEY, undefined);
  // Getting ready reads nothing about any window.
  assert.deepEqual(child.asked, [{ follow: true, id: 1 }]);
  // Until then the answer is unknown, and nobody waits for it.
  assert.equal(await adapter.focus(), null);
  assert.equal(child.asked.length, 1);
  child.answer(null);
  await turn();
  const first = adapter.focus();
  await turn();
  assert.deepEqual(child.asked[1], { self: process.pid, follow: true, id: 2 });
  child.answer({
    ...focus,
    title: "private",
    field: { ...focus.field, name: "private" },
  });
  assert.deepEqual(await first, focus);
  const second = adapter.focus();
  await turn();
  child.answer({ ...focus, field: null });
  assert.deepEqual(await second, { ...focus, field: null });
  assert.equal(children.length, 1);
  adapter.dispose();
  assert.equal(child.killed, true);
});

async function ready(desk) {
  desk.adapter.warm();
  await turn();
  desk.children.at(-1).answer(null);
  await turn();
  return desk;
}

test("Windows treats an odd answer about the keys as unknown", async () => {
  const { adapter, children } = await ready(keys());
  for (const [answer, expected] of [
    [null, null],
    [{ ...focus, window: "x" }, null],
    [
      { ...focus, field: { ...focus.field, id: "" } },
      { ...focus, field: null },
    ],
    [
      { ...focus, field: { ...focus.field, width: 0 } },
      { ...focus, field: null },
    ],
    [
      { ...focus, field: { ...focus.field, x: "1" } },
      { ...focus, field: null },
    ],
    [
      { ...focus, frame: null },
      { ...focus, frame: null },
    ],
  ]) {
    const asked = adapter.focus();
    await turn();
    children[0].answer(answer);
    assert.deepEqual(await asked, expected);
  }
  adapter.dispose();
});

test("Windows never mixes up a late answer, and replaces a broken helper", async (t) => {
  const desk = await ready(keys());
  const { adapter, children } = desk;
  const controller = new AbortController();
  const late = adapter.focus({ signal: controller.signal });
  await turn();
  controller.abort();
  assert.equal(await late, null);
  const next = adapter.focus();
  await turn();
  children[0].answer({ ...focus, window: "d".repeat(64) }, 2);
  children[0].answer(focus, 3);
  assert.deepEqual(await next, focus);
  assert.equal(children.length, 1);
  const broken = adapter.focus();
  await turn();
  children[0].stdout.write("no JSON\n");
  assert.equal(await broken, null);
  assert.equal(children[0].killed, true);
  // The next question starts another one.
  assert.equal(await adapter.focus({ signal: AbortSignal.abort() }), null);
  assert.equal(children.length, 1);
  assert.equal(await adapter.focus(), null);
  await turn();
  children[1].answer(null);
  await turn();
  const gone = adapter.focus();
  await turn();
  children[1].exitCode = 1;
  children[1].emit("close", 1);
  assert.equal(await gone, null);
  // One that never answers is stuck. Starting may take much longer.
  t.mock.timers.enable({ apis: ["setTimeout"] });
  await adapter.focus();
  t.mock.timers.tick(29_999);
  assert.equal(children[2].killed, undefined);
  children[2].answer(null, children[2].asked[0]?.id ?? 5);
  await turn();
  const never = adapter.focus();
  t.mock.timers.tick(5000);
  assert.equal(await never, null);
  assert.equal(children[2].killed, true);
});

test("Windows ends the helper after a while without work", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { adapter, children } = keys(1000);
  adapter.warm();
  t.mock.timers.tick(999);
  assert.equal(children[0].killed, undefined);
  t.mock.timers.tick(1);
  assert.equal(children[0].killed, true);
});

// The real helper, with no question about the desktop.
test(
  "Windows keeps the real helper ready until its input closes",
  { skip: process.platform !== "win32" },
  async () => {
    const { adapter, children } = keys();
    adapter.warm();
    const { file, args, options } = children[0];
    adapter.dispose();
    const ask = [
      { follow: true, id: 1 },
      { follow: true, id: 2 },
    ];
    const result = spawnSync(file, args, {
      ...options,
      stdio: "pipe",
      input: ask.map((line) => JSON.stringify(line) + "\n").join(""),
      encoding: "utf8",
      timeout: 15_000,
    });
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(
      result.stdout.trim().split(/\r?\n/).map(JSON.parse),
      ask.map(({ id }) => ({ id, focus: null })),
    );
    const times = await timeLines(
      file,
      args,
      options,
      ask.map((line) => JSON.stringify(line) + "\n").join(""),
      2,
    );
    assert.deepEqual(
      times.map(({ line }) => JSON.parse(line)),
      ask.map(({ id }) => ({ id, focus: null })),
    );
    timing("focus-first", times[0].ms);
    timing("focus-second", times[1].ms - times[0].ms);
  },
);

// Real snapshots and a real match on the runner's desktop. Nothing is pressed.
// Whatever is in front decides what they find, so only the shape is checked.
test(
  "Windows times real snapshots and a match",
  { skip: process.platform !== "win32" },
  async () => {
    const adapter = createAdapter(spawn, { timeout: 30_000 });
    const shape = (value) =>
      value === null ||
      (/^[a-f0-9]{64}$/.test(value.window) && Array.isArray(value.controls));
    try {
      let started = performance.now();
      const first = await adapter.snapshot();
      timing("snapshot-first", since(started));
      started = performance.now();
      const second = await adapter.snapshot();
      timing("snapshot-second", since(started));
      assert.ok(shape(first), JSON.stringify(first));
      assert.ok(shape(second), JSON.stringify(second));
      const seen = second?.controls[0] ? second : first;
      const probe = seen?.controls[0]
        ? { window: seen.window, control: seen.controls[0] }
        : target;
      started = performance.now();
      const same = await adapter.matches(probe);
      timing("match", since(started));
      assert.ok([true, false, "late"].includes(same), String(same));
      // The wider map. Only how many of each kind it found is printed.
      started = performance.now();
      const wide = await adapter.snapshot({ wide: true });
      timing("snapshot-wide", since(started));
      assert.ok(
        wide === null ||
          (/^[a-f0-9]{64}$/.test(wide.window) &&
            typeof wide.hasTitle === "boolean" &&
            Array.isArray(wide.controls) &&
            wide.controls.every(
              (c) =>
                typeof c.enabled === "boolean" && typeof c.role === "string",
            )),
        "The wider map has an odd shape.",
      );
      const counts = {};
      for (const { role, enabled } of wide?.controls ?? [])
        counts[role + (enabled ? "" : "-disabled")] =
          (counts[role + (enabled ? "" : "-disabled")] ?? 0) + 1;
      console.log(
        `UIA kinds: ${wide === null ? "none" : JSON.stringify(counts)}`,
      );
      // The focused field. Only its shape is checked, and its value is never
      // printed.
      started = performance.now();
      const front = await adapter.field();
      timing("field", since(started));
      assert.ok(
        front === null ||
          (/^[a-f0-9]{64}$/.test(front.window) &&
            (front.field === null ||
              (/^[a-f0-9]{64}$/.test(front.field.id) &&
                typeof front.field.kind === "string" &&
                typeof front.field.enabled === "boolean" &&
                typeof front.field.password === "boolean" &&
                !("value" in front.field) &&
                [front.field.scroll.v, front.field.scroll.h].every(
                  (n) => n === null || (n >= 0 && n <= 100),
                )))),
        "The field facts have an odd shape.",
      );
      started = performance.now();
      const value = await facts(adapter).fieldValue();
      timing("field-value", since(started));
      assert.ok(value === null || typeof value === "string", typeof value);
      console.log(
        `UIA field: ${front === null ? "none" : front.field === null ? "no field" : front.field.kind}, value ${value === null ? "null" : "string"}`,
      );
    } finally {
      adapter.close?.();
    }
  },
);

// A small WinForms window with known, synthetic text: a text box, a password
// box, a combo box and a list. It tries to come to the front, focuses the
// text box and says {"focused":"text","front":…,"has":…} once focus has
// settled. A "secret" line on stdin moves focus to the password box and gets
// the same answer for it. Any other line, or stdin closing, closes it. Its
// window title and texts are synthetic; none of them is ever printed.
const formScript = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type -Namespace AetherTest -Name Front -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow(); [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);'
$out = [IO.StreamWriter]::new([Console]::OpenStandardOutput(), [Text.UTF8Encoding]::new($false))
$out.AutoFlush = $true
# A StreamReader reads stdin off the UI thread. Console.In would block it.
$in = [IO.StreamReader]::new([Console]::OpenStandardInput())
function Say($value) { $out.WriteLine((ConvertTo-Json -InputObject $value -Compress)) }
$form = [Windows.Forms.Form]::new()
$form.Text = 'Aether synthetic test form'
$form.TopMost = $true
$form.StartPosition = [Windows.Forms.FormStartPosition]::Manual
$form.Location = [Drawing.Point]::new(60, 60)
$form.ClientSize = [Drawing.Size]::new(460, 320)
function Place($control, [int]$top) {
  $control.Location = [Drawing.Point]::new(20, $top)
  $control.Width = 400
  $form.Controls.Add($control)
}
$text = [Windows.Forms.TextBox]::new()
$text.Text = '__TEXT__'
Place $text 20
$secret = [Windows.Forms.TextBox]::new()
$secret.UseSystemPasswordChar = $true
$secret.Text = '__SECRET__'
Place $secret 60
$combo = [Windows.Forms.ComboBox]::new()
$combo.DropDownStyle = [Windows.Forms.ComboBoxStyle]::DropDownList
$combo.Items.AddRange([object[]]@('Synthetic choice one', 'Synthetic choice two'))
$combo.SelectedIndex = 0
Place $combo 100
$list = [Windows.Forms.ListBox]::new()
$list.Items.AddRange([object[]]@('Synthetic item one', 'Synthetic item two', 'Synthetic item three'))
$list.Height = 120
Place $list 140
$state = @{ phase = 'front'; ticks = 0; wait = 0; want = $null; name = ''; task = $null }
$timer = [Windows.Forms.Timer]::new()
$timer.Interval = 100
$timer.Add_Tick({
  try {
    $front = [AetherTest.Front]::GetForegroundWindow() -eq $form.Handle
    if ($state.phase -ceq 'front') {
      $state.ticks++
      if (!$front -and $state.ticks -lt 50) {
        $form.Activate()
        [void][AetherTest.Front]::SetForegroundWindow($form.Handle)
        return
      }
      [void]$text.Focus()
      $state.phase = 'settle'; $state.wait = 5; $state.want = $text; $state.name = 'text'
      return
    }
    if ($state.phase -ceq 'settle') {
      $state.wait--
      if ($state.wait -gt 0) { return }
      Say @{ focused = $state.name; front = $front; has = $state.want.Focused }
      $state.phase = 'listen'
      $state.task = $in.ReadLineAsync()
      return
    }
    if (!$state.task.IsCompleted) { return }
    if ($state.task.Result -ceq 'secret') {
      [void]$secret.Focus()
      $state.phase = 'settle'; $state.wait = 5; $state.want = $secret; $state.name = 'secret'
      return
    }
    $timer.Stop()
    $form.Close()
  } catch {
    Say @{ error = $true }
    $timer.Stop()
    $form.Close()
  }
})
$form.Add_Shown({ $timer.Start() })
[Windows.Forms.Application]::Run($form)
`;

function openForm(text, secret) {
  const { SystemRoot = "C:\\Windows" } = process.env;
  const dir = win32.join(SystemRoot, "System32", "WindowsPowerShell", "v1.0");
  const command = formScript
    .replace("__TEXT__", text)
    .replace("__SECRET__", secret);
  const child = spawn(
    win32.join(dir, "powershell.exe"),
    ["-NoLogo", "-NoProfile", "-NonInteractive", "-STA", "-Command", command],
    { cwd: dir, stdio: ["pipe", "pipe", "pipe"] },
  );
  const lines = [];
  let buffer = "",
    errors = "",
    pending = null,
    ended = false;
  const deliver = () => {
    if (pending && lines.length) {
      const { resolve, timer } = pending;
      pending = null;
      clearTimeout(timer);
      resolve(JSON.parse(lines.shift()));
    }
  };
  const exited = new Promise((resolve) => {
    const end = () => {
      if (ended) return;
      ended = true;
      if (pending) {
        clearTimeout(pending.timer);
        pending.reject(Error(`The synthetic form ended early.\n${errors}`));
        pending = null;
      }
      resolve();
    };
    child.once("close", end);
    child.once("error", (error) => {
      errors += String(error);
      end();
    });
  });
  child.stdin.on("error", () => {});
  child.stderr.setEncoding("utf8").on("data", (chunk) => (errors += chunk));
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    buffer += chunk;
    const parts = buffer.split("\n");
    buffer = parts.pop();
    for (const part of parts) if (part.trim()) lines.push(part.trim());
    deliver();
  });
  return {
    next: (ms) =>
      new Promise((resolve, reject) => {
        if (ended && !lines.length)
          return reject(Error(`The synthetic form ended early.\n${errors}`));
        const timer = setTimeout(() => {
          pending = null;
          reject(Error(`The synthetic form didn’t answer in time.\n${errors}`));
        }, ms);
        pending = { resolve, reject, timer };
        deliver();
      }),
    send: (line) => child.stdin.write(line + "\n"),
    async close() {
      if (!ended) {
        child.stdin.end();
        const timer = setTimeout(() => child.kill(), 10_000);
        await exited;
        clearTimeout(timer);
      }
    },
  };
}

// The new paths against real controls. Only counts, kinds and yes or no are
// printed, never a value. Where the runner's desktop won't put the form in
// front, the test says so and is skipped. It never passes without checking.
// It opens a real window with a text box, which gets in the way of whoever is
// using this computer. The Windows CI job runs it; here it needs a yes.
const noWindow =
  process.platform !== "win32" ||
  (!process.env.CI && !process.env.AETHER_OPEN_WINDOWS
    ? "opens a window; set AETHER_OPEN_WINDOWS=1 to run it here"
    : false);
test(
  "Windows reads a real synthetic form: its kinds, a text box's value, a password box",
  { skip: noWindow, timeout: 180_000 },
  async (t) => {
    const text = "Synthetic field text 4096";
    const secret = "synthetic-placeholder-0000";
    const form = openForm(text, secret);
    const adapter = createAdapter(spawn, { timeout: 30_000 });
    const report = {};
    try {
      const shown = await form.next(90_000);
      if (shown.front !== true || shown.has !== true) {
        report.skipped = true;
        report.front = shown.front === true;
        report.focused = shown.has === true;
        t.skip(
          "The runner's desktop didn't let the synthetic form come to the front with its text box focused, so no real control was checked.",
        );
        return;
      }
      let started = performance.now();
      // The form has focus, but Windows may not have exposed its other
      // controls yet (a "kinds: {}" or "no list role found" read on a slow runner).
      // Read again, for up to 10 seconds, until the kinds this test checks
      // are there. Every assertion below stays as strict as before.
      let wide = null;
      let counts = {};
      const ready = () =>
        counts.edit === 1 && counts.combobox >= 1 && counts.list >= 1;
      for (const deadline = Date.now() + 10_000; ;) {
        wide = await adapter.snapshot({ wide: true });
        counts = {};
        for (const { role } of wide?.controls ?? [])
          counts[role] = (counts[role] ?? 0) + 1;
        if (ready() || Date.now() >= deadline) break;
        await new Promise((resolve) => setTimeout(resolve, 250));
      }
      timing("real-wide", since(started));
      report.kinds = wide === null ? "none" : counts;
      // This form labels nothing, so every one of these is nameless: the
      // items' and the boxes' own text is never read.
      const own = (wide?.controls ?? []).filter(
        (c) =>
          ![
            "button",
            "link",
            "tab",
            "checkbox",
            "radio",
            "menuitem",
            "switch",
          ].includes(c.role),
      );
      report.unnamed = own.every((c) => c.name === "");
      report.quiet = !/synthetic/i.test(JSON.stringify(wide));
      started = performance.now();
      const front = await adapter.field();
      timing("real-field", since(started));
      report.text = front?.field?.kind ?? "none";
      report.textPassword = front?.field?.password ?? "none";
      started = performance.now();
      const value = await facts(adapter).fieldValue();
      timing("real-field-value", since(started));
      report.matches = value === text;
      form.send("secret");
      const moved = await form.next(30_000);
      report.secretFocused = moved.front === true && moved.has === true;
      const hidden = await adapter.field();
      report.password = hidden?.field?.password ?? "none";
      report.otherField =
        Boolean(hidden?.field?.id) && hidden.field.id !== front?.field?.id;
      const hiddenValue = await facts(adapter).fieldValue();
      report.passwordValue = hiddenValue === null ? "null" : typeof hiddenValue;

      assert.ok(wide, "The wider map of the synthetic form was unknown.");
      assert.equal(wide.window, front?.window, "Not the same window.");
      // One text box. The password box is never in the map.
      assert.equal(counts.edit, 1, JSON.stringify(counts));
      assert.ok(counts.combobox >= 1, JSON.stringify(counts));
      assert.ok(counts.list >= 1, JSON.stringify(counts));
      assert.ok(report.unnamed, "A field, list or item had a name.");
      assert.ok(report.quiet, "The map carried the form's text.");
      assert.equal(report.text, "edit");
      assert.equal(report.textPassword, false);
      assert.ok(
        report.matches,
        `The text box's value didn't come back (${value === null ? "null" : typeof value}).`,
      );
      assert.ok(report.secretFocused, "The password box didn't get focus.");
      assert.equal(report.password, true);
      assert.ok(report.otherField, "The password box had the text box's id.");
      assert.equal(hiddenValue, null, "A password box's value came back.");
    } finally {
      console.log(`UIA real: ${JSON.stringify(report)}`);
      adapter.close();
      await form.close();
    }
  },
);

test("Windows stops starting a helper that never answers", async () => {
  const { adapter, children } = keys();
  for (let i = 0; i < 20; i++) {
    assert.equal(await adapter.focus(), null);
    await turn();
    const child = children[i];
    child?.emit("error", Error("not allowed"));
    child?.emit("close");
    await turn();
  }
  assert.equal(children.length, 3);
  adapter.dispose();
});

test("Windows ends a helper that answers out of turn", async () => {
  for (const wrong of [
    // Pressed, though it was never told to.
    (desk) => {
      desk.started();
      desk.send({ id: 1, pressed: true });
    },
    // Pressed while Aether was still checking for a takeover.
    (desk) => {
      desk.view(snapshot);
      desk.send({ id: 1, pressed: true });
    },
    (desk) => {
      desk.view(snapshot);
      desk.send({ id: 1, pressed: true, more: true });
    },
    (desk) => desk.send({ id: 1, started: true }),
    (desk) => {
      desk.started();
      desk.send({ id: 1, started: true });
    },
    (desk) => {
      desk.hello();
      desk.send({ id: -1, started: true });
    },
    (desk) => {
      desk.hello();
      desk.send([1]);
    },
  ]) {
    const desk = bridge();
    const result = desk.adapter.press({
      ...target,
      check: () => new Promise(() => {}),
    });
    wrong(desk);
    assert.equal(await result, false);
    assert.equal(desk.killed, true);
    assert.ok(!desk.asked.some((line) => line.kind === "invoke"));
  }
});
