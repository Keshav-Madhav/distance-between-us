// The online layer's UI, ghost-first (the user's pick, 2026-12-30: docs/POLISH-2026-12.md, mockup ON-E5): built only when
// the build points at the boards' server (VITE_DBU_API, src/online.ts) — without it main.ts never makes one, and the game
// looks and plays exactly as offline.
//   menu     — TIME TRIAL's rival slot is the GHOST you race: a runner off the board, ← → one at a time (titlemenu.ts
//              MenuOnline); YOUR PLACE under it (every format) opens the board; B opens it too. The LEADERBOARDS bar
//              (bottom-left, the ship bar's mirror, every mode): the board B opens — in HUNT / FREE ROAM the course raced
//              last — its format and record, your place; offline the board kept, 'as of' when.
//   board    — the big view, drawn inside the menu (#tk): the chosen ghost through a frame onto the live world (main.ts
//              flies its twin there; another world's course: its picture and track map instead) and its card; the course
//              header (‹ › / Q E flip courses through every world, the record, your place, the format); TOP / NEAR YOU /
//              YOURS; all time / this week (W). The course's name (or S, /) opens the index of every course of every world
//              with its record and your place (GET /v1/places), typed to filter, picked to browse — no world loads until
//              you race there. Esc or B back.
//              The card: WHERE YOU LOSE TIME — your best against the focused runner sector by sector (online.ts
//              sectorTimes), from the splits the board's entries carry; you focused, against the next ghost up.
//   race     — the ghost is the run's own replay, downloaded and run through the sim before GO (main.ts bakeGhost), drawn
//              by the game's ghost in its runner's own ship and paint (main.ts ghostLook); a big split vs it at each gate
//              under the TIME readout, an edge arrow when it's off-screen.
//   results  — after a ghost: GHOST BEATEN (or GHOST WINS), one line, the sectors gained and lost against it (one row),
//              the ladder slice round your place, RACE <the next ghost up> on Enter. First finish ever: 'On the board as
//              EMBER-41 · N Rename' (rename in place, a word picker). No network: 'SAVED · POSTS WHEN ONLINE' (the queue in
//              online.ts), the next ghost from the cache. SAVE INPUTS lives on the replay screen (main.ts replayBar; I).
//   always   — every finished race posts (startRun at the countdown, finishRun at the line, queued when offline); the
//              player is made on first use with a generated name; achievements are detected here, kept locally, reported,
//              and told once on the menu (a quiet one-line toast — never mid-race).
// Nothing here may throw into the game: every network call resolves (online.ts), and every handler guards its DOM.
import * as O from './online'
import type { MenuOnline, MenuBoard, TitleMenu } from './titlemenu'

export type Sub = O.Sub
/** A ghost to race: a board entry's run (splits: its gate splits, as the board carried them). */
export interface GhostInfo { runId: number; name: string; rank: number; timeMs: number; course: string; sub: Sub; ship: string; player: string; splits?: string }
/** A baked ghost (main.ts bakeGhost): its recording for the game's ghost, the race clock at each gate, its finish. */
export interface Baked { pose: Float32Array; gates: number[]; time: number }
/** A course: its index in COURSES, id, name, length, its world's name (title case) and id (a picture: ./worlds/<wid>.jpg). */
export interface HostCourse { i: number; id: string; name: string; km: string; world: string; wid: string }
/** What main.ts lends the online layer: the game's own state and actions. */
export interface OnlineHost {
  /** The course this world runs; the menu's picked course; the courses of the picked world; every race course of every
   *  world, world by world (the board's course flip and its index). */
  here(): HostCourse
  picked(): HostCourse
  courses(): HostCourse[]
  allCourses(): HostCourse[]
  /** Course i's world is the one drawn behind the menu (the board's preview can fly its ghost there; else its map). */
  liveWorld(i: number): boolean
  /** The menu's format and mode. */
  sub(): Sub
  menuMode(): 'race' | 'hunt' | 'free'
  /** A course's track map (the menu's), by its index in COURSES. */
  mapSvg(i: number): string
  /** A course's medal bars, seconds [gold, silver, bronze] (NORMAL). */
  medalTimes(id: string): [number, number, number]
  medalSvg(k: number, size: number): string
  fmt(t: number): string
  /** Your best saved on this device (s), and whether its ghost is here. */
  localBest(id: string): number | null
  hasLocalGhost(): boolean
  /** The results can save this run's inputs as a file (I). */
  inputsSaveable?(): boolean
  /** This race shows a ghost (yours, or one off the board). */
  ghostOn(): boolean
  /** This world is the one on screen (pre-booted worlds behind it make no requests). */
  awake(): boolean
  /** The menu is up. */
  onTitle(): boolean
  palette: { body: number[]; trim: number[] }
  /** Runs a ghost's tape through the sim (TIME TRIAL): null if it doesn't finish (another course, a broken tape). */
  bake(tape: O.GhostReplay): Baked | null
  /** The next race's online ghost (null: your best's, as offline). */
  setGhost(g: { info: GhostInfo; baked: Baked } | null): void
  /** startRace(). */
  start(): void
  /** The menu on course i (COURSES index) in `sub`, then START (another course boots its world first). */
  raceOn(i: number, sub: Sub): void
  /** The menu redraws (showCourse). */
  refresh(): void
  /** From the results: the menu (with the board open), NEXT COURSE, the replay. */
  toMenu(board: boolean): void
  nextCourse(): void
  replay(): void
}

const K_LAST = 'dbu-online-last', K_PLACES = 'dbu-online-places', K_BCACHE = 'dbu-online-bc', K_PICKS = 'dbu-online-picks', K_ACH = 'dbu-online-ach', K_ACHSENT = 'dbu-online-ach-sent', K_TOAST = 'dbu-online-toast', K_STATS = 'dbu-online-stats', K_NAMED = 'dbu-online-named', K_GCACHE = 'dbu-online-gc-'
const BOARD_TTL = 20_000, HIST_TTL = 30_000, PLACES_TTL = 30_000, WEEK = 7 * 86_400_000
const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T) } catch { return d } },
  set(k: string, v: unknown): void { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* full or blocked */ } },
}
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** A player's name with its tag (a taken name's: NOVA-27#4821) small and dim after a gap, without its '#' — beside a place it
 *  read 'NOVA-27#4821 #12', two numbers alike. */
const nm = (d: string) => { const m = /^(.*?)#(\d{1,5})$/.exec(String(d)); return m ? (DUP.has(m[1]) ? `${esc(m[1])}<i class="tg">${m[2]}</i>` : esc(m[1])) : esc(d) }
/** Names shown twice on the board in view (twins told apart by their tag): the tag is shown for these only. */
let DUP = new Set<string>()
const setDup = (es: { display: string }[]) => { const n = new Map<string, number>(); for (const e of es) { const k = e.display.replace(/#\d{1,5}$/, ''); n.set(k, (n.get(k) ?? 0) + 1) } DUP = new Set([...n].filter(([, v]) => v > 1).map(([k]) => k)) }
/** A name without its #tag — in the race there is one ghost, and the tag only crowded the split and the arrow's chip. */
const bare = (d: string) => String(d).replace(/#\d{1,5}$/, '')
/** Cut to n letters with an ellipsis (the chart's labels have a fixed margin: a 16-letter name ran out of the panel). */
const short = (d: string, n: number) => (d.length > n + 1 ? d.slice(0, n) + '…' : d)
/** Digits in fixed cells (Chakra Petch has no tabular figures; the menu's .d). */
const tn = (s: string | number) => esc(String(s)).replace(/\d/g, (d) => `<i class="d">${d}</i>`)
const K = (s: string) => `<span class="k-key">${s}</span>`
const KK = (s: string) => `<span class="kk">${s}</span>`
const AR = {
  l: '<svg viewBox="0 0 10 10"><path d="M9 5H1.5M4.5 2L1.5 5l3 3"/></svg>', r: '<svg viewBox="0 0 10 10"><path d="M1 5h7.5M5.5 2l3 3-3 3"/></svg>',
  u: '<svg viewBox="0 0 10 10"><path d="M5 9V1.5M2 4.5l3-3 3 3"/></svg>', d: '<svg viewBox="0 0 10 10"><path d="M5 1v7.5M2 5.5l3 3 3-3"/></svg>',
}
const ARRL = '<svg viewBox="0 0 8 14"><path d="M7 1L1.2 7 7 13"/></svg>', ARRR = '<svg viewBox="0 0 8 14"><path d="M1 1l5.8 6L1 13"/></svg>'
const DICE = '<svg viewBox="0 0 16 16"><rect x="1.5" y="1.5" width="13" height="13"/><g fill="currentColor" stroke="none"><rect x="3.8" y="3.8" width="2.4" height="2.4"/><rect x="9.8" y="3.8" width="2.4" height="2.4"/><rect x="6.8" y="6.8" width="2.4" height="2.4"/><rect x="3.8" y="9.8" width="2.4" height="2.4"/><rect x="9.8" y="9.8" width="2.4" height="2.4"/></g></svg>'
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const day = (t: number) => { const d = new Date(t); return `${MONTHS[d.getMonth()]} ${d.getDate()}` }
const hexS = (c: number) => '#' + c.toString(16).padStart(6, '0')
/** A gap, signed (a tie to the ms: no sign — '+0.000' read as slower). */
const gapS = (d: number) => `${Math.abs(d) < 0.0005 ? '' : d < 0 ? '−' : '+'}${Math.abs(d).toFixed(3)}`
const SUB_NAME: Record<Sub, string> = { race: 'Grand prix', trial: 'Time trial', duel: 'Duel' }
const BOARD_NAME: Record<Sub, string> = { race: 'GP board', trial: 'Time trial board', duel: 'Duel board' }
/** Seconds: the figures, then a lower-case s (the lines are set in capitals: 'BY 34.673 S' read as a unit of its own). */
const secs = (v: number, d = 3) => `${tn(v.toFixed(d))}&nbsp;<span class="u">s</span>`
/** The rename keys: ← → as two keycaps, as everywhere else. */
const RENAME_KEYS = `<span class="kp" data-k="ARROWS" data-l="WORD"><span class="ks">${KK('←')}${KK('→')}</span>Word</span><span class="kp" data-k="D" data-l="NEW NAME">${KK('D')}New name</span>` +
  `<span class="kp" data-k="ENTER" data-l="KEEP">${KK('Enter')}Keep</span><span class="kp" data-k="ESC" data-l="CANCEL">${KK('Esc')}Cancel</span>`
const SUBS: Sub[] = ['race', 'trial', 'duel']
/** The card grows by this much (the 1600 × 900 menu's px) where it shows WHERE YOU LOSE TIME: its header, the bars, their
 *  figures and labels (.gc-sec, 106 px with its margin) — the preview above it gives the room. */
const SEC_H = 106
/** The sector bars: their longest (px, either side of the line) and the gap that fills it — at least this (ms), more when a
 *  sector is bigger: one scale for the strip, so small gaps look small. */
const SEC_BAR = 37, SEC_SCALE = 1500
type Tab = 'top' | 'near' | 'yours'
/** This course's achievements (ids `<course>.<kind>`): kind, title, icon (20 × 20). */
const ACH: [string, string, string][] = [
  ['first', 'First finish', '<path d="M5 18V3M5 4h11l-2.5 3.5L16 11H5"/>'],
  ['bronze', 'Bronze', '<circle cx="10" cy="12" r="5"/><path d="M7 2l3 5 3-5"/>'],
  ['silver', 'Silver', '<circle cx="10" cy="12" r="5"/><path d="M7 2l3 5 3-5"/>'],
  ['gold', 'Gold', '<circle cx="10" cy="12" r="5"/><path d="M7 2l3 5 3-5"/>'],
  ['ghost', 'Ghost beaten', '<path d="M10 3l7 12-7-3-7 3z" stroke-dasharray="2.2 1.6"/>'],
  ['top10', 'Top 10%', '<path d="M4 13l6-6 6 6M4 18l6-6 6 6"/>'],
]

const CSS = /* css */ `
/* ═════ the board, opened (#tk.state-board): the chosen ghost through a frame onto the world and its card, left; the course
   header, TOP · NEAR YOU · YOURS, the table and its keys, right ═════ */
#tk .ob-dim, #tk .ob-frame, #tk .ob-card, #tk .ob-panel { position: absolute; display: none; }
#tk.state-board .ob-dim, #tk.state-board .ob-frame, #tk.state-board .ob-card, #tk.state-board .ob-panel { display: block; }
#tk .ob-dim { left: 0; top: var(--bandH); width: var(--kwl); height: calc(var(--khl) - var(--bandH)); background: rgba(9,8,16,.82); pointer-events: auto;
  clip-path: polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, var(--m) calc(var(--bTop) - var(--bandH)), calc(var(--m) + var(--bLW)) calc(var(--bTop) - var(--bandH)), calc(var(--m) + var(--bLW)) calc(var(--bFB) - var(--bandH)), var(--m) calc(var(--bFB) - var(--bandH)), var(--m) calc(var(--bTop) - var(--bandH))); }
#tk .ob-frame { left: var(--m); top: var(--bTop); width: var(--bLW); height: calc(var(--bFB) - var(--bTop)); pointer-events: none; overflow: hidden;
  clip-path: polygon(0 0,100% 0,100% 100%,var(--c) 100%,0 calc(100% - var(--c))); }
#tk .ob-frame .shade { position: absolute; inset: 0; background: linear-gradient(180deg,rgba(9,8,16,.35),rgba(9,8,16,0) 30%,rgba(9,8,16,0) 75%,rgba(9,8,16,.3)); }
#tk .ob-frame::before { content: ""; position: absolute; inset: 0; z-index: 2; background: rgba(244,239,232,.5);
  clip-path: polygon(evenodd,0 0,100% 0,100% 100%,var(--c) 100%,0 calc(100% - var(--c)),0 0,1px 1px,calc(100% - 1px) 1px,calc(100% - 1px) calc(100% - 1px),calc(var(--c) + .41px) calc(100% - 1px),1px calc(100% - var(--c) - .41px),1px 1px); }
#tk .ob-frame .cap { position: absolute; z-index: 2; left: 12px; top: 12px; display: flex; align-items: center; gap: 8px; height: 22px; padding: 0 8px; background: rgba(8,7,14,.72); font-size: 12px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--soft); }
#tk .ob-frame .cap i { width: 6px; height: 6px; background: var(--gh); box-shadow: 0 0 6px var(--gh); }
#tk .ob-frame.noghost .cap { display: none; }
/* (Darker with nothing in it: bright snow blew the frame out to white at 1600.) */
#tk .ob-frame.noghost .shade { background: rgba(9,8,16,.42); }
#tk .ob-tag { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); text-align: center; white-space: nowrap; pointer-events: none; display: none; z-index: 2; }
#tk .ob-tag .chip { display: inline-flex; align-items: center; gap: 7px; height: 26px; padding: 0 9px; background: rgba(8,7,14,.78); box-shadow: inset 0 0 0 1px rgba(143,216,255,.28); font-size: 14px; font-weight: 700; letter-spacing: .16em; color: var(--gh); text-transform: uppercase; }
#tk .ob-tag .chip small { font-size: 14px; font-weight: 600; letter-spacing: .06em; color: var(--gh); }
#tk .ob-tag > i { display: block; width: 0; height: 0; margin: 4px auto 0; border-left: 7px solid transparent; border-right: 7px solid transparent; border-top: 9px solid var(--gh); filter: drop-shadow(0 0 4px var(--gh)); }
#tk .ob-card, #tk .ob-panel { background: var(--line); padding: 1px; pointer-events: auto; }
#tk .ob-card > .in, #tk .ob-panel > .in { position: relative; height: 100%; background: var(--panel); }
#tk .ob-card { left: var(--m); top: calc(var(--bFB) + 16px); width: var(--bLW); height: calc(var(--bBot) - var(--bFB) - 16px); clip-path: polygon(0 0,100% 0,100% 100%,var(--c) 100%,0 calc(100% - var(--c))); }
#tk .ob-card > .in { clip-path: polygon(0 0,100% 0,100% 100%,11.41px 100%,0 calc(100% - 11.41px)); padding: 20px 22px 0; }
#tk .ob-panel { left: calc(var(--m) + var(--bLW) + 16px); top: var(--bTop); width: calc(var(--kwl) - 2 * var(--m) - var(--bLW) - 16px); height: calc(var(--bBot) - var(--bTop)); clip-path: polygon(0 0,calc(100% - var(--c)) 0,100% var(--c),100% 100%,0 100%); }
#tk .ob-panel > .in { clip-path: polygon(0 0,calc(100% - 11.41px) 0,100% 11.41px,100% 100%,0 100%); display: flex; flex-direction: column; }

/* the ghost card */
#tk .gc-name { display: flex; align-items: center; gap: 10px; height: 30px; }
/* (A long name ends in an ellipsis inside its chip, the place beside it kept: a 16-letter name with its #tag was cut off
    mid-letter at a fixed 230 px.) */
#tk .gc-name b { display: block; flex: 0 1 auto; min-width: 0; height: 30px; line-height: 30px; padding: 0 10px; margin-left: -1px; background: rgba(8,7,14,.6); box-shadow: inset 0 0 0 1px rgba(143,216,255,.45); font-size: 20px; font-weight: 700; letter-spacing: .14em; color: var(--gh); text-transform: uppercase; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
#tk .gc-name .ob-flag { flex: none; }
#tk .gc-name b.mine { color: var(--text); box-shadow: inset 0 0 0 1px rgba(244,239,232,.4); }
#tk .gc-name .rk { flex: none; font-size: 15px; font-weight: 600; color: var(--soft); white-space: nowrap; }
#tk .gc-time { display: flex; align-items: center; gap: 10px; margin-top: 14px; font-size: 30px; font-weight: 600; letter-spacing: .02em; line-height: 1; }
#tk .gc-gaps { margin-top: 8px; font-size: 14px; color: var(--muted); }
#tk .gc-gaps b { font-weight: 600; color: var(--soft); }
#tk .gc-rows { margin-top: 16px; border-top: 1px solid var(--hair); }
#tk .gc-row { display: grid; grid-template-columns: 96px 1fr; align-items: center; height: 36px; border-bottom: 1px solid rgba(244,239,232,.08); font-size: 14px; color: var(--soft); }
#tk .gc-row > span:first-child { font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
#tk .gc-row .v { display: flex; align-items: center; gap: 8px; white-space: nowrap; overflow: hidden; }
#tk .gc-row .v em { overflow: hidden; text-overflow: ellipsis; }
#tk .ob-sw { display: inline-flex; gap: 2px; flex: none; } #tk .ob-sw i { width: 12px; height: 12px; display: block; box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); }
/* (Under the card's rows, not pinned to its foot.) */
#tk .gc-note { margin-top: 16px; font-size: 14px; color: var(--muted); }
#tk .gc-head { font-size: 15px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--soft); }
#tk .gc-name .rk .gk, #tk .gc-row .gk { color: var(--gh); }
/* the preview's empty state: a runner who kept no ghost */
#tk .ob-frame .nog { position: absolute; z-index: 2; left: 50%; top: 50%; transform: translate(-50%, -50%); padding: 8px 14px; background: rgba(8,7,14,.72); box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); font-size: 14px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--soft); white-space: nowrap; }
#tk .ob-frame .nog:empty { display: none; }
#tk .gc-go { position: absolute; left: 22px; right: 22px; bottom: 20px; height: 54px; display: flex; align-items: center; gap: 10px; padding: 0 14px 0 22px; background: var(--go); color: #130803;
  font-size: 18px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; clip-path: polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c)); transition: filter .15s; }
#tk .gc-go:hover { filter: brightness(1.07); }
#tk .gc-go > span:first-child { flex: 1; overflow: hidden; text-overflow: ellipsis; }
#tk .gc-go .k-key { color: #130803; border-color: rgba(19,8,3,.6); }
#tk .ob-ylab { display: flex; justify-content: space-between; align-items: center; height: 18px; font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
#tk .ob-ylab span:last-child { font-weight: 500; letter-spacing: .04em; color: var(--faint); }
/* (The chart's grey squares said nothing: a key for them.) */
#tk .ob-ylab .lg { display: inline-flex; align-items: center; gap: 6px; margin-left: 18px; font-weight: 500; letter-spacing: .06em; color: var(--faint); }
#tk .ob-ylab .lg i { width: 5px; height: 5px; background: rgba(244,239,232,.4); }
#tk .ob-ystat { display: grid; grid-template-columns: 1fr 1fr; margin-top: 4px; }
#tk .ob-ystat > div { display: flex; flex-direction: column; justify-content: center; gap: 6px; height: 66px; padding-left: 14px; border-bottom: 1px solid rgba(244,239,232,.08); box-shadow: inset 1px 0 0 var(--hair); }
#tk .ob-ystat > div:nth-child(odd) { padding-left: 0; box-shadow: none; }
#tk .ob-ystat small { font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
#tk .ob-ystat b { display: flex; align-items: baseline; gap: 8px; font-size: 22px; font-weight: 600; color: var(--text); white-space: nowrap; }
#tk .ob-ystat b small { font-size: 13px; font-weight: 500; letter-spacing: .04em; text-transform: none; color: var(--muted); }
#tk .gt2 { font-weight: 700; letter-spacing: .12em; color: var(--gh); }
/* (NEXT UP: a long name gives way, ellipsed, before its place and gap do.) */
#tk .gc-row .v .gt2 { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; } #tk .gc-row .v .gt2 + em { flex: none; }
/* (The tag after a gap, no '#': 'KESTREL-JUNIPER7#4821 #2' glued one number to the name and read as two places.) */
#tk i.tg, body.ui-k #over i.tg { font-style: normal; font-size: .74em; font-weight: 500; letter-spacing: .04em; opacity: .55; margin-left: 6px; }

/* the panel: header · tabs · table · keys */
#tk .bhd { display: flex; align-items: center; gap: 18px; height: 92px; padding: 0 24px; border-bottom: 1px solid var(--hair); flex: none; }
#tk .bhd .map { position: relative; width: 118px; height: 62px; flex: none; background-color: rgba(244,239,232,.03);
  background-image: linear-gradient(rgba(244,239,232,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(244,239,232,.05) 1px,transparent 1px); background-size: 16px 15.5px; box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); }
#tk .bhd .map svg { position: absolute; left: 7px; top: 6px; width: 104px; height: 50px; overflow: visible; }
#tk .bhd .ttl { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
#tk .bhd .ttl b { font-size: 24px; font-weight: 600; letter-spacing: .04em; line-height: 1; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
#tk .bhd .ttl span { font-size: 14px; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* (A fixed width: sized to each title, the ‹ › arrows jumped sideways as you flipped courses — the next click missed them.
    Its text 236 / 180 wide inside the 8 px each side of the index button's frame.) */
#tk .bhd .ttl { width: 236px; }
#tk.narrow .bhd .ttl { width: 196px; }
#tk .bhd .ttl .wn { font-style: normal; }
/* (1280 × 720: the header ran out of room — the course's line slid under the ‹ › arrows and the title cut to THE SPRI…;
    tighter there, and the world's name, on the band above anyway, left out of the line.) */
#tk.narrow .bhd { gap: 14px; padding: 0 18px; }
#tk.narrow .bhd .ttl .wn { display: none; }
#tk.narrow .bhd .cells2 { margin-left: 2px; }
#tk.narrow .bhd .cells2 > span { padding: 0 10px; }
#tk .bhd .ttl, #tk .bhd .pager, #tk .bhd .cells2 { flex: none; }
#tk .bhd .pager { display: flex; margin-left: -6px; flex: none; }
#tk .bhd .pager .k-arr { width: 30px; height: 40px; justify-content: center; }
#tk .bhd .cells2 { display: flex; margin-left: 8px; flex: none; }
#tk .bhd .cells2 > span { display: flex; flex-direction: column; justify-content: space-between; height: 40px; padding: 0 16px; box-shadow: inset 1px 0 0 var(--hair); }
#tk .bhd .cells2 span span { font-size: 12px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; color: rgba(244,239,232,.58); white-space: nowrap; }
#tk .bhd .cells2 b { display: flex; align-items: baseline; gap: 7px; font-size: 17px; font-weight: 600; white-space: nowrap; }
#tk .bhd .cells2 b small { font-size: 13px; font-weight: 500; letter-spacing: .06em; color: var(--muted); text-transform: uppercase; }
#tk .bhd .fsw { margin-left: auto; display: flex; --trk: -6px; flex: none; }
#tk .bhd .fsw .k-opt { --pl: 10px; --pr: 10px; height: 36px; display: flex; align-items: center; padding: 0 10px; font-size: 14px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; }
#tk .bhd .fsw .k-opt:first-child { padding-left: 0; --pl: 0px; } #tk .bhd .fsw .k-opt:last-child { padding-right: 0; --pr: 0px; }
#tk .bhd .fsw .k-opt:hover, #tk .bhd .fsw .k-opt.on { color: var(--text); }
#tk .btabrow { display: flex; align-items: flex-end; justify-content: space-between; height: 48px; padding: 0 24px; flex: none; box-shadow: inset 0 -1px 0 var(--hair); }
#tk .btabs, #tk .bfilt { display: flex; height: 48px; --trk: 0px; }
#tk .btabs .k-opt { --pl: 0px; --pr: 0px; height: 48px; display: flex; align-items: center; margin-right: 30px; font-size: 15px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; }
#tk .btabs .k-opt:hover, #tk .btabs .k-opt.on { color: var(--text); }
#tk .bfilt .k-opt { --pl: 0px; --pr: 0px; height: 48px; display: flex; align-items: center; margin-left: 22px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: rgba(244,239,232,.5); white-space: nowrap; }
#tk .bfilt .k-opt.on, #tk .bfilt .k-opt:hover { color: var(--soft); }
#tk .bbody { flex: 1; min-height: 0; overflow: hidden; }
#tk .bcols, #tk .brow2 { display: grid; grid-template-columns: 64px minmax(0, 1fr) 210px 170px 140px 120px; align-items: center; padding: 0 32px; }
#tk.narrow .bcols, #tk.narrow .brow2 { grid-template-columns: 56px minmax(0, 1fr) 180px 150px 120px 112px; padding: 0 24px; }
#tk.narrow .brow2 { height: 34px; }
#tk .bcols { height: 32px; font-size: 12px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; color: var(--faint); border-bottom: 1px solid rgba(244,239,232,.08); }
#tk .bcols span:nth-child(n+4) { text-align: right; }
#tk .brow2 { position: relative; width: 100%; height: 38px; font-size: 15px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--soft); border-bottom: 1px solid rgba(244,239,232,.06); }
#tk .brow2:hover { background: rgba(244,239,232,.03); }
#tk .brow2 .rk { font-size: 14px; font-weight: 500; letter-spacing: 0; color: var(--faint); }
/* (Room on the left inside the clip for the selected name's box, which steps 8 px out: it was cut off there.) */
#tk .brow2 .nm { display: flex; align-items: center; gap: 9px; white-space: nowrap; overflow: hidden; padding-left: 8px; margin-left: -8px; }
#tk .brow2 .nm b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
#tk .brow2 .shp { display: flex; align-items: center; gap: 9px; font-size: 12px; font-weight: 600; letter-spacing: .08em; color: var(--muted); white-space: nowrap; }
#tk .brow2 .tm { display: flex; align-items: center; justify-content: flex-end; gap: 8px; font-size: 15px; font-weight: 500; letter-spacing: 0; color: var(--soft); }
#tk .brow2 .tm svg { width: 10px; height: 13px; }
#tk .brow2 .g1 { text-align: right; font-size: 14px; font-weight: 500; letter-spacing: 0; color: var(--faint); }
#tk .brow2 .dt { text-align: right; font-size: 13px; font-weight: 500; letter-spacing: .04em; text-transform: none; color: var(--faint); }
#tk .brow2 .ng { text-align: right; font-size: 12px; font-weight: 600; letter-spacing: .08em; color: var(--faint); }
#tk .brow2.me { color: var(--text); background: rgba(244,239,232,.07); box-shadow: inset 3px 0 0 var(--go); }
#tk .brow2.me .rk, #tk .brow2.me .tm { color: var(--text); }
#tk .brow2.foc { color: var(--text); background: rgba(143,216,255,.07); box-shadow: inset 0 1px 0 rgba(143,216,255,.3), inset 0 -1px 0 rgba(143,216,255,.3); }
#tk .brow2.foc.me { box-shadow: inset 3px 0 0 var(--go), inset 0 1px 0 rgba(143,216,255,.3), inset 0 -1px 0 rgba(143,216,255,.3); }
#tk .brow2.foc:not(.me) .nm b { display: inline-block; height: 26px; line-height: 26px; margin-left: -8px; padding: 0 7px; background: rgba(8,7,14,.6); box-shadow: inset 0 0 0 1px rgba(143,216,255,.45); letter-spacing: .12em; color: var(--gh); }
#tk .brow2 .gbtn { justify-self: end; display: inline-flex; align-items: center; gap: 7px; height: 26px; padding: 0 9px 0 5px; box-shadow: inset 0 0 0 1px rgba(143,216,255,.55); font-size: 12px; font-weight: 700; letter-spacing: .12em; color: var(--gh); }
#tk .brow2 .gbtn .k-key { height: 18px; min-width: 18px; color: var(--gh); border-color: rgba(143,216,255,.55); }
#tk .ob-flag { display: inline-flex; align-items: center; height: 18px; padding: 0 4px; border: 1px solid rgba(244,239,232,.3); font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--soft); flex: none; white-space: nowrap; }
#tk .ob-flag.wr { padding: 0 5px; border: 0; background: #e9b949; color: #1a1205; font-weight: 700; }
#tk .ob-flag.you { border-color: rgba(255,106,26,.6); color: var(--go); }
#tk .bsep { height: 24px; display: flex; align-items: center; gap: 12px; padding: 0 24px; font-size: 13px; font-weight: 500; color: var(--faint); border-bottom: 1px solid rgba(244,239,232,.06); }
#tk .bsep::before, #tk .bsep::after { content: ""; flex: 1; height: 1px; background: var(--hair); }
#tk .bempty { padding: 28px 32px; font-size: 15px; color: var(--muted); line-height: 1.6; }
/* empty, offline, loading: one block in the middle of the list */
/* offline / empty: a line on the list's grid, the medal times as rows, 'be the first'; a board kept from before, dimmed */
#tk .bnote { display: flex; align-items: center; height: 40px; padding: 0 32px; font-size: 14px; color: var(--soft); border-bottom: 1px solid var(--hair); background: rgba(244,239,232,.025); }
#tk.narrow .bnote { padding: 0 24px; }
#tk .brow2.info { cursor: default; } #tk .brow2.info:hover { background: none; }
#tk .brow2.info .rk svg { width: 12px; height: 15px; }
#tk .brow2.info.mine { color: var(--text); background: rgba(244,239,232,.05); }
#tk .brow2.info .ob-flag { color: var(--muted); }
#tk .bfirst { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 32px; font-size: 14px; color: var(--muted); }
#tk.narrow .bfirst { padding: 0 24px; }
#tk .bfirst .lk { display: inline-flex; align-items: center; gap: 8px; color: var(--soft); font-weight: 600; letter-spacing: .06em; text-transform: uppercase; }
#tk .brow2.stale { opacity: .5; cursor: default; } #tk .brow2.stale:hover { background: none; }
#tk .gc-rows.tight { margin-top: 10px; }
#tk .gc-row .v small { font-size: 12px; font-weight: 500; letter-spacing: .04em; color: var(--muted); margin-left: 2px; }
#tk .bblock { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding-bottom: 32px; text-align: center; }
#tk .bblock b { font-size: 20px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--text); }
#tk .bblock span { font-size: 15px; color: var(--muted); }
#tk .bblock span.pv { color: var(--soft); }
#tk .ob-panel .k-foot { flex: none; gap: 22px; padding: 0 24px; height: 46px; }
#tk .ob-panel .k-foot .rt { margin-left: auto; }
#tk .ob-panel .k-foot .ks { display: flex; gap: 3px; } #tk .ob-panel .k-foot > span { display: flex; align-items: center; gap: 8px; }
/* YOURS */
#tk .yrs2 { padding: 16px 24px 0; }
#tk .ychart2 { display: block; width: 100%; height: 140px; margin-top: 8px; overflow: visible; }
#tk .ycols { display: grid; grid-template-columns: 1fr 380px; gap: 32px; margin-top: 20px; }
#tk.narrow .ycols { grid-template-columns: 1fr 330px; gap: 24px; margin-top: 12px; }
/* (1280 × 720: the last achievement sat on the keys line, its rule cut off.) */
#tk.narrow .yrs2 { padding-top: 12px; }
#tk.narrow .arow { height: 35px; }
#tk.narrow .hrow { height: 32px; }
#tk .hrow, #tk .hcap { display: grid; grid-template-columns: 110px 130px 120px 1fr; align-items: center; }
#tk .hcap { height: 28px; font-size: 12px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; color: var(--faint); border-bottom: 1px solid rgba(244,239,232,.08); }
#tk .hrow { height: 36px; font-size: 14px; color: var(--soft); border-bottom: 1px solid rgba(244,239,232,.06); }
#tk .hrow .t { font-size: 15px; font-weight: 600; color: var(--text); }
#tk .hrow .dd { color: var(--faint); }
#tk .hrow .f { justify-self: end; }
#tk .hcap span:nth-child(3), #tk .hrow > span:nth-child(3) { text-align: right; padding-right: 18px; }
#tk .arow { display: grid; grid-template-columns: 36px 1fr auto; align-items: center; gap: 12px; height: 40px; border-bottom: 1px solid rgba(244,239,232,.06); font-size: 14px; }
#tk .arow b { font-size: 14px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--text); white-space: nowrap; }
#tk .arow .ad { font-size: 13px; color: var(--muted); white-space: nowrap; }
#tk .arow.lock b, #tk .arow.lock .ad { color: var(--faint); }
#tk .ach { position: relative; width: 32px; height: 32px; flex: none; display: flex; align-items: center; justify-content: center; color: var(--text); }
#tk .ach::before { content: ""; position: absolute; inset: 0; background: rgba(244,239,232,.55);
  clip-path: polygon(evenodd,6px 0,100% 0,100% calc(100% - 6px),calc(100% - 6px) 100%,0 100%,0 6px,6px 0,6.41px 1px,1px 6.41px,1px calc(100% - 1px),calc(100% - 6.41px) calc(100% - 1px),calc(100% - 1px) calc(100% - 6.41px),calc(100% - 1px) 1px,6.41px 1px); }
#tk .ach svg { width: 17px; height: 17px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: square; }
#tk .ach.lock { color: rgba(244,239,232,.3); } #tk .ach.lock::before { background: rgba(244,239,232,.18); }
#tk .ach.new::after { content: ""; position: absolute; right: -2px; top: -2px; width: 6px; height: 6px; background: var(--go); }

/* ═════ browsing: the header's course is a button — the index of every course of every world drops from it ═════ */
#tk .bhd .ttl { position: relative; padding: 0 8px; margin-left: -8px; height: 62px; justify-content: center; cursor: pointer; transition: box-shadow .15s; }
#tk .bhd .ttl:hover, #tk .ob-panel.picking .bhd .ttl { box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); }
#tk .bhd .ttl b { display: flex; align-items: center; gap: 9px; }
#tk .bhd .ttl b em { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
#tk .bhd .ttl b svg { width: 12px; height: 7px; flex: none; stroke: rgba(244,239,232,.7); fill: none; stroke-width: 1.8; stroke-linecap: square; margin-top: 2px; transition: transform .25s var(--ease); }
#tk .bhd .ttl:hover b svg { stroke: var(--text); }
#tk .ob-panel.picking .bhd .ttl b svg { transform: rotate(180deg); stroke: var(--text); }
/* (The world's name in the line whenever the course isn't the menu's world — at 1280 too, its km given up for it.) */
#tk.narrow .bhd .ttl.ow .wn { display: inline; } #tk.narrow .bhd .ttl.ow .km { display: none; }
/* (A 16-letter record holder pushed the format switch's DUEL out of the panel at 1280: the holder gives way, ellipsed.) */
/* (Room for the record holder at every size — the title, gaps and cells a little tighter on wide screens, where it read
    MERIDIA… against 1280's MERIDIAN-QU… — then smaller, then the ellipsis.) */
#tk .bhd { gap: 14px; } #tk .bhd .cells2 > span { padding: 0 13px; } #tk .bhd .fsw .k-opt { --pl: 9px; --pr: 9px; padding: 0 9px; }
#tk .bhd .cells2 b small { display: block; max-width: 160px; overflow: hidden; text-overflow: ellipsis; } #tk.narrow .bhd .cells2 b small { max-width: 132px; }
#tk .bhd .cells2 > span:last-child b small { text-transform: none; }
#tk .bhd .cells2 { flex: 0 1 auto; min-width: 0; } #tk .bhd .cells2 > span:first-child { flex: 0 1 auto; min-width: 0; } #tk .bhd .cells2 > span:first-child b { min-width: 0; }
#tk .bhd .cells2 b em { flex: none; } #tk .bhd .cells2 b small { flex: 0 1 auto; min-width: 0; } #tk .bhd .cells2 > span:first-child b small { min-width: 96px; }
#tk .bhd .cells2 > span:last-child b small { display: inline; max-width: none; overflow: visible; }
#tk .ob-pick { position: absolute; left: 0; right: 0; top: 92px; bottom: 0; z-index: 3; display: none; flex-direction: column; background: var(--panel); }
#tk .ob-panel.picking .ob-pick { display: flex; }
/* (Under the index the board's tabs, list and keys are hidden, not just covered: nothing there to hover, tab to or read.) */
#tk .ob-panel.picking .btabrow, #tk .ob-panel.picking .bbody, #tk .ob-panel.picking > .in > .k-foot { visibility: hidden; }
#tk .pk-sch { display: flex; align-items: center; gap: 18px; height: 60px; padding: 0 24px; flex: none; }
#tk .pk-fld { flex: 1; min-width: 0; display: flex; align-items: center; gap: 11px; height: 38px; padding: 0 12px; background: rgba(244,239,232,.035); box-shadow: inset 0 0 0 1px rgba(244,239,232,.3); }
#tk .pk-fld > svg { width: 15px; height: 15px; flex: none; stroke: var(--muted); fill: none; stroke-width: 1.6; stroke-linecap: square; }
#tk .pk-q { display: flex; align-items: center; min-width: 0; height: 38px; font-size: 17px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--text); white-space: pre; overflow: hidden; }
#tk .pk-q .ph { font-size: 15px; font-weight: 500; letter-spacing: .02em; text-transform: none; color: var(--faint); white-space: nowrap; }
#tk .pk-q .car { display: block; width: 2px; height: 20px; margin: 0 1px; flex: none; background: var(--go); animation: pkblink 1.06s steps(1) infinite; }
@keyframes pkblink { 50% { opacity: 0; } }
#tk .pk-n { flex: none; min-width: 176px; text-align: right; font-size: 13px; color: var(--muted); white-space: nowrap; }
#tk .pk-n b { font-weight: 600; color: var(--soft); }
#tk .pk-n.off { color: #e9a14a; }
#tk .pk-w { display: flex; align-items: flex-end; height: 38px; padding: 0 24px; flex: none; --trk: 0px; box-shadow: inset 0 -1px 0 var(--hair); }
#tk .pk-w::after { display: none; }
#tk .pk-w .k-opt { --pl: 0px; --pr: 0px; height: 38px; display: flex; align-items: center; margin-right: 26px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; transition: color .15s, opacity .15s; }
#tk.narrow .pk-w .k-opt { margin-right: 20px; }
#tk .pk-w .k-opt:hover, #tk .pk-w .k-opt.on { color: var(--text); }
#tk .pk-w .k-opt.none { opacity: .32; pointer-events: none; }
#tk .pk-cols, #tk .pk-row { display: grid; grid-template-columns: minmax(0, 1fr) 112px 186px 156px 112px; align-items: center; padding: 0 32px; column-gap: 0; }
#tk.narrow .pk-cols, #tk.narrow .pk-row { grid-template-columns: minmax(0, 1fr) 104px 164px 142px 104px; padding: 0 24px; }
#tk .pk-cols { height: 32px; flex: none; font-size: 12px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; color: var(--faint); border-bottom: 1px solid rgba(244,239,232,.08); }
#tk .pk-cols span:nth-child(2), #tk .pk-cols span:nth-child(5) { text-align: right; }
#tk .pk-cols span:nth-child(3) { padding-left: 16px; }
#tk .pk-cols span:nth-child(4) { padding-left: 8px; }
#tk .pk-list { position: relative; flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain; scrollbar-width: none; }
#tk .pk-list::-webkit-scrollbar { display: none; }
#tk .pk-grp { display: flex; align-items: center; gap: 11px; height: 32px; padding: 0 32px; background: rgba(244,239,232,.03); border-bottom: 1px solid rgba(244,239,232,.07); font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--soft); white-space: nowrap; }
#tk.narrow .pk-grp { padding: 0 24px; }
#tk .pk-grp .th { width: 42px; height: 16px; flex: none; background-size: cover; background-position: 50% 60%; box-shadow: inset 0 0 0 1px rgba(255,255,255,.2); }
#tk .pk-grp span { font-weight: 500; letter-spacing: .04em; text-transform: none; font-size: 13px; color: var(--faint); }
#tk .pk-row { position: relative; width: 100%; height: 36px; font-size: 15px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--soft); border-bottom: 1px solid rgba(244,239,232,.06); }
#tk.narrow .pk-row { height: 34px; }
#tk .pk-row:hover { background: rgba(244,239,232,.03); }
/* (The board's own selection: its focus lines — the orange left tick means YOU there.) */
#tk .pk-row.on { color: var(--text); background: rgba(143,216,255,.07); box-shadow: inset 0 1px 0 rgba(143,216,255,.3), inset 0 -1px 0 rgba(143,216,255,.3); }
#tk .brow2.foc.ng:not(.me) .nm b, #tk .gc-name b.ng { color: var(--text); box-shadow: inset 0 0 0 1px rgba(244,239,232,.45); }
/* (Rows below the fold fade out, not a row cut through its letters; the header's numbers step back while another course is
    previewed.) */
#tk .pk-list.more { -webkit-mask-image: linear-gradient(to bottom, #000 calc(100% - 30px), transparent); mask-image: linear-gradient(to bottom, #000 calc(100% - 30px), transparent); }
#tk .bhd .cells2 { transition: opacity .2s; } #tk .bhd .cells2.pv { opacity: .3; }
#tk .pk-row .nm { display: flex; align-items: center; gap: 10px; min-width: 0; white-space: nowrap; }
#tk .pk-row .nm b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; }
#tk .pk-row .rt { text-align: right; font-size: 15px; font-weight: 500; letter-spacing: 0; color: var(--soft); white-space: nowrap; }
#tk .pk-row .rh { padding-left: 16px; font-size: 12px; font-weight: 600; letter-spacing: .08em; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .pk-row .pl { display: flex; align-items: baseline; gap: 6px; padding-left: 8px; white-space: nowrap; font-size: 15px; font-weight: 600; letter-spacing: 0; color: var(--text); }
#tk .pk-row .pl small { font-size: 13px; font-weight: 500; letter-spacing: .02em; text-transform: none; color: var(--muted); }
#tk .pk-row .pl.no { font-size: 12px; font-weight: 600; letter-spacing: .08em; color: var(--faint); }
#tk .pk-row .bt { text-align: right; font-size: 15px; font-weight: 500; letter-spacing: 0; color: var(--soft); white-space: nowrap; }
#tk .pk-row .wait { color: var(--faint); letter-spacing: .1em; }
#tk .pk-row.empty { color: var(--muted); } #tk .pk-row.empty.on { color: var(--text); }
#tk .pk-row .dash { color: var(--faint); font-weight: 500; }
#tk .pk-row .rh .ob-flag { margin-left: 8px; vertical-align: 1px; }
#tk .pk-row.on .rt, #tk .pk-row.on .bt { color: var(--text); }
#tk .pk-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; height: 100%; min-height: 180px; padding-bottom: 24px; text-align: center; }
#tk .pk-empty b { font-size: 18px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--text); }
#tk .pk-empty span { font-size: 14px; color: var(--muted); }
#tk .pk-sb { position: absolute; right: 4px; top: 0; width: 2px; background: rgba(244,239,232,.3); pointer-events: none; display: none; }
#tk .ob-pick .k-foot { flex: none; gap: 22px; padding: 0 24px; height: 46px; }
#tk .ob-pick .k-foot .rt { margin-left: auto; }
#tk .ob-pick .k-foot > span { display: flex; align-items: center; gap: 8px; } #tk .ob-pick .k-foot .ks { display: flex; gap: 3px; }
#tk .ob-pick .k-foot .ty { color: var(--muted); }
/* while the index is open the left column previews the highlighted course (not a runner of the board behind it) */
#tk .pk-cn { margin-top: 12px; font-size: 26px; font-weight: 600; letter-spacing: .04em; line-height: 1.05; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .pk-cn + .gc-rows { margin-top: 14px; }
#tk .gc-row .v small.h { font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--muted); margin-left: 4px; overflow: hidden; text-overflow: ellipsis; }
#tk .gc-note .k-key { margin-right: 8px; }
/* another world's course: its picture and track map in the preview's frame (the world behind the menu isn't it) */
#tk .ob-frame .ow { position: absolute; inset: 0; z-index: 1; display: none; background: #0d0c15; }
#tk .ob-frame.other .ow { display: block; }
#tk .ob-frame.other .cap, #tk .ob-frame.other .nog { display: none; }
#tk .ob-frame .ow .pic { position: absolute; inset: 0; background-size: cover; background-position: 50% 58%; filter: saturate(.8) brightness(.5); }
#tk .ob-frame .ow .grid { position: absolute; inset: 0; background-image: linear-gradient(rgba(244,239,232,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(244,239,232,.06) 1px,transparent 1px); background-size: 24px 24px; background-position: -1px -1px; }
#tk .ob-frame .ow svg { position: absolute; left: 9%; top: 24%; width: 82%; height: 52%; overflow: visible; filter: drop-shadow(0 1px 6px rgba(0,0,0,.7)); }
#tk .ob-frame .ow .ocap { position: absolute; left: 12px; top: 12px; display: flex; align-items: center; gap: 8px; height: 22px; padding: 0 8px; background: rgba(8,7,14,.72); font-size: 12px; font-weight: 600; letter-spacing: .12em; text-transform: uppercase; color: var(--soft); white-space: nowrap; }
#tk .ob-frame .ow .ocap b { font-weight: 700; color: var(--text); }
#tk .ob-frame .ow .onote { position: absolute; left: 12px; right: 12px; bottom: 14px; font-size: 13px; color: var(--soft); text-shadow: 0 1px 3px rgba(0,0,0,.8); }

/* the preview ghost's tag on the menu (it flies ahead of your craft while GHOST is focused) */
#tk .ob-ptag { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); white-space: nowrap; pointer-events: none; display: none; }
#tk .ob-ptag .chip { display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px; background: rgba(8,7,14,.78); box-shadow: inset 0 0 0 1px rgba(143,216,255,.28); font-size: 14px; font-weight: 700; letter-spacing: .14em; color: var(--gh); text-transform: uppercase; }
#tk .ob-ptag .chip small { font-size: 14px; font-weight: 600; letter-spacing: .06em; color: var(--gh); }
#tk .ob-ptag > i { display: block; width: 0; height: 0; margin: 3px auto 0; border-left: 5px solid transparent; border-right: 5px solid transparent; border-top: 7px solid var(--gh); }
/* the menu's one-line toast: an unlock, told once, under the world band */
#tk .ob-toast { position: absolute; left: 50%; top: calc(var(--bandH) + 14px); transform: translate(-50%, -6px); height: 32px; display: flex; align-items: center; gap: 10px; padding: 0 14px; background: rgba(13,12,21,.92); box-shadow: inset 0 0 0 1px rgba(244,239,232,.28);
  font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--soft); white-space: nowrap; opacity: 0; transition: opacity .4s, transform .4s var(--ease); pointer-events: none; }
#tk .ob-toast.on { opacity: 1; transform: translate(-50%, 0); }
#tk .ob-toast b { color: var(--go); font-weight: 700; }
#tk.state-board .ob-toast, #tk.sheet-open .ob-toast { opacity: 0; }

/* ═════ the race: the split vs the ghost under TIME, the edge arrow ═════ */
/* (Hung inside the TIME strip itself, edge to edge: sized to the strip at each gate, it sat 2–3 px in from its sides as the
    strip's width followed TO GO's digits.) */
#race > #gsplit, #gsplit { position: absolute; left: 0; right: 0; top: 100%; transform: none; display: none; grid-template-columns: 1fr auto 1fr; align-items: center; height: 40px; padding: 0 14px; box-sizing: border-box;
  margin: 0; border: 0; border-radius: 0; background: var(--glass, rgba(24,24,32,.86)); box-shadow: inset 0 1px 0 rgba(244,239,232,.12); font-family: 'Chakra Petch', system-ui, sans-serif; pointer-events: none; z-index: 2; text-align: left; }
#race > #gsplit.on, #gsplit.on { display: grid; }
/* (TIME TRIAL, online: no POS cell — 1/1 — nor the one-line standings, '1 YOU LEADER': a race against the clock and a
    ghost, as the design's strip of TO GO and TIME only.) */
body.ogtt #race > div:first-child, body.ogtt #stand { display: none !important; }
/* the online ghost's in-race tag: a dark chip, as the mockup (the game's bare 9 px tag text vanished against ice and sky) */
#tags .tag.og.far span { display: none; }
#tags .tag.og:not(.far) span { display: inline-block; padding: 3px 7px 3px 8px; background: rgba(8,7,14,.8); box-shadow: inset 0 0 0 1px rgba(143,216,255,.34); font-size: 11px; letter-spacing: .16em; text-shadow: none; }
#gsplit span { font-size: 12px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; color: rgba(244,239,232,.62); white-space: nowrap; }
#gsplit span:last-child { text-align: right; color: rgba(143,216,255,.85); overflow: hidden; text-overflow: ellipsis; letter-spacing: .14em; }
/* (A long name tighter, so it fits whole: KESTREL-JUNIPER7 ended in an ellipsis.) */
#gsplit span.long { letter-spacing: .06em; }
/* (Three decimals, as every other time; 40 px tall — at 48 the in-race tips below sat flush on it at 1280 × 720, and the tips
    don't move.) */
#gsplit b { display: flex; align-items: baseline; gap: 6px; font-size: 28px; font-weight: 700; letter-spacing: .01em; line-height: 1; padding: 0 8px; font-variant-numeric: tabular-nums; }
#gsplit b small { font-size: 11px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; }
#gsplit.behind b { color: #ff6a5a; } #gsplit.ahead b { color: #6cc2ff; }
#gedge { position: absolute; left: 0; top: 0; display: none; flex-direction: column; align-items: center; gap: 4px; transform: translate(-50%, -50%); pointer-events: none; font-family: 'Chakra Petch', system-ui, sans-serif; z-index: 2; }
#gedge.on { display: flex; }
/* (The chevron on a dark plate, 2 px: bare and glowing it was lost on bright ground and sky, the ghost behind you most.) */
/* (The plate stays level and only the chevron turns: the whole plate turned, tilted, and its corner hit the label.) */
#gedge .pl { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; background: rgba(8,7,14,.72); }
#gedge svg { width: 22px; height: 14px; fill: none; stroke: #8fd8ff; stroke-width: 2.4; stroke-linecap: square; overflow: visible; }
#gedge span { padding: 2px 7px; background: rgba(8,7,14,.72); font-size: 12px; font-weight: 700; letter-spacing: .16em; color: #8fd8ff; white-space: nowrap; }
body.gsplit #warn { top: calc(var(--gsplit-b, 140px) + 12px); }
body.replay #gsplit, body.replay #gedge, body.photo #gedge, body.bigwreck #gsplit, body.bigwreck #gedge { visibility: hidden !important; }

/* ═════ results (the sharp skin's card, body.ui-k #over): the ghost's line, the ladder slice, RACE the next ghost ═════ */
body.ui-k #over .ogline { margin-top: 14px; min-height: 22px; font-size: 13px; font-weight: 600; letter-spacing: .1em; line-height: 22px; color: var(--kmuted); text-transform: uppercase; text-align: center; white-space: nowrap; }
body.ui-k #over .d, #gsplit .d { display: inline-block; width: .6em; text-align: center; font-style: normal; }
body.ui-k #over .ogline .gn { color: #8fd8ff; }
body.ui-k #over .ogline b { font-weight: 600; color: var(--ktext); }
/* (On the line's own baseline: at vertical-align −6 px, 'N RENAME' sat 6 px below the words before it.) */
body.ui-k #over .ogline .lk { display: inline-flex; align-items: baseline; gap: 7px; vertical-align: baseline; color: var(--ksoft); }
body.ui-k #over .ogline .lk .kk { height: 20px; min-width: 20px; align-self: center; }
body.ui-k #over .ogline .er { color: #ff8a7a; }
body.ui-k #over .ogline .u, #tk .u { text-transform: none; }
body.ui-k #over #ogline2 { margin-top: 4px; }
body.ui-k #over .go .ks { display: inline-flex; gap: 3px; }
body.ui-k #ores .oflag.nb { border-color: var(--kgo); color: var(--kgo); margin-left: 6px; }
body.ui-k #ores .oflag.wr { padding: 0 5px; border: 0; background: #e9b949; color: #1a1205; font-weight: 700; }
body.ui-k #ores tr.gap td { height: 18px; color: var(--kfaint); font-size: 13px; letter-spacing: .2em; border-bottom: 1px solid rgba(244,239,232,.08); }
body.ui-k #ores .oflag.tr { margin-left: 6px; color: var(--kmuted); border-color: rgba(244,239,232,.22); letter-spacing: .06em; }
/* (One card width in every online variant, as the design's 836.) */
body.ui-k #over.oon .card { box-sizing: border-box; width: 836px; min-width: 0; padding-left: 40px; padding-right: 40px; }
body.ui-k #over.ornm #dl-inputs { visibility: hidden; }
body.ui-k #over.oghost #res { display: none; }
body.ui-k #ores { margin-top: 24px; min-width: 440px; border-collapse: collapse; font-size: 15px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; }
body.ui-k #ores td { height: 33px; padding: 0 14px; border-bottom: 1px solid rgba(244,239,232,.08); color: var(--ksoft); text-align: left; white-space: nowrap; }
body.ui-k #ores td.rk { width: 56px; color: var(--kfaint); font-weight: 500; text-align: center; }
body.ui-k #ores td.tm { width: 110px; text-align: right; color: var(--kmuted); font-weight: 500; letter-spacing: .02em; }
body.ui-k #ores tr.me td { background: rgba(244,239,232,.08); color: var(--ktext); font-weight: 700; box-shadow: inset 0 1px 0 var(--khair), inset 0 -1px 0 var(--khair); }
body.ui-k #ores tr.me td.rk { box-shadow: inset 3px 0 0 var(--kgo), inset 0 1px 0 var(--khair), inset 0 -1px 0 var(--khair); color: var(--ktext); }
body.ui-k #ores tr.me td.tm { color: var(--ktext); font-weight: 600; }
body.ui-k #ores .gt { color: #8fd8ff; }
body.ui-k #ores .oflag { display: inline-flex; align-items: center; height: 18px; margin-left: 10px; padding: 0 4px; vertical-align: 1px; border: 1px solid rgba(244,239,232,.3); font-size: 12px; font-weight: 600; letter-spacing: .08em; }
body.ui-k #ores .oflag.you { border-color: rgba(255,106,26,.6); color: var(--kgo); }
body.ui-k #ores .oflag.gh { border-color: rgba(143,216,255,.5); color: #8fd8ff; }
body.ui-k #over .ned { display: inline-flex; align-items: center; height: 27px; margin: 0 0 0 -8px; background: rgba(244,239,232,.06); box-shadow: inset 0 0 0 1px rgba(244,239,232,.85); vertical-align: middle; }
body.ui-k #over .ned button { all: unset; cursor: pointer; width: 22px; height: 27px; display: flex; align-items: center; justify-content: center; color: var(--ktext); }
body.ui-k #over .ned button svg { width: 7px; height: 12px; stroke: currentColor; fill: none; stroke-width: 1.8; }
body.ui-k #over .ned .w { min-width: 96px; padding: 0 4px; text-align: center; letter-spacing: .1em; color: var(--ktext); }
body.ui-k #over .ned .nn { font-style: normal; color: var(--kmuted); }
body.ui-k #over .ned .dice { width: 28px; box-shadow: inset 1px 0 0 rgba(244,239,232,.3); }
body.ui-k #over .ned .dice svg { width: 14px; height: 14px; stroke-width: 1.3; }
body.ui-k #over .ogline .ned { margin: -3px 0 0 4px; letter-spacing: .1em; }
body.ui-k #over .btns.og { display: grid; grid-template-columns: 1fr 1fr 1fr; width: 560px; max-width: 560px; }
body.ui-k #over .btns.og .big { grid-column: 1 / -1; }
body.ui-k #over .btns.og #b-again { display: none; }
body.ui-k #over .btns #b-ghost em { font-size: 14px; font-weight: 600; letter-spacing: .08em; color: rgba(19,8,3,.7); margin-left: 10px; font-style: normal; }
body.ui-k #over .btns #b-ghost[hidden] { display: none; }

/* ═════ where you lose time: the board card's sector bars (your best against the runner: + red where you lose, − blue
   where you gain — the race's split's colours) and the results' one row against the ghost raced ═════ */
#tk .gc-sec { margin-top: 14px; }
#tk .gc-sec .ob-ylab { gap: 12px; } #tk .gc-sec .ob-ylab span:first-child { flex: none; }
#tk .gc-sec .ob-ylab span:last-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; }
#tk .gc-sec .ob-ylab .yb { font-style: normal; } #tk.narrow .gc-sec .ob-ylab .yb { display: none; }
#tk .gc-sec .ob-ylab .vsn { font-weight: 600; letter-spacing: .1em; color: var(--gh); }
#tk .secs { display: grid; grid-template-columns: repeat(var(--n, 6), 1fr); gap: 6px; margin-top: 8px; }
#tk .secs > span { display: flex; flex-direction: column; align-items: center; min-width: 0; }
#tk .secs .ba { position: relative; width: 100%; height: 76px; }
#tk .secs .ba::before { content: ""; position: absolute; left: 0; right: 0; top: 38px; height: 1px; background: rgba(244,239,232,.22); }
#tk .secs .ba i { position: absolute; left: 7px; right: 7px; }
#tk .secs .lose .ba i { top: 39px; background: rgba(255,106,90,.85); }
#tk .secs .gain .ba i { bottom: 38px; background: rgba(108,194,255,.85); }
#tk .sec-tot { display: flex; align-items: baseline; justify-content: space-between; margin-top: 6px; padding-top: 5px; height: 20px; box-shadow: inset 0 1px 0 rgba(244,239,232,.1); }
#tk .sec-tot > span { font-size: 11px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
#tk .sec-tot b { display: flex; align-items: baseline; gap: 6px; font-size: 15px; font-weight: 700; color: var(--soft); }
#tk .sec-tot b em { font-style: normal; } #tk .sec-tot b small { font-size: 11px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; }
#tk .sec-tot b.lose { color: #ff8a7a; } #tk .sec-tot b.gain { color: #8fd0ff; }
#tk .gc-row .v small.set { font-size: 13px; font-weight: 500; letter-spacing: .02em; color: var(--muted); margin-left: 6px; }
#tk .secs small { display: block; max-width: 100%; overflow: hidden; margin-top: 4px; font-size: 13px; font-weight: 600; letter-spacing: 0; line-height: 16px; text-align: center; color: var(--muted); white-space: nowrap; }
#tk .secs .lose small { color: #ff8a7a; } #tk .secs .gain small { color: #8fd0ff; }
#tk .secs em { margin-top: 1px; font-size: 11px; font-weight: 600; font-style: normal; letter-spacing: .1em; line-height: 13px; color: var(--faint); }
#tk .gc-sec .none { display: flex; align-items: center; justify-content: center; height: 132px; margin-top: 8px; box-shadow: inset 0 0 0 1px rgba(244,239,232,.1); font-size: 13px; color: var(--muted); text-align: center; padding: 0 14px; }
body.ui-k #over .osec { margin-top: 10px; white-space: nowrap; text-align: center; }
body.ui-k #over .osec .oh { font-size: 12px; font-weight: 600; letter-spacing: .1em; line-height: 16px; text-transform: uppercase; color: var(--kmuted); }
body.ui-k #over .osec .oh .gn { color: #8fd8ff; }
body.ui-k #over .osec .or { display: inline-flex; align-items: center; height: 26px; margin-top: 4px; }
body.ui-k #over .osec .sc { display: inline-flex; align-items: baseline; gap: 6px; padding: 0 10px; box-shadow: inset 1px 0 0 rgba(244,239,232,.14); }
body.ui-k #over .osec .sc:first-child { box-shadow: none; padding-left: 0; }
body.ui-k #over .osec .sc em { font-size: 11px; font-weight: 600; font-style: normal; letter-spacing: .1em; text-transform: uppercase; color: var(--kfaint); }
body.ui-k #over .osec .sc span { font-size: 14px; font-weight: 600; letter-spacing: 0; color: var(--ksoft); }
body.ui-k #over .osec .lose span { color: #ff8a7a; } body.ui-k #over .osec .gain span { color: #8fd0ff; }
body.ui-k #over .osec .sc.tot { margin-left: 4px; padding-left: 14px; padding-right: 0; box-shadow: inset 2px 0 0 rgba(244,239,232,.3); }
body.ui-k #over .osec .sc.tot em { color: var(--kmuted); } body.ui-k #over .osec .sc.tot span { font-size: 15px; font-weight: 700; }
body.ui-k #over .osec .sc.tot small { font-size: 11px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--kmuted); }
body.ui-k #over .osec .sc.tot.lose small { color: #ff8a7a; } body.ui-k #over .osec .sc.tot.gain small { color: #8fd0ff; }
/* (SAVE INPUTS is the replay screen's now — the approved results card has R / B / Esc only; I still saves them here.) */
body.oui #over #dl-inputs { display: none !important; }
/* the replay bar's SAVE INPUTS: an I that reads as a letter, not a bar (a slab-serif face, a wider cap), what the file is */
#replaybar .kc.ki { min-width: 11px; font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-size: 10.5px; font-weight: 700; }
body.oui #over .go .kp[data-k="I"] .kk { font-family: ui-monospace, 'SF Mono', Menlo, monospace; font-weight: 700; }
#replaybar button .rh { margin-left: -2px; font-size: 10px; font-weight: 500; letter-spacing: .14em; color: rgba(244,239,232,.5); }
/* saved: what went where, and how to play it (main.ts inputsToast) */
#itoast { position: fixed; left: 50%; bottom: 40px; z-index: 40; display: flex; align-items: center; gap: 10px; height: 38px; padding: 0 16px; transform: translate(-50%, 8px);
  background: rgba(13,12,21,.95); box-shadow: inset 0 0 0 1px rgba(244,239,232,.3); font: 600 13px/1 'Chakra Petch', system-ui, sans-serif; letter-spacing: .08em; text-transform: uppercase;
  color: rgba(244,239,232,.75); white-space: nowrap; opacity: 0; pointer-events: none; transition: opacity .3s, transform .3s; }
#itoast.on { opacity: 1; transform: translate(-50%, 0); }
#itoast b { color: #f4efe8; font-weight: 700; } #itoast i { font-style: normal; text-transform: none; letter-spacing: .02em; color: #8fd8ff; }
#itoast small { font-size: 12px; font-weight: 500; letter-spacing: .04em; text-transform: none; color: rgba(244,239,232,.6); }
body.replay #itoast { bottom: calc(clamp(64px, 10vh, 96px) + 14px); }
`

export class OnlineUI implements MenuBoard {
  /** Boards by course | format | week; err: its last fetch failed (the board can't be reached — not 'loading'). */
  private boards = new Map<string, { t: number; b: O.Board | null; busy: boolean; err?: boolean; at?: number }>()
  private hist: { t: number; h: O.History | null; busy: boolean; err?: boolean } = { t: 0, h: null, busy: false }
  private tapes = new Map<number, O.GhostReplay & { raw?: Uint8Array }>()
  private tapeBusy = new Map<number, Promise<(O.GhostReplay & { raw?: Uint8Array }) | null>>()
  private me: { id: string; display: string } | null = O.storedPlayer()
  /** The board's own state: course (COURSES index), format, tab, this week, the focused entry (player id or 'me'). */
  private bd = { i: -1, sub: 'trial' as Sub, tab: 'top' as Tab, week: false, foc: '' as string, kb: false }
  private root: HTMLElement
  private els: { dim: HTMLElement; frame: HTMLElement; tag: HTMLElement; card: HTMLElement; panel: HTMLElement; hd: HTMLElement; tabs: HTMLElement; filt: HTMLElement; body: HTMLElement; foot: HTMLElement; ptag: HTMLElement; toast: HTMLElement
    pkSch: HTMLElement; pkW: HTMLElement; pkList: HTMLElement; pkSb: HTMLElement; pkFoot: HTMLElement }
  /** The course index (the board header's course, dropped open): open, the query typed, the row selected (in the filtered list). */
  private pk = { open: false, q: '', sel: 0, cur: 0 }
  /** The board just opened (from the menu or the index): its first focus lands on the ghost to race, up the board if need be. */
  private fresh = false
  /** The index's data per format (GET /v1/places: every board's runners and record, your place on each), kept for offline. */
  private plc = new Map<Sub, { t: number; p: O.Places | null; busy: boolean; err?: boolean; at?: number }>()
  private split: HTMLElement
  private edge: HTMLElement
  /** This race: the game's run id, its ticket (or why there is none), the ghost raced, the finish's outcome. */
  private run: { id: number; course: string; sub: Sub; ticket: Promise<O.RunTicket | null> | null; ghost: GhostInfo | null; gates: number[] | null; ghostTime: number | null; prevRank: number | null; prevMs: number | null; created: boolean; meMs: number | null } | null = null
  /** The race just finished; splits: yours (ms at each gate), ghostSplits / ghostMs: the ghost's as it was raced (baked). */
  private last: { id: number; course: string; sub: Sub; timeMs: number; ghost: GhostInfo | null; outcome: Promise<O.Submitted>; done: O.Submitted | null; created: boolean; prevRank: number | null; prevMs: number | null; md: number; meMs: number | null; splits: number[] | null; ghostSplits: number[] | null; ghostMs: number | null } | null = null
  private res: { ctx: ResultsCtx; next: GhostInfo | null; renaming: { w: number; n: number } | null; firstName: string | null; note?: string | null; lastB?: O.Board; refetch?: number } | null = null
  private noteT = 0
  private splitShown = -1
  /** The last gate's split (s; + the ghost ahead). */
  private lastD = 0
  /** The split's name sized for this race. */
  private splitFit = false
  /** The edge arrow's width (its name chip's), measured when the name changes. */
  private edgeW = 90
  private retryT = 0
  private starting = false
  /** The board opened before its data came: NEAR YOU once it shows you a place. */
  private nearWhenReady = false
  /** The board's frame on screen (CSS px), measured once per layout. */
  private frameRect: [number, number, number, number] | null = null
  private toastT = 0

  constructor(private host: OnlineHost, private menu: TitleMenu) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st)
    // (The online build: its results card hands SAVE INPUTS to the replay screen — CSS above.)
    document.body.classList.add('oui')
    this.root = menu.el
    const add = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; this.root.appendChild(e); return e }
    const dim = add('ob-dim')
    const frame = add('ob-frame', '<div class="shade"></div><span class="cap"><i></i>Ghost preview</span><span class="nog"></span><div class="ow"><i class="pic"></i><i class="grid"></i><svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet"></svg><span class="ocap"></span><span class="onote"></span></div>')
    const tag = add('ob-tag', '<span class="chip"></span><i></i>')
    const card = add('ob-card k-board k-ui', '<div class="in"></div>', 'section')
    const panel = add('ob-panel k-board k-ui', `<div class="in"><header class="bhd"></header><div class="btabrow"><div class="btabs k-scale" role="tablist">
      <button class="k-opt" data-tab="top" role="tab">Top</button><button class="k-opt" data-tab="near" role="tab">Near you</button><button class="k-opt" data-tab="yours" role="tab">Yours</button></div>
      <div class="bfilt k-scale"><button class="k-opt" data-week="0">All time</button><button class="k-opt" data-week="1">This week</button></div></div><div class="bbody"></div><div class="k-foot"></div>
      <div class="ob-pick" role="dialog" aria-label="All courses"><div class="pk-sch"></div><div class="pk-w k-scale"></div><div class="pk-cols"><span>Course</span><span>Record</span><span></span><span>Your place</span><span>Your best</span></div><div class="pk-list" role="listbox"></div><i class="pk-sb"></i><div class="k-foot"></div></div></div>`, 'section')
    const ptag = add('ob-ptag', '<span class="chip"></span><i></i>')
    const toast = add('ob-toast')
    const pick = panel.querySelector<HTMLElement>('.ob-pick')!
    this.els = { dim, frame, tag, card, panel, hd: panel.querySelector('.bhd')!, tabs: panel.querySelector('.btabs')!, filt: panel.querySelector('.bfilt')!, body: panel.querySelector('.bbody')!, foot: panel.querySelector('.k-foot')!, ptag, toast,
      pkSch: pick.querySelector('.pk-sch')!, pkW: pick.querySelector('.pk-w')!, pkList: pick.querySelector('.pk-list')!, pkSb: pick.querySelector('.pk-sb')!, pkFoot: pick.querySelector('.k-foot')! }
    this.wire()
    // the race: under the TIME readout, and the edge arrow (in the HUD layer)
    const hud = document.getElementById('hud') ?? document.body
    this.split = document.createElement('div'); this.split.id = 'gsplit'; this.split.innerHTML = '<span></span><b></b><span></span>'; (document.getElementById('race') ?? hud).appendChild(this.split)
    this.edge = document.createElement('div'); this.edge.id = 'gedge'; this.edge.innerHTML = '<i class="pl"><svg viewBox="0 0 26 16"><path d="M1 1l12 13L25 1"/></svg></i><span></span>'; hud.appendChild(this.edge)
    menu.board = this
    addEventListener('resize', () => { if (this.menu.boardOpen) { this.layout(); this.render() } })
    // (Lost finishes go up when the network is back: on load, every minute, and when the browser says it's online.)
    addEventListener('online', () => this.flush())
    setInterval(() => this.flush(), 60_000)
    setTimeout(() => this.flush(), 4000)
    // (A pre-booted world drew its menu while still asleep, asked for nothing, and kept 'No ghost' until a key or the mouse
    //  redrew it: once it's the one on screen, the menu redraws and the board is fetched.)
    setInterval(() => { if (this.wantWake && this.host.awake() && this.host.onTitle()) { this.wantWake = false; this.host.refresh(); if (this.menu.boardOpen) this.render() } }, 500)
  }
  private wantWake = false

  // ───────────────────────── data ─────────────────────────
  private bkey(course: string, sub: Sub, week: boolean): string { return `${course}|${sub}|${week ? 'w' : 'a'}` }
  /** The board of a course + format (top 20, you, ten either side of you), fetched when stale; null until it comes. */
  private boardOf(course: string, sub: Sub, week = false): O.Board | null {
    const k = this.bkey(course, sub, week)
    // (The board last read, kept on this device: shown at once, and offline it's the board 'as of' then — not a void.)
    if (!this.boards.has(k)) { const c = store.get<Record<string, { t: number; b: O.Board }>>(K_BCACHE, {})[k]; if (c) this.boards.set(k, { t: 0, b: c.b, busy: false, at: c.t }) }
    const e = this.boards.get(k)
    if (!e || (!e.busy && Date.now() - e.t > BOARD_TTL)) { if (this.host.awake()) this.fetchBoard(course, sub, week); else this.wantWake = true }
    return e?.b ?? null
  }
  private fetchBoard(course: string, sub: Sub, week: boolean): Promise<void> {
    const k = this.bkey(course, sub, week)
    const e = this.boards.get(k) ?? { t: 0, b: null, busy: false }
    e.busy = true; this.boards.set(k, e)
    // (since: on the hour, so a minute's views share the server's cache.)
    const since = week ? Math.floor((Date.now() - WEEK) / 3_600_000) * 3_600_000 : undefined
    // (Ten either side of you — the server's most: with six, NEAR YOU at the foot of a board showed you and six rows.)
    return O.board(course, { sub, limit: 20, around: !!this.me, span: 10, since }).then((b) => {
      e.busy = false; e.t = Date.now(); e.err = !b
      if (b) {
        e.b = b; e.at = e.t; this.cacheNext(course, sub, b)
        // (kept for offline: the dozen boards read last)
        const all = store.get<Record<string, { t: number; b: O.Board }>>(K_BCACHE, {}); all[k] = { t: e.t, b }
        store.set(K_BCACHE, Object.fromEntries(Object.entries(all).sort((x, y) => y[1].t - x[1].t).slice(0, 12)))
      }
      this.changed()
    })
  }
  private histOf(): O.History | null {
    if (!this.me) return null
    if (!this.hist.busy && Date.now() - this.hist.t > HIST_TTL && this.host.awake()) {
      this.hist.busy = true
      void O.history(undefined, 50).then((h) => { this.hist = { t: Date.now(), h: h ?? this.hist.h, busy: false, err: !h }; this.changed() })
    }
    return this.hist.h
  }
  /** Something arrived: the menu and the open board redraw. */
  private changed(): void {
    if (!this.host.onTitle()) return
    if (this.menu.boardOpen) this.render()
    this.host.refresh()
  }
  /** Every entry known for a board (top, round you), by rank. */
  private entries(b: O.Board | null): O.BoardEntry[] {
    if (!b) return []
    const m = new Map<string, O.BoardEntry>()
    for (const e of [...b.top, ...(b.around ?? [])]) m.set(e.player, e)
    return [...m.values()].sort((a, c) => a.rank - c.rank)
  }
  /** A place as every screen shows it: a time tied to the ms with the one before takes that one's place, marked = (the
   *  server orders a tie by who set it first; the table said =17 beside a card and a header saying #18). */
  private tie(b: O.Board | null, e: O.BoardEntry): { n: number; eq: boolean } {
    const all = this.entries(b)
    let i = all.findIndex((x) => x.player === e.player), n = e.rank, eq = false
    if (i < 0) return { n, eq }
    if (i < all.length - 1 && all[i + 1].timeMs === e.timeMs && all[i + 1].rank === e.rank + 1) eq = true
    while (i > 0 && all[i - 1].timeMs === all[i].timeMs && all[i - 1].rank === all[i].rank - 1) { i--; n = all[i].rank; eq = true }
    return { n, eq }
  }
  private rkS(b: O.Board | null, e: O.BoardEntry): string { const t = this.tie(b, e); return `${t.eq ? '=' : '#'}${t.n}` }
  private mine(b: O.Board | null): O.BoardEntry | null { return b?.me ?? (this.me ? b?.top.find((e) => e.player === this.me!.id) ?? null : null) }
  private info(e: O.BoardEntry, course: string, sub: Sub): GhostInfo { return { runId: e.runId, name: e.display, rank: e.rank, timeMs: e.timeMs, course, sub, ship: e.ship, player: e.player, ...(e.splits ? { splits: e.splits } : {}) } }

  // ── the ghost picked per course (TIME TRIAL): a run, or 'me' (your best's) ──
  private picks(): Record<string, GhostInfo | 'me'> { return store.get(K_PICKS, {}) }
  private pickOf(course: string): GhostInfo | 'me' | null { return this.picks()[course + '|trial'] ?? null }
  private setPick(course: string, g: GhostInfo | 'me' | null): void {
    const p = this.picks()
    if (g) p[course + '|trial'] = g; else delete p[course + '|trial']
    store.set(K_PICKS, p)
    if (g && g !== 'me') this.prefetch(g)
  }
  /** The ghosts you can step through on the menu: every runner on the board with one, fastest first, your best at your place. */
  private ghostList(course: string): (GhostInfo | 'me')[] {
    const b = this.boardOf(course, 'trial'), mine = this.mine(b)
    // (Offline — no board, or one kept from before — only what can be raced without the network: the ghost kept on this
    //  device and your best. One list, so the menu, the board's card and the results name the same ghost.)
    const off = !b || !!this.staleAt(course, 'trial')
    const list: (GhostInfo | 'me')[] = off ? [] : this.entries(b).filter((e) => e.ghost && e.player !== this.me?.id).map((e) => this.info(e, course, 'trial'))
    const kept = off ? this.cachedNext(course) : null
    if (kept) list.push(kept)
    if (this.host.hasLocalGhost() && course === this.host.here().id) {
      const at = mine ? list.findIndex((g) => g !== 'me' && g.rank > mine.rank) : -1
      list.splice(at < 0 ? list.length : at, 0, 'me')
    }
    return list
  }
  /** The ghost raced on a course: the one picked if it's still on offer, else the next one up from you (or the record). */
  private chosen(course: string): GhostInfo | 'me' | null {
    const p = this.pickOf(course), list = this.ghostList(course)
    if (p === 'me' && list.includes('me')) return 'me'
    // (A pick the network has to fetch isn't offered offline: its tape isn't on this device.)
    const b = this.boardOf(course, 'trial'), off = !b || !!this.staleAt(course, 'trial')
    if (off) return this.offlineChosen(course)
    if (p && p !== 'me') { const hit = list.find((g) => g !== 'me' && g.player === p.player); if (hit) return hit; if (!list.length) return p }
    return this.nextUp(course, list)
  }
  /** Offline, the one ghost on offer: the one kept on this device while it's faster than your best — on the board kept, on
   *  this device, this run's — else your best. (It offered RACE KARMA-3 #3 with you at #1 above it in the ladder.) */
  private offlineChosen(course: string): GhostInfo | 'me' | null {
    const p = this.pickOf(course), me = this.host.hasLocalGhost() && course === this.host.here().id
    if (p === 'me' && me) return 'me'
    const lb = this.host.localBest(course), mb = this.mine(this.boards.get(this.bkey(course, 'trial', false))?.b ?? null)
    const run = this.last && this.last.course === course && this.last.sub === 'trial' ? this.last.timeMs : Infinity
    const best = Math.min(lb !== null ? lb * 1000 : Infinity, mb?.timeMs ?? Infinity, run)
    const kept = this.cachedNext(course)
    if (kept && kept.timeMs < best) return kept
    return me ? 'me' : null
  }
  /** The next ghost up from your place (the runner just ahead with one), or with no time of yours the slowest offered. */
  private nextUp(course: string, list = this.ghostList(course)): GhostInfo | 'me' | null {
    const mine = this.mine(this.boardOf(course, 'trial'))
    const gs = list.filter((g): g is GhostInfo => g !== 'me')
    if (mine) { const up = gs.filter((g) => g.rank < mine.rank); if (up.length) return up[up.length - 1] }
    return gs.length ? (mine ? gs[0] : gs[gs.length - 1]) : list.includes('me') ? 'me' : null
  }

  // ── ghost tapes: downloaded once, the next one up kept on the device for when the network isn't there ──
  private prefetch(g: GhostInfo): Promise<(O.GhostReplay & { raw?: Uint8Array }) | null> {
    const hit = this.tapes.get(g.runId)
    if (hit) return Promise.resolve(hit)
    const busy = this.tapeBusy.get(g.runId)
    if (busy) return busy
    const p = O.ghost(g.runId).then(async (t) => {
      this.tapeBusy.delete(g.runId)
      if (t) { this.tapes.set(g.runId, t); return t }
      // (Offline: the cached copy, if it's this run.)
      const c = store.get<{ g: GhostInfo; b64: string } | null>(K_GCACHE + g.course, null)
      if (c && c.g.runId === g.runId) { const d = await O.decodeReplay(b64dec(c.b64)); if (d) { this.tapes.set(g.runId, d); return d } }
      return null
    })
    this.tapeBusy.set(g.runId, p)
    return p
  }
  /** The board came: the next ghost up from you is downloaded and kept (the offline results race it). */
  private cacheNext(course: string, sub: Sub, b: O.Board): void {
    if (sub !== 'trial') return
    const mine = this.mine(b)
    const up = this.entries(b).filter((e) => e.ghost && e.player !== this.me?.id && (!mine || e.rank < mine.rank))
    const e = mine ? up[up.length - 1] : up[up.length - 1]
    if (!e) return
    const g = this.info(e, course, 'trial')
    const c = store.get<{ g: GhostInfo } | null>(K_GCACHE + course, null)
    if (c?.g.runId === g.runId) return
    void this.prefetch(g).then((t) => { if (t?.raw) store.set(K_GCACHE + course, { g, b64: b64enc(t.raw) }) })
  }
  /** Your best on a course's board for a format (s), as last fetched; null if none known. */
  onlineBest(course: string, sub: Sub): number | null { const m = this.mine(this.boards.get(this.bkey(course, sub, false))?.b ?? null); return m ? m.timeMs / 1000 : null }
  /** The menu's YOUR BEST, from the same source as the place and the ghost's gap beside it: the board's time; a better one
   *  waiting to post, marked so (nothing is computed from it); offline — or the board not read yet — this device's best,
   *  marked so. The menu said a local 1:17.250 beside YOU #4 and a gap worked out from the board's 1:21.500. */
  menuBest(course: string, sub: Sub): { t: number | null; note: string } {
    const e = this.boards.get(this.bkey(course, sub, false)), lb = this.host.localBest(course)
    if (!e?.b || e.err) {
      // (offline: the better of this device's and the board kept — each said where it's from)
      const k = this.mine(e?.b ?? null)
      return lb !== null && (!k || lb * 1000 <= k.timeMs) ? { t: lb, note: 'this device' } : k ? { t: k.timeMs / 1000, note: 'kept board' } : { t: null, note: '' }
    }
    const m = this.mine(e.b), ob = m ? m.timeMs / 1000 : null, pq = O.pendingTimes(course, sub), pb = pq.length ? Math.min(...pq) / 1000 : null
    return pb !== null && (ob === null || pb < ob) ? { t: pb, note: 'posting' } : { t: ob, note: '' }
  }
  /** That board's last fetch failed (offline, the server down): it says so rather than 'loading'. */
  private failed(course: string, sub: Sub, week = false): boolean { return !!this.boards.get(this.bkey(course, sub, week))?.err }
  /** Offline with a board kept from before: shown dimmed, read only, 'as of' when it was read (ms; 0: not stale). */
  private staleAt(course: string, sub: Sub, week = false): number { const e = this.boards.get(this.bkey(course, sub, week)); return e?.err && e.b ? e.at ?? 1 : 0 }
  private cachedNext(course: string): GhostInfo | null { return store.get<{ g: GhostInfo } | null>(K_GCACHE + course, null)?.g ?? null }

  // ───────────────────────── the menu ─────────────────────────
  /** Your place on a course + format's board as the menu shows it — YOUR PLACE and the LEADERBOARDS bar, one number: the
   *  board's; offline, the board kept from before, moved up past the times your best here beats (said so beside it) — and
   *  the best every gap on the screen is from (online the board's, offline the one the menu names). */
  private placeRef(course: string, sub: Sub): { b: O.Board | null; mine: O.BoardEntry | null; off: boolean; mb: { t: number | null; note: string }; ref: number | null; place: { rank: number; total: number; eq?: boolean; offline?: boolean } | null } {
    const b = this.boardOf(course, sub), mine = this.mine(b)
    const off = this.failed(course, sub), mb = this.menuBest(course, sub)
    const ref = mine && (!off || mb.t === null || mb.t * 1000 >= mine.timeMs) ? mine.timeMs : off && mb.t !== null ? mb.t * 1000 : null
    const tied = mine && !(ref !== null && ref < mine.timeMs) ? this.tie(b, mine) : null
    const rank = mine && ref !== null && ref < mine.timeMs ? mine.rank - this.entries(b).filter((x) => x.player !== mine.player && x.timeMs > ref && x.timeMs <= mine.timeMs).length : tied?.n ?? mine?.rank
    const place = mine && b && rank ? { rank, total: b.total, ...(tied?.eq ? { eq: true } : {}), ...(off ? { offline: true } : {}) } : null
    return { b, mine, off, mb, ref, place }
  }
  /** The LEADERBOARDS bar's course: in RACE the menu's; in HUNT and FREE ROAM the one raced last (else the menu's world's). */
  private barCourse(): HostCourse {
    const all = this.host.allCourses(), p = this.host.picked()
    if (this.host.menuMode() === 'race' && all.some((c) => c.i === p.i)) return p
    const last = store.get<string | null>(K_LAST, null)
    return all.find((c) => c.id === last) ?? all.find((c) => c.i === p.i) ?? all.find((c) => c.wid === p.wid) ?? all[0] ?? p
  }
  /** The LEADERBOARDS bar (bottom-left, every mode): the board B opens — its course; its format and record (or why there's
   *  none: loading, nobody yet, offline 'as of' the board kept, or quietly 'Boards offline'); your place there. */
  private barView(): NonNullable<MenuOnline['bar']> {
    const c = this.barCourse(), sub = this.host.sub(), { b, off, place } = this.placeRef(c.id, sub)
    const stale = this.staleAt(c.id, sub), rec = b?.top[0]
    // (HUNT and FREE ROAM: not the menu's course — which one, and where: 'SULPHUR SPRINGS' over RED MESA's menu said neither.)
    const away = this.host.menuMode() !== 'race', last = away && store.get<string | null>(K_LAST, null) === c.id
    const what = away ? `${last ? 'Last board' : esc(c.world)} · ${SUB_NAME[sub]}` : SUB_NAME[sub]
    const line = stale ? `${what} · offline · as of ${hhmm(this.offAt())}` : off ? `${what} · boards offline` : !b ? `${what} · loading` : rec ? `${what} · WR ${tn(this.host.fmt(rec.timeMs / 1000))}` : `${what} · no times yet`
    // (Ranks in plain figures, as YOUR PLACE: in the fixed digit cells #11 read '# 1 1'. Offline with nothing kept: a dash,
    //  the column kept.)
    const chip = place ? `${place.eq ? '=' : '#'}${place.rank}<small>of ${place.total}</small>` : b && !off ? 'No time yet' : off ? '—' : ''
    return { name: c.name, line, chip, off: !!stale }
  }
  /** When the boards were last read (ms): offline, the bar and the index say 'as of' the same moment. */
  private offAt(): number {
    let t = 0
    for (const e of this.boards.values()) t = Math.max(t, e.at ?? 0)
    for (const e of this.plc.values()) t = Math.max(t, e.at ?? 0)
    for (const v of Object.values(store.get<Record<string, { t: number }>>(K_BCACHE, {}))) t = Math.max(t, v?.t ?? 0)
    for (const v of Object.values(store.get<Record<string, { t: number }>>(K_PLACES, {}))) t = Math.max(t, v?.t ?? 0)
    return t
  }
  /** What the bottom bar shows (titlemenu.ts MenuOnline): your place, in TIME TRIAL the ghost, and the LEADERBOARDS bar. */
  menuView(): MenuOnline | null {
    // (Lost finishes go up from the menu too: at most every 15 s.)
    if (Date.now() - this.flushAt > 15_000) this.flush()
    const bar = this.barView()
    if (this.host.menuMode() !== 'race') return { ghost: null, place: null, bar }
    const c = this.host.picked(), sub = this.host.sub()
    const { b, mine, mb, ref, place } = this.placeRef(c.id, sub)
    setDup(this.entries(b))
    this.showToast()
    if (sub !== 'trial') return { ghost: null, place, bar }
    const g = this.chosen(c.id)
    if (!g) {
      // (Not 'Race to post a time' while the board is still on its way — a world just switched to read 'No ghost' with
      //  ghosts on its board — nor when it can't be reached, nor when it has times but kept no ghost.)
      if (!b) return { ghost: this.failed(c.id, sub) ? { name: 'No ghost', sub: 'The board is offline', off: true } : { name: '—', sub: 'Loading the board', off: true }, place, bar }
      return { ghost: b.total ? { name: 'No ghost', sub: 'None kept here yet', off: true } : null, place, bar }
    }
    // (Ranks in plain figures: in the fixed digit cells #11 read '# 1 1'.)
    // (Your best's line: its place and time — 'YOUR BEST / Your best · #52' said it twice.)
    if (g === 'me') return { ghost: { name: 'Your best', sub: mine && place && ref !== null ? `<span class="gk">${place.eq ? '=' : '#'}${place.rank}</span> · ${tn(this.host.fmt(ref / 1000))}` : 'Saved on this device' }, place, bar }
    // (A better run posting: the ghost's own time — no gap from the posted best beside a POSTING one.)
    const d = ref !== null && mb.note !== 'posting' ? (g.timeMs - ref) / 1000 : null
    // (N.NNN s faster — the seconds said, as on the board and the results.)
    const sub2 = g.rank === 1 ? (d !== null ? `Record · ${tn(Math.abs(d).toFixed(3))} s ${d < 0 ? 'faster' : 'slower'}` : `Record · ${tn(this.host.fmt(g.timeMs / 1000))}`)
      : d !== null ? `<span class="gk">#${g.rank}</span> · ${d === 0 ? 'your time, tied' : `${tn(Math.abs(d).toFixed(3))} s ${d < 0 ? 'faster' : 'slower'}`}` : `<span class="gk">#${g.rank}</span> · ${tn(this.host.fmt(g.timeMs / 1000))}`
    return { ghost: { name: g.name, sub: sub2 }, place, bar }
  }
  /** ← → on GHOST: one runner at a time (+1 a faster one). */
  ghostStep(d: number): void {
    const c = this.host.picked().id, list = this.ghostList(c)
    if (!list.length) return
    const cur = this.chosen(c)
    let i = list.findIndex((g) => (g === 'me' ? cur === 'me' : cur !== 'me' && cur !== null && g.player === cur.player))
    if (i < 0) i = list.length - 1
    const j = Math.max(0, Math.min(list.length - 1, i - d))
    if (j === i) return
    this.setPick(c, list[j])
    this.host.refresh()
  }
  /** The menu's ghost preview (main.ts flies the ghost's twin there, in its runner's ship — `ship`, the board's code; null:
   *  your own ship, your best's ghost): in the board's frame, or ahead of you while GHOST is focused; its tag's words. */
  preview(): { where: 'frame' | 'menu'; label: string; ship: string | null; rect?: [number, number, number, number] } | null {
    if (!this.host.onTitle()) return null
    if (this.menu.boardOpen) {
      // (Another world's course — or the index open, previewing a course — its picture and map fill the frame: no twin.)
      if (this.pk.open || !this.host.liveWorld(this.cur().i)) return null
      const t = this.previewTarget()
      if (!t || !t.label) return null
      if (!this.frameRect) { const f = this.els.frame.getBoundingClientRect(); this.frameRect = [f.left, f.top, f.width, f.height] }
      return { where: 'frame', label: t.label, ship: t.ship ?? null, rect: this.frameRect }
    }
    if (this.host.menuMode() !== 'race' || this.host.sub() !== 'trial' || !this.menu.ghostFocus) return null
    const g = this.chosen(this.host.picked().id)
    if (!g) return null
    return { where: 'menu', label: g === 'me' ? 'Your best' : `${nm(g.name)} <small>#${g.rank}</small>`, ship: g === 'me' ? null : g.ship }
  }
  /** The ship the menu's TIME TRIAL ghost flies (its runner's: null your own; undefined no ghost): main.ts dresses the ghost
   *  in it while you're on the menu, so GO has nothing left to load. */
  menuGhostShip(): string | null | undefined {
    if (this.host.menuMode() !== 'race' || this.host.sub() !== 'trial') return undefined
    const g = this.chosen(this.host.picked().id)
    return g === 'me' ? null : g ? g.ship : undefined
  }
  /** The board's preview: the ghost its RACE button would race — the focused runner's; you focused, the next one up from
   *  you (or your best); offline, the one kept on this device — with its tag and ship; or why there's none (null label).
   *  The frame said YOUR BEST while the button raced TUNDRA-29, and flew nothing offline with a ghost kept. */
  private previewOf(): { label: string } | null { const t = this.previewTarget(); return t && t.label ? { label: t.label } : null }
  private previewTarget(): { label: string; why?: string; ship?: string | null } | null {
    const c = this.cur(), { b, mine } = this.list(), tt = this.bd.sub === 'trial', here = c.id === this.host.here().id
    const mineL = (): { label: string; why?: string; ship?: string | null } => (this.host.hasLocalGhost() && here ? { label: 'Your best', ship: null } : { label: '', why: 'No ghost of yours on this device' })
    const ofG = (g: GhostInfo | 'me' | null) => (g === 'me' ? mineL() : g ? { label: `${nm(g.name)} <small>#${g.rank}</small>`, ship: g.ship } : { label: '', why: 'No ghost kept on this device' })
    if (this.bd.tab === 'yours') return mineL()
    if (!b || this.staleAt(c.id, this.bd.sub, this.bd.week)) return tt ? ofG(this.chosen(c.id)) : null
    const e = this.focused()
    if (!e) return null
    if (e === 'me') return mineL()
    if (mine && e.player === mine.player && tt) { const nx = this.nextAbove(b, e); return nx ? { label: `${nm(nx.display)} <small>#${nx.rank}</small>`, ship: nx.ship } : mineL() }
    if (!tt) return { label: '', why: 'Ghosts race in TIME TRIAL' }
    return e.ghost ? { label: `${nm(e.display)} <small>#${e.rank}</small>`, ship: e.ship } : { label: '', why: 'No ghost kept for this run' }
  }
  /** G has a ghost to race: the one the preview shows. */
  private canRace(): boolean { return !!this.previewOf() }
  /** Where the preview ghost is on screen (CSS px; null: hidden). */
  previewTag(at: [number, number] | null, label = ''): void {
    if (!at && this.els.tag.style.display !== 'block' && this.els.ptag.style.display !== 'block') return
    const s = this.scale(), board = this.menu.boardOpen
    const t = board ? this.els.tag : this.els.ptag, o = board ? this.els.ptag : this.els.tag
    o.style.display = 'none'
    if (!at) { t.style.display = 'none'; return }
    // (In the frame: the tag kept under the GHOST PREVIEW caption — its foot 88 px below the frame's top, the caption's
    //  34 px, a gap, the chip and its pointer — on a short frame it sat on the caption.)
    if (board && this.frameRect) at = [at[0], Math.max(at[1], this.frameRect[1] + 88 * s)]
    const chip = t.querySelector('.chip')!
    if (chip.innerHTML !== label) chip.innerHTML = label
    t.style.display = 'block'
    t.style.transform = `translate(${(at[0] / s).toFixed(1)}px, ${(at[1] / s).toFixed(1)}px) translate(-50%, -100%)`
  }
  private scale(): number { return parseFloat(getComputedStyle(document.getElementById('title')!).getPropertyValue('--ks')) || 1 }

  /** A one-line toast on the menu for each new unlock, told once. */
  private showToast(): void {
    const q = store.get<string[]>(K_TOAST, [])
    // (Not under the open board: B from the results opens it at once, and the toast ran out unseen behind it.)
    if (!q.length || this.toastT || !this.host.onTitle() || this.menu.boardOpen) return
    const [t, ...rest] = q
    store.set(K_TOAST, rest)
    this.els.toast.innerHTML = t
    this.els.toast.classList.add('on')
    this.toastT = window.setTimeout(() => { this.els.toast.classList.remove('on'); this.toastT = window.setTimeout(() => { this.toastT = 0; this.showToast() }, 600) }, 4200)
  }

  // ───────────────────────── the board ─────────────────────────
  open(): void {
    // (On the LEADERBOARDS bar's course: the menu's in RACE, the one raced last in HUNT and FREE ROAM.)
    const c = this.barCourse(), sub = this.host.sub()
    this.bd.i = c.i; this.bd.sub = sub; this.bd.week = false; this.bd.foc = ''; this.bd.kb = false
    this.pk.open = false; this.pk.q = ''; this.fresh = true
    // (Opened from TIME TRIAL: NEAR YOU when you have a place, the ghost you're on focused.)
    const b = this.boardOf(c.id, sub)
    this.bd.tab = this.mine(b) ? 'near' : 'top'
    this.nearWhenReady = !b
    if (sub === 'trial') { const g = this.chosen(c.id); this.bd.foc = g && g !== 'me' ? g.player : '' }
    this.layout()
    this.render()
  }
  close(): void { this.previewTag(null); this.pk.open = false; this.pk.q = ''; this.renderPick() }
  /** The board's course: any course of any world (the index browses them all). */
  private cur(): HostCourse { return this.host.allCourses().find((c) => c.i === this.bd.i) ?? this.host.picked() }
  /** The board's size: the 1600 × 900 menu's px (main.ts's --kwl, --khl, the menu's --m). */
  private layout(): void {
    const tk = this.menu.el, cs = getComputedStyle(tk), title = getComputedStyle(document.getElementById('title')!)
    const m = parseFloat(cs.getPropertyValue('--m')) || 48, hl = parseFloat(title.getPropertyValue('--khl')) || 900
    const narrow = tk.classList.contains('narrow'), bTop = 160, bBot = hl - 16, bLW = narrow ? 372 : 404
    // (The card as tall as its fullest content — name, time, gaps, SHIP, SET, NEXT UP, RACE — the preview above it taller:
    //  a fixed 300 px preview left ~200 px of nothing under SET.)
    const c = this.cur(), lt = this.bd.tab !== 'yours' ? this.list() : null
    // (The index open: its preview card's rows — record, place, best, runners — need the tall card.)
    const short = !this.pk.open && (this.bd.tab === 'yours' || (!!lt && (!lt.b || !lt.rows.length || !!this.staleAt(c.id, this.bd.sub, this.bd.week))))
    // (WHERE YOU LOSE TIME, wherever this board can show it — you have splits on it — the card that much taller, the same
    //  for every runner you step to: the frame never jumps as the focus moves.)
    // (The short card — offline, what this device holds — needs a little more: its rows end lower.)
    const bFB = (short ? bBot - 16 - 236 : bBot - 16 - 336) - (this.secView() ? SEC_H + (short ? 50 : 0) : 0)
    for (const [k, v] of Object.entries({ bTop, bBot, bLW, bFB, m })) tk.style.setProperty('--' + k, `${v}px`)
    // (The rows the table holds: 13 at 1600 × 900; at 1280 × 720 the 13th hung half under the keys line — there, rows a
    //  little shorter and as many as fit. Header 92, tabs 48, keys 46, column heads 32.)
    this.cap = Math.max(6, Math.floor((bBot - bTop - 92 - 48 - 46 - 32 - 2) / (narrow ? 34 : 38)))
    this.frameRect = null
  }
  /** Rows the board's table holds at this size. */
  private cap = 13
  /** The card's WHERE YOU LOSE TIME (null: not on this board — the card keeps its height): your best's splits on this board
   *  against the run the card is about — the focused runner's; you focused, the next one up (the next ghost in TIME TRIAL);
   *  offline, the ghost kept on this device, while the best the card names is the kept board's. d: per sector, yours minus
   *  theirs (ms) — null, with why, when that run has none; vs: the header's right side. Every number is the board's: the
   *  sectors add up to the gap between the two board times. */
  private secView(): { d: number[] | null; vs: string; why: string } | null {
    if (this.pk.open || this.bd.tab === 'yours') return null
    const c = this.cur(), sub = this.bd.sub, { b, mine } = this.list(), ms = O.parseSplits(mine?.splits)
    if (!b || !mine || !ms) return null
    if (this.staleAt(c.id, sub, this.bd.week)) {
      if (sub !== 'trial' || this.bd.week || this.menuBest(c.id, sub).note !== 'kept board') return null
      const g = this.chosen(c.id)
      if (!g || g === 'me') return null
      return { d: O.sectorDeltas(ms, mine.timeMs, O.parseSplits(g.splits), g.timeMs), vs: `<i class="yb">Your best </i>vs <span class="vsn">${nm(g.name)}</span>`, why: `No sector times for ${nm(g.name)}` }
    }
    const f = this.focused()
    if (!f || f === 'me') return null
    if (f.player === mine.player) {
      const nx = sub === 'trial' ? this.nextAbove(b, f) : this.entries(b).filter((x) => x.rank < f.rank && x.player !== f.player).pop() ?? null
      if (!nx) return { d: null, vs: 'Your best', why: f.rank === 1 ? 'You hold the record · nobody ahead to compare' : 'Nobody ahead with a ghost to compare' }
      return { d: O.sectorDeltas(ms, mine.timeMs, O.parseSplits(nx.splits), nx.timeMs), vs: `<i class="yb">Your best </i>vs <span class="vsn">${nm(nx.display)}</span>`, why: `No sector times for ${nm(nx.display)}` }
    }
    return { d: O.sectorDeltas(ms, mine.timeMs, O.parseSplits(f.splits), f.timeMs), vs: `<i class="yb">Your best </i>vs <span class="vsn">${nm(f.display)}</span>`, why: 'No sector times for this run' }
  }
  /** The sectors block's HTML (secView): titled by what it shows — where you lose time, or where you gain it when every
   *  sector is a gain (over all-blue bars it said 'lose') — with the baseline named (YOUR BEST VS …: the results compare
   *  this run), bars on one sensible scale (to the largest sector, at least SEC_SCALE: a 0.6 s card drew 0.6 s as long as
   *  another drew 5 s) and the TOTAL they add up to — the gap to that runner, signed as every gap is: you minus them. */
  private secHtml(v: { d: number[] | null; vs: string; why: string }): string {
    const d = v.d
    const title = !d ? 'Sectors' : d.some((x) => x > 0) ? 'Where you lose time' : d.some((x) => x < 0) ? 'Where you gain time' : 'Sectors'
    const head = `<div class="ob-ylab"><span>${title}</span><span>${v.vs}</span></div>`
    if (!d) return `<div class="gc-sec">${head}<div class="none">${v.why}</div></div>`
    const mx = Math.max(SEC_SCALE, ...d.map(Math.abs)), tot = d.reduce((acc, x) => acc + x, 0), cls = (x: number) => (x > 0 ? 'lose' : x < 0 ? 'gain' : '')
    return `<div class="gc-sec">${head}<div class="secs" style="--n:${d.length}">${d.map((x, k) =>
      `<span class="${cls(x)}"><span class="ba">${x ? `<i style="height:${Math.max(2, Math.round((Math.abs(x) / mx) * SEC_BAR))}px"></i>` : ''}</span><small>${tn(x ? gapS(x / 1000) : '0.000')}</small><em>S${k + 1}</em></span>`).join('')}</div>` +
      `<div class="sec-tot"><span>Total</span><b class="${cls(tot)}"><em>${tn(tot ? gapS(tot / 1000) : '0.000')}</em><small>${tot > 0 ? 'behind' : tot < 0 ? 'ahead' : 'tied'}</small></b></div></div>`
  }
  private list(): { b: O.Board | null; rows: O.BoardEntry[]; mine: O.BoardEntry | null } {
    // (THIS WEEK is TOP's and NEAR YOU's: YOURS is all your runs.)
    const c = this.cur(), b = this.boardOf(c.id, this.bd.sub, this.bd.week && this.bd.tab !== 'yours'), mine = this.mine(b)
    const all = this.entries(b)
    // (Offline, the 'board as of' line above the table takes a row's room: one row fewer — the keys line cut your own row
    //  in half under it.)
    const cap = this.cap - (b && this.bd.tab !== 'yours' && this.staleAt(c.id, this.bd.sub, this.bd.week) ? 1 : 0)
    let rows: O.BoardEntry[]
    if (this.bd.tab === 'near' && mine) {
      // (A full table round you, from the unbroken run of places you're in: near the top it showed you and six below, half
      //  the table empty.)
      const k = Math.max(0, all.findIndex((e) => e.player === mine.player))
      let a = k, z = k
      while (a > 0 && all[a].rank - all[a - 1].rank <= 1) a--
      while (z < all.length - 1 && all[z + 1].rank - all[z].rank <= 1) z++
      const n = cap, s = Math.max(a, Math.min(k - (n >> 1), z - n + 1))
      rows = all.slice(s, Math.min(z + 1, s + n))
    }
    // (TOP: as many as the table holds — or, you further down, two fewer, the gap's line and you.)
    else { const top = b?.top ?? [], n = cap; rows = mine && !top.slice(0, n).some((e) => e.player === mine.player) ? [...top.slice(0, n - 2), mine] : top.slice(0, n) }
    return { b, rows, mine }
  }
  /** The entry the card shows: the focused row, or on YOURS you. */
  private focused(): O.BoardEntry | 'me' | null {
    const { b, rows, mine } = this.list()
    if (this.bd.tab === 'yours') return mine ?? (this.host.hasLocalGhost() ? 'me' : null)
    // (Offline, a board kept from before is read only: no runner to pick.)
    if (b && this.staleAt(this.cur().id, this.bd.sub, this.bd.week)) return null
    return rows.find((e) => e.player === this.bd.foc) ?? rows[0] ?? null
  }
  render(): void {
    const c = this.cur(), sub = this.bd.sub, tt = sub === 'trial', E = this.els
    let { b, rows, mine } = this.list()
    setDup(this.entries(b))
    if (this.nearWhenReady && b) { this.nearWhenReady = false; if (mine && this.bd.tab === 'top') { this.bd.tab = 'near'; ({ b, rows, mine } = this.list()) } }
    if (this.bd.tab === 'near' && !mine) this.bd.tab = 'top'
    this.layout()
    const total = b?.total ?? 0
    const pct = mine && total ? Math.max(1, Math.round((this.tie(b, mine).n / total) * 100)) : 0
    const rec = b?.top[0]
    // (THIS WEEK: the week's best and your place in it, said so — they read as the record and your all-time place.)
    const wk = this.bd.week && this.bd.tab !== 'yours'
    // (The all-time board too, to know whether the week's first holds the record — its WR chip.)
    if (wk) this.boardOf(c.id, sub, false)
    const stale = this.bd.tab === 'yours' ? 0 : this.staleAt(c.id, sub, wk)
    E.hd.innerHTML = `<span class="map"><svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet">${this.host.mapSvg(c.i)}</svg></span>` +
      // (Offline: said so, and no 'NO TIMES YET' for a board that wasn't read — it said 'loading' for good.)
      // (The course is a button: the index of every course of every world drops from it — S or / too.)
      `<button class="ttl${c.wid !== this.host.picked().wid ? ' ow' : ''}" data-pick="1" aria-haspopup="listbox" aria-expanded="${this.pk.open}" aria-label="${esc(c.name)}: all courses"><b><em>${esc(c.name)}</em><svg viewBox="0 0 12 7" aria-hidden="true"><path d="M1 1l5 5 5-5"/></svg></b><span><i class="wn">${esc(c.world)} · </i><i class="km">${tn(c.km)} km · </i>${stale ? 'board offline' : b ? (total ? `${tn(total)} runner${total === 1 ? '' : 's'}` : 'no runners yet') : this.failed(c.id, sub, wk) ? 'board offline' : 'loading'}</span></button>` +
      `<span class="pager"><button class="k-arr l" data-cs="-1" aria-label="Previous course">${ARRL}</button><button class="k-arr r" data-cs="1" aria-label="Next course">${ARRR}</button></span>` +
      `<span class="cells2"><span><span>${wk ? "Week's best" : 'Record'}</span>${rec ? `<b><em>${tn(this.host.fmt(rec.timeMs / 1000))}</em><small>${nm(rec.display)}</small></b>` : `<b><small>${b ? 'No times yet' : '—'}</small></b>`}</span>` +
      // (Top n % only in the board's top half: last of 121 read 'TOP 100%'.)
      `<span><span>${wk ? 'This week' : 'Your place'}</span>${mine ? `<b><em>${this.rkS(b, mine)}</em><small>${pct <= 50 ? `top ${pct}%` : `of ${total}`}</small></b>` : `<b><small>${b ? 'No time yet' : '—'}</small></b>`}</span></span>` +
      `<span class="fsw k-scale">${SUBS.map((s) => `<button class="k-opt${s === sub ? ' on' : ''}" data-fm="${s}">${SUB_NAME[s]}</button>`).join('')}</span>`
    // (SULPHUR SPRINGS ran out of the title's room: smaller first, then the ellipsis.)
    this.fitNames(E.hd)
    E.tabs.querySelectorAll<HTMLElement>('.k-opt').forEach((o) => { o.classList.toggle('on', o.dataset.tab === this.bd.tab); o.style.display = o.dataset.tab === 'near' && !mine ? 'none' : '' })
    E.filt.querySelectorAll<HTMLElement>('.k-opt').forEach((o) => o.classList.toggle('on', (o.dataset.week === '1') === this.bd.week))
    // (Offline with no board: nothing to filter by week, and no record or place to show as '—'.)
    const noB = !b && this.failed(c.id, sub, wk)
    E.filt.style.visibility = this.bd.tab === 'yours' || noB ? 'hidden' : ''
    E.hd.querySelector<HTMLElement>('.cells2')!.style.visibility = noB ? 'hidden' : ''
    let h = ''
    if (this.bd.tab === 'yours') h = this.yoursHtml(c, sub, mine, b)
    // (Offline with no board kept, or nobody on it: not one sentence in an empty panel — a line on the list's grid, then what
    //  helps: the medal times, against your best here; offline, 'your times post' only when some are waiting to.)
    else if (!b) {
      const n = O.pending(c.id, sub)
      h = this.failed(c.id, sub, wk) ? noteH(`Board offline · it comes back by itself when the connection does${n ? ` · your ${n === 1 ? 'saved time posts' : `${n} saved times post`} then` : ''}`) + this.targetsH(c, true) : blockH('Loading the board…', '')
    }
    else if (!rows.length) h = noteH(this.bd.week ? 'No times this week · W shows all time' : 'No times yet · be the first: the time you set is the record') + this.targetsH(c, false)
    else {
      // (NEAR YOU opens on the ghost the menu races, else the nearest runner above you who kept one — it opened on the row
      //  above you with no ghost, an empty card and no RACE, while the menu raced NOVA-63 — else the row above you.)
      // (Just opened, in TIME TRIAL: on the ghost to race — the menu's, else the nearest runner above you with one; when NEAR
      //  YOU doesn't reach it, TOP, which does. It landed on a runner with no ghost and no RACE.)
      const me0 = mine
      if (this.fresh && sub === 'trial' && me0 && !stale) {
        this.fresh = false
        const all = this.entries(b), ch = c.i === this.host.picked().i ? this.chosen(c.id) : null
        const g = (ch && ch !== 'me' ? all.find((e) => e.player === ch.player && e.ghost) : undefined) ?? all.filter((e) => e.rank < me0.rank && e.ghost).pop()
        if (g && !rows.some((e) => e.player === g.player) && (b?.top ?? []).slice(0, this.cap).some((e) => e.player === g.player)) { this.bd.tab = 'top'; ({ b, rows, mine } = this.list()) }
        if (g && rows.some((e) => e.player === g.player)) this.bd.foc = g.player
        E.tabs.querySelectorAll<HTMLElement>('.k-opt').forEach((o) => o.classList.toggle('on', o.dataset.tab === this.bd.tab))
      } else if (b && rows.length) this.fresh = false
      if (!rows.some((e) => e.player === this.bd.foc)) {
        const mn = mine, k = mn ? rows.findIndex((e) => e.player === mn.player) : -1
        let f: O.BoardEntry | undefined
        if (this.bd.tab === 'near' && k >= 0) {
          if (sub === 'trial') {
            const ch = c.i === this.host.picked().i ? this.chosen(c.id) : null
            if (ch && ch !== 'me') f = rows.find((e) => e.player === ch.player && e.ghost)
            f ??= rows.slice(0, k).reverse().find((e) => e.ghost)
          }
          f ??= rows[Math.max(0, k - 1)]
        }
        this.bd.foc = (f ?? rows[0]).player
      }
      const [gold, silver, bronze] = this.host.medalTimes(c.id)
      h = (stale ? noteH(`Offline · the board as of ${hhmm(stale)}, read only${O.pending(c.id, sub) ? ' · your saved time posts when you’re back' : ''}`) : '') + '<div class="bcols"><span>#</span><span>Runner</span><span>Ship</span><span>Time</span><span>Your gap</span><span>Set</span></div>'
      let prev = 0
      for (const e of rows) {
        if (prev && e.rank > prev + 1) h += `<div class="bsep"><span>${tn(e.rank - prev - 1)} more</span></div>`
        prev = e.rank
        const isMe = !!mine && e.player === mine.player, foc = !stale && e.player === this.bd.foc
        const sp = O.parseShip(e.ship), t = e.timeMs / 1000, md = tt ? (t <= gold ? 3 : t <= silver ? 2 : t <= bronze ? 1 : 0) : 0
        // (WR only on the record itself — THIS WEEK's first may not hold it; and YOU beside it when it's yours.)
        const fl = (e.rank === 1 && (!wk || this.isRecord(c.id, sub, e)) ? '<span class="ob-flag wr">WR</span>' : '') + (isMe ? '<span class="ob-flag you">You</span>' : '')
        const tail = foc && tt && !isMe ? (e.ghost ? `<span class="gbtn">${K('G')}Race</span>` : '<span class="ng">No ghost</span>') : `<span class="dt">${day(e.at)}</span>`
        // (A time equal to its neighbour's: the same place, marked '=' — the server orders a tie by who set it first.)
        // (Ties read from the whole board known, not the rows shown: your row under 'N more' said 18 beside a header's =17.)
        const tt0 = this.tie(b, e)
        h += `<button class="brow2${isMe ? ' me' : ''}${foc ? ' foc' : ''}${stale ? ' stale' : ''}${tt && e.ghost ? '' : ' ng'}" data-p="${esc(e.player)}"${stale ? ' disabled' : ''}><span class="rk">${tt0.eq ? `=${tn(tt0.n)}` : tn(e.rank)}</span><span class="nm"><b>${nm(e.display)}</b>${fl}</span>` +
          `<span class="shp">${this.swatch(sp)}${esc(sp.model)}</span><span class="tm">${md ? this.host.medalSvg(md, 13) : ''}<em>${tn(this.host.fmt(t))}</em></span>` +
          `<span class="g1">${isMe || !mine ? '—' : tn(gapS((mine.timeMs - e.timeMs) / 1000))}</span>${tail}</button>`
      }
    }
    E.body.innerHTML = h
    // (No runner to preview — an empty board: the frame is just the world, without its GHOST PREVIEW caption; a runner who
    //  kept no ghost: the frame says so, no twin flying in it.)
    const pt = this.previewTarget()
    E.frame.classList.toggle('noghost', !pt?.label)
    // (Another world's course: not this world behind a frame — its picture, its track map, and where racing it takes you.)
    const other = !this.host.liveWorld(c.i)
    E.frame.classList.toggle('other', other)
    if (other) {
      const ow = E.frame.querySelector<HTMLElement>('.ow')!, k = `${c.i}|${this.bd.sub}`
      if (ow.dataset.k !== k) {
        ow.dataset.k = k
        ow.querySelector<HTMLElement>('.pic')!.style.backgroundImage = `url(./worlds/${c.wid}.jpg)`
        ow.querySelector('svg')!.innerHTML = this.host.mapSvg(c.i)
        ow.querySelector('.ocap')!.innerHTML = `<b>${esc(c.world)}</b> · Course map`
        ow.querySelector('.onote')!.textContent = `Racing it takes you to ${c.world}`
      }
    }
    const nog = E.frame.querySelector<HTMLElement>('.nog')!, nt = pt && !pt.label ? pt.why ?? '' : ''
    if (nog.textContent !== nt) nog.textContent = nt
    this.fitNames(E.body)
    this.renderCard(c, sub, mine, b)
    // (Another world's frame says where racing it takes you — only with something to race: a RACE button, or GP / DUEL's Enter.)
    if (other) E.frame.querySelector<HTMLElement>('.onote')!.style.visibility = !tt || E.card.querySelector('.gc-go') ? '' : 'hidden'
    E.foot.innerHTML = this.bd.tab === 'yours'
      ? `${tt && c.id === this.host.here().id && this.host.hasLocalGhost() ? `<span>${K('G')}Race your best</span>` : ''}<span><span class="ks">${K(AR.l)}${K(AR.r)}</span>Tabs</span><span><span class="ks">${K('Q')}${K('E')}</span>Course</span><span>${K('S')}All courses</span><span>${K('F')}Format</span><span class="rt">${K('Esc')}Back</span>`
      // (An empty board: no runner to step to, no ghost to race — Enter races the course.)
      : `${rows.length && !stale ? `<span><span class="ks">${K(AR.u)}${K(AR.d)}</span>Runner</span>` : ''}<span><span class="ks">${K(AR.l)}${K(AR.r)}</span>Tabs</span>${tt && this.canRace() ? `<span>${K('G')}Race the ghost</span>` : (!b || !rows.length || stale) && !this.bd.week ? `<span>${K('Enter')}Race</span>` : ''}${noB ? '' : `<span>${K('W')}${this.bd.week ? 'All time' : 'This week'}</span>`}<span><span class="ks">${K('Q')}${K('E')}</span>Course</span><span>${K('S')}All courses</span><span>${K('F')}Format</span><span class="rt">${K('Esc')}Back</span>`
    this.renderPick()
  }

  // ───────────────────────── the course index ─────────────────────────
  // The board header's course, dropped open: every course of every world, world by world, each with its record and your
  // place in the board's format — the boards at a glance. Typing filters by course or world; ↑ ↓ and Enter pick; ← → jump
  // a world; Tab the format; Esc clears, then closes. Picking shows that course's board here at once (no world loads).
  /** The index's data for a format: GET /v1/places, fetched while the index is open (at most every 30 s), kept on this
   *  device for when the network isn't there. */
  private placesOf(sub: Sub): { p: O.Places | null; t: number; err: boolean; at: number } {
    let e = this.plc.get(sub)
    if (!e) { const c = store.get<Record<string, { t: number; p: O.Places }>>(K_PLACES, {})[sub]; e = { t: 0, p: c?.p ?? null, busy: false, at: c?.t }; this.plc.set(sub, e) }
    // (Another player's — this browser's identity changed: not shown as yours.)
    const who = this.me?.id ?? null
    if (e.p?.player && e.p.player !== who) { e.p = null; e.t = 0 }
    if (e.p && !e.p.player && who) e.t = 0
    if (!e.busy && Date.now() - e.t > PLACES_TTL && this.host.awake()) {
      const en = e
      en.busy = true
      void O.places(sub).then((p) => {
        en.busy = false; en.t = Date.now(); en.err = !p
        if (p) { en.p = p; en.at = en.t; const all = store.get<Record<string, { t: number; p: O.Places }>>(K_PLACES, {}); all[sub] = { t: en.t, p }; store.set(K_PLACES, all) }
        if (this.menu.boardOpen && this.pk.open) this.render()
      })
    }
    return { p: e.p, t: e.t, err: !!e.err, at: e.at ?? 0 }
  }
  /** A course's line in the index: its runners, record, your place and time — from its board as read this session when that
   *  is newer than the index (the row and the board then say the same), else from the index. known: there is data. */
  private rowOf(c: HostCourse, sub: Sub, P: O.Places | null, pt: number, off = false): { total: number; rec: { t: number; name: string; you: boolean } | null; me: { rank: number | null; ahead?: number; t: number; dev?: boolean } | null; known: boolean } {
    const be = this.boards.get(this.bkey(c.id, sub, false)), you = (id: string) => !!this.me && id === this.me.id
    if (be?.b && !be.err && be.t > pt) {
      const b = be.b, m = this.mine(b), r0 = b.top[0]
      return { total: b.total, rec: r0 ? { t: r0.timeMs, name: r0.display, you: you(r0.player) } : null, me: m ? { rank: m.rank, t: m.timeMs } : null, known: true }
    }
    // (Offline with nothing kept: your best on this device — the boards unread, not your times lost.)
    if (!P) { const lb = off ? this.host.localBest(c.id) : null; return { total: 0, rec: null, me: lb !== null ? { rank: null, t: lb * 1000, dev: true } : null, known: false } }
    const bd = P.boards.find((x) => x.course === c.id), pl = P.places?.find((x) => x.course === c.id), r0 = bd?.record
    return { total: bd?.total ?? 0, rec: r0 ? { t: r0.timeMs, name: r0.display, you: you(r0.player) } : null, me: pl ? { rank: pl.rank, ahead: pl.ahead, t: pl.timeMs } : null, known: true }
  }
  /** The courses the query leaves, world by world (a course's name, with or without its THE, or its world's). */
  private pickRows(): HostCourse[] {
    const all = this.host.allCourses(), q = norm(this.pk.q)
    if (!q) return all
    return all.filter((c) => norm(c.name).includes(q) || norm(c.name.replace(/^THE\s+/i, '')).startsWith(q) || norm(c.world).includes(q))
  }
  /** The board's own course in the unfiltered index (where the selection starts). */
  private pickHome(): number { return Math.max(0, this.host.allCourses().findIndex((c) => c.i === this.bd.i)) }
  private pickOpen(): void {
    this.pk = { open: true, q: '', sel: this.pickHome(), cur: 0 }
    this.render()
    // (The board's course in view, its world's heading above it, a third of the way down.)
    const L = this.els.pkList, on = L.querySelector<HTMLElement>('.pk-row.on')
    if (on) { const g = on.previousElementSibling?.classList.contains('pk-grp') ? (on.previousElementSibling as HTMLElement) : on; L.scrollTop = Math.max(0, g.offsetTop - L.clientHeight / 4) }
    this.pickSb()
  }
  private pickClose(): void { this.pk.open = false; this.pk.q = ''; this.render() }
  /** A course picked from the index: its board, here — the tab NEAR YOU when you're on it (YOURS stays YOURS). */
  private pickChoose(c: HostCourse): void {
    this.pk.open = false; this.pk.q = ''
    if (c.i !== this.bd.i) {
      this.bd.i = c.i; this.bd.foc = ''; this.bd.week = false; this.fresh = true
      if (this.bd.tab !== 'yours') { const b = this.boardOf(c.id, this.bd.sub); this.bd.tab = this.mine(b) ? 'near' : 'top'; this.nearWhenReady = !b }
    }
    this.render()
  }
  /** ← → in the index: the first course of the world before or after the selected one's (worlds with a match only). */
  private pickWorld(d: number): void {
    const rows = this.pickRows()
    if (!rows.length) return
    const ws = [...new Set(rows.map((c) => c.wid))], at = ws.indexOf(rows[this.pk.sel]?.wid ?? ws[0])
    this.pickWorldTo(ws[(at + ws.length + d) % ws.length])
  }
  private pickWorldTo(wid: string): void {
    const rows = this.pickRows(), k = rows.findIndex((c) => c.wid === wid)
    if (k < 0) return
    this.pk.sel = k
    this.pickSelect()
    // (The world's heading at the top of the list.)
    const L = this.els.pkList, on = L.querySelectorAll<HTMLElement>('.pk-row')[k], g = on?.previousElementSibling as HTMLElement | null
    if (on) L.scrollTop = Math.max(0, (g?.classList.contains('pk-grp') ? g : on).offsetTop)
    this.pickSb()
  }
  /** The selection moved: classes only (a row rebuilt under the pointer would eat its click), the chips follow it. */
  private pickSelect(): void {
    const rows = this.pickRows()
    this.els.pkList.querySelectorAll<HTMLElement>('.pk-row').forEach((r, k) => { r.classList.toggle('on', k === this.pk.sel); r.setAttribute('aria-selected', String(k === this.pk.sel)) })
    const w = rows[this.pk.sel]?.wid
    this.els.pkW.querySelectorAll<HTMLElement>('.k-opt').forEach((o) => o.classList.toggle('on', o.dataset.pw === w))
    this.pickPreview()
  }
  /** The selected row kept in view (its world's heading too when it's that world's first). */
  private pickScroll(): void {
    const L = this.els.pkList, on = L.querySelector<HTMLElement>('.pk-row.on')
    if (on) {
      const g = on.previousElementSibling as HTMLElement | null, top = (g?.classList.contains('pk-grp') ? g : on).offsetTop, bot = on.offsetTop + on.offsetHeight
      if (top < L.scrollTop) L.scrollTop = top
      else if (bot > L.scrollTop + L.clientHeight) L.scrollTop = bot - L.clientHeight
    }
    this.pickSb()
  }
  /** The list's slim scroll mark (the list has no scroll bar of its own). */
  private pickSb(): void {
    const L = this.els.pkList, sb = this.els.pkSb, over = L.scrollHeight > L.clientHeight + 1
    sb.style.display = over && this.pk.open ? 'block' : 'none'
    L.classList.toggle('more', over && L.scrollTop + L.clientHeight < L.scrollHeight - 2)
    if (!over) return
    const h = Math.max(28, (L.clientHeight * L.clientHeight) / L.scrollHeight), y = L.offsetTop + (L.clientHeight - h) * (L.scrollTop / (L.scrollHeight - L.clientHeight))
    sb.style.height = `${h.toFixed(1)}px`; sb.style.transform = `translateY(${y.toFixed(1)}px)`
  }
  private renderPick(): void {
    const E = this.els, open = this.pk.open && this.menu.boardOpen
    E.panel.classList.toggle('picking', open)
    if (!open) { E.pkSb.style.display = 'none'; return }
    const sub = this.bd.sub, all = this.host.allCourses(), rows = this.pickRows(), q = this.pk.q
    const { p: P, t: pt0, err, at } = this.placesOf(sub), pt = pt0 || at
    this.pk.sel = Math.max(0, Math.min(rows.length - 1, this.pk.sel))
    // the search line: the query (a caret, a placeholder while empty), how many courses, in which format — or offline
    const note = err ? (P ? `<span class="pk-n off">Offline · as of ${hhmm(this.offAt() || at)}</span>` : '<span class="pk-n">Boards offline</span>')
      : `<span class="pk-n"><b>${q ? `${rows.length} of ${all.length}` : all.length}</b> courses · ${SUB_NAME[sub]}</span>`
    const sch = `<span class="pk-fld"><svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.8" cy="6.8" r="4.8"/><path d="M10.4 10.4l4 4"/></svg><span class="pk-q">${esc(q.slice(0, this.pk.cur))}<i class="car"></i>${esc(q.slice(this.pk.cur))}${q ? '' : '<span class="ph">Type a course or a world</span>'}</span></span>${note}`
    if (E.pkSch.innerHTML !== sch) E.pkSch.innerHTML = sch
    // the worlds: a chip each, the selected course's lit, those with no match dimmed
    const ws: HostCourse[] = []
    for (const c of all) if (!ws.some((w) => w.wid === c.wid)) ws.push(c)
    const selW = rows[this.pk.sel]?.wid
    const wh = ws.map((w) => `<button class="k-opt${w.wid === selW ? ' on' : ''}${rows.some((c) => c.wid === w.wid) ? '' : ' none'}" data-pw="${esc(w.wid)}">${esc(w.world)}</button>`).join('')
    if (E.pkW.innerHTML !== wh) E.pkW.innerHTML = wh
    // the list
    let h = ''
    if (!rows.length) h = `<div class="pk-empty"><b>No course or world called “${esc(q)}”</b><span>Backspace to change it · Esc to clear it</span></div>`
    else {
      let w = ''
      rows.forEach((c, k) => {
        if (c.wid !== w) {
          w = c.wid
          const inW = all.filter((x) => x.wid === w), on = P ? inW.filter((x) => this.rowOf(x, sub, P, pt).me).length : 0, shown = rows.filter((x) => x.wid === w).length
          h += `<div class="pk-grp"><i class="th" style="background-image:url(./worlds/${esc(w)}.jpg)"></i>${esc(c.world)}<span>${q ? `${shown} of ${inW.length}` : inW.length} course${inW.length === 1 ? '' : 's'}${P && !q ? ` · you're on ${on ? `${on} board${on === 1 ? '' : 's'}` : 'no boards yet'}` : ''}</span></div>`
        }
        const d = this.rowOf(c, sub, P, pt, err), on = k === this.pk.sel
        // (Nobody on it yet: a dash — 'NO TIMES YET' down most of a world read as clutter; the record yours: YOU beside it.)
        const rec = d.rec ? `<span class="rt">${tn(this.host.fmt(d.rec.t / 1000))}</span><span class="rh">${nm(d.rec.name)}${d.rec.you ? '<span class="ob-flag you">You</span>' : ''}</span>` : `<span class="rt">${d.known || err ? '<span class="dash">—</span>' : '<span class="wait">…</span>'}</span><span class="rh"></span>`
        const pl = d.me?.dev ? '<span class="pl no">—</span>' : d.me ? `<span class="pl">#${d.me.rank ?? `${(d.me.ahead ?? 0) + 1}+`}<small>of ${d.total}</small></span>` : `<span class="pl no">${d.known && d.total ? 'No time yet' : ''}</span>`
        h += `<button class="pk-row${on ? ' on' : ''}${d.known && !d.total ? ' empty' : ''}" data-pi="${c.i}" role="option" aria-selected="${on}"><span class="nm"><b>${esc(c.name)}</b>${c.i === this.bd.i ? '<span class="ob-flag">Viewing</span>' : ''}</span>${rec}${pl}<span class="bt">${d.me ? tn(this.host.fmt(d.me.t / 1000)) : ''}</span></button>`
      })
    }
    if (E.pkList.innerHTML !== h) E.pkList.innerHTML = h
    // (Nothing matching: no Course / World / Open to offer.)
    const fh = rows.length ? `<span class="ty">Type to search</span><span><span class="ks">${K(AR.u)}${K(AR.d)}</span>Course</span><span><span class="ks">${K(AR.l)}${K(AR.r)}</span>${q ? 'Cursor' : 'World'}</span><span>${K('Tab')}Format</span><span>${K('Enter')}Open</span><span class="rt">${K('Esc')}${q ? 'Clear' : 'Close'}</span>`
      : `<span class="ty">Type to search · Backspace to change it</span><span class="rt">${K('Esc')}Clear</span>`
    if (E.pkFoot.innerHTML !== fh) E.pkFoot.innerHTML = fh
    this.pickScroll()
    this.pickPreview()
  }
  /** While the index is open, the left column previews the highlighted course: its world's picture and track map in the
   *  frame; its record, your place, your best on the card (the board behind it — and its runner — out of the way). */
  private pickPreview(): void {
    const E = this.els, rows = this.pickRows(), c = rows[this.pk.sel] ?? this.cur(), sub = this.bd.sub, box = E.card.firstElementChild as HTMLElement
    E.hd.querySelector('.cells2')?.classList.toggle('pv', c.i !== this.bd.i)
    const { p: P, t, err, at } = this.placesOf(sub), d = this.rowOf(c, sub, P, t || at, err)
    E.frame.classList.add('other'); E.frame.classList.remove('noghost')
    const ow = E.frame.querySelector<HTMLElement>('.ow')!, k = `${c.i}|pick`
    if (ow.dataset.k !== k) {
      ow.dataset.k = k
      ow.querySelector<HTMLElement>('.pic')!.style.backgroundImage = `url(./worlds/${c.wid}.jpg)`
      ow.querySelector('svg')!.innerHTML = this.host.mapSvg(c.i)
      ow.querySelector('.ocap')!.innerHTML = `<b>${esc(c.world)}</b> · Course map`
    }
    ow.querySelector<HTMLElement>('.onote')!.style.visibility = 'hidden'
    const row = (l: string, v: string) => `<div class="gc-row"><span>${l}</span><span class="v"><em>${v}</em></span></div>`
    const place = d.me?.dev ? '—' : d.me ? `#${d.me.rank ?? `${(d.me.ahead ?? 0) + 1}+`} <small>of ${d.total}</small>` : d.known && d.total ? 'No time yet' : '—'
    const h = `<div class="ob-ylab"><span>${esc(c.world)}${c.i === this.bd.i ? ' · viewing' : ''}</span><span>${SUB_NAME[sub]}</span></div><div class="pk-cn">${esc(c.name)}</div><div class="gc-rows">` +
      row('Record', d.rec ? `${tn(this.host.fmt(d.rec.t / 1000))}<small class="h">${nm(d.rec.name)}</small>` : d.known ? 'No times yet' : '—') +
      row('Your place', place) +
      row('Your best', d.me ? `${tn(this.host.fmt(d.me.t / 1000))}${d.me.dev ? ' <small>this device</small>' : err ? ' <small>kept board</small>' : ''}` : '—') +
      row('Runners', d.known ? tn(d.total) : '—') +
      `</div>${rows.length ? `<div class="gc-note">${K('Enter')}Open its board</div>` : ''}`
    if (box.innerHTML !== h) box.innerHTML = h
  }
  /** A key while the index is open: letters and digits type, the rest move (true: taken — every key is). */
  private pickKey(k: string, shift: boolean, e?: KeyboardEvent): boolean {
    const rows = this.pickRows(), n = rows.length
    if (k === 'Escape') { if (this.pk.q) { this.pk.q = ''; this.pk.cur = 0; this.pk.sel = this.pickHome(); this.render() } else this.pickClose(); return true }
    if (k === 'ArrowUp' || k === 'ArrowDown') { if (n) { this.pk.sel = (this.pk.sel + n + (k === 'ArrowUp' ? -1 : 1)) % n; this.pickSelect(); this.pickScroll() } return true }
    // (With text typed ← → move the caret through it, as in any field; with none they step through the worlds.)
    if ((k === 'ArrowLeft' || k === 'ArrowRight') && this.pk.q) { this.pk.cur = Math.max(0, Math.min(this.pk.q.length, this.pk.cur + (k === 'ArrowLeft' ? -1 : 1))); this.renderPick(); return true }
    if (k === 'ArrowLeft' || k === 'ArrowRight') { this.pickWorld(k === 'ArrowLeft' ? -1 : 1); return true }
    if (k === 'Home' || k === 'End') { this.pk.cur = k === 'Home' ? 0 : this.pk.q.length; this.renderPick(); return true }
    if (k === 'Delete') { if (this.pk.cur < this.pk.q.length) { this.pk.q = this.pk.q.slice(0, this.pk.cur) + this.pk.q.slice(this.pk.cur + 1); this.pk.sel = this.pk.q ? 0 : this.pickHome(); this.render() } return true }
    if (k === 'Tab') { this.bd.sub = SUBS[(SUBS.indexOf(this.bd.sub) + (shift ? 2 : 1)) % 3]; this.render(); return true }
    if (k === 'Enter' || k === 'NumpadEnter') { const c = rows[this.pk.sel]; if (c) this.pickChoose(c); return true }
    if (k === 'Backspace') { if (this.pk.cur > 0) { this.pk.q = this.pk.q.slice(0, this.pk.cur - 1) + this.pk.q.slice(this.pk.cur); this.pk.cur--; this.pk.sel = this.pk.q ? 0 : this.pickHome(); this.render() } return true }
    const ch = e?.key ?? ''
    if (e && [...ch].length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && /^[\p{L}\p{N} '.\-]$/u.test(ch) && !(ch === ' ' && !this.pk.q) && this.pk.q.length < 20) {
      this.pk.q = this.pk.q.slice(0, this.pk.cur) + ch + this.pk.q.slice(this.pk.cur); this.pk.cur++; this.pk.sel = 0; this.render()
    }
    return true
  }
  /** The medal times on the list's grid — gold, silver, bronze — against your best on this device: for a board with nobody
   *  on it, and offline with none kept. */
  private targetsH(c: HostCourse, offline: boolean): string {
    // (Your best on this device only offline, where the board is unknown: online it is any format's, and beside an empty
    //  DUEL board's NO TIME YET it said a time you don't have there.)
    const [gold, silver, bronze] = this.host.medalTimes(c.id), lb = offline ? this.host.localBest(c.id) : null
    const row = (md: number, name: string, t: number) => `<div class="brow2 info"><span class="rk">${this.host.medalSvg(md, 13)}</span><span class="nm"><b>${name}</b></span><span class="shp"></span>` +
      `<span class="tm"><em>${tn(this.host.fmt(t))}</em></span><span class="g1">${lb === null ? '' : lb <= t ? 'Beaten' : tn(gapS(lb - t))}</span><span class="dt"></span></div>`
    return `<div class="bcols"><span></span><span>${offline ? 'Medal times' : 'Medal times · the targets'}</span><span></span><span>Time</span><span>${lb === null ? '' : 'Your gap'}</span><span></span></div>` +
      row(3, 'Gold', gold) + row(2, 'Silver', silver) + row(1, 'Bronze', bronze) +
      (lb !== null ? `<div class="brow2 info mine"><span class="rk"></span><span class="nm"><b>Your best</b><span class="ob-flag">This device</span></span><span class="shp"></span><span class="tm"><em>${tn(this.host.fmt(lb))}</em></span><span class="g1">—</span><span class="dt"></span></div>` : '') +
      (this.bd.week ? '' : `<div class="bfirst">${offline ? 'Race it now: your time stays on this device' : 'Be the first'} · <span class="lk">${K('Enter')}Race ${esc(c.name)}</span></div>`)
  }
  /** This entry is the course's all-time record (the all-time board as last fetched). */
  private isRecord(course: string, sub: Sub, e: O.BoardEntry): boolean { const t = this.boards.get(this.bkey(course, sub, false))?.b?.top[0]; return !!t && t.runId === e.runId }
  private swatch(sp: { body: number; trim: number }): string {
    const P = this.host.palette
    if (sp.body < 0 || sp.trim < 0) return '<span class="ob-sw"><i style="background:rgba(244,239,232,.2)"></i><i style="background:rgba(244,239,232,.2)"></i></span>'
    return `<span class="ob-sw"><i style="background:${hexS(P.body[sp.body % P.body.length])}"></i><i style="background:${hexS(P.trim[sp.trim % P.trim.length])}"></i></span>`
  }
  private renderCard(c: HostCourse, sub: Sub, mine: O.BoardEntry | null, b: O.Board | null): void {
    const tt = sub === 'trial', box = this.els.card.firstElementChild as HTMLElement
    const here = c.id === this.host.here().id
    if (this.bd.tab === 'yours') {
      const st = store.get<Record<string, { beaten: number; flown: number }>>(K_STATS, {})[`${c.id}|${sub}`] ?? { beaten: 0, flown: 0 }
      const nx = mine ? this.entries(b).filter((e) => e.rank < mine.rank && e.ghost).pop() : null
      box.innerHTML = `<div class="ob-ylab"><span>You on this course</span><span>${SUB_NAME[sub]}</span></div>` +
        `<div class="ob-ystat"><div><small>Ghosts beaten</small><b><em>${tn(st.beaten)}</em></b></div><div><small>Time flown</small><b><em>${tn(Math.round(st.flown / 60))}</em><small>min</small></b></div></div>` +
        `<div class="gc-row" style="border-bottom:0"><span>Next up</span><span class="v">${nx ? `<span class="gt2">${nm(nx.display)}</span><em><span class="gk">#${nx.rank}</span> · ${secs((mine!.timeMs - nx.timeMs) / 1000)} faster</em>` : `<em>${mine ? (mine.rank === 1 ? 'Nobody: you hold the record' : 'Nobody ahead with a ghost') : b ? 'No time yet' : '—'}</em>`}</span></div>` +
        (tt && here && this.host.hasLocalGhost() ? `<button class="gc-go" data-go="me"><span>Race your best</span>${K('G')}</button>` : '')
      return
    }
    const f = this.focused()
    if (!f || f === 'me') {
      // (No board to read — offline, loading, or a kept one, read only — or nobody on it: what this device holds, in the
      //  card's own rows and heading (as YOURS'), ending after them: the ghost offline is the one the menu and the results
      //  name, and an empty board's YOUR BEST is a time on it, or one waiting to post — never the any-format best that
      //  contradicted 'No time yet' above it.)
      const stale = !!b && !!this.staleAt(c.id, sub, this.bd.week), off = !b || stale, empty = !!b && !this.list().rows.length
      if (!off && !empty) { box.innerHTML = '<div class="gc-gaps">Pick a runner on the board.</div>'; return }
      // (waiting to post: the queued run's own time for this format — not this device's any-format best)
      const lb = this.host.localBest(c.id), pq = O.pendingTimes(c.id, sub), g = tt && off ? this.chosen(c.id) : null
      // (offline: the better of this device's best and the board kept, as the menu's YOUR BEST says it)
      const mb = this.menuBest(c.id, sub)
      const bestV = off ? (mb.t !== null ? `${tn(this.host.fmt(mb.t))} <small>${esc(mb.note)}</small>` : lb !== null ? `${tn(this.host.fmt(lb))} <small>this device</small>` : 'No time yet') : pq.length ? `${tn(this.host.fmt(Math.min(...pq) / 1000))} <small>posting</small>` : 'No time yet'
      const ghostV = g === 'me' ? 'Your best <small>this device</small>' : g ? `<span class="gt2">${nm(g.name)}</span> <span class="gk">#${g.rank}</span> · ${tn(this.host.fmt(g.timeMs / 1000))}` : 'None'
      const go = this.bd.week && !off ? '' : g ? `<button class="gc-go" data-go="cached"><span>Race ${g === 'me' ? 'your best' : nm(g.name)}</span>${K('G')}</button>` : `<button class="gc-go" data-go="race"><span>Race ${esc(c.name)}</span>${K('Enter')}</button>`
      // (Offline: the sectors against the ghost kept here, from the board kept — only when both are on this device.)
      const sv = off ? this.secView() : null
      box.innerHTML = `<div class="ob-ylab"><span>${off ? 'On this device' : 'You on this course'}</span><span>${SUB_NAME[sub]}</span></div>` +
        `<div class="gc-rows tight"><div class="gc-row"><span>Your best</span><span class="v"><em>${bestV}</em></span></div>${tt && off ? `<div class="gc-row"><span>Ghost</span><span class="v"><em>${ghostV}</em></span></div>` : ''}</div>${sv ? this.secHtml(sv) : ''}${go}`
      this.fitNames(box)
      return
    }
    const isMe = !!mine && f.player === mine.player, t = f.timeMs / 1000, rec = b?.top[0]
    const [gold, silver, bronze] = this.host.medalTimes(c.id), md = tt ? (t <= gold ? 3 : t <= silver ? 2 : t <= bronze ? 1 : 0) : 0
    const onRec = rec ? (f.timeMs - rec.timeMs) / 1000 : 0
    // (THIS WEEK's first is the week's best, not the record; and with you holding it, '+x on the record' only said the
    //  'x s slower than you' before it again.)
    const wk = this.bd.week, R1 = wk ? "This week's best" : 'The record', r1 = wk ? "this week's best" : 'the record'
    const vsYou = !mine ? '' : f.timeMs === mine.timeMs ? '<b>Tied</b> with you' : `<b>${secs(Math.abs(t - mine.timeMs / 1000))} ${f.timeMs < mine.timeMs ? 'faster' : 'slower'}</b> than you`
    const gaps = !mine ? (f.rank === 1 ? `${R1} · no time of yours here yet` : `<b>+${secs(onRec)}</b> on ${r1} · no time of yours yet`)
      : isMe ? (f.rank === 1 ? `Your best · ${r1}` : `Your best · <b>+${secs(onRec)}</b> on ${r1}`)
      : f.rank === 1 ? `${R1} · ${vsYou}`
      : mine.rank === 1 ? vsYou
      : `${vsYou} · <b>+${secs(onRec)}</b> on ${r1}`
    const sp = O.parseShip(f.ship)
    // (You focused: the next ghost up from you and RACE it — not ~200 px of nothing under SET; a runner without a ghost: the
    //  note right under its rows, not pinned to the card's foot.)
    const nx = isMe && tt ? this.nextAbove(b, f) : null
    // (You focused, with the sectors against the next ghost up below — its name, gap and RACE there: no NEXT UP row too.)
    const sv0 = this.secView()
    const next = isMe && tt && !sv0?.d ? `<div class="gc-row"><span>Next up</span><span class="v">${nx ? `<span class="gt2">${nm(nx.display)}</span><em><span class="gk">#${nx.rank}</span> · ${secs((f.timeMs - nx.timeMs) / 1000)} faster</em>` : `<em>${f.rank === 1 ? 'Nobody: you hold the record' : 'Nobody ahead with a ghost'}</em>`}</span></div>` : ''
    // (Yours, with a better run waiting to post: its time, marked so — every number above stays the board's.)
    const pq = isMe ? O.pendingTimes(c.id, sub).filter((x) => x < f.timeMs) : []
    const posting = pq.length ? ` · <b>${tn(this.host.fmt(Math.min(...pq) / 1000))}</b> posting` : ''
    // (the big time is then the one posted: 'Your best' beside a better one posting read as two bests)
    const gapsH = posting ? `Posted${f.rank === 1 ? ` · ${r1}` : ` · <b>+${secs(onRec)}</b> on ${r1}`}${posting}` : gaps
    const go = !tt ? ''
      : !isMe ? (f.ghost ? `<button class="gc-go" data-go="${esc(f.player)}"><span>Race ${nm(f.display)}</span>${K('G')}</button>` : '')
      : nx ? `<button class="gc-go" data-go="${esc(nx.player)}"><span>Race ${nm(nx.display)}</span>${K('G')}</button>`
      : here && this.host.hasLocalGhost() ? `<button class="gc-go" data-go="me"><span>Race your best</span>${K('G')}</button>` : ''
    const gh = tt && f.ghost, sv = sv0
    box.innerHTML = `<div class="gc-name"><b class="${isMe ? 'mine' : gh ? '' : 'ng'}">${nm(f.display)}</b>${isMe ? '<span class="ob-flag you">You</span>' : ''}<span class="rk">${isMe || !gh ? this.rkS(b, f) : `<span class="gk">${this.rkS(b, f)}</span>`} of ${b?.total ?? 0}</span></div>` +
      `<div class="gc-time">${md ? this.host.medalSvg(md, 18) : ''}<em>${tn(this.host.fmt(t))}</em></div><div class="gc-gaps">${gapsH}</div>` +
      // (With the sectors below, the day it was set rides on the SHIP row: the room went to taller bars and their TOTAL.)
      `<div class="gc-rows"><div class="gc-row"><span>Ship</span><span class="v">${this.swatch(sp)}<em>${esc(sp.model.charAt(0) + sp.model.slice(1).toLowerCase())}</em>${sv ? `<small class="set">set ${day(f.at)}${this.bd.week ? ' · this week' : ''}</small>` : ''}</span></div>` +
      (sv ? '' : `<div class="gc-row"><span>Set</span><span class="v"><em>${day(f.at)}${this.bd.week ? ' · this week' : ''}</em></span></div>`) + `${next}</div>` + (sv ? this.secHtml(sv) : '') + go
    this.fitNames(box)
  }
  /** The runner just ahead of an entry with a ghost (the next one to race), from the board as known. */
  private nextAbove(b: O.Board | null, e: O.BoardEntry): O.BoardEntry | null { return this.entries(b).filter((x) => x.rank < e.rank && x.ghost && x.player !== e.player).pop() ?? null }
  /** One rule for a name too long for its place: smaller first, down to a floor, then the ellipsis. */
  private fitNames(root: HTMLElement): void {
    for (const [sel, max, min] of [['.gc-name b', 20, 15], ['.gc-go > span:first-child', 18, 14], ['.gt2', 14, 12], ['.brow2 .nm b', 15, 12], ['.ttl b em', 24, 15], ['.cells2 > span:first-child b small', 13, 10.5], ['.secs small', 13, 10]] as [string, number, number][]) {
      for (const el of root.querySelectorAll<HTMLElement>(sel)) { el.style.fontSize = ''; let fs = max; while (el.scrollWidth > el.clientWidth && fs > min) { fs -= 0.5; el.style.fontSize = fs + 'px' } }
    }
  }
  private yoursHtml(c: HostCourse, sub: Sub, mine: O.BoardEntry | null, b: O.Board | null): string {
    const h = this.histOf()
    const runs = (h?.runs ?? []).filter((r) => r.course === c.id && r.sub === sub).sort((a, z) => a.created - z.created)
    const [gold, silver, bronze] = this.host.medalTimes(c.id)
    let chart = ''
    if (runs.length) {
      // (By run, not by date: three runs in an evening sat on one spot of a month-wide axis. The axis names the first, the
      //  middle and the last run — the time of day when they share a date.)
      const W = 1036, n = runs.length
      // (The next ghost's line only when it is ahead of your best here: off the scale it lay on your own line.)
      const nx0 = mine ? this.entries(b).filter((e) => e.rank < mine.rank && e.ghost).pop() : null
      const nx = nx0 && nx0.timeMs < Math.min(...runs.map((r) => r.timeMs)) ? nx0 : null
      // (The scale is your runs and the next ghost: gold far off it — 60 s under one run — is pinned to the edge with an
      //  arrow, not a line that squashed the ghost's onto your best.)
      const core = [...runs.map((r) => r.timeMs), ...(nx ? [nx.timeMs] : [])], gms = gold * 1000
      let lo = Math.min(...core) - 600, hi = Math.max(...core) + 600
      if (hi - lo < 4000) { const m = (hi + lo) / 2; lo = m - 2000; hi = m + 2000 }
      const span = hi - lo, goldOn = sub === 'trial' && gms >= lo - span && gms <= hi + span
      if (goldOn) { lo = Math.min(lo, gms - 600); hi = Math.max(hi, gms + 600) }
      const X = (i: number) => 8 + (n > 1 ? i / (n - 1) : 0) * (W - 130), Y = (ms: number) => 8 + ((hi - ms) / (hi - lo)) * 112
      const T = (x: number, y: number, s: string, col: string, a = 'start', w = 600) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${col}" font-size="12" font-weight="${w}" letter-spacing="1" text-anchor="${a}">${esc(s)}</text>`
      let best = Infinity
      const pbs: [number, number][] = []
      runs.forEach((r, i) => { if (r.timeMs < best) { best = r.timeMs; pbs.push([i, r.timeMs]) } })
      let path = `M${X(pbs[0][0]).toFixed(1)} ${Y(pbs[0][1]).toFixed(1)}`
      for (let i = 1; i < pbs.length; i++) path += ` H${X(pbs[i][0]).toFixed(1)} V${Y(pbs[i][1]).toFixed(1)}`
      // (one run: its line across, not a lone dot)
      path += ` H${(n > 1 ? X(n - 1) : W - 122).toFixed(1)}`
      const lines: string[] = []
      if (sub === 'trial' && !goldOn) lines.push(T(W - 114, gms < lo ? 124 : 18, `GOLD ${this.host.fmt(gold)} ${gms < lo ? '↓' : '↑'}`, '#ffc061'))
      if (goldOn) { const gy = Y(gms); lines.push(`<line x1="0" x2="${W - 120}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" stroke="rgba(255,192,97,.6)" stroke-dasharray="4 4"/>`, T(W - 114, Math.min(136, Math.max(18, gy + 4)), `GOLD ${this.host.fmt(gold)}`, '#ffc061')) }
      if (nx) { const ny = Y(nx.timeMs); lines.push(`<line x1="0" x2="${W - 120}" y1="${ny.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="rgba(143,216,255,.6)" stroke-dasharray="2 4"/>`, T(W - 114, Math.min(136, Math.max(18, ny + 4)), `${short(bare(nx.display), 9)} #${nx.rank}`, '#8fd8ff')) }
      const e = pbs[pbs.length - 1]
      const sameDay = (i: number, j: number) => day(runs[i].created) === day(runs[j].created)
      const lab = (i: number, other: number[]) => (other.some((j) => j !== i && sameDay(i, j)) ? (other.every((j) => sameDay(i, j)) ? hhmm(runs[i].created) : `${day(runs[i].created)} ${hhmm(runs[i].created)}`) : day(runs[i].created)).toUpperCase()
      const ticks = n === 1 ? [0] : n === 2 ? [0, 1] : [0, (n - 1) >> 1, n - 1]
      chart = `<svg class="ychart2" viewBox="0 0 ${W} 140" aria-label="Your best, run by run">` + lines.join('') +
        runs.map((r, i) => `<rect x="${(X(i) - 2).toFixed(1)}" y="${(Y(r.timeMs) - 2).toFixed(1)}" width="4" height="4" fill="rgba(244,239,232,.3)"/>`).join('') +
        `<path d="${path}" fill="none" stroke="#ff6a1a" stroke-width="2"/>` +
        pbs.map(([i, t]) => `<rect x="${(X(i) - 3).toFixed(1)}" y="${(Y(t) - 3).toFixed(1)}" width="6" height="6" fill="#0d0c15" stroke="#ff6a1a" stroke-width="1.5"/>`).join('') +
        // (under the point when it sits at the top: above, it ran into the heading)
        (n > 1 ? T(X(n - 1) - 8, Y(e[1]) < 26 ? Y(e[1]) + 18 : Y(e[1]) - 10, this.host.fmt(e[1] / 1000), '#f4efe8', 'end') : T(X(0) + 10, Y(e[1]) < 26 ? Y(e[1]) + 18 : Y(e[1]) - 10, this.host.fmt(e[1] / 1000), '#f4efe8')) +
        ticks.map((i, k) => T(X(i), 139, lab(i, ticks), 'rgba(244,239,232,.5)', k === 0 ? 'start' : k === ticks.length - 1 ? 'end' : 'middle')).join('') +
        // (The first run's label above its line: on it, a long first stretch ran straight through the words.)
        (pbs.length > 1 ? T(X(pbs[0][0]) + 10, Y(pbs[0][1]) < 24 ? Y(pbs[0][1]) + 16 : Y(pbs[0][1]) - 7, `${this.host.fmt(pbs[0][1] / 1000)} · first run`, 'rgba(244,239,232,.6)', 'start', 500) : '') + '</svg>'
    } else chart = `<div class="bempty" style="padding:24px 0 8px">${this.me ? (h ? 'No time yet. Race it to start your history here.' : this.hist.err ? 'Your runs show here when the board is back online.' : 'Loading your runs…') : 'No time yet. Race it to start your history here.'}</div>`
    const bestT = runs.length ? Math.min(...runs.map((r) => r.timeMs)) : 0
    const latest = [...runs].reverse().slice(0, 6)
    let bestThen = Infinity
    const thenBest = new Set<number>()
    for (const r of runs) if (r.timeMs < bestThen) { bestThen = r.timeMs; thenBest.add(r.id) }
    const ach = store.get<Record<string, number>>(K_ACH, {})
    const fresh = new Set(store.get<string[]>(K_ACHSENT + '-new', []))
    const got = ACH.filter(([k]) => ach[`${c.id}.${k}`]).length
    const need = (k: string) => k === 'bronze' ? `Beat ${this.host.fmt(bronze)}` : k === 'silver' ? `Beat ${this.host.fmt(silver)}` : k === 'gold' ? `Beat ${this.host.fmt(gold)}` : k === 'ghost' ? 'Beat a ghost' : k === 'top10' ? 'Top tenth of the board' : 'Finish once'
    const first = runs.length ? runs[0].created : 0
    return `<div class="yrs2"><div class="ob-ylab"><span>Best over time${runs.length > 1 ? '<span class="lg"><i></i>Other runs</span>' : ''}</span><span>${runs.length ? `${tn(runs.length)} run${runs.length === 1 ? '' : 's'} since ${day(first)}${runs.length > 1 && runs[0].timeMs > bestT ? ` · −${secs((runs[0].timeMs - bestT) / 1000)}` : ''}` : ''}</span></div>${chart}` +
      `<div class="ycols"><div><div class="ob-ylab" style="margin-bottom:6px"><span>Your runs</span><span>latest first</span></div>` +
      (latest.length ? `<div class="hcap"><span>Date</span><span>Time</span><span>Vs best</span><span></span></div>` : `<div class="hrow"><span class="dd" style="grid-column:1/-1">${!h && this.me ? '—' : 'No time yet'}</span></div>`) +
      latest.map((r) => `<div class="hrow"><span class="dd">${day(r.created)}</span><span class="t">${tn(this.host.fmt(r.timeMs / 1000))}</span><span class="dd">${r.timeMs === bestT ? '—' : '+' + tn(((r.timeMs - bestT) / 1000).toFixed(3))}</span>` +
        `<span class="f">${r.timeMs === bestT ? '<span class="ob-flag you">Best</span>' : thenBest.has(r.id) ? '<span class="ob-flag">Best then</span>' : ''}</span></div>`).join('') +
      `</div><div><div class="ob-ylab" style="margin-bottom:6px"><span>Achievements here</span><span>${tn(got)} of ${tn(ACH.length)}</span></div>` +
      ACH.map(([k, name, icon]) => { const at = ach[`${c.id}.${k}`]; return `<div class="arow${at ? '' : ' lock'}"><span class="ach${at ? '' : ' lock'}${fresh.has(`${c.id}.${k}`) ? ' new' : ''}"><svg viewBox="0 0 20 20">${icon}</svg></span><b>${name}</b><span class="ad">${at ? day(at) : need(k)}</span></div>` }).join('') +
      '</div></div></div>'
  }

  /** A key while the board is open (titlemenu.ts routes them): true if taken, 'close' to close. */
  key(k: string, shift: boolean, e?: KeyboardEvent): boolean | 'close' {
    if (this.pk.open) return this.pickKey(k, shift, e)
    const tabs: Tab[] = this.mine(this.list().b) ? ['top', 'near', 'yours'] : ['top', 'yours']
    if (k === 'Escape' || k === 'KeyB') return 'close'
    if (k === 'KeyS' || k === 'Slash') { this.pickOpen(); return true }
    if (k === 'ArrowUp' || k === 'ArrowDown') {
      if (this.bd.tab === 'yours') return true
      const { rows } = this.list(), at = rows.findIndex((e) => e.player === this.bd.foc)
      const n = rows[Math.max(0, Math.min(rows.length - 1, at + (k === 'ArrowUp' ? -1 : 1)))]
      if (n) this.focus(n)
      return true
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight' || k === 'Tab') { this.nearWhenReady = false; const d = k === 'ArrowLeft' || (k === 'Tab' && shift) ? -1 : 1; this.bd.tab = tabs[(tabs.indexOf(this.bd.tab) + tabs.length + d) % tabs.length]; this.render(); return true }
    if (k === 'KeyW' && this.bd.tab !== 'yours') { this.bd.week = !this.bd.week; this.render(); return true }
    if (k === 'KeyQ' || k === 'KeyE') { this.flip(k === 'KeyQ' ? -1 : 1); return true }
    if (k === 'KeyF') { this.bd.sub = SUBS[(SUBS.indexOf(this.bd.sub) + 1) % 3]; this.render(); return true }
    if (k === 'KeyG' || k === 'Enter' || k === 'NumpadEnter') { this.go(k !== 'KeyG'); return true }
    return true
  }
  /** Q / E: the previous or next course — on through the worlds, in the index's order. */
  private flip(d: number): void {
    this.nearWhenReady = false
    const cs = this.host.allCourses()
    if (!cs.length) return
    const at = Math.max(0, cs.findIndex((c) => c.i === this.bd.i))
    this.bd.i = cs[(at + cs.length + d) % cs.length].i
    this.bd.foc = ''
    this.render()
  }
  /** A row focused: the card shows it; in TIME TRIAL on this course a runner with a ghost becomes the ghost you race. */
  private focus(e: O.BoardEntry): void {
    this.bd.foc = e.player
    const c = this.cur()
    if (this.bd.sub === 'trial' && e.ghost && e.player !== this.me?.id && c.i === this.host.picked().i && this.host.sub() === 'trial') { this.setPick(c.id, this.info(e, c.id, 'trial')); this.host.refresh() }
    this.render()
  }
  /** G (or Enter): race the focused ghost — TIME TRIAL. Enter elsewhere: the race, as START. */
  private go(enter: boolean, who?: string): void {
    const c = this.cur(), tt = this.bd.sub === 'trial'
    if (!tt) { if (enter || who === 'race') { this.menu.toggleBoard(false); this.host.raceOn(c.i, this.bd.sub) } return }
    const { b: lb, rows: lr, mine } = this.list()
    const race = (g: GhostInfo | 'me' | null) => { this.setPick(c.id, g); this.menu.toggleBoard(false); this.host.raceOn(c.i, 'trial') }
    // (An empty board's Enter — or its card's RACE — did nothing: it races the course, no ghost to chase yet. Offline — no
    //  board, or one kept from before — the ghost the menu names too, or the course.)
    if ((!lb || this.staleAt(c.id, 'trial', this.bd.week)) && (enter || who === 'race' || who === 'cached' || !who)) { const g = this.chosen(c.id); if (who === 'race' || (!g && enter)) race(null); else if (g) race(g); return }
    if ((enter || who === 'race') && !lr.length && !this.bd.week) { race(null); return }
    let g: GhostInfo | 'me' | null = null
    const f = who === 'me' || this.bd.tab === 'yours' ? 'me' : who ? this.entries(lb).find((e) => e.player === who) ?? null : this.focused()
    // (You focused: G races the next ghost up from you — your best only when nobody ahead kept one.)
    if (f === 'me' || (f && mine && f.player === mine.player)) {
      const nx = f !== 'me' && who !== 'me' ? this.nextAbove(lb, f) : null
      g = nx ? this.info(nx, c.id, 'trial') : this.host.hasLocalGhost() && c.id === this.host.here().id ? 'me' : null
    } else if (f && f.ghost) g = this.info(f, c.id, 'trial')
    if (g) race(g)
  }
  private wire(): void {
    const E = this.els
    E.panel.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement, b = t.closest<HTMLElement>('button')
      if (!b) return
      if (b.dataset.pick) { if (this.pk.open) this.pickClose(); else this.pickOpen(); return }
      if (b.dataset.pi) { const c = this.host.allCourses().find((x) => x.i === +b.dataset.pi!); if (c) this.pickChoose(c); return }
      if (b.dataset.pw) { this.pickWorldTo(b.dataset.pw); return }
      if (b.dataset.cs) { this.flip(+b.dataset.cs); return }
      if (b.dataset.fm) { this.bd.sub = b.dataset.fm as Sub; this.render(); return }
      if (b.dataset.tab) { this.bd.tab = b.dataset.tab as Tab; this.render(); return }
      if (b.dataset.week) { this.bd.week = b.dataset.week === '1'; this.render(); return }
      if (b.dataset.p) {
        if (t.closest('.gbtn') && b.dataset.p === this.bd.foc) { this.go(false, b.dataset.p); return }
        const e = this.list().rows.find((x) => x.player === b.dataset.p)
        if (e) this.focus(e)
      }
    })
    E.panel.addEventListener('pointerover', (ev) => {
      // (The index: the row under the pointer is the selection — classes only.)
      const pr = (ev.target as HTMLElement).closest<HTMLElement>('.pk-row')
      if (pr && this.pk.open && !this.root.classList.contains('kb')) { const k = [...E.pkList.querySelectorAll('.pk-row')].indexOf(pr); if (k >= 0 && k !== this.pk.sel) { this.pk.sel = k; this.pickSelect() } return }
      const r = (ev.target as HTMLElement).closest<HTMLElement>('.brow2')
      if (!r || r.dataset.p === this.bd.foc || this.root.classList.contains('kb')) return
      const e = this.list().rows.find((x) => x.player === r.dataset.p)
      if (e) this.focus(e)
    })
    // (The card steps back while the index is open: a click there closes the index, it races nothing.)
    E.card.addEventListener('click', (ev) => { if (this.pk.open) { this.pickClose(); return } const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-go]'); if (b) this.go(false, b.dataset.go) })
    E.pkList.addEventListener('scroll', () => this.pickSb(), { passive: true })
  }

  // ───────────────────────── the race ─────────────────────────
  /** Before a race from the menu (START, Enter, a world booted to race): in TIME TRIAL the ghost picked is fetched and run
   *  through the sim first, then the race starts against it. */
  beforeRace(go: () => void): void {
    const c = this.host.here()
    if (this.host.sub() !== 'trial' || this.host.menuMode() !== 'race') { this.host.setGhost(null); go(); return }
    // (Raced from the board on another world's course, this world booted for it hasn't read that board yet: the ghost picked
    //  there is raced — its run id is all the download needs.)
    const p = this.pickOf(c.id), known = !!this.boards.get(this.bkey(c.id, 'trial', false))?.b
    const g = (!known && p && p !== 'me' ? p : null) ?? this.chosen(c.id) ?? this.cachedNext(c.id)
    if (!g || g === 'me') { this.host.setGhost(null); go(); return }
    // (START pressed again while its ghost downloads: one race, not two.)
    if (this.starting) return
    this.starting = true
    void this.prefetch(g).then((tape) => {
      this.starting = false
      const baked = tape ? this.host.bake(tape) : null
      this.host.setGhost(baked ? { info: g, baked } : null)
      go()
    })
  }
  /** startRace (not a replay): a run token for the board, the player made first if this browser has none. */
  raceStart(id: number, course: string, sub: Sub, ship: string, ghost: { info: GhostInfo; baked: Baked } | null): void {
    const prev = this.mine(this.boards.get(this.bkey(course, sub, false))?.b ?? null)
    const run = { id, course, sub, ticket: null as Promise<O.RunTicket | null> | null, ghost: sub === 'trial' ? ghost?.info ?? null : null, gates: sub === 'trial' ? ghost?.baked.gates ?? null : null, ghostTime: ghost?.baked.time ?? null, prevRank: prev?.rank ?? null, prevMs: prev?.timeMs ?? null, created: false, meMs: null as number | null }
    // (TIME TRIAL against your own best: its time, for the headline — not 1ST PLACE of a field of one)
    if (sub === 'trial' && !ghost && this.host.ghostOn()) { const lb = this.host.localBest(course); run.meMs = lb !== null ? Math.round(lb * 1000) : null }
    this.run = run
    this.splitShown = -1; this.splitFit = false
    this.split.classList.remove('on')
    this.edge.classList.remove('on')
    run.ticket = (async () => {
      if (!O.storedPlayer()) {
        const p = await O.createPlayer(O.makeName())
        if (!p) return null
        this.me = { id: p.id, display: p.display }; run.created = true
      }
      // (A token fetched in the countdown: a moment lost to the network is retried before GO.)
      let t = await O.startRun(course, sub, ship)
      if (!t && O.lastError()?.code !== 'rate_limited') { await new Promise((r) => setTimeout(r, 1200)); if (this.run === run) t = await O.startRun(course, sub, ship) }
      this.me = O.storedPlayer()
      return t
    })()
  }
  /** The line crossed (not a replay): the finish posted with the run's tape and its gate splits (ms at each gate, the start
   *  line to the finish: main.ts gateRec) — or kept for later — and what it unlocked. */
  raceFinished(id: number, timeS: number, tape: Float32Array, info: O.ReplayInfo & { md: number; assist: number; rivals: string; engine: string }, splits: number[] | null = null): void {
    const run = this.run
    if (!run || run.id !== id) return
    const timeMs = Math.round(timeS * 1000), course = run.course, sub = run.sub
    // (The LEADERBOARDS bar shows this course in HUNT and FREE ROAM: the one raced — finished — last.)
    store.set(K_LAST, course)
    const outcome = (async (): Promise<O.Submitted> => {
      const ticket = run.ticket ? await run.ticket : null
      if (!ticket) return { refused: O.lastError()?.code ?? 'offline' }
      return O.submitRun(ticket, timeMs, { ...info, steps: tape }, { rivals: info.rivals, assist: info.assist, engine: info.engine, v: 'web', course, sub }, splits)
    })()
    // (The ghost as it was raced — its baked gates, the in-race split's — for the results' sectors against it.)
    const ghostSplits = run.ghost ? gatesMs(run.gates) : null
    const last = { id, course, sub, timeMs, ghost: run.ghost, outcome, done: null as O.Submitted | null, created: run.created, prevRank: run.prevRank, prevMs: run.prevMs, md: info.md, meMs: run.meMs,
      splits, ghostSplits, ghostMs: run.ghostTime !== null ? Math.round(run.ghostTime * 1000) : null }
    this.last = last
    // the local record: time flown, ghosts beaten, unlocks
    const stats = store.get<Record<string, { beaten: number; flown: number }>>(K_STATS, {}), sk = `${course}|${sub}`
    const s = (stats[sk] ??= { beaten: 0, flown: 0 })
    s.flown += timeS
    const beat = !!run.ghost && timeMs < run.ghost.timeMs
    if (beat) s.beaten++
    store.set(K_STATS, stats)
    const un = [`${course}.first`]
    if (info.md >= 1) un.push(`${course}.bronze`)
    if (info.md >= 2) un.push(`${course}.silver`)
    if (info.md >= 3) un.push(`${course}.gold`)
    if (beat) un.push(`${course}.ghost`)
    this.unlock(un)
    void outcome.then((o) => {
      last.done = o
      if ('result' in o) {
        if (o.result.total && o.result.rank / o.result.total <= 0.1 && o.result.total >= 10) this.unlock([`${course}.top10`])
        this.me = O.storedPlayer()
        // the boards, the index and your history are stale now
        for (const w of [false, true]) this.boards.delete(this.bkey(course, sub, w))
        this.hist.t = 0
        const pe = this.plc.get(sub); if (pe) pe.t = 0
        void this.fetchBoard(course, sub, false).then(() => this.resultsRefresh())
      } else this.resultsRefresh()
    })
  }
  private unlock(ids: string[]): void {
    const have = store.get<Record<string, number>>(K_ACH, {}), now = Date.now(), fresh: string[] = []
    for (const id of ids) if (!have[id]) { have[id] = now; fresh.push(id) }
    if (!fresh.length) { this.sendAch(); return }
    store.set(K_ACH, have)
    store.set(K_ACHSENT + '-new', [...store.get<string[]>(K_ACHSENT + '-new', []), ...fresh].slice(-20))
    const names = Object.fromEntries(ACH.map(([k, n]) => [k, n]))
    const toasts = store.get<string[]>(K_TOAST, [])
    for (const id of fresh) { const [c, k] = id.split('.'); const cn = this.host.allCourses().find((x) => x.id === c)?.name ?? (c === this.host.here().id ? this.host.here().name : c.toUpperCase()); toasts.push(`<b>Unlocked</b>${esc(names[k] ?? k)} · ${esc(cn)}`) }
    store.set(K_TOAST, toasts.slice(-4))
    this.sendAch()
  }
  /** Unlocks not yet on the server go up (any left over from an offline race too). */
  private sendAch(): void {
    if (!O.storedPlayer()) return
    const have = store.get<Record<string, number>>(K_ACH, {}), sent = new Set(store.get<string[]>(K_ACHSENT, []))
    const ids = Object.keys(have).filter((id) => !sent.has(id) && /^[A-Za-z0-9][A-Za-z0-9_.-]{0,39}$/.test(id)).slice(0, 50)
    if (!ids.length) return
    void O.unlockAchievements(ids).then((r) => { if (r) store.set(K_ACHSENT, [...sent, ...ids]) })
  }
  private flushAt = 0
  private flush(): void {
    this.flushAt = Date.now()
    if (!this.host.awake() || !O.pending()) return
    void O.flushQueue().then((done) => {
      if (!done.length) return
      for (const r of done) { for (const w of [false, true]) this.boards.delete(this.bkey(r.course, r.sub, w)); const pe = this.plc.get(r.sub); if (pe) pe.t = 0 }
      this.hist.t = 0
      if (this.last?.done && 'queued' in this.last.done) { const r = done.find((x) => x.course === this.last!.course && x.sub === this.last!.sub && x.timeMs === this.last!.timeMs); if (r) { this.last.done = { result: r }; void this.fetchBoard(r.course, r.sub, false).then(() => this.resultsRefresh()) } }
      this.changed()
      this.sendAch()
    })
  }
  /** Each HUD tick in a race: the split vs the ghost at each gate (under TIME), held till the next gate — from your clock as
   *  you passed it (`mine`, main.ts gateRec: the sim step's, as the ghost's own were baked), in whole ms as the splits
   *  posted and the results' sectors: the three always agree. */
  hud(passed: number, clock: number, finished: boolean, mine?: number[]): void {
    const run = this.run
    if (!run?.gates || !run.ghost) { if (this.split.classList.contains('on')) { this.split.classList.remove('on'); document.body.classList.remove('gsplit') } return }
    // (passed counts the start line too: the game's own GATE 4/32 chip was this strip's GATE 5, and crossing the start
    //  showed a 'GATE 1' split before gate 1.)
    if (passed === this.splitShown || passed < 2) return
    const gt = run.gates[passed]
    if (gt === undefined) return
    this.splitShown = passed
    const my = mine?.[passed], d = my !== undefined ? (Math.round(my * 1000) - Math.round(gt * 1000)) / 1000 : clock - gt, el = this.split
    this.lastD = d
    const race = document.getElementById('race')
    if (race) {
      // (The warnings banner — MISSED GATE, WIDE OF THE GATE — hangs just under the strip: it steps below the split.)
      const r = race.getBoundingClientRect()
      document.body.style.setProperty('--gsplit-b', `${Math.round(r.bottom + 40)}px`)
    }
    document.body.classList.add('gsplit')
    el.className = `on ${d > 0 ? 'behind' : 'ahead'}`
    const [a, b, c] = el.children as unknown as HTMLElement[]
    a.textContent = finished ? 'Finish' : `Gate ${passed - 1}`
    b.innerHTML = `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(3)}<small>${d > 0 ? 'behind' : 'ahead'}</small>`
    c.textContent = bare(run.ghost.name); c.classList.toggle('long', c.textContent.length > 12)
    // (One rule for long names: smaller first, to a floor, then the ellipsis — measured once a race.)
    if (!this.splitFit) { this.splitFit = true; c.style.fontSize = ''; let fs = 12; while (c.scrollWidth > c.clientWidth && fs > 9.5) { fs -= 0.5; c.style.fontSize = fs + 'px' } }
  }
  /** The ghost off-screen: an arrow at the screen's edge toward it (CSS px), with its name; null: hidden. */
  edgeArrow(at: { x: number; y: number; angle: number; behind?: boolean } | null): void {
    const run = this.run
    if (!at || !run?.ghost) { if (this.edge.classList.contains('on')) this.edge.classList.remove('on'); return }
    const el = this.edge
    el.classList.add('on')
    const sp = el.lastElementChild as HTMLElement
    // (Its width measured once per name: centred 70 px from the edge, a long name's chip ran off the screen.)
    // (and behind or ahead under its name: '>' at the right edge read as 'ahead' with the ghost behind you)
    //  — by the last gate's split once there is one, else where the camera sees it)
    const ahead = this.splitShown >= 2 ? this.lastD > 0 : !at.behind
    const tx = `${bare(run.ghost.name)} · ${ahead ? 'AHEAD' : 'BEHIND'}`
    if (sp.textContent !== tx) { sp.textContent = tx; this.edgeW = el.offsetWidth }
    const hw = this.edgeW / 2 + 10
    el.style.left = `${Math.max(hw, Math.min(innerWidth - hw, at.x)).toFixed(0)}px`; el.style.top = `${at.y.toFixed(0)}px`
    const svg = el.querySelector('svg') as SVGElement
    svg.style.transform = `rotate(${((ahead ? at.angle : 90) - 90).toFixed(0)}deg)`
  }
  /** The ghost's in-race tag: its name (null: no online ghost this race). */
  ghostName(): string | null { return this.run?.ghost?.name ?? null }
  /** The race ended without a finish (the menu, a restart): the split and arrow go. */
  raceEnd(): void { this.split.classList.remove('on'); this.edge.classList.remove('on'); document.body.classList.remove('gsplit') }

  // ───────────────────────── results ─────────────────────────
  /** The results card (main.ts showResults, at its end): online, the line under the strip; in TIME TRIAL the ladder slice
   *  and RACE the next ghost. null: the card as it was (hunts, parties, replays). */
  results(ctx: ResultsCtx | null): void {
    const over = document.getElementById('over')
    if (!over) return
    this.clearResults()
    if (!ctx || !this.last || this.last.id !== ctx.id || ctx.replay) { this.res = null; return }
    this.res = { ctx, next: null, renaming: null, firstName: null }
    this.resultsRefresh()
  }
  /** The rename editor: ‹ WORD › -NN and the dice (in TIME TRIAL's ladder row; elsewhere in the line itself). */
  private nameEditor(rn: { w: number; n: number }): string {
    // (The arrows round the whole name, its number dim inside: '‹ UMBRA › -40' read as if › led to the number.)
    return `<span class="ned"><button data-rn="-1">${ARRL}</button><span class="w">${esc(O.NAME_WORDS[rn.w])}<i class="nn">-${rn.n}</i></span><button data-rn="1">${ARRR}</button><button class="dice" data-rn="d">${DICE}</button></span>`
  }
  private clearResults(): void {
    const over = document.getElementById('over')
    if (!over) return
    over.classList.remove('oghost', 'ornm', 'oon')
    const go = over.querySelector<HTMLElement>('.go')
    if (go) { delete go.dataset.og; delete go.dataset.orig }
    document.getElementById('ogline')?.remove()
    document.getElementById('ogline2')?.remove()
    document.getElementById('osec')?.remove()
    document.getElementById('ores')?.remove()
    document.getElementById('b-ghost')?.remove()
    const btns = over.querySelector('.btns')
    if (btns?.classList.contains('og')) {
      btns.classList.remove('og')
      const bn = document.getElementById('b-next'), bm = document.getElementById('b-menu')
      if (bn && bn.querySelector('.kk')) bn.textContent = 'NEXT COURSE'
      if (bm && bm.querySelector('.kk')) bm.textContent = 'MENU'
    }
  }
  private resultsRefresh(): void {
    const R = this.res, L = this.last, over = document.getElementById('over')
    if (!R || !L || !over || over.classList.contains('hide') || L.id !== R.ctx.id) return
    // (Renaming: SAVE INPUTS out of the way — the rename keys' longer line reached its corner at 1280 × 720. And one card
    //  width in every online variant — 836, as the design — not 708 to 850 with its content.)
    over.classList.toggle('ornm', !!R.renaming)
    over.classList.add('oon')
    const tt = L.sub === 'trial', o = L.done
    const stats = document.getElementById('over-stats')!
    let line = document.getElementById('ogline')
    if (!line) { line = document.createElement('div'); line.id = 'ogline'; line.className = 'ogline'; stats.after(line) }
    let line2 = document.getElementById('ogline2')
    if (!line2) { line2 = document.createElement('div'); line2.id = 'ogline2'; line2.className = 'ogline'; line.after(line2) }
    // (The board refetched after posting can be lost to a slow server — the ladder vanished with it: the board as last seen
    //  meanwhile, and a few more tries.)
    let b = this.boards.get(this.bkey(L.course, L.sub, false))?.b ?? null
    if (b) R.lastB = b
    else if (R.lastB) {
      b = R.lastB
      if ((R.refetch ?? 0) < 3 && !this.boards.get(this.bkey(L.course, L.sub, false))?.busy) { R.refetch = (R.refetch ?? 0) + 1; window.setTimeout(() => { if (this.res === R) void this.fetchBoard(L.course, L.sub, false).then(() => this.resultsRefresh()) }, 2500) }
    }
    const posted = o && 'result' in o ? o.result : null
    setDup(this.entries(b))
    const ghost = L.ghost, beat = !!ghost && L.timeMs < ghost.timeMs
    // (GRAND PRIX / DUEL: which board — 'NOW #1 OF 1' under '10TH PLACE' read as a second, contradicting place.)
    const by = ghost ? `<span class="gn">${nm(ghost.name)}</span>&nbsp;by ${secs(Math.abs(ghost.timeMs - L.timeMs) / 1000)} · ` : tt ? '' : `${BOARD_NAME[L.sub]} · `
    // line 1: this run against the board
    let h: string
    if (!o) h = `${by}Posting…`
    else if (posted) {
      // (Ranks in plain figures: in the fixed digit cells #1 read '# 1'.)
      const up = posted.improved && L.prevRank && L.prevRank > posted.rank ? `, up ${L.prevRank - posted.rank}` : ''
      // (GRAND PRIX / DUEL: 'YOUR TIME OPENS THE GP BOARD' when it's the only time there, else 'GP BOARD · #N OF M' — 'NOW #1 OF 1'
      //  under '9TH PLACE' read as a second place.)
      h = !tt && posted.total === 1 ? `Your time opens the ${BOARD_NAME[L.sub]}`
        : !tt ? `${by}${posted.improved ? '' : 'your best stays&nbsp;'}<b>#${posted.rank}</b>&nbsp;of ${posted.total}${up}`
        : `${by}${posted.improved ? `${by ? 'now' : 'Now'}&nbsp;<b>#${posted.rank}</b>&nbsp;of ${posted.total}${up}` : `${by ? 'your' : 'Your'} best stays&nbsp;<b>#${posted.rank}</b>&nbsp;of ${posted.total}`}`
    } else if ('queued' in o) {
      h = `${by}Saved · posts when online`
      // (Tried again while the card is up: back online, the line turns into your place.)
      clearTimeout(this.retryT); this.retryT = window.setTimeout(() => this.flush(), 8000)
    }
    else if ('refused' in o && (o.refused === 'offline' || o.refused === 'network' || o.refused === 'timeout' || o.refused === 'no_player')) h = `${by}Offline · this run stays on this device`
    else if ('refused' in o) h = `${by}Not posted · ${esc(o.refused === 'time_too_fast' ? 'faster than the course allows' : o.refused === 'banned' ? 'this player is banned' : o.refused === 'rate_limited' ? 'too many runs, try again soon' : o.refused === 'time_implausible' ? 'its clock ran ahead of real time' : o.refused.replace(/_/g, ' '))}`
    else h = ''
    if (line.innerHTML !== h) line.innerHTML = h
    // line 2, under it (it replaced line 1 — the ghost and your place gone on a first finish): your name on the board
    if (posted && !store.get(K_NAMED, false) && !R.renaming) { store.set(K_NAMED, true); R.firstName = O.storedPlayer()?.display ?? '' }
    // (GRAND PRIX / DUEL have no ladder to hold the editor: N opened it out of sight. There it sits in this line.)
    const h2 = posted && R.renaming && !tt ? `Your name on the board&nbsp;${this.nameEditor(R.renaming)}`
      : posted && R.firstName ? `On the board as&nbsp;<b>${nm(O.storedPlayer()?.display || R.firstName)}</b>${R.note ? `&nbsp;· <span class="er">${R.note}</span>` : ''}&nbsp;· <span class="lk">${KK('N')}Rename</span>` : ''
    if (line2.innerHTML !== h2) line2.innerHTML = h2
    line2.style.display = h2 ? '' : 'none'
    const go = over.querySelector<HTMLElement>('.go')
    if (!tt) {
      // (Key chips on the buttons, as TIME TRIAL's card: R on RACE AGAIN — so not a second time in the line under them — and
      //  M on MENU; B Board in the line instead.)
      const ba = document.getElementById('b-again'), bm = document.getElementById('b-menu')
      if (ba && !ba.hidden && !ba.querySelector('.kk')) ba.innerHTML = `${KK('R')}Race again`
      if (bm && !bm.querySelector('.kk')) bm.innerHTML = `${KK('M')}Menu`
      if (go) {
        if (R.renaming) { go.dataset.orig ??= go.innerHTML; if (go.innerHTML !== RENAME_KEYS) go.innerHTML = RENAME_KEYS }
        else {
          if (go.dataset.orig !== undefined) { go.innerHTML = go.dataset.orig; delete go.dataset.orig }
          // (raw, as the game wrote it, or already as keycaps — screens.ts hints() turns it into those)
          go.innerHTML = go.innerHTML.replace('<span class="kc">R</span>RACE AGAIN ', '').replace('<span class="kc">ESC</span>', go.innerHTML.includes('BOARD') ? '<span class="kc">ESC</span>' : '<span class="kc">B</span>BOARD <span class="kc">ESC</span>')
          go.querySelector('.kp[data-k="R"]')?.remove()
          const esc0 = go.querySelector('.kp[data-k="ESC"]')
          if (esc0 && !go.querySelector('.kp[data-k="B"]')) esc0.insertAdjacentHTML('beforebegin', `<span class="kp" data-k="B" data-l="BOARD">${KK('B')}Board</span>`)
          // (I saved the run's inputs here with nothing saying so: said in the line, the row has the room.)
          if (esc0 && this.host.inputsSaveable?.() && !go.querySelector('.kp[data-k="I"]')) esc0.insertAdjacentHTML('beforebegin', `<span class="kp" data-k="I" data-l="SAVEINPUTS">${KK('I')}Save inputs</span>`)
        }
      }
      return
    }
    // TIME TRIAL: the headline, the sectors against the ghost, the ladder slice, RACE the next ghost
    over.classList.add('oghost')
    // (Where you gained and lost on the ghost you raced, sector by sector: your splits against its as it was raced — the
    //  in-race split's numbers; they add up to the gap at the line. Offline too: both are on this device.)
    const sd = ghost && !R.renaming ? O.sectorDeltas(L.splits, L.timeMs, L.ghostSplits, L.ghostMs ?? undefined) : null
    let srow = document.getElementById('osec')
    if (!srow) { srow = document.createElement('div'); srow.id = 'osec'; srow.className = 'osec'; line2.after(srow) }
    // (THIS RUN — not your best, which the board card compares — named; each sector and their TOTAL signed as every gap
    //  is, you minus the ghost: + red where you lost, − blue where you gained, the in-race split's colours.)
    const cl = (x: number) => (x > 0 ? 'lose' : x < 0 ? 'gain' : ''), sv = (x: number) => tn(x ? gapS(x / 1000) : '0.000'), tot = sd ? sd.reduce((acc, x) => acc + x, 0) : 0
    const sh = sd && ghost ? `<div class="oh">This run vs <span class="gn">${nm(ghost.name)}</span> · by sector</div><div class="or">` +
      sd.map((x, k) => `<span class="sc ${cl(x)}"><em>S${k + 1}</em><span>${sv(x)}</span></span>`).join('') +
      `<span class="sc tot ${cl(tot)}"><em>Total</em><span>${sv(tot)}</span><small>${tot > 0 ? 'behind' : tot < 0 ? 'ahead' : 'tied'}</small></span></div>` : ''
    if (srow.innerHTML !== sh) srow.innerHTML = sh
    srow.style.display = sh ? '' : 'none'
    if (ghost) document.getElementById('over-h')!.textContent = beat ? 'GHOST BEATEN' : 'GHOST WINS'
    else if (L.meMs !== null) document.getElementById('over-h')!.textContent = Math.round(L.timeMs) < L.meMs ? 'BEST BEATEN' : Math.round(L.timeMs) === L.meMs ? 'TIED WITH YOUR BEST' : 'YOUR BEST WINS'
    const me = this.mine(b)
    const all = this.entries(b)
    // (NEW BEST beside you in the ladder when this run is one: posted, the server says; else, faster than your board time.)
    const pb = posted ? posted.improved : L.prevMs === null || L.timeMs < L.prevMs
    const ladder = this.ladderOf(all, L.timeMs, ghost, pb)
    const meT = ladder.find((x) => x.me)?.t ?? L.timeMs
    let tbl = document.getElementById('ores')
    if (!tbl) { tbl = document.createElement('table'); tbl.id = 'ores'; document.getElementById('res')!.after(tbl) }
    const nameCell = (x: LadderRow) => {
      // (Not a best: your place on the board with your best's time, and this run beside it, by how much — it never takes a
      //  place it didn't earn.)
      // (WR only for a time the board holds — a run that never posted isn't one — and in place of YOU: two chips at most.)
      if (x.me) return `${R.renaming ? this.nameEditor(R.renaming) : nm(O.storedPlayer()?.display || 'You')}${x.rk === 1 && posted && !R.renaming ? '<span class="oflag wr">WR</span>' : '<span class="oflag you">You</span>'}${R.renaming ? '' : pb ? `<span class="oflag nb">${posted ? 'New best' : 'Best on this device'}</span>` : `<span class="oflag tr">${Math.round(L.timeMs) === Math.round(x.t) ? 'This run · same time' : `This run&nbsp;${tn(gapS((L.timeMs - x.t) / 1000))}`}</span>`}`
      return (x.ghost ? `<span class="gt">${nm(x.name)}</span><span class="oflag gh">Ghost</span>` : nm(x.name)) + (x.rk === 1 ? '<span class="oflag wr">WR</span>' : '')
    }
    // (Places that skip — 1, 2, then the ghost at 4 — get a ⋯ row between, as the board's 'N more'.)
    const rows = ladder.map((x, i) => (i > 0 && x.rk - ladder[i - 1].rk > 1 ? '<tr class="gap"><td class="rk">⋯</td><td></td><td></td></tr>' : '') + `<tr class="${x.me ? 'me' : ''}"><td class="rk">${x.tie ? '=' : ''}${tn(x.rk)}</td><td>${nameCell(x)}</td><td class="tm">${x.me ? tn(this.host.fmt(x.t / 1000)) : tn(gapS((meT - x.t) / 1000))}</td></tr>`).join('')
    if (tbl.innerHTML !== rows) tbl.innerHTML = rows
    // (No board seen yet and nothing posted: no ladder — not an empty table's gap.)
    tbl.style.display = ladder.length ? '' : 'none'
    // the next ghost up: the runner just ahead of you with one (offline: the one cached)
    let next: GhostInfo | null = null
    if (posted && me) { const up = all.filter((e) => e.ghost && e.rank < me.rank && e.player !== me.player); const e = up[up.length - 1]; if (e) next = this.info(e, L.course, 'trial') }
    // (Not posted: the ghost the menu and the board offer offline — kept on this device — or your best.)
    else if (!posted) { const g = this.offlineChosen(L.course); next = g && g !== 'me' ? g : null }
    if (!next && ghost && !beat && posted) next = ghost
    R.next = next
    const btns = over.querySelector('.btns') as HTMLElement
    let gb = document.getElementById('b-ghost') as HTMLButtonElement | null
    if (!gb) { gb = document.createElement('button'); gb.id = 'b-ghost'; gb.addEventListener('click', () => this.raceNext()); btns.prepend(gb) }
    const label = next ? `RACE ${nm(next.name)}<em>#${next.rank}</em>` : this.host.hasLocalGhost() ? 'RACE YOUR BEST' : 'RACE AGAIN'
    if (gb.innerHTML !== label) gb.innerHTML = label
    gb.classList.add('big'); gb.hidden = false
    btns.classList.add('og')
    const bn = document.getElementById('b-next')!, bm = document.getElementById('b-menu')!
    bn.classList.remove('big')
    if (!bn.querySelector('.kk')) bn.innerHTML = `${KK('C')}Next course`
    if (!bm.querySelector('.kk')) bm.innerHTML = `${KK('M')}Menu`
    if (!go) return
    const goH = R.renaming ? RENAME_KEYS
      : `<span class="kc">ENTER</span>${next ? `RACE ${esc(bare(next.name))}` : this.host.hasLocalGhost() ? 'RACE YOUR BEST' : 'RACE AGAIN'} <span class="kc">R</span>RACE AGAIN <span class="kc">B</span>BOARD ${this.host.inputsSaveable?.() ? '<span class="kc">I</span>SAVE INPUTS ' : ''}<span class="kc">ESC</span>KEEP FLYING`
    if (go.dataset.og !== goH) { go.dataset.og = goH; go.innerHTML = goH }
  }
  /** The results' ladder: three rows round you (you first or last at the ends), the ghost you raced kept in view at the far
   *  end when it isn't next to you, a time equal to its neighbour's marked '='. A new best: the board without your old entry,
   *  this run slotted in at the place it takes. Not a best: the board as it stands, you at your place (the card says this
   *  run beside it). */
  private ladderOf(all: O.BoardEntry[], timeMs: number, ghost: GhostInfo | null, pb: boolean): LadderRow[] {
    const myId = this.me?.id, mineE = all.find((e) => e.player === myId)
    const others = all.filter((e) => e.player !== myId)
    if (!others.length && !all.length) return []
    // (Not a best, and on the board: the board as it stands, you at your place with your best's time.)
    if (!pb && mineE) timeMs = mineE.timeMs
    // (others' places without your entry, then one down for those this run sits above)
    const oRank = (e: O.BoardEntry) => e.rank - (mineE && e.rank > mineE.rank ? 1 : 0)
    const k = others.findIndex((e) => e.timeMs > timeMs), at = k < 0 ? others.length : k
    const myRank = at > 0 ? oRank(others[at - 1]) + 1 : 1
    const row = (e: O.BoardEntry): LadderRow => { const r = oRank(e); return { rk: r >= myRank ? r + 1 : r, name: e.display, t: e.timeMs, player: e.player, ghost: !!ghost && e.player === ghost.player } }
    const combined: LadderRow[] = [...others.slice(0, at).map(row), { rk: myRank, name: '', t: timeMs, player: myId ?? '', me: true }, ...others.slice(at).map(row)]
    const mi = at, n = combined.length
    const s0 = Math.max(0, Math.min(mi - 1, n - 3))
    let rows = combined.slice(s0, s0 + 3)
    if (ghost && !rows.some((x) => x.ghost)) {
      const gi = combined.findIndex((x) => x.ghost)
      if (gi >= 0 && gi < mi && mi >= 1) rows = [combined[gi], ...(mi - 1 !== gi ? [combined[mi - 1]] : []), combined[mi]].slice(-3)
      // (the ghost you beat, further down: the runner above you kept — the next to race — then you, then the ghost)
      else if (gi > mi) rows = mi >= 1 ? [combined[mi - 1], combined[mi], combined[gi]] : [combined[mi], ...(mi + 1 !== gi ? [combined[mi + 1]] : []), combined[gi]]
    }
    for (let i = 0; i < rows.length; i++) rows[i].tie = (i > 0 && rows[i - 1].t === rows[i].t && rows[i - 1].rk + 1 === rows[i].rk) || (i < rows.length - 1 && rows[i + 1].t === rows[i].t && rows[i].rk + 1 === rows[i + 1].rk)
    // (tied places read as one: the later of a tie shows the first one's number)
    for (let i = 1; i < rows.length; i++) if (rows[i].tie && rows[i - 1].tie && rows[i - 1].t === rows[i].t) rows[i].rk = rows[i - 1].rk
    return rows
  }
  /** RACE <the next ghost> (Enter on the card): picked, then raced here. */
  private raceNext(): void {
    const L = this.last, R = this.res
    if (!L || !R) return
    if (R.next) this.setPick(L.course, R.next)
    else this.setPick(L.course, this.host.hasLocalGhost() ? 'me' : null)
    this.host.raceOn(this.host.here().i, 'trial')
  }
  /** A key on the results card: true if taken. */
  resultsKey(code: string): boolean {
    const R = this.res, over = document.getElementById('over')
    if (!R || !over || over.classList.contains('hide')) return false
    if (R.renaming) {
      const rn = R.renaming, W = O.NAME_WORDS.length
      if (code === 'ArrowLeft' || code === 'ArrowRight') { rn.w = (rn.w + W + (code === 'ArrowLeft' ? -1 : 1)) % W; this.resultsRefresh(); return true }
      if (code === 'KeyD') { rn.w = Math.floor(Math.random() * W); rn.n = 1 + Math.floor(Math.random() * 98); this.resultsRefresh(); return true }
      if (code === 'Escape') { R.renaming = null; this.resultsRefresh(); return true }
      if (code === 'Enter' || code === 'NumpadEnter') {
        const name = O.makeName(O.NAME_WORDS[rn.w], rn.n)
        R.renaming = null
        void O.rename(name).then((p) => {
          if (p) { R.firstName = p.display; this.me = O.storedPlayer(); for (const e of this.boards.values()) e.t = 0; for (const e of this.plc.values()) e.t = 0; this.hist.t = 0 }
          // (A refused or lost rename went by in silence, the old name back as if nothing happened: it says so, a moment.)
          else {
            const code = O.lastError()?.code
            R.note = code === 'name_rejected' || code === 'name_invalid' ? 'That name was refused · pick another' : code === 'rate_limited' ? 'Too many renames · try again soon' : 'Rename failed · offline?'
            clearTimeout(this.noteT); this.noteT = window.setTimeout(() => { if (this.res === R) { R.note = null; this.resultsRefresh() } }, 4500)
          }
          const L = this.last
          if (p && L) void this.fetchBoard(L.course, L.sub, false).then(() => this.resultsRefresh())
          this.resultsRefresh()
        })
        this.resultsRefresh()
        return true
      }
      return true
    }
    // (GRAND PRIX / DUEL: N, B, and M — the MENU button's chip; the rest is the game's own.)
    if (this.last?.sub !== 'trial' && code === 'KeyM') { this.host.toMenu(false); return true }
    if (this.last?.sub !== 'trial' && code !== 'KeyN' && code !== 'KeyB') return false
    if (code === 'KeyN' && R.firstName) {
      const cur = (O.storedPlayer()?.display ?? '').split('#')[0], m = /^(.*)-(\d{1,2})$/.exec(cur)
      R.renaming = { w: Math.max(0, O.NAME_WORDS.indexOf(m ? m[1] : cur)), n: m ? +m[2] : 1 + Math.floor(Math.random() * 98) }
      R.note = null
      this.resultsRefresh(); return true
    }
    if (code === 'KeyB') { this.host.toMenu(true); return true }
    if (this.last?.sub !== 'trial') return false
    if (code === 'Enter' || code === 'NumpadEnter') { this.raceNext(); return true }
    if (code === 'KeyC') { this.host.nextCourse(); return true }
    if (code === 'KeyM') { this.host.toMenu(false); return true }
    return false
  }
  /** Results: the card's rename editor's arrows and dice (clicks). */
  resultsClick(t: HTMLElement): boolean {
    const b = t.closest<HTMLElement>('[data-rn]'), R = this.res
    if (!b || !R?.renaming) return false
    const v = b.dataset.rn
    this.resultsKey(v === 'd' ? 'KeyD' : v === '-1' ? 'ArrowLeft' : 'ArrowRight')
    return true
  }
}

/** A name as the index's search reads it: capitals, letters and digits only ('the sprint' finds THE SPRINT). */
function norm(s: string): string { return String(s).toUpperCase().replace(/[^\p{L}\p{N}]/gu, '') }
/** A line across the list, on its grid: what this list is (offline, empty, read only). */
function noteH(t: string): string { return `<div class="bnote">${t}</div>` }
/** A time of day, 04:52. */
function hhmm(t: number): string { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}` }
/** The board's middle-of-the-list block: a title and a line or two (empty, offline, loading). */
function blockH(t: string, a: string, b2 = ''): string { return `<div class="bblock"><b>${t}</b>${a ? `<span>${a}</span>` : ''}${b2 ? `<span class="pv">${b2}</span>` : ''}</div>` }
/** A row of the results' ladder. */
interface LadderRow { rk: number; name: string; t: number; player: string; me?: boolean; ghost?: boolean; tie?: boolean }
/** What showResults tells the online layer about the card it just drew. */
export interface ResultsCtx { id: number; replay: boolean }

/** A course's gate times as the game keeps them (s, by gates passed: [1] the start line … [K] the finish — main.ts gateRec,
 *  a baked ghost's gates) as splits: whole ms from the start line on; null with a gap or none. */
function gatesMs(g: number[] | null | undefined): number[] | null {
  if (!g || g.length < 3) return null
  const out: number[] = []
  for (let k = 1; k < g.length; k++) { const v = g[k]; if (typeof v !== 'number' || !Number.isFinite(v)) return null; out.push(Math.round(v * 1000)) }
  return out
}

function b64enc(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) }
function b64dec(s: string): Uint8Array { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
