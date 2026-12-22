const { createSuggester, callFact, gameFact, hold } = require("./suggest");
const { quietNow } = require("./schedule");

// Offers (Phase 9, DECISIONS D80) between app/suggest.js and main.js: the
// task list's words and buttons, and the facts that hold an offer back.
// main.js passes in what it owns; this file starts nothing of its own but
// reg.exe through main's `execFile`, with a constant argv and no shell, to
// tell whether a game is in front (Windows' own list) and whether a
// microphone or camera is in use (Q15).
//
// The task list's buttons are the only way in: "sug-do", "sug-later" and
// "sug-never" with an offer's id. main.js receives them only from the bar's
// own "task" message. "Do it" hands main.js a kind and a stored id; main.js
// then starts it as the person's own request (a Carry on), with every review
// it always has, or says how to do it (a recording starts only from the
// person's own typed words). Nothing here switches offers on, approves,
// schedules or saves anything.

const sentences = {
  repeat: {
    text: "You’ve done the same {steps} steps {count} times. Show Aether once and keep them as a procedure?",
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
};
const choiceOf = {
  "sug-do": "accept",
  "sug-later": "later",
  "sug-never": "never",
};
const suggestActs = Object.freeze(["sug-do", "sug-later", "sug-never"]);
// Quiet hours for offers when the person set none: 22:00 to 7:00.
const QUIET_FROM = 22 * 60;
const QUIET_TO = 7 * 60;
const systemRoot = (value) =>
  typeof value === "string" &&
  /^[A-Za-z]:\\[A-Za-z0-9 _.\\-]{1,200}$/.test(value)
    ? value
    : "C:\\Windows";

function createSuggestWiring({
  store,
  tr,
  now = Date.now,
  uptime,
  settings,
  canRun = () => false,
  facts,
  execFile,
  platform = process.platform,
  root = process.env.SystemRoot,
  refresh = () => {},
  resume = () => false,
  note = () => {},
  setTimer,
  clearTimer,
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
      quiet: quietNow(
        now(),
        chosen.quietFrom ?? QUIET_FROM,
        chosen.quietTo ?? QUIET_TO,
      ),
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
    daily: () => settings().suggestDaily,
    canRun,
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
    changed: () => refresh(false),
    ...(uptime && { uptime }),
    ...(setTimer && { setTimer }),
    ...(clearTimer && { clearTimer }),
  });

  const view = () => ({
    suggest: {
      pending: suggester
        .view()
        .pending.filter((p) => Object.hasOwn(sentences, p.kind))
        .map((p) => ({
          id: p.id,
          text: tr(sentences[p.kind].text, p.values),
          why: tr(sentences[p.kind].why, p.values),
          accept: tr(sentences[p.kind].accept),
        })),
    },
  });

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
          "Type “watch how I do this” in the bar, then do it once. Aether shows the steps before anything is kept.",
        ),
      );
    // "usual": a learned procedure runs only from the person's own typed
    // "run <name>" or their click on Run (Phase 8D), never from here.
    note(
      tr("Type “run {name}” in the bar, or press Run beside it. Nothing ran.", {
        name: handoff.name,
      }),
    );
  }

  // One button of the task list, with the offer's id.
  function action(act, id) {
    if (!suggestActs.includes(act) || typeof id !== "string") return;
    const done = suggester.answer(id, choiceOf[act], { origin: "owner" });
    if (done.reason === "untrue")
      return note(tr("Not needed any more. Nothing ran."));
    if (done.reason === "full")
      return note(
        tr(
          "That Never couldn’t be kept: the list is full. Delete some in Settings, Stored data, “Never offered again”.",
        ),
      );
    if (done.reason === "store")
      return note(
        tr("That couldn’t be kept, so the offer may come back. Nothing ran."),
      );
    // Showing it again would start the half second again.
    if (done.reason === "early") return;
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
    forget: () => suggester.forget(),
    enabled: () => suggester.enabled(),
  };
}

module.exports = { createSuggestWiring, suggestActs };
