// Text normalisation and quote matching. Deterministic: no AI model involved.

const QUOTES = /[‘’‚‛′`´]/g;
const DQUOTES = /[“”„‟″«»]/g;
const DASHES = /[‐-―−]/g;

export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .replace(QUOTES, "'")
    .replace(DQUOTES, '"')
    .replace(DASHES, "-")
    .replace(/ /g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function words(s: string): string[] {
  return normalize(s)
    .replace(/[^\p{L}\p{N}'\s-]/gu, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Token-level edit distance between two word arrays (Levenshtein on words). */
function wordEdit(a: string[], b: string[]): number {
  const m = a.length;
  const n = b.length;
  let prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[n];
}

export type QuoteMatch =
  | { kind: "exact"; similarity: 1; passage: string }
  | { kind: "altered"; similarity: number; passage: string }
  | { kind: "absent"; similarity: number; passage: string | null };

/**
 * Find a quoted passage in page text. Exact after normalisation first; otherwise the
 * best window of similar length scored by word edit distance. "altered" means the closest
 * passage shares most words but not all (EBU: altered quote); "absent" means nothing close.
 */
export function findQuote(quote: string, pageText: string, alteredAt = 0.75): QuoteMatch {
  const q = normalize(quote).replace(/^["']|["']$/g, "");
  const page = normalize(pageText);
  if (q.length > 0 && page.includes(q)) return { kind: "exact", similarity: 1, passage: q };

  const qw = words(q);
  const pw = words(page);
  if (qw.length === 0 || pw.length === 0) return { kind: "absent", similarity: 0, passage: null };

  // Candidate windows: align each of the quote's longer words with where it appears on the page,
  // so the window starts where the quote would start, then try a few lengths around the quote's.
  const keyWords = new Set([...qw].sort((x, y) => y.length - x.length).slice(0, 6));
  const starts = new Set<number>();
  pw.forEach((w, i) => {
    if (!keyWords.has(w)) return;
    qw.forEach((qword, k) => {
      if (qword === w) starts.add(Math.max(0, i - k));
    });
  });
  let best = { sim: 0, start: 0, len: qw.length };
  // Long quotes get coarser steps so a 100-word excerpt stays fast.
  const slack = Math.max(2, Math.ceil(qw.length * 0.25));
  const step = Math.max(1, Math.floor(slack / 3));
  for (const base of starts) {
    for (let shift = -slack; shift <= slack; shift += step) {
      const start = Math.max(0, base + shift);
      for (let len = Math.max(1, qw.length - slack); len <= qw.length + slack; len += step) {
        const win = pw.slice(start, start + len);
        const sim = 1 - wordEdit(qw, win) / Math.max(qw.length, win.length);
        if (sim > best.sim) best = { sim, start, len };
      }
    }
  }
  const passage = best.sim > 0 ? pw.slice(best.start, best.start + best.len).join(" ") : null;
  if (best.sim >= 0.97) return { kind: "exact", similarity: 1, passage: passage ?? q };
  if (best.sim >= alteredAt) return { kind: "altered", similarity: round(best.sim), passage: passage ?? "" };
  return { kind: "absent", similarity: round(best.sim), passage };
}

/** Share of the claimed text's words found, in order-free fashion, in the target (for headlines). */
export function overlap(claimed: string, target: string): number {
  const a = words(claimed);
  const b = new Set(words(target));
  if (a.length === 0) return 0;
  return round(a.filter((w) => b.has(w)).length / a.length);
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}
