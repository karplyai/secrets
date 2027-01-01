// The kit's promises, checked in a real browser.
import { describe, test, before, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
const { chromium } = createRequire(import.meta.url)("playwright");

const kit = new URL("../skills/secrets/assets/web/", import.meta.url);
const page0 = `<!doctype html><title>t</title><body>
<a class="logo" href="/elsewhere" style="display:block;width:90px;height:90px">logo</a><input id="q"><div id="extra"></div>
<script type="module">
import { start } from "/secrets.js";
const q = new URLSearchParams(location.search);
const real = EventTarget.prototype.addEventListener; window.added = 0;
EventTarget.prototype.addEventListener = function (...a) { window.added++; return real.apply(this, a); };
const find = JSON.parse(q.get("find"));
window.stop = start({ on: q.get("on") !== "0", muted: () => q.has("muted"),
  now: () => new Date(2026, 0, 1, +(q.get("h") ?? 12)),
  secrets: [{ id: "s", find, hours: q.has("hours") ? [3, 4] : undefined, max: +(q.get("max") ?? 8000), load: () => import("/joke.js") }], ...window.more?.() });
window.addedByKit = window.added; window.ready = true;
</script>`;
const joke = `export default async function ({ root, calm, wait, move, thump, note }) {
  window.ran = (window.ran || 0) + 1; window.calm = calm; window.noted = note(440); const more = window.alsoDo?.(arguments[0]);
  const b = document.createElement("b"); b.textContent = "boo"; root.append(b);
  thump(document.querySelector(".logo")); move(b, [{opacity:0},{opacity:1}], 200); await wait(500); await more; }`;

let server, browser, base;
before(async () => {
  server = http.createServer((req, res) => {
    const p = req.url.split("?")[0];
    const js = p.endsWith(".js");
    res.setHeader("content-type", js ? "text/javascript" : "text/html");
    res.end(p === "/joke.js" ? joke : js ? readFileSync(new URL("." + p, kit)) : page0);
  });
  await new Promise((ok) => server.listen(0, ok));
  base = `http://localhost:${server.address().port}`;
  browser = await chromium.launch();
});
after(async () => { await browser.close(); server.close(); });

async function open(find, { path = "/", query = "", ctx = {}, init } = {}) {
  const c = await browser.newContext(ctx);
  await c.addInitScript(() => { window.buzzed = []; navigator.vibrate = (p) => { window.buzzed.push(p); return true; }; });
  if (init) await c.addInitScript(init);
  const page = await c.newPage();
  page.got = []; page.on("request", (r) => page.got.push(r.url().replace(base, "")));
  page.said = []; page.on("console", (m) => page.said.push(m.text()));
  await page.goto(`${base}${path}?find=${encodeURIComponent(JSON.stringify(find))}${query}`);
  await page.waitForFunction("window.ready");
  return page;
}
const HOLD = { by: "hold", on: ".logo", ms: 150 };
const hold = async (page, ms = 300) => { await page.mouse.move(40, 40); await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up(); };
const ran = (page) => page.waitForTimeout(250).then(() => page.evaluate("window.ran || 0"));
const lazy = (p) => p.got.filter((u) => /stage|joke/.test(u));

describe("the web kit", { concurrency: 4 }, () => {
test("nothing extra loads until it is found, then everything is cleaned up", async () => {
  const p = await open(HOLD);
  assert.deepEqual(lazy(p), []);
  const before = await p.evaluate("document.body.innerHTML");
  await hold(p);
  assert.equal(await ran(p), 1);
  assert.deepEqual(lazy(p).sort(), ["/joke.js", "/stage.js"]);
  await p.waitForTimeout(700);
  assert.equal(await p.evaluate("document.body.innerHTML"), before);
  assert.equal(p.url().includes("elsewhere"), false, "held link was followed");
});
test("a normal click on the same link still works", async () => {
  const p = await open(HOLD); await p.click(".logo"); await p.waitForURL("**/elsewhere");
});
test("switch off: no listeners, no files, nothing stored", async () => {
  const p = await open(HOLD, { query: "&on=0" });
  assert.equal(await p.evaluate("window.addedByKit"), 0);
  assert.ok(await (await open(HOLD)).evaluate("window.addedByKit") > 0, "the counter itself works");
  await hold(p); assert.equal(await ran(p), 0);
  assert.deepEqual(lazy(p), []); assert.equal(await p.evaluate("localStorage.length"), 0);
});
test("off-limits addresses", async () => {
  for (const path of ["/login", "/app/checkout", "/users/3/delete", "/privacy", "/health/today", "/sign-in"]) {
    const p = await open(HOLD, { path }); await hold(p); assert.equal(await ran(p), 0, path); assert.deepEqual(lazy(p), []); await p.close();
  }
  for (const path of ["/blog", "/authors", "/payload", "/catalog"]) {
    const p = await open(HOLD, { path }); await hold(p); assert.equal(await ran(p), 1, path); await p.close();
  }
});
test("off-limits things on the page, even if they appear halfway", async () => {
  const p = await open(HOLD);
  await p.evaluate(`document.querySelector("#extra").innerHTML='<input type=password>'`);
  await hold(p); assert.equal(await ran(p), 0);
  await p.evaluate(`document.querySelector("#extra").innerHTML=''`);
  await hold(p);
  await p.evaluate(`document.querySelector("#extra").innerHTML='<input type=password>'`);
  await p.waitForTimeout(330); assert.equal(await p.locator("[data-secret]").count(), 0);
});
test("typed word, but not inside a text box", async () => {
  const p = await open({ by: "word", word: "moo" });
  await p.focus("#q"); await p.keyboard.type("moo"); assert.equal(await ran(p), 0);
  assert.equal(await p.inputValue("#q"), "moo");
  await p.evaluate("document.activeElement.blur()"); await p.keyboard.type("moo"); assert.equal(await ran(p), 1);
});
test("quick taps and remembered counts", async () => {
  let p = await open({ by: "taps", on: "#extra", times: 3 });
  const tap = () => p.evaluate(`document.querySelector("#extra").click()`);
  await tap(); await tap(); assert.equal(await ran(p), 0); await tap(); assert.equal(await ran(p), 1);
  p = await open({ by: "count", on: "#extra", times: 5, keep: true });
  for (let i = 0; i < 3; i++) await tap();
  await p.reload(); await p.waitForFunction("window.ready");
  await tap(); assert.equal(await ran(p), 0); await tap(); assert.equal(await ran(p), 1);
});
test("hours", async () => {
  let p = await open(HOLD, { query: "&hours=1&h=15" }); await hold(p); assert.equal(await ran(p), 0);
  p = await open(HOLD, { query: "&hours=1&h=3" }); await hold(p); assert.equal(await ran(p), 1);
});
test("reduced motion and mute are respected", async () => {
  const p = await open(HOLD, { query: "&muted=1", ctx: { reducedMotion: "reduce", hasTouch: true, isMobile: true } });
  await hold(p); assert.equal(await ran(p), 1);
  assert.equal(await p.evaluate("window.calm"), true); assert.equal(await p.evaluate("window.noted"), false);
  assert.deepEqual(await p.evaluate("window.buzzed"), []);
});
test("vibrates only on touch devices", async () => {
  let p = await open(HOLD); await hold(p); await ran(p); assert.deepEqual(await p.evaluate("window.buzzed"), []);
  p = await open(HOLD, { ctx: { hasTouch: true, isMobile: true } });
  await hold(p); await ran(p); assert.deepEqual(await p.evaluate("window.buzzed"), [[20]]);
});
test("Escape and the hard stop end it", async () => {
  let p = await open(HOLD); await hold(p); await p.keyboard.press("Escape"); await p.waitForTimeout(80);
  assert.equal(await p.locator("[data-secret]").count(), 0);
  p = await open(HOLD, { query: "&max=100" }); await hold(p, 400); assert.equal(await p.locator("[data-secret]").count(), 0);
});

test("when: only the right part counts", async () => {
  // JSON can't carry a function, so `more` swaps the secret for one with `when`.
  const p = await open(HOLD, { init: () => {
    window.more = () => ({ secrets: [{ id: "s", load: () => import("/joke.js"),
      find: { by: "hold", on: ".logo", ms: 150, when: (e) => e.clientX < 50 } }] }); } });
  await p.mouse.move(80, 40); await p.mouse.down(); await p.waitForTimeout(300); await p.mouse.up();
  assert.equal(await ran(p), 0); await hold(p); assert.equal(await ran(p), 1);
});
test("wiggle: five quick turns, not three and not slow ones", async () => {
  const wiggle = async (p, turns, gap) => {
    await p.mouse.move(45, 40); await p.mouse.down();
    for (let i = 0; i < turns; i++) { await p.mouse.move(i % 2 ? 10 : 90, 40, { steps: 4 }); await p.waitForTimeout(gap); }
    await p.mouse.up();
  };
  const find = { by: "wiggle", on: ".logo", turns: 5, px: 30 };
  const p = await open(find);
  // A test page link would be dragged or followed; a window's title bar wouldn't.
  await p.evaluate(`{ const l = document.querySelector(".logo"); l.draggable = false; l.onclick = () => false; }`);
  await wiggle(p, 3, 20); assert.equal(await ran(p), 0);
  await wiggle(p, 7, 750); assert.equal(await ran(p), 0);
  await wiggle(p, 7, 20); assert.equal(await ran(p), 1);
});
test("says why it refused, only when asked", async () => {
  const modal = `document.querySelector("#extra").innerHTML='<div aria-modal="true" class="picker">x</div>'`;
  let p = await open(HOLD, { init: () => { window.more = () => ({ debug: true }); } });
  await p.evaluate(modal); await hold(p); assert.equal(await ran(p), 0);
  assert.match(p.said.join(), /not here: on screen: <div class="picker">/);
  p = await open(HOLD); await p.evaluate(modal); await hold(p); assert.equal(await ran(p), 0); assert.deepEqual(p.said, []);
  p = await open(HOLD, { init: () => { window.more = () => ({ allow: ".picker" }); } });
  await p.evaluate(modal); await hold(p); assert.equal(await ran(p), 1);
});
test("own router address, own layer class, versioned stage", async () => {
  let p = await open(HOLD, { init: () => { window.more = () => ({ path: () => "/login" }); } });
  await hold(p); assert.equal(await ran(p), 0);
  p = await open(HOLD, { init: () => { window.more = () => ({ layer: "no-rec", stage: () => import("/stage.js?v=3") }); } });
  await hold(p); await p.waitForSelector("[data-secret].no-rec", { state: "attached", timeout: 2000 });
  assert.ok(p.got.includes("/stage.js?v=3")); assert.ok(!p.got.includes("/stage.js"));
});
test("follows the app's volume: half is half, zero is silent", async () => {
  const at = async (v) => {
    const p = await open(HOLD, { init: `window.more = () => ({ volume: () => ${v} });
      window.alsoDo = ({ sound, noise }) => { window.gain = sound()?.out.gain.value ?? null; window.hiss = noise(); };` });
    await hold(p); assert.equal(await ran(p), 1);
    return p.evaluate("[window.gain, window.hiss]");
  };
  assert.deepEqual(await at(1), [0.25, true]); assert.deepEqual(await at(0.5), [0.125, true]); assert.deepEqual(await at(0), [null, false]);
});
test("the still version fades slowly even with reduced motion", async () => {
  const p = await open(HOLD, { ctx: { reducedMotion: "reduce" }, init: () => {
    window.alsoDo = ({ root, still }) => { const i = document.createElement("i"); i.id = "pic"; root.append(i); still(i, 300).catch(() => {}); }; } });
  await hold(p, 200);
  const ms = await p.evaluate(`document.querySelector("#pic").getAnimations()[0].effect.getTiming().duration`);
  assert.equal(ms, 900);
});
test("thump moves the app and the drawing together, and leaves nothing", async () => {
  const p = await open(HOLD, { init: () => { window.alsoDo = ({ root, thump }) => {
    const logo = document.querySelector(".logo"); for (const a of logo.getAnimations()) a.cancel();
    thump([logo, root], 20, 3); window.jolts = [logo, root].map((e) => e.getAnimations().at(-1).effect.getKeyframes()[1].translate); }; } });
  await hold(p); await ran(p);
  assert.deepEqual(await p.evaluate("window.jolts"), ["9px -6px", "9px -6px"]);
  await p.waitForTimeout(600); assert.equal(await p.evaluate(`document.querySelector(".logo").getAnimations().length`), 0);
});
test("loop runs until told to stop, and a broken secret cleans up", async () => {
  let p = await open(HOLD, { init: () => { window.alsoDo = ({ loop }) => loop((ms) => { window.last = ms; return ms < 200; }).then(() => { window.ended = true; }); } });
  await hold(p); await p.waitForTimeout(500);
  assert.equal(await p.evaluate("window.ended"), true); assert.ok(await p.evaluate("window.last") < 400);
  p = await open(HOLD, { init: () => { window.alsoDo = () => { throw new Error("oops"); }; } });
  await hold(p); await p.waitForTimeout(200);
  assert.equal(await p.locator("[data-secret]").count(), 0);
});
test("turning the phone ends it, a hiding address bar does not", async () => {
  const p = await open(HOLD, { init: () => { window.alsoDo = ({ wait }) => wait(3000); } });
  await hold(p, 200); await p.waitForSelector("[data-secret]", { state: "attached" });
  await p.setViewportSize({ width: 1280, height: 660 }); await p.waitForTimeout(60); assert.equal(await p.locator("[data-secret]").count(), 1);
  await p.setViewportSize({ width: 700, height: 660 }); await p.waitForTimeout(100); assert.equal(await p.locator("[data-secret]").count(), 0);
});
test("turning it off never deletes something of the app's own", async () => {
  const p = await open(HOLD, { query: "&on=0", init: () => { localStorage.setItem("secrets", "the app's"); localStorage.setItem("secrets-kit:found", "{}"); } });
  assert.equal(await p.evaluate(`localStorage.getItem("secrets")`), "the app's");
  assert.equal(await p.evaluate(`localStorage.getItem("secrets-kit:found")`), null);
});
});
