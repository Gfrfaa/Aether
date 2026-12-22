const test = require("node:test");
const assert = require("node:assert/strict");
const {
  ClaudeClient,
  message,
  maxRounds,
} = require("../app/intelligence/claude-client");
const { errors, ProviderError } = require("../app/intelligence/provider");

const shot = (n) => "data:image/png;base64,QUJD" + n;

test("Claude's limit is told with its time, and no other error is", async () => {
  for (const [code, told] of [
    [errors.limitReached, ["2026-12-23T18:00:00.000Z"]],
    [errors.offline, []],
  ]) {
    const heard = [];
    const { client, log } = setup({
      limited: (until) => heard.push(until),
      replies: [
        () => {
          throw new ProviderError(code, "no", {
            resetsAt: "2026-12-23T18:00:00.000Z",
          });
        },
      ],
    });
    await client.ask("hello");
    assert.deepEqual(heard, told);
    assert.equal(log.errors.length, 1);
  }
});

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
      const value =
        typeof next === "function" ? await next(input, options) : next;
      // Like the real provider, a reply says whether Claude saw the screen.
      return value && typeof value === "object" && !("sawScreen" in value)
        ? { ...value, sawScreen: imageVerified && !!input.screenshot }
        : value;
    },
    cancel: () => log.cancels++,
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
  assert.equal(
    log.statuses[0],
    "Claude can’t see your screen yet. It can answer and open apps or folders, nothing else.",
  );
  // The first answer says it plainly too, after Claude's own words.
  assert.deepEqual(log.done, [
    "Here it is.\n\nClaude can’t see your screen yet. It can answer and open apps or folders, nothing else.",
  ]);
  assert.deepEqual(log.errors, []);
});

test("the limit is told once; later answers are Claude's alone", async () => {
  const { client, log } = setup({
    replies: [
      { answer: "One.", steps: [], sawScreen: false },
      { answer: "Two.", steps: [], sawScreen: false },
    ],
  });
  await client.ask("First");
  await client.ask("Second");
  assert.match(log.done[0], /^One\.\n\nClaude can’t see your screen yet/);
  assert.equal(log.done[1], "Two.");
});

test("a blind step from a text-only round never reaches act, and the person is told why", async () => {
  for (const step of [
    { action: "click", effect: "none" },
    { action: "type", text: "hello", effect: "none" },
    { action: "press", text: "enter", effect: "none" },
    { action: "scroll", dy: 600, effect: "none" },
  ]) {
    const { client, log } = setup({
      // A provider that let it through: the client checks again.
      replies: [{ answer: "", steps: [step], sawScreen: false }],
    });
    await client.ask("Do it");
    assert.deepEqual(log.acted, [], step.action);
    assert.deepEqual(log.errors, [
      "Claude can’t act on the screen until it can see it. It can answer and open apps or folders. Nothing was done.",
    ]);
  }
  // The provider's own refusal gets the same words.
  const { client, log } = setup({
    replies: [
      () => {
        throw new ProviderError(errors.badReply, "x", { reason: "blind" });
      },
    ],
  });
  await client.ask("Click it");
  assert.match(log.errors[0], /can’t act on the screen until it can see it/);
  // Opening an app is fine.
  const open = setup({
    replies: [
      {
        answer: "",
        steps: [{ action: "open", text: "notepad", effect: "none" }],
        sawScreen: false,
      },
      { answer: "Opened.", steps: [], sawScreen: false },
    ],
  });
  await open.client.ask("Open Notepad");
  assert.equal(open.log.acted.length, 1);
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
  // Claude sees the screen, so scrolling may be proposed.
  const { client, log } = setup({ imageVerified: true, replies });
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
    imageVerified: true,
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
    imageVerified: true,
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

test("every provider error becomes plain words, once; only a refused reply is asked again", async () => {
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
      replies: Array(4).fill(() => {
        throw new ProviderError(code, "English detail", detail);
      }),
    });
    await client.ask("Do something");
    assert.equal(log.requests.length, code === errors.badReply ? 3 : 1, code);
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

test("messages go through the tr callback", async () => {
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
  for (const imageVerified of [true, false]) {
    const { client, log } = setup({
      imageVerified,
      replies: [
        { answer: "", steps: [{ action: "format_disk", effect: "none" }] },
      ],
    });
    await client.ask("Do something odd");
    assert.deepEqual(log.acted, []);
    assert.equal(log.errors.length, 1);
  }
  const { client, log } = setup({
    imageVerified: true,
    replies: [
      { answer: "", steps: [{ action: "format_disk", effect: "none" }] },
    ],
  });
  await client.ask("Do something odd");
  assert.deepEqual(log.acted, []);
  assert.match(log.errors[0], /couldn’t be used/);
});

test("a refused reply is put right by Claude: it hears why and nothing ran", async () => {
  const good = [{ action: "open", text: "notepad", effect: "none" }];
  const refused = (reason, step) => () => {
    throw new ProviderError(errors.badReply, "x", { reason, step });
  };
  const { client, log } = setup({
    imageVerified: true,
    replies: [
      refused("Unsupported app", 2),
      { answer: "", steps: good },
      { answer: "Opened.", steps: [] },
    ],
  });
  await client.ask("Open YouTube");
  assert.deepEqual(log.errors, []);
  assert.equal(log.acted.length, 1);
  assert.deepEqual(log.done, ["Opened."]);
  const told = log.requests[1].input.history.at(-1);
  assert.deepEqual(told.steps, []);
  assert.match(
    told.observed,
    /did nothing in it\. Step 2: Aether found no app with exactly that name/,
  );
});

test("Claude is asked again twice at most, then the person hears why", async () => {
  const reply = () => {
    throw new ProviderError(errors.badReply, "x", {
      reason: "Unsupported shortcut <secret from the reply>".slice(0, 20),
    });
  };
  const { client, log } = setup({ replies: [reply, reply, reply, reply] });
  await client.ask("Press it");
  assert.equal(log.requests.length, 3);
  assert.deepEqual(log.acted, []);
  assert.equal(log.errors.length, 1);
  assert.match(log.errors[0], /couldn’t be used: it used a key/);
});

test("Stop while Claude is asked again ends it", async () => {
  let client;
  const made = setup({
    replies: [
      () => {
        client.interrupt();
        throw new ProviderError(errors.badReply, "x", { reason: "empty" });
      },
      { answer: "Late.", steps: [] },
    ],
  });
  client = made.client;
  await client.ask("Hi");
  assert.equal(made.log.requests.length, 1);
  assert.deepEqual(made.log.done, []);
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

test("the person's saved instructions reach every round", async () => {
  const { client, log } = setup({
    imageVerified: true,
    preferences: "Reply in Korean. Keep answers short.",
    replies: [
      {
        answer: "",
        steps: [{ action: "press", text: "ctrl+s", effect: "none" }],
      },
      { answer: "Saved.", steps: [] },
    ],
  });
  await client.ask("Save this");
  assert.equal(log.requests.length, 2);
  for (const { input } of log.requests)
    assert.equal(input.preferences, "Reply in Korean. Keep answers short.");
});

test("after a step recovery puts to the person, Claude is not asked again", async () => {
  // Interim behaviour (commit ad33577) read the guard through uncertain();
  // main.js's judge() now folds the guard's doubt into recovery's "ask".
  let unsure = false;
  const { client, log } = setup({
    imageVerified: true,
    replies: [
      {
        answer: "Saving.",
        steps: [{ action: "press", text: "ctrl+s", effect: "none" }],
      },
      { answer: "Saved.", steps: [] },
    ],
    act: async (steps) => {
      log.acted.push(steps);
      // The guard couldn't tell whether the keys landed.
      unsure = true;
      return "";
    },
    judge: () => ({ action: unsure ? "ask" : "continue" }),
  });
  await client.ask("Save this");
  assert.equal(log.acted.length, 1);
  assert.equal(log.requests.length, 1);
  // The loop ends through done(), where main.js's finish() shows its
  // "Did that work?" notice instead of the words.
  assert.equal(log.done.length, 1);
  assert.deepEqual(log.errors, []);
  // A step the guard confirmed carries on as before.
  const sure = setup({
    imageVerified: true,
    replies: [
      {
        answer: "",
        steps: [{ action: "press", text: "ctrl+s", effect: "none" }],
      },
      { answer: "Saved.", steps: [] },
    ],
    judge: () => ({ action: "continue" }),
  });
  await sure.client.ask("Save this");
  assert.equal(sure.log.requests.length, 2);
  assert.deepEqual(sure.log.done, ["Saved."]);
});

test("a replan tells Claude to take a different approach and names the step it replaces", async () => {
  const options = [];
  const decisions = [
    { action: "replan", replanOf: "task:1", reason: "The app isn't in front." },
    { action: "continue" },
  ];
  const { client, log } = setup({
    replies: [
      { answer: "", steps: [{ action: "open", text: "notes" }] },
      { answer: "", steps: [{ action: "open", text: "calculator" }] },
      { answer: "Opened.", steps: [] },
    ],
    act: async (steps, localOnly, more) => {
      log.acted.push(steps);
      options.push([localOnly, more]);
      return "";
    },
    judge: () => decisions.shift(),
  });
  await client.ask("Open my notes");
  assert.deepEqual(options, [
    [false, { plan: true }],
    [false, { plan: true, replanOf: "task:1" }],
  ]);
  const { history } = log.requests[1].input;
  assert.match(history[0].observed, /The app isn't in front\./);
  assert.match(history[0].observed, /different approach/);
  // Only the round after the replan carries it.
  assert.doesNotMatch(log.requests[2].input.history[1].observed, /different/);
  assert.match(log.done[0], /^Opened\./);
});

test("when recovery gives up, the person is told Aether tried other ways", async () => {
  const { client, log } = setup({
    replies: [{ answer: "", steps: [{ action: "open", text: "notes" }] }],
    judge: () => ({ action: "fail" }),
  });
  await client.ask("Open my notes");
  assert.equal(log.requests.length, 1);
  assert.deepEqual(log.errors, ["Aether tried other ways and stopped."]);
  const stopped = setup({
    replies: [{ answer: "", steps: [{ action: "open", text: "notes" }] }],
    judge: () => ({ action: "stop" }),
  });
  await stopped.client.ask("Open my notes");
  assert.equal(stopped.log.requests.length, 1);
  assert.deepEqual(stopped.log.done, ["Stopped."]);
});

test("each round is charged to the task, and an empty budget ends the loop", async () => {
  let left = 3;
  const replies = Array.from({ length: 10 }, () => ({
    answer: "",
    steps: [{ action: "wait" }],
  }));
  const { client, log } = setup({
    replies,
    charge: () => left-- > 0,
  });
  await client.ask("Keep waiting");
  assert.equal(log.requests.length, 4);
  assert.match(log.errors[0], /^Paused · Claude took 20 rounds/);
});

test("what each step did, in Aether's words, replaces “saw no problem”", async () => {
  const report =
    "Step 1 (open) ran, but Aether couldn't check it. Step 2 (open) did not run.";
  const decisions = [{ action: "continue", report }, { action: "continue" }];
  const { client, log } = setup({
    replies: [
      {
        answer: "",
        steps: [
          { action: "open", text: "notes" },
          { action: "open", text: "calculator" },
        ],
      },
      { answer: "", steps: [{ action: "wait" }] },
      { answer: "Opened.", steps: [] },
    ],
    act: async (steps) => {
      log.acted.push(steps);
      return steps.length > 1 ? "" : "Waited.";
    },
    judge: () => decisions.shift(),
  });
  await client.ask("Open my notes");
  const { history } = log.requests[2].input;
  assert.equal(history[0].observed, report);
  // Without a report, as before.
  assert.equal(history[1].observed, "Waited.");
  // The guard's own words come first, then the report.
  const both = setup({
    replies: [
      { answer: "", steps: [{ action: "open", text: "notes" }] },
      { answer: "Done.", steps: [] },
    ],
    act: async () => "The screen changed.",
    judge: () => ({
      action: "replan",
      replanOf: "task:1",
      report: "Step 1 (open) ran, but the expected result didn't happen.",
    }),
  });
  await both.client.ask("Open my notes");
  assert.match(
    both.log.requests[1].input.history[0].observed,
    /^The screen changed\. Step 1 \(open\) ran, but the expected result didn't happen\. The last step did not do what was expected\./,
  );
});

// LV2: a whole plan in one round, and the screenshots counted per task.
test("a plan whose every step Aether confirmed ends with Claude's answer, in one round", async () => {
  const steps = Array.from({ length: 10 }, (_, i) => ({
    action: "click",
    effect: "none",
    target: { role: "button", name: "Step " + i },
    expect: { target: { name: "After " + i } },
  }));
  const { client, log } = setup({
    imageVerified: true,
    replies: [{ answer: "All ten are done.", steps }],
    act: async (batch, _local, options) => {
      log.acted.push({ batch, options });
      return "";
    },
    judge: () => ({ action: "done", verified: true }),
  });
  await client.ask("Do the ten things");
  assert.equal(log.requests.length, 1);
  assert.equal(log.acted.length, 1);
  assert.equal(log.acted[0].batch.length, 10);
  // act() is told it is Claude's plan, so the 20-step cap applies there.
  assert.equal(log.acted[0].options?.plan, true);
  assert.deepEqual(log.done, ["All ten are done."]);
  // Anything short of every step confirmed asks Claude again, as before.
  const again = setup({
    imageVerified: true,
    replies: [
      { answer: "Done.", steps: steps.slice(0, 2) },
      { answer: "Now done.", steps: [] },
    ],
    judge: () => ({ action: "continue" }),
  });
  await again.client.ask("Do two things");
  assert.equal(again.log.requests.length, 2);
  assert.deepEqual(again.log.done, ["Now done."]);
  // A plan without words for the person also goes back to Claude.
  const quiet = setup({
    imageVerified: true,
    replies: [
      { answer: "", steps: steps.slice(0, 2) },
      { answer: "Finished.", steps: [] },
    ],
    judge: () => ({ action: "done", verified: true }),
  });
  await quiet.client.ask("Do two things");
  assert.equal(quiet.log.requests.length, 2);
});

// Its first word is Claude's, or the screen's through Claude: it pauses nothing.
test("Claude's words that begin like a pause are marked as its answer", async () => {
  const words = "Paused · the video is stopped now";
  const ended = async (decision, answer, result) => {
    const done = [];
    const { client, log } = setup({
      imageVerified: true,
      replies: [
        { answer, steps: [{ action: "scroll", dy: 300, effect: "none" }] },
      ],
      act: async () => result,
      judge: () => decision,
      done: (...args) => done.push(args),
    });
    await client.ask("Pause the video");
    assert.deepEqual(log.errors, []);
    assert.equal(log.requests.length, 1);
    return done;
  };
  for (const decision of [
    { action: "done", verified: true },
    { action: "ask" },
  ])
    assert.deepEqual(await ended(decision, words, ""), [
      [words, { answer: true }],
    ]);
  // Aether's own words still pause.
  const own = "Paused · You took control";
  assert.deepEqual(await ended({ action: "ask" }, "", own), [[own, undefined]]);
});

test("every screenshot sent to Claude is counted, exactly, and none when blind", async () => {
  let shots = 0;
  const { client, log } = setup({
    imageVerified: true,
    replies: [
      { answer: "", steps: [{ action: "wait", effect: "none" }] },
      { answer: "", steps: [{ action: "wait", effect: "none" }] },
      { answer: "Done.", steps: [] },
    ],
    screenshotSent: () => shots++,
    judge: () => ({ action: "continue" }),
  });
  await client.ask("Look three times");
  assert.equal(log.requests.length, 3);
  assert.equal(log.requests.filter((r) => r.input.screenshot).length, 3);
  assert.equal(shots, 3);
  let blind = 0;
  const words = setup({
    replies: [{ answer: "Hi.", steps: [] }],
    screenshotSent: () => blind++,
  });
  await words.client.ask("Hello");
  assert.equal(blind, 0);
  // A missing frame sends nothing and counts nothing.
  let none = 0;
  const missing = setup({
    imageVerified: true,
    frame: async () => "",
    screenshotSent: () => none++,
  });
  await missing.client.ask("Look");
  assert.equal(missing.log.requests.length, 0);
  assert.equal(none, 0);
});
