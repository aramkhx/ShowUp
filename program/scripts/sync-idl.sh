#!/bin/sh
# Copies the built IDL and its TypeScript type into the web app.
set -eu
cd "$(dirname "$0")/.."
if [ ! -f ../app/package.json ]; then
  echo "sync-idl: ../app doesn't exist yet (step 5), skipping."
  exit 0
fi
mkdir -p ../app/src/idl
cp target/idl/showup.json ../app/src/idl/showup.json
cp target/types/showup.ts ../app/src/idl/showup.ts
echo "sync-idl: copied IDL and types to app/src/idl"
