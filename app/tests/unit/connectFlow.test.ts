import { describe, expect, it } from "vitest";
import {
  classifyConnectError,
  connectOptions,
  connectReducer,
  detectPlatform,
  initialConnectState,
  MWA_WALLET_NAME,
  SEEKER_WALLET_NAME,
  shortAddress,
  type ConnectOption,
  type WalletInfo,
} from "@/lib/wallet/connectFlow";

const w = (name: string, readyState: WalletInfo["readyState"] = "Installed"): WalletInfo => ({
  name,
  icon: `data:image/svg+xml;base64,${name}`,
  readyState,
});

describe("connectOptions", () => {
  it("seeker_listed_first_only_when_registered", () => {
    const withSeeker = connectOptions([w(MWA_WALLET_NAME), w(SEEKER_WALLET_NAME)], { platform: "android", lastUsed: null });
    expect(withSeeker.map((o) => o.kind)).toEqual(["seeker", "mwa"]);
    const without = connectOptions([w(MWA_WALLET_NAME)], { platform: "android", lastUsed: null });
    expect(without.map((o) => o.kind)).toEqual(["mwa"]);
  });

  it("android_offers_mwa_but_desktop_never_does", () => {
    expect(connectOptions([w(MWA_WALLET_NAME)], { platform: "android", lastUsed: null })).toHaveLength(1);
    expect(connectOptions([w(MWA_WALLET_NAME)], { platform: "desktop", lastUsed: null })).toHaveLength(0);
  });

  it("desktop_lists_standard_wallets_with_their_icons", () => {
    const opts = connectOptions([w("Phantom"), w("Solflare"), w("Backpack"), w("Gone", "NotDetected")], {
      platform: "desktop",
      lastUsed: null,
    });
    expect(opts).toEqual([
      { kind: "browser", walletName: "Phantom", icon: "data:image/svg+xml;base64,Phantom", lastUsed: false },
      { kind: "browser", walletName: "Solflare", icon: "data:image/svg+xml;base64,Solflare", lastUsed: false },
      { kind: "browser", walletName: "Backpack", icon: "data:image/svg+xml;base64,Backpack", lastUsed: false },
    ]);
  });

  it("last_used_is_marked_and_listed_first", () => {
    const opts = connectOptions([w("Phantom"), w("Solflare")], { platform: "desktop", lastUsed: "Solflare" });
    expect(opts.map((o) => [o.walletName, o.kind === "browser" && o.lastUsed])).toEqual([
      ["Solflare", true],
      ["Phantom", false],
    ]);
  });

  it("ios_safari_without_wallets_has_no_options", () => {
    expect(connectOptions([], { platform: "ios", lastUsed: null })).toEqual([]);
  });
});

describe("connectReducer", () => {
  const phantom: ConnectOption = { kind: "browser", walletName: "Phantom", icon: "x", lastUsed: false };
  const seeker: ConnectOption = { kind: "seeker", walletName: SEEKER_WALLET_NAME };
  const mwa: ConnectOption = { kind: "mwa", walletName: MWA_WALLET_NAME };

  it("no options -> no-wallet", () => {
    const s = connectReducer(initialConnectState("ios"), { type: "open", options: [] });
    expect(s.view).toBe("no-wallet");
  });

  it("single_option_connects_without_sheet", () => {
    const s = connectReducer(initialConnectState("android"), { type: "open", options: [phantom] });
    expect(s.view).toBe("waiting");
    expect(s.selected).toEqual(phantom);
  });

  it("several options -> pick", () => {
    const s = connectReducer(initialConnectState("android"), { type: "open", options: [seeker, mwa] });
    expect(s.view).toBe("pick");
  });

  it("seeker_skips_waiting (Seeker Connect shows its own progress)", () => {
    let s = connectReducer(initialConnectState("android"), { type: "open", options: [seeker, mwa] });
    s = connectReducer(s, { type: "pick", option: seeker });
    expect(s.view).toBe("connecting");
    s = connectReducer(s, { type: "pickAnother" });
    s = connectReducer(s, { type: "pick", option: mwa });
    expect(s.view).toBe("waiting");
  });

  it("desktop shows progress inline, not the phone waiting sheet", () => {
    let s = connectReducer(initialConnectState("desktop"), { type: "open", options: [phantom, { ...phantom, walletName: "Solflare" }] });
    s = connectReducer(s, { type: "pick", option: phantom });
    expect(s.view).toBe("connecting");
  });

  it("rejection_shows_error_and_retry_reuses_wallet", () => {
    let s = connectReducer(initialConnectState("android"), { type: "open", options: [mwa, phantom] });
    s = connectReducer(s, { type: "pick", option: phantom });
    s = connectReducer(s, { type: "failed", reason: "rejected" });
    expect(s.view).toBe("error");
    expect(s.reason).toBe("rejected");
    s = connectReducer(s, { type: "retry" });
    expect(s.view).toBe("waiting");
    expect(s.selected).toEqual(phantom);
    s = connectReducer(s, { type: "failed", reason: "timeout" });
    s = connectReducer(s, { type: "pickAnother" });
    expect(s.view).toBe("pick");
    expect(s.selected).toBeNull();
  });

  it("your_name_only_once_and_only_without_profile", () => {
    const pending = connectReducer(initialConnectState("android"), { type: "open", options: [phantom] });
    expect(connectReducer(pending, { type: "connected", hasName: false, skippedNameBefore: false }).view).toBe("your-name");
    expect(connectReducer(pending, { type: "connected", hasName: true, skippedNameBefore: false }).view).toBe("closed");
    expect(connectReducer(pending, { type: "connected", hasName: false, skippedNameBefore: true }).view).toBe("closed");
    const named = connectReducer(pending, { type: "connected", hasName: false, skippedNameBefore: false });
    expect(connectReducer(named, { type: "skipName" }).view).toBe("closed");
    expect(connectReducer(named, { type: "nameSaved" }).view).toBe("closed");
  });

  it("cancel from waiting goes back to the list, or closes when there was no list", () => {
    let s = connectReducer(initialConnectState("android"), { type: "open", options: [mwa, phantom] });
    s = connectReducer(s, { type: "pick", option: mwa });
    expect(connectReducer(s, { type: "cancel" }).view).toBe("pick");
    const single = connectReducer(initialConnectState("android"), { type: "open", options: [mwa] });
    expect(connectReducer(single, { type: "cancel" }).view).toBe("closed");
  });
});

describe("helpers", () => {
  it("detects platforms from user agents", () => {
    expect(detectPlatform("Mozilla/5.0 (Linux; Android 15; K) AppleWebKit/537.36 Chrome/131 Mobile")).toBe("android");
    expect(detectPlatform("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe("ios");
    expect(detectPlatform("Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) Chrome/131")).toBe("desktop");
  });

  it("classifies connect errors", () => {
    expect(classifyConnectError(new Error("User rejected the request."))).toBe("rejected");
    expect(classifyConnectError(new Error("Connection timed out"))).toBe("timeout");
    expect(classifyConnectError(new Error("boom"))).toBe("other");
  });

  it("shortens addresses like the designs", () => {
    expect(shortAddress("7xKpAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA3fQa")).toBe("7xKp...3fQa");
  });
});
