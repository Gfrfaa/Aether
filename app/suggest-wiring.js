const {
  WARNINGS,
  createSuggester,
  callFact,
  dailyLimit,
  digest,
  gameFact,
  hold,
} = require("./suggest");
const { quietNow } = require("./schedule");
const { kindWords } = require("./stored-data");

// Offers (Phase 9, DECISIONS D80, D81) between app/suggest.js and main.js: the
// words of the line and the card, which of them is on screen, the first
// question, the Offers page, and the facts that hold an offer back. main.js
// passes in what it owns; this file starts nothing of its own but reg.exe
// through main's `execFile`, with a constant argv and no shell, to tell whether
// a game is in front (Windows' own list) and whether a microphone or camera is
// in use (Q15).
//
// The bar's own "offer" message is the only way in: an act and an offer's id.
// "Do it" hands main.js a kind and a stored id; main.js then does what the
// button that is there already does (Carry on, Run), with every review it
// always has. Only the yes to the first question switches offers on. Nothing
// here approves, schedules or saves anything.

// The line never holds the person's own words or a name (PROACT-8). `title` is
// the card's, where it isn't the same.
const sentences = {
  // What a yes covers. A new kind of offer has to be named here.
  hello: {
    line: "Want a hand now and then?",
    body: [
      "Aether can offer a next step by itself, like carrying on a task you paused or running your usual steps.",
      "At most 10 a day. Never in a game, full screen or a call. Nothing happens until you click, and it is all made on this PC.",
    ],
    accept: "Yes, please",
    no: "No thanks",
  },
  repeat: {
    line: "Save these steps for next time?",
    body: [
      "Show Aether once how you do it. After that one line does all of it.",
    ],
    why: "Why: Aether did the same {steps} steps {count} times in 30 days.",
    accept: "Show how",
  },
  resume: {
    line: "Carry on the task you paused?",
    body: ["Aether looks at the screen again before it goes on."],
    why: "Why: it has been paused for {hours} h and can still be carried on.",
    accept: "Carry on",
  },
  usual: {
    line: "Time for your usual steps?",
    title: "Run {name} now?",
    body: ["Each step still asks you first."],
    why: "Why: it ran around this time on {days} days.",
    accept: "Run it",
  },
};
// Why the last one was held, on the Offers page.
const reasons = {
  unknown: "Aether couldn’t check what you were doing",
  busy: "Aether was working",
  open: "the bar was open, or Aether was hidden",
  typing: "you were typing or using the mouse",
  away: "you were away",
  pointer: "the pointer was where the line opens",
  excluded: "an app that Aether leaves alone was in front",
  quiet: "it was in your quiet hours",
  "full-screen": "an app filled the screen",
  mode: "a mode or the low-resource setting was on",
  battery: "the battery was low",
  game: "a game was in front, or Aether couldn’t tell",
  call: "the microphone or camera was in use, or Aether couldn’t tell",
};
// "left": the card went without an answer, because something else took the bar.
const choiceOf = {
  do: "accept",
  later: "later",
  never: "never",
  left: "later",
};
const offerActs = Object.freeze(["open", ...Object.keys(choiceOf)]);
// Quiet hours for offers when the person set none: 22:00 to 7:00.
const quietHours = (chosen) => [
  chosen.quietFrom ?? 22 * 60,
  chosen.quietTo ?? 7 * 60,
];
// From something that ends, or the laptop waking, until a look: the person has
// only just sat down. The first question waits longer.
const SOON = 20e3;
const HELLO_AFTER = 5 * 60e3;
// A paused task can be carried on for this long at most (checkpointHours).
const WEEK = 7 * 24 * 3600e3;
const systemRoot = (value) =>
  typeof value === "string" &&
  /^[A-Za-z]:\\[A-Za-z0-9 _.\\-]{1,200}$/.test(value)
    ? value
    : "C:\\Windows";

// `ready()`: nothing else is going on, so a card may open. `front()` opens the
// bar for it, `close()` closes the bar again. `send(view)` tells the bar what
// waits, null for nothing. `resume(id)` and `run(id)` are the person's own
// Carry on and Run. `said(id)`: their own words for that paused task.
// `setOn(value)` changes the setting and ends in switched().
function createSuggestWiring({
  store,
  tr,
  now = Date.now,
  uptime,
  settings,
  asks = () => false,
  canRun = () => false,
  canResume = () => false,
  said = () => null,
  facts,
  execFile,
  platform = process.platform,
  root = process.env.SystemRoot,
  ready = () => true,
  front = () => {},
  close = () => {},
  send = () => {},
  setOn = () => {},
  resume = () => false,
  run: runSaved = () => {},
  note = () => {},
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  // reg.exe, read-only, with nothing from the person, a screen or a model in
  // its arguments, no shell and no Aether environment.
  // At most three, one after the other, each ending within 3 seconds; stop() (quit) ends any left.
  const children = new Set();
  const run = (file, args) =>
    new Promise((resolve, reject) => {
      let child = null;
      let finished = false;
      child = execFile(
        file,
        args,
        {
          shell: false,
          windowsHide: true,
          timeout: 3000,
          maxBuffer: 256 * 1024,
          env: { SystemRoot: systemRoot(root) },
        },
        (error, stdout) => {
          finished = true;
          if (child) children.delete(child);
          return error ? reject(error) : resolve(String(stdout));
        },
      );
      if (child && !finished) children.add(child);
    });
  const windows = { run, platform, root: systemRoot(root) };
  const read = async () => {
    const chosen = settings();
    return {
      ...(await facts()),
      quiet: quietNow(now(), ...quietHours(chosen)),
      lowResource: chosen.lowResource === true,
      level: chosen.scheduleBattery,
      game: "no",
      call: "no",
    };
  };
  const suggester = createSuggester({
    store,
    now,
    on: () => settings().offers,
    asks,
    daily: () => settings().suggestDaily,
    canRun,
    canResume,
    hours: () => settings().checkpointHours ?? 24,
    // reg.exe starts only when nothing else holds the offer back. The rest is
    // read once more after it, because the person may have moved on.
    facts: async (about) => {
      const before = await read();
      if (hold(before, about)) return before;
      const { program } = before;
      const game = await gameFact({ ...windows, program });
      const call = await callFact(windows);
      const after = await read();
      return {
        ...after,
        game: after.program === program ? game : "unknown",
        call,
      };
    },
    changed: () => tell(),
    setTimer,
    clearTimer,
    ...(uptime && { uptime }),
  });

  // What of the offer is on screen: its "line", its "card" or nothing but the
  // dot. And the one whose line was shown: it is said once.
  let up = null;
  let told = null;
  let soon = null;
  // After an emergency stop, until the person opens Aether: no moment counts.
  let halted = false;

  // The first thing that waits and has words.
  const pending = () =>
    suggester.view().pending.find(({ kind }) => Object.hasOwn(sentences, kind));
  function tell(card = false) {
    const item = pending();
    up = !item ? null : card ? "card" : item.id !== told ? "line" : null;
    told = item?.id ?? null;
    if (!item) return send(null);
    const words = sentences[item.kind];
    const say = (text) => tr(text, item.values);
    const asked = card && item.kind === "resume" && said(item.ref);
    send({
      id: item.id,
      show: up,
      warn: WARNINGS.has(item.kind),
      line: say(words.line),
      title: say(words.title ?? words.line),
      body: words.body.map(say),
      ...(asked && {
        quote: asked.length > 200 ? asked.slice(0, 199) + "…" : asked,
      }),
      ...(words.why && { why: say(words.why) }),
      accept: say(words.accept),
      ...(words.no && { no: say(words.no) }),
    });
  }

  function accept({ kind, ref }) {
    if (kind === "usual") return runSaved(ref);
    if (kind === "resume") {
      if (resume(ref) !== true)
        note(tr("That task can no longer be carried on. Nothing ran."));
      return;
    }
    // A recording starts only from the person's own typed words (RECORD
    // rules, Phase 8A), so this says how instead of starting one.
    note(
      tr(
        "Type “watch how I do this” in the bar, then do it once. Aether shows the steps before anything is kept.",
      ),
    );
  }
  function switchTo(on) {
    try {
      setOn(on);
      note(
        tr(
          on
            ? "Offers are on. Settings can turn them off"
            : "Offers stay off. Settings can turn them on",
        ),
      );
    } catch {
      note(tr("Nothing changed."));
    }
    close();
  }

  // The bar's message: one act and the offer's id.
  function action(act, id) {
    if (!offerActs.includes(act) || typeof id !== "string") return;
    const item = pending();
    // The page shows one that is gone.
    if (item?.id !== id) return send(null);
    if (act === "open") {
      if (!ready()) return;
      halted = false;
      front();
      suggester.seen([id]);
      return tell(true);
    }
    const leaving = act === "later" || act === "left";
    const hello = item.kind === "hello";
    const done =
      hello && act === "left"
        ? { reason: "left" }
        : suggester.answer(id, choiceOf[act], { origin: "owner" });
    // No answer yet: the card may close, and the dot stays.
    if (["left", "early", "unseen"].includes(done.reason)) {
      if (!leaving) return;
      suggester.seen([]);
      return tell();
    }
    if (done.reason === "untrue")
      return note(tr("Not needed any more. Nothing ran"));
    if (done.reason === "full")
      return note(
        tr(
          "That Never couldn’t be kept: the list is full. Allow some again in Settings, Permissions, Offers.",
        ),
      );
    if (done.reason === "store")
      return note(
        tr("That couldn’t be kept, so the offer may come back. Nothing ran."),
      );
    if (!done.ok || act === "left") return;
    if (hello) return switchTo(act === "do");
    if (act === "do") return accept(done.handoff);
    if (act === "never") note(tr("Okay. Not offered again"));
    close();
  }

  // The line or the card is over because something else comes: the bar opens for
  // the person, or it lost the keyboard. True when one was up.
  function left() {
    const was = up;
    if (was === "card") action("left", told);
    else if (was) tell();
    return !!was;
  }

  // A moment to look, a little later. One at a time, and none while offers are
  // off and the question is answered.
  function moment(event) {
    if (soon || halted || !suggester.active()) return;
    soon = setTimer(
      () => {
        soon = null;
        void poke(event);
      },
      suggester.enabled() ? SOON : HELLO_AFTER,
    );
    soon?.unref?.();
  }
  const poke = (event) =>
    suggester.poke(event).catch(() => ({ reason: "failed" }));
  function begin() {
    halted = false;
    suggester.start();
    moment("start");
  }
  function forget() {
    if (soon) clearTimer(soon);
    soon = null;
    suggester.forget();
  }
  function stop() {
    forget();
    suggester.stop();
    for (const child of children) child.kill?.();
    children.clear();
  }

  // What a Never is about, as far as Aether can still tell: the store keeps a code.
  function named({ kind, about }) {
    if (kind === "resume") return tr("One paused task");
    const steps =
      kind === "usual" &&
      store.list("procedures").find((p) => digest("usual", p.id) === about);
    return steps ? tr("Run {name}", { name: steps.name }) : tr(kindWords[kind]);
  }
  // Everything the person said Never to. One about a paused task is in the
  // history, for as long as such a task can be carried on.
  const nevers = () =>
    [
      ...store.list("offersOff"),
      ...store
        .list("suggestions")
        .filter(
          (r) =>
            r.kind === "resume" &&
            r.outcome === "never" &&
            now() - r.createdAt < WEEK,
        ),
    ].sort((a, b) => b.createdAt - a.createdAt);
  // The Offers page: what it shows, and Allow again for one Never.
  function page(act, id) {
    if (act === "again" && nevers().some((r) => r.id === id))
      for (const list of ["offersOff", "suggestions"]) store.remove(list, id);
    const { held } = suggester.view();
    const midnight = new Date(now()).setHours(0, 0, 0, 0);
    return {
      ok: true,
      today: store
        .list("suggestions")
        .filter((r) => r.outcome === "shown" && r.createdAt >= midnight).length,
      most: dailyLimit(settings().suggestDaily),
      held: held && {
        at: held.at,
        why: tr(reasons[held.reason] ?? reasons.unknown),
      },
      never: nevers().map((r) => ({
        id: r.id,
        title: named(r),
        at: r.createdAt,
      })),
      lost: store.aside(),
    };
  }

  return {
    action,
    left,
    moment,
    begin,
    poke,
    page,
    stop,
    // Hide Aether: nothing stays offered.
    forget,
    // The emergency stop: the same, and then it is quiet. What it stopped and
    // the orb coming to rest are no moments, and the hourly look begins again.
    halt() {
      forget();
      suggester.stop();
      suggester.start();
      halted = true;
    },
    // The person opened Aether. True when the line or the card was up.
    opened() {
      halted = false;
      return left();
    },
    // The setting changed, by the question or the switch in Settings.
    switched(on) {
      stop();
      if (on === true) begin();
    },
    // The orb came to rest.
    rested() {
      left();
      moment("rest");
    },
    up: () => up,
    // From the tray menu, as a click on the dot.
    open: () => action("open", pending()?.id),
    waits: () => !!pending(),
    // The bar's page loaded again, or the history was deleted.
    loaded: () => void (told && tell()),
  };
}

module.exports = { createSuggestWiring, offerActs, quietHours };
