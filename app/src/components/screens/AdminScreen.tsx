"use client";
// admin.png: treasury, no-show fee (capped at 10 % by the program), smallest deposit that
// counts toward bands, and verified hosts. Only for the wallet in config.admin.
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import { useCallback, useEffect, useState } from "react";
import { Card, EmptyState, ErrorNote, Skeleton } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LogoMark } from "@/components/ui/Logo";
import { configChanges, FEE_STEP_BPS, hasChanges, MAX_FEE_BPS, saveConfig, setHostVerified } from "@/lib/admin/config";
import { formatUsdc } from "@/lib/money";
import { fetchConfig, type ConfigAccount } from "@/lib/solana/accounts";
import { explainError, type Explained } from "@/lib/solana/errors";
import { getReadonlyProgram } from "@/lib/solana/program";
import { TxError } from "@/lib/solana/tx";
import { getSupabase } from "@/lib/supabase/browser";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";
import { shortAddress } from "@/lib/wallet/connectFlow";

type Host = { host: PublicKey; verified: boolean; name: string | null; events: number };
type Loaded = { config: ConfigAccount; treasury: bigint; settled: number; hosts: Host[] };

const SWATCH = ["#3A2BFF", "#FFD60A", "#FF6B2C", "#17153B"];

async function load(connection: ReturnType<typeof useConnection>["connection"]): Promise<Loaded> {
  const config = await fetchConfig();
  const sb = getSupabase();
  const [treasury, profiles, settled, events] = await Promise.all([
    connection.getTokenAccountBalance(config.treasury).then((b) => BigInt(b.value.amount)).catch(() => 0n),
    getReadonlyProgram().account.hostProfile.all(),
    sb ? sb.from("event_summaries").select("event_pda", { count: "exact", head: true }).gt("fee", 0) : Promise.resolve({ count: 0 }),
    sb ? sb.from("events").select("host") : Promise.resolve({ data: [] as { host: string }[] }),
  ]);
  const counts = new Map<string, number>();
  for (const e of (events.data ?? []) as { host: string }[]) counts.set(e.host, (counts.get(e.host) ?? 0) + 1);
  const names = new Map<string, string>();
  const wallets = profiles.map((p) => p.account.host.toBase58());
  if (sb && wallets.length) {
    const { data } = await sb.from("profiles").select("wallet,display_name").in("wallet", wallets);
    for (const r of data ?? []) names.set(r.wallet as string, r.display_name as string);
  }
  const hosts = profiles
    .map((p) => {
      const w = p.account.host.toBase58();
      return { host: p.account.host, verified: p.account.verified, name: names.get(w) ?? null, events: counts.get(w) ?? 0 };
    })
    .sort((a, b) => Number(b.verified) - Number(a.verified) || b.events - a.events);
  return { config, treasury, settled: settled.count ?? 0, hosts };
}

export function AdminScreen() {
  const wallet = useWallet();
  const { connection } = useConnection();
  const flow = useConnectFlow();
  const [data, setData] = useState<Loaded | null>(null);
  const [loadError, setLoadError] = useState<unknown>(null);
  const [fee, setFee] = useState<number | null>(null);
  const [minDeposit, setMinDeposit] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState<string | null>(null);
  const [txError, setTxError] = useState<Explained | null>(null);
  const [saved, setSaved] = useState(false);

  const reload = useCallback(async () => {
    try {
      setData(await load(connection));
      setLoadError(null);
    } catch (e) {
      setLoadError(e);
    }
  }, [connection]);

  useEffect(() => {
    let cancelled = false;
    load(connection).then(
      (d) => !cancelled && setData(d),
      (e) => !cancelled && setLoadError(e),
    );
    return () => {
      cancelled = true;
    };
  }, [connection]);

  const top = (
    <div className="flex items-center justify-between px-5 pt-5">
      <div className="flex items-center gap-2.5">
        <LogoMark size={30} />
        <h1 className="m-0 text-[30px] font-extrabold" style={{ fontStretch: "125%" }}>
          Admin
        </h1>
      </div>
      {wallet.publicKey ? <span className="rounded-full bg-white px-3.5 py-1.5 text-[14px] font-[650]">{shortAddress(wallet.publicKey.toBase58())}</span> : null}
    </div>
  );

  if (loadError) {
    return (
      <main className="mx-auto min-h-dvh web:max-w-[430px]">
        {top}
        <div className="m-4">
          <ErrorNote {...explainError(loadError)} onRetry={() => void reload()} />
        </div>
      </main>
    );
  }
  if (!wallet.publicKey) {
    return (
      <main className="mx-auto min-h-dvh web:max-w-[430px]">
        {top}
        <div className="m-4">
          <EmptyState line="Connect the ShowUp admin wallet." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
      </main>
    );
  }
  if (!data) {
    return (
      <main className="mx-auto min-h-dvh web:max-w-[430px]" role="status" aria-busy="true" aria-label="Loading admin">
        {top}
        <Skeleton className="mx-4 mt-5 h-36 rounded-[28px]" />
        <Skeleton className="mx-4 mt-4 h-36 rounded-[28px]" />
      </main>
    );
  }
  if (!wallet.publicKey.equals(data.config.admin)) {
    return (
      <main className="mx-auto min-h-dvh web:max-w-[430px]">
        {top}
        <div className="m-4">
          <EmptyState line="This page is for the ShowUp admin." />
        </div>
      </main>
    );
  }

  const current = { feeBps: data.config.feeBps, minDeposit: BigInt(data.config.minReputationDeposit.toString()) };
  const feeBps = fee ?? current.feeBps;
  const minText = minDeposit ?? formatUsdc(current.minDeposit);
  const changes = configChanges(current, { feeBps, minDeposit: minText });
  const sender = wallet.sendTransaction ? { publicKey: wallet.publicKey, sendTransaction: wallet.sendTransaction } : null;

  async function save() {
    if (!sender || !hasChanges(changes)) return;
    setSaving(true);
    setTxError(null);
    setSaved(false);
    try {
      await saveConfig(sender, connection, changes);
      setFee(null);
      setMinDeposit(null);
      await reload();
      setSaved(true);
    } catch (e) {
      setTxError(e instanceof TxError ? e.explained : explainError(e));
    } finally {
      setSaving(false);
    }
  }

  async function verify(h: Host) {
    if (!sender) return;
    setVerifying(h.host.toBase58());
    setTxError(null);
    try {
      await setHostVerified(sender, connection, h.host, true);
      await reload();
    } catch (e) {
      setTxError(e instanceof TxError ? e.explained : explainError(e));
    } finally {
      setVerifying(null);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh web:max-w-[430px] flex-col pb-6">
      {top}
      <section className="mx-4 mt-5 rounded-[28px] bg-ink px-5 py-5 text-white">
        <div className="text-[15px] text-[#B9B8D6]">Treasury</div>
        <div className="mt-1 flex items-baseline gap-2.5">
          <span className="text-[56px] font-extrabold leading-none tabular-nums" style={{ fontStretch: "125%" }}>
            {formatUsdc(data.treasury)}
          </span>
          <span className="text-[20px] font-extrabold" style={{ fontStretch: "125%" }}>
            USDC
          </span>
        </div>
        <div className="mt-3 text-[15px] text-[#D6D5EA]">
          From no-show fees at {data.settled} settled {data.settled === 1 ? "event" : "events"}
        </div>
      </section>

      <Card className="mx-4 mt-4 p-5">
        <div className="flex items-baseline justify-between">
          <label htmlFor="fee" className="text-[16px] font-[750]">
            No-show fee
          </label>
          <span className="text-[34px] font-extrabold tabular-nums" style={{ fontStretch: "125%" }}>
            {feeBps / 100}%
          </span>
        </div>
        <input
          id="fee"
          type="range"
          min={0}
          max={MAX_FEE_BPS}
          step={FEE_STEP_BPS}
          value={feeBps}
          onChange={(e) => {
            setFee(Number(e.target.value));
            setSaved(false);
          }}
          aria-valuetext={`${feeBps / 100}%`}
          className="mt-3 w-full accent-signal"
        />
        <p className="m-0 mt-3 text-[14.5px] leading-[1.45] text-quiet">Taken only from no-shows&apos; deposits. The program caps it at 10%, so it can never go higher.</p>
      </Card>

      <Card className="mx-4 mt-4 flex items-center justify-between gap-4 p-5">
        <label htmlFor="min-deposit" className="text-[16px] font-[750] leading-snug">
          Smallest deposit that counts toward bands
        </label>
        <span className="flex shrink-0 items-center gap-2.5">
          <input
            id="min-deposit"
            inputMode="decimal"
            value={minText}
            onChange={(e) => {
              setMinDeposit(e.target.value);
              setSaved(false);
            }}
            className="h-[46px] w-[72px] rounded-[14px] bg-ground text-center text-[18px] font-[750] tabular-nums outline-none focus:shadow-[inset_0_0_0_2px_var(--color-ink)]"
          />
          <span className="text-[15px] font-[750]">USDC</span>
        </span>
      </Card>

      <h2 className="m-0 mt-6 px-5 text-[17px] font-[750]">Verified hosts</h2>
      <p className="m-0 mt-0.5 px-5 text-[15px] text-quiet">Only their events change attendees&apos; bands.</p>
      <ul className="m-0 mt-2 list-none px-5 py-0">
        {data.hosts.length === 0 ? <li className="py-3 text-[14px] text-quiet">No hosts yet.</li> : null}
        {data.hosts.map((h, i) => {
          const w = h.host.toBase58();
          return (
            <li key={w} className={`flex items-center gap-3 py-2.5 ${i < data.hosts.length - 1 ? "border-b border-line" : ""}`}>
              <span aria-hidden="true" className="size-10 shrink-0 rounded-[12px]" style={{ background: SWATCH[i % SWATCH.length] }} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-[650]">{h.name ?? shortAddress(w)}</span>
                <span className="block text-[14px] text-quiet">
                  {h.events} {h.events === 1 ? "event" : "events"} hosted
                </span>
              </span>
              {h.verified ? (
                <span className="flex items-center gap-1.5 text-[15px] font-[650] text-signal">
                  <Icon name="check" size={18} />
                  Verified
                </span>
              ) : (
                <Button size="sm" pending={verifying === w} pendingLabel="Verifying…" disabled={verifying !== null || saving} onClick={() => void verify(h)}>
                  Verify
                </Button>
              )}
            </li>
          );
        })}
      </ul>

      <div className="mt-auto px-4 pt-8">
        {txError ? (
          <p role="alert" className="m-0 mb-3 text-[14px] text-danger">
            <span className="font-[650]">{txError.title}</span> {txError.action}
          </p>
        ) : changes.error ? (
          <p role="alert" className="m-0 mb-3 text-[14px] text-danger">
            {changes.error}
          </p>
        ) : saved ? (
          <p role="status" className="m-0 mb-3 text-[14px] text-signal">
            Saved on chain.
          </p>
        ) : null}
        <Button block pending={saving} disabled={!hasChanges(changes) || verifying !== null} onClick={() => void save()}>
          Save changes
        </Button>
      </div>
    </main>
  );
}
