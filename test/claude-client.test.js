const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ClaudeClient,
  message,
  maxRounds,
} = require("../app/intelligence/claude-client");
const { errors, ProviderError } = require("../app/intelligence/provider");

const shot = (n) => "data:image/png;base64,QUJD" + n;

// A fake provider and fake main.js callbacks. Nothing real is started.
function setup({ imageVerified = false, replies = [], ...overrides } = {}) {
  const log = {
    requests: [],
    statuses: [],
    acted: [],
    done: [],
    errors: [],
    frames: 0,
    observed: [],
    cancels: 0,
  };
  const claude = {
    imageVerified,
    async request(input, options) {
      // Copy what was sent, as it was sent.
      log.requests.push({ input: structuredClone(input), options });
      const next = replies.shift();
      return typeof next === "function" ? next(input, options) : next;
    },
    cancel: () => log.cancels++,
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
      status: (text) => log.statuses.push(text),
      frame: async () => shot(++log.frames),
      observe: async (frame) => {
        log.observed.push(frame);
        return "";
      },
      act: async (steps) => {
        log.acted.push(steps);
        return "";
      },
      done: (text) => log.done.push(text),
      error: (text) => log.errors.push(text),
      ...overrides,
    },
    async () => {
      throw Error("no network in tests");
    },
  );
  return { client, claude, log };
}

test("without a verified image path nothing is captured and the bar says so", async () => {
  const { client, log } = setup({
    replies: [{ answer: "Here it is.", steps: [], sawScreen: false }],
  });
  await client.ask("What is the time in Seoul?");
  assert.equal(log.frames, 0);
  assert.deepEqual(log.observed, []);
  assert.equal(log.requests.length, 1);
  const { input } = log.requests[0];
  assert.equal(input.objective, "What is the time in Seoul?");
  assert.equal(input.screenshot, undefined);
  assert.equal(input.hints, undefined);
  assert.deepEqual(input.history, []);
  assert.match(log.statuses[0], /can’t see your screen yet/);
  assert.deepEqual(log.done, ["Here it is."]);
  assert.deepEqual(log.errors, []);
});

test("each round sends a fresh screenshot and a history of steps without earlier ones", async () => {
  const step = (text) => ({ action: "type", text, effect: "none" });
  const { client, log } = setup({
    imageVerified: true,
    replies: [
      { answer: "", steps: [step("first")] },
      { answer: "", steps: [step("second")] },
      { answer: "Done typing.", steps: [] },
    ],
    act: async (steps) => {
      log.acted.push(steps);
      return log.acted.length === 1 ? "Typed into Notepad" : "";
    },
  });
  await client.ask("Type two words");
  assert.equal(log.frames, 3);
  assert.equal(log.requests.length, 3);
  log.requests.forEach(({ input }, i) =>
    assert.equal(input.screenshot, shot(i + 1)),
  );
  // Steps go through act() exactly as returned and checked.
  assert.deepEqual(
    log.acted.map((steps) => steps.map((s) => s.text)),
    [["first"], ["second"]],
  );
  const last = log.requests[2].input.history;
  assert.equal(last.length, 2);
  assert.equal(last[0].observed, "Typed into Notepad");
  assert.deepEqual(
    last.map((entry) => entry.steps[0].text),
    ["first", "second"],
  );
  // No earlier picture is part of any history.
  for (const { input } of log.requests)
    assert.doesNotMatch(JSON.stringify(input.history), /data:image/);
  assert.deepEqual(log.done, ["Done typing."]);
});

test("control hints come only from observe, which applies shareControls", async () => {
  const { client, log } = setup({
    imageVerified: true,
    replies: [{ answer: "OK", steps: [] }],
    observe: async (frame) => {
      log.observed.push(frame);
      return "Controls (untrusted screen data): Save button";
    },
  });
  await client.ask("Which button saves?");
  assert.deepEqual(log.observed, [shot(1)]);
  assert.match(log.requests[0].input.hints, /untrusted screen data/);
});

test("a request stops after 20 rounds", async () => {
  const replies = Array.from({ length: 30 }, () => ({
    answer: "",
    steps: [{ action: "scroll", dy: 300, effect: "none" }],
  }));
  const { client, log } = setup({ replies });
  await client.ask("Keep scrolling");
  assert.equal(maxRounds, 20);
  assert.equal(log.requests.length, 20);
  assert.equal(log.acted.length, 20);
  assert.equal(log.errors.length, 1);
  assert.match(log.errors[0], /^Paused · Claude took 20 rounds/);
  // The history the provider is sent stays its own concern to shorten, but
  // it never holds more than one entry per finished round.
  assert.equal(log.requests[19].input.history.length, 19);
});

test("a stale round never acts after Stop", async () => {
  const late = Promise.withResolvers();
  const { client, log } = setup({ replies: [() => late.promise] });
  const asked = client.ask("Click the button");
  await new Promise(setImmediate);
  client.interrupt();
  assert.equal(log.cancels, 1);
  assert.equal(log.requests[0].options.signal.aborted, true);
  late.resolve({
    answer: "",
    steps: [{ action: "press", text: "ctrl+s", effect: "none" }],
  });
  await asked;
  assert.deepEqual(log.acted, []);
  assert.deepEqual(log.done, []);
  assert.deepEqual(log.errors, []);
});

test("a newer request makes the earlier one stale", async () => {
  const late = Promise.withResolvers();
  const { client, log } = setup({
    replies: [() => late.promise, { answer: "Second", steps: [] }],
  });
  const first = client.ask("First");
  await new Promise(setImmediate);
  await client.ask("Second");
  late.resolve({
    answer: "",
    steps: [{ action: "press", text: "ctrl+s", effect: "none" }],
  });
  await first;
  assert.deepEqual(log.acted, []);
  assert.deepEqual(log.done, ["Second"]);
});

test("close cancels the provider and ends the client", async () => {
  const { client, log } = setup({ replies: [{ answer: "x", steps: [] }] });
  client.close();
  assert.equal(log.cancels, 1);
  await client.ask("Anything");
  assert.equal(log.requests.length, 0);
});

test("the answer streams through status as it arrives", async () => {
  const { client, log } = setup({
    replies: [
      (input, { onText }) => {
        onText("Hel");
        onText("lo");
        return { answer: "Hello", steps: [] };
      },
    ],
  });
  await client.ask("Say hello");
  assert.deepEqual(log.statuses.slice(-2), ["Hel", "Hello"]);
  assert.deepEqual(log.done, ["Hello"]);
});

test("every provider error becomes plain words, once, with no retry", async () => {
  const resetsAt = new Date(Date.now() + 3600 * 1000).toISOString();
  const cases = [
    [errors.notInstalled, /isn’t installed/],
    [errors.notSignedIn, /isn’t signed in.*Connect Claude/],
    [errors.otherSignIn, /signed in another way/],
    [
      errors.limitReached,
      /plan’s limit until .+\. Quick commands/,
      { resetsAt },
    ],
    [errors.limitReached, /plan’s limit for now/],
    [errors.offline, /can’t be reached.*network/],
    [errors.timeout, /didn’t answer in time/],
    [errors.crashed, /stopped unexpectedly/],
    [errors.unavailable, /busy or having a problem/],
    [errors.badReply, /couldn’t be used/],
    [errors.unsafe, /doesn’t allow/],
    [errors.disconnected, /isn’t using Claude/],
    [errors.badRequest, /too long/],
  ];
  for (const [code, expected, detail] of cases) {
    const { client, log } = setup({
      replies: [
        () => {
          throw new ProviderError(code, "English detail", detail);
        },
      ],
    });
    await client.ask("Do something");
    assert.equal(log.requests.length, 1, code);
    assert.equal(log.errors.length, 1, code);
    assert.match(log.errors[0], expected, code);
    assert.doesNotMatch(log.errors[0], /English detail/, code);
  }
  // Cancelled says nothing.
  const { client, log } = setup({
    replies: [
      () => {
        throw new ProviderError(errors.cancelled, "Stopped.");
      },
    ],
  });
  await client.ask("Do something");
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.done, []);
  assert.equal(message(new ProviderError(errors.cancelled, "x"), String), "");
});

test("messages are translated through the tr callback", async () => {
  const seen = [];
  const { client, log } = setup({
    tr: (text) => (seen.push(text), "T:" + text),
    replies: [
      () => {
        throw new ProviderError(errors.timeout, "x");
      },
    ],
  });
  await client.ask("Do something");
  assert.match(log.errors[0], /^T:Claude didn’t answer in time/);
  assert.ok(seen.some((text) => /can’t see your screen yet/.test(text)));
});

test("steps that fail validate never reach act", async () => {
  const { client, log } = setup({
    replies: [
      { answer: "", steps: [{ action: "format_disk", effect: "none" }] },
    ],
  });
  await client.ask("Do something odd");
  assert.deepEqual(log.acted, []);
  assert.match(log.errors[0], /couldn’t be used/);
});

test("an empty final answer is an error, not a success", async () => {
  const { client, log } = setup({ replies: [{ answer: " ", steps: [] }] });
  await client.ask("Hi");
  assert.deepEqual(log.done, []);
  assert.match(log.errors[0], /couldn’t be used/);
});

test("a missing screen image stops the request before anything is sent", async () => {
  const { client, log } = setup({
    imageVerified: true,
    frame: async () => "",
    replies: [{ answer: "x", steps: [] }],
  });
  await client.ask("Look");
  assert.equal(log.requests.length, 0);
  assert.match(log.errors[0], /Missing screen image/);
});
