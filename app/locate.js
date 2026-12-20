// The locator (LV1, D16): finds a target a plan described by meaning, and
// checks it is still there just before input. It never decides, never adds,
// changes or orders a step, never types anything it read, never approves and
// never sends input itself. What it returns is data: a point, a confidence
// and the name of the route that found it. Nothing else.
//
// Routes are tried in order; each is optional and may be missing or off:
//   uia    UI Automation's wide map of the window in front (route 1).
//   cache  A control found before in this window, used only after UI
//          Automation confirms the same control is there now (route 2).
//   ocr    Text and image matching (LV3, not built).
//   model  A small local vision model (LV3, not built).
//
// Rules the code below keeps (PRODUCT.md, LOCATE-1 to LOCATE-8):
// - keepOut("capture") runs before every route, so an excluded app in front
//   is never read; recheck() runs keepOut("input") before the caller's input.
// - An answer below the owner's targetConfidence is not a result.
// - Two controls that fit the description stop the whole ladder: a later
//   route can't pick one of them.
// - A route's answer with any other field (an action, a step, text) is
//   refused whole, and so is a point outside the 0 to 1000 grid.
// - A result can be used for input once, and only after recheck() says yes.
//   A copy of a result is not a result.
// - Names on the screen are only compared with the plan's words. They are
//   never returned, stored, logged or sent anywhere.
const { createHmac, randomBytes } = require("node:crypto");
const { controlMap } = require("./controls/map");

const routeNames = Object.freeze(["uia", "cache", "ocr", "model"]);
// Why nothing was found, for the caller's own words. Never screen text.
const missCodes = Object.freeze([
  "missing",
  "ambiguous",
  "disabled",
  "unsure",
  "stale",
  "rejected",
  "stopped",
  "invalid",
]);
const defaultConfidence = 0.9;
// The confidence each local route gives. Fixed, so a route can't talk itself
// up: an exact role and name, a name alone, a name told apart by `near`, and
// a cached control that UI Automation confirmed.
const sure = Object.freeze({ exact: 1, name: 0.95, near: 0.92, cache: 0.9 });
const roles = new Set([
  "button",
  "link",
  "tab",
  "radio",
  "checkbox",
  "menuitem",
  "switch",
  "edit",
  "combobox",
  "list",
  "listitem",
  "scroll",
]);

// The owner's setting (app/options.js), checked again where it is read.
const validConfidence = (value) =>
  typeof value === "number" && value >= 0.5 && value <= 1;
function targetConfidence(config) {
  const value = config?.targetConfidence;
  return validConfidence(value) ? value : defaultConfidence;
}

const words = (value) =>
  typeof value === "string" &&
  value.trim() &&
  value.length <= 96 &&
  !/[\p{Cc}\p{Cf}]/u.test(value)
    ? value.trim().replace(/\s+/gu, " ").toLowerCase()
    : null;
// A plan's target: { name, role?, near? }, nothing else. `near` is the name
// of another control the target sits next to.
function describe(target) {
  if (!target || typeof target !== "object" || Array.isArray(target))
    return null;
  if (Object.keys(target).some((k) => !["name", "role", "near"].includes(k)))
    return null;
  const name = words(target.name);
  if (!name) return null;
  const out = { name };
  if (target.role !== undefined) {
    if (!roles.has(target.role)) return null;
    out.role = target.role;
  }
  if (target.near !== undefined) {
    const near = words(target.near);
    if (!near) return null;
    out.near = near;
  }
  return out;
}

const center = (item) => ({
  x: item.left + item.w / 2,
  y: item.top + item.h / 2,
});
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
// Pure: the one control in `items` (controlMap's wide items) that fits the
// description, or why there isn't one. Names are compared, never returned.
function match(items, target) {
  if (!target || !Array.isArray(items)) return { miss: "invalid" };
  const fits = items.filter(
    (item) =>
      words(item.name) === target.name &&
      (!target.role || item.role === target.role),
  );
  let item = fits.length === 1 ? fits[0] : null,
    confidence = target.role ? sure.exact : sure.name;
  if (fits.length > 1 && target.near) {
    const anchors = items.filter((i) => words(i.name) === target.near);
    if (anchors.length === 1) {
      const at = center(anchors[0]);
      const sorted = fits
        .map((fit) => ({ fit, d: distance(center(fit), at) }))
        .sort((a, b) => a.d - b.d);
      // Clearly closer: less than half the distance of the next one.
      if (sorted[0].d < sorted[1].d / 2) {
        item = sorted[0].fit;
        confidence = sure.near;
      }
    }
  }
  if (!fits.length) return { miss: "missing" };
  if (!item) return { miss: "ambiguous" };
  if (item.enabled === false) return { miss: "disabled" };
  return { item, confidence };
}

const gridPoint = (p) =>
  p &&
  typeof p === "object" &&
  !Array.isArray(p) &&
  Object.keys(p).length === 2 &&
  [p.x, p.y].every((n) => Number.isInteger(n) && n >= 0 && n <= 1000);
// A route's answer: null, { miss } or { point, confidence, handle }. Anything
// else is refused whole.
function answer(value) {
  if (value === null || value === undefined) return { miss: "missing" };
  if (typeof value !== "object" || Array.isArray(value))
    return { miss: "rejected" };
  const keys = Object.keys(value).sort().join();
  if (keys === "miss")
    return missCodes.includes(value.miss) ? value : { miss: "rejected" };
  if (
    keys !== "confidence,handle,point" ||
    !gridPoint(value.point) ||
    typeof value.confidence !== "number" ||
    !(value.confidence >= 0 && value.confidence <= 1)
  )
    return { miss: "rejected" };
  return value;
}

// What a ladder ends with when no route found anything: the most telling
// reason first.
const order = ["rejected", "ambiguous", "stale", "disabled", "unsure"];
const worst = (codes) =>
  order.find((code) => codes.includes(code)) ?? "missing";

function createLocator({
  routes = [],
  look,
  frontApp,
  keepOut = () => {},
  confidence = () => defaultConfidence,
} = {}) {
  for (const route of routes)
    if (
      !routeNames.includes(route?.name) ||
      typeof route.find !== "function" ||
      typeof route.confirm !== "function"
    )
      throw Error("Not a locator route.");
  // What a result stands for. Only results made here are keys, so a copy or
  // a made-up point is never confirmed.
  const issued = new WeakMap();
  const gate = () => {
    try {
      const value = confidence();
      return validConfidence(value) ? value : defaultConfidence;
    } catch {
      return defaultConfidence;
    }
  };
  const app = () => {
    try {
      const id = frontApp?.()?.id;
      return typeof id === "string" && id ? id : null;
    } catch {
      return null;
    }
  };
  // One read of the window per locate, shared by the routes, after keepOut.
  const reader = (signal) => {
    let once;
    return () =>
      (once ??= (async () => {
        if (typeof look !== "function") return null;
        try {
          const seen = await look({ signal });
          return seen && typeof seen.window === "string" ? seen : null;
        } catch {
          return null;
        }
      })());
  };

  async function locate(target, { signal, report } = {}) {
    const said = (code) => {
      try {
        report?.(code);
      } catch {}
      return null;
    };
    const wanted = describe(target);
    if (!wanted) return said("invalid");
    if (!routes.length) return said("missing");
    const ctx = { look: reader(signal), app: app(), signal };
    const misses = [];
    for (const route of routes) {
      if (signal?.aborted) return said("stopped");
      keepOut("capture");
      let got;
      try {
        got = answer(await route.find(wanted, ctx));
      } catch {
        got = { miss: "missing" };
      }
      if (signal?.aborted) return said("stopped");
      if (got.miss) {
        misses.push(got.miss);
        // Refused, or more than one fits: nothing later may choose.
        if (got.miss === "rejected" || got.miss === "ambiguous")
          return said(got.miss);
        continue;
      }
      if (got.confidence < gate()) {
        misses.push("unsure");
        continue;
      }
      const seen = await ctx.look();
      const result = Object.freeze({
        point: Object.freeze({ x: got.point.x, y: got.point.y }),
        confidence: got.confidence,
        route: route.name,
      });
      issued.set(result, {
        route,
        handle: got.handle,
        target: wanted,
        window: seen?.window ?? null,
        app: ctx.app,
        checked: false,
        used: false,
      });
      return result;
    }
    return said(worst(misses));
  }

  // Just before input: the exclusions, then the same control in the same
  // window, from a fresh read. Yes once per result. A throw from keepOut
  // goes to the caller, which ends the request.
  async function recheck(result, { signal } = {}) {
    const record = issued.get(result);
    if (!record || record.used || signal?.aborted) return false;
    record.used = true;
    keepOut("input");
    const ctx = { look: reader(signal), app: app(), signal };
    try {
      const seen = await ctx.look();
      if (signal?.aborted || !seen || seen.window !== record.window)
        return false;
      if (record.app !== ctx.app) return false;
      const ok =
        (await record.route.confirm(record.handle, record.target, ctx)) ===
        true;
      if (signal?.aborted) return false;
      record.checked = ok;
      return ok;
    } catch {
      return false;
    }
  }

  // After the step verified, a route may keep the target for next time.
  // Only a result that passed its recheck counts.
  function remember(result) {
    const record = issued.get(result);
    if (!record?.checked) return;
    for (const route of routes)
      try {
        route.remember?.(record);
      } catch {}
  }

  return { locate, recheck, remember };
}

// Reads the wide map of the window in front through the Windows helper
// (app/controls/windows.js), in the 0 to 1000 grid of `bounds()`.
function windowsLook({ adapter, bounds }) {
  return async ({ signal } = {}) => {
    const area = bounds?.();
    if (!adapter?.snapshot || !area) return null;
    const snapshot = await adapter.snapshot({ wide: true, signal });
    if (signal?.aborted || typeof snapshot?.window !== "string") return null;
    return {
      window: snapshot.window,
      items: controlMap(snapshot, area, { wide: true }),
    };
  };
}

const sameBox = (a, b, slack = 0) =>
  ["x", "y", "width", "height"].every((k) => Math.abs(a[k] - b[k]) <= slack);
const pointOf = (item) => ({ x: item.x, y: item.y });
// The plan's words, whole, inside a label: only compared, never kept.
function holds(label, name) {
  const text = words(label);
  if (!text) return false;
  const at = text.indexOf(name);
  if (at < 0) return false;
  const edge = (c) => c === undefined || !/[\p{L}\p{N}]/u.test(c);
  return edge(text[at - 1]) && edge(text[at + name.length]);
}

// Route 1: the one control whose role and name fit, confirmed by UI
// Automation itself (`matches`) before the result is given.
function uiaRoute({ adapter } = {}) {
  return {
    name: "uia",
    async find(target, ctx) {
      const seen = await ctx.look?.();
      if (!seen) return null;
      const found = match(seen.items, target);
      if (found.miss) return found;
      return {
        point: pointOf(found.item),
        confidence: found.confidence,
        handle: found.item,
      };
    },
    async confirm(item, target, ctx) {
      const seen = await ctx.look();
      const now = match(seen?.items, target);
      if (
        now.miss ||
        now.item.target.control.id !== item.target.control.id ||
        !sameBox(now.item.target.control, item.target.control)
      )
        return false;
      return (await adapter?.matches?.(item.target)) === true;
    },
  };
}

// Memory only, never the store: a keyed hash of where and what was asked
// for, to the helper's opaque control id, its role and its box in the grid.
// No name, window title, path, app or typed text. Keys use a key that lives
// only in this process, so they mean nothing anywhere else.
function createTargetCache({
  now = Date.now,
  ttl = 10 * 60_000,
  size = 64,
} = {}) {
  const secret = randomBytes(32);
  const entries = new Map();
  return {
    key: (parts) =>
      createHmac("sha256", secret).update(JSON.stringify(parts)).digest("hex"),
    get(key) {
      const entry = entries.get(key);
      if (!entry) return null;
      if (now() - entry.at > ttl) {
        entries.delete(key);
        return null;
      }
      return { ...entry, box: { ...entry.box } };
    },
    set(key, { control, role, box }) {
      entries.delete(key);
      entries.set(key, { control, role, box: { ...box }, at: now() });
      while (entries.size > size) entries.delete(entries.keys().next().value);
    },
    delete: (key) => entries.delete(key),
    clear: () => entries.clear(),
    get size() {
      return entries.size;
    },
    entries: () =>
      [...entries].map(([k, e]) => [k, { ...e, box: { ...e.box } }]),
  };
}

// Route 2: a control found here before. The entry is used only when the
// same control (by UI Automation's id) is in the window now, with the same
// role, close to the same box, its label still holding the plan's words
// ("Inbox (4)" for "Inbox", never "Pause" for "Play"), and `matches`
// confirms it; otherwise the entry is stale and forgotten.
function cacheRoute({ adapter, cache, slack = 8 } = {}) {
  const keyOf = (app, window, target) =>
    cache.key([app, window, target.role ?? "", target.name, target.near ?? ""]);
  const grid = (item) => ({
    x: Math.round(item.left),
    y: Math.round(item.top),
    width: Math.round(item.w),
    height: Math.round(item.h),
  });
  return {
    name: "cache",
    async find(target, ctx) {
      if (!cache || !ctx.app) return null;
      const seen = await ctx.look?.();
      if (!seen) return null;
      const key = keyOf(ctx.app, seen.window, target);
      const entry = cache.get(key);
      if (!entry) return null;
      const item = seen.items.find(
        (i) => i.target.control.id === entry.control,
      );
      const fresh =
        item &&
        item.role === entry.role &&
        holds(item.name, target.name) &&
        sameBox(grid(item), entry.box, slack) &&
        (await adapter?.matches?.(item.target)) === true;
      if (ctx.signal?.aborted) return { miss: "stopped" };
      if (!fresh) {
        cache.delete(key);
        return { miss: "stale" };
      }
      if (item.enabled === false) return { miss: "disabled" };
      return { point: pointOf(item), confidence: sure.cache, handle: item };
    },
    async confirm(item, target, ctx) {
      const seen = await ctx.look();
      const now = seen?.items.filter(
        (i) => i.target.control.id === item.target.control.id,
      );
      if (
        now?.length !== 1 ||
        !holds(now[0].name, target.name) ||
        !sameBox(now[0].target.control, item.target.control)
      )
        return false;
      return (await adapter?.matches?.(item.target)) === true;
    },
    remember(record) {
      if (!cache || !record.app || !record.window) return;
      const item = record.handle;
      if (!item?.target?.control?.id) return;
      cache.set(keyOf(record.app, record.window, record.target), {
        control: item.target.control.id,
        role: item.role,
        box: grid(item),
      });
    },
  };
}

module.exports = {
  createLocator,
  createTargetCache,
  uiaRoute,
  cacheRoute,
  windowsLook,
  match,
  describe,
  targetConfidence,
  routeNames,
  missCodes,
};
