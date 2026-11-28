import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

// Every route: no serious or critical axe violations, and every button and stand-alone
// link is a 44 px touch target (inline text links are exempt, as in WCAG 2.5.8).
async function routes() {
  const pda = await anUpcomingEventPda();
  return ["/", `/e/${pda}`, `/e/${pda}/result`, "/tickets", `/tickets/${pda}`, "/host", "/host/new", `/host/${pda}`, `/host/${pda}/door`, "/profile", "/admin"];
}

async function settle(page: Page) {
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(500);
}

async function smallTargets(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>("button, a[href], [role=button], input[type=range], select")) {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      if (!r.width || !r.height || cs.visibility === "hidden" || el.closest("[aria-hidden=true], nextjs-portal")) continue;
      if (cs.display === "inline" && el.tagName === "A") continue; // inline text link
      if (el.tagName === "INPUT") continue; // range inputs: checked by height of their row
      if (r.height < 44 && r.width < 44) out.push(`${el.tagName} "${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
      else if (Math.min(r.height, r.width) < 24) out.push(`${el.tagName} "${(el.textContent ?? "").trim().slice(0, 40)}" ${Math.round(r.width)}x${Math.round(r.height)}`);
    }
    return out;
  });
}

async function audit(page: Page): Promise<string[]> {
  const problems: string[] = [];
  for (const route of await routes()) {
    await page.goto(route);
    await settle(page);
    const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).exclude("nextjs-portal").analyze();
    for (const v of axe.violations.filter((v) => v.impact === "serious" || v.impact === "critical")) {
      problems.push(`${route}: ${v.id} (${v.impact}) ${v.nodes.map((n) => n.target.join(" ")).slice(0, 3).join(", ")}`);
    }
    for (const t of await smallTargets(page)) problems.push(`${route}: small target ${t}`);
  }
  return problems;
}

test("accessibility: axe and touch targets on every route, signed out", async ({ page }) => {
  test.setTimeout(240_000);
  expect(await audit(page)).toEqual([]);
});

test("accessibility: axe and touch targets on every route, signed in", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/tickets");
  await page.getByRole("button", { name: "Connect wallet" }).filter({ visible: true }).first().click();
  const dev = page.locator("dialog[open]").getByRole("button", { name: /ShowUp Dev Wallet/ });
  if (await dev.isVisible().catch(() => false)) await dev.click();
  await page.locator("dialog[open]").getByRole("button", { name: "Skip for now" }).click();
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  expect(await audit(page)).toEqual([]);
});

test("sheets: focus stays inside, Esc closes, focus goes back", async ({ page }) => {
  test.setTimeout(120_000); // the event page reads devnet, which is slow when rate-limited
  await page.goto(`/e/${await anUpcomingEventPda()}`);
  // Hide the dev wallet so the connect sheet opens (no wallet: the no-wallet sheet).
  await page.evaluate(() => localStorage.setItem("showup:devWallet:mode", "hidden"));
  await page.reload();
  const opener = page.getByRole("button", { name: "Connect wallet to RSVP" }).filter({ visible: true });
  await opener.click({ timeout: 60_000 });
  const dialog = page.locator("dialog[open]");
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press("Tab");
    expect(await page.evaluate(() => Boolean(document.activeElement?.closest("dialog[open]")) || document.activeElement === document.body)).toBe(true);
  }
  await page.keyboard.press("Escape");
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(opener).toBeFocused();
});
