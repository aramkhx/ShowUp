// Tier chip and wristband strip (design/html/brand.html, welcome.html, profile.html).
import type { CSSProperties, ReactNode } from "react";
import { TIER_LABEL, type Tier } from "@/lib/money";

export const BAND_BG: { [t in Tier]: string } = {
  trusted: "#FFD60A",
  reliable: "#FF6B2C",
  new: "#FFFFFF",
  flaky: "#D32F32",
};
const BAND_TEXT: { [t in Tier]: string } = {
  trusted: "#17153B",
  reliable: "#17153B",
  new: "#17153B",
  flaky: "#FFFFFF",
};

/** Small rounded tier label: "● Reliable". Sizes from explore (30px) and confirm-rsvp (22px). */
export function BandChip({ tier, size = "md", dot = true }: { tier: Tier; size?: "sm" | "md" | "lg"; dot?: boolean }) {
  const dims = {
    sm: { h: 22, px: 8, font: 12, dot: 0 },
    md: { h: 30, px: 12, font: 14, dot: 10 },
    lg: { h: 44, px: 18, font: 18, dot: 12 },
  }[size];
  const style: CSSProperties = {
    height: dims.h,
    padding: `0 ${dims.px}px 0 ${dot && dims.dot ? dims.px - 3 : dims.px}px`,
    borderRadius: dims.h / 2,
    background: BAND_BG[tier],
    color: BAND_TEXT[tier],
    fontSize: dims.font,
    boxShadow: tier === "new" ? "inset 0 0 0 1.5px #C9CAD8" : undefined,
  };
  return (
    <span className="type-chip inline-flex shrink-0 items-center gap-[7px] leading-none" style={style}>
      {dot && dims.dot > 0 && (
        <span
          aria-hidden="true"
          className="rounded-full"
          style={{ width: dims.dot, height: dims.dot, background: "#FFFFFF", boxShadow: "inset 0 0 0 2px #17153B" }}
        />
      )}
      {TIER_LABEL[tier]}
    </span>
  );
}

/**
 * A wristband strip: rotated band, snap-button dot, condensed tier name and
 * repeated "ShowUp" print. Shadows are allowed here (a physical object).
 */
export function Wristband({
  tier,
  height = 62,
  rotate = -0.8,
  label,
  print = "ShowUp",
  trailing,
  shadow = false,
  className = "",
  style,
}: {
  tier: Tier;
  height?: number;
  rotate?: number;
  /** Defaults to the tier name. */
  label?: ReactNode;
  print?: string;
  trailing?: ReactNode;
  shadow?: boolean;
  className?: string;
  style?: CSSProperties;
}) {
  const fg = BAND_TEXT[tier];
  return (
    <div
      className={`flex items-center overflow-hidden ${className}`}
      style={{
        height,
        borderRadius: height / 2,
        background: BAND_BG[tier],
        color: fg,
        transform: `rotate(${rotate}deg)`,
        padding: `0 ${height * 0.48}px 0 ${height * 0.35}px`,
        gap: height * 0.29,
        boxShadow: [tier === "new" ? "inset 0 0 0 2px #17153B" : "", shadow ? "0 18px 36px rgba(0,0,0,0.35)" : ""]
          .filter(Boolean)
          .join(", ") || undefined,
        ...style,
      }}
    >
      <span
        aria-hidden="true"
        className="shrink-0 rounded-full"
        style={{
          width: height * 0.29,
          height: height * 0.29,
          background: "#EEF0F5",
          boxShadow: `inset 0 0 0 ${Math.max(2, height * 0.05)}px #17153B`,
        }}
      />
      <span className="type-band shrink-0 leading-none" style={{ fontSize: height * 0.58 }}>
        {label ?? TIER_LABEL[tier]}
      </span>
      <span
        aria-hidden="true"
        className="type-band band-print min-w-0 flex-1 overflow-hidden whitespace-nowrap leading-none"
        style={{ fontSize: Math.max(11, height * 0.23), fontWeight: 700, opacity: tier === "new" ? 0.4 : 0.55 }}
        data-print={Array.from({ length: 16 }, () => print).join(" ")}
      />
      {trailing}
    </div>
  );
}
