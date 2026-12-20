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

test("Hindi Devanagari: danda, digits, joiners and nukta are normalised", () => {
  assert.deepEqual(words("बैटरी कितनी है।"), ["बैटरी", "कितनी", "है"]);
  // Devanagari digits equal ASCII digits.
  assert.equal(normalise("१२ बजे"), "12 बजे");
  // Zero-width joiners and a composed or decomposed nukta are the same word.
  assert.equal(normalise("ज़रूर"), normalise("ज\u093cरूर"));
  assert.equal(normalise("क\u200dा"), normalise("का"));
  // A different vowel sign is still an error.
  const r = wordErrors("कितनी है", "कितने है");
  assert.equal(r.errors, 1);
  assert.equal(r.rate, 0.5);
  // Combining marks stay with their letters, so words are not split.
  assert.equal(words("हिंदी में").length, 2);
});

test("Hinglish in Latin letters: case, apostrophes and punctuation", () => {
  assert.deepEqual(words("Battery kitni hai?"), ["battery", "kitni", "hai"]);
  assert.equal(
    wordErrors("memory kitni use ho rahi hai", "Memory kitni use ho rahi hai.")
      .errors,
    0,
  );
  const r = wordErrors("kitni jagah bachi hai", "kitni jagah bachi he");
  assert.equal(r.errors, 1);
  // Script is not converted: Devanagari against Latin is wrong on every word.
  assert.equal(wordErrors("battery kitni hai", "बैटरी कितनी है").errors, 3);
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
    { language: "en", model: "base", ...wordErrors("a b", "a x"), ms: 100 },
    {
      language: "en",
      model: "base",
      ...wordErrors("a b c d e f g h", "a b c d e f g h"),
      ms: 300,
    },
    { language: "hi", model: "base", ...wordErrors("क ख", "क ख"), ms: 200 },
  ];
  const out = summarise(rows);
  const en = out.find((r) => r.language === "en" && r.model === "base");
  assert.equal(en.clips, 2);
  assert.equal(en.words, 10);
  assert.equal(en.errors, 1);
  assert.equal(en.rate, 0.1);
  assert.equal(en.meanMs, 200);
  assert.equal(en.maxMs, 300);
  assert.equal(out.length, 2);
});

test("the table names language, model, WER and time, and claims nothing", () => {
  const text = table(
    summarise([
      {
        language: "hinglish",
        model: "base",
        ...wordErrors("a b", "a"),
        ms: 50,
      },
    ]),
  );
  assert.match(text, /language/);
  assert.match(text, /hinglish/);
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
