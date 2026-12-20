// The skill library's two ways in from the person (Phase 6, SKILL-1 to
// SKILL-14): their typed bar words and the Settings window's Skills page.
// main.js calls words() only from the bar's `command` handler and call() only
// from the `skills` invoke after settingsWindow.owns(event). Nothing else in
// Aether reaches the library's add, enable, disable or remove: no model
// reply, screen text, voice, schedule, suggestion or skill text.
//
// "run skill …" is not handled here: it is a saved-workflow run
// (app/workflows.js), so it goes through run() with the task, the lease and
// the usual questions.

const { problems } = require("./library");

// The Settings page's acts, checked again here (and in its preload).
const skillActs = Object.freeze([
  "list",
  "view",
  "add",
  "enable",
  "disable",
  "remove",
]);
const recordId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const same = (text, values = {}) =>
  String(text).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");

function createSkillWiring({
  skills,
  note = () => {},
  pick = async () => null,
  busy = () => false,
  tr = same,
} = {}) {
  const stateWords = {
    on: "On",
    off: "Off",
    changed: "Changed since you approved it, off",
    gone: "Aether’s copy is missing",
    unusable: "Needs a tool Aether doesn’t have",
  };
  function listText() {
    const rows = skills.list();
    if (!rows.length)
      return tr(
        "No skills yet. Type “add skill” and the full path of a skill’s folder.",
      );
    return rows
      .map(
        (row) =>
          `${row.name} ${row.version} · ${tr(stateWords[row.state] ?? "Off")}`,
      )
      .join("\n");
  }
  function showText(name) {
    const view = skills.view(name);
    if (!view.ok) return view.text;
    const lines = [
      `${view.name} ${view.version} · ${tr(stateWords[view.state])}`,
    ];
    if (view.description) lines.push(view.description);
    if (view.tools)
      lines.push(
        view.tools.length
          ? tr("Can use: {tools}", {
              tools: view.tools.map((t) => `${t.name} (${t.words})`).join(", "),
            })
          : tr("It uses no tools: words for Claude only."),
      );
    if (view.text) lines.push(view.text);
    return lines.join("\n");
  }

  // The person's typed bar words (skillCommand() in app/skills/library.js).
  async function words(said) {
    const origin = "typed";
    let done;
    switch (said?.act) {
      case "list":
        return note(listText());
      case "show":
        return note(showText(said.name));
      case "add":
        if (busy()) return note(tr("Finish or stop the current task first."));
        done = await skills.add(said.location, { origin });
        break;
      case "enable":
        if (busy()) return note(tr("Finish or stop the current task first."));
        done = await skills.enable(said.name, { origin });
        break;
      case "disable":
        done = skills.disable(said.name, { origin });
        break;
      case "remove":
        if (busy()) return note(tr("Finish or stop the current task first."));
        done = await skills.remove(said.name, { origin });
        break;
      default:
        return;
    }
    note(done?.text ?? tr(problems.kept));
  }

  // The Settings window's Skills page. Answers carry Aether's own words and
  // the skill's own text only for the "what it can do" view; never a path.
  async function call(act, id) {
    if (!skillActs.includes(act)) return { ok: false, reason: "act" };
    const origin = "settings";
    if (act === "list") return { ok: true, rows: skills.list() };
    if (act === "add") {
      if (busy())
        return {
          ok: false,
          reason: "busy",
          text: tr("Finish or stop the current task first."),
        };
      const location = await pick();
      if (typeof location !== "string")
        return { ok: false, reason: "cancelled", text: tr(problems.kept) };
      return strip(await skills.add(location, { origin }));
    }
    if (typeof id !== "string" || !recordId.test(id))
      return { ok: false, reason: "id" };
    if (act === "view") return skills.view(id);
    if (act === "disable") return strip(skills.disable(id, { origin }));
    if (busy())
      return {
        ok: false,
        reason: "busy",
        text: tr("Finish or stop the current task first."),
      };
    if (act === "enable") return strip(await skills.enable(id, { origin }));
    return strip(await skills.remove(id, { origin }));
  }
  const strip = (result) => ({
    ok: result?.ok === true,
    ...(result?.reason ? { reason: result.reason } : {}),
    text: typeof result?.text === "string" ? result.text : tr(problems.kept),
  });

  return { words, call };
}

module.exports = { createSkillWiring, skillActs };
