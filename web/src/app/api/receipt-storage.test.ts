import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { sign } from "@/lib/receipt";
import { POST } from "./receipt/route";

// Bug check on 8516727: with no BLOB_READ_WRITE_TOKEN, sharing a valid check gave an empty 500.
describe("sharing a check on a server with no receipt storage", () => {
  const saved = { secret: process.env.RECEIPT_SECRET, blob: process.env.BLOB_READ_WRITE_TOKEN };
  beforeEach(() => {
    process.env.RECEIPT_SECRET = "test-secret-for-receipt-storage";
    delete process.env.BLOB_READ_WRITE_TOKEN;
  });
  afterEach(() => {
    if (saved.secret === undefined) delete process.env.RECEIPT_SECRET;
    else process.env.RECEIPT_SECRET = saved.secret;
    if (saved.blob !== undefined) process.env.BLOB_READ_WRITE_TOKEN = saved.blob;
  });

  it("says plainly that sharing needs storage, with a 503", async () => {
    const result = { checkedAt: new Date().toISOString(), cards: [] };
    const req = new Request("http://localhost/api/receipt", {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.77" },
      body: JSON.stringify({ result, signature: sign(result) }),
    });
    const res = await POST(req);
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/BLOB_READ_WRITE_TOKEN/);
  });
});
