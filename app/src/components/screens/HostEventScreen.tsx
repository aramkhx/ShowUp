"use client";
// host-dashboard.png: "<a> of <r> came", the settle card (vault split, 4-step timeline,
// "Settle everyone"), and the door scanner entry. Counts stay live over a websocket.
import { Rolling } from "@/components/motion/Rolling";
import { BACK, FORWARD, PillBg } from "@/components/motion/PageTransition";
import { useEdgeColors } from "@/lib/hooks/useEdgeColors";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { startTransition, useCallback, useEffect, useMemo, useState } from "react";
import { Avatar, EmptyState, ErrorNote, Skeleton } from "@/components/ui/Bits";
import { BandChip } from "@/components/ui/Band";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { FloatingNav } from "@/components/ui/Nav";
import { Banner, POSTER, PosterThumb } from "@/components/ui/Poster";
import { loadEvent, posterOf, titleOf, type EventView } from "@/lib/data/events";
import { dayOfMonth, fmtDay, fmtDayTime, fmtTime, nowSec } from "@/lib/format";
import { loadPeople, nameOf, type Person } from "@/lib/host/people";
import { getsBack, planSettle, settleSteps, settleSummary, timeline, type SettleInput, type Step } from "@/lib/host/settle";
import { runSettle, type SettleProgress } from "@/lib/host/runSettle";
import { useEventAccount } from "@/lib/hooks/useEventAccount";
import { formatUsdc } from "@/lib/money";
import { statusOf } from "@/lib/solana/accounts";
import { explainError, type Explained } from "@/lib/solana/errors";
import { vaultPda } from "@/lib/solana/pdas";
import { TxError } from "@/lib/solana/tx";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Loaded = { event: EventView; regs: SettleInput["regs"]; people: Person[]; vault: bigint };
type Run = { kind: "idle" } | { kind: "running"; progress: SettleProgress } | { kind: "error"; error: Explained } | { kind: "done" };

export function HostEventSkeleton() {
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px]" role="status" aria-busy="true" aria-label="Loading event">
      <Skeleton className="h-[156px] rounded-none rounded-b-[28px]" />
      <div className="px-5 pt-5">
        <Skeleton className="h-9 w-2/3" />
        <Skeleton className="mt-4 h-3.5" />
      </div>
      <Skeleton className="mx-4 mt-5 h-[420px] rounded-[28px]" />
    </div>
  );
}

function useNow(everyMs = 10_000) {
  const [now, setNow] = useState(nowSec);
  useEffect(() => {
    const t = setInterval(() => setNow(nowSec()), everyMs);
    return () => clearInterval(t);
  }, [everyMs]);
  return now;
}

async function load(pda: PublicKey, connection: ReturnType<typeof useConnection>["connection"]): Promise<Loaded | null> {
  const event = await loadEvent(pda);
  if (!event) return null;
  const [people, vault] = await Promise.all([
    loadPeople(pda),
    connection.getTokenAccountBalance(vaultPda(pda)).then((b) => BigInt(b.value.amount)).catch(() => 0n),
  ]);
  return { event, people, regs: people.map((p) => ({ attendee: p.attendee, status: p.status })), vault };
}

export function HostEventScreen({ pda: pdaText }: { pda: string }) {
  const wallet = useWallet();
  const { connection } = useConnection();
  const flow = useConnectFlow();
  const now = useNow();
  const pda = useMemo(() => {
    try {
      return new PublicKey(pdaText);
    } catch {
      return null;
    }
  }, [pdaText]);

  const [data, setData] = useState<Loaded | null | undefined>(undefined);
  // Phones: the banner is the top edge.
  useEdgeColors({
    phone: data ? (data.event.details?.banner_url ? "#0F0E2A" : POSTER[posterOf(data.event)].bg) : "#EEF0F5",
    web: "#EEF0F5",
  });
  const [loadError, setLoadError] = useState<unknown>(null);
  const [run, setRun] = useState<Run>({ kind: "idle" });

  const reload = useCallback(async () => {
    if (!pda) return;
    try {
      setData(await load(pda, connection));
      setLoadError(null);
    } catch (e) {
      setLoadError(e);
    }
  }, [pda, connection]);

  useEffect(() => {
    let cancelled = false;
    if (!pda) return;
    load(pda, connection).then(
      (d) => !cancelled && setData(d),
      (e) => !cancelled && setLoadError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [pda, connection]);

  // Live counts: every check-in (and every settle step) changes the Event account.
  const live = useEventAccount(pda);
  useEffect(() => {
    if (!pda || live.version < 2) return;
    let cancelled = false;
    load(pda, connection).then((d) => !cancelled && setData(d), () => {});
    return () => {
      cancelled = true;
    };
  }, [pda, connection, live.version]);

  if (run.kind === "done") return <Settled pda={pdaText} />;
  if (!pda) return <NotFound />;
  if (loadError) {
    return (
      <div className="mx-auto web:max-w-[430px] p-4">
        <ErrorNote {...explainError(loadError)} onRetry={() => void reload()} />
      </div>
    );
  }
  if (data === undefined) return <HostEventSkeleton />;
  if (data === null) return <NotFound />;

  const { event, regs, people, vault } = data;
  const c = event.chain;
  const status = statusOf(c);
  const start = c.startTs.toNumber();
  const close = c.checkinCloseTs.toNumber();
  const opens = start - 7200;
  const checkinClosed = now > close;
  const isHost = wallet.publicKey?.equals(c.host) ?? false;

  const summary = settleSummary({
    status,
    totalDeposits: BigInt(c.totalDeposits.toString()),
    attendedDeposits: BigInt(c.attendedDeposits.toString()),
    attendedCount: c.attendedCount,
    registeredCount: c.registeredCount,
    feeBps: c.feeBps,
    feeTaken: BigInt(c.feeTaken.toString()),
    distributable: BigInt(c.distributable.toString()),
    locked: checkinClosed,
  });
  const steps = timeline({ status, checkinClosed, regs, refundAll: summary.refundAll });
  const plan = planSettle({ status, attendedCount: c.attendedCount, checkinCloseTs: close, regs }, now);

  const subtitle =
    status === "cancelled"
      ? "Cancelled. Everyone gets their deposit back."
      : status === "finalized" || checkinClosed
        ? `Check-in closed at ${fmtTime(close)}`
        : now >= opens
          ? `Check-in open until ${fmtTime(close)}`
          : `Starts ${fmtDayTime(start)}`;

  async function settle() {
    if (!wallet.publicKey || !wallet.sendTransaction || !pda) return;
    const fresh = await load(pda, connection).catch(() => null);
    if (!fresh) return setRun({ kind: "done" });
    const fc = fresh.event.chain;
    const p = planSettle({ status: statusOf(fc), attendedCount: fc.attendedCount, checkinCloseTs: fc.checkinCloseTs.toNumber(), regs: fresh.regs }, nowSec());
    if (p.kind !== "run") return;
    const list = settleSteps(p);
    setRun({ kind: "running", progress: { done: 0, total: list.length, step: list[0] } });
    try {
      await runSettle({
        wallet: {
          publicKey: wallet.publicKey,
          sendTransaction: wallet.sendTransaction,
          signAllTransactions: wallet.signAllTransactions as never,
        },
        connection,
        event: pda,
        host: fc.host,
        mint: fc.mint,
        steps: list,
        onProgress: (progress) => setRun({ kind: "running", progress }),
      });
      setRun({ kind: "done" });
    } catch (e) {
      setRun({ kind: "error", error: e instanceof TxError ? e.explained : explainError(e) });
      void reload();
    } finally {
      // Record results for history (survives close_event). Idempotent, so a partial
      // settle indexes what landed and the next run fills in the rest.
      void fetch(`/api/index/${pda.toBase58()}`, { method: "POST" }).catch(() => {});
    }
  }

  const running = run.kind === "running";
  const came = summary.came;
  const total = c.registeredCount;
  const pctIn = total ? Math.round((came / total) * 100) : 0;

  return (
    <div className="mx-auto min-h-dvh pb-32 web:max-w-[1200px] web:px-8 web:pb-16">
      <Banner
        color={posterOf(event)}
        day={dayOfMonth(start)}
        photoUrl={event.details?.banner_url}
        focusY={event.details?.banner_focus_y}
        className="h-[156px] rounded-b-[28px] web:hidden"
        numeralSize={230}
        numeralTop={-40}
        stripeTop="30px"
        stripeHeight={26}
      >
        <div className="absolute inset-x-3 top-2.5 flex justify-between">
          <Link transitionTypes={BACK} href="/host" aria-label="Back to your events" className="flex size-11 items-center justify-center rounded-full bg-[rgba(15,14,42,0.28)] text-white">
            <Icon name="back" size={22} />
          </Link>
          {isHost && status === "open" && !checkinClosed ? (
            <Link transitionTypes={FORWARD} href={`/host/${pdaText}/door`} aria-label="Open door scanner" className="flex size-11 items-center justify-center rounded-full bg-[rgba(15,14,42,0.28)] text-white">
              <Icon name="scan" size={22} />
            </Link>
          ) : null}
        </div>
        <div className="absolute bottom-5 left-5 right-5">
          <div className="truncate text-[30px] font-extrabold leading-none tracking-[-0.5px]" style={{ fontStretch: "125%" }}>
            {titleOf(event)}
          </div>
          <div className="mt-1.5 text-[14px] font-medium opacity-90">{subtitle}</div>
        </div>
      </Banner>
      <WebHeader event={event} pda={pdaText} subtitle={subtitle} showDoor={isHost && status === "open" && !checkinClosed} />

      {!wallet.publicKey ? (
        <div className="mx-4 mt-5">
          <EmptyState line="Connect the wallet you host with." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
      ) : !isHost ? (
        <div className="mx-4 mt-5">
          <EmptyState line="Only the host can manage this event." action={<ButtonLink href={`/e/${pdaText}`} size="md" variant="secondary">See the event</ButtonLink>} />
        </div>
      ) : (
        <>
          <StatTiles
            came={came}
            total={total}
            summary={summary}
            feeBps={c.feeBps}
            settled={checkinClosed || status !== "open"}
          />
          <div className="px-5 pt-[18px] web:hidden">
            <h1 className="m-0 text-[36px] font-extrabold leading-none tracking-[-0.6px]" style={{ fontStretch: "125%" }}>
              {status === "cancelled" ? (
                `${total} to refund`
              ) : (
                <>
                  <Rolling value={came} /> of {total} {checkinClosed || status === "finalized" ? "came" : "in"}
                </>
              )}
            </h1>
            <div role="img" aria-label={`${came} checked in, ${total - came} not in`} className="mt-3.5 flex h-3.5 gap-[3px] overflow-hidden rounded-[7px]">
              {came > 0 ? <div className="bg-signal" style={{ width: `${pctIn}%` }} /> : null}
              {total - came > 0 || total === 0 ? <div className="flex-1 bg-outline" /> : null}
            </div>
            <div className="mt-2 flex justify-between text-[14px] text-quiet">
              <div>{came} checked in</div>
              <div>{checkinClosed || status !== "open" ? `${summary.noShows} no-show${summary.noShows === 1 ? "" : "s"}` : `${total - came} still to come`}</div>
            </div>
            {status === "open" && !checkinClosed ? (
              <ButtonLink href={`/host/${pdaText}/door`} size="md" block variant="primary" className="mt-4" icon={<Icon name="scan" size={20} />}>
                Door scanner
              </ButtonLink>
            ) : null}
          </div>

          <div className="web:mt-6 web:flex web:flex-col web:gap-6 wide:grid wide:grid-cols-[minmax(0,1fr)_380px] wide:items-start">
          <Attendees
            people={people}
            getsBack={(p) => getsBack(p, summary, BigInt(c.attendedDeposits.toString()), checkinClosed || status !== "open")}
            settled={checkinClosed || status !== "open"}
          />
          <section aria-labelledby="settle-title" className="mx-4 mt-[18px] rounded-[28px] bg-ink p-5 text-white wide:sticky wide:top-6 web:mx-0 web:mt-0 web:px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2.5">
              <h2 id="settle-title" className="m-0 text-[21px] font-extrabold" style={{ fontStretch: "112%" }}>
                Settle the event
              </h2>
              <span className="text-[13.5px] text-[#B9B8D6]">{formatUsdc(vault)} USDC in the vault</span>
            </div>
            <SplitBar back={summary.back} bonus={summary.bonus} fee={summary.fee} />
            <div className="mt-3 flex flex-col gap-[7px] text-[14px]">
              <SplitRow dot="#FFFFFF" label={summary.refundAll ? `Deposits back to ${total} ${total === 1 ? "person" : "people"}` : `Deposits back to ${came} ${came === 1 ? "person" : "people"}`} amount={summary.back} />
              {summary.refundAll ? null : (
                <>
                  <SplitRow dot="#3A2BFF" ring label={`Bonus from ${summary.noShows} no-show${summary.noShows === 1 ? "" : "s"}`} amount={summary.bonus} />
                  <SplitRow dot="#FFD60A" label={`ShowUp fee, ${c.feeBps / 100}%`} amount={summary.fee} />
                </>
              )}
            </div>
            <div className="mt-4 h-px bg-white/12" />
            <ol className="m-0 mt-2.5 list-none p-0">
              <TimelineStep n={1} done={steps.locked} line={!steps.locked ? "dashed" : "solid"}>
                {steps.locked ? "Totals locked when check-in closed" : `Totals lock when check-in closes at ${fmtTime(close)}`}
              </TimelineStep>
              <TimelineStep n={2} done={steps.paid} line={steps.paid ? "solid" : "dashed"} active={running && run.progress.step?.kind === "claim"}>
                {summary.refundAll ? `Refund all ${total} ${total === 1 ? "person" : "people"}` : `Pay the ${came} ${came === 1 ? "person" : "people"} who came`}
              </TimelineStep>
              {summary.refundAll ? null : (
                <TimelineStep n={3} done={steps.marked} line={steps.marked ? "solid" : "dashed"} active={running && run.progress.step?.kind === "noShow"}>
                  {`Mark the ${summary.noShows} no-show${summary.noShows === 1 ? "" : "s"} on their bands`}
                </TimelineStep>
              )}
              <TimelineStep n={summary.refundAll ? 3 : 4} done={false} active={running && run.progress.step?.kind === "close"}>
                Close the event, get your storage fee back
              </TimelineStep>
            </ol>
            {run.kind === "error" ? (
              <div role="alert" className="mt-3 rounded-[16px] bg-white/8 p-3 text-[14px]">
                <div className="font-[650]">{run.error.title}</div>
                <div className="mt-0.5 text-[#B9B8D6]">{run.error.action} Settling again picks up where it stopped.</div>
              </div>
            ) : null}
            <Button
              variant="money"
              block
              className="mt-3.5"
              disabled={plan.kind !== "run" || running}
              pending={running}
              pendingLabel={running ? progressLabel(run.progress) : undefined}
              onClick={() => void settle()}
            >
              {run.kind === "error" ? "Try again" : "Settle everyone"}
            </Button>
            {plan.kind === "blocked" ? (
              <p className="m-0 mt-2.5 text-center text-[13.5px] text-[#B9B8D6]">You can settle after check-in closes at {fmtTime(close)}.</p>
            ) : running ? (
              <p className="m-0 mt-2.5 text-center text-[13.5px] text-[#B9B8D6]" aria-live="polite">
                Step {Math.min(run.progress.done + 1, run.progress.total)} of {run.progress.total}. Keep this page open.
              </p>
            ) : null}
          </section>
          </div>
        </>
      )}
      <FloatingNav />
    </div>
  );
}

function progressLabel(p: SettleProgress): string {
  const s: Step | null = p.step;
  if (!s) return "Finishing…";
  if (s.kind === "finalize") return "Locking totals…";
  if (s.kind === "claim") return "Paying people…";
  if (s.kind === "noShow") return "Marking no-shows…";
  return "Closing the event…";
}

function SplitBar({ back, bonus, fee }: { back: bigint; bonus: bigint; fee: bigint }) {
  const n = (v: bigint) => Number(v) / 1e6;
  return (
    <div
      role="img"
      aria-label={`${formatUsdc(back)} USDC back to attendees, ${formatUsdc(bonus)} USDC bonus, ${formatUsdc(fee)} USDC ShowUp fee`}
      className="mt-3.5 flex h-3.5 gap-[3px] overflow-hidden rounded-[7px]"
    >
      {back > 0n || (bonus === 0n && fee === 0n) ? <div className="bg-white" style={{ flex: n(back) || 1 }} /> : null}
      {bonus > 0n ? <div className="bg-signal" style={{ flex: n(bonus) }} /> : null}
      {fee > 0n ? <div className="min-w-1.5 bg-money" style={{ flex: n(fee) }} /> : null}
    </div>
  );
}

function SplitRow({ dot, ring, label, amount }: { dot: string; ring?: boolean; label: string; amount: bigint }) {
  return (
    <div className="flex items-center justify-between gap-2.5">
      <span className="flex items-center gap-[9px]">
        <span aria-hidden="true" className="size-2.5 flex-none rounded-full" style={{ background: dot, boxShadow: ring ? "0 0 0 1.5px #8A80FF" : undefined }} />
        {label}
      </span>
      <span className="font-[750] tabular-nums">{formatUsdc(amount)}</span>
    </div>
  );
}

function TimelineStep({ n, done, active, line, children }: { n: number; done: boolean; active?: boolean; line?: "solid" | "dashed"; children: React.ReactNode }) {
  return (
    <li className="relative flex min-h-[42px] items-center gap-3 text-[14.5px] leading-[1.3]">
      <span
        aria-hidden="true"
        className={`relative z-[1] flex size-[26px] flex-none items-center justify-center rounded-full text-[12px] font-extrabold ${done ? "bg-signal" : "bg-ink"} ${active ? "animate-pulse" : ""}`}
        style={done ? undefined : { boxShadow: `inset 0 0 0 2px ${active ? "#FFD60A" : "rgba(255,255,255,0.85)"}` }}
      >
        {done ? (
          <span key="done" className="flex animate-pop">
            <Icon name="check" size={13} />
          </span>
        ) : (
          n
        )}
      </span>
      <span>
        {children}
        <span className="sr-only">{done ? " (done)" : active ? " (in progress)" : ""}</span>
      </span>
      {line ? (
        <span
          aria-hidden="true"
          className="absolute left-3 top-7 h-3.5 w-0.5"
          style={{ background: line === "solid" ? "#3A2BFF" : "repeating-linear-gradient(180deg, rgba(255,255,255,0.35) 0 3px, transparent 3px 6px)" }}
        />
      ) : null}
    </li>
  );
}

function Settled({ pda }: { pda: string }) {
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] px-4 pb-32 pt-10">
      <EmptyState
        line="Everyone's settled. Deposits and bonuses are in people's wallets, and the event's storage fee is back in yours."
        action={<ButtonLink href="/host" size="md">Back to your events</ButtonLink>}
      />
      <p className="mt-3 text-center text-[13px] text-quiet">
        Event <span className="font-mono">{pda.slice(0, 4)}…{pda.slice(-4)}</span> is closed on chain.
      </p>
      <FloatingNav />
    </div>
  );
}

function NotFound() {
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] px-4 pb-32 pt-10">
      <EmptyState line="This event isn't on chain. It may have been settled and closed." action={<ButtonLink href="/host" size="md">Your events</ButtonLink>} />
      <FloatingNav />
    </div>
  );
}

/** web-host.png header: poster thumb, title, when and where, Copy invite link, Door scanner. */
function WebHeader({ event, pda, subtitle, showDoor }: { event: EventView; pda: string; subtitle: string; showDoor: boolean }) {
  const [copied, setCopied] = useState(false);
  const start = event.chain.startTs.toNumber();
  const place = event.details?.place;
  return (
    <div className="hidden flex-wrap items-center justify-between gap-4 pt-4 web:flex">
      <div className="flex min-w-0 items-center gap-5">
        <PosterThumb color={posterOf(event)} day={dayOfMonth(start)} photoUrl={event.details?.banner_url} size={84} />
        <div className="min-w-0">
          <h1 className="type-display m-0 truncate text-[44px] leading-[1.05] tracking-[-0.8px]">{titleOf(event)}</h1>
          <p className="m-0 mt-1 text-[15px] text-quiet">
            {fmtDay(start)}
            {place ? `, ${place}` : ""}. {subtitle}.
          </p>
        </div>
      </div>
      <div className="flex gap-2.5">
        <Button
          size="md"
          variant="light"
          icon={<Icon name={copied ? "check" : "link"} size={18} />}
          onClick={async () => {
            await navigator.clipboard.writeText(`${window.location.origin}/e/${pda}`);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
          }}
        >
          {copied ? "Link copied" : "Copy invite link"}
        </Button>
        {showDoor ? (
          <ButtonLink href={`/host/${pda}/door`} size="md" icon={<Icon name="scan" size={18} />}>
            Door scanner
          </ButtonLink>
        ) : null}
      </div>
    </div>
  );
}

function StatTiles({
  came,
  total,
  summary,
  feeBps,
  settled,
}: {
  came: number;
  total: number;
  summary: ReturnType<typeof settleSummary>;
  feeBps: number;
  settled: boolean;
}) {
  const left = summary.bonus + summary.fee;
  const tiles = [
    {
      big: `${came} of ${total}`,
      small: settled ? "came and checked in" : "checked in so far",
      bar: total ? came / total : 0,
    },
    { big: formatUsdc(left), small: `USDC left by ${summary.noShows} no-show${summary.noShows === 1 ? "" : "s"}${settled ? "" : " (so far)"}` },
    { big: formatUsdc(summary.bonus), small: `USDC shared by the ${came} who came`, accent: true },
    { big: formatUsdc(summary.fee), small: `USDC ShowUp fee, ${feeBps / 100}% of no-shows` },
  ];
  return (
    <ul className="m-0 mt-7 hidden list-none grid-cols-2 gap-4 p-0 web:grid wide:grid-cols-4">
      {tiles.map((t) => (
        <li key={t.small} className="rounded-[24px] bg-white px-[22px] py-5">
          <div className={`type-display money text-[32px] leading-none ${t.accent ? "text-signal" : ""}`}>{t.big}</div>
          <div className="mt-2 text-[14.5px] leading-snug text-quiet">{t.small}</div>
          {t.bar !== undefined ? (
            <div aria-hidden="true" className="mt-3 flex h-2 gap-[3px] overflow-hidden rounded">
              {t.bar > 0 ? <div className="bg-signal" style={{ width: `${Math.round(t.bar * 100)}%` }} /> : null}
              {t.bar < 1 ? <div className="flex-1 bg-outline" /> : null}
            </div>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

type Filter = "all" | "came" | "noshow";

/** web-host.png attendees table with All / Came / No-shows and a search box. */
function Attendees({ people, getsBack, settled }: { people: Person[]; getsBack: (p: Person) => bigint | null; settled: boolean }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [q, setQ] = useState("");
  const cameCount = people.filter((p) => p.status === "attended").length;
  const query = q.trim().toLowerCase();
  const rows = people.filter(
    (p) =>
      (filter === "all" || (filter === "came" ? p.status === "attended" : p.status === "registered")) &&
      (!query || (p.name ?? "").toLowerCase().includes(query) || p.attendee.toLowerCase().startsWith(query)),
  );
  const tabs: [Filter, string][] = [
    ["all", `All ${people.length}`],
    ["came", `Came ${cameCount}`],
    ["noshow", `${settled ? "No-shows" : "Not in yet"} ${people.length - cameCount}`],
  ];
  return (
    <section aria-labelledby="attendees-title" className="hidden rounded-[28px] bg-white pb-5 pt-6 web:block">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6">
        <h2 id="attendees-title" className="m-0 text-[21px] font-extrabold" style={{ fontStretch: "112%" }}>
          Attendees
        </h2>
        <div role="group" aria-label="Filter attendees" className="flex gap-2">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              onClick={() => startTransition(() => setFilter(id))}
              className={`relative h-9 rounded-[18px] px-3.5 text-[14px] ${filter === id ? "font-[650] text-white" : "bg-ground font-semibold text-ink"}`}
            >
              {filter === id ? <PillBg name="attendee-filter" className="rounded-[18px] bg-ink" /> : null}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
      </div>
      <label className="mx-6 mt-4 block">
        <span className="sr-only">Search by name or wallet</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search by name or wallet"
          className="h-[46px] w-full rounded-[14px] px-4 text-[15px] shadow-[inset_0_0_0_1.5px_var(--color-line)] outline-none placeholder:text-quiet focus:shadow-[inset_0_0_0_2px_var(--color-ink)]"
        />
      </label>
      {people.length === 0 ? (
        <p className="m-0 px-6 pt-6 text-[15px] text-quiet">Nobody has RSVP&apos;d yet. Share the invite link.</p>
      ) : (
        <table className="mt-3 w-full border-collapse text-[15px]">
          <thead>
            <tr className="text-left text-[13.5px] text-quiet">
              <th className="py-2 pl-6 font-medium">Person</th>
              <th className="py-2 font-medium">Band</th>
              <th className="py-2 pr-6 text-right font-medium">Deposit</th>
              <th className="py-2 font-medium">Check-in</th>
              <th className="py-2 pr-6 text-right font-medium">Gets back</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const back = getsBack(p);
              return (
                <tr key={p.attendee} className="border-t border-line">
                  <td className="py-3 pl-6">
                    <span className="flex items-center gap-3">
                      <Avatar name={p.name ?? p.attendee.slice(0, 2)} seed={p.attendee} size={36} />
                      <span className="truncate font-[650]">{nameOf(p)}</span>
                    </span>
                  </td>
                  <td className="py-3">
                    <BandChip tier={p.tier} size="sm" dot={false} />
                  </td>
                  <td className="py-3 pr-6 text-right tabular-nums">{formatUsdc(p.deposit)}</td>
                  <td className="py-3">
                    {p.status === "attended" ? (
                      <span className="flex items-center gap-2">
                        <span aria-hidden="true" className="size-2 rounded-full bg-signal" />
                        In at {fmtTime(p.checkedInAt)}
                      </span>
                    ) : settled ? (
                      <span className="flex items-center gap-2 font-[650] text-danger">
                        <span aria-hidden="true" className="size-2 rounded-full bg-danger" />
                        No-show
                      </span>
                    ) : (
                      <span className="text-quiet">Not in yet</span>
                    )}
                  </td>
                  <td className={`py-3 pr-6 text-right tabular-nums ${back && back > 0n ? "font-[750]" : "text-quiet"}`}>{back === null ? "–" : formatUsdc(back)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {people.length ? (
        <p className="m-0 mt-3 px-6 text-[14px] text-quiet">
          Showing {rows.length} of {people.length}. Amounts in USDC.
        </p>
      ) : null}
    </section>
  );
}
