# The meeting point

A small WebSocket service for several visitors in one universe. **Private for now**: the service lets in only pages that send the key from a private link (`?live=…`), and connects only after the visitor has agreed. The key is not in this repository, only its SHA-256 (`DOOR` in `index.js`, with the command for a new one; after a change all old links are dead). Whoever is invited gets the key with the link and can pass it on. It passes on who is where and
keeps nothing about visitors: no database, no log. Addresses are only counted in memory, while someone is connected.

`rooms.js` holds the rules (no network), `index.js` the connections. Tests: `tests/server.test.mjs` in the main folder.

## Messages

JSON both ways, one room per body. Names are rolled by the service, and there is no free text.

**Protocol 3 / world 1:** connect to `/live?v=3&world=1`; the existing private-link WebSocket subprotocol is unchanged. The service rejects missing or incompatible versions (HTTP 426). The `hi` message echoes both versions; the browser declines an incompatible server. Reload old tabs after deployment; solo play remains available. Bump `LIVE_WORLD` in `protocol.js` when stable body IDs, city placement or globe-coordinate semantics become incompatible.

| From the page | |
|---|---|
| `{ t: 'join', room: 'Sun/Mars', R, pose?, fork? }` | enter a room (and leave the last one); `R`: the world's radius in metres (100 to 1e9), by which the service measures who is near this visitor; `fork`: the number (20 letters and digits, made by the page) of a universe of somebody's own. Same room, other number: they do not meet. `here` and `full` repeat it, `who` leaves such rooms out |
| `{ t: 'at', u: [x, y, z], h, yaw, doing, ship? }` | the direction on the globe's map, metres above the ground there, heading (radians from the map's north), `walk`, `drive` or `fly`, the place of the ship |
| `{ t: 'emote', what }` | one of a fixed list (`EMOTES`) |
| `{ t: 'time', days }` | offers the date in one's universe (days since J2000) to those in view, only when the visitor presses a button |
| `{ t: 'leave' }`, `{ t: 'who' }` | leave the room; how many are where |
| `{ t: 'where', mode, star?, near?, u?, rel?, pc?, q?, burn? }` | where in the universe (`src/net/whereabouts.js` says what the fields mean); report to the service on change, at most 1 Hz |
| `{ t: 'locate', id, request }` | explicitly request one visitor's current place (one request per second; positive integer request ID) |

| From the service | |
|---|---|
| `{ t: 'hi', id, name, v, world }` | on connecting |
| `{ t: 'here', room, players }`, `{ t: 'full', room }` | the answer to `join` |
| `{ t: 'came', id, name }`, `{ t: 'left', id }` | others in the room, wherever they are on that world: names only, as in `here` |
| `{ t: 'emote', id, what }` | a gesture of somebody in view |
| `{ t: 'time', id, days }` | somebody in view offers their date |
| `{ t: 'at', players, out? }` | who in view has moved or has come into view, at most ten times a second; `out`: ids that have gone out of view (still in the room, but no longer told where) |
| `{ t: 'who', online, rooms }` | |
| `{ t: 'sky', all?, at, gone? }` | coarse mode/star/body/name changes, and precise ship offsets (with `q`, how the ship is turned, and `burn`) only within the same system; `all`: replace discovery snapshot on initial report or scope change; `gone`: who has left |
| `{ t: 'located', id, request, at }` | one-shot response, latest claimed position or `null` if missing, separate universe, rate-limited or unavailable; never cached in the global list |

Ground and interstellar movement do not send precise global updates. On the ground, places and gestures go only to those in view (`inView` in `rooms.js`): figures come into view at 3 km and go out of it at 3.6 km, ships at 8 and 9 km, measured straight through the globe from the receiver's place. The page draws them up to 2.5 and 7.5 km. Coarse interstellar presence is marked `interstellar: true`, with no position; whoever follows such a ship asks with `locate` every 2.5 s (`src/net/pursuit.js`). Local system flight offsets may still fan out within the same system. The service does not verify physical truth of client claims. Exact locate is available to other opted-in, connected visitors; consent should explain this clearly.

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
cd ~/planetarium-live/server
npm run --silent try > ~/remarks.md     # fifty situations to read through first, about one cent
systemctl --user restart planetarium-live  # {"remarks":true} in /live/health
```

Set a monthly limit in the Claude Console as well. To switch it off: delete the file and restart.

## Trying it here

```sh
npm install --prefix server
DOOR=open ORIGINS=http://localhost:5173 npm start --prefix server   # port 8765, or PORT=…; then open the page with ?live=anything
curl localhost:8765/live/health
```

## On an Uberspace 8

The deployment (`.github/workflows/deploy.yml`) copies this folder to `~/planetarium-live/server` after every push to `main` and runs `install.sh`
there. That installs the packages, writes the systemd user service, leads `/live` to it and restarts it when its files have changed. It stops
without touching anything if the port or the address belongs to something else. It lives outside the web folder, because the deployment deletes
everything there that is not part of the page.

`curl https://planetarium.thomas-niebler.de/live/health` answers `{"ok":true,…}`; `addresses` says whether the proxy names the visitors' addresses
(only then does the limit per address work). Logs: `journalctl --user -u planetarium-live`.

Remove: delete the two last steps of the workflow, then `uberspace web backend del planetarium.thomas-niebler.de/live`,
`systemctl --user disable --now planetarium-live`, `rm ~/.config/systemd/user/planetarium-live.service`, `systemctl --user daemon-reload`, `rm -r ~/planetarium-live`.

## Local performance measurement

From the repository root after `npm ci`, run `node tools/bench-live.mjs 200 15 hotspot` (or `distributed`, `idle`, `churn`, `slow-reader`). The benchmark creates a separate loopback-only server process and synthetic clients, and outputs aggregate JSON. It does not contact the deployed service. The optional numeric observer in `createLive` is disabled during normal operation. See [the baseline and interpretation](../docs/live-performance.md).
