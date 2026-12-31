// The title menu, sharp (body.ui-k, the default since 2026-12-29). Round 2, "the world rail" (the user's pick after the
// round-2 mockups, R2E in docs/POLISH-2026-12.md): three tiers round a widescreen window that holds the world, the craft
// and the world's name drawn in depth (src/titlename.ts):
//   top    — the world band: every world as a picture (Q … E), the chosen one twice as wide with its line and how much of
//            it you have raced; PARTY, WHAT'S NEW, SETTINGS stacked at its right end.
//   middle — the ship bar, floating over the bottom bar's right end: ‹ SHIP › with its tagline and the PAINT chip; the paint
//            panel seats flush on top of it.
//   bottom — MODE (RACE / HUNT / FREE ROAM, the tick ruler stood on its side) → COURSE (its track map, name, line, distance /
//            gates / your best / gold target) → FORMAT → RIVAL SKILL → START RACE, every value in a fixed slot (arrows never
//            move). HUNT and FREE ROAM: MODE → HOW IT PLAYS → CONTROLS → START.
// Keys / pad: focus starts on START (Enter races from anywhere outside a sheet); Tab / ← → along a tier, ↑ the ship bar, ↑
// again the worlds, ↓ back; ↓ on the course opens its list, ↑ on PAINT the paint panel; Q / E change world; Esc closes. A
// focus ring and the hint that follows it show only after a key or pad press.
// It holds no game state: every change goes through main.ts's own pick functions (MenuActions), which save, preview and
// redraw as the old menu did; main.ts hands it a snapshot (MenuView) on every showCourse().

export type MenuMode = 'race' | 'hunt' | 'free'
export type SubMode = 'race' | 'trial' | 'duel'
export interface MenuWorld { id: string; name: string; blurb: string; raced: number; total: number; fresh: boolean; thumb: string }
export interface MenuCourse {
  /** Its index in COURSES. */
  i: number
  name: string
  /** The blurb as a sentence. */
  line: string
  km: string
  laps: number
  best: string | null
  /** Online: where that best comes from when it isn't the board — 'posting', 'this device'. */
  bestNote?: string
  /** The medal earned there (an SVG), or ''. */
  medal: string
  gold: string
  gates: number
  racers: number
  /** NEXT UP / NEW / 2 LAPS / '' */
  flag: string
}
export interface MenuHow {
  /** The course slot's label (HOW IT PLAYS), its big value and its one line under it. */
  label: string
  value: string
  line: string
  /** The slot's cells: [label, value] — a value '' shows `none`. */
  cells: [string, string][]
  none: string
  /** Its little drawing in the map's place. */
  sketch: 'hunt' | 'free'
  /** The how-it-plays sheet: [term, text] (a term may be ''). */
  rows: [string, string][]
  /** The mode's keys: [[keycaps], what] — shown in the format and rival slots. */
  keys: [string[], string][]
}
export interface MenuPaint { body: number; trim: number; number: string; livery: number; finish: number; flame: number }
export type PaintKey = keyof MenuPaint
export interface MenuView {
  mode: MenuMode
  worlds: MenuWorld[]
  /** The picked world; and the page's own (the one on screen). */
  world: string
  here: string
  courses: MenuCourse[]
  /** Index into courses (−1: none). */
  course: number
  ship: string
  /** The ship's one-line tagline. */
  shipLine: string
  paint: MenuPaint
  sub: SubMode
  /** 0 EASY … 4 IMPOSSIBLE */
  rival: number
  how: MenuHow | null
  party: 'none' | 'host' | 'guest'
  /** In a party (race, duel): its rivals — the host's rule ('None', '4 · Hard', 'Fill · Elite') — shown in the rival slot. */
  partyRivals?: string | null
  /** The online boards (src/onlineui.ts), only when the build has them (VITE_DBU_API): absent, the menu is as it was. */
  online?: MenuOnline | null
}
/** What the online layer adds to the bottom bar: in TIME TRIAL the rival slot is the GHOST you race (a runner off the
 *  board, ← → one at a time); YOUR PLACE under it (every format) opens the board. */
export interface MenuOnline {
  /** TIME TRIAL: the ghost picked — its name and one line (place · gap); null: none to race yet. */
  ghost: { name: string; sub: string; off?: boolean } | null
  /** Your place on this course and format's board; null: no time there yet. */
  place: { rank: number; total: number; offline?: boolean } | null
  /** The LEADERBOARDS bar, bottom-left (every mode): the board B opens — its course, a line (format · record, or why
   *  there's none), and your place there as a chip (HTML; '' hides the chip). off: the line says the boards are offline. */
  bar?: { name: string; line: string; chip: string; off?: boolean } | null
}
/** The opened board (src/onlineui.ts draws it inside the menu): the menu routes keys to it while it is open. */
export interface MenuBoard {
  open(): void
  close(): void
  /** A key while open: true if taken; 'close' to close it. */
  key(k: string, shift: boolean, e?: KeyboardEvent): boolean | 'close'
}
export interface MenuActions {
  mode(m: MenuMode): void
  world(id: string): void
  worldHover(id: string | null): void
  /** browse: stepped through by key (its boot behind the menu waits for the steps to stop). */
  course(i: number, browse: boolean): void
  courseHover(i: number | null): void
  ship(d: number): void
  paint(k: PaintKey, v: number | string): void
  sub(s: SubMode): void
  rival(i: number): void
  start(): void
  /** A course's line, raw (x, z per point), for its track map; null where there's none. */
  route(i: number): { xs: number[]; zs: number[]; loop: boolean } | null
  party(): void
  news(): void
  settings(): void
  /** TIME TRIAL, online: step the ghost through the board (+1: a faster runner). */
  ghost?(d: number): void
}
export interface MenuStatic {
  body: number[]
  trim: number[]
  liveries: readonly string[]
  finishes: readonly string[]
  flames: readonly string[]
  flameCols: string[]
  rivals: string[]
}

/** The world band's and the bottom bar's heights (design px). The band: a 14 px margin over the chosen world (54 px picture
 *  + its two-line plate), the others' pictures 44 px, the tick ruler under them. */
const BAND_H = 124
const BOT_H = 152
/** The ship bar floats this far above the bottom bar's top edge (its own height 56). */
const SHIP_UP = 70
const SUBS: SubMode[] = ['race', 'trial', 'duel']
const SUB_NAME: Record<SubMode, string> = { race: 'Grand prix', trial: 'Time trial', duel: 'Duel' }
const MODES: MenuMode[] = ['race', 'hunt', 'free']
const MODE_NAME: Record<MenuMode, string> = { race: 'Race', hunt: 'Hunt', free: 'Free roam' }

const CSS = /* css */ `
body.ui-k #title { background: none; display: block; padding: 0; }
body.ui-k #title > :where(:not(#tk, #news, #pt-card, #pt-drawer)) { display: none !important; }
/* (In a party, its grid and rules — the old side panel — on the right under the world band.) */
body.ui-k #title.inparty > .howpanel { display: flex !important; position: absolute; right: calc(48px * var(--ks)); top: calc(${BAND_H + 16}px * var(--ks)); width: 384px; transform: scale(var(--ks)); transform-origin: 100% 0;
  flex-direction: column; padding: 4px 16px 14px; background: rgb(13,12,21); border: 1px solid rgba(244,239,232,.32); z-index: 3; }
body.ui-k #title.inparty > .howpanel > :not(#pt-grid-box) { display: none !important; }
body.ui-k #pt-drawer { top: calc(${BAND_H - 1}px * var(--ks)); right: calc(48px * var(--ks)); width: 420px; padding: 18px 22px; gap: 12px; transform: scale(var(--ks)); transform-origin: 100% 0;
  background: rgb(13,12,21); border: 1px solid rgba(244,239,232,.32); }
body.ui-k #pt-drawer .sec, body.ui-k #title.inparty > .howpanel .sec { font-size: 14px; font-weight: 700; letter-spacing: .14em; opacity: 1; }
body.ui-k #pt-drawer .msg { font-size: 14px; letter-spacing: 0; line-height: 1.5; opacity: 1; color: rgba(244,239,232,.72); }
body.ui-k #pt-drawer .row { font-size: 14px; letter-spacing: .08em; } body.ui-k #pt-drawer .row small { font-size: 13px; letter-spacing: 0; }
body.ui-k #pt-drawer button, body.ui-k #pt-grid-box button { height: 32px; padding: 0 14px; font-size: 13px; font-weight: 600; letter-spacing: .1em; border-radius: 0; }
body.ui-k #pt-drawer .pt-showas b { letter-spacing: .1em; }
body.ui-k #pt-grid-box .pt-sum, body.ui-k #pt-grid-box .pt-rule, body.ui-k #pt-grid-box .pt-session, body.ui-k #pt-grid-box .pt-roster { font-size: 13px; letter-spacing: .08em; }
body.ui-k #pt-grid-box .pt-slot b { font-size: 13px; } body.ui-k #pt-grid-box .pt-slot small { font-size: 12px; letter-spacing: .06em; }
body.ui-k #pt-card { left: 50%; top: calc(${BAND_H + 16}px * var(--ks)); }

#tk {
  --go: #ff6a1a; --text: #f4efe8; --soft: rgba(244,239,232,.86); --muted: rgba(244,239,232,.72); --faint: rgba(244,239,232,.5);
  --hair: rgba(244,239,232,.16); --line: rgba(244,239,232,.32); --tickc: rgba(244,239,232,.34);
  --strip: rgba(9,8,16,.95); --panel: rgb(13,12,21); --bandH: ${BAND_H}px; --c: 12px; --ease: cubic-bezier(.2,.8,.2,1);
  position: absolute; left: 0; top: 0; width: var(--kwl); height: var(--khl); transform: scale(var(--ks)); transform-origin: 0 0;
  pointer-events: none; font-family: 'Chakra Petch', system-ui, sans-serif; color: var(--text); text-align: left;
  -webkit-font-smoothing: antialiased; letter-spacing: 0; line-height: normal; user-select: none; -webkit-user-select: none;
}
#tk * { box-sizing: border-box; }
#tk button { all: unset; box-sizing: border-box; cursor: pointer; font-family: inherit; color: inherit; }
#tk button:focus, #tk button:focus-visible { outline: none; }
#tk i, #tk em { font-style: normal; }
#tk .k-ui { pointer-events: auto; }
/* (Tabular figures: Chakra Petch has none, so every digit sits in a fixed .6em cell.) */
#tk .d { display: inline-block; width: .6em; text-align: center; }

/* strips: the world band on top and the bottom bar — both solid — a 1 px rule on their inside edges */
#tk .k-strip { position: absolute; left: 0; width: 100%; background: var(--strip); backdrop-filter: blur(2px); }
#tk .k-strip.t { top: 0; height: var(--bandH); }
#tk .k-strip.b { top: var(--botY); bottom: 0; }
#tk .k-edge { position: absolute; left: 0; width: 100%; height: 1px; background: var(--hair); }
#tk .k-vr { position: absolute; top: calc(var(--botY) + 16px); width: 1px; height: 118px; background: var(--hair); transition: opacity .2s; }
#tk .k-vr.v1 { left: var(--xVr1); } #tk .k-vr.v2 { left: var(--xVr2); }

/* keycaps: sharp outlined squares */
#tk .k-key { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px; padding: 0 5px; flex: none;
  border: 1px solid rgba(244,239,232,.46); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 1; text-transform: uppercase; color: var(--soft); white-space: nowrap; }
#tk .k-key svg { width: 10px; height: 10px; stroke: currentColor; fill: none; stroke-width: 1.6; stroke-linecap: square; }

/* a scale: one 1 px track, a 1 px tick under every option; the chosen one a 3 px orange bar as wide as its label */
#tk .k-scale { position: relative; }
#tk .k-scale::after { content: ""; position: absolute; left: 0; right: 0; height: 1px; background: var(--hair); bottom: var(--trk); }
#tk .k-opt { position: relative; }
#tk .k-opt::after { content: ""; position: absolute; left: 50%; bottom: var(--trk); width: 1px; height: 5px; margin-left: -.5px; background: var(--tickc); transition: height .18s var(--ease), background-color .18s, left .28s var(--ease), right .28s var(--ease); }

/* ───────── the world band: Q · every world · E, the utilities stacked at its right end ───────── */
#tk .k-railwrap { position: absolute; left: var(--m); width: var(--railW); top: 0; height: var(--bandH); display: flex; align-items: flex-end; gap: 12px; padding-bottom: 20px; transition: opacity .25s; }
#tk .k-qe { width: 34px; height: 26px; margin-bottom: 21px; display: flex; align-items: center; justify-content: center; flex: none; }
#tk .k-qe:hover .k-key { color: var(--text); border-color: var(--text); }
#tk .k-rail { flex: 1; min-width: 0; display: flex; align-items: flex-end; gap: 8px; --trk: -10px; }
#tk .k-wcard { --pl: 0px; --pr: 0px; position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; transition: flex-grow .3s var(--ease); }
#tk .k-wcard .th { display: block; width: 100%; height: 44px; background-size: cover; background-position: 50% 62%; filter: saturate(.85) brightness(.8); transition: filter .2s, height .3s var(--ease); }
/* (ORBIT's picture is space — near-black dimmed like the rest: lifted so it reads as a world, its star and planets showing.) */
#tk .k-wcard[data-w="space"] .th, #tk .k-wrow .th[style*="space.jpg"] { filter: saturate(1.05) brightness(1.45) contrast(1.1); }
#tk .k-wcard .pl { display: flex; flex-direction: column; justify-content: center; height: 24px; padding: 0 10px; background: var(--panel); box-shadow: inset 0 1px 0 rgba(244,239,232,.12); white-space: nowrap; overflow: hidden; transition: height .3s var(--ease); }
#tk .k-wcard .l1 { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
#tk .k-wcard .pl b { font-size: 13px; font-weight: 600; letter-spacing: .09em; text-transform: uppercase; color: var(--muted); transition: color .15s; overflow: hidden; text-overflow: ellipsis; }
#tk .k-wcard .nw { font-size: 12px; font-weight: 700; letter-spacing: .1em; color: var(--go); flex: none; }
#tk .k-wcard .l2, #tk .k-wcard .rc { display: none; }
#tk .k-wcard::before { content: ""; position: absolute; inset: 0; z-index: 2; pointer-events: none; box-shadow: inset 0 0 0 1px rgba(244,239,232,.2); transition: box-shadow .2s; }
#tk .k-wcard:hover .th { filter: none; }
#tk .k-wcard:hover .pl b { color: var(--text); }
#tk .k-wcard:hover::before { box-shadow: inset 0 0 0 1px rgba(244,239,232,.45); }
/* the chosen world: twice as wide, lifted above the others, its line and progress on the plate */
#tk .k-wcard.on { flex-grow: 2; }
#tk .k-wcard.on .th { height: 54px; filter: none; }
#tk .k-wcard.on .pl { height: 36px; padding: 0 11px; }
#tk .k-wcard.on .l1 { justify-content: flex-start; }
#tk .k-wcard.on .pl b { font-size: 15px; line-height: 18px; color: var(--text); letter-spacing: .1em; }
#tk .k-wcard.on .rc { display: block; margin-left: auto; font-size: 13px; font-weight: 500; color: var(--muted); flex: none; }
#tk .k-wcard.on .l2 { display: block; font-size: 13px; line-height: 15px; color: var(--soft); overflow: hidden; text-overflow: ellipsis; }
#tk .k-wcard.on::before { box-shadow: inset 0 0 0 1px rgba(244,239,232,.75); }
#tk .k-rail > .k-opt.on::after { left: 0; right: 0; width: auto; margin-left: 0; height: 3px; bottom: calc(var(--trk) - 1px); background: var(--go); }

#tk .k-uvr { position: absolute; left: calc(var(--kwl) - var(--m) - 141px); top: calc(var(--bandH) - 88px); width: 1px; height: 68px; background: var(--hair); }
#tk .k-utils { position: absolute; right: var(--m); top: calc(var(--bandH) - 92px); width: 128px; height: 72px; display: flex; flex-direction: column; justify-content: space-between; transition: opacity .25s; }
#tk .k-util { position: relative; height: 24px; display: flex; align-items: center; gap: 9px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); white-space: nowrap; transition: color .15s; }
#tk .k-util:hover, #tk.kb .k-util.f-util { color: var(--text); }
#tk .k-util svg { width: 15px; height: 15px; flex: none; stroke: currentColor; fill: none; stroke-width: 1.4; stroke-linecap: square; }
#tk .k-util .dot { width: 5px; height: 5px; margin: -8px 0 0 -5px; background: var(--go); flex: none; display: none; }
#tk .k-util.fresh .dot { display: block; }
#tk .k-util .cnt { display: none; min-width: 18px; height: 18px; padding: 0 4px; align-items: center; justify-content: center; background: var(--go); color: #130803; font-size: 12px; font-weight: 700; letter-spacing: 0; }
#tk .k-util.live { color: var(--text); } #tk .k-util.live .cnt { display: inline-flex; }
#tk .k-util.near .dot { display: block; animation: kpulse 1.6s ease-in-out infinite; }
@keyframes kpulse { 50% { opacity: .25; } }
#tk .k-util.hide { display: none; }
/* (PARTY hidden: the two left keep the stack's spacing.) */
#tk .k-utils.two { justify-content: flex-start; gap: 24px; padding-top: 12px; }

/* the game's wordmark: a small tab hanging from the band's left end */
#tk .k-mark { position: absolute; left: 0; top: var(--bandH); padding: 9px 22px 10px var(--m); font-size: 13px; font-weight: 700; letter-spacing: .24em; line-height: 1; color: rgba(244,239,232,.92); background: var(--strip); backdrop-filter: blur(2px); clip-path: polygon(0 0, 100% 0, 100% calc(100% - 9px), calc(100% - 9px) 100%, 0 100%); pointer-events: none; white-space: nowrap; transition: opacity .25s; }
#tk .k-mark b { font-weight: 700; color: var(--go); }
#tk.sheet-open .k-mark { opacity: .3; }
#tk.state-world .k-mark { opacity: 0; }
#tk.kb.r-band .k-mark { opacity: 0; }

/* ───────── the ship bar: floats above the bottom bar's right end; paint seats on top of it ───────── */
#tk .k-shipbar { position: absolute; left: var(--shipL); top: calc(var(--botY) - ${SHIP_UP}px); width: var(--shipW); height: 56px; display: flex; align-items: center; padding: 0 10px 0 18px; isolation: isolate; transition: opacity .25s; }
#tk .k-shipbar::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--line); clip-path: polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,0 100%); }
#tk .k-shipbar::after { content: ""; position: absolute; inset: 1px; z-index: -1; background: rgba(13,12,21,.95); clip-path: polygon(0 0,calc(100% - 9.59px) 0,100% 9.59px,100% 100%,0 100%); }
#tk.state-paint .k-shipbar::before, #tk.state-paint .k-shipbar::after { clip-path: none; }
#tk .k-shipbar > .k-lab { margin-right: 12px; }
#tk .k-sbody { display: flex; align-items: center; height: 56px; flex: none; transition: opacity .25s; }
#tk .k-sbody .k-arr { height: 56px; width: 24px; }
#tk .k-smid { display: flex; flex-direction: column; align-items: center; width: 206px; }
#tk .k-sname { width: 206px; font-size: 19px; letter-spacing: .08em; line-height: 23px; }
#tk .k-stag { display: block; width: 206px; text-align: center; font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; margin-top: 1px; }
#tk .k-sep { width: 1px; height: 34px; background: var(--hair); margin: 0 12px 0 10px; flex: none; }
#tk .k-pstop { margin-left: auto; }
#tk.narrow .k-sbody .k-arr { width: 20px; } #tk.narrow .k-paint .pn { display: none; }

/* ───────── online: the LEADERBOARDS bar — the ship bar's mirror over the bottom bar's left end (its chamfer on the left
   corner), one button: the board B opens, your place on it ───────── */
#tk .k-boardbar { position: absolute; left: var(--m); top: calc(var(--botY) - ${SHIP_UP}px); width: var(--shipW); height: 56px; display: none; align-items: center; padding: 0 14px 0 18px; isolation: isolate; transition: opacity .25s; }
#tk.online .k-boardbar { display: flex; }
#tk .k-boardbar::before { content: ""; position: absolute; inset: 0; z-index: -1; background: var(--line); clip-path: polygon(10px 0,100% 0,100% 100%,0 100%,0 10px); transition: background-color .15s; }
#tk .k-boardbar::after { content: ""; position: absolute; inset: 1px; z-index: -1; background: rgba(13,12,21,.95); clip-path: polygon(9.59px 0,100% 0,100% 100%,0 100%,0 9.59px); }
#tk .k-boardbar > .k-lab { margin-right: 14px; }
#tk .k-bmid { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; }
#tk .k-bname { display: block; max-width: 100%; font-size: 19px; letter-spacing: .08em; line-height: 23px; text-align: left; }
#tk .k-btag { display: block; max-width: 100%; margin-top: 1px; font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-btag.off { color: #e9a14a; }
#tk .k-boardbar > .k-sep { margin: 0 14px 0 12px; }
#tk .k-bplace { display: flex; flex-direction: column; justify-content: space-between; height: 36px; flex: none; margin-right: 14px; }
#tk .k-bplace > span { font-size: 12px; font-weight: 600; letter-spacing: .09em; line-height: 14px; text-transform: uppercase; color: rgba(244,239,232,.58); white-space: nowrap; }
#tk .k-bplace > b { display: flex; align-items: baseline; gap: 6px; height: 20px; font-size: 17px; font-weight: 600; color: var(--text); white-space: nowrap; }
#tk .k-bplace > b small { font-size: 13px; font-weight: 500; color: var(--muted); }
#tk .k-bplace > b.none { align-items: center; font-size: 14px; letter-spacing: .06em; text-transform: uppercase; color: var(--faint); }
#tk .k-boardbar.noplace .k-bplace, #tk .k-boardbar.noplace > .k-sep { display: none; }
#tk .k-boardbar > .k-key { transition: color .15s, border-color .15s; }
#tk .k-boardbar:hover::before { background: rgba(244,239,232,.78); } #tk .k-boardbar:hover::after { background: rgba(26,24,37,.96); }
#tk .k-boardbar::after { transition: background-color .15s; }
#tk .k-boardbar:hover > .k-key, #tk.kb .k-boardbar.f-on > .k-key { color: var(--text); border-color: var(--text); }
#tk.state-paint .k-boardbar { opacity: .35; }
/* (Its focus ring in its own shape — the one chamfer, top-left — not START's two.) */
#tk .k-ring.bb { clip-path: polygon(evenodd,10px 0,100% 0,100% 100%,0 100%,0 10px,10px 0,10.83px 2px,2px 10.83px,2px calc(100% - 2px),calc(100% - 2px) calc(100% - 2px),calc(100% - 2px) 2px,10.83px 2px); }
/* (The course list, HUNT's how-it-plays and the world list reach over it: gone while they're open, as under the board.) */
#tk.state-course .k-boardbar, #tk.state-how .k-boardbar, #tk.state-world .k-boardbar { opacity: 0; pointer-events: none; }

/* labels, rows, values */
#tk .k-lab { height: 18px; display: flex; align-items: center; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); white-space: nowrap; transition: color .2s; }
#tk .k-lab .n { color: var(--soft); }
#tk .k-row { height: 42px; margin-top: 4px; display: flex; align-items: center; }
#tk .k-sub { height: 22px; display: flex; align-items: center; white-space: nowrap; }
#tk .k-val { flex: none; text-align: center; font-weight: 600; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-arr { position: relative; width: 40px; height: 42px; flex: none; display: flex; align-items: center; color: rgba(244,239,232,.62); transition: color .15s; }
#tk .k-arr.l { justify-content: flex-start; } #tk .k-arr.r { justify-content: flex-end; }
#tk .k-arr svg { width: 8px; height: 14px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: square; }
#tk .k-arr:hover, #tk.kb .f-on .k-arr { color: var(--text); }

/* PAINT (in the ship bar): a chamfered outline, its two colours, the number */
#tk .k-paint { position: relative; flex: none; height: 36px; display: flex; align-items: center; gap: 9px; padding: 0 12px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--soft); white-space: nowrap; transition: color .15s; }
#tk .k-paint::before { content: ""; position: absolute; inset: 0; background: rgba(244,239,232,.22); pointer-events: none; transition: background-color .15s;
  clip-path: polygon(evenodd,8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px,8px 0,8.41px 1px,1px 8.41px,1px calc(100% - 1px),calc(100% - 8.41px) calc(100% - 1px),calc(100% - 1px) calc(100% - 8.41px),calc(100% - 1px) 1px,8.41px 1px); }
#tk .k-paint .chips { display: flex; gap: 3px; }
#tk .k-paint .chips i { width: 18px; height: 18px; display: block; box-shadow: inset 0 0 0 1px rgba(255,255,255,.3); }
#tk .k-paint .pn { font-size: 15px; font-weight: 700; letter-spacing: 0; color: var(--text); }
#tk .k-paint .k-go { width: 5px; height: 9px; flex: none; fill: currentColor; opacity: .75; transform: rotate(-90deg); transition: transform .2s var(--ease); }
#tk .k-paint:hover, #tk.state-paint .k-paint, #tk.kb .f-on .k-paint { color: var(--text); }
#tk .k-paint:hover::before, #tk.state-paint .k-paint::before, #tk.kb .f-on .k-paint::before { background: rgba(244,239,232,.78); }
#tk.state-paint .k-paint .k-go { transform: rotate(90deg); }

/* ───────── the bottom bar: mode → course → format → rival skill → start ───────── */
#tk .k-bot { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; transition: opacity .25s; }
#tk .k-stop { position: absolute; top: calc(var(--botY) + 14px); transition: opacity .25s; pointer-events: auto; }
#tk .s-mode { left: var(--xMode); width: 116px; height: 122px; }
#tk .s-course { left: var(--xCourse); width: calc(var(--mapW) + 374px); height: 122px; }
#tk .s-format { left: var(--xFormat); width: var(--fmtW); height: 72px; }
#tk .s-rival { left: var(--xRival); width: 164px; height: 86px; }
#tk .s-keys { left: var(--xFormat); width: calc(var(--xRival) + 164px - var(--xFormat)); height: 86px; display: none; pointer-events: none; }
#tk .s-start { left: var(--xStart); top: calc(var(--botY) + 26px); width: var(--startW); height: 62px; }
#tk .k-stop:not(.s-start):not(.s-keys)::before { content: ""; position: absolute; left: -12px; right: -12px; top: -6px; bottom: -6px; opacity: 0; pointer-events: none; box-shadow: inset 0 0 0 1px rgba(244,239,232,.18); transition: opacity .16s; }
#tk:not(.kb):not(.sheet-open) .k-stop:not(.s-start):not(.s-keys):not(.off):not(.pty):hover::before { opacity: 1; }
#tk .k-stop:hover .k-lab, #tk.kb .f-on .k-lab { color: var(--soft); }
#tk.m-hunt .s-format, #tk.m-hunt .s-rival, #tk.m-free .s-format, #tk.m-free .s-rival, #tk.party:not(.prv) .s-rival { display: none; }
/* (In a party the rival slot shows the host's rivals rule — read-only, so no arrows and no scale: the bar had a gap there.) */
#tk .s-rival.pty .k-arr, #tk .s-rival.pty .k-rscale { display: none; }
#tk .s-rival.pty .k-rval { width: 164px; }
#tk .s-rival.pty .k-rnote { display: block; }
#tk.m-hunt .s-keys, #tk.m-free .s-keys { display: block; }
#tk.nohow .s-course, #tk.nohow .k-vr.v2 { display: none; }

/* mode: the tick ruler stood on its side — the rule on the left, a tick per mode, the 3 px orange bar on the chosen one,
   drawn strongest of the three (it is the first choice) */
#tk .k-mlist { position: relative; margin-top: 6px; display: flex; flex-direction: column; }
#tk .k-mlist::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 1px; background: var(--hair); }
#tk .k-mopt { position: relative; width: 100%; height: 32px; display: flex; align-items: center; padding-left: 16px; font-size: 15px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(244,239,232,.5); white-space: nowrap; transition: color .15s; }
#tk .k-mopt::after { content: ""; position: absolute; left: 0; top: 50%; width: 5px; height: 1px; margin-top: -.5px; background: var(--tickc); transition: width .18s var(--ease), height .18s var(--ease), top .18s var(--ease), background-color .18s; }
#tk .k-mopt.on { color: var(--text); font-size: 16px; font-weight: 700; letter-spacing: .06em; }
#tk .k-mopt.on::after { left: -1px; top: 6px; width: 3px; height: 20px; margin-top: 0; background: var(--go); }
#tk .k-mopt:hover { color: var(--text); }

/* course: the track map, then one left edge for the label, the name, its line and the four cells */
#tk .k-cmap { position: absolute; left: 0; top: 0; width: var(--mapW); height: 122px; display: block; background-color: rgba(244,239,232,.03);
  background-image: linear-gradient(rgba(244,239,232,.05) 1px, transparent 1px), linear-gradient(90deg, rgba(244,239,232,.05) 1px, transparent 1px); background-size: 22px 24.4px; background-position: -1px -1px; }
#tk .k-cmap::before { content: ""; position: absolute; inset: 0; box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); pointer-events: none; transition: box-shadow .15s; }
#tk .k-cmap:hover::before { box-shadow: inset 0 0 0 1px rgba(244,239,232,.45); }
#tk .k-cmap svg { position: absolute; left: 10px; top: 11px; width: calc(var(--mapW) - 20px); height: 100px; overflow: visible; }
#tk .k-cinfo { position: absolute; left: calc(var(--mapW) + 18px); top: 0; width: 356px; }
#tk .k-cinfo .k-lab { gap: 10px; }
#tk .k-cinfo .k-row { margin-top: 2px; height: 40px; }
#tk .k-cbtn { height: 40px; max-width: 276px; margin-left: -8px; display: flex; align-items: center; gap: 12px; padding: 0 8px; flex: none; transition: box-shadow .15s; }
#tk .k-cbtn:hover, #tk.state-course .k-cbtn, #tk.state-how .k-cbtn { box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); }
#tk .k-pager { margin-left: auto; display: flex; }
#tk .k-pager .k-arr { width: 28px; height: 40px; justify-content: center; }
#tk.m-hunt .k-pager, #tk.m-free .k-pager { visibility: hidden; }
#tk .k-flag { height: 20px; display: inline-flex; align-items: center; padding: 0 6px; border: 1px solid rgba(244,239,232,.3); font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--soft); flex: none; }
#tk .k-cname { display: block; max-width: 240px; font-size: 26px; font-weight: 600; letter-spacing: .04em; line-height: 1; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-caret { width: 12px; height: 7px; flex: none; stroke: rgba(244,239,232,.7); fill: none; stroke-width: 1.8; stroke-linecap: square; margin-top: 2px; transition: transform .25s var(--ease); }
#tk .k-cbtn:hover .k-caret { stroke: var(--text); }
#tk .k-ctag { display: block; height: 18px; margin-top: 2px; font-size: 14px; line-height: 18px; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-cells { display: grid; grid-template-columns: 80px 72px 102px 1fr; height: 34px; margin-top: 8px; }
#tk .k-cells.c3 { grid-template-columns: 80px 140px 1fr; }
#tk .k-cells.c2 { grid-template-columns: 96px 1fr; }
#tk .k-cell { display: flex; flex-direction: column; justify-content: space-between; padding-left: 12px; box-shadow: inset 1px 0 0 var(--hair); min-width: 0; }
#tk .k-cell:first-child { padding-left: 0; box-shadow: none; }
#tk .k-cell > span { font-size: 12px; font-weight: 600; letter-spacing: .09em; line-height: 14px; text-transform: uppercase; color: rgba(244,239,232,.58); white-space: nowrap; }
#tk .k-cell > b { display: flex; align-items: center; gap: 6px; height: 20px; font-size: 17px; font-weight: 600; color: var(--text); white-space: nowrap; overflow: hidden; }
#tk .k-cell > b small { font-size: 13px; font-weight: 500; color: var(--muted); }
#tk .k-cell > b.none { font-size: 15px; letter-spacing: .06em; text-transform: uppercase; color: var(--faint); }
#tk .medal { flex: none; display: block; width: 11px; height: 14px; margin: 0; filter: none; }

/* format: all three visible as one scale */
#tk .k-fseg { display: flex; --trk: -8px; }
#tk .k-fseg .k-opt { --pl: 10px; --pr: 10px; height: 42px; display: flex; align-items: center; padding: 0 10px; font-size: 16px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; transition: color .15s; }
#tk.narrow .k-fseg .k-opt { font-size: 15px; }
#tk .k-fseg .k-opt:first-child { padding-left: 0; --pl: 0px; } #tk .k-fseg .k-opt:first-child::after { left: calc(50% - 5px); }
#tk .k-fseg .k-opt:last-child { padding-right: 0; --pr: 0px; } #tk .k-fseg .k-opt:last-child::after { left: calc(50% + 5px); }
#tk .k-fseg .k-opt::before { content: ""; position: absolute; left: 0; right: 0; top: 0; bottom: -12px; }
#tk .k-fseg .k-opt:hover, #tk .k-fseg .k-opt.on { color: var(--text); }
#tk .k-scale > .k-opt.on::after { left: var(--pl, 0px); right: var(--pr, 0px); width: auto; margin-left: 0; height: 3px; bottom: calc(var(--trk) - 1px); background: var(--go); }

/* rival skill: one value, its place on a five-tick scale */
#tk .s-rival .k-arr { width: 28px; }
#tk .k-rval { width: 108px; font-size: 17px; letter-spacing: .08em; }
#tk .k-rscale { display: flex; justify-content: space-between; width: 108px; margin-left: 28px; height: 22px; --trk: 18px; }
#tk .k-rscale .k-opt { width: 1px; height: 22px; }
#tk .k-rscale .k-opt::after { left: 0; }
#tk .k-rscale > .k-opt.on::after { left: -8px; right: auto; width: 17px; }
#tk .k-rscale > .k-opt.on:first-child::after { left: 0; } #tk .k-rscale > .k-opt.on:last-child::after { left: -16px; }
#tk .k-rnote { display: none; width: 164px; text-align: center; font-size: 13px; font-weight: 500; color: var(--muted); }
#tk .s-rival.off .k-lab, #tk .s-rival.off .k-rval { opacity: .45; }
#tk .s-rival.off .k-arr { visibility: hidden; }
#tk .s-rival.off .k-rscale { display: none; } #tk .s-rival.off .k-rnote { display: block; }

/* HUNT / FREE ROAM: the mode's keys take the format and rival slots */
#tk .k-ctl { margin-top: 12px; display: flex; flex-direction: column; gap: 10px; }
#tk .k-ctl .ln { display: flex; align-items: center; gap: 20px; height: 24px; font-size: 14px; font-weight: 500; color: var(--soft); white-space: nowrap; }
#tk .k-ctl .ln > span { display: flex; align-items: center; gap: 8px; }
#tk .k-ctl .ks { display: flex; gap: 3px; }

/* start: the one solid block — cut on two corners */
#tk .k-start { position: relative; width: var(--startW); height: 62px; display: flex; align-items: center; gap: 10px; padding: 0 14px 0 24px;
  background: var(--go); color: #130803; white-space: nowrap; transition: filter .15s;
  clip-path: polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c)); }
#tk .k-start:hover { filter: brightness(1.07); }
#tk .k-start .lbl { flex: 1; min-width: 0; display: flex; flex-direction: column; justify-content: center; }
#tk .k-start .big { font-size: 20px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; overflow: hidden; }
#tk .k-start .sm { font-size: 11px; font-weight: 600; letter-spacing: .04em; line-height: 1.25; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .8; margin-top: 3px; }
#tk .k-start .sm:empty { display: none; }
#tk .k-start .k-key { color: #130803; border-color: rgba(19,8,3,.6); transition: opacity .2s; }
/* (A long label — START FREE ROAM, LAUNCH INTO ORBIT — or a party's line under it takes the keycap's room.) */
#tk .k-start.two .k-key, #tk .k-start.long .k-key { display: none; }
#tk.sheet-open .k-start .k-key { opacity: 0; }

#tk .k-namehit { position: absolute; display: none; pointer-events: auto; }

/* the one focus ring (keys / pad only): 2 px, cut like START, slides between stops */
#tk .k-ring { position: absolute; left: 0; top: 0; opacity: 0; background: rgba(250,246,240,.94);
  clip-path: polygon(evenodd,10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px,10px 0,10.83px 2px,2px 10.83px,2px calc(100% - 2px),calc(100% - 10.83px) calc(100% - 2px),calc(100% - 2px) calc(100% - 10.83px),calc(100% - 2px) 2px,10.83px 2px);
  transition: transform .28s var(--ease), width .28s var(--ease), height .28s var(--ease), opacity .14s; }
#tk.kb .k-ring.show { opacity: 1; }
#tk .k-ring.snap, #tk .k-hint.snap { transition: opacity .14s; }

/* the one hint line: quiet under START at rest; after a key press a tab beside the focused control, on its free side */
#tk .k-hint { position: absolute; left: 0; top: 0; height: 34px; opacity: 0; white-space: nowrap; transition: transform .28s var(--ease), opacity .16s; }
#tk .k-hint .in { height: 100%; display: flex; align-items: center; gap: 18px; padding: 0 14px; font-size: 14px; font-weight: 500; color: var(--soft); }
#tk .k-hint .in > span, #tk .k-foot > span { display: flex; align-items: center; gap: 8px; }
#tk .k-hint .ks, #tk .k-foot .ks { display: flex; gap: 3px; }
#tk.kb .k-hint { padding: 1px 1px 0; background: var(--line); clip-path: polygon(8px 0,calc(100% - 8px) 0,100% 8px,100% 100%,0 100%,0 8px); }
#tk.kb .k-hint .in { background: var(--panel); clip-path: polygon(7.41px 0,calc(100% - 7.41px) 0,100% 7.41px,100% 100%,0 100%,0 7.41px); }
#tk.kb .k-hint.down { padding: 0 1px 1px; clip-path: polygon(0 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,8px 100%,0 calc(100% - 8px)); }
#tk.kb .k-hint.down .in { clip-path: polygon(0 0,100% 0,100% calc(100% - 7.41px),calc(100% - 7.41px) 100%,7.41px 100%,0 calc(100% - 7.41px)); }
#tk.kb .k-hint.show { opacity: 1; }
#tk:not(.kb) .k-hint { height: 24px; }
#tk:not(.kb) .k-hint .in { padding: 0; color: var(--muted); }
#tk:not(.kb) .k-hint .k-key { color: var(--muted); border-color: rgba(244,239,232,.34); }
#tk:not(.kb):not(.sheet-open) .k-hint.show { opacity: 1; }
#tk.sheet-open .k-hint { opacity: 0 !important; }

/* sheets: solid panels with a 1 px rule, grown out of their own slot; far corners cut */
#tk .k-sheet { position: absolute; display: none; background: var(--line); padding: 1px 1px 0; pointer-events: auto;
  clip-path: polygon(var(--c) 0,calc(100% - var(--c)) 0,100% var(--c),100% 100%,0 100%,0 var(--c)); }
#tk .k-sheet > .in { background: var(--panel); clip-path: polygon(11.41px 0,calc(100% - 11.41px) 0,100% 11.41px,100% 100%,0 100%,0 11.41px); }
#tk.state-course .sh-course, #tk.state-how .sh-how, #tk.state-paint .sh-paint, #tk.state-world .sh-world { display: block; }
#tk.state-course .k-stop:not(.s-course), #tk.state-how .k-stop:not(.s-course), #tk.state-course .k-vr, #tk.state-how .k-vr { opacity: .3; }
#tk.state-course .k-shipbar, #tk.state-course .k-railwrap, #tk.state-course .k-utils, #tk.state-how .k-shipbar, #tk.state-how .k-railwrap, #tk.state-how .k-utils { opacity: .4; }
#tk.state-paint .k-bot, #tk.state-paint .k-vr, #tk.state-paint .k-railwrap, #tk.state-paint .k-utils { opacity: .35; }
#tk.state-paint .k-sbody, #tk.state-paint .k-shipbar > .k-lab { opacity: .5; }
#tk.state-world .k-bot, #tk.state-world .k-vr, #tk.state-world .k-shipbar, #tk.state-world .k-utils { opacity: .3; }
#tk.state-course .k-caret, #tk.state-how .k-caret { transform: rotate(180deg); stroke: var(--text); }
@keyframes kgrow { from { transform: translateY(10px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes kdrop { from { transform: translateY(-10px); opacity: 0; } to { transform: none; opacity: 1; } }

#tk .k-shhead { display: flex; align-items: baseline; gap: 12px; height: 52px; padding: 20px 22px 0; }
#tk .k-shhead h3 { margin: 0; font-size: 14px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; white-space: nowrap; }
#tk .k-shhead .k-tag { font-size: 14px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-shhead .raced { margin-left: auto; font-size: 14px; color: var(--muted); white-space: nowrap; }
#tk .k-foot { display: flex; align-items: center; gap: 18px; height: 44px; padding: 0 22px; border-top: 1px solid var(--hair); font-size: 14px; font-weight: 500; color: var(--soft); white-space: nowrap; }
#tk .k-foot .k-key { color: var(--soft); }

/* the course list (and HUNT's / FREE ROAM's how it plays): grown up out of the course slot, as wide as it */
#tk .sh-course, #tk .sh-how { left: calc(var(--xCourse) - 18px); width: calc(var(--mapW) + 410px); bottom: calc(var(--khl) - var(--botY) + 1px); transform-origin: 50% 100%; animation: kgrow .24s var(--ease); }
#tk .k-ccap { display: grid; grid-template-columns: 1fr 110px 90px; height: 30px; align-items: end; padding: 0 22px 6px; border-top: 1px solid var(--hair); font-size: 13px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
#tk .k-ccap span { text-align: right; }
#tk .k-clist { padding: 0 0 6px; }
#tk .k-crow { position: relative; display: grid; grid-template-columns: 1fr 110px 90px; align-items: center; width: 100%; height: 42px; padding: 0 22px;
  font-size: 16px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--soft); }
#tk .k-crow:hover { background: rgba(244,239,232,.04); }
#tk .k-crow .nm { display: flex; align-items: center; gap: 10px; white-space: nowrap; min-width: 0; }
#tk .k-crow .nm .t { overflow: hidden; text-overflow: ellipsis; }
#tk .k-crow .best, #tk .k-crow .km { display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-size: 15px; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--muted); white-space: nowrap; }
#tk .k-crow .best .bn { font-size: 11px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
#tk .k-crow .best.none { font-size: 13px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--faint); }
#tk .k-crow.on { color: var(--text); background: rgba(244,239,232,.06); box-shadow: inset 0 1px 0 var(--hair), inset 0 -1px 0 var(--hair); }
#tk .k-crow.on::before { content: ""; position: absolute; left: 0; top: 11px; width: 2px; height: 20px; background: var(--go); }
#tk .k-crow.on .best, #tk .k-crow.on .km { color: var(--text); }
#tk .k-hlist { padding: 4px 0 8px; border-top: 1px solid var(--hair); }
#tk .k-hrow { display: grid; grid-template-columns: 96px 1fr; gap: 0 8px; padding: 10px 22px; font-size: 15px; line-height: 21px; color: var(--soft); white-space: normal; }
#tk .k-hrow.wide { grid-template-columns: 1fr; }
#tk .k-hrow b { font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); line-height: 21px; }

/* the world list: dropped from the band under the chosen world */
#tk .sh-world { left: var(--wsx, 48px); top: calc(var(--bandH) - 1px); width: 600px; padding: 0 1px 1px; transform-origin: 50% 0; animation: kdrop .22s var(--ease);
  clip-path: polygon(0 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,var(--c) 100%,0 calc(100% - var(--c))); }
#tk .sh-world > .in { padding-top: 8px; clip-path: polygon(0 0,100% 0,100% calc(100% - 11.41px),calc(100% - 11.41px) 100%,11.41px 100%,0 calc(100% - 11.41px)); }
#tk .k-wrow { position: relative; display: grid; grid-template-columns: 96px 1fr auto; column-gap: 18px; align-items: center; width: 100%; height: 64px; padding: 0 22px; }
#tk .k-wrow:hover { background: rgba(244,239,232,.04); }
#tk .k-wrow .th { width: 96px; height: 48px; background-size: cover; background-position: 50% 55%; box-shadow: inset 0 0 0 1px rgba(255,255,255,.18); }
#tk .k-wrow .nm { display: flex; flex-direction: column; gap: 4px; }
#tk .k-wrow .nm b { font-size: 16px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--soft); }
#tk .k-wrow .nm i { font-size: 14px; color: var(--muted); }
#tk .k-wrow .st { font-size: 14px; color: var(--faint); text-align: right; }
#tk .k-wrow .st.has { color: var(--soft); }
#tk .k-wrow .cur { display: inline-block; margin-left: 10px; font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--muted); vertical-align: 1px; }
#tk .k-wrow .cur.new { color: var(--go); }
#tk .k-wrow.sel { background: rgba(244,239,232,.06); box-shadow: inset 0 1px 0 var(--hair), inset 0 -1px 0 var(--hair); }
#tk .k-wrow.sel::before { content: ""; position: absolute; left: 0; top: 22px; width: 2px; height: 20px; background: var(--go); }
#tk .k-wrow.sel .nm b { color: var(--text); } #tk .k-wrow.sel .nm i { color: var(--soft); }
#tk .sh-world .k-foot { margin-top: 8px; }

/* paint: seated flush on top of the ship bar — the same edges, the bar's top rule the seam; one setting a row */
#tk .sh-paint { left: var(--shipL); width: var(--shipW); bottom: calc(var(--khl) - var(--botY) + ${SHIP_UP}px); transform-origin: 50% 100%; animation: kgrow .22s var(--ease);
  clip-path: polygon(0 0,calc(100% - var(--c)) 0,100% var(--c),100% 100%,0 100%); }
#tk .sh-paint > .in { clip-path: polygon(0 0,calc(100% - 11.41px) 0,100% 11.41px,100% 100%,0 100%); }
#tk .sh-paint .k-shhead { height: 46px; padding: 17px 20px 0; }
#tk .k-pcols { padding: 0 0 6px; border-top: 1px solid var(--hair); }
#tk .k-prow { position: relative; display: grid; grid-template-columns: 88px 1fr; align-items: center; height: 44px; padding: 0 12px 0 20px; }
#tk .k-prow.on { background: rgba(244,239,232,.06); }
#tk .k-prow.on::before { content: ""; position: absolute; left: 0; top: 12px; width: 2px; height: 20px; background: var(--go); }
#tk .k-prow .k-lab { height: auto; }
#tk .k-prow.on .k-lab { color: var(--text); }
#tk .k-sw { display: flex; gap: 4px; }
#tk .k-sw button { display: block; width: 30px; height: 30px; padding: 3px; box-shadow: inset 0 0 0 1px transparent; }
#tk .k-sw button::before { content: ""; display: block; width: 100%; height: 100%; background: var(--c); box-shadow: inset 0 0 0 1px rgba(255,255,255,.22); }
#tk .k-sw button.on { box-shadow: inset 0 0 0 2px var(--text); }
#tk .k-sw button:hover:not(.on) { box-shadow: inset 0 0 0 1px rgba(244,239,232,.5); }
#tk .k-cyc { display: flex; align-items: center; }
#tk .k-prow.on .k-arr { color: var(--text); }
#tk .k-cyc .k-arr { width: 30px; height: 40px; }
#tk .k-cyc .k-val { width: 120px; font-size: 16px; letter-spacing: .08em; display: flex; align-items: center; justify-content: center; gap: 9px; }
#tk .k-cyc .k-val > i.fc { width: 9px; height: 9px; display: block; }
#tk .k-pscale { display: flex; gap: 9px; margin-left: 12px; height: 22px; --trk: 4px; }
#tk .k-pscale .k-opt { width: 1px; height: 22px; }
#tk .k-pscale .k-opt::after { left: 0; }
#tk .k-pscale > .k-opt.on::after { left: -3px; right: auto; width: 7px; }
#tk .k-pscale > .k-opt.on:first-child::after { left: 0; } #tk .k-pscale > .k-opt.on:last-child::after { left: -6px; }
#tk .k-num { font-size: 19px !important; font-weight: 700 !important; letter-spacing: 0 !important; }
#tk .sh-paint .k-foot { gap: 16px; padding: 0 20px; }
#tk.narrow .sh-paint .k-foot { gap: 12px; padding: 0 16px; }

/* ───────── online (src/onlineui.ts; #tk.online only): GHOST in the rival slot, YOUR PLACE under it, the board ───────── */
#tk { --gh: #8fd8ff; }
#tk .s-rival.ghost .k-row { height: 38px; }
/* (A runner's name runs to 16 characters: tighter tracking and narrower arrows give it room before it shrinks.) */
#tk .s-rival.ghost .k-rval { width: 124px; font-size: 17px; letter-spacing: .02em; } #tk .s-rival.ghost .k-arr { width: 20px; }
#tk .k-rlab .gdrop { display: inline-flex; margin-left: 8px; }
#tk .k-rlab .gdrop svg { width: 10px; height: 6px; stroke: rgba(244,239,232,.7); fill: none; stroke-width: 1.6; stroke-linecap: square; transition: transform .25s var(--ease); }
#tk.state-board .k-rlab .gdrop svg { transform: rotate(180deg); stroke: var(--text); }
#tk .k-gsub { display: none; width: 164px; height: 22px; line-height: 22px; text-align: center; font-size: 13px; font-weight: 500; color: var(--soft); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-gsub .gk { color: var(--gh); font-weight: 600; }
#tk .k-gsub.off { color: var(--faint); }
#tk .s-rival.ghost .k-rscale, #tk .s-rival.ghost .k-rnote { display: none; } #tk .s-rival.ghost .k-gsub { display: block; }
#tk .s-rival.ghost .k-rlab, #tk .s-rival.ghost .k-rval { cursor: pointer; }
/* (Easier to spot: GHOST in the ghosts' own blue, so the slot reads as something new, not the rival-skill picker.) */
#tk .s-rival.ghost .k-rlab { color: var(--gh); } #tk .s-rival.ghost .k-rlab .gdrop svg { stroke: var(--gh); }
#tk .s-rival.ghost.noghost .k-arr { opacity: .28; pointer-events: none; }
/* (YOUR PLACE in the slot's own label row, right-aligned: under the slot, the keyboard ring round GHOST cut through it — the user.) */
/* (As wide as its words, its right edge on the slot's: a fixed 100 px box drew its hover frame through RIVAL SKILL and GHOST ▾.
    No time there: nothing — 'YOU NO TIME' ran into RIVAL SKILL, and YOUR BEST in the course slot already says it.) */
#tk .k-place { position: absolute; left: calc(var(--xRival) + 164px); top: calc(var(--botY) + 16px); transform: translateX(-100%); height: 18px; display: none; flex-direction: row; justify-content: flex-end; align-items: baseline; gap: 6px; pointer-events: auto; transition: opacity .25s; }
#tk.online.m-race .k-place { display: flex; }
#tk.online.m-race .k-place.empty { display: none; }
#tk .k-place > span { font-size: 12px; font-weight: 600; letter-spacing: .09em; line-height: 18px; text-transform: uppercase; color: rgba(244,239,232,.58); white-space: nowrap; }
#tk .k-place > span.off { color: #e9a14a; }
#tk .k-place > b { display: flex; align-items: baseline; gap: 4px; height: 18px; line-height: 18px; font-size: 14px; font-weight: 700; color: var(--text); white-space: nowrap; }
#tk .k-place > b small { display: none; }
#tk .k-place > b.none { font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
#tk .k-place > b svg { width: 6px; height: 10px; margin-left: 2px; stroke: var(--muted); fill: none; stroke-width: 1.6; align-self: center; }
#tk .k-place::before { content: ""; position: absolute; left: -6px; right: -6px; top: -3px; bottom: -3px; box-shadow: inset 0 0 0 1px rgba(244,239,232,.18); opacity: 0; transition: opacity .16s; }
#tk:not(.kb) .k-place:hover::before { opacity: 1; }
#tk.state-course .k-place, #tk.state-how .k-place, #tk.state-paint .k-place { opacity: .3; }
#tk.state-board .k-bot, #tk.state-board .k-vr, #tk.state-board .k-shipbar, #tk.state-board .k-boardbar, #tk.state-board .k-place, #tk.state-board .k-hint, #tk.state-board .k-ring { visibility: hidden; }
#tk.state-board .k-railwrap, #tk.state-board .k-utils { opacity: .4; }
#tk.state-board .k-mark { opacity: .3; }

/* a guest in a LAN party: the host picks the mode, the world, the course and the format */
#tk.guest .k-mlist, #tk.guest .k-railwrap, #tk.guest .s-course, #tk.guest .s-format { pointer-events: none; opacity: .55; }
#tk.guest .s-course .k-lab::after { content: ' · Host picks'; white-space: pre; color: var(--go); }
@media (prefers-reduced-motion: reduce) { #tk *, #tk *::before, #tk *::after { animation: none !important; transition: none !important; } }
`

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
/** Digits in fixed cells (tabular figures). */
const tn = (s: string | number) => esc(String(s)).replace(/\d/g, (d) => `<i class="d">${d}</i>`)
const K = (s: string) => `<span class="k-key">${s}</span>`
const AR = {
  l: '<svg viewBox="0 0 10 10"><path d="M9 5H1.5M4.5 2L1.5 5l3 3"/></svg>', r: '<svg viewBox="0 0 10 10"><path d="M1 5h7.5M5.5 2l3 3-3 3"/></svg>',
  u: '<svg viewBox="0 0 10 10"><path d="M5 9V1.5M2 4.5l3-3 3 3"/></svg>', d: '<svg viewBox="0 0 10 10"><path d="M5 1v7.5M2 5.5l3 3 3-3"/></svg>',
}
const LR = `<span class="ks">${K(AR.l)}${K(AR.r)}</span>`, UD = `<span class="ks">${K(AR.u)}${K(AR.d)}</span>`, QE = `<span class="ks">${K('Q')}${K('E')}</span>`
const ARRL = '<svg viewBox="0 0 8 14"><path d="M7 1L1.2 7 7 13"/></svg>', ARRR = '<svg viewBox="0 0 8 14"><path d="M1 1l5.8 6L1 13"/></svg>'
const CARET = '<svg class="k-caret" viewBox="0 0 12 7" aria-hidden="true"><path d="M1 1l5 5 5-5"/></svg>'
const MEDAL = '<svg class="medal" width="11" height="14" viewBox="0 0 12 15" aria-hidden="true"><path d="M2.2 0h3l1.6 4.6-2.6 1.6z" fill="#b9782a"/><path d="M9.8 0h-3L5.2 4.6l2.6 1.6z" fill="#e0a043"/><circle cx="6" cy="9.6" r="4.6" fill="#ffc061"/><circle cx="6" cy="9.6" r="2.7" fill="none" stroke="#b9782a" stroke-width="1"/></svg>'
const hexS = (c: number) => '#' + c.toString(16).padStart(6, '0')
/** HUNT's drawing in the map's place: a V-flight of darts, a lancer firing down its nose, an interceptor locking on, the
 *  gold ring you lead your shots on. FREE ROAM's: a wandering line and the crystals along it. (viewBox 200 × 100) */
const SKETCH = {
  hunt: [[30, 50], [46, 38], [46, 62], [62, 26], [62, 74]].map(([x, y]) => `<path d="M${x} ${y} l11 -4.5 -3 4.5 3 4.5z" fill="rgba(244,239,232,.82)"/>`).join('') +
    '<path d="M104 18 l28 -3.5 0 7z" fill="none" stroke="rgba(244,239,232,.75)" stroke-width="1.3"/><path d="M100 18 h-16" stroke="#ff6a1a" stroke-width="1.4" stroke-dasharray="3 3"/>' +
    '<path d="M112 84 l14 -6 0 12z" fill="none" stroke="rgba(244,239,232,.75)" stroke-width="1.3"/><path d="M130 80 L 152 60" stroke="rgba(244,239,232,.42)" stroke-width="1" stroke-dasharray="3 3"/>' +
    '<circle cx="164" cy="50" r="13" fill="none" stroke="#ffc061" stroke-width="1.6"/><path d="M164 31v6M164 63v6M145 50h6M177 50h6" stroke="#ffc061" stroke-width="1.4"/>',
  free: '<path d="M14 78 C 40 86, 52 30, 84 36 S 120 84, 146 66 S 170 18, 192 24" fill="none" stroke="#ff6a1a" stroke-width="1.6" stroke-dasharray="3 4"/>' +
    [[38, 60], [70, 38], [110, 72], [150, 56], [180, 30], [128, 28], [26, 28]].map(([x, y]) => `<path d="M${x} ${y - 6} l5 6 -5 6 -5 -6z" fill="none" stroke="rgba(244,239,232,.75)" stroke-width="1.3"/>`).join('') +
    '<rect x="10" y="74" width="8" height="8" fill="#0d0c15" stroke="#f4efe8" stroke-width="1.4"/>',
}

type Row = 'band' | 'ship' | 'bot'
type Stop = 'mode' | 'course' | 'format' | 'rival' | 'start'
type Sheet = 'course' | 'paint' | 'world' | 'how' | 'board' | null

export class TitleMenu {
  readonly el: HTMLElement
  private v: MenuView | null = null
  /** Keyboard focus: its tier; in the bottom bar the stop (and the one it was on before ↑); in the band the worlds or
   *  the utilities (which one); in the ship bar the ship or PAINT. */
  private st = { row: 'bot' as Row, focus: 'start' as Stop, lastBot: 'start' as Stop, band: 'world' as 'world' | 'utils', util: 0, ship: 'ship' as 'ship' | 'paint' | 'boards',
    sheet: null as Sheet, sel: 0, prow: 0, wsel: 0, kb: false }
  /** A world stepped to by Q / E or ← → on the band, not yet gone to (−1: none): it is gone to once the steps stop. */
  private wpend = -1
  private wT = 0
  /** The paint as the sheet opened (Esc puts it back). */
  private paint0: MenuPaint | null = null
  /** The row the world sheet was opened from. */
  private rowBefore: Row = 'bot'
  private keys: Record<string, string> = {}
  private startHtml = ''
  private lastPt: [number, number] | null = null
  private padPrev: Record<number, boolean> = {}
  private padAxis = { x: 0, y: 0, t: 0 }
  private maps = new Map<string, string>()
  private nameBox: [number, number, number, number] | null = null
  private namePress: [number, number] | null = null
  private s = 1
  private narrow = false
  private m = 48
  private placeT = 0
  private q = <T extends HTMLElement = HTMLElement>(sel: string) => this.el.querySelector(sel) as T
  /** The online board, when the build has one (src/onlineui.ts sets it). */
  board: MenuBoard | null = null

  constructor(private a: MenuActions, private S: MenuStatic) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style)
    const title = document.getElementById('title')!
    this.el = document.createElement('div')
    this.el.id = 'tk'
    this.el.innerHTML = `
      <div class="k-strip t"></div><div class="k-strip b"></div>
      <div class="k-edge" style="top:var(--bandH)"></div><div class="k-edge" style="top:var(--botY)"></div>
      <div class="k-vr v1"></div><div class="k-vr v2"></div>
      <button class="k-namehit" aria-label="All worlds"></button>
      <div class="k-mark" aria-hidden="true">THE DISTANCE BETWEEN <b>US</b></div>
      <nav class="k-railwrap k-ui" aria-label="World">
        <button class="k-qe" data-qe="-1" aria-label="Previous world">${K('Q')}</button>
        <div class="k-rail k-scale" role="radiogroup"></div>
        <button class="k-qe" data-qe="1" aria-label="Next world">${K('E')}</button>
      </nav>
      <div class="k-uvr"></div>
      <div class="k-utils k-ui">
        <button class="k-util" data-u="0"><svg viewBox="0 0 16 16"><circle cx="6" cy="5.5" r="2.3"/><path d="M1.8 13.2c.5-2.4 2.2-3.7 4.2-3.7s3.7 1.3 4.2 3.7"/><path d="M10.6 3.4a2.2 2.2 0 1 1 .3 4.3M11.6 9.6c1.4.3 2.4 1.4 2.7 3.4"/></svg>Party<span class="cnt"></span><span class="dot"></span></button>
        <button class="k-util" data-u="1"><svg viewBox="0 0 16 16"><path d="M8 1.8l1.7 4.3 4.5.3-3.5 2.9 1.1 4.4L8 11.3l-3.8 2.4 1.1-4.4-3.5-2.9 4.5-.3z"/></svg>What's new<span class="dot"></span></button>
        <button class="k-util" data-u="2"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/></svg>Settings</button>
      </div>
      <footer class="k-bot k-ui">
        <div class="k-stop s-mode" data-stop="mode">
          <div class="k-lab">Mode</div>
          <div class="k-mlist" role="radiogroup" aria-label="Mode">${MODES.map((m) => `<button class="k-mopt" role="radio" data-mode="${m}">${MODE_NAME[m]}</button>`).join('')}</div>
        </div>
        <div class="k-stop s-course" data-stop="course">
          <button class="k-cmap" data-sheet="course" aria-label="All courses"><svg class="k-cmsvg" viewBox="0 0 200 100" preserveAspectRatio="xMidYMid meet"></svg></button>
          <div class="k-cinfo">
            <div class="k-lab k-cidx">Course</div>
            <div class="k-row">
              <button class="k-cbtn" data-sheet="course" aria-label="All courses" aria-haspopup="listbox"><span class="k-cname"></span>${CARET}</button>
              <span class="k-pager">
                <button class="k-arr l" data-step="-1" aria-label="Previous course">${ARRL}</button>
                <button class="k-arr r" data-step="1" aria-label="Next course">${ARRR}</button>
              </span>
            </div>
            <span class="k-ctag"></span>
            <div class="k-cells"></div>
          </div>
        </div>
        <div class="k-stop s-format" data-stop="format">
          <div class="k-lab">Format</div>
          <div class="k-row"><div class="k-fseg k-scale" role="radiogroup" aria-label="Format">${SUBS.map((s) => `<button class="k-opt" role="radio" data-sub="${s}">${SUB_NAME[s]}</button>`).join('')}</div></div>
        </div>
        <div class="k-stop s-rival" data-stop="rival">
          <div class="k-lab k-rlab">Rival skill</div>
          <div class="k-row">
            <button class="k-arr l" data-step="-1" aria-label="Easier rivals">${ARRL}</button>
            <span class="k-val k-rval"></span>
            <button class="k-arr r" data-step="1" aria-label="Harder rivals">${ARRR}</button>
          </div>
          <div class="k-sub"><div class="k-rscale k-scale" aria-hidden="true">${S.rivals.map(() => '<i class="k-opt"></i>').join('')}</div><span class="k-rnote">Against your ghost</span><span class="k-gsub"></span></div>
        </div>
        <button class="k-place" data-board="1" aria-label="Your place on the board"><span>You</span><b class="none">No time</b></button>
        <div class="k-stop s-keys"><div class="k-lab">Controls</div><div class="k-ctl"></div></div>
        <div class="k-stop s-start" data-stop="start"><button class="k-start" data-go="1"><span class="lbl"><span class="big">Start race</span><span class="sm"></span></span><span class="k-key">Enter</span></button></div>
      </footer>
      <button class="k-boardbar k-ui" data-board="1" data-sstop="boards" aria-label="Leaderboards"><span class="k-lab">Boards</span><span class="k-bmid"><span class="k-val k-bname"></span><span class="k-btag"></span></span><span class="k-sep"></span><span class="k-bplace"><span>Your place</span><b></b></span><span class="k-key">B</span></button>
      <div class="k-shipbar k-ui">
        <span class="k-lab">Ship</span>
        <div class="k-sbody" data-sstop="ship">
          <button class="k-arr l" data-ship="-1" aria-label="Previous ship">${ARRL}</button>
          <span class="k-smid"><span class="k-val k-sname"></span><span class="k-stag"></span></span>
          <button class="k-arr r" data-ship="1" aria-label="Next ship">${ARRR}</button>
        </div>
        <span class="k-sep"></span>
        <div class="k-pstop" data-sstop="paint"><button class="k-paint" data-sheet="paint" aria-haspopup="dialog">Paint<span class="chips"><i></i><i></i></span><span class="pn"></span><svg class="k-go" viewBox="0 0 5 9" aria-hidden="true"><path d="M0 0l5 4.5L0 9z"/></svg></button></div>
      </div>
      <section class="k-sheet sh-world k-ui" aria-label="All worlds"><div class="in"><div class="k-wlist"></div><div class="k-foot"></div></div></section>
      <section class="k-sheet sh-course k-ui" aria-label="All courses"><div class="in">
        <div class="k-shhead"><h3 class="k-shw"></h3><span class="k-tag k-sht"></span><span class="raced k-shr"></span></div>
        <div class="k-ccap"><i></i><span>Best</span><span>Distance</span></div>
        <div class="k-clist"></div><div class="k-foot"></div>
      </div></section>
      <section class="k-sheet sh-how k-ui" aria-label="How it plays"><div class="in">
        <div class="k-shhead"><h3>How it plays</h3><span class="k-tag k-howt"></span></div>
        <div class="k-hlist"></div><div class="k-foot"></div>
      </div></section>
      <section class="k-sheet sh-paint k-ui" aria-label="Paint"><div class="in">
        <div class="k-shhead"><h3>Paint</h3><span class="k-tag k-ptitle"></span></div>
        <div class="k-pcols"></div><div class="k-foot"></div>
      </div></section>
      <div class="k-ring"></div>
      <div class="k-hint"><div class="in"></div></div>`
    title.appendChild(this.el)
    this.wire()
    // START says what the old one says (START RACE / START HUNT / LOADING … / a party's READY UP — whatever writes it).
    const start = document.getElementById('start')
    if (start) new MutationObserver(() => this.syncStart()).observe(start, { childList: true, characterData: true, subtree: true })
    // PARTY's and WHAT'S NEW's states (live, near, the count, the news dot) follow the old buttons.
    const tb = title.querySelector('.topbtns')
    if (tb) new MutationObserver(() => this.syncUtils()).observe(tb, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], characterData: true })
    addEventListener('resize', () => { this.layout(); if (this.v) this.render(this.v) })
    this.layout()
    // (Measured again once the fonts are in: the hint and the ring are placed by measuring text.)
    void document.fonts?.ready.then(() => { if (this.v) this.render(this.v); this.layout() })
    // (The course's line is first set while the title is still hidden — no width to measure: fitted again when it gets one.)
    const cl = this.q('.k-ctag')
    new ResizeObserver(() => { if (cl.clientWidth && cl.dataset.full) this.fitLine(cl, cl.dataset.full) }).observe(cl)
  }

  /** The 1600 × 900 design scaled to the window: by its height, or its width if that is narrower. Small windows close the
   *  bottom bar up to a 1480-wide canvas (every gap still ≥ 16 px) so text stays ≈ 12 px; extra width goes to the margins,
   *  extra height to the window between the tiers. Every slot has a fixed width; the course's map takes what is left. */
  layout(): void {
    const W = innerWidth, H = innerHeight
    const s0 = Math.min(W / 1600, H / 900)
    const s = (this.s = s0 >= 1 ? s0 : Math.min(W / 1480, H / 820, 1))
    const wl = W / s, hl = H / s, narrow = (this.narrow = wl < 1560)
    const t = document.getElementById('title')!.style
    t.setProperty('--ks', String(s)); t.setProperty('--kwl', `${wl}px`); t.setProperty('--khl', `${hl}px`)
    const G = narrow ? [14, 18, 24, 30] : [17, 24, 30, 40], fmtW = narrow ? 266 : 280, startW = narrow ? 232 : 248, modeW = 116, rivW = 164, utilW = 128
    const fixed = modeW + 2 * G[0] + 1 + 18 + 356 + 2 * G[1] + 1 + fmtW + G[2] + rivW + G[3] + startW
    let m = narrow ? 36 : 48, mapW = wl - 2 * m - fixed
    if (mapW > 200) { mapW = 200; m = (wl - fixed - mapW) / 2 }
    this.m = m
    const botY = hl - BOT_H, xMode = m, xVr1 = m + modeW + G[0], xCourse = xVr1 + 1 + G[0], xVr2 = xCourse + mapW + 374 + G[1], xFormat = xVr2 + 1 + G[1], xRival = xFormat + fmtW + G[2], xStart = xRival + rivW + G[3]
    // (The ship bar sits right of the craft, so the paint panel above it never covers the hull; on small windows it drops
    //  the number from the PAINT chip — the panel shows it — to stay clear of the engines.)
    const shipW = narrow ? 476 : 512
    const V: Record<string, number> = { m, botY, mapW, xMode, xCourse, xFormat, xRival, xStart, xVr1, xVr2, fmtW, startW, railW: wl - 2 * m - utilW - 25, shipW, shipL: wl - m - shipW }
    for (const k in V) this.el.style.setProperty('--' + k, `${V[k].toFixed(2)}px`)
    this.el.classList.toggle('narrow', narrow)
    this.place(true)
  }

  // ───────────────────────── rendering ─────────────────────────
  render(v: MenuView): void {
    this.v = v
    const st = this.st
    // (A stop that isn't there in this mode: back to START.)
    if (!this.order().includes(st.focus)) st.focus = 'start'
    if (!this.order().includes(st.lastBot)) st.lastBot = 'start'
    if (st.sheet === 'course' && v.mode !== 'race') st.sheet = null
    if (st.sheet === 'how' && !v.how) st.sheet = null
    if (this.wpend >= 0 && v.worlds[this.wpend]?.id === v.world) this.wpend = -1
    // modes
    for (const b of this.el.querySelectorAll<HTMLElement>('.k-mopt')) { const on = b.dataset.mode === v.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)) }
    this.renderBand()
    this.renderCourse()
    // ship + paint chip
    this.q('.k-sname').textContent = v.ship
    this.q('.k-stag').textContent = v.shipLine
    const ch = this.el.querySelectorAll<HTMLElement>('.k-paint .chips i')
    ch[0].style.background = hexS(v.paint.body); ch[1].style.background = hexS(v.paint.trim)
    this.q('.k-paint .pn').innerHTML = tn(v.paint.number)
    // format
    for (const b of this.el.querySelectorAll<HTMLElement>('.k-fseg .k-opt')) {
      const on = b.dataset.sub === v.sub; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on))
      // (A party has no TIME TRIAL: no ghost of a race with friends.)
      b.style.display = b.dataset.sub === 'trial' && v.party !== 'none' ? 'none' : ''
    }
    // rival skill (TIME TRIAL has none: the slot says why, its arrows gone) — online, TIME TRIAL's is the ghost you race
    const trial = v.sub === 'trial', gm = this.ghostMode(), pty = v.party !== 'none' && !!v.partyRivals
    this.q('.s-rival').classList.toggle('off', trial && !gm && !pty)
    this.q('.s-rival').classList.toggle('ghost', gm)
    this.q('.s-rival').classList.toggle('pty', pty)
    const note = pty ? (v.sub === 'duel' ? 'Head to head' : v.party === 'guest' ? 'Set by the host' : 'Set in party rules') : 'Against your ghost'
    if (this.q('.k-rnote').textContent !== note) this.q('.k-rnote').textContent = note
    if (pty) {
      if (this.q('.k-rlab').textContent !== 'Rivals') this.q('.k-rlab').textContent = 'Rivals'
      this.q('.k-rval').textContent = v.partyRivals!
    } else if (gm) {
      const g = v.online!.ghost
      const lab = `Ghost<span class="gdrop"><svg viewBox="0 0 10 6"><path d="M1 1l4 4 4-4"/></svg></span>`
      if (this.q('.k-rlab').innerHTML !== lab) this.q('.k-rlab').innerHTML = lab
      this.q('.k-rval').textContent = g ? g.name.replace(/#\d+$/, '') : 'No ghost' // (the #tag only tells twins apart: the board shows it)
      const gs = this.q('.k-gsub'), sub = g ? g.sub : 'No times yet'
      if (gs.innerHTML !== sub) gs.innerHTML = sub
      gs.classList.toggle('off', !g || !!g.off)
      // (No ghost to step to: its ‹ › dimmed, as a slot that has nothing to change.)
      this.q('.s-rival').classList.toggle('noghost', !g || !!g.off)
    } else {
      if (this.q('.k-rlab').textContent !== 'Rival skill') this.q('.k-rlab').textContent = 'Rival skill'
      this.q('.k-rval').textContent = trial ? '—' : this.S.rivals[v.rival] ?? ''
    }
    this.el.querySelectorAll('.k-rscale .k-opt').forEach((t, i) => t.classList.toggle('on', i === v.rival))
    // YOUR PLACE (online): on this course and format's board
    if (v.online) {
      const pl = v.online.place, b = this.q('.k-place > b')
      // (The rank in plain figures: in the fixed digit cells #1 read '# 1'.)
      const h = pl ? `#${pl.rank} <small>of ${pl.total}</small><svg viewBox="0 0 6 10"><path d="M1 1l4 4-4 4"/></svg>` : 'No time'
      if (b.innerHTML !== h) b.innerHTML = h
      b.classList.toggle('none', !pl)
      // (offline: the place from the board kept before — YOU in amber, the LEADERBOARDS bar saying 'Offline · as of'; the word
      //  OFFLINE itself ran into GHOST ▾ and RIVAL SKILL in the slot's label row)
      const lab = this.q('.k-place > span')
      if (lab.textContent !== 'You') lab.textContent = 'You'
      lab.classList.toggle('off', !!pl?.offline)
      this.q('.k-place').setAttribute('aria-label', pl?.offline ? 'Your place on the board as kept (offline)' : 'Your place on the board')
      this.q('.k-place').classList.toggle('empty', !pl)
    }
    // the LEADERBOARDS bar (online, every mode)
    const bar = this.barOn() ? v.online!.bar! : null
    if (bar) {
      const nm = this.q('.k-bname')
      if (nm.textContent !== bar.name) { nm.textContent = bar.name; this.shrink(nm, 19, 15) }
      const tg = this.q('.k-btag')
      if (tg.innerHTML !== bar.line) { tg.innerHTML = bar.line; this.shrink(tg, 13, 11.5) }
      tg.classList.toggle('off', !!bar.off)
      const pb = this.q('.k-bplace > b'), ph = bar.chip || ''
      if (pb.innerHTML !== ph) pb.innerHTML = ph
      pb.classList.toggle('none', !/\d/.test(ph))
      this.q('.k-boardbar').classList.toggle('noplace', !ph)
      this.q('.k-boardbar').setAttribute('aria-label', `Leaderboards: ${bar.name}`)
    }
    // the mode's keys (HUNT, FREE ROAM): two lines, the first three on the first
    if (v.how) {
      const ks = v.how.keys.map(([k, w]) => `<span><span class="ks">${k.map((x) => K(esc(x))).join('')}</span>${esc(w)}</span>`)
      const ck = ks.join('')
      if (this.keys.ctl !== ck) { this.keys.ctl = ck; this.q('.k-ctl').innerHTML = `<div class="ln">${ks.slice(0, 3).join('')}</div>` + (ks.length > 3 ? `<div class="ln">${ks.slice(3).join('')}</div>` : '') }
    }
    this.syncStart(); this.syncUtils()
    this.renderSheets()
    this.fit()
    this.paintState()
  }

  /** The world band: a picture per world; the chosen one (or the one stepped to) twice as wide with its line. */
  private renderBand(): void {
    const v = this.v!
    const on = this.wpend >= 0 ? this.wpend : v.worlds.findIndex((w) => w.id === v.world)
    const wk = v.worlds.map((w) => w.id + w.name + w.raced + '/' + w.total + (w.fresh ? '*' : '')).join()
    const rail = this.q('.k-rail')
    if (this.keys.worlds !== wk) {
      this.keys.worlds = wk
      rail.innerHTML = v.worlds.map((w) => `<button class="k-wcard k-opt" role="radio" data-w="${esc(w.id)}" aria-label="${esc(w.name)}"><span class="th" style="background-image:${w.thumb}"></span>` +
        `<span class="pl"><span class="l1"><b>${esc(w.name)}</b>${w.fresh ? '<span class="nw">NEW</span>' : ''}${w.total ? `<span class="rc">${tn(w.raced)} / ${tn(w.total)} raced</span>` : ''}</span><span class="l2">${esc(w.blurb)}</span></span></button>`).join('')
    }
    rail.querySelectorAll('.k-wcard').forEach((b, i) => { b.classList.toggle('on', i === on); b.setAttribute('aria-checked', String(i === on)) })
  }

  /** The course slot: the picked course (or the one the open list points at) — its map, name, line and cells; in HUNT and
   *  FREE ROAM how it plays. */
  private renderCourse(): void {
    const v = this.v!, st = this.st
    const cells = (list: [string, string, string?][]) => {
      const box = this.q('.k-cells')
      box.className = `k-cells c${list.length}`
      box.innerHTML = list.map(([l, b, cls]) => `<span class="k-cell"><span>${esc(l)}</span><b${cls ? ` class="${cls}"` : ''}>${b}</b></span>`).join('')
    }
    const svg = this.q('.k-cmsvg')
    if (v.mode === 'race') {
      const idx = st.sheet === 'course' ? st.sel : v.course
      const c = v.courses[idx]
      if (!c) { this.q('.k-cname').textContent = ''; this.q('.k-ctag').textContent = ''; this.q('.k-cidx').textContent = 'Course'; cells([]); svg.innerHTML = ''; return }
      const nm = this.q('.k-cname')
      if (nm.textContent !== c.name) { nm.textContent = c.name; this.shrink(nm, 26, 19) }
      this.q('.k-cidx').innerHTML = `<span>Course <span class="n">${tn(idx + 1)}</span> of ${tn(v.courses.length)}</span>${c.flag ? `<span class="k-flag">${esc(c.flag)}</span>` : ''}`
      this.fitLine(this.q('.k-ctag'), c.line)
      cells([
        ['Distance', `<em>${tn(c.km)}</em><small>km</small>`],
        ['Gates', `<em>${tn(c.gates)}</em>`],
        // (Online, a best that isn't the board's says so in its label: POSTING, THIS DEVICE.)
        [c.bestNote ? esc(c.bestNote) : 'Your best', c.best ? `${c.medal}<em>${tn(c.best)}</em>` : '<em>No time</em>', c.best ? '' : 'none'],
        ['Gold target', `${MEDAL}<em>${tn(c.gold)}</em>`],
      ])
      const mk = 'c' + c.i
      if (svg.dataset.k !== mk) { svg.dataset.k = mk; svg.innerHTML = this.mapSvg(c) }
      this.q('.k-cbtn').setAttribute('aria-label', 'All courses'); this.q('.k-cmap').setAttribute('aria-label', 'All courses')
    } else if (v.how) {
      const h = v.how
      this.q('.k-cidx').innerHTML = `<span>${esc(h.label)}</span>`
      const nm = this.q('.k-cname')
      if (nm.textContent !== h.value) { nm.textContent = h.value; this.shrink(nm, 26, 19) }
      this.fitLine(this.q('.k-ctag'), h.line)
      cells(h.cells.map(([l, x]) => [l, x ? `<em>${tn(x)}</em>` : `<em>${esc(h.none)}</em>`, x ? '' : 'none']))
      const mk = 's' + h.sketch
      if (svg.dataset.k !== mk) { svg.dataset.k = mk; svg.innerHTML = SKETCH[h.sketch] }
      this.q('.k-cbtn').setAttribute('aria-label', 'How it plays'); this.q('.k-cmap').setAttribute('aria-label', 'How it plays')
    }
  }

  private renderSheets(): void {
    const v = this.v!, st = this.st
    // course list
    const w = v.worlds.find((x) => x.id === v.world)
    this.q('.k-shw').textContent = w?.name ?? ''
    this.q('.k-sht').textContent = w?.blurb ?? ''
    this.q('.k-shr').innerHTML = `${tn(v.courses.filter((c) => c.best).length)} of ${tn(v.courses.length)} raced`
    // (Built whole only when what they show changes — a click's button must not be swapped out under the pointer; moving
    //  the selection only moves classes: select().)
    if (st.sheet === 'course') {
      st.sel = Math.min(Math.max(0, st.sel), v.courses.length - 1)
      const ck = JSON.stringify(v.courses)
      if (this.keys.courses !== ck) {
        this.keys.courses = ck
        this.q('.k-clist').innerHTML = v.courses.map((k, i) => `<button class="k-crow" data-c="${i}">` +
          `<span class="nm"><span class="t">${esc(k.name)}</span>${k.flag ? `<span class="k-flag">${esc(k.flag)}</span>` : ''}</span>` +
          `<span class="best${k.best ? '' : ' none'}">${k.best ? `${k.bestNote ? `<small class="bn">${esc(k.bestNote)}</small>` : ''}${k.medal}<span>${tn(k.best)}</span>` : 'No time'}</span><span class="km"><span>${tn(k.km)} km</span></span></button>`).join('')
      }
    }
    // how it plays
    if (v.how) {
      this.q('.k-howt').textContent = v.how.value
      const hk = JSON.stringify(v.how.rows)
      if (this.keys.how !== hk) { this.keys.how = hk; this.q('.k-hlist').innerHTML = v.how.rows.map(([t, d]) => t ? `<div class="k-hrow"><b>${esc(t)}</b><span>${d}</span></div>` : `<div class="k-hrow wide"><span>${d}</span></div>`).join('') }
    }
    // world list
    if (st.sheet === 'world') {
      const wk = JSON.stringify(v.worlds) + v.here
      if (this.keys.wsheet !== wk) {
        this.keys.wsheet = wk
        this.q('.k-wlist').innerHTML = v.worlds.map((x, i) => `<button class="k-wrow" data-wi="${i}"><span class="th" style="background-image:${x.thumb}"></span>` +
          `<span class="nm"><b>${esc(x.name)}${x.id === v.here ? '<span class="cur">CURRENT</span>' : x.fresh ? '<span class="cur new">NEW</span>' : ''}</b><i>${esc(x.blurb)}</i></span>` +
          `<span class="st${x.raced ? ' has' : ''}">${x.total ? `${tn(x.raced)} of ${tn(x.total)} raced` : ''}</span></button>`).join('')
      }
    }
    // paint
    if (st.sheet === 'paint') {
      const pk = JSON.stringify(v.paint) + v.ship
      if (this.keys.paint !== pk) { this.keys.paint = pk; this.renderPaint() }
    }
    this.select()
  }

  /** The sheets' selection and their key line (classes and text only). */
  private select(): void {
    const st = this.st
    this.el.querySelectorAll('.k-crow').forEach((r, i) => r.classList.toggle('on', i === st.sel))
    this.el.querySelectorAll('.k-wrow').forEach((r, i) => r.classList.toggle('sel', i === st.wsel))
    this.el.querySelectorAll('.k-prow').forEach((r, i) => r.classList.toggle('on', i === st.prow))
    const foot = this.hintFor()
    for (const f of this.el.querySelectorAll('.k-sheet .k-foot')) if (f.innerHTML !== foot) f.innerHTML = foot
  }

  private renderPaint(): void {
    const v = this.v!, P = v.paint, S = this.S
    this.q('.k-ptitle').textContent = `${v.ship[0] + v.ship.slice(1).toLowerCase()}, shown live on the craft`
    const sw = (k: 'body' | 'trim', list: number[]) => `<div class="k-sw">${list.map((c, j) => `<button style="--c:${hexS(c)}" class="${c === P[k] ? 'on' : ''}" data-pk="${k}" data-pv="${j}" aria-label="${hexS(c)}"></button>`).join('')}</div>`
    const cyc = (k: PaintKey, names: readonly string[], cur: number, cols?: string[]) => `<div class="k-cyc"><button class="k-arr l" data-pk="${k}" data-pd="-1">${ARRL}</button><span class="k-val">${cols ? `<i class="fc" style="background:${cols[cur]}"></i>` : ''}${esc(names[cur] ?? '')}</span><button class="k-arr r" data-pk="${k}" data-pd="1">${ARRR}</button>` +
      `<span class="k-pscale k-scale">${names.map((_n, j) => `<i class="k-opt${j === cur ? ' on' : ''}"></i>`).join('')}</span></div>`
    const rows: [string, string][] = [
      ['Body', sw('body', S.body)], ['Trim', sw('trim', S.trim)],
      ['Number', `<div class="k-cyc"><button class="k-arr l" data-pk="number" data-pd="-1">${ARRL}</button><span class="k-val k-num"><span>${tn(P.number)}</span></span><button class="k-arr r" data-pk="number" data-pd="1">${ARRR}</button></div>`],
      ['Livery', cyc('livery', S.liveries, P.livery)], ['Finish', cyc('finish', S.finishes, P.finish)], ['Exhaust', cyc('flame', S.flames, P.flame, S.flameCols)],
    ]
    this.q('.k-pcols').innerHTML = rows.map(([l, b], i) => `<div class="k-prow${i === this.st.prow ? ' on' : ''}" data-pr="${i}"><span class="k-lab">${l}</span>${b}</div>`).join('')
  }

  /** A course's track map from its own line, seen from above: turned so its long axis runs left to right (a point-to-point
   *  course starts on the left), fitted to the tile; a straight course's bends drawn up to 2× across so they read. A tick
   *  across the line at every gate of a lap, the start a hollow square, the finish a chequered one. (viewBox 200 × 100) */
  private mapSvg(k: MenuCourse): string {
    const key = `${k.i}|${k.gates}|${k.laps}`
    const hit = this.maps.get(key)
    if (hit) return hit
    const r = this.a.route(k.i)
    if (!r || r.xs.length < 2) return ''
    // (Thinned to ~300 points: enough for any bend at this size.)
    const N0 = r.xs.length, step = Math.max(1, Math.floor(N0 / 300)), xs: number[] = [], zs: number[] = []
    for (let i = 0; i < N0; i += step) { xs.push(r.xs[i]); zs.push(r.zs[i]) }
    if ((N0 - 1) % step) { xs.push(r.xs[N0 - 1]); zs.push(r.zs[N0 - 1]) }
    const n = xs.length
    let mx = 0, mz = 0
    for (let i = 0; i < n; i++) { mx += xs[i]; mz += zs[i] }
    mx /= n; mz /= n
    // (The long axis: start → finish for a point-to-point line, the principal axis for a loop.)
    let ax: number, az: number
    if (!r.loop) { ax = xs[n - 1] - xs[0]; az = zs[n - 1] - zs[0] }
    else { let sxx = 0, szz = 0, sxz = 0; for (let i = 0; i < n; i++) { const x = xs[i] - mx, z = zs[i] - mz; sxx += x * x; szz += z * z; sxz += x * z } const th = 0.5 * Math.atan2(2 * sxz, sxx - szz); ax = Math.cos(th); az = Math.sin(th) }
    const L = Math.hypot(ax, az) || 1; ax /= L; az /= L
    const u: number[] = [], w: number[] = []
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity
    for (let i = 0; i < n; i++) { const x = xs[i] - mx, z = zs[i] - mz; u.push(x * ax + z * az); w.push(-x * az + z * ax); u0 = Math.min(u0, u[i]); u1 = Math.max(u1, u[i]); w0 = Math.min(w0, w[i]); w1 = Math.max(w1, w[i]) }
    const du = Math.max(1, u1 - u0)
    let dw = Math.max(1, w1 - w0)
    const kx = Math.min(180 / du, 80 / dw)
    let ky = r.loop ? kx : Math.max(kx, Math.min(kx * 6, 46 / dw))
    // (A near-straight line across at up to 6× its true scale, filling about half the box: at 2× (a fifth of it) THE SPRINT
    //  was 'a thin squiggle in a mostly empty square' — the blind critic. A schematic, not a survey.)
    // (Drawn across at more than true scale, a weave's small wiggles read as a zigzag: the across offsets eased a little.)
    if (ky > kx * 1.2) {
      for (let pass = 0; pass < 8; pass++) for (let i = 1; i < n - 1; i++) w[i] = (w[i - 1] + 2 * w[i] + w[i + 1]) / 4
      w0 = Math.min(...w); w1 = Math.max(...w); dw = Math.max(1, w1 - w0)
      ky = Math.max(kx, Math.min(kx * 6, 46 / dw))
    }
    const P = (i: number): [number, number] => [100 + (u[i] - (u0 + u1) / 2) * kx, 50 - (w[i] - (w0 + w1) / 2) * ky]
    const pts = Array.from({ length: n }, (_, i) => P(i))
    let s = `<path d="M${pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')}${r.loop ? ' Z' : ''}" fill="none" stroke="#ff6a1a" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="square"/>`
    // gates: evenly along the drawn line (a lap's worth on a loop raced more than once), each a tick across it
    const arc = [0]
    for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    const A = arc[n - 1], g = Math.min(60, Math.max(0, Math.round(k.gates / Math.max(1, k.laps))))
    let j = 0
    for (let q = 1; q <= g; q++) {
      const at = (q / (g + 1)) * A
      while (j < n - 2 && arc[j + 1] < at) j++
      const t = (at - arc[j]) / Math.max(1e-6, arc[j + 1] - arc[j]), p = pts[j], p2 = pts[j + 1]
      const x = p[0] + (p2[0] - p[0]) * t, y = p[1] + (p2[1] - p[1]) * t
      let nx = -(p2[1] - p[1]), ny = p2[0] - p[0]; const m = Math.hypot(nx, ny) || 1; nx /= m; ny /= m
      s += `<line x1="${(x - nx * 3.6).toFixed(2)}" y1="${(y - ny * 3.6).toFixed(2)}" x2="${(x + nx * 3.6).toFixed(2)}" y2="${(y + ny * 3.6).toFixed(2)}" stroke="rgba(244,239,232,.55)" stroke-width="1.3"/>`
    }
    const [sx, sy] = pts[0], [ex, ey] = pts[n - 1]
    s += `<rect x="${(sx - 4).toFixed(1)}" y="${(sy - 4).toFixed(1)}" width="8" height="8" fill="#0d0c15" stroke="#f4efe8" stroke-width="1.4"/>`
    if (!r.loop) s += `<rect x="${(ex - 5).toFixed(1)}" y="${(ey - 5).toFixed(1)}" width="10" height="10" fill="#f4efe8"/><rect x="${(ex - 5).toFixed(1)}" y="${(ey - 5).toFixed(1)}" width="5" height="5" fill="#0d0c15"/><rect x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" width="5" height="5" fill="#0d0c15"/>`
    this.maps.set(key, s)
    return s
  }

  private shrink(el: HTMLElement | null, max: number, min: number): void {
    if (!el) return
    el.style.fontSize = max + 'px'
    let fs = max
    while (el.scrollWidth > el.clientWidth && fs > min) { fs -= 0.5; el.style.fontSize = fs + 'px' }
  }
  /** Long values shrink to their slot (down to a floor), so nothing runs under an arrow. */
  private fit(): void {
    const f = (sel: string, max: number, min: number) => this.shrink(this.q(sel), max, min)
    f('.k-cname', 26, 19); f('.k-sname', 19, 16); f('.k-stag', 13, 12); if (this.barOn()) f('.k-bname', 19, 15); f('.k-rval', 17, this.q('.s-rival').classList.contains('ghost') ? 12.5 : 15)
    // (START: a label too long beside its keycap gives the keycap's room up first, then shrinks.)
    const sb = this.q('.k-start'), big = this.q('.k-start .big')
    sb.classList.remove('long'); f('.k-start .big', 20, 17)
    if (big.scrollWidth > big.clientWidth + 1) { sb.classList.add('long'); f('.k-start .big', 20, 14) }
  }

  private syncStart(): void {
    const src = document.getElementById('start')
    if (!src) return
    const h = src.innerHTML
    if (h === this.startHtml) return
    this.startHtml = h
    const sm = src.querySelector('small')
    let big = (src.childNodes[0]?.textContent ?? src.textContent ?? '').trim(), small = sm ? sm.innerHTML : ''
    // (LOADING THE LONG DRAG… — the name under it, the block's width kept.)
    const m = /^LOADING (.+)$/.exec(big)
    if (m) { big = 'Loading'; small = esc(m[1]) }
    this.q('.k-start .big').textContent = big
    this.q('.k-start .sm').innerHTML = small
    this.q('.k-start').classList.toggle('two', !!small)
    this.fit()
  }

  private syncUtils(): void {
    const pt = document.getElementById('pt-btn'), news = document.getElementById('open-news')
    const u = this.el.querySelectorAll<HTMLElement>('.k-util')
    u[0].classList.toggle('hide', !pt)
    this.q('.k-utils').classList.toggle('two', !pt)
    if (pt) {
      u[0].classList.toggle('live', pt.classList.contains('live'))
      u[0].classList.toggle('near', pt.classList.contains('near') && !pt.classList.contains('live'))
      const n = pt.querySelector('i')?.textContent ?? ''
      const cnt = u[0].querySelector('.cnt')!; if (cnt.textContent !== n) cnt.textContent = n
    }
    u[1].classList.toggle('fresh', !!news?.classList.contains('fresh'))
  }

  // ───────────────────────── state ─────────────────────────
  /** Online, TIME TRIAL: the rival slot is the ghost you race. */
  private ghostMode(): boolean { const v = this.v; return !!v?.online && v.mode === 'race' && v.sub === 'trial' && v.party === 'none' }
  /** Online and not in a party: the LEADERBOARDS bar is there (bottom-left, every mode). */
  private barOn(): boolean { const v = this.v; return !!v?.online?.bar && v.party === 'none' && !!this.board }
  /** The middle tier's stops, left to right: the boards bar (online), the ship, PAINT. */
  private shipStops(): ('boards' | 'ship' | 'paint')[] { return this.barOn() ? ['boards', 'ship', 'paint'] : ['ship', 'paint'] }
  /** The bottom bar's stops, left to right. */
  private order(): Stop[] {
    const v = this.v
    if (!v) return ['start']
    if (v.mode !== 'race') return v.how ? ['mode', 'course', 'start'] : ['mode', 'start']
    // (No RIVAL SKILL in a party — the host's rules — nor in TIME TRIAL, which has none: online, its GHOST.)
    return v.party !== 'none' || (v.sub === 'trial' && !this.ghostMode()) ? ['mode', 'course', 'format', 'start'] : ['mode', 'course', 'format', 'rival', 'start']
  }
  /** The utilities on show (PARTY only where the game has it). */
  private utils(): number[] { return this.q('.k-util[data-u="0"]').classList.contains('hide') ? [1, 2] : [0, 1, 2] }
  /** A sheet is open (the 3D name steps back). */
  get dim(): boolean { return !!this.st.sheet }

  private paintState(): void {
    const st = this.st, v = this.v
    this.el.querySelectorAll<HTMLElement>('.k-stop').forEach((s) => s.classList.toggle('f-on', st.row === 'bot' && !st.sheet && s.dataset.stop === st.focus))
    this.el.querySelectorAll<HTMLElement>('[data-sstop]').forEach((s) => s.classList.toggle('f-on', st.row === 'ship' && !st.sheet && s.dataset.sstop === st.ship))
    const ut = this.utils()
    this.el.querySelectorAll<HTMLElement>('.k-util').forEach((u) => u.classList.toggle('f-util', st.row === 'band' && st.band === 'utils' && +u.dataset.u! === ut[st.util]))
    this.el.className = `m-${v?.mode ?? 'race'} r-${st.row}` + (this.narrow ? ' narrow' : '') + (st.kb ? ' kb' : '') + (st.sheet ? ` sheet-open state-${st.sheet}` : '') +
      (v && v.party !== 'none' ? ' party' : '') + (v && v.party !== 'none' && v.partyRivals ? ' prv' : '') + (v?.party === 'guest' ? ' guest' : '') + (v && v.mode !== 'race' && !v.how ? ' nohow' : '') + (v?.online ? ' online' : '')
    this.place(false)
    // (Again once a world card has finished growing: the ring and the hint go round its new size.)
    clearTimeout(this.placeT); this.placeT = window.setTimeout(() => this.place(false), 340)
  }
  private refresh(): void { if (this.v) { this.renderBand(); this.renderCourse(); this.renderSheets(); this.paintState() } }

  /** A rect in the menu's own (unscaled) pixels. */
  private rect(el: Element): { x: number; y: number; w: number; h: number } {
    const r = el.getBoundingClientRect(), s = this.s
    return { x: r.left / s, y: r.top / s, w: r.width / s, h: r.height / s }
  }

  private hintFor(): string {
    const st = this.st, v = this.v
    if (st.sheet === 'course') return `<span>${UD}Browse</span><span>${K('Enter')}Choose</span><span>${K('Esc')}Close</span>`
    if (st.sheet === 'paint') return `<span>${UD}Setting</span><span>${LR}Change</span><span>${K('Enter')}Done</span><span>${K('Esc')}Cancel</span>`
    if (st.sheet === 'world') return `<span>${UD}Browse</span><span>${K('Enter')}Choose</span><span>${K('Esc')}Close</span>`
    if (st.sheet === 'how') return `<span>${K('Enter')}Done</span><span>${K('Esc')}Close</span>`
    if (st.sheet === 'board') return ''
    if (st.row === 'band') {
      if (st.band === 'utils') return `<span>${LR}${this.utils().length === 3 ? "Party, What's new, Settings" : "What's new, Settings"}</span><span>${K('Enter')}Open</span>`
      return `<span>${LR}Change world</span><span>${K(AR.d)}Ship</span><span>${K('Enter')}${this.wpend >= 0 ? 'Go there' : 'Race'}</span>`
    }
    if (st.row === 'ship') {
      const nx = this.shipStops()[(this.shipStops().indexOf(st.ship) + 1) % this.shipStops().length], NX: Record<string, string> = { ship: 'Ship', paint: 'Paint', boards: 'Boards' }
      if (st.ship === 'boards') return `<span>${K('Enter')}Open the board</span><span>${K(AR.u)}World</span><span>${K('Tab')}${NX[nx]}</span>`
      return st.ship === 'ship' ? `<span>${LR}Change ship</span><span>${K(AR.u)}World</span><span>${K('Tab')}${NX[nx]}</span>` : `<span>${K(AR.u)}Open paint</span><span>${K(AR.d)}Back</span><span>${K('Tab')}${NX[nx]}</span>`
    }
    const o = this.order(), f = st.focus, race = v?.mode === 'race'
    const next = o[(o.indexOf(f) + 1) % o.length]
    const NAME: Record<Stop, string> = { mode: 'Mode', course: race ? 'Course' : 'How it plays', format: 'Format', rival: this.ghostMode() ? 'Ghost' : 'Rival skill', start: 'Start' }
    const tab = `<span>${K('Tab')}${NAME[next]}</span>`
    if (f === 'mode') return `<span>${LR}Race, Hunt or Free roam</span>${tab}`
    if (f === 'course') return race ? `<span>${LR}Change course</span><span>${K(AR.d)}All courses</span>${tab}` : `<span>${K(AR.d)}How it plays</span>${tab}`
    if (f === 'format') return `<span>${LR}Change format</span>${tab}`
    if (f === 'rival') return this.ghostMode() ? `<span>${LR}Slower or faster ghost</span><span>${K(AR.d)}Board</span>${tab}` : `<span>${LR}Easier or harder</span>${tab}`
    return `<span>${K('Enter')}${race ? 'Race' : 'Start'}</span><span>${K(AR.u)}Ship</span>${tab}`
  }

  /** The focused control's ring (menu px). */
  private focusRect(): { x: number; y: number; w: number; h: number } | null {
    const st = this.st
    if (st.row === 'band') {
      if (st.band === 'utils') { const el = this.q(`.k-util[data-u="${this.utils()[st.util]}"]`); if (!el) return null; const t = this.rect(el); return { x: t.x - 10, y: t.y - 3, w: t.w + 20, h: t.h + 6 } }
      const el = this.q('.k-wcard.on'); if (!el) return null
      const t = this.rect(el); return { x: t.x - 6, y: t.y - 6, w: t.w + 12, h: t.h + 11 }
    }
    if (st.row === 'ship' && st.ship === 'boards') { const t = this.rect(this.q('.k-boardbar')); return { x: t.x - 6, y: t.y - 6, w: t.w + 12, h: t.h + 12 } }
    if (st.row === 'ship') { const t = this.rect(this.q(st.ship === 'ship' ? '.k-sbody' : '.k-paint')); return { x: t.x - 8, y: t.y - 6, w: t.w + 16, h: t.h + 12 } }
    if (st.focus === 'start') { const b = this.rect(this.q('.k-start')); return { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 } }
    const el = this.q(`.k-stop[data-stop="${st.focus}"]`); if (!el) return null
    const s = this.rect(el); return { x: s.x - 12, y: s.y - 6, w: s.w + 24, h: s.h + 12 }
  }

  /** The ring round the focused control, and the hint: quiet under START at rest; after a key, a tab beside the focused
   *  control on whichever side of it is free. */
  private place(snap: boolean): void {
    if (!this.v) return
    const st = this.st, ring = this.q('.k-ring'), hint = this.q('.k-hint'), hin = this.q('.k-hint .in')
    if (snap) { ring.classList.add('snap'); hint.classList.add('snap'); requestAnimationFrame(() => requestAnimationFrame(() => { ring.classList.remove('snap'); hint.classList.remove('snap') })) }
    const R = st.kb && !st.sheet ? this.focusRect() : null
    if (R) { ring.style.transform = `translate(${R.x}px,${R.y}px)`; ring.style.width = R.w + 'px'; ring.style.height = R.h + 'px' }
    ring.classList.toggle('show', !!R)
    ring.classList.toggle('bb', st.row === 'ship' && st.ship === 'boards')
    // (Online, 'B Board' is on the LEADERBOARDS bar itself — its keycap — not a second time here.)
    const h = st.kb ? this.hintFor() : `<span>${K('Tab')}Change the setup</span><span>${QE}World</span>`
    if (hin.innerHTML !== h) hin.innerHTML = h
    const f = st.focus
    hint.classList.toggle('down', !!R && (st.row === 'band' || (st.row === 'bot' && (f === 'format' || f === 'rival' || f === 'start'))))
    const hw = this.rect(hint).w
    const wl = innerWidth / this.s
    let hx = 0, hy = 0
    if (!st.kb) {
      const b = this.rect(this.q('.k-start')); hx = b.x + b.w - hw; hy = b.y + b.h + 12
      // (Online, its 'B Board' makes the line longer than START: it reached left under the GHOST / RIVAL slot, and that slot's
      //  hover frame ran through its TAB key — at 1280 × 720 well into it. It sits just below that frame instead — in every
      //  mode, so the line keeps one height from RACE to HUNT and FREE ROAM.)
      if (this.v.online && this.v.party === 'none') hy = b.y + b.h + 23
    }
    else if (!R) { /* (a sheet: the hint is hidden) */ }
    else if (st.row === 'band' && st.band === 'utils') { hx = R.x + R.w - hw; hy = BAND_H - 1 } // hangs from the band, under the utilities
    else if (st.row === 'band') { hx = R.x; hy = R.y + R.h - 1 } // hangs below the chosen world
    else if (st.row === 'ship' && st.ship === 'boards') { hx = R.x; hy = R.y - 34 - 6 } // above the boards bar's ring, 6 px clear, its left end
    else if (st.row === 'ship') { hx = R.x + R.w - hw; hy = R.y - 34 + 1 } // sits on top of the ship bar
    else if (f === 'mode' || f === 'course') { hx = R.x; hy = R.y - 34 + 1 } // the scene above is free
    else { hx = f === 'start' ? R.x + R.w - hw : R.x; hy = R.y + R.h - 1 } // format, rival, start: below, inside the strip
    const lo = st.kb ? this.m - 12 : this.m, hi = (st.kb ? wl - this.m + 12 : wl - this.m) - hw
    hx = Math.max(lo, Math.min(hi, hx))
    hint.style.transform = `translate(${Math.round(hx)}px,${Math.round(hy)}px)`
    hint.classList.add('show')
    // (The world list drops from under the chosen world, kept inside the margins.)
    const wc = this.q('.k-wcard.on')
    if (wc) { const r = this.rect(wc); this.el.style.setProperty('--wsx', `${Math.max(this.m, Math.min(wl - this.m - 600, r.x - 6))}px`) }
  }

  /** A one-liner too long for its slot is cut back to its last whole clause that fits (at a comma, a dash or a full
   *  stop) — never mid-phrase behind an ellipsis. Shown without its full stop (the slot is a caption). */
  private fitLine(el: HTMLElement, text: string): void {
    text = text.replace(/[.\s]+$/, '')
    el.dataset.full = text
    el.textContent = text
    if (el.scrollWidth <= el.clientWidth) return
    const parts = text.split(/(?<=[,;—])\s+|\s+(?=[—–-]\s)/)
    for (let n = parts.length - 1; n >= 1; n--) {
      el.textContent = parts.slice(0, n).join(' ').replace(/[,;\s—–-]+$/, '')
      if (el.scrollWidth <= el.clientWidth) return
    }
  }

  /** The world's name on screen (CSS px): an invisible button over it opens the worlds. */
  setNameBox(b: readonly number[] | null): void {
    // (Called every frame: only a whole-pixel change touches the page.)
    const n = this.nameBox
    if (b && n && Math.round(b[0]) === n[0] && Math.round(b[1]) === n[1] && Math.round(b[2]) === n[2] && Math.round(b[3]) === n[3]) return
    if (!b && !n) return
    this.nameBox = b ? [Math.round(b[0]), Math.round(b[1]), Math.round(b[2]), Math.round(b[3])] : null
    const h = this.q('.k-namehit'), s = this.s
    if (!b) { h.style.display = 'none'; return }
    h.style.display = 'block'
    h.style.left = `${b[0] / s}px`; h.style.top = `${(b[1] - 10 * s) / s}px`; h.style.width = `${b[2] / s}px`; h.style.height = `${(b[3] + 20 * s) / s}px`
  }

  // ───────────────────────── input ─────────────────────────
  private setKb(on: boolean): void { if (this.st.kb === on) return; this.st.kb = on; this.refresh() }

  private change(d: number): void {
    const v = this.v!, f = this.st.focus
    if (f === 'mode') { if (v.party === 'guest') return; const j = MODES.indexOf(v.mode) + d; if (j >= 0 && j < MODES.length) this.a.mode(MODES[j]) }
    else if (f === 'course') { if (v.mode !== 'race' || !v.courses.length || v.party === 'guest') return; const n = v.courses.length; this.a.course(v.courses[(Math.max(0, v.course) + n + d) % n].i, true) }
    else if (f === 'format' && v.party !== 'guest') {
      const subs = SUBS.filter((s) => s !== 'trial' || v.party === 'none'), i = subs.indexOf(v.sub)
      const j = Math.max(0, Math.min(subs.length - 1, i + d)); if (j !== i) this.a.sub(subs[j])
    } else if (f === 'rival' && this.ghostMode()) this.a.ghost?.(d)
    else if (f === 'rival' && v.sub !== 'trial') { const j = Math.max(0, Math.min(this.S.rivals.length - 1, v.rival + d)); if (j !== v.rival) this.a.rival(j) }
  }
  /** Q / E, ← → on the band, the Q / E keycaps: the next world is chosen on the band at once (its picture grows, it boots
   *  behind the menu) and gone to once the steps stop — stepping through four worlds is one switch, not four. */
  private stepWorld(d: number): void {
    const v = this.v!
    if (v.party === 'guest' || !v.worlds.length) return
    const n = v.worlds.length, cur = this.wpend >= 0 ? this.wpend : Math.max(0, v.worlds.findIndex((w) => w.id === v.world))
    const i = (cur + n + d) % n
    this.wpend = v.worlds[i].id === v.world ? -1 : i
    this.a.worldHover(this.wpend >= 0 ? v.worlds[i].id : null)
    clearTimeout(this.wT)
    if (this.wpend >= 0) this.wT = window.setTimeout(() => this.goWorld(), 900)
    this.refresh()
  }
  private goWorld(): void {
    clearTimeout(this.wT)
    const v = this.v!, i = this.wpend
    this.wpend = -1
    // (Not once a race has begun meanwhile.)
    if (document.getElementById('title')?.classList.contains('hide')) return
    if (i >= 0 && v.worlds[i] && v.worlds[i].id !== v.world) this.a.world(v.worlds[i].id)
    else this.refresh()
  }
  private goRow(r: Row): void {
    const st = this.st
    if (st.row === 'bot') st.lastBot = st.focus
    st.row = r
    if (r === 'band') st.band = 'world'
    // (↑ from MODE or COURSE goes to the boards bar above them, from FORMAT, the GHOST and START to the ship bar.)
    if (r === 'ship') st.ship = this.barOn() && (st.lastBot === 'mode' || st.lastBot === 'course') ? 'boards' : 'ship'
    if (r === 'bot') st.focus = this.order().includes(st.lastBot) ? st.lastBot : 'start'
    this.refresh()
  }
  private openSheet(s: Sheet): void {
    const v = this.v!, st = this.st
    if (s === 'course') { if (v.mode !== 'race' || v.party === 'guest') return; st.row = 'bot'; st.focus = 'course'; st.sel = Math.max(0, v.course) }
    if (s === 'paint') { st.row = 'ship'; st.ship = 'paint'; this.paint0 = { ...v.paint } }
    if (s === 'how') { if (!v.how) return; st.row = 'bot'; st.focus = 'course' }
    // (Every mode: in HUNT and FREE ROAM it opens on the bar's course — onlineui.ts.)
    if (s === 'board') { if (!this.board || !v.online || v.party !== 'none') return; this.goWorld(); if (st.row !== 'ship' || st.ship !== 'boards') { st.row = 'bot'; if (this.ghostMode()) st.focus = 'rival' } }
    // (Closing it goes back to the row it was opened from.)
    if (s === 'world') { if (v.party === 'guest') return; this.goWorld(); this.rowBefore = st.row; st.row = 'band'; st.band = 'world'; st.wsel = Math.max(0, v.worlds.findIndex((w) => w.id === v.world)) }
    st.sheet = s
    this.refresh()
    if (s === 'board') this.board!.open()
  }
  /** Opens (or closes) the online board, as B does. */
  toggleBoard(open: boolean): void { if (!this.v) return; if (open && this.st.sheet !== 'board') { if (this.st.sheet) this.closeSheet(); this.openSheet('board') } else if (!open && this.st.sheet === 'board') this.closeSheet() }
  get boardOpen(): boolean { return this.st.sheet === 'board' }
  /** Online, TIME TRIAL: GHOST has the focus (keys) or the pointer — its preview flies ahead of your craft. */
  get ghostFocus(): boolean { const st = this.st; return this.ghostMode() && !st.sheet && ((st.kb && st.row === 'bot' && st.focus === 'rival') || (!st.kb && !!this.q('.s-rival')?.matches(':hover'))) }
  /** A course's track map (the course slot's), for the board's header. */
  mapFor(i: number, gates: number, laps: number): string { return this.mapSvg({ i, gates, laps } as MenuCourse) }
  private closeSheet(): void {
    if (this.st.sheet === 'board') this.board?.close()
    if (this.st.sheet === 'course') this.a.courseHover(null)
    if (this.st.sheet === 'world') { this.a.worldHover(null); this.st.row = this.rowBefore }
    this.st.sheet = null; this.paint0 = null; this.refresh()
  }
  private chooseWorld(): void {
    const v = this.v!, w = v.worlds[this.st.wsel]
    this.closeSheet()
    if (w && w.id !== v.world) this.a.world(w.id)
  }
  private paintStep(row: number, d: number): void {
    const v = this.v!, P = v.paint, S = this.S
    if (row === 0) this.a.paint('body', S.body[(Math.max(0, S.body.indexOf(P.body)) + S.body.length + d) % S.body.length])
    else if (row === 1) this.a.paint('trim', S.trim[(Math.max(0, S.trim.indexOf(P.trim)) + S.trim.length + d) % S.trim.length])
    else if (row === 2) this.a.paint('number', String((((+P.number + d) % 100) + 100) % 100).padStart(2, '0'))
    else if (row === 3) this.a.paint('livery', (P.livery + S.liveries.length + d) % S.liveries.length)
    else if (row === 4) this.a.paint('finish', (P.finish + S.finishes.length + d) % S.finishes.length)
    else if (row === 5) this.a.paint('flame', (P.flame + S.flames.length + d) % S.flames.length)
  }

  /** A key on the title (main.ts's handler asks first): true if the menu took it. `k` is KeyboardEvent.code. */
  key(k: string, shift: boolean, e?: KeyboardEvent): boolean {
    const v = this.v
    if (!v) return false
    const st = this.st
    const pd = () => e?.preventDefault()
    if (k === 'NumpadEnter') k = 'Enter'
    const DIRS = ['Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
    // (A first press of Tab or an arrow only shows where the focus is.)
    if (!st.kb && DIRS.includes(k) && !st.sheet) { pd(); st.kb = true; this.refresh(); return true }
    const nav = DIRS.includes(k) || k === 'Enter' || k === 'Escape' || k === 'KeyQ' || k === 'KeyE' || /^Digit\d$/.test(k)
    if (nav && !st.kb) { st.kb = true; this.refresh() }
    if (st.sheet === 'world') {
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'KeyQ' || k === 'KeyE') { pd(); st.wsel = (st.wsel + v.worlds.length + (k === 'ArrowUp' || k === 'ArrowLeft' || k === 'KeyQ' ? -1 : 1)) % v.worlds.length; this.a.worldHover(v.worlds[st.wsel].id); this.refresh(); return true }
      if (k === 'Enter') { pd(); this.chooseWorld(); return true }
      if (k === 'Escape') { this.closeSheet(); return true }
      if (k === 'Tab') { pd(); return true }
      return false
    }
    if (st.sheet === 'course') {
      if (k === 'ArrowUp' || k === 'ArrowDown') { pd(); st.sel = (st.sel + v.courses.length + (k === 'ArrowUp' ? -1 : 1)) % v.courses.length; this.a.courseHover(v.courses[st.sel].i); this.refresh(); return true }
      if (k === 'Enter') { pd(); const c = v.courses[st.sel]; this.closeSheet(); if (c && st.sel !== v.course) this.a.course(c.i, false); return true }
      if (k === 'Escape') { this.closeSheet(); return true }
      if (DIRS.includes(k)) { pd(); return true }
      return false
    }
    if (st.sheet === 'paint') {
      if (k === 'ArrowUp' || k === 'ArrowDown') { pd(); st.prow = (st.prow + 6 + (k === 'ArrowUp' ? -1 : 1)) % 6; this.refresh(); return true }
      if (k === 'ArrowLeft' || k === 'ArrowRight') { pd(); this.paintStep(st.prow, k === 'ArrowLeft' ? -1 : 1); return true }
      // (The race number typed: two digits, the newest on the right.)
      if (st.prow === 2 && /^Digit\d$/.test(k)) { this.a.paint('number', (v.paint.number + k.slice(5)).slice(-2)); return true }
      if (k === 'Enter') { pd(); this.closeSheet(); return true }
      if (k === 'Escape') {
        const p0 = this.paint0
        if (p0) for (const key of Object.keys(p0) as PaintKey[]) if (p0[key] !== v.paint[key]) this.a.paint(key, p0[key])
        this.closeSheet(); return true
      }
      if (k === 'Tab') { pd(); return true }
      return false
    }
    if (st.sheet === 'how') {
      if (k === 'Enter' || k === 'Escape') { pd(); this.closeSheet(); return true }
      if (DIRS.includes(k)) { pd(); return true }
      return false
    }
    if (st.sheet === 'board') {
      const r = this.board ? this.board.key(k, shift, e) : 'close'
      // (Esc is the board's to answer: with its course index open it clears the search, then closes the index.)
      if (r === 'close' || (k === 'KeyB' && !r)) { pd(); this.closeSheet(); return true }
      if (r || DIRS.includes(k)) pd()
      // (The board is modal: nothing leaks to the game's own keys — H, the world's Q / E.)
      return true
    }
    if (k === 'KeyB' && this.board && v.online && v.party === 'none' && !st.sheet) { this.openSheet('board'); return true }
    if (k === 'KeyQ' || k === 'KeyE') { this.stepWorld(k === 'KeyQ' ? -1 : 1); return true }
    if (k === 'Tab') {
      pd()
      const d = shift ? -1 : 1
      if (st.row === 'bot') { const o = this.order(); st.focus = o[(o.indexOf(st.focus) + o.length + d) % o.length] }
      else if (st.row === 'ship') { const o = this.shipStops(); st.ship = o[(o.indexOf(st.ship) + o.length + d) % o.length] }
      else { this.goWorld(); st.band = st.band === 'world' ? 'utils' : 'world'; st.util = 0 }
      this.refresh(); return true
    }
    if (k === 'ArrowUp') {
      pd()
      if (st.row === 'bot') this.goRow('ship')
      else if (st.row === 'ship') { if (st.ship === 'paint') this.openSheet('paint'); else this.goRow('band') }
      return true
    }
    if (k === 'ArrowDown') {
      pd()
      if (st.row === 'band') { this.goWorld(); this.goRow('ship') }
      else if (st.row === 'ship') this.goRow('bot')
      else if (st.focus === 'course') this.openSheet(v.mode === 'race' ? 'course' : 'how')
      else if (st.focus === 'rival' && this.ghostMode()) this.openSheet('board')
      return true
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      pd()
      const d = k === 'ArrowLeft' ? -1 : 1
      if (st.row === 'bot') this.change(d)
      else if (st.row === 'ship') { if (st.ship === 'ship') this.a.ship(d) }
      else if (st.band === 'world') this.stepWorld(d)
      else { st.util = Math.max(0, Math.min(this.utils().length - 1, st.util + d)); this.refresh() }
      return true
    }
    if (k === 'Enter') {
      pd()
      if (st.kb && st.row === 'band' && st.band === 'utils') { this.util(this.utils()[st.util]); return true }
      // (The boards bar focused: Enter opens its board, as a click does.)
      if (st.kb && st.row === 'ship' && st.ship === 'boards' && this.barOn()) { this.openSheet('board'); return true }
      // (A world stepped to and not yet gone to: Enter goes there — a race can't start in a world still to load.)
      if (this.wpend >= 0) { this.goWorld(); return true }
      // (Enter races from anywhere in the setup.)
      this.a.start()
      return true
    }
    return false
  }

  private util(i: number): void { if (i === 0) this.a.party(); else if (i === 1) this.a.news(); else this.a.settings() }

  /** The pad, polled each frame on the title: d-pad / left stick = arrows, A = Enter, B = Esc, LB / RB = Tab back / on,
   *  LT / RT = Q / E. */
  poll(): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []
    let gp: Gamepad | null = null
    for (const p of pads) if (p) { gp = p; break }
    if (!gp) return
    const MAP: Record<number, string> = { 12: 'ArrowUp', 13: 'ArrowDown', 14: 'ArrowLeft', 15: 'ArrowRight', 0: 'Enter', 1: 'Escape', 4: 'TabBack', 5: 'Tab', 6: 'KeyQ', 7: 'KeyE' }
    for (const i in MAP) {
      const b = gp.buttons[+i], down = !!b && (b.pressed || b.value > 0.5)
      if (down && !this.padPrev[i]) { const k = MAP[i]; this.key(k === 'TabBack' ? 'Tab' : k, k === 'TabBack') }
      this.padPrev[i] = down
    }
    // (The stick as a d-pad: a push, then repeats while held.)
    const x = gp.axes[0] ?? 0, y = gp.axes[1] ?? 0, now = performance.now()
    const dx = Math.abs(x) > 0.6 ? Math.sign(x) : 0, dy = Math.abs(y) > 0.6 && Math.abs(y) > Math.abs(x) ? Math.sign(y) : 0
    const A = this.padAxis
    if (dx !== A.x || dy !== A.y) { A.x = dx; A.y = dy; A.t = now + 380; if (dx || dy) this.key(dy ? (dy < 0 ? 'ArrowUp' : 'ArrowDown') : dx < 0 ? 'ArrowLeft' : 'ArrowRight', false) }
    else if ((dx || dy) && now > A.t) { A.t = now + 140; this.key(dy ? (dy < 0 ? 'ArrowUp' : 'ArrowDown') : dx < 0 ? 'ArrowLeft' : 'ArrowRight', false) }
  }

  private wire(): void {
    const el = this.el
    // (A real pointer move hides the ring; mouse is hover only.)
    addEventListener('pointermove', (e) => {
      const p: [number, number] = [e.screenX, e.screenY], l = this.lastPt
      if (l && Math.abs(p[0] - l[0]) + Math.abs(p[1] - l[1]) > 3) this.setKb(false)
      this.lastPt = p
    })
    addEventListener('pointerdown', (e) => {
      this.setKb(false)
      const t = e.target as HTMLElement
      if (this.st.sheet && !t.closest?.('#tk .k-sheet, #tk .k-bot, #tk .k-shipbar, #tk .k-boardbar, #tk .k-railwrap, #tk .k-namehit, #tk .k-board, #tk .k-place')) this.closeSheet()
    })
    // (Hover parks the hidden focus, so a later key carries on from there.)
    el.querySelectorAll<HTMLElement>('.k-stop').forEach((s) => s.addEventListener('pointerenter', () => { if (this.st.kb || this.st.sheet || !s.dataset.stop) return; this.st.row = 'bot'; this.st.focus = s.dataset.stop as Stop }))
    el.querySelectorAll<HTMLElement>('[data-sstop]').forEach((s) => s.addEventListener('pointerenter', () => { if (this.st.kb || this.st.sheet) return; if (this.st.row === 'bot') this.st.lastBot = this.st.focus; this.st.row = 'ship'; this.st.ship = s.dataset.sstop as 'ship' | 'paint' | 'boards' }))
    // (Pointing at a world or a course boots it behind the menu — main.ts's own delay and rules: a click is then a
    //  cross-fade, not a load. A course pointed at in the list shows in the course slot.)
    let hov = ''
    el.addEventListener('pointerover', (e) => {
      const t = e.target as HTMLElement, v = this.v
      if (!v) return
      const w = t.closest<HTMLElement>('.k-wcard'), r = t.closest<HTMLElement>('.k-crow'), wr = t.closest<HTMLElement>('.k-wrow')
      const key = w ? 'w' + w.dataset.w : r ? 'c' + r.dataset.c : wr ? 'r' + wr.dataset.wi : ''
      if (key === hov) return
      hov = key
      if (w && w.dataset.w !== v.world) this.a.worldHover(w.dataset.w!)
      if (r && !this.st.kb) { const i = +r.dataset.c!, c = v.courses[i]; if (c && i !== v.course) this.a.courseHover(c.i); if (this.st.sel !== i) { this.st.sel = i; this.refresh() } }
      if (wr && !this.st.kb && this.st.wsel !== +wr.dataset.wi!) { this.st.wsel = +wr.dataset.wi!; this.a.worldHover(v.worlds[this.st.wsel].id); this.refresh() }
    })
    el.addEventListener('pointerout', (e) => {
      const t = e.target as HTMLElement, to = e.relatedTarget as HTMLElement | null
      if (t.closest('.k-wcard') && !to?.closest?.('.k-wcard')) { hov = ''; if (this.wpend < 0) this.a.worldHover(null) }
    })
    const nh = this.q('.k-namehit')
    nh.addEventListener('pointerdown', (e) => { this.namePress = [e.clientX, e.clientY] })
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement, v = this.v
      if (!v) return
      const st = this.st
      // (Online, TIME TRIAL: the GHOST label or name opens the board.)
      if (this.ghostMode() && t.closest('.s-rival .k-rlab, .s-rival .k-rval')) { st.row = 'bot'; st.focus = 'rival'; this.toggleBoard(st.sheet !== 'board'); return }
      const b = t.closest<HTMLElement>('button')
      if (!b) return
      if (b.dataset.board) { this.toggleBoard(st.sheet !== 'board'); return }
      if (b.classList.contains('k-namehit')) {
        const p = this.namePress; this.namePress = null
        if (p && Math.abs(p[0] - e.clientX) + Math.abs(p[1] - e.clientY) > 5) return // (a drag round the craft)
        if (st.sheet === 'world') this.closeSheet(); else { if (st.sheet) this.closeSheet(); this.openSheet('world') }
        return
      }
      if (b.dataset.mode) { st.row = 'bot'; st.focus = 'mode'; if (b.dataset.mode !== v.mode && v.party !== 'guest') this.a.mode(b.dataset.mode as MenuMode); else this.refresh(); return }
      if (b.dataset.qe) { this.stepWorld(+b.dataset.qe); return }
      if (b.dataset.w) {
        // (The chosen world again: the list of them, with each one's line and progress.)
        if (b.dataset.w === v.world && this.wpend < 0) { if (st.sheet === 'world') this.closeSheet(); else { if (st.sheet) this.closeSheet(); this.openSheet('world') } return }
        clearTimeout(this.wT); this.wpend = -1
        if (st.sheet) this.closeSheet()
        if (b.dataset.w !== v.world) this.a.world(b.dataset.w); else this.refresh()
        return
      }
      if (b.dataset.wi !== undefined) { st.wsel = +b.dataset.wi; this.chooseWorld(); return }
      if (b.dataset.u !== undefined) { this.util(+b.dataset.u); return }
      // (START while a stepped-to world waits: it goes there, as Enter does — the band already shows it chosen.)
      if (b.dataset.go) { if (this.wpend >= 0) this.goWorld(); else this.a.start(); return }
      if (b.dataset.ship) { if (st.row === 'bot') st.lastBot = st.focus; st.row = 'ship'; st.ship = 'ship'; this.a.ship(+b.dataset.ship); return }
      if (b.dataset.sheet) {
        let s = b.dataset.sheet as Sheet
        if (s === 'course' && v.mode !== 'race') s = 'how'
        if (st.sheet === s) this.closeSheet(); else { if (st.sheet) this.closeSheet(); this.openSheet(s) }
        return
      }
      if (b.dataset.c !== undefined) { const c = v.courses[+b.dataset.c]; this.closeSheet(); if (c && +b.dataset.c !== v.course) this.a.course(c.i, false); return }
      if (b.dataset.sub) { st.row = 'bot'; st.focus = 'format'; if (b.dataset.sub !== v.sub) this.a.sub(b.dataset.sub as SubMode); return }
      if (b.dataset.pk) {
        const row = { body: 0, trim: 1, number: 2, livery: 3, finish: 4, flame: 5 }[b.dataset.pk as PaintKey] ?? 0
        st.prow = row
        if (b.dataset.pv !== undefined) { const list = b.dataset.pk === 'body' ? this.S.body : this.S.trim; this.a.paint(b.dataset.pk as PaintKey, list[+b.dataset.pv]) }
        else this.paintStep(row, +(b.dataset.pd ?? 0))
        return
      }
      if (b.dataset.step) {
        const stop = b.closest<HTMLElement>('.k-stop')?.dataset.stop as Stop | undefined
        if (stop) { st.row = 'bot'; st.focus = stop; this.change(+b.dataset.step) }
      }
    })
    // (A paint row clicked anywhere: it becomes the one the arrows change.)
    el.addEventListener('pointerdown', (e) => { const r = (e.target as HTMLElement).closest<HTMLElement>('.k-prow'); if (r && this.st.prow !== +r.dataset.pr!) { this.st.prow = +r.dataset.pr!; this.refresh() } })
  }
}
