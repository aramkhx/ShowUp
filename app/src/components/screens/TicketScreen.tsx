"use client";
// ticket.png: rotating QR tag on a band, Directions, Add to calendar, Cancel RSVP.
import { BACK } from "@/components/motion/PageTransition";
import { useEdgeColors } from "@/lib/hooks/useEdgeColors";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import nacl from "tweetnacl";
import { CancelRsvpSheet } from "@/components/rsvp/CancelRsvpSheet";
import { EmptyState, ErrorNote, Skeleton } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { QrCode } from "@/components/ui/QrCode";
import { Stamp } from "@/components/ui/Stamp";
import { TicketTag } from "@/components/ui/TicketTag";
import { loadEvent, titleOf, type EventView } from "@/lib/data/events";
import { env } from "@/lib/env";
import { fmtDayTime, fmtTime, nowSec } from "@/lib/format";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc } from "@/lib/money";
import { cancelRsvp, icsFor, rebindTicketKey } from "@/lib/rsvp/ticketActions";
import { fetchRegistration, regStatusOf, statusOf, type RegistrationAccount } from "@/lib/solana/accounts";
import { explainError, type Explained } from "@/lib/solana/errors";
import { TxError } from "@/lib/solana/tx";
import { encodeTicketCode, secondsUntilNextWindow, WINDOW_SECONDS, windowAt } from "@/lib/ticket/code";
import { cacheTicketKey, deriveTicketKey, ensureTicketKey, loadCachedTicketKey } from "@/lib/ticket/key";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";
import { shortAddress } from "@/lib/wallet/connectFlow";

const NIGHT = "#0F0E2A";

export function TicketSkeleton() {
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] bg-night px-[45px] pt-[72px]" role="status" aria-busy="true" aria-label="Loading ticket">
      <Skeleton className="h-[460px] rounded-[28px] bg-white/10" />
    </div>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative mx-auto min-h-dvh web:max-w-[430px] overflow-hidden bg-night pb-10 text-white">
      <div className="relative z-10 flex h-14 items-center gap-1 px-2">
        <Link transitionTypes={BACK} href="/tickets" aria-label="Back to your tickets" className="flex h-11 w-11 items-center justify-center text-white">
          <Icon name="back" />
        </Link>
        <h1 className="m-0 text-[16px] font-[650]">Your ticket</h1>
      </div>
      {children}
    </main>
  );
}

export function TicketScreen({ pda: pdaText }: { pda: string }) {
  const router = useRouter();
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
  useEdgeColors("#0F0E2A", "#0F0E2A", { page: "#0F0E2A" });
  const [reg, setReg] = useState<RegistrationAccount | null | undefined>(undefined);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [key, setKey] = useState<nacl.SignKeyPair | null>(null);
  const [unlocking, setUnlocking] = useState(false);
  const [keyError, setKeyError] = useState<Explained | null>(null);
  const [now, setNow] = useState(() => nowSec());
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelError, setCancelError] = useState<Explained | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!pda || !publicKey) return;
    Promise.all([loadEvent(pda), fetchRegistration(pda, publicKey).catch(() => null)]).then(
      async ([e, r]) => {
        if (cancelled) return;
        setEvent(e);
        setReg(r);
        // A cached key that matches the chain shows the code with no wallet prompt.
        if (r) {
          const cached = await loadCachedTicketKey(pda.toBase58(), publicKey.toBase58());
          if (!cancelled && cached && new PublicKey(cached.publicKey).equals(r.ticketPubkey)) setKey(cached);
        }
      },
      (e) => !cancelled && setLoadError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [pda, publicKey]);

  // Tick every second for the countdown; the code itself changes every 15 s.
  useEffect(() => {
    const t = setInterval(() => setNow(nowSec()), 1000);
    return () => clearInterval(t);
  }, []);

  const unlock = useCallback(async () => {
    if (!pda || !publicKey || !reg || !signMessage) {
      setKeyError({ title: "This wallet can't sign messages.", action: "Your ticket needs one signature. Try another wallet." });
      return;
    }
    setUnlocking(true);
    setKeyError(null);
    try {
      const result = await ensureTicketKey({
        onChainPubkey: reg.ticketPubkey.toBytes(),
        loadCached: () => loadCachedTicketKey(pda.toBase58(), publicKey.toBase58()),
        derive: () => deriveTicketKey(signMessage, env.appDomain, pda.toBase58()),
        rebind: async (pub) => {
          await rebindTicketKey({ publicKey, sendTransaction }, connection, pda, pub);
        },
        save: (k) => cacheTicketKey(pda.toBase58(), publicKey.toBase58(), k),
      });
      setKey(result.key);
    } catch (e) {
      setKeyError(e instanceof TxError ? e.explained : explainError(e));
    } finally {
      setUnlocking(false);
    }
  }, [pda, publicKey, reg, signMessage, sendTransaction, connection]);

  async function cancel() {
    if (!pda || !publicKey) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelRsvp({ publicKey, sendTransaction }, connection, pda);
      await refreshMe();
      router.push("/tickets");
    } catch (e) {
      setCancelError(e instanceof TxError ? e.explained : explainError(e));
      setCancelling(false);
    }
  }

  if (!pda) return <Shell><Notice line="That isn't a ticket link." /></Shell>;
  if (!publicKey) {
    return (
      <Shell>
        <div className="px-5 pt-6">
          <EmptyState line="Connect the wallet you RSVP'd with to see your ticket." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
      </Shell>
    );
  }
  if (loadError) {
    return (
      <Shell>
        <div className="px-5 pt-6">
          <ErrorNote {...explainError(loadError)} onRetry={() => location.reload()} />
        </div>
      </Shell>
    );
  }
  if (event === undefined || reg === undefined) return <TicketSkeleton />;
  if (!event || !reg) {
    return (
      <Shell>
        <Notice line="You don't have a ticket for this event." action={<ButtonLink href={event ? `/e/${pdaText}` : "/"} size="md">{event ? "See the event" : "Find an event"}</ButtonLink>} />
      </Shell>
    );
  }

  const c = event.chain;
  const title = titleOf(event);
  const start = c.startTs.toNumber();
  const end = c.checkinCloseTs.toNumber();
  const deadline = c.cancelDeadline.toNumber();
  const deposit = BigInt(reg.deposit.toString());
  const attended = regStatusOf(reg) === "attended";
  const status = statusOf(c);
  const place = event.details?.place ?? "Place to be announced";
  const placeLine = [event.details?.place, event.details?.place_detail].filter(Boolean).join(", ");
  const canCancel = status === "open" && !attended && now < deadline;
  const remaining = secondsUntilNextWindow(now);
  const code = key ? encodeTicketCode(pdaText, publicKey.toBase58(), windowAt(now), key.secretKey) : null;
  const name = me?.name ?? shortAddress(publicKey.toBase58());

  return (
    <Shell>
      <div aria-hidden="true" className="absolute -left-[70px] -right-[70px] top-[250px] z-0 h-[160px] rotate-[-8deg] rounded-[80px] bg-band-reliable" />
      <div className="relative z-10 mt-4 flex justify-center">
        <TicketTag
          notchColor={NIGHT}
          footer={
            <div className="flex justify-between gap-2.5 text-[13px] leading-[1.35]">
              <div className="min-w-0">
                <div className="truncate font-bold">{title}</div>
                <div className="text-quiet">{fmtDayTime(start)}</div>
              </div>
              <div className="min-w-0 text-right">
                <div className="truncate font-bold">{place}</div>
                <div className="money text-quiet">{formatUsdc(deposit)} USDC locked</div>
              </div>
            </div>
          }
        >
          {attended ? (
            <div className="flex h-[220px] w-[220px] flex-col items-center justify-center gap-3 text-center">
              <Stamp kind="in" sub={fmtTime(reg.checkedInAt.toNumber())} ring="#FFFFFF" />
              <div className="text-[15px] font-bold">You&apos;re checked in</div>
            </div>
          ) : status !== "open" ? (
            <div className="flex h-[220px] w-[220px] flex-col items-center justify-center gap-3 text-center text-[15px]">
              {status === "cancelled" ? "The host cancelled this event. You get a full refund." : "This event has ended."}
              <ButtonLink href={`/e/${pdaText}/result`} size="sm">See what happens next</ButtonLink>
            </div>
          ) : code ? (
            <QrCode value={code} label={`Rotating check-in code for ${name}`} />
          ) : (
            <div className="flex h-[220px] w-[220px] flex-col items-center justify-center gap-3 text-center">
              <Icon name="lock" size={32} />
              <p className="m-0 text-[14px] leading-[1.4] text-quiet">Your wallet signs once to show your code on this device. It&apos;s free.</p>
              <Button size="sm" pending={unlocking} pendingLabel="Waiting for your wallet…" onClick={() => void unlock()}>
                Show my code
              </Button>
            </div>
          )}
          <div className="mt-4 flex items-baseline justify-between gap-3">
            <div className="truncate text-[16px] font-bold">{name}</div>
            {code && !attended && status === "open" ? (
              <div className="shrink-0 text-[13px] text-quiet" aria-live="off">
                New code in {remaining} s
              </div>
            ) : null}
          </div>
          {code && !attended && status === "open" ? (
            <div aria-hidden="true" className="mt-2.5 h-1 overflow-hidden rounded-sm bg-line">
              <div className="h-1 rounded-sm bg-signal transition-[width] duration-1000 ease-linear" style={{ width: `${(remaining / WINDOW_SECONDS) * 100}%` }} />
            </div>
          ) : null}
        </TicketTag>
      </div>

      {keyError ? (
        <div className="relative z-10 mx-6 mt-4">
          <ErrorNote title={keyError.title} action={keyError.action} onRetry={() => void unlock()} />
        </div>
      ) : null}

      <div className="relative z-10 px-6 pt-10">
        <h2 className="type-display m-0 text-[28px] leading-[1.05]" style={{ fontStretch: "112%" }}>
          {attended ? "Enjoy the event" : "Show this at the door"}
        </h2>
        <p className="m-0 mt-2.5 text-[15px] leading-[1.4] text-[#B9B8D6]">
          {attended
            ? "Your deposit comes back with a bonus after the host settles the event."
            : "The code changes every 15 seconds, so a screenshot won't get anyone in."}
        </p>
        <div className="mt-[18px] flex flex-wrap gap-2.5">
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeLine || place)}`}
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center gap-2 rounded-[22px] bg-white/10 pl-[13px] pr-4 text-[14px] font-[650] text-white no-underline"
          >
            <Icon name="pin" size={18} />
            Directions
          </a>
          <a
            href={`data:text/calendar;charset=utf-8,${encodeURIComponent(icsFor({ title, start, end, place: placeLine || place, url: `${typeof window === "undefined" ? "" : window.location.origin}/e/${pdaText}` }))}`}
            download={`${title.replace(/[^\w]+/g, "-").toLowerCase()}.ics`}
            className="flex h-11 items-center gap-2 rounded-[22px] bg-white/10 pl-[13px] pr-4 text-[14px] font-[650] text-white no-underline"
          >
            <Icon name="calendar" size={18} />
            Add to calendar
          </a>
        </div>
      </div>

      {status === "open" && !attended ? (
        <div className="relative z-10 px-5 pt-12">
          {canCancel ? (
            <>
              <Button block variant="outline-light" onClick={() => setCancelOpen(true)}>
                Cancel RSVP and get {formatUsdc(deposit)} back
              </Button>
              <p className="m-0 mt-3 text-center text-[14px] text-[#B9B8D6]">You can cancel until {fmtDayTime(deadline)}.</p>
            </>
          ) : (
            <p className="m-0 text-center text-[14px] text-[#B9B8D6]">
              Free cancellation ended {fmtDayTime(deadline)}. Your deposit stays locked until the event.
            </p>
          )}
        </div>
      ) : null}

      <CancelRsvpSheet
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        onConfirm={() => void cancel()}
        pending={cancelling}
        error={cancelError}
        title={title}
        start={start}
        cancelDeadline={deadline}
        deposit={deposit}
        tier={me?.tier ?? "new"}
      />
    </Shell>
  );
}

function Notice({ line, action }: { line: string; action?: React.ReactNode }) {
  return (
    <div className="px-5 pt-6">
      <div className="rounded-[24px] bg-white/10 p-5 text-white">
        <p className="m-0 text-[16px]">{line}</p>
        {action ? <div className="mt-4">{action}</div> : null}
      </div>
    </div>
  );
}
