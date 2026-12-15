// Adds a caption band under each walkthrough frame. Usage:
//   npx tsx scripts/caption-frames.mts <frames-dir> <captions.json> <out-dir>
// captions.json: { "label": "...", "cues": [{ "from": "f0000.png", "text": "..." }, ...] }
// Each cue applies from its frame until the next cue's frame.
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const [dir, capFile, out] = process.argv.slice(2);
const caps = JSON.parse(readFileSync(capFile, "utf8")) as { label: string; cues: { from: string; text: string }[] };
mkdirSync(out, { recursive: true });
const files = readdirSync(dir).filter((f) => /^f\d{4}\.png$/.test(f)).sort();
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
let cue = "";
for (const f of files) {
  const c = caps.cues.find((x) => x.from === f);
  if (c) cue = c.text;
  const img = readFileSync(`${dir}/${f}`).toString("base64");
  await page.setContent(`<html><body style="margin:0;width:1600px;height:1000px;background:#111;font-family:'Helvetica Neue',Arial,sans-serif">
<img src="data:image/png;base64,${img}" style="display:block;width:1600px;height:900px">
<div style="height:100px;box-sizing:border-box;padding:14px 40px 0;color:#fff">
<div style="font-size:30px;line-height:38px;font-weight:500">${esc(cue)}</div>
<div style="font-size:16px;line-height:24px;color:#b8b8b8;margin-top:6px">${esc(caps.label)}</div>
</div></body></html>`);
  await page.screenshot({ path: `${out}/${f}` });
}
await browser.close();
console.log(`${files.length} frames captioned`);
