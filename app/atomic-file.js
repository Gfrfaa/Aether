const fs = require("node:fs");
const { randomUUID } = require("node:crypto");

// Write the whole file or nothing. A crash or a full disk while writing
// leaves the previous file in place, because the new text only replaces it
// once it is completely on disk.
function writeAtomic(file, text, { mode = 0o600, io = fs } = {}) {
  const next = file + "." + randomUUID() + ".tmp";
  let handle;
  try {
    handle = io.openSync(next, "wx", mode);
    io.writeFileSync(handle, text);
    io.fsyncSync(handle);
    io.closeSync(handle);
    handle = undefined;
    io.renameSync(next, file);
  } finally {
    if (handle !== undefined) io.closeSync(handle);
    io.rmSync(next, { force: true });
  }
}

// Read saved JSON. A file that can't be read as JSON is kept beside the
// original under a new name, so the next save can't erase what was there.
function readJson(file, { io = fs, now = Date.now } = {}) {
  let text;
  try {
    text = io.readFileSync(file, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return { value: undefined };
    return { value: undefined, error };
  }
  try {
    return { value: JSON.parse(text) };
  } catch (error) {
    const kept = file + ".corrupt-" + now();
    try {
      io.renameSync(file, kept);
    } catch {
      return { value: undefined, error };
    }
    return { value: undefined, error, kept };
  }
}

module.exports = { writeAtomic, readJson };
