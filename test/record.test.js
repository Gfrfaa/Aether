const { test } = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { PassThrough } = require("node:stream");
const fs = require("node:fs");
const path = require("node:path");
const {
  createWatch,
  eventData,
  requestLine,
  safeName,
  script,
} = require("../app/record/watch");
const { createRecording, recordCommand } = require("../app/record/session");
const { registry } = require("../app/tools/registry");

const turn = () => new Promise(setImmediate);
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");

// Strings that must never be found in anything a recording keeps.
const secretText = "hunter2-correct-horse";
const fakeTitle = "Quarterly plan - Notepad";
const fakeFile = "Budget 2027.xlsx";

// A fake recording helper. No UI Automation: the test plays the helper's
// side of every line, through the real createWatch() line protocol.
function fakeHelper() {
  const children = [];
  const open = createWatch((file, args, options) => {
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
      child.exitCode = 1;
    };
    children.push(child);
    return child;
  });
  const latest = () => children.at(-1);
  return {
    open,
    children,
    get asked() {
      return (latest()?.lines ?? []).map(JSON.parse);
    },
    send(value) {
      latest().stdout.write(JSON.stringify(value) + "\r\n");
    },
    async ready(app = "notepad.exe", pid = 4100) {
      this.send({ ready: true });
      await turn();
      this.send({ id: 1, watching: true, pid, app });
      await turn();
    },
  };
}

function fakeTimers() {
  const pending = [];
  return {
    pending,
    setTimeout(fn, ms) {
      const t = { fn, ms, cleared: false };
      pending.push(t);
      return t;
    },
    clearTimeout(t) {
      if (t) t.cleared = true;
    },
    fire() {
      for (const t of pending.splice(0)) if (!t.cleared) t.fn();
    },
  };
}

function recorder(options = {}) {
  const desk = fakeHelper();
  const timers = fakeTimers();
  let now = 1_000_000;
  const changes = [];
  const recording = createRecording({
    watch: desk.open,
    self: 77,
    timers,
    clock: () => now,
    onChange: (v) => changes.push(v),
    ...options,
  });
  return {
    desk,
    timers,
    recording,
    changes,
    tick(ms) {
      now += ms;
    },
    async begin(app, pid) {
      const started = recording.start({ origin: "owner", ...options.start });
      await turn();
      await desk.ready(app, pid);
      return started;
    },
  };
}

const press = (name, pid = 4100, extra = {}) => ({
  event: "invoke",
  pid,
  role: "button",
  name,
  auto: "",
  ...extra,
});

test("a recording starts only from the person's own command", async () => {
  for (const origin of [undefined, "model", "claude", "procedure", "tool", 1])
    assert.deepEqual(
      await createRecording({ watch: fakeHelper().open }).start({ origin }),
      { ok: false, reason: "not-owner" },
    );
  const r = recorder();
  const result = await r.begin();
  assert.deepEqual(result, { ok: true, app: "notepad" });
  assert.equal(r.recording.view().state, "recording");
  // The helper was told SkyFall's own process, so it never picks the bar.
  assert.deepEqual(r.desk.asked[0], { id: 1, kind: "watch", self: 77 });
  // A second start while one runs is refused.
  assert.equal((await r.recording.start({ origin: "owner" })).reason, "busy");
  r.recording.cancel("quit");
});

test("recording, saving and suggestions are not registry tools", () => {
  for (const name of [
    "record.start",
    "recording.start",
    "procedure.save",
    "procedures.save",
    "learn.save",
  ])
    assert.equal(registry.check(name, {}).ok, false, name);
});

test("the start words are the person's own, in English, Korean and Chinese", () => {
  for (const words of [
    "Watch how I do this",
    "watch me.",
    "learn this!",
    "내가 하는 걸 봐",
    "看我怎么做",
    "看我怎麼做",
  ])
    assert.equal(recordCommand(words), "start", words);
  for (const words of ["record 5 seconds", "start recording", "watch", "", 5])
    assert.equal(recordCommand(words), null, String(words));
});

test("an excluded program or a Windows prompt is refused before anything is watched", async () => {
  for (const app of ["keepass.exe", "consent.exe", "credentialuibroker.exe"]) {
    const r = recorder();
    const result = await r.begin(app);
    assert.equal(result.ok, false, app);
    assert.equal(result.reason, "excluded", app);
    assert.equal(r.recording.active(), false);
    assert.ok(r.desk.children[0].killed || r.desk.asked.at(-1).kind === "end");
  }
});

test("nothing chosen in time, or no helper, starts nothing", async () => {
  const r = recorder();
  const started = r.recording.start({ origin: "owner" });
  await turn();
  r.desk.send({ ready: true });
  await turn();
  r.desk.send({ id: 1, watching: false });
  assert.deepEqual(await started, { ok: false, reason: "none" });
  assert.equal(r.recording.active(), false);
  const off = createRecording({ watch: createWatch(false) });
  assert.equal((await off.start({ origin: "owner" })).reason, "none");
});

test("events from another process are dropped", async () => {
  const r = recorder();
  await r.begin();
  r.desk.send(press("Save"));
  r.desk.send(press("Delete everything", 999));
  // A child the helper reports as started from the watched program counts.
  r.desk.send({ event: "tree", pid: 5000 });
  r.desk.send(press("Open", 5000));
  await turn();
  const draft = r.recording.stop();
  assert.deepEqual(
    draft.events.map((e) => e.name),
    ["Save", "Open"],
  );
});

test("it pauses by itself for an excluded app, a password field, UAC and sign-in, and says so", async () => {
  const r = recorder();
  await r.begin();
  const cases = [
    [{ event: "front", app: "keepass.exe", inside: false }, "excluded"],
    [{ event: "front", app: "consent.exe", inside: false }, "secure"],
    [
      { event: "front", app: "credentialuibroker.exe", inside: false },
      "secure",
    ],
    [{ event: "front", app: null, inside: false }, "secure"],
    [{ event: "password", on: true }, "password"],
  ];
  for (const [event, reason] of cases) {
    r.desk.send(event);
    await turn();
    const view = r.recording.view();
    assert.equal(view.state, "paused", reason);
    assert.equal(view.reason, reason);
    if (reason === "excluded") assert.equal(view.name, "KeePass");
    // Nothing is kept while paused.
    r.desk.send(press("Paused " + reason));
    await turn();
    // Back to the watched program.
    r.desk.send({ event: "front", app: "notepad.exe", inside: true });
    r.desk.send({ event: "password", on: false });
    await turn();
    assert.equal(r.recording.view().state, "recording", reason);
  }
  assert.ok(
    r.changes.some((c) => c.state === "paused" && c.reason === "secure"),
  );
  r.desk.send(press("After"));
  await turn();
  const draft = r.recording.stop();
  assert.deepEqual(
    draft.events.map((e) => e.name),
    ["After"],
  );
});

test("the person's pause is not cleared by coming back to the program", async () => {
  const r = recorder();
  await r.begin();
  r.recording.pause();
  r.desk.send({ event: "front", app: "notepad.exe", inside: true });
  r.desk.send(press("Ignored"));
  await turn();
  assert.equal(r.recording.view().reason, "owner");
  r.recording.resume();
  r.desk.send({ event: "password", on: true });
  await turn();
  r.recording.resume();
  assert.equal(r.recording.view().reason, "password");
  r.recording.cancel("quit");
});

test("typed characters are never in an event: a line carrying them is refused", async () => {
  const r = recorder();
  await r.begin();
  for (const line of [
    { event: "typed", pid: 4100, role: "edit", name: "", text: secretText },
    { event: "typed", pid: 4100, role: "edit", name: "", value: secretText },
    { event: "typed", pid: 4100, role: "edit", name: "", keys: secretText },
    { ...press("Save"), title: fakeTitle },
    { ...press("Save"), path: "C:\\Users\\me\\" + fakeFile },
    { event: "opened", pid: 4100, role: "window", name: fakeTitle },
    { event: "keys", pid: 4100, text: secretText },
  ]) {
    assert.equal(eventData(line), null, JSON.stringify(line));
    r.desk.send(line);
  }
  // Typing is one "typed into" event, coalesced for a burst.
  r.desk.send({
    event: "focus",
    pid: 4100,
    role: "edit",
    name: "File name",
    auto: "",
  });
  for (let i = 0; i < 4; i++)
    r.desk.send({ event: "typed", pid: 4100, role: "edit", name: "File name" });
  // A file name or a title in a control's name is never kept.
  r.desk.send(press(fakeFile));
  r.desk.send({
    event: "select",
    pid: 4100,
    role: "listitem",
    name: fakeFile,
    auto: "",
  });
  r.desk.send({ event: "opened", pid: 4100, role: "dialog" });
  await turn();
  const whole = JSON.stringify({ session: r.recording, changes: r.changes });
  const draft = r.recording.stop();
  const all = JSON.stringify(draft) + whole + JSON.stringify(r.changes);
  for (const s of [secretText, fakeTitle, fakeFile, "Budget", "xlsx", "4100"])
    assert.ok(!all.includes(s), s);
  assert.deepEqual(
    draft.events.map((e) => e.kind),
    ["focus", "typed", "invoke", "select", "opened"],
  );
  assert.deepEqual(draft.events[1], {
    kind: "typed",
    at: 0,
    role: "edit",
    name: "File name",
  });
  // A draft entry has these keys and no other.
  for (const e of draft.events)
    for (const key of Object.keys(e))
      assert.ok(["kind", "at", "role", "name", "id"].includes(key), key);
});

test("names: a list item, a field's own name, a tab and a window keep none; a path never", () => {
  assert.equal(safeName("C:\\Users\\me\\notes.txt"), "");
  assert.equal(safeName("https://example.com"), "");
  assert.equal(safeName("report.docx"), "");
  assert.equal(safeName("Save"), "Save");
  const name = (role) =>
    eventData({ event: "focus", pid: 1, role, name: "Shopping", auto: "x1" });
  assert.equal(name("listitem").name, "");
  assert.equal(name("treeitem").name, "");
  assert.equal(name("tab").name, "");
  assert.equal(name("window").name, "");
  assert.equal(name("listitem").auto, "");
  assert.equal(name("button").name, "Shopping");
  assert.equal(name("button").auto, "x1");
  assert.equal(name("edit").auto, "");
});

test("Stop ends it and hands back a draft; the raw events are wiped", async () => {
  const r = recorder();
  await r.begin();
  r.desk.send(press("Save"));
  r.tick(2500);
  r.desk.send(press("Close"));
  await turn();
  const draft = r.recording.stop();
  assert.ok(Object.isFrozen(draft) && Object.isFrozen(draft.events));
  assert.equal(draft.app, "notepad.exe");
  assert.deepEqual(
    draft.events.map((e) => e.at),
    [0, 2500],
  );
  assert.equal(r.recording.active(), false);
  assert.equal(r.recording.view().state, "idle");
  // The helper was told to end, and anything it still says is dropped.
  assert.equal(r.desk.asked.at(-1).kind, "end");
  assert.ok(r.desk.children[0].killed);
  r.desk.send(press("Late"));
  await turn();
  assert.equal(r.recording.stop(), null);
  assert.equal(r.changes.at(-1).ended, "stop");
  assert.equal(r.changes.at(-1).steps, 2);
});

test("the emergency stop, quitting and a broken helper end it and keep nothing", async () => {
  for (const cause of ["emergency", "quit", "hidden"]) {
    const r = recorder();
    await r.begin();
    r.desk.send(press("Save"));
    await turn();
    assert.equal(r.recording.cancel(cause), null);
    assert.equal(r.recording.active(), false);
    assert.equal(r.changes.at(-1).ended, cause);
    assert.equal(r.changes.at(-1).steps, 0);
  }
  // end() can never be used to keep a draft.
  const r = recorder();
  await r.begin();
  r.desk.send(press("Save"));
  await turn();
  assert.equal(r.recording.cancel("stop"), null);
  // Too many refused lines: the helper is broken, nothing is kept.
  const bad = recorder({ refusals: 3 });
  await bad.begin();
  for (let i = 0; i < 3; i++)
    bad.desk.send({ ...press("x"), text: secretText });
  await turn();
  assert.equal(bad.recording.active(), false);
  assert.equal(bad.changes.at(-1).ended, "protocol");
});

test("the 10 minute limit ends it", async () => {
  const r = recorder();
  await r.begin();
  const limit = r.timers.pending.find((t) => t.ms === 600_000);
  assert.ok(limit, "a 10 minute timer");
  r.desk.send(press("Save"));
  await turn();
  limit.fn();
  assert.equal(r.recording.active(), false);
  assert.equal(r.changes.at(-1).ended, "limit");
  assert.equal(r.changes.at(-1).steps, 1);
  // A cap on events ends it the same way.
  const full = recorder({ most: 3 });
  await full.begin();
  for (let i = 0; i < 5; i++) full.desk.send(press("Step " + i));
  await turn();
  assert.equal(full.recording.active(), false);
  assert.equal(full.changes.at(-1).ended, "limit");
});

test("no picture is taken unless switched on for this one recording", async () => {
  let taken = 0;
  const capture = async () => {
    taken++;
    return Buffer.from("picture");
  };
  const off = recorder({ capture });
  await off.begin();
  off.desk.send(press("Save"));
  await turn();
  await turn();
  const plainDraft = off.recording.stop();
  assert.equal(taken, 0);
  assert.equal(plainDraft.pictures, undefined);
  const on = recorder({ capture, start: { screenshots: true } });
  await on.begin();
  on.desk.send(press("Save"));
  await turn();
  await turn();
  const draft = on.recording.stop();
  assert.equal(taken, 1);
  assert.equal(draft.pictures.length, 1);
  assert.ok(!JSON.stringify(draft).includes("picture"));
});

test("the helper script is constant, asks for nothing it may not have, and reads no text", () => {
  assert.equal(typeof script, "string");
  assert.doesNotMatch(script, /\$\{/);
  for (const banned of [
    /Invoke-Expression|\biex\b|Start-Process|\[ScriptBlock\]/i,
    /NewValue|OldValue/,
    /GetText|DocumentRange|\.Current\.Value|ValuePattern\)\w*\.Current/,
    /Clipboard|SetWindowsHookEx|GetAsyncKeyState|GetKeyState|CopyFromScreen|BitBlt/,
    /MainModule|CommandLine|GetWindowText|\.Current\.HelpText/,
  ])
    assert.doesNotMatch(script, banned, String(banned));
  // A control's own Name is read in one place, for the kinds that keep it,
  // and a label's in one other.
  assert.equal(script.match(/\.Current\.Name/g).length, 2);
  assert.ok(script.includes("IsPassword"));
  assert.ok(script.includes("Path.GetFileName"));
  // Only these requests ever go to it.
  assert.equal(
    requestLine({ id: 1, kind: "watch", self: 7 }),
    '{"id":1,"kind":"watch","self":7}\n',
  );
  assert.equal(requestLine({ id: 2, kind: "end" }), '{"id":2,"kind":"end"}\n');
  for (const odd of [
    { id: 1, kind: "watch" },
    { id: 1, kind: "watch", self: 7, pid: 9 },
    { id: 1, kind: "snapshot", self: 7 },
    { id: 0, kind: "end" },
    { id: 1, kind: "end", text: "x" },
  ])
    assert.equal(requestLine(odd), null, JSON.stringify(odd));
});

test("the recording helper starts the same PowerShell with the same minimal environment", async () => {
  const desk = fakeHelper();
  const watching = desk.open({ self: 77 });
  const { file, args, options } = desk.children[0].command;
  assert.match(file, /\\System32\\WindowsPowerShell\\v1\.0\\powershell\.exe$/i);
  assert.equal(args.at(-1), script);
  assert.equal(options.shell, false);
  for (const key of Object.keys(options.env))
    assert.ok(!/key|token|secret|anthropic|openai/i.test(key), key);
  watching.end();
  assert.equal(await watching.begun, null);
});

test("main.js starts a recording only from the bar's typed command, and ends it on every stop path", () => {
  const main = source("main.js");
  const starts = [...main.matchAll(/recording\.start\(/g)];
  assert.equal(starts.length, 1);
  const handler = main.slice(main.indexOf('ipcMain.on("command"'));
  const body = handler.slice(0, handler.indexOf("\n});"));
  assert.ok(body.includes("recordCommand(input)"), "typed command");
  const at = main.indexOf("recording.start(");
  const fn = main.lastIndexOf("function ", at);
  assert.match(main.slice(fn, at), /^function startRecording\(/);
  assert.equal([...main.matchAll(/startRecording\(/g)].length, 2);
  const inBody = (name) => {
    const from = main.indexOf("function " + name + "(");
    return main.slice(from, main.indexOf("\n}\n", from));
  };
  assert.match(inBody("emergencyStop"), /recording\.cancel\("emergency"\)/);
  assert.match(inBody("personStop"), /recording\.stop\(\)/);
  assert.match(
    main,
    /resources\.own\("recording", \(\) => recording\.cancel\("quit"\)\)/,
  );
  // SkyFall's own input never runs while it is recording the person.
  assert.match(inBody("runBatch"), /recording\.active\(\)/);
});

test("Stop and the time limit hand the draft to onDraft; the other endings hand nothing", async () => {
  for (const ending of ["stop", "limit"]) {
    const drafts = [];
    const r = recorder({ onDraft: (d) => drafts.push(d) });
    await r.begin();
    r.desk.send(press("Save"));
    await turn();
    if (ending === "stop") r.recording.stop();
    else r.timers.pending.find((t) => t.ms === 600_000).fn();
    assert.equal(drafts.length, 1, ending);
    assert.equal(drafts[0].events[0].name, "Save");
  }
  for (const cause of ["emergency", "quit", "hidden"]) {
    const drafts = [];
    const r = recorder({ onDraft: (d) => drafts.push(d) });
    await r.begin();
    r.desk.send(press("Save"));
    await turn();
    r.recording.cancel(cause);
    assert.deepEqual(drafts, [], cause);
  }
});
