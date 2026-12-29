// The title menu, sharp (body.ui-k, the default since 2026-12-29: the user's pick after the blind rounds — K4 in
// docs/POLISH-2026-12.md). Two strips round a clean widescreen window that holds only the world, the craft and the
// world's name drawn in depth (src/titlename.ts):
//   top    — mode (RACE / HUNT / FREE ROAM) · the worlds (Q … E) · PARTY, WHAT'S NEW, SETTINGS
//   bottom — in the order you decide: COURSE → SHIP (+ PAINT) → FORMAT → RIVAL SKILL → START RACE, every value in a
//            fixed-width slot (arrows never move); HUNT and FREE ROAM: HOW IT PLAYS → SHIP → controls → START.
// Sheets grow out of their own slot (courses, paint, worlds, how it plays). Keys / pad: Tab moves along the bottom
// row, ← → change, ↑ the worlds, ↓ opens the slot's sheet, Enter races (inside a sheet it chooses), Esc closes. A focus
// ring and hint show only after a key or pad press.
// It holds no game state: every change goes through main.ts's own pick functions (MenuActions), which save, preview
// and redraw as the old menu did; main.ts hands it a snapshot (MenuView) on every showCourse().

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
  /** The medal earned there (an SVG), or ''. */
  medal: string
  gold: string
  gates: number
  racers: number
  /** NEXT UP / NEW / '' */
  flag: string
}
export interface MenuHow {
  /** The slot's label, its big value and its quiet line under it. */
  label: string
  value: string
  line: string
  /** The how-it-plays sheet: [term, text] (a term may be ''). */
  rows: [string, string][]
  /** The mode's keys: [[keycaps], what] — shown in the strip's middle. */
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
  /** A course's line, raw (x, z per point), for the course sheet's route; null where there's none. */
  route(i: number): { xs: number[]; zs: number[]; loop: boolean } | null
  party(): void
  news(): void
  settings(): void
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

/** The bottom strip's height (design px): 136 + a line for the course's and the ship's one-liners. */
const BOT_H = 152
const SUBS: SubMode[] = ['race', 'trial', 'duel']
const SUB_NAME: Record<SubMode, string> = { race: 'Grand prix', trial: 'Time trial', duel: 'Duel' }
const MODE_NAME: Record<MenuMode, string> = { race: 'Race', hunt: 'Hunt', free: 'Free roam' }

const CSS = /* css */ `
body.ui-k #title { background: none; display: block; padding: 0; }
body.ui-k #title > :where(:not(#tk, #news, #pt-card, #pt-drawer)) { display: none !important; }
/* (In a party, its grid and rules — the old side panel — on the right under the top strip.) */
body.ui-k #title.inparty > .howpanel { display: flex !important; position: absolute; right: calc(48px * var(--ks)); top: calc(80px * var(--ks)); width: 384px; transform: scale(var(--ks)); transform-origin: 100% 0;
  flex-direction: column; padding: 4px 16px 14px; background: rgb(13,12,21); border: 1px solid rgba(244,239,232,.32); z-index: 3; }
body.ui-k #title.inparty > .howpanel > :not(#pt-grid-box) { display: none !important; }
body.ui-k #pt-drawer { top: calc(63px * var(--ks)); right: calc(48px * var(--ks)); width: 420px; padding: 18px 22px; gap: 12px; transform: scale(var(--ks)); transform-origin: 100% 0;
  background: rgb(13,12,21); border: 1px solid rgba(244,239,232,.32); }
body.ui-k #pt-drawer .sec, body.ui-k #title.inparty > .howpanel .sec { font-size: 14px; font-weight: 700; letter-spacing: .14em; opacity: 1; }
body.ui-k #pt-drawer .msg { font-size: 14px; letter-spacing: 0; line-height: 1.5; opacity: 1; color: rgba(244,239,232,.72); }
body.ui-k #pt-drawer .row { font-size: 14px; letter-spacing: .08em; } body.ui-k #pt-drawer .row small { font-size: 13px; letter-spacing: 0; }
body.ui-k #pt-drawer button, body.ui-k #pt-grid-box button { height: 32px; padding: 0 14px; font-size: 13px; font-weight: 600; letter-spacing: .1em; border-radius: 0; }
body.ui-k #pt-drawer .pt-showas b { letter-spacing: .1em; }
body.ui-k #pt-grid-box .pt-sum, body.ui-k #pt-grid-box .pt-rule, body.ui-k #pt-grid-box .pt-session, body.ui-k #pt-grid-box .pt-roster { font-size: 13px; letter-spacing: .08em; }
body.ui-k #pt-grid-box .pt-slot b { font-size: 13px; } body.ui-k #pt-grid-box .pt-slot small { font-size: 12px; letter-spacing: .06em; }
body.ui-k #pt-card { left: 50%; top: calc(80px * var(--ks)); }

#tk {
  --go: #ff6a1a; --text: #f4efe8; --soft: rgba(244,239,232,.86); --muted: rgba(244,239,232,.72); --faint: rgba(244,239,232,.48);
  --hair: rgba(244,239,232,.16); --line: rgba(244,239,232,.32); --tickc: rgba(244,239,232,.34);
  --strip: rgba(9,8,16,.93); --panel: rgb(13,12,21); --topH: 64px; --c: 12px; --ease: cubic-bezier(.2,.8,.2,1);
  position: absolute; left: 0; top: 0; width: var(--kwl); height: var(--khl); transform: scale(var(--ks)); transform-origin: 0 0;
  pointer-events: none; font-family: 'Chakra Petch', system-ui, sans-serif; color: var(--text); text-align: left;
  -webkit-font-smoothing: antialiased; letter-spacing: 0; line-height: normal; user-select: none; -webkit-user-select: none;
}
#tk * { box-sizing: border-box; }
#tk button { all: unset; box-sizing: border-box; cursor: pointer; font-family: inherit; color: inherit; }
#tk button:focus, #tk button:focus-visible { outline: none; }
#tk i { font-style: normal; }
#tk .k-ui { pointer-events: auto; }
/* (Tabular figures: Chakra Petch has none, so every digit sits in a fixed .6em cell.) */
#tk .d { display: inline-block; width: .6em; text-align: center; }

/* strips: hard-edged, near-solid, a 1 px rule on the inside edge */
#tk .k-strip { position: absolute; left: 0; width: 100%; background: var(--strip); backdrop-filter: blur(2px); }
#tk .k-strip.t { top: 0; height: var(--topH); }
#tk .k-strip.b { top: var(--botY); bottom: 0; }
#tk .k-edge { position: absolute; left: 0; width: 100%; height: 1px; background: var(--hair); }
#tk .k-vr { position: absolute; top: calc(var(--botY) + 18px); width: 1px; height: 94px; background: var(--hair); transition: opacity .2s; }

/* keycaps: sharp outlined squares */
#tk .k-key { display: inline-flex; align-items: center; justify-content: center; min-width: 22px; height: 22px; padding: 0 5px; flex: none;
  border: 1px solid rgba(244,239,232,.46); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 1; text-transform: uppercase; color: var(--soft); white-space: nowrap; }
#tk .k-key svg { width: 10px; height: 10px; stroke: currentColor; fill: none; stroke-width: 1.6; stroke-linecap: square; }

/* a scale: one 1 px track, a 1 px tick under every option; the chosen one a 3 px orange bar as wide as its label */
#tk .k-scale { position: relative; }
#tk .k-scale::after { content: ""; position: absolute; left: 0; right: 0; height: 1px; background: var(--hair); bottom: var(--trk); }
#tk .k-opt { position: relative; }
#tk .k-opt::after { content: ""; position: absolute; left: 50%; bottom: var(--trk); width: 1px; height: 5px; margin-left: -.5px; background: var(--tickc); transition: height .18s var(--ease), background-color .18s; }

/* top strip: modes · worlds · utilities */
#tk .k-top { position: absolute; left: 48px; right: 48px; top: 0; height: var(--topH); display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; transition: opacity .25s; }
#tk .k-modes { display: flex; justify-self: start; --trk: 9px; height: var(--topH); transition: opacity .25s; }
#tk .k-modes .k-opt { --pl: 15px; --pr: 15px; height: var(--topH); display: flex; align-items: center; padding: 0 15px; font-size: 14px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; transition: color .15s; }
#tk .k-modes .k-opt:first-child { padding-left: 0; --pl: 0px; } #tk .k-modes .k-opt:first-child::after { left: calc(50% - 7.5px); }
#tk .k-modes .k-opt:last-child { padding-right: 0; --pr: 0px; } #tk .k-modes .k-opt:last-child::after { left: calc(50% + 7.5px); }
#tk .k-modes .k-opt:hover, #tk .k-modes .k-opt.on { color: var(--text); }
#tk .k-worlds { display: flex; align-items: center; height: var(--topH); }
#tk .k-wtrack { display: flex; --trk: 9px; height: var(--topH); }
#tk .k-wtrack::after { left: 10px; right: 10px; }
#tk .k-world { --pl: 10px; --pr: 10px; height: var(--topH); display: flex; align-items: center; padding: 0 10px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; transition: color .15s; }
#tk .k-world:hover, #tk .k-world.on { color: var(--text); }
#tk .k-qe { height: var(--topH); width: 40px; display: flex; align-items: center; justify-content: center; }
#tk .k-qe:hover .k-key { color: var(--text); border-color: var(--text); }
#tk .k-utils { display: flex; align-items: center; justify-self: end; transition: opacity .25s; }
#tk .k-util { position: relative; height: var(--topH); display: flex; align-items: center; gap: 9px; padding: 0 0 0 26px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); white-space: nowrap; transition: color .15s; }
#tk .k-util:hover { color: var(--text); }
#tk .k-util svg { width: 15px; height: 15px; stroke: currentColor; fill: none; stroke-width: 1.4; stroke-linecap: square; }
#tk .k-util .dot { position: absolute; right: -8px; top: 22px; width: 5px; height: 5px; background: var(--go); display: none; }
#tk .k-util.fresh .dot { display: block; }
#tk .k-util .cnt { display: none; min-width: 18px; height: 18px; padding: 0 4px; align-items: center; justify-content: center; background: var(--go); color: #130803; font-size: 12px; font-weight: 700; letter-spacing: 0; }
#tk .k-util.live { color: var(--text); } #tk .k-util.live .cnt { display: inline-flex; }
#tk .k-util.near .dot { display: block; animation: kpulse 1.6s ease-in-out infinite; }
@keyframes kpulse { 50% { opacity: .25; } }
#tk .k-util.hide { display: none; }

/* bottom strip, in decision order: course | ship | format · rival skill | start */
#tk .k-bot { position: absolute; left: 0; top: 0; width: 100%; height: 100%; pointer-events: none; transition: opacity .25s; }
#tk .k-stop { position: absolute; top: calc(var(--botY) + 16px); height: 114px; transition: opacity .25s; pointer-events: auto; }
#tk .s-course, #tk .s-how { left: 48px; width: 368px; }
#tk .s-ship { left: calc(468px + var(--ex) * .2653); width: 200px; }
#tk .s-format { left: calc(720px + var(--ex) * .5306); width: 300px; }
#tk .s-rival { left: calc(1054px + var(--ex) * .7041); width: 188px; }
#tk .s-keys { left: calc(720px + var(--ex) * .5306); width: calc(522px + var(--ex) * .1735); pointer-events: none; }
#tk .s-start { left: calc(1300px + var(--ex)); top: calc(var(--botY) + 30px); width: 252px; height: auto; }
#tk .k-vr.v1 { left: calc(442px + var(--ex) * .1327); }
#tk .k-vr.v2 { left: calc(694px + var(--ex) * .398); }
/* mouse: a hairline outline under the pointer, nothing else */
#tk .k-stop:not(.s-start):not(.s-keys)::before { content: ""; position: absolute; left: -12px; right: -12px; top: -6px; bottom: -6px; opacity: 0; pointer-events: none; box-shadow: inset 0 0 0 1px rgba(244,239,232,.18); transition: opacity .16s; }
#tk:not(.kb):not(.sheet-open) .k-stop:not(.s-start):not(.off):hover::before { opacity: 1; }
#tk .k-lab { height: 18px; display: flex; align-items: center; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); white-space: nowrap; transition: color .2s; }
#tk .k-lab .n { color: var(--soft); }
#tk .k-row { height: 46px; margin-top: 4px; display: flex; align-items: center; }
#tk .k-sub { height: 22px; margin-top: 4px; display: flex; align-items: center; white-space: nowrap; }
#tk .k-val { flex: none; text-align: center; font-weight: 600; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-stop:hover .k-lab, #tk.kb .f-on .k-lab { color: var(--soft); }
#tk .k-stop.off .k-lab, #tk .k-stop.off .k-val { opacity: .45; }
#tk .k-stop.off .k-arr { visibility: hidden; }

/* ‹ ›: 40 px targets pinned to the edges of a fixed slot */
#tk .k-arr { position: relative; width: 40px; height: 46px; flex: none; display: flex; align-items: center; color: rgba(244,239,232,.62); transition: color .15s; }
#tk .k-arr.l { justify-content: flex-start; } #tk .k-arr.r { justify-content: flex-end; }
#tk .k-arr svg { width: 8px; height: 14px; stroke: currentColor; fill: none; stroke-width: 1.8; stroke-linecap: square; }
#tk .k-arr:hover, #tk.kb .f-on .k-arr { color: var(--text); }

/* course */
#tk .k-cbtn { width: 288px; height: 46px; display: flex; align-items: center; justify-content: center; gap: 12px; padding: 0 6px; flex: none; transition: box-shadow .15s; }
#tk .s-how .k-cbtn { width: 368px; justify-content: flex-start; padding: 0; }
#tk .k-cbtn:hover, #tk.state-course .k-cbtn, #tk.state-how .k-cbtn { box-shadow: inset 0 0 0 1px rgba(244,239,232,.22); }
#tk .s-how .k-cbtn:hover, #tk.state-how .s-how .k-cbtn { box-shadow: none; }
#tk .k-cname { display: block; max-width: 248px; font-size: 28px; font-weight: 600; letter-spacing: .04em; line-height: 1; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .s-how .k-cname { max-width: 330px; }
#tk .k-caret { width: 12px; height: 7px; flex: none; stroke: rgba(244,239,232,.7); fill: none; stroke-width: 1.8; stroke-linecap: square; margin-top: 2px; transition: transform .25s var(--ease); }
#tk .k-cbtn:hover .k-caret { stroke: var(--text); }
#tk .k-cdata { gap: 22px; font-size: 14px; font-weight: 500; color: var(--muted); }
#tk .k-cdata > span { display: flex; align-items: baseline; gap: 6px; }
#tk .k-cdata b { font-size: 16px; font-weight: 600; color: var(--text); }
#tk .k-cdata .u { font-size: 14px; color: var(--muted); }
#tk .medal { flex: none; display: block; align-self: center; margin: 0; filter: none; vertical-align: baseline; }

/* ship + paint */
#tk .s-ship .k-val { width: 120px; font-size: 20px; letter-spacing: .07em; }
#tk .k-paint { position: relative; flex: none; height: 30px; margin: -7px 0 -1px 0; display: flex; align-items: center; gap: 10px; padding: 0 12px 0 4px; font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--soft); white-space: nowrap; transition: color .15s; }
#tk .k-paint::before { content: ""; position: absolute; inset: 0; background: rgba(244,239,232,.2); pointer-events: none; transition: background-color .15s;
  clip-path: polygon(evenodd,7px 0,100% 0,100% calc(100% - 7px),calc(100% - 7px) 100%,0 100%,0 7px,7px 0,7.41px 1px,1px 7.41px,1px calc(100% - 1px),calc(100% - 7.41px) calc(100% - 1px),calc(100% - 1px) calc(100% - 7.41px),calc(100% - 1px) 1px,7.41px 1px); }
#tk .k-paint .chip { width: 22px; height: 22px; flex: none; box-shadow: inset 0 0 0 1px rgba(255,255,255,.34); }
#tk .k-paint .k-go { width: 5px; height: 9px; flex: none; fill: currentColor; opacity: .75; margin-left: -2px; }
#tk .k-paint:hover, #tk.state-paint .k-paint, #tk.kb .s-ship.f-on .k-paint { color: var(--text); }
#tk .k-paint:hover::before, #tk.state-paint .k-paint::before, #tk.kb .s-ship.f-on .k-paint::before { background: rgba(244,239,232,.78); }

/* format: all three visible as one scale */
#tk .k-fseg { display: flex; --trk: -8px; }
#tk .k-fseg .k-opt { --pl: 14px; --pr: 14px; height: 46px; display: flex; align-items: center; padding: 0 14px; font-size: 16px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: rgba(244,239,232,.55); white-space: nowrap; transition: color .15s; }
#tk .k-fseg .k-opt:first-child { padding-left: 0; --pl: 0px; } #tk .k-fseg .k-opt:first-child::after { left: calc(50% - 7px); }
#tk .k-fseg .k-opt:last-child { padding-right: 0; --pr: 0px; } #tk .k-fseg .k-opt:last-child::after { left: calc(50% + 7px); }
#tk .k-fseg .k-opt::before { content: ""; position: absolute; left: 0; right: 0; top: 0; bottom: -12px; }
#tk .k-fseg .k-opt:hover, #tk .k-fseg .k-opt.on { color: var(--text); }
/* the chosen option: a 3 px orange bar across the label's own width, laid on the ruler (after the first / last child rules) */
#tk .k-scale > .k-opt.on::after { left: var(--pl, 0px); right: var(--pr, 0px); width: auto; margin-left: 0; height: 3px; bottom: calc(var(--trk) - 1px); background: var(--go); }

/* rival skill: one value, its place on a five-tick scale */
#tk .s-rival .k-val { width: 108px; font-size: 17px; letter-spacing: .08em; }
#tk .k-rscale { display: flex; justify-content: space-between; width: 108px; margin-left: 40px; height: 22px; --trk: 18px; }
#tk .k-rscale .k-opt { width: 1px; height: 22px; }
#tk .k-rscale .k-opt::after { left: 0; }
#tk .k-rscale > .k-opt.on::after { left: -8px; right: auto; width: 17px; }
#tk .k-rscale > .k-opt.on:first-child::after { left: 0; } #tk .k-rscale > .k-opt.on:last-child::after { left: -16px; }
#tk .k-rnote { font-size: 14px; font-weight: 500; color: var(--muted); }

/* HUNT / FREE ROAM: the mode's keys, quiet, in the strip's middle */
#tk .k-keys { display: flex; flex-wrap: wrap; gap: 10px 20px; margin-top: 12px; font-size: 14px; font-weight: 500; color: var(--muted); }
#tk .k-keys > span { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
#tk .k-keys .ks { display: flex; gap: 3px; }

/* start: the one solid block — cut on two corners */
#tk .k-start { position: relative; width: 252px; height: 62px; display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 0 14px 0 24px;
  background: var(--go); color: #130803; white-space: nowrap; transition: filter .15s;
  clip-path: polygon(var(--c) 0,100% 0,100% calc(100% - var(--c)),calc(100% - var(--c)) 100%,0 100%,0 var(--c)); }
#tk .k-start:hover { filter: brightness(1.07); }
#tk .k-start .lbl { display: flex; flex-direction: column; justify-content: center; min-width: 0; }
#tk .k-start .big { font-size: 20px; font-weight: 700; letter-spacing: .12em; text-transform: uppercase; white-space: nowrap; }
#tk .k-start .sm { font-size: 11px; font-weight: 600; letter-spacing: .04em; line-height: 1.25; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; opacity: .8; margin-top: 3px; }
#tk .k-start .sm:empty { display: none; }
/* (A party's line under START — WAITING FOR PLAYERS TO JOIN — takes the keycap's room.) */
#tk .k-start.two .k-key { display: none; }
#tk .k-start .k-key { color: #130803; border-color: rgba(19,8,3,.6); transition: opacity .2s; }

#tk .k-namehit { position: absolute; display: none; pointer-events: auto; }

/* the one focus ring (keys / pad only): 2 px, cut like START, slides between stops */
#tk .k-ring { position: absolute; left: 0; top: 0; opacity: 0; background: rgba(250,246,240,.94);
  clip-path: polygon(evenodd,10px 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%,0 10px,10px 0,10.83px 2px,2px 10.83px,2px calc(100% - 2px),calc(100% - 10.83px) calc(100% - 2px),calc(100% - 2px) calc(100% - 10.83px),calc(100% - 2px) 2px,10.83px 2px);
  transition: transform .28s var(--ease), width .28s var(--ease), height .28s var(--ease), opacity .14s; }
#tk.kb .k-ring.show { opacity: 1; }
#tk .k-ring.snap, #tk .k-hint.snap { transition: opacity .14s; }

/* the one hint line: quiet under START at rest; after a key press a tab on the strip's edge over the focused control */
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
#tk .k-slotbg { position: absolute; display: none; top: calc(var(--botY) - 1px); bottom: 0; background: var(--panel); border-left: 1px solid var(--line); border-right: 1px solid var(--line); }
#tk.state-course .sh-course, #tk.state-course .sb-course, #tk.state-how .sh-how, #tk.state-how .sb-course, #tk.state-paint .sh-paint, #tk.state-paint .sb-paint, #tk.state-world .sh-world { display: block; }
#tk.state-course .k-stop:not(.s-course), #tk.state-how .k-stop:not(.s-how), #tk.state-paint .k-stop:not(.s-ship) { opacity: .3; }
#tk.state-course .k-vr, #tk.state-how .k-vr, #tk.state-paint .k-vr { opacity: .3; }
#tk.state-course .k-top, #tk.state-how .k-top, #tk.state-paint .k-top { opacity: .45; }
#tk.sheet-open .k-start .k-key { opacity: 0; }
#tk.state-course .k-caret, #tk.state-how .k-caret { transform: rotate(180deg); stroke: var(--text); }
#tk.state-world .k-bot, #tk.state-world .k-vr, #tk.state-world .k-modes, #tk.state-world .k-utils { opacity: .3; }
#tk .sh-course, #tk .sh-paint, #tk .sh-how { bottom: calc(var(--khl) - var(--botY) + 1px); transform-origin: 50% 100%; animation: kgrow .24s var(--ease); }
@keyframes kgrow { from { transform: translateY(10px); opacity: 0; } to { transform: none; opacity: 1; } }
@keyframes kdrop { from { transform: translateY(-10px); opacity: 0; } to { transform: none; opacity: 1; } }

#tk .k-shhead { display: flex; align-items: baseline; gap: 12px; height: 52px; padding: 20px 22px 0; }
#tk .k-shhead h3 { margin: 0; font-size: 14px; font-weight: 700; letter-spacing: .14em; text-transform: uppercase; white-space: nowrap; }
#tk .k-shhead .k-tag { font-size: 14px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .k-shhead .raced { margin-left: auto; font-size: 14px; color: var(--muted); white-space: nowrap; }
#tk .k-foot { display: flex; align-items: center; gap: 18px; height: 44px; padding: 0 22px; border-top: 1px solid var(--hair); font-size: 14px; font-weight: 500; color: var(--soft); }
#tk .k-foot .k-key { color: var(--soft); }

/* course sheet: as wide as its slot */
#tk .sh-course, #tk .sh-how, #tk .sb-course { left: 30px; width: 412px; }
#tk .k-ccap { display: grid; grid-template-columns: 1fr 104px 78px; height: 30px; align-items: end; padding: 0 22px 6px; border-top: 1px solid var(--hair); font-size: 13px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: var(--faint); }
#tk .k-ccap span { text-align: right; }
#tk .k-clist { padding: 0 0 6px; }
#tk .k-crow { position: relative; display: grid; grid-template-columns: 1fr 104px 78px; align-items: center; width: 100%; min-height: 46px; padding: 0 22px;
  font-size: 16px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--soft); }
#tk .k-crow:hover { background: rgba(244,239,232,.04); }
#tk .k-crow .nm { display: flex; align-items: center; gap: 10px; white-space: nowrap; min-width: 0; }
#tk .k-crow .nm .t { overflow: hidden; text-overflow: ellipsis; }
#tk .k-crow .flag { height: 20px; display: inline-flex; align-items: center; padding: 0 6px; border: 1px solid rgba(244,239,232,.3); font-size: 13px; font-weight: 600; letter-spacing: .08em; color: var(--soft); flex: none; }
#tk .k-crow .best, #tk .k-crow .km { display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-size: 15px; font-weight: 500; letter-spacing: 0; text-transform: none; color: var(--muted); }
#tk .k-crow .best.none { color: var(--faint); }
#tk .k-crow .best .medal { width: 11px; height: 14px; }
#tk .k-crow.on { color: var(--text); padding-top: 13px; padding-bottom: 15px; align-items: start; background: rgba(244,239,232,.06); box-shadow: inset 0 1px 0 var(--hair), inset 0 -1px 0 var(--hair); }
#tk .k-crow.on::before { content: ""; position: absolute; left: 0; top: 14px; width: 2px; height: 20px; background: var(--go); }
#tk .k-crow.on .best, #tk .k-crow.on .km { color: var(--text); }
#tk .k-crow .more { grid-column: 1 / -1; display: none; text-transform: none; letter-spacing: 0; }
#tk .k-crow.on .more { display: block; }
#tk .k-crow > span { line-height: 20px; }
#tk .more .desc { margin-top: 7px; font-size: 15px; font-weight: 400; color: var(--soft); white-space: normal; }
#tk .k-route { display: block; width: 100%; height: 40px; margin: 10px 0 8px; }
#tk .more .facts { display: flex; gap: 22px; font-size: 14px; font-weight: 500; color: var(--muted); }
#tk .more .facts > span { display: flex; align-items: baseline; gap: 7px; }
#tk .more .facts b { color: var(--text); font-weight: 600; font-size: 15px; }
#tk .more .facts .medal { width: 11px; height: 14px; }

/* how it plays (HUNT, FREE ROAM): its slot's sheet, a quiet list */
#tk .k-hlist { padding: 4px 0 10px; border-top: 1px solid var(--hair); }
#tk .k-hrow { display: grid; grid-template-columns: 92px 1fr; gap: 12px; padding: 9px 22px; font-size: 15px; line-height: 1.45; color: var(--soft); }
#tk .k-hrow.wide { grid-template-columns: 1fr; }
#tk .k-hrow b { font-size: 13px; font-weight: 600; letter-spacing: .1em; text-transform: uppercase; color: var(--muted); padding-top: 2px; }

/* world sheet: dropped out of the top strip, centred under the world scale */
#tk .sh-world { left: calc(var(--wx, 800px) - 300px); top: calc(var(--topH) - 1px); width: 600px; padding: 0 1px 1px; transform-origin: 50% 0; animation: kdrop .22s var(--ease);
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

/* paint sheet: a console option list, two columns; ↑↓ between settings, ← → to change */
#tk .sh-paint, #tk .sb-paint { left: calc(450px + var(--ex) * .2653); }
#tk .sb-paint { width: 236px; }
#tk .sh-paint { width: 880px; }
#tk .sh-paint .k-shhead { height: 48px; padding-top: 18px; }
#tk .k-pcols { display: grid; grid-template-columns: 460px 1fr; grid-auto-flow: column; grid-template-rows: repeat(3, 52px); padding: 0 0 8px; border-top: 1px solid var(--hair); }
#tk .k-prow { position: relative; display: grid; grid-template-columns: 84px 1fr; align-items: center; height: 52px; padding: 0 14px 0 22px; }
#tk .k-prow:nth-child(n+4) { border-left: 1px solid var(--hair); }
#tk .k-prow.on { background: rgba(244,239,232,.06); }
#tk .k-prow.on::before { content: ""; position: absolute; left: 0; top: 16px; width: 2px; height: 20px; background: var(--go); }
#tk .k-prow .k-lab { height: auto; }
#tk .k-prow.on .k-lab { color: var(--text); }
#tk .k-sw { display: flex; gap: 4px; }
#tk .k-sw button { display: block; width: 34px; height: 34px; padding: 4px; box-shadow: inset 0 0 0 1px transparent; }
#tk .k-sw button::before { content: ""; display: block; width: 100%; height: 100%; background: var(--c); box-shadow: inset 0 0 0 1px rgba(255,255,255,.22); }
#tk .k-sw button.on { box-shadow: inset 0 0 0 2px var(--text); }
#tk .k-sw button:hover:not(.on) { box-shadow: inset 0 0 0 1px rgba(244,239,232,.5); }
#tk .k-cyc { display: flex; align-items: center; }
#tk .k-prow.on .k-arr { color: var(--text); }
#tk .k-cyc .k-arr { width: 32px; }
#tk .k-cyc .k-val { width: 116px; font-size: 16px; letter-spacing: .08em; display: flex; align-items: center; justify-content: center; gap: 9px; }
#tk .k-cyc .k-val > i.fc { width: 9px; height: 9px; display: block; }
#tk .k-pscale { display: flex; gap: 9px; margin-left: 12px; height: 22px; --trk: 4px; }
#tk .k-pscale .k-opt { width: 1px; height: 22px; }
#tk .k-pscale .k-opt::after { left: 0; }
#tk .k-pscale > .k-opt.on::after { left: -3px; right: auto; width: 7px; }
#tk .k-pscale > .k-opt.on:first-child::after { left: 0; } #tk .k-pscale > .k-opt.on:last-child::after { left: -6px; }
#tk .k-num { font-size: 19px !important; font-weight: 700 !important; letter-spacing: 0 !important; }

/* a guest in a LAN party: the host picks the mode, the world, the course and the format */
#tk.guest .k-modes, #tk.guest .k-worlds, #tk.guest .s-course, #tk.guest .s-format { pointer-events: none; opacity: .55; }
#tk.guest .s-course .k-lab::after { content: ' · Host picks'; white-space: pre; color: var(--go); }
@media (prefers-reduced-motion: reduce) { #tk *, #tk *::before, #tk *::after { animation: none !important; transition: none !important; } }

/* the course's and the ship's one-liners, quiet, under their data */
#tk .k-line { height: 18px; margin-top: 3px; font-size: 13px; font-weight: 400; letter-spacing: .01em; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#tk .s-ship .k-line { width: 230px; }
/* a world with something new: a small orange square at its name's shoulder (out of the flow: the row stays centred) */
#tk .k-world .k-new { position: absolute; right: 3px; top: calc(50% - 9px); width: 4px; height: 4px; background: var(--go); opacity: .9; }
/* the game's wordmark: a small tab hanging from the top strip's left end (over the sky it was lost) */
#tk .k-mark { position: absolute; left: 0; top: var(--topH); padding: 9px 22px 10px 48px; font-size: 13px; font-weight: 700; letter-spacing: .24em; line-height: 1; color: rgba(244,239,232,.92); background: var(--strip); backdrop-filter: blur(2px); clip-path: polygon(0 0, 100% 0, 100% calc(100% - 9px), calc(100% - 9px) 100%, 0 100%); pointer-events: none; white-space: nowrap; transition: opacity .25s; }
#tk .k-mark b { font-weight: 700; color: var(--go); }
#tk.state-world .k-mark, #tk.state-course .k-mark, #tk.state-paint .k-mark, #tk.state-how .k-mark { opacity: .3; }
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

type Stop = 'course' | 'how' | 'ship' | 'format' | 'rival' | 'start'
type TStop = 'mode' | 'world' | 'u0' | 'u1' | 'u2'
type Sheet = 'course' | 'paint' | 'world' | 'how' | null

export class TitleMenu {
  readonly el: HTMLElement
  private v: MenuView | null = null
  private st = { row: 'bot' as 'bot' | 'top', focus: 'start' as Stop, tfocus: 'world' as TStop, sheet: null as Sheet, sel: 0, prow: 0, wsel: 0, kb: false }
  /** The paint as the sheet opened (Esc puts it back). */
  private paint0: MenuPaint | null = null
  /** The row the world sheet was opened from. */
  private rowBefore: 'bot' | 'top' = 'bot'
  private keys: Record<string, string> = {}
  private startHtml = ''
  private lastPt: [number, number] | null = null
  private padPrev: Record<number, boolean> = {}
  private padAxis = { x: 0, y: 0, t: 0 }
  private routes = new Map<number, string>()
  private nameBox: [number, number, number, number] | null = null
  private namePress: [number, number] | null = null
  private s = 1
  private q = <T extends HTMLElement = HTMLElement>(sel: string) => this.el.querySelector(sel) as T

  constructor(private a: MenuActions, private S: MenuStatic) {
    const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style)
    const title = document.getElementById('title')!
    this.el = document.createElement('div')
    this.el.id = 'tk'
    this.el.innerHTML = `
      <div class="k-strip t"></div><div class="k-strip b"></div>
      <div class="k-edge" style="top:var(--topH)"></div><div class="k-edge" style="top:var(--botY)"></div>
      <div class="k-vr v1"></div><div class="k-vr v2"></div>
      <div class="k-slotbg sb-course"></div><div class="k-slotbg sb-paint"></div>
      <button class="k-namehit" aria-label="All worlds"></button>
      <div class="k-mark k-ui" aria-hidden="true">THE DISTANCE BETWEEN <b>US</b></div>
      <header class="k-top k-ui">
        <nav class="k-modes k-scale" role="radiogroup" aria-label="Mode">${(['race', 'hunt', 'free'] as MenuMode[]).map((m) => `<button class="k-opt" role="radio" data-mode="${m}">${MODE_NAME[m]}</button>`).join('')}</nav>
        <nav class="k-worlds" aria-label="World"><button class="k-qe" data-qe="-1" aria-label="Previous world">${K('Q')}</button><span class="k-wtrack k-scale" role="radiogroup"></span><button class="k-qe" data-qe="1" aria-label="Next world">${K('E')}</button></nav>
        <div class="k-utils">
          <button class="k-util" data-u="0"><svg viewBox="0 0 16 16"><circle cx="6" cy="5.5" r="2.3"/><path d="M1.8 13.2c.5-2.4 2.2-3.7 4.2-3.7s3.7 1.3 4.2 3.7"/><path d="M10.6 3.4a2.2 2.2 0 1 1 .3 4.3M11.6 9.6c1.4.3 2.4 1.4 2.7 3.4"/></svg>Party<span class="cnt"></span><span class="dot"></span></button>
          <button class="k-util" data-u="1"><svg viewBox="0 0 16 16"><path d="M8 1.8l1.7 4.3 4.5.3-3.5 2.9 1.1 4.4L8 11.3l-3.8 2.4 1.1-4.4-3.5-2.9 4.5-.3z"/></svg>What's new<span class="dot"></span></button>
          <button class="k-util" data-u="2"><svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/></svg>Settings</button>
        </div>
      </header>
      <footer class="k-bot k-ui">
        <div class="k-stop s-course" data-stop="course">
          <div class="k-lab k-cidx">Course</div>
          <div class="k-row">
            <button class="k-arr l" data-step="-1" aria-label="Previous course">${ARRL}</button>
            <button class="k-cbtn" data-sheet="course" aria-label="All courses" aria-haspopup="listbox"><span class="k-cname"></span>${CARET}</button>
            <button class="k-arr r" data-step="1" aria-label="Next course">${ARRR}</button>
          </div>
          <div class="k-sub k-cdata"></div>
          <div class="k-line k-cline"></div>
        </div>
        <div class="k-stop s-how" data-stop="how">
          <div class="k-lab k-hlab">How it plays</div>
          <div class="k-row"><button class="k-cbtn" data-sheet="how" aria-haspopup="dialog"><span class="k-cname k-hval"></span>${CARET}</button></div>
          <div class="k-sub k-cdata k-hline"></div>
        </div>
        <div class="k-stop s-ship" data-stop="ship">
          <div class="k-lab">Ship</div>
          <div class="k-row">
            <button class="k-arr l" data-step="-1" aria-label="Previous ship">${ARRL}</button>
            <span class="k-val k-sname"></span>
            <button class="k-arr r" data-step="1" aria-label="Next ship">${ARRR}</button>
          </div>
          <div class="k-sub"><button class="k-paint" data-sheet="paint" aria-haspopup="dialog"><span class="chip"></span>Paint<svg class="k-go" viewBox="0 0 5 9" aria-hidden="true"><path d="M0 0l5 4.5L0 9z"/></svg></button></div>
          <div class="k-line k-sline"></div>
        </div>
        <div class="k-stop s-format" data-stop="format">
          <div class="k-lab">Format</div>
          <div class="k-row"><div class="k-fseg k-scale" role="radiogroup" aria-label="Format">${SUBS.map((s) => `<button class="k-opt" role="radio" data-sub="${s}">${SUB_NAME[s]}</button>`).join('')}</div></div>
        </div>
        <div class="k-stop s-rival" data-stop="rival">
          <div class="k-lab">Rival skill</div>
          <div class="k-row">
            <button class="k-arr l" data-step="-1" aria-label="Easier rivals">${ARRL}</button>
            <span class="k-val k-rval"></span>
            <button class="k-arr r" data-step="1" aria-label="Harder rivals">${ARRR}</button>
          </div>
          <div class="k-sub"><div class="k-rscale k-scale" aria-hidden="true">${S.rivals.map(() => '<i class="k-opt"></i>').join('')}</div><span class="k-rnote">Alone, against your ghost</span></div>
        </div>
        <div class="k-stop s-keys"><div class="k-lab">Controls</div><div class="k-keys"></div></div>
        <div class="k-stop s-start" data-stop="start"><button class="k-start" data-go="1"><span class="lbl"><span class="big">Start race</span><span class="sm"></span></span><span class="k-key">Enter</span></button></div>
      </footer>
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
    addEventListener('resize', () => this.layout())
    this.layout()
    // (Measured again once the fonts are in: the hint and the ring are placed by measuring text.)
    void document.fonts?.ready.then(() => { this.fit(); this.layout(); const cl = this.q('.k-cline'); if (cl.dataset.full) this.fitLine(cl, cl.dataset.full) })
    // (The course's line is first set while the title is still hidden — no width to measure: fitted again when it gets one.)
    const cl = this.q('.k-cline')
    new ResizeObserver(() => { if (cl.clientWidth && cl.dataset.full) this.fitLine(cl, cl.dataset.full) }).observe(cl)
  }

  /** The 1600 × 900 design scaled to the window: by its height, or its width if that is narrower; extra width goes into
   *  the gutters, extra height into the window between the strips. */
  layout(): void {
    const W = innerWidth, H = innerHeight
    // (Small windows: the row may close up to 1480 wide (every gap still ≥ 14 px) and the window between the strips give up
    //  height, so a 1366 × 768 laptop reads ~12 px instead of ~11; extra width still goes to the gutters.)
    const s0 = Math.min(W / 1600, H / 900)
    const s = (this.s = s0 >= 1 ? s0 : Math.min(W / 1480, H / 820, 1))
    const wl = W / s, hl = H / s
    const t = document.getElementById('title')!.style
    t.setProperty('--ks', String(s)); t.setProperty('--kwl', `${wl}px`); t.setProperty('--khl', `${hl}px`)
    this.el.style.setProperty('--botY', `${hl - BOT_H}px`)
    this.el.style.setProperty('--ex', `${Math.max(-120, wl - 1600)}px`)
    const tr = this.q('.k-wtrack')
    if (tr) { const r = this.rect(tr); this.el.style.setProperty('--wx', `${r.x + r.w / 2}px`) }
    this.place(true)
  }

  // ───────────────────────── rendering ─────────────────────────
  render(v: MenuView): void {
    const first = !this.v
    this.v = v
    const st = this.st
    if (first) st.wsel = Math.max(0, v.worlds.findIndex((w) => w.id === v.world))
    // (A stop that isn't there in this mode: back to START.)
    if (!this.order().includes(st.focus)) st.focus = 'start'
    if (st.sheet === 'course' && v.mode !== 'race') st.sheet = null
    if (st.sheet === 'how' && !v.how) st.sheet = null
    // modes
    for (const b of this.el.querySelectorAll<HTMLElement>('.k-modes .k-opt')) { const on = b.dataset.mode === v.mode; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on)) }
    // worlds
    const wk = v.worlds.map((w) => w.id + w.name + (w.fresh ? '*' : '')).join() + '|' + v.world
    if (this.keys.worlds !== wk) {
      this.keys.worlds = wk
      this.q('.k-wtrack').innerHTML = v.worlds.map((w) => `<button class="k-world k-opt${w.id === v.world ? ' on' : ''}" role="radio" aria-checked="${w.id === v.world}" data-w="${esc(w.id)}">${esc(w.name)}${w.fresh && w.id !== v.world ? '<i class="k-new" aria-label="new"></i>' : ''}</button>`).join('')
      requestAnimationFrame(() => this.layout())
    }
    // bottom row: which stops show
    const race = v.mode === 'race'
    const show = (sel: string, on: boolean) => { const e = this.q(sel); if (e) e.style.display = on ? '' : 'none' }
    show('.s-course', race); show('.s-format', race); show('.s-rival', race && v.party === 'none'); show('.s-how', !race && !!v.how); show('.s-keys', !race && !!v.how)
    // course
    const c = v.courses[v.course]
    if (race && c) {
      this.q('.k-cname').textContent = c.name
      this.q('.k-cidx').innerHTML = `<span>Course <span class="n">${tn(v.course + 1)}</span> of ${tn(v.courses.length)}${c.laps > 1 ? ` · ${tn(c.laps)} laps` : ''}</span>`
      this.fitLine(this.q('.k-cline'), c.line)
      this.q('.s-course .k-cdata').innerHTML = `<span><b>${tn(c.km)}</b><span class="u">km</span></span><span>Best <b>${c.best ? tn(c.best) : '—'}</b></span><span>${MEDAL}Gold target <b>${tn(c.gold)}</b></span>`
    }
    // how it plays
    if (v.how) {
      this.q('.k-hlab').textContent = v.how.label
      this.q('.k-hval').textContent = v.how.value
      this.q('.k-hline').innerHTML = v.how.line
      this.q('.k-howt').textContent = v.how.value
      this.q('.s-keys .k-keys').innerHTML = v.how.keys.map(([ks, w]) => `<span><span class="ks">${ks.map((k) => K(esc(k))).join('')}</span>${esc(w)}</span>`).join('')
      this.q('.k-hlist').innerHTML = v.how.rows.map(([t, d]) => t ? `<div class="k-hrow"><b>${esc(t)}</b><span>${d}</span></div>` : `<div class="k-hrow wide"><span>${d}</span></div>`).join('')
    }
    // ship + paint chip
    this.q('.k-sname').textContent = v.ship
    this.q('.k-sline').textContent = v.shipLine
    this.q<HTMLElement>('.k-paint .chip').style.background = `linear-gradient(135deg, ${hexS(v.paint.body)} 0 50%, ${hexS(v.paint.trim)} 50% 100%)`
    // format
    for (const b of this.el.querySelectorAll<HTMLElement>('.k-fseg .k-opt')) {
      const on = b.dataset.sub === v.sub; b.classList.toggle('on', on); b.setAttribute('aria-checked', String(on))
      // (A party has no TIME TRIAL: no ghost of a race with friends.)
      b.style.display = b.dataset.sub === 'trial' && v.party !== 'none' ? 'none' : ''
    }
    // rival skill (TIME TRIAL has none: the slot says why, its arrows gone)
    const trial = v.sub === 'trial'
    this.q('.s-rival').classList.toggle('off', trial)
    this.q('.k-rval').textContent = trial ? '—' : this.S.rivals[v.rival] ?? ''
    this.q('.k-rscale').style.display = trial ? 'none' : ''
    this.q('.k-rnote').style.display = trial ? '' : 'none'
    this.el.querySelectorAll('.k-rscale .k-opt').forEach((t, i) => t.classList.toggle('on', i === v.rival))
    this.syncStart(); this.syncUtils()
    this.renderSheets()
    this.fit()
    this.paintState()
  }

  private renderSheets(): void {
    const v = this.v!, st = this.st
    // course sheet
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
        this.q('.k-clist').innerHTML = v.courses.map((k, i) => `<button class="k-crow" data-c="${i}">
          <span class="nm"><span class="t">${esc(k.name)}</span>${k.flag ? `<span class="flag">${esc(k.flag)}</span>` : ''}</span>
          <span class="best${k.best ? '' : ' none'}">${k.best ? `${k.medal}<span>${tn(k.best)}</span>` : '—'}</span><span class="km"><span>${tn(k.km)} km</span></span>
          <span class="more"><div class="desc">${esc(k.line)}</div><svg class="k-route" viewBox="0 0 400 40" preserveAspectRatio="none">${this.route(k)}</svg>
            <div class="facts"><span>Gates<b>${tn(k.gates)}</b></span><span>Racers<b>${tn(k.racers)}</b></span><span>${MEDAL}Gold target<b>${tn(k.gold)}</b></span></div></span></button>`).join('')
      }
    }
    // world sheet
    if (st.sheet === 'world') {
      const wk = JSON.stringify(v.worlds) + v.here
      if (this.keys.wsheet !== wk) {
        this.keys.wsheet = wk
        this.q('.k-wlist').innerHTML = v.worlds.map((x, i) => `<button class="k-wrow" data-wi="${i}"><span class="th" style="background-image:${x.thumb}"></span>` +
          `<span class="nm"><b>${esc(x.name)}${x.id === v.here ? '<span class="cur">CURRENT</span>' : x.fresh ? '<span class="cur new">NEW</span>' : ''}</b><i>${esc(x.blurb)}</i></span>` +
          `<span class="st${x.raced ? ' has' : ''}">${x.total ? `${tn(x.raced)} of ${tn(x.total)} raced` : ''}</span></button>`).join('')
      }
    }
    // paint sheet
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
    this.q('.k-ptitle').textContent = `${v.ship[0] + v.ship.slice(1).toLowerCase()} — changes show on the craft`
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

  /** The course's line as a strip: its long axis left to right (start on the left), across exaggerated so bends read;
   *  a tick at every gate, the start a hollow square, the finish a chequered one. */
  private route(k: MenuCourse): string {
    const hit = this.routes.get(k.i)
    if (hit) return hit
    const r = this.a.route(k.i)
    if (!r || r.xs.length < 2) return ''
    const n = r.xs.length
    let mx = 0, mz = 0
    for (let i = 0; i < n; i++) { mx += r.xs[i]; mz += r.zs[i] }
    mx /= n; mz /= n
    // (The long axis: start → finish for a point-to-point line, the principal axis for a loop.)
    let ax: number, az: number
    if (!r.loop) { ax = r.xs[n - 1] - r.xs[0]; az = r.zs[n - 1] - r.zs[0] }
    else { let sxx = 0, szz = 0, sxz = 0; for (let i = 0; i < n; i++) { const x = r.xs[i] - mx, z = r.zs[i] - mz; sxx += x * x; szz += z * z; sxz += x * z } const th = 0.5 * Math.atan2(2 * sxz, sxx - szz); ax = Math.cos(th); az = Math.sin(th) }
    const L = Math.hypot(ax, az) || 1; ax /= L; az /= L
    const u = new Array<number>(n), w = new Array<number>(n)
    let u0 = Infinity, u1 = -Infinity, w0 = Infinity, w1 = -Infinity
    for (let i = 0; i < n; i++) { const x = r.xs[i] - mx, z = r.zs[i] - mz; u[i] = x * ax + z * az; w[i] = -x * az + z * ax; u0 = Math.min(u0, u[i]); u1 = Math.max(u1, u[i]); w0 = Math.min(w0, w[i]); w1 = Math.max(w1, w[i]) }
    const kx = 368 / Math.max(1, u1 - u0), ky = Math.min(kx * 6, 26 / Math.max(1, w1 - w0))
    const P = (i: number): [number, number] => [12 + (u[i] - u0) * kx, 20 + (w[i] - (w0 + w1) / 2) * ky]
    const pts = Array.from({ length: n }, (_, i) => P(i))
    let s = `<path d="M${pts.map((p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' L')}" fill="none" stroke="#ff6a1a" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`
    // gates: evenly along the line's length (a lap's worth on a loop raced more than once)
    const arc = [0]; for (let i = 1; i < n; i++) arc.push(arc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], (pts[i][1] - pts[i - 1][1]) / Math.max(1e-6, ky / kx)))
    const g = Math.max(0, Math.round(k.gates / Math.max(1, k.laps))), A = arc[n - 1]
    let j = 0
    for (let q = 1; q <= g; q++) {
      const at = (q / (g + 1)) * A
      while (j < n - 2 && arc[j + 1] < at) j++
      const p = pts[j]
      s += `<line x1="${p[0].toFixed(1)}" y1="${(p[1] - 5).toFixed(1)}" x2="${p[0].toFixed(1)}" y2="${(p[1] + 5).toFixed(1)}" stroke="rgba(244,239,232,.5)" stroke-width="1" vector-effect="non-scaling-stroke"/>`
    }
    const [sx, sy] = pts[0], [ex, ey] = pts[n - 1]
    s += `<rect x="${(sx - 4).toFixed(1)}" y="${(sy - 4).toFixed(1)}" width="8" height="8" fill="#0d0c15" stroke="#f4efe8" stroke-width="1.5" vector-effect="non-scaling-stroke"/>`
    const fx = r.loop ? sx + 8 : ex - 6
    s += `<rect x="${fx.toFixed(1)}" y="${(ey - 6).toFixed(1)}" width="12" height="12" fill="#f4efe8"/><rect x="${fx.toFixed(1)}" y="${(ey - 6).toFixed(1)}" width="6" height="6" fill="#0d0c15"/><rect x="${(fx + 6).toFixed(1)}" y="${ey.toFixed(1)}" width="6" height="6" fill="#0d0c15"/>`
    this.routes.set(k.i, s)
    return s
  }

  /** Long values shrink to their slot (down to a floor), so nothing runs under an arrow. */
  private fit(): void {
    const f = (sel: string, max: number, min: number) => {
      const el = this.q(sel); if (!el) return
      el.style.fontSize = max + 'px'
      let fs = max
      while (el.scrollWidth > el.clientWidth + 1 && fs > min) { fs -= 0.5; el.style.fontSize = fs + 'px' }
    }
    f('.k-cname', 28, 20); f('.k-hval', 28, 20); f('.k-sname', 20, 16); f('.k-rval', 17, 15); f('.k-start .big', 20, 14)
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
    if (pt) {
      u[0].classList.toggle('live', pt.classList.contains('live'))
      u[0].classList.toggle('near', pt.classList.contains('near') && !pt.classList.contains('live'))
      const n = pt.querySelector('i')?.textContent ?? ''
      const cnt = u[0].querySelector('.cnt')!; if (cnt.textContent !== n) cnt.textContent = n
    }
    u[1].classList.toggle('fresh', !!news?.classList.contains('fresh'))
  }

  // ───────────────────────── state ─────────────────────────
  private order(): Stop[] {
    const v = this.v
    if (!v) return ['start']
    if (v.mode !== 'race') return v.how ? ['how', 'ship', 'start'] : ['ship', 'start']
    // (No RIVAL SKILL in a party — the host's rules — nor in TIME TRIAL, which has none.)
    return v.party !== 'none' || v.sub === 'trial' ? ['course', 'ship', 'format', 'start'] : ['course', 'ship', 'format', 'rival', 'start']
  }
  private tOrder(): TStop[] {
    const t: TStop[] = ['mode', 'world']
    if (!this.q('.k-util[data-u="0"]').classList.contains('hide')) t.push('u0')
    t.push('u1', 'u2')
    return t
  }
  /** A sheet is open (the 3D name steps back). */
  get dim(): boolean { return !!this.st.sheet }

  private paintState(): void {
    const st = this.st
    this.el.querySelectorAll('.k-stop').forEach((s) => s.classList.toggle('f-on', st.row === 'bot' && !st.sheet && (s as HTMLElement).dataset.stop === st.focus))
    this.el.className = (st.kb ? 'kb' : '') + (st.sheet ? ` sheet-open state-${st.sheet}` : '') + (this.v?.party === 'guest' ? ' guest' : '')
    this.place(false)
  }
  private refresh(): void { if (this.v) { this.renderSheets(); this.paintState() } }

  /** A rect in the menu's own (unscaled) pixels. */
  private rect(el: Element): { x: number; y: number; w: number; h: number } {
    const r = el.getBoundingClientRect(), s = this.s
    return { x: r.left / s, y: r.top / s, w: r.width / s, h: r.height / s }
  }

  private hintFor(): string {
    const st = this.st, v = this.v
    if (st.sheet === 'course') return `<span>${UD}Browse</span><span>${K('Enter')}Choose</span><span>${K('Esc')}Close</span>`
    if (st.sheet === 'paint') return `<span>${UD}Setting</span><span>${LR}Change</span><span>${K('Enter')}Done</span><span>${K('Esc')}Cancel</span>`
    if (st.sheet === 'world') return `<span>${UD}Browse</span><span>${QE}Step</span><span>${K('Enter')}Choose</span><span>${K('Esc')}Close</span>`
    if (st.sheet === 'how') return `<span>${K('Enter')}Done</span><span>${K('Esc')}Close</span>`
    if (st.row === 'top') {
      const t = st.tfocus
      if (t === 'mode') return `<span>${LR}Race, Hunt or Free roam</span><span>${K('Tab')}World</span><span>${K(AR.d)}Back to setup</span>`
      if (t === 'world') return `<span>${QE}Change world</span><span>${K('Enter')}All worlds</span><span>${K(AR.d)}Back to setup</span>`
      return `<span>${K('Enter')}Open</span><span>${LR}Next</span><span>${K(AR.d)}Back to setup</span>`
    }
    const o = this.order(), f = st.focus
    const next = o[(o.indexOf(f) + 1) % o.length]
    const NAME: Record<Stop, string> = { course: 'Course', how: 'How it plays', ship: 'Ship', format: 'Format', rival: 'Rival skill', start: v?.mode === 'race' ? 'Start race' : 'Start' }
    const tab = `<span>${K('Tab')}${NAME[next]}</span>`
    if (f === 'course') return `<span>${LR}Change course</span><span>${K(AR.d)}All courses</span>${tab}`
    if (f === 'how') return `<span>${K(AR.d)}How it plays</span>${tab}`
    if (f === 'ship') return `<span>${LR}Change ship</span><span>${K(AR.d)}Paint</span>${tab}`
    if (f === 'format') return `<span>${LR}Change format</span>${tab}`
    if (f === 'rival') return `<span>${LR}Easier or harder</span>${tab}`
    return `<span>${K('Enter')}${v?.mode === 'race' ? 'Race' : 'Go'}</span><span>${K('Tab')}${NAME[o[0]]}</span><span>${K(AR.u)}World</span>`
  }

  /** The ring round the focused control, and the hint: under START at rest, a tab on the strip's edge after a key. */
  private place(snap: boolean): void {
    if (!this.v) return
    const st = this.st, ring = this.q('.k-ring'), hint = this.q('.k-hint'), hin = this.q('.k-hint .in')
    if (snap) { ring.classList.add('snap'); hint.classList.add('snap'); requestAnimationFrame(() => requestAnimationFrame(() => { ring.classList.remove('snap'); hint.classList.remove('snap') })) }
    let R: { x: number; y: number; w: number; h: number } | null = null
    const stopEl = (f: string) => this.q(`.k-stop[data-stop="${f}"]`)
    if (st.kb && !st.sheet) {
      if (st.row === 'bot') {
        if (st.focus === 'start') { const b = this.rect(this.q('.k-start')); R = { x: b.x - 6, y: b.y - 6, w: b.w + 12, h: b.h + 12 } }
        else { const s = this.rect(stopEl(st.focus)); R = { x: s.x - 12, y: s.y - 6, w: s.w + 24, h: s.h + 12 } }
      } else {
        const el = st.tfocus === 'mode' ? this.q('.k-modes') : st.tfocus === 'world' ? (this.q('.k-world.on') ?? this.q('.k-wtrack')) : this.q(`.k-util[data-u="${st.tfocus[1]}"]`)
        const t = this.rect(el), px = st.tfocus === 'world' ? 2 : 12
        // (A utility's own left padding is the gap before it: the ring goes round its icon and label.)
        R = st.tfocus.startsWith('u') ? { x: t.x + 26 - 12, y: 8, w: t.w - 26 + 24, h: 48 } : { x: t.x - px, y: 8, w: t.w + px * 2, h: 48 }
      }
    }
    if (R) { ring.style.transform = `translate(${R.x}px,${R.y}px)`; ring.style.width = R.w + 'px'; ring.style.height = R.h + 'px' }
    ring.classList.toggle('show', !!R)
    hin.innerHTML = st.kb ? this.hintFor() : `<span>${K('Tab')}Change the setup</span><span>${K(AR.u)}World</span>`
    hint.classList.remove('down')
    const hw = this.rect(hint).w
    const wl = innerWidth / this.s, botY = innerHeight / this.s - BOT_H
    let hx = 0, hy = 0
    if (!st.kb) { const b = this.rect(this.q('.k-start')); hx = b.x + b.w - hw; hy = b.y + b.h + 10 }
    else if (R && st.row === 'top') { hint.classList.add('down'); hx = R.x; hy = 64; if (st.tfocus.startsWith('u')) hx = R.x + R.w - hw }
    else if (R) { hx = R.x; hy = botY - 34 + 1; if (st.focus === 'start' || st.focus === 'rival') hx = Math.min(R.x, R.x + R.w - hw) }
    hx = Math.max(st.kb ? 36 : 48, Math.min((st.kb ? wl - 36 : wl - 48) - hw, hx))
    hint.style.transform = `translate(${Math.round(hx)}px,${Math.round(hy)}px)`
    hint.classList.add('show')
  }

  /** A one-liner too long for its slot is cut back to its last whole clause that fits (at a comma, a dash or a full
   *  stop) — never mid-phrase behind an ellipsis. Measured unscaled (the whole menu scales by one transform); strictly: a
   *  0.6 px overflow still drew the ellipsis.) */
  private fitLine(el: HTMLElement, text: string): void {
    el.dataset.full = text
    el.textContent = text
    if (el.scrollWidth <= el.clientWidth) return
    const parts = text.replace(/[.\s]+$/, '').split(/(?<=[,;—])\s+|\s+(?=[—–-]\s)/)
    for (let n = parts.length - 1; n >= 1; n--) {
      el.textContent = parts.slice(0, n).join(' ').replace(/[,;\s—–-]+$/, '') + '.'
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
    if (f === 'course' && v.courses.length && v.party !== 'guest') { const n = v.courses.length; this.a.course(v.courses[(v.course + n + d) % n].i, true) }
    else if (f === 'ship') this.a.ship(d)
    else if (f === 'format' && v.party !== 'guest') {
      const subs = SUBS.filter((s) => s !== 'trial' || v.party === 'none'), i = subs.indexOf(v.sub)
      const j = Math.max(0, Math.min(subs.length - 1, i + d)); if (j !== i) this.a.sub(subs[j])
    } else if (f === 'rival' && v.sub !== 'trial') { const j = Math.max(0, Math.min(this.S.rivals.length - 1, v.rival + d)); if (j !== v.rival) this.a.rival(j) }
  }
  private openSheet(s: Sheet): void {
    const v = this.v!, st = this.st
    if (s === 'course') { if (v.mode !== 'race' || v.party === 'guest') return; st.row = 'bot'; st.focus = 'course'; st.sel = Math.max(0, v.course) }
    if (s === 'paint') { st.row = 'bot'; st.focus = 'ship'; this.paint0 = { ...v.paint } }
    if (s === 'how') { if (!v.how) return; st.row = 'bot'; st.focus = 'how' }
    // (Opened by Q / E from the setup row, closing it goes back there.)
    if (s === 'world') { if (v.party === 'guest') return; this.rowBefore = st.row; st.row = 'top'; st.tfocus = 'world'; st.wsel = Math.max(0, v.worlds.findIndex((w) => w.id === v.world)) }
    st.sheet = s
    this.refresh()
  }
  private closeSheet(): void {
    if (this.st.sheet === 'course') this.a.courseHover(null)
    if (this.st.sheet === 'world') { this.a.worldHover(null); this.st.row = this.rowBefore }
    this.st.sheet = null; this.paint0 = null; this.refresh()
  }
  private openWorlds(step: number): void {
    const v = this.v!
    if (v.party === 'guest') return
    if (this.st.sheet !== 'world') this.openSheet('world')
    if (step) { this.st.wsel = (this.st.wsel + v.worlds.length + step) % v.worlds.length; this.a.worldHover(v.worlds[this.st.wsel].id); this.refresh() }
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
      if (k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') { pd(); st.wsel = (st.wsel + v.worlds.length + (k === 'ArrowUp' || k === 'ArrowLeft' ? -1 : 1)) % v.worlds.length; this.a.worldHover(v.worlds[st.wsel].id); this.refresh(); return true }
      if (k === 'KeyQ' || k === 'KeyE') { this.openWorlds(k === 'KeyQ' ? -1 : 1); return true }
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
    if (k === 'KeyQ' || k === 'KeyE') { this.openWorlds(k === 'KeyQ' ? -1 : 1); return true }
    if (k === 'Tab') {
      pd()
      const d = shift ? -1 : 1
      if (st.row === 'bot') { const o = this.order(); st.focus = o[(o.indexOf(st.focus) + o.length + d) % o.length] }
      else { const o = this.tOrder(); st.tfocus = o[(o.indexOf(st.tfocus) + o.length + d) % o.length] }
      this.refresh(); return true
    }
    if (k === 'ArrowUp') { pd(); if (st.row === 'bot') { st.row = 'top'; st.tfocus = 'world'; this.refresh() } return true }
    if (k === 'ArrowDown') {
      pd()
      if (st.row === 'top') { st.row = 'bot'; this.refresh(); return true }
      if (st.focus === 'course') this.openSheet('course')
      else if (st.focus === 'ship') this.openSheet('paint')
      else if (st.focus === 'how') this.openSheet('how')
      return true
    }
    if (k === 'ArrowLeft' || k === 'ArrowRight') {
      pd()
      const d = k === 'ArrowLeft' ? -1 : 1
      if (st.row === 'bot') this.change(d)
      else if (st.tfocus === 'world') this.openWorlds(d)
      else if (st.tfocus === 'mode') { if (v.party !== 'guest') { const M: MenuMode[] = ['race', 'hunt', 'free'], j = M.indexOf(v.mode) + d; if (j >= 0 && j < 3) this.a.mode(M[j]) } }
      else { const o = this.tOrder().filter((t) => t.startsWith('u')), i = o.indexOf(st.tfocus); st.tfocus = o[Math.max(0, Math.min(o.length - 1, i + d))]; this.refresh() }
      return true
    }
    if (k === 'Enter') {
      pd()
      if (st.kb && st.row === 'top') {
        if (st.tfocus === 'world') { this.openWorlds(0); return true }
        if (st.tfocus.startsWith('u')) { this.util(+st.tfocus[1]); return true }
      }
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
      if (this.st.sheet && !t.closest?.('#tk .k-sheet, #tk .k-bot, #tk .k-worlds, #tk .k-namehit')) this.closeSheet()
    })
    // (Hover parks the hidden focus, so a later key carries on from there.)
    el.querySelectorAll<HTMLElement>('.k-stop').forEach((s) => s.addEventListener('pointerenter', () => { if (this.st.kb || this.st.sheet || !s.dataset.stop) return; this.st.row = 'bot'; this.st.focus = s.dataset.stop as Stop }))
    // (Pointing at a world or a course boots it behind the menu — main.ts's own delay and rules: a click is then a
    //  cross-fade, not a load.)
    let hov = ''
    el.addEventListener('pointerover', (e) => {
      const t = e.target as HTMLElement, v = this.v
      if (!v) return
      const w = t.closest<HTMLElement>('.k-world'), r = t.closest<HTMLElement>('.k-crow'), wr = t.closest<HTMLElement>('.k-wrow')
      const key = w ? 'w' + w.dataset.w : r ? 'c' + r.dataset.c : wr ? 'r' + wr.dataset.wi : ''
      if (key === hov) return
      hov = key
      if (w && w.dataset.w !== v.world) this.a.worldHover(w.dataset.w!)
      if (r) { const c = v.courses[+r.dataset.c!]; if (c && +r.dataset.c! !== v.course) this.a.courseHover(c.i) }
      if (wr && !this.st.kb && this.st.wsel !== +wr.dataset.wi!) { this.st.wsel = +wr.dataset.wi!; this.a.worldHover(v.worlds[this.st.wsel].id); this.refresh() }
    })
    el.addEventListener('pointerout', (e) => {
      const t = e.target as HTMLElement, to = e.relatedTarget as HTMLElement | null
      if (t.closest('.k-world') && !to?.closest?.('.k-world')) { hov = ''; this.a.worldHover(null) }
    })
    const nh = this.q('.k-namehit')
    nh.addEventListener('pointerdown', (e) => { this.namePress = [e.clientX, e.clientY] })
    el.addEventListener('click', (e) => {
      const t = e.target as HTMLElement, v = this.v
      if (!v) return
      const st = this.st
      const b = t.closest<HTMLElement>('button')
      if (!b) return
      if (b.classList.contains('k-namehit')) {
        const p = this.namePress; this.namePress = null
        if (p && Math.abs(p[0] - e.clientX) + Math.abs(p[1] - e.clientY) > 5) return // (a drag round the craft)
        this.openWorlds(0); return
      }
      if (b.dataset.mode) { if (b.dataset.mode !== v.mode) this.a.mode(b.dataset.mode as MenuMode); return }
      if (b.dataset.qe) { this.openWorlds(+b.dataset.qe); return }
      if (b.dataset.w) {
        if (b.dataset.w === v.world) { if (st.sheet === 'world') this.closeSheet(); else this.openWorlds(0); return }
        if (st.sheet) this.closeSheet()
        this.a.world(b.dataset.w); return
      }
      if (b.dataset.wi !== undefined) { st.wsel = +b.dataset.wi; this.chooseWorld(); return }
      if (b.dataset.u !== undefined) { this.util(+b.dataset.u); return }
      if (b.dataset.go) { this.a.start(); return }
      if (b.dataset.sheet) { const s = b.dataset.sheet as Sheet; if (st.sheet === s) this.closeSheet(); else { if (st.sheet) this.closeSheet(); this.openSheet(s) } return }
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
