const { compile, words } = require("./compile");
const { safeName } = require("./watch");
const { registry, tiers } = require("../tools/registry");
const { named: costly } = require("../controls/cost");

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
//
// The step editor and versions (8C, second part, LEARN-21 to LEARN-24): one
// procedure at a time is copied into memory for editing (reorder, delete a
// step, "always ask first", rename by typed words). The store is untouched
// until the person's Save; Save first keeps the procedure as it was as a
// version (store `versions`, at most ten per procedure), then writes the
// edit with the next `rev`. Restore does the same with an older version.
// A step that is consequential (Send, Delete, Pay) or a last resort always
// asks; that can't be turned off.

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

const keptVersions = 10;
const stepKeys = ["tool", "role", "name", "auto", "field", "expect"];
const copyRow = (row) => {
  const out = {};
  for (const key of stepKeys) if (row[key] !== undefined) out[key] = row[key];
  if (row.ask) out.ask = true;
  if (row.last) out.last = true;
  return out;
};
// A step that may never stop asking first.
const mustAsk = (row) =>
  row.last === true || row.tool === "desktop.click" || costly(row.name ?? "");
// The highest tier among the steps' tools, from the registry.
function tierOf(plan) {
  let tier = "read";
  for (const row of plan) {
    const found = registry.get(row.tool)?.tier ?? "1";
    if (tiers.indexOf(found) > tiers.indexOf(tier)) tier = found;
  }
  return tier === "never" ? "3" : tier;
}
// A stored step as compile() checked it: a click by name with the control's
// name or id, typing with its blank's placeholder, a last-resort click.
function registered(row) {
  let args, context;
  if (row.tool === "workflow.click_named")
    args = { text: row.name || row.auto };
  else if (row.tool === "desktop.type") {
    args = { effect: "none", text: "{{" + row.field + "}}" };
    context = { action: "type", text: args.text };
  } else if (row.tool === "desktop.click") {
    args = { effect: "none" };
    context = { action: "click" };
  } else return false;
  return registry.check(row.tool, args, context).ok === true;
}
// What a procedure's plan and blanks make of the rest of its record.
function bodyOf(name, plan, inputs) {
  const fields = new Set(plan.map((row) => row.field).filter(Boolean));
  return {
    name,
    tools: [...new Set(plan.map((row) => row.tool))],
    steps: plan.length,
    tier: tierOf(plan),
    plan: plan.map(copyRow),
    inputs: inputs.filter((i) => fields.has(i.key)).map((i) => ({ ...i })),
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
    serial = 0,
    editing = null;

  function getLearned(id) {
    if (typeof id !== "string") return null;
    const found = store.get("procedures", id);
    return found?.source === "learned" ? found : null;
  }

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
      const removed = store.remove("procedures", id);
      if (removed.ok) {
        if (editing?.of === id) editing = null;
        for (const v of store.list("versions"))
          if (v.procedure === id) store.remove("versions", v.id);
      }
      return removed;
    },
    // A learned procedure as stored, or null.
    get: (id) => getLearned(id),
    // The procedure's version number now, or null once it is gone. A run
    // started on an older one stops (app/record/replay.js `same`).
    revOf(id) {
      const found = getLearned(id);
      return found ? (Number.isSafeInteger(found.rev) ? found.rev : 1) : null;
    },

    // The step editor (8C). Memory only until saveEdit().
    edit(id, { origin } = {}) {
      if (origin !== "owner") return { ok: false, reason: "not-owner" };
      const found = getLearned(id);
      if (!found || !Array.isArray(found.plan))
        return { ok: false, reason: "not-found" };
      editing = {
        id: "edit-" + ++serial,
        of: id,
        rev: Number.isSafeInteger(found.rev) ? found.rev : 1,
        name: found.name,
        app: found.app ?? "",
        plan: found.plan.map(copyRow),
        inputs: (found.inputs ?? []).map((i) => ({ ...i })),
        changed: false,
      };
      return { ok: true, id: editing.id };
    },
    editView() {
      if (!editing) return null;
      return {
        id: editing.id,
        of: editing.of,
        name: editing.name,
        app: editing.app.replace(/\.exe$/, ""),
        tier: tierOf(editing.plan),
        changed: editing.changed,
        steps: words({ steps: editing.plan }).map((line, i) => ({
          ...line,
          ask: !!editing.plan[i].ask,
          fixed: mustAsk(editing.plan[i]),
        })),
      };
    },
    // One change to one step: "up", "down", "remove" or "ask" (always ask
    // first, on and off).
    editStep(op, index) {
      if (!editing) return { ok: false, reason: "none" };
      const plan = editing.plan;
      if (!Number.isInteger(index) || index < 0 || index >= plan.length)
        return { ok: false, reason: "index" };
      if (op === "up" || op === "down") {
        const to = op === "up" ? index - 1 : index + 1;
        if (to < 0 || to >= plan.length) return { ok: false, reason: "index" };
        [plan[index], plan[to]] = [plan[to], plan[index]];
      } else if (op === "remove") {
        const [gone] = plan.splice(index, 1);
        if (gone.field)
          editing.inputs = editing.inputs.filter((i) => i.key !== gone.field);
      } else if (op === "ask") {
        if (mustAsk(plan[index])) return { ok: false, reason: "asks" };
        if (plan[index].ask) delete plan[index].ask;
        else plan[index].ask = true;
      } else return { ok: false, reason: "op" };
      editing.changed = true;
      return { ok: true };
    },
    // The person's own typed new name while the editor is open.
    rename(name, { origin } = {}) {
      if (origin !== "typed") return { ok: false, reason: "not-owner" };
      if (!editing) return { ok: false, reason: "none" };
      const clean = procedureName(name);
      if (!clean) return { ok: false, reason: "name" };
      const taken = store
        .list("procedures")
        .some(
          (r) =>
            r.id !== editing.of && r.name.toLowerCase() === clean.toLowerCase(),
        );
      if (taken) return { ok: false, reason: "taken" };
      editing.name = clean;
      editing.changed = true;
      return { ok: true, name: clean };
    },
    cancelEdit() {
      editing = null;
    },
    // Save: the procedure as it was becomes a version, then the edit is
    // written with the next number.
    saveEdit({ origin } = {}) {
      if (origin !== "owner") return { ok: false, reason: "not-owner" };
      if (!editing) return { ok: false, reason: "none" };
      if (!editing.plan.length) return { ok: false, reason: "empty" };
      const found = getLearned(editing.of);
      if (!found) {
        editing = null;
        return { ok: false, reason: "not-found" };
      }
      if ((found.rev ?? 1) !== editing.rev)
        return { ok: false, reason: "changed" };
      if (!editing.changed) {
        editing = null;
        return { ok: true, unchanged: true };
      }
      // Every step goes through the registry again before anything is kept.
      if (!editing.plan.every(registered))
        return { ok: false, reason: "refused" };
      const result = keep(
        found,
        bodyOf(editing.name, editing.plan, editing.inputs),
      );
      if (result.ok) editing = null;
      return result;
    },
    // The versions kept for a procedure, newest first.
    versions(id) {
      return store
        .list("versions")
        .filter((v) => v.procedure === id)
        .sort((a, b) => b.rev - a.rev)
        .map((v) => ({
          id: v.id,
          rev: v.rev,
          name: v.name,
          steps: v.steps,
          at: v.createdAt,
        }));
    },
    restore(id, versionId, { origin } = {}) {
      if (origin !== "owner") return { ok: false, reason: "not-owner" };
      const found = getLearned(id);
      const version =
        typeof versionId === "string" ? store.get("versions", versionId) : null;
      if (!found || !version || version.procedure !== id)
        return { ok: false, reason: "not-found" };
      const taken = store
        .list("procedures")
        .some(
          (r) =>
            r.id !== id && r.name.toLowerCase() === version.name.toLowerCase(),
        );
      const name = taken ? found.name : version.name;
      if (editing?.of === id) editing = null;
      return keep(found, bodyOf(name, version.plan, version.inputs ?? []));
    },
  };

  // The record as it is now becomes a version, then `body` is written with
  // the next number. Older versions past ten are dropped.
  function keep(found, body) {
    const rev = Number.isSafeInteger(found.rev) ? found.rev : 1;
    const version = {
      procedure: found.id,
      rev,
      name: found.name,
      tier: found.tier ?? "1",
      steps: found.steps ?? found.plan.length,
      plan: found.plan.map(copyRow),
      inputs: (found.inputs ?? []).map((i) => ({ ...i })),
    };
    const added = store.add("versions", version);
    if (!added.ok) return { ok: false, reason: added.reason };
    const updated = store.update("procedures", found.id, {
      ...body,
      rev: rev + 1,
    });
    if (!updated.ok) {
      store.remove("versions", added.id);
      return { ok: false, reason: updated.reason };
    }
    const old = store
      .list("versions")
      .filter((v) => v.procedure === found.id)
      .sort((a, b) => b.rev - a.rev)
      .slice(keptVersions);
    for (const v of old) store.remove("versions", v.id);
    return { ok: true, rev: rev + 1 };
  }
}

module.exports = { createLearned, learnCommand, procedureName, recordOf };
