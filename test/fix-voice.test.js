// Listening (VOICE-18, L5 of the live playtest) and what was heard (ROUTE-8,
// CMD-3, DEVICE-2, DEVICE-16). The real main process, the real Claude client
// and the real app/speech.js, with made-up sound and a fake Whisper. No
// microphone, no screen, no program.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  desk,
  ended,
  lastEnd,
  until,
} = require("./fixtures/main-harness");

const { transcribe, usePackagedWhisper } = require("../app/local-services");
const { wave } = require("../app/speech");

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const uis = (main) =>
  main.sent.filter(([channel]) => channel === "ui").map(([, ...ui]) => ui);
// Loud or quiet sound, in the 20 ms blocks the bar sends.
const block = (loud) =>
  new Uint8Array(new Int16Array(320).fill(loud ? 1500 : 0).buffer);

// What Aether takes from one clip when Whisper writes `texts`, one per look.
async function whisper(t, texts, { enough = () => false, seconds = 2 } = {}) {
  usePackagedWhisper({ start: async () => "http://127.0.0.1:1/x" });
  t.after(() => usePackagedWhisper(null));
  let looks = 0;
  const text = await transcribe(
    wave(Buffer.alloc(32000 * seconds), 16000),
    async () => Response.json({ text: texts[looks++] }),
    new AbortController().signal,
    undefined,
    enough,
  );
  return { text, looks };
}

test("Whisper's marks for sounds are no words, in any number and beside words", async (t) => {
  // Written by the bundled Whisper for made-up noise, humming and hiss.
  for (const text of [
    " [BLANK_AUDIO]\n",
    " [Music]\n [Music]\n",
    " >> [INAUDIBLE] >> [INAUDIBLE]\n [BLANK_AUDIO]\n",
    " (upbeat music)\n (upbeat music)\n",
    " *Mumbling*\n",
    " ♪ la la la ♪\n",
    " Oooooooo!\n",
    " Hmm?\n",
    " Mmm.\n",
    " Thank you.\n Thank you.\n",
    " Bye!\n",
    " ...\n",
    "",
  ])
    assert.equal((await whisper(t, [text, text])).text, "", text);
  const { text } = await whisper(
    t,
    Array(2).fill(" Open the file.\n [Music]\n"),
  );
  assert.equal(text, "Open the file");
  // Many letters in a row are read at once, whatever follows them.
  await whisper(t, Array(2).fill("o".repeat(5000) + "x"));
});

test("a made-up sentence changes when the clip is read again, a real one doesn't", async (t) => {
  // Two looks of the bundled Whisper at voices without words.
  for (const looks of [
    ["Sorry, I'm not having a lot of other stuff here", "[inaudible]"],
    ["There is nothing I like about it.", "We're using our flager."],
    ["Skywalk hell. Hey, I'm a lot.", "God Bless you.\n God Bless you."],
  ])
    assert.equal((await whisper(t, looks)).text, "", looks[1]);
  // And at real requests in a noisy room.
  for (const looks of [
    ['Open "Nodepad" and type hello', "Open Notepad and type hello."],
    ["Write a short bone about the sea", "Write a short poem about the sea."],
  ])
    assert.equal((await whisper(t, looks)).text, looks[1].replace(/\.$/, ""));
  // No words at the first look: the clip isn't read a second time.
  assert.deepEqual(await whisper(t, ["", "We will use"]), {
    text: "",
    looks: 1,
  });
});

test("one or two real words count, however the first look heard them", async (t) => {
  for (const looks of [
    ["Stop.", "Stop!"],
    ["Yes", "Yes."],
    ["No.", "No."],
    ["Okay", "OK."],
    ["toss.", "Pause."],
    ["On Do.", "undo"],
    ["Cobbing", "Copy"],
    ["Go back!", "Go back."],
  ])
    assert.equal(
      (await whisper(t, looks)).text,
      looks[1].replace(/[.!]$/, ""),
      looks[1],
    );
});

// Aether listening, with a Whisper that hears `words`.
async function listening(t, { words = "", config = {}, ...options } = {}) {
  const heard = { words };
  const log = desk();
  const main = loadMain(t, {
    platform: "win32",
    driver: log,
    request: () => ({ answer: "Fine.", steps: [], sawScreen: false }),
    ...options,
  });
  main.inside.setConfig({ provider: "claude", ...config });
  main.claude.instance.imageVerified = true;
  const client = main.inside.connect();
  client.voiceReady = async () => {};
  client.speech.recognize = async () => {
    await pause(1);
    if (heard.words instanceof Error) throw heard.words;
    return heard.words;
  };
  await main.invoke("voice", true);
  assert.equal(main.inside.now().voice, true);
  const sound = async (loud, quiet = 60) => {
    for (let i = 0; i < loud; i++) main.send("audio", block(true));
    for (let i = 0; i < quiet; i++) {
      main.send("audio", block(false));
      await null;
    }
    await pause(20);
  };
  return { main, client, heard, sound, desk: log };
}

for (const block of ["review", "voice startup"]) {
  test(`the queue tries again after a ${block} outlasts the answer`, async (t) => {
    const first = Promise.withResolvers();
    let reviewing = false;
    const main = loadMain(t, {
      platform: "win32",
      driver: desk(),
      reviewing: () => reviewing,
      request: async (_, _options, round) => {
        if (round === 1) await first.promise;
        // Seen, or a line about that stands under it and takes longer to read.
        return { answer: "Fine.", steps: [], sawScreen: true };
      },
    });
    main.inside.setConfig({ provider: "claude" });
    main.command("explain rain");
    await until(() => main.claude.requests.length === 1);
    await main.command("explain sand");
    first.resolve();
    await until(() => lastEnd(main)?.kind === "reply");
    if (block === "review") {
      reviewing = true;
      await pause(600);
      reviewing = false;
    } else {
      main.inside.connect().voiceReady = () => pause(900);
      await main.invoke("voice", true);
      assert.equal(main.inside.now().voice, true);
      main.send("hide");
    }
    assert.equal(main.claude.requests.length, 1);
    main.send("held", false);
    // The answer's reading time can go on for 4 seconds after the microphone.
    await until(() => main.claude.requests.length === 2, 8000);
    assert.equal(main.claude.requests[1].input.objective, "explain sand");
  });
}

test("a typed request waits for a dictated Claude task without cancelling it", async (t) => {
  const first = Promise.withResolvers();
  const { main, sound } = await listening(t, {
    words: "What is a llama",
    request: async (_, _options, round) => {
      if (round === 1) await first.promise;
      return { answer: "Fine.", steps: [], sawScreen: true };
    },
  });
  await sound(20);
  await until(() => main.claude.requests.length === 1);
  const spoken = main.tasks.current;
  await main.command("explain sand");
  assert.equal(spoken.done, false);
  assert.equal(main.tasks.waiting().length, 1);
  first.resolve();
  await until(() => spoken.status === "COMPLETED");
  main.send("held", false);
  await until(() => main.claude.requests.length === 2);
  assert.equal(main.claude.requests[1].input.objective, "explain sand");
  assert.equal(main.inside.now().voice, true);
});

test("noise without words is no request: nothing thinks, looks, moves or is sent", async (t) => {
  const { main, sound } = await listening(t);
  // The bar has the keyboard, as it has when it was just opened.
  main.bar.focused = true;
  main.inside.setHolding(true);
  const wakes = main.claude.warms.length;
  const parked = [];
  main.hooks.visibility.park = () => !!parked.push("hidden");
  main.sent.length = 0;
  for (let i = 0; i < 3; i++) await sound(20);
  assert.equal(main.claude.requests.length, 0);
  assert.equal(main.claude.warms.length, wakes);
  assert.deepEqual(uis(main), []);
  assert.deepEqual(parked, []);
  assert.equal(main.inside.holding(), true, "the bar keeps the keyboard");
  const { busy, voice } = main.inside.now();
  assert.deepEqual({ busy, voice }, { busy: false, voice: true });
});

test("words are a request as before, and the bar shows them first", async (t) => {
  const { main, sound } = await listening(t, { words: "What is a llama" });
  main.bar.blur = () => (main.bar.focused = false);
  main.bar.focused = true;
  main.inside.setHolding(true);
  main.sent.length = 0;
  for (let i = 0; i < 20; i++) main.send("audio", block(true));
  await until(() => uis(main).some(([name]) => name === "partial"));
  // Still talking: shown, and the keyboard goes back, but nothing begins.
  assert.equal(main.inside.holding(), false);
  assert.equal(main.inside.now().busy, false);
  await sound(1);
  await until(() => main.claude.requests.length === 1);
  await until(() => ended(main.sent).length === 1);
  assert.match(lastEnd(main).text, /^Fine\./);
  const names = uis(main).map(([name]) => name);
  assert.ok(names.indexOf("partial") < names.indexOf("busy"));
  assert.ok(uis(main).some(([, text]) => text === "What is a llama"));
});

test("a short real word still counts", async (t) => {
  const { main, sound } = await listening(t, { words: "stop" });
  await sound(6);
  assert.equal(lastEnd(main).text, "Stopped.");
  assert.equal(main.inside.now().voice, false);
  assert.equal(main.claude.requests.length, 0);
});

test("words on the bar that turn out to be none say so", async (t) => {
  const { main, heard, sound } = await listening(t, { words: "We will" });
  for (let i = 0; i < 20; i++) main.send("audio", block(true));
  await pause(10);
  heard.words = "";
  await sound(1);
  assert.equal(lastEnd(main).kind, "missed");
  assert.equal(main.claude.requests.length, 0);
  assert.equal(main.inside.now().voice, true);
  // Said once, not again for the next noise.
  const said = ended(main.sent).length;
  await sound(8);
  assert.equal(ended(main.sent).length, said);
});

test("noise during a task of Claude's ends nothing", async (t) => {
  const { main, sound } = await listening(t);
  const answer = Promise.withResolvers();
  main.claude.instance.request = () => answer.promise;
  const { live } = main.inside.now();
  const asked = live.ask("Write a poem");
  await pause(10);
  const before = main.claude.cancels;
  await sound(20);
  assert.equal(main.claude.cancels, before);
  answer.resolve({ answer: "A poem.", steps: [], sawScreen: false });
  await asked;
  assert.match(lastEnd(main).text, /^A poem\./);
});

test("what is said while the words before it are read is kept", async (t) => {
  const { client, heard } = await listening(t, { words: "Open the file" });
  const clips = [];
  client.ask = async (_, audio) => void clips.push(audio.length);
  const first = Promise.withResolvers();
  client.speech.recognize = () => first.promise;
  const say = (loud, count) => {
    for (let i = 0; i < count; i++) client.audio(block(loud));
  };
  say(true, 10);
  say(false, 60);
  // The next sentence has begun when Whisper answers.
  say(true, 10);
  first.resolve(heard.words);
  await pause(5);
  assert.equal(clips.length, 1);
  assert.equal(client.speech.active, true);
  assert.ok(client.speech.parts.length >= 10);
});

test("Stop ends listening, and what was just said with it", async (t) => {
  const { main, client } = await listening(t);
  const late = Promise.withResolvers();
  client.speech.recognize = () => late.promise;
  for (let i = 0; i < 20; i++) main.send("audio", block(true));
  for (let i = 0; i < 60; i++) main.send("audio", block(false));
  main.send("stop");
  assert.equal(main.inside.now().voice, false);
  assert.ok(uis(main).some(([name]) => name === "reset"));
  late.resolve("Open the other file");
  await pause(20);
  for (let i = 0; i < 40; i++) main.send("audio", block(i < 20));
  await pause(20);
  assert.equal(main.claude.requests.length, 0);
  assert.equal(main.inside.now().busy, false);
  assert.equal(main.inside.now().voice, false);
});

test("a Whisper that fails still says so", async (t) => {
  const { main, sound } = await listening(t, {
    words: Error("Local speech recognition failed. Check whisper-server."),
  });
  await sound(20);
  assert.equal(lastEnd(main).kind, "notice");
  assert.equal(main.claude.requests.length, 0);
});

test("with push-to-talk, the microphone closes after a pause, with words or without", async (t) => {
  for (const words of ["", "What is a llama"]) {
    const { main, sound } = await listening(t, { words });
    // Chosen now: `voice` above asked the way the bar does when it opens.
    main.inside.setConfig({ talkKeys: "Control+Alt+T" });
    await sound(20);
    await until(() => ended(main.sent).length === 1);
    assert.equal(main.inside.now().voice, false, words);
    assert.equal(lastEnd(main).kind, words ? "reply" : "missed");
    assert.equal(main.claude.requests.length, words ? 1 : 0);
  }
});

test("a push-to-talk press just after the pause keeps what was said", async (t) => {
  for (const words of ["", "What is a llama"]) {
    const { main, client } = await listening(t);
    main.inside.setConfig({ talkKeys: "Control+Alt+T" });
    main.inside.startTalk();
    const late = Promise.withResolvers();
    client.speech.recognize = () => late.promise;
    for (let i = 0; i < 20; i++) main.send("audio", block(true));
    for (let i = 0; i < 60; i++) main.send("audio", block(false));
    main.shortcuts.held.get("Control+Alt+T")();
    assert.equal(main.inside.now().voice, false);
    late.resolve(words);
    await until(() => ended(main.sent).length === 1);
    assert.equal(lastEnd(main).kind, words ? "reply" : "missed");
    assert.equal(main.claude.requests.length, words ? 1 : 0);
  }
});

test("starting Aether shows the bar without listening; opening it may listen", async (t) => {
  const source = fs.readFileSync(
    path.join(__dirname, "../app/main.js"),
    "utf8",
  );
  const start = source.slice(source.indexOf('bar.once("ready-to-show"'));
  assert.match(
    start.slice(0, 900),
    /visibility\.showOnReady\(\(\) => show\(\{ listen: false \}\), voice\);/,
  );
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const opened = async (options) => {
    main.bar.visible = false;
    main.sent.length = 0;
    await main.inside.show(options);
    return uis(main).some(([name]) => name === "opened");
  };
  assert.equal(await opened({ listen: false }), false);
  assert.equal(await opened(), true);
});

// What was heard, the way the client passes it on.
async function say(t, words, options = {}) {
  const { main, sound, desk } = await listening(t, { words, ...options });
  main.sent.length = 0;
  await sound(20);
  await until(() => ended(main.sent).length > 0);
  await pause(10);
  return { main, desk, ends: ended(main.sent).map(([, data]) => data) };
}

test("volume, media and window keys said aloud run without a question", async (t) => {
  for (const words of ["Volume up", "Pause the music"]) {
    const { main, desk } = await say(t, words);
    assert.equal(desk.log.pressed.length, 1, words);
    assert.deepEqual(main.approvals, [], words);
    assert.equal(main.claude.requests.length, 0, words);
    assert.equal(lastEnd(main).kind, "done", words);
  }
});

test("device words said aloud stay on this computer", async (t) => {
  const reads = [];
  const { main } = await say(t, "Battery", {
    device: {
      read: async (kind) => (reads.push(kind), null),
      close() {},
    },
  });
  assert.deepEqual(reads, ["battery"]);
  assert.equal(main.claude.requests.length, 0);
});

test("closing an app said aloud asks in the window, whatever lets typed words skip it", async (t) => {
  const closed = [];
  const tier2 = {
    read: async (kind) =>
      kind === "self"
        ? { elevated: false }
        : kind === "apps"
          ? { apps: [{ token: "a1", name: "Spotify" }] }
          : null,
    change: async (...call) => (closed.push(call), null),
    close() {},
  };
  const config = { deviceAllow: ["apps.close"] };
  const { main } = await say(t, "Close Spotify", {
    tier2,
    config,
    approve: async () => false,
  });
  assert.deepEqual(main.approvals, ["device"]);
  assert.deepEqual(closed, []);
  assert.equal(lastEnd(main).text, "Not changed.");
  assert.equal(main.claude.requests.length, 0);
  // Typed, the person's own switch still counts.
  await main.command("close Spotify");
  await until(() => ended(main.sent).length > 1);
  assert.deepEqual(main.approvals, ["device"]);
  assert.equal(closed.length, 1);
});

test("what only typed words may do says so, with no empty reply over it", async (t) => {
  const note = /^To see or change your notes, type it in the bar/;
  for (const [words, told] of [
    ["Remember my favorite color is blue", note],
    ["Hold on", /^Nothing of yours is running\.$/],
    ["New playbook quiet: mute, volume 20", /^To make or change a playbook/],
    ["Run playbook quiet", /^To run a playbook, type it in the bar\.$/],
    ["Add skill notes", /^To add or change a skill/],
    [
      "Schedule battery daily at 9:00",
      /^To make a schedule, type it in the bar\.$/,
    ],
  ]) {
    const { main, ends } = await say(t, words);
    assert.equal(ends.length, 1, words);
    assert.match(ends[0].text, told);
    assert.equal(ends[0].kind, "note", words);
    assert.equal(main.claude.requests.length, 0, words);
  }
});
