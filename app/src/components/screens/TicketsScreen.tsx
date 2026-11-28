"use client";
// tickets.png: Upcoming/Past, "2 events coming up, 7.50 USDC locked", ticket cards, Recently.
import { FORWARD, PillBg } from "@/components/motion/PageTransition";
import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { startTransition, useEffect, useState } from "react";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { FloatingNav } from "@/components/ui/Nav";
import { POSTER, type PosterColor } from "@/components/ui/Poster";
import { loadMyTickets, resultLine, type MyTickets, type ResultRow, type TicketView } from "@/lib/data/tickets";
import { dayOfMonth, fmtDayShort, fmtDayTime } from "@/lib/format";
import { formatUsdc } from "@/lib/money";
import { statusOf } from "@/lib/solana/accounts";
import { explainError } from "@/lib/solana/errors";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Tab = "upcoming" | "past";

export function TicketsScreen() {
  const { publicKey } = useWallet();
  const flow = useConnectFlow();
  const [tab, setTab] = useState<Tab>("upcoming");
  const [data, setData] = useState<{ wallet: string; tickets: MyTickets } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [attempt, setAttempt] = useState(0);
  const wallet = publicKey?.toBase58() ?? null;

  useEffect(() => {
    let cancelled = false;
    if (!publicKey) return;
    loadMyTickets(publicKey).then(
      (tickets) => {
        if (cancelled) return;
        setData({ wallet: publicKey.toBase58(), tickets });
        setError(null);
      },
      (e) => !cancelled && setError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [publicKey, attempt]);

  const mine = data && data.wallet === wallet ? data.tickets : null;
  const locked = mine?.upcoming.reduce((s, t) => s + BigInt(t.reg.deposit.toString()), 0n) ?? 0n;

  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] pb-32">
      <div className="flex items-center justify-between px-5 pt-5">
        <h1 className="type-display m-0 text-[30px]" style={{ fontStretch: "118%" }}>
          Tickets
        </h1>
        <div role="tablist" aria-label="Tickets" className="flex gap-0.5 rounded-[14px] bg-white p-1">
          {(["upcoming", "past"] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              onClick={() => startTransition(() => setTab(t))}
              className={`relative h-11 rounded-[10px] px-3.5 text-[13.5px] ${tab === t ? "font-bold text-white" : "font-semibold text-ink"}`}
            >
              {tab === t ? <PillBg name="tickets-tab" className="rounded-[10px] bg-ink" /> : null}
              <span className="relative">{t === "upcoming" ? "Upcoming" : "Past"}</span>
            </button>
          ))}
        </div>
      </div>

      {!publicKey ? (
        <div className="mx-4 mt-5">
          <EmptyState line="Connect your wallet to see your tickets." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
      ) : error ? (
        <div className="mx-4 mt-5">
          <ErrorNote {...explainError(error)} onRetry={() => setAttempt((a) => a + 1)} />
        </div>
      ) : !mine ? (
        <div className="mx-4 mt-5 flex flex-col gap-3" role="status" aria-busy="true" aria-label="Loading tickets">
          <Skeleton className="h-4 w-2/3" />
          <Skeleton className="h-[130px] rounded-[24px]" />
          <Skeleton className="h-[130px] rounded-[24px]" />
        </div>
      ) : tab === "upcoming" ? (
        <>
          <div className="mx-5 mb-2.5 mt-[18px] text-[14px] text-quiet">
            {mine.upcoming.length === 0
              ? "Nothing coming up yet."
              : `${mine.upcoming.length} event${mine.upcoming.length === 1 ? "" : "s"} coming up, ${formatUsdc(locked)} USDC locked`}
          </div>
          {mine.upcoming.length === 0 ? (
            <div className="mx-4">
              <EmptyState line="No tickets coming up." action={<ButtonLink href="/" size="md">Find an event</ButtonLink>} />
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {mine.upcoming.map((t) => (
                <li key={t.pda.toBase58()}>
                  <TicketCard t={t} />
                </li>
              ))}
            </ul>
          )}
          {mine.results.length ? (
            <>
              <h2 className="mx-5 mb-1 mt-6 text-[16px] font-bold">Recently</h2>
              <Results rows={mine.results.slice(0, 3)} />
            </>
          ) : null}
        </>
      ) : (
        <Past mine={mine} />
      )}
      <FloatingNav />
    </div>
  );
}

function TicketCard({ t }: { t: TicketView }) {
  const start = t.chain.startTs.toNumber();
  const color: PosterColor = t.details?.poster_color ?? "blue";
  const photo = t.details?.banner_url ?? null;
  const p = POSTER[color];
  const place = [t.details?.place, t.details?.place_detail].filter(Boolean).join(", ");
  return (
    <div className="relative mx-4 flex overflow-hidden rounded-[24px] bg-white">
      <div aria-hidden="true" className="relative w-[92px] shrink-0 overflow-hidden" style={{ background: photo ? "#17153B" : p.bg }}>
        {photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <>
            <div className="absolute -left-2.5 -right-2.5 top-[26px] h-3 rotate-[-8deg]" style={{ background: p.stripe }} />
            <div className="type-band absolute -bottom-3.5 -right-0.5 text-[96px] leading-none" style={{ color: color === "gold" ? "rgba(23,21,59,0.2)" : "rgba(255,255,255,0.22)" }}>
              {dayOfMonth(start)}
            </div>
          </>
        )}
      </div>
      <span aria-hidden="true" className="absolute left-[81px] top-[-11px] h-[22px] w-[22px] rounded-full bg-ground" />
      <span aria-hidden="true" className="absolute bottom-[-11px] left-[81px] h-[22px] w-[22px] rounded-full bg-ground" />
      <span
        aria-hidden="true"
        className="absolute bottom-3.5 left-[91px] top-3.5 w-0.5"
        style={{ background: "repeating-linear-gradient(180deg, #D5D6E2 0 5px, transparent 5px 10px)" }}
      />
      <div className="min-w-0 flex-1 py-4 pl-5 pr-3.5">
        <div className="text-[13.5px] font-semibold text-signal">{fmtDayTime(start)}</div>
        <div className="mt-0.5 truncate text-[18px] font-extrabold" style={{ fontStretch: "112%" }}>
          {t.details?.title ?? "Untitled event"}
        </div>
        {place ? <div className="mt-0.5 truncate text-[13.5px] text-quiet">{place}</div> : null}
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="money whitespace-nowrap text-[13px] text-quiet">
            <b className="text-ink">{formatUsdc(BigInt(t.reg.deposit.toString()))}</b> USDC locked
          </span>
          <Link transitionTypes={FORWARD}
            href={`/tickets/${t.pda.toBase58()}`}
            className="flex h-11 shrink-0 items-center whitespace-nowrap rounded-[12px] bg-ink px-3.5 text-[13.5px] font-bold text-white no-underline"
          >
            Show ticket
          </Link>
        </div>
      </div>
    </div>
  );
}

function Results({ rows }: { rows: ResultRow[] }) {
  return (
    <ul className="m-0 list-none px-5 py-0">
      {rows.map((r, i) => {
        const { text, delta } = resultLine(r);
        const positive = delta > 0n;
        return (
          <li key={`${r.event_pda}-${i}`}>
            <Link transitionTypes={FORWARD} href={`/e/${r.event_pda}/result`} className={`flex items-center justify-between gap-3 py-3 text-ink no-underline ${i < rows.length - 1 ? "border-b border-[#DCDDE7]" : ""}`}>
              <div className="min-w-0">
                <div className="truncate text-[16px] font-bold">{r.title}</div>
                <div className="mt-0.5 text-[14px] text-quiet">
                  {r.at ? `${fmtDayShort(r.at)}, ` : ""}
                  {text}
                </div>
              </div>
              <div className={`money shrink-0 text-[18px] font-extrabold ${positive ? "text-signal" : delta < 0n ? "text-danger" : "text-quiet"}`}>
                {delta < 0n ? `−${formatUsdc(-delta)}` : `+${formatUsdc(delta)}`}
              </div>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function Past({ mine }: { mine: MyTickets }) {
  if (!mine.waiting.length && !mine.results.length) {
    return (
      <div className="mx-4 mt-5">
        <EmptyState line="No past events yet." action={<ButtonLink href="/" size="md">Find an event</ButtonLink>} />
      </div>
    );
  }
  return (
    <>
      {mine.waiting.length ? (
        <>
          <h2 className="mx-5 mb-1 mt-6 text-[16px] font-bold">Waiting to be settled</h2>
          <ul className="m-0 list-none px-5 py-0">
            {mine.waiting.map((t) => {
              const cancelled = statusOf(t.chain) === "cancelled";
              return (
                <li key={t.pda.toBase58()}>
                  <Link transitionTypes={FORWARD} href={`/e/${t.pda.toBase58()}/result`} className="flex items-center justify-between gap-3 border-b border-[#DCDDE7] py-3 text-ink no-underline">
                    <div className="min-w-0">
                      <div className="truncate text-[16px] font-bold">{t.details?.title ?? "Untitled event"}</div>
                      <div className="mt-0.5 text-[14px] text-quiet">
                        {fmtDayShort(t.chain.startTs.toNumber())}, {cancelled ? "cancelled: full refund on its way" : "the host settles soon"}
                      </div>
                    </div>
                    <div className="money shrink-0 text-[14px] text-quiet">{formatUsdc(BigInt(t.reg.deposit.toString()))} locked</div>
                  </Link>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
      {mine.results.length ? (
        <>
          <h2 className="mx-5 mb-1 mt-6 text-[16px] font-bold">Settled</h2>
          <Results rows={mine.results} />
        </>
      ) : null}
    </>
  );
}
