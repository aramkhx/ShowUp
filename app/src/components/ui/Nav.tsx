"use client";
// Floating dark pill nav (phone, below 760px) and the top nav (browser, 760px and up).
import { PillBg, TAB } from "@/components/motion/PageTransition";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { BandChip } from "@/components/ui/Band";
import { Avatar } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { useMe } from "@/lib/hooks/useMe";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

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
          <Link transitionTypes={TAB}
            key={t.href}
            href={t.href}
            aria-current="page"
            className="relative flex h-12 items-center gap-2 rounded-[24px] pl-3.5 pr-[18px] text-[14px] font-bold text-ink no-underline"
          >
            <PillBg name="nav-pill" className="rounded-[24px] bg-white" />
            <span className="relative flex items-center gap-2">
              <Icon name={t.icon} />
              {t.label}
            </span>
          </Link>
        ) : (
          <Link transitionTypes={TAB}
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
      <Link transitionTypes={TAB} href="/" aria-label="ShowUp home" className="no-underline">
        <Logo size={28} onDark={onDark} />
      </Link>
      <nav aria-label="Main" className="hidden items-center gap-1 min-[760px]:flex">
        {links.map((t) => {
          const active = t.match(path);
          return (
            <Link transitionTypes={TAB}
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

/**
 * Browser-only top nav (760px and up) with the viewer's band and avatar, or "Connect
 * wallet". Phones use each screen's own header plus FloatingNav.
 */
export function WebNav({ onDark = false }: { onDark?: boolean }) {
  const { me } = useMe();
  const flow = useConnectFlow();
  return (
    <div className="hidden web:block">
      <TopNav
        onDark={onDark}
        right={
          me ? (
            <Link transitionTypes={TAB} href="/profile" className="flex items-center gap-2.5 no-underline">
              <span className="sr-only">Your profile, band</span>
              <BandChip tier={me.tier} size="sm" />
              <Avatar name={me.name ?? me.wallet} seed={me.wallet} size={40} />
            </Link>
          ) : (
            <Button size="sm" variant={onDark ? "outline-light" : "primary"} icon={<Icon name="wallet" size={18} />} onClick={flow.open}>
              Connect wallet
            </Button>
          )
        }
      />
    </div>
  );
}

/**
 * The browser top nav for every page, from the root layout. Explore draws its own (on its
 * dark hero) and the door scanner is a full-screen tool, so both are skipped here.
 */
export function SiteNav() {
  const path = usePathname() ?? "/";
  if (path === "/" || /^\/host\/[^/]+\/door/.test(path) || path.startsWith("/kit")) return null;
  // A ticket is a full-page Night screen: use the on-dark nav there.
  return <WebNav onDark={/^\/tickets\/[^/]+/.test(path)} />;
}
