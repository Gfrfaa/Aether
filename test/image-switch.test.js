// D24: when Claude may be sent a picture of the screen. The switch is the
// owner's own check (app/intelligence/image-proof.js), asked again at every
// sign-in check. Fakes only: nothing here starts a real `claude` or sends a
// request anywhere, and every record is written to a temporary folder.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { EventEmitter } = require("node:events");
const { PassThrough, Writable } = require("node:stream");
const { ClaudeCode } = require("../app/intelligence/claude-code");
const { ClaudeClient } = require("../app/intelligence/claude-client");
const {
  proofFile,
  provenFor,
  recordProof,
  forgetProof,
} = require("../app/intelligence/image-proof");
const {
  states,
  errors,
  ProviderError,
} = require("../app/intelligence/provider");
const { modelFor } = require("../app/model-choice");
const { Perf } = require("../app/perf");
const {
  loadMain,
  on,
  lastEnd,
  untilEnded,
  desk,
} = require("./fixtures/main-harness");

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "aether-switch-"));
test.after(() => fs.rmSync(tmpRoot, { recursive: true, force: true }));
const folder = () => fs.mkdtempSync(path.join(tmpRoot, "data-"));

const pixel =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const tick = () => new Promise((resolve) => setImmediate(resolve));

// A fake `claude` that answers one stream-json message, once its input ends.
function fakeSpawn() {
  const calls = [];
  const spawn = (file, args) => {
    const child = new EventEmitter();
    const io = { args, input: "" };
    let closed = false;
    const close = (code, signal) => {
      if (closed) return;
      closed = true;
      setImmediate(() => child.emit("close", code, signal));
    };
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    const send = (value) => child.stdout.write(JSON.stringify(value) + "\n");
    child.stdin = new Writable({
      write(chunk, _encoding, callback) {
        io.input += chunk;
        callback();
      },
    });
    child.stdin.on("finish", () => {
      send({
        type: "result",
        subtype: "success",
        is_error: false,
        structured_output: { answer: "Hello.", steps: [] },
      });
      child.stdout.end();
      child.stdout.once("end", () => close(0, null));
    });
    child.kill = (signal) => {
      close(null, signal);
      return true;
    };
    calls.push(io);
    send({
      type: "system",
      subtype: "init",
      apiKeySource: "none",
      tools: [],
      permissionMode: "default",
    });
    return child;
  };
  return { spawn, calls };
}
// The provider with a clock, a version and a sign-in the test can change.
function provider(options = {}) {
  const fake = fakeSpawn();
  const world = { version: "2.1.353", signedIn: true, at: 1000, checks: 0 };
  const claude = new ClaudeCode({
    find: () => ({ file: "/fake/bin/claude" }),
    exec: async (_file, args) => {
      if (args[0] === "--version")
        return { code: 0, stdout: `${world.version} (Claude Code)\n` };
      world.checks++;
      return {
        code: world.signedIn ? 0 : 1,
        stdout: JSON.stringify({
          loggedIn: world.signedIn,
          ...(world.signedIn ? { authMethod: "claude.ai" } : {}),
        }),
      };
    },
    spawn: fake.spawn,
    perf: new Perf(),
    tmpRoot,
    env: { PATH: "/usr/bin", HOME: "/home/me" },
    now: () => world.at,
    ...options,
  });
  // The next question asks for the sign-in again.
  const later = () => (world.at += 61 * 1000);
  return { claude, calls: fake.calls, world, later };
}
const sentPicture = (io) => /"type":"image"/.test(io.input);

test("each sign-in check reads the switch again, for that version only", async () => {
  const dir = folder();
  const { claude, world } = provider({
    imageProof: (version) => provenFor(dir, version),
  });
  assert.equal(claude.imageVerified, false);
  await claude.status();
  assert.equal(claude.imageVerified, false, "nothing was checked yet");
  recordProof(dir, "2.1.353");
  assert.equal(claude.imageVerified, false, "not before the next check");
  await claude.status();
  assert.equal(claude.imageVerified, true);
  world.version = "2.1.360";
  await claude.status();
  assert.equal(claude.imageVerified, true, "a patch keeps it");
  world.version = "2.2.0";
  await claude.status();
  assert.equal(claude.imageVerified, false, "a new minor needs a new check");
  world.version = "2.1.361";
  await claude.status();
  assert.equal(claude.imageVerified, true);
  world.signedIn = false;
  assert.notEqual((await claude.status()).state, states.ready);
  assert.equal(claude.imageVerified, false, "never without a sign-in");
  world.signedIn = true;
  forgetProof(dir);
  await claude.status();
  assert.equal(claude.imageVerified, false, "deleting the file turns it off");
});

test("only a plain true counts, and without a record reader nothing changes", async () => {
  for (const answer of ["yes", 1, {}, undefined, Promise.resolve(true)]) {
    const { claude } = provider({ imageProof: () => answer });
    await claude.status();
    assert.equal(claude.imageVerified, false);
  }
  for (const imageVerified of [true, false]) {
    const { claude } = provider({ imageVerified });
    await claude.status();
    assert.equal(claude.imageVerified, imageVerified);
  }
});

test("a request whose sign-in check turns pictures off goes out as words only", async () => {
  let proven = true;
  const { claude, calls, later } = provider({ imageProof: () => proven });
  await claude.status();
  const input = {
    objective: "What is this?",
    screenshot: pixel,
    history: [],
    hints: 'Controls: ["button","Payroll - Jane Doe",500,500]',
  };
  assert.equal((await claude.request(input)).sawScreen, true);
  assert.equal(sentPicture(calls[0]), true);
  assert.match(calls[0].input, /Payroll/);
  proven = false;
  later();
  assert.equal((await claude.request(input)).sawScreen, false);
  assert.equal(calls.length, 2);
  assert.equal(sentPicture(calls[1]), false);
  assert.doesNotMatch(calls[1].input, /iVBORw0KGgo/);
  assert.match(calls[1].input, /What is this\?/);
  // The names of controls came from that picture, so they stay here too.
  assert.doesNotMatch(calls[1].input, /Payroll/);
  // The same when pictures were off before the request was made.
  assert.equal((await claude.request(input)).sawScreen, false);
  assert.doesNotMatch(calls[2].input, /Payroll|iVBORw0KGgo/);
});

test("the spare is started for what its own sign-in check found", async (t) => {
  let proven = true;
  const { claude, calls, later } = provider({ imageProof: () => proven });
  t.after(() => claude.close());
  // As main.js works it out: pictures use the standard tier.
  const tierNow = () => (claude.imageVerified ? "standard" : "fast");
  const wanted = (mode, tier) =>
    claude.spareKey({ mode, model: modelFor(tier) });
  assert.equal(tierNow(), "fast");
  assert.equal(await claude.warm({ tier: tierNow(), tierNow }), true);
  assert.equal(claude.spare.key, wanted("image", "standard"));
  assert.equal(calls.length, 1);
  // Turned off since: the next wake replaces it with a words-only one.
  proven = false;
  later();
  await claude.status();
  assert.equal(await claude.warm({ tier: tierNow(), tierNow }), true);
  assert.equal(claude.spare.key, wanted("text", "fast"));
  assert.equal(calls.length, 2);
  assert.ok(calls.every((io) => io.input === ""));
});

// The real client over a fake provider.
function setup({ requireReady, imageVerified = false, replies = [], ...more }) {
  const log = { ready: 0, requests: [], frames: 0, done: [], errors: [] };
  const claude = {
    imageVerified,
    async requireReady(options) {
      log.ready++;
      return requireReady?.(claude, options);
    },
    async request(input) {
      log.requests.push(structuredClone(input));
      const next = replies.shift();
      const reply = typeof next === "function" ? next(claude) : next;
      return { sawScreen: !!input.screenshot, ...reply };
    },
    cancel() {},
  };
  const client = new ClaudeClient(
    null,
    {
      claude,
      provider: "claude",
      language: "en",
      arm() {},
      cancel() {},
      prepare() {},
      status() {},
      frame: async () => pixel + ++log.frames,
      observe: async () => "",
      act: async () => "",
      done: (text) => log.done.push(text),
      error: (text) => log.errors.push(text),
      ...more,
    },
    async () => {
      throw Error("no network in tests");
    },
  );
  return { client, claude, log };
}

test("the first request already sees when the sign-in check turns pictures on", async () => {
  const { client, log } = setup({
    requireReady: (claude) => {
      claude.imageVerified = true;
    },
    replies: [{ answer: "A form.", steps: [] }],
  });
  await client.ask("What is on my screen?");
  assert.equal(log.frames, 1);
  assert.equal(log.requests.length, 1);
  assert.ok(log.requests[0].screenshot);
  // No "Claude can’t see your screen yet" after the answer.
  assert.deepEqual(log.done, ["A form."]);
});

test("Stop during the sign-in check takes no picture and sends nothing", async () => {
  let release;
  const { client, log } = setup({
    requireReady: (claude) =>
      new Promise((resolve) => {
        release = () => {
          claude.imageVerified = true;
          resolve();
        };
      }),
    replies: [{ answer: "Too late.", steps: [] }],
  });
  const asked = client.ask("What is on my screen?");
  await tick();
  client.interrupt();
  release();
  await asked;
  assert.equal(log.frames, 0);
  assert.deepEqual(log.requests, []);
  assert.deepEqual(log.done, []);
  assert.deepEqual(log.errors, []);
});

test("an answer that Claude isn't ready is asked for once and shown", async () => {
  const { client, log } = setup({
    imageVerified: true,
    requireReady: () => {
      throw new ProviderError(errors.notSignedIn, "Sign in first.");
    },
  });
  await client.ask("What is on my screen?");
  assert.equal(log.ready, 1);
  assert.equal(log.frames, 0);
  assert.deepEqual(log.requests, []);
  assert.equal(log.errors.length, 1);

  // The same with the real provider: one `claude auth status`, no process.
  const { claude, calls, world } = provider({ imageProof: () => true });
  world.signedIn = false;
  const real = setup({ claude });
  await real.client.ask("What is on my screen?");
  assert.equal(world.checks, 1);
  assert.equal(calls.length, 0);
  assert.equal(real.log.frames, 0);
  assert.deepEqual(real.log.errors, log.errors);
});

test("pictures turned off in the middle of a task: words only from then on", async () => {
  const step = { action: "open", text: "notepad", effect: "none" };
  const { client, log } = setup({
    imageVerified: true,
    replies: [
      { answer: "", steps: [step] },
      (claude) => {
        claude.imageVerified = false;
        return { answer: "", steps: [step] };
      },
      // Back on again: this request stays with words.
      (claude) => {
        claude.imageVerified = true;
        return { answer: "", steps: [step] };
      },
      { answer: "Opened.", steps: [] },
    ],
  });
  await client.ask("Open Notepad");
  assert.deepEqual(
    log.requests.map((input) => !!input.screenshot),
    [true, true, false, false],
  );
  assert.equal(log.frames, 2);
});

test("one failed sign-in check while the hands work doesn't blind the rest of the task", async () => {
  const step = { action: "open", text: "notepad", effect: "none" };
  const { client, claude, log } = setup({
    imageVerified: true,
    // Asked again, Claude is ready and the record still counts.
    requireReady: (claude) => {
      claude.imageVerified = true;
    },
    // The spare's own check timed out meanwhile.
    act: async () => {
      claude.imageVerified = false;
      return "";
    },
    replies: [
      { answer: "", steps: [step] },
      { answer: "", steps: [step] },
      { answer: "Opened.", steps: [] },
    ],
  });
  await client.ask("Open Notepad");
  assert.deepEqual(
    log.requests.map((input) => !!input.screenshot),
    [true, true, true],
  );
});

test("a picture dropped before it is sent isn't counted, and its control names go too", async () => {
  let shots = 0;
  const { client, log } = setup({
    imageVerified: true,
    // The owner deletes the record while the picture is taken.
    requireReady: (claude) => {
      if (log.frames) claude.imageVerified = false;
    },
    observe: async () => 'Controls: ["button","Payroll - Jane Doe",500,500]',
    screenshotSent: () => shots++,
    replies: [{ answer: "Hello.", steps: [] }],
  });
  await client.ask("What is on my screen?");
  assert.equal(log.frames, 1);
  assert.equal(log.requests.length, 1);
  assert.equal(log.requests[0].screenshot, undefined);
  assert.equal(log.requests[0].hints, undefined);
  assert.equal(shots, 0);
});

test("the checker takes no new picture once pictures are off", async () => {
  let shots = 0;
  const { client, claude, log } = setup({
    imageVerified: true,
    screenshotSent: () => shots++,
    replies: [
      {
        answer: "",
        steps: [{ action: "open", text: "notepad", effect: "none" }],
      },
      (claude) => {
        claude.imageVerified = false;
        return { answer: "Opened.", steps: [] };
      },
    ],
  });
  claude.roles = true;
  await client.ask("Open Notepad");
  assert.equal(log.requests.length, 2);
  assert.equal(log.frames, 2);
  assert.equal(shots, 2);
  assert.deepEqual(log.done, ["Opened."]);
});

test("main.js reads the record from Aether's own folder", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const { imageProof } = main.claude.options;
  const dir = main.directory;
  assert.equal(imageProof("2.1.353"), false);
  recordProof(dir, "2.1.353");
  assert.equal(imageProof("2.1.353"), true);
  assert.equal(imageProof("2.2.0"), false);
  // The spare's model follows the switch as warm() finds it after its check.
  main.inside.setConfig({ provider: "claude" });
  main.inside.wakeClaude();
  const { tier, tierNow } = main.claude.warms[0];
  assert.equal(tier, "fast");
  assert.equal(tierNow(), "fast");
  main.claude.instance.imageVerified = true;
  assert.equal(tierNow(), "standard");
});

test("nothing in the app but the reader knows the record", () => {
  const app = path.join(__dirname, "..", "app");
  const named = fs
    .readdirSync(app, { recursive: true })
    .filter((name) => /\.(js|html|json)$/.test(name))
    .filter((name) => !name.endsWith("image-proof.js"))
    .filter((name) =>
      /recordProof|forgetProof|claude-image\.json/.test(
        fs.readFileSync(path.join(app, name), "utf8"),
      ),
    );
  assert.deepEqual(named, []);
  assert.equal(proofFile, "claude-image.json");
  // One place turns the switch: the sign-in check. The constructor's own
  // option stays for the owner's script, and main.js doesn't pass it.
  const code = fs.readFileSync(
    path.join(app, "intelligence", "claude-code.js"),
    "utf8",
  );
  assert.equal(code.match(/this\.imageVerified\s*=[^=]/g).length, 1);
  const main = fs.readFileSync(path.join(app, "main.js"), "utf8");
  assert.doesNotMatch(main, /imageVerified(:| = )/);
});

test("with pictures on, an excluded app in front still refuses", async (t) => {
  const keepass = {
    id: "C:\\Program Files\\KeePass\\KeePass.exe",
    name: "KeePass",
  };
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    front: () => keepass,
  });
  main.inside.setConfig({ provider: "claude" });
  main.claude.instance.imageVerified = true;
  main.command("What does this say?");
  await untilEnded(main);
  assert.deepEqual(
    on(main.sent, "ui").filter(([name]) => name === "media"),
    [],
  );
  assert.deepEqual(main.claude.requests, []);
  assert.equal(
    lastEnd(main).notice.text,
    "Aether doesn’t look at or control KeePass.",
  );
});
