// The page of the chat window (app/chat.html). It shows what the main process
// sends and says what was pressed. Every text goes in as text: a message, a
// paste or an answer can't add markup, start anything or open an address. Only
// the sites under an answer from the web are links, and the page names one by
// its place, never by its address.
const $ = (id) => document.getElementById(id);
const box = $("text");
// The same numbers as app/roles.js, which checks them again.
const limits = { message: 40000, paste: 4000, pc: 4000, pcPastes: 12000 };
const add = '<path d="M12 5v14M5 12h14"/>';
const bin =
  '<path d="M5 7h14M10 7V4.500h4V7M7 7l.8 12.500h8.400L17 7M10.500 10.500v5.500M13.500 10.500v5.500"/>';
const copies =
  '<rect x="8.500" y="8.500" width="11" height="11" rx="2"/><path d="M15.500 5.500a1.500 1.500 0 0 0-1.500-1.500H6A1.500 1.500 0 0 0 4.500 5.500V14A1.500 1.500 0 0 0 6 15.500"/>';
const lines = '<path d="M5 7h14M5 12h14M5 17h9"/>';
const efforts = [
  ["fast", "Quick", "Fast answers to easy things"],
  ["standard", "Normal", "Good for most things"],
  ["strongest", "Smart", "Thinks longer, uses more of your plan"],
];
const starts = [
  [
    "Fix a Roblox script",
    "Paste it and say what goes wrong",
    "This Roblox script doesn’t do what I want. What goes wrong: ",
  ],
  [
    "Plan a level",
    "Say what you have and what players should learn",
    "Plan a level for my game with me. What I have: ",
  ],
  [
    "Pick a character",
    "Name the game and how you like to play",
    "Which character should I play first? The game and how I like to play: ",
  ],
];

let view;
// Long pastes, each folded into one line that opens for editing.
let pastes = [];
// Something in the message was pasted or dropped, until it is empty again.
let pasted = false;
// Pasted text stands in the box itself, not only folded beside it. And whether
// that ever happened here: undo brings such text back into an empty box.
let mixed = false;
let everMixed = false;
// A question of this page: a key that was found, or why a message can't go.
let card = null;
// What the next message does: "ask", or "pc" for that one message. And whether
// Claude's last answer stays out of it.
let does = "ask";
let left = false;
let shown;
// “Remember this?”: the words in its box while the person changes them, and its
// card, which stays the same element while they do.
let edit = null;
let idea = null;

const said = (error) => tr(reason(error));
const say = (text) => ($("live").textContent = text);
const count = (number) => number.toLocaleString("en");
const pastedLength = () =>
  pastes.reduce((sum, { text }) => sum + text.length, 0);
const length = () => box.value.length + pastedLength();
const lineCount = (text) => {
  const lines = text.split("\n").length;
  return lines === 1
    ? tr("Pasted text, 1 line")
    : tr("Pasted text, {count} lines", { count: count(lines) });
};
// A button that takes the place of another under the pointer, or under Enter,
// waits a moment before it answers.
const later = (act) => {
  const from = performance.now() + 400;
  return () => performance.now() >= from && act();
};
async function chat(act, ...values) {
  try {
    const done = await sky.chat(act, ...values);
    if (done?.text) {
      card = { title: done.text };
      render();
    }
    return done;
  } catch (error) {
    card = { title: tr("That didn’t work"), text: said(error) };
    render();
  }
}

/* ---------- answers ---------- */
// Only bold, lists and code get any looks. An address stays words.
function inline(text) {
  return text
    .split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/)
    .filter(Boolean)
    .map((part) =>
      /^`[^`]+`$/.test(part)
        ? h("code", { dir: "ltr" }, part.slice(1, -1))
        : /^\*\*[^*]+\*\*$/.test(part)
          ? h("b", null, part.slice(2, -2))
          : part,
    );
}
// `text()` is read when it is pressed: a script may still be growing.
function copyButton(kind, label, text) {
  const button = h(
    "button." + kind,
    {
      title: kind === "bare" ? tr("Copy") : null,
      "aria-label": label,
      onclick: async () => {
        await chat("copy", text());
        say(tr("Copied"));
        if (kind !== "tiny") return;
        button.textContent = tr("Copied");
        setTimeout(() => (button.textContent = label), 2000);
      },
    },
    kind === "bare" ? icon(copies) : label,
  );
  return button;
}
const languages = new Map([
  ["lua", "Lua"],
  ["luau", "Luau"],
  ["js", "JavaScript"],
  ["py", "Python"],
]);
function code(name) {
  const pre = h("pre", { dir: "ltr", tabindex: "0" });
  const node = h(
    ".code",
    null,
    h(
      "div",
      null,
      h("span", null, languages.get(name.toLowerCase()) ?? name),
      copyButton("tiny", tr("Copy code"), () => pre.textContent),
    ),
    pre,
  );
  return { node, pre };
}
function answer(text) {
  const out = [];
  let list, block;
  for (const line of text.split("\n")) {
    const fence = /^\s*```\s*([\w+#.-]*)/.exec(line);
    if (fence) {
      list = null;
      if (block) block = null;
      else out.push((block = code(fence[1])).node);
      continue;
    }
    if (block) {
      block.pre.append(block.pre.firstChild ? "\n" + line : line);
      continue;
    }
    const item = /^\s*(?:([-*•])|(\d+)[.)])\s+(.+)/.exec(line);
    if (item) {
      const kind = item[1] ? "ul" : "ol";
      if (list?.localName !== kind)
        out.push((list = h(kind, item[2] && { start: item[2] })));
      list.append(h("li", null, ...inline(item[3])));
      continue;
    }
    const plain = line.trim().replace(/^#{1,6}\s+(.*)$/, "**$1**");
    // A blank line between two items doesn't start a new list.
    if (!plain) continue;
    list = null;
    out.push(h("p", null, ...inline(plain)));
  }
  return out;
}
function fold(text) {
  const pre = h("pre", { tabindex: "0", dir: "auto", hidden: true }, text);
  const turn = h(
    "button.tiny",
    {
      "aria-expanded": "false",
      onclick: () => {
        pre.hidden = !pre.hidden;
        turn.setAttribute("aria-expanded", String(!pre.hidden));
        turn.textContent = pre.hidden ? tr("Show") : tr("Close");
      },
    },
    tr("Show"),
  );
  return h(
    ".paste",
    null,
    h("div", null, icon(icons.keys), h("span", null, lineCount(text)), turn),
    pre,
  );
}
// Where an answer from the web came from: what is a link shows its real site.
function origin({ at, sources = [], searched }) {
  if (!searched) return tr("Claude answered without searching the web");
  const sites = sources.flatMap((source, i) => [
    i ? ", " : " ",
    source.startsWith("https://")
      ? h(
          "button.site",
          { title: source, onclick: () => chat("site", at, i) },
          // As the main process wrote it: no sign-in and no port before the “/”.
          source.replace(/^https:\/\/(?:www\.)?/, "").split("/")[0],
        )
      : source,
  ]);
  return h(
    "span",
    null,
    sites.length ? tr("From the web:") : tr("From the web"),
    ...sites,
    " · " + tr("searched “{words}”", { words: searched }),
  );
}
function message(each) {
  if (each.from === "person")
    return h(
      ".me",
      { role: "group", "aria-label": tr("You") },
      each.text && h("p", { dir: "auto" }, each.text),
      ...(each.pastes ?? []).map(fold),
    );
  const notes = [
    typeof each.searched === "string" && origin(each),
    each.stopped && tr("You stopped this answer"),
    each.broken && tr("This answer broke off. {why}", { why: each.broken }),
    each.cut &&
      tr("This answer was longer than Aether keeps. The end is missing"),
    each.taken && tr("Aether took out something that looked like a key"),
    each.needs && tr("This needed your PC"),
    each.pc &&
      !each.unused &&
      (each.screen
        ? tr("Used your PC. Pictures of your screen went to Claude")
        : tr("Used your PC")),
    each.pc && each.local && tr("Claude doesn’t get this"),
    each.meeting &&
      tr("From your meeting. Claude can’t search the web in this chat"),
  ].filter(Boolean);
  return h(
    ".it",
    { dir: "auto", role: "group", "aria-label": "Claude" },
    ...answer(each.text),
    h(
      ".under",
      null,
      each.text && copyButton("bare", tr("Copy this answer"), () => each.text),
      h("div", null, ...notes.map((note) => h("div", null, note))),
    ),
  );
}

/* ---------- the conversation ---------- */
const ask = ({ title, text, body, small, buttons = [] }) =>
  h(
    ".ask",
    { role: "group", "aria-label": title },
    h("b", null, title),
    text && h("p", { dir: "auto" }, text),
    body,
    small && h("p", null, small),
    buttons.length > 0 &&
      h(
        "div",
        null,
        ...buttons.map(([kind, label, act]) => btn(kind, label, act)),
      ),
  );
// What the card says about Claude's last answer.
const along = {
  plain: "Its last answer goes along.",
  pasted: "Its last answer, made from pasted text, goes along.",
  screen: "Its last answer, made from what it saw on your screen, goes along.",
  web: "Its last answer used the web and stays out.",
  long: "Its last answer is too long and stays out.",
};
const cards = {
  other: () => ({
    title: tr("The chat needs Claude"),
    text: tr(
      "You use another AI now. You can still read and delete old chats.",
    ),
    buttons: [["pri", tr("Open Settings"), () => chat("settings")]],
  }),
  disconnected: () => ({
    title: tr("Claude is disconnected"),
    text: tr(
      "Connect it again to go on. You can still read and delete old chats.",
    ),
    buttons: [["pri", tr("Open Settings"), () => chat("settings")]],
  }),
  unsaved: (why) => ({
    title: tr("This chat isn’t saved"),
    text:
      why === "protect"
        ? tr(
            "Windows couldn’t protect the file. You can go on, but it is gone when you close Aether.",
          )
        : tr(
            "Aether couldn’t write the file. You can go on, but it is gone when you close Aether.",
          ),
    buttons: [["pri", tr("Try again"), () => chat("save")]],
  }),
  unread: () => ({
    title: tr("Your chats can’t be read"),
    text: tr(
      "Another program may use their folder. Nothing was deleted. You can go on in a new chat.",
    ),
    buttons: [["pri", tr("Try again"), () => chat("save")]],
  }),
  full: () => ({
    title: tr("You have 300 chats"),
    text: tr(
      "That is the most Aether keeps. Delete one in the list to start a new one. Your message is still in the box.",
    ),
  }),
  big: () => ({
    title: tr("This chat is full"),
    text: tr("Start a new one to go on. Your message is still in the box."),
  }),
  pclong: () => ({
    title: tr("Too long for your PC"),
    text: tr("Shorten it, or use Ask. Your message is still in the box."),
  }),
  needs: ({ at, text, kind, answer }) => ({
    title: tr("This needs your PC"),
    text:
      kind === "local"
        ? tr("Aether can do this without Claude: “{text}”.", { text })
        : [
            tr("Aether would do: “{text}”.", { text }),
            view.gets.pictures &&
              tr("Pictures of your screen go to Claude while it works."),
            tr(along[answer] ?? ""),
          ]
            .filter(Boolean)
            .join(" "),
    buttons: [
      [
        "sec",
        kind === "local" ? tr("Ask Claude") : tr("Not now"),
        later(() => chat("offer", at, false)),
      ],
      ["pri", tr("Use my PC"), later(() => chat("offer", at, true))],
    ],
  }),
  key: (key) => ({
    title: tr("This looks like a key"),
    text: tr(
      "“{key}…” can let someone into your account. Take it out before Claude gets it?",
      { key },
    ),
    small: tr("Aether catches some keys, not all, and not ordinary passwords."),
    buttons: [
      ["sec", tr("Send anyway"), later(() => send("anyway"))],
      ["pri", tr("Take it out"), later(() => send("out"))],
    ],
  }),
};
// “Remember this?” with the person's own words. Nothing is preset, no timer
// answers, and it takes no press in its first moment.
function rememberCard({ at, since, text, here, from }) {
  const editing = edit?.at === at ? edit : null;
  // Back after an answer, it is a new card and waits its moment again.
  const key = [at, since, here, !!editing].join();
  if (idea?.key === key) return idea.node;
  const answer = (what, words) =>
    later(() => {
      card = null;
      chat("remember", at, what, words?.());
    });
  const change = (next) =>
    later(() => {
      edit = next;
      render();
      const { node } = idea;
      (node.querySelector("input") ?? node.querySelector("button")).focus();
    });
  const title = tr("Remember this?");
  let node;
  if (editing) {
    const box = h("input.find", {
      "aria-label": tr("What to remember"),
      maxlength: 200,
      dir: "auto",
      spellcheck: "false",
      oninput: () => (editing.text = box.value),
    });
    box.value = editing.text;
    const save = answer("save", () => box.value);
    box.onkeydown = (event) => {
      if (event.key === "Enter" && !event.isComposing && !event.repeat) save();
    };
    node = ask({
      title,
      body: box,
      buttons: [
        ["sec", tr("Cancel"), change(null)],
        ["pri", tr("Save"), save],
      ],
    });
  } else
    node = ask({
      title,
      text: "“" + text + "”",
      small: here
        ? tr("Your own words. Saved only if you say yes.")
        : tr("From your chat “{title}”. Saved only if you say yes.", {
            title: from,
          }),
      buttons: [
        ["sec", tr("No, don’t ask again"), answer("no")],
        ["sec", tr("Edit"), change({ at, text })],
        ["pri", tr("Yes"), answer("yes")],
      ],
    });
  idea = { key, node };
  return node;
}
const empty = () =>
  h(
    ".empty",
    null,
    h("b", null, tr("Ask about your game, a script or anything else")),
    h(
      "p",
      null,
      tr(
        "In Ask, Claude only answers. It can’t see your screen or touch your PC.",
      ),
    ),
    !view.claude &&
      starts.map(([title, detail, words]) =>
        h(
          "button",
          {
            onclick: () => {
              box.value = words + box.value;
              measure();
              box.focus();
            },
          },
          tr(title),
          h("small", null, tr(detail)),
        ),
      ),
  );
// A script that is being written keeps its element, so a press on Copy code, a
// selection and the keyboard stay while it grows.
function grow(old, child) {
  const [name, label] = [old, child].map((node) => node.querySelector("span"));
  if (name.textContent !== label.textContent)
    name.textContent = label.textContent;
  const [pre, next] = [old, child].map((node) => node.querySelector("pre"));
  const [has, text] = [pre.textContent, next.textContent];
  if (!text.startsWith(has)) pre.textContent = text;
  else if (text !== has) pre.append(text.slice(has.length));
}
const pcWords = ({ waits }) =>
  waits
    ? tr("Waiting for its turn. It starts after you leave this window.")
    : tr("Aether is working on your PC…");
const searches = (words) => tr("Searching the web for “{words}”…", { words });
// The answer being written, redrawn at most once a frame.
let writing = null;
let frame = 0;
function write() {
  frame = 0;
  if (!writing) return;
  const { node, text } = writing;
  const { searching } = view.answering;
  node.className = text ? "it writing" : searching ? "wait finds" : "wait";
  if (searching)
    node.replaceChildren(draw("find"), h("span", null, searches(searching)));
  else if (!text)
    node.textContent = view.answering.pc
      ? pcWords(view.answering)
      : tr("Thinking…");
  else {
    const next = [
      // A new line, or half a mark, waits for what follows: shown now, it would
      // have to go again, and a selection with it.
      ...answer(text.replace(/\n`{0,2}$/, "")),
      h(".under", null, h("span", null, tr("Claude is writing…"))),
    ];
    // What hasn't changed stays, with a selection or the keyboard in it.
    next.forEach((child, i) => {
      const old = node.childNodes[i];
      if (!old) node.append(child);
      else if (old.isEqualNode(child)) return;
      else if (old.className === "code" && child.className === "code")
        grow(old, child);
      else old.replaceWith(child);
    });
    while (node.childNodes.length > next.length) node.lastChild.remove();
  }
  if (down) toEnd();
}
const pane = $("messages");
// The end stays in view, also when the box grows, until the person scrolls up.
let down = true;
const toEnd = () => (pane.scrollTop = pane.scrollHeight);
pane.onscroll = () =>
  (down = pane.scrollHeight - pane.scrollTop - pane.clientHeight < 40);
new ResizeObserver(() => down && toEnd()).observe(pane);

// The messages on screen, by when they were sent. One that is there already
// stays as it is, with a selection, an opened paste or the keyboard in it.
let kept = new Map();
function place(nodes) {
  nodes.forEach((node, i) => {
    if (pane.childNodes[i] !== node)
      pane.insertBefore(node, pane.childNodes[i] ?? null);
  });
  while (pane.childNodes.length > nodes.length) pane.lastChild.remove();
}
function drawMessages() {
  const { messages, id, from, unsaved } = view.chat;
  if (shown !== id) {
    kept = new Map();
    down = true;
  }
  shown = id;
  const nodes = messages.map((each, i) => {
    // Its card says it now. The line under the message is for later.
    if (each.needs && !each.text && view.offer?.at === each.at) return null;
    const key = [i, each.at, !!each.needs].join();
    if (!kept.has(key)) kept.set(key, message(each));
    return kept.get(key);
  });
  if (from > 0)
    nodes.splice(
      from,
      0,
      h(".old", null, tr("Claude no longer reads above this line")),
    );
  writing = null;
  if (view.answering?.here) {
    writing = { node: h("div", { dir: "auto" }), text: view.answering.text };
    nodes.push(writing.node);
  }
  const { trouble } = view;
  const asked = [
    view.claude && cards[view.claude](),
    view.unread && cards.unread(),
    unsaved && cards.unsaved(unsaved),
    trouble && {
      ...trouble,
      buttons:
        trouble.again === false
          ? []
          : [["pri", tr("Try again"), later(() => send())]],
    },
    view.offer && cards.needs(view.offer),
    card,
  ].filter(Boolean);
  const { remember, told } = view;
  if (!nodes.length && !asked.length) nodes.push(empty());
  if (typeof told === "boolean")
    nodes.push(
      h(
        ".old",
        null,
        told
          ? tr("Saved in My notes")
          : tr("Not saved. Aether won’t ask that again"),
      ),
    );
  const has = () =>
    [pane, $("later")].some((node) => node.contains(document.activeElement));
  const held = has();
  const memo = remember ? rememberCard(remember) : null;
  if (memo && remember.here) nodes.push(memo);
  // From another chat, or an earlier one: above the box.
  if (memo && !remember.here) {
    if (!$("later").contains(memo)) $("later").replaceChildren(memo);
  } else $("later").replaceChildren();
  place([...nodes.filter(Boolean), ...asked.map(ask)]);
  if (held && !has()) box.focus();
  write();
  down ||= asked.length > 0;
  if (down) toEnd();
}
function drawList() {
  const { list, chat: now } = view;
  const today = new Date().setHours(0, 0, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  const when = (at) =>
    at >= today
      ? new Date(at).toLocaleTimeString("en", { timeStyle: "short" })
      : at >= today - day
        ? tr("Yesterday")
        : new Date(at).toLocaleDateString("en", {
            day: "numeric",
            month: "long",
          });
  const row = ({ id, title, at, broken }) => {
    const name = broken ? tr("This chat can’t be read") : title;
    return h(
      ".chat" + (id === now.id ? ".on" : ""),
      null,
      h(
        "button",
        {
          "data-key": id,
          "aria-current": id === now.id && "true",
          disabled: broken,
          onclick: () => {
            card = null;
            folded(true);
            chat("open", id);
          },
        },
        h("span", { dir: "auto" }, name),
        !broken && h("small", null, when(at)),
      ),
      h(
        "button.bare",
        {
          "data-key": "delete " + id,
          title: tr("Delete"),
          "aria-label": tr("Delete “{name}”", { name }),
          onclick: () => chat("delete", id),
        },
        icon(bin),
      ),
    );
  };
  const group = (label, rows) =>
    rows.length ? [h(".lab", null, label), ...rows.map(row)] : [];
  const { scrollTop } = $("list");
  const held = $("list").contains(document.activeElement);
  const key = document.activeElement?.dataset?.key;
  $("list").replaceChildren(
    h(
      "button.new" + (now.messages.length ? "" : ".on"),
      { onclick: fresh, title: "Ctrl + N" },
      icon(add),
      tr("New chat"),
    ),
    ...group(
      tr("Today"),
      list.filter(({ at }) => at >= today),
    ),
    ...group(
      tr("Earlier"),
      list.filter(({ at }) => at < today),
    ),
    ...(list.length
      ? [
          h(
            "button.quiet",
            { onclick: () => chat("clear") },
            tr("Delete all chats…"),
          ),
        ]
      : []),
  );
  $("list").scrollTop = scrollTop;
  // Every row is new, so the keyboard goes back to where it was.
  if (held)
    (
      $("list").querySelector(`[data-key="${key}"]`) ??
      $("list").querySelector("button")
    ).focus();
  $("title").textContent = now.title;
}
function render() {
  if (!view) return;
  drawList();
  drawMessages();
  measure();
}
function fresh() {
  card = null;
  folded(true);
  chat("new");
  box.focus();
}
function folded(on) {
  document.querySelector("main").classList.toggle("listed", !on);
  $("toggle").setAttribute("aria-expanded", String(!on));
}

/* ---------- the box ---------- */
// What a message for the PC takes along (CHAT-11), or why it can't go.
const sees = "Claude gets pictures of your screen";
const goesAlong = {
  plain: sees + " and its last answer",
  pasted: sees + " and its last answer, made from pasted text",
  screen: sees + " and its last answer, made from what it saw there",
  web: sees + ". Its last answer used the web and stays out",
  long: sees + ". Its last answer is too long and stays out",
};
function pcLine() {
  const typed = box.value.length;
  const bad = (text, total = 0, most = 0) => ({
    kind: "bad",
    text: tr(text, { total: count(total), most: count(most) }),
  });
  if (typed > limits.pc)
    return bad(
      "Too long for your PC: {total} of {most} typed characters. Shorten it or use Ask",
      typed,
      limits.pc,
    );
  if (pastedLength() > limits.pcPastes)
    return bad(
      "Too long for your PC: {total} of {most} pasted characters. Shorten the pasted text",
      pastedLength(),
      limits.pcPastes,
    );
  if (pastes.length && !box.value.trim())
    return bad("Say in your own words what Aether should do with it");
  const last = left ? "" : view.last;
  const leave = ["plain", "pasted", "screen"].includes(last);
  if (view.gets.pictures)
    return {
      kind: "pc",
      text: tr(
        goesAlong[last] ??
          "Aether uses your PC. Claude also gets pictures of your screen",
      ),
      leave,
    };
  const blind = tr(
    "Aether uses your PC. Claude can’t see your screen yet, so it can only open apps",
  );
  return {
    kind: "pc",
    text: along[last] ? blind + ". " + tr(along[last]) : blind,
    leave,
  };
}
// Ask or Use my PC. It goes back to Ask after each message.
function chosen(next) {
  does = next;
  left = false;
  measure();
}
function askAgain() {
  $("does").replaceChildren(
    segments(
      tr("What this message does"),
      [
        ["ask", tr("Ask")],
        ["pc", tr("Use my PC")],
      ],
      "ask",
      (next) => {
        chosen(next);
        say($("goes").textContent);
      },
    ),
  );
  chosen("ask");
}
function measure() {
  if (!box.value) mixed = false;
  if (!box.value && !pastes.length) pasted = false;
  const total = length();
  pane.classList.toggle("typed", total > 0);
  const long = total > limits.message;
  const busy = !!view?.answering;
  const name = busy ? tr("Stop") : tr("Send");
  const go = $("send");
  if (go.title !== name) {
    go.title = name;
    go.setAttribute("aria-label", name);
    go.replaceChildren(draw(busy ? "stop" : "send"));
  }
  // Without Claude the words stay in view, to read, copy or change.
  const pc = does === "pc" && !busy && !view?.claude ? pcLine() : null;
  go.disabled = !busy && (long || !!view?.claude || pc?.kind === "bad");
  const { notes, about } = view?.gets ?? {};
  $("leave").hidden = !pc?.leave;
  $("goes").className = pc ? pc.kind : long ? "bad" : "";
  if (pc) $("goes").textContent = pc.text;
  else
    $("goes").textContent = long
      ? tr(
          pastes.length
            ? "Too long: {total} of {most} characters. Shorten the pasted text"
            : "Too long: {total} of {most} characters. Shorten it",
          { total: count(total), most: count(limits.message) },
        )
      : busy && !view.answering.here
        ? view.answering.waits
          ? tr("A message from another chat waits for its turn on your PC")
          : view.answering.pc
            ? tr("Aether is still working on your PC for another chat")
            : tr("Claude is still writing in another chat")
        : // While its task works, what Claude gets isn't what this line says.
          view?.claude || view?.answering?.pc
          ? ""
          : tr(
              about && notes
                ? "Claude gets this chat, About me and some notes, not your screen"
                : notes
                  ? "Claude gets this chat and some notes, not your screen"
                  : "Claude gets this chat, not your screen",
            );
  const effort = efforts.find(([tier]) => tier === view?.effort);
  $("effort").replaceChildren(
    tr("Effort: {name}", { name: tr(effort?.[1] ?? "Normal") }),
    draw("go"),
  );
}
// Another text needs another look: what was asked about the old one goes.
function edited() {
  if (card) {
    card = null;
    render();
  }
  measure();
}
function drawPastes() {
  $("pastes").replaceChildren(
    ...pastes.map((paste) => {
      const title = h("span", null, lineCount(paste.text));
      const area =
        paste.open &&
        h("textarea", {
          "aria-label": tr("Pasted text"),
          spellcheck: "false",
          dir: "auto",
          oninput: () => {
            paste.text = area.value;
            title.textContent = lineCount(paste.text);
            edited();
          },
        });
      if (area) area.value = paste.text;
      const turn = h(
        "button.tiny",
        {
          "aria-expanded": String(!!paste.open),
          onclick: () => {
            paste.open = !paste.open;
            drawPastes();
          },
        },
        paste.open ? tr("Close") : tr("Open"),
      );
      const remove = h(
        "button.tiny",
        {
          onclick: () => {
            pastes = pastes.filter((each) => each !== paste);
            drawPastes();
            box.focus();
          },
        },
        tr("Remove"),
      );
      return h(
        ".paste" + (paste.open ? ".open" : ""),
        null,
        h("div", null, icon(icons.keys), title, paste.open && remove, turn),
        area,
      );
    }),
  );
  measure();
}
// Text from the clipboard, a drop or the bar. A short one is the box's own.
function take(event, data) {
  const text = data?.getData("text/plain") ?? "";
  if (text && text.length <= limits.paste) return void mix();
  event.preventDefault();
  if (text) hold(text);
}
function mix() {
  pasted = mixed = everMixed = true;
}
function hold(text) {
  pasted = true;
  pastes.push({ text: text.replace(/\r\n?/g, "\n") });
  edited();
  drawPastes();
}
const draft = () => ({
  text: box.value,
  pastes: pastes.map(({ text }) => text),
  pasted,
  mixed,
});
// What was in the box before, in front of what is in it now.
function restore(from) {
  box.value = [from.text, box.value].filter(Boolean).join("\n\n");
  pastes = [...from.pastes.map((text) => ({ text })), ...pastes];
  pasted ||= from.pasted;
  if (from.mixed) mix();
  edited();
  drawPastes();
}
let sending = false;
async function send(keys) {
  if (sending || view?.answering || view?.claude) return;
  if (length() > limits.message) return;
  if (!box.value.trim() && !pastes.length) return;
  sending = true;
  card = null;
  const sent = draft();
  // The box empties at once. What can't go comes back.
  box.value = "";
  pastes = [];
  drawPastes();
  const done = await chat(
    "send",
    sent,
    keys,
    ...(does === "pc" ? [{ leave: left }] : []),
  );
  sending = false;
  if (done?.ok) {
    const pc = does === "pc";
    if (pc) askAgain();
    if (done.said) return say(done.said);
    return say(pc ? pcWords(view.answering ?? {}) : tr("Thinking…"));
  }
  restore(sent);
  if (done && cards[done.reason]) {
    card = cards[done.reason](done.key);
    say(card.title);
  }
  render();
  box.focus();
}

/* ---------- effort ---------- */
function openEffort(on) {
  $("efforts").hidden = !on;
  $("effort").setAttribute("aria-expanded", String(on));
  if (!on) return;
  $("efforts").replaceChildren(
    ...efforts.map(([tier, name, detail]) =>
      h(
        "button",
        {
          role: "menuitemradio",
          "aria-checked": String(tier === view.effort),
          onclick: () => {
            openEffort(false);
            $("effort").focus();
            chat("effort", tier);
          },
        },
        tr(name),
        h("small", null, tr(detail)),
      ),
    ),
    h("p", null, tr("Also changes the bar")),
  );
  $("efforts").querySelector('[aria-checked="true"]')?.focus();
}
$("effort").onclick = () => openEffort($("efforts").hidden);
$("efforts").onkeydown = (event) => {
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
  if (!step) return;
  event.preventDefault();
  const all = [...$("efforts").querySelectorAll("button")];
  const at = all.indexOf(document.activeElement);
  all[(at + step + all.length) % all.length].focus();
};
document.addEventListener("pointerdown", (event) => {
  if (!event.target.closest(".menu")) openEffort(false);
});

/* ---------- keys and messages ---------- */
box.placeholder = tr("Write to Claude. Shift + Enter makes a new line");
box.setAttribute("aria-label", tr("Write to Claude"));
// Claude is kept ready while they write (WARM-1): at most twice a minute, which
// keeps its sign-in check under a minute old.
const typingMs = 30000;
let typedAt = -Infinity;
box.oninput = (event) => {
  if (box.value && performance.now() - typedAt >= typingMs) {
    typedAt = performance.now();
    sky.typing();
  }
  if (everMixed && /^history/.test(event.inputType)) mix();
  edited();
};
box.onpaste = (event) => take(event, event.clipboardData);
// A file dropped anywhere does nothing, and never replaces the page.
document.ondragover = (event) => event.preventDefault();
document.ondrop = (event) => {
  if (event.target === box) return take(event, event.dataTransfer);
  event.preventDefault();
};
box.onkeydown = (event) => {
  if (event.key !== "Enter" || event.shiftKey || event.isComposing) return;
  event.preventDefault();
  if (!event.repeat) send();
};
$("box").onsubmit = (event) => {
  event.preventDefault();
  if (view?.answering) chat("stop");
  else send();
};
$("leave").textContent = tr("Leave it out");
$("leave").onclick = () => {
  left = true;
  measure();
  box.focus();
};
$("toggle").append(icon(lines), tr("Chats"));
$("toggle").onclick = () =>
  folded($("toggle").getAttribute("aria-expanded") === "true");
$("add").append(icon(add));
$("add").setAttribute("aria-label", tr("New chat"));
$("add").onclick = fresh;
document.onkeydown = (event) => {
  if (event.isComposing) return;
  if (event.ctrlKey && !event.shiftKey && !event.altKey && event.key === "n") {
    event.preventDefault();
    return fresh();
  }
  if (event.key !== "Escape") return;
  event.preventDefault();
  if (!$("efforts").hidden) {
    openEffort(false);
    $("effort").focus();
  } else if (view?.answering) chat("stop");
};
window.addEventListener("beforeunload", () => sky.keep(draft()));

sky.on((name, data) => {
  if (name === "text") {
    if (!writing) return;
    if (!writing.text) say(tr("Claude is writing…"));
    writing.text += data;
    frame ||= requestAnimationFrame(write);
  } else if (name === "draft") restore(data);
  else if (name === "words") {
    // The bar doesn't say what was pasted there, so all of it counts as pasted.
    if (data.length > limits.paste) hold(data);
    else {
      mix();
      box.value = [box.value, data].filter(Boolean).join("\n\n");
    }
    edited();
    box.focus();
  } else if (name === "state") {
    const wrote = view?.answering;
    const first = !view;
    const before = view;
    if (view && view.chat.id !== data.chat.id && does === "pc") askAgain();
    view = data;
    if (first) askAgain();
    const words = data.answering?.searching;
    if (words && words !== wrote?.searching) say(searches(words));
    if (typeof data.told === "boolean" && data.told !== before?.told)
      say(
        data.told
          ? tr("Saved in My notes")
          : tr("Not saved. Aether won’t ask that again"),
      );
    if (data.trouble) say(data.trouble.title + ". " + data.trouble.text);
    else if (wrote && !data.answering) {
      const last = data.chat.messages.at(-1);
      say(
        last?.stopped
          ? tr("You stopped this answer")
          : last?.broken
            ? tr("This answer broke off. {why}", { why: last.broken })
            : wrote.pc
              ? last?.unused
                ? last.text
                : tr("Aether is done on your PC")
              : last?.needs
                ? tr("This needs your PC")
                : data.remember
                  ? tr("Claude answered. Remember this?")
                  : tr("Claude answered"),
      );
    }
    render();
    if (first) box.focus();
  }
});
setPlatform("win32");
