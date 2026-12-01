import { expect, test } from "./fixtures";

test("breaking point recomputes the synthetic fallback when inputs change", async ({ page }) => {
  await page.goto("/stress");
  await page.getByRole("tab", { name: "Breaking Point" }).click();
  const panel = page.getByRole("region", { name: "Breaking Point reverse stress testing" });
  const dStar = page.getByText(/^-?\d+\.\d{3}σ$/);
  await expect(panel).toBeVisible();
  const before = await dStar.textContent();
  await page.getByLabel("Target Loss Threshold (%)").fill("40");
  await expect(dStar).not.toHaveText(before ?? "");
});

test("overlap shows the prompt below two funds and recovers above it", async ({ page }) => {
  await page.goto("/overlap");
  const boxes = page.getByRole("checkbox");
  await expect(page.getByText("Select at least 2 funds")).toHaveCount(0);

  const total = await boxes.count();
  for (let i = 0; i < total; i++) {
    if (await boxes.nth(i).isChecked()) await boxes.nth(i).uncheck();
  }
  await expect(page.getByText(/Select at least 2 funds/)).toBeVisible();

  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await expect(page.getByText(/Select at least 2 funds/)).toHaveCount(0);
  await expect(page.getByText("offline-demo")).toBeVisible();
});
