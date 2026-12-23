const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createMeeting, clock, times, ends } = require("../app/meeting-host");
const { ProviderError, errors } = require("../app/intelligence/provider");
const { tr } = require("../app/i18n");

// The whole life of a meeting (MEET-1 to MEET-16) with made-up sound, made-up
// words, a made-up Claude and a made-up window. The rules are the real
// app/meeting.js. No microphone, no sound of the PC and no window is opened.
const minute = 60000;
const tone = (volume) => {
  const block = new Uint8Array(640);
  const view = new DataView(block.buffer);
  for (let at = 0; at < 320; at++)
    view.setInt16(at * 2, Math.sin(at / 3) * volume, true);
  return block;
};
const loud = tone(9000);
const silence = new Uint8Array(640);
const display = {
  id: 1,
  bounds: { x: 0, y: 0, width: 1536, height: 864 },
  workArea: { x: 0, y: 0, width: 1536, height: 816 },
};
const flush = async () => {
  for (let i = 0; i < 12; i++) await new Promise(setImmediate);
};

function fakeWindow(options, log) {
  const win = new EventEmitter();
  const mainFrame = {};
  Object.assign(win, {
    options,
    shown: false,
    gone: false,
    protected: false,
    focusedNow: false,
    sent: [],
    webContents: Object.assign(new EventEmitter(), {
      mainFrame,
      send: (...message) => win.sent.push(message),
    }),
    setContentProtection: (on) => (win.protected = on),
    setAlwaysOnTop() {},
    setFocusable: (on) => (win.focusable = on),
    setSkipTaskbar: (on) => (win.skips = on),
    setBounds: (b) => (win.bounds = b),
    getBounds: () => win.bounds,
    setShape: (shape) => (win.shape = shape),
    isDestroyed: () => win.gone,
    isVisible: () => win.shown && !win.gone,
    isMinimized: () => false,
    isFocused: () => win.focusedNow,
    show: () => (win.shown = true),
    showInactive: () => (win.shown = true),
    focus: () => (win.focusedNow = true),
    blur: () => (win.focusedNow = false),
    destroy: () => {
      if (win.gone) return;
      win.gone = true;
      log.push("destroyed");
      win.emit("closed");
    },
  });
  return win;
}

function setup(t, more = {}) {
  const log = [];
  const wins = [];
  const ipcMain = new EventEmitter();
  const at = { now: Date.parse("2026-12-23T10:00:00Z") };
  const saved = { told: false, place: null };
  const state = { refuses: "", leftOut: true, used: null };
  const asked = [];
  // The words Whisper finds in the next pieces, and every sound it was given.
  const words = [];
  const heard = [];
  // Where Aether's other windows are.
  const others = [];
  let beats = null;
  const meeting = createMeeting({
    create(options) {
      const win = fakeWindow(options, log);
      wins.push(win);
      // The page: it loads, tells its size and says when it is quiet.
      win.webContents.send = (name, data) => {
        win.sent.push([name, structuredClone(data)]);
        if (win.deaf) return;
        if (name === "meeting:view")
          say("size", (data.strip ? 42 : 0) + (data.card ? 208 : 0));
        if (name === "meeting:listen" && !data) say("quiet");
      };
      return win;
    },
    ipcMain,
    screen: {
      getPrimaryDisplay: () => display,
      getDisplayMatching: () => display,
    },
    bar: () => ({ x: 747, y: 7, width: 42, height: 42 }),
    over: () => others,
    tr,
    leftOut: () => state.leftOut,
    refuses: () => state.refuses,
    ai: () => "ChatGPT",
    began: () => log.push("began"),
    changed: () => log.push("changed"),
    told: { get: () => saved.told, set: (on) => (saved.told = on) },
    place: { get: () => saved.place, set: (to) => (saved.place = to) },
    claude: {
      request: (input, options) =>
        new Promise((resolve, reject) => {
          options.signal.addEventListener("abort", () =>
            reject(new ProviderError(errors.cancelled, "Cancelled.")),
          );
          asked.push({
            input: structuredClone(input),
            options,
            resolve,
            reject,
          });
        }),
    },
    transcribe: async (audio, signal) => {
      heard.push({ audio, signal });
      if (state.whisper) return state.whisper(audio, signal);
      return words.shift() ?? "";
    },
    wake: (options) => log.push(options?.spareOnly ? "spare" : "wake"),
    used: async () => state.used,
    awake: () => (log.push("awake"), () => log.push("may sleep")),
    settings: () => log.push("settings"),
    soundSettings: () => log.push("sound settings"),
    copy: (text) => log.push("copied " + text),
    now: () => at.now,
    repeat: (fn) => ((beats = fn), () => (beats = null)),
    ...more,
  });
  t.after(() => meeting.close());
  const win = () => wins.at(-1);
  const event = () => ({
    sender: win().webContents,
    senderFrame: win().webContents.mainFrame,
  });
  const say = (name, ...args) =>
    ipcMain.emit("meeting:" + name, event(), ...args);
  const view = () =>
    win().sent.findLast(([name]) => name === "meeting:view")?.[1];
  const load = () => win().webContents.emit("did-finish-load");
  const pass = async (ms, step = 250) => {
    for (let left = ms; left > 0; left -= step) {
      at.now += Math.min(step, left);
      beats?.();
      await flush();
    }
  };
  // `ms` of the call and the microphone, as the page sends it.
  async function play(ms, { call = silence, mic = silence } = {}) {
    for (let left = ms; left > 0; left -= 20) {
      at.now += 20;
      if (call) say("sound", "call", call);
      if (mic) say("sound", "mic", mic);
      if (left % 260 === 0) beats?.();
      if (left % 200 === 0) await flush();
    }
    await flush();
  }
  const press = async (name, value) => {
    at.now += times.settle;
    say("act", name, value);
    await flush();
  };
  const api = {
    meeting,
    log,
    wins,
    win,
    ipcMain,
    at,
    saved,
    state,
    asked,
    words,
    heard,
    others,
    say,
    view,
    load,
    pass,
    play,
    press,
    beating: () => !!beats,
    async start({ topic = "", notes = false } = {}) {
      saved.told = true;
      meeting.open();
      load();
      await press("start", { topic, notes });
      assert.equal(meeting.running, true);
    },
    // Somebody in the call says `text` and stops.
    async speak(text, who = "call") {
      words.push(text);
      await play(2000, { [who]: loud });
      await play(1400);
    },
  };
  return api;
}
const question =
  "How do other small hotels handle guests who arrive early in the morning?";
const answer = (m, text) => m.asked.at(-1).resolve({ answer: text });

test("the card opens and hears nothing; only its Start does (MEET-1, MEET-12)", async (t) => {
  const m = setup(t);
  m.meeting.open();
  m.load();
  assert.equal(
    m.win().protected,
    true,
    "Hidden from pictures before it shows.",
  );
  assert.equal(m.view().card.kind, "first");
  assert.equal(m.view().strip, null);
  // No start from this card, whatever the page says.
  await m.press("start", { topic: "", notes: false });
  assert.equal(m.meeting.running, false);
  await m.press("told");
  assert.equal(m.saved.told, true);
  assert.equal(m.view().card.kind, "start");
  assert.match(JSON.stringify(m.view().card), /Tell the others first/);
  // A double click on the card before must not start it.
  m.at.now += 100;
  m.say("act", "start", { topic: "", notes: false });
  assert.equal(m.meeting.running, false);
  assert.equal(m.meeting.streams(m.win().webContents.mainFrame), null);
  assert.deepEqual(m.log, []);
  m.at.now += times.settle;
  // Another window, a frame in the page, a wrong value, a hidden window.
  const { webContents } = m.win();
  const start = ["start", { topic: "", notes: false }];
  m.ipcMain.emit("meeting:act", { sender: {}, senderFrame: {} }, ...start);
  m.ipcMain.emit(
    "meeting:act",
    { sender: webContents, senderFrame: {} },
    ...start,
  );
  m.say("act", "start");
  m.say("act", "start", { topic: 1, notes: false });
  m.win().shown = false;
  m.say("act", ...start);
  assert.equal(m.meeting.running, false);
  m.win().shown = true;
  m.say("act", ...start);
  assert.equal(m.meeting.running, true);
  assert.deepEqual(m.log, ["began", "awake", "changed"]);
  assert.deepEqual(
    m.win().sent.filter(([name]) => name === "meeting:listen"),
    [["meeting:listen", true]],
  );
  assert.equal(m.view().strip.say, "Listening");
  assert.equal(m.view().card, null);
  assert.equal(m.win().focusable, false, "The call keeps the keyboard.");
  assert.equal(m.win().focusedNow, false);
  assert.equal(m.win().skips, true);
});

test("“Not now” closes the card, and later the first one is not shown again", async (t) => {
  const m = setup(t);
  m.meeting.open();
  m.load();
  await m.press("close");
  assert.equal(m.win().gone, true);
  assert.equal(m.saved.told, false);
  m.saved.told = true;
  m.meeting.open();
  m.load();
  assert.equal(m.view().card.kind, "start");
  await m.press("close");
  assert.equal(m.meeting.window, null);
  assert.equal(m.beating(), false, "Nothing of it stays.");
});

test("it is refused with another AI, without Claude, without words and in gaming mode", async (t) => {
  for (const why of ["other", "disconnected", "words", "gaming", "setup"]) {
    const m = setup(t);
    m.saved.told = true;
    m.state.refuses = why;
    m.meeting.open();
    m.load();
    assert.equal(m.view().card.kind, "refused", why);
    await m.press("start", { topic: "", notes: false });
    assert.equal(m.meeting.running, false);
    // Refused at the press too, when it changed since.
    m.state.refuses = "";
    m.meeting.open();
    m.state.refuses = why;
    await m.press("start", { topic: "", notes: false });
    assert.equal(m.meeting.running, false, why);
    assert.equal(m.view().card.kind, "refused");
    assert.deepEqual(m.log, []);
  }
});

test("only the meeting's page gets the sound of the PC, only while it runs, never a screen (MEET-5)", async (t) => {
  const m = setup(t);
  m.saved.told = true;
  m.meeting.open();
  m.load();
  const { mainFrame } = m.win().webContents;
  assert.equal(m.meeting.streams(mainFrame), null);
  await m.press("start", { topic: "", notes: false });
  assert.deepEqual(m.meeting.streams(mainFrame), {
    video: mainFrame,
    audio: "loopback",
  });
  assert.equal(m.meeting.streams({}), null);
  assert.equal(m.meeting.streams(undefined), null);
  m.meeting.stop();
  assert.equal(m.meeting.streams(mainFrame), null);
});

test("a heard question becomes an answer, and Claude gets only words (MEET-6, MEET-16)", async (t) => {
  const m = setup(t, {
    about: () => "I run the front desk.",
    notes: () => ["Check-in is at 14:00."],
  });
  await m.start({ topic: "The hotel’s bookings" });
  await m.speak("We had forty early guests last month.");
  assert.equal(m.asked.length, 0);
  await m.speak(question);
  assert.equal(m.asked.length, 1);
  assert.equal(m.view().strip.say, "Thinking");
  assert.equal(m.view().card, null, "No card before there is an answer.");
  const { input, options } = m.asked[0];
  assert.equal(options.role, "meeting");
  assert.equal(input.question, question);
  assert.equal(input.topic, "The hotel’s bookings");
  assert.equal(input.about, "I run the front desk.");
  assert.deepEqual(input.notes, ["Check-in is at 14:00."]);
  assert.deepEqual(input.heard, [
    { who: "them", text: "We had forty early guests last month." },
  ]);
  answer(
    m,
    "Most keep the bags.\nA sure room costs half a night\nAsk the day before",
  );
  await flush();
  const { card, strip } = m.view();
  assert.equal(strip.say, "Listening");
  assert.equal(card.kind, "answer");
  assert.equal(card.quote, question);
  assert.equal(card.say, "Most keep the bags.");
  assert.deepEqual(card.lines, [
    "A sure room costs half a night",
    "Ask the day before",
  ]);
  assert.equal(card.earlier, "");
  assert.equal(m.win().focusable, false);
});

test("an empty reply shows nothing; a new answer waits 8 seconds; one goes after a minute (MEET-16)", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "");
  await m.play(6000);
  assert.equal(m.view().card, null);
  await m.speak(
    "What is the difference between a travel site and our own page?",
  );
  answer(m, "The first one.");
  await flush();
  assert.equal(m.view().card.say, "The first one.");
  await m.play(1700);
  await m.speak("Why did so many guests cancel their rooms in November?");
  assert.equal(m.asked.length, 3);
  assert.equal(m.view().card.say, "The first one.", "The old one stays.");
  answer(m, "The second one.");
  await flush();
  assert.equal(m.view().card.say, "The first one.", "Not under 8 seconds.");
  await m.play(3400);
  assert.equal(m.view().card.say, "The second one.");
  await m.press("earlier");
  assert.equal(m.view().card.say, "The first one.");
  assert.equal(m.view().card.earlier, "");
  // Pointing at it keeps it.
  m.say("hover", true);
  await m.play(61000);
  assert.equal(m.view().card.say, "The first one.");
  m.say("hover", false);
  await m.play(4000);
  assert.equal(m.view().card, null);
});

test("a private question stays here, a failure is told and only asked again when somebody repeats it (MEET-7, MEET-10)", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak("Can you tell me if my password is hunter2secret99 or not?");
  assert.equal(m.asked.length, 0);
  assert.equal(m.view().card.title, "Not sent to Claude");
  assert.doesNotMatch(JSON.stringify(m.win().sent), /hunter2/);
  await m.press("close");
  assert.equal(m.view().card, null);
  await m.play(4000);
  await m.speak(question);
  m.asked[0].reject(new ProviderError(errors.limitReached, "Limit."));
  await flush();
  assert.match(m.view().card.text, /reached its limit/);
  await m.press("close");
  await m.play(30000);
  assert.equal(m.asked.length, 1, "Never by itself.");
  await m.speak(question);
  assert.equal(m.asked.length, 2);
  // The same reason isn't told a second time, but another one is.
  m.asked[1].reject(new ProviderError(errors.limitReached, "Limit."));
  await flush();
  assert.equal(m.view().card, null);
  await m.play(4000);
  await m.speak("Why did so many guests cancel their rooms in November?");
  m.asked[2].reject(new ProviderError(errors.offline, "Offline."));
  await flush();
  assert.match(m.view().card.text, /can’t be reached/);
  await m.press("close");
  // After a click it is always told.
  await m.play(4000);
  await m.press("ask");
  m.asked[3].reject(new ProviderError(errors.offline, "Offline."));
  await flush();
  assert.match(m.view().card.text, /can’t be reached/);
  assert.equal(m.meeting.running, true);
});

test("a question asked again shows the answer that is still here", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "Keep the bags.");
  await m.play(61000);
  assert.equal(m.view().card, null);
  assert.equal(m.view().strip.last, "Show the last answer");
  await m.speak(question);
  assert.equal(m.asked.length, 1);
  assert.equal(m.view().card.say, "Keep the bags.");
});

test("an answer that has gone comes back with a press, and one can go forward again", async (t) => {
  const m = setup(t);
  await m.start();
  assert.equal(m.view().strip.last, "");
  await m.speak(question);
  answer(m, "The first one.");
  await flush();
  assert.equal(m.view().strip.last, "");
  await m.press("close");
  await m.play(2000);
  await m.speak("Why did so many guests cancel their rooms in November?");
  answer(m, "The second one.");
  await flush();
  await m.press("close");
  await m.press("last");
  assert.equal(m.view().card.say, "The second one.");
  assert.equal(m.view().card.newer, "");
  await m.press("earlier");
  assert.equal(m.view().card.say, "The first one.");
  await m.press("newer");
  assert.equal(m.view().card.say, "The second one.");
});

test("the next answer waits while the pointer is on this one, a minute at most, and not after a click", async (t) => {
  const next = "Why did so many guests cancel their rooms in November?";
  for (const clicked of [false, true]) {
    const m = setup(t);
    await m.start();
    await m.speak(question);
    answer(m, "The first one.");
    await flush();
    m.say("hover", true);
    await m.play(4000);
    await m.speak(clicked ? "The list of November is here." : next);
    if (clicked) await m.press("ask");
    answer(m, "The second one.");
    await m.play(6000);
    const { say } = m.view().card;
    assert.equal(say, clicked ? "The second one." : "The first one.");
    await m.play(50000);
    assert.equal(m.view().card.say, "The second one.");
  }
});

test("what goes wrong while an answer is on screen is told in the strip at once", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "Keep the bags.");
  await flush();
  await m.play(2000);
  await m.speak("The list of November is here.");
  await m.press("ask");
  m.asked[1].reject(new ProviderError(errors.offline, "Offline."));
  await flush();
  assert.equal(m.view().card.say, "Keep the bags.");
  assert.equal(m.view().strip.warn, "No answer");
  // The person asked: the old answer to something else makes room.
  await m.play(5000);
  assert.match(m.view().card.text, /can’t be reached/);
  await m.play(5000);
  assert.equal(m.view().strip.warn, "");
  // One that nobody clicked waits, and a private one is told the same way.
  await m.press("close");
  await m.press("last");
  await m.speak("Can you tell me if my password is hunter2secret99 or not?");
  assert.equal(m.view().strip.warn, "Not sent");
  assert.equal(m.view().card.say, "Keep the bags.");
});

test("a click is answered after the request before it, whatever is asked meanwhile", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  await m.play(3000);
  await m.speak("The boiler in the cellar is too old.");
  await m.press("ask");
  await m.speak("What does the bank want to know from us today?");
  await m.play(12000);
  answer(m, "Keep the bags.");
  await m.play(1000);
  assert.equal(m.asked.length, 2);
  assert.match(m.asked[1].input.question, /boiler/);
});

test("“Answer this” over a sound without words says that there is nothing", async (t) => {
  const m = setup(t);
  await m.start();
  await m.play(600, { call: loud });
  await m.press("ask");
  await m.play(1000);
  assert.equal(m.asked.length, 0);
  assert.equal(m.view().card.title, "Nothing to answer yet");
});

test("a trouble never takes away an answer in use (MEET-16)", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "Keep the bags.");
  await m.play(9000);
  await m.speak("Why did so many guests cancel their rooms in November?");
  m.asked[1].reject(new ProviderError(errors.offline, "Offline."));
  await m.play(1000);
  assert.equal(m.view().card.say, "Keep the bags.");
  await m.press("close");
  await m.play(300);
  assert.match(m.view().card.text, /can’t be reached/);
});

test("Stop for another task ends the request, not the meeting", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  m.asked[0].reject(new ProviderError(errors.cancelled, "Cancelled."));
  await flush();
  assert.equal(m.meeting.running, true);
  assert.equal(m.view().strip.say, "Listening");
  assert.equal(m.view().card, null);
});

test("“Answer this” asks about what was said, and says so when there is nothing", async (t) => {
  const m = setup(t);
  await m.start();
  await m.press("ask");
  assert.equal(m.asked.length, 0);
  assert.equal(m.view().card.title, "Nothing to answer yet");
  await m.speak("The rate without refund is what I would like to hear about.");
  await m.press("ask");
  assert.equal(m.asked.length, 1);
  assert.equal(m.asked[0].input.asked, true);
});

test("every end takes no more sound, aborts everything and lets the screen sleep in the same tick (MEET-3)", async (t) => {
  const outside = {
    page: (m) => m.win().webContents.emit("render-process-gone"),
    screen: (m) => m.win().emit("hide"),
    window: (m) => m.win().destroy(),
    disconnected: (m) => {
      m.state.refuses = "disconnected";
      m.meeting.check();
    },
    ai: (m) => {
      m.state.refuses = "other";
      m.meeting.check();
    },
    pressed: (m) => m.say("act", "stop"),
    quits: (m) => m.meeting.close(),
  };
  for (const name of [...Object.keys(ends), ...Object.keys(outside)]) {
    const m = setup(t);
    await m.start();
    await m.speak(question);
    // Whisper and Claude are both at work, and a piece is open.
    m.state.whisper = () => new Promise(() => {});
    m.words.push("never");
    await m.play(2000, { call: loud });
    await m.play(700);
    await m.play(400, { call: loud });
    const whisper = m.heard.at(-1).signal;
    const claude = m.asked[0].options.signal;
    assert.equal(whisper.aborted || claude.aborted, false);
    const first = m.win();
    const { mainFrame } = first.webContents;
    if (outside[name]) outside[name](m);
    else m.meeting.stop(name);
    assert.equal(m.meeting.running, false, name);
    assert.equal(whisper.aborted, true, name);
    assert.equal(claude.aborted, true, name);
    assert.equal(m.meeting.streams(mainFrame), null, name);
    assert.equal(m.log.filter((x) => x === "may sleep").length, 1, name);
    assert.ok(
      first.gone ||
        first.sent.some(([x, on]) => x === "meeting:listen" && on === false),
      name + " tells the page or ends it",
    );
    // Late sound and late words change nothing.
    const before = m.heard.length;
    if (!first.gone) await m.play(1000, { call: loud });
    m.asked[0].resolve({ answer: "Too late." });
    await flush();
    assert.equal(m.heard.length, before, name);
    if (m.meeting.window && first.gone) m.load();
    if (m.meeting.window)
      assert.doesNotMatch(JSON.stringify(m.view()), /Too late|small hotels/);
    assert.equal(m.meeting.stop(), false, "It ends once.");
  }
});

test("one step of an end that fails keeps none of the others from happening", async (t) => {
  const m = setup(t, {
    awake: () => () => {
      throw Error("no");
    },
    changed: () => {
      throw Error("no");
    },
  });
  m.saved.told = true;
  m.meeting.open();
  m.load();
  assert.throws(() => {
    m.at.now += times.settle;
    m.say("act", "start", { topic: "", notes: false });
  });
  assert.equal(m.meeting.running, true);
  m.meeting.stop("stop");
  assert.equal(m.meeting.running, false);
  assert.deepEqual(
    m.win().sent.findLast(([x]) => x === "meeting:listen"),
    ["meeting:listen", false],
  );
  assert.equal(m.view().card.kind, "over");
});

test("a page that doesn't say it is quiet is ended with its sound", async (t) => {
  const m = setup(t);
  await m.start();
  const page = m.win();
  page.deaf = true;
  m.meeting.stop();
  await new Promise((r) => setTimeout(r, times.quiet + 60));
  assert.equal(page.gone, true);
  assert.equal(m.wins.length, 2, "The card about the end has a new window.");
  m.load();
  assert.equal(m.view().card.kind, "over");
});

test("the end says how long it was; the answers stay until the card closes", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "Keep the bags.\nOffer breakfast");
  await flush();
  await m.play(2 * minute);
  await m.press("stop");
  assert.equal(m.view().strip, null);
  assert.equal(
    m.view().card.text,
    "2 minutes, 1 answer. The sound and the words are deleted.",
  );
  await m.press("answers");
  assert.deepEqual(m.view().card.list, [
    { question, text: "Keep the bags. · Offer breakfast" },
  ]);
  await m.press("copy");
  assert.equal(
    m.log.at(-1),
    "copied " + question + "\nKeep the bags.\n- Offer breakfast",
  );
  await m.press("close");
  assert.equal(m.meeting.window, null);
});

test("without Windows' yes no answer is shown and nothing is asked; the sign stays (MEET-11)", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "Keep the bags.");
  await flush();
  m.state.leftOut = false;
  await m.play(5300);
  assert.equal(m.view().card.kind, "hidden");
  assert.doesNotMatch(JSON.stringify(m.view()), /bags/);
  assert.equal(m.view().strip.say, "Listening");
  assert.equal(m.view().strip.ask, "");
  await m.speak("Why did so many guests cancel their rooms in November?");
  assert.equal(m.asked.length, 1);
  m.state.leftOut = true;
  await m.play(5300);
  assert.equal(m.asked.length, 2);
  assert.equal(m.view().card.say, "Keep the bags.");
});

test("a sign that is gone from the screen ends it (MEET-2)", async (t) => {
  const m = setup(t);
  await m.start();
  m.win().shown = false;
  await m.pass(250);
  assert.equal(m.meeting.running, false);
});

test("sound of a wrong size, stream or window is refused", async (t) => {
  const m = setup(t);
  await m.start();
  for (const bytes of [new Uint8Array(638), new Uint8Array(960), "x", null])
    m.say("sound", "call", bytes);
  m.say("sound", "screen", loud);
  m.ipcMain.emit(
    "meeting:sound",
    { sender: {}, senderFrame: {} },
    "call",
    loud,
  );
  m.win().shown = false;
  m.say("sound", "call", loud);
  m.win().shown = true;
  // Nothing arrived, so after a while neither can be heard.
  await m.pass(10500);
  assert.equal(m.meeting.running, false);
  assert.match(m.view().card.text, /Neither the call nor your microphone/);
});

test("one stream gone is told in the strip, both gone end it", async (t) => {
  const m = setup(t);
  await m.start();
  await m.play(500);
  m.say("lost", "mic", true);
  assert.equal(m.view().strip.warn, "Microphone gone");
  assert.equal(m.view().strip.ask, "Answer this");
  await m.play(200, { mic: null });
  assert.equal(m.meeting.running, true);
  m.say("lost", "mic", false);
  await m.play(300);
  assert.equal(m.view().strip.warn, "");
  m.say("lost", "call", true);
  assert.equal(m.view().strip.warn, "Microphone only");
  // A headset that is being changed: both are gone for a moment.
  m.say("lost", "mic", true);
  assert.equal(m.view().strip.warn, "Hears nothing");
  await m.pass(4000);
  assert.equal(m.meeting.running, true);
  await m.play(300);
  assert.equal(m.view().strip.warn, "");
  m.say("lost", "call", true);
  m.say("lost", "mic", true);
  await m.pass(5500);
  assert.equal(m.meeting.running, false);
});

test("in one room a question shows Thinking, and “Answer this” stays", async (t) => {
  const m = setup(t);
  await m.start();
  await m.play(55000);
  await m.speak("I think we should look at the numbers again.", "mic");
  await m.play(3000);
  assert.equal(m.view().strip.warn, "Microphone only");
  assert.equal(m.view().strip.ask, "Answer this");
  await m.press("close");
  await m.speak("What should we do about the budget for next year?", "mic");
  assert.equal(m.asked.length, 1);
  assert.equal(m.view().strip.warn, "Thinking");
  answer(m, "Keep it as it is.");
  await flush();
  assert.equal(m.view().strip.warn, "Microphone only");
  // The card about the call comes once for each time its sound opened.
  await m.press("close");
  await m.play(61000);
  await m.speak("And I would like to see the list.", "mic");
  await m.play(1000);
  assert.equal(m.view().card, null);
});

test("speech in the call starts a spare only; the sign-in is asked for when a question comes", async (t) => {
  const m = setup(t);
  await m.start();
  for (let n = 0; n < 5; n++) await m.speak("We sold a few more rooms.");
  assert.deepEqual(
    m.log.filter((x) => /^(wake|spare)$/.test(x)),
    Array(5).fill("spare"),
  );
  await m.speak(question);
  assert.equal(m.log.filter((x) => x === "wake").length, 1);
});

test("a silent call is told once, with the way to Windows' sound settings", async (t) => {
  const m = setup(t);
  await m.start();
  await m.play(55000);
  await m.speak("I think we should look at the numbers again.", "mic");
  await m.play(3000);
  assert.equal(m.view().strip.warn, "Microphone only");
  assert.equal(m.view().card.title, "I can’t hear the call");
  await m.press("sound");
  assert.equal(m.log.at(-1), "sound settings");
  await m.press("close");
  await m.play(1000);
  assert.equal(m.view().card, null);
});

test("“Still in the meeting?” ends it without an answer, and Keep listening goes on (MEET-13)", async (t) => {
  const m = setup(t);
  await m.start();
  const quiet = async (ms) => {
    for (let left = ms; left > 0; left -= 1000) {
      m.say("sound", "call", silence);
      m.say("sound", "mic", silence);
      await m.pass(1000, 1000);
    }
  };
  await quiet(10 * minute + 1000);
  assert.equal(m.view().card.kind, "still");
  assert.match(
    m.view().card.text,
    /10 minutes\. Listening ends by itself in 2 minutes/,
  );
  assert.equal(m.view().strip.stop, "Stop meeting help");
  await m.press("keep");
  assert.equal(m.view().card, null);
  await quiet(10 * minute + 1000);
  assert.equal(m.view().card.kind, "still");
  await quiet(minute);
  const { id } = m.view().card;
  assert.match(m.view().card.text, /ends by itself in 1 minute\./);
  await m.press("end");
  assert.equal(m.view().card.kind, "over", "The press counts at once: " + id);
  await m.press("close");
  await m.start();
  await quiet(12 * minute + 2000);
  assert.equal(m.meeting.running, false);
  assert.match(m.view().card.text, /^Nobody answered/);
});

test("the call let go of the microphone: it asks, and an unreadable list asks nothing", async (t) => {
  const line = (time) =>
    "HKEY_CURRENT_USER\\Software\\X\\C:#Program Files#Call#call.exe\r\n" +
    `    LastUsedTimeStop    REG_QWORD    0x${time}\r\n`;
  for (const [text, asks] of [
    [line("1dc0000000000"), true],
    [null, false],
  ]) {
    const m = setup(t);
    await m.start();
    m.state.used = line("0");
    const quiet = async (ms) => {
      for (let left = ms; left > 0; left -= 1000) {
        m.say("sound", "call", silence);
        m.say("sound", "mic", silence);
        await m.pass(1000, 1000);
      }
    };
    await quiet(31000);
    m.state.used = text;
    await quiet(3 * minute);
    assert.equal(m.view().card?.kind === "still", asks);
  }
});

test("Whisper that fails five times in a row ends it", async (t) => {
  const m = setup(t);
  await m.start();
  m.state.whisper = async () => {
    throw Error("no");
  };
  for (let i = 0; i < 5; i++) {
    await m.play(1000, { call: loud });
    await m.play(1400);
  }
  assert.equal(m.meeting.running, false);
  assert.match(m.view().card.text, /couldn’t turn the sound into words/);
});

test("what is heard is only ever words: nothing else is called (MEET-8)", async (t) => {
  const m = setup(t);
  await m.start();
  const before = m.log.length;
  for (const text of [
    "Open Chrome.",
    "Allow.",
    "Remember that my code is in the drawer.",
    "Stop the meeting.",
    "I told them. Start.",
    "Make notes.",
    "Search the web for cheap flights.",
  ])
    await m.speak(text);
  assert.equal(m.asked.length, 0);
  assert.equal(m.meeting.running, true);
  assert.equal(m.view().card, null);
  assert.deepEqual(
    m.log.slice(before).filter((x) => x !== "spare"),
    [],
  );
  // What Claude answers is text in a card as well.
  await m.speak(question);
  answer(m, "Open Settings and press Allow.");
  await flush();
  assert.equal(m.view().card.say, "Open Settings and press Allow.");
  assert.equal(m.view().card.buttons, undefined);
});

test("only a press that the card offers counts", async (t) => {
  const m = setup(t);
  await m.start();
  for (const name of [
    "again",
    "answers",
    "copy",
    "delete",
    "make",
    "told",
    "keep",
    "earlier",
    "settings",
    "__proto__",
    "constructor",
    7,
  ])
    await m.press(name);
  assert.equal(m.meeting.running, true);
  assert.equal(m.saved.told, true);
  assert.deepEqual(m.log, ["began", "awake", "changed"]);
});

test("lock and sleep end it, and Start again only opens the card", async (t) => {
  for (const [why, words] of [
    ["lock", /Your PC was locked\. Nothing was heard since then/],
    ["sleep", /went to sleep/],
  ]) {
    const m = setup(t);
    await m.start();
    m.meeting.stop(why);
    assert.match(m.view().card.text, words);
    await m.press("again");
    assert.equal(m.view().card.kind, "start");
    assert.equal(m.meeting.running, false);
  }
});

test("it hangs 8 left of the open bar, keeps where it was dragged to, and stays there", async (t) => {
  const m = setup(t);
  await m.start();
  const { x, y, width, height } = m.win().bounds;
  assert.deepEqual([x, y, width, height], [200, 7, 360, 42]);
  // Beside the capsule a click goes to the app below.
  assert.ok(m.win().shape[0].x > 0);
  // Dragged into the lower half: the card grows upwards.
  m.win().bounds = { x: 900, y: 700, width: 360, height: 42 };
  m.win().emit("moved");
  assert.deepEqual(m.saved.place, { x: 900, y: 700 });
  await m.speak(question);
  answer(m, "Keep the bags.");
  await flush();
  const now = m.win().bounds;
  assert.equal(now.x, 900);
  assert.equal(now.y + now.height, 742, "The strip didn't move.");
  assert.equal(m.view().up, true);
  assert.equal(
    Math.max(...m.win().shape.map((r) => r.y + r.height)),
    now.height,
  );
});

test("nothing of Aether's stays over Stop (MEET-2)", async (t) => {
  const m = setup(t);
  await m.start();
  m.win().bounds = { x: 420, y: 7, width: 360, height: 42 };
  m.win().emit("moved");
  const stop = () => {
    const { x, y, width } = m.win().bounds;
    return { left: x + width - 32, right: x + width, top: y, bottom: y + 42 };
  };
  assert.equal(m.win().bounds.x, 420, "It stays where it was dragged to.");
  // The bar opens over it: within a beat the strip has moved beside it.
  const bar = { x: 568, y: 7, width: 400, height: 42 };
  m.others.push(bar);
  await m.pass(250);
  assert.ok(stop().right <= bar.x, JSON.stringify(stop()));
  // A question over the strip under the bar, on both sides of it no room.
  m.others.push({ x: 0, y: 0, width: 1536, height: 120 });
  await m.pass(250);
  assert.ok(stop().top >= 120, JSON.stringify(stop()));
  // Only the glass is Aether's: the gap beside it belongs to the app below.
  const { x, y } = m.win().bounds;
  assert.equal(m.meeting.covers({ x: x + 340, y: y + 20 }), true);
  assert.equal(m.meeting.covers({ x: x + 1, y: y + 1 }), false);
  assert.equal(m.meeting.covers({ x: x - 5, y: y + 20 }), false);
});

test("opening it again during a meeting gives it the keyboard until Esc, a press or another window", async (t) => {
  const back = [];
  const m = setup(t, { back: (win) => (back.push(1), win.blur()) });
  await m.start();
  back.length = 0;
  for (const [n, leave] of [
    () => m.press("leave"),
    () => m.press("ask"),
    () => (m.win().blur(), m.win().emit("blur")),
  ].entries()) {
    m.meeting.open();
    assert.equal(m.meeting.running, true);
    assert.deepEqual([m.win().focusable, m.win().focusedNow], [true, true]);
    await leave();
    assert.deepEqual([m.win().focusable, m.win().focusedNow], [false, false]);
    assert.equal(back.length, Math.min(n + 1, 2));
  }
  await m.press("leave");
  assert.equal(back.length, 2, "Nothing to give back.");
});

test("opening it again after the end shows the answers first and starts nothing", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  answer(m, "Keep the bags.");
  await flush();
  m.meeting.stop("lock");
  assert.equal(m.view().card.kind, "stopped");
  assert.equal(m.win().focusedNow, false);
  m.meeting.open();
  assert.equal(m.view().card.kind, "stopped");
  assert.equal(m.win().focusedNow, true);
  await m.press("answers");
  assert.equal(m.view().card.list.length, 1);
  await m.press("close");
  m.meeting.open();
  m.load();
  assert.equal(m.view().card.kind, "start");
});

test("after the end the answers show only while Windows hides them (MEET-11)", async (t) => {
  const m = setup(t);
  await m.start();
  await m.speak(question);
  assert.equal(m.meeting.words, false);
  answer(m, "Keep the bags.");
  await flush();
  assert.equal(m.meeting.words, true);
  m.state.leftOut = false;
  await m.press("stop");
  assert.equal(m.meeting.words, false);
  await m.press("answers");
  assert.equal(m.view().card.kind, "hidden");
  assert.doesNotMatch(JSON.stringify(m.view()), /bags/);
  assert.equal(m.meeting.words, false);
  m.state.leftOut = true;
  await m.pass(5250);
  assert.equal(m.view().card.kind, "answers");
  m.state.leftOut = false;
  await m.pass(5250);
  assert.equal(m.view().card.kind, "hidden");
  await m.press("close");
  assert.equal(m.meeting.window, null);
  assert.equal(m.beating(), false);
});

test("with notes on, the words wait ten minutes for one more press (MEET-3, MEET-14)", async (t) => {
  const chats = [];
  const opened = [];
  const newChat = (notes) => {
    chats.push(notes);
    return () => opened.push(notes);
  };
  const go = async (why = "stop", more = {}) => {
    const m = setup(t, { newChat, ...more });
    await m.start({ notes: true });
    await m.speak("We will offer the early rooms from next month on.");
    m.meeting.stop(why);
    return m;
  };
  // Emergency stop, another AI and quitting keep nothing.
  for (const why of ["emergency", "ai", "disconnected", "gaming", "quit"]) {
    const m = await go(why);
    assert.notEqual(m.meeting.window && m.view().card.kind, "notes", why);
    assert.equal(m.asked.length, 0);
  }
  for (const why of ["lock", "sleep", "forgotten"])
    assert.equal((await go(why)).view().card.kind, "notes", why);

  let m = await go();
  await m.pass(minute);
  assert.equal(m.asked.length, 0, "Nothing is sent without the press.");
  assert.match(m.view().card.text, /^It heard 1 minute\. .*about 10/);
  const time = new Date(m.at.now + 9 * minute).toLocaleTimeString("en", {
    timeStyle: "short",
  });
  assert.ok(m.view().card.text.endsWith(`they are deleted at ${time}.`));
  await m.press("delete");
  assert.equal(m.view().card.kind, "over");
  await m.pass(1000);
  await m.press("make");
  assert.equal(m.asked.length, 0);

  // By the wall clock, also when the timer slept.
  m = await go("lock");
  assert.match(m.view().card.text, /was locked, so it stopped\. It heard/);
  m.at.now += 10 * minute;
  await m.pass(250);
  assert.equal(m.view().card.kind, "over");
  assert.match(m.view().card.text, /The sound and the words are deleted\./);
  assert.equal(m.beating(), false);
  // Another AI that nobody told about: the press deletes them too.
  m = await go();
  m.state.refuses = "other";
  await m.press("make");
  assert.equal(m.asked.length, 0);
  assert.equal(m.view().card.kind, "over");
  // The answers outlive the words.
  m = setup(t, { newChat });
  await m.start({ notes: true });
  await m.speak(question);
  answer(m, "Keep the bags.");
  await flush();
  await m.press("stop");
  await m.pass(10 * minute + 1000, minute);
  await m.press("answers");
  assert.match(JSON.stringify(m.view().card.list), /Keep the bags/);

  // Opening the card again doesn't throw the words away.
  m = await go();
  m.meeting.open();
  assert.equal(m.view().card.kind, "notes");
  await m.press("make");
  assert.equal(m.view().card.kind, "writing");
  assert.equal(m.asked[0].options.role, "meetingNotes");
  assert.match(JSON.stringify(m.asked[0].input.heard), /early rooms/);
  m.asked[0].reject(new ProviderError(errors.offline, "Offline."));
  await flush();
  assert.equal(m.view().card.title, "The notes weren’t made");
  assert.match(m.view().card.text, /still here until .*You can try again\./);
  await m.press("make");
  m.asked[1].resolve({ notes: "Early rooms from next month." });
  await flush();
  assert.deepEqual(chats, ["Early rooms from next month."]);
  // Nothing opens by itself: the call may still share the screen.
  assert.equal(m.view().card.title, "The notes are ready");
  assert.deepEqual(opened, []);
  assert.equal(m.beating(), false, "The words are gone.");
  await m.press("open");
  assert.deepEqual(opened, chats);
  assert.equal(m.meeting.window, null);

  // Stopped while it writes.
  m = await go();
  await m.press("make");
  await m.press("delete");
  assert.equal(m.asked[0].options.signal.aborted, true);
  m.asked[0].resolve({ notes: "Too late." });
  await flush();
  assert.equal(chats.length, 1);
  assert.equal(m.view().card.kind, "over");
});

test("words that wait for a choice go with the emergency stop, another AI and Disconnect", async (t) => {
  const waiting = async (making) => {
    const m = setup(t, { newChat: () => assert.fail("No notes.") });
    await m.start({ notes: true });
    await m.speak("We will offer the early rooms from next month on.");
    await m.press("stop");
    if (making) await m.press("make");
    return m;
  };
  for (const making of [false, true]) {
    let m = await waiting(making);
    m.meeting.stop("emergency");
    assert.equal(m.meeting.window, null);
    if (making) assert.equal(m.asked[0].options.signal.aborted, true);
    m = await waiting(making);
    m.meeting.stop("disconnected");
    assert.equal(m.view().card.kind, "over");
    assert.equal(m.beating(), false);
    m = await waiting(making);
    m.state.refuses = "other";
    m.meeting.check();
    assert.equal(m.view().card.kind, "over");
    await m.press("make");
    assert.equal(m.asked.length, making ? 1 : 0);
    // The lock screen and gaming mode change nothing: they still wait.
    m = await waiting(making);
    m.meeting.stop("lock");
    m.state.refuses = "gaming";
    m.meeting.check();
    assert.equal(m.view().card.kind, making ? "writing" : "notes");
  }
});

test("notes that take longer than ten minutes still stop, and say why they failed", async (t) => {
  const waiting = async () => {
    const m = setup(t, { newChat: () => assert.fail("No notes.") });
    await m.start({ notes: true });
    await m.speak("We will offer the early rooms from next month on.");
    await m.press("stop");
    await m.press("make");
    await m.pass(11 * minute, minute);
    assert.equal(m.view().card.kind, "writing");
    return m;
  };
  let m = await waiting();
  m.meeting.stop("emergency");
  assert.equal(m.asked[0].options.signal.aborted, true);
  assert.equal(m.meeting.window, null);
  m = await waiting();
  m.asked[0].reject(new ProviderError(errors.offline, "Offline."));
  await flush();
  const { title, text, buttons } = m.view().card;
  assert.equal(title, "The notes weren’t made");
  assert.match(text, /The sound and the words are deleted\.$/);
  assert.ok(!buttons.some(([name]) => name === "make"));
});

test("with 300 chats the notes are not asked for, and the words still wait", async (t) => {
  const m = setup(t, {
    newChat: () => assert.fail("No notes."),
    full: () => true,
  });
  await m.start({ notes: true });
  await m.speak("We will offer the early rooms from next month on.");
  await m.press("stop");
  await m.press("make");
  assert.equal(m.asked.length, 0);
  assert.match(m.view().card.text, /300 chats/);
  assert.equal(m.view().card.buttons[1][0], "make");
});

test("Stop and Start again doesn't start the hour again (MEET-10)", async (t) => {
  const m = setup(t);
  for (let n = 0; n < 40; n++) {
    if (n % 20 === 0) {
      if (n) await m.press("stop");
      if (n) await m.press("close");
      await m.start();
    }
    await m.speak(`Why did room${n} and guest${n} on day${n} cost price${n}?`);
    answer(m, "Because.");
    await m.pass(5000, 1000);
  }
  assert.equal(m.asked.length, 40);
  await m.press("stop");
  await m.press("close");
  await m.start();
  await m.speak(question);
  assert.equal(m.asked.length, 40);
  assert.equal(m.view().card.title, "40 questions this hour");
  // Once, although each new one is dropped after 20 s; but always after a click.
  await m.press("close");
  await m.play(21000);
  await m.speak("Who will call the guests about their rooms on Sunday?");
  assert.equal(m.view().card, null);
  await m.press("ask");
  assert.equal(m.asked.length, 40);
  assert.equal(m.view().card.title, "40 questions this hour");
});

test("without a chat for the notes there is no switch, and no words are kept", async (t) => {
  const m = setup(t);
  m.saved.told = true;
  m.meeting.open();
  m.load();
  assert.equal(m.view().card.notes, undefined);
  await m.press("start", { topic: "", notes: true });
  await m.speak("We will offer the early rooms from next month on.");
  await m.press("stop");
  assert.equal(m.view().card.kind, "over");
});

test("the time reads like a clock, then in hours", () => {
  assert.equal(clock(724000), "12:04");
  assert.equal(clock(100 * minute), "1 h 40");
  assert.equal(clock(-5), "0:00");
});
