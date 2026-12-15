// Records a real walkthrough of the live app (paste a real AI answer, check it
// live, read the cards) as full screenshots with their real timings, plus an
// ffmpeg concat list. Headless screen video catches half-painted tiles while
// the page scrolls; a screenshot is always a complete paint. Usage:
//   npx tsx scripts/record-walkthrough.mts <answer.txt> <out-dir> [url]
//   ffmpeg -f concat -safe 0 -i <out-dir>/frames.txt -vf fps=30 -pix_fmt yuv420p out.mp4
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chromium } from "@playwright/test";

const [answerFile, out, url = "https://says-who-sv.vercel.app"] = process.argv.slice(2);
if (!answerFile || !out) throw new Error("usage: record-walkthrough.mts <answer.txt> <out-dir> [url]");
const answer = readFileSync(answerFile, "utf8");
mkdirSync(out, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
const frames: { file: string; at: number }[] = [];
const t0 = Date.now();
async function shot() {
  const file = `${out}/f${String(frames.length).padStart(4, "0")}.png`;
  await page.screenshot({ path: file });
  frames.push({ file, at: Date.now() - t0 });
}
async function hold(ms: number) {
  await shot();
  await page.waitForTimeout(ms);
}
async function wheel(total: number, step = 70) {
  for (let done = 0; done < total; done += step) {
    await page.mouse.wheel(0, Math.min(step, total - done));
    await page.waitForTimeout(60);
    await shot();
  }
}
const log = (what: string) => console.log(`${((Date.now() - t0) / 1000).toFixed(1)}s ${what}`);
const events: Record<string, number> = {};
const mark = (name: string) => { events[name] = frames.length; };

// A drawn pointer, so a viewer can see where each real click lands (headless
// screenshots have no cursor). It ignores the mouse, so the clicks go through.
let cur = { x: 1300, y: 700 };
async function pointer(x: number, y: number, ring = false) {
  await page.evaluate(([x, y, ring]) => {
    let p = document.getElementById("sw-demo-pointer");
    if (!p) {
      p = document.createElement("div");
      p.id = "sw-demo-pointer";
      p.style.cssText = "position:fixed;z-index:2147483647;pointer-events:none;width:44px;height:44px;margin:-6px 0 0 -6px";
      p.innerHTML = '<svg width="44" height="44" viewBox="0 0 24 24"><path d="M5 3l14 8-6 1.6L10 19z" fill="#111" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg><div class="r" style="position:absolute;left:-14px;top:-14px;width:40px;height:40px;border-radius:50%;border:4px solid #e0342c;opacity:0"></div>';
      document.body.appendChild(p);
    }
    p.style.left = x + "px";
    p.style.top = y + "px";
    (p.querySelector(".r") as HTMLElement).style.opacity = ring ? "1" : "0";
  }, [x, y, ring] as [number, number, boolean]);
}
async function clickWithPointer(target: ReturnType<typeof page.locator>) {
  await target.scrollIntoViewIfNeeded();
  const b = (await target.boundingBox())!;
  const to = { x: b.x + Math.min(b.width / 2, 120), y: b.y + b.height / 2 };
  for (let i = 1; i <= 8; i++) {
    await pointer(cur.x + ((to.x - cur.x) * i) / 8, cur.y + ((to.y - cur.y) * i) / 8);
    await page.waitForTimeout(40);
    await shot();
  }
  cur = to;
  await pointer(to.x, to.y, true);
  await hold(350);
  await target.click();
  await pointer(to.x, to.y, false);
}

await page.goto(url, { waitUntil: "networkidle" });
log("first screen");
await hold(4500);

await pointer(cur.x, cur.y);
mark("toPaste");
await clickWithPointer(page.getByRole("link", { name: "Paste your own" }));
await page.waitForTimeout(900);
const box = page.getByLabel("AI answer with source links");
await box.fill("");
await hold(900);
await box.focus();
await page.keyboard.insertText(answer);
mark("pasted");
await box.evaluate((el) => { el.scrollTop = 0; });
log("pasted");
await hold(3500);

const before = await page.evaluate(() => document.querySelector(".sw-window")?.textContent ?? "");
mark("toCheck");
await clickWithPointer(page.getByRole("button", { name: "Check the sources" }));
mark("checkPressed");
log("check pressed");
const until = Date.now() + 120_000;
for (;;) {
  await shot();
  const done = await page.evaluate((prev) => {
    const t = document.querySelector(".sw-window")?.textContent ?? "";
    return t !== prev && !/Opening every link/.test(t) && /\d+ citations?:/.test(t);
  }, before);
  if (done || Date.now() > until) break;
  await page.waitForTimeout(150);
}
mark("result");
log("result");
await pointer(-100, -100);
const summary = page.getByText(/^\d+ citations?:/).first();
await summary.evaluate((el) => el.scrollIntoView({ block: "start" }));
await page.evaluate(() => window.scrollBy(0, -140));
await page.mouse.move(1100, 500);
await hold(5000);

const cards = await page.locator("li.sw-card").count();
for (let i = 0; i < cards; i++) {
  const top = await page.locator("li.sw-card").nth(i).evaluate((el) => el.getBoundingClientRect().top);
  await wheel(Math.max(0, top - 110));
  await hold(i === 0 ? 4500 : 3800);
}
log("cards read");
const changedTop = await page.getByRole("region", { name: "What changed after each test" }).evaluate((el) => el.getBoundingClientRect().top);
mark("toChanged");
await wheel(Math.max(0, changedTop - 40), 140);
await hold(6000);
await shot();
log("what changed");
await browser.close();

const lines: string[] = [];
for (let i = 0; i < frames.length; i++) {
  const next = i + 1 < frames.length ? frames[i + 1].at : frames[i].at + 40;
  lines.push(`file '${frames[i].file}'`, `duration ${((next - frames[i].at) / 1000).toFixed(3)}`);
}
lines.push(`file '${frames[frames.length - 1].file}'`);
writeFileSync(`${out}/frames.txt`, lines.join("\n") + "\n");
writeFileSync(`${out}/meta.json`, JSON.stringify({ events, at: frames.map((f) => f.at) }, null, 1));
console.log(`${frames.length} frames, ${(frames[frames.length - 1].at / 1000).toFixed(1)}s`);
