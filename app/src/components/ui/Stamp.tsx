// Rubber stamps: "In" (scanner success), "Came" (after the event), "Not in" (failed scan).
// The "thunk" animation runs once on mount and is disabled under reduced motion.

const STAMP = {
  in: { color: "#3A2BFF", text: "In", font: 34 },
  came: { color: "#3A2BFF", text: "Came", font: 24 },
  notIn: { color: "#D32F32", text: "Not in", font: 23 },
} as const;

export function Stamp({
  kind,
  sub,
  size = 104,
  rotate = -12,
  ring = "#EEF0F5",
  animate = true,
}: {
  kind: keyof typeof STAMP;
  /** Second line: a time ("18:42") or a date ("10 Dec"). */
  sub?: string;
  size?: number;
  rotate?: number;
  /** Colour between the two rings: the surface the stamp sits on. */
  ring?: string;
  animate?: boolean;
}) {
  const s = STAMP[kind];
  const scale = size / 104;
  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 flex-col items-center justify-center rounded-full ${animate ? "animate-stamp" : ""}`}
      style={
        {
          width: size,
          height: size,
          border: `3px solid ${s.color}`,
          boxShadow: `inset 0 0 0 5px ${ring}, inset 0 0 0 7px ${s.color}`,
          transform: `rotate(${rotate}deg)`,
          color: s.color,
          "--stamp-rotate": `${rotate}deg`,
        } as React.CSSProperties
      }
    >
      <div className="whitespace-nowrap leading-[0.9]" style={{ fontSize: s.font * scale, fontWeight: 800, fontStretch: kind === "in" ? "125%" : "110%" }}>
        {s.text}
      </div>
      {sub ? (
        <div className="font-bold" style={{ fontSize: 12 * Math.max(scale, 1), marginTop: 3 }}>
          {sub}
        </div>
      ) : null}
    </div>
  );
}
