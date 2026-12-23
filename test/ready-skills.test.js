const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { parseSkill } = require("../app/skills/parse");
const { createSkills } = require("../app/skills/library");
const { createStore } = require("../app/store");
const { setStartApps } = require("../app/windows-apps");

const root = path.join(__dirname, "..", "skills");
const slugs = fs.readdirSync(root);
const read = (slug) =>
  fs.readFileSync(path.join(root, slug, "SKILL.md"), "utf8");
// Only Windows opens these by name (app/windows-apps.js).
const windowsOnly = /^open (cursor|whatsapp)$/m;
const stepsOf = (slug) =>
  /```procedure\r?\n([\s\S]*?)```/.exec(read(slug))?.[1] ?? "";

test("every ready-made skill is accepted by the real parser", (t) => {
  setStartApps([{ Name: "Cursor", AppID: "Anysphere.Cursor" }]);
  t.after(() => setStartApps([]));
  assert.equal(slugs.length, 11);
  const names = new Set();
  const product = fs.readFileSync(
    path.join(__dirname, "..", "PRODUCT.md"),
    "utf8",
  );
  for (const slug of slugs) {
    const text = read(slug);
    if (process.platform !== "win32" && windowsOnly.test(text)) continue;
    const { ok, code, line, skill } = parseSkill(text);
    assert.ok(ok, `${slug}: ${code} ${line ?? ""}`);
    assert.equal(skill.name.toLowerCase().replaceAll(" ", "-"), slug);
    assert.ok(!names.has(skill.name), skill.name);
    names.add(skill.name);
    assert.ok(product.includes(skill.name), `PRODUCT.md: ${skill.name}`);
    assert.ok(skill.instructions.length <= 2000, slug);
    // Either words for Claude or steps the person runs, never both.
    assert.equal(!skill.instructions, Boolean(skill.procedure), slug);
  }
});

test("no ready-made skill drives the Claude app or moves screen pictures", () => {
  for (const slug of slugs) {
    assert.doesNotMatch(read(slug), /^apps:.*claude/im, slug);
    assert.doesNotMatch(
      stepsOf(slug),
      /claude|copy|paste|primary\+v|record|screenshot|printscreen/i,
      slug,
    );
  }
});

test("the message and prompt finders never press Enter", () => {
  for (const slug of ["whatsapp-find", "cursor-prompt"])
    assert.doesNotMatch(read(slug), /enter/i, slug);
});

test("a prompt lands in Cursor's chat box wherever the keyboard was", () => {
  const steps = stepsOf("cursor-prompt").trim().split(/\r?\n/);
  for (const start of ["code", "chat", "search"]) {
    let keyboard = start;
    for (const step of steps) {
      if (step === "press primary+shift+f") keyboard = "search";
      // Ctrl+I opens Cursor's chat, but closes it when it has the keyboard.
      if (step === "press primary+i")
        keyboard = keyboard === "chat" ? "code" : "chat";
    }
    assert.equal(keyboard, "chat", start);
  }
});

test("the words people use pick the ready-made skill they mean", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "aether-ready-"));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const skills = createSkills({
    store: createStore({ dir }),
    dir,
    review: async () => true,
  });
  for (const slug of slugs.filter((s) => !stepsOf(s)))
    assert.ok(
      (await skills.add(path.join(root, slug), { origin: "typed" })).ok,
      slug,
    );
  const first = (request, app = "") => skills.forRequest(request, app)[0]?.name;
  for (const [name, ...requests] of [
    ["Roblox Luau script coach", "fix my roblox script", "explain luau tables"],
    ["Roblox ideas", "give me roblox game ideas"],
    [
      "Email or message reply helper",
      "write an email to my teacher saying I am late",
      "write a message to Mum",
      "help me reply to this",
    ],
    [
      "Slow to faster PC speed boost",
      "my pc is slow",
      "make my laptop faster",
      "speed up my computer",
    ],
    ["Homework or maths tutor", "explain this maths question"],
    ["Code debugger", "why does my code crash"],
  ])
    for (const request of requests) assert.equal(first(request), name, request);
  // Small words in a name would pick it for every request.
  assert.equal(first("open the calculator and turn it up for me"), undefined);
  // A name word can also mean something else ("scan the QR code"), so each
  // skill first says what it is for.
  for (const request of ["scan the QR code", "a faster way home", "roblox"])
    for (const { name, instructions } of skills.forRequest(request, ""))
      assert.match(instructions, /^(When|Only)\b/, name);
});
