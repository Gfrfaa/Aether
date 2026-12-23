const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  agrees,
  bar,
  message,
  messages,
  present,
  presentation,
  recovery,
  recoveryId,
  results,
  state,
} = require("../app/ui-state");
const { Task, states } = require("../app/task");

const S = states;
const source = (name) =>
  fs.readFileSync(path.join(__dirname, "..", "app", name), "utf8");
const strings = (text) => [...text.matchAll(/"([^"]*)"/g)].map((m) => m[1]);

// A real snapshot, driven along legal moves.
function snapshot(...moves) {
  const task = new Task({ objective: "Open Notepad" });
  for (const next of moves) task.to(next);
  return task.snapshot();
}

test("the model has exactly the eleven presentation states", () => {
  assert.deepEqual(
    [...presentation].sort(),
    [
      "awaitingApproval",
      "completed",
      "error",
      "executing",
      "idle",
      "listening",
      "paused",
      "recording",
      "recordingPaused",
      "speaking",
      "thinking",
    ].sort(),
  );
  assert.ok(Object.isFrozen(presentation));
});

test("with no facts, or no task, the state is idle", () => {
  assert.equal(state(), "idle");
  assert.equal(state({ task: null }), "idle");
  assert.equal(present().state, "idle");
  assert.equal(present().canStop, false);
});

test("each task state maps to the presentation state it stands for", () => {
  const expected = {
    CREATED: "thinking",
    PLANNING: "thinking",
    WAITING_FOR_APPROVAL: "awaitingApproval",
    EXECUTING: "executing",
    VERIFYING: "executing",
    RECOVERING: "executing",
    PAUSED: "paused",
    // A finished task alone shows nothing: the result decides. A failed one
    // is an error even before a result arrives (third review, item 7; this
    // used to read "idle").
    COMPLETED: "idle",
    FAILED: "error",
    CANCELLED: "idle",
  };
  const paths = {
    CREATED: [],
    PLANNING: [S.PLANNING],
    WAITING_FOR_APPROVAL: [S.PLANNING, S.WAITING_FOR_APPROVAL],
    EXECUTING: [S.PLANNING, S.EXECUTING],
    VERIFYING: [S.PLANNING, S.EXECUTING, S.VERIFYING],
    RECOVERING: [S.PLANNING, S.EXECUTING, S.VERIFYING, S.RECOVERING],
    PAUSED: [S.PLANNING, S.PAUSED],
    COMPLETED: [S.PLANNING, S.COMPLETED],
    FAILED: [S.FAILED],
    CANCELLED: [S.CANCELLED],
  };
  assert.deepEqual(Object.keys(expected).sort(), Object.values(S).sort());
  for (const [status, want] of Object.entries(expected))
    assert.equal(state({ task: snapshot(...paths[status]) }), want, status);
});

test("a failed task with no result is an error with a way back", () => {
  const task = snapshot(S.FAILED);
  const shown = present({ task });
  assert.equal(shown.state, "error");
  assert.ok(shown.text.length > 0);
  assert.deepEqual([...shown.recovery], ["retry", "dismiss"]);
  assert.equal(present({ task, voice: true }).state, "error");
  // A result, when there is one, still decides.
  assert.equal(
    state({ task, result: { kind: "done", text: "Done." } }),
    "completed",
  );
  assert.deepEqual(
    [
      ...present({
        task,
        error: true,
        result: {
          kind: "notice",
          notice: { text: "x", left: { act: "settings" } },
        },
      }).recovery,
    ],
    ["openSettings"],
  );
  // Busy (a new request) and approval still come first.
  assert.equal(state({ task, busy: true }), "thinking");
  assert.ok(agrees("error", "idle"));
});

test("approval beats executing, busy and a showing error", () => {
  assert.equal(
    state({ approval: true, executing: true, busy: true, voice: true }),
    "awaitingApproval",
  );
  assert.equal(
    state({ task: snapshot(S.PLANNING, S.EXECUTING), approval: true }),
    "awaitingApproval",
  );
  assert.equal(
    state({
      approval: true,
      error: true,
      result: { kind: "notice", notice: {} },
    }),
    "awaitingApproval",
  );
});

test("executing beats thinking and a pause, and recording counts as executing", () => {
  assert.equal(state({ busy: true, executing: true }), "executing");
  assert.equal(state({ busy: true, recording: true }), "executing");
  assert.equal(
    state({ executing: true, result: { kind: "paused" } }),
    "executing",
  );
  assert.equal(state({ busy: true }), "thinking");
});

test("a pause after a takeover beats busy, a stale error and voice", () => {
  const paused = { kind: "paused", text: "Paused. You took over." };
  assert.equal(state({ result: paused }), "paused");
  assert.equal(state({ result: paused, busy: true }), "paused");
  assert.equal(state({ result: paused, voice: true }), "paused");
  assert.equal(
    state({ task: snapshot(S.PLANNING, S.PAUSED), error: true }),
    "paused",
  );
  const shown = present({ result: paused });
  assert.equal(shown.text, "Paused. You took over.");
  assert.equal(shown.canStop, false);
});

test("an error beats idle and listening, and only a problem notice is an error", () => {
  const notice = {
    title: "That didn’t work",
    text: "Check your connection.",
    left: { label: "OK", act: "dismiss" },
    right: { label: "Try again", act: "retry" },
  };
  assert.equal(
    state({ result: { kind: "notice", notice }, error: true }),
    "error",
  );
  assert.equal(
    state({ result: { kind: "notice", notice }, error: true, voice: true }),
    "error",
  );
  // Information, such as an update offer, is not an error.
  assert.equal(state({ result: { kind: "notice", notice } }), "idle");
  assert.equal(
    state({ result: { kind: "notice", notice }, voice: true }),
    "listening",
  );
  // An error flag without a notice on screen shows nothing.
  assert.equal(state({ error: true }), "idle");
  const shown = present({ result: { kind: "notice", notice }, error: true });
  assert.equal(shown.title, "That didn’t work");
  assert.equal(shown.text, "Check your connection.");
  assert.deepEqual(shown.recovery, ["dismiss", "retry"]);
  assert.equal(shown.canStop, false);
});

test("done and reply complete; missed and note are hints", () => {
  assert.equal(state({ result: { kind: "done", text: "Done" } }), "completed");
  assert.equal(state({ result: { kind: "reply", text: "Hi" } }), "completed");
  assert.equal(state({ result: { kind: "missed" } }), "idle");
  // As the bar shows a hint: idle, even with the microphone on.
  assert.equal(state({ result: { kind: "missed" }, voice: true }), "idle");
  assert.equal(
    present({ result: { kind: "note", text: "Stopped." } }).text,
    "Stopped.",
  );
  assert.equal(state({ result: { kind: "note" } }), "idle");
  assert.equal(state({ result: { kind: "unknown" } }), "idle");
  assert.equal(
    present({ result: { kind: "done", text: "Done" } }).text,
    "Done",
  );
  for (const kind of results)
    assert.ok(presentation.includes(state({ result: { kind }, error: true })));
});

test("speaking exists but is only entered with an explicit fact", () => {
  assert.ok(presentation.includes("speaking"));
  const everything = {
    task: snapshot(S.PLANNING),
    voice: true,
    heard: true,
    busy: true,
    executing: true,
    recording: true,
    result: { kind: "reply", text: "x" },
    error: true,
  };
  assert.notEqual(state(everything), "speaking");
  for (const speaking of [undefined, false, 1, "yes", {}])
    assert.notEqual(state({ voice: true, busy: true, speaking }), "speaking");
  assert.equal(state({ voice: true, speaking: true }), "speaking");
  assert.equal(
    state({ busy: true, executing: true, speaking: true }),
    "speaking",
  );
  // Approval still comes first.
  assert.equal(state({ approval: true, speaking: true }), "awaitingApproval");
  assert.equal(present({ speaking: true }).canStop, true);
});

test("listening says whether words were heard", () => {
  assert.equal(present({ voice: true }).heard, false);
  assert.equal(present({ voice: true, heard: true }).heard, true);
  assert.equal(present({ voice: true, heard: true }).canStop, true);
  assert.equal(present({ heard: true }).heard, false);
});

test("status text is passed through as it is, never built", () => {
  assert.equal(
    present({ busy: true, text: "Looking at your screen" }).text,
    "Looking at your screen",
  );
  assert.equal(present({ busy: true, text: { toString: () => "x" } }).text, "");
  assert.equal(present({ busy: true, text: 5 }).text, "");
});

test("progress is step n of m only while executing or waiting, and only when m is known", () => {
  const task = new Task({ objective: "Open Notepad" });
  task.to(S.PLANNING);
  task.to(S.EXECUTING);
  assert.equal(
    present({ task: task.snapshot(), executing: true }).progress,
    null,
  );
  const fake = (done, current) => ({
    status: "EXECUTING",
    steps: Array.from({ length: done }, (_, i) => ({ id: "s" + i })),
    step: current ? { id: "now" } : null,
  });
  assert.deepEqual(present({ task: fake(0, true), total: 3 }).progress, {
    step: 1,
    of: 3,
  });
  assert.deepEqual(present({ task: fake(2, true), total: 3 }).progress, {
    step: 3,
    of: 3,
  });
  assert.deepEqual(present({ task: fake(5, true), total: 3 }).progress, {
    step: 3,
    of: 3,
  });
  assert.equal(present({ task: fake(0, false), total: 3 }).progress, null);
  for (const total of [0, -1, 2.5, "3", null])
    assert.equal(present({ task: fake(1, true), total }).progress, null);
  assert.deepEqual(
    present({
      task: { ...fake(1, true), status: "WAITING_FOR_APPROVAL" },
      total: 4,
    }).progress,
    { step: 2, of: 4 },
  );
  assert.equal(
    present({
      busy: true,
      task: fake(1, true),
      total: 4,
      approval: false,
      executing: false,
    }).state,
    "executing",
  );
  assert.equal(
    present({ task: { ...fake(1, true), status: "PLANNING" }, total: 4 })
      .progress,
    null,
  );
});

test("Stop is offered while anything runs, as the bar offers it", () => {
  const expected = {
    idle: false,
    listening: true,
    thinking: true,
    executing: true,
    awaitingApproval: true,
    completed: false,
    paused: false,
    error: false,
  };
  const facts = {
    idle: {},
    listening: { voice: true },
    thinking: { busy: true },
    executing: { executing: true },
    awaitingApproval: { approval: true },
    completed: { result: { kind: "done" } },
    paused: { result: { kind: "paused" } },
    error: { result: { kind: "notice", notice: {} }, error: true },
  };
  for (const [name, can] of Object.entries(expected)) {
    const shown = present(facts[name]);
    assert.equal(shown.state, name);
    assert.equal(shown.canStop, can, name);
  }
  // With voice on, Stop stays available after a request ends.
  assert.equal(
    present({ voice: true, result: { kind: "done" } }).canStop,
    true,
  );
});

test("every notice act the app uses maps to a recovery id or is left out on purpose", () => {
  const acts = new Set();
  for (const file of ["main.js", "trouble.js", "bar.js", "emergency.js"])
    for (const m of source(file).matchAll(/act: "([^"]+)"/g)) acts.add(m[1]);
  // Answers to an offer, not a way back from a problem.
  const offers = /^(update(:.*)?|daily:(on|off)|chat)$/;
  for (const act of acts)
    if (!offers.test(act)) assert.ok(recoveryId(act), act);
    else assert.equal(recoveryId(act), null, act);
  assert.equal(recoveryId("retry"), "retry");
  assert.equal(recoveryId("carry"), "carryOn");
  assert.equal(recoveryId("settings"), "openSettings");
  assert.equal(recoveryId("setup:ai"), "openSettings");
  assert.equal(recoveryId("mic"), "microphone");
  assert.equal(recoveryId("listen"), "listen");
  assert.equal(recoveryId("dismiss"), "dismiss");
  assert.equal(recoveryId(undefined), null);
  assert.deepEqual(recovery(null), []);
  assert.deepEqual(
    recovery({ left: { act: "dismiss" }, right: { act: "dismiss" } }),
    ["dismiss"],
  );
  assert.deepEqual(
    recovery({
      left: { act: "settings", page: "ask" },
      right: { act: "carry" },
    }),
    ["openSettings", "carryOn"],
  );
});

test("the mode table names exactly the modes app/bar.js uses", () => {
  const bars = source("bar.js");
  const found = new Set();
  // The mode is show()'s first argument; a translated text (tr(...)) is not.
  for (const m of bars.matchAll(/\bshow\(((?:[^()]|\([^()]*\))*)\)/g))
    for (const s of strings(m[1].replace(/\btr\([^()]*\)/g, ""))) found.add(s);
  for (const m of bars.matchAll(/\bmode (?:=|===|!==) "([^"]+)"/g))
    found.add(m[1]);
  for (const m of bars.matchAll(/\[([^\]]*)\]\.includes\(mode\)/g))
    for (const s of strings(m[1])) found.add(s);
  found.delete("");
  assert.deepEqual([...found].sort(), Object.keys(bar).sort());
  for (const states of Object.values(bar))
    for (const name of states) assert.ok(presentation.includes(name), name);
  // speaking has no bar mode yet: it is never entered before Phase 3.
  assert.ok(!Object.values(bar).flat().includes("speaking"));
  // Every other state has at least one mode.
  for (const name of presentation)
    if (name !== "speaking")
      assert.ok(
        Object.values(bar).some((s) => s.includes(name)),
        name,
      );
});

test("the message table names exactly the ui messages app/bar.js handles", () => {
  const bars = source("bar.js");
  const block = bars.slice(bars.indexOf('sky.on("ui"'));
  const cases = [...block.matchAll(/case "([^"]+)":/g)].map((m) => m[1]);
  const keys = new Set(Object.keys(messages).map((key) => key.split(":")[0]));
  assert.deepEqual([...new Set(cases)].sort(), [...keys].sort());
  for (const kind of results)
    assert.ok(Object.hasOwn(messages, "end:" + kind), kind);
  for (const key of ["review:true", "review:false", "busy:true", "busy:false"])
    assert.ok(Object.hasOwn(messages, key), key);
  for (const states of Object.values(messages))
    if (states)
      for (const name of states) assert.ok(presentation.includes(name));
});

test("every ui message and ending main.js sends today is in the tables", () => {
  const main = source("main.js");
  for (const m of main.matchAll(/\bui\("([^"]+)"/g))
    assert.ok(
      Object.keys(messages).some((key) => key.split(":")[0] === m[1]),
      m[1],
    );
  const kinds = new Set();
  for (const m of main.matchAll(/\bend\("([^"]+)"/g)) kinds.add(m[1]);
  for (const m of main.matchAll(/\bfinish\([^;]*?,\s*"([^"]+)"\s*,?\s*\)/gs))
    kinds.add(m[1]);
  assert.ok(kinds.size >= 4);
  for (const kind of kinds) assert.ok(results.includes(kind), kind);
});

test("message() names the table key for main.js's ui(name, data)", () => {
  assert.equal(message("review", true), "review:true");
  assert.equal(message("review", false), "review:false");
  assert.equal(message("busy", true), "busy:true");
  assert.equal(message("busy", false), "busy:false");
  assert.equal(message("end", { kind: "done", text: "Done" }), "end:done");
  assert.equal(message("status", "Looking"), "status");
});

// What main.js sends for each request it handles today, with the facts it
// holds after each message (finish() clears busy before end(), so an ending
// arrives with busy already false) and the mode app/bar.js is in. Each step must be a
// state the message allows and one the bar's mode agrees with.
const notice = {
  title: "That didn’t work",
  text: "x",
  right: { act: "retry" },
};
const flows = {
  "typed request that works": [
    ["busy", true, { busy: true }, "idle"],
    [
      "status",
      "Looking at your screen",
      { busy: true, text: "Looking at your screen" },
      "working",
    ],
    [
      "status",
      "Clicking",
      { busy: true, executing: true, text: "Clicking" },
      "working",
    ],
    [
      "end",
      { kind: "done", text: "Done" },
      { result: { kind: "done" } },
      "done",
    ],
    ["busy", false, { result: { kind: "done" } }, "done"],
    ["release", undefined, { result: { kind: "done" } }, "done"],
  ],
  "a reply": [
    ["busy", true, { busy: true }, "idle"],
    ["answering", "Hel", { busy: true }, "working"],
    [
      "end",
      { kind: "reply", text: "Hello" },
      { result: { kind: "reply" } },
      "idle",
    ],
    ["busy", false, { result: { kind: "reply" } }, "idle"],
  ],
  "an approval": [
    ["busy", true, { busy: true }, "idle"],
    ["review", true, { busy: true, approval: true }, "waiting"],
    ["review", false, { busy: true, executing: true }, "working"],
    ["end", { kind: "done" }, { result: { kind: "done" } }, "done"],
  ],
  "a takeover": [
    ["busy", true, { busy: true }, "idle"],
    ["status", "Typing", { busy: true, executing: true }, "working"],
    [
      "end",
      { kind: "paused", text: "Paused. You took over." },
      { result: { kind: "paused" } },
      "paused",
    ],
    ["busy", false, { result: { kind: "paused" } }, "paused"],
    ["opened", undefined, {}, "idle"],
  ],
  "a pause that is closed": [
    [
      "end",
      { kind: "paused", text: "Paused. You took over." },
      { result: { kind: "paused" } },
      "paused",
    ],
    ["unpause", undefined, { result: { kind: "opened" } }, "idle"],
  ],
  "a failure": [
    ["busy", true, { busy: true }, "idle"],
    ["reset", undefined, {}, "idle"],
    [
      "end",
      { kind: "notice", notice },
      { result: { kind: "notice", notice }, error: true },
      "idle",
    ],
  ],
  "a voice session": [
    ["listen", undefined, { voice: true }, "listening"],
    ["listening", undefined, { voice: true }, "listening"],
    ["partial", "open", { voice: true, heard: true }, "listening"],
    ["busy", true, { voice: true, busy: true }, "listening"],
    ["status", "Opening", { voice: true, busy: true }, "working"],
    [
      "end",
      { kind: "done" },
      { voice: true, result: { kind: "done" } },
      "done",
    ],
    ["busy", false, { voice: true, result: { kind: "done" } }, "done"],
    [
      "end",
      { kind: "missed" },
      { voice: true, result: { kind: "missed" } },
      "idle",
    ],
    ["reset", undefined, {}, "idle"],
  ],
  "a recording": [
    ["busy", true, { busy: true }, "idle"],
    ["record", 10, { busy: true, recording: true }, "recording"],
    ["end", { kind: "done" }, { result: { kind: "done" } }, "done"],
  ],
  "showing Aether how": [
    ["watch", { state: "choosing" }, { watch: "choosing" }, "recording"],
    ["watch", { state: "recording" }, { watch: "recording" }, "recording"],
    ["watch", { state: "paused" }, { watch: "paused" }, "recording"],
    ["watch", null, {}, "idle"],
  ],
  "a note": [
    [
      "end",
      { kind: "note", text: "Stopped." },
      { result: { kind: "note" } },
      "idle",
    ],
  ],
};

test("for every transition the app makes today, the state agrees with the bar", () => {
  const seen = new Set();
  for (const [flow, steps] of Object.entries(flows))
    for (const [name, data, facts, mode] of steps) {
      const key = message(name, data);
      seen.add(key);
      assert.ok(Object.hasOwn(messages, key), `${flow}: ${key}`);
      const shown = present(facts).state;
      // The bar's own busy flag follows "busy" messages, as facts.busy does.
      assert.ok(
        agrees(shown, mode, { busy: facts.busy === true }),
        `${flow}: ${key} -> ${shown} vs ${mode}`,
      );
      if (messages[key])
        assert.ok(messages[key].includes(shown), `${flow}: ${key} -> ${shown}`);
    }
  // Every message that changes the state is exercised by some flow.
  for (const [key, states] of Object.entries(messages))
    if (states) assert.ok(seen.has(key), key);
});

test("agrees() knows only the bar's modes", () => {
  assert.equal(agrees("idle", "idle"), true);
  assert.equal(agrees("executing", "recording"), true);
  assert.equal(agrees("thinking", "done"), false);
  assert.equal(agrees("idle", "nope"), false);
  assert.equal(agrees("speaking", "listening"), false);
  // Between "busy" true and the first status the bar keeps its mode.
  assert.equal(agrees("thinking", "idle"), false);
  assert.equal(agrees("thinking", "idle", { busy: true }), true);
  assert.equal(agrees("thinking", "listening", { busy: true }), true);
  assert.equal(agrees("executing", "idle", { busy: true }), false);
});

test("the module is pure: no Electron, no engine imports, frozen results", () => {
  const text = source("ui-state.js");
  assert.ok(!/require\(/.test(text));
  const shown = present({ result: { kind: "notice", notice }, error: true });
  assert.ok(Object.isFrozen(shown));
  assert.ok(Object.isFrozen(shown.recovery));
  // The engine never imports UI code.
  for (const file of ["task.js", "recovery.js", "verify.js", "input-guard.js"])
    assert.ok(!/ui-state/.test(source(file)), file);
});

test("an approval waiting beats speaking, and speaking beats completed", () => {
  const speaking = { speaking: true, result: { kind: "reply", text: "Hi." } };
  assert.equal(state({ ...speaking, approval: true }), "awaitingApproval");
  assert.equal(state(speaking), "speaking");
  assert.equal(state({ result: speaking.result }), "completed");
  assert.equal(present(speaking).canStop, true);
});

test("a recording of the person shows as recording or recording paused, and can always be stopped", () => {
  assert.equal(state({ watch: "recording" }), "recording");
  assert.equal(state({ watch: "paused" }), "recordingPaused");
  // Only a review is shown over it; a stale result or voice is not.
  assert.equal(
    state({ watch: "recording", approval: true }),
    "awaitingApproval",
  );
  assert.equal(
    state({
      watch: "paused",
      voice: true,
      result: { kind: "notice" },
      error: true,
    }),
    "recordingPaused",
  );
  assert.equal(state({ watch: "idle" }), "idle");
  // Waiting for the person to pick the window already shows the indicator.
  assert.equal(state({ watch: "choosing" }), "recording");
  const shown = present({ watch: "paused", text: "Recording paused" });
  assert.equal(shown.text, "Recording paused");
  assert.equal(shown.canStop, true);
  assert.equal(shown.progress, null);
  assert.equal(present({ watch: "recording" }).canStop, true);
});
