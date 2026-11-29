# ShowUp on Android

How to try ShowUp on an Android phone with a real Solana wallet, and what has been checked
so far.

## Status

| Check | How | Result |
| --- | --- | --- |
| Phone layouts (390 px), Android user agent | Playwright `phone` project (Pixel UA, touch) | Pass |
| Connect sheet offers "Another wallet app" (Mobile Wallet Adapter) on Android | Playwright `connect.spec.ts` | Pass |
| Seeker Connect listed first, only when registered | Unit tests (`connectFlow`) | Pass |
| Accessibility and 44 px touch targets on every route | Playwright `a11y.spec.ts` (phone + desktop) | Pass |
| Chrome on Android + Phantom via MWA: connect → RSVP → ticket QR | Galaxy A14 5G, Phantom | Pass (2026-11-29) |
| Door scanner reading the phone's ticket QR (laptop webcam, host wallet) | Galaxy A14 5G + laptop | Pass (2026-11-29) |
| Native app: MWA connect + sign the ticket-key message | Galaxy A14 5G, Phantom | Pass (2026-11-29) |
| Native app: My tickets and Ticket screens against devnet | Galaxy A14 5G | Pass (2026-11-29) |
| Native app: rotating QR verifies against the on-chain ticket key, same key as the web (no rebind) | Galaxy A14 5G, QR decoded and checked with `verifyTicketCode` | Pass (2026-11-29) |
| Seeker Connect on a Seeker | Real Seeker | Not run yet (no device) |

## Device run, 2026-11-29

- **Phone:** Samsung Galaxy A14 5G, Chrome. **Wallet:** Phantom in testnet (devnet) mode.
- **How it was reached:** a cloudflared HTTPS tunnel to the dev server (steps below).
- **Flow:** Connect wallet → "Another wallet app" (Mobile Wallet Adapter) → approved in
  Phantom → RSVP on a test event, with test USDC from the in-app faucet → ticket QR
  rotating every 15 s → the host's door scanner on a laptop read the QR from the phone
  screen and showed the "In" stamp.
- **Result:** the full flow worked; nothing unexpected.
- **Found on the way:** the door camera stayed blank in development because React starts
  effects twice there (fixed in `components/door/DoorCamera.tsx`, covered by
  `tests/e2e/camera.spec.ts` with Chrome's fake webcam).

## Why a tunnel

The phone has to reach your dev server over **HTTPS**. Over plain `http://<your-mac>:3100`
the browser treats the page as insecure, which turns off `crypto.subtle` (ticket key and
signed writes) and the camera (`getUserMedia`, door scanner). A tunnel gives you an
`https://` URL that works from anywhere.

## Steps

1. Start the dev server as usual (`pnpm --filter @showup/app exec next dev --port 3100`).
2. Start a tunnel to it, for example with cloudflared:

   ```bash
   cloudflared tunnel --url http://localhost:3100
   ```

   It prints a URL like `https://abc-def.trycloudflare.com`.
3. Allow that hostname in dev: add `DEV_TUNNEL_HOST=abc-def.trycloudflare.com` to
   `app/.env.local` and restart the dev server.
4. On the phone, install Phantom or Solflare, switch it to **devnet** (testnet mode) and get a
   little devnet SOL.
5. Open the tunnel URL in **Chrome** on the phone. Connect wallet → "Another wallet app" →
   approve in the wallet app.
6. On an event, tap RSVP. If you're short, use **Get 10 test USDC** (ShowUp's own test
   USDC; USDC from faucet.circle.com is a different token and doesn't count).
7. Open the ticket: the QR changes every 15 seconds.
8. On a second phone (or a laptop with a camera), open the event's door scanner as the host,
   set it up, and scan the ticket. Expect the "In" stamp.

Inside a wallet's own browser (Phantom or Solflare → browser → the tunnel URL), "Connect
wallet" connects straight away, because that wallet is the only option there.

## Known limits

- Dev wallet (`NEXT_PUBLIC_DEV_WALLET=1`) is for local and Playwright testing only and never
  appears in production builds.
- Chrome on Android won't open the wallet for a page on `http://localhost` (for example
  through `adb reverse`): the Mobile Wallet Adapter link fires but Phantom never comes up,
  so the RSVP waits forever. Use the HTTPS tunnel. Phantom's own browser can't reach
  `localhost` at all.
- The public devnet RPC rate-limits busy pages; set `NEXT_PUBLIC_RPC_URL` to your own devnet
  RPC (an Alchemy or Helius free plan is enough) if you see "The network is busy".
