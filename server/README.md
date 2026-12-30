# DBU online: boards, ghosts, achievements

A tiny backend for The Distance Between Us: one Cloudflare Worker (`src/index.ts`) and one D1 database, sized for
Cloudflare's **free** plan. Players are anonymous (a name, an id and a secret token kept in the browser). The game's
client is `../src/online.ts`; it does nothing until the build sets `VITE_DBU_API`.

## Deploy (the owner, once)

1. Make a free Cloudflare account at https://dash.cloudflare.com/sign-up (Workers Free needs no card).
2. `cd server && npm install && npx wrangler login` (a browser window opens; allow it).
3. `npx wrangler d1 create dbu`, then paste the printed `database_id` into `wrangler.toml`, replacing
   `00000000-0000-0000-0000-000000000000`.
4. `npx wrangler d1 migrations apply DB --remote`
5. `npx wrangler secret put RUN_SECRET` and paste a long random string (`openssl rand -base64 48` makes one).
6. `npx wrangler secret put ADMIN_KEY` and paste another one. Keep it: it is the moderation key.
7. Check `ALLOWED_ORIGINS` in `wrangler.toml`. It holds the two local ports and the public site,
   `https://distance-between-us.keshav-madhav.com` (from `public/CNAME`). Change that entry if the game lives
   elsewhere.
8. `npx wrangler deploy`. The first deploy asks you to pick a `workers.dev` subdomain, then prints the URL,
   e.g. `https://dbu-online.<you>.workers.dev`.
9. Check it: `curl https://dbu-online.<you>.workers.dev/v1/health` should print `{"ok":true,"courses":42}`.
10. Point the game at it. For local dev, put `VITE_DBU_API=https://dbu-online.<you>.workers.dev` in the game's `.env`.
    For the live site, which GitHub Actions builds, add a repository variable `VITE_DBU_API` (Settings → Secrets and
    variables → Actions → Variables) and give the build step in `.github/workflows/pages.yml` an
    `env: { VITE_DBU_API: ${{ vars.VITE_DBU_API }} }`. The URL is not a secret.

After a schema change: add `migrations/000N_*.sql`, then `npx wrangler d1 migrations apply DB --remote`.
After the solver improves a course: `npm run floors`, then `npx wrangler deploy`.

## Endpoints

Auth is `Authorization: Bearer <id>:<token>`. Errors are `{"error":{"code","message",...}}` with an HTTP status.

| Method and path | What it does |
|---|---|
| `POST /v1/players` `{name}` | Creates a player and returns `{id, token, name, tag, display}`. Names are 2-16 characters and filtered. A look-alike of a taken name gets a tag and shows as `NAME#1234`. |
| `GET /v1/players/me` | Returns who the token belongs to. |
| `PATCH /v1/players/me` `{name}` | Renames the player. |
| `POST /v1/runs/start` `{course, sub, ship}` | Returns `{runToken, expiresAt}`: HMAC-signed over player, course, format, ship, issue time and a nonce. Valid for 30 min. Call it at the countdown. |
| `POST /v1/runs/finish` `{runToken, timeMs, replay?, meta?}` | Checks the run, stores it, updates the best and returns `{runId, rank, total, pb, improved, ghostKept}`. |
| `GET /v1/boards/:course?sub=race&limit=10&around=<id>` | Returns `{total, top[], me, around[]}`. `around[]` holds up to two entries either side of that player. Cached for `BOARD_CACHE_S` seconds. |
| `GET /v1/ghosts/:runId` | Returns the replay bytes. Decode them with `decodeReplay` in `src/online.ts`. Returns 404 if the replay wasn't kept. |
| `GET /v1/players/:id/history?limit=20` | Returns the player's newest runs and personal bests. |
| `GET` / `POST /v1/players/me/achievements` `{ids:[]}` | Lists or records unlocks. These are client-reported and not verified. |
| `DELETE /v1/runs/:id` (admin) | Deletes a run. If it was the player's best, their next best run takes its place. |
| `POST /v1/players/:id/ban` (admin) `{banned?: false}` | Bans or unbans. A ban takes the player off every board and stops their ghosts being served. An unban rebuilds their bests. |
| `GET /v1/admin/runs?flagged=1&player=<id>&limit=50` (admin) | Lists the newest runs, with their flags. |
| `GET /v1/health` | Liveness check. |

Formats (`sub`) are `race`, `trial` and `duel`. Courses are the keys of `src/floors.json`: every course in
`src/course.ts` except ORBIT, which has no race.

### What a finish is checked for

The server re-simulates nothing. It checks:

- The token is genuine, unexpired, single-use and belongs to this player.
- At least `timeMs − 3 s` of real time has passed since the token was issued.
- `timeMs` is no faster than the course's floor.
- The player has finished at most 40 runs in 10 min, and the IP at most 120. A new player per IP is allowed 5 times an hour. Limits are in `RATE_LIMITS`.
- The replay is at most 200 KB and is a DBU tape.

Runs within 2% of the floor get flag 1, and runs sent without a replay get flag 2. Both show up for moderators.

### Course floors (`src/floors.json`, `npm run floors`)

`floorMs = floor(0.97 × min(IDEAL_T in src/course.ts, public/lines/<c>.json, public/lines/<c>-rogue.json, valid tools/optruns/solver/runs/<c>-{ideal,rogue}.json), to 10 ms)`

The fastest known optimal run is ROGUE on almost every course. ROGUE counts because cutting corners and skipping gates
are legal player choices. The 3% covers solver improvements and better human lines. A course with no solver run would
fall back to `0.6 × MEDAL_H`; none needs that today.

### Replays

`finishRun` packs the game's input tape (main.ts `inputRec`: 3 numbers a step) into `DBU1` + a JSON header + byte-shuffled float32
planes, gzipped with `CompressionStream`. A 40 s run comes to about 2–5 KB. Float32 is lossless here because the game plays
every replay from a Float32Array.

The server keeps the replay of every personal best, plus the 50 fastest runs per course and format. Other runs keep no
replay. A daily cron drops runs older than `RUN_KEEP_DAYS` (180) that are no one's best and hold no replay, and clears
old rate-limit counters.

## Moderating

```sh
API=https://dbu-online.<you>.workers.dev; KEY='<your ADMIN_KEY>'
curl -s "$API/v1/admin/runs?flagged=1" -H "X-Admin-Key: $KEY"             # suspicious (near-floor) runs, newest first
curl -s "$API/v1/admin/runs?player=<id>" -H "X-Admin-Key: $KEY"           # one player's runs
node scripts/ghost2json.mjs "$API" <runId>                                 # the run as a replay file → game: SETTINGS → LOAD FILE
curl -s -X DELETE "$API/v1/runs/<runId>" -H "X-Admin-Key: $KEY"           # remove one run
curl -s -X POST "$API/v1/players/<id>/ban" -H "X-Admin-Key: $KEY"         # ban (off every board)
curl -s -X POST "$API/v1/players/<id>/ban" -H "X-Admin-Key: $KEY" -H 'Content-Type: application/json' -d '{"banned":false}'   # unban
```

## Free-plan limits at this scale (< 500 players)

- **Workers: 100,000 requests a day.** A race costs 2 requests (start and finish), plus board views. 500 players racing 30 times
  a day is about 30k requests. Past the cap, requests fail until 00:00 UTC. The client then throws `OnlineError` and the
  game plays on offline.
- **CPU: 10 ms a request.** Time spent waiting on D1 doesn't count. Local measurement put requests at about 1 ms of
  worker time. The heaviest one, a finish with a 200 KB replay, decodes it natively (`Uint8Array.fromBase64`).
- **D1: 5 million rows read and 100,000 rows written a day; 500 MB per database (5 GB per account).** A finish writes about
  6–10 rows (rate counters, the run and its index entries, the best when it improves), so about 10k finishes a day.
  A board view reads roughly 3 rows per entry shown, plus one per player ahead of the `around` player. The per-board
  totals are kept in a table, so nothing counts a whole board on every view.
- **Storage:** a kept replay is about 2–6 KB. Even 500 players × 30 bests is about 75 MB. Runs without replays are about
  150 bytes each and are pruned after 180 days.
- **Edge cache:** board responses go through the Cache API. Cloudflare documents it as working on custom domains, and
  on `workers.dev` it may do nothing. Browsers still cache for `BOARD_CACHE_S`. If boards ever get busy, add a custom
  domain such as `api.<your domain>` in the dashboard.
- **Cron Triggers and Workers Logs** are included in the free plan. The worker never logs request bodies, tokens or IP
  addresses; rate limits store only a keyed hash of the IP.

## Local dev and the smoke test (no Cloudflare account needed)

```sh
cd server && npm install
cp .dev.vars.example .dev.vars                       # local RUN_SECRET / ADMIN_KEY
npx wrangler d1 migrations apply DB --local
npx wrangler dev --local --port 8787 --var BOARD_CACHE_S:0
node test/smoke.mjs                                  # in another terminal: every endpoint, rejections included
```

`test/smoke.mjs` wipes the **local** database first and refuses to run against anything that isn't localhost. It forges
aged run tokens with the local `RUN_SECRET`, so it can test finishes without waiting out real races. One real
start→finish pair does wait about 15 s. It ends by printing the worker time per request, taken from the dev server's
traces.

Type-check the worker with the game's TypeScript: `npm run typecheck` (`../node_modules/.bin/tsc -p .`).
`worker-configuration.d.ts` is generated by `npx wrangler types`; re-run that after changing `wrangler.toml`.

## Wiring it into the game (for the UI work)

- When a race starts (`startRace`, not a replay: `runIsReplay` false), call `startRun(course.def.id, subMode, MODELS[shipPick])`.
- At the finish, call `finishRun(ticket.runToken, me.finishTime * 1000, { course, sub: subMode, rivals: String(race.aiBoost),
  assist: player.assist, engine: ENGINE, countdown: gridRec > 30, grid: race.gridLen, time: me.finishTime, steps: inputRec })`.
  These are the same fields `downloadRun` saves.
- A ghost from `ghost(runId)` has the shape of `ReplayFile`, so it plays through `playReplay`.
