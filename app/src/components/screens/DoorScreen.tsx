"use client";
// door-scanner.png, failed-scan.png, check-in-by-name.png. The camera reads a ticket code,
// the code is checked here against the attendee's on-chain ticket key, and check_in is
// signed by this phone's scanner key (no wallet pop-ups). "Find by name" is the fallback
// for dead phones. The "<a> of <r> in" pill stays live over a websocket.
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { PublicKey, type Keypair } from "@solana/web3.js";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { BandChip } from "@/components/ui/Band";
import { Avatar, ErrorNote } from "@/components/ui/Bits";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Stamp } from "@/components/ui/Stamp";
import { fmtTime, nowSec } from "@/lib/format";
import { useEventAccount } from "@/lib/hooks/useEventAccount";
import { formatUsdc, tierFor, type Tier } from "@/lib/money";
import { checkInWithScanner, setUpScanner } from "@/lib/scanner/checkIn";
import { getOrCreateScannerKey, loadScannerKey, SCANNER_MIN_LAMPORTS } from "@/lib/scanner/key";
import { failCopy, judge, precheck, type FailReason } from "@/lib/scanner/scan";
import { fetchEvent, fetchRegistration, fetchRegistrationsForEvent, regStatusOf, statusOf, type EventAccount } from "@/lib/solana/accounts";
import { explainError, type Explained } from "@/lib/solana/errors";
import { profilePda } from "@/lib/solana/pdas";
import { getReadonlyProgram } from "@/lib/solana/program";
import { TxError } from "@/lib/solana/tx";
import { getSupabase } from "@/lib/supabase/browser";
import { devWalletEnabled } from "@/lib/wallet/devWallet";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type Person = { attendee: string; status: "registered" | "attended"; checkedInAt: number; deposit: bigint; name: string | null; tier: Tier };
type Result =
  | { kind: "in"; person: Person; at: number }
  | { kind: "fail"; reason: FailReason; at: number; when?: number }
  | { kind: "error"; error: Explained; at: number };

const short = (w: string) => `${w.slice(0, 4)}…${w.slice(-4)}`;
const nameOf = (p: Pick<Person, "name" | "attendee">) => p.name ?? short(p.attendee);

async function loadPeople(event: PublicKey): Promise<Person[]> {
  const regs = await fetchRegistrationsForEvent(event);
  const wallets = regs.map((r) => r.account.attendee);
  const [profiles, names] = await Promise.all([
    wallets.length ? getReadonlyProgram().account.userProfile.fetchMultiple(wallets.map((w) => profilePda(w))) : Promise.resolve([]),
    (async () => {
      const sb = getSupabase();
      const map = new Map<string, string>();
      if (!sb || !wallets.length) return map;
      const { data } = await sb.from("profiles").select("wallet,display_name").in("wallet", wallets.map((w) => w.toBase58()));
      for (const r of data ?? []) map.set(r.wallet as string, r.display_name as string);
      return map;
    })(),
  ]);
  return regs
    .map((r, i) => {
      const w = r.account.attendee.toBase58();
      const p = profiles[i];
      return {
        attendee: w,
        status: regStatusOf(r.account),
        checkedInAt: r.account.checkedInAt.toNumber(),
        deposit: BigInt(r.account.deposit.toString()),
        name: names.get(w) ?? null,
        tier: tierFor(p ? { attended: p.attended, noShows: p.noShows } : null),
      };
    })
    .sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
}

type Setup = { scanner: Keypair | null; lamports: number };

export function DoorScreen({ pda: pdaText }: { pda: string }) {
  const wallet = useWallet();
  const { connection } = useConnection();
  const flow = useConnectFlow();
  const pda = useMemo(() => {
    try {
      return new PublicKey(pdaText);
    } catch {
      return null;
    }
  }, [pdaText]);

  const [chain, setChain] = useState<EventAccount | null | undefined>(undefined);
  const [people, setPeople] = useState<Person[] | null>(null);
  const [setup, setSetup] = useState<Setup | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [view, setView] = useState<"scan" | "names">("scan");
  const [result, setResult] = useState<Result | null>(null);
  const [setupPending, setSetupPending] = useState(false);
  const [setupError, setSetupError] = useState<Explained | null>(null);
  const busy = useRef(false);

  const refresh = useCallback(async () => {
    if (!pda) return;
    const [c, p] = await Promise.all([fetchEvent(pda), loadPeople(pda)]);
    setChain(c);
    setPeople(p);
  }, [pda]);

  useEffect(() => {
    let cancelled = false;
    if (!pda) return;
    (async () => {
      const [c, p, scanner] = await Promise.all([fetchEvent(pda), loadPeople(pda), loadScannerKey(pda.toBase58())]);
      const lamports = scanner ? await connection.getBalance(scanner.publicKey) : 0;
      return { c, p, scanner, lamports };
    })().then(
      ({ c, p, scanner, lamports }) => {
        if (cancelled) return;
        setChain(c);
        setPeople(p);
        setSetup({ scanner, lamports });
      },
      (e) => !cancelled && setLoadError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [pda, connection]);

  // Live "<a> of <r> in": refresh on every change to the Event account.
  const live = useEventAccount(pda);
  useEffect(() => {
    if (!pda || live.version < 2) return;
    let cancelled = false;
    Promise.all([fetchEvent(pda), loadPeople(pda)]).then(([c, p]) => {
      if (cancelled) return;
      setChain(c);
      setPeople(p);
    }, () => {});
    return () => {
      cancelled = true;
    };
  }, [pda, live.version]);

  const ready = Boolean(chain && setup?.scanner && chain.scannerKey.equals(setup.scanner.publicKey) && setup.lamports >= SCANNER_MIN_LAMPORTS);

  const checkIn = useCallback(
    async (attendee: string): Promise<Result> => {
      const at = nowSec();
      if (!pda || !setup?.scanner) return { kind: "error", error: { title: "This phone isn't set up.", action: "Set up the door scanner first." }, at };
      try {
        await checkInWithScanner(connection, setup.scanner, pda, new PublicKey(attendee));
        const [fresh, c] = await Promise.all([loadPeople(pda).catch(() => null), fetchEvent(pda).catch(() => null)]);
        if (fresh) setPeople(fresh);
        if (c) setChain(c);
        const person = fresh?.find((p) => p.attendee === attendee) ?? people?.find((p) => p.attendee === attendee);
        return person ? { kind: "in", person, at } : { kind: "in", person: { attendee, status: "attended", checkedInAt: at, deposit: 0n, name: null, tier: "new" }, at };
      } catch (e) {
        const explained = e instanceof TxError ? e.explained : explainError(e);
        if (explained.code === "AlreadyAttended") return { kind: "fail", reason: "already_in", at };
        return { kind: "error", error: explained, at };
      }
    },
    [pda, setup, connection, people],
  );

  const onCode = useCallback(
    async (code: string) => {
      if (busy.current || result || !pda) return;
      busy.current = true;
      try {
        const at = nowSec();
        const pre = precheck(code, pda.toBase58());
        if (!pre.ok) return setResult({ kind: "fail", reason: pre.reason, at });
        const reg = await fetchRegistration(pda, new PublicKey(pre.attendee));
        const j = judge(
          code,
          pda.toBase58(),
          reg ? { ticketPubkey: reg.ticketPubkey.toBase58(), status: regStatusOf(reg), checkedInAt: reg.checkedInAt.toNumber() } : null,
          nowSec(),
        );
        if (!j.ok) return setResult({ kind: "fail", reason: j.reason, at, when: j.at });
        setResult(await checkIn(j.attendee));
      } catch (e) {
        setResult({ kind: "error", error: explainError(e), at: nowSec() });
      } finally {
        busy.current = false;
      }
    },
    [pda, result, checkIn],
  );

  // Dev/e2e only: feed a code without a camera.
  useEffect(() => {
    if (!devWalletEnabled()) return;
    const w = window as unknown as { __showupScan?: (c: string) => Promise<void> };
    w.__showupScan = onCode;
    return () => {
      delete w.__showupScan;
    };
  }, [onCode]);

  async function runSetup() {
    if (!pda || !chain || !wallet.publicKey || !wallet.sendTransaction) return;
    setSetupPending(true);
    setSetupError(null);
    try {
      const scanner = await getOrCreateScannerKey(pda.toBase58());
      const lamports = await connection.getBalance(scanner.publicKey);
      await setUpScanner({ publicKey: wallet.publicKey, sendTransaction: wallet.sendTransaction }, connection, pda, scanner.publicKey, {
        setKey: !chain.scannerKey.equals(scanner.publicKey),
        topUp: lamports < SCANNER_MIN_LAMPORTS,
      });
      const [c, after] = await Promise.all([fetchEvent(pda), connection.getBalance(scanner.publicKey)]);
      setChain(c);
      setSetup({ scanner, lamports: after });
    } catch (e) {
      setSetupError(e instanceof TxError ? e.explained : explainError(e));
    } finally {
      setSetupPending(false);
    }
  }

  const back = `/host/${pdaText}`;
  const count = chain ? `${chain.attendedCount} of ${chain.registeredCount} in` : "";

  if (!pda || chain === null) {
    return (
      <Dark back="/host" count="">
        <Centered title="This event isn't on chain." line="It may have been settled and closed." action={<ButtonLink href="/host" variant="light" size="md">Your events</ButtonLink>} />
      </Dark>
    );
  }
  if (loadError) {
    return (
      <Dark back={back} count="">
        <div className="p-4">
          <ErrorNote {...explainError(loadError)} onRetry={() => void refresh().then(() => setLoadError(null), setLoadError)} />
        </div>
      </Dark>
    );
  }
  if (chain === undefined || !setup) {
    return (
      <Dark back={back} count="">
        <p className="mt-40 text-center text-[14px] text-[#B9B8D6]" aria-busy="true">Getting the door ready…</p>
      </Dark>
    );
  }

  const status = statusOf(chain);
  const close = chain.checkinCloseTs.toNumber();
  const opens = chain.startTs.toNumber() - 7200;
  if (status !== "open" || nowSec() > close) {
    return (
      <Dark back={back} count={count}>
        <Centered
          title={status === "cancelled" ? "This event was cancelled." : "Check-in has closed."}
          line={status === "cancelled" ? "Everyone gets their deposit back." : "Settle the event from the dashboard to pay everyone."}
          action={<ButtonLink href={back} variant="light" size="md">Back to dashboard</ButtonLink>}
        />
      </Dark>
    );
  }

  if (!ready) {
    const isHost = wallet.publicKey?.equals(chain.host) ?? false;
    return (
      <Dark back={back} count={count}>
        <div className="mx-4 mt-16 rounded-[28px] bg-white p-6 text-ink">
          <span className="text-signal">
            <Icon name="scan" size={32} />
          </span>
          <h1 className="m-0 mt-3 text-[24px] font-extrabold leading-tight" style={{ fontStretch: "118%" }}>
            Set up this phone for the door
          </h1>
          <p className="m-0 mt-2 text-[15px] leading-[1.45] text-quiet">
            One approval from the host wallet lets this phone check people in on its own, with no pop-ups at the door. It also moves 0.01 SOL to the phone for
            check-in fees. Setting up a new phone stops the old one.
          </p>
          {setupError ? (
            <div role="alert" className="mt-3 text-[14px] text-danger">
              <span className="font-[650]">{setupError.title}</span> {setupError.action}
            </div>
          ) : null}
          <div className="mt-5">
            {isHost ? (
              <Button block pending={setupPending} onClick={() => void runSetup()}>
                Set up door scanner
              </Button>
            ) : wallet.publicKey ? (
              <p className="m-0 text-[14px] text-quiet">Connect the wallet that hosts this event to set it up.</p>
            ) : (
              <Button block onClick={flow.open}>
                Connect host wallet
              </Button>
            )}
          </div>
        </div>
      </Dark>
    );
  }

  if (view === "names") {
    return (
      <ByName
        people={people ?? []}
        count={count}
        onBack={() => setView("scan")}
        checkIn={checkIn}
        onCheckedIn={(r) => {
          if (r.kind === "in") return;
          setResult(r);
          setView("scan");
        }}
      />
    );
  }

  return (
    <Dark back={back} count={count}>
      <Camera paused={Boolean(result)} onCode={(c) => void onCode(c)} />
      {nowSec() < opens ? (
        <p className="m-0 mt-3 text-center text-[14px] text-money">Check-in opens at {fmtTime(opens)}.</p>
      ) : (
        <p className="m-0 mt-3 text-center text-[14px] text-[#B9B8D6]">Point the camera at a ticket code</p>
      )}
      <ResultPanel result={result} onFindByName={() => setView("names")} onNext={() => setResult(null)} />
    </Dark>
  );
}

function Dark({ back, count, children }: { back: string; count: string; children: React.ReactNode }) {
  return (
    <main className="relative mx-auto min-h-dvh max-w-[430px] overflow-hidden bg-night text-white">
      <div className="relative z-[2] flex h-14 items-center justify-between pl-2 pr-3">
        <div className="flex items-center gap-1">
          <Link href={back} aria-label="Back to dashboard" className="flex size-11 items-center justify-center text-white">
            <Icon name="back" size={22} />
          </Link>
          <div className="text-[16px] font-[650]">Door scanner</div>
        </div>
        {count ? (
          <div className="flex h-8 items-center rounded-2xl bg-white/12 px-3 text-[14px] font-bold" aria-live="polite">
            {count}
          </div>
        ) : null}
      </div>
      {children}
    </main>
  );
}

function Centered({ title, line, action }: { title: string; line: string; action: React.ReactNode }) {
  return (
    <div className="mx-6 mt-32 text-center">
      <h1 className="m-0 text-[24px] font-extrabold" style={{ fontStretch: "118%" }}>
        {title}
      </h1>
      <p className="m-0 mt-2 text-[15px] text-[#B9B8D6]">{line}</p>
      <div className="mt-6">{action}</div>
    </div>
  );
}

function Camera({ paused, onCode }: { paused: boolean; onCode: (code: string) => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef({ paused, onCode });
  useEffect(() => {
    latest.current = { paused, onCode };
  }, [paused, onCode]);

  useEffect(() => {
    let stop: (() => void) | null = null;
    let cancelled = false;
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error("no camera"), { name: "NotFoundError" });
      const { BrowserQRCodeReader } = await import("@zxing/browser");
      const reader = new BrowserQRCodeReader(undefined, { delayBetweenScanAttempts: 150 });
      const controls = await reader.decodeFromConstraints({ video: { facingMode: "environment" } }, video.current!, (res) => {
        if (res && !latest.current.paused) latest.current.onCode(res.getText());
      });
      if (cancelled) controls.stop();
      else stop = () => controls.stop();
    })().catch((e: { name?: string }) => {
      if (cancelled) return;
      setError(
        e?.name === "NotAllowedError"
          ? "Camera access is blocked. Allow the camera for this site in your browser settings, or use Find by name."
          : "No camera found on this device. Use Find by name, or open this page on a phone.",
      );
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return (
    <div className="relative mx-auto mt-10 h-[300px] w-[240px]">
      <video ref={video} muted playsInline className="absolute inset-[10px] h-[280px] w-[220px] rounded-[14px] object-cover" aria-label="Camera view" />
      {error ? (
        <p role="alert" className="absolute inset-[18px] m-0 flex items-center text-center text-[14px] leading-[1.4] text-[#B9B8D6]">
          {error}
        </p>
      ) : null}
      {(["left-0 top-0 border-l-4 border-t-4 rounded-tl-[18px]", "right-0 top-0 border-r-4 border-t-4 rounded-tr-[18px]", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-[18px]", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-[18px]"] as const).map((c) => (
        <div key={c} aria-hidden="true" className={`absolute size-10 border-white ${c}`} />
      ))}
      {paused || error ? null : (
        <div
          aria-hidden="true"
          className="absolute left-2.5 right-2.5 top-3 z-[2] h-[3px] rounded-sm bg-money animate-scan motion-reduce:animate-none"
          style={{ "--scan-distance": "270px" } as React.CSSProperties}
        />
      )}
    </div>
  );
}

function ResultPanel({ result, onFindByName, onNext }: { result: Result | null; onFindByName: () => void; onNext: () => void }) {
  return (
    <section
      aria-live="assertive"
      className="absolute inset-x-0 bottom-0 flex min-h-[200px] flex-col rounded-t-[30px] bg-white px-6 pb-6 pt-[26px] text-ink"
      style={{ minHeight: result ? 368 : 140 }}
    >
      {result?.kind === "in" ? (
        <div className="relative pr-[120px]">
          <div className="absolute right-[-2px] top-[-4px]">
            <Stamp kind="in" sub={fmtTime(result.at)} size={108} ring="#FFFFFF" />
          </div>
          <div className="text-[14px] text-quiet">Checked in</div>
          <h1 className="m-0 mt-1 text-[30px] font-extrabold leading-[1.05] tracking-[-0.3px]" style={{ fontStretch: "125%" }}>
            {nameOf(result.person)}
          </h1>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <BandChip tier={result.person.tier} size="sm" />
            {result.person.deposit > 0n ? <span className="text-[14px] text-quiet">locked {formatUsdc(result.person.deposit)} USDC</span> : null}
          </div>
        </div>
      ) : result?.kind === "fail" ? (
        <FailBody reason={result.reason} at={result.at} when={result.when} />
      ) : result?.kind === "error" ? (
        <div>
          <div className="text-[14px] font-[650] text-danger">Not checked in</div>
          <h1 className="m-0 mt-1 text-[26px] font-extrabold leading-[1.1]" style={{ fontStretch: "118%" }}>
            {result.error.title}
          </h1>
          <p className="m-0 mt-2 text-[15px] leading-[1.45]">{result.error.action}</p>
        </div>
      ) : null}
      <div className="mt-auto grid grid-cols-2 gap-2.5 pt-5">
        <Button variant="soft" size="md" className="h-[54px]" onClick={onFindByName}>
          Find by name
        </Button>
        {result ? (
          <Button size="md" className="h-[54px]" onClick={onNext}>
            {result.kind === "in" ? "Scan next" : "Scan again"}
          </Button>
        ) : (
          <div className="flex items-center justify-center text-center text-[13px] leading-tight text-quiet">Codes are checked on this phone</div>
        )}
      </div>
    </section>
  );
}

function FailBody({ reason, at, when }: { reason: FailReason; at: number; when?: number }) {
  const copy = failCopy(reason, when ? fmtTime(when) : undefined);
  return (
    <div className="relative">
      <div className="absolute right-[-2px] top-[-4px]">
        <Stamp kind="notIn" sub={fmtTime(at)} size={108} ring="#FFFFFF" />
      </div>
      <div className="text-[14px] font-[650] text-danger">Not checked in</div>
      <h1 className="m-0 mt-1 max-w-[220px] text-[30px] font-extrabold leading-[1.05] tracking-[-0.3px]" style={{ fontStretch: "125%" }}>
        {copy.title}
      </h1>
      <p className="m-0 mt-2 max-w-[230px] text-[15px] leading-[1.45]">{copy.why}</p>
      <div className="mt-4 flex items-start gap-2.5 rounded-[14px] bg-ground px-3.5 py-3 text-[14px] leading-[1.4]">
        <span className="mt-px shrink-0 text-signal">
          <Icon name="refresh" size={20} />
        </span>
        <span>{copy.next}</span>
      </div>
    </div>
  );
}

function ByName({
  people,
  count,
  onBack,
  checkIn,
  onCheckedIn,
}: {
  people: Person[];
  count: string;
  onBack: () => void;
  checkIn: (attendee: string) => Promise<Result>;
  onCheckedIn: (r: Result) => void;
}) {
  const [q, setQ] = useState("");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<{ attendee: string; text: string } | null>(null);
  const query = q.trim().toLowerCase();
  const matches = query ? people.filter((p) => (p.name ?? "").toLowerCase().includes(query) || p.attendee.toLowerCase().startsWith(query)) : people;

  async function go(attendee: string) {
    setPending(attendee);
    setError(null);
    const r = await checkIn(attendee);
    setPending(null);
    if (r.kind === "error") setError({ attendee, text: `${r.error.title} ${r.error.action}` });
    else onCheckedIn(r);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[430px] flex-col bg-ground pb-6 text-ink">
      <div className="flex h-14 items-center justify-between pl-2 pr-3">
        <div className="flex items-center gap-1">
          <button type="button" onClick={onBack} aria-label="Back to scanner" className="flex size-11 items-center justify-center">
            <Icon name="back" size={22} />
          </button>
          <h1 className="m-0 text-[19px] font-extrabold" style={{ fontStretch: "112%" }}>
            Check in by name
          </h1>
        </div>
        <div className="flex h-8 items-center rounded-2xl bg-white px-3 text-[14px] font-bold" aria-live="polite">
          {count}
        </div>
      </div>
      <label className="mx-4 mt-2 flex h-14 items-center gap-3 rounded-[18px] bg-white px-4 shadow-[inset_0_0_0_2px_var(--color-ink)]">
        <span className="text-quiet">
          <Icon name="search" size={22} />
        </span>
        <span className="sr-only">Search by name or wallet</span>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Name or wallet"
          autoComplete="off"
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] outline-none placeholder:text-quiet"
        />
      </label>
      <div className="mx-5 mt-3.5 text-[14px] text-quiet">
        {query ? `${matches.length} ${matches.length === 1 ? "person matches" : "people match"}` : `${people.length} on the list`}
      </div>
      <ul className="m-0 mt-1 list-none px-5 py-0">
        {matches.map((p) => (
          <li key={p.attendee} className="border-b border-line py-2.5">
            <div className="flex items-center gap-3">
              <Avatar name={p.name ?? p.attendee.slice(0, 2)} seed={p.attendee} size={40} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-[16px] font-[650]">{nameOf(p)}</div>
                <div className="mt-1">
                  <BandChip tier={p.tier} size="sm" dot={false} />
                </div>
              </div>
              {p.status === "attended" ? (
                <span className="flex items-center gap-1.5 text-[14px] font-[650] text-signal">
                  <Icon name="check" size={16} />
                  In at {fmtTime(p.checkedInAt)}
                </span>
              ) : (
                <Button size="sm" pending={pending === p.attendee} pendingLabel="Checking in…" disabled={pending !== null} onClick={() => void go(p.attendee)}>
                  Check in
                </Button>
              )}
            </div>
            {error?.attendee === p.attendee ? (
              <p role="alert" className="m-0 mt-2 text-[13.5px] text-danger">
                {error.text}
              </p>
            ) : null}
          </li>
        ))}
      </ul>
      <div className="mx-4 mt-5 flex items-start gap-3 rounded-[24px] bg-white p-4 text-[15px] leading-[1.4]">
        <span className="mt-px shrink-0 text-danger">
          <Icon name="alert" size={22} />
        </span>
        <span>For people whose phone died. Check their ID first: everyone you check in gets paid.</span>
      </div>
      <div className="mt-auto px-4 pt-6">
        <Button block onClick={onBack}>
          Back to scanner
        </Button>
      </div>
    </main>
  );
}
