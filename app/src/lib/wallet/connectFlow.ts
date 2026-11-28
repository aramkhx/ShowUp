// Pure logic behind the connect screens (design/README.md, "Connecting a wallet").
// The sheets (phone) and the window (browser) only render what this decides.

export const SEEKER_WALLET_NAME = "Seeker Connect";
export const MWA_WALLET_NAME = "Mobile Wallet Adapter";

export type Platform = "android" | "ios" | "desktop";

/** The parts of a wallet-adapter `Wallet` this logic needs. */
export type WalletInfo = {
  name: string;
  icon: string;
  /** WalletReadyState from @solana/wallet-adapter-base. */
  readyState: "Installed" | "Loadable" | "NotDetected" | "Unsupported";
};

export type ConnectOption =
  | { kind: "seeker"; walletName: string }
  | { kind: "mwa"; walletName: string }
  | { kind: "browser"; walletName: string; icon: string; lastUsed: boolean };

export function detectPlatform(userAgent: string): Platform {
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent) || /macintosh.*mobile/i.test(userAgent)) return "ios";
  return "desktop";
}

/**
 * Ways to connect from this browser, in display order: Seeker first (only when its
 * wallet is registered), then wallets found in the browser (last used first), then
 * "Another wallet app" (MWA, Android only).
 */
export function connectOptions(
  wallets: WalletInfo[],
  env: { platform: Platform; lastUsed: string | null },
): ConnectOption[] {
  const usable = wallets.filter((w) => w.readyState === "Installed" || w.readyState === "Loadable");
  const seeker = usable.find((w) => w.name === SEEKER_WALLET_NAME);
  const mwa = env.platform === "android" ? usable.find((w) => w.name === MWA_WALLET_NAME) : undefined;
  const browser = usable
    .filter((w) => w.name !== SEEKER_WALLET_NAME && w.name !== MWA_WALLET_NAME)
    .map((w) => ({ kind: "browser" as const, walletName: w.name, icon: w.icon, lastUsed: w.name === env.lastUsed }))
    .sort((a, b) => Number(b.lastUsed) - Number(a.lastUsed));

  const out: ConnectOption[] = [];
  if (seeker) out.push({ kind: "seeker", walletName: seeker.name });
  out.push(...browser);
  if (mwa) out.push({ kind: "mwa", walletName: mwa.name });
  return out;
}

export type ConnectView =
  | "closed"
  | "pick" // connect-wallet sheet / web-connect-wallet window
  | "waiting" // wallet-waiting sheet (phone wallets other than Seeker)
  | "connecting" // pending without our waiting sheet (Seeker shows its own; desktop shows inline)
  | "error" // wallet-error
  | "no-wallet"
  | "your-name";

export type FailReason = "rejected" | "timeout" | "other";

export type ConnectState = {
  view: ConnectView;
  platform: Platform;
  options: ConnectOption[];
  selected: ConnectOption | null;
  reason: FailReason | null;
  /** Increments on every new connect attempt (pick, retry, auto-pick of a single option). */
  attempt: number;
};

export type ConnectEvent =
  | { type: "open"; options: ConnectOption[] }
  | { type: "pick"; option: ConnectOption }
  | { type: "connected"; hasName: boolean; skippedNameBefore: boolean }
  | { type: "failed"; reason: FailReason }
  | { type: "retry" }
  | { type: "pickAnother" }
  | { type: "cancel" }
  | { type: "noWallet" }
  | { type: "skipName" }
  | { type: "nameSaved" }
  | { type: "close" };

export function initialConnectState(platform: Platform): ConnectState {
  return { view: "closed", platform, options: [], selected: null, reason: null, attempt: 0 };
}

function pendingView(option: ConnectOption, platform: Platform): ConnectView {
  if (option.kind === "seeker" || platform === "desktop") return "connecting";
  return "waiting";
}

export function connectReducer(s: ConnectState, e: ConnectEvent): ConnectState {
  switch (e.type) {
    case "open": {
      const base = { ...s, options: e.options, reason: null };
      if (e.options.length === 0) return { ...base, view: "no-wallet", selected: null };
      if (e.options.length === 1) {
        // Only one way to connect (e.g. inside a wallet's own browser): skip the sheet.
        const option = e.options[0];
        return { ...base, view: pendingView(option, s.platform), selected: option, attempt: s.attempt + 1 };
      }
      return { ...base, view: "pick", selected: null };
    }
    case "pick":
      return { ...s, view: pendingView(e.option, s.platform), selected: e.option, reason: null, attempt: s.attempt + 1 };
    case "connected":
      return {
        ...s,
        view: !e.hasName && !e.skippedNameBefore ? "your-name" : "closed",
        reason: null,
      };
    case "failed":
      return { ...s, view: "error", reason: e.reason };
    case "retry":
      return s.selected ? { ...s, view: pendingView(s.selected, s.platform), reason: null, attempt: s.attempt + 1 } : s;
    case "pickAnother":
      return { ...s, view: s.options.length ? "pick" : "no-wallet", selected: null, reason: null };
    case "cancel":
      return { ...s, view: s.options.length > 1 ? "pick" : "closed", selected: null, reason: null };
    case "noWallet":
      return { ...s, view: "no-wallet" };
    case "skipName":
    case "nameSaved":
    case "close":
      return { ...s, view: "closed", reason: null };
  }
}

/** Sorts a connect() failure into the copy the error screen shows. */
export function classifyConnectError(err: unknown): FailReason {
  const text = `${(err as { name?: string })?.name ?? ""} ${(err as { message?: string })?.message ?? err}`.toLowerCase();
  if (/timeout|timed out/.test(text)) return "timeout";
  if (/reject|denied|declin|cancel|closed|user/.test(text)) return "rejected";
  return "other";
}

/** Shortens an address the way the designs do: "7xKp...3fQa". */
export function shortAddress(address: string): string {
  return address.length > 10 ? `${address.slice(0, 4)}...${address.slice(-4)}` : address;
}
