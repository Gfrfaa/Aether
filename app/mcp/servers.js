// The person's own MCP servers (K5, PRODUCT.md MCP-1 to MCP-14): the typed
// words that add, remove, turn on or off and mark one, the checks on the
// program, and the list file. Pure apart from the `io` main hands it.
//
// A server is added only from words the person typed in the bar, shown
// first in the approval window. A model reply, a tool's answer, a skill, a
// schedule, a page or the screen can't reach these words. The program is
// one executable named exactly (never cmd, PowerShell or another shell) with
// its arguments as a list, started in its own fixed folder.

const path = require("node:path");
const { serverName, fromList, listDigest, aetherName } = require("./tools");

const fileName = "mcp-servers.json";
const maxServers = 8;
const maxArgs = 16;
const maxArg = 512;
const maxFile = 2 * 1024 * 1024;

// Programs that run text as commands. Never started as a server.
const shells = new Set([
  "cmd",
  "command",
  "powershell",
  "powershell_ise",
  "pwsh",
  "wsl",
  "bash",
  "sh",
  "zsh",
  "fish",
  "dash",
  "ksh",
  "csh",
  "tcsh",
  "mshta",
  "wscript",
  "cscript",
  "rundll32",
  "regsvr32",
  "conhost",
  "wt",
  "openfiles",
  "schtasks",
  "msiexec",
  "start",
  "env",
  "sudo",
  "runas",
  "xargs",
]);
// Interpreters and the flags that make them run text given on the line.
const inline = {
  node: ["-e", "--eval", "-p", "--print", "-r", "--require", "--import"],
  python: ["-c"],
  python3: ["-c"],
  py: ["-c"],
  pythonw: ["-c"],
  deno: ["eval"],
  bun: ["-e", "--eval", "-p", "--print"],
  ruby: ["-e"],
  perl: ["-e", "-E"],
  php: ["-r"],
};
const controls = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/;

// "a b "c d"" → ["a", "b", "c d"]. Only double quotes group; nothing is
// expanded or escaped. null for an unclosed quote.
function split(text) {
  const out = [];
  let word = "";
  let quoted = false;
  let started = false;
  for (const char of text) {
    if (char === '"') {
      quoted = !quoted;
      started = true;
    } else if (!quoted && /\s/.test(char)) {
      if (started) out.push(word);
      word = "";
      started = false;
    } else {
      word += char;
      started = true;
    }
  }
  if (quoted) return null;
  if (started) out.push(word);
  return out;
}

// The person's typed words, or null when they aren't about servers.
//   add mcp server <name> <program> [arguments…]
//   remove mcp server <name>
//   turn on mcp server <name> · turn off mcp server <name>
//   mark mcp tool <mcp.server.tool> read-only · mark mcp tool <…> ask
//   mcp servers
function command(input) {
  if (typeof input !== "string" || input.length > 4000) return null;
  const text = input.trim();
  if (/^mcp servers?$/i.test(text)) return { act: "show" };
  let match = /^add (?:an? )?mcp server\s+(\S+)(?:\s+([\s\S]+))?$/i.exec(text);
  if (match) {
    const words = match[2] ? split(match[2]) : [];
    return {
      act: "add",
      name: match[1].toLowerCase(),
      program: words?.[0] ?? null,
      args: words ? words.slice(1) : null,
    };
  }
  match =
    /^(remove|delete|turn on|turn off|enable|disable) mcp server\s+(\S+)$/i.exec(
      text,
    );
  if (match) {
    const verb = match[1].toLowerCase();
    return {
      act:
        verb === "remove" || verb === "delete"
          ? "remove"
          : verb === "turn on" || verb === "enable"
            ? "on"
            : "off",
      name: match[2].toLowerCase(),
    };
  }
  match = /^mark mcp tool\s+(\S+)\s+(read-only|read only|ask|ask first)$/i.exec(
    text,
  );
  if (match)
    return {
      act: "mark",
      tool: match[1].toLowerCase(),
      read: /^read/i.test(match[2]),
    };
  // Something that starts like one, but isn't one: told how, never asked.
  if (
    /^(add|remove|delete|turn on|turn off|enable|disable|mark) mcp\b/i.test(
      text,
    )
  )
    return { act: "help" };
  return null;
}

// The program the person named, as one absolute executable, or a reason.
// `find(name)` searches PATH; `isFile(path)` says whether a file is there.
function program(given, args, { platform, find, isFile }) {
  if (typeof given !== "string" || !given || controls.test(given))
    return { why: "program" };
  const win = platform === "win32";
  const p = win ? path.win32 : path.posix;
  let full;
  if (p.isAbsolute(given)) full = p.normalize(given);
  else if (/[\\/]/.test(given)) return { why: "relative" };
  else full = find(given);
  if (!full || !isFile(full)) return { why: "missing" };
  const ext = p.extname(full).toLowerCase();
  if (win && ext !== ".exe") return { why: "exe" };
  const base = p.basename(full, win ? p.extname(full) : "").toLowerCase();
  if (shells.has(base) || shells.has(base.replace(/\d+$/, "")))
    return { why: "shell" };
  if (!Array.isArray(args) || args.length > maxArgs) return { why: "args" };
  for (const arg of args)
    if (typeof arg !== "string" || arg.length > maxArg || controls.test(arg))
      return { why: "args" };
  const flags = inline[base] ?? inline[base.replace(/[\d.]+$/, "")];
  if (flags && args.some((arg) => flags.includes(arg.toLowerCase())))
    return { why: "inline" };
  return { command: full, args: [...args] };
}

// One record of the list file, checked again whenever it is read: a
// hand-edited file can't add a shell, a relative program or a tool Aether
// wouldn't have registered.
function check(record, { platform, builtin, isFile }) {
  if (!record || typeof record !== "object" || Array.isArray(record))
    return null;
  const keys = Object.keys(record).sort().join(",");
  if (keys !== "args,command,cwd,digest,enabled,listed,name,read") return null;
  const {
    name,
    command: cmd,
    args,
    cwd,
    enabled,
    listed,
    read,
    digest,
  } = record;
  if (typeof name !== "string" || !serverName.test(name)) return null;
  const made = program(cmd, args, {
    platform,
    find: () => null,
    isFile: isFile ?? (() => true),
  });
  if (made.why || made.command !== cmd) return null;
  const p = platform === "win32" ? path.win32 : path.posix;
  if (typeof cwd !== "string" || !p.isAbsolute(cwd) || controls.test(cwd))
    return null;
  if (typeof enabled !== "boolean") return null;
  if (typeof digest !== "string" || !/^[0-9a-f]{64}$/.test(digest)) return null;
  if (!Array.isArray(listed) || listDigest(listed) !== digest) return null;
  const tools = fromList(name, listed, builtin);
  if (tools.why) return null;
  if (
    !Array.isArray(read) ||
    read.length > tools.tools.length ||
    read.some(
      (tool) =>
        typeof tool !== "string" ||
        !aetherName.test(tool) ||
        !tools.tools.some((t) => t.name === tool),
    )
  )
    return null;
  return {
    name,
    command: cmd,
    args: [...args],
    cwd,
    enabled,
    digest,
    listed,
    read: [...new Set(read)],
    tools: tools.tools.map((tool) => ({
      ...tool,
      read: read.includes(tool.name),
    })),
    refused: tools.refused,
  };
}

// The list, from a file Aether wrote. A record that fails its check is
// left out (and stays out when the list is next written).
function load(text, options) {
  if (typeof text !== "string" || text.length > maxFile) return [];
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return [];
  }
  if (!data || data.version !== 1 || !Array.isArray(data.servers)) return [];
  const out = [];
  for (const record of data.servers.slice(0, maxServers)) {
    const checked = check(record, options);
    if (checked && !out.some((s) => s.name === checked.name)) out.push(checked);
  }
  return out;
}

function save(servers) {
  return JSON.stringify({
    version: 1,
    servers: servers.map((s) => ({
      name: s.name,
      command: s.command,
      args: s.args,
      cwd: s.cwd,
      enabled: s.enabled,
      digest: s.digest,
      listed: s.listed,
      read: s.read,
    })),
  });
}

module.exports = {
  command,
  split,
  program,
  check,
  load,
  save,
  fileName,
  maxServers,
  shells,
};
