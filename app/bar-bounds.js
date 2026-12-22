// The bar at rest. It only grows when there is something to show.
const compact = { width: 240, height: 42 };
// Aether at rest on Windows (app/orb.js): the orb's window.
const orb = Object.freeze({ width: 42, height: 42 });

// Electron supplies both rectangles in device-independent pixels. A drop
// just outside the work area also catches the edge, including over a taskbar.
const gap = 7;
const reach = 16;
function edges(area, current, size) {
  const left = current.x - area.x;
  const right = area.width - size.width - left;
  const top = current.y - area.y;
  const bottom = area.height - size.height - top;
  return {
    left: left <= reach && left <= right,
    right: right <= reach && right < left,
    top: top <= reach && top <= bottom,
    bottom: bottom <= reach && bottom < top,
    center: top <= reach && Math.abs(left - right) <= reach * 2,
  };
}

// Keep the bar's top center as its anchor. A panel that grows near a
// display edge may have to shift, but closing it should undo that shift.
// Dragging either size establishes a new anchor on the current display.
class BarBounds {
  snap(screen, current) {
    return this.fit(screen, current, this.last ?? current, true);
  }

  // At fractional scale Electron can report a larger size than we set.
  fit(screen, current, size = this.last ?? current, dropped = false) {
    const { bounds, workArea } = screen.getDisplayMatching(current);
    // Electron can return a display even when the bar's screen is gone.
    if (
      current.x + current.width <= bounds.x ||
      current.y + current.height <= bounds.y ||
      current.x >= bounds.x + bounds.width ||
      current.y >= bounds.y + bounds.height
    )
      return this.place(screen.getPrimaryDisplay().workArea, null, size);
    return this.place(workArea, current, size, dropped);
  }

  // Where the bar hangs, for a sheet that should line up with it.
  anchor() {
    return this.last && { center: this.center, top: this.last.y };
  }

  place(area, current, size = compact, dropped = false) {
    const within = (value, low, high) =>
      Math.min(high, Math.max(low, Math.ceil(value)));
    const least = size.width === orb.width ? orb.width : 180;
    const width = within(size.width, least, Math.min(area.width, 480));
    const height = within(size.height, compact.height, area.height - 24);
    // Converting back from physical pixels can shift an origin by one
    // DIP. Without the tolerance the bar would creep each time the orb opens
    // and closes. A manual drop always wins, even inside it.
    const tolerance = 1;
    if (!current) {
      this.edges = undefined;
      this.center = area.x + area.width / 2;
      this.top = area.y + gap;
    } else if (
      dropped ||
      !this.last ||
      Math.abs(current.x - this.last.x) > tolerance ||
      Math.abs(current.y - this.last.y) > tolerance
    ) {
      this.edges = dropped
        ? edges(area, current, { width, height })
        : undefined;
      this.center = current.x + (this.last?.width ?? current.width) / 2;
      this.top = current.y;
    }
    // Keep the same inset when the pill expands, shrinks or the taskbar
    // moves. On a small screen reduce it before clipping either edge.
    if (this.edges) {
      const inset = Math.min(gap, area.width - width);
      if (this.edges.left) this.center = area.x + inset + width / 2;
      else if (this.edges.right)
        this.center = area.x + area.width - inset - width / 2;
      else if (this.edges.center) this.center = area.x + area.width / 2;
      if (this.edges.top) this.top = area.y + gap;
      else if (this.edges.bottom)
        this.top = area.y + area.height - gap - height;
    }
    const x = Math.max(
      area.x,
      Math.min(
        Math.round(this.center - width / 2),
        area.x + area.width - width,
      ),
    );
    const y = Math.max(
      area.y,
      Math.min(this.top, area.y + area.height - height),
    );
    this.last = { x, y, width, height };
    return this.last;
  }
}
// The part of the window that is glass, as rectangles for Electron's setShape():
// the capsule, `pill` wide, and the card that hangs under it. Windows sends a
// click anywhere else to the app below. Each corner is a stack of rows, never
// smaller than the glass, so nothing drawn is cut off.
const cardGap = 8;
const cardRadius = 22; // radius-glass
function rounded(x, y, width, height, radius) {
  const rects = [];
  // How far a row starts in, by the edge of it nearest the middle.
  const inset = (row) => {
    const up = radius - Math.min(row, height - 1 - row) - 1;
    return up > 0 ? Math.floor(radius - Math.sqrt(radius ** 2 - up ** 2)) : 0;
  };
  let from = 0;
  while (from < height) {
    const by = inset(from);
    let to = from + 1;
    while (to < height && inset(to) === by) to++;
    rects.push({
      x: x + by,
      y: y + from,
      width: width - by * 2,
      height: to - from,
    });
    from = to;
  }
  return rects;
}
function shape({ width, height }, pill) {
  const top = pill ? compact.height + cardGap : 0;
  return [
    ...(pill
      ? rounded(
          Math.floor((width - pill) / 2),
          0,
          pill,
          compact.height,
          compact.height / 2,
        )
      : []),
    ...(height > top ? rounded(0, top, width, height - top, cardRadius) : []),
  ];
}
// Where a question about a task on `display` hangs: from the bar, but only
// when the bar is on that very display. Otherwise the sheet centers on its own.
function reviewAnchor(screen, bar, layout, display) {
  return screen.getDisplayMatching(bar.getBounds()).id === display.id
    ? layout.anchor()
    : undefined;
}
// The Dock or the taskbar took or gave back some room, for example for the icon
// of an app that just opened. Nothing on the display moved, so clicks still
// land where they should.
const onlyRoom = (metrics) =>
  !!metrics?.length && metrics.every((metric) => metric === "workArea");
module.exports = { compact, orb, shape, BarBounds, onlyRoom, reviewAnchor };
