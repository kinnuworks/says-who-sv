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

// From the spec review of 15 Dec: correctly cited real papers must not be called wrong.
describe("review 15 Dec: links", () => {
  it("strips bioRxiv and medRxiv version suffixes", () => {
    for (const p of ["v1", "v1.full", "v2.full.pdf"])
      expect(workIdFromLink(`https://www.biorxiv.org/content/10.1101/2020.03.22.002386${p}`)).toEqual({ kind: "doi", doi: "10.1101/2020.03.22.002386" });
  });
  it("drops trailing markdown and non-ASCII punctuation", () => {
    for (const tail of ["**", "”", "。", "_", "’"]) expect(workIdFromLink(`https://doi.org/10.1038/nature02846${tail}`)).toEqual({ kind: "doi", doi: "10.1038/nature02846" });
  });
  it("refuses a DOI that climbs out of its path", () => {
    expect(workIdFromLink("https://example.com/10.1234/a%2F..%2F..%2F..%2Fhandle%3Fx=1")).toBeNull();
    expect(workIdFromLink("https://doi.org/10.1234/a/../../api")).toBeNull();
  });
  it("does not throw on a malformed percent sign", () => {
    expect(() => workIdFromLink("https://example.com/discount-50%-off")).not.toThrow();
  });
});

describe("review 15 Dec: reading the claim", () => {
  it("takes the first author of a full author list", () => {
    expect(readScholarClaim("Vaswani, A., Shazeer, N., Parmar, N., et al. (2017) introduced the Transformer.").authors[0]).toBe("Vaswani");
    expect(readScholarClaim("Zhang, Y., Li, X., & Wang, Z. (2020) found it.").authors[0]).toBe("Zhang");
    expect(readScholarClaim("Walker MP, Stickgold R (2004) reviewed it.").authors[0]).toBe("Walker");
  });
  it("reads possessives as the surname", () => {
    expect(readScholarClaim("In Walker's (2004) study, sleep helped.")).toMatchObject({ authors: ["Walker"], year: 2004 });
    expect(readScholarClaim("Diekelmann and Born’s 2010 review found it.").authors).toEqual(["Diekelmann", "Born"]);
  });
  it("does not take ordinary capitalised words or venues for authors", () => {
    expect(readScholarClaim("Between 2010 and 2019, rates rose.").authors).toEqual([]);
    expect(readScholarClaim("Smith et al. (Nature, 2019) found it.")).toMatchObject({ authors: ["Smith"], year: 2019 });
    expect(readScholarClaim('Vaswani et al., "Attention Is All You Need," NeurIPS 2017, introduced it.')).toMatchObject({ authors: ["Vaswani"], year: 2017, title: "Attention Is All You Need" });
  });
  it("keeps capitalised name particles", () => {
    expect(readScholarClaim("Van der Berg et al. (2019) found it.").authors[0]).toMatch(/^van der Berg$/i);
    expect(readScholarClaim("De Vries et al. (2019) found it.").authors[0]).toMatch(/^de Vries$/i);
  });
  it("does not take a quoted finding for the title", () => {
    expect(readScholarClaim('Walker et al. (2004) concluded that "sleep loss impairs the consolidation of new memories".').title).toBeNull();
  });
  it("does not read a month as a journal", () => {
    expect(readScholarClaim("Walker et al. published in March 2004 that sleep helps.").venue).toBeNull();
  });
});

describe("review 15 Dec: verdicts", () => {
  const rec = (w: Partial<Work>) => ({ status: "found" as const, work: { ...WORK, ...w } });
  it("with two citations in one sentence, matches the one that names this paper", () => {
    const r = checkScholar(readScholarClaim("Sleep consolidates memory (Walker et al., 2004; Diekelmann & Born, 2010)."), rec({ authors: ["Diekelmann", "Born"], year: 2010 }));
    expect(r.verdict).toBe("holds");
  });
  it("matches particles either way, suffixes and double surnames", () => {
    expect(checkScholar(readScholarClaim("Van der Berg et al. (2019) found it."), rec({ authors: ["van der Berg", "Tan"] })).verdict).toBe("holds");
    expect(familyOf("John Smith Jr.")).toBe("Smith");
    expect(checkScholar(readScholarClaim("García et al. (2019) found it."), rec({ authors: ["López"], authorsFull: ["Juan Carlos García López"] })).verdict).toBe("holds");
  });
  it("treats an abbreviated journal or a preprint record as unknown, not wrong", () => {
    expect(checkScholar(readScholarClaim("Okafor et al. (2019), published in NEJM, found it."), rec({ venue: "New England Journal of Medicine" })).venue).not.toBe("no");
    expect(checkScholar(readScholarClaim("Okafor et al. (2019), published in Nature, found it."), rec({ venue: "arXiv (Cornell University)" })).venue).toBe("unknown");
  });
  it("matches plurals in the topic check", () => {
    expect(checkScholar(readScholarClaim("Bats carry many viruses."), rec({ title: "Bat virus diversity", abstract: null, year: 2019 })).verdict).not.toBe("wrong");
  });
  it("a topic match needs a shared word in the paper's title, not only in its abstract", () => {
    const r = checkScholar(
      readScholarClaim("Author et al. (2013) found that evening exposure to blue light from light-emitting diode (LED) screens suppresses melatonin."),
      rec({ title: "Upregulated expression of FGF13/FHF2 mediates resistance to platinum drugs in cervical cancer cells", abstract: "Loss of FHF2 led to suppressed growth of tumour cells treated with cisplatin.", year: 2013 }),
    );
    expect(r.verdict).not.toBe("holds");
  });
  it("with no abstract and a short title, a topic mismatch can't be told", () => {
    expect(checkScholar(readScholarClaim("(2019) found that e-scooter riders break wrists."), rec({ title: "Editorial", abstract: null })).verdict).toBe("couldn't verify");
  });
});

describe("review 15 Dec: lookups", () => {
  it("a PubMed ID OpenAlex lacks is unverified, not a missing DOI", async () => {
    const d: ScholarDeps = { getJson: async () => ({ status: 404, body: null }) };
    expect(await lookupWork({ kind: "pmid", id: "41234567" }, d)).toMatchObject({ status: "error" });
  });
});

import { findMeantPaper } from "../scholar";

describe("a wrong paper citation names the paper it probably meant", () => {
  const oa = (title: string, year: number, doi: string, authors: string[]) => ({
    display_name: title,
    publication_year: year,
    doi: `https://doi.org/${doi}`,
    authorships: authors.map((a) => ({ author: { display_name: a } })),
  });
  const deps = (results: unknown[], seen: string[] = []): ScholarDeps => ({
    getJson: async (url) => {
      seen.push(url);
      return { status: 200, body: { results } };
    },
  });
  const sentence = "Schellenberg et al. (2004) found that children who received one year of instrumental music lessons showed greater gains in IQ scores compared to peers.";

  it("finds the real paper by its first author, year and topic", async () => {
    const seen: string[] = [];
    const m = await findMeantPaper(readScholarClaim(sentence), sentence, "10.9999/wrong", deps([oa("Mozart in the classroom", 2004, "10.1/x", ["Jane Other", "E. Glenn Schellenberg"]), oa("Music Lessons Enhance IQ", 2004, "10.1111/j.0956-7976.2004.00711.x", ["E. Glenn Schellenberg"])], seen));
    expect(m?.link).toBe("https://doi.org/10.1111/j.0956-7976.2004.00711.x");
    expect(m?.title).toBe("Music Lessons Enhance IQ");
    expect(seen[0]).toContain("raw_author_name.search:Schellenberg");
    expect(seen[0]).toContain("publication_year:2003-2005");
  });
  it("does not offer a paper on another topic, from another year, or the one already cited", async () => {
    expect(await findMeantPaper(readScholarClaim(sentence), sentence, "10.9999/wrong", deps([oa("Soil nitrogen in alpine meadows", 2004, "10.1/y", ["E. Schellenberg"])]))).toBeNull();
    expect(await findMeantPaper(readScholarClaim(sentence), sentence, "10.9999/wrong", deps([oa("Music lessons and IQ", 2010, "10.1/z", ["E. Glenn Schellenberg"])]))).toBeNull();
    expect(await findMeantPaper(readScholarClaim(sentence), sentence, "10.1/z", deps([oa("Music lessons and IQ", 2004, "10.1/z", ["E. Glenn Schellenberg"])]))).toBeNull();
  });
  it("needs a real author name and a year to search", async () => {
    const seen: string[] = [];
    const s = "Author et al. (Year) found that music lessons raise IQ.";
    expect(await findMeantPaper(readScholarClaim(s), s, null, deps([], seen))).toBeNull();
    expect(seen).toHaveLength(0);
  });
  it("comes back empty, not broken, when the records fail", async () => {
    const broken: ScholarDeps = { getJson: async () => { throw new Error("timeout"); } };
    expect(await findMeantPaper(readScholarClaim(sentence), sentence, null, broken)).toBeNull();
  });
});
