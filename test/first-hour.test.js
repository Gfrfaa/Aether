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
  Retry,
  parseChoice,
  askChoice,
  ENTER_HELP,
  YN_HELP,
  uiaVerdict,
  tier1Evidence,
  cpuLoadPercent,
  machineReading,
  memorySplit,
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

// ---- Feedback from the first real run (head fc9c261) ------------------------

const scripted = (...lines) => {
  const asked = [];
  const said = [];
  return {
    asked,
    said,
    read: async (prompt) => (asked.push(prompt), lines.shift() ?? "q"),
    say: (text) => said.push(text),
  };
};

test("Enter prompts take only Enter, s, r or q: 'n', 'y' and the rest ask again", async () => {
  assert.equal(parseChoice("", "enter"), "enter");
  assert.equal(parseChoice("  ", "enter"), "enter");
  assert.equal(parseChoice("s", "enter"), "skip");
  assert.equal(parseChoice("SKIP", "enter"), "skip");
  assert.equal(parseChoice("r", "enter"), "retry");
  assert.equal(parseChoice("q", "enter"), "quit");
  for (const other of ["n", "no", "y", "yes", "x", "enter", null, 3])
    assert.equal(parseChoice(other, "enter"), null, String(other));
  const io = scripted("n", "y", "x", "");
  assert.equal(await askChoice("enter", "Go on.", io), "enter");
  assert.equal(io.asked.length, 4);
  assert.equal(io.said.filter((t) => /Enter/.test(t)).length >= 3, true);
});

test("y/n prompts take only y, n, s, r or q; Enter alone asks again", async () => {
  assert.equal(parseChoice("y", "yn"), "yes");
  assert.equal(parseChoice("no", "yn"), "no");
  assert.equal(parseChoice("r", "yn"), "retry");
  for (const other of ["", "  ", "maybe", "ok"])
    assert.equal(parseChoice(other, "yn"), null, other);
  const io = scripted("", "ok", "y");
  assert.equal(await askChoice("yn", "Seen?", io), "yes");
  assert.equal(io.asked.length, 3);
});

test("a reminder of s, r and q comes before every prompt", async () => {
  assert.match(ENTER_HELP, /Enter = continue/);
  assert.match(ENTER_HELP, /s = skip this check/);
  assert.match(ENTER_HELP, /r = run this check again/);
  assert.match(ENTER_HELP, /q = stop the kit/);
  assert.match(YN_HELP, /y = yes, n = no/);
  assert.match(YN_HELP, /s = skip this check/);
  assert.match(YN_HELP, /r = run this check again/);
  const a = scripted("");
  await askChoice("enter", "Go on.", a);
  assert.equal(a.said[0], "  " + ENTER_HELP);
  const b = scripted("y");
  await askChoice("yn", "Seen?", b);
  assert.equal(b.said[0], "  " + YN_HELP);
});

test("q stops the kit and r asks for another run, at both kinds of prompt", async () => {
  await assert.rejects(askChoice("enter", "x", scripted("q")), Quit);
  await assert.rejects(askChoice("yn", "x", scripted("quit")), Quit);
  await assert.rejects(askChoice("enter", "x", scripted("r")), Retry);
  await assert.rejects(askChoice("yn", "x", scripted("r")), Retry);
});

test("runChecks: r runs the same check again, from the start, and keeps the last result", async () => {
  let tries = 0;
  const list = [
    {
      id: "a",
      title: "A",
      run: async () => {
        if (++tries === 1) throw new Retry();
        return { automatic: true };
      },
    },
    { id: "b", title: "B", run: async () => ({ automatic: true }) },
  ];
  const results = await runChecks(list, { where });
  assert.equal(tries, 2);
  assert.deepEqual(
    results.map((r) => [r.id, r.status]),
    [
      ["a", "pass"],
      ["b", "pass"],
    ],
  );
});

test("runChecks: every check can be run again, and s still skips", async () => {
  for (const check of CHECKS) {
    let tries = 0;
    const results = await runChecks(
      [
        {
          id: check.id,
          title: check.title,
          run: async () => {
            if (++tries < 3) throw new Retry();
            return { skipped: "You skipped this check." };
          },
        },
      ],
      { where },
    );
    assert.equal(tries, 3, check.id);
    assert.equal(results[0].status, "skipped");
  }
});

test("uia: scored from what the helper returned, never from a key press", () => {
  const roles = { button: 1, edit: 1, text: 1 };
  assert.equal(
    uiaVerdict({ answered: true, before: true, after: true, roles }).automatic,
    true,
  );
  const none = uiaVerdict({ answered: false, before: true, after: true });
  assert.equal(none.automatic, false);
  assert.match(none.why, /no answer/);
  const empty = uiaVerdict({
    answered: true,
    before: true,
    after: true,
    roles: { text: 4 },
  });
  assert.equal(empty.automatic, false);
  assert.match(empty.why, /button and text box/);
  const behind = uiaVerdict({ answered: true, before: false, roles });
  assert.equal(behind.automatic, false);
  assert.match(behind.why, /in front/);
  const left = uiaVerdict({
    answered: true,
    before: true,
    after: false,
    roles,
  });
  assert.equal(left.automatic, false);
});

test("tier1: the person's two yes answers pass; the pill's text never overrides them", () => {
  const person = [
    { question: "Did the volume move to 30?", answer: "yes" },
    { question: "Is the volume back?", answer: "yes" },
  ];
  const e = tier1Evidence({
    person,
    pillMentioned30: false,
    journal: ["done", "undone"],
  });
  assert.equal(e.automatic, undefined);
  assert.equal(decide(e).status, "pass");
  assert.deepEqual(e.measurements, {
    personSaysVolumeMoved: "yes",
    personSaysVolumeBack: "yes",
    pillMentioned30: false,
    journalOutcomes: ["done", "undone"],
  });
  // A no is still a fail, and nothing is a pass without the two answers.
  assert.equal(
    decide(tier1Evidence({ person: [{ ...person[0], answer: "no" }] })).status,
    "fail",
  );
  const skippedSecond = tier1Evidence({
    person: [person[0], { ...person[1], answer: "skip" }],
  });
  assert.equal(decide(skippedSecond).status, "skipped");
  assert.equal(decide(tier1Evidence({ person: [] })).status, "skipped");
  // Journal outcome codes only, never values.
  const odd = tier1Evidence({
    person,
    journal: ["done", "C:\\x", 30, "undone"],
  });
  assert.deepEqual(odd.measurements.journalOutcomes, ["done", "undone"]);
});

test("cpuLoadPercent: busy share between two os.cpus() readings", () => {
  const t = (idle, busy) => ({
    times: { idle, user: busy, nice: 0, sys: 0, irq: 0 },
  });
  assert.equal(
    cpuLoadPercent([t(100, 0), t(100, 0)], [t(150, 50), t(100, 100)]),
    75,
  );
  assert.equal(cpuLoadPercent([t(1, 1)], [t(1, 1)]), null);
  assert.equal(cpuLoadPercent([], []), null);
});

test("machineReading: the machine's own numbers, side by side with the app's", () => {
  const r = machineReading({
    totalBytes: 16 * 2 ** 30,
    freeBytes: 4 * 2 ** 30,
    cpuPercent: 37.456,
    appWorkingSetMB: 812.34,
    appProcesses: 6,
    sheet: { cpuPercent: 12, memoryUsedPercent: 70, memoryTotalGB: 16 },
  });
  assert.deepEqual(r, {
    machineMemoryUsedPercent: 75,
    machineMemoryTotalGB: 16,
    machineMemoryFreeGB: 4,
    machineCpuPercent: 37.5,
    deviceSheetCpuPercent: 12,
    deviceSheetMemoryUsedPercent: 70,
    deviceSheetMemoryTotalGB: 16,
    appWorkingSetMB: 812.3,
    appProcesses: 6,
  });
  assert.equal(machineReading({}).machineMemoryUsedPercent, null);
});

test("memorySplit: tells the machine apart from Aether", () => {
  const machine = memorySplit({
    totalBytes: 8 * 2 ** 30,
    freeBytes: 0.5 * 2 ** 30,
    appWorkingSetMB: 250,
  });
  assert.equal(machine.systemMemoryUsedPercent, 93.8);
  assert.equal(machine.appWorkingSetMB, 250);
  assert.equal(machine.appShareOfSystemPercent, 3.1);
  assert.match(machine.reading, /machine/);
  const aether = memorySplit({
    totalBytes: 8 * 2 ** 30,
    freeBytes: 0.5 * 2 ** 30,
    appWorkingSetMB: 4000,
  });
  assert.match(aether.reading, /Aether/);
  const fine = memorySplit({
    totalBytes: 16 * 2 ** 30,
    freeBytes: 12 * 2 ** 30,
    appWorkingSetMB: 200,
  });
  assert.match(fine.reading, /normal/);
  assert.equal(memorySplit({}).systemMemoryUsedPercent, null);
});

test("the voice check says it needs the microphone and takes about 3 minutes", () => {
  const voice = CHECKS.find((c) => c.id === "voice");
  const text = voice.steps.join(" ");
  assert.match(text, /microphone/);
  assert.match(text, /about 3 minutes/);
});

test("Enter prompts never accept 'y' to continue (strict and consistent)", () => {
  assert.equal(parseChoice("y", "enter"), null);
});

// D24: sending screen pictures is a consent of its own.
test("only a yes to its own question lets the kit turn pictures on", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "scripts", "first-hour.js"),
    "utf8",
  );
  const { turnOnPictures } = require("../scripts/claude-probe");
  assert.equal(source.split(turnOnPictures).length, 2, "named once");
  assert.ok(source.includes(`const picturesFlag = "${turnOnPictures}";`));
  assert.equal(source.split("picturesFlag").length, 3, "used once");
  assert.match(source, /pictures === "yes" \? \[picturesFlag\] : \[\]/);
  assert.match(source, /const pictures = await ask\(picturesQuestion\)/);
  assert.match(
    source,
    /send a picture of your screen to Claude \(Anthropic\) with each request to Claude, until you delete %APPDATA%\\\\Aether\\\\claude-image\.json/,
  );
  // The question names what else a yes means.
  const question = /const picturesQuestion =\s+"([^"]+)"/.exec(source)[1];
  assert.match(question, /whole screen/);
  assert.match(question, /an app Aether leaves alone/);
  assert.match(question, /propose clicks and typing/);
  assert.match(question, /up to a minute/);
  // It is the one answer that reaches past the fresh test profile.
  assert.match(question, /your own Aether, not the test profile/);
  const guide = fs.readFileSync(
    path.join(__dirname, "..", "docs", "FIRST-HOUR.md"),
    "utf8",
  );
  assert.match(guide, /%APPDATA%\\Aether\\claude-image\.json/);
  assert.match(guide, /your own Aether, not the test profile/);
});
