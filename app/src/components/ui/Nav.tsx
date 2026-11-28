"use client";
// Floating dark pill nav (phone, below 760px) and the top nav (browser, 760px and up).
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";

type Tab = { href: string; label: string; icon: IconName; match: (path: string) => boolean };

export const TABS: Tab[] = [
  { href: "/", label: "Explore", icon: "explore", match: (p) => p === "/" || p.startsWith("/e/") },
  { href: "/tickets", label: "Tickets", icon: "ticket", match: (p) => p.startsWith("/tickets") },
  { href: "/host", label: "Host", icon: "host", match: (p) => p.startsWith("/host") },
  { href: "/profile", label: "Profile", icon: "profile", match: (p) => p.startsWith("/profile") },
];

export function FloatingNav() {
  const path = usePathname() ?? "/";
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-5 bottom-5 z-30 mx-auto flex h-16 max-w-[430px] items-center justify-between rounded-[32px] bg-ink px-2 min-[760px]:hidden"
    >
      {TABS.map((t) => {
        const active = t.match(path);
        return active ? (
          <Link
            key={t.href}
            href={t.href}
            aria-current="page"
            className="flex h-12 items-center gap-2 rounded-[24px] bg-white pl-3.5 pr-[18px] text-[14px] font-bold text-ink no-underline"
          >
            <Icon name={t.icon} />
            {t.label}
          </Link>
        ) : (
          <Link
            key={t.href}
            href={t.href}
            aria-label={t.label}
            className="flex h-12 w-[52px] items-center justify-center rounded-[24px] text-[#B9B8D6]"
          >
            <Icon name={t.icon} />
          </Link>
        );
      })}
    </nav>
  );
}

/** Browser top nav. Links are hidden below 760px (phone layouts use FloatingNav). */
export function TopNav({ right, onDark = false }: { right?: ReactNode; onDark?: boolean }) {
  const path = usePathname() ?? "/";
  const links = TABS.slice(0, 3).map((t) => (t.label === "Tickets" ? { ...t, label: "My tickets" } : t));
  return (
    <header className="mx-auto flex h-20 max-w-[1200px] items-center justify-between px-8">
      <Link href="/" aria-label="ShowUp home" className="no-underline">
        <Logo size={28} onDark={onDark} />
      </Link>
      <nav aria-label="Main" className="hidden items-center gap-1 min-[760px]:flex">
        {links.map((t) => {
          const active = t.match(path);
          return (
            <Link
              key={t.href}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={`flex h-10 items-center rounded-[20px] px-4 text-[15px] font-semibold no-underline ${
                active
                  ? onDark
                    ? "bg-white/10 text-white"
                    : "bg-white text-ink"
                  : onDark
                    ? "text-[#B9B8D6]"
                    : "text-quiet"
              }`}
            >
              {t.label}
            </Link>
          );
        })}
      </nav>
      <div className="flex items-center gap-2.5">{right}</div>
    </header>
  );
}
