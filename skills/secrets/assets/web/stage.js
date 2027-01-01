// Secrets: the stage. Fetched on the first find. Gives a secret a layer to draw
// on, sound, and touch, and takes everything away again afterwards. MIT.

let audio;

/** Runs one secret. Returns { done, stop }. */
export function perform(secret, { muted, volume = () => 1, layer, stopWhen, max = 8000, ...detail }) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const end = new AbortController();
  const { signal } = end;
  const stop = () => end.abort();

  // Never in the way: no clicks caught, nothing read aloud, no layout moved.
  const root = document.createElement("div");
  root.setAttribute("aria-hidden", "true");
  root.dataset.secret = "";
  if (layer) root.className = layer;
  Object.assign(root.style, {
    position: "fixed", inset: "0", zIndex: "2147483647", pointerEvents: "none",
    overflow: "hidden", contain: "strict",
  });
  document.body.append(root);

  const moves = new Set();
  /** Element.animate, but it always ends with the secret and is instant when calm. */
  const move = (el, frames, opts) => {
    const o = typeof opts === "number" ? { duration: opts } : { ...opts };
    if (calm) { o.duration = 1; o.delay = 0; o.iterations = 1; }
    const a = el.animate(frames, o);
    moves.add(a);
    a.finished.catch(() => {}); // cancelled on purpose
    return a;
  };

  /**
   * The still version for reduced motion: fades el in, holds it, fades it out.
   * A slow fade is not the kind of movement people turn off, so it isn't cut.
   */
  const still = (el, hold = 2400) => {
    const secs = hold + 600, f = 300 / secs;
    const a = el.animate([{ opacity: 0 }, { opacity: 1, offset: f }, { opacity: 1, offset: 1 - f }, { opacity: 0 }],
      { duration: secs, fill: "both" });
    moves.add(a);
    a.finished.catch(() => {});
    return wait(secs);
  };

  /** Calls draw(ms since start) on every frame until it returns false. */
  const loop = (draw) => new Promise((ok, no) => {
    let t0;
    const frame = (t) => {
      if (signal.aborted) return no(signal.reason);
      t0 ??= t;
      try { draw(t - t0) === false ? ok() : requestAnimationFrame(frame); } catch (err) { no(err); }
    };
    requestAnimationFrame(frame);
  });

  const wait = (ms) => new Promise((ok, no) => {
    if (signal.aborted) return no(signal.reason);
    const t = setTimeout(ok, ms);
    signal.addEventListener("abort", () => { clearTimeout(t); no(signal.reason); }, { once: true });
  });

  /**
   * Short vibration. true only if this is a touch device whose browser took it.
   * Desktop Chrome says yes with no motor inside, so a mouse means no.
   */
  const buzz = (pattern) => {
    if (calm || !navigator.vibrate || !matchMedia("(pointer: coarse)").matches) return false;
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return false;
    const p = [pattern].flat().slice(0, 9).map((n, i) => (i % 2 ? n : Math.min(n, 40)));
    return navigator.vibrate(p);
  };

  /**
   * One hit you can feel: vibration if there is any, otherwise things jolt.
   * els: one element or several. If you drew over the app, pass the app's element
   * and your drawing together, or the drawing comes loose from what it covers.
   * strength: 1 = 3 px. Up to 4.
   */
  const thump = (els, ms = 20, strength = 1) => {
    if (buzz(ms) || calm) return;
    const k = Math.min(strength, 4), at = (x, y) => ({ translate: `${x * k}px ${y * k}px` });
    for (const el of [els].flat()) move(el, [at(0, 0), at(3, -2), at(-2, 1), at(0, 0)], 110 + 20 * k);
  };

  let out;
  /** AudioContext + quiet output, or null if muted or the browser says no. */
  const sound = () => {
    const loud = Math.min(1, Math.max(0, volume()));
    if (muted() || !loud || !window.AudioContext) return null;
    if (!out) {
      // Ask iPhones to obey the silent switch.
      try { if (navigator.audioSession) navigator.audioSession.type = "ambient"; } catch { /* old Safari */ }
      audio ??= new AudioContext();
      if (audio.state === "suspended") {
        const resume = () => audio.resume().catch(() => {});
        resume();
        // While a finger is still down, some browsers don't count it as a touch yet.
        addEventListener("pointerup", resume, { once: true, signal });
      }
      out = audio.createGain();
      out.connect(audio.destination);
    }
    out.gain.value = 0.25 * loud;
    return { ctx: audio, out };
  };

  /** Plain note. shape: sine | triangle | square | sawtooth */
  const note = (hz, { at = 0, secs = 0.25, shape = "triangle", vol = 0.5 } = {}) => {
    const s = sound();
    if (!s) return false;
    const t = s.ctx.currentTime + at, o = s.ctx.createOscillator(), g = s.ctx.createGain();
    o.type = shape; o.frequency.value = hz;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    o.connect(g).connect(s.out); o.start(t); o.stop(t + secs);
    return true;
  };

  /** Plucked string (Karplus-Strong): guitar, harp, banjo. */
  const pluck = (hz, { at = 0, secs = 1.2, vol = 0.8, bright = 0.5 } = {}) => {
    const s = sound();
    if (!s) return false;
    const rate = s.ctx.sampleRate, n = Math.round(rate / hz), len = Math.floor(rate * secs);
    const buf = s.ctx.createBuffer(1, len, rate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      d[i] = i < n ? Math.random() * 2 - 1
        : 0.996 * (bright * d[i - n] + (1 - bright) * d[i - n + (i > n ? -1 : 0)]);
    }
    for (let i = len - 2000; i < len; i++) if (i > 0) d[i] *= (len - i) / 2000;
    const src = s.ctx.createBufferSource(), g = s.ctx.createGain();
    src.buffer = buf; g.gain.value = vol;
    src.connect(g).connect(s.out); src.start(s.ctx.currentTime + at);
    return true;
  };

  /** Burst of filtered noise: slap, step, whoosh, cymbal. hz low = thud, high = hiss. */
  const noise = ({ at = 0, secs = 0.15, hz = 1200, to = hz, vol = 0.6 } = {}) => {
    const s = sound();
    if (!s) return false;
    const { ctx } = s, t = ctx.currentTime + at;
    const buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * secs), ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    src.buffer = buf; f.type = "bandpass";
    f.frequency.setValueAtTime(hz, t); f.frequency.exponentialRampToValueAtTime(to, t + secs);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + secs);
    src.connect(f).connect(g).connect(s.out); src.start(t);
    return true;
  };

  /** Plays a sound file the app already ships. Resolves false if it can't. */
  const sample = async (url, { at = 0, vol = 1, rate = 1 } = {}) => {
    const s = sound();
    if (!s) return false;
    try {
      const t = s.ctx.currentTime + at;
      const buf = await s.ctx.decodeAudioData(await (await fetch(url, { signal })).arrayBuffer());
      if (signal.aborted) return false;
      const src = s.ctx.createBufferSource(), g = s.ctx.createGain();
      src.buffer = buf; src.playbackRate.value = rate; g.gain.value = vol;
      src.connect(g).connect(s.out); src.start(Math.max(t, s.ctx.currentTime));
      return true;
    } catch { return false; } // no sound today, the rest still works
  };

  addEventListener("keydown", (e) => { if (e.key === "Escape") stop(); }, { signal, capture: true });
  for (const t of ["popstate", "hashchange", "pagehide"]) addEventListener(t, stop, { signal });
  // Turning the phone moves everything that was measured. Height alone changes when
  // a phone browser hides its address bar, so that doesn't count.
  const wide = innerWidth;
  addEventListener("resize", () => { if (innerWidth !== wide) stop(); }, { signal });
  const guard = setInterval(() => { if (stopWhen()) stop(); }, 250);
  const limit = setTimeout(stop, max);

  const done = (async () => {
    try {
      await secret({ root, calm, signal, wait, loop, move, still, buzz, thump, sound, note, pluck, noise, sample, ...detail });
    } catch (err) {
      if (!signal.aborted) throw err;
    } finally {
      const cut = signal.aborted;
      end.abort();
      clearInterval(guard); clearTimeout(limit);
      for (const a of moves) a.cancel();
      root.remove();
      if (out) { if (cut) out.disconnect(); else setTimeout(() => out.disconnect(), 1500); }
    }
  })();
  return { done, stop };
}
