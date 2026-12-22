// Host the shared settings pages in a framed Windows window. This document
// has no command bar, audio, capture, approval or provider warm-up behavior.
const $ = (id) => document.getElementById(id);
let prefs;
function fail(error) {
  $("settings").append(h("p.problem", { role: "alert" }, tr(reason(error))));
}

function keepEditing() {
  const area = $("settings").querySelector("textarea");
  // Instructions, or About me on the My notes page.
  const saved = () => area.saved ?? prefs.preferences;
  if (!area || area.value === saved()) return false;
  if (!$("settings").querySelector(".unsaved")) {
    const message = h(
      "p.unsaved",
      { role: "alert" },
      tr(
        area.disabled
          ? "Turn notes on to save this, or discard it."
          : "Save or discard your changes first.",
      ),
    );
    area.after(message);
    area.addEventListener("input", () => {
      if (area.value === saved()) message.remove();
    });
  }
  area.focus();
  return true;
}
