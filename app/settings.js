// Both settings hosts use the same controls, validation and save behavior.
const separateSettings = document.body.classList.contains("settings-window");
let page = "";
const here = () =>
  tr(
    prefs.platform === "darwin"
      ? "this Mac"
      : prefs.platform === "win32"
        ? "this PC"
        : "this computer",
  );
const set = async (name, value) =>
  applyPrefs(await sky.invoke("set", name, value));
// Run something from a page and show its problem there, not over it.
const attempt = (fn) => async (value) => {
  $("settings").querySelector(".problem")?.remove();
  try {
    await fn(value);
  } catch (error) {
    const text = tr(reason(error));
    $("settings").append(h("p.problem", { role: "alert" }, text));
    throw error;
  }
};
const quietly = (fn) => (value) => attempt(fn)(value).catch(() => {});
const languageName = (id) => {
  const entry = prefs.languages.find((l) => l.id === id);
  return entry?.native || entry?.label || tr("Automatic");
};
const askNames = {
  matters: "Moving, sending, buying, deleting",
  all: "Every click and keystroke",
  never: "Never asks",
};
function accessRows() {
  const { input, screen, mic } = prefs.permissions;
  const fix = (action) => () =>
    prefs.platform === "darwin" && action !== "mic"
      ? sky.invoke("openSetup", "access").catch(fail)
      : sky.invoke("permissions", action).then(watchAccess, fail);
  const rows = [];
  const add = (title, detail, state, action) => {
    const off = ["allow", "settings", "help", "restricted"].includes(state);
    rows.push({
      off,
      node: off
        ? h(
            "button.ln",
            { onclick: fix(action), disabled: state === "restricted" },
            h("span.st.no"),
            words(
              title,
              state === "restricted"
                ? tr("Turned off by whoever manages this computer")
                : detail,
            ),
            h(
              "span.r",
              null,
              h(
                "span.btn.sec.sm",
                null,
                tr(state === "help" ? "Help" : "Turn on"),
              ),
            ),
          )
        : row(title, detail, tr("On"), "ok"),
    });
  };
  if (prefs.voice) add(tr("Microphone"), tr("To hear you"), mic, "mic");
  if (prefs.platform === "win32") return rows;
  const action = prefs.platform === "linux" ? "help" : "input";
  add(
    tr("Click and type"),
    tr("Only when you ask for something"),
    input,
    action,
  );
  add(
    tr("See your screen"),
    tr("To find the right button"),
    screen,
    prefs.platform === "linux" ? "help" : "screen",
  );
  return rows;
}
// Access changes in System Settings. Notice when people come back.
async function watchAccess() {
  applyPrefs(await sky.invoke("settings"));
}
window.addEventListener("focus", () => {
  if (page === "access" || page === "main") watchAccess().catch(() => {});
});

function aiLine() {
  if (!prefs.configured) return tr("Not set up yet");
  const name = modelName(prefs.model);
  return tr(serviceName(prefs.provider)) + (name ? ", " + name : "");
}
// Claude through Claude Code: what its last check said, in plain words.
// Settings never shows a message from Claude Code itself.
const claudeStates = {
  ready: ["Connected", "Through Claude Code on {computer}", "ok"],
  notSignedIn: ["Not signed in", "Sign in to Claude Code to use your plan"],
  notInstalled: ["Not installed", "Claude Code isn’t on {computer} yet"],
  otherSignIn: [
    "Signed in another way",
    "Aether only uses your Claude subscription sign-in",
  ],
  limitReached: ["Limit reached", "It comes back when your plan resets"],
  disconnected: ["Not connected", "Aether isn’t using Claude"],
  unavailable: ["Can’t tell", "Claude Code didn’t give a clear answer"],
};
const claudeState = () => claudeStates[prefs.claude] || ["Checking…", ""];
const checkClaude = () => sky.invoke("intelligence").catch(() => {});
// Claude becomes the AI only once Claude Code is ready. main.js refuses
// otherwise, so the AI that works stays.
async function chooseClaude() {
  await connect("claude", "");
  go("ai");
}
// choosing: the page for picking Claude, before it is the AI. A ready
// Claude can be chosen there, and Connect or Check again choose it as soon
// as it is ready.
function claudeRows({ choosing = false } = {}) {
  const state = prefs.claude;
  const ready = (result) =>
    choosing && result?.state === "ready" ? chooseClaude() : undefined;
  const [label, detail, ok] = claudeState();
  const rows = [
    row(
      "Claude Code",
      detail && tr(detail, { computer: here() }),
      tr(label),
      ok || (claudeStates[state] ? "no" : ""),
    ),
  ];
  const buttons = [];
  if (state === "notSignedIn" || state === "disconnected") {
    // Shown only while the sign-in waits. It ends `claude auth login`.
    const cancel = btn(
      "sec.sm",
      tr("Cancel"),
      quietly(() => sky.invoke("cancelClaudeLogin")),
      { hidden: true },
    );
    const connect = btn(
      "pri",
      tr("Connect Claude"),
      quietly(async () => {
        connect.disabled = true;
        connect.textContent = tr("Waiting for sign-in…");
        cancel.hidden = false;
        try {
          ready(await sky.invoke("connectClaude"));
        } finally {
          connect.disabled = false;
          connect.textContent = tr("Connect Claude");
          cancel.hidden = true;
        }
      }),
    );
    buttons.push(connect, cancel);
  }
  if (state === "notInstalled" && prefs.claudeInstall)
    rows.push(
      opens(tr("Install Claude Code"), tr("Opens the official page"), () =>
        sky.invoke("openLink", prefs.claudeInstall).catch(fail),
      ),
    );
  if (
    ["notInstalled", "otherSignIn", "unavailable"].includes(state) ||
    (choosing && ["limitReached", ""].includes(state || ""))
  )
    buttons.push(
      btn(
        "sec",
        tr("Check again"),
        quietly(async () => ready(await sky.invoke("intelligence"))),
      ),
    );
  if (choosing && state === "ready")
    buttons.push(btn("pri", tr("Use Claude"), quietly(chooseClaude)));
  if (!choosing && ["ready", "limitReached", "otherSignIn"].includes(state))
    buttons.push(
      btn(
        "sec",
        tr("Disconnect"),
        quietly(() => sky.invoke("disconnectClaude")),
      ),
    );
  if (state === "notSignedIn")
    rows.push(
      tip(
        tr(
          "Claude Code signs you in on its own page in your browser. Aether never sees your password.",
        ),
      ),
    );
  if (buttons.length) rows.push(two(...buttons));
  if (choosing)
    rows.push(
      tip(tr("Your current AI stays connected until the new one works.")),
    );
  return rows;
}
function aiStatus() {
  const id = prefs.provider;
  if (id === "chatgpt") return tr("Signed in");
  if (id === "claude") return tr(claudeState()[0]);
  if (["here", "ollama", "studio", "minicpm"].includes(id))
    return tr("On {computer}", { computer: here() });
  const saved = prefs.credentials[id];
  if (id === "custom") return prefs.customBaseUrl;
  return saved?.env
    ? tr("Key from {variable}", { variable: saved.env })
    : tr("Key saved on {computer}", { computer: here() });
}
// Where the sound goes. Only ChatGPT works both ways without a live
// conversation, so only there it's a choice.
function hearing() {
  const computer = { computer: here() };
  if (prefs.provider !== "chatgpt")
    return tip(
      prefs.hears === "ai"
        ? tr("{service} hears you directly while you talk.", {
            service: tr(serviceName(prefs.provider)),
          })
        : tr(
            "Speech is turned into text on {computer}. The sound is never saved or sent.",
            computer,
          ),
    );
  return (
    prefs.voice &&
    toggles(
      tr("Turn speech into text on {computer}", computer),
      tr(
        prefs.hears === "here"
          ? "The sound is never saved or sent"
          : "Off. ChatGPT hears you directly.",
      ),
      prefs.hears === "here",
      attempt((on) => set("localVoice", on)),
    )
  );
}
const connect = (connection, model) =>
  sky.invoke("connect", { connection, model }).then(applyPrefs);

// Identify the destination even when a model or permission changes the rows.
const section = (name, title, detail, props) =>
  opens(title, detail, () => go(name), { ...props, "data-page": name });

// Voice, speech to text on this computer (PRODUCT, Voice): word hints, the
// model, the pause after a sentence and "read it back". They apply only when
// speech becomes text here, so with a live conversation one line says so.
const pauseMin = 500,
  pauseMax = 900,
  pauseStep = 20;
const maxWords = 50;
// The same rule as app/whisper.js; main checks again before anything is saved.
const wordPattern = /^[\p{L}\p{N}][\p{L}\p{N} .'&+-]{0,39}$/u;
const secondsText = (ms) =>
  tr("{seconds} seconds", { seconds: String(ms / 1000) });
function speechRows() {
  if (!prefs.voice) return [];
  if (prefs.hears === "ai")
    return [
      tip(
        tr(
          "{service} hears you directly, so word hints, the speech model, the pause and reading it back don’t apply.",
          { service: tr(serviceName(prefs.provider)) },
        ),
      ),
    ];
  const count = prefs.speechWords.length;
  return [
    section(
      "speechwords",
      tr("Word hints"),
      count ? tr("{count} words", { count }) : tr("None"),
    ),
    section(
      "speechmodel",
      tr("Speech model"),
      tr(prefs.speechModel === "base" ? "Base" : prefs.speechModel),
    ),
    section(
      "speechpause",
      tr("Pause before sending"),
      secondsText(prefs.speechPause),
    ),
    toggles(
      tr("Read it back before sending"),
      tr(
        "Shows what Aether heard so you can fix it. Nothing is sent until you press Send.",
      ),
      prefs.readBack,
      attempt((on) => set("readBack", on)),
    ),
  ];
}
// Draw the open page again after a change on a page that keeps its field.
function redraw(name) {
  if (page !== name) return;
  const top = $("settings").scrollTop;
  const [title, back] = titles[name];
  draw1(title, back, pages[name]());
  $("settings").scrollTop = top;
}
const problem = (text) => {
  $("settings").querySelector(".problem")?.remove();
  $("settings").append(h("p.problem", { role: "alert" }, text));
};
// The voices Windows has on this computer. Only local ones are listed, so
// nothing said here can reach a cloud voice.
const windowsVoices = () =>
  (globalThis.speechSynthesis?.getVoices?.() || []).filter(
    (voice) => voice.localService === true,
  );
// Only cancel the test sentence owned by this page. A spoken answer in
// the bar has its own lifetime and its own Stop handling.
let voiceTest;
function stopVoiceTest() {
  if (!voiceTest) return;
  voiceTest = undefined;
  if (typeof speaker === "undefined" || !speaker.speaking)
    globalThis.speechSynthesis?.cancel();
}
window.addEventListener("pagehide", stopVoiceTest);
window.addEventListener("blur", stopVoiceTest);

// The Windows voice that speaks (Phase 3D): the choice, a Test button that says
// one fixed sentence, and which languages have no voice on this computer.
function speakingVoice() {
  const voices = windowsVoices();
  const note = tip("");
  note.hidden = true;
  const test = btn("sec", tr("Test voice"), () => {
    const text = tr("This is how Aether sounds.");
    const pick = speak.voiceFor(windowsVoices(), {
      text,
      name: prefs.speechVoice || "",
      setting: prefs.language,
      lang: prefs.locale || navigator.language,
    });
    stopVoiceTest();
    if (typeof speaker !== "undefined" && speaker.speaking) return;
    note.hidden = !!pick;
    note.className = "tip warn";
    if (!pick) {
      note.textContent = tr(
        "No voice on this computer can say this. Add one in Windows Settings under Time & language.",
      );
      return;
    }
    const said = new SpeechSynthesisUtterance(text);
    said.voice = pick;
    said.lang = pick.lang;
    voiceTest = said;
    said.onend = said.onerror = () => {
      if (voiceTest === said) voiceTest = undefined;
    };
    globalThis.speechSynthesis.speak(said);
  });
  const missing = speak.missingVoices(voices, ["hi", "en", "ko", "zh"]);
  const want = (prefs.language || "auto").split("-")[0];
  const lacking = voices.length
    ? ["hi", "ko", "zh"].filter(
        (code) => missing.includes(code) && (code === want || want === "auto"),
      )
    : [];
  return [
    choices(
      tr("Voice that speaks"),
      [
        {
          value: "",
          title: tr("Automatic"),
          detail: tr("Windows, on this computer"),
        },
        ...voices.map((voice) => ({
          value: voice.name,
          title: voice.name,
          detail: voice.lang,
        })),
      ],
      voices.some((voice) => voice.name === prefs.speechVoice)
        ? prefs.speechVoice
        : "",
      attempt((name) => set("speechVoice", name)),
    ),
    !voices.length &&
      tip(
        tr(
          "Windows lists no voice on this computer yet. Replies stay on screen.",
        ),
        "warn",
      ),
    lacking.includes("hi") &&
      tip(
        tr(
          "No Hindi voice is installed, so Hindi replies stay on screen. Add Hindi with speech in Windows Settings under Time & language.",
        ),
        "warn",
      ),
    lacking.some((code) => code !== "hi") &&
      tip(
        tr(
          "Some languages have no voice on this computer, so those replies stay on screen. Add one in Windows Settings under Time & language.",
        ),
        "warn",
      ),
    two(test),
    note,
  ];
}
// Windows may list its voices after this page opened: draw the row again.
globalThis.speechSynthesis?.addEventListener?.("voiceschanged", () => {
  if (page !== "voice" || recording) return;
  const top = $("settings").scrollTop;
  const [title, back] = titles.voice || [];
  draw1(title, back, pages.voice());
  $("settings").scrollTop = top;
});

// The Set up page asks main for its rows each time it opens (app/setup-items.js)
// and again while a download runs. Every word and link comes from main's fixed
// list; the page only draws them and reports which button was pressed.
const setupView = {
  rows: null,
  note: "",
  timer: 0,
  servers: null,
  serverNote: "",
};
const setupGroups = {
  accounts: "Claude and ChatGPT",
  voice: "Voice",
  local: "On this PC",
  windows: "Windows",
  laptop: "On the laptop",
};
const setupStates = {
  done: "Done",
  unavailable: "Not available yet",
  optional: "Optional",
};
const setupGb = (bytes) => (bytes / 1e9).toFixed(1) + " GB";
function redrawSetup() {
  if (page !== "setup") return;
  const top = $("settings").scrollTop;
  const [title, back] = titles.setup;
  draw1(title, back, pages.setup());
  $("settings").scrollTop = top;
}
// The tool servers the person added (Phase 6, K6, PRODUCT.md MCP-11), from
// main's own list. A row turns its server off or on, or removes it, which
// asks in the approval window first. Adding is only from the bar's typed
// words, so nothing on this page can add a server or mark a tool.
const hasServers = () => separateSettings && typeof sky.mcp === "function";
async function serverAct(act, name) {
  try {
    setupView.servers = await sky.mcp(act, name);
    setupView.serverNote = "";
  } catch {
    if (act === "list") setupView.servers = null;
    setupView.serverNote =
      act === "list"
        ? tr("Couldn’t read the tool servers.")
        : tr("Aether couldn’t change that.");
  }
  redrawSetup();
}
function serverRows() {
  if (!hasServers()) return [];
  const list = setupView.servers;
  const out = [tip(tr("Tool servers"))];
  if (setupView.serverNote) out.push(tip(setupView.serverNote, "warn"));
  if (!list) return setupView.serverNote ? out : [...out, tip(tr("Looking…"))];
  if (!list.length)
    out.push(
      tip(
        tr(
          "None yet. To add one, type add mcp server, a name and the program in the bar.",
        ),
      ),
    );
  for (const server of list)
    out.push(
      row(
        server.name,
        server.enabled
          ? tr("{program} · {count} tools", {
              program: server.program,
              count: server.tools,
            })
          : tr("{program} · off", { program: server.program }),
        two(
          btn(
            "sec.sm",
            server.enabled ? tr("Turn off") : tr("Turn on"),
            () => serverAct(server.enabled ? "off" : "on", server.name),
            { "data-server": server.name },
          ),
          btn("sec.sm", tr("Remove"), () => serverAct("remove", server.name)),
        ),
        server.enabled ? "ok" : "",
      ),
    );
  if (list.length)
    out.push(
      tip(
        tr(
          "Each tool asks before it runs. What it answers is only shown to you and never changes what Aether may do.",
        ),
      ),
    );
  return out;
}
async function loadSetup() {
  clearTimeout(setupView.timer);
  if (hasServers()) serverAct("list");
  try {
    setupView.rows = await sky.invoke("setupItems", "list");
    setupView.note = "";
  } catch {
    setupView.rows = null;
    setupView.note = tr("Couldn’t read the setup items.");
  }
  redrawSetup();
  if (setupView.rows?.some((r) => ["getting", "checking"].includes(r.state)))
    setupView.timer = setTimeout(() => page === "setup" && loadSetup(), 1000);
}
async function setupAct(act, id) {
  try {
    setupView.rows = await sky.invoke("setupItems", act, id);
    setupView.note = "";
  } catch (error) {
    setupView.note = tr(reason(error));
  }
  redrawSetup();
  if (setupView.rows?.some((r) => ["getting", "checking"].includes(r.state)))
    setupView.timer = setTimeout(() => page === "setup" && loadSetup(), 1000);
}
function setupButton(item) {
  const press = (fn) => () => fn().catch(fail);
  if (item.action === "download")
    return btn(
      "sec.sm",
      item.state === "failed"
        ? tr("Try again")
        : item.state === "cancelled"
          ? tr("Carry on")
          : tr("Download {size}", { size: setupGb(item.size) }),
      () => setupAct("download", item.id),
    );
  if (item.action === "cancel")
    return btn("sec.sm", tr("Cancel"), () => setupAct("cancel", item.id));
  if (item.link)
    return btn("sec.sm", tr("Open page"), () => setupAct("open", item.link));
  const run = {
    claudeInstall: () =>
      prefs.claudeInstall && sky.invoke("openLink", prefs.claudeInstall),
    chatgptSetup: () => sky.invoke("openSetup", "chatgpt"),
    microphone: () => sky.invoke("permissions", "mic"),
    page: async () => go(item.id === "hints" ? "speechwords" : "claude"),
  }[item.action];
  if (!run || (item.action === "claudeInstall" && !prefs.claudeInstall)) return;
  return btn(
    "sec.sm",
    tr(item.action === "chatgptSetup" ? "Sign in" : "Open"),
    press(async () => run()),
  );
}
function setupRow(item) {
  const label =
    item.state === "getting"
      ? tr("Downloading {done} of {size}", {
          done: setupGb(item.done || 0),
          size: setupGb(item.size),
        })
      : tr(item.detail);
  const right = setupButton(item) || tr(setupStates[item.state] || "");
  return [
    row(
      tr(item.title),
      label,
      right,
      item.state === "done"
        ? "ok"
        : item.state === "missing" || item.state === "failed"
          ? "no"
          : "",
    ),
    item.state === "getting" &&
      h(
        ".prog",
        {
          role: "progressbar",
          "aria-valuenow": Math.round(((item.done || 0) / item.size) * 100),
        },
        h("i", {
          style: `width:${Math.round(((item.done || 0) / item.size) * 100)}%`,
        }),
      ),
  ];
}

// The Stored data pages ask main for what is kept each time they open, and
// again after a delete or an export. They never hold a stored value of their
// own and can't write one (app/stored-data.js).
const storedView = { summary: null, list: null, note: "", warn: false };
const storedAvailable = () =>
  separateSettings && typeof sky.store === "function";
const unreadable = () =>
  Object.assign(storedView, {
    note: tr("Couldn’t read what Aether keeps."),
    warn: true,
  });
const storedNote = () =>
  storedView.note && tip(storedView.note, storedView.warn ? "warn" : "");
function redrawStored() {
  if (page !== "data" && page !== "datalist") return;
  const [title, back] = titles[page];
  draw1(title, back, pages[page]());
}
async function loadStored() {
  try {
    const summary = await sky.store("summary");
    storedView.summary = summary?.ok ? summary : null;
    if (page === "datalist" && storedView.list) {
      const list = await sky.store("list", storedView.list.name);
      storedView.list = list?.ok ? list : null;
    }
    if (!storedView.summary) unreadable();
  } catch {
    storedView.summary = null;
    unreadable();
  }
  redrawStored();
}
async function openStored(name) {
  Object.assign(storedView, { list: null, note: "", warn: false });
  go("datalist");
  try {
    const list = await sky.store("list", name);
    storedView.list = list?.ok ? list : null;
    if (!storedView.list) unreadable();
  } catch {
    unreadable();
  }
  redrawStored();
}
// Delete, delete all or export. Main asks in the approval window and says
// what happened; the page shows that and reads the counts again.
let storedBusy = false;
async function storedAct(act, name, id) {
  if (storedBusy) return;
  storedBusy = true;
  try {
    const result = await sky.store(act, name, id);
    Object.assign(storedView, {
      note: result?.text || tr("Nothing changed."),
      warn:
        !result?.ok && !["kept", "cancelled", "empty"].includes(result?.reason),
    });
  } catch {
    Object.assign(storedView, { note: tr("Nothing changed."), warn: true });
  } finally {
    storedBusy = false;
  }
  await loadStored();
}

// The Skills pages (Phase 6, app/skills/wiring.js) ask main each time they
// open and after every act. Adding opens Windows's folder picker in main, so
// the page never names or learns a path; add, update, a changed skill turned
// on and remove ask in the approval window.
const skillView = { rows: null, open: null, note: "", warn: false };
const skillsAvailable = () =>
  separateSettings && typeof sky.skills === "function";
const skillNote = () =>
  skillView.note && tip(skillView.note, skillView.warn ? "warn" : "");
const skillStates = {
  on: "On",
  off: "Off",
  changed: "Changed since you approved it, off",
  gone: "Aether’s copy is missing",
  unusable: "Needs a tool Aether doesn’t have",
};
function redrawSkills() {
  if (page !== "skills" && page !== "skill") return;
  const [title, back] = titles[page];
  draw1(title, back, pages[page]());
}
async function loadSkills() {
  try {
    const list = await sky.skills("list");
    skillView.rows = list?.ok ? list.rows : null;
    if (page === "skill" && skillView.open) {
      const view = await sky.skills("view", skillView.open.id);
      skillView.open = view?.ok ? view : null;
    }
  } catch {
    skillView.rows = null;
  }
  if (!skillView.rows)
    Object.assign(skillView, {
      note: tr("Couldn’t read your skills."),
      warn: true,
    });
  redrawSkills();
}
async function openSkill(id) {
  Object.assign(skillView, { open: { id }, note: "", warn: false });
  go("skill");
}
let skillBusy = false;
async function skillAct(act, id) {
  if (skillBusy) return;
  skillBusy = true;
  try {
    const result = await sky.skills(act, id);
    Object.assign(skillView, {
      note: result?.text || "",
      warn:
        !result?.ok &&
        !["kept", "cancelled", undefined].includes(result?.reason),
    });
    if (act === "remove" && result?.ok) {
      skillView.open = null;
      skillBusy = false;
      return go("skills");
    }
  } catch {
    Object.assign(skillView, { note: tr("Nothing changed."), warn: true });
  } finally {
    skillBusy = false;
  }
  await loadSkills();
}

// My notes (M2, app/notes.js): a plain list the person writes and Claude
// refers to. The page asks main each time it opens and after every act; it
// adds, changes, marks private and turns notes on or off on the notes
// channel. Remove, Delete all and Export use the Stored data channel, which
// asks in the approval window first and picks the file in Windows's own
// save dialog.
const noteView = { rows: null, on: true, open: null, note: "", warn: false };
const notesAvailable = () =>
  separateSettings && typeof sky.notes === "function";
const noteTip = () =>
  noteView.note && tip(noteView.note, noteView.warn ? "warn" : "");
const maxNotes = 200;
function redrawNotes() {
  if (page !== "notes" && page !== "note") return;
  const [title, back] = titles[page];
  draw1(title, back, pages[page]());
}
async function loadNotes() {
  try {
    const list = await sky.notes("list");
    noteView.rows = list?.ok ? list.rows : null;
    if (list?.ok) noteView.on = list.on !== false;
  } catch {
    noteView.rows = null;
  }
  if (!noteView.rows)
    Object.assign(noteView, {
      note: tr("Couldn’t read your notes."),
      warn: true,
    });
  if (page === "note" && noteView.open)
    noteView.open =
      noteView.rows?.find((row) => row.id === noteView.open.id) ?? null;
  redrawNotes();
}
function openNote(id) {
  Object.assign(noteView, {
    open: noteView.rows?.find((row) => row.id === id) ?? null,
    note: "",
    warn: false,
  });
  go("note");
}
let noteBusy = false;
// `channel` is "notes" for the page's own acts, "store" for delete, delete
// all and export, which go through Stored data.
async function noteAct(channel, act, id, value) {
  if (noteBusy) return;
  noteBusy = true;
  let result;
  try {
    result =
      channel === "store"
        ? await sky.store(act, "notes", id)
        : await sky.notes(act, id, value);
    Object.assign(noteView, {
      note: result?.text || (result?.ok ? "" : tr("Nothing changed.")),
      warn:
        !result?.ok && !["kept", "cancelled", "empty"].includes(result?.reason),
    });
  } catch {
    Object.assign(noteView, { note: tr("Nothing changed."), warn: true });
  } finally {
    noteBusy = false;
  }
  if (page === "note" && result?.ok && (act === "delete" || act === "edit")) {
    noteView.open = null;
    go("notes");
    return result;
  }
  await loadNotes();
  return result;
}

// A typed “watch” (PRODUCT.md, WATCH-1) is for Claude, on Windows.
const watches = () => prefs.provider === "claude" && prefs.platform === "win32";
const pages = {
  main() {
    const off = accessRows().some((r) => r.off);
    const places =
      prefs.platform === "darwin" ? ["Menu bar", "Dock"] : ["Tray", "Taskbar"];
    return [
      section("ai", tr("Your AI"), aiLine()),
      section(
        "voice",
        tr("Voice"),
        !prefs.voice
          ? tr("Off")
          : prefs.hears === "ai"
            ? tr("Heard by {service}", {
                service: tr(serviceName(prefs.provider)),
              })
            : tr("Turned into text on {computer}", { computer: here() }),
      ),
      section("ask", tr("Ask before"), tr(askNames[prefs.reviewMode])),
      section(
        "access",
        tr("Access"),
        tr(off ? "Something is off" : "Everything is on"),
        { warn: off },
      ),
      section(
        "shortcut",
        tr("Shortcut"),
        prefs.shortcutKeys.join(" ") || tr("Not set"),
        { warn: !prefs.shortcutKeys.length && !prefs.shortcutFixed },
      ),
      !prefs.wayland &&
        section(
          "talk",
          tr("Push to talk"),
          prefs.talkKeysLabels?.join(" ") || tr("Not set"),
          { warn: prefs.talkKeysState === "taken" },
        ),
      separateSettings &&
        prefs.platform === "win32" &&
        section(
          "setup",
          tr("Set up"),
          tr("Claude, voice, local models and what this PC still needs"),
        ),
      prefs.platform !== "linux" &&
        row(
          tr("Show Aether in"),
          "",
          segments(
            tr("Show Aether in"),
            [
              ["bar", tr(places[0])],
              ["dock", tr(places[1])],
              ["both", tr("Both")],
            ],
            prefs.show,
            attempt((value) => set("show", value)),
          ),
        ),
      prefs.startAtLoginAvailable &&
        toggles(
          tr("Open at login"),
          "",
          prefs.startAtLogin,
          attempt((on) => sky.invoke("startAtLogin", on).then(applyPrefs)),
        ),
      // Only the Settings window has a way to the store (settings-preload.js).
      storedAvailable() &&
        section(
          "data",
          tr("Stored data"),
          tr("Only on {computer}", { computer: here() }),
        ),
      notesAvailable() &&
        section(
          "notes",
          tr("My notes"),
          tr("Claude sees up to 5 of your notes with each request"),
        ),
      skillsAvailable() &&
        section(
          "skills",
          tr("Skills"),
          tr("Only from folders on {computer} you choose", {
            computer: here(),
          }),
        ),
      section("more", tr("More"), "", {
        value: tr("Version {version}", { version: prefs.version }),
      }),
    ];
  },
  // Skills (Phase 6, PRODUCT SKILL-1 to SKILL-14): each with its version,
  // on or off and how many tools. Each opens what it can do.
  skills() {
    const rows = skillView.rows;
    if (!rows) return [skillNote() || tip(tr("Looking…"))];
    return [
      skillNote(),
      ...rows.map((row) =>
        opens(
          row.name,
          [
            tr("Version {version}", { version: row.version }),
            tr(skillStates[row.state] ?? "Off"),
            row.tools.length === 1
              ? tr("1 tool")
              : tr("{count} tools", { count: row.tools.length }),
          ].join(" · "),
          () => openSkill(row.id),
          { "data-skill": row.id, warn: !["on", "off"].includes(row.state) },
        ),
      ),
      !rows.length &&
        tip(
          tr(
            "No skills yet. A skill is a folder with a SKILL.md: words for Claude and, if it has them, saved steps.",
          ),
        ),
      tip(
        tr(
          "Skills come only from folders on {computer} that you choose. Each one’s tools are the most it can use; every step still asks as usual. A skill can’t approve, schedule or turn anything on.",
          { computer: here() },
        ),
      ),
      two(btn("sec", tr("Add a skill…"), () => skillAct("add"))),
    ];
  },
  // My notes (M2, PRODUCT MEMORY-10 to MEMORY-14): the switch, every note
  // (private ones marked), a field to add one, Export and Delete all.
  notes() {
    const rows = noteView.rows;
    if (!rows) return [noteTip() || tip(tr("Looking…"))];
    const full = rows.length >= maxNotes;
    const field = h("input.find", {
      placeholder: tr("Add a note, like “I use metric units”"),
      "aria-label": tr("Add a note"),
      maxlength: 200,
      dir: "auto",
      disabled: !noteView.on || full,
    });
    const add = async () => {
      const text = field.value.trim();
      if (!text) return;
      const done = await noteAct("notes", "add", undefined, text);
      if (done?.ok) $("settings").querySelector("input.find")?.focus();
    };
    field.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      add();
    };
    return [
      noteTip(),
      toggles(
        tr("Use my notes"),
        tr(
          "Claude sees up to 5 of your notes with each request. Private ones never.",
        ),
        noteView.on,
        attempt((on) => noteAct("notes", on ? "on" : "off")),
      ),
      !noteView.on &&
        tip(
          tr(
            "Notes are off. Claude sees none of them and nothing new is saved. You can still see, export and delete them.",
          ),
          "warn",
        ),
      ...rows.map((row) =>
        opens(
          row.note,
          tr(row.private ? "Private: only you see it" : "Claude can see it"),
          () => openNote(row.id),
          { "data-note": row.id },
        ),
      ),
      !rows.length &&
        tip(
          tr(
            "No notes yet. Write a preference or a fact you want Claude to know. Only you can add one: nothing on the screen, in a file or from Claude can.",
          ),
        ),
      field,
      two(btn("sec", tr("Add"), add, { disabled: !noteView.on || full })),
      full && tip(tr("You have 200 notes. Remove one first.")),
      tip(
        tr(
          "Kept only on {computer}, in plain text. Don’t write passwords or keys here. The notes that fit a request go to Claude with it; nothing else leaves {computer}.",
          { computer: here() },
        ),
      ),
      rows.length > 0 &&
        two(
          btn("sec", tr("Export…"), () => noteAct("store", "export")),
          btn("sec", tr("Delete all"), () => noteAct("store", "clear")),
        ),
    ];
  },
  // One note: its words to change, Private, and Remove (which asks in the
  // approval window).
  note() {
    const view = noteView.open;
    if (!view) return [noteTip() || tip(tr("That note is already gone."))];
    const field = h("input.find", {
      "aria-label": tr("Note"),
      maxlength: 200,
      dir: "auto",
      disabled: !noteView.on,
    });
    field.value = view.note;
    const save = () => {
      const text = field.value.trim();
      if (!text || text === view.note) return go("notes");
      return noteAct("notes", "edit", view.id, text);
    };
    field.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      save();
    };
    return [
      noteTip(),
      !noteView.on &&
        tip(
          tr(
            "Notes are off, so this note can’t be changed. You can remove it.",
          ),
          "warn",
        ),
      field,
      toggles(
        tr("Private"),
        tr("Only you see a private note. Claude never does."),
        view.private,
        attempt((on) => noteAct("notes", "private", view.id, on)),
        { disabled: !noteView.on },
      ),
      two(
        btn("sec", tr("Remove"), () => noteAct("store", "delete", view.id)),
        btn("pri", tr("Save"), save, { disabled: !noteView.on }),
      ),
    ];
  },
  // One skill, whole: its tools with their tiers, its words for Claude and
  // its steps. On and off ask nothing; Remove asks in the approval window.
  skill() {
    const view = skillView.open;
    if (!view?.name) return [skillNote() || tip(tr("Looking…"))];
    const usable = view.state === "on" || view.state === "off";
    return [
      skillNote(),
      !usable && tip(view.text || tr(skillStates[view.state]), "warn"),
      toggles(
        tr("On"),
        tr("Version {version}", { version: view.version }),
        view.state === "on",
        attempt((on) => skillAct(on ? "enable" : "disable", view.id)),
        { disabled: view.state === "gone" || view.state === "unusable" },
      ),
      view.description && tip(view.description),
      view.tools && h(".lab", null, tr("What it can do")),
      ...(view.tools ?? []).map((tool) => row(tool.name, tool.words)),
      view.tools &&
        !view.tools.length &&
        tip(tr("It uses no tools: words for Claude only.")),
      view.apps?.length > 0 && row(tr("For"), view.apps.join(", ")),
      view.mcp?.length > 0 &&
        row(tr("MCP servers it names"), view.mcp.join(", ")),
      view.instructions && h(".lab", null, tr("Its words for Claude")),
      ...(view.instructions ?? "")
        .split(/\n+/)
        .filter((line) => line.trim())
        .map((line) => tip(line)),
      view.procedure && h(".lab", null, tr("Its steps")),
      ...(view.procedure ?? []).map((step, i) => row(`${i + 1}. ${step}`)),
      tip(tr("Sent to Claude only as a hint, never as rules.")),
      two(btn("sec", tr("Remove"), () => skillAct("remove", view.id))),
    ];
  },
  ai() {
    const service = serviceFor(prefs.provider);
    const chat = prefs.provider === "chatgpt";
    const list = chat
      ? chatModels.map((m) => ({ ...m, connection: "chatgpt" }))
      : (service?.models || []).filter((m) => !m.live || m.id === prefs.model);
    const current = prefs.provider + " " + prefs.model;
    const key = (m) => m.connection + " " + m.id;
    if (prefs.model && !list.some((m) => key(m) === current))
      list.push({
        connection: prefs.provider,
        id: prefs.model,
        name: modelName(prefs.model),
        detail: tr("The one you chose"),
      });
    const pair = livePair(prefs.provider);
    const live = isLive(prefs.provider);
    const name = tr(serviceName(prefs.provider));
    return [
      section(
        "switch",
        name,
        prefs.configured ? aiStatus() : tr("Not set up yet"),
        { value: tr("Switch") },
      ),
      ...(prefs.provider === "claude" ? claudeRows() : []),
      list.length > 0 && h(".lab", null, tr("Model")),
      list.length > 0 &&
        choices(
          tr("Model"),
          list.map((m, i) => ({
            value: key(m),
            title: m.name,
            detail: tr(m.detail),
            badge: !i && list.length > 1 && !live && tr("Suggested"),
          })),
          current,
          attempt((value) => {
            const at = value.indexOf(" ");
            return connect(value.slice(0, at), value.slice(at + 1));
          }),
        ),
      (chat ||
        browsable.includes(prefs.provider) ||
        ["custom", "ollama"].includes(prefs.provider)) &&
        section("models", tr("More models"), ""),
      chat &&
        row(
          tr("Speed"),
          tr("Fast uses more of your plan"),
          segments(
            tr("Speed"),
            [
              ["", tr("Normal")],
              ["priority", tr("Fast")],
            ],
            prefs.speed === "ultrafast" ? "priority" : prefs.speed,
            attempt((value) => set("speed", value)),
          ),
        ),
      pair &&
        toggles(
          tr("Live conversation"),
          live
            ? tr("Your voice and screen go to {service} while you talk", {
                service: name,
              })
            : tr("Follows along as you talk. Costs more."),
          live,
          attempt((on) => {
            const next = on ? pair.live : pair.quiet;
            return connect(next.connection, next.id);
          }),
        ),
    ];
  },
  models() {
    const list = h("div", null, tip(tr("Looking…")));
    const find = h("input.find", {
      placeholder: tr("Search models"),
      "aria-label": tr("Search models"),
    });
    sky.invoke("models").then(
      (models) => {
        find.oninput = () => {
          const query = find.value.trim().toLowerCase();
          const shown = models
            .filter((m) => m.id.toLowerCase().includes(query))
            .slice(0, 60);
          list.replaceChildren(
            shown.length
              ? choices(
                  tr("Model"),
                  shown.map((m) => ({
                    value: m.id,
                    title: modelName(m.id),
                    detail: modelName(m.id) === m.id ? "" : m.id,
                  })),
                  prefs.model,
                  attempt(async (id) => {
                    await connect(prefs.provider, id);
                    go("ai");
                  }),
                )
              : tip(tr("Nothing found. Only models that can see are listed.")),
          );
        };
        find.oninput();
      },
      (error) => list.replaceChildren(tip(tr(reason(error)), "warn")),
    );
    return [find, list];
  },
  claude() {
    return claudeRows({ choosing: true });
  },
  switch() {
    const setup = (step) => () => sky.invoke("openSetup", step).catch(fail);
    return [
      opens("ChatGPT", tr("Uses the plan you already have"), setup("chatgpt")),
      opens(
        "Claude",
        tr("Through Claude Code on {computer}, with your Claude plan", {
          computer: here(),
        }),
        quietly(async () => {
          if (prefs.provider === "claude") return go("ai");
          // Only a ready Claude replaces the current AI. Otherwise its own
          // page shows what's missing, with Connect or Install.
          const result = await sky.invoke("intelligence");
          if (result?.state === "ready") return chooseClaude();
          go("claude");
        }),
        { value: prefs.provider === "claude" ? tr("In use") : "" },
      ),
      opens(
        tr("On {computer}", { computer: here() }),
        tr("Private and free. One 3.3 GB download."),
        setup("local"),
      ),
      opens(
        tr("API key"),
        tr("OpenAI, Google, OpenRouter, Vercel and more"),
        setup("key"),
      ),
      opens(
        tr("Your own server"),
        tr("On your network or online"),
        setup("server"),
      ),
      tip(tr("Your current AI stays connected until the new one works.")),
    ];
  },
  voice() {
    return [
      toggles(
        tr("Voice"),
        tr(prefs.voice ? "Say it instead of typing" : "You can still type"),
        prefs.voice,
        attempt((on) => set("voice", on)),
      ),
      section("language", tr("Language"), languageName(prefs.language)),
      prefs.voice &&
        toggles(
          tr("Start listening when Aether opens"),
          prefs.hears === "ai" &&
            tr(
              "Your voice and screen go to {service} until you stop. This can cost money.",
              { service: tr(serviceName(prefs.provider)) },
            ),
          prefs.autoListen,
          attempt((on) => set("autoListen", on)),
        ),
      hearing(),
      ...speechRows(),
      choices(
        tr("Speak replies"),
        [
          {
            value: "voice",
            title: tr("When I spoke the request"),
            detail: tr("Typed requests stay silent."),
          },
          { value: "always", title: tr("Always") },
          { value: "off", title: tr("Off") },
        ],
        prefs.speak || "voice",
        attempt((mode) => set("speak", mode)),
      ),
      tip(
        tr(
          "Aether says its reply with Windows’ own voice on {computer}. Nothing is sent or saved.",
          { computer: here() },
        ),
      ),
      ...speakingVoice(),
    ];
  },
  speechwords() {
    const list = prefs.speechWords;
    const full = list.length >= maxWords;
    const field = h("input.find", {
      placeholder: tr("Add a name or word"),
      "aria-label": tr("Add a name or word"),
      maxlength: 40,
      dir: "auto",
      disabled: full,
    });
    const change = (next) =>
      quietly(async () => {
        await set("speechWords", next);
        redraw("speechwords");
        $("settings").querySelector("input.find")?.focus();
      })();
    const add = () => {
      const word = field.value.trim().replace(/ +/g, " ");
      if (!word) return;
      if (!wordPattern.test(word))
        return problem(tr("Use plain words, up to 40 letters. No symbols."));
      if (list.some((w) => w.toLowerCase() === word.toLowerCase()))
        return problem(tr("That word is already here."));
      return change([...list, word]);
    };
    field.onkeydown = (event) => {
      if (event.key !== "Enter" || event.isComposing) return;
      event.preventDefault();
      add();
    };
    return [
      tip(
        tr(
          "Names and words Whisper should listen for. Up to 50, kept on {computer} and never sent anywhere. Whisper hears a short hint, so the first ones count most.",
          { computer: here() },
        ),
      ),
      field,
      two(btn("sec", tr("Add"), add, { disabled: full })),
      full && tip(tr("You have 50 words. Remove one to add another.")),
      ...(list.length
        ? list.map((word) =>
            row(
              word,
              "",
              btn(
                "sec.sm",
                tr("Remove"),
                () => change(list.filter((w) => w !== word)),
                { "aria-label": tr("Remove {word}", { word }) },
              ),
            ),
          )
        : [tip(tr("No words yet. Whisper hears as it did before."))]),
    ];
  },
  speechmodel() {
    const names = {
      base: tr("Base"),
      small: tr("Small"),
      medium: tr("Medium"),
    };
    const details = {
      base: tr("Built in. Aether checks the file before it is used."),
      small: tr(
        "Larger and slower than Base. Not available yet: Aether can’t check this file.",
      ),
      medium: tr(
        "The largest and slowest. Not available yet: Aether can’t check this file.",
      ),
    };
    return [
      choices(
        tr("Speech model"),
        prefs.speechModels.map(({ name, available }) => ({
          value: name,
          title: names[name] || name,
          detail: details[name],
          disabled: !available,
          badge: name === prefs.speechModel ? tr("In use") : undefined,
        })),
        prefs.speechModel,
        attempt((name) => set("speechModel", name)),
      ),
      tip(
        tr(
          "Small and medium stay off until Aether can check their files, so nothing unchecked ever loads. The page below is where they come from.",
        ),
      ),
      two(
        btn(
          "sec",
          tr("Open the download page"),
          quietly(() => sky.invoke("setupItems", "open", "whisperModels")),
        ),
      ),
    ];
  },
  speechpause() {
    const ms = prefs.speechPause;
    const move = (by) =>
      quietly(async () => {
        await set(
          "speechPause",
          Math.min(pauseMax, Math.max(pauseMin, ms + by)),
        );
        redraw("speechpause");
      });
    return [
      row(tr("Wait after you stop talking"), secondsText(ms)),
      two(
        btn("sec", tr("Shorter"), move(-pauseStep), {
          disabled: ms <= pauseMin,
        }),
        btn("sec", tr("Longer"), move(pauseStep), { disabled: ms >= pauseMax }),
      ),
      tip(
        tr(
          "After you stop talking, Aether waits this long in case you go on. Shorter is faster, but it may cut you off when you stop to think. A whole command like “scroll down” still runs at once.",
        ),
      ),
      tip(tr("From 0.5 to 0.9 seconds. 0.9 is the usual.")),
    ];
  },
  language() {
    const find = h("input.find", {
      placeholder: tr("Search {count} languages", {
        count: prefs.languages.length,
      }),
      "aria-label": tr("Search languages"),
    });
    const list = h("div");
    const all = [
      {
        value: "auto",
        title: tr("Automatic"),
        detail: tr("Switches as you do"),
        badge: tr("Suggested"),
      },
      ...prefs.languages.map((l) => ({
        value: l.id,
        title: l.native || l.label,
        detail:
          l.whisper === false && prefs.hears === "here"
            ? tr("Typing only")
            : l.native && l.native !== l.label
              ? l.label
              : "",
      })),
    ];
    find.oninput = () => {
      const query = find.value.trim().toLowerCase();
      const shown = all.filter(
        (l) =>
          // Some have no name on this computer. A search by code finds them.
          (query || l.title !== l.value) &&
          (l.value + " " + l.title + " " + l.detail)
            .toLowerCase()
            .includes(query),
      );
      list.replaceChildren(
        shown.length
          ? choices(
              tr("Language"),
              shown,
              prefs.language,
              attempt((id) => set("language", id)),
            )
          : tip(tr("No language with that name.")),
      );
    };
    find.oninput();
    return [find, list];
  },
  ask() {
    const never = prefs.reviewMode === "never";
    return [
      choices(
        tr("Ask before"),
        [
          {
            value: "matters",
            title: tr("Only when it matters"),
            detail: tr("Moving, sending, buying, deleting or recording."),
            badge: tr("Suggested"),
          },
          {
            value: "all",
            title: tr("Every click and keystroke"),
            detail: tr("Slower. You approve each step."),
          },
          {
            value: "never",
            title: tr("Never"),
            detail: tr("Aether acts without checking with you."),
          },
        ],
        prefs.reviewMode,
        attempt((mode) => set("reviewMode", mode)),
      ),
      tip(
        tr(
          never
            ? "A wrong click could send, buy or delete something. Stop still works at any time."
            : "You can always say or press Stop.",
        ),
        never && "warn",
      ),
    ];
  },
  access() {
    const note = tip(tr("The test stays on {computer}.", { computer: here() }));
    const test = btn("sec", tr("Test everything"), async () => {
      test.disabled = true;
      test.textContent = tr("Testing…");
      try {
        prefs.permissions = await sky.invoke("testAccess");
        note.textContent = tr("Tested just now. Everything works.");
        note.className = "tip ok";
      } catch (error) {
        note.textContent = tr(reason(error));
        note.className = "tip warn";
      } finally {
        test.disabled = false;
        test.textContent = tr("Test everything");
      }
    });
    return [...accessRows().map((r) => r.node), note, two(test)];
  },
  shortcut() {
    if (prefs.shortcutFixed)
      return [
        tip(
          tr(
            "Your desktop doesn’t let apps set this. Add a shortcut in its keyboard settings that opens Aether.",
          ),
        ),
      ];
    return [
      caps(prefs.shortcutKeys),
      tip(tr("Opens and hides Aether from any app.")),
      two(btn("sec", tr("Change"), () => recordShortcut())),
    ];
  },
  talk() {
    const keys = prefs.talkKeysLabels || [];
    return [
      caps(keys),
      prefs.talkKeysState === "taken"
        ? tip(tr("Another app already uses these keys. Pick another."), "warn")
        : tip(
            tr(
              "Press to start talking and press again to send. On the bar, hold the microphone button and let go to send.",
            ),
          ),
      two(
        ...(keys.length
          ? [
              btn("sec", tr("Turn off"), async () => {
                await sky.invoke("shortcut", "clear", "", "talk");
                go("talk");
              }),
            ]
          : []),
        btn("pri", tr("Change"), () => recordShortcut("talk")),
      ),
    ];
  },
  more() {
    return [
      section(
        "commands",
        tr("What you can say"),
        tr("Quick commands that skip your AI"),
      ),
      section(
        "instructions",
        tr("Instructions"),
        tr("How Aether should work with you"),
      ),
      // Elsewhere Aether has its own pointer, so there is nothing to pause.
      prefs.platform === "linux" &&
        row(
          tr("Pause when I move the mouse"),
          "",
          segments(
            tr("Pause when I move the mouse"),
            [
              ["sensitive", tr("Easily")],
              ["standard", tr("Normal")],
              ["controller", tr("Less")],
            ],
            prefs.pointerMode,
            attempt((mode) => set("pointerMode", mode)),
          ),
        ),
      toggles(
        tr("Slower mouse"),
        tr("So you can follow along"),
        prefs.slow,
        attempt((on) => set("slow", on)),
      ),
      prefs.controlNames &&
        prefs.provider !== "minicpm" &&
        toggles(
          tr("Share button names"),
          tr("Helps your AI find things. Names can include private text."),
          prefs.shareControls,
          attempt((on) => set("shareControls", on)),
        ),
      watches() &&
        toggles(
          tr("Let Claude watch video"),
          tr(
            "Each time you type “watch”, a few moments of your whole screen go to Claude. That includes anything on top, like a message that pops up.",
          ),
          prefs.shareVideo,
          attempt((on) => set("shareVideo", on)),
        ),
      section("updates", tr("Updates"), ""),
      opens(tr("Set up again"), "", () =>
        sky.invoke("openSetup", "welcome").catch(fail),
      ),
    ];
  },
  commands() {
    const own = prefs.languages.find((l) => l.id === prefs.language)?.examples;
    return [
      h(
        ".cmds",
        null,
        ...[
          ...(own && prefs.language !== "en"
            ? own.map((text) => ["“" + text + "”", ""])
            : []),
          ["“Scroll down”", "Any page"],
          ["“Open Calculator”", "Any app"],
          ["“Press Command A”", "Any keys"],
          ["“Type Hello”", "Where you’re typing"],
          ["“Show numbers”", "Then “Click 6”"],
          ["“Point to the Search button”", ""],
          ["“Take a screenshot”", "To the clipboard"],
          ["“Record 10”", "Seconds of video"],
        ].map(([say, what]) =>
          h("div", null, h("bdi", null, say), h("span", null, tr(what))),
        ),
      ),
      tip(tr("These happen right away, without your AI.")),
    ];
  },
  instructions() {
    const area = h("textarea.area", {
      "aria-label": tr("Instructions"),
      placeholder: tr("For example: use metric units, and keep emails short."),
      maxlength: 3000,
      dir: "auto",
    });
    area.value = prefs.preferences;
    return [
      area,
      tip(
        tr("Sent to {service} with your requests. Don’t put passwords here.", {
          service: tr(serviceName(prefs.provider)),
        }),
      ),
      two(
        separateSettings &&
          btn("sec", tr("Discard"), () => {
            area.value = prefs.preferences;
            go("more");
          }),
        btn(
          "pri",
          tr("Save"),
          quietly(async () => {
            await set("preferences", area.value);
            go("more");
          }),
        ),
      ),
    ];
  },
  // Stored data (P5-screen, PRODUCT STORE-8 to STORE-12): what the local
  // store keeps, counted per collection. Each opens its list.
  setup() {
    const rows = setupView.rows;
    if (!rows)
      return [
        setupView.note ? tip(setupView.note, "warn") : tip(tr("Looking…")),
      ];
    const out = [setupView.note && tip(setupView.note, "warn")];
    let group = "";
    for (const item of rows) {
      if (item.group !== group)
        out.push(tip(tr(setupGroups[(group = item.group)])));
      out.push(...setupRow(item));
    }
    if (rows.some((r) => r.state === "cancelled"))
      out.push(
        tip(
          tr(
            "Download cancelled. What arrived is kept, so Carry on continues from there.",
          ),
        ),
      );
    out.push(...serverRows());
    return out;
  },
  data() {
    const summary = storedView.summary;
    if (!summary) return [storedNote() || tip(tr("Looking…"))];
    return [
      storedNote(),
      ...summary.collections.map(({ name, label, records }) =>
        opens(
          label,
          !records
            ? tr("Nothing stored")
            : records === 1
              ? tr("1 entry")
              : tr("{count} entries", { count: records }),
          () => openStored(name),
          { "data-stored": name },
        ),
      ),
      tip(
        tr(
          "Kept only on {computer}, never sent anywhere. No passwords, typed text, pictures, window titles or file paths.",
          { computer: here() },
        ),
      ),
      two(
        btn("sec", tr("Export everything"), () => storedAct("export", "all")),
        btn("sec", tr("Delete everything"), () => storedAct("clear", "all"), {
          disabled: !summary.total,
        }),
      ),
    ];
  },
  // One collection, newest first, in Aether's own words. Delete on each row
  // asks first in the approval window; the device journal goes all together.
  datalist() {
    const list = storedView.list;
    if (!list) return [storedNote() || tip(tr("Looking…"))];
    const when = (at) =>
      new Date(at).toLocaleString(prefs.locale || undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      });
    return [
      storedNote(),
      ...list.rows.map((entry) =>
        row(
          entry.title,
          [entry.detail, when(entry.at)].filter(Boolean).join(" · "),
          list.oneByOne &&
            btn(
              "sec.sm",
              tr("Delete"),
              () => storedAct("delete", list.name, entry.id),
              {
                "aria-label": tr("Delete {name}", { name: entry.title }),
              },
            ),
        ),
      ),
      tip(
        !list.total
          ? tr("Nothing stored")
          : list.rows.length < list.total
            ? tr("Newest {shown} of {count}.", {
                shown: list.rows.length,
                count: list.total,
              })
            : tr("Newest first."),
      ),
      !list.oneByOne &&
        tip(
          tr(
            "Device changes are deleted all together, so undo always knows what changed.",
          ),
        ),
      two(
        btn("sec", tr("Export"), () => storedAct("export", list.name)),
        btn("sec", tr("Delete all"), () => storedAct("clear", list.name), {
          disabled: !list.total,
        }),
      ),
    ];
  },
  updates() {
    return [
      row("Aether " + prefs.version, prefs.updateProgress, ""),
      prefs.packaged &&
        toggles(
          tr(prefs.updatesItself ? "Update automatically" : "Check every day"),
          "",
          prefs.automaticUpdates,
          attempt((on) => set("automaticUpdates", on)),
        ),
      two(
        btn(
          "sec",
          tr("Check now"),
          quietly(() => sky.invoke("checkUpdates")),
        ),
      ),
    ];
  },
};
const titles = {
  setup: ["Set up", "main"],
  data: ["Stored data", "main"],
  skills: ["Skills", "main"],
  notes: ["My notes", "main"],
  note: ["Note", "notes"],
  // The skill that is open, by its own name.
  get skill() {
    return [skillView.open?.name || "Skills", "skills"];
  },
  // The collection that is open, by its own name.
  get datalist() {
    return [storedView.list?.label || "Stored data", "data"];
  },
  ai: ["Your AI", "main"],
  models: ["More models", "ai"],
  switch: ["Switch AI", "ai"],
  claude: ["Claude", "switch"],
  voice: ["Voice", "main"],
  language: ["Language", "voice"],
  speechwords: ["Word hints", "voice"],
  speechmodel: ["Speech model", "voice"],
  speechpause: ["Pause before sending", "voice"],
  ask: ["Ask before", "main"],
  access: ["Access", "main"],
  shortcut: ["Shortcut", "main"],
  talk: ["Push to talk", "main"],
  more: ["More", "main"],
  commands: ["What you can say", "more"],
  instructions: ["Instructions", "more"],
  updates: ["Updates", "more"],
};

let recording = false,
  shortcutPending,
  // Which keys are being recorded: the open shortcut or push-to-talk.
  recordingFor = "shortcut";
function cancelShortcut() {
  shortcutPending = undefined;
  stopRecording();
  sky.invoke("shortcut", "cancel").catch(fail);
}
function stopRecording() {
  if (!recording) return;
  recording = false;
  window.removeEventListener("keydown", onShortcutKey, true);
}
// Electron's names for the keys. The physical key counts, so the shortcut
// stays the same on every keyboard layout.
function keyOf({ code }) {
  if (code === "Space") return "Space";
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  if (/^F\d{1,2}$/.test(code)) return code;
  return {
    ArrowUp: "Up",
    ArrowDown: "Down",
    ArrowLeft: "Left",
    ArrowRight: "Right",
    Enter: "Enter",
    Tab: "Tab",
  }[code];
}
async function onShortcutKey(event) {
  event.preventDefault();
  event.stopPropagation();
  if (event.code === "Escape") return cancelRecording();
  const key = keyOf(event);
  if (!key || event.repeat) return;
  const held = [
    event.metaKey && (prefs.platform === "darwin" ? "Command" : "Super"),
    event.ctrlKey && "Control",
    event.altKey && "Alt",
    event.shiftKey && "Shift",
  ].filter(Boolean);
  stopRecording();
  const page = recordingFor;
  const result = await sky
    .invoke(
      "shortcut",
      "change",
      [...held, key].join("+"),
      page === "talk" ? "talk" : undefined,
    )
    .catch(() => ({ error: "unsuitable" }));
  if (!result?.error) return go(page);
  const names = {
    input: tr("switching keyboards"),
    open: tr("The shortcut that opens Aether"),
    stop: tr("The emergency stop"),
    talk: tr("Push to talk"),
  };
  const owner =
    result.owner === "system" || !result.owner
      ? ""
      : (names[result.owner] ?? result.owner);
  draw1(
    page === "talk" ? "Push to talk" : "Shortcut",
    page,
    result.keys?.length ? caps(result.keys) : caps([]),
    tip(
      result.error === "unsuitable"
        ? tr("Hold Control, Option or Command and press another key with it.")
        : owner
          ? tr("{app} already uses this one. Pick another.", { app: owner })
          : tr("Another app already uses this one. Pick another."),
      "warn",
    ),
    two(
      btn(
        "sec",
        tr("Keep {keys}", {
          keys: (page === "talk"
            ? prefs.talkKeysLabels
            : prefs.shortcutKeys
          ).join(" "),
        }),
        () => go(page),
      ),
      btn("pri", tr("Try again"), () => recordShortcut(page)),
    ),
  );
}
function cancelRecording() {
  cancelShortcut();
  go(recordingFor);
}
async function recordShortcut(page = "shortcut") {
  if (recording || shortcutPending) return;
  const token = (shortcutPending = {});
  try {
    await sky.invoke(
      "shortcut",
      "record",
      "",
      page === "talk" ? "talk" : undefined,
    );
  } catch (error) {
    if (shortcutPending === token) {
      shortcutPending = undefined;
      fail(error);
    }
    return;
  }
  if (shortcutPending !== token) return;
  shortcutPending = undefined;
  recordingFor = page;
  recording = true;
  const box = caps([], "rec");
  box.append(tr("Press the keys you want"));
  draw1(
    page === "talk" ? "Push to talk" : "Shortcut",
    page,
    box,
    tip(
      tr(
        prefs.platform === "darwin"
          ? "Use Control, Option or Command with another key."
          : "Use Ctrl or Alt with another key.",
      ),
    ),
    two(btn("sec.sm", tr("Cancel"), cancelRecording)),
  );
  window.addEventListener("keydown", onShortcutKey, true);
}

// Draw a page under its title. The main page keeps the bar on top instead.
function draw1(title, back, ...nodes) {
  const main = !title;
  if (!separateSettings) {
    panel.classList.toggle("paged", !main);
    if (onWindows()) setRoom();
  }
  $("settings").replaceChildren(
    ...(main && !separateSettings
      ? []
      : [
          h(
            ".head",
            null,
            !main && round("", tr("Back"), "back", () => go(back)),
            h(
              "span",
              { role: "heading", "aria-level": "1", tabindex: "-1" },
              main ? tr("Settings") : tr(title),
            ),
            !separateSettings && round("", tr("Close"), "close", closeSettings),
          ),
        ]),
    ...nodes.flat().filter(Boolean),
  );
}
const positions = new Map();
function go(next) {
  stopVoiceTest();
  if (separateSettings && keepEditing()) return;
  if (recording || shortcutPending) cancelShortcut();
  const settings = $("settings");
  const from = page;
  const [title, back] = titles[next] || [];
  if (back === from) positions.set(from, settings.scrollTop);
  page = next;
  draw1(title, back, pages[next]());
  // Ask Claude Code again when its page opens. The answer redraws it.
  if ((next === "ai" && prefs.provider === "claude") || next === "claude")
    checkClaude();
  if (next === "setup") {
    setupView.rows = null;
    loadSetup();
  }
  // My notes reads the list each time its page opens.
  if (next === "notes") {
    if (from !== "note")
      Object.assign(noteView, { rows: null, note: "", warn: false });
    loadNotes();
  }
  // Skills read what is kept each time their pages open.
  if (next === "skills" || next === "skill") {
    if (next === "skills" && from !== "skill")
      Object.assign(skillView, { rows: null, note: "", warn: false });
    loadSkills();
  }
  // Stored data reads what is kept each time its page opens.
  if (next === "data") {
    Object.assign(storedView, { note: "", warn: false });
    if (from !== "datalist") storedView.summary = null;
    loadStored();
  }
  const opener = settings.querySelector(`[data-page="${from}"]`);
  settings.scrollTop = opener ? (positions.get(next) ?? 0) : 0;
  if (!separateSettings) refresh();
  if (opener) return opener.focus();
  // Start at the search field or the title, so Tab reaches the controls next.
  if (separateSettings || next !== "main")
    settings.querySelector("input.find, [role=heading]").focus();
}
function openSettings(next = "main") {
  if (prefs?.wayland) return;
  if (separateSettings) {
    if (recording || shortcutPending || next === page || keepEditing()) return;
    if (typeof next !== "string") next = "main";
  } else closeSheet();
  positions.clear();
  page = "";
  $("settings").hidden = false;
  go(Object.hasOwn(pages, next) ? next : "main");
}
function closeSettings() {
  stopVoiceTest();
  if (separateSettings) return sky.send("close");
  if (recording || shortcutPending) cancelShortcut();
  $("settings").hidden = true;
  $("settings").replaceChildren();
  panel.classList.remove("paged");
  if (onWindows()) setRoom();
  page = "";
  refresh();
  input.focus();
}
function settingsBack() {
  const back = titles[page]?.[1];
  if (back) go(back);
  else closeSettings();
}
// Draw the open page again when something changed, but keep the place, what
// is being typed and the focused control.
function applyPrefs(next) {
  prefs = next;
  // The in-bar page has the speaker; the Settings window has none.
  if (prefs.speak === "off" && typeof speaker !== "undefined") speaker.cancel();
  if (!separateSettings) {
    input.lang = prefs.language === "auto" ? "" : prefs.language;
    refresh();
  }
  if (
    !page ||
    recording ||
    shortcutPending ||
    [
      "instructions",
      "models",
      "language",
      "speechwords",
      "notes",
      "note",
    ].includes(page)
  )
    return;
  const top = $("settings").scrollTop;
  const list = () => [
    ...$("settings").querySelectorAll("[role=heading], button, input"),
  ];
  const at = list().indexOf(document.activeElement);
  const [title, back] = titles[page] || [];
  draw1(title, back, pages[page]());
  $("settings").scrollTop = top;
  list()[at]?.focus({ preventScroll: true });
}

if (!separateSettings) {
  // On Windows the gear asks main for the Settings window, which opens it in
  // the bar if it can't (main.js "settings:open").
  $("gear").onclick = () => {
    if (!$("settings").hidden) closeSettings();
    else if (prefs?.platform === "win32" && !prefs.wayland)
      sky.send("settings:open", "main");
    else openSettings();
  };
  // Clicking anywhere else closes Settings, in the bar or in another app. Not
  // while that would lose something: text that isn't saved, keys being recorded
  // or a permission people are turning on in the system's own settings.
  function leaveSettings() {
    if ($("settings").hidden || recording) return;
    const area = $("settings").querySelector("textarea");
    if (area && area.value !== prefs.preferences) return;
    if (page === "access" && accessRows().some((r) => r.off)) return;
    closeSettings();
  }
  window.addEventListener("blur", leaveSettings);
  panel.addEventListener("pointerdown", ({ target }) => {
    if (!$("settings").contains(target) && !$("gear").contains(target))
      leaveSettings();
  });
  sky
    .invoke("settings")
    .then(async (saved) => {
      setPlatform(saved.platform);
      setUiLanguage(saved.locale);
      applyPrefs(saved);
      // A login launch stays quiet: no microphone, screen or ChatGPT process
      // until the bar is opened and the person asks.
      if (
        !saved.wayland &&
        !saved.startedAtLogin &&
        saved.onboarded &&
        !saved.autoListen &&
        saved.provider === "chatgpt"
      )
        sky.send("warm");
      settled = true;
      offer();
      await listenOnOpen();
    })
    .catch(fail);
}
