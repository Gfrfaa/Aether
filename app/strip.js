// Reads one rectangle of the screen into memory, for the glass of the open bar
// (app/behind.js, SECURITY.md). Windows only. It copies the rectangle it is
// given and nothing round it, and keeps the pixels in two buffers and one
// bitmap that clear() blanks. A window Windows leaves out of pictures is not
// in the copy: what is under it is.
//
// The two slow calls run on another thread. The caller runs one read at a time
// and never clears during one.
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
  function make(width, height) {
    const screen = getDC(null);
    const memory = makeDC(screen);
    const bitmap = makeBitmap(screen, width, height);
    const info = Buffer.alloc(40); // BITMAPINFOHEADER: 32 bits, top row first.
    info.writeUInt32LE(40, 0);
    info.writeInt32LE(width, 4);
    info.writeInt32LE(-height, 8);
    info.writeUInt16LE(1, 12);
    info.writeUInt16LE(32, 14);
    const size = width * height * 4;
    return {
      width,
      height,
      screen,
      memory,
      bitmap,
      info,
      first: select(memory, bitmap),
      now: Buffer.alloc(size),
      last: Buffer.alloc(size),
      fresh: true,
    };
  }
  function clear() {
    if (!kept) return;
    const { screen, memory, bitmap, first, width, height, now, last } = kept;
    kept = null;
    // A read that failed can have left it out.
    select(memory, bitmap);
    fill(memory, 0, 0, width, height, black);
    finish();
    select(memory, first);
    destroy(bitmap);
    deleteDC(memory);
    releaseDC(null, screen);
    now.fill(0);
    last.fill(0);
  }
  return {
    clear,
    // Waits until Windows has drawn the screen once more.
    drawn: () => away(compose),
    // The rectangle as BGRX rows, or null when Windows refuses. `same`: nothing
    // in it changed since the last read. The next read reuses the buffer.
    async read({ x, y, width, height }) {
      if (kept?.width !== width || kept.height !== height) {
        clear();
        kept = make(width, height);
      }
      const { screen, memory, bitmap, first, info } = kept;
      if (!(await away(blit, memory, 0, 0, width, height, screen, x, y, copy)))
        return null;
      // Windows wants the bitmap free while its pixels are read.
      select(memory, first);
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
      select(memory, bitmap);
      if (rows !== height) return null;
      [kept.now, kept.last] = [kept.last, kept.now];
      const same = !kept.fresh && kept.now.equals(kept.last);
      kept.fresh = false;
      return { width, height, data: kept.now, same };
    },
  };
}
module.exports = { createStrip };
