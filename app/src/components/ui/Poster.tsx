// Generated event poster: poster colour + giant date numerals at ~14% opacity + band stripe.
// Banner: the host's photo (object-fit cover, dark bottom scrim) or, without one, the poster.
import type { CSSProperties, ReactNode } from "react";

export type PosterColor = "blue" | "gold" | "night";

export const POSTER: { [c in PosterColor]: { bg: string; fg: string; stripe: string; numerals: string } } = {
  blue: { bg: "#3A2BFF", fg: "#FFFFFF", stripe: "#FF6B2C", numerals: "rgba(255,255,255,0.14)" },
  gold: { bg: "#FFD60A", fg: "#17153B", stripe: "#17153B", numerals: "rgba(23,21,59,0.12)" },
  night: { bg: "#17153B", fg: "#FFFFFF", stripe: "#FFD60A", numerals: "rgba(255,255,255,0.12)" },
};

/** Background layer only (numerals + stripe); content goes on top. */
export function PosterArt({
  color,
  day,
  numeralSize = 270,
  stripeTop = "38%",
  stripeHeight = 32,
  stripeRotate = -6,
  stripeText,
  numeralTop,
}: {
  color: PosterColor;
  day: number | string;
  numeralSize?: number;
  /** px from the top; defaults to a slight crop above the card. */
  numeralTop?: number;
  stripeTop?: string;
  stripeHeight?: number;
  stripeRotate?: number;
  /** Repeated print on the stripe (e.g. "ShowUp", event name). Empty = plain stripe. */
  stripeText?: string[];
}) {
  const p = POSTER[color];
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="type-band absolute leading-none"
        style={{ right: -numeralSize * 0.055, top: numeralTop ?? -numeralSize * 0.2, fontSize: numeralSize, color: p.numerals, letterSpacing: -numeralSize * 0.022 }}
      >
        {day}
      </div>
      <div
        className="type-band absolute flex items-center whitespace-nowrap"
        style={{
          left: -40,
          right: -40,
          top: stripeTop,
          height: stripeHeight,
          background: p.stripe,
          transform: `rotate(${stripeRotate}deg)`,
          gap: 18,
          paddingLeft: 46,
          fontSize: stripeHeight * 0.44,
          fontWeight: 700,
          color: color === "gold" ? "#FFD60A" : "#17153B",
        }}
      >
        {stripeText?.length
          ? Array.from({ length: 12 }, (_, i) => <span key={i}>{stripeText[i % stripeText.length]}</span>)
          : null}
      </div>
    </div>
  );
}

/** Square poster thumbnail with the day numeral (explore list, tickets list). */
export function PosterThumb({
  color,
  day,
  photoUrl,
  size = 54,
  radius = 15,
}: {
  color: PosterColor;
  day: number | string;
  photoUrl?: string | null;
  size?: number;
  radius?: number;
}) {
  const p = POSTER[color];
  return (
    <div
      aria-hidden="true"
      className="relative flex shrink-0 items-center justify-center overflow-hidden"
      style={{ width: size, height: size, borderRadius: radius, background: photoUrl ? "#17153B" : p.bg }}
    >
      {photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photoUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
      ) : null}
      <span
        className="type-band relative leading-none"
        style={{
          fontSize: size * 0.63,
          color: photoUrl ? "#FFFFFF" : p.fg,
          ...(photoUrl ? { position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", background: "rgba(15,14,42,0.38)" } : {}),
        }}
      >
        {day}
      </span>
    </div>
  );
}

/**
 * Event banner: photo (cover + bottom scrim, positioned by `focusY` 0..1) or poster art.
 * Children are laid over it (date, title).
 */
export function Banner({
  color,
  day,
  photoUrl,
  focusY = 0.5,
  className = "",
  style,
  numeralSize,
  numeralTop,
  stripeText,
  stripeTop,
  stripeRotate,
  stripeHeight,
  children,
}: {
  color: PosterColor;
  day: number | string;
  photoUrl?: string | null;
  focusY?: number;
  className?: string;
  style?: CSSProperties;
  numeralSize?: number;
  numeralTop?: number;
  stripeText?: string[];
  stripeTop?: string;
  stripeRotate?: number;
  stripeHeight?: number;
  children?: ReactNode;
}) {
  const p = POSTER[color];
  return (
    <div
      className={`relative overflow-hidden ${className}`}
      style={{ background: photoUrl ? "#0F0E2A" : p.bg, color: photoUrl ? "#FFFFFF" : p.fg, ...style }}
    >
      {photoUrl ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={photoUrl}
            alt=""
            className="absolute inset-0 h-full w-full object-cover"
            style={{ objectPosition: `50% ${Math.round(focusY * 100)}%` }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0"
            style={{ background: "linear-gradient(to bottom, rgba(15,14,42,0) 35%, rgba(15,14,42,0.85) 100%)" }}
          />
        </>
      ) : (
        <PosterArt
          color={color}
          day={day}
          numeralSize={numeralSize}
          numeralTop={numeralTop}
          stripeText={stripeText}
          stripeTop={stripeTop}
          stripeRotate={stripeRotate}
          stripeHeight={stripeHeight}
        />
      )}
      <div className="relative h-full">{children}</div>
    </div>
  );
}
