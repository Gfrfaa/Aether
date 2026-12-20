// Draws what app/working.js sends: fixed words and the stop keys, as text.
(() => {
  if (!/Mac/.test(navigator.platform))
    document.documentElement.classList.add("win");
  const panel = document.getElementById("working");
  const mark = document.getElementById("mark");
  const title = document.getElementById("title");
  const stop = document.getElementById("stop");
  const kinds = { working: "st go", waiting: "st", paused: "st no" };
  const text = (value) => (typeof value === "string" ? value : "");
  window.working?.state((said) => {
    const kind = Object.hasOwn(kinds, said?.kind) ? said.kind : null;
    panel.hidden = !kind;
    if (!kind) return;
    // Working shows the slow light of thinking; the rest stay still.
    panel.dataset.state = kind === "working" ? "thinking" : "";
    mark.className = kinds[kind];
    const step = text(said.step);
    title.textContent = text(said.title) + (step ? " · " + step : "");
    stop.textContent = text(said.stop);
  });
})();
