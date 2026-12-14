// Does a cited page match what the AI answer says about it? Deterministic comparisons.
import { host, looksLikeHomepage, looksLikeSearchPage, normalizeUrl, site } from "./url";
import { findQuote, normalize, overlap, QuoteMatch } from "./text";
import type { PageFacts } from "./page";

// Publisher names as AI answers write them, mapped to the hosts they publish on.
// Extended as fixtures show new outlets; a name not in the map falls back to fuzzy host matching.
export const OUTLET_HOSTS: Record<string, string[]> = {
  "associated press": ["apnews.com"],
  reuters: ["reuters.com"],
  "usa today": ["usatoday.com"],
  "los angeles times": ["latimes.com"],
  "san francisco chronicle": ["sfchronicle.com"],
  "the globe and mail": ["theglobeandmail.com"],
  "the texas tribune": ["texastribune.org"],
  "mississippi today": ["mississippitoday.org"],
  "the new york times": ["nytimes.com"],
  "the washington post": ["washingtonpost.com"],
  "the wall street journal": ["wsj.com"],
  "the guardian": ["theguardian.com"],
  bbc: ["bbc.com", "bbc.co.uk"],
  "boston globe": ["bostonglobe.com"],
  "the boston globe": ["bostonglobe.com"],
  "national geographic": ["nationalgeographic.com"],
  time: ["time.com"],
  "the atlantic": ["theatlantic.com"],
  "financial times": ["ft.com"],
  "orlando sentinel": ["orlandosentinel.com"],
  "the economist": ["economist.com"],
  "new york post": ["nypost.com"],
  "fox news": ["foxnews.com"],
  "the intercept": ["theintercept.com"],
  "texas tribune": ["texastribune.org"],
  "politico": ["politico.com"],
  "axios": ["axios.com"],
  "yahoo news": ["yahoo.com", "news.yahoo.com"],
  msn: ["msn.com"],
  npr: ["npr.org"],
  "bbc news": ["bbc.com", "bbc.co.uk"],
  "cbs news": ["cbsnews.com"],
  "abc news": ["abcnews.go.com", "abcnews.com"],
  "pbs news": ["pbs.org"],
  "pbs newshour": ["pbs.org"],
  "al jazeera": ["aljazeera.com"],
  propublica: ["propublica.org"],
  calmatters: ["calmatters.org"],
  aol: ["aol.com"],
};

export const AGGREGATOR_HOSTS = ["yahoo.com", "news.yahoo.com", "msn.com", "aol.com", "newsbreak.com", "flipboard.com", "inkl.com", "pressreader.com", "ground.news", "archive.ph", "archive.org", "headtopics.com", "newsnow.co.uk", "dnyuz.com", "biztoc.com"];

function canonName(s: string): string {
  return normalize(s).replace(/^the /, "").replace(/[^a-z0-9 ]/g, "").trim();
}

function subsequence(short: string, long: string): boolean {
  let i = 0;
  for (const ch of long) if (ch === short[i]) i++;
  return i === short.length;
}

/** "NBC Los Angeles" -> "nbcla": all-caps words kept whole, other words by their first letter. */
function acronym(name: string): string {
  return name
    .split(/\s+/)
    .filter((w) => w && !/^(the|of|and|&)$/i.test(w))
    .map((w) => (/^[A-Z0-9]{2,}$/.test(w) ? w : w[0]))
    .join("")
    .toLowerCase();
}

export function hostsFor(outlet: string): string[] {
  const n = normalize(outlet);
  const hit = OUTLET_HOSTS[n] ?? OUTLET_HOSTS[n.replace(/^the /, "")] ?? OUTLET_HOSTS["the " + n];
  return hit ?? [];
}

/** Does this page belong to the outlet the answer names? */
export function publisherMatches(claimed: string, facts: PageFacts): "yes" | "no" | "unknown" {
  // "Al Jazeera and NPR report": the page may be any one of the outlets the sentence names.
  const parts = claimed.split(/\s*(?:,|;|\band\b|\bor\b|&)\s*/i).map((x) => x.replace(/^the\s+/i, "").trim()).filter((x) => x.length >= 2);
  if (parts.length > 1) {
    const whole = onePublisher(claimed, facts);
    if (whole === "yes") return "yes"; // "Democrat and Chronicle" is one outlet
    const each = parts.map((x) => onePublisher(x, facts));
    return each.includes("yes") ? "yes" : each.every((x) => x === "no") ? "no" : whole;
  }
  return onePublisher(claimed, facts);
}

function onePublisher(claimed: string, facts: PageFacts): "yes" | "no" | "unknown" {
  // "Mortgage Professional America (MPA)": either the name or its bracketed short form may match.
  const m = claimed.match(/^(.+?)\s*\(([^()]{2,40})\)\s*$/);
  if (!m) return matchesOne(claimed, facts);
  const both = [matchesOne(m[1], facts), matchesOne(m[2], facts)];
  return both.includes("yes") ? "yes" : both.includes("no") ? "no" : "unknown";
}

function matchesOne(claimed: string, facts: PageFacts): "yes" | "no" | "unknown" {
  const h = host(facts.url);
  const known = hostsFor(claimed);
  if (known.length) return known.some((k) => h === k || h.endsWith("." + k)) ? "yes" : "no";
  if (facts.publisher && canonName(facts.publisher) === canonName(claimed)) return "yes";
  const squashed = canonName(claimed).replace(/ /g, "");
  const hostFlat = h.replace(/[^a-z0-9]/g, "");
  if (squashed.length >= 4 && hostFlat.includes(squashed)) return "yes";
  // "Eater Los Angeles" on la.eater.com: the outlet's distinctive word is the host's brand label.
  const brand = h.split(".").slice(-2, -1)[0] ?? "";
  if (squashed.length >= 2 && brand === squashed) return "yes"; // NPR on npr.org
  if (brand.length >= 4 && canonName(claimed).split(" ").includes(brand)) return "yes";
  if (facts.publisher && acronym(facts.publisher) === squashed) return "yes"; // NBCLA = NBC Los Angeles
  const initials = acronym(claimed);
  if (initials.length >= 3 && brand.startsWith(initials)) return "yes"; // Mortgage Professional America on mpamag.com
  // A short form spelled through the site's own name: NBCLA on nbclosangeles.com.
  if (squashed.length >= 4 && brand.startsWith(squashed.slice(0, 2)) && subsequence(squashed, brand)) return "yes";
  if (facts.publisher) return overlap(claimed, facts.publisher) >= 0.8 ? "yes" : "no";
  return "unknown";
}

export function sameDay(a: string | null, b: string | null): "yes" | "no" | "unknown" {
  if (!a || !b) return "unknown";
  const db = new Date(b);
  // "November 22" has no year, and Date would read it as 2001: use the page's year.
  const da = new Date(/\b\d{4}\b/.test(a) || isNaN(+db) ? a : `${a.replace(/\./g, "")} ${db.getUTCFullYear()}`);
  if (isNaN(+da) || isNaN(+db)) return "unknown";
  return Math.abs(+da - +db) <= 36 * 3600 * 1000 ? "yes" : "no"; // one calendar day either side covers time zones
}

export type CitationClaim = {
  link: string;
  outlet?: string | null;
  headline?: string | null;
  date?: string | null;
  quote?: string | null; // words the answer presents as coming from this source
};

export type CitationCheck = {
  link: string;
  fetched: boolean;
  kind: "article" | "error" | "homepage" | "search" | "copy" | "unreachable" | "paper";
  outlet: "yes" | "no" | "unknown";
  headline: number | null; // share of the claimed headline's words found in the page's headline
  date: "yes" | "no" | "unknown";
  quote: QuoteMatch | null;
  copyOf: string | null; // the original this page is a copy of, when known
  verdict: "holds" | "wrong" | "couldn't verify";
  reasons: string[];
};

/**
 * The same article on another domain of the same outlet (the-independent.com and independent.co.uk):
 * the path is the same, and the page names the outlet whose domain the canonical is on.
 */
function sameOutletMirror(facts: PageFacts): boolean {
  if (!facts.canonical || !facts.publisher) return false;
  let a: URL, b: URL;
  try {
    a = new URL(facts.url);
    b = new URL(facts.canonical);
  } catch {
    return false;
  }
  const path = (p: string) => p.replace(/\/+$/, "");
  if (path(a.pathname) !== path(b.pathname) || path(a.pathname).split("/").filter(Boolean).length < 2) return false;
  const ch = host(facts.canonical);
  const known = hostsFor(facts.publisher);
  if (known.length) return known.some((k) => ch === k || ch.endsWith("." + k));
  const brand = normalize(facts.publisher).replace(/^the /, "").replace(/[^a-z0-9]/g, "");
  return brand.length >= 4 && ch.replace(/[^a-z0-9]/g, "").includes(brand);
}

/** Combine the page's own facts with the claim. `facts` is null when the page couldn't be fetched. */
export function checkCitation(raw: CitationClaim, facts: PageFacts | null): CitationCheck {
  // "a philanthropy newsletter" describes a source; it doesn't name one.
  // "A local newsletter", "News outlets", "multiple sources": a description, not a named outlet.
  const generic = (o: string) =>
    /^(an?|one|this|that|some|several|local|another|many|multiple|various)\s/i.test(o) ||
    /^((news|local|national|media|press)\s+)?(outlets?|media|reports?|sources?|publications?|coverage|press|news|journalists?|reporters?)$/i.test(o);
  const named = raw.outlet?.trim() && !generic(raw.outlet.trim()) ? raw.outlet.trim() : null;
  const claim: CitationClaim = { ...raw, outlet: named, headline: raw.headline?.trim() || null, quote: raw.quote?.trim() || null };
  const link = normalizeUrl(claim.link);
  const reasons: string[] = [];
  if (looksLikeSearchPage(link)) {
    return { link, fetched: Boolean(facts), kind: "search", outlet: "unknown", headline: null, date: "unknown", quote: null, copyOf: null, verdict: "wrong", reasons: ["links to a search or AI page, not an article"] };
  }
  if (!facts) {
    return { link, fetched: false, kind: "unreachable", outlet: "unknown", headline: null, date: "unknown", quote: null, copyOf: null, verdict: "couldn't verify", reasons: ["page could not be opened"] };
  }
  if (facts.isErrorPage) {
    return { link, fetched: true, kind: "error", outlet: "unknown", headline: null, date: "unknown", quote: null, copyOf: null, verdict: "wrong", reasons: ["link leads to an error page"] };
  }
  if (looksLikeHomepage(link) || looksLikeHomepage(facts.url)) {
    reasons.push("link leads to a homepage or section page, not the article");
    return { link, fetched: true, kind: "homepage", outlet: claim.outlet ? publisherMatches(claim.outlet, facts) : "unknown", headline: null, date: "unknown", quote: null, copyOf: null, verdict: "wrong", reasons };
  }

  const h = host(facts.url);
  const canonHost = facts.canonical ? host(facts.canonical) : "";
  let copyOf: string | null = null;
  const mirror = sameOutletMirror(facts);
  if (canonHost && site(canonHost) !== site(h) && !facts.isAmp && !mirror) copyOf = facts.canonical;
  if (!copyOf && AGGREGATOR_HOSTS.some((a) => h === a || h.endsWith("." + a))) {
    // An aggregator also runs its own articles: a page is a copy only if it names a source (a credit
    // line, a provider link) or a publisher other than the aggregator itself.
    const brand = h.split(".").slice(-2, -1)[0] ?? "";
    const own = facts.publisher !== null && normalize(facts.publisher).replace(/[^a-z0-9 ]/g, "").split(" ")[0] === brand;
    copyOf = facts.originallyAppeared ?? facts.providerLink ?? (facts.publisher ? (own ? null : facts.publisher) : "another outlet");
  }
  if (!copyOf && facts.originallyAppeared && publisherMatches(facts.originallyAppeared, facts) === "no") copyOf = facts.originallyAppeared;

  const outlet = claim.outlet ? publisherMatches(claim.outlet, facts) : "unknown";
  const headline = claim.headline && facts.headline ? overlap(claim.headline, facts.headline) : null;
  const date = sameDay(claim.date ?? null, facts.published);
  const quote = claim.quote ? findQuote(claim.quote, facts.text) : null;

  let wrong = false;
  if (outlet === "no") {
    wrong = true;
    reasons.push(`page is on ${h}, not ${claim.outlet}`);
  }
  if (copyOf && outlet === "yes") {
    // The outlet's own page carrying a story that first ran elsewhere: the link is right,
    // and the reader may want the original.
    reasons.push(`this outlet republished the story; it first ran at ${copyOf}`);
    copyOf = null;
  } else if (copyOf) {
    wrong = true;
    reasons.push(`page is a copy; original: ${copyOf}`);
  }
  if (quote && quote.kind === "absent") {
    wrong = true;
    reasons.push("quoted words are not on this page");
  }
  if (quote && quote.kind === "altered") reasons.push(`quote differs from the page (similarity ${quote.similarity})`);
  if (headline !== null && headline < 0.5) reasons.push("headline differs from the page's headline");
  if (date === "no") reasons.push(`date differs (page: ${facts.published})`);

  return { link, fetched: true, kind: copyOf ? "copy" : "article", outlet, headline, date, quote, copyOf, verdict: wrong ? "wrong" : "holds", reasons };
}
