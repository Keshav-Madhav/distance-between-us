-- "Where you lose time": each finished run's gate splits — the race clock (ms, penalties in) as it passed each of the
-- course's gates, the start line first and the finish last ("1520,6480,…,89252"), as many as the course has gates
-- (floors.json `gates`), never decreasing, the last no later than the run's time. Sent with the finish and checked there
-- (src/index.ts readSplits); NULL for runs from before this column, or sent without them. The board entries carry their
-- run's splits (read from the run row the board already joins: no extra rows read); the game groups them into sectors.
-- No index: nothing is looked up by them. An ALTER ... ADD COLUMN writes nothing to the rows that exist.
ALTER TABLE runs ADD COLUMN splits TEXT;
