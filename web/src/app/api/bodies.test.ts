import { describe, expect, it } from "vitest";
import { POST as check } from "./check/route";
import { POST as receipt } from "./receipt/route";

const post = (body: string, ip: string) =>
  new Request("http://localhost/api", { method: "POST", body, headers: { "content-type": "application/json", "x-real-ip": ip } });

describe("API routes refuse JSON that is not an object", () => {
  for (const body of ["null", "5", "\"text\"", "[]", "true"]) {
    it(`/api/check answers 400 to ${body}`, async () => {
      const res = await check(post(body, `10.9.0.${body.length}`));
      expect(res.status).toBe(400);
    });
    it(`/api/receipt answers 400 to ${body}`, async () => {
      const res = await receipt(post(body, "10.9.1.1"));
      expect(res.status).toBe(400);
    });
  }
});
