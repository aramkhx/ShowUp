// The welcome art (design/html/welcome.html): three rotated wristbands slide in and the
// ticket tag drops. Decorative only. Motion is off under prefers-reduced-motion.
import type { CSSProperties } from "react";
import type { Tier } from "@/lib/money";

const BANDS: { tier: Tier; label: string; top: number; height: number; rotate: number; font: number; z: number; bg: string }[] = [
  { tier: "trusted", label: "Trusted", top: 150, height: 80, rotate: -12, font: 41, z: 1, bg: "#FFD60A" },
  { tier: "reliable", label: "Reliable", top: 258, height: 88, rotate: 7, font: 45, z: 2, bg: "#FF6B2C" },
  { tier: "new", label: "New", top: 368, height: 80, rotate: -5, font: 41, z: 4, bg: "#FFFFFF" },
];

// The tag's decorative QR (7px modules on a 70px grid), from the design.
const FINDERS = [
  [0, 0],
  [49, 0],
  [0, 49],
];
const DOTS = [
  [28, 0], [35, 7], [28, 14], [42, 14], [0, 28], [14, 28], [35, 28], [56, 28], [63, 35],
  [28, 42], [49, 42], [35, 49], [49, 56], [63, 56], [28, 63], [42, 63], [56, 63],
];

export function MiniQr({ size = 70 }: { size?: number }) {
  const s = size / 70;
  return (
    <div aria-hidden="true" className="relative mx-auto" style={{ width: size, height: size }}>
      {FINDERS.map(([x, y]) => (
        <div key={`f${x}${y}`} className="absolute" style={{ left: x * s, top: y * s, width: 21 * s, height: 21 * s, borderRadius: 3 * s, boxShadow: `inset 0 0 0 ${3.5 * s}px #17153B` }}>
          <div className="absolute bg-ink" style={{ left: 7 * s, top: 7 * s, width: 7 * s, height: 7 * s, borderRadius: s }} />
        </div>
      ))}
      {DOTS.map(([x, y]) => (
        <div key={`d${x}${y}`} className="absolute bg-ink" style={{ left: x * s, top: y * s, width: 7 * s, height: 7 * s, borderRadius: s }} />
      ))}
    </div>
  );
}

export function WelcomeArt({ tagTitle = "Anchor Night", tagDate = "Thu 10 Dec", animate = true }: { tagTitle?: string; tagDate?: string; animate?: boolean }) {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[500px] overflow-hidden">
      {BANDS.map((b, i) => (
        <div
          key={b.tier}
          className={`absolute flex items-center whitespace-nowrap text-ink ${animate ? "animate-band-in" : ""}`}
          style={
            {
              left: -70,
              right: -70,
              top: b.top,
              height: b.height,
              borderRadius: b.height / 2,
              background: b.bg,
              zIndex: b.z,
              gap: 18,
              paddingLeft: 92,
              transform: `rotate(${b.rotate}deg)`,
              boxShadow: "0 18px 34px rgba(0,0,0,0.38)",
              animationDelay: `${i * 90}ms`,
              "--band-rotate": `${b.rotate}deg`,
            } as CSSProperties
          }
        >
          <span className="shrink-0 rounded-full" style={{ width: 20, height: 20, background: "#0F0E2A", boxShadow: "0 0 0 4px rgba(23,21,59,0.18)" }} />
          <span className="type-band leading-none" style={{ fontSize: b.font }}>
            {b.label}
          </span>
          <span
            className="type-band band-print text-[14px] font-bold"
            style={{ opacity: b.tier === "new" ? 0.42 : 0.5, wordSpacing: 12 }}
            data-print={"ShowUp ".repeat(8)}
          />
        </div>
      ))}
      <div
        className={`absolute bg-white text-center text-ink ${animate ? "animate-tag-drop" : ""}`}
        style={
          {
            left: "calc(50% + 41px)",
            top: 208,
            width: 118,
            height: 160,
            zIndex: 3,
            borderRadius: 20,
            padding: "30px 0 0",
            transform: "rotate(9deg)",
            boxShadow: "0 24px 44px rgba(0,0,0,0.5)",
            "--tag-rotate": "9deg",
          } as CSSProperties
        }
      >
        <div className="absolute" style={{ left: 47, top: 11, width: 24, height: 9, borderRadius: 5, background: "#0F0E2A" }} />
        <MiniQr />
        <div className="mt-3 text-[12px] font-extrabold">{tagTitle}</div>
        <div className="mt-px text-[11px] text-quiet">{tagDate}</div>
      </div>
    </div>
  );
}
