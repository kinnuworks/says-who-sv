// Receipts: a check result signed by the server, so a shared receipt can only come from a check
// Says Who really ran (nobody can store a made-up verdict under this site's name).
import crypto from "node:crypto";

function secret(): string {
  const s = process.env.RECEIPT_SECRET;
  if (!s) throw new Error("RECEIPT_SECRET is not set");
  return s;
}

export function sign(payload: unknown): string {
  return crypto.createHmac("sha256", secret()).update(JSON.stringify(payload)).digest("hex");
}

export function verify(payload: unknown, signature: string): boolean {
  const want = Buffer.from(sign(payload), "hex");
  const got = Buffer.from(String(signature), "hex");
  return want.length === got.length && crypto.timingSafeEqual(want, got);
}

/** A receipt's id comes from its signature, so one signed check is stored once. */
export function receiptIdFor(signature: string): string {
  return crypto.createHash("sha256").update(signature).digest("base64url").slice(0, 12);
}

export function newId(): string {
  return crypto.randomBytes(9).toString("base64url"); // 12 characters, unguessable
}
