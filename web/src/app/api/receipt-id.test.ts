import { describe, expect, it } from "vitest";
import { receiptIdFor } from "@/lib/receipt";

describe("receipts are stored once per signed check", () => {
  it("gives the same id for the same signature, and a different one otherwise", () => {
    expect(receiptIdFor("ab".repeat(32))).toBe(receiptIdFor("ab".repeat(32)));
    expect(receiptIdFor("ab".repeat(32))).not.toBe(receiptIdFor("cd".repeat(32)));
    expect(receiptIdFor("ab".repeat(32))).toMatch(/^[A-Za-z0-9_-]{12}$/);
  });
});
