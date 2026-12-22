// Reads one rectangle of the screen into memory, for the glass of the open bar
// (app/behind.js, SECURITY.md). Windows only. It copies the rectangle it is
// given and nothing round it, and keeps the pixels in two buffers and one
// bitmap that clear() blanks. A window Windows leaves out of pictures is not
// in the copy: what is under it is.
//
// The three slow calls (DwmFlush, BitBlt, GetDIBits) run on another thread. The
// caller runs one read at a time and never clears during one.
const copy = 0x00cc0020; // SRCCOPY
const black = 0x42; // BLACKNESS

function createStrip(ffi) {
  const user = ffi.load("user32.dll");
  const gdi = ffi.load("gdi32.dll");
  const getDC = user.func("void *GetDC(void *)");
  const releaseDC = user.func("int ReleaseDC(void *, void *)");
  const makeDC = gdi.func("void *CreateCompatibleDC(void *)");
  const deleteDC = gdi.func("int DeleteDC(void *)");
  const makeBitmap = gdi.func("void *CreateCompatibleBitmap(void *, int, int)");
  const select = gdi.func("void *SelectObject(void *, void *)");
  const destroy = gdi.func("int DeleteObject(void *)");
  const fill = gdi.func("int PatBlt(void *, int, int, int, int, uint32_t)");
  const finish = gdi.func("int GdiFlush()");
  const blit = gdi.func(
    "int BitBlt(void *, int, int, int, int, void *, int, int, uint32_t)",
  );
  const pixels = gdi.func(
    "int GetDIBits(void *, void *, uint32_t, uint32_t, void *, void *, uint32_t)",
  );
  const compose = ffi.load("dwmapi.dll").func("int32_t DwmFlush()");
  const away = (call, ...args) =>
    new Promise((resolve, reject) =>
      call.async(...args, (error, result) =>
        error ? reject(error) : resolve(result),
      ),
    );

  // What a rectangle of this size needs, kept until the size changes.
  let kept = null;
  function check(result) {
    if (!result) throw Error("Glass unavailable");
    return result;
  }
  function make(width, height) {
    for (const side of [width, height])
      check(Number.isInteger(side) && side > 0 && side <= 8192);
    const info = Buffer.alloc(40); // BITMAPINFOHEADER: 32 bits, top row first.
    info.writeUInt32LE(40, 0);
    info.writeInt32LE(width, 4);
    info.writeInt32LE(-height, 8);
    info.writeUInt16LE(1, 12);
    info.writeUInt16LE(32, 14);
    const size = width * height * 4;
    kept = {
      width,
      height,
      info,
      now: Buffer.alloc(size),
      last: Buffer.alloc(size),
      fresh: true,
    };
    // Kept one by one, so clear() lets go of the first ones if the next fails.
    kept.screen = check(getDC(null));
    kept.memory = check(makeDC(kept.screen));
    kept.bitmap = check(makeBitmap(kept.screen, width, height));
    kept.first = check(select(kept.memory, kept.bitmap));
  }
  function clear() {
    if (!kept) return;
    kept.now.fill(0);
    kept.last.fill(0);
    kept.closing = true;
    // Whatever Windows answers, the rest is still let go of.
    const did = (call, ...args) => {
      try {
        return !!call(...args);
      } catch {
        return false;
      }
    };
    const { memory, bitmap, first, width, height } = kept;
    if (memory && first) {
      // A read that failed can have left it out.
      if (did(select, memory, bitmap)) {
        did(fill, memory, 0, 0, width, height, black);
        did(finish);
      }
      did(select, memory, first);
    }
    const drop = (name, call, ...args) => {
      if (kept[name] && did(call, ...args, kept[name])) kept[name] = null;
    };
    // The DC first: Windows doesn't delete a bitmap that is still in one.
    drop("memory", deleteDC);
    drop("bitmap", destroy);
    drop("screen", releaseDC, null);
    // What it still keeps is tried again next time.
    if (!kept.bitmap && !kept.memory && !kept.screen) kept = null;
  }
  return {
    clear,
    // Waits until Windows has drawn the screen once more.
    async drawn() {
      check((await away(compose)) === 0);
    },
    // The rectangle as BGRX rows, or null when Windows refuses. `same`: nothing
    // in it changed since the last read. The next read reuses the buffer.
    async read({ x, y, width, height }) {
      try {
        if (kept?.closing || kept?.width !== width || kept.height !== height) {
          clear();
          check(!kept);
          make(width, height);
        }
        const { screen, memory, bitmap, first, info } = kept;
        if (
          !(await away(blit, memory, 0, 0, width, height, screen, x, y, copy))
        )
          return null;
        // Windows wants the bitmap free while its pixels are read.
        check(select(memory, first));
        const rows = await away(
          pixels,
          memory,
          bitmap,
          0,
          height,
          kept.last,
          info,
          0,
        );
        check(select(memory, bitmap));
        if (rows !== height) return null;
        [kept.now, kept.last] = [kept.last, kept.now];
        const same = !kept.fresh && kept.now.equals(kept.last);
        kept.fresh = false;
        return { width, height, data: kept.now, same };
      } catch (error) {
        clear();
        throw error;
      }
    },
  };
}
module.exports = { createStrip };
