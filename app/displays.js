// Which display a task works on, and how the model's 0–1000 grid maps onto it.
//
// Pure functions. Nothing here imports Electron: callers pass the display
// objects from `screen.getAllDisplays()` and, on Windows, a converter built
// from `screen.dipToScreenRect`.
//
// Three coordinate spaces:
// - grid: 0–1000 on each axis, relative to the chosen display only.
// - DIP: Electron's device-independent pixels (`display.bounds`), the space of
//   windows, the overlay and `screen.getCursorScreenPoint()`.
// - physical: device pixels across the virtual desktop. Windows input
//   (`windowsClick`) and the UIA helper use these, and they can be negative for
//   a display to the left of or above the primary one.
//
// Physical rects come from `options.toScreenRect(dipRect)` when given. On
// Windows that must be `(r) => screen.dipToScreenRect(null, r)`: with mixed
// scale factors, Windows lays displays out edge to edge in physical pixels, so
// a display's physical origin is not its DIP origin times its scale factor.
// Without a converter the origin and size are both multiplied by the display's
// scale factor. That is exact on macOS, where input uses DIP anyway, on Linux
// with one scale factor, and for any single display, but on Windows with mixed
// scale factors it puts every non-primary display in the wrong place. Real
// mixed-DPI hardware is the only way to confirm the converter path.

const GRID = 1000;

const finite = (...values) => values.every(Number.isFinite);

function rectOf(value) {
  if (!value || typeof value !== "object") return null;
  const { x, y, width, height } = value;
  if (!finite(x, y, width, height) || width <= 0 || height <= 0) return null;
  return { x, y, width, height };
}

function scaleOf(display) {
  const scale = display?.scaleFactor;
  return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

// Half-open: a point on an edge shared by two displays belongs to the one on
// its right or below, never to both.
const contains = (r, p) =>
  p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;

function overlap(a, b) {
  const w = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// The display in DIP and physical pixels. Null when the display or the
// converter's answer can't be trusted, so callers fall back to the primary.
function frame(display, { toScreenRect } = {}) {
  const dip = rectOf(display?.bounds);
  if (!dip) return null;
  const scale = scaleOf(display);
  let physical;
  if (toScreenRect) {
    try {
      physical = rectOf(toScreenRect({ ...dip }));
    } catch {
      physical = null;
    }
    if (!physical) return null;
  } else
    physical = {
      x: Math.round(dip.x * scale),
      y: Math.round(dip.y * scale),
      width: Math.round(dip.width * scale),
      height: Math.round(dip.height * scale),
    };
  return { id: display.id, scaleFactor: scale, dip, physical };
}

const valid = (displays) =>
  Array.isArray(displays) ? displays.filter((d) => rectOf(d?.bounds)) : [];

function primaryOf(displays, primary) {
  const id = primary && typeof primary === "object" ? primary.id : primary;
  const list = valid(displays);
  return (
    list.find((d) => d.id === id) ||
    (primary && typeof primary === "object" && rectOf(primary.bounds)
      ? primary
      : null) ||
    list[0] ||
    null
  );
}

// The display that holds the foreground window: the one it overlaps most.
// `rect` is in DIP unless `physical` is set, in which case each display's
// physical rect (from `toScreenRect` or scale maths) is compared instead.
// Ties go to the primary display, then to the first one listed. With no
// usable rect or no overlap, the primary display. Strict selection for sharing
// refuses ambiguous placement, missing conversions and unknown windows.
function targetDisplay(displays, rect, options = {}) {
  const { primary, physical = false, strict = false } = options;
  const fallback = primaryOf(displays, primary);
  const window = rectOf(rect);
  if (!window) return strict ? null : fallback;
  let best = null,
    most = 0;
  for (const display of valid(displays)) {
    const f = physical ? frame(display, options) : null;
    if (physical && !f) {
      if (strict) return null;
      continue;
    }
    const area = overlap(window, physical ? f.physical : display.bounds);
    if (strict && area === most) {
      best = null;
      continue;
    }
    if (
      area > most ||
      (area === most && area > 0 && fallback && display.id === fallback.id)
    ) {
      best = display;
      most = area;
    }
  }
  return strict ? best : best || fallback;
}

// The display a DIP point is on, by half-open containment.
function displayAt(displays, point, options = {}) {
  if (!point || !finite(point.x, point.y)) return null;
  const space = options.physical ? "physical" : "dip";
  for (const display of valid(displays)) {
    const f = frame(display, options);
    if (f && contains(f[space], point)) return display;
  }
  return null;
}

const clampGrid = (v) =>
  Math.min(GRID, Math.max(0, Number.isFinite(v) ? v : 0));

// Grid to the nearest pixel, the sum main.js has always used: round, then
// keep it on the display. 1000 is the far edge, so it lands on the last
// pixel rather than off the display.
const nearest = (v, size) =>
  Math.min(size - 1, Math.round((clampGrid(v) * size) / GRID));
function toPixels(r, g) {
  return { x: r.x + nearest(g?.x, r.width), y: r.y + nearest(g?.y, r.height) };
}

// A whole pixel `i` along an edge of `size` pixels to the middle of the stretch
// that rounds to it (toPixels): half a pixel either side, except that the
// first pixel's stretch starts at 0 and the last pixel's runs to the far edge.
// Any other position is left as it is.
function middle(i, size) {
  if (!Number.isInteger(i) || i < 0 || i >= size) return i;
  const from = Math.max(0, i - 0.5),
    to = i === size - 1 ? size : i + 0.5;
  return (from + to) / 2;
}
// A pixel to the grid at the middle of its stretch, so pixel → grid → pixel
// is exact and grid → pixel → grid is off by at most three quarters of a
// pixel (under 1 unit on any display at least 750 pixels across).
function toGrid(r, p) {
  if (!p || !finite(p.x, p.y)) return null;
  return {
    x: (middle(p.x - r.x, r.width) * GRID) / r.width,
    y: (middle(p.y - r.y, r.height) * GRID) / r.height,
    inside: contains(r, p),
  };
}

function toPixelRect(r, g) {
  const x = clampGrid(g?.x),
    y = clampGrid(g?.y);
  const left = Math.min(r.width - 1, Math.floor((x * r.width) / GRID));
  const top = Math.min(r.height - 1, Math.floor((y * r.height) / GRID));
  const w = Math.floor((clampGrid(g?.w) * r.width) / GRID);
  const h = Math.floor((clampGrid(g?.h) * r.height) / GRID);
  return {
    x: r.x + left,
    y: r.y + top,
    width: Math.max(1, Math.min(w, r.width - left)),
    height: Math.max(1, Math.min(h, r.height - top)),
  };
}

// Grid to a whole DIP or physical pixel that is always on the display. A
// point whose x or y isn't a finite number has no place, so the answer is
// null rather than a guess such as the top-left pixel. Callers must refuse
// the step when they get null.
const placed = (g) => !!g && typeof g === "object" && finite(g.x, g.y);
const gridToDip = (f, g) => (placed(g) ? toPixels(f.dip, g) : null);
const gridToPhysical = (f, g) => (placed(g) ? toPixels(f.physical, g) : null);
// A DIP or physical point to the grid, with `inside` false off the display.
const dipToGrid = (f, p) => toGrid(f.dip, p);
const physicalToGrid = (f, p) => toGrid(f.physical, p);
// A grid rect {x, y, w, h} to pixels, clipped to the display, at least 1×1.
const gridRectToDip = (f, g) => toPixelRect(f.dip, g);
const gridRectToPhysical = (f, g) => toPixelRect(f.physical, g);

// A control rect from the Windows UIA helper (physical, virtual desktop) in the
// chosen display's grid. `inside` means wholly on the display, which is what a
// control needs to be clickable there; `overlaps` means partly.
function physicalRectToGrid(f, rect) {
  const r = rectOf(rect);
  if (!r || !f) return null;
  const d = f.physical;
  const left = ((r.x - d.x) * GRID) / d.width,
    top = ((r.y - d.y) * GRID) / d.height;
  const w = (r.width * GRID) / d.width,
    h = (r.height * GRID) / d.height;
  return {
    left,
    top,
    w,
    h,
    x: Math.round(left + w / 2),
    y: Math.round(top + h / 2),
    inside:
      r.x >= d.x &&
      r.y >= d.y &&
      r.x + r.width <= d.x + d.width &&
      r.y + r.height <= d.y + d.height,
    overlaps: overlap(r, d) > 0,
  };
}

// What a task depends on: ids, DIP bounds, scale and rotation. The work area
// is left out because the taskbar or Dock giving room moves nothing
// (`onlyRoom` in bar-bounds.js).
function arrangement(displays) {
  return valid(displays)
    .map((d) => ({
      id: d.id,
      bounds: { ...rectOf(d.bounds) },
      scaleFactor: scaleOf(d),
      rotation: Number.isFinite(d.rotation) ? d.rotation : 0,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const sameArrangement = (a, b) =>
  Array.isArray(a) &&
  Array.isArray(b) &&
  JSON.stringify(a) === JSON.stringify(b);

module.exports = {
  GRID,
  frame,
  targetDisplay,
  displayAt,
  gridToDip,
  gridToPhysical,
  dipToGrid,
  physicalToGrid,
  gridRectToDip,
  gridRectToPhysical,
  physicalRectToGrid,
  arrangement,
  sameArrangement,
};
