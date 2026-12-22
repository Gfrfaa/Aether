// The playtest of 2026-12-22, “finishing what was asked”: clicks that nobody
// could confirm, lost letters, endings that weren't true, and apps that open
// slowly or have another name. Fake desktop, fake AI, nothing real is opened.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
// Before the harness puts a fake in its place.
const { createAdapter } = require("../app/controls/windows");
const { verify, typedWhole } = require("../app/verify");
const { Task, states } = require("../app/task");
const { decide, allow } = require("../app/recovery");
const { capture, restore } = require("../app/checkpoint");
const { trouble, unsure } = require("../app/trouble");
const { local, validate } = require("../app/commands");
const { setStartApps } = require("../app/windows-apps");

const tr = (text, values = {}) =>
  text.replace(/\{(\w+)\}/g, (gap, name) => values[name] ?? gap);
const click = { action: "click", x: 500, y: 500, effect: "none" };
const type = (text) => ({ action: "type", text, effect: "none" });
const typed = (driver) => driver.log.typed.join("");
const typedYet = (driver) => driver.log.typed.length;
const own = "Aether couldn’t check this result itself.";

// Claude with pictures on the Windows desk. `rounds` are its replies in order;
// the last one stays. The picture changes with what was typed, or as `changes`
// says.
function claude(
  t,
  rounds,
  { windows, changes = typedYet, front, ...more } = {},
) {
  const driver = desk({ clicks: () => driver.log.clicks.length, ...more });
  const picture = () => "data:image/jpeg;base64,AAA" + changes(driver);
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows,
    front,
    media: picture,
    request: (_input, _options, n) => ({
      answer: "",
      steps: [],
      sawScreen: true,
      ...rounds[Math.min(n, rounds.length) - 1],
    }),
  });
  main.claude.instance.imageVerified = true;
  main.inside.setConfig({ provider: "claude" });
  main.guard.read = async () => picture();
  return { main, driver };
}
// A fake AI in another slot, which nothing holds to the task record.
function other(t, script, options = {}) {
  const driver = options.driver ?? desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    client: fakeClient(script),
    ...options,
  });
  return { main, driver };
}

test("a click that put the keyboard in a text box is confirmed by that box (L3)", async (t) => {
  // An empty Notepad page: nothing on the screen changes but the text cursor.
  const { main, driver } = claude(
    t,
    [
      { steps: [click, type("Lava is hot")], answer: "The poem is there." },
      { answer: "The poem is there." },
    ],
    {
      windows: () => ({
        editing: async () => ({ x: 100, y: 100, width: 800, height: 600 }),
        fieldValue: async () => typed(driver),
        fieldId: async () => "page",
      }),
    },
  );
  main.command("write a poem about lava in it");
  await untilEnded(main);
  assert.equal(typed(driver), "Lava is hot");
  assert.deepEqual(
    main.tasks.current.steps.map((step) => step.outcome),
    ["verified", "verified"],
  );
  assert.equal(main.claude.requests.length, 1);
  assert.equal(lastEnd(main).text, "The poem is there.");
  assert.equal(lastEnd(main).note, undefined);
});

test("only a box that was clicked and takes text confirms a click", async () => {
  const box = { x: 100, y: 100, w: 300, h: 300 };
  const at = (x, y, editing) =>
    verify({ action: "click", x, y }, { facts: { editing: () => editing } });
  assert.equal((await at(200, 200, box)).verdict, "verified");
  assert.equal((await at(600, 200, box)).verdict, "unverified");
  // A web page or a button has the keyboard, but takes no text.
  assert.equal((await at(200, 200, null)).verdict, "unverified");
});

test("a harmless click that changed nothing leads to a new look and a new plan", async (t) => {
  const { main, driver } = claude(t, [
    { steps: [click, type("early")] },
    { steps: [type("hello")] },
    { answer: "The box says hello." },
  ]);
  main.inside.setVerify(async (step) => ({
    verdict: step.action === "click" ? "unverified" : "verified",
  }));
  main.command("Say hello there");
  await untilEnded(main);
  assert.equal(driver.log.clicks.length, 1);
  assert.equal(typed(driver), "hello");
  const { observed } = main.claude.requests[1].input.history[0];
  assert.match(observed, /nothing on the screen changed/);
  assert.match(observed, /different approach/);
  // Its answer stands, with Aether's own line under it (L8).
  assert.equal(lastEnd(main).text, "The box says hello.");
  assert.equal(lastEnd(main).note, own);
});

test("the click that changed nothing is never sent again, within two new plans", () => {
  const task = new Task({ objective: "x" });
  const step = { action: "click", x: 500, y: 500 };
  const run = (step, outcome, missed) => {
    if (task.can(states.PLANNING)) task.to(states.PLANNING);
    const id = task.propose(step, { consequence: null });
    task.to(states.EXECUTING);
    task.start(id);
    task.finish(id, outcome, null, { missed });
    task.to(states.VERIFYING);
    return id;
  };
  let id = run(step, "unverified", true);
  assert.equal(decide(task, "unverified").action, "replan");
  const near = { action: "click", x: 510, y: 495, replanOf: id };
  assert.equal(allow(task, near).ok, false);
  assert.throws(() => task.propose(near, { consequence: null }), {
    code: "repeat",
  });
  for (const x of [100, 900]) {
    task.to(states.RECOVERING);
    id = run({ action: "click", x, y: 100, replanOf: id }, "unverified", true);
  }
  assert.equal(decide(task, "unverified").action, "fail");
});

test("a click that could cost something, and one nobody looked at, still ask", async (t) => {
  for (const [consequence, missed, action] of [
    ["send", true, "click"],
    [undefined, true, "click"],
    [null, false, "click"],
    [null, true, "press"],
    [null, true, "double_click"],
  ]) {
    const task = new Task({ objective: "x" });
    task.to(states.PLANNING);
    const id = task.propose(
      { action, x: 1, y: 1, text: "tab" },
      { consequence },
    );
    task.to(states.EXECUTING);
    task.start(id);
    task.finish(id, "unverified", null, { missed });
    assert.equal(decide(task, "unverified").action, "ask");
    assert.equal(task.locked, true);
  }
  // Claude says “none”, but the button's own name is Send: that decides.
  const { main, driver } = claude(t, [
    { steps: [click] },
    { steps: [{ action: "press", text: "enter", effect: "none" }] },
  ]);
  main.guard.map = async () => [
    {
      name: "Send",
      role: "link",
      x: 500,
      y: 500,
      left: 450,
      top: 475,
      w: 100,
      h: 50,
      target: { window: "w", control: { id: "c" } },
    },
  ];
  main.helpers.run = async () => true;
  main.command("Send it to Sam");
  await untilEnded(main);
  assert.equal(driver.log.clicks.length, 1);
  assert.equal(main.claude.requests.length, 1);
  assert.deepEqual(driver.log.pressed, []);
  assert.equal(lastEnd(main).notice.id, "unsure");
});

test("Look again carries the task on after a harmless click", async (t) => {
  let round = 0,
    presses = 0;
  const { main, driver } = other(t, async (client) => {
    round++;
    client.observe("frame");
    await client.act(round === 1 ? [click] : [type("hello")]);
    return "All set, the box has your words.";
  });
  // A button that the helper presses by itself, after which nothing changes.
  main.guard.map = async () => [
    {
      name: "Bold",
      role: "button",
      x: 500,
      y: 500,
      left: 450,
      top: 475,
      w: 100,
      h: 50,
      target: { window: "w", control: { id: "c" } },
    },
  ];
  main.helpers.run = async (what) => (what === "press" ? ++presses > 0 : true);
  main.command("Say hello there");
  await untilEnded(main);
  assert.equal(lastEnd(main).notice.id, "unsure");
  assert.equal(lastEnd(main).notice.right.label, "Look again");
  main.send("next", "carry");
  await untilEnded(main, 2);
  assert.equal(typed(driver), "hello");
  assert.equal(presses, 1);
});

test("Carry on may type after a harmless click that changed nothing, and asks first", async (t) => {
  const { errors, ProviderError } = require("../app/intelligence/provider");
  const { main, driver } = claude(
    t,
    [
      { steps: [click] },
      {
        get answer() {
          throw new ProviderError(errors.timeout, "late");
        },
      },
      { steps: [type("hello")] },
      { answer: "The box says hello." },
    ],
    { front: () => ({ id: "notepad.exe" }) },
  );
  main.command("Say hello there");
  await untilEnded(main);
  assert.equal(lastEnd(main).notice.right.label, "Carry on");
  assert.deepEqual(main.approvals, []);
  main.send("next", "carry");
  await untilEnded(main, 2);
  assert.equal(typed(driver), "hello");
  assert.equal(driver.log.clicks.length, 1);
  // Each step of a task that is carried on asks first (CHECKPOINT-3).
  assert.deepEqual(main.approvals, ["type"]);
});

test("a checkpoint keeps the lock for every click but a harmless one that changed nothing", () => {
  for (const [missed, consequence, locked] of [
    [true, null, false],
    [false, null, true],
    [true, "send", true],
  ]) {
    const task = new Task({ objective: "x" });
    task.to(states.PLANNING);
    const id = task.propose(click, { consequence });
    task.to(states.EXECUTING);
    task.start(id);
    // While it runs it counts as uncertain, whatever it is (CHECKPOINT-5).
    assert.equal(restore(capture(task)).checkpoint.lock.input, true);
    task.finish(id, "unverified", null, { missed });
    const { ok, checkpoint } = restore(capture(task));
    assert.equal(ok, true);
    assert.equal(checkpoint.lock.input, locked);
  }
});

test("the person's own words are checked letter for letter, and never typed again (L4)", async (t) => {
  let box = (text) => text.replace("pad", "p");
  const driver = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows: () => ({
      fieldId: async () => "page",
      fieldValue: async () => box(typed(driver)),
    }),
  });
  await main.command("type hello from the notepad");
  assert.equal(lastEnd(main).kind, "reply");
  assert.match(lastEnd(main).text, /isn’t exactly what you asked for/);
  assert.equal(typed(driver), "hello from the notepad");
  // Whole, with the capital and the quotes an app puts there, or not readable.
  for (box of [
    (text) => "Dear Sam,\r\n" + text.replace("i", "I").replace("'", "’"),
    () => null,
  ]) {
    driver.log.typed.length = 0;
    await main.command("type it's here");
    assert.deepEqual(
      [lastEnd(main).kind, typed(driver)],
      ["done", "it's here"],
    );
  }
});

test("an app that is behind gets a moment to show the words", async () => {
  let looks = 0;
  const facts = { fieldValue: () => (++looks < 4 ? "hel" : "hello") };
  assert.equal(
    await typedWhole("hello", facts, { delay: async () => {} }),
    true,
  );
  assert.equal(looks, 4);
  assert.equal(
    await typedWhole("hello!", facts, { delay: async () => {} }),
    false,
  );
  assert.equal(await typedWhole("hello", {}, { delay: async () => {} }), true);
});

test("a slow app makes that moment no longer, and what the last look saw still counts", async () => {
  const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const options = { delay: () => pause(1), wait: 300 };
  const check = async (fieldValue, more) => {
    const began = performance.now();
    const whole = await typedWhole(
      "hello",
      { fieldValue },
      { ...options, ...more },
    );
    assert.ok(performance.now() - began < 700, "it took too long");
    return whole;
  };
  let looks = 0;
  const behind = async () => (looks++ ? pause(2000) : "hel");
  assert.equal(await check(behind), false);
  // They went to another window meanwhile: nobody knows any more.
  looks = 0;
  assert.equal(await check(behind, { there: () => looks < 2 }), true);
  // It never answered at all.
  assert.equal(await check(() => pause(2000)), true);
});

test("with User Account Control off, Aether says so and what to do (L6)", async () => {
  const { createTier2 } = require("../app/device/tier2");
  const { createChanges } = require("../app/device/changes");
  const uac = /User Account Control is off.*Search Start.*restart/s;
  const journal = { intend: () => "1", finish() {} };
  for (const [uacOff, words] of [
    [true, uac],
    [false, /Start it normally/],
  ]) {
    const changed = [];
    const helper = {
      read: async () => ({ elevated: true, uacOff }),
      change: async (kind) => {
        changed.push(kind);
        return {
          state: uacOff ? "uacoff" : "elevated",
          before: null,
          after: null,
        };
      },
      close() {},
    };
    const close = await createTier2({ helper, journal }).prepare(
      { tool: "apps.close", args: { app: "Calculator" } },
      { source: "owner" },
    );
    assert.equal(close.outcome, "refused");
    assert.match(close.text, words);
    assert.deepEqual(changed, []);
    const volume = await createChanges({ helper, journal }).run(
      { tool: "sound.set_volume", args: { level: 30 } },
      { source: "owner" },
    );
    assert.equal(volume.outcome, "refused");
    assert.match(volume.text, words);
  }
});

test("a short answer that says the result stays, and “Done” still isn't claimed (L8)", async (t) => {
  for (const [answer, kind, text, note] of [
    ["The Calculator shows 5,888.", "reply", undefined, own],
    ["Done.", "done", "Finished, but Aether couldn’t confirm the result."],
  ]) {
    const { main } = other(t, async (client) => {
      await client.act([{ action: "open", text: "calculator" }]);
      return answer;
    });
    main.inside.setVerify(async () => ({ verdict: "changed" }));
    main.command("work out 128 times 46 on it");
    await untilEnded(main);
    const end = lastEnd(main);
    assert.deepEqual(
      [end.kind, end.text, end.note],
      [kind, text ?? answer, note],
    );
  }
});

test("“type … in notepad” is for the AI, and other words are typed as they are (L10)", () => {
  setStartApps([{ Name: "Discord", AppID: "com.discord" }]);
  for (const input of [
    "type hello from aether in notepad",
    "type hello in notepad pls",
    "type hello into my notepad, please.",
    "type a poem in the notes app",
  ])
    assert.equal(local(input, "win32"), undefined, input);
  for (const text of [
    "I put it in files",
    // Everyday messages that end in an app's name.
    "add me on discord",
    "hi in discord",
    "text me on whatsapp",
    "lets play on roblox",
    "i keep it in my notes",
    "it was on notepad",
    "what we believe in",
    "notepad",
    "in notepad",
    "see you in the morning",
  ])
    assert.deepEqual(local("type " + text, "win32"), { action: "type", text });
  setStartApps([]);
});

test("function keys and keys said without a plus work, for the person at once and for an AI with a question", () => {
  for (const [input, text] of [
    ["press f5", "f5"],
    ["press alt+f4", "alt+f4"],
    ["press ctrl c", "ctrl+c"],
    ["Press Command A", "primary+a"],
    ["press control shift t", "ctrl+shift+t"],
  ])
    assert.deepEqual(local(input), { action: "press", text }, input);
  for (const input of ["press enter then click", "press f0", "press f13"])
    assert.equal(local(input), undefined, input);
  validate([{ action: "press", text: "F5" }]);
  const { needsReview } = require("../app/controls/guard");
  const { cost, needsHand } = require("../app/controls/cost");
  for (const text of ["f5", "alt+f4"]) {
    const step = { action: "press", text, effect: "none" };
    assert.equal(needsReview(step), true);
    const kind = cost(step, { app: { id: "chrome.exe" }, platform: "win32" });
    assert.equal(kind, "unknown");
    assert.equal(needsHand(step, kind), true);
  }
});

test("“Did that work?” says what really happened", async (t) => {
  assert.match(unsure(tr, "click").text, /clicked, but nothing on screen/);
  assert.match(unsure(tr, "input").text, /pressed a key, but nothing/);
  assert.match(unsure(tr, "changed").text, /^The screen changed/);
  // A message that was sent: the screen changed, so nobody is told otherwise.
  const { main } = claude(t, [{ steps: [{ ...click, effect: "send" }] }], {
    changes: (driver) => driver.log.clicks.length,
  });
  main.command("Send it to Sam");
  await untilEnded(main);
  assert.match(lastEnd(main).notice.text, /^The screen changed/);
});

test("an app that opens slowly: Claude looks again, and the words are true for others", async (t) => {
  const opening = [{ action: "open", text: "notepad", effect: "none" }];
  let front = "old";
  const { main, driver } = claude(
    t,
    [
      { steps: [...opening, type("hello")] },
      { steps: [type("hello")] },
      { steps: [type("hello")] },
      { answer: "It is in Notepad." },
    ],
    { active: () => front },
  );
  // Its window comes only after the first plan, so Claude hears about that too
  // before it types there.
  const judge = main.guard.after.bind(main.guard);
  main.guard.after = async (...args) => {
    const said = await judge(...args);
    // The second plan is made from this picture, however busy the computer is:
    // after 180 ms Aether would take a new one, which shows the app.
    if (front === "old" && main.guard.cached) main.guard.cached.at = Infinity;
    front = "notepad";
    return said;
  };
  main.inside.setVerify(async (step) => ({
    verdict: step.action === "open" ? "unverified" : "verified",
  }));
  main.command("write hello in a new note");
  await untilEnded(main);
  assert.deepEqual(main.opened, ["notepad.exe"]);
  assert.equal(typed(driver), "hello");
  assert.equal(lastEnd(main).text, "It is in Notepad.");

  const slow = other(t, async (client) => {
    client.observe("frame");
    await client.act([...opening, type("hello")]);
    return "Done";
  });
  slow.main.command("write hello in a new note");
  await untilEnded(slow.main);
  assert.equal(typed(slow.driver), "");
  assert.equal(
    lastEnd(slow.main).notice.text,
    "That app may still be opening. Press Carry on when you see it.",
  );
  // And Carry on may then type there, after its question.
  assert.equal(
    slow.main.inside.stored().list("tasks").at(-1).app,
    undefined,
    "held to no app yet",
  );
});

test("Discord and WhatsApp already in front don't hold a plan back", async (t) => {
  for (const [name, id] of [
    ["discord", "Discord.exe"],
    ["whatsapp", "WhatsApp.Root.exe"],
  ]) {
    const { main, driver } = claude(
      t,
      [
        {
          steps: [{ action: "open", text: name, effect: "none" }, type("hi")],
        },
        { answer: "It is there." },
      ],
      { front: () => ({ id }), active: () => "same" },
    );
    setStartApps([{ Name: "Discord", AppID: "com.discord" }]);
    main.command("write hi there");
    await untilEnded(main);
    assert.equal(typed(driver), "hi", name);
    assert.equal(main.tasks.current.steps[0].outcome, "verified");
  }
  setStartApps([]);
});

test("apps close by the names people use, and other words go to the AI", async () => {
  const { createTier2, tier2Words } = require("../app/device/tier2");
  const names = [
    "Google Chrome",
    "Microsoft Edge",
    "Roblox Game Client",
    "WhatsApp.Root",
    "Windows Explorer",
  ];
  const tier2 = createTier2({
    journal: {},
    helper: {
      read: async (kind) =>
        kind === "self"
          ? { elevated: false, uacOff: false }
          : { apps: names.map((name, i) => ({ token: "a" + i, name })) },
      close() {},
    },
  });
  const ask = (app) =>
    tier2.prepare({ tool: "apps.close", args: { app } }, { source: "owner" });
  for (const [said, name] of [
    ["chrome", "Google Chrome"],
    ["Edge", "Microsoft Edge"],
    ["roblox", "Roblox Game Client"],
    ["whatsapp", "WhatsApp.Root"],
  ])
    // The question shows Windows' own name (ASK-4).
    assert.equal((await ask(said)).ask.title, `Close ${name}?`);
  for (const said of ["file explorer", "chrom", "explorer", "word"])
    assert.equal((await ask(said)).outcome, "refused", said);
  for (const input of [
    "close this",
    "close all",
    "exit fullscreen",
    "exit full screen",
    "close youtube",
  ])
    assert.equal(tier2Words(input), undefined, input);
  assert.deepEqual(tier2Words("close chrome").args, { app: "chrome" });
});

test("an error after steps ran never says that nothing was done, and nothing starts over", async (t) => {
  const { errors, ProviderError } = require("../app/intelligence/provider");
  let n = 0;
  const driver = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver,
    request: () => {
      if (++n === 1)
        return {
          answer: "",
          steps: [{ action: "open", text: "downloads", effect: "none" }],
          sawScreen: false,
        };
      throw new ProviderError(errors.timeout, "late");
    },
  });
  main.inside.setConfig({ provider: "claude" });
  main.command("Show me what I downloaded");
  await untilEnded(main);
  const { notice } = lastEnd(main);
  assert.equal(notice.title, "Paused");
  assert.equal(
    notice.text,
    "Claude didn’t answer in time. Some steps were already done.",
  );
  assert.equal(notice.right.label, "Carry on");

  // Try again after a failure in the middle says so too.
  let asked = [];
  const late = other(t, async (client, text) => {
    asked.push(text);
    if (asked.length === 1) await client.act([type("Dear Sam, ")]);
    throw Error("network");
  });
  late.main.command("Write to Sam");
  await untilEnded(late.main);
  assert.equal(lastEnd(late.main).notice.right.label, "Try again");
  late.main.send("next", "retry");
  await untilEnded(late.main, 2);
  assert.match(asked[1], /may already be done.*Write to Sam$/s);
  // Nothing ran the first time: the request goes as it was.
  asked = [undefined];
  late.main.command("Write to Kim");
  await untilEnded(late.main, 3);
  late.main.send("next", "retry");
  await untilEnded(late.main, 4);
  assert.equal(asked.at(-1), "Write to Kim");
});

test("problems name their real cause", async () => {
  const { finalError } = require("../app/intelligence/claude-code");
  const { message } = require("../app/intelligence/claude-client");
  const { errors, ProviderError } = require("../app/intelligence/provider");
  for (const plan of ["", "session ", "weekly ", "Opus ", "Sonnet ", "usage "])
    assert.equal(
      finalError(`You've hit your ${plan}limit · resets 3pm`)?.code,
      errors.limitReached,
      plan,
    );
  assert.equal(finalError("You've hit your head on the limit"), null);
  const limit = message(
    new ProviderError(errors.limitReached, "", {
      resetsAt: "2026-12-23T10:00:00Z",
    }),
    tr,
  );
  const page = trouble(limit, {
    connection: "claude",
    platform: "win32",
    tr,
    original: "You’ve reached your Claude plan’s limit until {time}.",
  });
  assert.equal(page.id, "limit");
  assert.equal(page.text, limit);
  assert.equal(page.right.label, "Use another AI");
  const picture = trouble("Screen capture timed out.", {
    connection: "claude",
    platform: "win32",
    tr,
  });
  assert.match(picture.text, /couldn’t take a picture of your screen/);
  for (const [reason, words] of [
    ["slow", /took too long/],
    ["start", /couldn’t start/],
    ["account", /billing/],
    [undefined, /busy/],
  ])
    assert.match(
      message(new ProviderError(errors.unavailable, "", { reason }), tr),
      words,
    );
});

test("a full disk is said, and the step doesn't run", async (t) => {
  const { main, driver } = claude(t, [{ steps: [type("hello")] }]);
  const store = main.inside.stored();
  store.add = store.update = () => ({ ok: false, reason: "disk" });
  t.mock.method(console, "warn", () => {});
  main.command("Say hello there");
  await untilEnded(main);
  assert.equal(typed(driver), "");
  assert.match(
    lastEnd(main).notice.text,
    /couldn’t save to this computer’s disk/,
  );
});

test("the Windows helper survives a slow start, so later steps can still be checked", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const { EventEmitter } = require("node:events");
  const { PassThrough } = require("node:stream");
  const children = [];
  const adapter = createAdapter(() => {
    const child = Object.assign(new EventEmitter(), {
      stdin: new PassThrough(),
      stdout: new PassThrough(),
      exitCode: null,
      kill: () => (child.killed = true),
    });
    children.push(child);
    return child;
  });
  const turn = () => new Promise(setImmediate);
  const say = async (value) => {
    children[0].stdout.write(JSON.stringify(value) + "\n");
    await turn();
  };
  const first = adapter.field();
  t.mock.timers.tick(1700);
  await say({ ready: true });
  await say({ id: 1, started: true });
  t.mock.timers.tick(200);
  assert.equal(await first, null);
  assert.equal(children[0].killed, undefined);
  await say({ id: 1, view: null });
  const window = "a".repeat(64);
  const second = adapter.field();
  await say({ id: 2, started: true });
  await say({ id: 2, view: { window, field: null } });
  assert.deepEqual(await second, { window, field: null });
  // One that never answers goes after all.
  for (const [id, killed] of [
    [3, undefined],
    [4, true],
  ]) {
    const stuck = adapter.field();
    await turn();
    t.mock.timers.tick(1900);
    assert.equal(await stuck, null, String(id));
    assert.equal(children[0].killed, killed);
  }
  assert.equal(children.length, 1);
});
