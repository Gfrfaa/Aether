const { test } = require("node:test");
const assert = require("node:assert/strict");
const {
  local,
  validate,
  stopCommand,
  tool,
  LocalCommands,
} = require("../app/commands");
const { systemKeys } = require("../app/shortcuts");
const { cost, needsHand } = require("../app/controls/cost");

const press = (text) => ({ action: "press", text });
const platforms = ["win32", "darwin", "linux"];
// What the person's words become, on every platform.
const english = {
  volumeup: [
    "volume up",
    "Volume up.",
    "Aether, volume up",
    "hey aether, turn up the volume",
    "hey skyfall, turn up the volume",
    "please turn the volume up",
    "Can you increase the volume, please?",
    "louder",
  ],
  volumedown: ["volume down", "turn the volume down", "lower the volume"],
  volumemute: ["mute", "Mute the sound", "Aether, mute"],
  playpause: ["play", "pause", "Pause the music", "play/pause", "resume music"],
  nexttrack: ["next track", "next song", "skip this song"],
  previoustrack: ["previous track", "previous song"],
  minimizewindow: [
    "minimise",
    "minimize",
    "Minimise the window",
    "minimize this window",
    "Aether, minimise the app",
  ],
  maximizewindow: ["maximise", "Maximize the window", "maximise my window"],
  restorewindow: ["restore the window", "restore window", "restore down"],
};

test("Level 1 phrases press the system keys, with polite and named forms", () => {
  for (const platform of platforms)
    for (const [key, list] of Object.entries(english))
      for (const text of list) {
        const step = local(text, platform);
        assert.deepEqual(step, press(key), text + " " + platform);
        assert.deepEqual(validate([step]), [press(key)], text);
      }
});

test("switching windows uses the platform's own switcher keys", () => {
  const expected = {
    win32: ["alt+tab", "alt+shift+tab"],
    linux: ["alt+tab", "alt+shift+tab"],
    darwin: ["primary+tab", "primary+shift+tab"],
  };
  for (const platform of platforms) {
    const [next, previous] = expected[platform];
    for (const text of [
      "next window",
      "switch to the next window",
      "go to next window",
      "Aether, switch windows",
    ])
      assert.deepEqual(local(text, platform), press(next), text);
    for (const text of ["previous window", "switch to the previous window"])
      assert.deepEqual(local(text, platform), press(previous), text);
    // These are ordinary shortcuts a model may also use.
    assert.deepEqual(
      validate([{ ...press(next), effect: "none" }])[0].text,
      next,
    );
  }
});

test("known folders open locally", () => {
  for (const name of ["documents", "downloads", "desktop", "pictures"]) {
    for (const text of [
      "open " + name,
      "Open my " + name + " folder",
      "Aether, open the " + name + " folder",
    ])
      assert.deepEqual(local(text), { action: "open", text: name }, text);
  }
});

test("stop and cancel are recognised, but never become a desktop step", () => {
  for (const text of [
    "stop",
    "Stop.",
    "cancel",
    "Aether, stop",
    "please cancel that",
    "stop the task",
    "Cancel this task!",
    "stop pls",
    "plz stop",
    "stop now",
    "Stop it right now!",
    "ok stop",
    "wait, stop",
    "no stop",
    "stop typing",
    "stopp",
    "cancel this",
    "can u stop",
    "nvm",
    "never mind",
  ])
    assert.deepEqual(stopCommand(text), { action: "stop" }, text);
  for (const text of [
    "stop the music",
    "don't stop",
    "stop and click",
    "cancel my subscription",
    "stopwatch",
    "stop pls and open chrome",
    "no don't stop",
    "just cancel my subscription",
    "stop the music now",
    "",
  ])
    assert.equal(stopCommand(text), undefined, text);
  assert.equal(stopCommand(null), undefined);
  // Stop is never something a model or a local step can perform.
  for (const text of ["stop", "cancel"]) assert.equal(local(text), undefined);
  assert.throws(() => validate([{ action: "stop" }]), /Unsupported action/);
});

test("near misses and negations stay with the model", () => {
  for (const text of [
    "restore",
    "unmute",
    "play music",
    "volume up and click",
    "don't mute",
    "minimise every window",
    "turn the volume up to 50",
    "next window please click",
    "press volumeup",
    "press volume up",
  ])
    assert.equal(local(text), undefined, text);
});

test("a model can't name the system keys, however it spells or copies them", () => {
  const made = local("volume up");
  for (const key of systemKeys) {
    for (const text of [
      key,
      key.toUpperCase(),
      " " + key + " ",
      "ctrl+" + key,
      key + "+a",
      "meta+" + key,
    ])
      assert.throws(
        () => validate([{ action: "press", text, effect: "none" }]),
        /Unsupported shortcut/,
        text,
      );
  }
  // A copy of a trusted step, or one parsed from text, is not trusted.
  assert.throws(() => validate([{ ...made }]), /Unsupported shortcut/);
  assert.throws(
    () => validate([JSON.parse(JSON.stringify(made))]),
    /Unsupported shortcut/,
  );
  assert.throws(
    () => validate([{ action: "press", text: "volumeup", trusted: true }]),
    /Unsupported shortcut/,
  );
  // A trusted step can't be changed into another key and keep its trust.
  const changed = local("mute");
  changed.text = "ctrl+alt+volumemute";
  assert.throws(() => validate([changed]), /Unsupported shortcut/);
  // Nor into another system key: trust belongs to the content it was made
  // with, not only to the object (third review, item 6).
  const swapped = local("mute");
  swapped.text = "volumeup";
  assert.throws(() => validate([swapped]), /Unsupported shortcut/);
  const moved = local("volume up");
  moved.action = "type";
  moved.action = "press";
  moved.text = "playpause";
  assert.throws(() => validate([moved]), /Unsupported shortcut/);
  // Unchanged, it still validates, and validating twice is fine.
  const kept = local("volume up");
  assert.equal(validate([kept])[0].text, "volumeup");
  assert.equal(validate([kept])[0].text, "volumeup");
  // The tool tells the model nothing about them.
  const described = JSON.stringify(tool);
  for (const key of systemKeys) assert.ok(!described.includes(key), key);
  // The ordinary model shortcut path still works.
  assert.deepEqual(
    validate([{ action: "press", text: "Win+Up", effect: "none" }])[0].text,
    "meta+up",
  );
});

test("LocalCommands returns trusted steps for the person's words", () => {
  const commands = new LocalCommands();
  const step = commands.match("Aether, volume down");
  assert.deepEqual(validate([step]), [press("volumedown")]);
  assert.deepEqual(validate([commands.peek("next song")]), [
    press("nexttrack"),
  ]);
});

test("no Level 1 command asks for approval or reads as running something", () => {
  const apps = [
    undefined,
    { id: "com.apple.Terminal" },
    { id: "WindowsTerminal.exe" },
    { id: "slack.exe" },
    { id: "chrome.exe" },
  ];
  const texts = [
    ...Object.values(english).flat(),
    "next window",
    "previous window",
  ];
  for (const platform of platforms)
    for (const text of texts) {
      const step = local(text, platform);
      assert.ok(step, text);
      for (const app of apps) {
        const kind = cost({ ...step, effect: "none" }, { app, platform });
        assert.equal(kind, null, text + " " + platform + " " + app?.id);
        assert.equal(needsHand(step, kind), false, text);
      }
    }
});
