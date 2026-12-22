// Small builders shared by Aether's windows. Text always goes in as text, so
// a page, a file name or an AI reply can't add markup to these windows.
const icon = (body) => {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("viewBox", "0 0 24 24");
  svg.setAttribute("class", "i");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML = body;
  return svg;
};
const icons = {
  screen:
    '<path d="M2 12s4-6.5 10-6.5S22 12 22 12s-4 6.5-10 6.5S2 12 2 12Z"/><circle cx="12" cy="12" r="2.75"/>',
  waiting: '<circle cx="12" cy="12" r="9"/><path d="M12 6.5V12l3.5 2"/>',
  warning: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6m0 3v.1"/>',
  speaker:
    '<path d="M4 10v4h3.5L12 18V6l-4.5 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11"/>',
  go: '<path d="m9.5 6 6 6-6 6"/>',
  mic: '<rect x="9" y="3" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
  back: '<path d="m14.5 6-6 6 6 6"/>',
  stop: '<rect x="7" y="7" width="10" height="10" rx="2.5" fill="currentColor" stroke="none"/>',
  gear: '<path d="M4 7h7m4 0h5M4 17h3m4 0h9"/><circle cx="13" cy="7" r="2.2"/><circle cx="9" cy="17" r="2.2"/>',
  send: '<path d="M12 19V5m-6 6 6-6 6 6"/>',
  close: '<path d="m7 7 10 10M17 7 7 17"/>',
  chat: '<path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v7a2.5 2.5 0 0 1-2.500 2.500H11l-4.500 4v-4A2.500 2.500 0 0 1 4 13.500z"/><path d="M8.500 10h7"/>',
  here: '<rect x="3" y="5" width="18" height="11" rx="2"/><path d="M1.500 19.500h21M10 10.500v-1a2 2 0 0 1 4 0v1M9.500 10.500h5v3h-5z"/>',
  server:
    '<rect x="3.500" y="4" width="17" height="6.500" rx="2"/><rect x="3.500" y="13.500" width="17" height="6.500" rx="2"/><path d="M7 7.25h.01M7 16.750h.01M11 7.25h6M11 16.750h6"/>',
  lock: '<rect x="5" y="10.500" width="14" height="9.500" rx="2.500"/><path d="M8 10.500V8a4 4 0 0 1 8 0v2.500"/>',
  shield:
    '<path d="M12 3.500 5 6v5.500c0 4.300 2.900 7.300 7 9 4.100-1.700 7-4.700 7-9V6z"/><path d="m9 12 2.200 2.200L15.300 10"/>',
  display:
    '<rect x="3.500" y="4.500" width="17" height="12" rx="2"/><path d="M9 20h6M12 16.500V20"/>',
  keys: '<rect x="2.500" y="6" width="19" height="12" rx="2.500"/><path d="M6.500 10h.01M10.200 10h.01M13.900 10h.01M17.500 10h.01M8 14.200h8"/>',
  find: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  key: '<circle cx="8" cy="15" r="4.500"/><path d="m11.500 11.500 8-8M16 7l3 3"/>',
};
const draw = (name) => icon(icons[name]);
// The ring round the bead while Aether works. With a known plan, one arc per
// step: done, now, still to come. Over 8 steps, one arc for the share done.
// Without one, a quarter arc that turns (`.bead.un`). The words say the same.
function ring(step, of) {
  const svg = icon("");
  svg.setAttribute("viewBox", "0 0 34 34");
  svg.setAttribute("class", "ring");
  const arc = (kind, length, at, total) => {
    const circle = document.createElementNS(svg.namespaceURI, "circle");
    for (const [name, value] of Object.entries({
      class: kind,
      cx: 17,
      cy: 17,
      r: 15,
      pathLength: total,
      "stroke-dasharray": length + " " + total,
      "stroke-dashoffset": -at,
    }))
      circle.setAttribute(name, value);
    svg.append(circle);
  };
  if (of && of <= 8)
    for (let i = 0; i < of; i++)
      arc(i + 1 < step ? "dn" : i + 1 === step ? "nw" : "", 0.84, i + 0.08, of);
  else {
    arc("", 100, 0, 100);
    if (of) arc("dn", ((step - 1) / of) * 100, 0, 100);
    else arc("nw", 25, 0, 100);
  }
  return svg;
}

// h("button.btn.pri", { onclick }, "Continue")
function h(name, props, ...children) {
  const [tag, ...classes] = name.split(".");
  const node = document.createElement(tag || "div");
  if (classes.length) node.className = classes.join(" ");
  if (tag === "button") node.type = "button";
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key.startsWith("on")) node[key] = value;
    else if (key === "style") node.style.cssText = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  node.append(...children.flat().filter((c) => c != null && c !== false));
  return node;
}
const platformName = (platform) =>
  platform === "darwin" ? "mac" : platform === "win32" ? "win" : "linux";
// Corner shapes follow the system. Only macOS uses the round ones.
function setPlatform(platform) {
  document.documentElement.classList.add(platformName(platform));
  if (platform !== "darwin") document.documentElement.classList.add("win");
}
// What a row says, kept with it: Settings' search reads this instead of the
// page, so a row can't be shown without being found.
const tagged = (node, title, detail, value, also) =>
  Object.assign(node, { about: { title, detail, value, also } });
const btn = (kind, text, onclick, props) =>
  tagged(h("button.btn." + kind, { onclick, ...props }, text), text);
const two = (...buttons) => h(".two", null, ...buttons);
const round = (kind, label, name, onclick, props) =>
  h(
    "button.rnd" + (kind && "." + kind),
    { "aria-label": label, title: label, onclick, ...props },
    draw(name),
  );
const words = (title, detail, warn) =>
  h(
    "div",
    null,
    title,
    detail && h("small" + (warn ? ".warn" : ""), null, detail),
  );
// A row that opens something. It shows its current value.
const opens = (title, detail, onclick, { value, warn, also, ...props } = {}) =>
  tagged(
    h(
      "button.ln",
      { onclick, ...props },
      words(title, detail, warn),
      h("span.r", null, value, draw("go")),
    ),
    title,
    detail,
    value,
    also,
  );
const row = (title, detail, right, status) =>
  tagged(
    h(
      ".ln",
      null,
      status && h("span.st." + status),
      words(title, detail),
      right && h("span.r", null, right),
    ),
    title,
    detail,
    typeof right === "string" ? right : right?.about?.value,
  );
// The whole row flips the switch. If saving fails it flips back and says why.
function toggles(title, detail, on, change, props) {
  const node = h(
    "button.ln",
    { role: "switch", "aria-checked": String(!!on), ...props },
    words(title, detail),
    h("span.r", null, h("span.sw", null, h("i.th"))),
  );
  // Not `disabled` while it saves: that would take the keyboard away from it.
  let saving = false;
  node.onclick = async () => {
    if (saving) return;
    saving = true;
    const next = node.getAttribute("aria-checked") !== "true";
    node.setAttribute("aria-checked", String(next));
    try {
      await change(next);
    } catch (error) {
      node.setAttribute("aria-checked", String(!next));
      throw error;
    } finally {
      saving = false;
    }
  };
  return tagged(node, title, detail, on ? "On" : "Off");
}
// One choice at a time. Arrow keys move, as in any radio group.
function choose(group, options, current, change) {
  const pick = async (node, value) => {
    const before = options.find((o) => o.node.ariaChecked === "true");
    mark(value);
    node.focus();
    try {
      await change(value);
    } catch (error) {
      mark(before?.value);
      throw error;
    }
  };
  const mark = (value) => {
    const chosen = options.some((o) => o.value === value);
    for (const [i, o] of options.entries()) {
      o.node.ariaChecked = String(o.value === value);
      o.node.tabIndex = (chosen ? o.value === value : i === 0) ? 0 : -1;
    }
  };
  for (const { node, value } of options) {
    node.setAttribute("role", "radio");
    node.onclick = () => pick(node, value);
  }
  group.setAttribute("role", "radiogroup");
  group.onkeydown = (event) => {
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[
      event.key
    ];
    if (!step) return;
    const list = options.filter((o) => !o.node.disabled);
    const at = list.findIndex((o) => o.node === document.activeElement);
    if (at < 0) return;
    event.preventDefault();
    const next = list[(at + step + list.length) % list.length];
    next.node.click();
  };
  group.append(...options.map((o) => o.node));
  mark(current);
  return group;
}
const choices = (label, list, current, change) =>
  tagged(
    choose(
      h(".mds", { "aria-label": label }),
      list.map(({ value, title, detail, badge, disabled }) => ({
        value,
        node: h(
          "button.md",
          { disabled },
          h("i"),
          h("span", null, title, detail && h("small", null, detail)),
          badge && h("em", null, badge),
        ),
      })),
      current,
      change,
    ),
    label,
    list
      .flatMap((o) => [o.title, o.detail])
      .filter(Boolean)
      .join(" "),
    list.find((o) => o.value === current)?.title,
  );
const segments = (label, list, current, change) =>
  tagged(
    choose(
      h("span.seg", { "aria-label": label }),
      list.map(([value, text]) => ({ value, node: h("button", null, text) })),
      current,
      change,
    ),
    label,
    "",
    list.find(([value]) => value === current)?.[1],
  );
const tip = (text, kind) => h("p.tip" + (kind ? "." + kind : ""), null, text);
const safe = (text, warn) =>
  h(".safe" + (warn ? ".warn" : ""), null, draw("lock"), h("span", null, text));
const caps = (keys, kind) =>
  h(
    ".caps" + (kind ? "." + kind : ""),
    null,
    ...keys.map((k) => h("b", null, k)),
  );
// Errors cross from the main process with a technical prefix.
const reason = (error) =>
  error.message.replace(/^Error invoking remote method '[^']+': Error: /, "");
