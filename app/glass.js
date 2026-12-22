/*
 * SkyGlass: the liquid-glass behaviour drawn in design/prototype.html, as
 * the app runs it (copied from design/glass.js; keep the two in step).
 *
 * A small port of the approach in glisse (https://github.com/0kzh/glisse):
 * bezel refraction by Snell's law, a displacement map per lens, springs for
 * press and morph, and light that follows the pointer. Plain browser
 * JavaScript, no build step and no dependency. See DECISIONS D12.
 *
 * glisse: MIT License, Copyright (c) 2026 Kelvin Zhang.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files, to deal in the
 * software without restriction, subject to the notice above and the MIT
 * License reproduced in THIRD-PARTY-NOTICES.md being included in all copies
 * or substantial portions of the software. The software is provided "as is",
 * without warranty of any kind.
 *
 * Limit that shapes every choice here: a filter bends only what its own
 * window draws. A transparent Electron window cannot refract the desktop
 * behind it, so Aether bends its own content (the level wave, switch thumbs,
 * slider knobs) and fakes the rest with light. Only the open bar on Windows
 * draws what is behind it, with its own lens (app/behind-page.js, D40).
 */
(() => {
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const css = (el, name) =>
    getComputedStyle(el).getPropertyValue(name).trim() || "0";
  const num = (el, name) => parseFloat(css(el, name));
  const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const still = () => false;

  /* ---------- springs: one frame loop, running only while something moves */
  const moving = new Set();
  let frame = 0;
  let last = 0;
  function advance(s, dt) {
    const x = s.value - s.target;
    const half = s.damping / 2;
    const d = half * half - s.stiffness;
    if (d < -1e-4) {
      const w = Math.sqrt(-d);
      const decay = Math.exp(-half * dt);
      const cos = Math.cos(w * dt);
      const sin = Math.sin(w * dt);
      const v = s.velocity;
      s.value = s.target + decay * (x * cos + ((v + half * x) / w) * sin);
      s.velocity = decay * (v * cos - ((half * v + s.stiffness * x) / w) * sin);
    } else {
      // critically or over damped: a stiff step is close enough
      s.value += (s.target - s.value) * Math.min(1, dt * 12);
      s.velocity = 0;
    }
  }
  function tick(time) {
    frame = 0;
    const dt = clamp((time - last) / 1000, 0, 0.1);
    last = time;
    for (const s of moving) {
      advance(s, dt);
      if (Math.abs(s.value - s.target) < 1e-4 && Math.abs(s.velocity) < 1e-3) {
        s.value = s.target;
        s.velocity = 0;
        moving.delete(s);
      }
      s.paint(s.value);
    }
    if (moving.size) frame = requestAnimationFrame(tick);
  }
  function spring(value, stiffness, damping, paint) {
    const s = { value, target: value, velocity: 0, stiffness, damping, paint };
    return {
      set(target, { instant = false, velocity } = {}) {
        s.target = target;
        if (velocity !== undefined) s.velocity = velocity;
        if (instant || document.hidden || reduced() || still()) {
          s.value = target;
          s.velocity = 0;
          moving.delete(s);
          paint(target);
          return;
        }
        moving.add(s);
        if (!frame) {
          last = performance.now();
          frame = requestAnimationFrame(tick);
        }
      },
      tune(stiffness, damping) {
        s.stiffness = stiffness;
        s.damping = damping;
      },
      stop: () => moving.delete(s),
    };
  }
  // A hidden window draws nothing: land every spring where it was heading.
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) return;
    cancelAnimationFrame(frame);
    frame = 0;
    for (const s of moving) {
      s.value = s.target;
      s.velocity = 0;
      s.paint(s.value);
    }
    moving.clear();
  });
  /** True while any spring is in flight. Idle glass costs nothing. */
  const busy = () => moving.size > 0;

  /* ---------- the bezel: how far light bends from the rim inwards */
  const PROFILE = (() => {
    const out = new Float32Array(256);
    let most = 0;
    for (let i = 0; i < out.length; i++) {
      const t = Math.max(0.004, i / (out.length - 1));
      const surface = (1 - (1 - t) ** 4) ** 0.25; // a squircle's surface
      const incident = Math.atan((1 - t) ** 3 / surface ** 3);
      const refracted = Math.asin(Math.sin(incident) / 1.5); // glass, index 1.5
      out[i] = Math.tan(incident - refracted) * (0.6 + surface);
      most = Math.max(most, out[i]);
    }
    return out.map((v) => v / most);
  })();
  const bend = (t) => {
    const at = clamp(t, 0, 1) * (PROFILE.length - 1);
    const lo = Math.floor(at);
    const a = PROFILE[lo];
    return a + (PROFILE[Math.min(lo + 1, PROFILE.length - 1)] - a) * (at - lo);
  };

  // Distance from a point to a rounded rectangle's edge, negative inside.
  function edge(x, y, hw, hh, r, e) {
    const qx = Math.abs(x) - hw + r;
    const qy = Math.abs(y) - hh + r;
    if (qx > 0 && qy > 0) {
      const m = Math.max(qx, qy);
      const level = m * ((qx / m) ** e + (qy / m) ** e) ** (1 / e);
      return { d: level - r, nx: Math.sign(x) * qx, ny: Math.sign(y) * qy };
    }
    return qx > qy
      ? { d: qx - r, nx: Math.sign(x), ny: 0 }
      : { d: qy - r, nx: 0, ny: Math.sign(y) };
  }

  /** A displacement map: red pulls across, green pulls down, 128 is none. */
  function map(w, h, radius, depth, exponent) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w));
    canvas.height = Math.max(1, Math.round(h));
    const ctx = canvas.getContext("2d");
    const img = ctx.createImageData(canvas.width, canvas.height);
    const hw = w / 2;
    const hh = h / 2;
    const r = clamp(radius, 0, Math.min(hw, hh));
    for (let j = 0; j < canvas.height; j++)
      for (let i = 0; i < canvas.width; i++) {
        const x = i + 0.5 - hw;
        const y = j + 0.5 - hh;
        const { d, nx, ny } = edge(x, y, hw, hh, r, exponent);
        let px = 0;
        let py = 0;
        if (d < 0 && -d < depth) {
          const len = Math.hypot(nx, ny) || 1;
          const a = bend(-d / depth);
          px = (nx / len) * a;
          py = (ny / len) * a;
        }
        const k = (j * canvas.width + i) * 4;
        img.data[k] = 128 + px * 127;
        img.data[k + 1] = 128 + py * 127;
        img.data[k + 2] = 128;
        img.data[k + 3] = 255;
      }
    ctx.putImageData(img, 0, 0);
    return canvas.toDataURL("image/png");
  }

  /* ---------- the lens: an SVG filter drawn for one element's shape */
  const NS = "http://www.w3.org/2000/svg";
  let host;
  let serial = 0;
  const el = (name, attrs) => {
    const n = document.createElementNS(NS, name);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    return n;
  };
  function filterFor(w, h, o) {
    if (!host) {
      host = el("svg", {
        width: 0,
        height: 0,
        "aria-hidden": "true",
        style: "position:absolute",
      });
      document.body.append(host);
    }
    const id = `skyglass-${++serial}`;
    const f = el("filter", {
      id,
      x: 0,
      y: 0,
      width: w,
      height: h,
      filterUnits: "userSpaceOnUse",
      "color-interpolation-filters": "sRGB",
    });
    f.append(
      el("feImage", {
        href: map(w, h, o.radius, o.depth, o.curvature),
        x: 0,
        y: 0,
        width: w,
        height: h,
        preserveAspectRatio: "none",
        result: "map",
      }),
    );
    // Each colour bends a different distance: red furthest, blue least.
    const channels = [
      ["r", 1 + o.chroma * 0.2, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0"],
      ["g", 1, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0"],
      ["b", 1 - o.chroma * 0.2, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0"],
    ];
    for (const [c, k, values] of channels) {
      f.append(
        el("feDisplacementMap", {
          in: "SourceGraphic",
          in2: "map",
          scale: o.refraction * k,
          xChannelSelector: "R",
          yChannelSelector: "G",
          result: `d${c}`,
        }),
        el("feColorMatrix", {
          in: `d${c}`,
          type: "matrix",
          values,
          result: c,
        }),
      );
    }
    f.append(
      el("feBlend", { in: "r", in2: "g", mode: "screen", result: "rg" }),
      el("feBlend", { in: "rg", in2: "b", mode: "screen" }),
    );
    host.append(f);
    return { id, remove: () => f.remove() };
  }

  /**
   * Bends what is behind (`behind`) or inside (`inside`) an element at its
   * rim. Reads the shape and the lens numbers from tokens.css.
   * Returns a function that redraws it after a resize.
   */
  const lenses = new WeakMap();
  function lens(target, { behind = false, scale = 1 } = {}) {
    let current;
    let size = "";
    const draw = () => {
      const box = target.getBoundingClientRect();
      if (!box.width) return;
      const w = target.clientWidth || Math.round(box.width);
      const h = target.clientHeight || Math.round(box.height);
      if (current && size === `${w}x${h}`) return;
      size = `${w}x${h}`;
      const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius);
      const depth = Math.min(
        num(target, "--glass-bezel"),
        Math.min(w, h) * 0.3,
      );
      current?.remove();
      current = filterFor(w, h, {
        radius: Number.isFinite(radius) ? radius : Math.min(w, h) / 2,
        depth,
        curvature: num(target, "--glass-curvature"),
        refraction: num(target, "--glass-refraction") * scale,
        chroma: num(target, "--glass-chroma"),
      });
      const url = `url(#${current.id})`;
      if (behind) target.style.backdropFilter = `blur(1px) ${url}`;
      else target.style.filter = url;
    };
    draw();
    // Drawn again when the element first gets a size (a page that opens later).
    const watch = new ResizeObserver(draw);
    watch.observe(target);
    const dispose = () => {
      watch.disconnect();
      current?.remove();
      current = undefined;
      lenses.delete(target);
    };
    lenses.set(target, dispose);
    return dispose;
  }

  /* ---------- light that follows the pointer, and glass that answers a press */
  /** Writes --lg-x and --lg-y (percent) for the specular, at most once a frame. */
  function light(target) {
    let next = null;
    const paint = () => {
      const p = next;
      next = null;
      if (!p) return;
      const b = target.getBoundingClientRect();
      target.style.setProperty(
        "--lg-x",
        `${((p.x - b.left) / b.width) * 100}%`,
      );
      target.style.setProperty(
        "--lg-y",
        `${((p.y - b.top) / b.height) * 100}%`,
      );
    };
    target.addEventListener("pointermove", (e) => {
      if (document.hidden || reduced()) return;
      if (!next) requestAnimationFrame(paint);
      next = { x: e.clientX, y: e.clientY };
      target.dataset.lit = "";
    });
    target.addEventListener("pointerleave", () => {
      delete target.dataset.lit;
      // The light settles at the top left once it has faded.
      setTimeout(() => {
        if ("lit" in target.dataset) return;
        target.style.removeProperty("--lg-x");
        target.style.removeProperty("--lg-y");
      }, 220);
    });
  }

  /** Grows under a press, stretches along a drag, rings out from the press point, springs back past rest. */
  function press(target) {
    const v = [1, 1, 0, 0];
    const paint = () => {
      target.style.scale = `${v[0]} ${v[1]}`;
      target.style.translate = `${v[2]}px ${v[3]}px`;
    };
    const springs = v.map((init, i) =>
      spring(init, 230, 24, (n) => {
        v[i] = n;
        paint();
      }),
    );
    const aim = (next, k, d) =>
      springs.forEach((s, i) => {
        s.tune(k, d);
        s.set(next[i]);
      });
    let down = null;
    const read = () => [
      num(target, "--glass-press-stiffness"),
      num(target, "--glass-press-damping"),
      num(target, "--glass-release-stiffness"),
      num(target, "--glass-release-damping"),
      num(target, "--glass-grow"),
    ];
    const track = (e) => {
      const [ps, pd, , , grow] = read();
      const b = down.box;
      const base = 1 + grow / Math.max(b.width, b.height);
      const dx = e.clientX - down.x;
      const dy = e.clientY - down.y;
      const len = Math.hypot(dx, dy);
      if (!len) return aim([base, base, 0, 0], ps, pd);
      const nx = dx / len;
      const ny = dy / len;
      const rubber = 1 - 1 / (1 + len / b.height / (5 * (b.width / b.height)));
      const stretch =
        1 + (6 / b.height) * rubber * Math.abs(Math.abs(nx) - Math.abs(ny));
      const wide = Math.abs(nx) > Math.abs(ny);
      aim(
        [
          base * (wide ? stretch : 1 / stretch),
          base * (wide ? 1 / stretch : stretch),
          nx * 8 * rubber,
          ny * 8 * rubber,
        ],
        ps,
        pd,
      );
    };
    const up = () => {
      if (!down) return;
      const [, , rs, rd] = read();
      down = null;
      delete target.dataset.pressed;
      removeEventListener("pointermove", track);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", up);
      aim([1, 1, 0, 0], rs, rd);
    };
    // Enter and Space press the glass too (120 ms at least), for the keyboard.
    target.addEventListener("keydown", (e) => {
      if ((e.key !== "Enter" && e.key !== " ") || e.repeat || down) return;
      if (target.tagName === "INPUT") return;
      const [ps, pd, rs, rd, grow] = read();
      const b = target.getBoundingClientRect();
      const base = 1 + grow / Math.max(b.width, b.height);
      target.dataset.pressed = "";
      aim([base, base, 0, 0], ps, pd);
      setTimeout(() => {
        delete target.dataset.pressed;
        aim([1, 1, 0, 0], rs, rd);
      }, 130);
    });
    target.addEventListener("pointerdown", (e) => {
      if (!e.isPrimary || e.button !== 0 || down) return;
      const box = target.getBoundingClientRect();
      down = { x: e.clientX, y: e.clientY, box };
      target.dataset.pressed = "";
      target.style.setProperty("--lg-px", `${e.clientX - box.left}px`);
      target.style.setProperty("--lg-py", `${e.clientY - box.top}px`);
      ripple(target);
      addEventListener("pointermove", track);
      addEventListener("pointerup", up);
      addEventListener("pointercancel", up);
      track(e);
    });
  }

  /** One ring from the press point. Compositor-only: transform and opacity. */
  function ripple(target) {
    if (reduced()) return;
    const ring = document.createElement("i");
    ring.className = "lg-rip";
    ring.addEventListener("animationend", () => ring.remove());
    target.append(ring);
  }

  /**
   * The surface squashes along its resize, then settles a little past rest.
   * The window is exactly the size of the surface, so it never grows past
   * rest: it starts narrower than rest and the spring overshoot is clamped.
   */
  function morph(target, from, to) {
    if (from === to) return;
    const squash = num(target, "--glass-squash");
    const axis = spring(
      0,
      num(target, "--glass-morph-stiffness"),
      num(target, "--glass-morph-damping"),
      (n) => {
        const s = clamp(n, 0, 1.5) * squash;
        target.style.scale = n === 0 ? "" : `${1 - s} ${1 - s * 0.35}`;
      },
    );
    axis.set(1, { instant: true });
    axis.set(0);
  }

  /** Error or refusal: two small swings and a tint that fades. Not for reduced motion. */
  function shake(target) {
    target.classList.remove("lg-shake");
    void target.offsetWidth;
    target.classList.add("lg-shake");
  }

  /**
   * Gives the glass behaviour to every control now inside `root` and to each
   * one added later. Pages in Settings and sheets in the bar are drawn on
   * demand, so this watches for them and lets go of what is removed.
   */
  function controls(root) {
    const done = new WeakSet();
    const scan = (from) => {
      const all = [
        ...(from.matches?.(PRESS) ? [from] : []),
        ...from.querySelectorAll(PRESS),
      ];
      for (const el of all) {
        if (done.has(el)) continue;
        done.add(el);
        press(el);
      }
      const thumbs = [
        ...(from.matches?.(".th") ? [from] : []),
        ...from.querySelectorAll(".th"),
      ];
      for (const th of thumbs)
        if (!lenses.has(th)) lens(th, { behind: true, scale: 0.5 });
    };
    new MutationObserver((records) => {
      for (const r of records) {
        for (const n of r.addedNodes) if (n.nodeType === 1) scan(n);
        for (const n of r.removedNodes) {
          if (n.nodeType !== 1) continue;
          lenses.get(n)?.();
          for (const th of n.querySelectorAll?.(".th") ?? [])
            lenses.get(th)?.();
        }
      }
    }).observe(root, { childList: true, subtree: true });
    scan(root);
  }
  const PRESS = ".rnd, .btn, button.ln, .md";

  window.SkyGlass = {
    spring,
    busy,
    lens,
    edge,
    light,
    press,
    morph,
    shake,
    controls,
    bend,
  };
})();
