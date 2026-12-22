// The chat page (app/chat.html) on a small fake document that keeps focus the
// way Chromium does. No window, no main process: `answer` gives what main would.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function loadChat({ answer = () => {} } = {}) {
  const top = { children: [] };
  let focused = top;
  const inside = (node) => node === top || (!!node && inside(node.parent));
  class Node {
    replaceWith(node) {
      this.parent.insertBefore(node, this);
      this.remove();
    }
    remove() {
      this.parent.childNodes = this.parent.childNodes.filter((n) => n !== this);
      this.parent = null;
    }
    isEqualNode(other) {
      const shape = (node) =>
        node instanceof Element
          ? [node.localName, node.className, node.childNodes.map(shape)]
          : node.textContent;
      return JSON.stringify(shape(this)) === JSON.stringify(shape(other));
    }
  }
  class Words extends Node {
    constructor(text) {
      super();
      this.textContent = text;
    }
  }
  class Element extends Node {
    constructor(tag) {
      super();
      Object.assign(this, { localName: tag, childNodes: [], attributes: {} });
      Object.assign(this, { className: "", dataset: {}, style: {}, value: "" });
      Object.assign(this, { scrollTop: 0, scrollHeight: 0, clientHeight: 0 });
      this.listeners = {};
      const names = () => new Set(this.className.split(" ").filter(Boolean));
      this.classList = {
        contains: (name) => names().has(name),
        add: (name) => this.classList.toggle(name, true),
        toggle: (name, on = !names().has(name)) => {
          const all = names();
          all[on ? "add" : "delete"](name);
          this.className = [...all].join(" ");
        },
      };
    }
    get children() {
      return this.childNodes.filter((node) => node instanceof Element);
    }
    get firstChild() {
      return this.childNodes[0] ?? null;
    }
    get lastChild() {
      return this.childNodes.at(-1);
    }
    get textContent() {
      return this.childNodes.map((node) => node.textContent).join("");
    }
    set textContent(text) {
      this.replaceChildren(String(text));
    }
    setAttribute(name, value) {
      this.attributes[name] = String(value);
      if (name.startsWith("data-")) this.dataset[name.slice(5)] = String(value);
      if (name === "hidden" || name === "disabled") this[name] = true;
    }
    getAttribute(name) {
      return this.attributes[name] ?? null;
    }
    append(...nodes) {
      for (const node of nodes)
        this.insertBefore(
          node instanceof Node ? node : new Words(String(node)),
          null,
        );
    }
    insertBefore(node, before) {
      // As in Chromium: append() takes text, this doesn't.
      if (!(node instanceof Node)) throw TypeError("Not a Node");
      if (node.parent) node.remove();
      node.parent = this;
      const at = before == null ? -1 : this.childNodes.indexOf(before);
      this.childNodes.splice(at < 0 ? this.childNodes.length : at, 0, node);
    }
    replaceChildren(...nodes) {
      for (const node of this.childNodes) node.parent = null;
      this.childNodes = [];
      this.append(...nodes);
    }
    contains(node) {
      return !!node && (node === this || this.contains(node.parent));
    }
    closest(selector) {
      if (this.classList.contains(selector.slice(1))) return this;
      return this.parent?.closest?.(selector) ?? null;
    }
    all() {
      return this.children.flatMap((node) => [node, ...node.all()]);
    }
    querySelectorAll(selector) {
      const [, name, value] = /^\[([\w-]+)="(.*)"\]$/.exec(selector) ?? [];
      return this.all().filter((node) =>
        name ? node.getAttribute(name) === value : node.localName === selector,
      );
    }
    querySelector(selector) {
      return this.querySelectorAll(selector)[0] ?? null;
    }
    addEventListener(name, fn) {
      this.listeners[name] = fn;
    }
    focus() {
      if (!this.disabled && inside(this)) focused = this;
    }
  }
  const html = fs.readFileSync(
    path.join(__dirname, "../../app/chat.html"),
    "utf8",
  );
  const main = new Element("main");
  main.parent = top;
  const ids = {};
  for (const [, tag, id] of html.matchAll(/<(\w+)[^>]*\sid="(\w+)"/g)) {
    ids[id] = new Element(tag);
    ids[id].parent = main;
    main.childNodes.push(ids[id]);
  }
  ids.efforts.hidden = true;
  const calls = [];
  const events = new Map();
  const frames = [];
  let emit;
  const document = {
    body: top,
    documentElement: new Element("html"),
    getElementById: (id) => ids[id],
    querySelector: () => main,
    createElement: (tag) => new Element(tag),
    createElementNS: (_, tag) => new Element(tag),
    addEventListener() {},
    get activeElement() {
      return inside(focused) ? focused : top;
    },
  };
  const clock = { now: 0 };
  let typed = 0;
  const context = vm.createContext({
    document,
    performance: { now: () => clock.now },
    setTimeout: () => 0,
    requestAnimationFrame: (fn) => frames.push(fn),
    ResizeObserver: class {
      observe() {}
    },
    window: { addEventListener: (name, fn) => events.set(name, fn) },
    sky: {
      on: (fn) => (emit = fn),
      keep: (draft) => calls.push(["keep", draft]),
      typing: () => typed++,
      chat: async (...args) => {
        calls.push(structuredClone(args));
        return answer(...args);
      },
    },
  });
  for (const name of ["i18n.js", "ui.js", "chat.js"])
    vm.runInContext(
      fs.readFileSync(path.join(__dirname, "../../app", name), "utf8"),
      context,
    );
  const settle = async () => {
    for (let i = 0; i < 10; i++) await new Promise(setImmediate);
  };
  const event = (more) => ({
    preventDefault() {
      this.stopped = true;
    },
    ...more,
  });
  const find = (words) =>
    main
      .all()
      .find(
        (node) =>
          node.localName === "button" &&
          (node.getAttribute("aria-label") === words ||
            node.textContent.startsWith(words)),
      );
  return {
    ids,
    calls,
    events,
    clock,
    typed: () => typed,
    document,
    settle,
    find,
    emit: (name, data) => emit(name, structuredClone(data)),
    draw: () => frames.splice(0).forEach((fn) => fn()),
    async press(words) {
      const node = find(words);
      if (!node) throw Error("No button “" + words + "”");
      node.focus();
      if (!node.disabled) node.onclick?.({ currentTarget: node });
      await settle();
      return node;
    },
    type(text, inputType = "insertText") {
      ids.text.focus();
      ids.text.value = text;
      ids.text.oninput({ inputType });
    },
    // Whether the page took the text itself, instead of the box.
    paste(text) {
      const given = event({ clipboardData: { getData: () => text } });
      ids.text.onpaste(given);
      return given.stopped === true;
    },
    drop(target, text) {
      const given = event({ target, dataTransfer: { getData: () => text } });
      document.ondrop(given);
      return given.stopped === true;
    },
    async key(name, more = {}) {
      const given = event({ key: name, ...more });
      ids.text.onkeydown(given);
      document.onkeydown(given);
      await settle();
      return given.stopped === true;
    },
  };
}
module.exports = { loadChat };
