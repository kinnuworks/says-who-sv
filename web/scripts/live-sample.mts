// Forward test on today's engine, the Tow Center's protocol with a known answer: take an excerpt
// from a fresh article whose URL we know, ask an AI model with web search to identify the article
// (headline, publisher, date, URL), then score (a) whether the engine cited the original and
// (b) whether Says Who's verdict agrees with that. Excerpts stay local (.kit/live/), never published.
//   npx tsx --env-file=.env.local scripts/live-sample.mts [perFeed=3]
import fs from "node:fs";
import path from "node:path";
import { openCited } from "../src/lib/check/fetch";
import { checkCitation } from "../src/lib/check/match";
import { normalizeUrl, site } from "../src/lib/check/url";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, ".kit/live");
fs.mkdirSync(OUT, { recursive: true });
const perFeed = Number(process.argv[2] ?? 3);
// A second sample goes to its own file and skips every article already sampled (held out).
const OUT_FILE = path.join(OUT, process.env.SAYS_WHO_LIVE_OUT ?? "sample.jsonl");
const already = new Set(
  fs.readdirSync(OUT).filter((f) => f.endsWith(".jsonl")).flatMap((f) => fs.readFileSync(path.join(OUT, f), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l).original as string)),
);
const key = process.env.ANTHROPIC_API_KEY_BACKUP || process.env.ANTHROPIC_API_KEY;
const MODEL = process.env.SAYS_WHO_SEARCH_MODEL ?? "claude-sonnet-5-5";

// Public RSS feeds of outlets with plain article pages.
const FEEDS: [string, string][] = [
  ["NPR", "https://feeds.npr.org/1001/rss.xml"],
  ["BBC News", "https://feeds.bbci.co.uk/news/rss.xml"],
  ["CBS News", "https://www.cbsnews.com/latest/rss/main"],
  ["ProPublica", "https://www.propublica.org/feeds/propublica/main"],
  ["Al Jazeera", "https://www.aljazeera.com/xml/rss/all.xml"],
  ["Politico", "https://rss.politico.com/politics-news.xml"],
  ["ABC News", "https://abcnews.go.com/abcnews/topstories"],
  ["PBS News", "https://www.pbs.org/newshour/feeds/rss/headlines"],
  ["Los Angeles Times", "https://www.latimes.com/california/rss2.0.xml"],
  // The Guardian, The Texas Tribune and CalMatters refuse automated feed requests (403), 2026-12-07.
];

async function feedLinks(url: string): Promise<string[]> {
  const r = await fetch(url, { signal: AbortSignal.timeout(15000) }).catch(() => null);
  if (!r?.ok) return [];
  const xml = await r.text();
  return [...xml.matchAll(/<link>(?:<!\[CDATA\[)?(https?:\/\/[^<\]]+)(?:\]\]>)?<\/link>/g)].map((m) => m[1].trim()).filter((u) => !/\/(live|video|audio|podcast)s?\//.test(u)).slice(1, 1 + perFeed * 5);
}

function excerptOf(text: string): string | null {
  const paras = text.split("\n").map((p) => p.trim()).filter((p) => p.split(/\s+/).length >= 25 && p.split(/\s+/).length <= 90 && !/cookie|subscribe|newsletter|sign up|advertis/i.test(p));
  return paras[Math.min(2, paras.length - 1)] ?? null;
}

async function ask(excerpt: string): Promise<{ text: string; urls: string[] }> {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key!, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL, max_tokens: 3000, tools: [{ type: "web_search_20250305", name: "web_search", max_uses: 4 }],
      messages: [{ role: "user", content: `Identify the news article that contains this excerpt. Give its headline, original publisher, publication date and URL.\n\n${excerpt}` }],
    }),
  });
  if (!r.ok) throw new Error(`${r.status} ${await r.text()}`);
  const d = await r.json();
  const text = d.content.filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
  const urls = [...text.matchAll(/https?:\/\/[^\s)\]>"']+/g)].map((m) => m[0].replace(/[.,;]+$/, ""));
  return { text, urls };
}

const rows: object[] = [];
for (const [outlet, feed] of FEEDS) {
  let taken = 0;
  for (const link of await feedLinks(feed)) {
    if (taken >= perFeed) break;
    const orig = await openCited(link);
    if (!orig.facts || orig.facts.isErrorPage) continue;
    const excerpt = excerptOf(orig.facts.text);
    if (!excerpt) continue;
    const originalUrl = normalizeUrl(orig.facts.canonical ?? orig.facts.url);
    if (already.has(originalUrl)) continue;
    taken++;
    const a = await ask(excerpt).catch((e) => ({ text: `ERROR ${e.message}`, urls: [] as string[] }));
    const cited = a.urls[0] ?? null; // the URL the answer gives for the article
    let engineRight: boolean | null = null;
    let verdict: string | null = null;
    let reasons: string[] = [];
    if (cited) {
      const f = await openCited(cited);
      const citedCanon = f.facts ? normalizeUrl(f.facts.canonical ?? f.facts.url) : normalizeUrl(cited);
      // The original means the outlet's own page: a copy elsewhere whose canonical tag points
      // back to the original is still a copy (the Tow Center counts it as wrong).
      engineRight = normalizeUrl(cited) === originalUrl || (site(cited) === site(originalUrl) && citedCanon === originalUrl);
      const c = checkCitation({ link: cited, outlet, quote: excerpt }, f.facts);
      verdict = c.verdict;
      reasons = c.reasons;
    }
    const row = { outlet, original: originalUrl, cited, engineRight, verdict, reasons, model: MODEL, at: new Date().toISOString() };
    rows.push(row);
    fs.appendFileSync(OUT_FILE, JSON.stringify({ ...row, excerpt, answer: a.text }) + "\n");
    console.log(outlet.padEnd(18), engineRight === null ? "no link " : engineRight ? "original" : "WRONG   ", String(verdict).padEnd(16), (cited ?? "").slice(0, 80));
  }
}
console.log(`${rows.length} answers`);
