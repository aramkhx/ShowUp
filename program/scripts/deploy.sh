#!/bin/sh
# Builds and deploys (or upgrades) the program. CLUSTER=devnet (default) or localnet.
set -eu
cd "$(dirname "$0")/.."
CLUSTER="${CLUSTER:-devnet}"
case "$CLUSTER" in
  devnet) URL="${RPC_URL:-https://api.devnet.solana.com}" ;;
  localnet) URL="${RPC_URL:-http://127.0.0.1:8899}" ;;
  *) echo "Unknown CLUSTER=$CLUSTER (use devnet or localnet)"; exit 1 ;;
esac
KEYPAIR="${ADMIN_KEYPAIR:-$HOME/.config/solana/id.json}"
PROGRAM_KEYPAIR="keys/showup-keypair.json"
if [ ! -f "$PROGRAM_KEYPAIR" ]; then
  echo "Missing $PROGRAM_KEYPAIR (the program's keypair; never committed)."; exit 1
fi

# SBPF v2: active on devnet and mainnet (v3, Anchor's default, is not yet).
anchor build --arch v2
SIZE=$(wc -c < target/deploy/showup.so | tr -d ' ')
echo "Deploying $SIZE bytes to $CLUSTER ($URL) as $(solana address -k "$KEYPAIR")"
echo "Balance: $(solana balance -k "$KEYPAIR" --url "$URL")"
solana program deploy target/deploy/showup.so \
  --program-id "$PROGRAM_KEYPAIR" \
  --keypair "$KEYPAIR" \
  --url "$URL"
sh scripts/sync-idl.sh
PROGRAM_ID=$(solana address -k "$PROGRAM_KEYPAIR")
echo "Program: $PROGRAM_ID"
[ "$CLUSTER" = devnet ] && echo "Explorer: https://explorer.solana.com/address/$PROGRAM_ID?cluster=devnet"
