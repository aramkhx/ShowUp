# ShowUp at the door (Android)

The ShowUp Android app: connect a wallet with Mobile Wallet Adapter (or Seeker Connect on a
Seeker), see your tickets, show the rotating ticket QR, and run the door scanner for events
you host. It works against devnet with the deployed ShowUp program.

## Run it

Needs Node, pnpm, Android Studio (SDK and an emulator, or a phone with USB debugging) and a
Solana wallet app on the device (Phantom or Solflare, switched to devnet).

```bash
pnpm install
cp mobile/.env.example mobile/.env.local   # fill in the values, same as the web app's
cd mobile
npx expo run:android                        # builds the dev app and installs it
```

`.env.local` holds the devnet RPC URL, program ID, test USDC mint, Supabase URL and anon
key, and the app domain. The app domain must match the web app's `NEXT_PUBLIC_APP_DOMAIN`,
so the phone and the web derive the same ticket key.

## What's where

| Path | What's there |
|---|---|
| `app/` | Routes: `index` (connect or tickets), `ticket/[event]`, `hosting` (Door tab), `door/[event]` |
| `features/connect` | Connect screen (MWA, Seeker Connect) |
| `features/tickets` | My tickets, the ticket QR, the ticket-key store |
| `features/door` | Door scanner, check in by name, scanner key and check-in |
| `features/showup` | Program client, account reads, Supabase, sending through MWA |
| `ui/` | Theme, icons, QR code, stamps, buttons |
| `polyfill.js` | Crypto, Buffer and URL polyfills for web3.js and Anchor on Hermes |

Shared logic (ticket codes, ticket keys, door-scan rules, money, PDAs, error copy, IDL)
comes from `@showup/shared` in [`../shared`](../shared).

## License

Started from the Solana Mobile Expo template (Apache-2.0, see `LICENSE` in this folder).
ShowUp's own code is MIT, like the rest of the repository.
