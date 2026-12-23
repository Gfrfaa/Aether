// One typed `watch` (PRODUCT.md, WATCH-1 to WATCH-12): nine moments of the
// screen spread over the seconds the person asked for, joined in one picture.
// This file only keeps time and joins pixels. It starts nothing, sends
// nothing and writes nothing: app/main.js takes each picture, decides at
// every check whether the watch may go on, and ends it through `signal`.
const { setTimeout: delay } = require("node:timers/promises");
const { sheetTiles } = require("./roles");

const across = 3;
const size = Object.freeze({ width: 1920, height: 1080 });
const tile = Object.freeze({
  width: size.width / across,
  height: size.height / across,
});
// The quality of the sheet in the owner's own check (scripts/sight-check).
const quality = 78;
// How often the app in front is looked at between two pictures.
const checkMs = 50;

// Takes the moments and resolves with the time of each, in seconds from the
// first. Rejects as soon as `signal` aborts, whatever is still on its way.
//   take()    resolves with a picture. Only main.js knows how.
//   add(p, i) keeps it.
//   check()   ends the watch itself (aborts `signal`) when it may not go on.
//             It never throws: it also runs from a timer.
//   tick(s)   whole seconds watched so far, once each.
async function takeMoments({
  seconds,
  take,
  add,
  check,
  tick,
  signal,
  now = () => performance.now(),
  wait = (ms) => delay(ms, undefined, { signal }),
}) {
  signal.throwIfAborted();
  const times = [];
  // The clock starts with the first picture: opening the screen takes a while.
  let began = null,
    shown = -1;
  const look = () => {
    if (signal.aborted) return;
    check();
    if (signal.aborted) return;
    const passed = began === null ? 0 : (now() - began) / 1000;
    // A timer can come a millisecond early; the last second still counts.
    const second = Math.min(seconds, Math.floor(passed + 0.02));
    if (second > shown) tick((shown = second));
  };
  const ended = new Promise((_, reject) =>
    signal.addEventListener("abort", () => reject(signal.reason), {
      once: true,
    }),
  );
  ended.catch(() => {});
  const timer = setInterval(look, checkMs);
  try {
    for (let i = 0; i < sheetTiles; i++) {
      if (i) {
        const due = began + (i * seconds * 1000) / (sheetTiles - 1);
        await wait(Math.max(0, due - now()));
      }
      look();
      signal.throwIfAborted();
      const frame = await Promise.race([take(), ended]);
      // Every time is taken as its picture arrives, so a slow one isn't
      // given the time it was asked for.
      const at = now();
      began ??= at;
      look();
      signal.throwIfAborted();
      add(frame, i);
      times.push((at - began) / 1000);
    }
    return times;
  } finally {
    clearInterval(timer);
  }
}

// The one picture, in memory only. Each moment is made small and copied in as
// it arrives, so no full picture of the screen is kept. drop() wipes it.
function createSheet(nativeImage) {
  let pixels = Buffer.alloc(
    size.width * size.height * 4,
    Buffer.from([0, 0, 0, 255]),
  );
  return {
    add(frame, i) {
      const image =
        pixels && typeof frame === "string" && frame.startsWith("data:image/")
          ? nativeImage.createFromDataURL(frame)
          : null;
      if (!image || image.isEmpty()) throw Error("Missing screen image.");
      const from = image.getSize();
      const scale = Math.min(
        tile.width / from.width,
        tile.height / from.height,
      );
      const width = Math.max(1, Math.round(from.width * scale));
      const height = Math.max(1, Math.round(from.height * scale));
      const bitmap = image.resize({ width, height }).toBitmap();
      if (bitmap.length !== width * height * 4)
        throw Error("Missing screen image.");
      const left =
        (i % across) * tile.width + Math.floor((tile.width - width) / 2);
      const top =
        Math.floor(i / across) * tile.height +
        Math.floor((tile.height - height) / 2);
      for (let y = 0; y < height; y++)
        bitmap.copy(
          pixels,
          ((top + y) * size.width + left) * 4,
          y * width * 4,
          (y + 1) * width * 4,
        );
    },
    picture() {
      if (!pixels) throw Error("Missing screen image.");
      return (
        "data:image/jpeg;base64," +
        nativeImage
          .createFromBitmap(pixels, { ...size })
          .toJPEG(quality)
          .toString("base64")
      );
    },
    drop() {
      pixels?.fill(0);
      pixels = null;
    },
  };
}

module.exports = { checkMs, createSheet, takeMoments };
