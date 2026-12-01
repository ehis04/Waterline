import { test as base, expect, type Page } from "@playwright/test";

/**
 * Browser tests run offline: every call to the API is answered with a 503 so pages
 * exercise their deterministic synthetic fallback, unless a test overrides a route.
 */
export async function blockApi(page: Page): Promise<void> {
  await page.route(/\/v1\//, (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ code: "HTTP_503", message: "API offline in e2e" }),
    }),
  );
}

export const test = base.extend({
  // Named "provide" rather than Playwright's usual "use" so the React hooks lint rule
  // does not mistake the fixture callback for a hook.
  page: async ({ page }, provide) => {
    await blockApi(page);
    await provide(page);
  },
});

export { expect };

export const ROUTES = [
  { path: "/", heading: "Home" },
  { path: "/x-ray", heading: "Portfolio Look-Through X-Ray" },
  { path: "/stress", heading: "Stress Studio" },
  { path: "/risk-diff", heading: "Risk Diff" },
  { path: "/receipts", heading: "Receipt Verifier" },
  { path: "/overlap", heading: "Fictional UCITS Overlap Checker" },
  { path: "/methods", heading: "Quantitative Methods" },
] as const;
