"use client";
// profile.png: your band, record, USDC earned, what each band locks, attendance history,
// and settings (display name, disconnect).
import { FORWARD } from "@/components/motion/PageTransition";
import { useWallet } from "@solana/wallet-adapter-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { BAND_BG, Wristband } from "@/components/ui/Band";
import { Avatar, Card, EmptyState, Skeleton } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { FloatingNav } from "@/components/ui/Nav";
import { Sheet } from "@/components/ui/Sheet";
import { earned } from "@/lib/data/after";
import { fmtDayShort } from "@/lib/format";
import { useMe } from "@/lib/hooks/useMe";
import { formatUsdc, TIER_LABEL, TIER_PCT, type Tier } from "@/lib/money";
import { saveDisplayName, saveNameError } from "@/lib/profile";
import { getSupabase } from "@/lib/supabase/browser";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";
import { shortAddress } from "@/lib/wallet/connectFlow";

type HistoryRow = { event_pda: string; outcome: "attended" | "no_show" | "refund"; deposit: bigint; payout: bigint; at: number | null; title: string };

const TIERS: Tier[] = ["trusted", "reliable", "new", "flaky"];

const NEXT_STEP: { [t in Tier]: string } = {
  trusted: "Keep showing up to keep your band.",
  reliable: "Come to 5 events with at most 1 in 20 missed to become Trusted.",
  new: "Come to 3 events from verified hosts to become Reliable.",
  flaky: "Show up more often than you miss to get back to New.",
};

async function loadHistory(wallet: string): Promise<HistoryRow[]> {
  const sb = getSupabase();
  if (!sb) return [];
  const { data, error } = await sb
    .from("results")
    .select("event_pda,outcome,deposit,payout,block_time")
    .eq("attendee", wallet)
    .order("block_time", { ascending: false })
    .limit(200);
  if (error) throw new Error(error.message);
  const rows = (data ?? []) as { event_pda: string; outcome: HistoryRow["outcome"]; deposit: number; payout: number; block_time: string | null }[];
  const titles = new Map<string, string>();
  if (rows.length) {
    const { data: ev } = await sb.from("events").select("event_pda,title").in("event_pda", [...new Set(rows.map((r) => r.event_pda))]);
    for (const e of ev ?? []) titles.set(e.event_pda as string, e.title as string);
  }
  return rows.map((r) => ({
    event_pda: r.event_pda,
    outcome: r.outcome,
    deposit: BigInt(r.deposit),
    payout: BigInt(r.payout),
    at: r.block_time ? Math.floor(new Date(r.block_time).getTime() / 1000) : null,
    title: titles.get(r.event_pda) ?? "An event",
  }));
}

export function ProfileScreen() {
  const { publicKey, signMessage, disconnect } = useWallet();
  const { me, refresh } = useMe();
  const flow = useConnectFlow();
  const [history, setHistory] = useState<{ wallet: string; rows: HistoryRow[] } | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [settings, setSettings] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!publicKey) return;
    const w = publicKey.toBase58();
    loadHistory(w).then(
      (rows) => !cancelled && setHistory({ wallet: w, rows }),
      () => !cancelled && setHistory({ wallet: w, rows: [] }),
    );
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  if (!publicKey) {
    return (
      <div className="mx-auto min-h-dvh web:max-w-[430px] px-4 pb-32 pt-6">
        <h1 className="type-display m-0 px-1 text-[30px]" style={{ fontStretch: "118%" }}>
          Profile
        </h1>
        <div className="mt-5">
          <EmptyState line="Connect your wallet to see your band." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
        <FloatingNav />
      </div>
    );
  }

  const wallet = publicKey.toBase58();
  const rows = history?.wallet === wallet ? history.rows : null;
  if (!me || me.wallet !== wallet) {
    return (
      <div className="mx-auto min-h-dvh web:max-w-[430px] px-5 pb-32 pt-6" role="status" aria-busy="true" aria-label="Loading your profile">
        <Skeleton className="h-14 w-2/3" />
        <Skeleton className="mt-10 h-24" />
        <Skeleton className="mt-8 h-24 rounded-[24px]" />
        <FloatingNav />
      </div>
    );
  }

  const tier = me.tier;
  const name = me.name ?? shortAddress(wallet);
  return (
    <div className="mx-auto min-h-dvh web:max-w-[430px] overflow-x-hidden pb-32">
      <div className="flex items-center gap-4 px-5 pt-5">
        <Avatar name={me.name ?? wallet.slice(0, 2)} seed={wallet} size={52} />
        <div className="min-w-0 flex-1">
          <h1 className="m-0 truncate text-[26px] font-extrabold leading-tight" style={{ fontStretch: "125%" }}>
            {name}
          </h1>
          <div className="mt-0.5 text-[14px] text-quiet">{shortAddress(wallet)}</div>
        </div>
        <button type="button" aria-label="Settings" onClick={() => setSettings(true)} className="flex size-11 items-center justify-center text-ink">
          <Icon name="settings" size={24} />
        </button>
      </div>

      <Wristband tier={tier} height={120} rotate={-5} className="-mx-3 mt-9 animate-band-in" style={{ "--band-rotate": "-5deg" } as React.CSSProperties} />

      <p className="m-0 mt-8 px-5 text-[16px] leading-[1.45]">
        You lock {String(TIER_PCT[tier])}% at events from verified hosts. {NEXT_STEP[tier]}
      </p>

      <Card className="mx-4 mt-5 grid grid-cols-3 py-4 text-center">
        <Stat value={String(me.record?.attended ?? 0)} label="attended" />
        <Stat value={String(me.record?.noShows ?? 0)} label="no-shows" divider />
        <Stat value={rows ? `+${formatUsdc(earned(rows))}` : "…"} label="USDC earned" divider accent />
      </Card>

      <h2 className="m-0 mt-6 px-5 text-[16px] font-[750]">What each band locks</h2>
      <ul className="m-0 mt-2.5 flex list-none flex-col gap-2 px-4 py-0">
        {TIERS.map((t) => {
          const mine = t === tier;
          const dark = t === "flaky";
          return (
            <li
              key={t}
              className="flex h-[44px] items-center gap-3 rounded-[22px] pl-4 pr-4"
              style={{
                background: BAND_BG[t],
                color: dark ? "#FFFFFF" : "#17153B",
                boxShadow: mine ? "0 0 0 3px #17153B" : t === "new" ? "inset 0 0 0 1.5px #A9A8BF" : undefined,
              }}
            >
              <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: mine ? "#17153B" : dark ? "#FFFFFF" : t === "new" ? "#A9A8BF" : "#FFFFFF" }} />
              <span className="flex-1 text-[20px] font-extrabold" style={{ fontStretch: "62%" }}>
                {TIER_LABEL[t]}
              </span>
              {mine ? <span className="rounded-full bg-ink px-2.5 py-1 text-[13px] font-bold text-white">Your band</span> : null}
              <span className="w-12 text-right text-[15px] font-[750]">{String(TIER_PCT[t])}%</span>
            </li>
          );
        })}
      </ul>

      <Card className="mx-4 mt-5">
        <button
          type="button"
          aria-expanded={historyOpen}
          onClick={() => setHistoryOpen((o) => !o)}
          className="flex w-full items-center justify-between px-5 py-5 text-left"
        >
          <span className="text-[16px] font-[750]">Attendance history</span>
          <span className="flex items-center gap-1.5 text-[15px] text-quiet">
            {rows ? `${rows.length} ${rows.length === 1 ? "event" : "events"}` : "…"}
            <span className={`transition-transform ${historyOpen ? "rotate-90" : ""}`}>
              <Icon name="chevron" size={20} />
            </span>
          </span>
        </button>
        {historyOpen && rows ? (
          rows.length ? (
            <ul className="m-0 list-none border-t border-line px-5 py-0">
              {rows.map((r, i) => (
                <li key={r.event_pda} className={i < rows.length - 1 ? "border-b border-line" : ""}>
                  <Link transitionTypes={FORWARD} href={`/e/${r.event_pda}/result`} className="flex items-center justify-between gap-3 py-3 text-ink no-underline">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-[650]">{r.title}</span>
                      <span className="block text-[13px] text-quiet">
                        {r.at ? `${fmtDayShort(r.at)} · ` : ""}
                        {r.outcome === "attended" ? "came" : r.outcome === "no_show" ? "didn't come" : "refunded"}
                      </span>
                    </span>
                    <span className={`shrink-0 text-[15px] font-[750] tabular-nums ${r.outcome === "no_show" ? "text-danger" : r.outcome === "attended" ? "text-signal" : "text-quiet"}`}>
                      {r.outcome === "no_show" ? `−${formatUsdc(r.deposit)}` : r.outcome === "attended" ? `+${formatUsdc(r.payout - r.deposit)}` : "0.00"}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <p className="m-0 border-t border-line px-5 py-4 text-[14px] text-quiet">Your events show up here once their hosts settle them.</p>
          )
        ) : null}
      </Card>

      <SettingsSheet
        open={settings}
        onClose={() => setSettings(false)}
        initialName={me.name ?? ""}
        onSave={async (n) => {
          if (!signMessage) throw new Error("This wallet can't sign messages, so the name can't be saved.");
          await saveDisplayName(publicKey, signMessage, n);
          await refresh();
        }}
        onDisconnect={() => {
          setSettings(false);
          void disconnect();
        }}
      />
      <FloatingNav />
    </div>
  );
}

function Stat({ value, label, divider, accent }: { value: string; label: string; divider?: boolean; accent?: boolean }) {
  return (
    <div className={divider ? "border-l border-line" : ""}>
      <div className={`text-[30px] font-extrabold leading-none tabular-nums ${accent ? "text-signal" : ""}`} style={{ fontStretch: "125%" }}>
        {value}
      </div>
      <div className="mt-1.5 text-[14px] text-quiet">{label}</div>
    </div>
  );
}

function SettingsSheet({
  open,
  onClose,
  initialName,
  onSave,
  onDisconnect,
}: {
  open: boolean;
  onClose: () => void;
  initialName: string;
  onSave: (name: string) => Promise<void>;
  onDisconnect: () => void;
}) {
  const [name, setName] = useState(initialName);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const trimmed = name.trim();

  async function save() {
    setPending(true);
    setError(null);
    setSaved(false);
    try {
      await onSave(trimmed);
      setSaved(true);
    } catch (e) {
      setError(saveNameError(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} titleId="settings-title" closeButton>
      <h2 id="settings-title" className="m-0 mt-4 text-[22px] font-extrabold" style={{ fontStretch: "118%" }}>
        Settings
      </h2>
      <label className="mt-5 block text-[14px] font-[650]" htmlFor="display-name">
        Your name
      </label>
      <p className="m-0 mt-0.5 text-[13.5px] text-quiet">Hosts see it on the guest list and at the door.</p>
      <input
        id="display-name"
        value={name}
        maxLength={40}
        onChange={(e) => {
          setName(e.target.value);
          setSaved(false);
        }}
        autoComplete="name"
        className="mt-2 h-[52px] w-full rounded-[16px] bg-ground px-4 text-[17px] outline-none focus:shadow-[inset_0_0_0_2px_var(--color-ink)]"
      />
      {error ? (
        <p role="alert" className="m-0 mt-2 text-[14px] text-danger">
          {error}
        </p>
      ) : saved ? (
        <p role="status" className="m-0 mt-2 text-[14px] text-signal">
          Saved.
        </p>
      ) : (
        <p className="m-0 mt-2 text-[13px] text-quiet">Your wallet asks you to sign a short message. It costs nothing.</p>
      )}
      <Button block className="mt-4" pending={pending} pendingLabel="Saving…" disabled={!trimmed || trimmed === initialName} onClick={() => void save()}>
        Save name
      </Button>
      <Button block variant="secondary" className="mt-3" onClick={onDisconnect}>
        Disconnect wallet
      </Button>
    </Sheet>
  );
}
