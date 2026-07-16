#!/usr/bin/env bash
# Generate an FPE key file for BookMD.
# Usage: scripts/gen_fpe_key.sh [output_path]
# Default: priv/fpe/key.bin

set -euo pipefail

OUTPUT="${1:-priv/fpe/key.bin}"
mkdir -p "$(dirname "$OUTPUT")"

if [ -f "$OUTPUT" ]; then
  echo "Key already exists at $OUTPUT (not overwriting)"
  exit 0
fi

# Generate 32 random bytes for AES-256
head -c 32 /dev/urandom > "$OUTPUT"
echo "FPE key written to $OUTPUT"
