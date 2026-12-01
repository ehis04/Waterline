import { expect, test } from "./fixtures";

/**
 * J1: a first-time visitor inspects a demo portfolio end to end — look-through
 * X-Ray, the method behind it, a historical stress, and receipt verification.
 */
test("J1: x-ray, method, stress and receipt verification", async ({ page }) => {
  await page.goto("/");
  const nav = page.getByRole("navigation", { name: "Main navigation" });

  await nav.getByRole("link", { name: "X-Ray" }).click();
  await expect(page).toHaveURL(/\/x-ray$/);
  await expect(page.getByRole("heading", { level: 1, name: "Portfolio Look-Through X-Ray" })).toBeVisible();

  const metrics = page.getByRole("region", { name: "X-Ray summary metrics" });
  const hhiAt3 = await metrics.getByText(/^0\.\d{4}$/).first().textContent();

  const depth = page.getByRole("group", { name: "Depth selector" });
  await depth.getByRole("button", { name: "1", exact: true }).click();
  await expect(depth.getByRole("button", { name: "1", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expect(metrics.getByText(/^0\.\d{4}$/).first()).not.toHaveText(hhiAt3 ?? "");

  const portfolio = page.getByLabel("Select portfolio");
  const options = await portfolio.locator("option").allTextContents();
  expect(options.length).toBeGreaterThan(1);
  await portfolio.selectOption({ index: 1 });
  await expect(page.getByRole("region", { name: "Leaf holdings table" }).getByRole("row").nth(1)).toBeVisible();

  await page.getByRole("link", { name: /Look-Through & Overlap Method/ }).click();
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Look-Through");

  await nav.getByRole("link", { name: "Stress" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Stress Studio" })).toBeVisible();
  const scenarios = page.getByRole("region", { name: "Historical scenarios" }).getByRole("button");
  expect(await scenarios.count()).toBeGreaterThan(1);
  const summary = page.getByRole("region", { name: "Portfolio impact summary" });
  const before = await summary.textContent();
  await scenarios.nth(1).click();
  await expect(summary).not.toHaveText(before ?? "");
  await expect(page.getByRole("region", { name: "Position impacts table" })).toBeVisible();

  await nav.getByRole("link", { name: "Receipts" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Receipt Verifier" })).toBeVisible();
  await page.getByRole("button", { name: "Load Sample Receipt" }).click();
  await page.getByRole("button", { name: "Verify Receipt" }).click();
  await expect(page.getByRole("status", { name: "Verification result" })).toContainText(/valid/i);

  await page.getByRole("button", { name: "Load Tampered Sample" }).click();
  await page.getByRole("button", { name: "Verify Receipt" }).click();
  await expect(page.getByRole("status", { name: "Verification result" })).toContainText(/tampered/i);
});

test("receipt chip copies the full hash", async ({ page, context, browserName }) => {
  test.skip(browserName !== "chromium", "clipboard permissions are chromium-only");
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.goto("/");
  const chip = page.getByRole("button", { name: /receipt hash/i });
  await chip.click();
  await expect(chip).toContainText("Copied");
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe("a1b2c3d4e5f6a1b2c3d4");
});
