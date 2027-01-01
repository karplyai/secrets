// Films a secret being found in a real browser, with sound and a visible pointer.
// Needs playwright and ffmpeg on the machine. Never part of the app.
//
//   import { film } from "<skill>/scripts/film.mjs";
//   await film({ url, out: "goat.mp4", play: async ({ page, hold, mark }) => { ... } });
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const require = createRequire(join(process.cwd(), "x.js"));

// Runs in the page before the app: copies its sound to a recorder, shows the pointer.
function inPage({ pointer }) {
  const Real = window.AudioContext;
  // Not Date.now(): apps and tests like to fake that one.
  const clock = () => performance.timeOrigin + performance.now();
  const recs = []; // one per AudioContext: the app may have its own besides ours
  const taps = new WeakMap();
  const connect = AudioNode.prototype.connect;
  AudioNode.prototype.connect = function (to, ...a) {
    const r = connect.call(this, to, ...a);
    if (to instanceof AudioDestinationNode && to.context instanceof Real) {
      if (!taps.has(to.context)) {
        const d = to.context.createMediaStreamDestination();
        taps.set(to.context, d);
        const rec = { chunks: [], at: clock(), mr: new MediaRecorder(d.stream, { audioBitsPerSecond: 160000 }) };
        rec.mr.ondataavailable = (e) => rec.chunks.push(e.data);
        rec.mr.onstart = () => (rec.at = clock());
        rec.mr.start();
        recs.push(rec);
      }
      connect.call(this, taps.get(to.context));
    }
    return r;
  };
  window.__film = { finish: () => Promise.all(recs.map(async ({ mr, chunks, at }) => {
    if (mr.state !== "inactive") await new Promise((ok) => { mr.onstop = ok; mr.stop(); });
    const b = new Uint8Array(await new Blob(chunks).arrayBuffer());
    let s = "";
    for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
    return { at, data: btoa(s) };
  })) };
  if (!pointer || window.top !== window) return;
  const dot = document.createElement("div");
  dot.dataset.film = "";
  Object.assign(dot.style, {
    position: "fixed", left: "-60px", top: "-60px", width: "26px", height: "26px", margin: "-13px",
    borderRadius: "50%", background: "rgba(255,80,60,.45)", border: "2px solid #fff",
    boxShadow: "0 0 0 1.5px rgba(0,0,0,.45)", zIndex: 2147483647, pointerEvents: "none", transition: "scale .12s",
  });
  const add = () => document.documentElement.append(dot);
  document.documentElement ? add() : addEventListener("DOMContentLoaded", add);
  addEventListener("pointermove", (e) => { dot.style.left = e.clientX + "px"; dot.style.top = e.clientY + "px"; }, true);
  addEventListener("pointerdown", () => (dot.style.scale = ".6"), true);
  addEventListener("pointerup", () => (dot.style.scale = "1"), true);
}

export async function film({ url, out, play, before, size = { width: 1280, height: 720 }, pointer = true, context = {}, launch = {} }) {
  const { chromium } = require("playwright");
  const dir = mkdtempSync(join(tmpdir(), "film-"));
  const browser = await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required"], ...launch });
  try {
    const ctx = await browser.newContext({ viewport: size, ...context });
    await ctx.addInitScript(inPage, { pointer });
    // Filming never talks to anyone: only this machine is reachable.
    await ctx.route((u) => !/^((.+\.)?localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname) && /^(http|ws)/.test(u.protocol), (r) => r.abort());
    const page = await ctx.newPage();
    page.on("pageerror", (e) => console.log("page error:", e.message));
    await page.goto(url);
    await before?.({ page });

    const cdp = await ctx.newCDPSession(page);
    const frames = [];
    cdp.on("Page.screencastFrame", ({ data, metadata, sessionId }) => {
      const file = join(dir, `${String(frames.length).padStart(5, "0")}.jpg`);
      writeFileSync(file, Buffer.from(data, "base64"));
      frames.push({ file, t: metadata.timestamp });
      cdp.send("Page.screencastFrameAck", { sessionId }).catch(() => {});
    });
    await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, everyNthFrame: 1 });

    const marks = [];
    // where: a selector, or { on: selector, x, y } for a spot inside it, or { x, y } on the page
    const spot = async (where) => {
      const { on = typeof where === "string" ? where : null, x, y } = where;
      if (!on) return [x, y];
      const b = await page.locator(on).first().boundingBox();
      if (!b) throw new Error(`can't see ${on}`);
      return [b.x + (x ?? b.width / 2), b.y + (y ?? b.height / 2)];
    };
    const hold = async (where, ms = 1100) => {
      await page.mouse.move(...await spot(where), { steps: 25 });
      await page.waitForTimeout(250);
      await page.mouse.down(); await page.waitForTimeout(ms); await page.mouse.up();
    };
    await play({ page, hold, spot, mark: (name) => marks.push([name, Date.now() / 1000]) });
    const stopAt = Date.now() / 1000;
    const sounds = (await page.evaluate(() => window.__film?.finish()) ?? []).filter((s) => s.data);
    await cdp.send("Page.stopScreencast");
    if (!frames.length) throw new Error("no frames were filmed");

    const list = frames.map((f, i) =>
      `file '${f.file}'\nduration ${Math.max(0.001, (frames[i + 1]?.t ?? Math.max(stopAt, f.t + 0.04)) - f.t).toFixed(4)}`).join("\n");
    writeFileSync(join(dir, "list.txt"), `${list}\nfile '${frames.at(-1).file}'\n`);
    const args = ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", join(dir, "list.txt")];
    if (sounds.length) {
      const mix = sounds.map(({ at, data }, i) => {
        const file = join(dir, `${i}.webm`);
        writeFileSync(file, Buffer.from(data, "base64"));
        args.push("-i", file);
        const late = Math.round(at - frames[0].t * 1000);
        const shift = late >= 0 ? `adelay=${late}:all=1` : `atrim=start=${-late / 1000},asetpts=PTS-STARTPTS`;
        return `[${i + 1}:a]aresample=async=1:first_pts=0,${shift}[a${i}]`;
      });
      mix.push(`${sounds.map((_, i) => `[a${i}]`).join("")}amix=inputs=${sounds.length}:normalize=0:duration=longest,alimiter=limit=0.95:level=0[a]`);
      args.push("-filter_complex", mix.join(";"), "-map", "0:v", "-map", "[a]", "-c:a", "aac", "-b:a", "160k");
    }
    args.push("-vf", "fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2", "-c:v", "libx264", "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out);
    execFileSync("ffmpeg", args, { stdio: "inherit" });
    console.log(`${out}: ${frames.length} frames, ${(stopAt - frames[0].t).toFixed(1)} s, sound tracks: ${sounds.length}`);
    return { marks: marks.map(([n, t]) => [n, +(t - frames[0].t).toFixed(2)]) };
  } finally {
    await browser.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
