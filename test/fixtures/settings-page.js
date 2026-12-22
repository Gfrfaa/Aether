// The Settings page (app/settings.html) on a small fake document that keeps
// focus the way Chromium does: a button that goes away or is disabled loses it.
// No window, no main process: `answer` gives what main would.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const fits = (node, selector) => {
  const [, tag, classes, attribute] =
    /^([\w-]*)((?:\.[\w-]+)*)(?:\[([^\]]+)\])?$/.exec(selector) ?? [];
  const [name, value] = attribute?.split("=") ?? [];
  return (
    tag !== undefined &&
    (!tag || node.tag === tag) &&
    classes
      .split(".")
      .filter(Boolean)
      .every((c) => node.className.split(" ").includes(c)) &&
    (!name ||
      (node.attributes[name] !== undefined &&
        (value === undefined ||
          node.attributes[name] === value.replaceAll('"', ""))))
  );
};

function loadSettings({ prefs = {}, answer = () => {}, bridges = {} } = {}) {
  const body = {};
  let focused = body;
  const inside = (node) => {
    for (let at = node; at; at = at.parent) if (at.top) return true;
    return false;
  };
  class Element {
    constructor(tag) {
      Object.assign(this, {
        tag,
        className: "",
        children: [],
        attributes: {},
        style: {},
        value: "",
        scrollTop: 0,
        classList: { add() {}, toggle() {}, remove() {} },
      });
    }
    get disabled() {
      return this.attributes.disabled !== undefined;
    }
    set disabled(on) {
      if (on) this.attributes.disabled = "";
      else delete this.attributes.disabled;
    }
    get hidden() {
      return this.attributes.hidden !== undefined;
    }
    set hidden(on) {
      if (on) this.attributes.hidden = "";
      else delete this.attributes.hidden;
    }
    get textContent() {
      return this.children.map((c) => c.textContent ?? String(c)).join("");
    }
    set textContent(text) {
      this.children = [String(text)];
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
    }
    getAttribute(name) {
      return this.attributes[name] ?? null;
    }
    append(...nodes) {
      for (const node of nodes) if (node instanceof Element) node.parent = this;
      this.children.push(...nodes);
    }
    replaceChildren(...nodes) {
      for (const node of this.children)
        if (node instanceof Element) node.parent = null;
      this.children = [];
      this.append(...nodes);
    }
    after(node) {
      node.parent = this.parent;
      const at = this.parent.children.indexOf(this) + 1;
      this.parent.children.splice(at, 0, node);
    }
    remove() {
      this.parent.children = this.parent.children.filter((c) => c !== this);
      this.parent = null;
    }
    matches(selector) {
      return selector.split(",").some((one) => fits(this, one.trim()));
    }
    querySelectorAll(selector) {
      return this.children
        .filter((c) => c instanceof Element)
        .flatMap((c) => [
          ...(c.matches(selector) ? [c] : []),
          ...c.querySelectorAll(selector),
        ]);
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    addEventListener() {}
    focus() {
      if (!this.disabled && inside(this)) focused = this;
    }
  }
  const tops = Object.fromEntries(
    ["head", "settings"].map((id) => [id, new Element("div")]),
  );
  for (const node of Object.values(tops)) node.top = true;
  const events = new Map();
  const calls = [];
  let emit;
  const saved = {
    platform: "win32",
    provider: "claude",
    model: "claude",
    claude: "ready",
    configured: true,
    preferences: "",
    shortcutKeys: ["Ctrl", "Space"],
    talkKeysLabels: [],
    permissions: { mic: "ready" },
    voice: true,
    hears: "here",
    speechWords: [],
    speechModel: "base",
    speechModels: [],
    speechPause: 900,
    show: "bar",
    onboarded: true,
    credentials: {},
    version: "0.0.0",
    ...prefs,
  };
  const context = vm.createContext({
    document: {
      body: Object.assign(body, {
        classList: { contains: (name) => name === "settings-window" },
      }),
      documentElement: new Element("html"),
      getElementById: (id) => tops[id] ?? null,
      createElement: (tag) => new Element(tag),
      createElementNS: (_, tag) => new Element(tag),
      get activeElement() {
        return focused !== body && inside(focused) && !focused.disabled
          ? focused
          : body;
      },
    },
    setTimeout,
    clearTimeout,
    window: {
      addEventListener: (name, fn) => events.set(name, fn),
      removeEventListener: (name) => events.delete(name),
    },
    sky: {
      ...Object.fromEntries(
        Object.entries(bridges).map(([name, fn]) => [
          name,
          async (...args) => (calls.push([name, ...args]), fn(...args)),
        ]),
      ),
      send: (name) => calls.push([name]),
      on: (_name, fn) => (emit = fn),
      async invoke(...args) {
        calls.push(args);
        const given = await answer(...args);
        if (given !== undefined) return given;
        if (args[0] === "set") return { ...saved, [args[1]]: args[2] };
        return args[0] === "settings" ? structuredClone(saved) : undefined;
      },
    },
  });
  const run = (source) => vm.runInContext(source, context);
  const read = (name) =>
    fs.readFileSync(path.join(__dirname, "../../app", name), "utf8");
  for (const [, name] of read("settings.html").matchAll(
    /<script src="([^"]+)"/g,
  ))
    if (!name.startsWith("glass")) run(read(name));
  emit("prefs", structuredClone(saved));
  emit("open", "main");
  const settle = async () => {
    for (let i = 0; i < 20; i++) await new Promise(setImmediate);
  };
  const all = () =>
    Object.values(tops).flatMap((top) => top.querySelectorAll("button,input"));
  const find = (words) =>
    all().find(
      (node) =>
        node.getAttribute("aria-label") === words ||
        node.textContent.startsWith(words),
    );
  return {
    run,
    emit,
    saved,
    calls,
    events,
    settle,
    find,
    text: () => tops.settings.textContent,
    field: () => tops.settings.querySelector("input.find"),
    focused: () => context.document.activeElement,
    async open(page) {
      run(`go(${JSON.stringify(page)})`);
      await settle();
    },
    // A press gives the button the keyboard, then does what it does.
    async press(words) {
      const node = find(words);
      if (!node) throw Error("No control “" + words + "”");
      if (node.disabled) return node;
      node.focus();
      const done = node.onclick?.({ currentTarget: node });
      await settle();
      return { node, done };
    },
  };
}
module.exports = { loadSettings };
