import { expect, test, type Page } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

// Every main route at phone, tablet and browser widths (design: 390 phone layouts, the
// web-*.png layouts from 760px). Runs once, in the desktop project, resizing the page.
const WIDTHS = [390, 768, 1440] as const;

/** Routes with the floating nav on phones (the event page has its RSVP bar instead). */
const WITH_FLOATING_NAV = new Set(["/", "/tickets", "/host", "/profile"]);

async function routes(): Promise<string[]> {
  const pda = await anUpcomingEventPda();
  return ["/", `/e/${pda}`, "/tickets", "/host", "/host/new", "/profile"];
}

async function noHorizontalScroll(page: Page) {
  const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
  expect(scroll, "page is wider than the screen").toBeLessThanOrEqual(client);
}

test.describe("responsive layouts", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "resizes a desktop browser");

  for (const width of WIDTHS) {
    test(`main routes at ${width}px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      for (const route of await routes()) {
        await page.goto(route);
        await page.waitForLoadState("networkidle").catch(() => {});
        await noHorizontalScroll(page);
        const topLinks = page.getByRole("link", { name: "My tickets" });
        const floating = page.locator("nav.fixed");
        if (width < 760) {
          await expect(topLinks, `${route}: top nav hidden on phones`).toHaveCount(0);
          if (WITH_FLOATING_NAV.has(route)) await expect(floating.first(), `${route}: floating nav on phones`).toBeVisible();
        } else {
          await expect(topLinks.first(), `${route}: top nav on browsers`).toBeVisible();
          await expect(floating, `${route}: no floating nav on browsers`).toBeHidden();
          const header = page.getByRole("link", { name: "ShowUp home" }).locator("xpath=..");
          const box = await header.evaluate((el) => {
            const cs = getComputedStyle(el);
            return { max: cs.maxWidth, left: cs.paddingLeft, right: cs.paddingRight };
          });
          expect(box).toEqual({ max: "1200px", left: "32px", right: "32px" });
        }
      }
    });
  }

  // Phone layouts fill the width up to 760px: no strips of bare page at the sides (seen on
  // bigger phones and in landscape when screens were capped at 430px).
  for (const width of [360, 430, 480, 600, 759]) {
    test(`no side gutters at ${width}px`, async ({ page }) => {
      test.setTimeout(120_000);
      await page.setViewportSize({ width, height: 900 });
      for (const route of await routes()) {
        await page.goto(route);
        await page.waitForLoadState("networkidle").catch(() => {});
        const bare = await page.evaluate((w) => {
          const out: string[] = [];
          for (const y of [40, 200, 400]) {
            for (const x of [1, w - 2]) {
              const el = document.elementFromPoint(x, y);
              if (!el || el === document.body || el === document.documentElement) out.push(`${x},${y}`);
            }
          }
          return out;
        }, width);
        expect(bare, `${route} at ${width}px: bare page at the edges`).toEqual([]);
      }
    });
  }

  test("browser right panels stay in view while scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(`/e/${await anUpcomingEventPda()}`);
    await expect(page.getByRole("region", { name: "Deposit" })).toHaveCSS("position", "sticky");
    await page.goto("/host/new");
    // Creating needs a wallet: the dev test wallet is the only one, so it connects directly.
    await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).first().click();
    await page.locator("dialog[open]").getByRole("button", { name: "Skip for now" }).click();
    await expect(page.getByRole("complementary", { name: "Preview and create" })).toHaveCSS("position", "sticky");
  });
});
