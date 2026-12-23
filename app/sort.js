"use strict";

// Sorting what the person says (D20, prompt 12; PRODUCT SORT-1 to SORT-8).
// Each new thing they say is CONTINUE (more detail for the same job), AMEND
// (a change to it), NEXT (a follow-on that uses its result), NEW (an
// unrelated job) or CONTROL (stop, pause, slower, skip, undo). Local cues
// only, no model: when the cues aren't clear the answer is `unclear` and
// the bar asks, never a guess. Half an instruction is `wait`.
//
// It requires nothing, keeps nothing and never approves anything. The task
// context it is given is the person's own tasks, from memory only; text from
// the screen, a file, a web page or a model is never sorted and never part
// of what they "said".

const kinds = Object.freeze({
  CONTINUE: "CONTINUE",
  AMEND: "AMEND",
  NEXT: "NEXT",
  NEW: "NEW",
  CONTROL: "CONTROL",
  UNCLEAR: "unclear",
  WAIT: "wait",
});
const joins = new Set([kinds.CONTINUE, kinds.AMEND, kinds.NEXT]);
const sources = new Set(["typed", "heard"]);
const contextKeys = new Set([
  "now",
  "tasks",
  "app",
  "sameTaskMinutes",
  "local",
  "answers",
  "floor",
]);
const taskKeys = new Set(["id", "objective", "live", "own", "endedAt", "app"]);
const minute = 60_000;

// What people put round a request without meaning anything by it. The app's
// name before the rename to Aether (D23) still works. Workflows also accept
// these prefixes but their values are case-sensitive.
function withoutCommandPrefix(input) {
  return input
    .replace(/^(?:hey,?\s+)?(?:a?ether|sky\s*fall|open\s*sky),?\s+/i, "")
    .replace(/^(?:(?:please|pls|plz),?\s+)?(?:can|could)\s+(?:you|u)\s+/i, "")
    .replace(/^(?:please|pls|plz),?\s+/i, "");
}
// The person's words without that, with case kept, for a name. spoken() is the
// same in small letters, for comparing whole phrases.
function asSaid(input) {
  const text = input
    .trim()
    .replace(/[.!?。！？]+$/u, "")
    .trim()
    .replace(/\s+/g, " ");
  return withoutCommandPrefix(text).replace(/,? (?:please|pls|plz)$/i, "");
}
const spoken = (input) => asSaid(input.toLowerCase());

// Whole phrases only, as for every built-in command. None of them approves.
const controlWords = {
  stop: [
    "nvm",
    "never mind",
    "nevermind",
    "forget it",
    "leave it",
    "shut up",
    "enough",
    "that's enough",
    "thats enough",
  ],
  pause: [
    "pause",
    "pause it",
    "pause that",
    "pause the task",
    "hold on",
    "wait",
  ],
  resume: ["resume", "carry on", "continue", "keep going"],
  skip: ["skip", "skip it", "skip that", "skip this step"],
  slower: ["slower", "slow down", "go slower"],
  undo: ["undo", "undo it", "undo that"],
};
const controlMap = new Map();
for (const [act, list] of Object.entries(controlWords))
  for (const words of list) controlMap.set(words, act);
// “Stop doing that”, “cancel everything”: a stop word and nothing that it could
// be about but Aether's own work. “Stop the music” names something else.
const halting =
  /^(?:stop+|cancel|halt|abort|quit)(?:,? (?:stop+|cancel|it|that|this|all|everything|the|tasks?|now|right|there|here|immediately|asap|already|for|me|aether|what|whatever|you|you're|youre|u|are|doing|working|writing|typing|talking|clicking|scrolling|pressing|moving|mouse|please|pls|bro|dude))*$/u;
const controlOf = (said) =>
  controlMap.get(said) ?? (halting.test(said) ? "stop" : undefined);
// “Ok stop”, “wait, stop” and “stop now” are the bare word. In the queue such a
// phrase would wait while Aether types on (QUEUE-1).
const before = /^(?:(?:hey|oh|ok|okay|no|wait|just),? )+(?=\S)/u;
const after = /(?:,? (?:now|right now|already|bro))+$/u;
function control(text) {
  if (typeof text !== "string") return null;
  const said = spoken(text.replaceAll("’", "'"));
  const act =
    controlOf(said) ??
    controlOf(spoken(said.replace(before, "").replace(after, "")));
  return act ? { act } : null;
}

// "new task" on its own switches the last join back to a task of its own.
const separateWords = new Set(["new task", "a new task"]);
const separate = (text) =>
  typeof text === "string" && separateWords.has(spoken(text));
const newTaskBefore = /^\s*new task\s*[:：,，]\s*/iu;

// An instruction that ends open: a trailing "and", "and then", ", then",
// ", after that" or comma. A complete phrase that happens to end in "after
// that" or "then" isn't.
const openEnd =
  /(?:\band(?:\s+then)?|[,，]\s*(?:and\s+)?then|[,，]\s*after\s+that|[,，、])\s*$/iu;
const open = (text) =>
  typeof text === "string" && openEnd.test(String(text).trim());

// Cues that point back at a task, in order: a change, a follow-on, more.
const backRef = /\b(?:it|that|this|them|those|there|the result)\b/iu;
const cues = [
  [
    kinds.AMEND,
    /^(no|nope|not that|actually)\b|\b(instead|the other (?:one|folder|file|window|way))\b/iu,
  ],
  [kinds.NEXT, /^(now|next|then|after that|and then)\b/iu, backRef],
  [
    kinds.CONTINUE,
    /^(and|also|plus)\b|\b(make it|do it|the same|another one|again|too|as well)\b/iu,
  ],
  // Short follow-ups that say nothing by themselves. Kept narrow: “why is my
  // laptop slow” is a new question.
  [
    kinds.AMEND,
    /^(?:(?:much|even|a bit|a little) )?(shorter|simpler)(?: (?:version|words|one|please|pls))*[.!]*$/iu,
  ],
  [kinds.CONTINUE, /^(retry)(?:\s+\S+){0,2}$/iu],
  [
    kinds.NEXT,
    /^((?:(?:are|r) )?(?:you|u) sure)(?: (?:about (?:it|that|this)|bro|though))*[?!.]*$/iu,
  ],
  // “Type hello in notepad” is whole by itself (CMD-4); “type it in notepad” isn't.
  [kinds.NEXT, /^(type (?:it|that|this|them)) (?:in|into|on)\b/iu],
  [kinds.NEXT, /^(explain (?:it|that)|show (?:me )?the steps|more like)\b/iu],
  [
    kinds.NEXT,
    /^(the (?:top|first|second|last) one|what about)\b(?:\s+\S+){0,3}$/iu,
  ],
  [
    kinds.NEXT,
    /^(why)(?!\s+(?:is|are|am|was|were|do|does|did|has|have|can|will|won.?t|isn.?t|aren.?t|don.?t|doesn.?t|didn.?t|can.?t)\b(?!.*\b(?:it|that|this)\b))(?:\s+\S+){0,3}$/iu,
  ],
];
function cue(text) {
  for (const [kind, pattern, needs] of cues) {
    const match = pattern.exec(text);
    if (!match) continue;
    if (needs && !needs.test(text)) continue;
    const word = match.slice(1).find(Boolean) ?? match[0];
    return { kind, cue: word.toLowerCase().trim() };
  }
  return null;
}

function checkContext(context) {
  if (!context || typeof context !== "object")
    throw new TypeError("Sorting needs the task context.");
  for (const key of Object.keys(context))
    if (!contextKeys.has(key)) throw new TypeError("Unknown context field.");
  if (!Array.isArray(context.tasks))
    throw new TypeError("The context's tasks are a list.");
  for (const task of context.tasks) {
    for (const key of Object.keys(task))
      if (!taskKeys.has(key)) throw new TypeError("Unknown task field.");
    if (typeof task.id !== "string" || typeof task.objective !== "string")
      throw new TypeError("A task in the context has an id and objective.");
  }
}

// A thank you is no job, so nothing joins it.
const thanks =
  /^(?:(?:ok|okay|k|thanks?|thank you|thx|ty|cool|nice|great|good|perfect|awesome|alright|got it|so much|a lot|bro|man|dude|lol)[ ,!.]*)+$/iu;
// Words that only ask for the same once more add nothing to what came before.
const bare = (words) =>
  /^(?:(?:do it |try )?again|retry|another one|once more)$/u.test(
    spoken(words),
  );
// What a request that joins `was` brings along, oldest first: the first request,
// which holds the subject, and the newest three.
function chain(was) {
  const said = [...(was.before ?? []), was.objective].filter(
    (words, index) => index === 0 || !bare(words),
  );
  return said.length > 4 ? [said[0], ...said.slice(-3)] : said;
}

// The person's own tasks a new utterance could join: those that are live
// (running, paused or waiting); if none, the one that ended last, under
// `sameTaskMinutes` ago (2 unless the person changes it) and after the
// floor (the emergency stop or a private session).
function candidates(context) {
  const own = context.tasks.filter(
    (task) => task.own === true && !thanks.test(task.objective),
  );
  const living = own.filter((task) => task.live === true);
  if (living.length) return living;
  const window = (context.sameTaskMinutes ?? 2) * minute;
  const recent = own
    .filter(
      (task) =>
        Number.isFinite(task.endedAt) &&
        context.now - task.endedAt <= window &&
        task.endedAt > (context.floor ?? -Infinity),
    )
    .sort((a, b) => b.endedAt - a.endedAt);
  return recent.slice(0, 1);
}

function sort(utterance, context) {
  if (!utterance || !sources.has(utterance.source)) return { kind: "refused" };
  if (typeof utterance.text !== "string" || !utterance.text.trim())
    return { kind: "refused" };
  checkContext(context);
  const text = utterance.text.trim();
  // Control words at once. They act on the person's own task in front, or
  // on nothing; never on a scheduled, autonomous or model-made one.
  const word = control(text);
  if (word) {
    const mine = context.tasks.filter((t) => t.own === true && t.live === true);
    return { kind: kinds.CONTROL, act: word.act, task: mine[0]?.id ?? null };
  }
  // A clear built-in command is NEW and never disturbs the current task.
  if (context.local === true) return { kind: kinds.NEW, text };
  if (open(text)) return { kind: kinds.WAIT, text };
  // The person's own answer: "new task: …".
  const rest = text.replace(newTaskBefore, "");
  if (rest !== text) return { kind: kinds.NEW, text: rest, cue: "new-task" };
  const found = cue(text);
  if (!found) return { kind: kinds.NEW, text };
  // An earlier answer for this kind of phrase.
  const remembered = context.answers?.get?.(found.cue);
  if (remembered === kinds.NEW)
    return { kind: kinds.NEW, text, cue: found.cue };
  const fits = candidates(context);
  if (!fits.length) return { kind: kinds.NEW, text, cue: found.cue };
  if (fits.length > 1)
    return { kind: kinds.UNCLEAR, why: "two", text, cue: found.cue };
  const [task] = fits;
  // More detail or a change belongs to the same app; a follow-on needn't.
  if (
    found.kind !== kinds.NEXT &&
    task.app &&
    context.app &&
    task.app !== context.app
  )
    return { kind: kinds.UNCLEAR, why: "app", text, cue: found.cue };
  return {
    kind: found.kind,
    text,
    cue: found.cue,
    task: task.id,
    objective: task.objective,
  };
}

// The person's answers to "add to it, or a new task?", per kind of phrase.
// Memory only, bounded, cleared with the context.
class Answers {
  constructor(limit = 50) {
    this.limit = limit;
    this.map = new Map();
  }
  set(cueWord, kind) {
    if (typeof cueWord !== "string" || !cueWord)
      throw new TypeError("An answer is for a cue.");
    if (kind !== kinds.NEW && !joins.has(kind))
      throw new TypeError("An answer is a new task or a join.");
    this.map.delete(cueWord);
    this.map.set(cueWord, kind);
    while (this.map.size > this.limit)
      this.map.delete(this.map.keys().next().value);
  }
  get(cueWord) {
    return this.map.get(cueWord);
  }
  clear() {
    this.map.clear();
  }
}

// The task context from app/task.js's tasks, as main.js holds them: the
// person's own foreground tasks only (not scheduled, not brought back after
// a restart), and only their id, words, whether they are live and when they
// ended. Nothing else from a task is read.
// A typed watch (WATCH-11) can't be joined, and nothing before it either: “and
// who scored it?” after one isn't about the request before that.
function contextOf(list, options = {}) {
  const tasks = [];
  const seen = new Set();
  let { floor } = options;
  for (const task of list) {
    if (!task || seen.has(task.id)) continue;
    seen.add(task.id);
    if (task.watched) {
      // Everything else ended before a watch that is still going.
      floor = Math.max(floor ?? -Infinity, task.done ? task.updated : Infinity);
      continue;
    }
    if (task.lane !== "foreground" || task.scheduled != null || task.restored)
      continue;
    // One from the chat window belongs to its own chat (SORT-2).
    if (task.chat) continue;
    if (typeof task.objective !== "string" || typeof task.id !== "string")
      continue;
    tasks.push({
      id: task.id,
      objective: task.objective,
      live: !task.done,
      own: true,
      ...(task.done && Number.isFinite(task.updated)
        ? { endedAt: task.updated }
        : {}),
    });
  }
  return { ...options, ...(floor === undefined ? {} : { floor }), tasks };
}

// What the brain is told about a join: the person's earlier words and their
// new ones, both theirs. Never screen text, never a model's words.
const joinLead = {
  [kinds.CONTINUE]: "More detail for the earlier request",
  [kinds.AMEND]: "A change to the earlier request",
  [kinds.NEXT]: "A follow-on that uses the result of the earlier request",
};
// A joined request that joined one itself brings that one along (`before`, oldest
// first), or “now type it in Word” would lose what “it” is. The newest words
// matter most, so older ones make room: a request holds 5,000 letters.
// The very first one says what it is all about, so it comes before those between.
const joinRoom = 4700;
const joiner = "”, then “";
function joinWords(sorted, text) {
  if (!joins.has(sorted?.kind) || typeof sorted.objective !== "string")
    return text;
  let room = Math.max(200, joinRoom - text.length);
  const [first, ...later] = sorted.before ?? [];
  const said = [sorted.objective.slice(0, room)];
  room -= said[0].length + joiner.length;
  const start = first?.length <= room ? [first] : [];
  if (start.length) room -= first.length + joiner.length;
  for (const words of later.toReversed()) {
    room -= words.length + joiner.length;
    if (room < 0) break;
    said.unshift(words);
  }
  const all = [...start, ...said].join(joiner);
  return `${joinLead[sorted.kind]} “${all}”. The new words: ${text}`;
}

module.exports = {
  sort,
  contextOf,
  joinWords,
  chain,
  kinds,
  joins,
  control,
  asSaid,
  spoken,
  withoutCommandPrefix,
  open,
  separate,
  candidates,
  Answers,
};
