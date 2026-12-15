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
    .map((w) => w.replace(/^['-]+|['-]+$/g, "")) // 'no and tides' are no and tides; don't keeps its apostrophe
    .filter(Boolean);
}

/** Token-level edit distance between two word arrays (Levenshtein on words). */
function wordEdit(a: ArrayLike<number>, b: ArrayLike<number>): number {
  // Word-level edit distance on word ids, with two reused rows (no per-cell allocation).
  const m = a.length;
  const n = b.length;
  let prev = new Int32Array(n + 1);
  let cur = new Int32Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    cur[0] = i;
    const ai = a[i - 1];
    for (let j = 1; j <= n; j++) {
      const sub = prev[j - 1] + (ai === b[j - 1] ? 0 : 1);
      const del = prev[j] + 1;
      const ins = cur[j - 1] + 1;
      cur[j] = sub < del ? (sub < ins ? sub : ins) : del < ins ? del : ins;
    }
    const t = prev;
    prev = cur;
    cur = t;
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

  // Bounded work whatever the page: long pages and quotes are trimmed, and at most 200 window
  // starts are tried (from the quote's rarest long words), so a hostile page can't stall the server.
  const qw = words(q).slice(0, 120);
  const pw = words(page.slice(0, 300_000));
  if (qw.length === 0 || pw.length === 0) return { kind: "absent", similarity: 0, passage: null };

  // Candidate windows: align each of the quote's longer words with where it appears on the page,
  // so the window starts where the quote would start, then try a few lengths around the quote's.
  // Rarest-on-the-page words first, so a page stuffed with one common word can't crowd out the rest.
  const positions = new Map<string, number[]>();
  const longWords = new Set([...qw].sort((x, y) => y.length - x.length).slice(0, 6));
  pw.forEach((w, i) => {
    if (!longWords.has(w)) return;
    const at = positions.get(w);
    if (at) at.push(i);
    else positions.set(w, [i]);
  });
  const starts = new Set<number>();
  for (const [w, at] of [...positions].sort((a, b) => a[1].length - b[1].length)) {
    for (const i of at) {
      qw.forEach((qword, k) => {
        if (qword === w) starts.add(Math.max(0, i - k));
      });
      if (starts.size >= 200) break;
    }
    if (starts.size >= 200) break;
  }
  const startList = [...starts].slice(0, 200);
  const ids = new Map<string, number>();
  const id = (w: string) => {
    let v = ids.get(w);
    if (v === undefined) ids.set(w, (v = ids.size));
    return v;
  };
  const qi = Int32Array.from(qw, id);
  const pi = Int32Array.from(pw, id);
  let best = { sim: 0, start: 0, len: qw.length };
  // A hard ceiling on comparison work (word pairs), whatever the quote and page.
  let budget = 6_000_000;
  // Long quotes get coarser steps so a 100-word excerpt stays fast.
  const slack = Math.max(2, Math.ceil(qw.length * 0.25));
  const step = Math.max(1, Math.floor(slack / 3));
  for (const base of startList) {
    if (budget < 0) break;
    for (let shift = -slack; shift <= slack; shift += step) {
      if (budget < 0) break;
      const start = Math.max(0, base + shift);
      for (let len = Math.max(1, qw.length - slack); len <= qw.length + slack; len += step) {
        const win = pi.subarray(start, start + len);
        budget -= qw.length * win.length;
        if (budget < 0) break;
        const sim = 1 - wordEdit(qi, win) / Math.max(qw.length, win.length);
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
