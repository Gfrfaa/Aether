// Laptop check for the locator (LV1, docs/overnight/LAPTOP.md). Windows 11
// only. Run `node scripts/check-locate.js button "Save"` and bring a window
// with that control to the front within 3 seconds. It reads UI Automation's
// wide map 20 times, then checks the same target as a step's expected
// outcome 20 times, and prints how long each took (p50 and p95). It sends no
// input, captures no picture, stores nothing and prints no name it read: only
// the route, the confidence and the times. An app SkyFall leaves alone
// (app/exclusions.js defaults) is refused before anything is read.
const { setTimeout: wait } = require("node:timers/promises");
const windows = require("../app/controls/windows");
const { frontApp } = require("../app/controls/front");
const exclusions = require("../app/exclusions");
const { verify } = require("../app/verify");
const {
  createLocator,
  createTargetCache,
  uiaRoute,
  cacheRoute,
} = require("../app/locate");
const { controlMap } = require("../app/controls/map");

const [role, name] = process.argv.slice(2);
if (process.platform !== "win32" || !role || !name) {
  console.log('Windows only: node scripts/check-locate.js <role> "<name>"');
  process.exit(process.platform === "win32" ? 2 : 0);
}

// The grid is the area the controls cover, since this script has no display.
const adapter = windows;
async function look() {
  const seen = await adapter.snapshot({ wide: true });
  const all = seen?.controls ?? [];
  if (!all.length) return null;
  const x = Math.min(...all.map((c) => c.x)),
    y = Math.min(...all.map((c) => c.y));
  const area = {
    x,
    y,
    width: Math.max(...all.map((c) => c.x + c.width)) - x,
    height: Math.max(...all.map((c) => c.y + c.height)) - y,
  };
  return {
    window: seen.window,
    items: controlMap(seen, area, { wide: true }),
  };
}
const keepOut = () => {
  const result = exclusions.excluded(frontApp(), exclusions.defaults);
  if (exclusions.mustRefuse(result)) throw Error("That app is left alone.");
};
const cache = createTargetCache();
const locator = createLocator({
  routes: [uiaRoute({ adapter }), cacheRoute({ adapter, cache })],
  look,
  frontApp,
  keepOut,
});
const p = (times, q) =>
  times.sort((a, b) => a - b)[
    Math.min(times.length - 1, Math.floor(times.length * q))
  ];

(async () => {
  await wait(3000);
  const target = { role, name };
  const located = [],
    verified = [];
  let found = null,
    miss = "";
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    found = await locator.locate(target, { report: (code) => (miss = code) });
    located.push(performance.now() - start);
  }
  for (let i = 0; i < 20; i++) {
    const start = performance.now();
    await verify(
      { action: "click" },
      {
        facts: {
          controls: async () => (await look())?.items ?? null,
        },
        expect: { target },
      },
    );
    verified.push(performance.now() - start);
  }
  console.log(
    found
      ? `Found by ${found.route}, confidence ${found.confidence}.`
      : `Not found (${miss}).`,
  );
  console.log(
    `Locate p50 ${p(located, 0.5).toFixed(1)} ms, p95 ${p(located, 0.95).toFixed(1)} ms (target under 50).`,
  );
  console.log(
    `Verify p50 ${p(verified, 0.5).toFixed(1)} ms, p95 ${p(verified, 0.95).toFixed(1)} ms (target under 100).`,
  );
})()
  .catch((error) => {
    console.log(error.message);
    process.exitCode = 1;
  })
  .finally(() => windows.close());
