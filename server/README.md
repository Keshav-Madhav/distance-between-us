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
(`0002_runs_board.sql`, the index the `since` boards read, is one such: apply it before deploying the worker that has them.)
After the solver improves a course: `npm run floors`, then `npx wrangler deploy`.

## Endpoints

Auth is `Authorization: Bearer <id>:<token>`. Errors are `{"error":{"code","message",...}}` with an HTTP status.

| Method and path | What it does |
|---|---|
| `POST /v1/players` `{name}` | Creates a player and returns `{id, token, name, tag, display}`. Names are 2-16 characters and filtered. A look-alike of a taken name gets a tag and shows as `NAME#1234`. |
| `GET /v1/players/me` | Returns who the token belongs to. |
| `PATCH /v1/players/me` `{name}` | Renames the player. |
| `POST /v1/runs/start` `{course, sub, ship}` | Returns `{runToken, expiresAt}`: HMAC-signed over player, course, format, ship, issue time and a nonce. Valid for 30 min. Call it at the countdown. |
| `POST /v1/runs/finish` `{runToken, timeMs, replay?, meta?, splits?}` | Checks the run, stores it, updates the best and returns `{runId, rank, total, pb, improved, ghostKept}`. `splits`: the race clock (whole ms) at each of the course's gates, the start line to the finish (see below). The same finish sent again (a retry after a lost response) gets the first one's result with `duplicate: true`; the token with another time gets 409 `token_used`. Never two runs. |
| `GET /v1/boards/:course?sub=race&limit=10&around=<id>&span=2&since=<ms>` | Returns `{total, top[], me, around[]}`. Each entry carries its run's `splits` (a comma list of ms) when it has them. `limit` is at most 20. `around[]` holds up to `span` (1-10, default 2) entries either side of that player. Ties rank by time, then who set it first, then player id. `since` (ms, at most 31 days back, floored to the minute) gives the board of bests set since then — each player's fastest run of the course and format created since, ranked the same way (the game's THIS WEEK); its entries' `runId` is that run. Cached for `BOARD_CACHE_S` seconds. |
| `GET /v1/ghosts/:runId` | Returns the replay bytes. Decode them with `decodeReplay` in `src/online.ts`. Returns 404 if the replay wasn't kept. |
| `GET /v1/players/:id/history?limit=20` | Returns the player's newest runs (at most 50) and personal bests. |
| `GET /v1/places?sub=trial&player=<id>` | Every board of a format at a glance (the game's course index): `{sub, player, boards[], places}` — `boards` holds each course that has runners, with its `total` and its `record` (`{timeMs, player, name, tag, display}`); with `player`, `places` holds that player's `{course, timeMs, rank}` on each board they're on (null without `player`). A place far down a long board can come back `rank: null` with `ahead` (at least that many ahead): see the rows read below. Cached for `BOARD_CACHE_S` seconds. |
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
- The replay is at most 64 KB as sent, and unpacks (gzip trailer size first, then inflated with a cap) to a well-formed
  DBU tape of this course and format, exactly as long as its header says, every input finite, with no more steps than
  the time allows (60 a second plus 15 s of grid). Every replay kept can be played.

Bodies must be `application/json` (or none): a form or `text/plain` post, which a page elsewhere could send without a
preflight, gets 415. Bodies are read only up to their cap, chunked or not.

Runs within 2% of the floor get flag 1, and runs sent without a replay get flag 2. Both show up for moderators.

Splits ("where you lose time", migration `0003_splits.sql`): a finish may carry `splits`, the race clock (whole ms,
penalties in) as the run passed each of the course's gates, the start line first and the finish last. They must be
exactly as many as the course has gates (`gates` in `src/floors.json`, measured from the game by `tools/gatecount.mjs`
into `scripts/gates.json`, folded in by `node scripts/floors.mjs --gates-only`), whole, never decreasing, from 0 to no
later than the run's time; anything else is 400 `splits_invalid`, and the game then sends the run without them. They are
stored on the run row (a comma list, ~200 bytes) and returned on the board's entries from the run row the board already
reads for its ghost flag, so they cost no extra rows read and no extra rows written. The game groups them into six
sectors by gate count (`src/online.ts sectorTimes`): the board card's WHERE YOU LOSE TIME, the results' sectors against
the ghost raced.

### Course floors (`src/floors.json`, `npm run floors`)

`floorMs = floor(0.97 × min(IDEAL_T in src/course.ts, public/lines/<c>.json, public/lines/<c>-rogue.json, valid tools/optruns/solver/runs/<c>-{ideal,rogue}.json), to 10 ms)`

The fastest known optimal run is ROGUE on almost every course. ROGUE counts because cutting corners and skipping gates
are legal player choices. The 3% covers solver improvements and better human lines. A course with no solver run would
fall back to `0.6 × MEDAL_H`; none needs that today.

### Replays

`finishRun` packs the game's input tape (main.ts `inputRec`: 3 numbers a step) into `DBU1` + a JSON header + byte-shuffled float32
planes, gzipped with `CompressionStream`. Measured with the autopilot's analog steering (the least compressible input):
about 200 bytes per second of racing, so SPRINT's 115 s run is 23 KB and SKYWAY's 49 s run 9.7 KB; ORBIT races about
5 bytes a second; key steering is smaller. The 64 KB cap holds a 5-minute analog run; a longer one is sent without its
replay and still counts. Float32 is lossless here because the game plays every replay from a Float32Array.

The server keeps the replay of every personal best, plus the 50 fastest runs per course and format. Other runs keep no
replay. A finish trims only what it changed (the best it replaced, and the replay it pushed out of the 50 fastest), so
it reads tens of rows, not the board. A daily cron sweeps any replay two finishes at once left over, drops runs older
than `RUN_KEEP_DAYS` (180) that are no one's best and hold no replay, and clears old rate-limit counters.

A `since` board (THIS WEEK) reads the runs of that course and format in the window through `runs_board` (about one row a
run in it, plus a row per runner for the name): a busy week of 500 players × 30 runs on one course would be ~15k rows a
view, so they are memoised like the boards (`BOARD_CACHE_S`) and the game asks for them only when THIS WEEK is opened,
with `since` on the hour (one cache key an hour).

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
  a day is about 30k requests. Past the cap, requests fail until 00:00 UTC. The client's calls then resolve to null
  (`lastError()` says why) and the game plays on offline.
- **CPU: 10 ms a request.** Time spent waiting on D1 doesn't count. Local workerd puts requests at about 1 ms of worker
  time. The heaviest, a finish with a full 64 KB replay (base64, gunzip, the tape check, the HMAC), is about 1.3 ms of
  CPU (3-4 ms wall locally on a loaded machine); on Cloudflare's runtime (a remote preview) 140 such heavy requests all
  passed with no CPU-limit errors (2026-12-30).
- **D1: 5 million rows read and 100,000 rows written a day; 500 MB per database (5 GB per account).** A finish writes about
  7–11 rows (rate counters, the run and its index entries — `runs_board`, for the `since` boards, among them — the best when it improves), so about 10k finishes a day.
  Rows read, measured on real D1 (a 200-entry board): a board view 61 (20 entries × 3 + the total); with `around`
  for a player outside the top 20, 61 + one index entry per player ahead + ~20 (276 for the last of 200); a ghost 2;
  a history 10–45; a course index (`/v1/places`) ~3 per board with runners plus the boards table for the records (memoised per
  format and shared by every player: 0 on a repeat), then the player's bests (an index entry each) and, per course they're
  on, the runners ahead of them counted through the board's index — at most 200 entries in all (`PLACE_SCAN`, split over
  their courses, ≤ 100 each) — and where that runs out, the runners behind, as many: a place is exact within that many of
  either end of its board, else `rank: null` (the board itself says exactly). So an index view reads at most ~400 + its
  bests + the records, however many courses or runners (a typical one, a few courses near the top: tens of rows); the
  game asks for it only while the index is open, at most every 30 s; a finish ~60 + one index entry per player ahead of it (68 at rank 4, 258 at rank 201). Before
  2026-12-30 those were 368 for a board view (limit 50 + around), 485–726 for a finish (it re-counted the board and
  scanned every kept replay). Boards are memoised in each isolate for `BOARD_CACHE_S` (0 rows on a repeat), and public
  GETs are limited per IP (`read`, in memory, plus the `READ_RL` rate-limiting binding), so a flood of reads can't
  spend the day's rows.
- **Storage:** a kept replay is about 2–6 KB. Even 500 players × 30 bests is about 75 MB. Runs without replays are about
  150 bytes each and are pruned after 180 days.
- **Edge cache:** board responses go through the Cache API. Cloudflare documents it as working on custom domains, and
  on `workers.dev` it does nothing, which is why each isolate also memoises boards. Browsers still cache for
  `BOARD_CACHE_S`. If boards ever get busy, add a custom domain such as `api.<your domain>` in the dashboard.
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

`test/smoke.mjs` wipes the **local** database first and refuses to run against anything that isn't localhost. To keep a
seeded database, run the suites against a second worker with its own: `npx wrangler dev --local --port 8788
--persist-to <dir> …` (migrate it with `npx wrangler d1 migrations apply DB --local --persist-to <dir>`) and
`DBU_API=http://127.0.0.1:8788 DBU_PERSIST=<dir> node test/smoke.mjs`. It forges
aged run tokens with the local `RUN_SECRET`, so it can test finishes without waiting out real races. One real
start→finish pair does wait about 15 s. It ends by printing the worker time per request, taken from the dev server's
traces.

`test/adversarial.mjs` throws hostile input at every endpoint (malformed and giant bodies, gzip bombs, forged and
reused tokens, look-alike and SQL-looking names, foreign origins, wrong admin keys) and checks the board's bookkeeping
(ties, bans, deletions, concurrent finishes, replay retention, the cron). It needs short rate windows, a board memo and
the rows-read header, and prints the D1 rows read per request kind:

```sh
npx wrangler dev --local --port 8787 --var BOARD_CACHE_S:2 --var DEBUG_METRICS:1 --var PLACE_SCAN:8 \
  --var RATE_LIMITS:create=3/10,rename=3/10,finish=12/10,finishIp=1000/600,start=10/10,read=30/10
node test/adversarial.mjs
```

On Cloudflare's real runtime, against the throwaway `dbu-preview` database (`preview_database_id`; the live `dbu`
is never touched): `npx wrangler d1 migrations apply DB --remote --preview`, then the same `wrangler dev` with
`--remote --test-scheduled` instead of `--local`, and `DBU_D1=preview node test/…`. Cloudflare sets the real
`CF-Connecting-IP` there, so for the smoke test pass generous `create`, `finishIp` and `read` limits; the suites skip the
CORS checks there, because wrangler's preview proxy refuses foreign `Origin` headers itself. (With `preview_database_id`
set, `--local` also keys its SQLite file by it: run `npx wrangler d1 migrations apply DB --local` once more.)

Type-check the worker with the game's TypeScript: `npm run typecheck` (`../node_modules/.bin/tsc -p .`).
`worker-configuration.d.ts` is generated by `npx wrangler types`; re-run that after changing `wrangler.toml`.

## Seed data for the local board (`scripts/seed-local.mjs`)

```sh
npx wrangler d1 migrations apply DB --local
node scripts/seed-local.mjs        # wipes the LOCAL database, then ~230 players, ~2600 runs, 14 real ghosts
```

It only ever runs `wrangler d1 execute DB --local`. THE SPRINT gets boards in all three formats, FROSTLINE in time trial
and grand prix, CALDERA in time trial. Every run gets splits: a ghost its tape's real ones (`scripts/seed-tapes/splits.json`,
made by `node scripts/tapesplits.mjs`, which bakes each tape in the game on the online dev server), the rest the course's
real split profile with a few percent of pace either way per sector, scaled to the run's time; a few bests keep none, and
THE SPRINT's time-trial board has a tie. The time-trial boards carry real ghosts, `scripts/seed-tapes/<course>-<sub>-<ms>.dbu`:
input tapes recorded from the game's autopilot (a few with seeded slow-downs), each on the runner whose time it is (the
fastest is the record), so racing one plays out exactly that time. Tapes go stale when the physics changes; record new
ones with the game's test hooks (`__g.autopilot`, `__g.fastSim`, `__g.inputs`) and pack them with
`src/online.ts encodeReplay`. Run the game against it with a second Vite (`VITE_DBU_API=http://127.0.0.1:8787 npx vite
--port 5418`) and a `wrangler dev` whose `ALLOWED_ORIGINS` includes that origin (`--var ALLOWED_ORIGINS:…`).

## Wiring it into the game (for the UI work)

The UI is `../src/onlineui.ts` (built only when the build sets `VITE_DBU_API`). Ships go up as `shipCode(model, body,
trim)` — `VANGUARD_3_7`, the model and its paint's two palette indices — so the board can show each run's paint swatch;
`parseShip` reads it back. Finishes the network ate are kept in a small queue (`submitRun`, `flushQueue` in
`../src/online.ts`) and sent until their run token expires (30 min).

- When a race starts (`startRace`, not a replay: `runIsReplay` false), call `startRun(course.def.id, subMode, MODELS[shipPick])`.
- At the finish, call `finishRun(ticket.runToken, me.finishTime * 1000, { course, sub: subMode, rivals: String(race.aiBoost),
  assist: player.assist, engine: ENGINE, countdown: gridRec > 30, grid: race.gridLen, time: me.finishTime, steps: inputRec })`.
  These are the same fields `downloadRun` saves.
- A ghost from `ghost(runId)` has the shape of `ReplayFile`, so it plays through `playReplay` (checked end to end on
  2026-12-30: a raced SENBON run, finished with its tape, downloaded as a ghost and loaded through LOAD FILE, finished in
  exactly the same time).
- Every call resolves, never throws: its result, or null when offline, refused, unreachable or timed out (9 s).
  `lastError()` says why (`time_too_fast`, `rate_limited`, `network`, `timeout`, `already_submitted`, …). A finish lost
  to the network or a 5xx is sent once more. A 401 forgets the stored player; the next call makes a new one under the
  same name.
