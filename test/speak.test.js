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
  // Chromium reports the cancelled utterances afterwards.
  made[0].onerror();
  made[1].onend();
  assert.deepEqual(reports, [[1, "started"]]);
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
