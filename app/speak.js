// What SkyFall says aloud. Pure: no Electron, no timers, no network. The main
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
      .split(/(?<=[.!?…]["')\]”’]*)\s+|(?<=[。！？])/u)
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

  // A Windows voice that runs on this computer. `voices` are the objects
  // speechSynthesis lists; a voice that is not local is never chosen, so no
  // text can reach a cloud voice. `name` is the person's choice, `lang` the
  // language of the text or the interface ("en", "ko-KR"). Null: say nothing.
  function pickVoice(voices, { name = "", lang = "" } = {}) {
    const local = (Array.isArray(voices) ? voices : []).filter(
      (voice) =>
        voice &&
        voice.localService === true &&
        typeof voice.name === "string" &&
        typeof voice.lang === "string",
    );
    if (!local.length) return null;
    const chosen = name && local.find((voice) => voice.name === name);
    if (chosen) return chosen;
    const code = String(lang).toLowerCase();
    const base = code.split(/[-_]/)[0];
    const same = (voice) => voice.lang.toLowerCase().replace("_", "-");
    return (
      (code && local.find((voice) => same(voice) === code.replace("_", "-"))) ||
      (base &&
        local.find(
          (voice) => same(voice).split("-")[0] === base && voice.default,
        )) ||
      (base && local.find((voice) => same(voice).split("-")[0] === base)) ||
      local.find((voice) => voice.default) ||
      local[0]
    );
  }

  // Says text with an injected speechSynthesis (the bar's, or a fake in tests).
  // `report(id, "started" | "ended")` tells the main process, which only uses
  // it for the speaking fact. `choose()` returns { name, lang } for pickVoice.
  // Nothing here can approve anything or start a request.
  function createSpeaker({ synth, utterance, report, choose = () => ({}) }) {
    let current = 0;
    const done = (id) => {
      if (current !== id) return;
      current = 0;
      report(id, "ended");
    };
    return {
      // Whether a reply is being said (or about to be).
      get speaking() {
        return current !== 0;
      },
      // Queues a reply's sentences in order. False when nothing was queued: no
      // local voice, or nothing worth saying.
      say({ id, text }) {
        this.cancel();
        const voice = pickVoice(synth?.getVoices?.(), choose());
        const parts = sentences(text).slice(0, 40);
        if (!voice || !parts.length) return false;
        current = id;
        parts.forEach((part, index) => {
          const next = utterance(part);
          next.voice = voice;
          next.lang = voice.lang;
          if (index === 0)
            next.onstart = () => current === id && report(id, "started");
          // The last sentence ends the reply. A sentence that fails ends it
          // too: the rest is not said.
          next.onend = () => index === parts.length - 1 && done(id);
          next.onerror = () => {
            if (current !== id) return;
            synth.cancel?.();
            done(id);
          };
          synth.speak(next);
        });
        return true;
      },
      // At once, and for good: nothing restarts by itself afterwards.
      cancel() {
        if (!current && !synth?.speaking && !synth?.pending) return;
        current = 0;
        synth?.cancel?.();
      },
    };
  }

  const api = {
    clean,
    createSpeaker,
    forSpeech,
    limit,
    pickVoice,
    sentences,
    tail: fallbackTail,
  };
  return api;
})();

if (typeof module !== "undefined") module.exports = speakModule;
else globalThis.speak = speakModule;
