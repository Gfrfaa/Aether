// The skill format (Phase 6, K1, PRODUCT.md SKILL-1 to SKILL-6). A skill is
// one text file, SKILL.md, that the person adds from a folder on their own
// computer. It is data: a short header of fixed keys, free instructions for
// Claude and, optionally, one procedure of saved-workflow lines. It holds no
// code Aether runs, no file or web address Aether reads, and nothing that can
// add a tool, raise a tier or lane, approve, schedule or switch anything on.
//
//   ---
//   name: Tidy notes
//   version: 1.0.0
//   description: Starts a dated note in Notepad.
//   apps: notepad.exe
//   tools: desktop.open, desktop.type, desktop.press
//   mcp: files
//   parameters: topic
//   ---
//   Instructions for Claude, in plain words.
//
//   ```procedure
//   open notepad
//   type {{topic}}
//   ```
//
// Every key is listed below; any other key, a key given twice, a value too
// long, a hidden character or anything shaped like a secret refuses the whole
// file. Every tool must be one the registry has and isn't `never`; the list
// is an upper bound: the procedure is compiled against only those tools, and
// each of its steps still goes through check(), the approvals, the locator and
// the lease when it runs. MCP servers are named only (`mcp.<server>.<tool>`
// tools come from the MCP client, never from here). Pure: no files, no
// network, no processes.

const { createHash } = require("node:crypto");
const { registry: builtinRegistry } = require("../tools/registry");
const { secretValue } = require("../store");
const { maxSteps } = require("../commands");
const {
  _test: { compile },
} = require("../workflows");

const limits = Object.freeze({
  bytes: 32 * 1024,
  header: 20,
  name: 40,
  version: 20,
  description: 300,
  instructions: 4000,
  tools: 20,
  apps: 10,
  mcp: 5,
  parameters: 5,
  procedure: maxSteps,
  line: 200,
});
const keys = Object.freeze([
  "name",
  "version",
  "description",
  "apps",
  "tools",
  "mcp",
  "parameters",
]);
const required = Object.freeze(["name", "version", "description", "tools"]);
const namePattern = /^[\p{L}\p{N}][\p{L}\p{N} '-]{0,39}$/u;
const versionPattern = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;
const toolPattern = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;
const appPattern = /^[a-z0-9][a-z0-9._-]{0,39}$/;
const wordPattern = /^[a-z][a-z0-9_]{0,31}$/;
// Line breaks and tabs are the only control characters a skill may hold.
// Direction overrides and invisible joiners could make the approval window
// show something other than what Claude reads.
const control = /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029]/;
const hidden = /[\u200b-\u200f\u202a-\u202e\u2060-\u2064\u2066-\u2069\ufeff]/;
// No fenced code but the one procedure block, and no markup that runs.
const fence = /^\s*(```|~~~)/;
const markup = /<\s*\/?\s*(script|iframe|object|embed|style)\b|javascript:/i;

const refuse = (code, line) =>
  Object.freeze({ ok: false, code, ...(line ? { line } : {}) });

const hashOf = (text) =>
  createHash("sha256").update(text, "utf8").digest("hex");

function list(value, pattern, max) {
  const items = value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
  if (items.length > max) return { problem: "too-many" };
  if (new Set(items).size !== items.length) return { problem: "duplicate" };
  if (items.some((item) => !pattern.test(item))) return { problem: "format" };
  return { items };
}

// Only the tools a skill lists: a step of any other tool is refused, and the
// rest is the registry's own check().
function bounded(tools, allowed) {
  return Object.freeze({
    check(name, args, context) {
      if (!allowed.has(name))
        return Object.freeze({
          ok: false,
          code: "unknown-tool",
          message: "Not a tool this skill lists.",
        });
      return tools.check(name, args, context);
    },
  });
}

// The registry tool a compiled workflow step calls (app/workflows.js).
const stepTool = (step) =>
  ({
    click: "workflow.click_named",
    "wait for": "workflow.wait_for",
    expect: "workflow.expect",
  })[step.action] ?? "desktop." + step.action;

function header(lines) {
  const found = Object.create(null);
  for (const [index, raw] of lines.entries()) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const match = /^([A-Za-z_][A-Za-z0-9_-]*):[ \t]*(.*)$/.exec(line);
    if (!match) return refuse("header-line", index + 2);
    const [, key, value] = match;
    if (!keys.includes(key)) return refuse("unknown-key", index + 2);
    if (Object.hasOwn(found, key)) return refuse("duplicate-key", index + 2);
    found[key] = value.trim();
  }
  for (const key of required)
    if (!Object.hasOwn(found, key)) return refuse("missing-key");
  return { found };
}

// Split the body into instructions and the one optional procedure block.
function body(lines, offset) {
  const words = [];
  let procedure = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!fence.test(line)) {
      words.push(line);
      continue;
    }
    if (line.trim() !== "```procedure" || procedure)
      return refuse("code", offset + i + 1);
    const end = lines.findIndex((next, j) => j > i && next.trim() === "```");
    if (end < 0) return refuse("code", offset + i + 1);
    procedure = lines
      .slice(i + 1, end)
      .map((step) => step.trim())
      .filter(Boolean);
    for (const [j, step] of lines.slice(i + 1, end).entries())
      if (fence.test(step)) return refuse("code", offset + i + 2 + j);
    i = end;
  }
  return { instructions: words.join("\n").trim(), procedure };
}

// The whole check. `tools` is the registry (a test passes a smaller one).
function parseSkill(text, { tools = builtinRegistry } = {}) {
  if (typeof text !== "string") return refuse("type");
  if (Buffer.byteLength(text, "utf8") > limits.bytes) return refuse("too-big");
  const normal = text.replace(/^\ufeff/, "").replace(/\r\n?/g, "\n");
  if (control.test(normal)) return refuse("control");
  if (hidden.test(normal)) return refuse("hidden");
  if (
    secretValue.test(normal) ||
    normal.split("\n").some((l) => secretValue.test(l))
  )
    return refuse("secret");
  if (markup.test(normal)) return refuse("code");
  const lines = normal.split("\n");
  if (lines[0].trim() !== "---") return refuse("no-header");
  const close = lines.findIndex((line, i) => i > 0 && line.trim() === "---");
  if (close < 0) return refuse("header-end");
  if (close - 1 > limits.header) return refuse("header-line");
  const head = header(lines.slice(1, close));
  if (head.ok === false) return head;
  const { found } = head;
  if (!namePattern.test(found.name)) return refuse("name");
  if (
    found.version.length > limits.version ||
    !versionPattern.test(found.version)
  )
    return refuse("version");
  if (!found.description || found.description.length > limits.description)
    return refuse("description");

  const toolList = list(found.tools, toolPattern, limits.tools);
  if (toolList.problem)
    return refuse(
      toolList.problem === "duplicate" ? "duplicate-tool" : "tools",
    );
  const apps = list(found.apps ?? "", appPattern, limits.apps);
  if (apps.problem) return refuse("apps");
  const mcp = list(found.mcp ?? "", wordPattern, limits.mcp);
  if (mcp.problem) return refuse("mcp");
  const parameters = list(
    found.parameters ?? "",
    wordPattern,
    limits.parameters,
  );
  if (parameters.problem) return refuse("parameters");

  const declared = [];
  for (const name of toolList.items) {
    const tool = typeof tools.get === "function" ? tools.get(name) : undefined;
    if (!tool || (typeof tools.has === "function" && !tools.has(name)))
      return refuse("unknown-tool");
    if (tool.tier === "never") return refuse("never-tool");
    // An MCP tool's server is named in the header, so the approval window
    // shows it.
    const server = /^mcp\.([a-z][a-z0-9_]*)\./.exec(name)?.[1];
    if (server && !mcp.items.includes(server)) return refuse("mcp-server");
    declared.push(Object.freeze({ name, tier: tool.tier, lane: tool.lane }));
  }

  const rest = body(lines.slice(close + 1), close + 1);
  if (rest.ok === false) return rest;
  if (rest.instructions.length > limits.instructions)
    return refuse("instructions");
  let procedure = null;
  if (rest.procedure) {
    const steps = rest.procedure;
    if (!steps.length || steps.length > limits.procedure)
      return refuse("procedure");
    if (steps.some((step) => step.length > limits.line))
      return refuse("procedure");
    const allowed = new Set(toolList.items);
    let compiled;
    try {
      compiled = compile(steps, bounded(tools, allowed));
    } catch {
      return refuse("procedure");
    }
    // Every step's tool is one the skill lists (compile checked each).
    if (compiled.steps.some((step) => !allowed.has(stepTool(step))))
      return refuse("procedure");
    const fields = [...compiled.fields].sort();
    if (fields.join() !== [...parameters.items].sort().join())
      return refuse("procedure-fields");
    procedure = Object.freeze([...steps]);
  } else if (parameters.items.length) {
    return refuse("procedure-fields");
  }
  return Object.freeze({
    ok: true,
    skill: Object.freeze({
      name: found.name,
      version: found.version,
      description: found.description,
      apps: Object.freeze(apps.items),
      tools: Object.freeze(declared),
      mcp: Object.freeze(mcp.items),
      parameters: Object.freeze(parameters.items),
      instructions: rest.instructions,
      procedure,
      hash: hashOf(text),
    }),
  });
}

module.exports = { parseSkill, hashOf, bounded, stepTool, limits, keys };
