// The original-finder: given a wrong citation, name the article it should have pointed to, and
// only when Says Who's own checks pass on that article. Pages and search are stand-ins here.
import { describe, expect, it } from "vitest";
import { pageFacts } from "../page";
import { findOriginal, OriginalDeps } from "../original";
import type { Fetched } from "../fetch";
import { normalizeUrl } from "../url";

const BODY = "The city council voted on Tuesday to extend the night bus service to the harbour district. Council member Rosa Vey said the change would help shift workers who finish after midnight.";
const OTHER = "A new library branch opens next spring with longer weekend hours and a children's reading room.";

function html(o: { site: string; title: string; body?: string; canonical?: string }) {
  return `<html><head><title>${o.title}</title>${o.canonical ? `<link rel="canonical" href="${o.canonical}">` : ""}
  <meta property="og:site_name" content="${o.site}"><meta property="og:title" content="${o.title}"></head>
  <body><article><h1>${o.title}</h1><p>${o.body ?? BODY}</p></article></body></html>`;
}

const ORIGINAL = "https://www.harbourherald.example/news/2025/01/14/night-buses-harbour";
const COPY = "https://news.aggregator.example/articles/night-buses-123.html";

function deps(pages: Record<string, string>, hits: string[] = []): OriginalDeps & { searched: string[] } {
  const searched: string[] = [];
  return {
    searched,
    search: async (q) => { searched.push(q); return hits; },
    open: async (link): Promise<Fetched> => pages[link]
      ? { facts: pageFacts(pages[link], link), source: "live", liveStatus: 200, note: null }
      : { facts: null, source: "none", liveStatus: 404, note: null },
  };
}

describe("findOriginal", () => {
  const copyPage = pageFacts(html({ site: "Aggregator", title: "Council extends night buses to the harbour", canonical: ORIGINAL }), COPY);

  it("follows a copy's canonical link to the outlet's own article, without a search", async () => {
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "Council extends night buses to the harbour" }) });
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald" }, copyPage, Date.now() + 10_000, d);
    expect(o).toEqual({ link: normalizeUrl(ORIGINAL), headline: "Council extends night buses to the harbour", matchedBy: "source link" });
    expect(d.searched).toEqual([]);
  });

  it("rejects a canonical link on a different outlet than the answer named, then searches", async () => {
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "Council extends night buses to the harbour" }) });
    const o = await findOriginal({ link: COPY, outlet: "Valley Post", quote: "Rosa Vey said the change would help shift workers" }, copyPage, Date.now() + 10_000, d);
    expect(o).toBeNull();
    expect(d.searched.length).toBeGreaterThan(0);
  });

  it("rejects a canonical page that is a different story", async () => {
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "New library branch opens in spring", body: OTHER }) });
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald" }, copyPage, Date.now() + 10_000, d);
    expect(o).toBeNull();
  });

  it("searches the copy's own headline when the answer gives no quote or headline", async () => {
    const plainCopy = pageFacts(html({ site: "Aggregator", title: "Council extends night buses to the harbour" }), COPY);
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "Council extends night buses to the harbour" }) }, [COPY, ORIGINAL]);
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald" }, plainCopy, Date.now() + 10_000, d);
    expect(o?.link).toBe(normalizeUrl(ORIGINAL));
    expect(o?.matchedBy).toBe("headline");
    expect(d.searched[0]).toContain("Council extends night buses");
  });

  it("follows a source link the copy names in its own data when its canonical link points to itself", async () => {
    const yahooish = `<html><head><title>Council extends night buses to the harbour</title><link rel="canonical" href="${COPY}">
      <meta property="og:site_name" content="Aggregator"></head><body><article><h1>Council extends night buses to the harbour</h1><p>${BODY}</p>
      <a href="https://www.harbourherald.example/news/2025/01/02/library-branch-opens-in-spring">Earlier: library branch</a></article>
      <script>window.data={"previewLink":"${COPY}","providerContentUrl":"${ORIGINAL}"}</script></body></html>`;
    const p = pageFacts(yahooish, COPY);
    expect(p.sourceLinks).toEqual([ORIGINAL]);
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "Council extends night buses to the harbour" }) });
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald" }, p, Date.now() + 10_000, d);
    expect(o?.matchedBy).toBe("source link");
    expect(d.searched).toEqual([]);
  });

  it("reads a link to another site whose address matches the headline as a source link, not other links", () => {
    const page = `<html><head><title>Council extends night buses to the harbour</title></head><body><article><h1>Council extends night buses to the harbour</h1><p>${BODY}</p>
      <p>Read the original: <a href="${ORIGINAL.replace("night-buses-harbour", "council-extends-night-buses-to-the-harbour")}">Harbour Herald</a></p>
      <a href="https://www.harbourherald.example/news/2025/01/02/library-branch-opens-in-spring">Earlier</a>
      <a href="https://news.aggregator.example/articles/council-extends-night-buses-harbour-99.html">Same site</a></article></body></html>`;
    expect(pageFacts(page, COPY).sourceLinks).toEqual([ORIGINAL.replace("night-buses-harbour", "council-extends-night-buses-to-the-harbour")]);
  });

  it("still names the copy's source as the original when the answer's quote is not in it", async () => {
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "Night buses reach the harbour" }) });
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald", quote: "The mayor promised free parking for every resident next year" }, copyPage, Date.now() + 10_000, d);
    expect(o?.matchedBy).toBe("source link");
  });

  it("never names a live stream, video or topic page as the original", async () => {
    const live = "https://www.harbourherald.example/watch/live";
    const d = deps({ [live]: html({ site: "Harbour Herald", title: "Watch Harbour Herald live" }) }, [live]);
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald", quote: "Rosa Vey said the change would help shift workers" }, null, Date.now() + 10_000, d);
    expect(o).toBeNull();
  });

  it("doesn't pick an original by a short quote, or an undated page when no outlet is named", async () => {
    const junk = "https://dates.example/28-days-ago";
    const d = deps({ [junk]: html({ site: "Dates", title: "28 days ago", body: "What date was 28 days ago? 28 days ago from today was a Sunday in November." }) }, [junk]);
    expect(await findOriginal({ link: COPY, quote: "28 days ago" }, null, Date.now() + 10_000, d)).toBeNull();
    expect(await findOriginal({ link: COPY, headline: "28 days ago" }, null, Date.now() + 10_000, d)).toBeNull();
  });

  it("names no original when the quoted words are not on the candidate page", async () => {
    const d = deps({ [ORIGINAL]: html({ site: "Harbour Herald", title: "Council extends night buses to the harbour" }) }, [ORIGINAL]);
    const o = await findOriginal({ link: COPY, outlet: "Harbour Herald", quote: "The mayor promised free parking for every resident next year" }, null, Date.now() + 10_000, d);
    expect(o).toBeNull();
  });
});
