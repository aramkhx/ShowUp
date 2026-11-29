"use client";
import { useState, type ReactNode } from "react";
import { BandChip, Wristband } from "@/components/ui/Band";
import { Amount, Avatar, Card, EmptyState, ErrorNote, GoingDots, Skeleton, WalletTile } from "@/components/ui/Bits";
import { DoorCamera } from "@/components/door/DoorCamera";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { FloatingNav, TopNav } from "@/components/ui/Nav";
import { Banner, PosterThumb, type PosterColor } from "@/components/ui/Poster";
import { Sheet } from "@/components/ui/Sheet";
import { Stamp } from "@/components/ui/Stamp";
import { TicketTag } from "@/components/ui/TicketTag";
import type { Tier } from "@/lib/money";

const TIERS: Tier[] = ["trusted", "reliable", "new", "flaky"];
const LOCKS: { [t in Tier]: string } = {
  trusted: "5+ events, 95% show rate. Locks 25%",
  reliable: "3+ events, 80% show rate. Locks 50%",
  new: "No history yet. Locks 100%",
  flaky: "Show rate under 50%. Locks 150%",
};
// A stand-in icon for the tile demo only (real tiles use wallet.adapter.icon).
const DEMO_ICON =
  "data:image/svg+xml;utf8," +
  encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 44 44"><rect width="44" height="44" fill="#ab9ff2"/><circle cx="22" cy="22" r="10" fill="#fff"/></svg>');

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="mb-4 text-[16px] font-bold">{title}</h2>
      {children}
    </section>
  );
}

function FakeQr() {
  const cells = Array.from({ length: 21 * 21 }, (_, i) => ((i * 7919) % 13) % 3 === 0);
  return (
    <div role="img" aria-label="Example check-in code" className="grid h-[220px] w-[220px]" style={{ gridTemplateColumns: "repeat(21, 1fr)" }}>
      {cells.map((on, i) => (
        <div key={i} style={{ background: on ? "#17153B" : "transparent" }} />
      ))}
    </div>
  );
}

/** Door camera on its own (dev page): used by the camera e2e test with Chrome's fake webcam. */
function CameraDemo() {
  const [on, setOn] = useState(false);
  const [code, setCode] = useState<string | null>(null);
  return (
    <div className="rounded-[24px] bg-night pb-6 pt-1 text-white">
      {on ? (
        <DoorCamera paused={false} onCode={setCode} />
      ) : (
        <div className="flex justify-center pt-6">
          <Button variant="light" size="md" onClick={() => setOn(true)}>
            Start camera
          </Button>
        </div>
      )}
      <p data-testid="kit-camera-code" className="m-0 mt-4 text-center text-[14px] text-[#B9B8D6]">
        {code ?? "No code read yet"}
      </p>
    </div>
  );
}

export function Kit() {
  const [sheet, setSheet] = useState(false);
  const [pending, setPending] = useState(false);

  return (
    <div className="min-h-dvh pb-32">
      <TopNav right={<BandChip tier="reliable" />} />
      <main className="mx-auto max-w-[1200px] px-8">
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div>
            <Logo size={64} />
            <p className="mt-4 text-[32px] font-bold" style={{ fontStretch: "112%" }}>
              Say you&apos;ll come. Then come.
            </p>
          </div>
          <p className="max-w-[430px] text-[17px] leading-normal text-quiet">
            Component gallery (dev only). Compare with design/brand.png.
          </p>
        </div>

        <Section title="Wristbands">
          <div className="flex flex-col gap-3.5">
            {TIERS.map((t, i) => (
              <Wristband
                key={t}
                tier={t}
                rotate={[-0.8, 0.5, -0.4, 0.7][i]}
                label={<span style={{ display: "inline-block", width: 150 }}>{t[0].toUpperCase() + t.slice(1)}</span>}
                trailing={<span className="shrink-0 text-[17px] font-[650]">{LOCKS[t]}</span>}
              />
            ))}
          </div>
        </Section>

        <div className="grid gap-10 min-[900px]:grid-cols-3">
          <Section title="Type: Archivo, one family, three widths">
            <div className="type-display money text-[54px] leading-none">2.50 USDC</div>
            <div className="mt-1 text-[13px] text-quiet">Display and money: width 125, weight 800</div>
            <div className="type-band mt-[18px] text-[40px] leading-none">Trusted ShowUp Reliable</div>
            <div className="mt-1 text-[13px] text-quiet">Band print: width 62, weight 700–800</div>
            <div className="mt-[18px] text-[17px] leading-[1.45]">Show up and it all comes back, plus a share of no-show deposits.</div>
            <div className="mt-1 text-[13px] text-quiet">Text: width 100, weight 400–650</div>
          </Section>

          <Section title="Pieces">
            <div className="flex flex-col items-start gap-3">
              <Button>RSVP for 2.50 USDC</Button>
              <Button variant="secondary" size="md">
                Cancel RSVP
              </Button>
              <div className="mt-1.5 flex items-center gap-[22px]">
                <BandChip tier="reliable" />
                <Stamp kind="in" sub="18:42" size={96} />
              </div>
            </div>
          </Section>

          <Section title="Chips">
            <div className="flex flex-wrap gap-2">
              {TIERS.map((t) => (
                <BandChip key={t} tier={t} />
              ))}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {TIERS.map((t) => (
                <BandChip key={t} tier={t} size="sm" dot={false} />
              ))}
            </div>
          </Section>
        </div>

        <Section title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="money">Settle everyone</Button>
            <Button variant="destructive">Cancel and refund 2.50 USDC</Button>
            <Button variant="secondary" icon={<Icon name="copy" />}>
              Copy my wallet address
            </Button>
            <Button variant="ghost">Not now</Button>
            <Button pending={pending} onClick={() => setPending(true)}>
              Confirm in your wallet
            </Button>
            <Button variant="soft" onClick={() => setPending(false)}>
              Reset pending
            </Button>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-[24px] bg-night p-4">
            <Button variant="light" icon={<Icon name="wallet" />}>
              Connect wallet
            </Button>
            <Button variant="outline-light">Cancel RSVP and get 2.50 back</Button>
          </div>
        </Section>

        <Section title="Posters and banners">
          <div className="grid gap-4 min-[760px]:grid-cols-3">
            {(["blue", "gold", "night"] as PosterColor[]).map((c) => (
              <Banner key={c} color={c} day={16} className="h-[236px] rounded-[26px] p-5" stripeText={["ShowUp", "Builders meetup"]}>
                <div className="absolute bottom-5 left-5">
                  <div className="text-[14px] font-semibold opacity-90">Wed 16 Dec, 19:00</div>
                  <div className="type-display text-[30px] leading-[0.95]">Builders meetup</div>
                </div>
              </Banner>
            ))}
          </div>
          <div className="mt-4 flex gap-3">
            <PosterThumb color="gold" day={12} />
            <PosterThumb color="night" day={14} />
            <PosterThumb color="blue" day={10} />
          </div>
        </Section>

        <Section title="Stamps">
          <div className="flex items-center gap-8">
            <Stamp kind="in" sub="18:42" />
            <Stamp kind="came" sub="10 Dec" />
            <Stamp kind="notIn" sub="18:44" ring="#FFFFFF" />
          </div>
        </Section>

        <Section title="Ticket tag">
          <div className="flex justify-center rounded-[28px] bg-night py-10">
            <TicketTag
              footer={
                <div className="flex justify-between gap-2.5 text-[13px] leading-[1.35]">
                  <div>
                    <div className="font-bold">Anchor Night</div>
                    <div className="text-quiet">Thu 10 Dec, 18:30</div>
                  </div>
                  <div className="text-right">
                    <div className="font-bold">Room 204</div>
                    <div className="text-quiet">2.50 USDC locked</div>
                  </div>
                </div>
              }
            >
              <FakeQr />
              <div className="mt-4 flex items-baseline justify-between">
                <div className="text-[16px] font-bold">Sara Mensah</div>
                <div className="text-[13px] text-quiet">New code in 12 s</div>
              </div>
            </TicketTag>
          </div>
        </Section>

        <Section title="Amounts, avatars, wallet tile">
          <div className="flex flex-wrap items-center gap-6">
            <Amount value={2_500_000n} size={72} display unitSize={28} />
            <Amount value={500_000n} size={40} display sign className="text-signal" />
            <Amount value={186_250_000n} />
            <GoingDots />
            <Avatar name="Sara Mensah" />
            <Avatar name="Dana Kim" size={40} />
            <WalletTile icon={DEMO_ICON} />
          </div>
        </Section>

        <Section title="States">
          <div className="grid gap-4 min-[760px]:grid-cols-3">
            <Card className="p-5">
              <Skeleton onPaper className="h-6 w-2/3" />
              <Skeleton onPaper className="mt-3 h-4 w-full" />
              <Skeleton onPaper className="mt-2 h-4 w-5/6" />
            </Card>
            <EmptyState line="No tickets yet." action={<Button size="md">Find an event</Button>} />
            <ErrorNote title="The network took too long." action="Nothing was charged. Try again." onRetry={() => undefined} />
          </div>
        </Section>

        <Section title="Sheet">
          <Button variant="secondary" size="md" onClick={() => setSheet(true)}>
            Open sheet
          </Button>
          <Sheet open={sheet} onClose={() => setSheet(false)} titleId="kit-sheet-title" closeButton>
            <h2 id="kit-sheet-title" className="type-display mt-[18px] text-[28px] leading-[1.05]" style={{ fontStretch: "115%" }}>
              Confirm your RSVP
            </h2>
            <p className="mt-1.5 text-[15px] text-quiet">Anchor Night, Thu 10 Dec, 18:30</p>
            <div className="mt-6 flex flex-col gap-2">
              <Button block icon={<Icon name="phone" />}>
                Confirm in your wallet
              </Button>
              <Button block variant="ghost" onClick={() => setSheet(false)}>
                Not now
              </Button>
            </div>
          </Sheet>
        </Section>
        <Section title="Door camera">
          <CameraDemo />
        </Section>
      </main>
      <FloatingNav />
    </div>
  );
}
