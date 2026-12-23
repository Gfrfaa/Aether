// Liquid glass for the open bar on Windows (DESIGN.md, Liquid glass; DECISIONS
// D40). One canvas behind the words draws the bar and its card from a picture of
// the strip of screen behind them. app/behind.js decides when there is one. It
// comes in on "behind", goes to the graphics card and stays inside this
// function: nothing here can send it, turn it into a file or a stream, or hand it
// to the rest of the page, which does send the pictures it takes for an AI.
//
// Without a picture behind.css draws a solid look. That is also what is left
// after a no, an error or a restart of the graphics driver.
//
// The bend at the edge and the split of colours in seven looks come from glisse
// (https://github.com/0kzh/glisse, MIT, Copyright (c) 2026 Kelvin Zhang; licence
// in THIRD-PARTY-NOTICES.md).
(() => {
  /* ---------- the glass itself */
  // In CSS px. edge: how wide the bent edge is. clear: from here inward it no
  // longer bends. soften: how much the middle is softened, which only the card
  // needs, because its words lie on top of whole lines of text.
  const LENS = {
    bar: { edge: 12.6, clear: 12.5, soften: 0 },
    card: { edge: 24, clear: 14.5, soften: 2.4 },
  };

  const VERTEX = `#version 300 es
in vec2 corner; uniform vec4 box; uniform vec2 view; out vec2 at;
void main() {
  at = box.xy + corner * box.zw;
  gl_Position = vec4(at.x / view.x * 2. - 1., 1. - at.y / view.y * 2., 0, 1);
}`;
  const FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; out vec4 colour;
uniform sampler2D picture;
uniform vec4 box;                     // left, top, width, height
uniform vec4 shown;                   // the same for the picture
uniform float radius, density, press; // press: how much a press magnifies
uniform float light;                  // 0 dark glass, 1 light glass
uniform float plain;                  // 1 over one flat colour, 0 over a picture
uniform float edge, clear, soften;

const vec3 EYE = vec3(.2126, .7152, .0722);
const vec3 INK = vec3(.79, .92, 2.41); // a cool violet grey of luminance 1
const vec2 LAMP = vec2(-.62, -.78);    // the light comes from the upper left
const float ENDS = 10.5;               // px in: no light of the edge from here on

// The picture is BGRX. Level 1 is its copy at half the size, and so on. Its last
// pixels go on where it ends: the window can have grown since it was taken.
vec3 look(vec2 p, float level) {
  return textureLod(picture, clamp((p - shown.xy) / shown.zw, .001, .999), level).bgr;
}
// 13 looks at a smaller copy: as smooth as a blur, without extra passes.
vec3 soft(vec2 p, float size) {
  float level = log2(max(size * density * 1.15, 1.));
  vec3 sum = look(p, level) * 2.; float all = 2.;
  for (int i = 0; i < 12; i++) {
    float turn = float(i) * 2.39996, far = sqrt((float(i) + .5) / 12.), share = exp(-1.6 * far * far);
    sum += look(p + vec2(cos(turn), sin(turn)) * far * size * 2., level) * share; all += share;
  }
  return sum / all;
}

// How far inward the light comes from, d px in from the outline: the slope of a
// round edge. It never folds back, so letters stay upright.
float bend(float d, float wide) {
  float x = clamp(d / wide, 0., 1.);
  return wide * (1. - sqrt((2. - x) * x));
}

// The luminance words can live on. Dark glass never passes .13, light glass
// never falls below .36, and half way both meet at .18, where white and black
// words both read. What already fits hardly moves.
float limit(float y) {
  float dark = y * .13 / pow(y * y * y + .002197, 1. / 3.);
  float bright = min(pow(y * y * y + .046656, 1. / 3.), 1.);
  return light < .5 ? mix(dark, .18, light * 2.) : mix(.18, bright, light * 2. - 1.);
}
vec3 relit(vec3 c, float y, float to) {
  if (to > y) return c + (1. - c) * (to - y) / max(1. - y, 1e-4);
  // Yellow and cream turn olive when they are only made darker. Thick glass
  // turns them amber: less green, and a little ink. The luminance stays exact.
  float yellow = clamp((min(c.r, c.g) - c.b) / max(max(c.r, c.g), 1e-4) * 1.6, 0., 1.);
  float drop = yellow * smoothstep(0., .7, 1. - to / max(y, 1e-4));
  c *= mix(vec3(1), vec3(1.22, .80, 1.05), drop);
  c /= max(dot(c, EYE), 1e-4);
  return mix(c, INK, .15 * drop) * to;
}
vec3 encode(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(1e-5)), vec3(1. / 2.4)) - .055, step(.0031308, c));
}

void main() {
  vec2 reach = box.zw * .5, middle = box.xy + reach, p = at - middle, q = abs(p) - reach + radius;
  float inside = radius - length(max(q, 0.)) - min(max(q.x, q.y), 0.); // px in from the outline
  float cover = clamp(inside * density + .5, 0., 1.);
  if (cover <= 0.) discard;
  float d = max(inside, 0.);
  vec2 outward = (q.x > 0. && q.y > 0. ? normalize(q) : q.x > q.y ? vec2(1, 0) : vec2(0, 1)) * sign(p + 1e-4);

  // 1. The lens. deep is 0 at the outline and 1 where the words are.
  float wide = min(edge, reach.y * .86), shift = bend(d, wide), deep = smoothstep(clear * .28, clear, d);
  vec2 from = middle + p / press;
  // Seven looks along the bend: red comes from furthest in, blue from least far.
  vec3 bent = vec3(0), shares = vec3(0);
  float level = clamp(log2(max(shift * .085 * density / 3., 1.)), 0., 2.);
  for (int i = 0; i < 7; i++) {
    float t = 1. - float(i) / 3.;
    vec3 share = vec3(max(t, 0.), 1. - abs(t) * .67, max(-t, 0.));
    bent += look(from - outward * shift * (1. + .085 * t), level) * share; shares += share;
  }
  vec2 to = from - outward * shift * (1. - smoothstep(wide * .75, wide, d));
  vec3 body = soften > 0. ? soft(to, soften * (.25 + .75 * deep)) : look(to, 0.);
  vec3 around = soft(to, 14.);
  vec3 c = mix(bent / shares, body, smoothstep(.06, .9, deep));

  // 2. Over one flat colour there is nothing to bend, so there the glass shows
  // light of its own (also in 6). Here it falls across the round body, from the
  // upper left. The limit comes after it. White can't get lighter: not there.
  vec2 part = p / reach;
  float falls = plain * (1. - light) * .05 * exp(-max(d - 6., 0.) / 14.) * smoothstep(.5, -1., part.y) * (.75 - .25 * part.x);
  c += (1. - c) * falls; around += (1. - around) * falls;

  // 3. Colour stays alive, then the luminance is held where the words are.
  c = mix(vec3(dot(c, EYE)), c, 1. + mix(.12, .3, light) * deep);
  c = clamp(c * (1. - .1 * p.y / reach.y * deep), 0., 1.);
  // Letters behind the words sink into their surroundings: towards the darker
  // of the two in dark glass, the lighter one in light glass. Not at the bead.
  float words = smoothstep(34., 50., at.x - box.x) * deep;
  c = mix(c, around, .4 * words);
  float y = dot(c, EYE), near = dot(around, EYE);
  float calm = mix(y, mix(min(y, near), max(y, near), smoothstep(.3, .7, light)), .72 * words);
  // The bend may show at full contrast near the rim, where no words are. While
  // the glass turns there is no room to spare, so the limit reaches further out.
  float turning = smoothstep(0., .5, 1. - abs(light * 2. - 1.)) * smoothstep(3., 9., d);
  c = mix(c, relit(c, y, limit(calm)), mix(.25, 1., max(deep, turning)));

  // 4. Depth: the wall of the glass, in shade away from the lamp.
  float facing = dot(outward, LAMP);
  c *= 1. - exp(-d / 3.6) * (1. - deep) * (.13 - .11 * facing) * mix(vec3(1.3), vec3(1., .96, .8), light);

  // 5. Rim light: brightest upper left, leaving again at the lower right.
  float side = facing > 0. ? 1. : -1.;
  float along = smoothstep(-.95, .95, side * dot(p / reach, vec2(-.86, -.5)));
  float lit = pow(abs(facing), 1.4) * along * (facing > 0. ? 1. : .78);
  float line = exp(-pow((d - 1.55) / .75, 2.)), glow = exp(-d / 3.4) * (1. - smoothstep(5., 9., d));
  vec3 rim = encode(around); rim = mix(vec3(1), rim / max(max(rim.r, max(rim.g, rim.b)), .05), .16);
  c = mix(encode(c), rim, clamp(line * (.12 + 1.03 * lit) + glow * lit * mix(.36, .5, light), 0., 1.));

  // 6. The light that thick glass catches in its edge: a bevel towards the lamp,
  // and light that gathers along the far inner edge. All of it ends at ENDS,
  // before the words begin, because the limit doesn't hold it.
  float caught = plain * (1. - smoothstep(ENDS - 4.5, ENDS, d));
  if (caught > 0.) {
    float corner = 2. * abs(outward.x * outward.y), uneven = .84 + .16 * sin(p.x * .037 + 1.3) * cos(p.x * .013);
    float bevel = smoothstep(1., 2.4, d) * (1. - smoothstep(2.4, 9., d)) * smoothstep(-.1, .9, facing);
    bevel *= mix(1., .5, smoothstep(-.5, .9, part.x)) * uneven;
    // Red gathers nearest to the outline, blue furthest in, most in the corners.
    vec3 far = d + vec3(.6, 0., -.6) * mix(.35, 1.2, corner) + .7 * corner;
    vec3 gathered = smoothstep(vec3(2.4), vec3(4.4), far) * exp(-max(far - 4.4, 0.) / 2.1);
    gathered *= smoothstep(-.15, .75, -facing) * mix(.5, 1., smoothstep(-.7, .5, part.x)) * uneven;
    // The bead lends its violet to the edge beside it. The card has no bead.
    float bead = soften > 0. ? 0. : exp(-(p.x + reach.x) / 60.);
    vec3 tint = mix(vec3(.96, .97, 1.), vec3(.72, .62, 1.), bead);
    // In light glass the edge is shade first, or its light would not show.
    float wall = smoothstep(.8, 2., d) * (1. - smoothstep(2.5, 9.5, d));
    c *= 1. - caught * light * wall * vec3(.23, .22, .15) * (.75 - .25 * facing);
    c += (1. - c) * caught * clamp((bevel * .62 * (1. - light) + gathered) * tint, 0., 1.);
  }

  // 7. The dark outer edge comes last, so no light can open it: it holds the
  // shape on white and on black without a shadow.
  c = mix(c, mix(vec3(.02, .02, .05), vec3(.10, .09, .16), light), (1. - smoothstep(.35, 1.25, d)) * mix(.62, .52, light));
  c += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .5) / 255.; // no bands
  colour = vec4(clamp(c, 0., 1.) * cover, cover);
}`;

  /* ---------- light or dark glass */
  const linear = Float32Array.from({ length: 256 }, (_, i) => {
    const c = i / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  function sample({ data, width, height }, use) {
    let n = 0;
    for (let y = 2; y < height; y += 4)
      for (let x = 2; x < width; x += 4, n++) {
        const i = (y * width + x) * 4;
        use(data[i], data[i + 1], data[i + 2]);
      }
    return n;
  }
  // Mean brightness as the eye sees it, 0 to 1, from every 16th pixel.
  function brightness(strip) {
    let sum = 0;
    const n = sample(strip, (b, g, r) => {
      sum += 0.0722 * linear[b] + 0.7152 * linear[g] + 0.2126 * linear[r];
    });
    const Y = sum / Math.max(1, n);
    return Y > 0.008856 ? 1.16 * Math.cbrt(Y) - 0.16 : 9.033 * Y;
  }

  // How much of the picture is one flat colour: 0 up to three quarters of it, 1
  // for nearly all. The commonest colour, in steps of 16, and what is within 8
  // of its mean. A smooth wallpaper has many colours, a page has its letters.
  function flatness(strip) {
    const counts = new Uint32Array(4096);
    const kind = (b, g, r) => (b >> 4) | (g & 240) | ((r & 240) << 4);
    const n = sample(strip, (b, g, r) => counts[kind(b, g, r)]++);
    const most = counts.indexOf(Math.max(...counts));
    const mean = [0, 0, 0];
    sample(strip, (b, g, r) => {
      if (kind(b, g, r) !== most) return;
      mean[0] += b / counts[most];
      mean[1] += g / counts[most];
      mean[2] += r / counts[most];
    });
    let near = 0;
    sample(strip, (b, g, r) => {
      const off = Math.max(
        Math.abs(b - mean[0]),
        Math.abs(g - mean[1]),
        Math.abs(r - mean[2]),
      );
      if (off <= 8) near++;
    });
    const t = Math.min(1, Math.max(0, (near / Math.max(1, n) - 0.75) / 0.2));
    return t * t * (3 - 2 * t);
  }

  // Calm on purpose: a slow average, two limits and a wait. Each change soon
  // after another waits twice as long, so a video can't make the glass blink.
  // Another app or page is a cut from one still brightness to another, and the
  // glass follows that at once, every time.
  // Contrast doesn't depend on any of this: limit() holds it in every state.
  const START = 0.61; // the first picture decides at once
  const UP = 0.66; // dark glass turns light above this
  const DOWN = 0.56; // light glass turns dark below this
  const AVERAGE = 220; // ms, as all below
  const WAIT = 240;
  const WAIT_READING = 450; // while an answer is open
  const LONGEST = 3200;
  const CALM = 6000; // this long without a wish to change and the wait is short again
  const TURN = 260;
  const STILL = 0.02; // brightness that changes less than this stands still
  const JUMP = 0.4; // a cut is at least this much
  const RESTED = 600; // how long it stood still before a cut
  const HOLDS = 100; // and how long after it
  const FADE = 400; // how long the way between may take: windows fade in
  const FIRST = 150; // how long a bar that opens waits for its first picture
  class Mood {
    mix = null; // 0 dark glass, 1 light glass
    wait = 0;
    plain = 0; // `flat`, but slowly: a page that scrolls can't make it flicker
    // Call it with every picture, and every frame until `settled`.
    feed(level, now, { reading = false, still = false, flat = 0 } = {}) {
      if (this.mix === null) {
        this.light = level > START;
        this.mix = this.light ? 1 : 0;
        this.average = this.level = level;
        this.now = this.wished = this.stood = now;
        this.at = level;
        this.flat = this.plain = flat;
        this.since = this.rest = null;
        return this.mix;
      }
      const passed = Math.max(0, now - this.now);
      this.now += passed;
      // What was on screen until now is what the last picture showed.
      const share = 1 - Math.exp(-passed / AVERAGE);
      this.average += (this.level - this.average) * share;
      this.level = level;
      this.plain += (this.flat - this.plain) * share;
      this.flat = flat;
      if (still || Math.abs(flat - this.plain) < 0.02) this.plain = flat;
      // `at` is where it stands since `stood`, `rest` where it last stood long.
      if (Math.abs(level - this.at) > STILL) {
        if (now - this.stood >= RESTED) this.rest = { at: this.at, until: now };
        this.at = level;
        this.stood = now;
      }
      if (now - this.wished > CALM) this.wait = 0;
      if (
        this.wants(level) !== this.light &&
        now - this.stood >= HOLDS &&
        this.stood - this.rest?.until <= FADE &&
        Math.abs(level - this.rest.at) >= JUMP
      ) {
        this.light = !this.light;
        this.average = level;
        this.since = null;
      } else if (this.wants(this.average) === this.light) this.since = null;
      else {
        this.wished = now;
        this.since ??= now;
        const wait = Math.max(this.wait, reading ? WAIT_READING : WAIT);
        if (now - this.since >= wait) {
          this.light = !this.light;
          this.since = null;
          this.wait = Math.min(LONGEST, wait * 2);
        }
      }
      const step = still ? 1 : passed / TURN;
      this.mix = this.light
        ? Math.min(1, this.mix + step)
        : Math.max(0, this.mix - step);
      return this.mix;
    }
    wants(level) {
      return this.light ? level > DOWN : level > UP;
    }
    get settled() {
      return (
        this.mix === (this.light ? 1 : 0) &&
        this.plain === this.flat &&
        this.wants(this.level) === this.light &&
        this.wants(this.average) === this.light
      );
    }
  }

  /* ---------- the graphics card */
  // Calls ready(paint) once the first real picture will be cheap. The shader is
  // made beside the page, so the orb stays quick. If it can't be made, ready is
  // never called and the bar stays solid.
  function painter(gl, ready) {
    const beside = gl.getExtension("KHR_parallel_shader_compile");
    const program = gl.createProgram();
    for (const [type, source] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    const when = (done, next) => {
      if (gl.isContextLost()) return;
      if (done()) next();
      else setTimeout(when, 16, done, next);
    };
    when(
      () =>
        !beside ||
        gl.getProgramParameter(program, beside.COMPLETION_STATUS_KHR),
      () => {
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
        const paint = brush(gl, program);
        // A small black picture through everything: drivers finish their work
        // on the shader and the smaller copies only when they are first used.
        const [w, h] = [64, 64];
        paint.load({ data: new Uint8Array(w * h * 4), width: w, height: h });
        const piece = { x: 0, y: 0, w, h, r: 20, press: 1, lens: "bar" };
        paint.draw([piece], 0, 0, 1, 1);
        paint.forget();
        const drawn = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        when(
          () => gl.getSyncParameter(drawn, gl.SYNC_STATUS) === gl.SIGNALED,
          () => {
            gl.deleteSync(drawn);
            ready(paint);
          },
        );
      },
    );
  }
  function brush(gl, program) {
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
      gl.STATIC_DRAW,
    );
    const corner = gl.getAttribLocation(program, "corner");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const places = {};
    const set = (name, ...values) =>
      gl[`uniform${values.length}f`](
        (places[name] ??= gl.getUniformLocation(program, name)),
        ...values,
      );
    const eraser = gl.createFramebuffer();
    let kept = null; // the picture on the graphics card, and its smaller copies
    function erase() {
      if (!kept) return;
      const { texture, levels } = kept;
      kept = null;
      try {
        // Black first: deleting only gives the memory back, as it is.
        gl.bindFramebuffer(gl.FRAMEBUFFER, eraser);
        for (let level = 0; level < levels; level++) {
          gl.framebufferTexture2D(
            gl.FRAMEBUFFER,
            gl.COLOR_ATTACHMENT0,
            gl.TEXTURE_2D,
            texture,
            level,
          );
          gl.clear(gl.COLOR_BUFFER_BIT);
        }
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteTexture(texture);
      }
    }
    function make(width, height) {
      const levels = 1 + Math.floor(Math.log2(Math.max(width, height)));
      kept = { width, height, levels, texture: gl.createTexture() };
      gl.bindTexture(gl.TEXTURE_2D, kept.texture);
      gl.texStorage2D(gl.TEXTURE_2D, levels, gl.SRGB8_ALPHA8, width, height);
      for (const [name, value] of [
        [gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ])
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      // Asking waits for the graphics card, so only when the size changes.
      if (gl.getError()) throw Error("no room for the picture");
    }
    return {
      forget() {
        erase();
        gl.clear(gl.COLOR_BUFFER_BIT);
      },
      load({ data, width, height }) {
        if (kept?.width !== width || kept.height !== height) {
          erase();
          make(width, height);
        }
        gl.texSubImage2D(
          gl.TEXTURE_2D,
          0,
          0,
          0,
          width,
          height,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          data,
        );
        gl.generateMipmap(gl.TEXTURE_2D);
      },
      // pieces: { x, y, w, h, r, press, lens }, in CSS px. left: where the
      // picture begins
      draw(pieces, left, light, density, plain) {
        if (gl.isContextLost()) throw Error("the graphics card is gone");
        const { width, height } = gl.canvas;
        gl.viewport(0, 0, width, height);
        gl.clear(gl.COLOR_BUFFER_BIT);
        set("view", width / density, height / density);
        set("shown", left, 0, kept.width / density, kept.height / density);
        set("density", density);
        set("light", light);
        set("plain", plain);
        for (const { x, y, w, h, r, press, lens } of pieces) {
          set("box", x, y, w, h);
          set("radius", r);
          set("press", press);
          for (const name in LENS[lens]) set(name, LENS[lens][name]);
          gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        }
      },
    };
  }

  /* ---------- the page */
  function page() {
    const command =
      /Win/.test(navigator.platform) && document.getElementById("command");
    if (!command) return;
    const [bar, card, sheet, settings] = [
      "bar",
      "card",
      "sheet",
      "settings",
    ].map((id) => document.getElementById(id));
    bar.classList.add("glass-look");
    card.dataset.lens = "card";
    const canvas = document.createElement("canvas");
    canvas.className = "glass-picture";
    canvas.setAttribute("aria-hidden", "true");
    canvas.width = canvas.height = 1;
    canvas.hidden = true;
    bar.prepend(canvas);
    const still = matchMedia("(prefers-reduced-motion: reduce)");
    const plain = matchMedia(
      "(prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active)",
    );
    // Drawn by the processor it would cost more than it is worth: solid then.
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      depth: false,
      failIfMajorPerformanceCaveat: true,
      powerPreference: "low-power",
    });
    let paint = null; // null: not ready, or the graphics card went away
    let picture = null; // the size of the one on the graphics card
    let level = 0; // how bright it is
    let flat = 0; // how much of it is one colour
    let mood = new Mood();
    let frame = 0;
    let extra = 0; // drawings still to come after a new size
    let before = ""; // what kept the bar without a picture: "orb", "question"
    let opened = 0; // a timer: the bar has just opened and waits for its first

    // Solid, light or dark as it was.
    function solid() {
      cancelAnimationFrame(frame);
      frame = extra = 0;
      canvas.hidden = true;
      for (const el of [command, card]) el.removeAttribute("data-live");
      command.removeAttribute("data-waits");
      bar.removeAttribute("data-turning");
    }
    // Nothing of the picture is left, on the page or on the graphics card. The
    // page first, so that it is solid whatever the graphics card answers.
    function forget() {
      solid();
      canvas.width = canvas.height = 1;
      clearTimeout(opened);
      opened = 0;
      picture = null;
      mood = new Mood();
      try {
        paint?.forget();
      } catch {
        // The texture is given back, if not painted black.
      }
    }
    function show(now = performance.now()) {
      try {
        draw(now);
      } catch {
        forget();
      }
    }
    // Until the first picture of a bar that just opened. behind.css says how.
    function without() {
      solid();
      command.toggleAttribute("data-waits", opened && settings.hidden);
    }
    function draw(now) {
      cancelAnimationFrame(frame);
      frame = 0;
      const rests = bar.classList.contains("orb");
      command.dataset.lens = rests ? "orb" : "bar";
      // Questions are solid (GLASS-4), and a picture from before one is old when
      // it closes.
      const was = before;
      before = rests
        ? "orb"
        : sheet.dataset.kind === "readback"
          ? "question"
          : "";
      if (before) return forget();
      if (was === "question") again();
      // The last tone can be the wrong one here. So the bar opens as the clear
      // shell it was, without words, until the first picture says which it is.
      if (was === "orb" && paint && !plain.matches)
        opened = setTimeout(() => {
          opened = 0;
          show();
        }, FIRST);
      // Settings is solid when it has to open in the bar, and dark, as drawn.
      if (!settings.hidden) bar.dataset.tone = "dark";
      if (!picture || !settings.hidden) return without();
      const density = devicePixelRatio;
      // The window has just grown or shrunk, and the picture is from before. It
      // does both round its middle.
      // shortcut: beside an edge of the screen it doesn't, so the glass is off
      // until the next picture, up to 16 px to a side. Send its place if seen.
      const wide = innerWidth * density;
      const left = Math.trunc((wide - picture.width) / 2) / density;
      const right = left + picture.width / density;
      const width = Math.max(picture.width, Math.ceil(wide));
      const height = Math.max(picture.height, Math.ceil(innerHeight * density));
      const resized = canvas.width !== width || canvas.height !== height;
      if (resized) {
        extra = 2;
        Object.assign(canvas, { width, height });
        canvas.style.width = width / density + "px";
        canvas.style.height = height / density + "px";
      }
      const pieces = [];
      let moving = false;
      for (const el of [command, card]) {
        const box = el.getBoundingClientRect();
        // The window ends where the bar does, so a press can't widen the glass:
        // what is in it grows (behind.css does the same with the words).
        const press = Number(el.style.getPropertyValue("--press")) || 1;
        const [w, h] = [box.width / press, box.height / press];
        const x = box.x + (box.width - w) / 2;
        const y = box.y + (box.height - h) / 2;
        // A card that just opened lies outside the last picture. It is solid
        // until the next one. One that grew by a line stays clear, and so does a
        // bar that swings or widens a little: the edge bends that much inward.
        const live =
          w > 0 &&
          x > left - LENS.bar.edge &&
          x + w < right + LENS.bar.edge &&
          (y + Math.min(h, LENS.card.edge)) * density <= picture.height;
        el.toggleAttribute("data-live", live);
        if (!live) continue;
        const r = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
        const { lens } = el.dataset;
        pieces.push({ x, y, w, h, r: Math.min(r, w / 2, h / 2), press, lens });
        moving ||= el.getAnimations().length > 0;
      }
      if (!pieces.length) return without();
      clearTimeout(opened);
      opened = 0;
      command.removeAttribute("data-waits");
      canvas.hidden = false;
      const mix = mood.feed(level, now, {
        reading: pieces.length > 1,
        still: still.matches,
        flat,
      });
      // The words change colour in the frame in which the glass passes half
      // way. data-turning also keeps the buttons from fading behind.
      const tone = mix < 0.5 ? "dark" : "light";
      const swap = bar.dataset.tone !== tone;
      bar.dataset.tone = tone;
      bar.toggleAttribute("data-turning", swap || (mix > 0 && mix < 1));
      // With reduced motion the level wave (bar.js) draws only when it changes.
      if (swap) wave.set(wave.target);
      // Exactly half way there is no margin left, so that moment is skipped.
      const light = mix < 0.5 ? mix * 0.92 : 1 - (1 - mix) * 0.92;
      paint.draw(pieces, left, light, density, mood.plain);
      // Chromium can lose what is drawn in the frame of a new size and in the
      // one after it, and the bar would have a hole until the next picture.
      if (extra || swap || moving || !mood.settled)
        frame = requestAnimationFrame((now) => {
          if (extra) extra--;
          show(now);
        });
    }

    const again = sky.on("behind", (strip) => {
      if (!strip) return forget();
      try {
        if (!paint || plain.matches) return;
        paint.load(strip);
        picture = { width: strip.width, height: strip.height };
        level = brightness(strip);
        flat = flatness(strip);
        show();
      } catch {
        forget();
      } finally {
        strip.data.fill(0);
      }
    });

    // `again` asks for the picture once more, also if the screen didn't change.
    const start = () =>
      painter(gl, (ready) => {
        paint = ready;
        again();
      });
    if (gl) start();
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault(); // or it never comes back
      paint = null;
      forget();
    });
    canvas.addEventListener("webglcontextrestored", start);
    plain.addEventListener("change", () =>
      plain.matches ? forget() : again(),
    );

    // The glass changes shape or place over the same picture.
    const sizes = new ResizeObserver(() => show());
    for (const el of [bar, command, card]) sizes.observe(el);
    addEventListener("resize", () => show());
    // glass.js moves the bar with these. It also writes where the pointer is,
    // which changes nothing here.
    const pose = () =>
      [bar.className, command.className, command.style.scale]
        .concat(command.style.getPropertyValue("--press"))
        .join();
    let last = pose();
    const moves = new MutationObserver(() => {
      if (last === (last = pose())) return;
      show();
    });
    for (const el of [bar, command])
      moves.observe(el, { attributeFilter: ["class", "style"] });
    const kinds = new MutationObserver(() => show());
    for (const el of [sheet, settings])
      kinds.observe(el, { attributeFilter: ["hidden", "data-kind"] });
    show();
  }

  if (typeof module === "undefined") page();
  else module.exports = { Mood, brightness, flatness, FRAGMENT };
})();
