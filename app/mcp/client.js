// A small MCP client over stdio (Phase 6, K5, PRODUCT.md MCP-1 to MCP-14).
// No dependency: newline-delimited JSON-RPC 2.0 on the program's stdin and
// stdout, as the MCP stdio transport defines it.
//
// The program is started without a shell: the exact executable with an
// argument array, in a fixed folder, with an environment Aether builds from
// a short allow-list (app/mcp/env.js). Everything it writes is untrusted
// data. A message over the size limit, anything that isn't JSON-RPC, a flood
// of messages Aether didn't ask for or an answer that doesn't come in time
// ends the program. Its stderr is read and thrown away unread, so a flood
// there can't fill memory or block it. A request from the program (sampling,
// roots, elicitation) is answered "not supported": a server can never make
// Aether do anything. One call at a time per program.

const protocolVersion = "2025-06-18";
const limits = Object.freeze({
  // One message from the program, in bytes.
  message: 1024 * 1024,
  // Messages Aether didn't ask for (notifications and requests) over the
  // program's whole life.
  unasked: 200,
  // Pages of `tools/list` followed.
  pages: 4,
  // Milliseconds.
  start: 15_000,
  list: 15_000,
  call: 60_000,
});

class McpError extends Error {
  constructor(code, message) {
    super(message || code);
    this.code = code;
  }
}

const isPlain = (value) =>
  !!value &&
  typeof value === "object" &&
  !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value));

// spawn: child_process.spawn (or a fake). killTree(pid): ends the program's
// own children too, on Windows; child.kill() always runs as well.
function connect({
  spawn,
  command,
  args = [],
  cwd,
  env,
  killTree,
  timeouts = {},
}) {
  const times = { ...limits, ...timeouts };
  let child;
  try {
    child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      windowsHide: true,
      detached: false,
      stdio: ["pipe", "pipe", "pipe"],
    });
  } catch {
    return failed(new McpError("start", "The program couldn’t start."));
  }
  let ended = null;
  let nextId = 1;
  let unasked = 0;
  let buffer = Buffer.alloc(0);
  const pending = new Map();
  let inFlight = false;

  function end(error) {
    if (ended) return;
    ended = error || new McpError("ended", "The program ended.");
    for (const { reject, timer } of pending.values()) {
      clearTimeout(timer);
      reject(ended);
    }
    pending.clear();
    try {
      child.stdin?.destroy?.();
    } catch {}
    const kill = () => {
      try {
        child.kill();
      } catch {}
    };
    // On Windows the program's own children end with it (taskkill /T),
    // and the program alone when that can't run.
    let tree = false;
    try {
      tree = !!(child.pid && killTree && killTree(child.pid, kill));
    } catch {}
    if (!tree) kill();
  }

  function write(message) {
    if (ended) return;
    try {
      child.stdin.write(JSON.stringify(message) + "\n");
    } catch {
      end(new McpError("ended", "The program stopped reading."));
    }
  }

  function receive(line) {
    if (!line.trim()) return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return end(new McpError("protocol", "The program didn’t speak MCP."));
    }
    if (!isPlain(message) || message.jsonrpc !== "2.0")
      return end(new McpError("protocol", "The program didn’t speak MCP."));
    if (typeof message.method === "string") {
      // A request or notification from the program. Never acted on.
      if (++unasked > times.unasked)
        return end(new McpError("flood", "The program sent too much."));
      if (Object.hasOwn(message, "id") && message.id !== null)
        write({
          jsonrpc: "2.0",
          id: message.id,
          error: { code: -32601, message: "Not supported" },
        });
      return;
    }
    const waiting = pending.get(message.id);
    if (!waiting) {
      if (++unasked > times.unasked)
        end(new McpError("flood", "The program sent too much."));
      return;
    }
    pending.delete(message.id);
    clearTimeout(waiting.timer);
    if (isPlain(message.error))
      waiting.reject(new McpError("server", "The program refused."));
    else if (isPlain(message.result)) waiting.resolve(message.result);
    else
      waiting.reject(new McpError("protocol", "The program didn’t speak MCP."));
  }

  child.stdout?.on("data", (chunk) => {
    if (ended) return;
    buffer = Buffer.concat([buffer, chunk]);
    let at;
    while (!ended && (at = buffer.indexOf(10)) >= 0) {
      const line = buffer.subarray(0, at);
      buffer = buffer.subarray(at + 1);
      if (line.length > times.message)
        return end(new McpError("large", "The program’s answer was too long."));
      receive(line.toString("utf8"));
    }
    if (buffer.length > times.message)
      end(new McpError("large", "The program’s answer was too long."));
  });
  // Read and dropped, never kept or shown: it is the program's own text.
  child.stderr?.on("data", () => {});
  child.stderr?.on?.("error", () => {});
  child.stdout?.on?.("error", () => {});
  child.stdin?.on?.("error", () => {});
  child.on?.("error", () =>
    end(new McpError("start", "The program couldn’t start.")),
  );
  child.on?.("exit", () => end());
  // Settles once the program has really gone (or never started), so a
  // caller can wait for its folder and files to be let go of (Windows).
  const exited = new Promise((resolve) => {
    if (typeof child.on !== "function") return resolve();
    child.on("exit", () => resolve());
    child.on("error", () => resolve());
  });
  child.on?.("close", () => end());

  function request(method, params, ms, signal) {
    if (ended) return Promise.reject(ended);
    if (signal?.aborted)
      return Promise.reject(new McpError("stopped", "Stopped."));
    const id = nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        // An answer that never comes: the program is ended, never asked again.
        end(new McpError("timeout", "The program didn’t answer in time."));
      }, ms);
      pending.set(id, { resolve, reject, timer });
      signal?.addEventListener(
        "abort",
        () => end(new McpError("stopped", "Stopped.")),
        { once: true },
      );
      write({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) });
    });
  }

  async function initialize(signal) {
    const result = await request(
      "initialize",
      {
        protocolVersion,
        capabilities: {},
        clientInfo: { name: "Aether", version: "1" },
      },
      times.start,
      signal,
    );
    if (typeof result.protocolVersion !== "string")
      throw new McpError("protocol", "The program didn’t speak MCP.");
    write({ jsonrpc: "2.0", method: "notifications/initialized" });
    const info = isPlain(result.serverInfo) ? result.serverInfo : {};
    return {
      name: typeof info.name === "string" ? info.name.slice(0, 64) : "",
      version:
        typeof info.version === "string" ? info.version.slice(0, 32) : "",
    };
  }

  async function list(signal) {
    const tools = [];
    let cursor;
    for (let page = 0; page < times.pages; page++) {
      const result = await request(
        "tools/list",
        cursor ? { cursor } : undefined,
        times.list,
        signal,
      );
      if (!Array.isArray(result.tools))
        throw new McpError("protocol", "The program didn’t list its tools.");
      tools.push(...result.tools);
      if (tools.length > 64)
        throw new McpError("many", "The program lists too many tools.");
      if (typeof result.nextCursor !== "string" || !result.nextCursor)
        return tools;
      cursor = result.nextCursor.slice(0, 512);
    }
    throw new McpError("many", "The program lists too many tools.");
  }

  async function call(name, args, signal) {
    if (inFlight) throw new McpError("busy", "The program is still answering.");
    inFlight = true;
    try {
      return await request(
        "tools/call",
        { name, arguments: args },
        times.call,
        signal,
      );
    } finally {
      inFlight = false;
    }
  }

  return {
    initialize,
    list,
    call,
    close: () => end(new McpError("stopped", "Stopped.")),
    exited,
    get ended() {
      return !!ended;
    },
    get pid() {
      return child.pid;
    },
  };
}

function failed(error) {
  const no = async () => {
    throw error;
  };
  return {
    initialize: no,
    list: no,
    call: no,
    close() {},
    exited: Promise.resolve(),
    ended: true,
  };
}

// A tool's answer as plain words for the person: only text content, with
// control characters removed and the length capped. Everything else is
// named, never opened. Never executed, parsed for commands or kept.
const resultLimit = 4000;
const controls =
  /[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u2028\u2029\u200e\u200f\u202a-\u202e\u2066-\u2069]/g;
function resultText(result) {
  const parts = [];
  let other = 0;
  const content = Array.isArray(result?.content) ? result.content : [];
  for (const item of content.slice(0, 100)) {
    if (isPlain(item) && item.type === "text" && typeof item.text === "string")
      parts.push(item.text.slice(0, resultLimit + 1));
    else other++;
  }
  let text = parts.join("\n").replace(controls, " ").trim();
  const cut = text.length > resultLimit;
  if (cut) text = text.slice(0, resultLimit);
  return {
    text,
    cut,
    other,
    error: result?.isError === true,
  };
}

module.exports = { connect, resultText, McpError, limits, protocolVersion };
