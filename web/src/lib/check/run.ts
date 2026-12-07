// One check of one AI answer: find its citations, read what each claims, open each page, compare.
import { findCitations, readClaims, Attribution } from "./extract";
import { openCited } from "./fetch";
import { checkCitation, CitationCheck } from "./match";
import { checkSupport, Support } from "./support";
import { findOriginal, Original } from "./original";

export type CheckedAttribution = Attribution & { check: CitationCheck; source: string; note: string | null; support: Support; original: Original | null };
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
  const citations = await pool(claims, 6, async (c) => {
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
    const original = check.verdict === "wrong" && (c.quote || c.headline || c.outlet || check.kind === "copy") ? await findOriginal(c, f.facts, Math.min(Date.now() + 12_000, deadline - 2000)).catch(() => null) : null;
    return { ...c, check, source: f.source, note: f.note, support, original };
  });
  const count = (v: CitationCheck["verdict"]) => citations.filter((c) => c.check.verdict === v).length;
  return { checkedAt: new Date().toISOString(), citations, summary: { holds: count("holds"), wrong: count("wrong"), unverified: count("couldn't verify") } };
}
