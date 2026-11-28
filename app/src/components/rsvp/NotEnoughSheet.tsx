"use client";
// not-enough-usdc.png: shortfall breakdown, SOL fee check, "Get 10 test USDC" (devnet),
// "Copy my wallet address". The Pollar button (step 12, optional) isn't shown yet.
import { useState } from "react";
import { ErrorNote } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { env } from "@/lib/env";
import { formatUsdc } from "@/lib/money";
import { formatSol, type Shortfall } from "@/lib/rsvp/rsvp";

export function NotEnoughSheet({
  open,
  onClose,
  title,
  deposit,
  usdc,
  lamports,
  shortfall,
  wallet,
  onFunded,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  deposit: bigint;
  usdc: bigint;
  lamports: bigint;
  shortfall: Shortfall;
  wallet: string;
  /** Called after the faucet (or a manual "Check again") so balances are re-read. */
  onFunded: () => Promise<void>;
}) {
  const [pending, setPending] = useState(false);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<{ title: string; action: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const usdcShort = shortfall.usdcShort > 0n;
  const solShort = shortfall.solShort > 0n;
  const devnet = env.cluster === "devnet";

  async function faucet() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/faucet", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ wallet }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError({ title: "No test USDC this time.", action: body.error ?? "Try again in a minute." });
        return;
      }
      await onFunded();
    } catch {
      setError({ title: "Couldn't reach the faucet.", action: "Check your connection and try again." });
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} titleId="short-title">
      <h2 id="short-title" className="type-display m-0 mt-[18px] text-[28px] leading-[1.05]" style={{ fontStretch: "115%" }}>
        {usdcShort ? "Add USDC to RSVP" : "Add a little SOL to RSVP"}
      </h2>
      <p className="m-0 mt-2 text-[15px] leading-[1.45] text-quiet">
        {usdcShort
          ? `Your wallet is ${formatUsdc(shortfall.usdcShort)} USDC short of the deposit for ${title}.`
          : `Your wallet has the deposit for ${title}, but needs a little SOL for the network fee and refundable storage.`}
      </p>

      {usdcShort ? (
        <div className="mt-[18px] rounded-[20px] bg-ground px-4 py-3.5">
          <div className="flex justify-between py-[3px] text-[15px]">
            <span className="text-quiet">Deposit</span>
            <span className="money">{formatUsdc(deposit)} USDC</span>
          </div>
          <div className="flex justify-between py-[3px] text-[15px]">
            <span className="text-quiet">In your wallet</span>
            <span className="money">{formatUsdc(usdc)} USDC</span>
          </div>
          <div className="mt-2.5 flex items-baseline justify-between border-t border-[#DCDDE7] pt-3">
            <span className="shrink-0 text-[17px] font-bold">Still needed</span>
            <span className="type-display money whitespace-nowrap text-[30px] leading-none">{formatUsdc(shortfall.usdcShort)} USDC</span>
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex items-start gap-3 text-[15px] text-quiet">
        {solShort ? (
          <>
            <span className="mt-0.5 text-danger">
              <Icon name="alert" size={20} />
            </span>
            <span>
              SOL for network fees: {formatSol(lamports)} SOL. You need{" "}
              {formatSol(shortfall.solShort) === "under 0.01" ? "a little more (under 0.01 SOL)." : `about ${formatSol(shortfall.solShort)} SOL more.`}{" "}
              {devnet ? (
                <a href="https://faucet.solana.com" target="_blank" rel="noreferrer" className="font-bold">
                  Get devnet SOL
                </a>
              ) : null}
            </span>
          </>
        ) : (
          <>
            <span className="text-signal">
              <Icon name="check" size={20} strokeWidth={2.5} />
            </span>
            <span>SOL for network fees: {formatSol(lamports)} SOL, that&apos;s plenty</span>
          </>
        )}
      </div>

      {error ? (
        <div className="mt-4">
          <ErrorNote title={error.title} action={error.action} />
        </div>
      ) : null}

      <div className="mt-8 flex flex-col gap-2">
        {usdcShort && devnet ? (
          <Button block pending={pending} pendingLabel="Getting test USDC…" onClick={faucet}>
            Get 10 test USDC
            <span className="ml-1 flex h-7 items-center rounded-[14px] bg-band-trusted px-2.5 text-[13px] font-bold text-ink">Devnet</span>
          </Button>
        ) : null}
        {solShort ? (
          <Button
            block
            variant={usdcShort && devnet ? "secondary" : "primary"}
            size={usdcShort && devnet ? "md" : "lg"}
            pending={checking}
            pendingLabel="Checking…"
            onClick={async () => {
              setChecking(true);
              await onFunded();
              setChecking(false);
            }}
          >
            I added SOL, check again
          </Button>
        ) : null}
        <Button
          block
          variant="secondary"
          size="md"
          className="h-[52px]"
          icon={<Icon name="copy" size={18} />}
          onClick={async () => {
            await navigator.clipboard.writeText(wallet);
            setCopied(true);
          }}
        >
          {copied ? "Address copied" : "Copy my wallet address"}
        </Button>
        <Button block variant="ghost" size="sm" onClick={onClose}>
          Not now
        </Button>
      </div>
    </Sheet>
  );
}
