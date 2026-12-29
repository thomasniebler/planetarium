#!/bin/bash
# Puts the meeting point on an Uberspace 8 and keeps it up to date. The deployment copies this folder to
# ~/planetarium-live/server and runs this script there after every push; it can also be run by hand. Running it again changes
# nothing that is already right, and the service only restarts when its files have changed.
set -euo pipefail
NAME=planetarium-live PORT=${PORT:-8765} WHERE=${WHERE:-planetarium.thomas-niebler.de/live}
cd "$(dirname "$0")"
HERE=$PWD UNIT=$HOME/.config/systemd/user/$NAME.service STAMP=../installed
export XDG_RUNTIME_DIR=${XDG_RUNTIME_DIR:-/run/user/$(id -u)}
say() { echo "[$NAME] $*"; }
fail() { say "$*" >&2; exit 1; }
health() { curl -fsS --max-time 5 "http://localhost:$PORT/live/health" 2>/dev/null; }
answers() { for _ in $(seq "$1"); do health > /dev/null && return 0; sleep 1; done; return 1; }

node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 20 || (a === 20 && b >= 12) ? 0 : 1)' \
  || fail "Node $(node --version) is too old, 20.12 is needed: see: uberspace tool --help"

# the first time: neither the port nor the address may belong to something else
domain=${WHERE%%/*} path=/${WHERE#*/}
backend=$(COLUMNS=250 uberspace web backend list | awk -v d="$domain" -v p="$path" '$1 == d && $2 == p')
if [ -n "$backend" ] && ! grep -qw "$PORT" <<< "$backend"; then fail "$WHERE already leads somewhere else: $backend"; fi
if [ ! -e "$UNIT" ] && (exec 3<> "/dev/tcp/localhost/$PORT") 2>/dev/null; then fail "port $PORT is already taken by something else"; fi

unit="[Unit]
Description=$NAME

[Service]
WorkingDirectory=$HERE
Environment=PORT=$PORT
ExecStart=/usr/bin/node index.js
Restart=always

[Install]
WantedBy=default.target"
now=$({ echo "$unit"; node --version; cat ./*.js package.json package-lock.json; } | sha256sum)

if [ "$now" = "$(cat "$STAMP" 2>/dev/null)" ] && [ -d node_modules ] && health > /dev/null; then
  say "unchanged, still running"
else
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  mkdir -p "$(dirname "$UNIT")"
  echo "$unit" > "$UNIT"
  systemctl --user daemon-reload
  systemctl --user enable "$NAME"
  systemctl --user restart "$NAME"
  if ! answers 20; then systemctl --user status "$NAME" --no-pager || true; journalctl --user -u "$NAME" -n 50 --no-pager || true; fail "it does not answer"; fi
  echo "$now" > "$STAMP"
  say "installed and running"
fi

[ -n "$backend" ] || uberspace web backend add "$WHERE" PORT "$PORT"
health; echo
