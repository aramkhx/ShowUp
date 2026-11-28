// Every page is wrapped in this (in page.tsx: layouts persist, so enter/exit never fire
// there). Links say what kind of move they are with <Link transitionTypes>:
//   nav-forward  going deeper (an event, a ticket, a dashboard)
//   nav-back     the back arrows
//   nav-tab      the main tabs (Explore, Tickets, Host, Profile): a quick crossfade
// Anything else (browser back, refreshes) doesn't animate. CSS lives in globals.css.
import { ViewTransition, type ReactNode } from "react";

const BY_TYPE = { "nav-forward": "nav-forward", "nav-back": "nav-back", "nav-tab": "nav-tab", default: "none" };

export const FORWARD = ["nav-forward"];
export const BACK = ["nav-back"];
export const TAB = ["nav-tab"];

export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition enter={BY_TYPE} exit={BY_TYPE} default="none">
      {children}
    </ViewTransition>
  );
}

/** The same event's poster and banner across pages: the poster grows into the banner. */
export function PosterMorph({ pda, children }: { pda: string; children: ReactNode }) {
  return (
    <ViewTransition name={`poster-${pda}`} share="morph" default="none">
      {children}
    </ViewTransition>
  );
}

/**
 * The background of a selected pill (nav tab, filter, segmented tab). Render it only inside
 * the selected item: when the selection changes inside a transition (a navigation, or
 * startTransition), the pill glides from the old item to the new one.
 */
export function PillBg({ name, className }: { name: string; className: string }) {
  return (
    <ViewTransition name={name} share="pill" default="none">
      <span aria-hidden="true" className={`pointer-events-none absolute inset-0 ${className}`} />
    </ViewTransition>
  );
}
