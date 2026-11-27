# ShowUp design

This folder is the source of truth for how ShowUp looks. Build every screen to match it.

- `*.png`: what each screen must look like. Phone screens are 390 × 844 at 2x. Browser pages are 1440 wide, full page.
- `html/*.html`: the exact markup for each screen (open any of them in a browser). Take colors, sizes, spacing, radii and type settings from here instead of guessing them from the pictures. The values in them are demo data. In the app they come from the program and Supabase.
- `html/fonts/`: Archivo variable font with the width axis (OFL). In the app use `@fontsource-variable/archivo` or the Google Fonts Archivo with `wdth` 62–125.

## Screens

| File | Screen |
|---|---|
| welcome | First open: Connect wallet |
| explore | Events list (phone) |
| event | Event page, poster banner |
| event-photo | Event page, photo banner |
| confirm-rsvp | Confirm RSVP and lock deposit |
| not-enough-usdc | Wallet short of USDC, devnet faucet |
| ticket | Rotating QR ticket |
| tickets | My tickets (upcoming / past) |
| cancel-rsvp | Cancel RSVP and refund |
| after-event | Payout after the event settles |
| profile | Profile, band and show rate |
| create-event | Create event, photo banner (with Luma import) |
| create-event-banner-blue | Same screen, Blue poster banner picked |
| create-event-banner-gold | Same screen, Gold poster banner picked |
| host-dashboard | Host: live count and Settle the event |
| door-scanner | Host: scan succeeded |
| failed-scan | Host: scan failed (expired code) |
| check-in-by-name | Host: manual check-in fallback |
| admin | Admin: treasury, fee, verified hosts |
| web-explore | Browser: home and events |
| web-event | Browser: event page |
| web-create | Browser: create event |
| web-host | Browser: host dashboard |
| brand | Brand board: colors, type, bands, stamps |
| connect-wallet | Connect wallet sheet (phone, as seen on a Seeker) |
| wallet-waiting | Waiting while the wallet app asks to connect |
| wallet-error | The wallet didn't connect (closed or timed out) |
| no-wallet | No wallet reachable here (iPhone browsers, no wallet installed) |
| your-name | One-time "What should hosts call you?" after the first connect |
| web-connect-wallet | Browser: connect window over the Explore page |

## Connecting a wallet

Build these screens yourself from the wallet adapter's state (`useWallet().wallets`, `select`, `connect`). Don't use the adapter's built-in modal; it doesn't match the design.

Wallet icons: the lettered tiles (P, S, B) in the designs are stand-ins. In the app, every wallet must show its real icon:

- For wallets found in the browser, use the icon the wallet itself provides (`wallet.adapter.icon`, which comes from Wallet Standard). Draw it inside the same tile: 44 × 44, 14 px radius, image filling the tile. Never hard-code these.
- On `no-wallet` the wallets aren't installed, so there is no icon to read. Use each wallet's official app icon from its own brand or press assets, saved in `public/wallets/`, and follow that wallet's brand rules.
- "Another wallet app" (Mobile Wallet Adapter) keeps the ShowUp wallet glyph shown in the design.

- `connect-wallet`: "Connect with Seeker" shows only when the Seeker Connect wallet is registered (on a Seeker). "Another wallet app" is Mobile Wallet Adapter on Android. If there is only one way to connect (for example, inside Phantom's own browser), skip the sheet and connect straight away.
- `wallet-waiting`: shown while `connect()` is pending for a wallet on the phone. Seeker Connect shows its own progress screen, so skip this for Seeker.
- `wallet-error`: shown when the user rejects or the request times out. "Try again" retries the same wallet.
- `no-wallet`: shown when no wallet can connect from this browser (iPhone Safari, or none installed). Each "Open" button uses that wallet's documented browse deep link to open the current page inside the wallet app.
- `web-connect-wallet`: lists the Wallet Standard wallets found in this browser and marks the last one used. The QR code holds the current page URL.
- `your-name`: shown once, after the first connect, when the wallet has no name in `profiles`. "Save name" is a signed write. "Skip for now" shows the short wallet address instead. On browser, use the same content in a centered window.

## Tokens

| Name | Hex |
|---|---|
| Ink | #17153B |
| Signal | #3A2BFF |
| Night | #0F0E2A |
| Ground | #EEF0F5 |
| Paper | #FFFFFF |
| Quiet ink | #55536F |
| Line | #E3E4EC |
| Band Trusted | #FFD60A |
| Band Reliable | #FF6B2C |
| Band New | #FFFFFF with Ink outline |
| Band Flaky | #D32F32 |

Type: Archivo only. Display and money at width 125, weight 800. Band print at width 62. Body at width 100.

Motion respects `prefers-reduced-motion`.
