"use client";
import type { AnswerCheck, CheckedAttribution } from "@/lib/check/run";

const VERDICT: Record<string, { cls: string }> = {
  holds: { cls: "sw-holds" },
  wrong: { cls: "sw-wrong" },
  "couldn't verify": { cls: "sw-unverified" },
};

// Wrong links first, then the ones it couldn't check, then the ones that hold.
const RANK: Record<string, number> = { wrong: 0, "couldn't verify": 1, holds: 2 };

const KIND_WORDS: Record<string, string> = {
  copy: "Wrong link: a copy on another site, not the original",
  error: "Wrong link: the page doesn't load",
  homepage: "Wrong link: a homepage or section page, not the article",
  search: "Wrong link: a search page, not an article",
  unreachable: "Couldn't verify: the site wouldn't let us read the page",
};

/** Says what is wrong with the link, so "wrong" is never read as "the claim is false". */
function headline(c: CheckedAttribution): string {
  const k = c.check;
  if (k.kind === "paper") {
    if (k.verdict === "holds")
      return k.reasons.some((r) => r.includes("matched on the paper's topic"))
        ? "Real paper on the same topic; the sentence names no author or title to check"
        : c.support?.verdict === "not supported"
          ? "Real paper, but its abstract doesn't back the sentence"
          : c.support?.verdict === "partly"
            ? "Real paper; its abstract backs only part of the sentence"
            : "Real paper, and it matches what the answer says";
    if (k.verdict === "couldn't verify") return c.scholar?.exists === "yes" ? "Couldn't verify: nothing in the sentence identifies this paper" : "Couldn't verify: the paper records did not answer";
    if (c.scholar?.exists === "no") return "No such paper: this DOI does not exist";
    if (k.reasons[0]?.startsWith("real paper, but about something else")) return "Real paper, but on a different topic";
    return "Real paper, but the details are wrong";
  }
  if (k.verdict === "holds") return "Right link: the outlet's own article";
  if (k.verdict === "couldn't verify") return KIND_WORDS.unreachable;
  if (KIND_WORDS[k.kind] && k.kind !== "unreachable") return KIND_WORDS[k.kind];
  if (k.outlet === "no") return "Wrong link: a different outlet than the answer names";
  if (k.quote?.kind === "absent") return "Wrong link: the quoted words aren't on this page";
  return "Wrong link";
}

export function Citation({ c }: { c: CheckedAttribution }) {
  const v = VERDICT[c.check.verdict];
  const q = c.check.quote;
  return (
    <li className={`sw-card ${v.cls}`}>
      <div className="sw-verdict">
        <span className="sw-verdict__mark" aria-hidden="true" />
        {headline(c)}
      </div>
      <p className="sw-claim">{c.sentence}</p>
      <a className="sw-url" href={c.check.link} target="_blank" rel="noreferrer noopener">
        {c.check.link}
      </a>
      {c.original && (
        <p className="sw-original">
          {c.check.kind === "paper" ? "Maybe the paper it meant, same first author and year on this topic: " : "The original: "}
          <a href={c.original.link} target="_blank" rel="noreferrer noopener">{c.original.headline ?? c.original.link}</a>
          {c.check.kind === "paper" ? " (found in OpenAlex; check it before citing)" : ` (found by its ${c.original.matchedBy}, checked on the page)`}
        </p>
      )}
      {c.check.reasons.length > 0 && (
        <ul className="sw-reasons">
          {c.check.reasons.map((r) => (
            <li key={r}>{r}</li>
          ))}
        </ul>
      )}
      <div className="sw-facts">
        {c.scholar?.work && (<><span>Paper on record</span><span>{c.scholar.work.title}{c.scholar.work.year ? ` (${c.scholar.work.year})` : ""}{c.scholar.work.authors.length ? `, ${c.scholar.work.authors.slice(0, 3).join(", ")}${c.scholar.work.authors.length > 3 ? " et al." : ""}` : ""}{c.scholar.work.venue ? `, ${c.scholar.work.venue}` : ""}</span></>)}
        {c.scholar && c.scholar.authors !== "unknown" && (<><span>Authors named</span><span>{c.scholar.authors === "yes" ? "match the record" : "do not match the record"}</span></>)}
        {c.scholar && c.scholar.year !== "unknown" && (<><span>Year given</span><span>{c.scholar.year === "no" ? "differs from the record" : c.scholar.reasons.some((r) => r.includes("differs by one")) ? `within a year of the record (${c.scholar.work?.year})` : "matches the record"}</span></>)}
        {c.check.kind !== "paper" && c.outlet && (<><span>Outlet named</span><span>{c.outlet} · {c.check.outlet === "yes" ? "matches the page" : c.check.outlet === "no" ? "does not match the page" : "not confirmed"}</span></>)}
        {q && (<><span>Quote</span><span>{q.kind === "exact" ? "found word for word" : q.kind === "altered" ? `reworded on the page: “${q.passage}”` : q.passage && q.similarity >= 0.4 ? `not on the page; closest words there: “${q.passage}”` : "not on the page"}</span></>)}
        {c.check.kind !== "paper" && c.date && (<><span>Date given</span><span>{c.date} · {c.check.date === "yes" ? "matches" : c.check.date === "no" ? "differs" : "page has no date"}</span></>)}
        {c.support && c.support.verdict !== "unknown" && (<><span>{c.check.kind === "paper" ? "Abstract backs it (AI model)" : "Page backs it (AI model)"}</span><span>{c.support.verdict === "supported" ? "yes" : c.support.verdict === "partly" ? "partly" : "no"}{c.support.evidence ? `: “${c.support.evidence}”` : ""}</span></>)}
        <span>{c.check.kind === "paper" ? "Record read" : "Page read"}</span><span>{c.source === "live" ? "live page" : c.source.startsWith("archive:") ? `Internet Archive copy ${c.source.slice(8, 16)}` : c.source.startsWith("record:") ? (c.source.includes("openalex") ? "OpenAlex record" : "Crossref record") : "not opened"}</span>
      </div>
    </li>
  );
}

const KIND_NAME: Record<string, [string, string]> = {
  copy: ["copy", "copies"],
  error: ["dead page", "dead pages"],
  homepage: ["homepage", "homepages"],
  search: ["search page", "search pages"],
  outlet: ["different outlet", "different outlets"],
  quote: ["quote not on the page", "quotes not on the page"],
  missing: ["paper that doesn't exist", "papers that don't exist"],
  paper: ["paper with wrong details", "papers with wrong details"],
};

function cause(c: CheckedAttribution): string {
  if (c.check.kind === "paper") return c.scholar?.exists === "no" ? "missing" : "paper";
  if (c.check.kind !== "article") return c.check.kind;
  return c.check.outlet === "no" ? "outlet" : "quote";
}

function breakdown(data: AnswerCheck): string {
  const n = new Map<string, number>();
  for (const c of data.citations) if (c.check.verdict === "wrong") n.set(cause(c), (n.get(cause(c)) ?? 0) + 1);
  const parts = [...n].map(([k, v]) => `${v} ${(KIND_NAME[k] ?? [k, k])[v === 1 ? 0 : 1]}`);
  return parts.length ? ` (${parts.join(", ")})` : "";
}

export function Result({ data }: { data: AnswerCheck }) {
  return (
    <section className="sw-result" aria-label="Check result">
      <p className="sw-summary">
        {data.citations.length} citations: {data.summary.wrong} wrong {data.summary.wrong === 1 ? "link" : "links"}{breakdown(data)}, {data.summary.holds} right, {data.summary.unverified} couldn&apos;t be verified
      </p>
      <p className="sw-key">
        Each card answers two questions. <strong>Right link?</strong> The page is the named outlet&apos;s own article, it loads, and any quoted words are on it. <strong>Page backs it?</strong> Whether that page supports the sentence: an AI model answers, and the words it quotes from the page must really be there. A paper link is checked against the paper&apos;s record instead: does it exist, and are the authors, year and title right? <em>Couldn&apos;t be verified</em> means the page refused automated visits and has no archived copy, or the records didn&apos;t answer, so Says Who says so instead of guessing.
      </p>
      {data.citations.some((c) => c.readBy === "patterns") && (
        <p className="sw-key">
          The AI model could not read {data.citations.every((c) => c.readBy === "patterns") ? "these sentences" : "some sentences"}, so outlet names and quotes there were read by simple patterns and may be missed.
        </p>
      )}
      <ul className="sw-list">
        {data.citations
          .map((c, i) => ({ c, i }))
          .sort((a, b) => RANK[a.c.check.verdict] - RANK[b.c.check.verdict] || a.i - b.i)
          .map(({ c, i }) => (
            <Citation key={i} c={c} />
          ))}
      </ul>
    </section>
  );
}

