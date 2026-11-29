import { expect, test } from "@playwright/test";
import { anUpcomingEventPda } from "./helpers";

// Reads the live devnet demo events (pnpm seed-demo).

test("phone, signed out: lands on the hero", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: /Say you'll come/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Find an event" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Host an event" })).toBeVisible();
  await expect(page.getByRole("list", { name: "How it works" })).toBeVisible();
  await expect(page.getByRole("group", { name: "Filter events" })).toBeVisible();
});

test("explore in a browser: hero, event grid and filters", async ({ page, isMobile }) => {
  test.skip(Boolean(isMobile), "desktop shows explore when signed out");
  await page.goto("/");
  const featured = page.locator('a[href^="/e/"]').first();
  await expect(featured).toBeVisible();
  // Signed out: never a fixed amount, always "From".
  await expect(featured).toContainText(/From \d+\.\d\d/);
  await expect(page.getByRole("link", { name: "Host an event" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "How ShowUp works" })).toBeVisible();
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
  // Phones show "<n> spots left of <cap>" under the button; browsers, under "Who's going".
  await expect(page.getByText(/\d+ spots left/).filter({ visible: true })).toBeVisible();
});

test("event page in a browser: two columns with the deposit panel on the right", async ({ page }, info) => {
  test.skip(info.project.name !== "desktop", "browser layout only");
  await page.goto(`/e/${await anUpcomingEventPda()}`);
  const panel = page.getByRole("region", { name: "Deposit" });
  await expect(panel).toContainText("if 1 in 4 don't come");
  await expect(panel.getByRole("button", { name: "Connect wallet to RSVP" })).toBeVisible();
  expect(await panel.evaluate((el) => getComputedStyle(el).position)).toBe("sticky");
  await expect(page.getByRole("link", { name: "All events" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Who's going" })).toBeVisible();
});

test("unknown event shows a plain not-found state", async ({ page }) => {
  await page.goto("/e/11111111111111111111111111111111");
  await expect(page.getByText(/doesn't exist/)).toBeVisible();
  await expect(page.getByRole("link", { name: "Find an event" })).toBeVisible();
});

test("browsing into an event logs no React or view-transition errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    // Rate-limit noise from the public devnet RPC isn't ours; everything else is.
    if (m.type() === "error" && !/429|Too Many Requests|Failed to load resource/i.test(m.text())) errors.push(m.text());
  });
  await page.goto("/");
  const card = page.locator('a[href^="/e/"]').filter({ visible: true }).first();
  await expect(card).toBeVisible({ timeout: 30_000 });
  await card.click();
  await expect(page).toHaveURL(/\/e\//);
  await expect(page.getByRole("heading", { level: 1 }).filter({ visible: true })).toBeVisible({ timeout: 30_000 });
  await page.goBack();
  await expect(page.locator('a[href^="/e/"]').filter({ visible: true }).first()).toBeVisible({ timeout: 30_000 });
  expect(errors.filter((e) => /ViewTransition|Warning|Error/i.test(e))).toEqual([]);
});
