import { expect, test, type Page } from "@playwright/test";

// Uses the dev-only test wallet (NEXT_PUBLIC_DEV_WALLET=1). Each test gets a fresh browser
// context, so a fresh keypair with no saved name.

async function setDevWalletMode(page: Page, mode: "reject" | "hidden" | null) {
  await page.addInitScript((m) => {
    if (m) localStorage.setItem("showup:devWallet:mode", m);
    else localStorage.removeItem("showup:devWallet:mode");
  }, mode);
}

const openDialog = (page: Page) => page.locator("dialog[open]");

test.describe("phone", () => {
  test.skip(({ isMobile }) => !isMobile, "phone flow");

  test("welcome -> pick -> connected -> your-name -> saved", async ({ page }) => {
    await page.route("**/api/profile", (route) => route.fulfill({ json: { ok: true, display_name: "Ada" } }));
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /Say you'll come/ })).toBeVisible();
    await page.getByRole("button", { name: "Connect wallet" }).click();

    await expect(openDialog(page).getByRole("heading", { name: "Connect your wallet" })).toBeVisible();
    // The browser-found wallet shows its own icon in the 44px tile.
    const tile = openDialog(page).getByRole("button", { name: /ShowUp Dev Wallet/ }).locator("img");
    await expect(tile).toHaveAttribute("src", /^data:image\/svg\+xml/);
    await expect(openDialog(page).getByRole("button", { name: /Another wallet app/ })).toBeVisible();

    await openDialog(page).getByRole("button", { name: /ShowUp Dev Wallet/ }).click();
    await expect(openDialog(page).getByRole("heading", { name: "What should hosts call you?" })).toBeVisible();
    await expect(openDialog(page)).toContainText("Wallet connected");

    await openDialog(page).getByLabel("Your name").fill("Ada");
    await openDialog(page).getByRole("button", { name: "Save name" }).click();
    await expect(openDialog(page)).toHaveCount(0);
    await expect(page.getByRole("link", { name: /Your profile/ })).toBeVisible();
  });

  test("rejected -> error -> Try again reuses the wallet -> Pick another wallet", async ({ page }) => {
    await setDevWalletMode(page, "reject");
    await page.goto("/");
    await page.getByRole("button", { name: "Connect wallet" }).click();
    await openDialog(page).getByRole("button", { name: /ShowUp Dev Wallet/ }).click();
    await expect(openDialog(page).getByRole("heading", { name: "Your wallet didn't connect" })).toBeVisible();

    // Stop rejecting, then retry the same wallet.
    await page.evaluate(() => localStorage.removeItem("showup:devWallet:mode"));
    await openDialog(page).getByRole("button", { name: "Try again" }).click();
    await expect(openDialog(page).getByRole("heading", { name: "What should hosts call you?" })).toBeVisible();
    await openDialog(page).getByRole("button", { name: "Skip for now" }).click();
    await expect(openDialog(page)).toHaveCount(0);
  });

  test("pick another wallet from the error sheet goes back to the list", async ({ page }) => {
    await setDevWalletMode(page, "reject");
    await page.goto("/");
    await page.getByRole("button", { name: "Connect wallet" }).click();
    await openDialog(page).getByRole("button", { name: /ShowUp Dev Wallet/ }).click();
    await openDialog(page).getByRole("button", { name: "Pick another wallet" }).click();
    await expect(openDialog(page).getByRole("heading", { name: "Connect your wallet" })).toBeVisible();
  });
});

test.describe("desktop", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "desktop flow");

  test("no wallets in this browser -> no-wallet sheet with install links", async ({ page }) => {
    await setDevWalletMode(page, "hidden");
    await page.goto("/");
    await page.getByRole("button", { name: "Connect wallet" }).first().click();
    await expect(openDialog(page).getByRole("heading", { name: "Get a Solana wallet" })).toBeVisible();
    await expect(openDialog(page).getByRole("link", { name: /Phantom/ })).toHaveAttribute("href", "https://phantom.com/download");
    await expect(openDialog(page).getByRole("link", { name: /Solflare/ })).toHaveAttribute("href", "https://solflare.com/download");
    // Not installed, so no Wallet Standard icon: official app icons from public/wallets.
    for (const src of ["/wallets/phantom.svg", "/wallets/solflare.svg"]) {
      const img = openDialog(page).locator(`img[src="${src}"]`);
      await expect(img).toBeVisible();
      expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth > 0)).toBe(true);
    }
  });

  test("a single wallet connects straight away without the list", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Connect wallet" }).first().click();
    await expect(openDialog(page).getByRole("heading", { name: "What should hosts call you?" })).toBeVisible();
  });
});
