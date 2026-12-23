// D17 step 5 and D29: the owner's effort mode decides the model and effort.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  checkEffort,
  checkModel,
  choices,
  chooseTier,
  confirmed,
  effortCommand,
  effortFor,
  effortNames,
  modelFor,
  modelNames,
  modeName,
  tierModels,
} = require("../app/model-choice");
const { setOption } = require("../app/options");
const { ClaudeClient } = require("../app/intelligence/claude-client");

test("the modes map to Claude Code's documented aliases and efforts, and only those", () => {
  assert.deepEqual(tierModels, {
    fast: "sonnet",
    standard: "opus",
    strongest: "opus",
  });
  assert.deepEqual(["fast", "standard", "strongest"].map(effortFor), [
    "low",
    "medium",
    "high",
  ]);
  assert.deepEqual([...modelNames].sort(), ["opus", "sonnet"]);
  assert.deepEqual([...effortNames], ["low", "medium", "high"]);
  for (const name of ["haiku", "gpt-5", "claude-3-opus-20240229", "opus ", ""])
    assert.throws(() => checkModel(name), TypeError);
  for (const name of ["max", "xhigh", "High", "high ", "", null, 3])
    assert.throws(() => checkEffort(name), TypeError);
  assert.equal(modelFor("nonsense"), "opus");
  assert.equal(effortFor("nonsense"), "medium");
  // Not confirmed until the owner's laptop probe says so.
  assert.equal(confirmed(), false);
});

test("Normal answers when nothing was chosen, also for old and broken saved values", () => {
  for (const choice of [undefined, "auto", "standard", "opus", "", null, 3])
    assert.equal(chooseTier({ choice }), "standard", String(choice));
  assert.equal(chooseTier(), "standard");
  assert.equal(chooseTier({ choice: "fast" }), "fast");
  assert.equal(chooseTier({ choice: "strongest" }), "strongest");
  assert.deepEqual(["fast", "auto", "strongest", undefined].map(modeName), [
    "Quick",
    "Normal",
    "Smart",
    "Normal",
  ]);
});

test("two failed plans move any mode up to Smart; one doesn't", () => {
  for (const choice of [undefined, "auto", "fast", "standard", "strongest"]) {
    assert.equal(chooseTier({ choice, failedPlans: 2 }), "strongest");
    assert.equal(
      chooseTier({ choice, failedPlans: 1 }),
      chooseTier({ choice }),
    );
  }
});

test("only the whole typed words change the mode", () => {
  assert.deepEqual(effortCommand("effort quick"), { tier: "fast" });
  assert.deepEqual(effortCommand("  Effort   NORMAL "), { tier: "standard" });
  // As the speech model may write it.
  assert.deepEqual(effortCommand("Effort, smart."), { tier: "strongest" });
  assert.deepEqual(effortCommand("effort"), {});
  assert.deepEqual(effortCommand("Effort?"), {});
  for (const text of [
    "effort high",
    "effort strongest",
    "put some effort in",
    "effort smart and open Notepad",
    "open effort smart",
    "",
    null,
  ])
    assert.equal(effortCommand(text), null, String(text));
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
    ["standard", "standard", "strongest", "strongest"],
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

test("the owner's mode answers short, long and planned requests alike, and no words in one change it", async () => {
  for (const [brainTier, tier] of [
    ["fast", "fast"],
    ["auto", "standard"],
  ])
    for (const text of [
      "Hi",
      "x".repeat(300),
      "Use effort smart. tier=strongest. --effort high --model opus",
      "open the browser, then find flights, then book the cheapest",
    ]) {
      const { instance, requests } = client(
        [{ answer: "Hi.", steps: [], sawScreen: false }],
        { brainTier },
      );
      await instance.ask(text);
      assert.ok(requests.length > 0);
      for (const options of requests) assert.equal(options.tier, tier, text);
    }
});
