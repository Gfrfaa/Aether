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
  gets: { notes: true, about: false },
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
    ["send", { text: "Hello", pastes: [], pasted: false }, undefined],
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
    { text: "Half a thought", pastes: [], pasted: false },
  ]);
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
  assert.deepEqual(Object.keys(sky).sort(), ["chat", "keep", "on"]);
  sky.chat("open", "a");
  for (const act of ["command", "set", "pc", "openLink", "stop everything"])
    sky.chat(act, "x");
  assert.deepEqual(sent, [["chat", "open", "a"]]);
});
