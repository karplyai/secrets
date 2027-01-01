// Secrets: the watcher. This is the only part that loads with the page.
// It waits for someone to find something. The stage and each secret are
// separate files, fetched on the first find and never before.
// MIT. Shake maths from shake.js by Alex Gibson (MIT).

// The only thing ever stored, and only for find.keep. Turning secrets off deletes
// it, so the name must never be one the app itself uses.
const KEY = "secrets-kit:found";

/** Screens where a secret must never run, whatever the owner forgot. */
const NO_GO =
  /(^|[/#?&=_.-])(log-?in|sign-?in|sign-?up|register|auth|oauth|sso|password|reset|2fa|mfa|otp|checkout|pay|payments?|billing|invoices?|cart|delete|remove|destroy|health|medical|emergency|error|404|500|legal|terms|privacy|cookies?|consent|gdpr)(?=$|[/#?&=_.-])/i;
const NO_GO_DOM =
  'input[type="password"], [autocomplete^="cc-"], [role="alertdialog"], dialog[open], [aria-modal="true"], [data-no-secrets]';

const shown = (el) => el.getClientRects().length > 0;
const typingIn = (el) =>
  el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

/** Why no secret may run right now, or "" if one may. */
export function blocked({ noGo, allow, path } = {}) {
  const at = path ? path() : location.pathname + location.hash;
  if (NO_GO.test(at)) return `address ${at}`;
  const el = [...document.querySelectorAll(NO_GO_DOM)].find((e) => shown(e) && !(allow && e.matches(allow)));
  if (el) return `on screen: <${el.tagName.toLowerCase()} class="${el.getAttribute("class") ?? ""}">`;
  return noGo?.() ? "noGo()" : "";
}

/**
 * start({ on, secrets, ... }) -> stop()
 * on      THE switch. false = nothing is attached, loaded or kept.
 * noGo    () => true on extra off-limits screens
 * allow   selector for things that call themselves modal but are always open
 * path    () => address, for apps whose router doesn't use the address bar
 * muted   () => true when the app is muted
 * volume  () => 0 to 1, the app's own volume
 * layer   class for the drawing layer, e.g. the one that opts out of session recording
 * stage   () => import("./stage.js?v=3"), only if the server needs a version on every file
 * debug   true = say in the console why a find was refused. For building only.
 */
export function start({
  on, secrets, noGo, allow, path, muted = () => false, volume, layer, debug,
  stage = () => import("./stage.js"), now = () => new Date(),
}) {
  if (!on) {
    try { localStorage.removeItem(KEY); } catch { /* storage blocked: nothing was kept */ }
    return () => {};
  }

  const off = new AbortController();
  let busy = false;
  let current = null;
  const why = () => blocked({ noGo, allow, path });
  const listen = (type, fn, opts) =>
    window.addEventListener(type, fn, { passive: true, capture: true, signal: off.signal, ...opts });

  async function fire(secret, detail = {}) {
    if (busy || off.signal.aborted || !inHours(secret.hours, now())) return false;
    const no = why();
    if (no) {
      if (debug) console.info("[secrets]", secret.id, "not here:", no);
      return false;
    }
    busy = true;
    try {
      const [{ perform }, mod] = await Promise.all([stage(), secret.load()]);
      // The screen may have changed while the files were loading.
      if (off.signal.aborted || why()) return false;
      current = perform(mod.default, {
        ...detail, muted, volume, layer, max: secret.max, stopWhen: () => !!why(),
      });
      await current.done;
      return true;
    } catch (err) {
      // A secret that breaks stays a secret. The owner sees it, the visitor doesn't.
      console.debug("[secrets]", secret.id, err);
      return false;
    } finally {
      busy = false;
      current = null;
    }
  }

  for (const s of secrets) {
    const go = (detail) => fire(s, detail);
    if (typeof s.find === "function") {
      const undo = s.find(go, { listen, signal: off.signal });
      if (undo) off.signal.addEventListener("abort", undo);
    } else FIND[s.find.by](s, go, listen);
  }

  return () => { off.abort(); current?.stop(); };
}

const inHours = (h, d) =>
  !h || (h[0] <= h[1] ? d.getHours() >= h[0] && d.getHours() < h[1]
                      : d.getHours() >= h[0] || d.getHours() < h[1]);
/** The element the event is about, if it matches find.on and find.when agrees. */
const hit = (e, { on, when }) => {
  const el = e.target instanceof Element ? e.target.closest(on) : null;
  return el && (!when || when(e, el)) ? el : null;
};

// Every trigger that has `on` also takes when: (event, el) => true, to react to
// one part of a canvas or only in some state.
const FIND = {
  // { by: "hold", on: ".logo", ms: 900 }
  hold({ find }, go, listen) {
    let t, x, y, held, swallow = false;
    const cancel = () => clearTimeout(t);
    listen("pointerdown", (e) => {
      cancel(); swallow = false;
      const el = hit(e, find);
      if (!el || !e.isPrimary || e.button) return;
      held = el;
      [x, y] = [e.clientX, e.clientY];
      t = setTimeout(() => { swallow = true; go({ el, x, y }); }, find.ms ?? 900);
    });
    listen("pointermove", (e) => { if (Math.hypot(e.clientX - x, e.clientY - y) > 10) cancel(); });
    for (const type of ["pointerup", "pointercancel", "scroll"]) listen(type, cancel);
    // Letting go of a held link must not follow the link.
    listen("click", (e) => {
      if (swallow && held.contains(e.target)) { e.preventDefault(); e.stopPropagation(); }
      swallow = false;
    }, { passive: false });
  },

  // { by: "taps", on: ".logo", times: 7 }: quick taps, 600 ms apart at most
  taps({ find }, go, listen) {
    let n = 0, last = 0;
    listen("click", (e) => {
      const el = hit(e, find);
      if (!el) { n = 0; return; }
      n = e.timeStamp - last < 600 ? n + 1 : 1;
      last = e.timeStamp;
      if (n >= (find.times ?? 7)) { n = 0; go({ el, x: e.clientX, y: e.clientY }); }
    });
  },

  // { by: "word", word: "moo" }: ignored while someone is really typing
  word({ find }, go, listen) {
    let buf = "";
    const word = find.word.toLowerCase();
    listen("keydown", (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.key.length !== 1) return;
      if (typingIn(e.composedPath()[0])) { buf = ""; return; }
      buf = (buf + e.key.toLowerCase()).slice(-word.length);
      if (buf === word) { buf = ""; go({}); }
    });
  },

  // { by: "count", event: "click", on: ".add", times: 100, keep: true }
  count({ id, find }, go, listen) {
    let n = 0;
    const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
    if (find.keep) n = read()[id] || 0;
    listen(find.event ?? "click", (e) => {
      const el = hit(e, find);
      if (!el) return;
      n = (n + 1) % find.times;
      if (find.keep) try { localStorage.setItem(KEY, JSON.stringify({ ...read(), [id]: n })); } catch { /* full or blocked */ }
      if (n === 0) go({ el, x: e.clientX, y: e.clientY });
    });
  },

  // { by: "wiggle", on: ".titlebar", turns: 5, px: 50 }: drag it quickly from side
  // to side. Fires when it is let go, so it never fights the app's own drag.
  wiggle({ find }, go, listen) {
    const { turns = 5, px = 50 } = find;
    let el, n, last, way, edge;
    listen("pointerdown", (e) => {
      el = e.isPrimary && !e.button ? hit(e, find) : null;
      n = last = way = 0; edge = e.clientX;
    });
    listen("pointermove", (e) => {
      if (!el || !e.isPrimary) return;
      const d = e.clientX - edge;
      if (way ? d * way < -px : Math.abs(d) > px) {
        way = Math.sign(d);
        n = e.timeStamp - last < 700 ? n + 1 : 1;
        last = e.timeStamp; edge = e.clientX;
      } else if (d * way > 0) edge = e.clientX;
    });
    listen("pointerup", (e) => {
      if (el && n >= turns && e.timeStamp - last < 900) go({ el, x: e.clientX, y: e.clientY });
      el = null;
    });
    listen("pointercancel", () => { el = null; });
  },

  // { by: "shake" }: skipped where the browser would pop up a permission box
  shake(_s, go, listen) {
    if (typeof DeviceMotionEvent === "undefined" || DeviceMotionEvent.requestPermission) return;
    let p, last = 0;
    listen("devicemotion", (e) => {
      const a = e.accelerationIncludingGravity;
      if (!a || a.x === null) return;
      const big = p ? ["x", "y", "z"].filter((k) => Math.abs(p[k] - a[k]) > 15).length : 0;
      p = { x: a.x, y: a.y, z: a.z };
      if (big > 1 && e.timeStamp - last > 1000) { last = e.timeStamp; go({}); }
    });
  },
};
