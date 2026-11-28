"use client";
// explore.png: tier chip, filters, featured poster, list with photo/poster thumbnails, nav.
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BandChip } from "@/components/ui/Band";
import { Avatar, EmptyState, ErrorNote, GoingDots, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Logo } from "@/components/ui/Logo";
import { FloatingNav } from "@/components/ui/Nav";
import { Banner, PosterThumb, POSTER } from "@/components/ui/Poster";
import { loadUpcoming, posterOf, titleOf, type EventView } from "@/lib/data/events";
import { dayOfMonth, fmtWeekday, fmtWeekdayTime, fmtTime, nowSec } from "@/lib/format";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc, tierDeposit, USDC } from "@/lib/money";
import { explainError } from "@/lib/solana/errors";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Filter = "all" | "verified" | "under2";

function firstName(name: string | null): string | null {
  return name ? name.trim().split(/\s+/)[0] : null;
}

export function Explore() {
  const { me } = useMe();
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
    <div className="mx-auto min-h-dvh max-w-[430px] pb-32">
      <header className="flex h-16 items-center justify-between pl-5 pr-4">
        <Logo size={28} />
        {me ? (
          <Link href="/profile" aria-label={`Your profile, band ${me.tier}`} className="flex items-center gap-2 no-underline">
            <BandChip tier={me.tier} />
            <Avatar name={me.name ?? me.wallet} seed={me.wallet} />
          </Link>
        ) : (
          <Button size="sm" onClick={flow.open}>
            Connect wallet
          </Button>
        )}
      </header>

      <div className="px-5 pt-1.5">
        {hi ? <div className="text-[15px] text-quiet">Hi {hi}</div> : null}
        <h1 className="type-display m-0 mt-0.5 text-[28px] leading-[1.1]" style={{ fontStretch: "115%" }}>
          {thisWeek ? "This week on campus" : "Coming up"}
        </h1>
      </div>

      <div role="group" aria-label="Filter events" className="mx-5 mt-3.5 flex gap-2 overflow-x-auto">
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
            onClick={() => setFilter(id)}
            className={`h-11 shrink-0 rounded-[22px] px-4 text-[14px] ${filter === id ? "bg-ink font-[650] text-white" : "bg-white font-semibold text-ink"}`}
          >
            {label}
          </button>
        ))}
      </div>

      {error ? (
        <div className="mx-4 mt-4">
          <ErrorNote {...explainError(error)} onRetry={load} />
        </div>
      ) : shown === null ? (
        <div className="mx-4 mt-4" aria-busy="true" aria-label="Loading events">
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
          <Featured e={featured} price={priceFor(featured)} signedIn={Boolean(me)} />
          {rest.length ? (
            <>
              <h2 className="mx-5 mb-1 mt-5 text-[16px] font-bold">{thisWeek ? "Also this week" : "Also coming up"}</h2>
              <ul className="m-0 list-none px-5 py-0">
                {rest.map((e, i) => (
                  <li key={e.pda.toBase58()}>
                    <Row e={e} price={priceFor(e)} signedIn={Boolean(me)} last={i === rest.length - 1} />
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      )}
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
    <Link href={`/e/${e.pda.toBase58()}`} className="mx-4 mt-4 block no-underline" aria-label={`${title}, ${fmtWeekday(start)} ${fmtTime(start)}`}>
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
    </Link>
  );
}

function Row({ e, price, signedIn, last }: { e: EventView; price: bigint; signedIn: boolean; last: boolean }) {
  const start = e.chain.startTs.toNumber();
  return (
    <Link
      href={`/e/${e.pda.toBase58()}`}
      className={`flex items-center gap-3.5 py-2 text-ink no-underline ${last ? "" : "border-b border-[#DCDDE7]"}`}
    >
      <PosterThumb color={posterOf(e)} day={dayOfMonth(start)} photoUrl={e.details?.banner_url} />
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

