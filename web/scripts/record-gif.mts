// Records the README GIF from the live app: the first screen's checked answer,
// then the real paper answer and its cards. Usage:
//   npx tsx scripts/record-gif.mts <out-dir> [url]
import { chromium } from "@playwright/test";

const out = process.argv[2];
const url = process.argv[3] ?? "https://says-who-sv.vercel.app";
if (!out) throw new Error("usage: record-gif.mts <out-dir> [url]");

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1280, height: 760 },
  recordVideo: { dir: out, size: { width: 1280, height: 760 } },
});
const page = await context.newPage();
await page.goto(url, { waitUntil: "networkidle" });
await page.waitForTimeout(3000);
const picker = page.getByRole("group", { name: "Real answers to try" }).or(page.locator('[aria-label="Real answers to try"]'));
await picker.getByRole("button", { name: "Papers: blue light and sleep" }).click();
await page.waitForTimeout(2500);
for (let i = 0; i < 6; i++) {
  await page.mouse.move(900, 500);
  await page.mouse.wheel(0, 180);
  await page.waitForTimeout(700);
}
await page.waitForTimeout(2500);
await context.close();
await browser.close();
