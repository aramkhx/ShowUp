"use client";
// confirm-rsvp.png: deposit breakdown, network-fee note, three outcomes, "Confirm in your wallet".
import { BandChip } from "@/components/ui/Band";
import { ErrorNote } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { fmtDayTime } from "@/lib/format";
import { formatUsdc, type Tier } from "@/lib/money";
import { tierAdjustment } from "@/lib/rsvp/rsvp";
import type { Explained } from "@/lib/solana/errors";

export function ConfirmRsvpSheet({
  open,
  onClose,
  onConfirm,
  pending,
  error,
  title,
  start,
  cancelDeadline,
  base,
  deposit,
  tier,
  feeBps,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
  error: Explained | null;
  title: string;
  start: number;
  cancelDeadline: number;
  base: bigint;
  deposit: bigint;
  tier: Tier;
  feeBps: number;
}) {
  const adj = tierAdjustment(base, deposit);
  const d = formatUsdc(deposit);
  return (
    <Sheet open={open} onClose={pending ? () => undefined : onClose} titleId="confirm-title">
      <h2 id="confirm-title" className="type-display m-0 mt-[18px] text-[28px] leading-[1.05]" style={{ fontStretch: "115%" }}>
        Confirm your RSVP
      </h2>
      <div className="mt-1.5 text-[15px] text-quiet">
        {title}, {fmtDayTime(start)}
      </div>

      <div className="mt-[18px] rounded-[20px] bg-ground px-4 py-3.5">
        <div className="flex justify-between py-[3px] text-[15px]">
          <span className="text-quiet">Deposit for everyone</span>
          <span className="money">{formatUsdc(base)} USDC</span>
        </div>
        {adj.amount !== 0n ? (
          <div className="flex items-center justify-between py-[3px] text-[15px]">
            <span className="flex items-center gap-2 text-quiet">
              {adj.label} <BandChip tier={tier} size="sm" dot={false} />
            </span>
            <span className="money">
              {adj.amount < 0n ? "−" : "+"}
              {formatUsdc(adj.amount < 0n ? -adj.amount : adj.amount)} USDC
            </span>
          </div>
        ) : null}
        <div className="mt-2.5 border-t border-[#DCDDE7] pt-3">
          <div className="flex items-baseline justify-between">
            <span className="shrink-0 text-[17px] font-bold">You lock</span>
            <span className="type-display money whitespace-nowrap text-[30px] leading-none">{d} USDC</span>
          </div>
          <div className="mt-1.5 flex justify-between text-[14px] text-quiet">
            <span>Network fee + refundable storage</span>
            <span>under 0.01 SOL</span>
          </div>
        </div>
      </div>

      <ul className="m-0 mt-5 flex list-none flex-col gap-3 p-0 text-[15.5px] leading-[1.45]">
        <li className="flex gap-3">
          <Dot className="bg-signal" />
          Show up and get your {d} back, plus your share of no-show deposits.
        </li>
        <li className="flex gap-3">
          <Dot className="bg-band-trusted shadow-[inset_0_0_0_2px_#17153B]" />
          Cancel until {fmtDayTime(cancelDeadline)} for a full refund.
        </li>
        <li className="flex gap-3">
          <Dot className="bg-danger" />
          If you don&apos;t come, your {d} is shared by the people who did. ShowUp keeps {feeBps / 100}% of it.
        </li>
      </ul>

      {error ? (
        <div className="mt-4">
          <ErrorNote title={error.title} action={error.action} />
        </div>
      ) : null}

      <div className="mt-7 flex flex-col gap-2">
        <Button block pending={pending} icon={<Icon name="phone" />} onClick={onConfirm}>
          {error ? "Try again" : "Confirm in your wallet"}
        </Button>
        <Button block variant="ghost" size="sm" onClick={onClose} disabled={pending}>
          Not now
        </Button>
      </div>
    </Sheet>
  );
}

function Dot({ className }: { className: string }) {
  return <span aria-hidden="true" className={`mt-[7px] h-3 w-3 shrink-0 rounded-full ${className}`} />;
}
