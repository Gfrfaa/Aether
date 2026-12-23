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

test("Open Notepad makes one request, with no planner", async () => {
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

test("a short follow-up isn't planned first because of the words it joined", async () => {
  const { client, log } = setup({
    replies: { doer: [{ answer: "Here.", steps: [] }] },
  });
  const joined = `A change to the earlier request “${long}”. The new words: shorter`;
  await client.ask(joined, undefined, undefined, "shorter");
  assert.deepEqual(
    log.requests.map(({ role, input }) => [role, input.objective]),
    [["doer", joined]],
  );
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

test("after steps Aether couldn't confirm, Claude's closing answer is shown at once", async () => {
  const { client, log } = setup({
    sees: true,
    replies: {
      doer: [
        { answer: "", steps: [openStep] },
        { answer: "Bluetooth is off.", steps: [] },
      ],
    },
  });
  await client.ask("turn off bluetooth");
  // One picture for each round, and none after the closing answer.
  assert.deepEqual(
    log.requests.map((r) => [r.role, r.input.screenshot]),
    [
      ["doer", shot(1)],
      ["doer", shot(2)],
    ],
  );
  assert.equal(log.frames, 2);
  assert.equal(log.shots, 2);
  assert.equal(log.acted.length, 1);
  assert.deepEqual(log.done, ["Bluetooth is off."]);
  assert.deepEqual(log.errors, []);
  assert.deepEqual(log.roles, ["doer", null, "doer", null]);
});

test("a pay step nobody could confirm still goes to the person, with no further request or picture", async () => {
  const pay = { action: "click", x: 500, y: 500, effect: "pay" };
  const { client, log } = setup({
    sees: true,
    // What recovery says for it (app/recovery.js).
    judge: async () => ({ action: "ask" }),
    replies: { doer: [{ answer: "Paid.", steps: [pay] }] },
  });
  await client.ask("pay for the order");
  assert.deepEqual(
    log.requests.map((r) => r.role),
    ["doer"],
  );
  assert.equal(log.frames, 1);
  // done() is where main.js asks "Did that work?" instead of these words.
  assert.deepEqual(log.done, ["Paid."]);
});

test("one request when Aether confirmed every step or nothing ran; two after a step without the screen", async () => {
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
