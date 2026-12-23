// Aether speaks English only (DECISIONS D27). Fills the {gaps} in its own
// sentences. A value is never read as another gap to fill in.
function tr(text, values = {}) {
  if (typeof text !== "string") return text;
  return text.replace(/\{([a-z]+)\}/g, (token, key) =>
    Object.hasOwn(values, key) ? String(values[key]) : token,
  );
}

// Goes to the AI with every request, before the person's own saved
// instructions.
const replyRule =
  "Reply in English, even when the request or the screen is in another language. Honor explicit language requests. Preserve literal text, names and UI labels. Keep tool names, parameters, app IDs and shortcut keys unchanged.";

if (typeof module !== "undefined") module.exports = { tr, replyRule };
