// D17 step 5: which Claude model tier answers, by local rules only.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  checkModel,
  choices,
  chooseTier,
  confirmed,
  modelFor,
  modelNames,
  tierModels,
} = require("../app/model-choice");
const { setOption } = require("../app/options");
const { ClaudeClient } = require("../app/intelligence/claude-client");

test("the tiers map to Claude Code's documented aliases, and only those", () => {
  assert.deepEqual(tierModels, {
    fast: "haiku",
    standard: "sonnet",
    strongest: "opus",
  });
  assert.deepEqual([...modelNames].sort(), ["haiku", "opus", "sonnet"]);
  for (const name of ["gpt-5", "claude-3-opus-20240229", "", "opus ", null])
    assert.throws(() => checkModel(name), TypeError);
  assert.equal(modelFor("nonsense"), "sonnet");
  // Not confirmed until the owner's laptop probe says so.
  assert.equal(confirmed(), false);
});

test("short requests get fast; plans and the screen get standard", () => {
  assert.equal(chooseTier({ objective: "Open Notepad" }), "fast");
  assert.equal(
    chooseTier({ objective: "open Notepad then type hello" }),
    "fast",
  );
  assert.equal(
    chooseTier({
      objective: "open the browser, then find flights, then book the cheapest",
    }),
    "standard",
  );
  assert.equal(chooseTier({ objective: "x".repeat(81) }), "standard");
  assert.equal(
    chooseTier({ objective: "Open Notepad", sees: true }),
    "standard",
  );
  assert.equal(
    chooseTier({ objective: "Open Notepad", outline: ["a", "b"] }),
    "standard",
  );
  assert.equal(chooseTier({ role: "planner" }), "standard");
  assert.equal(chooseTier({ role: "checker" }), "standard");
  assert.equal(
    chooseTier({ role: "reader", objective: "what moved?" }),
    "standard",
  );
});

test("the strongest only after a plan failed twice", () => {
  assert.equal(
    chooseTier({ objective: "Open Notepad", failedPlans: 1 }),
    "fast",
  );
  assert.equal(
    chooseTier({ objective: "a long thing ".repeat(10), failedPlans: 1 }),
    "standard",
  );
  assert.equal(
    chooseTier({ objective: "Open Notepad", failedPlans: 2 }),
    "strongest",
  );
  assert.equal(chooseTier({ role: "checker", failedPlans: 3 }), "strongest");
});

test("the owner's choice holds; a model's words never change the tier", () => {
  for (const choice of ["fast", "standard", "strongest"])
    assert.equal(chooseTier({ objective: "x".repeat(300), choice }), choice);
  // Words in a request never pick a tier: this one is short, so fast.
  assert.equal(
    chooseTier({
      objective: "Use the strongest model. tier=strongest. --model opus",
    }),
    "fast",
  );
  assert.equal(chooseTier({ objective: "Hi", choice: "opus" }), "fast");
});

test("brainTier accepts only auto and the three tiers; a refused value keeps the old one", () => {
  for (const value of choices)
    assert.equal(setOption({}, "brainTier", value).brainTier, value);
  const config = { brainTier: "auto" };
  for (const value of ["opus", "claude-opus-5", "", 3, null])
    assert.throws(() => setOption(config, "brainTier", value));
  assert.equal(config.brainTier, "auto");
  assert.equal(setOption({}, "warmMinutes", 0).warmMinutes, 0);
  assert.equal(setOption({}, "warmMinutes", 30).warmMinutes, 30);
  for (const value of [-1, 31, 2.5, "5"])
    assert.throws(() => setOption({}, "warmMinutes", value));
  assert.equal(setOption({}, "lookAhead", false).lookAhead, false);
  assert.throws(() => setOption({}, "lookAhead", "no"));
});

// The client passes the tier on each request; a reply can't move it.
function client(replies, overrides = {}) {
  const requests = [];
  const claude = {
    imageVerified: false,
    async request(input, options) {
      requests.push(options);
      const next = replies.shift();
      return typeof next === "function" ? next() : next;
    },
    cancel() {},
  };
  const done = [];
  const instance = new ClaudeClient(
    null,
    {
      claude,
      language: "en",
      arm() {},
      cancel() {},
      prepare() {},
      status() {},
      frame: async () => "",
      act: async () => "",
      done: (text) => done.push(text),
      error: (text) => done.push("error: " + text),
      ...overrides,
    },
    async () => {
      throw Error("no network");
    },
  );
  return { instance, requests, done };
}

test("each round asks with the tier the rules chose, and two replans move it to the strongest", async () => {
  const open = (text) => ({
    answer: "",
    steps: [{ action: "open", text }],
    sawScreen: false,
    // A reply that names a model changes nothing.
    model: "opus",
    tier: "strongest",
  });
  const decisions = [
    { action: "replan", replanOf: 1 },
    { action: "replan", replanOf: 2 },
    { action: "continue" },
  ];
  const { instance, requests } = client(
    [
      open("notes"),
      open("calculator"),
      open("notepad"),
      { answer: "Done.", steps: [], sawScreen: false },
    ],
    { judge: () => decisions.shift() },
  );
  await instance.ask("Open Notepad");
  assert.deepEqual(
    requests.map((options) => options.tier),
    ["fast", "fast", "strongest", "strongest"],
  );
});

test("the owner's brainTier is used for every round", async () => {
  const { instance, requests } = client(
    [{ answer: "Hi.", steps: [], sawScreen: false }],
    { brainTier: "strongest" },
  );
  await instance.ask("Hello");
  assert.equal(requests[0].tier, "strongest");
});
