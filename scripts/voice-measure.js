// Measure how well the bundled local Whisper understands you. Run it on your
// own computer with your own short recordings (DECISIONS D22, step 1). Nothing
// is uploaded: the speech server listens on this computer only, the clips stay
// in your folder, and no file is written. It prints word error rate and time.
//
//   node scripts/voice-measure.js <folder> [--whisper <dir>] [--models a.bin,b.bin]
//
// <folder> holds one subfolder per language: en, hi, hinglish (any name; a
// name that is a language code such as en or hi is sent to Whisper as that
// language, any other name is sent as "auto"; --language name=code changes it).
// In each, a clip is name.wav (16 kHz, mono, 16-bit) and name.txt, the words
// you said. Keep the folder out of Git (voice-samples/ is ignored).
// --whisper is the folder with the speech server and model files; --models
// lists model files in it to compare (default: the pinned base model).
const fs = require("node:fs");
const path = require("node:path");
const { WhisperServer, defaultModel, models } = require("../app/whisper");
const { transcribe, usePackagedWhisper } = require("../app/local-services");
const { wordErrors, summarise, table, checkWav } = require("./voice-wer");

function parse(argv) {
  const out = { languages: {}, models: null, whisper: null, folder: null };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--whisper") out.whisper = argv[++i];
    else if (a === "--models") out.models = String(argv[++i]).split(",");
    else if (a === "--language") {
      const [name, code] = String(argv[++i]).split("=");
      out.languages[name] = code;
    } else if (a.startsWith("--")) throw Error("Unknown option " + a);
    else out.folder = a;
  }
  return out;
}
const codes = new Set(["en", "hi", "auto"]);
const codeFor = (name, map) => map[name] ?? (codes.has(name) ? name : "auto");

function clips(folder) {
  const found = [];
  for (const language of fs.readdirSync(folder).sort()) {
    const dir = path.join(folder, language);
    if (!fs.statSync(dir).isDirectory()) continue;
    for (const name of fs.readdirSync(dir).sort()) {
      if (!name.toLowerCase().endsWith(".wav")) continue;
      const base = name.slice(0, -4);
      const reference = path.join(dir, base + ".txt");
      if (!fs.existsSync(reference)) {
        console.warn(
          "Skipping " + language + "/" + name + ": no " + base + ".txt",
        );
        continue;
      }
      const wav = fs.readFileSync(path.join(dir, name));
      const problem = checkWav(wav);
      if (problem) {
        console.warn("Skipping " + language + "/" + name + ": " + problem);
        continue;
      }
      found.push({
        language,
        name: base,
        wav: "data:audio/wav;base64," + wav.toString("base64"),
        reference: fs.readFileSync(reference, "utf8"),
      });
    }
  }
  return found;
}

async function main() {
  const args = parse(process.argv.slice(2));
  if (!args.folder) {
    console.log(
      "Usage: node scripts/voice-measure.js <folder> [--whisper <dir>] [--models a.bin,b.bin]",
    );
    process.exitCode = 2;
    return;
  }
  const folder = path.resolve(args.folder);
  const dir = path.resolve(
    args.whisper ||
      path.join(
        __dirname,
        "../vendor/whisper",
        (process.platform === "win32" ? "win" : "mac") + "-" + process.arch,
      ),
  );
  const list = args.models || [models[defaultModel].file];
  const set = clips(folder);
  if (!set.length) throw Error("No clips with a matching .txt in " + folder);
  const rows = [];
  for (const file of list) {
    const server = new WhisperServer(dir, { file });
    if (!server.available())
      throw Error("Speech files missing in " + dir + " (needs " + file + ").");
    usePackagedWhisper(server);
    try {
      // The first request loads the model. Its time isn't a clip's time.
      await server.start();
      const { signal } = new AbortController();
      for (const clip of set) {
        const language = codeFor(clip.language, args.languages);
        const start = performance.now();
        let heard = "";
        try {
          heard = await transcribe(clip.wav, fetch, signal, language);
        } catch (error) {
          console.warn(clip.language + "/" + clip.name + ": " + error.message);
        }
        const ms = Math.round(performance.now() - start);
        const result = wordErrors(clip.reference, heard);
        rows.push({ language: clip.language, model: file, ms, ...result });
        console.log(
          `${file} ${clip.language}/${clip.name}: ${result.errors}/${result.words} word errors, ${ms} ms`,
        );
      }
    } finally {
      server.close();
    }
  }
  console.log("\n" + table(summarise(rows)));
}
if (require.main === module)
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
module.exports = { parse, codeFor, clips };
