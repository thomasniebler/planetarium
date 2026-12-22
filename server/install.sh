#!/bin/bash
# Puts the meeting point on an Uberspace 7 and keeps it up to date. The deployment copies this folder to
# ~/planetarium-live/server and runs this script there after every push; it can also be run by hand. Running it again changes
# nothing that is already right, and the service only restarts when its files have changed.
set -euo pipefail
NAME=planetarium-live PORT=${PORT:-8765} WHERE=${WHERE:-planetarium.thomas-niebler.de/live}
cd "$(dirname "$0")"
HERE=$PWD INI=$HOME/etc/services.d/$NAME.ini STAMP=../installed
say() { echo "[$NAME] $*"; }
fail() { say "$*" >&2; exit 1; }
health() { curl -fsS --max-time 5 "http://localhost:$PORT/live/health" 2>/dev/null; }
answers() { for _ in $(seq "$1"); do health > /dev/null && return 0; sleep 1; done; return 1; }

node -e 'const [a, b] = process.versions.node.split(".").map(Number); process.exit(a > 20 || (a === 20 && b >= 12) ? 0 : 1)' \
  || fail "Node $(node --version) is too old, 20.12 is needed: uberspace tools version use node 22"

# the first time: neither the port nor the address may belong to something else
backend=$(uberspace web backend list | grep -F "$WHERE " || true)
if [ -n "$backend" ] && ! grep -q "http:$PORT\b" <<< "$backend"; then fail "$WHERE already leads somewhere else: $backend"; fi
if [ ! -e "$INI" ] && (exec 3<> "/dev/tcp/localhost/$PORT") 2>/dev/null; then fail "port $PORT is already taken by something else"; fi

ini="[program:$NAME]
directory=$HERE
command=node index.js
environment=PORT=\"$PORT\"
autostart=yes
autorestart=yes
startsecs=5"
now=$({ echo "$ini"; node --version; cat ./*.js package.json package-lock.json; } | sha256sum)

if [ "$now" = "$(cat "$STAMP" 2>/dev/null)" ] && [ -d node_modules ] && health > /dev/null; then
  say "unchanged, still running"
else
  npm ci --omit=dev --ignore-scripts --no-audit --no-fund
  mkdir -p "$(dirname "$INI")"; new=; [ -e "$INI" ] || new=1
  echo "$ini" > "$INI"
  supervisorctl reread
  supervisorctl update "$NAME"                              # (starts it if it is new or its settings have changed)
  if [ -z "$new" ] || ! answers 10; then supervisorctl restart "$NAME"; fi
  if ! answers 20; then supervisorctl status "$NAME" || true; supervisorctl tail "$NAME" stderr || true; fail "it does not answer"; fi
  echo "$now" > "$STAMP"
  say "installed and running"
fi

[ -n "$backend" ] || uberspace web backend set "$WHERE" --http --port "$PORT"
health; echo
