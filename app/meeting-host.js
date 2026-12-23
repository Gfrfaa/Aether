// Meeting help (PRODUCT.md, MEET-1 to MEET-16): the window, the life of one
// meeting and every way it ends. What was said and what is a question is
// app/meeting.js; the sound is opened by app/meeting-page.js.
//
// It hears other people, so:
// - Only start() makes a meeting, and only the person's press on “I told them.
//   Start” in this window calls it. Opening the card hears nothing.
// - stop() ends it in one tick: `run` is gone before anything else happens, so no
//   sound, no words and no answer of it are taken after that.
// - Nothing heard, and nothing Claude answered, is ever more than text in a card.
const path = require("node:path");
const { fromWindow } = require("./ipc-guard");
const { compact, shape } = require("./bar-bounds");
const { errors } = require("./intelligence/provider");
const { message: explain } = require("./intelligence/claude-client");
const rules = require("./meeting");

const width = 360;
// Between the strip and its card (shape() in app/bar-bounds.js).
const gap = 8;
const block = 640; // 20 ms of 16 kHz, 16 bit, one channel
const topicLength = 300;
const seconds = 1000;
const minutes = 60 * seconds;
const times = Object.freeze({
  // A press that was already on its way doesn't answer a new card.
  settle: 500,
  // How long the page has to say that it let go of the sound.
  quiet: 1 * seconds,
  // How often the strip moves, and everything here looks at the clock.
  beat: 250,
  // An answer in use stays this long, and this long when nothing comes.
  least: 8 * seconds,
  stays: 60 * seconds,
  // A trouble waits this long for the answer in use to go.
  waits: 20 * seconds,
  leftOut: 5 * seconds,
  microphone: 30 * seconds,
  // No sound at all, not even silence, for this long: that stream is gone. Both gone
  // for this long end it: a headset that was changed needs a moment.
  silent: 5 * seconds,
  // The words wait this long for “Make notes”.
  choice: 10 * minutes,
});
const kept = 20; // answers in memory
const tries = 5; // failures of Whisper in a row

// How a meeting can end, and whether its words may wait for the person (MEET-3).
const ends = Object.freeze({
  stop: { waits: true },
  forgotten: { waits: true },
  lock: { waits: true, again: true },
  sleep: { waits: true, again: true },
  gaming: {},
  ai: {},
  disconnected: {},
  sound: { again: true },
  words: { again: true },
  page: { again: true },
  screen: { again: true },
  // Nothing is said about these: the bar says “Stopped”, or Aether is ending.
  emergency: { silent: true },
  quit: { silent: true },
});

function windowOptions() {
  return {
    width,
    height: compact.height,
    title: "Help in a meeting",
    skipTaskbar: true,
    alwaysOnTop: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    resizable: false,
    show: false,
  };
}
// 12:04, and 1 h 40 once it is an hour.
function clock(ms) {
  const all = Math.max(0, Math.floor(ms / 1000));
  const two = (n) => String(n).padStart(2, "0");
  return all < 3600
    ? Math.floor(all / 60) + ":" + two(all % 60)
    : Math.floor(all / 3600) + " h " + two(Math.floor((all % 3600) / 60));
}

// create(options): the window with this page and preload (main.js windowFor).
// bar(): where the bar is. leftOut(win): whether Windows keeps it out of pictures
// now. refuses(): "" or why no meeting may start: "other", "disconnected", "words",
// "gaming" or "setup"; ai(): the name of the AI chosen now. began(): a meeting
// starts, so the bar stops listening and speaking. changed(): it began or ended.
// told and place: get() and set(value) of meetingTold and meetingPlace. claude:
// its own ClaudeCode. transcribe(audio, signal): words of one piece. wake(): a
// spare Claude, by the bar's rules; with { spareOnly } only when there is none.
// over(): where Aether's other windows are that could lie over Stop. back(win): gives the keyboard to the window in
// front before. about() and notes(text): as in the chat.
// used(): reg.exe's words about the microphone. awake(): keeps the screen on and
// returns how to let go. settings(), soundSettings(), copy(text): the person's
// presses. newChat(notes): keeps the notes as a new chat and returns how to open it;
// without it there is no switch for notes and no words are kept. full(): no room for
// one more chat. think, now and repeat: for the tests.
function createMeeting({
  create,
  ipcMain,
  screen,
  bar,
  over = () => [],
  tr,
  leftOut,
  refuses,
  ai = () => "",
  began = () => {},
  changed = () => {},
  told,
  place,
  claude,
  transcribe,
  wake = () => {},
  back = (win) => win.blur(),
  about = () => "",
  notes = () => [],
  used = async () => null,
  awake = () => () => {},
  settings,
  soundSettings,
  copy,
  newChat = null,
  full: crowded = () => false,
  own = process.execPath,
  think = rules,
  now = Date.now,
  repeat = (fn, ms) => {
    const timer = setInterval(fn, ms);
    return () => clearInterval(timer);
  },
}) {
  // The meeting, from the person's Start until its end. Nothing else says that
  // Aether hears anything.
  let run = null;
  // A card without a meeting: before the start or after the end.
  let card = null;
  // What the end left: { words, until, answers, hidden, … }.
  let left = null;
  let win = null;
  let loaded = false;
  let anchor = null;
  let placed = null;
  let drawn = "";
  let height = 0;
  let takesKeys = null;
  let wantsKeys = false;
  let rest = null; // ends the beat
  let hush = null; // the page still has to say that it is quiet
  let looked = 0; // when Windows was last asked (look())
  let glass = []; // the parts of the window that are drawn
  // One for as long as Aether runs: Start again doesn't start the hour again.
  const limits = new think.Limiter();

  const alive = () => !!win && !win.isDestroyed();
  const visible = () => alive() && win.isVisible() && !win.isMinimized?.();
  const quietly = (fn) => {
    try {
      return fn();
    } catch {
      return undefined;
    }
  };

  // ---- cards. Every word in them is Aether's own, except the question, the
  // answer and what the person typed, which the page shows as text.
  const put = (kind, more) => ({ kind, at: now(), ...more });
  const close = () => ["close", tr("Close")];
  const firstCard = () =>
    put("first", {
      title: tr("Before your first meeting"),
      points: [
        [
          "chat",
          tr("Tell the others first."),
          tr(
            "This PC turns what they say into text, and parts of it go to Claude. In many places everyone must agree. If someone says no, don’t start.",
          ),
        ],
        [
          "no",
          tr("Not in tests, exams or interviews"),
          tr("where help isn’t allowed."),
        ],
      ],
      buttons: [
        ["close", tr("Not now")],
        ["told", tr("I’ll do that")],
      ],
      keys: true,
    });
  const startCard = () =>
    put("start", {
      title: tr("Help in this meeting"),
      topic: tr("What is it about? You can leave this empty"),
      points: [
        [
          "chat",
          tr("Tell the others first."),
          tr("Their words become text, and parts of it go to Claude."),
        ],
        [
          "ear",
          "",
          tr(
            "Hears your microphone, even when the call has you muted, and all sound this PC plays. English only.",
          ),
        ],
        [
          "lock",
          "",
          tr("This PC turns it into words. The sound is never saved."),
        ],
        [
          "send",
          "",
          tr(
            "For each question Claude gets up to 90 seconds of what everyone said, names too, what you wrote above, About me and notes that fit.",
          ),
        ],
      ],
      ...(newChat
        ? {
            notes: {
              title: tr("Make notes at the end"),
              on: tr("On: the words stay in memory until then."),
              off: tr("Off: words are forgotten after 2 minutes."),
            },
          }
        : {}),
      buttons: [
        ["close", tr("Not now")],
        ["start", tr("I told them. Start")],
      ],
      keys: true,
    });
  function refusedCard(why) {
    const needs = tr("Meeting help needs Claude");
    const said = {
      other: [
        needs,
        tr(
          "Your AI is {ai} now. Choose Claude in Settings first. Nothing was heard or sent.",
          { ai: ai() },
        ),
        true,
      ],
      disconnected: [
        needs,
        tr(
          "Claude is disconnected. Connect it in Settings first. Nothing was heard or sent.",
        ),
        true,
      ],
      words: [
        tr("Meeting help can’t work yet"),
        tr(
          "The part that turns speech into words on this PC is missing. Nothing was heard or sent.",
        ),
      ],
      gaming: [
        tr("Not in gaming mode"),
        tr("Leave gaming mode first. Nothing was heard or sent."),
      ],
      setup: [
        tr("Setup isn’t finished"),
        tr("Finish setup first. Nothing was heard or sent."),
      ],
    }[why];
    return put("refused", {
      title: said[0],
      text: said[1],
      buttons: [
        close(),
        ...(said[2] ? [["settings", tr("Open Settings")]] : []),
      ],
      keys: true,
    });
  }
  const count = (n) =>
    n === 1 ? tr("1 answer") : n ? tr("{n} answers", { n }) : tr("no answers");
  const length = (ms) => {
    const n = Math.max(1, Math.round(ms / minutes));
    return n === 1 ? tr("1 minute") : tr("{n} minutes", { n });
  };
  const until = () =>
    new Date(left.until).toLocaleTimeString("en", { timeStyle: "short" });
  // After every end. The words are gone, or wait for “Make notes”.
  function endCard() {
    const { why, words, answers, lasted, problem } = left;
    if (words) {
      const n = words.reduce((sum, w) => sum + w.text.split(/\s+/).length, 0);
      const about = n < 1000 ? n : Math.round(n / 100) * 100;
      return put("notes", {
        title: tr("Make notes now?"),
        text:
          (problem ? problem + " " : "") +
          tr(
            "It heard {length}. Claude gets all words, about {n}, to write the notes. They go in a new chat, and then the words are deleted. Without a click they are deleted at {time}.",
            {
              length: length(lasted),
              n: about.toLocaleString("en"),
              time: until(),
            },
          ),
        buttons: [
          ["delete", tr("Delete the words")],
          ["make", tr("Make notes")],
        ],
        keys: true,
      });
    }
    const gone = tr("The sound and the words are deleted.");
    // It opens only on a press: the call may go on, with the screen shared.
    if (left.open)
      return put("made", {
        title: tr("The notes are ready"),
        text: tr("They are in a new chat.") + " " + gone,
        closes: answers.length > 0,
        buttons: [
          answers.length
            ? ["answers", tr("See the answers")]
            : ["close", tr("Done")],
          ["open", tr("Open the notes")],
        ],
        keys: true,
      });
    const reason = {
      lock: tr("Your PC was locked. Nothing was heard since then."),
      sleep: tr("Your PC went to sleep. Nothing was heard since then."),
      gaming: tr("Gaming mode is on.") + " " + gone,
      ai: tr("Your AI isn’t Claude any more.") + " " + gone,
      disconnected: tr("Claude was disconnected.") + " " + gone,
      sound:
        tr("Neither the call nor your microphone could be heard.") + " " + gone,
      words: tr("This PC couldn’t turn the sound into words.") + " " + gone,
      page: tr("Something in Aether stopped.") + " " + gone,
      screen:
        tr("Its sign couldn’t stay on the screen, so it stopped listening.") +
        " " +
        gone,
    }[why];
    if (reason && !left.done)
      return put("stopped", {
        title: tr("Meeting help stopped"),
        text: reason,
        closes: answers.length > 0,
        buttons: [
          answers.length ? ["answers", tr("See the answers")] : close(),
          ...(ends[why].again ? [["again", tr("Start again")]] : []),
        ],
        keys: true,
      });
    return put("over", {
      title: tr("Meeting help is off"),
      text:
        (why === "forgotten" && !left.done
          ? tr("Nobody answered, so it ended by itself.") + " "
          : "") +
        tr("{length}, {answers}.", {
          length: length(lasted),
          answers: count(answers.length),
        }) +
        " " +
        gone,
      buttons: [
        ...(answers.length ? [["answers", tr("See the answers")]] : []),
        ["close", tr("Done")],
      ],
      keys: true,
    });
  }
  const answersCard = (copied = false) =>
    put("answers", {
      title:
        left.answers.length === 1
          ? tr("1 answer")
          : tr("{n} answers", { n: left.answers.length }),
      list: left.answers.map(({ question, say, points }) => ({
        question,
        text: [say, ...points].join(" · "),
      })),
      buttons: [
        ["copy", copied ? tr("Copied") : tr("Copy")],
        ["close", tr("Done")],
      ],
      keys: true,
    });
  const writingCard = () =>
    put("writing", {
      title: tr("Writing the notes"),
      text: tr(
        "Claude has the words now. This can take a few minutes. The notes go in a new chat.",
      ),
      buttons: [["delete", tr("Stop and delete the words")]],
      keys: true,
    });
  // During a meeting. `answer`: which of run.answers it shows.
  const answerCard = (index) => {
    const { question, say, points } = run.answers[index];
    const first = index === 0;
    const last = index === run.answers.length - 1;
    return put("answer", {
      answer: index,
      quote: question,
      say,
      lines: points,
      foot: tr("From Claude. It can be wrong."),
      earlier: first ? "" : tr(last ? "Earlier answer" : "Earlier"),
      newer: last ? "" : tr(first ? "Newer answer" : "Newer"),
      closes: true,
    });
  };
  const troubleCard = (more) => put("trouble", { closes: true, ...more });
  const stillCard = ({ ask, until }) =>
    put("still", {
      title: tr("Still in the meeting?"),
      text:
        {
          quiet: tr("Nobody has spoken for 10 minutes."),
          call: tr("The call seems to have ended."),
          long: tr("It has been listening for {length}.", {
            length: tr("{n} hours", {
              n: Math.floor((now() - run.began) / (60 * minutes)),
            }),
          }),
        }[ask] +
        " " +
        tr("Listening ends by itself in {length}.", {
          length: length(until - now()),
        }),
      buttons: [
        ["end", tr("End it")],
        ["keep", tr("Keep listening")],
      ],
    });
  const hiddenCard = () =>
    put("hidden", {
      title: tr("Answers are hidden"),
      text: tr(
        "Windows can’t hide answers from a shared screen. Stop sharing to see them.",
      ),
      ...(run ? {} : { closes: true, keys: true }),
    });

  // ---- what is on screen
  // The one card, the most important first. An answer is shown only while Windows
  // says that nobody else can see it (MEET-11).
  const shown = () =>
    run
      ? run.still || (run.left ? run.card : run.hidden)
      : (card?.kind === "answers" && left.hidden) || card;
  const gone = (who) => run.lost[who] || now() - run.last[who] > times.silent;
  function strip() {
    if (!run) return null;
    const missing =
      gone("mic") && gone("call")
        ? tr("Hears nothing")
        : gone("mic")
          ? tr("Microphone gone")
          : gone("call") || run.onlyMic
            ? tr("Microphone only")
            : "";
    const say = run.asking ? tr("Thinking") : tr("Listening");
    // What went wrong with a question, while an answer is in the card's place.
    const note = !run.asking && run.note?.until > now() ? run.note.text : "";
    const free = !run.still && run.left;
    return {
      say,
      warn: note || (missing && (run.asking ? say : missing)),
      ask: free ? tr("Answer this") : "",
      last:
        free && !run.card && run.answers.length
          ? tr("Show the last answer")
          : "",
      stop: tr("Stop meeting help"),
    };
  }
  function draw() {
    const top = strip();
    const under = shown();
    if (!top && !under) return shut();
    if (!alive()) open();
    if (!alive()) return;
    keyboard(!!under?.keys || !!run?.keys);
    const { at, answer, keys, ...said } = under ?? {};
    const view = {
      strip: top,
      card: under ? { ...said, id: at + "/" + (answer ?? "") } : null,
      up: placed?.up === true,
      most: room(),
    };
    const text = JSON.stringify(view);
    if (text === drawn || !loaded) return;
    drawn = text;
    post("meeting:view", view);
  }
  const post = (...message) => {
    if (alive() && loaded) win.webContents.send(...message);
  };
  // Only a card before or after a meeting may take the keyboard. During it, the
  // call keeps it, until the person opens the window again (show()). Windows puts a window that may into the taskbar.
  function keyboard(on) {
    if (takesKeys === on) return;
    takesKeys = on;
    win.setFocusable?.(on);
    win.setSkipTaskbar?.(true);
    // The call gets the keyboard back after Start.
    if (!on && win.isFocused()) quietly(() => back(win));
  }
  function room() {
    const display = screen.getDisplayMatching(placed ?? anchor);
    return Math.max(200, (display.workArea ?? display.bounds).height - 14);
  }
  // Whether nothing of Aether's lies over the strip, and so over Stop (MEET-2).
  function clear({ x, y, width, height, up }) {
    const top = up ? y + height - compact.height : y;
    return !over().some(
      (each) =>
        each.x < x + width &&
        each.x + each.width > x &&
        each.y < top + compact.height &&
        each.y + each.height > top,
    );
  }
  // Where it was dragged to, or beside the bar. When something lies there: beside
  // the bar as it is now, or beside that.
  function spot() {
    const at = (from, kept = null) =>
      think.placeMeeting(screen, { bar: from, height, kept });
    const first = at(anchor, place.get() ?? null);
    if (!run || clear(first)) return first;
    return [bar(), ...over()].map((from) => at(from)).find(clear) ?? first;
  }
  function hang() {
    if (!alive() || !height) return;
    placed = spot();
    const { up, ...bounds } = placed;
    win.setBounds(bounds);
    reshape();
    if (win.isVisible()) return;
    // Left out of pictures before anybody can see it (open()).
    if (wantsKeys && takesKeys) {
      win.show();
      win.focus();
    } else win.showInactive();
  }
  // Beside the glass a click goes to the app below.
  function reshape() {
    if (!alive() || !placed) return;
    const under = !!shown();
    const tall = placed.height;
    const at = (y) => (each) => ({ ...each, y: each.y + y });
    const bar = shape({ width, height: compact.height }, width);
    const sheet = (h) => shape({ width, height: h }, 0);
    const inner = tall - compact.height - gap;
    glass = !run
      ? sheet(tall)
      : !under || inner <= 0
        ? bar
        : placed.up
          ? [...sheet(inner), ...bar.map(at(inner + gap))]
          : [...bar, ...sheet(inner).map(at(compact.height + gap))];
    win.setShape(glass);
  }
  function open() {
    anchor ??= bar();
    placed = null;
    loaded = false;
    drawn = "";
    height = 0;
    takesKeys = null;
    let made;
    try {
      made = create(windowOptions());
      // Before it is ever shown (MEET-11).
      made.setContentProtection(true);
      made.setAlwaysOnTop(true, "screen-saver");
    } catch {
      quietly(() => made?.destroy());
      return;
    }
    win = made;
    const mine = (fn) => () => win === made && fn();
    made.webContents.on("did-finish-load", () => {
      if (win !== made) return;
      // A page that loaded again lost its sound: nothing goes on unseen.
      if (loaded && run) return stop("page");
      loaded = true;
      drawn = "";
      draw();
    });
    for (const broke of ["render-process-gone", "did-fail-load"])
      made.webContents.on(
        broke,
        mine(() => lose("page")),
      );
    made.on(
      "unresponsive",
      mine(() => run && lose("page")),
    );
    for (const hid of ["hide", "minimize"])
      made.on(
        hid,
        mine(() => run && stop("screen")),
      );
    made.on("moved", mine(moved));
    // The person went back to the call.
    made.on(
      "blur",
      mine(() => {
        if (!run?.keys) return;
        run.keys = false;
        draw();
      }),
    );
    made.on(
      "closed",
      mine(() => {
        win = null;
        if (run) return stop("screen");
        forget();
      }),
    );
  }
  // The page can't be asked for anything any more.
  function lose(why) {
    const old = win;
    win = null;
    quietly(() => old.destroy());
    if (run) stop(why);
    else forget();
  }
  function moved() {
    const now = win.getBounds();
    // Also after another display with another scale.
    reshape();
    if (!placed || (near(now.x, placed.x) && near(now.y, placed.y))) return;
    placed = { ...placed, x: now.x, y: now.y };
    quietly(() => place.set(think.keptPlace(now, placed.up)));
    hang();
  }
  const near = (a, b) => Math.abs(a - b) <= 1;
  // Nothing to show: the window goes, and with it the page that had the sound.
  function shut() {
    const old = win;
    win = null;
    anchor = placed = null;
    wantsKeys = false;
    if (old && !old.isDestroyed()) old.destroy();
    ticks();
  }
  function forget() {
    card = left = null;
    shut();
  }
  function ticks() {
    const needed = !!run || !!left?.until || card?.kind === "answers";
    if (needed && !rest) rest = repeat(beat, times.beat);
    if (!needed && rest) {
      rest();
      rest = null;
    }
  }

  // ---- the start
  // The tray, “help in a meeting” and the line in Settings. It only opens a card.
  // While a meeting runs it gives the window the keyboard, until Esc or a press.
  function show() {
    if (run) run.keys = true;
    // The words of the last one wait for a choice, or its answers would be gone:
    // that comes first.
    else if (!left?.words && !left?.making && !left?.answers.length) {
      left = null;
      const why = refuses();
      card = why ? refusedCard(why) : told.get() ? startCard() : firstCard();
    }
    wantsKeys = true;
    draw();
    if (wantsKeys && takesKeys && visible()) win.focus();
  }
  function start({ topic, notes: keeps }) {
    const why = refuses();
    if (why) {
      card = refusedCard(why);
      return draw();
    }
    const at = now();
    const mine = {
      began: at,
      topic,
      abort: new AbortController(),
      asking: null,
      answers: [],
      card: null,
      next: null,
      still: null,
      hidden: null,
      left: false,
      told: false,
      warned: false,
      onlyMic: false,
      hover: false,
      keys: false,
      note: null,
      // The last reason that was told without a click (ask()).
      failed: "",
      failures: 0,
      listening: false,
      talking: false,
      // Room for Windows to open both.
      last: { call: at + times.silent, mic: at + times.silent },
      lost: { call: false, mic: false },
      asked: at,
      forgotten: new think.Forgotten(at),
      hearing: new think.Hearing({
        notes: keeps && !!newChat,
        now: at,
        onWords: (piece) => run === mine && words(piece),
        onEarly: () => run === mine && quietly(wake),
        onNothing: () => run === mine && nothing(),
      }),
    };
    card = left = null;
    // The bar lets go of the microphone and its voice first.
    began();
    run = mine;
    mine.free = quietly(awake);
    look();
    // The page opens nothing until it is told, and main answers its request for
    // the call's sound only from here on (streams()).
    if (!visible()) return stop("screen");
    ticks();
    draw();
    post("meeting:listen", true);
    changed();
  }

  // ---- while it runs
  function sound(who, bytes) {
    const mine = run;
    if (!mine || !visible() || !["call", "mic"].includes(who)) return;
    if (!(bytes instanceof Uint8Array || bytes instanceof ArrayBuffer)) return;
    if (bytes.byteLength !== block) return;
    mine.last[who] = now();
    mine.lost[who] = false;
    mine.hearing.push(who, Buffer.from(bytes), now());
    listen();
  }
  // One piece at a time to Whisper, on this PC.
  async function listen() {
    const mine = run;
    if (!mine || mine.listening) return;
    const job = mine.hearing.job();
    if (!job) return;
    mine.listening = true;
    try {
      const text = await transcribe(job.audio, mine.abort.signal);
      if (run !== mine) return;
      mine.failures = 0;
      mine.hearing.said(job, text, now());
    } catch {
      if (run !== mine) return;
      mine.hearing.failed(job);
      if (++mine.failures >= tries) return stop("words");
    } finally {
      mine.listening = false;
    }
    listen();
  }
  function words(piece) {
    run.forgotten.words(piece.who, now());
    if ((piece.question || piece.asked) && !limits.add(piece, now()))
      repeated(piece.question);
    ask();
    draw();
  }
  // Asked again within 10 minutes: the answer is still here.
  function repeated(question) {
    const answer = run.answers.findLast((one) =>
      think.same(one.question, question),
    );
    if (!answer || run.next?.answer || run.answers[run.card?.answer] === answer)
      return;
    run.next = { answer };
    turn();
  }
  // One request at a time, never twice for the same question (MEET-10).
  async function ask() {
    const mine = run;
    if (!mine || mine.asking || !mine.left) return;
    const piece = limits.next(now());
    if (!piece) return full();
    const sent = think.context({
      heard: mine.hearing.heard,
      piece,
      now: now(),
      topic: mine.topic,
      about: quietly(about) ?? "",
      notes: quietly(() => notes(piece.question || piece.text)) ?? [],
    });
    const { asked } = piece;
    const unsent = { asked, note: tr("Not sent") };
    if (sent.private) {
      limits.done(false);
      return trouble(secret(), unsent);
    }
    mine.asking = piece;
    draw();
    const quote = piece.question || piece.text;
    let replied = false;
    try {
      const reply = await claude.request(sent.input, {
        role: "meeting",
        signal: mine.abort.signal,
      });
      if (run !== mine) return;
      replied = true;
      mine.failed = "";
      const { say, points } = think.answerParts(reply.answer);
      if (say) answered({ question: quote, say, points }, asked);
      else if (asked)
        trouble(
          { quote, text: tr("Claude had nothing to add to that.") },
          { asked, note: tr("Nothing to add") },
        );
    } catch (error) {
      if (run !== mine || error?.code === errors.cancelled) return;
      if (error?.detail?.reason === "private") return trouble(secret(), unsent);
      const text = problem(error);
      // The same reason is told once, until an answer comes or the person asks.
      if (!asked && text === mine.failed) return;
      mine.failed = text;
      trouble({ quote, text }, { asked, note: tr("No answer") });
    } finally {
      if (run === mine) {
        mine.asking = null;
        limits.done(replied);
        draw();
      }
    }
  }
  const secret = () => ({
    title: tr("Not sent to Claude"),
    text: tr(
      "That question had something in it that looks private. It stayed on this PC.",
    ),
  });
  function problem(error) {
    if (error?.code === errors.limitReached)
      return tr(
        "Your Claude plan has reached its limit. New questions are tried again.",
      );
    const why =
      quietly(() => explain(error, tr)) || tr("Claude didn’t answer.");
    return why.replace(
      / (?:Nothing was done|Quick commands still work|Aether ignored that answer)\./g,
      "",
    );
  }
  // Said once each time the hour is full, and for every click.
  function full() {
    if (!limits.full(now())) return void (run.told = false);
    const asked = limits.queued?.piece.asked === true;
    if (!limits.waiting || (run.told && !asked)) return;
    run.told = true;
    if (asked) limits.drop();
    trouble(
      {
        title: tr("40 questions this hour"),
        text: tr("New ones aren’t answered until some time has passed."),
      },
      { asked, note: tr("Hourly limit") },
    );
  }
  const nothing = () =>
    trouble(
      {
        title: tr("Nothing to answer yet"),
        text: tr("Aether hasn’t heard any words in the last seconds."),
      },
      { asked: true, note: tr("Nothing heard") },
    );
  function answered(answer, asked) {
    run.answers.push(answer);
    if (run.answers.length > kept) {
      run.answers.shift();
      // The one on screen moved up in the list.
      if (run.card?.answer > 0) run.card.answer--;
    }
    run.next = { answer, asked };
    turn();
  }
  // It never takes an answer in use away (MEET-16): the strip says it in a few words
  // (`note`), and the card waits for the answer to go. After a click (`asked`) it
  // waits only as long as another answer would: the old one is about something else.
  function trouble(more, { asked = false, note = "" } = {}) {
    if (note && (run.card?.kind === "answer" || run.next?.answer))
      run.note = { text: note, until: now() + times.least };
    if (run.next?.answer) return;
    run.next = { card: troubleCard(more), asked, until: now() + times.waits };
    turn();
  }
  // The card that waits comes when the one on screen may go.
  function turn() {
    const { card: old, next } = run;
    const at = now();
    if (old && at >= old.until && !run.hover) run.card = null;
    if (!next) return;
    if (next.until <= at) return void (run.next = null);
    if (run.card?.kind === "answer") {
      if (!next.answer && !next.asked) return;
      // Pointing at it keeps it, but not for ever: a pointer can be left there.
      const pointed = run.hover && !next.asked;
      if (at - run.card.at < (pointed ? times.stays : times.least)) return;
    }
    run.next = null;
    // The card tells it now.
    if (next.card) run.note = null;
    run.card = next.answer
      ? answerCard(run.answers.indexOf(next.answer))
      : { ...next.card, at };
    run.card.until = at + times.stays;
    draw();
  }
  // Whether Windows leaves the window out of shared screens. Its no hides the
  // answers, also after the end, and never the sign.
  function look() {
    looked = now();
    const ours = visible() && quietly(() => leftOut(win)) === true;
    const from = run ?? left;
    if (run) run.left = ours;
    from.hidden = ours ? null : (from.hidden ?? hiddenCard());
  }
  async function microphone() {
    const mine = run;
    mine.asked = now();
    const text = await Promise.resolve()
      .then(used)
      .catch(() => null);
    if (run !== mine) return;
    mine.forgotten.microphone(
      typeof text === "string" ? think.microphoneUsed(text, own) : null,
      now(),
    );
  }
  function beat() {
    const at = now();
    if (left?.until && at >= left.until) {
      left.words = left.until = null;
      // The answers stay, and the card says that the words are deleted.
      if (card?.kind === "notes") {
        left.done = true;
        card = endCard();
        draw();
      }
      ticks();
    }
    const mine = run;
    const due = at - looked >= times.leftOut;
    if (!mine) {
      if (!due || card?.kind !== "answers") return;
      look();
      return draw();
    }
    if (!visible()) return stop("screen");
    const lastSound = Math.max(mine.last.call, mine.last.mic);
    if (gone("call") && gone("mic") && at - lastSound > times.silent)
      return stop("sound");
    if (due) {
      if (check()) return;
      look();
    }
    // The bar or a question came to lie over Stop.
    if (placed && !clear(placed)) {
      const { x, y } = spot();
      if (x !== placed.x || y !== placed.y) hang();
    }
    if (at - mine.asked >= times.microphone) void microphone();
    const tick = mine.forgotten.tick(at);
    if (tick?.end) return stop("forgotten");
    if (!tick) mine.still = null;
    else {
      // Its minutes count down; it stays the same card.
      const since = mine.still?.until === tick.until ? mine.still.at : at;
      mine.still = { ...stillCard(tick), at: since, until: tick.until };
    }
    const alone = mine.hearing.onlyMic(at);
    // Once for each time the call's sound was opened.
    if (alone && !mine.warned) {
      mine.warned = true;
      trouble({
        title: tr("I can’t hear the call"),
        text: tr(
          "It may play on another speaker or headset. In the call’s sound settings, choose the one Windows uses. Your microphone still works.",
        ),
        buttons: [["sound", tr("Sound settings")]],
      });
    }
    mine.onlyMic = alone;
    // The call speaks: a question may come. The sign-in is asked for only when one
    // does (onEarly), because that starts a program each time.
    const talking = mine.hearing.talking(at);
    if (talking && !mine.talking) quietly(() => wake({ spareOnly: true }));
    mine.talking = talking;
    turn();
    ask();
    if (run !== mine) return;
    draw();
    post("meeting:level", {
      level: mine.hearing.level(at),
      time: clock(at - mine.began),
    });
  }

  // Another AI, Disconnect or gaming mode: main asks at each change, and this
  // file every 5 seconds. True when that ended it.
  function check() {
    if (!run && !left) return false;
    const why = { other: "ai", disconnected: "disconnected", gaming: "gaming" }[
      refuses()
    ];
    return !!why && stop(why);
  }

  // ---- the end. In this order: nothing is taken any more, then everything in
  // flight is ended, then the page is told. Nothing here waits for anything, and
  // one step that fails keeps no other from happening.
  function stop(why = "stop") {
    const mine = run;
    if (!mine) return drop(why);
    run = null;
    const words = quietly(() => mine.hearing.stop()) ?? [];
    quietly(() => mine.abort.abort());
    quietly(() => limits.clear());
    quietly(() => mine.free?.());
    const { waits, silent } = ends[why] ?? {};
    if (silent) {
      forget();
      quietly(changed);
      return true;
    }
    quietly(() => {
      hushed();
      // A page that doesn't answer is ended, and the sound with it.
      const page = win;
      if (page)
        hush = setTimeout(() => {
          hush = null;
          if (win !== page) return;
          win = null;
          quietly(() => page.destroy());
          draw();
        }, times.quiet);
      post("meeting:listen", false);
    });
    left = {
      why,
      lasted: now() - mine.began,
      answers: mine.answers,
      words: waits && words.length ? words : null,
      until: waits && words.length ? now() + times.choice : null,
    };
    // Why it ended, when the card asks about the notes instead.
    left.problem =
      why === "lock"
        ? tr("Your PC was locked, so it stopped.")
        : why === "sleep"
          ? tr("Your PC went to sleep, so it stopped.")
          : "";
    card = endCard();
    ticks();
    draw();
    quietly(changed);
    return true;
  }
  // After the end: words that wait for “Make notes”, or are being written up, go when
  // Claude may not have them any more or everything has to stop.
  function drop(why) {
    if (!left?.words && !left?.making) return false;
    if (ends[why]?.silent) {
      left.making?.abort();
      forget();
    } else if (["ai", "disconnected"].includes(why)) {
      acts.delete();
      draw();
    }
    return false;
  }
  function hushed() {
    clearTimeout(hush);
    hush = null;
  }
  async function make() {
    // Claude may not have them any more: then they are deleted now.
    check();
    const mine = left;
    const { words } = mine;
    if (!words) return;
    mine.making = new AbortController();
    // The wait for a choice is over. The words go as soon as this ends well.
    card = writingCard();
    draw();
    try {
      const { signal } = mine.making;
      if (crowded())
        throw Object.assign(Error("Full"), {
          said: tr("You have 300 chats. Delete one first, then try again."),
        });
      const parts = think.noteParts(words);
      if (!parts.length)
        throw Object.assign(Error("Private"), {
          said: tr("All of it had something in it that looks private."),
        });
      const written = [];
      for (const part of parts) {
        const reply = await claude.request(part, {
          role: "meetingNotes",
          signal,
        });
        if (left !== mine) return;
        written.push(reply.notes);
      }
      mine.open = newChat(written.join("\n\n"));
      mine.words = mine.until = mine.making = null;
      card = endCard();
      ticks();
    } catch (error) {
      if (left !== mine) return;
      mine.making = null;
      // Until its ten minutes are over, the person can press again.
      const over = mine.until <= now();
      if (over) mine.words = mine.until = null;
      mine.done = over;
      card = {
        ...endCard(),
        title: tr("The notes weren’t made"),
        text:
          (error?.said ?? problem(error)) +
          " " +
          (over
            ? tr("The sound and the words are deleted.")
            : tr("The words are still here until {time}. You can try again.", {
                time: until(),
              })),
      };
    }
    draw();
  }

  // ---- what the page says was pressed
  const bring = (index) =>
    (run.card = { ...answerCard(index), until: now() + times.stays });
  const acts = {
    stop: () => stop("stop"),
    end: () => stop("stop"),
    ask() {
      if (run.hearing.answerThis(now())) return listen();
      nothing();
    },
    // Esc: the call gets the keyboard back (pressed()).
    leave() {},

    keep() {
      run.forgotten.keep(now());
      run.still = null;
    },
    earlier: () => bring(run.card.answer - 1),
    newer: () => bring(run.card.answer + 1),
    last: () => bring(run.answers.length - 1),
    close() {
      if (run) return void ((run.card = null), (run.hover = false));
      forget();
    },
    told() {
      told.set(true);
      card = startCard();
    },
    start: (value) => start(value),
    again: () => ((left = null), show()),
    settings: () => (forget(), settings()),
    sound: () => soundSettings(),
    answers() {
      card = answersCard();
      look();
      ticks();
    },
    copy() {
      copy(
        left.answers
          .map(({ question, say, points }) =>
            [question, say, ...points.map((p) => "- " + p)].join("\n"),
          )
          .join("\n\n"),
      );
      card = { ...answersCard(true), at: card.at };
    },
    delete() {
      left.making?.abort();
      // A new object: what was being written is no longer wanted.
      left = { ...left, words: null, until: null, making: null, done: true };
      card = endCard();
      ticks();
    },
    make: () => void make(),
    open() {
      const { open } = left;
      forget();
      open();
    },
  };
  // Only what is on screen can be pressed, and only once it has been there for a
  // moment. Stop works at once.
  function offers(name) {
    const under = shown();
    if (name === "stop") return !!run;
    // The page still lets go of the sound of the last one.
    if (name === "start" && hush) return false;
    if (name === "leave") return !!run?.keys;
    if (name === "ask" || name === "last") return !!strip()?.[name];
    if (!under || now() - under.at < times.settle) return false;
    if (name === "close" && under.closes) return true;
    if (name === "earlier" || name === "newer") return !!under[name];
    return !!under.buttons?.some(([act]) => act === name);
  }
  function pressed(name, value) {
    if (typeof name !== "string" || !Object.hasOwn(acts, name)) return;
    if (!visible() || !offers(name)) return;
    if (name === "start") {
      const { topic, notes: keeps } = value ?? {};
      if (typeof topic !== "string" || typeof keeps !== "boolean") return;
      return acts.start({
        topic: topic.trim().slice(0, topicLength),
        notes: keeps,
      });
    }
    acts[name]();
    if (run) run.keys = false;
    if (alive()) draw();
  }

  const on = (name, fn) =>
    ipcMain.on("meeting:" + name, (event, ...args) => {
      if (alive() && fromWindow(event, win)) fn(...args);
    });
  on("act", pressed);
  on("sound", sound);
  on("size", (value) => {
    if (!Number.isFinite(value)) return;
    height = Math.min(Math.max(compact.height, Math.ceil(value)), room());
    hang();
    if (!run) return;
    look();
    draw();
  });
  on("hover", (value) => {
    if (!run) return;
    run.hover = value === true;
    if (!run.hover && run.card)
      run.card.until = Math.max(run.card.until, now() + 3 * seconds);
  });
  // A stream ended (`true`), or opens again (`false`).
  on("lost", (who, is) => {
    if (!run || !["call", "mic"].includes(who)) return;
    run.hearing.lost(who, now());
    run.lost[who] = is === true;
    if (!run.lost[who]) run.last[who] = now();
    if (!run.lost[who] && who === "call") run.warned = false;
    beat();
  });
  on("quiet", () => !run && hushed());

  return {
    open: show,
    stop,
    // Whether it hears anything now.
    get running() {
      return !!run;
    },
    get window() {
      return alive() ? win : null;
    },
    check,
    // Aether is quitting: words that wait for a choice go too.
    close: () => void (stop("quit") || forget()),
    focused: () => alive() && win.isFocused(),
    // Whether a point is on its glass: a click there is Aether's, also when it takes
    // no keyboard. In the gap beside it the click goes to the app below.
    covers(point) {
      if (!visible() || !placed) return false;
      const [x, y] = [point.x - placed.x, point.y - placed.y];
      return glass.some(
        (r) => x >= r.x && y >= r.y && x < r.x + r.width && y < r.y + r.height,
      );
    },
    // Whether something that was heard or answered is on screen now.
    get words() {
      return (
        visible() && ["answer", "trouble", "answers"].includes(shown()?.kind)
      );
    },
    // The answer to a request for the call's sound (MEET-5): Windows' own output
    // and this page as the picture, never the screen. Null for everybody else, and
    // for this page while no meeting runs.
    streams(frame) {
      if (!run || !alive() || !frame || frame !== win.webContents.mainFrame)
        return null;
      return { video: frame, audio: "loopback" };
    },
    // The displays changed.
    fit() {
      if (!alive()) return;
      anchor = bar();
      hang();
      draw();
    },
    beat,
  };
}

module.exports = { createMeeting, clock, windowOptions, times, ends };
