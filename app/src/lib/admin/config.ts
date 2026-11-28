// Admin: config edits (update_config sends only changed fields) and host verification.
import BN from "bn.js";
import { PublicKey, type Connection } from "@solana/web3.js";
import { parseUsdc } from "@/lib/money";
import { getReadonlyProgram } from "@/lib/solana/program";
import { sendIxs, type SendingWallet } from "@/lib/solana/tx";

export const MAX_FEE_BPS = 1000; // the program's cap (10 %)
export const FEE_STEP_BPS = 50;

export type ConfigForm = { feeBps: number; minDeposit: string };
export type ConfigChanges = { feeBps: number | null; minDeposit: bigint | null; error: string | null };

export function configChanges(current: { feeBps: number; minDeposit: bigint }, form: ConfigForm): ConfigChanges {
  if (!Number.isInteger(form.feeBps) || form.feeBps < 0 || form.feeBps > MAX_FEE_BPS) {
    return { feeBps: null, minDeposit: null, error: "The fee must be between 0 and 10%." };
  }
  const min = parseUsdc(form.minDeposit);
  if (min === null || min < 0n) return { feeBps: null, minDeposit: null, error: "Enter a deposit like 2 or 2.50." };
  return {
    feeBps: form.feeBps === current.feeBps ? null : form.feeBps,
    minDeposit: min === current.minDeposit ? null : min,
    error: null,
  };
}

export const hasChanges = (c: ConfigChanges) => !c.error && (c.feeBps !== null || c.minDeposit !== null);

export async function saveConfig(wallet: SendingWallet, connection: Connection, c: ConfigChanges): Promise<string> {
  const ix = await getReadonlyProgram()
    .methods.updateConfig(c.feeBps, c.minDeposit === null ? null : new BN(c.minDeposit.toString()), null)
    .accountsPartial({ admin: wallet.publicKey, newTreasury: null })
    .instruction();
  return sendIxs(wallet, connection, [ix]);
}

export async function setHostVerified(wallet: SendingWallet, connection: Connection, host: PublicKey, verified: boolean): Promise<string> {
  const ix = await getReadonlyProgram().methods.setHostVerified(host, verified).accountsPartial({ admin: wallet.publicKey }).instruction();
  return sendIxs(wallet, connection, [ix]);
}
