// The one tool registry. Every capability SkyFall can perform is a named tool
// with a typed input schema, a permission tier, a lane, a verifier and an undo
// (or the reason there is none). Claude's steps and saved workflows can only
// call registered tools, and check() is the only way a call becomes runnable:
// an unknown tool, an unknown key or a value of the wrong type or range is
// refused before anything runs. Pure: no files, processes or network.
// Input is typed values, never a command string. Text read from the screen, a
// file or the web is data: it can fill a string field and nothing else, and no
// field, key or value can change a tool's tier or lane.

const tiers = Object.freeze(["read", "1", "2", "3", "never"]);
const lanes = Object.freeze(["background", "input"]);
const types = Object.freeze(["string", "number", "integer", "boolean"]);
const namePattern = /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)+$/;
const keyPattern = /^[a-z][a-zA-Z0-9]{0,31}$/;

const isPlain = (value) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

function defineSpec(tool, key, spec) {
  const bad = (why) => TypeError(`${tool}: input "${key}" ${why}`);
  if (!keyPattern.test(key) || key === "constructor")
    throw bad("has a bad name");
  if (!isPlain(spec) || !types.includes(spec.type))
    throw bad("has an unknown type");
  const out = { type: spec.type, required: spec.required === true };
  if (spec.type === "string") {
    if (spec.enum !== undefined) {
      if (
        !Array.isArray(spec.enum) ||
        !spec.enum.length ||
        spec.enum.some((item) => typeof item !== "string")
      )
        throw bad("has a bad enum");
      out.enum = Object.freeze([...spec.enum]);
    } else if (
      !Number.isInteger(spec.max) ||
      spec.max < 1 ||
      spec.max > 20000
    ) {
      throw bad("needs a max length (1 to 20000) or an enum");
    }
    if (spec.max !== undefined) out.max = spec.max;
  } else if (spec.type !== "boolean") {
    if (
      !Number.isFinite(spec.min) ||
      !Number.isFinite(spec.max) ||
      spec.min > spec.max
    )
      throw bad("needs a min and a max");
    out.min = spec.min;
    out.max = spec.max;
  }
  return Object.freeze(out);
}

function checkValue(spec, value) {
  switch (spec.type) {
    case "string":
      if (typeof value !== "string") return false;
      if (spec.enum) return spec.enum.includes(value);
      return value.length <= spec.max;
    case "boolean":
      return typeof value === "boolean";
    case "integer":
      return Number.isInteger(value) && value >= spec.min && value <= spec.max;
    default:
      return Number.isFinite(value) && value >= spec.min && value <= spec.max;
  }
}

function define(input) {
  if (!isPlain(input)) throw TypeError("A tool is an object");
  const { name } = input;
  if (typeof name !== "string" || !namePattern.test(name) || name.length > 64)
    throw TypeError("A tool name looks like group.action: " + String(name));
  if (!tiers.includes(input.tier)) throw TypeError(`${name}: unknown tier`);
  if (!lanes.includes(input.lane)) throw TypeError(`${name}: unknown lane`);
  if (
    typeof input.verify !== "string" ||
    !input.verify ||
    input.verify.length > 200
  )
    throw TypeError(`${name}: a verifier is required`);
  const undo = input.undo;
  const hasTool =
    isPlain(undo) &&
    typeof undo.tool === "string" &&
    namePattern.test(undo.tool);
  const hasReason =
    isPlain(undo) && typeof undo.reason === "string" && undo.reason.length > 0;
  if (!hasTool && !hasReason)
    throw TypeError(`${name}: undo needs a tool or a reason there is none`);
  if (
    input.tier === "never" &&
    (typeof input.settings !== "string" || !input.settings)
  )
    throw TypeError(`${name}: a never tool names the Settings page to open`);
  if (!isPlain(input.schema)) throw TypeError(`${name}: schema is required`);
  const schema = {};
  for (const key of Object.keys(input.schema))
    schema[key] = defineSpec(name, key, input.schema[key]);
  if (input.rules !== undefined && typeof input.rules !== "function")
    throw TypeError(`${name}: rules is a function`);
  const view = Object.freeze({
    name,
    tier: input.tier,
    lane: input.lane,
    verify: input.verify,
    undo: Object.freeze(
      hasTool ? { tool: undo.tool } : { reason: undo.reason },
    ),
    noAllow: input.noAllow === true,
    ...(input.settings ? { settings: input.settings } : {}),
    schema: Object.freeze(schema),
  });
  return { view, rules: input.rules };
}

const refuse = (code, message, extra) =>
  Object.freeze({ ok: false, code, message, ...extra });

// A registry is built once from a list and cannot be changed afterwards.
function createRegistry(definitions) {
  const tools = new Map();
  for (const definition of definitions) {
    const tool = define(definition);
    if (tools.has(tool.view.name))
      throw TypeError(`${tool.view.name}: registered twice`);
    tools.set(tool.view.name, tool);
  }
  const names = Object.freeze([...tools.keys()].sort());
  const listed = Object.freeze(names.map((name) => tools.get(name).view));
  return Object.freeze({
    has: (name) => typeof name === "string" && tools.has(name),
    get: (name) =>
      typeof name === "string" ? tools.get(name)?.view : undefined,
    list: () => Object.freeze([...listed]),
    names: () => names,
    // The only way a tool call becomes runnable. Returns the tool's own tier,
    // lane and rebuilt typed args, or a refusal; it never throws.
    check(name, args, context) {
      const tool = typeof name === "string" ? tools.get(name) : undefined;
      if (!tool)
        return refuse("unknown-tool", "That is not a tool SkyFall has.");
      const { view } = tool;
      if (view.tier === "never")
        return refuse("never", "SkyFall won’t do this.", {
          settings: view.settings,
        });
      if (!isPlain(args))
        return refuse("bad-input", `${name}: input must be an object.`);
      if (Reflect.ownKeys(args).length !== Object.keys(args).length)
        return refuse("bad-input", `${name}: unexpected keys.`);
      const out = {};
      for (const key of Object.keys(args)) {
        if (!Object.hasOwn(view.schema, key))
          return refuse("bad-input", `${name}: unknown key.`);
        // A plain data property, read once: a getter could pass the check
        // and answer something else afterwards.
        const own = Object.getOwnPropertyDescriptor(args, key);
        if (!("value" in own))
          return refuse("bad-input", `${name}: invalid ${key}.`);
        const value = own.value;
        if (!checkValue(view.schema[key], value))
          return refuse("bad-input", `${name}: invalid ${key}.`);
        out[key] = value;
      }
      for (const [key, spec] of Object.entries(view.schema))
        if (spec.required && !Object.hasOwn(out, key))
          return refuse("bad-input", `${name}: missing ${key}.`);
      let final = out;
      if (tool.rules) {
        try {
          final = tool.rules({ ...out }, context) ?? out;
        } catch (error) {
          return refuse("bad-input", `${name}: ${error.message}`);
        }
        // What the rules hand back is held to the same schema.
        if (!isPlain(final))
          return refuse("bad-input", `${name}: input must be an object.`);
        for (const key of Object.keys(final))
          if (
            !Object.hasOwn(view.schema, key) ||
            !checkValue(view.schema[key], final[key])
          )
            return refuse("bad-input", `${name}: invalid ${key}.`);
      }
      return Object.freeze({
        ok: true,
        name,
        tier: view.tier,
        lane: view.lane,
        verify: view.verify,
        args: Object.freeze({ ...final }),
      });
    },
  });
}

// The one place tools are registered.
const registry = createRegistry(require("./builtin"));

module.exports = { createRegistry, registry, tiers, lanes };
