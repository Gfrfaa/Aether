const { compile, words } = require("./compile");
const { safeName } = require("./watch");

// Review and save a learned procedure (Phase 8C, PRODUCT.md LEARN-15 to
// LEARN-20). Holds at most one preview, in memory, and saves it to the
// store's `procedures` collection only when:
//
// - the person has been shown it (main.js marks it shown when the task list
//   with the preview reaches the bar), and
// - the person typed "save this as <name>" in the bar (`origin: "typed"`,
//   which main.js passes from the bar's typed command and nowhere else: not
//   voice, not a model reply, not a schedule, not a registry tool).
//
// What is stored is an allow-list: the program's file name, the tier, and per
// step its tool, the control's kind, short name and developer id, the input
// it fills, its expected outcome and whether it asks. Never typed text (the
// draft has none), a window title, a path, an address, a picture or a time.
// The preview ends on save, discard, a new recording, the emergency stop,
// quit and after ten minutes.

const startWords = /^(?:save this as|save this|save it as|save as)\s+(.+)$/iu;
const koreanSave = /^(.+?)\s*(?:으로|로)\s*저장(?:해|해줘|하기)?$/u;
const koreanSave2 = /^이(?:것|거)을?\s*저장\s+(.+)$/u;
const chineseSave = /^(?:保存为|保存為|另存为|另存為|保存成)\s*(.+)$/u;
const discardWords = new Set([
  "discard this",
  "discard it",
  "don't save this",
  "don’t save this",
  "버리기",
  "저장하지 마",
  "丢弃",
  "丟棄",
  "不要保存",
]);

// The person's own words about the preview: { act: "save", name } or
// { act: "discard" }, or null.
function learnCommand(input) {
  if (typeof input !== "string" || input.length > 200) return null;
  const text = input
    .normalize("NFKC")
    .trim()
    .replace(/[.!?。！？]+$/u, "")
    .replace(/\s+/g, " ");
  if (discardWords.has(text.toLowerCase())) return { act: "discard" };
  const match =
    startWords.exec(text) ||
    koreanSave2.exec(text) ||
    koreanSave.exec(text) ||
    chineseSave.exec(text);
  if (!match) return null;
  return {
    act: "save",
    name: match[1].trim().replace(/^["“'‘]|["”'’]$/gu, ""),
  };
}

// A name the person typed: 1 to 48 letters, digits, spaces, hyphens and
// apostrophes, starting with a letter or digit, not shaped like a file, a
// folder or an address. Null when it can't be a name.
function procedureName(name) {
  if (typeof name !== "string") return null;
  const clean = name.normalize("NFKC").trim().replace(/\s+/g, " ");
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N} '’-]{0,47}$/u.test(clean)) return null;
  return safeName(clean) === clean ? clean : null;
}

// The record the store keeps for a procedure: only these keys.
function recordOf(name, procedure) {
  return {
    name,
    source: "learned",
    approved: true,
    v: 2,
    app: procedure.app,
    tier: procedure.tier,
    tools: [...new Set(procedure.steps.map((s) => s.tool))],
    steps: procedure.steps.length,
    plan: procedure.steps.map((s) => {
      const row = { tool: s.tool, role: s.role };
      for (const key of ["name", "auto", "field", "expect"])
        if (s[key]) row[key] = s[key];
      if (s.ask) row.ask = true;
      if (s.last) row.last = true;
      return row;
    }),
    inputs: procedure.fields.map((f) => ({
      key: f.key,
      role: f.role,
      ...(f.name && { name: f.name }),
    })),
  };
}

function createLearned({
  store,
  clock = Date.now,
  ttl = 10 * 60_000,
  timers = { setTimeout, clearTimeout },
  onChange = () => {},
} = {}) {
  let pending = null,
    timer = null,
    serial = 0;

  function clear() {
    if (timer) timers.clearTimeout(timer);
    timer = null;
    const had = !!pending;
    pending = null;
    if (had)
      try {
        onChange();
      } catch {}
    return had;
  }

  return {
    // A draft from Stop or the time limit becomes the one preview. Nothing is
    // stored. A new draft replaces an older preview.
    offer(draft) {
      clear();
      const result = compile(draft);
      if (!result.ok) return result;
      pending = {
        id: "learned-" + ++serial,
        procedure: result.procedure,
        shown: false,
        at: clock(),
      };
      timer = timers.setTimeout(clear, ttl);
      timer?.unref?.();
      return {
        ok: true,
        id: pending.id,
        steps: result.procedure.steps.length,
      };
    },
    // The preview as the task list shows it, or null.
    preview() {
      if (!pending) return null;
      const { procedure } = pending;
      return {
        id: pending.id,
        app: procedure.app.replace(/\.exe$/, ""),
        tier: procedure.tier,
        steps: words(procedure),
        inputs: procedure.fields.length,
      };
    },
    // main.js calls this once the preview has reached the bar.
    shown(id) {
      if (pending && pending.id === id) pending.shown = true;
    },
    // Only the person's own typed words save, only a preview they have seen.
    save({ name, origin } = {}) {
      if (origin !== "typed") return { ok: false, reason: "not-owner" };
      if (!pending) return { ok: false, reason: "none" };
      if (!pending.shown) return { ok: false, reason: "unseen" };
      const clean = procedureName(name);
      if (!clean) return { ok: false, reason: "name" };
      const taken = store
        .list("procedures")
        .some((r) => r.name.toLowerCase() === clean.toLowerCase());
      if (taken) return { ok: false, reason: "taken" };
      const saved = store.add("procedures", recordOf(clean, pending.procedure));
      if (!saved.ok) return { ok: false, reason: saved.reason };
      clear();
      return { ok: true, id: saved.id, name: clean };
    },
    discard: () => clear(),
    // Saved procedures for the task list: name, steps, tier and program.
    list() {
      return store
        .list("procedures")
        .filter((r) => r.source === "learned")
        .map((r) => ({
          id: r.id,
          name: r.name,
          steps: r.steps ?? 0,
          tier: r.tier ?? "1",
          app: (r.app ?? "").replace(/\.exe$/, ""),
        }));
    },
    remove(id) {
      if (typeof id !== "string") return { ok: false, reason: "not-found" };
      const found = store.get("procedures", id);
      if (!found || found.source !== "learned")
        return { ok: false, reason: "not-found" };
      return store.remove("procedures", id);
    },
  };
}

module.exports = { createLearned, learnCommand, procedureName, recordOf };
