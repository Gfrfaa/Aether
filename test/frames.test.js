const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createDedupe,
  fit,
  limits,
  quality,
  region,
  tokens,
} = require("../app/frames");

const jpeg = (body) => "data:image/jpeg;base64," + body;

test("an identical frame is unchanged and a new one is changed", () => {
  const frames = createDedupe();
  const a = frames.seen(jpeg("AAAA"));
  assert.equal(a.changed, true);
  assert.equal(a.first, true);
  assert.match(a.id, /^[0-9a-f]{64}$/);
  const b = frames.seen(jpeg("AAAA"));
  assert.deepEqual(b, { changed: false, id: a.id, first: false });
  const c = frames.seen(jpeg("BBBB"));
  assert.equal(c.changed, true);
  assert.equal(c.first, false);
  assert.notEqual(c.id, a.id);
});

test("buffers are compared by their bytes", () => {
  const frames = createDedupe();
  assert.equal(frames.seen(Buffer.from([1, 2, 3])).changed, true);
  assert.equal(frames.seen(Buffer.from([1, 2, 3])).changed, false);
  assert.equal(frames.seen(new Uint8Array([1, 2, 4])).changed, true);
});

test("a byte-different frame counts as changed even if it looks the same", () => {
  const frames = createDedupe();
  frames.seen(jpeg("AAAA"));
  assert.equal(frames.seen(jpeg("AAAB")).changed, true);
});

test("each stream remembers only its own last frame", () => {
  const frames = createDedupe();
  frames.seen(jpeg("AAAA"), "codex");
  assert.equal(frames.seen(jpeg("AAAA"), "gemini").changed, true);
  assert.equal(frames.seen(jpeg("AAAA"), "codex").changed, false);
  frames.reset("codex");
  assert.equal(frames.seen(jpeg("AAAA"), "codex").changed, true);
  assert.equal(frames.seen(jpeg("AAAA"), "gemini").changed, false);
  frames.reset();
  assert.equal(frames.seen(jpeg("AAAA"), "gemini").first, true);
});

test("frames that can't be compared are changed and forget the last one", () => {
  const frames = createDedupe();
  frames.seen(jpeg("AAAA"));
  for (const frame of [
    "https://example.com/a.jpg",
    "data:image/gif;base64,AAAA",
    jpeg("AAA"),
    jpeg("AA AA"),
    "",
    null,
    undefined,
    42,
    Buffer.alloc(0),
  ]) {
    const result = frames.seen(frame);
    assert.equal(result.changed, true);
    assert.equal(result.id, undefined);
  }
  // Nothing was remembered, so the same frame is new again.
  assert.equal(frames.seen(jpeg("AAAA")).first, true);
});

test("the dedupe keeps no image", () => {
  const frames = createDedupe();
  const big = jpeg("Q".repeat(4000));
  frames.seen(big);
  assert.ok(!JSON.stringify(Object.entries(frames)).includes("QQQQ"));
});

test("tokens are counted in 28 px tiles", () => {
  assert.equal(tokens({ width: 28, height: 28 }), 1);
  assert.equal(tokens({ width: 29, height: 28 }), 2);
  assert.equal(tokens({ width: 1456, height: 819 }), 52 * 30);
});

test("the documented example: 1920×1080 under 1568/1568 is 1456×819", () => {
  assert.deepEqual(fit({ width: 1920, height: 1080 }, limits.standard), {
    width: 1456,
    height: 819,
  });
});

test("an image within the limits keeps its size", () => {
  assert.deepEqual(fit({ width: 1920, height: 1080 }, limits.claude), {
    width: 1920,
    height: 1080,
  });
  assert.deepEqual(fit({ width: 2560, height: 1440 }, limits.claude), {
    width: 2560,
    height: 1440,
  });
});

test("never upscales", () => {
  for (const size of [
    { width: 10, height: 10 },
    { width: 800, height: 600 },
    { width: 1, height: 1 },
  ])
    for (const preset of Object.values(limits))
      assert.deepEqual(fit(size, preset), size);
});

test("a 4K screen fits Claude's limits and keeps its shape", () => {
  const out = fit({ width: 3840, height: 2160 }, limits.claude);
  assert.ok(out.width <= 2576 && out.height <= 2576);
  assert.ok(tokens(out) <= 4784);
  assert.ok(Math.abs(out.width / out.height - 16 / 9) < 0.01);
  // One pixel more on the long edge would break a limit.
  const bigger = fit({ width: out.width + 1, height: 2160 }, { maxEdge: 1e9 });
  assert.ok(bigger.width > out.width);
});

test("the default preset keeps today's 1440 px long edge", () => {
  assert.deepEqual(fit({ width: 2880, height: 1800 }, limits.default), {
    width: 1440,
    height: 900,
  });
  assert.deepEqual(fit({ width: 1800, height: 2880 }, limits.default), {
    width: 900,
    height: 1440,
  });
});

test("portrait images fit on their long edge", () => {
  const out = fit({ width: 1080, height: 1920 }, limits.standard);
  assert.deepEqual(out, { width: 819, height: 1456 });
});

test("fit gives the largest size within the limits", () => {
  for (const [w, h] of [
    [1920, 1080],
    [1366, 768],
    [2560, 1600],
    [3440, 1440],
    [1080, 2400],
    [5120, 2880],
    [1000, 3],
  ]) {
    for (const preset of [limits.claude, limits.standard]) {
      const out = fit({ width: w, height: h }, preset);
      const long = Math.max(out.width, out.height);
      assert.ok(long <= preset.maxEdge, `${w}×${h}`);
      assert.ok(tokens(out) <= preset.maxTokens, `${w}×${h}`);
      assert.ok(out.width <= w && out.height <= h);
      // The next long edge up breaks a limit, or is past the original.
      const wide = w >= h;
      const next = long + 1;
      const other = Math.max(
        1,
        Math.round((next * Math.min(w, h)) / Math.max(w, h)),
      );
      const up = wide
        ? { width: next, height: other }
        : { width: other, height: next };
      assert.ok(
        next > Math.max(w, h) ||
          next > preset.maxEdge ||
          tokens(up) > preset.maxTokens,
        `${w}×${h} could be larger`,
      );
    }
  }
});

test("fit is stable and never returns zero", () => {
  const a = fit({ width: 1999, height: 1 }, { maxEdge: 100 });
  assert.deepEqual(a, { width: 100, height: 1 });
  assert.deepEqual(fit({ width: 1999, height: 1 }, { maxEdge: 100 }), a);
  assert.deepEqual(fit({ width: 1.9, height: 1.2 }, limits.claude), {
    width: 1,
    height: 1,
  });
  assert.deepEqual(fit({ width: 100, height: 100 }, { maxTokens: 1 }), {
    width: 28,
    height: 28,
  });
});

test("fit rejects sizes that aren't images", () => {
  for (const size of [
    {},
    { width: 0, height: 10 },
    { width: 10, height: -1 },
    { width: NaN, height: 10 },
    null,
  ])
    assert.throws(() => fit(size, limits.claude));
});

// Third review, item 8: a limit that isn't a positive number used to give a
// 1×1 image instead of an error.
test("fit rejects limits that aren't positive numbers", () => {
  const size = { width: 1920, height: 1080 };
  for (const bad of [NaN, 0, -5, "1000", null, {}, true, -Infinity])
    for (const key of ["maxEdge", "maxTokens"])
      assert.throws(
        () => fit(size, { [key]: bad }),
        TypeError,
        `${key} ${bad}`,
      );
  assert.deepEqual(fit(size, { maxEdge: Infinity, maxTokens: Infinity }), size);
  assert.deepEqual(fit(size, { maxEdge: undefined }), size);
});

test("quality stays at 78 unless a byte budget is exceeded", () => {
  const size = { width: 1920, height: 1080 };
  assert.equal(quality(size), 78);
  assert.equal(quality(size, { preset: "claude" }), 78);
  assert.equal(quality(size, { preset: "nope" }), 78);
  assert.equal(quality(size, { maxBytes: 5e6 }), 78);
  assert.equal(quality(size, { maxBytes: 5e6, bytes: 400000 }), 78);
});

test("quality goes lower only past the byte budget, and not below 40", () => {
  const size = { width: 1920, height: 1080 };
  assert.equal(quality(size, { maxBytes: 200000, bytes: 400000 }), 40);
  assert.equal(quality(size, { maxBytes: 300000, bytes: 400000 }), 58);
  assert.equal(quality(size, { maxBytes: 1, bytes: 400000 }), 40);
  // Without a measured size, half a byte per pixel is assumed.
  assert.equal(quality(size, { maxBytes: 1036800 }), 78);
  assert.equal(quality(size, { maxBytes: 1036799 }), 77);
  // A frame already within budget at a lower quality keeps it.
  assert.equal(quality(size, { maxBytes: 300000, bytes: 250000, at: 58 }), 58);
  assert.equal(
    Number.isInteger(quality(size, { maxBytes: 12345, bytes: 99999 })),
    true,
  );
});

test("a grid region becomes a pixel crop", () => {
  const size = { width: 1920, height: 1080 };
  const r = region({ x: 250, y: 500, w: 500, h: 250 }, size);
  assert.deepEqual(r, {
    x: 480,
    y: 540,
    width: 960,
    height: 270,
    output: { width: 960, height: 270 },
  });
  assert.deepEqual(region({ x: 0, y: 0, w: 1000, h: 1000 }, size), {
    x: 0,
    y: 0,
    width: 1920,
    height: 1080,
    output: { width: 1920, height: 1080 },
  });
});

test("a region is clamped to the image and is at least 1×1", () => {
  const size = { width: 100, height: 50 };
  assert.deepEqual(region({ x: 1000, y: 1000, w: 500, h: 500 }, size), {
    x: 99,
    y: 49,
    width: 1,
    height: 1,
    output: { width: 1, height: 1 },
  });
  const r = region({ x: -50, y: 900, w: 2000, h: 0 }, size);
  assert.deepEqual([r.x, r.y, r.width, r.height], [0, 45, 100, 1]);
  const s = region({ x: 800, y: 0, w: 500, h: 1000 }, size);
  assert.equal(s.x + s.width, 100);
});

test("a region keeps full resolution up to the size limit", () => {
  const size = { width: 5120, height: 2880 };
  const r = region({ x: 0, y: 0, w: 1000, h: 500 }, size, limits.claude);
  assert.deepEqual([r.width, r.height], [5120, 1440]);
  assert.ok(Math.max(r.output.width, r.output.height) <= 2576);
  assert.ok(tokens(r.output) <= 4784);
  const small = region({ x: 100, y: 100, w: 100, h: 100 }, size, limits.claude);
  assert.deepEqual(small.output, { width: 512, height: 288 });
});

test("a region that isn't on the grid is refused", () => {
  const size = { width: 100, height: 100 };
  for (const grid of [
    null,
    {},
    { x: 0, y: 0, w: "5", h: 5 },
    { x: NaN, y: 0, w: 1, h: 1 },
  ])
    assert.throws(() => region(grid, size), /region/);
});
