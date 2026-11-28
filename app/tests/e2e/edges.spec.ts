import { expect, test, type Browser } from "@playwright/test";
import { PNG } from "pngjs";
import { anUpcomingEventPda } from "./helpers";

// Full-width coloured blocks must reach both screen edges: no light gaps or seams down the
// sides. Checked on real phone sizes with integer pixel ratios. (With fractional ratios such
// as DevTools' Pixel 7/8 preset, 412 px at 2.625, Chrome's last device pixel column is half
// outside the drawn page and gets its own white, which no page CSS can paint. Real Pixels
// scale to their exact screen width, so that line doesn't appear on the phone itself.)
const PHONES = [
  { name: "iPhone 15", width: 393, height: 852, dpr: 3 },
  { name: "Galaxy S23", width: 360, height: 780, dpr: 3 },
  { name: "iPhone SE", width: 375, height: 667, dpr: 2 },
];

async function edgeColumns(browser: Browser, phone: (typeof PHONES)[number], url: string, rows: [number, number]) {
  const ctx = await browser.newContext({
    viewport: { width: phone.width, height: phone.height },
    deviceScaleFactor: phone.dpr,
    isMobile: true,
    hasTouch: true,
    userAgent: "Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36",
  });
  const page = await ctx.newPage();
  await page.goto(url);
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(1500);
  const png = PNG.sync.read(await page.screenshot());
  await ctx.close();
  const off: string[] = [];
  for (let y = Math.round(rows[0] * phone.dpr); y < Math.round(rows[1] * phone.dpr); y += 5) {
    for (const [x, inner] of [[0, 4], [png.width - 1, png.width - 5]]) {
      const at = (xx: number) => { const i = (png.width * y + xx) << 2; return [png.data[i], png.data[i + 1], png.data[i + 2]]; };
      const px = at(x);
      const ref = at(inner);
      if (px.some((v, k) => Math.abs(v - ref[k]) > 6)) off.push(`x=${x} y=${y}: ${px.join(",")} vs ${ref.join(",")}`);
    }
  }
  return off;
}

test.describe("full-width edges on phones", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "runs once, with its own phone contexts");

  for (const phone of PHONES) {
    test(`landing hero has no light seam on ${phone.name}`, async ({ browser }) => {
      // Text-free band of the hero, between the nav row and the headline.
      expect((await edgeColumns(browser, phone, "/", [66, 80])).slice(0, 5)).toEqual([]);
    });
  }

  for (const phone of PHONES) {
    test(`event banner has no light seam on ${phone.name}`, async ({ browser }) => {
      const pda = await anUpcomingEventPda();
      // Banner rows above the diagonal ShowUp stripe (the buttons sit 12px in from the edges).
      expect((await edgeColumns(browser, phone, `/e/${pda}`, [18, 30])).slice(0, 5)).toEqual([]);
    });
  }

  test("ticket page is dark edge to edge", async ({ browser }) => {
    const pda = await anUpcomingEventPda();
    expect((await edgeColumns(browser, PHONES[0], `/tickets/${pda}`, [300, 700])).slice(0, 5)).toEqual([]);
  });
});
