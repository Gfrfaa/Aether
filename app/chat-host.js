// The chat window on Windows (D61, D70, D71, PRODUCT.md CHAT-1 to CHAT-14) and what
// it may do. The main process owns the window, the chats and the one request to
// Claude. The page only shows things and says what was pressed
// (app/chat-preload.js).
//
// In Ask, Claude only answers. The request has the role "chat": no picture, no
// tool, and a reply that is words and whether it needs the PC, which only shows a
// card. Or it is one question for a web search, which this file then asks of the
// researcher, once. A message the person sends as “Use my PC” is handed to
// app/main.js, which runs it like a request from the bar. That is the one way
// from here to the PC: nothing in this file sends input or takes a picture. A
// note is saved, and a site opened, only on the person's own press here.
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const { fromWindow } = require("./ipc-guard");
const { blurs, buttons, overlap, solid } = require("./settings-host");
const { clean, most, size } = require("./chats");
const { takeOut, withoutKeys } = require("./chat-secrets");
const { answerLimit, chatLength, chatLimits, pcLimits } = require("./roles");
const { pageOf, withPages } = require("./lookup");
const { ProviderError, errors } = require("./intelligence/provider");
const { message: explain } = require("./intelligence/claude-client");

const normal = Object.freeze({ width: 900, height: 720 });
const least = Object.freeze({ width: 440, height: 560 });
// The open bar hangs in the first of these DIPs of the work area.
const underBar = 56;
// The search gets a typed message up to this long. Of a longer one only the
// question goes: nothing is cut.
const searchMessage = 4000;
// “Remember this?” is asked at most so often a day, and once in a chat.
const offersADay = 3;
// A click that was already on its way shouldn't answer a new card.
const settle = 400;
// Room for the longest answer in a chat's file.
const answerRoom = 100 * 1024;

const isText = (value) => typeof value === "string";
// What the page wants to send, or null when it is nothing.
function readDraft(value) {
  if (!value || !isText(value.text) || !Array.isArray(value.pastes))
    return null;
  if (!value.pastes.every(isText)) return null;
  const pastes = value.pastes.filter((paste) => paste.trim());
  const text = value.text.trim();
  if (!text && !pastes.length) return null;
  return {
    from: "person",
    text,
    at: Date.now(),
    ...(pastes.length ? { pastes } : {}),
    ...(pastes.length || value.pasted === true ? { pasted: true } : {}),
    // Pasted text stands in the box itself, between the typed words or alone.
    ...(value.mixed === true || (value.pasted === true && !pastes.length)
      ? { mixed: true }
      : {}),
  };
}
// Where Claude starts to read: whole messages, newest first, up to the limit.
// What stays on this PC (`local`) takes no room.
function readsFrom(messages) {
  let room = chatLimits.earlier;
  let from = messages.length;
  const length = (each) => (each.local ? 0 : chatLength(each));
  while (from > 0 && (room -= length(messages[from - 1])) >= 0) from--;
  return from;
}

// Claude's last answer in Ask, and whether a task gets it (CHAT-11): "plain",
// "pasted" or "screen" for what it rests on. One that used the web stays out,
// and so does one that is too long to go whole. What came of a task is no answer.
function lastAnswer(messages) {
  const last = messages.findLast(
    (each) => each.from === "claude" && !each.pc && !each.local && each.text,
  );
  if (!last) return { kind: "", text: "" };
  if (last.web) return { kind: "web", text: "" };
  if (last.text.length > pcLimits.answer) return { kind: "long", text: "" };
  const kind = last.pasted ? "pasted" : last.screen ? "screen" : "plain";
  return { kind, text: last.text };
}

// create(options): a new BrowserWindow. chats: app/chats.js. claude: the
// chat's own ClaudeCode. refuses(): "" or why Claude can't be asked, "other" or
// "disconnected". about(), notes(text, before), preferences(), tier(): what
// goes with a message. pick(tier): the person's effort. review(words): the
// question window. busy(): whether Aether is working. room: get() and
// set(size), the size kept. leftOut(win): whether Windows keeps the window out
// of pictures now. wake(): a warm Claude process, by the bar's own rules.
// local(text): whether it is a built-in command. pictures(): whether Claude gets
// pictures of the screen. use(work): starts a task and returns how to stop it,
// and with true how to forget it as well. noted(text): for the bar's own words
// about My notes (“remember …”), what does them and gives the answer.
// visit(address): opens a site in the browser. memory: suggest(text), suggests(),
// keep(words) and decline(words) of app/notes.js. offered: get() and set(value),
// the chats that got “Remember this?” today.
function createChat({
  create,
  ipcMain,
  screen,
  theme,
  release,
  dir = __dirname,
  chats,
  claude,
  refuses,
  about = () => "",
  notes = () => [],
  notesOn = () => false,
  preferences = () => "",
  tier,
  pick,
  review,
  busy,
  settings,
  copy,
  room,
  leftOut,
  wake = () => {},
  local = () => false,
  pictures = () => false,
  use,
  noted = () => null,
  visit = () => {},
  memory = { suggest: () => "", suggests: () => false },
  offered = { get: () => null, set: () => {} },
  today = () => new Date().toDateString(),
  tr,
  delay = wait,
  now = () => performance.now(),
}) {
  let win = null;
  let loaded = false;
  let current = chats.create();
  // The one answer being written, { chat, sent, text, controller }, or the one
  // task at work, { chat, pc, stop, waits }.
  let round = null;
  // Every task of the chats that are still here: one that was paused goes on in
  // the bar, and one that failed can have Try again there. `runs`: it is at work.
  const tasks = new Set();
  // The card “This needs your PC”: { at, since, kind, said, sent }. In memory
  // only, so it is gone once the chat is left.
  let offer = null;
  // The card “Remember this?”: { chat, at, since, words, waits }. In memory only.
  // It is asked in its own chat, and anywhere once the window was closed.
  let idea = null;
  // A chat as it is now. Another copy of it can be older, and saving that would
  // lose what came since.
  const chatOf = (id) =>
    round?.chat.id === id
      ? round.chat
      : current.id === id
        ? current
        : chats.get(id);
  // Nothing is written any more, so a card shows again and waits its moment.
  // A task that was carried on is the one at work again.
  function rest() {
    const next = [...tasks].find((each) => each.runs) ?? null;
    if (next) next.chat = chatOf(next.chat.id) ?? next.chat;
    round = next;
    if (idea) idea.since = now();
    if (offer) offer.since = now();
  }
  // What was said to it, for one small line: { chat, saved }.
  let told = null;
  let trouble = null;
  // Messages that failed while another chat was open, by the id of their own:
  // { sent, said }. They go back in the box when that chat is opened.
  const failed = new Map();
  // What was in the box when the window closed, and words the bar hands over.
  let draft = null;
  let words = "";
  // Whether pictures may be taken now, and when that last changed.
  let guarded = false;
  // Whether the window stepped aside for its own task.
  let parked = false;
  let movedAt = -Infinity;

  const active = () => !!win && !win.isDestroyed();
  const ready = () => active() && loaded;
  const post = (name, data) => {
    if (ready()) win.webContents.send("chat", name, data);
  };
  const state = () => ({
    list: chats.list(),
    chat: { ...current, from: readsFrom(current.messages) },
    claude: refuses(),
    answering: round && {
      here: round.chat === current,
      text: round.text,
      ...(round.pc ? { pc: true } : {}),
      ...(round.waits ? { waits: true } : {}),
      ...(round.searching ? { searching: round.searching } : {}),
    },
    last: lastAnswer(current.messages).kind,
    // Its press would do nothing while a task that was carried on works.
    offer: round
      ? null
      : offer && {
          at: offer.at,
          text: offer.said.text,
          kind: offer.kind,
          answer: lastAnswer(current.messages).kind,
        },
    remember: asksNow() && {
      at: idea.at,
      since: idea.since,
      text: idea.words,
      here: idea.chat === current.id,
      from: chats.list().find(({ id }) => id === idea.chat)?.title ?? "",
    },
    told: told?.chat === current.id ? told.saved : null,
    trouble,
    unread: chats.unread(),
    effort: tier(),
    gets: { notes: notesOn(), about: !!about(), pictures: pictures() },
  });
  // Settings call this at every change: without a window no file is read.
  const push = () => {
    if (ready()) post("state", state());
  };

  function keep(chat) {
    const done = chats.save(chat);
    chat.unsaved = done.ok ? undefined : done.reason;
  }
  // What an answer or an outcome rests on, from all that Claude had in view.
  const marks = (seen) =>
    Object.fromEntries(
      ["pasted", "web", "screen"]
        .filter((mark) => seen.some((each) => each[mark] && !each.local))
        .map((mark) => [mark, true]),
    );
  // The answer is over: whole, or as far as it came. `broken` says why it
  // ended early by itself.
  function end(mine, answer) {
    rest();
    const { messages } = mine.chat;
    const seen = messages.slice(mine.from);
    // A card needs the person's own words. What they pasted asks for nothing.
    const needs = answer.pc === true && !!mine.said.text && !mine.said.mixed;
    const long = needs && !fits(mine.said);
    if (long && !answer.text) {
      giveBack(mine, tooLong(tr("Your message is still in the box.")));
      return push();
    }
    const said =
      answer.pc && !needs && !answer.text
        ? tr("Say in your own words what Aether should do on your PC.")
        : answer.text;
    const text = withoutKeys(said);
    messages.push(
      clean({
        from: "claude",
        text,
        at: Date.now(),
        ...(text === said ? {} : { taken: true }),
        ...(answer.broken ? { broken: answer.broken } : {}),
        ...(answer.stopped ? { stopped: true } : {}),
        ...(answer.cut ? { cut: true } : {}),
        ...(needs ? { needs } : {}),
        ...marks(seen),
        ...answer.found,
      }),
    );
    if (needs && mine.chat === current) {
      if (long) trouble = tooLong();
      else offers("claude", mine);
    }
    if (!needs && !answer.stopped && !answer.broken) wonder(mine);
    keep(mine.chat);
    push();
    if (active() && win.isFocused()) wake();
  }
  // A message in the open chat was not answered: it goes back in the box. By its
  // time, because what came of a task can stand after it.
  function takeBack({ sent, said, at }) {
    current.messages = current.messages.filter(
      (each) => each.from !== "person" || each.at !== at,
    );
    if (current.messages.length) keep(current);
    else chats.remove(current.id);
    trouble = said;
    post("draft", sent);
  }
  // In another chat by now: when that one is opened.
  function giveBack(mine, said) {
    const lost = { sent: mine.sent, said, at: mine.said.at };
    if (mine.chat === current) takeBack(lost);
    else failed.set(mine.chat.id, lost);
  }
  const tooLong = (more) => ({
    title: tr("Too long for your PC"),
    text: [tr("Send a shorter message."), more].filter(Boolean).join(" "),
    again: false,
  });
  function fail(mine, error) {
    const why = explain(error, tr).replace(
      / (?:Nothing was done|Quick commands still work|Aether ignored that answer)\./g,
      "",
    );
    // What was written stays, but nothing of a reply that is refused (CHAT-1).
    const refused = [errors.badReply, errors.unsafe].includes(error?.code);
    if (mine.text.trim() && !refused)
      return end(mine, { text: mine.text, broken: why });
    rest();
    const [, title, more] = /^(.+?)\.(?:\s+(.*))?$/s.exec(why);
    giveBack(mine, {
      title,
      text: [more, tr("Your message is still in the box.")]
        .filter(Boolean)
        .join(" "),
    });
    push();
  }
  // Stop, for this window's answer or its own task only. What was written stays.
  function stop() {
    const mine = round;
    if (!mine) return false;
    if (mine.pc) {
      mine.runs = false;
      rest();
      mine.stop?.();
      push();
      return true;
    }
    end(mine, { text: mine.text, stopped: true });
    mine.controller.abort();
    return true;
  }

  // `choice` is there when the person chose Use my PC for this message:
  // { leave }, whether Claude's last answer stays out.
  function send(value, keys, choice) {
    if (refuses()) {
      push();
      return { ok: false, reason: "claude" };
    }
    if (round) return { ok: false, reason: "busy" };
    if (choice && !win.isFocused()) return { ok: false };
    let said = readDraft(value);
    if (!said) return { ok: false, reason: "empty" };
    if (chatLength(said) > chatLimits.message)
      return { ok: false, reason: "long" };
    if (choice && !fits(said)) return { ok: false, reason: "pclong" };
    const { messages } = current;
    if (!messages.length && chats.count() >= most.chats)
      return { ok: false, reason: "full" };
    if (size([...messages, said]) + answerRoom > most.bytes)
      return { ok: false, reason: "big" };
    const found = [said.text, ...(said.pastes ?? [])]
      .map((text) => takeOut(text).found)
      .find(Boolean);
    if (found && keys === "out") said = clean(said);
    else if (found && keys !== "anyway")
      return { ok: false, reason: "key", key: found.slice(0, 20) };
    const note = !choice && !said.pasted && noted(said.text);
    if (note && busy()) return working;
    if (note && !win.isFocused()) return { ok: false };
    offer = told = trouble = null;
    messages.push(clean(said));
    if (note) return writeNote(note);
    if (choice) start(said, choice.leave === true);
    else if (!said.pasted && fits(said) && local(said.text)) {
      messages.at(-1).local = true;
      offers("local", { said, sent: value });
    } else return askClaude(said, value);
    keep(current);
    push();
    return { ok: true };
  }
  // The bar's own words about My notes, with the bar's own answer. Claude gets
  // neither.
  async function writeNote(act) {
    const chat = current;
    chat.messages.at(-1).local = true;
    keep(chat);
    push();
    const text = await act().catch(() => tr("Nothing changed."));
    chat.messages.push(
      clean({ from: "claude", text, at: Date.now(), local: true }),
    );
    keep(chat);
    push();
    return { ok: true, said: text };
  }
  // A message of the person's goes to Claude, for an answer in words.
  function askClaude(said, value, asked = current.messages.at(-1)) {
    const before = current.messages.filter((each) => each !== asked);
    const from = readsFrom(before);
    const earlier = before.slice(from).filter((each) => !each.local);
    const mine = {
      chat: current,
      said,
      sent: value,
      from,
      text: "",
      controller: new AbortController(),
    };
    round = mine;
    keep(current);
    push();
    const typed = earlier.filter((each) => each.from === "person");
    const heard = current.messages.some((each) => each.meeting);
    claude
      .request(
        {
          request: said.text,
          // What was heard in a meeting never chooses what is searched (MEET-8).
          ...(heard ? { lookup: false } : {}),
          ...(said.mixed ? { requestPasted: true } : {}),
          pastes: said.pastes,
          earlier,
          preferences: preferences(),
          about: about(),
          notes: notes(
            said.text,
            typed.slice(-2).map((each) => each.text),
          ),
        },
        {
          role: "chat",
          tier: tier(),
          signal: mine.controller.signal,
          onText: (piece) => {
            if (round !== mine) return;
            mine.text += piece;
            if (mine.chat === current) post("text", piece);
          },
        },
      )
      .then(
        ({ answer, cut, pc, lookup }) => {
          if (round !== mine) return;
          if (lookup && heard) broke(mine, new ProviderError(errors.badReply));
          else if (lookup) search(mine, lookup);
          else end(mine, { text: answer, cut, pc });
        },
        (error) => broke(mine, error),
      );
    return { ok: true };
  }
  function broke(mine, error) {
    if (round !== mine) return;
    // Stopped from the bar, Disconnect, the emergency stop or quit.
    if (error?.code === errors.cancelled)
      end(mine, { text: mine.text, stopped: true });
    else fail(mine, error);
  }
  // Claude asked a question instead of answering: one web search, by the role
  // researcher (CHAT-14). It gets the question and the words typed now, not the
  // chat, a paste, a note or About me. Its answer is the answer.
  function search(mine, question) {
    const { text, mixed } = mine.said;
    const words = (list) => list.join("”, “");
    mine.text = "";
    mine.searching = question;
    push();
    claude
      .request(
        {
          ...(text && !mixed && text.length <= searchMessage
            ? { objective: text }
            : {}),
          lookup: question,
          preferences: preferences(),
        },
        {
          role: "researcher",
          tier: tier(),
          signal: mine.controller.signal,
          onSearch: (list) => {
            if (round !== mine) return;
            mine.searching = words(list);
            push();
          },
        },
      )
      .then(
        (found) => {
          if (round !== mine) return;
          const { answer, sources, searched } = found;
          end(mine, {
            text: answer,
            cut: answer.length >= answerLimit,
            // Without a search that came back there is no site to name.
            found: searched
              ? {
                  web: true,
                  searched: words(found.words) || question,
                  sources: withPages(sources, found.pages),
                }
              : { searched: "" },
          });
        },
        (error) => broke(mine, error),
      );
  }

  // ---- “Remember this?” (MEMORY-15, MEMORY-16) ----
  const asksNow = () =>
    !!idea &&
    !round &&
    (idea.chat === current.id || idea.waits) &&
    memory.suggests();
  // After a whole answer, a fixed rule looks at the words the person typed for
  // it, never at a message with a paste. At most one card at a time.
  function wonder({ chat, said }) {
    if (idea || said.pasted) return;
    const words = memory.suggest(said.text);
    if (!words) return;
    const day = today();
    const kept = offered.get();
    const asked =
      kept?.day === day && Array.isArray(kept.chats) ? kept.chats : [];
    if (asked.length >= offersADay || asked.includes(chat.id)) return;
    offered.set({ day, chats: [...asked, chat.id] });
    idea = { chat: chat.id, at: Date.now(), since: now(), words, waits: false };
  }
  // The person's press: "yes", "no", or "save" with the words of the box.
  function answerIdea(at, what, text) {
    if (!asksNow() || idea.at !== at || now() - idea.since < settle) return;
    if (!win.isFocused()) return;
    // Aether's own input never answers it.
    if (busy()) return working;
    const done =
      what === "yes"
        ? memory.keep(idea.words)
        : what === "save"
          ? memory.keep(text)
          : what === "no" && memory.decline(idea.words);
    if (!done) return;
    if (!done.ok) return { ok: false, text: done.text };
    idea = null;
    told = { chat: current.id, saved: what !== "no" };
    push();
    return { ok: true };
  }
  // Another view of it: a press that was on its way isn't for this one.
  const fresh = () => {
    offer = told = trouble = null;
    if (idea) idea.since = now();
  };

  // A source of an answer in the open chat, by its place. The page never names an
  // address, and nothing opens one but a press on it.
  function site(at, index) {
    const each = current.messages.find(
      (one) => one.from === "claude" && one.at === at,
    );
    const page = pageOf(each?.sources?.[index]);
    if (!page || !win.isFocused()) return;
    // The browser would come in front of the task's window.
    if (busy()) return working;
    return visit(page.href);
  }

  // ---- Use my PC (CHAT-2, CHAT-10 to CHAT-13) ----
  // Nothing is cut: a longer message is refused.
  const fits = ({ text, pastes = [] }) =>
    !!text &&
    text.length <= pcLimits.text &&
    chatLength({ pastes }) <= pcLimits.pastes;
  // A card with the person's own words. It starts nothing.
  function offers(kind, { said, sent }) {
    const { at } = current.messages.at(-1);
    offer = { at, since: now(), kind, said, sent };
  }
  // One task, from the person's own choice or click.
  function start(said, leave) {
    const last = lastAnswer(current.messages);
    const answer = leave ? "" : last.text;
    const { pasted = false, mixed = false, pastes = [], text } = said;
    const seen = [{ pasted }, answer ? { [last.kind]: true } : {}];
    const mine = { chat: current, pc: true, text: "", at: said.at };
    round = mine;
    tasks.add(mine);
    const work = {
      text,
      pastes,
      answer,
      pasted,
      mixed,
      // Whether it stands in the queue behind another task.
      waits: (on) => {
        mine.waits = on;
        mine.runs = !on;
        if (mine.runs && !round) rest();
        if (round === mine) push();
      },
      done: (result) => report(mine, [...seen, result], result),
    };
    mine.stop = use(work);
    // Known already, so also a chat that is saved while it waits says it (CHAT-11).
    if (work.local)
      current.messages.find(
        (each) => each.from === "person" && each.at === mine.at,
      ).local = true;
  }
  // What came of it, in the chat it was asked in. Also after a pause that was
  // carried on, so there can be more than one. `local`: Claude had no part in it
  // or may not know the answer, so neither it nor the message goes there later.
  function report(mine, seen, { text, note, unused, local: stays }) {
    const chat = chatOf(mine.chat.id);
    mine.runs = false;
    if (round === mine) rest();
    if (chat) {
      const asked = chat.messages.find(
        (each) => each.from === "person" && each.at === mine.at,
      );
      if (stays && asked) asked.local = true;
      chat.messages.push({
        from: "claude",
        text: withoutKeys([text, note].filter(Boolean).join("\n\n")),
        at: Date.now(),
        pc: true,
        ...(unused ? { unused } : {}),
        ...(stays ? { local: true } : {}),
        ...marks(seen),
      });
      keep(chat);
    }
    push();
  }
  // The person's answer to the card: yes, or Not now. For a built-in command no
  // means that they want an answer about it.
  function decide(at, yes) {
    const mine = offer;
    if (!mine || mine.at !== at || now() - mine.since < settle) return;
    if (round || refuses()) return push();
    if (yes === true && !win.isFocused()) return;
    offer = null;
    // The card's own message. What came of a task can stand after it.
    const { messages } = current;
    const from = mine.kind === "claude" ? "claude" : "person";
    const place = messages.findIndex(
      (each) => each.from === from && each.at === at,
    );
    if (yes === true) {
      if (mine.kind === "claude") {
        // An answer that came with the card stays, without its mark.
        const { needs, ...answer } = messages[place];
        messages.splice(place, 1, ...(answer.text ? [answer] : []));
      }
      start(mine.said, false);
    } else if (mine.kind === "local") {
      delete messages[place].local;
      return askClaude(mine.said, mine.sent, messages[place]);
    }
    keep(current);
    push();
    return { ok: true };
  }

  const working = {
    ok: false,
    text: tr("Aether is working. Try again when it’s done."),
  };
  async function ask(act, title, details, yes) {
    if (busy()) return working;
    const allowed = await review({
      title,
      details,
      yes,
      no: tr("Keep"),
    }).catch(() => false);
    if (allowed !== true) return { ok: false };
    if (busy()) return working;
    const done = act();
    push();
    return done
      ? { ok: true }
      : {
          ok: false,
          text: tr("Couldn’t delete everything. Another program may use it."),
        };
  }
  function forget(id) {
    if (!round?.pc && (id === undefined || round?.chat.id === id)) stop();
    // Its tasks end, also one that was paused or waits, and their text goes too.
    for (const each of [...tasks])
      if (id === undefined || each.chat.id === id) {
        tasks.delete(each);
        if (round === each) rest();
        each.stop?.(true);
      }
    const done = id === undefined ? chats.clear() : chats.remove(id);
    if (id === undefined || current.id === id) current = chats.create();
    offer = told = trouble = null;
    if (id === undefined || idea?.chat === id) idea = null;
    if (id === undefined) failed.clear();
    else failed.delete(id);
    return done;
  }

  const acts = {
    send,
    offer: decide,
    remember: answerIdea,
    site,
    stop: () => ({ ok: stop() }),
    new() {
      if (current.messages.length) current = chats.create();
      fresh();
      push();
    },
    open(id) {
      const found = round?.chat.id === id ? round.chat : chats.get(id);
      if (found) current = found;
      fresh();
      if (found && failed.has(id)) {
        takeBack(failed.get(id));
        failed.delete(id);
      }
      push();
      return { ok: !!found };
    },
    save() {
      if (current.messages.length) keep(current);
      push();
    },
    async delete(id) {
      const row = chats.list().find((each) => each.id === id);
      if (!row) return void push();
      return ask(
        () => forget(id),
        tr("Delete this chat?"),
        (row.title ? "“" + row.title + "” " : "") +
          tr(
            "It is removed from this PC and can’t be brought back. Your notes stay.",
          ),
        tr("Delete"),
      );
    },
    async clear() {
      const count = chats.count();
      if (count < 2) return acts.delete(chats.list()[0]?.id);
      return ask(
        () => forget(),
        tr("Delete all {count} chats?", { count }),
        tr(
          "They are removed from this PC and can’t be brought back. Your notes stay.",
        ),
        tr("Delete"),
      );
    },
    effort(value) {
      // Another effort ends the bar's own request, as in Settings.
      if (busy()) return working;
      pick(value);
      push();
      return { ok: true };
    },
    settings: () => void settings(),
    copy(text) {
      if (isText(text) && text.length <= most.bytes) return copy(text);
    },
  };
  ipcMain.handle("chat", async (event, act, ...values) => {
    if (!owns(event)) throw Error("Unknown window.");
    if (!Object.hasOwn(acts, act)) throw Error("Unknown act.");
    return acts[act](...values);
  });
  // The page is going: what is in the box waits for the next time.
  ipcMain.on("chat:draft", (event, value) => {
    if (owns(event)) draft = readDraft(value) && value;
  });
  // They are writing. The page never says what.
  ipcMain.on("chat:typing", (event) => {
    if (owns(event) && win.isFocused()) wake();
  });

  // ---- the window ----
  const owns = (event) => active() && fromWindow(event, win);
  // As large as last time and as the display allows, in the middle, but with
  // its title bar out from under the open bar.
  function bounds() {
    const display = screen.getPrimaryDisplay();
    const area = display.workArea ?? display.bounds;
    // preferences.json can be damaged, and Windows takes no size but a number.
    const kept = room.get();
    const wanted =
      Number.isFinite(kept?.width) && Number.isFinite(kept?.height)
        ? kept
        : normal;
    const width = Math.min(Math.max(wanted.width, least.width), area.width);
    const height = Math.min(
      Math.max(wanted.height, least.height),
      area.height - underBar,
    );
    return {
      width,
      height,
      x: Math.round(area.x + (area.width - width) / 2),
      y: Math.round(area.y + Math.max(underBar, (area.height - height) / 2)),
    };
  }
  function fit() {
    const now = win.getBounds();
    const areas = screen.getAllDisplays().map((d) => d.workArea ?? d.bounds);
    if (!areas.some((area) => overlap(now, area))) win.setBounds(bounds());
  }
  // id: a chat to show first.
  function open({ text = "", id } = {}) {
    if (id) acts.open(id);
    if (text) words = words ? words + "\n\n" + text : text;
    if (active()) {
      if (win.isMinimized()) win.restore();
      fit();
      win.show();
      win.focus();
      handOver();
      return win;
    }
    const made = (win = create({
      ...bounds(),
      minWidth: least.width,
      minHeight: least.height,
      show: false,
      title: tr("Aether chat"),
      icon: path.join(dir, "../assets/icon.png"),
      backgroundColor: blurs(theme, release) ? "#00000000" : solid,
      backgroundMaterial: blurs(theme, release) ? "acrylic" : "none",
      titleBarStyle: "hidden",
      titleBarOverlay: buttons(theme),
      autoHideMenuBar: true,
      webPreferences: {
        preload: path.join(dir, "chat-preload.js"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
        webviewTag: false,
      },
    }));
    loaded = false;
    if (idea) idea.since = now();
    // Opened while a task or the microphone is on: out of every picture first.
    if (guarded) made.setContentProtection(true);
    movedAt = now();
    made.removeMenu?.();
    const { webContents } = made;
    webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    webContents.on("will-navigate", (event) => event.preventDefault());
    webContents.on("will-attach-webview", (event) => event.preventDefault());
    webContents.on("render-process-gone", () => made.destroy());
    webContents.on("did-finish-load", () => {
      if (made !== win) return;
      loaded = true;
      push();
      if (draft) post("draft", draft);
      draft = null;
      handOver();
    });
    made.once("ready-to-show", () => {
      if (made.isDestroyed()) return;
      made.show();
      made.focus();
    });
    made.on("focus", wake);
    const themed = () => {
      if (made.isDestroyed()) return;
      const on = blurs(theme, release);
      made.setBackgroundMaterial(on ? "acrylic" : "none");
      made.setBackgroundColor(on ? "#00000000" : solid);
      made.setTitleBarOverlay(buttons(theme));
    };
    theme?.on("updated", themed);
    screen.on?.("display-removed", fit);
    screen.on?.("display-metrics-changed", fit);
    made.on("resized", () => {
      if (made.isMaximized()) return;
      const { width, height } = made.getBounds();
      room.set({ width, height });
    });
    made.on("closed", () => {
      theme?.off("updated", themed);
      screen.off?.("display-removed", fit);
      screen.off?.("display-metrics-changed", fit);
      if (made !== win) return;
      win = null;
      offer = told = null;
      // Not answered: it waits for the next time, until Aether quits.
      if (idea) idea.waits = true;
      // Nothing goes on where nobody can see or stop it. A task shows in the bar.
      if (!round?.pc) stop();
    });
    made.loadFile(path.join(dir, "chat.html"));
    return made;
  }
  // The notes of a meeting (MEET-14), as a chat of its own. It only saves them: the
  // person's press opens it. Returns its id.
  function keepNotes(text) {
    const made = chats.create();
    const at = Date.now();
    const day = new Date(at).toLocaleString("en-GB", {
      dateStyle: "long",
      timeStyle: "short",
    });
    made.messages.push(
      clean({
        from: "claude",
        text: tr("Meeting notes, {day}", { day }) + "\n\n" + text,
        at,
        pasted: true,
        meeting: true,
      }),
    );
    keep(made);
    push();
    return made.id;
  }
  function handOver() {
    if (!words || !loaded) return;
    post("words", words);
    words = "";
  }
  function close({ quitting = false } = {}) {
    if (!round?.pc) stop();
    if (!active()) return;
    if (quitting) win.destroy();
    else win.close();
  }

  // ---- never in a picture (CHAT-3) ----
  const showing = () => active() && win.isVisible() && !win.isMinimized();
  const clear = () => !showing() || leftOut(win) === true;
  // On while a task runs or Aether listens.
  function guard(on) {
    if (guarded === on) return;
    guarded = on;
    movedAt = now();
    if (active()) win.setContentProtection(on);
  }
  // A task's input never lands on the chat (CHAT-7): the window goes to the
  // taskbar first, with what is in its box. Not under the person's own hands.
  function aside() {
    if (!showing() || win.isFocused()) return false;
    movedAt = now();
    win.minimize();
    return !showing();
  }
  // The person sent this window's own task: it steps aside, keyboard and all.
  function park() {
    if (!showing()) return false;
    guard(true);
    movedAt = now();
    win.minimize();
    return (parked = !showing());
  }
  // Back from the taskbar, without the keyboard: the task only looked.
  function back() {
    const was = parked;
    parked = false;
    if (!was || !active() || !win.isMinimized()) return;
    movedAt = now();
    win.showInactive();
  }
  const refused = () =>
    Error(
      tr(
        "Aether couldn’t keep the chat out of the picture, so it took none. Close the chat and ask again.",
      ),
    );
  // Every picture passes through here. Windows is asked just before and just
  // after it, never remembered: it says no for a window it isn't protecting.
  async function look(picture) {
    guard(true);
    if (active()) {
      // A shared screen can still hand out a frame from before.
      const rest = 120 - (now() - movedAt);
      if (rest > 0) await delay(rest);
      if (!clear()) {
        win.minimize();
        await delay(400);
        if (!clear()) throw refused();
      }
    }
    const result = await picture();
    if (!clear()) throw refused();
    return result;
  }

  return {
    open,
    close,
    stop,
    look,
    guard,
    aside,
    park,
    back,
    refresh: push,
    focused: () => active() && win.isFocused(),
    // Whether Esc goes to this window now, and not to the task at work (CHAT-7).
    keepsEsc: () => active() && win.isFocused() && !(round?.pc && !round.waits),
    get window() {
      return win;
    },
    keepNotes,
    full: () => chats.count() >= most.chats,
    count: () => chats.count(),
    unread: () => chats.unread(),
    // Delete everything, on the Stored data page, which has asked (STORE-10).
    clear() {
      draft = null;
      words = "";
      const done = forget();
      push();
      return done;
    },
  };
}

module.exports = { createChat, lastAnswer, readsFrom, least, normal };
