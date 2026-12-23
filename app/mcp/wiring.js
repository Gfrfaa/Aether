// The person's MCP servers, put together (Phase 6, K5 and K6, PRODUCT.md
// MCP-1 to MCP-14). main.js hands this its approval window, journal, list
// file and process start, and calls it from four places only: the bar's
// typed words, an AI's proposed call (Claude), the Settings page's buttons
// and the stop paths.
//
// - A server is added only from the bar's typed words, after two questions
//   in the approval window: whether to start the program to see its tools
//   (the exact program, arguments and folder), then whether to add it (the
//   tools it offers and those Aether refused). A no, Stop or silence adds
//   nothing.
// - Every tool is registered with the built-in ones in one registry
//   (app/tools/registry.js), named mcp.<server>.<tool>, at Tier 2: each call
//   asks first, showing the values. Only the person's own typed words mark a
//   tool read-only.
// - A call starts the program, checks its tool list is still the one the
//   person approved, makes the one call and ends the program, whatever
//   happens: a no, Stop, the emergency stop, quit, a timeout or an error.
// - What a tool answers is untrusted data: plain words, capped, shown to the
//   person and nothing else. It is never run, never read as a command and
//   never reaches the bar's words, a schedule, a procedure, memory, a mode,
//   an approval or this list.

const path = require("node:path");
const { createRegistry } = require("../tools/registry");
const builtinDefinitions = require("../tools/builtin");
const { registry: builtin } = require("../tools/registry");
const {
  fromList,
  definition,
  remoteArgs,
  aetherName,
  limits: toolLimits,
} = require("./tools");
const { connect, resultText } = require("./client");
const { serverEnvironment } = require("./env");
const servers = require("./servers");

// Why the person's words couldn't add a server, in Aether's own words.
function why(code, tr) {
  switch (code) {
    case "name":
      return tr("A server name is a short lowercase word, like files.");
    case "program":
      return tr(
        "Type the program after the name: add mcp server files C:\\Tools\\files-server.exe",
      );
    case "relative":
      return tr(
        "Name the program by its full path, or by a name Windows finds.",
      );
    case "missing":
      return tr("Aether can’t find that program.");
    case "exe":
      return tr(
        "Aether starts only an .exe program as a server. A .cmd, .bat or script needs a shell, and Aether never starts one.",
      );
    case "shell":
      return tr(
        "Aether never starts a command shell, PowerShell or a script host as a server.",
      );
    case "args":
      return tr("Up to 16 arguments, each up to 512 characters.");
    case "inline":
      return tr(
        "Aether doesn’t start a program with code written on the line. Point it at the server’s file instead.",
      );
    default:
      return tr("A quote isn’t closed.");
  }
}
// Why one tool wasn't offered.
function refusal(code, tr) {
  switch (code) {
    case "nested":
      return tr("it takes lists or groups of values");
    case "keyword":
      return tr("its schema uses words Aether doesn’t check");
    case "open":
      return tr("it accepts inputs it doesn’t name");
    case "inputs":
      return tr("it takes more than 16 inputs");
    case "large":
      return tr("its schema is too long");
    case "about":
      return tr("its description is too long");
    case "taken":
      return tr("its name is taken");
    case "name":
      return tr("its name can’t be used");
    default:
      return tr("its schema can’t be checked");
  }
}

function createMcp({
  dir,
  spawn,
  killTree,
  find,
  isFile,
  read,
  write,
  makeDir,
  env = process.env,
  platform = process.platform,
  review,
  journal,
  tr = (text, values) =>
    text.replace(/\{(\w+)\}/g, (gap, key) => values?.[key] ?? gap),
  timeouts,
  changed = () => {},
  // Told each call's tool, tier and outcome, for autonomous mode's record
  // of the run (AUTO-8). It decides nothing and can't stop a question.
  noted = () => {},
}) {
  const file = path.join(dir, servers.fileName);
  const p = platform === "win32" ? path.win32 : path.posix;
  const options = { platform, builtin };
  let list = null;
  let tools = null;
  let adding = false;
  // Programs running now, each for one question or one call.
  const running = new Set();

  function all() {
    if (!list) {
      let text = null;
      try {
        text = read(file);
      } catch {}
      list = servers.load(text, options);
    }
    return list;
  }
  function keep(next) {
    write(file, servers.save(next));
    list = next;
    tools = null;
    changed();
  }
  // Built-in tools and every enabled server's tools in one registry. Two
  // tools of the same name can't both register, so none can stand in for
  // one of Aether's own.
  function registry() {
    if (tools) return tools;
    const mine = all()
      .filter((s) => s.enabled)
      .flatMap((s) => s.tools.map(definition));
    tools = createRegistry([...builtinDefinitions, ...mine]);
    return tools;
  }
  function owner(name) {
    for (const server of all())
      for (const tool of server.tools)
        if (tool.name === name) return { server, tool };
    return null;
  }

  function start(server, signal) {
    const connection = connect({
      spawn,
      command: server.command,
      args: server.args,
      cwd: server.cwd,
      env: serverEnvironment(env),
      killTree,
      timeouts,
    });
    running.add(connection);
    const stopped = () => connection.close();
    signal?.addEventListener("abort", stopped, { once: true });
    return {
      connection,
      // Ends the program and waits until it has gone, at most two
      // seconds, so nothing it held (its folder, a file) outlives the call.
      end() {
        signal?.removeEventListener("abort", stopped);
        connection.close();
        running.delete(connection);
        return Promise.race([
          connection.exited,
          new Promise((resolve) => setTimeout(resolve, 2000).unref?.()),
        ]);
      },
    };
  }

  // ---- The bar's typed words -------------------------------------------
  // Only the "command" handler in main.js calls this.
  async function said(words, signal) {
    switch (words.act) {
      case "help":
        return tr(
          "To add a server, type: add mcp server <name> <program> <arguments>.",
        );
      case "show":
        return null;
      case "add":
        return add(words, signal);
      case "remove":
        return remove(words.name, signal);
      case "on":
      case "off":
        return turn(words.name, words.act === "on");
      case "mark":
        return mark(words.tool, words.read, signal);
      default:
        return tr("Aether couldn’t do that.");
    }
  }

  async function add({ name, program, args }, signal) {
    if (args === null) return why("quote", tr);
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(name)) return why("name", tr);
    if (all().some((s) => s.name === name))
      return tr("There’s already a server called {name}.", { name });
    if (all().length >= servers.maxServers)
      return tr("Aether keeps up to 8 servers. Remove one first.");
    if (!program) return why("program", tr);
    const made = servers.program(program, args, { platform, find, isFile });
    if (made.why) return why(made.why, tr);
    if (adding) return tr("Finish adding the other server first.");
    adding = true;
    try {
      const cwd = p.join(dir, "mcp", name);
      const shown = made.args.length
        ? made.args.map((arg) => (/\s/.test(arg) ? `"${arg}"` : arg)).join(" ")
        : tr("none");
      const first = await review(
        {
          title: tr("Start {program} to see the tools it offers?", {
            program: p.basename(made.command),
          }),
          details: [
            tr("Program: {value}", { value: made.command }),
            tr("Arguments: {value}", { value: shown }),
            tr("Folder: {value}", { value: cwd }),
            tr(
              "It starts without your keys or sign-ins and ends after listing its tools. Its own internet use is up to it; Aether adds no destination.",
            ),
          ].join("\n"),
          yes: tr("Start it"),
          no: tr("Don’t start"),
        },
        signal,
      );
      if (!first) return tr("Not added. Nothing was started.");
      try {
        makeDir(cwd);
      } catch {
        return tr(
          "Aether couldn’t make the server’s folder. Nothing was added.",
        );
      }
      const server = { name, command: made.command, args: made.args, cwd };
      const run = start(server, signal);
      let listed;
      try {
        await run.connection.initialize(signal);
        listed = await run.connection.list(signal);
      } catch (error) {
        return failure(error);
      } finally {
        await run.end();
      }
      const found = fromList(name, listed, builtin);
      if (found.why === "many")
        return tr("That server offers more than 32 tools. Nothing was added.");
      if (found.why)
        return tr(
          "That server offers no tool Aether can check. Nothing was added.",
        );
      const offered = found.tools.map((tool) =>
        tr("• {tool}, {count} inputs", {
          tool: tool.name,
          count: Object.keys(tool.schema).length,
        }),
      );
      const refused = found.refused
        .slice(0, 8)
        .map((r) =>
          tr("• {tool}: {why}", { tool: r.remote, why: refusal(r.why, tr) }),
        );
      const second = await review(
        {
          title: tr("Add {name} with {count} tools?", {
            name,
            count: found.tools.length,
          }),
          details: [
            ...offered,
            ...(refused.length ? [tr("Not offered:"), ...refused] : []),
            tr(
              "Each tool asks you before it runs, and shows you the values it sends. What it answers is shown to you and nothing else.",
            ),
          ].join("\n"),
          yes: tr("Add server"),
          no: tr("Don’t add"),
        },
        signal,
      );
      if (!second) return tr("Not added.");
      if (all().some((s) => s.name === name))
        return tr("There’s already a server called {name}.", { name });
      try {
        keep([
          ...all(),
          {
            ...server,
            enabled: true,
            digest: found.digest,
            listed,
            read: [],
            tools: found.tools.map((t) => ({ ...t, read: false })),
            refused: found.refused,
          },
        ]);
      } catch {
        return tr("Aether couldn’t save the server. Nothing was added.");
      }
      return tr("Added {name}. Its tools ask you before each run.", { name });
    } finally {
      adding = false;
    }
  }

  function failure(error) {
    switch (error?.code) {
      case "stopped":
        return tr("Stopped. Nothing was added.");
      case "timeout":
        return tr("The program didn’t answer in time. Nothing was added.");
      case "large":
      case "flood":
        return tr("The program sent too much. Nothing was added.");
      case "many":
        return tr("That server offers more than 32 tools. Nothing was added.");
      case "start":
        return tr("The program couldn’t start. Nothing was added.");
      default:
        return tr(
          "The program didn’t answer as an MCP server. Nothing was added.",
        );
    }
  }

  async function remove(name, signal) {
    const server = all().find((s) => s.name === name);
    if (!server) return tr("There’s no server called {name}.", { name });
    const yes = await review(
      {
        title: tr("Remove {name}?", { name }),
        details: tr(
          "Its {count} tools go from Aether. Its folder and the program stay on this PC.",
          { count: server.tools.length },
        ),
        yes: tr("Remove"),
        no: tr("Keep it"),
      },
      signal,
    );
    if (!yes) return tr("Kept.");
    try {
      keep(all().filter((s) => s !== server));
    } catch {
      return tr("Aether couldn’t save that. Nothing changed.");
    }
    return tr("Removed {name}.", { name });
  }

  function turn(name, on) {
    const server = all().find((s) => s.name === name);
    if (!server) return tr("There’s no server called {name}.", { name });
    if (server.enabled === on)
      return on
        ? tr("{name} is already on.", { name })
        : tr("{name} is already off.", { name });
    try {
      keep(all().map((s) => (s === server ? { ...s, enabled: on } : s)));
    } catch {
      return tr("Aether couldn’t save that. Nothing changed.");
    }
    return on
      ? tr("{name} is on. Its tools ask you before each run.", { name })
      : tr("{name} is off. Aether won’t start it.", { name });
  }

  async function mark(name, readOnly, signal) {
    const found = aetherName.test(name) ? owner(name) : null;
    if (!found)
      return tr("There’s no server tool called {tool}.", { tool: name });
    const { server, tool } = found;
    if (tool.read === readOnly)
      return readOnly
        ? tr("{tool} already runs without asking.", { tool: name })
        : tr("{tool} already asks first.", { tool: name });
    // Lowering a tier asks; raising it back never needs to.
    if (readOnly) {
      const yes = await review(
        {
          title: tr("Let {tool} run without asking?", { tool: name }),
          details: tr(
            "Only when it just reads. Aether can’t check what another program does: mark it only if you know it changes nothing.",
          ),
          yes: tr("Don’t ask"),
          no: tr("Keep asking"),
        },
        signal,
      );
      if (!yes) return tr("It still asks first.");
    }
    const read = readOnly
      ? [...server.read, name]
      : server.read.filter((t) => t !== name);
    try {
      keep(
        all().map((s) =>
          s === server
            ? {
                ...s,
                read,
                tools: s.tools.map((t) => ({
                  ...t,
                  read: read.includes(t.name),
                })),
              }
            : s,
        ),
      );
    } catch {
      return tr("Aether couldn’t save that. Nothing changed.");
    }
    return readOnly
      ? tr("{tool} now runs without asking.", { tool: name })
      : tr("{tool} asks first again.", { tool: name });
  }

  // ---- An AI's proposed call ------------------------------------------
  // The tools an AI may propose, for its request: names, the server's own
  // short description (untrusted) and the inputs. Bounded.
  function offered() {
    const out = [];
    for (const server of all())
      if (server.enabled)
        for (const tool of server.tools) {
          if (out.length >= toolLimits.tools) return out;
          out.push({
            tool: tool.name,
            about: tool.about,
            inputs: Object.fromEntries(
              Object.entries(tool.schema).map(([key, spec]) => [
                key,
                {
                  type: spec.type,
                  ...(spec.required ? { required: true } : {}),
                  ...(spec.enum ? { enum: spec.enum } : {}),
                  ...(spec.max !== undefined && spec.type === "string"
                    ? { maxLength: spec.max }
                    : {}),
                  ...(spec.type === "number" || spec.type === "integer"
                    ? { minimum: spec.min, maximum: spec.max }
                    : {}),
                },
              ]),
            ),
          });
        }
    return out;
  }

  // One call an AI proposed: { tool, args }. Checked by the registry against
  // the schema the person approved, asked in the approval window unless the
  // person marked the tool read-only, run once, and answered with Aether's
  // own words around the program's. Never throws.
  let calling = false;
  async function call(proposed, signal) {
    const name = proposed?.tool;
    if (typeof name !== "string" || !aetherName.test(name))
      return tr("That isn’t a server tool Aether has.");
    const found = owner(name);
    if (!found || !found.server.enabled)
      return tr("That isn’t a server tool Aether has.");
    const checked = registry().check(name, proposed.args);
    if (!checked.ok || !checked.name.startsWith("mcp."))
      return tr(
        "The tool’s values didn’t pass Aether’s checks, so it didn’t run.",
      );
    const sent = remoteArgs(found.tool, checked.args);
    if (!sent)
      return tr(
        "The tool’s values didn’t pass Aether’s checks, so it didn’t run.",
      );
    const { server, tool } = found;
    if (calling) return tr("Another server tool is still running.");
    calling = true;
    let intent = null;
    const tier = checked.tier === "read" ? 0 : 2;
    const record = (outcome) => {
      try {
        noted({ tool: name, tier: tier ? "2" : "read", outcome });
      } catch {}
    };
    try {
      if (checked.tier !== "read") {
        const values = Object.entries(checked.args).map(([key, value]) =>
          tr("{key}: {value}", {
            key,
            value: String(value).slice(0, 300),
          }),
        );
        const yes = await review(
          {
            title: tr("Run {tool} from {name}?", {
              tool: tool.remote.slice(0, 64),
              name: server.name,
            }),
            details: [
              ...(values.length ? values : [tr("No values.")]),
              tr(
                "Your AI asked for this. {program} runs it. What it answers is shown to you; Aether doesn’t act on it.",
                { program: p.basename(server.command) },
              ),
            ].join("\n"),
            yes: tr("Run"),
            no: tr("Don’t run"),
          },
          signal,
        );
        if (!yes) {
          note(name, tier, "refused");
          record("refused");
          return tr("Not run.");
        }
      }
      if (signal?.aborted) return tr("Stopped.");
      try {
        intent = journal?.intend({ tool: name, tier });
      } catch {
        return tr("Aether couldn’t write its journal, so the tool didn’t run.");
      }
      const run = start(server, signal);
      let result;
      try {
        await run.connection.initialize(signal);
        // The tools must be exactly the ones the person approved.
        const listed = await run.connection.list(signal);
        const again = fromList(server.name, listed, builtin);
        if (again.digest !== server.digest) {
          finish(intent, "refused");
          record("refused");
          intent = null;
          turnOff(server);
          return tr(
            "{name} now offers different tools, so Aether turned it off. Add it again to see them.",
            { name: server.name },
          );
        }
        result = await run.connection.call(tool.remote, sent, signal);
      } catch (error) {
        finish(intent, "failed");
        record("failed");
        intent = null;
        if (error?.code === "stopped" || signal?.aborted) return tr("Stopped.");
        if (error?.code === "timeout")
          return tr("{name} didn’t answer in time, so Aether ended it.", {
            name: server.name,
          });
        if (error?.code === "large" || error?.code === "flood")
          return tr("{name} sent too much, so Aether ended it.", {
            name: server.name,
          });
        return tr("{name} couldn’t run the tool.", { name: server.name });
      } finally {
        await run.end();
      }
      const answer = resultText(result);
      finish(intent, answer.error ? "failed" : "done");
      record(answer.error ? "failed" : "done");
      intent = null;
      // Aether's own words first, so the program's can never begin the
      // message or be read as Aether's.
      const lines = [
        answer.error
          ? tr("{name} said the tool failed:", { name: server.name })
          : tr("{name} answered:", { name: server.name }),
        answer.text || tr("(No words.)"),
      ];
      if (answer.cut) lines.push(tr("(Shortened.)"));
      if (answer.other)
        lines.push(
          tr("({count} parts that aren’t words weren’t shown.)", {
            count: answer.other,
          }),
        );
      return lines.join("\n");
    } finally {
      if (intent) finish(intent, "failed");
      calling = false;
    }
  }
  function note(name, tier, outcome) {
    try {
      const id = journal?.intend({ tool: name, tier });
      if (id) journal.finish(id, { outcome });
    } catch {}
  }
  function finish(intent, outcome) {
    try {
      if (intent) journal.finish(intent, { outcome });
    } catch {}
  }
  function turnOff(server) {
    try {
      keep(
        all().map((s) =>
          s.name === server.name ? { ...s, enabled: false } : s,
        ),
      );
    } catch {}
  }

  // ---- The Settings page ----------------------------------------------
  // What the Tool servers page shows: Aether's own words about each server.
  function view() {
    return all().map((s) => ({
      name: s.name,
      program: p.basename(s.command),
      tools: s.tools.length,
      read: s.read.length,
      enabled: s.enabled,
    }));
  }
  // A button on that page. Remove asks in the approval window.
  async function act(what, name, signal) {
    if (typeof name !== "string" || !/^[a-z][a-z0-9_]{0,23}$/.test(name))
      return view();
    if (what === "on" || what === "off") turn(name, what === "on");
    else if (what === "remove") await remove(name, signal);
    return view();
  }

  // ---- Stop paths ------------------------------------------------------
  // Stop, the emergency stop, quit and a crash: every running program ends
  // now, in this tick.
  function stopAll() {
    for (const connection of running) connection.close();
    running.clear();
  }

  return {
    words: said,
    command: servers.command,
    offered,
    call,
    view,
    act,
    registry,
    stop: stopAll,
    close: stopAll,
    get running() {
      return running.size;
    },
  };
}

module.exports = { createMcp };
