// Real liquid glass: draws what is behind the open bar into its glass, on
// Windows (DESIGN.md, Liquid glass; DECISIONS D40). app/behind.js decides when
// there is a picture. It comes in on "behind" and stays inside this function:
// nothing here can send it, turn it into a file or a stream, or hand it to the
// rest of the page, which does send the pictures it takes for an AI.
(() => {
  const bar = document.getElementById("bar");
  const command =
    /Win/.test(navigator.platform) && document.getElementById("command");
  if (!command || !window.SkyGlass) return;
  const card = document.getElementById("card");
  const sheet = document.getElementById("sheet");
  const settings = document.getElementById("settings");
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  const token = (name) =>
    getComputedStyle(document.documentElement).getPropertyValue(name).trim();

  /* ---------- how dark the glass must be for the words on it */
  // Words sit on the blurred picture, so this averages patches of 8 with their
  // neighbours, which is less than the blur does. The brightest one must leave
  // white words 7 to 1: a luminance of 0.1. Darkest leaves room for the light
  // that crosses the glass.
  const darkest = 0.07;
  const least = 0.33;
  const most = 0.94;
  const shares = [0.2126, 0.7152, 0.0722];
  const linear = Array.from({ length: 256 }, (_, i) => {
    const c = i / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  const tint = [1, 3, 5].map((at) =>
    parseInt(token("--color-glass-tint").slice(at, at + 2), 16),
  );
  const saturate = parseFloat(token("--glass-behind-saturate"));
  function tintFor(data, w, h) {
    const across = Math.ceil(w / 8);
    const down = Math.ceil(h / 8);
    const sums = new Float64Array(across * down * 4);
    // No words within 8 of the edge.
    for (let y = 8; y < h - 8; y++)
      for (let x = 8; x < w - 8; x++) {
        const i = (y * w + x) * 4;
        const at = ((y >> 3) * across + (x >> 3)) * 4;
        sums[at] += data[i];
        sums[at + 1] += data[i + 1];
        sums[at + 2] += data[i + 2];
        sums[at + 3]++;
      }
    let alpha = least;
    for (let y = 0; y < down; y++)
      for (let x = 0; x < across; x++) {
        if (!sums[(y * across + x) * 4 + 3]) continue;
        const near = [0, 0, 0, 0];
        for (let v = Math.max(0, y - 1); v <= Math.min(down - 1, y + 1); v++)
          for (
            let u = Math.max(0, x - 1);
            u <= Math.min(across - 1, x + 1);
            u++
          )
            for (let k = 0; k < 4; k++)
              near[k] += sums[(v * across + u) * 4 + k];
        const n = near.pop();
        // The same colour boost as the filter in behind.css.
        const grey = (0.213 * near[0] + 0.715 * near[1] + 0.072 * near[2]) / n;
        const colour = near.map((v) =>
          Math.max(0, Math.min(255, grey + (v / n - grey) * saturate)),
        );
        const light = () =>
          shares.reduce(
            (sum, share, k) =>
              sum +
              share *
                linear[Math.round(tint[k] * alpha + colour[k] * (1 - alpha))],
            0,
          );
        while (alpha < most && light() > darkest) alpha += 0.01;
      }
    return Math.min(most, alpha);
  }

  /* ---------- the edge of one shape */
  const number = (name) => parseFloat(token(name));
  const bezel = number("--glass-behind-bezel");
  const curvature = number("--glass-curvature");
  // Less than on controls, and inwards: more turns letters upside down. Red
  // bends furthest, blue least.
  const pull = number("--glass-refraction") * -0.45 * 0.5;
  const spread = number("--glass-chroma") * 0.2;
  const bends = [1 + spread, 1, 1 - spread].map((k) => k * pull);
  const band = 13; // no bend further in than this
  const ease = (from, to, x) => {
    const t = Math.max(0, Math.min(1, (x - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  // For a shape of w by h pixels, five numbers for each pixel that bends: its
  // place, the places its red, green and blue come from, and how much of it
  // covers the blur.
  function edgeOf(w, h, radius) {
    const scale = devicePixelRatio;
    const [halfW, halfH] = [w / scale / 2, h / scale / 2];
    const shorter = Math.min(halfW, halfH);
    const r = Math.min(radius, shorter);
    const depth = Math.min(bezel, shorter * 0.6);
    const inset = Math.ceil(Math.max(band, r) * scale);
    const bent = [];
    for (let row = 0; row < h; row++) {
      const middle = row >= inset && row < h - inset;
      for (let col = 0; col < w; col++) {
        if (middle && col === inset) col = Math.max(col, w - inset);
        const x = (col + 0.5) / scale - halfW;
        const y = (row + 0.5) / scale - halfH;
        const inside = -SkyGlass.edge(x, y, halfW, halfH, r, 2).d;
        if (inside >= band) continue;
        const { d, nx, ny } = SkyGlass.edge(x, y, halfW, halfH, r, curvature);
        const far =
          d < 0 && -d < depth
            ? (SkyGlass.bend(-d / depth) * scale) / (Math.hypot(nx, ny) || 1)
            : 0;
        bent.push(row * w + col);
        for (const k of bends) {
          const u = Math.round(col + nx * far * k);
          const v = Math.round(row + ny * far * k);
          bent.push(
            Math.max(0, Math.min(h - 1, v)) * w +
              Math.max(0, Math.min(w - 1, u)),
          );
        }
        bent.push(255 * (1 - ease(6, band, inside)));
      }
    }
    return Int32Array.from(bent);
  }

  /* ---------- the layers of one piece of glass */
  const held = 1000;
  function make(el) {
    const piece = (tag, name) => {
      const node = document.createElement(tag);
      node.className = name;
      return node;
    };
    const seen = piece("canvas", "seen");
    // Never on the page: what goes through a filter into `seen`.
    const work = document.createElement("canvas");
    const [onto, from] = [seen, work].map((node) => node.getContext("2d"));
    const box = piece("i", "behind");
    box.append(
      seen,
      ...["tint", "tint core", "lift"].map((name) => piece("i", name)),
    );
    box.setAttribute("aria-hidden", "true");
    el.prepend(box);
    let part, rim, bent, blur, easing, alpha;
    // Darker comes at once. Lighter waits until nothing has needed the dark for
    // a second, so a blinking cursor or a page that scrolls doesn't make the
    // glass pulse. Then it eases in steps over about 200 ms.
    let wanted, need;
    const show = (next) => {
      alpha = next;
      box.style.setProperty("--tint", alpha.toFixed(2));
    };
    const lighten = () => {
      show(still.matches ? need : Math.max(need, alpha - 0.1));
      if (alpha > need) return (easing = setTimeout(lighten, 33));
      easing = null;
      darken(wanted);
    };
    const darken = (next) => {
      wanted = next;
      if (next < alpha) {
        need = easing ? Math.max(need, next) : next;
        easing ??= setTimeout(lighten, held);
        return;
      }
      clearTimeout(easing);
      easing = null;
      show(next);
    };
    // The blur and the bend are drawn into the canvas, once for each picture. As
    // CSS filters they would be worked out again whenever anything in the bar
    // moves.
    const lay = (image, soft) => {
      from.putImageData(image, 0, 0);
      onto.filter = `blur(${soft * devicePixelRatio}px) saturate(${saturate})`;
      onto.drawImage(work, 0, 0);
    };
    return {
      // Draws the part of the strip that starts at x, y. BGRX in, RGBA out.
      paint(strip, x, y, w, h) {
        if (part?.width !== w || part.height !== h) {
          part?.data.fill(0);
          rim?.data.fill(0);
          part = new ImageData(w, h);
          rim = new ImageData(w, h);
          for (const canvas of [seen, work])
            Object.assign(canvas, { width: w, height: h });
          const style = getComputedStyle(box);
          blur = parseFloat(style.getPropertyValue("--blur"));
          bent = edgeOf(w, h, parseFloat(style.borderTopLeftRadius) || 0);
        }
        const { data } = strip;
        const pixels = new Uint32Array(
          data.buffer,
          data.byteOffset,
          data.length / 4,
        );
        const to = new Uint32Array(part.data.buffer);
        for (let row = 0, i = 0; row < h; row++)
          for (let col = 0; col < w; col++, i++) {
            const p =
              pixels[
                Math.min(strip.height - 1, y + row) * strip.width +
                  Math.min(strip.width - 1, x + col)
              ];
            to[i] =
              0xff000000 |
              (p & 0xff00) |
              ((p & 0xff) << 16) |
              ((p >> 16) & 0xff);
          }
        const out = new Uint32Array(rim.data.buffer);
        for (let i = 0; i < bent.length; i += 5)
          out[bent[i]] =
            (bent[i + 4] << 24) |
            (to[bent[i + 3]] & 0xff0000) |
            (to[bent[i + 2]] & 0xff00) |
            (to[bent[i + 1]] & 0xff);
        darken(tintFor(part.data, w, h));
        onto.clearRect(0, 0, w, h);
        lay(part, blur);
        lay(rim, 0.5);
        el.classList.add("real");
      },
      remove() {
        clearTimeout(easing);
        part?.data.fill(0);
        rim?.data.fill(0);
        for (const canvas of [seen, work]) canvas.width = canvas.height = 0;
        box.remove();
        el.classList.remove("real");
      },
    };
  }

  /* ---------- the last picture, and the glass it is drawn into */
  let strip = null;
  const drawn = new Map();
  // Only the open bar and its card. The orb and Settings stay as they are, and
  // so does the question about what was heard (VOICE-17).
  const shows = (el) =>
    strip &&
    !bar.classList.contains("orb") &&
    el.offsetWidth > 0 &&
    (el !== card || (settings.hidden && sheet.dataset.kind !== "readback"));
  function draw() {
    try {
      paint();
    } catch {
      strip?.data.fill(0);
      strip = null;
      for (const piece of drawn.values()) piece.remove();
      drawn.clear();
    }
  }
  function paint() {
    // A strip of another size than the window belongs to the last one.
    const fits =
      strip &&
      Math.abs(strip.width - innerWidth * devicePixelRatio) < 2 &&
      Math.abs(strip.height - innerHeight * devicePixelRatio) < 2;
    for (const el of [command, card]) {
      if (!shows(el)) {
        drawn.get(el)?.remove();
        drawn.delete(el);
        continue;
      }
      if (!fits) continue;
      // Its middle, because a press or a change of shape scales it for a moment.
      const { left, top, width, height } = el.getBoundingClientRect();
      const [w, h] = [el.offsetWidth, el.offsetHeight].map((n) =>
        Math.round(n * devicePixelRatio),
      );
      const x = Math.round((left + width / 2) * devicePixelRatio - w / 2);
      const y = Math.round((top + height / 2) * devicePixelRatio - h / 2);
      // A card that just opened is outside the strip until the next one.
      if (x + w > strip.width + 2 || y + h > strip.height + 2) continue;
      if (!drawn.has(el)) drawn.set(el, make(el));
      drawn.get(el).paint(strip, Math.max(0, x), Math.max(0, y), w, h);
    }
  }
  sky.on("behind", (picture) => {
    strip?.data.fill(0);
    strip = picture;
    draw();
  });
  // The glass changes shape over the same picture.
  const shape = new ResizeObserver(draw);
  shape.observe(command);
  shape.observe(card);
  addEventListener("resize", draw);
  const kind = new MutationObserver(draw);
  for (const node of [sheet, settings])
    kind.observe(node, { attributeFilter: ["hidden", "data-kind"] });
})();
