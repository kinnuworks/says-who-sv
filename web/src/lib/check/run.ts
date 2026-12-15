// One check of one AI answer: find its citations, read what each claims, open each page, compare.
import { findCitations, readClaims, Attribution } from "./extract";
import { openCited } from "./fetch";
import { checkCitation, CitationCheck } from "./match";
import { checkSupport, Support } from "./support";
import { findOriginal, Original } from "./original";
import { checkScholar, findMeantPaper, liveScholarDeps, lookupWork, readScholarClaim, ScholarCheck, workIdFromLink } from "./scholar";

export type CheckedAttribution = Attribution & { check: CitationCheck; source: string; note: string | null; support: Support; original: Original | null; scholar?: ScholarCheck };
export type AnswerCheck = { checkedAt: string; citations: CheckedAttribution[]; summary: { holds: number; wrong: number; unverified: number } };

export const MAX_CITATIONS = 15;
const REQUEST_BUDGET_MS = 50_000; // the whole check fits inside the host's 60 s limit

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

export async function checkAnswer(answer: string): Promise<AnswerCheck> {
  return checkCitations(findCitations(answer));
}

/** For callers that already know which sentence cites which link (the browser extension). */
export async function checkCitations(all: { sentence: string; link: string }[]): Promise<AnswerCheck> {
  const deadline = Date.now() + REQUEST_BUDGET_MS;
  const cites = all.slice(0, MAX_CITATIONS);
  const claims = await readClaims(cites);
  const pages = new Map<string, ReturnType<typeof openCited>>();
  // One support judgement per (sentence, page): repeating a link can't multiply paid calls.
  const supports = new Map<string, Promise<Support>>();
  // Finding originals costs search calls: at most 5 per request.
  let originalsLeft = 5;
  // OpenAlex searches for the paper a wrong citation meant: at most 8 per request.
  const meantLeft = { n: 8 };
  const citations = await pool(claims, 6, async (c) => {
    const paper = workIdFromLink(c.link);
    if (paper) return checkPaper(c, paper, deadline, supports, meantLeft);
    if (!pages.has(c.link)) pages.set(c.link, openCited(c.link, { budgetMs: Math.max(1000, Math.min(25_000, deadline - Date.now() - 8000)) }));
    const f = await pages.get(c.link)!;
    const check = checkCitation(c, f.facts);
    if (f.note) check.reasons.push(f.note);
    // Whether the page backs the sentence only means something on a real article page.
    const support: Support =
      f.facts && (check.kind === "article" || check.kind === "copy") && !f.facts.isErrorPage && Date.now() < deadline - 5000
        ? await (supports.get(c.sentence + "\u0000" + c.link) ?? supports.set(c.sentence + "\u0000" + c.link, checkSupport(c.sentence, f.facts.text)).get(c.sentence + "\u0000" + c.link)!)
        : { verdict: "unknown", evidence: null, why: Date.now() >= deadline - 5000 ? "out of time for this check" : "no article page to read" };
    if (support.verdict === "not supported") check.reasons.push(`the page doesn't say this${support.why ? `: ${support.why}` : ""}`);
    if (support.verdict === "partly") check.reasons.push(`the page backs only part of this${support.why ? `: ${support.why}` : ""}`);
    // A wrong citation is more useful with the article it should have pointed to.
    const original = check.verdict === "wrong" && (c.quote || c.headline || c.outlet || check.kind === "copy") && originalsLeft-- > 0 ? await findOriginal(c, f.facts, Math.min(Date.now() + 12_000, deadline - 2000)).catch(() => null) : null;
    return { ...c, check, source: f.source, note: f.note, support, original };
  });
  const count = (v: CitationCheck["verdict"]) => citations.filter((c) => c.check.verdict === v).length;
  return { checkedAt: new Date().toISOString(), citations, summary: { holds: count("holds"), wrong: count("wrong"), unverified: count("couldn't verify") } };
}

/** A DOI, arXiv or PubMed link: compare the sentence with the paper's public record. */
async function checkPaper(c: Attribution, id: NonNullable<ReturnType<typeof workIdFromLink>>, deadline: number, supports: Map<string, Promise<Support>>, meantLeft: { n: number }): Promise<CheckedAttribution> {
  // Each record call gets a share of what is left of the request's time, so slow records come
  // back as "couldn't verify" instead of losing the whole answer.
  const left = deadline - Date.now() - 3000;
  const lookup =
    left < 1500
      ? { status: "error" as const, how: "out of time for this check" }
      : await lookupWork(id, liveScholarDeps(Math.min(8000, Math.max(1500, left / 3)))).catch((e: Error) => ({ status: "error" as const, how: `the paper records did not answer (${e.name === "TimeoutError" ? "timeout" : "error"})` }));
  const scholar = checkScholar(readScholarClaim(c.sentence, c.headline), lookup);
  const w = scholar.work;
  const check: CitationCheck = {
    link: c.link,
    fetched: lookup.status !== "error",
    kind: "paper",
    outlet: "unknown",
    headline: scholar.title,
    date: scholar.year,
    quote: null,
    copyOf: null,
    verdict: scholar.verdict,
    reasons: [...scholar.reasons],
  };
  const text = w ? [w.title, w.abstract].filter(Boolean).join(". ") : "";
  const key = c.sentence + "\u0000" + c.link;
  const support: Support =
    w?.abstract && Date.now() < deadline - 5000
      ? await (supports.get(key) ?? supports.set(key, checkSupport(c.sentence, text)).get(key)!)
      : { verdict: "unknown", evidence: null, why: w ? "the record has no abstract to read" : "no paper record to read" };
  if (support.verdict === "not supported") check.reasons.push(`the abstract doesn't say this${support.why ? `: ${support.why}` : ""}`);
  if (support.verdict === "partly") check.reasons.push(`the abstract backs only part of this${support.why ? `: ${support.why}` : ""}`);
  // A wrong paper citation is more useful with the paper it probably meant.
  const left2 = deadline - Date.now() - 3000;
  const meant =
    scholar.verdict === "wrong" && left2 > 2000 && meantLeft.n-- > 0
      ? await findMeantPaper(readScholarClaim(c.sentence, c.headline), c.sentence, id.kind === "doi" ? id.doi : (w?.doi ?? null), liveScholarDeps(Math.min(6000, left2))).catch(() => null)
      : null;
  const original: Original | null = meant ? { link: meant.link, headline: `${meant.title}${meant.year ? ` (${meant.year})` : ""}${meant.authors[0] ? `, ${meant.authors[0]}${meant.authors.length > 1 ? " et al." : ""}` : ""}`, matchedBy: "first author, year and topic" } : null;
  return { ...c, check, source: w ? `record:${w.record}` : "none", note: null, support, original, scholar };
}
