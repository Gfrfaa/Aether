const {
  SHORT_GAP,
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
const { createSources, clock } = require("./offer-sources");

// Offers (Phase 9, DECISIONS D80 to D83) between app/suggest.js and main.js: the
// words of the line and the card, which of them is on screen, the first
// question, the Offers page, and the facts that hold an offer back. What there
// is to offer comes from the store, app/offer-sources.js and app/habits.js.
// main.js passes in what it owns; this file starts nothing of its own but reg.exe
// through main's `execFile`, with a constant argv and no shell, to tell whether
// a game is in front (Windows' own list) and whether a microphone or camera is
// in use (Q15).
//
// The bar's own "offer" message is the only way in: an act and an offer's id.
// "Do it" hands main.js a kind and a stored id; main.js then does what the
// button that is there already does (Carry on, Run, Run now, Try again), with
// every review it always has. Only the yes to the first question switches offers
// on. Nothing here approves or schedules anything. The one thing it saves is a
// habit, after the person's yes to its words.

// The line never holds the person's own words or a name (PROACT-8). `title` is
// the card's, where it isn't the same. A function gets the offer's values.
const sentences = {
  // What a yes covers. A new kind of offer has to be named here.
  hello: {
    line: "Want a hand now and then?",
    body: [
      "Aether can offer things by itself: a short brief in the morning, a next step after a pause, a failed check or Claude’s limit, a warning about a low battery or a full drive, and what you often do or ask.",
      "At most 10 a day, never in a game, full screen or a call. Nothing happens until you click.",
    ],
    why: "To notice what you often ask, it keeps the times and a secret code for each request, not your words. All on this PC.",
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
  battery: ({ saving }) => ({
    line: saving
      ? "Battery is at {percent}%. Plug in soon"
      : "Battery is at {percent}%. Save some?",
    body: saving
      ? []
      : ["Opens the Windows page with the Energy saver switch."],
    why: saving
      ? "Why: the laptop runs on battery, and Energy saver is on already."
      : "Why: the laptop runs on battery and is at {percent}%.",
    ...(saving ? { later: "OK" } : { accept: "Open Energy saver" }),
  }),
  disk: {
    line: "Drive {drive} is almost full. Make room?",
    body: [
      "Clears temporary files and empties the Recycle Bin. You see the whole list first. What is in the bin is then gone for good.",
    ],
    why: "Why: only {free} GB of {total} GB is free.",
    accept: "Free up space",
  },
  missed: {
    line: "A planned check needs you",
    title: "Run the {name} now?",
    body: ["{body}"],
    why: "{why}",
    accept: "Run it now",
  },
  back: {
    line: "Claude is back. Try that again?",
    body: [],
    why: "Why: you reached your Claude limit {when}, and it should be over now.",
    accept: "Try again",
  },
  brief: ({ claude }) => ({
    line: "{title}",
    body: [],
    why: "Why: once a day, when there is something to tell.",
    later: "Close",
    accept: claude ? "Plan my day" : "Show tasks",
  }),
  spot: {
    line: "Offer this around {time}?",
    body: [
      "Aether then keeps these words on this PC and offers them around {time}, {days}. It never does it by itself.",
    ],
    why: "Why: you asked this on 3 days, at {first}, {second} and {third}.",
    accept: "Yes, offer it",
  },
  habit: {
    line: "It’s about {time}. The usual?",
    body: [],
    why: "Why: you asked Aether to offer this around {time}.",
    accept: "Do it",
  },
};
const isHabit = (kind) => kind === "habit" || kind === "spot";
const dayWords = {
  week: "Monday to Friday",
  weekend: "Saturday and Sunday",
  all: "every day",
};
// Offered this often without one yes, a habit goes. Asked about a new one, two
// refusals are enough.
const HABIT_TRIES = 5;
const SPOT_TRIES = 2;
const HOUR = 3600e3;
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
// waits, null for nothing. `setOn(value)` changes the setting and ends in
// switched().
//
// What a yes does is the person's own press of a button that is there already:
// `resume(id)` Carry on, `run(id)` Run beside a saved procedure, `runCheck(id)`
// Run now, `again()` Try again, `saver()` the Windows page, `freeUp()` the
// playbook, `plan(text)` words in the chat's box, `tasks()` the task list and
// `request(words, { heard })` what they asked. `said(id)`: their own words for
// that paused task; `lastAsked()` for the request that met Claude's limit.
//
// `power`, `disk`, `drive`, `checks`, `checkName` and `claude` are for
// app/offer-sources.js, `habits` is app/habits.js. `watchPower(changed)`: tells
// when Windows says so, and returns how to end it.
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
  lastAsked = () => null,
  power,
  disk,
  drive,
  checks,
  checkName,
  claude,
  habits,
  watchPower = () => null,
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
  runCheck = () => {},
  again = () => false,
  saver = () => {},
  freeUp = () => {},
  plan = () => {},
  tasks = () => {},
  request = () => {},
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
  const hours = () => settings().checkpointHours ?? 24;
  const sources = createSources({
    now,
    tr,
    power,
    disk,
    drive,
    checks,
    name: checkName,
    claude,
    quiet: () => quietHours(settings()),
    paused: () =>
      store
        .list("tasks")
        .filter((task) => task.status === "paused" && canResume(task.id))
        .map((task) => task.pausedAt + hours() * HOUR),
  });
  const time = (at) => {
    const d = new Date(at);
    return clock(d.getHours() * 60 + d.getMinutes());
  };
  // A habit's own code names it, so one Never is for both.
  const habitual = () => [
    ...habits.due().map(({ about, minute, since, until }) => ({
      kind: "habit",
      about,
      ref: about,
      since,
      until,
      values: { time: clock(minute) },
    })),
    ...habits.spotted().map(({ about, minute, days, times, until }) => ({
      kind: "spot",
      about,
      ref: about,
      until,
      values: {
        time: clock(minute),
        days: tr(dayWords[days]),
        first: time(times[0]),
        second: time(times[1]),
        third: time(times[2]),
      },
    })),
  ];
  // Planned checks that need the person and that nobody told about yet: since
  // when, and the notification for it. And when one was told that way.
  const untold = new Map();
  const notified = new Map();
  // An hour before a habit's time the brief waits, or the habit would take its
  // place unread.
  const others = (fresh) => {
    const next = habits?.next();
    const soon = next != null && next - now() <= HOUR;
    return [
      ...sources
        .list(fresh)
        .filter(
          ({ kind, about, since }) =>
            kind !== "missed" || !(notified.get(about) >= since),
        )
        .map((each) =>
          soon && each.kind === "brief" ? { ...each, later: true } : each,
        ),
      ...(habits ? habitual() : []),
    ];
  };
  const suggester = createSuggester({
    store,
    now,
    on: () => settings().offers,
    asks,
    daily: () => settings().suggestDaily,
    canRun,
    canResume,
    hours,
    others,
    looked: (again) => again || notify(),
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
  // The one timer for a time that is known: a habit's, or the end of Claude's
  // limit. And how to stop hearing about the battery.
  let known = null;
  let unwatch = null;
  // After an emergency stop, until the person opens Aether: no moment counts.
  let halted = false;

  // The first thing that waits and has words.
  const pending = () =>
    suggester.view().pending.find(({ kind }) => Object.hasOwn(sentences, kind));
  // What the person asked themselves, for the card only.
  function ownWords({ kind, ref }) {
    if (kind === "resume") return said(ref);
    if (kind === "back") return lastAsked();
    return isHabit(kind) ? habits.words(ref)?.words : null;
  }
  function tell(card = false) {
    const item = pending();
    up = !item ? null : card ? "card" : item.id !== told ? "line" : null;
    told = item?.id ?? null;
    if (!item) return send(null);
    const entry = sentences[item.kind];
    const words = typeof entry === "function" ? entry(item.values) : entry;
    const say = (text) => tr(text, item.values);
    const asked = card && ownWords(item);
    send({
      id: item.id,
      show: up,
      warn: WARNINGS.has(item.kind),
      line: say(words.line),
      title: say(words.title ?? words.line),
      body: words.body.map(say),
      ...(item.values.rows && { rows: item.values.rows }),
      ...(asked && {
        quote: asked.length > 200 ? asked.slice(0, 199) + "…" : asked,
      }),
      ...(words.why && { why: say(words.why) }),
      ...(words.accept && { accept: say(words.accept) }),
      ...(words.later && { later: say(words.later) }),
      ...(words.no && { no: say(words.no) }),
    });
  }

  // A check that no offer tells about comes as Windows' notification (SCHED-8):
  // its offer rests, has a Never or no room today, or it was held to the end.
  function notify() {
    for (const [about, { at, say }] of untold) {
      untold.delete(about);
      const offered = store
        .list("suggestions")
        .some(
          (r) =>
            r.about === about && r.outcome === "shown" && r.createdAt >= at,
        );
      if (!offered && say() === true) notified.set(about, now());
    }
  }
  // Asked about and refused twice: not a habit the person wants.
  const refused = (about) =>
    store
      .list("suggestions")
      .filter(
        (r) =>
          r.about === about && r.kind === "spot" && r.outcome === "snoozed",
      ).length >= SPOT_TRIES;

  const over = () => note(tr("Not needed any more. Nothing ran"));
  function accept({ kind, ref, values }) {
    if (kind === "usual") return runSaved(ref);
    if (kind === "resume") {
      if (resume(ref) !== true)
        note(tr("That task can no longer be carried on. Nothing ran."));
      return;
    }
    if (kind === "battery") return saver();
    if (kind === "disk") return freeUp();
    if (kind === "missed") return runCheck(ref);
    if (kind === "back") return again() === true ? undefined : over();
    if (kind === "brief") {
      if (!values.claude) return tasks();
      plan(values.plan);
      return close();
    }
    if (kind === "habit") {
      const own = habits.words(ref);
      return own ? request(own.words, { heard: own.heard }) : over();
    }
    if (kind === "spot") {
      if (!habits.keep(ref))
        return note(tr("That couldn’t be kept. Nothing changed."));
      arm();
      note(tr("Okay. Offered around {time}", values));
      return close();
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
      return pending() ? tell(true) : over();
    }
    const leaving = act === "later" || act === "left";
    const hello = item.kind === "hello";
    const done =
      hello && act === "left"
        ? { reason: "left" }
        : suggester.answer(id, choiceOf[act], { origin: "owner" });
    // The words of a habit go with its Never, whatever became of the Never, and
    // with the second no to a new one.
    const undeleted =
      isHabit(item.kind) &&
      (act === "never" || (leaving && refused(item.ref))) &&
      !["early", "unseen"].includes(done.reason) &&
      !habits.remove(item.ref);
    // No answer yet: the card may close, and the dot stays.
    if (["left", "early", "unseen"].includes(done.reason)) {
      if (!leaving) return;
      suggester.seen([]);
      return tell();
    }
    if (done.reason === "untrue") return over();
    if (undeleted)
      return note(
        tr(
          "Its words couldn’t be deleted. Try Remove in Settings, Permissions, Offers.",
        ),
      );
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
    if (act === "do") return accept(item);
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
  async function poke(event) {
    const out = await suggester.poke(event).catch(() => ({ reason: "failed" }));
    if (habits && suggester.enabled()) giveUp();
    arm();
    return out;
  }
  // The next time that is known. A habit whose time it is, too soon after another
  // offer, gets one more look when those ten minutes are over.
  function arm() {
    if (known) clearTimer(known);
    known = null;
    if (!suggester.enabled()) return;
    const shown = store
      .list("suggestions")
      .findLast((r) => r.outcome === "shown" && r.createdAt <= now());
    const free = shown ? shown.createdAt + SHORT_GAP : 0;
    const times = [
      sources.next(),
      habits?.next(),
      habits?.due().some(({ until }) => free < until) && free,
    ].filter((at) => at > now());
    if (!times.length) return;
    known = setTimer(
      () => {
        known = null;
        void poke("time");
      },
      // A day at most: a longer one could overflow, and it is set again then.
      Math.min(...times, now() + 24 * HOUR) - now(),
    );
    known?.unref?.();
  }
  // Offered five times and never a yes: Aether forgets the habit. One that was
  // used before only rests (app/suggest.js).
  function giveUp() {
    const history = store.list("suggestions");
    for (const { id } of habits.list()) {
      const mine = history.filter(
        (r) =>
          r.about === id &&
          r.kind === "habit" &&
          r.createdAt >= habits.since(id),
      );
      if (
        !habits.used(id) &&
        !mine.some((r) => r.outcome === "accepted") &&
        mine.filter((r) => r.outcome === "shown").length >= HABIT_TRIES &&
        pending()?.ref !== id
      )
        habits.remove(id);
    }
  }
  // The charger came or went, or the battery has another percentage.
  function powerChanged() {
    if (!suggester.enabled()) return;
    suggester.renew();
    if (sources.list().some(({ kind }) => kind === "battery")) moment("power");
  }
  function begin() {
    halted = false;
    if (suggester.enabled()) unwatch ??= watchPower(powerChanged);
    // The yes went with a lost settings file. So does what was kept for it.
    else if (habits?.count()) habits.empty();
    suggester.start();
    moment("start");
  }
  function forget() {
    if (soon) clearTimer(soon);
    soon = null;
    suggester.forget();
  }
  function quiet() {
    forget();
    sources.forget();
    suggester.stop();
    if (known) clearTimer(known);
    known = null;
  }
  function stop() {
    quiet();
    unwatch?.();
    unwatch = null;
    for (const child of children) child.kill?.();
    children.clear();
  }

  // What a Never is about, as far as Aether can still tell: the store keeps a code.
  function named({ kind, about }) {
    if (kind === "resume") return tr("One paused task");
    if (isHabit(kind)) return tr("A habit");
    const check =
      kind === "missed" &&
      store.list("schedules").find((s) => digest("missed", s.id) === about);
    if (check && checkName) return checkName(check.procedure);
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
  // The Offers page: what it shows, Allow again for one Never and Remove for one
  // habit.
  function page(act, id) {
    const failed = act === "remove" && !habits?.remove(id);
    if (act === "remove") {
      suggester.renew();
      arm();
    }
    if (act === "again" && nevers().some((r) => r.id === id))
      for (const list of ["offersOff", "suggestions"]) store.remove(list, id);
    const { held } = suggester.view();
    const midnight = new Date(now()).setHours(0, 0, 0, 0);
    return {
      ok: true,
      ...(failed && { problem: tr("Couldn’t delete. Nothing changed.") }),
      habits: (suggester.enabled() ? (habits?.list() ?? []) : []).map(
        ({ id, words, minute, days }) => ({
          id,
          title: words,
          detail: tr("Around {time}, {days}", {
            time: clock(minute),
            days: tr(dayWords[days]),
          }),
        }),
      ),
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
      quiet();
      suggester.start();
      halted = true;
    },
    // The person opened Aether. True when the line or the card was up.
    opened() {
      halted = false;
      return left();
    },
    // The setting changed, by the question or the switch in Settings.
    // Off, only a habit's key stays, so that a Never still fits.
    switched(on) {
      stop();
      if (on === true) return begin();
      notify();
      if (habits && !habits.empty())
        note(
          tr(
            "The words of your habits couldn’t be deleted. Switch offers on and off again.",
          ),
        );
    },
    // One request of the person's own that ended well.
    asked(words, { at, heard }) {
      if (!habits || !suggester.enabled()) return;
      habits.note(words, {
        at,
        heard,
        never: (about) =>
          refused(about) ||
          store.list("offersOff").some((r) => r.about === about),
      });
    },
    // A planned check failed, was missed or waits. Its offer says so, and else
    // `say()`, the notification: at once when Aether is `hidden` or no offer can
    // come. True from it: Windows shows it.
    needs(id, say, hidden = false) {
      untold.set(digest("missed", id), { at: now(), say });
      if (hidden || halted || !suggester.enabled()) return notify();
      moment("schedule");
    },
    // Their request met the limit of Claude's plan.
    limited(until, still) {
      if (!suggester.enabled()) return;
      sources.limited({ until, still });
      arm();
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
    // The bar's page loaded again, or something of the history was deleted.
    loaded: () => void (told && tell()),
    // The person deleted all of a list. What waits for Claude's limit goes too.
    deleted() {
      sources.forget();
      if (told) tell();
    },
  };
}

module.exports = { createSuggestWiring, offerActs, quietHours };
