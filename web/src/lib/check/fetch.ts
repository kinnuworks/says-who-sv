// Open a cited page the way a reader would. Server-side; the extension does the same from the
// reader's own browser. Refuses private addresses, caps the size, and falls back to the
// Internet Archive when the live page is gone, saying so.
import dns from "node:dns";
import { lookup } from "node:dns/promises";
import net from "node:net";
import { Agent, fetch as ufetch } from "undici";
import { pageFacts, PageFacts } from "./page";

const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36";
const MAX_BYTES = 4_000_000;

export type Fetched = { facts: PageFacts | null; source: "live" | `archive:${string}` | "none"; liveStatus: number | null; note: string | null };

function privateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    const c = Number(ip.split(".")[2]);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 192 && b === 0 && c === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  const v = ip.toLowerCase();
  const tail = v.match(/(\d+\.\d+\.\d+\.\d+)$/)?.[1];
  if (tail) return v.startsWith("::") ? privateAddress(tail) || !v.startsWith("::ffff:") : true; // ::ffff:a.b.c.d mapped, ::a.b.c.d deprecated
  // Only global unicast (2000::/3) outside NAT64 and 6to4 is public.
  return !/^[23]/.test(v) || v.startsWith("2002:") || v.startsWith("64:ff9b") || v.startsWith("2001:db8");
}

// Every connection resolves the host itself and refuses private addresses at connect time, so a
// name that resolves to a public address for the check and a private one for the connection
// (DNS rebinding) still can't reach anything internal.
const pinned = new Agent({
  connect: {
    lookup: (hostname: string, options: dns.LookupOptions, cb: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void) => {
      dns.lookup(hostname, { ...options, all: true }, (err, addrs) => {
        if (err) return cb(err, []);
        const list = addrs as dns.LookupAddress[];
        if (!list.length || list.some((a) => privateAddress(a.address))) return cb(Object.assign(new Error("private address refused"), { code: "EPRIVATE" }), []);
        if (options.all) cb(null, list);
        else cb(null, list[0].address, list[0].family);
      });
    },
  },
});

export async function safeUrl(raw: string): Promise<URL | null> {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (u.username || u.password) return null;
  if (u.port && u.port !== "80" && u.port !== "443") return null; // web pages only, no port probing
  try {
    const addrs = await Promise.race([lookup(u.hostname, { all: true }), new Promise<never>((_, rej) => setTimeout(() => rej(new Error("dns timeout")), 5000))]);
    if (!addrs.length || addrs.some((a) => privateAddress(a.address))) return null;
  } catch {
    return null;
  }
  return u;
}

async function get(url: string, ms: number, deadline = Date.now() + ms): Promise<{ status: number; body: string; finalUrl: string } | null> {
  // Follow redirects by hand so every hop is checked against private addresses.
  let current = url;
  for (let hop = 0; hop < 6; hop++) {
    const safe = await safeUrl(current);
    if (!safe) return null;
    const left = Math.min(ms, deadline - Date.now());
    if (left < 500) return null;
    let r: Awaited<ReturnType<typeof ufetch>>;
    try {
      r = await ufetch(safe, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" }, redirect: "manual", signal: AbortSignal.timeout(left), dispatcher: pinned });
    } catch {
      return null;
    }
    const loc = r.headers.get("location");
    if (r.status >= 300 && r.status < 400 && loc) {
      current = new URL(loc, current).toString();
      continue;
    }
    const type = r.headers.get("content-type") ?? "";
    if (type && !/html|xml|text/i.test(type)) return { status: r.status, body: "", finalUrl: current };
    const reader = r.body?.getReader();
    if (!reader) return { status: r.status, body: "", finalUrl: current };
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > MAX_BYTES) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
    return { status: r.status, body: Buffer.concat(chunks).toString("utf8"), finalUrl: current };
  }
  return null;
}

/** Closest Internet Archive snapshot, optionally near a date (YYYYMMDD). */
async function archived(link: string, deadline: number, near?: string): Promise<{ snap: string; body: string; status: number } | null> {
  const api = await get(`https://archive.org/wayback/available?url=${encodeURIComponent(link)}${near ? `&timestamp=${near}` : ""}`, 10000, deadline);
  let snap: string | null = null;
  try {
    snap = JSON.parse(api?.body ?? "{}")?.archived_snapshots?.closest?.timestamp ?? null;
  } catch {
    snap = null;
  }
  if (!snap) return null;
  const r = await get(`https://web.archive.org/web/${snap}id_/${link}`, 15000, deadline);
  return r && r.status < 400 ? { snap, body: r.body, status: r.status } : null;
}

/** Opens one cited page. Everything for this link, redirects and the archive included, fits in `budgetMs`. */
export async function openCited(link: string, opts: { timeoutMs?: number; budgetMs?: number } = {}): Promise<Fetched> {
  const deadline = Date.now() + (opts.budgetMs ?? 25_000);
  if (!(await safeUrl(link))) return { facts: null, source: "none", liveStatus: null, note: "not a public web address" };
  const live = await get(link, opts.timeoutMs ?? 15000, deadline);
  if (live && live.status < 400 && live.body) {
    return { facts: pageFacts(live.body, live.finalUrl, live.status), source: "live", liveStatus: live.status, note: null };
  }
  const gone = live && (live.status === 404 || live.status === 410);
  const arch = await archived(link, deadline);
  if (arch) {
    const facts = pageFacts(arch.body, link, arch.status);
    // A dead link still counts against the citation: the reader can't open it.
    if (gone) return { facts: { ...facts, isErrorPage: true }, source: `archive:${arch.snap}`, liveStatus: live!.status, note: `live page returns ${live!.status}; an archived copy from ${arch.snap.slice(0, 8)} exists` };
    return { facts, source: `archive:${arch.snap}`, liveStatus: live?.status ?? null, note: live ? `live page refused us (${live.status}); checked the archived copy from ${arch.snap.slice(0, 8)}` : `live page didn't load; checked the archived copy from ${arch.snap.slice(0, 8)}` };
  }
  if (gone) return { facts: pageFacts(live!.body, live!.finalUrl, live!.status), source: "live", liveStatus: live!.status, note: null };
  // Blocked (401/403/429/5xx) or unreachable with no archive: we don't know, so we don't guess.
  return { facts: null, source: "none", liveStatus: live?.status ?? null, note: live ? `site refused us (${live.status}) and no archived copy exists` : "page didn't load and no archived copy exists" };
}
