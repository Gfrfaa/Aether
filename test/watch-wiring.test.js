// The typed watch as main.js runs it (PRODUCT.md, WATCH-1 to WATCH-12), with
// fake Electron, a fake app in front, fake pictures and a fake Claude Code.
// Nothing real is captured, heard, sent, clicked or typed.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  loadMain,
  on,
  ended,
  lastEnd,
  until,
  untilEnded,
  desk,
} = require("./fixtures/main-harness");
const { setOption } = require("../app/options");
const { saveConfig } = require("../app/providers");
const { ClaudeClient } = require("../app/intelligence/claude-client");
const { errors, ProviderError } = require("../app/intelligence/provider");
const { forgetProof, recordProof } = require("../app/intelligence/image-proof");

const source = fs.readFileSync(path.join(__dirname, "../app/main.js"), "utf8");
const typed = "watch 1s what happened?";
const keepass = {
  id: "C:\\Program Files\\KeePass\\KeePass.exe",
  name: "KeePass",
};
const notepad = { id: "C:\\Windows\\notepad.exe", name: "notepad" };
const kept = "Nothing was sent. Your request is still in the field.";
const stopped = { kind: "done", text: "You stopped it. Nothing was sent." };

const ui = (main, name) =>
  on(main.sent, "ui")
    .filter(([n]) => n === name)
    .map(([, data]) => data);
const pictures = (main) => ui(main, "media").length;
const readers = (main) =>
  main.claude.requests.filter(({ options }) => options.role === "reader");
const sheets = (main) => main.images.filter(([kind]) => kind === "jpeg");

// Aether with Claude, pictures and the switch on, and an answer to give.
function start(t, { sees = true, config = {}, ...options } = {}) {
  const images = [];
  const main = loadMain(t, {
    platform: "win32",
    driver: desk({ leftOut: (win) => win.leftOut }),
    front: () => notepad,
    images,
    escape: true,
    request: (_input, { onSent }) => {
      onSent?.();
      return { answer: "The ball crossed the line.", sawScreen: true };
    },
    ...options,
  });
  main.images = images;
  main.claude.instance.imageVerified = sees;
  main.inside.setConfig({ provider: "claude", shareVideo: true, ...config });
  return main;
}
// Lets everything that was already on its way arrive.
const settle = (ms = 50) => new Promise((resolve) => setTimeout(resolve, ms));
// Claude never answers; the request ends when it is told to, as the real one.
const unanswered = ({ signal }) =>
  new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(Error("Cancelled"))),
  );
// Nothing reached Claude, nothing was counted and no sheet was made.
function nothingSent(main, name = "") {
  assert.deepEqual(main.claude.requests, [], name);
  assert.deepEqual(sheets(main), [], name);
  for (const task of main.tasks.queue ?? [])
    assert.equal(task.screenshots, 0, name);
  assert.equal(main.inside.now().busy, false, name);
  assert.equal(main.bar.leftOut, false, name + ": the bar is itself again");
}
// Ends a watch in some way after its first picture, and waits long enough
// for the rest of it to have shown up.
async function endedBy(t, end, options = {}) {
  const main = start(t, options);
  main.command(typed);
  await until(() => pictures(main) === 3);
  await end(main);
  const before = pictures(main);
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.ok(pictures(main) <= before, "no more pictures");
  return main;
}

test("a typed watch sends nine moments as one picture, and only the answer comes back", async (t) => {
  let during;
  const main = start(t, {
    request: (_input, { onSent }) => {
      const task = main.tasks.current;
      during = { before: task.screenshots };
      onSent();
      during.after = task.screenshots;
      during.leftOut = main.bar.leftOut;
      return { answer: "The ball crossed the line.", sawScreen: true };
    },
  });
  main.command(typed);
  await until(() => pictures(main) === 1);
  assert.equal(main.bar.leftOut, true, "left out before the first picture");
  assert.equal(main.bar.visible, true, "Stop stays on screen");
  await untilEnded(main);
  assert.equal(pictures(main), 9);
  assert.equal(main.claude.requests.length, 1);
  const [{ input, options }] = readers(main);
  assert.equal(input.objective, "what happened?");
  assert.match(input.screenshot, /^data:image\/jpeg;base64,/);
  assert.equal(input.times.length, 9);
  assert.equal(input.times[0], 0);
  assert.ok(input.times[8] > 0.98 && input.times[8] < 2, String(input.times));
  assert.equal(options.tier, "standard");
  // Its last known size: one sheet, never nine pictures.
  assert.deepEqual(sheets(main), [["jpeg", 78, { width: 1920, height: 1080 }]]);
  // Counted when it went, all nine, and not before.
  assert.deepEqual(during, { before: 0, after: 9, leftOut: false });
  assert.deepEqual(lastEnd(main), {
    kind: "reply",
    text: "The ball crossed the line.",
    note: "Claude saw a few moments, not the whole video, and heard nothing. It can miss fast action and small text.",
  });
  const said = ui(main, "status");
  assert.equal(said[0], "Watching, 0 of 1 s. Goes to Claude");
  assert.ok(said.includes("Watching, 1 of 1 s. Goes to Claude"));
  assert.equal(said.at(-1), "Thinking");
  // The pixels of the sheet are wiped, and the stream is let go.
  const [, pixels] = main.images.find(([kind]) => kind === "bitmap");
  assert.ok(pixels.every((byte) => byte === 0));
  const names = on(main.sent, "ui").map(([name]) => name);
  assert.ok(names.lastIndexOf("release") > names.lastIndexOf("media"));
  assert.equal(main.approvals.length, 0);
});

test("the pill is at work while it watches, and thinking once the picture has gone", async (t) => {
  const main = start(t);
  main.command(typed);
  await untilEnded(main);
  const states = on(main.sent, "state").map(([state]) => state);
  const watching = states.filter(({ text }) => text.startsWith("Watching"));
  assert.ok(watching.length);
  for (const state of watching) {
    assert.equal(state.state, "executing");
    assert.equal(state.canStop, true);
  }
  assert.ok(states.some(({ state }) => state === "thinking"));
  assert.ok(!states.some(({ state }) => state === "recording"));
});

test("without a question the reader gets none, and preferences go as with any request", async (t) => {
  const main = start(t, { config: { preferences: "Use metric units." } });
  main.command("watch 1s");
  await untilEnded(main);
  const [{ input }] = readers(main);
  assert.ok(!input.objective);
  assert.match(input.preferences, /Use metric units\./);
});

test("nothing of a watch is written to disk or logged", async (t) => {
  const logged = [];
  for (const name of ["log", "warn", "error", "info"])
    t.mock.method(console, name, (...args) => logged.push(...args));
  const main = start(t, { media: () => "data:image/jpeg;base64,PICTURE" });
  main.command("watch 1s my secret question");
  await untilEnded(main);
  const files = fs
    .readdirSync(main.directory, { recursive: true, withFileTypes: true })
    .filter((item) => item.isFile())
    .map((item) =>
      fs.readFileSync(path.join(item.parentPath, item.name), "latin1"),
    );
  for (const text of [...files, ...logged.map(String)])
    assert.doesNotMatch(text, /PICTURE|secret question|crossed the line/);
});

test("while pictures for Claude are off, nothing is captured or sent", async (t) => {
  const main = start(t, { sees: false });
  main.command(typed);
  await untilEnded(main);
  assert.equal(pictures(main), 0);
  nothingSent(main);
  assert.deepEqual(lastEnd(main), {
    kind: "notice",
    notice: {
      title: "Claude can’t see your screen yet",
      text: "Turn on pictures for Claude first. You do that by running the picture check on this PC.",
      note: kept,
      right: { label: "OK", act: "dismiss" },
    },
  });
  assert.deepEqual(ui(main, "draft"), [typed]);
});

test("the sign-in check comes before the first picture, and its answer counts", async (t) => {
  const main = start(t, { sees: false });
  let checks = 0;
  main.claude.instance.requireReady = async () => {
    checks++;
    assert.equal(pictures(main), 0);
    main.claude.instance.imageVerified = true;
  };
  main.command(typed);
  await untilEnded(main);
  assert.equal(checks, 1);
  assert.equal(readers(main).length, 1);
  // Claude not signed in: its own words, and nothing captured.
  const other = start(t);
  other.claude.instance.requireReady = async () => {
    throw new ProviderError(errors.notSignedIn, "x");
  };
  other.command(typed);
  await untilEnded(other);
  assert.equal(pictures(other), 0);
  nothingSent(other);
  assert.match(lastEnd(other).notice.text, /isn’t signed in/);
});

test("the switch is off until the person turns it on; off, it says so and offers the page with the switch", async (t) => {
  // Never set, turned off, or anything a damaged file could hold.
  for (const shareVideo of [undefined, false, "yes", 1]) {
    const main = start(t, { config: { shareVideo } });
    assert.equal(main.inside.settings().shareVideo, false);
    main.command(typed);
    await untilEnded(main);
    assert.equal(pictures(main), 0);
    nothingSent(main);
    assert.deepEqual(lastEnd(main).notice, {
      title: "Watching is off",
      text: "To use this, turn on Let Claude watch video in Settings, Privacy and data.",
      strong: "Let Claude watch video",
      note: kept,
      left: { label: "Not now", act: "dismiss" },
      right: { label: "Open Settings", act: "settings", page: "more" },
    });
    assert.deepEqual(ui(main, "draft"), [typed]);
  }
  const main = start(t, { config: { shareVideo: undefined } });
  const on = await main.invoke("set", "shareVideo", true);
  assert.equal(on.shareVideo, true);
  // It only allows a watch: nothing is looked at because it is on.
  await settle();
  assert.equal(pictures(main), 0);
  main.command(typed);
  await untilEnded(main);
  assert.equal(readers(main).length, 1);
  assert.throws(() => setOption({}, "shareVideo", "yes"), /couldn’t be/);
});

test("changing the AI turns the switch off; the same AI keeps it", async (t) => {
  const prefs = { model: "x", key: "", preferences: "" };
  const after = (config, change) =>
    saveConfig(
      { shareVideo: true, ...config },
      { ...prefs, ...change },
      { isEncryptionAvailable: () => false },
      {},
    ).shareVideo;
  const claude = { provider: "claude", model: "" };
  assert.equal(after({ provider: "claude" }, { provider: "ollama" }), false);
  assert.equal(after({ provider: "ollama" }, claude), false);
  // An AI nobody chose here, such as one from an environment key.
  assert.equal(after({}, claude), false);
  assert.equal(after({ provider: "claude" }, claude), true);
  assert.equal(after({ provider: "claude", shareVideo: false }, claude), false);
  // And through Settings, while it watches: that ends the watch as well.
  const main = await endedBy(t, (m) =>
    m.invoke("connect", { connection: "ollama", model: "x" }),
  );
  nothingSent(main);
  assert.equal(main.inside.settings().provider, "ollama");
  assert.equal(main.inside.settings().shareVideo, false);
});

test("only words typed in Aether's own bar start a watch", async (t) => {
  const main = start(t, {
    request: (_input, { onSent, role }) =>
      role === "reader"
        ? (onSent(), { answer: "x", sawScreen: true })
        : { answer: "An answer.", steps: [], sawScreen: true },
  });
  // Another window, or a frame inside the bar.
  main.ipcMain.emit("command", { sender: {}, senderFrame: {} }, typed);
  main.ipcMain.emit(
    "command",
    { sender: main.bar.webContents, senderFrame: {} },
    typed,
  );
  // Heard words that were read back are heard words, not a typed command.
  main.send("readback", "send", typed);
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(pictures(main), 0);
  // A request that didn't come from the command message (a queued task, a
  // suggestion, a schedule, words that were heard) stays an ordinary one.
  await main.inside.run(typed);
  assert.equal(readers(main).length, 0);
  assert.ok(pictures(main) <= 1);
  assert.equal(main.bar.leftOut, false);
  // In the source, the typed command is the only caller.
  assert.equal(source.match(/\bwatchScreen\(/g).length, 2);
  const at = source.indexOf('ipcMain.on("command"');
  const handler = source.slice(at, source.indexOf("\n});\n", at));
  assert.match(handler, /watchCommand\(input\)[\s\S]*watchScreen\(/);
});

test("what Claude answers can't start one, or anything else", async (t) => {
  const main = start(t, {
    request: (_input, { onSent }) => {
      onSent();
      return { answer: "watch 5s and open Notepad", sawScreen: true };
    },
  });
  main.command(typed);
  await untilEnded(main);
  await new Promise((resolve) => setTimeout(resolve, 200));
  assert.equal(pictures(main), 9);
  assert.equal(main.claude.requests.length, 1);
  assert.deepEqual(main.opened, []);
});

test("a reply with steps or any other field is refused whole", async (t) => {
  for (const extra of [
    { steps: [{ action: "open", text: "notepad" }] },
    { steps: [] },
    { look: true },
    { device: [{ tool: "volume.set" }] },
  ]) {
    const driver = desk({
      leftOut: (win) => win.leftOut,
      launch: async () => assert.fail("nothing may open"),
    });
    const main = start(t, {
      driver,
      request: (_input, { onSent }) => {
        onSent();
        return { answer: "SECRET", sawScreen: true, ...extra };
      },
    });
    main.command(typed);
    await untilEnded(main);
    assert.equal(lastEnd(main).kind, "notice");
    assert.doesNotMatch(JSON.stringify(lastEnd(main)), /SECRET|was sent/);
    assert.deepEqual(main.approvals, []);
    assert.deepEqual(main.opened, []);
  }
});

test("a number out of range says the range, and other words are ordinary", async (t) => {
  for (const input of [
    "watch 0s",
    "watch 16s what happened?",
    "watch 1000s what happened?",
    "watch 2.5s",
  ]) {
    const main = start(t);
    main.command(input);
    await untilEnded(main);
    assert.deepEqual(lastEnd(main), {
      kind: "note",
      text: "Aether can watch for 1 to 15 seconds.",
    });
    assert.equal(pictures(main), 0);
    nothingSent(main);
  }
  const main = start(t, {
    request: () => ({ answer: "A film.", steps: [], sawScreen: true }),
  });
  main.command("watch 10 things I hate");
  await untilEnded(main);
  assert.equal(readers(main).length, 0);
  assert.equal(main.claude.requests.length, 1);
});

test("it works only with Claude, and only on Windows", async (t) => {
  const other = start(t, { config: { provider: "ollama" } });
  other.command(typed);
  await untilEnded(other);
  assert.match(lastEnd(other).text, /Only Claude can watch/);
  assert.equal(pictures(other), 0);
  const mac = start(t, { platform: "darwin" });
  mac.command(typed);
  await untilEnded(mac);
  assert.match(lastEnd(mac).text, /Windows only/);
  assert.equal(pictures(mac), 0);
});

test("it is refused while a task runs, and the task goes on", async (t) => {
  const pending = Promise.withResolvers();
  const main = start(t, { request: () => pending.promise });
  main.command("Describe what is on my screen");
  await until(() => main.claude.requests.length === 1);
  const before = pictures(main);
  main.command(typed);
  await untilEnded(main);
  assert.deepEqual(lastEnd(main), {
    kind: "note",
    text: "Finish or stop the current task first.",
  });
  assert.equal(pictures(main), before);
  assert.equal(main.claude.requests[0].options.signal.aborted, false);
  pending.resolve({ answer: "A page.", steps: [], sawScreen: true });
});

test("the microphone is closed before the first picture, and sound meanwhile is not a request", async (t) => {
  // No microphone, no speech server: only main.js's own voice session.
  t.mock.method(globalThis, "fetch", async () => {
    throw Error("offline");
  });
  t.mock.method(ClaudeClient.prototype, "voiceReady", async () => {});
  const main = start(t);
  await main.invoke("voice");
  assert.equal(main.inside.now().voice, true);
  main.command(typed);
  await until(() => pictures(main) === 2);
  const names = on(main.sent, "ui").map(([name, data]) =>
    name === "talk" ? "talk:" + data : name,
  );
  assert.ok(names.includes("talk:done"));
  assert.ok(names.indexOf("talk:done") < names.indexOf("media"));
  assert.equal(main.inside.now().voice, false);
  const { live } = main.inside.now();
  let heard = 0;
  live.audio = () => heard++;
  main.send("audio", new ArrayBuffer(1280));
  await untilEnded(main);
  assert.equal(heard, 0);
  assert.equal(main.claude.requests.length, 1);
});

test("opening the microphone ends the watch, drops the pictures and doesn't listen", async (t) => {
  const main = await endedBy(t, async (m) => {
    assert.equal(await m.invoke("voice"), undefined);
  });
  nothingSent(main);
  assert.equal(main.inside.now().voice, false);
  assert.deepEqual(lastEnd(main), stopped);
});

test("Stop, Escape, the emergency stop and typed “stop” drop every picture and say nothing was sent", async (t) => {
  for (const [name, end] of Object.entries({
    stop: (main) => main.send("stop"),
    escape: (main) => main.shortcuts.held.get("Escape")(),
    // A draft from just before it began doesn't keep the watch going.
    drafting: (main) => {
      main.bar.focused = true;
      main.send("editing", true);
      main.shortcuts.held.get("Escape")();
    },
    emergency: (main) => main.hooks.emergencyStop(),
    words: (main) => main.command("stop"),
  })) {
    const main = await endedBy(t, (m) => {
      if (name === "escape") {
        assert.ok(m.shortcuts.held.has("Escape"), "Escape is a way to stop");
      }
      return end(m);
    });
    nothingSent(main, name);
    assert.deepEqual(lastEnd(main), stopped, name);
    assert.equal(ended(main.sent).length, 1, name);
    assert.deepEqual(ui(main, "draft"), [], name);
  }
});

test("hiding the bar, a display change and a new request end it too", async (t) => {
  const hidden = await endedBy(t, (main) => main.send("hide"));
  nothingSent(hidden, "hide");
  assert.equal(hidden.bar.visible, false);
  // However it was hidden: setup hides it without a message.
  const covered = await endedBy(t, (main) => main.bar.hide());
  nothingSent(covered, "hidden");
  for (const change of [
    (main) =>
      main.inside.displayChanged(null, { id: 1 }, ["bounds", "scaleFactor"]),
    (main) => main.inside.displayAdded(null, { id: 2 }),
  ]) {
    const main = await endedBy(t, change);
    nothingSent(main, "display");
    assert.match(lastEnd(main).notice.text, /Display changed/);
  }
  const main = start(t, {
    request: () => ({ answer: "Hello.", steps: [], sawScreen: true }),
  });
  main.command(typed);
  await until(() => pictures(main) === 3);
  main.command("Say hello");
  await untilEnded(main);
  assert.equal(readers(main).length, 0);
  assert.equal(main.claude.requests.length, 1);
  assert.equal(main.claude.requests[0].input.objective, "Say hello");
  assert.deepEqual(lastEnd(main), { kind: "reply", text: "Hello." });
});

test("a watch that was replaced can't put the bar back into the pictures of the next", async (t) => {
  const main = start(t);
  const first = Promise.withResolvers();
  let checks = 0;
  main.claude.instance.requireReady = () =>
    ++checks === 1 ? first.promise : Promise.resolve();
  main.command(typed);
  await until(() => checks === 1);
  main.command("watch 1s again");
  await until(() => pictures(main) === 2);
  first.resolve();
  await new Promise((resolve) => setTimeout(resolve, 20));
  assert.equal(main.bar.leftOut, true);
  await untilEnded(main);
  assert.equal(readers(main).length, 1);
  assert.equal(readers(main)[0].input.objective, "again");
  assert.equal(main.bar.leftOut, false);
});

test("turning off the switch or pictures while it watches ends it", async (t) => {
  const off = await endedBy(t, (main) =>
    main.invoke("set", "shareVideo", false),
  );
  nothingSent(off, "switch");
  assert.equal(lastEnd(off).notice.title, "Watching is off");
  const blind = await endedBy(t, async (main) => {
    main.claude.instance.imageVerified = false;
    await untilEnded(main);
  });
  nothingSent(blind, "pictures");
  assert.equal(lastEnd(blind).notice.title, "Claude can’t see your screen yet");
  assert.deepEqual(ui(blind, "draft"), [typed]);
});

test("turning the switch off while Claude is still being started ends it as well", async (t) => {
  const main = start(t, { request: (_input, options) => unanswered(options) });
  main.command(typed);
  await until(() => main.claude.requests.length === 1);
  const task = main.tasks.current;
  await main.invoke("set", "shareVideo", false);
  assert.equal(main.claude.requests[0].options.signal.aborted, true);
  assert.equal(main.inside.now().busy, false);
  assert.equal(task.screenshots, 0);
  assert.equal(lastEnd(main).notice.title, "Watching is off");
  assert.deepEqual(ui(main, "draft"), [typed]);
});

test("nothing turns the switch on while Aether works", async (t) => {
  const main = start(t, { request: (_input, options) => unanswered(options) });
  main.command("Describe what is on my screen");
  await until(() => main.claude.requests.length === 1);
  for (const shareVideo of [false, undefined]) {
    main.inside.setConfig({ shareVideo });
    assert.throws(() => main.invoke("set", "shareVideo", true), /Stop first/);
  }
});

test("an app Aether leaves alone ends it: in front at a picture, or only for a moment between two", async (t) => {
  const refused = {
    kind: "notice",
    notice: {
      title: "This app is protected",
      text: "KeePass came to the front, so Aether stopped watching. It never looks at KeePass.",
      note: kept,
      right: { label: "OK", act: "dismiss" },
    },
  };
  // From the start.
  let front = keepass;
  const first = start(t, { front: () => front });
  first.command(typed);
  await untilEnded(first);
  assert.equal(pictures(first), 0);
  nothingSent(first, "start");
  assert.deepEqual(lastEnd(first), refused);
  assert.deepEqual(ui(first, "draft"), [typed]);
  // While the bar takes a picture.
  front = notepad;
  let taken = 0;
  const during = start(t, {
    front: () => front,
    media: () => {
      if (++taken === 4) front = keepass;
      return "data:image/jpeg;base64,AAAA";
    },
  });
  during.command(typed);
  await untilEnded(during);
  assert.equal(taken, 4);
  nothingSent(during, "during");
  assert.deepEqual(lastEnd(during), refused);
  // For 100 ms between two pictures that are more than a second apart.
  front = notepad;
  const between = start(t, { front: () => front });
  between.command("watch 15s what happened?");
  await until(() => pictures(between) === 1);
  await new Promise((resolve) => setTimeout(resolve, 200));
  front = keepass;
  await new Promise((resolve) => setTimeout(resolve, 100));
  front = notepad;
  await untilEnded(between, 1);
  assert.equal(pictures(between), 1);
  nothingSent(between, "between");
  assert.equal(lastEnd(between).notice.text, refused.notice.text);
  assert.equal(ended(between.sent).length, 1);
});

test("where Windows won't leave the bar out, it steps aside; if it can't, nothing is watched", async (t) => {
  const parked = start(t, { driver: desk({ leftOut: () => false }) });
  parked.hooks.visibility.park = () => {
    parked.bar.visible = false;
    return (parked.hooks.visibility.parked = true);
  };
  parked.command(typed);
  await until(() => pictures(parked) === 1);
  assert.equal(parked.bar.visible, false);
  assert.ok(parked.shortcuts.held.has("Escape"), "Escape still stops it");
  await untilEnded(parked);
  assert.equal(readers(parked).length, 1);
  const stuck = start(t, { driver: desk({ leftOut: () => false }) });
  stuck.command(typed);
  await untilEnded(stuck);
  assert.equal(pictures(stuck), 0);
  nothingSent(stuck);
  assert.match(lastEnd(stuck).notice.text, /keep its own bar out/);
});

test("after the picture has gone, Stop ends the request and doesn't say nothing was sent", async (t) => {
  for (const end of [
    (main) => main.send("stop"),
    (main) => main.hooks.emergencyStop(),
    (main) => main.shortcuts.held.get("Escape")(),
  ]) {
    const main = start(t, {
      request: (_input, options) => {
        options.onSent();
        return unanswered(options);
      },
    });
    main.command(typed);
    await until(() => main.claude.requests.length === 1);
    const task = main.tasks.current;
    end(main);
    assert.equal(main.claude.requests[0].options.signal.aborted, true);
    assert.equal(main.inside.now().busy, false);
    assert.equal(task.screenshots, 9);
    assert.doesNotMatch(JSON.stringify(main.sent), /Nothing was sent/);
  }
});

test("stopped or switched off after the last picture but before it went, still nothing counts as sent", async (t) => {
  const main = start(t, { request: (_input, options) => unanswered(options) });
  main.command(typed);
  // Claude Code is starting; the message has not been handed over.
  await until(() => main.claude.requests.length === 1);
  const task = main.tasks.current;
  main.send("stop");
  assert.equal(task.screenshots, 0);
  assert.deepEqual(lastEnd(main), stopped);
});

test("pictures turned off just before it goes says so, not that it was too long", async (t) => {
  const main = start(t, {
    request: () => {
      throw new ProviderError(errors.badRequest, "x", { reason: "pictures" });
    },
  });
  main.command(typed);
  await untilEnded(main);
  assert.equal(lastEnd(main).notice.title, "Claude can’t see your screen yet");
  assert.equal(main.tasks.current?.screenshots ?? 0, 0);
});

test("nothing tries again by itself: Try again only puts the words back in the field", async (t) => {
  const main = start(t, {
    request: () => {
      throw new ProviderError(errors.offline, "x");
    },
  });
  main.command(typed);
  await untilEnded(main);
  const { right } = lastEnd(main).notice;
  assert.equal(right.act, "retry");
  const before = pictures(main);
  main.send("next", right.act);
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.equal(main.claude.requests.length, 1);
  assert.equal(pictures(main), before);
  assert.deepEqual(ui(main, "draft"), [typed]);
});

test("“watch how I do this” still starts a recording, and never a watch for Claude", async (t) => {
  // A fake recorder: the real one would start a helper on this computer.
  const id = require.resolve("../app/record/watch");
  const real = require(id);
  const started = [];
  require.cache[id].exports = {
    ...real,
    createWatch: () => (options) => {
      started.push(options);
      return { begun: Promise.resolve(null), end() {} };
    },
  };
  t.after(() => (require.cache[id].exports = real));
  const main = start(t);
  main.command("watch how I do this");
  await untilEnded(main);
  assert.equal(started.length, 1);
  assert.match(lastEnd(main).text, /Nothing was recorded/);
  assert.equal(pictures(main), 0);
  assert.equal(readers(main).length, 0);
  main.command(typed);
  await untilEnded(main, 2);
  assert.equal(started.length, 1);
  assert.equal(readers(main).length, 1);
});

test("Stop while Aether's own strip steps out of the way takes no more pictures", async (t) => {
  const main = start(t);
  const hidden = Promise.withResolvers();
  let looks = 0;
  main.inside.setWorking({
    update() {},
    bar() {},
    close() {},
    look: async (read) => {
      if (++looks === 3) await hidden.promise;
      return read();
    },
  });
  main.command(typed);
  await until(() => looks === 3);
  main.send("stop");
  hidden.resolve();
  await settle();
  nothingSent(main);
  assert.equal(pictures(main), 2);
  // Nothing opens the screen again after it was let go.
  const names = on(main.sent, "ui").map(([name]) => name);
  assert.ok(names.lastIndexOf("media") < names.lastIndexOf("reset"));
  assert.deepEqual(lastEnd(main), stopped);
});

// A watch whose fourth picture comes only when late() is called.
async function slow(t) {
  let front = notepad;
  let id;
  let taken = 0;
  const main = start(t, {
    front: () => front,
    media: (data) => {
      if (++taken !== 4) return "data:image/jpeg;base64,AAAA";
      id = data.id;
    },
  });
  main.command(typed);
  await until(() => id !== undefined);
  return {
    main,
    bringUp: (app) => (front = app),
    late: () => main.send("result", id, "data:image/jpeg;base64,AAAA"),
  };
}

test("a picture that comes after a protected app ended the watch doesn't replace what was said", async (t) => {
  const { main, bringUp, late } = await slow(t);
  bringUp(keepass);
  await untilEnded(main);
  const said = lastEnd(main);
  assert.equal(said.notice.note, kept);
  late();
  await settle();
  assert.equal(ended(main.sent).length, 1);
  assert.deepEqual(lastEnd(main), said);
  nothingSent(main);
});

test("a picture that comes after Stop doesn't stop the next request", async (t) => {
  const { main, bringUp, late } = await slow(t);
  main.send("stop");
  bringUp(keepass);
  main.command("volume up");
  late();
  await untilEnded(main, 2);
  await settle();
  assert.deepEqual(
    ended(main.sent).map(([, { kind, text }]) => [kind, text]),
    [
      ["done", stopped.text],
      ["done", "Done"],
    ],
  );
});

test("deleting the record of the owner's check ends a watch at once", async (t) => {
  const main = start(t);
  const { instance, options } = main.claude;
  // As after a sign-in check a moment ago.
  instance.imageProof = options.imageProof;
  instance.checked = { status: { version: "2.1.353" } };
  recordProof(main.directory, "2.1.353");
  main.command(typed);
  await until(() => pictures(main) === 3);
  forgetProof(main.directory);
  await untilEnded(main);
  assert.ok(pictures(main) <= 4);
  nothingSent(main);
  assert.equal(lastEnd(main).notice.title, "Claude can’t see your screen yet");
});

test("what Claude says after Stop is never shown", async (t) => {
  let options;
  const answer = Promise.withResolvers();
  const main = start(t, {
    request: (_input, given) => {
      options = given;
      given.onSent();
      return answer.promise;
    },
  });
  main.command(typed);
  await until(() => options);
  main.send("stop");
  const before = main.sent.length;
  options.onText("A late ");
  answer.resolve({ answer: "A late answer.", sawScreen: true });
  await settle();
  assert.doesNotMatch(JSON.stringify(main.sent), /A late/);
  assert.equal(ended(main.sent.slice(before)).length, 0);
});

test("the screen is opened anew after the bar is left out, before the first picture", async (t) => {
  const main = start(t);
  const seen = [];
  const { send } = main.bar.webContents;
  main.bar.webContents.send = (...args) => {
    if (args[0] === "ui") seen.push([args[1], main.bar.leftOut]);
    return send(...args);
  };
  main.command(typed);
  await untilEnded(main);
  const first = seen.findIndex(([name]) => name === "media");
  assert.ok(
    seen.slice(0, first).some(([name, out]) => name === "release" && out),
  );
  assert.ok(seen.every(([name, out]) => name !== "media" || out));
});

test("it is refused while a background task runs", async (t) => {
  const main = start(t);
  t.mock.method(main.tasks, "runningBackground", () => 1);
  main.command(typed);
  await untilEnded(main);
  assert.match(lastEnd(main).text, /Finish or stop the current task first/);
  assert.equal(pictures(main), 0);
  nothingSent(main);
});

test("Claude's place in the queue is free again after an answer, a failure and Stop", async (t) => {
  for (const request of [
    (_input, { onSent }) => (onSent(), { answer: "x", sawScreen: true }),
    () => {
      throw new ProviderError(errors.offline, "x");
    },
    (_input, options) => (options.onSent(), unanswered(options)),
  ]) {
    let held;
    const main = start(t, {
      request: (...args) => {
        held = main.tasks.slots.size;
        return request(...args);
      },
    });
    main.command(typed);
    await until(() => held !== undefined);
    assert.equal(held, 1);
    if (main.inside.now().busy) main.send("stop");
    await settle();
    assert.equal(main.tasks.slots.size, 0);
  }
});

test("a follow-up is a request of its own: Claude isn't told it saw the moments", async (t) => {
  const main = start(t, {
    request: (_input, { onSent, role }) =>
      role === "reader"
        ? (onSent(), { answer: "A goal.", sawScreen: true })
        : { answer: "An answer.", steps: [], sawScreen: true },
  });
  main.command("Describe what is on my screen");
  await untilEnded(main);
  main.command(typed);
  await untilEnded(main, 2);
  main.command("and who scored it?");
  await untilEnded(main, 3);
  const { input, options } = main.claude.requests.at(-1);
  assert.notEqual(options.role, "reader");
  // Joined neither to the watch nor to what was asked before it.
  assert.equal(input.objective, "and who scored it?");
});

test("words typed while Claude still answers a watch wait for it, and join nothing before it", async (t) => {
  const watched = Promise.withResolvers();
  const main = start(t, {
    request: (_input, { onSent, role }) =>
      role === "reader"
        ? (onSent(), watched.promise)
        : { answer: "An answer.", steps: [], sawScreen: true },
  });
  main.command("Describe what is on my screen");
  await untilEnded(main);
  main.command(typed);
  await until(() => main.claude.requests.length === 2);
  main.command("and who scored it?");
  await new Promise((resolve) => setTimeout(resolve, 50));
  assert.equal(main.claude.requests.length, 2);
  assert.equal(main.claude.requests[1].options.signal.aborted, false);
  watched.resolve({ answer: "A goal.", sawScreen: true });
  await untilEnded(main, 2);
  assert.match(lastEnd(main).text, /^A goal\./);
  // The person has read it.
  main.send("held", false, false);
  await until(() => main.claude.requests.length === 3);
  assert.equal(
    main.claude.requests.at(-1).input.objective,
    "and who scored it?",
  );
});

test("the answer is said aloud with what it is based on, however long it is", async (t) => {
  for (const answer of [
    "A goal.",
    "Something moved on the screen. ".repeat(60),
  ]) {
    const main = start(t, {
      config: { speak: "always" },
      request: (_input, { onSent }) => (onSent(), { answer, sawScreen: true }),
    });
    main.command(typed);
    await untilEnded(main);
    const [[{ text }]] = on(main.sent, "say");
    assert.match(text, /^(A goal|Something moved)/);
    assert.match(
      text,
      /and heard nothing\. It can miss fast action and small text\.$/,
    );
    // What app/preload.js lets through.
    assert.ok(text.length <= 1000);
  }
});
