-- The Distance Between Us: online boards. D1 (SQLite). Times in ms, timestamps in ms since the epoch.
-- Kept lean on indexes on purpose: on D1's free plan every index entry written counts as a row written
-- (100,000 a day), so each table has only the indexes a query needs.

-- Anonymous players. The token is never stored: only its SHA-256 (hex).
-- name_key is a look-alike skeleton of the name (lower case, 0->o, 1->i, 3->e ..., letters and digits only):
-- the first holder of a skeleton gets tag 0 (shown bare), later ones a random tag 1000-9999 (shown NAME#1234).
CREATE TABLE players (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  name_key    TEXT NOT NULL,
  tag         INTEGER NOT NULL DEFAULT 0,
  secret_hash TEXT NOT NULL,
  created     INTEGER NOT NULL,
  banned      INTEGER NOT NULL DEFAULT 0
);
CREATE UNIQUE INDEX players_name ON players (name_key, tag);

-- Every finished run. replay: the gzip'd input tape (src/online.ts encodeReplay), kept only for a player's
-- personal best and the 50 fastest runs of the course + format; NULL otherwise.
-- nonce: the run token's nonce, UNIQUE so a token finishes once. flags: 1 near the floor, 2 no replay sent.
CREATE TABLE runs (
  id      INTEGER PRIMARY KEY,
  player  TEXT NOT NULL,
  course  TEXT NOT NULL,
  sub     TEXT NOT NULL,
  ship    TEXT NOT NULL,
  time_ms INTEGER NOT NULL,
  created INTEGER NOT NULL,
  replay  BLOB,
  flags   INTEGER NOT NULL DEFAULT 0,
  meta    TEXT,
  nonce   TEXT NOT NULL UNIQUE
);
-- A player's history (newest first) and their runs on a course.
CREATE INDEX runs_player ON runs (player, id);
-- Only runs that still hold a replay: the top-50 replay retention reads this, nothing else.
CREATE INDEX runs_ghosts ON runs (course, sub, time_ms) WHERE replay IS NOT NULL;

-- The boards: each player's best per course + format. Rank = 1 + the entries before it in pbs_rank order.
CREATE TABLE pbs (
  course  TEXT NOT NULL,
  sub     TEXT NOT NULL,
  player  TEXT NOT NULL,
  time_ms INTEGER NOT NULL,
  at      INTEGER NOT NULL,
  run_id  INTEGER NOT NULL,
  ship    TEXT NOT NULL,
  PRIMARY KEY (course, sub, player)
) WITHOUT ROWID;
CREATE INDEX pbs_rank ON pbs (course, sub, time_ms, at);
CREATE INDEX pbs_player ON pbs (player);

-- Entries per board, kept so a board read doesn't count every row (D1 bills rows read).
CREATE TABLE boards (
  course TEXT NOT NULL,
  sub    TEXT NOT NULL,
  total  INTEGER NOT NULL,
  PRIMARY KEY (course, sub)
) WITHOUT ROWID;

-- Client-reported unlocks (low stakes, not verified).
CREATE TABLE achievements (
  player TEXT NOT NULL,
  id     TEXT NOT NULL,
  at     INTEGER NOT NULL,
  PRIMARY KEY (player, id)
) WITHOUT ROWID;

-- Fixed-window counters: k = '<action>:<p|ip>:<player id | keyed hash of the IP>', win = the window's start (s).
-- Old windows are purged by the daily cron (src/index.ts scheduled).
CREATE TABLE ratelimits (
  k   TEXT NOT NULL,
  win INTEGER NOT NULL,
  n   INTEGER NOT NULL,
  PRIMARY KEY (k, win)
) WITHOUT ROWID;
