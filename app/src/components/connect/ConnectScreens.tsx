"use client";
// The connect screens (design: connect-wallet, wallet-waiting, wallet-error, no-wallet,
// your-name), rendered from the connect-flow state. Mounted once for the whole app.
import { saveDisplayName, saveNameError } from "@/lib/profile";
import { useWallet } from "@solana/wallet-adapter-react";
import { useState, type ReactNode } from "react";
import { ErrorNote, WalletTile } from "@/components/ui/Bits";
import { QrCode } from "@/components/ui/QrCode";
import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { Sheet } from "@/components/ui/Sheet";
import { useMe } from "@/lib/hooks/useMe";
import { walletBrowseLink } from "@/lib/rsvp/rsvp";
import { useConnectFlow } from "@/lib/wallet/ConnectFlowProvider";
import { shortAddress, type ConnectOption } from "@/lib/wallet/connectFlow";

const H1 = "type-display m-0 text-[28px] leading-[1.05]";
const TEXT = "m-0 mt-2 text-[15px] leading-[1.45] text-quiet";

export function ConnectScreens() {
  const flow = useConnectFlow();
  const { state } = flow;
  return (
    <>
      <PickSheet open={state.view === "pick"} />
      <WaitingSheet open={state.view === "waiting"} />
      <ErrorSheet open={state.view === "error"} />
      <NoWalletSheet open={state.view === "no-wallet"} />
      <YourNameSheet open={state.view === "your-name"} />
    </>
  );
}

function Title({ id, children, center = false, padRight = false }: { id: string; children: ReactNode; center?: boolean; padRight?: boolean }) {
  return (
    <h2 id={id} className={`${H1} ${center ? "text-center" : ""} ${padRight ? "pr-12" : ""}`} style={{ fontStretch: "115%" }}>
      {children}
    </h2>
  );
}

function Chevron() {
  return (
    <span className="ml-auto shrink-0 text-quiet">
      <Icon name="chevron" size={20} />
    </span>
  );
}

/** connect-wallet: Seeker card, then "Or use" (browser wallets and Another wallet app). */
function PickSheet({ open }: { open: boolean }) {
  const flow = useConnectFlow();
  const options = flow.state.options;
  const seeker = options.find((o) => o.kind === "seeker");
  const others = options.filter((o) => o.kind !== "seeker");

  return (
    <Sheet open={open} onClose={flow.close} titleId="wallet-title" closeButton wide bodyClassName="web:p-0">
      <div className="web:grid web:grid-cols-[minmax(0,1fr)_390px]">
      <div className="web:px-10 web:pb-10 web:pt-11">
      <div className="mt-[18px] web:mt-0">
        <Title id="wallet-title" padRight>
          Connect your wallet
        </Title>
        <p className={TEXT}>Connecting only shares your wallet address. No money moves until you RSVP.</p>
      </div>

      {seeker ? (
        <button
          type="button"
          onClick={() => flow.pick(seeker)}
          className="relative mt-[22px] flex min-h-24 w-full items-center gap-3.5 overflow-hidden rounded-[24px] bg-ink py-[18px] pl-[18px] pr-16 text-left text-white"
        >
          <span aria-hidden="true" className="absolute -right-6 -top-3 h-9 w-40 rotate-[-28deg] rounded-full bg-band-reliable" />
          <span aria-hidden="true" className="absolute -bottom-5 -right-8 h-9 w-40 rotate-[-28deg] rounded-full bg-band-trusted" />
          <span aria-hidden="true" className="relative flex h-[60px] w-[60px] shrink-0 items-center justify-center rounded-[18px] bg-band-trusted text-ink">
            <Icon name="phone" size={30} />
          </span>
          <span className="relative">
            <span className="block text-[17.5px] font-[750] leading-[1.15]">Connect with Seeker</span>
            <span className="mt-1 block text-[14px] leading-[1.35] text-[#DAD9F2]">One tap, with the wallet built into this phone</span>
          </span>
          <span aria-hidden="true" className="absolute right-4 top-1/2 -mt-5 flex h-10 w-10 items-center justify-center rounded-full bg-white text-ink">
            <Icon name="chevron" size={20} />
          </span>
        </button>
      ) : null}

      {others.length ? (
        <>
          {seeker ? <div className="mt-[22px] text-[13.5px] font-bold text-quiet">Or use</div> : null}
          {!seeker && others.some((o) => o.kind === "browser") ? (
            <div className="mt-8 hidden text-[14px] font-bold text-quiet web:block">Found in this browser</div>
          ) : null}
          <ul className={`m-0 flex list-none flex-col gap-2.5 p-0 ${seeker ? "mt-2.5" : "mt-[22px] web:mt-2.5"}`}>
            {others.map((o) => (
              <li key={o.walletName}>
                <OptionRow option={o} onPick={() => flow.pick(o)} />
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <div className="mt-6 flex justify-center web:hidden">
        <button type="button" onClick={flow.noWallet} className="h-11 text-[15px] font-[650] text-ink">
          I don&apos;t have a wallet yet
        </button>
      </div>
      <p className="m-0 mt-6 hidden text-[14px] leading-[1.5] text-quiet web:block">Using another Solana wallet? Install its browser extension and it shows up here.</p>
      </div>
      {open ? <PhonePanel /> : null}
      </div>
    </Sheet>
  );
}

/** web-connect-wallet right panel: open ShowUp on a phone, or get a wallet. */
function PhonePanel() {
  const url = typeof window === "undefined" ? "" : window.location.href;
  return (
    <div className="relative hidden overflow-hidden bg-night px-9 pb-28 pt-12 text-white web:block">
      <h3 className="type-display m-0 text-[24px]" style={{ fontStretch: "115%" }}>
        On your phone?
      </h3>
      <p className="m-0 mt-2 text-[15px] leading-[1.45] text-[#D6D5EA]">Scan to open ShowUp on your phone, then connect your wallet app there.</p>
      <div className="mt-6 inline-block rounded-[20px] bg-white p-3.5" data-testid="phone-qr">
        <QrCode value={url} size={144} label="QR code for this page" />
      </div>
      <div className="mt-7 border-t border-white/15 pt-6">
        <div className="text-[16px] font-bold">No wallet yet?</div>
        <p className="m-0 mt-1 text-[14px] text-[#D6D5EA]">Phantom and Solflare are free.</p>
        <div className="mt-3 flex gap-5">
          {WALLET_APPS.map((w) => (
            <a key={w.id} href={w.get} target="_blank" rel="noreferrer" className="flex items-center gap-1.5 text-[15px] font-bold text-white underline">
              Get {w.name}
              <Icon name="external" size={15} />
              <span className="sr-only">(opens a new tab)</span>
            </a>
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="absolute -left-10 -right-10 bottom-9 h-8 rotate-[-6deg] bg-band-reliable" />
      <div aria-hidden="true" className="absolute -bottom-5 -left-10 -right-10 h-12 rotate-[-6deg] bg-band-trusted" />
    </div>
  );
}

function OptionRow({ option, onPick }: { option: ConnectOption; onPick: () => void }) {
  if (option.kind === "mwa") {
    return (
      <button type="button" onClick={onPick} className="flex min-h-[72px] w-full items-center gap-3.5 rounded-[20px] bg-ground py-3 pl-3.5 pr-4 text-left">
        <span aria-hidden="true" className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-[15px] bg-white text-ink">
          <Icon name="wallet" />
        </span>
        <span>
          <span className="block text-[16px] font-bold leading-[1.2]">Another wallet app</span>
          <span className="mt-0.5 block text-[14px] leading-[1.35] text-quiet">Phantom, Solflare or any Solana wallet on this phone</span>
        </span>
        <Chevron />
      </button>
    );
  }
  if (option.kind !== "browser") return null;
  return (
    <button type="button" onClick={onPick} className="flex min-h-16 w-full items-center gap-3.5 rounded-[20px] bg-ground py-2.5 pl-3 pr-4 text-left">
      {/* The wallet's own icon (Wallet Standard), never a hard-coded logo. */}
      <WalletTile icon={option.icon} />
      <span className="min-w-0 flex-1 text-[17px] font-bold">{option.walletName}</span>
      {option.lastUsed ? (
        <span className="flex h-7 shrink-0 items-center rounded-[14px] bg-white px-[11px] text-[13px] font-bold text-signal">Last used</span>
      ) : (
        <Chevron />
      )}
    </button>
  );
}

/** wallet-waiting: while connect() is pending on a phone wallet (not Seeker). */
function WaitingSheet({ open }: { open: boolean }) {
  const flow = useConnectFlow();
  return (
    <Sheet open={open} onClose={flow.cancel} titleId="wait-title">
      <div className="relative mx-auto mt-7 flex h-20 w-20 items-center justify-center rounded-[28px] bg-ink text-white">
        <span aria-hidden="true" className="absolute inset-2 animate-pulse rounded-[28px] bg-signal opacity-20 motion-reduce:animate-none" />
        <Icon name="wallet" size={34} />
      </div>
      <div className="mt-[22px]">
        <Title id="wait-title" center>
          Approve in your wallet
        </Title>
        <p className={`${TEXT} mx-auto max-w-[300px] text-center`}>Your wallet app is open. Tap Connect there, then come back here.</p>
      </div>
      <div role="status" className="mt-6 flex items-center justify-center gap-3 text-[15px] font-bold">
        <span aria-hidden="true" className="h-[18px] w-[18px] animate-spin rounded-full border-[3px] border-line border-t-signal motion-reduce:animate-none" />
        Waiting for your wallet
      </div>
      <Button variant="secondary" size="md" block className="mt-8 h-[52px]" onClick={flow.cancel}>
        Cancel
      </Button>
    </Sheet>
  );
}

/** wallet-error: rejected or timed out. "Try again" retries the same wallet. */
function ErrorSheet({ open }: { open: boolean }) {
  const flow = useConnectFlow();
  const other = flow.state.reason === "other";
  return (
    <Sheet open={open} onClose={flow.close} titleId="err-title">
      <div className="mx-auto mt-7 flex h-20 w-20 items-center justify-center rounded-[28px] bg-[#FBE3E3]">
        <span aria-hidden="true" className="flex h-11 w-11 items-center justify-center rounded-full bg-danger text-[22px] font-extrabold text-white">
          !
        </span>
      </div>
      <div className="mt-6">
        <Title id="err-title" center>
          Your wallet didn&apos;t connect
        </Title>
        <p className={`${TEXT} mx-auto max-w-[310px] text-center`}>
          {other
            ? "Something went wrong in the wallet. Nothing was shared, so you can try again."
            : "The request was closed or timed out. Nothing was shared, so you can try again."}
        </p>
      </div>
      <div className="mt-8 flex flex-col gap-2">
        <Button block onClick={flow.retry}>
          Try again
        </Button>
        <Button block variant="ghost" size="sm" onClick={flow.pickAnother}>
          Pick another wallet
        </Button>
      </div>
    </Sheet>
  );
}

// Official app icons (public/wallets/SOURCES.md): these wallets aren't installed here,
// so there is no Wallet Standard icon to read.
const WALLET_APPS = [
  { id: "phantom" as const, name: "Phantom", icon: "/wallets/phantom.svg", get: "https://phantom.com/download" },
  { id: "solflare" as const, name: "Solflare", icon: "/wallets/solflare.svg", get: "https://solflare.com/download" },
];

/** no-wallet: no wallet can connect from this browser. "Open" opens this page in the wallet app. */
function NoWalletSheet({ open }: { open: boolean }) {
  const flow = useConnectFlow();
  const [copied, setCopied] = useState(false);
  const desktop = flow.state.platform === "desktop";
  const here = typeof window === "undefined" ? "" : window.location.href;
  const origin = typeof window === "undefined" ? "" : window.location.origin;
  const steps = desktop
    ? [
        ["Get a Solana wallet", "Phantom and Solflare are free browser extensions."],
        ["Reload this page", "Your new wallet shows up in the list."],
        ["Connect", "Tap Connect wallet again."],
      ]
    : [
        ["Get a Solana wallet", "Phantom and Solflare are free. Already have one? Skip this."],
        ["Open this page inside it", "Tap Open below. If the app isn't installed, your app store opens first."],
        ["Connect", "In the wallet's browser, tap Connect wallet again."],
      ];
  const dot = ["bg-band-trusted text-ink", "bg-band-reliable text-ink", "bg-white text-ink shadow-[inset_0_0_0_2px_#17153B]"];

  return (
    <Sheet open={open} onClose={flow.close} titleId="none-title" closeButton>
      <div className="mt-[18px]">
        <Title id="none-title" padRight>
          {desktop ? "Get a Solana wallet" : "Open ShowUp in your wallet app"}
        </Title>
        <p className={TEXT}>
          {desktop
            ? "This browser doesn't have a Solana wallet yet. It takes a minute to add one."
            : "This browser can't reach a Solana wallet. Wallet apps have their own browser that can."}
        </p>
      </div>
      <ol className="relative m-0 mt-5 flex list-none flex-col gap-3.5 p-0">
        {steps.map(([title, text], i) => (
          <li key={title} className="flex gap-3.5">
            <span className={`flex h-[34px] w-[34px] shrink-0 items-center justify-center rounded-full text-[15px] font-extrabold ${dot[i]}`}>{i + 1}</span>
            <span>
              <span className="block text-[16px] font-bold">{title}</span>
              <span className="mt-0.5 block text-[14px] leading-[1.4] text-quiet">{text}</span>
            </span>
          </li>
        ))}
      </ol>
      <ul className="m-0 mt-5 flex list-none flex-col gap-2.5 p-0">
        {WALLET_APPS.map((w) => (
          <li key={w.id} className="flex min-h-16 items-center gap-3.5 rounded-[20px] bg-ground py-2.5 pl-3 pr-2.5">
            <WalletTile icon={w.icon} />
            <span className="flex-1 text-[17px] font-bold">{w.name}</span>
            <a
              href={desktop ? w.get : walletBrowseLink(w.id, here, origin)}
              target={desktop ? "_blank" : undefined}
              rel="noreferrer"
              className="flex h-11 items-center gap-2 rounded-[14px] bg-ink px-4 text-[15px] font-bold text-white no-underline"
            >
              {desktop ? "Get" : "Open"}
              <Icon name="external" size={16} />
              <span className="sr-only">{desktop ? `${w.name} (opens a new tab)` : `ShowUp in ${w.name}`}</span>
            </a>
          </li>
        ))}
      </ul>
      {!desktop ? (
        <Button
          block
          variant="secondary"
          size="md"
          className="mt-5 h-[52px]"
          icon={<Icon name="copy" size={18} />}
          onClick={async () => {
            await navigator.clipboard.writeText(here);
            setCopied(true);
          }}
        >
          {copied ? "Link copied" : "Copy link to this page"}
        </Button>
      ) : null}
    </Sheet>
  );
}

/** your-name: once, after the first connect, when the wallet has no name yet. */
function YourNameSheet({ open }: { open: boolean }) {
  const flow = useConnectFlow();
  const { publicKey, signMessage } = useWallet();
  const { refresh } = useMe();
  const [name, setName] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const trimmed = name.trim();

  async function save() {
    if (!publicKey || !signMessage) {
      setError("This wallet can't sign messages, so we can't save a name. You can skip this.");
      return;
    }
    setPending(true);
    setError(null);
    try {
      await saveDisplayName(publicKey, signMessage, trimmed);
      await refresh();
      flow.nameSaved();
    } catch (e) {
      setError(saveNameError(e));
    } finally {
      setPending(false);
    }
  }

  return (
    <Sheet open={open} onClose={flow.skipName} titleId="name-title">
      <div className="mt-5 inline-flex h-[34px] items-center gap-2 rounded-[17px] bg-ground pl-1.5 pr-3.5 text-[14px]">
        <span aria-hidden="true" className="flex h-[22px] w-[22px] items-center justify-center rounded-full bg-signal text-white">
          <Icon name="check" size={14} strokeWidth={3} />
        </span>
        <span className="font-bold">Wallet connected</span>
        <span className="text-quiet">{publicKey ? shortAddress(publicKey.toBase58()) : ""}</span>
      </div>
      <div className="mt-4">
        <Title id="name-title">What should hosts call you?</Title>
        <p className={TEXT}>Hosts see this name on the guest list and when they scan you in at the door.</p>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (trimmed) void save();
        }}
      >
        <label htmlFor="display-name" className="mt-[22px] block text-[14px] font-bold">
          Your name
        </label>
        <input
          id="display-name"
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={40}
          autoComplete="name"
          className="mt-2 h-[58px] w-full rounded-[16px] border-2 border-line bg-white px-4 text-[17px] font-semibold text-ink outline-none focus:border-signal focus:shadow-[0_0_0_4px_rgba(58,43,255,0.14)]"
        />
        <p className="m-0 mt-2 text-[14px] text-quiet">You can change it any time in your profile.</p>
        {error ? (
          <div className="mt-4">
            <ErrorNote title="Your name wasn't saved." action={error} />
          </div>
        ) : null}
        <div className="mt-8 flex flex-col gap-2">
          <Button type="submit" block pending={pending} disabled={!trimmed}>
            Save name
          </Button>
          <p className="m-0 text-center text-[14px] text-quiet">Your wallet asks you to sign. It&apos;s free and moves no money.</p>
          <Button variant="ghost" block size="sm" onClick={flow.skipName}>
            Skip for now
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
