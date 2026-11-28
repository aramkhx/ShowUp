// web-explore.png hero art: three wristbands fanned off the right edge, with a ticket tag
// tucked between them. Decorative only. On load the bands snap on one after another and the
// tag drops onto them and swings to rest: the app's one orchestrated entrance.
import { QrCode } from "@/components/ui/QrCode";

const PRINT = Array.from({ length: 14 }, () => "ShowUp").join("    ");

const BANDS = [
  { label: "Trusted", bg: "#FFD60A", top: 70, height: 92, rotate: -9, font: 49, z: 1, print: 0.5 },
  { label: "Reliable", bg: "#FF6B2C", top: 178, height: 100, rotate: 5, font: 54, z: 2, print: 0.5 },
  { label: "New", bg: "#FFFFFF", top: 306, height: 92, rotate: -3, font: 49, z: 4, print: 0.42 },
] as const;

export function HeroBands({ ticketTitle, ticketDate }: { ticketTitle: string; ticketDate: string }) {
  return (
    <div aria-hidden="true" className="relative h-[300px] min-w-0 flex-[1_1_460px] web:h-[440px]">
      {/* Phones: the same art at 68%, so it fits under the headline. */}
      <div className="absolute inset-0 origin-top-left scale-[0.68] web:scale-100">
      {BANDS.map((b, i) => (
        <div
          key={b.label}
          className="absolute left-0 flex animate-band-snap items-center gap-[22px] whitespace-nowrap pl-10 text-ink shadow-[0_22px_40px_rgba(0,0,0,0.4)]"
          style={{
            ["--band-rotate" as string]: `${b.rotate}deg`,
            animationDelay: `${260 + i * 130}ms`,
            right: -320,
            top: b.top,
            height: b.height,
            borderRadius: b.height / 2,
            background: b.bg,
            transform: `rotate(${b.rotate}deg)`,
            transformOrigin: "46px 50%",
            zIndex: b.z,
          }}
        >
          <span className="size-6 flex-none rounded-full bg-night shadow-[0_0_0_5px_rgba(23,21,59,0.18)]" />
          <span className="type-band leading-none" style={{ fontSize: b.font }}>
            {b.label}
          </span>
          <span className="type-band band-print text-[16px] font-bold" style={{ opacity: b.print }} data-print={PRINT} />
        </div>
      ))}
      <div
        className="absolute left-[64%] top-[84px] z-[3] h-[204px] w-[150px] origin-[75px_20px] animate-tag-swing rounded-[24px] bg-white pt-10 text-center text-ink shadow-[0_28px_50px_rgba(0,0,0,0.5)]"
        style={{ transform: "rotate(8deg)", ["--tag-rotate" as string]: "8deg", animationDelay: "720ms" }}
      >
        <div className="absolute left-[60px] top-3.5 h-[11px] w-[30px] rounded-md bg-night" />
        <div className="mx-auto w-[90px]">
          <QrCode value="https://showup.example/ticket" size={90} label="" />
        </div>
        <div className="mt-4 truncate px-2 text-[15px] font-extrabold">{ticketTitle}</div>
        <div className="mt-0.5 text-[13px] text-quiet">{ticketDate}</div>
      </div>
      </div>
    </div>
  );
}
