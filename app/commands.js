const { quickCommand } = require("./languages");
const { shortcut, systemKeys } = require("./shortcuts");
const phrases = require("./phrases.json");
const {
  windowsApps,
  isWindowsApp,
  windowsAppNames,
} = require("./windows-apps");
const folders = ["desktop", "downloads", "documents", "pictures", "videos"];
const programs = {
  calendar: ["Calendar", "outlookcal:"],
  mail: ["Mail", "mailto:"],
  calculator: ["Calculator", "calc.exe"],
  notes: ["Notes", "notepad.exe"],
  files: ["Finder", "explorer.exe"],
  browser: ["Safari", "https://www.google.com"],
  settings: ["System Settings", "ms-settings:"],
  music: ["Music", "spotify:"],
  camera: ["Photo Booth", "microsoft.windows.camera:"],
  spotify: ["Spotify", "spotify:"],
  chrome: ["Google Chrome", "chrome.exe"],
  slack: ["Slack", "slack:"],
  textedit: ["TextEdit", "notepad.exe"],
  notepad: ["TextEdit", "notepad.exe"],
};
const appNames = [
  ...new Set([
    ...Object.keys(programs),
    ...folders,
    ...(process.platform === "win32" ? windowsApps : []),
  ]),
];
// Names models often use for the same programs.
const aliases = {
  safari: "browser",
  "web browser": "browser",
  "default browser": "browser",
  "google chrome": "chrome",
  "microsoft edge": "edge",
  "microsoft word": "word",
  "microsoft excel": "excel",
  "microsoft teams": "teams",
  "visual studio code": "vscode",
  "vs code": "vscode",
  finder: "files",
  "file explorer": "files",
  "system settings": "settings",
  "system preferences": "settings",
  "photo booth": "camera",
  "apple music": "music",
};
// "Chrome", "Google Chrome.app" and "Safari" mean listed programs.
function appName(text) {
  const name = text
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/\.app$/, "");
  return Object.hasOwn(aliases, name) ? aliases[name] : name;
}
// Whisper writes a name it doesn't know as words that sound like it: "fort
// night", "Spatifio". The consonants still match. Four or more must, and only
// one app may fit. Anything less sure goes the usual way.
const consonants = (name) =>
  name
    .replace(/ph/g, "f")
    .replace(/gh/g, "")
    .replace(/c(?=[eiy])/g, "s")
    .replace(/ck|[cq]/g, "k")
    .replace(/x/g, "ks")
    .replace(/z/g, "s")
    .replace(/[^a-z0-9]|[aeiouhwy]/g, "")
    .replace(/(.)\1+/g, "$1");
function soundsLike(name) {
  const sound = consonants(name);
  if (sound.length < 4) return;
  const found = [
    ...new Set([...Object.keys(programs), ...windowsAppNames()]),
  ].filter((other) => consonants(other) === sound);
  return found.length === 1 ? found[0] : undefined;
}
// Every desktop driver accepts these chords.
const chordPattern =
  "(?:(?:primary|ctrl|alt|shift|meta)\\s*\\+\\s*){0,4}(?:[a-z0-9,./=[\\]-]|space|enter|tab|escape|backspace|delete|home|end|left|right|up|down|pageup|pagedown)";
const chordOnly = new RegExp("^" + chordPattern + "$", "i");
// Models and people spell the same keys many ways. Map every alias onto a
// canonical chord the drivers and chordPattern already accept.
const aliasKeys = {
  control: "ctrl",
  ctl: "ctrl",
  cmd: "primary",
  command: "primary",
  win: "meta",
  windows: "meta",
  super: "meta",
  os: "meta",
  gui: "meta",
  option: "alt",
  opt: "alt",
  return: "enter",
  cr: "enter",
  esc: "escape",
  del: "delete",
  bs: "backspace",
  spacebar: "space",
  "space bar": "space",
  arrowup: "up",
  arrow_up: "up",
  "arrow up": "up",
  arrowdown: "down",
  arrow_down: "down",
  "arrow down": "down",
  arrowleft: "left",
  arrow_left: "left",
  "arrow left": "left",
  arrowright: "right",
  arrow_right: "right",
  "arrow right": "right",
  pgup: "pageup",
  page_up: "pageup",
  "page up": "pageup",
  prior: "pageup",
  pgdn: "pagedown",
  page_down: "pagedown",
  "page down": "pagedown",
  next: "pagedown",
  equal: "=",
  equals: "=",
  minus: "-",
  dash: "-",
  hyphen: "-",
  comma: ",",
  period: ".",
  dot: ".",
  slash: "/",
  forwardslash: "/",
  bracketleft: "[",
  leftbracket: "[",
  bracketright: "]",
  rightbracket: "]",
};
// Empty components stay in the result so chordOnly and the drivers reject
// "+delete", "ctrl++a" and "ctrl+enter+" instead of dropping them. A literal
// plus stays unsupported: unshifted "=" types "=" on a US layout.
function normalizeShortcut(value) {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s*\+\s*/g, "+")
    .split("+")
    .map((part) => (Object.hasOwn(aliasKeys, part) ? aliasKeys[part] : part))
    .join("+");
}

// Workflows also accept these prefixes but their values are case-sensitive.
// The app's name before the rename to Aether (D23) still works.
function withoutCommandPrefix(input) {
  return input
    .replace(/^(?:hey,?\s+)?(?:a?ether|sky\s*fall|open\s*sky),?\s+/i, "")
    .replace(/^(?:please,?\s+)?(?:can|could)\s+you\s+/i, "")
    .replace(/^please,?\s+/i, "");
}
function spoken(input) {
  const text = input
    .trim()
    .toLowerCase()
    .replace(/[.!?]+$/, "")
    .trim()
    .replace(/\s+/g, " ");
  return withoutCommandPrefix(text).replace(/,? please$/, "");
}
// Hindi in Devanagari and in Latin letters. Spellings differ in the nukta
// (आवाज़, आवाज), the chandrabindu and joiners, so both sides drop them.
function hindi(input) {
  const text = input
    .normalize("NFC")
    .toLowerCase()
    .replace(/[\u093C\u200C\u200D]/gu, "")
    .replaceAll("\u0901", "\u0902")
    .replaceAll("’", "'")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/[.!?।॥]+$/u, "")
    .trim();
  return text
    .replace(
      /^(?:(?:hey|हे),? )?(?:a?ether|ईथर|sky ?fall|open ?sky|स्काई ?फॉल),? /u,
      "",
    )
    .replace(/^(?:please|कृपया),? /u, "")
    .replace(/,? (?:please|प्लीज|कृपया)$/u, "");
}
// Exact whole phrases only, as in the phrasebook for scrolling.
const hindiCommands = new Map();
for (const [command, list] of Object.entries(phrases.hi.commands))
  for (const text of list) {
    const key = hindi(text);
    if (hindiCommands.has(key) && hindiCommands.get(key) !== command)
      throw Error("Conflicting command: " + text);
    hindiCommands.set(key, command);
  }
const hindiLanguage = (language = "auto") => ["auto", "hi"].includes(language);
const stopWords = new Set([
  "stop",
  "cancel",
  "stop it",
  "stop that",
  "cancel it",
  "cancel that",
  "stop the task",
  "cancel the task",
  "stop this task",
  "cancel this task",
  "stop everything",
]);
// "Stop" and "cancel" end the current task. This only recognizes the words.
// The caller stops, the same as the stop button. It is never a desktop step.
function stopCommand(input, language = "auto") {
  if (typeof input !== "string") return;
  if (
    stopWords.has(spoken(input)) ||
    (hindiLanguage(language) && hindiCommands.get(hindi(input)) === "stop")
  )
    return { action: "stop" };
}
// "Tasks" opens the task list (Phase 7A). Handled here, never by a model,
// and never a desktop step. Korean and Chinese spellings too.
const tasksWords = new Set([
  "tasks",
  "my tasks",
  "show tasks",
  "show my tasks",
  "task list",
  "show the task list",
  "작업",
  "작업 목록",
  "任务",
  "任务列表",
]);
function tasksCommand(input) {
  if (typeof input !== "string") return false;
  return tasksWords.has(spoken(input).replace(/[。！？]+$/u, ""));
}
// “Watch 5s what happened?” (PRODUCT.md, WATCH-1): the seconds, and whatever
// follows as the question. Only app/main.js's typed command asks this. Null
// for anything else, such as “watch me”, “watch 10 things I hate” or “watch
// 1980s music”; `range` for a number of seconds Aether doesn't watch.
// Punctuation may follow the seconds, but “watch 5s.mp4” is a file.
const watchSeconds = Object.freeze({ least: 1, most: 15 });
function watchCommand(input) {
  if (typeof input !== "string") return null;
  const found =
    /^\s*watch\s+(-?\d+(?:[.,]\d+)*)\s?(s|secs?|seconds?)(?:(?:[\s,:;!?…。，：；！？、–—()\[\]"'“”‘’]|[.-](?![\p{L}\p{N}]))+(.*))?$/isu.exec(
      input,
    );
  if (!found || /^\s*watch\s+(?:1[89]|20)\d0s\b/i.test(input)) return null;
  const seconds = /^\d+$/.test(found[1]) ? Number(found[1]) : 0;
  // “Watch 10 second videos” is about videos.
  if (found[2].toLowerCase() === "second" && seconds !== 1) return null;
  if (seconds < watchSeconds.least || seconds > watchSeconds.most)
    return { range: true };
  return { seconds, question: (found[3] ?? "").trim() };
}
function hindiStep(input, language, platform) {
  if (!hindiLanguage(language)) return;
  const command = hindiCommands.get(hindi(input));
  if (!command || command === "stop") return;
  if (folders.includes(command)) return { action: "open", text: command };
  if (command === "nextwindow" || command === "previouswindow")
    return shortcut(command.replace("window", " window"), platform);
  return { action: "press", text: command };
}
// Steps local() made for the person's own words. Only these may press the
// system keys. A model's step is parsed from text, so it is never in here,
// and neither is a copy. Each entry keeps the key the step was made with:
// validate() trusts the object only while it still names that key, so a
// trusted step changed afterwards (into another system key, say) loses its
// trust. The steps aren't frozen because validate() and workflows bind()
// write to step objects.
const own = new WeakMap();
function trusted(step) {
  if (step?.action === "press" && systemKeys.includes(step.text))
    own.set(step, step.text);
  return step;
}
function stillTrusted(step) {
  return (
    own.has(step) && step.action === "press" && own.get(step) === step.text
  );
}
// validate() for a fresh copy of a step, such as the registry's rebuilt
// args. The copy may press a system key only when `from` is still the
// trusted object local() made and names the same key. Trust is given here
// and nowhere else: `trusted` itself is not exported.
function validateCopy(copy, from) {
  if (
    from &&
    stillTrusted(from) &&
    copy?.action === from.action &&
    copy.text === from.text
  )
    trusted(copy);
  return validate([copy])[0];
}
const chineseCommands = (language = "auto") =>
  ["auto", "zh", "zh-Hans", "zh-Hant"].includes(language);
const arrows = { 左: "left", 右: "right", 上: "up", 下: "down" };

function local(input, language, platform = process.platform) {
  const typed = /^type ([\s\S]+)$/i.exec(input.trimStart());
  if (typed && typed[1].trim()) return { action: "type", text: typed[1] };
  const label = /^label ([\s\S]+)$/i.exec(input.trim());
  if (label) return { action: "label", text: label[1], x: 500, y: 400 };
  if (chineseCommands(language)) {
    if (
      /^(?:打开|打開|开启|開啟) *(?:Google +)?Chrome[。！.!]?$/i.test(
        input.trim(),
      )
    )
      return { action: "open", text: "chrome" };
    const arrow = /^按下?向([左右上下])[键鍵][。！.!]?$/.exec(input.trim());
    if (arrow) return { action: "press", text: arrows[arrow[1]] };
  }
  const text = spoken(input);
  // "Open up Safari", "launch the calculator app", "hey, start Roblox for me".
  const open =
    /^(?:(?:hey|okay|ok),? )?(?:(?:can|could) you )?(open|launch|start|run|turn on|fire up|play) (?:up )?(?:(?:my|the) )?(.+?)(?: (app|folder|game))?(?:,? (?:for me|now))*$/.exec(
      text,
    );
  if (open) {
    const [, verb, words, kind] = open;
    const name = appName(words);
    const installed = platform === "win32" && isWindowsApp(name);
    if (
      verb === "play"
        ? // "Play music" is about sound, so only a game or app from the Start
          // menu counts here.
          installed &&
          !Object.hasOwn(programs, name) &&
          !windowsApps.includes(name)
        : (verb === "open" && kind !== "app" && folders.includes(name)) ||
          (kind !== "folder" &&
            !(verb !== "open" && name === "music") &&
            (Object.hasOwn(programs, name) || installed))
    )
      return { action: "open", text: name };
    const near =
      platform === "win32" &&
      kind !== "folder" &&
      !Object.hasOwn(programs, name) &&
      !installed &&
      soundsLike(name);
    if (near) return { action: "open", text: near };
  }
  const step = shortcut(text, platform) || hindiStep(input, language, platform);
  if (step) return trusted(step);
  // Keep punctuation keys (press primary+.) intact and accept key aliases.
  // Normalize and validate each candidate in order: the raw text, then
  // prefixes stripped with the literal period kept, then the spoken form.
  // An invalid candidate falls through, so negations and added actions that
  // merely contain "press ..." stay rejected.
  const key = /^press ([\s\S]+)$/i;
  const spaced = input.trim().replace(/\s+/g, " ");
  for (const candidate of [input.trim(), withoutCommandPrefix(spaced), text]) {
    const chord = key.exec(candidate);
    if (!chord) continue;
    const press = normalizeShortcut(chord[1]);
    if (chordOnly.test(press)) return { action: "press", text: press };
  }
  if (text === "click") return { action: "click" };
  const record = /^record (\d+)(?: seconds?)?$/.exec(text);
  if (record) return { action: "record", seconds: +record[1] };
  return quickCommand(input, language);
}

// Questions about this computer that Aether answers itself, with no AI
// request (PRODUCT.md DEVICE-2). Whole phrases only: anything added to one,
// such as "and close it", is not a device question and goes the usual way.
// A question names one read-only tool and carries no arguments.
const memory = "(?:memory|ram)";
const cpu = "(?:cpu|processor)";
const gpu = "(?:gpu|graphics card|graphics processor)";
const disk = "(?:disk|storage|drive|hard drive|ssd|c drive)";
const mine = "(?:my |the )?";
const show = "(?:show|check)(?: me)? " + mine;
const computer = "(?:computer|pc|laptop|windows)";
const usingAll =
  "what(?:'s| is) using (?:(?:all|so much|most) (?:of )?)?" + mine;
const deviceEnglish = [
  [
    "device.memory",
    [
      `${memory}(?: usage| use)?`,
      `${show}${memory}(?: usage| use)?`,
      `${usingAll}${memory}`,
      `how much ${memory} (?:is (?:free|used|in use|left)|do i have(?: left| free)?|am i using)`,
      `what(?:'s| is) ${mine}${memory} usage`,
    ],
  ],
  [
    "device.cpu",
    [
      `${cpu}(?: usage| use| load)?`,
      `${show}${cpu}(?: usage| use| load)?`,
      `${usingAll}${cpu}`,
      `how busy is ${mine}${cpu}`,
      `what(?:'s| is) ${mine}${cpu} (?:usage|load)`,
    ],
  ],
  [
    "device.gpu",
    [
      `${gpu}(?: usage| use| load)?`,
      `${show}${gpu}(?: usage| use| load)?`,
      `${usingAll}${gpu}`,
      `how busy is ${mine}${gpu}`,
    ],
  ],
  [
    "device.disks",
    [
      `(?:disk|storage|drive) space`,
      `${show}(?:disk|storage|drive) space`,
      `how much (?:disk |storage |drive )?space (?:is (?:free|left)|do i have(?: left)?)(?: on ${mine}(?:disk|drive|computer|pc|laptop))?`,
      `how full is ${mine}${disk}`,
      `is ${mine}${disk} full`,
      `are ${mine}drives full`,
    ],
  ],
  [
    "device.battery",
    [
      `battery(?: level| health| status)?`,
      `${show}battery(?: level| health| status)?`,
      `how much battery (?:is left|do i have(?: left)?)`,
      `how(?:'s| is) ${mine}battery(?: health| doing)?`,
      `what(?:'s| is) ${mine}battery(?: level| health| at)?`,
      `is ${mine}battery (?:charging|ok|okay|healthy)`,
    ],
  ],
  [
    "device.uptime",
    [
      `uptime`,
      `${show}uptime`,
      `how long has (?:my |this |the )?${computer} been (?:on|running|up)`,
      `when did (?:i|${mine}${computer}) last (?:restart|reboot|start)`,
    ],
  ],
].map(([tool, list]) => [tool, new RegExp("^(?:" + list.join("|") + ")$")]);
// Hindi and Hinglish, as exact phrases. Unverified until the owner tries
// them (LAPTOP.md).
const deviceHindi = new Map(
  [
    [
      "device.memory",
      [
        "memory kitni use ho rahi hai",
        "ram kitni free hai",
        "मेमोरी कितनी इस्तेमाल हो रही है",
        "रैम कितनी खाली है",
      ],
    ],
    ["device.cpu", ["cpu kitna busy hai", "सीपीयू कितना व्यस्त है"]],
    ["device.gpu", ["gpu kitna busy hai"]],
    [
      "device.disks",
      ["kitni jagah bachi hai", "disk mein kitni jagah hai", "कितनी जगह बची है"],
    ],
    [
      "device.battery",
      [
        "battery kitni hai",
        "battery kitni bachi hai",
        "बैटरी कितनी है",
        "बैटरी कितनी बची है",
      ],
    ],
    ["device.uptime", ["computer kab se chal raha hai", "कंप्यूटर कब से चल रहा है"]],
  ].flatMap(([tool, list]) => list.map((text) => [hindi(text), tool])),
);
function deviceQuestion(input, language = "auto") {
  if (typeof input !== "string" || input.length > 200) return;
  const text = spoken(input.replaceAll("’", "'")).replace(/\?+$/, "");
  for (const [tool, pattern] of deviceEnglish)
    if (pattern.test(text)) return { tool, args: {} };
  if (hindiLanguage(language)) {
    const tool = deviceHindi.get(hindi(input).replace(/\?+$/u, ""));
    if (tool) return { tool, args: {} };
  }
}

// Only exact, single navigation commands can bypass a ChatGPT turn.
function navigation(step) {
  return (
    step?.action === "scroll" ||
    step?.action === "open" ||
    (step?.action === "press" &&
      /^(?:primary\+[0-9tfl=-]|ctrl\+(?:shift\+)?tab|pageup|pagedown|left|right|up|down)$/.test(
        step.text,
      ))
  );
}

// Resolve a short follow-up only after a successful local scroll. Never infer
// clicks, target coordinates, or a direction from a model's previous actions.
class LocalCommands {
  constructor(now = () => performance.now()) {
    this.now = now;
  }
  reset() {
    this.previous = null;
  }
  match(input, language) {
    const step = this.peek(input, language);
    this.reset();
    return step;
  }
  // The same answer, without using up the follow-up.
  peek(input, language = "auto") {
    const { previous } = this;
    if (
      previous &&
      this.now() - previous.at < 15000 &&
      (/^(?:a little more|a bit more|scroll a little more)$/.test(
        spoken(input),
      ) ||
        (chineseCommands(language) &&
          /^(?:再滚动一点|再滾動一點|再捲動一點)[。！？.!?]?$/.test(
            input.trim(),
          )))
    )
      return { action: "scroll", dy: previous.direction * 200 };
    return local(input, language);
  }
  completed(step) {
    if (step.action === "scroll" && step.dy)
      this.previous = { at: this.now(), direction: Math.sign(step.dy) };
  }
}
const actions = [
  "open",
  "move",
  "click",
  "double_click",
  "right_click",
  "scroll",
  "press",
  "type",
  "label",
  "box",
  "line",
  "copy_region",
  "record",
  "wait",
];
const { effects } = require("./controls/cost");
const number = { type: "number", minimum: 0, maximum: 1000 };
const maxSteps = 8;
const tool = {
  type: "function",
  name: "desktop",
  description: `Perform 1–${maxSteps} ordered actions per call, including waits. All positions and dimensions use 0 to 1000 on each axis. Inspect the new screen before the next batch.`,
  parameters: {
    type: "object",
    required: ["steps"],
    properties: {
      steps: {
        type: "array",
        minItems: 1,
        maxItems: maxSteps,
        items: {
          type: "object",
          required: ["action", "effect"],
          properties: {
            action: { type: "string", enum: actions },
            x: number,
            y: number,
            w: number,
            h: number,
            text: {
              type: "string",
              description:
                "Literal typing, label, shortcut or app name" +
                (process.platform === "win32"
                  ? " (on Windows also any Start menu app or installed game by its name)"
                  : "") +
                ": " +
                appNames.join(", "),
            },
            dy: {
              type: "integer",
              description: "Scroll amount. Positive down.",
            },
            seconds: {
              type: "number",
              description: "Recording length, 1–15 seconds",
            },
            effect: {
              type: "string",
              enum: effects,
              description:
                "What this step itself causes. pay: buys, books or orders. delete: removes anything. send: sends, posts, publishes or shares. move: moves or renames files. run: runs a command. agree: accepts terms, installs or grants access. Otherwise none. Aether asks the person first.",
            },
          },
        },
      },
    },
  },
};
// A plan from Claude (LV2, Q23) may hold up to 20 steps when every step is
// described: no step has a position, each click names its target by meaning,
// and every step has an expected outcome, its own (`expect`) or the one its
// action carries (open: the app in front; type: the text in the field). A
// wait has none, so it isn't described. Up to 8, a plan is checked as any
// batch.
const planSteps = 20;
const targetActions = Object.freeze(["click", "double_click", "right_click"]);
const described = (s) =>
  s.x == null &&
  s.y == null &&
  (s.action === "type" || s.action === "open" || s.expect !== undefined) &&
  (!targetActions.includes(s.action) || s.target !== undefined) &&
  ["type", "open", "press", "scroll", ...targetActions].includes(s.action);
function validate(steps, { plan = false } = {}) {
  const most = plan ? planSteps : maxSteps;
  if (!Array.isArray(steps) || !steps.length || steps.length > most)
    throw Error(`Expected 1–${most} actions`);
  if (steps.length > maxSteps && !steps.every((s) => s && described(s)))
    throw Error(
      `A plan over ${maxSteps} steps must be described: targets by meaning and expected outcomes`,
    );
  for (const s of steps) {
    if (!s || !actions.includes(s.action)) throw Error("Unsupported action");
    const { action: a, x, y, w, h } = s;
    // A target is a description of what to click, found on the laptop
    // (app/locate.js). Never with a position, never for anything else.
    if (s.target !== undefined) {
      if (!targetActions.includes(a))
        throw Error("Only a click takes a target");
      if (x != null || y != null)
        throw Error("A step has a position or a target, not both");
    }
    if (
      ["open", "type", "press", "label"].includes(a) &&
      (typeof s.text !== "string" || !s.text || s.text.length > 5000)
    )
      throw Error("Invalid text");
    if (a === "open") {
      const name = appName(s.text);
      if (
        !appNames.includes(name) &&
        !(process.platform === "win32" && isWindowsApp(name))
      )
        throw Error("Unsupported app");
      s.text = name;
    }
    if (a === "press") {
      s.text = normalizeShortcut(s.text);
      if (
        !chordOnly.test(s.text) &&
        !(stillTrusted(s) && systemKeys.includes(s.text))
      )
        throw Error("Unsupported shortcut");
    }
    if (a === "scroll" && (!Number.isInteger(s.dy) || Math.abs(s.dy) > 3000))
      throw Error("Invalid scroll amount");
    if (
      a === "record" &&
      (!Number.isInteger(s.seconds) || s.seconds < 1 || s.seconds > 15)
    )
      throw Error("Record 1–15 seconds");
    if (
      ["move", "label", "line", "box", "copy_region"].includes(a) ||
      x != null ||
      y != null
    ) {
      if (![x, y].every((n) => Number.isFinite(n) && n >= 0 && n <= 1000))
        throw Error("Invalid position");
    }
    if (
      ["box", "line", "copy_region"].includes(a) &&
      (![w, h].every((n) => Number.isFinite(n) && n > 0) ||
        x + w > 1000 ||
        y + h > 1000)
    )
      throw Error("Invalid region");
  }
  return steps;
}
module.exports = {
  appName,
  chineseCommands,
  spoken,
  withoutCommandPrefix,
  local,
  navigation,
  normalizeShortcut,
  LocalCommands,
  stopCommand,
  tasksCommand,
  watchCommand,
  watchSeconds,
  deviceQuestion,
  hindi,
  hindiLanguage,
  programs,
  folders,
  validate,
  actions,
  stillTrusted,
  validateCopy,
  tool,
  maxSteps,
  planSteps,
  targetActions,
};
