// The demo path, against the real checker: live page fetches and the real AI model.
import { expect, test } from "@playwright/test";

test("first screen shows a real checked answer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Says Who" })).toBeVisible();
  const result = page.getByRole("region", { name: "Check result" });
  await expect(result).toContainText(/\d+ citations: \d+ wrong/);
  await expect(result.getByText("Wrong", { exact: false }).first()).toBeVisible();
});

test("paste an answer and check it live", async ({ page }) => {
  await page.goto("/?state=empty");
  const box = page.getByLabel("AI answer with source links");
  await expect(box).toHaveValue("");
  // A real dead link and a real section page: both must come back wrong, from live fetches.
  await box.fill(
    'The Los Angeles Times said the city "will speed up permits for rebuilding" [1]. ABC7 covered the fires as they happened [2].\n\n[1] https://www.latimes.com/this-page-does-not-exist-says-who-check\n[2] https://abc7.com/socalfirestorms',
  );
  await page.getByRole("button", { name: "Check the sources" }).click();
  const result = page.getByRole("region", { name: "Check result" });
  await expect(result).toContainText("2 citations: 2 wrong", { timeout: 90_000 });
  await expect(result).toContainText("error page");
  await expect(result).toContainText("homepage or section page");
});

test("an answer with no links says so", async ({ page }) => {
  await page.goto("/?state=empty");
  const box = page.getByLabel("AI answer with source links");
  await expect(box).toHaveValue(""); // the empty state has been applied after hydration
  await box.fill("No sources here at all.");
  await page.getByRole("button", { name: "Check the sources" }).click();
  await expect(page.getByText("No source links found")).toBeVisible({ timeout: 30_000 });
});

test("a live check can be shared as a receipt, and a forged one is refused", async ({ page, request }) => {
  await page.goto("/?state=empty");
  const box = page.getByLabel("AI answer with source links");
  await expect(box).toHaveValue("");
  await box.fill("ABC7 kept a running page of fire coverage [1].\n\n[1] https://abc7.com/socalfirestorms");
  await page.getByRole("button", { name: "Check the sources" }).click();
  await expect(page.getByRole("region", { name: "Check result" })).toContainText("1 citations: 1 wrong", { timeout: 90_000 });
  await page.getByRole("button", { name: /Share this check/ }).click();
  const receipt = page.getByRole("link", { name: /\/r\// });
  await expect(receipt).toBeVisible({ timeout: 30_000 });
  await receipt.click();
  await expect(page.getByRole("region", { name: "Check result" })).toContainText("1 citations: 1 wrong");
  const forged = await request.post("/api/receipt", { data: { result: { checkedAt: "x", citations: [], summary: { holds: 9, wrong: 0, unverified: 0 } }, signature: "00" } });
  expect(forged.status()).toBe(403);
});
