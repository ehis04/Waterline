import AxeBuilder from "@axe-core/playwright";

import { ROUTES, expect, test } from "./fixtures";

const BLOCKING_IMPACTS = new Set(["serious", "critical"]);

for (const route of ROUTES) {
  test(`axe: ${route.path} has no serious or critical violations`, async ({ page }) => {
    await page.goto(route.path);
    await expect(page.getByRole("heading", { level: 1, name: route.heading })).toBeVisible();

    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    const blocking = results.violations
      .filter((v) => BLOCKING_IMPACTS.has(v.impact ?? ""))
      .map((v) => `${v.id} (${v.impact}): ${v.nodes.length} node(s) — ${v.nodes[0]?.target.join(" ")}`);

    expect(blocking, blocking.join("\n")).toEqual([]);
  });

  test(`layout: ${route.path} does not scroll horizontally`, async ({ page }) => {
    await page.goto(route.path);
    await expect(page.getByRole("heading", { level: 1, name: route.heading })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}
