#!/usr/bin/env node
// Prints what SkyFall detects about Claude Code on this computer:
//
//   node scripts/claude-detect.js
//
// It runs only `claude --version` and `claude auth status`, exactly as
// SkyFall does. It never prints the output of `claude auth status`. From it
// it prints only the sign-in method, when that sign-in ends and the *names*
// of the fields Claude Code answered with, never their values, so a change
// in Claude Code's format can be reported without sharing account details.
// Only names from a known list are printed (`knownAuthFields`); any other
// name is counted, since a value such as an address could arrive as a name.
const {
  ClaudeCode,
  findClaude,
  readAuth,
  authFields,
  authMethods,
  run,
} = require("../app/intelligence/claude-code");

async function detect({
  env = process.env,
  find = findClaude,
  exec = run,
} = {}) {
  const found = find({ env });
  let answer = null;
  const claude = new ClaudeCode({
    env,
    find: () => found,
    exec: async (file, args, options) => {
      const result = await exec(file, args, options);
      // Kept in memory for the field names and never printed.
      if (args.join(" ") === "auth status") answer = result;
      return result;
    },
  });
  const status = await claude.status();
  const lines = [
    "Claude Code:    " +
      (found.file ||
        (found.script
          ? "not usable (npm script " + found.script + ")"
          : "not found")),
    "Version:        " + (status.version || "not checked"),
    "State:          " + status.state,
    "Message:        " + status.message,
  ];
  if (answer) {
    const info = readAuth(answer.stdout);
    const fields = authFields(answer.stdout);
    const method = info
      ? authMethods.includes(info.authMethod)
        ? info.authMethod
        : "not recognised (value not shown)"
      : "none found";
    lines.push(
      "Sign-in method: " + method,
      "Sign-in ends:   " + (info?.loginExpiresAt || "not given"),
      "Exit code:      " + answer.code,
      "Answer fields:  " +
        (fields
          ? (fields.names.join(", ") || "(none)") +
            (fields.others ? " and " + fields.others + " other" : "")
          : "not a JSON object"),
    );
  }
  return lines;
}

if (require.main === module)
  detect().then(
    (lines) => console.log(lines.join("\n")),
    (error) => {
      console.error("Detection failed: " + error.message);
      process.exitCode = 1;
    },
  );

module.exports = { detect };
