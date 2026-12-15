// When a citation is wrong, look for the article it should have cited. First the links the copy
// itself names as its source (its canonical link, Yahoo's provider link), then a
// search of the claimed outlet's site for the quoted words, the answer's headline or the copy's
// headline. A candidate is kept only if Says Who's own checks pass on it: right outlet, an article
// page that isn't itself a copy, and the same story (quote on the page, or the same headline).
import { openCited, Fetched } from "./fetch";
import { checkCitation, CitationClaim, hostsFor } from "./match";
import type { PageFacts } from "./page";
import { findQuote, overlap } from "./text";
import { host, normalizeUrl, site } from "./url";

export type Original = { link: string; headline: string | null; matchedBy: "quote" | "headline" | "source link" | "first author, year and topic" };

export type OriginalDeps = {
  search: (query: string, domains: string[]) => Promise<string[]>;
  open: (link: string, budgetMs: number) => Promise<Fetched>;
};

async function tavily(query: string, domains: string[], key: string): Promise<string[]> {
  const r = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "content-type": "application/json" },
    body: JSON.stringify({ query: query.slice(0, 380), max_results: 5, ...(domains.length ? { include_domains: domains } : {}) }),
    signal: AbortSignal.timeout(6_000),
  });
  if (!r.ok) return [];
  const d = await r.json();
  return (d.results ?? []).map((x: { url: string }) => x.url).filter((u: string) => /^https?:\/\//.test(u));
}

function liveDeps(): OriginalDeps | null {
  const key = process.env.TAVILY_API_KEY;
  return {
    search: key ? (q, domains) => tavily(q, domains, key) : async () => [],
    open: (link, budgetMs) => openCited(link, { timeoutMs: 8_000, budgetMs }),
  };
}

const SAME_HEADLINE = 0.8;
const MAX_OPENED = 4;
const MIN_QUOTE_WORDS = 6;
const NOT_AN_ARTICLE = /\/(watch|live|livestream|video|videos|tag|tags|topic|topics|section|category|author|authors|search)(\/|$)/i;

/** The same story: the headlines match, or sentences of the copy are on the candidate page. */
export function sameStory(copy: PageFacts, found: PageFacts): boolean {
  if (copy.headline && found.headline && Math.max(overlap(copy.headline, found.headline), overlap(found.headline, copy.headline)) >= SAME_HEADLINE) return true;
  const sentences = copy.text
    .split(/(?<=[.!?])\s+|\n/)
    .map((x) => x.trim())
    .filter((x) => x.split(/\s+/).length >= 12 && x.split(/\s+/).length <= 60);
  const picks = sentences.slice(1, 5);
  return picks.length > 0 && picks.filter((x) => findQuote(x, found.text).kind !== "absent").length >= Math.min(2, picks.length);
}

/**
 * @param page what Says Who read on the wrong page (its canonical link and headline), if anything.
 */
export async function findOriginal(claim: CitationClaim, page: PageFacts | null, deadline = Date.now() + 12_000, deps: OriginalDeps | null = liveDeps()): Promise<Original | null> {
  if (!deps) return null;
  const tried = new Set([normalizeUrl(claim.link)]);
  let opened = 0;

  // Is this page the same story, on the right outlet, and not a copy itself?
  async function accept(link: string, via: "source" | "search"): Promise<Original | null> {
    // Live streams, video pages and topic pages aren't the article an answer should cite.
    if (NOT_AN_ARTICLE.test(new URL(link).pathname)) return null;
    const f = await deps!.open(link, Math.max(500, deadline - Date.now()));
    if (!f.facts || f.facts.isErrorPage) return null;
    // A source link the copy names is the original even when the answer misquoted it, so the
    // quote isn't required there; the copy and the candidate must be the same story instead.
    const c = checkCitation({ ...claim, quote: via === "source" ? null : claim.quote, link }, f.facts);
    if (c.verdict !== "holds" || c.kind !== "article") return null;
    if (claim.outlet && c.outlet !== "yes") return null;
    // With no outlet named, a search hit must at least be a dated news article.
    if (via === "search" && !claim.outlet && !f.facts.published) return null;
    const found = f.facts.headline;
    let by: "quote" | "headline" | null = null;
    if (via === "source") by = page && sameStory(page, f.facts) ? "headline" : null;
    // A few words ("28 days ago") are on many pages: a quote picks the original only when long.
    else if (claim.quote && claim.quote.split(/\s+/).length >= MIN_QUOTE_WORDS) by = c.quote && c.quote.kind !== "absent" ? "quote" : null;
    else if (claim.headline) by = c.headline !== null && c.headline >= SAME_HEADLINE ? "headline" : null;
    else if (page) by = sameStory(page, f.facts) ? "headline" : null;
    if (!by) return null;
    return { link: c.link, headline: found, matchedBy: via === "source" ? "source link" : by };
  }

  // 1. The links the wrong page names as its source: its canonical link when that is on another
  // site, then the source links the page reader found (at most two opened).
  const fromPage = [page?.canonical && site(host(page.canonical)) !== site(host(claim.link)) ? page.canonical : null, ...(page?.sourceLinks ?? [])]
    .filter((u): u is string => Boolean(u) && /^https?:\/\//.test(u!))
    .filter((u) => !tried.has(normalizeUrl(u)) && tried.add(normalizeUrl(u)))
    .slice(0, 2);
  for (const link of fromPage) {
    if (Date.now() > deadline - 1000) return null;
    opened++;
    const o = await accept(link, "source").catch(() => null);
    if (o) return o;
  }

  // 2. Search the outlet's site for the quoted words, the answer's headline, then the copy's headline.
  const domains = claim.outlet ? hostsFor(claim.outlet) : [];
  const queries = [...new Set([claim.quote ? `"${claim.quote.split(/\s+/).slice(0, 25).join(" ")}"` : null, claim.headline, page?.headline].filter(Boolean) as string[])];
  for (const q of queries) {
    if (Date.now() > deadline - 2000) break;
    const hits = await deps.search(q + (claim.outlet && !domains.length ? ` ${claim.outlet}` : ""), domains).catch(() => [] as string[]);
    for (const link of hits) {
      if (tried.has(normalizeUrl(link))) continue;
      tried.add(normalizeUrl(link));
      if (opened++ >= MAX_OPENED || Date.now() > deadline - 1000) return null;
      const o = await accept(link, "search").catch(() => null);
      if (o) return o;
    }
  }
  return null;
}
