// Meeting help, the part that only thinks (app/meeting.js). Made-up sound and
// words only: no microphone, no call, no Whisper and no Claude.
const test = require("node:test");
const assert = require("node:assert/strict");
const {
  Hearing,
  Limiter,
  Forgotten,
  Pieces,
  context,
  noteParts,
  answerParts,
  placeMeeting,
  keptPlace,
  microphoneUsed,
  questionFrom,
  real,
  same,
  echo,
  under,
  cleaned,
} = require("../app/meeting");
const { transcribe } = require("../app/local-services");
const { wave } = require("../app/speech");

const minute = 60000;
// 20 ms of sound with this loudness (RMS).
const block = (rms) => {
  const data = Buffer.alloc(640);
  for (let i = 0; i < 320; i++) data.writeInt16LE(i % 2 ? rms : -rms, i * 2);
  return data;
};
// A voice: loud, with a short dip five times a second, as syllables have. Steady
// sound for 10 seconds is noise.
const voice = (rms, at) => block(at % 200 >= 160 ? Math.min(rms, 20) : rms);
// A listening meeting with a clock. play({ call, mic }, ms) gives both streams.
function meeting(options = {}) {
  const heard = [];
  const early = [];
  const it = {
    now: 1_000_000,
    heard,
    early,
    said: { call: [], mic: [] },
  };
  it.hearing = new Hearing({
    now: it.now,
    onWords: (piece) => heard.push(piece),
    onEarly: () => early.push(it.now),
    ...options,
  });
  // Whisper, at once: the next words of that stream. Off with `slow`.
  it.read = () => {
    for (let job; (job = it.hearing.job());)
      it.hearing.said(job, it.said[job.who][0] ?? "", it.now);
  };
  it.play = ({ call = 0, mic = 0 }, ms) => {
    for (let at = 0; at < ms; at += 20) {
      it.now += 20;
      it.hearing.push("call", voice(call, at), it.now);
      it.hearing.push("mic", voice(mic, at), it.now);
      if (!it.slow) it.read();
    }
  };
  // One sentence of a stream, then quiet for long enough to end it.
  it.say = (who, text, { ms = 2000, rms = 2000, quiet = 1400 } = {}) => {
    it.said[who] = [text];
    it.play({ [who]: rms }, ms);
    it.play({}, quiet);
  };
  return it;
}

const sets = [
  // Written with the rule: every question is found and no small talk passes.
  [
    0,
    0,
    [
      "Okay so before we move on, how many players can join one server?",
      "Can somebody explain what a data store is and how often we are allowed to save?",
      "Why did the bookings drop in November?",
      "Tell me about your experience with the new menu.",
      "Walk us through the plan for next week.",
      "Thanks for that. And what happens if the payment fails?",
      "I'm wondering how other hotels handle late check-outs.",
      "Can you see any problem with this plan?",
      "Okay, first topic. Why are our reviews lower than last year?",
      "Can you tell me what the guest actually complained about?",
      "If we raise the price, how many guests would we lose?",
      "Explain the difference between gross and net profit.",
      "Alex, can you explain why the bill was so high this month?",
      "What's the plan for Diwali week?",
      "I want to know how much we spent on ads.",
      "Which plan did you pick in the end?",
      "Could you tell me your biggest weakness as a team?",
      "Please describe the check-in process.",
    ],
    [
      "Can you hear me?",
      "How are you?",
      "Can everyone see my screen?",
      "Any questions?",
      "Does that make sense?",
      "Shall we start?",
      "So we ship on Friday, right?",
      "When a player leaves, the coins are lost.",
      "Could you mute please, there is some noise?",
      "Hello?",
      "How's it going?",
      "Who just joined?",
      "Is my audio okay now?",
      "Good morning everyone, can you hear me now?",
      "Let me share my screen, can you see it?",
      "Give me a second.",
      "Do you want me to share my screen?",
      "Sorry, could you repeat the question?",
      "Where were we?",
      "Isn’t that funny?",
    ],
  ],
  // The five sets of the plan, all made up. The last two were written after the rule
  // and never tuned on. Small talk that passes costs a request and shows nothing.
  ...require("./fixtures/meeting-sentences.json").map((each) => [
    each.missed,
    each.wrong,
    each.questions,
    each.smallTalk,
  ]),
];
test("the question rule finds questions and leaves small talk", () => {
  for (const [missed, wrong, yes, no] of sets) {
    const lost = yes.filter((text) => !questionFrom(text));
    const extra = no.filter((text) => questionFrom(text));
    assert.ok(lost.length <= missed, "missed: " + lost.join(" | "));
    assert.ok(extra.length <= wrong, "wrong: " + extra.join(" | "));
  }
  assert.equal(real("the rooms are clean now"), false);
});

test("a question that Whisper cut in two sentences goes whole", () => {
  assert.equal(
    questionFrom(
      "Thank you. How do other small hotels? Handle guests who arrive early in the morning.",
    ),
    "How do other small hotels? Handle guests who arrive early in the morning.",
  );
  const long = "Why is it so? " + "word ".repeat(80);
  assert.equal(questionFrom(long).split(" ").length, 60);
});

test("the last question mark stays with marks, and brackets go", async () => {
  const say = (text) =>
    transcribe(
      wave(block(1000), 16000),
      async () => ({ ok: true, json: async () => ({ text }) }),
      new AbortController().signal,
      (words) => words,
      undefined,
      { marks: true },
    ).then(cleaned);
  assert.equal(
    await say(" [BLANK_AUDIO] What does it cost? (coughs)\n"),
    "What does it cost?",
  );
  assert.ok(questionFrom(await say(" Why is the report late?")));
  assert.equal(await say(" Thank you."), "");
});

test("a pause for thinking stays one piece, a longer one makes two", () => {
  const cut = (pause) => {
    const done = [];
    let now = 0;
    const ear = new Pieces({ least: 100, done: (piece) => done.push(piece) });
    const play = (rms, ms) => {
      for (let at = 0; at < ms; at += 20) ear.push(block(rms), (now += 20));
    };
    play(0, 400);
    play(2000, 1000);
    play(0, pause);
    play(2000, 1000);
    play(0, 1400);
    return done;
  };
  assert.equal(cut(900).length, 1);
  assert.equal(cut(1300).length, 2);
  // The sound before the first loud block is kept too.
  assert.ok(cut(900)[0].audio.length > 640 * 145);
});

test("pieces: 12 seconds at most, a click is none, noise and a quiet call are fine", () => {
  const run = (least, list) => {
    const done = [];
    let now = 0;
    const ear = new Pieces({ least, done: (piece) => done.push(piece) });
    for (const [rms, ms, noise = false] of list)
      for (let at = 0; at < ms; at += 20)
        ear.push(noise ? block(rms) : voice(rms, at), (now += 20));
    return done;
  };
  const long = run(100, [
    [2000, 11000],
    [5, 100],
    [2000, 6000],
    [0, 1400],
  ]);
  assert.deepEqual(
    long.map((piece) => piece.more),
    [true, false],
  );
  assert.ok(long[0].to >= 11000 && long[0].to <= 11100, "at the quiet block");
  // Nothing is lost between them.
  assert.equal(long[1].from - long[0].to, 20);
  assert.equal(
    run(100, [
      [2000, 300],
      [0, 2000],
    ]).length,
    0,
  );
  for (const noise of [450, 900]) {
    const all = run(100, [
      [noise, 6000, true],
      [6000, 2000],
      [noise, 3000, true],
    ]);
    // What was said ended 1.2 s after its last word, in spite of the noise.
    const said = all.at(-1);
    assert.ok(said.from > 5500 && said.to < 9300, "noise " + noise);
  }
  assert.equal(
    run(100, [
      [10, 500],
      [130, 1500],
      [10, 1400],
    ]).length,
    1,
  );
  assert.equal(
    run(380, [
      [130, 1500],
      [10, 1400],
    ]).length,
    0,
  );
});

test("the first look is used at the end: one run of Whisper, no waiting", () => {
  const it = meeting();
  it.slow = true;
  it.said.call = ["What does the second room cost us?"];
  it.play({ call: 2000 }, 2000);
  it.play({}, 700);
  assert.equal(it.hearing.todo.length, 1);
  it.read();
  assert.equal(it.early.length, 1, "the sign-in check starts now");
  assert.equal(it.heard.length, 0, "the person may go on talking");
  it.play({}, 700);
  assert.equal(it.hearing.job(), null, "not read twice");
  assert.equal(it.heard.length, 1);
  assert.equal(it.heard[0].question, "What does the second room cost us?");
  assert.equal(it.heard[0].who, "them");
});

test("a look at words that went on is thrown away, also while Whisper reads it", () => {
  const it = meeting();
  it.slow = true;
  it.play({ call: 2000 }, 1000);
  it.play({}, 700);
  const job = it.hearing.job();
  it.play({ call: 2000 }, 1000);
  it.play({}, 1400);
  assert.equal(it.hearing.job(), null, "one at a time");
  it.hearing.said(job, "Why did we lose?", it.now);
  assert.equal(it.heard.length, 0);
  it.said.call = ["Why did we lose three bookings last week?"];
  it.read();
  assert.deepEqual(
    it.heard.map((piece) => piece.question),
    ["Why did we lose three bookings last week?"],
  );
});

test("the call in the microphone never reaches Whisper, own words do", () => {
  const it = meeting();
  it.said = { call: ["We sold forty rooms."], mic: ["That is good news."] };
  it.play({ call: 2000, mic: 600 }, 3000);
  it.play({}, 1400);
  it.play({ mic: 2000 }, 2000);
  it.play({}, 1400);
  assert.deepEqual(
    it.heard.map((piece) => [piece.who, piece.text]),
    [
      ["them", "We sold forty rooms."],
      ["you", "That is good news."],
    ],
  );
  // Also when a stream opens again in between.
  it.hearing.lost("mic", it.now);
  it.play({ call: 2000, mic: 600 }, 3000);
  it.play({}, 1400);
  assert.equal(it.heard.filter((piece) => piece.who === "you").length, 1);
  const spoke = new Set([50, 51]);
  assert.equal(under({ loud: [1100, 1120] }, spoke), true);
  assert.equal(under({ loud: [1100, 9000, 9020] }, spoke), false);
});

test("streams that start 2 seconds apart are one clock: echo is dropped, own words stay", () => {
  const it = meeting();
  it.said = { call: ["We sold forty rooms."], mic: ["That is good news."] };
  // Only the call is there at first: 2 seconds of silence from it.
  for (let at = 0; at < 2000; at += 20)
    it.hearing.push("call", block(0), (it.now += 20));
  it.play({ call: 2000, mic: 600 }, 3000);
  it.play({}, 1400);
  assert.deepEqual(
    it.heard.map((piece) => piece.who),
    ["them"],
  );
  it.play({ mic: 2000 }, 2000);
  it.play({}, 1400);
  assert.deepEqual(
    it.heard.map((piece) => piece.who),
    ["them", "you"],
  );
});

test("the second net: a microphone piece with the call's own words", () => {
  const call = [
    { text: "So how many players can join one server?", from: 900, to: 3200 },
  ];
  const mic = (text, from, to) => echo({ text, from, to }, call);
  assert.equal(mic("how many players can join", 1000, 3000), true);
  assert.equal(mic("I think about fifty", 4000, 5000), false);
  assert.equal(mic("how many players can join", 9000, 9900), false);
});

test("one room until the call speaks, and again after 5 minutes without it", () => {
  const it = meeting();
  const ask = "Why are the reviews lower than last year?";
  it.say("mic", ask);
  assert.deepEqual([it.heard[0].who, it.heard[0].question], ["room", ask]);
  it.say("call", "Good morning to all of you.");
  it.say("mic", ask);
  assert.deepEqual([it.heard[2].who, it.heard[2].question], ["you", ""]);
  it.now += 5 * minute;
  it.say("mic", ask);
  assert.equal(it.heard[3].who, "room");
});

test("the call goes first, and old microphone words are dropped when Whisper is behind", () => {
  const it = meeting();
  it.slow = true;
  it.play({ mic: 2000 }, 2000);
  it.play({}, 1400);
  it.play({ call: 2000 }, 2000);
  it.play({}, 1400);
  assert.equal(it.hearing.job().who, "call");
  for (let i = 0; i < 6; i++) {
    it.play({ mic: 2000 }, 3000);
    it.play({}, 1400);
  }
  const length = it.hearing.todo.reduce(
    (sum, one) => sum + one.audio.length,
    0,
  );
  assert.ok(length / 32000 <= 10);
  assert.ok(it.hearing.todo.length >= 2);
});

test("a long breath at the microphone is kept, and “Answer this” is never the one that goes", () => {
  const it = meeting();
  // 30 s with short pauses only: cut at 12 s, so each piece is longer than 10.
  it.said.mic = ["We could open earlier in the spring."];
  for (let n = 0; n < 10; n++) {
    it.play({ mic: 2000 }, 2200);
    it.play({}, 800);
  }
  it.play({}, 1400);
  const [first, last] = [it.heard[0], it.heard.at(-1)];
  assert.ok(it.heard.length >= 3);
  assert.ok(last.to - first.from > 27000, "from the first word to the last");
  const one = meeting();
  one.slow = true;
  one.play({ mic: 2000 }, 11000);
  assert.equal(one.hearing.answerThis(one.now), true);
  one.play({}, 200);
  one.play({ mic: 2000 }, 8000);
  one.play({}, 1400);
  one.said.mic = ["What should we do about the budget?"];
  one.read();
  assert.equal(one.heard[0].asked, true);
});

test("“Answer this” over a sound without words says so", () => {
  let nothing = 0;
  const it = meeting({ onNothing: () => nothing++ });
  it.play({ call: 2000 }, 600);
  assert.equal(it.hearing.answerThis(it.now), true);
  it.read();
  assert.deepEqual([it.heard.length, nothing], [0, 1]);
});

test("a main process that stands still for 2 seconds cuts no question", () => {
  for (const [ms, pieces] of [
    [2000, 1],
    [3200, 2],
  ]) {
    const it = meeting();
    it.said.call = ["How do other small hotels handle early guests?"];
    it.play({ call: 2000 }, 1000);
    it.now += ms;
    it.play({ call: 2000 }, 1000);
    it.play({}, 1400);
    assert.equal(it.heard.length, pieces, ms + " ms");
  }
});

test("a question over the cut at 12 seconds is put together", () => {
  const it = meeting();
  it.slow = true;
  it.play({ call: 2000 }, 11000);
  it.play({}, 60);
  it.play({ call: 2000 }, 3000);
  it.play({}, 1400);
  for (const text of [
    "We have three rooms free on Friday. So what would you...",
    "do if ten guests came at the same time?",
  ])
    it.hearing.said(it.hearing.job(), text, it.now);
  assert.deepEqual(
    it.heard.map((piece) => piece.question),
    ["", "So what would you do if ten guests came at the same time?"],
  );
});

test("“Answer this”: the open piece, one Whisper still has, or the last words", () => {
  const it = meeting();
  assert.equal(it.hearing.answerThis(it.now), false, "nothing was heard");
  it.said.call = ["And the cost of all that"];
  it.play({ call: 2000 }, 2000);
  assert.equal(it.hearing.answerThis(it.now), true);
  it.read();
  assert.deepEqual(
    [it.heard[0].question, it.heard[0].asked],
    ["And the cost of all that", true],
  );
  // The same words once more, now without any sound.
  assert.equal(it.hearing.answerThis(it.now), true);
  assert.equal(it.heard[1].asked, true);
  assert.equal(it.hearing.heard.length, 1, "remembered once");
  // Waiting for Whisper.
  it.slow = true;
  it.play({ call: 2000 }, 2000);
  it.play({}, 1400);
  assert.equal(it.hearing.answerThis(it.now), true);
  assert.equal(it.heard.length, 2);
  it.said.call = ["The other thing"];
  it.read();
  assert.deepEqual(
    [it.heard[2].text, it.heard[2].asked],
    ["The other thing", true],
  );
  // The person's own words in a call are nothing to ask about.
  it.slow = false;
  it.said.mic = ["I will look at it"];
  it.play({ mic: 2000 }, 2000);
  assert.equal(it.hearing.answerThis(it.now), true);
  assert.equal(it.heard.at(-1).who, "them");
});

test("the end drops sound, jobs and words in the same tick, and refuses more", () => {
  for (const notes of [false, true]) {
    const it = meeting({ notes });
    it.say("call", "We sold forty rooms.");
    it.slow = true;
    it.play({ call: 2000, mic: 2000 }, 2000);
    it.play({}, 1400);
    it.play({ call: 2000 }, 1000);
    const job = it.hearing.job();
    const kept = it.hearing.stop();
    assert.deepEqual(
      kept.map((piece) => piece.text),
      notes ? ["We sold forty rooms."] : [],
    );
    const { hearing } = it;
    assert.deepEqual([hearing.heard, hearing.todo], [[], []]);
    assert.equal(hearing.running, null);
    for (const ear of Object.values(hearing.ears))
      assert.equal(ear.parts.length + ear.recent.length, 0);
    assert.equal(hearing.push("call", block(2000), it.now), false);
    hearing.said(job, "Late words nobody asked for.", it.now);
    assert.equal(it.heard.length, 1);
    assert.equal(hearing.job(), null);
    assert.equal(hearing.answerThis(it.now), false);
    assert.deepEqual(hearing.stop(), []);
  }
  // Also when what was heard makes somebody stop it, in the middle of a block.
  const it = meeting({ onWords: () => it.hearing.stop() });
  it.say("call", "We sold forty rooms.");
  assert.equal(it.hearing.off, true);
  assert.deepEqual(it.hearing.heard, []);
});

test("sound of another size, name or kind is refused", () => {
  const { hearing, now } = meeting();
  for (const [who, sound] of [
    ["call", Buffer.alloc(638)],
    ["call", Buffer.alloc(6400)],
    ["call", new Uint8Array(640)],
    ["call", "x".repeat(640)],
    ["other", block(1)],
    ["constructor", block(1)],
  ])
    assert.equal(hearing.push(who, sound, now), false);
  assert.equal(hearing.push("call", block(1), now), true);
});

test("words are forgotten after 2 minutes, and kept with notes on", () => {
  for (const notes of [false, true]) {
    const it = meeting({ notes });
    it.say("call", "We sold forty rooms.");
    it.now += 2 * minute;
    it.play({}, 40);
    assert.equal(it.hearing.heard.length, notes ? 1 : 0);
    assert.equal(it.hearing.before.call, undefined);
  }
});

test("the strip: a level, and 60 seconds with only the microphone", () => {
  const it = meeting();
  it.play({ mic: 2000 }, 200);
  assert.equal(it.hearing.level(it.now), 0.5);
  assert.equal(it.hearing.level(it.now + 1000), 0);
  it.now += 55000;
  it.say("mic", "Can they hear us at all?");
  assert.equal(it.hearing.onlyMic(it.now), false);
  it.play({}, 5000);
  assert.equal(it.hearing.onlyMic(it.now), true);
  assert.equal(it.hearing.talking(it.now), false);
  it.play({ call: 2000 }, 200);
  assert.equal(it.hearing.onlyMic(it.now), false);
  assert.equal(it.hearing.talking(it.now), true);
});

test("others who only listen while the person presents are no trouble, until the sound opens again", () => {
  const it = meeting();
  it.say("call", "Okay, great.");
  const present = () => {
    for (let n = 0; n < 4; n++) {
      it.now += 28000;
      it.say("mic", "And this is the plan for the spring.");
    }
  };
  present();
  assert.equal(it.hearing.onlyMic(it.now), false);
  it.hearing.lost("call", it.now);
  assert.equal(it.hearing.onlyMic(it.now), false);
  present();
  assert.equal(it.hearing.onlyMic(it.now), true);
});

const line = (who, text, from) => ({ who, text, from, to: from + 1000 });
test("context: 90 seconds and 1,500 characters in whole pieces, nothing private", () => {
  const at = 500000;
  const question = "What does the second room cost us?";
  const piece = {
    ...line("them", "It is for Friday. " + question, at),
    question,
    asked: false,
  };
  const ask = (heard, more) =>
    context({ heard: [...heard, piece], piece, ...more });
  assert.deepEqual(
    ask([
      line("them", "Too old to matter.", at - 92000),
      line("you", "We have forty rooms.", at - 5000),
    ]),
    {
      input: {
        question,
        heard: [
          { who: "you", text: "We have forty rooms." },
          { who: "them", text: "It is for Friday." },
        ],
      },
    },
  );
  const long = ask(
    [1, 2, 3, 4].map((n) => line("them", n + "a ".repeat(249), at - 9000 + n)),
  ).input.heard;
  assert.ok(long.reduce((sum, one) => sum + one.text.length, 0) <= 1500);
  assert.deepEqual(
    long.map((one) => one.text[0]),
    ["3", "4", "I"],
  );
  // A key, a phone number, and a card number said in two pieces.
  const clean = ask([
    line("them", "The key is sk-abc123def456ghi789jkl0", at - 5000),
    line("you", "Call me at 98300 12345", at - 4000),
    line("them", "My card is 4111 11", at - 3000),
    line("you", "Yes.", at - 2500),
    line("them", "11 2222 for you", at - 2000),
  ]).input.heard;
  assert.deepEqual(
    clean.map((one) => one.text),
    ["Yes.", "It is for Friday."],
  );
  // Two digits at a time, with a pause after each (also for the notes).
  const pairs = [
    "My number is",
    "98",
    "45",
    "23",
    "67",
    "10",
    "Thank you.",
  ].map((text, n) => line("them", text, at - 9000 + n * 1200));
  pairs.splice(3, 0, line("you", "Yes.", at - 5000));
  const left = ["Yes.", "Thank you."];
  assert.deepEqual(
    ask(pairs).input.heard.map((one) => one.text),
    [...left, "It is for Friday."],
  );
  assert.deepEqual(
    noteParts(pairs)[0].heard.map((one) => one.text),
    left,
  );
  const secret = "Is my number 98300 12345 on the list?";
  assert.deepEqual(
    context({
      heard: [],
      piece: { ...line("them", secret, at), question: secret },
    }),
    { private: true },
  );
  const own = ask([], {
    topic: " The hotel’s bookings " + "and more ".repeat(50),
    about: "I run the front desk",
    notes: ["Likes short answers"],
  }).input;
  assert.equal(own.topic.length, 300);
  assert.equal(own.about, "I run the front desk");
  assert.deepEqual(own.notes, ["Likes short answers"]);
  assert.equal(ask([], { topic: "password: hunter22" }).input.topic, undefined);
});

test("notes: 155,000 characters are 4 requests, private pieces stay here", () => {
  const heard = Array.from({ length: 775 }, (_, at) =>
    line("them", "word ".repeat(40), at * 5000),
  );
  heard.splice(5, 0, line("you", "Call me at 98300 12345", 21000));
  const parts = noteParts(heard);
  assert.equal(parts.length, 4);
  assert.deepEqual(
    parts.map(({ part, parts: all }) => [part, all]),
    [1, 2, 3, 4].map((part) => [part, 4]),
  );
  assert.equal(parts.flatMap((part) => part.heard).length, 775);
  assert.ok(!JSON.stringify(parts).includes("98300"));
  assert.deepEqual(noteParts([]), []);
});

test("an answer is one line to say and its points", () => {
  assert.deepEqual(
    answerParts("Most keep the bags.\nAsk before\nHalf a night"),
    {
      say: "Most keep the bags.",
      points: ["Ask before", "Half a night"],
    },
  );
});

test("limits: one at a time, 5 seconds apart, the newest waits 20, 40 an hour", () => {
  const limiter = new Limiter();
  const piece = (question, asked = false) => ({ question, asked });
  let now = 1000;
  const ask = (text) => limiter.add(piece(text), now);
  assert.equal(limiter.next(now), null);
  assert.equal(ask("What does the first room cost?"), true);
  assert.ok(limiter.next(now));
  // One is running: the newest of two waits, also past the 5 seconds.
  ask("Who will call the guests about it?");
  ask("When does the summer season start?");
  assert.equal(limiter.next((now += 6000)), null);
  limiter.done();
  assert.equal(
    limiter.next(now).question,
    "When does the summer season start?",
  );
  limiter.done();
  // Not twice within 10 minutes, unless the person clicked.
  assert.equal(ask("When does the summer season start?"), false);
  assert.equal(
    limiter.add(piece("When does the summer season start?", true), now),
    true,
  );
  assert.equal(limiter.next(now + 4999), null, "5 seconds apart");
  // A click waits for the request before it, and nothing heard takes its place.
  assert.equal(ask("Who will call the guests on Sunday?"), false);
  assert.equal(limiter.next(now + 45001), null, "too old to be of use");
  assert.equal(limiter.waiting, false);
  ask("Who will call the guests on Sunday?");
  assert.equal(limiter.next(now + 20001), null);
  assert.equal(limiter.waiting, false);
  // Without an answer it can be asked again when somebody repeats it.
  ask("Who will call the guests on Sunday?");
  assert.ok(limiter.next((now += 6000)));
  assert.equal(ask("Who will call the guests on Sunday?"), false);
  limiter.done(false);
  assert.equal(ask("Who will call the guests on Sunday?"), true);
  limiter.drop();
  now += 11 * minute;
  limiter.next(now);
  assert.ok(
    limiter.asked.every((one) => one.question === ""),
    "their words are gone after 10 minutes",
  );
  assert.equal(ask("When does the summer season start?"), true);
  assert.ok(limiter.next(now));
  limiter.done();
  for (let i = 0; i < 36; i++) {
    now += 6000;
    limiter.add(piece("Number " + i, true), now);
    assert.ok(limiter.next(now), "number " + i);
    limiter.done();
  }
  assert.equal(limiter.full(now), true);
  now += 6000;
  ask("Is one more all right for today?");
  assert.equal(limiter.next(now), null);
  // Another meeting doesn't start the count again, and keeps no question.
  limiter.clear();
  assert.equal(limiter.waiting, false);
  assert.ok(limiter.asked.every((one) => one.question === ""));
  assert.equal(limiter.full(now), true);
  now += 60 * minute;
  assert.equal(limiter.full(now), false);
  assert.ok(
    same("How many can join one server?", "how many can join a server"),
  );
});

// Displays in DIP. A rectangle belongs to the one its middle is nearest to.
const display = (x, y, width, height) => ({
  bounds: { x, y, width, height },
  workArea: { x, y, width, height: height - 48 },
});
const screenOf = (...all) => ({
  getPrimaryDisplay: () => all[0],
  getDisplayMatching: (rect) =>
    all.find(
      ({ bounds }) =>
        rect.x + rect.width / 2 >= bounds.x &&
        rect.x + rect.width / 2 < bounds.x + bounds.width,
    ) ?? all[0],
});
test("the window hangs left of the open bar, or where there is room", () => {
  const main = display(0, 0, 1536, 864);
  const screen = screenOf(main);
  const place = (bar, more) =>
    placeMeeting(screen, { bar, height: 200, ...more });
  const bar = { x: 648, y: 7, width: 240, height: 42 };
  assert.deepEqual(place(bar), {
    x: 200,
    y: 7,
    width: 360,
    height: 200,
    up: false,
  });
  // The orb and the open bar have the same middle.
  assert.equal(place({ x: 747, y: 7, width: 42, height: 42 }).x, 200);
  assert.equal(place({ ...bar, x: 10 }).x, 130 + 200 + 8);
  // However wide the bar gets, it doesn't reach the strip.
  for (let width = 42; width <= 400; width++)
    assert.ok(place(bar).x + 360 <= 768 - width / 2);
  const low = place({ ...bar, y: 816 - 7 - 42 });
  assert.deepEqual([low.y + low.height, low.up], [816 - 7, true]);
  // Its card open at the bottom edge: the strip stays beside the bar itself.
  assert.deepEqual(place({ ...bar, y: 816 - 7 - 300, height: 300 }), low);
  // Text at 200% and a small screen: no room on either side, so under the bar.
  const small = placeMeeting(screenOf(display(0, 0, 768, 432)), {
    bar: { x: 264, y: 7, width: 240, height: 42 },
    height: 900,
  });
  assert.deepEqual(small, { x: 204, y: 0, width: 360, height: 384, up: false });
  // And under its card when that is open.
  const under = placeMeeting(screenOf(display(0, 0, 768, 432)), {
    bar: { x: 208, y: 7, width: 352, height: 150 },
    height: 42,
  });
  assert.deepEqual([under.x, under.y], [204, 7 + 150 + 8]);
});

test("a dragged place is kept, on its own display, and clamped", () => {
  const main = display(0, 0, 1536, 864);
  const left = display(-1920, -200, 1920, 1080);
  const bar = { x: 648, y: 7, width: 240, height: 42 };
  const put = (screen, kept, height = 200) =>
    placeMeeting(screen, { bar, height, kept });
  const both = screenOf(main, left);
  assert.equal(put(both, { x: -1000, y: -190 }).x, -1000);
  assert.equal(put(both, { x: -1900, y: 700 }).up, true);
  assert.equal(put(screenOf(main), { x: -1000, y: -190 }).x, 200, "gone");
  assert.equal(put(both, { x: 1500, y: 20 }).x, 1536 - 360);
  for (const kept of [
    { x: 100, y: 60 },
    { x: 100, y: 700 },
  ]) {
    const place = put(both, kept);
    assert.deepEqual(keptPlace(place, place.up), kept);
  }
});

test("did you forget: 10 minutes without words, the call ended, 3 hours", () => {
  const start = 5_000_000;
  const quiet = new Forgotten(start);
  assert.equal(quiet.tick(start + 9.9 * minute), null);
  const asked = quiet.tick(start + 10 * minute);
  assert.deepEqual(asked, { ask: "quiet", until: start + 12 * minute });
  // Words are no answer.
  quiet.words("them", start + 11 * minute);
  assert.equal(quiet.tick(start + 11 * minute), asked);
  assert.deepEqual(quiet.tick(start + 12 * minute), { end: true });

  const call = new Forgotten(start);
  const at = (minutes) => start + minutes * minute;
  call.words("them", at(1));
  call.microphone(false, at(4));
  assert.equal(call.tick(at(5.5)), null, "no app ever used it");
  call.microphone(true, at(5.5));
  call.words("you", at(8));
  call.microphone(false, at(8));
  assert.equal(call.tick(at(8.9)), null);
  assert.equal(call.tick(at(9)).ask, "call");
  call.keep(at(9.5));
  assert.equal(call.tick(at(15)), null, "not twice for one call");

  // Muted: the call let go of the microphone while the others talk.
  const muted = new Forgotten(start);
  muted.microphone(true, at(1));
  for (let i = 2; i < 30; i++) {
    muted.microphone(false, at(i));
    muted.words("them", at(i));
    assert.equal(muted.tick(at(i + 0.9)), null);
  }
  muted.microphone(null, at(40));
  muted.words("you", at(40));
  assert.equal(muted.tick(at(42)), null, "unreadable is no signal");

  const long = new Forgotten(start);
  long.words("them", at(179));
  assert.deepEqual(long.tick(at(180)), { ask: "long", until: at(190) });
  long.keep(at(181));
  long.words("them", at(240));
  assert.equal(long.tick(at(240.9)), null);
  assert.equal(long.tick(at(241)).ask, "long", "then every hour");
});

test("who uses the microphone, from the registry's own words", () => {
  const root =
    "HKEY_CURRENT_USER\\Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\microphone";
  const own = "C:\\Apps\\Aether\\Aether.exe";
  const key = (name, stop) =>
    `\r\n${root}\\NonPackaged\\${name}\r\n    LastUsedTimeStop    REG_QWORD    0x${stop}\r\n`;
  const mine = key("C:#Apps#Aether#Aether.exe", "0");
  assert.equal(microphoneUsed(mine, own), false);
  assert.equal(microphoneUsed(mine + key("C:#Zoom#Zoom.exe", "0"), own), true);
  assert.equal(
    microphoneUsed(mine + key("C:#Zoom#Zoom.exe", "1dc3f0a"), own),
    false,
  );
  for (const text of ["", "ERROR: Access is denied.", undefined])
    assert.equal(microphoneUsed(text, own), null);
});
