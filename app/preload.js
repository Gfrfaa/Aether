const { contextBridge, ipcRenderer: ipc } = require("electron");

// The interface state (app/ui-state.js `present()`), as the main process sends
// it on "state". Receive only: the bar has no way to send a state, an approval
// or anything else back on it. A sandboxed preload can't load app/ui-state.js,
// so the shape is spelt out here and test/state-channel.test.js keeps the two
// in step. Anything else is dropped before the page sees it, and the page gets
// a fresh copy, never the event.
const presentation = [
  "idle",
  "listening",
  "thinking",
  "executing",
  "speaking",
  "awaitingApproval",
  "completed",
  "error",
  "paused",
  "recording",
  "recordingPaused",
];
const recoveryIds = [
  "retry",
  "carryOn",
  "listen",
  "microphone",
  "dismiss",
  "openSettings",
];
const stopsAlways = [
  "listening",
  "thinking",
  "executing",
  "speaking",
  "awaitingApproval",
  "recording",
  "recordingPaused",
];
const keys = ["state", "text", "title", "progress", "canStop", "recovery"];
// A reply can be long; this only bounds it.
const maxText = 64 * 1024;
const short = (value) => typeof value === "string" && value.length <= maxText;
function presentState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const names = Object.keys(value);
  if (!names.every((name) => keys.includes(name) || name === "heard"))
    return null;
  const { state, text, title, progress, canStop, recovery, heard } = value;
  if (typeof state !== "string" || !presentation.includes(state)) return null;
  if (!short(text) || (title !== undefined && !short(title))) return null;
  if (typeof canStop !== "boolean" || typeof heard !== "boolean") return null;
  if (stopsAlways.includes(state) && !canStop) return null;
  if (
    !Array.isArray(recovery) ||
    recovery.length > recoveryIds.length ||
    !recovery.every((id) => recoveryIds.includes(id))
  )
    return null;
  let steps = null;
  if (progress !== null) {
    if (
      !["executing", "awaitingApproval"].includes(state) ||
      !progress ||
      typeof progress !== "object" ||
      Array.isArray(progress) ||
      !Number.isSafeInteger(progress.step) ||
      progress.step < 1 ||
      // No total: the steps are counted, and the end isn't known.
      (progress.of !== null &&
        (!Number.isSafeInteger(progress.of) || progress.step > progress.of))
    )
      return null;
    steps = { step: progress.step, of: progress.of };
  }
  return {
    state,
    text,
    ...(title !== undefined ? { title } : {}),
    progress: steps,
    canStop,
    recovery: [...recovery],
    heard,
  };
}

// What to say aloud (app/speak.js), on "say". Receive only: text up to 1000
// characters and the request number the bar reports back with. A fresh copy,
// never the event. Anything else is dropped.
const maxSay = 1000;
function sayShape(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const names = Object.keys(value);
  if (names.length !== 2 || !names.includes("id") || !names.includes("text"))
    return null;
  const { id, text } = value;
  if (!Number.isSafeInteger(id) || id < 1) return null;
  if (typeof text !== "string" || !text.trim() || text.length > maxSay)
    return null;
  return { id, text };
}
// The strip of screen behind the open bar (app/behind-page.js), on "behind".
// Receive only: 4 bytes a pixel, or null for the solid look. What it returns
// asks for the picture once more and carries nothing.
const maxSide = 8192;
function stripShape(value) {
  if (value === null) return true;
  const { width, height, data } = value ?? {};
  const side = (n) => Number.isSafeInteger(n) && n > 0 && n <= maxSide;
  return (
    side(width) &&
    side(height) &&
    data instanceof Uint8Array &&
    data.length === width * height * 4
  );
}
// The bar's report that speech began, ended or was interrupted by the person
// speaking over it, on "spoke": only a request number and one of three words.
// "interrupted" may add how many milliseconds it took to notice (0 to 10,000),
// for the local trace. No text, no setting, no approval.
const spokeWords = ["started", "ended", "interrupted"];
function spokeShape(args) {
  if (args.length !== 2 && args.length !== 3) return false;
  const [id, what, after] = args;
  if (args.length === 3 && (what !== "interrupted" || !noticeTime(after)))
    return false;
  return Number.isSafeInteger(id) && id > 0 && spokeWords.includes(what);
}
function noticeTime(value) {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0 &&
    value <= 10000
  );
}

// The task sheet's acts, its schedule rows' (Phase 7D) and the learned
// preview's and procedures' (Phase 8C). main.js keeps
// the same list and checks again.
const taskActs = [
  "list",
  "stop",
  "cancel",
  "pause",
  "resume",
  "up",
  "down",
  "schedule",
  "decline",
  "sched-pause",
  "sched-resume",
  "sched-delete",
  "sched-run",
  "learn-discard",
  "proc-delete",
  // Learned procedures (8C second part, 8D): run, blanks, editor, dry run,
  // versions. Each names a procedure, a run, an edit or a version.
  "proc-run",
  "proc-go",
  "run-cancel",
  "proc-edit",
  "edit-save",
  "edit-cancel",
  "proc-try",
  "try-close",
  "proc-versions",
  "proc-restore",
  // The Device sheet (DM4) and playbooks (DM6): "all", "on", "off", "last"
  // or a playbook's id.
  "dev-open",
  "dev-live",
  "dev-close",
  "dev-undo",
  "play-show",
  "play-hide",
  "play-run",
  "play-delete",
];

contextBridge.exposeInMainWorld("sky", {
  on: (name, fn) => {
    if (["ui", "mark", "clear"].includes(name))
      ipc.on(name, (_, ...args) => fn(...args));
    if (name === "say")
      ipc.on("say", (_, value) => {
        const checked = sayShape(value);
        if (checked) fn(checked);
      });
    if (name === "behind") {
      ipc.on("behind", (_, value, id) => {
        if (!stripShape(value)) return;
        try {
          fn(value);
          // Two frames later the page was drawn without the picture. Only this
          // file can say so, never the page.
          if (value === null && Number.isSafeInteger(id))
            requestAnimationFrame(() =>
              requestAnimationFrame(() => ipc.send("glass-cleared", id)),
            );
        } finally {
          // The page got its own copy.
          value?.data.fill(0);
        }
      });
      return () => ipc.send("glass-again");
    }
    if (name === "state")
      ipc.on("state", (_, value) => {
        const checked = presentState(value);
        if (checked) fn(checked);
      });
  },
  send: (name, ...args) => {
    if (name === "spoke") {
      if (spokeShape(args)) ipc.send("spoke", ...args);
      return;
    }
    // "Read it back": Send with the person's own words, or Cancel. main.js
    // checks again, and nothing here can approve anything.
    if (name === "readback") {
      const [act, text] = args;
      if (
        (act === "send" &&
          args.length === 2 &&
          typeof text === "string" &&
          text.length <= 4000) ||
        (act === "cancel" && args.length === 1)
      )
        ipc.send("readback", ...args);
      return;
    }
    // The task sheet's buttons (Phase 7A): one act and a task id, nothing
    // else. main.js checks them again.
    if (name === "task") {
      const [act, id] = args;
      if (
        args.length === 2 &&
        taskActs.includes(act) &&
        typeof id === "string" &&
        id.length <= 64
      )
        ipc.send("task", act, id);
      return;
    }
    // The offer that waits (Phase 9): one act and its id. The page asks only
    // for a real click or key press, and main.js checks both again.
    if (name === "offer") {
      const [act, id] = args;
      if (
        args.length === 2 &&
        ["open", "do", "later", "never", "left"].includes(act) &&
        typeof id === "string" &&
        id.length <= 64
      )
        ipc.send("offer", act, id);
      return;
    }
    // The procedure editor's step buttons (8C): one act and a step's place.
    if (name === "procedure") {
      const [act, index] = args;
      if (
        args.length === 2 &&
        ["step-up", "step-down", "step-remove", "step-ask"].includes(act) &&
        Number.isInteger(index) &&
        index >= 0 &&
        index < 40
      )
        ipc.send("procedure", act, index);
      return;
    }
    // The gear asks for the Settings window: a page name, nothing else.
    if (name === "settings:open") {
      const [page = "main"] = args;
      if (args.length <= 1 && typeof page === "string" && page.length <= 32)
        ipc.send("settings:open", page);
      return;
    }
    // Global Escape needs to know if a draft is open, never what's in it.
    if (name === "editing") {
      if (args.length === 1 && typeof args[0] === "boolean")
        ipc.send("editing", args[0]);
      return;
    }
    // The orb (app/orb.js): a click that opens the bar, the word alone, and
    // whether something keeps the bar open.
    if (name === "open") {
      ipc.send("open");
      return;
    }
    // The chat button: the words in the field move over. main.js opens the
    // window and sends nothing to anybody.
    if (name === "chat:open") {
      const [text] = args;
      if (args.length === 1 && typeof text === "string")
        ipc.send("chat:open", text);
      return;
    }
    if (name === "held") {
      const [held, live] = args;
      if (
        args.length === 2 &&
        typeof held === "boolean" &&
        typeof live === "boolean"
      )
        ipc.send("held", held, live);
      return;
    }
    // Push-to-talk's release (app/talk.js): the word alone, nothing with it.
    if (name === "talk") {
      ipc.send("talk");
      return;
    }
    if (
      [
        "resize",
        "stop",
        "hide",
        "result",
        "audio",
        "command",
        "next",
        "warm",
      ].includes(name)
    )
      ipc.send(name, ...args);
  },
  invoke: (name, ...args) => {
    if (
      [
        "voice",
        "settings",
        "set",
        "connect",
        "models",
        "permissions",
        "testAccess",
        "shortcut",
        "startAtLogin",
        "checkUpdates",
        "openLink",
        "openSetup",
        "intelligence",
        "connectClaude",
        "disconnectClaude",
        "cancelClaudeLogin",
        "setupItems",
        "openMeeting",
      ].includes(name)
    )
      return ipc.invoke(name, ...args);
  },
});
