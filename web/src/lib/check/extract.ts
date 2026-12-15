// Split an AI search answer into attributions: which sentence cites which link, and what it
// says about that source (outlet, headline, date, quoted words). Links and the sentence each
// one is attached to are found by code; what the sentence claims about its source is read by
// an AI model when a key is set, else by simple patterns.
import { normalizeUrl } from "./url";
import { words } from "./text";
import type { CitationClaim } from "./match";

/** readBy: who read the outlet, headline, date and quote from the sentence. */
export type Attribution = CitationClaim & { sentence: string; n: number; readBy?: "model" | "patterns" };

export const MAX_SENTENCE = 600;
// Balanced brackets stay in a link (Lancet DOIs: 10.1016/S0140-6736(20)30183-5; Wikipedia titles).
const URL_RE = /https?:\/\/(?:[^\s<>()\[\]"'`]|\([^\s<>()\[\]"'`]*\))+(?:[^\s<>()\[\]"'`.,;:!?*_”’。，]|\([^\s<>()\[\]"'`]*\))/g;

/** Sentences with the links attached to each: inline links, markdown links, and [n] footnotes. */
export function findCitations(answer: string): { sentence: string; link: string }[] {
  // Models write no-break and thin spaces ("et\u202fal."); read them as plain spaces.
  const text = answer.replace(/\r/g, "").replace(/[\u00a0\u2000-\u200a\u202f\u205f\u3000]/g, " ");
  // Footnote list: lines like "[1] https://..." or "1. Title - https://...".
  // A numbered line with a link is a footnote only when the text elsewhere points to its number
  // ("... [1]."); otherwise it is a claim that carries its own link ("1. Walker et al. (2004) found ... https://...").
  const notes = new Map<string, string[]>();
  const lines = text.split("\n");
  const noteLines = new Set<number>();
  lines.forEach((line, i) => {
    if (line.length > 2000 || !line.includes("http")) return;
    const m = line.match(/^\s*\[?(\d{1,3})[\].:)]\s+(.*)$/);
    if (!m) return;
    // Every link on the line, not only the last.
    const links = (m[2].match(URL_RE) ?? []).map((u) => u.replace(/[).,;]+$/, ""));
    if (links.length === 0) return;
    const marker = `[${m[1]}]`;
    if (!lines.some((other, j) => j !== i && other.includes(marker))) return;
    notes.set(m[1], links);
    noteLines.add(i);
  });
  const body = lines
    .filter((_, i) => !noteLines.has(i))
    .map((l) => l.replace(/^\s*\d{1,3}[.)]\s+/, ""))
    .join("\n");
  // A reference-list line ("Walker, M. P., & Stickgold, R. (2004). Title. Neuron, 44(1)...") is one citation.
  const REF_LINE = /^\s*(?:[-*•]\s+)?\p{Lu}[\p{L}'’-]+,\s+\p{Lu}\..*\((?:19|20)\d{2}[a-z]?\)\.\s/u;
  const GLUE = "\u0000";
  const sentences = body
    .split("\n")
    .map((l) => (REF_LINE.test(l) ? l.replace(/([.!?])\s+/g, `$1${GLUE}`) : l))
    .join("\n")
    .replace(/\n\s*((?:\[\d{1,3}\]\s*)+)(?=\n|$)/g, " $1") // a marker alone on its line belongs to the line before
    .replace(/\[([^\]]+)\]\((https?:\/\/(?:[^()\s]|\([^()\s]*\))+)\)/g, "$1 $2") // markdown links
    // "Harris et al. (2014)" and "Fig. 2" are one sentence: no split after common abbreviations.
    .split(/(?<!\bet al\.)(?<!\b(?:e\.g|i\.e|cf|vs|Fig|No|Dr|Mr|Mrs|Ms|Prof|St)\.)(?<!\b\p{Lu}\.)(?<=[.!?…])\s+(?=[A-Z“"‘'(])|\n+/u)
    .map((s) => s.split(GLUE).join(" ").trim())
    .filter(Boolean);
  const out: { sentence: string; link: string }[] = [];
  const seen = new Set<string>();
  const recent: string[] = []; // the last few claim sentences, for a link on a line of its own
  for (const s of sentences) {
    const links = new Set<string>();
    for (const u of s.match(URL_RE) ?? []) links.add(u);
    for (const m of s.matchAll(/\[(\d{1,3})\]/g)) for (const l of notes.get(m[1]) ?? []) links.add(l);
    const clean = s.replace(/\*\*|__/g, "").replace(URL_RE, "").replace(/\[\d{1,3}\]/g, "").replace(/^[-*•]\s+/, "").replace(/\s+/g, " ").replace(/\s+([.,;:!?])/g, "$1").trim();
    // A heading or a stray marker is not a claim. But a link on its own line after a label
    // ("URL:", "Source:") belongs to what came before it (a publisher line, a headline line),
    // so it is read with the last few sentences.
    const short = words(clean).length < 3;
    if (short && links.size === 0) continue;
    const sentence = short ? [...recent.slice(-3), clean].join(" ").trim() || "Source:" : clean;
    if (!short) recent.push(clean);
    for (const l of links) {
      const key = sentence + "|" + normalizeUrl(l);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ sentence: sentence.slice(0, MAX_SENTENCE), link: l });
    }
  }
  return out;
}

/** Pattern reading, used when no AI model is configured: quoted words and "according to X". */
export function readClaimPlain(full: string): Omit<CitationClaim, "link"> {
  const sentence = full.slice(0, 600);
  const quote = sentence.match(/[“"]([^”"]{12,400})[”"]/)?.[1] ?? null;
  const outlet =
    sentence.match(/(?:[Aa]ccording to|[Rr]eported by|reports?|wrote|writes|told)\s+(?:the\s+)?([A-Z][\w&'.-]{0,40}(?:\s+[A-Z][\w&'.-]{0,40}){0,4})/)?.[1]?.trim() ??
    sentence.match(/^(?:The\s+)?([A-Z][\w&'.-]{0,40}(?:\s+[A-Z][\w&'.-]{0,40}){0,4})\s+(?:reported|reports|wrote|said)/)?.[1]?.trim() ??
    null;
  const headline = sentence.match(/(?:titled|headlined|article)\s+[“"']([^”"']{8,200})[”"']/i)?.[1] ?? null;
  const date = sentence.match(/\b(\d{4}-\d{2}-\d{2}|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.? \d{1,2},? \d{4})\b/)?.[1] ?? null;
  return { outlet, headline, date, quote };
}

const TOOL = {
  name: "attributions",
  description: "What each numbered sentence claims about the source it cites.",
  input_schema: {
    type: "object",
    properties: {
      items: {
        type: "array",
        items: {
          type: "object",
          properties: {
            n: { type: "integer" },
            outlet: { type: ["string", "null"], description: "News outlet, website or organisation the sentence credits as the publisher of what it reports, as written. A person who is quoted or who said something is not an outlet. Null if the sentence names no publisher." },
            headline: { type: ["string", "null"], description: "Article title the sentence gives, if any" },
            date: { type: ["string", "null"], description: "Publication date the sentence gives, ISO if possible" },
            quote: { type: ["string", "null"], description: "Words the sentence presents as quoted from the source, exactly as written in the sentence" },
          },
          required: ["n", "outlet", "headline", "date", "quote"],
        },
      },
    },
    required: ["items"],
  },
};

export async function readClaims(cites: { sentence: string; link: string }[], key = process.env.ANTHROPIC_API_KEY_BACKUP || process.env.ANTHROPIC_API_KEY): Promise<Attribution[]> {
  const plain = cites.map((c, n) => ({ ...c, n, ...readClaimPlain(c.sentence) }));
  if (cites.length === 0) return plain;
  // When the AI model reads a sentence, its "no outlet named" stands: patterns would take a quoted person for one.
  if (!key) return plain.map((p) => ({ ...p, readBy: "patterns" as const }));
  const list = cites.map((c, n) => `${n}. ${c.sentence}\n   cites: ${c.link}`).join("\n");
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({
        model: process.env.SAYS_WHO_MODEL ?? "claude-sonnet-5-5",
        max_tokens: 6000,
        tools: [TOOL],
        tool_choice: { type: "auto" },
        messages: [{ role: "user", content: `Each numbered sentence comes from an AI search answer and cites a link. For each, record only what the sentence itself says about its source. Copy names and quoted words exactly; do not fill anything in from the link. Reply only by calling the attributions tool.\n\n${list}` }],
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!r.ok) throw new Error(`model call failed: ${r.status}`);
    const data = await r.json();
    const use = data.content?.find((b: { type: string }) => b.type === "tool_use");
    if (!use) throw new Error("model gave no attributions");
    // One reading per sentence (the first), and only for sentences that exist.
    const byN = new Map<number, Omit<CitationClaim, "link">>();
    for (const i of (use.input.items ?? []) as Attribution[]) if (Number.isInteger(i.n) && i.n >= 0 && i.n < cites.length && !byN.has(i.n)) byN.set(i.n, i);
    // Text in one sentence must not be able to rewrite another's reading: every outlet, headline
    // and quote the model gives has to appear in that sentence itself, else the pattern reading stands.
    const fold = (x: string) => x.toLowerCase().replace(/[“”"‘’']/g, "").replace(/\s+/g, " ").trim();
    const inSentence = (v: string | null | undefined, sentence: string) => typeof v === "string" && v.trim().length > 0 && fold(sentence).includes(fold(v));
    return plain.map((p) => {
      const m = byN.get(p.n);
      if (!m) return { ...p, readBy: "patterns" as const };
      const outlet = m.outlet === null ? null : inSentence(m.outlet, p.sentence) ? m.outlet : p.outlet;
      const headline = inSentence(m.headline, p.sentence) ? m.headline : p.headline;
      const quote = inSentence(m.quote, p.sentence) ? m.quote : p.quote;
      return { ...p, outlet, headline, date: m.date ?? p.date, quote, readBy: "model" as const };
    });
  } catch (e) {
    // Loud, not silent: the caller shows that pattern reading was used.
    console.error("readClaims fell back to pattern reading:", (e as Error).message);
    return plain.map((p) => ({ ...p, readBy: "patterns" as const }));
  }
}
