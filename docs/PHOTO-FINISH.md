# Photo finish and ties

The user, 2026-12-11 (a results card with YOU 0:26.283 and VEGA 0:26.283 placed 1st and 2nd): "a tie condition — 3
decimals decide a tie, a 4th shows who was ahead, but the verdict is tie. Secondly a very very cinematic finish cam, slow
mo, which triggers when I am finishing and someone is within 100 or 50 ms."

## Finish times
Finishes were timed by the step (main.ts STEP, 1/60 s): every time a tick (26.283, 26.300, 26.317) and two crossings in
one tick tied, ordered by chance. Now a finish is timed where in the step the line was crossed — race.ts `crossedAt(u)`,
u from the line's (or the last ring's) signed distances before and after the step: the step's start + u of it. Ghosts
and replays cross the same way.

## Ties
At the millisecond: finishers whose times round to the same 3 decimals share the place (`1=`), both shown to 4 decimals
with a TIE tag, the one ahead first; the header TIED FOR 1ST; the finish flash and the rivals' pops computed after the
whole step (a rival stepped after you in the same tick may have crossed first), tie-aware (main.ts placeOf, tiedOf).

## Photo finish (main.ts photoScale, photoCam; index.html #photo)
- **Trigger:** once a race (ground courses), as your crossing comes within 0.35 s of race time with another's — a rival's
  (crossed or predicted from where it is and how fast it closes on the line) or your best run's ghost — within 100 ms.
- **Time:** the sim's own step slowed (as every slow motion: what it decides is unchanged — the same finish to the 5th
  decimal with and without it): 0.16× easing to 0.035× through the crossings, held 60 ms of race past the second, then
  back up over ~1 s. About 7.5 s of real time in all; the results card waits for it.
- **Shots:** a tracking shot beside your craft, low, the other beyond it; from ~60 ms before the first crossing the cut to
  a long lens (~22°) on the line's extension 300 m out, looking along it — the pair cross the frame, a hairline where the
  line is. Letterboxed, the HUD and minimap gone, the post's streaks and blur off; PHOTO FINISH, then the gap to 4
  decimals (or TIE).
- **Checked** (LOST CITY, a rival put alongside 12 m back): trigger, tracking, cut, "+0.0111 S AHEAD OF VEGA", then the
  results 0:29.653 / 0:29.665; no errors.
