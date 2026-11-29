"use client";
// event.png / event-photo.png: banner (poster or photo), date and place, deposit card with
// tier and three outcomes, RSVP button. Opens Confirm RSVP or Not enough USDC.
import { Rolling } from "@/components/motion/Rolling";
import { BACK } from "@/components/motion/PageTransition";
import { PosterMorph } from "@/components/motion/PosterMorph";
import { useEdgeColors } from "@/lib/hooks/useEdgeColors";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ConfirmRsvpSheet } from "@/components/rsvp/ConfirmRsvpSheet";
import { NotEnoughSheet } from "@/components/rsvp/NotEnoughSheet";
import { BandChip } from "@/components/ui/Band";
import { EmptyState, ErrorNote, GoingDots, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Banner, POSTER } from "@/components/ui/Poster";
import { cachedEvent, loadEvent, posterOf, titleOf, type EventView } from "@/lib/data/events";
import { dayOfMonth, fmtDay, fmtDayShort, fmtDayTime, fmtRange, fmtTime, nowSec } from "@/lib/format";
import { useEventAccount } from "@/lib/hooks/useEventAccount";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc, projectedBonus, tierDeposit } from "@/lib/money";
import { rsvp } from "@/lib/rsvp/register";
import { depositExplanation, REGISTRATION_SPACE, rsvpLamportsNeeded, rsvpShortfall, USER_PROFILE_SPACE } from "@/lib/rsvp/rsvp";
import { fetchRegistration, regStatusOf, statusOf } from "@/lib/solana/accounts";
import { explainError, type Explained } from "@/lib/solana/errors";
import { TxError } from "@/lib/solana/tx";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Sheet = "none" | "confirm" | "short";
type MyReg = "none" | "registered" | "attended";

export function EventSkeleton() {
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px]" role="status" aria-busy="true" aria-label="Loading event">
      <Skeleton className="h-[330px] rounded-none" />
      <div className="relative -mt-[26px] rounded-t-[28px] bg-ground px-4 pt-[22px]">
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="mt-[18px] h-[300px] rounded-[24px]" />
      </div>
    </div>
  );
}

export function EventScreen({ pda: pdaText }: { pda: string }) {
  const { publicKey, signMessage, sendTransaction } = useWallet();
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

  const [event, setEvent] = useState<EventView | null | undefined>(() => cachedEvent(pdaText));
  // Phones: the banner is the top edge.
  useEdgeColors({ phone: event ? (event.details?.banner_url ? "#0F0E2A" : POSTER[posterOf(event)].bg) : "#EEF0F5", web: "#EEF0F5" });
  const live = useEventAccount(pda);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [myReg, setMyReg] = useState<MyReg>("none");
  const [rent, setRent] = useState<{ registration: bigint; profile: bigint } | null>(null);
  const [sheet, setSheet] = useState<Sheet>("none");
  const [pending, setPending] = useState(false);
  const [txError, setTxError] = useState<Explained | null>(null);

  const reload = useCallback(async () => {
    if (!pda) return;
    try {
      const [e, reg] = await Promise.all([
        loadEvent(pda),
        publicKey ? fetchRegistration(pda, publicKey).catch(() => null) : Promise.resolve(null),
      ]);
      setEvent(e);
      setMyReg(reg ? regStatusOf(reg) : "none");
      setLoadError(null);
    } catch (e) {
      setLoadError(e);
    }
  }, [pda, publicKey]);

  useEffect(() => {
    let cancelled = false;
    if (!pda) return;
    Promise.all([
      loadEvent(pda),
      publicKey ? fetchRegistration(pda, publicKey).catch(() => null) : Promise.resolve(null),
      connection.getMinimumBalanceForRentExemption(REGISTRATION_SPACE),
      connection.getMinimumBalanceForRentExemption(USER_PROFILE_SPACE),
    ]).then(
      ([e, reg, r1, r2]) => {
        if (cancelled) return;
        setEvent(e);
        setMyReg(reg ? regStatusOf(reg) : "none");
        setRent({ registration: BigInt(r1), profile: BigInt(r2) });
      },
      (e) => !cancelled && setLoadError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [pda, publicKey, connection]);

  if (!pda) {
    return <NotFound />;
  }
  if (loadError) {
    return (
      <div className="mx-auto web:max-w-[430px] p-4">
        <ErrorNote {...explainError(loadError)} onRetry={() => void reload()} />
      </div>
    );
  }
  if (event === undefined) return <EventSkeleton />;
  if (event === null) return <NotFound />;

  const c = live.account ?? event.chain; // live pot over websocket
  const title = titleOf(event);
  const color = posterOf(event);
  const photo = event.details?.banner_url ?? null;
  const start = c.startTs.toNumber();
  const close = c.checkinCloseTs.toNumber();
  const cancelDeadline = c.cancelDeadline.toNumber();
  const base = BigInt(c.baseDeposit.toString());
  const tier = me?.tier ?? "new";
  const deposit = tierDeposit(base, tier);
  const spotsLeft = c.capacity - c.registeredCount;
  const status = statusOf(c);
  const isHost = Boolean(publicKey && c.host.equals(publicKey));
  const started = nowSec() >= start;

  const lamportsNeeded = rent ? rsvpLamportsNeeded(rent, Boolean(me?.record)) : 0n;
  const shortfall = me
    ? rsvpShortfall({ usdc: me.usdc, lamports: me.lamports, deposit, lamportsNeeded })
    : { usdcShort: 0n, solShort: 0n };

  function startRsvp() {
    setTxError(null);
    if (!me) return;
    setSheet(shortfall.usdcShort > 0n || shortfall.solShort > 0n ? "short" : "confirm");
  }

  async function confirm() {
    if (!publicKey || !pda) return;
    setPending(true);
    setTxError(null);
    try {
      await rsvp({ wallet: { publicKey, sendTransaction, signMessage }, connection, eventPda: pda });
      setSheet("none");
      await Promise.all([reload(), refreshMe()]);
    } catch (e) {
      setTxError(e instanceof TxError ? e.explained : explainError(e));
    } finally {
      setPending(false);
    }
  }

  /** Re-read balances; once nothing is missing, the short sheet hands over to Confirm. */
  async function afterFunding() {
    await refreshMe();
  }

  // When balances change while the short sheet is open and nothing is missing any more,
  // move on to Confirm.
  const nowEnough = sheet === "short" && me && shortfall.usdcShort === 0n && shortfall.solShort === 0n;

  return (
    <div className="mx-auto min-h-dvh pb-44 web:max-w-[1200px] web:px-8 web:pb-20">
      <Link transitionTypes={BACK} href="/" className="hidden h-11 items-center gap-2 text-[15px] font-[650] text-ink no-underline web:mt-1 web:mb-3 web:inline-flex">
        <Icon name="back" size={18} />
        All events
      </Link>
      <div className="wide:grid wide:grid-cols-[minmax(0,1fr)_420px] wide:items-start wide:gap-x-10">
      <PosterMorph pda={pdaText}>
      <Banner
        color={color}
        day={dayOfMonth(start)}
        photoUrl={photo}
        focusY={event.details?.banner_focus_y}
        numeralSize={330}
        numeralTop={6}
        stripeText={["ShowUp", title]}
        stripeTop="70px"
        stripeRotate={-6}
        stripeHeight={32}
        className="h-[330px] wide:col-start-1 web:h-[400px] web:rounded-[28px]"
      >
        <div className="absolute bottom-10 left-9 hidden text-[15px] font-semibold web:block">{fmtDayTime(start)}</div>
        <div className="absolute inset-x-3 top-2.5 flex justify-between web:hidden">
          <Link transitionTypes={BACK} href="/" aria-label="Back to events" className="flex h-11 w-11 items-center justify-center rounded-full bg-[rgba(15,14,42,0.28)] text-white">
            <Icon name="back" />
          </Link>
          <ShareButton title={title} />
        </div>
        <div className="absolute inset-x-5 top-[124px] web:hidden">
          <div className="flex items-center gap-1.5 text-[14px] font-semibold">
            {event.hostName ?? "A ShowUp host"}
            {event.hostVerified ? (
              <span className="flex h-[18px] w-[18px] items-center justify-center rounded-full bg-white text-signal" aria-label="Verified host" role="img">
                <Icon name="check" size={12} strokeWidth={3.2} />
              </span>
            ) : null}
          </div>
          <h1 className="type-display m-0 mt-2 max-w-[86%] text-[50px] leading-[0.94] tracking-[-1.2px]">{title}</h1>
          <div className="mt-3.5 flex items-center gap-2.5 text-[14px] font-semibold">
            <GoingDots ring={photo ? "#0F0E2A" : POSTER[color].bg} />
            <Rolling value={c.registeredCount} /> going, <Rolling value={formatUsdc(BigInt(c.totalDeposits.toString()))} /> USDC locked
          </div>
        </div>
      </Banner>
      </PosterMorph>

      <div className="hidden pt-7 wide:col-start-1 web:block">
        <div className="flex items-center gap-1.5 text-[15px] font-[650]">
          {event.hostName ?? "A ShowUp host"}
          {event.hostVerified ? (
            <span className="flex size-[18px] items-center justify-center rounded-full bg-signal text-white" aria-label="Verified host" role="img">
              <Icon name="check" size={12} strokeWidth={3.2} />
            </span>
          ) : null}
        </div>
        <h1 className="type-display m-0 mt-2 text-[64px] leading-[1] tracking-[-1.2px]">{title}</h1>
      </div>

      <div className="relative -mt-[26px] rounded-t-[28px] bg-ground px-4 pt-[22px] web:contents">
        <div className="grid grid-cols-2 gap-3 px-1 wide:col-start-1 web:mt-6 web:px-0">
          <div className="flex gap-2.5 web:rounded-[18px] web:bg-white web:px-5 web:py-4">
            <span className="text-signal">
              <Icon name="calendar" />
            </span>
            <div>
              <div className="text-[15px] font-bold">{fmtDay(start)}</div>
              <div className="mt-0.5 text-[13px] text-quiet">
                {fmtRange(start, close)}
                {event.details?.doors_at ? <span className="hidden web:inline">, doors {fmtTime(Math.floor(new Date(event.details.doors_at).getTime() / 1000))}</span> : null}
              </div>
            </div>
          </div>
          <div className="flex gap-2.5 web:rounded-[18px] web:bg-white web:px-5 web:py-4">
            <span className="text-signal">
              <Icon name="pin" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold">{event.details?.place ?? "Place to be announced"}</div>
              {event.details?.place_detail ? <div className="mt-0.5 truncate text-[13px] text-quiet">{event.details.place_detail}</div> : null}
            </div>
          </div>
        </div>

        <section
          aria-label="Deposit"
          className="mt-[18px] rounded-[24px] bg-white px-[18px] pb-4 pt-[18px] wide:sticky wide:top-6 wide:col-start-2 wide:row-span-6 wide:row-start-1 wide:mt-0 wide:self-start web:mt-6 web:rounded-[28px] web:px-[26px] web:pb-6 web:pt-[26px]"
        >
          <div className="flex items-center justify-between">
            <div className="text-[14px] text-quiet">{me ? "You lock" : "Deposit, depending on your band"}</div>
            {me ? <BandChip tier={tier} size="md" /> : null}
          </div>
          {/* Phones under 400px (Galaxy A-series, 360px) get a smaller figure so "from USDC" fits. */}
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2.5 min-[400px]:gap-x-3">
            <span className="type-display money text-[60px] leading-none min-[400px]:text-[72px]">{formatUsdc(me ? deposit : tierDeposit(base, "trusted"))}</span>
            {!me ? <span className="text-[16px] font-bold text-quiet">from</span> : null}
            <span className="type-display text-[24px] min-[400px]:text-[30px]">USDC</span>
          </div>
          <p className="m-0 mt-2.5 text-[15px] leading-[1.45] text-quiet">
            {me
              ? depositExplanation(tier, base, me.record)
              : `Reliable people lock less. Trusted bands lock ${formatUsdc(tierDeposit(base, "trusted"))}, new wallets ${formatUsdc(base)}. Connect to see yours.`}
          </p>
          <dl className="m-0 mt-3">
            <Outcome dot="bg-signal" label="You come" text={`${me ? formatUsdc(deposit) : "Your deposit"} back + share of no-shows`} />
            <Outcome
              dot="bg-band-trusted shadow-[inset_0_0_0_2px_#17153B]"
              label="You cancel"
              text={`Full refund until ${fmtDayShort(cancelDeadline)}, ${fmtTime(cancelDeadline)}`}
            />
            <Outcome dot="bg-danger" label="No-show" text={`${me ? formatUsdc(deposit) : "Your deposit"} goes to people who came`} last />
          </dl>
          <div className="hidden web:block">
            <div className="mt-4 flex items-center justify-between gap-3 rounded-[16px] bg-ground px-4 py-3">
              <div>
                <div className="type-display money text-[21px] leading-tight">
                  <Rolling value={formatUsdc(BigInt(c.totalDeposits.toString()))} /> USDC
                </div>
                <div className="text-[13px] text-quiet">
                  locked by {c.registeredCount} {c.registeredCount === 1 ? "person" : "people"}
                </div>
              </div>
              <div className="text-right">
                <div className="type-display money text-[21px] leading-tight text-signal">+{formatUsdc(projectedBonus(me ? deposit : tierDeposit(base, "trusted"), c.feeBps))}</div>
                <div className="text-[13px] text-quiet">if 1 in 4 don&apos;t come</div>
              </div>
            </div>
            <div className="mt-[18px]">
              <Action
                me={Boolean(me)}
                connected={Boolean(publicKey)}
                isHost={isHost}
                myReg={myReg}
                status={status}
                started={started}
                full={spotsLeft <= 0}
                deposit={deposit}
                pda={pdaText}
                onConnect={flow.open}
                onRsvp={startRsvp}
              />
            </div>
            <p className="m-0 mt-3 text-center text-[13.5px] text-quiet">ShowUp keeps {c.feeBps / 100}% of no-show deposits. Never yours.</p>
          </div>
        </section>

        {event.details?.description ? (
          <section className="mt-6 px-1 wide:col-start-1 web:mt-10 web:max-w-[620px] web:px-0">
            <h2 className="m-0 text-[18px] font-bold web:text-[22px]">About</h2>
            <p className="m-0 mt-2 whitespace-pre-line text-[15px] leading-[1.6] web:text-[17px]">{event.details.description}</p>
          </section>
        ) : null}
        <section className="hidden wide:col-start-1 web:mt-9 web:block">
          <h2 className="m-0 text-[22px] font-bold">Who&apos;s going</h2>
          <div className="mt-3 flex items-center gap-3 text-[16px]">
            <GoingDots ring="#EEF0F5" size={32} />
            <span>
              <b className="font-[750]">
                <Rolling value={c.registeredCount} /> going
              </b>
              {status === "open" && !started ? <span className="text-quiet">, {Math.max(spotsLeft, 0)} spots left</span> : null}
            </span>
          </div>
        </section>
      </div>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto web:hidden bg-gradient-to-t from-ground via-ground to-transparent px-5 pb-5 pt-6">
        <Action
          me={Boolean(me)}
          connected={Boolean(publicKey)}
          isHost={isHost}
          myReg={myReg}
          status={status}
          started={started}
          full={spotsLeft <= 0}
          deposit={deposit}
          pda={pdaText}
          onConnect={flow.open}
          onRsvp={startRsvp}
        />
        <div className="mt-2.5 text-center text-[14px] text-quiet">
          {status === "open" && !started ? `${Math.max(spotsLeft, 0)} spots left of ${c.capacity}` : " "}
        </div>
      </div>

      {me ? (
        <>
          <ConfirmRsvpSheet
            open={sheet === "confirm" || Boolean(nowEnough)}
            onClose={() => setSheet("none")}
            onConfirm={() => void confirm()}
            pending={pending}
            error={txError}
            title={title}
            start={start}
            cancelDeadline={cancelDeadline}
            base={base}
            deposit={deposit}
            tier={tier}
            feeBps={c.feeBps}
          />
          <NotEnoughSheet
            open={sheet === "short" && !nowEnough}
            onClose={() => setSheet("none")}
            title={title}
            deposit={deposit}
            usdc={me.usdc}
            lamports={me.lamports}
            shortfall={shortfall}
            wallet={me.wallet}
            onFunded={afterFunding}
          />
        </>
      ) : null}
    </div>
  );
}

function Outcome({ dot, label, text, last = false }: { dot: string; label: string; text: string; last?: boolean }) {
  return (
    <div className={`flex items-start gap-3 border-t border-line py-3 text-[15px] ${last ? "pb-1" : ""}`}>
      <span aria-hidden="true" className={`mt-[6px] h-3 w-3 shrink-0 rounded-full ${dot}`} />
      <dt className="w-[100px] shrink-0 font-bold">{label}</dt>
      <dd className="m-0">{text}</dd>
    </div>
  );
}

function Action(p: {
  me: boolean;
  connected: boolean;
  isHost: boolean;
  myReg: MyReg;
  status: "open" | "finalized" | "cancelled";
  started: boolean;
  full: boolean;
  deposit: bigint;
  pda: string;
  onConnect: () => void;
  onRsvp: () => void;
}) {
  if (!p.connected) {
    return (
      <Button block onClick={p.onConnect} icon={<Icon name="wallet" />}>
        Connect wallet to RSVP
      </Button>
    );
  }
  if (p.isHost) {
    return (
      <ButtonLink href={`/host/${p.pda}`} block>
        Open your host dashboard
      </ButtonLink>
    );
  }
  if (p.myReg !== "none") {
    return (
      <ButtonLink href={`/tickets/${p.pda}`} block icon={<Icon name="ticket" />}>
        {p.myReg === "attended" ? "You're in. See your ticket" : "You're going. Show ticket"}
      </ButtonLink>
    );
  }
  if (p.status === "cancelled") {
    return (
      <Button block disabled>
        The host cancelled this event
      </Button>
    );
  }
  if (p.status !== "open" || p.started) {
    return (
      <Button block disabled>
        RSVPs are closed
      </Button>
    );
  }
  if (p.full) {
    return (
      <Button block disabled>
        This event is full
      </Button>
    );
  }
  return (
    <Button block onClick={p.onRsvp} disabled={!p.me}>
      RSVP for {formatUsdc(p.deposit)} USDC
    </Button>
  );
}

function ShareButton({ title }: { title: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      aria-label={copied ? "Link copied" : "Share event"}
      onClick={async () => {
        const url = window.location.href;
        if (navigator.share) {
          await navigator.share({ title, url }).catch(() => undefined);
        } else {
          await navigator.clipboard.writeText(url);
          setCopied(true);
        }
      }}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-[rgba(15,14,42,0.28)] text-white"
    >
      <Icon name={copied ? "check" : "share"} />
    </button>
  );
}

function NotFound() {
  return (
    <div className="mx-auto web:max-w-[430px] p-4 pt-10">
      <EmptyState line="This event doesn't exist, or it has already been settled and closed." action={<ButtonLink href="/" size="md">Find an event</ButtonLink>} />
    </div>
  );
}
