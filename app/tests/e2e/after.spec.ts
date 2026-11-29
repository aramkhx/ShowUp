import { expect, test, type Page } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

async function connectFreshDevWallet(page: Page) {
  await page.getByRole("button", { name: /Connect/ }).first().click();
  const dev = page.locator("dialog[open]").getByRole("button", { name: /ShowUp Dev Wallet/ });
  if (await dev.isVisible().catch(() => false)) await dev.click();
  await page.locator("dialog[open]").getByRole("button", { name: "Skip for now" }).click();
}

test("after the event: signed out asks to connect", async ({ page }) => {
  const pda = await anUpcomingEventPda();
  await page.goto(`/e/${pda}/result`);
  await expect(page.getByText("Connect your wallet to see how this event went for you.").filter({ visible: true })).toBeVisible();
});

test("after the event: a bad link says so", async ({ page }) => {
  await page.goto("/e/not-a-key/result");
  await expect(page.getByText("That isn't an event link.").filter({ visible: true })).toBeVisible();
});

test("after the event: a wallet with no RSVP gets a plain message", async ({ page }) => {
  const pda = await anUpcomingEventPda();
  await page.goto(`/e/${pda}/result`);
  await connectFreshDevWallet(page);
  await expect(page.getByText(/There's no result for this wallet here/)).toBeVisible({ timeout: 30_000 });
});

test("profile: a fresh wallet is New, with nothing earned", async ({ page }) => {
  await page.goto("/profile");
  await expect(page.getByText("Connect your wallet to see your band.")).toBeVisible();
  await connectFreshDevWallet(page);
  await expect(page.getByText("Your band")).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText("You lock 100% at events from verified hosts.", { exact: false })).toBeVisible();
  await expect(page.getByText("+0.00")).toBeVisible();
  await page.getByRole("button", { name: /Attendance history/ }).click();
  await expect(page.getByText("Your events show up here once their hosts settle them.")).toBeVisible();
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByLabel("Your name")).toBeVisible();
});

test("admin: other wallets see a plain message", async ({ page }) => {
  await page.goto("/admin");
  await connectFreshDevWallet(page);
  await expect(page.getByText("This page is for the ShowUp admin.")).toBeVisible({ timeout: 30_000 });
});
