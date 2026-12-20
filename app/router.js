"use strict";

// The request router (D17, prompt 10 §01; PRODUCT ROUTE-1 to ROUTE-8).
// Plain code, no model: it decides which rung of the ladder handles the
// person's own words, and nothing else. It never decides an approval, a
// permission tier or a lane: those stay with the registry, the review window
// and app/task.js. It requires nothing, so it can't reach a model or the
// network. main.js passes the recognizers it already has, in `checks`.
//
// Rungs 0 to 4 use no network and no model. Claude handles what remains.
// Rungs 5 and 7 (Claude's fast and strongest models) map to 6 here: the
// Claude client picks the model tier for each round by the local rules in
// app/model-choice.js (R7, D17), so the router only says "Claude". Local model rungs (the eyes, the backup brain) don't
// exist yet: there is nothing to offer, so none is listed.

const rungs = Object.freeze(
  [
    { rung: 0, name: "stop", model: false, available: true },
    { rung: 1, name: "command", model: false, available: true },
    { rung: 2, name: "device", model: false, available: true },
    { rung: 3, name: "procedure", model: false, available: true },
    { rung: 4, name: "kept", model: false, available: true },
    { rung: 5, name: "claude-fast", model: true, available: false },
    { rung: 6, name: "claude", model: true, available: true },
    { rung: 7, name: "claude-strong", model: true, available: false },
  ].map((r) => Object.freeze(r)),
);

// Only what the person did themselves is routed: words they typed in the
// bar, words that were heard, or one of Aether's own buttons. A model's
// reply, screen text, a file, a web page or the clipboard is never a source.
const sources = Object.freeze(["typed", "heard", "button"]);
const requestKeys = new Set(["text", "source"]);
const forces = new Set(["auto", "claude"]);
const limit = 4000;

// "use Claude for this", before or after the request, in English, Korean
// and Chinese. The rest is the request.
const forceBefore =
  /^\s*(?:(?:please\s+)?(?:use|ask)\s+claude(?:\s+for\s+(?:this|it))?|claude\s*로|클로드\s*로|用\s*claude)\s*[:：,，]?\s+(?=\S)/iu;
const forceBefore2 =
  /^\s*(?:claude\s*로|클로드\s*로|用\s*claude)\s*[:：,，]\s*/iu;
const forceAfter =
  /\s*[,，]?\s*(?:(?:please\s+)?use\s+claude(?:\s+for\s+(?:this|it))?|claude\s*로\s*해\s*줘|用\s*claude)\s*[.!。！]?\s*$/iu;
function forced(text) {
  if (typeof text !== "string") return null;
  for (const pattern of [forceBefore2, forceBefore, forceAfter]) {
    const rest = text.replace(pattern, "");
    if (rest !== text && rest.trim()) return { text: rest.trim() };
  }
  return null;
}

// The parts of a sentence a built-in command might hide in: split at
// commas and at "and", "then", "and then", "after that" (and the Korean and
// Chinese words for them). A part is compared whole, like every command.
const joiners =
  /\s*(?:[,，;；]\s*(?:and\s+then|and|then|after\s+that)?|\s(?:and\s+then|and|then|after\s+that)\s|그리고|그\s?다음에?|然后|再)\s*/iu;
function clauses(text) {
  return String(text)
    .split(joiners)
    .map((part) => part.trim())
    .filter(Boolean);
}

function result(rung, why, text, extra = {}) {
  return { rung, name: rungs[rung].name, why, text, ...extra };
}

// One request, one rung, and why. `checks` are main.js's recognizers, each
// called with the words only. `options.force` is the Settings force
// ("auto" or "claude"); `options.call` is a Device sheet button's own tool.
function route(request, checks, options = {}) {
  if (!request || typeof request !== "object" || Array.isArray(request))
    throw new TypeError("A request is the person's words and where from.");
  for (const key of Object.keys(request))
    if (!requestKeys.has(key)) throw new TypeError("Unknown request field.");
  const force = options.force ?? "auto";
  if (!forces.has(force)) throw new TypeError("Unknown router force.");
  if (!sources.includes(request.source))
    return { rung: null, why: "not-yours" };
  if (typeof request.text !== "string" || request.text.length > limit)
    throw new TypeError("A request is text of 4,000 characters at most.");
  if (!request.text.trim()) return { rung: null, why: "empty" };
  // A button's own call is the device rung, and its words are only a label.
  if (request.source === "button") {
    if (!options.call) return { rung: null, why: "not-yours" };
    return result(2, "button", request.text, { hit: options.call });
  }
  const words = forced(request.text);
  const text = words ? words.text : request.text;
  // Rung 0 is always first, whatever is forced.
  const stop = checks.stop(text);
  if (stop) return result(0, "stop", text, { hit: stop });
  if (words || force === "claude") return result(6, "forced", text);
  const numbers = checks.numbers(text);
  if (numbers !== undefined && numbers !== null && numbers !== false)
    return result(1, "numbers", text, { hit: { numbers } });
  const command = checks.command(text);
  if (command) return result(1, "command", text, { hit: command });
  const device = checks.device(text);
  if (device) return result(2, "device", text, { hit: device });
  if (checks.procedure(text)) return result(3, "procedure", text);
  const kept = checks.kept(text);
  if (kept) return result(4, "kept", text, { hit: kept });
  // Pointing reads control names on this computer; with no single match it
  // goes on to Claude, as before.
  const point = checks.point(text);
  if (point)
    return {
      ...result(1, "point", text, { hit: point }),
      name: "point",
      then: 6,
    };
  // A sentence made only of whole built-in commands ("volume up and open
  // Notepad") could be several local commands or one task for Claude: ask
  // one short question, never a guess and never a silent send. A command
  // that is only part of a bigger request ("open my downloads and sort
  // them") is that bigger request, for Claude; it never runs on its own.
  // `checks.peek`, when given, looks without using up a follow-up.
  const parts = clauses(text);
  const like = checks.peek ?? checks.command;
  if (
    parts.length > 1 &&
    parts.every((part) => like(part) || checks.device(part))
  )
    return { rung: null, why: "ask", text, ask: { local: parts[0] } };
  return result(6, "remains", text);
}

// How many requests each rung handled, for the trace and perf. Numbers
// only: never words.
class Counts {
  constructor() {
    this.clear();
  }
  clear() {
    this.byRung = Array(rungs.length).fill(0);
    this.asked = 0;
    this.refused = 0;
  }
  add(routed) {
    if (Number.isInteger(routed?.rung) && routed.rung in this.byRung)
      this.byRung[routed.rung]++;
    else if (routed?.why === "ask") this.asked++;
    else this.refused++;
  }
  view() {
    const routed = this.byRung.reduce((a, b) => a + b, 0);
    const total = routed + this.asked;
    const local = this.byRung.slice(0, 5).reduce((a, b) => a + b, 0);
    return {
      total,
      byRung: [...this.byRung],
      asked: this.asked,
      refused: this.refused,
      localShare: total ? local / total : 0,
    };
  }
}

module.exports = { route, rungs, sources, Counts, clauses, forced };
