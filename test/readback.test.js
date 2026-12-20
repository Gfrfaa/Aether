const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createReadBack } = require("../app/readback");
const { Speech, noTranscript, useReadBack } = require("../app/speech");
const { setOption } = require("../app/options");

const read = (...parts) =>
  fs.readFileSync(path.join(__dirname, "..", ...parts), "utf8");
function make() {
  const shown = [];
  const back = createReadBack({ show: (view) => shown.push(view) });
  return { back, shown };
}

test("readBack is an on or off Setting, off when unset", () => {
  assert.equal(setOption({}, "readBack", true).readBack, true);
  assert.equal(setOption({}, "readBack", false).readBack, false);
  for (const bad of ["yes", 1, null, {}])
    assert.throws(() => setOption({}, "readBack", bad), /couldn’t/);
});

test("what was heard is shown, and Send returns what the person left in the field", async () => {
  const { back, shown } = make();
  const answer = back.ask("open my budget", new AbortController().signal);
  assert.deepEqual(shown, [{ text: "open my budget" }]);
  assert.equal(back.pending(), true);
  assert.equal(back.answer("send", "  open my budget sheet "), true);
  assert.equal(await answer, "open my budget sheet");
  assert.equal(back.pending(), false);
  assert.deepEqual(shown.at(-1), null);
});

test("Cancel, an empty field, a long one or a stray answer sends nothing", async () => {
  const { back } = make();
  assert.equal(back.answer("send", "no question is open"), false);
  let answer = back.ask("hello", new AbortController().signal);
  assert.equal(back.answer("send", "   "), false);
  assert.equal(back.answer("send", "x".repeat(4001)), false);
  assert.equal(back.answer("send", 42), false);
  assert.equal(back.answer("approve", "hello"), false);
  // Still waiting: none of those answered it.
  assert.equal(back.pending(), true);
  assert.equal(back.answer("cancel"), true);
  assert.equal(await answer, null);
  answer = back.ask("again", new AbortController().signal);
  back.cancel();
  assert.equal(await answer, null);
});

test("a stop or a new question closes the old one, and nothing times out", async () => {
  const { back } = make();
  const stop = new AbortController();
  const first = back.ask("one", stop.signal);
  stop.abort();
  assert.equal(await first, null);
  assert.equal(back.pending(), false);
  const second = back.ask("two", new AbortController().signal);
  const third = back.ask("three", new AbortController().signal);
  assert.equal(await second, null);
  assert.equal(back.answer("send", "three, fixed"), true);
  assert.equal(await third, "three, fixed");
  // A signal that is already aborted never opens a question.
  const gone = new AbortController();
  gone.abort();
  assert.equal(await back.ask("late", gone.signal), null);
  assert.equal(back.pending(), false);
  assert.doesNotMatch(read("app", "readback.js"), /setTimeout|setInterval/);
});

test("the module can't approve or act on anything", () => {
  const source = read("app", "readback.js");
  assert.doesNotMatch(source, /approve|review|permission|require\(/i);
});

function speechWith(text, complete = () => false) {
  const speech = new Speech(
    () => {},
    () => {},
  );
  speech.useLocalTranscription(async () => text, undefined, complete);
  return speech;
}

test("Speech shows heard words before they are used, and uses the corrected ones", async () => {
  const seen = [];
  useReadBack(async (text) => {
    seen.push(text);
    return text + " please";
  });
  try {
    const speech = speechWith("open the budget");
    const text = await speech.transcript("data:", new AbortController().signal);
    assert.equal(text, "open the budget please");
    assert.deepEqual(seen, ["open the budget"]);
  } finally {
    useReadBack(undefined);
  }
});

test("a cancelled read-back sends nothing and says so", async () => {
  useReadBack(async () => null);
  try {
    const speech = speechWith("delete everything");
    const text = await speech.transcript("data:", new AbortController().signal);
    assert.equal(text, "");
    assert.equal(speech.readBackCancelled, true);
    const said = [];
    noTranscript({
      speech,
      partial: (value) => said.push(["partial", value]),
      done: (value) => said.push(["done", value]),
      missed: () => said.push(["missed"]),
    });
    assert.deepEqual(said, [
      ["partial", ""],
      ["done", "Cancelled. Nothing was sent."],
    ]);
    assert.equal(speech.readBackCancelled, false);
  } finally {
    useReadBack(undefined);
  }
});

test("a whole built-in command, nothing heard and a client that opts out skip it", async () => {
  let asked = 0;
  useReadBack(async (text) => (asked++, text));
  try {
    const signal = new AbortController().signal;
    assert.equal(
      await speechWith("scroll down", () => true).transcript("d", signal),
      "scroll down",
    );
    assert.equal(await speechWith("").transcript("d", signal), "");
    const quiet = speechWith("hello");
    quiet.readBack = false;
    assert.equal(await quiet.transcript("d", signal), "hello");
    assert.equal(asked, 0);
  } finally {
    useReadBack(undefined);
  }
});

test("main.js wires it narrowly: bar only, Stop said aloud skips it, Stop and hiding cancel it", () => {
  const main = read("app", "main.js");
  assert.match(
    main,
    /ipcMain\.on\("readback", \(event, act, text\) => \{\n\s+if \(!fromBar\(event\)\) return;/,
  );
  const hook = main.slice(
    main.indexOf("useReadBack("),
    main.indexOf("useReadBack(") + 500,
  );
  assert.match(hook, /config\.readBack === true/);
  assert.match(hook, /stopCommand\(text, config\.language\)/);
  const stop = main.slice(
    main.indexOf("function personStop"),
    main.indexOf("function personStop") + 400,
  );
  assert.match(stop, /readBack\.cancel\(\)/);
  // Typed commands never come from heard words: the answer doesn't touch them.
  const at = main.indexOf('ipcMain.on("readback"');
  const handler = main.slice(at, main.indexOf("\n});\n", at));
  assert.doesNotMatch(handler, /run\(|command|approve|review/);
  // The window only gets settings from the person's own Settings values.
  assert.match(main, /readBack: config\.readBack === true/);
});

test("the bar's channel is narrow: one act, bounded text, trusted clicks only", () => {
  const preload = read("app", "preload.js");
  assert.match(preload, /name === "readback"/);
  assert.match(preload, /act === "send"/);
  assert.match(preload, /act === "cancel"/);
  const bar = read("app", "bar.js");
  assert.match(bar, /case "readback":/);
  const from = bar.indexOf("function readBackSheet");
  const sheet = bar.slice(from, bar.indexOf("// Something to say", from));
  assert.match(sheet, /isTrusted/);
  assert.match(sheet, /sky\.send\("readback", "send"/);
  assert.match(sheet, /sky\.send\("readback", "cancel"/);
  assert.doesNotMatch(sheet, /setTimeout/);
});
