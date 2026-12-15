// URL normalisation for citation links copied out of AI search answers.

const TRACKING = /^(utm_[a-z]+|gclid|fbclid|ref|ref_src|cmpid|mc_cid|mc_eid|ocid|xtor|at_medium|at_campaign)$/i;

export function normalizeUrl(raw: string): string {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return raw.trim();
  }
  u.hash = ""; // drops #:~:text= fragments from Google AI Mode / AI Overviews
  for (const k of [...u.searchParams.keys()]) if (TRACKING.test(k)) u.searchParams.delete(k);
  u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
  // Google redirect links
  if (/(?:^|\.)google\.[a-z]{2,3}(?:\.[a-z]{2})?$/.test(u.hostname) && u.pathname === "/url") {
    const target = u.searchParams.get("q") || u.searchParams.get("url");
    if (target && /^https?:\/\//i.test(target)) return normalizeUrl(target);
  }
  let s = u.toString();
  if (s.endsWith("/") && u.pathname !== "/") s = s.slice(0, -1);
  return s;
}

export function host(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase().replace(/^www\./, "").replace(/^amp\./, "");
  } catch {
    return "";
  }
}

const TWO_PART_TLDS = /\.(?:co|com|org|net|gov|ac|edu)\.[a-z]{2}$/;

/** The site a host belongs to: eu.usatoday.com and amp.usatoday.com are both usatoday.com. */
export function site(raw: string): string {
  const h = host(raw) || raw.toLowerCase();
  const parts = h.split(".");
  return parts.slice(TWO_PART_TLDS.test(h) ? -3 : -2).join(".");
}

/** True when the link is a site's front page or a section index rather than an article. */
export function looksLikeHomepage(raw: string): boolean {
  try {
    const u = new URL(raw);
    const segs = u.pathname.split("/").filter(Boolean);
    if (segs.length === 0) return true;
    if (segs.length === 1 && segs[0].length < 20 && !/\d/.test(segs[0]) && !segs[0].includes("-")) return true;
    return false;
  } catch {
    return false;
  }
}

/** Search-results and AI-product pages that are never an article. */
export function looksLikeSearchPage(raw: string): boolean {
  const h = host(raw);
  try {
    const u = new URL(raw);
    if (/(^|\.)google\.[a-z.]+$/.test(h) && (u.pathname.startsWith("/search") || u.searchParams.has("q"))) return true;
    if (/bing\.com$|duckduckgo\.com$|perplexity\.ai$|chatgpt\.com$/.test(h)) return true;
    if (u.pathname.includes("/search")) return true;
  } catch {
    /* ignore */
  }
  return false;
}
