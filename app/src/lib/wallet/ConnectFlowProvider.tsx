"use client";
// Drives the connect screens from wallet-adapter state. No adapter modal is used:
// the screens (steps 6 and 10) render from `state` and call the actions here.
import { useWallet } from "@solana/wallet-adapter-react";
import type { WalletName } from "@solana/wallet-adapter-base";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useRef,
  type ReactNode,
} from "react";
import { getSupabase, fetchDisplayName } from "@/lib/supabase/browser";
import {
  classifyConnectError,
  connectOptions,
  connectReducer,
  detectPlatform,
  initialConnectState,
  type ConnectOption,
  type ConnectState,
} from "@/lib/wallet/connectFlow";

export const LAST_WALLET_KEY = "walletName"; // wallet-adapter's own localStorage key
/** Window event the WalletProvider onError handler fires; the flow turns it into "failed". */
export const WALLET_ERROR_EVENT = "showup:wallet-error";
const CONNECT_TIMEOUT_MS = 60_000;
const skipNameKey = (wallet: string) => `showup:skipName:${wallet}`;

type ConnectFlow = {
  state: ConnectState;
  open(): void;
  pick(option: ConnectOption): void;
  retry(): void;
  pickAnother(): void;
  cancel(): void;
  noWallet(): void;
  skipName(): void;
  nameSaved(): void;
  close(): void;
};

const Ctx = createContext<ConnectFlow | null>(null);

export function useConnectFlow(): ConnectFlow {
  const v = useContext(Ctx);
  if (!v) throw new Error("useConnectFlow must be used inside <ConnectFlowProvider>");
  return v;
}

function readLastUsed(): string | null {
  try {
    const raw = localStorage.getItem(LAST_WALLET_KEY);
    return raw ? (JSON.parse(raw) as string) : null;
  } catch {
    return null;
  }
}

export function ConnectFlowProvider({ children }: { children: ReactNode }) {
  const { wallets, wallet, select, connect, connected, connecting, publicKey } = useWallet();
  const platform = typeof navigator === "undefined" ? "desktop" : detectPlatform(navigator.userAgent);
  const [state, dispatch] = useReducer(connectReducer, platform, initialConnectState);

  const options = useMemo(
    () =>
      connectOptions(
        wallets.map((w) => ({ name: w.adapter.name, icon: w.adapter.icon, readyState: w.readyState })),
        { platform, lastUsed: typeof window === "undefined" ? null : readLastUsed() },
      ),
    [wallets, platform],
  );

  const pending = state.view === "waiting" || state.view === "connecting";
  const target = pending ? state.selected?.walletName : undefined;
  const attemptKey = target ? `${target}#${state.attempt}` : null;
  const started = useRef<string | null>(null);

  // Start each attempt once. Selecting a wallet makes wallet-adapter auto-connect it
  // (after it has subscribed to the adapter's events), so we only call connect() ourselves
  // to retry a wallet that is still selected. A failure unselects the wallet; we never
  // re-select within the same attempt, so a failing wallet can't loop.
  useEffect(() => {
    if (!attemptKey || !target || connected || started.current === attemptKey) return;
    started.current = attemptKey;
    if (wallet?.adapter.name !== target) {
      select(target as WalletName);
      return;
    }
    if (!connecting) {
      connect().catch((e) => dispatch({ type: "failed", reason: classifyConnectError(e) }));
    }
  }, [attemptKey, target, wallet, connected, connecting, select, connect]);

  // Wallet errors (from WalletProvider onError) fail the pending attempt.
  useEffect(() => {
    if (!pending) return;
    const onError = (e: Event) => dispatch({ type: "failed", reason: classifyConnectError((e as CustomEvent).detail) });
    window.addEventListener(WALLET_ERROR_EVENT, onError);
    return () => window.removeEventListener(WALLET_ERROR_EVENT, onError);
  }, [pending]);

  // Give up after 60 seconds (the wallet app was closed, or never answered).
  useEffect(() => {
    if (!attemptKey || connected) return;
    const t = setTimeout(() => dispatch({ type: "failed", reason: "timeout" }), CONNECT_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [attemptKey, connected]);

  // Connected: ask for a name once, if the wallet has none.
  useEffect(() => {
    if (!pending || !connected || !publicKey) return;
    const key = publicKey.toBase58();
    let cancelled = false;
    (async () => {
      const skipped = localStorage.getItem(skipNameKey(key)) === "1";
      // Without Supabase there is nowhere to save a name, so don't ask.
      const hasName = !getSupabase() || (await fetchDisplayName(key).catch(() => null)) !== null;
      if (!cancelled) dispatch({ type: "connected", hasName, skippedNameBefore: skipped });
    })();
    return () => {
      cancelled = true;
    };
  }, [pending, connected, publicKey]);

  const skipName = useCallback(() => {
    if (publicKey) localStorage.setItem(skipNameKey(publicKey.toBase58()), "1");
    dispatch({ type: "skipName" });
  }, [publicKey]);

  const value = useMemo<ConnectFlow>(
    () => ({
      state,
      open: () => dispatch({ type: "open", options }),
      pick: (option) => dispatch({ type: "pick", option }),
      retry: () => dispatch({ type: "retry" }),
      pickAnother: () => dispatch({ type: "pickAnother" }),
      cancel: () => dispatch({ type: "cancel" }),
      noWallet: () => dispatch({ type: "noWallet" }),
      skipName,
      nameSaved: () => dispatch({ type: "nameSaved" }),
      close: () => dispatch({ type: "close" }),
    }),
    [state, options, skipName],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
