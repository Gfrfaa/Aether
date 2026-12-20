const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {
  CHECKS,
  ALLOWED_COMMANDS,
  Quit,
  parseAnswer,
  decide,
  scrub,
  pickLines,
  idleVerdict,
  runChecks,
  buildResults,
  renderText,
  stamp,
  writeResults,
  VOICE_PHRASES,
  voiceSummary,
} = require("../scripts/first-hour-lib");

const where = {
  home: "C:\\Users\\Priya",
  user: "Priya",
  root: "C:\\Users\\Priya\\code\\app",
};

test("the checks run riskiest first and each has a title and steps", () => {
  assert.deepEqual(
    CHECKS.map((c) => c.id),
    [
      "start",
      "stop",
      "claude-detect",
      "claude-request",
      "uia",
      "tier1",
      "notify",
      "record",
      "device",
      "voice",
      "idle",
    ],
  );
  for (const check of CHECKS) {
    assert.ok(check.title.length > 5, check.id);
    assert.ok(check.steps.length >= 1, check.id);
  }
});

test("only a fixed list of commands is ever typed into the pill", () => {
  assert.deepEqual(ALLOWED_COMMANDS, [
    "set volume to 30",
    "undo that change",
    "watch how I do this",
    "device",
  ]);
});

test("answers: yes, no, skip and quit, anything else asks again", () => {
  for (const yes of ["y", "Y", " yes ", "YES"])
    assert.equal(parseAnswer(yes), "yes");
  for (const no of ["n", "no", "No"]) assert.equal(parseAnswer(no), "no");
  for (const skip of ["s", "skip", "SKIP"])
    assert.equal(parseAnswer(skip), "skip");
  assert.equal(parseAnswer("q"), "quit");
  assert.equal(parseAnswer("quit"), "quit");
  for (const other of ["", "maybe", "yy", null, undefined, 3])
    assert.equal(parseAnswer(other), null);
});

test("status: nothing passes without evidence", () => {
  assert.equal(decide({}).status, "skipped");
  assert.equal(decide({ person: [] }).status, "skipped");
  assert.equal(decide({ automatic: true }).status, "pass");
  assert.equal(
    decide({ person: [{ question: "Seen?", answer: "yes" }] }).status,
    "pass",
  );
});

test("status: an error, a no or a failed automatic check is a fail", () => {
  const error = decide({ error: "boom", automatic: true });
  assert.deepEqual(error, { status: "fail", reason: "boom" });
  const no = decide({
    automatic: true,
    person: [
      { question: "Pill seen?", answer: "yes" },
      { question: "Glass?", answer: "no" },
    ],
  });
  assert.equal(no.status, "fail");
  assert.match(no.reason, /Glass\?/);
  const auto = decide({
    automatic: false,
    why: "No shortcut press reached the app.",
    person: [{ question: "Stopped?", answer: "yes" }],
  });
  assert.deepEqual(auto, {
    status: "fail",
    reason: "No shortcut press reached the app.",
  });
  assert.equal(decide({ automatic: false }).status, "fail");
});

test("status: a skip answer or a reason to skip is skipped, never a pass", () => {
  const skip = decide({
    automatic: true,
    person: [{ question: "Seen?", answer: "skip" }],
  });
  assert.equal(skip.status, "skipped");
  assert.match(skip.reason, /Seen\?/);
  assert.deepEqual(decide({ skipped: "Not on Windows." }), {
    status: "skipped",
    reason: "Not on Windows.",
  });
  // A no still beats a skip, and a failed automatic check beats a skip.
  assert.equal(
    decide({
      person: [
        { question: "a", answer: "skip" },
        { question: "b", answer: "no" },
      ],
    }).status,
    "fail",
  );
  assert.equal(
    decide({ automatic: false, person: [{ question: "a", answer: "skip" }] })
      .status,
    "fail",
  );
});

test("scrub removes the home folder, the user name, emails and paths", () => {
  assert.equal(
    scrub("Cannot open C:\\Users\\Priya\\code\\app\\results\\x.json", where),
    "Cannot open <app>\\results\\x.json",
  );
  assert.equal(
    scrub("spawn C:\\Users\\Priya\\AppData\\Roaming\\npm\\claude.cmd", where),
    "spawn ~\\AppData\\Roaming\\npm\\claude.cmd",
  );
  assert.equal(
    scrub("c:/users/priya/Desktop/secret.txt failed", where),
    "~/Desktop/secret.txt failed",
  );
  assert.equal(
    scrub("D:\\Users\\Someone\\file and priya@example.com", where),
    "D:\\Users\\<user>\\file and <email>",
  );
  assert.equal(scrub("hello Priya", where), "hello <user>");
  assert.equal(
    scrub("/home/priya/x", { home: "/home/priya", user: "priya" }),
    "~/x",
  );
  assert.equal(scrub("line\u0000one\u001b[31m", where), "line one [31m");
  assert.equal(scrub("x".repeat(900), where).length, 500);
  assert.equal(scrub(undefined, where), "");
  assert.equal(scrub(new Error("bad Priya"), where), "bad <user>");
});

test("scrub keeps short user names from eating ordinary words", () => {
  // A one- or two-letter name would match inside words; only the home
  // folder is removed then.
  assert.equal(
    scrub("at C:\\Users\\al\\x: an alias failed", {
      home: "C:\\Users\\al",
      user: "al",
    }),
    "at ~\\x: an alias failed",
  );
});

test("pickLines keeps only the named labels, scrubbed", () => {
  const output = [
    "Claude Code:    C:\\Users\\Priya\\AppData\\Roaming\\npm\\claude.cmd",
    "Version:        2.1.0 (Claude Code)",
    "State:          ready",
    "Message:        Signed in as priya@example.com",
    "Outcome:         ok",
    "  is_error:      false",
  ].join("\r\n");
  assert.deepEqual(
    pickLines(output, ["Version", "State", "Outcome", "is_error"], where),
    {
      Version: "2.1.0 (Claude Code)",
      State: "ready",
      Outcome: "ok",
      is_error: "false",
    },
  );
  assert.deepEqual(pickLines("", ["State"], where), {});
  assert.deepEqual(pickLines(null, ["State"], where), {});
});

test("idle: under 1% CPU and 300 MB passes, otherwise fails with numbers", () => {
  assert.equal(idleVerdict({ cpu: 0.4, memoryMB: 210 }).automatic, true);
  const cpu = idleVerdict({ cpu: 2.5, memoryMB: 210 });
  assert.equal(cpu.automatic, false);
  assert.match(cpu.why, /2\.5%/);
  const memory = idleVerdict({ cpu: 0.2, memoryMB: 412 });
  assert.equal(memory.automatic, false);
  assert.match(memory.why, /412 MB/);
  const none = idleVerdict({});
  assert.equal(none.automatic, false);
  assert.match(none.why, /No readings/);
});

test("runChecks runs each check, records answers and scrubs errors", async () => {
  const seen = [];
  const list = [
    { id: "a", title: "A", run: async () => ({ automatic: true }) },
    {
      id: "b",
      title: "B",
      run: async () => {
        throw Error("helper at C:\\Users\\Priya\\x died");
      },
    },
    {
      id: "c",
      title: "C",
      run: async (ctx) => ({
        person: [{ question: "Ok?", answer: await ctx.ask("Ok?") }],
        measurements: { note: "Priya", cpu: 0.5 },
      }),
    },
  ];
  const ctx = {
    ask: async (q) => (seen.push(q), "yes"),
    where,
  };
  const results = await runChecks(list, ctx);
  assert.deepEqual(
    results.map((r) => [r.id, r.status]),
    [
      ["a", "pass"],
      ["b", "fail"],
      ["c", "pass"],
    ],
  );
  assert.equal(results[1].reason, "helper at ~\\x died");
  assert.deepEqual(results[2].measurements, { note: "<user>", cpu: 0.5 });
  assert.deepEqual(results[2].answers, [{ question: "Ok?", answer: "yes" }]);
  assert.deepEqual(seen, ["Ok?"]);
});

test("runChecks: quit marks this and every later check skipped", async () => {
  let ran = 0;
  const list = [
    { id: "a", title: "A", run: async () => (ran++, { automatic: true }) },
    {
      id: "b",
      title: "B",
      run: async () => {
        throw new Quit();
      },
    },
    { id: "c", title: "C", run: async () => (ran++, { automatic: true }) },
  ];
  const results = await runChecks(list, { where });
  assert.equal(ran, 1);
  assert.deepEqual(
    results.map((r) => r.status),
    ["pass", "skipped", "skipped"],
  );
  assert.match(results[2].reason, /stopped the kit/);
});

test("runChecks: a check whose needs failed is skipped with the reason", async () => {
  const list = [
    {
      id: "a",
      title: "A",
      run: async () => ({ automatic: false, why: "no app" }),
    },
    {
      id: "b",
      title: "B",
      needs: (ctx) => (ctx.appRunning ? null : "The app isn't running."),
      run: async () => ({ automatic: true }),
    },
  ];
  const results = await runChecks(list, { where, appRunning: false });
  assert.deepEqual(results[1], {
    id: "b",
    title: "B",
    status: "skipped",
    reason: "The app isn't running.",
  });
});

test("buildResults lists every check, unrun ones as skipped, and counts", () => {
  const results = buildResults({
    started: new Date("2026-12-21T09:00:00Z"),
    finished: new Date("2026-12-21T09:40:00Z"),
    app: { name: "app", version: "1.2.3", commit: "abc1234", dirty: false },
    machine: { windows: "10.0.26100", build: "26100" },
    checks: [{ id: "start", title: "x", status: "pass" }],
    options: { idleMinutes: 5, claudeRequest: false },
  });
  assert.equal(results.checks.length, CHECKS.length);
  assert.equal(results.checks[0].status, "pass");
  assert.equal(results.checks[1].status, "skipped");
  assert.equal(results.checks[1].reason, "Not run.");
  assert.deepEqual(results.summary, { pass: 1, fail: 0, skipped: 10 });
  assert.equal(results.app.commit, "abc1234");
  assert.equal(results.kit, 1);
});

test("renderText shows a line per check with its status and reason", () => {
  const text = renderText(
    buildResults({
      started: new Date("2026-12-21T09:00:00Z"),
      finished: new Date("2026-12-21T09:40:00Z"),
      app: { name: "app", version: "1.2.3", commit: "abc1234", dirty: true },
      machine: {
        windows: "10.0.26100",
        build: "26100",
        gpu: ["Intel Iris Xe"],
      },
      checks: [
        {
          id: "start",
          title: "App starts",
          status: "fail",
          reason: "The bar never loaded.",
          measurements: { barLoaded: false },
        },
      ],
      options: {},
    }),
  );
  assert.match(text, /abc1234 \(with local changes\)/);
  assert.match(text, /FAIL\s+1\. App starts/);
  assert.match(text, /The bar never loaded\./);
  assert.match(text, /barLoaded: false/);
  assert.match(text, /SKIPPED\s+2\./);
  assert.match(text, /Intel Iris Xe/);
});

test("stamp and writeResults write one json and one txt", () => {
  assert.equal(
    stamp(new Date("2026-12-21T09:05:07.123Z")),
    "2026-12-21T09-05-07Z",
  );
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "first-hour-test-"));
  try {
    const results = buildResults({
      started: new Date("2026-12-21T09:05:07Z"),
      finished: new Date("2026-12-21T09:06:07Z"),
      app: {},
      machine: {},
      checks: [],
      options: {},
    });
    const files = writeResults(path.join(dir, "results"), results);
    assert.equal(
      path.basename(files.json),
      "first-hour-2026-12-21T09-05-07Z.json",
    );
    assert.equal(
      path.basename(files.txt),
      "first-hour-2026-12-21T09-05-07Z.txt",
    );
    assert.deepEqual(JSON.parse(fs.readFileSync(files.json, "utf8")), results);
    assert.match(fs.readFileSync(files.txt, "utf8"), /SKIPPED/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("the voice check shows five fixed phrases", () => {
  assert.equal(VOICE_PHRASES.length, 5);
  for (const phrase of VOICE_PHRASES) assert.match(phrase, /^[\p{L} ]+$/u);
});

test("the voice summary keeps numbers only and WER over all words", () => {
  const summary = voiceSummary([
    { errors: 1, words: 4, endToText: 400, endToFirstWord: 1200 },
    { errors: 0, words: 2, endToText: 300, endToFirstWord: null },
    { heard: false },
  ]);
  assert.deepEqual(summary, {
    phrases: 3,
    heard: 2,
    words: 6,
    wer: 0.167,
    endToTextMedianMs: 300,
    endToTextMaxMs: 400,
    endToFirstWordMedianMs: 1200,
    endToFirstWordMaxMs: 1200,
  });
  assert.deepEqual(voiceSummary([]), {
    phrases: 0,
    heard: 0,
    words: 0,
    wer: null,
    endToTextMedianMs: null,
    endToTextMaxMs: null,
    endToFirstWordMedianMs: null,
    endToFirstWordMaxMs: null,
  });
  // Text that slips into a row is never copied into the summary.
  const leaked = voiceSummary([
    { errors: 0, words: 1, endToText: 1, heardText: "secret", reference: "x" },
  ]);
  assert.doesNotMatch(JSON.stringify(leaked), /secret/);
});

test("one voice row: errors against the typed words, new times only", () => {
  const { voiceRow } = require("../scripts/first-hour-lib");
  const series = new Map([
    ["voice.endToText", [900, 410]],
    ["voice.endToFirstWord", [2000]],
  ]);
  const since = { "voice.endToText": 1, "voice.endToFirstWord": 1 };
  const row = voiceRow({
    reference: "volume thoda kam karo",
    heard: "volume thoda come karo",
    series,
    since,
  });
  // The words themselves are not in the row.
  assert.deepEqual(row, {
    heard: true,
    errors: 1,
    words: 4,
    endToText: 410,
    endToFirstWord: null,
  });
  assert.deepEqual(
    voiceRow({ reference: "x", heard: undefined, series, since }),
    { heard: false },
  );
});
