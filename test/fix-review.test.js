// What the review of the playtest fixes of 2026-12-22 found: a queued key keeps
// to its window, Stop reaches everything, heard words ask, and endings that
// weren't true. Fake desktop, fake AI and made-up sound, nothing real is opened.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  ended,
  lastEnd,
  until,
  untilEnded,
  desk,
} = require("./fixtures/main-harness");
const { transcribe, usePackagedWhisper } = require("../app/local-services");
const { wave } = require("../app/speech");
const { sort, control, chain, joinWords, kinds } = require("../app/sort");
const { Task, states } = require("../app/task");
const { typedWhole } = require("../app/verify");
const { needsQuestion } = require("../app/device/changes");
const { finalError } = require("../app/intelligence/claude-code");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const moved = "The target changed. Ask again.";
const block = (loud) =>
  new Uint8Array(new Int16Array(320).fill(loud ? 1500 : 0).buffer);

// Claude at work on a first request until `think.resolve()`.
function atWork(t, { config, answer = "Fine.", ...options } = {}) {
  const think = Promise.withResolvers();
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: async (_input, _options, n) => {
      if (n === 1) await think.promise;
      return { answer, steps: [], sawScreen: false };
    },
    ...options,
  });
  main.inside.setConfig({ provider: "claude", onboarded: true, ...config });
  main.command("write a poem");
  return { main, think, begun: () => main.claude.requests.length === 1 };
}

test("a key or text that waited its turn goes to the window it was sent from, or nowhere", async (t) => {
  for (const [words, there] of [
    ["press enter", false],
    ["press alt f4", false],
    ["type hello", false],
    ["click", false],
    ["press enter", true],
  ]) {
    let front = "chat A";
    const got = [];
    const driver = desk({
      active: () => front,
      focus: (window) => {
        front = window;
        main.bar.focused = false;
        return 1;
      },
    });
    for (const name of ["type", "press", "click"])
      driver[name] = async () => got.push(front);
    const { main, think, begun } = atWork(t, { driver });
    main.bar.blur = () => {};
    main.bar.focus = () => {
      main.bar.focused = true;
      front = "bar";
    };
    await until(begun);
    await main.inside.show({ listen: false });
    main.command(words);
    assert.equal(front, "chat A", "the bar gave the keyboard back");
    await pause(20);
    if (!there) front = "mail B";
    think.resolve();
    await until(() => lastEnd(main)?.kind === "reply");
    // They closed the answer, so the next task needn't wait.
    main.send("held", false);
    await until(() => ended(main.sent).length >= 2, 15000);
    assert.deepEqual(got, there ? ["chat A"] : [], words);
    if (!there) assert.equal(lastEnd(main).notice.text, moved, words);
    main.send("stop");
  }
});

test("when Windows won't give the keyboard back, keys go to no other window", async (t) => {
  for (const [words, next, sent] of [
    ["press enter", "other", 0],
    ["type hello", "other", 0],
    ["press enter", "mine", 1],
  ]) {
    let front = "mine";
    const got = [];
    const driver = desk({
      active: () => front,
      focus: () => 0,
      waitForEnterRelease: async () => {},
    });
    for (const name of ["type", "press"])
      driver[name] = async () => got.push(front);
    const main = loadMain(t, { platform: "win32", driver });
    main.inside.setConfig({ onboarded: true });
    Object.assign(main.bar, {
      blur() {},
      focus() {
        main.bar.focused = true;
        front = "bar";
      },
      isFocused: () => main.bar.focused && main.bar.visible,
    });
    const { hide, showInactive } = main.bar;
    main.bar.hide = () => {
      hide();
      if (front === "bar") front = next;
    };
    main.bar.showInactive = () => {
      showInactive();
      front = "bar";
    };
    await main.inside.show({ listen: false });
    main.command(words);
    await untilEnded(main);
    assert.equal(got.length, sent, words + " with " + next);
    if (!sent) assert.equal(lastEnd(main).notice.text, moved);
  }
});

test("Stop also ends a device command beside the task, but no scheduled check", async (t) => {
  const changes = [];
  const read = Promise.withResolvers();
  const { main, begun } = atWork(t, {
    config: { deviceAllow: ["apps.close"] },
    tier2: {
      read: async (kind) => {
        if (kind === "self") return { elevated: false, uacOff: false };
        await read.promise;
        return { apps: [{ token: "a1", name: "Notepad" }] };
      },
      change: async (...call) => (
        changes.push(call),
        { state: "done", done: 1, skipped: 0 }
      ),
      close() {},
    },
  });
  await until(begun);
  const scheduled = main.tasks.enqueue({
    objective: "battery",
    lane: "background",
    scheduled: Date.now() + 60_000,
  });
  main.command("close notepad");
  await pause(20);
  main.send("stop");
  const after = ended(main.sent).length;
  read.resolve();
  await pause(60);
  assert.deepEqual(changes, []);
  assert.equal(ended(main.sent).length, after, "its answer isn't shown either");
  assert.equal(scheduled.done, false);
});

test("an answer beside a paused task leaves the pause and its button on screen", async (t) => {
  const fact = Promise.withResolvers();
  const { main, begun } = atWork(t, {
    device: { read: () => fact.promise, close() {} },
  });
  await until(begun);
  main.command("how much battery do i have");
  await pause(20);
  main.inside.stop("Paused · You took control");
  assert.equal(lastEnd(main).kind, "paused");
  fact.resolve(null);
  await pause(40);
  assert.equal(lastEnd(main).kind, "paused");
});

test("Stop on the notice of a paused task ends it like any Stop, and OK only closes one", async (t) => {
  const { main, begun } = atWork(t);
  await until(begun);
  const task = main.tasks.current;
  main.send("task", "pause", task.id);
  const { left, right } = lastEnd(main).notice;
  assert.deepEqual([left.label, right.label], ["Stop", "Carry on"]);
  assert.equal(task.status, "PAUSED");
  main.send("next", "dismiss");
  assert.equal(task.status, "PAUSED");
  main.send("next", left.act);
  assert.equal(task.status, "CANCELLED");
  // What they ask for next begins, and doesn't wait behind it.
  main.command("write a song");
  await until(() => main.claude.requests.length === 2);
});

test("a volume key that waited doesn't wait for the answer to be read, nor wipe it", async (t) => {
  const { main, think, begun } = atWork(t, {
    answer: "A long answer. ".repeat(40),
  });
  await until(begun);
  main.command("volume up");
  think.resolve();
  await until(() => lastEnd(main)?.kind === "reply");
  const shown = main.sent.length;
  await until(
    () =>
      main.tasks.finished.some(
        (task) => task.objective === "volume up" && task.done,
      ),
    2000,
  );
  assert.equal(lastEnd(main).kind, "reply");
  const later = main.sent.slice(shown).filter(([channel]) => channel === "ui");
  assert.ok(
    !later.some(([, name, data]) => name === "busy" && data),
    "nothing took the answer's place",
  );
});

test("plain ways to say stop are Stop, and a stop with an object isn't", async (t) => {
  for (const words of [
    "stop",
    "stop stop stop",
    "stop, stop",
    "stoppp",
    "stop doing that",
    "stop clicking",
    "stop what you’re doing",
    "stop aether",
    "stop right there",
    "stop all",
    "stop immediately",
    "stop talking",
    "cancel everything",
    "cancel all",
    "cancel the task pls",
    "halt",
    "quit",
    "shut up",
    "leave it",
    "that’s enough",
    "ok stop it now",
  ])
    assert.deepEqual(control(words), { act: "stop" }, words);
  for (const words of [
    "stop the music",
    "stop the video",
    "cancel the restart",
    "cancel my alarm",
    "quit chrome",
    "stop spotify",
    "stopwatch",
    "stop at the shop",
    "cancel culture",
    "don't stop",
  ])
    assert.equal(control(words), null, words);
  // None of them waits in the queue while Aether goes on.
  const { main, begun } = atWork(t);
  await until(begun);
  const task = main.tasks.current;
  main.command("stop what you're doing");
  assert.equal(task.status, states.CANCELLED);
  assert.deepEqual(main.tasks.waiting(), []);
});

test("a spoken stop counts when only the full look heard it", async (t) => {
  usePackagedWhisper({ start: async () => "http://127.0.0.1:1/x" });
  t.after(() => usePackagedWhisper(null));
  const hear = (...looks) =>
    transcribe(
      wave(Buffer.alloc(64000), 16000),
      async () => Response.json({ text: looks.shift() }),
      new AbortController().signal,
      undefined,
      () => false,
    );
  assert.equal(
    await hear("Hey sir, stuff", "Aether, please stop."),
    "Aether, please stop",
  );
  assert.equal(await hear("Hey sir, stuff", "Please open the door."), "");
});

// Aether listening, with a Whisper that answers when the test says so.
async function listening(t, options = {}) {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: () => ({ answer: "Fine.", steps: [], sawScreen: false }),
    ...options,
  });
  main.inside.setConfig({ provider: "claude", onboarded: true });
  const client = main.inside.connect();
  client.voiceReady = async () => {};
  const clips = [];
  client.speech.recognize = (_audio, signal) =>
    new Promise((resolve, reject) => {
      clips.push(resolve);
      signal.addEventListener("abort", () => reject(signal.reason));
    });
  await main.invoke("voice", true);
  // One clip, and the functions that give its words.
  const say = async () => {
    for (let i = 0; i < 132; i++) {
      main.send("audio", block(i < 12));
      await null;
    }
    const looks = clips.splice(0);
    return async (words) => {
      for (const look of looks) look(words);
      await pause(40);
    };
  };
  return { main, say };
}

test("of two spoken requests the newer one stands, however long the first took to read", async (t) => {
  const { main, say } = await listening(t);
  const first = await say();
  const second = await say();
  await second("no wait keep the old report");
  await first("delete the old report");
  assert.deepEqual(
    main.claude.requests.map((request) => request.input.objective),
    ["no wait keep the old report"],
  );
  // A sound after a request takes nothing away from it.
  const slow = await say();
  const noise = await say();
  await noise("");
  await slow("what is the capital of france");
  assert.equal(
    main.claude.requests.at(-1).input.objective,
    "what is the capital of france",
  );
});

test("heard words ask before a change that one more word doesn't put back", async (t) => {
  for (const [words, kind, asks] of [
    ["turn off wifi", "wifi", true],
    ["connect to wifi Free Airport", "wificonnect", true],
    ["lock my computer", "lock", true],
    ["turn on the hotspot", "hotspot", true],
    ["set volume to 30", "volume", false],
  ]) {
    for (const allow of [false, true]) {
      const changes = [];
      const { main, say } = await listening(t, {
        approve: () => allow,
        changer: {
          read: async () => null,
          change: async (name) => (changes.push(name), null),
          close() {},
        },
      });
      await (
        await say()
      )(words);
      await untilEnded(main);
      assert.deepEqual(main.approvals, asks ? ["device"] : [], words);
      assert.deepEqual(changes, asks && !allow ? [] : [kind], words);
      assert.equal(main.claude.requests.length, 0);
    }
  }
  // Typed, the person's own words still need no question, and an unknown tool
  // that was heard does.
  assert.equal(needsQuestion({ source: "owner", tool: "session.lock" }), false);
  assert.equal(
    needsQuestion({ source: "owner", heard: true, tool: "x" }),
    true,
  );
});

test("a spoken key that was allowed ends in the person's words, not Claude's", async (t) => {
  const driver = desk();
  const { main, say } = await listening(t, { driver });
  main.guard.read = async () => "frame" + driver.log.pressed.length;
  await (
    await say()
  )("press enter");
  await untilEnded(main);
  assert.deepEqual(main.approvals, ["press"]);
  assert.deepEqual(driver.log.pressed, ["enter"]);
  assert.equal(lastEnd(main).text, "Done · press enter");
});

test("after a click on a control nobody can name, only a click clearly elsewhere goes on", () => {
  const first = { action: "click", x: 500, y: 500 };
  const after = (named) => {
    const task = new Task({ objective: "x" });
    task.to(states.PLANNING);
    const id = task.propose(first, { consequence: null });
    task.to(states.EXECUTING);
    task.start(id);
    const record = task.finish(id, "unverified", null, { missed: true, named });
    assert.equal(record.far, undefined);
    assert.equal(task.locked, false);
    return (action, x, y = 500) => task.blocked({ action, x, y }) === null;
  };
  let free = after(false);
  for (const action of ["click", "double_click"]) {
    assert.equal(free(action, 555), false, action);
    assert.equal(free(action, 650, 350), false, action);
    assert.equal(free(action, 700), true, action);
  }
  // With a name the guard compares the control itself (guard.js signature).
  free = after(true);
  assert.equal(free("click", 520), false);
  assert.equal(free("click", 555), true);
});

test("in the app, a second click along the same wide control isn't sent", async (t) => {
  const picture = "data:image/jpeg;base64,AAAA";
  const wide = {
    name: "Play",
    role: "link",
    x: 500,
    y: 500,
    left: 300,
    top: 475,
    w: 400,
    h: 50,
    target: { window: "w", control: { id: "c" } },
  };
  for (const map of [[], [wide]])
    for (const action of ["click", "double_click"]) {
      const driver = desk({ clicks: () => driver.log.clicks.length });
      const rounds = [
        [{ action: "click", x: 500, y: 500, effect: "none" }],
        [{ action, x: 555, y: 500, effect: "none" }],
      ];
      const main = loadMain(t, {
        platform: "win32",
        driver,
        media: () => picture,
        request: (_input, _options, n) => ({
          answer: "",
          steps: rounds[Math.min(n, 2) - 1],
          sawScreen: true,
        }),
      });
      main.claude.instance.imageVerified = true;
      main.inside.setConfig({ provider: "claude" });
      main.guard.read = async () => picture;
      main.guard.map = async () => map;
      main.helpers.run = async () => true;
      main.command("Play the song");
      await untilEnded(main);
      assert.equal(driver.log.clicks.length, 1, action + map.length);
      assert.equal(main.claude.requests.length, 2);
    }
});

test("the check of typed words reads only the box they went to", async () => {
  let reads = 0;
  const read = (id, value = "text of another app") => ({
    fieldValue: async () => (reads++, value),
    fieldId: async () => id,
  });
  const options = { delay: async () => {}, wait: 300, id: "note" };
  // Another box, and another window: nothing is said, and it isn't read again.
  assert.equal(await typedWhole("hello", read("bank"), options), true);
  assert.equal(reads, 1);
  const there = () => false;
  assert.equal(
    await typedWhole("hello", read("note"), { ...options, there }),
    true,
  );
  assert.equal(reads, 1);
  assert.equal(await typedWhole("hello", read("note"), options), false);
});

test("in the app, a click into another window after typing ends the check", async (t) => {
  let front = "note";
  let reads = 0;
  const driver = desk({
    active: () => front,
    type: async () => (front = "bank"),
  });
  const main = loadMain(t, {
    platform: "win32",
    driver,
    windows: () => ({
      fieldId: async () => "box",
      fieldValue: async () => (reads++, "text of another app"),
    }),
  });
  main.command("type h");
  await untilEnded(main);
  assert.equal(reads, 0);
  assert.equal(lastEnd(main).text, "Done");
});

test("after Stop the check of typed words reads nothing and remembers nothing", async (t) => {
  const began = Promise.withResolvers();
  const answer = Promise.withResolvers();
  let reads = 0;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    windows: () => ({
      fieldId: () => (began.resolve(), answer.promise),
      fieldValue: async () => (reads++, "h"),
    }),
  });
  const wrote = [];
  main.guard.wrote = (text) => wrote.push(text);
  main.command("type h");
  await began.promise;
  // The letter is out, and the helper hasn't answered.
  await until(() =>
    main.sent.some((said) => said[2] === "Checking the result"),
  );
  main.send("stop");
  answer.resolve("box");
  await pause(50);
  assert.deepEqual([reads, wrote], [0, []]);
});

test("a chain keeps its first request, and a thank you is nothing to join", () => {
  let join = { kind: kinds.AMEND, objective: "a paragraph about volcanoes" };
  const next = (objective) => {
    join = { kind: kinds.CONTINUE, objective, before: chain(join) };
  };
  for (const words of ["shorter", "make it 100 words", "simpler", "again"])
    next(words);
  next("make it funnier too");
  const said = joinWords(join, "now type it in word");
  assert.match(said, /request “a paragraph about volcanoes”, then /);
  assert.doesNotMatch(said, /“again”/);
  assert.match(said, /“simpler”, then “make it funnier too”\. The new words/);

  const context = (...objectives) => ({
    now: 1000,
    tasks: objectives.map((objective, index) => ({
      id: "t" + index,
      objective,
      own: true,
      endedAt: 900 + index,
    })),
  });
  const joined = (text, ...before) =>
    sort({ text, source: "typed" }, context(...before)).objective;
  const obby = "give me 3 names for my roblox obby";
  for (const thanks of ["ok thanks", "thanks!", "Cool, thank you so much"])
    assert.equal(joined("make it shorter", obby, thanks), obby, thanks);
  assert.equal(joined("shorter", obby, "good jokes"), "good jokes");
  assert.equal(joined("are you sure?", obby), obby);
  assert.equal(joined("are you sure the shop is open", obby), undefined);
});

test("a used-up plan says when it resets, and a model outside the plan isn't “busy”", () => {
  for (const [text, resets] of [
    ["You've hit your session limit · resets 3:45pm", "3:45pm"],
    ["You’ve hit your weekly limit · resets Mon 12:00am", "Mon 12:00am"],
    ["You've hit your Opus limit · resets Nov 3 at 2pm", "Nov 3 at 2pm"],
    ["You've hit your session limit · resets <b>soon</b>", undefined],
    ["You've hit your session limit", undefined],
  ]) {
    const error = finalError(text, null);
    assert.equal(error.code, "limitReached", text);
    assert.equal(error.detail?.resets, resets, text);
  }
  const plan = "Claude Opus is not available with the Claude Pro plan.";
  assert.equal(finalError(plan, null).detail.reason, "account");
});

test("the person hears that time, and an answer that begins with “Paused” pauses nothing", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: (_input, _options, n) => {
      if (n === 1)
        throw finalError("You've hit your session limit · resets 3:45pm");
      return {
        answer: "Paused · means the video is stopped for now.",
        steps: [],
        sawScreen: false,
      };
    },
  });
  main.inside.setConfig({ provider: "claude" });
  main.command("hello there");
  await untilEnded(main);
  assert.match(JSON.stringify(lastEnd(main)), /limit until 3:45pm/);
  main.command("what does the double bar mean");
  await untilEnded(main, 2);
  assert.equal(lastEnd(main).kind, "reply");
  assert.match(lastEnd(main).text, /^Paused · means the video/);
});
