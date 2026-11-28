// Small shared pieces: amounts, avatars, skeletons, empty and error states, wallet tiles.
import type { ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { formatUsdc } from "@/lib/money";

/** Money: tabular numerals, always with "USDC". Display style = width 125, weight 800. */
export function Amount({
  value,
  size = 16,
  display = false,
  sign = false,
  unitSize,
  className = "",
}: {
  value: bigint;
  size?: number;
  display?: boolean;
  sign?: boolean;
  /** Smaller "USDC" next to a big number (deposit card: 2.50 USDC). */
  unitSize?: number;
  className?: string;
}) {
  return (
    <span className={`money inline-flex items-baseline gap-[0.3em] ${className}`}>
      <span className={display ? "type-display" : "font-bold"} style={{ fontSize: size, lineHeight: 1 }}>
        {formatUsdc(value, { sign })}
      </span>
      <span className={display ? "type-display" : "font-bold"} style={{ fontSize: unitSize ?? size, lineHeight: 1 }}>
        USDC
      </span>
    </span>
  );
}

const AVATAR_BG = ["#3A2BFF", "#FF6B2C", "#FFD60A", "#17153B"];

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

/** Initials avatar. Colour is stable per name (or per wallet). */
export function Avatar({ name, seed, size = 36 }: { name: string; seed?: string; size?: number }) {
  const key = seed ?? name;
  let h = 0;
  for (const c of key) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const bg = AVATAR_BG[h % AVATAR_BG.length];
  const fg = bg === "#FFD60A" || bg === "#FF6B2C" ? "#17153B" : "#FFFFFF";
  return (
    <span
      aria-hidden="true"
      className="type-chip flex shrink-0 items-center justify-center rounded-full"
      style={{ width: size, height: size, background: bg, color: fg, fontSize: size * 0.36, fontWeight: 800 }}
    >
      {initials(name)}
    </span>
  );
}

/** Loading placeholder: Ground blocks on Paper, Paper blocks on Ground. */
export function Skeleton({
  className = "",
  onPaper = false,
  style,
}: {
  className?: string;
  onPaper?: boolean;
  style?: React.CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      className={`animate-shimmer rounded-[14px] bg-[length:250%_100%] ${className}`}
      style={{
        // A soft light sweeping across the block while it loads.
        backgroundImage: onPaper
          ? "linear-gradient(100deg, #EEF0F5 35%, #F7F8FB 50%, #EEF0F5 65%)"
          : "linear-gradient(100deg, #FFFFFF 35%, #F3F4F8 50%, #FFFFFF 65%)",
        ...style,
      }}
    />
  );
}

/** Empty list: one line plus an action. */
export function EmptyState({ line, action }: { line: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-4 rounded-[24px] bg-white p-5">
      <p className="m-0 text-[16px] text-quiet">{line}</p>
      {action}
    </div>
  );
}

/** Error: what happened, then what to do next, with an optional retry. */
export function ErrorNote({
  title,
  action,
  onRetry,
  retryLabel = "Try again",
}: {
  title: string;
  action: string;
  onRetry?: () => void;
  retryLabel?: string;
}) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-[20px] bg-[#FBE7E7] p-4 text-ink">
      <span className="mt-0.5 text-danger">
        <Icon name="alert" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[15px] font-bold">{title}</p>
        <p className="m-0 mt-1 text-[14px] text-quiet">{action}</p>
        {onRetry ? (
          <Button variant="secondary" size="sm" className="mt-3" onClick={onRetry}>
            {retryLabel}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * A wallet's own icon (wallet.adapter.icon, from Wallet Standard) in the design's tile:
 * 44 x 44, 14px radius, image filling the tile. Never hard-code wallet logos.
 */
export function WalletTile({ icon, size = 44 }: { icon: string; size?: number }) {
  return (
    <span
      aria-hidden="true"
      className="flex shrink-0 overflow-hidden bg-white"
      style={{ width: size, height: size, borderRadius: (size * 14) / 44 }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={icon} alt="" width={size} height={size} className="h-full w-full object-cover" />
    </span>
  );
}

/** Three overlapping tier dots ("48 going"). */
export function GoingDots({ ring = "#3A2BFF", size = 24 }: { ring?: string; size?: number }) {
  return (
    <span aria-hidden="true" className="flex">
      {["#FFD60A", "#FF6B2C", "#FFFFFF"].map((c, i) => (
        <span
          key={c}
          className="rounded-full"
          style={{ width: size, height: size, background: c, boxShadow: `0 0 0 2px ${ring}`, marginLeft: i ? -size * 0.3 : 0 }}
        />
      ))}
    </span>
  );
}

/** Paper card: 22–28px radius, no shadow. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-[24px] bg-white ${className}`}>{children}</div>;
}
