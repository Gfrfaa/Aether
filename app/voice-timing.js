const { perf: shared } = require("./perf");

// How long one spoken request takes, for diagnostics (PRODUCT.md, Voice).
// It keeps durations in app/perf.js and nothing else: no audio, no words, no
// app names. `scripts/voice-timing.js` prints them from the file Aether
// writes with AETHER_PERF=1.
//
//   voice.silenceWait     the pause Aether waited for after the last word
//   voice.endToText       from that decision to the transcript
//   voice.endToFirstWord  from that decision to the first spoken word
//   voice.earlyUsed       one entry each time the early transcript was used
//   voice.earlyMissed     one entry each time Whisper had to run again
//   voice.whisper.ready   waiting for the local Whisper server to be ready
//   voice.whisper.run     one Whisper request, from upload to text
class VoiceTiming {
  constructor({ perf = shared } = {}) {
    this.perf = perf;
    this.ended = null;
    this.text = false;
  }
  // The request ended after `waited` milliseconds of silence.
  speechEnded(waited) {
    if (Number.isFinite(waited)) this.perf.record("voice.silenceWait", waited);
    this.ended = this.perf.now();
    this.text = false;
  }
  // The transcript is ready. Any argument is ignored, so words can't be kept.
  heard() {
    if (this.ended === null || this.text) return;
    this.text = true;
    this.perf.record("voice.endToText", this.perf.now() - this.ended);
  }
  // The spoken reply started. Closes the request.
  spoke() {
    if (this.ended === null) return;
    this.perf.record("voice.endToFirstWord", this.perf.now() - this.ended);
    this.ended = null;
  }
  early(used) {
    this.perf.record(used ? "voice.earlyUsed" : "voice.earlyMissed", 1);
  }
  cancel() {
    this.ended = null;
  }
}
const voiceTiming = new VoiceTiming();
module.exports = { VoiceTiming, voiceTiming };
