// Where the playtest fixes of 2026-12-22 meet: follow-ups (SORT-2) that are
// typed into an app (CMD-4) or carried on after a pause. Fakes only.
const test = require("node:test");
const assert = require("node:assert/strict");
const { sort, kinds } = require("../app/sort");
const { loadMain, lastEnd, until, desk } = require("./fixtures/main-harness");
const { errors, ProviderError } = require("../app/intelligence/provider");

test("“type it in notepad” keeps what “it” is, without a “now”", () => {
  const context = {
    now: 1000,
    tasks: [{ id: "t", objective: "Write a poem", own: true, endedAt: 900 }],
  };
  const kind = (text) => sort({ text, source: "typed" }, context).kind;
  for (const text of ["type it in notepad", "Type that into word"])
    assert.equal(kind(text), kinds.NEXT, text);
  for (const text of ["type hello in notepad", "type it was fun in notepad"])
    assert.equal(kind(text), kinds.NEW, text);
});

test("Carry on and Try again keep the subject of a follow-up", async (t) => {
  const asked = [];
  let fail = null;
  const main = loadMain(t, {
    platform: "win32",
    driver: desk(),
    request: ({ objective }) => {
      asked.push(objective);
      if (fail === "after" && asked.length === 2)
        return {
          answer: "",
          steps: [{ action: "open", text: "downloads", effect: "none" }],
          sawScreen: false,
        };
      if (fail && asked.length > 1) {
        fail = null;
        throw new ProviderError(errors.timeout, "late");
      }
      return { answer: "Here it is.", steps: [], sawScreen: false };
    },
  });
  main.inside.setConfig({ provider: "claude" });
  const subject =
    /“write a paragraph about lava”.*The new words: .*now type it/s;
  for (const [when, act] of [
    ["after", "carry"],
    ["before", "retry"],
  ]) {
    asked.length = 0;
    fail = when;
    await main.command("new task: write a paragraph about lava");
    await main.command("now type it in word");
    assert.match(asked[1], subject);
    assert.ok(lastEnd(main));
    const before = asked.length;
    const ending = lastEnd(main);
    main.send("next", act);
    await until(() => asked.length > before);
    assert.match(asked.at(-1), subject, act);
    // The request itself comes once.
    assert.equal(asked.at(-1).match(/now type it/g).length, 1, act);
    await until(() => lastEnd(main) !== ending);
  }
});
