"use client";
// welcome.png: three bands, ticket tag, headline, 3-step strip, single "Connect wallet".
import { useEdgeColors } from "@/lib/hooks/useEdgeColors";
import { WelcomeArt } from "@/components/welcome/WelcomeArt";
import { Button } from "@/components/ui/Button";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Logo } from "@/components/ui/Logo";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";

const STEPS: { icon: IconName; title: string; sub: string; bg: string; fg: string }[] = [
  { icon: "lock", title: "Lock a deposit", sub: "when you RSVP", bg: "#FFD60A", fg: "#17153B" },
  { icon: "check", title: "Show up", sub: "scan at the door", bg: "#FF6B2C", fg: "#17153B" },
  { icon: "coins", title: "Get it back", sub: "plus a bonus", bg: "#FFFFFF", fg: "#17153B" },
];

export function Welcome() {
  const flow = useConnectFlow();
  useEdgeColors("#0F0E2A", "#0F0E2A");
  return (
    <main className="relative mx-auto min-h-dvh max-w-[430px] overflow-hidden bg-night text-white">
      <WelcomeArt />
      <div className="absolute left-6 top-7 z-10">
        <Logo size={34} onDark />
      </div>
      <div className="relative px-6 pb-7 pt-[494px]">
        <h1 className="type-band m-0 text-[61px] leading-[0.92] tracking-[0.2px]">
          Say you&apos;ll come.
          <br />
          Then come.
        </h1>
        <ol aria-label="How it works" className="relative m-0 mt-[26px] flex list-none items-start p-0">
          <li
            aria-hidden="true"
            className="absolute left-[16.6%] right-[16.6%] top-[22px] h-0.5"
            style={{ background: "repeating-linear-gradient(90deg, rgba(255,255,255,0.4) 0 6px, transparent 6px 12px)" }}
          />
          {STEPS.map((s) => (
            <li key={s.title} className="relative z-10 flex min-w-0 flex-1 flex-col items-center text-center">
              <span
                aria-hidden="true"
                className="flex h-[46px] w-[46px] items-center justify-center rounded-full"
                style={{ background: s.bg, color: s.fg, boxShadow: "0 0 0 6px #0F0E2A" }}
              >
                <Icon name={s.icon} />
              </span>
              <span className="mt-3 text-[15px] font-bold">{s.title}</span>
              <span className="mt-0.5 text-[13px] text-[#B9B8D6]">{s.sub}</span>
            </li>
          ))}
        </ol>
        <Button variant="light" block className="mt-9 h-[60px] rounded-[30px] text-[18px]" icon={<Icon name="wallet" />} onClick={flow.open}>
          Connect wallet
        </Button>
      </div>
    </main>
  );
}
