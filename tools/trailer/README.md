# Trailer capture

The footage for the README trailer comes from these scripts. Nothing here ships in the game.

- `cap.mjs`: frame-exact capture. The page's `requestAnimationFrame` and `performance.now` run on a virtual clock,
  so every clip is a smooth 60 fps of game time however slow the machine is, and slow motion is real (the sim steps
  at 60 Hz and the renderer interpolates between steps). Each shot is a course, a setup, a camera rig, optional speed
  ramps and ship looks. Run it against the dev server:
  `node tools/trailer/cap.mjs <port> tools/trailer/shots.mjs <outdir> [name,name…] [--preview]`.
  It uses the game's capture hooks in `src/main.ts` (`capCam`, `capDraw`, `capClean`, `vis`, `gh`). Those hooks do
  nothing unless a rig sets them.
- `shots.mjs`: every shot of trailers 2 and 3. Trailer 3 is the `o-` and `t3-` shots.
- `scout.mjs`, `scout/*.path.json`: course paths recorded from autopilot runs, used to place trackside cameras.
- `probe.mjs`: boots a course and returns the result of a snippet of JS run against the game (timing a train pass, for example).

The edit itself was cut in HyperFrames, outside this repo, to "Breaking Rules" by Serat (CC BY 4.0; see CREDITS.md).
