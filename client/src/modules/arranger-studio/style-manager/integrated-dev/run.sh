#!/usr/bin/env bash
# MT-05V2.R06B · Integrated development environment: Admin Dashboard + Style Manager on a Worker + D1 test bed. TEST ONLY.
#
#   ARRANGER_CORE_SOUND_ASSETS=<dir with the Core Sound Library 03D sample files> \
#   ARRANGER_MINIFLARE_DIR=<dir whose node_modules contains miniflare> \
#   bash client/src/modules/arranger-studio/style-manager/integrated-dev/run.sh [persist-dir] [--fresh]
#
# Then open http://127.0.0.1:4197/admin/styles after choosing a test account (see the page it prints).
# MT-05V2.R07: the student's Arranger Studio is at http://127.0.0.1:4197/dev/arranger-studio (Member account).
# MT-05V2.R08: the main app routes it too: http://127.0.0.1:4197/arranger-studio (Home banner "Mở Arranger Studio").
# Needs: pnpm install done; python3 (the SFF parser); a built Worker (this script runs `pnpm build:sites` if dist/server/index.js is missing).
# miniflare is not a dependency of the repository: `mkdir -p ~/arranger-tools && cd ~/arranger-tools && npm i miniflare`.
set -euo pipefail
set -m   # every background job leads its own process group, so Ctrl+C stops vite/workerd too, not only the wrapper
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
repo="$(cd "$here/../../../../../.." && pwd)"
persist="${1:-${TMPDIR:-/tmp}/arranger-r06b-persist}"
fresh=""; [[ "${2:-}" == "--fresh" || "${1:-}" == "--fresh" ]] && fresh="--fresh"
[[ "${1:-}" == "--fresh" ]] && persist="${TMPDIR:-/tmp}/arranger-r06b-persist"
: "${ARRANGER_CORE_SOUND_ASSETS:?Set ARRANGER_CORE_SOUND_ASSETS to the directory that holds the Core Sound Library 03D samples}"
: "${ARRANGER_MINIFLARE_DIR:?Set ARRANGER_MINIFLARE_DIR to a directory whose node_modules contains miniflare}"
dev_port="${ARRANGER_INTEGRATED_PORT:-4187}"
bed_port="${ARRANGER_TESTBED_PORT:-4197}"
cd "$repo"
[[ -f dist/server/index.js ]] || pnpm build:sites

pids=()
cleanup() { for pid in "${pids[@]:-}"; do kill -- "-$pid" 2>/dev/null || kill "$pid" 2>/dev/null || true; done; }
trap cleanup EXIT INT TERM

ARRANGER_INTEGRATED_PORT="$dev_port" pnpm exec vite --config client/src/modules/arranger-studio/style-manager/integrated-dev/vite.config.ts &
pids+=($!)
for _ in $(seq 1 100); do curl -fs "http://127.0.0.1:$dev_port/" >/dev/null && break; sleep 0.3; done
node client/src/modules/arranger-studio/tools/style-server-testbed.mjs "$persist" "$bed_port" "http://127.0.0.1:$dev_port" $fresh &
pids+=($!)
for _ in $(seq 1 100); do curl -fs -H 'cookie: tk-test-user=member' "http://127.0.0.1:$bed_port/api/styles/session" >/dev/null && break; sleep 0.3; done

cat <<TEXT

Integrated development environment is running (test accounts only; nothing here is production).
  Choose an account:   http://127.0.0.1:$bed_port/dev/accounts
  Admin Dashboard:     http://127.0.0.1:$bed_port/admin        -> "Style Manager"
  Member's library:    http://127.0.0.1:$bed_port/dev/member-style-library
  Arranger Studio:     http://127.0.0.1:$bed_port/arranger-studio       (main app route; Home has a banner)
  Studio (dev page):   http://127.0.0.1:$bed_port/dev/arranger-studio   (choose "Thành viên B" first)
Data persists in: $persist   (delete it, or pass --fresh, to start empty)
Press Ctrl+C to stop.
TEXT
wait
