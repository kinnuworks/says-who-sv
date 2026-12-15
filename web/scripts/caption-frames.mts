// Adds a caption band under each walkthrough frame. Usage:
//   npx tsx scripts/caption-frames.mts <frames-dir> <captions.json> <out-dir>
// captions.json: { "label": "...", "cues": [{ "from": "f0000.png" | "event": "checkPressed", "text": "...", "live": true }] }
// Each cue applies from its frame until the next cue's frame. "event" names a mark in
// <frames-dir>/meta.json, written by record-walkthrough.mts with each frame's real time.
// In a cue's text, {elapsed} is the real seconds since "checkPressed" at that frame, and
// {took} the real seconds from "checkPressed" to "result".
import { existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [dir, capFile, out] = process.argv.slice(2);
type Cue = { from?: string; event?: string; text: string; live?: boolean };
const caps = JSON.parse(readFileSync(capFile, "utf8")) as { label: string; cues: Cue[] };
const meta = existsSync(`${dir}/meta.json`)
  ? (JSON.parse(readFileSync(`${dir}/meta.json`, "utf8")) as { events: Record<string, number>; at: number[] })
  : { events: {} as Record<string, number>, at: [] as number[] };
const frameOf = (c: Cue) => {
  if (c.from) return c.from;
  const i = meta.events[c.event!];
  if (i === undefined) throw new Error(`no event ${c.event} in meta.json`);
  return `f${String(i).padStart(4, "0")}.png`;
};
mkdirSync(out, { recursive: true });
const files = readdirSync(dir).filter((f) => /^f\d{4}\.png$/.test(f)).sort();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const secs = (ms: number) => (ms / 1000).toFixed(1);
const start = meta.events.checkPressed;
const took = start !== undefined && meta.events.result !== undefined ? secs(meta.at[meta.events.result] - meta.at[start]) : "?";
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1040 } });
let cue: Cue = { text: "" };
for (const f of files) {
  const c = caps.cues.find((x) => frameOf(x) === f);
  if (c) cue = c;
  const i = Number(f.slice(1, 5));
  const elapsed = start !== undefined && meta.at[i] !== undefined ? secs(Math.max(0, meta.at[i] - meta.at[start])) : "";
  const text = cue.text.replace("{elapsed}", elapsed).replace("{took}", took);
  const img = readFileSync(`${dir}/${f}`).toString("base64");
  const tag = cue.live
    ? `<span style="display:inline-block;background:#e0342c;color:#fff;font-weight:700;font-size:26px;line-height:38px;padding:0 12px;border-radius:6px;margin-right:16px;vertical-align:top">LIVE</span>`
    : "";
  await page.setContent(`<html><body style="margin:0;width:1600px;height:1040px;background:#111;font-family:'Helvetica Neue',Arial,sans-serif">
<img src="data:image/png;base64,${img}" style="display:block;width:1600px;height:900px">
<div style="height:140px;box-sizing:border-box;padding:16px 40px 0;color:#fff">
<div style="font-size:38px;line-height:48px;font-weight:600">${tag}${esc(text)}</div>
<div style="font-size:18px;line-height:26px;color:#c4c4c4;margin-top:10px">${esc(caps.label)}</div>
</div></body></html>`);
  await page.screenshot({ path: `${out}/${f}` });
}
await browser.close();
console.log(`${files.length} frames captioned; the live check took ${took}s`);
