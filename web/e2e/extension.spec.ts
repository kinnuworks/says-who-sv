// The Chrome extension on an answer page: finds each cited link and its sentence, sends them to
// the checker running locally, and badges every link in place.
import { chromium, expect, test } from "@playwright/test";
import path from "node:path";
import fs from "node:fs";

// Runs inside the extension's service worker, where chrome.* exists.
declare const chrome: any; // eslint-disable-line @typescript-eslint/no-explicit-any

const SRC = path.resolve(__dirname, "../../extension");

// A toolbar click grants activeTab, which a test can't do. The test copy of the extension asks
// for the fixture's host instead; every file the user installs is otherwise the same.
function testCopy(dir: string): string {
  fs.cpSync(SRC, dir, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8"));
  m.host_permissions.push("https://answers.test/*");
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(m));
  return dir;
}
const FIXTURE = fs.readFileSync(path.join(__dirname, "fixtures/answer.html"), "utf8");

test("extension badges each citation on an answer page", async ({ baseURL }, testInfo) => {
  const EXT = testCopy(testInfo.outputPath("ext"));
  const context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    args: [`--disable-extensions-except=${EXT}`, `--load-extension=${EXT}`],
    recordVideo: { dir: testInfo.outputPath("video") },
  });
  try {
    let [worker] = context.serviceWorkers();
    if (!worker) worker = await context.waitForEvent("serviceworker");
    await worker.evaluate((api) => chrome.storage.sync.set({ api }), baseURL!);

    const page = await context.newPage();
    await page.route("https://answers.test/**", (r) => r.fulfill({ contentType: "text/html", body: FIXTURE }));
    await page.goto("https://answers.test/search?q=palisades");

    // What the toolbar button does, run from the service worker against this tab.
    await worker.evaluate(async () => {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      await chrome.scripting.insertCSS({ target: { tabId: tab.id! }, files: ["badge.css"] });
      await chrome.scripting.executeScript({ target: { tabId: tab.id! }, files: ["extract.js", "content.js"] });
    });

    const panel = page.locator("#says-who-panel");
    await expect(panel).toContainText("3 citations, 2 wrong, 1 hold", { timeout: 90_000 });
    await expect(page.locator(".says-who-badge")).toHaveCount(3);
    await expect(page.locator(".says-who-wrong")).toHaveCount(2);
    await expect(page.locator(".says-who-holds")).toHaveCount(1);
    await page.screenshot({ path: testInfo.outputPath("extension.png") });
  } finally {
    await context.close();
  }
});

test("on a Google AI Overview, each link gets the sentence it cites", async ({ page }) => {
  const html = fs.readFileSync(path.join(__dirname, "fixtures/google-aio.html"), "utf8");
  await page.route("https://www.google.com/**", (r) => r.fulfill({ contentType: "text/html", body: html }));
  await page.goto("https://www.google.com/search?q=north+pier");
  await page.addScriptTag({ path: path.join(SRC, "extract.js") });
  const found: { sentence: string; link: string }[] = await page.evaluate(() =>
    (window as unknown as { saysWhoExtract: (d: Document) => { sentence: string; link: string }[] }).saysWhoExtract(document).map(({ sentence, link }) => ({ sentence, link })),
  );
  const by = (link: string) => found.filter((f) => f.link === link).map((f) => f.sentence);
  // An inline outlet name stays in its sentence, and a link in a small span still gets the whole sentence.
  expect(by("https://harbourboard.example/notices/n12")).toContain("Port officials said this week that the north pier will reopen on Monday, prompting the Harbour Board to issue its first ferry notice in a year.");
  expect(by("https://coasttv.com/article/pier")).toContain("Key takeaways from coverage across outlets like Harbour Herald and Coast TV:");
  // A citation chip's own label is not part of the sentence.
  expect(by("https://harbourherald.com/news/pier-cost")).toEqual(["Repair cost: The board said the decking repairs cost two million dollars over six weeks."]);
  // Abbreviations don't end a sentence.
  expect(by("https://coasttv.com/article/pier-ferries")).toEqual(["Reopening: The Port's chair Sam F. Ortega Jr. and harbour master Lee Tan said ferries resume at seven on Monday."]);
  // "p.m." doesn't end a sentence either.
  expect(by("https://coasttv.com/article/late-ferries")).toEqual(["Late sailings: Evening ferries leave at 9:30 p.m. ET on weekdays from the north pier."]);
  // A news card in the answer: its headline, age and outlet, kept apart and whole.
  expect(by("https://harbourherald.com/news/ferries-return")).toEqual(["Ferries return to the north pier. Here is the timetable 4 hours ago Harbour Herald"]);
  // The source panel beside the answer is not a citation.
  expect(found.map((f) => f.link)).not.toContain("https://harbourboard.example/notices");
});

test("on DuckDuckGo's Search Assist, a chip row cites the paragraph above it", async ({ page }) => {
  const html = fs.readFileSync(path.join(__dirname, "fixtures/ddg-assist.html"), "utf8");
  await page.route("https://duckduckgo.com/**", (r) => r.fulfill({ contentType: "text/html", body: html }));
  await page.goto("https://duckduckgo.com/?q=north+pier&assist=true");
  await page.addScriptTag({ path: path.join(SRC, "extract.js") });
  const found: { sentence: string; link: string }[] = await page.evaluate(() =>
    (window as unknown as { saysWhoExtract: (d: Document) => { sentence: string; link: string }[] }).saysWhoExtract(document).map(({ sentence, link }) => ({ sentence, link })),
  );
  const by = (link: string) => found.filter((f) => f.link === link).map((f) => f.sentence);
  // A domain chip after a paragraph cites its last sentence.
  expect(by("https://harbourherald.com/news/pier-reopens")).toEqual(["The decision followed a safety review of the decking."]);
  // A row holding only chips cites the paragraph above it, never the chips' own labels.
  const paragraph = "The board said repairs to the decking took six weeks. Ferries resume at seven on Monday morning.";
  expect(by("https://harbourboard.example/")).toEqual([paragraph]);
  expect(by("https://coasttv.com/topics/harbour")).toEqual([paragraph]);
  // Two chips side by side: the second chip's label is not sentence text either.
  expect(by("https://harbourherald.com/news/tickets")).toEqual(["Tickets go on sale at noon."]);
  expect(by("https://coasttv.com/article/tickets")).toEqual(["Tickets go on sale at noon."]);
  // A chip row under a section cites the section's text, not its heading.
  const section = "The board meets on Friday. It will publish the ferry timetable after the meeting.";
  expect(by("https://harbourherald.com/news/board-meets")).toEqual([section]);
  expect(by("https://coasttv.com/article/board")).toEqual([section]);
  // Ordinary search results under the answer are not citations, nor is the engine's own chat link.
  expect(found.map((f) => f.link)).not.toContain("https://coasttv.com/");
  expect(found.map((f) => f.link)).not.toContain("https://duck.ai/chat");
  expect(found).toHaveLength(7);
});
