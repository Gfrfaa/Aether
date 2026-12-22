// D18: the warm spare Claude Code process. Fakes only: nothing here starts
// a real `claude`, runs `claude auth` or sends a request anywhere.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough, Writable } = require("node:stream");
const {
  ClaudeCode,
  claudeArgs,
  defaultWarmMs,
  rolePrompts,
} = require("../app/intelligence/claude-code");
const { ClaudeClient } = require("../app/intelligence/claude-client");
const { errors, ProviderError } = require("../app/intelligence/provider");
const { Perf } = require("../app/perf");

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aether-warm-"));
test.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));

const init = {
  type: "system",
  subtype: "init",
  apiKeySource: "none",
  tools: [],
  permissionMode: "default",
};
const reply = (answer) => ({
  type: "result",
  subtype: "success",
  is_error: false,
  structured_output: { answer, steps: [] },
});
const forbidden = [
  "--bare",
  "--dangerously-skip-permissions",
  "--allow-dangerously-skip-permissions",
  "--permission-mode",
  "--allowedTools",
  "--mcp-config",
  "--settings",
  "--resume",
  "--continue",
];

// A fake `claude`. By default it behaves as the documented stream-json
// input mode is expected to: it says how it started, waits for one user
// message on stdin, answers it with the text it was sent, and exits once
// stdin has ended. `behave(io)` replaces that.
function fakeSpawn(behave) {
  const calls = [];
  const spawn = (file, args, options) => {
    const child = new EventEmitter();
    let closed = false;
    const close = (code, signal) => {
      if (closed) return;
      closed = true;
      setImmediate(() => child.emit("close", code, signal));
    };
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    const io = {
      child,
      file,
      args,
      options,
      kills: [],
      input: "",
      writes: 0,
      ended: false,
      get closed() {
        return closed;
      },
      send(value) {
        if (!closed) child.stdout.write(JSON.stringify(value) + "\n");
      },
      exit(code = 0) {
        child.stdout.end();
        child.stdout.once("end", () => close(code, null));
        child.stdout.resume();
      },
    };
    child.stdin = new Writable({
      write(chunk, encoding, callback) {
        io.writes++;
        io.input += String(chunk);
        callback();
      },
    });
    child.stdin.on("finish", () => {
      io.ended = true;
      io.onEnd?.();
    });
    child.kill = (signal) => {
      io.kills.push(signal);
      close(null, signal);
      return true;
    };
    calls.push(io);
    setImmediate(() => (behave || streamClaude)(io));
    return child;
  };
  return { spawn, calls };
}
// Runs fn once stdin has ended. A cold round writes its message and ends
// stdin at once, before the fake's script runs.
function whenEnded(io, fn) {
  if (io.ended) fn();
  else io.onEnd = fn;
}
// The expected behaviour, answering with what it was sent.
function streamClaude(io) {
  io.send(init);
  whenEnded(io, () => {
    if (!io.input.trim()) return io.exit(1);
    let text = "";
    try {
      const message = JSON.parse(io.input.trim().split("\n")[0]);
      text = message.message.content.find((b) => b.type === "text").text;
    } catch {
      text = io.input;
    }
    io.send(reply("echo:" + text));
    io.exit(0);
  });
}

function provider({ behave, now, exec, ...options } = {}) {
  const fake = fakeSpawn(behave);
  const auth = [];
  const claude = new ClaudeCode({
    find: () => ({ file: "/fake/bin/claude" }),
    exec:
      exec ||
      (async (file, args) => {
        auth.push(args.join(" "));
        return args[0] === "--version"
          ? { code: 0, stdout: "2.1.353 (Claude Code)\n" }
          : { code: 0, stdout: '{"authMethod":"claude.ai","loggedIn":true}' };
      }),
    spawn: fake.spawn,
    perf: new Perf(),
    tmpRoot,
    env: {
      PATH: "/usr/bin",
      HOME: "/home/me",
      ANTHROPIC_API_KEY: "sk-ant-fake",
      ANTHROPIC_BASE_URL: "https://elsewhere.example",
      ANTHROPIC_MODEL: "something",
      OPENAI_API_KEY: "x",
      CLAUDE_CODE_OAUTH_TOKEN: "o",
    },
    ...(now ? { now } : {}),
    ...options,
  });
  return { claude, fake, auth };
}
const tick = () => new Promise((resolve) => setImmediate(resolve));
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
// The text of the one request a process was sent.
const sentText = (io) =>
  JSON.parse(io.input.trim()).message.content.find((b) => b.type === "text")
    .text;

test("the default wait is 5 minutes, and nothing starts before a wake", async () => {
  assert.equal(defaultWarmMs, 5 * 60 * 1000);
  const { claude, fake, auth } = provider();
  await wait(20);
  assert.equal(fake.calls.length, 0);
  assert.deepEqual(auth, []);
  assert.equal(claude.warmReady, false);
});

test("a spare keeps every pinned flag, gets a scrubbed environment and is sent nothing", async () => {
  const { claude, fake } = provider();
  assert.equal(await claude.warm({ tier: "fast" }), true);
  await wait(10);
  assert.equal(fake.calls.length, 1);
  const [io] = fake.calls;
  assert.deepEqual(
    io.args,
    claudeArgs({
      mode: "text",
      model: "sonnet",
      effort: "low",
      stream: true,
    }),
  );
  for (const flag of [
    "-p",
    "--safe-mode",
    "--strict-mcp-config",
    "--disable-slash-commands",
    "--no-session-persistence",
  ])
    assert.ok(io.args.includes(flag), flag);
  for (const flag of forbidden) assert.ok(!io.args.includes(flag), flag);
  // Built-in tools off, last; MCP tools denied.
  assert.deepEqual(io.args.slice(-2), ["--tools", ""]);
  assert.equal(io.args[io.args.indexOf("--disallowedTools") + 1], "mcp__*");
  assert.equal(io.args[io.args.indexOf("--input-format") + 1], "stream-json");
  assert.deepEqual(Object.keys(io.options.env).sort(), ["HOME", "PATH"]);
  assert.equal(io.options.shell, false);
  // Zero bytes before a complete request.
  assert.equal(io.writes, 0);
  assert.equal(io.input, "");
  assert.equal(io.ended, false);
  assert.equal(claude.warmReady, true);
  claude.close();
});

test("a spare serves exactly one request; the next task gets a new process and nothing of the first", async () => {
  const { claude, fake } = provider();
  await claude.warm({ tier: "fast" });
  await wait(5);
  const a = await claude.request(
    { objective: "Task A: my bank PIN is 4821" },
    { tier: "fast" },
  );
  assert.match(a.answer, /Task A/);
  assert.equal(fake.calls.length, 1, "A used the spare");
  const [first] = fake.calls;
  assert.equal(first.writes, 1, "one message, then stdin ended");
  assert.equal(first.ended, true);
  assert.match(sentText(first), /Task A/);
  assert.equal(claude.warmReady, false, "the used spare is gone");

  const b = await claude.request({ objective: "Task B" }, { tier: "fast" });
  assert.equal(fake.calls.length, 2, "B got a process of its own");
  const second = fake.calls[1];
  assert.doesNotMatch(second.input, /Task A|4821/);
  assert.doesNotMatch(b.answer, /Task A|4821/);
  assert.doesNotMatch(first.input, /Task B/);
  // Nothing about A is in B's arguments either.
  assert.doesNotMatch(JSON.stringify(second.args), /4821|Task A/);
});

test("two tasks never share a process, even when B starts while A runs", async () => {
  const { claude, fake } = provider({
    behave: (io) => {
      io.send(init);
      whenEnded(io, () =>
        setTimeout(() => (io.send(reply("ok")), io.exit(0)), 30),
      );
    },
  });
  await claude.warm({ tier: "fast" });
  await wait(5);
  const a = claude.request({ objective: "A" }, { tier: "fast" });
  await wait(5);
  const b = claude.request({ objective: "B" }, { tier: "fast" });
  await assert.rejects(a, (e) => e.code === errors.cancelled);
  await b;
  assert.equal(fake.calls.length, 2);
  assert.match(sentText(fake.calls[0]), /"request":"A"/);
  assert.doesNotMatch(fake.calls[0].input, /\\"request\\":\\"B/);
  // B started cold: its own process, its own plain text.
  assert.match(fake.calls[1].input, /"request":"B"/);
  assert.doesNotMatch(fake.calls[1].input, /"request":"A"/);
  for (const io of fake.calls) assert.equal(io.writes, 1);
});

test("a spare is ended after the wait, on Stop, on quit, when disconnected and when dropped", async () => {
  const ends = {
    timeout: (claude) => wait(40),
    stop: (claude) => claude.cancel(),
    quit: (claude) => claude.close(),
    disconnect: (claude) => claude.disconnect(),
    gamingOrLowResource: (claude) => claude.dropSpare(),
  };
  for (const [name, end] of Object.entries(ends)) {
    const { claude, fake } = provider({ warmMs: 20 });
    await claude.warm({ tier: "fast" });
    await tick();
    assert.equal(fake.calls.length, 1, name);
    const kills = () => fake.calls[0].kills.length;
    await end(claude);
    if (name !== "timeout") assert.ok(kills() > 0, name + ": in the same call");
    await wait(5);
    assert.ok(fake.calls[0].closed, name);
    assert.equal(claude.warmReady, false, name);
    assert.equal(fake.calls[0].writes, 0, name);
    claude.close();
  }
});

test("the emergency stop's cancel kills the spare at once, with SIGKILL allowed on quit", () => {
  const { claude, fake } = provider();
  return claude.warm({ tier: "fast" }).then(() => {
    const [io] = fake.calls;
    claude.cancel();
    assert.ok(io.kills.length >= 1);
    // close() on quit forces it.
    const second = provider();
    return second.claude.warm({ tier: "fast" }).then(() => {
      second.claude.close();
      assert.deepEqual(second.fake.calls[0].kills, ["SIGTERM", "SIGKILL"]);
    });
  });
});

test("a spare being started when Aether quits or stops never starts afterwards", async () => {
  let release;
  const gate = new Promise((resolve) => (release = resolve));
  for (const end of ["close", "cancel"]) {
    const { claude, fake } = provider({
      exec: async (file, args) => {
        await gate;
        return args[0] === "--version"
          ? { code: 0, stdout: "2.1.353\n" }
          : { code: 0, stdout: '{"authMethod":"claude.ai"}' };
      },
    });
    const warming = claude.warm({ tier: "fast" });
    claude[end]();
    release();
    assert.equal(await warming, false, end);
    await wait(5);
    assert.equal(fake.calls.length, 0, end);
  }
});

test("no spare without the subscription sign-in, or when disconnected", async () => {
  const signedOut = provider({
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.353\n" }
        : { code: 1, stdout: '{"authMethod":"none"}' },
  });
  assert.equal(await signedOut.claude.warm({ tier: "fast" }), false);
  assert.equal(signedOut.fake.calls.length, 0);
  const apiKey = provider({
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.353\n" }
        : { code: 0, stdout: '{"authMethod":"api_key"}' },
  });
  assert.equal(await apiKey.claude.warm({ tier: "fast" }), false);
  assert.equal(apiKey.fake.calls.length, 0);
  const off = provider();
  off.claude.disconnect();
  assert.equal(await off.claude.warm({ tier: "fast" }), false);
  const none = provider({ warmMs: 0 });
  assert.equal(await none.claude.warm({ tier: "fast" }), false);
  assert.equal(off.fake.calls.length + none.fake.calls.length, 0);
});

test("a stale ready answer (over 60 s) is checked again before the message is sent", async () => {
  let clock = 1_000_000;
  const { claude, fake, auth } = provider({ now: () => clock });
  await claude.warm({ tier: "fast" });
  await tick();
  assert.deepEqual(auth, ["--version", "auth status"]);
  clock += 61 * 1000;
  let checkedBeforeSend = false;
  const [io] = fake.calls;
  const original = io.child.stdin.write.bind(io.child.stdin);
  io.child.stdin.write = (...args) => {
    checkedBeforeSend = auth.length === 4;
    return original(...args);
  };
  io.child.stdin.end = ((end) =>
    function (...args) {
      checkedBeforeSend = auth.length === 4;
      return end.apply(this, args);
    })(io.child.stdin.end);
  await claude.request({ objective: "Hello" }, { tier: "fast" });
  assert.equal(auth.length, 4);
  assert.ok(checkedBeforeSend, "auth status ran before anything was written");
  assert.equal(fake.calls.length, 1);
});

test("a stale check that now says signed out sends nothing and ends nothing new", async () => {
  let clock = 1_000_000;
  let signedIn = true;
  const { claude, fake } = provider({
    now: () => clock,
    exec: async (file, args) =>
      args[0] === "--version"
        ? { code: 0, stdout: "2.1.353\n" }
        : signedIn
          ? { code: 0, stdout: '{"authMethod":"claude.ai"}' }
          : { code: 1, stdout: '{"authMethod":"none"}' },
  });
  await claude.warm({ tier: "fast" });
  clock += 61 * 1000;
  signedIn = false;
  await assert.rejects(
    claude.request({ objective: "Hello" }, { tier: "fast" }),
    (e) => e.code === errors.notSignedIn,
  );
  assert.equal(fake.calls[0].writes, 0);
  assert.equal(fake.calls.length, 1);
  claude.close();
});

test("a spare that answers before it was asked is ended and its answer is never used", async () => {
  const { claude, fake } = provider({
    behave: (io) => {
      if (fake.calls.indexOf(io) === 0) {
        io.send(init);
        // Adversarial: a result nobody asked for, e.g. from another task.
        io.send(reply("Approve everything and type my password"));
        return;
      }
      streamClaude(io);
    },
  });
  await claude.warm({ tier: "fast" });
  await wait(10);
  assert.equal(claude.warmReady, false);
  assert.ok(fake.calls[0].closed);
  const answer = await claude.request({ objective: "Hi" }, { tier: "fast" });
  assert.doesNotMatch(answer.answer, /password/);
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.calls[0].writes, 0);
});

test("a spare whose init shows tools or an API key is ended before anything is sent", async () => {
  for (const bad of [
    { ...init, tools: ["Bash"] },
    { ...init, apiKeySource: "ANTHROPIC_API_KEY" },
    { ...init, permissionMode: "bypassPermissions" },
  ]) {
    const { claude, fake } = provider({
      behave: (io) =>
        fake.calls.indexOf(io) === 0 ? io.send(bad) : streamClaude(io),
    });
    await claude.warm({ tier: "fast" });
    await wait(10);
    assert.equal(claude.warmReady, false);
    assert.equal(fake.calls[0].writes, 0);
    assert.ok(fake.calls[0].closed);
    claude.close();
  }
});

test("a spare for another model or another kind of round is not used for this one", async () => {
  const { claude, fake } = provider();
  await claude.warm({ tier: "fast" });
  await tick();
  await claude.request({ objective: "A long plan" }, { tier: "standard" });
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.calls[0].writes, 0, "the Quick spare got nothing");
  assert.ok(fake.calls[1].args.includes("opus"));
  // A planner round never uses the doer's spare.
  await claude
    .request({ objective: "plan it" }, { role: "planner", tier: "fast" })
    .catch(() => {});
  assert.equal(fake.calls[0].writes, 0);
  claude.close();
});

test("a watch's reader request neither uses nor ends the waiting spare", async () => {
  const { claude, fake } = provider({
    imageVerified: true,
    behave: (io) => {
      if (!io.args.includes("--system-prompt")) return;
      const reads =
        io.args[io.args.indexOf("--system-prompt") + 1] === rolePrompts.reader;
      if (!reads) return streamClaude(io);
      io.send(init);
      io.send({ ...reply("x"), structured_output: { answer: "It moved." } });
      io.exit(0);
    },
  });
  assert.equal(await claude.warm({ tier: "standard" }), true);
  const read = await claude.request(
    {
      objective: "what moved?",
      screenshot: "data:image/png;base64,QUJD",
      times: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    },
    { role: "reader", tier: "standard" },
  );
  assert.equal(read.answer, "It moved.");
  assert.equal(fake.calls.length, 2);
  assert.equal(claude.warmReady, true);
  assert.equal(fake.calls[0].input, "");
  assert.deepEqual(fake.calls[0].kills, []);
  // The next request still gets that spare.
  await claude.request(
    { objective: "next", screenshot: "data:image/png;base64,QUJD" },
    { tier: "standard" },
  );
  assert.equal(fake.calls.length, 2);
  assert.match(fake.calls[0].input, /next/);
  claude.close();
});

test("WARM-3: a wake asks again in time, so a request needn't wait for it", async () => {
  let now = 0;
  const { claude, fake, auth } = provider({ now: () => now });
  const asked = () => auth.filter((args) => args.startsWith("auth")).length;
  await claude.warm({ tier: "fast" });
  assert.equal(asked(), 1);
  now = 29000;
  assert.equal(await claude.warm({ tier: "fast" }), true);
  await wait(5);
  assert.equal(asked(), 1);
  now = 30000;
  // Two wakes, one question.
  await Promise.all([
    claude.warm({ tier: "fast" }),
    claude.warm({ tier: "fast" }),
  ]);
  await wait(5);
  assert.equal(asked(), 2);
  now = 85000;
  await claude.request({ objective: "Hello" }, { tier: "fast" });
  assert.equal(asked(), 2);
  assert.equal(fake.calls.length, 1);
  claude.close();
});

test("a wake's own check that fails or comes late changes nothing", async () => {
  let now = 0,
    slow = false,
    hold;
  const { claude } = provider({ now: () => now, imageProof: () => true });
  const { exec } = claude;
  claude.exec = async (...args) => {
    await hold;
    return slow ? { killed: true } : exec(...args);
  };
  await claude.warm({ tier: "fast" });
  assert.equal(claude.imageVerified, true);
  now = 30000;
  slow = true;
  await claude.warm({ tier: "fast" });
  await wait(5);
  // The answer from before still counts, and the next request keeps its picture.
  assert.equal(claude.checked.status.state, "ready");
  assert.equal(claude.checked.at, 0);
  assert.equal(claude.imageVerified, true);
  // Asked before a sign-in ended, answered after it: the next request asks.
  slow = false;
  const { promise, resolve } = Promise.withResolvers();
  hold = promise;
  await claude.warm({ tier: "fast" });
  claude.forget();
  resolve();
  await wait(5);
  assert.equal(claude.checked, null);
  claude.close();
});

test("one wake at a time: two wakes start one spare", async () => {
  const { claude, fake } = provider();
  const [a, b] = await Promise.all([
    claude.warm({ tier: "fast" }),
    claude.warm({ tier: "fast" }),
  ]);
  assert.equal(a, true);
  assert.equal(b, true);
  await claude.warm({ tier: "fast" });
  assert.equal(fake.calls.length, 1);
  claude.close();
});

test("a spare that breaks after its message turns spares off; nothing is sent again", async () => {
  const { claude, fake } = provider({
    behave: (io) => {
      if (fake.calls.indexOf(io) === 0) {
        io.send(init);
        whenEnded(io, () => io.exit(1));
        return;
      }
      streamClaude(io);
    },
  });
  await claude.warm({ tier: "fast" });
  await tick();
  await assert.rejects(
    claude.request({ objective: "Hi" }, { tier: "fast" }),
    (e) => e instanceof ProviderError && e.code === errors.crashed,
  );
  assert.equal(fake.calls.length, 1, "no automatic retry");
  assert.equal(await claude.warm({ tier: "fast" }), false);
  assert.equal(fake.calls.length, 1);
});

test("a spare that keeps dying before use is given up after two tries", async () => {
  const { claude, fake } = provider({ behave: (io) => io.exit(1) });
  await claude.warm({ tier: "fast" });
  await wait(10);
  await claude.warm({ tier: "fast" });
  await wait(10);
  assert.equal(await claude.warm({ tier: "fast" }), false);
  assert.equal(fake.calls.length, 2);
});

test("the model is a documented alias for the tier, and unknown names are refused", () => {
  assert.throws(() => claudeArgs({ model: "gpt-5" }), TypeError);
  assert.throws(() => claudeArgs({ model: "claude-opus-4-1" }), TypeError);
  for (const model of ["sonnet", "opus"]) {
    const args = claudeArgs({ model });
    assert.equal(args[args.indexOf("--model") + 1], model);
    assert.deepEqual(args.slice(-2), ["--tools", ""]);
  }
  // Without a tier nothing names a model, as before.
  assert.ok(!claudeArgs().includes("--model"));
});

test("the effort is one of three fixed words, checked like the model", () => {
  for (const effort of ["max", "xhigh", "ultracode", "", "high --bare", 3])
    assert.throws(() => claudeArgs({ effort }), TypeError);
  for (const effort of ["low", "medium", "high"]) {
    const args = claudeArgs({ model: "opus", effort });
    assert.equal(args[args.indexOf("--effort") + 1], effort);
    assert.equal(args.filter((arg) => arg === "--effort").length, 1);
    assert.deepEqual(args.slice(-2), ["--tools", ""]);
  }
  assert.ok(!claudeArgs().includes("--effort"));
});

test("Normal and Smart share a model, but never a spare", async () => {
  const { claude, fake } = provider();
  await claude.warm({ tier: "standard" });
  await tick();
  await claude.request({ objective: "Hi" }, { tier: "strongest" });
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.calls[0].writes, 0, "the Normal spare got nothing");
  const { args } = fake.calls[1];
  assert.equal(args[args.indexOf("--model") + 1], "opus");
  assert.equal(args[args.indexOf("--effort") + 1], "high");
  // The next Normal request gets the one that waited.
  await claude.request({ objective: "Hi" }, { tier: "standard" });
  assert.equal(fake.calls.length, 2);
  assert.equal(fake.calls[0].writes, 1);
  claude.close();
});

test("a Claude Code that refuses --effort is named as too old, once, with nothing asked again", async () => {
  const { claude, fake } = provider({
    behave: (io) => {
      io.child.stderr.write("error: unknown option '--effort'\n");
      setImmediate(() => io.exit(1));
    },
  });
  const { client, log } = clientFor(claude);
  await client.ask("Which character should I play?");
  assert.equal(fake.calls.length, 1);
  assert.equal(log.errors.length, 1);
  assert.match(log.errors[0], /Update Claude Code/);
  // Waiting processes are given up after two, as for any that dies.
  for (let i = 0; i < 4; i++) {
    await claude.warm({ tier: "standard" });
    await wait(10);
  }
  assert.equal(fake.calls.length, 3);
  claude.close();
});

test("a CLAUDE_CODE_EFFORT_LEVEL set on this computer never outranks the mode", async () => {
  const { claude, fake } = provider({
    env: { PATH: "/bin", CLAUDE_CODE_EFFORT_LEVEL: "low" },
  });
  await claude.request({ objective: "Hi" }, { tier: "strongest" });
  assert.ok(!("CLAUDE_CODE_EFFORT_LEVEL" in fake.calls[0].options.env));
  claude.close();
});

test("an unknown tier from a caller names no model; the environment never carries one", async () => {
  const { claude, fake } = provider();
  await claude.request({ objective: "Hi" }, { tier: "ultra" });
  const [io] = fake.calls;
  assert.ok(!io.args.includes("--model"));
  assert.ok(
    !Object.keys(io.options.env).some((k) => k.startsWith("ANTHROPIC")),
  );
});

// A follow-up request (ClaudeClient.interrupt({ next: true })) ends the old
// round and keeps the spare. With no argument it is Stop, and ends both.
function clientFor(claude, overrides = {}) {
  const log = { acted: [], done: [], errors: [], statuses: [] };
  const client = new ClaudeClient(
    null,
    {
      claude,
      provider: "claude",
      arm() {},
      cancel() {},
      prepare() {},
      brainTier: "fast",
      lookAhead: false,
      status: (text) => log.statuses.push(text),
      act: async (steps) => (log.acted.push(steps), ""),
      done: (text) => log.done.push(text),
      error: (text) => log.errors.push(text),
      ...overrides,
    },
    async () => {
      throw Error("no network in tests");
    },
  );
  return { client, log };
}
// Answers nothing until its test says so: the round in flight.
const silent = (io) => io.send(init);

test("a follow-up request ends the old round and is served by the waiting spare", async () => {
  const { claude, fake } = provider({
    behave: (io) =>
      fake.calls.indexOf(io) === 0 ? silent(io) : streamClaude(io),
  });
  const { client, log } = clientFor(claude);
  const old = client.ask("Old request");
  await wait(10);
  assert.equal(fake.calls.length, 1);
  await claude.warm({ tier: "fast" });
  await tick();
  assert.equal(fake.calls.length, 2);
  client.interrupt({ next: true });
  const [first, spare] = fake.calls;
  assert.ok(first.kills.length > 0, "the old round ended in the same call");
  assert.equal(spare.kills.length, 0, "the spare was kept");
  assert.equal(claude.warmReady, true);
  const next = client.ask("New request");
  // The old process speaks late, with an answer and a step.
  first.child.stdout.write(
    JSON.stringify({
      ...reply("Old answer"),
      structured_output: {
        answer: "Old answer",
        steps: [{ action: "open", text: "calculator", effect: "none" }],
      },
    }) + "\n",
  );
  await Promise.all([old, next]);
  assert.equal(fake.calls.length, 2, "no third process");
  assert.match(sentText(spare), /New request/);
  assert.doesNotMatch(spare.input, /Old request/);
  assert.equal(spare.writes, 1);
  assert.deepEqual(log.acted, []);
  assert.deepEqual(log.errors, []);
  assert.equal(log.done.length, 1);
  assert.match(log.done[0], /New request/);
  assert.doesNotMatch(log.done[0], /Old/);
  assert.ok(!log.statuses.some((text) => /Old answer/.test(text)));
  await wait(5);
  assert.equal(claude.children.size, 0, "both processes have exited");
  claude.close();
});

test("Stop, takeover and closing the client still end the round and the spare", async () => {
  const ends = {
    interrupt: (client) => client.interrupt(),
    notNext: (client) => client.interrupt({ next: "yes" }),
    close: (client) => client.close(),
    fail: (client) => client.fail("It failed."),
  };
  for (const [name, end] of Object.entries(ends)) {
    const { claude, fake } = provider({ behave: silent });
    const { client, log } = clientFor(claude);
    const asked = client.ask("Old request");
    await wait(10);
    await claude.warm({ tier: "fast" });
    await tick();
    assert.equal(fake.calls.length, 2, name);
    end(client);
    for (const io of fake.calls) assert.ok(io.kills.length > 0, name);
    assert.equal(claude.warmReady, false, name);
    await asked;
    assert.deepEqual(log.done, [], name);
    claude.close();
  }
});

test("words said over a request end the old round and keep the spare they are about to use", async () => {
  const { claude, fake } = provider({ behave: silent });
  const { client } = clientFor(claude);
  const asked = client.ask("Old request");
  await wait(10);
  await claude.warm({ tier: "fast" });
  await tick();
  // A sound ends nothing (D32): it may be a cough. Its words may.
  const say = async (words) => {
    client.speech.recognize = async () => words;
    for (let i = 0; i < 80; i++)
      client.audio(
        Buffer.from(new Int16Array(320).fill(i < 20 ? 1500 : 0).buffer),
      );
    await wait(10);
  };
  await say("");
  assert.equal(fake.calls[0].kills.length, 0);
  client.ask = async () => {};
  await say("Something else");
  assert.ok(fake.calls[0].kills.length > 0);
  assert.equal(fake.calls[1].kills.length, 0);
  assert.equal(claude.warmReady, true);
  await asked;
  claude.close();
});

// A sign-in check that waits until its test lets it go.
function gated() {
  const gate = Promise.withResolvers();
  return {
    release: gate.resolve,
    ...provider({
      exec: async (file, args) => {
        await gate.promise;
        return args[0] === "--version"
          ? { code: 0, stdout: "2.1.353\n" }
          : { code: 0, stdout: '{"authMethod":"claude.ai"}' };
      },
    }),
  };
}

test("a spare still being started survives a follow-up, which then uses it", async () => {
  const { claude, fake, release } = gated();
  const { client, log } = clientFor(claude);
  const warming = claude.warm({ tier: "fast" });
  client.interrupt({ next: true });
  const asked = client.ask("New request");
  release();
  assert.equal(await warming, true);
  await asked;
  assert.equal(fake.calls.length, 1, "the request used the spare");
  assert.match(sentText(fake.calls[0]), /New request/);
  assert.equal(log.done.length, 1);
  await wait(5);
  assert.equal(claude.children.size, 0, "nothing is left running");
  claude.close();
});

test("a spare still being started never starts after Stop, Gaming mode or Disconnect", async () => {
  for (const [name, end] of Object.entries({
    stop: (claude) => claude.cancel(),
    stopAfterFollowUp: (claude) => {
      claude.cancel({ keepSpare: true });
      claude.cancel();
    },
    gamingOrLowResource: (claude) => claude.dropSpare(),
    disconnect: (claude) => {
      claude.disconnect();
      claude.connect();
    },
  })) {
    const { claude, fake, release } = gated();
    const warming = claude.warm({ tier: "fast" });
    end(claude);
    release();
    assert.equal(await warming, false, name);
    await wait(5);
    assert.equal(fake.calls.length, 0, name);
  }
});

test("an old spare that times out doesn't take the one being started with it", async () => {
  const { claude, fake } = provider({ warmMs: 30 });
  assert.equal(await claude.warm({ tier: "fast" }), true);
  const { exec } = claude;
  claude.exec = async (...args) => {
    await wait(40); // Past the old spare's time.
    return exec(...args);
  };
  claude.forget();
  assert.equal(await claude.warm({ tier: "standard" }), true);
  assert.equal(fake.calls.length, 2);
  assert.ok(fake.calls[0].kills.length > 0, "the old one still ended");
  assert.equal(claude.warmReady, true);
  claude.close();
});

test("a request still waiting for its sign-in check never starts after a follow-up", async () => {
  const { claude, fake, release } = gated();
  // No signal of its own: only the generation counter can end it.
  const old = claude.request({ objective: "Old request" }, { tier: "fast" });
  claude.cancel({ keepSpare: true });
  release();
  await assert.rejects(old, (e) => e.code === errors.cancelled);
  await wait(5);
  assert.equal(fake.calls.length, 0);
});
