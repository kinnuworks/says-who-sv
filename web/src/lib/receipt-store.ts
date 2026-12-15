// Read a shared receipt from storage. Used by the receipt page (server-rendered) and the API.
import { head } from "@vercel/blob";
import type { AnswerCheck } from "@/lib/check/run";

export type StoredReceipt = { id: string; savedAt: string; result: AnswerCheck };

export async function readReceipt(id: string): Promise<StoredReceipt | null> {
  if (!/^[A-Za-z0-9_-]{12}$/.test(id)) return null;
  try {
    const meta = await head(`receipts/${id}.json`);
    const r = await fetch(meta.url, { next: { revalidate: 300 } });
    if (!r.ok) return null;
    return (await r.json()) as StoredReceipt;
  } catch {
    return null;
  }
}
