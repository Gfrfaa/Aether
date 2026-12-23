// Names each failed test in a GitHub annotation, which can be read without
// signing in; the log can't. Used by .github/workflows/ci.yml, next to the
// normal output, and by scripts/smoke.js for its own error.
const { relative } = require("node:path");
const plain = (text) =>
  String(text)
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A")
    .slice(0, 900);
// The smoke lines in the stack, the helper that gave up first.
const smokeError = (error) => {
  const at = String(error?.stack).match(/smoke[\w-]*\.js:\d+/g) ?? [];
  return `::error title=smoke::${plain([...at, error?.message ?? error].join(" "))}`;
};

module.exports = async function* ciReporter(source) {
  for await (const { type, data } of source) {
    if (type !== "test:fail") continue;
    const { error } = data.details;
    // A file or a group fails with the test in it, which has its own line.
    if (error?.failureType === "subtestsFailed") continue;
    const file = data.file
      ? relative(process.cwd(), data.file).replaceAll("\\", "/")
      : "";
    yield `::error title=${plain(data.name).replace(/[:,]/g, " ")}::${plain(`${file}:${data.line} ${error?.cause?.message ?? error?.message ?? error}`)}\n`;
  }
};
module.exports.smokeError = smokeError;
