// What Aether says aloud. Pure: no Electron, no timers, no network. The main
// process cleans a reply with `forSpeech` and sends the text to the bar, which
// splits it with `sentences` and says it with Windows' own voices
// (speechSynthesis, local voices only). Review text is never passed here.

const speakModule = (() => {
  // About this much is said; the rest stays on screen.
  const limit = 600;
  const fallbackTail = "The rest is on screen.";

  // Control, zero-width and bidirectional characters have no business in speech.
  const invisible =
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028\u2029\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/g;

  function clean(value) {
    if (typeof value !== "string") return "";
    let text = value
      .replace(/\r\n?/g, "\n")
      // Code is not read out.
      .replace(
        /(^|\n)[ \t]*(```|~~~)[^\n]*\n[\s\S]*?(\n[ \t]*\2[^\n]*|$)/g,
        "$1",
      )
      .replace(/`+[^`\n]*`+/g, " ")
      .replace(/<[^>\n]{1,200}>/g, " ")
      // Images vanish, links keep their words.
      .replace(/!\[[^\]\n]*\]\([^)\n]*\)/g, " ")
      .replace(/\[([^\]\n]*)\]\([^)\n]*\)/g, "$1")
      .replace(/\b(?:https?|ftp):\/\/\S+|\bwww\.\S+/gi, " ")
      .replace(invisible, (c) =>
        c === "\u2028" || c === "\u2029" ? "\n" : "",
      );
    const lines = [];
    for (let line of text.split("\n")) {
      line = line
        .replace(/^\s{0,3}#{1,6}\s+/, "")
        .replace(/^\s*>+\s?/, "")
        .replace(/^\s*(?:[-*+•]|\d{1,3}[.)])\s+/, "")
        .replace(/^[\s|:-]+$/, "")
        .replace(/\|/g, " ")
        .replace(/(\*{1,3}|_{1,3}|~{2})(\S(?:[^*_~\n]*\S)?)\1/g, "$2")
        .replace(/[*_~#]+/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (!line) continue;
      // A list item or heading is its own sentence.
      lines.push(/[.!?…。！？]["')\]”’]*$/.test(line) ? line : line + ".");
    }
    return lines.join(" ").replace(/\s+/g, " ").trim();
  }

  // Sentences, in order. Breaks after . ! ? … and the full-width marks, even
  // where Chinese or Japanese leaves no space.
  function sentences(value) {
    const text = clean(value);
    if (!text) return [];
    return text
      .split(/(?<=[.!?…।॥]["')\]”’]*)\s+|(?<=[。！？])/u)
      .map((part) => part.trim())
      .filter((part) => /[\p{L}\p{N}]/u.test(part));
  }

  // One sentence that is too long is cut at a space before the limit.
  function fit(sentence, room) {
    if (sentence.length <= room) return sentence;
    const cut = sentence.slice(0, room);
    const space = cut.lastIndexOf(" ");
    return (space > room / 2 ? cut.slice(0, space) : cut).trim();
  }

  // The text to say for a reply: cleaned, within the limit, with `tail` after
  // it when something was left out. Empty when nothing is worth saying.
  function forSpeech(value, { tail = fallbackTail, max = limit } = {}) {
    const all = sentences(value);
    const said = [];
    let used = 0,
      cut = false;
    for (const sentence of all) {
      const room = max - used;
      if (sentence.length + (used ? 1 : 0) > room) {
        // A first sentence longer than the limit is cut; later ones are left.
        if (!said.length) said.push(fit(sentence, max));
        cut = true;
        break;
      }
      said.push(sentence);
      used += sentence.length + (used ? 1 : 0);
    }
    if (!said.length) return "";
    if (cut && typeof tail === "string" && tail.trim()) said.push(tail.trim());
    return said.join(" ");
  }

  // The English voices that run on this computer. `voices` are the objects
  // speechSynthesis lists; a voice that is not local is never chosen, so no
  // text can reach a cloud voice.
  const englishVoices = (voices) =>
    (Array.isArray(voices) ? voices : []).filter(
      (voice) =>
        voice &&
        voice.localService === true &&
        typeof voice.name === "string" &&
        /^en(?:[-_]|$)/i.test(voice.lang),
    );

  // The voice for one piece of text, or null: the caller then says nothing
  // and keeps the text on screen. Text that is mostly in another script than
  // Latin is never said, because an English voice can't read it. `name` is
  // the person's chosen voice; without it an Indian English voice comes first.
  function voiceFor(voices, { text = "", name = "" } = {}) {
    const letters = String(text).match(/\p{L}/gu) || [];
    const latin = letters.filter((char) => /\p{Script=Latin}/u.test(char));
    if (letters.length && latin.length * 2 <= letters.length) return null;
    const english = englishVoices(voices);
    const indian = english.filter((voice) => /^en[-_]in$/i.test(voice.lang));
    const pool = indian.length ? indian : english;
    return (
      english.find((voice) => voice.name === name) ||
      pool.find((voice) => voice.default) ||
      pool[0] ||
      null
    );
  }

  // Says text with an injected speechSynthesis (the bar's, or a fake in tests).
  // `report(id, "started" | "ended" | "interrupted")` tells the main process, which only uses
  // it for the speaking fact. `choose()` returns { name } for voiceFor.
  // Nothing here can approve anything or start a request.
  function createSpeaker({ synth, utterance, report, choose = () => ({}) }) {
    let current = 0,
      started = false,
      // Whether the last reply was cut off rather than finished.
      cut = false;
    // Chromium often lists no voices until it has loaded them, then fires
    // voiceschanged. Ask at once so loading starts, and keep listening. A
    // reply sent before the list arrives waits for it (bounded by the bar's
    // watchdog); once loaded, an empty list means there is no voice.
    let loaded = false,
      waiting = null;
    const canWait = typeof synth?.addEventListener === "function";
    const voices = () => {
      const list = synth?.getVoices?.();
      if (Array.isArray(list) && list.length) loaded = true;
      return list;
    };
    voices();
    if (canWait)
      synth.addEventListener("voiceschanged", () => {
        voices();
        loaded = true;
        const reply = waiting;
        waiting = null;
        if (!reply || current !== reply.id) return;
        if (!queue(reply.id, reply.parts)) done(reply.id, true);
      });
    // Queues the sentences an English voice can say and leaves out the rest;
    // false when nothing could be queued.
    const queue = (id, parts) => {
      const options = choose();
      const said = parts
        .map((part) => ({
          part,
          voice: voiceFor(voices(), { ...options, text: part }),
        }))
        .filter((line) => line.voice);
      if (!said.length) return false;
      said.forEach(({ part, voice }, index) => {
        const next = utterance(part);
        next.voice = voice;
        next.lang = voice.lang;
        if (index === 0)
          next.onstart = () => {
            if (current !== id) return;
            started = true;
            report(id, "started");
          };
        // The last sentence ends the reply. A sentence that fails ends it
        // too: the rest is not said.
        next.onend = () => index === said.length - 1 && done(id);
        next.onerror = () => {
          if (current !== id) return;
          synth.cancel?.();
          done(id, true);
        };
        synth.speak(next);
      });
      return true;
    };
    const done = (id, failed = false) => {
      if (current !== id) return;
      current = 0;
      started = false;
      cut = failed;
      report(id, "ended");
    };
    // Silences everything and forgets the reply; returns its number, or 0.
    const silent = () => {
      const id = current;
      if (!id && !synth?.speaking && !synth?.pending) return 0;
      if (id) cut = true;
      current = 0;
      started = false;
      synth?.cancel?.();
      return id;
    };
    return {
      // The number of the reply being said, or 0.
      get id() {
        return current;
      },
      // Whether a reply is being said (or about to be).
      get speaking() {
        return current !== 0;
      },
      // Whether the last reply was cut off (cancelled, interrupted or failed)
      // rather than said to the end: its voice may still be in the room.
      get cut() {
        return cut;
      },
      // Whether its first sentence has begun, so its voice can be heard.
      get started() {
        return started;
      },
      // Queues a reply's sentences in order. False when nothing was queued: no
      // local voice, or nothing worth saying.
      say({ id, text }) {
        this.cancel();
        waiting = null;
        const parts = sentences(text).slice(0, 40);
        if (!parts.length) return false;
        voices();
        if (!loaded && canWait) {
          // No voices listed yet: say it once they load.
          current = id;
          waiting = { id, parts };
          return true;
        }
        current = id;
        if (queue(id, parts)) return true;
        current = 0;
        return false;
      },
      // At once, and for good: nothing restarts by itself afterwards. A
      // reply that was being said is reported "ended" once, so the main
      // process stops treating Aether as speaking (Chromium's late events
      // for it are ignored). For a reply main silenced itself, the number
      // has already moved on there and the report changes nothing.
      cancel() {
        const id = silent();
        if (id) report(id, "ended");
      },
      // The person spoke over the reply: silenced like cancel, and reported
      // once as "interrupted", with `after` (how many milliseconds it took to
      // notice, for the trace) when given. False when nothing was being said.
      interrupt(after) {
        const id = silent();
        if (!id) return false;
        if (Number.isFinite(after)) report(id, "interrupted", after);
        else report(id, "interrupted");
        return true;
      },
    };
  }

  // Barge-in (Phase 3B). While Aether speaks, the bar passes every 20 ms
  // microphone block here. Its own voice can come back through the
  // microphone, so the level that counts as the person is higher than for an
  // ordinary request (speech.js: 380) and stays `margin` above the loudest of
  // Aether's own voice heard so far; and it must last `run` blocks in a row.
  // Windows' voices may not pass through Chromium's echo canceller, so on
  // laptop speakers Aether can still interrupt itself. Headphones avoid it.
  const bargeIn = Object.freeze({
    // Blocks at the start that only learn how loud Aether itself is (300 ms).
    learn: 15,
    // The least root-mean-square level that can interrupt (about -30 dBFS).
    floor: 1000,
    // How far above Aether's own loudest level the person must be (+6 dB).
    margin: 2,
    // How many loud blocks in a row interrupt (100 ms; fires 80 ms after the
    // first one arrives).
    run: 5,
    // How fast the remembered loudest level fades, per block (halves in 1.4 s).
    decay: 0.99,
    // After speech ends by itself, blocks never passed on, for the echo
    // still in the room and the sound card (100 ms).
    guard: 5,
    // The same after speech was cut off, when Windows may still be playing
    // what it had already buffered (300 ms; those words are lost anyway).
    cutGuard: 15,
    // After that, loud blocks in a row that show the person goes on; only
    // then is what was held passed on. Loud means speech.js's level, or after
    // a cut, the barge-in level learnt from Aether's own voice.
    confirm: 4,
    // How long after the guard to wait for that before letting go (500 ms).
    window: 25,
    // The ordinary loudness of speech (speech.js isLoud).
    quiet: 380,
  });

  // Bounds on how long a reply can hold the microphone back, counted in the
  // 20 ms blocks the bar already receives, so no timer is needed. If Windows
  // never starts the reply, or never says it ended, the bar cancels it.
  const watchdog = Object.freeze({
    // Blocks from `say` to the first sentence starting (3 s).
    start: 150,
    // Blocks for a whole reply (60 s; 600 characters take about 40 s).
    reply: 3000,
  });

  // `push({ id, started })` for each block while a reply is being said;
  // true when the bar should cancel it. A new id starts counting again.
  function createWatchdog(options = {}) {
    const c = { ...watchdog, ...options };
    let id = 0,
      blocks = 0,
      waiting = 0;
    return {
      reset() {
        id = blocks = waiting = 0;
      },
      push(reply) {
        if (reply.id !== id) {
          id = reply.id;
          blocks = waiting = 0;
        }
        blocks++;
        if (!reply.started) waiting++;
        return waiting >= c.start || blocks >= c.reply;
      },
    };
  }

  // The root mean square of one block of PCM16.
  function level(block) {
    const samples =
      block instanceof Int16Array
        ? block
        : new Int16Array(block?.buffer ?? block ?? new ArrayBuffer(0));
    if (!samples.length) return 0;
    let power = 0;
    for (const sample of samples) power += sample * sample;
    return Math.sqrt(power / samples.length);
  }

  // `push(block, at)` returns { after } (milliseconds from the first loud
  // block of the run to this one) when the person is speaking over Aether,
  // and null otherwise. `reset()` when a new reply starts to be heard.
  function createBargeIn(options = {}) {
    const c = { ...bargeIn, ...options };
    let blocks = 0,
      peak = 0,
      run = 0,
      first = 0,
      // Aether's own loudest level this reply, kept after firing.
      echo = 0;
    const learn = (value) => (echo = peak = Math.max(peak * c.decay, value));
    return {
      get echo() {
        return echo;
      },
      reset() {
        blocks = peak = run = echo = 0;
      },
      push(block, at) {
        const value = level(block);
        if (++blocks <= c.learn) {
          learn(value);
          return null;
        }
        if (value <= Math.max(c.floor, peak * c.margin)) {
          run = 0;
          learn(value);
          return null;
        }
        if (!run) first = at;
        if (++run < c.run) return null;
        blocks = peak = run = 0;
        return { after: at - first };
      },
    };
  }

  const rms = level;

  // What the bar passes on once speech has ended, for whatever reason. The
  // first `guard` blocks (`cutGuard` after a cut) are dropped. Then blocks are held until the person
  // shows they are talking (`confirm` loud blocks in a row), and passed on
  // together; or dropped after `window` blocks of nothing. After a cut,
  // "loud" must also be `margin` above Aether's own learnt level (`echo`).
  // This makes its voice or echo unlikely to become a request, but it cannot
  // tell a tail that is long and loud from a person. Words said over Aether
  // while it spoke are dropped too: their first moment is lost.
  function createHandover(options = {}) {
    const c = { ...bargeIn, ...options };
    let holding = false,
      seen = 0,
      loud = 0,
      guard = c.guard,
      level = c.quiet,
      held = [];
    return {
      get holding() {
        return holding;
      },
      // `cut`: the reply was cut off. `echo`: Aether's own learnt level.
      begin({ cut = false, echo = 0 } = {}) {
        holding = true;
        seen = loud = 0;
        held = [];
        guard = cut ? c.cutGuard : c.guard;
        level = cut ? Math.max(c.quiet, echo * c.margin) : c.quiet;
      },
      reset() {
        holding = false;
        held = [];
      },
      // The blocks to pass on now, in order: often none.
      push(block) {
        if (!holding) return [block];
        if (++seen <= guard) return [];
        held.push(block);
        loud = rms(block) > level ? loud + 1 : 0;
        if (loud >= c.confirm) {
          const out = held;
          this.reset();
          return out;
        }
        if (seen >= guard + c.window) this.reset();
        return [];
      },
    };
  }

  const api = {
    bargeIn,
    clean,
    createBargeIn,
    createHandover,
    createSpeaker,
    createWatchdog,
    englishVoices,
    level,
    forSpeech,
    voiceFor,
    limit,
    sentences,
    tail: fallbackTail,
    watchdog,
  };
  return api;
})();

if (typeof module !== "undefined") module.exports = speakModule;
else globalThis.speak = speakModule;
