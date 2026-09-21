#!/usr/bin/env bash
set -euo pipefail
OUT_DIR="${1:-./data/backups}"
mkdir -p "$OUT_DIR"
STAMP=$(date +%Y%m%d-%H%M%S)
OUT_FILE="$OUT_DIR/scm-$STAMP.sql"
CONTAINER=$(docker ps --format '{{.Names}}' | grep -E 'postgres|scm-p0-pg' | head -n1 || true)
if [[ -z "$CONTAINER" ]]; then
  echo "No postgres container found" >&2
  exit 1
fi
docker exec "$CONTAINER" pg_dump -U scm -d scm > "$OUT_FILE"
if [[ ! -s "$OUT_FILE" ]]; then
  echo "Backup file empty: $OUT_FILE" >&2
  exit 1
fi
echo "Backup written: $OUT_FILE"
