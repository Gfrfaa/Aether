// The meeting window (app/meeting-host.js, PRODUCT.md MEET-1 to MEET-16). It draws
// what main sends, always as text, says what the person pressed, and opens the
// sound of the call and the microphone while main says so. The sound goes to main
// in blocks of 20 ms and is kept nowhere here.
(() => {
  const $ = (id) => document.getElementById(id);
  const main = window.meeting;
  document.documentElement.classList.add("win");
  const strip = $("strip");
  const card = $("card");
  const text = (value) => (typeof value === "string" ? value : "");
  // Only the person's own press counts, never a made-up event.
  const press = (name, value) => (event) => {
    if (event?.isTrusted === true && !event.button) main.act(name, value?.());
  };
  const more = {
    no: '<circle cx="12" cy="12" r="8.500"/><path d="m6.200 6.200 11.600 11.600"/>',
    ear: '<path d="M7 9.500a5 5 0 1 1 10 0c0 3.500-3.500 4.300-3.500 7.500a2.700 2.700 0 0 1-5 1.300"/><path d="M9.800 9.700a2.200 2.200 0 1 1 4.200 1"/>',
  };
  const glyph = (name) => (more[name] ? icon(more[name]) : draw(name));

  // ---- the strip
  $("stop").append(draw("stop"));
  // As the button goes down, and the sound ends here before main even knows. The
  // second one is for a screen reader.
  $("stop").onpointerdown = $("stop").onclick = (event) => {
    if (event?.isTrusted !== true || event.button) return;
    listen(false);
    main.act("stop");
  };
  $("ask").onclick = press("ask");
  // The word brings the last answer back when there is one.
  $("say").onclick = press("last");
  const bars = [...$("level").children];
  const shape = [34, 72, 100, 58, 86, 40];
  main.on("level", (said) => {
    $("time").textContent = text(said?.time);
    const level = Math.min(1, Math.max(0, Number(said?.level) || 0));
    // Still shapes, four times a second: nothing travels beside the camera.
    for (const [at, bar] of bars.entries())
      bar.style.height = Math.max(12, shape[at] * level) + "%";
  });
  // One sentence after another, for a screen reader.
  const sentences = (list) =>
    list
      .map(text)
      .filter(Boolean)
      .map((each) => (/[.?!…]$/.test(each) ? each : each + "."))
      .join(" ");
  // Returns what is new for a screen reader: that it listens, once, then Thinking
  // and what is wrong.
  let state = null;
  function drawStrip(said) {
    strip.hidden = !said;
    if (!said) return void (state = null);
    const warn = text(said.warn);
    const old = state;
    state = { warn, words: warn || text(said.say) };
    state.rest = old ? old.rest : state.words;
    const back = text(said.last);
    strip.setAttribute("aria-label", document.title);
    strip.classList.toggle("warned", !!warn);
    $("sign").replaceChildren(draw(warn ? "warning" : "mic"));
    $("say").textContent = state.words;
    $("say").disabled = !back;
    $("say").title = back;
    $("say").setAttribute("aria-label", sentences([state.words, back]));
    $("level").hidden = !!warn;
    $("ask").textContent = text(said.ask);
    $("ask").hidden = !text(said.ask);
    $("stop").setAttribute("aria-label", text(said.stop));
    $("stop").title = text(said.stop);
    if (old?.words === state.words) return "";
    return old && !old.warn && state.words === state.rest ? "" : state.words;
  }

  // ---- the card
  const labels = (list) =>
    (Array.isArray(list) ? list : []).filter(
      (each) => Array.isArray(each) && each.every((one) => text(one) === one),
    );
  // Returns its words for a screen reader.
  function build(said) {
    const heading = text(said.title);
    const cross =
      said.closes === true &&
      round("", "Close", "close", press("close"), { title: null });
    const top = text(said.quote);
    const parts = [
      (heading || top || cross) &&
        h(
          ".top",
          null,
          heading
            ? h("b.sh", null, heading)
            : h("span.quote", { dir: "auto" }, top && "“" + top + "”"),
          cross,
        ),
    ];
    if (heading && top) parts.push(h("span.quote", { dir: "auto" }, top));
    let field, keeps;
    if (text(said.topic)) {
      field = h("input.find", {
        maxlength: 300,
        autocomplete: "off",
        spellcheck: "false",
        dir: "auto",
      });
      parts.push(h("label.topic", null, said.topic, field));
    }
    const points = labels(said.points);
    if (points.length)
      parts.push(
        h(
          "ul.points",
          null,
          ...points.map(([name, strong, words]) =>
            h(
              "li",
              null,
              glyph(name),
              h("span", null, strong && h("b", null, strong), " " + words),
            ),
          ),
        ),
      );
    if (said.notes) {
      const { title, on, off } = said.notes;
      keeps = toggles(text(title), text(off), false, (next) => {
        keeps.querySelector("small").textContent = text(next ? on : off);
      });
      parts.push(keeps);
    }
    if (text(said.say)) parts.push(h("p.say", { dir: "auto" }, said.say));
    const lines = Array.isArray(said.lines) ? said.lines.map(text) : [];
    if (lines.length)
      parts.push(
        h("ul", { dir: "auto" }, ...lines.map((line) => h("li", null, line))),
      );
    if (text(said.text)) parts.push(h("p.sp2", null, said.text));
    for (const each of Array.isArray(said.list) ? said.list : [])
      parts.push(
        h(
          ".old",
          { dir: "auto" },
          h("small", null, text(each.question)),
          text(each.text),
        ),
      );
    if (text(said.foot))
      parts.push(
        h(
          ".under",
          null,
          h("span", null, said.foot),
          ...["earlier", "newer"].map(
            (name) =>
              text(said[name]) &&
              h("button.link", { onclick: press(name) }, said[name]),
          ),
        ),
      );
    const value = () => ({
      topic: field?.value ?? "",
      notes: keeps?.getAttribute("aria-checked") === "true",
    });
    const buttons = labels(said.buttons);
    // The last of two is the one primary action.
    const foot = buttons.map(([name, label], at) =>
      btn(
        at && at === buttons.length - 1 ? "pri" : "sec",
        label,
        press(name, name === "start" ? value : undefined),
      ),
    );
    card.replaceChildren(
      h(".body", null, ...parts),
      ...(foot.length ? [h(".two", null, ...foot)] : []),
    );
    card.setAttribute("aria-label", heading || document.title);
    // Not away from another button of the window during a meeting.
    const free = strip.hidden || document.activeElement === document.body;
    if (document.hasFocus() && free) first();
    return sentences([
      heading,
      said.say,
      ...lines,
      ...points.map(([, strong, words]) => (strong + " " + words).trim()),
      said.text,
    ]);
  }
  // Where the keyboard starts. During a meeting that is never what ends it.
  function first() {
    const calm = [card.querySelector(".pri"), $("ask"), $("say"), $("stop")];
    const at = strip.hidden
      ? (card.querySelector("input") ?? card.querySelector("button"))
      : calm.find((each) => each && !each.hidden && !each.disabled);
    at?.focus();
  }
  window.addEventListener("focus", () => {
    if (document.activeElement === document.body) first();
  });
  let built = "";
  main.on("view", (view) => {
    const root = $("meeting");
    root.classList.toggle("up", view?.up === true);
    const most = Number(view?.most) || 600;
    root.style.maxHeight = most + "px";
    // Letters twice as large on a laptop: the card before the start still shows all.
    root.classList.toggle("tight", most < 480);
    const news = [drawStrip(view?.strip)];
    const now = view?.card ? JSON.stringify(view.card) : "";
    card.hidden = !now;
    if (now && now !== built) news.push(build(view.card));
    built = now;
    // Nothing stays there after its card has gone.
    if (!now || news.some(Boolean)) $("live").textContent = sentences(news);
    // The window becomes as high as what is in it.
    main.size(Math.ceil(root.getBoundingClientRect().height));
  });
  for (const [name, on] of [
    ["onmouseenter", true],
    ["onmouseleave", false],
  ])
    card[name] = () => main.hover(on);
  // Only a card that can be closed. Never the meeting: calls use Escape too, so it
  // gives the keyboard back when the person had taken it.
  document.onkeydown = (event) => {
    if (event.key !== "Escape" || event.isTrusted !== true) return;
    if (!strip.hidden) return main.act("leave");
    if (card.hidden) return;
    const { closes, buttons = [] } = JSON.parse(built);
    if (closes || buttons.some(([name]) => name === "close")) main.act("close");
  };

  // ---- the sound
  let version = 0;
  let again = null;
  const open = {}; // who: { stream, context }
  const stopTracks = (stream) =>
    stream.getTracks().forEach((track) => {
      track.onended = null;
      track.stop();
    });
  function shut(who) {
    const one = open[who];
    delete open[who];
    if (!one) return;
    if (one.node) one.node.port.onmessage = null;
    stopTracks(one.stream);
    one.context?.close().catch(() => {});
  }
  const plain = {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false,
  };
  const ask = {
    // Everything this PC plays. Electron gives it only together with a picture,
    // which is this page itself and ends at once: never the screen (MEET-5).
    async call() {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: 1 },
        audio: plain,
      });
      for (const track of stream.getVideoTracks()) {
        track.stop();
        stream.removeTrack(track);
      }
      return stream;
    },
    mic: () =>
      navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
        },
      }),
  };
  // A headset that was just connected can need a moment.
  const retries = [1000, 3000, 10000];
  async function hear(who, mine, tried = 0) {
    let stream;
    try {
      stream = await ask[who]();
      if (mine !== version) return stopTracks(stream);
      const one = (open[who] = { stream });
      const [track] = stream.getAudioTracks();
      if (!track || track.readyState === "ended") throw Error("No sound");
      track.onended = () => mine === version && reopen();
      const context = (one.context = new AudioContext({ sampleRate: 16000 }));
      await context.audioWorklet.addModule("audio.js");
      if (mine !== version) return;
      const node = (one.node = new AudioWorkletNode(context, "pcm", {
        channelCount: 1,
        channelCountMode: "explicit",
      }));
      node.onprocessorerror = () => mine === version && reopen();
      node.port.onmessage = ({ data }) => {
        if (mine === version) main.sound(who, data);
      };
      context.createMediaStreamSource(stream).connect(node);
      // It writes nothing out: this only keeps it running.
      node.connect(context.destination);
      await context.resume();
    } catch {
      if (mine !== version) return stream && stopTracks(stream);
      shut(who);
      main.lost(who, true);
      const again = () => mine === version && void hear(who, mine, tried + 1);
      if (retries[tried]) setTimeout(again, retries[tried]);
    }
  }
  // Another speaker or microphone, or one that was unplugged: both open again on
  // what Windows uses now.
  function reopen() {
    clearTimeout(again);
    const mine = version;
    again = setTimeout(() => {
      if (mine !== version) return;
      version++;
      for (const who of ["call", "mic"]) {
        shut(who);
        main.lost(who, false);
        void hear(who, version);
      }
    }, 300);
  }
  let on = false;
  function listen(next) {
    version++;
    clearTimeout(again);
    for (const who of Object.keys(open)) shut(who);
    navigator.mediaDevices.ondevicechange = next ? reopen : null;
    on = next;
    if (!next) return main.quiet();
    void hear("call", version);
    void hear("mic", version);
  }
  main.on("listen", (next) => {
    if (next === true && !on) listen(true);
    else if (next !== true) listen(false);
  });
  window.addEventListener("pagehide", () => on && listen(false));
})();
