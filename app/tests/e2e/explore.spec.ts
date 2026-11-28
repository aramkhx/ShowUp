import { expect, test } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

// Reads the live devnet demo events (pnpm seed-demo).

test("phone, signed out: welcome screen", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Say you'll come/ })).toBeVisible();
  await expect(page.getByRole("list", { name: "How it works" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect wallet" })).toBeVisible();
});

test("explore: featured card, list, filters and nav", async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), "desktop shows explore when signed out");
  await page.goto("/");
  const featured = page.locator('a[href^="/e/"]').first();
  await expect(featured).toBeVisible();
  // Signed out: never a fixed amount, always "From".
  await expect(featured).toContainText(/From \d+\.\d\d USDC/);
  await expect(page.getByRole("group", { name: "Filter events" }).getByRole("button", { name: "All" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Verified hosts" }).click();
  await expect(page.getByRole("button", { name: "Verified hosts" })).toHaveAttribute("aria-pressed", "true");
});

test("event page: deposit card and outcomes, RSVP needs a wallet", async ({ page }) => {
  await page.goto(`/e/${await anUpcomingEventPda()}`);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("region", { name: "Deposit" })).toContainText("You come");
  await expect(page.getByRole("region", { name: "Deposit" })).toContainText("You cancel");
  await expect(page.getByRole("region", { name: "Deposit" })).toContainText("No-show");
  await expect(page.getByRole("button", { name: "Connect wallet to RSVP" })).toBeVisible();
  await expect(page.getByText(/spots left of \d+/)).toBeVisible();
});

test("unknown event shows a plain not-found state", async ({ page }) => {
  await page.goto("/e/11111111111111111111111111111111");
  await expect(page.getByText(/doesn't exist/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Find an event" })).toBeVisible();
});
