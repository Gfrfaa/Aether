const {
  app,
  BrowserWindow,
  globalShortcut,
  ipcMain,
  screen,
  desktopCapturer,
  session,
  systemPreferences,
  safeStorage,
  clipboard,
  ClipboardItem,
  nativeImage,
  shell,
  // Phase 7D: wake and charger events, and schedule toasts. Absent in tests.
  powerMonitor,
  Notification,
  // P5-screen: the save dialog for an export.
  dialog,
  // Meeting help keeps the screen on (MEET-3). Absent in tests.
  powerSaveBlocker,
  // Whether Windows is dark, for the blur behind Settings. Absent in tests.
  nativeTheme,
} = require("electron");
// The request must survive failed session detection. Exit before registering
// provider handlers or loading saved auto-listen preferences on any fallback.
const waylandOnly = process.env.OPENSKY_WAYLAND_LOCAL === "1";
const linux = process.platform === "linux";
const desktopDriver = linux ? require("./linux").linux() : require("./native");
// Input leaves only through the lease (app/lease.js, LEASE-1): `driver` reads
// the desktop, and each of its input methods throws. A batch sends with the
// driver its own lease grants it.
const { createLease } = require("./lease");
const inputLease = createLease({
  driver: desktopDriver,
  activity: () => personActivity(),
  delay: (ms) => delay(ms),
  // On Windows only Stop ends a wait (D32).
  ...(process.platform === "win32" ? { patience: Infinity } : {}),
});
const driver = inputLease.view;
const { wayland } = driver;
if (waylandOnly && !wayland) {
  console.error(
    "OPENSKY_WAYLAND_LOCAL requires a niri or Sway Wayland session.",
  );
  return app.exit(1);
}

const fs = require("node:fs");
const path = require("node:path");
const { execFile } = require("node:child_process");
const { promisify } = require("node:util");
const { setTimeout: delay } = require("node:timers/promises");
const {
  LocalCommands,
  folders,
  pointsBack,
  programs,
  validate,
  stillTrusted,
  stopCommand,
  tasksCommand,
  meetingCommand,
  watchCommand,
  watchSeconds,
  deviceQuestion,
} = require("./commands");
const {
  isWindowsApp,
  openWindowsApp,
  loadStartApps,
} = require("./windows-apps");
const { checkSteps } = require("./tools/steps");
const {
  createLocator,
  createTargetCache,
  uiaRoute,
  cacheRoute,
  windowsLook,
  targetConfidence,
} = require("./locate");
const Live = require("./realtime");
const { Gemini } = require("./gemini");
const LocalVision = require("./local-vision");
const MiniCPM = require("./minicpm");
const { Vercel, CustomGateway, gatewayModels } = require("./vercel");
const { DeepSeek, deepseekModels } = require("./deepseek");
const {
  ready,
  discover,
  transcribe,
  endpoint,
  usePackagedWhisper,
  warmWhisper,
  WhisperUnavailable,
} = require("./local-services");
const { WhisperServer, modelFor, listModels } = require("./whisper");
const { Subscription, Server } = require("./codex");
const { OpenRouter, OpenRouterText, catalog } = require("./openrouter");
const { OpenAI, Google } = require("./openai");
const { TrustedRouter, trustedRouterModels } = require("./trustedrouter");
const {
  takeProviderEnvironment,
  availableKey,
  modelSettings,
  credentials,
  readKey,
  saveConfig,
  codexModels,
  liveModels,
  slots,
  reviewLevel,
  fromFile,
  listensOnOpen,
} = require("./providers");
const { setOption } = require("./options");
const { checkKey, inspectServer } = require("./connections");
const { trouble, unanswered, unsure } = require("./trouble");
const { serviceName, isLive } = require("./ai");
const {
  Hotkey,
  labels,
  normalise,
  parse: parseKeys,
  standards: barKeys,
} = require("./hotkey");
const { TalkKey, pressed } = require("./talk");
const { useConnectorFolder, installConnector } = require("./connector");
const codex = require("./codex");
const { OnDevice } = require("./on-device");
const { Setup } = require("./setup-window");
const { Presence } = require("./presence");
const { normalizeBaseUrl } = require("./gateway-url");
const { Updates } = require("./updates");
const { writeAtomic, readJson } = require("./atomic-file");
const { perf, readMetrics } = require("./perf");
const { voiceTiming } = require("./voice-timing");
const {
  useSpeechPause,
  useReadBack,
  useControlWords,
  wave,
} = require("./speech");
const { createReadBack } = require("./readback");
const { EmergencyStop, warning: stopNotice } = require("./emergency");
const { migrateUserData } = require("./migrate");
const { ClaudeCode } = require("./intelligence/claude-code");
const {
  ClaudeClient,
  message: claudeTrouble,
} = require("./intelligence/claude-client");
const { errors, ProviderError } = require("./intelligence/provider");
const { Roles } = require("./roles");
const { createSheet, takeMoments } = require("./watch");
const { provenFor } = require("./intelligence/image-proof");
const {
  fromWindow,
  isAudio,
  isRequestId,
  isMediaResult,
} = require("./ipc-guard");
const { permissions, requestMicrophone, OldAccess } = require("./permissions");
const {
  compact,
  shape,
  BarBounds,
  onlyRoom,
  reviewAnchor,
} = require("./bar-bounds");
const { Orb } = require("./orb");
const { Behind, fills, works } = require("./behind");
const { snapOnRelease } = require("./windows-snap");
const {
  Visibility,
  everywhere,
  letGo,
  mail,
  onTop,
  watchActiveWindow,
} = require("./visibility");
const { Pointer, Unseen } = require("./pointer");
const { Working } = require("./working");
const { Guard, needsReview, mutates, place } = require("./controls/guard");
const { cost } = require("./controls/cost");
const {
  Tasks,
  states: taskStates,
  transitions,
  verdicts,
  matches: sameInput,
  unconfirmed: unconfirmedEnding,
} = require("./task");
const recovery = require("./recovery");
// Autonomous mode (Q29, AUTO-1 to AUTO-10): the policy decides; this file
// only asks it, shows the pill's indicator and ends it.
const {
  createAutonomy,
  parseCommand: autoCommand,
  lowersConsent,
} = require("./autonomy");
let autoTimer;
const autonomy = createAutonomy({
  onEnd: ({ reason, steps, sends }) => {
    clearTimeout(autoTimer);
    ui("auto", null);
    const why = {
      limit: "Autonomous mode ended: time is up.",
      stop: "Autonomous mode ended: you stopped it.",
      takeover: "Autonomous mode ended: you took over.",
      sleep: "Autonomous mode ended: the computer slept.",
      error: "Autonomous mode ended: a step failed.",
    }[reason];
    if (why)
      end(
        "note",
        tr(why) + " " + tr("{steps} steps, {sends} sent.", { steps, sends }),
      );
  },
});
const checkpoint = require("./checkpoint");
const { createStore } = require("./store");
const { createStoredData } = require("./stored-data");
const { createJournal } = require("./device/journal");
const { createTier2Helper } = require("./controls/device-tier2");
const {
  createTier2,
  tier2Words,
  tools: tier2Tools,
} = require("./device/tier2");
const { createScheduler } = require("./scheduler");
const { createLocalMcp } = require("./mcp/local");
const { command: mcpCommand } = require("./mcp/servers");
const {
  parse: scheduleWords,
  quietNow,
  reviewAsk: scheduleAsk,
} = require("./schedule");
const { createNotifier } = require("./notify");
const {
  createSuggestWiring,
  offerActs,
  quietHours,
} = require("./suggest-wiring");
const { createHabits } = require("./habits");
const {
  createDeviceScreen,
  deviceScreenCommand,
  screenActs,
} = require("./device/screen");
const {
  createPlaybooks,
  playbookCommand,
  playbookRun,
  runPlaybook,
} = require("./device/playbooks");
const {
  verify: verifyOutcome,
  capture: captureBefore,
  factsFor,
  expectedApp,
  typedWhole,
} = require("./verify");
const { Answer } = require("./controls/answer");
const {
  frontApp,
  frontWindow,
  keepFront,
  settledWindow,
} = require("./controls/front");
const { appLabel, namesApp, programOf } = require("./front-window");
const { Numbers, numberCommand } = require("./controls/numbers");
const { platformAccess } = require("./controls/platform");
const { createDevice } = require("./controls/device");
const { createWatch } = require("./record/watch");
const { createRecording, recordCommand } = require("./record/session");
const { createLearned, learnCommand } = require("./record/procedures");
const {
  runWords,
  resolver: replayResolver,
  dryRun,
} = require("./record/replay");
const {
  createReplayWiring,
  procActs,
  stepActs,
} = require("./record/replay-wiring");
const { say: sayFacts } = require("./device/facts");
const { createChanger } = require("./controls/device-change");
const {
  createChanges,
  deviceChange,
  tools: changeTools,
  preview: changePreview,
} = require("./device/changes");
const { createModes, modeCommand } = require("./device/modes");
const { createSkills, skillCommand } = require("./skills/library");
const { createSkillWiring } = require("./skills/wiring");
const { createNotes, noteCommand, noteActs } = require("./notes");
const { registry } = require("./tools/registry");
const { pointTarget } = require("./controls/map");
const { createRouting } = require("./route-wiring");
const { closeLabelWorker } = require("./pointing");
const {
  isWorkflow,
  managesWorkflows,
  workflow,
  savedPlan,
} = require("./workflows");
const {
  approve,
  patchMatches,
  reviewing,
  reviewCount,
} = require("./controls/review");
const { paste } = require("./paste");
const { portalDisplay, portalSource } = require("./gnome");
const { createShare, primarySource, displaySource } = require("./share");
const displays = require("./displays");
const exclusions = require("./exclusions");
const frames = require("./frames");
const { createRegistry, decide: resourcePolicy } = require("./resources");
const { chooseTier, effortCommand, modeName } = require("./model-choice");
const { lookupCommand } = require("./lookup");
const { createLookAhead } = require("./lookahead");
const uiState = require("./ui-state");
const speak = require("./speak");
const { SettingsWindow, calls: settingsCalls } = require("./settings-host");
const { createChats } = require("./chats");
const { createChat } = require("./chat-host");
const { createMeeting } = require("./meeting-host");
// Every helper Aether starts, owned where it starts, so quitting ends each
// one (app/resources.js). Their own stops are safe to call twice: quit's
// cleanup() below still calls most of them too.
const resources = createRegistry();
// The OCR workers are made on demand (app/pointing.js) and dropped with each
// session; whatever is left ends on quit.
resources.own("ocr-worker", () => closeLabelWorker());
// GNOME's screen-sharing helper (app/gnome.js), opened for a request.
resources.own("desktop-helper", () => driver.close?.());
const { Login, LOGIN_FLAG } = require("./login");
const {
  pointerMode,
  movedDuringAction,
  watchMovement,
  foreground,
  typeWindowsText,
  heldModifier,
  macText,
} = require("./input-guard");
const { tr, replyRule } = require("./i18n");
let visibility;
const provider = () =>
  config.provider || availableKey(config, providerEnv) || "chatgpt";
let auth;
async function account(login) {
  auth?.close("Sign-in cancelled.");
  const client = (auth = new Server());
  try {
    const list = async () =>
      codexModels((await client.request("model/list")).data);
    if (await client.account()) return await list();
    if (!login) return [];
    const { authUrl, loginId } = await client.request("account/login/start", {
      type: "chatgpt",
    });
    const url = new URL(authUrl);
    if (url.origin !== "https://auth.openai.com")
      throw Error("Unexpected sign-in location.");
    await new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => reject(Error("Sign-in timed out. Try again.")),
        180000,
      );
      client.onError = (message) => {
        clearTimeout(timer);
        reject(Error(message));
      };
      client.onEvent = ({ method, params }) => {
        if (method !== "account/login/completed" || params.loginId !== loginId)
          return;
        clearTimeout(timer);
        if (params.success) resolve(true);
        else reject(Error("Sign-in was cancelled."));
      };
      shell.openExternal(authUrl).catch((e) => {
        clearTimeout(timer);
        reject(e);
      });
    });
    return await list();
  } finally {
    client.close();
    if (auth === client) auth = null;
  }
}
const localOnlyMessage = "Try scroll, screenshot, open or label.";
function setupHandler(name, fn) {
  if (!waylandOnly) ipcMain.handle(name, fn);
}
const shortcuts = new LocalCommands();
// Keep overlay bounds and input transparency under XWayland. Hyprland handles
// actual input and capture, including native Wayland clients.
// GNOME does the same through its desktop portal.
const compositor = Boolean(driver.hypr || driver.gnome);
if (compositor) app.commandLine.appendSwitch("ozone-platform", "x11");
// Electron selects Wayland or X11 before running this file. Let the GNOME
// relaunch pass the original environment to Aether itself, once.
const relaunch =
  driver.gnome &&
  !process.argv.includes("--stop") &&
  !process.argv.some((arg) => arg.startsWith("--ozone-platform="));
const providerEnv = relaunch ? {} : takeProviderEnvironment(process.env);
const mac = process.platform === "darwin";
let bar,
  overlay,
  presence,
  setup,
  hotkey,
  onDevice,
  live,
  voice = false,
  busy = false,
  epoch = 0,
  previous,
  escapeTime = 0,
  escapeTimer,
  idleTimer,
  clearMarks,
  stopActiveWatch;
// A custom port means someone runs their own speech server.
let whisper = null;
const packagedPrograms = (name) =>
  app.isPackaged
    ? path.join(process.resourcesPath, name)
    : path.join(
        __dirname,
        "../vendor",
        name,
        (mac ? "mac" : "win") + "-" + process.arch,
      );
function packagedWhisper() {
  if (linux || process.env.OPENSKY_WHISPER_PORT) return;
  let speechModel;
  try {
    // A hand-edited file can't pick an unverified model: use the default.
    speechModel = modelFor(config.speechModel).name;
  } catch {
    console.warn("Unknown speech model in preferences. Using the default.");
  }
  const server = new WhisperServer(packagedPrograms("whisper"), {
    speechModel,
    // Hint words: only the person's own list and Aether's app names (D22).
    words: () => config.speechWords,
    apps: Object.keys(programs),
  });
  server.incomplete = !server.available();
  // From source, people may not have built it. An installed app always has it.
  if (server.incomplete && !app.isPackaged) return;
  whisper = server;
  usePackagedWhisper(server);
  ownWhisper(server);
}
// The speech server's process starts on first use; closing it ends it.
function ownWhisper(server) {
  resources.own("speech", () => server.close());
}
// The on-device model server (llama), the same way.
function ownOnDevice(local) {
  resources.own("on-device", () => local.close());
}
let config = {},
  configPath,
  shortcut,
  barReady = false,
  startedAtLogin = false;
let toBar = (...message) => bar.webContents.send(...message);
const ui = (name, data) => {
  if (timing && !timing.responded && name !== "busy" && name !== "media") {
    timing.responded = true;
    perf.record(timing.kind + ".firstResponse", perf.now() - timing.began);
  }
  // "release" and "reset" both make the bar stop sharing the screen.
  if (name === "release" || name === "reset") released();
  // Anything that takes over the bar ends speech first (app/speak.js).
  if (
    name === "reset" ||
    name === "cancel" ||
    (name === "review" && data) ||
    (name === "busy" && data)
  )
    silence();
  noteShown(name, data);
  // Before the bar steps aside for the first picture (ORB-3).
  if (name === "busy" && data) orb?.wake();
  const sent = bar && !bar.isDestroyed() && toBar("ui", name, data);
  if (uiState.messages[uiState.message(name, data)]) stateChanged();
  return sent;
};
// The interface state (app/ui-state.js), sent to the bar on its own "state"
// channel alongside the messages above. The pill shows it (pillState() in
// app/bar.js). It is worked out once the messages of one moment have all been
// sent (a stop sends "reset" and then its ending), so it describes where the
// bar ends up rather than each step on the way. It only reads: a mistake in it
// is counted and never touches a request.
let shownResult = null,
  shownStatus = "",
  heardWords = false,
  approvalShown = false,
  recordingShown = false,
  stateQueued = false,
  // Whether the ending being sent is a problem (see end()).
  endingProblem = true;
// Spoken replies (app/speak.js). `say` is sent to the bar for the reply of
// the request numbered `speechId`; the bar says it with Windows' own voice
// and reports "started" and "ended" with that number on "spoke". Only the
// current number counts, so a late report can't change newer work. Speech
// never approves anything, and nothing in it reaches a provider.
let speechId = 0,
  // The number of the reply sent to be said and not yet silenced, or 0.
  saying = 0,
  speakingNow = 0,
  // The request in progress was typed, not said.
  typedRequest = false,
  // The request in progress was said: an utterance was submitted. Apart from
  // `voice`, because push-to-talk closes the microphone before the reply.
  spokenRequest = false;
// Ends speech: the number moves on, so whatever the bar reports for the old
// reply is ignored. The bar silences itself on the same messages.
function silence() {
  speechId++;
  saying = 0;
  if (!speakingNow) return;
  speakingNow = 0;
  stateChanged();
}
function speakMode() {
  return ["off", "voice", "always"].includes(config.speak)
    ? config.speak
    : "voice";
}
// Whether the reply that ends the request in progress is said aloud: a
// request that was spoken, or any when the setting says always. Never while a
// question waits for the person.
function sayReply() {
  const mode = speakMode();
  if (mode === "off" || approvalShown || reviewing()) return false;
  // Everybody in the meeting could hear it, and so could Aether (MEET-15).
  if (meeting.running) return false;
  return mode === "always" || ((voice || spokenRequest) && !typedRequest);
}
const pauseShown = () => shownResult?.kind === "paused";
function endPause() {
  if (pauseShown()) ui("unpause");
}
function noteShown(name, data) {
  if (name === "end") {
    const { kind, text, notice, note } = data ?? {};
    shownResult = { kind, text, notice, note, problem: endingProblem };
  }
  if (name === "busy" && data) {
    shownResult = null;
    heardWords = false;
  }
  // Opening or closing the bar, or Stop, ends a pause on screen; the task
  // still waits.
  if (["opened", "unpause"].includes(name) && pauseShown())
    shownResult = { kind: "opened" };
  // Nor is a problem told any more once its Try again has nothing to repeat.
  else if (name === "unpause") shownResult = { kind: "note" };
  if (name === "status") shownStatus = typeof data === "string" ? data : "";
  if (name === "partial") heardWords = !!data;
  if (name === "review") approvalShown = !!data;
  if (name === "record") recordingShown = true;
  if (name === "end" || name === "reset" || (name === "busy" && !data)) {
    shownStatus = "";
    recordingShown = false;
  }
  if (name === "reset") approvalShown = heardWords = false;
}
// The task as the bar shows it. A task waiting for approval is shown as that
// only while the question is open: once it closes, Aether looks at the screen
// again before the task moves on, and the bar already shows it working. A
// paused task is shown as paused only while that pause is what the bar shows:
// not once a notice tells it ("Paused · The target changed") or the bar was
// opened again.
function shownTask() {
  const task = taskState();
  if (task?.status === taskStates.WAITING_FOR_APPROVAL && !approvalShown)
    return { ...task, status: taskStates.EXECUTING };
  if (
    task?.status === taskStates.PAUSED &&
    shownResult &&
    shownResult.kind !== "paused"
  )
    return null;
  return task;
}
function interfaceState() {
  const result = shownResult;
  return uiState.present({
    task: shownTask(),
    voice,
    heard: heardWords,
    approval: approvalShown,
    speaking: speakingNow !== 0,
    busy,
    executing: executing !== undefined || videoWatch?.taking === true,
    recording: recordingShown,
    watch: watchShown?.state,
    result: result && {
      kind: result.kind,
      ...(result.kind === "notice"
        ? { notice: result.notice }
        : { text: result.text }),
    },
    error: result?.kind === "notice" && result.problem,
    text: busy ? shownStatus : "",
    // A plan known before its first step has a total (“2 of 4”). Claude plans
    // as it goes, so its steps are only counted (“Step 3”).
    ...(planned && planned.task === tasks.current
      ? planned.whole
        ? { total: planned.total, step: planned.step }
        : { counted: true, step: planned.step }
      : {}),
  });
}
// The plan being run: a batch whose steps are all known before the first one
// runs. It is the `whole` plan when the person chose it and nothing ran before
// it. Set and cleared by runBatch(); the interface only reads it.
let planned = null;
// The bar's page loaded, the first time or again after a reload: it has
// nothing yet, so it gets the current state.
function barLoaded() {
  if (orb) toBar("ui", "rest", orb.resting);
  suggestWire?.loaded();
  behind?.loaded();
  stateChanged();
}
function stateChanged() {
  if (stateQueued) return;
  stateQueued = true;
  queueMicrotask(() => {
    stateQueued = false;
    try {
      const state = interfaceState();
      if (bar && !bar.isDestroyed()) toBar("state", state);
      // The working indicator (WORK-2): only while a task is in progress.
      const active = busy || executing !== undefined || reviewing();
      working?.update(state, active, stripWords);
      chat.guard(active || voice);
      settingsWindow.guard(active || voice);
      // A watch sends no input, and sees to the bar itself (WATCH-7).
      const atTask = (busy && !videoWatch) || executing !== undefined;
      if (process.platform === "win32" && bar && atTask !== barGuarded) {
        barGuarded = atTask;
        protectBar(!!videoWatch);
      }
      orb?.settle();
    } catch {
      perf.record("ui.state.failed", 1);
    }
  });
}
// The bar's screen stream: opened by the first capture of a task or voice
// session, released when it ends (finish(), stop() and quit). `capture.open`
// times a request that has to open it, until the first frame is back;
// `capture.release` times the release on this side, and counts releases.
let streamOpen = false,
  streamOpening = null,
  // The task's target display the bar's stream was answered for, or null
  // when it was answered for the primary display with no target (always, with
  // multiDisplay off).
  streamDisplay = null;
function released() {
  streamDisplay = null;
  if (!streamOpen && !streamOpening) return;
  const done = perf.start("capture.release");
  streamOpen = false;
  streamOpening = null;
  done();
}
// Timing of the request in progress: local, workflow or model. Only the kind
// and durations are kept, never the words.
let timing = null;
function timeCommand(kind) {
  timing = { kind: "command." + kind, began: perf.now() };
}
function timeEnd() {
  if (timing) perf.record(timing.kind + ".total", perf.now() - timing.began);
  timing = null;
}
// What the menu says while something happens.
let doingNow = "";
const status = (text) => {
  doingNow = text;
  ui("status", withQueue(text));
};
// The pill's progress for the queue (Phase 7A): how many tasks wait behind
// this one, in the status text it already shows. Nothing takes focus.
function withQueue(text) {
  const count = book(() => tasks.waiting().length) ?? 0;
  // Which task this request joined (SORT-6), while it is in front.
  if (text) text = routing.label(text);
  if (!count || typeof text !== "string" || !text) return text;
  return text + " · " + tr("{count} queued", { count });
}
// Until when the next task in the queue leaves an answer or a problem on screen
// (QUEUE-1). The bar says when the person closed an answer before that.
let readUntil = 0;
// Show how a request ended: “done”, “reply”, “paused”, “missed” or “notice”.
// A notice is a problem unless `problem` is false (an update offer, a setting
// explained): the interface state shows only a problem as an error.
// `note` is a small line under a reply: what it is based on. It is said after the
// reply.
function end(kind, data, { problem = true, note } = {}) {
  endingProblem = problem;
  const away = chatAway();
  readUntil =
    kind === "reply"
      ? Date.now() + Math.min(30000, 4000 + 50 * String(data).length)
      : kind === "notice" || away
        ? Date.now() + 3000
        : 0;
  ui("end", {
    kind,
    ...(kind === "notice" ? { notice: data } : { text: data }),
    ...(note ? { note } : {}),
    ...(away ? { chat: true } : {}),
  });
  endingProblem = true;
  if (kind === "reply" && typeof data === "string") {
    const text = sayReply()
      ? speak.forSpeech(data, { tail: tr(speak.tail) })
      : "";
    if (text && bar && !bar.isDestroyed()) {
      silence();
      saying = speechId;
      toBar("say", { id: speechId, text: note ? text + " " + note : text });
    }
  }
  // The practice in setup moves on when a request has worked.
  setup?.ended(kind);
}
// Messages reach us with their gaps filled in. Keep the original to tell what
// went wrong.
const originals = new Map();
const trace = (text, values) => {
  const out = tr(text, values);
  if (originals.size > 200) originals.clear();
  originals.set(out, text);
  return out;
};
// The request as it was typed or heard, so nobody has to repeat it.
let request = "",
  acted = false;
// The task record (app/task.js), and the person's words for the request in
// progress.
// Every move, step start and verdict of a task also keeps its checkpoint
// (P4b, app/checkpoint.js) in the local store. A checkpoint that can't be
// written changes nothing about the task.
// Only a model's steps are kept, so a quick command or a saved workflow
// never opens the store. A saved procedure's run has a parent, and leaves its
// times there.
const tasks = new Tasks({
  // False only when a model's step couldn't be written ahead: Task#start
  // then refuses it (CHECKPOINT-5).
  moved: (task) => {
    if (chatOver(task)) queueMicrotask(() => book(() => tellChat(task)));
    if (
      checkpoints ||
      task.resumed ||
      task.parent ||
      task.steps.some((step) => !step.own) ||
      (task.step && !task.step.own)
    )
      try {
        return marks().moved(task) !== false;
      } catch {
        return false;
      }
    return true;
  },
  // The queue's two settings (Phase 7A), read when they are needed; a bad
  // value falls back to its default there.
  limits: {
    background: () => config.queueBackground,
    claude: () => config.queueClaude,
  },
});
// ---- tasks from the chat window (CHAT-10 to CHAT-13) ----
// `task.chat` is what a message sent as Use my PC brought: { pasted, mixed,
// pastes, answer, waits, done }. In memory only, and never part of a record.
// `local` is set on it once this PC served it, or a server's answer came: then
// Claude never gets it with a later message.
const chatOver = (task) =>
  !!task?.chat &&
  !task.chatTold &&
  (task.done || task.status === taskStates.PAUSED);
// The task in front just ended and it did something, so the chat waits on the
// taskbar: the bar's result has the way back.
const chatAway = () =>
  chatOver(tasks.current) && (tasks.current.steps.length > 0 || !chat.window);
// What came of it, for the chat, once the bar has been told as well.
function tellChat(task) {
  if (!chatOver(task)) return;
  task.chatTold = true;
  // A volume key leaves the answer before it on screen (pressSound()).
  const shown = task === tasks.current && !task.chat.quiet ? shownResult : null;
  const notice = shown?.notice;
  // One that did nothing covers nothing: the chat comes back by itself.
  if (!task.steps.length) chat.back();
  task.chat.done({
    text: notice
      ? notice.title + ". " + notice.text
      : task.status === taskStates.CANCELLED
        ? tr("Stopped.")
        : (shown ? shown.text : task.reason) ||
          (task.status === taskStates.COMPLETED
            ? tr("Done")
            : tr("That didn’t work.")),
    note: shown?.note,
    screen: task.screenshots > 0,
    web: task.chat.web === true,
    local: task.chat.local === true,
    // Stopped while it still waited its turn.
    unused: !task.chat.began,
  });
}
// One that waits and is put on hold can stand for hours, so the chat goes on.
// Its outcome still comes after the person's Resume.
function tellHeld() {
  for (const { chat: work, held } of tasks.waiting()) {
    if (work && held && !work.held)
      work.done({
        text: tr("On hold. Press Resume in the bar’s task list."),
        local: work.local === true,
        unused: true,
      });
    if (work) work.held = held;
  }
}
// Text that is pasted or that Claude wrote in the chat, which the task in front
// works with, or null. Claude gets it as untrusted data. With it, the task is
// asked about at least when it matters and is never autonomous (ASK-14).
function brought() {
  const { pasted, mixed, pastes, answer } = tasks.current?.chat ?? {};
  if (!pasted && !answer) return null;
  return {
    ...(mixed ? { requestPasted: true } : {}),
    ...(pastes.length ? { pasted: pastes } : {}),
    ...(answer ? { chatAnswer: answer } : {}),
  };
}
// What comes of the task in front may hold a fact of this PC or a server's words.
function staysHere() {
  const work = tasks.current?.chat;
  if (work) work.local = true;
}
let checkpoints = null;
// The checkpointHours setting (app/options.js), checked again here: a
// hand-edited preferences file can't make a checkpoint last for ever.
function checkpointHours() {
  const hours = config.checkpointHours;
  return Number.isInteger(hours) && hours >= 1 && hours <= 168
    ? hours
    : checkpoint.DEFAULT_HOURS;
}
// The one local store (app/store.js), made on first use, after start-up has
// moved the user data folder. Checkpoints and the device journal share it.
let localStore = null;
function stored() {
  localStore ??= createStore({ dir: app.getPath("userData") });
  return localStore;
}
function marks() {
  checkpoints ??= checkpoint.createCheckpoints({
    store: stored(),
    hours: checkpointHours,
    // The program in front, as a bare file name ("notepad.exe"). Null when
    // it can't be told.
    front: () => frontApp()?.id ?? null,
    onProblem: (reason) => console.warn("Checkpoint: " + reason),
  });
  return checkpoints;
}
// The checkpoint the person chose to carry on (the bar's Carry on, and only
// that). The next request takes it; anything else forgets it.
let resuming = null;
// Aether restarted with a task paused: the bar says so once, when it opens.
let restartNotice = false;
let objective = "";
// Claude's last batch: its task, its steps' actions, how far it got, each
// tracked step's verdict and the last decision recovery made about one of
// them. And whether finish() should show the uncertain-result notice because
// recovery put the step to the person.
let lastJudged = null,
  askPerson = false;
// The step a different approach must replace, from recovery's last "replan".
// It waits, across batches that send no input (a wait, a label), until a
// step that does takes it (D5).
let pendingReplan = null;
const paused = (message) => ({
  title: tr("Paused"),
  text: message.replace(/^[^·]+· /, ""),
  left: { label: tr("Stop"), act: "stop" },
  right: { label: tr("Carry on"), act: "carry" },
});
function problem(message) {
  const original = originals.get(message) || message;
  if (original === "Action cancelled") {
    if (!answered || answered.why === "stop") return;
    return end("notice", unanswered(answered.why, answered.effect, tr));
  }
  if (original === "Paused · You took control")
    return end("paused", tr("Paused. You took over."));
  // There is nothing to carry on, set up or switch to in local-only mode.
  if (waylandOnly)
    return end("notice", {
      title: tr(
        original.startsWith("Paused · ") ? "Paused" : "That didn’t work",
      ),
      text: original.startsWith("Paused · ")
        ? tr(message).replace(/^[^·]+· /, "")
        : tr(message),
      right: { label: tr("OK"), act: "dismiss" },
    });
  if (original.startsWith("Paused · ") || original === "Cancelled")
    return end("notice", paused(tr(message)));
  end(
    "notice",
    trouble(message, {
      original,
      connection: provider(),
      platform: process.platform,
      tr,
    }),
  );
}
const primary = () => screen.getPrimaryDisplay();
// The display a model's task works on, with the arrangement of displays it
// was chosen in (the multiDisplay setting, off by default). Null means the
// primary display, as before the setting existed: for Level 1 commands, voice
// sessions, GNOME, other compositors, and whenever the setting is off. A
// control map ("show numbers") and the numbered choices made from it share
// one target.
let aim = null;
const target = () => aim?.display ?? primary();
const toScreenRect = (rect) => screen.dipToScreenRect(null, rect);
const targetChanged = "Paused · The target changed. Ask again.";
// On Windows the display that holds the window in front, by its physical
// rect from the input driver. Strict: a window that is missing, off every
// display, split evenly between two, or on a display without a usable frame
// or a unique id picks nothing, and the request is refused rather than
// guessed.
function windowDisplay(list) {
  const options = { physical: true, strict: true, toScreenRect };
  const display = displays.targetDisplay(
    list,
    driver.foregroundBounds(),
    options,
  );
  const frame = displays.frame(display, options);
  if (
    !frame ||
    !Number.isSafeInteger(display.id) ||
    display.id === -1 ||
    list.filter((d) => d.id === display.id).length !== 1
  )
    throw Error(targetChanged);
  return { display, frame, arrangement: displays.arrangement(list) };
}
// Picked at the start of a typed request a model serves (or a control map),
// once the window the person came from has the keyboard back: the display
// that holds that window. On Windows with more than one display, the input
// driver's rect of the window in front decides, strictly (windowDisplay);
// without that driver call, the focus helper says where the window is.
// Elsewhere, or when the helper can't say, the display nearest the pointer.
// Failing both, the primary display.
async function pickAim() {
  aim = null;
  if (config.multiDisplay !== true || driver.gnome || compositor || waylandOnly)
    return;
  const all = screen.getAllDisplays();
  const main = primary();
  if (
    process.platform === "win32" &&
    typeof driver.foregroundBounds === "function" &&
    all.length > 1
  ) {
    // The bar or Settings has the keyboard: the window in front is
    // Aether's own.
    if (ownFocused()) throw Error(targetChanged);
    aim = { ...windowDisplay(all), foreground: true };
    return;
  }
  let display = null;
  if (process.platform === "win32" && access.focus)
    try {
      const at = await access.focus();
      if (at?.frame)
        display = displays.targetDisplay(all, at.frame, {
          primary: main,
          physical: true,
          toScreenRect,
        });
    } catch {}
  if (!display)
    try {
      display = screen.getDisplayNearestPoint(screen.getCursorScreenPoint());
    } catch {}
  const known = display && all.find((d) => d.id === display.id);
  if (!known || !displays.frame(known)) display = main;
  else display = known;
  aim = { display, arrangement: displays.arrangement(all) };
}
// Whether the displays are still arranged as when the target was chosen.
const aimHolds = () =>
  !aim ||
  displays.sameArrangement(
    aim.arrangement,
    displays.arrangement(screen.getAllDisplays()),
  );
// The task's display moved, went or gained a neighbour: the same rule and
// words as a display change event (displayChanged).
function aimMoved() {
  if (aimHolds()) return false;
  stop(tr("Display changed. Ask again."));
  return true;
}
// A Windows target chosen by the window in front holds only while that
// window is still on the same display, with the same frame. Checked before
// every capture and input step (keepOut) and when a picture comes back.
function aimInFront() {
  if (!aim?.foreground) return;
  const now = windowDisplay(screen.getAllDisplays());
  if (
    now.display.id !== aim.display.id ||
    JSON.stringify(now.frame.physical) !== JSON.stringify(aim.frame.physical) ||
    !displays.sameArrangement(now.arrangement, aim.arrangement)
  )
    throw Error(targetChanged);
}
// Lets go of the target, and of a share still being answered for it.
function dropAim() {
  if (!aim) return;
  aim = null;
  sharing.end();
}
// On GNOME the person picks which display to share.
const shared = () => {
  if (!driver.gnome) return target();
  const display = portalDisplay(screen.getAllDisplays(), driver.portal.bounds);
  if (!display) throw Error("Can't verify the display selected in GNOME.");
  return display;
};
const apiKey = () => readKey(provider(), config, safeStorage, providerEnv);
// Apps Aether never looks at or controls (app/exclusions.js): the defaults,
// less the ones the person took off, plus the ones they added. A saved list
// that isn't valid is ignored, so a damaged file keeps every default on. The
// list and the name of the app in front stay on this computer: neither is
// ever part of a request to a model.
//
// Each addition is checked on its own, so one that isn't valid doesn't drop
// the others, and the first 200 valid ones are kept. A list of removals that
// isn't valid is ignored whole, which keeps every default on. The Windows
// sign-in and permission prompts and the Mac password apps can't be taken
// off at all.
const alwaysExcluded = [
  "consent.exe",
  "credentialuibroker.exe",
  "com.apple.keychainaccess",
  "com.apple.passwords",
];
function savedAdditions() {
  if (!Array.isArray(config.excludedApps)) return [];
  const out = [];
  for (const value of config.excludedApps) {
    if (out.length >= 200) break;
    if (!exclusions.valid([value])) continue;
    const [name] = exclusions.validate([value]);
    if (!out.includes(name)) out.push(name);
  }
  return out;
}
// The removals that take effect: none from a list that isn't valid, and
// never one that can't be taken off.
function savedRemovals() {
  const list = config.excludedAppsRemoved;
  if (!Array.isArray(list) || !exclusions.valid(list)) return [];
  return exclusions
    .validate(list)
    .filter((name) => !alwaysExcluded.includes(name));
}
function excludedList() {
  const added = savedAdditions();
  const removed = savedRemovals();
  try {
    return exclusions.merge(exclusions.defaults, added, removed);
  } catch {
    return [...exclusions.defaults];
  }
}
// When an excluded app was last seen in front, and what it is called.
let excludedSeen = -Infinity,
  excludedName = "";
// The epoch a refusal ended. A request that fails afterwards, because its
// capture or input was refused, adds no second message.
let refusedEpoch = null;
// Whether the app in front must be left alone, before a capture ("capture")
// or before input ("input"). The answer names the app for the message.
//
// An app that can't be named is allowed, as before: Linux can't name any, and
// Windows and macOS sometimes can't for a moment while focus moves. The one
// exception: on Windows and macOS a capture is refused while nothing can be
// named within 2 seconds of an excluded app being in front, so a flicker as it
// closes or loses focus can't leak a frame of it. Input isn't held to that,
// because each step checks the app again just before it is sent.
function excludedNow(kind, front = frontApp()) {
  const result = exclusions.excluded(front, excludedList(), process.platform);
  if (result.excluded) {
    excludedSeen = Date.now();
    excludedName = result.name;
  }
  const strict =
    kind === "capture" &&
    (process.platform === "win32" || mac) &&
    result.unknown === true &&
    Date.now() - excludedSeen < 2000;
  if (!exclusions.mustRefuse(result, { strict })) return null;
  return exclusions.reason(result.excluded ? result.name : excludedName);
}
// Ends the request with a plain message. Nothing is captured and no input is
// sent; the caller throws the returned error so nothing after it runs.
function refuseFor({ template, name }) {
  const watched = unsentWatch();
  const text = tr(
    watched
      ? "{name} came to the front, so Aether stopped watching. It never looks at {name}."
      : template,
    { name },
  );
  stop();
  refusedEpoch = epoch;
  end("notice", {
    title: tr("This app is protected"),
    text,
    ...(watched ? { note: tr(watchUnsent) } : {}),
    right: { label: tr("OK"), act: "dismiss" },
  });
  if (watched) ui("draft", watched.input);
  return Error(text);
}
function keepOut(kind) {
  leaveAlone(kind);
  aimInFront();
}
function leaveAlone(kind) {
  const reason = excludedNow(kind);
  if (reason) throw refuseFor(reason);
}
// Steps that send input to the app in front. Volume and media keys from the
// person's own command go to the system, so they still work in front of an
// excluded app; minimising or maximising its window does not.
const systemOnly = [
  "volumeup",
  "volumedown",
  "volumemute",
  "playpause",
  "nexttrack",
  "previoustrack",
];
const inputActions = [
  "move",
  "click",
  "double_click",
  "right_click",
  "scroll",
  "press",
  "type",
];
function sendsInput(step, localOnly) {
  if (!inputActions.includes(step?.action)) return false;
  return !(
    localOnly &&
    step.action === "press" &&
    systemOnly.includes(String(step.text).trim().toLowerCase())
  );
}
const access = platformAccess();
const guard = new Guard({
  access,
  // The target display, in the space the platform's helpers report places in.
  bounds: () => {
    if (
      compositor ||
      (mac && !systemPreferences.isTrustedAccessibilityClient(false))
    )
      return null;
    // A Windows target chosen by the window in front keeps the very frame
    // it was chosen with.
    if (aim?.frame) return aim.frame.physical;
    const display = target();
    if (mac) return display.bounds;
    if (linux && display.scaleFactor !== 1) return null;
    return linux
      ? display.bounds
      : (displays.frame(display, { toScreenRect })?.physical ?? null);
  },
  showLabel: mark,
  read: () => media("frame"),
  front: frontApp,
  approve: async (proposal) => {
    // Autonomous mode: only the policy's own decision, while it is live,
    // skips this question (AUTO-3). Anything else asks as before.
    const decided = autonomy.decide(proposal);
    if (!brought() && autonomy.allows(decided)) return "autonomous";
    autonomy.note({
      tool: "desktop." + proposal?.step?.action,
      outcome: "asked",
    });
    let keyboard = false,
      clicked = false,
      touched = false;
    const spoken = await canHearAnswer(proposal.signal);
    const front = mac ? keepFront({ read: frontApp, delay }) : null;
    let allowed;
    try {
      allowed = await approve(proposal, tr, {
        display: shared(),
        // The bar's own place, when it is on the display being reviewed.
        anchor: driver.gnome
          ? undefined
          : reviewAnchor(screen, bar, layout, target()),
        ...approvalKeys(),
        listen: spoken ? listenForAnswer : undefined,
        onEnd: (why, question) => {
          answered = { why, question, effect: proposal.kind };
        },
        onStop: () => personStop(),
        onVisible: (visible) => {
          ui("review", visible);
          visibility.review(visible);
        },
        onClick: (allow) => {
          touched = true;
          clicked = allow;
        },
        onShortcut: () => {
          keyboard = true;
        },
      });
      // Only a click in the question moves the keyboard. After a timeout the
      // person may be typing in the bar.
      // Clicking its text brings Aether forward too, whatever answers it.
      const forward = () => !bar.isFocused() && frontApp()?.pid === process.pid;
      if (front && (touched || forward())) {
        await front.restore(proposal.signal);
        // The bar couldn't hide again while it had the keyboard.
        visibility.review(false);
      }
    } finally {
      // Also when the question couldn't be shown.
      front?.stop();
    }
    if (allowed && keyboard && driver.waitForApprovalRelease)
      await waitKeys(driver.waitForApprovalRelease, {
        signal: proposal.signal,
      });
    // The click on Allow belongs to the review. Subsequent input still pauses.
    if (allowed && driver.gnome && !proposal.signal.aborted)
      await driver.reviewed();
    return allowed && (clicked ? "click" : keyboard ? "keys" : true);
  },
  clicks: personClicks,
  strokes: () => driver.strokes?.(ownKeys()),
  jumps: () => driver.jumps?.(ownKeys()),
  inFront: frontNow,
  person: personFront,
  tall: () => target().bounds.height,
  autonomous: () => autonomy.active(),
  reviewMode: () => {
    const level = reviewMode();
    return level === "never" && brought() ? "matters" : level;
  },
  patchMatches,
});
// The Windows UI Automation and keyboard helpers (the worker on a Mac), the
// keyboard one too, which stays ready between requests.
resources.own("windows-helper", () =>
  guard.access.dispose ? guard.access.dispose() : guard.access.close(),
);
// Read-only facts about this computer, from a second Windows helper of the
// same kind (Q6). It starts on the first device question, never ahead of
// time, and leaves after a minute without one.
const deviceHelper = createDevice();
resources.own("device-helper", () => deviceHelper.close());
// Tier 1 changes (DM2), from a third helper of the same kind, started on the
// first change. A change is written ahead in the device journal
// (app/device/journal.js) without its values (DEVICE-11); a journal that
// can't be written changes nothing. An intended change with no outcome is
// marked unknown the first time the journal is used after a start. A
// display setting waits 15 seconds in the approval window for Keep and is
// put back otherwise (DEVICE-15).
let deviceJournal = null;
function journalled() {
  if (!deviceJournal) {
    deviceJournal = createJournal(stored());
    try {
      deviceJournal.settle();
    } catch {}
  }
  return deviceJournal;
}
const deviceChanges = createChanges({
  helper: createChanger(),
  openSettings: (uri) => shell.openExternal(uri),
  journal: {
    intend: (entry) => journalled().intend(entry),
    finish: (intent, result) => journalled().finish(intent, result),
  },
  confirm: (words, { signal } = {}) =>
    deviceReview(words, signal, { wait: words.seconds * 1000 }),
  tr,
});
resources.own("device-changer", () => deviceChanges.close());
// Tier 2 operations (DM3), from a fourth helper of the same kind, started on
// the first one: shown first as a frozen plan in the approval window, then
// done once, within 60 seconds (DEVICE-16 to DEVICE-20).
const deviceTier2 = createTier2({
  helper: createTier2Helper(),
  journal: {
    intend: (entry) => journalled().intend(entry),
    finish: (intent, result) => journalled().finish(intent, result),
  },
  allowed: () => config.deviceAllow ?? [],
  tr,
});
resources.own("device-tier2", () => deviceTier2.close());
// Phase 6 (K5, K6, PRODUCT.md MCP-1 to MCP-14): the person's own MCP
// servers (app/mcp). Made when first needed; nothing starts until a typed
// add or a call the person allows, and every program ends with its call.
let mcpServers = null;
function mcp() {
  mcpServers ??= createLocalMcp({
    dir: app.getPath("userData"),
    review: (words, signal) => deviceReview(words, signal),
    journal: {
      intend: (entry) => journalled().intend(entry),
      finish: (intent, result) => journalled().finish(intent, result),
    },
    // A tool the person marked read-only runs without asking in any mode
    // (MCP-8); autonomous mode only records each call (AUTO-8, AUTO-10).
    // Every other tool asks in the approval window, autonomous or not.
    noted: (entry) => autonomy.note(entry),
    tr,
  });
  return mcpServers;
}
resources.own("mcp", () => mcpServers?.close());
// The bar's typed words about servers, one at a time (MCP-2).
async function mcpWords(words) {
  if (words.act === "show") return void openSettingsWindow("servers");
  if (busy || executing !== undefined || reviewing())
    return end("note", tr("Finish or stop the current task first."));
  const said = await mcp()
    .words(words)
    .catch(() => tr("Aether couldn’t do that."));
  end("note", said ?? tr("Aether couldn’t do that."));
}
// The Device sheet and playbooks (DM4, DM6, PRODUCT.md DEVICE-21 to
// DEVICE-31): app/device/screen.js and app/device/playbooks.js. The sheet's
// buttons come on the bar's "task" message; facts are read only while it
// says it is showing. A playbook is made or changed only from the bar's
// typed words, shown whole in the approval window before it runs, and each
// step still goes through the registry and its own tier.
let playbookStore = null;
function playbooks() {
  playbookStore ??= createPlaybooks({ store: stored() });
  return playbookStore;
}
// A fact for the sheet comes through deviceAnswer(), as a question would.
const deviceScreen = createDeviceScreen({
  fact: (kind) => deviceAnswer({ tool: "device." + kind, args: {} }),
  journal: { list: () => journalled().list() },
  lastChange: () => deviceChanges.lastTool(),
  playbooks: {
    list: () => playbooks().list(),
    remove: (id, options) => playbooks().remove(id, options),
  },
  send: (view) => ui("device", view),
  tr,
});
// Modes (DM7, PRODUCT.md DEVICE-32 to DEVICE-38): app/device/modes.js.
// Started, left and set up only from the bar's typed words, shown first in
// the approval window; each change runs as the person's own Tier 1 words.
// A close is only for an app the person named for that mode at set-up, and
// still goes through the Tier 2 plan, which checks the app again.
let modeStore = null;
function modes() {
  modeStore ??= createModes({
    store: stored(),
    read: (tool) => deviceChanges.current(tool),
    change: (call) => changeOutcome(call, { source: "owner" }),
    confirm: (words) => deviceReview(words),
    describe: (call) => changePreview(call.tool, call.args, tr),
    close: (app, signal) => modeClose(app, signal),
    tr,
  });
  return modeStore;
}
// What a mode on now holds; nothing when the store can't be read.
function modeHolds() {
  return (
    book(() => modes().holds()) ?? {
      mode: null,
      lowResource: false,
      quiet: false,
    }
  );
}
async function modeClose(app, signal) {
  const on = modes().active();
  if (!on || !modes().mayClose(on, app))
    return { text: null, outcome: "refused" };
  const prepared = await deviceTier2.prepare(
    { tool: "apps.close", args: { app } },
    { source: "owner", signal },
  );
  if (!prepared.plan || !deviceTier2.approve(prepared.plan))
    return { text: prepared.text ?? null, outcome: "refused" };
  return deviceTier2.perform(prepared.plan, { signal });
}
async function modeWords(words) {
  if (process.platform !== "win32")
    return end("note", tr("Aether changes device settings on Windows only."));
  const done =
    words.act === "closes"
      ? book(() =>
          modes().setCloses(words.name, words.apps, { origin: "typed" }),
        )
      : await (
          words.act === "enter"
            ? modes().enter(words.name, { origin: "owner" })
            : modes().leave({ origin: "owner" })
        ).catch(() => null);
  deviceScreen.refresh();
  // Gaming mode holds lowResource: no spare Claude process (D18).
  if (modeHolds().lowResource) everyClaude((each) => each.dropSpare());
  meeting.check();
  end("note", done?.text ?? tr("Aether couldn’t save that."));
}
// Skills (Phase 6, app/skills/*, PRODUCT.md SKILL-1 to SKILL-14): added,
// changed and removed only by the person's typed words or the Settings
// window's Skills page, each shown whole in the approval window first. Their
// words reach Claude only as untrusted data; "run skill" is a workflow run.
let skillLibrary = null;
const skillsLibrary = () =>
  (skillLibrary ??= createSkills({
    store: stored(),
    dir: app.getPath("userData"),
    review: (words) => deviceReview(words),
    // Built-in tools plus the person's MCP servers' tools (MCP-1), so a
    // skill may list mcp.<server>.<tool> once that server is set up.
    tools: {
      get: (name) => skillTools().get(name),
      has: (name) => skillTools().has(name),
      check: (...call) => skillTools().check(...call),
    },
    tr,
  }));
const skillTools = () => book(() => mcp().registry()) ?? registry;
let skillWire = null;
const skillsWired = () =>
  (skillWire ??= createSkillWiring({
    skills: skillsLibrary(),
    note: (text) => end("note", text),
    pick: async () => {
      const picked = await dialog.showOpenDialog(settingsWindow.window, {
        title: tr("Add a skill"),
        properties: ["openDirectory"],
      });
      return picked.canceled ? null : (picked.filePaths[0] ?? null);
    },
    busy: () => busy || !!executing,
    tr,
  }));
const skillsFor = (text) =>
  book(() =>
    skillsLibrary().forRequest(text, checkpoint.appKey(frontApp()?.id ?? null)),
  ) ?? [];
// My notes (M2, app/notes.js, PRODUCT MEMORY-1 to MEMORY-14): a plain list
// the person writes, by typed bar words or the Settings window's My notes
// page only. Claude gets up to 5 of them per request as untrusted data
// (the reader below: never a private one, none while off). Delete and export go
// through Stored data, which asks first.
let notesWire = null;
const notesWired = () =>
  (notesWire ??= createNotes({
    store: stored(),
    isOff: () => config.notesOff === true,
    setOff: (value) => change("notesOff", value),
    mayAsk: () => config.suggestNotes !== false,
    setAsk: (value) => change("suggestNotes", value),
    storedData: storedDataOf(),
    note: (text) => end("note", text),
    tr,
  }));
const notesFor = (text) =>
  book(() =>
    notesWired().forRequest(text, checkpoint.appKey(frontApp()?.id ?? null)),
  ) ?? [];
// One playbook, as the person's own request. Reads go through
// deviceAnswer(); Tier 1 steps run as the person's own words (the approval
// window has just shown the whole list); Tier 2 steps show their own plan
// and ask again, as showThenDo() does.
async function startPlaybook(id, signal) {
  if (process.platform !== "win32")
    return tr("Aether changes device settings on Windows only.");
  const result = await runPlaybook(playbooks().find(id), {
    confirm: (words) => deviceReview(words, signal),
    read: async (call) => {
      const said = await readDevice(
        registry.check(call.tool, call.args),
        signal,
      );
      return signal?.aborted ? { text: null, outcome: "refused" } : said;
    },
    change: (call) => changeOutcome(call, { source: "owner" }, signal),
    second: (call) => secondOutcome(call, signal),
    signal,
    tr,
  });
  deviceScreen.refresh();
  return result.text;
}
// "run playbook <name>": the playbook it names, or none.
function playbookCall(input) {
  const words = playbookRun(input);
  if (!words) return undefined;
  return { playbook: book(() => playbooks().byName(words.name))?.id ?? "" };
}
const playbookProblems = {
  origin: "To make or change a playbook, type it in the bar.",
  name: "Use a short name with letters, numbers, spaces or hyphens.",
  taken: "A playbook with that name already exists.",
  missing: "There’s no playbook with that name.",
  builtin:
    "Built-in playbooks can’t be changed. Make your own with “new playbook”.",
  steps: "Give at least one step after the colon.",
  many: "A playbook has at most 12 steps.",
  order: "Locking can only be the last step.",
  full: "Aether keeps at most 50 playbooks. Delete one first.",
};
// The person's own typed "new playbook …", "edit playbook …" or "delete
// playbook …". Only the bar's typed command calls this.
function playbookWords(words) {
  if (words.act === "delete") {
    const found = book(() => playbooks().byName(words.name));
    const removed =
      found && !found.builtin
        ? book(() => playbooks().remove(found.id, { origin: "typed" }))
        : null;
    deviceScreen.refresh();
    return end(
      "note",
      removed?.ok
        ? tr("Deleted “{name}”.", { name: removed.name })
        : tr(
            found?.builtin
              ? playbookProblems.builtin
              : playbookProblems.missing,
          ),
    );
  }
  const options = { name: words.name, phrases: words.phrases, origin: "typed" };
  const done = book(() =>
    words.act === "edit"
      ? playbooks().edit(options)
      : playbooks().save(options),
  ) ?? { ok: false };
  if (!done.ok) {
    const text =
      done.reason === "step"
        ? tr(
            "Aether can’t use “{words}” as a playbook step. Nothing was saved.",
            {
              words: done.phrase,
            },
          ) +
          " " +
          tr(
            "Steps it can use: volume, mute, mic mute, brightness, Wi-Fi, Bluetooth, hotspot, power plan, lock, clean temporary files, empty the Recycle Bin and the six checks.",
          )
        : tr(playbookProblems[done.reason] ?? "Aether couldn’t save that.");
    return end("note", text);
  }
  end(
    "note",
    tr(
      words.act === "edit"
        ? "Changed “{name}”: {count} steps."
        : "Saved “{name}” with {count} steps.",
      { name: done.name, count: done.count },
    ),
  );
  deviceScreen.refresh();
}
// The sheet's Undo and Run: the person's own request, with every review it
// always has. Nothing starts while another task is at work.
function deviceButton(handed) {
  if (!handed) return;
  if (busy || executing !== undefined || reviewing())
    return end("note", tr("Finish or stop the current task first."));
  void ask(handed.words, { call: handed.call });
}
// Showing Aether how to do something (Phase 8A, PRODUCT.md LEARN-1 to
// LEARN-9). Only the bar's typed command starts it; Stop, the emergency stop,
// closing the bar and quitting end it. Events live in app/record/session.js,
// in memory. Stop and the time limit hand a draft to app/record/procedures.js
// (8B, 8C): a preview in the task list, saved only by the person's own typed
// "save this as <name>" (LEARN-15 to LEARN-20).
const recording = createRecording({
  watch: createWatch(),
  excludedList: () => excludedList(),
  platform: process.platform,
  onChange: (view) => recordingChanged(view),
  onDraft: (draft) => learnedDraft(draft),
});
resources.own("recording", () => recording.cancel("quit"));
let learnedStore = null;
function learned() {
  learnedStore ??= createLearned({
    store: stored(),
    onChange: () => showTasks(),
  });
  return learnedStore;
}
function learnedDraft(draft) {
  const offered = book(() => learned().offer(draft)) ?? { ok: false };
  if (!offered.ok)
    return end(
      "note",
      tr("Nothing Aether can repeat was recorded. Nothing was saved."),
    );
  end(
    "note",
    tr(
      "Aether learned {count} steps. Look them over in Tasks, then type “save this as” and a name.",
      { count: offered.steps },
    ),
  );
  showTasks(true);
}
const learnProblems = {
  none: "There is nothing to save. Type “watch how I do this” first.",
  unseen: "Look the steps over in Tasks first.",
  name: "Use a short name with letters, numbers, spaces or hyphens.",
  taken: "A procedure with that name already exists.",
  full: "Aether keeps at most 200 procedures. Delete one first.",
};
// The person's own typed "save this as <name>" or "discard this", only while
// a preview is waiting. Only the bar's typed command calls this.
function learnedWords(words) {
  if (words.act === "discard") {
    book(() => learned().discard());
    return end("note", tr("Discarded. Nothing was saved."));
  }
  const saved = book(() =>
    learned().save({ name: words.name, origin: "typed" }),
  ) ?? { ok: false };
  if (!saved.ok)
    return end(
      "note",
      tr(learnProblems[saved.reason] ?? "Aether couldn’t save that."),
    );
  end("note", tr("Saved “{name}”.", { name: saved.name }));
  showTasks();
}
// Running a learned procedure, its blanks, the step editor, the dry run and
// versions (8C second part, 8D, LEARN-21 to LEARN-30). Made when the person
// first asks for one; a run starts only from their typed "run <name>" or
// their click on Run, through runLearned() below.
let replayWire = null;
function procedureRuns() {
  replayWire ??= createReplayWiring({
    learned: learned(),
    tr,
    refresh: (open) => showTasks(open),
    note: (text) => end("note", text),
    start: (prepared) =>
      void run(tr("Run {name}", { name: prepared.plan.name }), {
        learned: prepared,
      }),
    tryOut: (plan) => tryLearned(plan),
  });
  return replayWire;
}
let watchShown = null;
function recordingChanged(view) {
  const { ended, steps, ...shown } = view;
  watchShown = ended || shown.state === "idle" ? null : shown;
  ui("watch", watchShown);
  // A draft goes to learnedDraft(); only an empty ending says so here.
  if ((ended === "stop" || ended === "limit") && !steps)
    end(
      "note",
      ended === "limit"
        ? tr("Recording stopped at the time limit. Nothing was saved.")
        : tr("Recording stopped. Nothing was saved."),
    );
  else if (ended === "lost" || ended === "protocol")
    end("note", tr("Recording stopped. Nothing was saved."));
}
async function startRecording() {
  if (process.platform !== "win32" || waylandOnly)
    return end("note", tr("Recording what you do works on Windows only."));
  if (busy || executing !== undefined || reviewing())
    return end("note", tr("Finish or stop the current task first."));
  const result = await recording.start({ origin: "owner" });
  if (result.ok || result.reason === "busy" || result.reason === "stopped")
    return;
  if (result.reason === "excluded")
    return end("note", tr("Aether doesn’t record {name}.", result));
  if (result.reason === "none")
    return end("note", tr("No window was chosen. Nothing was recorded."));
  end("note", tr("Recording isn’t available right now."));
}
// A device question, answered here in plain words (DEVICE-2). No AI request,
// no screen capture and no input: the named tool is checked by the registry,
// the helper reads one fixed kind, and the words come from app/device/facts.js.
// A Tier 1 change in the person's own words runs with no question (DEVICE-9).
async function deviceAnswer(
  { tool, args, unsupported, playbook, heard },
  signal,
) {
  if (typeof playbook === "string") return startPlaybook(playbook, signal);
  const second = typeof tool === "string" && Object.hasOwn(tier2Tools, tool);
  const changing =
    second || (typeof tool === "string" && Object.hasOwn(changeTools, tool));
  if (process.platform !== "win32")
    return changing
      ? tr("Aether changes device settings on Windows only.")
      : tr("Aether reads device facts on Windows only.");
  const checked = registry.check(tool, args);
  if (second && checked.ok) return showThenDo({ tool, args }, signal, heard);
  if (changing && checked.ok)
    return changeDevice(
      { tool, args, unsupported },
      { source: "owner", heard },
      signal,
    );
  if (!checked.ok || checked.tier !== "read" || checked.lane !== "background")
    return tr("Aether couldn’t read that from Windows. Try again in a moment.");
  return (await readDevice(checked, signal)).text;
}
// One checked fact in words, and whether Windows gave it: a playbook ends at a
// step that couldn't be read (DEVICE-25).
async function readDevice(checked, signal) {
  const kind = checked.name.slice("device.".length);
  const facts = await deviceHelper.read(kind, { signal });
  return {
    text: sayFacts(kind, facts, tr),
    outcome: facts ? "done" : "failed",
  };
}
// Every device change runs here (DM2b): the person's own words with no
// question (heard ones ask for most changes, DEVICE-9), or an AI's change,
// which asks first in the approval window when its task read anything from
// outside or that isn't known (QUESTIONS.md Q8).
// Only the window's own Allow approves; nothing here does by itself.
async function changeDevice(call, options, signal) {
  const done = await changeOutcome(call, options, signal);
  return done.text ?? tr("Stopped.");
}
// The same, with its outcome (a playbook's step, DM6): { text, outcome },
// text null when stopped.
async function changeOutcome(call, { source, tainted, heard }, signal) {
  if (process.platform !== "win32")
    return {
      text: tr("Aether changes device settings on Windows only."),
      outcome: "refused",
    };
  let approved = false;
  for (;;) {
    const done = await deviceChanges.run(call, {
      source,
      tainted,
      heard,
      approved,
      signal,
    });
    if (!done.ask || approved)
      return done.ask
        ? { text: null, outcome: "refused" }
        : { text: done.text, outcome: done.outcome };
    approved = await deviceReview(
      {
        title: done.ask,
        details: tr(
          heard
            ? "Aether heard this. Nothing changes unless you allow it."
            : "Your AI asked for this change. Nothing changes unless you allow it.",
        ),
        yes: tr("Allow"),
        no: tr("Don’t change"),
      },
      signal,
    );
    if (!approved) return { text: tr("Not changed."), outcome: "refused" };
  }
}
// A Tier 2 operation from the person's own words (DM3): its frozen plan in
// the approval window, then done once by the helper, which checks each item
// again first. Only the window's Allow, or the tool's own "allow without
// asking" switch, which a noAllow tool never has, lets it run.
async function showThenDo(call, signal, heard) {
  const done = await secondOutcome(call, signal, heard);
  return done.text ?? tr("Stopped.");
}
// The same, with its outcome (a playbook's step, DM6): { text, outcome },
// text null when stopped. A video can say “shut down”, so `heard` words always
// open the window, whatever would let typed ones skip it (DEVICE-17).
async function secondOutcome(call, signal, heard = false) {
  const prepared = await deviceTier2.prepare(call, { source: "owner", signal });
  if (!prepared.plan)
    return { text: prepared.text ?? null, outcome: prepared.outcome };
  // Autonomous mode (AUTO-10): only the policy's own decision about the
  // plan Aether made, while the mode is live, skips this question; it lets
  // only a close of one ordinary app go. Anything else asks as before.
  const plan = deviceTier2.planned(prepared.plan);
  const decided = autonomy.decideTier2(plan, { excluded: excludedList() });
  // Checked with nothing awaited between it and approve() below, so a mode
  // that ends meanwhile skips nothing.
  const auto = !heard && !brought() && autonomy.allows(decided);
  if (!auto && plan)
    autonomy.note({ tool: plan.tool, tier: "2", outcome: "asked" });
  const allowed =
    auto ||
    (!heard && prepared.allowable === true) ||
    (await deviceReview(prepared.ask, signal));
  if (!allowed || !deviceTier2.approve(prepared.plan))
    return { text: tr("Not changed."), outcome: "refused" };
  const done = await deviceTier2.perform(prepared.plan, { signal });
  if (auto) {
    autonomy.note({ tool: plan.tool, tier: "2", outcome: done.outcome });
    // The first step that fails ends the run (AUTO-2).
    if (done.outcome === "failed") autonomy.stop("error");
  }
  return done;
}
// Ends a question that belongs to no task, on Stop and the emergency stop.
let asking = new AbortController();
function endQuestion() {
  asking.abort();
  asking = new AbortController();
}
// One device question in the approval window, with no picture and no voice
// answer: an AI's change (Q8) or a display setting to keep (DEVICE-15). The
// words are Aether's own. A timeout, Stop, a closed window or a question
// already open is a no. So is a batch still sending input (final review 1,
// finding 1): none of its clicks may land on Allow. runBatch() refuses to
// start while this question is open, and `pending` is set before approve()
// returns, so the two never overlap.
async function deviceReview(words, signal, { wait } = {}) {
  signal ??= asking.signal;
  if (signal.aborted || reviewing() || executing !== undefined) return false;
  const allowed = await approve(
    {
      step: {
        action: "device",
        title: words.title,
        details: words.details ?? "",
        yes: words.yes,
        no: words.no,
      },
      hand: true,
      signal,
    },
    tr,
    {
      display: shared(),
      anchor: driver.gnome
        ? undefined
        : reviewAnchor(screen, bar, layout, target()),
      ...approvalKeys(),
      wait,
      onStop: () => personStop(),
      onVisible: (visible) => {
        ui("review", visible);
        visibility.review(visible);
      },
    },
  );
  return allowed === true;
}
function reviewMode() {
  return reviewLevel(config);
}
// The keys that allow a question are for the chat's own box while that has the
// keyboard, so they are off then, and the question doesn't name them (ASK-14).
const approvalKeys = () => ({
  globalKeys: !driver.gnome && !chat.focused(),
  deaf: () => chat.focused(),
});
// The answer to a question is always recognized on this computer. Without a
// speech server here, people click or use the keys. It never goes to an AI.
let answer, answered;
async function canHearAnswer(signal) {
  if (!voice) return false;
  return Promise.race([
    ready("whisper", fetch, signal).then(
      () => true,
      () => false,
    ),
    delay(600).then(() => false),
  ]);
}
function listenForAnswer({ words, answer: reply, level }) {
  const heard = new Answer({
    rate: live?.rate || 24000,
    words,
    level,
    answer: reply,
    transcribe: (audio, signal) =>
      transcribe(audio, fetch, signal, tr, undefined, { marks: true }),
  });
  answer = heard;
  return {
    close() {
      heard.close();
      if (answer === heard) answer = null;
    },
  };
}
const numbers = new Numbers({
  guard,
  size: () => target().bounds,
  show: (points) => mark({ action: "numbers", points }),
  hide: clearOverlay,
  click: (step) => act([step], false, { own: true }),
  expire: () => {
    if (!busy) dropAim();
    if (!busy && !voice) globalShortcut.unregister("Escape");
    if (!busy) end("note", tr("Numbers hidden."));
    // They held the bar open (ORB-3).
    stateChanged();
  },
});
// The router ladder and sorting what the person says (D17, D20,
// app/route-wiring.js): main.js's recognizers, in ladder order.
const routing = createRouting({
  config: () => config,
  tr,
  ui: (...args) => ui(...args),
  end: (...args) => end(...args),
  perf,
  tasks: () => tasks,
  recognize: {
    stop: (text) => stopCommand(text),
    numbers: (text) => numberCommand(text, numbers.active),
    command: (text) => shortcuts.match(text),
    peek: (text) => shortcuts.peek(text),
    device: (text) =>
      deviceQuestion(text) ||
      deviceChange(text) ||
      tier2Words(text) ||
      (!waylandOnly && playbookCall(text)),
    procedure: isWorkflow,
    kept: () => null,
    point: (text) => pointTarget(text),
  },
  personStop: () => personStop(),
  pause: (id) => taskAction("pause", id),
  showTasks: () => showTasks(),
  rerun: (words, said, task) => {
    request = said;
    void run(words, { own: !task.notOwn });
  },
  state: () => ({ acted, runs }),
});

let numberedEpoch;
async function navigate(command) {
  shortcuts.reset();
  if (command === "show" && voice && !live?.speech?.recognize)
    return tr("Stop live sharing before showing numbers.");
  // Numbers read the controls of the app in front.
  if (command === "show") keepOut("capture");
  const token = (numberedEpoch = epoch);
  try {
    if (command === "show" || Number.isInteger(command)) visibility.park();
    return tr(await numbers.run(command));
  } finally {
    if (numberedEpoch === token) numberedEpoch = undefined;
  }
}
const permissionState = () =>
  permissions(
    process.platform,
    systemPreferences,
    driver.hypr,
    undefined,
    undefined,
    driver.gnome,
  );
const login = new Login({ app });
const updates = new Updates({
  tr,
  app,
  shell,
  busy: () => busy || voice,
  beforeRestart: () => stop(),
  // The bar asks, so the answer is one of its two buttons.
  // Its answer needs reading, so opening the bar for it doesn't listen.
  ask: async ({ title, text, action }) => {
    await show({ listen: false });
    confirmUpdate?.(false);
    return new Promise((resolve) => {
      confirmUpdate = resolve;
      end(
        "notice",
        {
          title,
          text,
          ...(action && { left: { label: tr("Later"), act: "dismiss" } }),
          right: action
            ? { label: action, act: "update" }
            : { label: tr("OK"), act: "dismiss" },
        },
        { problem: false },
      );
    });
  },
  // An update is waiting, or was taken back.
  offered: () => {
    presence?.refresh();
    // Never over an offer: nobody opened the bar for this.
    if (barOpen() && !suggestWire?.up())
      updates.offer ? tellNews() : ui("offer");
  },
  progress: (text, percent) => {
    updateProgress = text;
    if (percent !== undefined)
      ui("update", { title: text, text: tr("You can keep working."), percent });
    refreshSettings();
  },
});
let updateProgress = "";
// What the bar mentions when it has nothing else to say, one at a time. That it
// asks less since the update, that it keeps itself up to date, and then each
// update that’s waiting.
let quietOpen = false;
function tellNews() {
  if (waylandOnly || !config.onboarded || setup?.active) return;
  // They’ve read enough when setup closes. It waits for the next time.
  if (quietOpen) return void (quietOpen = false);
  // A task was paused when Aether stopped. Only the person's Carry on
  // resumes it (P4b); here Stop leaves it, and the next request forgets it.
  if (restartNotice) {
    restartNotice = false;
    let found;
    try {
      found = marks().latest();
    } catch {
      found = { ok: false };
    }
    if (found.ok)
      return end(
        "notice",
        paused(
          tr(
            "Paused · Aether started again with a task paused after step {count}. Carry on? Aether looks first and asks before it changes anything.",
            { count: found.checkpoint.next },
          ),
        ),
      );
  }
  if (config.asksLess === false)
    return ui("offer", {
      title: tr("Aether asks less now"),
      text: tr(
        "It checks with you only when it matters, like before paying or deleting. You can go back to approving every step.",
      ),
      seen: "asks:seen",
      left: { label: tr("Change"), act: "settings", page: "ask" },
      right: { label: tr("OK"), act: "dismiss" },
    });
  if (updates.shouldTell(config.automaticUpdates))
    return ui("offer", {
      ...(updates.installs()
        ? {
            title: tr("Aether keeps itself up to date"),
            text: tr(
              "Once a day, it gets new versions from GitHub and installs them when you quit. GitHub sees your internet address, but nothing you say or do.",
            ),
          }
        : {
            title: tr("Aether checks for updates"),
            text: tr(
              "Once a day, it asks GitHub if there’s a new version. GitHub sees your internet address, but nothing you say or do.",
            ),
          }),
      seen: "daily:on",
      left: { label: tr("Turn off"), act: "daily:off" },
      right: { label: tr("Keep on"), act: "dismiss" },
    });
  const update = updates.offer;
  if (!update) return;
  const { version } = update;
  ui("offer", {
    ...(updates.ready
      ? {
          title: tr("Aether {version} is ready", { version }),
          text: tr("It restarts in a few seconds and keeps your settings."),
          right: { label: tr("Restart"), act: "update:restart" },
        }
      : {
          title: tr("Aether {version} is available", { version }),
          text: tr("This copy can’t update itself. Download the new one."),
          right: { label: tr("View release"), act: "update:page" },
        }),
    close: "update:later",
    left: { label: tr("Later"), act: "update:later" },
  });
}
async function checkForUpdates() {
  await updates.check();
}
function write(next) {
  writeAtomic(configPath, JSON.stringify(next));
  config = next;
  // Another AI, or Claude disconnected: a meeting ends now (MEET-3).
  meeting.check();
}
// The text of a setting's window never decides more than that setting.
function change(name, value) {
  // No setting that lowers consent changes while a task runs or autonomous
  // mode is on: a click from a batch can't turn reviews off (final review
  // 2, high 1).
  if (
    (busy || executing !== undefined || autonomy.active()) &&
    lowersConsent(name, config[name], value)
  )
    throw Error("Not while Aether is working. Stop first.");
  const next = setOption(config, name, value);
  if (name === "autoListen" && value && config.voice === false)
    throw Error("Turn on Voice first.");
  write(next);
  if (name === "automaticUpdates") updates.schedule(value);
  if (name === "claudeDisconnected") {
    if (value) disconnectClaude();
    else everyClaude((each) => each.connect());
  }
  if (name === "show") applyPresence();
  // Turned off while a watch has sent nothing yet: it ends here (WATCH-5).
  if (name === "shareVideo" && !value && unsentWatch())
    watchIsOff(videoWatch.input);
  if (name === "speak" && value === "off") silence();
  if (name === "offers") suggestions().switched(value);
  // These shape a session, so the next request starts a new one.
  if (
    [
      "preferences",
      "speed",
      "localVoice",
      "voice",
      "brainTier",
      "searchWeb",
      "lookAhead",
    ].includes(name)
  )
    stop();
  // The chat's answer may be waiting for a search, or ask for one (SEARCH-3).
  if (name === "searchWeb" && !value) chatClaude.cancel();
  // Its process that waits is for the old ones (TIER-3). A wake ends that and
  // starts the right one, also while the old one is still being started.
  else if (["brainTier", "searchWeb"].includes(name)) {
    if (chat.focused()) wakeClaude(chatClaude);
    else chatClaude.dropSpare();
  }
  // D18: no spare in lowResource, and none once warmMinutes is 0.
  if (
    (name === "lowResource" && value === true) ||
    (name === "warmMinutes" && value === 0)
  )
    everyClaude((each) => each.dropSpare());
  refreshSettings();
  return settings();
}
function settings() {
  if (waylandOnly) return { wayland: true, platform: process.platform };
  // A broken autostart path must not stop the rest of Settings from loading.
  const loginStatus = login.status();
  const connection = provider();
  return {
    version: app.getVersion(),
    packaged: app.isPackaged,
    automaticUpdates: config.automaticUpdates !== false,
    updatesItself: updates.installs(),
    updateProgress,
    // Whether there is anywhere to look for updates, and what the last look
    // since Aether started found.
    updatesOn: updates.on === true,
    updatesNewest: updates.newest === true,
    updateWaiting: updates.offer?.version || "",
    provider: connection,
    configured: configured(),
    // Level 3 through Claude Code: its last known state, if checked yet.
    claude: claudeState(),
    claudeInstall:
      claudeState() === "notInstalled"
        ? claudeStatus.detail?.installUrl || ""
        : "",
    model: modelSettings(config, providerEnv)[connection] || chosen,
    models: modelSettings(config, providerEnv),
    credentials: credentials(config, providerEnv),
    customBaseUrl: config.customBaseUrl || "",
    // Who turns speech into text: this computer or the AI itself.
    hears: hearsDirectly() ? "ai" : "here",
    preferences: config.preferences || "",
    slow: !!config.slow,
    reviewMode: reviewMode(),
    shareControls: config.shareControls === true,
    // Whether a typed “watch” may send Claude moments of the screen (D25).
    shareVideo: config.shareVideo === true,
    // Whether Claude may search the web once for an answer (D30).
    searchWeb: config.searchWeb !== false,
    gets: aiGets(),
    // Whether Settings has the line that opens meeting help (MEET-1).
    meeting: meetingHere,
    // Whether replies are said aloud, and by which Windows voice ("" picks
    // one). Always a voice on this computer (app/speak.js).
    speak: speakMode(),
    speechVoice:
      typeof config.speechVoice === "string" ? config.speechVoice : "",
    // Only these desktops can name their buttons.
    controlNames: !driver.hypr && !driver.gnome,
    pointerMode: pointerMode(config.pointerMode),
    speed: config.speed || "",
    // The effort mode for Claude (D29); an old "auto" shows as Normal.
    brainTier: chooseTier({ choice: config.brainTier }),
    shortcut,
    shortcutKeys: labels(shortcut),
    shortcutFixed: !!driver.gnome,
    // Push-to-talk (app/talk.js): the keys in use, and whether they are
    // saved and working ("saved"), saved but taken by another app ("taken")
    // or not chosen ("off"). There is no default.
    ...talkSettings(),
    // The keys that stop Aether from any app, and whether they are the ones
    // chosen ("saved"), others because those were in use ("moved"), or none.
    ...stopSettings(),
    show: config.show || "both",
    // The low-resource setting, and the resource mode it leads to.
    lowResource: config.lowResource === true,
    // Offers (PROACT-1), and the hours in which none comes.
    offers: config.offers === true,
    quietHours: quietHours(config),
    resourceMode: resourceState().mode,
    // Whether a model's task works on the display in front. No page yet.
    multiDisplay: config.multiDisplay === true,
    // Apps Aether never looks at or controls: the ones in effect, the ones
    // the person added and the defaults they took off. For Settings only.
    excludedAppsInEffect: excludedList(),
    excludedApps: savedAdditions(),
    excludedAppsRemoved: savedRemovals(),
    startAtLogin: loginStatus.enabled,
    startAtLoginAvailable: loginStatus.available,
    startAtLoginError: loginStatus.error,
    startedAtLogin,
    voice: config.voice !== false,
    // With push-to-talk chosen, opening the bar never starts listening.
    autoListen:
      !savedTalk() &&
      listensOnOpen(config, {
        voiceHere: !!whisper,
        direct: hearsDirectly(),
      }),
    packagedVoice: !!whisper,
    // Settings, Voice: word hints, the speech model, the pause after a
    // sentence and "read it back". The page only shows and sets them.
    speechWords: config.speechWords ?? [],
    speechModel: config.speechModel ?? "base",
    speechPause: config.speechPause ?? 900,
    speechModels: listModels(),
    readBack: config.readBack === true,
    onboarded: !!config.onboarded,
    setupStep: config.setupStep || "",
    platform: process.platform,
    hypr: !!driver.hypr,
    gnome: !!driver.gnome,
    permissions: permissionState(),
  };
}
// What the chosen AI can get besides the request, for the Privacy line in
// Settings (SET-7): each from the switch or check that really decides it, by
// name. Null while nobody has asked Claude Code yet.
function aiGets() {
  const id = provider();
  const claudes = id === "claude";
  if (claudes && !claudeState()) return null;
  const pictures = !claudes || claude.picturesOn();
  return Object.entries({
    pictures,
    notes: claudes && config.notesOff !== true,
    search: searchOn(),
    names:
      config.shareControls === true &&
      id !== "minicpm" &&
      !driver.hypr &&
      !driver.gnome,
    video:
      config.shareVideo === true &&
      claudes &&
      pictures &&
      process.platform === "win32",
    voice: config.voice !== false && hearsDirectly(),
    instructions: !!config.preferences,
    skills:
      claudes &&
      book(() =>
        stored()
          .list("skills")
          .some((skill) => skill.enabled),
      ),
  })
    .filter(([, on]) => on)
    .map(([name]) => name);
}
function hearsDirectly() {
  const id = provider();
  return (
    isLive(id) ||
    (id === "openrouter" && !!config.routerAudio) ||
    (id === "chatgpt" && !config.localVoice)
  );
}
function refreshSettings() {
  if (waylandOnly) return;
  const data = settings();
  ui("prefs", data);
  setup?.send("prefs", data);
  settingsWindow.send("prefs", data);
  chat.refresh();
}
// Handlers answer only Aether's own bar and setup window, never a frame
// inside them.
const fromBar = (event) => fromWindow(event, bar);
const ours = (event) => setup?.owns(event) || fromBar(event);
// The Settings window on Windows (app/settings-host.js). Its page may make the
// Settings calls and nothing else: no listening, commands, Stop, capture or
// answers. Closing it changes nothing about a task or the bar.
const settingsWindow = new SettingsWindow({
  create: watched,
  ipcMain,
  screen,
  prefs: () => settings(),
  bar: () =>
    bar && !bar.isDestroyed() && bar.isVisible() ? bar.getBounds() : null,
  closed: settingsClosed,
  theme: nativeTheme,
});
// Who is recording new shortcut keys, while the shortcut is let go of.
let shortcutRecorder = null;
function settingsClosed() {
  if (shortcutRecorder !== "settings") return;
  shortcutRecorder = null;
  hotkey?.resume();
  talk?.resume();
}
const settingsCall = (name, event) =>
  settingsCalls.includes(name) && settingsWindow.owns(event);
// Not the bar or setup: only the Settings window, and only for its calls.
function onlySettings(name, event) {
  if (!settingsCall(name, event)) throw Error("Unknown window.");
}
function handle(name, fn) {
  setupHandler(name, (event, ...args) => {
    if (!ours(event)) onlySettings(name, event);
    return fn(...args);
  });
}
// The window that has the keyboard is one of Aether's own: the bar, the
// Settings window or the chat. Input waits for none of them.
const ownFocused = () =>
  bar.isFocused() ||
  settingsWindow.focused() ||
  chat.focused() ||
  meeting.focused();
handle("set", change);
// The Stored data page (P5-screen, app/stored-data.js): the Settings
// window's own top frame only, never the bar or setup. It reads, deletes and
// exports; it can't add or change a record. Delete asks in the approval
// window, and nothing is deleted while a task runs. Export goes to the file
// the person picks in the save dialog; the page never names or learns a path.
// The Tool servers page (Phase 6, K6, MCP-11): the Settings
// window's own top frame only. It lists, turns on or off and removes, which
// asks first; nothing here can add a server or mark a tool.
const mcpActs = ["list", "on", "off", "remove"];
ipcMain.handle("mcp", async (event, act, name) => {
  if (!settingsWindow.owns(event)) throw Error("Unknown window.");
  if (!mcpActs.includes(act)) throw Error("Unknown act.");
  return act === "list" ? mcp().view() : mcp().act(act, name);
});
const atWork = () => busy || !!executing || tasks.runningBackground() > 0;
let storedData = null;
// Made once, for the page and for My notes' delete (M2).
function storedDataOf() {
  storedData ??= createStoredData({
    store: stored(),
    dir: app.getPath("userData"),
    review: (words) => deviceReview(words),
    saveTo: async (name) => {
      const picked = await dialog.showSaveDialog(settingsWindow.window, {
        title: tr("Export stored data"),
        defaultPath: path.join(app.getPath("documents"), name),
        filters: [{ name: "JSON", extensions: ["json"] }],
      });
      return picked.canceled ? null : picked.filePath;
    },
    busy: atWork,
    chats: chat,
    habits: habits(),
    tr,
  });
  return storedData;
}
ipcMain.handle("store", async (event, act, collection, id) => {
  if (!settingsWindow.owns(event)) throw Error("Unknown window.");
  const done = await storedDataOf().call(act, collection, id);
  // What waits goes with its history (PROACT-10).
  if (act === "clear" && done?.ok) suggestWire?.deleted();
  else if (act === "delete") suggestWire?.loaded();
  return done;
});
// The Offers page (PROACT-10): the Settings window's own top frame only. It
// reads, Allow again takes one Never away and Remove one habit. The switch is a
// setting.
ipcMain.handle("offers", (event, act, id) => {
  if (!settingsWindow.owns(event)) throw Error("Unknown window.");
  if (!["view", "again", "remove"].includes(act)) throw Error("Unknown act.");
  return suggestions().page(act, id);
});
// My notes (M2, app/notes.js): the Settings window's own top frame only,
// with eight acts. Nothing here deletes or exports: that is "store" above.
ipcMain.handle("notes", async (event, act, id, value) => {
  if (!settingsWindow.owns(event)) throw Error("Unknown window.");
  if (!noteActs.includes(act)) throw Error("Unknown act.");
  return notesWired().call(act, id, value);
});
// The Skills page (Phase 6, app/skills/wiring.js): the Settings window's own
// top frame only. Adding opens Windows's folder picker here, so the page
// never names a path; every add, update and remove asks in the approval
// window.
ipcMain.handle("skills", async (event, act, id) => {
  if (!settingsWindow.owns(event)) throw Error("Unknown window.");
  const done = await skillsWired().call(act, id);
  // A skill that is on can go to Claude: the Privacy line says so (SET-7).
  if (act !== "list" && act !== "view") refreshSettings();
  return done;
});
// Level 3: Claude through the Claude Code installation on this computer.
// Checking runs `claude --version` and `claude auth status` only. Local
// commands and workflows never wait for it. Whether it may be sent a picture
// of the screen is read from the owner's own check (D24) and from nowhere else.
const claude = new ClaudeCode({
  imageProof: (version) => provenFor(app.getPath("userData"), version),
  searchOn,
});
// The chat window's own (D61): never a picture, so no imageProof, and longer to
// write. Its spare waits for a chat message.
const chatClaude = new ClaudeCode({
  spareRole: "chat",
  timeoutMs: 300000,
  searchOn,
});
// Meeting help's own: words only, and a question heard there never waits for a
// task or a chat. It is asked only between the person's Start and the end.
const meetingClaude = new ClaudeCode({ spareRole: "meeting" });
// Every Claude Aether may ask. What ends or allows one goes to each of them.
const claudes = [claude, chatClaude, meetingClaude];
const everyClaude = (tell) => claudes.forEach((each) => tell(each));
// The chat (D61, app/chat-host.js): a window that only gets answers. Its request
// is no task: it has no lease, no steps and no place in the queue.
const chat = createChat({
  create: (options) => {
    const window = watched(options);
    // The strip names the key that works now (WORK-8).
    for (const name of ["focus", "blur", "closed"])
      window.on(name, () => working?.active && stateChanged());
    return window;
  },
  ipcMain,
  screen,
  theme: nativeTheme,
  chats: createChats({
    dir: () => path.join(app.getPath("userData"), "chats"),
    protect: {
      ready: () => safeStorage.isEncryptionAvailable(),
      lock: (text) => safeStorage.encryptString(text),
      open: (bytes) => safeStorage.decryptString(bytes),
    },
  }),
  claude: chatClaude,
  // Asked before every message, whatever the window shows (CHAT-6).
  refuses: () =>
    provider() !== "claude"
      ? "other"
      : config.claudeDisconnected === true
        ? "disconnected"
        : "",
  notesOn: () => config.notesOff !== true,
  notes: (text, before) =>
    book(() => notesWired().forRequest(text, undefined, before)) ?? [],
  about: () => book(() => notesWired().aboutMe?.()) ?? "",
  preferences: () => ownPreferences(),
  tier: () => chooseTier({ choice: config.brainTier }),
  pick: (tier) => change("brainTier", tier),
  review: (words) => deviceReview(words),
  busy: atWork,
  settings: () => openSettingsWindow("ai"),
  copy: (text) => clipboard.writeText(text),
  room: {
    get: () => config.chatSize,
    // A size that can't be saved needs no message.
    set: (chatSize) => book(() => write({ ...config, chatSize })),
  },
  leftOut,
  wake: () => wakeClaude(chatClaude),
  // The built-in commands of the bar: no Claude is needed for them.
  local: (text) => {
    const step = shortcuts.peek(text);
    return !!(
      (step && !pointsBack(step)) ||
      deviceQuestion(text) ||
      deviceChange(text) ||
      tier2Words(text)
    );
  },
  pictures: () => claude.picturesOn(),
  use: useFromChat,
  // “Remember …” and the rest, one short line and no question: in a chat,
  // “remember what I said?” is for Claude.
  noted: (text) => {
    const words = /[?\n]/.test(text) ? null : noteCommand(text);
    return words && (() => notesWired().words(words, (said) => said));
  },
  visit: (address) => shell.openExternal(address),
  // “Remember this?” (MEMORY-15): a store that can't be read offers nothing.
  memory: {
    suggests: () => book(() => notesWired().suggests()) === true,
    suggest: (text) => book(() => notesWired().suggest(text)) ?? "",
    keep: (words) => notesWired().keep(words),
    decline: (words) => notesWired().decline(words),
  },
  offered: {
    get: () => config.suggested,
    // A settings file that can't be written never holds up an answer.
    set: (suggested) => book(() => write({ ...config, suggested })),
  },
  tr,
});
// The bar's button, and its offer for text that is too long. The words move
// over and are not sent.
ipcMain.on("chat:open", (event, text) => {
  if (!fromBar(event) || waylandOnly || process.platform !== "win32") return;
  if (typeof text === "string") chat.open({ text });
});
// Meeting help (app/meeting-host.js, MEET-1 to MEET-16), on Windows. This only
// makes the object: it has no window and hears nothing until the person presses
// “I told them. Start” in its card.
const meetingHere = process.platform === "win32" && !waylandOnly;
// The window that was in front when the card opened: it gets the keyboard back.
let meetingFront;
const meeting = createMeeting({
  create: (options) =>
    windowFor("meeting", {
      ...options,
      webPreferences: {
        preload: path.join(__dirname, "meeting-preload.js"),
        sandbox: true,
        contextIsolation: true,
        backgroundThrottling: false,
      },
    }),
  ipcMain,
  screen,
  bar: () => bar.getBounds(),
  // The bar, the working strip and a question: each can grow or be moved over Stop.
  over: () =>
    [
      bar,
      working?.win,
      ...(BrowserWindow?.getAllWindows?.() ?? []).filter((win) =>
        win.isAlwaysOnTop?.(),
      ),
    ]
      .filter(
        (win) =>
          win &&
          win !== overlay &&
          win !== meeting.window &&
          !win.isDestroyed() &&
          win.isVisible(),
      )
      .map((win) => win.getBounds()),
  tr,
  leftOut,
  // Those that end a running meeting first (check()): Setup can be open meanwhile,
  // and it is where another AI is chosen.
  refuses() {
    if (provider() !== "claude") return "other";
    if (config.claudeDisconnected === true) return "disconnected";
    if (modeHolds().mode === "gaming") return "gaming";
    if (whisper ? whisper.incomplete : !process.env.OPENSKY_WHISPER_PORT)
      return "words";
    return setup?.active ? "setup" : "";
  },
  ai: () => tr(serviceName(provider())),
  // One microphone, one listener: the bar lets go of it. A task goes on.
  began() {
    if (voice && busy) {
      live?.speech?.reset?.();
      closeMic();
    } else if (voice) stop();
    if (saying || speakingNow) ui("cancel");
    silence();
    suggestWire?.forget();
    void warmWhisper();
  },
  changed() {
    presence?.refresh();
    // Nothing of it waits outside a meeting.
    if (!meeting.running) meetingClaude.dropSpare();
  },
  told: {
    get: () => config.meetingTold === true,
    set: () => book(() => write({ ...config, meetingTold: true })),
  },
  place: {
    get() {
      const { x, y } = config.meetingPlace ?? {};
      return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
    },
    set: (meetingPlace) => book(() => write({ ...config, meetingPlace })),
  },
  claude: meetingClaude,
  transcribe: (audio, signal) =>
    transcribe(wave(audio, 16000), fetch, signal, tr, undefined, {
      marks: true,
    }),
  wake: (options) => wakeClaude(meetingClaude, options),
  back(window) {
    window.blur();
    if (meetingFront)
      withKeyboard((input) => input.focus?.(meetingFront) ?? true);
  },
  about: () => book(() => notesWired().aboutMe?.()) ?? "",
  notes: (text) => book(() => notesWired().forRequest(text)) ?? [],
  used: microphoneLog,
  awake() {
    const id = powerSaveBlocker?.start("prevent-display-sleep");
    return () => id !== undefined && powerSaveBlocker.stop(id);
  },
  settings: () => openSettingsWindow("ai"),
  soundSettings: () => shell.openExternal("ms-settings:sound"),
  copy: (text) => clipboard.writeText(text),
  // A chat with heard words can't ask for a web search (MEET-8).
  newChat(notes) {
    const id = chat.keepNotes(notes);
    return () => chat.open({ id });
  },
  full: () => chat.full(),
});
// Who gets what they ask to record: the sound of the call only the meeting's own
// page while one runs, its picture being that page and never the screen (MEET-5).
// The bar gets the screen by its own rules, and everybody else nothing.
function answerCapture(req, callback) {
  const sound = meeting.streams(req.frame);
  if (sound) return callback(sound);
  if (waylandOnly || req.frame !== bar.webContents.mainFrame)
    return callback(null);
  sharing.answer(callback);
}
// Which programs use the microphone now, by Windows' own list. Read-only, no shell,
// and nothing of the answer is kept (MEET-13).
function microphoneLog() {
  const root = windowsDrive() + "\\Windows";
  return new Promise((resolve, reject) =>
    execFile(
      root + "\\System32\\reg.exe",
      [
        "query",
        "HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone",
        "/s",
        "/v",
        "LastUsedTimeStop",
      ],
      {
        shell: false,
        windowsHide: true,
        timeout: 3000,
        maxBuffer: 256 * 1024,
        env: { SystemRoot: root },
      },
      (error, text) => (error ? reject(error) : resolve(text)),
    ),
  );
}
// The tray, the line in Settings and the person's own words. It only shows a card.
function openMeeting() {
  if (!meetingHere) return;
  if (!meeting.window || meeting.running) {
    const own = ownFocused() || BrowserWindow?.getFocusedWindow?.();
    meetingFront = (own ? previous : driver.active?.()) ?? undefined;
  }
  meeting.open();
}
handle("openMeeting", () => openMeeting());
function meetingWords(act) {
  if (act === "stop") {
    meeting.stop("stop");
    return end("note", tr("Meeting help is off."));
  }
  openMeeting();
  end(
    "note",
    meeting.running
      ? tr("Meeting help is on. Esc gives the keyboard back.")
      : tr("Nothing listens yet. Read the card first."),
  );
}
// Its words, typed or said. “Stop the meeting” means something here only while
// one runs.
function meetingAsked(text) {
  const act = meetingHere ? meetingCommand(text) : null;
  return act === "stop" && !meeting.running ? null : act;
}
// What ends it from outside, once the app is ready.
function guardMeeting() {
  for (const [name, why] of [
    ["suspend", "sleep"],
    ["lock-screen", "lock"],
    ["shutdown", "quit"],
  ])
    powerMonitor?.on?.(name, () => meeting.stop(why));
  for (const name of [
    "display-removed",
    "display-added",
    "display-metrics-changed",
  ])
    screen.on?.(name, () => quietly(() => meeting.fit()));
  const ends = () => quietly(() => meeting.stop("quit"));
  process.on("uncaughtExceptionMonitor", ends);
  process.on("exit", ends);
}
// “Let Claude search the web” (D30): on unless the owner turned it off, and
// only ever for Claude.
function searchOn() {
  return provider() === "claude" && config.searchWeb !== false;
}
// The `claude -p` round in flight and a sign-in that is still waiting.
resources.own("claude", () => everyClaude((each) => each.close()));
// The warm spare (D18): ended on quit with the rest, and by itself after
// `warmMinutes` unused.
resources.own("claude-spare", () => everyClaude((each) => each.dropSpare()));
// D18: a spare Claude Code process may start only on a wake event (the pill
// opens, push-to-talk is pressed, speech starts), only with Claude chosen,
// and never in Gaming mode, a full-screen game or lowResource. It receives
// nothing until a whole request is ready, then serves that one request. The
// chat's own starts when its window comes to the front and while the person
// writes there.
function wakeClaude(which = claude, { spareOnly = false } = {}) {
  const minutes = config.warmMinutes ?? 5;
  which.warmMs = minutes * 60 * 1000;
  if (!minutes || provider() !== "claude" || config.claudeDisconnected) return;
  if (!resourceState().warmHelpers) return which.dropSpare();
  // Meeting help is always Quick.
  if (which === meetingClaude)
    return spareOnly && which.warmReady
      ? undefined
      : void which.warm().catch(() => {});
  // A spare serves only its own model and effort: start the one the next
  // request will ask for. warm() asks again after its sign-in check.
  const tierNow = () => chooseTier({ choice: config.brainTier });
  which.warm({ tier: tierNow(), tierNow }).catch(() => {});
}
// Per kind of task, how often look-ahead drafts came true (D19): counts
// only, for this session.
const lookAheadStats = createLookAhead();
// The AI in use, the Codex app-server among them, and a ChatGPT sign-in.
resources.own("model-client", () => {
  live?.close();
  live = null;
  auth?.close();
  auth = null;
});
let claudeStatus = null;
async function detectClaude() {
  const done = perf.start("claude.detect");
  claudeStatus = await claude.status();
  done();
  return claudeStatus;
}
// What Settings shows: the state only, never a message from Claude Code.
const claudeState = () => claudeStatus?.state || "";
// Whether Claude was chosen, or connected or disconnected in Settings before.
const claudeWanted = () =>
  provider() === "claude" || typeof config.claudeDisconnected === "boolean";
// A game or a settings change can arrive during the startup delay.
// Explicit checks in Settings still run on request.
async function checkClaude() {
  if (claudeWanted() && resourceState().proactiveChecks && !resources.closed)
    return detectClaude();
}
async function refreshClaude() {
  const status = await detectClaude();
  refreshSettings();
  return { state: status.state };
}
handle("intelligence", refreshClaude);
// Connect: Aether uses Claude again. Only when Claude Code isn't signed in
// does it start `claude auth login`, and it only waits for that to end. It
// never reads what the sign-in prints.
handle("connectClaude", async () => {
  everyClaude((each) => each.connect());
  if (config.claudeDisconnected)
    write(setOption(config, "claudeDisconnected", false));
  const status = await detectClaude();
  // Stop or Cancel ending the sign-in is the person's choice, not an error.
  if (status.state === "notSignedIn")
    await claude.login().catch((error) => {
      if (error?.code !== "cancelled") throw error;
    });
  return refreshClaude();
});
// Cancel on "Waiting for sign-in…": ends `claude auth login`, nothing else.
handle("cancelClaudeLogin", () => {
  claude.cancelLogin();
  return { state: claudeState() };
});
// Disconnect only makes Aether stop using Claude. Claude Code stays signed
// in, and the choice survives a restart.
// Aether stops using Claude: nothing more is asked, and a round or a
// sign-in in flight ends now. However it was asked for.
function disconnectClaude() {
  everyClaude((each) => each.disconnect());
  everyClaude((each) => each.cancel());
  claude.cancelLogin();
  meeting.stop("disconnected");
  if (provider() === "claude") stop();
}
handle("disconnectClaude", () => {
  if (!config.claudeDisconnected)
    write(setOption(config, "claudeDisconnected", true));
  disconnectClaude();
  return refreshClaude();
});
handle("account", (login) => account(login === true));
handle("checkUpdates", checkForUpdates);
handle("startAtLogin", (enabled) => {
  if (typeof enabled !== "boolean") throw Error("Choose on or off.");
  login.set(enabled);
  refreshSettings();
  return settings();
});
handle("openLink", (address) => {
  const url = URL.parse(address);
  if (url?.protocol !== "https:" || url.username || url.password)
    throw Error("Aether only opens secure web addresses.");
  return shell.openExternal(url.href);
});
handle("openSetup", (step) => setup.open(step));
// Setup reports where it is. Once somebody reaches the practice, Aether is
// ready to use, so closing the window there doesn't start it over next time.
const onboard = (next) => ({
  ...next,
  onboarded: true,
  reviewMode: next.reviewMode || reviewMode(),
});
function remember(step) {
  const next = setOption(config, "setupStep", step);
  write(["practice", "ready"].includes(step) ? onboard(next) : next);
  presence?.refresh();
}
handle("setup", async (action, value) => {
  if (action === "begin") return setup.begin();
  if (action === "card") return setup.card;
  if (action === "helperKind") return setup.kind;
  if (action === "helper" && ["ctl", "scr"].includes(value))
    return setup.showHelper(value);
  if (action === "listen") {
    await ready("whisper");
    // Loading takes a moment. Never listen once they've left that screen.
    if (setup.step !== "voice") return;
    setup.startTrial();
    bar.showInactive();
    return ui("listen");
  }
  if (action === "quiet") return setup.stopTrial();
  if (action === "showBar") return show();
  if (action === "finish") {
    const next = onboard(config);
    delete next.setupStep;
    write(next);
    setup.close();
    refreshSettings();
    quietOpen = true;
    return show();
  }
});
// ChatGPT's own sign-in program. People who already have one keep it.
handle("connector", async () => {
  try {
    return void codex.command();
  } catch {
    let last = 0;
    await installConnector({
      progress: (done, total) => {
        if (done < total && Date.now() - last < 150) return;
        last = Date.now();
        setup.send("connector", { done, total });
      },
    }).catch((error) => {
      throw Error(
        {
          space: "There isn’t enough free space for the ChatGPT connector.",
          changed:
            "The ChatGPT connector didn’t arrive intact, so Aether threw it away. Try again.",
        }[error.kind] ||
          "The ChatGPT connector couldn’t be downloaded. Check your internet connection.",
      );
    });
  }
});
// The Setup page (app/setup-items.js): its rows, a download of the one pinned
// model, a cancel, and fixed links. The sender is checked by handle().
const setupItems = require("./setup-items");
handle("setupItems", async (action, id) => {
  if (action !== "list")
    await setupItems.act(action, id, {
      device: onDevice,
      open: (target) => shell.openExternal(target),
    });
  return setupItems.build({
    claude: claudeState(),
    microphone: permissionState().mic,
    device: onDevice?.state(),
  });
});
handle("onDevice", (action) => {
  if (action === "download") onDevice.download();
  else if (action === "cancel") onDevice.cancel();
  return onDevice.state();
});
setupHandler("shortcut", async (event, action, value, which) => {
  if (!ours(event)) onlySettings("shortcut", event);
  if (action === "record") {
    shortcutRecorder = settingsWindow.owns(event) ? "settings" : "bar";
    hotkey.pause();
    talk?.pause();
  } else if (action === "cancel") {
    shortcutRecorder = null;
    hotkey.resume();
    talk?.resume();
  } else if (action === "change" || action === "clear") {
    shortcutRecorder = null;
    // The strip names the keys that stop Aether now (WORK-2).
    setImmediate(stateChanged);
    // Both sets work again, whatever becomes of the new keys.
    hotkey?.resume();
    talk?.resume();
    // Push-to-talk keys are changed the same way as the open shortcut.
    if (which === "talk") return changeTalk(action === "clear" ? "" : value);
    const result = await changeShortcut(value);
    return result.error ? { ...result, keys: labels(value) } : result;
  }
});
// Connect only after the service accepted the key. Until then, the AI that
// worked before stays in place.
handle("connect", async (choice) => {
  const { connection, model, key = "", address } = choice || {};
  if (typeof key !== "string" || typeof model !== "string")
    throw Error("Choose a model first.");
  // Claude has no key to check. It replaces the current AI only once
  // Claude Code says it is ready; until then nothing is saved, and Settings
  // shows Claude's state with its Connect or Install action.
  if (connection === "claude") {
    const status = await detectClaude();
    if (status.state !== "ready") {
      refreshSettings();
      throw Error(
        tr("Claude isn’t ready yet, so your current AI stays connected."),
      );
    }
  }
  const same = connection === provider() && config.provider;
  const prefs = {
    ...config,
    provider: connection,
    model,
    key: key.trim(),
    baseUrl: address ?? config.customBaseUrl,
    preferences: config.preferences || "",
    reviewMode: reviewMode(),
    // A new AI never inherits permission to read names, or to be sent sound
    // as soon as the bar opens. A “no” to listening stays a no.
    autoListen: same || !config.autoListen ? config.autoListen : undefined,
    shareControls: same ? config.shareControls : false,
  };
  // Check the form first, so a key is only ever sent to its own service.
  const next = saveConfig(config, prefs, safeStorage, providerEnv);
  const secret = readKey(connection, next, safeStorage, providerEnv);
  if (slots[connection] && connection !== "custom" && (key || !same))
    await checkKey(connection, model, secret).catch((error) => {
      throw error.text ? Error(tr(error.text, error.values)) : error;
    });
  // Speech stays here whenever Aether brings its own speech server.
  next.routerAudio =
    connection === "openrouter" &&
    !whisper &&
    !!routerList?.find((m) => m.id === model)?.audio;
  next.onboarded = !!config.onboarded;
  const before = reviewMode();
  write(next);
  chosen = "";
  if (!same) everyClaude((each) => each.cancel());
  stop();
  refreshSettings();
  // “Never ask” was a choice for the AI they had. Say that it ended.
  if (next.reviewMode !== before)
    end(
      "notice",
      {
        title: tr("Aether asks again"),
        text: tr(
          "You switched AI, so it checks with you before anything that matters.",
        ),
        left: { label: tr("Change"), act: "settings", page: "ask" },
        right: { label: tr("OK"), act: "dismiss" },
      },
      { problem: false },
    );
  return settings();
});
handle("forgetKey", () => {
  const slot = slots[provider()];
  if (!slot) return settings();
  const next = { ...config };
  if (next.autoListen) delete next.autoListen;
  delete next[slot];
  write(next);
  stop();
  refreshSettings();
  return settings();
});
handle("inspectServer", (address, key, name) =>
  inspectServer(
    address,
    typeof key === "string" && key ? key.trim() : readSavedServerKey(address),
    fetch,
    name,
  ).catch((error) => {
    throw error.text ? Error(tr(error.text, error.values)) : error;
  }),
);
// A saved key belongs to one address and is never sent to another.
function readSavedServerKey(address) {
  const next = { ...config, customBaseUrl: normalizeBaseUrl(address) };
  return readKey("custom", next, safeStorage, providerEnv) || "";
}
let routerList;
// Everything the current service offers, for people who want another model.
handle("models", async () => {
  const id = provider();
  const list = {
    openrouter: async () => (routerList = await catalog()),
    trustedrouter: trustedRouterModels,
    vercel: gatewayModels,
    deepseek: async () =>
      deepseekModels(readKey("deepseek", config, safeStorage, providerEnv)),
    chatgpt: () => account(false),
    ollama: async () =>
      (await discover("ollama", fetch, false)).models.map((id) => ({ id })),
    custom: async () =>
      (
        await inspectServer(
          config.customBaseUrl,
          readSavedServerKey(config.customBaseUrl),
        )
      ).models.filter((m) => m.sees !== false),
  }[id];
  return list ? (await list()).map((m) => ({ id: m.id })) : [];
});
const openMicrophone = () =>
  shell.openExternal(
    "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone",
  );
const oldAccess =
  mac && app.isPackaged
    ? new OldAccess(path.join(process.resourcesPath, "../Info.plist"))
    : null;
handle("permissions", async (action) => {
  // Only for something that's off, and only after a press on its button.
  const off = { input: "allow", screen: "allow", mic: "settings" }[action];
  const cleared =
    off && oldAccess && permissionState()[action] === off
      ? await oldAccess.clear(action)
      : false;
  if (action === "input" && mac) {
    systemPreferences.isTrustedAccessibilityClient(true);
    if (!systemPreferences.isTrustedAccessibilityClient(false))
      shell.openExternal(
        "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility",
      );
  }
  if (action === "input" && driver.gnome) await testSharing();
  if (action === "screen" && mac)
    shell.openExternal(
      "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture",
    );
  // Ask with the system's own prompt. A “no” comes back as the new state.
  if (action === "askMic" && mac)
    await requestMicrophone(systemPreferences, null).catch(() => {});
  if (action === "mic" && mac)
    // With the old entry gone, macOS can ask again in its own window.
    await requestMicrophone(
      systemPreferences,
      cleared && permissionState().mic === "allow" ? null : openMicrophone,
    ).catch(() => {});
  if (action === "mic" && process.platform === "win32")
    shell.openExternal("ms-settings:privacy-microphone");
  if (action === "help" && linux)
    shell.openExternal(
      "https://github.com/Gfrfaa/Aether/blob/main/docs/linux.md",
    );
  return permissionState();
});
// One check for everything. The picture is measured here and then dropped.
handle("testAccess", async () => {
  if (driver.gnome) await testSharing();
  // The bar lets go of the screen however the picture turned out.
  try {
    const frame = await media("frame");
    const image = nativeImage.createFromDataURL(frame);
    if (image.isEmpty()) throw Error("Aether couldn’t see the screen.");
  } finally {
    if (!busy && !voice) ui("release");
    // Settings may be in pictures again.
    stateChanged();
  }
  const state = permissionState();
  if (config.voice !== false && !hearsDirectly() && !linux)
    await ready("whisper");
  refreshSettings();
  return state;
});
const layout = new BarBounds();
// The bar starts at the top center of the primary display. On Windows a
// drag you let go of near an edge snaps to it. Call this once: each call
// adds its own listeners.
function placeBar() {
  bar.setBounds(layout.place(primary().workArea, null));
  if (process.platform === "win32") snapOnRelease(bar, screen, layout);
}
// `pill` is how wide the capsule is once the bar has its size. Windows then
// sends clicks beside the glass to the app below. While it grows, the whole
// window counts, or the glass would be cut off.
let pillNow;
function reshape() {
  if (!orb || bar.isDestroyed()) return;
  const size = layout.last;
  bar.setShape(
    size && Number.isInteger(pillNow)
      ? shape(size, Math.min(pillNow, size.width))
      : [],
  );
}
function position(size, pill) {
  if (size) pillNow = pill;
  const bounds = bar.getBounds();
  const next = layout.fit(screen, bounds, size);
  if (Object.keys(next).some((key) => next[key] !== bounds[key]))
    bar.setBounds(next);
  reshape();
  behind?.look();
  // macOS draws the shadow from the shape of the window's contents.
  if (mac) bar.invalidateShadow();
}
// The orb (app/orb.js): Aether at rest, on Windows. Elsewhere the bar is open
// or hidden, as it always was.
let orb = null;
const barOpen = () =>
  orb ? orb.open : !!bar && !bar.isDestroyed() && bar.isVisible();
// An app that fills the screen (ORB-5): what the Shell last told, what a look at
// the window in front said when the orb came to rest, and whether the keyboard
// just went back to such an app. `before` is what it said before the bar took the
// keyboard, because that alone can change the answer. So `back` only bridges the
// moment until Windows can answer again (`backTimer`).
// `unsure`: the Shell told it while Aether had the keyboard, so nobody could look.
const full = {
  told: false,
  now: false,
  back: false,
  before: false,
  unsure: false,
};
let stopFullScreenWatch, backTimer, fullTimer;
function fullScreenTold(on) {
  full.told = on;
  if (!on) full.back = false;
  full.now = on && fillsScreen();
  full.unsure = on && ownFocused();
  orb?.refresh();
  if (full.now && suggestWire?.up() === "line") suggestWire.left();
  watchFull();
  behind?.look();
}
const screenBusy = () => {
  try {
    return full.told || driver.screenBusy?.() === true;
  } catch {
    return full.told;
  }
};
// A see-through window on top, such as a crosshair, keeps the Shell from saying
// when an app really fills the screen (L11). So only while it calls the screen
// busy does a resting orb look which window is in front, and so does the line of
// an offer.
const alone = () => orb?.resting === true || suggestWire?.up() === "line";
function watchFull() {
  clearInterval(fullTimer);
  if (!alone() || !screenBusy()) return;
  fullTimer = setInterval(() => {
    if (!alone()) return clearInterval(fullTimer);
    full.now = fillsScreen();
    orb.refresh();
    if (full.now && suggestWire?.up() === "line") suggestWire.left();
    if (!screenBusy()) clearInterval(fullTimer);
  }, 2000);
  fullTimer.unref?.();
}
const fillsScreen = () => {
  try {
    return driver.fullScreenApp?.() === true;
  } catch {
    return false;
  }
};
// Whether a click may give the bar's window the keyboard.
const takesKeys = (on) =>
  quietly(() => driver.activates?.(bar.getNativeWindowHandle(), on));
function makeOrb() {
  return new Orb({
    win: bar,
    tell: (resting) => toBar("ui", "rest", resting),
    // The line of an offer takes it no more than the orb does (PROACT-8).
    activates: (on) => takesKeys(on && suggestWire?.up() !== "line"),
    protect: protectBar,
    away: () => full.now || full.back || modeHolds().mode === "gaming",
    live: () =>
      busy ||
      voice ||
      executing !== undefined ||
      reviewing() ||
      recording.active() ||
      numbers.active ||
      !!setup?.active,
    parked: () => !!visibility?.parked,
    keyboardBack() {
      full.back = full.before;
      withKeyboard((input) => letGo(bar, opener ?? previous, input.focus));
    },
    opened() {
      watchPrevious();
      behind?.look();
    },
    rested() {
      behind?.look();
      stopActiveWatch?.();
      stopActiveWatch = null;
      nobodyLooks();
      full.now = fillsScreen();
      watchFull();
      clearTimeout(backTimer);
      if (full.back)
        backTimer = setTimeout(() => {
          full.back = false;
          full.now = fillsScreen();
          orb?.refresh();
        }, 1000);
      suggestWire?.rested();
    },
    // Hide Aether, or a second Escape: nothing stays offered (PROACT-8).
    gone: () => suggestWire?.forget(),
  });
}
// What is in front before the bar takes the keyboard: the app that gets it
// back, and whether it fills the screen.
function seeFront(fullScreen) {
  fullScreenAtOpen = fullScreen;
  if (orb) {
    clearTimeout(backTimer);
    full.before = fillsScreen();
    full.back = false;
  }
  if (process.platform === "win32") {
    seeBehind();
    opener = driver.active?.();
  } else previous = driver.active?.();
  behind?.ask();
}
// Windows asks a clicked window whether it wants the keyboard, before it can
// get it. The orb doesn't, but Electron answers yes for it, so look now.
function orbPressed() {
  if (orb?.resting) seeFront(gameInFront());
  else behind?.ask();
}
// At rest the orb stays out of every picture (ORB-7), and so does the line of
// an offer, which nobody opened, and the bar while a watch takes its pictures
// (WATCH-7). So does the bar while a task works: opened between two steps it
// would look like a change on the screen, and end the task (LEASE-8). Where the
// open bar has real glass it is left out all the time, or it would see itself
// (GLASS-6).
let barGuarded = false;
function protectBar(taking = false) {
  bar.setContentProtection(
    taking ||
      barGuarded ||
      orb?.resting === true ||
      suggestWire?.up() === "line" ||
      behind?.wanted() === true ||
      glassProtected,
  );
}
// The glass of the open bar (app/behind.js), on Windows. `capturing` counts the
// pictures being taken for an AI. `glassProtected`: the bar can still show what
// it was last sent, message number `glassFrame`.
let behind = null,
  capturing = 0,
  glassProtected = false,
  glassFrame = 0;
function makeBehind() {
  const made = new Behind({
    reader: driver.strip(),
    wanted: () => works(nativeTheme),
    open: () => barOpen() && !visibility?.parked,
    front: frontBehind,
    // The Shell's message alone isn't enough (L11), unless it came while the
    // bar had the keyboard. No answer counts as a full-screen app.
    quiet() {
      if (!ownFocused()) full.unsure = false;
      return (
        full.unsure ||
        driver.fullScreenApp() !== false ||
        config.lowResource === true ||
        modeHolds().lowResource
      );
    },
    // A question hangs over the bar and must not be in its glass.
    paused: () =>
      capturing > 0 ||
      videoWatch?.taking === true ||
      reviewing() ||
      readBack.pending(),
    slow: () =>
      bar.getBounds().height > compact.height + 8 ||
      powerMonitor?.isOnBatteryPower?.() === true,
    busy: () => !!voice || busy || executing !== undefined,
    leftOut: () => leftOut(bar),
    rect: () => driver.windowBounds(bar.getNativeWindowHandle()),
    send(picture) {
      if (bar.isDestroyed()) return;
      glassProtected = true;
      bar.webContents.send("behind", picture, ++glassFrame);
    },
  });
  ipcMain.on("glass-again", (event) => fromBar(event) && made.again());
  // The page drew itself without the picture. Once Windows has shown that too,
  // the bar may be in pictures again. Without an answer it stays out.
  ipcMain.on("glass-cleared", async (event, id) => {
    if (!fromBar(event) || id !== glassFrame || made.shown) return;
    try {
      await made.reader.drawn();
      if (id !== glassFrame || bar.isDestroyed()) return;
      glassProtected = false;
      protectBar(!!videoWatch);
    } catch {
      // Not shown yet, for all we know.
    }
  });
  for (const change of ["show", "hide", "blur"])
    bar.on(change, () => made.look());
  nativeTheme?.on?.("updated", () => {
    if (bar.isDestroyed()) return;
    protectBar(!!videoWatch);
    made.look();
  });
  for (const [why, leave, back] of [
    ["lock", "lock-screen", "unlock-screen"],
    ["sleep", "suspend", "resume"],
  ]) {
    powerMonitor?.on?.(leave, () => made.leave(why));
    powerMonitor?.on?.(back, () => made.back(why));
  }
  // Aether can start behind the lock screen, and then no event says so. Without
  // an answer it waits for the unlock.
  let idle;
  try {
    idle = powerMonitor.getSystemIdleState(1);
  } catch {
    // The same as no answer.
  }
  if (idle !== "active" && idle !== "idle") made.leave("lock");
  return made;
}
// Whether the app in front may be behind the glass (GLASS-3). Every question is
// about one window, and it must still be in front at the end. Null for Aether's
// own windows: the last answer counts, so Settings over a password manager
// doesn't turn its no into a yes. With no answer yet (`first`), such as right after
// the start, the window right behind Aether's own is asked about instead.
function frontBehind(first = false) {
  const window = driver.active();
  const front = window ? frontApp("win32", window) : null;
  // Without a name nobody can say it isn't an app to leave alone.
  if (!front || excludedNow("capture", front)) return false;
  const own = front.pid === process.pid;
  let answer = own ? null : true;
  if (!own && !mayBeBehind(window, driver.foregroundBounds(window)))
    return false;
  if (own && first) {
    const next = driver.behindOwn?.();
    const app = next && frontApp("win32", next.window);
    if (app) {
      if (excludedNow("capture", app)) return false;
      if (!mayBeBehind(next.window, next.bounds)) return false;
      if (driver.behindOwn()?.window !== next.window) return false;
      answer = true;
    }
  }
  return driver.active() === window ? answer : false;
}
// Not one that fills a display, but the desktop may.
function mayBeBehind(window, bounds) {
  if (driver.bareDesktop(window)) return true;
  const displays = screen
    .getAllDisplays()
    .map(({ bounds }) => toScreenRect(bounds));
  return !!bounds && !fills(bounds, displays);
}
// Which window had the keyboard before somebody clicks the open bar. The orb
// never takes the keyboard, so nothing asks while it rests (ORB-6).
function watchPrevious() {
  stopActiveWatch?.();
  stopActiveWatch = watchActiveWindow(bar, () => {
    seeBehind();
    if (full.before) full.before = fillsScreen();
  });
}
// The window a request is for, on Windows: the last one in front that is not
// Aether's own (D32, CHAT-12), nor the taskbar on the way to another. The chat
// and Settings ask too while they are open without the keyboard, because the
// orb rests by then.
function seeBehind() {
  // A question or the tray's menu is Aether's own as well.
  const own = ownFocused() || BrowserWindow?.getFocusedWindow?.();
  const window = own ? null : driver.active?.();
  if (window && !driver.passing?.(window)) previous = opener = window;
}
function watched(options) {
  const window = new BrowserWindow(options);
  seeBehind();
  watchActiveWindow(window, seeBehind);
  // Later, when its owner knows that it is gone.
  window.on("closed", () => queueMicrotask(nobodyLooks));
  return window;
}
// The last window that asked is gone. What it saw is soon a window they left long
// ago, and no request may go there.
function nobodyLooks() {
  if (!stopActiveWatch && !chat.window && !settingsWindow.window)
    previous = opener = undefined;
}
// The window that gets the keyboard back when the bar closes without a request.
// It can be the chat or Settings.
let opener;
// The person closed the bar.
function closeBar() {
  endPause();
  if (orb) orb.close();
  else bar.hide();
}
// The icon, the shortcut and a second launch all lead here.
function open() {
  if (waylandOnly || config.onboarded) return show();
  if (setup.active) return setup.returnToWindow();
  return setup.open(config.setupStep || "welcome");
}
// What the menu says. Trouble comes first, with the way to fix it.
function presenceState() {
  const state = {
    tr,
    keys: labels(shortcut),
    busy: busy || reviewing(),
    // The microphone is the meeting's while one runs (MEET-15).
    listening:
      waylandOnly || config.voice === false || meeting.running
        ? undefined
        : voice,
    meeting: meetingHere && config.onboarded ? meeting.running : undefined,
    updates: !waylandOnly,
    updateReady: !!updates.ready,
    settings: !waylandOnly,
    hide:
      !!orb &&
      bar.isVisible() &&
      (!orb.held || pauseShown()) &&
      !busy &&
      !voice,
    offer: suggestWire?.waits() === true && offerReady(),
    text: tr("Ready"),
  };
  if (waylandOnly) return state;
  const off = (text, label, id) =>
    Object.assign(state, { kind: "warn", text: tr(text), fix: { id, label } });
  const { mic, input, screen } = permissionState();
  if (reviewing())
    Object.assign(state, { kind: "warn", text: tr("Waiting for you") });
  else if (busy)
    Object.assign(state, { kind: "busy", text: doingNow || tr("Working") });
  else if (voice) Object.assign(state, { kind: "busy", text: tr("Listening") });
  else if (meeting.running)
    Object.assign(state, { kind: "busy", text: tr("Listening in a meeting") });
  else if (!config.onboarded)
    off("Setup isn’t finished", tr("Finish setup"), "setup");
  else if (config.voice !== false && ["settings", "restricted"].includes(mic)) {
    off("Microphone is off", tr("Turn on microphone"), "mic");
    state.listening = undefined;
  } else if (mac && (input !== "ready" || screen !== "ready"))
    off("Some access is off", tr("Turn on access"), "access");
  return state;
}
function applyPresence() {
  presence.apply(config.show || "both");
}
function choose(id) {
  // The tray's Stop is the person's own.
  if (id === "stop") return personStop();
  if (id === "quit") return app.quit();
  if (id === "updates") return checkForUpdates();
  if (id === "setup") return open();
  if (id === "access") return setup.open("access");
  if (id === "mic") return openMicrophone();
  if (id === "show") return open();
  // The keyboard's way to what the dot says (PROACT-8).
  if (id === "offer") return suggestWire?.open();
  if (id === "meeting") return openMeeting();
  if (id === "meeting-stop") return meeting.stop("stop");
  if (id === "hide") {
    endPause();
    return orb?.sendAway();
  }
  // Settings has boxes to type in, such as for a key. While Aether listens,
  // the bar would give the keyboard back to another app at the first sound.
  if (id === "settings" && voice) stop();
  // On Windows, Settings has its own window, and the bar stays as it is. If
  // the window can't be made, Settings opens in the bar as before.
  if (
    id === "settings" &&
    process.platform === "win32" &&
    !waylandOnly &&
    openSettingsWindow()
  )
    return;
  show({ listen: false });
  if (id === "listen") ui("listen");
  if (id === "settings") ui("open", "main");
}
function openSettingsWindow(page = "main") {
  // Closing it gives the keyboard back to the bar if the bar is still open,
  // with whatever was typed in it. The orb never takes the keyboard, and
  // neither does the line of an offer.
  const theirs = () => barOpen() && suggestWire?.up() !== "line";
  const returnTo = theirs()
    ? {
        isDestroyed: () => bar.isDestroyed(),
        isVisible: theirs,
        focus: () => bar.focus(),
      }
    : null;
  try {
    return settingsWindow.open(page, { returnTo });
  } catch {
    perf.record("settings.window.failed", 1);
    return null;
  }
}
// Opening the bar starts listening. Coming back to one that was only out of
// the way, or opening it for something else, doesn't.
// `offer`: it opens for the card of an offer. Whatever else opens it comes before
// an offer that is on screen, and Ctrl + Space listens then too (PROACT-8).
async function show({ listen = true, offer = false } = {}) {
  if (!bar || bar.isDestroyed()) return;
  const instead = !offer && suggestWire?.opened() === true;
  const opened =
    listen && (instead || !barOpen()) && !visibility?.parked && !setup?.active;
  // Opening a bar that shows a pause starts something new as well.
  const paused = listen && pauseShown();
  if (visibility) visibility.parked = false;
  // Taking focus can make Windows leave exclusive mode immediately.
  const fullScreen = gameInFront();
  if (!bar.isFocused()) {
    if (waylandOnly) {
      fullScreenAtOpen = fullScreen;
      if (busy) stop();
      const { signal } = guard;
      const target = await wayland.target(signal).catch((error) => ({ error }));
      if (signal.aborted || bar.isDestroyed()) return;
      previous = target;
    } else seeFront(fullScreen);
  }
  const warm = resourceState(fullScreen).warmHelpers;
  // A key that is stuck is known by the time they have asked for something.
  if (process.platform === "win32") driver.typing?.();
  orb?.unrest();
  bar.show();
  bar.focus();
  // Only warm the keyboard helper when the pre-focus policy allows it.
  if (warm) guard.access.warm?.();
  // The pill opening and push-to-talk wake a spare Claude process (D18).
  if (warm) wakeClaude();
  // An app that was installed or updated since the last read opens too.
  if (!fullScreen) quietly(() => loadStartApps());
  ui("focus");
  // The stop keys are told only when the bar really opens. A bar that is
  // already up may have Settings open, and a notice would close it. A
  // problem shown first is not covered by the stop notice.
  if (waylandOnly && previous?.error) problem(previous.error.message);
  else if (!offer && !(opened && tellStop())) tellNews();
  if ((opened || paused) && !busy && !voice) ui("opened");
  else if (paused) endPause();
}
// The bar stays above other windows, so it would cover GNOME's dialog.
async function share() {
  if (!driver.gnome) return;
  const token = epoch;
  if (!driver.ready() && bar.isVisible()) {
    visibility.parked = true;
    bar.hide();
  }
  try {
    await driver.open();
  } finally {
    // After Stop, the bar may be hidden for the next request instead.
    if (token === epoch) visibility.restore();
  }
}
// Checking the permission isn't a reason to keep sharing.
async function testSharing() {
  const token = epoch;
  try {
    await share();
    await capture();
  } finally {
    if (token === epoch) {
      if (!busy && !voice) driver.close();
      show({ listen: false });
    }
  }
}
// While Aether waits for the first words, the bar keeps the keyboard, so
// people can type instead. It hands it back as soon as they speak.
let holding = false;
// When a window gets the keyboard back, the ring around its text box fades in
// again. The first picture waits for that, or the next one looks different.
let handedBack = -Infinity;
// Windows can leave the bar the keyboard after all that, such as with no other
// window open. Then the bar steps aside like for a picture, or Aether would wait
// for ever for people to leave a bar they are not using.
function stepAside() {
  if (process.platform !== "win32" || !bar.isFocused()) return false;
  visibility.parked = true;
  bar.hide();
  return true;
}
const rested = () => delay(Math.max(0, handedBack + 250 - performance.now()));
function handBack() {
  if (!holding) return;
  const was = holding;
  holding = false;
  if (!bar || bar.isDestroyed() || !bar.isFocused()) return;
  handedBack = performance.now();
  // Refused while someone else holds the lease: the bar still has the
  // keyboard, so the next hand-back tries again.
  if (
    withKeyboard((input) => letGo(bar, previous, input.focus)) ===
    keyboardRefused
  )
    holding = was;
  else stepAside();
}
// People can click the bar between two spoken requests. Nothing is running then,
// so it isn't a takeover. The bar keeps the keyboard until they speak again. If
// they typed in it, such as in Settings, it stays there. Their next letters must
// not end up in another app, so the request pauses instead.
function barFocused() {
  if (voice && !busy && !linux) holding = "clicked";
}
function barTyped({ type }) {
  if (type === "keyDown" && holding === "clicked") holding = false;
}
// `fromBar` is false for a task that began from the queue: the person didn't
// just use the bar, so the keyboard is never taken from it (QUEUE-2).
// `fromChat` is true for one the person sent in the chat window.
async function release({ fromBar: sent = true, fromChat = false } = {}) {
  const asked = epoch;
  await share();
  // Stopped meanwhile: the bar and the keyboard stay as they are.
  if (asked !== epoch || !bar || bar.isDestroyed()) return;
  if (fromChat && chat.focused()) return leaveChat();
  if (!bar.isFocused()) {
    if (driver.gnome) await driver.release();
    return;
  }
  if (!sent) return;
  handedBack = performance.now();
  if (driver.hypr) {
    await driver.release();
    return;
  }
  if (linux) {
    bar.hide();
    bar.showInactive();
    if (driver.gnome) await driver.release();
    return;
  }
  // Remember the window only if Windows agreed to give it the keyboard.
  let window;
  const forced = withKeyboard((input) =>
    letGo(bar, previous, (target) => {
      window = input.focus?.(target) ? target : undefined;
    }),
  );
  // The keyboard is still in the bar, so the request must not go on as if
  // it reached the person's window.
  if (forced === keyboardRefused)
    throw Error("Paused · Another action is pending.");
  // `kept`: Windows left the bar the keyboard, so any window can come up now.
  return { forced, window, kept: stepAside(), theirs: previous };
}
// The chat steps aside for its own task (CHAT-12). The task is for the window
// behind it: the one the person came from.
function leaveChat() {
  handedBack = performance.now();
  let window;
  const back = withKeyboard((input) => {
    chat.park();
    if (previous && input.focus?.(previous)) window = previous;
  });
  if (back === keyboardRefused)
    throw Error("Paused · Another action is pending.");
  // A screen stream opened before could still show the chat.
  if (streamOpen || streamOpening) ui("release");
  return { window, kept: !window };
}
// Giving the keyboard back from Aether's own bar to the window people came
// from is a focus change, so it needs the lease for that moment (LEASE-1).
// The person just used the bar, so it doesn't wait for them. While a batch
// holds the lease nothing happens, and the caller is told so: it returns
// `keyboardRefused`, never a result that looks like a hand-back.
const keyboardRefused = Symbol("keyboard refused");
function withKeyboard(fn) {
  let input;
  try {
    input = inputLease.tryAcquire({ purpose: "keyboard back" });
  } catch {
    return keyboardRefused;
  }
  try {
    return fn(input);
  } finally {
    input.release("finished");
  }
}
// Windows repeats a key that is held down, and a shortcut with it. Until
// Escape is up again it is the same press: it can stop, but not hide Aether.
let escapeDown = false;
function escapePressed() {
  escapeDown = driver.escapeHeld?.() === true;
  if (escapeDown) setTimeout(escapePressed, 15);
}
function escapeRepeats() {
  if (!escapeDown) {
    escapePressed();
    return false;
  }
  if (busy || voice || executing !== undefined) personStop();
  return true;
}
// The bar shows a draft beside the task at work. This shortcut takes Escape
// before the bar sees it. One press with the keyboard in the draft closes only
// that; the next one, or holding it, stops, whatever the bar says (QUEUE-9).
let editingDraft = false;
function closeDraft() {
  if (!editingDraft || !bar.isFocused()) return false;
  editingDraft = false;
  if (!busy || approvalShown || reviewing() || unsentWatch()) return false;
  ui("draft", "");
  return true;
}
function watchEscape() {
  if (!globalShortcut.isRegistered("Escape"))
    globalShortcut.register("Escape", () => {
      // In front, the chat keeps Esc for its own answer (CHAT-7).
      if (chat.focused()) return void chat.stop();
      if (escapeRepeats() || closeDraft()) return;
      const now = Date.now();
      const watched = unsentWatch();
      if (now - escapeTime < 1000) {
        personStop();
        if (orb) orb.sendAway();
        else bar.hide();
      } else {
        personStop();
        awaitSecondEscape();
        // A watch has already said that nothing was sent.
        if (!watched) end("note", tr("Stopped. Press Esc again to hide."));
      }
      escapeTime = now;
    });
  // The strip names the key that works now (WORK-2).
  stateChanged();
}
// For a second after Escape, another one hides Aether.
function awaitSecondEscape() {
  watchEscape();
  clearTimeout(escapeTimer);
  escapeTimer = setTimeout(() => {
    if (!busy && !voice && !numbers.active) globalShortcut.unregister("Escape");
  }, 1050);
}
function clearOverlay() {
  clearTimeout(clearMarks);
  clearTimeout(pointerTimer);
  if (overlay && !overlay.isDestroyed()) {
    overlay.hide();
    if (pointing) overlay.setContentProtection(false);
    pointing = false;
    overlay.webContents.send("clear");
  }
}
const sharing = createShare(async () => {
  const chosen = aim;
  const selected = driver.gnome && driver.portal.bounds;
  if (driver.gnome && !selected) return null;
  const sources = await desktopCapturer.getSources({
    types: ["screen"],
    thumbnailSize: { width: 0, height: 0 },
  });
  // The task's target changed or was let go of while the screens were found.
  if (chosen !== aim) return null;
  if (!driver.gnome) {
    aimInFront();
    const display = target();
    streamDisplay = aim ? display.id : null;
    // Another display than the primary one is shared only by its own name.
    // Windows can only name the primary display's number.
    if (display.id !== primary().id) return displaySource(sources, display.id);
    return primarySource(sources, display.id, driver.primaryScreen);
  }
  return selected === driver.portal.bounds
    ? portalSource(sources, screen.getAllDisplays(), selected)
    : null;
});
function cancel() {
  videoWatch = null;
  // Whatever was in flight is abandoned. A task that waits for the person
  // stays until they answer or ask something else.
  const task = tasks.current;
  if (task && !task.done && task.status !== taskStates.PAUSED)
    book(() => task.cancel("Stopped."));
  askPerson = false;
  // A live voice connection interrupts at speech onset, before we know the
  // next command.
  guard.reset(numbers.active);
  disarm();
  // The task's display stays: Realtime's ask() interrupts itself, which
  // lands here, right after the target was picked. stop(), finish() and the
  // next run() clear it.
  epoch++;
  inputLease.revoke("epoch");
  goesOn = null;
  ui("cancel");
  if (!numbers.active) clearOverlay();
}
// `keep`: the bar only closes. A task that waits for the person goes on waiting
// (ORB-3).
function stop(message = "", { keep = false } = {}) {
  // The refusal already said why the request ended.
  if (message && refusedEpoch === epoch) message = "";
  const stopping = perf.start("stop.total");
  timeEnd();
  numbers.clear();
  shortcuts.reset();
  clearTimeout(idleTimer);
  clearTimeout(escapeTimer);
  const ending = book(() =>
    tasks.current && !tasks.current.done ? tasks.current : null,
  );
  if (!keep || ending?.status !== taskStates.PAUSED) endTask(message);
  queuedRun = undefined;
  cancel();
  aim = null;
  // Ends a Claude request in flight, whichever client started it. A sign-in
  // that is still waiting ends only on the person's own Stop (personStop).
  claude.cancel();
  sharing.end();
  live?.close();
  live = null;
  // Ends GNOME's screen sharing. Only a new command or voice session opens it.
  driver.close?.();
  // Release the OCR pool with the session; a new one is built on demand.
  closeLabelWorker();
  voice = busy = holding = false;
  spokenRequest = false;
  working?.close();
  visibility?.restore();
  presence?.setToolTip("Aether");
  globalShortcut.unregister("Escape");
  ui("reset");
  stopping();
  if (message && typeof message === "string") problem(message);
  // What comes next in the queue (QUEUE-8): after a failure the next task
  // begins; after a pause, a takeover or a Stop the person wants quiet, so
  // the tasks waiting behind it wait for their Resume.
  if (ending?.status === taskStates.FAILED) setImmediate(drain);
  else if (ending) holdQueue();
}
// Every foreground task waiting its turn is held until the person resumes it.
function holdQueue() {
  book(() => {
    for (const task of tasks.waiting())
      if (task.lane === "foreground") task.held = true;
  });
  showTasks();
}
// The person's Stop also ends a chat's task that still waits, or the chat would
// wait with it.
function endChatWaits() {
  for (const task of tasks.waiting())
    if (task.chat) book(() => tasks.stop(task.id));
}
// The person's own Stop: the bar's Stop button, Esc, the Stop in a question,
// and "stop" or "cancel" typed or said. Only these, the emergency stop,
// Disconnect and quit also end a Claude sign-in that is still waiting.
function personStop() {
  earlier = [];
  endQuestion();
  endChatWaits();
  autonomy.stop("stop");
  mcpServers?.stop();
  everyClaude((each) => each.cancel());
  claude.cancelLogin();
  if (!endWatch()) stop();
  holdQueue();
  recording.stop();
  // A learned run waiting for its blanks drops what was typed (LEARN-27).
  replayWire?.cancel();
  // Heard words waiting to be read back are dropped: nothing is sent.
  readBack.cancel();
  endPause();
  // Also what they asked for beside it, such as closing an app (QUEUE-6). A
  // scheduled check has a time of its own and goes on.
  for (const task of [...tasks.queue])
    if (
      task.lane === "background" &&
      task.scheduled == null &&
      !task.restored
    ) {
      backgroundWork.delete(task);
      book(() => task.cancel("Stopped."));
    }
}
// Aether started again: from the taskbar's jump list (--stop, --settings) or
// by the person. The jump list's Stop is the person's own.
function secondInstance(argv, data) {
  if (argv.includes("--stop")) {
    personStop();
    if (!bar.isDestroyed()) closeBar();
  } else if (argv.includes("--settings") && !waylandOnly) choose("settings");
  else if (
    !argv.includes(LOGIN_FLAG) &&
    Boolean(data?.waylandOnly) === waylandOnly
  )
    open();
}
function listeningTip() {
  return liveModels[provider()] || provider() === "minicpm"
    ? tr("Aether · Sharing screen and microphone")
    : tr("Aether · Listening");
}
// The whole answer, or “OK, the total is 5,888” would be lost.
const onlyDone =
  /^\W*(?:(?:all|ok(?:ay)?)\W+)*(?:done|finished|completed?|ok(?:ay)?)\W*$/i;
const stillOpening =
  "Paused · That app may still be opening. Press Carry on when you see it.";
function finish(message, kind = "done", { note } = {}) {
  timeEnd();
  // A control map keeps its target for the numbered choices made from it.
  if (!numbers.active) dropAim();
  // A task that waits for the person keeps waiting.
  const task = tasks.current;
  if (task && task.status !== taskStates.PAUSED)
    advance(task, taskStates.COMPLETED);
  // What Aether's own checks found (Phase 4A). The model's words are not
  // evidence: unless every step it sent was verified, nothing says Done. If
  // the record can't tell, it isn't confirmed. Read even when the record
  // couldn't complete the task, so that can't make it say Done either.
  const level =
    task && task.status !== taskStates.PAUSED
      ? (book(() => task.evidence().level) ?? "unconfirmed")
      : "none";
  const asked = askPerson;
  askPerson = false;
  if (guard.unverified || guard.unverifiedClick || asked) {
    kind = "notice";
    // It held the rest back, because the keys would have gone somewhere else.
    // Not when only their key did that: the step itself is in doubt then (D32).
    const last = task?.steps.at(-1)?.action ?? "";
    const opening = last === "open" && !asked;
    message =
      opening || (guard.lost && !guard.heldBack)
        ? paused(tr(opening ? stillOpening : targetChanged))
        : unsure(
            tr,
            guard.sawChange
              ? "changed"
              : last === "open"
                ? "open"
                : guard.unverifiedClick || last.includes("click")
                  ? "click"
                  : "input",
          );
  } else if (
    (kind === "done" || kind === "reply") &&
    !["none", "confirmed"].includes(level)
  ) {
    // An answer that says what came of it stays as it is, on screen and aloud,
    // with a small line under it (L8). Words that only claim to be finished give
    // way to Aether's own sentence.
    if (
      typeof message === "string" &&
      message.trim() &&
      (kind === "reply" || !onlyDone.test(message))
    ) {
      kind = "reply";
      note ??= tr("Aether couldn’t check this result itself.");
    } else {
      kind = "done";
      message = tr(unconfirmedEnding);
    }
  }
  if (kind === "done" || kind === "reply") quietly(() => noteAsked(task));
  guard.reset(numbers.active);
  restPointer();
  working?.close();
  visibility?.restore();
  presence?.setToolTip(voice ? listeningTip() : "Aether");
  disarm();
  busy = false;
  queuedRun = undefined;
  end(kind, message, { note });
  ui("busy", false);
  if (!voice) idle();
  // The next task in the queue may begin (Phase 7A), in a later tick.
  setImmediate(drain);
}
// Nothing is listening and nothing runs: the bar lets go of the screen
// stream and the connection closes if nothing new starts soon.
function idle() {
  if (!numbers.active) globalShortcut.unregister("Escape");
  ui("release");
  clearTimeout(idleTimer);
  idleTimer = setTimeout(() => {
    live?.close();
    live = null;
  }, 90000);
}
// Only monitor physical input while a model is deciding what to do.
const cursor = () =>
  compositor ? driver.cursor() : screen.getCursorScreenPoint();
// On a Mac and on Windows, Aether has its own pointer, so people can keep
// using their mouse. On Linux it still drives the only one there is, and
// moving that takes over.
const ownPointer = !linux;
// It moves the real pointer, so it takes a batch's own leased driver.
const pointerFor = (input) =>
  new Pointer({
    driver: input,
    cursor: () => screen.getCursorScreenPoint(),
    toScreen: (p) => (mac ? p : screen.dipToScreenPoint(p)),
  });
const tookMouse = (from, to) =>
  !ownPointer && movedDuringAction(config.pointerMode, from, to);
let monitor;
function disarm() {
  clearInterval(monitor);
  monitor = null;
}
function arm() {
  handBack();
  disarm();
  // Aether sends nothing while an AI thinks. On Windows the person's typing, a
  // held key or the bar having the keyboard ends nothing then (D32): Aether
  // waits for them just before its next input.
  if (process.platform === "win32") return;
  const moved = watchMovement(config.pointerMode);
  let reading = false;
  const id = (monitor = setInterval(
    async () => {
      if (reading) return;
      reading = true;
      let current;
      try {
        current = await cursor();
      } catch (e) {
        if (id === monitor) stop(e.message);
        return;
      } finally {
        reading = false;
      }
      if (id !== monitor) return;
      if (bar.isDestroyed()) return disarm();
      if ((!ownPointer && moved(current)) || driver.typing() || ownFocused()) {
        if (live) live.interrupt();
        else {
          // Pointing runs before any client: end it, and a waiting spare.
          cancel();
          claude.cancel();
        }
        finish(tr("Paused. You took over."), "paused");
      }
    },
    driver.hypr ? 140 : 45,
  ));
}
// Whether Windows keeps this window out of pictures of the screen. Asked while
// the window shows, at each picture: Windows says no for one it has never
// shown. No answer is a no, and then the window hides.
function leftOut(win) {
  if (process.platform !== "win32") return false;
  try {
    return driver.leftOut?.(win.getNativeWindowHandle()) === true;
  } catch {
    return false;
  }
}
let requestId = 0;
const requests = new Map();
// How long the bar has to answer a capture request.
let captureTimeout = 25000;
// The size and JPEG quality of a frame for a model (app/frames.js). Every model
// gets today's default: a long edge of at most 1440 px, quality 78, never
// upscaled.
const framePreset = frames.limits.default;
function frameTarget(size) {
  const target = frames.fit(size, framePreset);
  return { ...target, quality: frames.quality(target) };
}
ipcMain.on("result", (event, id, value, error) => {
  // Only the bar captures, and only for a request it was sent.
  if (!fromBar(event) || !isRequestId(id) || !isMediaResult(value, error))
    return;
  requests.get(id)?.(value, error);
});
async function capture() {
  const output = await driver.monitor();
  const shot = await driver.screenshot(output.name);
  const img = driver.gnome
    ? nativeImage.createFromBitmap(shot.image, {
        width: shot.width,
        height: shot.height,
      })
    : nativeImage.createFromBuffer(shot);
  if (img.isEmpty()) throw Error("No screen image from the desktop.");
  return img;
}
// Every picture of the screen, without Aether's own pointer in it.
function media(kind, arg) {
  // Nothing is captured while a sensitive app is in front.
  try {
    keepOut("capture");
  } catch (error) {
    return Promise.reject(error);
  }
  // Nothing is captured of a display that moved since the task chose it.
  if (aimMoved()) return Promise.reject(Error("Cancelled"));
  // A recording lasts as long as asked, so only still captures are timed.
  const done = kind === "record" ? () => {} : perf.start("capture." + kind);
  // Hiding the pointer and opening a stream can each take time. Never
  // start a delayed read on another display or return a stale picture.
  const held = aim;
  const asked = epoch;
  const current = () => {
    if (held !== aim || asked !== epoch) throw Error("Cancelled");
    // Settings can show a private note (MEMORY-7).
    const win = settingsWindow.window;
    if (
      process.platform === "win32" &&
      settingsWindow.active &&
      win.isVisible() &&
      !win.isMinimized() &&
      !leftOut(win)
    )
      throw Error(
        tr(
          "Aether couldn’t keep Settings out of the picture, so it took none. Close Settings and ask again.",
        ),
      );
    // An answer in a meeting, or after it (MEET-11).
    if (meeting.words && !leftOut(meeting.window))
      throw Error(
        tr(
          "Aether couldn’t keep the answers of your meeting out of the picture, so it took none. Close them and ask again.",
        ),
      );
  };
  const take = async () => {
    settingsWindow.guard(true);
    current();
    if (held) keepOut("capture");
    const result = await takeMedia(kind, arg);
    current();
    if (held) keepOut("capture");
    return result;
  };
  const read = () => (unseen && kind !== "record" ? unseen.read(take) : take());
  // The working indicator stays out of the picture too (WORK-5).
  // And so does the chat (CHAT-3).
  const taken = chat.look(() => (working ? working.look(read) : read()));
  // The glass holds still meanwhile (GLASS-5).
  capturing++;
  return taken.finally(() => {
    capturing--;
    done();
  });
}
// The app in front can change while a picture is taken. It is looked at
// again once the picture is here, and if a sensitive app came to the front
// meanwhile the picture is dropped and the request refused. A picture that was
// asked for by a request that has ended (`asked`, its epoch) is only dropped:
// it must not stop or answer the one that came after.
function kept(value, asked) {
  if (asked !== epoch) throw Error("Cancelled");
  const reason = excludedNow("capture");
  if (reason) throw refuseFor(reason);
  return value;
}
async function takeMedia(kind, arg) {
  const asked = epoch;
  if (driver.gnome && kind === "record") shared();
  if (compositor && kind !== "record") {
    let img = kept(await capture(), asked);
    const size = img.getSize();
    if (kind === "crop") {
      // The region at full resolution, as a PNG.
      const { x, y, width, height } = frames.region(arg, size);
      return img.crop({ x, y, width, height }).toDataURL();
    }
    const target = frameTarget(size);
    // Only the long edge is given, so the image keeps its shape exactly.
    if (target.width !== size.width || target.height !== size.height)
      img = img.resize(
        size.width >= size.height
          ? { width: target.width }
          : { height: target.height },
      );
    return (
      "data:image/jpeg;base64," + img.toJPEG(target.quality).toString("base64")
    );
  }
  // The bar captures. It is told the largest long edge and the quality; it
  // measures the stream itself, and a crop stays at full resolution.
  const frame = {
    maxEdge: framePreset.maxEdge,
    quality: frames.quality(target().size ?? target().bounds) / 100,
  };
  // A stream that shows another display than the task's is let go, so this
  // picture is of the right one. With multiDisplay off both are always null.
  if (
    (streamOpen || streamOpening) &&
    streamDisplay !== (aim?.display.id ?? null)
  )
    ui("release");
  const opening = !streamOpen && !streamOpening;
  if (opening) streamDisplay = aim?.display.id ?? null;
  const opened = opening ? perf.start("capture.open") : null;
  if (opening) streamOpening = opened;
  return new Promise((resolve, reject) => {
    const id = ++requestId;
    const timer = setTimeout(
      () => requests.get(id)?.(null, "Screen capture timed out."),
      captureTimeout,
    );
    // A recording runs for seconds. If a sensitive app comes to the front
    // meanwhile, it ends there and nothing of it is kept.
    const watch =
      kind === "record" &&
      setInterval(() => {
        const reason = asked === epoch && excludedNow("capture");
        if (!reason) return;
        clearInterval(watch);
        requests.get(id)?.(null, refuseFor(reason).message);
      }, 250);
    requests.set(id, (value, error) => {
      clearTimeout(timer);
      clearInterval(watch);
      requests.delete(id);
      // The stream is open once a frame came back, and nothing released it
      // in between.
      if (opening && streamOpening === opened) {
        streamOpening = null;
        if (!error) {
          opened();
          streamOpen = true;
        }
      }
      if (error) reject(Error(error));
      else
        try {
          resolve(kept(value, asked));
        } catch (refused) {
          reject(refused);
        }
    });
    ui("media", {
      id,
      kind,
      arg,
      fresh: driver.gnome && kind === "record",
      ...(kind === "frame" ? { frame } : {}),
    });
  });
}
// The overlay covers the display being worked on. Once showing, it moves
// only to a task's own target (multiDisplay), never with the setting off.
function placeOverlay() {
  if (!overlay.isVisible()) return overlay.setBounds(shared().bounds);
  if (!aim) return;
  const now = overlay.getBounds?.();
  const bounds = aim.display.bounds;
  const same =
    now && ["x", "y", "width", "height"].every((k) => now[k] === bounds[k]);
  if (!same) overlay.setBounds(bounds);
}
function mark(s) {
  if (!overlay || overlay.isDestroyed()) return;
  placeOverlay();
  overlay.showInactive();
  overlay.webContents.send("mark", s);
  clearTimeout(clearMarks);
  clearTimeout(pointerTimer);
  if (s.action !== "numbers") clearMarks = setTimeout(clearOverlay, 7000);
}
// Aether's own pointer glides to where it's about to act. It's kept out of
// screenshots, or the check that nothing changed there would see it.
let pointing = false,
  pointerTimer,
  unseen;
async function showPointer({ x, y }) {
  if (!overlay || overlay.isDestroyed()) return;
  clearTimeout(pointerTimer);
  clearTimeout(clearMarks);
  placeOverlay();
  pointing = true;
  overlay.setContentProtection(true);
  overlay.showInactive();
  const slow = !!config.slow;
  overlay.webContents.send("mark", { action: "pointer", x, y, slow });
  await delay(slow ? 720 : 220);
}
function tapPointer() {
  if (pointing) overlay.webContents.send("mark", { action: "tap" });
}
// It stays between steps and leaves soon after the work ends.
function restPointer() {
  if (!pointing) return;
  clearTimeout(pointerTimer);
  pointerTimer = setTimeout(clearOverlay, 900);
}
async function openProgram(name) {
  if (folders.includes(name)) {
    const error = await shell.openPath(app.getPath(name));
    if (error) throw Error("Could not open the " + name + " folder.");
    return;
  }
  if (linux) return driver.launch(name);
  if (process.platform === "win32" && isWindowsApp(name))
    return openWindowsApp(name);
  const target = programs[name][mac ? 0 : 1];
  if (mac) await promisify(execFile)("/usr/bin/open", ["-a", target]);
  else if (target.endsWith(".exe"))
    await new Promise((resolve, reject) => {
      const child = require("node:child_process").spawn(target, [], {
        detached: true,
        stdio: "ignore",
      });
      child.once("error", reject);
      child.once("spawn", () => {
        child.unref();
        resolve();
      });
    });
  else await shell.openExternal(target);
}
// Whether opening this app brings back a window that's in front already. On
// Windows, most apps open another one, and text has to wait for that.
function alreadyThere(name) {
  if (folders.includes(name)) return false;
  const target = programs[name]?.[mac ? 0 : 1];
  const app = frontApp();
  if (!app) return false;
  if (mac) return !!target && app.file === target + ".app";
  // An app from the Start menu, of which only a few are known to keep one window.
  if (!target) return app.id.toLowerCase() === expectedApp(name)?.id;
  return (
    app.id.toLowerCase() === target.replace(/:$/, ".exe") && /:$/.test(target)
  );
}
// What the bar says while something happens. Never the words being typed.
function doing({ action, text }) {
  if (action === "open")
    return tr("Opening {name}", {
      name: text.replace(/^\w/, (c) => c.toUpperCase()),
    });
  return tr(
    {
      move: "Moving the mouse",
      click: "Clicking",
      double_click: "Clicking",
      right_click: "Clicking",
      type: "Typing",
      press: "Pressing keys",
      scroll: "Scrolling",
      copy_region: "Taking a screenshot",
      record: "Recording",
    }[action] || "Working",
  );
}
// Connections report these steps in English. Anything else is a reply that
// is still being written.
const steps = {
  "Transcribing locally…": "Working",
  "Looking…": "Looking at your screen",
  "Thinking…": "Thinking",
  "Thinking locally…": "Thinking",
  "Checking…": "Checking the result",
  "Connecting to ChatGPT…": "Connecting to ChatGPT",
  "Planning…": "Making a plan",
  "Searching the web…": "Searching the web…",
};
// What the working indicator may say about the step (WORK-2): fixed words, and
// an app's name only from Aether's own list. An app a model names from the
// Start menu, and anything it wrote, stays out.
let stripWords = "";
const stripStep = (step) =>
  step.action === "open" &&
  !Object.hasOwn(programs, step.text) &&
  !folders.includes(step.text)
    ? tr("Opening an app")
    : doing(step);
function progress(text) {
  if (text === "Listening…") return ui("listening");
  if (Object.hasOwn(steps, text)) {
    stripWords = tr(steps[text]);
    return status(stripWords);
  }
  stripWords = "";
  ui("answering", text);
}
// The task record (app/task.js): what the person asked for, where it is and
// which steps already ran. It is bookkeeping: a mistake in it is counted in
// perf and never stops a command. In memory it holds the person's own request,
// with any text that asks to type. Its steps hold names, ids, outcomes, short
// plain words and hashes: no screenshot, typed text or field value.
function book(fn) {
  try {
    return fn();
  } catch {
    perf.record("task.bookkeeping", 1);
    return undefined;
  }
}
// Moves a task on, through PLANNING when the record has to pass it (a request
// that ends before anything was planned).
function advance(task, next, reason) {
  if (!task || task.done || task.status === next) return;
  book(() => {
    if (
      !task.can(next) &&
      task.can(taskStates.PLANNING) &&
      transitions[taskStates.PLANNING].includes(next)
    )
      task.to(taskStates.PLANNING);
    task.to(next, reason);
  });
}
// How stop() ends the task, the way the bar tells it: a pause waits for the
// person, Stop and a declined question cancel, anything else failed.
// stop() is the safety path, so this never throws: anything that isn't words
// (an Error, a number) ends the task as failed.
function endTask(message) {
  book(() => {
    const task = tasks.current;
    if (!task || task.done) return;
    const text = typeof message === "string" ? message : "";
    if (!text && message) {
      advance(task, taskStates.FAILED, "The task failed.");
      return;
    }
    const original = (text && originals.get(text)) || text;
    if (typeof original === "string" && original.startsWith("Paused · "))
      advance(task, taskStates.PAUSED, original);
    else if (!original || ["Action cancelled", "Cancelled"].includes(original))
      task.cancel("Stopped.");
    else advance(task, taskStates.FAILED, "The task failed.");
  });
}
// A new task for a new request. Whatever was there before is cancelled by
// Tasks.create, which refuses only while a task is moving the pointer or
// typing; every caller cancels that one first (cancel() above).
// With `resume` (a checkpoint the person chose to carry on), the new task
// carries on its record and its D5 lock. Without, any paused checkpoint is
// forgotten: only the last paused task can be carried on.
let adopting = null;
function newTask(text, resume = null, procedure = null) {
  if (typeof text === "string" && text.trim()) objective = text;
  const parent = tasks.current;
  // Within this run of Aether, the parent's step prints come along too.
  const inherited =
    resume &&
    parent &&
    (resume.id ? book(() => marks().owns(parent, resume.id)) : true)
      ? [...(parent.resumed?.prints ?? []), ...checkpoint.prints(parent)]
      : [];
  if (resume && parent && !parent.controlling)
    quietly(() => marks().release(parent));
  // A queued task (Phase 7A) begins as itself, so the sheet's row is the
  // task that runs.
  const queued = adopting;
  adopting = null;
  const task = book(() =>
    queued && !resume && queued.status === taskStates.CREATED
      ? tasks.begin(queued)
      : tasks.create({
          objective: objective || "Spoken request",
          resumedFrom: resume ? { ...resume, prints: inherited } : null,
          // A learned procedure's run names it (8D).
          ...(procedure ? { parent: procedure } : {}),
        }),
  );
  // The words themselves, and whether they were heard: Carry on needs both,
  // whatever was asked, or said to the microphone, since.
  if (task) task.asked = { words: request, heard: !typedRequest, procedure };
  // Without words of its own, `request` is from before (PROACT-15).
  if (task && text === undefined) task.notOwn = true;
  if (task && resume) {
    quietly(() => marks().adopt(task, resume));
    // The row it came from after a restart is carried on by this task.
    const row = resume.id ? book(() => tasks.find(resume.id)) : null;
    if (row?.restored && !row.done) book(() => row.cancel("Carried on."));
  } else if (task) {
    resuming = null;
    quietly(() => checkpoints?.forget(task));
  }
  return task;
}
// What the person typed or said for this task, and nothing else: the request,
// the few before it that ran steps, and the task it joined. A resumed task's
// words also hold Aether's report. A live conversation gives no words, so every
// site it names asks (ASK-13). In memory only, and Stop forgets them.
let earlier = [];
function ownWords(task) {
  // A paste in the chat names nothing, and neither does what stands around it.
  if (!request || task?.chat?.pasted) return "";
  if (earlier.at(-1) !== request) earlier = [...earlier, request].slice(-5);
  return [
    ...earlier,
    task?.resumed ? "" : task?.objective,
    routing.joinOf(task)?.objective,
  ]
    .filter(Boolean)
    .join("\n");
}
// The task a batch belongs to. Model steps join the request's task. A command
// of the person's own (a quick command, a number) is a task by itself, unless
// the request was made for it and nothing ran yet.
function taskFor(own) {
  const task = tasks.current;
  const live = task && !task.done && task.status !== taskStates.PAUSED;
  if (live && (!own || (!task.steps.length && !task.step))) return task;
  return newTask();
}
// The current task for the UI state model (Phase 1C). Never sent to a model.
function taskState() {
  return book(() => tasks.snapshot()) ?? null;
}
// The cost() class of a step, from the app in front. undefined when it can't
// be worked out, which the record reads as costly.
function consequenceOf(step) {
  try {
    return cost(step, { app: guard.front?.() ?? null });
  } catch {
    return undefined;
  }
}
// What the step is meant to do, in a few words. Never the words typed.
function expectation({ action, text }) {
  if (action === "open") return `${text} is open and in front.`;
  if (action === "type") return "The text is in the box that has the keyboard.";
  if (action === "scroll") return "The page scrolled.";
  if (action === "press") return "The keys reached the app in front.";
  return "The click reached its target.";
}
// Whether a step did what it was meant to (app/verify.js), from facts Aether
// can read and the guard's pixel check. It only reads. Tests replace both.
let verifyStep = verifyOutcome;
// On Windows a model's step is also checked with UI Automation
// (app/controls/windows.js facts()): the window in front, the focused field,
// its scroll position and its value. The value and field id share one
// read-only reply. The helper has its own 1850 ms timeout. It is asked
// only before typing or scrolling (capture) and after a step (verify).
// A fact that throws, or hasn't answered after `factWait` ms, reads as
// unavailable, and the verifier falls back. Of the person's own commands only
// typing asks, once it is done, whether every letter arrived (L4); they and the
// workflows never wait for it before they act. The field's value is handed
// straight to app/verify.js, which keeps only a count, a length and a keyed
// hash: main.js never logs, stores or sends it.
let factWait = 2000;
const uiaFactNames = [
  "frontWindow",
  "fieldId",
  "scrollPosition",
  "fieldValue",
  "editing",
];
function uiaFacts() {
  let facts;
  try {
    facts = require("./controls/windows").facts();
  } catch {
    return {};
  }
  const safe = {};
  for (const name of uiaFactNames) {
    const fact = facts?.[name];
    if (typeof fact !== "function") continue;
    safe[name] = inTime(fact);
  }
  return safe;
}
// `fromModel` is false for the person's own commands and workflows.
let readFacts = (changed, fromModel = false) => ({
  ...factsFor({ platform: process.platform, changed }),
  ...(fromModel && process.platform === "win32" ? uiaFacts() : {}),
});
// The facts a verifier reads about the desktop after a step. Reading one that
// answers is an observation, as a screenshot or a pixel check is.
const observations = [
  "frontApp",
  "frontWindow",
  "fieldValue",
  "fieldId",
  "fileStat",
  "scrollPosition",
  "controls",
];
// LV2: the locator (app/locate.js, D16) for the clicks of Claude's plan that
// name their target by meaning, and the controls an expected outcome looks
// for. Windows only, through the UI Automation helper, in the grid of the
// display the guard reads. The cache of targets found before lives in
// memory for this run only. It returns data: a point, a confidence and a
// route, never a step. Tests replace makeLocator.
const targetCache = createTargetCache();
function windowsLocator() {
  if (process.platform !== "win32") return null;
  let windows;
  try {
    windows = require("./controls/windows");
  } catch {
    return null;
  }
  if (typeof windows?.snapshot !== "function") return null;
  const look = windowsLook({ adapter: windows, bounds: () => guard.bounds() });
  const found = createLocator({
    routes: [
      uiaRoute({ adapter: windows }),
      cacheRoute({ adapter: windows, cache: targetCache }),
    ],
    look,
    frontApp,
    keepOut,
    confidence: () => targetConfidence(config),
  });
  return { ...found, controls: async () => (await look())?.items ?? null };
}
let makeLocator = windowsLocator;
// A fact that hasn't answered after `factWait` ms reads as unavailable.
function inTime(fact) {
  return () =>
    new Promise((resolve) => {
      const timer = setTimeout(() => resolve(null), factWait);
      timer.unref?.();
      const answer = (value) => {
        clearTimeout(timer);
        resolve(value ?? null);
      };
      Promise.resolve()
        .then(() => fact())
        .then(answer, () => answer(null));
    });
}
// Only one of the four verdict words is recorded, with plain words or none,
// so task.finish() can't refuse it and leave the step running. `observed`
// says whether any fact answered.
async function checkStep(
  step,
  { startedAt, changed, captured, fromModel, expect, controls, harmless },
) {
  let observed = false;
  try {
    const facts = readFacts(changed, fromModel);
    // The control a step of Claude's plan should bring up (LV2), read from
    // UI Automation after the exclusions, never from pixels.
    if (facts && expect?.target && typeof controls === "function")
      facts.controls = inTime(() => {
        keepOut("capture");
        return controls();
      });
    const watched = facts && typeof facts === "object" ? { ...facts } : facts;
    // Only for a click that costs nothing (L3), in the grid of the step.
    if (watched)
      watched.editing =
        harmless && typeof facts.editing === "function"
          ? async () => {
              const box = place(await facts.editing(), guard.bounds());
              if (box) observed = true;
              return box;
            }
          : undefined;
    if (watched)
      for (const name of observations)
        if (typeof facts[name] === "function")
          watched[name] = async (...args) => {
            const value = await facts[name](...args);
            if (value !== null && value !== undefined) observed = true;
            return value;
          };
    const verdict = await verifyStep(step, {
      startedAt,
      before: captured,
      facts: watched,
      ...(expect ? { expect } : {}),
    });
    if (verdict && verdicts.includes(verdict.verdict))
      return {
        verdict: verdict.verdict,
        reason: typeof verdict.reason === "string" ? verdict.reason : null,
        observed,
      };
  } catch {
    perf.record("task.bookkeeping", 1);
  }
  return {
    verdict: "unverified",
    reason: "Aether could not check the result.",
    observed,
  };
}
// D5: a step Claude proposes is never sent when it may already have
// happened, or when the record can't take it. The batch stops there and the
// person is told; nothing is dropped silently. Enforcement scope (D5): only a
// batch Claude proposed is held to the record (`enforce`). For every other
// AI, and for the person's own commands and workflows, the record is only
// bookkeeping: a refusal is counted and that step goes unrecorded, and their
// guard rules decide as before.
const notRepeated = "Paused · Aether didn’t repeat a step it couldn’t confirm.";
const notRun = "Paused · Aether didn’t run that step. Ask again.";
const notSaved =
  "Paused · Aether couldn’t save to this computer’s disk, so it didn’t run that step. Check that there is free space.";
// A resumed task (P4b): a step it can't put to the person, and a desktop
// that no longer matches the checkpoint.
const cantAsk =
  "Paused · Aether carried on, but it can’t ask you about that step, so it didn’t run it. Do it yourself or ask again.";
const appChanged =
  "Paused · The app in front changed since the task was paused. Ask again.";
// Under `enforce` it fails closed: any refusal or mistake in the record, of
// whatever kind, stops the batch before the step's input.
function refuse(error, enforce) {
  if (!enforce) return;
  if (error?.name === "TaskError" && error.code === "repeat")
    throw Error(notRepeated);
  if (error?.name === "TaskError" && error.code === "checkpoint")
    throw Error(notSaved);
  throw Error(notRun);
}
// What recovery.decide() says about one finished step of Claude's batch.
// `checkable` is false when nothing could be observed after it: no
// screenshot, no pixel change and no fact that answered.
function decideStep(task, id, checkable) {
  const record = task.steps.find((step) => step.id === id);
  return (
    book(() =>
      recovery.decide(
        task,
        record
          ? { verdict: record.outcome, reason: record.observed }
          : "unverified",
        {
          stopped: task.signal.aborted,
          takeover: task.status === taskStates.PAUSED,
          step: id,
          checkable,
        },
      ),
    ) ?? { action: "ask" }
  );
}
// What happened to each step of Claude's last batch, for its next round, in
// Aether's own fixed words: never the step's text or a verifier's reason.
const ranWords = {
  verified: "ran, and Aether confirmed the result.",
  changed:
    "ran and changed the screen, but Aether couldn't confirm the result.",
  unverified: "ran, but Aether couldn't check it.",
  failed: "ran, but the expected result didn't happen.",
  interrupted: "was interrupted, so it may or may not have happened.",
};
// A click Claude described that couldn't be used (LV2): to the person, in
// Aether's own words. Never a name read from the screen.
const lostWords = {
  missing:
    "Paused · Aether couldn’t find the control that step names, so nothing was clicked. Ask again.",
  ambiguous:
    "Paused · More than one control fits that step, so nothing was clicked. Say which one and ask again.",
  unsure:
    "Paused · Aether wasn’t sure enough which control that step means, so nothing was clicked. Ask again.",
  disabled:
    "Paused · The control that step names can’t be used right now, so nothing was clicked.",
  stale:
    "Paused · The control that step names has changed, so nothing was clicked. Ask again.",
};
const lostOther =
  "Paused · Aether couldn’t use the control that step names, so nothing was clicked. Ask again.";
const notConfirmed =
  "Paused · Aether couldn’t confirm the control just before clicking, so it didn’t click. Ask again.";
// These go back to Claude once per task, in Aether's words; the next one,
// and every other miss, is the person's (Q23: low confidence asks the
// person directly).
const missReport = {
  missing: "Aether couldn't find its target on the screen.",
  disabled: "its target is there, but it can't be used now.",
  stale: "its target had changed since Aether last found it.",
  moved: "another window came to the front that its last picture didn't show.",
  away: "nobody could tell which window it was for, so nothing was sent.",
  unsettled:
    "the screen changed by itself just before it, so nothing was sent.",
};
const missedOnce = new WeakSet();
// How often a task's next step met a screen that was still changing. After three
// looks it is the person's: a page can move for ever.
const unsettled = new WeakMap();
function batchReport(batch) {
  if (!batch || !Array.isArray(batch.actions)) return "";
  const surprise = batch.surprise;
  return batch.actions
    .map((action, index) => {
      const name = /^[a-z_]{1,20}$/.test(action) ? ` (${action})` : "";
      const head = `Step ${index + 1}${name}`;
      if (surprise?.index === index && missReport[surprise.code])
        return `${head} did not run: ${missReport[surprise.code]}`;
      if (surprise?.index === index && surprise.code === "unseen")
        return `${head} ${ranWords[batch.outcomes[index]] ?? ranWords.unverified} Aether didn't see the control it expected afterwards, so it stopped the plan there.`;
      if (index > batch.reached || (surprise && index > surprise.index))
        return `${head} did not run.`;
      if (!batch.tracked[index]) return `${head} ran.`;
      return `${head} ${ranWords[batch.outcomes[index]] ?? ranWords.unverified}`;
    })
    .join(" ");
}
// After Claude's batch: what recovery.decide() says about its last finished
// step, with the task moved to match. A batch that sent nothing goes on as
// before. The guard's own doubt (a step that changed nothing, keys that may
// have gone elsewhere) always puts it to the person.
function judge() {
  const task = tasks.current;
  const batch = lastJudged?.task === task ? lastJudged : null;
  const id = batch ? batch.id : null;
  // A key the person pressed after a step that did work only holds the rest
  // back until Claude has looked again (D32). So does an app that is slow to
  // open: nothing was sent to it yet.
  let doubt =
    !guard.heldBack &&
    !guard.opening &&
    !!(guard.unverified || guard.unverifiedClick);
  // Its next picture shows whether the app came.
  if (guard.opening) guard.unseen = false;
  let decision;
  if (!task || task.done) decision = { action: "stop" };
  else if (id == null) decision = { action: doubt ? "ask" : "continue" };
  else if (task.signal.aborted || task.status === taskStates.PAUSED)
    decision = decideStep(task, id, batch.checkable);
  // Each tracked step was judged as it finished, and the batch stopped at
  // the first that wasn't done or continue.
  else decision = batch.decision ?? decideStep(task, id, batch.checkable);
  // A harmless click after which nothing changed (L3): Claude looks again and
  // plans something else. The click itself stays refused.
  if (
    doubt &&
    !guard.lost &&
    decision.action === "replan" &&
    task.steps.find((step) => step.id === id)?.missed
  )
    doubt = guard.unverified = guard.unverifiedClick = false;
  if (doubt && ["done", "continue", "replan"].includes(decision.action))
    decision = { action: "ask" };
  const { action } = decision;
  if (action === "done" || action === "continue")
    advance(task, taskStates.PLANNING);
  else if (action === "replan") {
    advance(task, taskStates.RECOVERING, "Planning a different approach.");
    advance(task, taskStates.PLANNING);
  } else if (action === "ask") {
    advance(task, taskStates.PAUSED, "Waiting for you to check the result.");
    askPerson = true;
  } else if (action === "fail")
    advance(task, taskStates.FAILED, "Aether tried other ways and stopped.");
  // Kept until a step that sends input takes it, however many batches
  // without one come first.
  if (action === "replan") pendingReplan = { task, id };
  const report = batchReport(batch);
  // Every step of Claude's plan ran and Aether confirmed each one itself
  // (LV2), with nothing unexpected. Then Claude's answer can stand without
  // another round, and only then may a look-ahead draft be used (D19).
  const checked =
    !!batch &&
    !batch.surprise &&
    batch.reached === batch.actions.length - 1 &&
    batch.actions.every((name, index) =>
      batch.tracked[index]
        ? batch.outcomes[index] === "verified"
        : ["wait", "label", "box", "line"].includes(name),
    ) &&
    batch.tracked.some(Boolean);
  const verified = action === "done" && checked;
  return {
    action,
    ...(verified ? { verified: true } : {}),
    ...(checked && !doubt ? { checked: true } : {}),
    ...(action === "replan" ? { replanOf: id } : {}),
    // Plain words about the step, for Claude's next round. Never typed text.
    ...(typeof decision.reason === "string" ? { reason: decision.reason } : {}),
    ...(report ? { report } : {}),
  };
}
let executing;
// Not typed again: what is there already would be doubled.
const lettersLost =
  "The text in the box isn’t exactly what you asked for. Check it. Aether didn’t type it again.";
// Which run() a request is, and the one that began from the queue (Phase
// 7A): its batches take the lease with `wait`. Counted by run(), not by the
// epoch, which a client may move on inside its own ask().
let runs = 0;
let queuedRun;
// Count the person's clicks and keys as they come, from the first picture until
// nothing is running and the microphone is off. A Mac does that itself. Windows forgets a short click that
// brought another window to the front.
let counting;
function countInput() {
  if (counting || process.platform !== "win32") return;
  lastFront = null;
  lookAtHands();
  counting = setInterval(() => {
    lookAtHands();
    if (busy || voice || executing !== undefined) return;
    clearInterval(counting);
    counting = undefined;
  }, 10);
  counting.unref?.();
}
// On Windows, keys pressed while the bar or Settings has the keyboard, and
// clicks on them, do nothing in the app Aether works in (D32), so they don't
// count. Such a click shows as theirs once their window has the keyboard, which
// takes a moment.
const ownKeys = () => process.platform === "win32" && ownFocused();
let allClicks = null,
  ownClicks = 0,
  overOwn = null;
function personClicks() {
  const all = driver.clicks?.();
  if (all == null || process.platform !== "win32") return all;
  allClicks ??= all;
  if (all !== allClicks) {
    const at = screen.getCursorScreenPoint();
    // These two strips never take the keyboard, so nothing more tells (WORK-9).
    // Nothing of another app is ever above them.
    if (
      (working?.clicks && inside(working.win, at)) ||
      (inside(meeting.window, at) && meeting.covers(at))
    )
      ownClicks += all - allClicks;
    else if (
      inside(bar, at) ||
      inside(settingsWindow.window, at) ||
      inside(chat.window, at)
    )
      overOwn = {
        count: (overOwn?.count ?? 0) + all - allClicks,
        at: performance.now(),
      };
    allClicks = all;
  }
  if (overOwn && ownFocused()) ownClicks += overOwn.count;
  if (overOwn && (ownFocused() || performance.now() - overOwn.at > 300))
    overOwn = null;
  return all - ownClicks;
}
// The window the person works in, or null: never one of Aether's own. While one
// of those has the keyboard, it is the one from before.
let lastFront = null,
  lastProgram = null,
  lastFrontAt = -Infinity;
function personFront() {
  if (process.platform !== "win32") return null;
  if (ownFocused()) return lastFront;
  const window = frontNow();
  if (window) lastFrontAt = performance.now();
  if (window && window !== lastFront) {
    lastFront = window;
    lastProgram = frontApp()?.id.toLowerCase() ?? null;
    // One host shows the windows of many Store apps.
    if (lastProgram === "applicationframehost.exe") lastProgram = null;
  }
  return window;
}
// The window an AI's input is for (D32): the one that was in front in its newest
// picture, or the one its own steps opened since. `acted` is what the person had
// clicked and pressed when Aether last sent something, and `seen` the same for
// the picture.
let inView = null;
// Whose window a step can bring to the front: null for none, "any", or a program.
// A scroll opens nothing. What an AI's click or key opens belongs to the program
// it went to: another program's window can be a stranger's, so the AI looks at it
// first. Nobody can look for the person's own steps, and what they or an AI ask to
// open is another program's (app/verify.js says whether it is the right one).
function opensFor(action, fromModel) {
  if (["scroll", "move"].includes(action)) return null;
  return fromModel && action !== "open" ? lastProgram : "any";
}
// Whether the window that came to the front is Aether's own doing: the person did
// nothing since its last step `hand`, and that step clicked in it or can have
// opened it.
const broughtBy = (hand) =>
  untouched(hand) &&
  (hand.opens === "any" ||
    (!!hand.opens && hand.opens === lastProgram) ||
    (!!hand.clicked && hand.clicked === lastFront));
// From the bar the person can go to any window, without a key or click that
// counts. So only what was in front before that can be Aether's own doing, and
// only when Aether's last step was already sent: a step can also run while the
// bar has the keyboard, and then that window was there before it (L18).
function lookAtHands() {
  guard.hands();
  if (!inView || !ownFocused()) return;
  if (broughtBy(inView.acted) && lastFrontAt > inView.acted.at)
    inView.front = lastFront ?? inView.front;
  inView.acted = inView.seen = null;
}
// `own` says the person chose these steps (a quick command, a number or a
// saved workflow); otherwise a model proposed them. `task` names the task
// they belong to when the caller knows it.
async function act(steps, localOnly = false, options = {}) {
  // validate()'s rules, then the registry's: an unknown tool, key, type or
  // range refuses the whole batch before any input (REG-1, REG-2).
  // Claude's plan may hold up to 20 described steps (LV2, Q23).
  checkSteps(steps, undefined, {
    plan: options.plan === true && options.enforce === true,
  });
  if (!steps.every((s) => ["label", "line", "box", "wait"].includes(s.action)))
    acted = true;
  return runBatch(steps, localOnly, undefined, {
    own: localOnly,
    ...options,
  });
}
// A workflow resolves names as the desktop changes. Keep ownership of the
// desktop and the expected pointer for the entire sequence, including waits.
async function runBatch(steps, localOnly, resolveStep, options = {}) {
  if (executing === epoch || reviewing())
    throw Error("Paused · Another action is pending.");
  // Aether's own input is never sent while it records the person.
  if (recording.active()) throw Error("Paused · Stop the recording first.");
  const token = (executing = epoch);
  countInput();
  let plan = null,
    input;
  try {
    // One holder of the mouse and keyboard at a time (LEASE-1, LEASE-2). The
    // person's own request takes it at once, and execute() waits for their
    // hands before each input (D32). A holder that asks with `wait` gets it
    // only when they're done (LEASE-3).
    // Without a wait the grant is immediate, so nothing else runs first.
    // A task that waited in the queue (Phase 7A) is the first that asks
    // with `wait`: the person may be in the middle of something.
    input =
      options.wait === true || (queuedRun !== undefined && queuedRun === runs)
        ? await inputLease
            .acquire({
              purpose: "task",
              wait: true,
              signal: guard.signal,
              // Only the bar can say it, and Claude's picture may have put
              // that away.
              onWait: (why) => {
                visibility.review(true);
                status(waitingFor(why));
              },
            })
            .finally(() => visibility.review(false))
        : inputLease.tryAcquire({ purpose: "task" });
    if (token !== epoch) throw Error("Cancelled");
    batchInput = input;
    const task = options.task ?? taskFor(!!options.own);
    if (task && !resolveStep && Array.isArray(steps)) {
      const tracked = steps.filter((step) => step && mutates(step)).length;
      // The next message to the bar carries it; a state sent now would
      // run ahead of what the bar shows.
      if (tracked > 0)
        plan = planned = {
          task,
          total: task.steps.length + tracked,
          whole: !!options.own && task.steps.length === 0,
        };
    }
    return await execute(steps, localOnly, resolveStep, {
      ...options,
      task,
      input,
    });
  } catch (error) {
    // Nothing of that step was sent: Claude looks again and plans the rest.
    if (lookAgain.has(error) && token === epoch && lastJudged) {
      lastJudged.surprise = {
        index: lastJudged.reached,
        code: lookAgain.get(error),
      };
      return "";
    }
    // The first failure, takeover included, ends autonomous mode and says
    // why (AUTO-6).
    autonomy.failed(error);
    throw error;
  } finally {
    // Finished, failed, stopped or taken over: held keys are let go (LEASE-5).
    input?.release("finished");
    working?.stepBack();
    if (batchInput === input) batchInput = null;
    if (executing === token) executing = undefined;
    if (plan && planned === plan) planned = null;
    // Stop told the bar while this still ran. After a normal batch the next
    // message does.
    if (token !== epoch) stateChanged();
  }
}
// The driver of the batch that holds the lease, for leaveBar().
let batchInput = null;
// What the pill says while a batch waits for the lease, or for the person's
// hands. Anything else is the name of the one key they hold.
function waitingFor(why) {
  if (why === "typing") return tr("Waiting until you stop typing…");
  if (why === "pressing") return tr("Waiting until you let go of the mouse…");
  if (why === "moving") return tr("Waiting until you stop moving the mouse…");
  if (why === "own") return tr("Waiting until you’re in your app…");
  if (why.startsWith(inApp))
    return tr("Waiting until you’re in {app}…", {
      app: why.slice(inApp.length),
    });
  if (why === "fullScreen")
    return tr("Waiting until the full-screen app is closed…");
  return tr("Waiting until you let go of {key}…", { key: why });
}
// What Aether waits for when its input is for a window that isn't in front: the
// name of that window's app, from its program and never from its title.
const inApp = "in ";
function awayFrom(
  window,
  file = window && !driver.desktop?.(window) && driver.appOf?.(window),
) {
  const app = appLabel(file);
  return app ? inApp + app : "own";
}
// The programs that the request at work has opened. Aether may put their windows
// in front by itself, and those of an app the person named (LEASE-9). A message
// with a paste in it names none, as in ownWords().
let openedApps = { token: null, files: new Set() };
function mayBring(window) {
  const file = driver.appOf?.(window);
  return (
    !!file &&
    ((openedApps.token === epoch && openedApps.files.has(file)) ||
      namesApp(tasks.current?.chat?.pasted ? "" : request, file))
  );
}
// Not over an app that fills the screen, and never away from one that Aether
// leaves alone: the rest of a password would be typed into the other window.
const mayInterrupt = () =>
  !fillsScreen() && modeHolds().mode !== "gaming" && !excludedNow("input");
// How long hands are still before Aether puts such a window in front. Longer
// than the 0.4 seconds before input: they may be reading, or between two words.
const bringAfter = 1500;
// "typing", the name of a modifier key that is held alone, or null. Windows
// leaves out a key that is stuck (app/input-guard.js, watchKeys).
function keysHeld() {
  if (!driver.typing?.()) return null;
  return heldModifier(driver.heldKeys?.() ?? []) ?? "typing";
}
// What Aether's input waits for on Windows (D32), or null: the person's keys,
// one of Aether's own windows with the keyboard and, before the pointer is
// used, a mouse button.
function handsOn(mouse) {
  if (ownFocused()) return "own";
  return keysHeld() ?? (mouse && driver.pressing?.() ? "pressing" : null);
}
// Thrown by a check that may not wait, where the pointer is already borrowed.
const handsBusy = Object.assign(Error("Paused · You took control"), {
  code: "hands",
});
// Thrown when nobody knows which window Claude's next step is for, with nothing
// of it sent.
const noWindow = Error("Paused · The target changed. Ask again.");
// Thrown when the screen changed by itself just before a step of Claude's.
const stillDrawing = Error("Paused · The target changed. Ask again.");
const lookAgain = new Map([
  [noWindow, "away"],
  [stillDrawing, "unsettled"],
]);
// What Carry on does while Aether waits for a window, or null.
let goesOn = null;
// Waits, with the reason in the pill, until the person has kept their hands off
// for a moment. There is no time limit: Stop is in reach all the while. Nothing
// looked at before counts afterwards, so the caller looks again. While it waits
// for a window, the bar has Carry on next to Stop, which calls `goOn`.
async function handsOff({ stopped, look, pause = delay, goOn = leaveBar }) {
  const said = doingNow;
  visibility.review(true);
  try {
    await inputLease.untilQuiet(look, {
      stopped,
      onWait: (why) => {
        goesOn = why === "own" || why.startsWith(inApp) ? goOn : null;
        status(waitingFor(why));
        ui("goOn", !!goesOn && waitingFor(why));
      },
      pause,
    });
  } finally {
    if (goesOn === goOn) {
      goesOn = null;
      ui("goOn", false);
    }
    visibility.review(false);
  }
  status(said || tr("Working"));
}
// What the person is doing now, for a holder that waits (LEASE-3). A pointer
// counts as moving only against a look taken a moment ago.
let lastLook = null;
function personActivity() {
  const keys = keysHeld();
  if (keys) return keys;
  if (driver.pressing?.()) return "pressing";
  const at = screen.getCursorScreenPoint();
  const before = lastLook;
  lastLook = { at, time: performance.now() };
  if (
    before &&
    lastLook.time - before.time < 250 &&
    (before.at.x !== at.x || before.at.y !== at.y)
  )
    return "moving";
  if (process.platform === "win32" && driver.fullScreen?.() === true)
    return "fullScreen";
  return null;
}
// The same without waiting, or null. Only Windows can tell at once.
function frontNow() {
  const window = process.platform === "win32" && driver.active();
  return window && !driver.passing?.(window) ? window : null;
}
// The window that has the keyboard, once Windows has finished moving it.
const inFront = (check, expected) =>
  foreground(driver.active, check, delay, {
    expected,
    passing: driver.passing,
  });
async function keyboardTarget(signal, check, expected) {
  signal.throwIfAborted();
  let target;
  if (process.platform === "win32") target = await inFront(check, expected);
  else if (mac) target = await settledWindow(frontWindow, expected, delay);
  else if (driver.keyboardTarget) target = await driver.keyboardTarget(signal);
  else return null;
  signal.throwIfAborted();
  if (!target) throw Error("Paused · The target changed. Ask again.");
  return target;
}
// A grid point {x, y} on a display's frame (app/displays.js) as a DIP point,
// or null when it has no place there. displays.gridToDip() rounds, then keeps
// the pixel on the display, the sum main.js has always used, so a click with
// multiDisplay off, or on the primary display, lands where it did before.
function gridPoint(area, g) {
  return (area && displays.gridToDip(area, g)) || null;
}
// Where the pointer is, in the grid, or null when it is off the display.
// displays.dipToGrid() decides whether it is on the display. The value is the
// sum main.js has always used, the pixel's own edge rather than the middle
// dipToGrid() gives, so a model is told the very numbers it was told before;
// gridPoint() gives the same pixel back from either.
function pointerGrid(area, point) {
  const on = area && displays.dipToGrid(area, point);
  if (!on?.inside) return null;
  const b = area.dip;
  const x = ((point.x - b.x) * 1000) / b.width,
    y = ((point.y - b.y) * 1000) / b.height;
  return x >= 0 && y >= 0 && x < 1000 && y < 1000 ? { x, y } : null;
}
// No input goes to a point inside one of Aether's own visible windows
// (Settings, the question, setup): the bar is parked, the rest refuse.
function overOwnWindow(point) {
  if (!point) return;
  for (const win of BrowserWindow?.getAllWindows?.() ?? []) {
    // A click-through working indicator (WORK-4) is passed over like the
    // parked bar: a click there lands on the app under it. The one with a Stop
    // has stepped aside by now, or is refused.
    if (win === bar || win === overlay || working?.passes(win)) continue;
    if (inside(win, point))
      throw Error(tr("Aether doesn’t click its own windows."));
  }
}
// A scroll goes to where the pointer is, and after a press on the meeting's strip it
// rests there. That window never steps aside, so the scroll goes to the middle of the
// app in front instead. Null when the pointer is elsewhere, or that place isn't
// the app's own.
function pastMeeting(point) {
  if (!inside(meeting.window, point)) return null;
  const box = driver.foregroundBounds?.();
  if (!box) return null;
  const physical = {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(box.y + box.height / 2),
  };
  if (driver.windowAt?.(physical) !== driver.active?.()) return null;
  return { physical, at: screen.screenToDipPoint(physical) };
}
function inside(win, point) {
  if (!win || win.isDestroyed()) return false;
  const b = win.getBounds();
  return (
    point.x >= b.x &&
    point.y >= b.y &&
    point.x < b.x + b.width &&
    point.y < b.y + b.height &&
    win.isVisible()
  );
}
// For the person's own key command, which has no picture to compare with (D32):
// what they had pressed when they gave it, and which box had the keyboard when
// Aether first had to wait for them.
function ownPlace(step) {
  const since = guard.hands();
  let box = null;
  return {
    waits(window) {
      const theirs = !ownFocused() && (!window || frontNow() === window);
      box ??= theirs ? guard.keysAt().catch(() => null) : null;
    },
    box: () => box,
    // Anything but typing acts on what is in the box: Enter would send a
    // message they were still writing.
    again: async () => guard.still(await box, since, step.action !== "type"),
  };
}
// Whether the person has clicked and pressed nothing since `hand`, which says
// what they had done when Aether sent its last input and how much of it was its
// own.
function untouched(hand) {
  const now = guard.hands();
  return (
    !!hand &&
    ["clicks", "strokes", "jumps"].every(
      (key) => now[key] - hand[key] <= (hand.own[key] ?? 0),
    )
  );
}
async function execute(steps, localOnly, resolveStep, options = {}) {
  const { task, judged = false, enforce = false, input } = options;
  // A resumed task (P4b) is held to the record whichever AI proposed it:
  // its checkpoint's lock and its fresh look fail closed.
  const strict = enforce || !!task?.resumed;
  const pointer = pointerFor(input);
  // A model proposed these steps, rather than the person choosing them.
  const fromModel = !options.own;
  // Only the first step that sends input replaces the earlier one. For
  // Claude, the step recovery asked to replace waits for it (pendingReplan).
  let replacing = options.replanOf ?? null;
  if (enforce && pendingReplan?.task === task) replacing = pendingReplan.id;
  // What happens to each step, for judge() and Claude's next round.
  const batch = judged
    ? {
        task,
        id: null,
        decision: null,
        checkable: true,
        actions: steps.map((step) => step?.action),
        tracked: [],
        outcomes: [],
        reached: -1,
      }
    : null;
  if (judged) lastJudged = batch;
  // Set when recovery says a step of Claude's batch wasn't done: nothing
  // after it runs.
  let halt = false;
  // The locator, for a plan's clicks described by meaning (LV2).
  const finder = steps.some((step) => step?.target !== undefined)
    ? makeLocator()
    : null;
  if (task?.status === taskStates.CREATED) advance(task, taskStates.PLANNING);
  disarm();
  if (!localOnly) shortcuts.reset();
  const token = epoch;
  // The whole batch is checked before its first step: no input goes to a
  // sensitive app in front.
  const sends = steps.some((step) => sendsInput(step, localOnly));
  if (sends) leaveAlone("input");
  const { signal } = guard;
  // The display the grid is on: the task's target for a model's steps and
  // for a numbered choice made from a control map on it, the primary display
  // for the person's other commands.
  const display = fromModel || aim ? target() : primary();
  const area = compositor
    ? { dip: await driver.monitor() }
    : displays.frame(display);
  // A display that has no usable place can't take a point. Nothing runs.
  if (!area && steps.some((step) => step?.x != null))
    throw Error(targetChanged);
  if (aimMoved()) throw Error("Cancelled");
  // On Windows a target chosen by the window in front takes physical pixels
  // for the pointer: a mixed-DPI display can address pixels between two
  // whole DIP points. The primary display keeps main.js's own sums.
  const physicalFrame =
    !compositor && aim?.frame && display.id !== primary().id ? aim.frame : null;
  let last = await cursor(),
    result = "";
  const windows = process.platform === "win32";
  // Whether the step being checked sends input to the app in front, and whether
  // that takes the pointer. Each check, after every wait and question, looks at
  // that app again.
  let touching = false,
    mouse = false;
  const aimAt = (step) => {
    bound = options.window !== undefined;
    touching = sendsInput(step, localOnly);
    mouse = touching && !["press", "type"].includes(step.action);
  };
  // The window the input is for. The person's own command starts from the one
  // they opened the bar in.
  // `options.window` is the one they were in when they asked, if that was a
  // while ago (QUEUE-2), and `options.from` the one that just got the keyboard
  // back from the bar.
  if (options.window === null) throw Error(targetChanged);
  const view =
    !localOnly && inView?.token === token
      ? inView
      : {
          token,
          front:
            options.window ??
            options.from ??
            personFront() ??
            ((windows && ownFocused() && previous) || null),
          acted: null,
        };
  inView = view;
  // Another window can be on another display. The steps wait for theirs.
  if (sends && windows && !ownFocused() && frontNow() === view.front)
    aimInFront();
  // The window the next input is for, or null. When this request just opened an
  // app, it is that app's new window from the moment it is there, and the next
  // one if that was only a sign that the app is starting. One it had before can
  // hold the person's own work, so Claude looks at it first. For steps that
  // nobody plans again, it counts once the person has it in front.
  const wanted = () => {
    const { opened } = view;
    if (opened && !(opened.found && driver.exists?.(view.front) !== false)) {
      const all = driver.windowsOf(opened.file);
      const [window, another] = all.filter((one) => !opened.had.includes(one));
      const now = ownFocused() ? null : frontNow();
      const next =
        window && !another
          ? window
          : view.lost && !(batch && enforce) && all.includes(now)
            ? now
            : null;
      if (next) view.front = next;
      if (next || opened.found) view.lost = !next;
      opened.found = !!next;
    }
    return view.lost ? null : view.front;
  };
  // Whether another window is in front now. One that Aether's own last step
  // brought there is the right one, as long as the person did nothing since.
  const away = () => {
    wanted();
    if (view.lost) return true;
    const now = ownFocused() ? null : personFront();
    if (!now || now === view.front) return false;
    // The window the opened app had before can hold the person's own work (LEASE-9).
    const { opened } = view;
    if (batch && enforce && opened && !opened.found && opened.had.includes(now))
      return true;
    if (view.front && !broughtBy(view.acted)) return true;
    view.front = now;
    return false;
  };
  // Whether another window ends the step instead of holding it back: the person
  // said yes for the window they were asked about, or the text is half typed.
  let bound = false;
  const look = async (reviewed = false) => {
    if (token !== epoch) throw Error("Cancelled");
    // Every last-moment check, the guard's own before a native press
    // included, needs the live lease (LEASE-1).
    input.assert();
    if (aimMoved()) throw Error("Cancelled");
    // Aether's own window isn't the app the input is for: it waits below.
    const own = windows && ownFocused();
    // Its display is looked at in check(), once the right window is in front.
    if (touching && !own) leaveAlone("input");
    // The question just closed. Its app may not have the keyboard back yet.
    if (reviewed && windows && !own) await inFront(() => look());
    const current = await cursor();
    if (reviewed && !ownPointer) last = current;
    if (token !== epoch) throw Error("Cancelled");
    if (
      !windows &&
      (tookMouse(last, current) || ownFocused() || driver.typing())
    )
      throw Error("Paused · You took control");
    return current;
  };
  // On Windows it waits while the person's hands are on the keyboard (D32), and
  // counts that in `waits`: what was looked at before has to be looked at again.
  const check = async (reviewed = false) => {
    if (reviewed && reviewed !== "autonomous") {
      bound = true;
      // The question itself can still be in front for a moment.
      const until = performance.now() + 400;
      while (windows && away() && performance.now() < until) {
        await delay(20);
        await look();
      }
    }
    for (;;) {
      const current = await look(reviewed);
      if (windows && touching && (handsOn(mouse) || away())) {
        if (bound && !handsOn(mouse)) throw Error(targetChanged);
        await personDone();
        reviewed = false;
        continue;
      }
      // Claude's picture has no chat in it, so the step can be for what is
      // behind the window (CHAT-7).
      if (touching && (mouse || !localOnly) && chat.aside()) {
        await delay(400);
        reviewed = false;
        continue;
      }
      if (touching) keepOut("input");
      return current;
    }
  };
  // Only on Windows does it ever wait.
  check.waits = windows ? 0 : undefined;
  // The same without waiting, for when something of the person's is held.
  check.now = async () => {
    const current = await look();
    if (windows && touching && (handsOn(mouse) || away())) throw handsBusy;
    if (touching) keepOut("input");
    return current;
  };
  const personDone = async () => {
    check.waits++;
    // In another window there is no box of theirs to compare with later.
    if (!away()) place?.waits(view.front);
    lookAtHands();
    // The bar was opened from Settings: no window of theirs is known.
    if (ownFocused() && driver.active() === view.front) view.front = null;
    const { front: shown } = view;
    // Since when their hands are still, where the pointer was, and whether
    // Aether has put its window in front since they last did something.
    let calm = null,
      spot = null,
      brought = false,
      gone = false;
    const desktop = (window) => driver.desktop?.(window) === true;
    await handsOff({
      // Carry on: the window the task works in, or else the one from before.
      goOn: () => {
        let window = bound ? null : wanted();
        if (view.lost && !bound) {
          // Never the window from before the app was opened, nor one of two.
          const all = view.opened ? driver.windowsOf(view.opened.file) : [];
          if (all.length === 1) [window] = all;
          else if (!judges()) return void (gone = true);
        }
        guard.hands();
        letGo(
          bar,
          window && !desktop(window) ? window : previous,
          input.bringForward ?? input.focus,
        );
        stepAside();
      },
      stopped: () => {
        // The window they would go back to was closed.
        if (gone || (wanted() && driver.exists?.(view.front) === false))
          throw Error(targetChanged);
        return token !== epoch || !input.live();
      },
      look: () => {
        const hands = handsOn(mouse);
        const at = screen.getCursorScreenPoint();
        if (
          hands ||
          driver.pressing?.() ||
          (spot && (spot.x !== at.x || spot.y !== at.y))
        ) {
          calm = null;
          brought = false;
        }
        spot = at;
        if (hands && hands !== "own") return hands;
        const window = bound ? null : wanted();
        const named = !bound && view.lost ? view.opened?.file : undefined;
        if (hands) return awayFrom(window, named);
        // Nobody can look again, so they show which window of that app it is.
        if (named && !judges()) return awayFrom(null, named);
        if (!window || (!away() && frontNow() === window)) return null;
        // Nobody works in the desktop: it ends below, or Claude looks again.
        if (desktop(window) && frontNow()) return null;
        calm ??= performance.now();
        if (
          !brought &&
          performance.now() - calm >= bringAfter &&
          mayBring(window) &&
          mayInterrupt()
        ) {
          brought = true;
          quietly(() => input.bringForward?.(window));
        }
        return awayFrom(window);
      },
      pause: (ms) => {
        // A live connection would take the wait for a stalled action.
        if (!localOnly) live?.typingPause?.(ms);
        return delay(ms);
      },
    });
    // The bar goes out of the next picture again.
    if (!localOnly) visibility.park();
    await delay(85);
    const now = await inFront(() => look(), view.front);
    if (handsOn(mouse)) return;
    if (now && !bound) {
      const window = wanted();
      // The last picture doesn't show a window that came during the wait.
      if (
        view.lost ||
        (judges() && view.front !== shown) ||
        (now !== view.front && (window ? desktop(window) : judges()))
      )
        throw judges() ? noWindow : Error(targetChanged);
    }
    // Nobody can say whether this is the window they gave the task in.
    if (view.front ? !now : now && !driver.passing?.(now))
      throw Error(targetChanged);
  };
  let place = null,
    // Whether this step counts as sent.
    begun = false;
  // Whether Claude can be asked again instead: its own plan, with nothing of
  // this step sent and no yes given for it.
  const judges = () => !!batch && enforce && !bound && !begun;
  const orLook = (sight) =>
    sight.catch((error) => {
      const times = unsettled.get(task) ?? 0;
      const mine = error?.code === "unsettled" && task && judges();
      if (!mine || times >= 3) throw error;
      unsettled.set(task, times + 1);
      throw stillDrawing;
    });
  for (const [index, step] of steps.entries()) {
    let s = step;
    begun = false;
    working?.stepBack();
    const { waits: earlier } = check;
    if (batch) batch.reached = index;
    aimAt(step);
    place =
      localOnly && ["press", "type"].includes(step.action) && needsReview(step)
        ? (options.place ?? ownPlace(step))
        : null;
    // Nobody can go back from a window that came to the front without the person
    // or the AI's last step. Nothing goes there: the AI looks again. While the
    // window of an app that was just opened isn't known, check() waits for it.
    if (
      fromModel &&
      touching &&
      windows &&
      untouched(view.acted ?? view.seen) &&
      away() &&
      !view.lost
    ) {
      if (batch) batch.surprise = { index, code: "moved" };
      result = [result, guard.lookFirst()].filter(Boolean).join(" ");
      break;
    }
    if (resolveStep) {
      await check();
      s = await resolveStep(step, check);
      await check();
      if (!s) continue;
      checkSteps([s]);
      aimAt(s);
    }
    const a = s.action;
    if (token !== epoch) throw Error("Cancelled");
    const pointerInput = a.includes("click") || a === "scroll";
    if (!["label", "line", "box", "open", "record"].includes(a)) await check();
    if (timing && !timing.acted) {
      timing.acted = true;
      perf.record(timing.kind + ".firstAction", perf.now() - timing.began);
    }
    stripWords = stripStep(s);
    // Its number, before it is recorded as begun.
    if (planned && planned.task === task && mutates(s))
      planned.step = task.steps.length + 1;
    status(doing(s));
    // LV2: a click Claude described by meaning is found on this computer, as
    // a point in the grid. None, two that fit, or less confidence than the
    // owner's setting: no input. Its words are only compared with names.
    let located = null;
    if (s.target !== undefined) {
      let code = "missing";
      located = finder
        ? await finder.locate(s.target, {
            signal,
            report: (why) => (code = why),
          })
        : null;
      await check();
      if (!located) {
        if (
          batch &&
          enforce &&
          task &&
          missReport[code] &&
          !missedOnce.has(task)
        ) {
          missedOnce.add(task);
          batch.surprise = { index, code };
          break;
        }
        throw Error(lostWords[code] ?? lostOther);
      }
      s = { ...s, x: located.point.x, y: located.point.y };
    }
    // Just before input: the same control, in the same window, from a fresh
    // read, once per result. A no sends nothing.
    const confirmTarget = async () => {
      if (!located) return;
      const ok = await finder.recheck(located, { signal });
      if (!ok) throw Error(notConfirmed);
      await check();
    };
    // Approval may move the pointer. Preserve the original destination for
    // model clicks that omitted a position. Explicit built-in commands keep
    // their existing behavior, including the local scroll shortcut.
    // On a task's target display, a model's scroll without a place also
    // needs the pointer on that display: it scrolls what is under it.
    if (
      !localOnly &&
      s.x == null &&
      (a.includes("click") || (aim && pointerInput))
    ) {
      const at = pointerGrid(area, last);
      if (!at)
        throw Error(
          area && !compositor && display.id !== primary().id
            ? tr("Pointer outside the display Aether is working on.")
            : "Pointer outside the primary display.",
        );
      s = { ...s, ...at };
    }
    // Every step that sends input is in the record. A model can't choose the
    // id or the step it replaces, so neither is taken from the step itself.
    const tracked = !!task && mutates(s);
    // Claude's step that sends input is never sent unrecorded.
    if (enforce && !task && mutates(s)) throw Error(notRun);
    if (batch) batch.tracked[index] = tracked;
    let stepId = null,
      startedAt,
      captured;
    // A resumed task asks the person before each step that changes
    // something. An open or a key the guard doesn't review can't be asked
    // about, so it isn't run (P4b).
    if (tracked && task.resumed && !needsReview(s) && s.action !== "scroll")
      throw Error(cantAsk);
    if (tracked) {
      // The plan's description and expected outcome aren't input: the record
      // keeps the located point.
      const {
        id: _id,
        replanOf: _replanOf,
        target: _target,
        expect: _expect,
        ...plain
      } = s;
      if (replacing != null) {
        plain.replanOf = replacing;
        replacing = null;
        if (pendingReplan?.task === task) pendingReplan = null;
        // The stricter gate for a step proposed in recovery.
        let allowed;
        try {
          allowed = recovery.allow(task, plain);
        } catch {
          allowed = { ok: false };
        }
        if (!allowed?.ok) throw Error(notRepeated);
      } else if (enforce) {
        // A step that sends the same input as one that failed or may have
        // happened is never sent, in recovery or not (D5).
        let repeat;
        try {
          repeat = task.steps.some(
            (done) =>
              (done.outcome === "failed" || done.uncertain) &&
              sameInput(done, plain),
          );
        } catch {
          repeat = true;
        }
        if (repeat) throw Error(notRepeated);
      }
      try {
        stepId = task.propose(plain, {
          consequence: consequenceOf(s),
          expected: expectation(s),
          own: !fromModel,
          // Input goes only to the program a resumed task was paused in.
          ...(task.resumed
            ? { app: checkpoint.appKey(frontApp()?.id ?? null) }
            : {}),
        });
      } catch (error) {
        if (error?.code === "changed") {
          // The checkpoint no longer matches the desktop: it is dropped.
          quietly(() => marks().invalidate(task.resumed?.id));
          throw Error(appChanged);
        }
        refuse(error, strict);
        perf.record("task.bookkeeping", 1);
      }
      if (strict && (typeof stepId !== "string" || !stepId))
        throw Error(notRun);
    }
    // From here on the step counts as sent, even if nobody learns what it did.
    const begin = () => {
      if (touching) view.opened = null;
      if (begun || stepId == null) return;
      begun = true;
      startedAt = Date.now();
      try {
        task.start(stepId);
      } catch (error) {
        refuse(error, strict);
        perf.record("task.bookkeeping", 1);
      }
    };
    // Bind each key step before review. An earlier click may legitimately
    // select a window, but approval must never transfer to another one.
    const target =
      a === "type" || a === "press"
        ? await keyboardTarget(signal, check)
        : null;
    const checkKeys = async () => {
      const changed = "Paused · The target changed. Ask again.";
      if (
        target &&
        process.platform !== "win32" &&
        (await keyboardTarget(signal, check, target)) !== target
      )
        throw Error(changed);
      await stays?.();
      // A focus lookup can itself await a helper. Check takeover again.
      await check();
      // After a wait everything is looked at again, and this once more.
      if (looked !== check.waits) return;
      // The window can be away for a moment. A click meanwhile still counts.
      const both = async () => {
        await check();
        if (looked === check.waits) await stays?.();
      };
      if (
        process.platform === "win32" &&
        (await inFront(both, target)) !== target
      )
        throw Error(changed);
      if (looked === check.waits) await stays?.();
    };
    // It arrives while the target is checked, and before any question.
    const shown =
      ownPointer && s.x != null && (a === "move" || pointerInput)
        ? showPointer(s)
        : null;
    if (tracked && !localOnly && needsReview(s))
      advance(task, taskStates.WAITING_FOR_APPROVAL);
    // A button the guard presses itself counts as sent from just before the
    // press, so a press that is interrupted or times out is in the record.
    const onInput = () => {
      input.assert();
      if (tracked) advance(task, taskStates.EXECUTING);
      begin();
    };
    const measure = stepId != null && (a === "type" || a === "scroll");
    const windowsRead = measure && fromModel && process.platform === "win32";
    let checkHands, scrollWindow;
    // On Windows a key they pressed meanwhile counts as a wait (D32): what was
    // looked at before it is looked at again. A click could have chosen another
    // place, so it ends the step.
    const captureFacts = async () => {
      let waits;
      if (windowsRead) {
        await check();
        ({ waits } = check);
        const hands = guard.hands();
        const window = frontNow();
        if (!window || (target && window !== target))
          throw Error(targetChanged);
        // A short click or key can be over before the helper replies.
        if (a === "scroll") scrollWindow = window;
        checkHands = (quick) => {
          if (token !== epoch) throw Error("Cancelled");
          const now = guard.hands();
          if (hands.clicks !== now.clicks)
            throw quick && overOwn
              ? handsBusy
              : Error("Paused · You took control");
          if (hands.strokes !== now.strokes) check.waits++;
        };
      }
      captured = await captureBefore(s, readFacts(false, fromModel)).catch(
        () => undefined,
      );
      if (windowsRead) {
        if (overOwn) await delay(80);
        await check();
        if (waits !== check.waits) return;
        checkHands();
        if ((target ?? scrollWindow) !== frontNow()) throw Error(targetChanged);
      }
    };
    // No verifier wait may separate the final typing check from the input.
    const factsFirst =
      windowsRead && a === "type" && !localOnly ? captureFacts : undefined;
    // A learned run reads its field again after the question (final review
    // 1, finding 5): the resolver's own last-moment check.
    const recheckField =
      a === "type" && typeof resolveStep?.beforeTyping === "function"
        ? resolveStep.beforeTyping
        : undefined;
    // One is for a model's step, the other for the person's own: never both.
    const beforeTyping = factsFirst ?? recheckField;
    const before = localOnly
      ? { again: place?.again }
      : await orLook(
          guard.before(s, check, {
            // A resumed task asks before every step it can ask about (P4b).
            requireReview: !!resolveStep || !!task?.resumed,
            onInput,
            beforeTyping,
            said: ownWords(task),
            own: !fromModel,
            ...(located ? { confirm: confirmTarget } : {}),
          }),
        );
    if (token !== epoch) throw Error("Cancelled");
    if (tracked) advance(task, taskStates.EXECUTING);
    // The guard has just looked at everything. For the person's own command
    // nobody has.
    let looked = localOnly ? earlier : check.waits;
    if (measure && !factsFirst) await captureFacts();
    if (token !== epoch) throw Error("Cancelled");
    let arrived = false;
    // What the person does from here on isn't part of this step. `own` is what
    // Aether is about to add to the counts. A Mac counts its shortcuts too.
    let hand;
    const starts = (own = {}) => {
      hand = {
        ...guard.hands(),
        own,
        at: performance.now(),
        window: frontNow(),
        opens: opensFor(a, fromModel),
        there: a === "open" && alreadyThere(s.text),
        // Whether keys follow. They must not go where the person just clicked.
        keys: steps
          .slice(index + 1)
          .some(({ action }) => action === "type" || action === "press"),
      };
    };
    const clicking = async (place) => {
      const double = a === "double_click" ? 2 : 1;
      // Windows tells that a button went down, not how often.
      starts({ clicks: mac ? double : 1 });
      hand.clicked = driver.windowAt?.(place);
      await input.click(place, a === "right_click" ? "right" : "left", double);
      // Look once, so the next press counts by itself.
      guard.clicks();
    };
    let stays = null;
    const ready = () => {
      starts({ strokes: mac && a === "press" ? 1 : 0 });
      // Nobody looked at the screen for the person's own command, so only the
      // clicks since now count.
      const same = target && guard.stays(localOnly ? hand.clicks : undefined);
      stays =
        same &&
        (async () => {
          try {
            same();
          } catch (error) {
            // It may have been on the bar, which gets the keyboard in a moment.
            if (!overOwn) throw error;
            await delay(80);
            same();
            check.waits++;
          }
        });
    };
    ready();
    // Looks again at everything since the question, for as long as Aether has
    // waited for the person since the last look. Only before the step's input.
    const lookAgain = async () => {
      while (looked !== check.waits) {
        looked = check.waits;
        await before.again?.();
        if (measure && !factsFirst) await captureFacts();
        ready();
      }
    };
    const verify = async () => {
      view.acted = hand;
      const before = view.front;
      await judgeStep();
      if (!windows) return;
      if (!ownFocused()) {
        // What Aether opened is in front, whatever the person did meanwhile.
        if (a === "open" && alreadyThere(s.text)) view.front = personFront();
        away();
      }
      // Another app is open now, and nobody can say in which window.
      if (
        a === "open" &&
        wanted() === before &&
        (ownFocused() || frontNow() !== before)
      )
        view.lost = true;
    };
    const judgeStep = async () => {
      if (!localOnly) {
        if (token !== epoch) throw Error("Cancelled");
        if (a === "move") return guard.hover(s, before);
        const feedback = await guard.after(s, steps[index + 1], {
          arrived,
          settle: true,
          hand,
        });
        // Written for a model, so the person's own step leaves it out.
        if (feedback && fromModel)
          result = [result, feedback].filter(Boolean).join(" ");
      }
      if (!begun || stepId == null) return;
      advance(task, taskStates.VERIFYING);
      // Recorded only. What happens next is decided as before, by the guard.
      const changed = !localOnly && guard.sawChange === true;
      const harmless = fromModel && a === "click" && guard.costs === null;
      const { verdict, reason, observed } = await checkStep(s, {
        startedAt,
        // A quick command isn't compared with the screen.
        changed,
        captured,
        fromModel,
        harmless,
        // What Claude's plan expects to see after the step (LV2).
        ...(fromModel && s.expect ? { expect: s.expect } : {}),
        controls: finder?.controls,
      });
      book(() =>
        task.finish(stepId, verdict, reason, {
          missed: harmless && !changed,
          named: guard.named,
        }),
      );
      // A target that worked may be found faster next time.
      if (located && verdict === "verified")
        quietly(() => finder.remember(located));
      if (!batch || lastJudged !== batch) return;
      batch.id = stepId;
      batch.outcomes[index] = verdict;
      // Nothing could be seen after it: no screenshot, no pixel change and
      // no fact that answered.
      batch.checkable = claude.imageVerified === true || changed || observed;
      if (!enforce) return;
      // Every step of Claude's batch is judged, not only the last.
      batch.decision = decideStep(task, stepId, batch.checkable);
      if (!["done", "continue"].includes(batch.decision.action)) halt = true;
      // The outcome the plan expected wasn't seen: the plan stops there and
      // goes back to Claude, unless recovery already stopped it (LV2).
      else if (s.expect !== undefined && verdict !== "verified") {
        batch.surprise = { index, code: "unseen" };
        halt = true;
      }
    };
    if (before.pressed) {
      // The guard pressed it natively, after the question.
      begin();
      Object.assign(hand, before.hands);
      tapPointer();
      await delay(55);
      await verify();
      if (guard.unverified || halt) break;
      continue;
    }
    if (["label", "box", "line"].includes(a)) {
      mark(s);
      continue;
    }
    if (a === "copy_region") {
      if (visibility.park()) await delay(55);
      const data = await media("crop", s);
      await check();
      const prefix = "data:image/png;base64,";
      if (!data.startsWith(prefix)) throw Error("Expected a PNG screenshot");
      const image = new Blob(
        [Buffer.from(data.slice(prefix.length), "base64")],
        {
          type: "image/png",
        },
      );
      await clipboard.write([new ClipboardItem({ "image/png": image })]);
      result = localOnly ? tr("Screenshot copied") : "Screenshot copied";
      continue;
    }
    if (a === "record") {
      ui("record", s.seconds);
      const data = await media("record", s.seconds);
      if (token !== epoch) return;
      const file = path.join(
        app.getPath("videos"),
        "Aether-" + Date.now() + ".webm",
      );
      await fs.promises.writeFile(file, Buffer.from(data));
      result = localOnly
        ? tr(mac ? "Saved to Movies" : "Saved to Videos")
        : "Saved " + path.basename(file);
      continue;
    }
    if (a === "open") {
      begin();
      // Opening brings a window to the front without the driver.
      input.assert();
      const file = windows && driver.windowsOf ? programOf(s.text) : null;
      if (file) {
        if (openedApps.token !== token)
          openedApps = { token, files: new Set() };
        openedApps.files.add(file);
      }
      view.opened = file ? { file, had: driver.windowsOf(file) } : null;
      await openProgram(s.text);
      if (!localOnly) await delay(220);
      await verify();
      if (guard.unverified || halt) break;
      continue;
    }
    if (a === "wait") {
      await delay(400);
      continue;
    }
    if (mac && !systemPreferences.isTrustedAccessibilityClient(false))
      throw Error("Allow Accessibility in Settings to control apps.");
    const p =
      s.x != null && (a === "move" || pointerInput) && gridPoint(area, s);
    if (p === null) throw Error(targetChanged);
    if (ownPointer && (a === "move" || pointerInput)) {
      // Without a place, it means where the person is pointing.
      const pointed = p || (await check());
      const aside = !p && a === "scroll" ? pastMeeting(pointed) : null;
      const at = aside?.at ?? pointed;
      if (p) last = p;
      await shown;
      await check();
      const send = (place) => {
        overOwnWindow(at);
        // One that waited in the queue is only for the window it was sent from (QUEUE-2).
        if (
          options.window &&
          driver.windowAt &&
          driver.windowAt(place) !== options.window
        )
          throw Error(targetChanged);
        if (a === "scroll") {
          checkHands?.(true);
          if (looked !== check.waits) throw handsBusy;
          if (scrollWindow && scrollWindow !== frontNow())
            throw Error(targetChanged);
          return input.scroll(s.dy);
        }
        tapPointer();
        return clicking(place);
      };
      const physical =
        aside?.physical ??
        ((p && physicalFrame && displays.gridToPhysical(physicalFrame, s)) ||
          undefined);
      for (;;) {
        await lookAgain();
        // They may have opened the bar over the target meanwhile.
        const parked = pointerInput && visibility.park(at);
        if (working?.stepAside(at) || parked) await delay(35);
        if (a.includes("click") && !localOnly) await guard.recheck(before, s);
        // The located control, checked again before the step counts as sent;
        // borrow() checks takeover once more just before the click.
        await confirmTarget();
        if (looked !== check.waits) continue;
        overOwnWindow(at);
        begin();
        try {
          if ((p || aside) && pointerInput) {
            await pointer.borrow(at, check.now, send, physical);
            arrived = !!p;
          } else {
            await pointer.free(check.now);
            // Hovering only works while the real pointer stays there.
            if (pointerInput) await send(pointer.toScreen(at));
            else await input.move(physical ?? pointer.toScreen(at));
          }
          break;
        } catch (error) {
          // Nothing was sent, and the person has their pointer back. Aether
          // waits, then looks at everything again.
          if (error !== handsBusy) throw error;
          check.waits++;
          await check();
        }
      }
    } else if (p) {
      const start = last;
      const frames = config.slow ? 16 : 1;
      if (pointerInput && visibility.park(p)) await delay(35);
      for (let i = 1; i <= frames; i++) {
        // Compare before the pointer gets there. A link that lights up under it
        // is Aether's own doing.
        if (i === frames && a.includes("click") && !localOnly)
          await guard.recheck(before, s);
        await check();
        if (pointerInput) begin();
        if (i === frames) overOwnWindow(p);
        last = {
          x: Math.round(start.x + ((p.x - start.x) * i) / frames),
          y: Math.round(start.y + ((p.y - start.y) * i) / frames),
        };
        await input.move(compositor ? last : screen.dipToScreenPoint(last));
        if (frames > 1) await delay(12);
      }
      if (a.includes("click")) await delay(15);
      if (a.includes("click")) await check();
    }
    if (!ownPointer && pointerInput) {
      if (!p && visibility.park(last)) {
        await delay(35);
        await check();
      }
      if (a.includes("click")) {
        if (!p && !localOnly) {
          await guard.recheck(before, s);
          await check();
        }
        await confirmTarget();
        begin();
        await clicking(last);
      }
      if (a === "scroll") {
        await check();
        begin();
        await input.scroll(s.dy);
      }
    }
    if (a === "press") {
      do {
        await lookAgain();
        await checkKeys();
      } while (looked !== check.waits);
      // Otherwise our global stop shortcut intercepts Escape before it
      // reaches the active app (e.g. leaving a text box in Excalidraw).
      const sendEscape =
        s.text.trim().toLowerCase() === "escape" &&
        globalShortcut.isRegistered("Escape");
      if (sendEscape) {
        globalShortcut.unregister("Escape");
        stateChanged();
      }
      try {
        begin();
        await input.press(s.text, signal);
      } finally {
        if (sendEscape && token === epoch && (busy || voice)) watchEscape();
      }
    }
    if (a === "type" && driver.gnome && !(await driver.typable(s.text)))
      // Terminals paste from the selection, other apps from the clipboard.
      await paste(s.text, {
        places: [clipboard, clipboard.selection],
        ClipboardItem,
        signal,
        beforeSend: async () => {
          await delay(60);
          await checkKeys();
        },
        send: async () => {
          begin();
          await input.paste();
          await delay(250);
        },
      });
    else if (a === "type" && windows) {
      // Nobody else looks at the person's own words afterwards (L4). The helper
      // takes a second to start, so it does that while Aether types.
      const box = options.own && !resolveStep ? uiaFacts() : {};
      const warm = box.fieldId?.();
      let since;
      await typeWindowsText(
        s.text,
        input,
        async (sent) => {
          bound ||= sent > 0;
          for (;;) {
            if (!sent) await lookAgain();
            await check();
            if (looked !== check.waits) {
              if (!sent) continue;
              // The screen has Aether's own text on it by now.
              looked = check.waits;
              await guard.still(
                localOnly ? await place?.box() : guard.aimed,
                since,
              );
              continue;
            }
            if (sent) guard.stayed(since);
            await stays?.();
            if (!sent) checkHands?.();
            if (looked === check.waits) break;
          }
          since = guard.hands();
          begin();
        },
        (ms) => {
          if (!localOnly && token === epoch) live?.typingPause?.(ms);
          return delay(ms);
        },
        target,
      );
      if (warm) {
        status(tr("Checking the result"));
        const pause = (ms) => {
          if (token !== epoch) throw Error("Cancelled");
          return delay(ms);
        };
        // Only the box it typed in is read, in the same window, and never one
        // of an app that Aether leaves alone.
        const there = () =>
          token === epoch &&
          driver.active() === target &&
          !excludedNow("capture");
        const same = { id: await warm, there };
        if (!(await typedWhole(s.text, box, { delay: pause, ...same })))
          result = tr(lettersLost);
      }
    } else if (a === "type") {
      for (const chunk of mac
        ? macText(s.text)
        : driver.gnome
          ? s.text.match(/.{1,60}/gsu)
          : [s.text]) {
        await checkKeys();
        begin();
        await input.type(chunk, signal);
        await delay(12);
      }
    }
    if (token !== epoch) throw Error("Cancelled");
    if (a === "type") guard.wrote(s.text);
    if (!localOnly) await delay(config.slow ? 250 : 55);
    await verify();
    if (guard.unverified || halt) break;
  }
  // The model decides what comes next. Claude's loop moves its own task on
  // once it has judged the last step.
  if (!judged && task?.status === taskStates.VERIFYING)
    advance(task, taskStates.PLANNING);
  return result;
}
// The model ChatGPT picked when nobody chose one.
let chosen = "";
// Which of their own spoken steps still ask. Volume, media and window keys
// don't (CMD-3): only local() can make one that is trusted (CMD-8).
const asksWhenHeard = (step) => needsReview(step) && !stillTrusted(step);
// The reply rule and the person's saved instructions, sent with every request.
const ownPreferences = () =>
  [replyRule, config.preferences].filter(Boolean).join("\n");
function configured() {
  return Boolean(config.provider || availableKey(config, providerEnv));
}
function connect() {
  if (waylandOnly) throw Error(tr(localOnlyMessage));
  if (!configured())
    throw Error(
      tr(
        "Choose a connection in Settings and save before sharing your screen.",
      ),
    );
  clearTimeout(idleTimer);
  if (live) return live;
  const mode = provider();
  const key = apiKey();
  if (slots[mode] && mode !== "custom" && !key)
    throw Error("Check your " + serviceName(mode) + " API key.");
  const Client = {
    chatgpt: Subscription,
    openai: OpenAI,
    google: Google,
    api: Live,
    gemini: Gemini,
    routerlive: Gemini,
    here: LocalVision,
    ollama: LocalVision,
    studio: LocalVision,
    minicpm: MiniCPM,
    openrouter: config.routerAudio ? OpenRouter : OpenRouterText,
    trustedrouter: TrustedRouter,
    vercel: Vercel,
    deepseek: DeepSeek,
    custom: CustomGateway,
    claude: ClaudeClient,
  }[mode];
  let settled;
  // Whether words are on the bar that aren't a request yet.
  let heardSome = false;
  // Only when a request is on its way. While somebody is still talking, the
  // bar stays, with Stop in reach.
  function prepare() {
    if (!reviewing() && visibility.park()) {
      presence?.setToolTip(voice ? listeningTip() : tr("Aether · Working"));
      settled = delay(55);
    }
  }
  return (live = new Client(key, {
    prepare,
    tr: trace,
    provider: mode,
    model: modelSettings(config, providerEnv)[mode],
    ...(mode === "custom" ? { baseUrl: config.customBaseUrl } : {}),
    ...(mode === "here" ? { server: () => onDevice.start() } : {}),
    // Claude reports its own state; it has no key. Which of its roles is
    // working (Phase 7C) shows in the task sheet; it decides nothing.
    ...(mode === "claude"
      ? {
          claude,
          roleWorking,
          limited: claudeLimited,
          // Skills that fit a request go with it as untrusted data (K2).
          skills: skillsFor,
          // And the person's own notes that fit it (M2).
          notes: notesFor,
          about: () => book(() => notesWired().aboutMe()) ?? "",
          // D29: the person's effort mode.
          brainTier: config.brainTier,
          // D30: whether a search may start: from the person's own words
          // (`asked`), or from a reply to them, never in autonomous mode.
          // With text from the chat in view only their typed words can, and a
          // pasted message can't at all.
          lookUp: (asked) =>
            searchOn() &&
            (asked === true
              ? !tasks.current?.chat?.pasted
              : !autonomy.active() && !brought()),
          brought,
          personWords: withoutCarry,
          // D19: drafts of the next batch, off in lowResource.
          lookAhead: config.lookAhead !== false && !resourceState().gaming,
          lookahead: lookAheadStats,
          // The window in front, as a handle: never its title or contents.
          stateKey: () => {
            const window = driver.active?.();
            return window ? String(window) : "";
          },
          measure: (name, ms) => perf.record(name, ms),
        }
      : {}),
    speed: config.speed,
    selected: (model) => {
      chosen = model;
      refreshSettings();
    },
    audioEnabled: !!config.routerAudio,
    localVoice: mode === "chatgpt" && !!config.localVoice,
    preferences: ownPreferences(),
    cancel,
    shortcuts,
    // app/speech.js submitted an utterance, after a pause or a second press.
    // It is a spoken request. With push-to-talk the microphone closes now,
    // whichever way it ended (VOICE-12).
    ended: () => {
      spokenRequest = true;
      if (voice && savedTalk()) closeMic();
    },
    workflow: (text) => {
      // “Stop” said aloud stops here, like the Stop button. No model hears it.
      // Every client that sends what was heard to a model asks this first.
      if (stopCommand(text)) {
        personStop();
        end("note", tr("Stopped."));
        return Promise.resolve("");
      }
      // A note that is all there is to say ends the session first, like Stop,
      // so no empty reply follows it.
      if (routing.control(text, stop)) return Promise.resolve("");
      // “Help in a meeting” said aloud opens the card, and nothing more (MEET-1).
      const meets = meetingAsked(text);
      if (meets) {
        stop();
        meetingWords(meets);
        return Promise.resolve("");
      }
      // What only typed words may make or change (ROUTE-8): run() says so for
      // each and does nothing else. No model hears them.
      const skill = skillCommand(text)?.act;
      if (
        noteCommand(text) ||
        scheduleWords(text, Date.now()) ||
        playbookCommand(text) ||
        mcpCommand(text) ||
        (skill && skill !== "run")
      ) {
        stop();
        void run(text);
        return Promise.resolve("");
      }
      if (playbookRun(text)) {
        stop();
        end("note", tr("To run a playbook, type it in the bar."));
        return Promise.resolve("");
      }
      // “Effort smart” said aloud changes the mode here (D29).
      const effort = effortCommand(text);
      if (effort) {
        stop();
        effortWords(effort);
        return Promise.resolve("");
      }
      request = text;
      typedRequest = acted = false;
      // Every request that was heard is a task of its own.
      newTask(text);
      // The same order as for typed words (ROUTE-2): numbers and built-in
      // commands, which the client asks for next, then the device (DEVICE-2).
      const device =
        numberCommand(text, numbers.active) === undefined &&
        !shortcuts.peek(text) &&
        (deviceQuestion(text) || deviceChange(text) || tier2Words(text));
      if (device) return deviceAnswer({ ...device, heard: true }, guard.signal);
      return isWorkflow(text) ? runWorkflow(text, true) : undefined;
    },
    // A fresh screenshot for the task's next round: a resumed task may change
    // something only after one (P4b).
    observe: (frame, share = true) => {
      const task = tasks.current;
      // Only a picture counts as a look.
      const seen = typeof frame === "string" ? frame.length > 0 : !!frame;
      if (seen && task && !task.done) task.look();
      return guard.observe(frame, share && config.shareControls === true);
    },
    // Pointing reads the names of the controls in the window in front.
    point: (text) => {
      try {
        keepOut("capture");
      } catch (error) {
        return Promise.reject(error);
      }
      return guard.point(text);
    },
    partial: (text) => {
      if (text) typedRequest = false;
      // The first words of a request, while they still talk. The keyboard goes
      // back now, well before anything is sent.
      if (!busy) {
        if (text && !heardSome) {
          handBack();
          wakeClaude();
          ui("listening");
        }
        heardSome = !!text;
      }
      ui("partial", text);
    },
    numbers: (text) => {
      const command = numberCommand(text, numbers.active);
      if (command !== undefined) return navigate(command);
      numbers.clear();
    },
    // `replanOf` (Claude only) names the step the batch's first step
    // replaces: the record and recovery.allow() hold it to a different
    // approach and to the replan budget.
    act: (steps, localOnly, { replanOf, plan } = {}) =>
      act(steps, !!localOnly && !steps.some(asksWhenHeard), {
        own: !!localOnly,
        ...(mode === "claude" && !localOnly
          ? {
              judged: true,
              enforce: true,
              replanOf: replanOf ?? null,
              plan: plan === true,
            }
          : {}),
      }),
    // A screenshot went to Claude for the task (LV2): counted on it.
    // An AI's device change (DM2b), Claude only: through the registry and
    // changeDevice(), asking per Q8. `tainted` is false only when the task
    // read nothing but the person's own words.
    ...(mode === "claude"
      ? {
          device: (call, { tainted } = {}) => {
            staysHere();
            return changeDevice(
              call,
              { source: "model", tainted: tainted === false ? false : true },
              guard.signal,
            );
          },
          // Phase 6 (MCP-6 to MCP-10): the tools of the person's servers,
          // and one call, which asks first unless the person marked it.
          mcpTools: () => book(() => mcp().offered()) ?? [],
          mcp: (call) => {
            staysHere();
            return mcp().call(call, guard.signal);
          },
        }
      : {}),
    screenshotSent: () => {
      const task = tasks.current;
      if (task && !task.done) book(() => task.screenshot());
    },
    // What to do after Claude's batch (app/recovery.js), and one reasoning
    // round spent. Both only ever read the task the batch belonged to.
    judge,
    charge: () => {
      const task = tasks.current;
      if (!task || task.done) return true;
      return book(() => task.round()) ?? true;
    },
    // After doing something, a few words are enough. An answer stays open.
    // With a note, it is an answer whatever its words are (D30). `answer` says
    // that a model wrote it, so its first word never pauses anything.
    done: (message, { note, answer, web } = {}) => {
      const work = tasks.current?.chat;
      if (work && web) work.web = true;
      return note
        ? finish(message, "reply", { note })
        : !answer && message.startsWith("Paused · ")
          ? stop(message)
          : finish(
              tr(message),
              acted && message.length <= 48 && !/[\n?]/.test(message)
                ? "done"
                : "reply",
            );
    },
    missed: () => finish(tr("Didn’t catch that. Try again?"), "missed"),
    // A sound without words (VOICE-18). Nothing began, so nothing ends: Aether
    // goes on listening, or working. Only when words were on the bar, or
    // push-to-talk closes the microphone, does it say that they are gone.
    noise: () => {
      const said = heardSome;
      heardSome = false;
      if (busy || executing !== undefined) return;
      const talks = savedTalk();
      if (talks) voice ? talkClose() : idle();
      if (!said && !talks) return;
      ui("partial", "");
      end("missed", tr("Didn’t catch that. Try again?"));
    },
    preview: () => visibility?.restore(),
    error: stop,
    status: (text) => {
      // They said something, or a live connection hears them starting to. Give
      // the keyboard back before anything is sent.
      if (text === "Listening…") {
        handBack();
        // Speech starting wakes a spare Claude process (D18).
        wakeClaude();
        heardSome = false;
      }
      busy = true;
      ui("busy", true);
      watchEscape();
      progress(text);
    },
    frame: async (background = false, working = false) => {
      const token = epoch;
      // Keep the sharing indicator and Stop button visible between commands.
      if (background !== true) prepare();
      await settled;
      if (background !== true) await rested();
      // The bar would be in the picture, and nobody could say which text box
      // has the keyboard. So the person goes back to their app first (D32).
      if (background !== true && ownKeys() && token === epoch) {
        await handsOff({
          stopped: () => token !== epoch,
          look: () => (ownFocused() ? "own" : null),
        }).catch(() => {});
        if (token === epoch && visibility.park()) await delay(55);
      }
      if (token !== epoch || reviewing()) return "";
      // Nothing is captured at idle: only for a request or a voice session.
      if (!busy && !voice && executing === undefined) return "";
      const count = reviewCount();
      countInput();
      // A picture from a moment ago comes with the counts from back then.
      const { frame, hands } = (background !== true && guard.takeFrame()) || {
        hands: guard.hands(),
        frame: await media("frame").catch((error) => {
          // Its request ended meanwhile: no picture, and nothing to report.
          if (token !== epoch && error.message === "Cancelled") return "";
          throw error;
        }),
      };
      if (token === epoch && (background !== true || working))
        guard.saw(frame, hands);
      if (token === epoch && frame)
        inView = {
          token,
          front: hands.front,
          acted: null,
          seen: { ...hands, own: {} },
        };
      return token === epoch && count === reviewCount() && !reviewing()
        ? frame
        : "";
    },
    arm,
  }));
}
ipcMain.handle("settings", (event) => {
  if (!ours(event)) onlySettings("settings", event);
  return settings();
});
const links = {
  openai: "https://platform.openai.com/api-keys",
  google: "https://aistudio.google.com/apikey",
  openrouter: "https://openrouter.ai/settings/keys",
  vercel:
    "https://vercel.com/d?to=%2F%5Bteam%5D%2F%7E%2Fai-gateway%2Fapi-keys&title=AI+Gateway+API+Keys",
  deepseek: "https://platform.deepseek.com/api_keys",
  trustedrouter: "https://trustedrouter.com/console/api-keys",
  voiceGuide: "https://github.com/Gfrfaa/Aether/blob/main/docs/linux.md",
};
handle("getKey", (id) => {
  if (Object.hasOwn(links, id)) return shell.openExternal(links[id]);
});
ipcMain.on("resize", (event, width, height, pill) => {
  if (!fromBar(event) || !Number.isFinite(width) || !Number.isFinite(height))
    return;
  position({ width, height }, pill);
});
ipcMain.on("stop", (event, reason) => {
  if (!fromBar(event) && !setup?.owns(event)) return;
  if (setup?.trial) return setup.failedTrial();
  if (fromBar(event) && reason === "microphone")
    return stop("Voice stopped. Check your microphone and try again.");
  personStop();
});
// The Stop on the strip that stands in for the bar (WORK-9).
ipcMain.on("working:stop", (event) => {
  if (!working?.pressed(event)) return;
  const watched = unsentWatch();
  personStop();
  // A watch has already said that nothing was sent.
  if (!watched) end("note", tr("Stopped."));
});
ipcMain.on("quit", (event) => {
  if (fromBar(event)) app.quit();
});
ipcMain.on("hide", (event) => {
  if (!fromBar(event)) return;
  stop("", { keep: true });
  readBack.cancel();
  // Its indicator would be hidden, so a recording ends too, and the Device
  // sheet stops reading facts.
  recording.cancel("hidden");
  deviceScreen.stop();
  if (bar.isDestroyed()) return;
  closeBar();
  if (!orb) return;
  escapeTime = Date.now();
  escapePressed();
  awaitSecondEscape();
});
ipcMain.on("editing", (event, open) => {
  if (fromBar(event) && typeof open === "boolean") editingDraft = open;
});
// What the page says keeps the bar open, and a click on the orb (app/orb.js).
ipcMain.on("held", (event, held, live) => {
  if (!fromBar(event)) return;
  if (held !== true && shownResult?.kind === "reply") readUntil = 0;
  orb?.hold(held === true, live === true);
});
ipcMain.on("open", (event) => {
  if (fromBar(event) && orb?.resting) open();
});
ipcMain.on("audio", (event, bytes) => {
  if (!fromBar(event) || !isAudio(bytes)) return;
  if (setup?.trial) return setup.audio(bytes);
  if (!voice) return;
  // While Aether speaks, its own voice is not passed on as a request. The bar
  // holds the audio back too, and says "interrupted" before passing any more.
  if (speakingNow) return;
  // While a question is open, nothing said reaches the AI.
  if (reviewing()) answer?.audio(bytes);
  else live?.audio(bytes);
});
// The pill's hold-to-talk: letting go is a second press (app/talk.js). Only
// the bar says it, only with push-to-talk chosen, and only as a press does.
ipcMain.on("talk", (event) => {
  if (!fromBar(event) || !savedTalk()) return;
  const decision = talkDecision(true);
  if (decision === "send") talkSend();
  else if (decision === "close") talkClose();
});
ipcMain.handle("voice", async (event, automatic = false) => {
  if (!fromBar(event)) return;
  // One microphone, one listener (MEET-15). Setup's trial is no exception.
  if (meeting.running) {
    if (automatic !== true)
      end("note", tr("The microphone is busy in the meeting. You can type."));
    return;
  }
  // Opening the microphone ends a watch (WATCH-5). It stays closed this time.
  if (endWatch()) return;
  // Trying the voice in setup uses the same microphone, and nothing else.
  if (setup?.trial) {
    if (mac) {
      const { trial } = setup;
      const allowed = await requestMicrophone(systemPreferences, null).then(
        () => true,
        () => false,
      );
      if (setup.trial !== trial) return;
      if (!allowed) return setup.failedTrial("microphone");
    }
    return { capture: false, rate: 16000 };
  }
  const requested = epoch;
  try {
    return await startListening(requested, automatic === true);
  } catch (error) {
    if (requested === epoch) stop(error.message);
  }
});
async function startListening(requested, automatic) {
  if (waylandOnly) throw Error(localOnlyMessage);
  if (config.voice === false) return;
  // With push-to-talk chosen, nothing listens by itself (VOICE-11).
  if (automatic && savedTalk()) return;
  // Automatic listening is off in gaming conditions: the low-resource
  // setting, or a full-screen Direct3D game in front on Windows. A request
  // the person makes still listens.
  const skipAutomatic = () =>
    automatic && !resourceState().voiceWithoutPushToTalk;
  if (skipAutomatic()) return;
  if (!configured()) {
    setup.open("ai");
    return;
  }
  if (mac)
    await requestMicrophone(systemPreferences, null).catch((error) => {
      // Opening at login shouldn't greet anyone with a problem.
      if (automatic) return Promise.reject(Error("Cancelled"));
      throw error;
    });
  if (requested !== epoch) return;
  request = "";
  const client = connect();
  if (requested !== epoch) return;
  // A voice session works on the primary display. A control map on another
  // display is cleared first; a task under way there is refused.
  if (aim) {
    if (busy) throw Error(targetChanged);
    numbers.clear();
    dropAim();
  }
  if (!client.speech?.recognize) numbers.clear();
  if (client.voiceReady) {
    watchEscape();
    busy = true;
    ui("busy", true);
    status(
      hearsDirectly()
        ? tr("Connecting to {service}", { service: serviceName(provider()) })
        : tr("Starting voice…"),
    );
    try {
      await client.voiceReady();
    } catch (error) {
      if (requested !== epoch) return;
      stop();
      if (!(error instanceof WhisperUnavailable)) throw error;
      end("notice", {
        title: tr("Voice couldn’t start"),
        text: tr(error.text, { url: endpoint("whisper") }),
        left: { label: tr("Type instead"), act: "dismiss" },
        right: { label: tr("Try again"), act: "listen" },
      });
      return;
    }
    busy = false;
  }
  if (requested !== epoch) return;
  const target = previous;
  holding = automatic && !linux && !hearsDirectly() && bar.isFocused();
  let forced = false;
  try {
    if (!holding) forced = (await release())?.forced;
    if (forced)
      await inFront(() => {
        if (requested !== epoch) throw Error("Cancelled");
      }, target);
  } catch (e) {
    // Stop closes the GNOME session that release() was waiting for.
    if (requested === epoch) throw e;
  }
  if (requested !== epoch) return;
  // Windows wouldn't let go of the bar at first. Make sure that the window
  // people came from has the keyboard. A later refocus still interrupts.
  if (forced && (!target || bar.isFocused() || driver.active() !== target)) {
    stop("Paused · Click the window you want to use, then try again.");
    return;
  }
  // Preparing a speech client can take seconds. Check again before the
  // bar gets permission to open the microphone or screen stream.
  if (skipAutomatic() || meeting.running) {
    stop();
    return;
  }
  voice = true;
  typedRequest = false;
  // Load the speech model while the person starts to talk (voice-timing.js).
  if (client.speech?.recognize) void warmWhisper();
  // A voice session works on the primary display.
  aim = null;
  // The bar opens the screen stream itself for a voice session that shares
  // the screen. It is released with the session.
  if (!compositor) streamOpen = true;
  ui("busy", false);
  presence?.setToolTip(listeningTip());
  watchEscape();
  return { capture: !compositor, rate: client.rate || 24000 };
}
// Prepare the local CLI during typing. No microphone, frames or prompt are sent.
ipcMain.on("warm", (event) => {
  if (
    !fromBar(event) ||
    waylandOnly ||
    // The low-resource setting starts nothing before it's needed.
    !resourceState().warmHelpers ||
    !configured() ||
    provider() !== "chatgpt" ||
    live ||
    busy ||
    voice
  )
    return;
  try {
    const candidate = connect();
    const report = candidate.error;
    candidate.error = (message) => {
      if (busy || voice) report(message);
      else if (live === candidate) {
        live = null;
      }
    };
    idleTimer = setTimeout(() => {
      if (live === candidate) {
        candidate.close();
        live = null;
      }
    }, 90000);
  } catch {
    // Reported when they send the request.
  }
});
function runWorkflow(input, voice, failed) {
  shortcuts.reset();
  numbers.clear();
  // A saved workflow is the person's own, one task from start to end.
  const task = taskFor(true);
  return workflow(input, {
    directory: app.getPath("userData"),
    voice,
    guard,
    // A skill's procedure (K4): its own tools, its steps shown first.
    skill: (name) => skillsLibrary().procedure(name, { origin: "typed" }),
    confirm: ({ name, steps }) =>
      deviceReview(
        {
          title: tr("Run the skill “{name}”?", { name }),
          details:
            steps.join("\n") + "\n\n" + tr("Each step still asks as usual."),
          yes: tr("Run"),
          no: tr("Cancel"),
        },
        guard.signal,
      ),
    run: (steps, resolveStep) => {
      // The bar can retain focus on Windows when no other window is open.
      // Pure labels use the same validated path as a direct overlay command.
      // Even one non-label step requires takeover checks from the start.
      if (steps.every((step) => step.action === "label"))
        return act(steps, false, { own: true, task });
      return runBatch(steps, false, resolveStep, { own: true, task });
    },
  }).catch((error) => {
    failed?.();
    return error.message;
  });
}
// A learned procedure's run (8D): the checked steps go through runBatch()
// with a resolver, so each input step takes the lease, asks in the approval
// window (Q12, option a), is found by the locator and checked again just
// before input, and is verified; an unverified step stops the rest (D5).
// The resolver stops a step whose program, field or awaited window isn't
// what the procedure expects. No step is retried.
function runLearned({ plan, steps, same }) {
  shortcuts.reset();
  numbers.clear();
  const task = taskFor(true);
  let windows = null;
  try {
    windows = require("./controls/windows");
  } catch {}
  const resolveStep = replayResolver(plan, {
    front: () => checkpoint.appKey(frontApp()?.id ?? null),
    window: () => frontNow(),
    field: async () =>
      (await windows?.field?.({ signal: guard.signal }))?.field ?? null,
    pause: (ms) => delay(ms),
    same,
  });
  return runBatch(steps, false, resolveStep, { own: true, task })
    .then(() =>
      guard.unverified
        ? "Paused · No visible change. Procedure paused."
        : "Procedure complete",
    )
    .catch((error) => error.message);
}
// A dry run (8C): each click's target looked for in the procedure's program
// and outlined on the overlay. No lease, no input, no approval: the bar
// hides itself so the program is in front, and nothing else moves.
async function tryLearned(plan) {
  if (process.platform !== "win32" || waylandOnly) return [];
  if (busy || executing !== undefined || recording.active()) {
    end("note", tr("Aether is busy. Try again when it has finished."));
    return null;
  }
  const finder = makeLocator();
  if (!finder) return [];
  bar?.hide();
  try {
    let waited = 0;
    while (checkpoint.appKey(frontApp()?.id ?? null) !== plan.app) {
      if (waited >= 2000) {
        end(
          "note",
          tr("Bring {app} to the front, then press Try.", {
            app: plan.app.replace(/\.exe$/, ""),
          }),
        );
        return null;
      }
      await delay(100);
      waited += 100;
    }
    return await dryRun(plan, {
      locate: (target, options) => finder.locate(target, options),
      outline: ({ step, x, y }) =>
        mark({ action: "label", x, y, text: String(step) }),
      signal: guard.signal,
    });
  } finally {
    // The list comes back with what was found; the outlines stay a moment.
    void show({ listen: false });
  }
}
// Only direct bar submissions can run these commands. Never fall through
// to model requests, numbered controls or the normal desktop driver.
async function waylandCommand(event, input) {
  if (!bar?.isFocused() || event.sender !== bar.webContents) return;
  const step = shortcuts.match(input);
  if (!["scroll", "copy_region", "open", "label"].includes(step?.action))
    return end("note", tr(localOnlyMessage));
  cancel();
  const token = epoch;
  busy = true;
  ui("busy", true);
  try {
    validate([step]);
    if (step.action === "open" || step.action === "label") {
      bar.hide();
      if (step.action === "open") await openProgram(step.text);
      else mark(step);
    } else {
      if (previous?.error) throw previous.error;
      if (!previous) throw Error("Focus a window before opening Aether.");
      await wayland.send(step, previous, guard.signal, () => {
        if (!bar.isFocused() || !previous)
          throw Error("Paused · The target changed. Ask again.");
        bar.hide();
      });
    }
    if (token !== epoch) return;
    shortcuts.completed(step);
    finish(tr(step.action === "copy_region" ? "Screenshot copied" : "Done"));
  } catch (e) {
    if (token === epoch) stop(e.message);
  }
}
// Wait until the keys that started this are up and a window has the keyboard.
// Windows can name none for a moment, or the taskbar, but another one stops it.
// Usually that is over in a moment. When they hold the keys longer, press
// something else or go back to the bar, Aether waits for their hands (D32).
// `window` is the one that was given the keyboard. Without it, the first one
// that shows up has to stay. Returns the window that has the keyboard.
// `anywhere` says that nothing here is for a window: only the keys have to be up.
// `aside` says that the bar had to step aside to let the keyboard go.
async function waitKeys(lifted, options) {
  const { signal, window: given, place, anywhere, aside, ...rest } = options;
  let window = given;
  const origin = screen.getCursorScreenPoint();
  // Windows wouldn't take the keyboard from the bar. Then it is for the window
  // they opened the bar in, and for no other.
  const kept = !window && (aside || ownFocused());
  if (kept) window = previous;
  let waited = false;
  const interrupted = () => {
    if (bar?.isDestroyed() || ownFocused()) return true;
    let now = driver.active();
    if (now && now !== window && driver.passing?.(now)) now = null;
    if (!kept) window ||= now;
    return (
      (!!now && now !== window) ||
      tookMouse(origin, screen.getCursorScreenPoint())
    );
  };
  try {
    await lifted({ ...rest, signal, interrupted });
  } catch (error) {
    if (signal.aborted || bar?.isDestroyed()) throw error;
    waited = true;
  }
  for (;;) {
    if (handsOn(true)) {
      waited = true;
      place?.waits();
      await handsOff({
        stopped: () => signal.aborted,
        look: () => handsOn(true),
      });
    }
    const now = await inFront(() => signal.throwIfAborted(), window);
    if (handsOn(true)) continue;
    if (anywhere && !now) return;
    if (!now || (window ? now !== window : kept)) throw Error(targetChanged);
    if (waited) await place?.again();
    if (handsOn(true)) continue;
    return now;
  }
}
// The shortcut that opens the bar. A bar that shows a pause has the field again
// for something new. Pressed again it closes the bar, but not while a
// task works on Windows: closing is a Stop, and they only had a look (D32). The
// keyboard goes back to their window and the bar stays, with Stop in reach.
function toggleBar() {
  if (!barOpen() && setup?.pressed()) return;
  if (
    !barOpen() ||
    !bar.isFocused() ||
    pauseShown() ||
    suggestWire?.up() === "card"
  )
    return void open();
  if (process.platform === "win32" && busy && foregroundAtWork())
    return leaveBar();
  stop("", { keep: true });
  closeBar();
}
// They asked for something else while a task works. The keyboard goes back to
// their window, or that task would wait for them to leave the bar (D32).
function leaveBar() {
  if (process.platform !== "win32" || !bar.isFocused()) return;
  handedBack = performance.now();
  // The keys they pressed in the bar are the bar's, also once it let go.
  guard.hands();
  const back = (input) => letGo(bar, previous, input.focus);
  if (batchInput?.live()) back(batchInput);
  else if (withKeyboard(back) === keyboardRefused) return;
  stepAside();
}
// "Read it back" (app/readback.js): the bar shows what was heard, the person
// may fix it, and only a real Send from the bar goes on. The answer is used
// as heard words, never as a typed command, so it can't start a mode, a
// recording or a schedule. There is no timer, and Stop or hiding cancels.
const readBack = createReadBack({ show: (view) => ui("readback", view) });
useReadBack(async (text, signal) => {
  const asks = config.readBack === true && !stopCommand(text);
  if (!asks) return text;
  // The bar stepped aside for the request (BAR-4). It has to be seen now, and
  // steps aside again once they pressed Send in it.
  visibility.restore();
  const words = await readBack.ask(text, signal);
  if (words !== null) {
    await release();
    live?.prepare?.();
  }
  return words;
});
// “Pause” said while their task works pauses it (SORT-3).
useControlWords((text) => foregroundAtWork() && routing.control(text));
ipcMain.on("readback", (event, act, text) => {
  if (!fromBar(event)) return;
  readBack.answer(act, text);
});
// `pasted`: the bar says that some of it was pasted or dropped there.
ipcMain.on("command", (event, input, pasted) => {
  if (!fromBar(event) || typeof input !== "string") return;
  if (!input.trim()) return;
  // The words go back in the field, which the bar has cleared (BAR-6).
  if (input.length > 4000) {
    ui("draft", input);
    if (!waylandOnly && process.platform === "win32")
      return end(
        "notice",
        {
          title: tr("Too long for the bar"),
          text: tr(
            "The bar takes 4,000 characters, the chat 40,000. Your text moves over and is not sent yet.",
          ),
          right: { label: tr("Open chat"), act: "chat" },
        },
        { problem: false },
      );
    return end(
      "reply",
      tr("That’s too long. Send up to 4,000 characters at a time."),
    );
  }
  // “Stop” typed in the bar stops here, like the Stop button. No model sees it.
  if (stopCommand(input)) return personStop();
  const meets = meetingAsked(input);
  if (meets) return meetingWords(meets);
  dropWatch();
  // Control words and "new task" (SORT-3, SORT-6): local, at once.
  if (routing.control(input)) return;
  if (routing.isSeparate(input)) return routing.separate();
  // “Autonomous 45m” (Q29, AUTO-1): only typed here. No voice, model
  // reply, schedule, suggestion or screen text reaches this.
  const auto = autoCommand(input);
  if (auto) return void autoWords(auto);
  // “Watch how I do this” starts a recording (Phase 8A). Only from here.
  if (recordCommand(input) === "start") {
    book(() => learnedStore?.discard());
    return void startRecording();
  }
  // “Save this as …” or “discard this” while a learned preview waits (8C).
  // Only typed here: no voice, model reply or screen text reaches this.
  if (!recording.active() && learnedStore?.preview()) {
    const words = learnCommand(input);
    if (words) return learnedWords(words);
  }
  // While one is on, nothing else is asked.
  if (recording.active()) return;
  // “Run <name>” for a learned procedure, a blank for the run waiting, or
  // “rename to …” in the editor (8C, 8D). Only typed here: no voice, model
  // reply, schedule, suggestion or screen text reaches this.
  if (
    !waylandOnly &&
    process.platform === "win32" &&
    (replayWire || runWords(input)) &&
    procedureRuns().words(input)
  )
    return;
  // “Watch 5s what happened?” (WATCH-1). Only typed here: no voice, model
  // reply, schedule, suggestion, replay or screen text reaches this.
  const watching = waylandOnly ? null : watchCommand(input);
  if (watching?.range)
    return void end(
      "note",
      tr("Aether can watch for {least} to {most} seconds.", watchSeconds),
    );
  if (watching) return void watchScreen({ ...watching, input });
  // “Tasks” opens the task list (Phase 7A), here too. No model sees it.
  if (tasksCommand(input)) return showTasks(true);
  // “Device” opens the Device sheet (DM4); “new playbook …”, “edit
  // playbook …” and “delete playbook …” are the person's own (DM6). Only
  // typed here: no voice, model reply or screen text reaches this.
  if (!waylandOnly && deviceScreenCommand(input))
    return void deviceScreen.action("dev-open", "all");
  if (!waylandOnly) {
    const words = playbookCommand(input);
    if (words) return playbookWords(words);
  }
  // My notes (M2): “remember …”, “forget note …”, “show my notes”, “notes off”
  // and “notes on”. Typed only: heard words are told to type (run()).
  const noteWords = noteCommand(input);
  if (noteWords)
    return void Promise.resolve()
      .then(() => notesWired().words(noteWords))
      .catch(() => end("note", tr("Nothing changed.")));
  // Skills (Phase 6): “add skill …”, “enable”, “disable”, “remove” or “show
  // skill …” and “skills”. Typed only; “run skill …” is a workflow run.
  const skillWords = skillCommand(input);
  if (skillWords && skillWords.act !== "run")
    return void skillsWired().words(skillWords);
  // “Add mcp server …”, “remove mcp server …” and the rest (Phase 6,
  // MCP-2). Only typed here: no voice, model reply, tool answer, schedule
  // or screen text reaches this.
  if (!waylandOnly) {
    const words = mcpCommand(input);
    if (words) return void mcpWords(words);
  }
  // “Gaming mode”, “leave mode”, “gaming mode closes …” (DM7). Typed only.
  if (!waylandOnly) {
    const words = modeCommand(input)?.mode;
    if (words) return void modeWords(words);
  }
  // “Effort quick”, “effort normal”, “effort smart” and “effort” (D29). Only
  // the person's own words, typed here or heard (the client's workflow()): no
  // model reply, queued request, schedule, skill or screen text reaches this.
  if (!waylandOnly) {
    const words = effortCommand(input);
    if (words) return effortWords(words);
  }
  // “Schedule … daily at 9:00” typed in the bar (Phase 7D, SCHED-2): shown
  // back in the task list for the person to approve. No model sees it.
  if (!waylandOnly) {
    const words = scheduleWords(input, Date.now());
    if (words) return proposeSchedule(words);
  }
  if (waylandOnly) return waylandCommand(event, input);
  return ask(input, { own: pasted !== true });
});
// The person's own typed request. When it leaves the task at work alone, such as
// in the queue, that task keeps its own words: the new ones don't count for its
// question about an address (ASK-13), and Try again doesn't repeat them. It also
// stays the newest run, so it still waits for their hands (QUEUE-2).
// `heard`: words they had said, which an offer brings back: they stay said.
function ask(words, options) {
  const front = foregroundAtWork() ? tasks.current : null;
  const was = [request, typedRequest, spokenRequest, acted, runs];
  request = words;
  typedRequest = options?.heard !== true;
  spokenRequest = false;
  const asked = run(words, options);
  if (front && tasks.current === front)
    [request, typedRequest, spokenRequest, acted, runs] = was;
  return asked;
}
// A message the person sent as Use my PC in the chat (CHAT-10): their request,
// like one typed in the bar, with the same queue, questions and Stop. Returns
// how to stop it.
function useFromChat(work) {
  const before = shownResult;
  if (!recording.active()) void ask(work.text, { work, joined: null });
  // Nothing began: words that only the bar takes, “stop”, or a full queue.
  if (!work.task) {
    const said = shownResult === before ? null : shownResult;
    chat.back();
    work.done({
      text: work.refused || said?.text || tr("Nothing was done."),
      unused: true,
      local: true,
    });
  }
  return (forget) => {
    const { task } = work;
    if (task && !task.done) taskAction("stop", task.id);
    // Its chat was deleted: nothing may carry on with its text.
    if (!forget || !task) return;
    task.chat = task.asked = undefined;
    // Nor may the bar's words join it (SORT-2).
    tasks.finished = tasks.finished.filter((each) => each !== task);
    if (task !== tasks.current) return;
    request = "";
    const { act } = shownResult?.notice?.right ?? {};
    if (["retry", "carry"].includes(act)) ui("unpause");
    else endPause();
  };
}
function effortWords({ tier }) {
  if (provider() !== "claude")
    return void end(
      "note",
      tr("Effort is only for Claude. Switch AI in Settings, AI."),
    );
  // The same mode again changes nothing, so it stops nothing either.
  if (tier && tier !== chooseTier({ choice: config.brainTier }))
    try {
      change("brainTier", tier);
    } catch {
      return void end("note", tr("Nothing changed."));
    }
  end(
    "note",
    tr(
      "Effort is {mode}. Type “effort quick”, “effort normal” or “effort smart” to change it.",
      { mode: modeName(config.brainTier) },
    ),
  );
}
function autoWords({ act, minutes, task }) {
  if (act === "end") return void autonomy.stop("stop");
  if (act !== "start")
    return void end("note", tr("Autonomous mode lasts 1 minute to 4 hours."));
  const view = autonomy.start({ origin: "typed", minutes, task });
  clearTimeout(autoTimer);
  autoTimer = setTimeout(
    () => autonomy.active(),
    view.endsAt - Date.now() + 50,
  );
  autoTimer.unref?.();
  ui("auto", view);
  end(
    "note",
    tr("Autonomous for {minutes} min. Risky steps still ask.", {
      minutes: view.left,
    }),
  );
}
// The task sheet's buttons (Phase 7A): one act and the id of the task it is
// for, nothing else. It can stop, pause, reorder or ask to carry on; it
// can't approve a step or start one of its own.
// The gear in the pill (Windows): a page name, nothing else. The Settings
// window opens beside the bar; if it can't, Settings opens in the bar as
// before. Only the bar can ask, and it can't make the window do anything but
// show a page.
ipcMain.on("settings:open", (event, page) => {
  if (!fromBar(event) || waylandOnly || process.platform !== "win32") return;
  if (typeof page !== "string" || page.length > 32) return;
  if (voice) stop();
  if (!openSettingsWindow(page)) ui("open", page);
});
// The schedule rows' buttons (Phase 7D) use the same message: an act and a
// schedule's or a proposal's id. "schedule" is the person's own approval of
// what their typed words showed back; nothing else can send it.
const scheduleActs = [
  "schedule",
  "decline",
  "sched-pause",
  "sched-resume",
  "sched-delete",
  "sched-run",
];
// A learned preview's Discard and a saved procedure's Delete (8C). Neither
// saves or runs anything.
const learnActs = ["learn-discard", "proc-delete"];
const taskActs = [
  "list",
  "stop",
  "cancel",
  "pause",
  "resume",
  "up",
  "down",
  ...scheduleActs,
  ...learnActs,
  ...procActs,
  ...screenActs,
];
ipcMain.on("task", (event, act, id) => {
  if (!fromBar(event) || !taskActs.includes(act)) return;
  if (typeof id !== "string" || id.length > 64) return;
  if (waylandOnly) return;
  taskAction(act, id);
});
// The offer that waits (Phase 9, PROACT-3): an act and its id, nothing else.
// The bar sends them only for a real click or key press.
ipcMain.on("offer", (event, act, id) => {
  if (!fromBar(event) || !offerActs.includes(act)) return;
  if (typeof id !== "string" || id.length > 64) return;
  if (waylandOnly || process.platform !== "win32") return;
  suggestions().action(act, id);
});
// The procedure editor's step buttons (8C): one act and a step's place,
// nothing else. They change the copy being edited, in memory; only the
// editor's Save (a "task" act) writes it.
ipcMain.on("procedure", (event, act, index) => {
  if (!fromBar(event) || !stepActs.includes(act)) return;
  if (!Number.isInteger(index) || index < 0 || index >= 40) return;
  if (waylandOnly || process.platform !== "win32") return;
  procedureRuns().step(act, index);
});
// The bar says whether it has begun or finished saying the reply, or that
// the person spoke over it and the bar has already silenced it (barge-in,
// Phase 3B). It carries a request number and one of three words, nothing
// else: it cannot change a task, a setting or an approval. A number that is
// not the current one is ignored. "interrupted" may add how many
// milliseconds the bar took to notice, recorded only as the local trace span
// speech.cancel.
ipcMain.on("spoke", (event, id, what, ...more) => {
  if (
    !fromBar(event) ||
    !isRequestId(id) ||
    !["started", "ended", "interrupted"].includes(what)
  )
    return;
  const [after] = more;
  if (
    more.length > 1 ||
    (more.length === 1 &&
      (what !== "interrupted" ||
        typeof after !== "number" ||
        !(after >= 0 && after <= 10000)))
  )
    return;
  if (!saying || id !== saying) return;
  // Ends it for good: the number moves on, so nothing of it counts again.
  // The words that follow reach the AI as a new request, the usual way.
  if (what === "interrupted") {
    if (more.length) perf.record("speech.cancel", after);
    return silence();
  }
  const now = what === "started" ? id : 0;
  if (now && spokenRequest) voiceTiming.spoke();
  if (now === speakingNow) return;
  speakingNow = now;
  stateChanged();
});
// Buttons in the bar only name a step. They never carry a request or approve.
let confirmUpdate;
ipcMain.on("next", (event, act) => {
  if (!fromBar(event) || typeof act !== "string") return;
  const answer = confirmUpdate;
  confirmUpdate = null;
  answer?.(act === "update");
  if (waylandOnly) return;
  if (act === "asks:seen") return write({ ...config, asksLess: true });
  if (act === "daily:on") {
    // The message is on screen, so checks can start. Seeing an old one must
    // not undo a choice made in Settings since.
    if (typeof config.automaticUpdates !== "boolean")
      change("automaticUpdates", true);
    return;
  }
  if (act === "daily:off") return void change("automaticUpdates", false);
  if (act === "update:later") return updates.later();
  if (act === "update:page") return updates.page();
  if (act === "update:restart") return updates.restart();
  if (act.startsWith("setup:")) return setup.open(act.slice(6));
  if (act === "goOn") return void quietly(() => goesOn?.());
  if (act === "listen") return ui("listen");
  if (act === "stop") return personStop();
  if (act === "dismiss") return endPause();
  if (act === "retry" || act === "carry") carryOn(act);
});
// Try again, or Carry on: the bar's buttons, and the task sheet's Resume
// (Phase 7A) for the paused task. Only the person's press gets here. `id`
// names a row of the task sheet that came back after a restart.
function carryOn(act, id = null) {
  // Pressed again while the task it carried on is at work: that task goes
  // on, and nothing is queued behind it.
  if (busy || executing !== undefined) return;
  resuming = null;
  const asked = id ? null : tasks.current?.asked;
  // The paused task's own words, whatever was asked since.
  if (act === "carry" && asked?.words) {
    request = asked.words;
    typedRequest = !asked.heard;
  }
  const saved = asked?.words === request && asked?.procedure;
  // A watch never starts again from a button: its words go back in the field.
  // What was pasted in the chat never lands there: from the bar it would count
  // as typed.
  const work = id ? null : (tasks.current?.chat ?? null);
  if (watchCommand(request) && !work?.pasted) return void ui("draft", request);
  const local =
    !!saved ||
    (!!request &&
      !work?.pasted &&
      (shortcuts.match(request) || isWorkflow(request)));
  // It would begin again from the first letter. Their words go back in the
  // field, so only they send them twice (CMD-9).
  if (local && tasks.current?.sentInput) {
    refuseCarry("begun");
    return void ui("draft", request);
  }
  // Saved steps begin again as Run does, never as words for a model.
  if (saved) return void procedureRuns().act("proc-run", saved);
  // Carry on takes the paused task's checkpoint (P4b), if it has one: the
  // person's press of the button is the only thing that ever resumes a task.
  if (act === "carry" && !local) {
    let found;
    try {
      found = id
        ? marks().pick(id, tasks.current)
        : marks().latest(tasks.current);
    } catch {
      found = { ok: false, reason: "invalid" };
    }
    // Nothing stored (a write failed, or it was refused before): the paused
    // task in memory still holds its steps and its lock. A row from before
    // a restart has nothing in memory.
    if (!found.ok && found.reason === "none")
      found = id ? { ok: false, reason: "invalid" } : held(tasks.current);
    if (!found.ok && found.reason !== "none") return refuseCarry(found.reason);
    if (found.ok) resuming = found.checkpoint;
  }
  // A live conversation, or Aether restarted: no words to repeat.
  if (!request) {
    if (resuming)
      end(
        "note",
        tr(
          "Type what you were doing, and Aether will carry on from where it stopped. It looks first and asks before it changes anything.",
        ),
      );
    return ui("listen");
  }
  // After a failure in the middle the steps before it stay done, so Try again
  // must not begin from nothing.
  const fresh =
    act === "retry" && !tasks.current?.steps.some((step) => !step.own);
  run(
    fresh || local || resuming
      ? request
      : "Carry on with this request. Part of it may already be done, so look at the screen first: " +
          request,
    // A row from before a restart has no words to go with it.
    // What was said still asks what heard words ask (CMD-3).
    {
      joined: id ? null : routing.carried(tasks.current),
      work,
      heard: !typedRequest,
      own: !tasks.current?.notOwn,
    },
  );
}
// The checkpoint of a paused or stopped task still in memory, dated when it
// last moved, so the age limit holds here too.
function held(task) {
  const none = { ok: false, reason: "none" };
  if (
    !task ||
    !["PAUSED", "CANCELLED"].includes(task.status) ||
    task.reason === "Replaced by a new request." ||
    !task.steps.some((step) => !step.own)
  )
    return none;
  try {
    return checkpoint.restore(
      checkpoint.capture(task, { cause: "paused", now: () => task.updated }),
      { hours: checkpointHours() },
    );
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
// A checkpoint that is too old, or whose parts don't agree, is never carried
// on. The person asks again.
function refuseCarry(reason) {
  end("notice", {
    title: tr("Paused"),
    text:
      reason === "stale"
        ? tr(
            "That task was paused too long ago, so Aether won’t carry it on. Ask again.",
          )
        : reason === "empty"
          ? tr(
              "That task never began, so there is nothing to carry on. Ask again.",
            )
          : reason === "begun"
            ? tr(
                "Part of that may already be done, so Aether won’t do it twice. Check it first. Your words are back in the field.",
              )
            : tr(
                "Aether couldn’t tell where that task stopped, so it won’t carry it on. Ask again.",
              ),
    right: { label: tr("OK"), act: "dismiss" },
  });
}
// The request a resumed task sends to the model: what happened before the
// pause in Aether's own words (app/checkpoint.js report()), then the
// person's request.
const carryStart =
  "Carry on with this request. Aether paused it, and part of it may already be done. ";
const carryEnd =
  " Look at the screen first and check whether the next step already happened. Don't repeat a step that may have happened: ";
function carryWords(text, from) {
  return carryStart + checkpoint.report(from) + carryEnd + text;
}
// The same request without what carryWords() put before it. A web search gets
// no history (SEARCH-6).
function withoutCarry(text) {
  const from = text.indexOf(carryStart);
  const to = from < 0 ? -1 : text.indexOf(carryEnd, from);
  return to < 0 ? text : text.slice(0, from) + text.slice(to + carryEnd.length);
}
// What heard or queued notes words are told (M2).
const notesTypeIt =
  "To see or change your notes, type it in the bar or use Settings.";
// `learned` is a learned procedure's checked run (8D), from the person's own
// typed words or click only (app/record/replay-wiring.js). `work` is what a
// message of the chat brought (CHAT-10).
async function run(
  input,
  {
    queued = null,
    call = null,
    learned: learnedRun = null,
    joined,
    heard = false,
    // The person's own words, neither a button's nor pasted (PROACT-15).
    own = !call && !queued?.notOwn,
    work = queued?.chat ?? null,
  } = {},
) {
  const forChat = (task) => {
    if (task && !own) task.notOwn = true;
    if (!work || !task) return;
    Object.assign(task, { chat: work }).chat.task = task;
    const waits = task.status === taskStates.CREATED && task !== tasks.current;
    if (!waits) work.began = true;
    work.waits(waits);
  };
  // A new request ends a watch; one from the queue waits for it (WATCH-5).
  if (!queued) dropWatch();
  // A learned run never waits in the queue: queued, it would be words.
  if (learnedRun && (busy || executing !== undefined || recording.active()))
    return void end(
      "note",
      tr("Aether is busy. Try again when it has finished."),
    );
  // Only typed words make a schedule (SCHED-2). Heard ones are told so, and
  // no model is asked.
  if (
    !call &&
    !learnedRun &&
    !queued &&
    !waylandOnly &&
    scheduleWords(input, Date.now())
  )
    return void end("note", tr("To make a schedule, type it in the bar."));
  // The same for a playbook (DM6): only the bar's typed words make one.
  if (!call && !learnedRun && !waylandOnly && playbookCommand(input))
    return void end(
      "note",
      tr("To make or change a playbook, type it in the bar."),
    );
  // The same for a skill (Phase 6): only typed words or Settings change one.
  const skillAct = call || learnedRun ? undefined : skillCommand(input)?.act;
  if (skillAct && skillAct !== "run")
    return void end(
      "note",
      tr("To add or change a skill, type it in the bar or use Settings."),
    );
  // And a note (M2): heard, queued or replayed words never write one.
  if (!call && !learnedRun && noteCommand(input))
    return void end("note", tr(notesTypeIt));
  // And a server (MCP-2).
  if (!call && !learnedRun && mcpCommand(input))
    return void end(
      "note",
      tr("To add or change a tool server, type it in the bar."),
    );
  acted = false;
  const runId = ++runs;
  // Taken once, by the person's own request only: a task that began from the
  // queue never takes a Carry on meant for what they type next.
  const resume = queued ? null : resuming;
  if (!queued) resuming = null;
  // `call` is a Device sheet button's own request (DM4): its words are only
  // a label, never matched as a command. A learned run's words are a label
  // too (8D).
  // The router ladder picks the rung (D17, ROUTE-1 to ROUTE-8).
  let rung = learnedRun ? null : routing.ladder(input, call);
  // Pasted text is no command of the person's own, and the chat has no field to
  // ask back in: Claude gets it, with every check. “Stop” still stops. “Type that”
  // is for Claude too, who has the answer it means.
  if (
    work &&
    rung?.rung !== 0 &&
    (work.pasted || rung.why === "ask" || pointsBack(rung.hit))
  )
    rung = { rung: 6, why: "remains" };
  if (rung?.why === "ask" || rung?.why === "not-yours")
    return void routing.sayBack(input, rung);
  if (rung?.rung === 0) return void personStop();
  // What waits in the queue is routed again, so it keeps “use Claude for this”.
  const said = input;
  if (rung?.why === "forced") input = rung.text;
  const command = rung?.why === "numbers" ? rung.hit.numbers : undefined;
  if (command === undefined) numbers.clear();
  const step =
    command !== undefined
      ? { action: "numbers", command }
      : rung?.why === "command"
        ? rung.hit
        : null;
  const device = !learnedRun && (call || (rung?.rung === 2 && rung.hit));
  const target = rung?.name === "point";
  const saved = !!learnedRun || rung?.rung === 3;
  if (work && (step || device || saved)) work.local = true;
  // Only a request a model serves carries on from a checkpoint.
  const resumed =
    resume && !step && !device && !saved && !target ? resume : null;
  if (resumed) input = carryWords(input, resumed);
  // Sorting what the person said (D20, SORT-1 to SORT-8): a model request
  // may join one of their own tasks. Shown, and "new task" undoes it.
  // What is carried on keeps what it joined, and is never sorted again.
  const join = queued
    ? routing.joinOf(queued)
    : joined !== undefined
      ? joined
      : !resumed &&
          !call &&
          rung?.rung === 6 &&
          // “Look up …” is whole by itself (D30).
          !(searchOn() && lookupCommand(input))
        ? routing.sortWords(input)
        : null;
  if (join?.kind === "wait" || join?.kind === "unclear")
    return void routing.sayBack(input, join);
  if (join?.cue === "new-task") input = join.text;
  // File operations stay local on GNOME. Replay still requests sharing.
  const localWorkflow =
    driver.gnome && saved && !learnedRun && managesWorkflows(input);
  if (!saved && !step && !device && !configured() && !target) {
    // A task from the queue fails here; setup never opens by itself.
    if (queued) {
      advance(queued, taskStates.FAILED, "The task failed.");
      return void showTasks();
    }
    ui("draft", input);
    setup.open("ai");
    return;
  }
  // A new request while a foreground task is at work (Phase 7A, D20 NEW)
  // doesn't cancel it. A device question runs alongside it, in the
  // background lane; anything else waits its turn behind it. A live voice
  // conversation with an AI that hears the person directly, and numbered
  // choices, keep today's rule.
  if (
    !queued &&
    !resumed &&
    // An AI client stays for a while after a request. Only one with the
    // microphone open, and that hears the person directly, is a conversation.
    !(live && voice && hearsDirectly()) &&
    command === undefined &&
    busy &&
    foregroundAtWork()
  ) {
    // A playbook asks in the approval window: never beside another task.
    if (device?.playbook !== undefined)
      return void end("note", tr("Finish or stop the current task first."));
    leaveBar();
    // Or that task would wait for the chat to lose the keyboard.
    if (work) chat.park();
    if (device) return void forChat(alongside(input, device));
    const waits = queueBehind(
      said,
      routing.joins.has(join?.kind) && join,
      step && sendsInput(step, true),
      work,
    );
    // Refused: the bar gives the words back (BAR-6). The chat keeps its own.
    if (!waits && !work) ui("draft", said);
    return void forChat(waits);
  }
  if (live) live.interrupt({ next: true });
  else cancel();
  // A queued task waits for the person before it takes the lease.
  queuedRun = queued ? runId : undefined;
  adopting = queued;
  // A new request picks its own display, if any. A numbered choice stays
  // on the display of the control map it was made from.
  const numbered = numbers.active && command !== "show" && !voice;
  if (!numbered) dropAim();
  // Saved steps are no words of the request before them, which Try again and
  // Carry on would otherwise repeat, and which can be a paste (ASK-13, CHAT-10).
  if (learnedRun) {
    request = input;
    typedRequest = true;
    spokenRequest = false;
  }
  // A new task for every request, after the old one was cancelled, so only
  // one is ever in control.
  forChat(newTask(input, resumed, learnedRun?.plan.id ?? null));
  // A queued task that couldn't begin ends; no second task is made for it.
  if (queued && tasks.current !== queued) {
    adopting = null;
    queuedRun = undefined;
    if (!queued.done) advance(queued, taskStates.FAILED, "The task failed.");
    return void showTasks();
  }
  timeCommand(saved ? "workflow" : step || device ? "local" : "model");
  watchEscape();
  clearTimeout(idleTimer);
  const token = epoch;
  busy = true;
  doingNow = "";
  ui("busy", true);
  try {
    // Only grant a release window to Enter already held at submission.
    // A button submit or a later keypress must use the normal input guard.
    const enterHeld = driver.enterHeld?.();
    const keys = enterHeld ? driver.heldKeys?.() : [];
    const place =
      process.platform === "win32" &&
      ["press", "type"].includes(step?.action) &&
      needsReview(step)
        ? ownPlace(step)
        : undefined;
    let window, aside, from, theirs;
    // Wayland has no local control map. Don't open GNOME's screen-sharing
    // dialog just to report that a number command has no matching control.
    // A device question types nothing, so the keyboard stays with the bar.
    if (!localWorkflow && !device && (command === undefined || !compositor))
      ({
        window,
        kept: aside,
        theirs,
      } = (await release({ fromBar: !queued, fromChat: !!work && !queued })) ??
      {});
    if (token !== epoch) return;
    // Their window is gone or didn't come back: the one that came up instead gets nothing (LEASE-8).
    if (!window && !aside && theirs && step && sendsInput(step, true))
      window = theirs;
    // Keys must reach the window people came from, however they sent this.
    const presses = ["press", "type"].includes(step?.action);
    const { signal } = guard;
    // The bar keeps the keyboard, so there is no window to wait for. Their Enter
    // comes up first: a question may open next.
    if (device && enterHeld)
      await driver
        .waitForEnterRelease({ signal, keys, interrupted: () => false })
        .catch(() => {});
    else if (enterHeld || ((window || aside) && presses))
      from = await waitKeys(driver.waitForEnterRelease, {
        signal,
        window,
        aside: aside && presses,
        keys,
        place,
        anywhere: !presses,
      });
    if (token !== epoch) return;
    // A typed control map works on the display in front, like a model's
    // task, and its numbered choices stay there.
    if (step?.action === "numbers" && command === "show" && !voice) {
      await pickAim();
      if (token !== epoch) return;
    }
    if (saved) {
      await delay(35);
      if (token !== epoch) return;
      const { signal } = guard;
      let kind = "done";
      const result = learnedRun
        ? await runLearned(learnedRun)
        : await runWorkflow(input, heard, () => (kind = "reply"));
      if (token !== epoch || signal.aborted) return;
      // Taking over pauses a workflow like any other request.
      if (result.startsWith("Paused · ")) stop(result);
      else finish(tr(result), kind);
    } else if (device) {
      const answer = await deviceAnswer({ ...device, heard }, guard.signal);
      if (token === epoch) finish(answer, "reply");
    } else if (step) {
      from ??= window ?? personFront();
      if (!["label", "open", "record"].includes(step.action)) await delay(35);
      if (token !== epoch) return;
      perf.record("command.local.dispatch", perf.now() - timing?.began);
      const result =
        step.action === "numbers"
          ? await navigate(step.command)
          : await act([step], !(heard && asksWhenHeard(step)), {
              own: true,
              place,
              window: queued ? meantFor.get(queued) : undefined,
              from,
            });
      if (token === epoch) {
        shortcuts.completed(step);
        const done = tr("Done");
        // Advice about the numbers isn't a success. It goes in the bar.
        const note = step.action === "numbers" && result && result !== done;
        // Typing says something only when letters are missing.
        const wrong = step.action === "type" && result;
        finish(result || done, note ? "note" : wrong ? "reply" : "done");
      }
    } else {
      // A request a model would serve, or pointing, which reads the names of
      // the controls in the window in front, is refused while a sensitive
      // app is there. The person's own commands above still work.
      keepOut("capture");
      if (target) {
        arm();
        status(tr("Looking at your screen"));
      }
      if (target && (await guard.point(input))) {
        if (work) work.local = true;
        if (token === epoch) finish(tr("Marked"));
        return;
      }
      if (token !== epoch) return;
      if (!configured()) {
        finish(tr("Couldn’t find that on your screen."), "reply");
        return;
      }
      // Another AI was chosen while it waited. It never gets the chat's text.
      if (work && provider() !== "claude")
        throw Error(tr("The chat needs Claude, and you use another AI now."));
      const client = connect();
      // A typed request a model serves works on the display in front, fixed
      // for the task.
      if (!voice) {
        await pickAim();
        if (token !== epoch) return;
      }
      // One of the Claude requests the queue allows in flight (Phase 7A).
      const slot =
        tasks.current && !tasks.current.done
          ? book(() => tasks.claude(tasks.current))
          : () => {};
      if (!slot) throw Error(trace(claudeLimit));
      try {
        routing.shown(join, input, runId, tasks.current);
        const request = client.ask(
          routing.joinWords(join, input),
          undefined,
          undefined,
          input,
        );
        // Some clients interrupt themselves as they start, which cancels the
        // request's task. It is the same request.
        if (!tasks.current || tasks.current.done)
          forChat(newTask(input, resumed));
        // Realtime starts its own epoch synchronously inside ask().
        const requestEpoch = epoch;
        await request.catch((e) => {
          if (requestEpoch === epoch) client.fail(e.message);
        });
      } finally {
        slot();
      }
    }
  } catch (e) {
    if (token === epoch) stop(e.message);
  }
}
// One typed watch (D25, WATCH-1 to WATCH-12, app/watch.js), or null: its typed
// words, whether it is taking pictures, and whether its one picture has gone
// to Claude. Everything that ends a request (cancel()) ends it.
let videoWatch = null;
const unsentWatch = () => (videoWatch?.sent === false ? videoWatch : null);
const watchUnsent = "Nothing was sent. Your request is still in the field.";
const watchStopped = () => end("done", tr("You stopped it. Nothing was sent."));
// The person ended it before anything went. False when there was none.
function endWatch() {
  if (!unsentWatch()) return false;
  stop();
  watchStopped();
  return true;
}
// Something else begins: what was watched is dropped without a word.
function dropWatch() {
  if (unsentWatch()) stop();
}
// It can't start or go on. Nothing was sent, and the words stay in the field.
function refuseWatch(input, notice) {
  if (unsentWatch()) stop();
  end("notice", { ...notice, note: tr(watchUnsent) });
  ui("draft", input);
}
function watchIsOff(input) {
  const strong = tr("Let Claude watch video");
  refuseWatch(input, {
    title: tr("Watching is off"),
    text: tr("To use this, turn on {name} in Settings, Privacy and data.", {
      name: strong,
    }),
    strong,
    left: { label: tr("Not now"), act: "dismiss" },
    right: { label: tr("Open Settings"), act: "settings", page: "more" },
  });
}
function watchIsBlind(input) {
  refuseWatch(input, {
    title: tr("Claude can’t see your screen yet"),
    text: tr(
      "Turn on pictures for Claude first. You do that by running the picture check on this PC.",
    ),
    right: { label: tr("OK"), act: "dismiss" },
  });
}
// Whether the bar is out of the picture: Windows left it out, or it isn't on
// screen. Read back from Windows each time, never assumed.
const barLeftOut = () => !bar.isVisible() || leftOut(bar);
// Whether the watch may go on. Asked around every picture and every 50 ms in
// between. When it may not, this ends it and says why. It never throws:
// app/watch.js also calls it from a timer.
function watchHolds() {
  const watch = unsentWatch();
  if (!watch) return false;
  // Hidden by something other than the watch itself (visibility.park()).
  if (!barOpen() && !visibility.parked) dropWatch();
  else if (!claude.picturesOn()) watchIsBlind(watch.input);
  else if (!barLeftOut())
    stop(
      trace(
        "Aether couldn’t keep its own bar out of the pictures, so it stopped watching. Nothing was sent.",
      ),
    );
  else
    try {
      keepOut("capture");
    } catch (error) {
      // An app to leave alone has said so and ended it already.
      if (videoWatch === watch) stop(error.message);
    }
  return videoWatch === watch;
}
// Only the bar's typed command calls this.
async function watchScreen({ seconds, question, input }) {
  if (process.platform !== "win32")
    return end("note", tr("Watching the screen works on Windows only."));
  if (
    busy ||
    executing !== undefined ||
    reviewing() ||
    tasks.runningBackground() > 0
  )
    return end("note", tr("Finish or stop the current task first."));
  if (provider() !== "claude")
    return end(
      "note",
      tr("Only Claude can watch the screen. Choose it in Settings."),
    );
  if (config.shareVideo !== true) return watchIsOff(input);
  numbers.clear();
  if (live) live.interrupt({ next: true });
  else cancel();
  // The video's own sound must never be heard as a request.
  if (voice) closeMic();
  dropAim();
  request = input;
  typedRequest = true;
  spokenRequest = acted = false;
  newTask(input);
  const task = tasks.current;
  // New words never join it: its moments are gone (app/sort.js contextOf()).
  if (task) task.watched = true;
  timeCommand("model");
  watchEscape();
  clearTimeout(idleTimer);
  const token = epoch;
  const { signal } = guard;
  const watch = (videoWatch = { input, sent: false, taking: false });
  busy = true;
  ui("busy", true);
  const sheet = createSheet(nativeImage);
  let slot;
  try {
    await claude.requireReady?.({ signal });
    if (token !== epoch) return;
    if (!claude.picturesOn()) return watchIsBlind(input);
    await release();
    if (token !== epoch) return;
    await rested();
    if (token !== epoch) return;
    await pickAim();
    if (token !== epoch) return;
    // Windows leaves the bar out of every picture, so Stop stays on screen.
    // Where it won't, the bar steps aside; Esc and the stop keys still work.
    protectBar(true);
    if (!barLeftOut()) visibility.park();
    // A stream opened before that could still show it, so this one is new.
    ui("release");
    watch.taking = true;
    const times = await takeMoments({
      seconds,
      signal,
      take: () => media("frame"),
      add: sheet.add,
      check: watchHolds,
      tick: (now) =>
        status(
          tr("Watching, {now} of {total} s. Goes to Claude", {
            now,
            total: seconds,
          }),
        ),
    });
    watch.taking = false;
    ui("release");
    protectBar();
    visibility.restore();
    if (token !== epoch) return;
    const screenshot = sheet.picture();
    sheet.drop();
    progress("Thinking…");
    slot = book(() => tasks.claude(task));
    if (!slot) throw Error(trace(claudeLimit));
    let answered = "";
    const { answer } = await new Roles({
      provider: claude,
      charge: () => book(() => task.round()) ?? true,
    }).ask(
      "reader",
      {
        objective: question,
        preferences: ownPreferences() || undefined,
        screenshot,
        times,
      },
      {
        signal,
        tier: chooseTier({ choice: config.brainTier }),
        // From here “Nothing was sent” is no longer true (WATCH-8).
        onSent: () => {
          watch.sent = true;
          if (!task.done) for (const _ of times) book(() => task.screenshot());
        },
        onText: (text) => {
          if (token !== epoch || typeof text !== "string") return;
          answered += text;
          progress(answered);
        },
      },
    );
    if (token !== epoch) return;
    finish(answer, "reply", {
      note: tr(
        "Claude saw a few moments, not the whole video, and heard nothing. It can miss fast action and small text.",
      ),
    });
  } catch (error) {
    if (token !== epoch) return;
    if (error?.detail?.reason === "pictures") return watchIsBlind(input);
    // Its words for a refused request are about length, which this isn't.
    stop(
      error instanceof ProviderError
        ? claudeTrouble(error.code === errors.badRequest ? null : error, trace)
        : trace(error.message),
    );
  } finally {
    slot?.();
    sheet.drop();
    if (videoWatch === watch) videoWatch = null;
    // Another watch may have begun meanwhile, and needs it.
    if (!videoWatch && !bar.isDestroyed()) protectBar();
  }
}
// The task queue (Phase 7A). app/task.js decides what may begin; this part
// begins it. Words stay in memory; the store keeps lane, priority, times and
// codes only (app/checkpoint.js).
const claudeLimit =
  "Paused · Enough requests to Claude are in flight. Try again in a moment.";
// The device question each waiting background task will answer.
const backgroundWork = new Map();
// Whether the foreground task is at work (not paused, not ended).
function foregroundAtWork() {
  const task = tasks.current;
  return !!task && !task.done && task.status !== taskStates.PAUSED;
}
// A device question while another task works: its own background task,
// answered here with no input and no AI request (DEVICE-2, QUEUE-3).
function alongside(input, device) {
  const task = book(() =>
    tasks.enqueue({ objective: input, lane: "background" }),
  );
  if (!task) return;
  backgroundWork.set(task, device);
  drain();
  return task;
}
// The window that was in front when the person sent a key, text or click that
// waits its turn. It goes there and nowhere else (QUEUE-2). Null when nobody
// could tell.
const meantFor = new WeakMap();
// Anything else waits behind the foreground task (QUEUE-1).
function queueBehind(input, join = null, keys = false, work = null) {
  let full = false;
  const task = book(() => {
    try {
      return tasks.enqueue({ objective: input, parent: join?.task });
    } catch (error) {
      full = error?.code === "full";
      throw error;
    }
  });
  // Too many waiting: the bar says so, and the request isn't queued.
  if (!task) {
    if (full) {
      const words = tr(
        "Too many tasks are waiting. Ask again when one has finished.",
      );
      // The chat says it itself.
      if (work) work.refused = words;
      else end("reply", words);
    }
    return;
  }
  if (keys && process.platform === "win32")
    meantFor.set(task, previous ?? personFront());
  quietly(() => marks().queued(task));
  if (join) routing.shown(join, input, null, task);
  // Even before the first step has said what it does: they see that it waits.
  status(doingNow || tr("Thinking"));
  showTasks();
  return task;
}
// Begins what may begin: background tasks up to the limit, and the next
// foreground task only once nothing else is in front (the last one ended,
// not paused: a paused task waits for the person).
// A foreground task never begins while the bar or Settings has the keyboard:
// the person may be typing, and beginning would take it from them (QUEUE-2).
// Nor while they may still be reading the last answer, which it would wipe, while
// a question is open or while the microphone starts. It is tried again a moment
// later.
let drainLater = null;
function drain() {
  const ready = book(() => tasks.startable()) ?? [];
  for (const task of ready) {
    if (task.lane === "background") void runBackground(task);
    else {
      const working = busy || executing !== undefined || reviewing();
      // Pasted text is no command (CHAT-10).
      const key = task.chat?.pasted ? null : shortcuts.peek(task.objective);
      const sound = key?.action === "press" && !sendsInput(key, true);
      if (sound && !working && !ownFocused() && !recording.active()) {
        void pressSound(task, key);
        continue;
      }
      if (working || ownFocused() || Date.now() < readUntil) {
        drainLater ??= setTimeout(() => {
          drainLater = null;
          drain();
        }, 400);
        continue;
      }
      request = task.objective;
      typedRequest = true;
      void run(task.objective, { queued: task });
    }
  }
  showTasks();
}
// A volume or media key goes to the system and to no window, so it needn't wait
// until an answer is read. It says nothing, so the answer stays on screen.
// The task in front stays the one that Try again and Carry on are about: its
// words are still in `request`, and it says whether they were pasted (CHAT-10).
async function pressSound(task, key) {
  const front = tasks.current;
  if (task.chat) Object.assign(task.chat, { quiet: true, began: true });
  if (!book(() => tasks.begin(task))) return;
  let input;
  try {
    input = inputLease.tryAcquire({ purpose: "task" });
    await input.press(key.text, task.signal);
    advance(task, taskStates.COMPLETED);
  } catch {
    advance(task, taskStates.FAILED, "The task failed.");
  } finally {
    input?.release("finished");
    // Not when the person asked for something new meanwhile.
    if (front && tasks.current === task) tasks.current = front;
  }
  showTasks();
  setImmediate(drain);
}
async function runBackground(task) {
  const work = backgroundWork.get(task);
  backgroundWork.delete(task);
  if (!work || !book(() => tasks.begin(task))) {
    book(() => task.cancel("The task failed."));
    work?.done?.(false);
    return showTasks();
  }
  // A background task uses only background-lane tools. One that needs the
  // mouse or keyboard never asks for the lease: it waits for the person.
  if (book(() => tasks.useTool(task, registry.check(work.tool, work.args)))?.ok)
    try {
      const answer = await deviceAnswer(work, task.signal);
      // A scheduled check hears how it went (Phase 7D): a task stopped
      // meanwhile didn't finish.
      const finished = !task.done;
      if (finished) book(() => task.to(taskStates.COMPLETED, answer));
      work.done?.(finished, answer);
      // They asked for it beside another task. The task list keeps it too.
      if (finished && !work.done) {
        if (foregroundAtWork()) ui("status", withQueue(answer));
        // Not over a pause or a problem that still has a button to press.
        else if (
          Date.now() >= readUntil &&
          !["paused", "notice"].includes(shownResult?.kind)
        )
          end("reply", answer);
      }
    } catch {
      if (!task.done)
        book(() => task.to(taskStates.FAILED, "The task failed."));
      work.done?.(false);
    }
  else work.done?.(false);
  showTasks();
  setImmediate(drain);
}
// The role whose Claude request is in flight for the task in front (7C).
function roleWorking(role) {
  const task = tasks.current;
  if (task && !task.done) book(() => task.working(role));
  showTasks();
}
// The task sheet's rows, to the bar. `open` opens the sheet; otherwise the
// bar only refreshes it when it is already showing.
function showTasks(open = false) {
  book(tellHeld);
  const view = book(() => tasks.view());
  if (!view) return;
  // Reasons are Aether's own sentences.
  for (const list of Object.values(view))
    for (const row of list)
      if (typeof row.reason === "string") row.reason = tr(row.reason);
  const shown = learnedView(open);
  const runs = (replayWire && book(() => replayWire.view(editLine))) || {};
  ui("tasks", {
    open,
    ...view,
    ...scheduleView(),
    ...shown,
    ...runs,
  });
  // The preview counts as seen only when this opens the list (LEARN-16).
  if (open && shown.learned) book(() => learnedStore.shown(shown.learned.id));
  // A task ended or moved: a moment to look for an offer.
  if (!busy && executing === undefined) suggestWire?.moment("finished");
}
// The sheet's buttons (the bar's "task" message). Each names one task; none
// approves anything. Resume of a paused task is the person's Carry on.
function taskAction(act, id) {
  if (act === "list") return showTasks(true);
  // The Device sheet (DM4, DM6). Undo and Run come back as the person's own
  // request; nothing on the sheet approves anything.
  if (screenActs.includes(act))
    return deviceButton(book(() => deviceScreen.action(act, id)));
  if (scheduleActs.includes(act)) return scheduleAction(act, id);
  if (act === "learn-discard") {
    if (learnedStore?.preview()?.id === id) book(() => learnedStore.discard());
    return showTasks();
  }
  if (act === "proc-delete") {
    book(() => learned().remove(id));
    return showTasks();
  }
  if (procActs.includes(act)) {
    if (waylandOnly || process.platform !== "win32") return;
    return book(() => procedureRuns().act(act, id));
  }
  const task = book(() => tasks.find(id));
  if (!task) return showTasks();
  // At work: the request runs, a batch sends input for it, or the record
  // says it controls the desktop. Each is stopped like the bar's Stop.
  const working =
    task === tasks.current &&
    (busy || executing !== undefined || task.controlling);
  if (act === "stop" || act === "cancel") {
    if (working) personStop();
    else book(() => tasks.stop(id));
    backgroundWork.get(task)?.done?.(false);
    backgroundWork.delete(task);
    // A row from before a restart: its checkpoint is no longer offered.
    if (task.restored) quietly(() => marks().stopped(task.id));
  } else if (act === "pause") {
    if (working) stop(trace("Paused · You paused this task."));
    else book(() => tasks.pause(id));
  } else if (act === "resume") {
    const back = book(() => tasks.resume(id));
    if (back?.carry) {
      // After a restart: the person's Carry on for that row's checkpoint,
      // with no words to repeat (CHECKPOINT-4, QUEUE-5).
      if (task.restored) {
        if (!busy && executing === undefined) {
          request = "";
          carryOn("carry", task.id);
        }
      } else if (task === tasks.current && !busy) {
        // carryOn() takes its own words, if it still has them.
        request = task.objective;
        carryOn("carry");
      } else
        end("note", tr("Aether can carry on only the last task you paused."));
    } else if (back?.ok) setImmediate(drain);
  } else if (act === "up" || act === "down")
    book(() => tasks.move(id, act === "up" ? -1 : 1));
  showTasks();
}
// Schedules (Phase 7D, app/scheduler.js, PRODUCT SCHED-1 to SCHED-9). Only
// the person's typed words propose one, shown back in the task list; only
// their Schedule button there stores it. With nobody there a schedule runs
// read-only and Tier 1 background tools and the Tier 2 tools they named
// (Q9); anything else waits for their Run now, which runs it as their own
// request with every review it always has.
let scheduler = null;
const checkNames = {
  "device.battery": "Battery check",
  "device.cpu": "Processor check",
  "device.memory": "Memory check",
  "device.gpu": "Graphics check",
  "device.disks": "Disk check",
  "device.uptime": "Uptime check",
};
function scheduleName(procedure) {
  if (Object.hasOwn(checkNames, procedure)) return tr(checkNames[procedure]);
  if (procedure.startsWith("workflow:"))
    return tr("Workflow {name}", { name: procedure.slice(9) });
  return procedure;
}
// What a stored procedure is now: a device check, or a saved workflow read
// from its file. Null when it is gone; nothing is run here.
function schedulePlan(procedure) {
  if (typeof procedure !== "string") return null;
  if (Object.hasOwn(checkNames, procedure)) {
    const tool = registry.get(procedure);
    if (tool?.tier !== "read" || tool.lane !== "background") return null;
    return { procedure, version: "1", params: {}, tools: [procedure] };
  }
  if (procedure.startsWith("workflow:")) {
    const saved = savedPlan(app.getPath("userData"), procedure.slice(9));
    return saved && { procedure, params: {}, ...saved };
  }
  return null;
}
// A device check from a schedule: a background task in the queue, answered
// with no input, capture or AI request, like a device question (DEVICE-2).
function scheduledCheck(schedule, plan) {
  const procedure = plan?.procedure;
  if (!Object.hasOwn(checkNames, procedure))
    return Promise.resolve({ ok: false });
  return new Promise((resolve) => {
    let settled = false;
    const settle = (ok, answer) => {
      if (settled) return;
      settled = true;
      clearTimeout(limit);
      resolve({ ok, answer: ok && typeof answer === "string" ? answer : null });
    };
    // A check never takes longer than this; it then counts as failed.
    const limit = setTimeout(() => settle(false), 120e3);
    limit.unref?.();
    const task = book(() =>
      tasks.enqueue({
        objective: scheduleName(procedure),
        lane: "background",
        scheduled: Date.now(),
      }),
    );
    if (!task) return settle(false);
    backgroundWork.set(task, { tool: procedure, args: {}, done: settle });
    drain();
  });
}
// Never on battery below the level (scheduleBattery, 20% when unset). The
// level is read from the device helper only when a check would run on
// battery; unknown counts as too low.
async function schedulePower() {
  const onBattery = powerMonitor?.isOnBatteryPower?.() === true;
  if (!onBattery) return { onBattery: false, percent: null };
  if (process.platform !== "win32") return { onBattery: true, percent: null };
  const facts = await deviceHelper.read("battery").catch(() => null);
  return {
    onBattery: true,
    percent: Number.isFinite(facts?.percent) ? facts.percent : null,
  };
}
let notifier = null;
function notifications() {
  notifier ??= createNotifier({
    create: (options) => new Notification(options),
    supported: () => !!Notification?.isSupported?.(),
    quiet: () =>
      quietNow(Date.now(), config.quietFrom, config.quietTo) ||
      modeHolds().quiet,
    fullScreen: () => gameInFront(),
    // Opens the task list. It approves, starts and stops nothing.
    onClick: () => {
      void show({ listen: false });
      showTasks(true);
    },
  });
  return notifier;
}
function toast(kind, schedule) {
  const name = scheduleName(schedule.procedure);
  const body = {
    done: tr("{name} finished.", { name }),
    failed: tr("{name} failed.", { name }),
    waiting: tr("{name} is waiting for you.", { name }),
    missed: tr("{name} was missed while the laptop was off.", { name }),
  }[kind];
  if (!body) return;
  const say = () => notifications().show({ title: "Aether", body }) === "shown";
  if (kind === "done" || config.offers !== true || process.platform !== "win32")
    return void say();
  // With offers on, one that needs the person comes as an offer, not twice
  // (SCHED-8). None comes while Aether is hidden or with the low-resource
  // setting on.
  suggestions().needs(
    schedule.id,
    say,
    config.lowResource === true || !bar.isVisible(),
  );
}
function schedules() {
  scheduler ??= createScheduler({
    store: stored(),
    registry,
    resolve: schedulePlan,
    power: schedulePower,
    battery: () => config.scheduleBattery,
    run: scheduledCheck,
    notify: toast,
    changed: () => showTasks(),
  });
  return scheduler;
}
// Habits (PROACT-15, app/habits.js): one file, protected with Windows. Read
// only while offers are on, when the person looks at or deletes it, and once at
// the start without a yes, to empty what a lost settings file left.
let habitFile = null;
function habits() {
  habitFile ??= createHabits({
    file: path.join(app.getPath("userData"), "offers.dat"),
    protect: {
      ready: () => safeStorage.isEncryptionAvailable(),
      lock: (text) => safeStorage.encryptString(text),
      open: (bytes) => safeStorage.decryptString(bytes),
    },
  });
  return habitFile;
}
// What counts for a habit: the person's own words for a whole request that ended
// well. Not a button's, pasted ones, a saved procedure's, a chat's or a watch's,
// not one that was carried on, and not one that joined another.
function noteAsked(task) {
  const { words, heard, procedure } = task?.asked ?? {};
  if (
    !words ||
    procedure ||
    task.notOwn ||
    task.status !== taskStates.COMPLETED ||
    task.resumed ||
    task.chat ||
    task.watched ||
    routing.carried(task)
  )
    return;
  suggestWire?.asked(words, { at: task.created, heard });
}
// The limit of Claude's plan ended this request. Its words stay with the task;
// a newer task takes its place. A chat says it in its own window.
let limitedTask = null;
function claudeLimited(until) {
  const task = tasks.current;
  // Nothing pasted comes back on a card (PROACT-2).
  if (!task?.asked?.words || task.notOwn || task.chat || task.watched) return;
  limitedTask = task;
  suggestWire?.limited(until, () => limitMet() === task);
}
const askingClaude = () =>
  provider() === "claude" && config.claudeDisconnected !== true;
// Only while Claude is still who would be asked.
const limitMet = () =>
  limitedTask && limitedTask === tasks.current && askingClaude()
    ? limitedTask
    : null;
const windowsDrive = () =>
  /^[A-Za-z]:$/.test(process.env.SystemDrive ?? "")
    ? process.env.SystemDrive.toUpperCase()
    : "C:";
// Offers (Phase 9, app/suggest.js, app/suggest-wiring.js, PRODUCT PROACT-1 to
// PROACT-15). Off until the person's own yes. They are only shown: a yes on
// the card is the person's own press of a button that is there already, with
// every review.
let suggestWire = null;
function suggestions() {
  suggestWire ??= createSuggestWiring({
    store: stored(),
    tr,
    settings: () => config,
    asks: () =>
      config.offers === undefined &&
      !!config.onboarded &&
      process.platform === "win32" &&
      !waylandOnly,
    canRun: () => process.platform === "win32" && !waylandOnly,
    canResume: (id) => pausedHere(id) !== null,
    said: (id) => pausedHere(id)?.asked.words,
    lastAsked: () => limitMet()?.asked.words,
    power: () => driver.powerStatus?.(),
    disk() {
      const { bavail, blocks, bsize } = fs.statfsSync(windowsDrive() + "\\");
      return { free: bavail * bsize, total: blocks * bsize };
    },
    drive: windowsDrive(),
    checks: () => schedules().rows(),
    checkName: scheduleName,
    claude: askingClaude,
    habits: habits(),
    watchPower: (changed) => {
      try {
        return driver.watchPower?.(bar, changed);
      } catch {
        // The moments and the hourly look still see a low battery.
        return null;
      }
    },
    facts: suggestFacts,
    execFile,
    ready: offerReady,
    front() {
      takesKeys(true);
      void show({ listen: false, offer: true });
    },
    // A moment later: the page first says whether a note keeps the bar open.
    close: () => setTimeout(() => atRest() && closeBar(), 150).unref?.(),
    send(view) {
      ui("suggest", view);
      if (!orb || bar.isDestroyed()) return;
      protectBar(!!videoWatch);
      if (!orb.resting) takesKeys(view?.show !== "line");
    },
    setOn: (value) => change("offers", value),
    resume(id) {
      const task = atRest() && pausedHere(id);
      if (!task) return false;
      taskAction("resume", task.id);
      return true;
    },
    run: (id) => procedureRuns().act("proc-run", id),
    // Its row says how it goes, so the list opens. A workflow shows itself.
    runCheck(id) {
      scheduleAction("sched-run", id);
      if (atRest()) showTasks(true);
    },
    again() {
      const task = atRest() && limitMet();
      if (!task) return false;
      request = task.asked.words;
      typedRequest = !task.asked.heard;
      carryOn("retry");
      return true;
    },
    saver: () =>
      deviceButton({
        words: tr("Open Energy saver"),
        call: deviceChange("turn on energy saver"),
      }),
    freeUp: () =>
      deviceButton(
        book(() => deviceScreen.action("play-run", "builtin-free-up-space")),
      ),
    plan: (text) => void chat.open({ text }),
    tasks: () => showTasks(true),
    // By itself, whatever ended just now (SORT-1).
    request: (words, options) => void ask(words, { ...options, joined: null }),
    note: (text) => end("note", text),
  });
  return suggestWire;
}
// The paused task whose checkpoint this is, while Aether still has its words:
// not one from before a restart.
function pausedHere(id) {
  const task = tasks.current;
  return task?.status === taskStates.PAUSED &&
    !task.restored &&
    task.asked?.words &&
    marks().owns(task, id)
    ? task
    : null;
}
const atRest = () =>
  !busy &&
  !voice &&
  executing === undefined &&
  !reviewing() &&
  !recording.active();
// A card opens over nothing: from the resting orb, or from its own line.
const offerReady = () =>
  atRest() &&
  !meeting.running &&
  (orb?.resting === true || !!suggestWire?.up());
// At start, when the settings are known. Everything else that is a moment to
// look: the laptop is back, or the orb is in view again.
function startOffers() {
  suggestions().begin();
  for (const back of ["resume", "unlock-screen"])
    powerMonitor?.on?.(back, () => quietly(() => suggestWire.moment(back)));
  bar.on("show", () => orb?.resting && suggestWire.moment("back"));
  // The person went on with something else.
  bar.on("blur", () => suggestWire.up() === "card" && suggestWire.left());
}
// What holds an offer back (PROACT-5), read only when one is due. A fact that
// can't be read throws, and the offer waits.
async function suggestFacts() {
  const power =
    driver.powerStatus?.() ?? (await schedulePower().catch(() => null));
  const program = frontApp();
  const front = exclusions.excluded(program, excludedList(), process.platform);
  return {
    busy: !atRest() || meeting.running,
    resting: orb?.resting === true && bar.isVisible(),
    // Where the widest line would open. A copy, so nothing moves.
    line: Object.assign(new BarBounds(), layout).fit(screen, bar.getBounds(), {
      width: 400,
      height: 42,
    }),
    pointer: screen.getCursorScreenPoint(),
    typing: ownFocused() || driver.typing(),
    idle: powerMonitor.getSystemIdleTime(),
    here: powerMonitor.getSystemIdleState(120),
    front: front.excluded ? "yes" : front.unknown ? "unknown" : "no",
    program: program?.id,
    // The window in front, not what Windows tells: a see-through crosshair
    // makes it say full screen all day (D52).
    fullScreen: driver.fullScreenApp(),
    // A mode on (DM7) holds offers.
    mode: modeHolds().mode,
    power,
  };
}
// At start: runs missed while Aether was off are dealt with once, then one
// timer waits for the next. Windows' wake and charger events go to their
// schedules. A schedule never wakes the laptop: nothing here asks Windows to.
function startSchedules() {
  if (waylandOnly) return;
  quietly(() => {
    // Windows shows a toast only for an app with this id (the installer's).
    if (process.platform === "win32" && app.isPackaged)
      app.setAppUserModelId?.("app.aether.desktop");
    void schedules()
      .start({ signIn: startedAtLogin })
      .catch(() => {});
    powerMonitor?.on?.("resume", () =>
      quietly(() => {
        void schedules().tick();
        void schedules()
          .event("wake")
          .catch(() => {});
      }),
    );
    for (const why of ["suspend", "lock-screen", "shutdown"])
      powerMonitor?.on?.(why, () => autonomy.stop("sleep"));
    powerMonitor?.on?.("on-ac", () =>
      quietly(() => {
        void schedules()
          .event("charger")
          .catch(() => {});
      }),
    );
  });
}
const proposeProblems = {
  gone: "There is no saved workflow with that name.",
  inputs: "A workflow that needs inputs can’t be scheduled.",
  allow: "Only the procedure’s own Tier 2 steps can be named.",
  unknown: "Aether can’t schedule that.",
};
function proposeSchedule(words) {
  const shown = words.error
    ? { ok: false, reason: "words" }
    : (book(() => schedules().propose(words)) ?? { ok: false });
  if (!shown.ok) {
    const problem = proposeProblems[shown.reason];
    return end(
      "note",
      problem
        ? tr(problem)
        : tr(
            "Aether couldn’t read that schedule. Try: schedule battery check daily at 9:00.",
          ),
    );
  }
  // Not read-only (Q28 b): approved only in the review window, apart from
  // the bar. Its time-out or a closed window is a no.
  if (shown.proposal.review) return void scheduleReview(shown.proposal);
  showTasks(true);
}
async function scheduleReview({ id }) {
  const made = await schedules()
    .confirm(id, (p) =>
      deviceReview(
        scheduleAsk(p, {
          name: scheduleName(p.procedure),
          when: scheduleWhen(p),
          tr,
        }),
      ),
    )
    .catch(() => ({ ok: false }));
  if (made.ok) return void showTasks(true);
  const problem =
    made.reason === "no" ? "Not scheduled." : approveProblems[made.reason];
  end(
    "note",
    tr(problem ?? "That schedule wasn’t approved in time. Type it again."),
  );
}
const approveProblems = {
  changed: "It changed before you approved it. Type it again.",
  full: "Aether keeps at most 100 schedules. Delete one first.",
};
function scheduleAction(act, id) {
  const it = schedules();
  if (act === "schedule") {
    const made = book(() => it.approve(id)) ?? { ok: false };
    if (!made.ok)
      end(
        "note",
        tr(
          approveProblems[made.reason] ??
            "That schedule wasn’t approved in time. Type it again.",
        ),
      );
  } else if (act === "decline") it.decline(id);
  else if (act === "sched-pause") book(() => it.pause(id));
  else if (act === "sched-resume") book(() => it.resume(id));
  else if (act === "sched-delete") book(() => it.remove(id));
  else if (act === "sched-run") {
    const now = book(() => it.runNow(id));
    // A workflow runs as the person's own request: its usual reviews apply.
    const name = now?.handoff?.procedure?.startsWith("workflow:")
      ? now.handoff.procedure.slice(9)
      : null;
    if (name) void ask("run workflow " + name, { own: false });
  }
  showTasks();
}
// The rows of the task list's schedules part.
function clockText(time, options) {
  try {
    return new Intl.DateTimeFormat("en", options).format(time);
  } catch {
    return new Date(time).toLocaleString();
  }
}
function scheduleWhen({ repeat, at }) {
  const time = clockText(at, { hour: "2-digit", minute: "2-digit" });
  if (repeat === "once")
    return tr("Once, {time}", {
      time: clockText(at, {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
      }),
    });
  if (repeat === "daily") return tr("Every day at {time}", { time });
  if (repeat === "weekly")
    return tr("Every {day} at {time}", {
      day: clockText(at, { weekday: "long" }),
      time,
    });
  if (repeat === "sign-in") return tr("When you sign in");
  if (repeat === "wake") return tr("When the laptop wakes");
  return tr("When it is plugged in");
}
const waitingWords = {
  input: "Waiting for you: it needs the mouse and keyboard.",
  changed: "Waiting for you: it changed since you approved it.",
  gone: "Waiting for you: the workflow is gone.",
  tier: "Waiting for you: it changes something you didn’t name.",
  each: "Waiting for you: this asks every time.",
};
function scheduleLast(row) {
  switch (row.lastOutcome) {
    case "done":
      return row.answer ?? tr("Done.");
    case "failed":
      return tr("Failed.");
    case "skipped":
      return row.reason === "battery"
        ? tr("Skipped: the battery was low.")
        : tr("Skipped.");
    case "missed":
      return tr("Missed while the laptop was off.");
    case "waiting":
      return tr(waitingWords[row.reason] ?? "Waiting for you.");
    case "ran":
      return tr("You ran it.");
    default:
      return "";
  }
}
// The learned preview and the saved procedures (8C). Control names are shown
// as names only.
const tierWords = {
  read: "Only reads",
  1: "Tier 1: clicks and types",
  2: "Tier 2: asks first",
  3: "Tier 3: Windows asks too",
};
// The store is opened only when the person opens the list; a refresh uses
// what is already open, so ordinary requests never touch the store here.
function learnedView(open) {
  if (waylandOnly || process.platform !== "win32")
    return { learned: null, procedures: [] };
  const it = open ? book(() => learned()) : learnedStore;
  if (!it) return { learned: null, procedures: [] };
  const preview = book(() => it.preview());
  const learnedRow = preview && {
    id: preview.id,
    objective: tr("Learned in {app} · {count} steps", {
      app: preview.app,
      count: preview.steps.length,
    }),
    tier: tr(tierWords[preview.tier] ?? tierWords[1]),
    steps: preview.steps.map(
      (step, i) =>
        `${i + 1}. ${tr(step.key, step.vars)}` +
        (step.then ? " " + tr(step.then) : "") +
        (step.ask && !step.last ? " " + tr("It always asks first.") : ""),
    ),
    reason: tr("Type “save this as” and a name to keep it."),
  };
  const procedures = (book(() => it.list()) ?? []).map((p) => ({
    id: p.id,
    objective: p.name,
    reason: [
      tr("{count} steps in {app}", { count: p.steps, app: p.app }),
      tr(tierWords[p.tier] ?? tierWords[1]),
    ].join(" · "),
  }));
  return { learned: learnedRow || null, procedures };
}
// One line of the step editor, numbered.
function editLine(step, i) {
  return (
    `${i + 1}. ${tr(step.key, step.vars)}` +
    (step.then ? " " + tr(step.then) : "")
  );
}
function scheduleView() {
  if (waylandOnly || !scheduler) return { schedules: [], proposal: null };
  const rows = book(() => scheduler.rows()) ?? [];
  const shown = book(() => scheduler.proposal());
  const list = rows.map((row) => ({
    id: row.id,
    objective: scheduleName(row.procedure) + " · " + scheduleWhen(row),
    reason: [
      !row.enabled
        ? tr("Paused")
        : row.next != null &&
          tr("Next: {time}", {
            time: clockText(row.next, {
              weekday: "short",
              hour: "2-digit",
              minute: "2-digit",
            }),
          }),
      scheduleLast(row),
    ]
      .filter(Boolean)
      .join(" · "),
    can: {
      run: !row.running,
      pause: row.enabled,
      resume: !row.enabled,
      remove: true,
    },
  }));
  const proposal = shown && {
    id: shown.id,
    objective: scheduleName(shown.procedure) + " · " + scheduleWhen(shown),
    reason:
      shown.mode === "auto"
        ? tr(
            shown.late === "once"
              ? "It runs by itself and only reads. If the laptop is off then, it runs once later."
              : "It runs by itself and only reads. If the laptop is off then, it is skipped.",
          )
        : tr("It will wait for you to press Run now."),
  };
  return { schedules: list, proposal };
}
function windowFor(file, options) {
  const win = new BrowserWindow({
    frame: false,
    transparent: true,
    resizable: false,
    hasShadow: false,
    show: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      sandbox: true,
      contextIsolation: true,
      backgroundThrottling: false,
    },
    ...options,
  });
  onTop(win);
  everywhere(win);
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.loadFile(path.join(__dirname, file + ".html"));
  return win;
}
// The emergency stop ends everything Aether is doing, from any app:
// queued and running actions (the epoch), the model request, listening,
// screen sharing, any open approval (its signal aborts) and a pointer still
// pinned for a click. Nothing from the cancelled task can act afterwards.
let emergency;
// The working indicator (app/working.js): one window, made while a task runs
// with the bar parked, destroyed when it ends.
let working = null;
// When the stop keys aren't the ones chosen, the bar says so the next time it
// opens, once per start and again only if they change.
let stopWarning = null,
  stopTold = null;
const spell = (value) => labels(value).join(" + ");
// Wayland-only mode registers no global shortcut at all, so it has no stop
// shortcut, and says so like any other start without one.
function stopStatus() {
  if (emergency) return emergency.status();
  return { shortcut: null, chosen: null, state: waylandOnly ? "none" : "off" };
}
function stopSettings() {
  const status = stopStatus();
  return {
    stopShortcut: status.shortcut,
    stopShortcutKeys: labels(status.shortcut),
    stopShortcutChosen: status.chosen || null,
    stopShortcutState: status.state,
  };
}
function stopChanged() {
  const status = stopStatus();
  if (status.state === "saved" || status.state === "off")
    stopWarning = stopTold = null;
  else if (stopTold !== status.state + ":" + status.shortcut)
    stopWarning = status;
  refreshSettings();
}
function tellStop() {
  if (!stopWarning || busy || voice || reviewing() || setup?.active)
    return false;
  const status = stopWarning;
  stopWarning = null;
  stopTold = status.state + ":" + status.shortcut;
  end("notice", stopNotice(status, tr, spell), { problem: false });
  return true;
}
// The stop never takes the keys that open the bar. `taken` may be a list.
function startStop(taken = shortcut) {
  // The stop never takes the push-to-talk keys either.
  const keys = [].concat(taken ?? [], talk?.current ?? []);
  emergency.start(config.stopShortcut, keys.length ? keys : null);
  stopChanged();
}
// The stop is registered first, at once, so there is a stop from the moment
// the app is ready (D8). Finding the bar's keys can take seconds on macOS,
// where each candidate is checked against the system's own shortcuts. Until
// they are known the stop stays off every key the bar may take: its saved
// keys and its standard ones. Once the bar has its keys, the stop is started
// again beside them, which may give it back its own chosen keys. Keys it
// already holds are kept, so it is never without keys in between.
// GNOME and the Wayland-only mode set the bar's shortcut in the desktop,
// where Aether can't read it. There the stop starts at once with its own
// keys, and Wayland-only mode has no stop shortcut.
async function startShortcuts() {
  const ours = !driver.gnome && !waylandOnly;
  if (emergency) startStop(ours ? [config.shortcut, ...barKeys] : shortcut);
  if (ours) {
    shortcut = await hotkey.start(config.shortcut).catch(() => null);
    if (emergency) startStop();
  }
  startTalk();
  presence?.refresh();
}
// Push-to-talk (app/talk.js, VOICE-11 to VOICE-14). The key is registered only
// when the person chose one, and never on the keys that open Aether or stop
// it. A press is one decision (pressed()): start, send, close or nothing.
let talk = null;
const savedTalk = () => {
  const value = config.talkKeys;
  return typeof value === "string" && parseKeys(value) ? value : "";
};
const talkOwners = () => [
  ["open", shortcut],
  ["stop", emergency?.current],
  ["stop", emergency?.chosen],
];
function startTalk() {
  talk ??= new TalkKey(globalShortcut, () => talkPress());
  if (waylandOnly) return;
  talk.start(savedTalk(), talkOwners());
  // Keys another app took are said in Settings (the row turns to a warning).
  if (emergency) startStop();
  refreshSettings();
}
async function changeTalk(value) {
  talk ??= new TalkKey(globalShortcut, () => talkPress());
  if (!value) {
    talk.clear();
    talk.lost = false;
    write({ ...config, talkKeys: "" });
    refreshSettings();
    return { value: "" };
  }
  const result = talk.change(value, talkOwners());
  if (result.error) return { ...result, keys: labels(value) };
  write({ ...config, talkKeys: result.value });
  if (emergency) startStop();
  refreshSettings();
  return result;
}
function talkSettings() {
  const saved = savedTalk();
  return {
    talkKeys: saved,
    talkKeysLabels: labels(saved),
    talkKeysState: !saved ? "off" : talk?.current ? "saved" : "taken",
  };
}
// What a press may do right now. A press never answers a question, approves
// anything or cancels a task: while one is open or running it does nothing.
// The bar's release needs only the saved keys, not the global key: another
// app may hold that.
function talkDecision(fromBar = false) {
  const speech = live?.speech;
  return pressed({
    allowed:
      (fromBar ? !!savedTalk() : !!talk?.current) &&
      !waylandOnly &&
      !meeting.running &&
      config.voice !== false &&
      !!bar &&
      !bar.isDestroyed() &&
      !setup?.active &&
      configured(),
    reviewing: reviewing(),
    listening: voice,
    busy,
    heard: !!(speech?.active || speech?.turns?.size),
  });
}
function talkPress() {
  const decision = talkDecision();
  if (decision === "start") {
    // Its own voice doesn't take the microphone: speech ends first.
    if (speakingNow) silence();
    show({ listen: false });
    ui("listen");
  } else if (decision === "send") talkSend();
  else if (decision === "close") talkClose();
}
// The utterance so far is the request. The microphone closes now, the way it
// does for a typed request; the task runs on without it (VOICE-12).
function talkSend() {
  if (!live?.speech?.finish()) return stop();
  spokenRequest = true;
  if (voice) closeMic();
}
function closeMic() {
  voice = false;
  ui("talk", "done");
}
// A press or release with nothing heard ends the listening, and only that.
// A task paused waiting for the person keeps waiting (VOICE-13).
function talkClose() {
  if (tasks.current?.status !== taskStates.PAUSED) return stop();
  voice = false;
  live?.speech?.reset?.();
  ui("talk", "done");
  presence?.setToolTip("Aether");
  idle();
}
// When the bar gets new keys, the stop is started again beside them. If it
// holds those keys, it steps aside first, so some stop keys always work.
async function changeShortcut(value) {
  if (talk?.current && normalise(value) === normalise(talk.current))
    return { error: "taken", owner: "talk", keys: labels(value) };
  if (emergency && normalise(value) === normalise(emergency.current))
    startStop([value, shortcut]);
  const result = await hotkey.change(value);
  if (result.value) {
    shortcut = result.value;
    write({ ...config, shortcut });
  }
  if (emergency) startStop();
  refreshSettings();
  return result;
}
function emergencyStop() {
  // Before anything else: nobody holds the mouse and keyboard any more, and
  // every key and button Aether held is let go (LEASE-6).
  // That includes freeing the pointer, whatever pinned it.
  inputLease.revoke("emergency");
  quietly(() => meeting.stop("emergency"));
  earlier = [];
  endQuestion();
  autonomy.stop("stop");
  quietly(() => suggestWire?.halt());
  mcpServers?.stop();
  // Then the whole queue (Phase 7A, QUEUE-6): every running, waiting and
  // background task is cancelled, and nothing begins again in this tick.
  // Rows from before a restart lose their checkpoints too.
  const rows = book(() => tasks.queue.filter((task) => task.restored)) ?? [];
  book(() => tasks.cancelAll("Stopped."));
  for (const row of rows) quietly(() => marks().stopped(row.id));
  // A scheduled check that hadn't begun ends as failed; none is retried.
  for (const work of backgroundWork.values()) quietly(() => work.done?.(false));
  backgroundWork.clear();
  setImmediate(() => tasks.reopen());
  const done = perf.start("stop.emergency");
  everyClaude((each) => each.cancel());
  claude.cancelLogin();
  // A device question in progress ends, and its helper with it, and so does
  // the change helper; the last change is forgotten for undo.
  deviceScreen.stop();
  deviceHelper.close();
  deviceChanges.close();
  // A restart or shut down Aether started is cancelled first (final review
  // 1, finding 4), then the helper ends and its plans are forgotten.
  deviceTier2.stop().catch(() => {});
  // A recording ends and keeps nothing (LEARN-6).
  recording.cancel("emergency");
  book(() => learnedStore?.discard());
  book(() => replayWire?.cancel());
  // What the person said before the stop is never joined (SORT-7).
  routing.clear();
  const watched = unsentWatch();
  stop();
  done();
  if (watched) watchStopped();
  else end("note", tr("Stopped."));
}
// Ask only when making a resource decision. No polling, screenshots,
// window names or process list. A failed query leaves the manual setting
// in charge.
let fullScreenAtOpen = false;
function gameInFront() {
  if (process.platform !== "win32") return false;
  try {
    return driver.fullScreen?.() === true;
  } catch {
    return false;
  }
}
function resourceState(fullScreen = gameInFront()) {
  const visible = barOpen();
  return resourcePolicy({
    task: busy || executing !== undefined,
    voice,
    barVisible: visible,
    fullScreen: fullScreen || (fullScreenAtOpen && visible && bar.isFocused()),
    // Gaming mode (DM7) counts as the low-resource setting while it's on.
    lowResource: config.lowResource === true || modeHolds().lowResource,
  });
}
// What the app is doing, for resource samples, and the resource mode after a
// slash ("hidden/idle"). Never the words.
function perfState() {
  return activity() + "/" + resourceState().mode;
}
function activity() {
  if (setup?.window && !setup.window.isDestroyed() && setup.window.isVisible())
    return "setup";
  if (executing !== undefined) return "executing";
  if (busy) return "busy";
  if (voice) return "listening";
  if (bar && !bar.isDestroyed() && !barOpen()) return "hidden";
  return "idle";
}
// With diagnostics on, keep the numbers on this computer only.
function savePerf() {
  if (process.env.AETHER_PERF !== "1") return;
  perf.stopSampling();
  try {
    const folder = path.join(app.getPath("userData"), "diagnostics");
    fs.mkdirSync(folder, { recursive: true, mode: 0o700 });
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    writeAtomic(
      path.join(folder, "perf-" + stamp + ".json"),
      JSON.stringify({ version: app.getVersion(), ...perf.report() }, null, 1),
    );
  } catch {
    // Diagnostics never stop the app from quitting.
  }
}
// One stop of many while quitting. One that throws must not keep the rest,
// or the release of the global shortcuts, from running.
function quietly(fn) {
  try {
    fn();
  } catch {
    // The process is ending; there is no one to tell.
  }
}
function cleanup() {
  quietly(() => inputLease.revoke("quit"));
  quietly(() => meeting.close());
  quietly(() => numbers.clear());
  quietly(() => guard.reset());
  quietly(() => working?.close());
  quietly(() => behind?.leave("quit"));
  epoch++;
  // A share that is still being answered gets nothing, and the bar lets go
  // of the screen if it is still there.
  quietly(() => sharing.end());
  quietly(() => ui("release"));
  quietly(() => disarm());
  quietly(() => stopActiveWatch?.());
  stopActiveWatch = null;
  quietly(() => stopFullScreenWatch?.());
  stopFullScreenWatch = null;
  clearTimeout(idleTimer);
  clearTimeout(escapeTimer);
  clearTimeout(backTimer);
  clearTimeout(clearMarks);
  quietly(() => updates.close());
  quietly(() => driver.close?.());
  quietly(() => closeLabelWorker());
  quietly(() => live?.close());
  live = null;
  quietly(() => auth?.close());
  auth = null;
  quietly(() => whisper?.close());
  quietly(() => onDevice?.close());
  quietly(() => setup?.close());
  quietly(() => settingsWindow.close({ quitting: true }));
}
// Carry the SkyFall folder over to Aether's (D23, app/migrate.js) before
// Electron opens it. If the copy can't be finished, this run uses the
// SkyFall folder as it is and the next start tries again.
if (!relaunch)
  quietly(() => {
    const carried = migrateUserData({ app });
    if (carried.use) app.setPath("userData", carried.use);
  });
if (relaunch) {
  app.relaunch({
    // An AppImage unmounts its own executable when it exits.
    execPath: process.env.APPIMAGE || process.execPath,
    args: [...process.argv.slice(1), "--ozone-platform=x11"],
  });
  app.exit();
} else if (
  !app.requestSingleInstanceLock({ waylandOnly }) ||
  process.argv.includes("--stop")
)
  app.quit();
else
  app.whenReady().then(() => {
    // Read the Start menu soon after start-up, so "open <any app>" works.
    setTimeout(() => quietly(() => loadStartApps()), 3000).unref?.();
    // A crash or an exit lets go of held keys and buttons too (LEASE-5). The
    // monitor leaves Electron's own handling of the error as it was.
    process.on("uncaughtExceptionMonitor", () =>
      quietly(() => inputLease.revoke("crash")),
    );
    process.on("exit", () => quietly(() => inputLease.revoke("exit")));
    // A spare Claude process (D18) ends with it.
    const dropSpares = () =>
      quietly(() => everyClaude((each) => each.dropSpare()));
    process.on("uncaughtExceptionMonitor", dropSpares);
    process.on("exit", dropSpares);
    // Every MCP server the person added ends too (Phase 6, MCP-12).
    process.on("uncaughtExceptionMonitor", () =>
      quietly(() => mcpServers?.stop()),
    );
    process.on("exit", () => quietly(() => mcpServers?.stop()));
    // A task that was running when Aether stopped is now paused with
    // "Aether restarted" (P4b). Nothing is carried on: the bar offers it.
    quietly(() => {
      marks().recover();
      restartNotice = marks().latest().ok;
      // Tasks that were waiting or running come back to the task list as
      // paused (Phase 7A). None of them starts: they hold no words.
      tasks.restore(marks().waiting());
    });
    // Milliseconds since the process started.
    perf.record("startup.ready", perf.now());
    // Resource sampling is for diagnostics only: AETHER_PERF=1.
    if (process.env.AETHER_PERF === "1")
      perf.startSampling(() => readMetrics(app), { label: perfState });
    startedAtLogin = login.launchedAtLogin();
    startSchedules();
    guardMeeting();
    // A mode still on from before Aether stopped is offered for leaving.
    if (process.platform === "win32")
      setTimeout(
        () =>
          void modes()
            .offerLeave()
            .then((left) => left?.text && end("note", left.text))
            .catch(() => {}),
        5000,
      );
    configPath = path.join(app.getPath("userData"), "preferences.json");
    if (driver.gnome) {
      const file = path.join(app.getPath("userData"), "gnome-session");
      driver.portal.token = {
        load: () => {
          try {
            return fs.readFileSync(file, "utf8");
          } catch {
            return null;
          }
        },
        save: (token) => fs.writeFileSync(file, token, { mode: 0o600 }),
      };
      // GNOME has its own stop button. Stop listening too, not just sharing.
      driver.portal.ended = (message) => {
        if (busy || voice) stop(message);
      };
    }
    {
      // A damaged file is kept aside, so saving a setting can't erase it.
      const { value: saved, error, kept } = readJson(configPath);
      if (saved && typeof saved === "object") {
        config = waylandOnly ? {} : fromFile(saved);
      } else if (error)
        console.warn(
          "Could not read preferences. Using defaults." +
            (kept ? " The old file was kept as " + path.basename(kept) : ""),
        );
    }
    // Someone chose Disconnect before. Aether keeps not using Claude.
    if (config.claudeDisconnected === true)
      everyClaude((each) => each.disconnect());
    packagedWhisper();
    // The pause after a sentence: the person's `speechPause`, else 0.9 s.
    useSpeechPause(() => config.speechPause);
    useConnectorFolder(path.join(app.getPath("userData"), "connector"));
    // Voice works with every model here. Keep the choice of anyone who made one.
    if (whisper) config = { localVoice: true, ...config };
    session.defaultSession.setDisplayMediaRequestHandler(answerCapture);
    // GNOME forgets skipTaskbar when a window hides, then announces that it
    // “is ready” each time it returns. A toolbar never gets that notification.
    const type = driver.gnome ? { type: "toolbar" } : {};
    overlay = windowFor("overlay", {
      focusable: false,
      ...(mac ? { type: "panel" } : type),
      ...primary().bounds,
    });
    overlay.setIgnoreMouseEvents(true);
    if (process.platform === "win32")
      unseen = new Unseen({
        win: overlay,
        needed: () => !leftOut(overlay),
        showing: () => pointing,
      });
    bar = windowFor("bar", {
      ...compact,
      ...(mac ? { type: "panel" } : type),
    });
    bar.webContents.once("did-finish-load", () =>
      perf.record("startup.barLoaded", perf.now()),
    );
    toBar = mail(bar.webContents);
    // After mail() has sent what waited for the first load.
    bar.webContents.on("did-finish-load", barLoaded);
    visibility = new Visibility(bar);
    if (!waylandOnly) {
      working = new Working({
        create: (options) =>
          windowFor("working", {
            ...options,
            ...(mac ? { type: "panel" } : type),
            webPreferences: {
              preload: path.join(__dirname, "working-preload.js"),
              sandbox: true,
              contextIsolation: true,
              backgroundThrottling: false,
            },
          }),
        screen,
        barBounds: () => bar.getBounds(),
        tr,
        // The key that stops Aether now, and only a registered one (WORK-2).
        // The chat in front can keep Esc for itself (CHAT-7).
        keys: () => {
          if (globalShortcut.isRegistered("Escape") && !chat.keepsEsc())
            return "Esc";
          const keys = stopStatus().shortcut;
          return keys ? spell(keys) : null;
        },
        leftOut,
        clicks: process.platform === "win32",
      });
      working.bar(bar.isVisible());
      bar.on("show", () => working.bar(true));
      bar.on("hide", () => working.bar(false));
    }
    if (waylandOnly)
      bar.on("blur", () => {
        previous = undefined;
      });
    if (process.platform === "win32")
      bar.on("blur", () => {
        fullScreenAtOpen = false;
        orb?.settle();
      });
    // Another display can have another scale, and the shape is in its pixels.
    if (process.platform === "win32") bar.on("moved", reshape);
    bar.on("focus", () => {
      if (orb) orb.closing = false;
      barFocused();
    });
    bar.webContents.on("before-input-event", (_, input) => barTyped(input));
    placeBar();
    if (process.platform === "win32") watchPrevious();
    if (process.platform === "win32" && !waylandOnly) {
      orb = makeOrb();
      bar.hookWindowMessage(0x21, orbPressed); // WM_MOUSEACTIVATE
      quietly(() => {
        stopFullScreenWatch = driver.watchFullScreen?.(bar, fullScreenTold);
      });
      // Without it the bar stays solid.
      try {
        behind = makeBehind();
        protectBar();
      } catch {
        perf.record("glass.failed", 1);
      }
    }
    if (!waylandOnly) {
      onDevice = new OnDevice({
        programs: packagedPrograms("llama"),
        folder: path.join(app.getPath("userData"), "models"),
        changed: (state) => setup?.send("onDevice", state),
      });
      ownOnDevice(onDevice);
      setup = new Setup({
        permissions: permissionState,
        transcribe: (audio, signal) => transcribe(audio, fetch, signal, tr),
        isScroll: (text) => shortcuts.match(text)?.action === "scroll",
        stopListening: () => {
          ui("reset");
          bar.hide();
        },
        showBar: show,
        // Left halfway or finished: at rest again, once Aether can be used.
        closed: () => config.onboarded && quietly(() => orb?.begin()),
        remember,
      });
    }
    hotkey = new Hotkey(globalShortcut, toggleBar);
    // The emergency stop is registered for the whole session, not only while
    // something runs, so it works the same every time.
    if (!waylandOnly)
      emergency = new EmergencyStop(globalShortcut, emergencyStop);
    // Wayland-only mode has none. The bar says so the first time it opens.
    else stopChanged();
    startShortcuts();
    presence = new Presence({ state: presenceState, choose, open: show, tr });
    applyPresence();
    // Not earlier: the saved settings say whether offers are on (PROACT-1).
    if (process.platform === "win32" && !waylandOnly) quietly(startOffers);
    if (!waylandOnly) updates.schedule(config.automaticUpdates);
    // Learn whether Claude is ready once start-up is over, but only for
    // someone who chose Claude or connected it before. Everyone else is
    // asked when they open the AI settings or choose Claude.
    // Not with the low-resource setting on: Settings asks when it opens.
    if (!waylandOnly && claudeWanted() && resourceState().proactiveChecks)
      setTimeout(() => checkClaude().catch(() => {}), 3000).unref();
    // macOS activates the app on its first launch. That must not reveal a
    // login start; a later Dock click still opens the bar.
    app.on("activate", (_, visible) => {
      if (setup?.active) return visible ? undefined : setup.returnToWindow();
      if (!startedAtLogin || barReady) open();
    });
    app.on("second-instance", (_, argv, _cwd, data) =>
      secondInstance(argv, data),
    );
    screen.on("display-metrics-changed", displayChanged);
    screen.on("display-removed", displayChanged);
    // A Settings window left on a display that went away comes back.
    screen.on("display-removed", () => settingsWindow.fit());
    screen.on("display-metrics-changed", () => settingsWindow.fit());
    screen.on("display-added", displayAdded);
    // A login launch waits as the orb, without the keyboard (HOME-4), or in the
    // tray where there is no orb. The shortcut and tray menu still work.
    bar.once("ready-to-show", () => {
      barReady = true;
      if (startedAtLogin) return config.onboarded ? orb?.begin() : undefined;
      if (!waylandOnly && !config.onboarded)
        return setup.open(config.setupStep || "welcome");
      if (process.argv.includes("--settings") && !waylandOnly) {
        orb?.begin();
        return choose("settings");
      }
      // Starting Aether shows the bar and doesn't listen (VOICE-3).
      visibility.showOnReady(() => show({ listen: false }), voice);
    });
    bar.on("closed", () => {
      cleanup();
      app.quit();
    });
  });
function displayChanged(_, display, metrics) {
  if (bar.isDestroyed()) return;
  if (onlyRoom(metrics)) return position();
  if (busy || reviewing() || numbers.active || numberedEpoch === epoch)
    stop(tr("Display changed. Ask again."));
  position();
}
// A new display moves nothing on the primary one. It changes the arrangement
// a task's target was chosen in, so that task stops (multiDisplay).
function displayAdded(...event) {
  if (waylandOnly || aim || unsentWatch()) displayChanged(...event);
}
// Quitting closes Settings without waiting for its page, and silences
// speech first (SPEAK-4).
app.on("before-quit", () => {
  if (saying || speakingNow) quietly(() => ui("cancel"));
  quietly(() => settingsWindow.close({ quitting: true }));
  quietly(() => chat.close({ quitting: true }));
  quietly(() => meeting.close());
});
app.on("will-quit", () => {
  // Every helper's stop is called here, in this tick: the process may end
  // before any promise settles.
  // closeAll() never throws. Each stop after it is on its own, and the
  // global shortcuts are let go of whatever happens.
  quietly(() => inputLease.revoke("quit"));
  quietly(() => scheduler?.stop());
  quietly(() => suggestWire?.stop());
  // The Device sheet reads no more facts (DM4).
  quietly(() => deviceScreen.stop());
  resources.closeAll();
  try {
    quietly(() => emergency?.close());
    quietly(() => everyClaude((each) => each.close()));
    quietly(() => savePerf());
    cleanup();
  } finally {
    globalShortcut.unregisterAll();
  }
});
