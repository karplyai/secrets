// Films a page that flashes a box and beeps from two AudioContexts, then measures the file.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { film } from "../skills/secrets/scripts/film.mjs";

const html = `<!doctype html><body style="margin:0;background:#fff"><canvas id="c" width="300" height="200"></canvas><script>
Date.now = () => 0; // a page that fakes the clock
const beep = (hz, t) => { const a = new AudioContext(), o = a.createOscillator(); o.frequency.value = hz; o.connect(a.destination); o.start(a.currentTime + t); o.stop(a.currentTime + t + .3); };
c.onpointerdown = (e) => { window.at = [e.offsetX, e.offsetY]; document.body.style.background = "#000"; beep(440, 0); beep(2000, 0.6); };
</script>`;
const ff = (...a) => spawnSync("ffmpeg", ["-hide_banner", ...a, "-f", "null", "-"], { encoding: "utf8" }).stderr;

test("film: both sounds are in, on time, and hold can aim at a spot", async () => {
  const dir = mkdtempSync(join(tmpdir(), "filmtest-")), out = join(dir, "x.mp4");
  const server = http.createServer((_, res) => res.setHeader("content-type", "text/html").end(html));
  await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
  try {
    let at;
    await film({
      url: `http://app.localhost:${server.address().port}/`, out, size: { width: 640, height: 360 },
      play: async ({ page, hold }) => { await hold({ on: "#c", x: 40, y: 30 }, 300); await page.waitForTimeout(1400); at = await page.evaluate("window.at"); },
    });
    assert.deepEqual(at, [40, 30]);
    const loud = (hz) => +/max_volume: (-?[\d.]+)/.exec(ff("-i", out, "-af", `bandpass=f=${hz}:w=100,volumedetect`))[1];
    assert.ok(loud(440) > -20, "first sound"); assert.ok(loud(2000) > -20, "second sound");
    const black = +/black_start:([\d.]+)/.exec(ff("-i", out, "-vf", "blackdetect=d=0.2:pic_th=0.6"))[1];
    const starts = [0, ...[...ff("-i", out, "-af", "silencedetect=n=-35dB:d=0.1").matchAll(/silence_end: ([\d.]+)/g)].map((m) => +m[1])];
    const off = Math.min(...starts.map((t) => Math.abs(t - black)));
    console.log(`sound is ${Math.round(off * 1000)} ms from the picture`);
    assert.ok(off < 0.15, `sound ${off}s from picture`);
  } finally { server.close(); rmSync(dir, { recursive: true, force: true }); }
});
