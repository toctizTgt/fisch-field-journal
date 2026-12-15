import { expect, test } from "@playwright/test";

test.use({ viewport: { width: 1366, height: 768 } });

const ALL_ROUTES = [
  "/",
  "/rods",
  "/rods?cohort=archive",
  "/rods/tryhard_rod",
  "/compare",
  "/rankings",
  "/wish-planner",
  "/build-lab",
  "/research",
];

test.describe("Desktop 1366x768 E2E — Fisch Field Journal", () => {
  test("all 8+ routes return HTTP 200 with 0 console/page errors and 0 horizontal overflow", async ({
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

    for (const route of ALL_ROUTES) {
      const response = await page.goto(route, { waitUntil: "networkidle" });
      expect(response?.status(), `HTTP status for ${route}`).toBe(200);

      const overflow = await page.evaluate(() => {
        return document.documentElement.scrollWidth - window.innerWidth;
      });
      expect(
        overflow,
        `Horizontal overflow detected on desktop route ${route}`
      ).toBeLessThanOrEqual(0);
    }

    expect(consoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test("Home withholds 100+ Obtainable badge while 5-stat gate is <101 and supports keyboard Tab focus", async ({
    page,
  }) => {
    await page.goto("/", { waitUntil: "networkidle" });
    await expect(page.getByText("100+ Obtainable Verified")).toHaveCount(0);
    await expect(page.getByText(/5-Stat Gate: 55\/101 Verified/)).toBeVisible();

    // Keyboard Tab focus visibility check
    await page.keyboard.press("Tab");
    const focusInfo = await page.evaluate(() => {
      const el = document.activeElement as HTMLElement | null;
      if (!el || el === document.body) return null;
      const style = window.getComputedStyle(el);
      return {
        tag: el.tagName,
        outlineStyle: style.outlineStyle,
        outlineColor: style.outlineColor,
      };
    });
    expect(focusInfo).not.toBeNull();
    expect(focusInfo?.outlineStyle).not.toBe("none");
  });

  test('Rod Index search ("Control -0.37"), URL query sync, and 2-rod compare flow', async ({
    page,
  }) => {
    await page.goto("/rods", { waitUntil: "networkidle" });

    const searchInput = page.locator("#rod-index-search");
    await searchInput.fill("Control -0.37");
    await expect(page).toHaveURL(/q=Control\+-0\.37|q=Control%20-0\.37/);
    await expect(page.getByRole("link", { name: "Tryhard Rod" }).first()).toBeVisible();

    // Clear search and select 2 rods to compare
    await searchInput.fill("");
    await page.getByRole("button", { name: "EVENT_ACTIVE" }).click();
    await expect(page).toHaveURL(/state=EVENT_ACTIVE/);

    const compareButtons = page.getByRole("button", { name: "+ Compare" });
    await compareButtons.nth(0).click();
    await compareButtons.nth(1).click();

    const openCompareLink = page.getByRole("link", { name: /Open Compare \(2\)/ });
    await expect(openCompareLink).toBeVisible();
    await openCompareLink.click();

    await expect(page).toHaveURL(/\/compare\?rods=/);
    await expect(
      page.getByRole("heading", {
        name: /Rod Comparison & Baseline Delta Matrix/,
      })
    ).toBeVisible();
  });

  test("Build Lab triggers Tryhard, Masterline, and Santa's Wishkeeper stat-cap / unverified warnings", async ({
    page,
  }) => {
    await page.goto("/build-lab", { waitUntil: "networkidle" });

    // 1. Tryhard Rod cap preset
    await page
      .getByRole("button", { name: /Tryhard Cap \(-0\.13 & Slash 25%\)/ })
      .click();
    await expect(page).toHaveURL(/rod=tryhard_rod/);
    const warnBox = page.getByTestId("build-lab-warnings");
    await expect(warnBox).toContainText("-0.13");
    await expect(warnBox).toContainText("25%");

    // 2. Masterline 2.25x Weight cap preset
    await page
      .getByRole("button", { name: /Masterline 2\.25× Weight Trap/ })
      .click();
    await expect(page).toHaveURL(/rod=masterline_rod/);
    await expect(warnBox).toContainText("2.25x");

    // 3. Santa's Wishkeeper unverified +50% Fischmas enchant block
    await page
      .getByRole("button", { name: /Wishkeeper \+50% Unverified Block/ })
      .click();
    await expect(page).toHaveURL(/rod=santas_wishkeeper/);
    await expect(page.getByTestId("build-insufficient-evidence")).toHaveText(
      "Not enough evidence to calculate"
    );
  });
});
