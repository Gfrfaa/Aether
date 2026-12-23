// Meeting help (PRODUCT.md, MEET-1 to MEET-16): the part that only thinks. It
// opens nothing, sends nothing and keeps no clock of its own: every `now` is the
// main process's Date.now(), the same for both streams. The window, the sound
// and the requests are app/meeting-host.js.
//
// EXPORTS
//
// class Hearing({ notes = false, now, onWords, onEarly, onNothing })
//   Sound in, words and questions out. `notes`: whether the words are kept for
//   notes at the end (MEET-14); otherwise they are forgotten after 2 minutes.
//   onWords(piece)  One piece of speech became words. piece = { who, text, from,
//                   to, question, asked }. who: "them" (the call), "you" (the
//                   microphone) or "room" (the microphone, nobody in a call).
//                   question: "" or what to ask Claude. asked: the person clicked
//                   “Answer this” for it.
//   onEarly()       A question may be coming: check the sign-in and warm a spare.
//   onNothing()     “Answer this” said yes, and there were no words after all.
//   .push(who, block, now)  who "call" | "mic"; block: Buffer of exactly 640 bytes
//                   (20 ms, 16 kHz, 16 bit, one channel). False when refused.
//   .job()          The next sound for Whisper, or null: { audio, … }. Audio is a
//                   Buffer; wave(job.audio, 16000) from app/speech.js wraps it. One
//                   job at a time: null until said() or failed() gave it back.
//   .said(job, text, now)   What transcribe(…, undefined, { marks: true }) said.
//   .failed(job)    Whisper failed or was aborted. That piece is lost.
//   .lost(who, now) That stream ended or opens again: its open piece ends, and
//                   onlyMic() starts over.
//   .answerThis(now)  The click. True: onWords comes (at once or after Whisper)
//                   with asked: true. False: nothing was heard to ask about.
//   .talking(now)   Whether the call spoke in the last second (warm the spare).
//   .level(now)     0 to 1, for the strip.
//   .onlyMic(now)   60 s without sound from the call while the microphone has words,
//                   and no words from the call since its stream opened.
//   .oneRoom(now)   No words from the call for 5 minutes, or none yet.
//   .heard          The words in memory: [{ who, text, from, to }], oldest first.
//   .lastWords(who) When "call" or "mic" last had words, or null.
//   .stop()         The end, in this tick: all sound, jobs and words are dropped,
//                   later calls are refused. Returns the words when `notes` was on,
//                   otherwise [].
// context({ heard, piece, topic, about, notes })
//   What one question sends (MEET-6, MEET-7): { input } for
//   claude.request(input, { role: "meeting", signal }), or { private: true }.
//   heard: hearing.heard; piece: from onWords; about: string; notes: strings.
// noteParts(heard)  The words for notes, as inputs for claude.request(input,
//   { role: "meetingNotes", signal }): [{ heard, part, parts }]. [] when empty.
//   Each resolves { notes }. Put them one after another with a blank line.
// class Limiter()   MEET-10. .add(piece, now): false when the same was answered in
//   the last 10 minutes, or one that was clicked waits. .next(now): the piece to ask
//   now, or null; counts it. Call it often: it also forgets old questions.
//   .done(answered): that request ended; without an answer the same question may be
//   asked again. .full(now): 40 were asked this hour. .waiting: whether one waits.
//   .drop(): it doesn't. .clear(): the end of a meeting; it forgets the questions and
//   keeps the count, so use ONE Limiter for as long as Aether runs.
// answerParts(answer)  { say, points }: the first line and at most two more.
// placeMeeting(screen, { bar, height, kept })  { x, y, width, height, up } in DIP.
//   bar: the bar's bounds now, or another window to keep clear of. height: the whole window's. kept: meetingPlace, the
//   strip's { x, y }, or null. up: the strip is at the bottom of the window and the
//   cards stand above it.
// keptPlace(bounds, up)  { x, y } of the strip, to save as meetingPlace.
// class Forgotten(now)  MEET-13. .words(who, now) with "them" | "you" | "room";
//   .microphone(used, now) with true, false or null (unreadable), every 30 s;
//   .tick(now): null | { ask: "quiet" | "call" | "long", until } | { end: true };
//   .keep(now): “Keep listening”.
// microphoneUsed(text, own)  From `reg.exe query HKCU\Software\Microsoft\Windows\
//   CurrentVersion\CapabilityAccessManager\ConsentStore\microphone /s /v
//   LastUsedTimeStop`: whether another program than `own` (process.execPath) uses
//   the microphone now. null: unreadable.
// Also for tests: Pieces, questionFrom, real, echo, same, under, cleaned, words.
//
// CLAUDE (app/intelligence/claude-code.js)
//   new ClaudeCode({ spareRole: "meeting" }); .request(input, { role: "meeting" })
//   resolves { answer } ("" = nothing to show) and .request(input, { role:
//   "meetingNotes" }) resolves { notes }. The model, effort and time limits (20 s
//   and 5 minutes) are set there; the caller passes only a signal. .warm() needs
//   no tier.
const { withoutKeys } = require("./chat-secrets");
const { looksPrivate } = require("./lookup");
const { meetingLimits } = require("./roles");
const { compact } = require("./bar-bounds");

const second = 1000;
const minute = 60 * second;

// ---- words ----
const words = (text) =>
  text
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[^\p{L}\p{N}' ]+/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
// Whisper names sounds in brackets. The question mark stays: transcribe() alone
// would cut it.
const cleaned = (text) =>
  text
    .replace(/\[[^\]]*\]|\([^()]*\)|\*[^*]*\*|♪[^♪]*|>>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const sentences = (text) => text.split(/(?<=[.?!])\s+/);
const newest = (text) =>
  text
    .split(" ")
    .slice(-meetingLimits.questionWords)
    .join(" ")
    .slice(-meetingLimits.question);

// ---- the question rule ----
const filler =
  /^(?:(?:so|okay|ok|and|but|well|now|um|uh|right|then|also|alright|yeah|yes|hey|sorry|i mean|just|before we move on|quick question)[,.]?\s+)+/i;
const asks =
  /^(?:please\s+)?(?:(?:can|could|would) (?:you|somebody|someone|anybody|anyone)\s+(?:please\s+)?)?(?:tell (?:me|us)|explain|walk (?:me|us) through|describe|remind (?:me|us)|give (?:me|us) (?:an?|the|your)|talk (?:me|us) through|any ideas?\b|i(?:'d| would)? (?:want|need|like) to (?:know|hear)|i(?:'m| am) wondering|i wonder)\b/i;
const never =
  /^(?:tell me about it|(?:(?:can|could) you )?give (?:me|us) (?:a|one|two|five|ten|another) (?:sec|second|minute|moment)s?|do you want me to|what was i saying|where were we)\b/i;
// Small talk, when a part of the sentence is at most 8 words long.
const small = new RegExp(
  "^(?:" +
    [
      "(?:can|could|do|does|did) (?:you|everyone|everybody|anyone|anybody|people|all of you|you guys)(?: all| guys)? (?:hear|see) (?:me|us|my|this|the|it|that)",
      "(?:how|what)(?:'s| is| are) (?:you|it going|everyone|everybody|up|things)\\b",
      "how(?:'s| is| was) (?:your|the) (?:day|week|weekend|morning|evening|holiday|trip|flight|family)",
      "(?:is|are|was) (?:you|that you|that me|everyone|everybody|anyone|anybody|we) ?(?:there|here|all here|all set|still there|ready|good|okay|ok|on|back|done|recording|or me)?\\b",
      "(?:is|was) (?:that|this|it) (?:fine|okay|ok|good|all right|recording|on|me|you|funny)",
      "(?:shall|should|can|could|may) (?:we|i) (?:start|begin|go|continue|get started|take|move on|wrap up|share|jump in|stop|leave)",
      "(?:can|could|would|will) (?:you|someone|somebody|everyone|everybody)(?: all)? (?:please )?(?:mute|unmute|repeat|say that|share (?:your|the) screen|stop sharing|speak up|turn (?:on|off)|scroll|zoom in|move closer|wait|hold on)",
      "(?:are there |do (?:you|we) have |does (?:anyone|anybody) have )?(?:any|more|other)(?: other| more)? questions",
      "(?:does|did|do) (?:that|this|it) (?:make sense|sound|help|answer)",
      "(?:did|has|have) (?:everyone|everybody|you all|you guys) (?:get|got|see|seen|join)",
      "you know what i mean",
      "is my (?:screen|audio|sound|mic|microphone|camera|video)",
      "who(?:'s| is| just| wants)? (?:that|there|here|this|joined|talking|speaking|tea|coffee|to (?:go|start))",
      "(?:do|does) (?:you|anyone|anybody|someone) want to (?:go|start|begin|speak)",
      "guess what",
      "isn't (?:it|that)",
    ].join("|") +
    ")",
  "i",
);
const tag =
  /,\s*(?:right|okay|ok|yeah|no|huh|you know|isn't it|don't you|aren't we)\?$/i;
// Under 6 words only the kinds that ask for facts count: the rest is mostly small
// talk, and “Answer this” is there.
const facts =
  /^(?:what (?!else|time|now)|why|when|which|how (?:do|does|did|much|many|long|often|would|can|should))/i;
function real(sentence) {
  const bare = sentence.replaceAll("’", "'").replace(filler, "");
  const count = words(bare).length;
  const marked = bare.endsWith("?");
  if (count < 3 || count > meetingLimits.questionWords) return false;
  if (count < 4 && !marked) return false;
  if (tag.test(bare) || never.test(bare)) return false;
  if (
    bare
      .split(/,\s*/)
      .some((part) => words(part).length <= 8 && small.test(part))
  )
    return false;
  return (marked && (count >= 6 || facts.test(bare))) || asks.test(bare);
}
// Whisper ends a sentence at a pause (“How do other small hotels? Handle guests
// who …”), so a question goes from the first real one to the end of the piece.
function questionFrom(text) {
  const all = sentences(cleaned(text));
  const at = all.findIndex(real);
  return at < 0 ? "" : newest(all.slice(at).join(" "));
}

const share = (some, others) => {
  const [list, set] = [words(some), new Set(words(others))];
  return list.length
    ? list.filter((word) => set.has(word)).length / list.length
    : 0;
};
const same = (a, b) => Math.min(share(a, b), share(b, a)) >= 0.7;
// The call coming back in through the microphone, by its words.
const echo = (mic, call) =>
  share(
    mic.text,
    call
      .filter(
        (one) =>
          one.from < mic.to + 1.5 * second && one.to > mic.from - 1.5 * second,
      )
      .map((one) => one.text)
      .join(" "),
  ) >= 0.6;
// The same before Whisper: the call was loud during 60% of what the microphone
// heard. `spoke` holds those moments of the call in ticks of 20 ms; the streams may
// be 0.2 s apart.
const tick = (at) => Math.round(at / 20);
function under(piece, spoke) {
  const covered = piece.loud.filter((at) => {
    for (let by = -10; by <= 10; by++)
      if (spoke.has(tick(at) + by)) return true;
    return false;
  });
  return covered.length >= 0.6 * piece.loud.length;
}

// ---- sound to pieces ----
const blockBytes = 640;
const enoughSound = 20; // 0.4 s: a cough or a click makes Whisper invent words.
const power = (block) => {
  let sum = 0;
  for (let at = 0; at < block.length; at += 2)
    sum += block.readInt16LE(at) ** 2;
  return sum / (block.length / 2);
};
// Blocks of 20 ms in, pieces of speech out. A first look at 0.6 s of quiet and the
// end at 1.2 s: a pause for thinking doesn't cut a question in half, and Whisper
// works during the wait. The threshold follows steady noise.
class Pieces {
  constructor({ least, look = () => {}, done }) {
    Object.assign(this, { least: least ** 2, look, done, id: 0 });
    this.reset();
  }
  reset() {
    this.recent = [];
    this.count = 0;
    this.level = this.least;
    this.clear();
  }
  clear() {
    this.parts = [];
    this.talk = this.run = this.quiet = 0;
    this.enough = enoughSound;
    this.active = this.looked = false;
  }
  // Whether the block was loud.
  push(block, now) {
    const strength = power(block);
    this.recent.push(strength);
    if (this.recent.length > 500) this.recent.shift();
    if (++this.count % 25 === 0 && this.recent.length >= 100) {
      const order = [...this.recent].sort((a, b) => a - b);
      this.level = Math.max(
        this.least,
        5 * order[Math.floor(order.length / 10)],
      );
    }
    const loud = strength > this.level;
    this.parts.push({ block, strength, now, loud });
    this.run = loud ? this.run + 1 : 0;
    if (!this.active) {
      if (this.parts.length > 14) this.parts.shift();
      if (this.run >= 4) {
        this.active = true;
        this.id++;
        this.talk = 4;
      }
      return loud;
    }
    if (loud) {
      this.talk++;
      this.quiet = 0;
      this.looked = false;
    } else this.quiet++;
    if (this.quiet === 30 && this.talk >= this.enough) {
      this.looked = true;
      this.look(this.piece(this.parts));
    }
    if (this.quiet >= 60) this.cut();
    else if (this.parts.length >= 600) {
      // 12 s: at the quietest block of the last 2.
      let best = 599;
      for (let at = 500; at < 600; at++)
        if (this.parts[at].strength < this.parts[best].strength) best = at;
      this.cut(best + 1);
    }
    return loud;
  }
  piece(parts) {
    return {
      id: this.id,
      loud: parts.filter((part) => part.loud).map((part) => part.now),
      audio: Buffer.concat(parts.map((part) => part.block)),
      from: parts[0].now,
      to: parts.at(-1).now,
    };
  }
  // The end of the open piece, or with `at` a cut in it: the rest goes on.
  cut(at) {
    const more = at !== undefined;
    const { looked } = this;
    const parts = this.parts.slice(0, at);
    const rest = more ? this.parts.slice(at) : [];
    const piece = this.talk >= this.enough && {
      ...this.piece(parts),
      looked: looked && !more,
      more,
    };
    this.clear();
    if (more) {
      this.parts = rest;
      this.active = true;
      this.id++;
      this.talk = rest.filter((part) => part.loud).length;
      // What follows a cut may be one last short word.
      this.enough = 4;
    }
    if (piece) this.done(piece);
  }
}

// ---- both streams ----
const names = { call: "them", mic: "you" };
const lengthOf = (list) =>
  list.reduce((sum, each) => sum + each.audio.length, 0) / 32; // ms
class Hearing {
  constructor({
    notes = false,
    now = 0,
    onWords = () => {},
    onEarly = () => {},
    onNothing = () => {},
  } = {}) {
    const ear = (who, least) =>
      new Pieces({
        least,
        look: (piece) => this.look(who, piece),
        done: (piece) => this.end(who, piece),
      });
    Object.assign(this, { notes: notes === true, now });
    Object.assign(this, { onWords, onEarly, onNothing });
    this.ears = { call: ear("call", 100), mic: ear("mic", 380) };
    this.opened = now; // the call's stream
    this.off = false;
    this.empty();
  }
  empty() {
    this.heard = [];
    this.todo = [];
    this.running = null;
    this.looks = {};
    this.before = {};
    this.spoke = new Set();
    this.powers = [];
    this.blockAt = {};
    this.loudAt = {};
    this.wordsAt = {};
    this.asking = null;
  }
  push(who, block, now) {
    if (this.off || !Object.hasOwn(names, who)) return false;
    if (!Buffer.isBuffer(block) || block.length !== blockBytes) return false;
    // A hole in the sound ends what was being said before it. A shorter one is only
    // a main process that stood still: that sound comes late, and none is missing.
    if (now - this.blockAt[who] > 3 * second) this.split(who, now);
    this.forget(now);
    this.blockAt[who] = now;
    const ear = this.ears[who];
    const loud = ear.push(block, now);
    if (this.off) return false; // A listener stopped it.
    this.powers.push({ now, strength: ear.recent.at(-1) });
    if (this.powers.length > 25) this.powers.shift();
    if (who !== "call" || !loud) return true;
    this.loudAt.call = now;
    this.spoke.add(tick(now));
    // Half a minute is longer than any piece can wait for its look.
    if (this.spoke.size > 3000)
      this.spoke = new Set(
        [...this.spoke].filter((at) => at > tick(now) - 1500),
      );
    return true;
  }
  forget(now) {
    this.now = now;
    const old = (one) => one.to < now - 2 * minute;
    for (const [who, one] of Object.entries(this.before))
      if (old(one)) delete this.before[who];
    if (!this.notes) this.heard = this.heard.filter((one) => !old(one));
  }
  // Takes back what was only a look at a piece that went on.
  drop(who, id) {
    const old = (one) => one.who === who && one.id === id;
    this.todo = this.todo.filter((one) => !old(one));
    if (this.running && old(this.running)) this.running.stale = true;
  }
  queue(one) {
    this.todo.push(one);
    // Whisper is behind: old words are no help. The microphone's go first. Never the
    // newest, which can be 12 s long by itself, nor one that was clicked.
    for (const [who, most] of [
      ["mic", 10 * second],
      ["call", minute],
    ])
      while (lengthOf(this.todo) > most) {
        const at = this.todo
          .slice(0, -1)
          .findIndex((each) => each.who === who && !each.asked);
        if (at < 0) break;
        this.todo.splice(at, 1);
      }
  }
  look(who, piece) {
    this.drop(who, piece.id);
    this.looks[who] = null;
    if (who === "mic" && under(piece, this.spoke)) return;
    this.queue((this.looks[who] = { ...piece, who }));
  }
  end(who, piece) {
    let one = piece.looked ? this.looks[who] : null;
    this.looks[who] = null;
    if (!one) {
      this.drop(who, piece.id);
      if (who === "mic" && under(piece, this.spoke)) return;
      this.queue((one = { ...piece, who }));
    }
    one.ended = true;
    one.more = piece.more;
    if (this.asking === who) {
      one.asked = true;
      this.asking = null;
    }
    if (one.text !== undefined) this.finish(one);
  }
  job() {
    if (this.off || this.running || !this.todo.length) return null;
    const at = this.todo.findIndex((one) => one.who === "call");
    return (this.running = this.todo.splice(Math.max(0, at), 1)[0]);
  }
  said(job, text, now) {
    if (this.off || !job || job !== this.running) return;
    this.running = null;
    job.audio = null;
    this.forget(now);
    if (job.stale) return;
    job.text = cleaned(String(text));
    if (job.ended) this.finish(job);
    else if (this.ask(job)) this.onEarly();
  }
  failed(job) {
    this.said(job, "", this.now);
  }
  // The question in a piece. One that a cut at 12 s went through is put together.
  ask(one) {
    if (one.who === "mic" && !this.oneRoom(one.to)) return "";
    const last = this.before[one.who];
    const open = last?.more && last.id === one.id - 1 && !last.question;
    return questionFrom(
      open
        ? last.text.replace(/(?:\.{2,}|…|-)$/, "") + " " + one.text
        : one.text,
    );
  }
  finish(one) {
    const { who, text, from, to } = one;
    const mine = who === "mic";
    const call = this.heard.filter((each) => each.who === "them");
    if (!text || (mine && echo(one, call))) {
      if (one.asked && !this.again()) this.onNothing();
      return;
    }
    const question = (one.question = this.ask(one));
    this.before[who] = one;
    const piece = {
      who: mine && this.oneRoom(to) ? "room" : names[who],
      text,
      from,
      to,
      question: question || (one.asked ? newest(text) : ""),
      asked: one.asked === true,
    };
    this.wordsAt[who] = Math.max(to, this.wordsAt[who] ?? 0);
    this.heard.push(piece);
    this.heard.sort((a, b) => a.from - b.from);
    this.onWords(piece);
  }
  // “Answer this” about words that are already there.
  again() {
    const near = this.heard.filter((one) => one.to >= this.now - 90 * second);
    const piece = near.findLast((one) => one.who !== "you") ?? near.at(-1);
    if (!piece) return false;
    this.onWords({
      ...piece,
      question: questionFrom(piece.text) || newest(piece.text),
      asked: true,
    });
    return true;
  }
  answerThis(now) {
    if (this.off) return false;
    this.forget(now);
    for (const who of this.oneRoom(now) ? ["call", "mic"] : ["call"]) {
      // One that only just began goes on: cut here, its first sound would be lost.
      const ear = this.ears[who];
      if (ear.active && ear.talk >= ear.enough) {
        this.asking = who;
        ear.cut();
        if (!this.asking) return true;
        this.asking = null;
      }
      // Said already, and Whisper has yet to read it.
      const one = [this.running, ...this.todo]
        .filter((each) => each?.who === who && each.ended && !each.stale)
        .sort((a, b) => a.from - b.from)
        .at(-1);
      if (one) return (one.asked = true);
    }
    return this.again();
  }
  lost(who, now) {
    if (this.off || !Object.hasOwn(names, who)) return;
    this.split(who, now);
    if (who !== "call") return;
    this.opened = now;
    delete this.loudAt.call;
  }
  split(who, now) {
    this.now = now;
    this.ears[who].cut();
    this.ears[who].reset();
  }
  talking(now) {
    return now - this.loudAt.call <= second;
  }
  level(now) {
    const near = this.powers.filter((one) => now - one.now <= 250);
    const most = Math.max(0, ...near.map((one) => one.strength));
    return Math.min(1, Math.sqrt(most) / 4000);
  }
  onlyMic(now) {
    // Others who only listen for a while are no trouble: they were heard before.
    return (
      !(this.wordsAt.call >= this.opened) &&
      now - (this.loudAt.call ?? this.opened) >= minute &&
      now - this.wordsAt.mic < minute
    );
  }
  oneRoom(now) {
    return !(now - this.wordsAt.call < 5 * minute);
  }
  lastWords(who) {
    return this.wordsAt[who] ?? null;
  }
  stop() {
    const kept = this.notes && !this.off ? this.heard : [];
    this.off = true;
    for (const ear of Object.values(this.ears)) ear.reset();
    this.empty();
    return kept;
  }
}

// ---- what goes to Claude ----
// The pieces that may go. A number can be spoken two digits at a time, so each is
// also looked at together with the one before it of the same voice, and with up to 7
// while they are short. If that looks private, all of them stay here.
function fitToSend(list) {
  const bad = new Set();
  const runs = {};
  const said = (run) => run.map((one) => one.text).join(" ");
  for (const one of list) {
    if (looksPrivate(one.text)) {
      bad.add(one);
      runs[one.who] = [];
      continue;
    }
    const run = (runs[one.who] = [...(runs[one.who] ?? []), one].slice(-8));
    while (run.length > 2 && said(run).length > 60) run.shift();
    // What only follows a number is no part of it.
    const ends = !/\p{Nd}/u.test(one.text);
    if (run.length < 2 || !looksPrivate(said(run))) continue;
    if (!ends || !looksPrivate(said(run.slice(0, -1))))
      for (const each of run) bad.add(each);
  }
  return list.filter((one) => !bad.has(one));
}
function context({ heard, piece, topic = "", about = "", notes = [] }) {
  const { question, who, text } = piece;
  if (looksPrivate(question)) return { private: true };
  // What the same voice said in the same breath, before the question.
  const lead = text.endsWith(question)
    ? text.slice(0, -question.length).trim()
    : "";
  const own = { who, text: question };
  const before = fitToSend([
    ...heard.filter(
      (one) => one.from < piece.from && one.to >= piece.from - 90 * second,
    ),
    ...(lead ? [{ who, text: lead }] : []),
    own,
  ]).filter((one) => one !== own);
  let room = meetingLimits.heard;
  const near = [];
  for (const one of before.reverse()) {
    room -= one.text.length;
    if (room < 0) break;
    near.unshift({ who: one.who, text: one.text });
  }
  const typed = withoutKeys(topic.trim().slice(0, meetingLimits.topic));
  return {
    input: {
      question,
      heard: near,
      ...(piece.asked ? { asked: true } : {}),
      ...(typed && !looksPrivate(typed) ? { topic: typed } : {}),
      ...(about.trim() ? { about: withoutKeys(about.trim()) } : {}),
      ...(notes.length ? { notes: notes.map(withoutKeys) } : {}),
    },
  };
}
function noteParts(heard) {
  const parts = [];
  let room = 0;
  for (const { who, text } of fitToSend(heard)) {
    if (text.length > room) {
      parts.push([]);
      room = meetingLimits.part;
    }
    room -= text.length;
    parts.at(-1).push({ who, text });
  }
  return parts.map((list, at) => ({
    heard: list,
    part: at + 1,
    parts: parts.length,
  }));
}
function answerParts(answer) {
  const [say = "", ...points] = answer.split("\n");
  return { say, points };
}

// ---- how often it asks (MEET-10) ----
class Limiter {
  constructor() {
    this.asked = [];
    this.queued = null;
    this.running = false;
  }
  get waiting() {
    return !!this.queued;
  }
  add(piece, now) {
    const known = (one) =>
      now - one.at < 10 * minute && same(one.question, piece.question);
    if (!piece.asked && (this.queued?.piece.asked || this.asked.some(known)))
      return false;
    this.queued = { piece, at: now };
    return true;
  }
  full(now) {
    this.asked = this.asked.filter((one) => now - one.at < 60 * minute);
    return this.asked.length >= 40;
  }
  next(now) {
    // Only needed to know a question again.
    for (const one of this.asked)
      if (now - one.at >= 10 * minute) one.question = "";
    // One that was clicked waits for the request before it, up to 20 s, too.
    const most = this.queued?.piece.asked ? 45 : 20;
    if (this.queued && now - this.queued.at > most * second) this.drop();
    if (!this.queued || this.running || this.full(now)) return null;
    if (now - this.asked.at(-1)?.at < 5 * second) return null;
    const { piece } = this.queued;
    this.queued = null;
    this.running = true;
    this.asked.push({ at: now, question: piece.question });
    return piece;
  }
  done(answered = true) {
    this.running = false;
    if (!answered) this.asked.at(-1).question = "";
  }
  drop() {
    this.queued = null;
  }
  clear() {
    this.drop();
    this.running = false;
    for (const one of this.asked) one.question = "";
  }
}

// ---- where it hangs ----
const width = 360;
// The widest the open bar and the working strip get: neither may cover Stop.
const openBar = 400;
const beside = 8;
const clamp = (value, low, high) => Math.max(low, Math.min(value, high));
// Left of where the open bar hangs, near the camera; right of it without room
// there, and under it without room on either side.
function placeMeeting(screen, { bar, height, kept = null }) {
  const strip = compact.height;
  const on = (area, spot) =>
    spot.x + width > area.x &&
    spot.x < area.x + area.width &&
    spot.y + strip > area.y &&
    spot.y < area.y + area.height;
  const areaAt = (rect) => {
    const { bounds, workArea } = screen.getDisplayMatching(rect);
    return on(bounds, rect) ? workArea : null;
  };
  let area = kept && areaAt({ ...kept, width, height: strip });
  let spot = area && kept;
  if (!spot) {
    area = areaAt(bar);
    if (!area) {
      area = screen.getPrimaryDisplay().workArea;
      bar = {
        x: area.x + area.width / 2,
        y: area.y + 7,
        width: 0,
        height: strip,
      };
    }
    const middle = bar.x + bar.width / 2;
    let top = bar.y;
    // A bar at the bottom edge has its own card above it.
    if (area.y + area.height - bar.y - bar.height <= 16)
      top = Math.max(top, bar.y + bar.height - strip);
    const half = Math.max(openBar, bar.width) / 2;
    const left = middle - half - beside - width;
    const right = middle + half + beside;
    spot =
      left >= area.x
        ? { x: left, y: top }
        : right + width <= area.x + area.width
          ? { x: right, y: top }
          : {
              x: middle - width / 2,
              y:
                top + strip / 2 > area.y + area.height / 2
                  ? bar.y - strip - beside
                  : bar.y + bar.height + beside,
            };
  }
  const size = {
    width: Math.min(width, area.width),
    height: Math.min(height, area.height),
  };
  const y = clamp(spot.y, area.y, area.y + area.height - strip);
  const up = y + strip / 2 > area.y + area.height / 2;
  return {
    x: Math.round(clamp(spot.x, area.x, area.x + area.width - size.width)),
    y: Math.round(
      clamp(
        up ? y + strip - size.height : y,
        area.y,
        area.y + area.height - size.height,
      ),
    ),
    ...size,
    up,
  };
}
const keptPlace = (bounds, up) => ({
  x: bounds.x,
  y: up ? bounds.y + bounds.height - compact.height : bounds.y,
});

// ---- did you forget to stop? (MEET-13) ----
class Forgotten {
  constructor(now) {
    this.wordsAt = this.callAt = now;
    this.longAt = now + 180 * minute;
    this.used = false;
    this.freeAt = null;
    this.asking = null;
  }
  words(who, now) {
    this.wordsAt = now;
    if (who === "them") this.callAt = now;
  }
  microphone(used, now) {
    if (used === true) this.used = true;
    this.freeAt = used === false ? (this.freeAt ?? now) : null;
  }
  tick(now) {
    // Words heard meanwhile are no answer: only the person's click is.
    if (this.asking)
      return now >= this.asking.until ? { end: true } : this.asking;
    const ask = (why, minutes) =>
      (this.asking = { ask: why, until: now + minutes * minute });
    if (now >= this.longAt) return ask("long", 10);
    if (
      this.used &&
      this.freeAt !== null &&
      now - this.freeAt >= minute &&
      now - this.callAt >= 2 * minute
    )
      return ask("call", 2);
    if (now - this.wordsAt >= 10 * minute) return ask("quiet", 2);
    return null;
  }
  keep(now) {
    if (this.asking?.ask === "long") this.longAt = now + 60 * minute;
    this.asking = null;
    this.wordsAt = this.callAt = now;
    // The call that ended is not asked about twice.
    this.used = false;
    this.freeAt = null;
  }
}
// Each program is a key of its own, with \ written as # in the path. A stop time
// of 0 means that it uses the microphone now.
function microphoneUsed(text, own = "") {
  const mine = "\\" + own.replaceAll("\\", "#").toLowerCase();
  let key = "";
  let known = false;
  let used = false;
  for (const line of String(text).split(/\r?\n/)) {
    if (/^HKEY_/i.test(line)) key = line.trim().toLowerCase();
    const stop = /^\s+LastUsedTimeStop\s+REG_QWORD\s+0x([\da-f]+)\s*$/i.exec(
      line,
    );
    if (!stop) continue;
    known = true;
    if (/^0+$/.test(stop[1]) && !(own && key.endsWith(mine))) used = true;
  }
  return known ? used : null;
}

module.exports = {
  Hearing,
  Limiter,
  Forgotten,
  context,
  noteParts,
  answerParts,
  placeMeeting,
  keptPlace,
  microphoneUsed,
  Pieces,
  questionFrom,
  real,
  echo,
  same,
  under,
  cleaned,
  words,
};
