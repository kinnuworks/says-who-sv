// Fixtures here are written for the tests; no publisher's text is copied in.
import { describe, expect, it } from "vitest";
import { findQuote, overlap } from "../text";
import { normalizeUrl, looksLikeHomepage, looksLikeSearchPage, host } from "../url";
import { pageFacts } from "../page";
import { readClaims } from "../extract";
import { checkCitation, publisherMatches, sameDay } from "../match";

const BODY =
  "The city council voted on Tuesday to extend the night bus service to the harbour district. " +
  "Council member Rosa Vey said the change would help shift workers who finish after midnight. " +
  "The new routes start in March and will run every twenty minutes until four in the morning.";

function article(opts: { url: string; site?: string; canonical?: string; title?: string; date?: string; extra?: string }) {
  const ld = JSON.stringify({ "@type": "NewsArticle", headline: opts.title ?? "Council extends night buses to the harbour", datePublished: opts.date ?? "2025-01-14T10:00:00Z", publisher: { name: opts.site ?? "Harbour Herald" } });
  return `<html><head><title>${opts.title ?? "Council extends night buses to the harbour"}</title>
  ${opts.canonical ? `<link rel="canonical" href="${opts.canonical}">` : ""}
  <meta property="og:site_name" content="${opts.site ?? "Harbour Herald"}">
  <script type="application/ld+json">${ld}</script></head>
  <body><nav>Home Sport Weather</nav><article><h1>${opts.title ?? "Council extends night buses to the harbour"}</h1><p>${BODY}</p>${opts.extra ?? ""}</article><footer>Contact us</footer></body></html>`;
}

describe("findQuote", () => {
  it("finds an exact quote after punctuation and case changes", () => {
    expect(findQuote("council member rosa vey said the change would help SHIFT workers", BODY).kind).toBe("exact");
  });
  it("calls a lightly reworded quote altered", () => {
    const r = findQuote("Rosa Vey said the change would really help night shift workers who finish after midnight", BODY);
    expect(r.kind).toBe("altered");
  });
  it("calls words that are not on the page absent", () => {
    expect(findQuote("The mayor promised free parking for every resident next year", BODY).kind).toBe("absent");
  });
});

describe("overlap", () => {
  it("scores shared words", () => {
    expect(overlap("Council extends night buses", "Council extends night buses to the harbour")).toBe(1);
    expect(overlap("Mayor cuts parking fees", "Council extends night buses")).toBeLessThan(0.5);
  });
});

describe("url helpers", () => {
  it("strips text fragments, tracking parameters and www", () => {
    expect(normalizeUrl("https://www.example.com/a/b?utm_source=x&id=3#:~:text=foo")).toBe("https://example.com/a/b?id=3");
  });
  it("unwraps google redirect links", () => {
    expect(host(normalizeUrl("https://www.google.com/url?q=https%3A%2F%2Fexample.org%2Fstory&sa=D"))).toBe("example.org");
  });
  it("spots homepages and search pages", () => {
    expect(looksLikeHomepage("https://example.com/")).toBe(true);
    expect(looksLikeHomepage("https://example.com/2025/01/14/council-night-buses")).toBe(false);
    expect(looksLikeSearchPage("https://www.google.com/search?q=night+buses")).toBe(true);
  });
});

describe("pageFacts", () => {
  it("reads publisher, headline, date and article text without the nav and footer", () => {
    const f = pageFacts(article({ url: "https://harbourherald.com/news/night-buses" }), "https://harbourherald.com/news/night-buses");
    expect(f.publisher).toBe("Harbour Herald");
    expect(f.headline).toContain("night buses");
    expect(f.published).toContain("2025-01-14");
    expect(f.text).toContain("Rosa Vey");
    expect(f.text).not.toContain("Contact us");
  });
  it("marks a 404 as an error page", () => {
    expect(pageFacts("<html><body>Page not found</body></html>", "https://harbourherald.com/x", 404).isErrorPage).toBe(true);
  });
  it("does not read an outlet's own republishing notice as a copy marker", () => {
    const extra = "<p>Republish this story for free. Please credit: this article first appeared in Harbour Herald and include our website.</p>";
    const f = pageFacts(article({ url: "https://harbourherald.com/news/night-buses", extra }), "https://harbourherald.com/news/night-buses");
    expect(f.originallyAppeared).toBeNull();
  });
  it("reads a republished story's credit line", () => {
    const extra = "<p>This story originally appeared in Harbour Herald.</p>";
    const f = pageFacts(article({ url: "https://valleypost.com/night-buses", site: "Valley Post", extra }), "https://valleypost.com/night-buses");
    expect(f.originallyAppeared).toMatch(/Harbour Herald/);
  });
});

describe("checkCitation", () => {
  const url = "https://harbourherald.com/news/night-buses";
  const facts = pageFacts(article({ url }), url);
  const claim = { link: url, outlet: "Harbour Herald ", headline: "Council extends night buses to the harbour", date: "2025-01-14", quote: "the change would help shift workers who finish after midnight" };

  it("holds when outlet, headline, date and quote all match", () => {
    const r = checkCitation(claim, facts);
    expect(r.verdict).toBe("holds");
    expect(r.reasons).toEqual([]);
  });
  it("is wrong when the quoted words are not on the page", () => {
    const r = checkCitation({ ...claim, quote: "The mayor promised free parking for every resident next year" }, facts);
    expect(r.verdict).toBe("wrong");
    expect(r.reasons.join()).toMatch(/not on this page/);
  });
  it("is wrong when the page belongs to another outlet", () => {
    expect(checkCitation({ ...claim, outlet: "Los Angeles Times" }, facts).outlet).toBe("no");
  });
  it("is wrong for a syndicated copy on an aggregator", () => {
    const u = "https://news.yahoo.com/council-extends-night-buses-100000123.html";
    // Real Yahoo copies name their source in the page data (seen on LA Times and Politico copies, 7 Dec 2026).
    const provider = `<script>window.d={"providerContentUrl":"${url}"}</script>`;
    const r = checkCitation({ ...claim, link: u }, pageFacts(article({ url: u, site: "Yahoo News", extra: provider }), u));
    expect(r.kind).toBe("copy");
    expect(r.verdict).toBe("wrong");
  });
  it("holds for an aggregator's own article (no provider, no credit line)", () => {
    const u = "https://news.yahoo.com/council-extends-night-buses-explainer-100000124.html";
    const r = checkCitation({ ...claim, outlet: null, link: u }, pageFacts(article({ url: u, site: "Yahoo News" }), u));
    expect(r.kind).toBe("article");
    expect(r.verdict).toBe("holds");
  });
  it("is wrong for a page whose canonical points elsewhere", () => {
    const u = "https://valleypost.com/night-buses";
    const r = checkCitation({ ...claim, outlet: null, link: u }, pageFacts(article({ url: u, canonical: url }), u));
    expect(r.kind).toBe("copy");
  });
  it("holds for the same article on the outlet's other domain (same path, the page names that outlet)", () => {
    // Seen on DuckDuckGo, 7 Dec 2026: the-independent.com pages carry a canonical on independent.co.uk.
    const u = "https://www.harbour-herald.com/news/2025/night-buses-b3097523.html";
    const canonical = "https://www.harbourherald.co.uk/news/2025/night-buses-b3097523.html";
    const r = checkCitation({ ...claim, outlet: null, link: u }, pageFacts(article({ url: u, canonical }), u));
    expect(r.kind).toBe("article");
    expect(r.verdict).toBe("holds");
  });
  it("is still a copy when a site copies the path under its own name", () => {
    const u = "https://valleypost.com/news/2025/night-buses-b3097523.html";
    const canonical = "https://www.harbourherald.co.uk/news/2025/night-buses-b3097523.html";
    const r = checkCitation({ ...claim, outlet: null, link: u }, pageFacts(article({ url: u, site: "Valley Post", canonical }), u));
    expect(r.kind).toBe("copy");
  });
  it("treats a regional or AMP host of the same site as the same site", () => {
    const u = "https://eu.harbourherald.com/news/night-buses";
    const r = checkCitation({ ...claim, link: u }, pageFacts(article({ url: u, canonical: url }), u));
    expect(r.kind).toBe("article");
    expect(r.verdict).toBe("holds");
  });
  it("keeps a story the outlet republished on its own site, and names where it first ran", () => {
    const extra = "<p>This story originally appeared in Valley Post.</p>";
    const r = checkCitation(claim, pageFacts(article({ url, extra }), url));
    expect(r.verdict).toBe("holds");
    expect(r.reasons.join()).toMatch(/first ran at Valley Post/);
  });
  it("is wrong for an error page or a homepage", () => {
    expect(checkCitation(claim, pageFacts("<html><body>Not found</body></html>", url, 404)).kind).toBe("error");
    expect(checkCitation({ ...claim, link: "https://harbourherald.com/" }, pageFacts(article({ url: "https://harbourherald.com/" }), "https://harbourherald.com/")).kind).toBe("homepage");
  });
  it("says it couldn't verify when the page can't be opened", () => {
    expect(checkCitation(claim, null).verdict).toBe("couldn't verify");
  });
  it("flags a wrong date without calling the citation wrong", () => {
    const r = checkCitation({ ...claim, date: "2023-06-01" }, facts);
    expect(r.date).toBe("no");
    expect(r.verdict).toBe("holds");
  });
});

describe("publisherMatches", () => {
  it("matches when the sentence names two outlets and the page is one of them", () => {
    const u = "https://harbourherald.com/news/x";
    const f = pageFacts(article({ url: u, site: "Harbour Herald" }), u);
    expect(publisherMatches("Valley Post and Harbour Herald", f)).toBe("yes");
    expect(publisherMatches("the Valley Post, Harbour Herald", f)).toBe("yes");
    expect(publisherMatches("Valley Post or Coast TV", f)).toBe("no");
  });
  it("accepts a short form of the outlet's name", () => {
    const u = "https://harbourherald.com/news/x";
    expect(publisherMatches("HH", pageFacts(article({ url: u, site: "Harbour Herald" }), u))).toBe("yes");
  });
  it("accepts a short form spelled through the site's name, and nothing looser", () => {
    const u = "https://nbcharbourcity.com/news/x";
    const f = pageFacts(article({ url: u, site: "NBC Coast" }), u);
    expect(publisherMatches("NBCHC", f)).toBe("yes");
    expect(publisherMatches("CNBC", f)).toBe("no");
  });
  it("matches a short outlet name that is the site's own name", () => {
    const u = "https://hh.org/2026/12/06/story";
    expect(publisherMatches("HH", pageFacts(article({ url: u, site: "Harbour Herald Radio" }), u))).toBe("yes");
  });
  it("ignores a description that names no outlet", () => {
    const u = "https://harbourherald.com/news/x";
    expect(checkCitation({ link: u, outlet: "A local newsletter" }, pageFacts(article({ url: u }), u)).outlet).toBe("unknown");
  });
  it("reads an outlet written with its short form in brackets", () => {
    const u = "https://hhmag.com/us/markets/rates-hold";
    expect(publisherMatches("Harbour Herald Magazine (HH)", pageFacts(article({ url: u, site: "Harbour Herald" }), u))).toBe("yes");
    expect(publisherMatches("Coast Times (CT)", pageFacts(article({ url: u, site: "Harbour Herald" }), u))).toBe("no");
    // The site's name starts with the outlet's initials, while its publisher name is shorter.
    const v = "https://hhmmag.com/us/rates";
    expect(publisherMatches("Harbour Herald Monthly (HHM)", pageFacts(article({ url: v, site: "Harbour Herald" }), v))).toBe("yes");
    expect(publisherMatches("Coast Monthly", pageFacts(article({ url: v, site: "Harbour Herald" }), v))).toBe("no");
  });
  it("ignores a plural or generic source that names no outlet", () => {
    const u = "https://harbourherald.com/news/x";
    for (const outlet of ["News outlets", "outlets", "Local media", "Reports", "Multiple sources"]) {
      expect(checkCitation({ link: u, outlet }, pageFacts(article({ url: u }), u)).outlet).toBe("unknown");
    }
  });
  it("matches a regional outlet on its brand's subdomain", () => {
    const u = "https://la.eater.com/2025/1/14/best-noodles";
    expect(publisherMatches("Eater Los Angeles", pageFacts(article({ url: u, site: "Eater LA" }), u))).toBe("yes");
  });
});

import { findCitations, readClaimPlain } from "../extract";

describe("findCitations", () => {
  it("ties footnote markers and inline links to their sentences", () => {
    const answer = `The council extended night buses to the harbour [1]. Rosa Vey said "the change would help shift workers" (https://valleypost.com/night-buses).\n\n[1] Harbour Herald - https://harbourherald.com/news/night-buses`;
    const c = findCitations(answer);
    expect(c).toHaveLength(2);
    expect(c[0]).toEqual({ sentence: "The council extended night buses to the harbour.", link: "https://harbourherald.com/news/night-buses" });
    expect(c[1].link).toBe("https://valleypost.com/night-buses");
  });
  it("gives a marker on its own line to the sentence before it", () => {
    const c = findCitations("- The council voted to extend night buses.\n [1]\n\n[1] https://harbourherald.com/a");
    expect(c).toEqual([{ sentence: "The council voted to extend night buses.", link: "https://harbourherald.com/a" }]);
  });
  it("reads markdown links", () => {
    const c = findCitations("Buses now run all night, according to the [Harbour Herald](https://harbourherald.com/a/b).");
    expect(c[0].link).toBe("https://harbourherald.com/a/b");
  });
});

describe("findCitations keeps scholarly sentences whole", () => {
  it("does not split after et al. or common abbreviations", () => {
    const c = findCitations("Harris et al. (2014) described array programming with NumPy [1]. Smith et al. found a small effect, e.g. in mice [2].\n\n[1] https://doi.org/10.1038/s41586-020-2649-2\n[2] https://doi.org/10.1000/xyz");
    expect(c.map((x) => x.sentence)).toEqual(["Harris et al. (2014) described array programming with NumPy.", "Smith et al. found a small effect, e.g. in mice."]);
  });
});

describe("findCitations reads numbered claims that carry their own link", () => {
  it("keeps a numbered line as a claim when nothing else points to its number", () => {
    const c = findCitations("Here are sources:\n\n1.  Walker, M. P., et al. (2004) demonstrated that sleep loss impairs memory. [1] https://doi.org/10.1038/nature02846\n2.  Gaultney, J. F. (2011) found better grades with better sleep. [2] https://doi.org/10.1080/02626958.2011.564839");
    expect(c).toEqual([
      { sentence: "Walker, M. P., et al. (2004) demonstrated that sleep loss impairs memory.", link: "https://doi.org/10.1038/nature02846" },
      { sentence: "Gaultney, J. F. (2011) found better grades with better sleep.", link: "https://doi.org/10.1080/02626958.2011.564839" },
    ]);
  });
  it("keeps the author when 'et al.' is written with a no-break space", () => {
    const c = findCitations("1. Chang et\u202fal. (2015) found that e-readers delay melatonin onset [1].\n2. Cajochen et\u00a0al. (2011) reported that tablets suppress melatonin [2].\n\n[1] https://doi.org/10.1073/pnas.1418490112\n[2] https://doi.org/10.1111/j.1365-2869.2011.00900.x");
    expect(c.map((x) => x.sentence)).toEqual([
      "Chang et al. (2015) found that e-readers delay melatonin onset.",
      "Cajochen et al. (2011) reported that tablets suppress melatonin.",
    ]);
  });
  it("keeps DOIs with parentheses whole, inline and in markdown links", () => {
    expect(findCitations("Huang et al. (2020) described the outbreak https://doi.org/10.1016/S0140-6736(20)30183-5.")[0].link).toBe("https://doi.org/10.1016/S0140-6736(20)30183-5");
    expect(findCitations("Huang et al. (2020) described the outbreak [Lancet](https://doi.org/10.1016/S0140-6736(20)30183-5).")[0].link).toBe("https://doi.org/10.1016/S0140-6736(20)30183-5");
  });
  it("keeps a reference-list line whole", () => {
    const c = findCitations("Walker, M. P., & Stickgold, R. (2004). Sleep-dependent learning and memory consolidation. Neuron, 44(1), 121-133. https://doi.org/10.1016/j.neuron.2004.09.012");
    expect(c).toHaveLength(1);
    expect(c[0].sentence).toMatch(/^Walker, M\. P\., & Stickgold, R\. \(2004\)\. Sleep-dependent learning/);
  });
  it("still treats a numbered list as footnotes when the text points to it", () => {
    const c = findCitations("NPR covered it [1].\n\n1. NPR story https://www.npr.org/2025/01/01/story");
    expect(c).toEqual([{ sentence: "NPR covered it.", link: "https://www.npr.org/2025/01/01/story" }]);
  });
});

describe("readClaimPlain", () => {
  it("pulls the quoted words and the credited outlet", () => {
    const r = readClaimPlain('According to the Harbour Herald, Rosa Vey said "the change would help shift workers who finish late".');
    expect(r.outlet).toBe("Harbour Herald");
    expect(r.quote).toBe("the change would help shift workers who finish late");
  });
});

import { focus } from "../support";

describe("focus", () => {
  it("keeps the paragraphs that share words with the sentence when a page is long", () => {
    const filler = Array.from({ length: 200 }, (_, i) => `Unrelated paragraph number ${i} about sports scores and weather.`).join("\n");
    const page = filler + "\nCouncil member Rosa Vey said the night buses will help shift workers.\n" + filler;
    const kept = focus(page, "Rosa Vey said night buses help shift workers", 500);
    expect(kept).toContain("Rosa Vey");
    expect(kept.length).toBeLessThanOrEqual(500);
  });
});

describe("bug check 15 Dec", () => {
  it("checks every link on a footnote line, not only the last", () => {
    const c = findCitations("Rates rose [1].\n\n[1] https://a.example/x https://b.example/y");
    expect(c.map((x) => x.link).sort()).toEqual(["https://a.example/x", "https://b.example/y"]);
  });
  it("still reads a titled footnote with one link", () => {
    const c = findCitations("Rates rose [2].\n\n2. Reuters - Rates rise again https://reuters.example/rates");
    expect(c.map((x) => x.link)).toEqual(["https://reuters.example/rates"]);
  });
});

describe("security review 15 Dec", () => {
  it("reads a page of 50,000 unclosed tags quickly", () => {
    const t = Date.now();
    pageFacts("<html><body>" + "<div>".repeat(50_000) + "</body></html>", "https://example.com/a");
    expect(Date.now() - t).toBeLessThan(3000);
  });
  it("matches a long quote of a few long words against a page repeating them quickly", () => {
    const quote = Array.from({ length: 120 }, (_, i) => "longword" + (i % 6) + "xxxxxxxxxx").join(" ") + " zz";
    const page = Array.from({ length: 50_000 }, (_, i) => (i % 3 === 0 ? "longword" + (i % 6) + "xxxxxxxxxx" : "aa")).join(" ");
    const t = Date.now();
    findQuote(quote, page);
    expect(Date.now() - t).toBeLessThan(1500);
  });
  it("unwraps only Google's own redirect links", () => {
    expect(normalizeUrl("https://evilgoogle.com/url?q=https://www.reuters.com/real-story")).toContain("evilgoogle.com");
  });
  it("keeps the model's reading of a sentence to words that are in that sentence", async () => {
    const cites = [
      { sentence: "The council approved the plan, the Herald reported.", link: "https://a.example/1" },
      { sentence: 'The mayor said "we will finish the bridge by May" at the meeting.', link: "https://b.example/2" },
    ];
    const items = [
      { n: 0, outlet: "Reuters", headline: null, date: null, quote: "a quote that is not in the sentence" },
      { n: 1, outlet: null, headline: null, date: null, quote: null },
      { n: 1, outlet: "Fake", headline: null, date: null, quote: "injected" },
      { n: 7, outlet: "X", headline: null, date: null, quote: "y" },
    ];
    const real = globalThis.fetch;
    globalThis.fetch = (async () => new Response(JSON.stringify({ content: [{ type: "tool_use", input: { items } }] }), { status: 200 })) as typeof fetch;
    try {
      const r = await readClaims(cites, "test-key");
      expect(r[0].quote).toBeNull();
      expect(r[0].outlet).not.toBe("Reuters");
      expect(r[1].quote).toBe("we will finish the bridge by May");
      expect(r).toHaveLength(2);
    } finally {
      globalThis.fetch = real;
    }
  });
});

describe("hostile input stays fast", () => {
  it("reads a long run of capitals without stalling", () => {
    const t = Date.now();
    readClaimPlain("A".repeat(2000) + " x");
    expect(Date.now() - t).toBeLessThan(200);
  });
  it("matches a quote against a huge page stuffed with its words quickly", () => {
    const quote = "council members approved the extended harbour night service yesterday afternoon after lengthy deliberation " .repeat(3);
    const page = "council harbour deliberation afternoon extended ".repeat(60_000);
    const t = Date.now();
    findQuote(quote, page);
    expect(Date.now() - t).toBeLessThan(3000);
  });
  it("never unwraps a redirect to a non-web link", () => {
    expect(normalizeUrl("https://www.google.com/url?q=javascript:alert(1)").startsWith("https://google.com/url")).toBe(true);
  });
});

import { allow } from "../../limit";

describe("rate limit", () => {
  it("lets 8 checks through per address per 10 minutes, then refuses", () => {
    const t = 1_900_000_000_000;
    for (let i = 0; i < 8; i++) expect(allow("203.0.113.9", t + i).ok).toBe(true);
    expect(allow("203.0.113.9", t + 9).ok).toBe(false);
    expect(allow("203.0.113.10", t + 9).ok).toBe(true);
    expect(allow("203.0.113.9", t + 11 * 60_000).ok).toBe(true);
  });
});

describe("readClaims says who read each sentence", () => {
  it("marks every sentence as read by patterns when no AI model key is set", async () => {
    const { readClaims } = await import("../extract");
    const got = await readClaims([{ sentence: 'According to Reuters, the mayor said "we will rebuild".', link: "https://example.com/a" }], "");
    expect(got[0].readBy).toBe("patterns");
    expect(got[0].outlet).toBe("Reuters");
  });
});

describe("sameDay", () => {
  it("reads a date without a year in the page's year", () => {
    expect(sameDay("November 22", "2026-11-22T09:37:47-05:00")).toBe("yes");
    expect(sameDay("Nov. 20", "2026-11-22T09:37:47-05:00")).toBe("no");
  });
  it("keeps a year that is given", () => {
    expect(sameDay("November 22, 2025", "2026-11-22T09:37:47-05:00")).toBe("no");
  });
});

describe("pageFacts keeps the article's own header", () => {
  const html = `<html><head><title>Harbour Herald</title><script type="application/ld+json">{"@type":"NewsArticle","headline":"Port warns there is 'no doubt about the tides'"}</script></head>
<body><header><nav>Home Sports Weather</nav><p>Subscribe to the Harbour Herald</p></header>
<article><header><h1>Port reopens</h1><p>The harbour board will reopen the north pier on Monday after repairs.</p></header>
<p>Work crews finished the decking last week, the board said in a statement on Friday afternoon.</p></article></body></html>`;
  const f = pageFacts(html, "https://harbourherald.com/news/port");
  it("reads the summary line in the article's header", () => {
    expect(findQuote("will reopen the north pier on Monday after repairs", f.text)?.kind).toBe("exact");
  });
  it("leaves out the site's own header", () => {
    expect(f.text).not.toContain("Subscribe to the Harbour Herald");
  });
  it("finds a quote that is only in the headline", () => {
    expect(findQuote("There is no doubt about the tides.", f.text)?.kind).toBe("exact");
  });
});

describe("pageFacts keeps a visible summary line above the article", () => {
  const dek = "The harbour board will reopen the north pier on Monday after repairs.";
  const page = (shown: boolean) => `<html><head><script type="application/ld+json">{"@type":"NewsArticle","headline":"Port reopens","description":"${dek}"}</script></head>
<body><section><h1>Port reopens</h1>${shown ? `<p>${dek}</p>` : ""}</section>
<article><p>Work crews finished the decking last week, the board said in a statement on Friday afternoon.</p></article></body></html>`;
  it("reads it when the page shows it", () => {
    expect(findQuote("will reopen the north pier on Monday", pageFacts(page(true), "https://harbourherald.com/a").text)?.kind).toBe("exact");
  });
  it("leaves it out when it is only in the page's metadata", () => {
    expect(pageFacts(page(false), "https://harbourherald.com/a").text).not.toContain("north pier");
  });
});

describe("findCitations: a link on a line of its own after a label", () => {
  it("keeps the link and reads it with the sentence before", () => {
    const c = findCitations("The council extended night buses to the harbour, the Harbour Herald reported.\n- **URL:** https://harbourherald.example/news/night-buses");
    expect(c).toEqual([{ sentence: "The council extended night buses to the harbour, the Harbour Herald reported. URL:", link: "https://harbourherald.example/news/night-buses" }]);
  });
  it("keeps a labelled link even with nothing before it", () => {
    const c = findCitations("Source: https://harbourherald.example/news/night-buses");
    expect(c.map((x) => x.link)).toEqual(["https://harbourherald.example/news/night-buses"]);
  });
});

