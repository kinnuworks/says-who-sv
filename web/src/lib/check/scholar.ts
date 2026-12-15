// Scholarly links: a DOI, arXiv or PubMed link is checked against the paper's public record
// (the DOI registry, OpenAlex, Crossref), not against the publisher's page, which often refuses
// automated readers. Code decides every verdict here: does the paper exist, and do the authors,
// year and title the sentence gives match the record.
import { normalize, overlap, words } from "./text";

export type WorkId = { kind: "doi"; doi: string } | { kind: "arxiv"; id: string } | { kind: "pmid"; id: string };

export type Work = {
  title: string;
  year: number | null;
  authors: string[]; // family names, in order
  authorsFull?: string[]; // display names as the record gives them, in order
  venue: string | null;
  abstract: string | null;
  doi: string | null;
  record: string; // the public record we read (OpenAlex or Crossref link)
};

export type Lookup = { status: "found"; work: Work } | { status: "missing"; how: string } | { status: "error"; how: string };

export type Cited = { authors: string[]; etAl: boolean; year: number | null };
export type ScholarClaim = Cited & { title: string | null; venue: string | null; sentence?: string; others?: Cited[] };

export type ScholarCheck = {
  exists: "yes" | "no" | "unknown";
  authors: "yes" | "no" | "unknown";
  year: "yes" | "no" | "unknown";
  title: number | null; // share of the claimed title's words in the real title
  venue: "yes" | "no" | "unknown";
  work: Work | null;
  verdict: "holds" | "wrong" | "couldn't verify";
  reasons: string[];
};

const DOI_RE = /\b(10\.\d{4,9}\/[^\s?#"<>]+)/i;

/** The paper a link points to, if the link names one. */
export function workIdFromLink(link: string): WorkId | null {
  let u: URL;
  try {
    u = new URL(link);
  } catch {
    return null;
  }
  const h = u.hostname.replace(/^www\./, "").toLowerCase();
  let path = u.pathname;
  try {
    path = decodeURIComponent(u.pathname);
  } catch {
    // a stray "%" in the link: read the path as written
  }
  if (h === "arxiv.org" || h === "export.arxiv.org") {
    const m = path.match(/^\/(?:abs|pdf|html)\/((?:\d{4}\.\d{4,5})|(?:[a-z-]+(?:\.[A-Z]{2})?\/\d{7}))(?:v\d+)?(?:\.pdf)?\/?$/i);
    return m ? { kind: "arxiv", id: m[1] } : null;
  }
  if (h === "pubmed.ncbi.nlm.nih.gov") {
    const m = path.match(/^\/(\d{5,9})\/?$/);
    return m ? { kind: "pmid", id: m[1] } : null;
  }
  if (h === "ncbi.nlm.nih.gov") {
    const m = path.match(/^\/pubmed\/(\d{5,9})\/?$/);
    if (m) return { kind: "pmid", id: m[1] };
  }
  const m = h === "doi.org" || h === "dx.doi.org" ? path.slice(1).match(/^(10\.\d{4,9}\/\S+)/) : path.match(DOI_RE);
  if (!m) return null;
  let doi = m[1].replace(/[.,;:\]*_”’"'。，、|>]+$/u, "");
  // A closing bracket that the DOI didn't open belongs to the text around the link.
  while (doi.endsWith(")") && (doi.match(/\(/g) ?? []).length < (doi.match(/\)/g) ?? []).length) doi = doi.slice(0, -1).replace(/[.,;:]+$/, "");
  doi = doi.replace(/\/(?:full|abstract|pdf|epdf|html|meta)$/i, "").replace(/\.(?:pdf|html?)$/i, "");
  // A DOI never climbs out of its own path: these would rewrite the record lookups' URLs.
  if (/(?:^|\/)\.\.(?:\/|$)|[?#\\%\s]/.test(doi)) return null;
  // bioRxiv and medRxiv put the version after the DOI: 10.1101/2020.03.22.002386v1.full
  if (/^10\.1101\//.test(doi)) doi = doi.replace(/v\d+(?:\.full)?(?:\.pdf)?$/i, "");
  return { kind: "doi", doi: doi.toLowerCase() };
}

/** Family name, folded for comparison: "Müller-Lyer" and "muller lyer" match. */
export function familyKey(name: string): string {
  return normalize(name.normalize("NFD").replace(/\p{M}/gu, "")).replace(/[^\p{L}]/gu, "");
}

const NAME = "(?:[Vv]an [Dd]er |[Vv]an [Dd]en |[Dd]e [Ll]a |[Vv]an |[Vv]on |[Dd]e |[Dd]a |[Dd]i |[Ll]e |[Ll]a |[Dd]u )?[\\p{Lu}\\p{Lo}][\\p{L}\\p{M}'’\\p{Pd}]*";
// A venue between "et al." and the year: "Smith et al. (Nature, 2019)", "Vaswani et al., NeurIPS 2017".
const VENUE_SKIP = "(?:[\\p{Lu}][\\p{L}\\d&.-]*(?:\\s+[\\p{L}\\d&.-]+){0,5},?\\s+)?";
// Vancouver-style initials after a surname: "Shrestha N", "Chau JY".
const VINIT = "(?:\\s+\\p{Lu}{1,3}(?=[\\s,]))?";
const AUTHOR_YEAR = new RegExp(
  `(${NAME})${VINIT}(?:\\s+(?:and|&)\\s+(${NAME})${VINIT})?(?:(\\s+et\\s+al\\.?),?\\s*(?:\\(\\s*)?${VENUE_SKIP}|,?\\s*(?:\\(|,\\s*)?)((?:19|20)\\d{2})\\)?`,
);
const STUDY_BY = new RegExp(`\\b((?:19|20)\\d{2})\\s+(?:study|paper|review|meta-analysis|trial|survey|article|report)\\s+(?:by|from|led by)\\s+(${NAME})(\\s+et\\s+al\\.?)?(?:\\s+(?:and|&)\\s+(${NAME}))?`, "u");
const AUTHOR_LIST = new RegExp(`(${NAME}(?:,\\s+${NAME})+),?\\s+(?:and|&)\\s+(${NAME}),?\\s*\\(?((?:19|20)\\d{2})\\)?`, "u");
// APA style: "Walker, M. P., et al. (2004)", "Diekelmann, S., & Born, J. (2010)", "Gaultney, J. F. (2011)".
const INITIALS = "(?:\\p{Lu}\\.(?:\\s?-?\\p{Lu}\\.)*)";
// Full reference-style lists: "Vaswani, A., Shazeer, N., Parmar, N., et al. (2017)", "Walker MP, Stickgold R (2004)".
const APA_LIST = new RegExp(`(${NAME}),\\s+${"(?:\\p{Lu}\\.(?:\\s?-?\\p{Lu}\\.)*)"}(?:,\\s+${NAME},\\s+${"(?:\\p{Lu}\\.(?:\\s?-?\\p{Lu}\\.)*)"})*(?:,?\\s+(?:&|and)\\s+${NAME},\\s+${"(?:\\p{Lu}\\.(?:\\s?-?\\p{Lu}\\.)*)"})?(,?\\s+et\\s+al\\.)?\\s*\\(((?:19|20)\\d{2})[a-z]?\\)`, "gu");
const APA_NAMES = new RegExp(`(${NAME}),\\s+\\p{Lu}\\.`, "gu");
const VANC_LIST = new RegExp(`(${NAME})\\s+\\p{Lu}{1,3}(?:,\\s+${NAME}\\s+\\p{Lu}{1,3})+(,?\\s+et\\s+al\\.?)?,?\\s*\\(?((?:19|20)\\d{2})\\)?`, "gu");
const VANC_NAMES = new RegExp(`(${NAME})\\s+\\p{Lu}{1,3}(?=[\\s,(])`, "gu");
const APA = new RegExp(`(${NAME}),\\s+${INITIALS}(?:,?\\s+(?:&|and)\\s+(${NAME}),\\s+${INITIALS})?(,?\\s+et\\s+al\\.)?\\s*\\(((?:19|20)\\d{2})\\)`, "u");
// Words a template or a model puts where a name should be.
const PLACEHOLDER = new Set(["Author", "Authors", "Researcher", "Researchers", "Anonymous", "Unknown", "Name", "Surname", "Lastname"]);
const STOP = new Set([...PLACEHOLDER, "Between", "During", "After", "Before", "Until", "Over", "Across", "Within", "Around", "Nearly", "About", "Only", "Both", "Each", "Every", "However", "Overall", "Recent", "Recently", "Today", "Last", "Next", "Early", "Late", "Later", "Earlier", "Then", "Also", "Here", "There", "Their", "Its", "Our", "We", "They", "It", "University", "Institute", "College", "School", "Department", "Center", "Centre", "Hospital", "Foundation", "Journal", "Proceedings", "Nature", "Science", "Cell", "Lancet", "NeurIPS", "Neurips", "PNAS", "PLOS", "PLoS", "JAMA", "BMJ", "The", "A", "An", "In", "On", "This", "That", "These", "Researchers", "Research", "Study", "Studies", "According", "Published", "Since", "By", "From", "As", "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December", "Spring", "Summer", "Fall", "Autumn", "Winter"]);

/** What the sentence itself says about the paper: authors, year, title, journal. Patterns only. */
export function readScholarClaim(sentence: string, modelTitle: string | null = null): ScholarClaim {
  const s = sentence.slice(0, 600).replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ");
  // For names only: no possessives ("Walker's" is Walker) and no quoted titles in the way.
  const sn = s.replace(/(\p{L})['’]s\b/gu, "$1").replace(/[“"][^”"]{3,300}[”"],?/g, "");
  const notName = (n: string) => STOP.has(n) || /^\p{Lu}{2,}$/u.test(n);
  type Cand = Cited & { i: number; end: number; placeholder?: boolean };
  const cands: Cand[] = [];
  const add = (i: number, len: number, authors: string[], etAl: boolean, year: number) => {
    const first = authors[0] ?? "";
    if (PLACEHOLDER.has(first)) return void cands.push({ i, end: i + len, authors: [], etAl: false, year, placeholder: true });
    if (!first || notName(first)) return;
    cands.push({ i, end: i + len, authors: authors.map((a) => a.trim()), etAl, year });
  };
  for (const m of sn.matchAll(APA_LIST)) add(m.index!, m[0].length, [...m[0].matchAll(APA_NAMES)].map((x) => x[1]), !!m[2], Number(m[3]));
  for (const m of sn.matchAll(VANC_LIST)) add(m.index!, m[0].length, [...m[0].matchAll(VANC_NAMES)].map((x) => x[1]), !!m[2], Number(m[3]));
  for (const m of sn.matchAll(new RegExp(AUTHOR_LIST, "gu"))) add(m.index!, m[0].length, [...m[1].split(",").map((a) => a.trim()), m[2].trim()], false, Number(m[3]));
  for (const m of sn.matchAll(new RegExp(STUDY_BY, "gu"))) add(m.index!, m[0].length, [m[2], m[4]].filter(Boolean), !!m[3], Number(m[1]));
  for (const m of sn.matchAll(new RegExp(AUTHOR_YEAR, "gu"))) {
    // "Smith (2021)", "Smith et al., 2021", "(Smith, 2021)": a name directly before a year.
    add(m.index!, m[0].length, [m[1], m[2]].filter(Boolean), !!m[3], Number(m[4]));
  }
  // Earliest first; at the same place the reading with more names wins; overlapping readings are one citation.
  cands.sort((a, b) => a.i - b.i || b.authors.length - a.authors.length || b.end - a.end);
  const cites: Cand[] = [];
  for (const c of cands) if (!cites.some((k) => c.i < k.end && c.end > k.i)) cites.push(c);
  const [primary, ...rest] = cites;
  let authors = primary?.authors ?? [];
  const etAl = primary?.etAl ?? false;
  let year = primary?.year ?? null;
  if (year === null) {
    const y = s.match(/\b(?:in|from|a|an|the)\s+((?:19|20)\d{2})\s+(?:study|paper|review|meta-analysis|trial|survey|article|report|analysis)\b/i) ?? s.match(/\bpublished\s+in\s+((?:19|20)\d{2})\b/i);
    if (y) year = Number(y[1]);
  }
  if (primary?.placeholder) authors = [];
  // A quoted passage is a title only where a title goes ("the paper “…”", "et al., “…”"),
  // never a quoted finding ("concluded that “…”").
  let quoted: string | null = null;
  for (const m of s.matchAll(/[“"]([^”"]{12,300})[”"]/g)) {
    const before = s.slice(Math.max(0, m.index! - 30), m.index!);
    if (/(?:that|said|says|wrote|writes|concluded|found|noted|stated|argued|reported|explained|warned|:)\s*$/i.test(before)) continue;
    if (/(?:paper|study|article|review|book|chapter|report|titled|entitled|called|\bin|et al\.,?|\(\d{4}\)\.?|,)\s*$/i.test(before) || m.index === 0) {
      quoted = m[1].trim().replace(/[,.;:]+$/, "");
      break;
    }
  }
  const title = modelTitle ?? (quoted && quoted.split(/\s+/).length >= 3 ? quoted : null);
  let venue = s.match(/\b(?:published\s+in|in\s+the\s+journal|appeared\s+in|reported\s+in)\s+(?:the\s+)?([A-Z][\w&:-]*(?:\s+(?:[A-Z&][\w&:-]*|of|and|for|in|on))*)/)?.[1]?.replace(/\s+(?:of|and|for|in|on)$/, "") ?? null;
  if (venue && /^(?:January|February|March|April|May|June|July|August|September|October|November|December|Spring|Summer|Fall|Autumn|Winter)\b/.test(venue)) venue = null;
  const others = rest.filter((c) => !c.placeholder).map(({ authors, etAl, year }) => ({ authors, etAl, year }));
  return { authors, etAl, year, title, venue, sentence: s, ...(others.length ? { others } : {}) };
}

function decodeAbstract(inv: Record<string, number[]> | null | undefined): string | null {
  if (!inv) return null;
  const at: string[] = [];
  for (const [w, ps] of Object.entries(inv)) for (const p of ps) at[p] = w;
  const text = at.filter(Boolean).join(" ").trim();
  return text || null;
}

type OpenAlexWork = {
  id: string;
  doi?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  authorships?: { author?: { display_name?: string } ; raw_author_name?: string }[];
  primary_location?: { source?: { display_name?: string } | null } | null;
  abstract_inverted_index?: Record<string, number[]> | null;
};

/** Family name from a display name: "Jane Q. Smith" -> "Smith", "Smith, Jane" -> "Smith". */
export function familyOf(display: string): string {
  const d = display.trim();
  if (d.includes(",")) return d.split(",")[0].trim();
  const parts = d.split(/\s+/).filter((p, i, all) => !(i > 0 && i === all.length - 1 && /^(?:Jr|Sr|II|III|IV)\.?$/i.test(p)));
  // Keep particles: "Ludwig van Beethoven" -> "van Beethoven".
  for (let i = 1; i < parts.length - 1; i++) if (/^(van|von|de|da|di|le|la|du|der|den)$/i.test(parts[i])) return parts.slice(i).join(" ");
  return parts[parts.length - 1];
}

export function fromOpenAlex(w: OpenAlexWork): Work {
  return {
    title: w.display_name ?? "",
    year: w.publication_year ?? null,
    authors: (w.authorships ?? []).map((a) => familyOf(a.author?.display_name ?? a.raw_author_name ?? "")).filter(Boolean),
    authorsFull: (w.authorships ?? []).map((a) => a.author?.display_name ?? a.raw_author_name ?? "").filter(Boolean),
    venue: w.primary_location?.source?.display_name ?? null,
    abstract: decodeAbstract(w.abstract_inverted_index),
    doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//, "").toLowerCase() : null,
    record: w.id,
  };
}

type CrossrefWork = {
  DOI: string;
  title?: string[];
  author?: { family?: string; name?: string }[];
  issued?: { "date-parts"?: (number | null)[][] };
  "published-print"?: { "date-parts"?: (number | null)[][] };
  "container-title"?: string[];
  abstract?: string;
};

export function fromCrossref(w: CrossrefWork): Work {
  const year = w.issued?.["date-parts"]?.[0]?.[0] ?? w["published-print"]?.["date-parts"]?.[0]?.[0] ?? null;
  return {
    title: (w.title?.[0] ?? "").replace(/<[^>]+>/g, ""),
    year,
    authors: (w.author ?? []).map((a) => a.family ?? (a.name ? familyOf(a.name) : "")).filter(Boolean),
    venue: w["container-title"]?.[0] ?? null,
    abstract: w.abstract ? w.abstract.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() : null,
    doi: w.DOI.toLowerCase(),
    record: `https://api.crossref.org/works/${encodeURIComponent(w.DOI)}`,
  };
}

export type ScholarDeps = { getJson: (url: string) => Promise<{ status: number; body: unknown }> };

const UA = "SaysWho/1.0 (citation checker; https://says-who-sv.vercel.app)";

export function liveScholarDeps(timeoutMs = 8000): ScholarDeps {
  return {
    getJson: async (url) => {
      const r = await fetch(url, { headers: { "user-agent": UA, accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs), redirect: "error" }); // record APIs answer directly; a redirect is refused
      let body: unknown = null;
      try {
        body = await r.json();
      } catch {
        body = null;
      }
      return { status: r.status, body };
    },
  };
}

/** Is the DOI registered at all? The DOI registry's own answer, not a publisher page. */
export async function doiRegistered(doi: string, deps: ScholarDeps): Promise<"yes" | "no" | "unknown"> {
  try {
    const r = await deps.getJson(`https://doi.org/api/handles/${encodeURI(doi)}`);
    const code = (r.body as { responseCode?: number } | null)?.responseCode;
    if (code === 1) return "yes";
    if (code === 100 || r.status === 404) return "no";
    return "unknown";
  } catch {
    return "unknown";
  }
}

/** The paper's public record: OpenAlex first (it has abstracts), Crossref for DOIs OpenAlex lacks. */
export async function lookupWork(id: WorkId, deps: ScholarDeps = liveScholarDeps()): Promise<Lookup> {
  const key = id.kind === "doi" ? `doi:${id.doi}` : id.kind === "pmid" ? `pmid:${id.id}` : `doi:10.48550/arxiv.${id.id.toLowerCase()}`;
  let openAlexError = false;
  try {
    const r = await deps.getJson(`https://api.openalex.org/works/${encodeURI(key)}`);
    if (r.status === 200 && r.body) return { status: "found", work: fromOpenAlex(r.body as OpenAlexWork) };
    if (r.status !== 404) openAlexError = true;
  } catch {
    openAlexError = true;
  }
  // OpenAlex lacking a PubMed ID does not prove the paper is missing.
  if (id.kind === "pmid") return { status: "error", how: openAlexError ? "OpenAlex did not answer" : "OpenAlex has no record of this PubMed ID to compare" };
  const doi = id.kind === "doi" ? id.doi : `10.48550/arxiv.${id.id.toLowerCase()}`;
  let crossrefError = false;
  try {
    const r = await deps.getJson(`https://api.crossref.org/works/${encodeURIComponent(doi)}`);
    if (r.status === 200 && r.body) return { status: "found", work: fromCrossref((r.body as { message: CrossrefWork }).message) };
    if (r.status !== 404) crossrefError = true;
  } catch {
    crossrefError = true;
  }
  const registered = await doiRegistered(doi, deps);
  if (registered === "no") return { status: "missing", how: "the DOI registry has no such DOI" };
  if (registered === "yes") return { status: "error", how: "the DOI is registered, but OpenAlex and Crossref have no record of it to compare" };
  return { status: "error", how: openAlexError || crossrefError ? "the paper records did not answer" : "the DOI registry did not answer" };
}

const PARTICLE = /^(?:van der|van den|de la|van|von|de|da|di|le|la|du|der|den)\s+/i;

/** Does a name from the sentence match an author on record? Particles count either way, and
 *  any part of a multi-word family name counts ("García" for "Juan Carlos García López"). */
function sameAuthor(named: string, family: string, full?: string): boolean {
  const n = familyKey(named), m = familyKey(named.replace(PARTICLE, ""));
  if (n === familyKey(family) || m === familyKey(family.replace(PARTICLE, ""))) return true;
  const parts = (full ?? "").split(/\s+/).slice(1).map(familyKey);
  return parts.includes(n) || parts.includes(m);
}

function matchAuthors(claim: Cited, work: Work): "yes" | "no" | "unknown" {
  if (claim.authors.length === 0 || work.authors.length === 0) return "unknown";
  // Citations name the first author ("Smith et al.", "Smith (2021)", "Smith and Jones").
  if (!sameAuthor(claim.authors[0], work.authors[0], work.authorsFull?.[0])) return "no";
  return claim.authors.slice(1).every((n) => work.authors.some((a, i) => sameAuthor(n, a, work.authorsFull?.[i]))) ? "yes" : "no";
}

function matchVenue(claimed: string | null, real: string | null): "yes" | "no" | "unknown" {
  if (!claimed || !real) return "unknown";
  // A preprint server's record says nothing about where the paper was later published.
  if (/arxiv|biorxiv|medrxiv|ssrn|research square|preprints|zenodo|\bosf\b/i.test(real)) return "unknown";
  // An abbreviation ("NEJM") matches the initials of the full name, or can't be told.
  if (/^\p{Lu}{2,7}$/u.test(claimed.trim())) {
    const initials = real.split(/[\s:&-]+/).filter((w) => w && !/^(?:of|the|and|for|in|on)$/i.test(w)).map((w) => w[0].toUpperCase()).join("");
    return initials === claimed.trim() ? "yes" : "unknown";
  }
  const a = normalize(claimed).replace(/^the /, "");
  const b = normalize(real).replace(/^the /, "");
  return a === b || b.startsWith(a) || a.startsWith(b) || overlap(claimed, real) >= 0.75 ? "yes" : "no";
}

// Words that say nothing about a paper's topic.
const NOT_TOPIC = new Set("the and for are was has but not its can may one two new use led lead leads many much most some very well than such only also found that with this from were than have which their these those study studies showed show shows reported report demonstrated demonstrate associated association significantly significant effect effects higher lower among using after before during between results result evidence increased increase reduced reduce about more less also into over under through suggest suggests suggested provided provide examined analysis review meta-analysis author authors paper journal year years data level levels participants observed revealed indicated concluded argued linked related".split(" "));

/** Topic words, cut to a six-letter stem so "fractures" and "fracture" meet. */
export function topicStems(text: string): Set<string> {
  const stem = (w: string) =>
    w
      .replace(/ies$/, "y")
      .replace(/(?<=[sxz]|ch|sh)es$/, "")
      .replace(/(?<!s)s$/, "")
      .replace(/(?<=..)(?:ing|ed)$/, "")
      .slice(0, 6);
  return new Set(words(text).filter((w) => w.length >= 3 && !/\d/.test(w) && !NOT_TOPIC.has(w)).map(stem).filter((w) => w.length >= 3 && !NOT_TOPIC.has(w)));
}

/** Compare what the sentence says with the paper's record. */
export function checkScholar(claim: ScholarClaim, lookup: Lookup): ScholarCheck {
  if (lookup.status === "missing")
    return { exists: "no", authors: "unknown", year: "unknown", title: null, venue: "unknown", work: null, verdict: "wrong", reasons: [`no such paper: ${lookup.how}`] };
  if (lookup.status === "error")
    return { exists: "unknown", authors: "unknown", year: "unknown", title: null, venue: "unknown", work: null, verdict: "couldn't verify", reasons: [lookup.how] };
  const w = lookup.work;
  const reasons: string[] = [];
  // Several citations in one sentence: compare the paper with the one that names its first author.
  const named = [claim, ...(claim.others ?? [])].find((c) => matchAuthors(c, w) === "yes") ?? claim;
  if (named !== claim) claim = { ...claim, authors: named.authors, etAl: named.etAl, year: named.year };
  const authors = matchAuthors(claim, w);
  const year: ScholarCheck["year"] = claim.year === null || w.year === null ? "unknown" : Math.abs(claim.year - w.year) <= 1 ? "yes" : "no";
  const title = claim.title ? overlap(claim.title, w.title) : null;
  const venue = matchVenue(claim.venue, w.venue);
  const by = w.authors.length ? `${w.authors[0]}${w.authors.length > 2 ? " et al." : w.authors.length === 2 ? ` and ${w.authors[1]}` : ""}` : "unknown authors";
  if (authors === "no") reasons.push(`real paper, but it is by ${by}, not ${claim.authors.join(" and ")}${claim.etAl ? " et al." : ""}`);
  if (year === "no") reasons.push(`real paper, but from ${w.year}, not ${claim.year}`);
  if (year === "yes" && claim.year !== w.year) reasons.push(`the year differs by one (${w.year} in the record); online and print dates often do`);
  if (title !== null && title < 0.5) reasons.push(`real paper, but its title is “${w.title}”`);
  if (venue === "no") reasons.push(`real paper, but published in ${w.venue}, not ${claim.venue}`);
  const wrong = authors === "no" || year === "no" || (title !== null && title < 0.5) || venue === "no";
  // Nothing identifies the paper (no author, no title): a real DOI then proves little, so the
  // paper's title and abstract must share the sentence's topic words.
  if (!wrong && authors === "unknown" && title === null && claim.sentence) {
    const said = topicStems(claim.sentence);
    const paper = topicStems([w.title, w.abstract ?? ""].join(" "));
    const shared = [...said].filter((t) => paper.has(t)).length;
    // With no abstract and a title of only a word or two, having no words in common shows little.
    if (shared === 0 && !w.abstract && topicStems(w.title).size < 3) {
      reasons.push(`the sentence names no author or title, and the record has only a short title (“${w.title}”) to compare`);
      return { exists: "yes", authors, year, title, venue, work: w, verdict: "couldn't verify", reasons };
    }
    if (shared === 0) {
      reasons.push(`real paper, but about something else: “${w.title}”`);
      return { exists: "yes", authors, year, title, venue, work: w, verdict: "wrong", reasons };
    }
    // A paper's title states its topic: a match only in the abstract's wording can't be told apart.
    const titleStems = topicStems(w.title);
    if (shared >= 2 && ![...said].some((t) => titleStems.has(t))) {
      reasons.push(`the sentence names no author or title, and it shares no topic word with the paper's title (“${w.title}”)`);
      return { exists: "yes", authors, year, title, venue, work: w, verdict: "couldn't verify", reasons };
    }
    if (shared === 1) {
      reasons.push(`the sentence names no author or title, and the paper (“${w.title}”) shares only one topic word with it`);
      return { exists: "yes", authors, year, title, venue, work: w, verdict: "couldn't verify", reasons };
    }
    reasons.push("the sentence names no author or title; matched on the paper's topic");
  }
  return { exists: "yes", authors, year, title, venue, work: w, verdict: wrong ? "wrong" : "holds", reasons };
}

export type MeantPaper = { link: string; title: string; year: number | null; authors: string[] };

/** For a wrong citation that names a real first author and a year: the paper it most likely meant,
 *  from OpenAlex, kept only when the first author, the year (within one) and most of the title's
 *  topic words agree with the sentence. Never the paper already cited. */
export async function findMeantPaper(claim: ScholarClaim, sentence: string, citedDoi: string | null, deps: ScholarDeps = liveScholarDeps()): Promise<MeantPaper | null> {
  const first = claim.authors[0];
  if (!first || !claim.year || PLACEHOLDER.has(first) || !/^\p{L}[\p{L}' -]*$/u.test(first)) return null;
  const said = topicStems(sentence);
  if (said.size < 2) return null;
  // OpenAlex's search wants every word, so ask only by first author and year (most cited first)
  // and judge the titles here.
  const family = first.replace(/[,|()]/g, "");
  const url = `https://api.openalex.org/works?filter=${encodeURIComponent(`publication_year:${claim.year - 1}-${claim.year + 1},raw_author_name.search:${family}`).replace(/%3A/g, ":").replace(/%2C/g, ",")}&sort=cited_by_count:desc&per_page=50&select=display_name,publication_year,doi,authorships`;
  try {
    const r = await deps.getJson(url);
    if (r.status !== 200) return null;
    const results = ((r.body as { results?: OpenAlexWork[] }).results ?? []).map(fromOpenAlex);
    for (const w of results) {
      const doi = w.doi?.toLowerCase() ?? null;
      if (!doi || !w.title || (citedDoi && doi === citedDoi.toLowerCase())) continue;
      if (!w.year || Math.abs(w.year - claim.year) > 1) continue;
      if (!w.authors[0] || !sameAuthor(first, w.authors[0], w.authorsFull?.[0])) continue;
      // Most of the title's topic must be in the sentence: two shared words from a long title is chance.
      const titleStems = topicStems(w.title);
      const shared = [...titleStems].filter((t) => said.has(t)).length;
      if (shared < 2 || (shared < 4 && shared / titleStems.size < 0.4)) continue;
      return { link: `https://doi.org/${doi}`, title: w.title, year: w.year, authors: w.authorsFull ?? w.authors };
    }
  } catch {
    // The suggestion is extra: when the records fail, the card simply has none.
  }
  return null;
}
