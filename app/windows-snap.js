// On Windows, will-move is exclusive to manual moves. Wait for the native
// move loop to finish so we never fight a drag across a monitor boundary.
function snapOnRelease(bar, screen, layout) {
  let dragging = false;
  bar.on("will-move", () => {
    dragging = true;
  });
  bar.on("moved", () => {
    if (!dragging) return;
    dragging = false;
    const current = bar.getBounds();
    const next = layout.snap(screen, current);
    if (
      next.x !== current.x ||
      next.y !== current.y ||
      next.width !== current.width ||
      next.height !== current.height
    )
      bar.setBounds(next);
  });
}

module.exports = { snapOnRelease };
