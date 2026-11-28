import { expect, test, type Page } from "@playwright/test";

const MOCK_ICON =
  "data:image/svg+xml;base64," +
  Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><rect width="44" height="44" rx="10" fill="#3A2BFF"/></svg>').toString("base64");

/** Registers a Wallet Standard wallet before the app loads, like a browser extension would. */
async function mockWallet(page: Page, connect: "reject" | "hang" = "reject") {
  await page.addInitScript(({ icon, connect }) => {
    const wallet = {
      version: "1.0.0",
      name: "Mock Wallet",
      icon,
      chains: ["solana:devnet", "solana:mainnet"],
      accounts: [],
      features: {
        "standard:connect": {
          version: "1.0.0",
          // "hang" is a locked extension: the request never resolves.
          connect: () => (connect === "hang" ? new Promise(() => {}) : Promise.reject(new Error("User rejected the request."))),
        },
        "standard:events": { version: "1.0.0", on: () => () => {} },
        "solana:signTransaction": { version: "1.0.0", supportedTransactionVersions: ["legacy", 0], signTransaction: async () => [] },
      },
    };
    const register = ({ register }: { register: (w: unknown) => void }) => register(wallet);
    window.addEventListener("wallet-standard:app-ready", (e) => register((e as CustomEvent).detail));
    window.dispatchEvent(new CustomEvent("wallet-standard:register-wallet", { detail: register }));
  }, { icon: MOCK_ICON, connect });
}

test.describe("browser connect window", () => {
  test.skip(({ isMobile }) => Boolean(isMobile), "browser layout only");

  test("lists this browser's wallets with their own icons, and a QR for this page", async ({ page }) => {
    await mockWallet(page);
    await page.goto("/");
    await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).first().click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog.getByRole("heading", { name: "Connect your wallet" })).toBeVisible();
    await expect(dialog.getByText("Found in this browser")).toBeVisible();
    const row = dialog.getByRole("button", { name: /Mock Wallet/ });
    await expect(row.locator("img")).toHaveAttribute("src", MOCK_ICON);
    await expect(dialog.getByRole("heading", { name: "On your phone?" })).toBeVisible();
    await expect(dialog.getByRole("img", { name: "QR code for this page" })).toHaveAttribute("data-code", page.url());
    await expect(dialog.getByRole("link", { name: /Get Phantom/ })).toHaveAttribute("href", "https://phantom.com/download");
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
  });

  test("marks the last used wallet", async ({ page }) => {
    await mockWallet(page, "hang");
    await page.addInitScript(() => localStorage.setItem("walletName", JSON.stringify("Mock Wallet")));
    await page.goto("/");
    await page.getByRole("banner").getByRole("button", { name: "Connect wallet" }).first().click();
    const dialog = page.locator("dialog[open]");
    await expect(dialog.getByRole("button", { name: /Mock Wallet/ })).toContainText("Last used");
    await expect(dialog.getByRole("button", { name: /ShowUp Dev Wallet/ })).not.toContainText("Last used");
  });
});
