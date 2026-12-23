const { ipcRenderer } = require("electron");
const get = (id) => document.getElementById(id);

ipcRenderer.on("level", (_, level) =>
  document.dispatchEvent(new CustomEvent("level", { detail: level })),
);
// Place the crop so its target sits in the middle, with a ring around it.
function frame(image, marker) {
  const scale = 320 / image.naturalWidth;
  const height = image.naturalHeight * scale;
  const top = Math.min(0, Math.max(104 - height, 52 - marker.y * scale));
  image.style.top = top + "px";
  const ring = get("ring");
  ring.style.left = marker.x * scale + "px";
  ring.style.top = marker.y * scale + top + "px";
  const edge = (size) => Math.min(300, Math.max(40, size * scale + 14)) + "px";
  ring.style.width = edge(marker.w || 0);
  ring.style.height = edge(marker.h || 0);
  ring.hidden = false;
}
ipcRenderer.once("proposal", async (_, data) => {
  if (data.platform !== "darwin") document.documentElement.classList.add("win");
  for (const key of ["title", "details", "waiting", "how"])
    get(key).textContent = data[key] || "";
  get("details").hidden = !data.details;
  get("cancel").textContent = data.no;
  get("allow").textContent = data.yes;
  get("stop").setAttribute("aria-label", data.stop);
  get("wave").hidden = !data.spoken;
  if (data.picture) {
    const image = get("preview");
    image.src = data.picture;
    get("picture").hidden = false;
    try {
      await image.decode();
      if (!image.naturalWidth) throw Error("Empty preview");
      if (data.marker) frame(image, data.marker);
      else image.className = "whole";
    } catch {
      ipcRenderer.send("opensky:review", false);
      return;
    }
  }
  // The window can't be taller than its display, so what doesn't fit scrolls.
  if (data.room > 0)
    document.querySelector("main").style.maxHeight = data.room + "px";
  // Long text has to be read to its end before anyone can allow it, and so
  // does what only a scroll brings into sight.
  const text = get("details");
  const body = get("body");
  // One place to scroll, not a second one inside it.
  if (body.scrollHeight - body.clientHeight > 2) text.style.maxHeight = "none";
  const read = () => {
    for (const node of [text, body])
      if (node.scrollHeight - node.clientHeight - node.scrollTop > 2) return;
    text.onscroll = body.onscroll = null;
    get("allow").disabled = false;
    get("how").textContent = data.how || "";
    ipcRenderer.send("opensky:read");
  };
  for (const [id, answer] of [
    ["allow", true],
    ["cancel", false],
    ["stop", "stop"],
  ])
    get(id).onclick = (event) => {
      if (event.isTrusted) ipcRenderer.send("opensky:review", answer);
    };
  ipcRenderer.send(
    "opensky:painted",
    Math.ceil(document.querySelector("main").getBoundingClientRect().height),
  );
  text.onscroll = body.onscroll = read;
  read();
  if (text.onscroll) get("how").textContent = data.scroll || "";
});
