// Puts the glass behaviour on the surface of the bar, the review window and
// Settings. It reads what those pages already show (the state on the bar,
// the width they set) and sends nothing anywhere. Nothing here runs while
// nothing moves: SkyGlass has one frame loop that sleeps when every spring
// has settled, and none of this draws while the window is hidden.
(() => {
  const glass = window.SkyGlass;
  const panel =
    document.getElementById("bar") || document.querySelector("main");
  if (!glass || !panel) return;
  panel.classList.add("glass");
  const shim = document.createElement("i");
  shim.className = "shim";
  shim.setAttribute("aria-hidden", "true");
  panel.prepend(shim);
  glass.light(panel);
  glass.controls(panel);
  // The level wave is bent at its rim, like a lens in the glass.
  const wave = document.getElementById("wave");
  if (wave) glass.lens(wave, { scale: 0.5 });

  // A hidden window draws nothing, so freeze its animations too.
  const root = document.documentElement;
  const sync = () => root.classList.toggle("hidden-window", document.hidden);
  document.addEventListener("visibilitychange", sync);
  sync();

  // An error or a refusal: two small swings, once, as it arrives.
  let state = panel.dataset.state;
  new MutationObserver(() => {
    const next = panel.dataset.state;
    if (next === state) return;
    state = next;
    if (next === "error") glass.shake(panel);
  }).observe(panel, { attributes: true, attributeFilter: ["data-state"] });
  panel.addEventListener("animationend", (event) => {
    if (event.target === panel) panel.classList.remove("lg-shake");
  });

  // A change of shape: the glass squashes along the move and settles.
  let width = parseFloat(panel.style.width) || 0;
  new MutationObserver(() => {
    const next = parseFloat(panel.style.width) || 0;
    if (next === width) return;
    const from = width;
    width = next;
    if (from && !document.hidden) glass.morph(panel, from, next);
  }).observe(panel, { attributes: true, attributeFilter: ["style"] });
})();
