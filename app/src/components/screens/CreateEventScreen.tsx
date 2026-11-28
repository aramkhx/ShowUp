"use client";
// create-event.png (+ banner-blue / banner-gold): Luma import, banner picker with live
// preview, details, deposit with what each band locks, cancellation, Create event.
import { BACK } from "@/components/motion/PageTransition";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import type { PublicKey } from "@solana/web3.js";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { BAND_BG } from "@/components/ui/Band";
import { EmptyState, ErrorNote } from "@/components/ui/Bits";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Banner, POSTER, type PosterColor } from "@/components/ui/Poster";
import type { CopiedField, LumaImport } from "@/lib/api/luma";
import { dayOfMonth, fmtDayTime, nowSec } from "@/lib/format";
import { checkPhoto, createEventTx, saveDetails, uploadBanner } from "@/lib/host/create";
import { CANCEL_OPTIONS, schedule, splitPlace, unixToLocal, validate, type CreateForm } from "@/lib/host/form";
import { formatUsdc, tierDeposit, TIER_LABEL, type Tier } from "@/lib/money";
import { fetchConfig, fetchHostProfile } from "@/lib/solana/accounts";
import { explainError } from "@/lib/solana/errors";
import { randomEventId } from "@/lib/solana/pdas";
import { TxError } from "@/lib/solana/tx";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

type BannerChoice = { kind: "photo" } | { kind: "poster"; color: PosterColor };
type Photo = { file: File; url: string } | { sourceUrl: string; url: string };
type Stage = "idle" | "creating" | "uploading" | "saving";

const CHIP_LABEL: { [c in CopiedField]: string } = { name: "Name", date: "Date", place: "Place", about: "About", cover: "Cover" };
const INPUT =
  "h-[52px] w-full min-w-0 rounded-[14px] border-0 bg-white px-3.5 text-[16px] text-ink outline-none focus:shadow-[0_0_0_2px_#3A2BFF] web:shadow-[inset_0_0_0_1.5px_var(--color-line)] web:focus:shadow-[0_0_0_2px_#3A2BFF]";
const LABEL = "mb-1.5 block text-[14px] font-[650]";
const TIERS: Tier[] = ["trusted", "reliable", "new", "flaky"];

function defaultForm(): CreateForm {
  const d = new Date(Date.now() + 7 * 86400_000);
  const { date } = unixToLocal(Math.floor(d.getTime() / 1000));
  return { title: "", date, start: "19:00", end: "21:00", place: "", description: "", capacity: 50, deposit: "5.00", cancelHours: 24 };
}

export function CreateEventScreen() {
  const router = useRouter();
  const { publicKey, signMessage, sendTransaction } = useWallet();
  const { connection } = useConnection();
  const flow = useConnectFlow();

  const [form, setForm] = useState<CreateForm>(defaultForm);
  const [choice, setChoice] = useState<BannerChoice>({ kind: "poster", color: "blue" });
  const [photo, setPhoto] = useState<Photo | null>(null);
  const [focusY, setFocusY] = useState(0.5);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const [stage, setStage] = useState<Stage>("idle");
  const [submitError, setSubmitError] = useState<{ title: string; action: string } | null>(null);
  const created = useRef<PublicKey | null>(null);
  const [hostInfo, setHostInfo] = useState<{ verified: boolean; minRep: bigint } | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fetchConfig(), publicKey ? fetchHostProfile(publicKey) : Promise.resolve(null)]).then(
      ([config, hp]) => !cancelled && setHostInfo({ verified: Boolean(hp?.verified), minRep: BigInt(config.minReputationDeposit.toString()) }),
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [publicKey]);

  const set = <K extends keyof CreateForm>(k: K, v: CreateForm[K]) => setForm((f) => ({ ...f, [k]: v }));
  const v = useMemo(() => validate(form, nowSec()), [form]);
  const s = schedule(form);
  const base = v.base ?? 0n;
  const title = form.title.trim() || "Your event";
  const pending = stage !== "idle";

  if (!publicKey) {
    return (
      <Page>
        <div className="mx-4 mt-4">
          <EmptyState line="Connect the wallet you'll host with." action={<Button size="md" onClick={flow.open}>Connect wallet</Button>} />
        </div>
      </Page>
    );
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    setPhotoError(null);
    const problem = await checkPhoto(file);
    if (problem) {
      setPhotoError(problem);
      return;
    }
    setPhoto({ file, url: URL.createObjectURL(file) });
    setChoice({ kind: "photo" });
    setFocusY(0.5);
  }

  function applyImport(r: LumaImport) {
    setForm((f) => {
      const next = { ...f };
      if (r.title) next.title = r.title;
      if (r.start) {
        const a = unixToLocal(r.start);
        next.date = a.date;
        next.start = a.time;
        next.end = r.end ? unixToLocal(r.end).time : f.end;
      }
      if (r.place) next.place = [r.place, r.place_detail].filter(Boolean).join(", ");
      if (r.description) next.description = r.description;
      return next;
    });
    if (r.cover_image_url) {
      setPhoto({ sourceUrl: r.cover_image_url, url: r.cover_image_url });
      setChoice({ kind: "photo" });
      setFocusY(0.5);
    }
  }

  async function submit() {
    setTouched(true);
    setSubmitError(null);
    if (Object.keys(v.errors).length || !v.schedule || !v.base || !publicKey || !signMessage) {
      if (!signMessage) setSubmitError({ title: "This wallet can't sign messages.", action: "ShowUp needs that to save your event's details. Try another wallet." });
      return;
    }
    try {
      // 1. The event on chain (skipped on a retry after it already succeeded).
      if (!created.current) {
        setStage("creating");
        created.current = await createEventTx({ publicKey, sendTransaction }, connection, {
          eventId: randomEventId(),
          base: v.base,
          capacity: form.capacity,
          startTs: v.schedule.startTs,
          cancelDeadline: v.schedule.cancelDeadline,
          endTs: v.schedule.endTs,
        });
      }
      const event = created.current;
      // 2. The banner, if a photo was picked.
      let banner_url: string | null = null;
      if (choice.kind === "photo" && photo) {
        setStage("uploading");
        banner_url = await uploadBanner(
          "file" in photo ? { wallet: publicKey, signMessage, event, file: photo.file } : { wallet: publicKey, signMessage, event, sourceUrl: photo.sourceUrl },
        );
      }
      // 3. The details everyone sees.
      setStage("saving");
      const place = splitPlace(form.place);
      await saveDetails({
        wallet: publicKey,
        signMessage,
        event,
        details: {
          title: form.title.trim(),
          description: form.description.trim(),
          place: place.place,
          place_detail: place.place_detail,
          doors_at: null,
          ends_at: new Date(v.schedule.endTs * 1000).toISOString(),
          banner_url,
          banner_focus_y: focusY,
          poster_color: choice.kind === "poster" ? choice.color : "blue",
          luma_url: null,
        },
      });
      router.push(`/host/${event.toBase58()}`);
    } catch (e) {
      const ex = e instanceof TxError ? e.explained : explainError(e);
      setSubmitError(
        created.current
          ? { title: "Your event is on chain, but its details weren't saved.", action: `${String((e as Error)?.message ?? ex.title)} Tap Create event again to finish.` }
          : ex,
      );
      setStage("idle");
    }
  }

  const err = touched ? v.errors : {};
  const pendingLabel = stage === "creating" ? "Confirming…" : stage === "uploading" ? "Uploading banner…" : "Saving details…";
  const day = s ? dayOfMonth(s.startTs) : 16;
  const eligible = hostInfo ? hostInfo.verified && base >= hostInfo.minRep : null;

  return (
    <Page>
      <div className="web:mt-6 web:flex web:flex-col web:gap-5 wide:grid wide:grid-cols-[minmax(0,1fr)_400px] wide:items-start wide:gap-10">
      <div className="web:flex web:flex-col web:gap-5">
      <LumaCard onImported={applyImport} />

      <section className="mx-4 mt-5 web:mx-0 web:mt-0 web:rounded-[28px] web:bg-white web:p-[26px]" aria-labelledby="banner-label">
        <div className="flex items-baseline justify-between px-0.5">
          <h2 id="banner-label" className="m-0 text-[15px] font-bold web:text-[19px] web:font-extrabold">
            Banner
          </h2>
          <div className="text-[13px] text-quiet">Your event page and Explore</div>
        </div>
        <BannerPreview
          choice={choice}
          photoUrl={photo?.url ?? null}
          focusY={focusY}
          onFocus={setFocusY}
          day={day}
          title={title}
          when={s ? fmtDayTime(s.startTs) : ""}
          onChangePhoto={() => document.getElementById("banner-file")?.click()}
        />
        <div role="radiogroup" aria-label="Banner" className="mt-3 flex items-center gap-2.5">
          {photo ? (
            <Choice checked={choice.kind === "photo"} label="Your photo" onSelect={() => setChoice({ kind: "photo" })}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={photo.url} alt="" className="absolute inset-0 h-full w-full object-cover" />
            </Choice>
          ) : null}
          {(["blue", "gold", "night"] as const).map((c) => (
            <Choice key={c} checked={choice.kind === "poster" && choice.color === c} label={`${c === "night" ? "Ink" : c[0].toUpperCase() + c.slice(1)} poster`} onSelect={() => setChoice({ kind: "poster", color: c })}>
              <span aria-hidden="true" className="absolute inset-0" style={{ background: POSTER[c].bg }} />
              <span aria-hidden="true" className="absolute -left-1.5 -right-1.5 top-3.5 h-[7px] rotate-[-8deg]" style={{ background: POSTER[c].stripe }} />
              <span aria-hidden="true" className="type-band absolute -top-1.5 right-1 text-[44px] leading-none" style={{ color: c === "gold" ? "rgba(23,21,59,0.22)" : "rgba(255,255,255,0.3)" }}>
                {day}
              </span>
            </Choice>
          ))}
          <label
            htmlFor="banner-file"
            className="flex h-11 w-[62px] shrink-0 cursor-pointer items-center justify-center rounded-[13px] border-[1.5px] border-dashed border-[#A9A8C0] text-ink"
          >
            <Icon name="plus" />
            <span className="sr-only">Upload a new photo</span>
          </label>
          <input id="banner-file" type="file" accept="image/jpeg,image/png" className="sr-only" onChange={(e) => void onPhoto(e.target.files?.[0])} />
        </div>
        <p className="m-0 mx-0.5 mt-2.5 text-[13px] leading-[1.4] text-quiet">
          {choice.kind === "photo"
            ? "Looks sharpest at 1200 × 675 or bigger. Drag the photo to choose what shows."
            : "No photo needed. We print your date and event name in ShowUp style."}
        </p>
        {photoError ? (
          <div className="mt-3">
            <ErrorNote title="That photo won't work." action={photoError} />
          </div>
        ) : null}
      </section>

      <section className="mx-4 mt-5 flex flex-col gap-3.5 web:mx-0 web:mt-0 web:rounded-[28px] web:bg-white web:p-[26px]" aria-label="Details">
        <h2 className="m-0 hidden text-[19px] font-extrabold web:block">Details</h2>
        <Field label="Event name" id="ev-name" error={err.title}>
          <input id="ev-name" className={INPUT} value={form.title} maxLength={80} onChange={(e) => set("title", e.target.value)} />
        </Field>
        <div className="grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-2">
          <Field label="Date" id="ev-date">
            <input id="ev-date" type="date" className={`${INPUT} px-2.5`} value={form.date} onChange={(e) => set("date", e.target.value)} />
          </Field>
          <Field label="Starts" id="ev-start">
            <input id="ev-start" type="time" className={`${INPUT} px-2.5`} value={form.start} onChange={(e) => set("start", e.target.value)} />
          </Field>
          <Field label="Ends" id="ev-end">
            <input id="ev-end" type="time" className={`${INPUT} px-2.5`} value={form.end} onChange={(e) => set("end", e.target.value)} />
          </Field>
        </div>
        {err.when ? <FieldError text={err.when} /> : null}
        <Field label="Place" id="ev-place" error={err.place}>
          <input id="ev-place" className={INPUT} value={form.place} placeholder="Room 204, Engineering faculty" onChange={(e) => set("place", e.target.value)} />
        </Field>
        <Field label="About (optional)" id="ev-about">
          <textarea id="ev-about" rows={3} className={`${INPUT} h-auto py-3`} value={form.description} maxLength={4000} onChange={(e) => set("description", e.target.value)} />
        </Field>
        <div className="flex h-14 items-center justify-between rounded-[14px] bg-white pl-3.5 pr-2 web:shadow-[inset_0_0_0_1.5px_var(--color-line)]">
          <label htmlFor="ev-spots" className="text-[15px] font-[650]">
            Spots
          </label>
          <div className="flex items-center gap-1.5">
            <Stepper label="Fewer spots" icon="minus" onClick={() => set("capacity", Math.max(1, form.capacity - 1))} />
            <input
              id="ev-spots"
              inputMode="numeric"
              className="w-14 bg-transparent text-center text-[18px] font-extrabold outline-none"
              value={form.capacity}
              onChange={(e) => set("capacity", Number(e.target.value.replace(/\D/g, "")) || 0)}
            />
            <Stepper label="More spots" icon="plus" onClick={() => set("capacity", Math.min(10_000, form.capacity + 1))} />
          </div>
        </div>
        {err.capacity ? <FieldError text={err.capacity} /> : null}
      </section>

      <section className="mx-4 mt-5 rounded-[24px] bg-white p-[18px] web:mx-0 web:mt-0 web:rounded-[28px] web:p-[26px]" aria-label="Deposit">
        <label htmlFor="ev-deposit" className="block text-[15px] font-bold">
          Deposit
        </label>
        <div className="mt-2 flex items-baseline gap-2 border-b-2 border-ink pb-1.5">
          <input
            id="ev-deposit"
            inputMode="decimal"
            className="type-display money w-full min-w-0 bg-transparent text-[44px] outline-none"
            value={form.deposit}
            onChange={(e) => set("deposit", e.target.value)}
            onBlur={() => v.base && set("deposit", formatUsdc(v.base))}
          />
          <span className="text-[18px] font-bold">USDC</span>
        </div>
        {err.deposit ? <FieldError text={err.deposit} /> : null}
        <div className="mt-3.5 text-[13.5px] text-quiet">What each band locks</div>
        <ul className="m-0 mt-2.5 grid list-none grid-cols-4 gap-2.5 p-0">
          {TIERS.map((t) => (
            <li key={t}>
              <div className="h-2.5 rounded-[5px]" style={{ background: BAND_BG[t], boxShadow: t === "new" ? "inset 0 0 0 1.5px #A9A8C0" : undefined }} />
              <div className="money mt-2 text-[17px] font-extrabold">{formatUsdc(tierDeposit(base, t))}</div>
              <div className="text-[12.5px] text-quiet">{TIER_LABEL[t]}</div>
            </li>
          ))}
        </ul>
      </section>

      <section className="mx-4 mt-5 web:mx-0 web:mt-0 web:rounded-[28px] web:bg-white web:p-[26px]">
        <label htmlFor="ev-cancel" className={LABEL}>
          Free cancellation until
        </label>
        <div className="relative">
          <select
            id="ev-cancel"
            className={`${INPUT} appearance-none pr-10`}
            value={form.cancelHours}
            onChange={(e) => set("cancelHours", Number(e.target.value))}
          >
            {CANCEL_OPTIONS.map((o) => (
              <option key={o.hours} value={o.hours}>
                {o.label}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2">
            <Icon name="down" />
          </span>
        </div>
      </section>

      {eligible !== null ? (
        <div className="mx-4 mt-5 flex items-start gap-3 rounded-[20px] bg-[#E6E4FF] p-4 web:hidden">
          <span className="flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full bg-signal text-white">
            <Icon name="check" size={14} strokeWidth={3} />
          </span>
          <p className="m-0 text-[15px] leading-[1.45]">
            {eligible
              ? "You're a verified host, so this event counts toward everyone's band."
              : hostInfo?.verified
                ? `Deposits under ${formatUsdc(hostInfo.minRep)} USDC don't change anyone's band.`
                : "Only events from verified hosts change bands. Yours works the same in every other way."}
          </p>
        </div>
      ) : null}

      {submitError ? (
        <div className="mx-4 mt-5 web:hidden">
          <ErrorNote title={submitError.title} action={submitError.action} />
        </div>
      ) : null}

      <div className="mx-4 mt-6 web:hidden">
        <Button block pending={pending} pendingLabel={pendingLabel} onClick={() => void submit()}>
          Create event
        </Button>
        <p className="m-0 mt-3 text-center text-[13.5px] text-quiet">You never receive deposits. They stay in the event&apos;s vault.</p>
      </div>
      </div>

      <aside className="hidden web:block wide:sticky wide:top-6" aria-label="Preview and create">
        <div className="text-[14px] font-[650] text-quiet">How it looks in Explore</div>
        <div className="mt-2.5 rounded-[26px] bg-white px-2.5 pb-[18px] pt-2.5">
          <Banner
            color={choice.kind === "poster" ? choice.color : "blue"}
            day={day}
            photoUrl={choice.kind === "photo" ? (photo?.url ?? null) : null}
            focusY={focusY}
            numeralSize={220}
            numeralTop={-36}
            stripeTop="40px"
            stripeHeight={22}
            className="h-[180px] rounded-[18px]"
          />
          <div className="flex flex-col gap-1 px-2 pt-3.5">
            <div className="text-[14px] font-semibold text-signal">{s ? fmtDayTime(s.startTs) : "Pick a date"}</div>
            <div className="truncate text-[21px] font-extrabold leading-[1.15]" style={{ fontStretch: "112%" }}>
              {title || "Your event"}
            </div>
            <div className="truncate text-[14px] text-quiet">{form.place || "Where it is"}</div>
            <div className="mt-2 flex items-center justify-between gap-2 pt-1.5">
              <span className="money flex h-[30px] items-center rounded-[15px] bg-ground px-3 text-[14px] font-bold">From {formatUsdc(tierDeposit(base, "trusted"))} USDC</span>
              <span className="text-[14px] text-quiet">{form.capacity} spots</span>
            </div>
          </div>
        </div>
        <ul className="m-0 mt-4 flex list-none flex-col gap-3 rounded-[24px] bg-[#E6E4FF] p-5 text-[15px] leading-[1.4]">
          {[
            eligible === null
              ? "Checking whether this event counts toward bands…"
              : eligible
                ? "You're a verified host, so this event builds attendees' bands."
                : hostInfo?.verified
                  ? `Deposits under ${formatUsdc(hostInfo.minRep)} USDC don't change anyone's band.`
                  : "Only events from verified hosts change bands. Yours works the same in every other way.",
            "Deposits stay in the event's vault. You never receive them.",
            "Your door scanner gets its own key, so check-in has no wallet pop-ups.",
          ].map((t) => (
            <li key={t} className="flex items-start gap-3">
              <span className="mt-0.5 shrink-0 text-signal">
                <Icon name="check" size={18} strokeWidth={2.6} />
              </span>
              {t}
            </li>
          ))}
        </ul>
        {submitError ? (
          <div className="mt-4">
            <ErrorNote title={submitError.title} action={submitError.action} />
          </div>
        ) : null}
        <Button block className="mt-4" pending={pending} pendingLabel={pendingLabel} onClick={() => void submit()}>
          Create event
        </Button>
      </aside>
      </div>
    </Page>
  );
}

function Page({ children }: { children: ReactNode }) {
  return (
    <main className="mx-auto min-h-dvh pb-16 web:max-w-[1200px] web:px-8">
      <div className="flex h-14 items-center gap-1 px-2 web:h-auto web:px-0 web:pt-4">
        <Link transitionTypes={BACK} href="/host" aria-label="Close" className="flex h-11 w-11 items-center justify-center text-ink web:hidden">
          <Icon name="close" />
        </Link>
        <h1 className="type-display m-0 text-[20px] web:text-[52px] web:leading-none web:tracking-[-1px]" style={{ fontStretch: "115%" }}>
          New event
        </h1>
      </div>
      {children}
    </main>
  );
}

function LumaCard({ onImported }: { onImported: (r: LumaImport) => void }) {
  const [url, setUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState<CopiedField[]>([]);

  async function run() {
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/luma", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ url }) });
      const body = (await res.json().catch(() => ({}))) as LumaImport & { error?: string };
      if (!res.ok) throw new Error(body.error ?? "Couldn't import that page.");
      setCopied(body.copied);
      onImported(body);
    } catch (e) {
      setError(String((e as Error).message));
      setCopied([]);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="relative mx-4 mt-2 overflow-hidden rounded-[26px] bg-ink p-5 text-white web:mx-0 web:mt-0 web:rounded-[28px] web:p-7" aria-label="Import from Luma">
      <div aria-hidden="true" className="type-band absolute -right-[70px] -top-1 flex h-[22px] w-40 rotate-[-24deg] items-center rounded-[11px] bg-band-reliable pl-[22px] text-[12px] text-ink">
        ShowUp
      </div>
      <div aria-hidden="true" className="absolute -right-16 top-[26px] h-[22px] w-[120px] rotate-[-24deg] rounded-[11px] bg-band-trusted" />
      <div className="relative max-w-[230px] web:max-w-[420px]">
        <div className="text-[13.5px] font-[650] text-band-trusted">Already on Luma?</div>
        <label htmlFor="luma-url" className="type-display mt-1 block text-[22px] leading-[1.08] web:text-[30px]" style={{ fontStretch: "115%" }}>
          Bring your event over in one paste
        </label>
      </div>
      <form
        className="relative mt-4 flex h-14 items-center gap-2.5 rounded-[17px] bg-white pl-3.5 pr-1.5"
        onSubmit={(e) => {
          e.preventDefault();
          if (url.trim()) void run();
        }}
      >
        <span className="text-quiet">
          <Icon name="link" size={18} />
        </span>
        <input
          id="luma-url"
          type="text"
          inputMode="url"
          placeholder="lu.ma/your-event"
          className="h-full min-w-0 flex-1 bg-transparent text-[15.5px] text-ink outline-none"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
        />
        <Button type="submit" size="sm" className="rounded-[13px]" pending={pending} pendingLabel="Importing…">
          Import
        </Button>
      </form>
      {error ? <p className="relative m-0 mt-3 text-[14px] text-[#FFB4B4]">{error}</p> : null}
      {copied.length ? (
        <>
          <div className="relative mt-4 text-[13px] text-[#B9B8D6]">Copied over</div>
          <ul className="relative m-0 mt-2 grid list-none grid-cols-5 gap-1.5 p-0">
            {copied.map((c) => (
              <li key={c} className="flex h-[30px] items-center justify-center gap-1 whitespace-nowrap rounded-[15px] bg-white/10 text-[12.5px] font-semibold">
                <span className="text-band-trusted">
                  <Icon name="check" size={13} strokeWidth={3} />
                </span>
                {CHIP_LABEL[c]}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}

function BannerPreview(p: {
  choice: BannerChoice;
  photoUrl: string | null;
  focusY: number;
  onFocus: (y: number) => void;
  day: number;
  title: string;
  when: string;
  onChangePhoto: () => void;
}) {
  const drag = useRef<{ y: number; focus: number } | null>(null);
  const photo = p.choice.kind === "photo" && p.photoUrl;
  const color: PosterColor = p.choice.kind === "poster" ? p.choice.color : "night";
  const textStyle: CSSProperties = { color: photo || color !== "gold" ? "#FFFFFF" : "#17153B" };
  return (
    <div
      className={`relative mt-2.5 h-[212px] overflow-hidden rounded-[26px] ${photo ? "cursor-grab touch-none active:cursor-grabbing" : ""}`}
      onPointerDown={(e) => {
        if (!photo) return;
        drag.current = { y: e.clientY, focus: p.focusY };
        (e.target as HTMLElement).setPointerCapture?.(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!drag.current) return;
        const next = drag.current.focus - (e.clientY - drag.current.y) / 212;
        p.onFocus(Math.min(1, Math.max(0, next)));
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
    >
      <Banner
        color={color}
        day={p.day}
        photoUrl={photo ? p.photoUrl : null}
        focusY={p.focusY}
        numeralSize={250}
        numeralTop={-30}
        stripeTop="34%"
        stripeRotate={-8}
        stripeHeight={30}
        className="h-full"
      >
        <div className="absolute inset-x-[18px] bottom-4" style={textStyle}>
          <div className="text-[13px] font-semibold opacity-90">{p.when}</div>
          <div className="type-display mt-0.5 truncate text-[30px] leading-none tracking-[-0.6px]">{p.title}</div>
        </div>
      </Banner>
      {photo ? (
        <div className="absolute inset-x-3 top-3 flex justify-between">
          <span className="flex h-8 items-center gap-1.5 rounded-2xl bg-[rgba(15,14,42,0.55)] pl-2.5 pr-3 text-[12.5px] font-semibold text-white">
            <Icon name="move" size={14} />
            Drag to reposition
          </span>
          <button type="button" onClick={p.onChangePhoto} className="flex h-8 items-center gap-1.5 rounded-2xl bg-white pl-2.5 pr-3 text-[13px] font-bold text-ink">
            <Icon name="camera" size={15} />
            Change photo
          </button>
        </div>
      ) : null}
    </div>
  );
}

function Choice({ checked, label, onSelect, children }: { checked: boolean; label: string; onSelect: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-label={label}
      onClick={onSelect}
      className="relative h-11 w-[62px] shrink-0 overflow-hidden rounded-[13px]"
      style={{ boxShadow: checked ? "0 0 0 3px #EEF0F5, 0 0 0 5px #17153B" : "none" }}
    >
      {children}
    </button>
  );
}

function Field({ label, id, error, children }: { label: string; id: string; error?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className={LABEL}>
        {label}
      </label>
      {children}
      {error ? <FieldError text={error} /> : null}
    </div>
  );
}

function FieldError({ text }: { text: string }) {
  return <p role="alert" className="m-0 mt-1.5 text-[14px] text-danger">{text}</p>;
}

function Stepper({ label, icon, onClick }: { label: string; icon: "plus" | "minus"; onClick: () => void }) {
  return (
    <button type="button" aria-label={label} onClick={onClick} className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-ground text-ink">
      <Icon name={icon} />
    </button>
  );
}
