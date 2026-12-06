// When a citation is wrong, look for the article it should have cited: search the claimed
// outlet's own site for the quoted words or the headline, open each candidate, and keep one only
// if Says Who's own checks pass on it (right outlet, quote or headline really on the page).
import { openCited } from "./fetch";
import { checkCitation, CitationClaim, hostsFor } from "./match";
import { host } from "./url";

export type Original = { link: string; headline: string | null; matchedBy: "quote" | "headline" };

async function search(query: string, domains: string[], key: string): Promise<string[]> {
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

export async function findOriginal(claim: CitationClaim, pageHeadline: string | null, deadline = Date.now() + 12_000, key = process.env.TAVILY_API_KEY): Promise<Original | null> {
  if (!key) return null;
  let opened = 0;
  const domains = claim.outlet ? hostsFor(claim.outlet) : [];
  const queries = [claim.quote ? `"${claim.quote.split(/\s+/).slice(0, 25).join(" ")}"` : null, claim.headline ?? pageHeadline].filter(Boolean) as string[];
  const tried = new Set([host(claim.link)]);
  for (const q of queries) {
    if (Date.now() > deadline - 2000) break;
    const hits = await search(q + (claim.outlet && !domains.length ? ` ${claim.outlet}` : ""), domains, key).catch(() => []);
    for (const link of hits) {
      if (tried.has(link)) continue;
      tried.add(link);
      // At most 4 candidates per citation, inside the citation's time budget.
      if (opened++ >= 4 || Date.now() > deadline - 1000) return null;
      const f = await openCited(link, { timeoutMs: 8_000, budgetMs: Math.max(500, deadline - Date.now()) });
      if (!f.facts) continue;
      const c = checkCitation({ ...claim, link }, f.facts);
      if (c.verdict !== "holds" || c.kind !== "article") continue;
      if (claim.outlet && c.outlet !== "yes") continue;
      if (claim.quote && c.quote && c.quote.kind !== "absent") return { link: c.link, headline: f.facts.headline, matchedBy: "quote" };
      if (!claim.quote && c.headline !== null && c.headline >= 0.8) return { link: c.link, headline: f.facts.headline, matchedBy: "headline" };
    }
  }
  return null;
}
