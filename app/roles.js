const { createHash } = require("node:crypto");
const { lookupLimit } = require("./lookup");

// Roles (Phase 7C). A role is one more Claude request with its own prompt
// and its own reply shape, asked by local code inside the request that is
// already running for a task in the queue (app/task.js Tasks). There is no
// second engine: this file only decides whether to ask, counts, caches and
// checks. It never acts, never approves and holds no tool.
//
// - planner: before the first round of a long request with several parts,
//   it writes a short outline in words. Its reply has no step field; the
//   outline reaches the doer as untrusted data.
// - doer: the existing Claude round (app/intelligence/claude-client.js).
//   It is the only role whose reply may hold steps, and those steps go
//   through every check, review and the input lease as before.
// - reader: answers the question of one typed `watch` from one picture of
//   nine past moments. Its reply is an answer and nothing else, so nothing
//   in the picture can propose a step. No other role or round asks it.
// - researcher: searches the web once for a short question (D30). It is the
//   only role with a tool, Claude Code's own WebSearch, and its reply is an
//   answer and up to three names of sites. That reply ends the request.
// - chat: one answer in the chat window (D61, app/chat-host.js). It has no
//   task, so the chat asks its own Claude instance directly and not the Roles
//   below. Its reply is an answer, and whether the request needs the PC: that
//   only shows a card. Or it is one question for the researcher, which the chat
//   then asks once.
//
// - meeting and meetingNotes: one short answer to a question heard in a meeting,
//   and the notes at its end (MEET-6 to MEET-14, app/meeting.js). Like the chat
//   they have no task, so the meeting asks its own Claude instance. A reply is
//   words and nothing else: what was heard can't start or change anything.
//
// Rules (PRODUCT.md ROLE-1 to ROLE-9): no role starts another role (one
// request at a time, one level deep); a role can't raise a tier or lane,
// take the lease or approve, because nothing here can; each task has a
// request budget, a wall-time budget and its 20 rounds (each planner, reader
// and researcher request spends one); the same planner question is sent once
// and answered from a cache in memory, keyed by a hash of its content. Only
// the planner is cached.
// Requests run one at a time inside the one Claude slot the request already
// holds (queueClaude), so roles never add a request in flight.

const roleNames = Object.freeze(["planner", "doer", "reader", "researcher"]);
// The chat (CHAT-5). A longer answer is cut, and `cut` says so.
const chatLimits = Object.freeze({
  message: 40000,
  earlier: 60000,
  answer: 24000,
});
// What a message sent as “Use my PC” takes along: typed words, pasted text and
// Claude's last answer in Ask (CHAT-11). Nothing longer is cut: it is refused, or
// the answer stays out.
const pcLimits = Object.freeze({ text: 4000, pastes: 12000, answer: 8000 });
const chatLength = ({ text = "", pastes = [] }) =>
  pastes.reduce((sum, paste) => sum + paste.length, text.length);
// Every request a task may make to Claude, all roles together, and how long
// its requests may take in all. Only time spent waiting for Claude counts:
// time the person takes over a review never does.
const roleBudget = Object.freeze({ requests: 24, wallMs: 15 * 60 * 1000 });
const outlineLimits = Object.freeze({ items: 6, item: 160 });
const answerLimit = 8000;
// The reader's one picture: this many moments, 3 by 3 in reading order.
const sheetTiles = 9;
// The names of sites a search may give, and how long each may be.
const sourceLimits = Object.freeze({ items: 3, item: 80 });
const cacheKept = 32;
// Meeting help, in characters: a question (and its words), what was said before it,
// the typed topic, the words of one notes request, and what is kept of the replies.
const meetingLimits = Object.freeze({
  question: 600,
  questionWords: 60,
  heard: 1500,
  topic: 300,
  part: 40000,
  say: 140,
  points: 2,
  point: 90,
  notes: 6000,
});

class RoleError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "RoleError";
    this.code = code;
  }
}

// The words each budget stops a task with (the client shows them as a
// pause, like the 20-round limit).
const budgetWords = Object.freeze({
  requests:
    "Paused · This task made as many requests to Claude as it may. Ask to carry on.",
  time: "Paused · This task took as long as it may. Ask to carry on.",
  rounds: "Paused · Claude took 20 rounds without finishing. Ask to carry on.",
});

// Words that join parts of one request ("then", "after that").
const joiners =
  /\b(?:and then|then|after that|afterwards|next|finally)\b|[,;，；、]/giu;
const longRequest = 200;
// Whether a request is long enough to plan first: three or more parts, or
// a long request. "Open Notepad" and "open Notepad then type hello" are not.
function needsPlanner(objective) {
  if (typeof objective !== "string") return false;
  const text = objective.trim();
  if (!text) return false;
  if (text.length >= longRequest) return true;
  const parts = text
    .split(joiners)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length >= 3;
}

// The bar makes a link of https://…; found on the web, it stays text.
const unlinked = (text) =>
  text
    .replace(/https?:\/\//gi, "")
    .replace(/:\/\//g, ": ")
    .trim();

// One line, cut between two words.
const short = (line, most) => {
  if (line.length <= most) return line;
  const cut = line.slice(0, most - 1);
  return cut.replace(/\s+\S*$/, "").trimEnd() + "…";
};

const isObject = (value) =>
  !!value && typeof value === "object" && !Array.isArray(value);

// A reply of any role but the doer, checked by its own shape. Anything else (a step
// list, a tier, a lane, an approval) is refused whole. Strings stay strings:
// JSON inside one is never read.
// `lookup` says whether the chat's reply may ask for a web search.
function checkRoleReply(role, output, { lookup = false } = {}) {
  const bad = () =>
    new RoleError("reply", "A role’s answer wasn’t in the agreed form.");
  if (!isObject(output)) throw bad();
  const keys = Object.keys(output);
  if (role === "planner") {
    if (keys.length !== 1 || keys[0] !== "outline") throw bad();
    const list = output.outline;
    if (!Array.isArray(list) || list.length > outlineLimits.items) throw bad();
    if (!list.every((item) => typeof item === "string")) throw bad();
    const outline = list
      .map((item) => item.trim().slice(0, outlineLimits.item))
      .filter(Boolean);
    return Object.freeze({ outline: Object.freeze(outline) });
  }
  if (role === "reader") {
    if (keys.length !== 1 || typeof output.answer !== "string") throw bad();
    const answer = output.answer.trim().slice(0, answerLimit);
    if (!answer) throw bad();
    return Object.freeze({ answer });
  }
  if (role === "chat") {
    // `pc` says that it needs the PC. It only shows a card (CHAT-2).
    const { answer: words, pc = false, ...rest } = output;
    if (lookup && Object.hasOwn(rest, "lookup")) {
      if (typeof rest.lookup !== "string") throw bad();
      const question = rest.lookup.trim();
      delete rest.lookup;
      if (question) {
        // Alone, and short. Words around it are not an answer.
        if (Object.keys(rest).length || pc !== false) throw bad();
        if (question.length > lookupLimit) throw bad();
        return Object.freeze({ answer: "", cut: false, lookup: question });
      }
    }
    if (Object.keys(rest).length || typeof words !== "string") throw bad();
    if (typeof pc !== "boolean") throw bad();
    const answer = words.trim();
    if (!answer && !pc) throw bad();
    return Object.freeze({
      answer: answer.slice(0, chatLimits.answer),
      cut: answer.length > chatLimits.answer,
      ...(pc ? { pc } : {}),
    });
  }
  if (role === "meeting") {
    if (keys.length !== 1 || typeof output.answer !== "string") throw bad();
    // One line to say and at most two more, as plain text. Empty: small talk.
    const lines = unlinked(output.answer)
      .replace(/\*\*|`/g, "")
      .split(/[\r\n\u2028\u2029]+/)
      .map((line) =>
        line
          .replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")
          .replace(/\s+/g, " ")
          .trim(),
      )
      .filter(Boolean)
      .slice(0, 1 + meetingLimits.points);
    return Object.freeze({
      answer: lines
        .map((line, at) =>
          short(line, at ? meetingLimits.point : meetingLimits.say),
        )
        .join("\n"),
    });
  }
  if (role === "meetingNotes") {
    if (keys.length !== 1 || typeof output.notes !== "string") throw bad();
    const notes = unlinked(output.notes).slice(0, meetingLimits.notes);
    if (!notes) throw bad();
    return Object.freeze({ notes });
  }
  if (role === "researcher") {
    const { answer, sources } = output;
    if (keys.length !== 2 || typeof answer !== "string") throw bad();
    if (!Array.isArray(sources) || sources.length > sourceLimits.items)
      throw bad();
    if (!sources.every((name) => typeof name === "string")) throw bad();
    const plain = unlinked(answer);
    if (!plain) throw bad();
    return Object.freeze({
      answer: plain.slice(0, answerLimit),
      sources: Object.freeze(
        sources
          .map((name) =>
            unlinked(
              name
                .replace(/\s+/g, " ")
                .trim()
                .replace(/^https?:\/\/(?:www\.)?([^/?#\s]+).*$/i, "$1"),
            ).slice(0, sourceLimits.item),
          )
          .filter(Boolean),
      ),
    });
  }
  throw new RoleError("role", "Unknown role.");
}

// The content a planner question is cached by.
function contentKey(role, input) {
  const hash = createHash("sha256");
  hash.update(role);
  hash.update("\0");
  hash.update(
    JSON.stringify({
      objective: input?.objective ?? null,
      preferences: input?.preferences ?? null,
    }),
  );
  return hash.digest("hex");
}

// One set of role requests for one task's request. `provider` is the
// ClaudeCode provider (request(input, { signal, onText, onSent, role })).
// `charge` spends one of the task's rounds and answers false when none are left.
// `onRole(name | null)` says which role is working, for the task sheet.
// `cache` is a Map the caller may keep between requests.
class Roles {
  constructor({
    provider,
    charge,
    onRole,
    cache = new Map(),
    now = Date.now,
    budget = roleBudget,
  } = {}) {
    if (!provider || typeof provider.request !== "function")
      throw new RoleError("type", "Roles need a provider.");
    this.provider = provider;
    this.charge = typeof charge === "function" ? charge : () => true;
    this.onRole = typeof onRole === "function" ? onRole : () => {};
    this.cache = cache;
    this.now = now;
    this.budget = budget;
    this.requests = 0;
    this.spent = 0;
    this.active = null;
    // Requests actually sent, by role, for the measurement and the tests.
    this.sent = { planner: 0, doer: 0, reader: 0, researcher: 0 };
  }
  left() {
    return this.budget.wallMs - this.spent;
  }
  say(role) {
    try {
      this.onRole(role);
    } catch {}
  }
  // One request for `role`. Resolves with the checked reply, or the cached
  // one for the same planner content.
  // `tier` is the model tier the client chose (app/model-choice.js); it is
  // passed on as it is and changes nothing else here.
  // `onSent` is called once, when the reader's picture has gone.
  async ask(role, input, { signal, onText, onSent, tier } = {}) {
    if (!roleNames.includes(role)) throw new RoleError("role", "Unknown role.");
    // No role starts a role, and only one request runs at a time.
    if (this.active)
      throw new RoleError("nested", "Another role is still working.");
    const reads = role !== "doer";
    const kept = role === "planner";
    const key = kept ? contentKey(role, input) : null;
    if (kept && this.cache.has(key)) return this.cache.get(key);
    if (this.requests >= this.budget.requests)
      throw new RoleError("budget", budgetWords.requests);
    if (this.left() <= 0) throw new RoleError("budget", budgetWords.time);
    // Any other role's request spends one of the task's rounds, so roles are
    // no way around the 20 (the doer's rounds are spent by the client after
    // each batch, as before).
    if (reads && this.charge() === false)
      throw new RoleError("budget", budgetWords.rounds);
    const began = this.now();
    this.requests++;
    this.sent[role]++;
    this.active = role;
    const controller = new AbortController();
    const abort = () => controller.abort();
    if (signal?.aborted) controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    let late = false;
    const timer = setTimeout(
      () => {
        late = true;
        controller.abort();
      },
      Math.max(0, this.left()),
    );
    this.say(role);
    try {
      const reply = await this.provider.request(input, {
        signal: controller.signal,
        ...(reads ? { role } : {}),
        ...(kept ? {} : { onText }),
        ...(role === "reader" ? { onSent } : {}),
        ...(tier !== undefined ? { tier } : {}),
      });
      if (late) throw new RoleError("budget", budgetWords.time);
      if (!reads) return reply;
      // Checked again here, whatever the provider did.
      const { sawScreen, searched, words, pages, ...rest } = isObject(reply)
        ? reply
        : {};
      const checked = checkRoleReply(role, rest);
      if (role === "reader" && sawScreen !== true)
        throw new RoleError("blind", "The reader couldn’t see the picture.");
      // Whether a search really ran, as Aether saw it: never the reply's word.
      if (role === "researcher")
        return Object.freeze({ ...checked, searched: searched === true });
      if (!kept) return checked;
      this.cache.set(key, checked);
      while (this.cache.size > cacheKept)
        this.cache.delete(this.cache.keys().next().value);
      return checked;
    } catch (error) {
      if (late) throw new RoleError("budget", budgetWords.time);
      throw error;
    } finally {
      this.spent += Math.max(0, this.now() - began);
      clearTimeout(timer);
      signal?.removeEventListener("abort", abort);
      this.active = null;
      this.say(null);
    }
  }
  // The planner's outline, or null when the request doesn't need one.
  async plan({ objective, preferences } = {}, options) {
    if (!needsPlanner(objective)) return null;
    const reply = await this.ask(
      "planner",
      { objective, ...(preferences ? { preferences } : {}) },
      options,
    );
    return reply.outline.length ? reply.outline : null;
  }
}

module.exports = {
  Roles,
  RoleError,
  answerLimit,
  budgetWords,
  chatLength,
  chatLimits,
  checkRoleReply,
  contentKey,
  meetingLimits,
  needsPlanner,
  outlineLimits,
  pcLimits,
  roleBudget,
  roleNames,
  sheetTiles,
  sourceLimits,
};
