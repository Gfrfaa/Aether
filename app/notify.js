// Windows notifications for schedules (Phase 7D): finished, failed, missed
// and "waiting for you". A toast carries one of SkyFall's own sentences and
// the schedule's name, never a check's numbers, a screen's words or a
// model's reply: Windows keeps toasts in its notification centre. It has no
// buttons and no reply box; clicking it only opens SkyFall's task list, so
// a toast can't approve, start or stop anything.
//
// Quiet hours and a full-screen app in front hold every toast back (the
// task list still shows the result). Windows' own Do Not Disturb and Focus
// hold back the rest; SkyFall doesn't read or change those.

function createNotifier({
  create,
  supported = () => true,
  quiet = () => false,
  fullScreen = () => false,
  onClick = () => {},
}) {
  const ask = (fn) => {
    try {
      return fn() === true;
    } catch {
      return false;
    }
  };
  return {
    show({ title, body }) {
      if (typeof title !== "string" || typeof body !== "string")
        return "failed";
      if (!ask(supported)) return "unsupported";
      if (ask(quiet)) return "quiet";
      if (ask(fullScreen)) return "full-screen";
      try {
        const toast = create({
          title: title.slice(0, 64),
          body: body.slice(0, 200),
          silent: false,
        });
        // The click only opens the task list. Nothing it carries is read.
        toast.on?.("click", () => {
          try {
            onClick();
          } catch {
            // Opening the list is best effort.
          }
        });
        toast.show();
        return "shown";
      } catch {
        return "failed";
      }
    },
  };
}

module.exports = { createNotifier };
