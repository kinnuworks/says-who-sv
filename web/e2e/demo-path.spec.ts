// The demo path, against the real checker: live page fetches and the real AI model.
import { expect, test } from "@playwright/test";

test("first screen shows a real checked answer", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Says Who" })).toBeVisible();
  const result = page.getByRole("region", { name: "Check result" });
  await expect(result).toContainText(/\d+ citations: \d+ wrong/);
  await expect(result.getByText("Wrong", { exact: false }).first()).toBeVisible();
});

test("the first screen's example is checked again live by the server, and says how the live run compares", async ({ page }) => {
  await page.goto("/");
  const live = page.getByRole("status", { name: "Live re-check" });
  await expect(live).toContainText(/live/i);
  await expect(live).toContainText(/Checked again live at \d\d:\d\d UTC.*same verdict on \d+ of \d+ citations/, { timeout: 90_000 });
  // The paper answer comes back from live registry lookups too.
  await page.getByRole("button", { name: /Papers/ }).click();
  await expect(live).toContainText(/Checked again live at \d\d:\d\d UTC.*same verdict on \d+ of 5 citations/, { timeout: 90_000 });
});

test("a wrong copy on the first screen names the outlet's own article", async ({ page }) => {
  await page.goto("/");
  const result = page.getByRole("region", { name: "Check result" });
  const original = result.getByText("The original:", { exact: false }).first();
  await expect(original).toBeVisible();
  await expect(original.getByRole("link")).toHaveAttribute("href", /latimes\.com\/california\/story\//);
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

test("the receipt linked from the submission text shows its result in the page itself, with no loading step", async ({ request }) => {
  const r = await request.get("/r/cVtCFebhRkKI");
  expect(r.status()).toBe(200);
  const html = (await r.text()).replace(/<!-- -->/g, ""); // React marks text-node boundaries with empty comments
  expect(html).toContain("13 citations:");
  expect(html).not.toContain("Loading the receipt");
  const missing = await request.get("/r/AAAAAAAAAAAA");
  expect(await missing.text()).toContain("No such receipt");
});

test("the first screen's measured results lead with the real AI references and the planned forward test", async ({ page }) => {
  await page.goto("/");
  const stats = page.getByRole("region", { name: "Measured results" });
  const values = await stats.locator(".sw-stats__value").allTextContents();
  expect(values).toEqual(["79 of 160", "42 of 44", "794 of 829"]);
  await expect(stats).toContainText("flagged all 79");
  await expect(stats).toContainText("not real users");
});

test("the first page says how it checks, how well it works and its limits", async ({ page }) => {
  await page.goto("/");
  const how = page.getByRole("region", { name: "How it checks" });
  await expect(how).toContainText("found word for word on the page");
  const well = page.getByRole("region", { name: "How well it works" });
  await expect(well).toContainText("794 of 829");
  await expect(well).toContainText("38 of the 40");
  // Forward test 3 (15 Dec, planned before the run): its result is on the first page.
  await expect(well).toContainText("42 of 44");
  await expect(well).toContainText("none of the 204 wrong links");
  await expect(well).toContainText("Says Who checked 42 and found 3 that credit an outlet the link isn't from");
  await expect(well).toContainText("found the outlet a sentence credits in 27");
  const limits = page.getByRole("region", { name: "Limits and responsible use" });
  await expect(limits).toContainText("no real users");
});

test("the first page shows what changed after each test, with before and after numbers", async ({ page }) => {
  await page.goto("/");
  const changes = page.getByRole("region", { name: "What changed after each test" });
  await expect(changes.getByRole("listitem")).toHaveCount(5);
  await expect(changes).toContainText("3 of 48");
  await expect(changes).toContainText("27 of 48");
  await expect(changes).toContainText("0 of 8");
  await expect(changes).toContainText("215 of 228");
  await expect(changes).toContainText("232 of 232");
  await expect(changes).toContainText("13 of 15");
  const well = page.getByRole("region", { name: "How well it works" });
  await expect(well).toContainText("232 of 232");
});

test("a paper link is checked against the paper's record", async ({ page }) => {
  await page.goto("/?state=empty");
  const box = page.getByLabel("AI answer with source links");
  await expect(box).toHaveValue("");
  await box.fill("Harris et al. (2014) described array programming with NumPy [1].\n\n[1] https://doi.org/10.1038/s41586-020-2649-2");
  await page.getByRole("button", { name: "Check the sources" }).click();
  const result = page.getByRole("region", { name: "Check result" });
  await expect(result).toContainText("Real paper, but the details are wrong", { timeout: 60_000 });
  await expect(result).toContainText("from 2020, not 2014");
  await expect(result).toContainText("Array programming with NumPy");
});

test("other real answers can be picked as examples", async ({ page }) => {
  await page.goto("/");
  const picker = page.getByRole("group", { name: "Real answers to try" });
  await picker.getByRole("button", { name: "COP31 climate talks" }).click();
  await expect(page.getByText("asked “What have news outlets reported this month about the UN climate talks", { exact: false })).toBeVisible();
  const result = page.getByRole("region", { name: "Check result" });
  await expect(result).toContainText(/10 citations: 0 wrong links, 10 right/);
  await expect(page.getByLabel("AI answer with source links")).toHaveValue(/COP31/);
});

test("the first screen says it checks papers too, and a real paper answer is one of the examples", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Every citation in an AI answer, checked.");
  const picker = page.getByRole("group", { name: "Real answers to try" });
  await picker.getByRole("button", { name: "Papers: blue light and sleep" }).click();
  const result = page.getByRole("region", { name: "Check result" });
  await expect(result).toContainText(/5 citations: 3 wrong/);
  await expect(result).toContainText("No such paper: this DOI does not exist");
  await expect(page.getByText("couldn't be verified means", { exact: false })).toBeVisible();
});
