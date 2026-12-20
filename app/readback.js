// "Read it back" (Settings, Voice; PRODUCT VOICE-17). After speech is turned
// into text, the bar shows what was heard and the person can fix it by typing
// before it goes anywhere. This module only holds the one open question. It
// never acts or sends: it hands the person's own answer back to
// whoever asked. There is no timer, so nothing is ever sent for lack of an
// answer. Stop, a new question, a stopped task or a hidden bar close it with
// "nothing sent".
const longest = 4000;
function createReadBack({ show }) {
  let open = null;
  const close = (value) => {
    if (!open) return false;
    const { resolve, signal, abort } = open;
    open = null;
    signal.removeEventListener("abort", abort);
    show(null);
    resolve(value);
    return true;
  };
  return {
    // Resolves to the text to use, or null when nothing should be sent.
    ask(text, signal) {
      close(null);
      if (signal.aborted || typeof text !== "string")
        return Promise.resolve(null);
      return new Promise((resolve) => {
        const abort = () => close(null);
        open = { resolve, signal, abort };
        signal.addEventListener("abort", abort, { once: true });
        show({ text });
      });
    },
    // The bar's answer: "send" with the field's text, or "cancel". Anything
    // else, an empty or over-long text or no open question changes nothing.
    answer(act, text) {
      if (!open) return false;
      if (act === "cancel") return close(null);
      if (act !== "send" || typeof text !== "string") return false;
      const words = text.trim();
      if (!words || words.length > longest) return false;
      return close(words);
    },
    cancel: () => close(null),
    pending: () => open !== null,
  };
}
module.exports = { createReadBack, longest };
