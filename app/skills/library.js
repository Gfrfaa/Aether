// Skills the person added (Phase 6, K1 to K4, PRODUCT.md SKILL-1 to SKILL-14).
// This is the main-process side: it reads one SKILL.md from a folder the
// person named, shows it whole in the approval window, and only on that
// window's own Allow keeps Aether's own copy (skills/<id>.md under the user
// data folder) and a record in the local store. Nothing else ever reads the
// folder again: no other file in it is listed, read or run.
//
// Adding, updating, switching on again after a change and removing ask in
// the approval window. Every way in names its origin, and only the person's
// typed bar words ("typed") or the Settings window's own buttons ("settings")
// are accepted: there is no registry tool, model reply, screen text,
// schedule, suggestion or skill text that can add, change, enable or run a
// skill.
//
// Each time a skill is used its copy is read and hashed again. A copy that
// isn't byte for byte what the person approved is switched off until they
// look at it again. Its words go to Claude only as untrusted data (K2,
// app/intelligence/claude-code.js), bounded in number and size.

const fs = require("node:fs");
const path = require("node:path");
const { writeAtomic } = require("../atomic-file");
const { registry: builtinRegistry } = require("../tools/registry");
const { parseSkill, hashOf, bounded, limits } = require("./parse");

const origins = Object.freeze(["typed", "settings"]);
const FOLDER = "skills";
const recordId =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
// What goes to Claude with one request (SKILL-10).
const requestLimits = Object.freeze({ skills: 3, characters: 6000 });
const same = (text, values = {}) =>
  String(text).replace(/\{(\w+)\}/g, (_, k) => values[k] ?? "");

// The tier of a tool, in Aether's words. Always the registry's own.
const tierWords = Object.freeze({
  read: "Looks only",
  1: "Tier 1, asks as Ask before says",
  2: "Tier 2, asks every time",
  3: "Tier 3, asks every time, never by voice",
});
// Why a skill couldn't be added, in the person's words.
const problems = Object.freeze({
  origin: "To add or change a skill, type it in the bar or use Settings.",
  location: "Give the full path of the skill’s folder.",
  relative:
    "Give the full path of the skill’s folder, starting with the drive.",
  traversal: "Give the folder’s own path, without “..” in it.",
  network: "Give a folder on this PC, not a network or device path.",
  missing: "There’s no SKILL.md in that folder.",
  link: "SKILL.md is a link to somewhere else, so Aether didn’t read it.",
  unreadable: "Aether couldn’t read that SKILL.md.",
  encoding: "SKILL.md must be plain UTF-8 text.",
  busy: "Aether is already asking about a skill.",
  kept: "Nothing changed.",
  full: "Aether keeps at most 50 skills. Remove one first.",
  "write-failed": "Aether couldn’t save the skill. Nothing changed.",
  "not-found": "There’s no skill with that name.",
  changed:
    "This skill’s file changed since you approved it, so it is off. Turn it on to look at it again.",
  gone: "Aether’s copy of this skill is missing. Remove it and add it again.",
  unusable:
    "This skill lists a tool Aether doesn’t have now, so it is off. Remove it or add a new version.",
  "no-procedure": "That skill has no steps to run.",
  off: "That skill is off. Turn it on first.",
});
// Why the file itself was refused (app/skills/parse.js codes).
const formatWords = Object.freeze({
  "too-big": "SKILL.md is larger than 32 KB.",
  control: "SKILL.md has control characters in it.",
  hidden: "SKILL.md has hidden characters in it.",
  secret: "SKILL.md has something that looks like a password or key in it.",
  "no-header": "SKILL.md must start with a --- header.",
  "header-end": "SKILL.md’s header has no closing ---.",
  "header-line": "A line in SKILL.md’s header isn’t “key: value”.",
  "unknown-key":
    "SKILL.md’s header has a key Aether doesn’t know. Only name, version, description, apps, tools, mcp and parameters.",
  "duplicate-key": "A key appears twice in SKILL.md’s header.",
  "missing-key": "SKILL.md needs a name, version, description and tools.",
  name: "A skill’s name is up to 40 letters, numbers, spaces or hyphens.",
  version: "A skill’s version looks like 1.0.0.",
  description: "A skill’s description is one line up to 300 characters.",
  tools: "The tools list is up to 20 tool names, separated by commas.",
  "duplicate-tool": "A tool is listed twice.",
  "unknown-tool": "The skill lists a tool Aether doesn’t have.",
  "never-tool": "The skill lists a tool Aether never uses.",
  "mcp-server": "The skill uses an MCP tool whose server it doesn’t name.",
  apps: "Apps are up to 10 program names such as notepad.exe.",
  mcp: "MCP servers are up to 5 plain names.",
  parameters: "Parameters are up to 5 plain names.",
  instructions: "The instructions are longer than 4,000 characters.",
  code: "SKILL.md has code in it. A skill is words and saved steps only.",
  procedure:
    "The skill’s steps use something it doesn’t list, or a step Aether doesn’t know.",
  "procedure-fields":
    "The skill’s parameters don’t match the inputs its steps fill in.",
});

// "add skill <path>", "enable skill <name>", "disable skill <name>",
// "remove skill <name>", "show skill <name>", "skills" and "run skill
// <name> [with <value> | <JSON>]". Typed words only: main.js calls this in
// the bar's command handler and refuses the words everywhere else.
function skillCommand(input) {
  if (typeof input !== "string" || input.length > 1200) return undefined;
  const text = input.trim();
  if (/^(?:list )?skills[.!]?$/i.test(text)) return { act: "list" };
  let match = /^add (?:a )?skill (?:from )?(.+)$/i.exec(text);
  if (match)
    return { act: "add", location: match[1].trim().replace(/^"(.*)"$/, "$1") };
  match = /^run (?:the )?skill (.+?)(?: (?:with (.+)|([[{].*)))?$/i.exec(
    text.replace(/[.!]+$/, ""),
  );
  if (match)
    return {
      act: "run",
      name: match[1].trim(),
      ...(match[2] !== undefined ? { single: match[2] } : {}),
      ...(match[3] !== undefined ? { argument: match[3] } : {}),
    };
  match =
    /^(enable|turn on|disable|turn off|remove|delete|show) (?:the )?skill (.+)$/i.exec(
      text.replace(/[.!]+$/, ""),
    );
  if (!match) return undefined;
  const verb = match[1].toLowerCase();
  const act =
    verb === "enable" || verb === "turn on"
      ? "enable"
      : verb === "disable" || verb === "turn off"
        ? "disable"
        : verb === "show"
          ? "show"
          : "remove";
  return { act, name: match[2].trim() };
}

function createSkills({
  store,
  dir,
  review,
  tools = builtinRegistry,
  io = fs,
  tr = same,
} = {}) {
  if (typeof dir !== "string" || !dir) throw TypeError("Skills need a folder.");
  const folder = path.join(dir, FOLDER);
  const copyOf = (id) => path.join(folder, id + ".md");
  let asking = false;
  const refuse = (reason, extra = {}) => ({
    ok: false,
    reason,
    text: tr(problems[reason] ?? formatWords[reason] ?? problems.kept),
    ...extra,
  });

  // Read one SKILL.md from a folder (or the file itself) the person named.
  // Only that one file: never a listing, never another file, never a link.
  function readFolder(location) {
    if (
      typeof location !== "string" ||
      !location.trim() ||
      location.length > 1000 ||
      /[\u0000-\u001f]/.test(location)
    )
      return refuse("location");
    const given = location.trim();
    if (!path.isAbsolute(given) && !path.win32.isAbsolute(given))
      return refuse("relative");
    if (given.split(/[\\/]+/).some((part) => part === ".."))
      return refuse("traversal");
    // A network share or a device path is not this computer's own disk.
    if (/^[\\/]{2}/.test(given)) return refuse("network");
    let file = given;
    try {
      const stat = io.lstatSync(given);
      if (stat.isSymbolicLink()) return refuse("link");
      if (stat.isDirectory()) file = path.join(given, "SKILL.md");
      else if (path.basename(given).toLowerCase() !== "skill.md")
        return refuse("missing");
    } catch {
      return refuse("missing");
    }
    let bytes;
    try {
      const stat = io.lstatSync(file);
      if (stat.isSymbolicLink()) return refuse("link");
      if (!stat.isFile()) return refuse("missing");
      if (stat.size > limits.bytes) return refuse("too-big");
      bytes = io.readFileSync(file);
    } catch (error) {
      return refuse(error.code === "ENOENT" ? "missing" : "unreadable");
    }
    if (bytes.length > limits.bytes) return refuse("too-big");
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return refuse("encoding");
    }
    return check(text);
  }
  function check(text) {
    const parsed = parseSkill(text, { tools });
    if (!parsed.ok) return refuse(parsed.code);
    return { ok: true, skill: parsed.skill, text };
  }

  // Aether's own copy, read and checked again each time it is used.
  function load(record) {
    if (!recordId.test(record.id)) return { state: "gone" };
    let text;
    try {
      const stat = io.lstatSync(copyOf(record.id));
      if (!stat.isFile() || stat.size > limits.bytes) return { state: "gone" };
      text = io.readFileSync(copyOf(record.id), "utf8");
    } catch {
      return { state: "gone" };
    }
    if (hashOf(text) !== record.hash) return { state: "changed", text };
    const parsed = parseSkill(text, { tools });
    if (!parsed.ok) return { state: "unusable" };
    return {
      state: record.enabled ? "on" : "off",
      skill: parsed.skill,
      text,
    };
  }
  // A copy that changed turns its skill off, once, until the person looks.
  function loaded(record) {
    const found = load(record);
    if (found.state === "changed" && record.enabled)
      store.update("skills", record.id, { enabled: false });
    return found;
  }
  const records = () => store.list("skills");
  const key = (name) => String(name).trim().toLowerCase();
  const byName = (name) => records().find((r) => key(r.name) === key(name));

  // Copies with no record (a record deleted on the Stored data page, or a
  // write that never finished) are removed.
  function prune() {
    let names;
    try {
      names = io.readdirSync(folder);
    } catch {
      return;
    }
    const kept = new Set(records().map((r) => r.id + ".md"));
    for (const name of names)
      if (!kept.has(name)) io.rmSync(path.join(folder, name), { force: true });
  }

  // The approval window's words for one skill: all of it, in Aether's
  // words around the skill's own, with what changed since the version kept.
  function words(skill, before) {
    const lines = [skill.description, ""];
    lines.push(
      before
        ? tr("Version {version}, replacing {old}.", {
            version: skill.version,
            old: before.version,
          })
        : tr("Version {version}.", { version: skill.version }),
    );
    lines.push(
      skill.tools.length
        ? tr("Tools it can use:")
        : tr("It uses no tools: words for Claude only."),
    );
    for (const tool of skill.tools)
      lines.push("• " + tool.name + " · " + tr(tierWords[tool.tier]));
    if (before) {
      const old = new Set(before.tools ?? []);
      const added = skill.tools.filter((t) => !old.has(t.name));
      const gone = [...old].filter(
        (name) => !skill.tools.some((t) => t.name === name),
      );
      if (added.length)
        lines.push(
          tr("New tools: {tools}", {
            tools: added.map((t) => t.name).join(", "),
          }),
        );
      if (gone.length)
        lines.push(tr("No longer uses: {tools}", { tools: gone.join(", ") }));
    }
    if (skill.apps.length)
      lines.push(tr("For: {apps}", { apps: skill.apps.join(", ") }));
    if (skill.mcp.length)
      lines.push(
        tr("MCP servers it names: {servers}. Each is set up in Settings.", {
          servers: skill.mcp.join(", "),
        }),
      );
    if (skill.instructions)
      lines.push(
        "",
        tr("Its words for Claude, sent as a hint and never as rules:"),
        skill.instructions,
      );
    if (skill.procedure) {
      lines.push("", tr("Its steps:"));
      skill.procedure.forEach((step, i) => lines.push(`${i + 1}. ${step}`));
      if (skill.parameters.length)
        lines.push(
          tr("You fill in: {inputs}", { inputs: skill.parameters.join(", ") }),
        );
    }
    lines.push(
      "",
      tr(
        "Every step still asks as usual. A skill can’t approve, schedule, turn anything on or add a tool.",
      ),
    );
    return lines.join("\n");
  }

  async function ask(title, details, yes) {
    if (asking) return "busy";
    asking = true;
    try {
      const allowed = await review({ title, details, yes, no: tr("Cancel") });
      return allowed === true ? "yes" : "no";
    } catch {
      return "no";
    } finally {
      asking = false;
    }
  }

  function write(id, text) {
    try {
      io.mkdirSync(folder, { recursive: true, mode: 0o700 });
      writeAtomic(copyOf(id), text, { io });
      return true;
    } catch {
      return false;
    }
  }
  const fields = (skill, enabled) => ({
    name: skill.name,
    version: skill.version,
    enabled,
    tools: skill.tools.map((t) => t.name),
    apps: [...skill.apps],
    hash: skill.hash,
  });

  // Add a new skill, or a new version of one with the same name. Both show
  // the whole file first; only Allow keeps anything. A refused update keeps
  // the old version exactly as it was.
  async function add(location, { origin } = {}) {
    if (!origins.includes(origin)) return refuse("origin");
    if (asking) return refuse("busy");
    const read = readFolder(location);
    if (!read.ok) return read;
    return install(read);
  }
  async function install({ skill, text }) {
    const before = byName(skill.name);
    if (before && before.hash === skill.hash && before.enabled)
      return {
        ok: true,
        same: true,
        name: before.name,
        text: tr("“{name}” is already added.", { name: before.name }),
      };
    if (!before && records().length >= 50) return refuse("full");
    const answer = await ask(
      before
        ? tr("Update the skill “{name}”?", { name: skill.name })
        : tr("Add the skill “{name}”?", { name: skill.name }),
      words(skill, before),
      before ? tr("Update") : tr("Add"),
    );
    if (answer === "busy") return refuse("busy");
    if (answer !== "yes") return refuse("kept");
    if (before) {
      // The copy is written first: until the record says the new hash, the
      // changed copy only switches the old skill off.
      if (!write(before.id, text)) return refuse("write-failed");
      const done = store.update("skills", before.id, fields(skill, true));
      if (!done.ok) return refuse("write-failed");
      return {
        ok: true,
        name: skill.name,
        text: tr("Updated “{name}” to version {version}.", skill),
      };
    }
    const done = store.add("skills", fields(skill, true));
    if (!done.ok)
      return refuse(done.reason === "full" ? "full" : "write-failed");
    if (!write(done.id, text)) {
      store.remove("skills", done.id);
      return refuse("write-failed");
    }
    return {
      ok: true,
      name: skill.name,
      text: tr("Added “{name}”. It’s on.", skill),
    };
  }

  function find(idOrName) {
    const all = records();
    return (
      all.find((r) => r.id === idOrName) ??
      all.find((r) => key(r.name) === key(idOrName))
    );
  }

  // Switch a skill on. One whose copy changed is shown whole again first.
  async function enable(idOrName, { origin } = {}) {
    if (!origins.includes(origin)) return refuse("origin");
    const record = find(idOrName);
    if (!record) return refuse("not-found");
    const found = load(record);
    if (found.state === "gone") return refuse("gone");
    if (found.state === "unusable") return refuse("unusable");
    if (found.state === "changed") {
      const read = check(found.text);
      if (!read.ok) return read;
      const answer = await ask(
        tr("The skill “{name}” changed. Turn it on?", { name: record.name }),
        words(read.skill, record),
        tr("Turn on"),
      );
      if (answer === "busy") return refuse("busy");
      if (answer !== "yes") return refuse("kept");
      const done = store.update("skills", record.id, fields(read.skill, true));
      return done.ok
        ? {
            ok: true,
            name: read.skill.name,
            text: tr("“{name}” is on.", read.skill),
          }
        : refuse("write-failed");
    }
    const done = store.update("skills", record.id, { enabled: true });
    return done.ok
      ? { ok: true, name: record.name, text: tr("“{name}” is on.", record) }
      : refuse("write-failed");
  }
  function disable(idOrName, { origin } = {}) {
    if (!origins.includes(origin)) return refuse("origin");
    const record = find(idOrName);
    if (!record) return refuse("not-found");
    const done = store.update("skills", record.id, { enabled: false });
    return done.ok
      ? { ok: true, name: record.name, text: tr("“{name}” is off.", record) }
      : refuse("write-failed");
  }
  async function remove(idOrName, { origin } = {}) {
    if (!origins.includes(origin)) return refuse("origin");
    const record = find(idOrName);
    if (!record) return refuse("not-found");
    const answer = await ask(
      tr("Remove the skill “{name}”?", { name: record.name }),
      tr(
        "Aether forgets it and deletes its copy. The folder you added it from isn’t touched.",
      ),
      tr("Remove"),
    );
    if (answer === "busy") return refuse("busy");
    if (answer !== "yes") return refuse("kept");
    const done = store.remove("skills", record.id);
    if (!done.ok) return refuse("write-failed");
    try {
      io.rmSync(copyOf(record.id), { force: true });
    } catch {
      // prune() removes it next time.
    }
    return {
      ok: true,
      name: record.name,
      text: tr("Removed “{name}”.", record),
    };
  }

  // Each skill with its state: on, off, changed, gone or unusable.
  function list() {
    prune();
    return records().map((record) => {
      const found = loaded(record);
      return {
        id: record.id,
        name: record.name,
        version: record.version,
        state: found.state,
        tools: (found.skill?.tools ?? []).map((t) => ({
          name: t.name,
          tier: t.tier,
          words: tr(tierWords[t.tier]),
        })),
      };
    });
  }
  // What one skill can do, whole: for Settings and "show skill".
  function view(idOrName) {
    const record = find(idOrName);
    if (!record) return refuse("not-found");
    const found = loaded(record);
    const skill = found.skill;
    return {
      ok: true,
      id: record.id,
      name: record.name,
      version: record.version,
      state: found.state,
      ...(skill
        ? {
            description: skill.description,
            apps: [...skill.apps],
            mcp: [...skill.mcp],
            tools: skill.tools.map((t) => ({
              name: t.name,
              tier: t.tier,
              words: tr(tierWords[t.tier]),
            })),
            instructions: skill.instructions,
            procedure: skill.procedure ? [...skill.procedure] : null,
            parameters: [...skill.parameters],
          }
        : {}),
      ...(found.state === "on" || found.state === "off"
        ? {}
        : { text: tr(problems[found.state]) }),
    };
  }

  // The skills that go with one request to Claude (K2, SKILL-10): only those
  // on and unchanged, picked by the app in front and the request's words,
  // in the same order every time, at most 3 and 6,000 characters. Each is
  // the skill's name, version, tool names and its words: data for the
  // request's untrusted `skills` field, never instructions.
  function forRequest(request, app) {
    if (typeof request !== "string") return [];
    const said = new Set(request.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
    const front = typeof app === "string" ? app.toLowerCase() : "";
    const scored = [];
    for (const record of records()) {
      if (!record.enabled) continue;
      const nameWords = (
        record.name.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []
      ).filter((w) => w.length >= 3);
      const score =
        (front && (record.apps ?? []).includes(front) ? 2 : 0) +
        nameWords.filter((w) => said.has(w)).length;
      if (score > 0) scored.push({ record, score });
    }
    scored.sort(
      (a, b) =>
        b.score - a.score ||
        key(a.record.name).localeCompare(key(b.record.name)) ||
        a.record.id.localeCompare(b.record.id),
    );
    const out = [];
    let used = 0;
    for (const { record } of scored) {
      if (out.length >= requestLimits.skills) break;
      const found = loaded(record);
      if (found.state !== "on") continue;
      const { skill } = found;
      const size = skill.instructions.length;
      if (!size || used + size > requestLimits.characters) continue;
      used += size;
      out.push(
        Object.freeze({
          name: skill.name,
          version: skill.version,
          tools: skill.tools.map((t) => t.name),
          instructions: skill.instructions,
        }),
      );
    }
    return out;
  }

  // A skill's procedure, to run as the person's typed request (K4): only a
  // skill that is on and unchanged, compiled again against its own tools.
  function procedure(idOrName, { origin } = {}) {
    if (!origins.includes(origin)) return refuse("origin");
    const record = find(idOrName);
    if (!record) return refuse("not-found");
    const found = loaded(record);
    if (found.state === "off") return refuse("off");
    if (found.state !== "on") return refuse(found.state);
    if (!found.skill.procedure) return refuse("no-procedure");
    const allowed = new Set(found.skill.tools.map((t) => t.name));
    return {
      ok: true,
      name: found.skill.name,
      lines: [...found.skill.procedure],
      parameters: [...found.skill.parameters],
      tools: bounded(tools, allowed),
    };
  }

  return {
    add,
    enable,
    disable,
    remove,
    list,
    view,
    forRequest,
    procedure,
    asking: () => asking,
  };
}

module.exports = {
  createSkills,
  skillCommand,
  origins,
  requestLimits,
  tierWords,
  problems,
  formatWords,
};
