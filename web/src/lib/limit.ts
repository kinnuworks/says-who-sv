// A first line against abuse of a public, paid endpoint: per-address and per-instance limits kept
// in memory. Spend caps on the API keys are the backstop (owner's to-do list).
const PER_IP = { max: 8, windowMs: 10 * 60_000 };
const PER_INSTANCE_PER_DAY = 400;

const hits = new Map<string, number[]>();
let day = new Date().toISOString().slice(0, 10);
let today = 0;

export function allow(ip: string, now = Date.now()): { ok: true } | { ok: false; retryAfterS: number; why: string } {
  const d = new Date(now).toISOString().slice(0, 10);
  if (d !== day) {
    day = d;
    today = 0;
  }
  if (today >= PER_INSTANCE_PER_DAY) return { ok: false, retryAfterS: 3600, why: "The checker has hit its daily limit. Try again later." };
  const list = (hits.get(ip) ?? []).filter((t) => now - t < PER_IP.windowMs);
  if (list.length >= PER_IP.max) {
    hits.set(ip, list);
    return { ok: false, retryAfterS: Math.ceil((PER_IP.windowMs - (now - list[0])) / 1000), why: `That's ${PER_IP.max} checks in 10 minutes from your address. Try again in a few minutes.` };
  }
  list.push(now);
  hits.set(ip, list);
  today++;
  if (hits.size > 10_000) hits.clear();
  return { ok: true };
}
