const test = require("node:test");
const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { compact, BarBounds } = require("../app/bar-bounds");
const { snapOnRelease } = require("../app/windows-snap");

const primary = {
  bounds: { x: 0, y: 0, width: 1920, height: 1080 },
  workArea: { x: 0, y: 0, width: 1920, height: 1040 },
};
const left = {
  bounds: { x: -1440, y: 0, width: 1440, height: 900 },
  workArea: { x: -1400, y: 0, width: 1400, height: 900 },
};
const above = {
  bounds: { x: 0, y: -960, width: 1280, height: 960 },
  workArea: { x: 0, y: -920, width: 1280, height: 920 },
};

function setup(display = primary) {
  const layout = new BarBounds();
  const bar = new EventEmitter();
  let bounds = layout.place(primary.workArea, null);
  const writes = [];
  const screen = {
    getPrimaryDisplay: () => primary,
    getDisplayMatching(current) {
      assert.deepEqual(current, bounds);
      return display;
    },
  };
  bar.getBounds = () => ({ ...bounds });
  bar.setBounds = (next) => {
    writes.push(next);
    bounds = next;
    bar.emit("moved");
  };
  snapOnRelease(bar, screen, layout);
  function drag(x, y, size = bounds) {
    bar.emit("will-move");
    bounds = { ...size, x, y };
    bar.emit("move");
    bar.emit("moved");
    return bounds;
  }
  function resize(size) {
    bounds = layout.fit(screen, bounds, size);
    return bounds;
  }
  return { bar, layout, writes, drag, resize };
}

test("a Windows drag snaps once at release, never on ordinary window changes", () => {
  const { bar, writes } = setup();
  bar.setBounds({ ...compact, x: 3, y: 5 });
  assert.equal(writes.length, 1);
  bar.emit("will-move");
  bar.emit("will-move");
  bar.emit("move");
  assert.equal(writes.length, 1);
  bar.emit("moved");
  bar.emit("moved");
  assert.deepEqual(writes.slice(1), [{ ...compact, x: 7, y: 7 }]);
});

test("the left display uses its own work area and remembers the edge through Settings", () => {
  const { drag, resize, layout } = setup(left);
  const corner = drag(-1412, 850);
  assert.deepEqual(corner, { ...compact, x: -1393, y: 851 });
  assert.deepEqual(layout.anchor(), { center: -1273, top: 851 });
  assert.deepEqual(resize({ width: 352, height: 622 }), {
    x: -1393,
    y: 271,
    width: 352,
    height: 622,
  });
  assert.deepEqual(resize(compact), corner);
  assert.deepEqual(drag(-835, 213), { ...compact, x: -835, y: 213 });
  assert.equal(resize({ width: 320, height: 42 }).x, -875);
});

test("a drag above the primary can return to the top center or keep a free position", () => {
  const { drag, resize, writes } = setup(above);
  assert.deepEqual(drag(530, -915), { ...compact, x: 520, y: -913 });
  assert.deepEqual(drag(530, -875), { ...compact, x: 530, y: -875 });
  assert.equal(writes.length, 1);
  assert.equal(resize({ width: 320, height: 42 }).x, 490);
});

test("the right and bottom edges follow taskbar changes and keep the requested DIP size", () => {
  const display = { ...primary };
  const { drag, resize } = setup(display);
  assert.deepEqual(drag(1675, 993, { width: 241, height: 44 }), {
    ...compact,
    x: 1673,
    y: 991,
  });
  display.workArea = { ...display.workArea, width: 1880, height: 1080 };
  assert.deepEqual(resize(), { ...compact, x: 1633, y: 1031 });
  assert.deepEqual(resize({ width: 352, height: 622 }), {
    width: 352,
    height: 622,
    x: 1521,
    y: 451,
  });
});

test("a removed monitor clears the snapped edges and restores the primary anchor", () => {
  const display = { ...left };
  const { drag, resize } = setup(display);
  drag(-246, 851);
  Object.assign(display, primary);
  assert.deepEqual(resize(), { ...compact, x: 840, y: 7 });
  assert.deepEqual(resize({ width: 320, height: 42 }), {
    width: 320,
    height: 42,
    x: 800,
    y: 7,
  });
});

test("rounding a snapped position by a DIP doesn't detach the pill on expansion", () => {
  const { drag, bar, resize } = setup(left);
  const snapped = drag(-250, 850);
  bar.setBounds({
    ...snapped,
    x: snapped.x - 1,
    y: snapped.y + 1,
    width: 241,
    height: 44,
  });
  assert.deepEqual(resize({ width: 320, height: 42 }), {
    x: -327,
    y: 851,
    width: 320,
    height: 42,
  });
  assert.deepEqual(resize(compact), snapped);
});

test("releasing an expanded panel at an edge pins the compact pill too", () => {
  const { drag, resize } = setup();
  resize({ width: 352, height: 622 });
  drag(1552, 402);
  assert.deepEqual(resize(compact), { ...compact, x: 1673, y: 991 });
  assert.deepEqual(drag(17, 17), { ...compact, x: 17, y: 17 });
});

test("when a panel fills a narrow work area it fits even without a margin", () => {
  const { drag, resize } = setup({
    bounds: { x: 0, y: 0, width: 352, height: 600 },
    workArea: { x: 0, y: 0, width: 350, height: 556 },
  });
  drag(106, 506);
  assert.deepEqual(resize({ width: 352, height: 622 }), {
    x: 0,
    y: 17,
    width: 350,
    height: 532,
  });
  assert.deepEqual(resize(compact), { ...compact, x: 103, y: 507 });
});

test("a drop that only changes the size still resizes the window", () => {
  const short = {
    bounds: { x: -1280, y: 0, width: 1280, height: 600 },
    workArea: { x: -1280, y: 0, width: 1280, height: 600 },
  };
  const { drag, resize, writes, bar } = setup(short);
  resize({ width: 352, height: 900 });
  const before = writes.length;
  drag(-1000, 7);
  assert.equal(writes.length, before + 1);
  assert.deepEqual(bar.getBounds(), {
    x: -1000,
    y: 7,
    width: 352,
    height: 576,
  });
  // No repeated snap on resize, and the pill comes back at the same place.
  resize({ width: 352, height: 576 });
  assert.equal(writes.length, before + 1);
  assert.deepEqual(resize(compact), { ...compact, x: -944, y: 7 });
  assert.equal(writes.length, before + 1);
});
