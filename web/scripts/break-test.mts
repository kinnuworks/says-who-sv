// Break test of the main claim: try to make Says Who call a right link wrong, or a wrong link
// right. Built from the forward test's real articles, whose original link is known (the feed's own
// canonical link). Every case is a real, live URL; nothing is mocked.
//   npx tsx --env-file=.env.local scripts/break-test.mts ../.kit/live/sample.jsonl ../.kit/eval/break.jsonl
import fs from "node:fs";
import { checkCitations } from "../src/lib/check/run";
import { site } from "../src/lib/check/url";

type Row = { outlet: string; original: string; cited: string; excerpt: string };
const [inFile, outFile] = process.argv.slice(2);
const rows: Row[] = fs.readFileSync(inFile, "utf8").trim().split("\n").map((l) => JSON.parse(l));
const isArticle = (u: string) => new URL(u).pathname.split("/").filter(Boolean).length >= 2;
// The quote: the excerpt's opening words up to a sentence end, at least 8 words ("U.S." is not a sentence).
function firstSentence(t: string): string {
  const w = t.replace(/["“”]/g, "'").split(/\s+/);
  let n = 8;
  while (n < Math.min(w.length, 30) && !/[.!?]$/.test(w[n - 1])) n++;
  return w.slice(0, n).join(" ");
}
// Where a changed link really lands: some sites find articles by an ID and redirect the rest.
async function landsOn(url: string): Promise<string | null> {
  try {
    const r = await fetch(url, { redirect: "follow", headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10_000) });
    if (r.status >= 400) return null;
    const canon = (await r.text()).match(/<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']+)/i)?.[1];
    return canon ?? r.url;
  } catch {
    return null;
  }
}
const same = (a: string, b: string) => a.replace(/^https?:\/\/(www\.)?/, "").replace(/[/?#].*$|\/$/, "") === b.replace(/^https?:\/\/(www\.)?/, "").replace(/[/?#].*$|\/$/, "") && new URL(a).pathname.replace(/\/$/, "") === new URL(b.startsWith("http") ? b : "https://" + b).pathname.replace(/\/$/, "");
const SHORT: Record<string, string> = { "CBS News": "CBS", "BBC News": "BBC", "ABC News": "ABC", "PBS News": "PBS" };

type Case = { kind: "right" | "wrong"; name: string; sentence: string; link: string; outlet: string };
const cases: Case[] = [];
const originals = [...new Map(rows.filter((r) => isArticle(r.original)).map((r) => [r.original, r])).values()];
for (const r of originals) {
  const quote = firstSentence(r.excerpt);
  const say = (outlet: string) => `According to ${outlet}, "${quote}"`;
  const o = new URL(r.original.startsWith("http") ? r.original : "https://" + r.original);
  const www = new URL(o.href);
  if (!www.hostname.startsWith("www.") && www.hostname.split(".").length === 2) www.hostname = "www." + www.hostname;
  const add = (kind: Case["kind"], name: string, link: string, outlet = r.outlet) => cases.push({ kind, name, sentence: say(outlet), link, outlet: r.outlet });
  // Right links, written the ways engines and readers really pass them around.
  add("right", "original", www.href);
  add("right", "tracking parameters (as ChatGPT search adds)", `${www.href}${www.search ? "&" : "?"}utm_source=chatgpt.com`);
  add("right", "text fragment (as Google adds)", `${www.href}#:~:text=${encodeURIComponent(quote.split(" ").slice(0, 4).join(" "))}`);
  add("right", "http and no www", www.href.replace("https://www.", "http://"));
  if (SHORT[r.outlet]) add("right", "outlet named in short form", www.href, SHORT[r.outlet]);
  // Wrong links: each looks like a citation of this article but is not the original.
  if (r.cited && site(new URL(r.cited).hostname) !== site(o.hostname)) add("wrong", "the copy the engine really cited", r.cited);
  add("wrong", "the outlet's homepage", `${www.origin}/`);
  const changed = www.href.replace(/[^/]+\/?$/, (m) => "says-who-break-" + m);
  const lands = await landsOn(changed);
  if (lands && same(lands, www.href)) add("right", "changed link the site redirects to the original", changed);
  else add("wrong", "the article's link with its last part changed", changed);
  const other = originals.find((x) => x !== r && x.outlet === r.outlet);
  if (other) add("wrong", "another article from the same outlet", other.original.startsWith("http") ? other.original : "https://" + other.original);
  const otherOutlet = originals.find((x) => x.outlet !== r.outlet)?.outlet;
  if (otherOutlet) add("wrong", "credited to a different outlet", www.href, otherOutlet);
  add("wrong", "an Internet Archive copy", `https://web.archive.org/web/2026/${www.href}`);
}

const out = fs.createWriteStream(outFile);
const tally = { right: { holds: 0, wrong: 0, unverified: 0 }, wrong: { holds: 0, wrong: 0, unverified: 0 } };
for (let i = 0; i < cases.length; i += 12) {
  const batch = cases.slice(i, i + 12);
  const r = await checkCitations(batch.map(({ sentence, link }) => ({ sentence, link })));
  batch.forEach((c, j) => {
    const got = r.citations[j];
    const v = got.check.verdict === "holds" ? "holds" : got.check.verdict === "wrong" ? "wrong" : "unverified";
    tally[c.kind][v]++;
    out.write(JSON.stringify({ ...c, verdict: got.check.verdict, kindFound: got.check.kind, reasons: got.check.reasons, readOutlet: got.outlet ?? null }) + "\n");
    const bad = (c.kind === "right" && v === "wrong") || (c.kind === "wrong" && v === "holds");
    if (bad) console.log("BROKE:", c.kind, "|", c.name, "|", c.link.slice(0, 90), "|", v, got.check.reasons.join("; ").slice(0, 120));
  });
}
out.end();
console.log(JSON.stringify({ cases: cases.length, originals: originals.length, ...tally }));
