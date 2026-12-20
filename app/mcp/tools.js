// MCP tools as registry tools (Phase 6, K5, PRODUCT.md MCP-1 to MCP-14).
// Pure: no files, processes or network.
//
// A server's `tools/list` answer is untrusted data. Each tool becomes a
// registry definition named `mcp.<server>.<tool>` only when its input schema
// is a flat object of plain, bounded values: strings with a length (or a
// list of choices), numbers and whole numbers with a range, and true or
// false. Any other JSON Schema keyword, a nested object or list, a key that
// can't be named, an over-long description or schema, or too many tools
// refuses the tool or the whole server. Nothing a server says can set a
// tool's tier, lane, verifier or undo: every MCP tool is Tier 2 (asks every
// time) unless the person marked it read-only themselves.

const { createHash } = require("node:crypto");

const limits = Object.freeze({
  // Tools one server may list; more refuses the server.
  tools: 32,
  // One tool's input schema, as JSON.
  schemaBytes: 8 * 1024,
  // Inputs one tool may take.
  keys: 16,
  // Characters of a tool's description kept, and the most it may have.
  about: 300,
  aboutMax: 4000,
  // The most characters a string input may hold, whatever the schema says,
  // and what a string with no maxLength gets.
  string: 8000,
  stringDefault: 2000,
  // Choices in an enum, and the length of each.
  choices: 50,
  choice: 200,
  // One call's arguments, as JSON.
  argsBytes: 16 * 1024,
});

const serverName = /^[a-z][a-z0-9_]{0,23}$/;
// A tool name as MCP allows it.
const remoteName = /^[A-Za-z0-9_.-]{1,64}$/;
const remoteKey = /^[A-Za-z][A-Za-z0-9_-]{0,63}$/;
const keyPattern = /^[a-z][a-zA-Z0-9]{0,31}$/;
const aetherName = /^mcp\.[a-z][a-z0-9_]*\.[a-z][a-z0-9_]*$/;
const controls =
  /[\u0000-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;

// The JSON Schema keywords Aether understands. Any other refuses the tool.
const topKeys = new Set([
  "type",
  "properties",
  "required",
  "additionalProperties",
  "$schema",
  "title",
  "description",
]);
const propertyKeys = new Set([
  "type",
  "description",
  "title",
  "enum",
  "maxLength",
  "minLength",
  "minimum",
  "maximum",
  "default",
  "format",
]);

const isPlain = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};
const words = (value, max) =>
  typeof value === "string"
    ? value.replace(controls, " ").replace(/\s+/g, " ").trim().slice(0, max)
    : "";

// "read_file" → "read_file"; "Read-File" → "read_file"; "desktop.click" →
// "desktop_click". Always one registry segment.
function localTool(name) {
  let local = name
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  if (!/^[a-z]/.test(local)) local = "t_" + local;
  return local;
}
// "file_path" → "filePath"; "max-depth" → "maxDepth".
function localKey(key) {
  if (!remoteKey.test(key)) return null;
  const [first, ...rest] = key.split(/[_-]+/).filter(Boolean);
  const local =
    first.charAt(0).toLowerCase() +
    first.slice(1) +
    rest.map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join("");
  return keyPattern.test(local) && local !== "constructor" ? local : null;
}

const finite = (value) => typeof value === "number" && Number.isFinite(value);

// One input of a tool, as a registry spec, or a reason it can't be one.
function property(spec, required) {
  if (!isPlain(spec)) return { why: "schema" };
  if (spec.type === "object" || spec.type === "array") return { why: "nested" };
  for (const key of Object.keys(spec))
    if (!propertyKeys.has(key)) return { why: "keyword" };
  if (
    spec.default !== undefined &&
    !["string", "number", "boolean"].includes(typeof spec.default)
  )
    return { why: "schema" };
  if (spec.format !== undefined && typeof spec.format !== "string")
    return { why: "schema" };
  for (const key of ["maxLength", "minLength"])
    if (
      spec[key] !== undefined &&
      (!Number.isInteger(spec[key]) || spec[key] < 0)
    )
      return { why: "schema" };
  for (const key of ["minimum", "maximum"])
    if (spec[key] !== undefined && !finite(spec[key])) return { why: "schema" };
  const out = { required };
  switch (spec.type) {
    case "string": {
      out.type = "string";
      if (spec.enum !== undefined) {
        if (
          !Array.isArray(spec.enum) ||
          !spec.enum.length ||
          spec.enum.length > limits.choices ||
          spec.enum.some(
            (item) => typeof item !== "string" || item.length > limits.choice,
          )
        )
          return { why: "schema" };
        out.enum = [...new Set(spec.enum)];
      } else {
        const max = spec.maxLength ?? limits.stringDefault;
        if (max < 1) return { why: "schema" };
        out.max = Math.min(max, limits.string);
      }
      return { spec: out };
    }
    case "number":
    case "integer": {
      if (spec.enum !== undefined) return { why: "schema" };
      const whole = spec.type === "integer";
      const bound = whole ? Number.MAX_SAFE_INTEGER : 1e15;
      const min = Math.max(spec.minimum ?? -bound, -bound);
      const max = Math.min(spec.maximum ?? bound, bound);
      if (min > max) return { why: "schema" };
      return { spec: { ...out, type: spec.type, min, max } };
    }
    case "boolean":
      if (spec.enum !== undefined) return { why: "schema" };
      return { spec: { ...out, type: "boolean" } };
    default:
      return {
        why:
          spec.type === "object" || spec.type === "array" ? "nested" : "schema",
      };
  }
}

// One tool from `tools/list`, or a refusal { remote, why }.
function convert(server, tool) {
  const remote = typeof tool?.name === "string" ? tool.name : "";
  const refused = (why) => ({ remote: words(remote, 64) || "?", why });
  if (!isPlain(tool) || !remoteName.test(remote)) return refused("name");
  if (tool.description !== undefined && typeof tool.description !== "string")
    return refused("about");
  if ((tool.description || "").length > limits.aboutMax)
    return refused("about");
  const schema = tool.inputSchema;
  if (!isPlain(schema)) return refused("schema");
  let json;
  try {
    json = JSON.stringify(schema);
  } catch {
    return refused("schema");
  }
  if (Buffer.byteLength(json) > limits.schemaBytes) return refused("large");
  for (const key of Object.keys(schema))
    if (!topKeys.has(key)) return refused("keyword");
  if (schema.type !== "object") return refused("schema");
  if (
    schema.additionalProperties !== undefined &&
    schema.additionalProperties !== false
  )
    return refused("open");
  const properties = schema.properties ?? {};
  if (!isPlain(properties)) return refused("schema");
  const names = Object.keys(properties);
  if (names.length > limits.keys) return refused("inputs");
  const required = schema.required ?? [];
  if (
    !Array.isArray(required) ||
    required.some((key) => typeof key !== "string" || !names.includes(key))
  )
    return refused("schema");
  const local = localTool(remote);
  const name = `mcp.${server}.${local}`;
  if (name.length > 64 || !aetherName.test(name)) return refused("name");
  const inputs = {};
  const keys = {};
  for (const key of names) {
    const mine = localKey(key);
    if (!mine) return refused("name");
    if (Object.hasOwn(inputs, mine)) return refused("name");
    const made = property(properties[key], required.includes(key));
    if (made.why) return refused(made.why);
    inputs[mine] = made.spec;
    keys[mine] = key;
  }
  return {
    name,
    remote,
    about: words(tool.description, limits.about),
    schema: inputs,
    keys,
  };
}

// A digest of what the person approved: the program, its arguments and
// folder, and every tool exactly as the server listed it. A server whose
// list differs at a later start is turned off until it is added again.
function digest(value) {
  const sorted = (item) =>
    Array.isArray(item)
      ? item.map(sorted)
      : isPlain(item)
        ? Object.fromEntries(
            Object.keys(item)
              .sort()
              .map((key) => [key, sorted(item[key])]),
          )
        : item;
  return createHash("sha256")
    .update(JSON.stringify(sorted(value)))
    .digest("hex");
}
const listDigest = (tools) =>
  digest(
    (Array.isArray(tools) ? tools : []).map((tool) => ({
      name: tool?.name,
      description: tool?.description ?? null,
      inputSchema: tool?.inputSchema ?? null,
    })),
  );

// A whole `tools/list` answer: { tools, refused, digest } or { why } when the
// server as a whole can't be used. `builtin` is the built-in registry, so no
// name can ever be one of Aether's own tools.
function fromList(server, listed, builtin) {
  if (!serverName.test(server)) return { why: "name" };
  if (!Array.isArray(listed)) return { why: "list" };
  if (listed.length > limits.tools) return { why: "many" };
  const tools = [];
  const refused = [];
  const taken = new Set();
  for (const tool of listed) {
    const made = convert(server, tool);
    if (made.why) refused.push(made);
    else if (taken.has(made.name) || builtin?.has?.(made.name)) {
      refused.push({ remote: made.remote, why: "taken" });
      // Both go: neither may stand in for the other.
      const at = tools.findIndex((t) => t.name === made.name);
      if (at >= 0)
        refused.push({ remote: tools.splice(at, 1)[0].remote, why: "taken" });
    } else {
      taken.add(made.name);
      tools.push(made);
    }
  }
  if (!tools.length) return { why: "none", refused };
  return { tools, refused, digest: listDigest(listed) };
}

// The registry definition of one approved tool. `read` is the person's own
// mark; nothing else lowers the tier.
function definition(tool) {
  return {
    name: tool.name,
    tier: tool.read === true ? "read" : "2",
    lane: "background",
    verify: "none: the server's answer is shown to the person as data",
    undo: { reason: "Aether can’t undo what another program did" },
    // A Tier 2 tool from another program can never be allowed without
    // asking.
    noAllow: true,
    schema: tool.schema,
  };
}

// Arguments Aether checked, under the server's own key names, or null.
function remoteArgs(tool, args) {
  if (!isPlain(args)) return null;
  const out = {};
  for (const key of Object.keys(args)) {
    if (!Object.hasOwn(tool.keys, key)) return null;
    out[tool.keys[key]] = args[key];
  }
  let json;
  try {
    json = JSON.stringify(out);
  } catch {
    return null;
  }
  return Buffer.byteLength(json) <= limits.argsBytes ? out : null;
}

module.exports = {
  limits,
  serverName,
  aetherName,
  fromList,
  convert,
  definition,
  remoteArgs,
  digest,
  listDigest,
  localTool,
  localKey,
};
