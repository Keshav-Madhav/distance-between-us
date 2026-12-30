-- "This week" boards (GET /v1/boards/:course?since=…): each player's best run since a moment, read from the runs of
-- that course + format in the window, not the whole table. One more index entry per run written (a finish writes 7-11
-- rows instead of 6-10); the cron's deletions remove them with their runs.
CREATE INDEX runs_board ON runs (course, sub, created);
