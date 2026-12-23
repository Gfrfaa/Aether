// The bar, Settings and notes bugs that the playtest of 2026-12-22 found
// (docs/overnight/LAPTOP.md row 122). Pages and drivers are fakes.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (...names) =>
  fs.readFileSync(path.join(__dirname, "..", ...names), "utf8");

test("a search thinks one step less than its effort mode, never more, and is asked to search once", () => {
  const { effortFor, searchEffortFor } = require("../app/model-choice");
  const { rolePrompt } = require("../app/intelligence/claude-prompt");
  assert.deepEqual(["fast", "standard", "strongest"].map(searchEffortFor), [
    "low",
    "low",
    "medium",
  ]);
  assert.equal(searchEffortFor(undefined), "low");
  assert.equal(effortFor("standard"), "medium");
  assert.match(
    rolePrompt("researcher", "win32"),
    /One search is usually enough.*at most 3 searches/,
  );
});

const { loadSettings } = require("./fixtures/settings-page");

// Something main answers later, when the test says so.
function later() {
  let resolve, reject;
  const promise = new Promise((yes, no) => ((resolve = yes), (reject = no)));
  return { promise, resolve, reject };
}

test("the result of Test everything stays on the page, and is true", async () => {
  const page = loadSettings({
    answer: (name) => (name === "testAccess" ? { mic: "ready" } : undefined),
  });
  await page.open("access");
  await page.press("Test everything");
  page.emit("prefs", page.saved);
  assert.match(page.text(), /Tested just now\. Everything works\./);
  assert.equal(page.focused().textContent, "Test everything");
  // Left and opened again, it says nothing old.
  await page.open("permissions");
  await page.open("access");
  assert.doesNotMatch(page.text(), /Tested just now/);

  const off = loadSettings({
    answer: (name) => (name === "testAccess" ? { mic: "settings" } : undefined),
  });
  await off.open("access");
  await off.press("Test everything");
  assert.match(off.text(), /Tested just now\. Microphone is off\./);
  assert.doesNotMatch(off.text(), /Everything works/);
});

test("the first click in a Settings window that was behind another app counts", async () => {
  const page = loadSettings();
  await page.open("main");
  const row = page.find("Voice");
  page.events.get("focus")();
  await page.settle();
  assert.equal(page.find("Voice"), row, "the row is the same one");
  // A permission that changed meanwhile is still noticed by itself (PERM-3).
  page.saved.permissions = { mic: "settings" };
  page.events.get("focus")();
  await page.settle();
  assert.match(page.find("Voice").textContent, /microphone is off/);
});

test("a switch and a button keep the keyboard after they saved", async () => {
  let on = true;
  const saving = later();
  const page = loadSettings({
    answer: (name, key) =>
      name === "set" && key === "slow" ? saving.promise : undefined,
    bridges: {
      notes: async (act) => {
        if (act === "on" || act === "off") on = act === "on";
        return { ok: true, on, rows: [] };
      },
    },
  });
  await page.open("permissions");
  await page.press("Slower mouse");
  assert.match(page.focused().textContent, /^Slower mouse/);
  // Pressed twice while it saves, it changes once.
  await page.press("Slower mouse");
  saving.resolve({ ...page.saved, slow: true });
  await page.settle();
  assert.equal(page.calls.filter(([name]) => name === "set").length, 1);
  assert.match(page.focused().textContent, /^Slower mouse/);
  assert.equal(page.focused().getAttribute("aria-checked"), "true");

  await page.open("notes");
  await page.press("Use my notes");
  assert.match(page.focused().textContent, /^Use my notes/);
  assert.equal(page.focused().getAttribute("aria-checked"), "false");

  await page.open("speechpause");
  await page.press("Shorter");
  assert.equal(page.focused().textContent, "Shorter");
  // At the end of the range the button is off, so the next one has it.
  page.emit("prefs", { ...page.saved, speechPause: 500 });
  assert.equal(page.focused().textContent, "Longer");
});

test("what is typed in a note stays until it is saved", async () => {
  let refuse = true;
  const rows = [{ id: "n1", note: "I use metric units", private: false }];
  const page = loadSettings({
    bridges: {
      notes: async (act) =>
        act === "add" && refuse
          ? { ok: false, reason: "secret-shaped", text: "It wasn’t saved." }
          : { ok: true, on: true, rows },
    },
  });
  await page.open("notes");
  page.field().value = "my hero is Luna";
  await page.press("Add");
  assert.equal(page.field().value, "my hero is Luna");
  refuse = false;
  await page.press("Add");
  assert.equal(page.field().value, "");

  page.run('openNote("n1")');
  await page.settle();
  page.field().value = "I use metric units and Celsius";
  await page.press("Private");
  assert.equal(page.field().value, "I use metric units and Celsius");
});

test("a sign-in that waits keeps its Cancel and starts no second one", async () => {
  const signIn = later();
  const page = loadSettings({
    prefs: { claude: "notSignedIn" },
    answer: (name) => (name === "connectClaude" ? signIn.promise : undefined),
  });
  await page.open("ai");
  await page.press("Connect Claude");
  page.emit("prefs", page.saved);
  await page.open("main");
  await page.open("ai");
  assert.ok(page.find("Waiting for sign-in…").disabled);
  assert.ok(!page.find("Connect Claude"));
  await page.press("Cancel");
  assert.ok(page.calls.some(([name]) => name === "cancelClaudeLogin"));
  signIn.resolve({ state: "notSignedIn" });
  await page.settle();
  assert.ok(page.find("Connect Claude"));
  assert.ok(!page.find("Cancel"));
  assert.equal(
    page.calls.filter(([name]) => name === "connectClaude").length,
    1,
  );
});

const {
  loadMain,
  on,
  ended,
  lastEnd,
  desk,
} = require("./fixtures/main-harness");

test("Settings opens clear of the bar and the orb, on any display and wherever they hang", () => {
  const { SettingsWindow } = require("../app/settings-host");
  const place = (width, height, bar) =>
    new SettingsWindow({
      screen: {
        getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width, height } }),
      },
      bar: () => bar,
    }).bounds();
  const clear = (a, b) =>
    a.x >= b.x + b.width ||
    b.x >= a.x + a.width ||
    a.y >= b.y + b.height ||
    b.y >= a.y + a.height;
  // The owner's laptop: 1080 lines at 150%.
  const laptop = { x: 480, y: 7, width: 320, height: 42 };
  assert.deepEqual(place(1280, 672, laptop), {
    width: 440,
    height: 616,
    x: 420,
    y: 56,
  });
  for (const bar of [
    { x: 619, y: 7, width: 42, height: 42 }, // the orb
    { x: 480, y: 623, width: 320, height: 42 }, // at the bottom
    { x: 480, y: 310, width: 320, height: 42 }, // in the middle
    { x: 480, y: 7, width: 352, height: 560 }, // with a long answer open
  ]) {
    const spot = place(1280, 672, bar);
    assert.ok(clear(spot, bar), JSON.stringify([bar, spot]));
    assert.ok(spot.width >= 360 && spot.height >= 420);
    assert.ok(spot.x >= 0 && spot.y >= 0);
    assert.ok(spot.x + spot.width <= 1280 && spot.y + spot.height <= 672);
  }
  // Nothing changes where the bar isn't in the way, or is hidden.
  const middle = { width: 440, height: 640, x: 740, y: 200 };
  for (const bar of [{ x: 800, y: 7, width: 320, height: 42 }, null, undefined])
    assert.deepEqual(place(1920, 1040, bar), middle);
  // Opened again, it moves only when its title bar went under the bar.
  const workArea = { x: 0, y: 0, width: 1280, height: 672 };
  const settings = new SettingsWindow({
    screen: {
      getPrimaryDisplay: () => ({ workArea }),
      getAllDisplays: () => [{ workArea }],
    },
    bar: () => laptop,
  });
  const reopened = (bounds) => {
    settings.window = {
      isDestroyed: () => false,
      isMinimized: () => false,
      getBounds: () => bounds,
      setBounds: (next) => (bounds = next),
      show() {},
      focus() {},
      webContents: { send() {} },
    };
    settings.open("main");
    return bounds;
  };
  const beside = { x: 20, y: 10, width: 400, height: 600 };
  assert.deepEqual(reopened(beside), beside);
  assert.equal(reopened({ ...beside, x: 420 }).y, 56);
});

test("Check now opens the bar without listening, so its answer can be read", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  main.inside.setConfig({ autoListen: true });
  main.bar.visible = false;
  main.hooks.updates.ask({ title: "Up to date", text: "Nothing newer." });
  for (let i = 0; i < 50 && !ended(main.sent).length; i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  assert.equal(lastEnd(main).notice.title, "Up to date");
  // “opened” is what makes the bar listen.
  assert.ok(!on(main.sent, "ui").some(([name]) => name === "opened"));
});

test("both sets of keys work again after keys that clash", async (t) => {
  const { Hotkey } = require("../app/hotkey");
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const { held } = main.shortcuts;
  const keys = {
    isRegistered: (value) => held.has(value),
    register: (value, fn) => !held.has(value) && !!held.set(value, fn),
    unregister: (value) => held.delete(value),
  };
  const hotkey = new Hotkey(keys, () => {}, { platform: "win32" });
  main.inside.setHotkey(hotkey);
  main.inside.setShortcut(await hotkey.start());
  main.inside.setConfig({ talkKeys: "Control+Alt+T" });
  main.inside.startTalk();
  const both = () => ["Control+Space", "Control+Alt+T"].map((k) => held.has(k));
  assert.deepEqual(both(), [true, true]);
  for (const [value, which] of [
    ["Control+Alt+T", undefined], // the open keys, taken by push-to-talk
    ["Control+Space", "talk"], // and the other way round
  ]) {
    await main.invoke("shortcut", "record", "", which);
    assert.deepEqual(both(), [false, false]);
    const result = await main.invoke("shortcut", "change", value, which);
    assert.equal(result.error, "taken");
    assert.deepEqual(both(), [true, true], value);
  }
});

test("a paste that is too long comes back in the field, and nothing is sent", async (t) => {
  const main = loadMain(t, { platform: "win32", driver: desk() });
  const long = "a ".repeat(2001);
  await main.command(long);
  assert.deepEqual(
    on(main.sent, "ui").find(([name]) => name === "draft"),
    ["draft", long],
  );
  // The chat takes more, so the message offers it (D61).
  const { notice } = lastEnd(main);
  assert.match(notice.title + notice.text, /Too long.*4,000/);
  assert.equal(notice.right.act, "chat");
  assert.equal(main.claude.requests.length, 0);
});

test("an icon never takes the press from its button", () => {
  // The bar draws the gear's icon again when the gear gets the keyboard, which
  // is in the middle of a click.
  assert.match(read("app", "ui.css"), /^svg\.i \{[^}]*pointer-events: none;/m);
});

test("Set up says what the sign-in check really said, and asks again until it has", async () => {
  const { build } = require("../app/setup-items");
  const row = (claude) => build({ claude })[0];
  assert.match(row("notSignedIn").detail, /not signed in yet/);
  for (const [state, words] of Object.entries({
    "": /^Checking/,
    ready: /Found on this PC/,
    notInstalled: /Not found/,
    otherSignIn: /another way/,
    limitReached: /plan resets/,
    disconnected: /isn’t using Claude/,
    unavailable: /Can’t tell/,
    somethingNew: /Can’t tell/,
  })) {
    assert.match(row(state).detail, words, state);
    assert.doesNotMatch(row(state).detail, /not signed in yet/, state);
  }
  let state = "";
  const page = loadSettings({
    prefs: { claude: "" },
    answer: (name) => {
      if (name === "setupItems") return build({ claude: state });
      if (name === "intelligence") return { state: (state = "ready") };
    },
  });
  await page.open("setup");
  assert.match(page.text(), /Claude CodeFound on this PC/);
});

test("Stored data shows each note, names all it deletes and says what can go to Claude", async (t) => {
  const { createStore } = require("../app/store");
  const { createStoredData } = require("../app/stored-data");
  const os = require("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "stored-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const store = createStore({ dir });
  const asked = [];
  const data = createStoredData({
    store,
    dir,
    review: async (words) => (asked.push(words), false),
    saveTo: async () => null,
  });
  store.add("notes", { note: "I use metric units", kind: "preference" });
  await data.call("clear", "all");
  assert.match(
    asked[0].details,
    /^1 entry in .*modes.*notes, About me, what you said no to, skills and chats\./,
  );
  store.add("notes", { note: "Mine", kind: "preference", private: true });
  await data.call("clear", "all");
  assert.match(asked[1].details, /^2 entries in /);
  const { rows } = await data.call("list", "notes");
  assert.deepEqual(rows.map((row) => [row.title, row.detail]).sort(), [
    ["I use metric units", "Claude can see it"],
    ["Mine", "Private: only you see it"],
  ]);
  const page = loadSettings({
    bridges: { store: async (act) => data.call(act) },
  });
  await page.open("data");
  assert.match(
    page.text(),
    /can go to Claude: About me, your notes that fit a request, except private/,
  );
  assert.doesNotMatch(page.text(), /never sent anywhere|typed text/);
});

test("a question names its own button, and Never promises no more than is true", () => {
  const { question } = require("../app/controls/question");
  const tr = (text, v = {}) => text.replace(/\{(\w+)\}/g, (g, k) => v[k] ?? g);
  const step = { action: "device", title: "Delete this?", yes: "Delete" };
  const keys = "Ctrl + Shift + Enter";
  assert.equal(
    question({ step }, tr, { keys }).how,
    "Click Delete or press Ctrl + Shift + Enter. Voice can’t approve this.",
  );
  assert.match(question({ step }, tr).how, /^Click Delete to continue\./);
  assert.match(
    question({ step: { ...step, yes: undefined } }, tr).how,
    /^Click Allow/,
  );
  const page = loadSettings({ prefs: { reviewMode: "never" } });
  page.run('go("ask")');
  assert.match(page.text(), /A few things still ask/);
});

test("the shortcut page names this computer's keys, and offers Cancel when there were none", async () => {
  const page = loadSettings({
    prefs: { shortcutKeys: [], talkKeysLabels: ["Alt", "T"] },
    answer: (name, act) =>
      name === "shortcut"
        ? act === "change"
          ? { error: "unsuitable" }
          : {}
        : undefined,
  });
  const press = async (which) => {
    page.run(`recordShortcut(${JSON.stringify(which)})`);
    await page.settle();
    page.events.get("keydown")({
      code: "KeyA",
      preventDefault() {},
      stopPropagation() {},
    });
    await page.settle();
  };
  await page.open("shortcut");
  await press("shortcut");
  assert.match(page.text(), /Hold Ctrl or Alt and press another key/);
  assert.ok(page.find("Cancel"));
  assert.ok(!page.find("Keep"));
  await page.open("talk");
  await press("talk");
  assert.ok(page.find("Keep Alt T"));
});

test("only notes that fit go with a request, also when the word that fits comes late", (t) => {
  const { createStore } = require("../app/store");
  const { createNotes, noteCommand } = require("../app/notes");
  const os = require("node:os");
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "notes-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const said = [];
  const notes = createNotes({
    store: createStore({ dir }),
    note: (text) => said.push(text),
  });
  for (const words of [
    "I am in class 9",
    "my Roblox game is called Sword Rush",
    "my mum is a doctor",
    "I use metric units",
    "my Fortnite skin is Peely",
  ])
    notes.words(noteCommand("remember " + words));
  assert.deepEqual(notes.forRequest("what is the time in London"), []);
  assert.deepEqual(notes.forRequest("is it going to rain in my town"), []);
  assert.deepEqual(notes.forRequest("am I good at Fortnite"), [
    "my Fortnite skin is Peely",
  ]);
  assert.deepEqual(
    notes.forRequest(
      "could you give me five good ideas for the next update of my Roblox game",
    ),
    ["my Roblox game is called Sword Rush"],
  );
  // A pointing word on its own is no note.
  for (const words of ["this", "that", "It."]) {
    notes.words(noteCommand("remember " + words));
    assert.match(said.at(-1), /Type what to remember/, words);
  }
  assert.equal(notes.memory.list().length, 5);
});

test("a playbook whose reading failed says where it ended, not that all is done", async (t) => {
  const reads = [];
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    device: {
      read: async (kind) => (reads.push(kind), null),
      close() {},
    },
  });
  await main.command("run playbook quick check");
  for (let i = 0; i < 100 && !ended(main.sent).length; i++)
    await new Promise((resolve) => setTimeout(resolve, 5));
  const { text } = lastEnd(main);
  assert.match(text, /^Stopped at step 1 of 4: .*couldn’t read/);
  assert.match(text, /Steps 2 to 4 didn’t run\.$/);
  assert.equal(reads.length, 1);
});

test("a chain of follow-ups keeps its subject, in the person's own words only", async (t) => {
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: async () => ({
      answer: "ANSWER OF CLAUDE",
      steps: [],
      sawScreen: false,
    }),
  });
  const asked = () => main.claude.requests.at(-1).input.objective;
  await main.command("write a paragraph about photosynthesis");
  await main.command("make it 100 words");
  await main.command("now type it in word");
  assert.equal(
    asked(),
    "A follow-on that uses the result of the earlier request “write a paragraph about photosynthesis”, then “make it 100 words”. The new words: now type it in word",
  );
  // Aether's own words never count as the person's (ASK-13).
  assert.doesNotMatch(main.inside.words().request, /follow-on|earlier request/);
  for (const words of ["shorter", "explain it simpler", "the top one", "retry"])
    await main.command(words);
  // Five earlier requests at most: the first, which says what it is about, and
  // the newest. Never what Claude said.
  assert.match(asked(), /photosynthesis”, then “now type it.*“the top one”/);
  assert.match(asked(), /words: retry$/);
  assert.doesNotMatch(asked(), /100 words|ANSWER/);
  assert.equal(asked().match(/“/g).length, 5);
  // Undone, or a question of its own, it brings nothing along.
  await main.command("new task: why sky tycoon");
  assert.equal(asked(), "why sky tycoon");
  await main.command("why is my pc slow");
  assert.equal(asked(), "why is my pc slow");
});

test("short follow-ups join, new questions don't, and the new words always fit", () => {
  const { sort, joinWords, kinds } = require("../app/sort");
  const context = {
    now: 1000,
    tasks: [{ id: "t", objective: "Give me names", own: true, endedAt: 900 }],
  };
  const kind = (text) => sort({ text, source: "typed" }, context).kind;
  for (const [text, expected] of [
    ["shorter", "AMEND"],
    ["a bit simpler please", "AMEND"],
    ["retry", "CONTINUE"],
    ["explain that in Hindi", "NEXT"],
    ["show me the steps", "NEXT"],
    ["more like the second", "NEXT"],
    ["the top one", "NEXT"],
    ["why sky tycoon", "NEXT"],
    ["why is it better", "NEXT"],
    ["what about brazil?", "NEXT"],
  ])
    assert.equal(kind(text), expected, text);
  for (const text of [
    "why is my pc slow",
    "why is fortnite down",
    "why does my phone get hot",
    "what about the match last night between india and australia",
    "shorter route to school",
    "the first one hundred digits of pi",
    "explain photosynthesis",
  ])
    assert.equal(kind(text), kinds.NEW, text);
  const long = joinWords(
    {
      kind: kinds.NEXT,
      objective: "b".repeat(4000),
      before: ["a".repeat(4000)],
    },
    "c".repeat(3000),
  );
  assert.ok(long.length <= 5000);
  assert.ok(long.endsWith("c".repeat(3000)));
  assert.doesNotMatch(long, /aaa/);
});
