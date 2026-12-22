// Draws what app/working.js sends: fixed words, a number and a key, as text.
(() => {
  const $ = (id) => document.getElementById(id);
  if (!/Mac/.test(navigator.platform))
    document.documentElement.classList.add("win");
  const panel = $("working");
  const kinds = { working: "", waiting: "st", paused: "st no" };
  const text = (value) => (typeof value === "string" ? value : "");
  let ringed = "";
  window.working?.state((said) => {
    const kind = Object.hasOwn(kinds, said?.kind) ? said.kind : null;
    panel.hidden = !kind;
    if (!kind) return;
    const working = kind === "working";
    // Working shows the slow light of thinking and the ring; the rest stay still.
    panel.dataset.state = working ? "thinking" : "";
    $("mark").className = kinds[kind];
    $("mark").hidden = working;
    const { step, of } = said.ring || {};
    const key = !working ? "" : of ? step + "/" + of : "turns";
    if (key !== ringed) {
      ringed = key;
      const bead = $("bead");
      bead.classList.toggle("un", key === "turns");
      bead.querySelector(".ring")?.remove();
      if (key) bead.append(ring(step, of));
    }
    $("title").textContent = text(said.title);
    $("step").textContent = text(said.step);
    $("key").textContent = text(said.key);
    $("stops").textContent = text(said.stops);
    $("stop").hidden = !text(said.key);
  });
})();
