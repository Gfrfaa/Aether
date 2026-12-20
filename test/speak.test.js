const test = require("node:test");
const assert = require("node:assert/strict");
const speak = require("../app/speak");

test("Markdown, links, code and control characters are not said", () => {
  const text =
    "# Title\n\n**Bold** and _soft_ words, see [the guide](https://example.com/x) or https://example.com/y.\n\n```js\nrm -rf /\n```\n- first item\n- `code` second\u0007 item\u200b";
  const said = speak.clean(text);
  assert.equal(
    said,
    "Title. Bold and soft words, see the guide or. first item. second item.",
  );
  assert.doesNotMatch(said, /[*_`#\\|]|https?:|rm -rf|\u0007|\u200b/);
});

test("text is split into sentences, with and without spaces", () => {
  assert.deepEqual(speak.sentences("One. Two! Three? Four"), [
    "One.",
    "Two!",
    "Three?",
    "Four.",
  ]);
  assert.deepEqual(speak.sentences("你好。今天很好！再见"), [
    "你好。",
    "今天很好！",
    "再见.",
  ]);
});

test("empty, whitespace-only and code-only input say nothing", () => {
  for (const value of [
    "",
    "   \n\t ",
    "```\nconst a = 1;\n```",
    "`x`",
    "![x](http://a/b.png)",
    "\u200b\u0007",
    null,
    undefined,
    42,
    {},
  ]) {
    assert.equal(speak.forSpeech(value), "", String(value));
    assert.deepEqual(speak.sentences(value), []);
  }
});

test("the total is capped near 600 characters and says the rest is on screen", () => {
  const sentence = "This is one fairly ordinary sentence about nothing much.";
  const long = Array(40).fill(sentence).join(" ");
  const said = speak.forSpeech(long);
  assert.ok(said.endsWith(" The rest is on screen."));
  assert.ok(said.length <= speak.limit + 40, String(said.length));
  assert.ok(said.startsWith(sentence));
  // A translated tail replaces the English one.
  assert.ok(
    speak
      .forSpeech(long, { tail: "나머지는 화면에 있습니다." })
      .endsWith("화면에 있습니다."),
  );
  // A short reply is said whole, with no tail.
  assert.equal(speak.forSpeech("It is three o’clock."), "It is three o’clock.");
});

test("one huge sentence is cut at a word and still ends with the tail", () => {
  const said = speak.forSpeech(Array(400).fill("word").join(" "));
  assert.ok(said.length <= speak.limit + 40);
  assert.ok(said.endsWith("The rest is on screen."));
  assert.doesNotMatch(said, /wor The/);
});

test("only a local voice is ever chosen", () => {
  const cloud = {
    name: "Cloud",
    lang: "en-US",
    localService: false,
    default: true,
  };
  assert.equal(speak.pickVoice([cloud], {}), null);
  assert.equal(speak.pickVoice([], {}), null);
  assert.equal(speak.pickVoice(undefined, {}), null);
  assert.equal(speak.pickVoice([{ name: "x", lang: "en" }], {}), null);
  const zira = {
    name: "Zira",
    lang: "en-US",
    localService: true,
    default: false,
  };
  const heami = {
    name: "Heami",
    lang: "ko-KR",
    localService: true,
    default: false,
  };
  const voices = [cloud, zira, heami];
  assert.equal(speak.pickVoice(voices, {}), zira);
  assert.equal(speak.pickVoice(voices, { lang: "ko" }), heami);
  assert.equal(speak.pickVoice(voices, { lang: "ko-KR" }), heami);
  assert.equal(speak.pickVoice(voices, { name: "Heami" }), heami);
  // A chosen voice that is not local, or gone, falls back to a local one.
  assert.equal(speak.pickVoice(voices, { name: "Cloud" }), zira);
  assert.equal(speak.pickVoice(voices, { name: "Gone" }), zira);
});

function fakeSynth(voices) {
  const synth = {
    spoken: [],
    cancelled: 0,
    speaking: false,
    pending: false,
    getVoices: () => voices,
    speak(u) {
      synth.spoken.push(u);
      synth.speaking = true;
    },
    cancel() {
      synth.cancelled++;
      synth.spoken = [];
      synth.speaking = false;
    },
  };
  return synth;
}
const local = {
  name: "Zira",
  lang: "en-US",
  localService: true,
  default: true,
};

function speaker(voices = [local]) {
  const synth = fakeSynth(voices);
  const reports = [];
  const made = [];
  const it = speak.createSpeaker({
    synth,
    utterance: (text) => {
      const u = { text };
      made.push(u);
      return u;
    },
    report: (...args) => reports.push(args),
    choose: () => ({ lang: "en" }),
  });
  return { synth, reports, made, it };
}

test("a spoken reply queues its sentences in order and reports start and end", () => {
  const { synth, reports, made, it } = speaker();
  assert.equal(it.say({ id: 4, text: "First one. Second one. Third." }), true);
  assert.deepEqual(
    synth.spoken.map((u) => u.text),
    ["First one.", "Second one.", "Third."],
  );
  assert.ok(synth.spoken.every((u) => u.voice === local));
  assert.equal(it.speaking, true);
  made[0].onstart();
  made[0].onend();
  made[1].onend();
  assert.deepEqual(reports, [[4, "started"]]);
  made[2].onend();
  assert.deepEqual(reports, [
    [4, "started"],
    [4, "ended"],
  ]);
  assert.equal(it.speaking, false);
});

test("no local voice, or nothing to say, queues nothing and reports nothing", () => {
  const cloud = {
    name: "C",
    lang: "en-US",
    localService: false,
    default: true,
  };
  for (const voices of [[cloud], []]) {
    const { synth, reports, it } = speaker(voices);
    assert.equal(it.say({ id: 1, text: "Hello there." }), false);
    assert.equal(synth.spoken.length, 0);
    assert.deepEqual(reports, []);
    assert.equal(it.speaking, false);
  }
  const { synth, it } = speaker();
  assert.equal(it.say({ id: 1, text: "```\ncode\n```" }), false);
  assert.equal(synth.spoken.length, 0);
});

test("cancel silences at once, and late events from the old reply change nothing", () => {
  const { synth, reports, made, it } = speaker();
  it.say({ id: 1, text: "One. Two." });
  made[0].onstart();
  it.cancel();
  assert.equal(it.speaking, false);
  assert.equal(synth.spoken.length, 0);
  // The cut is reported once, so the main process knows speech is over.
  assert.deepEqual(reports, [
    [1, "started"],
    [1, "ended"],
  ]);
  // Chromium reports the cancelled utterances afterwards: nothing more.
  made[0].onerror();
  made[1].onend();
  it.cancel();
  assert.equal(reports.length, 2);
  // A new reply is not ended by the old one's late event.
  it.say({ id: 2, text: "Three." });
  made[0].onend();
  made[1].onerror();
  assert.equal(it.speaking, true);
  // A new say replaces the old one.
  it.say({ id: 3, text: "Four." });
  assert.equal(synth.spoken.length, 1);
  assert.equal(synth.spoken[0].text, "Four.");
});

test("a failed sentence ends the reply and the rest is not said", () => {
  const { synth, reports, made, it } = speaker();
  it.say({ id: 7, text: "One. Two. Three." });
  made[0].onerror();
  assert.equal(synth.spoken.length, 0);
  assert.deepEqual(reports, [[7, "ended"]]);
  made[1].onend();
  assert.deepEqual(reports, [[7, "ended"]]);
});

test("the speech module has no Electron, network or file access", () => {
  const source = require("node:fs").readFileSync(
    require("node:path").join(__dirname, "../app/speak.js"),
    "utf8",
  );
  assert.doesNotMatch(
    source,
    /require\(|\bimport\b|fetch\(|XMLHttpRequest|WebSocket|https?:\/\//,
  );
});

// Barge-in (Phase 3B). Blocks are 20 ms of mono PCM16 at 24 kHz, as the bar's
// audio worklet sends them, with a steady level (the root mean square).
const blockMs = 20;
function block(level, samples = 480) {
  const data = new Int16Array(samples);
  for (let i = 0; i < samples; i++) data[i] = i % 2 ? level : -level;
  return data.buffer;
}
// Feeds `levels` one block at a time on a fake clock. Returns when it fired,
// measured from the first block of the loud run that fired it.
function feed(detector, levels, start = 0) {
  for (let i = 0; i < levels.length; i++) {
    const fired = detector.push(block(levels[i]), start + i * blockMs);
    if (fired) return { index: i, ...fired };
  }
  return null;
}
const learnt = (detector, level = 600) =>
  feed(detector, Array(speak.bargeIn.learn).fill(level));

test("a loud run over SkyFall's own voice interrupts it within 150 ms", () => {
  const detector = speak.createBargeIn();
  assert.equal(learnt(detector), null);
  const fired = feed(detector, Array(20).fill(6000), 1000);
  assert.ok(fired, "it fired");
  assert.ok(fired.after <= 150, `${fired.after} ms`);
  assert.equal(fired.index, speak.bargeIn.run - 1);
});

test("one loud block, a short burst and SkyFall's own steady level never interrupt", () => {
  const detector = speak.createBargeIn();
  learnt(detector, 1500);
  // Its own voice through the speakers, rising and falling around one level.
  const own = Array.from({ length: 400 }, (_, i) => 1200 + (i % 7) * 100);
  assert.equal(feed(detector, own), null);
  // One loud block, then its own level again.
  assert.equal(feed(detector, [9000, 1500, 1500, 1500]), null);
  // A run one block too short.
  const short = Array(speak.bargeIn.run - 1).fill(9000);
  assert.equal(feed(detector, [...short, 1500, ...short, 1500]), null);
});

test("before it has heard its own voice, and below the floor, nothing interrupts", () => {
  const detector = speak.createBargeIn();
  // The first blocks only learn how loud SkyFall itself is.
  assert.equal(feed(detector, Array(speak.bargeIn.learn).fill(9000)), null);
  const quiet = speak.createBargeIn();
  learnt(quiet, 0);
  // Ordinary speech level is not enough while SkyFall speaks.
  assert.equal(feed(quiet, Array(50).fill(speak.bargeIn.floor - 1)), null);
});

test("the barge-in level stays a margin above SkyFall's own loudest moments", () => {
  const detector = speak.createBargeIn();
  learnt(detector, 3000);
  // Twice its own peak is needed; a little under that never interrupts.
  const under = Math.floor(3000 * speak.bargeIn.margin * 0.95);
  assert.equal(feed(detector, Array(50).fill(under)), null);
  // A level under the margin is learnt as SkyFall's own, which raises it.
  assert.equal(
    feed(detector, Array(50).fill(3000 * speak.bargeIn.margin * 1.2)),
    null,
  );
  const fresh = speak.createBargeIn();
  learnt(fresh, 3000);
  assert.ok(feed(fresh, Array(50).fill(3000 * speak.bargeIn.margin * 1.2)));
});

test("after speech ends, the echo is held back and only words that go on are passed", () => {
  const gate = speak.createHandover();
  const passed = (levels) =>
    levels.flatMap((level) => gate.push(block(level))).length;
  // Nothing was said: everything passes at once.
  assert.equal(passed([500, 500]), 2);
  // SkyFall's echo right after it stops, then quiet: none of it passes.
  gate.begin();
  assert.equal(passed(Array(speak.bargeIn.guard).fill(4000)), 0);
  assert.equal(passed(Array(speak.bargeIn.window).fill(100)), 0);
  assert.equal(gate.holding, false);
  assert.equal(passed([100]), 1);
  // Somebody goes on talking: their words pass, the echo before them doesn't.
  gate.begin();
  assert.equal(passed(Array(speak.bargeIn.guard).fill(4000)), 0);
  const confirm = speak.bargeIn.confirm;
  assert.equal(passed(Array(confirm - 1).fill(2000)), 0);
  assert.equal(passed([2000]), confirm);
  assert.equal(passed([2000]), 1);
  // A reset lets everything through again and drops what was held.
  gate.begin();
  passed([4000, 4000]);
  gate.reset();
  assert.equal(passed([100]), 1);
});

test("an interrupted reply reports it once, and nothing of it is said again", () => {
  const { synth, reports, made, it } = speaker();
  it.say({ id: 9, text: "One. Two. Three." });
  made[0].onstart();
  assert.equal(it.started, true);
  assert.equal(it.interrupt(), true);
  assert.equal(it.speaking, false);
  assert.equal(it.started, false);
  assert.equal(synth.spoken.length, 0);
  // Late events from Chromium change nothing.
  made[0].onend();
  made[1].onerror();
  made[2].onend();
  assert.equal(it.interrupt(), false);
  assert.deepEqual(reports, [
    [9, "started"],
    [9, "interrupted"],
  ]);
});

test("cancel with nothing being said reports nothing", () => {
  const { reports, it } = speaker();
  it.cancel();
  assert.deepEqual(reports, []);
  // A new say replacing an unstarted one reports the old one ended.
  it.say({ id: 1, text: "One." });
  it.say({ id: 2, text: "Two." });
  assert.deepEqual(reports, [[1, "ended"]]);
});

test("a reply that never starts is given up after 3 s of audio blocks", () => {
  const dog = speak.createWatchdog();
  const { start } = speak.watchdog;
  assert.equal(start, 150);
  for (let i = 1; i < start; i++)
    assert.equal(dog.push({ id: 1, started: false }), false, String(i));
  assert.equal(dog.push({ id: 1, started: false }), true);
  // A new reply starts counting again.
  assert.equal(dog.push({ id: 2, started: false }), false);
  // Once it has started, the start bound no longer applies.
  for (let i = 0; i < start * 2; i++)
    assert.equal(dog.push({ id: 3, started: i > 10 }), false);
});

test("no reply holds the microphone longer than the whole-reply cap", () => {
  const dog = speak.createWatchdog();
  const { reply } = speak.watchdog;
  // 60 s of 20 ms blocks: longer than 600 characters take to say.
  assert.equal(reply, 3000);
  for (let i = 1; i < reply; i++)
    assert.equal(dog.push({ id: 4, started: true }), false, String(i));
  assert.equal(dog.push({ id: 4, started: true }), true);
  dog.reset();
  assert.equal(dog.push({ id: 4, started: true }), false);
});

test("the speaker says which reply it is on", () => {
  const { it } = speaker();
  assert.equal(it.id, 0);
  it.say({ id: 5, text: "One." });
  assert.equal(it.id, 5);
  it.cancel();
  assert.equal(it.id, 0);
});

test("after a cut, 300 ms is dropped and only a voice louder than SkyFall's own is passed", () => {
  assert.equal(speak.bargeIn.cutGuard, 15);
  const gate = speak.createHandover();
  const passed = (levels) =>
    levels.flatMap((level) => gate.push(block(level))).length;
  // SkyFall's own voice lingers at its learnt level for 400 ms after a cut:
  // more than the old 100 ms guard and long enough to pass the old confirm.
  gate.begin({ cut: true, echo: 1500 });
  assert.equal(passed(Array(20).fill(1500)), 0);
  // Its echo at twice its level does not confirm either.
  assert.equal(passed(Array(10).fill(1500 * speak.bargeIn.margin)), 0);
  // A person clearly louder than it does.
  gate.begin({ cut: true, echo: 1500 });
  assert.equal(passed(Array(speak.bargeIn.cutGuard).fill(6000)), 0);
  assert.equal(passed(Array(speak.bargeIn.confirm - 1).fill(6000)), 0);
  assert.equal(passed([6000]), speak.bargeIn.confirm);
  // With nothing learnt, the ordinary speech level still applies.
  gate.begin({ cut: true });
  passed(Array(speak.bargeIn.cutGuard).fill(0));
  assert.equal(
    passed(Array(speak.bargeIn.confirm).fill(500)),
    speak.bargeIn.confirm,
  );
});

test("the speaker says whether the last reply was cut or ended by itself", () => {
  const { made, it } = speaker();
  it.say({ id: 1, text: "One." });
  made[0].onstart();
  made[0].onend();
  assert.equal(it.cut, false);
  it.say({ id: 2, text: "Two." });
  it.cancel();
  assert.equal(it.cut, true);
  it.say({ id: 3, text: "Three." });
  made[2].onstart();
  it.interrupt();
  assert.equal(it.cut, true);
});

test("barge-in remembers SkyFall's own level after it fires, until the next reply", () => {
  const detector = speak.createBargeIn();
  learnt(detector, 1500);
  assert.equal(detector.echo, 1500);
  assert.ok(feed(detector, Array(20).fill(9000), 1000));
  assert.equal(detector.echo, 1500);
  detector.reset();
  assert.equal(detector.echo, 0);
});

// Chromium often lists no voices until it has loaded them, then fires
// voiceschanged. The first reply must still be said.
function lateVoices() {
  const { synth, reports, made } = speaker([]);
  const listeners = [];
  let calls = 0;
  let list = [];
  synth.getVoices = () => {
    calls++;
    return list;
  };
  synth.addEventListener = (name, fn) =>
    name === "voiceschanged" && listeners.push(fn);
  const it = speak.createSpeaker({
    synth,
    utterance: (text) => {
      const u = { text };
      made.push(u);
      return u;
    },
    report: (...args) => reports.push(args),
    choose: () => ({ lang: "en" }),
  });
  return {
    synth,
    reports,
    made,
    it,
    calls: () => calls,
    load: (voices) => {
      list = voices;
      for (const fn of listeners) fn();
    },
  };
}

test("voices are asked for at once, and the first reply waits for them to load", () => {
  const late = lateVoices();
  assert.ok(late.calls() >= 1, "getVoices was primed when the bar loaded");
  assert.equal(late.it.say({ id: 1, text: "Hello there." }), true);
  assert.equal(late.it.speaking, true);
  assert.equal(late.synth.spoken.length, 0);
  late.load([local]);
  assert.deepEqual(
    late.synth.spoken.map((u) => u.text),
    ["Hello there."],
  );
  assert.equal(late.synth.spoken[0].voice, local);
});

test("voices that load with none local, or a reply cancelled while waiting, say nothing", () => {
  const cloud = { name: "C", lang: "en-US", localService: false };
  const late = lateVoices();
  late.it.say({ id: 2, text: "Hello there." });
  late.load([cloud]);
  assert.equal(late.synth.spoken.length, 0);
  assert.equal(late.it.speaking, false);
  assert.deepEqual(late.reports, [[2, "ended"]]);
  // Once the list has loaded, an empty or cloud-only list never waits again.
  assert.equal(late.it.say({ id: 3, text: "Again." }), false);
  const other = lateVoices();
  other.it.say({ id: 4, text: "Hello there." });
  other.it.cancel();
  other.load([local]);
  assert.equal(other.synth.spoken.length, 0);
  assert.equal(other.it.speaking, false);
});

// ── Phase 3D: a voice for each language ────────────────────────────────────
const voice = (name, lang, extra = {}) => ({
  name,
  lang,
  localService: true,
  default: false,
  ...extra,
});
const zira = voice("Zira", "en-US", { default: true });
const heera = voice("Heera", "en-IN");
const swara = voice("Swara", "hi-IN");
const heami = voice("Heami", "ko-KR");
const huihui = voice("Huihui", "zh-CN");

test("the script of a text says which language's voice it needs", () => {
  assert.equal(speak.scriptOf("It is three o’clock."), "latin");
  assert.equal(speak.scriptOf("अभी तीन बजे हैं।"), "hi");
  assert.equal(speak.scriptOf("지금은 세 시입니다."), "ko");
  assert.equal(speak.scriptOf("现在是三点钟。"), "zh");
  assert.equal(speak.scriptOf("いま三時です。"), "ja");
  // Hinglish written in Latin letters stays Latin: it uses an English voice.
  assert.equal(speak.scriptOf("Abhi teen baje hain"), "latin");
  // Mostly Devanagari, with a product name in Latin letters.
  assert.equal(speak.scriptOf("अभी Chrome में खोलता हूँ"), "hi");
  assert.equal(speak.scriptOf("123 !!"), "latin");
  assert.equal(speak.scriptOf(""), "latin");
  assert.equal(speak.scriptOf(undefined), "latin");
});

test("Hindi text needs a local Hindi voice and is never said with another", () => {
  const text = "अभी तीन बजे हैं।";
  assert.equal(speak.voiceFor([zira, heera, swara], { text }), swara);
  // The person's own choice is kept only when it can read the text.
  assert.equal(speak.voiceFor([zira, swara], { text, name: "Zira" }), swara);
  assert.equal(speak.voiceFor([zira, swara], { text, name: "Swara" }), swara);
  // No Hindi voice: nothing is spoken, not even with the default voice.
  assert.equal(speak.voiceFor([zira, heera, heami], { text }), null);
  assert.equal(speak.voiceFor([], { text }), null);
  // A voice that is not local is never used.
  assert.equal(
    speak.voiceFor([voice("Cloud", "hi-IN", { localService: false })], {
      text,
    }),
    null,
  );
});

test("Korean and Chinese text use their own voices or stay silent", () => {
  assert.equal(speak.voiceFor([zira, heami], { text: "안녕하세요." }), heami);
  assert.equal(speak.voiceFor([zira, huihui], { text: "你好。" }), huihui);
  assert.equal(speak.voiceFor([zira], { text: "안녕하세요." }), null);
  assert.equal(speak.voiceFor([zira, heami], { text: "你好。" }), null);
});

test("Latin text uses the chosen voice, else en-IN for Hindi or automatic, else English", () => {
  const text = "Opening the calculator.";
  const all = [heami, zira, heera, swara];
  assert.equal(
    speak.voiceFor(all, { text, name: "Zira", setting: "hi" }),
    zira,
  );
  assert.equal(speak.voiceFor(all, { text, setting: "hi" }), heera);
  assert.equal(speak.voiceFor(all, { text, setting: "auto" }), heera);
  assert.equal(speak.voiceFor(all, { text, setting: "en" }), zira);
  // A Korean interface still says English words with an English voice.
  assert.equal(
    speak.voiceFor(all, { text, setting: "en", lang: "ko-KR" }),
    zira,
  );
  // Hinglish in Latin letters is read by an English voice, not a Hindi one.
  assert.equal(
    speak.voiceFor(all, { text: "Abhi teen baje hain.", setting: "hi" }),
    heera,
  );
  // Only Korean and Hindi voices are left: English is not said with them.
  assert.equal(speak.voiceFor([heami, swara], { text }), null);
  // The interface language picks its own voice for its own words.
  const helena = voice("Helena", "es-ES");
  assert.equal(
    speak.voiceFor([zira, helena], {
      text: "Abriendo la calculadora.",
      lang: "es-ES",
      setting: "es",
    }),
    helena,
  );
});

test("a reply is said sentence by sentence, each with the voice for its script", () => {
  const { synth, made, it } = speaker([zira, swara]);
  assert.equal(
    it.say({ id: 7, text: "Opening Chrome now. अभी तीन बजे हैं। Done." }),
    true,
  );
  assert.deepEqual(
    synth.spoken.map((u) => [u.text, u.voice.name, u.lang]),
    [
      ["Opening Chrome now.", "Zira", "en-US"],
      ["अभी तीन बजे हैं।", "Swara", "hi-IN"],
      ["Done.", "Zira", "en-US"],
    ],
  );
  assert.deepEqual(it.skipped, []);
  made[0].onstart();
  made[2].onend();
  assert.equal(it.speaking, false);
});

test("a sentence with no matching voice is skipped and named, never said with the wrong voice", () => {
  const { synth, reports, made, it } = speaker([zira]);
  assert.equal(
    it.say({ id: 8, text: "Opening Chrome now. अभी तीन बजे हैं। Done." }),
    true,
  );
  assert.deepEqual(
    synth.spoken.map((u) => u.text),
    ["Opening Chrome now.", "Done."],
  );
  assert.deepEqual(it.skipped, ["hi"]);
  made[0].onstart();
  made[1].onend();
  assert.deepEqual(reports, [
    [8, "started"],
    [8, "ended"],
  ]);
  // A whole Hindi reply with no Hindi voice: nothing is queued at all.
  const none = speaker([zira]);
  assert.equal(none.it.say({ id: 9, text: "अभी तीन बजे हैं।" }), false);
  assert.deepEqual(none.synth.spoken, []);
  assert.deepEqual(none.it.skipped, ["hi"]);
  assert.equal(none.it.speaking, false);
});

test("which languages have no voice on this computer", () => {
  assert.deepEqual(speak.missingVoices([zira, heera], ["hi", "en"]), ["hi"]);
  assert.deepEqual(speak.missingVoices([zira, swara], ["hi", "en"]), []);
  assert.deepEqual(speak.missingVoices([], ["en", "ko"]), ["en", "ko"]);
  assert.deepEqual(
    speak.missingVoices(
      [voice("Cloud", "hi-IN", { localService: false })],
      ["hi"],
    ),
    ["hi"],
  );
});

test("Arabic, Cyrillic and Tamil text need a voice of their own script", () => {
  const arabic = "الساعة الثالثة الآن.";
  const russian = "Сейчас три часа.";
  const tamil = "இப்போது மணி மூன்று.";
  assert.equal(speak.scriptOf(arabic), "arabic");
  assert.equal(speak.scriptOf(russian), "cyrillic");
  assert.equal(speak.scriptOf(tamil), "tamil");
  const hoda = voice("Hoda", "ar-EG");
  const irina = voice("Irina", "ru-RU");
  const valluvar = voice("Valluvar", "ta-IN");
  // Never the English voice, nor the chosen one when it can't read them.
  for (const text of [arabic, russian, tamil]) {
    assert.equal(speak.voiceFor([zira, heera], { text }), null);
    assert.equal(speak.voiceFor([zira, swara], { text, name: "Swara" }), null);
  }
  assert.equal(speak.voiceFor([zira, hoda], { text: arabic }), hoda);
  assert.equal(speak.voiceFor([zira, irina], { text: russian }), irina);
  assert.equal(speak.voiceFor([zira, valluvar], { text: tamil }), valluvar);
  // A Russian voice doesn't read Arabic.
  assert.equal(speak.voiceFor([irina], { text: arabic }), null);
  // A script with no table entry is left unsaid.
  assert.equal(speak.scriptOf("ᏣᎳᎩ ᎦᏬᏂᎯᏍᏗ"), "other");
  assert.equal(
    speak.voiceFor([zira, hoda, irina], { text: "ᏣᎳᎩ ᎦᏬᏂᎯᏍᏗ" }),
    null,
  );
});

test("a chosen voice for another script doesn't read Latin text", () => {
  const text = "Opening the calculator.";
  assert.equal(speak.voiceFor([zira, swara], { text, name: "Swara" }), zira);
  const irina = voice("Irina", "ru-RU");
  assert.equal(speak.voiceFor([zira, irina], { text, name: "Irina" }), zira);
  // An Arabic interface still says English words with an English voice.
  const hoda = voice("Hoda", "ar-EG");
  assert.equal(
    speak.voiceFor([zira, hoda], { text, setting: "en", lang: "ar" }),
    zira,
  );
});

test("an Arabic sentence with no Arabic voice is skipped, never read in English", () => {
  const { synth, it } = speaker([zira]);
  it.say({ id: 11, text: "Done. الساعة الثالثة الآن." });
  assert.deepEqual(
    synth.spoken.map((u) => u.text),
    ["Done."],
  );
  assert.deepEqual(it.skipped, ["arabic"]);
});
