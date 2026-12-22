const test = require("node:test");
const assert = require("node:assert/strict");
const {
  normalise,
  words,
  wordErrors,
  summarise,
  table,
  checkWav,
} = require("../scripts/voice-wer");

test("English: case, punctuation and spacing don't count as errors", () => {
  assert.deepEqual(words("  Open  Notepad, please! "), [
    "open",
    "notepad",
    "please",
  ]);
  assert.equal(normalise("It’s ready."), "its ready");
  const r = wordErrors("Open Notepad, please.", "open notepad please");
  assert.equal(r.errors, 0);
  assert.equal(r.words, 3);
  assert.equal(r.rate, 0);
});

test("English: substitutions, deletions and insertions are counted apart", () => {
  const r = wordErrors("scroll down a little", "scroll up a little bit");
  assert.deepEqual(
    [r.substitutions, r.deletions, r.insertions, r.errors, r.words],
    [1, 0, 1, 2, 4],
  );
  assert.equal(r.rate, 0.5);
  const d = wordErrors("one two three", "one three");
  assert.deepEqual([d.substitutions, d.deletions, d.insertions], [0, 1, 0]);
});

test("accents and joiners: the same word however it is written", () => {
  assert.equal(normalise("cafe\u0301"), normalise("Café"));
  assert.equal(normalise("no\u200dte"), "note");
  // Combining marks stay with their letters, so words are not split.
  assert.equal(words("q\u0301a b").length, 2);
});

test("an empty reference has no rate, and an empty hypothesis is all deletions", () => {
  assert.equal(wordErrors("", "hello").rate, null);
  assert.equal(wordErrors("", "hello").insertions, 1);
  const r = wordErrors("a b c", "");
  assert.equal(r.deletions, 3);
  assert.equal(r.rate, 1);
});

test("summaries add errors over all words, not average the clip rates", () => {
  const rows = [
    { group: "quiet", model: "base", ...wordErrors("a b", "a x"), ms: 100 },
    {
      group: "quiet",
      model: "base",
      ...wordErrors("a b c d e f g h", "a b c d e f g h"),
      ms: 300,
    },
    { group: "noisy", model: "base", ...wordErrors("a b", "a b"), ms: 200 },
  ];
  const out = summarise(rows);
  const quiet = out.find((r) => r.group === "quiet" && r.model === "base");
  assert.equal(quiet.clips, 2);
  assert.equal(quiet.words, 10);
  assert.equal(quiet.errors, 1);
  assert.equal(quiet.rate, 0.1);
  assert.equal(quiet.meanMs, 200);
  assert.equal(quiet.maxMs, 300);
  assert.equal(out.length, 2);
});

test("the table names group, model, WER and time, and claims nothing", () => {
  const text = table(
    summarise([
      {
        group: "noisy",
        model: "base",
        ...wordErrors("a b", "a"),
        ms: 50,
      },
    ]),
  );
  assert.match(text, /group/);
  assert.match(text, /noisy/);
  assert.match(text, /50%/);
  assert.match(text, /50 ms/);
  assert.doesNotMatch(text, /accurate|accuracy/i);
});

function header({ rate = 16000, channels = 1, bits = 16, data = 4 } = {}) {
  const h = Buffer.alloc(44 + data);
  h.write("RIFF");
  h.writeUInt32LE(36 + data, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE((rate * channels * bits) / 8, 28);
  h.writeUInt16LE((channels * bits) / 8, 32);
  h.writeUInt16LE(bits, 34);
  h.write("data", 36);
  h.writeUInt32LE(data, 40);
  return h;
}

test("a recording must be 16 kHz mono 16-bit WAV, as the bar sends it", () => {
  assert.equal(checkWav(header()), null);
  assert.match(checkWav(header({ rate: 44100 })), /16000/);
  assert.match(checkWav(header({ channels: 2 })), /mono/);
  assert.match(checkWav(Buffer.from("not a wav")), /WAV/);
});
