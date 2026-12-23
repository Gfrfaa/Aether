const test = require("node:test");
const assert = require("node:assert/strict");
const d = require("../app/displays");

// Fake Electron displays. `physical` is where Windows puts the display in
// device pixels; Electron's `bounds` are DIP.
const display = (id, bounds, scaleFactor = 1, extra = {}) => ({
  id,
  bounds,
  workArea: { ...bounds, height: bounds.height - 40 },
  scaleFactor,
  rotation: 0,
  ...extra,
});

// A stand-in for `screen.dipToScreenRect(null, r)` that knows each display's
// physical rect, the way Windows lays mixed-DPI displays out edge to edge.
function windowsConverter(list) {
  return (rect) => {
    const found = list.find(
      (x) =>
        x.bounds.x === rect.x &&
        x.bounds.y === rect.y &&
        x.bounds.width === rect.width &&
        x.bounds.height === rect.height,
    );
    if (!found) throw Error("not a display");
    return found.physical;
  };
}

const single = [display(1, { x: 0, y: 0, width: 1920, height: 1080 })];
const leftOf = [
  display(1, { x: 0, y: 0, width: 1920, height: 1080 }),
  // 2560 × 1440 at 125%.
  display(2, { x: -2048, y: 0, width: 2048, height: 1152 }, 1.25),
];
const above = [
  display(1, { x: 0, y: 0, width: 1920, height: 1080 }),
  // 4K at 200%.
  display(2, { x: 0, y: -1080, width: 1920, height: 1080 }, 2),
];
const portrait = [
  display(1, { x: 0, y: 0, width: 2560, height: 1440 }, 1.5),
  // 1080 × 1920 at 150%, rotated.
  display(2, { x: 2560, y: 0, width: 720, height: 1280 }, 1.5, {
    rotation: 90,
  }),
];
const three = [
  // 3360 × 1890 at 175% on the left.
  display(3, { x: -1920, y: 0, width: 1920, height: 1080 }, 1.75),
  display(1, { x: 0, y: 0, width: 1920, height: 1080 }),
  display(2, { x: 1920, y: -200, width: 720, height: 1280 }, 1.5),
];
// Windows with mixed DPI: physical rects are edge to edge, DIP origins are not
// physical origins divided by the scale.
const windowsMixed = [
  {
    ...display(1, { x: 0, y: 0, width: 1920, height: 1080 }),
    physical: { x: 0, y: 0, width: 1920, height: 1080 },
  },
  {
    ...display(2, { x: 1920, y: 0, width: 2560, height: 1440 }, 1.5),
    physical: { x: 1920, y: 0, width: 3840, height: 2160 },
  },
  {
    ...display(3, { x: -1536, y: -100, width: 1536, height: 864 }, 1.25),
    physical: { x: -1920, y: -125, width: 1920, height: 1080 },
  },
  {
    ...display(4, { x: 0, y: 1080, width: 1080, height: 1920 }, 1.75),
    physical: { x: 0, y: 1080, width: 1890, height: 3360 },
  },
];

const arrangements = {
  single,
  leftOf,
  above,
  portrait,
  three,
  windowsMixed,
};

// Deterministic sample of grid points: a lattice, the edges and a seeded
// pseudo-random set, including fractional values.
function gridSamples() {
  const out = [];
  for (let x = 0; x <= 1000; x += 37)
    for (let y = 0; y <= 1000; y += 41) out.push({ x, y });
  for (const x of [0, 0.4, 1, 499.5, 500, 998.9, 999, 999.99, 1000])
    for (const y of [0, 1, 500, 999, 1000]) out.push({ x, y });
  let seed = 12345;
  const next = () => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return (seed / 2147483648) * 1000;
  };
  for (let i = 0; i < 400; i++) out.push({ x: next(), y: next() });
  return out;
}

const inside = (r, p) =>
  p.x >= r.x && p.y >= r.y && p.x < r.x + r.width && p.y < r.y + r.height;

function framesFor(name, list) {
  const out = [];
  for (const x of list) {
    out.push({ how: "scale", f: d.frame(x) });
    if (name === "windowsMixed")
      out.push({
        how: "converter",
        f: d.frame(x, { toScreenRect: windowsConverter(list) }),
      });
  }
  return out;
}

for (const [name, list] of Object.entries(arrangements)) {
  test(`${name}: grid → physical → grid stays in the cell and on the display`, () => {
    for (const { how, f } of framesFor(name, list)) {
      assert.ok(f, `${name} ${how} frame`);
      for (const g of gridSamples()) {
        const p = d.gridToPhysical(f, g);
        assert.ok(Number.isInteger(p.x) && Number.isInteger(p.y));
        assert.ok(inside(f.physical, p), `${name} ${how} ${g.x},${g.y}`);
        const back = d.physicalToGrid(f, p);
        assert.equal(back.inside, true);
        assert.ok(Math.abs(back.x - g.x) <= 1, `${name} ${how} x ${g.x}`);
        assert.ok(Math.abs(back.y - g.y) <= 1, `${name} ${how} y ${g.y}`);
      }
    }
  });

  test(`${name}: grid → DIP → grid stays in the cell and on the display`, () => {
    // Off by at most 1 unit, as before. Rounding (fifth review, item 6)
    // gives the last pixel a stretch of one and a half pixels, so on a
    // display under 750 pixels across the bound is three quarters of a
    // pixel instead, a little over 1 unit (720 DIP: 1.04).
    const bound = (size) => Math.max(1, (0.75 * 1000) / size + 1e-9);
    for (const x of list) {
      const f = d.frame(x);
      for (const g of gridSamples()) {
        const p = d.gridToDip(f, g);
        assert.ok(inside(x.bounds, p));
        const back = d.dipToGrid(f, p);
        assert.equal(back.inside, true);
        assert.ok(Math.abs(back.x - g.x) <= bound(f.dip.width));
        assert.ok(Math.abs(back.y - g.y) <= bound(f.dip.height));
      }
    }
  });

  test(`${name}: every pixel → grid → pixel is exact`, () => {
    for (const { f } of framesFor(name, list)) {
      for (const space of ["dip", "physical"]) {
        const r = f[space];
        const to = space === "dip" ? d.dipToGrid : d.physicalToGrid;
        const from = space === "dip" ? d.gridToDip : d.gridToPhysical;
        for (let i = 0; i < r.width; i += 13) {
          const p = { x: r.x + i, y: r.y + ((i * 7) % r.height) };
          assert.deepEqual(from(f, to(f, p)), p);
        }
        const last = { x: r.x + r.width - 1, y: r.y + r.height - 1 };
        assert.deepEqual(from(f, to(f, last)), last);
      }
    }
  });

  test(`${name}: each DIP point is on exactly one display`, () => {
    for (const x of list) {
      const b = x.bounds;
      const points = [
        { x: b.x, y: b.y },
        { x: b.x + b.width - 1, y: b.y + b.height - 1 },
        { x: b.x + b.width, y: b.y },
        { x: b.x, y: b.y + b.height },
        { x: b.x + b.width / 2, y: b.y + b.height / 2 },
      ];
      for (const p of points) {
        const owners = list.filter((y) => d.displayAt([y], p));
        assert.ok(owners.length <= 1, `${name} ${p.x},${p.y}`);
        assert.equal(d.displayAt(list, p), owners[0] ?? null);
      }
    }
  });
}

test("shared edges belong to the display on the right or below", () => {
  assert.equal(d.displayAt(leftOf, { x: 0, y: 500 }).id, 1);
  assert.equal(d.displayAt(leftOf, { x: -0.5, y: 500 }).id, 2);
  assert.equal(d.displayAt(above, { x: 100, y: 0 }).id, 1);
  assert.equal(d.displayAt(above, { x: 100, y: -1 }).id, 2);
  assert.equal(d.displayAt(three, { x: 1920, y: 0 }).id, 2);
  assert.equal(d.displayAt(three, { x: 1919, y: 0 }).id, 1);
  // Physical edge on Windows mixed DPI, through the converter.
  const toScreenRect = windowsConverter(windowsMixed);
  const at = (p) =>
    d.displayAt(windowsMixed, p, { physical: true, toScreenRect });
  assert.equal(at({ x: 1920, y: 10 }).id, 2);
  assert.equal(at({ x: 1919, y: 10 }).id, 1);
  assert.equal(at({ x: -1, y: -125 }).id, 3);
  assert.equal(at({ x: 0, y: 1080 }).id, 4);
  assert.equal(at({ x: 5000, y: 5000 }), null);
});

test("on Windows the converter, not scale maths, places a mixed-DPI display", () => {
  const right = windowsMixed[1];
  const exact = d.frame(right, {
    toScreenRect: windowsConverter(windowsMixed),
  });
  assert.deepEqual(exact.physical, {
    x: 1920,
    y: 0,
    width: 3840,
    height: 2160,
  });
  assert.deepEqual(exact.dip, right.bounds);
  // Scale maths gets the size right but the origin wrong under mixed DPI.
  const approx = d.frame(right);
  assert.deepEqual(approx.physical, {
    x: 2880,
    y: 0,
    width: 3840,
    height: 2160,
  });
  // The far corner of the grid is the last physical pixel of the display.
  assert.deepEqual(d.gridToPhysical(exact, { x: 1000, y: 1000 }), {
    x: 5759,
    y: 2159,
  });
  assert.deepEqual(d.gridToPhysical(exact, { x: 0, y: 0 }), { x: 1920, y: 0 });
});

test("a frame is null when the display or the converter can't be trusted", () => {
  assert.equal(d.frame(null), null);
  assert.equal(d.frame({ id: 1 }), null);
  assert.equal(
    d.frame({ id: 1, bounds: { x: 0, y: 0, width: 0, height: 9 } }),
    null,
  );
  assert.equal(
    d.frame(single[0], {
      toScreenRect: () => {
        throw Error("x");
      },
    }),
    null,
  );
  assert.equal(d.frame(single[0], { toScreenRect: () => ({ x: NaN }) }), null);
  assert.equal(d.frame(single[0], { toScreenRect: () => null }), null);
  // A bad scale factor counts as 1.
  const f = d.frame({ ...single[0], scaleFactor: 0 });
  assert.equal(f.scaleFactor, 1);
  assert.deepEqual(f.physical, single[0].bounds);
});

test("grid points outside 0–1000 are clamped onto the display", () => {
  const f = d.frame(leftOf[1]);
  for (const g of [
    { x: -50, y: -50 },
    { x: 2000, y: 1e9 },
    { x: -1e9, y: 1000 },
  ]) {
    assert.ok(inside(f.dip, d.gridToDip(f, g)));
    assert.ok(inside(f.physical, d.gridToPhysical(f, g)));
  }
  assert.deepEqual(d.gridToDip(f, { x: -50, y: 2000 }), { x: -2048, y: 1151 });
});

// Third review, item 5: a point that isn't a number has no place, so it
// can't become the display's top-left pixel. This replaces the cases
// (NaN, Infinity, "5", null, {}, null) the test above used to clamp.
test("a grid point that isn't a finite number maps to null", () => {
  const f = d.frame(leftOf[1]);
  for (const g of [
    { x: NaN, y: 500 },
    { x: 500, y: Infinity },
    { x: "5", y: 500 },
    { x: 500, y: null },
    { x: 500 },
    {},
    null,
    undefined,
    "500,500",
  ]) {
    assert.equal(d.gridToDip(f, g), null, JSON.stringify(g));
    assert.equal(d.gridToPhysical(f, g), null, JSON.stringify(g));
  }
  assert.ok(d.gridToDip(f, { x: 0, y: 0 }));
});

test("points off the display map to the grid with inside false", () => {
  const f = d.frame(leftOf[0]);
  assert.equal(d.dipToGrid(f, { x: -1, y: 10 }).inside, false);
  assert.equal(d.dipToGrid(f, { x: 1920, y: 10 }).inside, false);
  assert.equal(d.dipToGrid(f, { x: 1919, y: 1079 }).inside, true);
  assert.equal(d.dipToGrid(f, null), null);
  assert.equal(d.physicalToGrid(f, { x: NaN, y: 0 }), null);
});

test("grid rects map to pixel rects clipped to the display", () => {
  const f = d.frame(leftOf[1]);
  assert.deepEqual(d.gridRectToPhysical(f, { x: 0, y: 0, w: 1000, h: 1000 }), {
    x: -2560,
    y: 0,
    width: 2560,
    height: 1440,
  });
  assert.deepEqual(d.gridRectToDip(f, { x: 500, y: 500, w: 100, h: 100 }), {
    x: -1024,
    y: 576,
    width: 204,
    height: 115,
  });
  // Off the far edge: clipped, and never empty.
  const r = d.gridRectToDip(f, { x: 1000, y: 990, w: 500, h: 0 });
  assert.deepEqual(r, { x: -1, y: 1140, width: 1, height: 1 });
  for (const { f: g } of framesFor("windowsMixed", windowsMixed)) {
    const c = d.gridRectToPhysical(g, { x: 900, y: 900, w: 300, h: 300 });
    assert.ok(c.x + c.width <= g.physical.x + g.physical.width);
    assert.ok(c.y + c.height <= g.physical.y + g.physical.height);
  }
});

test("UIA rects in virtual-desktop pixels map to the chosen display's grid", () => {
  const toScreenRect = windowsConverter(windowsMixed);
  const left = d.frame(windowsMixed[2], { toScreenRect });
  // A button on the left display, at negative coordinates.
  const button = d.physicalRectToGrid(left, {
    x: -960 - 50,
    y: -125 + 540 - 20,
    width: 100,
    height: 40,
  });
  assert.equal(button.inside, true);
  assert.equal(button.overlaps, true);
  assert.equal(button.x, 500);
  assert.equal(button.y, 500);
  // The same rect is not on the primary display.
  const primary = d.frame(windowsMixed[0], { toScreenRect });
  const off = d.physicalRectToGrid(primary, {
    x: -1010,
    y: 395,
    width: 100,
    height: 40,
  });
  assert.equal(off.inside, false);
  assert.equal(off.overlaps, false);
  // Straddling the edge: overlaps, but not wholly inside.
  const edge = d.physicalRectToGrid(primary, {
    x: -10,
    y: 0,
    width: 20,
    height: 20,
  });
  assert.equal(edge.inside, false);
  assert.equal(edge.overlaps, true);
  // A rect exactly filling the display is inside.
  assert.equal(d.physicalRectToGrid(primary, primary.physical).inside, true);
  assert.equal(
    d.physicalRectToGrid(primary, { x: 0, y: 0, width: -1, height: 3 }),
    null,
  );
  assert.equal(d.physicalRectToGrid(null, primary.physical), null);
});

test("the target display is the one holding most of the foreground window", () => {
  const primary = 1;
  // Mostly on the left display.
  assert.equal(
    d.targetDisplay(
      leftOf,
      { x: -1500, y: 100, width: 1600, height: 800 },
      { primary },
    ).id,
    2,
  );
  // Mostly on the primary.
  assert.equal(
    d.targetDisplay(
      leftOf,
      { x: -100, y: 100, width: 1600, height: 800 },
      { primary },
    ).id,
    1,
  );
  // Portrait display on the right of three.
  assert.equal(
    d.targetDisplay(
      three,
      { x: 2000, y: 0, width: 500, height: 900 },
      { primary },
    ).id,
    2,
  );
  // An even split goes to the primary, whichever is listed first.
  const split = { x: -100, y: 0, width: 200, height: 100 };
  assert.equal(d.targetDisplay(leftOf, split, { primary }).id, 1);
  assert.equal(
    d.targetDisplay([...leftOf].reverse(), split, { primary }).id,
    1,
  );
  // Physical window rects on Windows, through the converter.
  const toScreenRect = windowsConverter(windowsMixed);
  assert.equal(
    d.targetDisplay(
      windowsMixed,
      { x: 2000, y: 100, width: 3000, height: 1500 },
      { primary, physical: true, toScreenRect },
    ).id,
    2,
  );
});

test("the target display falls back to the primary", () => {
  const primary = leftOf[0];
  assert.equal(d.targetDisplay(leftOf, null, { primary }), primary);
  assert.equal(d.targetDisplay(leftOf, { x: NaN }, { primary: 1 }), primary);
  assert.equal(
    d.targetDisplay(
      leftOf,
      { x: 9000, y: 9000, width: 10, height: 10 },
      { primary: 1 },
    ),
    primary,
  );
  assert.equal(
    d.targetDisplay(
      leftOf,
      { x: 0, y: 0, width: 0, height: 5 },
      { primary: 1 },
    ),
    primary,
  );
  // Unknown primary id: the first usable display.
  assert.equal(d.targetDisplay(leftOf, null, { primary: 99 }), primary);
  assert.equal(d.targetDisplay(leftOf, null), primary);
  // A primary object not in the list is still used.
  const lone = display(7, { x: 0, y: 0, width: 800, height: 600 });
  assert.equal(d.targetDisplay([], null, { primary: lone }), lone);
  assert.equal(
    d.targetDisplay(null, { x: 0, y: 0, width: 1, height: 1 }),
    null,
  );
  assert.equal(d.targetDisplay([{ id: 1 }], null), null);
  // A converter that fails skips that display rather than guessing.
  assert.equal(
    d.targetDisplay(
      leftOf,
      { x: -1500, y: 0, width: 1000, height: 500 },
      { primary: 1, physical: true, toScreenRect: () => null },
    ),
    primary,
  );
});

test("an arrangement snapshot ignores the work area and order", () => {
  const before = d.arrangement(three);
  assert.deepEqual(
    before.map((x) => x.id),
    [1, 2, 3],
  );
  assert.deepEqual(before[1], {
    id: 2,
    bounds: { x: 1920, y: -200, width: 720, height: 1280 },
    scaleFactor: 1.5,
    rotation: 0,
  });
  const roomier = three.map((x) => ({ ...x, workArea: { ...x.bounds } }));
  assert.ok(d.sameArrangement(before, d.arrangement([...roomier].reverse())));
});

test("an arrangement snapshot changes with ids, bounds, scale or rotation", () => {
  const before = d.arrangement(three);
  const changed = (fn) =>
    !d.sameArrangement(
      before,
      d.arrangement(three.map((x, i) => (i === 1 ? fn(x) : x))),
    );
  assert.ok(changed((x) => ({ ...x, id: 9 })));
  assert.ok(changed((x) => ({ ...x, bounds: { ...x.bounds, x: 1 } })));
  assert.ok(changed((x) => ({ ...x, bounds: { ...x.bounds, width: 1919 } })));
  assert.ok(changed((x) => ({ ...x, scaleFactor: 1.25 })));
  assert.ok(changed((x) => ({ ...x, rotation: 90 })));
  assert.ok(!d.sameArrangement(before, d.arrangement(three.slice(1))));
  assert.ok(
    !d.sameArrangement(
      before,
      d.arrangement([
        ...three,
        display(4, { x: 0, y: 5000, width: 800, height: 600 }),
      ]),
    ),
  );
  assert.ok(!d.sameArrangement(before, null));
  assert.deepEqual(d.arrangement(null), []);
});

// Fifth review, item 6: the grid maps to the nearest pixel, the sum main.js
// has always used (round, then keep it on the display), in both spaces.
test("grid → pixel rounds the way main.js always has, and stays on the display", () => {
  const old = (r, g) => ({
    x: r.x + Math.min(r.width - 1, Math.round((g.x * r.width) / 1000)),
    y: r.y + Math.min(r.height - 1, Math.round((g.y * r.height) / 1000)),
  });
  for (const [name, list] of Object.entries(arrangements))
    for (const { how, f } of framesFor(name, list))
      for (const g of gridSamples()) {
        assert.deepEqual(d.gridToDip(f, g), old(f.dip, g), `${name} ${how}`);
        assert.deepEqual(
          d.gridToPhysical(f, g),
          old(f.physical, g),
          `${name} ${how}`,
        );
      }
  // Past half a pixel goes to the next one; the far edge is the last.
  const f = d.frame(single[0]);
  const { width, height } = f.dip;
  assert.deepEqual(d.gridToDip(f, { x: (1000 / width) * 0.6, y: 0 }), {
    x: 1,
    y: 0,
  });
  assert.deepEqual(d.gridToDip(f, { x: 1000, y: 1000 }), {
    x: width - 1,
    y: height - 1,
  });
});
