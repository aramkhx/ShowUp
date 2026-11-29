// Turns program and wallet errors into plain copy: what happened, and what to do next.
import idl from "@showup/shared/idl/showup.json";

export type Explained = { title: string; action: string; code?: string };

const PROGRAM_ERRORS: { [name: string]: Explained } = {
  FeeTooHigh: { title: "That fee is above the 10% cap.", action: "Pick 10% or less." },
  Unauthorized: { title: "This wallet isn't allowed to do that.", action: "Switch to the right wallet and try again." },
  WrongMint: { title: "That isn't the ShowUp USDC token.", action: "Use USDC from this app." },
  TreasuryMintMismatch: { title: "The treasury must hold USDC.", action: "Pick a USDC account." },
  InvalidDeposit: { title: "The deposit must be more than 0 USDC.", action: "Set a deposit and try again." },
  InvalidCapacity: { title: "The event needs at least one spot.", action: "Add spots and try again." },
  InvalidTimes: {
    title: "The times don't line up.",
    action: "Free cancellation must end before the start, and the event must end after it starts.",
  },
  EventNotOpen: { title: "This event isn't open any more.", action: "Find another event." },
  EventNotFinalized: { title: "This event hasn't been settled yet.", action: "Try again after check-in closes." },
  EventStarted: { title: "This event has already started.", action: "RSVPs and cancellations are closed." },
  EventFull: { title: "This event is full.", action: "Find another event." },
  HostCannotRegister: { title: "Hosts can't RSVP to their own event.", action: "Use another wallet to RSVP." },
  NotRegistered: { title: "There's no open RSVP for this wallet.", action: "Check you're using the wallet you RSVP'd with." },
  AlreadyAttended: { title: "Already checked in.", action: "Nothing to do: they're in." },
  CheckInNotOpen: { title: "Check-in hasn't opened yet.", action: "It opens 2 hours before the start." },
  CheckInClosed: { title: "Check-in has closed.", action: "Settle the event to pay everyone." },
  CancelDeadlinePassed: {
    title: "Free cancellation has ended.",
    action: "Your deposit stays locked until the event.",
  },
  CheckInStillOpen: { title: "Check-in is still open.", action: "Settle after check-in closes." },
  NoAttendees: { title: "Nobody checked in.", action: "Everyone gets a full refund instead." },
  IsNoShow: { title: "This person didn't check in.", action: "Their deposit goes to the people who came." },
  Unresolved: { title: "Some RSVPs aren't settled yet.", action: "Settle everyone, then close the event." },
  MathOverflow: { title: "The numbers didn't add up.", action: "Try a smaller amount." },
};

const CODE_TO_NAME = new Map<number, string>(
  (idl as { errors: { code: number; name: string }[] }).errors.map((e) => [e.code, e.name]),
);

/** Finds a ShowUp program error code in an error object or its logs. */
export function programErrorName(err: unknown): string | null {
  const text = String((err as { message?: string })?.message ?? err) + " " + JSON.stringify(err ?? "");
  const custom = /"Custom":\s*(\d+)|custom program error: 0x([0-9a-f]+)|Error Number: (\d+)/i.exec(text);
  if (!custom) return null;
  const code = custom[1] ? Number(custom[1]) : custom[2] ? parseInt(custom[2], 16) : Number(custom[3]);
  return CODE_TO_NAME.get(code) ?? null;
}

export function explainError(err: unknown): Explained {
  const name = programErrorName(err);
  if (name && PROGRAM_ERRORS[name]) return { ...PROGRAM_ERRORS[name], code: name };

  const msg = String((err as { message?: string })?.message ?? err).toLowerCase();
  if (/reject|denied|cancel|declined/.test(msg)) {
    return { title: "You closed the request in your wallet.", action: "Nothing was sent. Try again when you're ready." };
  }
  // SPL Token error 1 is InsufficientFunds: the token (USDC) balance, not SOL.
  if (/tokenkegqfezyinwajbnbgkpfxcwubvf9ss623vq5da[^\n]*(0x1\b|insufficient funds)|error: insufficient funds/.test(msg)) {
    return { title: "Not enough USDC for the deposit.", action: "Add USDC to your wallet and try again." };
  }
  if (/insufficient (funds|lamports)|0x1\b|attempt to debit/.test(msg)) {
    return { title: "Not enough SOL for the network fee.", action: "Add a little SOL to your wallet and try again." };
  }
  if (/blockhash|expired|timed out|timeout/.test(msg)) {
    return { title: "The network took too long.", action: "Nothing was charged. Try again." };
  }
  if (/429|too many requests/.test(msg)) {
    return { title: "The network is busy right now.", action: "Wait a few seconds and try again." };
  }
  return { title: "Something went wrong.", action: "Try again. If it keeps happening, reload the page." };
}
