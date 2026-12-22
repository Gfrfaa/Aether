// Puts the glass behaviour on the surface of the bar, the review window and
// Settings. It reads what those pages already show (the state on the bar,
// the width they set) and sends nothing anywhere. Nothing here runs while
// nothing moves: SkyGlass has one frame loop that sleeps when every spring
// has settled, and none of this draws while the window is hidden.
(() => {
  const glass = window.SkyGlass;
  const bar = document.getElementById("bar") || document.querySelector("main");
  if (!glass || !bar) return;
  // On Windows the bar is two pieces of glass: the capsule and the card that
  // hangs under it. Elsewhere, and in the other windows, it is one.
  const command =
    /Win/.test(navigator.platform) && document.getElementById("command");
  const panel = command || bar;
  const card = command && document.getElementById("card");
  panel.classList.add("glass");
  if (card) {
    card.classList.add("glass");
    glass.light(card);
  }
  const shim = document.createElement("i");
  shim.className = "shim";
  shim.setAttribute("aria-hidden", "true");
  panel.prepend(shim);
  glass.light(panel);
  glass.controls(bar);
  // The level wave is bent at its rim, like a lens in the glass.
  const wave = document.getElementById("wave");
  if (wave) glass.lens(wave, { scale: 0.5 });

  // A hidden window draws nothing, so freeze its animations too.
  const root = document.documentElement;
  const sync = () => root.classList.toggle("hidden-window", document.hidden);
  document.addEventListener("visibilitychange", sync);
  sync();

  // A press on the open bar: what is in it grows by 6 px along it and springs
  // back. behind.css and behind-page.js hold the outline still. Not at rest, not
  // on the bead, which moves the window, and not on a button, which grows itself.
  if (command) {
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const number = (name) =>
      parseFloat(getComputedStyle(command).getPropertyValue("--glass-" + name));
    const swell = glass.spring(1, 1, 1, (n) => {
      command.style.setProperty("--press", n);
      command.toggleAttribute("data-pressed", n !== 1);
    });
    const aim = (how, to) => {
      swell.tune(number(how + "-stiffness"), number(how + "-damping"));
      swell.set(to);
    };
    let down = false;
    command.addEventListener("pointerdown", (event) => {
      if (event.button || still.matches || bar.classList.contains("orb"))
        return;
      if (event.target.closest("#bead, .rnd, .btn")) return;
      down = true;
      aim("press", 1 + number("grow") / command.offsetWidth);
    });
    for (const end of ["pointerup", "pointercancel", "blur"])
      addEventListener(end, () => {
        if (down) aim("release", 1);
        down = false;
      });
  }

  // An error or a refusal: two small swings, once, as it arrives.
  let state = bar.dataset.state;
  new MutationObserver(() => {
    const next = bar.dataset.state;
    if (next === state) return;
    state = next;
    if (command) command.dataset.state = next;
    if (next === "error") glass.shake(panel);
  }).observe(bar, { attributes: true, attributeFilter: ["data-state"] });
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
