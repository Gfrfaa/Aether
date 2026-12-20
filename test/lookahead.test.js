// D19: think ahead while acting. Fakes only: no real Claude, no input.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  batchKey,
  createLookAhead,
  kindOf,
  minSamples,
  whyNot,
} = require("../app/lookahead");
const { ClaudeClient } = require("../app/intelligence/claude-client");

test("a draft is usable only when the batch verified, recovery said continue and the window is the same", () => {
  const steps = [{ action: "open", text: "notepad" }];
  const draft = { key: batchKey(steps), generation: 3 };
  const good = {
    key: batchKey(steps),
    generation: 3,
    decision: { action: "continue", checked: true },
    stateAtJudge: "1234",
    stateNow: "1234",
  };
  assert.equal(whyNot(draft, good), null);
  const cases = {
    unverified: { decision: { action: "continue" } },
    decision: { decision: { action: "ask", checked: true } },
    screen: { stateNow: "9999" },
    changed: { generation: 4 },
  };
  for (const [why, change] of Object.entries(cases))
    assert.equal(whyNot(draft, { ...good, ...change }), why, why);
  for (const action of ["ask", "replan", "stop", "fail"])
    assert.equal(
      whyNot(draft, { ...good, decision: { action, checked: true } }),
      "decision",
    );
  // No window known: never assumed to match.
  assert.equal(
    whyNot(draft, { ...good, stateAtJudge: "", stateNow: "" }),
    "screen",
  );
  assert.equal(
    whyNot({ ...draft, key: batchKey([{ action: "wait" }]) }, good),
    "changed",
  );
  assert.equal(whyNot(null, good), "missing");
});

test("look-ahead goes off for a kind once more than half its drafts were thrown away", () => {
  const stats = createLookAhead();
  assert.equal(minSamples, 4);
  for (let i = 0; i < 2; i++) stats.record("open", true);
  for (let i = 0; i < 2; i++) stats.record("open", false);
  assert.equal(stats.allowed("open"), true, "exactly half stays on");
  stats.record("open", false);
  assert.equal(stats.allowed("open"), false, "3 of 5 thrown away");
  assert.equal(stats.allowed("click"), true, "other kinds are separate");
  // Fewer than four drafts never switch it off.
  const early = createLookAhead();
  early.record("type", false);
  early.record("type", false);
  assert.equal(early.allowed("type"), true);
  // Kinds are fixed words, never text.
  assert.equal(kindOf([{ action: "open", text: "my secret" }]), "open");
  assert.equal(kindOf([{ action: "Type THIS" }]), "other");
  assert.deepEqual(Object.keys(stats.stats()).sort(), ["click", "open"]);
  assert.doesNotMatch(JSON.stringify(stats.stats()), /secret/);
});

// A fake provider and fake main.js callbacks. The provider answers each
// request in turn; a draft is told apart by its assumed last history entry.
function setup({ replies = [], decisions = [], ...overrides } = {}) {
  const log = {
    requests: [],
    acted: [],
    done: [],
    errors: [],
    active: 0,
    most: 0,
    aborted: [],
    measures: [],
  };
  const claude = {
    imageVerified: false,
    async request(input, options) {
      log.requests.push({ input: structuredClone(input), options });
      log.active++;
      log.most = Math.max(log.most, log.active);
      try {
        const next = replies.shift();
        const value =
          typeof next === "function" ? await next(input, options) : next;
        if (options.signal?.aborted) throw Error("aborted");
        return value;
      } finally {
        log.active--;
        if (options.signal?.aborted) log.aborted.push(log.requests.length);
      }
    },
    cancel() {},
  };
  const client = new ClaudeClient(
    null,
    {
      claude,
      language: "en",
      lookAhead: true,
      arm() {},
      cancel() {},
      prepare() {},
      status() {},
      frame: async () => "",
      act: async (steps) => {
        log.acted.push(steps.map((s) => s.action + ":" + (s.text ?? "")));
        return "";
      },
      judge: () => decisions.shift() || { action: "continue", checked: true },
      stateKey: () => "77",
      measure: (name, ms) => log.measures.push(name),
      done: (text) => log.done.push(text),
      error: (text) => log.errors.push(text),
      ...overrides,
    },
    async () => {
      throw Error("no network");
    },
  );
  return { client, log };
}
const plan = (text, extra = {}) => ({
  answer: "",
  steps: [{ action: "open", text, ...extra }],
  sawScreen: false,
});
const isDraft = (request) =>
  request.input.history.at(-1)?.observed?.startsWith("Not yet observed");
const later =
  (value, ms = 5) =>
  () =>
    new Promise((resolve) => setTimeout(() => resolve(value), ms));

test("a draft that came true becomes the next plan, and still goes through act() like any plan", async () => {
  const { client, log } = setup({
    replies: [
      plan("notepad"),
      later(plan("calculator")), // the draft, asked while notepad opens
      later({ answer: "Done.", steps: [], sawScreen: false }), // draft 2
    ],
    decisions: [
      { action: "continue", checked: true },
      { action: "continue", checked: true },
    ],
  });
  await client.ask("Open Notepad then Calculator");
  assert.deepEqual(log.acted, [["open:notepad"], ["open:calculator"]]);
  assert.equal(log.requests.length, 3);
  assert.ok(isDraft(log.requests[1]));
  // The draft saw no screen and no controls.
  assert.equal(log.requests[1].input.screenshot, undefined);
  assert.equal(log.requests[1].input.hints, undefined);
  assert.match(log.done[0], /^Done\./);
  assert.ok(log.measures.includes("lookahead.gap.draft"));
});

test("a draft is thrown away when one step of the batch wasn't verified", async () => {
  const { client, log } = setup({
    replies: [
      plan("notepad"),
      later(plan("calculator")), // the draft: must never run
      plan("notes"), // the fresh plan
      { answer: "Done.", steps: [], sawScreen: false },
    ],
    decisions: [{ action: "continue" }, { action: "continue" }],
  });
  client.lookAhead = true;
  await client.ask("Open Notepad");
  const flat = log.acted.flat();
  assert.ok(!flat.includes("open:calculator"), "the draft never reached act()");
  assert.ok(flat.includes("open:notes"));
  // The fresh plan was asked after the draft ended: never two at once.
  assert.ok(log.most <= 1, "requests never overlap");
});

test("a window that changed while the batch ran throws the draft away", async () => {
  let window = 1;
  const { client, log } = setup({
    replies: [
      plan("notepad"),
      later(plan("calculator")),
      plan("notes"),
      { answer: "Done.", steps: [], sawScreen: false },
    ],
    stateKey: () => String(window++),
  });
  await client.ask("Open Notepad");
  assert.ok(!log.acted.flat().includes("open:calculator"));
});

test("a costly draft step still goes to act(), where the review is, and nowhere else", async () => {
  const costly = {
    answer: "",
    steps: [{ action: "open", text: "notepad", effect: "sends" }],
    sawScreen: false,
  };
  const reviewed = [];
  const { client, log } = setup({
    replies: [
      plan("notes"),
      later(costly),
      later({ answer: "Done.", steps: [], sawScreen: false }),
    ],
    act: async (steps, localOnly, options) => {
      // main.js's act() opens the review for any step that needs one; here
      // every step is recorded with what came with it.
      reviewed.push({ steps, localOnly, options });
      return "";
    },
  });
  await client.ask("Open notes then send it");
  assert.equal(reviewed.length, 2);
  const second = reviewed[1];
  assert.equal(second.steps[0].effect, "sends");
  // Never as the person's own local command, which skips the review.
  assert.equal(second.localOnly, false);
  assert.equal(second.options.plan, true);
  // A draft never counts as a replan.
  assert.equal(second.options.replanOf, undefined);
});

test("Stop while the hands run cancels the draft, and no draft step is sent after", async () => {
  let release;
  const { client, log } = setup({
    replies: [
      plan("notepad"),
      (input, options) =>
        new Promise((resolve, reject) => {
          options.signal.addEventListener("abort", () =>
            reject(Error("aborted")),
          );
          release = () => resolve(plan("calculator"));
        }),
    ],
    act: async (steps) => {
      log.acted.push(steps.map((s) => s.action + ":" + s.text));
      // The person presses Stop while the first batch runs.
      client.interrupt();
      return "";
    },
  });
  await client.ask("Open Notepad");
  release?.();
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(log.acted, [["open:notepad"]]);
  assert.equal(log.requests.length, 2);
  assert.ok(log.requests[1].options.signal.aborted, "the draft was cancelled");
});

test("a paused task (recovery asks the person) throws the draft away", async () => {
  const { client, log } = setup({
    replies: [plan("notepad"), later(plan("calculator"))],
    decisions: [{ action: "ask", checked: true }],
  });
  await client.ask("Open Notepad");
  assert.deepEqual(log.acted, [["open:notepad"]]);
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert.deepEqual(log.acted, [["open:notepad"]]);
});

test("a redirect (a new request) cancels the old request's draft", async () => {
  let second;
  const { client, log } = setup({
    replies: [
      plan("notepad"),
      (input, options) =>
        new Promise((resolve, reject) =>
          options.signal.addEventListener("abort", () =>
            reject(Error("aborted")),
          ),
        ),
      { answer: "Sure.", steps: [], sawScreen: false },
    ],
    act: async (steps) => {
      log.acted.push(steps.map((s) => s.action + ":" + s.text));
      if (!second) second = client.ask("Actually, open Calculator");
      return "";
    },
  });
  await client.ask("Open Notepad");
  await second;
  assert.ok(log.requests[1].options.signal.aborted);
  assert.deepEqual(log.acted, [["open:notepad"]]);
});

test("no draft without a round to spend, with the screen, or with look-ahead off", async () => {
  for (const overrides of [
    { charge: () => false },
    { lookAhead: false },
    { lookAhead: undefined },
  ]) {
    const { client, log } = setup({
      replies: [
        plan("notepad"),
        { answer: "Done.", steps: [], sawScreen: false },
      ],
      ...overrides,
    });
    await client.ask("Open Notepad");
    assert.ok(!log.requests.some(isDraft), JSON.stringify(overrides));
  }
  // With screenshots going to Claude a draft can't see its screen: none.
  const seeing = setup({
    replies: [
      { ...plan("notepad"), sawScreen: true },
      { answer: "Done.", steps: [], sawScreen: true },
    ],
    frame: async () => "data:image/png;base64,QUJD",
  });
  seeing.client.claude.imageVerified = true;
  await seeing.client.ask("Open Notepad");
  assert.ok(!seeing.log.requests.some(isDraft));
});

test("a kind with too many thrown-away drafts gets none", async () => {
  const stats = createLookAhead();
  for (let i = 0; i < 4; i++) stats.record("open", false);
  const { client, log } = setup({
    replies: [
      plan("notepad"),
      { answer: "Done.", steps: [], sawScreen: false },
    ],
    lookahead: stats,
  });
  await client.ask("Open Notepad");
  assert.ok(!log.requests.some(isDraft));
});

test("a used draft spends one round, not two; a thrown-away one still spent its own", async () => {
  let charges = 0;
  const { client } = setup({
    replies: [
      plan("notepad"),
      later(plan("calculator")),
      later({ answer: "Done.", steps: [], sawScreen: false }),
    ],
    charge: () => {
      charges++;
      return true;
    },
  });
  await client.ask("Open Notepad then Calculator");
  // Two drafts asked (2), the first batch's round (1); the batch from the
  // draft spent its round when the draft was asked.
  assert.equal(charges, 3);
});
