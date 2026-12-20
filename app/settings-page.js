// Host the shared settings pages in a framed Windows window. This document
// has no command bar, audio, capture, approval or provider warm-up behavior.
const $ = (id) => document.getElementById(id);
let prefs;
function fail(error) {
  $("settings").append(h("p.problem", { role: "alert" }, tr(reason(error))));
}

function keepEditing() {
  const area = $("settings").querySelector("textarea");
  if (!area || area.value === prefs.preferences) return false;
  if (!$("settings").querySelector(".unsaved")) {
    const message = h(
      "p.unsaved",
      { role: "alert" },
      tr("Save or discard your changes first."),
    );
    $("settings").append(message);
    area.oninput = () => {
      if (area.value === prefs.preferences) message.remove();
    };
  }
  area.focus();
  return true;
}
