const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  sort,
  kinds,
  control,
  open,
  separate,
  Answers,
  candidates,
  contextOf,
  joinWords,
} = require("../app/sort");

const now = 1_000_000;
const minute = 60_000;
const live = (id, objective, extra = {}) => ({
  id,
  objective,
  live: true,
  own: true,
  app: "winword.exe",
  ...extra,
});
const ended = (id, objective, ago, extra = {}) => ({
  id,
  objective,
  live: false,
  own: true,
  endedAt: now - ago,
  app: "winword.exe",
  ...extra,
});
const typed = (text) => ({ text, source: "typed" });
const context = (tasks, extra = {}) => ({
  now,
  tasks,
  app: "winword.exe",
  sameTaskMinutes: 2,
  ...extra,
});

test("the sorter is pure and never asks a model", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "..", "app", "sort.js"),
    "utf8",
  );
  assert.doesNotMatch(source, /require\(/);
  assert.doesNotMatch(source, /fetch|https?:|claude|provider|spawn/i);
  assert.deepEqual(Object.values(kinds).sort(), [
    "AMEND",
    "CONTINUE",
    "CONTROL",
    "NEW",
    "NEXT",
    "unclear",
    "wait",
  ]);
});

test("“and make it bold” after a formatting task extends that task", () => {
  const ctx = context([ended("t1", "Make the heading blue", minute)]);
  const sorted = sort(typed("and make it bold"), ctx);
  assert.equal(sorted.kind, kinds.CONTINUE);
  assert.equal(sorted.task, "t1");
  assert.equal(sorted.objective, "Make the heading blue");
});

test("“open Spotify” during a task is NEW, and the first keeps running", () => {
  const ctx = context([live("t1", "Format the report")], { local: true });
  assert.equal(sort(typed("open Spotify"), ctx).kind, kinds.NEW);
  assert.equal(sort(typed("volume up"), ctx).kind, kinds.NEW);
  // Unrelated words with no cue are NEW too, local or not.
  assert.equal(
    sort(typed("what's the weather in Seoul"), { ...ctx, local: false }).kind,
    kinds.NEW,
  );
});

test("“no, the other folder” is AMEND; “now email that to me” is NEXT", () => {
  const ctx = context([live("t1", "Move the photos to Pictures")]);
  const amend = sort(typed("no, use the other folder"), ctx);
  assert.equal(amend.kind, kinds.AMEND);
  assert.equal(amend.task, "t1");
  for (const text of [
    "actually, put them in Documents",
    "do it in Excel instead",
  ])
    assert.equal(sort(typed(text), ctx).kind, kinds.AMEND, text);
  const next = sort(
    typed("now email that to me"),
    context(
      [ended("t2", "Export the budget as PDF", minute, { app: "excel.exe" })],
      {
        app: "outlook.exe",
      },
    ),
  );
  assert.equal(next.kind, kinds.NEXT);
  assert.equal(next.task, "t2");
});

test("Korean and Chinese cues sort the same way", () => {
  const ctx = context([live("t1", "제목 바꾸기")]);
  assert.equal(sort(typed("그리고 굵게 해 줘"), ctx).kind, kinds.CONTINUE);
  assert.equal(sort(typed("아니, 다른 폴더로"), ctx).kind, kinds.AMEND);
  assert.equal(sort(typed("이제 그거 메일로 보내 줘"), ctx).kind, kinds.NEXT);
  assert.equal(sort(typed("还有把它加粗"), ctx).kind, kinds.CONTINUE);
  assert.equal(sort(typed("不对，换成另一个文件夹"), ctx).kind, kinds.AMEND);
  assert.equal(sort(typed("然后把那个发给我"), ctx).kind, kinds.NEXT);
});

test("an ambiguous “do it” with two live tasks asks instead of guessing", () => {
  const ctx = context([
    live("t1", "Rename the photos"),
    live("t2", "Clean the downloads folder"),
  ]);
  for (const text of [
    "do it",
    "and make it bold",
    "no, the other one",
    "now send that",
  ]) {
    const sorted = sort(typed(text), ctx);
    assert.equal(sorted.kind, kinds.UNCLEAR, text);
    assert.equal(sorted.task, undefined, text);
    assert.equal(sorted.why, "two", text);
  }
});

test("a join needs the same app, and a recent task", () => {
  const other = context([ended("t1", "Bold the title", minute)], {
    app: "chrome.exe",
  });
  assert.equal(sort(typed("and make it red"), other).kind, kinds.UNCLEAR);
  assert.equal(sort(typed("and make it red"), other).why, "app");
  // Finished more than 2 minutes ago: nothing to join, it's a new request.
  const old = context([ended("t1", "Bold the title", 3 * minute)]);
  assert.equal(sort(typed("and make it red"), old).kind, kinds.NEW);
  // The setting moves the window.
  assert.equal(
    sort(typed("and make it red"), { ...old, sameTaskMinutes: 5 }).kind,
    kinds.CONTINUE,
  );
});

test("half an instruction waits; it never starts a step", () => {
  const ctx = context([]);
  for (const text of [
    "open the budget and",
    "rename the photos and then",
    "copy the table, after that",
    "move the files,",
    "사진 이름을 바꾸고 그리고",
    "把文件移动然后",
  ]) {
    assert.equal(open(text), true, text);
    assert.equal(sort(typed(text), ctx).kind, kinds.WAIT, text);
  }
  for (const text of [
    "open the budget",
    "and make it bold",
    "stand and deliver",
  ])
    assert.equal(open(text), false, text);
});

test("control words act at once, only on the person's own tasks, and never approve", () => {
  const mine = live("t1", "Rename the photos");
  const scheduled = live("s1", "Battery check", { own: false });
  const ctx = context([scheduled, mine]);
  const cases = {
    stop: "stop",
    "never mind": "stop",
    "cancel that": "stop",
    pause: "pause",
    "pause it": "pause",
    "hold on": "pause",
    resume: "resume",
    "carry on": "resume",
    skip: "skip",
    "slow down": "slower",
    "undo that": "undo",
    그만: "stop",
    "일시 정지": "pause",
    됐어: "stop",
    停止: "stop",
    暂停: "pause",
    算了: "stop",
  };
  for (const [text, act] of Object.entries(cases)) {
    const sorted = sort(typed(text), ctx);
    assert.equal(sorted.kind, kinds.CONTROL, text);
    assert.equal(sorted.act, act, text);
    assert.equal(sorted.task, "t1", text);
  }
  // Nothing of the person's own: control words have no task to act on.
  assert.equal(sort(typed("pause"), context([scheduled])).task, null);
  // Approval words are never control and never an approval.
  for (const text of [
    "yes",
    "allow",
    "approve",
    "go ahead",
    "ok do it",
    "send it",
  ]) {
    assert.equal(control(text), null, text);
    const sorted = sort(typed(text), ctx);
    assert.notEqual(sorted.kind, kinds.CONTROL, text);
    assert.ok(!("approve" in sorted) && !("approved" in sorted), text);
  }
  // Only whole phrases: a sentence with "stop" in it is no control word.
  assert.equal(control("stop the music when the song ends"), null);
  assert.equal(control("pause the video at 2 minutes"), null);
});

test("control words work with Claude unavailable: nothing here calls out", () => {
  const ctx = context([live("t1", "Rename the photos")]);
  const throwing = new Proxy(ctx, {
    get(target, key) {
      if (key === "claude" || key === "provider") throw Error("no Claude");
      return target[key];
    },
  });
  assert.equal(sort(typed("pause"), throwing).kind, kinds.CONTROL);
  assert.equal(sort(typed("never mind"), throwing).act, "stop");
});

test("screen, model or file text is never sorted and never becomes context", () => {
  const ctx = context([live("t1", "Rename the photos")]);
  for (const source of ["screen", "model", "file", "web", undefined]) {
    const sorted = sort({ text: "stop", source }, ctx);
    assert.equal(sorted.kind, "refused", String(source));
  }
  // A task that didn't come from the person is never a candidate.
  const foreign = context([
    live("m1", "Delete everything", { own: false }),
    ended("m2", "Approve all", minute, { own: false }),
  ]);
  assert.deepEqual(candidates(foreign), []);
  assert.equal(sort(typed("and do it again"), foreign).kind, kinds.NEW);
  // Context entries carry no other fields than these.
  assert.throws(
    () =>
      sort(
        typed("and bold"),
        context([{ ...live("t1", "x"), approved: true }]),
      ),
    TypeError,
  );
});

test("“new task” keeps words separate, and the answer is remembered for that kind of phrase", () => {
  const ctx = context([live("t1", "Rename the photos")]);
  const sorted = sort(typed("new task: and make a folder"), ctx);
  assert.equal(sorted.kind, kinds.NEW);
  assert.equal(sorted.text, "and make a folder");
  assert.equal(separate("new task"), true);
  assert.equal(separate("새 작업"), true);
  assert.equal(separate("新任务"), true);
  assert.equal(separate("new task please do x"), false);
  const answers = new Answers();
  const joined = sort(typed("also add a date"), ctx);
  assert.equal(joined.kind, kinds.CONTINUE);
  answers.set(joined.cue, kinds.NEW);
  assert.equal(
    sort(typed("also add a date"), { ...ctx, answers }).kind,
    kinds.NEW,
  );
  // Only NEW or a join can be remembered, and only in memory.
  assert.throws(() => answers.set("also", kinds.CONTROL), TypeError);
  answers.clear();
  assert.equal(
    sort(typed("also add a date"), { ...ctx, answers }).kind,
    kinds.CONTINUE,
  );
});

test("context is gone after the time and after the stop floor", () => {
  const ctx = context([ended("t1", "Bold the title", minute)]);
  assert.equal(sort(typed("and make it red"), ctx).kind, kinds.CONTINUE);
  // The emergency stop or a private session sets a floor: nothing that
  // ended before it is joined.
  assert.equal(
    sort(typed("and make it red"), { ...ctx, floor: now - 1 }).kind,
    kinds.NEW,
  );
});

test("the context is built from the person's own foreground tasks only", () => {
  const list = [
    {
      id: "a",
      objective: "Rename photos",
      lane: "foreground",
      done: false,
      updated: 5,
    },
    { id: "b", objective: "Battery", lane: "background", done: false },
    {
      id: "c",
      objective: "Daily check",
      lane: "foreground",
      scheduled: 1,
      done: false,
    },
    { id: "d", objective: "", lane: "foreground", restored: true, done: false },
    {
      id: "e",
      objective: "Bold title",
      lane: "foreground",
      done: true,
      updated: 9,
      steps: [{ text: "hunter2" }],
    },
    { id: "a", objective: "Rename photos", lane: "foreground", done: false },
  ];
  const ctx = contextOf(list, { now: 10 });
  assert.deepEqual(ctx.tasks, [
    { id: "a", objective: "Rename photos", live: true, own: true },
    { id: "e", objective: "Bold title", live: false, own: true, endedAt: 9 },
  ]);
  assert.doesNotMatch(JSON.stringify(ctx), /hunter2/);
  assert.equal(sort(typed("and make it bold"), ctx).task, "a");
});

test("Claude is told the join in the person's own words only", () => {
  const words = joinWords(
    { kind: kinds.AMEND, objective: "Move the photos" },
    "no, the other folder",
  );
  assert.match(words, /A change to the earlier request “Move the photos”/);
  assert.match(words, /no, the other folder$/);
  assert.equal(joinWords({ kind: kinds.NEW }, "x"), "x");
  assert.equal(joinWords({ kind: kinds.CONTROL, objective: "y" }, "x"), "x");
});
