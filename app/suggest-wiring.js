const {
  createSuggester,
  callFact,
  kindsOn,
  KINDS,
  NEEDS_RUNNER,
  dailyLimit,
} = require("./suggest");

// Proactive suggestions (Phase 9) between app/suggest.js and main.js: the
// task list's words, its buttons, the facts that hold a suggestion back and
// the toast. main.js passes in what it owns; this file starts nothing of its
// own but reg.exe through main's `execFile`, with a constant argv and no
// shell, to tell whether a microphone or camera is in use (Q15).
//
// The task list's buttons are the only way in: "sug-on" and "sug-off" with a
// kind, "sug-do", "sug-later" and "sug-never" with a suggestion's id, and
// "sug-choose" to show the switches. main.js receives them only from the
// bar's own "task" message. "Do it" hands main.js a kind and a stored id;
// main.js then starts it as the person's own request (a Carry on), with
// every review it always has, or says how to do it (a recording starts only
// from the person's own typed words). Nothing here approves,
// schedules or saves anything.

const sentences = {
  repeat: {
    text: "You’ve done the same {steps} steps {count} times. Show SkyFall once and keep them as a procedure?",
    why: "Why: your task history has them {count} times in the last 30 days.",
    accept: "Show how",
  },
  resume: {
    text: "Carry on the task you paused?",
    why: "Why: it has been paused for {hours} h and can still be carried on.",
    accept: "Carry on",
  },
  usual: {
    text: "You usually run {name} about now. Run it?",
    why: "Why: it ran around this time on {days} different days.",
    accept: "Run it",
  },
  simpler: {
    text: "{name} does these same steps. Use it next time?",
    why: "Why: your last task did the same {steps} steps as {name}.",
    accept: "Got it",
  },
};
const kindNames = {
  repeat: "Repeated steps",
  resume: "Paused tasks",
  usual: "Usual times",
  simpler: "A simpler way",
};
const outcomeNames = {
  accepted: "You chose it",
  snoozed: "Not now",
  never: "Never again",
  dismissed: "Dismissed",
};
const choiceOf = {
  "sug-do": "accept",
  "sug-later": "later",
  "sug-never": "never",
};
const suggestActs = Object.freeze([
  "sug-do",
  "sug-later",
  "sug-never",
  "sug-on",
  "sug-off",
  "sug-choose",
]);
const systemRoot = (value) =>
  typeof value === "string" &&
  /^[A-Za-z]:\\[A-Za-z0-9 _.\\-]{1,200}$/.test(value)
    ? value
    : "C:\\Windows";

function createSuggestWiring({
  store,
  tr,
  now = Date.now,
  settings,
  setKinds,
  canRun = () => false,
  facts,
  execFile,
  platform = process.platform,
  root = process.env.SystemRoot,
  toast = () => {},
  refresh = () => {},
  resume = () => false,
  note = () => {},
  setTimer,
  clearTimer,
}) {
  let choosing = false;
  // reg.exe, read-only, with nothing from the person, a screen or a model in
  // its arguments, no shell and no SkyFall environment.
  // At most two, each ending within 3 seconds; stop() (quit) ends any left.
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
  const suggester = createSuggester({
    store,
    now,
    kinds: () => settings().suggestKinds,
    daily: () => settings().suggestDaily,
    canRun,
    hours: () => settings().checkpointHours ?? 24,
    facts: async () => ({
      ...(await facts()),
      call: await callFact({ run, platform, root: systemRoot(root) }),
    }),
    // Generic on purpose: Windows keeps toasts in its notification centre.
    notify: () => toast(tr("SkyFall has a suggestion. Open Tasks to see it.")),
    changed: () => refresh(false),
    ...(setTimer && { setTimer }),
    ...(clearTimer && { clearTimer }),
  });

  const fill = (template, values) => tr(template, values);
  function view() {
    const seen = suggester.view();
    const runner = canRun() === true;
    const on = kindsOn(settings().suggestKinds, { canRun: runner });
    return {
      suggest: {
        choosing,
        on: on.length,
        daily: dailyLimit(settings().suggestDaily),
        pending: seen.pending.map((p) => ({
          id: p.id,
          text: fill(sentences[p.kind].text, p.values),
          why: fill(sentences[p.kind].why, p.values),
          accept: tr(sentences[p.kind].accept),
        })),
        kinds: seen.kinds.map((k) => ({
          kind: k.kind,
          label: tr(kindNames[k.kind]),
          on: k.on,
          available: k.available,
          detail: !k.available
            ? tr("Comes when SkyFall can run learned procedures")
            : k.on
              ? tr("On")
              : tr("Off"),
        })),
        history: seen.history.map((h) => ({
          label: tr(kindNames[h.kind]),
          detail: tr(outcomeNames[h.outcome]),
          at: h.at,
        })),
      },
    };
  }

  function accept(handoff) {
    if (handoff.kind === "resume") {
      if (resume(handoff.ref) !== true)
        note(tr("That task can no longer be carried on. Nothing ran."));
      return;
    }
    // A recording starts only from the person's own typed words (RECORD
    // rules, Phase 8A), so this says how instead of starting one.
    if (handoff.kind === "repeat")
      return note(
        tr(
          "Type “watch how I do this” in the bar, then do it once. SkyFall shows the steps before anything is kept.",
        ),
      );
    if (handoff.kind === "simpler")
      return note(
        tr("Next time, ask SkyFall to run {name}.", { name: handoff.name }),
      );
    // "usual": a learned procedure runs only from the person's own typed
    // "run <name>" or their click on Run (Phase 8D), never from here.
    note(
      tr("Type “run {name}” in the bar, or press Run beside it. Nothing ran.", {
        name: handoff.name,
      }),
    );
  }

  // One button of the task list. `id` is a kind for the switches and a
  // suggestion's id for the rest.
  function action(act, id) {
    if (!suggestActs.includes(act) || typeof id !== "string") return;
    if (act === "sug-choose") {
      choosing = !choosing;
      return refresh(true);
    }
    if (act === "sug-on" || act === "sug-off") {
      if (!KINDS.includes(id)) return;
      const runner = canRun() === true;
      if (act === "sug-on" && NEEDS_RUNNER.has(id) && !runner) return;
      const current = kindsOn(settings().suggestKinds, { canRun: true });
      const next =
        act === "sug-on"
          ? KINDS.filter((k) => k === id || current.includes(k))
          : current.filter((k) => k !== id);
      setKinds(next);
      if (!kindsOn(next, { canRun: runner }).length) suggester.forget();
      refresh(true);
      if (act === "sug-on") void suggester.poke("switch").catch(() => {});
      return;
    }
    const done = suggester.answer(id, choiceOf[act], { origin: "owner" });
    // Not seen yet (it arrived while the list was open): show it again.
    if (!done.ok) return refresh(true);
    if (done.handoff) accept(done.handoff);
    refresh(false);
  }

  return {
    acts: suggestActs,
    view,
    action,
    // main.js: the list with these suggestions reached the bar, opened.
    seen: (shown) =>
      suggester.seen((shown?.suggest?.pending ?? []).map((p) => p.id)),
    poke: (event) => suggester.poke(event).catch(() => ({ reason: "failed" })),
    start: () => suggester.start(),
    stop: () => {
      suggester.stop();
      for (const child of children) child.kill?.();
      children.clear();
    },
    forget: () => {
      choosing = false;
      suggester.forget();
    },
    enabled: () => suggester.enabled(),
  };
}

module.exports = { createSuggestWiring, suggestActs, sentences, kindNames };
