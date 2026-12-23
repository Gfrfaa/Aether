// Push-to-talk in the main process (Phase 3C, PRODUCT.md VOICE-11 to 14):
// the global key, the bar's "talk" message and what they may and may not do.
// Fake Electron, fake AI, fake speech. No microphone.
const test = require("node:test");
const assert = require("node:assert/strict");
const { loadMain, on, desk, fakeClient } = require("./fixtures/main-harness");

const KEYS = "Control+Alt+T";
const settle = () => new Promise((resolve) => setImmediate(resolve));
const uis = (main, name) =>
  main.sent.filter(([c, n]) => c === "ui" && n === name);
// A fake speech object the way app/speech.js has one.
function speech(state = {}) {
  return Object.assign(
    {
      active: false,
      finished: 0,
      // The way app/speech.js ends an utterance: the client's submit tells
      // the main process at once (its `ended` callback).
      finish() {
        if (!this.active) return false;
        this.active = false;
        this.finished++;
        this.ended?.();
        return true;
      },
      reset() {},
      push() {},
    },
    state,
  );
}
function setup(t, options = {}) {
  const record = {};
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    client: fakeClient(options.script ?? (async () => "Done"), record),
    ...options,
  });
  main.inside.setConfig({ talkKeys: KEYS, ...options.config });
  main.inside.startTalk();
  const press = () => main.shortcuts.held.get(KEYS)?.();
  return { main, record, press };
}
// The bar answers "listen" by asking to start voice.
async function listening({ main, record, press }) {
  press();
  await settle();
  assert.equal(uis(main, "listen").length >= 1, true, "the bar was asked");
  await main.invoke("voice");
  record.instance.speech = speech({ ended: () => record.instance.ended?.() });
  assert.equal(main.inside.now().voice, true);
}

test("the key registers only once keys are chosen, and there is no default", (t) => {
  const none = loadMain(t, { platform: "win32", driver: desk() });
  none.inside.startTalk();
  assert.equal(none.shortcuts.held.size, 0);
  const { main } = setup(t);
  assert.ok(main.shortcuts.held.has(KEYS));
});

test("press to start, press again to send: sent once, microphone closed", async (t) => {
  const s = setup(t);
  const { main, record, press } = s;
  await listening(s);
  record.instance.speech.active = true;
  press();
  assert.equal(record.instance.speech.finished, 1);
  assert.equal(main.inside.now().voice, false);
  assert.deepEqual(uis(main, "talk").at(-1).slice(1), ["talk", "done"]);
  // A press now (nothing listening, nothing heard) sends nothing more.
  press();
  await settle();
  assert.equal(record.instance.speech.finished, 1);
});

test("a press with nothing said closes the microphone and sends nothing", async (t) => {
  const s = setup(t);
  await listening(s);
  s.press();
  await settle();
  assert.equal(s.record.instance.speech.finished, 0);
  assert.equal(s.main.inside.now().voice, false);
  assert.equal(uis(s.main, "reset").length >= 1, true);
});

test("Stop between two presses sends nothing, and the next press starts afresh", async (t) => {
  const s = setup(t);
  await listening(s);
  const spoke = s.record.instance.speech;
  spoke.active = true;
  s.main.send("stop");
  assert.equal(s.main.inside.now().voice, false);
  const asked = uis(s.main, "listen").length;
  s.press();
  await settle();
  assert.equal(spoke.finished, 0);
  assert.equal(uis(s.main, "listen").length, asked + 1);
});

test("a press during a task does not cancel, type or start listening", async (t) => {
  let release;
  const s = setup(t, {
    script: () => new Promise((resolve) => (release = resolve)),
  });
  const { main, press } = s;
  main.command("What is on screen?");
  await settle();
  assert.equal(main.inside.now().busy, true);
  const before = main.sent.length;
  press();
  await settle();
  assert.equal(main.inside.now().busy, true);
  assert.equal(uis(main, "listen").length, 0);
  assert.equal(
    main.sent
      .slice(before)
      .some(([c, n]) => c === "ui" && ["reset", "cancel", "talk"].includes(n)),
    false,
  );
  assert.deepEqual(main.inside.now().executing, undefined);
  release("Done");
});

test("a press during a question does not answer it, approve it or cancel it", async (t) => {
  let answer;
  const asked = new Promise((resolve) => (answer = resolve));
  let started;
  const s = setup(t, {
    script: (client) => client.act([{ action: "type", text: "hello" }]),
    approve: () => {
      started = true;
      return asked;
    },
  });
  const { main, press, record } = s;
  main.inside.setConfig({ reviewMode: "all" });
  main.command("Fill in my name");
  for (let i = 0; i < 200 && !started; i++)
    await new Promise((r) => setTimeout(r, 10));
  assert.ok(started, "a question was shown");
  const log = main.sent.length;
  press();
  press();
  main.send("talk");
  await settle();
  assert.equal(uis(main, "listen").length, 0);
  assert.equal(
    main.sent
      .slice(log)
      .some(([c, n]) => c === "ui" && ["reset", "talk"].includes(n)),
    false,
  );
  // Still the one question that was shown; nothing answered it.
  assert.equal(main.approvals.length, 1);
  assert.equal(main.inside.now().busy, true);
  answer(false);
  void record;
});

test("a refused or clashing key is reported with who holds it, and the old keys stay", async (t) => {
  const { main } = setup(t);
  main.inside.setShortcut("Control+Space");
  // The open shortcut can't be the talk key.
  const clash = await main.invoke(
    "shortcut",
    "change",
    "Control+Space",
    "talk",
  );
  assert.equal(clash.error, "taken");
  assert.equal(clash.owner, "open");
  // Another app holds these.
  main.shortcuts.taken.push("Control+Alt+Y");
  const taken = await main.invoke(
    "shortcut",
    "change",
    "Control+Alt+Y",
    "talk",
  );
  assert.equal(taken.error, "taken");
  assert.ok(main.shortcuts.held.has(KEYS));
  // Unsuitable keys.
  assert.equal(
    (await main.invoke("shortcut", "change", "T", "talk")).error,
    "unsuitable",
  );
  // A good change is saved and the old keys are let go of.
  const ok = await main.invoke("shortcut", "change", "Control+Alt+K", "talk");
  assert.equal(ok.value, "Control+Alt+K");
  assert.ok(!main.shortcuts.held.has(KEYS));
  assert.ok(main.shortcuts.held.has("Control+Alt+K"));
  assert.equal(main.inside.settings().talkKeys, "Control+Alt+K");
});

test("the open shortcut can't be changed to the talk key", async (t) => {
  const { main } = setup(t);
  const result = await main.invoke("shortcut", "change", KEYS);
  assert.equal(result.error, "taken");
  assert.equal(result.owner, "talk");
});

test("Settings can turn the key off", async (t) => {
  const { main } = setup(t);
  const result = await main.invoke("shortcut", "clear", "", "talk");
  assert.equal(result.value, "");
  assert.equal(main.shortcuts.held.size, 0);
  assert.equal(main.inside.settings().talkKeys, "");
  assert.equal(main.inside.settings().talkKeysState, "off");
});

test("opening the bar never starts listening while push-to-talk is on", async (t) => {
  const { main } = setup(t, { config: { autoListen: true } });
  assert.equal(main.inside.settings().autoListen, false);
  // Even if the bar asks for an automatic start, nothing listens.
  assert.equal(await main.invoke("voice", true), undefined);
  assert.equal(main.inside.now().voice, false);
  // The person's own start (the microphone, the key) still works.
  assert.ok(await main.invoke("voice", false));
});

test("gaming and low-resource modes still allow a press", async (t) => {
  const s = setup(t, { config: { lowResource: true } });
  assert.equal(s.main.inside.resourceState().voiceWithoutPushToTalk, false);
  await listening(s);
});

test("a press does nothing without a voice, a connection or push-to-talk", async (t) => {
  const off = setup(t, { config: { voice: false } });
  off.press();
  await settle();
  assert.equal(uis(off.main, "listen").length, 0);
  const none = setup(t);
  none.main.inside.setConfig({ talkKeys: "" });
  none.main.send("talk");
  await settle();
  assert.equal(uis(none.main, "talk").length, 0);
});

test("the bar's release sends like a second press, and only the bar can say it", async (t) => {
  const s = setup(t);
  await listening(s);
  s.record.instance.speech.active = true;
  s.main.ipcMain.emit("talk", { sender: {}, senderFrame: {} });
  assert.equal(s.record.instance.speech.finished, 0);
  s.main.send("talk");
  assert.equal(s.record.instance.speech.finished, 1);
  assert.equal(s.main.inside.now().voice, false);
});

test("a press while a reply is spoken silences it, then listens", async (t) => {
  const s = setup(t);
  s.main.inside.setConfig({ speak: "always" });
  s.main.command("What time is it?");
  await settle();
  s.record.instance.done("It is three. The sun is up.");
  await settle();
  const [say] = on(s.main.sent, "say").map(([v]) => v);
  assert.ok(say);
  s.main.send("spoke", say.id, "started");
  s.press();
  await settle();
  assert.equal(
    uis(s.main, "cancel").length + uis(s.main, "reset").length >= 1,
    true,
  );
});

test("a push-to-talk request is answered aloud with the default speak setting", async (t) => {
  const s = setup(t);
  assert.equal(s.main.inside.settings().speak ?? "voice", "voice");
  await listening(s);
  s.record.instance.speech.active = true;
  s.press();
  assert.equal(s.main.inside.now().voice, false);
  // The transcript arrives and the model answers, with the microphone closed.
  s.record.instance.workflow?.("What time is it?");
  s.record.instance.done("It is three.");
  await settle();
  assert.equal(on(s.main.sent, "say").length, 1);
  // A typed request afterwards is not said.
  s.main.command("And the date?");
  await settle();
  s.record.instance.done("It is the 20th.");
  await settle();
  assert.equal(on(s.main.sent, "say").length, 1);
});

test("an utterance that ends on a pause closes the microphone too", async (t) => {
  const s = setup(t);
  await listening(s);
  // app/speech.js ended the utterance after the pause: no second press.
  s.record.instance.ended();
  assert.equal(s.main.inside.now().voice, false);
  assert.deepEqual(uis(s.main, "talk").at(-1).slice(1), ["talk", "done"]);
});

test("without push-to-talk an utterance leaves the microphone open", async (t) => {
  const s = setup(t);
  await listening(s);
  s.main.inside.setConfig({ talkKeys: "" });
  s.record.instance.ended();
  assert.equal(s.main.inside.now().voice, true);
});

test("a press that closes the microphone leaves a paused task paused", async (t) => {
  const s = setup(t, { script: () => new Promise(() => {}) });
  const { main, press } = s;
  main.command("Look further down the page");
  await settle();
  const task = main.tasks.current;
  main.inside.stop("Paused · You took control");
  assert.equal(task.status, "PAUSED");
  await listening(s);
  press();
  await settle();
  assert.equal(main.inside.now().voice, false);
  assert.equal(task.status, "PAUSED");
});

test("letting go of the pill with nothing heard closes the microphone", async (t) => {
  const s = setup(t);
  await listening(s);
  s.main.send("talk");
  await settle();
  assert.equal(s.main.inside.now().voice, false);
  assert.equal(s.record.instance.speech.finished, 0);
});

test("the bar's release works from the saved keys even if another app took the key", async (t) => {
  const record = {};
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    client: fakeClient(async () => "Done", record),
  });
  main.shortcuts.taken.push(KEYS);
  main.inside.setConfig({ talkKeys: KEYS });
  main.inside.startTalk();
  assert.equal(main.inside.settings().talkKeysState, "taken");
  const s = { main, record };
  await main.invoke("voice");
  record.instance.speech = speech({ active: true });
  s.main.send("talk");
  assert.equal(s.record.instance.speech.finished, 1);
  assert.equal(s.main.inside.now().voice, false);
});
