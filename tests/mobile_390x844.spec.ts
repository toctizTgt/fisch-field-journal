import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 390, height: 844 } });

const MOBILE_ROUTES = [
  "/",
  "/rods",
  "/rods?cohort=archive",
  "/rods/santas_wishkeeper",
  "/rods/gift_rod",
  "/compare?rods=masterline_rod,tryhard_rod",
  "/rankings",
  "/wish-planner",
  "/build-lab",
  "/research",
];

test.describe("Mobile 390x844 E2E — Fisch Field Journal", () => {
  test("all routes render HTTP 200 with 0 console/page errors and strict 0 horizontal overflow at 390px", async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    page.on("console", (msg) => {
      if (msg.type() === "error") {
        consoleErrors.push(`[console.error] ${msg.text()}`);
      }
    });
    page.on("pageerror", (err) => {
      pageErrors.push(`[pageerror] ${err.message}`);
    });

    for (const route of MOBILE_ROUTES) {
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `HTTP status for ${route}`).toBe(200);

      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        metrics.scrollWidth,
        `Mobile horizontal overflow on ${route} (${metrics.scrollWidth} > ${metrics.innerWidth})`
      ).toBeLessThanOrEqual(metrics.innerWidth);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("mobile filter drawer, UNKNOWN telemetry notice, and bottom More navigation work cleanly", async ({
    page,
  }) => {
    // Verify UNKNOWN notice on unextracted Gift Rod
    await page.goto("/rods/gift_rod", { waitUntil: "networkidle" });
    await expect(
      page.getByText(/Chưa có dữ liệu đủ tin cậy/)
    ).toBeVisible();

    // Verify slide-up filter drawer on /rods
    await page.goto("/rods", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /Filters \(/ }).click();
    await expect(
      page.getByRole("dialog", { name: "Filter rods" })
    ).toBeVisible();
    await page.getByRole("button", { name: "EVENT_ACTIVE" }).click();
    await page.getByRole("button", { name: /Done \(/ }).click();
    await expect(page).toHaveURL(/state=EVENT_ACTIVE/);

    // Verify Bottom Navigation "More" sheet opens and navigates to Build Lab
    const bottomNav = page.getByRole("navigation", {
      name: "Mobile bottom navigation",
    });
    await bottomNav.getByRole("button", { name: /More/ }).click();
    const moreDialog = page.getByRole("dialog", {
      name: "Additional journal sections",
    });
    await expect(moreDialog).toBeVisible();
    await moreDialog.getByRole("link", { name: "Build Lab" }).click();
    await expect(page).toHaveURL(/\/build-lab/);
  });
});
