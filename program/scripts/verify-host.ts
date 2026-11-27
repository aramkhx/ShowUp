// Verify (or unverify) a host. Only verified hosts' events change attendees' bands.
//   pnpm verify-host <host-pubkey> [--unverify]
import { PublicKey } from "@solana/web3.js";
import { admin, explorer, hostPda, programFor } from "./lib.js";

export async function setVerified(host: PublicKey, verified: boolean): Promise<string> {
  return programFor(admin)
    .methods.setHostVerified(host, verified)
    .accountsPartial({ admin: admin.publicKey, hostProfile: hostPda(host) })
    .rpc();
}

async function main() {
  const [hostArg, flag] = process.argv.slice(2);
  if (!hostArg) {
    console.error("Usage: pnpm verify-host <host-pubkey> [--unverify]");
    process.exit(1);
  }
  const host = new PublicKey(hostArg);
  const verified = flag !== "--unverify";
  const sig = await setVerified(host, verified);
  const profile = await programFor(admin).account.hostProfile.fetch(hostPda(host));
  console.log(`${host.toBase58()} is now ${profile.verified ? "verified" : "not verified"}  ${explorer("tx", sig)}`);
}

if (process.argv[1]?.endsWith("verify-host.ts")) {
  main().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
