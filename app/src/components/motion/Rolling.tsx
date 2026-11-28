"use client";
// A value that rolls up into place when it changes (live pot, check-in counts). The first
// render doesn't animate, so pages don't twitch on load; only real changes do.
import { useState } from "react";

export function Rolling({ value, className = "" }: { value: string | number; className?: string }) {
  const [first] = useState(value);
  const changed = value !== first;
  return (
    <span className={`inline-flex overflow-hidden align-bottom ${className}`}>
      <span key={String(value)} className={changed ? "animate-roll-in" : ""}>
        {value}
      </span>
    </span>
  );
}
