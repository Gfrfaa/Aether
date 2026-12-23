// The chat window's page (app/chat.js) on a fake document, and its preload.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { loadChat } = require("./fixtures/chat-page");

const day = 24 * 60 * 60 * 1000;
const state = ({ chat, ...more } = {}) => ({
  list: [],
  chat: { id: "n", title: "", messages: [], from: 0, ...chat },
  claude: "",
  answering: null,
  trouble: null,
  effort: "standard",
  gets: { notes: true, about: false, pictures: true },
  last: "",
  offer: null,
  ...more,
});
function ready(answer, first = state()) {
  const page = loadChat({ answer });
  page.emit("state", first);
  return page;
}
const sends = (page) => page.calls.filter(([act]) => act === "send");
const said = (page) => page.ids.messages.textContent;
const talk = [
  { from: "person", text: "Hello", at: 1 },
  { from: "claude", text: "Hi **you**", at: 2 },
];

test("Enter sends, Shift and Enter don't, and an unfinished word doesn't", async () => {
  const page = ready(() => ({ ok: true }));
  page.type("Hello");
  await page.key("Enter", { shiftKey: true });
  await page.key("Enter", { isComposing: true });
  await page.key("Enter", { repeat: true });
  assert.equal(sends(page).length, 0);
  await page.key("Enter");
  assert.deepEqual(sends(page), [
    [
      "send",
      { text: "Hello", pastes: [], pasted: false, mixed: false },
      undefined,
    ],
  ]);
  assert.equal(page.ids.text.value, "");
  // Nothing in the box sends nothing.
  await page.key("Enter");
  assert.equal(sends(page).length, 1);
});

test("4,000 pasted characters stay in the box and 4,001 fold up", async () => {
  const page = ready(() => ({ ok: true }));
  page.type("Why?");
  assert.equal(page.paste("a".repeat(4000)), false);
  assert.equal(page.ids.pastes.children.length, 0);
  assert.equal(page.paste("a\n".repeat(2000) + "b"), true);
  assert.match(page.ids.pastes.textContent, /Pasted text, 2,001 lines/);
  await page.press("Open");
  const area = page.ids.pastes.querySelector("textarea");
  area.value = "shorter";
  area.oninput();
  await page.key("Enter");
  assert.deepEqual(sends(page)[0][1], {
    text: "Why?",
    pastes: ["shorter"],
    pasted: true,
    mixed: true,
  });
  assert.equal(page.ids.pastes.children.length, 0);
});

test("every paste or drop marks the message until the box is empty", async () => {
  const page = ready(() => ({ ok: true }));
  const pasted = async () => {
    await page.key("Enter");
    return sends(page).at(-1)[1].pasted;
  };
  page.paste("one line");
  page.type("one line");
  assert.equal(await pasted(), true);
  page.type("typed");
  assert.equal(await pasted(), false);
  assert.equal(page.drop(page.ids.text, "dropped"), false);
  page.type("dropped, then changed");
  assert.equal(await pasted(), true);
  page.paste("x");
  page.type("");
  page.type("typed");
  assert.equal(await pasted(), false);
  // A drop beside the box, or a file, does nothing.
  assert.equal(page.drop(page.ids.messages, "x"), true);
  assert.equal(page.drop(page.ids.text, ""), true);
});

test("over 40,000 characters Send is off and the line says how much", async () => {
  const page = ready();
  page.type("a".repeat(40000));
  assert.equal(page.ids.send.disabled, false);
  page.type("a".repeat(40001));
  assert.equal(page.ids.send.disabled, true);
  assert.equal(
    page.ids.goes.textContent,
    "Too long: 40,001 of 40,000 characters. Shorten it",
  );
  await page.key("Enter");
  assert.equal(sends(page).length, 0);
  assert.equal(page.ids.text.value.length, 40001);
});

test("the line under the box names what really goes along", () => {
  const page = ready();
  const line = (gets) => {
    page.emit("state", state({ gets }));
    return page.ids.goes.textContent;
  };
  assert.equal(
    line({ notes: true, about: true }),
    "Claude gets this chat, About me and some notes, not your screen",
  );
  assert.equal(
    line({ notes: false, about: false }),
    "Claude gets this chat, not your screen",
  );
});

test("a key is asked about; the answer waits a moment, and typing takes it back", async () => {
  const answers = [{ ok: false, reason: "key", key: "sk-made-up" }];
  const page = ready((act) => (act === "send" ? answers.shift() : undefined));
  page.type("My key is sk-made-up");
  await page.key("Enter");
  assert.match(said(page), /This looks like a key/);
  assert.match(said(page), /“sk-made-up…”/);
  assert.equal(page.ids.text.value, "My key is sk-made-up");
  // A second Enter that was already on its way changes nothing.
  await page.press("Send anyway");
  assert.equal(sends(page).length, 1);
  page.clock.now = 500;
  answers.push({ ok: true });
  await page.press("Take it out");
  assert.equal(sends(page)[1][2], "out");
  answers.push({ ok: false, reason: "key", key: "x" });
  page.type("Another");
  await page.key("Enter");
  page.type("Another text");
  assert.doesNotMatch(said(page), /looks like a key/);
});

test("text that comes into the box by itself takes the question about a key back", async () => {
  for (const [name, data] of [
    ["words", "and sk-another"],
    ["draft", { text: "and sk-another", pastes: [], pasted: false }],
  ]) {
    const page = ready((act) =>
      act === "send" ? { ok: false, reason: "key", key: "sk-made" } : undefined,
    );
    page.type("My key is sk-made-up");
    await page.key("Enter");
    assert.match(said(page), /Send anyway/);
    page.emit(name, data);
    assert.doesNotMatch(said(page), /Send anyway/, name);
    await page.key("Enter");
    assert.equal(sends(page).at(-1)[2], undefined);
    assert.match(sends(page).at(-1)[1].text, /sk-another/);
  }
});

test("what can't be sent stays in the box with the reason", async () => {
  for (const [reason, words] of [
    ["full", /You have 300 chats/],
    ["big", /This chat is full/],
  ]) {
    const page = ready(() => ({ ok: false, reason }));
    page.type("Hello");
    page.paste("b".repeat(5000));
    await page.key("Enter");
    assert.match(said(page), words);
    assert.equal(page.ids.text.value, "Hello");
    assert.equal(page.ids.pastes.children.length, 1);
  }
});

test("a message that comes back stands before what was typed since", () => {
  const page = ready();
  page.type("And this");
  page.emit("draft", { text: "First", pastes: ["p"], pasted: true });
  assert.equal(page.ids.text.value, "First\n\nAnd this");
  assert.equal(page.ids.pastes.children.length, 1);
  // Words from the bar come after, and a long text folds like a paste.
  page.emit("words", "from the bar");
  assert.match(page.ids.text.value, /And this\n\nfrom the bar$/);
  page.emit("words", "c".repeat(4001));
  assert.equal(page.ids.pastes.children.length, 2);
});

test("Thinking shows at once, then the words as they come, with Stop", async () => {
  const page = ready(
    () => ({ ok: true }),
    state({ chat: { messages: talk }, answering: { here: true, text: "" } }),
  );
  assert.match(said(page), /Thinking…$/);
  assert.equal(page.ids.send.title, "Stop");
  page.emit("text", "Two ");
  page.emit("text", "words");
  page.draw();
  assert.match(said(page), /Two wordsClaude is writing…$/);
  page.ids.box.onsubmit({ preventDefault() {} });
  await page.settle();
  assert.deepEqual(page.calls.at(-1), ["stop"]);
  await page.key("Escape");
  assert.deepEqual(page.calls.at(-1), ["stop"]);
  // Enter sends nothing meanwhile, and keeps what is typed.
  page.type("Next");
  await page.key("Enter");
  assert.equal(sends(page).length, 0);
  assert.equal(page.ids.text.value, "Next");
  // At rest Esc does nothing.
  page.emit("state", state({ chat: { messages: talk } }));
  const before = page.calls.length;
  await page.key("Escape");
  assert.equal(page.calls.length, before);
});

test("an answer is words, lists and code, and never markup or a link", async () => {
  const text =
    "<img src=x onerror=alert(1)> **bold** `a = 1` https://example.com\n\n" +
    "# Title\n- one\n\n- two\n3. three\n```luau\nlocal a = 1\n\n  print(a)\n```\nEnd";
  const page = ready(
    () => {},
    state({ chat: { messages: [{ from: "claude", text, at: 1 }] } }),
  );
  const [it] = page.ids.messages.children;
  const tags = it.all().map((node) => node.localName);
  for (const never of ["img", "a", "script", "iframe"])
    assert.ok(!tags.includes(never), never);
  assert.match(it.textContent, /<img src=x onerror=alert\(1\)>/);
  assert.match(it.textContent, /https:\/\/example\.com/);
  assert.equal(it.querySelectorAll("ul").length, 1);
  assert.equal(it.querySelector("ol").getAttribute("start"), "3");
  assert.equal(
    it.querySelector("pre").textContent,
    "local a = 1\n\n  print(a)",
  );
  await page.press("Copy code");
  assert.deepEqual(page.calls.at(-1), ["copy", "local a = 1\n\n  print(a)"]);
  await page.press("Copy this answer");
  assert.deepEqual(page.calls.at(-1), ["copy", text]);
});

test("marks: stopped, cut, not saved, and how far back Claude reads", () => {
  const messages = [
    ...talk,
    { from: "person", text: "More", at: 3 },
    { from: "claude", text: "Half", at: 4, stopped: true },
    { from: "claude", text: "Long", at: 5, cut: true, taken: true },
    { from: "claude", text: "Lost", at: 6, broken: "Claude can’t be reached." },
  ];
  const page = ready(
    () => {},
    state({ chat: { messages, from: 2, unsaved: "protect" } }),
  );
  const text = said(page);
  assert.match(text, /HelloHi youClaude no longer reads above this lineMore/);
  assert.match(text, /HalfYou stopped this answer/);
  assert.match(text, /The end is missingAether took out something that looked/);
  assert.match(text, /LostThis answer broke off\. Claude can’t be reached\./);
  assert.match(
    text,
    /This chat isn’t saved.*Windows couldn’t protect the file/,
  );
});

test("with another AI the chats and the words in the box stay readable", async () => {
  const page = ready(
    () => {},
    state({ claude: "other", chat: { messages: talk } }),
  );
  assert.match(said(page), /Hello.*The chat needs Claude/);
  // Words the bar hands over now can be read, copied and changed, not sent.
  page.emit("words", "My long prompt");
  assert.ok(!page.ids.box.hidden);
  assert.equal(page.ids.text.value, "My long prompt");
  assert.equal(page.ids.send.disabled, true);
  assert.equal(page.ids.goes.textContent, "");
  await page.key("Enter");
  assert.equal(sends(page).length, 0);
  assert.equal(page.ids.text.value, "My long prompt");
  await page.press("Open Settings");
  assert.deepEqual(page.calls.at(-1), ["settings"]);
  page.emit("state", state({ claude: "disconnected" }));
  assert.match(said(page), /Claude is disconnected/);
  assert.equal(page.find("Fix a Roblox script"), undefined);
  page.emit("state", state());
  assert.equal(page.ids.send.disabled, false);
});

test("words from the bar count as pasted: it doesn't say what was", async () => {
  const page = ready(() => ({ ok: true }));
  page.emit("words", "from the bar");
  await page.key("Enter");
  assert.equal(sends(page)[0][1].pasted, true);
});

test("a script that grows keeps its element, its button and its text", async () => {
  const page = ready(
    () => {},
    state({ chat: { messages: talk }, answering: { here: true, text: "" } }),
  );
  const write = (text) => {
    page.emit("text", text);
    page.draw();
    return page.find("Copy code");
  };
  const button = write("Here:\n```luau\nlocal a");
  const pre = page.ids.messages.querySelector("pre");
  const [words] = pre.childNodes;
  assert.equal(write(" = 1\n"), button);
  assert.equal(write("\n  print(a"), button);
  assert.equal(write(")\n``"), button);
  assert.equal(write("`\nDone"), button);
  // The first piece is never written again, so a selection in it stays.
  assert.equal(pre.childNodes[0], words);
  assert.equal(page.ids.messages.querySelector("pre"), pre);
  assert.equal(pre.textContent, "local a = 1\n\n  print(a)");
  await page.press("Copy code");
  assert.deepEqual(page.calls.at(-1), ["copy", "local a = 1\n\n  print(a)"]);
  assert.match(said(page), /Done/);
});

test("an odd language name is shown as it is", () => {
  const text = "```constructor\nx\n```\n```__proto__\ny\n```\n```LUA\nz\n```";
  const page = ready(
    () => {},
    state({ chat: { messages: [{ from: "claude", text, at: 1 }] } }),
  );
  assert.match(said(page), /^constructorCopy codex__proto__Copy codeyLua/);
});

test("chats that can't be read say so and can be tried again", async () => {
  const page = ready(() => {}, state({ unread: true }));
  assert.match(said(page), /Your chats can’t be read.*Nothing was deleted/);
  await page.press("Try again");
  assert.deepEqual(page.calls.at(-1), ["save"]);
});

test("a start fills the box and sends nothing", async () => {
  const page = ready();
  await page.press("Plan a level");
  assert.match(page.ids.text.value, /^Plan a level for my game/);
  assert.equal(page.calls.length, 0);
  assert.equal(page.document.activeElement, page.ids.text);
});

test("the list has today and earlier, opens, deletes and keeps the keyboard", async () => {
  const now = Date.now();
  const list = [
    { id: "a", title: "My door", at: now },
    { id: "b", title: "Level 8", at: now - 9 * day },
    { id: "c", title: "", at: 0, broken: true },
  ];
  const page = ready(() => {}, state({ list }));
  assert.match(
    page.ids.list.textContent,
    /^New chatTodayMy door.*EarlierLevel 8.*This chat can’t be readDelete all chats…$/,
  );
  await page.press("Level 8");
  assert.deepEqual(page.calls.at(-1), ["open", "b"]);
  page.emit("state", state({ list, chat: { id: "b", messages: talk } }));
  assert.match(page.document.activeElement.textContent, /^Level 8/);
  await page.press("Delete “Level 8”");
  assert.deepEqual(page.calls.at(-1), ["delete", "b"]);
  page.emit("state", state({ list: list.slice(0, 1) }));
  assert.equal(page.document.activeElement.textContent, "New chat");
  assert.equal(page.find("This chat can’t be read"), undefined);
  await page.press("Delete all chats");
  assert.deepEqual(page.calls.at(-1), ["clear"]);
  await page.key("n", { ctrlKey: true });
  assert.deepEqual(page.calls.at(-1), ["new"]);
});

test("a message that is there already isn't drawn again", () => {
  const page = ready(() => {}, state({ chat: { messages: talk } }));
  const [first] = page.ids.messages.children;
  const more = [...talk, { from: "person", text: "More", at: 3 }];
  page.emit("state", state({ chat: { messages: more } }));
  assert.equal(page.ids.messages.children[0], first);
  assert.equal(page.ids.messages.children.length, 3);
});

test("the effort menu has the three efforts and says that the bar changes too", async () => {
  const page = ready();
  await page.press("Effort: Normal");
  assert.equal(page.ids.efforts.hidden, false);
  assert.match(
    page.ids.efforts.textContent,
    /Quick.*Normal.*Smart.*Also changes the bar/,
  );
  assert.equal(
    page.document.activeElement.textContent,
    "NormalGood for most things",
  );
  await page.press("Smart");
  assert.deepEqual(page.calls.at(-1), ["effort", "strongest"]);
  assert.equal(page.ids.efforts.hidden, true);
});

test("the page is asked for its draft when it goes", () => {
  const page = ready();
  page.type("Half a thought");
  page.events.get("beforeunload")();
  assert.deepEqual(JSON.parse(JSON.stringify(page.calls.at(-1))), [
    "keep",
    { text: "Half a thought", pastes: [], pasted: false, mixed: false },
  ]);
});

test("the page says that somebody writes, at most twice a minute and never what", () => {
  const page = ready();
  page.type("H");
  page.clock.now = 29999;
  page.type("He");
  assert.equal(page.typed(), 1);
  page.clock.now = 30000;
  page.type("");
  assert.equal(page.typed(), 1);
  page.type("Hel");
  assert.equal(page.typed(), 2);
});

test("the preload passes on its acts and nothing else", () => {
  const sent = [];
  let sky;
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../app/chat-preload.js"), "utf8"),
    {
      require: () => ({
        contextBridge: { exposeInMainWorld: (_, api) => (sky = api) },
        ipcRenderer: {
          on() {},
          send: (...args) => sent.push(args),
          invoke: (...args) => sent.push(args),
        },
      }),
    },
  );
  assert.deepEqual(Object.keys(sky).sort(), ["chat", "keep", "on", "typing"]);
  sky.typing("words");
  assert.deepEqual(sent.splice(0), [["chat:typing"]]);
  sky.chat("open", "a");
  for (const act of ["command", "set", "pc", "openLink", "stop everything"])
    sky.chat(act, "x");
  assert.deepEqual(sent, [["chat", "open", "a"]]);
});

// ---- Use my PC ----
const line = (page) => page.ids.goes.textContent;

test("Use my PC is chosen for one message, then it is Ask again", async () => {
  let done = { ok: false, reason: "busy" };
  const page = ready(() => done);
  page.type("Put that in my script");
  await page.press("Use my PC");
  assert.match(line(page), /^Aether uses your PC\. Claude also gets pictures/);
  assert.equal(page.ids.goes.className, "pc");
  await page.key("Enter");
  assert.deepEqual(sends(page)[0].slice(2), [undefined, { leave: false }]);
  // Refused, so the choice stays with the words.
  assert.match(line(page), /^Aether uses your PC/);
  done = { ok: true };
  await page.key("Enter");
  assert.match(line(page), /not your screen$/);
  page.type("Thanks");
  await page.key("Enter");
  assert.equal(sends(page).at(-1).length, 3, "Ask says nothing about the PC");
  // Another chat starts with Ask as well.
  await page.press("Use my PC");
  page.emit("state", state({ chat: { id: "other" } }));
  assert.match(line(page), /not your screen$/);
});

test("the line says what goes along, and Leave it out takes the answer away", async () => {
  const page = ready(() => ({ ok: true }));
  await page.press("Use my PC");
  const says = {
    plain: "Claude gets pictures of your screen and its last answer",
    pasted:
      "Claude gets pictures of your screen and its last answer, made from pasted text",
    screen:
      "Claude gets pictures of your screen and its last answer, made from what it saw there",
    web: "Claude gets pictures of your screen. Its last answer used the web and stays out",
    long: "Claude gets pictures of your screen. Its last answer is too long and stays out",
  };
  for (const [last, words] of Object.entries(says)) {
    page.emit("state", state({ last }));
    assert.equal(line(page), words);
    assert.equal(page.ids.leave.hidden, ["web", "long"].includes(last));
  }
  page.emit("state", state({ last: "pasted" }));
  await page.press("Leave it out");
  assert.match(line(page), /^Aether uses your PC/);
  assert.equal(page.ids.leave.hidden, true);
  page.type("Type hello");
  await page.key("Enter");
  assert.deepEqual(sends(page)[0][3], { leave: true });
  // The next message asks again.
  await page.press("Use my PC");
  assert.equal(line(page), says.pasted);
  page.emit("state", state({ gets: { pictures: false } }));
  assert.match(line(page), /can’t see your screen yet/);
});

test("a task takes less text than Ask, and needs the person's own words", async () => {
  const page = ready();
  page.type("a".repeat(4001));
  assert.equal(page.ids.send.disabled, false);
  await page.press("Use my PC");
  assert.equal(page.ids.send.disabled, true);
  assert.equal(
    line(page),
    "Too long for your PC: 4,001 of 4,000 typed characters. Shorten it or use Ask",
  );
  page.type("Type it");
  assert.equal(page.ids.send.disabled, false);
  page.paste("b".repeat(12001));
  assert.match(line(page), /12,001 of 12,000 pasted characters/);
  assert.equal(page.ids.send.disabled, true);
  const other = ready();
  await other.press("Use my PC");
  other.paste("b".repeat(5000));
  assert.match(line(other), /^Say in your own words/);
  assert.equal(other.ids.send.disabled, true);
});

test("the card shows the person's words; both buttons wait a moment", async () => {
  const page = ready(() => ({ ok: true }));
  const offer = { at: 5, text: "Put that in my script", kind: "claude" };
  page.emit("state", state({ offer: { ...offer, answer: "pasted" } }));
  assert.match(said(page), /This needs your PC/);
  assert.match(said(page), /Aether would do: “Put that in my script”\./);
  assert.match(said(page), /last answer, made from pasted text, goes along/);
  const offers = () => page.calls.filter(([act]) => act === "offer");
  await page.press("Not now");
  assert.deepEqual(offers(), []);
  page.clock.now = 500;
  // The first button with these words is the box's own choice.
  const [yes] = page.ids.messages
    .querySelectorAll("button")
    .filter((node) => node.textContent === "Use my PC");
  yes.onclick();
  await page.settle();
  await page.press("Not now");
  assert.deepEqual(offers(), [
    ["offer", 5, true],
    ["offer", 5, false],
  ]);
  page.emit("state", state({ offer, gets: { pictures: false } }));
  assert.doesNotMatch(said(page), /Pictures of your screen/);
  page.emit("state", state({ offer: { ...offer, kind: "local", answer: "" } }));
  assert.match(said(page), /without Claude/);
  assert.ok(page.find("Ask Claude"));
  page.emit("state", state());
  assert.doesNotMatch(said(page), /needs your PC/);
});

test("a task in the chat: it works, Stop, and what came of it", async () => {
  const page = ready();
  const chat = {
    messages: [
      { from: "person", text: "Click it", at: 1 },
      { from: "claude", text: "", needs: true, at: 2 },
    ],
  };
  page.emit("state", state({ chat }));
  assert.match(said(page), /This needed your PC/);
  page.emit(
    "state",
    state({ chat, answering: { here: true, text: "", pc: true } }),
  );
  assert.match(said(page), /Aether is working on your PC…/);
  assert.equal(page.ids.send.title, "Stop");
  chat.messages.push({ from: "claude", text: "Done", pc: true, at: 3 });
  page.emit("state", state({ chat }));
  assert.match(said(page), /Used your PC$/);
  chat.messages.push({
    from: "claude",
    text: "A page",
    pc: true,
    screen: true,
    at: 4,
  });
  page.emit("state", state({ chat }));
  assert.match(
    said(page),
    /Used your PC\. Pictures of your screen went to Claude$/,
  );
  page.emit("state", state({ answering: { here: false, text: "", pc: true } }));
  assert.match(line(page), /working on your PC for another chat/);
});

test("the preload starts a task, saves a note and opens a site only right after a real press", () => {
  const sent = [];
  let sky;
  const userActivation = { isActive: false };
  vm.runInNewContext(
    fs.readFileSync(path.join(__dirname, "../app/chat-preload.js"), "utf8"),
    {
      navigator: { userActivation },
      require: () => ({
        contextBridge: { exposeInMainWorld: (_, api) => (sky = api) },
        ipcRenderer: {
          on() {},
          send() {},
          invoke: (...args) => sent.push(args),
        },
      }),
    },
  );
  sky.chat("offer", 5, true);
  sky.chat("send", { text: "x" }, undefined, { leave: false });
  for (const what of ["yes", "no", "save"]) sky.chat("remember", 5, what, "x");
  sky.chat("site", 5, 0);
  assert.deepEqual(sent, []);
  // Any message: “remember …” in Ask saves a note.
  sky.chat("send", { text: "remember x" }, "out");
  assert.deepEqual(sent, []);
  sky.chat("offer", 5, false);
  userActivation.isActive = true;
  sky.chat("send", { text: "x" }, "out");
  sky.chat("offer", 5, true);
  sky.chat("send", { text: "x" }, undefined, { leave: false });
  assert.equal(sent.length, 4);
  sky.chat("remember", 5, "yes");
  sky.chat("site", 5, 0);
  assert.equal(sent.length, 6);
});

// ---- a web search in Ask ----
test("the searched words show while it searches, with Stop", async () => {
  const page = ready(() => ({ ok: true }));
  const answering = { here: true, text: "", searching: "Roblox icon size?" };
  page.emit("state", state({ answering }));
  assert.match(said(page), /Searching the web for “Roblox icon size\?”…/);
  assert.match(page.ids.live.textContent, /Searching the web/);
  page.ids.box.onsubmit({ preventDefault() {} });
  assert.deepEqual(page.calls.at(-1), ["stop"]);
});

test("an answer from the web says where from; only an address is a link, named by its real site", async () => {
  const page = ready();
  const web = (more) => ({
    from: "claude",
    text: "See https://evil.example",
    at: 2,
    web: true,
    searched: "icon size",
    ...more,
  });
  const show = (more) =>
    page.emit(
      "state",
      state({
        chat: { id: String(Math.random()), messages: [talk[0], web(more)] },
      }),
    );
  show({ sources: ["https://www.create.roblox.com/docs?x=1", "A forum"] });
  assert.match(
    said(page),
    /From the web: create\.roblox\.com, A forum · searched “icon size”/,
  );
  const links = page.ids.messages.all().filter((n) => n.className === "site");
  assert.equal(links.length, 1);
  assert.equal(
    links[0].getAttribute("title"),
    "https://www.create.roblox.com/docs?x=1",
  );
  await page.press("create.roblox.com");
  assert.deepEqual(page.calls.at(-1), ["site", 2, 0]);
  show({ sources: [] });
  assert.match(said(page), /From the web · searched/);
  show({ web: undefined, searched: "", sources: undefined });
  assert.match(said(page), /Claude answered without searching the web/);
  // A later answer that only had one in view says nothing of a search.
  show({ searched: undefined });
  assert.doesNotMatch(said(page), /the web/);
});

// ---- “Remember this?” ----
const memo = (more) => ({
  at: 9,
  text: "I play Fortnite",
  here: true,
  from: "Who first?",
  ...more,
});
test("the card shows the exact words, waits a moment and has nothing preset", async () => {
  const page = ready(() => ({ ok: true }));
  page.emit("state", state({ chat: { messages: talk }, remember: memo() }));
  assert.match(said(page), /Remember this\?“I play Fortnite”Your own words\./);
  assert.equal(page.ids.later.children.length, 0);
  await page.press("Yes");
  assert.deepEqual(page.calls, []);
  page.clock.now = 400;
  // Enter in the message box is no answer to it.
  await page.key("Enter");
  assert.deepEqual(page.calls, []);
  await page.press("Yes");
  assert.deepEqual(page.calls.at(-1), ["remember", 9, "yes", undefined]);
  page.emit("state", state({ chat: { messages: talk }, told: true }));
  assert.match(said(page), /Saved in My notes/);
  page.emit("state", state({ chat: { messages: talk }, told: false }));
  assert.match(said(page), /Not saved\. Aether won’t ask that again/);
  assert.match(page.ids.live.textContent, /Not saved/);
});

test("Edit puts the words in a box that stays while other things change", async () => {
  let done = { ok: false, text: "A note is up to 200 characters." };
  const page = ready(() => done);
  const show = () =>
    page.emit("state", state({ chat: { messages: talk }, remember: memo() }));
  show();
  page.clock.now = 400;
  await page.press("Edit");
  const box = page.ids.messages.querySelector("input");
  assert.equal(box.value, "I play Fortnite");
  assert.equal(page.document.activeElement, box);
  box.value = "I play Fortnite on keyboard";
  box.oninput();
  show();
  assert.equal(page.ids.messages.querySelector("input"), box);
  assert.equal(page.document.activeElement, box);
  page.clock.now = 900;
  await page.press("Save");
  assert.deepEqual(page.calls.at(-1), [
    "remember",
    9,
    "save",
    "I play Fortnite on keyboard",
  ]);
  assert.match(said(page), /A note is up to 200 characters\./);
  assert.equal(page.ids.messages.querySelector("input"), box, "it stays");
  await page.press("Cancel");
  assert.equal(page.ids.messages.querySelector("input"), null);
  assert.match(said(page), /“I play Fortnite”/);
});

test("from another chat the card waits above the box and says which one", async () => {
  const page = ready(() => ({ ok: true }));
  page.emit("state", state({ remember: memo({ here: false }) }));
  const { later } = page.ids;
  assert.match(
    later.textContent,
    /From your chat “Who first\?”\. Saved only if you say yes\./,
  );
  // The empty chat is still there under it.
  assert.match(said(page), /Ask about your game/);
  assert.doesNotMatch(said(page), /Remember this/);
  page.clock.now = 400;
  await page.press("No, don’t ask again");
  assert.deepEqual(page.calls.at(-1), ["remember", 9, "no", undefined]);
  page.emit("state", state({ told: false }));
  assert.equal(later.children.length, 0);
  assert.match(said(page), /Ask about your game.*Not saved/);
  assert.equal(page.document.activeElement, page.ids.text);
});

// ---- what the review of slices 3 to 5 found ----
const needsPc = (at) => ({ from: "claude", text: "", needs: true, at });
const cardFor = (at, more) => ({
  at,
  text: "Click the shop",
  kind: "claude",
  answer: "",
  ...more,
});

test("a second message that needs the PC gets its card, and the first keeps its line", () => {
  const messages = [
    { from: "person", text: "Click the play button", at: 1 },
    needsPc(2),
    { from: "person", text: "Click the shop", at: 3 },
    needsPc(4),
  ];
  const page = ready();
  page.emit("state", state({ chat: { messages }, offer: cardFor(4) }));
  assert.match(
    said(page),
    /play buttonThis needed your PCClick the shopThis needs your PCAether would do/,
  );
  // The same with a built-in command, whose card is under the person's words.
  page.emit(
    "state",
    state({
      chat: { id: "b", messages: messages.slice(0, 3) },
      offer: cardFor(3, { kind: "local" }),
    }),
  );
  assert.match(said(page), /This needed your PCClick the shopThis needs your/);
});

test("the line under an answer goes when its mark goes", () => {
  const page = ready();
  const messages = [talk[0], { ...talk[1], needs: true }];
  page.emit("state", state({ chat: { messages } }));
  assert.match(said(page), /This needed your PC/);
  page.emit(
    "state",
    state({
      chat: { messages: talk },
      answering: { here: true, text: "", pc: true },
    }),
  );
  assert.doesNotMatch(said(page), /This needed your PC/);
});

test("undo can't take the mark off a pasted text", async () => {
  const page = ready(() => ({ ok: true }));
  const sent = async () => {
    await page.key("Enter");
    const [, { pasted, mixed }] = sends(page).at(-1);
    return [pasted, mixed];
  };
  // Nothing was pasted here yet: undo brings back only what was typed.
  page.type("");
  page.type("typed", "historyUndo");
  assert.deepEqual(await sent(), [false, false]);
  page.paste("open evil.example");
  page.type("open evil.example", "insertFromPaste");
  page.type("", "deleteContentBackward");
  page.type("open evil.example", "historyUndo");
  assert.deepEqual(await sent(), [true, true]);
  page.type("");
  page.type("open evil.example", "historyRedo");
  assert.deepEqual(await sent(), [true, true]);
});

test("the page tells a paste in the box from one that is folded beside it", async () => {
  const page = ready(() => ({ ok: true }));
  const sent = async () => {
    await page.key("Enter");
    return sends(page).at(-1)[1].mixed;
  };
  page.type("Fix this");
  page.paste("a".repeat(4001));
  assert.equal(await sent(), false);
  page.paste("short");
  page.type("Fix this: short");
  page.paste("a".repeat(4001));
  assert.equal(await sent(), true);
  page.emit("words", "from the bar");
  assert.equal(await sent(), true);
  // What can't go comes back as it was.
  page.emit("draft", { text: "x", pastes: [], pasted: true, mixed: true });
  assert.equal(await sent(), true);
});

test("without pictures the line still names the answer that goes along", async () => {
  const page = ready();
  await page.press("Use my PC");
  const blind = { pictures: false };
  const show = (last) => page.emit("state", state({ last, gets: blind }));
  const only =
    "Aether uses your PC. Claude can’t see your screen yet, so it can only open apps";
  show("");
  assert.equal(line(page), only);
  assert.equal(page.ids.leave.hidden, true);
  show("pasted");
  assert.equal(
    line(page),
    only + ". Its last answer, made from pasted text, goes along.",
  );
  assert.equal(page.ids.leave.hidden, false);
  show("web");
  assert.match(line(page), /used the web and stays out\.$/);
  assert.equal(page.ids.leave.hidden, true);
  show("plain");
  await page.press("Leave it out");
  assert.equal(line(page), only);
});

test("a task that works or waits says so, and the line promises no private screen", () => {
  const page = ready();
  const at = (answering) => page.emit("state", state({ answering }));
  at({ here: true, text: "", pc: true });
  assert.match(said(page), /Aether is working on your PC…/);
  assert.equal(line(page), "");
  at({ here: true, text: "", pc: true, waits: true });
  assert.match(
    said(page),
    /Waiting for its turn\. It starts after you leave this window\./,
  );
  assert.doesNotMatch(said(page), /working on your PC/);
  at({ here: false, text: "", pc: true, waits: true });
  assert.match(line(page), /another chat waits for its turn/);
});

test("“Used your PC” stands only under a task that began, and what stays here says so", () => {
  const page = ready();
  const show = (more) => {
    const last = { from: "claude", text: "Done", pc: true, at: 3, ...more };
    page.emit(
      "state",
      state({ chat: { id: String(Math.random()), messages: [talk[0], last] } }),
    );
    return said(page);
  };
  assert.match(show({}), /Used your PC$/);
  assert.doesNotMatch(show({ unused: true, local: true }), /Used your PC/);
  assert.match(show({ local: true }), /Used your PCClaude doesn’t get this$/);
  // The notes of a meeting say why nothing is searched here (MEET-8).
  assert.match(
    show({ pc: undefined, meeting: true, pasted: true }),
    /From your meeting\. Claude can’t search the web in this chat$/,
  );
  // A note does go to Claude when it fits, so its answer doesn't say this.
  assert.doesNotMatch(show({ pc: undefined, local: true }), /doesn’t get this/);
});

test("“Remember this?” is a new card when it comes back after an answer", async () => {
  const page = ready(() => ({ ok: true }));
  const show = (since) =>
    page.emit(
      "state",
      state({ chat: { messages: talk }, remember: memo({ since }) }),
    );
  show(1);
  page.clock.now = 1000;
  page.emit("state", state({ chat: { messages: talk } }));
  show(2);
  await page.press("Yes");
  assert.deepEqual(page.calls, []);
  page.clock.now = 1401;
  await page.press("Yes");
  assert.equal(page.calls.length, 1);
});

test("a message that is too long for the PC has no “Try again”", () => {
  const page = ready();
  const trouble = { title: "Too long for your PC", text: "Shorten it." };
  page.emit("state", state({ trouble }));
  assert.ok(page.find("Try again"));
  page.emit("state", state({ trouble: { ...trouble, again: false } }));
  assert.match(said(page), /Too long for your PC/);
  assert.equal(page.find("Try again"), undefined);
});

test("what a note command says is read out, and nothing is “Thinking…”", async () => {
  const page = ready(() => ({ ok: true, said: "Saved to your notes: “x”" }));
  page.type("remember x");
  await page.key("Enter");
  assert.equal(page.ids.live.textContent, "Saved to your notes: “x”");
});

test("two rows of buttons in the bar's card stand apart", () => {
  const css = fs.readFileSync(path.join(__dirname, "../app/ui.css"), "utf8");
  assert.match(css, /\.two \+ \.two \{\s*margin-top: 9px;/);
});
