const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough, Writable } = require("node:stream");
const {
  check,
  folder,
  markSheet,
  questions,
  total,
  verdict,
} = require("../scripts/sight-check");
const {
  consent,
  turnOnPictures,
  pictureConsent,
} = require("../scripts/claude-probe");

const secrets = ["person@example.com", "Secret Org 7f3a", "0b6f2c1e-session"];
const sheetAnswer =
  "FIRST: 14:9 | LAST: 17:9 | SUBTITLE: “Meet me at the old lamp house after nine.” | MOVED: the orange triangle, from the left to the right | ORDER: subtitle, score, lamp";

// A made-up claude: it says how it started at once and answers when its
// message has arrived, so a waiting process waits like the real one, or
// with spares: false ends by itself before its message.
function fakeClaude(answer = rightAnswer, { spares = true } = {}) {
  const requests = [];
  const spawn = (file, args) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    const write = (event) => child.stdout.write(JSON.stringify(event) + "\n");
    let input = "";
    let closed = false;
    const close = () => {
      if (closed) return;
      closed = true;
      setImmediate(() => child.emit("close", 0, null));
    };
    child.kill = close;
    child.stdin = new Writable({
      write(chunk, encoding, done) {
        input += String(chunk);
        done();
      },
      final(done) {
        done();
        const text = input.startsWith("{")
          ? JSON.parse(input).message.content.at(-1).text
          : input;
        const request = {
          n: requests.length + 1,
          args,
          text,
          image: input.includes('"type":"image"'),
          model: args[args.indexOf("--model") + 1],
          respond,
          end: close,
        };
        requests.push(request);
        const reply = answer(request);
        if (reply !== null) setImmediate(() => respond(reply));
      },
    });
    // A list is what it says instead of an answer.
    const respond = (reply) => {
      if (Array.isArray(reply)) return reply.forEach(write);
      if (typeof reply === "string")
        write({
          type: "stream_event",
          event: {
            type: "content_block_delta",
            delta: {
              type: "input_json_delta",
              partial_json: JSON.stringify({ answer: reply, steps: [] }),
            },
          },
        });
      write({
        type: "result",
        subtype: "success",
        is_error: false,
        session_id: secrets[2],
        ...(typeof reply === "string"
          ? { structured_output: { answer: reply, steps: [] } }
          : reply),
      });
    };
    write({
      type: "system",
      subtype: "init",
      apiKeySource: "none",
      tools: [],
      email: secrets[0],
      organization: secrets[1],
    });
    if (!spares) setImmediate(() => input || close());
    return child;
  };
  return { spawn, requests };
}
function rightAnswer({ text }) {
  if (text.includes("2 by 2 grid of four squares"))
    return "red, green, blue, yellow";
  if (text.includes("SUBTITLE:")) return sheetAnswer;
  return questions.find(({ ask }) => text.includes(ask)).want;
}

async function run(t, { answer, spares, argv, dir, ...more } = {}) {
  dir ??= fs.mkdtempSync(path.join(os.tmpdir(), "aether-sight-test-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const fake = fakeClaude(answer, { spares });
  const said = [];
  const did = [];
  const code = await check({
    argv: argv ?? [consent, turnOnPictures],
    env: { PATH: "/usr/bin" },
    find: () => ({ file: "/fake/bin/claude" }),
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.353 (Claude Code)\n" }
        : { code: 0, stdout: '{"authMethod":"claude.ai"}' },
    spawn: (...args) => {
      did.push(["sent", said.join("\n")]);
      return fake.spawn(...args);
    },
    random: () => 0,
    // Long enough for the fake to say how it started.
    pause: () => new Promise((resolve) => setTimeout(resolve, 5)),
    save: {
      record: (version) => did.push(["record " + version]),
      forget: () => did.push(["forget"]),
    },
    say: (line) => said.push(line),
    dir,
    ...more,
  });
  const files = fs.readdirSync(dir);
  const raw = files.length ? fs.readFileSync(path.join(dir, files[0])) : "";
  return {
    code,
    did,
    files,
    raw: String(raw),
    saved: raw && JSON.parse(raw),
    text: said.join("\n"),
    requests: fake.requests,
  };
}

test("without the consent flag it prints the plan and the command and sends nothing", async (t) => {
  for (const argv of [[], [turnOnPictures]]) {
    const out = await run(t, { argv });
    assert.equal(out.code, 2);
    assert.deepEqual(out.did, []);
    assert.deepEqual(out.files, []);
    assert.match(out.text, /35 requests/);
    assert.match(out.text, /Nothing on your real screen is captured/);
    // The command it prints turns pictures on, so it says what that means.
    for (const line of pictureConsent) assert.ok(out.text.includes(line), line);
    assert.ok(
      out.text.includes(
        `node scripts/sight-check.js ${consent} ${turnOnPictures}`,
      ),
    );
  }
});

test("the whole check sends 35 requests, says so first and saves numbers only", async (t) => {
  const out = await run(t);
  assert.equal(out.code, 0, out.text);
  assert.equal(total, 35);
  assert.equal(out.requests.length, 35);
  // The number, the picture consent and the real screen, before anything.
  const before = out.did.find(([what]) => what === "sent")[1];
  assert.match(before, /35 requests/);
  assert.match(before, /Nothing on your real screen is captured/);
  for (const line of pictureConsent) assert.ok(before.includes(line), line);
  assert.ok(out.did.some(([what]) => what === "record 2.1.353"));

  const speed = out.requests.slice(1, 33);
  const count = (model, image, waiting) =>
    speed.filter(
      (r) =>
        r.model === model &&
        r.image === image &&
        r.args.includes("--input-format") === waiting,
    ).length;
  // A picture always goes as stream-json, so P2 and P3 count together here.
  assert.equal(count("sonnet", true, true), 8);
  assert.equal(count("haiku", true, true), 16);
  assert.equal(count("haiku", false, false), 8);
  // Each round of four has every arm, and no two requests are the same
  // words, so none is answered from Claude's own cache of another.
  for (let i = 0; i < 32; i += 4)
    assert.equal(
      speed.slice(i, i + 4).filter((r) => r.image && r.model === "haiku")
        .length,
      2,
    );
  assert.equal(new Set(speed.map((r) => r.text)).size, 32);
  for (const r of out.requests.slice(33)) {
    assert.equal(r.model, "sonnet");
    assert.equal(r.image, true);
  }

  assert.match(out.text, /P1 .*right 8 of 8/);
  assert.match(out.text, /P2 .*right 8 of 8/);
  assert.match(out.text, /W .*right 8 of 8/);
  assert.match(out.text, /0\.2 s/);
  assert.match(out.text, /Keep it as it is/);
  assert.match(out.text, /2x2: 5 of 5 right/);
  assert.match(out.text, /Both sheets did equally well/);

  assert.match(out.files[0], /^sight-check-[\dTZ-]+\.json$/);
  assert.equal(out.saved.sent, 35);
  assert.equal(out.saved.stopped, null);
  const by = (arm) => out.saved.tries.filter((row) => row.arm === arm);
  assert.ok(by("P1").every((row) => row.waiting && row.right));
  assert.ok(by("P2").every((row) => row.waiting));
  assert.ok(by("P3").every((row) => !row.waiting));
  assert.ok(by("W").every((row) => !row.waiting && row.first <= row.whole));
  for (const hidden of [
    ...secrets,
    "/fake/bin",
    "Ilsa",
    "triangle",
    out.files[0] && os.homedir(),
  ]) {
    assert.ok(!out.raw.includes(hidden), hidden);
    if (hidden !== "triangle") assert.ok(!out.text.includes(hidden), hidden);
  }
});

test("wrong colours or a failed first run stop everything", async (t) => {
  const wrong = await run(t, { answer: () => "blue, blue, blue, blue" });
  assert.equal(wrong.code, 1);
  assert.equal(wrong.requests.length, 1);
  assert.match(wrong.text, /Image seen: +no/);
  assert.match(wrong.text, /Nothing more was sent/);
  assert.ok(wrong.did.some(([what]) => what === "forget"));
  assert.equal(wrong.saved.sight, false);

  const failed = await run(t, {
    answer: () => ({ subtype: "error_during_execution" }),
  });
  assert.equal(failed.code, 1);
  assert.equal(failed.requests.length, 1);
  assert.match(failed.text, /Outcome: +error/);

  const noFolder = await run(t, { save: null });
  assert.equal(noFolder.requests.length, 0);
  assert.equal(noFolder.code, 1);
  assert.match(noFolder.text, /data folder isn’t on this computer/);
});

test("without --turn-on-pictures it runs and writes no record", async (t) => {
  const out = await run(t, { argv: [consent] });
  assert.equal(out.code, 0);
  assert.equal(out.requests.length, 35);
  assert.ok(out.did.every(([what]) => what === "sent"));
  assert.ok(!out.text.includes(pictureConsent[0]));
});

test("a usage limit stops at once with the partial results, and is never retried", async (t) => {
  const out = await run(t, {
    answer: (r) =>
      r.n === 7
        ? { is_error: true, result: "You've hit your usage limit" }
        : rightAnswer(r),
  });
  assert.equal(out.code, 1);
  assert.equal(out.requests.length, 7);
  assert.match(out.text, /usage limit/);
  assert.match(out.text, /7 of 35 requests/);
  assert.match(out.text, /P1 .*right \d of \d/);
  assert.match(out.text, /No verdict/);
  assert.equal(out.saved.stopped, "limitReached");
  assert.equal(out.saved.tries.length, 5);
});

test("a lost sign-in stops before the next request", async (t) => {
  let checks = 0;
  const out = await run(t, {
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.353\n" }
        : ++checks < 4
          ? { code: 0, stdout: '{"authMethod":"claude.ai"}' }
          : { code: 1, stdout: '{"loggedIn":false}' },
  });
  assert.equal(out.requests.length, 3);
  assert.equal(out.saved.stopped, "notSignedIn");
});

test("Ctrl+C and the time limit end the request in flight", async (t) => {
  for (const at of [1, 4, 34]) {
    const controller = new AbortController();
    const out = await run(t, {
      signal: controller.signal,
      answer: (r) =>
        r.n === at
          ? (setImmediate(() => controller.abort()), null)
          : rightAnswer(r),
    });
    assert.equal(out.code, 1);
    assert.equal(out.requests.length, at);
    assert.match(out.text, /Stopped by you/);
    assert.equal(out.saved.stopped, "cancelled");
    assert.ok(
      !out.did.some(([what]) => at === 1 && /record|forget/.test(what)),
    );
  }
  const late = await run(t, {
    limitMs: 300,
    answer: (r) => (r.n === 3 ? null : rightAnswer(r)),
  });
  assert.equal(late.requests.length, 3);
  assert.match(late.text, /15 minutes/);
  assert.equal(late.saved.stopped, "timeLimit");
});

const retry = (error) => ({ type: "system", subtype: "api_retry", error });

test("a time-out while Claude Code waits out a rate limit is a usage limit", async (t) => {
  const out = await run(t, {
    timeoutMs: 300,
    answer: (r) => (r.n < 4 ? rightAnswer(r) : [retry("rate_limit")]),
  });
  assert.equal(out.code, 1);
  assert.equal(out.requests.length, 4);
  assert.match(out.text, /usage limit/);
  assert.equal(out.saved.stopped, "limitReached");

  // Output after the retry means the limit was over: only a late answer.
  const late = await run(t, {
    timeoutMs: 300,
    answer: (r) =>
      r.n === 4 ? [retry("rate_limit"), { type: "assistant" }] : rightAnswer(r),
  });
  assert.equal(late.code, 0, late.text);
  assert.equal(late.requests.length, 35);
  assert.equal(late.saved.tries.filter((row) => !row.right).length, 1);
});

test("a right answer that arrives as the owner stops turns nothing on", async (t) => {
  const controller = new AbortController();
  const out = await run(t, {
    signal: controller.signal,
    answer: (r) => {
      r.respond(rightAnswer(r));
      controller.abort();
      return null;
    },
  });
  assert.equal(out.requests.length, 1);
  assert.deepEqual(
    out.did.map(([what]) => what),
    ["sent"],
  );
  assert.match(out.text, /Pictures: +not changed/);
  assert.match(out.text, /Stopped by you/);
});

test("one outage is a failed try without a time; two in a row stop the check", async (t) => {
  const busy = { is_error: true, result: "API Error: 529 overloaded" };
  const one = await run(t, {
    answer: (r) => ([5, 30].includes(r.n) ? busy : rightAnswer(r)),
  });
  assert.equal(one.code, 0, one.text);
  assert.equal(one.requests.length, 35);
  assert.doesNotMatch(one.text, /No verdict/);
  const failed = one.saved.tries.filter((row) => row.failed);
  assert.equal(failed.length, 2);
  assert.match(one.text, /right 6 of 8, 2 not answered/);
  for (const row of failed) {
    assert.equal(row.failed, "unavailable");
    assert.equal(row.right, false);
    // Failing fast must not make an arm look fast.
    assert.equal(row.whole, null);
  }

  const two = await run(t, {
    answer: (r) => (r.n >= 30 ? busy : rightAnswer(r)),
  });
  assert.equal(two.code, 1);
  assert.equal(two.requests.length, 31);
  assert.equal(two.saved.stopped, "unavailable");

  // A waiting process that breaks doesn't cost the other tries theirs.
  const crash = await run(t, {
    answer: (r) => (r.n === 2 ? (r.end(), null) : rightAnswer(r)),
  });
  assert.equal(crash.code, 0, crash.text);
  assert.equal(crash.saved.tries[0].failed, "crashed");
  assert.equal(crash.saved.arms.P1.waiting, 8);
  assert.equal(crash.saved.arms.P2.waiting, 8);

  // A sheet without an answer says nothing about the other one.
  const sheet = await run(t, {
    answer: (r) => (r.n === 35 ? busy : rightAnswer(r)),
  });
  assert.equal(sheet.code, 0);
  assert.match(sheet.text, /3x3: no answer/);
  assert.doesNotMatch(sheet.text, /did better|equally well/);
});

test("waiting processes that end unused give no verdict", async (t) => {
  const out = await run(t, { spares: false });
  assert.equal(out.requests.length, 35);
  assert.match(out.text, /P1 .*waiting process used 0 times/);
  assert.match(out.text, /No verdict: .*waiting process/);
  assert.doesNotMatch(out.text, /wins?:/);
});

test("an unusable answer counts as wrong and the check goes on", async (t) => {
  const out = await run(t, {
    answer: (r) => (r.n === 5 ? { structured_output: 1 } : rightAnswer(r)),
  });
  assert.equal(out.code, 0);
  assert.equal(out.requests.length, 35);
  assert.equal(out.saved.tries.filter((row) => !row.right).length, 1);
});

test("the verdict follows the saved design", () => {
  const arm = (whole, right = 8) => ({
    tries: 8,
    right,
    whole,
    waiting: 8,
  });
  const says = (P1, P2, P3, W) => verdict({ P1, P2, P3, W }).join(" ");
  const slow = arm(5000);
  const keep = /^Keep it as it is/;
  const fast = /fast tier with a picture wins/;
  const words = /Words win/;
  assert.match(says(arm(5000), arm(4501), arm(4900), slow), keep);
  assert.match(says(arm(5000), arm(4500), arm(4900), slow), fast);
  assert.match(says(arm(5000), arm(4900), arm(4500), slow), fast);
  // Faster but with fewer right answers.
  assert.match(says(arm(5000), arm(3000, 7), arm(3000, 7), slow), keep);
  // Words: 0.2 s for reading, then 0.5 s under every accurate picture arm.
  assert.match(says(arm(5000), arm(4000), arm(4900), arm(3300)), words);
  const close = says(arm(5000), arm(4000), arm(4900), arm(3301));
  assert.match(close, fast);
  assert.doesNotMatch(close, words);
  // A wrong picture arm isn't one words have to beat.
  assert.match(says(arm(5000), arm(3000, 2), arm(4900), arm(4000)), words);
  assert.match(says(arm(5000), arm(4900), arm(4900), arm(1000, 7)), keep);
  // Nothing right is no win, and an unfinished run has no verdict.
  assert.match(
    says(arm(5000, 0), arm(1000, 0), arm(1000, 0), arm(500, 0)),
    keep,
  );
  assert.match(says(arm(5000, 0), arm(5000, 0), arm(5000, 0), arm(500)), keep);
  assert.match(
    says(arm(5000), { ...arm(1000), tries: 7 }, arm(5000), slow),
    /No verdict/,
  );
  // Words must be as accurate as the best picture arm, not only P1.
  const less = says(arm(5000, 5), arm(4000), arm(4000), arm(3000, 5));
  assert.match(less, fast);
  assert.doesNotMatch(less, words);
  // P1 and P2 are only what they say when every try had its process.
  for (const i of [0, 1]) {
    const all = [arm(5000), arm(1000), arm(5000), slow];
    all[i].waiting = 7;
    assert.match(says(...all), /No verdict: .*7 of 8/);
  }
});

test("each part of a sheet is marked by itself", () => {
  const all = (value) => ({
    first: value,
    last: value,
    subtitle: value,
    moved: value,
    order: value,
  });
  assert.deepEqual(markSheet(sheetAnswer), all(true));
  assert.deepEqual(markSheet(sheetAnswer.replaceAll(" | ", "\n")), all(true));
  assert.deepEqual(markSheet("I can't see it."), all(false));
  const wrong = (from, to) => markSheet(sheetAnswer.replace(from, to));
  assert.deepEqual(wrong("14:9", "14:8"), { ...all(true), first: false });
  assert.deepEqual(wrong("17:9", "117:9"), { ...all(true), last: false });
  assert.deepEqual(wrong("after nine", "at nine"), {
    ...all(true),
    subtitle: false,
  });
  assert.deepEqual(wrong("the left to the right", "the right to the left"), {
    ...all(true),
    moved: false,
  });
  assert.deepEqual(wrong("orange triangle", "blue circle"), {
    ...all(true),
    moved: false,
  });
  assert.deepEqual(
    wrong("to the right", "to the right (the blue circle stayed)"),
    all(true),
  );
  // Right answers in other words.
  for (const [from, to] of [
    ["14:9", "LUMO 14, TARN 9"],
    ["17:9", "LUMO 17 : 9 TARN"],
    ["14:9", "14 to 9"],
    ["FIRST:", "**First**:"],
    ["FIRST:", "First score:"],
    ["FIRST:", "Here you are.\nFIRST:"],
    ["subtitle, score, lamp", "\n1. subtitle\n2. score\n3. lamp"],
    ["from the left to", "from left, past the blue circle, to"],
  ])
    assert.deepEqual(wrong(from, to), all(true), to);
  const bare = sheetAnswer.replace(/[A-Z]{4,}: /g, "");
  assert.deepEqual(markSheet(bare), all(true));
  assert.deepEqual(markSheet(bare.replaceAll(" | ", "\n")), all(true));
  // And wrong ones that mention the right shape or number.
  for (const said of [
    "the blue circle, from the left to the right",
    "the triangle stayed, the blue circle went from left to right",
    "the orange triangle, from the right, past the left, to the right",
  ])
    assert.equal(
      wrong("the orange triangle, from the left to the right", said).moved,
      false,
      said,
    );
  assert.equal(wrong("17:9", "LUMO 14, TARN 9").last, false);
  assert.equal(wrong("14:9", "LUMO 17, TARN 9").first, false);
  assert.deepEqual(wrong("subtitle, score", "score, subtitle"), {
    ...all(true),
    order: false,
  });
});

test("the pictures are small, the size Aether sends, and hold the answers", () => {
  const size = (name) => {
    const jpeg = fs.readFileSync(path.join(folder, name));
    const at = jpeg.indexOf(Buffer.from([0xff, 0xc0]));
    return [jpeg.readUInt16BE(at + 7), jpeg.readUInt16BE(at + 5), jpeg.length];
  };
  const pictures = ["page.jpg", "sheet-2x2.jpg", "sheet-3x3.jpg"].map(size);
  assert.deepEqual(
    pictures.map(([w, h]) => w + "x" + h),
    ["1440x810", "1920x1080", "1920x1080"],
  );
  assert.ok(pictures.reduce((sum, p) => sum + p[2], 0) < 900 * 1024);
  const text = fs.readFileSync(path.join(folder, "page.txt"), "utf8");
  // A request is cut at 5000 characters; the question needs some of them.
  assert.ok(text.length < 4500);
  for (const { want } of questions) assert.ok(text.includes(want), want);
});
