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

const plain = (text) =>
  String(text)
    .toLowerCase()
    .replaceAll("’", "'")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/[.!?。！？]+$/u, "")
    .trim()
    .replace(/^(?:hey )?a?ether,? /u, "")
    .replace(/^please,? /u, "")
    .replace(/,? please$/u, "");

// Whole phrases only, as for every built-in command. None of them approves.
const controlWords = {
  stop: [
    "stop",
    "cancel",
    "stop it",
    "stop that",
    "cancel it",
    "cancel that",
    "never mind",
    "nevermind",
    "forget it",
    "그만",
    "그만해",
    "취소",
    "됐어",
    "停止",
    "停",
    "取消",
    "算了",
  ],
  pause: [
    "pause",
    "pause it",
    "pause that",
    "pause the task",
    "hold on",
    "wait",
    "일시 정지",
    "잠깐",
    "暂停",
    "暫停",
    "等一下",
  ],
  resume: [
    "resume",
    "carry on",
    "continue",
    "keep going",
    "계속",
    "계속해",
    "继续",
    "繼續",
  ],
  skip: [
    "skip",
    "skip it",
    "skip that",
    "skip this step",
    "건너뛰기",
    "跳过",
    "跳過",
  ],
  slower: ["slower", "slow down", "go slower", "천천히", "慢一点", "慢一點"],
  undo: [
    "undo",
    "undo it",
    "undo that",
    "되돌리기",
    "실행 취소",
    "撤销",
    "復原",
  ],
};
const controlMap = new Map();
for (const [act, list] of Object.entries(controlWords))
  for (const words of list) controlMap.set(words, act);
function control(text) {
  if (typeof text !== "string") return null;
  const act = controlMap.get(plain(text));
  return act ? { act } : null;
}

// "new task" on its own switches the last join back to a task of its own.
const separateWords = new Set([
  "new task",
  "a new task",
  "새 작업",
  "新任务",
  "新任務",
]);
const separate = (text) =>
  typeof text === "string" && separateWords.has(plain(text));
const newTaskBefore = /^\s*(?:new task|새 작업|新任务|新任務)\s*[:：,，]\s*/iu;

// An instruction that ends open: a trailing "and", "and then", ", then",
// ", after that" or comma, and the Korean and Chinese words for them. A
// complete phrase that happens to end in "after that" or "then" isn't.
const openEnd =
  /(?:\band(?:\s+then)?|[,，]\s*(?:and\s+)?then|[,，]\s*after\s+that|[,，、]|그리고|그\s?다음에|然后|然後|还有|還有)\s*$/iu;
const open = (text) =>
  typeof text === "string" && openEnd.test(String(text).trim());

// Cues that point back at a task, in order: a change, a follow-on, more.
const backRef =
  /\b(?:it|that|this|them|those|there|the result)\b|그거|그것|이거|거기|它|那个|這個|那個|这个/iu;
const cues = [
  [
    kinds.AMEND,
    /^(?:(no|nope|not that|actually)\b|(아니|말고)|(不对|不對|不是|不要))|\b(instead|the other (?:one|folder|file|window|way))\b|(대신|다른)|(换成|換成|改成|另一个|另一個)/iu,
  ],
  [
    kinds.NEXT,
    /^(?:(now|next|then|after that|and then)\b|(이제|그다음|다음에)|(然后|然後|现在|現在|接着|接著))/iu,
    backRef,
  ],
  [
    kinds.CONTINUE,
    /^(?:(and|also|plus)\b|(그리고|또)|(还有|還有|也|另外|而且))|\b(make it|do it|the same|another one|again|too|as well)\b/iu,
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

// The person's own tasks a new utterance could join: those that are live
// (running, paused or waiting); if none, the one that ended last, under
// `sameTaskMinutes` ago (2 unless the person changes it) and after the
// floor (the emergency stop or a private session).
function candidates(context) {
  const own = context.tasks.filter((task) => task.own === true);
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
function joinWords(sorted, text) {
  if (!joins.has(sorted?.kind) || typeof sorted.objective !== "string")
    return text;
  return `${joinLead[sorted.kind]} “${sorted.objective}”. The new words: ${text}`;
}

module.exports = {
  sort,
  contextOf,
  joinWords,
  kinds,
  joins,
  control,
  open,
  separate,
  candidates,
  Answers,
};
