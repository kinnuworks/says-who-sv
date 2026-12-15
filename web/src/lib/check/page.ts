// Facts a news page states about itself: who published it, its headline, dates, the original
// it points to, and its readable text. Pure parsing (works in a server route, a script or an
// extension service worker), no AI model.
import { parse, HTMLElement } from "node-html-parser";
import { overlap } from "./text";

export type PageFacts = {
  url: string;
  publisher: string | null; // JSON-LD publisher.name or og:site_name
  headline: string | null; // JSON-LD headline, og:title, or <title>
  published: string | null; // ISO date from JSON-LD/OG/meta
  modified: string | null;
  canonical: string | null; // rel=canonical
  ampCanonical: string | null; // AMP pages point to the full page with rel=canonical too
  isAmp: boolean;
  agency: string | null; // wire service named in the byline ("Associated Press", "Reuters", ...)
  originallyAppeared: string | null; // "This article originally appeared in <outlet>"
  sourceLinks: string[]; // links on another site the page names as its source (copies on Yahoo and the like)
  providerLink: string | null; // the source link in the page's own data (Yahoo's providerContentUrl), when on another site
  text: string; // visible article text
  isErrorPage: boolean;
};

const AGENCIES = ["Associated Press", "Reuters", "AFP", "Agence France-Presse", "Bloomberg", "The Canadian Press", "Press Association", "PA Media", "dpa", "ANI", "PTI"];

function meta(root: HTMLElement, names: string[]): string | null {
  for (const n of names) {
    const el = root.querySelector(`meta[property="${n}"]`) || root.querySelector(`meta[name="${n}"]`) || root.querySelector(`meta[itemprop="${n}"]`);
    const c = el?.getAttribute("content");
    if (c && c.trim()) return c.trim();
  }
  return null;
}

type Json = Record<string, unknown>;

function jsonLdArticles(root: HTMLElement): Json[] {
  const out: Json[] = [];
  for (const s of root.querySelectorAll('script[type="application/ld+json"]')) {
    let data: unknown;
    try {
      data = JSON.parse(s.textContent);
    } catch {
      continue;
    }
    const stack: unknown[] = [data];
    while (stack.length) {
      const x = stack.pop();
      if (Array.isArray(x)) stack.push(...x);
      else if (x && typeof x === "object") {
        const o = x as Json;
        if (Array.isArray(o["@graph"])) stack.push(...(o["@graph"] as unknown[]));
        const t = o["@type"];
        const types = Array.isArray(t) ? t : [t];
        if (types.some((y) => typeof y === "string" && /Article|NewsArticle|Report|BlogPosting|LiveBlogPosting/i.test(y))) out.push(o);
      }
    }
  }
  return out;
}

function nameOf(x: unknown): string | null {
  if (!x) return null;
  if (typeof x === "string") return x;
  if (Array.isArray(x)) return nameOf(x[0]);
  if (typeof x === "object" && typeof (x as Json).name === "string") return (x as Json).name as string;
  return null;
}

function siteOf(raw: string): string | null {
  try {
    const h = new URL(raw).hostname.toLowerCase().replace(/^www\./, "");
    return h.split(".").slice(/\.(?:co|com|org|net|gov|ac|edu)\.[a-z]{2}$/.test(h) ? -3 : -2).join(".");
  } catch {
    return null;
  }
}

/**
 * Where a copy says the story came from: a "provider" URL in the page's own data (Yahoo, MSN),
 * then links to another site whose address reads like this page's headline. Only candidates:
 * the original-finder opens each one and checks it before naming it.
 */
function sourceLinksOf(html: string, body: HTMLElement, url: string, headline: string | null): string[] {
  const here = siteOf(url);
  const out: string[] = [];
  const add = (u: string) => {
    const clean = u.replace(/\\\//g, "/").replace(/&amp;/g, "&");
    if (/^https?:\/\//.test(clean) && siteOf(clean) && siteOf(clean) !== here && !out.includes(clean)) out.push(clean);
  };
  for (const m of html.slice(0, 4_000_000).matchAll(/providerContentUrl\\?"\s*:\s*\\?"(https?:[^"\\]{8,400})/g)) add(m[1]);
  if (headline) {
    const scored: [number, string][] = [];
    for (const a of body.querySelectorAll("a[href]").slice(0, 400)) {
      const href = a.getAttribute("href") ?? "";
      let path: string[];
      try {
        path = new URL(href).pathname.split("/").filter(Boolean);
      } catch {
        continue;
      }
      if (path.length < 2) continue;
      const slug = path.reduce((x, y) => (y.length > x.length ? y : x), "").replace(/[-_]+/g, " ").replace(/\.\w+$/, "");
      const score = overlap(slug, headline);
      if (slug.split(" ").length >= 4 && score >= 0.6) scored.push([score, href]);
    }
    scored.sort((x, y) => y[0] - x[0]).forEach(([, h]) => add(h));
  }
  return out.slice(0, 3);
}

const VOID = new Set("area base br col embed hr img input link meta source track wbr".split(" "));

/** The HTML parser slows down sharply on deeply nested unclosed tags (a page of 50,000 "<div>"s
 *  took minutes). Deeply nested pages are flattened to text plus the few tags read below. */
export function tameHtml(html: string): string {
  const h = html.slice(0, 1_500_000);
  let depth = 0;
  let max = 0;
  for (const m of h.matchAll(/<(\/?)([a-zA-Z][\w-]*)[^>]*?(\/?)>/g)) {
    if (VOID.has(m[2].toLowerCase()) || m[3]) continue;
    depth += m[1] ? -1 : 1;
    if (depth > max) max = depth;
    if (max > 1000) break;
  }
  if (max <= 1000) return h;
  return h.replace(/<(?!\/?(?:title|script|meta|link|h1|time|article|main|p)\b)[^>]*>/gi, " ").replace(/<p\b[^>]*>/gi, "<p>");
}

export function pageFacts(html: string, url: string, status = 200): PageFacts {
  const root = parse(tameHtml(html), { comment: false, blockTextElements: { script: true, style: false, noscript: false } });
  const ld = jsonLdArticles(root)[0] ?? {};
  const title = root.querySelector("title")?.text?.trim() ?? null;

  const canonical = root.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? null;
  const isAmp = root.querySelector("html")?.hasAttribute("amp") || root.querySelector("html")?.hasAttribute("⚡") || /\/amp(\/|$)|[?&]amp/.test(url);

  for (const sel of ["script", "style", "noscript", "nav", "footer", "aside", "form", "svg", "template", "[hidden]", "[aria-hidden=true]"]) root.querySelectorAll(sel).forEach((e) => e.remove());
  // The site's header goes; an article's own header (headline, summary line, byline) stays.
  root.querySelectorAll("header").forEach((e) => {
    if (!e.parentNode || !(e.parentNode as HTMLElement).closest?.("article, main")) e.remove();
  });
  // Text a reader can't see isn't part of the article (and is where a page would hide instructions).
  root.querySelectorAll("[style]").forEach((e) => {
    if (/display\s*:\s*none|visibility\s*:\s*hidden|font-size\s*:\s*0|opacity\s*:\s*0(?![.\d])/i.test(e.getAttribute("style") ?? "")) e.remove();
  });
  const body = root.querySelector("article") ?? root.querySelector("main") ?? root.querySelector("body") ?? root;
  const headline = (typeof ld["headline"] === "string" ? (ld["headline"] as string) : null) ?? meta(root, ["og:title", "twitter:title"]) ?? title;
  const bodyText = body.structuredText.replace(/\n{2,}/g, "\n").trim();
  // The headline is on the page even when a template puts it outside the article: quotes in it count.
  // So is a summary line that templates put above the article, but only if a reader can see it.
  const description = (typeof ld["description"] === "string" ? (ld["description"] as string) : null) ?? meta(root, ["og:description", "description"]);
  const flat = (x: string) => x.replace(/\s+/g, " ").trim();
  const shown = description && !flat(bodyText).includes(flat(description)) && body !== root && flat((root.querySelector("body") ?? root).structuredText).includes(flat(description));
  const lead = [headline && !bodyText.includes(headline.trim()) ? headline.trim() : null, shown ? flat(description!) : null].filter(Boolean).join("\n");
  const text = lead ? `${lead}\n${bodyText}` : bodyText;
  const sourceLinks = sourceLinksOf(html, body, url, headline);
  const provider = html.slice(0, 4_000_000).match(/providerContentUrl\\?"\s*:\s*\\?"(https?:[^"\\]{8,400})/)?.[1]?.replace(/\\\//g, "/") ?? null;
  const providerLink = provider && siteOf(provider) !== siteOf(url) ? provider : null;

  const head = text.slice(0, 1500);
  const tail = text.slice(-1500);
  const agency = AGENCIES.find((a) => new RegExp(`\\b${a}\\b`).test(head) || new RegExp(`\\(${a}\\)|${a} contributed`, "i").test(tail)) ?? null;
  // "This story originally appeared in X": a republished copy. Republishing *instructions*
  // ("republish ... credit X") are not a copy marker, so lines about republishing are skipped.
  const orig = text
    .split("\n")
    .filter((l) => !/republish|reprint|creative commons|credit\b/i.test(l))
    .join("\n")
    .match(/(?:this (?:story|article|piece|report) (?:was )?(?:originally|first) (?:appeared|published) (?:in|on|by|at))\s+([A-Z][^.\n]{2,60})/i);

  const errorish = status >= 400 || (/\b(404|page not found|page can.?t be found|no longer available|doesn.?t exist)\b/i.test((title ?? "") + " " + head) && text.length < 3000);

  return {
    url,
    publisher: nameOf(ld["publisher"]) ?? meta(root, ["og:site_name", "application-name"]),
    headline,
    published: (typeof ld["datePublished"] === "string" ? (ld["datePublished"] as string) : null) ?? meta(root, ["article:published_time", "datePublished", "pubdate", "publishdate", "date", "parsely-pub-date", "sailthru.date"]),
    modified: (typeof ld["dateModified"] === "string" ? (ld["dateModified"] as string) : null) ?? meta(root, ["article:modified_time", "dateModified"]),
    canonical,
    ampCanonical: isAmp ? canonical : null,
    isAmp: Boolean(isAmp),
    agency,
    originallyAppeared: orig ? orig[1].trim() : null,
    sourceLinks,
    providerLink,
    text,
    isErrorPage: errorish,
  };
}
