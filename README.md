# ShowUp

**Say you'll come. Then come.**

An open-source events app on Solana where every RSVP has a small USDC deposit behind it. People who come get their deposit back, plus a share of the no-shows' deposits. Your wristband colour shows how reliable you are.

> Work in progress.

## The problem

_To be written in step 13._

## How it works

_To be written in step 13._

## Architecture

_To be written in step 13._

## Money math

_To be written in step 13._

## Business model

_To be written in step 13._

## Trust model and known limitations

_To be written in step 13._

## Program ID and explorer links

Deployed on **Solana devnet** (Anchor 1.2.2, SBPF v2):

| What | Address |
|---|---|
| Program | [`BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8`](https://explorer.solana.com/address/BgpN4BDbJAvGU3oarDD77JuZ91MLbSXgVxifgpsfERm8?cluster=devnet) |
| Test USDC mint | [`92y3yFPF7KpAvE1A2Wj6eHrbiTuoLifBgDxCYwVXXvGJ`](https://explorer.solana.com/address/92y3yFPF7KpAvE1A2Wj6eHrbiTuoLifBgDxCYwVXXvGJ?cluster=devnet) |
| Config | [`329w9Us88VPqUXoenTHrah3ccehc4NgjvJ5KePCE8ZcX`](https://explorer.solana.com/address/329w9Us88VPqUXoenTHrah3ccehc4NgjvJ5KePCE8ZcX?cluster=devnet) |
| Treasury | [`97Yoz23AygcfAqoAfWr42gtXa4veA8BVRHqdc4GiZKw9`](https://explorer.solana.com/address/97Yoz23AygcfAqoAfWr42gtXa4veA8BVRHqdc4GiZKw9?cluster=devnet) |

All public addresses are in [`program/deployments/devnet.json`](program/deployments/devnet.json).

## Run it locally

_To be written in step 13._

## How Solana powers it

_To be written in step 13._

## ShowUp at the door (Android)

A native Android app in [`/mobile`](mobile), built with Expo and React Native from the official Solana Mobile template. No web views.

- **Connect:** Mobile Wallet Adapter (MWA) opens Phantom, Solflare or any Solana wallet on the phone. On a Seeker, a "Connect with Seeker" card is offered first (Seeker Connect).
- **My tickets:** your open RSVPs read from the ShowUp program on devnet, with event details from Supabase.
- **Ticket:** the rotating QR (a new code every 15 seconds). The wallet signs the same ticket-key message as the web app, so phone and web get the same ticket key. The key is kept in the Android Keystore (expo-secure-store).
- **Door (hosts):** scan tickets with the camera (expo-camera). Codes are checked on the phone against the attendee's on-chain ticket key, then `check_in` is signed by the phone's own scanner key: one host approval through MWA sets it up (`set_scanner_key` plus 0.01 SOL for fees), with no wallet pop-ups at the door after that. "Find by name" checks in people whose phone died.

Creating, settling and payouts stay in the web app. Logic shared by both apps (ticket codes and keys, door-scan rules, money math, PDAs, error copy, the IDL) lives in [`/shared`](shared) (`@showup/shared`).

**Run it:** see [`mobile/README.md`](mobile/README.md). Device test notes are in [`docs/android.md`](docs/android.md). A signed release APK is coming.

## Repository layout

| Path | What's there |
|---|---|
| `/program` | Anchor program (Rust) and devnet scripts |
| `/app` | Next.js web app |
| `/mobile` | Android app (Expo, React Native, Mobile Wallet Adapter) |
| `/shared` | Logic shared by the web and Android apps |
| `/design` | UI designs: the source of truth for how ShowUp looks |

## License

[MIT](LICENSE)
