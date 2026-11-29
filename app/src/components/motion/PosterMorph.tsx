"use client";
// The same event's poster and banner across pages: the poster grows into the banner.
// A view-transition name must be unique on the page, and some screens render a phone and a
// browser version of the same list (one hidden with CSS). `on` says which layout this copy
// belongs to, so only the copy actually on screen carries the name.
import { ViewTransition, type ReactNode } from "react";
import { useIsWeb } from "@/lib/hooks/useClient";

export function PosterMorph({ pda, on = "any", children }: { pda: string; on?: "phone" | "web" | "any"; children: ReactNode }) {
  const isWeb = useIsWeb();
  const visible = on === "any" || (isWeb !== null && (on === "web") === isWeb);
  if (!visible) return <>{children}</>;
  return (
    <ViewTransition name={`poster-${pda}`} share="morph" default="none">
      {children}
    </ViewTransition>
  );
}
