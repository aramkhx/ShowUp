"use client";
// Overscroll ("bounce") shows the page canvas past the top or bottom edge. By default that is
// Ground, which looks like a white gap under a blue banner. A screen calls this with the
// colours of its top and bottom edges; the canvas takes the top colour while you're in the
// upper half of the page and the bottom colour in the lower half, so each bounce matches the
// edge it reveals. Resets when the screen goes away.
//
// `page` paints the body too. Full-screen dark screens (ticket, door scanner) use it so the
// sides of their centred column match. Screens with a coloured top (Explore's hero, event
// banners) use it on phones: on fractional pixel ratios (Pixel 7/8: 2.625) Chrome snaps the
// coloured block a device pixel short and the body shows through as a light line down the
// right edge. Those screens paint their own Ground content area, so only that line changes.
import { useEffect } from "react";

export type Edge = string | { phone: string; web: string };

const WEB = "(min-width: 760px)";

export function resolveEdge(edge: Edge, isWeb: boolean): string {
  return typeof edge === "string" ? edge : isWeb ? edge.web : edge.phone;
}

/** Which colour the canvas should have at this scroll position. */
export function edgeFor(scrollY: number, scrollHeight: number, viewport: number, top: string, bottom: string): string {
  const max = Math.max(0, scrollHeight - viewport);
  return scrollY <= max / 2 ? top : bottom;
}

export function useEdgeColors(top: Edge, bottom: Edge = "#EEF0F5", opts: { page?: Edge } = {}) {
  const key = JSON.stringify([top, bottom, opts.page ?? null]);
  useEffect(() => {
    const [t, b, page] = JSON.parse(key) as [Edge, Edge, Edge | null];
    const root = document.documentElement;
    const mq = window.matchMedia(WEB);
    const apply = () => {
      if (page) {
        const bodyColor = resolveEdge(page, mq.matches);
        if (document.body.style.backgroundColor !== bodyColor) document.body.style.backgroundColor = bodyColor;
      }
      const color = edgeFor(window.scrollY, root.scrollHeight, window.innerHeight, resolveEdge(t, mq.matches), resolveEdge(b, mq.matches));
      if (root.style.backgroundColor !== color) root.style.backgroundColor = color;
    };
    apply();
    window.addEventListener("scroll", apply, { passive: true });
    window.addEventListener("resize", apply);
    mq.addEventListener("change", apply);
    return () => {
      window.removeEventListener("scroll", apply);
      window.removeEventListener("resize", apply);
      mq.removeEventListener("change", apply);
      root.style.backgroundColor = "";
      if (page) document.body.style.backgroundColor = "";
    };
  }, [key]);
}
