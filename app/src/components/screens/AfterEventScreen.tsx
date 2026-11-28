"use client";
// after-event.png: what happened to your deposit. Reads the indexed result (it survives
// close_event); while your Registration is still on chain and you're owed money, offers
// "Get your payout" (claim is permissionless, so you never depend on the host settling).
import { BACK, TAB } from "@/components/motion/PageTransition";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Wristband } from "@/components/ui/Band";
import { Card, EmptyState, ErrorNote, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Stamp } from "@/components/ui/Stamp";
import { isUpgrade, noShowSplit, tierChange, type Outcome, type Summary } from "@/lib/data/after";
import { explorerUrl } from "@/lib/env";
import { fmtDay, fmtDayShort, nowSec } from "@/lib/format";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc, payout, splitForfeit, TIER_LABEL, TIER_PCT, tierDeposit } from "@/lib/money";
import { claimPayout } from "@/lib/rsvp/ticketActions";
import { fetchEvent, fetchHostProfile, fetchRegistration, regStatusOf, statusOf, type EventAccount, type RegistrationAccount } from "@/lib/solana/accounts";
import { explainError, type Explained } from "@/lib/solana/errors";
import { TxError } from "@/lib/solana/tx";
import { getSupabase } from "@/lib/supabase/browser";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Result = { outcome: Outcome; deposit: bigint; payout: bigint; txSig: string; at: number | null };
type Loaded = {
  title: string;
  endedAt: number | null;
  result: Result | null;
  summary: Summary | null;
  chain: EventAccount | null;
  reg: RegistrationAccount | null;
  /** Whether this event counted toward bands (verified host, deposit at the minimum). */
  counted: boolean;
};

async function load(pda: PublicKey, wallet: PublicKey): Promise<Loaded> {
  const sb = getSupabase();
  const key = pda.toBase58();
  const [chain, reg, details, res, sum] = await Promise.all([
    fetchEvent(pda).catch(() => null),
    fetchRegistration(pda, wallet).catch(() => null),
    sb ? sb.from("events").select("title,ends_at,host").eq("event_pda", key).maybeSingle() : Promise.resolve({ data: null }),
    sb ? sb.from("results").select("outcome,deposit,payout,tx_sig,block_time").eq("event_pda", key).eq("attendee", wallet.toBase58()).maybeSingle() : Promise.resolve({ data: null }),
    sb ? sb.from("event_summaries").select("fee,distributable,attended_count,registered_count,host").eq("event_pda", key).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const d = details.data as { title: string; ends_at: string; host: string } | null;
  const r = res.data as { outcome: Outcome; deposit: number; payout: number; tx_sig: string; block_time: string | null } | null;
  const s = sum.data as { fee: number; distributable: number; attended_count: number; registered_count: number; host: string } | null;

  let counted = chain?.reputationEligible ?? false;
  if (!chain) {
    // Closed on chain: approximate with the host's verification today.
    const host = d?.host ?? s?.host;
    counted = host ? Boolean((await fetchHostProfile(new PublicKey(host)).catch(() => null))?.verified) : false;
  }
  return {
    title: d?.title ?? "An event",
    endedAt: d ? Math.floor(new Date(d.ends_at).getTime() / 1000) : chain ? chain.checkinCloseTs.toNumber() : null,
    result: r
      ? { outcome: r.outcome, deposit: BigInt(r.deposit), payout: BigInt(r.payout), txSig: r.tx_sig, at: r.block_time ? Math.floor(new Date(r.block_time).getTime() / 1000) : null }
      : null,
    summary: s
      ? { fee: BigInt(s.fee), distributable: BigInt(s.distributable), attendedCount: s.attended_count, registeredCount: s.registered_count }
      : chain && statusOf(chain) === "finalized"
        ? { fee: BigInt(chain.feeTaken.toString()), distributable: BigInt(chain.distributable.toString()), attendedCount: chain.attendedCount, registeredCount: chain.registeredCount }
        : null,
    chain,
    reg,
    counted,
  };
}

/** What a still-open Registration is owed, and whether the attendee can claim it now. */
function pending(chain: EventAccount, reg: RegistrationAccount, now: number) {
  const status = statusOf(chain);
  const deposit = BigInt(reg.deposit.toString());
  const attended = regStatusOf(reg) === "attended";
  const checkinClosed = now > chain.checkinCloseTs.toNumber();
  if (status === "open" && !checkinClosed) return { kind: "not_over" as const };
  const refundAll = status === "cancelled" || chain.attendedCount === 0;
  if (refundAll) return { kind: "claim" as const, amount: deposit, finalize: status === "open", refund: true };
  if (!attended) return { kind: "no_show" as const, deposit };
  const attendedDeposits = BigInt(chain.attendedDeposits.toString());
  const distributable =
    status === "finalized" ? BigInt(chain.distributable.toString()) : splitForfeit(BigInt(chain.totalDeposits.toString()), attendedDeposits, chain.feeBps).distributable;
  return { kind: "claim" as const, amount: payout(deposit, distributable, attendedDeposits), finalize: status === "open", refund: false };
}

function useCountUp(target: bigint, ms = 900): bigint {
  const [value, setValue] = useState<bigint>(0n);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || target <= 0n) {
      const id = requestAnimationFrame(() => setValue(target));
      return () => cancelAnimationFrame(id);
    }
    let raf = 0;
    const start = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      const eased = 1 - (1 - k) ** 3;
      setValue((target * BigInt(Math.round(eased * 1000))) / 1000n);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, ms]);
  return value;
}

export function AfterEventSkeleton() {
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] px-5 pt-5" role="status" aria-busy="true" aria-label="Loading your result">
      <Skeleton className="h-10 w-1/2" />
      <Skeleton className="mt-8 h-28" />
      <Skeleton className="mt-6 h-32 rounded-[24px]" />
    </div>
  );
}

export function AfterEventScreen({ pda: pdaText }: { pda: string }) {
  const wallet = useWallet();
  const { connection } = useConnection();
  const { me, refresh: refreshMe } = useMe();
  const flow = useConnectFlow();
  const pda = useMemo(() => {
    try {
      return new PublicKey(pdaText);
    } catch {
      return null;
    }
  }, [pdaText]);
  const [data, setData] = useState<{ wallet: string; loaded: Loaded } | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [claiming, setClaiming] = useState(false);
  const [claimError, setClaimError] = useState<Explained | null>(null);

  const reload = useCallback(async () => {
    if (!pda || !wallet.publicKey) return;
    const w = wallet.publicKey;
    try {
      let loaded = await load(pda, w);
      // Settled but not indexed yet (e.g. the host's tab closed mid-way): index, then reload.
      if (!loaded.result && !loaded.reg && (!loaded.chain || statusOf(loaded.chain) !== "open")) {
        await fetch(`/api/index/${pda.toBase58()}`, { method: "POST" }).catch(() => null);
        loaded = await load(pda, w);
      }
      setData({ wallet: w.toBase58(), loaded });
      setError(null);
    } catch (e) {
      setError(e);
    }
  }, [pda, wallet.publicKey]);

  useEffect(() => {
    let cancelled = false;
    if (!pda || !wallet.publicKey) return;
    const w = wallet.publicKey;
    (async () => {
      let loaded = await load(pda, w);
      if (!loaded.result && !loaded.reg && (!loaded.chain || statusOf(loaded.chain) !== "open")) {
        await fetch(`/api/index/${pda.toBase58()}`, { method: "POST" }).catch(() => null);
        loaded = await load(pda, w);
      }
      return loaded;
    })().then(
      (loaded) => !cancelled && setData({ wallet: w.toBase58(), loaded }),
      (e) => !cancelled && setError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [pda, wallet.publicKey]);

  const mine = data && data.wallet === wallet.publicKey?.toBase58() ? data.loaded : null;

  async function claim(finalize: boolean) {
    if (!pda || !mine?.chain || !wallet.publicKey || !wallet.sendTransaction) return;
    setClaiming(true);
    setClaimError(null);
    try {
      await claimPayout({
        wallet: { publicKey: wallet.publicKey, sendTransaction: wallet.sendTransaction },
        connection,
        event: pda,
        host: mine.chain.host,
        mint: mine.chain.mint,
        finalize,
      });
      await fetch(`/api/index/${pda.toBase58()}`, { method: "POST" }).catch(() => null);
      await reload();
      refreshMe();
    } catch (e) {
      setClaimError(e instanceof TxError ? e.explained : explainError(e));
    } finally {
      setClaiming(false);
    }
  }

  const header = (title: string, endedAt: number | null) => (
    <div className="flex items-center gap-1 px-2 pt-3">
      <Link transitionTypes={BACK} href="/tickets" aria-label="Back to your tickets" className="flex size-11 items-center justify-center text-ink">
        <Icon name="back" size={22} />
      </Link>
      <div className="min-w-0">
        <div className="truncate text-[16px] font-[750]">{title}</div>
        {endedAt ? <div className="text-[13px] text-quiet">Ended {fmtDay(endedAt)}</div> : null}
      </div>
    </div>
  );

  if (!pda) {
    return (
      <Shell>
        <EmptyState line="That isn't an event link." action={<ButtonLink href="/tickets" size="md">Your tickets</ButtonLink>} />
      </Shell>
    );
  }
  if (!wallet.publicKey) {
    return (
      <Shell>
        <EmptyState line="Connect your wallet to see how this event went for you." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
      </Shell>
    );
  }
  if (error) {
    return (
      <Shell>
        <ErrorNote {...explainError(error)} onRetry={() => void reload()} />
      </Shell>
    );
  }
  if (!mine) return <AfterEventSkeleton />;

  const { title, endedAt, result, summary, chain, reg, counted } = mine;

  // Still on chain and owed something (or not over yet).
  if (!result && chain && reg) {
    const p = pending(chain, reg, nowSec());
    if (p.kind === "not_over") {
      return (
        <main className="mx-auto min-h-dvh web:max-w-[430px] pb-10">
          {header(title, null)}
          <div className="mx-4 mt-6">
            <EmptyState line="This event hasn't ended yet." action={<ButtonLink href={`/tickets/${pdaText}`} size="md">Show ticket</ButtonLink>} />
          </div>
        </main>
      );
    }
    if (p.kind === "claim") {
      return (
        <main className="mx-auto min-h-dvh web:max-w-[430px] pb-10">
          {header(title, endedAt)}
          <div className="px-5 pt-6">
            <h1 className="m-0 text-[40px] font-extrabold leading-[0.95] tracking-[-0.6px]" style={{ fontStretch: "125%" }}>
              {p.refund ? "You get it all back." : "You showed up."}
            </h1>
            <p className="m-0 mt-4 text-[17px] leading-[1.45]">
              {formatUsdc(p.amount)} USDC is waiting for you in the event&apos;s vault.{" "}
              {p.finalize ? "The host hasn't settled yet, but you don't need them: you can collect it yourself." : "Collect it now."}
            </p>
            {claimError ? (
              <p role="alert" className="m-0 mt-3 text-[14px] text-danger">
                <span className="font-[650]">{claimError.title}</span> {claimError.action}
              </p>
            ) : null}
            <Button block variant="money" className="mt-6" pending={claiming} onClick={() => void claim(p.finalize)}>
              Get your payout
            </Button>
          </div>
        </main>
      );
    }
    // Not yet marked as a no-show: show the outcome from chain data.
    return <ResultView title={title} endedAt={endedAt} header={header} outcome="no_show" deposit={p.deposit} paid={0n} txSig={null} summary={summary} change={null} />;
  }

  if (!result) {
    return (
      <main className="mx-auto min-h-dvh web:max-w-[430px] pb-10">
        {header(title, endedAt)}
        <div className="mx-4 mt-6">
          <EmptyState
            line="There's no result for this wallet here. If you RSVP'd with another wallet, connect that one."
            action={<Button size="md" variant="secondary" onClick={() => void reload()}>Check again</Button>}
          />
        </div>
      </main>
    );
  }

  const change = tierChange(me?.record ?? null, result.outcome, counted);
  return (
    <ResultView
      title={title}
      endedAt={endedAt}
      header={header}
      outcome={result.outcome}
      deposit={result.deposit}
      paid={result.payout}
      txSig={result.txSig}
      summary={summary}
      change={change}
    />
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <main className="mx-auto min-h-dvh web:max-w-[430px] px-4 pt-10">{children}</main>;
}

function ResultView({
  title,
  endedAt,
  header,
  outcome,
  deposit,
  paid,
  txSig,
  summary,
  change,
}: {
  title: string;
  endedAt: number | null;
  header: (title: string, endedAt: number | null) => React.ReactNode;
  outcome: Outcome;
  deposit: bigint;
  paid: bigint;
  txSig: string | null;
  summary: Summary | null;
  change: ReturnType<typeof tierChange>;
}) {
  const bonus = outcome === "attended" ? paid - deposit : outcome === "no_show" ? deposit : 0n;
  const shown = useCountUp(bonus);
  const split = summary ? noShowSplit(summary) : null;
  const headline = outcome === "attended" ? "You showed up." : outcome === "no_show" ? "You didn't make it." : "You got it all back.";
  const tone = outcome === "no_show" ? "text-danger" : "text-signal";

  return (
    <main className="mx-auto flex min-h-dvh web:max-w-[430px] flex-col pb-8">
      {header(title, endedAt)}
      <div className="relative px-5 pt-6">
        {outcome !== "refund" ? (
          <div className="absolute right-5 top-4">
            <Stamp kind={outcome === "attended" ? "came" : "notIn"} sub={endedAt ? fmtDayShort(endedAt) : undefined} size={104} rotate={-14} />
          </div>
        ) : null}
        <h1 className="m-0 max-w-[230px] text-[40px] font-extrabold leading-[0.95] tracking-[-0.6px]" style={{ fontStretch: "125%" }}>
          {headline}
        </h1>
        {outcome !== "refund" ? (
          <div className={`mt-4 flex items-baseline gap-3 ${tone}`} aria-label={`${outcome === "no_show" ? "minus" : "plus"} ${formatUsdc(bonus)} USDC`}>
            <span className="text-[64px] font-extrabold leading-none tabular-nums tracking-[-1px]" style={{ fontStretch: "125%" }} aria-hidden="true">
              {outcome === "no_show" ? "−" : "+"}
              {formatUsdc(shown)}
            </span>
            <span className="text-[26px] font-extrabold" style={{ fontStretch: "125%" }} aria-hidden="true">
              USDC
            </span>
          </div>
        ) : null}
        <p className="m-0 mt-4 text-[17px] leading-[1.45]">
          {outcome === "attended"
            ? bonus > 0n
              ? `${formatUsdc(paid)} USDC is back in your wallet: your ${formatUsdc(deposit)}, plus your share of the no-shows' deposits.`
              : `Everyone came, so there was no bonus. Your ${formatUsdc(deposit)} USDC is back in your wallet.`
            : outcome === "no_show"
              ? `Your ${formatUsdc(deposit)} USDC deposit was shared with the ${split?.came ?? ""} ${split?.came === 1 ? "person" : "people"} who came.`.replace("  ", " ")
              : `Your ${formatUsdc(paid)} USDC deposit is back in your wallet. The event was cancelled or nobody came, so everyone got a full refund.`}
        </p>
        {txSig ? (
          <a href={explorerUrl("tx", txSig)} target="_blank" rel="noreferrer" className="mt-2 inline-block text-[15px] font-[650] text-signal underline">
            View the transaction
          </a>
        ) : null}
      </div>

      {split && split.noShows > 0 && outcome !== "refund" ? (
        <Card className="mx-4 mt-6 p-5">
          <h2 className="m-0 text-[16px] font-[750]">Where the no-show money went</h2>
          <p className="m-0 mt-1 text-[14px] text-quiet">
            {split.noShows} of {summary!.registeredCount} {summary!.registeredCount === 1 ? "person" : "people"} didn&apos;t come and left {formatUsdc(split.forfeited)} USDC.
          </p>
          <div
            role="img"
            aria-label={`${formatUsdc(split.toAttendees)} USDC to the people who came, ${formatUsdc(split.toShowUp)} USDC to ShowUp`}
            className="mt-3.5 flex h-4 gap-[3px] overflow-hidden rounded-lg"
          >
            <div className="bg-signal" style={{ flex: Number(split.toAttendees) || 1 }} />
            {split.toShowUp > 0n ? <div className="min-w-8 bg-ink" style={{ flex: Number(split.toShowUp) }} /> : null}
          </div>
          <div className="mt-2.5 flex justify-between gap-3 text-[14px] text-quiet">
            <span>
              <b className="font-[750] text-ink">{formatUsdc(split.toAttendees)}</b> to the {split.came} who came
            </span>
            <span>
              <b className="font-[750] text-ink">{formatUsdc(split.toShowUp)}</b> ShowUp
            </span>
          </div>
        </Card>
      ) : null}

      {change ? (
        <section className="mx-4 mt-5 overflow-hidden rounded-[28px] bg-ink pb-5 text-white">
          <Wristband tier={change.after} height={62} rotate={-2} className="-mx-1 mt-4" />
          <div className="px-5 pt-4">
            <h2 className="m-0 text-[19px] font-[750]">
              {isUpgrade(change) ? `You're now ${TIER_LABEL[change.after]}` : `Your band is now ${TIER_LABEL[change.after]}`}
            </h2>
            <p className="m-0 mt-1.5 text-[15px] leading-[1.45] text-[#D6D5EA]">
              Next time you lock {String(TIER_PCT[change.after])}%: {formatUsdc(tierDeposit(5_000_000n, change.after))} USDC where others lock 5.00.
            </p>
          </div>
        </section>
      ) : null}

      <div className="mt-auto px-4 pt-8">
        <ButtonLink href="/" block>
          Find your next event
        </ButtonLink>
        <Link transitionTypes={TAB} href="/profile" className="mt-4 block text-center text-[16px] font-[650] text-signal no-underline">
          See your wristband
        </Link>
      </div>
    </main>
  );
}
