# The meeting point

A small WebSocket service for several visitors in one universe. The page uses it only with `?live` in the address, and only after the visitor has agreed. It passes on who is where and
keeps nothing about visitors: no database, no log. Addresses are only counted in memory, while someone is connected.

`rooms.js` holds the rules (no network), `index.js` the connections. Tests: `tests/server.test.mjs` in the main folder.

## Messages

JSON both ways, one room per body. Names are rolled by the service, and there is no free text.

| From the page | |
|---|---|
| `{ t: 'join', room: 'Sun/Mars', pose? }` | enter a room (and leave the last one) |
| `{ t: 'at', u: [x, y, z], h, yaw, doing, ship? }` | the direction on the globe's map, metres above the ground there, heading (radians from the map's north), `walk`, `drive` or `fly`, the place of the ship |
| `{ t: 'emote', what }` | one of a fixed list (`EMOTES`) |
| `{ t: 'leave' }`, `{ t: 'who' }` | leave the room; how many are where |

| From the service | |
|---|---|
| `{ t: 'hi', id, name }` | on connecting |
| `{ t: 'here', room, players }`, `{ t: 'full', room }` | the answer to `join` |
| `{ t: 'came', … }`, `{ t: 'left', id }`, `{ t: 'emote', id, what }` | others in the room |
| `{ t: 'at', players }` | everyone who moved, at most ten times a second |
| `{ t: 'who', online, rooms }` | |

Limits: pages from our own address only, 200 connections, 12 per visitor's address (if the proxy names it), 24 people per room, 512 bytes and
15 messages a second. Whoever sends anything else is disconnected.

## Remarks of the Lanternfolk

`POST /live/remark` asks Claude Haiku 5.5 for one or two sentences (`remarks.js`). It is off unless there is a key.

- The page sends an event, an attitude, beliefs and counts, all from fixed lists, and the name of the Lanterner. The service writes the
  prompt itself, so nobody can put words into it. Nothing that identifies the visitor is passed on.
- At most one dollar a day (UTC), counted before each call and written to `~/.planetarium-live-spent.json`; one remark per visitor in 20 seconds; 3 seconds
  to answer. Otherwise the answer is `{ "text": null, "why": … }` and the page uses its fixed sentences.
- On the page it is being tried out: only with `?folk-ai` in the address, and only after the visitor has agreed.

The key belongs to the machine only, never into the repository or the page:

```sh
(umask 077; read -rsp 'Key: ' K; echo "ANTHROPIC_API_KEY=$K" > ~/.planetarium-live.env)
cd ~/planetarium-live && git pull && cd server && npm ci
npm run --silent try > ~/remarks.md     # fifty situations to read through first, about one cent
supervisorctl restart planetarium-live  # {"remarks":true} in /live/health
```

Set a monthly limit in the Claude Console as well. To switch it off: delete the file and restart.

## Trying it here

```sh
npm install --prefix server
ORIGINS=http://localhost:5173 npm start --prefix server   # port 8765, or PORT=…
curl localhost:8765/live/health
```

## On an Uberspace 7

It must not live in the web folder: the deployment deletes everything there that is not part of the page. Once, over SSH:

```sh
git clone --depth 1 https://github.com/thomasniebler/planetarium.git ~/planetarium-live
cd ~/planetarium-live/server && npm ci
mkdir -p ~/etc/services.d
cat > ~/etc/services.d/planetarium-live.ini <<'INI'
[program:planetarium-live]
directory=%(ENV_HOME)s/planetarium-live/server
command=node index.js
environment=PORT="8765"
autostart=yes
autorestart=yes
startsecs=10
INI
supervisorctl reread && supervisorctl update && supervisorctl status planetarium-live
uberspace web backend set planetarium.thomas-niebler.de/live --http --port 8765
curl https://planetarium.thomas-niebler.de/live/health    # {"ok":true,"online":0,"rooms":0,"remarks":false}
```

Update: `cd ~/planetarium-live && git pull && cd server && npm ci && supervisorctl restart planetarium-live`.
Remove: `uberspace web backend del planetarium.thomas-niebler.de/live`, `supervisorctl stop planetarium-live`, then delete the ini file and the folder.
