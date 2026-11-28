/** The ShowUp mark: a wristband loop with the orange snap tag. */
export function LogoMark({ size = 28, ink = "#17153B" }: { size?: number; ink?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect x="2.5" y="8" width="24" height="16" rx="8" fill="none" stroke={ink} strokeWidth="3.6" />
      <rect x="18" y="4.5" width="11.5" height="23" rx="3.5" fill="#FF6B2C" />
      <circle cx="23.75" cy="10" r="2.1" fill={ink} />
    </svg>
  );
}

/** Mark + wordmark. `onDark` switches the ink to white (welcome, web hero). */
export function Logo({ size = 28, onDark = false }: { size?: number; onDark?: boolean }) {
  const ink = onDark ? "#FFFFFF" : "#17153B";
  return (
    <span className="inline-flex items-center gap-2" style={{ color: ink }}>
      <LogoMark size={size} ink={ink} />
      <span className="type-display leading-none" style={{ fontSize: size * 0.8, letterSpacing: "-0.5px" }}>
        ShowUp
      </span>
    </span>
  );
}
