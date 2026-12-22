// The chat window on Windows (D61, PRODUCT.md CHAT-1 to CHAT-9) and what it
// may do. The main process owns the window, the chats and the one request to
// Claude. The page only shows things and says what was pressed
// (app/chat-preload.js).
//
// Claude only answers here. The request has the role "chat": no picture, no
// tool, and a reply that is words and nothing else. Nothing in this file can
// start a task, send input, take a picture, save a note or open an address.
const path = require("node:path");
const { setTimeout: wait } = require("node:timers/promises");
const { fromWindow } = require("./ipc-guard");
const { blurs, buttons, overlap, solid } = require("./settings-host");
const { clean, most, size } = require("./chats");
const { takeOut, withoutKeys } = require("./chat-secrets");
const { chatLength, chatLimits } = require("./roles");
const { errors } = require("./intelligence/provider");
const { message: explain } = require("./intelligence/claude-client");

const normal = Object.freeze({ width: 900, height: 720 });
const least = Object.freeze({ width: 440, height: 560 });
// The open bar hangs in the first of these DIPs of the work area.
const underBar = 56;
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
  };
}
// Where Claude starts to read: whole messages, newest first, up to the limit.
function readsFrom(messages) {
  let room = chatLimits.earlier;
  let from = messages.length;
  while (from > 0 && (room -= chatLength(messages[from - 1])) >= 0) from--;
  return from;
}

// create(options): a new BrowserWindow. chats: app/chats.js. claude: the
// chat's own ClaudeCode. refuses(): "" or why Claude can't be asked, "other" or
// "disconnected". about(), notes(text, before), preferences(), tier(): what
// goes with a message. pick(tier): the person's effort. review(words): the
// question window. busy(): whether Aether is working. room: get() and
// set(size), the size kept. leftOut(win): whether Windows keeps the window out
// of pictures now. wake(): a warm Claude process, by the bar's own rules.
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
  tr,
  delay = wait,
}) {
  let win = null;
  let loaded = false;
  let current = chats.create();
  // The one answer being written: { chat, sent, text, controller }.
  let round = null;
  let trouble = null;
  // Messages that failed while another chat was open, by the id of their own:
  // { sent, said }. They go back in the box when that chat is opened.
  const failed = new Map();
  // What was in the box when the window closed, and words the bar hands over.
  let draft = null;
  let words = "";
  // Whether pictures may be taken now, and when that last changed.
  let guarded = false;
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
    answering: round && { here: round.chat === current, text: round.text },
    trouble,
    unread: chats.unread(),
    effort: tier(),
    gets: { notes: notesOn(), about: !!about() },
  });
  // Settings call this at every change: without a window no file is read.
  const push = () => {
    if (ready()) post("state", state());
  };

  function keep(chat) {
    const done = chats.save(chat);
    chat.unsaved = done.ok ? undefined : done.reason;
  }
  // The answer is over: whole, or as far as it came. `broken` says why it
  // ended early by itself.
  function end(mine, answer) {
    round = null;
    const { messages } = mine.chat;
    // What Claude had in view marks what it wrote.
    const seen = messages.slice(mine.from);
    const text = withoutKeys(answer.text);
    messages.push({
      from: "claude",
      text,
      at: Date.now(),
      ...(text === answer.text ? {} : { taken: true }),
      ...(answer.broken ? { broken: answer.broken } : {}),
      ...(answer.stopped ? { stopped: true } : {}),
      ...(answer.cut ? { cut: true } : {}),
      ...(seen.some((each) => each.pasted) ? { pasted: true } : {}),
      ...(seen.some((each) => each.web) ? { web: true } : {}),
    });
    keep(mine.chat);
    push();
    if (active() && win.isFocused()) wake();
  }
  // The open chat's last message was not answered: it goes back in the box.
  function takeBack({ sent, said }) {
    current.messages.pop();
    if (current.messages.length) keep(current);
    else chats.remove(current.id);
    trouble = said;
    post("draft", sent);
  }
  function fail(mine, error) {
    const why = explain(error, tr).replace(
      / (?:Nothing was done|Quick commands still work|Aether ignored that answer)\./g,
      "",
    );
    // What was written stays, but nothing of a reply that is refused (CHAT-1).
    const refused = [errors.badReply, errors.unsafe].includes(error?.code);
    if (mine.text.trim() && !refused)
      return end(mine, { text: mine.text, broken: why });
    round = null;
    const [, title, rest] = /^(.+?)\.(?:\s+(.*))?$/s.exec(why);
    const lost = {
      sent: mine.sent,
      said: {
        title,
        text: [rest, tr("Your message is still in the box.")]
          .filter(Boolean)
          .join(" "),
      },
    };
    if (mine.chat === current) takeBack(lost);
    else failed.set(mine.chat.id, lost);
    push();
  }
  // Stop, for this window's answer only. What was written stays.
  function stop() {
    const mine = round;
    if (!mine) return false;
    end(mine, { text: mine.text, stopped: true });
    mine.controller.abort();
    return true;
  }

  function send(value, keys) {
    if (refuses()) {
      push();
      return { ok: false, reason: "claude" };
    }
    if (round) return { ok: false, reason: "busy" };
    let said = readDraft(value);
    if (!said) return { ok: false, reason: "empty" };
    if (chatLength(said) > chatLimits.message)
      return { ok: false, reason: "long" };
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
    const from = readsFrom(messages);
    const earlier = messages.slice(from);
    const mine = {
      chat: current,
      sent: value,
      from,
      text: "",
      controller: new AbortController(),
    };
    round = mine;
    trouble = null;
    messages.push(clean(said));
    keep(current);
    push();
    const typed = earlier.filter((each) => each.from === "person");
    claude
      .request(
        {
          request: said.text,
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
        ({ answer, cut }) => round === mine && end(mine, { text: answer, cut }),
        (error) => {
          if (round !== mine) return;
          // Stopped from the bar, Disconnect, the emergency stop or quit.
          if (error?.code === errors.cancelled)
            end(mine, { text: mine.text, stopped: true });
          else fail(mine, error);
        },
      );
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
    if (id === undefined || round?.chat.id === id) stop();
    const done = id === undefined ? chats.clear() : chats.remove(id);
    if (id === undefined || current.id === id) current = chats.create();
    if (id === undefined) failed.clear();
    else failed.delete(id);
    trouble = null;
    return done;
  }

  const acts = {
    send,
    stop: () => ({ ok: stop() }),
    new() {
      if (current.messages.length) current = chats.create();
      trouble = null;
      push();
    },
    open(id) {
      const found = round?.chat.id === id ? round.chat : chats.get(id);
      if (found) current = found;
      trouble = null;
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
  function open({ text = "" } = {}) {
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
    // Opened while a task or the microphone is on: out of every picture first.
    if (guarded) made.setContentProtection(true);
    movedAt = performance.now();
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
      // Nothing goes on where nobody can see or stop it.
      stop();
    });
    made.loadFile(path.join(dir, "chat.html"));
    return made;
  }
  function handOver() {
    if (!words || !loaded) return;
    post("words", words);
    words = "";
  }
  function close({ quitting = false } = {}) {
    stop();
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
    movedAt = performance.now();
    if (active()) win.setContentProtection(on);
  }
  // A task's input never lands on the chat (CHAT-7): the window goes to the
  // taskbar first, with what is in its box. Not under the person's own hands.
  function aside() {
    if (!showing() || win.isFocused()) return false;
    win.minimize();
    return !showing();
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
    if (showing()) {
      // A shared screen can still hand out a frame from before.
      const rest = 120 - (performance.now() - movedAt);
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
    refresh: push,
    focused: () => active() && win.isFocused(),
    get window() {
      return win;
    },
    count: () => chats.count(),
    unread: () => chats.unread(),
    // Delete everything, on the Stored data page, which has asked (STORE-10).
    clear: () => forget(),
  };
}

module.exports = { createChat, readsFrom, least, normal };
