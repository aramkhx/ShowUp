#!/bin/sh
# Copies the built IDL and its TypeScript type into @showup/shared (used by the web app and
# the Android app).
set -eu
cd "$(dirname "$0")/.."
mkdir -p ../shared/src/idl
cp target/idl/showup.json ../shared/src/idl/showup.json
cp target/types/showup.ts ../shared/src/idl/showup.ts
echo "sync-idl: copied IDL and types to shared/src/idl"
