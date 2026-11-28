// Buttons from the design system: primary (Ink), money (#FFD60A, "Settle everyone"),
// destructive (#D32F32), secondary (1.5px outline), ghost (text), and on-dark variants.
// `pending` shows "Confirming…" and disables the button while a transaction is in flight.
import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export type ButtonVariant =
  | "primary"
  | "money"
  | "destructive"
  | "secondary"
  | "ghost"
  | "light" // white on dark screens (welcome "Connect wallet")
  | "outline-light" // 1.5px white-ish outline on dark screens
  | "soft"; // Ground fill (scanner "Find by name")

const VARIANT: { [v in ButtonVariant]: string } = {
  primary: "bg-ink text-white",
  money: "bg-money text-ink",
  destructive: "bg-danger text-white",
  secondary: "bg-transparent text-ink shadow-[inset_0_0_0_1.5px_var(--color-ink)]",
  ghost: "bg-transparent text-ink",
  light: "bg-white text-ink",
  "outline-light": "bg-transparent text-white shadow-[inset_0_0_0_1.5px_rgba(255,255,255,0.45)]",
  soft: "bg-ground text-ink",
};

const SIZE = {
  lg: "h-[58px] px-6 rounded-[20px] text-[18px] font-[750]",
  md: "h-12 px-5 rounded-[16px] text-[15px] font-[650]",
  sm: "h-11 px-4 rounded-[14px] text-[14px] font-[650]",
};

type Common = {
  variant?: ButtonVariant;
  size?: keyof typeof SIZE;
  block?: boolean;
  pending?: boolean;
  /** Label while pending. Defaults to "Confirming…" (waiting for a transaction). */
  pendingLabel?: string;
  icon?: ReactNode;
  className?: string;
  children: ReactNode;
};

function classes({ variant = "primary", size = "lg", block, className }: Common) {
  return [
    "inline-flex items-center justify-center gap-2.5 select-none whitespace-nowrap",
    "transition-[transform,opacity] active:scale-[0.98] disabled:opacity-60 disabled:active:scale-100",
    "min-h-11", // 44px touch target
    VARIANT[variant],
    SIZE[size],
    block ? "w-full" : "",
    className ?? "",
  ].join(" ");
}

export function Button({
  pending,
  pendingLabel = "Confirming…",
  icon,
  children,
  disabled,
  type = "button",
  ...props
}: Common & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children">) {
  const { variant, size, block, className, ...rest } = props;
  return (
    <button
      type={type}
      disabled={disabled || pending}
      aria-busy={pending || undefined}
      className={classes({ variant, size, block, className, children })}
      {...rest}
    >
      {pending ? (
        pendingLabel
      ) : (
        <>
          {icon}
          {children}
        </>
      )}
    </button>
  );
}

/** A link that looks like a button (navigation, not an action). */
export function ButtonLink({
  href,
  icon,
  children,
  external,
  transitionTypes,
  ...props
}: Common & { href: string; external?: boolean; transitionTypes?: string[] }) {
  const cls = classes({ ...props, children });
  // Main tabs crossfade; anything else is a step deeper (see components/motion/PageTransition).
  const types = transitionTypes ?? (["/", "/tickets", "/host", "/profile"].includes(href) ? ["nav-tab"] : ["nav-forward"]);
  if (external) {
    return (
      <a href={href} className={cls} target="_blank" rel="noreferrer">
        {icon}
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={cls} transitionTypes={types}>
      {icon}
      {children}
    </Link>
  );
}
