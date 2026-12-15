// Scholarly links: which links name a paper, what a sentence says about the paper, and the
// verdict against the paper's record. Records are fixed stand-ins; no network.
import { describe, expect, it } from "vitest";
import { checkScholar, familyOf, fromCrossref, fromOpenAlex, lookupWork, readScholarClaim, workIdFromLink, ScholarDeps, Work } from "../scholar";

const WORK: Work = {
  title: "Sleep deprivation impairs memory consolidation in undergraduate students",
  year: 2019,
  authors: ["Okafor", "Lindqvist", "Tan"],
  venue: "Journal of Sleep Research",
  abstract: "We followed 212 undergraduates across one term.",
  doi: "10.1111/jsr.12345",
  record: "https://openalex.org/W1",
};
const found = { status: "found" as const, work: WORK };

describe("workIdFromLink", () => {
  it("reads DOIs from doi.org and publisher paths", () => {
    expect(workIdFromLink("https://doi.org/10.1111/JSR.12345")).toEqual({ kind: "doi", doi: "10.1111/jsr.12345" });
    expect(workIdFromLink("https://dx.doi.org/10.1038/s41586-020-2649-2")).toEqual({ kind: "doi", doi: "10.1038/s41586-020-2649-2" });
    expect(workIdFromLink("https://onlinelibrary.wiley.com/doi/full/10.1111/jsr.12345")).toEqual({ kind: "doi", doi: "10.1111/jsr.12345" });
    expect(workIdFromLink("https://link.springer.com/article/10.1007/s11136-019-02123-x")).toEqual({ kind: "doi", doi: "10.1007/s11136-019-02123-x" });
    expect(workIdFromLink("https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0123456")).toBeNull(); // DOI in the query: not read
  });
  it("keeps old SICI DOIs whole, angle brackets included", () => {
    expect(workIdFromLink("https://doi.org/10.1002/(sici)1099-1344(199612)38:12<1121::aid-jlcr948>3.0.co;2-v")).toEqual({ kind: "doi", doi: "10.1002/(sici)1099-1344(199612)38:12<1121::aid-jlcr948>3.0.co;2-v" });
    expect(workIdFromLink("https://doi.org/10.1002/1097-0142%28197508%2936%3A2%3C616%3A%3Aaid-cncr2820360244%3E3.0.co%3B2-r")).toEqual({ kind: "doi", doi: "10.1002/1097-0142(197508)36:2<616::aid-cncr2820360244>3.0.co;2-r" });
  });
  it("reads arXiv and PubMed ids", () => {
    expect(workIdFromLink("https://arxiv.org/abs/2304.09848")).toEqual({ kind: "arxiv", id: "2304.09848" });
    expect(workIdFromLink("https://arxiv.org/pdf/2304.09848v2.pdf")).toEqual({ kind: "arxiv", id: "2304.09848" });
    expect(workIdFromLink("https://pubmed.ncbi.nlm.nih.gov/31234567/")).toEqual({ kind: "pmid", id: "31234567" });
  });
  it("leaves news and other links alone", () => {
    expect(workIdFromLink("https://www.npr.org/2025/01/14/some-story")).toBeNull();
    expect(workIdFromLink("https://arxiv.org/list/cs.CL/recent")).toBeNull();
    expect(workIdFromLink("not a link")).toBeNull();
  });
});

describe("readScholarClaim", () => {
  it("reads author-year forms", () => {
    expect(readScholarClaim("Okafor et al. (2019) found that sleep loss hurts recall.")).toMatchObject({ authors: ["Okafor"], etAl: true, year: 2019 });
    expect(readScholarClaim("Sleep loss hurts recall (Okafor and Lindqvist, 2019).")).toMatchObject({ authors: ["Okafor", "Lindqvist"], etAl: false, year: 2019 });
    expect(readScholarClaim("A 2019 study by Okafor et al. followed 212 students.")).toMatchObject({ authors: ["Okafor"], etAl: true, year: 2019 });
  });
  it("reads a list of three or more authors", () => {
    expect(readScholarClaim("Liu, Zhang and Liang (2023) found that only 74.5% of citations support their sentence.")).toMatchObject({ authors: ["Liu", "Zhang", "Liang"], year: 2023 });
    expect(readScholarClaim("Sleep loss hurts recall (Okafor, Lindqvist, & Tan, 2019).")).toMatchObject({ authors: ["Okafor", "Lindqvist", "Tan"], year: 2019 });
  });
  it("reads authors written in any script", () => {
    expect(readScholarClaim("Радић et al. (2023) published it.")).toMatchObject({ authors: ["Радић"], etAl: true, year: 2023 });
    expect(readScholarClaim("刘 (2020) published it.")).toMatchObject({ authors: ["刘"], year: 2020 });
    expect(readScholarClaim("Việt et al. (2024) published it.")).toMatchObject({ authors: ["Việt"], year: 2024 });
    expect(readScholarClaim("حمود and الدواؤدی (2009) published it.")).toMatchObject({ authors: ["حمود", "الدواؤدی"], year: 2009 });
  });
  it("reads hyphenated names with any hyphen character", () => {
    expect(readScholarClaim("Ben\u2010David et al. (2015) published it.").authors).toEqual(["Ben\u2010David"]);
    expect(readScholarClaim("Ben-David et al. (2015) published it.").authors).toEqual(["Ben-David"]);
  });
  it("reads APA-style names with initials", () => {
    expect(readScholarClaim("Walker, M. P., et al. (2004) demonstrated it.")).toMatchObject({ authors: ["Walker"], etAl: true, year: 2004 });
    expect(readScholarClaim("Diekelmann, S., & Born, J. (2010) showed it.")).toMatchObject({ authors: ["Diekelmann", "Born"], year: 2010 });
    expect(readScholarClaim("Gaultney, J. F. (2011) found it.")).toMatchObject({ authors: ["Gaultney"], year: 2011 });
  });
  it("reads surname-and-initials names (Vancouver style)", () => {
    expect(readScholarClaim("Shrestha N et al. (2016) concluded that sit-stand desks help.")).toMatchObject({ authors: ["Shrestha"], etAl: true, year: 2016 });
    expect(readScholarClaim("Chau JY et al. (2016) found less back discomfort.")).toMatchObject({ authors: ["Chau"], etAl: true, year: 2016 });
  });
  it("treats a template placeholder as no name", () => {
    expect(readScholarClaim("Author et al. (2023) found that tap water holds microplastics.")).toMatchObject({ authors: [], year: 2023 });
  });
  it("does not take sentence words for authors", () => {
    expect(readScholarClaim("In 2019 researchers found that sleep loss hurts recall.").authors).toEqual([]);
    expect(readScholarClaim("A 2021 meta-analysis found a small effect.")).toMatchObject({ authors: [], year: 2021 });
  });
  it("reads a quoted title and a journal", () => {
    const c = readScholarClaim('The paper "Sleep deprivation impairs memory consolidation" was published in the Journal of Sleep Research.');
    expect(c.title).toBe("Sleep deprivation impairs memory consolidation");
    expect(c.venue).toBe("Journal of Sleep Research");
  });
});

describe("checkScholar", () => {
  it("holds when the record matches", () => {
    const r = checkScholar(readScholarClaim("Okafor et al. (2019) found that sleep loss hurts recall."), found);
    expect(r).toMatchObject({ verdict: "holds", exists: "yes", authors: "yes", year: "yes" });
  });
  it("allows a year off by one, and says so", () => {
    const r = checkScholar(readScholarClaim("Okafor et al. (2020) found it."), found);
    expect(r.verdict).toBe("holds");
    expect(r.reasons.join(" ")).toMatch(/differs by one/);
  });
  it("calls a wrong year wrong", () => {
    const r = checkScholar(readScholarClaim("Okafor et al. (2015) found it."), found);
    expect(r).toMatchObject({ verdict: "wrong", year: "no" });
    expect(r.reasons[0]).toMatch(/from 2019, not 2015/);
  });
  it("calls a wrong first author wrong, even one further down the list", () => {
    expect(checkScholar(readScholarClaim("Brennan et al. (2019) found it."), found)).toMatchObject({ verdict: "wrong", authors: "no" });
    expect(checkScholar(readScholarClaim("Tan et al. (2019) found it."), found)).toMatchObject({ verdict: "wrong", authors: "no" });
  });
  it("calls a different title wrong", () => {
    const r = checkScholar(readScholarClaim('The study "Caffeine intake and exam performance in nursing students" showed it.'), found);
    expect(r).toMatchObject({ verdict: "wrong" });
    expect(r.reasons[0]).toMatch(/its title is/);
  });
  it("calls a missing paper wrong and an unanswered lookup unverified", () => {
    expect(checkScholar(readScholarClaim("Okafor (2019)"), { status: "missing", how: "the DOI registry has no such DOI" })).toMatchObject({ verdict: "wrong", exists: "no" });
    expect(checkScholar(readScholarClaim("Okafor (2019)"), { status: "error", how: "timeout" })).toMatchObject({ verdict: "couldn't verify" });
  });
  it("with no author or title named, holds only when the paper is about the sentence's topic", () => {
    expect(checkScholar(readScholarClaim("Sleep deprivation hurts memory consolidation in undergraduates."), found)).toMatchObject({ verdict: "holds", authors: "unknown" });
    const r = checkScholar(readScholarClaim("(2021) found that electric-scooter injuries resulted in higher rates of facial fractures."), {
      status: "found",
      work: { ...WORK, title: "Corrigendum to “Who provides what care? An analysis of clinical focus”", year: 2021, abstract: null },
    });
    expect(r.verdict).toBe("wrong");
    expect(r.reasons[0]).toMatch(/about something else/);
  });
  it("with no author named and one shared word, it can't tell", () => {
    const r = checkScholar(readScholarClaim("Author et al. (2019) found that sleep apps changed bedtime habits."), { status: "found", work: { ...WORK, title: "Sleep in shift-working nurses", year: 2019, abstract: null } });
    expect(r.verdict).toBe("couldn't verify");
  });
  it("leaves the topic alone when the author and year match", () => {
    expect(checkScholar(readScholarClaim("Okafor et al. (2019) found that exams went better after naps."), found).verdict).toBe("holds");
  });
  it("tells non-Latin names apart", () => {
    const w = { ...WORK, authors: ["Радић", "Tan"] };
    expect(checkScholar(readScholarClaim("Радић et al. (2019) found it."), { status: "found", work: w }).authors).toBe("yes");
    expect(checkScholar(readScholarClaim("Ключевский et al. (2019) found it."), { status: "found", work: w }).authors).toBe("no");
  });
  it("folds accents and particles in names", () => {
    const w = { ...WORK, authors: ["Müller", "van der Berg"] };
    expect(checkScholar(readScholarClaim("Muller et al. (2019) found it."), { status: "found", work: w }).authors).toBe("yes");
    expect(familyOf("Jan van der Berg")).toBe("van der Berg");
    expect(familyOf("Smith, Jane")).toBe("Smith");
  });
});

describe("record parsing", () => {
  it("reads OpenAlex, rebuilding the abstract", () => {
    const w = fromOpenAlex({
      id: "https://openalex.org/W9",
      doi: "https://doi.org/10.1/ABC",
      display_name: "A title",
      publication_year: 2021,
      authorships: [{ author: { display_name: "Ada Lovelace" } }, { author: { display_name: "Charles Babbage" } }],
      primary_location: { source: { display_name: "Nature" } },
      abstract_inverted_index: { world: [1], Hello: [0] },
    });
    expect(w).toMatchObject({ title: "A title", year: 2021, authors: ["Lovelace", "Babbage"], venue: "Nature", abstract: "Hello world", doi: "10.1/abc" });
  });
  it("reads Crossref", () => {
    const w = fromCrossref({ DOI: "10.1/X", title: ["<i>Tagged</i> title"], author: [{ family: "Hopper" }], issued: { "date-parts": [[2018, 3]] }, "container-title": ["Science"] });
    expect(w).toMatchObject({ title: "Tagged title", year: 2018, authors: ["Hopper"], venue: "Science", doi: "10.1/x" });
  });
});

describe("lookupWork", () => {
  const deps = (table: Record<string, { status: number; body: unknown }>): ScholarDeps & { asked: string[] } => {
    const asked: string[] = [];
    return { asked, getJson: async (url) => { asked.push(url); return table[url] ?? { status: 404, body: null }; } };
  };
  it("uses OpenAlex first", async () => {
    const d = deps({ "https://api.openalex.org/works/doi:10.1/x": { status: 200, body: { id: "W", display_name: "T", publication_year: 2020, authorships: [] } } });
    expect((await lookupWork({ kind: "doi", doi: "10.1/x" }, d)).status).toBe("found");
    expect(d.asked).toHaveLength(1);
  });
  it("falls back to Crossref", async () => {
    const d = deps({ "https://api.crossref.org/works/10.1%2Fx": { status: 200, body: { message: { DOI: "10.1/x", title: ["T"] } } } });
    expect(await lookupWork({ kind: "doi", doi: "10.1/x" }, d)).toMatchObject({ status: "found", work: { title: "T" } });
  });
  it("says missing only when the DOI registry has no such DOI", async () => {
    const none = deps({ "https://doi.org/api/handles/10.1/x": { status: 404, body: { responseCode: 100 } } });
    expect(await lookupWork({ kind: "doi", doi: "10.1/x" }, none)).toMatchObject({ status: "missing" });
    const registered = deps({ "https://doi.org/api/handles/10.1/x": { status: 200, body: { responseCode: 1 } } });
    expect(await lookupWork({ kind: "doi", doi: "10.1/x" }, registered)).toMatchObject({ status: "error" });
  });
  it("maps arXiv ids to their DataCite DOI", async () => {
    const d = deps({ "https://api.openalex.org/works/doi:10.48550/arxiv.2304.09848": { status: 200, body: { id: "W", display_name: "Evaluating Verifiability", publication_year: 2023, authorships: [] } } });
    expect(await lookupWork({ kind: "arxiv", id: "2304.09848" }, d)).toMatchObject({ status: "found" });
  });
});
