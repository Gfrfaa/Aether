const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough, Writable } = require("node:stream");
const { execFile } = require("node:child_process");
const {
  probe,
  consent,
  gridPng,
  namesColours,
  pickColours,
  colours,
  initFields,
  resultFields,
} = require("../scripts/claude-probe");
const { claudeArgs } = require("../app/intelligence/claude-code");

const script = path.join(__dirname, "..", "scripts", "claude-probe.js");
// Values a real run could hold. None of them may ever be printed.
const secrets = [
  "person@example.com",
  "Secret Org 7f3a",
  "0b6f2c1e-uuid-session",
  "sk-ant-fake-9c1d",
  "claude-secret-model",
  "The reply text 42",
];

// A fake claude behind an injected spawn: plays the given lines and exits.
function fakeSpawn(lines, { stderr = "", code = 0 } = {}) {
  const calls = [];
  const spawn = (file, args, options) => {
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    let input = "";
    child.stdin = new Writable({
      write(chunk, encoding, callback) {
        input += String(chunk);
        callback();
      },
    });
    let closed = false;
    const close = (exit, signal) => {
      if (closed) return;
      closed = true;
      setImmediate(() => child.emit("close", exit, signal));
    };
    child.kill = (signal) => close(null, signal);
    calls.push({ file, args, options, input: () => input });
    setImmediate(() => {
      if (stderr) child.stderr.write(stderr);
      for (const line of lines) child.stdout.write(JSON.stringify(line) + "\n");
      child.stdout.end();
      child.stdout.once("end", () => close(code, null));
      child.stdout.resume();
    });
    return child;
  };
  return { spawn, calls };
}
const found = () => ({ file: "/fake/bin/claude" });
// The subscription guard's check, answering "signed in with the subscription".
const exec = async (file, args) =>
  args[0] === "--version"
    ? { code: 0, stdout: "2.1.353 (Claude Code)\n" }
    : { code: 0, stdout: '{"authMethod":"claude.ai"}' };

test("the probe refuses to run without the consent flag and starts nothing", async () => {
  const fake = fakeSpawn([]);
  let looked = false;
  const { code, lines } = await probe({
    argv: [],
    find: () => ((looked = true), found()),
    spawn: fake.spawn,
  });
  assert.equal(code, 2);
  assert.equal(looked, false);
  assert.equal(fake.calls.length, 0);
  const text = lines.join("\n");
  // It says what it would do before anything else.
  assert.match(lines[0], /Aether Claude probe/);
  assert.match(text, /ONE short request/);
  assert.match(text, new RegExp(consent));
  assert.match(text, /Not run/);
});

test("run as a program without the flag, it exits 2 and never runs claude", async () => {
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), "aether-probe-"));
  const marker = path.join(bin, "ran");
  const fakeClaude = path.join(bin, "claude");
  fs.writeFileSync(
    fakeClaude,
    "#!" +
      process.execPath +
      "\nrequire('node:fs').writeFileSync(" +
      JSON.stringify(marker) +
      ", 'x');\n",
  );
  fs.chmodSync(fakeClaude, 0o755);
  try {
    const result = await new Promise((resolve) =>
      execFile(
        process.execPath,
        [script],
        {
          env: {
            PATH: bin + path.delimiter + path.dirname(process.execPath),
            HOME: bin,
            USERPROFILE: bin,
          },
        },
        (error, stdout) => resolve({ code: error ? error.code : 0, stdout }),
      ),
    );
    assert.equal(result.code, 2);
    assert.match(result.stdout, /Not run/);
    assert.equal(fs.existsSync(marker), false);
  } finally {
    fs.rmSync(bin, { recursive: true, force: true });
  }
});

test("with the flag it makes one request and prints names, never values", async () => {
  const fake = fakeSpawn([
    {
      type: "system",
      subtype: "init",
      apiKeySource: "none",
      permissionMode: "default",
      tools: [],
      session_id: secrets[2],
      model: secrets[4],
      email: secrets[0],
      organization: secrets[1],
      [secrets[0]]: 1,
    },
    {
      type: "stream_event",
      event: {
        type: "content_block_delta",
        delta: { type: "text_delta", text: secrets[5] },
      },
    },
    {
      type: "result",
      subtype: "success",
      is_error: false,
      result: secrets[5],
      session_id: secrets[2],
      api_key: secrets[3],
      structured_output: { answer: "Red, green, blue, yellow.", steps: [] },
    },
  ]);
  const { code, lines } = await probe({
    argv: [consent],
    find: found,
    exec,
    spawn: fake.spawn,
    random: () => 0,
    env: { PATH: "/usr/bin", ANTHROPIC_API_KEY: secrets[3] },
  });
  const text = lines.join("\n");
  assert.equal(code, 0, text);
  assert.equal(fake.calls.length, 1);
  assert.deepEqual(fake.calls[0].args, claudeArgs({ mode: "image" }));
  assert.ok(!("ANTHROPIC_API_KEY" in fake.calls[0].options.env));
  assert.match(
    JSON.parse(fake.calls[0].input()).message.content[0].type,
    /image/,
  );
  for (const secret of secrets) assert.ok(!text.includes(secret), secret);
  // Second review, item 9: this used to expect "email" and "organization"
  // to be printed. Only names on a known list are printed now; the other
  // three (email, organization and the address used as a name) are counted.
  assert.match(text, /Init fields: .*session_id.* and 3 other$/m);
  assert.doesNotMatch(text, /email|organization/);
  assert.match(text, /Result fields: .*structured_output/);
  assert.match(
    text,
    /Event types: .*system\/init ×1.*stream_event ×1.*result\/success ×1/,
  );
  assert.match(text, /Delta types: +text_delta/);
  assert.match(text, /apiKeySource: +none/);
  assert.match(text, /Flags accepted: +yes/);
  assert.match(text, /Image colours: +red, green, blue, yellow/);
  assert.match(text, /Image seen: +yes/);
  assert.match(text, /Sign-in check: +ready/);
  assert.match(text, /Turn limit: +2/);
  assert.match(
    text,
    /tools: +0 \(StructuredOutput: no; all on the allow-list\)/,
  );
  // Only the program's name, never the folder it is in.
  assert.match(text, /Claude Code: +claude$/m);
  assert.ok(!text.includes("/fake/bin"));
  // The image sent is a real PNG of the chosen colour.
  const sent = JSON.parse(fake.calls[0].input()).message.content[0].source;
  assert.equal(sent.media_type, "image/png");
  assert.deepEqual(
    Buffer.from(sent.data, "base64"),
    gridPng(["red", "green", "blue", "yellow"]),
  );
  assert.match(text, /claude\.total: +\d+ ms/);
});

test("odd categories and rejected flags are named without their values", async () => {
  const odd = fakeSpawn([
    { type: "system", subtype: "init", apiKeySource: secrets[3] },
  ]);
  const first = await probe({
    argv: [consent, "--text"],
    find: found,
    exec,
    spawn: odd.spawn,
  });
  const text = first.lines.join("\n");
  assert.equal(first.code, 1);
  assert.ok(!text.includes(secrets[3]));
  assert.match(text, /apiKeySource: +not recognised/);
  assert.match(text, /Image seen: +not tested/);
  assert.ok(!odd.calls[0].args.includes("--input-format"));
  const old = fakeSpawn([], {
    stderr:
      "error: unknown option '--safe-mode'\nerror: unknown option '" +
      secrets[0] +
      "'\n",
    code: 1,
  });
  const second = await probe({
    argv: [consent],
    find: found,
    exec,
    spawn: old.spawn,
  });
  const out = second.lines.join("\n");
  assert.match(out, /Flags accepted: +no, rejected: --safe-mode$/m);
  assert.ok(!out.includes(secrets[0]));
  assert.match(out, /Outcome: +error crashed/);
});

test("without Claude Code the probe sends nothing", async () => {
  const fake = fakeSpawn([]);
  const { code, lines } = await probe({
    argv: [consent],
    find: () => ({ file: null }),
    spawn: fake.spawn,
  });
  assert.equal(code, 1);
  assert.equal(fake.calls.length, 0);
  assert.match(lines.join("\n"), /not found/);
});

// One probe run in image mode with the given answer and init tools.
async function imageRun(
  answer,
  { random = () => 0, tools = [], extra = [] } = {},
) {
  const fake = fakeSpawn([
    { type: "system", subtype: "init", apiKeySource: "none", tools },
    ...extra,
    ...(answer === null
      ? []
      : [
          {
            type: "result",
            subtype: "success",
            is_error: false,
            structured_output: { answer, steps: [] },
          },
        ]),
  ]);
  const out = await probe({
    argv: [consent],
    find: found,
    exec,
    spawn: fake.spawn,
    random,
  });
  return { ...out, text: out.lines.join("\n"), fake };
}

// Second review, item 8: one colour in three passed a blind guess. Now four
// cells, in reading order, from six colours: a guess passes 1 time in 360.
test("Image seen is yes only when the answer names all four cells in order", async () => {
  // random 0 picks the first colour left each time.
  const right = await imageRun("Red, green, blue, yellow.");
  assert.match(right.text, /Image colours: +red, green, blue, yellow/);
  assert.match(right.text, /Image seen: +yes/);
  assert.match((await imageRun("RED GREEN BLUE YELLOW")).text, /seen: +yes/);
  for (const answer of [
    "red",
    "red, green, blue",
    "green, red, blue, yellow",
    "red, green, blue, yellow, black",
    "red, green, blue, white",
    "red red red red",
    "I can't see an image",
    "ready",
  ]) {
    const { text } = await imageRun(answer);
    assert.match(text, /Image seen: +no$/m, answer);
    // The reply itself is never printed.
    if (/[^a-z ,]/i.test(answer)) assert.ok(!text.includes(answer), answer);
  }
  const silent = await imageRun(null);
  assert.match(silent.text, /Image seen: +no \(no reply/);
  assert.ok(
    namesColours("Red! Green? blue... yellow", [
      "red",
      "green",
      "blue",
      "yellow",
    ]),
  );
  assert.ok(
    !namesColours("reddish green blue yellow", [
      "red",
      "green",
      "blue",
      "yellow",
    ]),
  );
});

test("the four colours are distinct, random and from the six names", () => {
  assert.deepEqual(Object.keys(colours).sort(), [
    "black",
    "blue",
    "green",
    "red",
    "white",
    "yellow",
  ]);
  assert.deepEqual(
    pickColours(() => 0),
    ["red", "green", "blue", "yellow"],
  );
  assert.deepEqual(
    pickColours(() => 0.999),
    ["white", "black", "yellow", "blue"],
  );
  const seen = new Set();
  let n = 1;
  const random = () => ((n = (n * 1103515245 + 12345) % 2 ** 31), n / 2 ** 31);
  for (let i = 0; i < 200; i++) {
    const four = pickColours(random);
    assert.equal(new Set(four).size, 4);
    for (const name of four) assert.ok(Object.hasOwn(colours, name));
    seen.add(four.join());
  }
  assert.ok(seen.size > 5);
});

test("the probe prints only known init and result field names", async () => {
  const { text } = await imageRun("red, green, blue, yellow", {
    extra: [],
  });
  assert.match(text, /Init fields: +type, subtype, apiKeySource, tools$/m);
  const fake = fakeSpawn([
    {
      type: "system",
      subtype: "init",
      tools: [],
      some_new_field: 1,
      person_at_example_com: 2,
    },
    {
      type: "result",
      subtype: "success",
      is_error: false,
      structured_output: { answer: "ready", steps: [] },
      another_new_field: 3,
    },
  ]);
  const out = (
    await probe({
      argv: [consent, "--text"],
      find: found,
      exec,
      spawn: fake.spawn,
    })
  ).lines.join("\n");
  assert.match(out, /Init fields: +type, subtype, tools and 2 other$/m);
  assert.match(
    out,
    /Result fields: +type, subtype, is_error, structured_output and 1 other$/m,
  );
  assert.doesNotMatch(out, /some_new_field|person_at|another_new_field/);
  for (const name of ["session_id", "model", "tools", "apiKeySource"])
    assert.ok(initFields.includes(name), name);
  for (const name of ["is_error", "structured_output", "usage"])
    assert.ok(resultFields.includes(name), name);
});

test("the probe counts tools and names none but StructuredOutput", async () => {
  const { text } = await imageRun("red", {
    tools: ["StructuredOutput", "Bash", "mcp__secret_server__tool"],
  });
  assert.match(
    text,
    /tools: +3 \(StructuredOutput: yes; 2 not on the allow-list, names not shown\)/,
  );
  assert.ok(!text.includes("Bash"));
  assert.ok(!text.includes("secret_server"));
  assert.match(text, /Outcome: +error unsafe/);
});

test("the probe names a turn-limit stop", async () => {
  const { text } = await imageRun(null, {
    extra: [{ type: "result", subtype: "error_max_turns", is_error: true }],
  });
  assert.match(text, /subtype: +error_max_turns/);
  assert.match(
    text,
    /Outcome: +error badReply \(turn limit reached, maxTurns\)/,
  );
});

test("the probe stops before any request when the sign-in isn't the subscription", async () => {
  const fake = fakeSpawn([]);
  const { code, lines } = await probe({
    argv: [consent],
    find: found,
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.353\n" }
        : {
            code: 0,
            stdout: '{"authMethod":"api_key","email":"' + secrets[0] + '"}',
          },
    spawn: fake.spawn,
  });
  const text = lines.join("\n");
  assert.equal(code, 1);
  assert.equal(fake.calls.length, 0);
  assert.match(text, /Sign-in check: +otherSignIn/);
  assert.match(text, /Outcome: +error otherSignIn/);
  assert.ok(!text.includes(secrets[0]));
});

test("the generated PNG is a valid 2x2 grid of the four colours", () => {
  const four = ["red", "green", "blue", "yellow"];
  const png = gridPng(four, 4);
  assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(png.readUInt32BE(16), 4);
  assert.equal(png.readUInt32BE(20), 4);
  const zlib = require("node:zlib");
  const at = png.indexOf("IDAT");
  const length = png.readUInt32BE(at - 4);
  const raw = zlib.inflateSync(png.subarray(at + 4, at + 4 + length));
  const stride = 1 + 4 * 3;
  assert.equal(raw.length, 4 * stride);
  const pixel = (x, y) => [
    ...raw.subarray(y * stride + 1 + x * 3, y * stride + 4 + x * 3),
  ];
  // Reading order: top left, top right, bottom left, bottom right.
  assert.deepEqual(pixel(0, 0), colours.red);
  assert.deepEqual(pixel(3, 0), colours.green);
  assert.deepEqual(pixel(0, 3), colours.blue);
  assert.deepEqual(pixel(3, 3), colours.yellow);
  assert.equal(raw[0], 0);
  assert.throws(() => gridPng(["red", "red", "red"]));
});

test("--tier asks with that tier's alias and prints only the family that answered", async () => {
  const fake = fakeSpawn([
    {
      type: "system",
      subtype: "init",
      apiKeySource: "none",
      permissionMode: "default",
      tools: [],
    },
    {
      type: "result",
      subtype: "success",
      is_error: false,
      modelUsage: { [secrets[4] + "-haiku-9"]: { inputTokens: 1 } },
      structured_output: { answer: "ready", steps: [] },
    },
  ]);
  const { code, lines } = await probe({
    argv: [consent, "--text", "--tier", "fast"],
    find: found,
    spawn: fake.spawn,
    exec,
  });
  assert.equal(code, 0);
  const args = fake.calls[0].args;
  assert.equal(args[args.indexOf("--model") + 1], "haiku");
  const text = lines.join("\n");
  assert.match(text, /Model asked: {5}fast \(haiku\)/);
  assert.match(text, /Model answered: {2}haiku/);
  assert.match(text, /Warm spare: {6}not asked/);
  for (const secret of secrets) assert.ok(!text.includes(secret), secret);
});

test("an unknown --tier is refused before anything starts", async () => {
  const fake = fakeSpawn([]);
  const { code, lines } = await probe({
    argv: [consent, "--text", "--tier", "opus"],
    find: found,
    spawn: fake.spawn,
    exec,
  });
  assert.equal(code, 2);
  assert.equal(fake.calls.length, 0);
  assert.match(lines.join("\n"), /--tier must be one of/);
});

test("--warm starts the spare first and says whether it was used", async () => {
  const fake = fakeSpawn([
    {
      type: "system",
      subtype: "init",
      apiKeySource: "none",
      permissionMode: "default",
      tools: [],
    },
    {
      type: "result",
      subtype: "success",
      is_error: false,
      structured_output: { answer: "ready", steps: [] },
    },
  ]);
  const pauses = [];
  const { lines } = await probe({
    argv: [consent, "--text", "--warm"],
    find: found,
    spawn: fake.spawn,
    exec,
    pause: async (ms) => pauses.push(ms),
  });
  assert.deepEqual(pauses, [3000]);
  // This fake answers before it is asked, so the spare is ended unused and
  // the request starts its own process.
  assert.match(lines.join("\n"), /Warm spare: {6}ready, not used/);
  assert.equal(fake.calls.length, 2);
  assert.ok(fake.calls[0].args.includes("--input-format"));
});
