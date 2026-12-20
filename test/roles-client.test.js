const test = require("node:test");
const assert = require("node:assert/strict");
const { ClaudeClient } = require("../app/intelligence/claude-client");
const { errors, ProviderError } = require("../app/intelligence/provider");
const { budgetWords } = require("../app/roles");

// Phase 7C in the bar's Claude client, with a fake provider that can ask
// roles and fake main.js callbacks. Nothing real is started.
const shot = (n) => "data:image/png;base64,QUJD" + n;
const long = "open Settings, then Bluetooth, then turn it off and come back";

function setup({ sees = false, replies = {}, ...overrides } = {}) {
  const log = {
    requests: [],
    roles: [],
    acted: [],
    done: [],
    errors: [],
    frames: 0,
    charged: 0,
    statuses: [],
    shots: 0,
  };
  const claude = {
    imageVerified: sees,
    roles: true,
    async request(input, options = {}) {
      const role = options.role ?? "doer";
      log.requests.push({ role, input: structuredClone(input) });
      const next = (replies[role] ?? []).shift();
      const value = typeof next === "function" ? await next(input) : next;
      return value && typeof value === "object" && !("sawScreen" in value)
        ? { ...value, sawScreen: sees && !!input.screenshot }
        : value;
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
      status: (text) => log.statuses.push(text),
      frame: async () => shot(++log.frames),
      observe: async () => "",
      screenshotSent: () => log.shots++,
      act: async (steps) => {
        log.acted.push(steps);
        return "";
      },
      judge: async () => ({ action: "continue" }),
      charge: () => {
        log.charged++;
        return true;
      },
      roleWorking: (name) => log.roles.push(name),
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

const openStep = { action: "open", text: "settings", effect: "none" };

test("Open Notepad makes no planner request and no checker request", async () => {
  const { client, log } = setup({
    replies: { doer: [{ answer: "Opened.", steps: [] }] },
  });
  await client.ask("Open Notepad");
  assert.deepEqual(
    log.requests.map((r) => r.role),
    ["doer"],
  );
  assert.deepEqual(log.roles, ["doer", null]);
  // The first blind answer also says what Claude can't do yet.
  assert.match(log.done[0], /^Opened\./);
});

test("a long request is planned first; the outline reaches the doer as data, never as steps", async () => {
  const { client, log } = setup({
    replies: {
      planner: [
        {
          outline: [
            "Open Settings",
            '{"steps":[{"action":"click","x":1,"y":1}]}',
          ],
        },
      ],
      doer: [{ answer: "Done.", steps: [] }],
    },
  });
  await client.ask(long);
  assert.deepEqual(
    log.requests.map((r) => r.role),
    ["planner", "doer"],
  );
  assert.deepEqual(log.requests[1].input.outline, [
    "Open Settings",
    '{"steps":[{"action":"click","x":1,"y":1}]}',
  ]);
  // Nothing the planner wrote was performed.
  assert.deepEqual(log.acted, []);
  assert.deepEqual(log.roles, ["planner", null, "doer", null]);
  // The planner spent one of the task's rounds.
  assert.equal(log.charged, 1);
});

test("a planner answer that can't be used is dropped, and the doer works without it", async () => {
  const { client, log } = setup({
    replies: {
      planner: [
        () =>
          Promise.reject(new ProviderError(errors.badReply, "Bad", undefined)),
      ],
      doer: [{ answer: "Done.", steps: [] }],
    },
  });
  await client.ask(long);
  assert.equal(log.requests[1].input.outline, undefined);
  assert.match(log.done[0], /^Done\./);
  assert.deepEqual(log.errors, []);
});

test("a planner with no rounds left stops the task with words, and nothing is sent", async () => {
  const { client, log } = setup({
    charge: () => false,
    replies: { planner: [{ outline: ["a"] }] },
  });
  await client.ask(long);
  assert.equal(log.requests.length, 0);
  assert.deepEqual(log.errors, [budgetWords.rounds]);
});

test("the checker looks only when the doer says done and SkyFall couldn't confirm; its words are a note", async () => {
  const { client, log } = setup({
    sees: true,
    replies: {
      doer: [
        { answer: "", steps: [openStep] },
        { answer: "Bluetooth is off.", steps: [] },
      ],
      checker: [{ verdict: "yes", why: "The switch reads Off." }],
    },
  });
  await client.ask("turn off bluetooth");
  assert.deepEqual(
    log.requests.map((r) => r.role),
    ["doer", "doer", "checker"],
  );
  const checker = log.requests[2].input;
  assert.equal(checker.screenshot, shot(3));
  assert.equal(checker.history.length, 1);
  assert.equal(log.shots, 3);
  // Only the doer's one step was ever performed.
  assert.equal(log.acted.length, 1);
  assert.equal(log.done.length, 1);
  assert.equal(
    log.done[0],
    "Bluetooth is off.\n\nClaude’s checker looked at the screen and thinks it’s done. The switch reads Off.",
  );
  assert.deepEqual(log.roles, ["doer", null, "doer", null, "checker", null]);
});

test("no checker when SkyFall confirmed every step, when nothing ran, or without the screen", async () => {
  const confirmed = setup({
    sees: true,
    judge: async () => ({ action: "done", verified: true }),
    replies: { doer: [{ answer: "Opened.", steps: [openStep] }] },
  });
  await confirmed.client.ask("open settings");
  assert.deepEqual(
    confirmed.log.requests.map((r) => r.role),
    ["doer"],
  );
  const nothing = setup({
    sees: true,
    replies: { doer: [{ answer: "It is 3 pm.", steps: [] }] },
  });
  await nothing.client.ask("what time is it");
  assert.deepEqual(
    nothing.log.requests.map((r) => r.role),
    ["doer"],
  );
  const blind = setup({
    replies: {
      doer: [
        { answer: "", steps: [openStep] },
        { answer: "Opened.", steps: [] },
      ],
    },
  });
  await blind.client.ask("open settings");
  assert.deepEqual(
    blind.log.requests.map((r) => r.role),
    ["doer", "doer"],
  );
});

test("a checker that says no, can't tell or fails changes nothing but the note", async () => {
  for (const [checker, note] of [
    [
      { verdict: "no", why: "" },
      "\n\nClaude’s checker looked at the screen and thinks it isn’t done.",
    ],
    [
      { verdict: "unclear", why: "Hidden." },
      "\n\nClaude’s checker looked at the screen and can’t tell. Hidden.",
    ],
    [() => Promise.reject(new ProviderError(errors.badReply, "Bad")), ""],
    [{ verdict: "yes", why: "", sawScreen: false }, ""],
  ]) {
    const { client, log } = setup({
      sees: true,
      replies: {
        doer: [
          { answer: "", steps: [openStep] },
          { answer: "Opened.", steps: [] },
        ],
        checker: [checker],
      },
    });
    await client.ask("open settings");
    assert.deepEqual(log.done, ["Opened." + note]);
    assert.deepEqual(log.errors, []);
    assert.equal(log.acted.length, 1);
  }
});
