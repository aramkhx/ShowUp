// Ticket tag (design/html/ticket.html): white tag with a slot at the top, a perforated
// line with two notches, and a footer. Shadows allowed: it's a physical object.
import type { ReactNode } from "react";

export function TicketTag({
  children,
  footer,
  notchColor = "#0F0E2A",
  width = 300,
  shadow = false,
  rotate = 0,
  className = "",
}: {
  /** Main area (the QR code and its caption). */
  children: ReactNode;
  /** Below the perforation (event, time, place, deposit). */
  footer?: ReactNode;
  /** Colour of the background behind the tag, shown through the slot and notches. */
  notchColor?: string;
  width?: number;
  shadow?: boolean;
  rotate?: number;
  className?: string;
}) {
  return (
    <div
      className={`relative bg-white text-ink ${className}`}
      style={{
        width,
        borderRadius: 28,
        padding: "38px 40px 18px",
        transform: rotate ? `rotate(${rotate}deg)` : undefined,
        boxShadow: shadow ? "0 24px 44px rgba(0,0,0,0.45)" : undefined,
      }}
    >
      <div
        aria-hidden="true"
        className="absolute"
        style={{ left: "50%", top: 14, width: 28, height: 12, marginLeft: -14, borderRadius: 6, background: notchColor }}
      />
      {children}
      {footer ? (
        <>
          <div
            aria-hidden="true"
            className="relative"
            style={{
              margin: "18px -40px 0",
              height: 2,
              backgroundImage: "repeating-linear-gradient(90deg, #C9CAD8 0 7px, transparent 7px 13px)",
            }}
          >
            <div className="absolute rounded-full" style={{ left: -11, top: -10, width: 22, height: 22, background: notchColor }} />
            <div className="absolute rounded-full" style={{ right: -11, top: -10, width: 22, height: 22, background: notchColor }} />
          </div>
          <div style={{ margin: "16px -16px 0" }}>{footer}</div>
        </>
      ) : null}
    </div>
  );
}
