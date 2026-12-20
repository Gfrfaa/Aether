const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parse, codeFor, clips } = require("../scripts/voice-measure");

function wav(rate = 16000) {
  const h = Buffer.alloc(48);
  h.write("RIFF");
  h.writeUInt32LE(40, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(4, 40);
  return h;
}

test("options and language folders", () => {
  const a = parse(["clips", "--models", "a.bin,b.bin", "--language", "mix=hi"]);
  assert.deepEqual(a.models, ["a.bin", "b.bin"]);
  assert.equal(a.folder, "clips");
  assert.throws(() => parse(["--upload"]), /Unknown option/);
  assert.equal(codeFor("en", {}), "en");
  assert.equal(codeFor("hinglish", {}), "auto");
  assert.equal(codeFor("mix", a.languages), "hi");
});

test("clips need a reference text and a 16 kHz mono WAV; others are skipped", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "voice-"));
  const warn = console.warn;
  const said = [];
  console.warn = (m) => said.push(m);
  try {
    fs.mkdirSync(path.join(dir, "hi"));
    const put = (name, data) =>
      fs.writeFileSync(path.join(dir, "hi", name), data);
    put("a.wav", wav());
    put("a.txt", "बैटरी कितनी है");
    put("b.wav", wav()); // no reference
    put("c.wav", wav(44100));
    put("c.txt", "x");
    const found = clips(dir);
    assert.equal(found.length, 1);
    assert.equal(found[0].language, "hi");
    assert.equal(found[0].reference, "बैटरी कितनी है");
    assert.match(found[0].wav, /^data:audio\/wav;base64,/);
    assert.equal(said.length, 2);
  } finally {
    console.warn = warn;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("local recordings are ignored by Git", () => {
  assert.match(
    fs.readFileSync(path.join(__dirname, "../.gitignore"), "utf8"),
    /^voice-samples\/$/m,
  );
});
