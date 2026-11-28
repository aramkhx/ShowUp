import { expect, test, type Page } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

async function connectFreshDevWallet(page: Page) {
  await page.getByRole("button", { name: /Connect/ }).first().click();
  const dev = page.locator("dialog[open]").getByRole("button", { name: /ShowUp Dev Wallet/ });
  if (await dev.isVisible().catch(() => false)) await dev.click();
  await page.locator("dialog[open]").getByRole("button", { name: "Skip for now" }).click();
}

test("host: signed out asks for the host wallet", async ({ page }) => {
  await page.goto("/host");
  await expect(page.getByText("Connect the wallet you host with.")).toBeVisible();
});

test("host dashboard: a bad or closed address says it isn't on chain", async ({ page }) => {
  await page.goto("/host/not-a-key");
  await expect(page.getByText("This event isn't on chain.", { exact: false }).filter({ visible: true })).toBeVisible();
});

test("host dashboard: someone else's event is read-only", async ({ page }) => {
  const pda = await anUpcomingEventPda();
  await page.goto(`/host/${pda}`);
  await connectFreshDevWallet(page);
  await expect(page.getByText("Only the host can manage this event.")).toBeVisible();
  await expect(page.getByRole("link", { name: "See the event" })).toHaveAttribute("href", `/e/${pda}`);
});

test("door scanner: only the host can set up a phone", async ({ page }) => {
  const pda = await anUpcomingEventPda();
  await page.goto(`/host/${pda}/door`);
  await expect(page.getByRole("heading", { name: "Set up this phone for the door" })).toBeVisible();
  await connectFreshDevWallet(page);
  await expect(page.getByText("Connect the wallet that hosts this event to set it up.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Set up door scanner" })).toHaveCount(0);
});
