// The renderer sends 20 ms mono PCM16 blocks at the provider’s native rate.
const { voiceTiming } = require("./voice-timing");
function wave(data, rate = 24000) {
  const h = Buffer.alloc(44);
  h.write("RIFF");
  h.writeUInt32LE(data.length + 36, 4);
  h.write("WAVEfmt ", 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return "data:audio/wav;base64," + Buffer.concat([h, data]).toString("base64");
}
function isLoud(data) {
  let power = 0;
  for (let i = 0; i < data.length; i += 2) power += data.readInt16LE(i) ** 2;
  return power > (data.length / 2) * 380 ** 2;
}
function noTranscript(client) {
  // Clear any provisional words so they don't look like an accepted command.
  client.partial?.("");
  // The person looked at what was heard and chose not to send it.
  if (client.speech?.readBackCancelled) {
    client.speech.readBackCancelled = false;
    const said = "Cancelled. Nothing was sent.";
    return client.done(client.tr?.(said) ?? said);
  }
  if (client.missed) return client.missed();
  const message = "Whisper didn’t recognize a command. Try again or type it.";
  client.done(client.tr?.(message) ?? message);
}
// Local speech with no words in it, such as a fan or a cough (VOICE-18). It is
// no request: the client goes on as it was. True means the clip still goes to
// the client, because Whisper failed and somebody has to hear that.
function onlySound(client, error) {
  if (error) return true;
  if (client.noise) client.noise();
  else noTranscript(client);
  return false;
}
// How long somebody can think in the middle of a sentence, in 20 ms blocks.
// Only local speech can wait this long, because it knows the words by then and
// doesn't keep a finished command waiting.
const thinkingBlocks = 45;
// The person may choose a shorter pause in steps of 20 ms, 0.5 to 0.9
// seconds (`speechPause`, PRODUCT.md, Voice). Anything else keeps 0.9.
function pauseBlocksFor(ms) {
  return Number.isInteger(ms) && ms >= 500 && ms <= 900 && ms % 20 === 0
    ? ms / 20
    : thinkingBlocks;
}
let chosenPause = () => undefined;
// "Read it back" (app/readback.js, PRODUCT VOICE-17): main.js gives one
// function that shows what was heard and returns the words to use, or null
// when the person cancelled. None, and nothing changes.
let readBackWith;
function useReadBack(fn) {
  readBackWith = typeof fn === "function" ? fn : undefined;
}
function useSpeechPause(read) {
  chosenPause = typeof read === "function" ? read : () => undefined;
}
// Words that act on the task at work itself, such as “pause” (SORT-3). main.js
// gives one function that does it and says so. It hears them before a client
// ends that task for a new request.
let controlWords;
function useControlWords(fn) {
  controlWords = typeof fn === "function" ? fn : undefined;
}
class Speech {
  constructor(start, submit, prepare, rate = 24000) {
    this.rate = rate;
    // The shortest pause that can end a request.
    this.pauseBlocks = 18;
    this.prepare = prepare;
    this.start = start;
    this.submit = submit;
    // Durations only (app/voice-timing.js).
    this.timing = voiceTiming;
    // Clips that are over and still being turned into words.
    this.turns = new Set();
    this.reset();
  }
  // `complete` says whether these words are a whole built-in command. It must
  // not act on them. `recognize` may answer from a quicker, rougher look only
  // when the check it gets as its third argument accepts the words. With
  // `unheard`, words come first: `start` and `submit` wait for them, and a clip
  // without any goes to `unheard` instead (onlySound()).
  useLocalTranscription(
    recognize,
    onPartial,
    complete = () => false,
    unheard = null,
  ) {
    this.pauseBlocks = 13;
    this.unheard = unheard;
    this.recognize = recognize;
    this.onPartial = onPartial;
    this.complete = complete;
  }
  discardTranscript() {
    this.pending?.controller.abort();
    this.pending = null;
  }
  discardPartial() {
    this.partialRequest?.controller.abort();
    this.partialRequest = null;
  }
  startPartial() {
    if (!this.onPartial || this.parts.length < 12 || this.parts.length > 150)
      return;
    const controller = new AbortController();
    const request = { controller };
    this.partialRequest = request;
    this.recognize(
      wave(Buffer.concat(this.parts), this.rate),
      controller.signal,
      // The preview is only shown, so a quick look is enough.
      () => true,
    )
      .then((text) => {
        if (this.partialRequest === request && text && text.trim())
          this.onPartial(text.trim());
      })
      .catch(() => {})
      .finally(() => {
        if (this.partialRequest === request) this.partialRequest = null;
      });
  }
  async transcript(audio, signal, pending) {
    this.readBackCancelled = false;
    const text = await this.recognizeOnce(audio, signal, pending);
    this.timing?.heard();
    // A whole built-in command runs at once, as before. Anything else waits
    // for the person to see it, when they asked to. Words they left alone
    // are still only heard words: they approve nothing.
    if (
      !text ||
      !readBackWith ||
      this.readBack === false ||
      this.complete?.(text)
    )
      return text;
    const used = await readBackWith(text, signal);
    if (used === null) {
      this.readBackCancelled = true;
      return "";
    }
    return used;
  }
  async recognizeOnce(audio, signal, pending) {
    if (pending) {
      const text = await pending.result;
      signal.throwIfAborted();
      const { error, last } = pending;
      // A timed-out clip already used the full Whisper budget. Other failures
      // get one more try.
      if (error && (last || error.cause?.name === "TimeoutError")) throw error;
      if (text || last) {
        if (!pending.counted) this.timing?.early(true);
        return text;
      }
    }
    this.timing?.early(false);
    return this.recognize(audio, signal, this.complete);
  }
  // Turn what was said so far into text, on this computer only.
  hear(last) {
    const controller = new AbortController();
    const pending = { controller, last };
    this.pending = pending;
    pending.result = this.recognize(
      wave(Buffer.concat(this.parts), this.rate),
      controller.signal,
      this.complete,
    )
      .then(
        (text) => (pending.text = text),
        (error) => (pending.error = error),
      )
      .then(() => {
        pending.settled = true;
        if (this.pending === pending) this.decide();
        return pending.text;
      });
  }
  // The shortest pause is over. A whole command ends the request. Anything
  // else gives the speaker time to go on.
  decide() {
    if (this.quiet < this.pauseBlocks || this.loud) return;
    const { pending } = this;
    if (!pending) return this.hear(true);
    if (!pending.settled || pending.stale) return;
    const { text, error, last } = pending;
    if (text) {
      if (this.complete(text)) this.end(true);
    } else if (last || error?.cause?.name === "TimeoutError") this.end();
    else this.hear(true);
  }
  // Push-to-talk, second press: what was said so far is the request, without
  // the pause. Nothing happens if nothing was said. After a pause has just ended
  // the clip, it is already on its way.
  finish() {
    if (!this.active) return this.turns.size > 0;
    // The person's own press sends it, so nothing waits for words first.
    this.end(false, true);
    return true;
  }
  end(command, asked) {
    if (this.pending?.stale) this.discardTranscript();
    // The submitted turn now owns cancellation of the local request.
    const { pending } = this;
    this.pending = null;
    const audio = wave(Buffer.concat(this.parts), this.rate);
    this.timing?.speechEnded(this.quiet * 20);
    this.clear();
    // Also when they pressed the key while a clip before this one is still being
    // read: only words tell which request is the newer one.
    if (
      this.unheard &&
      !command &&
      (!asked || this.turns.size) &&
      !pending?.text
    )
      return this.wordsFirst(audio, pending);
    if (command || pending?.text) this.overtake();
    this.send(audio, pending, command);
  }
  // Newer words take the place of a request, so one that was said before them
  // must not come after them only because it took longer to read.
  overtake(newer) {
    for (const turn of this.turns) {
      if (turn === newer) break;
      turn.abort();
      this.turns.delete(turn);
    }
  }
  async wordsFirst(audio, pending) {
    const controller = pending?.controller ?? new AbortController();
    const turn = { controller, last: true, counted: true };
    this.turns.add(controller);
    try {
      turn.text = await this.recognizeOnce(audio, controller.signal, pending);
    } catch (error) {
      turn.error = error;
    }
    if (turn.text?.trim() && !controller.signal.aborted)
      this.overtake(controller);
    this.turns.delete(controller);
    if (controller.signal.aborted) return;
    if (!turn.text?.trim()) {
      this.timing?.cancel();
      if (!this.unheard(turn.error)) return;
    }
    turn.result = Promise.resolve(turn.text);
    this.send(audio, turn);
  }
  send(audio, pending, command) {
    if (this.unheard) {
      if (pending?.text && controlWords?.(pending.text))
        return this.timing?.cancel();
      // The client ends what was running, which also resets this object. What
      // is being said by now is the next clip, so it stays.
      const { parts, loud, quiet, active, attempts, partialBlocks } = this;
      const next = { parts, loud, quiet, active, attempts, partialBlocks };
      Object.assign(next, { turns: this.turns, pending: this.pending });
      Object.assign(this, { turns: new Set(), pending: null });
      this.start();
      Object.assign(this, next);
    }
    // The bar leaves the picture only now. Until here it shows that Aether is
    // still listening, with Stop in reach.
    if (!command) this.prepare?.();
    this.submit(audio, pending);
  }
  reset() {
    for (const turn of this.turns) turn.abort();
    this.turns.clear();
    this.clear();
  }
  clear() {
    this.discardTranscript();
    this.discardPartial();
    this.partialBlocks = 0;
    this.attempts = 0;
    this.parts = [];
    this.loud = 0;
    this.quiet = 0;
    this.active = false;
  }
  push(bytes) {
    const data = Buffer.from(bytes);
    if (data.length !== this.rate / 25) return;
    const loud = isLoud(data);
    this.parts.push(data);
    if (!this.active) {
      if (this.parts.length > 14) this.parts.shift();
      this.loud = loud ? this.loud + 1 : 0;
      if (this.loud >= 4) {
        const prefix = this.parts;
        // A first sound may be a cough. Where words come first, it starts
        // nothing (VOICE-18).
        if (!this.unheard) this.start();
        this.parts = prefix;
        this.active = true;
        this.partialBlocks = 0;
      }
    } else {
      this.loud = loud ? this.loud + 1 : 0;
      // Later in a pause, a short noise isn't the speaker going on. In case it
      // was a word after all, the whole clip is transcribed again at the end.
      const talking = loud && (this.quiet < this.pauseBlocks || this.loud >= 4);
      if (talking) this.discardTranscript();
      else if (loud && this.pending) this.pending.stale = true;
      if (!loud) this.discardPartial();
      if (talking && !this.partialRequest) {
        this.partialBlocks++;
        if (this.partialBlocks >= 15) {
          this.partialBlocks = 0;
          this.startPartial();
        }
      }
      this.quiet = talking ? 0 : this.quiet + 1;
      // Only Whisper can start early. Keep every action, screenshot and remote
      // request behind the end of speech. Limit repeat work on the local
      // server during longer dictation.
      if (
        this.recognize &&
        this.quiet === this.pauseBlocks - 7 &&
        this.parts.length <= 150 &&
        this.attempts < 2
      ) {
        this.attempts++;
        this.hear(false);
      }
      const limit = this.recognize
        ? pauseBlocksFor(chosenPause())
        : this.pauseBlocks;
      if ((!loud && this.quiet >= limit) || this.parts.length >= 1500)
        this.end();
      else if (this.recognize) this.decide();
    }
  }
}
module.exports = {
  Speech,
  wave,
  isLoud,
  noTranscript,
  onlySound,
  useSpeechPause,
  useReadBack,
  useControlWords,
  pauseBlocksFor,
};
