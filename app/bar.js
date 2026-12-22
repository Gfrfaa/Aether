const $ = (id) => document.getElementById(id);
const input = $("prompt");
const panel = $("bar");
const wave = new Wave($("wave"));
$("micActive").append(draw("mic"));
$("screenActive").append(draw("screen"));
$("go").append(draw("mic"));
$("stop").append(draw("stop"));
$("chat").append(draw("chat"));
$("peek").append(draw("go"));

let prefs,
  // What the bar is doing. Only the main process changes it, except for a
  // voice session that is starting here.
  mode = "idle",
  said = "",
  hint = "",
  over = false,
  voice = false,
  audioReady = false,
  busy = false,
  stream,
  context,
  audioTimer,
  doneTimer,
  recordTimer,
  recorder,
  display,
  opening,
  displayVersion = 0,
  version = 0,
  // At rest on Windows: the orb (app/orb.js). Only the main process says so.
  resting = false;
const video = document.createElement("video");
video.muted = true;

// Snapshots describe presentation only. They cannot authorize a command,
// choose a recovery action, open a stream or replace a draft or a reply.
const onWindows = () => prefs?.platform === "win32";
const activeStates = [
  "thinking",
  "executing",
  "awaitingApproval",
  "listening",
  "speaking",
  "recording",
  "recordingPaused",
];
const recoveryIds = [
  "retry",
  "dismiss",
  "listen",
  "openSettings",
  "microphone",
  "carryOn",
];
let presentation;
function validPresentation(value) {
  if (!value || typeof value !== "object") return false;
  const { state, text, title, progress, canStop, heard, recovery } = value;
  if (
    !["idle", "completed", "paused", "error", ...activeStates].includes(
      state,
    ) ||
    typeof text !== "string" ||
    (title !== undefined && typeof title !== "string") ||
    typeof canStop !== "boolean" ||
    (activeStates.includes(state) && !canStop) ||
    typeof heard !== "boolean" ||
    !Array.isArray(recovery) ||
    !recovery.every((id) => recoveryIds.includes(id))
  )
    return false;
  return (
    progress === null ||
    (["executing", "awaitingApproval"].includes(state) &&
      !!progress &&
      Number.isSafeInteger(progress.step) &&
      progress.step >= 1 &&
      (progress.of === null ||
        (Number.isSafeInteger(progress.of) && progress.step <= progress.of)))
  );
}

sky.on("state", (value) => {
  if (!validPresentation(value)) return;
  // The snapshot can arrive before the initial preferences.
  presentation = value;
  if (onWindows() && activeStates.includes(value.state))
    clearTimeout(doneTimer);
  if (onWindows()) refresh();
});

function pillState() {
  // Review and recording have dedicated lifetimes and controls.
  if (mode === "waiting") return "awaitingApproval";
  if (mode === "recording") return "executing";
  // A pause they have typed over is gone here before main knows it. Its news
  // must not take the field away again.
  if (presentation && (presentation.state !== "paused" || mode === "paused"))
    return presentation.state;
  if (mode === "working") return "thinking";
  if (mode === "done") return "completed";
  if (mode === "idle" && $("sheet").dataset.kind === "notice") return "error";
  return mode;
}

function pillLabel(state) {
  if (mode === "recording") return said;
  if (state === "awaitingApproval") return tr("Waiting for you");
  if (state === "listening")
    return (mode === "listening" && said) || tr("Listening");
  if (state === "speaking") return tr("Speaking");
  if (state === "error") return presentation?.title || presentation?.text || "";
  if (state === "thinking" || state === "executing")
    return (
      presentation?.text ||
      goesOn ||
      (mode === "working" && said) ||
      (state === "thinking" ? tr("Thinking") : tr("Working"))
    );
  if (state === "completed") return mode === "done" ? said : tr("Done");
  if (state === "paused") return presentation?.text || said || tr("Paused");
  return "";
}

function updateIndicators() {
  function indicator(id, source, label) {
    const node = $(id);
    node.hidden = !onWindows() || !source;
    if (!node.hidden) {
      node.title = label;
      node.setAttribute("aria-label", label);
    }
  }
  indicator("micActive", stream, tr("Microphone"));
  indicator("screenActive", display, tr("Looking at your screen"));
}
function paintWave() {
  panel.classList.toggle("concealed", !!document.hidden);
  if (!$("wave").hidden && !document.hidden) wave.start();
  else wave.stop();
}
document.addEventListener?.("visibilitychange", paintWave);

// The window is transparent, so it must never be larger than what is drawn.
// Grow it before the bar grows and shrink it after, or the edges are cut off.
let size = { width: 240, height: 42 },
  shrink;
const card = {
  width: 352,
  open: () => !$("sheet").hidden || !$("settings").hidden,
};
const measure = document.createElement("canvas").getContext("2d");
function textWidth(text) {
  const style = getComputedStyle(input);
  measure.font = style.font || style.fontSize + " sans-serif";
  return Math.ceil(measure.measureText(text).width);
}
// The room a short message needs: the mark, the microphone and the space round
// them take 97, then the autonomous-mode indicator. Settings steps aside for it.
const hintWidth = (text) =>
  textWidth(text) + 99 + ($("auto").hidden ? 0 : $("auto").offsetWidth + 8);
const hintShown = () => !!hint && !input.value;
// How wide the capsule is on Windows. The card hangs under it, 352 wide.
function pillWidth() {
  if (resting) return 36;
  // The bead, the button and the space round them, then a warning's sign.
  if (peek)
    return Math.min(
      400,
      Math.max(320, textWidth(help.line) + 98 + (help.warn ? 24 : 0)),
    );
  if (mode === "idle" && hintShown())
    return Math.min(400, Math.max(320, hintWidth(hint)));
  const most = card.open() ? card.width : 400;
  if (editing) return most;
  const state = pillState();
  if (state === "listening") return !$("auto").hidden ? most : said ? 352 : 280;
  if (state === "speaking" || state === "awaitingApproval") return 280;
  if (mode === "recording") return Math.min(most, 360);
  if (state === "paused") return most;
  if (state === "executing" || state === "thinking") {
    // The bead, Stop and the space around them take 98; then what stands
    // beside the words.
    const beside =
      (display ? 24 : 0) +
      ($("progress").hidden ? 0 : 60) +
      ($("carry").hidden ? 0 : $("carry").offsetWidth + 8) +
      ($("auto").hidden ? 0 : $("auto").offsetWidth + 8);
    return Math.min(
      most,
      Math.max(320, textWidth(pillLabel(state)) + 98 + beside),
    );
  }
  if (state === "completed" && mode === "done") {
    // The mark, the tick and the space around them take 86.
    const wide = textWidth(said) + 86;
    return wide > 260 ? Math.min(most, Math.max(320, wide)) : 260;
  }
  // The autonomous-mode indicator needs the room.
  return $("auto").hidden ? 320 : most;
}
function wantedWidth() {
  if (onWindows())
    return resting ? 42 : Math.max(card.open() ? card.width : 0, pillWidth());
  if (card.open()) return card.width;
  // The autonomous-mode indicator takes its own room in every state.
  const auto = $("auto").hidden ? 0 : $("auto").offsetWidth + 8;
  if (editing) return 400 + auto;
  if (mode === "idle" && (!hint || input.value))
    return (over || input.value ? 320 : 240) + auto;
  if (mode === "listening" && !said) return 190;
  const extra = { listening: 180, paused: 88 + $("carry").offsetWidth };
  return Math.min(
    400 + auto,
    Math.max(220, textWidth(said || hint) + (extra[mode] || 118) + auto),
  );
}
// On Windows `pill` comes with the size the bar keeps: how wide the capsule is,
// so clicks beside the glass go to the app below (app/bar-bounds.js, shape()).
function resize(width, height, pill) {
  if (width === size.width && height === size.height && pill === size.pill)
    return;
  size = { width, height, pill };
  if (pill === undefined) sky.send("resize", width, height);
  else sky.send("resize", width, height, pill);
}
// The size the bar keeps, once nothing moves.
function settleSize() {
  clearTimeout(shrink);
  const width = wantedWidth();
  if (!onWindows()) return resize(width, panel.offsetHeight || size.height);
  if (resting) return resize(42, 42, 42);
  const paged = panel.classList.contains("paged");
  resize(width, panel.offsetHeight || size.height, paged ? 0 : pillWidth());
}
function fit() {
  const width = wantedWidth();
  panel.style.width = width + "px";
  if (onWindows()) $("command").style.width = pillWidth() + "px";
  const height = panel.offsetHeight;
  if (!height) return;
  clearTimeout(shrink);
  if (onWindows() && (document.hidden || wave.still?.matches))
    return settleSize();
  if (
    onWindows() &&
    size.pill === (resting ? 42 : pillWidth()) &&
    size.width === width &&
    size.height === height
  )
    return;
  resize(Math.max(width, size.width), Math.max(height, size.height));
  // The observer also fires during width transitions. Once they settle,
  // shrink immediately so transparent space cannot intercept clicks.
  shrink = setTimeout(settleSize, onWindows() ? 220 : 430);
}
new ResizeObserver(fit).observe(panel);
panel.ontransitionend = (event) => {
  if (
    onWindows() &&
    [panel, $("command")].includes(event.target) &&
    event.propertyName === "width"
  )
    settleSize();
};
// Long pages scroll inside the sheet, so the bar stays in reach.
let roomHeight;
function setRoom() {
  roomHeight = screen.availHeight;
  const room = Math.max(160, (screen.availHeight || 800) - 24);
  // On Windows the card hangs 8 under the capsule, with a band of 4 round it.
  const header = panel.classList.contains("paged") ? 0 : 42;
  const above = onWindows() ? (header && header + 8) + 8 : 0;
  $("settings").style.maxHeight = room - above + "px";
  $("sheet").style.maxHeight = room - (onWindows() ? above : 42) + "px";
}
setRoom();
// Windows can move the window between monitors without a renderer reload.
screen.onchange = () => {
  if (onWindows()) setRoom();
};
globalThis.addEventListener?.("resize", () => {
  if (onWindows() && roomHeight !== screen.availHeight) setRoom();
});

// The status of a typed watch (WATCH-1), whichever second it is at.
const counted = (text) => text.replace(/\d+/g, "0");
const watchingClaude = (text) =>
  mode === "working" &&
  counted(text).startsWith(
    tr("Watching, {now} of {total} s. Goes to Claude", { now: 0, total: 0 }),
  );
// What Aether waits for before its input (waitingFor() in app/main.js). The name
// of the task that a request joined can stand before it.
const waitsForThem = (text) =>
  mode === "working" && text.includes(tr("Waiting until"));
function announce(text) {
  // Its seconds count up on the pill, but are read out once.
  if (watchingClaude(text) && counted($("live").textContent) === counted(text))
    return;
  if ($("live").textContent !== text) $("live").textContent = text;
}
// Tells the main process what keeps the bar open (ORB-3), each time it changes.
// A short note and typed words hold the bar, but only what is live brings it back.
let heldSaid;
function sayHeld() {
  const live =
    voice ||
    busy ||
    starting !== undefined ||
    !!presentation?.canStop ||
    ["listening", "working", "waiting", "recording", "paused"].includes(mode) ||
    !$("sheet").hidden ||
    !!watching ||
    !!autoView;
  const held =
    live ||
    peekHolds ||
    !!input.value ||
    !$("settings").hidden ||
    mode !== "idle" ||
    !!hint;
  const said = held + "/" + live;
  if (said === heldSaid) return;
  heldSaid = said;
  sky.send("held", held, live);
}
// The orb becomes the bar, or the bar the orb. Opening, the words arrive as
// the glass widens and the last button comes last.
let arriving;
function rest(on) {
  if (resting === on) return;
  resting = on;
  over = false;
  if (on) endPeek();
  peekAt = performance.now();
  clearTimeout(arriving);
  panel.classList.toggle("opening", !on);
  if (!on)
    arriving = setTimeout(() => panel.classList.toggle("opening", false), 600);
  refresh();
}
$("orb").onclick = (event) => {
  if (!help) return sky.send("open");
  if (event?.isTrusted === true) sky.send("offer", "open", help.id);
};
// What Aether offers by itself (Phase 9, PROACT-8). Main sends the words and
// what to show: the line for 8 seconds, the card after a click, or only the dot
// on the orb. The page names the offer and an answer, and only for a real click
// or key press. The line gives way to anything else, and its end answers
// nothing. When its time is over it no longer holds the bar, but it stays drawn
// until the orb is back: the full bar has its microphone where the line has its
// arrow.
const peekMs = 8000;
// As in app/suggest.js: a card this new takes no answer, and a click on a line
// this new was meant for the app under it.
const settleMs = 500;
let help = null,
  peek = false,
  peekHolds = false,
  peekLate = false,
  peekGone = false,
  peekTimer,
  peekAt = 0,
  pointerAt,
  pointerMoved = false,
  helpAt = 0;
const canPeek = () =>
  mode === "idle" &&
  !voice &&
  !busy &&
  starting === undefined &&
  !presentation?.canStop &&
  !card.open() &&
  !hint &&
  !input.value;
function peekDone() {
  clearTimeout(peekTimer);
  peekHolds = peekLate = false;
}
function endPeek() {
  peekDone();
  if (peekGone) help = null;
  peek = peekGone = false;
}
function helpShown(view) {
  // Main took only the line away, or the whole offer. The orb comes next.
  const leaves = peek && !view?.show && (!view || view.id === help.id);
  if (leaves && !view) {
    peekDone();
    peekGone = true;
    return refresh();
  }
  endPeek();
  // Main took it away, so there is nothing to tell it.
  if ($("sheet").dataset.kind === "suggest") {
    $("sheet").dataset.kind = "";
    closeSheet();
  }
  help = typeof view?.id === "string" ? view : null;
  if (help?.show === "card") return helpCard();
  peekHolds = help?.show === "line";
  peek = leaves || peekHolds;
  if (peekHolds) {
    peekAt = performance.now();
    pointerAt = undefined;
    pointerMoved = false;
    peekTimer = setTimeout(() => {
      // Under a pointer that came to it, it stays until that leaves.
      if (over && pointerMoved) return void (peekLate = true);
      peekDone();
      refresh();
    }, peekMs);
  }
  refresh();
}
// A line that opens under a pointer that lies still gets its events too. Only a
// place that changes is the person's.
function pointed(event) {
  if (!peek || !event) return;
  const at = event.screenX + " " + event.screenY;
  pointerAt ??= at;
  if (at !== pointerAt) pointerMoved = true;
}
$("command").onclick = (event) => {
  if (
    peek &&
    !resting &&
    event?.isTrusted === true &&
    performance.now() - peekAt >= settleMs
  )
    sky.send("offer", "open", help.id);
};
function helpCard() {
  const { id, title, quote, body, rows = [], why, no, later, accept } = help;
  const answer = (act) => (event) => {
    if (
      event?.isTrusted !== true ||
      $("sheet").dataset.kind !== "suggest" ||
      performance.now() - helpAt < settleMs
    )
      return;
    $("sheet").dataset.kind = "";
    closeSheet();
    refresh();
    sky.send("offer", act, id);
  };
  openSheet(
    "suggest",
    h(
      ".replyHead",
      null,
      h("b.sh", { role: "heading", "aria-level": "1", dir: "auto" }, title),
      h(
        "button.rnd",
        {
          type: "button",
          "aria-label": tr("Close"),
          onclick: answer("later"),
        },
        draw("close"),
      ),
    ),
    quote && h(".quote", { dir: "auto" }, h("p", null, quote)),
    ...body.map((text) => h("p.say", null, text)),
    ...rows.map(([about, detail]) => row(about, detail)),
    why && h("p.tip", null, why),
    h(
      ".two.ask",
      null,
      !no && btn("sec", tr("Never"), answer("never")),
      btn(
        accept ? "sec" : "pri",
        no || later || tr("Not now"),
        answer("later"),
      ),
      accept && btn("pri", accept, answer("do")),
    ),
  );
  helpAt = performance.now();
  announce(
    [title, quote, ...body, ...rows.flat(), why].filter(Boolean).join(" "),
  );
}
// The card goes because something else comes.
function leaveHelp() {
  if ($("sheet").dataset.kind !== "suggest") return;
  $("sheet").dataset.kind = "";
  sky.send("offer", "left", help.id);
}
// The ring is drawn again only when it says something else.
let ringed = "";
// What Aether says while it waits for a window, and Carry on goes on in it
// (LEASE-9). It stays while something else is answered meanwhile.
let goesOn = "";
function drawRing(key, step, of) {
  if (key === ringed) return;
  ringed = key;
  $("bead").classList.toggle("un", key === "turns");
  $("bead").replaceChildren(
    ...[...$("bead").children].filter((node) => node.localName === "img"),
    ...(key ? [ring(step, of)] : []),
  );
}
// A draft shares the row with work. It never changes the task's mode.
const workingNow = (state = onWindows() ? pillState() : mode) =>
  mode !== "recording" && ["working", "thinking", "executing"].includes(state);
let editing = false,
  preparingInput = false,
  // The pause on the bar is of a task from the chat.
  chatPaused = false,
  // Some of the field was pasted or dropped there: not the person's own words
  // for a habit (PROACT-15). It lasts until the field is empty.
  pasted = false;
function refresh() {
  if (!input.value) pasted = false;
  const typed = !!input.value.trim();
  const windows = onWindows();
  if (peek && !canPeek()) {
    endPeek();
    if (help) sky.send("offer", "left", help.id);
  }
  const peeks = peek && !resting;
  const state = peeks ? "idle" : windows ? pillState() : mode;
  const recording = mode === "recording";
  const replyOpen = !$("sheet").hidden && $("sheet").dataset.kind === "reply";
  const listening = state === "listening" && (!windows || !replyOpen);
  const working = workingNow(state);
  if (!working) preparingInput = false;
  const label = peeks ? help.line : windows ? pillLabel(state) : said;
  const done = mode === "done" && (!windows || state === "completed");
  // While Claude watches, who gets the pictures needs the room.
  const draft =
    (working || done) &&
    !watchingClaude(label) &&
    (!!input.value || preparingInput);
  if (editing !== draft) {
    editing = draft;
    sky.send("editing", draft);
  }
  const idle = windows
    ? !peeks &&
      (state === "idle" ||
        state === "error" ||
        state === "paused" ||
        (state === "completed" && !done) ||
        (replyOpen && state === "listening"))
    : mode === "idle";
  const running =
    voice ||
    busy ||
    ["listening", "working"].includes(mode) ||
    (windows &&
      (presentation?.canStop ||
        activeStates.includes(state) ||
        state === "paused"));
  panel.classList.toggle("windows", windows);
  panel.dataset.state = state;
  panel.classList.toggle("orb", windows && resting);
  $("orb").hidden = !(windows && resting);
  const opens = (prefs?.shortcutKeys || []).join(" + ");
  $("orb").title = help
    ? tr("Aether has an offer. Click to see it")
    : tr("Ask Aether") + (opens ? " (" + opens + ")" : "");
  $("orb").setAttribute(
    "aria-label",
    tr(help ? "Ask Aether. One offer waiting" : "Ask Aether"),
  );
  if (help) $("orb").dataset.offer = help.warn ? "warn" : "on";
  else delete $("orb").dataset.offer;
  panel.classList.toggle("peeks", peeks);
  $("peek").hidden = !peeks;
  panel.classList.toggle(
    "wide",
    idle && (over || typed || !$("settings").hidden),
  );
  panel.classList.toggle("listening", listening);
  panel.classList.toggle("heard", listening && !!said);
  const back = input.hidden && (idle || draft);
  input.hidden = !(idle || draft);
  // The field lost the keyboard when it went. What is typed next belongs in it.
  if (
    back &&
    windows &&
    document.hasFocus?.() &&
    $("settings").hidden &&
    [null, document.body, $("stop")].includes(document.activeElement)
  )
    input.focus();
  // Beside the autonomous-mode indicator there is room for one short word.
  const narrow = windows && !!autoView;
  input.placeholder =
    replyOpen && !narrow
      ? tr("Ask a follow-up…")
      : hint ||
        (windows &&
          ["error", "paused"].includes(state) &&
          $("sheet").hidden &&
          label) ||
        (windows ? tr(narrow ? "Ask…" : "Ask Aether") : tr("Ask Aether…"));
  $("words").hidden = idle || draft || (!windows && listening && !said);
  $("words").textContent = label;
  $("rec").hidden = !recording;
  $("wave").hidden = !listening;
  wave.pill = windows && !said;
  if (windows) {
    // Carry on needs the room of the step's number.
    const progress =
      state === "executing" && !recording && !goesOn && presentation?.progress;
    const { step: now, of: total } = progress || {};
    // The ring keeps the step while the words need the room.
    $("progress").hidden = !progress || draft;
    $("progress").textContent = !progress
      ? ""
      : total
        ? tr("{now} of {total}", { now, total })
        : tr("Step {now}", { now });
    drawRing(!working ? "" : total ? now + "/" + total : "turns", now, total);
    const glyph = peeks
      ? help.warn && "warning"
      : {
          awaitingApproval: "waiting",
          paused: "warning",
          error: "warning",
          speaking: "speaker",
        }[state];
    $("signal").hidden = !glyph;
    if (glyph && $("signal").dataset.icon !== glyph) {
      $("signal").replaceChildren(draw(glyph));
      $("signal").dataset.icon = glyph;
    }
    if (!idle && label && !recording && !replyOpen) announce(label);
  }
  updateIndicators();
  const open = !$("settings").hidden;
  $("gear").hidden =
    !idle ||
    !!prefs?.wayland ||
    (windows &&
      !open &&
      (hintShown() ||
        state === "paused" ||
        (narrow && (typed || !$("sheet").hidden))));
  // After a pause of the chat's own task it is the way back (CHAT-13).
  $("chat").hidden =
    ($("gear").hidden && !(chatPaused && state === "paused")) ||
    !windows ||
    open;
  $("gear").replaceChildren(draw(open ? "close" : "gear"));
  $("gear").title = tr(open ? "Close" : "Settings");
  $("gear").setAttribute("aria-label", $("gear").title);
  $("carry").hidden = goesOn
    ? !["thinking", "executing"].includes(state)
    : mode !== "paused" || state !== "paused";
  // For the seconds of a watch, who gets the pictures needs the room, and in a
  // wait what Aether waits for. Stop ends autonomous mode as well.
  $("auto").hidden =
    !autoView ||
    watchingClaude(label) ||
    (windows && (!$("carry").hidden || waitsForThem(label)));
  // On Windows the ring round the bead says it works.
  $("mark").hidden = !((working && !windows) || done);
  $("mark").className = "st " + (done ? "ok" : "go");
  $("stop").hidden = !(running || recording);
  // Typing works without a microphone. The button then sends what's written.
  const voiceOff = prefs?.wayland || prefs?.voice === false;
  $("go").hidden = draft
    ? !typed
    : running || recording || !idle || (voiceOff && !typed);
  $("go").classList.toggle("mic", !typed);
  $("go").classList.toggle("stop", typed);
  $("go").replaceChildren(draw(typed ? "send" : "mic"));
  $("go").title = tr(typed ? "Send" : "Start listening");
  $("go").setAttribute("aria-label", $("go").title);
  if (kept && !typed) kept.hidden = true;
  paintWave();
  if (windows) sayHeld();
  fit();
}
function show(next, text = "") {
  presentation = undefined;
  clearTimeout(doneTimer);
  clearInterval(recordTimer);
  mode = next;
  said = text;
  hint = "";
  chatPaused = false;
  // A question about what was heard stays until it is answered or cancelled.
  if (
    !["idle", "listening"].includes(next) &&
    $("sheet").dataset.kind !== "readback"
  )
    closeSheet();
  announce(next === "listening" ? tr("Listening") : text);
  refresh();
}
function closeSheet() {
  leaveDevice();
  leaveHelp();
  $("sheet").hidden = true;
  $("sheet").dataset.kind = "";
  $("sheet").replaceChildren();
}
function openSheet(kind, ...nodes) {
  if (kind !== "device") leaveDevice();
  if (kind !== "suggest") leaveHelp();
  if (!$("settings").hidden) closeSettings();
  if (onWindows()) setRoom();
  $("sheet").replaceChildren(...nodes.filter(Boolean));
  $("sheet").dataset.kind = kind;
  $("sheet").hidden = false;
  $("sheet").scrollTop = 0;
  refresh();
}

// Replies are data. Only bold, lists, code and web addresses get any formatting.
function inline(text) {
  return text
    .split(
      /(`[^`\n]+`|\*\*[^*\n]+\*\*|https:\/\/[^\s<>"”)\]]+[^\s<>"”)\].,;:!?])/,
    )
    .filter(Boolean)
    .map((part) =>
      /^`[^`]+`$/.test(part)
        ? h("code", { dir: "ltr" }, part.slice(1, -1))
        : part.startsWith("**") && part.endsWith("**") && part.length > 4
          ? h("b", null, part.slice(2, -2))
          : part.startsWith("https://")
            ? h(
                "a",
                {
                  role: "link",
                  tabindex: "0",
                  onclick: () => sky.invoke("openLink", part).catch(fail),
                  onkeydown: (e) =>
                    e.key === "Enter" && e.currentTarget.click(),
                },
                part,
              )
            : part,
    );
}
function reply(text) {
  const node = h(".reply", { tabindex: "0", dir: "auto" });
  let list, code;
  const lines = [];
  // A block gets its text once, when it ends or the answer does.
  const endCode = () => {
    code?.append(lines.splice(0).join("\n"));
    code = null;
  };
  for (const line of text.split("\n")) {
    // Between ``` marks every line stays as it is, spaces and all.
    if (/^\s*```/.test(line)) {
      list = null;
      if (code) endCode();
      else node.append((code = h("pre", { dir: "ltr", tabindex: "0" })));
      continue;
    }
    if (code) {
      lines.push(line);
      continue;
    }
    const item = /^\s*(?:([-*•])|\d+[.)])\s+(.+)/.exec(line);
    if (item) {
      const kind = item[1] ? "ul" : "ol";
      if (list?.localName !== kind) node.append((list = h(kind)));
      list.append(h("li", null, ...inline(item[2])));
      continue;
    }
    list = null;
    const plain = line.trim().replace(/^#{1,6}\s+/, "");
    if (plain) node.append(h("p", null, ...inline(plain)));
  }
  endCode();
  return node;
}
// Keep the scroll container and unchanged paragraphs while the answer grows.
// Replacing the sheet on each update drops keyboard focus and text selection.
let replyDismissed = false;
function dismissReply() {
  replyDismissed = mode === "working";
  closeSheet();
  refresh();
  if (!input.hidden) input.focus();
}
// `note` says what the answer is based on, in Aether's own words.
function showReply(text, note, back = false) {
  if (replyDismissed) return;
  const next = reply(text);
  // Not in the direction of the answer it stands under.
  if (note) next.append(h("p.tip", { dir: "auto" }, note));
  // Under the part that scrolls, or a long answer would hide it.
  const row = back && backToChat("pri");
  const current = document.querySelector("#sheet .reply");
  if (!current) {
    const header =
      onWindows() &&
      h(
        ".replyHead",
        null,
        h("b.sh", { role: "heading", "aria-level": "1" }, tr("Reply")),
        h(
          "button.rnd",
          {
            type: "button",
            "aria-label": tr("Close"),
            onclick: dismissReply,
          },
          draw("close"),
        ),
      );
    return openSheet("reply", header, next, row);
  }
  current.nextElementSibling?.remove();
  if (row) current.after(row);
  const top = current.scrollTop;
  const focused = current.contains(document.activeElement);
  let index = 0;
  for (const child of [...next.children]) {
    const old = current.children[index++];
    if (!old) current.append(child);
    else if (!old.isEqualNode(child)) old.replaceWith(child);
  }
  while (current.children.length > index) current.lastChild.remove();
  if (focused && !current.contains(document.activeElement))
    current.focus({ preventScroll: true });
  current.scrollTop = top;
  refresh();
}
// The task list (Phase 7A): running, waiting, scheduled and finished tasks,
// from the main process, with Stop, Pause, Resume and reorder per task. The
// buttons only name a task and an act; nothing here can approve a step. It
// opens only when the person asked for it ("tasks"), and refreshes while it
// is showing. Built from the sheet, rows and buttons the bar already has.
// Which role's Claude request is in flight (Phase 7C), in words. It
// decides nothing; it only says who is working.
const roleLabels = {
  planner: "Making a plan",
  doer: "Working on it",
  researcher: "Searching the web",
};
const taskGroups = [
  ["running", "Running"],
  ["waiting", "Waiting"],
  ["scheduled", "Scheduled"],
  ["finished", "Finished"],
];
function taskSheet(view) {
  if (!view || typeof view !== "object") return;
  const sheet = $("sheet");
  const showing = !sheet.hidden && sheet.dataset.kind === "tasks";
  if (!view.open && !showing) return;
  const top = showing ? sheet.scrollTop : 0;
  const focused =
    showing && sheet.contains(document.activeElement)
      ? document.activeElement
      : null;
  // Labels can repeat and rows can move between groups. Only restore the
  // same action for the same task, never the button at the old position.
  let match;
  // `trusted`: only a real click or key press sends it, never a script's
  // synthetic event.
  const action = (label, name, id, trusted = false) => {
    const button = btn("sec", label, (event) => {
      if (trusted && event?.isTrusted !== true) return;
      sky.send("task", name, id);
    });
    button.dataset.taskId = id;
    button.dataset.taskAction = name;
    if (focused?.dataset.taskId === id && focused?.dataset.taskAction === name)
      match = button;
    return button;
  };
  const controls = (task) => {
    const can = task.can || {};
    return h(
      "span",
      null,
      can.up && action(tr("Up"), "up", task.id),
      can.down && action(tr("Down"), "down", task.id),
      can.pause && action(tr("Pause"), "pause", task.id),
      can.resume && action(tr("Resume"), "resume", task.id),
      can.stop && action(tr("Stop"), "stop", task.id),
    );
  };
  const sections = [];
  // A schedule the person typed, shown back for their Schedule button
  // (Phase 7D). Main sends the words; the buttons only name the proposal.
  const proposal = view.proposal;
  if (proposal && typeof proposal.id === "string") {
    sections.push(h("p.sp2", null, tr("New schedule")));
    sections.push(
      row(
        String(proposal.objective || ""),
        String(proposal.reason || ""),
        h(
          "span",
          null,
          action(tr("Schedule"), "schedule", proposal.id),
          action(tr("Cancel"), "decline", proposal.id),
        ),
      ),
    );
  }
  // What Aether learned from a recording (Phase 8C): the steps in words,
  // the tier, and Discard. Saving is only the person's own typed "save this
  // as <name>" in the bar; no button here saves.
  const learned = view.learned;
  if (learned && typeof learned.id === "string") {
    sections.push(h("p.sp2", null, tr("New procedure")));
    sections.push(
      row(
        String(learned.objective || ""),
        String(learned.tier || ""),
        h("span", null, action(tr("Discard"), "learn-discard", learned.id)),
      ),
    );
    // Main numbers the lines; control names are shown as text only.
    const steps = Array.isArray(learned.steps) ? learned.steps : [];
    for (const line of steps.slice(0, 40))
      sections.push(h("p.sp2", { dir: "auto" }, String(line)));
    sections.push(h("p.sp2", null, String(learned.reason || "")));
  }
  // Learned procedures (8C second part, 8D): a run waiting for its blanks,
  // the step editor, a dry run's findings and versions. Main sends the
  // words; the buttons name a run, an edit, a procedure, a version or a
  // step's place, and Run, Save and Restore answer only a real click.
  const stepButton = (label, name, index) =>
    btn("sec", label, (event) => {
      if (event?.isTrusted !== true) return;
      sky.send("procedure", name, index);
    });
  const blanks = view.blanks;
  if (blanks && typeof blanks.id === "string") {
    sections.push(h("p.sp2", null, tr("Run a procedure")));
    sections.push(
      row(
        String(blanks.objective || ""),
        String(blanks.reason || ""),
        h(
          "span",
          null,
          blanks.ready === true &&
            action(tr("Run"), "proc-go", blanks.id, true),
          action(tr("Cancel"), "run-cancel", blanks.id),
        ),
      ),
    );
  }
  const editing = view.editing;
  if (editing && typeof editing.id === "string") {
    sections.push(h("p.sp2", null, tr("Edit procedure")));
    sections.push(
      row(
        String(editing.objective || ""),
        String(editing.reason || ""),
        h(
          "span",
          null,
          action(tr("Save"), "edit-save", editing.id, true),
          action(tr("Cancel"), "edit-cancel", editing.id),
        ),
      ),
    );
    const lines = Array.isArray(editing.steps) ? editing.steps : [];
    for (const [i, line] of lines.slice(0, 40).entries()) {
      sections.push(
        row(
          String(line?.text || ""),
          line?.ask ? tr("Always asks first") : "",
          null,
        ),
      );
      // Two buttons a line, so each label fits.
      if (line?.up || line?.down)
        sections.push(
          two(
            line?.up && stepButton(tr("Up"), "step-up", i),
            line?.down && stepButton(tr("Down"), "step-down", i),
          ),
        );
      sections.push(
        two(
          !line?.fixed &&
            stepButton(
              line?.ask ? tr("Ask as usual") : tr("Always ask"),
              "step-ask",
              i,
            ),
          stepButton(tr("Delete"), "step-remove", i),
        ),
      );
    }
  }
  const tried = view.tried;
  if (tried && typeof tried.id === "string") {
    sections.push(h("p.sp2", null, tr("Dry run")));
    sections.push(
      row(
        String(tried.objective || ""),
        String(tried.reason || ""),
        h("span", null, action(tr("Close"), "try-close", tried.id)),
      ),
    );
    for (const line of (Array.isArray(tried.rows) ? tried.rows : []).slice(
      0,
      40,
    ))
      sections.push(h("p.sp2", { dir: "auto" }, String(line)));
  }
  const versions = view.versions;
  if (versions && typeof versions.id === "string") {
    sections.push(h("p.sp2", null, String(versions.objective || "")));
    const kept = Array.isArray(versions.rows) ? versions.rows : [];
    if (!kept.length)
      sections.push(h("p.sp2", null, tr("No earlier versions.")));
    for (const item of kept.slice(0, 10)) {
      if (typeof item?.id !== "string") continue;
      sections.push(
        row(
          String(item.text || ""),
          "",
          h("span", null, action(tr("Restore"), "proc-restore", item.id, true)),
        ),
      );
    }
  }
  for (const [key, title] of taskGroups) {
    const list = Array.isArray(view[key]) ? view[key] : [];
    if (!list.length) continue;
    sections.push(h("p.sp2", null, tr(title)));
    for (const task of list)
      sections.push(
        row(
          task.objective || tr("A task from before Aether restarted"),
          [
            Object.hasOwn(roleLabels, task.role) && tr(roleLabels[task.role]),
            typeof task.reason === "string" && task.reason,
          ]
            .filter(Boolean)
            .join(" · "),
          controls(task),
        ),
      );
  }
  // Schedules: next run, last result, Run now, pause and delete.
  const schedules = Array.isArray(view.schedules) ? view.schedules : [];
  if (schedules.length) sections.push(h("p.sp2", null, tr("Schedules")));
  for (const item of schedules) {
    if (typeof item?.id !== "string") continue;
    const can = item.can || {};
    sections.push(
      row(
        String(item.objective || ""),
        String(item.reason || ""),
        h(
          "span",
          null,
          can.run && action(tr("Run now"), "sched-run", item.id),
          can.pause && action(tr("Pause"), "sched-pause", item.id),
          can.resume && action(tr("Resume"), "sched-resume", item.id),
          can.remove && action(tr("Delete"), "sched-delete", item.id),
        ),
      ),
    );
  }
  // Saved procedures (Phase 8C, 8D): name, steps, tier, Run, and Edit, Try
  // (a dry run), Versions and Delete.
  const procedures = Array.isArray(view.procedures) ? view.procedures : [];
  if (procedures.length) sections.push(h("p.sp2", null, tr("Procedures")));
  for (const item of procedures) {
    if (typeof item?.id !== "string") continue;
    sections.push(
      row(
        String(item.objective || ""),
        String(item.reason || ""),
        h("span", null, action(tr("Run"), "proc-run", item.id, true)),
      ),
    );
    sections.push(
      two(
        action(tr("Edit"), "proc-edit", item.id),
        action(tr("Try"), "proc-try", item.id),
      ),
      two(
        action(tr("Versions"), "proc-versions", item.id),
        action(tr("Delete"), "proc-delete", item.id),
      ),
    );
  }
  if (!sections.length) sections.push(h("p.sp2", null, tr("No tasks.")));
  const close = h(
    "button.rnd",
    { type: "button", "aria-label": tr("Close"), onclick: closeSheet },
    draw("close"),
  );
  openSheet(
    "tasks",
    h(
      ".replyHead",
      null,
      h("b.sh", { role: "heading", "aria-level": "1" }, tr("Tasks")),
      close,
    ),
    ...sections,
  );
  sheet.scrollTop = top;
  if (match) match.focus({ preventScroll: true });
  else if (focused) close.focus();
}
// The Device sheet (DM4) and playbooks (DM6): the six facts, what Aether
// changed with Undo on the last change, history, and the playbooks with
// Show, Run and Delete. Main sends Aether's own words; the buttons only
// name an act and "last" or a playbook's id, and only a real click or key
// sends them. Run and Undo become the person's own request in main, which
// asks in the approval window as it always does. While this sheet shows and
// the page is visible the bar says so ("dev-live"), and main reads the facts
// only then.
let deviceLive = false;
const deviceShowing = () =>
  !$("sheet").hidden && $("sheet").dataset.kind === "device";
function setDeviceLive(on) {
  if (on === deviceLive) return;
  deviceLive = on;
  sky.send("task", "dev-live", on ? "on" : "off");
}
function leaveDevice() {
  if ($("sheet").dataset.kind !== "device") return;
  deviceLive = false;
  sky.send("task", "dev-close", "all");
}
document.addEventListener?.("visibilitychange", () =>
  setDeviceLive(deviceShowing() && document.visibilityState !== "hidden"),
);
function deviceSheet(view) {
  if (!view || typeof view !== "object") return;
  const sheet = $("sheet");
  const showing = deviceShowing();
  if (!view.open && !showing) return;
  const top = showing ? sheet.scrollTop : 0;
  const focused =
    showing && sheet.contains(document.activeElement)
      ? document.activeElement
      : null;
  let match;
  const action = (label, name, id) => {
    const button = btn("sec", label, (event) => {
      if (event?.isTrusted !== true) return;
      sky.send("task", name, id);
    });
    button.dataset.deviceId = id;
    button.dataset.deviceAction = name;
    if (
      focused?.dataset.deviceId === id &&
      focused?.dataset.deviceAction === name
    )
      match = button;
    return button;
  };
  const list = (value) => (Array.isArray(value) ? value : []);
  const text = (value) => (typeof value === "string" ? value : "");
  const sections = [];
  const facts = list(view.facts);
  if (facts.length) sections.push(h("p.sp2", null, tr("Overview")));
  for (const fact of facts)
    sections.push(row(text(fact?.label), text(fact?.words) || "…", null));
  if (text(view.hint)) sections.push(h("p.sp2", null, text(view.hint)));
  sections.push(h("p.sp2", null, tr("What Aether changed")));
  const changed = list(view.changed);
  if (!changed.length) sections.push(h("p.sp2", null, tr("Nothing yet.")));
  for (const item of changed)
    sections.push(
      row(
        text(item?.label),
        text(item?.detail),
        item?.undo === true
          ? h("span", null, action(tr("Undo"), "dev-undo", "last"))
          : null,
      ),
    );
  const history = list(view.history);
  if (history.length) sections.push(h("p.sp2", null, tr("History")));
  for (const item of history)
    sections.push(row(text(item?.label), text(item?.detail), null));
  if (Number.isInteger(view.older) && view.older > 0)
    sections.push(
      h("p.sp2", null, tr("{count} older changes", { count: view.older })),
    );
  const books = list(view.playbooks);
  if (books.length) sections.push(h("p.sp2", null, tr("Playbooks")));
  for (const book of books) {
    if (typeof book?.id !== "string") continue;
    const can = book.can || {};
    const steps = list(book.steps);
    sections.push(
      row(
        text(book.name),
        text(book.detail),
        steps.length
          ? null
          : h(
              "span",
              null,
              action(tr("Show"), "play-show", book.id),
              can.run && action(tr("Run"), "play-run", book.id),
            ),
      ),
    );
    if (!steps.length) continue;
    for (const line of steps.slice(0, 12))
      sections.push(h("p.sp2", { dir: "auto" }, text(line)));
    sections.push(
      two(
        can.run && action(tr("Run"), "play-run", book.id),
        can.remove && action(tr("Delete"), "play-delete", book.id),
        action(tr("Close"), "play-hide", book.id),
      ),
    );
  }
  sections.push(
    h(
      "p.sp2",
      null,
      tr(
        "To make your own, type “new playbook”, a name, a colon and its steps, such as “new playbook Quiet time: mute, mic off, volume 20”.",
      ),
    ),
  );
  sections.push(
    h(
      "p.sp2",
      null,
      tr(
        "Numbers update while this is open. The journal keeps which change, when and what came of it, never its values.",
      ),
    ),
  );
  const close = h(
    "button.rnd",
    { type: "button", "aria-label": tr("Close"), onclick: closeSheet },
    draw("close"),
  );
  openSheet(
    "device",
    h(
      ".replyHead",
      null,
      h("b.sh", { role: "heading", "aria-level": "1" }, tr("Device")),
      close,
    ),
    ...sections,
  );
  sheet.scrollTop = top;
  if (match) match.focus({ preventScroll: true });
  else if (focused) close.focus();
  setDeviceLive(document.visibilityState !== "hidden");
}
// A problem or a decision. The main process sends the words and names the
// action behind each button. Nothing here can approve anything.
// `strong` is the part of the text shown in bold, `note` a small line under it.
// `kept` says so while the request is back in the field.
// `back` adds the way back to the chat that asked for the task (CHAT-13).
// `kind` is another one for news that is no problem.
let kept;
function notice(
  { title, text, strong, note, left, right, progress },
  back = false,
  kind = "notice",
) {
  clearTimeout(doneTimer);
  presentation = undefined;
  mode = "idle";
  said = "";
  const button = (kind, b) =>
    btn(kind, b.label, () => {
      closeSheet();
      refresh();
      if (b.act === "settings") openSettings(b.page);
      else if (b.act === "chat") openChat();
      else if (b.act === "mic") sky.invoke("permissions", "mic").catch(fail);
      else sky.send("next", b.act);
    });
  const buttons = [left && button("sec", left), right && button("pri", right)];
  kept =
    onWindows() &&
    !note &&
    h("p.tip", null, tr("Your request is still in the field."));
  if (kept) kept.hidden = !input.value.trim();
  openSheet(
    kind,
    onWindows()
      ? h(
          ".replyHead",
          null,
          h("b.sh", null, title),
          h(
            "button.rnd",
            {
              type: "button",
              "aria-label": tr("Close"),
              onclick: dismissSheet,
            },
            draw("close"),
          ),
        )
      : h("b.sh", null, title),
    h(
      "p.sp2",
      { dir: "auto" },
      ...(strong
        ? text
            .split(strong)
            .flatMap((part, i) => (i ? [h("b", null, strong), part] : [part]))
        : [text]),
    ),
    note && h("p.tip", null, note),
    kept,
    progress !== undefined &&
      h(".prog", null, h("i", { style: `width:${progress}%` })),
    (left || right) && two(...buttons.filter(Boolean)),
    back && backToChat(right ? "sec" : "pri"),
  );
  announce(title + ". " + text + (note ? " " + note : ""));
}
// "Read it back" (Settings, Voice): what was heard, to fix before anything is
// sent. The main process asks and takes the answer; this only shows the words
// and reports a real click or Enter on Send, or Cancel. No timer here or in
// main sends it, and nothing in the field can approve anything.
const readBackMost = 4000;
function readBackSheet(view) {
  if (!view) {
    if ($("sheet").dataset.kind === "readback") {
      closeSheet();
      refresh();
    }
    return;
  }
  if (typeof view.text !== "string" || view.text.length > readBackMost) return;
  clearTimeout(doneTimer);
  presentation = undefined;
  mode = "idle";
  said = "";
  const field = h("input.find", {
    "aria-label": tr("What Aether heard"),
    dir: "auto",
    value: view.text,
  });
  field.value = view.text;
  const note = h("p.tip", { role: "status" });
  const send = btn("pri", tr("Send"), (event) => go(event));
  const check = () => {
    const long = field.value.length > readBackMost;
    const empty = !field.value.trim();
    send.disabled = long || empty;
    note.className = "tip" + (long || empty ? " warn" : "");
    note.textContent = long
      ? tr("That’s too long to send. Shorten it.")
      : empty
        ? tr("Nothing to send. Type what you want, or cancel.")
        : "";
  };
  const go = (event) => {
    if (event?.isTrusted !== true || send.disabled) return;
    sky.send("readback", "send", field.value);
  };
  const cancel = (event) => {
    if (event?.isTrusted !== true) return;
    sky.send("readback", "cancel");
  };
  field.oninput = check;
  field.onkeydown = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      go(event);
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancel(event);
    }
  };
  openSheet(
    "readback",
    h("b.sh", null, tr("Did Aether hear you right?")),
    h(
      "p.sp2",
      null,
      tr("Fix it if it’s wrong. Nothing is sent until you press Send."),
    ),
    field,
    note,
    two(btn("sec", tr("Cancel"), cancel), send),
  );
  check();
  field.focus();
  announce(tr("Did Aether hear you right?") + " " + view.text);
}
// Something to say when the bar has nothing else to show. It never covers a
// reply, a problem or Settings, and never interrupts listening.
let offered,
  closing,
  settled = false;
function offer(data = offered) {
  offered = data;
  if (!data || !settled) return;
  if (voice || busy || starting !== undefined || mode !== "idle") return;
  if (!$("settings").hidden || !$("sheet").hidden || input.value.trim()) return;
  offered = undefined;
  notice(data);
  $("sheet").dataset.kind = "offer";
  closing = data.close;
  if (data.seen) sky.send("next", data.seen);
}
function fail(e) {
  notice({
    title: tr("That didn’t work"),
    text: tr(reason(e)),
    right: { label: tr("OK"), act: "dismiss" },
  });
}
function finish({ kind, text, note, notice: problem, chat }) {
  presentation = undefined;
  clearTimeout(startErrorTimer);
  if (kind === "notice") return notice(problem, chat);
  // The chat asked for it and waits on the taskbar (CHAT-13).
  if (kind === "done" && chat)
    return notice({ title: tr("From your chat"), text }, chat, "fromChat");
  if (kind === "paused") {
    show("paused", text);
    chatPaused = chat === true;
    return refresh();
  }
  // Too long to read in the bar: it goes in the card, unless something is
  // already open there.
  if (
    ["missed", "note"].includes(kind) &&
    onWindows() &&
    hintWidth(text) > 400 &&
    !card.open()
  ) {
    kind = "reply";
    replyDismissed = false;
  }
  if (kind === "missed" || kind === "note") {
    show("idle");
    hint = text;
    announce(text);
    doneTimer = setTimeout(() => {
      show(voice ? "listening" : "idle");
    }, 5000);
    return refresh();
  }
  if (kind === "reply") {
    show(voice ? "listening" : "idle");
    if (replyDismissed) {
      replyDismissed = false;
      return;
    }
    showReply(text, note, chat);
    return announce(note ? text + " " + note : text);
  }
  show("done", text);
  doneTimer = setTimeout(() => {
    if (mode === "done") show(voice ? "listening" : "idle");
  }, 2000);
}

panel.onmouseenter = (event) => {
  over = true;
  pointed(event);
  refresh();
};
panel.onmousemove = pointed;
panel.onmouseleave = () => {
  over = false;
  if (peekLate) peekDone();
  refresh();
};
// They ask for something else instead of carrying on. The microphone can still
// be on after a pause.
function leavePause() {
  show("idle");
  if (voice) {
    reset();
    sky.send("stop");
  } else if (onWindows()) sky.send("next", "dismiss");
}
input.oninput = (event) => {
  preparingInput = false;
  // Undo can bring a paste back after the field was empty.
  if (event?.inputType?.startsWith("history")) pasted = true;
  if (starting === version && !voice) {
    reset();
    sky.send("stop");
  } else if (workingNow()) return refresh();
  if (mode === "paused") leavePause();
  speaker.cancel();
  refresh();
  if (!prefs?.wayland && input.value.length === 1) sky.send("warm");
};
$("gear").onfocus = () => {
  over = true;
  refresh();
};
$("gear").onblur = () => {
  over = panel.matches(":hover");
  refresh();
};
function release() {
  version++;
  releaseDisplay();
}
function releaseDisplay() {
  displayVersion++;
  if (recorder?.state === "recording") recorder.stop();
  display?.getTracks().forEach((t) => t.stop());
  display = null;
  updateIndicators();
  video.srcObject = null;
  frameCanvas.width = 0;
  opening = null;
}
// Spoken replies (app/speak.js): Windows' own voice, local voices only, one
// sentence after another. The main process sends the text on "say" and hears
// only "started" and "ended" back. Anything that takes the bar over silences
// it, and it never restarts by itself. While it speaks, microphone audio is
// not sent on, so Aether's own voice is not taken for a request.
// Barge-in (Phase 3B): meanwhile the bar watches the level itself. When the
// person speaks over the reply, it silences it here, with no round trip, and
// then tells main "interrupted". After speech ends for any reason, the echo is
// held back and only words that go on are passed (speak.createHandover).
const bargeIn = speak.createBargeIn();
const handover = speak.createHandover();
// Bounds a reply that Windows never starts or never ends, so the microphone
// is never held back for good.
const watchdog = speak.createWatchdog();
let heardSpeaking = false;
const speaker = speak.createSpeaker({
  synth: globalThis.speechSynthesis,
  utterance: (text) => new SpeechSynthesisUtterance(text),
  report: (id, what, ...after) => {
    if (what === "started") bargeIn.reset();
    sky.send("spoke", id, what, ...after);
  },
  choose: () => ({ name: prefs?.speechVoice || "" }),
});
sky.on("say", (value) => {
  if (prefs?.speak !== "off") speaker.say(value);
});
function reset() {
  hold = null;
  speaker.cancel();
  heardSpeaking = false;
  handover.reset();
  watchdog.reset();
  replyDismissed = false;
  presentation = undefined;
  release();
  clearTimeout(audioTimer);
  context?.close();
  context = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  voice = audioReady = busy = waiting = false;
  if (!["idle", "done", "paused"].includes(mode)) show("idle");
  refresh();
}
// Push-to-talk's utterance was sent (app/talk.js): the request goes on without
// the microphone. Its track is stopped now, not at the end of the request, and
// the pill stops saying it listens. Nothing else changes.
function closeMic() {
  hold = null;
  handover.reset();
  watchdog.reset();
  clearTimeout(audioTimer);
  context?.close();
  context = null;
  stream?.getTracks().forEach((t) => t.stop());
  stream = null;
  voice = audioReady = false;
  if (mode === "listening")
    busy ? show("working", tr("Thinking")) : show("idle");
  updateIndicators();
  refresh();
}
async function startVoice(automatic) {
  const v = version;
  const session = await sky.invoke("voice", automatic);
  if (v !== version) return;
  if (!session) {
    // The main process may have suppressed automatic listening for a game.
    if (automatic) waiting = false;
    return;
  }
  voice = true;
  show("listening");
  const mic = await navigator.mediaDevices.getUserMedia({
    audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true },
  });
  if (v !== version) {
    mic.getTracks().forEach((t) => t.stop());
    return;
  }
  stream = mic;
  updateIndicators();
  function audioFailed() {
    if (v !== version) return;
    sky.send("stop", "microphone");
    // Drop queued audio and release capture before the main process replies.
    reset();
  }
  const track = mic.getAudioTracks()[0];
  if (!track || track.readyState === "ended") return audioFailed();
  track.onended = audioFailed;
  // Even complete silence produces a block every 20 ms. Start the deadline
  // after permission is granted, and avoid scheduling a timer per block.
  let lastBlock = performance.now();
  function checkAudio() {
    if (v !== version) return;
    const remaining = 5000 - (performance.now() - lastBlock);
    if (remaining <= 0) return audioFailed();
    audioTimer = setTimeout(checkAudio, remaining);
  }
  checkAudio();
  const rate = session.rate || 24000;
  context = new AudioContext({ sampleRate: rate });
  await context.audioWorklet.addModule("audio.js");
  if (v !== version) return;
  const processor = new AudioWorkletNode(context, "pcm");
  processor.onprocessorerror = audioFailed;
  processor.port.onmessage = ({ data }) => {
    if (!voice || v !== version) return;
    if (data?.byteLength !== rate / 25) return audioFailed();
    lastBlock = performance.now();
    if (!audioReady) {
      audioReady = true;
      refresh();
    }
    wave.set(loudness(data));
    if (speaker.speaking) {
      heardSpeaking = true;
      // Only once its voice can be heard, and the bar cancels it itself.
      const fired = speaker.started && bargeIn.push(data, performance.now());
      if (fired) speaker.interrupt(fired.after);
      else if (watchdog.push({ id: speaker.id, started: speaker.started }))
        speaker.cancel();
      return;
    }
    if (heardSpeaking) {
      heardSpeaking = false;
      handover.begin({ cut: speaker.cut, echo: bargeIn.echo });
    }
    for (const block of handover.push(data)) sky.send("audio", block);
  };
  context
    .createMediaStreamSource(stream)
    .connect(processor)
    .connect(context.destination);
  await context.resume();
  if (v === version && session.capture) await capture();
}
// Push-to-talk on the pill (app/talk.js). With push-to-talk chosen, holding
// the microphone button, or Space on an empty text box, listens until release.
// Release sends and sliding off discards. A tap under 0.4 s only starts
// listening, as the button always did. The global key is press to start and
// press again to send; here the window sees the release, so a hold works.
const holdMs = 400;
let hold = null,
  holdClick = false;
function holdStart() {
  // A release that never arrived (the window lost focus) is not a hold.
  if (hold && !voice && starting === undefined) hold = null;
  if (!prefs?.talkKeys || hold || voice || busy || starting) return;
  if (mode !== "idle" || input.value.trim() || prefs.wayland) return;
  if (prefs.voice === false || !$("settings").hidden) return;
  // An offer is never in the way of what the person wants to say.
  if (!$("sheet").hidden && $("sheet").dataset.kind !== "suggest") return;
  const h = (hold = { at: performance.now(), up: false, away: false });
  return beginVoice().then(() => {
    if (!h.up || !voice) return;
    if (h.away) sky.send("stop");
    else if (h.long) sky.send("talk");
  });
}
function holdEnd(away = false) {
  const h = hold;
  if (!h) return;
  hold = null;
  h.up = true;
  h.away = away;
  h.long = performance.now() - h.at >= holdMs;
  if (!voice) return;
  if (away) sky.send("stop");
  else if (h.long) sky.send("talk");
}
$("go").onpointerdown = (e) => {
  if (!prefs?.talkKeys || e.button !== 0 || input.value.trim()) return;
  holdClick = true;
  setTimeout(() => (holdClick = false), 1000);
  return holdStart();
};
$("go").onpointerup = () => holdEnd();
$("go").onpointerleave = () => holdEnd(true);
$("go").onpointercancel = () => holdEnd(true);
$("command").onsubmit = async (e) => {
  e.preventDefault();
  if (inputBlocked()) return;
  if (workingNow() && !input.value.trim()) return;
  // The click after a hold or a tap on the button is not a second press.
  if (holdClick) {
    holdClick = false;
    return;
  }
  if (input.value.trim()) {
    speaker.cancel();
    clearTimeout(startErrorTimer);
    if (!editing || $("sheet").dataset.kind !== "reply") closeSheet();
    sky.send("command", input.value, ...(pasted ? [true] : []));
    input.value = "";
    refresh();
  } else if (prefs?.wayland || prefs?.voice === false || mode === "paused")
    return;
  else if (voice) sky.send("stop");
  else await beginVoice();
};
// A second press while voice is still connecting would open another
// microphone that Stop never releases.
let starting;
// Stop clears the bar before a startup error shows. Only a new message or
// request may replace that error.
let startErrorTimer;
async function beginVoice(automatic = false) {
  if (starting === version) return;
  clearTimeout(startErrorTimer);
  if (["offer", "suggest"].includes($("sheet").dataset.kind)) closeSheet();
  const requested = (starting = version);
  try {
    await startVoice(automatic);
  } catch (e) {
    // Stop can close the AudioContext while addModule is still loading.
    // A cancelled start must never shut down the next recording.
    if (requested !== version) return;
    sky.send("stop");
    startErrorTimer = setTimeout(() => fail(e), 60);
  } finally {
    if (starting === requested) starting = undefined;
  }
}
// The bar was just opened. Listen, unless there's something to read first or
// the microphone isn't allowed yet. Opening the bar never asks for that.
let opened = false,
  // From opening until the first words. Typing is still possible then.
  waiting = false;
async function listenOnOpen() {
  if (!opened || !settled) return;
  opened = false;
  if (!prefs.onboarded || !prefs.configured || !prefs.autoListen) return;
  if (!["ready", "test"].includes(prefs.permissions.mic)) return;
  if (voice || busy || mode !== "idle" || input.value) return;
  if (!$("settings").hidden || !$("sheet").hidden) return;
  waiting = true;
  await beginVoice(true);
}
// A review, a recording and the seconds of a watch take no words.
function inputBlocked() {
  return (
    mode === "recording" ||
    mode === "waiting" ||
    ["awaitingApproval", "recording", "recordingPaused"].includes(
      pillState(),
    ) ||
    watchingClaude(pillLabel(pillState()))
  );
}
// Typing instead of speaking goes into the bar and stops listening, but never
// work or an answer (QUEUE-9).
function canTypeInstead(e) {
  if (
    !$("settings").hidden ||
    resting ||
    inputBlocked() ||
    e.defaultPrevented ||
    (!input.hidden && e.target === input) ||
    e.target?.closest?.("input:not(#prompt), textarea, [contenteditable]")
  )
    return false;
  return (
    input.hidden ||
    workingNow() ||
    starting === version ||
    waiting ||
    mode === "paused"
  );
}
function typeInstead(e, text) {
  if (!canTypeInstead(e)) return;
  if (text !== undefined) {
    if (!text) return;
    e.preventDefault();
    // Keep words separate in the single-line field. Main returns an oversized
    // draft intact on Enter so a truncated command can never run.
    input.value += text.replace(/[\r\n]+/g, " ");
  }
  // A microphone that is still starting looks like work, but typing ends it.
  if (workingNow() && starting !== version) {
    // Process and dead keys need an editable target before there is text.
    preparingInput = text === undefined;
    holdClick = false;
  } else if (mode === "paused") leavePause();
  else {
    const stop =
      voice || busy || starting === version || waiting || presentation?.canStop;
    holdClick = false;
    reset();
    if (mode === "done") show("idle");
    if (stop) sky.send("stop");
  }
  refresh();
  input.focus();
}
document.onpaste = (e) => {
  pasted = true;
  typeInstead(e, e.clipboardData?.getData("text/plain") || "");
};
document.ondragover = (e) => {
  if (canTypeInstead(e) && e.dataTransfer?.types?.includes("text/plain"))
    e.preventDefault();
};
document.ondrop = (e) => {
  pasted = true;
  typeInstead(e, e.dataTransfer?.getData("text/plain") || "");
};
document.onbeforeinput = (e) => {
  if (
    !e.isComposing &&
    ["insertText", "insertCompositionText", "insertFromComposition"].includes(
      e.inputType,
    )
  )
    typeInstead(e, e.data || "");
};
document.addEventListener("compositionend", (e) =>
  typeInstead(e, e.data || ""),
);
// Stop silences speech here first; main does the same without waiting.
$("stop").onclick = () => {
  speaker.cancel();
  sky.send("stop");
};
$("carry").onclick = (event) => {
  if (!goesOn) return sky.send("next", "carry");
  if (event?.isTrusted === true) sky.send("next", "goOn");
};
// The chat window (app/chat-host.js). What is typed here moves over.
function openChat() {
  sky.send("chat:open", input.value);
  input.value = "";
  refresh();
}
$("chat").onclick = openChat;
const backToChat = (kind) =>
  two(
    btn(kind, tr("Open chat"), () => {
      closeSheet();
      refresh();
      openChat();
    }),
  );
// Autonomous mode (AUTO-4): always on the pill while it is on. One real
// click stops it, and the task with it. It can't turn anything on. refresh()
// hides it for the seconds of a watch and while Aether waits for them.
let autoView = null,
  autoTick;
$("auto").onclick = (event) => {
  if (event?.isTrusted !== true) return;
  sky.send("stop");
};
function autoShown(view) {
  clearInterval(autoTick);
  const button = $("auto");
  autoView =
    view && typeof view === "object" && Number.isFinite(view.endsAt)
      ? view
      : null;
  if (!autoView) {
    button.hidden = true;
    return refresh();
  }
  const paint = () => {
    const left = Math.max(1, Math.ceil((autoView.endsAt - Date.now()) / 60000));
    button.textContent = autoView.task
      ? tr("Autonomous · this task · Stop")
      : tr("Autonomous · {minutes} min · Stop", { minutes: left });
    button.setAttribute("aria-label", tr("Stop autonomous mode"));
  };
  button.hidden = false;
  paint();
  announce(button.textContent);
  autoTick = setInterval(paint, 30000);
  refresh();
}
// Escape, or the close button of a problem.
function dismissSheet() {
  const { kind } = $("sheet").dataset;
  if (onWindows() && kind === "reply") return dismissReply();
  if (["notice", "fromChat"].includes(kind)) sky.send("next", "dismiss");
  if (kind === "offer" && closing) sky.send("next", closing);
  closeSheet();
  refresh();
  // Nobody asked for an offer's card, so the bar goes with it.
  if (kind === "suggest") return sky.send("hide");
  if (onWindows() && !input.hidden) input.focus();
}
document.onkeyup = (e) => {
  if (e.key === " ") holdEnd();
};
document.onkeydown = (e) => {
  if (e.isComposing) return;
  // Space on an empty text box holds to talk, when push-to-talk is chosen.
  // Another field, such as the search in Settings, keeps its spaces.
  if (
    e.key === " " &&
    prefs?.talkKeys &&
    !input.value &&
    !e.target?.closest?.("button, input:not(#prompt), textarea")
  ) {
    e.preventDefault();
    if (!e.repeat) holdStart();
    return;
  }
  // With an offer's card open, Enter in the empty field is meant for the card,
  // but is no answer to it, and it must not start the microphone instead.
  if (
    e.key === "Enter" &&
    e.target === input &&
    !input.value.trim() &&
    $("sheet").dataset.kind === "suggest"
  )
    return e.preventDefault();
  if (e.key !== "Escape") {
    // Give the IME a real editing target before it starts composing.
    if (e.key === "Process" || e.key === "Dead") return typeInstead(e);
    if (e.metaKey || e.ctrlKey || e.altKey || [...e.key].length !== 1) return;
    if (e.key === " " && e.target?.closest?.("button")) return;
    return typeInstead(e, e.key);
  }
  if (!$("settings").hidden) settingsBack();
  else if (editing) {
    input.value = "";
    preparingInput = false;
    refresh();
  } else if (!$("sheet").hidden) dismissSheet();
  else {
    speaker.cancel();
    sky.send("hide");
  }
};
function capture() {
  if (opening) return opening;
  const v = displayVersion;
  opening = (async () => {
    const s = await navigator.mediaDevices
      .getDisplayMedia({ video: { frameRate: 24 }, audio: false })
      .catch((cause) => {
        if (v !== displayVersion) throw Error("Cancelled");
        throw Error("Aether couldn’t see the screen.", { cause });
      });
    if (v !== displayVersion) {
      s.getTracks().forEach((t) => t.stop());
      throw Error("Cancelled");
    }
    display = s;
    updateIndicators();
    s.getVideoTracks()[0].onended = () => {
      if (s === display) sky.send("stop");
    };
    video.srcObject = s;
    await video.play();
  })();
  // The next request starts over instead of repeating an old failure.
  opening.catch(() => {
    if (v === displayVersion) releaseDisplay();
  });
  return opening;
}
const frameCanvas = document.createElement("canvas");
// `frame` is what the main process chose for a model (app/frames.js): the
// largest long edge and the JPEG quality. Without it, today's 1440 and 0.78.
const edge = (frame) =>
  frame?.maxEdge > 0 && Number.isFinite(frame.maxEdge) ? frame.maxEdge : 1440;
const jpeg = (frame) =>
  frame?.quality > 0 && frame.quality <= 1 ? frame.quality : 0.78;
async function media(kind, arg, fresh = false, frame) {
  if (fresh) {
    // Bind every GNOME recording to a new verified source. Leave the voice
    // session and any newer recording alone on failure or cancellation.
    releaseDisplay();
    const current = displayVersion;
    try {
      return await media(kind, arg);
    } finally {
      if (current === displayVersion) releaseDisplay();
    }
  }
  await capture();
  if (kind === "record") {
    const parts = [];
    const blob = await new Promise((resolve, reject) => {
      recorder = new MediaRecorder(display, { mimeType: "video/webm" });
      const current = recorder;
      current.ondataavailable = (e) => parts.push(e.data);
      current.onerror = () => reject(Error("Recording failed"));
      current.onstop = () => resolve(new Blob(parts));
      current.start();
      setTimeout(() => {
        if (current.state === "recording") current.stop();
      }, arg * 1000);
    });
    return blob.arrayBuffer();
  }
  const { videoWidth: w, videoHeight: h } = video;
  const c = kind === "crop" ? document.createElement("canvas") : frameCanvas;
  const r = kind === "crop" ? arg : { x: 0, y: 0, w: 1000, h: 1000 };
  const scale = kind === "crop" ? 1 : Math.min(1, edge(frame) / Math.max(w, h));
  const width = Math.max(1, Math.round(((w * r.w) / 1000) * scale));
  const height = Math.max(1, Math.round(((h * r.h) / 1000) * scale));
  if (c.width !== width) c.width = width;
  if (c.height !== height) c.height = height;
  c.getContext("2d").drawImage(
    video,
    (w * r.x) / 1000,
    (h * r.y) / 1000,
    (w * r.w) / 1000,
    (h * r.h) / 1000,
    0,
    0,
    c.width,
    c.height,
  );
  return kind === "crop"
    ? c.toDataURL()
    : c.toDataURL("image/jpeg", jpeg(frame));
}
// A recording of the person (Phase 8A, LEARN-3): main says what it is doing
// and the pill shows it, with the elapsed time and Stop, until main says it
// is over (null). Nothing here can start, pause or keep one.
let watching = null;
function watchLabel(data, seconds) {
  const clock = (s) =>
    Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  if (data.state === "choosing") return tr("Click the window to watch");
  if (data.state === "paused")
    return data.reason === "excluded"
      ? tr("Recording paused while {name} is in front", { name: data.name })
      : data.reason === "secure"
        ? tr("Recording paused for a Windows prompt")
        : data.reason === "password"
          ? tr("Recording paused in a password field")
          : tr("Recording paused");
  return tr("Recording {app}, {now} of {total}", {
    app: data.app,
    now: clock(Math.min(data.limit, seconds)),
    total: clock(data.limit),
  });
}
function watchShown(data) {
  if (!data || typeof data !== "object") {
    const was = watching;
    watching = null;
    if (was && mode === "recording") show(voice ? "listening" : "idle");
    return;
  }
  // Shown again after a reset: the clock carries on from when it began.
  const again = data === watching;
  const started = again ? watching.at : performance.now();
  const seconds = Number.isSafeInteger(data.seconds) ? data.seconds : 0;
  const limit = Number.isSafeInteger(data.limit) ? data.limit : 600;
  watching = { ...data, seconds, limit, at: started };
  const tick = () => {
    said = watchLabel(
      watching,
      seconds + Math.floor((performance.now() - started) / 1000),
    );
    refresh();
  };
  show("recording");
  tick();
  if (!again) announce(said);
  if (data.state === "recording") recordTimer = setInterval(tick, 1000);
}
function record(seconds) {
  const started = performance.now();
  const clock = (s) =>
    Math.floor(s / 60) + ":" + String(s % 60).padStart(2, "0");
  const tick = () => {
    said = tr("Recording, {now} of {total}", {
      now: clock(
        Math.min(seconds, Math.floor((performance.now() - started) / 1000)),
      ),
      total: clock(seconds),
    });
    refresh();
  };
  show("recording");
  tick();
  announce(said);
  recordTimer = setInterval(tick, 500);
}
sky.on("ui", async (name, data) => {
  switch (name) {
    case "auto":
      autoShown(data);
      break;
    case "prefs":
      applyPrefs(data);
      break;
    case "open":
      openSettings(data);
      break;
    case "focus":
      if (peek) {
        endPeek();
        refresh();
      }
      if ($("settings").hidden) input.focus();
      break;
    case "rest":
      rest(data === true);
      break;
    case "opened":
      // Opening the bar again starts something new.
      if (mode === "paused") show("idle");
      opened = true;
      listenOnOpen();
      break;
    case "unpause":
      if (mode === "paused") show(voice ? "listening" : "idle");
      // A problem goes too, when its Try again has nothing left to repeat.
      if ($("sheet").dataset.kind === "notice") {
        closeSheet();
        refresh();
      }
      break;
    case "draft":
      preparingInput = false;
      input.value = data;
      // It came back, and nobody knows any more whether it was pasted.
      pasted = true;
      if (kept) kept.hidden = !data;
      refresh();
      break;
    case "listen":
      if (!voice) beginVoice();
      break;
    case "talk":
      if (data === "done") closeMic();
      break;
    case "review":
      if (data) speaker.cancel();
      // The question has its own window, right on top of the bar.
      if (data) show("waiting", tr("Waiting for you"));
      else if (mode === "waiting")
        show(voice && !onWindows() ? "listening" : "working");
      break;
    case "status":
      clearTimeout(startErrorTimer);
      if (mode === "waiting" || mode === "recording") break;
      if (voice) waiting = false;
      show("working", data);
      break;
    case "goOn":
      goesOn = data || "";
      refresh();
      break;
    case "listening":
      if (voice) show("listening");
      break;
    case "answering": {
      clearTimeout(startErrorTimer);
      // A reply that is still being written.
      presentation = undefined;
      mode = "working";
      said = tr("Answering");
      showReply(data);
      break;
    }
    case "partial":
      if (mode === "listening") {
        waiting = false;
        said = data;
        refresh();
      }
      break;
    case "record":
      record(data);
      break;
    case "watch":
      watchShown(data);
      break;
    case "end":
      finish(data);
      // A recording's indicator stays up whatever else ends (LEARN-3).
      if (watching) watchShown(watching);
      break;
    case "busy":
      if (data) speaker.cancel();
      busy = data;
      if (busy) replyDismissed = false;
      presentation = undefined;
      if (busy && onWindows() && ["idle", "done"].includes(mode))
        show("working", tr("Thinking"));
      if (
        !busy &&
        !watching &&
        ["working", "recording", "waiting"].includes(mode)
      )
        show(voice ? "listening" : "idle");
      refresh();
      break;
    case "offer":
      // Nothing to offer any more, for example after a rejected update.
      if (!data && $("sheet").dataset.kind === "offer") closeSheet();
      offer(data ?? null);
      break;
    case "suggest":
      helpShown(data);
      break;
    case "update":
      // Progress stays where it is. Closing it doesn't stop the download.
      if ($("sheet").dataset.kind === "update")
        $("sheet").querySelector(".prog i").style.width = data.percent + "%";
      else if (!data.percent) {
        notice({ ...data, progress: 0 });
        $("sheet").dataset.kind = "update";
      }
      break;
    case "readback":
      readBackSheet(data);
      break;
    case "tasks":
      taskSheet(data);
      break;
    case "device":
      deviceSheet(data);
      break;
    case "reset":
      reset();
      if (watching) watchShown(watching);
      break;
    case "release":
      release();
      break;
    case "cancel":
      goesOn = "";
      speaker.cancel();
      if (recorder?.state === "recording") recorder.stop();
      break;
    case "media":
      try {
        sky.send(
          "result",
          data.id,
          await media(data.kind, data.arg, data.fresh, data.frame),
        );
      } catch (e) {
        sky.send("result", data.id, null, e.message);
      }
  }
});
