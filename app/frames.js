// Pure helpers for screen frames: noticing an unchanged frame, choosing the
// size and JPEG quality a model accepts, and turning a 0–1000 grid region into
// pixels. Nothing here encodes, resizes or keeps an image. The caller does that.
const { createHash } = require("node:crypto");

// Only inline images can be compared. A remote URL could return different
// pixels on every request, so it always counts as changed.
const inline = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;
function digest(frame) {
  if (Buffer.isBuffer(frame) || frame instanceof Uint8Array)
    return frame.length
      ? createHash("sha256").update(frame).digest("hex")
      : undefined;
  if (
    typeof frame !== "string" ||
    !inline.test(frame) ||
    (frame.length - frame.indexOf(",") - 1) % 4
  )
    return;
  return createHash("sha256").update(frame).digest("hex");
}

// Remembers only the last hash for each stream, never the image. Equal bytes
// are unchanged. Two JPEGs that look the same but differ in a single byte count
// as changed: a caller that wants to ignore encoder noise hashes the raw pixels
// before it encodes them.
//
// `seen()` answers `{ changed, id, first }`:
// - `changed` is false only when this frame's bytes equal the last one's;
// - `id` is the frame's hash, or undefined for a frame that can't be compared;
// - `first` is true when there was no earlier comparable frame to compare with.
// A frame that can't be compared also forgets the last one, as Codex does today.
function createDedupe() {
  const last = new Map();
  return {
    seen(frame, stream = "default") {
      const id = digest(frame);
      const before = last.get(stream);
      if (id === undefined) last.delete(stream);
      else last.set(stream, id);
      return {
        changed: id === undefined || id !== before,
        id,
        first: before === undefined,
      };
    },
    reset(stream) {
      if (stream === undefined) last.clear();
      else last.delete(stream);
    },
  };
}

// The image limits of each kind of model SkyFall talks to. Claude's come from
// AUDIT.md §6: a long edge of 2576 px and 4784 visual tokens, and an oversized
// screenshot is rejected rather than resized. `default` keeps today's
// behaviour: a long edge of 1440 px and JPEG quality 78. `standard` is the
// older 1568 px / 1568 token limit, used in Anthropic's documented example.
const tile = 28;
const limits = Object.freeze({
  default: Object.freeze({ maxEdge: 1440, maxTokens: Infinity, quality: 78 }),
  claude: Object.freeze({ maxEdge: 2576, maxTokens: 4784, quality: 78 }),
  standard: Object.freeze({ maxEdge: 1568, maxTokens: 1568, quality: 78 }),
});

const tokens = ({ width, height }) =>
  Math.ceil(width / tile) * Math.ceil(height / tile);

function dimension(value, name) {
  if (!Number.isFinite(value) || value < 1)
    throw Error(`The image ${name} must be at least 1 pixel.`);
  return Math.floor(value);
}

// The largest size with the same shape that fits both limits. It never makes an
// image bigger. The long edge is searched in whole pixels and the short edge is
// rounded from it, so the same input always gives the same answer.
// A limit is a positive number or Infinity (no limit). Anything else (NaN,
// zero, a negative number, a string) is a caller's mistake, never "1×1".
function limit(value, name) {
  if (typeof value !== "number" || !(value > 0))
    throw new TypeError(`${name} must be a positive number.`);
  return value;
}
function fit(size, { maxEdge = Infinity, maxTokens = Infinity } = {}) {
  limit(maxEdge, "maxEdge");
  limit(maxTokens, "maxTokens");
  const width = dimension(size?.width, "width");
  const height = dimension(size?.height, "height");
  const within = (s) => s.width <= maxEdge && s.height <= maxEdge;
  if (within({ width, height }) && tokens({ width, height }) <= maxTokens)
    return { width, height };
  const wide = width >= height;
  const long = wide ? width : height;
  const short = wide ? height : width;
  const at = (edge) => {
    const other = Math.max(1, Math.round((edge * short) / long));
    return wide
      ? { width: edge, height: other }
      : { width: other, height: edge };
  };
  // Both edges grow with the long edge, so the token count does too.
  let low = 1,
    high = Math.max(1, Math.min(long, Math.floor(maxEdge)));
  if (tokens(at(low)) > maxTokens || !within(at(low))) return at(1);
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    const s = at(mid);
    if (within(s) && tokens(s) <= maxTokens) low = mid;
    else high = mid - 1;
  }
  return at(low);
}

// JPEG quality for a frame. It stays at the preset's quality (78 by default)
// and only goes lower when the caller names a byte budget that the frame
// exceeds. `bytes` is the size of the last encoding at `at` quality, if the
// caller has one. A frame already within the budget keeps that quality, so
// the choice doesn't swing back and forth between frames. Without `bytes`, the size is estimated at half a byte per pixel,
// which is on the high side for a screen. Returns a whole number; the caller
// encodes.
const lowest = 40;
function quality(size, { preset = "default", maxBytes, bytes, at } = {}) {
  const base = (limits[preset] ?? limits.default).quality;
  if (!Number.isFinite(maxBytes) || maxBytes <= 0) return base;
  const width = dimension(size?.width, "width");
  const height = dimension(size?.height, "height");
  const from = Number.isFinite(at) && at > 0 ? at : base;
  const estimate =
    Number.isFinite(bytes) && bytes > 0 ? bytes : width * height * 0.5;
  if (estimate <= maxBytes) return Math.min(base, Math.round(from));
  const next = Math.floor((from * maxBytes) / estimate);
  return Math.max(lowest, Math.min(base, next));
}

// Pixels for a region named on the 0–1000 grid: `{ x, y, w, h }`, the same
// shape the `crop` kind takes. The rect is clamped to the image and is at least
// 1×1. `output` is the size to send, which keeps the crop's full resolution up
// to `maxEdge` and `maxTokens`, and never upscales.
function region(grid, size, { maxEdge = Infinity, maxTokens = Infinity } = {}) {
  const width = dimension(size?.width, "width");
  const height = dimension(size?.height, "height");
  const part = (name) => {
    const value = grid?.[name];
    if (!Number.isFinite(value))
      throw Error("That region isn’t on the screen.");
    return Math.min(1000, Math.max(0, value));
  };
  const gx = part("x"),
    gy = part("y"),
    gw = part("w"),
    gh = part("h");
  const x = Math.min(width - 1, Math.floor((width * gx) / 1000));
  const y = Math.min(height - 1, Math.floor((height * gy) / 1000));
  const w = Math.min(width - x, Math.max(1, Math.floor((width * gw) / 1000)));
  const h = Math.min(height - y, Math.max(1, Math.floor((height * gh) / 1000)));
  return {
    x,
    y,
    width: w,
    height: h,
    output: fit({ width: w, height: h }, { maxEdge, maxTokens }),
  };
}

module.exports = { createDedupe, fit, limits, quality, region, tokens };
