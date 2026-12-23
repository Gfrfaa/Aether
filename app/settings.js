// Both settings hosts use the same controls, validation and save behavior.
const separateSettings = document.body.classList.contains("settings-window");
let page = "";
// The window keeps a page's head above what scrolls (app/settings.html). In
// the bar the head scrolls with its page.
const fixedHead = separateSettings ? $("head") : null;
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
    problem(tr(reason(error)));
    throw error;
  }
};
const quietly = (fn) => (value) => attempt(fn)(value).catch(() => {});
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
      title,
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
// What the last test said, drawn again with the page until it is left.
const accessTest = { busy: false, text: "", kind: "" };
async function testAccess() {
  if (accessTest.busy) return;
  Object.assign(accessTest, { busy: true, text: "", kind: "" });
  redraw("access");
  try {
    prefs.permissions = await sky.invoke("testAccess");
    const off = accessRows().find((row) => row.off);
    Object.assign(accessTest, {
      text: off
        ? tr("Tested just now. {name} is off.", { name: off.title })
        : tr("Tested just now. Everything works."),
      kind: off ? "warn" : "ok",
    });
  } catch (error) {
    Object.assign(accessTest, { text: tr(reason(error)), kind: "warn" });
  }
  accessTest.busy = false;
  redraw("access");
}
// Access changes in System Settings. Notice when people come back. Only then is
// the page drawn again: the press that brings this window to the front also
// lands on a row of it.
async function watchAccess() {
  const next = await sky.invoke("settings");
  if (JSON.stringify(next.permissions) !== JSON.stringify(prefs.permissions))
    applyPrefs(next);
}
window.addEventListener("focus", () => {
  if (["access", "permissions", "main"].includes(page))
    watchAccess().catch(() => {});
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
// While Claude Code's sign-in waits, whatever page was drawn since. A second
// Connect would start a second one.
let signingIn = false;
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
    buttons.push(
      btn(
        "pri",
        tr(signingIn ? "Waiting for sign-in…" : "Connect Claude"),
        quietly(async () => {
          signingIn = true;
          redraw("ai", "claude");
          try {
            await ready(await sky.invoke("connectClaude"));
          } finally {
            signingIn = false;
            redraw("ai", "claude");
          }
        }),
        { disabled: signingIn },
      ),
    );
    // Shown only while the sign-in waits. It ends `claude auth login`.
    if (signingIn)
      buttons.push(
        btn(
          "sec.sm",
          tr("Cancel"),
          quietly(() => sky.invoke("cancelClaudeLogin")),
        ),
      );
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

// The first page (D31, SET-6): six groups, each with its state in one line.
// A state is [words, amber]; amber when something in the group is off.
const joined = (keys) => keys.join(prefs.platform === "darwin" ? " " : " + ");
const service = () => tr(serviceName(prefs.provider));
const small = (text) => text.charAt(0).toLowerCase() + text.slice(1);
const canGet = {
  pictures: "screen pictures",
  notes: "notes",
  search: "web search",
  names: "button names",
  video: "video",
  instructions: "instructions",
  skills: "skills",
  voice: "your voice",
};
const getNames = (names) =>
  names
    .filter((name) => canGet[name])
    .map((name) => tr(canGet[name]))
    .join(", ");
// When Aether asks (ASK), whatever access is on or off.
const askLine = () =>
  ({
    never: [tr("Rarely asks before acting"), true],
    all: [tr("Asks before every click and keystroke")],
  })[prefs.reviewMode] || [tr("Asks before moving, sending, buying, deleting")];
const groups = {
  ai: [
    "chat",
    () => {
      if (!prefs.configured) return [tr("Not set up yet"), true];
      if (prefs.provider !== "claude") return [aiLine()];
      const [label, , ok] = claudeState();
      return [
        tr("Claude, {state}", { state: small(tr(label)) }),
        !ok && !!claudeStates[prefs.claude],
      ];
    },
  ],
  voice: [
    "mic",
    () =>
      !prefs.voice
        ? [tr("Off. You can still type"), true]
        : accessRows()[0].off
          ? [tr("On, but the microphone is off"), true]
          : prefs.hears === "ai"
            ? [tr("On. {service} hears you", { service: service() })]
            : [
                tr("On. Speech becomes text on {computer}", {
                  computer: here(),
                }),
              ],
  ],
  permissions: [
    "shield",
    () => {
      const off = accessRows().find((row) => row.off);
      const [asks, never] = askLine();
      if (!off) return [asks, never];
      const line = tr("{name} is off", { name: off.title });
      return [never ? asks + ". " + line : line, true];
    },
  ],
  start: [
    "display",
    () => {
      const [updates, off] = updateLine();
      const login =
        prefs.startAtLoginAvailable &&
        tr(prefs.startAtLogin ? "Opens at login" : "Doesn’t open at login");
      return [[login, updates].filter(Boolean).join(". "), off];
    },
  ],
  keys: [
    "keys",
    () =>
      prefs.stopShortcutKeys && !prefs.stopShortcutKeys.length
        ? [tr("No keys stop everything"), true]
        : prefs.shortcutFixed
          ? [tr("Your desktop’s own shortcut opens Aether")]
          : !prefs.shortcutKeys.length
            ? [tr("No keys open Aether"), true]
            : prefs.talkKeysState === "taken"
              ? [tr("Another app uses the push-to-talk keys"), true]
              : [
                  tr("{keys} opens Aether", {
                    keys: joined(prefs.shortcutKeys),
                  }),
                ],
  ],
  privacy: ["lock", () => [privacyLine()]],
};
// Only what main really knows: a look that found nothing newer says so.
function updateLine() {
  if (prefs.updateProgress) return [prefs.updateProgress];
  if (prefs.updateWaiting)
    return [
      tr("Aether {version} is available", { version: prefs.updateWaiting }),
    ];
  const checks = prefs.updatesOn && prefs.packaged;
  if (checks && !prefs.automaticUpdates)
    return [
      tr(
        prefs.updatesNewest
          ? "Up to date. Automatic updates are off"
          : "Updates are off",
      ),
      true,
    ];
  if (prefs.updatesNewest) return [tr("Up to date")];
  if (!checks) return [tr("Doesn’t check for updates yet")];
  return [tr("Checks for updates every day")];
}
// What the AI can get besides the request (SET-7). main.js names each from the
// switch or check that decides it (aiGets), so this line can't promise more.
function nothingGoes() {
  if (!prefs.configured) return tr("Nothing goes out until you choose an AI");
  if (
    prefs.provider === "claude" &&
    ["notSignedIn", "notInstalled", "otherSignIn", "disconnected"].includes(
      prefs.claude,
    )
  )
    return tr("Nothing goes to Claude until it’s connected");
}
function privacyLine() {
  const nothing = nothingGoes();
  if (nothing) return nothing;
  if (!prefs.gets)
    return tr("Checking what {service} can get…", { service: service() });
  return prefs.gets.length
    ? tr("{service} can get: {list}", {
        service: service(),
        list: getNames(prefs.gets),
      })
    : tr("Nothing extra goes to {service}", { service: service() });
}
const group = (name) => {
  const [mark, state] = groups[name];
  const [text, off] = state();
  return tagged(
    h(
      "button.ln.hm",
      { onclick: () => go(name), "data-page": name },
      h("span.ic", null, draw(mark)),
      words(tr(titles[name][0]), text, off),
      h("span.r", null, draw("go")),
    ),
    tr(titles[name][0]),
    text,
  );
};

// Search (SET-8). It reads what each row says about itself (tagged in ui.js)
// from the same functions that draw the pages, so what isn't shown isn't
// found, and it never changes a setting. The person's own lists (words, notes,
// skills, stored entries) aren't settings and aren't searched.
// A page behind another one is searched only while that one offers it.
const searched = [
  ["ai", "ai", "switch"],
  ["voice", "voice", "speechmodel", "speechpause"],
  ["permissions", "permissions", "ask", "access", "offers"],
  ["start", "start", "updates", "setup"],
  ["keys", "keys", "commands"],
  ["privacy", "privacy"],
];
let query = "";
let homes, finder, index;
// The rows and buttons a page returned, also those inside a pair or a list.
const rowsOf = (nodes) =>
  nodes
    .flat()
    .filter(Boolean)
    .flatMap((node) =>
      node.about ? [node] : node.className === "two" ? [...node.children] : [],
    )
    .filter((node) => node.about && !node.hidden);
const plain = (text) => text.toLowerCase().replace(/[’‘]/g, "'");
// What can be found: each home, and the rows of its pages. Made when a search
// begins and when something changes, not for every letter.
const searchIndex = () =>
  searched.map(([home, ...names]) => {
    const own = rowsOf(pages[home]());
    const offers = own.map((node) => node.getAttribute("data-page"));
    return {
      home,
      rows: names.flatMap((page) =>
        (page === home
          ? own
          : offers.includes(page)
            ? rowsOf(pages[page]())
            : []
        ).map(({ about }) => ({ about, page })),
      ),
    };
  });
function findSettings(text) {
  const wanted = plain(text).split(/\s+/).filter(Boolean);
  const fits = (...parts) => {
    const all = plain(parts.filter(Boolean).join(" "));
    return wanted.every((word) => all.includes(word));
  };
  const found = [];
  for (const { home, rows } of (index ??= searchIndex())) {
    const place = tr(titles[home][0]);
    if (fits(place))
      found.push({ about: { title: place }, page: home, top: 1 });
    const seen = new Set();
    for (const { about, page } of rows) {
      const { title, detail, also } = about;
      // A list of examples shows the one that fits.
      const example = also?.find((line) => fits(line));
      if (seen.has(title) || !(fits(title, detail) || example)) continue;
      seen.add(title);
      found.push({ about, page, place, example, top: fits(title) });
    }
  }
  return found.sort((a, b) => b.top - a.top);
}
const result = ({ about, page, place, example }) =>
  opens(
    about.title,
    [place, example].filter(Boolean).join(". "),
    () => go(page, about.title),
    { value: about.value && tr(about.value) },
  );
function search(text) {
  // Values other pages only read when they open, once per search.
  if (text && !query) loadValues("setup", "keys", "privacy");
  const goesOn = !!query;
  query = text;
  drawHomes(goesOn);
}
// `goesOn`: only the words of the search changed.
function drawHomes(goesOn = false) {
  if (!goesOn) index = null;
  homes ??= h("div.homes");
  finder?.show(query);
  const found = query.trim() ? findSettings(query) : null;
  const none =
    found?.length === 0 &&
    tr("No setting called “{query}”. Clear the search to see all six groups.", {
      query: query.trim(),
    });
  finder?.say(
    none ||
      (found ? tr("{count} settings found", { count: found.length }) : ""),
  );
  homes.replaceChildren(
    ...(none
      ? [tip(none)]
      : found
        ? found.map(result)
        : [
            ...Object.keys(groups).map(group),
            h(
              "p.foot1",
              null,
              tr("Aether {version}", { version: prefs.version }),
            ),
          ]),
  );
  return homes;
}
// One field for as long as Settings is there, so what is being typed stays.
function searchField() {
  if (finder) return finder;
  const field = h("input.find", {
    placeholder: tr("Search settings"),
    "aria-label": tr("Search settings"),
    maxlength: 60,
    autocomplete: "off",
    spellcheck: "false",
  });
  const clear = round("", tr("Clear"), "close", () => {
    search("");
    field.focus();
  });
  const status = h("span.sr", { role: "status" });
  field.oninput = () => search(field.value);
  field.onkeydown = (event) => {
    if (event.key !== "Enter" || event.isComposing || !query.trim()) return;
    event.preventDefault();
    homes.children[0].onclick?.();
  };
  finder = h(".srch", { role: "search" }, draw("find"), field, clear, status);
  finder.show = (text) => {
    if (field.value !== text) field.value = text;
    clear.hidden = !text;
  };
  finder.say = (text) => {
    if (status.textContent !== text) status.textContent = text;
  };
  finder.show(query);
  return finder;
}
// How many notes, skills and so on: asked when a page or the search shows it.
const loadValues = (...names) => {
  if (names.includes("setup") && separateSettings && !setupView.rows)
    loadSetup();
  if (names.includes("keys")) {
    if (skillsAvailable()) loadSkills();
    if (hasServers()) serverAct("list");
  }
  if (names.includes("privacy")) {
    if (notesAvailable()) loadNotes();
    if (storedAvailable()) loadStored();
  }
};
const count = (number, one, many) =>
  number === undefined
    ? undefined
    : !number
      ? tr("None")
      : number === 1
        ? tr(one)
        : tr(many, { count: number });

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
  return [
    section(
      "speechwords",
      tr("Word hints"),
      count(prefs.speechWords.length, "1 word", "{count} words"),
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
// Draw the open page again, but keep the place and the focused control.
// `names`: only while one of these is open, or the search shows their rows.
const controls = () =>
  [fixedHead, $("settings")]
    .filter(Boolean)
    .flatMap((from) => [
      ...from.querySelectorAll("[role=heading], button, input, textarea"),
    ]);
function redraw(...names) {
  if (names.length && !names.includes(page) && !(page === "main" && query))
    return;
  const top = $("settings").scrollTop;
  const at = controls().indexOf(document.activeElement);
  // Words of a note that aren't saved yet (noteAct empties a field it saved).
  const typed =
    ["notes", "note"].includes(page) &&
    $("settings").querySelector("input.find")?.value;
  if (page === "main") drawHomes();
  else {
    const [title, back] = titles[page];
    draw1(title, back, pages[page]());
  }
  const field =
    typeof typed === "string" && $("settings").querySelector("input.find");
  if (field) field.value = typed;
  $("settings").scrollTop = top;
  if (aim() || at < 0) return;
  // A button that is off now can't have the keyboard: the next one does, or Back.
  const all = controls();
  const next = all.slice(at).find((node) => !node.disabled) ?? all[0];
  next?.focus({ preventScroll: true });
}
// The row a search result or an old page name asked for. It may come later,
// when the page has read what it shows.
let wantedRow = "";
let drawn = [];
function aim() {
  const node =
    wantedRow && rowsOf(drawn).find(({ about }) => about.title === wantedRow);
  if (!node) return false;
  wantedRow = "";
  const inside =
    node.tag === "button" || node.matches?.("button")
      ? node
      : (node.querySelector?.("[aria-checked=true], button") ?? node);
  if (inside === node && !node.onclick) node.setAttribute("tabindex", "-1");
  inside.focus({ focusVisible: true });
  return true;
}
const problem = (text) => {
  $("settings").querySelector(".problem")?.remove();
  $("settings").append(h("p.problem", { role: "alert" }, text));
};
// The English voices Windows has on this computer. Only local ones are
// listed, so nothing said here can reach a cloud voice.
const windowsVoices = () =>
  speak.englishVoices(globalThis.speechSynthesis?.getVoices?.());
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
// one fixed sentence, and a note when Windows has no English voice.
function speakingVoice() {
  const voices = windowsVoices();
  const note = tip("");
  note.hidden = true;
  const test = btn("sec", tr("Test voice"), () => {
    const text = tr("This is how Aether sounds.");
    const pick = speak.voiceFor(windowsVoices(), {
      text,
      name: prefs.speechVoice || "",
    });
    stopVoiceTest();
    if (typeof speaker !== "undefined" && speaker.speaking) return;
    note.hidden = !!pick;
    note.className = "tip warn";
    if (!pick) {
      note.textContent = tr(
        "No English voice on this computer. Add one in Windows Settings under Time & language.",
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
  return [
    h(".lab", null, tr("Voice that speaks")),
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
          "Windows lists no English voice on this computer yet. Replies stay on screen.",
        ),
        "warn",
      ),
    two(test),
    note,
  ];
}
// Windows may list its voices after this page opened: draw the row again.
globalThis.speechSynthesis?.addEventListener?.("voiceschanged", () => {
  if (page === "voice" && !recording) redraw();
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
};
const setupStates = {
  done: "Done",
  unavailable: "Not available yet",
  optional: "Optional",
};
const setupGb = (bytes) => (bytes / 1e9).toFixed(1) + " GB";
const redrawSetup = () => redraw("setup");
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
  redraw("servers", "keys");
}
function serverRows() {
  const list = setupView.servers;
  const out = [];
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
const redrawStored = () => redraw("data", "datalist", "privacy");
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

// The Offers page (PROACT-10, app/suggest-wiring.js): main says what it shows,
// each time it opens and after Allow again. Delete all is the Stored data
// channel's, which asks in the approval window.
const offerView = { page: null, note: "", warn: false };
const offersAvailable = () =>
  separateSettings && typeof sky.offers === "function";
async function offerAct(act = "view", id) {
  if (!offersAvailable()) return;
  try {
    offerView.page = await sky.offers(act, id);
    if (act !== "view")
      Object.assign(offerView, {
        note: offerView.page?.problem || "",
        warn: true,
      });
  } catch {
    Object.assign(offerView, {
      page: null,
      note: tr("Couldn’t read what Aether keeps."),
      warn: true,
    });
  }
  redraw("permissions", "offers");
}
async function deleteOffers() {
  await storedAct("clear", "offers");
  Object.assign(offerView, { note: storedView.note, warn: storedView.warn });
  await offerAct();
}
const clock = (minute) =>
  Math.floor(minute / 60) + ":" + String(minute % 60).padStart(2, "0");
const quietText = ([from, to], start = clock(from)) =>
  from === to
    ? tr("No quiet hours")
    : tr("{from} to {to}", { from: start, to: clock(to) });
const quietChoices = [
  [1320, 420],
  [1260, 480],
  [0, 360],
  [0, 0],
];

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
const redrawSkills = () => redraw("skills", "skill", "keys");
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
const noteView = {
  rows: null,
  on: true,
  open: null,
  note: "",
  warn: false,
  about: "",
  // Whether the chat may offer to remember something, and how often it was told
  // no (MEMORY-15, MEMORY-16).
  suggest: true,
  refused: 0,
  // About me as it is being typed, until it is saved.
  draft: null,
};
const notesAvailable = () =>
  separateSettings && typeof sky.notes === "function";
const noteTip = () =>
  noteView.note && tip(noteView.note, noteView.warn ? "warn" : "");
const maxNotes = 200;
const maxAbout = 600;
const maxRefused = 500;
// About me: the field, how much of it is used and, once it differs from what is
// kept, Discard and Save.
function aboutRows() {
  const area = h("textarea.area.about", {
    "aria-label": tr("About me"),
    placeholder: tr(
      "For example: I make Roblox games in Luau. Explain things simply.",
    ),
    maxlength: maxAbout,
    dir: "auto",
    disabled: !noteView.on,
  });
  area.saved = noteView.about;
  area.value = noteView.draft ?? noteView.about;
  const used = tip("");
  const save = two(
    btn("sec", tr("Discard"), () => {
      area.value = noteView.about;
      area.oninput();
      $("settings").querySelector(".unsaved")?.remove();
      area.focus();
    }),
    btn(
      "pri",
      tr("Save"),
      async () => {
        const done = await noteAct("notes", "about", undefined, area.value);
        if (done?.ok) $("settings").querySelector("textarea")?.focus();
      },
      { disabled: !noteView.on },
    ),
  );
  const show = () => {
    used.textContent = tr(
      noteView.on
        ? "Goes with your requests to Claude. Don’t write passwords or keys on this page. {used} of {max} characters."
        : "Not sent while notes are off. {used} of {max} characters.",
      { used: area.value.length, max: maxAbout },
    );
    save.hidden = area.value === noteView.about;
  };
  area.oninput = () => {
    noteView.draft = area.value === noteView.about ? null : area.value;
    show();
  };
  show();
  return [h(".lab", null, tr("About me")), area, used, save];
}
const redrawNotes = () => redraw("notes", "note", "privacy");
async function loadNotes() {
  try {
    const list = await sky.notes("list");
    noteView.rows = list?.ok ? list.rows : null;
    if (list?.ok)
      Object.assign(noteView, {
        on: list.on !== false,
        about: list.about ?? "",
        suggest: list.suggest !== false,
        refused: list.refused ?? 0,
      });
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
// all and export, which go through Stored data, and "refusals" for deleting what
// the person said no to, which goes there too.
async function noteAct(channel, act, id, value) {
  if (noteBusy) return;
  noteBusy = true;
  let result;
  try {
    result =
      channel !== "notes"
        ? await sky.store(act, channel === "store" ? "notes" : channel, id)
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
  // Words typed while it was saving stay, unsaved.
  if (act === "about" && result?.ok && noteView.draft === value)
    noteView.draft = null;
  if (act === "add" && result?.ok) {
    const field = $("settings").querySelector("input.find");
    if (field) field.value = "";
  }
  await loadNotes();
  return result;
}

// A typed “watch” (PRODUCT.md, WATCH-1) is for Claude, on Windows.
const watches = () => prefs.provider === "claude" && prefs.platform === "win32";
const pages = {
  main: () => [drawHomes()],
  permissions() {
    const off = accessRows().find((row) => row.off);
    return [
      section("ask", tr("Ask before"), askLine()[0], {
        value: tr(
          { all: "Every step", never: "Never" }[prefs.reviewMode] ||
            "When it matters",
        ),
        warn: askLine()[1],
      }),
      section(
        "access",
        tr("Access"),
        off ? tr("{name} is off", { name: off.title }) : tr("Everything is on"),
        { warn: !!off },
      ),
      // Aether offers something on Windows only: it needs the orb.
      prefs.platform === "win32" &&
        toggles(
          tr("Offer help"),
          tr(
            "A morning brief, next steps, warnings and habits. Up to 10 a day, only shown until you click. To notice what you often ask, Aether keeps the times and a secret code for each request, not your words. All on this PC.",
          ),
          prefs.offers,
          attempt(async (on) => {
            await set("offers", on);
            await offerAct();
          }),
        ),
      prefs.platform === "win32" &&
        prefs.offers &&
        offersAvailable() &&
        section(
          "offers",
          tr("Offers"),
          prefs.quietHours[0] === prefs.quietHours[1]
            ? tr("No quiet hours")
            : tr("Quiet from {hours}", { hours: quietText(prefs.quietHours) }),
          {
            value:
              offerView.page &&
              tr("{count} of {most} today", {
                count: offerView.page.today,
                most: offerView.page.most,
              }),
          },
        ),
      toggles(
        tr("Slower mouse"),
        tr("So you can follow along"),
        prefs.slow,
        attempt((on) => set("slow", on)),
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
    ];
  },
  offers() {
    const view = offerView.page;
    const note =
      offerView.note && tip(offerView.note, offerView.warn ? "warn" : "");
    if (!view) return [note || tip(tr("Looking…"))];
    const day = (at) =>
      new Date(at).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "long",
      });
    const time = (at) => {
      const then = new Date(at);
      const today = then.toDateString() === new Date().toDateString();
      const words = clock(then.getHours() * 60 + then.getMinutes());
      return today ? words : day(at) + ", " + words;
    };
    return [
      note,
      row(
        tr("{count} of {most} today", { count: view.today, most: view.most }),
        view.held &&
          tr("Last held back at {time}: {why}", {
            time: time(view.held.at),
            why: view.held.why,
          }),
      ),
      section(
        "quiet",
        tr("Quiet hours"),
        prefs.quietHours[0] === prefs.quietHours[1]
          ? tr("Offers can come at any hour")
          : tr("No offers then"),
        { value: quietText(prefs.quietHours) },
      ),
      view.lost &&
        tip(
          tr(
            "Aether’s own list was damaged on {day}, so every Never from before is gone. The damaged copy is kept as {name}.",
            { day: day(view.lost.at), name: view.lost.name },
          ),
          "warn",
        ),
      view.habits.length > 0 && h(".lab", null, tr("Offered at their time")),
      ...view.habits.map(({ id, title, detail }) =>
        row(
          title,
          detail,
          btn("sec.sm", tr("Remove"), () => offerAct("remove", id), {
            "aria-label": tr("Remove {name}", { name: title }),
          }),
        ),
      ),
      view.never.length > 0 && h(".lab", null, tr("You said Never")),
      ...view.never.map(({ id, title, at }) =>
        row(
          title,
          day(at),
          btn("sec.sm", tr("Allow again"), () => offerAct("again", id), {
            "aria-label": tr("Allow {name} again", { name: title }),
          }),
        ),
      ),
      two(btn("sec", tr("Delete all of this…"), deleteOffers)),
      tip(
        tr(
          "To notice what you often ask, Aether keeps the times and a secret code for each request for 14 days. All of it stays on {computer}. Claude gets a habit’s words only when you press Do it.",
          { computer: here() },
        ),
      ),
    ];
  },
  quiet() {
    const [from, to] = prefs.quietHours;
    return [
      choices(
        tr("Quiet hours"),
        quietChoices.map((hours, i) => ({
          value: String(hours),
          title: quietText(hours, hours[0] ? undefined : tr("Midnight")),
          detail: hours[0] === hours[1] && tr("Offers can come at any hour"),
          badge: !i && tr("Suggested"),
        })),
        String([from, to]),
        attempt(async (value) => {
          const [start, end] = value.split(",").map(Number);
          await set("quietFrom", start);
          await set("quietTo", end);
        }),
      ),
      tip(tr("Hours you choose also rest Aether’s other notifications.")),
    ];
  },
  start() {
    const places =
      prefs.platform === "darwin" ? ["Menu bar", "Dock"] : ["Tray", "Taskbar"];
    return [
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
      section("updates", tr("Updates"), updateLine()[0], {
        warn: updateLine()[1],
      }),
      separateSettings &&
        prefs.platform === "win32" &&
        section(
          "setup",
          tr("Set up"),
          tr("Claude, voice, local models and what this PC still needs"),
        ),
      opens(tr("Set up again"), tr("Goes through the first steps"), () =>
        sky.invoke("openSetup", "welcome").catch(fail),
      ),
    ];
  },
  keys() {
    const taken = prefs.talkKeysState === "taken";
    const stops = prefs.stopShortcutKeys || [];
    const none = !prefs.shortcutKeys.length && !prefs.shortcutFixed;
    return [
      h(".lab", null, tr("Keys")),
      section(
        "shortcut",
        tr("Shortcut"),
        tr(none ? "No keys open Aether" : "Opens and closes Aether"),
        {
          value: prefs.shortcutFixed
            ? ""
            : joined(prefs.shortcutKeys) || tr("Not set"),
          warn: none,
        },
      ),
      !prefs.wayland &&
        section(
          "talk",
          tr("Push to talk"),
          taken
            ? tr("Another app uses these keys")
            : tr("Press, speak, press again to send"),
          {
            value: joined(prefs.talkKeysLabels || []) || tr("Not set"),
            warn: taken,
          },
        ),
      // A line to read: the keys registered now, never the ones hoped for.
      row(
        tr("Stop everything"),
        tr("From any app. Esc stops a task"),
        joined(stops) || tr("Not set"),
      ),
      h(".lab", null, tr("Things Aether can do")),
      section(
        "commands",
        tr("What you can say"),
        tr("Quick commands that skip your AI"),
      ),
      skillsAvailable() &&
        section("skills", tr("Skills"), tr("Saved ways of doing a job"), {
          value: count(skillView.rows?.length, "1", "{count}"),
        }),
      hasServers() &&
        prefs.platform === "win32" &&
        section(
          "servers",
          tr("Tool servers"),
          tr("Programs that give Aether more tools"),
          { value: count(setupView.servers?.length, "1", "{count}") },
        ),
    ];
  },
  // What can go to the AI, then what stays here (SET-7). Notes, video and web
  // search only ever go to Claude.
  privacy() {
    const claudes = prefs.provider === "claude";
    const gets = prefs.gets || [];
    const extra = gets.filter((name) =>
      ["instructions", "skills", "voice"].includes(name),
    );
    const notes =
      notesAvailable() &&
      section(
        "notes",
        tr("My notes"),
        tr("Claude gets About me and up to 5 notes that fit"),
        {
          value:
            noteView.rows && !noteView.on
              ? tr("Off")
              : count(noteView.rows?.length, "1 note", "{count} notes"),
          // What is on its page, so search finds it. The notes themselves
          // are not searched.
          also: [
            tr("Use my notes"),
            tr("About me"),
            tr("Suggest things to remember"),
          ],
        },
      );
    const stays = [
      !claudes && notes,
      // Only the Settings window has a way to the store (settings-preload.js).
      storedAvailable() &&
        section(
          "data",
          tr("Stored data"),
          tr("Task history, schedules and saved steps"),
          {
            value: count(
              storedView.summary?.total,
              "1 entry",
              "{count} entries",
            ),
          },
        ),
    ].filter(Boolean);
    return [
      h(
        ".lab",
        null,
        tr("Can go to {service}", {
          service: prefs.configured ? service() : tr("your AI"),
        }),
      ),
      tip(
        nothingGoes() ||
          [
            !prefs.gets
              ? privacyLine()
              : gets.includes("pictures")
                ? tr("Your request, and screen pictures when it needs to look.")
                : tr(
                    "Your request, in words. {service} can’t see your screen yet.",
                    { service: service() },
                  ),
            extra.length && tr("Also: {list}.", { list: getNames(extra) }),
          ]
            .filter(Boolean)
            .join(" "),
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
      claudes &&
        toggles(
          tr("Let Claude search the web"),
          tr(
            "For facts Claude doesn’t know or that change, like a game’s characters. What it searches for can include words from your screen or notes. If it doesn’t search, start with “look up”.",
          ),
          prefs.searchWeb,
          attempt((on) => set("searchWeb", on)),
        ),
      prefs.controlNames &&
        prefs.provider !== "minicpm" &&
        toggles(
          tr("Share button names"),
          tr("Helps your AI find things. Names can include private text."),
          prefs.shareControls,
          attempt((on) => set("shareControls", on)),
        ),
      claudes && notes,
      stays.length > 0 &&
        h(".lab", null, tr("Stays on {computer}", { computer: here() })),
      ...stays,
    ];
  },
  servers: () => serverRows(),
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
  // My notes (M2, PRODUCT MEMORY-10 to MEMORY-14): About me, the switch, a
  // field to add a note, every note (private ones marked), Export and Delete
  // all.
  notes() {
    const rows = noteView.rows;
    if (!rows) return [noteTip() || tip(tr("Looking…"))];
    const full = rows.length >= maxNotes;
    const field = h("input.find", {
      placeholder: tr("Add a note, like “I use a controller”"),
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
      ...aboutRows(),
      toggles(
        tr("Use my notes"),
        tr(
          noteView.on
            ? "Claude gets About me and up to 5 notes that fit."
            : "Off. Claude gets no notes and no About me.",
        ),
        noteView.on,
        attempt((on) => noteAct("notes", on ? "on" : "off")),
      ),
      toggles(
        tr("Suggest things to remember"),
        tr(
          noteView.on
            ? "From what you type in the chat, if you say yes."
            : "Off, because notes are off.",
        ),
        noteView.on && noteView.suggest,
        attempt((on) => noteAct("notes", "suggest", undefined, on)),
        { disabled: !noteView.on },
      ),
      noteView.refused > 0 &&
        opens(
          tr("Forget what I said no to"),
          tr(
            noteView.refused >= maxRefused
              ? "The list is full, so Aether suggests nothing. Clear it to go on"
              : "Then Aether may ask about it again",
          ),
          () => noteAct("refusals", "clear"),
          { value: String(noteView.refused) },
        ),
      h(".lab", null, tr("Notes")),
      field,
      two(btn("sec", tr("Add"), add, { disabled: !noteView.on || full })),
      full && tip(tr("You have 200 notes. Remove one first.")),
      ...rows.map((row) =>
        opens(
          row.note,
          row.private
            ? tr("Private: only you see it")
            : row.yes
              ? tr("You said yes on {date}", {
                  date: new Date(row.at).toLocaleDateString("en", {
                    day: "numeric",
                    month: "long",
                  }),
                })
              : tr("You wrote this"),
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
      tip(tr("Kept only on {computer}, in plain text.", { computer: here() })),
      rows.length > 0 &&
        two(
          btn("sec", tr("Export…"), () => noteAct("store", "export")),
          btn("sec", tr("Delete all…"), () => noteAct("store", "clear")),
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
    const chat = prefs.provider === "chatgpt";
    const list = chat
      ? chatModels.map((m) => ({ ...m, connection: "chatgpt" }))
      : (serviceFor(prefs.provider)?.models || []).filter(
          (m) => !m.live || m.id === prefs.model,
        );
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
      ...(prefs.provider === "claude"
        ? [
            ...claudeRows(),
            row(
              tr("Effort"),
              tr("Smart uses more of your plan"),
              segments(
                tr("Effort"),
                [
                  ["fast", tr("Quick")],
                  ["standard", tr("Normal")],
                  ["strongest", tr("Smart")],
                ],
                prefs.brainTier,
                attempt((value) => set("brainTier", value)),
              ),
            ),
          ]
        : []),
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
      section(
        "instructions",
        tr("Instructions"),
        tr("How Aether should work with you"),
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
      prefs.voice &&
        toggles(
          tr("Start listening when the bar opens"),
          prefs.hears === "ai" &&
            tr(
              "Your voice and screen go to {service} until you stop. This can cost money.",
              { service: tr(serviceName(prefs.provider)) },
            ),
          prefs.autoListen,
          attempt((on) => set("autoListen", on)),
        ),
      hearing(),
      prefs.voice && h(".lab", null, tr("How it hears you")),
      ...speechRows(),
      h(".lab", null, tr("Speak replies")),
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
      ...(prefs.meeting
        ? [
            h(".lab", null, tr("Meetings")),
            opens(
              tr("Help in a meeting…"),
              tr(
                "Hears a call and shows short answers. Only from Start to Stop",
              ),
              quietly(() => sky.invoke("openMeeting")),
            ),
          ]
        : []),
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
        redraw();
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
        redraw();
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
            detail: tr(
              "Aether acts without checking with you. A few things still ask, like an address you didn’t name.",
            ),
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
    const { busy, text, kind } = accessTest;
    return [
      ...accessRows().map((r) => r.node),
      tip(
        text || tr("The test stays on {computer}.", { computer: here() }),
        kind,
      ),
      two(btn("sec", tr(busy ? "Testing…" : "Test everything"), testAccess)),
    ];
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
  commands() {
    const examples = [
      ["“Scroll down”", "Any page"],
      ["“Open Calculator”", "Any app"],
      [
        prefs.platform === "darwin"
          ? "“Press Command + A”"
          : "“Press Ctrl + A”",
        "Any keys",
      ],
      ["“Type Hello”", "Where you’re typing"],
      ["“Show numbers”", "Then “Click 6”"],
      ["“Point to the Search button”", ""],
      ["“Take a screenshot”", "To the clipboard"],
      ["“Record 10”", "Seconds of video"],
    ].map(([say, what]) => [say, tr(what)]);
    return [
      tagged(
        h(
          ".cmds",
          null,
          ...examples.map(([say, what]) =>
            h("div", null, h("bdi", null, say), h("span", null, what)),
          ),
        ),
        tr("What you can say"),
        "",
        "",
        examples.map((example) => example.filter(Boolean).join(": ")),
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
            go("ai");
          }),
        btn(
          "pri",
          tr("Save"),
          quietly(async () => {
            await set("preferences", area.value);
            go("ai");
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
        out.push(h(".lab", null, tr(setupGroups[(group = item.group)])));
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
          "Kept only on {computer}. Three things here can go to Claude: About me, your notes that fit a request, except private ones, and skills that are on. Aether adds no passwords, pictures, window titles or file paths by itself. Your notes hold what you wrote.",
          { computer: here() },
        ),
      ),
      summary.chats > 0 &&
        tip(
          tr(
            "Your chats ({count}) are kept too, in the chat window. Export everything leaves them out, and Delete everything takes them.",
            { count: summary.chats },
          ),
        ),
      summary.habits > 0 &&
        tip(
          tr(
            "What Aether keeps for habits is in Permissions, Offers. Export everything leaves it out, and Delete everything takes it.",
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
      new Date(at).toLocaleString("en", {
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
// Page names that are gone, and the page and row they open now (SET-9).
const aliases = { more: ["privacy", "Let Claude watch video"] };
const titles = {
  permissions: ["Permissions", "main"],
  start: ["Start and updates", "main"],
  keys: ["Shortcuts and skills", "main"],
  privacy: ["Privacy and data", "main"],
  servers: ["Tool servers", "keys"],
  setup: ["Set up", "start"],
  data: ["Stored data", "privacy"],
  skills: ["Skills", "keys"],
  notes: ["My notes", "privacy"],
  note: ["Note", "notes"],
  // The skill that is open, by its own name.
  get skill() {
    return [skillView.open?.name || "Skills", "skills"];
  },
  // The collection that is open, by its own name.
  get datalist() {
    return [storedView.list?.label || "Stored data", "data"];
  },
  ai: ["AI", "main"],
  models: ["More models", "ai"],
  switch: ["Switch AI", "ai"],
  claude: ["Claude", "switch"],
  voice: ["Voice", "main"],
  speechwords: ["Word hints", "voice"],
  speechmodel: ["Speech model", "voice"],
  speechpause: ["Pause before sending", "voice"],
  ask: ["Ask before", "permissions"],
  offers: ["Offers", "permissions"],
  quiet: ["Quiet hours", "offers"],
  access: ["Access", "permissions"],
  shortcut: ["Shortcut", "keys"],
  talk: ["Push to talk", "keys"],
  commands: ["What you can say", "keys"],
  instructions: ["Instructions", "ai"],
  updates: ["Updates", "start"],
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
  const old = page === "talk" ? prefs.talkKeysLabels : prefs.shortcutKeys;
  draw1(
    page === "talk" ? "Push to talk" : "Shortcut",
    page,
    result.keys?.length ? caps(result.keys) : caps([]),
    tip(
      result.error === "unsuitable"
        ? tr(
            prefs.platform === "darwin"
              ? "Hold Control, Option or Command and press another key with it."
              : "Hold Ctrl or Alt and press another key with it.",
          )
        : owner
          ? tr("{app} already uses this one. Pick another.", { app: owner })
          : tr("Another app already uses this one. Pick another."),
      "warn",
    ),
    two(
      btn(
        "sec",
        old?.length ? tr("Keep {keys}", { keys: old.join(" ") }) : tr("Cancel"),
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

// Draw a page under its title. The main page has the search field there, and
// in the bar it keeps the bar on top.
function draw1(title, back, ...nodes) {
  const main = !title;
  if (!separateSettings) {
    panel.classList.toggle("paged", !main);
    if (onWindows()) setRoom();
  }
  drawn = nodes.flat().filter(Boolean);
  const head = main
    ? [
        separateSettings &&
          h(
            "span.sr",
            { role: "heading", "aria-level": "1", tabindex: "-1" },
            tr("Settings"),
          ),
        searchField(),
      ].filter(Boolean)
    : [
        h(
          ".head",
          null,
          round("", tr("Back"), "back", () => go(back)),
          h(
            "span",
            { role: "heading", "aria-level": "1", tabindex: "-1" },
            tr(title),
          ),
          !separateSettings && round("", tr("Close"), "close", closeSettings),
        ),
      ];
  fixedHead?.replaceChildren(...head);
  $("settings").replaceChildren(...(fixedHead ? [] : head), ...drawn);
}
const positions = new Map();
// `row`: the title of a row on that page to put the keyboard on.
function go(next, row = "") {
  stopVoiceTest();
  if (separateSettings && keepEditing()) return;
  if (recording || shortcutPending) cancelShortcut();
  const settings = $("settings");
  const from = page;
  const [title, back] = titles[next] || [];
  if (back === from) positions.set(from, settings.scrollTop);
  page = next;
  wantedRow = row;
  if (next === "access") accessTest.text = accessTest.kind = "";
  draw1(title, back, pages[next]());
  // Ask Claude Code again when its page opens. The answer redraws it.
  // The pages that say what Claude can get ask only when nobody has yet.
  if (
    next === "claude" ||
    (prefs.provider === "claude" &&
      (next === "ai" || (["main", "privacy"].includes(next) && !prefs.claude)))
  )
    checkClaude();
  if (next === "setup") {
    setupView.rows = null;
    loadSetup();
    // The page may be the first to ask about Claude Code.
    checkClaude().then(() => page === "setup" && loadSetup());
  }
  if (next === "servers") {
    Object.assign(setupView, { servers: null, serverNote: "" });
    serverAct("list");
  }
  loadValues(next);
  if (next === "permissions" || next === "offers") {
    if (from !== "quiet") Object.assign(offerView, { note: "", warn: false });
    offerAct();
  }
  // My notes reads the list each time its page opens.
  if (next === "notes") {
    if (from !== "note")
      Object.assign(noteView, {
        rows: null,
        note: "",
        warn: false,
        draft: null,
      });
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
  if (aim()) return;
  if (opener) return opener.focus();
  // Start at the search field or the title, so Tab reaches the controls next.
  if (separateSettings || next !== "main")
    (
      settings.querySelector("input.find") ??
      (fixedHead ?? settings).querySelector("input.find, [role=heading]")
    ).focus();
}
function openSettings(next = "main") {
  if (prefs?.wayland) return;
  if (typeof next !== "string") next = "main";
  const [name, row] = Object.hasOwn(aliases, next) ? aliases[next] : [next];
  if (separateSettings) {
    if (recording || shortcutPending || (name === page && !row)) return;
    if (keepEditing()) return;
  } else closeSheet();
  positions.clear();
  page = "";
  query = "";
  $("settings").hidden = false;
  go(Object.hasOwn(pages, name) ? name : "main", row);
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
  if (page === "main" && query) {
    search("");
    return (finder.querySelector("input.find") ?? finder).focus();
  }
  const back = titles[page]?.[1];
  if (back) go(back);
  else closeSettings();
}
// Something changed: draw the open page again, but not one with a field that
// is being typed in.
function applyPrefs(next) {
  prefs = next;
  // The in-bar page has the speaker; the Settings window has none.
  if (prefs.speak === "off" && typeof speaker !== "undefined") speaker.cancel();
  if (!separateSettings) refresh();
  if (
    !page ||
    recording ||
    shortcutPending ||
    ["instructions", "models", "speechwords", "notes", "note"].includes(page)
  )
    return;
  redraw();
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
