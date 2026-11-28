import { expect, test } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

test("tickets: signed out asks to connect", async ({ page }) => {
  await page.goto("/tickets");
  await expect(page.getByRole("heading", { name: "Tickets" })).toBeVisible();
  await expect(page.getByText("Connect your wallet to see your tickets.")).toBeVisible();
  await expect(page.getByRole("tab", { name: "Upcoming" })).toHaveAttribute("aria-selected", "true");
});

test("tickets: a fresh wallet has none, with a way to find events", async ({ page }) => {
  await page.goto("/tickets");
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  const dialog = page.locator("dialog[open]");
  const dev = dialog.getByRole("button", { name: /ShowUp Dev Wallet/ });
  if (await dev.isVisible().catch(() => false)) await dev.click();
  await page.locator("dialog[open]").getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByText("No tickets coming up.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Find an event" })).toBeVisible();
  await page.getByRole("tab", { name: "Past" }).click();
  await expect(page.getByText("No past events yet.")).toBeVisible();
});

test("ticket: no RSVP for this wallet shows a plain message", async ({ page }) => {
  const pda = await anUpcomingEventPda();
  await page.goto(`/tickets/${pda}`);
  await page.getByRole("button", { name: "Connect wallet" }).first().click();
  const dev = page.locator("dialog[open]").getByRole("button", { name: /ShowUp Dev Wallet/ });
  if (await dev.isVisible().catch(() => false)) await dev.click();
  await page.locator("dialog[open]").getByRole("button", { name: "Skip for now" }).click();
  await expect(page.getByText("You don't have a ticket for this event.")).toBeVisible();
  await expect(page.getByRole("link", { name: "See the event" })).toHaveAttribute("href", `/e/${pda}`);
});

test("ticket: a bad link says so", async ({ page }) => {
  await page.goto("/tickets/not-a-key");
  await expect(page.getByText("That isn't a ticket link.").filter({ visible: true })).toBeVisible();
});
