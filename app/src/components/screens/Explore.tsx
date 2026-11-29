"use client";
// explore.png: tier chip, filters, featured poster, list with photo/poster thumbnails, nav.
import { FORWARD, PillBg, TAB } from "@/components/motion/PageTransition";
import { PosterMorph } from "@/components/motion/PosterMorph";
import { useEdgeColors } from "@/lib/hooks/useEdgeColors";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { BandChip } from "@/components/ui/Band";
import { Avatar, EmptyState, ErrorNote, GoingDots, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { FloatingNav, WebNav } from "@/components/ui/Nav";
import { HeroBands } from "@/components/welcome/HeroBands";
import { Banner, PosterThumb, POSTER } from "@/components/ui/Poster";
import { loadUpcoming, posterOf, titleOf, type EventView } from "@/lib/data/events";
import { dayOfMonth, fmtDayShort, fmtDayTime, fmtWeekday, fmtWeekdayTime, fmtTime, nowSec } from "@/lib/format";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc, tierDeposit, USDC } from "@/lib/money";
import { explainError } from "@/lib/solana/errors";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Filter = "all" | "verified" | "under2";

function firstName(name: string | null): string | null {
  return name ? name.trim().split(/\s+/)[0] : null;
}

/**
 * `heroOnPhone`: signed-out phones land on the hero too (it carries the logo and Connect
 * wallet). Browsers always show it; signed-in phones go straight to the events.
 */
export function Explore({ heroOnPhone = false }: { heroOnPhone?: boolean }) {
  const { me } = useMe();
  // The hero is Night; behind it too (see useEdgeColors), while the events area paints Ground.
  useEdgeColors({ phone: heroOnPhone ? "#0F0E2A" : "#EEF0F5", web: "#0F0E2A" }, "#EEF0F5", {
    page: { phone: heroOnPhone ? "#0F0E2A" : "#EEF0F5", web: "#0F0E2A" },
  });
  const flow = useConnectFlow();
  const [events, setEvents] = useState<EventView[] | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [filter, setFilter] = useState<Filter>("all");

  const load = useCallback(() => {
    loadUpcoming().then(
      (list) => {
        setEvents(list);
        setError(null);
      },
      (e) => setError(e),
    );
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Signed out: never imply a fixed amount; show the lowest ("From", Trusted) price.
  const priceFor = useCallback(
    (e: EventView) => {
      const base = BigInt(e.chain.baseDeposit.toString());
      return me ? tierDeposit(base, me.tier) : tierDeposit(base, "trusted");
    },
    [me],
  );

  const shown = useMemo(() => {
    if (!events) return null;
    return events.filter((e) => {
      if (filter === "verified") return e.hostVerified;
      if (filter === "under2") {
        const base = BigInt(e.chain.baseDeposit.toString());
        return tierDeposit(base, me?.tier ?? "new") < 2n * USDC;
      }
      return true;
    });
  }, [events, filter, me]);

  const featured = shown?.[0];
  const rest = shown?.slice(1) ?? [];
  const thisWeek = featured ? featured.chain.startTs.toNumber() - nowSec() < 7 * 86400 : true;
  const hi = firstName(me?.name ?? null);

  return (
    // The wrapper has no background: behind the hero the body is Night (useEdgeColors above),
    // and the Ground area starts below the hero, so no light seam can show beside it.
    <div className="mx-auto flex min-h-dvh flex-col web:max-w-none">
      <WebHero featured={events?.[0] ?? null} onPhone={heroOnPhone} onConnect={flow.open} />
      <div className="flex-1 bg-ground pb-32 web:pb-0">
      {heroOnPhone ? null : (
      <header className="flex h-16 items-center justify-between pl-5 pr-4 web:hidden">
        <Logo size={28} />
        {me ? (
          <Link transitionTypes={TAB} href="/profile" className="flex items-center gap-2 no-underline">
              <span className="sr-only">Your profile, band</span>
            <BandChip tier={me.tier} />
            <Avatar name={me.name ?? me.wallet} seed={me.wallet} />
          </Link>
        ) : (
          <Button size="sm" onClick={flow.open}>
            Connect wallet
          </Button>
        )}
      </header>
      )}

      <section id="events" className="web:mx-auto web:max-w-[1200px] web:px-8 web:pt-16">
      <div className="web:flex web:flex-wrap web:items-end web:justify-between web:gap-4">
      <div className="px-5 pt-1.5 web:px-0 web:pt-0">
        {hi ? <div className="text-[15px] text-quiet web:text-[16px]">Hi {hi}</div> : null}
        <h1 className="type-display m-0 mt-0.5 text-[28px] leading-[1.1] web:mt-1 web:text-[44px] web:leading-[1.05] web:tracking-[-0.8px]" style={{ fontStretch: "115%" }}>
          {thisWeek ? "This week on campus" : "Coming up"}
        </h1>
      </div>

      <div role="group" aria-label="Filter events" className="mx-5 mt-3.5 flex gap-2 overflow-x-auto web:mx-0 web:mt-0">
        {(
          [
            ["all", "All"],
            ["verified", "Verified hosts"],
            ["under2", "Under 2 USDC"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => startTransition(() => setFilter(id))}
            className={`relative h-11 shrink-0 rounded-[22px] px-4 text-[14px] web:h-10 web:rounded-[20px] web:px-[18px] web:text-[15px] ${filter === id ? "font-[650] text-white" : "bg-white font-semibold text-ink"}`}
          >
            {filter === id ? <PillBg name="explore-filter" className="rounded-[22px] bg-ink web:rounded-[20px]" /> : null}
            <span className="relative">{label}</span>
          </button>
        ))}
      </div>
      </div>

      {error ? (
        <div className="mx-4 mt-4">
          <ErrorNote {...explainError(error)} onRetry={load} />
        </div>
      ) : shown === null ? (
        <div className="mx-4 mt-4" role="status" aria-busy="true" aria-label="Loading events">
          <Skeleton className="h-[236px] rounded-[26px]" />
          {[0, 1, 2].map((i) => (
            <div key={i} className="mt-4 flex items-center gap-3.5 px-1">
              <Skeleton className="h-[54px] w-[54px] rounded-[15px]" />
              <div className="flex-1">
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="mt-2 h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : !featured ? (
        <div className="mx-4 mt-4">
          <EmptyState
            line={filter === "all" ? "No events coming up yet." : "No events match this filter."}
            action={
              filter === "all" ? (
                <ButtonLink href="/host/new" size="md">
                  Host an event
                </ButtonLink>
              ) : (
                <Button size="md" variant="secondary" onClick={() => setFilter("all")}>
                  Show all events
                </Button>
              )
            }
          />
        </div>
      ) : (
        <>
          <ul className="m-0 mt-7 hidden list-none grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-5 p-0 web:grid">
            {shown.map((e, i) => (
              <li key={e.pda.toBase58()} className="flex animate-rise" style={{ animationDelay: `${Math.min(i, 7) * 45}ms` }}>
                <GridCard e={e} price={priceFor(e)} signedIn={Boolean(me)} />
              </li>
            ))}
          </ul>
          <div className="web:hidden">
          <Featured e={featured} price={priceFor(featured)} signedIn={Boolean(me)} />
          {rest.length ? (
            <>
              <h2 className="mx-5 mb-1 mt-5 text-[16px] font-bold">{thisWeek ? "Also this week" : "Also coming up"}</h2>
              <ul className="m-0 list-none px-5 py-0">
                {rest.map((e, i) => (
                  <li key={e.pda.toBase58()} className="animate-rise" style={{ animationDelay: `${80 + Math.min(i, 7) * 45}ms` }}>
                    <Row e={e} price={priceFor(e)} signedIn={Boolean(me)} last={i === rest.length - 1} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          </div>
        </>
      )}
      </section>
      <HowItWorks onPhone={heroOnPhone} />
      </div>
      <FloatingNav />
    </div>
  );
}

function Featured({ e, price, signedIn }: { e: EventView; price: bigint; signedIn: boolean }) {
  const start = e.chain.startTs.toNumber();
  const title = titleOf(e);
  const color = posterOf(e);
  const photo = e.details?.banner_url ?? null;
  const ring = photo ? "#0F0E2A" : POSTER[color].bg;
  return (
    <Link prefetch transitionTypes={FORWARD} href={`/e/${e.pda.toBase58()}`} className="mx-4 mt-4 block animate-rise no-underline transition-transform duration-200 active:scale-[0.985]">
      <PosterMorph pda={e.pda.toBase58()} on="phone">
      <Banner
        color={color}
        day={dayOfMonth(start)}
        photoUrl={photo}
        focusY={e.details?.banner_focus_y}
        numeralSize={270}
        numeralTop={-58}
        stripeText={["ShowUp", title]}
        stripeTop="calc(100% - 44px)"
        stripeRotate={-4}
        stripeHeight={30}
        className="h-[236px] rounded-[26px] px-5 pt-5"
      >
        <div className="text-[14px] font-semibold opacity-90">
          {fmtWeekday(start)}, {fmtTime(start)}
          {e.details?.place ? `, ${e.details.place}` : ""}
        </div>
        <div className="type-display mt-1.5 max-w-[80%] text-[38px] leading-[0.95] tracking-[-0.8px]">{title}</div>
        <div className="mt-3.5 flex items-center gap-3">
          <span className="money flex h-[30px] items-center rounded-[15px] bg-white px-3 text-[14px] font-bold text-ink">
            {signedIn ? "You lock" : "From"} {formatUsdc(price)} USDC
          </span>
          <GoingDots ring={ring} />
          <span className="text-[14px] font-[650]">{e.chain.registeredCount} going</span>
        </div>
      </Banner>
      </PosterMorph>
    </Link>
  );
}

function Row({ e, price, signedIn, last }: { e: EventView; price: bigint; signedIn: boolean; last: boolean }) {
  const start = e.chain.startTs.toNumber();
  return (
    <Link
      prefetch
      transitionTypes={FORWARD}
      href={`/e/${e.pda.toBase58()}`}
      className={`flex items-center gap-3.5 py-2 text-ink no-underline ${last ? "" : "border-b border-[#DCDDE7]"}`}
    >
      <PosterMorph pda={e.pda.toBase58()} on="phone">
        <PosterThumb color={posterOf(e)} day={dayOfMonth(start)} photoUrl={e.details?.banner_url} />
      </PosterMorph>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px] font-[650]">{titleOf(e)}</div>
        <div className="mt-0.5 truncate text-[14px] text-quiet">
          {fmtWeekdayTime(start)}
          {e.details?.place ? `, ${e.details.place}` : ""}
        </div>
      </div>
      <div className="shrink-0 text-right">
        <div className="money text-[16px] font-[750]">{formatUsdc(price)}</div>
        <div className="text-[12px] text-quiet">{signedIn ? "to lock" : "from, USDC"}</div>
      </div>
    </Link>
  );
}


/** web-explore.png: dark hero with the top nav, headline, two calls to action and the bands. */
function WebHero({ featured, onPhone, onConnect }: { featured: EventView | null; onPhone: boolean; onConnect: () => void }) {
  return (
    <header className={`relative overflow-clip bg-night text-white web:block ${onPhone ? "block" : "hidden"}`}>
      <WebNav onDark />
      <div className="flex h-16 items-center justify-between pl-5 pr-4 web:hidden">
        <Logo size={28} onDark />
        <Button size="sm" variant="light" icon={<Icon name="wallet" size={18} />} onClick={onConnect}>
          Connect wallet
        </Button>
      </div>
      <div className="mx-auto flex max-w-[1200px] flex-wrap items-center gap-2 px-5 pb-6 pt-6 web:gap-10 web:px-8 web:pb-[88px] web:pt-12">
        <div className="relative z-[2] min-w-0 flex-[1_1_460px]">
          <h2 className="type-band m-0 text-[clamp(56px,7.2vw,88px)] leading-[0.9] tracking-[0.5px]">
            <span className="block animate-rise">Say you&apos;ll come.</span>
            <span className="block animate-rise [animation-delay:90ms]">Then come.</span>
          </h2>
          <p className="m-0 mt-5 max-w-[470px] animate-rise text-[17px] leading-[1.5] text-[#DAD9F2] [animation-delay:170ms] web:mt-6 web:text-[19px]">
            Free events lose a third of the people who RSVP. On ShowUp, you lock a small USDC deposit when you say yes. Show up and you get it all back, plus a
            share from the people who didn&apos;t.
          </p>
          <div className="mt-7 flex animate-rise flex-wrap gap-3 [animation-delay:240ms] web:mt-8">
            <a href="#events" className="flex h-[58px] flex-1 items-center justify-center whitespace-nowrap rounded-[19px] bg-white px-4 text-[17px] font-[750] text-ink no-underline web:flex-none web:px-7">
              Find an event
            </a>
            <Link transitionTypes={FORWARD}
              href="/host/new"
              className="flex h-[58px] flex-1 items-center justify-center whitespace-nowrap rounded-[19px] px-4 text-[17px] font-[650] text-white no-underline shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.35)] web:flex-none web:px-[26px]"
            >
              Host an event
            </Link>
          </div>
        </div>
        <HeroBands
          ticketTitle={featured ? titleOf(featured) : "Anchor Night"}
          ticketDate={featured ? fmtDayShort(featured.chain.startTs.toNumber()) : "Thu 10 Dec"}
        />
      </div>
    </header>
  );
}

/** web-explore.png event card (4-up grid). */
function GridCard({ e, price, signedIn }: { e: EventView; price: bigint; signedIn: boolean }) {
  const start = e.chain.startTs.toNumber();
  const photo = e.details?.banner_url ?? null;
  return (
    <Link prefetch transitionTypes={FORWARD} href={`/e/${e.pda.toBase58()}`} className="flex w-full flex-col rounded-[26px] bg-white px-2.5 pb-[18px] pt-2.5 text-ink no-underline transition-transform duration-200 active:scale-[0.985]">
      <PosterMorph pda={e.pda.toBase58()} on="web">
        <Banner
          color={posterOf(e)}
          day={dayOfMonth(start)}
          photoUrl={photo}
          focusY={e.details?.banner_focus_y}
          numeralSize={220}
          numeralTop={-36}
          stripeTop="40px"
          stripeHeight={22}
          className="h-[170px] rounded-[18px]"
        />
      </PosterMorph>
      <div className="flex flex-1 flex-col gap-1 px-2 pt-3.5">
        <div className="text-[14px] font-semibold text-signal">{fmtDayTime(start)}</div>
        <div className="text-[21px] font-extrabold leading-[1.15]" style={{ fontStretch: "112%" }}>
          {titleOf(e)}
        </div>
        {e.details?.place ? (
          <div className="text-[14px] text-quiet">
            {e.details.place}
            {e.details.place_detail ? `, ${e.details.place_detail}` : ""}
          </div>
        ) : null}
        <div className="mt-auto flex items-center justify-between gap-2 pt-3.5">
          <span className="money flex h-[30px] items-center rounded-[15px] bg-ground px-3 text-[14px] font-bold">
            {signedIn ? "You lock" : "From"} {formatUsdc(price)}
          </span>
          <span className="text-[14px] text-quiet">{e.chain.registeredCount} going</span>
        </div>
      </div>
    </Link>
  );
}

const STEPS = [
  { n: 1, title: "Lock a deposit", body: "RSVP with a small USDC deposit. Reliable people lock less: your wristband tier sets your price.", style: { background: "#FFD60A" } },
  { n: 2, title: "Show up", body: "Your ticket is a QR code that changes every 15 seconds. The host scans it at the door.", style: { background: "#FF6B2C" } },
  { n: 3, title: "Get paid back", body: "Everyone who came gets their deposit back plus a share of the no-shows' deposits.", style: { boxShadow: "inset 0 0 0 2px #17153B" } },
];

/** web-explore.png: "How ShowUp works" and the footer (browser only). */
function HowItWorks({ onPhone }: { onPhone: boolean }) {
  return (
    <div className={`mx-auto max-w-[1200px] px-4 pb-6 pt-12 web:block web:px-8 web:pb-12 web:pt-20 ${onPhone ? "block" : "hidden"}`}>
      <h2 className="type-display m-0 px-1 text-[28px] leading-[1.05] tracking-[-0.5px] web:px-0 web:text-[44px] web:tracking-[-0.8px]" style={{ fontStretch: "118%" }}>
        How ShowUp works
      </h2>
      <ol aria-label="How it works" className="m-0 mt-5 grid list-none grid-cols-1 gap-3 p-0 web:mt-7 web:grid-cols-3 web:gap-5">
        {STEPS.map((s) => (
          <li key={s.n} className="rounded-[26px] bg-white px-[26px] pb-7 pt-[26px]">
            <span className="flex size-10 items-center justify-center rounded-full text-[15px] font-extrabold" style={s.style}>
              {s.n}
            </span>
            <h3 className="m-0 mt-6 text-[22px] font-extrabold" style={{ fontStretch: "118%" }}>
              {s.title}
            </h3>
            <p className="m-0 mt-2 text-[15px] leading-[1.55] text-quiet">{s.body}</p>
          </li>
        ))}
      </ol>
      <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 px-1 web:mt-24 web:px-0">
        <Logo size={26} />
        <p className="m-0 text-[14px] text-quiet">Deposits in USDC on Solana. Hosts never hold your money.</p>
      </footer>
    </div>
  );
}
