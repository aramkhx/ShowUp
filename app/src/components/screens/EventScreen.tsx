"use client";
// event.png / event-photo.png: banner (poster or photo), date and place, deposit card with
// tier and three outcomes, RSVP button. Opens Confirm RSVP or Not enough USDC.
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
import { loadEvent, posterOf, titleOf, type EventView } from "@/lib/data/events";
import { dayOfMonth, fmtDay, fmtDayShort, fmtRange, fmtTime, nowSec } from "@/lib/format";
import { useEventAccount } from "@/lib/hooks/useEventAccount";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc, tierDeposit } from "@/lib/money";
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
    <div className="mx-auto min-h-dvh max-w-[430px]" aria-busy="true" aria-label="Loading event">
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

  const [event, setEvent] = useState<EventView | null | undefined>(undefined);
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
      <div className="mx-auto max-w-[430px] p-4">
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
    <div className="mx-auto min-h-dvh max-w-[430px] pb-44">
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
        className="h-[330px]"
      >
        <div className="absolute inset-x-3 top-2.5 flex justify-between">
          <Link href="/" aria-label="Back to events" className="flex h-11 w-11 items-center justify-center rounded-full bg-[rgba(15,14,42,0.28)] text-white">
            <Icon name="back" />
          </Link>
          <ShareButton title={title} />
        </div>
        <div className="absolute inset-x-5 top-[124px]">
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
            {c.registeredCount} going, {formatUsdc(BigInt(c.totalDeposits.toString()))} USDC locked
          </div>
        </div>
      </Banner>

      <div className="relative -mt-[26px] rounded-t-[28px] bg-ground px-4 pt-[22px]">
        <div className="grid grid-cols-2 gap-3 px-1">
          <div className="flex gap-2.5">
            <span className="text-signal">
              <Icon name="calendar" />
            </span>
            <div>
              <div className="text-[15px] font-bold">{fmtDay(start)}</div>
              <div className="mt-0.5 text-[13px] text-quiet">{fmtRange(start, close)}</div>
            </div>
          </div>
          <div className="flex gap-2.5">
            <span className="text-signal">
              <Icon name="pin" />
            </span>
            <div className="min-w-0">
              <div className="truncate text-[15px] font-bold">{event.details?.place ?? "Place to be announced"}</div>
              {event.details?.place_detail ? <div className="mt-0.5 truncate text-[13px] text-quiet">{event.details.place_detail}</div> : null}
            </div>
          </div>
        </div>

        <section aria-label="Deposit" className="mt-[18px] rounded-[24px] bg-white px-[18px] pb-4 pt-[18px]">
          <div className="flex items-center justify-between">
            <div className="text-[14px] text-quiet">{me ? "You lock" : "Deposit, depending on your band"}</div>
            {me ? <BandChip tier={tier} size="md" /> : null}
          </div>
          <div className="mt-1 flex items-baseline gap-3">
            <span className="type-display money text-[72px] leading-none">{formatUsdc(me ? deposit : tierDeposit(base, "trusted"))}</span>
            {!me ? <span className="text-[16px] font-bold text-quiet">from</span> : null}
            <span className="type-display text-[30px]">USDC</span>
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
        </section>

        {event.details?.description ? (
          <section className="mt-6 px-1">
            <h2 className="m-0 text-[18px] font-bold">About</h2>
            <p className="m-0 mt-2 whitespace-pre-line text-[15px] leading-[1.6]">{event.details.description}</p>
          </section>
        ) : null}
      </div>

      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[430px] bg-gradient-to-t from-ground via-ground to-transparent px-5 pb-5 pt-6">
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
    <div className="mx-auto max-w-[430px] p-4 pt-10">
      <EmptyState line="This event doesn't exist, or it has already been settled and closed." action={<ButtonLink href="/" size="md">Find an event</ButtonLink>} />
    </div>
  );
}
