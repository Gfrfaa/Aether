// Push-to-talk (Phase 3C): the decision a press leads to, the key that holds
// it, and ending an utterance at once. Fake shortcuts and fake speech only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { TalkKey, pressed } = require("../app/talk");
const { Speech } = require("../app/speech");

const free = { allowed: true, reviewing: false };
test("a press starts listening, then sends what was said, once", () => {
  assert.equal(pressed({ ...free, listening: false, busy: false }), "start");
  // Listening, and something was said: this press sends it.
  assert.equal(
    pressed({ ...free, listening: true, busy: true, heard: true }),
    "send",
  );
  // Listening, nothing said yet: this press only closes the microphone.
  assert.equal(
    pressed({ ...free, listening: true, busy: false, heard: false }),
    "close",
  );
});

test("a press during a task, a transcription or a review does nothing", () => {
  // A task is running (not listening any more, or listening with nothing new).
  assert.equal(pressed({ ...free, listening: false, busy: true }), "ignore");
  assert.equal(
    pressed({ ...free, listening: true, busy: true, heard: false }),
    "ignore",
  );
  // A question is open: nothing here may answer, approve or cancel it.
  for (const listening of [true, false])
    for (const heard of [true, false])
      assert.equal(
        pressed({
          allowed: true,
          reviewing: true,
          listening,
          busy: false,
          heard,
        }),
        "ignore",
      );
  assert.equal(
    pressed({
      allowed: false,
      reviewing: false,
      listening: false,
      busy: false,
    }),
    "ignore",
  );
});

function shortcuts(taken = []) {
  const held = new Map();
  return {
    held,
    register: (value, fn) => {
      if (taken.includes(value) || held.has(value)) return false;
      held.set(value, fn);
      return true;
    },
    unregister: (value) => held.delete(value),
    isRegistered: (value) => held.has(value),
  };
}

test("the talk key registers, fires once per press and can be cleared", () => {
  const keys = shortcuts();
  let presses = 0;
  const talk = new TalkKey(keys, () => presses++, { platform: "win32" });
  assert.equal(talk.start("Control+Alt+T", []), "Control+Alt+T");
  keys.held.get("Control+Alt+T")();
  assert.equal(presses, 1);
  talk.clear();
  assert.equal(keys.held.size, 0);
  assert.equal(talk.current, null);
});

test("there is no default, and keys that can't be used are not registered", () => {
  const keys = shortcuts();
  const talk = new TalkKey(keys, () => {}, { platform: "win32" });
  assert.equal(talk.start(undefined, []), null);
  assert.equal(talk.start("", []), null);
  assert.equal(talk.start("T", []), null);
  assert.equal(talk.start("Super+T", []), null);
  assert.equal(keys.held.size, 0);
});

test("the open and stop shortcuts can't be the talk key, in any modifier order", () => {
  const keys = shortcuts();
  const talk = new TalkKey(keys, () => {}, { platform: "win32" });
  const owners = [
    ["open", "Control+Space"],
    ["stop", "Control+Alt+Shift+S"],
  ];
  assert.deepEqual(talk.change("Control+Space", owners), {
    error: "taken",
    owner: "open",
  });
  assert.deepEqual(talk.change("Shift+Alt+Control+S", owners), {
    error: "taken",
    owner: "stop",
  });
  assert.deepEqual(talk.change("Space", owners), { error: "unsuitable" });
  assert.equal(talk.current, null);
  assert.equal(keys.held.size, 0);
});

test("keys another app holds are refused, and the old keys keep working", () => {
  const keys = shortcuts(["Control+Alt+Y"]);
  const talk = new TalkKey(keys, () => {}, { platform: "win32" });
  assert.deepEqual(talk.change("Control+Alt+T", []), {
    value: "Control+Alt+T",
  });
  assert.deepEqual(talk.change("Control+Alt+Y", []), {
    error: "taken",
    owner: null,
  });
  assert.equal(talk.current, "Control+Alt+T");
  assert.ok(keys.held.has("Control+Alt+T"));
});

test("saved keys that are taken at start are reported as lost, and nothing is registered", () => {
  const keys = shortcuts(["Control+Alt+T"]);
  const talk = new TalkKey(keys, () => {}, { platform: "win32" });
  assert.equal(talk.start("Control+Alt+T", []), null);
  assert.equal(talk.lost, true);
  assert.equal(talk.current, null);
});

test("pausing lets go of the keys while someone records new ones", () => {
  const keys = shortcuts();
  const talk = new TalkKey(keys, () => {}, { platform: "win32" });
  talk.start("Control+Alt+T", []);
  talk.pause();
  assert.equal(keys.held.size, 0);
  talk.resume();
  assert.ok(keys.held.has("Control+Alt+T"));
});

test("a registration that throws is a refusal, not a crash", () => {
  const keys = shortcuts();
  keys.register = () => {
    throw Error("bad");
  };
  const talk = new TalkKey(keys, () => {}, { platform: "win32" });
  assert.deepEqual(talk.change("Control+Alt+T", []), {
    error: "taken",
    owner: null,
  });
});

test("speech ends at once on request, only if something was said", () => {
  const submitted = [];
  const speech = new Speech(
    () => {},
    (audio) => submitted.push(audio),
    () => {},
    16000,
  );
  assert.equal(speech.finish(), false);
  assert.equal(submitted.length, 0);
  const loud = Buffer.alloc(640);
  for (let i = 0; i < loud.length; i += 2) loud.writeInt16LE(8000, i);
  for (let i = 0; i < 6; i++) speech.push(loud);
  assert.equal(speech.active, true);
  assert.equal(speech.finish(), true);
  assert.equal(submitted.length, 1);
  // Sent once: a second press has nothing left to send.
  assert.equal(speech.finish(), false);
  assert.equal(submitted.length, 1);
});
