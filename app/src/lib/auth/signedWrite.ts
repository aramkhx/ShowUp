// Signed writes (approved decision 9). The wallet signs
//   "ShowUp write v1|<domain>|<kind>|<target>|<sha256(payload)>|<unix_ts>"
// and the server checks the domain, the kind and target, the payload hash, freshness
// (5 minutes) and the ed25519 signature. Event writes also check the on-chain host.
import bs58 from "bs58";
import nacl from "tweetnacl";

export const WRITE_PREFIX = "ShowUp write v1";
export const MAX_AGE_SECONDS = 300;

export type WriteKind = "event" | "profile" | "banner";

export type SignedWrite<P = unknown> = {
  wallet: string; // base58 public key
  message: string;
  signature: string; // base58 ed25519 signature
  payload: P;
};

/** JSON with sorted keys, so the same payload always hashes the same. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value) ?? "null";
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const obj = value as { [k: string]: unknown };
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(",")}}`;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildWriteMessage(
  domain: string,
  kind: WriteKind,
  target: string,
  payload: unknown,
  ts: number,
): Promise<string> {
  const hash = await sha256Hex(stableStringify(payload));
  return [WRITE_PREFIX, domain, kind, target, hash, String(ts)].join("|");
}

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export async function verifyWrite(
  req: SignedWrite,
  expect: { domain: string; kind: WriteKind; target: string },
  nowSec: number,
): Promise<VerifyResult> {
  const parts = req.message.split("|");
  if (parts.length !== 6 || parts[0] !== WRITE_PREFIX) return { ok: false, reason: "Unrecognised message" };
  const [, domain, kind, target, hash, tsText] = parts;
  if (domain !== expect.domain) return { ok: false, reason: "Signed for a different site" };
  if (kind !== expect.kind || target !== expect.target) return { ok: false, reason: "Signed for something else" };
  const ts = Number(tsText);
  if (!Number.isInteger(ts) || Math.abs(nowSec - ts) > MAX_AGE_SECONDS) {
    return { ok: false, reason: "Signature expired. Sign again." };
  }
  if (hash !== (await sha256Hex(stableStringify(req.payload)))) {
    return { ok: false, reason: "The data doesn't match what was signed" };
  }
  let valid = false;
  try {
    valid = nacl.sign.detached.verify(
      new TextEncoder().encode(req.message),
      bs58.decode(req.signature),
      bs58.decode(req.wallet),
    );
  } catch {
    valid = false;
  }
  return valid ? { ok: true } : { ok: false, reason: "Bad signature" };
}

/** Client side: sign with the connected wallet and PUT/POST the write. */
export async function sendSignedWrite<P>(
  url: string,
  opts: {
    method?: "PUT" | "POST";
    domain: string;
    kind: WriteKind;
    target: string;
    wallet: string;
    payload: P;
    signMessage: (message: Uint8Array) => Promise<Uint8Array>;
  },
): Promise<Response> {
  const message = await buildWriteMessage(opts.domain, opts.kind, opts.target, opts.payload, Math.floor(Date.now() / 1000));
  const signature = bs58.encode(await opts.signMessage(new TextEncoder().encode(message)));
  const body: SignedWrite<P> = { wallet: opts.wallet, message, signature, payload: opts.payload };
  return fetch(url, {
    method: opts.method ?? "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}
