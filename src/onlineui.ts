// The online layer's UI, ghost-first (the user's pick, 2026-12-30: docs/POLISH-2026-12.md, mockup ON-E5): built only when
// the build points at the boards' server (VITE_DBU_API, src/online.ts) — without it main.ts never makes one, and the game
// looks and plays exactly as offline.
//   menu     — TIME TRIAL's rival slot is the GHOST you race: a runner off the board, ← → one at a time (titlemenu.ts
//              MenuOnline); YOUR PLACE under it (every format) opens the board; B opens it too.
//   board    — the big view, drawn inside the menu (#tk): the chosen ghost through a frame onto the live world (main.ts
//              flies its twin there) and its card; the course header (‹ › / Q E flip courses, the record, your place, the
//              format); TOP / NEAR YOU / YOURS; all time / this week (W). Esc or B back.
//   race     — the ghost is the run's own replay, downloaded and run through the sim before GO (main.ts bakeGhost), drawn
//              by the game's ghost; a big split vs it at each gate under the TIME readout, an edge arrow when it's off-screen.
//   results  — after a ghost: GHOST BEATEN (or GHOST WINS), one line, the ladder slice round your place, RACE <the next
//              ghost up> on Enter. First finish ever: 'On the board as EMBER-41 · N Rename' (rename in place, a word picker).
//              No network: 'SAVED · POSTS WHEN ONLINE' (the queue in online.ts), the next ghost from the cache.
//   always   — every finished race posts (startRun at the countdown, finishRun at the line, queued when offline); the
//              player is made on first use with a generated name; achievements are detected here, kept locally, reported,
//              and told once on the menu (a quiet one-line toast — never mid-race).
// Nothing here may throw into the game: every network call resolves (online.ts), and every handler guards its DOM.
import * as O from './online'
import type { MenuOnline, MenuBoard, TitleMenu } from './titlemenu'

export type Sub = O.Sub
/** A ghost to race: a board entry's run. */
export interface GhostInfo { runId: number; name: string; rank: number; timeMs: number; course: string; sub: Sub; ship: string; player: string }
/** A baked ghost (main.ts bakeGhost): its recording for the game's ghost, the race clock at each gate, its finish. */
export interface Baked { pose: Float32Array; gates: number[]; time: number }
export interface HostCourse { i: number; id: string; name: string; km: string; world: string }
/** What main.ts lends the online layer: the game's own state and actions. */
export interface OnlineHost {
  /** The course this world runs; the menu's picked course; the courses of the picked world (the board's course flip). */
  here(): HostCourse
  picked(): HostCourse
  courses(): HostCourse[]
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

const K_PICKS = 'dbu-online-picks', K_ACH = 'dbu-online-ach', K_ACHSENT = 'dbu-online-ach-sent', K_TOAST = 'dbu-online-toast', K_STATS = 'dbu-online-stats', K_NAMED = 'dbu-online-named', K_GCACHE = 'dbu-online-gc-'
const BOARD_TTL = 20_000, HIST_TTL = 30_000, WEEK = 7 * 86_400_000
const store = {
  get<T>(k: string, d: T): T { try { const v = localStorage.getItem(k); return v === null ? d : (JSON.parse(v) as T) } catch { return d } },
  set(k: string, v: unknown): void { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* full or blocked */ } },
}
const esc = (s: string) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** A player's name with its #tag (a taken name's: NOVA-27#4821) small and dim — beside a place it read 'NOVA-27#4821 #12',
 *  two numbers alike. */
const nm = (d: string) => { const m = /^(.*?)(#\d{1,5})$/.exec(String(d)); return m ? `${esc(m[1])}<i class="tg">${m[2]}</i>` : esc(d) }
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
const SUBS: Sub[] = ['race', 'trial', 'duel']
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
#tk .ob-tag { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); text-align: center; white-space: nowrap; pointer-events: none; display: none; z-index: 2; }
#tk .ob-tag .chip { display: inline-flex; align-items: center; gap: 7px; height: 24px; padding: 0 9px; background: rgba(8,7,14,.78); box-shadow: inset 0 0 0 1px rgba(143,216,255,.28); font-size: 12px; font-weight: 700; letter-spacing: .16em; color: var(--gh); text-transform: uppercase; }
#tk .ob-tag .chip small { font-size: 12px; font-weight: 600; letter-spacing: .06em; color: rgba(143,216,255,.7); }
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
#tk .gc-row { display: grid; grid-template-columns: 78px 1fr; align-items: center; height: 36px; border-bottom: 1px solid rgba(244,239,232,.08); font-size: 14px; color: var(--soft); }
#tk .gc-row > span:first-child { font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
#tk .gc-row .v { display: flex; align-items: center; gap: 8px; white-space: nowrap; overflow: hidden; }
#tk .gc-row .v em { overflow: hidden; text-overflow: ellipsis; }
#tk .ob-sw { display: inline-flex; gap: 2px; flex: none; } #tk .ob-sw i { width: 12px; height: 12px; display: block; box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); }
#tk .gc-note { position: absolute; left: 22px; right: 22px; bottom: 26px; font-size: 14px; color: var(--muted); }
#tk .gc-go { position: absolute; left: 22px; right: 22px; bottom: 20px; height: 54px; display: flex; align-items: center; gap: 10px; padding: 0 14px 0 22px; background: var(--go); color: #130803;
  font-size: 18px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; clip-path: polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c)); transition: filter .15s; }
#tk .gc-go:hover { filter: brightness(1.07); }
#tk .gc-go > span:first-child { flex: 1; overflow: hidden; text-overflow: ellipsis; }
#tk .gc-go .k-key { color: #130803; border-color: rgba(19,8,3,.6); }
#tk .ob-ylab { display: flex; justify-content: space-between; align-items: center; height: 18px; font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); white-space: nowrap; }
#tk .ob-ylab span:last-child { font-weight: 500; letter-spacing: .04em; color: var(--faint); }
#tk .ob-ystat { display: grid; grid-template-columns: 1fr 1fr; margin-top: 4px; }
#tk .ob-ystat > div { display: flex; flex-direction: column; justify-content: center; gap: 6px; height: 66px; padding-left: 14px; border-bottom: 1px solid rgba(244,239,232,.08); box-shadow: inset 1px 0 0 var(--hair); }
#tk .ob-ystat > div:nth-child(odd) { padding-left: 0; box-shadow: none; }
#tk .ob-ystat small { font-size: 12px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); }
#tk .ob-ystat b { display: flex; align-items: baseline; gap: 8px; font-size: 22px; font-weight: 600; color: var(--text); white-space: nowrap; }
#tk .ob-ystat b small { font-size: 13px; font-weight: 500; letter-spacing: .04em; text-transform: none; color: var(--muted); }
#tk .gt2 { font-weight: 700; letter-spacing: .12em; color: var(--gh); }
/* (NEXT UP: a long name gives way, ellipsed, before its place and gap do.) */
#tk .gc-row .v .gt2 { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; } #tk .gc-row .v .gt2 + em { flex: none; }
#tk i.tg, body.ui-k #over i.tg { font-style: normal; font-size: .74em; font-weight: 500; letter-spacing: .04em; opacity: .62; margin-left: 1px; }

/* the panel: header · tabs · table · keys */
#tk .bhd { display: flex; align-items: center; gap: 18px; height: 92px; padding: 0 24px; border-bottom: 1px solid var(--hair); flex: none; }
#tk .bhd .map { position: relative; width: 118px; height: 62px; flex: none; background-color: rgba(244,239,232,.03);
  background-image: linear-gradient(rgba(244,239,232,.05) 1px,transparent 1px),linear-gradient(90deg,rgba(244,239,232,.05) 1px,transparent 1px); background-size: 16px 15.5px; box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); }
#tk .bhd .map svg { position: absolute; left: 7px; top: 6px; width: 104px; height: 50px; overflow: visible; }
#tk .bhd .ttl { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
#tk .bhd .ttl b { font-size: 24px; font-weight: 600; letter-spacing: .04em; line-height: 1; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
#tk .bhd .ttl span { font-size: 14px; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* (A fixed width: sized to each title, the ‹ › arrows jumped sideways as you flipped courses — the next click missed them.) */
#tk .bhd .ttl { width: 236px; }
#tk.narrow .bhd .ttl { width: 180px; }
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
#tk .brow2 .nm { display: flex; align-items: center; gap: 9px; white-space: nowrap; overflow: hidden; }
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

/* the preview ghost's tag on the menu (it flies ahead of your craft while GHOST is focused) */
#tk .ob-ptag { position: absolute; left: 0; top: 0; transform: translate(-50%, -100%); white-space: nowrap; pointer-events: none; display: none; }
#tk .ob-ptag .chip { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 8px; background: rgba(8,7,14,.78); box-shadow: inset 0 0 0 1px rgba(143,216,255,.28); font-size: 12px; font-weight: 700; letter-spacing: .14em; color: var(--gh); text-transform: uppercase; }
#tk .ob-ptag .chip small { font-weight: 600; letter-spacing: .06em; color: rgba(143,216,255,.7); }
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
#race > #gsplit, #gsplit { position: absolute; left: 0; right: 0; top: 100%; transform: none; display: none; grid-template-columns: 1fr auto 1fr; align-items: center; height: 48px; padding: 0 14px; box-sizing: border-box;
  margin: 0; border: 0; border-radius: 0; background: var(--glass, rgba(24,24,32,.86)); box-shadow: inset 0 1px 0 rgba(244,239,232,.12); font-family: 'Chakra Petch', system-ui, sans-serif; pointer-events: none; z-index: 2; text-align: left; }
#race > #gsplit.on, #gsplit.on { display: grid; }
/* the online ghost's in-race tag: a dark chip, as the mockup (the game's bare 9 px tag text vanished against ice and sky) */
#tags .tag.og.far span { display: none; }
#tags .tag.og:not(.far) span { display: inline-block; padding: 3px 7px 3px 8px; background: rgba(8,7,14,.8); box-shadow: inset 0 0 0 1px rgba(143,216,255,.34); font-size: 11px; letter-spacing: .16em; text-shadow: none; }
#gsplit span { font-size: 12px; font-weight: 700; letter-spacing: .2em; text-transform: uppercase; color: rgba(244,239,232,.62); white-space: nowrap; }
#gsplit span:last-child { text-align: right; color: rgba(143,216,255,.85); overflow: hidden; text-overflow: ellipsis; letter-spacing: .14em; }
/* (A long name tighter, so it fits whole: KESTREL-JUNIPER7 ended in an ellipsis.) */
#gsplit span.long { letter-spacing: .06em; }
#gsplit b { font-size: 32px; font-weight: 700; letter-spacing: .01em; line-height: 1; padding: 0 12px; font-variant-numeric: tabular-nums; }
#gsplit.behind b { color: #ff6a5a; } #gsplit.ahead b { color: #6cc2ff; }
#gedge { position: absolute; left: 0; top: 0; display: none; flex-direction: column; align-items: center; gap: 4px; transform: translate(-50%, -50%); pointer-events: none; font-family: 'Chakra Petch', system-ui, sans-serif; z-index: 2; }
#gedge.on { display: flex; }
#gedge svg { width: 34px; height: 20px; fill: none; stroke: #8fd8ff; stroke-width: 3; stroke-linecap: square; filter: drop-shadow(0 0 6px rgba(143,216,255,.7)); }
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
body.ui-k #over .ned .w { min-width: 70px; text-align: center; letter-spacing: .1em; color: var(--ktext); }
body.ui-k #over .ned .nn { padding: 0 6px 0 2px; color: var(--kmuted); }
body.ui-k #over .ned .dice { width: 28px; box-shadow: inset 1px 0 0 rgba(244,239,232,.3); }
body.ui-k #over .ned .dice svg { width: 14px; height: 14px; stroke-width: 1.3; }
body.ui-k #over .ogline .ned { margin: -3px 0 0 4px; letter-spacing: .1em; }
body.ui-k #over .btns.og { display: grid; grid-template-columns: 1fr 1fr 1fr; width: 560px; max-width: 560px; }
body.ui-k #over .btns.og .big { grid-column: 1 / -1; }
body.ui-k #over .btns.og #b-again { display: none; }
body.ui-k #over .btns #b-ghost em { font-size: 14px; font-weight: 600; letter-spacing: .08em; color: rgba(19,8,3,.7); margin-left: 10px; font-style: normal; }
body.ui-k #over .btns #b-ghost[hidden] { display: none; }
`

export class OnlineUI implements MenuBoard {
  /** Boards by course | format | week; err: its last fetch failed (the board can't be reached — not 'loading'). */
  private boards = new Map<string, { t: number; b: O.Board | null; busy: boolean; err?: boolean }>()
  private hist: { t: number; h: O.History | null; busy: boolean; err?: boolean } = { t: 0, h: null, busy: false }
  private tapes = new Map<number, O.GhostReplay & { raw?: Uint8Array }>()
  private tapeBusy = new Map<number, Promise<(O.GhostReplay & { raw?: Uint8Array }) | null>>()
  private me: { id: string; display: string } | null = O.storedPlayer()
  /** The board's own state: course (COURSES index), format, tab, this week, the focused entry (player id or 'me'). */
  private bd = { i: -1, sub: 'trial' as Sub, tab: 'top' as Tab, week: false, foc: '' as string, kb: false }
  private root: HTMLElement
  private els: { dim: HTMLElement; frame: HTMLElement; tag: HTMLElement; card: HTMLElement; panel: HTMLElement; hd: HTMLElement; tabs: HTMLElement; filt: HTMLElement; body: HTMLElement; foot: HTMLElement; ptag: HTMLElement; toast: HTMLElement }
  private split: HTMLElement
  private edge: HTMLElement
  /** This race: the game's run id, its ticket (or why there is none), the ghost raced, the finish's outcome. */
  private run: { id: number; course: string; sub: Sub; ticket: Promise<O.RunTicket | null> | null; ghost: GhostInfo | null; gates: number[] | null; ghostTime: number | null; prevRank: number | null; created: boolean } | null = null
  private last: { id: number; course: string; sub: Sub; timeMs: number; ghost: GhostInfo | null; outcome: Promise<O.Submitted>; done: O.Submitted | null; created: boolean; prevRank: number | null; md: number } | null = null
  private res: { ctx: ResultsCtx; next: GhostInfo | null; renaming: { w: number; n: number } | null; firstName: string | null; note?: string | null } | null = null
  private noteT = 0
  private splitShown = -1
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
    this.root = menu.el
    const add = (cls: string, html = '', tag = 'div') => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; this.root.appendChild(e); return e }
    const dim = add('ob-dim')
    const frame = add('ob-frame', '<div class="shade"></div><span class="cap"><i></i>Ghost preview</span>')
    const tag = add('ob-tag', '<span class="chip"></span><i></i>')
    const card = add('ob-card k-board k-ui', '<div class="in"></div>', 'section')
    const panel = add('ob-panel k-board k-ui', `<div class="in"><header class="bhd"></header><div class="btabrow"><div class="btabs k-scale" role="tablist">
      <button class="k-opt" data-tab="top" role="tab">Top</button><button class="k-opt" data-tab="near" role="tab">Near you</button><button class="k-opt" data-tab="yours" role="tab">Yours</button></div>
      <div class="bfilt k-scale"><button class="k-opt" data-week="0">All time</button><button class="k-opt" data-week="1">This week</button></div></div><div class="bbody"></div><div class="k-foot"></div></div>`, 'section')
    const ptag = add('ob-ptag', '<span class="chip"></span><i></i>')
    const toast = add('ob-toast')
    this.els = { dim, frame, tag, card, panel, hd: panel.querySelector('.bhd')!, tabs: panel.querySelector('.btabs')!, filt: panel.querySelector('.bfilt')!, body: panel.querySelector('.bbody')!, foot: panel.querySelector('.k-foot')!, ptag, toast }
    this.wire()
    // the race: under the TIME readout, and the edge arrow (in the HUD layer)
    const hud = document.getElementById('hud') ?? document.body
    this.split = document.createElement('div'); this.split.id = 'gsplit'; this.split.innerHTML = '<span></span><b></b><span></span>'; (document.getElementById('race') ?? hud).appendChild(this.split)
    this.edge = document.createElement('div'); this.edge.id = 'gedge'; this.edge.innerHTML = '<svg viewBox="0 0 26 16"><path d="M1 1l12 13L25 1"/></svg><span></span>'; hud.appendChild(this.edge)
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
    const k = this.bkey(course, sub, week), e = this.boards.get(k)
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
      if (b) { e.b = b; this.cacheNext(course, sub, b) }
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
  private mine(b: O.Board | null): O.BoardEntry | null { return b?.me ?? (this.me ? b?.top.find((e) => e.player === this.me!.id) ?? null : null) }
  private info(e: O.BoardEntry, course: string, sub: Sub): GhostInfo { return { runId: e.runId, name: e.display, rank: e.rank, timeMs: e.timeMs, course, sub, ship: e.ship, player: e.player } }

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
    const list: (GhostInfo | 'me')[] = this.entries(b).filter((e) => e.ghost && e.player !== this.me?.id).map((e) => this.info(e, course, 'trial'))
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
    if (p && p !== 'me') { const hit = list.find((g) => g !== 'me' && g.player === p.player); if (hit) return hit; if (!list.length) return p }
    return this.nextUp(course, list)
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
  /** That board's last fetch failed (offline, the server down): it says so rather than 'loading'. */
  private failed(course: string, sub: Sub, week = false): boolean { return !!this.boards.get(this.bkey(course, sub, week))?.err }
  private cachedNext(course: string): GhostInfo | null { return store.get<{ g: GhostInfo } | null>(K_GCACHE + course, null)?.g ?? null }

  // ───────────────────────── the menu ─────────────────────────
  /** What the bottom bar shows (titlemenu.ts MenuOnline): your place, and in TIME TRIAL the ghost. */
  menuView(): MenuOnline | null {
    // (Lost finishes go up from the menu too: at most every 15 s.)
    if (Date.now() - this.flushAt > 15_000) this.flush()
    if (this.host.menuMode() !== 'race') return { ghost: null, place: null }
    const c = this.host.picked(), sub = this.host.sub()
    const b = this.boardOf(c.id, sub), mine = this.mine(b)
    const place = mine && b ? { rank: mine.rank, total: b.total } : null
    this.showToast()
    if (sub !== 'trial') return { ghost: null, place }
    const g = this.chosen(c.id)
    if (!g) {
      // (Not 'Race to post a time' while the board is still on its way — a world just switched to read 'No ghost' with
      //  ghosts on its board — nor when it can't be reached, nor when it has times but kept no ghost.)
      if (!b) return { ghost: this.failed(c.id, sub) ? { name: 'No ghost', sub: 'The board is offline', off: true } : { name: '—', sub: 'Loading the board', off: true }, place }
      return { ghost: b.total ? { name: 'No ghost', sub: 'None kept here yet', off: true } : null, place }
    }
    // (Ranks in plain figures: in the fixed digit cells #11 read '# 1 1'.)
    // (Your best's line: its place and time — 'YOUR BEST / Your best · #52' said it twice.)
    if (g === 'me') return { ghost: { name: 'Your best', sub: mine ? `<span class="gk">#${mine.rank}</span> · ${tn(this.host.fmt(mine.timeMs / 1000))}` : 'Saved on this device' }, place }
    const d = mine ? (g.timeMs - mine.timeMs) / 1000 : null
    const sub2 = g.rank === 1 ? (d !== null ? `Record · ${tn(Math.abs(d).toFixed(3))} ${d < 0 ? 'faster' : 'slower'}` : `Record · ${tn(this.host.fmt(g.timeMs / 1000))}`)
      : d !== null ? `<span class="gk">#${g.rank}</span> · ${d === 0 ? 'your time, tied' : `${tn(Math.abs(d).toFixed(3))} ${d < 0 ? 'faster' : 'slower'}`}` : `<span class="gk">#${g.rank}</span> · ${tn(this.host.fmt(g.timeMs / 1000))}`
    return { ghost: { name: g.name, sub: sub2 }, place }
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
  /** The menu's ghost preview (main.ts flies a twin of your craft there): in the board's frame, or ahead of you while GHOST
   *  is focused; its tag's words. */
  preview(): { where: 'frame' | 'menu'; label: string; rect?: [number, number, number, number] } | null {
    if (!this.host.onTitle() || this.host.menuMode() !== 'race') return null
    if (this.menu.boardOpen) {
      const e = this.focused()
      if (!e) return null
      if (!this.frameRect) { const f = this.els.frame.getBoundingClientRect(); this.frameRect = [f.left, f.top, f.width, f.height] }
      return { where: 'frame', label: e === 'me' || e.player === this.me?.id ? 'Your best' : `${nm(e.display)} <small>#${e.rank}</small>`, rect: this.frameRect }
    }
    if (this.host.sub() !== 'trial' || !this.menu.ghostFocus) return null
    const g = this.chosen(this.host.picked().id)
    if (!g) return null
    return { where: 'menu', label: g === 'me' ? 'Your best' : `${nm(g.name)} <small>#${g.rank}</small>` }
  }
  /** Where the preview ghost is on screen (CSS px; null: hidden). */
  previewTag(at: [number, number] | null, label = ''): void {
    if (!at && this.els.tag.style.display !== 'block' && this.els.ptag.style.display !== 'block') return
    const s = this.scale(), board = this.menu.boardOpen
    const t = board ? this.els.tag : this.els.ptag, o = board ? this.els.ptag : this.els.tag
    o.style.display = 'none'
    if (!at) { t.style.display = 'none'; return }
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
    const c = this.host.picked(), sub = this.host.sub()
    this.bd.i = c.i; this.bd.sub = sub; this.bd.week = false; this.bd.foc = ''; this.bd.kb = false
    // (Opened from TIME TRIAL: NEAR YOU when you have a place, the ghost you're on focused.)
    const b = this.boardOf(c.id, sub)
    this.bd.tab = this.mine(b) ? 'near' : 'top'
    this.nearWhenReady = !b
    if (sub === 'trial') { const g = this.chosen(c.id); this.bd.foc = g === 'me' ? this.me?.id ?? '' : g?.player ?? '' }
    this.layout()
    this.render()
  }
  close(): void { this.previewTag(null) }
  private cur(): HostCourse { return this.host.courses().find((c) => c.i === this.bd.i) ?? this.host.picked() }
  /** The board's size: the 1600 × 900 menu's px (main.ts's --kwl, --khl, the menu's --m). */
  private layout(): void {
    const tk = this.menu.el, cs = getComputedStyle(tk), title = getComputedStyle(document.getElementById('title')!)
    const m = parseFloat(cs.getPropertyValue('--m')) || 48, hl = parseFloat(title.getPropertyValue('--khl')) || 900
    const narrow = tk.classList.contains('narrow'), bTop = 160, bBot = hl - 16, bLW = narrow ? 372 : 404
    const bFB = this.bd.tab === 'yours' ? bBot - 16 - 236 : bTop + (narrow ? 262 : 300)
    for (const [k, v] of Object.entries({ bTop, bBot, bLW, bFB, m })) tk.style.setProperty('--' + k, `${v}px`)
    // (The rows the table holds: 13 at 1600 × 900; at 1280 × 720 the 13th hung half under the keys line — there, rows a
    //  little shorter and as many as fit. Header 92, tabs 48, keys 46, column heads 32.)
    this.cap = Math.max(6, Math.floor((bBot - bTop - 92 - 48 - 46 - 32 - 2) / (narrow ? 34 : 38)))
    this.frameRect = null
  }
  /** Rows the board's table holds at this size. */
  private cap = 13
  private list(): { b: O.Board | null; rows: O.BoardEntry[]; mine: O.BoardEntry | null } {
    // (THIS WEEK is TOP's and NEAR YOU's: YOURS is all your runs.)
    const c = this.cur(), b = this.boardOf(c.id, this.bd.sub, this.bd.week && this.bd.tab !== 'yours'), mine = this.mine(b)
    const all = this.entries(b)
    let rows: O.BoardEntry[]
    if (this.bd.tab === 'near' && mine) {
      // (A full table round you, from the unbroken run of places you're in: near the top it showed you and six below, half
      //  the table empty.)
      const k = Math.max(0, all.findIndex((e) => e.player === mine.player))
      let a = k, z = k
      while (a > 0 && all[a].rank - all[a - 1].rank <= 1) a--
      while (z < all.length - 1 && all[z + 1].rank - all[z].rank <= 1) z++
      const n = this.cap, s = Math.max(a, Math.min(k - (n >> 1), z - n + 1))
      rows = all.slice(s, Math.min(z + 1, s + n))
    }
    // (TOP: as many as the table holds — or, you further down, two fewer, the gap's line and you.)
    else { const top = b?.top ?? [], n = this.cap; rows = mine && !top.slice(0, n).some((e) => e.player === mine.player) ? [...top.slice(0, n - 2), mine] : top.slice(0, n) }
    return { b, rows, mine }
  }
  /** The entry the card shows: the focused row, or on YOURS you. */
  private focused(): O.BoardEntry | 'me' | null {
    const { b, rows, mine } = this.list()
    if (this.bd.tab === 'yours') return mine ?? (this.host.hasLocalGhost() ? 'me' : null)
    void b
    return rows.find((e) => e.player === this.bd.foc) ?? rows[0] ?? null
  }
  render(): void {
    const c = this.cur(), sub = this.bd.sub, tt = sub === 'trial', E = this.els
    let { b, rows, mine } = this.list()
    if (this.nearWhenReady && b) { this.nearWhenReady = false; if (mine && this.bd.tab === 'top') { this.bd.tab = 'near'; ({ b, rows, mine } = this.list()) } }
    if (this.bd.tab === 'near' && !mine) this.bd.tab = 'top'
    this.layout()
    const total = b?.total ?? 0
    const pct = mine && total ? Math.max(1, Math.round((mine.rank / total) * 100)) : 0
    const rec = b?.top[0]
    // (THIS WEEK: the week's best and your place in it, said so — they read as the record and your all-time place.)
    const wk = this.bd.week && this.bd.tab !== 'yours'
    // (The all-time board too, to know whether the week's first holds the record — its WR chip.)
    if (wk) this.boardOf(c.id, sub, false)
    E.hd.innerHTML = `<span class="map"><svg viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet">${this.host.mapSvg(c.i)}</svg></span>` +
      // (Offline: said so, and no 'NO TIMES YET' for a board that wasn't read — it said 'loading' for good.)
      `<span class="ttl"><b>${esc(c.name)}</b><span><i class="wn">${esc(c.world)} · </i>${tn(c.km)} km · ${b ? (total ? `${tn(total)} runner${total === 1 ? '' : 's'}` : 'no runners yet') : this.failed(c.id, sub, wk) ? 'board offline' : 'loading'}</span></span>` +
      `<span class="pager"><button class="k-arr l" data-cs="-1" aria-label="Previous course">${ARRL}</button><button class="k-arr r" data-cs="1" aria-label="Next course">${ARRR}</button></span>` +
      `<span class="cells2"><span><span>${wk ? "Week's best" : 'Record'}</span>${rec ? `<b><em>${tn(this.host.fmt(rec.timeMs / 1000))}</em><small>${nm(rec.display)}</small></b>` : `<b><small>${b ? 'No times yet' : '—'}</small></b>`}</span>` +
      // (Top n % only in the board's top half: last of 121 read 'TOP 100%'.)
      `<span><span>${wk ? 'This week' : 'Your place'}</span>${mine ? `<b><em>#${mine.rank}</em><small>${pct <= 50 ? `top ${pct}%` : `of ${total}`}</small></b>` : `<b><small>${b ? 'No time yet' : '—'}</small></b>`}</span></span>` +
      `<span class="fsw k-scale">${SUBS.map((s) => `<button class="k-opt${s === sub ? ' on' : ''}" data-fm="${s}">${SUB_NAME[s]}</button>`).join('')}</span>`
    E.tabs.querySelectorAll<HTMLElement>('.k-opt').forEach((o) => { o.classList.toggle('on', o.dataset.tab === this.bd.tab); o.style.display = o.dataset.tab === 'near' && !mine ? 'none' : '' })
    E.filt.querySelectorAll<HTMLElement>('.k-opt').forEach((o) => o.classList.toggle('on', (o.dataset.week === '1') === this.bd.week))
    E.filt.style.visibility = this.bd.tab === 'yours' ? 'hidden' : ''
    let h = ''
    if (this.bd.tab === 'yours') h = this.yoursHtml(c, sub, mine, b)
    else if (!b) h = `<div class="bempty">${this.failed(c.id, sub, wk) ? 'The board is out of reach right now. It comes back by itself when the connection does.' : 'Loading the board…'}</div>`
    else if (!rows.length) h = `<div class="bempty">${this.bd.week ? 'No times set here this week yet.' : 'No times here yet. Race it and yours is the record.'}</div>`
    else {
      if (!rows.some((e) => e.player === this.bd.foc)) this.bd.foc = (this.bd.tab === 'near' && mine ? mine.player : rows[0].player)
      const [gold, silver, bronze] = this.host.medalTimes(c.id)
      h = '<div class="bcols"><span>#</span><span>Runner</span><span>Ship</span><span>Time</span><span>Vs you</span><span>Set</span></div>'
      let prev = 0
      for (const e of rows) {
        if (prev && e.rank > prev + 1) h += `<div class="bsep"><span>${tn(e.rank - prev - 1)} more</span></div>`
        prev = e.rank
        const isMe = !!mine && e.player === mine.player, foc = e.player === this.bd.foc
        const sp = O.parseShip(e.ship), t = e.timeMs / 1000, md = tt ? (t <= gold ? 3 : t <= silver ? 2 : t <= bronze ? 1 : 0) : 0
        // (WR only on the record itself — THIS WEEK's first may not hold it; and YOU beside it when it's yours.)
        const fl = (e.rank === 1 && (!wk || this.isRecord(c.id, sub, e)) ? '<span class="ob-flag wr">WR</span>' : '') + (isMe ? '<span class="ob-flag you">You</span>' : '')
        const tail = foc && tt && !isMe ? (e.ghost ? `<span class="gbtn">${K('G')}Race</span>` : '<span class="ng">No ghost</span>') : `<span class="dt">${day(e.at)}</span>`
        h += `<button class="brow2${isMe ? ' me' : ''}${foc ? ' foc' : ''}" data-p="${esc(e.player)}"><span class="rk">${tn(e.rank)}</span><span class="nm"><b>${nm(e.display)}</b>${fl}</span>` +
          `<span class="shp">${this.swatch(sp)}${esc(sp.model)}</span><span class="tm">${md ? this.host.medalSvg(md, 13) : ''}<em>${tn(this.host.fmt(t))}</em></span>` +
          `<span class="g1">${isMe || !mine ? '—' : tn(gapS((e.timeMs - mine.timeMs) / 1000))}</span>${tail}</button>`
      }
    }
    E.body.innerHTML = h
    // (No runner to preview — an empty board: the frame is just the world, without its GHOST PREVIEW caption.)
    E.frame.classList.toggle('noghost', !this.focused())
    this.renderCard(c, sub, mine, b)
    E.foot.innerHTML = this.bd.tab === 'yours'
      ? `${tt && c.id === this.host.here().id && this.host.hasLocalGhost() ? `<span>${K('G')}Race your best</span>` : ''}<span><span class="ks">${K(AR.l)}${K(AR.r)}</span>Tabs</span><span><span class="ks">${K('Q')}${K('E')}</span>Course</span><span>${K('F')}Format</span><span class="rt">${K('Esc')}Back</span>`
      // (An empty board: no runner to step to, no ghost to race — Enter races the course.)
      : `${rows.length ? `<span><span class="ks">${K(AR.u)}${K(AR.d)}</span>Runner</span>` : ''}<span><span class="ks">${K(AR.l)}${K(AR.r)}</span>Tabs</span>${tt && rows.length ? `<span>${K('G')}Race the ghost</span>` : b && !rows.length && !this.bd.week ? `<span>${K('Enter')}Race</span>` : ''}<span>${K('W')}${this.bd.week ? 'All time' : 'This week'}</span><span><span class="ks">${K('Q')}${K('E')}</span>Course</span><span>${K('F')}Format</span><span class="rt">${K('Esc')}Back</span>`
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
        `<div class="gc-row" style="border-bottom:0"><span>Next up</span><span class="v">${nx ? `<span class="gt2">${nm(nx.display)}</span><em>#${nx.rank} · ${tn(((mine!.timeMs - nx.timeMs) / 1000).toFixed(3))} s faster</em>` : `<em>${mine ? (mine.rank === 1 ? 'Nobody: you hold the record' : 'Nobody ahead with a ghost') : b ? 'Race to post a time' : '—'}</em>`}</span></div>` +
        (tt && here && this.host.hasLocalGhost() ? `<button class="gc-go" data-go="me"><span>Race your best</span>${K('G')}</button>` : '')
      return
    }
    const f = this.focused()
    if (!f || f === 'me') {
      // (An empty board said 'Pick a runner on the board.' — there was none to pick.)
      const empty = !!b && !this.list().rows.length
      box.innerHTML = !b ? `<div class="gc-gaps">${this.failed(c.id, sub, this.bd.week) ? 'The board is out of reach right now.' : 'Loading the board…'}</div>`
        : empty ? `<div class="gc-gaps" style="margin-top:4px">${this.bd.week ? 'Nothing this week. W shows all time.' : 'No ghost to chase yet. The first time set here becomes the one others race.'}</div>` +
          (this.bd.week ? '' : `<button class="gc-go" data-go="race"><span>Race ${esc(c.name)}</span>${K('Enter')}</button>`)
        : '<div class="gc-gaps">Pick a runner on the board.</div>'
      return
    }
    const isMe = !!mine && f.player === mine.player, t = f.timeMs / 1000, rec = b?.top[0]
    const [gold, silver, bronze] = this.host.medalTimes(c.id), md = tt ? (t <= gold ? 3 : t <= silver ? 2 : t <= bronze ? 1 : 0) : 0
    const onRec = rec ? (f.timeMs - rec.timeMs) / 1000 : 0
    // (THIS WEEK's first is the week's best, not the record; and with you holding it, '+x on the record' only said the
    //  'x s slower than you' before it again.)
    const wk = this.bd.week, R1 = wk ? "This week's best" : 'The record', r1 = wk ? "this week's best" : 'the record'
    const vsYou = !mine ? '' : f.timeMs === mine.timeMs ? '<b>Tied</b> with you' : `<b>${tn(Math.abs(t - mine.timeMs / 1000).toFixed(3))} s ${f.timeMs < mine.timeMs ? 'faster' : 'slower'}</b> than you`
    const gaps = !mine ? (f.rank === 1 ? `${R1} · no time of yours here yet` : `<b>+${tn(onRec.toFixed(3))}</b> on ${r1} · no time of yours yet`)
      : isMe ? (f.rank === 1 ? `Your best · ${r1}` : `Your best · <b>+${tn(onRec.toFixed(3))}</b> on ${r1}`)
      : f.rank === 1 ? `${R1} · ${vsYou}`
      : mine.rank === 1 ? vsYou
      : `${vsYou} · <b>+${tn(onRec.toFixed(3))}</b> on ${r1}`
    const sp = O.parseShip(f.ship)
    const go = tt && !isMe ? (f.ghost ? `<button class="gc-go" data-go="${esc(f.player)}"><span>Race ${nm(f.display)}</span>${K('G')}</button>` : '<div class="gc-note">No ghost kept for this run</div>')
      : tt && isMe && here && this.host.hasLocalGhost() ? `<button class="gc-go" data-go="me"><span>Race your best</span>${K('G')}</button>` : !tt ? '<div class="gc-note">Ghosts race in Time trial</div>' : ''
    box.innerHTML = `<div class="gc-name"><b class="${isMe ? 'mine' : ''}">${nm(f.display)}</b>${isMe ? '<span class="ob-flag you">You</span>' : ''}<span class="rk">#${f.rank} of ${b?.total ?? 0}</span></div>` +
      `<div class="gc-time">${md ? this.host.medalSvg(md, 18) : ''}<em>${tn(this.host.fmt(t))}</em></div><div class="gc-gaps">${gaps}</div>` +
      `<div class="gc-rows"><div class="gc-row"><span>Ship</span><span class="v">${this.swatch(sp)}<em>${esc(sp.model.charAt(0) + sp.model.slice(1).toLowerCase())}</em></span></div>` +
      `<div class="gc-row"><span>Set</span><span class="v"><em>${day(f.at)}${this.bd.week ? ' · this week' : ''}</em></span></div></div>` + go
  }
  private yoursHtml(c: HostCourse, sub: Sub, mine: O.BoardEntry | null, b: O.Board | null): string {
    const h = this.histOf()
    const runs = (h?.runs ?? []).filter((r) => r.course === c.id && r.sub === sub).sort((a, z) => a.created - z.created)
    const [gold, silver, bronze] = this.host.medalTimes(c.id)
    let chart = ''
    if (runs.length) {
      // (The axis ends at your last run: padded to a day, one run's chart read DEC 31 · DEC 31 · JAN 1 — tomorrow.)
      const W = 1036, t0 = runs[0].created, t1 = Math.max(t0 + 3_600_000, runs[runs.length - 1].created)
      const nx = mine ? this.entries(b).filter((e) => e.rank < mine.rank && e.ghost).pop() : null
      const lo = Math.min(...runs.map((r) => r.timeMs), sub === 'trial' ? gold * 1000 : Infinity, nx?.timeMs ?? Infinity) - 600, hi = Math.max(...runs.map((r) => r.timeMs)) + 600
      const X = (t: number) => 8 + ((t - t0) / (t1 - t0)) * (W - 130), Y = (ms: number) => 8 + ((hi - ms) / (hi - lo)) * 112
      const T = (x: number, y: number, s: string, col: string, a = 'start', w = 600) => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${col}" font-size="12" font-weight="${w}" letter-spacing="1" text-anchor="${a}">${esc(s)}</text>`
      let best = Infinity
      const pbs: [number, number][] = []
      for (const r of runs) if (r.timeMs < best) { best = r.timeMs; pbs.push([r.created, r.timeMs]) }
      let path = `M${X(pbs[0][0]).toFixed(1)} ${Y(pbs[0][1]).toFixed(1)}`
      for (let i = 1; i < pbs.length; i++) path += ` H${X(pbs[i][0]).toFixed(1)} V${Y(pbs[i][1]).toFixed(1)}`
      path += ` H${X(t1).toFixed(1)}`
      const lines: string[] = []
      if (sub === 'trial') { const gy = Y(gold * 1000); lines.push(`<line x1="0" x2="${W - 120}" y1="${gy.toFixed(1)}" y2="${gy.toFixed(1)}" stroke="rgba(255,192,97,.6)" stroke-dasharray="4 4"/>`, T(W - 114, gy + 4, `GOLD ${this.host.fmt(gold)}`, '#ffc061')) }
      if (nx) { const ny = Y(nx.timeMs); lines.push(`<line x1="0" x2="${W - 120}" y1="${ny.toFixed(1)}" y2="${ny.toFixed(1)}" stroke="rgba(143,216,255,.6)" stroke-dasharray="2 4"/>`, T(W - 114, ny + 4, `${short(bare(nx.display), 9)} #${nx.rank}`, '#8fd8ff')) }
      const e = pbs[pbs.length - 1]
      chart = `<svg class="ychart2" viewBox="0 0 ${W} 140" aria-label="Your best over time">` + lines.join('') +
        runs.map((r) => `<rect x="${(X(r.created) - 2).toFixed(1)}" y="${(Y(r.timeMs) - 2).toFixed(1)}" width="4" height="4" fill="rgba(244,239,232,.3)"/>`).join('') +
        `<path d="${path}" fill="none" stroke="#ff6a1a" stroke-width="2"/>` +
        pbs.map(([d, t]) => `<rect x="${(X(d) - 3).toFixed(1)}" y="${(Y(t) - 3).toFixed(1)}" width="6" height="6" fill="#0d0c15" stroke="#ff6a1a" stroke-width="1.5"/>`).join('') +
        T(X(t1) - 8, Y(e[1]) - 10, this.host.fmt(e[1] / 1000), '#f4efe8', 'end') +
        // (A date once each: the middle one only when it falls on a day of its own.)
        T(0, 139, day(t0).toUpperCase(), 'rgba(244,239,232,.5)') +
        (t1 - t0 >= 3 * 86_400_000 && day((t0 + t1) / 2) !== day(t0) && day((t0 + t1) / 2) !== day(t1) ? T(X((t0 + t1) / 2), 139, day((t0 + t1) / 2).toUpperCase(), 'rgba(244,239,232,.5)', 'middle') : '') +
        (day(t1) !== day(t0) ? T(X(t1), 139, day(t1).toUpperCase(), 'rgba(244,239,232,.5)', 'end') : '') +
        // (The first run's label above its line: on it, a long first stretch ran straight through the words.)
        (pbs.length > 1 ? T(X(pbs[0][0]) + 10, Y(pbs[0][1]) - 7, `${this.host.fmt(pbs[0][1] / 1000)} · first run`, 'rgba(244,239,232,.6)', 'start', 500) : '') + '</svg>'
    } else chart = `<div class="bempty" style="padding:24px 0 8px">${this.me ? (h ? 'No runs of yours here yet.' : this.hist.err ? 'Your runs show here when the board is back online.' : 'Loading your runs…') : 'Race a course to start your history.'}</div>`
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
    return `<div class="yrs2"><div class="ob-ylab"><span>Best over time</span><span>${runs.length ? `${tn(runs.length)} run${runs.length === 1 ? '' : 's'} since ${day(first)}${runs.length > 1 ? ` · −${tn(((runs[0].timeMs - bestT) / 1000).toFixed(3))} s` : ''}` : ''}</span></div>${chart}` +
      `<div class="ycols"><div><div class="ob-ylab" style="margin-bottom:6px"><span>Your runs</span><span>latest first</span></div>` +
      (latest.length ? `<div class="hcap"><span>Date</span><span>Time</span><span>Vs best</span><span></span></div>` : `<div class="hrow"><span class="dd" style="grid-column:1/-1">${!h && this.me ? '—' : 'None yet'}</span></div>`) +
      latest.map((r) => `<div class="hrow"><span class="dd">${day(r.created)}</span><span class="t">${tn(this.host.fmt(r.timeMs / 1000))}</span><span class="dd">${r.timeMs === bestT ? '—' : '+' + tn(((r.timeMs - bestT) / 1000).toFixed(3))}</span>` +
        `<span class="f">${r.timeMs === bestT ? '<span class="ob-flag you">Best</span>' : thenBest.has(r.id) ? '<span class="ob-flag">Best then</span>' : ''}</span></div>`).join('') +
      `</div><div><div class="ob-ylab" style="margin-bottom:6px"><span>Achievements here</span><span>${tn(got)} of ${tn(ACH.length)}</span></div>` +
      ACH.map(([k, name, icon]) => { const at = ach[`${c.id}.${k}`]; return `<div class="arow${at ? '' : ' lock'}"><span class="ach${at ? '' : ' lock'}${fresh.has(`${c.id}.${k}`) ? ' new' : ''}"><svg viewBox="0 0 20 20">${icon}</svg></span><b>${name}</b><span class="ad">${at ? day(at) : need(k)}</span></div>` }).join('') +
      '</div></div></div>'
  }

  /** A key while the board is open (titlemenu.ts routes them): true if taken, 'close' to close. */
  key(k: string, shift: boolean): boolean | 'close' {
    const tabs: Tab[] = this.mine(this.list().b) ? ['top', 'near', 'yours'] : ['top', 'yours']
    if (k === 'Escape' || k === 'KeyB') return 'close'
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
  private flip(d: number): void {
    this.nearWhenReady = false
    const cs = this.host.courses()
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
    // (An empty board's Enter — or its card's RACE — did nothing: it races the course, no ghost to chase yet.)
    const { b: lb, rows: lr } = this.list()
    if ((enter || who === 'race') && lb && !lr.length && !this.bd.week) { this.setPick(c.id, null); this.menu.toggleBoard(false); this.host.raceOn(c.i, 'trial'); return }
    const { mine } = this.list()
    let g: GhostInfo | 'me' | null = null
    const f = who === 'me' || this.bd.tab === 'yours' ? 'me' : who ? this.list().rows.find((e) => e.player === who) ?? null : this.focused()
    if (f === 'me' || (f && mine && f.player === mine.player)) g = this.host.hasLocalGhost() && c.id === this.host.here().id ? 'me' : null
    else if (f && f.ghost) g = this.info(f, c.id, 'trial')
    if (!g) return
    this.setPick(c.id, g)
    this.menu.toggleBoard(false)
    this.host.raceOn(c.i, 'trial')
  }
  private wire(): void {
    const E = this.els
    E.panel.addEventListener('click', (ev) => {
      const t = ev.target as HTMLElement, b = t.closest<HTMLElement>('button')
      if (!b) return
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
      const r = (ev.target as HTMLElement).closest<HTMLElement>('.brow2')
      if (!r || r.dataset.p === this.bd.foc || this.root.classList.contains('kb')) return
      const e = this.list().rows.find((x) => x.player === r.dataset.p)
      if (e) this.focus(e)
    })
    E.card.addEventListener('click', (ev) => { const b = (ev.target as HTMLElement).closest<HTMLElement>('[data-go]'); if (b) this.go(false, b.dataset.go) })
  }

  // ───────────────────────── the race ─────────────────────────
  /** Before a race from the menu (START, Enter, a world booted to race): in TIME TRIAL the ghost picked is fetched and run
   *  through the sim first, then the race starts against it. */
  beforeRace(go: () => void): void {
    const c = this.host.here()
    if (this.host.sub() !== 'trial' || this.host.menuMode() !== 'race') { this.host.setGhost(null); go(); return }
    const g = this.chosen(c.id) ?? this.cachedNext(c.id)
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
    const run = { id, course, sub, ticket: null as Promise<O.RunTicket | null> | null, ghost: sub === 'trial' ? ghost?.info ?? null : null, gates: sub === 'trial' ? ghost?.baked.gates ?? null : null, ghostTime: ghost?.baked.time ?? null, prevRank: prev?.rank ?? null, created: false }
    this.run = run
    this.splitShown = -1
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
  /** The line crossed (not a replay): the finish posted with the run's tape — or kept for later — and what it unlocked. */
  raceFinished(id: number, timeS: number, tape: Float32Array, info: O.ReplayInfo & { md: number; assist: number; rivals: string; engine: string }): void {
    const run = this.run
    if (!run || run.id !== id) return
    const timeMs = Math.round(timeS * 1000), course = run.course, sub = run.sub
    const outcome = (async (): Promise<O.Submitted> => {
      const ticket = run.ticket ? await run.ticket : null
      if (!ticket) return { refused: O.lastError()?.code ?? 'offline' }
      return O.submitRun(ticket, timeMs, { ...info, steps: tape }, { rivals: info.rivals, assist: info.assist, engine: info.engine, v: 'web', course, sub })
    })()
    const last = { id, course, sub, timeMs, ghost: run.ghost, outcome, done: null as O.Submitted | null, created: run.created, prevRank: run.prevRank, md: info.md }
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
        // the boards and your history are stale now
        for (const w of [false, true]) this.boards.delete(this.bkey(course, sub, w))
        this.hist.t = 0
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
    for (const id of fresh) { const [c, k] = id.split('.'); const cn = this.host.courses().find((x) => x.id === c)?.name ?? (c === this.host.here().id ? this.host.here().name : c.toUpperCase()); toasts.push(`<b>Unlocked</b>${esc(names[k] ?? k)} · ${esc(cn)}`) }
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
      for (const r of done) for (const w of [false, true]) this.boards.delete(this.bkey(r.course, r.sub, w))
      this.hist.t = 0
      if (this.last?.done && 'queued' in this.last.done) { const r = done.find((x) => x.course === this.last!.course && x.sub === this.last!.sub && x.timeMs === this.last!.timeMs); if (r) { this.last.done = { result: r }; void this.fetchBoard(r.course, r.sub, false).then(() => this.resultsRefresh()) } }
      this.changed()
      this.sendAch()
    })
  }
  /** Each HUD tick in a race: the split vs the ghost at each gate (under TIME), held till the next gate. */
  hud(passed: number, clock: number, finished: boolean): void {
    const run = this.run
    if (!run?.gates || !run.ghost) { if (this.split.classList.contains('on')) { this.split.classList.remove('on'); document.body.classList.remove('gsplit') } return }
    // (passed counts the start line too: the game's own GATE 4/32 chip was this strip's GATE 5, and crossing the start
    //  showed a 'GATE 1' split before gate 1.)
    if (passed === this.splitShown || passed < 2) return
    const gt = run.gates[passed]
    if (gt === undefined) return
    this.splitShown = passed
    const d = clock - gt, el = this.split
    const race = document.getElementById('race')
    if (race) {
      // (The warnings banner — MISSED GATE, WIDE OF THE GATE — hangs just under the strip: it steps below the split.)
      const r = race.getBoundingClientRect()
      document.body.style.setProperty('--gsplit-b', `${Math.round(r.bottom + 48)}px`)
    }
    document.body.classList.add('gsplit')
    el.className = `on ${d > 0 ? 'behind' : 'ahead'}`
    const [a, b, c] = el.children as unknown as HTMLElement[]
    a.textContent = finished ? 'Finish' : `Gate ${passed - 1}`
    b.textContent = `${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(2)}`
    c.textContent = bare(run.ghost.name); c.classList.toggle('long', c.textContent.length > 12)
  }
  /** The ghost off-screen: an arrow at the screen's edge toward it (CSS px), with its name; null: hidden. */
  edgeArrow(at: { x: number; y: number; angle: number } | null): void {
    const run = this.run
    if (!at || !run?.ghost) { if (this.edge.classList.contains('on')) this.edge.classList.remove('on'); return }
    const el = this.edge
    el.classList.add('on')
    const sp = el.lastElementChild as HTMLElement
    // (Its width measured once per name: centred 70 px from the edge, a long name's chip ran off the screen.)
    if (sp.textContent !== bare(run.ghost.name)) { sp.textContent = bare(run.ghost.name); this.edgeW = el.offsetWidth }
    const hw = this.edgeW / 2 + 10
    el.style.left = `${Math.max(hw, Math.min(innerWidth - hw, at.x)).toFixed(0)}px`; el.style.top = `${at.y.toFixed(0)}px`
    const svg = el.firstElementChild as SVGElement
    svg.style.transform = `rotate(${(at.angle - 90).toFixed(0)}deg)`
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
    return `<span class="ned"><button data-rn="-1">${ARRL}</button><span class="w">${esc(O.NAME_WORDS[rn.w])}</span><button data-rn="1">${ARRR}</button><span class="nn">-${rn.n}</span><button class="dice" data-rn="d">${DICE}</button></span>`
  }
  private clearResults(): void {
    const over = document.getElementById('over')
    if (!over) return
    over.classList.remove('oghost', 'ornm')
    const go = over.querySelector<HTMLElement>('.go')
    if (go) { delete go.dataset.og; delete go.dataset.orig }
    document.getElementById('ogline')?.remove()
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
    // (Renaming: SAVE INPUTS out of the way — the rename keys' longer line reached its corner at 1280 × 720.)
    over.classList.toggle('ornm', !!R.renaming)
    const tt = L.sub === 'trial', o = L.done
    const stats = document.getElementById('over-stats')!
    let line = document.getElementById('ogline')
    if (!line) { line = document.createElement('div'); line.id = 'ogline'; line.className = 'ogline'; stats.after(line) }
    const b = this.boards.get(this.bkey(L.course, L.sub, false))?.b ?? null
    const posted = o && 'result' in o ? o.result : null
    const ghost = L.ghost, beat = !!ghost && L.timeMs < ghost.timeMs
    // (GRAND PRIX / DUEL: which board — 'NOW #1 OF 1' under '5TH PLACE' read as a second, contradicting place.)
    const by = ghost ? `<span class="gn">${nm(ghost.name)}</span>&nbsp;by ${tn((Math.abs(ghost.timeMs - L.timeMs) / 1000).toFixed(3))} s · ` : tt ? '' : `${SUB_NAME[L.sub]} board · `
    // the line
    let h: string
    const firstTime = !!posted && !store.get(K_NAMED, false)
    if (!o) h = `${by}Posting…`
    // (GRAND PRIX / DUEL have no ladder to hold the editor: N opened it out of sight, the keys taken by nothing seen. There
    //  it sits in the line.)
    else if (posted && R.renaming && !tt) h = `Your name on the board&nbsp;${this.nameEditor(R.renaming)}`
    else if (posted && (firstTime || R.renaming)) {
      if (!R.renaming) { store.set(K_NAMED, true); R.firstName = O.storedPlayer()?.display ?? '' }
      h = `On the board as&nbsp;<b>${nm(R.firstName || O.storedPlayer()?.display || '')}</b>&nbsp;· ${R.note ? `<span class="er">${R.note}</span>` : `#${posted.rank} of ${posted.total}`} · <span class="lk">${KK('N')}Rename</span>`
    } else if (R.firstName && posted) h = `On the board as&nbsp;<b>${nm(O.storedPlayer()?.display || R.firstName)}</b>&nbsp;· ${R.note ? `<span class="er">${R.note}</span>` : `#${posted.rank} of ${posted.total}`} · <span class="lk">${KK('N')}Rename</span>`
    else if (posted) {
      // (Ranks in plain figures: in the fixed digit cells #1 read '# 1'.)
      const up = posted.improved && L.prevRank && L.prevRank > posted.rank ? `, up ${L.prevRank - posted.rank}` : posted.total === 1 ? ', the only one on it' : ''
      h = `${by}${posted.improved ? `${by ? 'now' : 'Now'}&nbsp;<b>#${posted.rank}</b>&nbsp;of ${posted.total}${up}` : `${by ? 'your' : 'Your'} best stays&nbsp;<b>#${posted.rank}</b>&nbsp;of ${posted.total}`}`
    } else if ('queued' in o) {
      h = `${by}Saved · posts when online`
      // (Tried again while the card is up: back online, the line turns into your place.)
      clearTimeout(this.retryT); this.retryT = window.setTimeout(() => this.flush(), 8000)
    }
    else if ('refused' in o && (o.refused === 'offline' || o.refused === 'network' || o.refused === 'timeout' || o.refused === 'no_player')) h = `${by}Offline · this run stays on this device`
    else if ('refused' in o) h = `${by}Not posted · ${esc(o.refused === 'time_too_fast' ? 'faster than the course allows' : o.refused === 'banned' ? 'this player is banned' : o.refused === 'rate_limited' ? 'too many runs, try again soon' : o.refused === 'time_implausible' ? 'its clock ran ahead of real time' : o.refused.replace(/_/g, ' '))}`
    else h = ''
    if (line.innerHTML !== h) line.innerHTML = h
    if (!tt) {
      // (Renaming: its keys in the hint line. A 'B Board' there too ran into SAVE INPUTS at 1280 × 720 — B still works.)
      const go = over.querySelector<HTMLElement>('.go')
      if (go) {
        if (R.renaming) { go.dataset.orig ??= go.innerHTML; const rh = `<span class="kc">←→</span>WORD <span class="kc">D</span>NEW NAME <span class="kc">ENTER</span>KEEP <span class="kc">ESC</span>CANCEL`; if (go.innerHTML !== rh) go.innerHTML = rh }
        else if (go.dataset.orig !== undefined) { go.innerHTML = go.dataset.orig; delete go.dataset.orig }
      }
      return
    }
    // TIME TRIAL: the headline, the ladder slice, RACE the next ghost
    over.classList.add('oghost')
    if (ghost) document.getElementById('over-h')!.textContent = beat ? 'GHOST BEATEN' : 'GHOST WINS'
    const me = this.mine(b)
    const all = this.entries(b)
    let ladder: { rk: number | null; name: string; t: number; me?: boolean; ghost?: boolean }[] = []
    if (posted && me) {
      const k = all.findIndex((e) => e.player === me.player)
      const near = all.slice(Math.max(0, k - 1), k + 2)
      ladder = near.map((e) => ({ rk: e.rank, name: e.display, t: e.timeMs, me: e.player === me.player, ghost: !!ghost && e.player === ghost.player }))
    } else if (b && !posted) {
      // (Not posted: the board as last seen, you slotted in by this run's time, your place to come.)
      const others = all.filter((e) => e.player !== this.me?.id)
      const k = others.findIndex((e) => e.timeMs > L.timeMs), at = k < 0 ? others.length : k
      const up = others[at - 1], dn = others[at]
      ladder = [...(up ? [{ rk: up.rank, name: up.display, t: up.timeMs, ghost: !!ghost && up.player === ghost.player }] : []), { rk: null, name: O.storedPlayer()?.display || 'You', t: L.timeMs, me: true }, ...(dn ? [{ rk: dn.rank, name: dn.display, t: dn.timeMs, ghost: !!ghost && dn.player === ghost.player }] : [])]
    }
    let tbl = document.getElementById('ores')
    if (!tbl) { tbl = document.createElement('table'); tbl.id = 'ores'; document.getElementById('res')!.after(tbl) }
    const meT = ladder.find((x) => x.me)?.t ?? L.timeMs
    const nameCell = (x: (typeof ladder)[number]) => {
      if (x.me && R.renaming) return `${this.nameEditor(R.renaming)}<span class="oflag you">You</span>`
      return x.me ? `${nm(x.name)}<span class="oflag you">You</span>` : x.ghost ? `<span class="gt">${nm(x.name)}</span><span class="oflag gh">Ghost</span>` : nm(x.name)
    }
    const rows = ladder.map((x) => `<tr class="${x.me ? 'me' : ''}"><td class="rk">${x.rk === null ? '—' : tn(x.rk)}</td><td>${nameCell(x)}</td><td class="tm">${x.me ? tn(this.host.fmt(x.t / 1000)) : tn(gapS((x.t - meT) / 1000))}</td></tr>`).join('')
    if (tbl.innerHTML !== rows) tbl.innerHTML = rows
    // (No board seen yet and nothing posted: no ladder — not an empty table's gap.)
    tbl.style.display = ladder.length ? '' : 'none'
    // the next ghost up: the runner just ahead of you with one (offline: the one cached)
    let next: GhostInfo | null = null
    if (posted && me) { const up = all.filter((e) => e.ghost && e.rank < me.rank && e.player !== me.player); const e = up[up.length - 1]; if (e) next = this.info(e, L.course, 'trial') }
    else if (!posted) { const c = this.cachedNext(L.course); if (c && c.timeMs < L.timeMs) next = c; else if (ghost && !beat) next = ghost }
    if (!next && ghost && !beat) next = ghost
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
    const go = over.querySelector('.go') as HTMLElement
    const goH = R.renaming ? `<span class="kc">${'←→'}</span>WORD <span class="kc">D</span>NEW NAME <span class="kc">ENTER</span>KEEP <span class="kc">ESC</span>CANCEL`
      : `<span class="kc">ENTER</span>${next ? `RACE ${esc(next.name)}` : this.host.hasLocalGhost() ? 'RACE YOUR BEST' : 'RACE AGAIN'} <span class="kc">R</span>RACE AGAIN <span class="kc">B</span>BOARD <span class="kc">ESC</span>KEEP FLYING`
    if (go.dataset.og !== goH) { go.dataset.og = goH; go.innerHTML = goH }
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
          if (p) { R.firstName = p.display; this.me = O.storedPlayer(); for (const e of this.boards.values()) e.t = 0; this.hist.t = 0 }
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

/** What showResults tells the online layer about the card it just drew. */
export interface ResultsCtx { id: number; replay: boolean }

function b64enc(b: Uint8Array): string { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) }
function b64dec(s: string): Uint8Array { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u }
