"use client";
// cancel-rsvp.png: refund, "your band doesn't change", deadline note, destructive action.
import { BandChip } from "@/components/ui/Band";
import { ErrorNote } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";
import { fmtDay, fmtDayTime } from "@/lib/format";
import { formatUsdc, type Tier } from "@/lib/money";
import type { Explained } from "@/lib/solana/errors";

export function CancelRsvpSheet({
  open,
  onClose,
  onConfirm,
  pending,
  error,
  title,
  start,
  cancelDeadline,
  deposit,
  tier,
}: {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
  error: Explained | null;
  title: string;
  start: number;
  cancelDeadline: number;
  deposit: bigint;
  tier: Tier;
}) {
  const d = formatUsdc(deposit);
  return (
    <Sheet open={open} onClose={pending ? () => undefined : onClose} titleId="cancel-title">
      <h2 id="cancel-title" className="type-display m-0 mt-[18px] text-[28px] leading-[1.05]" style={{ fontStretch: "115%" }}>
        Cancel your RSVP?
      </h2>
      <p className="m-0 mt-2 text-[15px] leading-[1.45] text-quiet">
        {title}, {fmtDay(start)}. Your spot opens up for someone else.
      </p>

      <div className="mt-[18px] rounded-[20px] bg-ground px-4 py-3.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="text-[17px] font-bold">Refund</div>
            <div className="text-[14px] text-quiet">Back to your wallet right away</div>
          </div>
          <span className="type-display money whitespace-nowrap text-[30px] leading-none">{d} USDC</span>
        </div>
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-[#DCDDE7] pt-3">
          <div>
            <div className="text-[17px] font-bold">Your band</div>
            <div className="text-[14px] text-quiet">Cancelling in time doesn&apos;t count</div>
          </div>
          <BandChip tier={tier} />
        </div>
      </div>

      <p className="m-0 mt-4 px-1 text-[15px] leading-[1.45] text-quiet">
        Free cancellation ends {fmtDayTime(cancelDeadline)}. After that your deposit stays locked until the event.
      </p>

      {error ? (
        <div className="mt-4">
          <ErrorNote title={error.title} action={error.action} />
        </div>
      ) : null}

      <div className="mt-8 flex flex-col gap-2">
        <Button block variant="destructive" pending={pending} onClick={onConfirm}>
          Cancel and refund {d} USDC
        </Button>
        <Button block variant="ghost" size="sm" onClick={onClose} disabled={pending}>
          Keep my spot
        </Button>
      </div>
    </Sheet>
  );
}
