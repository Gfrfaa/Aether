// What the review of 2026-12-22 found about consent, Carry on, privacy, voice and
// searches (ASK-5, CMD-3, CMD-4, SORT-2, SORT-3, VOICE-17, VOICE-18, SEARCH-7,
// SEARCH-10, TASK-1). The real main process, with a fake desktop, a fake AI, a
// fake Whisper and made-up sound.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  loadMain,
  on,
  ended,
  lastEnd,
  until,
  untilEnded,
  desk,
  fakeClient,
} = require("./fixtures/main-harness");
const { Speech } = require("../app/speech");
const { local } = require("../app/commands");
const { looksPrivate } = require("../app/lookup");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const block = (loud, samples = 320) =>
  new Uint8Array(new Int16Array(samples).fill(loud ? 1500 : 0).buffer);
const answer = (text) => ({ answer: text, steps: [], sawScreen: false });

function windows(t, options = {}) {
  const log = options.driver ?? desk();
  const main = loadMain(t, {
    platform: "win32",
    request: () => answer("Fine."),
    ...options,
    driver: log,
  });
  main.inside.setConfig({
    provider: "claude",
    onboarded: true,
    ...options.config,
  });
  return { main, log: log.log };
}
// Aether listening, with a Whisper that hears `words`.
async function listening(t, options) {
  const { main, log } = windows(t, options);
  const client = main.inside.connect();
  client.voiceReady = async () => {};
  await main.invoke("voice", true);
  const say = (words) => {
    client.speech.recognize = async () => words;
    for (let i = 0; i < 80; i++) main.send("audio", block(i < 20));
  };
  return { main, log, client, say };
}

test("Allow is no yes next to words that Whisper put in brackets, and no still counts (ASK-5, ASK-7)", async (t) => {
  const { main } = windows(t);
  const real = globalThis.fetch;
  t.after(() => (globalThis.fetch = real));
  for (const [text, result] of [
    ["[do not] allow", null],
    ["[inaudible] Allow.", null],
    ["Allow [no]", null],
    ["Allow.", true],
    [" Allow.\n [BLANK_AUDIO]\n", true],
    ["[Music] No.", false],
  ]) {
    globalThis.fetch = async () => Response.json({ text });
    const answers = [];
    const heard = main.inside.listenForAnswer({
      words: { yes: "Allow", no: "Cancel" },
      answer: (yes) => answers.push(yes),
    });
    main.inside.answer().speech.submit("data:audio/wav;base64,AAAA");
    await pause(5);
    assert.deepEqual(answers, result === null ? [] : [result], text);
    heard.close();
  }
});

test("Carry on and Try again ask again about a command that was said, not about a typed one (CMD-3)", async (t) => {
  for (const [spoken, act] of [
    [true, "carry"],
    [true, "retry"],
    [false, "carry"],
  ]) {
    let front = "window";
    const driver = desk({ active: () => front });
    const options = {
      driver,
      approve: async () => (front = "other"),
      config: { reviewMode: "all" },
    };
    const { main, log, say } = await listening(t, options);
    if (spoken) say("type hello");
    else {
      front = null;
      await main.command("type hello");
    }
    await untilEnded(main);
    assert.deepEqual(log.typed, []);
    const asked = main.approvals.length;
    assert.equal(asked, spoken ? 1 : 0);
    front = "window";
    const before = ended(main.sent).length;
    main.send("next", act);
    await untilEnded(main, before + 1);
    assert.equal(main.approvals.length - asked, spoken ? 1 : 0, act);
    // And once more: what was carried on is still what was said.
    main.send("next", act);
    if (spoken) await until(() => main.approvals.length === asked + 2);
  }
});

test("Try again also asks again before a device command that was said (DEVICE-9)", async (t) => {
  const closed = [];
  const { main, say } = await listening(t, {
    config: { deviceAllow: ["apps.close"] },
    approve: async () => false,
    tier2: {
      read: async (kind) =>
        kind === "self"
          ? { elevated: false }
          : { apps: [{ token: "a1", name: "Spotify" }] },
      change: async (...call) => (closed.push(call), null),
      close() {},
    },
  });
  say("close Spotify");
  await untilEnded(main);
  main.send("next", "retry");
  await untilEnded(main, 2);
  assert.deepEqual(main.approvals, ["device", "device"]);
  assert.deepEqual(closed, []);
});

test("a command that began to type isn't typed again; its words go back in the field (CMD-9)", async (t) => {
  for (const act of ["carry", "retry"]) {
    let front = "window";
    const typed = [];
    const { main } = windows(t, {
      driver: desk({
        active: () => front,
        type: async (text) => {
          typed.push(text);
          if (typed.length === 2) front = "other";
        },
      }),
    });
    await main.command("type hello");
    await untilEnded(main);
    const got = typed.join("");
    assert.ok(got.length && got !== "hello");
    front = "window";
    main.send("next", act);
    await untilEnded(main, 2);
    await pause(60);
    assert.equal(typed.join(""), got);
    assert.match(
      lastEnd(main).notice.text,
      /^Part of that may already be done/,
    );
    assert.deepEqual(on(main.sent, "ui").at(-1), ["draft", "type hello"]);
  }
});

test("Carry on still runs a command that sent nothing yet, or only opened something", async (t) => {
  let front = null;
  const driver = desk({ active: () => front });
  const { main, log } = windows(t, { driver });
  await main.command("type hello");
  await untilEnded(main);
  assert.deepEqual(log.typed, []);
  front = "window";
  main.send("next", "carry");
  await until(() => log.typed.join("") === "hello");
});

test("what a built-in command typed never goes to the AI with a later request (SORT-2, ROUTE-2)", async (t) => {
  const { main } = windows(t);
  await main.command("write a poem about lava");
  await main.command("type my private number is 77");
  await untilEnded(main, 2);
  await main.command("also make it shorter");
  await untilEnded(main, 3);
  const asked = main.claude.requests.map(({ input }) => input.objective);
  assert.equal(asked.length, 2);
  // It joins the request before, which the AI already knows.
  assert.match(asked[1], /“write a poem about lava”.*make it shorter$/);
  assert.doesNotMatch(asked[1], /private/);
  // Nor while it is still paused.
  let front = null;
  const other = windows(t, { driver: desk({ active: () => front }) }).main;
  await other.command("type my private number is 77");
  await untilEnded(other);
  assert.equal(other.tasks.current.status, "PAUSED");
  front = "window";
  await other.command("also write a poem");
  await until(() => other.claude.requests.length === 1);
  assert.equal(other.claude.requests[0].input.objective, "also write a poem");
});

test("the last app that is named is where typed words go (CMD-4)", () => {
  for (const text of [
    "type meet me in paris in notepad",
    "type I put it into the box in my word app",
  ])
    assert.equal(local(text, "win32"), undefined, text);
  for (const text of ["meet me in paris", "i keep notes in word in capitals"])
    assert.deepEqual(local("type " + text, "win32"), { action: "type", text });
});

test("an older clip that is read later never takes the place of a newer request (VOICE-18)", async () => {
  for (const pressed of [false, true]) {
    const sent = [];
    const reads = [];
    const speech = new Speech(
      () => {},
      (audio, pending) => void sent.push(pending),
      undefined,
      16000,
    );
    speech.useLocalTranscription(
      () => {
        const read = Promise.withResolvers();
        reads.push(read);
        return read.promise;
      },
      undefined,
      () => false,
      () => {},
    );
    const push = (loud, count) => {
      for (let i = 0; i < count; i++) speech.push(block(loud));
    };
    push(true, 10);
    push(false, 60);
    const older = reads.length;
    push(true, 10);
    if (pressed) speech.finish();
    else push(false, 60);
    for (const read of reads.slice(older)) read.resolve("the newer one");
    await pause(5);
    for (const read of reads.slice(0, older)) read.resolve("the older one");
    await pause(5);
    const texts = await Promise.all(sent.map((pending) => pending?.result));
    assert.deepEqual(texts, ["the newer one"], "pressed: " + pressed);
  }
});

test("“pause” said while their task works pauses it, and presses no media key (SORT-3)", async (t) => {
  for (const words of ["Pause.", "hold on"]) {
    const think = Promise.withResolvers();
    const { main, log, say } = await listening(t, {
      request: async () => (await think.promise, answer("Late.")),
    });
    void main.inside.now().live.ask("write a poem");
    main.command("write a poem");
    await until(() => main.claude.requests.length > 0);
    const task = main.tasks.current;
    say(words);
    await untilEnded(main);
    assert.equal(task.status, "PAUSED", words);
    assert.equal(lastEnd(main).notice?.right.label, "Carry on");
    assert.deepEqual(log.pressed, []);
    think.resolve();
  }
  // With nothing at work it is the media key, as before.
  const { main, log, say } = await listening(t);
  say("Pause.");
  await untilEnded(main);
  assert.equal(log.pressed.length, 1);
});

test("read it back shows the bar again before it asks (VOICE-17)", async (t) => {
  let parked = false;
  let asked;
  const { main, say } = await listening(t, {
    config: { readBack: true },
    request: ({ objective }) => {
      asked = { objective, parked };
      return answer("Fine.");
    },
  });
  main.hooks.visibility.park = () => (parked = true);
  main.hooks.visibility.restore = () => (parked = false);
  const shown = () => on(main.sent, "ui").find(([name]) => name === "readback");
  say("What is a llama");
  await until(shown);
  assert.equal(parked, false);
  assert.equal(asked, undefined);
  main.send("readback", "send", "What is an alpaca");
  await until(() => asked);
  // Out of the way again for the request.
  assert.deepEqual(asked, { objective: "What is an alpaca", parked: true });
});

test("an address or a password with a date in it is private too (SEARCH-7)", () => {
  for (const text of [
    "2025-12-22@example.com",
    "who is sam.2025-12-22@example.com",
    "me@22-12-2026.example",
    "password 2025-12-22",
    "my PIN is 22-12-2026",
  ])
    assert.equal(looksPrivate(text), true, text);
});

test("planning and searching are said as steps, not as an answer (SEARCH-10)", async (t) => {
  const { main } = windows(t, {
    request: async (_input, { role }) =>
      role === "researcher"
        ? { answer: "Play Luna.", sources: ["IGN"], searched: true }
        : role === "planner"
          ? { outline: [] }
          : answer("Fine."),
  });
  main.claude.instance.roles = true;
  main.claude.instance.imageVerified = true;
  main.claude.instance.searchOn = main.claude.options.searchOn;
  const said = (name) =>
    on(main.sent, "ui")
      .filter(([kind]) => kind === name)
      .map(([, text]) => text);
  await main.command("look up the best duelist");
  assert.ok(said("status").includes("Searching the web…"));
  await main.command(
    "open the report, then copy the totals into the sheet and then write a summary of it",
  );
  assert.ok(main.claude.requests.some((r) => r.options.role === "planner"));
  assert.ok(said("status").includes("Making a plan"));
  assert.deepEqual(said("answering"), []);
});

test("an answer that begins with OK or Done is kept; only the bare word is a claim (TASK-1)", async (t) => {
  for (const [said, kept] of [
    ["OK, the total is 5,888.", true],
    ["Done: 14 files are in it.", true],
    ["Completed orders: 14", true],
    ["Done.", false],
    ["All done!", false],
    ["Okay, done.", false],
    ["OK", false],
  ]) {
    const main = loadMain(t, {
      platform: "linux",
      driver: desk(),
      client: fakeClient(async (client) => {
        await client.act([{ action: "open", text: "notepad" }]);
        return said;
      }),
    });
    main.inside.setVerify(async () => ({ verdict: "changed" }));
    main.command("I need the total");
    await untilEnded(main);
    const end = lastEnd(main);
    assert.equal(end.kind, kept ? "reply" : "done", said);
    assert.equal(
      end.text,
      kept ? said : "Finished, but Aether couldn’t confirm the result.",
    );
  }
});
