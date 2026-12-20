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
const phrases = require("../app/phrases.json");

const press = (text) => ({ action: "press", text });
const platforms = ["win32", "darwin", "linux"];
// What the person's words become, on every platform and in every language
// mode that allows English.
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

test("English Level 1 phrases press the system keys, with polite and named forms", () => {
  for (const platform of platforms)
    for (const [key, list] of Object.entries(english))
      for (const text of list)
        for (const language of ["auto", "en", "hi", "de"]) {
          const step = local(text, language, platform);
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
      assert.deepEqual(local(text, "auto", platform), press(next), text);
    for (const text of ["previous window", "switch to the previous window"])
      assert.deepEqual(local(text, "auto", platform), press(previous), text);
    // These are ordinary shortcuts a model may also use.
    assert.deepEqual(
      validate([{ ...press(next), effect: "none" }])[0].text,
      next,
    );
  }
});

test("known folders open locally in English and Hindi", () => {
  for (const name of ["documents", "downloads", "desktop", "pictures"]) {
    for (const text of [
      "open " + name,
      "Open my " + name + " folder",
      "Aether, open the " + name + " folder",
    ])
      assert.deepEqual(local(text), { action: "open", text: name }, text);
  }
  const hindi = {
    documents: ["डॉक्यूमेंट्स खोलो", "documents kholo"],
    downloads: ["डाउनलोड्स खोलो", "डाउनलोड खोलो", "downloads kholo"],
    desktop: ["डेस्कटॉप खोलो", "desktop folder kholo"],
    pictures: ["पिक्चर्स खोलो", "तस्वीरें खोलो", "pictures kholo"],
  };
  for (const [name, list] of Object.entries(hindi))
    for (const text of list)
      for (const language of ["auto", "hi"])
        assert.deepEqual(
          validate([local(text, language)]),
          [{ action: "open", text: name }],
          text,
        );
});

test("every Hindi phrase is exact, survives spelling variants and stays in Hindi mode", () => {
  const steps = (command, platform) =>
    ["documents", "downloads", "desktop", "pictures"].includes(command)
      ? { action: "open", text: command }
      : command === "nextwindow"
        ? local("next window", "auto", platform)
        : command === "previouswindow"
          ? local("previous window", "auto", platform)
          : press(command);
  let count = 0;
  for (const [command, list] of Object.entries(phrases.hi.commands)) {
    if (command === "stop") continue;
    for (const text of list)
      for (const platform of platforms) {
        count++;
        const expected = steps(command, platform);
        for (const variant of [
          text,
          text + "।",
          text.normalize("NFD") + "!",
          "Aether, " + text,
          "ईथर, " + text,
          // The name before the rename to Aether (D23) still works.
          "SkyFall, " + text,
          "स्काईफ़ॉल, " + text,
          "कृपया " + text,
          text + " please",
          // Typed without the nukta.
          text.normalize("NFD").replaceAll("\u093C", ""),
        ])
          for (const language of ["auto", "hi"]) {
            const step = local(variant, language, platform);
            assert.deepEqual(step, expected, variant + " " + platform);
            assert.deepEqual(validate([step]), [expected], variant);
          }
        // Only whole phrases, and only when Hindi can be meant.
        assert.equal(local(text + " और क्लिक करो", "auto", platform), undefined);
        assert.equal(local(text, "de", platform), undefined, text);
        assert.equal(local(text, "en", platform), undefined, text);
      }
  }
  assert.ok(count > 100);
  assert.deepEqual(local("आवाज़ बढ़ाएँ"), press("volumeup"));
  assert.deepEqual(local("आवाज बढाओ"), press("volumeup"));
  assert.deepEqual(local("Awaaz Badhao"), press("volumeup"));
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
  ])
    for (const language of ["auto", "en", "hi", "de"])
      assert.deepEqual(stopCommand(text, language), { action: "stop" }, text);
  for (const text of phrases.hi.commands.stop) {
    for (const language of ["auto", "hi"]) {
      assert.deepEqual(stopCommand(text, language), { action: "stop" }, text);
      assert.deepEqual(stopCommand(text + "।", language), { action: "stop" });
      assert.equal(local(text, language), undefined, text);
    }
    assert.equal(stopCommand(text, "de"), undefined, text);
  }
  for (const text of [
    "stop the music",
    "don't stop",
    "stop and click",
    "cancel my subscription",
    "stopwatch",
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
  const step = commands.match("Aether, volume down", "auto");
  assert.deepEqual(validate([step]), [press("volumedown")]);
  assert.deepEqual(validate([commands.peek("अगला गाना", "hi")]), [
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
    ...Object.values(phrases.hi.commands)
      .flat()
      .filter((t) => !phrases.hi.commands.stop.includes(t)),
  ];
  for (const platform of platforms)
    for (const text of texts) {
      const step = local(text, "auto", platform);
      assert.ok(step, text);
      for (const app of apps) {
        const kind = cost({ ...step, effect: "none" }, { app, platform });
        assert.equal(kind, null, text + " " + platform + " " + app?.id);
        assert.equal(needsHand(step, kind), false, text);
      }
    }
});

// Second independent review, item 7: the play key is a toggle, so a phrase
// that names one direction ("play the song", "stop the song") could do the
// opposite. app/shortcuts.js leaves "play music" out for the same reason.
test("Hindi music phrases that name a direction don't press the toggle", () => {
  const directional = [
    "गाना चलाओ",
    "गाना रोको",
    "gaana chalao",
    "gana chalao",
    "gaana roko",
    "gana roko",
  ];
  for (const text of directional) {
    assert.equal(phrases.hi.commands.playpause.includes(text), false, text);
    for (const platform of platforms)
      for (const language of ["auto", "hi"])
        assert.notDeepEqual(
          local(text, language, platform),
          press("playpause"),
          text,
        );
  }
  // The neutral toggle words stay, like English "play" and "pause".
  for (const text of ["प्ले करो", "पॉज़ करो", "play karo", "pause karo"])
    assert.deepEqual(local(text, "hi"), press("playpause"), text);
  // "Next song" and "previous song" aren't toggles and stay.
  assert.deepEqual(local("अगला गाना", "hi"), press("nexttrack"));
});
