// The Distance Between Us — entry. Loop, modes (race / hunt), rendering of every racer, impacts,
// HUD, quality, test hooks.
import { TurnArrows } from './cityarrows'
import { CELL, DECK_Y, TRAIN_LINES, TRAIN_TRACK, TRAIN_Y, TRUNK_I, TRUNK_Y, uvOf, xzOf } from './citylayout'
import { CityTrains, type RaceTrain } from './citytrain'
import '@fontsource/chakra-petch/400.css'
import '@fontsource/chakra-petch/500.css'
import '@fontsource/chakra-petch/600.css'
import '@fontsource/chakra-petch/700.css'
import * as THREE from 'three'
import { FIRE_U, DETAIL_U, patchStandard, WORLD_GLSL } from './shaders'
import { Canyon, WATER_T } from './canyon'
import { startLand, startMountain } from './landjob'
import { AVA_SHAPE } from './avashape'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import { CFG, MACH, REBASE, TILE } from './config'
import { LAND_VETO, PROP_REACH, World, prebuildLand } from './world'
import { primeHullRegions, primeModels, Craft, CRAFT_LOD, ENG_LIGHT, FINISHES, FLAMES, LIVERIES, MODELS, PIECE, type Paint, HL_KNEE } from './craft'
import { HullPieces } from './hullbreak'
import { Fx, resetE, NEAR_FADE } from './particles'
import { PHOTO_CLEAR } from './lod'
import { CHANGELOG, CHANGELOG_LATEST } from './changelog'
import { Trail, Trails } from './trails'
import { LAUNCH, Player } from './player'
import { Combat } from './combat'
import { FLIGHT, FlightCam, FlightCraft, type FlightControls, FLY_LEVEL, UP_REF } from './flight'
import { Shards } from './shards'
import { Rings } from './rings'
import { Tips } from './tips'
import { markCasters, SunShadow } from './shadow'
import { MiniMapGL, rgba, rgbHex, NONE_RGBA } from './minimap'
import { AirTrack, makeBlobs, makeDiscs, makeHeads, makePlasma } from './airtrack'
import { ContactShadows } from './contact'
import { Airfield, Burners, Hulk } from './reentry'
import { cfSnags } from './cfsnags'
import type { MountainTile } from './mountain'
import { AvalancheCloud, lineAt } from './avalanche'
import { seracField, seracGeometry, seracProf, seracProfOf } from './icefall'
import { placeSupported, setFloatTargets } from './placepass'
import { ENV_SETS, loadEnvSets } from './envmodels'
import { CANNON, Cannon, interceptT, MISSILE, Missiles, Rounds, segDist, type Target } from './hunt/weapons'
import { KINDS, Darts, type Kind } from './hunt/enemies'
import { Sound } from './audio'
import { TitleName, liftCraft } from './titlename'
import { TitleMenu, type MenuActions, type MenuHow, type MenuView, type PaintKey } from './titlemenu'
import { onlineEnabled, parseShip, shipCode, type GhostReplay } from './online'
import { OnlineUI, type Baked, type GhostInfo } from './onlineui'
import { Input } from './input'
import { Post } from './post'
import { Scatter, SCATTER_SLICES, WAKE_N, WAKE_U } from './scatter'
import { LOD, drainSwaps, setLodMid, patchLodDither } from './lod'
import { rngState, setRngState } from './rng'
import { idbGet, idbSet } from './store'
import { ANY_FREE, freeAllOff, BALLOONS, BI, biHalf, biLineX, BLACKI, bvLitK, CF, CF_FREE, cfFreeVeto, cfLocalPt, cfRegNear, CFR, GI_AT, GI_FREE, GIR, giFreeVeto, giLocalPt, CR_FREE, CRR, crFreeVeto, BV_FREE, BVR, bvFreeVeto, SU_FREE, SUR, suFreeVeto, EJ_FREE, EJR, ejFreeVeto, BI_FREE, BIR, biFreeVeto, FF_FREE, FFR, ffFreeVeto, LC_AT, LC_FREE, LCR, lcFreeVeto, crOn, CROSSING, CFOREST, cfTop, EJECTA, FLOOD, FLOOD_T, floodDepth, floodLevel, GI, GIANTS, giLineX, LOSTC, lcCourt, lcInSwamp, MOUND_U, RE, reRunwayX, STORM, SU, SULPH, suLineX, suT } from './terrain'
import { boughGeometry, crownGeometry, hollowGeometry, hollowNear, layoutGrove, logGeometry, Shafts, trunkGeometry, trunkProf, fallenEndGeometry } from './giants'
import { BalloonsView, balloonsNear, layoutBalloons } from './balloons'
import { chimneyField, chimneyGeometry, chimneyProf, SteamColumns } from './fumarole'
import { Storm } from './storm'
import { Rain } from './rain'
import { layoutStormTrees, StormTreesView, stormNear, FALL as STORM_FALL } from './stormtrees'
import { isletGeometry, latchCracks, layoutBergs, layoutCracks, layoutIslets, onLake, ridgeSlabs, stormAt, syncCracks } from './blackice'
import { jungleGeometry } from './jungle'
import { layoutRuins, RuinClearings, ruinOff, RuinsView, ruinsNear } from './lostcity'
import { WakePlumes } from './wake'
import { WakeFx } from './wakefx'
import { Puffs as PuffsBench } from './puffs'
import { EruptionColumn, EruptionUmbrella, EruptionView, FLIGHT_S, HIT_R, layoutBombs, ventAt } from './eruption'
import { FloodProps } from './floodprops'
import { riverAt as riverDepth, EV_U } from './terrain'
import { DAYK as SUN_DAYK, LIGHT as SUN_LIGHT } from './terrain'
import { BIOME, biomeOf, type Biome, CRATER_U, DECK, DUST, FREE_MTN, GREEN, groundH, LAND, LAND2, land2H, land2On, landH, landOn, MOUNTAIN_PAGE, MTN_AT, setLand, setLand2, setLand2Region, setProvFit, setWorldShift, REENTRY_ORBIT_SUN, SUN_DIR, WORLD_FADE } from './terrain'
import { PLANET_R, Space, SPACE_U } from './space'
import { MOONS, PLANETS, StarSystem, STAR_BURN, STAR_R, STAR_RESPAWN, STAR_TAU_DOWN, STAR_TAU_UP, starHeatAt } from './system'
import { MOON_KEEP, MOON_LAYERS_U, MOON_TOUCH, MOONS_PER_WORLD, moonHeightJS } from './moons'
import { MOON_RELIEF_CELL, MoonPatch } from './moonpatch'
import { Belt, BELT_RI, BELT_RO, beltDensity, beltEntry } from './belt'
import { SpaceDust } from './spacedust'
/** Shadows are cast along the sun, but never stretched past a ~17° sun (a sun on the horizon threw them 100 m off). */
const SHADOW_Y = Math.max(SUN_DIR[1], 0.3)
import { loadTextures } from './textures'
import { centerline, Course, COURSES, LAPS, lineKm, LOST_CITY, medals, mountainGateZ, openLine, type CourseDef } from './course'
import { AVAL_GRID, AVAL_SETTLE, Race, type Racer } from './race'
import { RaceLine } from './raceline'
import { ChaseCam } from './camera'
import { Debris } from './debris'
import { SHOCK_VIEW, Shock } from './shock'
import { CityMirror } from './cityreflect'
import { DEFAULT_RULES, getParty, type Lobby, type Party } from './net/party'
import { NetTrack, packCraft, packSys, PK_CRAFT, PK_SYS, readCraft, readSys, SNAP_BYTES } from './net/remote'
import { AI_LEVELS, partyColor, PartyUI } from './partyui'
import { FlightHud } from './flighthud'
import { BigWrecks, hugeOf } from './bigwreck'
import { ReplayBuffer, ReplayCam } from './replay'
import { PilotWorld, pilotAt, crewWord, holding, momentPilot, Route, type Pilot, type Where } from './pilots'
import { StyleRun, type StyleEvent } from './style'
import { WorldEvents, EVENT_WORD } from './events'
import { pauseSet, skinScreens } from './screens'
/** '#rrggbb' for a colour, cached (built per frame before: garbage on every HUD tick). */
const hexOf = new Map<number, string>()
function hex(c: number): string { let h = hexOf.get(c); if (!h) { h = '#' + new THREE.Color(c).getHexString(); hexOf.set(c, h) } return h }

const STEP = 1 / 60
const params = new URLSearchParams(location.search)
// The menu's skin. The sharp title menu is the default (body.ui-k, src/titlemenu.ts — the user's pick, 2026-12-29); ?ui=old
// shows the refined one it replaced (body.ui-c), ?ui=classic the plain one before that.
{
  const ui = params.get('ui')
  if (ui === 'old') document.body.classList.replace('ui-k', 'ui-c')
  else if (ui === 'classic') document.body.classList.remove('ui-k', 'ui-c')
}
const UI_K = document.body.classList.contains('ui-k')
// (Its pause screen, results and drawers too — src/screens.ts; before the buttons are wired below.)
if (UI_K) skinScreens()
/** The sharp title menu (body.ui-k): built just before the first showCourse(). */
let tmenu: TitleMenu | null = null
/** The party as the sharp menu last drew it (netSync redraws it on a change). */
let tmenuParty = ''
/** The online boards' UI (src/onlineui.ts): only with the sharp menu, and only when the build has a server (VITE_DBU_API). */
let OUI: OnlineUI | null = null
/** The next race's online ghost (TIME TRIAL, src/onlineui.ts): a board run's tape, baked into a recording (bakeGhost). */
let onlineGhost: { info: GhostInfo; baked: Baked } | null = null
/** A ghost's tape is running through the sim (bakeGhost): the race's events are quiet, nothing is posted. */
let baking = false
/** An iPhone or iPad (iPadOS calls itself a Mac, with touch). */
const IOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent))
/** A device short of memory — a phone, a tablet, or ≤ 4 GB: one world loaded at a time. Each world is a whole WebGL context
 *  (~150–350 MB of GPU memory); keeping the one left asleep for a quick way back, or booting the next behind the menu, put
 *  two in memory — enough for a phone's browser to kill the tab. (?lite forces it.) */
const LITE_MEM = params.has('lite') || IOS || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 4 ||
  (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches)
// Boot timing (tools read window.__boot): where the load spends its main-thread time.
const BOOT: [string, number][] = [['start', performance.now()]]
const bootMark = (name: string) => {
  BOOT.push([name, performance.now()])
  // Booting in a swap frame: the host's loading bar follows these steps.
  if (window.parent !== window) window.parent.postMessage({ type: 'dbu-progress', mark: name }, location.origin)
}
/** Booting behind a running world (a swap, in a frame): hand the main thread back between heavy steps
 *  so the world you are looking at keeps drawing. A no-op on a normal load. */
const EMBED = window.parent !== window
// (A message-channel hop, not setTimeout(0): nested timeouts are clamped to 4 ms after the fifth, and a boot breathes ~100 times
//  — up to ~0.4 s of a world switch spent waiting on nothing.)
const hop = new MessageChannel(), hopQ: (() => void)[] = []
hop.port1.onmessage = () => hopQ.shift()?.()
const breathe = () => (EMBED ? new Promise<void>((r) => { hopQ.push(r); hop.port2.postMessage(0) }) : Promise.resolve())
;(window as unknown as { __boot: typeof BOOT }).__boot = BOOT

// ───────────────────────── seamless world / course swaps ─────────────────────────
// A world is compiled in at load (sky, light, ground, landforms), so a new one is a new instance of
// the game. Not a reload: the top window boots the next instance in a hidden frame over this one —
// this one keeps flying, menu up — and when it is ready it fades in and the old one retires (its
// loop stops, its music fades, its GPU memory freed). The top window hosts every later swap.
let retired = false
/** Pre-booted behind the menu (a world you hovered): ready but dormant — no frames, no sound — until the
 *  host wakes it (dbu-wake), so picking it is a cross-fade, not a load. */
const WARM = new URLSearchParams(location.search).has('warm')
let dormant = false
/** Shown at least once (a pre-booted world only once it's woken): the LAN party's code runs only in a world that's been
 *  in front. (A pre-boot of the next course behind a guest's results saw the party's race on another course, asked the
 *  host page to switch, and a fresh world started the race again from the grid — the guest's finish and results lost.) */
let woken = !WARM
/** Told to sleep, not yet dormant (its sound fading): a wake now still counts. */
let sleeping = false, sleepT = 0
/** Freeze the view (next frame is copied to #freeze, then rendering stops): see the #freeze CSS. */
let freezeWanted = false, frozen = false
/** The course being booted while the menu is held (prewarm's pick): START reads LOADING it. */
let pickLoading: string | null = null
let swapPending: string | null = null
// LAN party (set up near the end of this file; declared here because the menu code reads them from the start).
let party: Party | null = null
let partyUI: PartyUI | null = null
/** A party race in this world: the lobby it came from, each grid slot's racer, my slot. */
let net: { race: number; goAt: number; mySlot: number; bySlot: Map<number, Racer>; host: boolean } | null = null
/** The lobby to line up from at the next startRace (netApply). */
let netLobby: Lobby | null = null
/** A late joiner watching the race under way (asked on the menu; on in the race): not on the grid — their own craft
 *  parked out of it, the finish camera on the friends racing. */
let netWatchWanted = false, netWatching = false
let watchLast: Racer | null = null
/** Quick chat lines on friends' tags (declared here: the tag loops run before the party block below is reached). */
const chatTag = new Map<Racer, { text: string; until: number }>()
/** The dogfight: a friend shot down, till they're back (their marker greys and says DOWN — it read as a live target). */
const pvpDown = new Map<Racer, number>()
function swapTo(id: string, go: boolean | string, sunel?: number): void {
  if (swapPending) return
  try { localStorage.setItem('dbu-course', id) } catch { /* blocked */ }
  // A live handover (flying into or out of a world): no freeze — this one keeps flying while the next
  // boots, and hands over its state the moment that one is ready.
  if (!(typeof go === 'string' && go.startsWith('live'))) freezeWanted = true
  swapPending = COURSES.find((c) => c.id === id)?.name ?? id
  const msg = { type: 'dbu-swap', id, go, sunel }
  if (window.parent !== window) window.parent.postMessage(msg, location.origin)
  else hostSwap(id, go, sunel)
  showCourse()
}
let hosting: { frame: HTMLIFrameElement | null; busy: boolean } = { frame: null, busy: false }
/** The course the visible instance is running (the top page's own at first). */
let frameZ = 1000
let hostCourse = new URLSearchParams(location.search).get('course') ?? ''
function makeFrame(id: string, go: boolean | string, warm: boolean, sunel?: number): HTMLIFrameElement {
  const u = new URL(location.href)
  u.searchParams.set('course', id); u.searchParams.set('embed', '1')
  // (Arriving from ORBIT: the star's height where you came down — the world boots with that light.)
  if (sunel !== undefined) u.searchParams.set('sunel', String(sunel)); else u.searchParams.delete('sunel')
  if (go) u.searchParams.set('go', go === true ? '1' : go); else u.searchParams.delete('go')
  if (warm) u.searchParams.set('warm', '1'); else u.searchParams.delete('warm')
  const f = document.createElement('iframe')
  f.src = u.toString()
  f.allow = 'autoplay; fullscreen; gamepad'
  f.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;transition:opacity 0.7s ease;z-index:1000;pointer-events:none;background:#0b0605'
  document.body.appendChild(f)
  return f
}
/**
 * The loading card (host page, above every world frame) while a world boots for a switch. The booting
 * frame reports its boot steps (dbu-progress); the long silent one — compiling its shaders — is eased
 * through so the bar never sits still. Shown only past ~150 ms: a pre-booted world just cross-fades.
 */
const LOAD_AT: Record<string, number> = { course: 0.04, world: 0.16, 'heroes+env': 0.2, textures: 0.22, 'pre-race': 0.26, race: 0.27, models: 0.31, crafts: 0.35, mid: 0.36, 'pre-compile': 0.38, compile: 0.9, post1: 0.93, map: 0.95, warm: 0.97 }
const WORLD_ACC: Record<string, string> = { desert: '#ff8a3d', ice: '#9fe8ff', lava: '#ff5a2a', forest: '#9be36b', jungle: '#5fd6a8', city: '#ff4fd8', space: '#b9a6ff' }
const loader = {
  el: null as HTMLElement | null, frame: null as HTMLIFrameElement | null, at: 0, shown: 0, t0: 0, raf: 0, showT: 0,
  begin(id: string, f: HTMLIFrameElement): void {
    const el = (this.el ??= document.getElementById('swapcard'))
    if (!el) return
    this.frame = f; this.at = 0; this.shown = 0; this.t0 = performance.now()
    const biome = id === 'orbit' ? 'space' : biomeOf(id)
    document.getElementById('ld-world')!.textContent = WORLDS.find((w) => w.id === biome)?.name ?? ''
    document.getElementById('ld-course')!.textContent = id === 'orbit' ? 'The star and its worlds' : COURSES.find((c) => c.id === id)?.name ?? ''
    el.style.setProperty('--acc', WORLD_ACC[biome] ?? '#ff6a1a')
    ;(document.getElementById('ld-bar') as HTMLElement).style.width = '0%'
    clearTimeout(this.showT)
    this.showT = window.setTimeout(() => el.classList.add('on'), 150)
    cancelAnimationFrame(this.raf)
    const tick = () => {
      // Toward the last step reported; inside the shader compile, creeping toward its end.
      let want = this.at
      if (this.at >= LOAD_AT['pre-compile'] && this.at < LOAD_AT.compile) want = this.at + (0.86 - this.at) * (1 - Math.exp(-(performance.now() - this.tc) / 1600))
      this.shown += (Math.max(this.shown, want) - this.shown) * 0.2
      ;(document.getElementById('ld-bar') as HTMLElement).style.width = `${(this.shown * 100).toFixed(1)}%`
      if (this.frame) this.raf = requestAnimationFrame(tick)
    }
    this.raf = requestAnimationFrame(tick)
  },
  tc: 0,
  progress(src: MessageEventSource | null, mark: string): void {
    if (!this.frame || src !== this.frame.contentWindow) return
    const v = LOAD_AT[mark]
    if (v === undefined || v <= this.at) return
    this.at = v
    if (mark === 'pre-compile') this.tc = performance.now()
  },
  end(): void {
    if (!this.el) return
    clearTimeout(this.showT)
    ;(document.getElementById('ld-bar') as HTMLElement).style.width = '100%'
    this.frame = null
    cancelAnimationFrame(this.raf)
    this.el.classList.remove('on')
  },
}
/** One world booted ahead (the one you are pointing at on the menu), dormant until picked. */
let warmSlot: { id: string; go: false | string; sunel?: number; f: HTMLIFrameElement; ready: boolean; onReady?: () => void; off?: () => void } | null = null
/** A pointer resting ~250 ms on a world or course pre-boots it (sweeping across the tiles boots nothing). */
let warmT = 0
let lastWarmAsk = ''
// (600 ms, not 250: resting ~0.4 s on each tile or row booted world after world behind the menu, each killed half-built by the
//  next — 13 stalls of 50–213 ms in a few seconds of browsing, 'laggy as hell' — the user, 2026-12-12.)
function prewarmSoon(id: string): void { clearTimeout(warmT); warmT = window.setTimeout(() => prewarm(id), 600) }
/** A menu pre-boot asked for while another is still booting: the latest, run when that one is ready (never killed half-built). */
let pendingWarm: { id: string; sunel?: number } | null = null
/** Two arrival lights close enough to share a booted world (a slanting descent crosses a 4° step between the boot
 *  at 20,000 km and the handover at 3,000: re-booting there stalls the arrival). */
function sunelNear(a?: number, b?: number): boolean { return a === b || (a !== undefined && b !== undefined && Math.abs(a - b) <= 12) }
/** Whether a world may boot behind the one on screen (menu hovers, a picked course, the results' NEXT COURSE). Not in Firefox
 *  (Zen) nor where shaders don't compile in parallel: a same-origin frame shares the page's main thread and there its program
 *  links block it — the menu dropped frames and hitched for seconds after picking a course (the user, 2026-12-12). There a
 *  switch freezes the picture and loads instead. (Live handovers — flying into ORBIT — still boot ahead: they must.) */
let bgBoot: boolean | null = null
function bgBootOk(): boolean {
  if (bgBoot !== null) return bgBoot
  try {
    const firefox = /firefox|gecko\//i.test(navigator.userAgent) && !/like gecko/i.test(navigator.userAgent)
    bgBoot = !firefox && !LITE_MEM && !params.has('nobg') && !!renderer.getContext().getExtension('KHR_parallel_shader_compile')
  } catch { bgBoot = false }
  return bgBoot
}
/** A course picked from the list where worlds can't boot behind the menu (bgBootOk): it boots now all the same, the menu's
 *  picture held still meanwhile — a still frame can't stutter, and nothing is drawn while the boot has the main thread —
 *  and START reads LOADING until it is ready. (Without it, START was the whole load: ~1.3 s in Zen with its shader cache
 *  warm, seconds cold — "when i click start race, even that load time is too high", the user.) */
let pickHold = false, pickHoldT = 0
function holdMenu(on: boolean, name = ''): void {
  pickHold = on
  // (Never held for good: a boot that never reports ready lets the menu go after 20 s — START still waits for it.)
  clearTimeout(pickHoldT)
  if (on) pickHoldT = window.setTimeout(() => { if (pickHold) holdMenu(false) }, 20000)
  const w = hosting.frame?.contentWindow ?? window
  w.postMessage({ type: 'dbu-pickhold', on, name }, location.origin)
}
function prewarm(id: string, go: false | string = false, sunel?: number, pick = false): void {
  if (!go && !bgBootOk() && !(pick && !LITE_MEM)) return
  if (window.parent !== window) {
    // (Asked every frame while flying in: only a change goes to the host.)
    const key = id + '|' + go + '|' + sunel + '|' + pick
    if (key !== lastWarmAsk) { lastWarmAsk = key; window.parent.postMessage({ type: 'dbu-prewarm', id, go, sunel, pick }, location.origin) }
    return
  }
  const held = pick && !bgBootOk()
  // (A live boot — flying in or out — is never pushed aside by a menu hover; and nothing re-boots per frame.)
  if (hosting.busy || (warmSlot?.id === id && warmSlot.go === go && sunelNear(warmSlot.sunel, sunel)) || (!go && warmSlot?.go) || (!go && id === (hostCourse || course.def.id))) return
  if (!go && warmSlot && !warmSlot.ready) { pendingWarm = { id, sunel }; if (held) holdMenu(true, COURSES.find((c) => c.id === id)?.name ?? id); return }
  warmSlot?.off?.(); warmSlot?.f.remove()
  if (held) holdMenu(true, COURSES.find((c) => c.id === id)?.name ?? id)
  const slot: NonNullable<typeof warmSlot> = { id, go, sunel, f: makeFrame(id, false, true, sunel), ready: false }
  warmSlot = slot
  const onMsg = (e: MessageEvent) => {
    if (e.origin !== location.origin || e.source !== slot.f.contentWindow || e.data?.type !== 'dbu-ready') return
    removeEventListener('message', onMsg); slot.off = undefined
    slot.ready = true
    slot.onReady?.()
    // (The latest menu pre-boot asked for meanwhile — unless a switch is waking this one.)
    if (pendingWarm && warmSlot === slot && !slot.onReady) { const q = pendingWarm; pendingWarm = null; if (q.id !== slot.id) { setTimeout(() => prewarm(q.id, false, q.sunel, pickHold), 400); return } }
    // (A held menu let go: the picked course is ready.)
    if (pickHold && !slot.onReady) holdMenu(false)
  }
  addEventListener('message', onMsg)
  slot.off = () => removeEventListener('message', onMsg)
}
/** The results' pre-boot let go (where worlds can't boot behind the one on screen — Zen — it boots with this world's picture
 *  held still, see showResults): you chose something other than NEXT COURSE, so this world runs again and the boot is
 *  dropped — left running, its shader links would block this world's race. */
function dropWarm(): void {
  if (window.parent !== window) { window.parent.postMessage({ type: 'dbu-unwarm' }, location.origin); return }
  hostUnwarm()
}
function hostUnwarm(): void {
  if (hosting.busy) return
  pendingWarm = null
  if (warmSlot && !warmSlot.go) { warmSlot.off?.(); warmSlot.f.remove(); warmSlot = null }
  if (pickHold) holdMenu(false)
}
/** Leaving the results any way but NEXT COURSE (Zen's held pre-boot: dropWarm). */
function leaveResults(): void { if (pickLoading !== null && !bgBootOk()) dropWarm() }
/** A switch asked for while one is still fading in: run once it is done (dropped, the world that asked waited forever on
 *  'LOADING …' — its swapPending never cleared: the bug hunt, tiles clicked ~0.4 s apart). The latest ask wins. */
let queuedSwap: { id: string; go: boolean | string; sunel?: number } | null = null
function hostSwap(id: string, go: boolean | string, sunel?: number): void {
  if (hosting.busy) { queuedSwap = { id, go, sunel }; return }
  hosting.busy = true
  pendingWarm = null
  pickHold = false
  const live = typeof go === 'string' && go.startsWith('live')
  const warm = warmSlot?.id === id && (!live || (warmSlot.go === go && sunelNear(warmSlot.sunel, sunel))) ? warmSlot : null
  if (!warm && warmSlot) { warmSlot.f.remove(); warmSlot = null }
  warmSlot = null
  const f = warm ? warm.f : makeFrame(id, go, false, sunel)
  const prevId = hostCourse || course.def.id
  hostCourse = id
  const prev = hosting.frame
  // (A flying handover morphs slower: the two pictures of the planet blend rather than cut.)
  // (Menu switches 0.3 s: the world is already loaded by then — the fade was most of the wait.)
  // (Menu switches 0.22 s: with the world loaded by then the fade was most of the wait — 0.3 s before the boot got faster.)
  const fadeMs = live ? 1400 : 220
  // The loading card: a cold boot, or a pre-boot still under way (not a live handover — that keeps flying).
  if (!live && !(warm && warm.ready)) loader.begin(id, f)
  let faded = false, dog = 0
  const fadeIn = () => {
    faded = true; clearTimeout(dog)
    loader.end()
    f.style.zIndex = String(++frameZ) // (above a sleeping one: moving an iframe in the DOM reloads it)
    f.style.transition = `opacity ${fadeMs}ms ease`
    f.style.opacity = '1'
    // The one being replaced fades its sound out under the fade.
    // The world left behind sleeps (kept loaded, no frames, no sound): going back to it is a fade, not a load.
    // One kept at a time; the top page's own instance retires (it cannot be put back in front).
    // (Its menu and HUD off at once, only its picture fading out: the two UIs blended through the fade — the old menu over the new
    //  race's HUD.)
    if (!live) { if (prev) prev.contentWindow?.postMessage({ type: 'dbu-fadeout' }, location.origin); else document.body.classList.add('fadeout') }
    if (prev && !live) { prev.contentWindow?.postMessage({ type: 'dbu-sleep' }, location.origin) }
    else if (prev) prev.contentWindow?.postMessage({ type: 'dbu-retire' }, location.origin)
    else retire()
    // (The keys to the new world now, not after the 1.4 s fade: a key let go in it stuck held — Space pulling the nose
    //  up, Shift cruising on — and Esc went to the world being left.)
    f.style.pointerEvents = 'auto'
    f.contentWindow?.focus()
    setTimeout(() => {
      // (Short of memory: the world left is freed, not kept asleep — LITE_MEM.)
      if (prev && !live && !LITE_MEM) {
        // Into the warm slot (replacing whatever was there): the id it is running is what it was loaded as.
        if (warmSlot && warmSlot.f !== f) warmSlot.f.remove()
        prev.style.opacity = '0'; prev.style.pointerEvents = 'none'
        warmSlot = { id: prevId, go: false, f: prev, ready: true }
      } else prev?.remove()
      f.style.pointerEvents = 'auto'
      f.contentWindow?.focus()
      hosting = { frame: f, busy: false }
      if (queuedSwap) { const q = queuedSwap; queuedSwap = null; if (q.id !== hostCourse) setTimeout(() => hostSwap(q.id, q.go, q.sunel), 0); else f.contentWindow?.postMessage({ type: 'dbu-swapdone' }, location.origin) }
      const top = new URL(location.href); top.searchParams.set('course', id); top.searchParams.delete('embed'); top.searchParams.delete('go')
      void go
      history.replaceState(null, '', top.toString())
    }, fadeMs + 50)
  }
  // Pre-booted: wake it (its music, the race if asked; flying: the state handed over) and cross-fade — no load.
  if (warm) {
    const wake = () => {
      f.contentWindow?.postMessage({ type: 'dbu-wake', go }, location.origin)
      if (!live) { setTimeout(fadeIn, 60); return }
      // Live: the state of the one flying now, into the woken one — then the cross-fade.
      if (prev) {
        const onState = (e: MessageEvent) => {
          if (e.origin !== location.origin || e.source !== prev.contentWindow || e.data?.type !== 'dbu-state') return
          removeEventListener('message', onState)
          f.contentWindow?.postMessage({ type: 'dbu-arrive', state: e.data.state }, location.origin)
          setTimeout(fadeIn, 50)
        }
        addEventListener('message', onState)
        prev.contentWindow?.postMessage({ type: 'dbu-state?' }, location.origin)
      } else { f.contentWindow?.postMessage({ type: 'dbu-arrive', state: getHandoff() }, location.origin); setTimeout(fadeIn, 50) }
    }
    if (warm.ready) wake(); else warm.onReady = wake
    return
  }
  const onMsg = (e: MessageEvent) => {
    if (e.origin !== location.origin) return
    if (e.source === f.contentWindow && e.data?.type === 'dbu-ready') {
      if (!live) { removeEventListener('message', onMsg); fadeIn(); return }
      // Live: the state of the one flying now, into the new one — then the cross-fade.
      if (prev) prev.contentWindow?.postMessage({ type: 'dbu-state?' }, location.origin)
      else { f.contentWindow?.postMessage({ type: 'dbu-arrive', state: getHandoff() }, location.origin); removeEventListener('message', onMsg); setTimeout(fadeIn, 50) }
    } else if (prev && e.source === prev.contentWindow && e.data?.type === 'dbu-state') {
      f.contentWindow?.postMessage({ type: 'dbu-arrive', state: e.data.state }, location.origin)
      removeEventListener('message', onMsg)
      setTimeout(fadeIn, 50)
    }
  }
  addEventListener('message', onMsg)
  // (A world that never boots — an error, a lost context — would hold the host busy for good, every later switch queued behind
  //  it and the world that asked on 'LOADING …': after 90 s it's given up and that world told so — the code critic.)
  if (!live) dog = window.setTimeout(() => {
    if (faded) return
    removeEventListener('message', onMsg); loader.end(); f.remove()
    hostCourse = prevId; hosting.busy = false; queuedSwap = null
    prev?.contentWindow?.postMessage({ type: 'dbu-swapdone' }, location.origin)
  }, 90000)
}
/** Stop this instance: music faded, loop stopped, GPU memory released, its screen hidden. */
function retire(): void {
  if (retired) return
  sound.fadeOut(0.6)
  setTimeout(() => {
    retired = true
    sound.suspend(true)
    renderer.dispose()
    // (Not forceContextLoss: tearing the whole context down at once was a 122 ms freeze of the world taking
    // over, mid-flight. In a frame, the host removes the frame soon after, which frees it all; the top page,
    // which stays, frees its GPU memory a few resources at a time when idle.)
    if (window.parent === window) {
      const res = new Set<{ dispose(): void }>()
      const take = (m: THREE.Material) => { res.add(m); for (const v of Object.values(m)) if (v && (v as THREE.Texture).isTexture) res.add(v as THREE.Texture) }
      for (const root of [scene, space.scene]) root.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry) res.add(m.geometry)
        if (m.material) for (const x of Array.isArray(m.material) ? m.material : [m.material]) take(x)
      })
      const list = [...res]
      const step = (d?: IdleDeadline) => {
        const until = performance.now() + 4
        while (list.length && (d ? d.timeRemaining() > 1 : performance.now() < until)) list.pop()!.dispose()
        if (list.length) { if ('requestIdleCallback' in window) requestIdleCallback(step); else setTimeout(step, 50) }
      }
      setTimeout(step, 1500)
    }
    if (window.parent === window) for (const el of Array.from(document.body.children)) if (el.tagName !== 'IFRAME' && el.tagName !== 'SCRIPT') (el as HTMLElement).style.display = 'none'
  }, 700)
}
addEventListener('message', (e) => {
  if (e.origin !== location.origin) return
  if (e.data?.type === 'dbu-swap' && window.parent === window) hostSwap(e.data.id, e.data.go, e.data.sunel)
  if (e.data?.type === 'dbu-retire') retire()
  if (e.data?.type === 'dbu-state?') window.parent.postMessage({ type: 'dbu-state', state: getHandoff() }, location.origin)
  if (e.data?.type === 'dbu-arrive') applyHandoff(e.data.state)
  if (e.data?.type === 'dbu-sleep') {
    sound.fadeOut(0.3)
    // (Asleep at once as far as a wake is concerned: woken within the 320 ms the wake was dropped — it wasn't dormant yet — and
    //  the world stayed frozen with its switch pending: the code critic.)
    sleeping = true; orbitKey = 0; orbitKeyP = 0
    clearTimeout(sleepT)
    sleepT = window.setTimeout(() => { if (sleeping) { dormant = true; sound.suspend(true) } }, 320)
    // Back to its menu, so waking it lands where a world switch would.
    if (mode !== 'title') toTitle()
  }
  if (e.data?.type === 'dbu-fadeout') document.body.classList.add('fadeout')
  if (e.data?.type === 'dbu-swapdone') { swapPending = null; freezeWanted = false; if (frozen) { frozen = false; $('#freeze').classList.remove('on'); last = performance.now(); requestAnimationFrame(frame) } showCourse() }
  if (e.data?.type === 'dbu-wake' && (dormant || sleeping)) {
    pickLoading = null
    document.body.classList.remove('fadeout')
    sleeping = false; clearTimeout(sleepT)
    // (Woken after it had asked to switch away: that request is done — clear it, unfreeze, back to drawing.)
    swapPending = null; freezeWanted = false
    if (frozen) { frozen = false; $('#freeze').classList.remove('on'); last = performance.now(); requestAnimationFrame(frame) }
    // (Its menu picks back to its own course: it had picked the world it left for, so picking that again did nothing.)
    pickedCourse = COURSES.indexOf(course.def); pickedWorld = menuWorldOf(course.def)
    // (Every choice made in another world since this one booted or slept: each world reads them only at boot — a
    //  pre-booted course ran RACE after TIME TRIAL was picked, a woken one its old ship, rivals and settings: the bug hunt.)
    resyncChoices()
    showCourse()
    dormant = false; woken = true; sound.fadeIn(0.3)
    // (A replay carried here for this course: a woken world never read it — it played much later, on a cold boot of it.)
    const pend = (() => { try { return sessionStorage.getItem('dbu-replay') } catch { return null } })()
    const pr = pend ? readReplay(JSON.parse(pend)) : null
    if (pr && pr.course === course.def.id) { try { sessionStorage.removeItem('dbu-replay') } catch { /* blocked */ } startReplay(pr) }
    // (Woken straight into a race: its menu gone at once, not faded over 0.7 s — through the cross-fade it read as a second UI.)
    else if (e.data.go === true || e.data.go === '1') { $('#title').classList.add('instant'); goRace(); requestAnimationFrame(() => requestAnimationFrame(() => $('#title').classList.remove('instant'))) }
    // Flying in or out: a stand-in state until the real one arrives (dbu-arrive) with the cross-fade.
    else if (e.data.go === 'live-arrive' || e.data.go === 'live-sys') { menuMode = 'free'; showCourse(); applyHandoff({ alt: 1500000, speed: 2e5, pitch: -0.3, sx: 1, sy: 0.3, sz: 0, biome: 'desert', keys: [] }) }
  }
  if (e.data?.type === 'dbu-prewarm' && window.parent === window) prewarm(e.data.id, e.data.go ?? false, e.data.sunel, !!e.data.pick)
  if (e.data?.type === 'dbu-unwarm' && window.parent === window) hostUnwarm()
  // The menu held still while a picked course boots (prewarm's pick): its picture frozen, START reading LOADING.
  if (e.data?.type === 'dbu-pickhold') {
    pickLoading = e.data.on ? String(e.data.name) : null
    if (e.data.on) { if (!frozen) freezeWanted = true }
    else if (frozen && !swapPending) { frozen = false; $('#freeze').classList.remove('on'); last = performance.now(); requestAnimationFrame(frame) }
    if (mode === 'title') showCourse()
  }
  if (e.data?.type === 'dbu-progress' && window.parent === window) loader.progress(e.source, e.data.mark)
})
const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector(s) as T
const loadBar = $('#loading .b i')
loadBar.style.width = '10%'

// ───────────────────────── renderer ─────────────────────────
const canvas = $<HTMLCanvasElement>('#game')
/** No 3D in this browser, or it stopped: said plainly, with what to try — on a machine whose browser refuses WebGL (a VM
 *  without a GPU driver, hardware acceleration off) the game ran on behind a white screen with only its HUD (the VM test,
 *  2026-12-14). */
function glFail(lost: boolean): void {
  if (document.getElementById('glfail')) return
  const d = document.createElement('div')
  d.id = 'glfail'
  d.style.cssText = 'position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;background:#0a0604;color:#f4ece4;font:15px/1.6 inherit;text-align:center;padding:24px'
  d.innerHTML = lost
    ? '<div style="max-width:520px"><div style="font-size:22px;letter-spacing:.3em;font-weight:700;margin-bottom:12px">3D STOPPED</div>The browser\u2019s graphics reset and didn\u2019t come back. Reload to carry on — if it keeps happening, update your graphics driver or close other heavy tabs.<div style="margin-top:22px"><button onclick="location.reload()" style="padding:10px 26px;font:inherit;letter-spacing:.2em;font-weight:700;background:#ff6a1a;color:#1b0f08;border:0;cursor:pointer">RELOAD</button></div></div>'
    : '<div style="max-width:560px"><div style="font-size:22px;letter-spacing:.3em;font-weight:700;margin-bottom:12px">NO 3D IN THIS BROWSER</div>It can\u2019t draw 3D graphics right now (WebGL is off or blocked). Turn on hardware acceleration in the browser\u2019s settings and restart it, or open the game in Chrome, Edge, Firefox or Safari on a machine with a graphics driver.</div>'
  document.body.appendChild(d)
}
let renderer: THREE.WebGLRenderer
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', reversedDepthBuffer: true })
  if (renderer.getContext().isContextLost()) throw new Error('context lost at boot')
} catch (e) { glFail(false); throw e }
// (Placement passes — src/placepass.ts — where float targets can be drawn to: before the world builds its shaders.)
setFloatTargets(renderer.capabilities.isWebGL2 && renderer.extensions.has('EXT_color_buffer_float'))
// (The quality isn't settled yet here: the tier asked for, last settled on, or guessed from the GPU's name.)
/** AUTO's saved state — and, once a day, one tier back up when it sits below what this GPU starts at: the governor only
 *  ever steps down, so one slow session (another app busy, a hot laptop) kept a machine low for good. The try is saved
 *  at once (once a day, whatever happens); a machine that can't hold it is stepped down by the governor, which saves. */
let autoSavedV: { tier: string; renderScale: number; detail: number } | null | undefined
function autoSaved(): { tier: string; renderScale: number; detail: number } | null {
  if (autoSavedV !== undefined) return autoSavedV
  autoSavedV = null
  try {
    const v = JSON.parse(localStorage.getItem('dbu-auto') || 'null') as { tier?: string; renderScale?: number; detail?: number; at?: number } | null
    if (!v || typeof v.tier !== 'string') return null
    const ORDER = ['low', 'medium', 'balanced', 'high', 'ultra'], q = params.get('q')
    const i = ORDER.indexOf(v.tier), gi = ORDER.indexOf(guessTier())
    if ((!q || q === 'auto') && !params.has('fixed') && i >= 0 && gi > i && Date.now() - (+(v.at ?? 0) || 0) > 20 * 3600e3) {
      v.tier = ORDER[i + 1]; v.renderScale = 0.8; v.detail = 1; v.at = Date.now()
      localStorage.setItem('dbu-auto', JSON.stringify(v))
    }
    autoSavedV = { tier: v.tier, renderScale: +(v.renderScale ?? 1) || 1, detail: +(v.detail ?? 0) || 0 }
  } catch { /* blocked */ }
  return autoSavedV
}
const bootTier: string = (() => {
  const q = params.get('q')
  if (q && q !== 'auto') return q
  return autoSaved()?.tier ?? guessTier()
})()
// Ground filtering: 16× on BALANCED and up — the course is a plane seen edge-on in every frame (a little crisper past
// ~150 m: +1–3% detail there, measured); LOW and MEDIUM as they were (8× the textures, 4× the wear).
const bigGpu = bootTier !== 'low' && bootTier !== 'medium'
const bootAniso = bigGpu ? 16 : 8
// (Started now, awaited where they're needed: the ground's textures fetched and decoded, the ships built in their worker, while
//  the course and the world are laid — awaited in turn they were ~110 ms of a world switch spent waiting.)
const texP = loadTextures(renderer, bootAniso, bootTier === 'low')
const shipsP = primeModels(MODELS.map((_, i) => i))   // (every ship: a 7th, HALO, was left to a procedural stand-in by a hard-coded six)
renderer.info.autoReset = false
// (Shader error checks off in a release build: on a program's first use they read its log, which forces
// the driver to finish it there and then — a stall mid-race. Development builds keep them.)
renderer.debug.checkShaderErrors = !import.meta.env.PROD
renderer.toneMapping = THREE.NoToneMapping
{
  const seen = new Set<string>()
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = (gl.getShaderInfoLog(fs) || '') + (gl.getShaderInfoLog(vs) || '') + (gl.getProgramInfoLog(program) || '')
    console.error('shader error', log)
    const line = log.split('\n').find((l) => /ERROR/.test(l)) ?? log.slice(0, 200)
    if (!seen.has(line)) { seen.add(line); $('#debug').style.display = 'block'; $('#debug').textContent += 'SHADER: ' + line + '\n' }
  }
}

const scene = new THREE.Scene()
// (World matrices once a frame, by the frame loop — three updated the whole scene graph again in every render() of it:
//  the near and far shadow passes, the main pass, the minimap. Audit, 2026-11-29.)
scene.matrixWorldAutoUpdate = false
const camera = new THREE.PerspectiveCamera(CFG.camera.fovBase, innerWidth / innerHeight, 0.3, 60000)
const _pv = new THREE.Vector3()
/** v projected onto the view in place (x, y in −1…1 on screen), its z set to what the HUD tests: < 1 in front, > 1
 *  behind. (The renderer's depth is reversed: project()'s own z runs 1 at the near plane to 0 at the far one and goes
 *  negative behind the camera, so a `z < 1` test let everything behind through, mirrored — leading the race, the
 *  rivals behind you showed their name tags out ahead.) */
function project(v: THREE.Vector3): THREE.Vector3 {
  const behind = _pv.copy(v).applyMatrix4(camera.matrixWorldInverse).z > 0
  v.project(camera)
  v.z = behind ? 2 : 0
  return v
}

// The course: ?course=<id>, else the last one picked on the title screen. (Switching course rebuilds
// the world — mesas cleared along the line, terrain mounds — so it is a reload, not a hot swap.)
const courseDef = (() => {
  let id = params.get('course')
  try { id ??= localStorage.getItem('dbu-course') } catch { /* storage blocked */ }
  return COURSES.find((c) => c.id === id) ?? COURSES[0]
})()
// The world's Sculta-built props (src/envmodels.ts): fetched now, awaited before the world is built.
const envP = loadEnvSets(ENV_SETS[BIOME] ?? [])
// A mountain course (src/mountain.ts — AVALANCHE): its massif is the ground from the start. The course's gates,
// pads and towers stand on it, so it goes in before anything is built.
// (Built in workers, or from the cache: landjob.ts startMountain.)
const MOUNTAIN = courseDef.mountain ? await startMountain(courseDef) : null
if (MOUNTAIN) { setLand(MOUNTAIN); landOn(true); bootMark('mountain') }
// …and the region round it (mountain.ts MountainGrid, region.ts): scenery past the race's tile, as LAND2 — with no fine
// grid of its own (the race's tile is the massif's), so a 2×2 of nothing — put in once it's built.
if (MOUNTAIN && MOUNTAIN_PAGE) {
  setLand2({ x0: MOUNTAIN.x0, z0: MOUNTAIN.z0, step: 60, nx: 2, nz: 2, h: new Float32Array(4) })
  land2On(true)
  void startMountain(courseDef, 'region').then((t) => { freeRegion = t })
}
// POLAR SHELF's mountain in its open world (its other pages, FREE ROAM and HUNT): AVALANCHE's whole massif, standing as
// the gorge does — once in each 288 km of the wrap, 60–96 km east of it (the race's own frame moved there). Its own
// tile (LAND2): off it, the ground's shaders pay one test against its box. (docs/AVALANCHE.md)
// It isn't waited for: built in workers (or read from the cache) while the page boots, it stands once it's ready — you
// are on the menu, or 50 km off it.
let FREE_MOUNTAIN: MountainTile | null = null, freeRegion: MountainTile | null = null
// (The region round it — its 120 m grid, the rest of the mountains — is asked for at once, built alongside, and goes in
//  when it's ready: mountain.ts MountainGrid.)
if (FREE_MTN) {
  void startMountain(AVA_SHAPE).then((t) => { t.x0 += MTN_AT[0]; t.z0 += MTN_AT[1]; setLand2(t); FREE_MOUNTAIN = t })
  // (Put in by the frame loop, after the fine grid: the world is up by then, and the region is only ever added to it.)
  void startMountain(AVA_SHAPE, 'region').then((t) => { t.x0 += MTN_AT[0]; t.z0 += MTN_AT[1]; freeRegion = t })
}
const course = new Course(courseDef)
// The track's wear, drawn by a worker from the line alone — started now, collected after the world is built (asked for
// there, the boot sat waiting on the worker: 86 ms in Chrome, ~350 ms in Zen). LOW: half size.
const wearP = course.wearTextureAsync(bootTier === 'low' ? 4096 : 8192)
// (CLOUD FOREST's sure launches — player.ts LAUNCH; per page, so a replay and the solver see the same rule.)
LAUNCH.sure = !!courseDef.sureLaunch
LAUNCH.barrierOnce = courseDef.id === 'flashflood' || courseDef.id === 'lostcity'
LAUNCH.crest = courseDef.id === 'giants' || courseDef.id === 'blackice'
/** YAKOU: neon turn markers at its courses' bends (src/cityarrows.ts). */
// (SKYWAY's at its deck's height: DECK isn't on until its race starts.)
const turnArrows = BIOME === 'city' ? new TurnArrows(course, (x, z) => groundH(x, z) + (courseDef.id === 'skyway' ? DECK_Y : 0), course.gateHalf) : null
bootMark('course')
await breathe()
let pickedCourse = COURSES.indexOf(courseDef)
// Worlds first, then the courses in that world.
const WORLDS = [
  { id: 'desert', name: 'RED MESA', blurb: 'Sandstone, blue sky' },
  { id: 'ice', name: 'POLAR SHELF', blurb: 'Glaciers under aurora' },
  { id: 'lava', name: 'CINDER', blurb: 'Lava fields at dusk' },
  { id: 'forest', name: 'VERDANT', blurb: 'Meadow and forest' },
  { id: 'jungle', name: 'MONSOON', blurb: 'Rainforest under mist' },
  { id: 'city', name: 'YAKOU', blurb: 'Neon city at night' },
  { id: 'space', name: 'ORBIT', blurb: 'The star and its worlds' },
] as const
/** The world a course is listed under: its own — but an ORBIT race (built over a world, flown up in orbit)
 *  is ORBIT's. */
const menuWorldOf = (d: CourseDef): Biome => (d.air ? 'space' : biomeOf(d.id))
/** ORBIT's courses as the menu offers them: the system to fly (FREE ROAM), or its races. */
const inMenuWorld = (d: CourseDef, w: Biome, m: string): boolean => menuWorldOf(d) === w && (w !== 'space' || (m === 'race') === !!d.air)
let pickedWorld: Biome = menuWorldOf(courseDef)
/** ORBIT (src/system.ts) is loaded: the star system, not a world's ground. */
const IN_SYSTEM = BIOME === 'space'
const bestKey = (id: string) => `dbu-best-${id}`
/** The medal a time earns on a course: 3 gold, 2 silver, 1 bronze, 0 none. */
const medalOf = (d: (typeof COURSES)[number], t: number | null, level = 0) => { if (t === null) return 0; const [g, sv, b] = medals(d, level); return t <= g ? 3 : t <= sv ? 2 : t <= b ? 1 : 0 }
/** The best medal earned on a course, at whatever level it was raced (medals scale with the rivals' level, 2026-12-26); a best
 *  set before that, judged at NORMAL's bars. */
function earnedMedal(d: (typeof COURSES)[number], best: number | null): number {
  let m: number | null = null
  try { const v = localStorage.getItem('dbu-medal-' + d.id); if (v !== null) m = +v } catch { /* blocked */ }
  return m ?? medalOf(d, best)
}
/** A medal, drawn: a V of ribbon, a disc with a bevelled rim (lit from the top left), an inner ring, an embossed star.
 *  k: 1 bronze, 2 silver, 3 gold. (Plain fills, no gradients: each copy's gradient was found by an id shared with the
 *  copies in the course list's hidden rows — Firefox paints nothing through one in a hidden row — and at 13×16 px the old
 *  thin ribbon and small star read as a pin: "not like medals", the user. Bigger, bolder.) */
function medalSvg(k: number, size = 20): string {
  const M = [
    null,
    { hi: '#ffd2a1', mid: '#cd7f3e', lo: '#7a4019', rim: '#4d260c', rib: ['#8c2f1f', '#c9482c'] },
    { hi: '#ffffff', mid: '#c3cbd4', lo: '#6c7681', rim: '#3a4048', rib: ['#1d3a6c', '#3a6fc8'] },
    { hi: '#fff4b8', mid: '#f2b52a', lo: '#9a6508', rim: '#5a3a02', rib: ['#7d1222', '#d42a40'] },
  ][k]
  if (!M) return ''
  const star = 'M12 15.6l1.6 3.25 3.58.52-2.59 2.52.61 3.57L12 23.77l-3.2 1.69.61-3.57-2.59-2.52 3.58-.52z'
  return `<svg class="medal" width="${Math.round(size * 0.78)}" height="${size}" viewBox="0 0 25 32" aria-label="${['', 'bronze', 'silver', 'gold'][k]} medal">` +
    // The ribbon: two straps crossing into a V, each with a fold shade.
    `<path d="M3.5 0h7l4.5 11.5h-7z" fill="${M.rib[0]}"/><path d="M14.5 0h7L17 11.5h-7z" fill="${M.rib[1]}"/>` +
    `<path d="M3.5 0h2.2l4.5 11.5H8z" fill="#000" opacity="0.22"/><path d="M19.3 0h2.2L17 11.5h-2.2z" fill="#fff" opacity="0.16"/>` +
    // The disc: a dark rim, a lit bevel (top left), the face, a ring, the star.
    `<circle cx="12.5" cy="20.5" r="11" fill="${M.rim}"/><circle cx="12" cy="20" r="9.9" fill="${M.hi}"/><circle cx="12.9" cy="20.9" r="9.6" fill="${M.lo}"/>` +
    `<circle cx="12.5" cy="20.5" r="8.4" fill="${M.mid}"/><circle cx="12.5" cy="20.5" r="6.9" fill="none" stroke="${M.lo}" stroke-width="0.9" opacity="0.55"/>` +
    `<g transform="translate(0.5 0.5)"><path d="${star}" fill="${M.lo}" transform="translate(0.5 0.6)" opacity="0.7"/><path d="${star}" fill="${M.hi}"/></g>` +
    `<path d="M6.2 16.4a7.6 7.6 0 0 1 5-4" stroke="#fff" stroke-width="1.4" stroke-linecap="round" fill="none" opacity="0.55"/></svg>`
}
const MEDAL_HTML = ['', medalSvg(1), medalSvg(2), medalSvg(3)]
/** The courses added lately (and when): NEW on them in the menu until raced, for a month. */
const NEW_COURSES: Record<string, string> = {
  neon: '2026-12-06', scramble: '2026-12-06', lantern: '2026-12-06', mirror: '2026-12-06', rainline: '2026-12-06', skyway: '2026-12-06',
  bullet: '2026-12-06', senbon: '2026-12-06', lasttrain: '2026-12-06', lostcity: '2026-12-08', cloudforest: '2026-12-08', flashflood: '2026-12-08',
  ejecta: '2026-12-08', sulphur: '2026-12-08', giants: '2026-12-08', balloons: '2026-12-08', blackice: '2026-12-08', crossing: '2026-12-08',
  reentry: '2026-12-08', avalanche: '2026-11-30', aurora: '2026-11-29',
}
const isNewCourse = (id: string): boolean => { const d = NEW_COURSES[id]; return !!d && Date.now() - Date.parse(d) < 30 * 864e5 }
/** The course raced last (finished or not): NEXT marks the one after it, as the results card's NEXT COURSE goes. */
const lastRaced = (): string | null => { try { return localStorage.getItem('dbu-lastraced') } catch { return null } }
/** The race after `d` in the list — past THE SYSTEM (ORBIT's free-roam page, not a race: NEXT COURSE from LAST TRAIN
 *  started a 'race' in deep space — the bug hunt). */
function nextRaceIdx(d: CourseDef): number {
  let i = COURSES.indexOf(d)
  for (let k = 0; k < COURSES.length; k++) { i = (i + 1) % COURSES.length; if (COURSES[i].id !== 'orbit') return i }
  return i
}
function nextCourseId(): string {
  const last = lastRaced(), d = last ? COURSES.find((c) => c.id === last) : undefined
  return d ? COURSES[nextRaceIdx(d)].id : COURSES[0].id
}
/** A course row's marker, one at most: NEXT (the one after the last raced), else NEW (added lately, not raced yet),
 *  else NOT TRIED. (Two side by side ran into the row's distance.) */
function courseTags(id: string, best: number | null): string {
  if (id === nextCourseId()) return '<i class="cmark next">NEXT</i>'
  // (A world all new: its tile says so, not each of its rows — YAKOU's nine rows all read NEW.)
  const d = COURSES.find((c) => c.id === id)
  if (best === null) return isNewCourse(id) ? (d && worldAllNew(menuWorldOf(d)) ? '' : '<i class="cmark new">NEW</i>') : '<i class="cmark nt">NOT TRIED</i>'
  return ''
}
/** A world whose every race is new and not yet raced. */
function worldAllNew(w: string): boolean {
  const cs = COURSES.filter((c) => menuWorldOf(c) === w)
  return cs.length > 0 && cs.every((c) => isNewCourse(c.id) && bestOf(c.id) === null)
}
const bestOf = (id: string): number | null => { try { const v = localStorage.getItem(bestKey(id)); return v ? +v : null } catch { return null } }
// Mesas clear of the course corridor — tested at every wrapped copy of each one that falls along the
// 140 km line (the world repeats every 72 km).
// Each world's gorge course (CANYON RUN, BLUE HOLLOW, MAGMA GORGE, WHITEWATER): its walls stand in the world.
// (Not on a mountain course's page: the land holds one tile, and there it is the massif — the world's gorge, built
//  on every page of its world for FREE ROAM to find, overwrote the mountain and the race ran on the flat.)
const GORGE = MOUNTAIN ? undefined : COURSES.find((c) => c.gorge && c.loop && biomeOf(c.id) === BIOME)
const canyon = GORGE ? new Canyon(GORGE.loop!, GORGE.gorge) : null
// Its land (src/land.ts), built in workers while the rest boots; given to it before the first frame.
const landJob = canyon ? startLand(canyon.land, canyon.style, canyon.wallsIn()) : null
// (The landforms repeat every TILE (72 km); the course's line stands once, so every copy of a landform's place is kept
//  off it. The gorge and the mountains stand once in each REBASE (288 km): a landform's copy is vetoed where one of
//  them is, as the world draws it — LAND_VETO below — not every copy of its place cut out at boot.)
const clearAt = (x: number, z: number, r: number) => {
  const B = course.box, m = 3000
  for (let ix = Math.ceil((B.x0 - m - x) / TILE); ix <= Math.floor((B.x1 + m - x) / TILE); ix++)
    for (let iz = Math.ceil((B.z0 - m - z) / TILE); iz <= Math.floor((B.z1 + m - z) / TILE); iz++)
      if (course.within(x + ix * TILE, z + iz * TILE, (course.def.clearance ?? 850) + r)) return false
  return true
}
// (Clutter starts just past the gates: 90 m past them it covered ~1% of the screen, all at the horizon.)
/** How tall something may stand at (x, z), × its full height: near the track ~30% (tall spires there
 *  looked dangerous and walled off the view of the course), full from ~1.4 km past the gates. */
const heightNearTrack = (x: number, z: number) => Math.min(1, 0.28 + Math.max(0, course.distance(x, z) - course.gateHalf) / 1400)
await envP
await prebuildLand(breathe)
/** A mountain course: no solid clutter on its valley floor nor its steep slopes. (Kept only off the gates' corridor,
 *  ~8 blocks a km² stood on the floor the rivals fly across hands-off off the serac steps: most of the field's
 *  wrecks — and on the slopes a block's flat base stood on one point, afloat.) */
const offMassif = (x: number, z: number, r: number): boolean => {
  if (!MOUNTAIN || landH(x, z) <= 2) return false
  const M = course.def.mountain!
  if (course.distance(x, z) < M.half(Math.max(0, z)) * 1.15 + r) return true
  const e = Math.max(30, r)
  return Math.max(Math.abs(landH(x + e, z) - landH(x - e, z)), Math.abs(landH(x, z + e) - landH(x, z - e))) / (2 * e) > 0.12
}
// LOST CITY's ruins (src/lostcity.ts): the city laid out from the course; each fells the forest round it — the landforms
// per copy of their place (as clearAt), the near-track clutter where it is drawn.
const ruins = LOSTC ? layoutRuins(course, courseDef.seed) : []
// (And the swamp either side of the causeway open water: no landform, no tree in it.)
const inRuin0 = LOSTC ? ruinOff(ruins) : null
// (CLOUD FOREST: nothing tall on the ridge's open top either — terrain.ts cfTop.)
const inRuin = inRuin0 ? (x: number, z: number, r: number) => inRuin0(x, z, r) || lcCourt(x, z, r) || lcInSwamp(x, z) || lcInSwamp(x + r, z) || lcInSwamp(x - r, z) : CFOREST ? cfTop : SULPH ? (x: number, z: number, _r: number) => suT(x, z) < 1.15 : BLACKI ? onLake : CROSSING ? crOn : GIANTS ? (x: number, z: number, r: number) => (z > GI.span[0] - 1500 && z < GI.span[1] + 1500 && Math.abs(x - giLineX(z)) < 3000 + r) || Math.abs(x - giLineX(z)) < 460 + r : null
const clearW = !inRuin ? clearAt : (x: number, z: number, r: number) => {
  if (!clearAt(x, z, r)) return false
  // (BLACK ICE: the whole lake, ~7 km out — 3 km left 48 glaciers on the ice.)
  // (SULPHUR SPRINGS: the whole basin, ±~10 km — 3 km left 31 landforms floating on its side walls, one 186 m over
  //  the floor: the code critic, round 2.)
  const B = course.box, m = BLACKI ? BI.half + 700 + BI.shoreW + 500 : SULPH ? SU.rx * SU.outer + 1500 : 3000
  for (let ix = Math.ceil((B.x0 - m - x) / TILE); ix <= Math.floor((B.x1 + m - x) / TILE); ix++)
    for (let iz = Math.ceil((B.z0 - m - z) / TILE); iz <= Math.floor((B.z1 + m - z) / TILE); iz++)
      if (inRuin(x + ix * TILE, z + iz * TILE, r)) return false
  return true
}
// (FLASH FLOOD: the valley floor open to its forest walls, ±560 — the field, swinging out as the dry side changed,
//  met the near-track trees 450 m out.)
// (Boulders likewise: on FLASH FLOOD's floor, swinging to ~460 m as the dry side changed, the field hit them — two
//  wrecks a race; on LOST CITY none in a ruin, on its courts or in its swamp.)
const world = new World(clearW, (x, z, r) => course.distance(x, z) < (course.def.flood ? course.def.clearance! : 460) + r || offMassif(x, z, r) || (!!inRuin && inRuin(x, z, r)), (x, z, r) => course.distance(x, z) < (course.def.gorge || course.def.flood ? course.def.clearance! : course.gateHalf + 30) + r * 1.3 || (!!canyon && canyon.covers(x, z, r)) || offMassif(x, z, r) || (!!inRuin && inRuin(x, z, r)), heightNearTrack)
// No landform or boulder stands where the land is — the gorge's, the mountain's — while it is: per copy, as drawn.
// (A tabular berg set on a mountain's flank stood on one point of a slope, afloat; in the gorge it blocked the canyon.)
{
  const onLand = (h: (x: number, z: number) => number, x: number, z: number, r: number) => h(x, z) > 2 || h(x + r, z) > 2 || h(x - r, z) > 2 || h(x, z + r) > 2 || h(x, z - r) > 2
  LAND_VETO.f = (x, z, r) => (!!canyon && world.canyonOn && canyon.covers(x, z, r)) || (LAND.on && onLand(landH, x, z, r)) || (LAND2.on && onLand(land2H, x, z, r)) || cfFreeVeto(x, z, r) || lcFreeVeto(x, z, r) || ffFreeVeto(x, z, r) || biFreeVeto(x, z, r) || ejFreeVeto(x, z, r) || suFreeVeto(x, z, r) || bvFreeVeto(x, z, r) || crFreeVeto(x, z, r) || giFreeVeto(x, z, r)
}
await world.populate(breathe)
// THUNDERHEAD's storm trees (src/stormtrees.ts), drawn from here — before the shaders are compiled: their fire's point
// light, the only one, added on the first frame made every lit program compiled at boot stale (a 100 ms hitch mid-race
// as the hidden ones met it).
// LOST CITY's ruins (src/lostcity.ts): the city laid out from the course, drawn and solid from boot (before the compile).
// (On a twin of the landforms' material: the ruins are plain meshes, the landforms instanced — one material on both swapped
//  its program at every switch, dozens of times a frame as the draws interleave by depth. World.mesaTwin.)
let ruinsMat: THREE.Material | null = null
const ruinsMatOf = (): THREE.Material => (ruinsMat ??= world.mesaTwin())
if (LOSTC && world.mesaMat) new RuinsView(scene, ruinsMatOf(), ruins, (x, z) => groundH(x, z))
const ruinClr = LOSTC ? new RuinClearings(ruins, MOUND_U.uClr.value) : null
if (LOSTC) world.ruinsNear = (x, z, y, range, out, n) => ruinsNear(ruins, x, z, y, range, out, n)
// LOST CITY in MONSOON's open world (docs/FREE-PLACES.md): its ruins at LC_AT, laid from a stand-in of its line (openLine:
// a second Course would set this page's mounds) on its ground there — built the first time the region comes on (FREE ROAM,
// HUNT), so no other page's boot pays for a city it never visits (the rock material's program is shared: no compile);
// drawn, cleared from the canopy and solid while it is on.
let lcFree: { rs: ReturnType<typeof layoutRuins>; view: RuinsView; clr: RuinClearings } | null = null
const lcFreeBuild = (): void => {
  if (lcFree || !world.mesaMat) return
  const was = LCR.on
  LCR.on = true
  const rs = layoutRuins(openLine(LOST_CITY), LOST_CITY.seed, LC_AT)
  const view = new RuinsView(scene, ruinsMatOf(), rs, (x, z) => groundH(x, z))
  LCR.on = was
  lcFree = { rs, view, clr: new RuinClearings(rs, MOUND_U.uClr.value) }
}
if (LC_FREE) world.ruinsNear = (x, z, y, range, out, n) => (lcFree && LCR.on ? ruinsNear(lcFree.rs, x, z, y, range, out, n) : n)
// FLASH FLOOD and LOST CITY's swamp: plumes and wakes (src/wake.ts); where each craft's droplets were last laid.
// EJECTA: the eruption — its bombs, their rings and debris (src/eruption.ts); the race throws them (race.ts).
const eruptView = EJECTA ? new EruptionView(scene, layoutBombs(course, courseDef.seed)) : null
const EJ_VENT = ventAt()
const eruptCol = EJECTA ? new EruptionColumn(scene) : null
const eruptUmb = EJECTA ? new EruptionUmbrella(scene) : null
// (SULPHUR SPRINGS' pale floor: a dark backing behind the speed cluster — index.html body.paleworld.)
// (THE CROSSING too: on its salt pans the white HUD text washed out — round 2.)
if (SULPH || CROSSING) document.body.classList.add('paleworld')
/** EJECTA's per-frame scratch: craters by distance, each bomb's trail laid up to (race clock), the fountains' carry. */
const ejPick: number[] = [], ejD2 = new Float64Array(64), ejTrail: number[] = [], ejA = new THREE.Vector3(), ejB = new THREE.Vector3()
let ejFount = 0
const wakes = FLOOD || LOSTC ? new WakePlumes(scene) : null
// FLASH FLOOD: stumps, snags and drift logs along the banks — what the water rises against (src/floodprops.ts).
const floodProps = FLOOD ? new FloodProps(scene, course, courseDef.seed) : null
const dropAt: THREE.Vector3[] = []
const wakeAdapt: { pos: THREE.Vector3; fwd: THREE.Vector3; right: THREE.Vector3; vel: THREE.Vector3; speed: number; water: number; airborne: boolean; dead: boolean }[] = []
let sulphurSteam: SteamColumns | null = null
let groveShafts: Shafts | null = null
/** GIANTS: the vault's boughs and its backing — the sky of the grove, shown only with the course (FREE ROAM, HUNT: a
 *  ceiling of foliage floated over an open meadow — the code critic, round 2). */
const groveSky = new THREE.Group()
const shaftPick: number[] = []
let shaftD = new Float32Array(0)
const shaftCmp = (a: number, b: number): number => shaftD[a] - shaftD[b]
let balloonsView: BalloonsView | null = null
// BLACK ICE: the cracks that ring through the ice (by the race clock), the clock last frame (to ring each as it starts), the
// hemisphere's own sky colour (the aurora's light is added to it).
const iceCracks = BLACKI ? layoutCracks(courseDef.seed) : []
let iceClock = -1e9
let hemiBase: THREE.Color | null = null
const iceC = new THREE.Color()
const stormView = STORM && world.mesaMat ? new StormTreesView(scene, jungleGeometry('spire', 4242, 0).geo, world.mesaMat, layoutStormTrees(course, courseDef.seed), (x, z) => groundH(x, z)) : null
bootMark('world')
await breathe()
// AVALANCHE's icefall (src/icefall.ts): its towers are seracs — broad blocks of glacier ice, 230–370 m — and serac
// fields heap the floor's margins (not solid: off the racing floor's middle).
if (course.def.mountain) {
  world.addFixed(course.rocks, { geo: seracGeometry(5), prof: seracProf, sink: 0.1, serac: true })
  seracField(course, false).forEach((c, k) => world.addDecor(seracGeometry(11 + k), c.mats, c.at))
} else if (SULPH) {
  // SULPHUR SPRINGS' fumaroles (src/fumarole.ts): the course's towers as chimneys of sulphur crust, a field of smaller
  // ones off the line, and the steam pouring from them all.
  const SINK = 0.08
  world.addFixed(course.rocks, { geo: chimneyGeometry(3), prof: chimneyProf, sink: SINK, mat: world.crustMat() })
  const field = chimneyField(suLineX, courseDef.seed, 700)
  world.addDecor(chimneyGeometry(11), field.mats, field.at, world.crustMat())
  const tops: [number, number, number, number][] = course.rocks.map((rk) => [rk.x, groundH(rk.x, rk.z) - SINK * rk.h - 3 + rk.h * 0.97, rk.z, rk.r * 0.38])
  // Over the big springs by the line, and the great vents seen from the flats over the rim (terrain.ts SU).
  for (const [lat, z, r] of SU.springs) { const x = suLineX(z) + lat; tops.push([x, groundH(x, z), z, r * 0.18]) }
  for (const [lat, z, r] of SU.vents) { const x = suLineX(z) + lat; tops.push([x, groundH(x, z), z, r]) }
  // (Sizes by kind — the course's chimneys and the great vents tall; a spring a low blanket 60–120 m; the field's ~100–350
  //  m, most of them low wisps: 235–780 m columns over 15–100 m chimneys read as a planted row of feathers — round 2.)
  const nC = course.rocks.length, nS = nC + SU.springs.length, nV = nS + SU.vents.length
  sulphurSteam = new SteamColumns(scene, tops.concat(field.tops), (i, r, v) => {
    const tall: [number, number] = [Math.max(5, r * 1.3 * Math.sqrt(v)), (320 + r * 26) * (0.6 + 0.4 * v)]
    if (i < nC || (i >= nS && i < nV)) return tall
    if (i < nS) return [r * 3, 60 + 30 * v]
    const H = (120 + r * 26) * (0.5 + v * 0.5)
    const h = (((Math.sin(i * 12.9898) * 43758.5) % 1) + 1) % 1
    return [Math.max(5, r * 1.3 * Math.sqrt(v)), h < 0.5 ? H * 0.45 : H]
  })
} else if (GIANTS) {
  // GIANTS (src/giants.ts): the grove, its crowns and boughs, the fallen giants, the hollow — buildGrove, with the course
  // (in its FREE ROAM WHITEWATER's gorge stands over its first 13 km: the grove explored is its copy at GI_AT, as on every
  // VERDANT page — docs/FREE-PLACES.md).
  buildGrove([0, 0], world.courseRocks, groveSky, course.rocks, courseDef.seed)
  {
    world.ruinsNear = (x, z, y, range, out, n) => hollowNear(x, z, y, range, out, n, world.courseOn)
  }
  // (A beam on each fallen giant's crossing, on purpose: it glows as a gold bar from 2–3 km — round 2.)
  groveShafts = new Shafts(scene, courseDef.seed, GI.logs.map(([lz]) => [giLineX(lz), lz]))
  scene.add(groveSky)
  // (A pool of light on the floor just inside each of the hollow's mouths: inside it read as pure black — round 2.)
  for (const hz of [GI.hollow[0] + 70, GI.hollow[1] - 70]) groveShafts.spots.push([giLineX(hz), hz, 70])
  // (No backing plane under the vault: 205–240 m up, below the crowns, it made the grove a low dark ceiling on stumpy
  //  columns — "very very weird", the user; the art critic, round 3. The sky inside the grove is canopy instead —
  //  world.ts sky, GIANTS.)
} else if (BALLOONS) {
  // DAWN BALLOONS (src/balloons.ts): the balloons by the race clock; the ones standing near the line solid till they lift
  // (racing only).
  world.addFixed(course.rocks)
  const list = layoutBalloons(courseDef.seed)
  // (Wicker: 0x6b4a2a in the shade read as a black dot.)
  const baskMat = new THREE.MeshStandardMaterial({ color: 0xb08a5a, roughness: 0.9, side: THREE.DoubleSide })
  patchStandard(baskMat, { shadow: true })
  balloonsView = new BalloonsView(scene, list, baskMat)
  world.ruinsNear = (x, z, y, range, out, n) => balloonsNear(list, () => race.clock, () => world.courseOn && mode === 'race', x, z, y, range, out, n)
} else if (BLACKI) {
  // BLACK ICE (src/blackice.ts): the bergs frozen into the lake (solid near the line), the slabs heaped on the pressure
  // ridges off it, THE NARROWS' islets of black rock and snow.
  world.addFixed(course.rocks)
  // (Their ice lit from within a little and edged by the aurora: in the serac's own material at night they were flat
  //  navy cut-outs.)
  const bergMat = new THREE.MeshStandardMaterial({ color: 0xe4f2ff, roughness: 0.3, metalness: 0, flatShading: true })
  patchStandard(bergMat, { ice: true, serac: true, shadow: true, detail: true })
  patchLodDither(bergMat)
  {
    const prev = bergMat.onBeforeCompile
    bergMat.onBeforeCompile = (sh, r) => {
      prev.call(bergMat, sh, r)
      sh.uniforms.uBiAurB = MOUND_U.uBiAur
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBiAurB;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ float rim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 2.0); totalEmissiveRadiance += vec3(0.012, 0.045, 0.07) + diffuseColor.rgb * vec3(0.03, 0.09, 0.13) + uBiAurB * (0.35 + 1.6 * rim); }')
    }
    bergMat.customProgramCacheKey = () => 'blackice-berg'
  }
  const bergs = layoutBergs(courseDef.seed)
  world.addFixed(bergs.filter((b) => b.solid), { geo: seracGeometry(17), prof: seracProfOf(17), sink: 0.12, mat: bergMat, unbreakable: true })
  // THE NARROWS' granite banks: walls along their foot while racing, where they steepen past ~60% — glancing, never
  // wrecking (GIANTS' hollow's soft walls). As ramps you drove 450 m up them at Mach 10 and off over the plateau (the code
  // critic, round 2). FREE ROAM keeps them to climb.
  world.ruinsNear = (x, z, y, range, out, n) => {
    if (!world.courseOn || mode !== 'race' || z < 52300 || z > 63500) return n
    const lx = biLineX(z), d = x - lx, W = biHalf(z) + 250, big = 400
    for (const sd of [-1, 1]) {
      if (Math.abs(d - sd * W) > range + 10 || y > groundH(lx + sd * W, z) + 300) continue
      let o = out[n]
      if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
      o.x = lx + sd * (W + big); o.z = z; o.cr = big; o.big = false; o.wall = true; o.soft = true; o.fixedI = -1
      n++
    }
    return n
  }
  {
    const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), sc = new THREE.Vector3(), bm: THREE.Matrix4[] = [], ba: number[] = []
    for (const b of bergs.filter((g) => !g.solid)) {
      bm.push(new THREE.Matrix4().compose(v3.set(b.x, groundH(b.x, b.z) - 0.12 * b.h, b.z), q.setFromAxisAngle(up, (b.x * 0.013 + b.z * 0.007) % 6.283), sc.set(b.r, b.h, b.r)))
      ba.push(b.x, b.z, b.r * 1.8 + b.h * 0.5, b.h)
    }
    world.addDecor(seracGeometry(23), bm, ba, bergMat)
  }
  const slabs = ridgeSlabs(courseDef.seed)
  world.addDecor(seracGeometry(29), slabs.mats, slabs.at, bergMat)
  // (Their snow lit by the aurora as the shore's is: in the plain rock material they were black cut-outs.)
  const isletMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true })
  patchStandard(isletMat, { shadow: true, detail: true })
  patchLodDither(isletMat)
  {
    const prev = isletMat.onBeforeCompile
    isletMat.onBeforeCompile = (sh, r) => {
      prev.call(isletMat, sh, r)
      sh.uniforms.uBiAurB = MOUND_U.uBiAur
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uBiAurB;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * (uBiAurB * 2.2 + vec3(0.03, 0.04, 0.06));')
    }
    isletMat.customProgramCacheKey = () => 'blackice-islet'
  }
  world.addFixed(layoutIslets(courseDef.seed), { geo: isletGeometry(37), prof: seracProfOf(37), sink: 0.15, mat: isletMat, unbreakable: true }) // (as drawn: the circle was 31–62 m of invisible wall — round 3)
} else world.addFixed(course.rocks)
// GIANTS' grove in VERDANT's open world (docs/FREE-PLACES.md): built the first time its region comes on (FREE ROAM, HUNT) at
// GI_AT, on its ground there; shown, solid and its vault culled while it is on; the hollow's walls through the near hook
// (chained: DAWN BALLOONS has its own).
let giFree: { own: THREE.Object3D; sky: THREE.Group } | null = null
const giFreeBuild = (): void => {
  if (giFree) return
  const was = GIR.on
  GIR.on = true
  const own = world.placeGroup(), sky = new THREE.Group()
  buildGrove(GI_AT, own, sky, [], COURSES.find((c) => c.id === 'giants')!.seed)
  scene.add(sky)
  GIR.on = was
  giFree = { own, sky }
}
if (GI_FREE) {
  const prev = world.ruinsNear
  world.ruinsNear = (x, z, y, range, out, n) => {
    if (prev) n = prev(x, z, y, range, out, n)
    const l = giFree && GIR.on ? giLocalPt(x, z) : null
    return l ? hollowNear(x, z, y, range, out, n, true, [x - l[0], z - l[1]]) : n
  }
}
/** GIANTS' grove (src/giants.ts) at o (its frame in the world: its page 0, 0; VERDANT's open world GI_AT), into `own` (its
 *  shapes: drawn and solid while it is shown) and `sky` (the vault's boughs); `naveG`: the course's giants in the nave (their
 *  crowns go with the course). */
function buildGrove(o: readonly [number, number], own: THREE.Object3D, sky: THREE.Group, naveG: { x: number; z: number; r: number; h: number }[], seed: number): void {
  // GIANTS (src/giants.ts): the giants standing in the nave — the course's towers, 2.6× a spire's height, solid; the
  // grove either side (decoration) and every crown, a roof high over the line; the fallen giants on their ridges; the
  // hollow giant over the line; the shafts of sun.
  // (Smooth bark and foliage with a fill in their shade: flat-shaded, the giants read as sandstone and cork.)
  const mat = world.crustMat(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v3 = new THREE.Vector3(), sc = new THREE.Vector3()
  // (The grove's frame in the world: its line and every place in it offset by o — its page 0, 0.)
  const lineX = (z: number) => giLineX(z) + o[0], Z = (z: number) => z + o[1]
  // The giants in the nave: the course's towers, in course.rocks (the AI's way round them, by course index).
  // (No giants standing in the aisle: dodging one, the rivals' lanes widened to 280 m — into the colonnade; ten wrecks a
  //  race. The colonnade close either side is the threading.)
  const grove = layoutGrove(seed, 400).map((t) => ({ ...t, x: t.x + o[0], z: t.z + o[1] }))
  // The colonnade and the grove near the line: solid (World.near); the rest, decoration.
  // (Unbreakable: a Mach 6 hit shattered a 166 m trunk like a spire and left its crown floating — the code critic.)
  world.addFixed(grove.filter((t) => t.solid), { geo: trunkGeometry(13), prof: trunkProf, sink: 0.02, mat, unbreakable: true, noRefine: true, own })
  const tm: THREE.Matrix4[] = [], ta: number[] = []
  for (const t of grove.filter((g) => !g.solid)) {
    const gy = groundH(t.x, t.z)
    tm.push(new THREE.Matrix4().compose(v3.set(t.x, gy - 0.02 * t.h, t.z), q.setFromAxisAngle(up, (t.x * 0.013 + t.z * 0.007) % 6.283), sc.set(t.r, t.h, t.r)))
    ta.push(t.x, t.z, t.r * 2 + t.h * 0.5, t.h)
  }
  // The crowns: a redwood's — foliage up the top 45% of each trunk to its tip, a narrow spire; the grove's roof is
  // where they crowd.
  // (From 0.40 of the height, 0.60 of it tall, 0.9–1.25 as wide, four variants — one with a dead spike top: one pagoda
  //  from 0.62 h on every tree, under the roof — the art critic, round 3.)
  // (The grove's crowns with the grove; the nave's giants' with them — the course's, gone with it outside a race.)
  const crowns = (list: { x: number; z: number; h: number }[], into?: THREE.Object3D) => {
  const cmV: THREE.Matrix4[][] = [[], [], [], []], caV: number[][] = [[], [], [], []]
  for (const t of list) {
    const gy = groundH(t.x, t.z), ch = t.h * 0.6, cy = gy + t.h * 0.4
    const hsh = Math.abs(Math.sin(t.x * 0.0131 + t.z * 0.0173) * 43758.5) % 1, v = Math.floor(hsh * 4), cw = ch * (0.9 + 0.35 * ((hsh * 7.3) % 1))
    cmV[v].push(new THREE.Matrix4().compose(v3.set(t.x, cy, t.z), q.setFromAxisAngle(up, t.z * 0.011), sc.set(cw, ch, cw)))
    caV[v].push(t.x, t.z, cw * 0.4, t.h)
  }
  cmV.forEach((ms, v) => { if (ms.length) world.addDecor(crownGeometry(4 + v * 11, v === 3), ms, caV[v], mat, true, into) })
  }
  world.addDecor(trunkGeometry(9), tm, ta, mat, true, own)
  // (In one set when both go with the course — its page: four draws, as before.)
  if (own === world.courseRocks) crowns([...grove, ...naveG], own)
  else { crowns(grove, own); if (naveG.length) crowns(naveG) }
  // The vault: boughs from each giant of the first rank reaching in over the nave at ~0.6–0.72 of its height, 280–460 m
  // long — off the minimap (drawn by the scene, not the world's group: the map draws every one of those).
  {
    // (In 4 km chunks, each culled whole by the view: as one mesh the grove's whole vault was drawn every frame — +1.2 ms on
    //  HIGH.)
    const first = grove.filter((t) => t.solid && Math.abs(t.x - lineX(t.z - o[1])) < 520)
    const bgeo = boughGeometry(7), CH = 4000
    for (let z0 = Z(GI.span[0]); z0 < Z(GI.span[1]); z0 += CH) {
      const these = first.filter((t) => t.z >= z0 && t.z < z0 + CH)
      if (!these.length) continue
      const bm = new THREE.InstancedMesh(bgeo, mat, these.length * 2)
      let k = 0
      for (const t of these) {
        const side = Math.sign(lineX(t.z - o[1]) - t.x), gy = groundH(t.x, t.z)
        // (At 0.78 and 0.9 of its height, 160–300 m: at 0.6 and 0.72, 280–460 m, they were shelves under a ceiling — the trunks
        //  never seen to their crowns: the art critic, round 3.)
        for (const f of [0.78, 0.9]) {
          const len = 160 + ((t.x * 0.37 + t.z * 0.11 + f * 100) % 140 + 140) % 140
          q.setFromAxisAngle(up, side > 0 ? 0 : Math.PI)
          bm.setMatrixAt(k++, new THREE.Matrix4().compose(v3.set(t.x, gy + t.h * f, t.z + (f - 0.66) * 120), q, sc.set(len, len * 0.9, len)))
        }
      }
      bm.count = k
      bm.computeBoundingSphere()
      sky.add(bm)
    }
  }
  // The fallen giants: logs lying across the line on their ridges (terrain.ts giLogs: their tops the ground's).
  const lm: THREE.Matrix4[] = [], la: number[] = []
  // (Square to their ridges — along world x, as terrain.ts lays them: turned to the line they stood 24–60 m off them.)
  for (const [lz, H, half, r] of GI.logs) {
    const lx = lineX(lz), wz = Z(lz), base = groundH(lx, wz - r * 2.6)
    q.identity()
    lm.push(new THREE.Matrix4().compose(v3.set(lx, base, wz), q, sc.set(half * 0.95, H, r)))
    la.push(lx, wz, half * 1.2, H)
  }
  // (Each laid on the ridge it lies in, vertex by vertex — its skin half a metre over the ground you ride, its back down
  //  into the dip: one profile over one ground sample stood 6–30 m over the ridge, and at speed the craft and the camera
  //  went inside the log — the code critic, round 2.)
  lm.forEach((m, k) => {
    const g = logGeometry().applyMatrix4(m), P = g.attributes.position
    for (let i = 0; i < P.count; i++) P.setY(i, groundH(P.getX(i), P.getZ(i)) + 0.5)
    g.computeVertexNormals(); g.computeBoundingSphere()
    world.addDecor(g, [new THREE.Matrix4()], la.slice(k * 4, k * 4 + 4), world.crustMat(), false, own)
  })
  // ...and each one's trunk beyond its ridge, out into the grove: its root plate on one side, its snapped top on the other.
  {
    const rootM: THREE.Matrix4[] = [], topM: THREE.Matrix4[] = [], rootA: number[] = [], topA: number[] = []
    GI.logs.forEach(([lz, , half], k) => {
      const lx = lineX(lz), wz = Z(lz)
      for (const sd of [-1, 1]) {
        const ex = lx + sd * half * 0.9, isRoot = (k % 2 === 0) === (sd > 0)
        const m = new THREE.Matrix4().compose(v3.set(ex, groundH(ex, wz) - 6, wz), q.setFromAxisAngle(up, sd > 0 ? 0 : Math.PI), sc.set(1, 1, 1))
        ;(isRoot ? rootM : topM).push(m); (isRoot ? rootA : topA).push(ex + sd * 250, wz, 320, 160)
      }
    })
    world.addDecor(fallenEndGeometry(430, 22, true, 5), rootM, rootA, world.crustMat(), false, own)
    world.addDecor(fallenEndGeometry(430, 22, false, 9), topM, topA, world.crustMat(), false, own)
  }
  // The hollow giant: along the line, its floor the ground, its walls solid (hollowNear).
  {
    const [z0, z1, R] = GI.hollow, zcl = (z0 + z1) / 2, xc = lineX(zcl), zc = Z(zcl), dx = giLineX(z1) - giLineX(z0)
    q.setFromAxisAngle(up, -Math.PI / 2 + Math.atan2(dx, z1 - z0))
    world.addDecor(hollowGeometry(), [new THREE.Matrix4().compose(v3.set(xc, groundH(xc, zc), zc), q, sc.set((z1 - z0) / 2, R / 0.88, R / 0.88))], [xc, zc, (z1 - z0) * 0.6, R], world.hollowMat(), false, own)
  }
}
// The great canyon: RED MESA's, in the world itself (CANYON RUN races down it; FREE ROAM and HUNT can fly
// to it). Solid (World.near). Raced on another RED MESA course it is not there (THE SPRINT runs through it).
// (The cave's roof: ice lit from within, a faint blue — the ice wall shader in the dark read as flat grey.)
const caveRoof = new THREE.ShaderMaterial({
  side: THREE.DoubleSide,
  extensions: { derivatives: true } as never,
  // (aCrev: 1 on its edge columns, where it meets the walls' tops.)
  vertexShader: 'attribute float aCrev; varying vec3 vW; varying float vE; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vE = aCrev; gl_Position = projectionMatrix * viewMatrix * w; }',
  fragmentShader: `varying vec3 vW; varying float vE;
    float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
    void main() {
      // (Only ever seen from under it: two-sided, its edges showed through the glacier from the air as blue
      //  slivers along the rim.)
      if (cameraPosition.y > vW.y) discard;
      // (Nor its edge from out of the cave, far off: over the walls' tops it showed as blue scallops.)
      if (vE > 0.02 && length(cameraPosition.xz - vW.xz) > 900.0) discard;
      // Glacier ice overhead: dark, faceted (flat-shaded facets from the screen-space normal), lit from
      // within — deep blue, a few thin glowing seams. (A bright swirled roof read as a cloudy sky.)
      vec3 nrm = normalize(cross(dFdx(vW), dFdy(vW)));
      float facet = 0.55 + 0.45 * abs(dot(nrm, normalize(vec3(0.3, 0.8, 0.5))));
      float cell = n(vW.xz / 140.0) * 0.7 + n(vW.xz / 37.0) * 0.3; // (smooth blotches: hashed square cells read as a checkerboard)
      vec3 c = mix(vec3(0.02, 0.06, 0.14), vec3(0.06, 0.18, 0.34), cell) * facet;
      // The ice's layers and a few cracks. (Glowing seams drawn as a hairline contour of round noise looped, wriggled and
      //  shimmered as you flew under them: white squiggles that read as a broken texture to the trailer's cold viewer;
      //  drawn soft and wide they became neon worms.) Glacier ice shows bands — the years it was laid down in —
      //  gently bent; and now and then a thin crack, a pixel wide at any distance (fwidth), faint.
      float band = sin(vW.z * 0.012 - vW.x * 0.0045 + 3.2 * n(vW.xz * 0.0021 + 5.0));
      float layers = smoothstep(0.74, 1.0, band) * (0.6 + 0.4 * n(vW.xz * 0.009));
      vec2 q = vec2(vW.x * 0.0024 + vW.z * 0.0010, vW.z * 0.0062 - vW.x * 0.0012);
      float s1 = n(q + 3.0), w = fwidth(s1) * 0.9 + 0.0006;
      float crack = (1.0 - smoothstep(0.0, w, abs(s1 - 0.5))) * smoothstep(0.66, 0.86, n(vW.xz * 0.0045 + 9.0));
      c += vec3(0.04, 0.11, 0.22) * layers + vec3(0.3, 0.66, 1.15) * crack * 0.8;
      gl_FragColor = vec4(c * 2.0, 1.0);
    }`,
})
// Walls: the cave's in faceted blue ice, the lava gorge's in near-black basalt with molten seams (aCrev);
// the others in their world's rock.
/** BLUE HOLLOW's wall bands on (1) or off (0): tests. */
const ICE_BAND = { value: 1 }
/** BLUE HOLLOW's cave lamps nearest the camera (lens x, y, z; strength) — their warm light on the walls (gorgeWall). */
const LAMP_U = { uLamps: { value: Array.from({ length: 16 }, () => new THREE.Vector4()) }, uLampN: { value: 0 } }
const LAMP_BEST = new Float64Array(16), LAMP_IDX = new Int32Array(16)
function gorgeWall(base: number, glow: [number, number, number], emissive = 0x000000, iceBands = false): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: base, emissive, roughness: 0.6, flatShading: true })
  // (In the world's own haze, as the land round them is: in three's fog — none here — they stood out of the
  //  haze from the air as black slabs laid round the gorge.)
  patchStandard(m, {})
  const haze = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    haze(sh, r)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aCrev;\nvarying float vCrev;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCrev = aCrev;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vCrev;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += vec3(${glow.join(', ')}) * vCrev;`)
    // BLUE HOLLOW: glacier ice in its layers — the years it was laid down in, ~16 m apart, gently bent; paler bubbly bands
    // and now and then a thin grey one of dust. (One flat blue over km-wide faces read as "untextured slabs", round 6's
    // art critic; the roof over them has had its bands since round 2.) uBand: tests.
    if (iceBands) {
      sh.uniforms.uBand = ICE_BAND
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uBand;').replace('#include <color_fragment>', `#include <color_fragment>
      float iceK = 1.0;
      {
        vec3 q = vFogW;
        float yb = (q.y + 14.0 * vnoise(q.xz / 420.0) + 4.0 * vnoise(q.xz / 95.0)) / 16.0;
        // (Soft and wide, and their mean where a band is under a few pixels: thin ones at 7 m drew scan lines.)
        float aa = 1.0 - smoothstep(0.12, 0.35, fwidth(yb));
        float s1 = 0.5 + 0.5 * sin(yb * 6.2832 + 2.5 * vnoise(q.xz / 220.0));
        // (Each layer its own strength — some all but gone: evenly spaced, alike, they came near to banding, the blind critic.)
        float lid = floor(yb + 0.25 + 0.4 * vnoise(q.xz / 300.0)), lk = fract(sin(lid * 91.7) * 43758.5);
        float bub = mix(0.25, s1 * s1 * (0.2 + 0.8 * lk * lk) * (0.45 + 0.55 * vnoise(q.xz / 160.0 + yb * 0.2)), aa);
        float dust = smoothstep(0.9, 1.0, sin(yb * 2.31 + 1.3)) * smoothstep(0.35, 0.65, vnoise(q.xz / 600.0 + 2.0)) * aa;
        iceK = mix(1.0, (0.88 + 0.5 * bub) * (1.0 - 0.4 * dust), uBand);
      }
      diffuseColor.rgb *= iceK;`).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance *= iceK;')
      // The cave lamps' warm light on the ice near them, by the face's turn to each (they lit only pools on the floor; the
      // walls stood as 'flat, untextured navy slabs, like a blockout' — rounds 15 and 16's art critics).
      sh.uniforms.uLamps = LAMP_U.uLamps; sh.uniforms.uLampN = LAMP_U.uLampN
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec4 uLamps[16];\nuniform float uLampN;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      {
        vec3 lN = normalize(vWN), lAcc = vec3(0.0);
        for (int i = 0; i < 16; i++) {
          if (float(i) >= uLampN) break;
          vec3 ld = uLamps[i].xyz - vFogW; float dl = length(ld);
          // (A pool round each lamp — ~70 m, not a wash up the whole wall; its warmth its own, not only the blue ice's — the
          //  light times the ice alone came out 'grey-cyan, the wrong colour for a warm lamp', the blind critic.)
          lAcc += vec3(1.0, 0.55, 0.25) * max(dot(lN, ld / dl), 0.0) / (1.0 + dl * dl / 4900.0) * (1.0 - smoothstep(220.0, 360.0, dl));
        }
        // (The ice's brightness, not its blue, carries the lamp: times the blue albedo the warm light came out 'a touch pink/
        //  mauve'; more green in the lamp read 'sickly sage-teal', 2.6× stronger blew out to cold white.)
        totalEmissiveRadiance += (dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)) * 9.0 + vec3(0.32, 0.17, 0.07)) * lAcc;
      }`)
    }
  }
  m.customProgramCacheKey = () => 'gorge-wall-hazed-' + glow.join('-') + (iceBands ? '-bands' : '')
  return m
}
// (The basalt with a little light of its own — the lava's glow bouncing about the gorge: faces turned from
// the sun were pure black.)
const wallMat = !canyon ? null : canyon.style === 'ice' ? gorgeWall(0x5b86b8, [0.3, 0.7, 1.4], 0x0a1c33, true) : canyon.style === 'lava' ? gorgeWall(0x3c3029, [4.5, 1.4, 0.25], 0x3a281e) : world.mesaTwin()
// CANYON RUN's gentlest wall faces in its strata, smooth-shaded (the world's landforms are faceted: across
// km of ground, facets read as card).
function smoothTop(): THREE.Material {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0 })
  patchStandard(m, { strata: true, shadow: true, detail: true })
  return m
}
// (In the world's haze; `grain`: mottled by place — knobs and stains at a few scales — a smooth
//  colour over a km-wide face read as an untextured slab.)
const hazed = (m: THREE.MeshStandardMaterial, grain = false): THREE.MeshStandardMaterial => {
  patchStandard(m, {})
  if (!grain) return m
  const base = m.onBeforeCompile
  m.onBeforeCompile = (sh, r) => {
    base(sh, r)
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', `vec3 grainK(vec3 q) {
        float g = 0.55 * vnoise(q.xz / 140.0 + q.y / 90.0) + 0.3 * vnoise(q.xz / 37.0 - q.y / 29.0) + 0.15 * vnoise(q.zx / 9.0 + q.y / 11.0);
        return (0.62 + 0.76 * g) * mix(vec3(1.0), vec3(1.25, 0.8, 0.6), smoothstep(0.6, 0.85, vnoise(q.xz / 400.0 + 5.0)) * 0.5);
      }
      void main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n      vec3 gk = grainK(vFogW);\n      diffuseColor.rgb *= gk;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n      totalEmissiveRadiance *= gk;')
  }
  const key = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => key() + '|grain'
  return m
}
let canyonMesh: THREE.Group | null = null
// (BLUE HOLLOW's walls past their foot drawn as the ground itself, like the glacier they run into: in materials
//  of their own they met it along a seam, and read from the air as dark slabs laid round it. MAGMA's in the same
//  dark crust and basalt its land is drawn in (see world.ts), lit from within as the ground's sky fill lights
//  it (unlit, its faces turned from the low sun were black slabs) — as the ground, its wide flats cost a fifth
//  of the frame from the air.)
const buildCanyonMesh = async (cv: Canyon): Promise<THREE.Group> => {
  // (The arches drawn as the land is — each world's own rock, its cap on their tops: see World.archLook.)
  const archMat = world.archLook()
  if (cv.style === 'desert') return cv.buildAsync(breathe, wallMat!, { topMat: smoothTop(), archMat })
  if (cv.style === 'lava') return cv.buildAsync(breathe, wallMat!, { archMat, topMat: hazed(new THREE.MeshStandardMaterial({ color: 0x8a6650, emissive: 0x5a3c2a, roughness: 0.95 }), true), cliffMat: gorgeWall(0x6a4c3c, [4.5, 1.4, 0.25], 0x6a4430) })
  if (cv.style !== 'ice') return cv.buildAsync(breathe, wallMat!, { archMat })
  const look = world.groundLook()
  return cv.buildAsync(breathe, wallMat!, { roofMat: caveRoof, topMat: look, roofTopMat: look, cliffMat: look, archMat })
}
// The polar world's set pieces: glaciers, seracs and spike fields placed close beside the line
// (150–400 m off its edge), so the race threads past the ice instead of seeing it on the horizon.
// (Not YAKOU: its buildings are the city's own.)
if (BIOME !== 'desert' && BIOME !== 'city') {
  let sd = (course.def.seed * 9301 + 49297) >>> 0
  const rnd = () => { sd = (sd * 1664525 + 1013904223) >>> 0; return sd / 4294967296 }
  const tight = course.def.id === 'icefall' || course.def.id === 'faultline'
  const MESA_N = BIOME === 'lava' ? 3 : 4
  // Everything set back by how much wider than the desert's 260 m this course is.
  const W = course.gateHalf - 260
  const laps = course.def.laps ?? 1
  const lapEnd = course.startI + Math.floor((course.finishI - course.startI) / laps)
  const heroes: Parameters<typeof world.addHeroes>[0] = []
  // On bends a fast craft runs wide: everything moves out with the bend's sharpness.
  const bendOut = (i: number) => {
    const a = course.tangent(Math.max(0, i - 6)), b = course.tangent(Math.min(course.px.length - 1, i + 6))
    const k = Math.abs(a[0] * b[1] - a[1] * b[0]) / 480 // 1 / radius
    return Math.min(260, k * 300000)
  }
  // Zones along the lap, so the course has places: a shard forest, a corridor between glaciers,
  // open polished ice. Each course its own order and lengths.
  type Zone = 'forest' | 'glacier' | 'open'
  const ZONES: [number, Zone][] = BIOME === 'jungle'
    // MONSOON: the canopy almost all the way, two runs between karst towers.
    ? [[0.0, 'forest'], [0.3, 'glacier'], [0.42, 'forest'], [0.7, 'glacier'], [0.8, 'forest']]
    : BIOME === 'forest'
    // VERDANT: mostly forest, a meadow to breathe, a run past the granite domes.
    ? [[0.0, 'forest'], [0.22, 'open'], [0.32, 'forest'], [0.56, 'glacier'], [0.72, 'forest']]
    : tight
    ? [[0.0, 'forest'], [0.28, 'glacier'], [0.5, 'open'], [0.62, 'forest'], [0.86, 'glacier']]
    : [[0.0, 'open'], [0.14, 'forest'], [0.36, 'glacier'], [0.62, 'open'], [0.76, 'forest'], [0.92, 'open']]
  const zoneAt = (i: number): Zone => {
    const f = (i - course.startI) / (lapEnd - course.startI)
    let z: Zone = ZONES[0][1]
    for (const [at, name] of ZONES) if (f >= at) z = name
    return z
  }
  const place = (i: number, side: number, off: number, o: Omit<(typeof heroes)[number], 'x' | 'z'>, minD: number) => {
    const [tx, tz] = course.tangent(i)
    const lat = side * (off + bendOut(i))
    const x = course.px[i] + tz * lat, z = course.pz[i] - tx * lat
    // Only where the nearest line is this one (a loop can bend back toward it).
    if (course.distance(x, z) > minD) heroes.push({ x, z, ...o })
  }
  // Set pieces.
  let i = course.startI + Math.round(1200 / 40)
  while (i < lapEnd - 40) {
    const zone = zoneAt(i)
    const side = rnd() < 0.5 ? -1 : 1
    if (zone === 'glacier') {
      // Glaciers close on both sides: a corridor of ice walls.
      for (const sd2 of [side, -side]) {
        const r = 170 + rnd() * 170, h = 120 + rnd() * 130, gap = 340 + W + Math.pow(rnd(), 1.5) * 700
        place(i + Math.round(rnd() * 6), sd2, gap + r * 1.6, { r, h, kind: 'mesa', v: Math.floor(rnd() * MESA_N), yaw: rnd() * 6.28 }, gap * 0.9 + r * 1.5)
      }
      i += Math.round((700 + rnd() * 1300) / 40)
    } else if (zone === 'forest') {
      const big = rnd() < 0.3
      const r = big ? 90 + rnd() * 60 : 40 + rnd() * 35, h = big ? 90 + rnd() * 60 : 260 + rnd() * 240
      const gap = 380 + W + Math.pow(rnd(), 1.4) * 1300
      place(i, side, gap + r * (big ? 1.4 : 2.0), { r, h, kind: big ? 'butte' : 'spire', v: Math.floor(rnd() * 2.999), yaw: rnd() * 6.28 }, gap * 0.9 + r * 1.3)
      i += Math.round((1300 + rnd() * 900) / 40)
    } else {
      // Open ice: now and then one far glacier, standing alone.
      const r = 260 + rnd() * 260, gap = 700 + rnd() * 600
      place(i, side, gap + r * 1.6, { r, h: 140 + rnd() * 120, kind: 'mesa', v: Math.floor(rnd() * MESA_N), yaw: rnd() * 6.28 }, gap * 0.8)
      i += Math.round((4000 + rnd() * 3000) / 40)
    }
  }
  // The near field: clusters scattered off the course — a clump of shards here, a lone block there,
  // a stand of trees 900 m out — at uneven spacing and distance on either side (it was a row on each
  // side at a steady 360-660 m: from the air, two straight lines tracing the course).
  let j = course.startI + Math.round(rnd() * 5)
  while (j < lapEnd - 10) {
    const zone = zoneAt(j)
    const side = rnd() < 0.5 ? -1 : 1
    const off = W + 360 + Math.pow(rnd(), 1.7) * (zone === 'open' ? 2600 : zone === 'glacier' ? 1500 : 1700)
    const [tx, tz] = course.tangent(j)
    const lat = side * (off + bendOut(j))
    const cx = course.px[j] + tz * lat, cz = course.pz[j] - tx * lat
    const n = zone === 'forest' ? 2 + Math.floor(rnd() * 6) : zone === 'glacier' ? 1 + Math.floor(rnd() * 3) : 1 + Math.floor(rnd() * 2)
    const spread = 50 + rnd() * (zone === 'forest' ? 260 : 180)
    for (let q = 0; q < n; q++) {
      const a = rnd() * 6.28, d = Math.sqrt(rnd()) * spread
      const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d
      if (course.distance(x, z) < 350 + W) continue
      // (A gorge course: only on its floor — out there is the wall and the rim.)
      if (course.def.gorge && canyon && !canyon.inside(x, z)) continue
      const roll = rnd()
      const pSpike = zone === 'forest' ? 0.75 : zone === 'glacier' ? 0.35 : 0.3
      // (Tall ones stand far out: a 120 m sentinel 400 m off the line read as a wall.)
      const sentinel = zone === 'forest' && roll > 0.94 && course.distance(x, z) > course.gateHalf + 900
      const spike = roll < pSpike || (zone === 'forest' && roll > 0.94 && !sentinel)
      const sc = 0.4 + 1.6 * rnd()
      const r = sentinel ? 30 + rnd() * 15 : spike ? 6 + rnd() * 8 : (12 + rnd() * 12) * sc
      const h = sentinel ? 120 + rnd() * 80 : spike ? (BIOME === 'jungle' ? 110 + rnd() * 80 : zone === 'forest' ? 45 + rnd() * 95 : 20 + rnd() * 40) * (q === 0 ? 1 : 0.55 + rnd() * 0.45) : GREEN ? r * (1.3 + rnd() * 0.8) : (10 + rnd() * 16) * sc
      // Spires shorter the nearer the track (blocks keep their size: they are low).
      const hk = spike && !sentinel ? heightNearTrack(x, z) : 1
      heroes.push({
        x, z, r: r * Math.sqrt(hk), h: h * hk, kind: spike || sentinel ? 'spire' : 'butte', v: Math.floor(rnd() * 2.999), yaw: rnd() * 6.28,
        tilt: GREEN ? 0 : spike || sentinel ? (rnd() - 0.5) * 0.24 : BIOME === 'lava' ? 0 : (rnd() - 0.5) * 0.7, sink: spike || sentinel ? 0 : rnd() * 0.35,
      })
    }
    const step = zone === 'forest' ? 60 + rnd() * 160 : zone === 'glacier' ? 140 + rnd() * 260 : 380 + rnd() * 700
    j += Math.max(1, Math.round(step / 40))
  }
  // CINDER: the course's stacks squat and broad (tall hex columns beside the course read as towers).
  if (BIOME === 'lava') for (const h of heroes) if (h.kind === 'spire') { h.h *= 0.3; h.r *= 1.5 }
  // (Not on a gorge's land: its own landforms are the set pieces there. Stood on the ground under it, they
  //  poked through its slopes as boxes and pyramids — out of reach of the race, behind its walls.)
  // (Nor a mountain's valley floor or steep slopes: off the serac steps the rivals fly kilometres hands-off, and the
  //  blocks along the line were most of the field's wrecks.)
  // (LOST CITY: none in a ruin's clearing, on its courts, or out in its swamp — inRuin.)
  // (FLASH FLOOD: none on the valley floor, ±560 — the field swinging out as the dry side changed hit them 450 m out.)
  // (Every veto that applies, not the first that exists: a world with a gorge — POLAR's BLUE HOLLOW, VERDANT's, CINDER's —
  //  took the gorge's alone, and BLACK ICE's lake filter never ran: 338 shards and glaciers stood on the ice, 320 m off the
  //  line — the code critic.)
  world.addHeroes(heroes.filter((h) => !(canyon && canyon.covers(h.x, h.z, h.r)) && !(MOUNTAIN && offMassif(h.x, h.z, h.r)) && !(inRuin && inRuin(h.x, h.z, h.r)) && !(course.def.flood && course.distance(h.x, h.z) <= course.def.clearance! + h.r)))
}
// RE-ENTRY low over the mesas (docs/REENTRY.md): its own set pieces beside the line — tall buttes in pairs framing the low
// arches just past each, and two mesas walling the arch at 264 km, the field threading between them. (An open plain with
// buttes 0.4–1.5 km off read as empty: "busy, close to things" wasn't met low down — the art critic.) Solid, as every rock
// below 30 km: kept ~60 m outside the arches, where the field flies inside them.
if (course.def.id === 'reentry') {
  let sd = 77101
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
  const L: Parameters<typeof world.addHeroes>[0] = []
  const at = (z: number, lat: number, o: Omit<(typeof L)[number], 'x' | 'z'>) => {
    let i = course.startI
    while (i < course.finishI && course.pz[i] < z) i++
    const [tx, tz] = course.tangent(i)
    L.push({ x: course.px[i] + tz * lat, z: course.pz[i] - tx * lat, ...o })
  }
  for (const cp of course.cps) {
    if (cp.z < 255000 || cp.z > 277000) continue
    // (By the ring's distance along the line, as gatesAt places it: compared with its world z, ring 15 sits at z 262.4 and
    //  the mesas were never built — the code critic.)
    if (Math.abs((cp.i - course.startI) * 40 - 264000) < 500) {
      for (const s of [-1, 1]) at(cp.z, s * (cp.half + 60 + 280), { r: 280, h: 160 + rnd() * 30, kind: 'mesa', v: Math.floor(rnd() * 3.999), yaw: rnd() * 6.28, sink: 0.1 })
      continue
    }
    // (Upright — rnd() still drawn for its tilt, the sequence unchanged: a drawn tilt isn't in a rock's collision, the code critic.)
    for (const s of [-1, 1]) { const r = 70 + rnd() * 40; at(cp.z + 120 + rnd() * 80, s * (cp.half + 80 + r), { r, h: 150 + rnd() * 100, kind: 'butte', v: Math.floor(rnd() * 2.999), yaw: rnd() * 6.28, tilt: rnd() * 0, sink: 0.05 }) }
  }
  world.addHeroes(L)
}
scene.add(world.group)
// Near-field scatter: harmless ground clutter round the camera (pebbles, grass, scrub, mounds, vents, flags).
// (Its placement pass needs float render targets: WebGL2 with EXT_color_buffer_float, nearly every GPU.)
const scatter = new Scatter(world.ground, placeSupported())
const _cf = new THREE.Vector3()
/** The camera's look direction flattened onto the ground (unit, or zero looking straight down). */
function camFwdFlat(): THREE.Vector3 {
  camera.getWorldDirection(_cf); _cf.y = 0
  const l = _cf.length()
  return l > 0.2 ? _cf.multiplyScalar(1 / l) : _cf.set(0, 0, 0)
}
/** The horizontal view cone for culling: [fx, fz, cos(half-FOV + 0.35 rad margin)]; no cull looking down. */
function viewCone(): [number, number, number] {
  const f = camFwdFlat()
  if (f.x === 0 && f.z === 0) return [0, 0, -2]
  const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect)
  return [f.x, f.z, Math.cos(Math.min(Math.PI, half + 0.35))]
}
let scatterForceOff = false
scene.add(scatter.group)
scene.add(course.group)
/** RACING LINE (settings): the fastest line found for this course, on the ground ahead. */
const raceLine = new RaceLine()
/** YAKOU's street mirror (null on every other world). */
const cityMirror = world.city ? new CityMirror() : BLACKI ? new CityMirror(BI.level, 4) : FLOOD ? new CityMirror(0) : null
/** YAKOU (a proof of concept, 2026-12-06 — the player: "try blurring so that racing maybe a little easier"): the speed
 *  blur stronger and nearer the middle, the busy neon either side smeared, the road ahead sharp. ?cityblur=0: off. */
const CITY_BLUR = BIOME === 'city' && params.get('cityblur') !== '0' ? 2.2 : 1
/** What the wet streets mirror of the world's own things: the city and its trains. */
/** BULLET LINE's start in street coordinates (scratch). */
// (BLACK ICE: and the world's lights — hidden, every lit material drawn in the ice needed a second program: 5 compiled as the
//  mirror came on 1.5 km in, a 67–183 ms hitch every HIGH race, and the reflections lit by nothing but their glow — the code
//  critic.)
/** Whether the mirror draws this frame: BLACK ICE over its lake, elsewhere always. */
function mirrorActive(): boolean {
  if (BLACKI) return onLake(camera.position.x, camera.position.z, 3000) && camera.position.y < BI.level + 1500
  return true
}
/** FLASH FLOOD's water mirror: only the gates and the crafts over it (with the world's canopy, MIRROR_KEEP). */
const _mirrorOnly: THREE.Object3D[] = []
/** What the water's or the ice's mirror draws besides the kept world: the course and the crafts. (BLACK ICE too: drawing
 *  the whole scene, its fx pools, shock rings and race line came out as black boxes in the ice — the art critic, round 3.) */
function mirrorOnly(): THREE.Object3D[] {
  _mirrorOnly.length = 0
  _mirrorOnly.push(course.group)
  // (Only a craft riding over the water: the mirror has no clip plane, and one down in the flood had its submerged half
  //  mirrored up over the surface — its engines' blue glow ahead of it, its fins two tall pillars: the user, FLASH FLOOD.)
  // (FLASH FLOOD only: BLACK ICE's crafts ride just over its mirror — its reflections are the user's 'perfect'.)
  const wy = FLOOD ? cityMirror?.planeY ?? -1e9 : -1e9
  for (const v of visuals.values()) if (v.craft.root.position.y > wy + 1.2) _mirrorOnly.push(v.craft.root)
  return _mirrorOnly
}
const MIRROR_KEEP: THREE.Object3D[] = [world.city?.group, world.cityTrain?.group, ...(BLACKI ? [world.courseRocks, world.hemi, world.sunLight, world.sunLight.target] : []), ...(FLOOD ? [world.canopy, world.hemi, world.sunLight, world.sunLight.target] : [])].filter((o): o is THREE.Object3D => !!o)
scene.add(raceLine.mesh)
if (turnArrows) scene.add(turnArrows.mesh)
const env = world.makeEnv(renderer)
// (CLOUD FOREST: the sky seen from over the cloud — the reflections swap as the camera crosses its top.)
const envHigh = CFOREST ? world.makeEnv(renderer, CF.ceil + 600) : null
bootMark('env')
let envNow = env
bootMark('heroes+env')
await breathe()
loadBar.style.width = '30%'
// (The quality isn't settled yet here: the tier asked for, last settled on, or guessed from the GPU's name.)
await breathe()
{
  // (Drawn by a worker: on the main thread its strokes and its big canvas's upload stalled the world being flown — src/wear.ts.)
  // (Not waited for past a moment: the boot went on only when the worker's strokes were done — 0.2–1 s here, 26 s in a
  //  software renderer (SwiftShader, tools/boottime.mjs SW=1), and on a device drawing canvases on its CPU, seconds. The
  //  menu comes up with no wear on the ground and the map lands when it's drawn: a texture swapped in, nothing recompiles.)
  const applyWear = (w: Awaited<typeof wearP>): void => {
    if (bigGpu) w.tex.anisotropy = Math.min(16, renderer.capabilities.getMaxAnisotropy())
    world.ground.tTrack.value = w.tex
    world.ground.uTrackBox.value.copy(w.box)
  }
  const quick = await Promise.race([wearP, new Promise<null>((r) => setTimeout(() => r(null), 150))])
  if (quick) applyWear(quick)
  else void wearP.then(applyWear)
  // The lane field (Course.laneTexture, ~10 ms): after the boot, a texture swapped in — the ground's ruts along the line.
  setTimeout(() => { const lt = course.laneTexture(); if (lt) world.ground.tLane.value = lt }, 1200)
  bootMark('wear')
}
loadBar.style.width = '50%'
const fx = new Fx()
fx.cam = camera.position
// (HUNT's instant replay: every explosion logged as it goes off — a kill, a missile, your own end — and set off again.)
const fxExplosion = fx.explosion.bind(fx)
fx.explosion = (x: number, y: number, z: number, vx: number, vy: number, vz: number, s: number) => {
  if (mode === 'hunt' && !replayOn && rbufMode === 'hunt') rbuf.event(0, 'wx', [10, x, y, z, vx, vy, vz, s])
  fxExplosion(x, y, z, vx, vy, vz, s)
}
scene.add(fx.group)
const shock = new Shock()
scene.add(shock.group)
const bigWrecks = new BigWrecks(fx, DUST, BIOME === 'city' ? 0 : 1, BIOME === 'city' ? 0.35 : 1)
scene.add(bigWrecks.group)
if (BIOME === 'lava') bigWrecks.coreK = 1
// Living-world events (src/events.ts): in FREE ROAM, one at a time, by the wall clock.
const wevents = new WorldEvents(BIOME, fx, bigWrecks, DUST)
scene.add(wevents.group)
const wreckage = new Debris(env)
scene.add(wreckage.mesh)
wreckage.onSmoke = (x, y, z, vx, vz) => {
  // (Denser and bigger trails: the chunks flew clean — the art critic.)
  if (Math.random() > 0.6) return
  const e = resetE()
  e.x = x; e.y = y; e.z = z; e.vx = vx * 0.3; e.vy = 4; e.vz = vz * 0.3
  e.life = 1.6; e.size0 = 0.8; e.size1 = 7; e.r = 0.13; e.g = 0.12; e.b = 0.11; e.a = 0.4; e.r1 = 0.55; e.g1 = 0.53; e.b1 = 0.5; e.drag = 2
  fx.smoke.emit(e)
}
// The hull's own pieces, torn off in a crash (src/hullbreak.ts): smoking as they go.
const pieces = new HullPieces()
scene.add(pieces.group)
pieces.onSmoke = (x, y, z, vx, vz) => {
  if (Math.random() > 0.5) return
  const e = resetE()
  e.x = x; e.y = y; e.z = z; e.vx = vx * 0.2; e.vy = 5; e.vz = vz * 0.2
  e.life = 1.6; e.size0 = 1.2; e.size1 = 7; e.r = 0.05; e.g = 0.045; e.b = 0.04; e.a = 0.6; e.r1 = 2.4; e.g1 = 2.3; e.b1 = 2.2; e.drag = 2
  fx.smoke.emit(e)
}
/** A crash tears whole pieces off the hull: the side that hit (or the nose, head on) and more the harder it hit. */
function tearHull(p: Player, sev: number, nx: number, nz: number, destroyed: boolean): void {
  const craft = visuals.get(p)!.craft
  // The side that hit: toward the rock, −n; in the ship's frame +x is (cos h, −sin h).
  const h = p.heading, lx = -(nx * Math.cos(h) - nz * Math.sin(h)), headOn = Math.abs(lx) < 0.35
  const L = headOn ? Math.random() < 0.5 : lx < 0
  const tip = L ? PIECE.TIP_L : PIECE.TIP_R, wing = L ? PIECE.WING_L : PIECE.WING_R, other = L ? PIECE.TIP_R : PIECE.TIP_L
  const list = destroyed || sev >= 3.5 ? [PIECE.NOSE, wing, other, PIECE.TAIL] : sev >= 2 ? [PIECE.NOSE, wing, other] : sev >= 0.9 ? [PIECE.NOSE, tip] : [headOn ? PIECE.NOSE : tip]
  for (const m of list) pieces.tear(craft, m, p.crashVel, 12 + sev * 8)
}
/** A hard bounce of a wreck can take one more. */
function tearMore(p: Player): void {
  const craft = visuals.get(p)!.craft
  const order = [PIECE.TIP_L, PIECE.TIP_R, PIECE.TAIL, PIECE.NOSE, PIECE.ROOT_L, PIECE.ROOT_R].sort(() => Math.random() - 0.5)
  for (const m of order) if (pieces.tear(craft, m, p.crashVel, 14)) return
}

// ── what a crash leaves: fires that burn on, the blasts after the first, broken spires and their craters ──
// (Cheap by design: a fire is a few particles a frame from the pools already there; a crater is one decal of
//  20×20 cells laid on the ground — no new geometry in the terrain, nothing to compile mid-race.)
const fires: { x: number; y: number; z: number; t: number; life: number; k: number; fa: number; sa: number; pin?: boolean }[] = []
const blasts: { t: number; p: Player; k: number }[] = []
const brokenRocks: [{ i: number }, number][] = []
/** A fire on the ground at (x, y, z): low flames and a dark column of smoke, for `life` s, dying down. */
function addFire(x: number, y: number, z: number, life: number, k: number, pin = false): void {
  // (THUNDERHEAD: its fallen trees burn the whole race, two fires each — pinned: crash fires pushed them out.)
  // (EJECTA: a fire in every crater, lap 1's still burning in lap 2 — 24.)
  if (fires.length >= (STORM ? 18 : EJECTA ? 24 : 10)) { const j = fires.findIndex((f) => !f.pin); fires.splice(j < 0 ? 0 : j, 1) }
  fires.push({ x, y, z, t: 0, life, k, fa: 0, sa: 0, pin })
}
function updateFires(dt: number): void {
  for (let i = fires.length - 1; i >= 0; i--) {
    const f = fires[i]
    f.t += dt
    if (f.t > f.life) { fires.splice(i, 1); continue }
    // (EJECTA's crater fires big and seen to 7 km — at 2–5 m, culled at 4.5, lap 1's damage could not be read in lap 2:
    //  round 2. Their rate capped as for a k-2 fire: the size carries it.)
    if (camera.position.distanceToSquared(tmp.set(f.x, f.y, f.z)) > (EJECTA && f.pin ? 7000 * 7000 : 4500 * 4500)) continue
    const kr = Math.min(f.k, 2)
    const fade = 1 - f.t / f.life
    // Flames: small, dim and many, red-orange — never one white blob (the old wreck fire, at seven times full
    // red, bloomed the whole screen orange).
    f.fa += dt * 45 * kr * fade * fx.glow.density
    while (f.fa >= 1) {
      f.fa--
      const e = resetE()
      e.x = f.x + (Math.random() - 0.5) * 7 * f.k; e.y = f.y + Math.random() * 1.5; e.z = f.z + (Math.random() - 0.5) * 7 * f.k
      e.vx = (Math.random() - 0.5) * 3; e.vy = 5 + Math.random() * 7; e.vz = (Math.random() - 0.5) * 3
      e.life = 0.35 + Math.random() * 0.35; e.size0 = 1.4 * f.k; e.size1 = 3.2 * f.k
      e.r = 2.1; e.g = 0.55 + Math.random() * 0.45; e.b = 0.12; e.a = 0.85; e.r1 = 0.9; e.g1 = 0.12; e.b1 = 0.03; e.drag = 1.5; e.grav = -6
      fx.glow.emit(e)
    }
    // Smoke: thick and dark low down, greying as it rises and spreads (a column you see from kilometres off).
    f.sa += dt * 16 * kr * (0.35 + 0.65 * fade) * fx.smoke.density
    while (f.sa >= 1) {
      f.sa--
      const e = resetE()
      e.x = f.x + (Math.random() - 0.5) * 5 * f.k; e.y = f.y + 2 + Math.random() * 2; e.z = f.z + (Math.random() - 0.5) * 5 * f.k
      e.vx = 3 + (Math.random() - 0.5) * 4; e.vy = 9 + Math.random() * 7; e.vz = (Math.random() - 0.5) * 4
      e.life = 3 + Math.random() * 2; e.size0 = 3 * f.k; e.size1 = (16 + Math.random() * 10) * f.k
      e.r = 0.045; e.g = 0.04; e.b = 0.037; e.a = 0.7; e.r1 = 0.35; e.g1 = 0.33; e.b1 = 0.32; e.drag = 0.9; e.grav = -2
      fx.smoke.emit(e)
    }
  }
  for (let i = blasts.length - 1; i >= 0; i--) {
    const b = blasts[i]
    b.t -= dt
    if (b.t > 0) continue
    blasts.splice(i, 1)
    if (!b.p.crashing || camera.position.distanceTo(b.p.pos) > 3000) continue
    // A blast after the first: fuel catching, on the wreck where it is now, carried along with it.
    const cv = b.p.crashVel, mine = b.p === player
    // (Yours: smaller — the crash camera is close, and at full size each one whited out the screen.)
    fx.explosion(b.p.pos.x + (Math.random() - 0.5) * 3, b.p.pos.y + 1, b.p.pos.z + (Math.random() - 0.5) * 3, cv.x * 0.7, 6, cv.z * 0.7, b.k * (mine ? 0.28 : 1))
    sparks(b.p.pos.x, b.p.pos.y + 1, b.p.pos.z, cv, 18, 0.9)
    if (mine) { shake(0.35 * b.k); input.rumble(0.5, 0.4, 120) }
    sound.bounce(Math.min(1, 0.5 + b.k * 0.4), mine ? 0 : camera.position.distanceTo(b.p.pos))
  }
}
// Craters: the ground blown out where your crash broke a spire (or met the ground hard in FREE ROAM). A bowl
// with its rim thrown up, drawn as the ground itself (World.groundLook: its own rock in the steep walls, scree on
// the slopes), the ground cut away over it (CRATER_U) and the scatter cleared round it; soot over it, the floor
// glowing at first and cooling. Visual only, and only until your repair: it sinks back level as the ship
// rebuilds, and then nothing is left drawing. One at a time.
const CR_U = [0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.78, 0.86, 0.93, 1, 1.06, 1.13, 1.22, 1.33, 1.46, 1.6, 1.76, 2]
const CR_N = 56, CR_V = CR_U.length * CR_N
const craterGeo = new THREE.BufferGeometry()
{
  const idx: number[] = []
  craterGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(CR_V * 3), 3).setUsage(THREE.DynamicDrawUsage))
  craterGeo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(CR_V * 3), 3).setUsage(THREE.DynamicDrawUsage))
  craterGeo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(CR_V * 2), 2))
  for (let i = 0; i < CR_U.length - 1; i++) for (let j = 0; j < CR_N; j++) {
    const a = i * CR_N + j, b = i * CR_N + ((j + 1) % CR_N), c = (i + 1) * CR_N + j, d = (i + 1) * CR_N + ((j + 1) % CR_N)
    idx.push(a, b, c, b, d, c)
  }
  craterGeo.setIndex(idx)
}
const craterBowl = new THREE.Mesh(craterGeo, world.craterLook())
const craterMat = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
  uniforms: { uA: { value: 0 }, uHot: { value: 0 }, uT: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform float uA; uniform float uHot; uniform float uT;
    varying vec2 vUv;
    float cHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float cNoise(vec2 p) {
      vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), f.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), f.x), f.y);
    }
    void main() {
      // (|q| is 1 at the mesh's edge, twice the crater's radius out; its rim is at 0.5.)
      vec2 q = vUv * 2.0 - 1.0;
      float ang = atan(q.y, q.x), r = length(q) + 0.03 * sin(ang * 7.0 + 1.1) + 0.02 * sin(ang * 13.0 + 2.3);
      float bed = 1.0 - smoothstep(0.08, 0.4, r);                       // the floor: blackest
      float wall = 1.0 - smoothstep(0.36, 0.53, r);                     // soot up the walls, the rock through it
      float rays = pow(0.5 + 0.5 * sin(ang * 23.0 + 2.0 * sin(ang * 5.0)), 6.0) * smoothstep(0.5, 0.56, r) * (1.0 - smoothstep(0.62, 0.95, r));
      float ash = (1.0 - smoothstep(0.5, 0.9, r)) * 0.3;
      vec3 c = vec3(0.035, 0.028, 0.024);
      float a = max(max(bed * 0.82, wall * 0.45), max(rays * 0.45, ash));
      // Fresh, the floor still glows in molten patches, cooling to black (from the edges in).
      float mol = cNoise(q * 14.0 + vec2(uT * 0.3, 0.0)) * 0.65 + cNoise(q * 37.0 - vec2(0.0, uT * 0.5)) * 0.35;
      float glow = smoothstep(0.62, 0.9, mol + uHot * 0.35 - r * 2.2) * uHot * (1.0 - smoothstep(0.06, 0.22, r));
      c += vec3(1.5, 0.32, 0.05) * glow;
      a = max(a, glow);
      gl_FragColor = vec4(c, a * uA * (1.0 - smoothstep(0.92, 1.0, r)));
    }`,
})
const craterScorch = new THREE.Mesh(craterGeo, craterMat)
for (const m of [craterBowl, craterScorch]) { m.frustumCulled = false; m.visible = false; scene.add(m) }
craterScorch.renderOrder = 1
const crater = { on: false, x: 0, z: 0, R: 0, k: 0, grow: true, hot: 0, sink: 0, dirty: false, px: new Float32Array(CR_V), pz: new Float32Array(CR_V), gh: new Float32Array(CR_V), prof: new Float32Array(CR_V) }
/** Blow a crater of radius `R` (its rim) at (x, z): it opens over ~0.3 s, behind the blast. */
function addCrater(x: number, z: number, R: number): void {
  Object.assign(crater, { on: true, x, z, R, k: 0, grow: true, hot: 1, sink: 0, dirty: true })
  const ph = [0, 0, 0, 0].map(() => Math.random() * 6.283)
  const uv = craterGeo.attributes.uv as THREE.BufferAttribute
  // Depth 0.3 R below the ground, the rim 0.08 R above it, the thrown-out rock thinning to nothing at 2 R
  // (a little under the ground at its edge: the ground wins there, no seam).
  const Hr = 0.08 * R, T = 0.3 * R + Hr
  for (let i = 0; i < CR_U.length; i++) for (let j = 0; j < CR_N; j++) {
    const v = i * CR_N + j, th = (j / CR_N) * Math.PI * 2, u = CR_U[i]
    const m = 1 + 0.045 * Math.sin(3 * th + ph[0]) + 0.025 * Math.sin(7 * th + ph[1]), r = u * R * m
    const px = x + r * Math.cos(th), pz = z + r * Math.sin(th)
    crater.px[v] = px; crater.pz[v] = pz; crater.gh[v] = groundH(px, pz)
    const h = u <= 1 ? T * (u * u - 1) + Hr : (Hr * (1 / u ** 3 - 0.125)) / 0.875 - 0.45 * THREE.MathUtils.smoothstep(u, 1.7, 2)
    // Rubble: lumps in the floor, the walls and the rim, fewer out on the thrown-out rock.
    const rough = (Math.sin(th * 11 + ph[2] + u * 7) * 0.5 + Math.sin(th * 23 + u * 13 + ph[3]) * 0.3) * 0.035 * R * (1 - THREE.MathUtils.smoothstep(u, 1.25, 1.9))
    crater.prof[v] = h + (u > 0 ? rough : 0)
    uv.setXY(v, (px - x) / (4 * R) + 0.5, (pz - z) / (4 * R) + 0.5)
  }
  uv.needsUpdate = true
  CRATER_U.uCrater.value.set(x, z, R * 1.02, 0)
}
function craterOff(): void {
  crater.on = false
  craterBowl.visible = craterScorch.visible = false
  CRATER_U.uCrater.value.w = 0
}
/** The crater sinking back level (k 1 → 0): with your repair, or after FREE ROAM's respawn. */
function craterSink(k: number): void { if (crater.on) { crater.grow = false; crater.k = k; crater.dirty = true } }
function updateCrater(dt: number, t: number): void {
  if (!crater.on) return
  if (crater.grow && crater.k < 1) { crater.k = Math.min(1, crater.k + dt / 0.3); crater.dirty = true }
  if (crater.sink > 0) { crater.sink = Math.max(0, crater.sink - dt); craterSink(easeIO(crater.sink / 1.5)) }
  if (!crater.grow && crater.k <= 0.003) { craterOff(); return }
  crater.hot = Math.max(0, crater.hot - dt / 4)
  const k = crater.grow ? 1 - (1 - crater.k) ** 3 : crater.k
  if (crater.dirty) {
    crater.dirty = false
    const pa = craterGeo.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < CR_V; v++) pa.setXYZ(v, crater.px[v], crater.gh[v] + k * crater.prof[v], crater.pz[v])
    pa.needsUpdate = true
    craterGeo.computeVertexNormals()
  }
  craterMat.uniforms.uA.value = Math.min(1, k * 1.5)
  craterMat.uniforms.uHot.value = crater.hot * k
  craterMat.uniforms.uT.value = t
  const on = k > 0.01
  craterBowl.visible = craterScorch.visible = on
  CRATER_U.uCrater.value.w = on ? 1 : 0
}
function clearCrashMarks(): void {
  fires.length = 0; blasts.length = 0
  stopRepair()
  pieces.clear()
  craterOff()
  world.restoreFixed()
  for (const [rk, i] of brokenRocks) rk.i = i
  brokenRocks.length = 0
  sulphurSteam?.restore()
}
const ROCK_COL: Record<string, [number, number]> = { desert: [0xa25a36, 0x6e3a22], ice: [0xd2e4f2, 0x8fa9c0], lava: [0x3b302c, 0x1e1816], forest: [0x8a877f, 0x5d5a53], jungle: [0x8f8a7c, 0x5a5648] }
/** A course spire that a crash broke (World.breakFixed already took it out): off the course's own list too
 *  (the rivals stop steering round it, the minimap stops ringing it), then its pieces and a crater. */
/** Rock shards flung from a spire (its own colour: SULPHUR's crust, GIANTS' bark, the world's rock). */
function spireShatter(x: number, y: number, z: number, vx: number, vz: number, n: number, r: number): void {
  const [c1, c2] = SULPH ? [0xd8b22a, 0x8a5a1c] : GIANTS ? [0x6b3a22, 0x3a2014] : ROCK_COL[BIOME] ?? ROCK_COL.desert
  wreckage.burst(x, y, z, vx, 25, vz, n, 60 + r * 1.5, c1, c2)
}
/** A toppled spire's top come down at (x, y, z): it shatters there in a wall of dust. */
function spireLand(x: number, y: number, z: number, r: number, h: number): void {
  const g = groundH(x, z)
  spireShatter(x, Math.max(y, g + 4), z, 0, 0, 22, r)
  fx.dust(x, g, z, 0, 0, 90, 40 + r + h * 0.15, 90)
  fx.dust(x, g + 10, z, 0, 0, 50, 26 + r * 0.6, 40)
  shock.ground(x, z, 1.2, 0.5)
  if (camera.position.distanceTo(tmp.set(x, g, z)) < 4000) { sound.explosion(camera.position.distanceTo(tmp), 1.6); shake(Math.max(0, 0.6 - camera.position.distanceTo(tmp) / 2500)) }
}
function spireBroken(fi: number, p: Player): void {
  const it = world.fixedAt(fi)
  if (!it) return
  for (const rk of course.rocks) if (rk.i > -1e8 && Math.abs(rk.x - it.x) < 2 && Math.abs(rk.z - it.z) < 2) { brokenRocks.push([rk, rk.i]); rk.i = -1e9; sulphurSteam?.hide(course.rocks.indexOf(rk)) }
  const g = groundH(it.x, it.z)
  if (p === player) addCrater(it.x, it.z, THREE.MathUtils.clamp(it.r * 1.4 + p.crashSev * 2.5, 16, 34))
  addFire(it.x, g, it.z, 9, 1.2)
  if (camera.position.distanceTo(tmp.set(it.x, g, it.z)) > 4000) return
  // (SULPHUR SPRINGS' chimneys shatter as sulphur crust, GIANTS' trunks as bark — both had broken as black basalt or grey.)
  const cv = p.crashVel
  // Its foot shattered where it was hit; the rest tips over the way it was hit and comes down, shattering where it lands
  // (the fun slate's wish, 2026-12-20: it vanished in one burst).
  spireShatter(it.x, g + it.h * 0.15, it.z, cv.x * 0.4, cv.z * 0.4, 14, it.r)
  fx.dust(it.x, g, it.z, cv.x * 0.12, cv.z * 0.12, 70, 34 + it.r, 70)
  world.topple(fi, cv.x, cv.z, THREE.MathUtils.clamp(Math.hypot(cv.x, cv.z) / 8000, 0.06, 0.25), (lx, ly, lz) => spireLand(lx, ly, lz, it.r, it.h))
  // (A dust ring, faint: the crash's own hot ring is already here — a second, hot and 135 m wide, swept under the
  // chase camera as the wreck carried on through it and turned the screen gold, then white.)
  shock.ground(it.x, it.z, 1.1, 0.45)
  sound.explosion(camera.position.distanceTo(tmp), 1.8)
}

// ── the repair (races): first a look at the crash, then the ship puts itself back together ──
// For 2 s after a crash R does nothing — you see it. Then R (or, left alone, the repair by itself 5 s after the crash)
// is the repair: at the respawn point its pieces fly home and the hull closes over 1.6 s, eased in and out; then it is
// yours. (The user, 2026-12-14: "2 second crash time and 1 second repair time with auto repair triggering after 5
// seconds", then "repair can be a bit longer too"; it was 1.5 s, 1.5 s and ~3 s.) Whatever you are holding by then (W, Shift, a steer) acts at once — the keys are read
// live, nothing has to be pressed again. (R used to put you back instantly, mid-crash.)
const REPAIR_LOOK = 2, REPAIR_BUILD = 1.6, HOME_N = 26
/** Left alone, the repair comes by itself this long after the crash as you see it (real seconds). It counts in simulation
 *  time (a replay repeats it), so each crash takes off what its own slow motion and hit-stop stretched — autoAfter. */
const REPAIR_AUTO = 5
/** The simulation time of REPAIR_AUTO real seconds after a crash whose slow motion lasts `slow` s and hit-stop `stop` s
 *  (the frame loop: 0.06× through the hit-stop, 0.22× through the slow motion, easing to 1× over its last 0.6 s). */
function autoAfter(slow: number, stop: number): number {
  // (The hit-stop runs first, then the slow motion counts down: real stop + slow, simulated this.)
  const sim = stop * 0.06 + 0.22 * Math.max(0, slow - 0.6) + Math.min(slow, 0.6) * (0.22 + 1) / 2
  return Math.max(1, REPAIR_AUTO - (stop + slow - sim))
}
/** This repair's reassembly and when it starts by itself: RE-ENTRY's burn-up 1.5 s + 3.5 s, the pieces flying home the
 *  whole way and you away the moment they land — 5 s, not 3 (burning up and repairing beat braking for the heat by 6 s:
 *  the user, 2026-12-11, "respawn takes 5 seconds… animation supports so that user isn't repaired sitting waiting"). */
let repairBuild = REPAIR_BUILD, repairAuto = REPAIR_AUTO
// (Two clocks. The look before R works, and its hint, are real time: the crash's slow-mo must not stretch them.
// Everything that moves the race — R taken, the repair by itself, the reassembly hold — is the simulation's, step
// by step, with R a recorded input: a run with a crash replays exactly, and the sim-speed tests finish.)
/** Real time: R is ignored until this runs out. */
let repairLock = 0
/** R pressed after the look: taken (and recorded) by the next simulation step. */
let repairReq = false
/** Simulation time: since the crash, since the wreck came to rest, into the reassembly (−1: none). */
let repairSince = 0, reassembleT = -1
let repairDmg = 0, repairHinted = false
const easeIO = (t: number): number => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
// The pieces flying home: the debris' own plates and material (the same shader program — nothing to compile).
const homeMesh = new THREE.InstancedMesh(wreckage.mesh.geometry, wreckage.mesh.material, HOME_N)
homeMesh.frustumCulled = false
homeMesh.count = 0
homeMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
for (let i = 0; i < HOME_N; i++) homeMesh.setColorAt(i, new THREE.Color(0xffffff))
scene.add(homeMesh)
const homeFrom = Array.from({ length: HOME_N }, () => new THREE.Vector3()), homeTo = Array.from({ length: HOME_N }, () => new THREE.Vector3())
const homeSpin = Array.from({ length: HOME_N }, () => new THREE.Vector3()), homeDelay = new Float32Array(HOME_N), homeSize = new Float32Array(HOME_N)
const _hm = new THREE.Matrix4(), _hq = new THREE.Quaternion(), _he = new THREE.Euler(), _hs = new THREE.Vector3(), _hp = new THREE.Vector3(), _hc = new THREE.Color()
const _rq = new THREE.Quaternion(), _rp = new THREE.Vector3()
const _lp = new THREE.Vector3(), _lq = new THREE.Quaternion(), _lb = new THREE.Quaternion()
function startRepair(): void {
  bigWrecks.calm()
  bigWreckCam.stop()
  const me = race.racers[0]
  const mv = visuals.get(player)!, mc = mv.craft
  // The ship flies from the wreck as it was last drawn to the line.
  mv.rep = { t: 0, dur: repairBuild, pos: mc.root.position.clone(), rootQ: mc.root.quaternion.clone(), bodyQ: mc.body.quaternion.clone() }
  const repFromPos = mv.rep.pos
  camBlendStart()
  repairDmg = Math.min(0.95, 0.4 + player.crashSev * 0.12 + (player.dead || player.hull <= 0 ? 0.15 : 0))
  // Repaired mid-tumble: the fire stays where the wreck was, not in front of the rebuilt ship.
  if (player.crashing) addFire(player.pos.x, groundH(player.pos.x, player.pos.z), player.pos.z, 7, 0.9)
  race.repair(me)
  race.holdMe = true
  reassembleT = 0; repairReq = false
  pieces.beginHome(mc)
  // (What the crash left goes with it: its fires die down as the ship rebuilds, the crater sinks — updateRepair.)
  for (const f of fires) f.life = Math.min(f.life, f.t + 1.5)
  const paint = PAINTS[0]
  for (let i = 0; i < HOME_N; i++) {
    // The small plates: up off the ground round the wreck, 6–22 m out, home to a place on the hull (its own frame)
    // as the ship flies — the big pieces come back the same way (src/hullbreak.ts).
    const a = Math.random() * Math.PI * 2, d = 6 + Math.random() * 16
    homeFrom[i].set(repFromPos.x + Math.sin(a) * d, repFromPos.y + 1 + Math.random() * 8, repFromPos.z + Math.cos(a) * d)
    homeTo[i].set((Math.random() - 0.5) * 3.2, 0.6 + (Math.random() - 0.3) * 0.8, (Math.random() - 0.5) * 4.4)
    homeSpin[i].set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14)
    homeDelay[i] = (i / HOME_N) * 0.35
    homeSize[i] = 0.35 + Math.random() * 0.45
    homeMesh.setColorAt(i, _hc.set(i % 3 === 0 ? paint.trim : paint.body))
  }
  if (homeMesh.instanceColor) homeMesh.instanceColor.needsUpdate = true
  homeMesh.count = HOME_N
  const v = visuals.get(player)!
  v.lastDust.copy(player.pos)
  v.wasCrashing = false
  for (const t of v.trail) t.reset()
  cam.snap(player.heading)
  if (race.isAir) fcam.snap()
}
function stopRepair(): void {
  if (reassembleT >= 0) craterOff()
  reassembleT = -1; homeMesh.count = 0; race.holdMe = false; repairLock = 0; repairReq = false; repairSince = 0
  // (Whole again, whatever is still out — a piece that never made it home pops back rather than staying gone.)
  const mv = visuals.get(player), mc = mv?.craft
  if (mc) { pieces.clear(mc); mc.setGone(0); mv!.rep = undefined }
}
/** The repair in the simulation (60 Hz; a replay repeats it): R (`r`, a recorded input), or by itself ~3 s after the
 *  crash (REPAIR_AUTO, 5 s as you see it — mid-tumble if it is still rolling); then the 1.6 s reassembly, your ship held, and the
 *  controls back — whatever you are already holding applies on that step. */
function repairStep(r: boolean): void {
  // (Caught by the snow or the train mid-crash: out of the race, no repair — it respawned the hidden craft 2.5 km ahead of the
  //  front, the card's camera on empty track and 'TOOK YOU X KM DOWN' read from there: the code critic.)
  if (race.racers[0].buried !== undefined) return
  if (reassembleT >= 0) {
    reassembleT += STEP
    if (reassembleT >= repairBuild) { stopRepair(); sound.boostKick() }
    return
  }
  if (!player.crashing && !race.racers[0].waitRepair) return
  repairSince += STEP
  if (r || repairSince >= repairAuto) startRepair()
}
/** The repair as seen, every frame: the look before R works (real time), its hint, the pieces flying home
 *  (between simulation steps, by `alpha`). */
function updateRepair(dt: number, alpha: number): void {
  if (mode !== 'race') { if (reassembleT >= 0 || race.holdMe) stopRepair(); return }
  if (race.racers[0].buried !== undefined) return
  if (reassembleT < 0) {
    if (!player.crashing && !race.racers[0].waitRepair) return
    repairLock = Math.max(0, repairLock - dt)
    if (repairLock <= 0 && !repairHinted) { repairHinted = true; flash(`${input.usingPad ? 'Y' : 'R'} · REPAIR`) }
    return
  }
  const t = Math.min(1, (reassembleT + alpha * STEP) / repairBuild)
  const mc = visuals.get(player)!.craft
  craterSink(1 - easeIO(t))
  for (let i = 0; i < HOME_N; i++) {
    const u = THREE.MathUtils.clamp((t - homeDelay[i]) / (1 - homeDelay[i]), 0, 1), e = easeIO(u)
    _hp.lerpVectors(homeFrom[i], _hs.copy(homeTo[i]).applyMatrix4(mc.body.matrixWorld), e)
    _hp.y += Math.sin(Math.PI * e) * 5
    _hq.setFromEuler(_he.set(homeSpin[i].x * (1 - e), homeSpin[i].y * (1 - e), homeSpin[i].z * (1 - e)))
    const k = homeSize[i] * (1 - 0.85 * THREE.MathUtils.smoothstep(e, 0.8, 1))
    homeMesh.setMatrixAt(i, _hm.compose(_hp, _hq, _hs.set(k, k, k)))
  }
  homeMesh.instanceMatrix.needsUpdate = true
}
bootMark('fx')
const sound = new Sound()
// (Short of memory: one decoded music track at a time — each is ~40 MB of samples.)
if (LITE_MEM) sound.musicKeep = 1
// THUNDERHEAD's lightning (src/storm.ts): its thunder from the strike, late by the distance.
const storm = STORM ? new Storm(scene, courseDef.seed, world.hemi) : null
if (storm) storm.onStrike = (d, pan, close, big) => sound.thunder(d, pan, close, big)
// (FLASH FLOOD's too: the rains breaking — thin at first, a downpour by the end.)
const rain = STORM || FLOOD ? new Rain(scene, 1400) : null
// (Its own layer, drawn by the camera but not FLASH FLOOD's water mirror: the near streaks mirrored were radial grey lines
// across the water.)
if (rain) { rain.mesh.layers.set(7); camera.layers.enable(7) }
// THUNDERHEAD: (the trees' view is built at boot, above); per frame, what the storm and the trees are told — reused.
const STORM_NONE = new Float64Array(6).fill(-1), stormLanded: boolean[] = []
const stormSee = { clock: 0, cam: camera.position, px: 0, pz: 0, tx: 0, tz: 1 }
const camPrev = new THREE.Vector3(), camVel = new THREE.Vector3()
// Under an event's thunderstorm in the other worlds: the same rain at the lens (drawn only under it; streaks grow in
// as you fly in and thin out as the storm passes).
const evRain = rain ? null : new Rain(scene, 1000)
// (Short streaks, as FLASH FLOOD's: stretched long by your speed they fanned out from the screen's middle — "warp-speed
//  lines", the critics; the event's own falling lines carry the rain now.)
if (evRain) { evRain.mesh.layers.set(7); camera.layers.enable(7); evRain.mesh.visible = false; evRain.setLen(2.5, 0.012); evRain.setBeam(0) }
const evRainFlash = evRain?.ownFlash()
sound.prepare() // (its generated buffers built in a worker now, not when it starts: src/audiogen.ts)
bootMark('sound')
const input = new Input()
const player = new Player()
const cam = new ChaseCam(camera)

// ───────────────────────── game state ─────────────────────────
type Mode = 'title' | 'race' | 'hunt' | 'free'
let mode: Mode = 'title'
let overlay = false
let paused = false
let runTime = 0
let score = 0
let damageFlash = 0
let impactPulse = 0
let white = 0
let coneA = 0
let slowmoT = 0
/** The photo finish (the user, 2026-12-11: "a very very cinematic finish cam, slow mo, when I am finishing and someone is
 *  within 100 or 50 ms"): once a race, your crossing near with another's within PHOTO_W of it — a rival's, or your best
 *  run's ghost — the race slows right down (the sim's own step, as every slow motion: nothing it decides changes), a
 *  tracking shot beside the pair, the cut to a long lens on the line across the track, and the gap. */
const PHOTO_W = 0.1
const photo = {
  on: false, done: false, tReal: 0, who: null as Racer | null, ghost: false, myX: 0, myX0: 0, itsX: 0, outT: -1, fov0: 0, asp0: 0, gap: false,
  /** 1 head-on, 2 on the line (or, a pair within ~10 m across, overhead: 3). */
  shot: 0,
  /** Noses, m along the run from the line (negative before it): the one ahead, the one behind; the one that matters now's |distance|. */
  sLead: -1e9, sTrail: -1e9, dm: 1e9, sA: -1e9,
  /** The freezes: the leader's nose on the line, then (overhead) the other's (s of real time held; -1 not yet). */
  f1: -1, f2: -1,
  /** Tails, as noses: the leader's, the other's. */
  tLead: -1e9, tTrail: -1e9,
  /** The print (shot 2): the column of pixels on the line, every frame drawn, with its moment; where on screen it is;
   *  each craft's row there; then the print shown (s held) and the dip to black (s). */
  scan: [] as { t: number; px: Uint8Array }[], scanX: -1, scanning: false, rowA: -1, rowB: -1, pr: -1, dip: -1, wantStill: false,
  /** Shot 1: split (each half its own craft), you on the left, its cameras' places; shot 2: its camera's place. */
  split: -1, meLeft: true, c1: [0, 0, 0, 0] as number[], h1: [-1e9, -1e9], b1: [0, 0, 0, 1] as [number, number, number, number], lc: 0, mid: 0, side: 1, c2: [0, 0, 0, 0, 0, 0, 0, 0.5, 1] as number[], c3: [0, 0, 0, 0, 0, 0, 0, 0.5, 2] as number[], stack: false, nearIsA: true, baseY: 0, D: 110,
  /** The sun's shadow, held still for each shot: its centre and the way it reaches. */
  shC: new THREE.Vector3(), shF: new THREE.Vector3(0, 0, 1),
}
const _phA = new THREE.Vector3(), _phB = new THREE.Vector3(), _phM = new THREE.Vector3(), _phV = new THREE.Vector3(), _phW = new THREE.Vector3()
/** The photo finish's second camera (shot 1's split screen, its right half; shot 2's upper strip). */
const photoCam2 = new THREE.PerspectiveCamera()
/** Stacked strips: each craft on a layer of its own, each strip's camera seeing only its own — from the line, a strip
 *  looking past its craft saw the other beyond it (and the print printed it under the wrong name: the critic). */
const PH_LAYER_A = 24, PH_LAYER_B = 25, PH_LAYER_X = 26
let phSaved: { o: THREE.Object3D; m: number }[] = [], phCamMask = -1
function photoLayers(on: boolean): void {
  for (const { o, m } of phSaved) o.layers.mask = m
  phSaved = []
  if (phCamMask >= 0) { camera.layers.mask = phCamMask; phCamMask = -1 }
  if (!on) return
  const vA = visuals.get(race.racers[0].p)!.craft.root, vB = (photo.ghost ? visuals.get(ghostP)! : visuals.get(photo.who!.p)!).craft.root
  for (const [root, L] of [[vA, PH_LAYER_A], [vB, PH_LAYER_B]] as const) root.traverse((o) => { phSaved.push({ o, m: o.layers.mask }); if (o.layers.isEnabled(0)) { o.layers.disable(0); o.layers.enable(L) } })
  // (The rest of the field in neither: a third craft crossing under the pair's names — the critic, SKYWAY.)
  for (const [p, v] of visuals) {
    const root = v.craft.root
    if (root === vA || root === vB) continue
    root.traverse((o) => { phSaved.push({ o, m: o.layers.mask }); if (o.layers.isEnabled(0)) { o.layers.disable(0); o.layers.enable(PH_LAYER_X) } })
    void p
  }
  phCamMask = camera.layers.mask
  const near = photo.nearIsA ? PH_LAYER_A : PH_LAYER_B, far = photo.nearIsA ? PH_LAYER_B : PH_LAYER_A
  camera.layers.enable(near)
  photoCam2.layers.mask = phCamMask; photoCam2.layers.enable(far)
}
function photoEnd(): void {
  if (!photo.on) return
  photo.on = false; photo.done = true
  // (The slow-mo's muffle off with it: RACE AGAIN mid-finish left the low-pass on all the next race — the user.)
  sound.slowmo(0)
  // (The dip to black stays on as the whole fades: taken off with it, the titles ghosted over the chase camera.)
  document.body.classList.remove('photo'); $('#photo').classList.remove('cut', 'vcut', 'snap', 'split', 'stack', 'print', 'dev', 'shade', 'flip', 'still'); $('#photo .g').classList.remove('on')
  post.splitDir = 'h'
  photo.scan = []; photo.scanning = false
  post.split = null; NEAR_FADE.value = 0; course.gatesBare(0); trails.cut.value.set(1e9, 2e9)
  photoLayers(false); PHOTO_CLEAR.r.set(0, 0, 0, 0)
  trails.group.visible = true
  if (rain) camera.layers.enable(7)
  world.city?.bare(false)
  camera.clearViewOffset()
  // (The window's aspect now: resized during it, the view stayed squeezed to the old one through the card and the next race.)
  if (photo.fov0) { camera.fov = photo.fov0; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix() }
  camera.up.set(0, 1, 0)
}
let hitstop = 0
let autopilot = params.has('auto')
/** Tools: scripted controls override the keyboard. */
let forced: import('./player').Controls | null = null
/** Tests: the autopilot flying you with the throttle and burner held all race, as a player holding Shift + W does. */
let autoBurn = false
/** No hands on the controls (a wreck tumbling on its own). */
const NO_CONTROL: import('./player').Controls = { steer: 0, strafe: 0, boost: false, burner: false, brake: false }
let wrongT = 0
let offT = 0
let heatAhead = false
/** RE-ENTRY: the heat you would peak at coasting on for 8 s (race.heatPeak) — the gauge's white tick. */
let heatPk = 0
let wetOn = false, wetInT = 0, wetOutT = 0
let fovMax = CFG.camera.fovMax
let lcFovK = 0
/** After the finish: autopilot + cinematic camera, until Esc hands control back. */
let spectate = false
/** A party race, you finished: the friend the finish camera watches (TAB the next), and the line that says so. */
let watchIdx = 0, watchShown = '', watchTick = 0
let watchCamFor: Racer | null = null
/** Watching: the finish shots (true) or the chase camera (false); null = the default (shots after your own finish, the
 *  chase camera from outside the race). C / pad Y switches. */
let watchCine: boolean | null = null
let watchEl: HTMLElement | null = null
/** Graphics settings (the Esc panel). */
// (Declared up here: restoring saved settings at boot runs their handlers before the HUNT code below.)
let invertPitch = false
/** The cinematic moments' look and bars, eased (0 … 1): the post's uCine / uBars. */
let cineK = 0, barsK = 0
const _raysV = new THREE.Vector3()
/** Tests: ?fogb=0 turns the fog banks off (A/B). */
let fogUniT = 0, fogbForce: number | null = null, raysForce: number | null = null, slabForce: number | null = null
const FOGB_OFF = params.get('fogb') === '0' // (?fogb=0: off, for A/Bs)
/** Tests: ?rays=K scales the light shafts (tuning). */
const RAYS_MUL = params.has('rays') ? +(params.get('rays') ?? 1) : 1.4 // (?rays=0 off for A/Bs; ?rays=K tuning)
/** G-VISION (trial): its eased strength and the heading a frame ago (for the turn's g). */
let gvK = 0, gvBeat = 0, gvA = 0, gvAAdapt = 0, gvSAdapt = 0
const gvV = new THREE.Vector3()
const settings = { ghost: true, line: false, lineAhead: true, shadows: !params.has('noshadow'), fps: 'auto' as 'auto' | '60' | '120' | 'max', map: true, scale: 1, dist: 20, part: 1, bloom: true, blur: 1, sharp: 0.4, grain: true, gvision: !params.has('gv') || params.get('gv') !== '0', cinematic: true, cloud: true, calm: false, fhud: true }
/** The flight HUD (pitch ladder, bank, altitude): made the first time a flight mode draws it (src/flighthud.ts). */
let fhud: FlightHud | null = null
let crashBreak = 0
const rivalVoices: import('./audio').RivalVoice[] = []
/** The voices' objects, refilled each frame (an object per rival or pilot per frame was garbage). */
const rvPool: import('./audio').RivalVoice[] = []
function pushVoice(dist: number, closing: number, pan: number, mach: number): void {
  const i = rivalVoices.length, v = rvPool[i] ?? (rvPool[i] = { dist: 0, closing: 0, pan: 0, mach: 0 })
  v.dist = dist; v.closing = closing; v.pan = pan; v.mach = mach; rivalVoices.push(v)
}
const camRight = new THREE.Vector3()
const passSide = new Map<object, number>()
let whooshCool = 0
// Near misses: skimming solid rock at speed pays a small kick (chains within 4 s).
let closeCool = 0, closeChain = 0, closeChainT = 0
function closeCall(gap: number, lat: number): void {
  if (gap > 11 || gap < -2 || closeCool > 0 || player.mach < 2.5 || player.crashing || mode !== 'race' || race.state !== 'racing') return
  closeCool = 0.8
  closeChain = closeChainT > 0 ? closeChain + 1 : 1
  closeChainT = 4
  pop(closeChain > 1 ? `CLOSE CALL ×${closeChain}` : 'CLOSE CALL')
  sound.whoosh(1, lat > 0 ? 0.9 : -0.9)
  cam.punch += 3 + Math.min(3, closeChain)
  shake(0.18)
  // (A real reward, small: ~1.5% speed, more for a chain — threading the rocks is the fast line.)
  player.vel.multiplyScalar(1 + Math.min(0.03, 0.012 + 0.004 * closeChain))
}

// (Flying, it shakes the flight camera: the ground camera's trauma only played out at the next landing.)
const shake = (t: number) => { if (flyingCam()) airShake = Math.min(1, airShake + t); else cam.trauma = Math.min(1, cam.trauma + t) }
let airShake = 0
const flyingCam = () => (mode === 'free' && freeAir) || mode === 'hunt' || IN_SYSTEM || (mode === 'race' && race.isAir)
const huntObs: import('./world').Obstacle[] = []

bootMark('pre-race')
const race = new Race(course, player, quietWhileBaking({
  /** An ORBIT race: burnt up in the air, or into the debris — a fireball where it went, its hull torn open;
   *  the wreck carries on along its path (race.ts), yours waiting for its repair. */
  wrecked(r, kind) {
    const mine = r.p === player, near = mine || camera.position.distanceToSquared(r.p.pos) < 60000 * 60000
    if (near) {
      fx.explosion(r.p.pos.x, r.p.pos.y, r.p.pos.z, r.p.vel.x * 0.5, r.p.vel.y * 0.5, r.p.vel.z * 0.5, mine ? 1.6 : 1.1)
      // (And a big wreck's fireball and bubble — up there, no column; burnt up in the air, a smaller one.)
      { const vac = r.p.pos.y - groundH(r.p.pos.x, r.p.pos.z) > 40000
        bigWrecks.add(r.p.pos.x, r.p.pos.y, r.p.pos.z, kind === 'heat' ? 0.4 : 0.7, r.p.vel.x, r.p.vel.z, tmp3.copy(r.p.vel).multiplyScalar(vac ? 1 : 0.7), vac) }
      const craft = visuals.get(r.p)!.craft
      for (const m of [PIECE.NOSE, PIECE.TIP_L, PIECE.TIP_R, PIECE.TAIL]) pieces.tear(craft, m, r.p.vel, 40)
      sound.wreck(1.2, mine ? 0 : camera.position.distanceTo(r.p.pos))
    }
    if (!mine) return
    repairLock = REPAIR_LOOK; repairReq = false; repairSince = 0; repairHinted = false
    // (RE-ENTRY's burn-up keeps its 1.5 s + 3.5 s — the user's 5 s, 2026-12-11.)
    hitstop = 0.09; slowmoT = 1.1; sound.slowmo(1)
    repairBuild = kind === 'heat' ? 3.5 : REPAIR_BUILD; repairAuto = kind === 'heat' ? 1.5 : autoAfter(slowmoT, hitstop)
    flash(kind === 'heat' ? 'BURNT UP' : 'WRECKED')
    shake(1); damageFlash = 1; impactPulse = 1
    input.rumble(1, 1, 500)
  },
  /** An ORBIT race: through a curtain's fold — thrown on. */
  fold(r) {
    if (r.p !== player) return
    pop('AURORA  ·  +MACH 4', 'posmsg')
    sound.boostKick()
    cam.punch += 4
    // (The view kicks wider: the boost felt, not only read.)
    flightPunch += 7
    shake(0.2)
    impactPulse = Math.max(impactPulse, 0.5)
  },
  gate(r, lapDone, missed) {
    if (r.p !== player) return
    // (An ORBIT race: the ring flown through throws out its flash.)
    if (race.isAir && !missed) { airTrack?.flash(r.passed - 1); flightPunch += 3 }
    if (missed) { /* the speed cut and its effects: missedGate() */ }
    sound.gate(lapDone || r.passed === race.K - 1)
    // (Not the finish: it read "GATE 22/21".)
    if (r.passed > 1 && r.passed - 1 <= race.K - 2) pop(`GATE ${r.passed - 1}/${race.K - 2}  ·  ${fmtLap(race.clock + r.penalty)}`, '', 'gate')
    if (r.passed === race.K - 1) flash('FINAL GATE')
  },
  avalanche() {
    // (LAST TRAIN: its horn as it comes up the line at GO.)
    if (course.def.chase) { flash('LAST TRAIN!'); sound.horn(0.8) } else flash('AVALANCHE!')
    shake(0.6)
    sound.boostKick()
  },
  lunge() { if (course.def.chase) sound.horn(1) },
  // EJECTA: a bomb thrown — a dull boom from the summit; and one landing — the blast, the shake by how near, a fire
  // that burns on where it struck (the wreck of whoever it hit is the race's: race.ts).
  bombThrown(k) {
    const v = camera.position, dx = EJ_VENT.x - v.x, dz = EJ_VENT.z - v.z
    sound.thunder(Math.hypot(dx, dz), THREE.MathUtils.clamp((dx * camRight.x + dz * camRight.z) / Math.max(1, Math.hypot(dx, dz)), -1, 1), false, false)
    // The call, once a salvo: INCOMING, and if one will land on your line, which way is clear (round 1's #13, still
    // open in round 2 — the beacons alone, at 5 px, were lost among the lava's orange).
    const me = race.racers[0], B = race.bombs[k]
    // (A clock gone back: a new race or a restore — every salvo callable again.)
    if (race.clock < bombCallT) { bombCallSalvo = -1; bombCalledOnce = false }
    bombCallT = race.clock
    if (k === undefined || !B || mode !== 'race' || me.finished || me.ai || B.salvo === bombCallSalvo) return
    bombCallSalvo = B.salvo
    const [tx, tz] = course.tangent(me.idx), pl = (player.pos.x - course.px[me.idx]) * tz - (player.pos.z - course.pz[me.idx]) * tx
    const salvo = race.bombs.filter((b) => b.salvo === B.salvo)
    const room = (l: number) => Math.min(...salvo.map((b) => Math.abs(b.lat - l)))
    // (Lateral + is the line's left.)
    // (Only when one will land on your line — and WATCH THE BEACONS once, on the race's first salvo: called on every salvo
    //  it blinked through 32% of the race: the art critic, round 3.)
    if (room(pl) < HIT_R + 60) warn('INCOMING', room(pl + 200) > room(pl - 200) ? 'ON YOUR LINE · GO LEFT' : 'ON YOUR LINE · GO RIGHT', 1.2, true)
    else if (!bombCalledOnce) warn('INCOMING', 'WATCH THE BEACONS', 1.2, true)
    bombCalledOnce = true
  },
  bombLand(k) {
    const B = race.bombs[k], gy = groundH(B.x, B.z), d = Math.hypot(B.x - camera.position.x, B.z - camera.position.z)
    sound.explosion(d, 1.6, THREE.MathUtils.clamp(((B.x - camera.position.x) * camRight.x + (B.z - camera.position.z) * camRight.z) / Math.max(1, d), -1, 1))
    if (d < 6000) shake(0.6 * (1 - d / 6000) * (settings.calm ? 0.5 : 1))
    addFire(B.x, gy, B.z, 120, 3.5, true)
    // The strike: a flash (an instant, not a sun), a fireball that turns to smoke within the second, molten rock thrown
    // out in streaks, a dome of ash; the ejecta curtain and the dust wall racing out are eruption.ts's. (Seven round glows
    // 220–400 m blooming into one disc cut flat by the ground read as a second sunset — the art critic.) Each sprite's
    // centre at least half its size off the ground: the ground sliced the big ones into flat-bottomed loaves.
    const calm = settings.calm ? 0.4 : 1
    {
      const e = resetE()
      e.x = B.x; e.y = gy + 150; e.z = B.z; e.life = 0.15; e.size0 = 300; e.size1 = 260
      e.r = 7 * calm; e.g = 4.2 * calm; e.b = 2 * calm; e.a = 1
      fx.glow.emit(e)
    }
    for (let q = 0; q < 6; q++) {
      const e = resetE(), sz = 140 + Math.random() * 60
      e.x = B.x + (Math.random() - 0.5) * 90; e.y = gy + sz * 0.5 + Math.random() * 60; e.z = B.z + (Math.random() - 0.5) * 90
      e.vy = 60 + Math.random() * 60; e.life = 0.3 + Math.random() * 0.2; e.size0 = sz; e.size1 = sz * 1.3
      e.r = 3.2 * calm; e.g = 0.9 * calm; e.b = 0.18 * calm; e.a = 1
      fx.glow.emit(e)
    }
    for (let q = 0; q < Math.round(40 * fx.glow.density); q++) {
      const e = resetE(), a = Math.random() * 6.283, sp = 120 + Math.random() * 320
      e.x = B.x; e.y = gy + 10; e.z = B.z
      e.vx = Math.cos(a) * sp; e.vy = 120 + Math.random() * 300; e.vz = Math.sin(a) * sp
      e.life = 1 + Math.random() * 1.4; e.size0 = 48 + Math.random() * 48; e.size1 = 16
      e.r = 5; e.g = 1.6; e.b = 0.35; e.a = 1; e.drag = 0.4; e.grav = 140; e.streak = 1
      fx.glow.emit(e)
    }
    for (let q = 0; q < Math.round(16 * fx.smoke.density); q++) {
      const e = resetE(), sz = 90 + Math.random() * 60
      e.x = B.x + (Math.random() - 0.5) * 140; e.y = gy + sz * 0.5 + Math.random() * 120; e.z = B.z + (Math.random() - 0.5) * 140
      e.vx = (Math.random() - 0.5) * 60; e.vy = 60 + Math.random() * 100; e.vz = (Math.random() - 0.5) * 60
      e.life = 4 + Math.random() * 3; e.size0 = sz; e.size1 = 330 + Math.random() * 160
      e.r = 0.17; e.g = 0.11; e.b = 0.08; e.a = 0.8; e.drag = 0.9; e.grav = -6
      fx.smoke.emit(e)
    }
  },
  // THUNDERHEAD: lightning takes a storm tree — the bolt to its crown, the flash and the crack (it falls: race.ts).
  stormStrike(k) {
    const T = race.stormTrees[k]
    storm?.strikeAt(T.x, groundH(T.x, T.z) + T.h * 0.97, T.z, race.clock, k)
    // Told which side it's coming down (course right: its foot at −side·lat).
    if (!race.racers[0].finished) pop(`TREE DOWN · ${T.side < 0 ? 'RIGHT' : 'LEFT'}`, 'bad')
  },
  buried(r) {
    if (r.p === player) {
      flash(caughtWord())
      buriedT = 1; caughtT = 0; deathCam.set = false
      shake(1)
      spectate = true
      sound.explosion(0, 2)
      resultsSoon()
    } else pop(`${r.name} ${caughtWord()}`)
  },
  finish(r) {
    if (r.p === player) {
      // (By who crossed before you — the step's places rank by distance to the gate's middle, and crossing a wide
      //  finish near its edge read P2 here, 1ST on the results.)
      spectate = true
      // (After the whole step: a rival crossing in the same 1/60 s, stepped after you, may have crossed first — ties
      //  at the millisecond shared.)
      queueMicrotask(() => {
        const pl = placeOf(r)
        flash(tiedOf(r) ? `P${pl} · TIE` : `P${pl} · FINISHED`)
        sound.fanfare(pl <= 3)
      })
      slowmoT = 1.2
      sound.slowmo(1)
      resultsSoon()
      // (Online: the run posted with its tape — complete now: nothing is recorded past the line.)
      // (Its gate splits too, the finish's taken now: recGates runs after the step this event fires in.)
      if (OUI && !runIsReplay && !net) { recGates(); OUI.raceFinished(runId, r.finishTime, Float32Array.from(inputRec), { course: course.def.id, sub: subMode, rivals: String(race.aiBoost), assist: player.assist, engine: ENGINE, countdown: gridRec > 30, grid: race.gridLen, time: +r.finishTime.toFixed(3), md: medalOf(course.def, r.finishTime, race.aiBoost) }, splitsOf(gateRec, r.finishTime)) }
    } else queueMicrotask(() => pop(`${r.name} FINISHED P${placeOf(r)}${tiedOf(r) ? ' · TIE' : ''}`))
  },
  pad(r) {
    if (r.p !== player) return
    sound.pad()
    cam.punch += 6
    shake(0.25)
    input.rumble(0.4, 0.8, 200)
  },
  bumped(a, b, sev, x, y, z) {
    const mine = a.p === player || b.p === player
    sparks(x, y, z, a.p.vel, Math.round(14 + sev * 30), mine ? 1 : 0.6)
    if (mine) {
      // (By how hard: a nudge at a crawl, a clang at speed — fixed floors made every rub a hit.)
      const amp = THREE.MathUtils.smoothstep(sev, 0.02, 0.4)
      sound.clang(Math.min(1, sev))
      shake((0.25 + sev * 0.5) * amp)
      if (amp > 0.5) hitstop = Math.max(hitstop, 0.03)
      impactPulse = Math.max(impactPulse, 0.5 * amp)
      input.rumble(0.7 * amp, 1, 220)
      const o = a.p === player ? b.p : a.p
      cam.impulse(Math.sign(player.pos.x - o.pos.x) * 0.5, 0.2, Math.sign(player.pos.z - o.pos.z) * 0.5, (0.6 + sev) * amp)
    } else if (camera.position.distanceTo(a.p.pos) < 500) sound.clang(0.3)
  },
  missedGate(r, wide) {
    if (r.p !== player) return
    missedCount++
    // (Wide: it counted — 'MISSED GATE' beside 'GATE 3/21' read as a penalty for a gate you made.)
    warn(wide ? 'WIDE OF THE GATE' : 'MISSED GATE', wide ? 'COUNTED · SPEED LOST' : 'SPEED LOST')
    sound.missed()
    // (By your speed: at a crawl, a full impact for a missed gate read as a crash.)
    const gk = THREE.MathUtils.smoothstep(player.mach, 0.5, 3)
    if (gk > 0.2) sound.crash(false)
    damageFlash = Math.max(damageFlash, 0.7 * gk)
    impactPulse = Math.max(impactPulse, gk)
    shake(0.6 * gk)
    cam.punch -= 8 * gk
    input.rumble(gk, 0.6, 400)
  },
  missedFinish(r) {
    if (r.p !== player) return
    warn('MISSED THE FINISH', 'BACK THROUGH THE GATE · R TO RETURN')
    sound.missed()
  },
  countdown(n) {
    sound.start()
    sound.beep(false)
    showCount(String(n))
  },
  go(perfect) {
    sound.beep(true)
    showCount('GO')
    // (Every start kicks the view a little — ignition read as nothing moving, the physics critic; a perfect one more.)
    if (perfect) { flash('PERFECT START'); sound.boostKick(); cam.punch += 6 }
    // (Said too: held from well before GO you launch slow — silently, it read as the craft being sluggish.)
    else if (race.jumpStart) flash('TOO EARLY · SLOW START')
    if (!perfect) cam.punch += 2.5
    shake(perfect ? 0.6 : 0.35)
  },
}))
// THUNDERHEAD's fallen trees: solid once down (src/stormtrees.ts), for every racer, in every sim.
const gH = (a: number, b: number) => groundH(a, b)
if (STORM) world.stormNear = (x, z, y, range, out, n) => (race.stormT ? stormNear(race.stormTrees, race.stormT, race.clock, gH, x, z, y, range, out, n) : n)

let shipPick = (() => { try { return Math.min(MODELS.length - 1, Math.max(0, +(localStorage.getItem('dbu-ship') ?? 0) || 0)) } catch { return 0 } })()
// Your paint: a body colour and a team colour (trim, lights, number), picked on the menu, saved.
const BODY_COLORS = [0xeef1f4, 0x1b1d24, 0x16324a, 0x8a1c22, 0xd9c3a0, 0x1f3a2a, 0x2a1d44, 0xc9a227, 0x6b7380]
const TRIM_COLORS = [0xff5a14, 0xff3fa4, 0x29d3ff, 0x7dff3a, 0xffc21a, 0xa96bff, 0xff3b30, 0xf2f2f2, 0x3dffc5]
const myPaint: Paint = (() => {
  try { const v = JSON.parse(localStorage.getItem('dbu-paint') || 'null'); if (v && typeof v.body === 'number' && typeof v.trim === 'number') return { body: v.body, trim: v.trim, number: typeof v.number === 'string' && /^\d{2}$/.test(v.number) ? v.number : '07', livery: v.livery ?? 1, finish: v.finish ?? 0, flame: v.flame ?? 0 } } catch { /* fresh */ }
  // (A new player starts in RACE — the user's livery pick from the ship mockups, 2026-12-29; it won its blind A/Bs 4-0-1
  //  twice. A saved paint keeps its own.)
  return { body: 0xeef1f4, trim: 0xff5a14, number: '07', livery: 7, finish: 0, flame: 0 }
})()
const PAINTS: Paint[] = [
  myPaint,
  { body: 0x1b1d24, trim: 0xff3fa4, number: '11' },
  { body: 0xf2f2ea, trim: 0x5fe02a, number: '23' },
  { body: 0x2a2018, trim: 0xffc21a, number: '04' },
  { body: 0x16324a, trim: 0x29d3ff, number: '88' },
  { body: 0xd8dde2, trim: 0xff3b30, number: '31' },
  { body: 0x1e1630, trim: 0xa96bff, number: '19' },
  { body: 0xe9e2d6, trim: 0xff8a3d, number: '52' },
  { body: 0x102a26, trim: 0x3dffc5, number: '66' },
  { body: 0x2b2d33, trim: 0xd8d8e8, number: '00' },
]
// A bigger field (the drag race): paint the rest from their colours, dark and light bodies in turn.
for (let i = PAINTS.length; i < race.racers.length; i++)
  PAINTS.push({ body: i % 2 ? 0x1c1e24 : 0xe6e8ec, trim: race.racers[i].color, number: String(40 + i * 3) })
// The field in every style: each rival its own livery and finish.
PAINTS.forEach((p, i) => { if (i > 0) { p.livery = (i * 3) % LIVERIES.length; p.finish = (i * 2) % FINISHES.length } })
const savePaint = () => { party?.setMe({ paint: { ...myPaint } }); try { localStorage.setItem('dbu-paint', JSON.stringify({ body: myPaint.body, trim: myPaint.trim, number: myPaint.number, livery: myPaint.livery, finish: myPaint.finish, flame: myPaint.flame })) } catch { /* blocked */ } }
/** A repair's flight home: from the wreck as last drawn (yours on the simulation's clock, a rival's on its own). */
interface RepFlight { t: number; dur: number; pos: THREE.Vector3; rootQ: THREE.Quaternion; bodyQ: THREE.Quaternion }
/** Every ship's trails: drawn on the GPU, two draws for all of them (src/trails.ts). */
// (One each for the rivals; yours three and two vapour; the ghost one.)
/** LAN party: racers a party can add past the course's own field (src/race.ts addRacer) — pools sized for them. */
const FIELD_EXTRA = 64
const trails = new Trails(race.racers.length + 5 + FIELD_EXTRA)
scene.add(trails.group)
interface Visual { plasma?: ReturnType<typeof makePlasma>; trailBase?: THREE.Color[]; heat?: number; craft: Craft; trail: Trail[]; vapour: Trail[]; lastDust: THREE.Vector3; heading: number; wasDead: boolean; wasHidden: boolean; wasCrashing?: boolean; casting?: boolean; wasWreck?: boolean; rep?: RepFlight; sus: { y: number; vy: number; p: number; vp: number; lvy: number; lsp: number; air: boolean } }
const visuals = new Map<Player, Visual>()
bootMark('race')
// Ship geometry from a worker: the page keeps drawing while six models build.
await shipsP
bootMark('models')
function makeVisual(r: Racer, i: number): void {
  // Your ship: the one picked on the title (saved); the field: a spread of all six.
  // (i % models: the same ships as (i * 7) % 6 gave with six models — with seven, (i * 7) % 7 sent every rival to VANGUARD)
  const craft = new Craft(env, PAINTS[i], i === 0 ? shipPick : i % MODELS.length)
  scene.add(craft.root)
  const trail: Trail[] = []
  const nT = r.ai ? 1 : 3
  for (let k = 0; k < nT; k++) {
    // (Rivals' a touch longer and brighter: clearly told apart at a glance, not a laser show.)
    // (Rivals' short: kilometre-long coloured ribbons on the ground read as painted lanes.)
    // (A touch more of both — "a little more prominent, just slight": ~20% longer, wider and brighter.)
    // (An ORBIT race: every trail 64 points and 3 s long; the rivals' 3 m wide, never under ~2 px at any range —
    //  seen kilometres off, a half-metre ribbon was less than a pixel; at 16 m a rival's ribbon a kilometre off
    //  was a broad wedge across the view.)
    const air = !!course.def.air
    // (THUNDERHEAD: shorter, softer — at night saturated kilometre-long trails read as laser rods and track edges.)
    const t = trails.add(r.ai && !air ? 34 : 64, r.ai ? (STORM ? new THREE.Color(r.color).lerp(new THREE.Color(0.6, 0.6, 0.6), 0.3).multiplyScalar(1.3) : new THREE.Color(r.color).multiplyScalar(2.2)) : new THREE.Color(1.85, 0.58, 0.14), true, air ? 3 : r.ai ? (STORM ? 0.4 : 0.85) : (STORM ? 0.6 : 1.0))
    // (Rivals' thinner: on the dark worlds their wide ribbons lay on the ground like painted lanes.)
    t.width = r.ai ? (air ? 3 : 0.53) : air ? 1.2 : 0.48
    // (At least ~1.5 px wide at any range on a 720-line screen, faded out near the eye: seen across the sky.)
    if (air && r.ai) { t.near[0] = 300; t.near[1] = 3000; t.minW = 0.0032 }
    // (LOST CITY's pale paving: a rival's ribbon beside you read as lane paint — faded out over its nearest 150 m.)
    if (LOSTC && r.ai) { t.near[0] = 30; t.near[1] = 150 }
    // (A rival's ribbon on the ground fades out far off, whole to 150 m, gone by 450: a rival 200–400 m off down
    //  BLUE HOLLOW's far wall laid its 1.4 km of ribbon along the wall's foot, seen side-on, as 'a painted-on rose
    //  stripe that ignores the lamps' — round 16's critics, three times. Its craft and flame stay; yours is untouched.)
    if (!air && r.ai) { t.far[0] = 150; t.far[1] = 450 }
    trail.push(t)
  }
  const vapour: Trail[] = []
  if (!r.ai) for (let k = 0; k < 2; k++) {
    const t = trails.add(40, new THREE.Color(1, 1, 1), false, 0.6)
    t.width = 0.25
    vapour.push(t)
  }
  // An ORBIT race: the plasma sheath each craft wears when the air heats it.
  const plasma = course.def.air ? makePlasma(!!course.def.air.model) : undefined
  if (plasma) craft.body.add(plasma.mesh)
  visuals.set(r.p, { craft, trail, vapour, plasma, lastDust: new THREE.Vector3(), sus: { y: 0, vy: 0, p: 0, vp: 0, lvy: 0, lsp: 0, air: false }, heading: 0, wasDead: false, wasHidden: false, trailBase: trail.map((t) => t.color.clone()), heat: 0 })
  if (r.ai) {
    r.p.onCrash = (sev, big, x, y, z) => { if (camera.position.distanceTo(r.p.pos) < 800) sparks(x, y, z, r.p.vel, big ? 30 : 10, 0.7 + sev) }
    r.p.onLand = (impact) => { if (camera.position.distanceTo(r.p.pos) < 700) landDust(r.p, impact) }
  }
}
for (const [i, r] of race.racers.entries()) { await breathe(); makeVisual(r, i) }
const myCraft = visuals.get(player)!.craft
/** Each craft's soft shadow under it (dimmer on the night worlds). */
const contact = new ContactShadows(40, BIOME === 'city' || STORM ? 0.32 : 0.5)
scene.add(contact.mesh)
pieces.protect = myCraft
// ── the rivals of free roam (src/pilots.ts, docs/RIVALS.md): the nearest few pilots out and about, flown along ──
interface PilotSlot {
  p: Player; craft: Craft; pilot: Pilot | null; tag: HTMLDivElement; y: number; bank: number
  /** Off its route: after you (outriders bumped, wardens), with you (a waved wanderer), or racing the meet from where it
   *  was (run: route place runS0 at wall-clock runT0). `w` eases the blend from its route (0) to the chase (1). */
  mode: 'route' | 'chase' | 'escort' | 'run'; modeT: number; w: number
  /** The chase's own place and velocity (absolute: world minus worldShift). */
  dx: number; dz: number; dvx: number; dvz: number
  runS0: number; runT0: number
  /** Whose craft it chases or escorts: −1 you, else a party member's grid slot (their machine said so: a 'pilot' event). */
  tgt: number
  /** Its tag's state word, and timers: waving back, bump cooldown. */
  label: string; waveT: number; bumpCool: number; side: number
  /** A line it says, on its own tag (not stacked in the pops at the screen's edge — "a chat log", the art critic). */
  say: string; sayT: number
  /** Its distance from the camera last frame, and whether its pass has been heard (a flyby whoosh). */
  prevD: number; heard: boolean
  /** The distance on its tag as last written; its width (px), measured when its words change. */
  dtxt: string; tw: number
  /** Bumped: jinking away (s left, direction). */
  jinkT: number; jx: number; jz: number
  /** Seconds you've ridden near it; when it may next speak unprompted (pilot clock). */
  nearT: number; chatAt: number
}
/** What each crew says, riding alongside a while (on its own tag, now and then). */
const PILOT_CHAT: Record<string, string[]> = {
  courier: ['ON THE CLOCK', 'CAN\'T STOP', 'DROP IN 4 KM', 'KEEP UP'],
  wanderer: ['NICE DAY FOR IT', 'SEEN THE ARCHES?', 'JUST LOOKING', 'GOOD VIEW UP THERE'],
  convoy: ['KEEP CLEAR', 'HEAVY LOAD', 'MIND THE GAP', 'CONVOY ROLLING'],
  scout: ['QUIET UP HERE', 'FOUND A CAVE', 'MAPPING', 'LONG WAY OUT'],
  stunt: ['WATCH THIS', 'AGAIN!', 'BET YOU CAN\'T', 'CLEAN LINE'],
  street: ['READY WHEN YOU ARE', 'NICE PAINT', 'SAW YOU RUN', 'THE MEET\'S SOON'],
  warden: ['OUR STREETS', 'EASY NOW', 'WE SEE YOU', 'SLOW IT DOWN'],
  chaser: ['HERE IT COMES', 'CLOSER!', 'LOOK AT IT', 'DON\'T LOSE IT'],
  scavenger: ['ANYTHING LEFT?', 'SALVAGE', 'STILL WARM', 'MINE'],
  legend: ['…', 'TOO SLOW', 'CATCH ME'],
}
let pworld: PilotWorld | null = null
const pslots: PilotSlot[] = [], pnear: Pilot[] = [], pwhere: Where = { x: 0, z: 0, hx: 0, hz: 0, curv: 0, out: false }
const pEul = new THREE.Euler(0, 0, 0, 'YXZ')
/** Pilots of the moment (storm chasers, scavengers): out until `until` (pilot clock). */
const pmoment: { q: Pilot; until: number; from: number }[] = []
/** The pilots' clock (s): the wall clock, but monotonic and finer than Date.now()'s 1 ms steps — at 1-4 km/s those were
 *  metres of jitter a frame, seen best flying alongside (a dare's whole point). The code critic. */
// (In a party, the host's: pilots are a function of the time and the world's seed, so every machine has them in the
//  same places — on each machine's own wall clock, seconds of skew put them km apart at Mach 5.)
const pilotClock = (): number => (party && party.role !== 'none' ? party.at(performance.now()) : performance.timeOrigin + performance.now()) / 1000
function pilotPool(): void {
  if (pworld) return
  let seed = 7; for (const ch of BIOME) seed = (Math.imul(seed, 31) + ch.charCodeAt(0)) >>> 0
  pworld = new PilotWorld(seed, MODELS.length, () => false, BIOME === 'city')
  const n = tier === 'low' ? 4 : tier === 'medium' ? 6 : 10
  for (let i = 0; i < n; i++) {
    const p = new Player(), craft = new Craft(env, { body: 0xffffff, trim: 0xff5a14, number: '00' }, 0)
    craft.root.visible = false; scene.add(craft.root)
    const t = trails.add(34, new THREE.Color(1, 0.6, 0.3).multiplyScalar(2.2), true, 0.9); t.width = 0.53
    visuals.set(p, { craft, trail: [t], vapour: [], lastDust: new THREE.Vector3(), sus: { y: 0, vy: 0, p: 0, vp: 0, lvy: 0, lsp: 0, air: false }, heading: 0, wasDead: false, wasHidden: false })
    // (A chip of its own — name, then distance, a bar in its colour: the race tags' coloured text was unreadable on the
    //  sand, and the distance was written into the arrow.)
    const tag = document.createElement('div'); tag.className = 'tag ptag'; tag.style.display = 'none'; tag.innerHTML = '<span></span><b></b><i></i>'; $('#tags').appendChild(tag)
    pslots.push({ p, craft, pilot: null, tag, y: 0, bank: 0, mode: 'route', modeT: 0, w: 0, dx: 0, dz: 0, dvx: 0, dvz: 0, runS0: 0, runT0: 0, label: '', waveT: 0, bumpCool: 0, side: i % 2 ? 1 : -1, say: '', sayT: 0, prevD: 1e9, heard: false, dtxt: '', tw: 0, tgt: -1, jinkT: 0, jx: 0, jz: 0, nearT: 0, chatAt: 0 })
  }
}
// (Candidates pooled, not a tuple each a frame.)
const pcandPool: { q: Pilot; d: number }[] = [], pcand: { q: Pilot; d: number }[] = [], pwant = new Set<Pilot>()
let pcAx = 0, pcAz = 0, pcT = 0
function pcConsider(q: Pilot): void {
  if ((pCool.get(q.id) ?? 0) > pcT) return
  pilotAt(q, pcT, pwhere); if (!pwhere.out) return
  const d2 = (pwhere.x - pcAx) ** 2 + (pwhere.z - pcAz) ** 2; if (d2 >= 6000 * 6000) return
  const c = pcandPool[pcand.length] ?? (pcandPool[pcand.length] = { q, d: 0 }); c.q = q; c.d = d2; pcand.push(c)
}
const pcSort = (a: { d: number }, b: { d: number }) => a.d - b.d
/** Pilots let go after a chase or an escort ended far from their route: not taken again until (pilot clock). */
const pCool = new Map<string, number>()
/** A slot off its route: after you, or with you, for `T` s (from where it's drawn now). */
function slotMode(s: PilotSlot, mode: 'chase' | 'escort', T: number, tgt = -1): void {
  if (s.mode !== 'chase' && s.mode !== 'escort') { s.dx = s.p.pos.x - worldShift.x; s.dz = s.p.pos.z - worldShift.y; s.dvx = s.p.vel.x; s.dvz = s.p.vel.z }
  s.mode = mode; s.modeT = T; s.tgt = tgt
  // (Yours, in a party: the others' machines are told, so they see it after you too.)
  if (tgt === -1) pilotTell(s, { mode, T })
}
// ── LAN party: pilots' moods shared — a chase, an escort, a meet's run started on one machine shown on every machine ──
interface PilotNote { mode: 'chase' | 'escort' | 'run'; T?: number; s0?: number; t0?: number; slot: number; until: number }
/** Notes from party members about pilots, by pilot id (applied when that pilot is or comes into view here). */
const pRemote = new Map<string, PilotNote>()
function partyFree(): boolean { return !!party && party.role !== 'none' && !!net && net.mySlot >= 0 }
function pilotTell(s: PilotSlot, n: { mode: 'chase' | 'escort' | 'run'; T?: number; s0?: number; t0?: number }): void {
  if (!partyFree() || !s.pilot || s.pilot.id.startsWith('m')) return
  party!.sendEvent({ k: 'pilot', race: net!.race, slot: net!.mySlot, id: s.pilot.id, at: pilotClock(), ...n })
}
function pilotApply(s: PilotSlot, n: PilotNote, t: number): void {
  if (!net?.bySlot.get(n.slot)) return
  if (n.mode === 'run') { s.mode = 'run'; s.runS0 = n.s0 ?? s.pilot!.phase; s.runT0 = n.t0 ?? t; s.tgt = n.slot; return }
  slotMode(s, n.mode, Math.max(0.5, n.until - t), n.slot)
}
/** A party member's note: shown now if that pilot is here, else kept till its time is up. */
function pilotHeard(e: { id?: string; slot?: number; mode?: string; T?: number; s0?: number; t0?: number; at?: number; race?: number }): void {
  if (!net || !e.id || e.slot === undefined || e.slot === net.mySlot || (e.mode !== 'chase' && e.mode !== 'escort' && e.mode !== 'run')) return
  const t = pilotClock(), until = e.mode === 'run' ? t + 600 : (e.at ?? t) + (e.T ?? 20)
  if (until <= t) return
  const n: PilotNote = { mode: e.mode, T: e.T, s0: e.s0, t0: e.t0, slot: e.slot, until }
  pRemote.set(e.id, n)
  for (const s of pslots) if (s.pilot?.id === e.id) pilotApply(s, n, t)
}
/** Where the free-roam you are (ground or air), and your velocity. */
const freeMe = () => (freeAir ? flight.pos : player.pos), freeVel = () => (freeAir ? flight.vel : player.vel)
function pilotsStep(dt: number): void {
  const on = mode === 'free' && !IN_SYSTEM && !replayOn
  // (Every slot hidden off, held or not: resetVisuals shows every craft, empty slots included, at old places.)
  if (!on) { for (const s of pslots) { if (s.pilot) { s.pilot = null; s.mode = 'route'; s.w = 0; s.tag.style.display = 'none' } s.craft.root.visible = false } return }
  pilotPool()
  const me = freeMe(), ax = me.x - worldShift.x, az = me.z - worldShift.y, t = pilotClock()
  for (let i = pmoment.length - 1; i >= 0; i--) if (t > pmoment[i].until) pmoment.splice(i, 1)
  pcand.length = 0; pcAx = ax; pcAz = az; pcT = t
  const near = pworld!.near(ax, az, pnear)
  for (let i = 0; i < near.length; i++) pcConsider(near[i])
  for (let i = 0; i < pmoment.length; i++) if (t > pmoment[i].from) pcConsider(pmoment[i].q)
  pcand.sort(pcSort); pcand.length = Math.min(pcand.length, pslots.length)
  pwant.clear(); for (let i = 0; i < pcand.length; i++) pwant.add(pcand[i].q)
  // (Held however far they get: the one you're racing, a ring's racers, those after you or with you.)
  // (And those of a dare on offer: dropped during the offer, Y raced a stranger or threw — the code critic.) The one
  //  evicted for them is the farthest unheld, not the nearest (which vanished every frame beside an escort).
  for (const s of pslots) if (s.pilot && (s === dash.slot || dash.ring.includes(s) || s === dare.slot || dare.ring.includes(s) || s.mode === 'chase' || s.mode === 'escort' || s.w > 0.02)) {
    if (!pwant.has(s.pilot)) {
      pwant.add(s.pilot)
      if (pcand.length >= pslots.length) {
        for (let i = pcand.length - 1; i >= 0; i--) { const c = pcand[i]; if (!pslots.some((x) => x.pilot === c.q && (x === dash.slot || x === dare.slot || x.mode !== 'route' || x.w > 0.02))) { pwant.delete(c.q); pcand.splice(i, 1); break } }
      }
      pcand.push({ q: s.pilot, d: 0 })
    }
  }
  for (const s of pslots) if (s.pilot && !pwant.has(s.pilot)) { s.pilot = null; s.mode = 'route'; s.w = 0; s.craft.root.visible = false; s.tag.style.display = 'none' }
  for (const s of pslots) if (!s.pilot && s.mode === 'run') s.mode = 'route'
  for (let ci = 0; ci < pcand.length; ci++) {
    const q = pcand[ci].q
    if (pslots.some((s) => s.pilot === q)) continue
    const s = pslots.find((x) => !x.pilot); if (!s) break
    s.pilot = q; s.craft.setPaint(q.paint); s.craft.setModel(q.model); s.y = NaN; s.bank = 0; s.mode = 'route'; s.w = 0; s.label = ''; s.waveT = 0; s.bumpCool = 0; s.prevD = 1e9; s.heard = false; s.nearT = 0; s.chatAt = t + 8 + Math.random() * 10; s.tgt = -1
    // (A party member's chase or escort of it still running: picked up as it comes into view here.)
    { const pr = pRemote.get(q.id); if (pr && pr.until > t) pilotApply(s, pr, t); else if (pr) pRemote.delete(q.id) }
    // (Its colour for the far engine glow — drawRacer reads every craft's from rivalCols.)
    { const c = rivalCols.get(s.p); if (c) c.setHex(q.paint.trim); else rivalCols.set(s.p, new THREE.Color(q.paint.trim)) }
    const v = visuals.get(s.p)!; v.lastDust.set(NaN, 0, 0); for (const tr of v.trail) { tr.reset(); tr.color.setHex(q.paint.trim).multiplyScalar(2.2) }
    s.tag.style.setProperty('--c', '#' + q.paint.trim.toString(16).padStart(6, '0'))
  }
  const mv0 = freeVel(), ax0 = ax, az0 = az
  for (const s of pslots) {
    const q = s.pilot; if (!q) { s.craft.root.visible = false; continue }
    const mv = mv0
    // Its place on its route — or, racing the meet, round it from where it set off.
    if (s.mode === 'run') { q.route.at(s.runS0 + (t - s.runT0) * q.speed - q.back, pwhere); const hx = pwhere.hx, hz = pwhere.hz; pwhere.x += hz * q.side; pwhere.z -= hx * q.side }
    else pilotAt(q, t, pwhere)
    let x = pwhere.x, z = pwhere.z, hx = pwhere.hx, hz = pwhere.hz, sp = holding(q, t) > 0 && s.mode !== 'run' ? 0 : q.speed
    // Off its route: a spring to its target with your velocity fed forward (else it trailed a kilometre behind a Mach 5
    // you), its speed capped; eased in, and back onto its route after.
    if (s.mode === 'chase' || s.mode === 'escort') {
      s.modeT -= dt
      // Done: back onto its route — or, its route far off, it peels away out of sight (eased across km, it streaked
      // across the sky at Mach 30 — the code critic), not taken again for a while.
      if (s.modeT <= 0) { s.mode = 'route'; if (Math.hypot(x - s.dx, z - s.dz) > 1500) { pCool.set(q.id, t + 40); s.w = 0 } }
    }
    const wantW = s.mode === 'chase' || s.mode === 'escort' ? 1 : 0
    s.w += (wantW - s.w) * (1 - Math.exp(-dt * (wantW ? 3 : 0.7)))
    if (s.w > 0.002) {
      // (Whose: yours, or a party member's craft here — their machine started it.)
      const tr = s.tgt >= 0 ? net?.bySlot.get(s.tgt)?.p : undefined
      if (s.tgt >= 0 && !tr && s.mode !== 'route' && s.mode !== 'run') { s.mode = 'route'; s.tgt = -1 }
      const chase = s.mode === 'chase', fx = tr ? Math.sin(tr.heading) : freeAir ? flight.fwd.x : player.fwd.x, fz = tr ? Math.cos(tr.heading) : freeAir ? flight.fwd.z : player.fwd.z
      const ax = tr ? tr.pos.x - worldShift.x : ax0, az = tr ? tr.pos.z - worldShift.y : az0, mv = tr ? tr.vel : mv0
      // (Alongside, a little behind — 40 m straight behind you is the chase camera's place: their trails swept the lens as
      //  see-through sheets.) Each crew's top speed: outrun wardens past ~Mach 5, outriders past ~Mach 3.6.
      const tx = chase ? ax - fz * s.side * 32 - fx * 8 : ax + -fz * s.side * 45 - fx * 12, tz = chase ? az + fx * s.side * 32 - fz * 8 : az + fx * s.side * 45 - fz * 12
      const cap = q.crew === 'warden' ? 340 * 5.2 : q.crew === 'convoy' ? 340 * 3.6 : 340 * 4.5
      const k = chase ? 1.6 : 2.4, maxV = chase ? Math.min(cap, Math.max(q.speed * 1.3, Math.hypot(mv.x, mv.z) * 1.04 + 25)) : Math.hypot(mv.x, mv.z) * 1.3 + 60
      if (s.mode === 'route') { s.dvx += (pwhere.hx * q.speed - s.dvx) * Math.min(1, dt * 2); s.dvz += (pwhere.hz * q.speed - s.dvz) * Math.min(1, dt * 2) }
      else { s.dvx += (k * k * (tx - s.dx) + 2 * k * (mv.x - s.dvx)) * dt; s.dvz += (k * k * (tz - s.dz) + 2 * k * (mv.z - s.dvz)) * dt }
      const v = Math.hypot(s.dvx, s.dvz); if (v > maxV) { s.dvx *= maxV / v; s.dvz *= maxV / v }
      s.dx += s.dvx * dt; s.dz += s.dvz * dt
      x += (s.dx - x) * s.w; z += (s.dz - z) * s.w
      if (s.w > 0.5 && v > 1) { hx = s.dvx / v; hz = s.dvz / v; sp = v }
    } else { s.dx = x; s.dz = z; s.dvx = pwhere.hx * sp; s.dvz = pwhere.hz * sp }
    // Bumped: it jinks away from you and back.
    if (s.jinkT > 0) { s.jinkT = Math.max(0, s.jinkT - dt); const jk = Math.sin((1 - s.jinkT / 0.9) * Math.PI); x -= s.jx * 30 * jk; z -= s.jz * 30 * jk }
    x += worldShift.x; z += worldShift.y
    // Its height: on the ground (riding the landforms as you do), or over it — over the highest ground just ahead.
    // (First placed: from the ground up, as you ride — asked from up high, the surface was the top of a mesa, 800 m up.)
    let gy = world.surfaceAt(x, z, Number.isFinite(s.y) ? s.y + 5 : groundH(x, z) + 30)
    // (Two looks ahead, 300 and 900 m — an indexed loop: a literal and its iterator per flying pilot per frame was garbage.)
    if (q.air) for (let k = 300; k <= 900; k += 600) gy = Math.max(gy, world.surfaceAt(x + hx * k, z + hz * k, 1e9))
    // (With you: at your height — a scout "beside you" stayed 2 km up.)
    const ey = s.tgt >= 0 ? net?.bySlot.get(s.tgt)?.p.pos.y ?? me.y : me.y
    const ty = s.mode === 'escort' && s.w > 0.3 ? Math.max(gy + 2, ey + (gy + q.agl - ey) * (1 - s.w)) : gy + q.agl, py = Number.isFinite(s.y) ? s.y : ty
    s.y = q.air ? py + (ty - py) * (1 - Math.exp(-dt * 1.5)) : Math.max(gy + 1.2, py + (ty - py) * (1 - Math.exp(-dt * 12)))
    const vy = Number.isFinite(py) && dt > 0 ? (s.y - py) / dt : 0
    // Banked into its turns (more for the faster), its nose with the climb.
    const lat = sp * sp * pwhere.curv, tb = THREE.MathUtils.clamp(-Math.atan(lat / (q.air ? 60 : 220)), -1.1, 1.1)
    s.bank += (tb - s.bank) * (1 - Math.exp(-dt * 4))
    const p = s.p, h = Math.atan2(hx, hz)
    p.pos.set(x, s.y, z); p.prev.copy(p.pos)
    // Waved at: it waggles its wings back.
    const wag = s.waveT > 0 ? Math.sin(s.waveT * 14) * 0.55 * Math.min(1, s.waveT) : 0
    p.heading = p.prevHeading = h; p.bank = p.prevBank = (q.air ? 0 : s.bank) + wag; p.pitch = p.prevPitch = 0
    p.vel.set(hx * sp, vy, hz * sp); p.speed = sp; p.fwd.set(hx, 0, hz); p.right.set(-hz, 0, hx)
    p.boost = sp > 340 * 3 ? 1 : 0.6; p.throttle = sp > 0 ? 1 : 0; p.burning = sp > 340 * 4; p.airborne = q.air; p.agl = s.y - gy
    p.crashing = false; p.dead = false; p.hull = 100; p.ghost = 0
    if (q.air) { pEul.set(-Math.atan2(vy, Math.max(sp, 1)) * 0.8, h, s.bank * 1.2 + wag); (p.flyQ ??= new THREE.Quaternion()).setFromEuler(pEul); (p.flyPrevQ ??= new THREE.Quaternion()).copy(p.flyQ) } else p.flyQ = p.flyPrevQ = null
    s.craft.root.visible = true
    s.waveT = Math.max(0, s.waveT - dt); s.bumpCool = Math.max(0, s.bumpCool - dt); s.sayT = Math.max(0, s.sayT - dt)
    // Its pass heard: closest to the camera, near and fast going by — a whoosh from its side (they were silent).
    {
      const cd = s.p.pos.distanceTo(camera.position)
      if (cd > 400) s.heard = false
      else if (!s.heard && cd > s.prevD && s.prevD < 110) {
        s.heard = true
        const rel = Math.hypot(mv.x - p.vel.x, mv.z - p.vel.z)
        if (rel > 120) { camera.getWorldDirection(tmp3); const rx = s.p.pos.x - camera.position.x, rz = s.p.pos.z - camera.position.z, rl = Math.hypot(rx, rz) || 1; sound.whoosh(Math.min(1, rel / 900) * (1 - s.prevD / 140), (rx * -tmp3.z + rz * tmp3.x) / rl); shake(0.06 * Math.min(1, rel / 900)); input.rumble(0.15, 0.45 * Math.min(1, rel / 900), 140) }
      }
      s.prevD = cd
      // Ridden alongside a while, it says something now and then (its crew's way of putting it).
      s.nearT = cd < 450 ? s.nearT + dt : 0
      if (s.nearT > 3 && t > s.chatAt && s.sayT <= 0 && (s.mode === 'route' || s.mode === 'escort') && !dare.slot && !dash.slot) { const lines = PILOT_CHAT[q.crew] ?? PILOT_CHAT.wanderer; s.say = lines[Math.floor(Math.random() * lines.length)]; s.sayT = 3; s.chatAt = t + 35 + Math.random() * 30 }
    }
    // A bump: close enough to touch, going differently enough to hit.
    const ddx = me.x - x, ddz = me.z - z, dh = Math.hypot(ddx, ddz)
    if (s.bumpCool <= 0 && dh < 20 && Math.abs(me.y - s.y) < 9 && !player.crashing && freeWreckT <= 0 && Math.hypot(mv.x - p.vel.x, mv.z - p.vel.z) > 60) pilotBump(s, ddx / (dh || 1), ddz / (dh || 1))
  }
  wardensStep(dt)
  // The Legend out within 6 km: said once (it's rare — one cell in ~30, out a sixth of the time).
  for (let i = 0; i < pcand.length; i++) { const q = pcand[i].q; if (q.crew === 'legend' && !legendSeen.has(q.id)) { legendSeen.add(q.id); flash(`THE LEGEND IS OUT · ${(Math.sqrt(pcand[i].d) / 1000).toFixed(1)} KM`, 'sect'); sound.beep(true) } }
}
const legendSeen = new Set<string>()
// ── bumps, wardens, waves: living with them ──
function pilotBump(s: PilotSlot, nx: number, nz: number): void {
  const q = s.pilot!; s.bumpCool = 2.5; s.jinkT = 0.9; s.jx = nx; s.jz = nz
  const v = freeVel(); v.x += nx * 140; v.z += nz * 140
  shake(0.45); sound.bounce(0.75); input.rumble(0.8, 0.6, 160)
  sparks(s.p.pos.x, s.p.pos.y, s.p.pos.z, s.p.vel, 18, 0.9)
  const mem = memOf(q); mem.bumps++; mem.last = Date.now(); memSave()
  if (q.crew === 'convoy') {
    // The haulers' outriders come after you.
    let n = 0
    for (const o of pslots) if (o.pilot && o.pilot.crew === 'convoy' && o.pilot.route === q.route && o.pilot.side !== 0) { slotMode(o, 'chase', 18); n++ }
    flash(n ? 'OUTRIDERS AFTER YOU' : `${q.name} SHAKES IT OFF`, 'sect')
  } else if (q.crew === 'warden') wardensOn()
  else { s.say = ['WATCH IT', 'HEY!', 'EASY', 'MIND THE PAINT', 'REALLY?'][Math.floor(Math.random() * 5)]; s.sayT = 2.5 }
}
/** YAKOU's wardens: speed through their turf and they chase you out — caught, or lost. */
const warden = { on: false, t: 0, caught: 0, cool: 0 }
function wardensOn(): void {
  if (warden.on) return
  let n = 0
  for (const s of pslots) if (s.pilot?.crew === 'warden') { slotMode(s, 'chase', 30); n++ }
  if (!n) return
  warden.on = true; warden.t = 0; warden.caught = 0
  flash('WARDENS ON YOU', 'sect'); sound.beep(true)
}
function wardensStep(dt: number): void {
  if (BIOME !== 'city') return
  const me = freeMe(), mach = freeAir ? flight.mach : player.mach
  warden.cool = Math.max(0, warden.cool - dt)
  if (!warden.on) {
    // (Within reach in three dimensions — ground wardens chased you flying 3 km over them; and a rest after each chase.)
    if (mach > 2.5 && warden.cool <= 0) for (const s of pslots) if (s.pilot?.crew === 'warden' && s.p.pos.distanceTo(me) < 600) { wardensOn(); break }
    return
  }
  warden.t += dt
  let near = Infinity, any = false
  for (const s of pslots) if (s.pilot?.crew === 'warden' && s.mode === 'chase' && s.tgt === -1) { any = true; near = Math.min(near, s.p.pos.distanceTo(me)) }
  warden.caught = near < 50 ? warden.caught + dt : Math.max(0, warden.caught - dt * 0.5)
  const end = (caught: boolean) => {
    warden.on = false; warden.cool = 20
    // (Your record: caught is your loss.)
    for (const s of pslots) if (s.pilot?.crew === 'warden' && s.tgt === -1) { if (s.mode === 'chase') s.mode = 'route'; const m = memOf(s.pilot); if (caught) m.lost++; else m.won++ }
    memSave()
    if (caught) { const v = freeVel(); v.multiplyScalar(0.35); flash('CAUGHT · WARDENS', 'sect'); shake(0.4) } else flash('LOST THEM', 'sect')
  }
  if (warden.caught > 1.2) end(true)
  else if (!any || near > 4500 || warden.t > 30) end(false)
}
/** Wave (V or the button): the nearest pilot waves back; a wanderer or a scout falls in beside you for a while. */
function pilotWave(): void {
  if (mode !== 'free' || IN_SYSTEM) return
  const me = freeMe()
  let best: PilotSlot | null = null, bd = 1200
  for (const s of pslots) if (s.pilot) { const d = s.p.pos.distanceTo(me); if (d < bd) { bd = d; best = s } }
  if (!best) { pop('NO ONE NEAR TO WAVE TO'); return }
  const q = best.pilot!; best.waveT = 3
  sound.toot(bd, evPan(best.p.pos.x, best.p.pos.z))
  const mem = memOf(q); mem.waves++; mem.last = Date.now(); memSave()
  if ((q.crew === 'wanderer' || q.crew === 'scout') && best.mode === 'route') { slotMode(best, 'escort', 30); pop(`${q.name} FALLS IN WITH YOU`) }
  else pop(`${q.name} WAVES BACK`)
}
// ── meeting them: dares (a dash to a beam, a stunt crew's score, the meet's ring), memory, the PILOTS card ──
interface PilotMem { name: string; crew: string; met: number; won: number; lost: number; bumps: number; waves: number; last: number }
const pmem: Record<string, PilotMem> = (() => { try { return JSON.parse(localStorage.getItem('dbu-pilots') ?? '{}') } catch { return {} } })()
// (Per world: a cell's ids repeat world to world — strangers in another world said REMATCH.)
const memScratch: PilotMem = { name: '', crew: '', met: 0, won: 0, lost: 0, bumps: 0, waves: 0, last: 0 }
function memOf(q: Pilot): PilotMem {
  // (Pilots of the moment aren't remembered: their ids repeat each session — strangers inherited their records.)
  if (q.id.startsWith('m')) return memScratch
  const m = (pmem[BIOME + ':' + q.id] ??= { name: q.name, crew: q.crew, met: 0, won: 0, lost: 0, bumps: 0, waves: 0, last: 0 })
  m.name = q.name; m.crew = q.crew; m.bumps ??= 0; m.waves ??= 0
  return m
}
function memSave(): void { try { localStorage.setItem('dbu-pilots', JSON.stringify(pmem)) } catch { /* full or blocked */ } }
/** The Legend caught, per world (a trophy that stays). */
const trophies: Record<string, number> = (() => { try { return JSON.parse(localStorage.getItem('dbu-trophies') ?? '{}') } catch { return {} } })()
type DareKind = 'dash' | 'style' | 'meet'
/** A dare on offer, or one taken: a dash (one pilot to a beam), a stunt crew's score to beat, the meet (a ring of street
 *  racers to a beam). */
const dare = { slot: null as PilotSlot | null, kind: 'dash' as DareKind, until: 0, tx: 0, tz: 0, dist: 0, sEnd: 0, ring: [] as PilotSlot[], pilots: [] as Pilot[], cool: new Map<string, number>() }
const dash = { slot: null as PilotSlot | null, kind: 'dash' as DareKind, ring: [] as PilotSlot[], tx: 0, tz: 0, sEnd: 0, sNow: 0, t: 0, done: 0, shown: '', target: 0, best: 0, runT0: 0 }
const beam = (() => {
  const g = new THREE.CylinderGeometry(26, 26, 4000, 24, 1, true); g.translate(0, 2000, 0)
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uC: { value: new THREE.Color(1, 0.6, 0.3) }, uT: { value: 0 } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform vec3 uC; uniform float uT; varying float vY; void main(){ float a = (1.0 - vY) * (0.55 + 0.45 * sin(uT * 3.0 + vY * 40.0)); gl_FragColor = vec4(uC * a * 1.6, a); }' })
  const mesh = new THREE.Mesh(g, mat); mesh.visible = false; mesh.frustumCulled = false; scene.add(mesh)
  return { mesh, mat }
})()
let beamTf = '', beamKt = ''
const colOf = (q: Pilot) => '#' + q.paint.trim.toString(16).padStart(6, '0')
function dareShow(q: Pilot, line: string, yes: string, secs = 7): void {
  dare.pilots = [dare.slot!.pilot!, ...dare.ring.map((o) => o.pilot!)]
  const mem = memOf(q); mem.met++; mem.last = Date.now(); memSave()
  const grudge = mem.lost > mem.won ? ' · AGAIN?' : mem.won > mem.lost ? ' · REMATCH' : ''
  $('#dare').innerHTML = `<b>${q.name} · ${crewWord(q.crew)}</b><span>${line}${grudge}</span><button data-d="race">${yes}<kbd>Y</kbd></button><button data-d="no">IGNORE<kbd>N</kbd></button><i class="tbar" style="animation-duration:${secs}s"></i>`
  $('#dare').classList.remove('hide')
  sound.beep(false)
}
/** Dares: close alongside a courier, a wanderer or the Legend, fast — a dash to a beam ~8 km on along its route; near a
 *  stunt crew — beat their best chain; pulled up at a meet while it waits — race the ring. */
function dareStep(): void {
  // (Left FREE ROAM with one on offer: gone, not left on screen swallowing Y and N.)
  if (mode !== 'free' || replayOn) { if (dare.slot) dareOff(); return }
  if (dash.slot) return
  if (dare.slot && (performance.now() > dare.until || dare.slot.pilot !== dare.pilots[0] || dare.ring.some((o, i) => o.pilot !== dare.pilots[i + 1]))) dareOff()
  if (dare.slot || player.crashing || freeWreckT > 0) return
  const me = freeMe(), mach = freeAir ? flight.mach : player.mach, fwd = freeAir ? flight.fwd : player.fwd, t = pilotClock()
  for (const s of pslots) {
    const q = s.pilot
    if (!q || (dare.cool.get(q.id) ?? 0) > performance.now()) continue
    // (Near across the ground and not far above or below — a pilot riding a mesa's top while you skim its foot counts.)
    const dh = Math.hypot(s.p.pos.x - me.x, s.p.pos.z - me.z), dv = Math.abs(s.p.pos.y - me.y)
    if (q.crew === 'stunt' && q.best && dh < 900 && dv < 600) {
      Object.assign(dare, { slot: s, kind: 'style', until: performance.now() + 8000, ring: [] as PilotSlot[] })
      for (const o of pslots) if (o.pilot?.crew === 'stunt' && o.pilot.best === q.best) dare.cool.set(o.pilot.id, performance.now() + 180000)
      dareShow(q, `BEAT OUR BEST CHAIN · ${q.best.toLocaleString('en')} · 60 S`, 'TAKE IT', 8)
      return
    }
    if (q.crew === 'street' && holding(q, t) > 8 && s.mode === 'route' && dh < 600 && dv < 250) {
      const ring = pslots.filter((o) => o.pilot?.crew === 'street' && o.pilot.route === q.route && o.mode === 'route')
      const lead = ring.reduce((a, b) => (a.pilot!.back <= b.pilot!.back ? a : b))
      const sEnd = lead.pilot!.phase + 9000
      q.route.at(sEnd, pwhere)
      // (Offered only while they'll still be waiting when it runs out: taken after the hold, the pack already gone was set
      //  back at the meet.)
      const offer = Math.min(9, holding(q, t) - 1)
      Object.assign(dare, { slot: lead, kind: 'meet', until: performance.now() + offer * 1000, ring, sEnd, tx: pwhere.x + worldShift.x, tz: pwhere.z + worldShift.y })
      dare.dist = Math.hypot(dare.tx - me.x, dare.tz - me.z)
      for (const o of ring) dare.cool.set(o.pilot!.id, performance.now() + 120000)
      dareShow(lead.pilot!, `THE MEET · ${ring.length} RACERS · TO THE BEAM ${(dare.dist / 1000).toFixed(1)} KM`, 'RACE', offer)
      return
    }
    if (mach < 1.5 || s.mode !== 'route' || (q.crew !== 'courier' && q.crew !== 'wanderer' && q.crew !== 'legend') || dh > 600 || dv > 700) continue
    // Alongside: going much the same way.
    if (s.p.fwd.x * fwd.x + s.p.fwd.z * fwd.z < 0.6) continue
    const sNow = q.phase + t * q.speed - q.back, sEnd = sNow + 8000 + (q.id.length % 4) * 1000
    q.route.at(sEnd, pwhere)
    Object.assign(dare, { slot: s, kind: 'dash', until: performance.now() + 7000, sEnd, ring: [] as PilotSlot[], tx: pwhere.x + worldShift.x, tz: pwhere.z + worldShift.y })
    dare.dist = Math.hypot(dare.tx - me.x, dare.tz - me.z)
    dare.cool.set(q.id, performance.now() + 120000)
    dareShow(q, q.crew === 'legend' ? `CATCH ME IF YOU CAN · THE BEAM ${(dare.dist / 1000).toFixed(1)} KM` : `RACE YOU TO THE BEAM · ${(dare.dist / 1000).toFixed(1)} KM`, 'RACE')
    return
  }
}
function dareOff(): void { dare.slot = null; dare.ring = []; dare.pilots = []; $('#dare').classList.add('hide') }
function dareTake(): void {
  const s = dare.slot, q = s?.pilot
  if (!s || !q || q !== dare.pilots[0] || dare.ring.some((o, i) => o.pilot !== dare.pilots[i + 1])) return dareOff()
  const t = pilotClock(), el = $('#dash')
  if (dare.kind === 'style') {
    Object.assign(dash, { slot: s, kind: 'style', ring: [], t: 0, target: q.best ?? 10000, best: 0, shown: '' })
    style.restart()
    // (One line that reads: whose score, yours against it with a bar, the time left — "BEAT X TO BEAT 7,400 YOUR BEST 0"
    //  was garbled, and its clock counted up from 0:00 — the art critic.)
    el.innerHTML = `<b style="color:${colOf(q)}">${q.name} <em>${(q.best ?? 0).toLocaleString('en')}</em></b><span>YOU <em data-k="me"></em></span><span class="pbar"><span data-k="pb"></span></span><span class="gap" data-k="gap"></span><span class="clk" data-k="t"></span><button data-d="quit">QUIT<kbd>N</kbd></button>`
    dareOff(); el.classList.remove('hide'); document.body.classList.add('dashing'); flash('GO'); return
  }
  if (dare.kind === 'meet') {
    // The ring sets off from the meet together, now — off their schedule, round their loop.
    for (const o of dare.ring) { o.mode = 'run'; o.runS0 = o.pilot!.phase; o.runT0 = t; o.tgt = -1; pilotTell(o, { mode: 'run', s0: o.runS0, t0: t }) }
    Object.assign(dash, { slot: s, kind: 'meet', ring: [...dare.ring], tx: dare.tx, tz: dare.tz, sEnd: dare.sEnd, t: 0, shown: '', runT0: t })
    el.innerHTML = `<b>THE MEET</b><span>PLACE <em data-k="it"></em></span><span>TO THE BEAM <em data-k="me"></em></span><span class="gap" data-k="gap"></span><span class="clk" data-k="t"></span><button data-d="quit">QUIT<kbd>N</kbd></button>`
  } else {
    const sNow = q.phase + t * q.speed - q.back
    // (Its finish is the beam itself, on its route — the old one a guess from the straight distance, made after the 7 s
    //  offer: it flew past the beam with km still "left", or won short of it.) Too little of the way left: no race.
    if (dare.sEnd - sNow < 2500) { dareOff(); flash('TOO LATE', 'sect'); return }
    Object.assign(dash, { slot: s, kind: 'dash', ring: [], tx: dare.tx, tz: dare.tz, sNow, sEnd: dare.sEnd, t: 0, done: 0, shown: '' })
    el.innerHTML = `<b>TO THE BEAM</b><span>YOU <em data-k="me"></em></span><span style="color:${colOf(q)}">${q.name} <em data-k="it"></em></span><span class="gap" data-k="gap"></span><span class="clk" data-k="t"></span><button data-d="quit">QUIT<kbd>N</kbd></button>`
  }
  dareOff()
  beam.mesh.visible = true; beam.mat.uniforms.uC.value.setHex(q.paint.trim)
  el.classList.remove('hide'); $('#beamtag').style.setProperty('--c', colOf(q))
  document.body.classList.add('dashing')
  flash('GO')
}
/** A meet racer's way left to the beam (m). */
const ringLeft = (o: PilotSlot, t: number) => dash.sEnd - (o.runS0 + (t - o.runT0) * o.pilot!.speed - o.pilot!.back)
function dashSet(me: string, it: string, gap: string, up: boolean, frac = -1): void {
  const tt0 = dash.kind === 'style' ? Math.max(0, 60 - dash.t) : dash.t
  const c = `${Math.floor(tt0 / 60)}:${String(Math.floor(tt0 % 60)).padStart(2, '0')}${dash.kind === 'style' ? ' LEFT' : ''}`, sh = `${me}|${it}|${gap}|${c}|${up}|${frac.toFixed(2)}`
  if (sh === dash.shown) return
  dash.shown = sh; const el = $('#dash'), q = (k: string) => el.querySelector(`[data-k="${k}"]`) as HTMLElement | null
  const a = q('me'); if (a) a.textContent = me
  const b = q('it'); if (b) b.textContent = it
  const g = q('gap'); if (g) { g.textContent = gap; g.className = 'gap ' + (up ? 'up' : 'down') }
  const tt = q('t'); if (tt) tt.textContent = c
  const pb = q('pb'); if (pb && frac >= 0) pb.style.transform = `scaleX(${Math.min(1, frac).toFixed(3)})`
}
/** The dare on: a dash or the meet (you against them to the beam — they run their route, no faster for you, no slower),
 *  or a stunt crew's score (60 s to bank a chain past it). */
function dashStep(dt: number): void {
  const s = dash.slot
  if (!s) return
  const q = s.pilot
  if (!q || mode !== 'free' || replayOn) return dashEnd(null)
  // (Paused or away: the pilot runs on the wall clock while you're frozen — the dare is called off, not lost.)
  if (paused || document.hidden) { flash('DARE CALLED OFF', 'sect'); return dashEnd(null) }
  dash.t += dt
  const km = (v: number) => (v / 1000).toFixed(1) + ' KM'
  if (dash.kind === 'style') {
    const left = 60 - dash.t, now = Math.round(style.chain * style.mult)
    const top = Math.max(dash.best, now)
    dashSet(top.toLocaleString('en'), '', now > 0 && now > dash.best ? 'CHAIN ON' : '', now >= dash.target, top / Math.max(1, dash.target))
    // (Time up with a live chain already past it: theirs is beaten — it would only have banked 3 s later.)
    if (left <= 0) return dashEnd(now >= dash.target)
    return
  }
  const me = freeMe(), by = world.surfaceAt(dash.tx, dash.tz, 1e9)
  beam.mesh.position.set(dash.tx, by - 40, dash.tz); beam.mat.uniforms.uT.value = dash.t
  const t = pilotClock(), mine = Math.hypot(dash.tx - me.x, dash.tz - me.z)
  if (dash.kind === 'meet') {
    let ahead = 0, done = 0
    for (const o of dash.ring) { if (!o.pilot) continue; const l = ringLeft(o, t); if (l <= 0) done++; if (l < mine) ahead++ }
    dashSet(km(mine), `${ahead + 1} / ${dash.ring.length + 1}`, ahead === 0 ? 'LEADING' : `${ahead} AHEAD`, ahead === 0)
    if (mine < 180) return dashEnd(done === 0, done + 1)
  } else {
    const its = Math.max(0, dash.sEnd - (q.phase + t * q.speed - q.back)), lead = its - mine
    dashSet(km(mine), km(its), Math.abs(lead) < 50 ? 'LEVEL' : (lead > 0 ? 'AHEAD ' : 'BEHIND ') + km(Math.abs(lead)), lead >= 0)
    if (mine < 180) return dashEnd(true)
    if (its <= 0) return dashEnd(false)
  }
  if (dash.t > 150 || player.crashing) return dashEnd(false)
  // Where the beam is: a marker on screen (clamped to its edge when off it).
  tmp.set(dash.tx, Math.max(by, me.y) + 80, dash.tz).project(camera)
  const bt = $('#beamtag'), behind = tmp.z > 1 || tmp.z < -1
  let sx = tmp.x, sy = tmp.y; if (behind) { sx = -sx; sy = -1 }
  const k = Math.max(Math.abs(sx) / 0.92, Math.abs(sy) / 0.86, 1); sx /= k; sy /= k
  // (Written only when it moves a pixel or its distance changes.)
  const tf = `translate(${((sx + 1) / 2 * innerWidth).toFixed(0)}px, ${((1 - sy) / 2 * innerHeight).toFixed(0)}px) translate(-50%, -100%)`, kt = km(mine)
  if (bt.style.display !== 'block') bt.style.display = 'block'
  if (tf !== beamTf) { beamTf = tf; bt.style.transform = tf }
  if (kt !== beamKt) { beamKt = kt; (bt.children[1] as HTMLElement).textContent = kt }
}
function dashEnd(won: boolean | null, place = 0): void {
  const q = dash.slot?.pilot
  // The one you raced has its say about it.
  if (q && won !== null && dash.slot) { const L = won ? ['NOT BAD', 'REMATCH SOON', 'LUCKY', 'FAIR ENOUGH'] : ['TOO SLOW', 'NEXT TIME', 'SEE YOU THERE', 'KEEP PRACTISING']; dash.slot.say = L[Math.floor(Math.random() * L.length)]; dash.slot.sayT = 3.5 }
  if (q && won !== null) {
    if (dash.kind === 'meet') {
      for (const o of dash.ring) if (o.pilot) { const m = memOf(o.pilot); if (won) m.won++; else m.lost++ }
      flash(won ? 'YOU WIN THE MEET' : place ? `P${place} · THE MEET` : 'THE MEET IS THEIRS', 'sect')
    } else {
      const mem = memOf(q); if (won) mem.won++; else mem.lost++
      if (dash.kind === 'style') flash(won ? `YOU BEAT ${q.name}'S BEST` : `${q.name}'S BEST STANDS`, 'sect')
      else if (q.crew === 'legend' && won) { trophies[BIOME] = Date.now(); try { localStorage.setItem('dbu-trophies', JSON.stringify(trophies)) } catch { /* */ } flash('THE LEGEND · CAUGHT', 'sect') }
      else flash(won ? `YOU BEAT ${q.name}` : `${q.name} WINS`, 'sect')
    }
    memSave()
    if (won) sound.boostKick()
  }
  dash.slot = null; dash.ring = []; beam.mesh.visible = false; $('#dash').classList.add('hide'); $('#beamtag').style.display = 'none'
  document.body.classList.remove('dashing')
}
$('#dare').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; b.blur(); if (b.dataset.d === 'race') dareTake(); else { if (dare.slot?.pilot) dare.cool.set(dare.slot.pilot.id, performance.now() + 300000); dareOff() } })
$('#dash').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.d === 'quit') { b.blur(); dashEnd(false) } })

// ── pilots of the moment: storm chasers to an event, scavengers to a big wreck ──
let chasedEvent = ''
function chasersStep(): void {
  const k = wevents.kind
  if (mode !== 'free' || IN_SYSTEM || !k) return
  // (By its serial: keyed by its place, a sandstorm's moving front spawned three chasers a frame — 450 in 2 s.)
  const key = String(wevents.serial)
  if (key === chasedEvent || wevents.age > wevents.dur - 30) return
  chasedEvent = key
  const me = freeMe()
  // In a party the host sends them, from round its craft, made from the event's own number — every machine the same three.
  if (partyFree()) { if (party!.role === 'host') { const x = me.x - worldShift.x, z = me.z - worldShift.y; party!.sendEvent({ k: 'chasers', idx: wevents.clockIndex, x, z }); chasersSpawn(x, z, wevents.clockIndex) } return }
  chasersSpawn(me.x - worldShift.x, me.z - worldShift.y, null)
}
let chasersFor = ''
/** The host's chasers for event idx, from round (x, z) (absolute). */
function chasersHeard(e: { idx?: number; x?: number; z?: number }): void {
  if (mode !== 'free' || IN_SYSTEM || !wevents.kind || e.idx === undefined || e.idx !== wevents.clockIndex || e.x === undefined || e.z === undefined) return
  chasersSpawn(e.x, e.z, e.idx)
}
/** Three storm chasers from round (cx, cz) (absolute) to the running event; seed: the event's number in a party (every
 *  machine the same three), null alone. Once per event here (by this machine's own serial for it). */
function chasersSpawn(cx: number, cz: number, seed: number | null): void {
  const k = wevents.kind, key = String(wevents.serial)
  if (!k || chasersFor === key) return
  chasersFor = key
  let sd = ((seed ?? 0) * 2654435761 + 12345) >>> 0
  const R = seed !== null ? () => { sd = (sd + 0x6d2b79f5) >>> 0; let x = sd; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 } : Math.random
  const t = pilotClock(), ex = wevents.x - worldShift.x, ez = wevents.z - worldShift.y, air = k === 'lightning' || k === 'meteors' || k === 'aurora'
  for (let i = 0; i < 3; i++) {
    const a = R() * 6.283, sx = cx + Math.cos(a) * (2200 + R() * 1800), sz = cz + Math.sin(a) * (2200 + R() * 1800)
    const pts: [number, number][] = [[sx, sz], [(sx + ex) / 2 + (R() - 0.5) * 1500, (sz + ez) / 2 + (R() - 0.5) * 1500]]
    for (let j = 0; j < 5; j++) { const b = (j / 5) * 6.283 + i; pts.push([ex + Math.cos(b) * 2600, ez + Math.sin(b) * 2600]) }
    pmoment.push({ q: momentPilot('chaser', new Route(pts), 0, t, 340 * (3 + R() * 1.5), air, air ? 350 + R() * 400 : 3, MODELS.length, R), until: t + (wevents.dur - wevents.age), from: t })
  }
  pop(`STORM CHASERS · HEADING FOR THE ${EVENT_WORD[k]}`)
}
/** A big wreck in FREE ROAM: a few scavengers come (from ~6 s), circle it and pick it over for a minute. */
function scavengersAt(x: number, z: number): void {
  if (mode !== 'free' || IN_SYSTEM) return
  // The pilots who saw it react (on their tags).
  for (const s of pslots) if (s.pilot && s.sayT <= 0 && Math.hypot(s.p.pos.x - x, s.p.pos.z - z) < 2500) { const L = ['WHOA', 'YOU OK?', 'OUCH', 'THAT WAS BIG', 'NICE CRATER']; s.say = L[Math.floor(Math.random() * L.length)]; s.sayT = 3 }
  const cx = x - worldShift.x, cz = z - worldShift.y
  // In a party: the others told where (absolute) and with what seed — every machine the same three at your wreck.
  if (partyFree()) { const seed = (Math.random() * 1e9) | 0; party!.sendEvent({ k: 'scav', x: cx, z: cz, seed, at: pilotClock() }); scavengersSpawn(cx, cz, seed, pilotClock()) }
  else scavengersSpawn(cx, cz, null, pilotClock())
}
/** Three scavengers circling (cx, cz) (absolute) from t; seed: a party's (the same three everywhere), null alone. */
function scavengersSpawn(cx: number, cz: number, seed: number | null, t: number): void {
  let sd = ((seed ?? 0) + 0x9e3779b9) >>> 0
  const R = seed !== null ? () => { sd = (sd + 0x6d2b79f5) >>> 0; let x = sd; x = Math.imul(x ^ (x >>> 15), x | 1); x ^= x + Math.imul(x ^ (x >>> 7), x | 61); return ((x ^ (x >>> 14)) >>> 0) / 4294967296 } : Math.random
  for (let i = 0; i < 3; i++) {
    const r = 350 + R() * 250, pts: [number, number][] = []
    for (let j = 0; j < 6; j++) { const b = (j / 6) * 6.283; pts.push([cx + Math.cos(b) * r * (0.85 + R() * 0.3), cz + Math.sin(b) * r * (0.85 + R() * 0.3)]) }
    const route = new Route(pts)
    pmoment.push({ q: momentPilot('scavenger', route, R() * route.length, t, 340 * (0.45 + R() * 0.3), true, 60 + R() * 120, MODELS.length, R), until: t + 75, from: t + 6 + i * 1.5 })
  }
}
/** A party member's own strike or landing meteor, for the same event: shown here (absolute places → this world's). */
function evxHeard(e: { kind?: string; idx?: number; d?: number[] }): void {
  if (mode !== 'free' || IN_SYSTEM || !e.d || e.idx !== wevents.clockIndex) return
  if (e.kind === 'strike') wevents.remoteStrike(e.d[0] + worldShift.x, e.d[1] + worldShift.y, evCtx)
  else if (e.kind === 'meteor') wevents.remoteMeteor([e.d[0] + worldShift.x, e.d[1], e.d[2] + worldShift.y, ...e.d.slice(3)], evCtx)
}
/** A party member's big wreck: its scavengers here too (the same three, the same moment). */
function scavHeard(e: { x?: number; z?: number; seed?: number; at?: number }): void {
  if (mode !== 'free' || IN_SYSTEM || e.x === undefined || e.z === undefined || e.seed === undefined) return
  scavengersSpawn(e.x, e.z, e.seed, e.at ?? pilotClock())
}

// ── the PILOTS card (P or its button): who you've met, their crew, how they feel about you, last seen ──
/** How a pilot feels about you, in plain words, and its colour (good / bad / neutral). */
function moodOf(m: PilotMem): [string, string] {
  if (m.bumps > m.waves + 1) return ['ANGRY · YOU BUMPED THEM', 'bad']
  if (m.lost > m.won) return ['BEAT YOU · WANTS MORE', 'bad']
  if (m.won > m.lost) return ['YOU BEAT THEM · WANTS A REMATCH', 'good']
  if (m.waves > 0) return ['FRIENDLY', 'good']
  return ['MET', '']
}
function agoOf(ms: number): string { const m = Math.round((Date.now() - ms) / 60000); return m < 1 ? 'JUST NOW' : m < 60 ? `${m} MIN AGO` : m < 1440 ? `${Math.round(m / 60)} H AGO` : `${Math.round(m / 1440)} D AGO` }
function pilotsCard(open?: boolean): void {
  const el = $('#pcard'), on = open ?? el.classList.contains('hide')
  if (!on) { el.classList.add('hide'); return }
  const rows = Object.entries(pmem).filter(([k, m]) => k.startsWith(BIOME + ':') && m.name && m.last).sort((a, b) => b[1].last - a[1].last).slice(0, 14)
  const tr = trophies[BIOME] ? `<div class="trophy">THE LEGEND · CAUGHT ${agoOf(trophies[BIOME])}</div>` : ''
  el.innerHTML = `<div class="head"><b>PILOTS</b><span>${worldName()}</span><button data-p="close">CLOSE<kbd>P</kbd></button></div>${tr}`
    + (rows.length ? `<table><tr class="th"><td>PILOT</td><td>CREW</td><td>HOW THEY FEEL</td><td>YOU WON–LOST</td><td class="ago">LAST SEEN</td></tr>${rows.map(([, m]) => { const [w, c] = moodOf(m); return `<tr><td class="n">${m.name}</td><td>${crewWord(m.crew as Pilot['crew'])}</td><td class="mood ${c}">${w}</td><td>${m.won}–${m.lost}</td><td class="ago">${agoOf(m.last)}</td></tr>` }).join('')}</table>`
      : '<p>No one yet. Pilots live out here — fly alongside one, wave (V), pull up at a meet.</p>')
  el.classList.remove('hide')
}
$('#pcard').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.p === 'close') { b.blur(); pilotsCard(false) } })
/** The quiet chip: how many pilots are near, and the two buttons (WAVE, PILOTS). */
let pchipShown = ''
function pchipStep(): void {
  const on = mode === 'free' && !IN_SYSTEM && !replayOn
  let n = 0
  if (on) { const me = freeMe(); for (const s of pslots) if (s.pilot && s.p.pos.distanceTo(me) < 3000) n++ }
  const sh = on ? String(n) : ''
  if (sh === pchipShown) return
  pchipShown = sh; const el = $('#pchip')
  if (!on) { el.classList.add('hide'); pilotsCard(false); return }
  el.innerHTML = `<span>${n ? `PILOTS NEARBY · ${n}` : 'NO PILOTS NEAR'}</span><button data-p="wave">WAVE<kbd>V</kbd></button><button data-p="card">PILOTS<kbd>P</kbd></button>`
  el.classList.remove('hide')
}
$('#pchip').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; b.blur(); if (b.dataset.p === 'wave') pilotWave(); else pilotsCard() })

// ── living-world events: the event on, its chip (what, how far, which way, how long), its beam when marked ──
const eventBeam = (() => {
  const g = new THREE.CylinderGeometry(60, 60, 9000, 24, 1, true); g.translate(0, 4500, 0)
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uT: { value: 0 } },
    vertexShader: 'varying float vY; void main(){ vY = uv.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    // (Bright the whole way up — faded out above, its top was in the storm's cloud and its foot behind the mesas: nothing
    //  showed; drawn after the cloud's puffs so a storm doesn't swallow it.)
    fragmentShader: 'uniform float uT; varying float vY; void main(){ float a = (0.6 + 0.4 * (1.0 - vY)) * (0.75 + 0.25 * sin(uT * 2.5 + vY * 24.0)) * smoothstep(1.0, 0.92, vY); gl_FragColor = vec4(vec3(1.0, 0.8, 0.42) * a * 1.6, a); }' })
  const mesh = new THREE.Mesh(g, mat); mesh.visible = false; mesh.frustumCulled = false; mesh.renderOrder = 20; scene.add(mesh)
  return { mesh, mat }
})()
/** An event's strike or landing at (x, z): pilots within ~600 m jink away from it and shout (the events catch them too). */
function pilotsDodge(x: number, z: number): void {
  for (const s of pslots) {
    if (!s.pilot) continue
    const dx = s.p.pos.x - x, dz = s.p.pos.z - z, d = Math.hypot(dx, dz)
    if (d > 600 || s.jinkT > 0) continue
    // (jx, jz point the way it is pushed back from: it moves along −(jx, jz) — away from the hit.)
    s.jinkT = 0.9; s.jx = -dx / (d || 1); s.jz = -dz / (d || 1)
    if (s.sayT <= 0) { const L = ['WHOA!', 'CLOSE ONE', 'INCOMING!', 'MISSED ME']; s.say = L[Math.floor(Math.random() * L.length)]; s.sayT = 2.5 }
  }
}
/** An event's light on the craft and everything lit (wevents.light): the sun dimmed and the ambient tinted in the dust,
 *  under a storm's deck, in the ash, under an aurora — from the base each frame (worlds that set the sun themselves
 *  have already set it), restored once it's over. */
let evLightOn = false
/** The events' own update, ms per frame (the last 120 frames) — the evCpu test hook. */
const evMs: number[] = []
const evHemiC = new THREE.Color()
let evSunC0: THREE.Color | null = null, evGndC0: THREE.Color | null = null
/** Tests: override the event light's sky-reflection scale and tint amount. */
const evDbg: { env: number | null; k: number | null } = { env: null, k: null }
/** The craft's materials' own sky reflection (each its envMapIntensity), as built — dimmed with an event's light. */
const evEnvBase = new Map<THREE.Material, number>()
function craftEnvK(k: number): void {
  myCraft.root.traverse((o) => {
    const ms = (o as THREE.Mesh).material; if (!ms) return
    for (const mt of Array.isArray(ms) ? ms : [ms]) {
      const sm = mt as THREE.MeshStandardMaterial; if (sm.envMapIntensity === undefined) continue
      let b = evEnvBase.get(mt); if (b === undefined) { b = sm.envMapIntensity; evEnvBase.set(mt, b) }
      sm.envMapIntensity = b * k
    }
  })
  if (k >= 1) evEnvBase.clear()
}
function eventLight(): void {
  const L = wevents.light, active = mode === 'free' && !IN_SYSTEM && !replayOn && (L.sun < 0.999 || L.k > 0.001 || L.env < 0.999 || L.flash > 0.001)
  if (!active && !evLightOn) return
  // (The craft's sky reflection too: in the dust it kept the lavender day sky's sheen — "the hull reads cool lavender
  //  against ochre dust", the art critic; "crisp white highlights, pasted on", a first-time viewer.)
  craftEnvK(active ? (evDbg.env ?? L.env) : 1)
  if (sunBase < 0) sunBase = world.sunLight.intensity
  if (!hemiBase) hemiBase = world.hemi.color.clone()
  const own = BLACKI || !!groveShafts || CFOREST
  if (!own) world.sunLight.intensity = sunBase
  if (!BLACKI) world.hemi.color.copy(hemiBase)
  if (!evSunC0) { evSunC0 = world.sunLight.color.clone(); evGndC0 = world.hemi.groundColor.clone() }
  world.sunLight.color.copy(evSunC0); world.hemi.groundColor.copy(evGndC0!)
  // (The sun's colour and the light off the ground take its tint too: with the sky's alone the hull still read cool
  //  lavender in the ochre dust — the art critic.)
  // (A strike's flash on the craft too — 'the hills, trees and craft barely change', a first viewer.)
  // (Mostly through the sky light — the whole upper hull — and a little sun: the sun alone lit one white glint at the
  //  tail, read as engine glow — the art critic.)
  if (active) { const kk = evDbg.k ?? L.k; world.sunLight.intensity *= L.sun * (1 + 0.7 * L.flash); world.hemi.color.lerp(evHemiC.setRGB(L.r, L.g, L.b), kk); world.sunLight.color.lerp(evHemiC, kk * 0.6); world.hemi.groundColor.lerp(evHemiC, kk); if (L.flash > 0.001) world.hemi.color.multiplyScalar(1 + 2.6 * L.flash) }
  evLightOn = active
}
/** An event's hold on your craft this frame (wevents.push): its wind, buffeting and drag — on the ground through the craft's
 *  own physics (Player.ext*), in the air on its velocity — and a blast's kick once. (They were scenery: "a video playing,
 *  not a thing", the user.) */
function eventPush(dt: number): void {
  const P = wevents.push
  if (freeAir) {
    const v = flight.vel
    // (The flight keeps its own speed and bends its travel toward the nose: a push across you is a drift that the craft
    //  works back from; along you and the drag act on its speed.)
    if (P.ax || P.az || P.drag) { v.x += P.ax * dt; v.z += P.az * dt; flight.speed = Math.max(0, flight.speed + (P.ax * flight.fwd.x + P.az * flight.fwd.z) * dt - flight.speed * P.drag * dt) }
    // (Buffeting in the air: the nose and the craft knocked about — a shake and a jitter in its course.)
    // (Buffeting: the craft itself knocked in pitch and roll — a velocity jitter was reset away by the flight model.)
    if (P.turb > 0.02) { const tt = performance.now() / 1000, j = P.turb * dt; flight.buffet((Math.sin(tt * 7.3) + Math.sin(tt * 13.1) * 0.5) * 0.35 * j, (Math.sin(tt * 5.9 + 1) + Math.sin(tt * 11.7) * 0.6) * 0.6 * j); if (Math.random() < dt * 6) shake(0.05 + 0.12 * P.turb) }
    if (P.kx || P.kz) { v.x += P.kx; v.z += P.kz; v.y += Math.hypot(P.kx, P.kz) * 0.25 }
    // The wind is moving air: it carries you (a push the flight works back from drifted you ~7 m/s — unfelt).
    if (P.wx || P.wz) { flight.pos.x += P.wx * dt; flight.pos.z += P.wz * dt }
  } else {
    player.extAx = P.ax; player.extAz = P.az; player.extTurb = P.turb; player.extDrag = P.drag
    if (P.wx || P.wz) { player.pos.x += P.wx * dt; player.pos.z += P.wz * dt }
    if (P.kx || P.kz) player.setHorizontal(player.vel.x + P.kx, player.vel.z + P.kz)
  }
  P.kx = 0; P.kz = 0
}
/** The stereo pan of a world point (x, z) from the camera: −1 left … 1 right (thunder and blasts heard from where they are). */
const evPanDir = new THREE.Vector3()
function evPan(x: number, z: number): number { camera.getWorldDirection(evPanDir); const rx = x - camera.position.x, rz = z - camera.position.z, rl = Math.hypot(rx, rz) || 1; return Math.max(-1, Math.min(1, (rx * -evPanDir.z + rz * evPanDir.x) / rl)) }
let eventShown = '', evArrived = -1, evAnnounced = -1, evSoon = false
const EV_RISE: Record<string, string> = { sandstorm: 'A SANDSTORM IS RISING', meteors: 'A METEOR SHOWER IS STARTING', lightning: 'A STORM IS BREAKING', eruption: 'AN ERUPTION HAS BEGUN', aurora: 'AN AURORA STORM IS UP' }
const EV_ARRIVE: Record<string, string> = { sandstorm: 'INTO THE SANDSTORM', meteors: 'UNDER THE SHOWER', lightning: 'UNDER THE STORM', eruption: 'IN THE ASHFALL', aurora: 'BENEATH THE AURORA' }
const evParts = { arr: null as HTMLElement | null, dist: null as HTMLElement | null, left: null as HTMLElement | null, deg: NaN, dt: '', lt: '' }
const evCtx = { dt: 0, cam: camera.position, me: player.pos, anchor: new THREE.Vector2(), fwd: new THREE.Vector3(0, 0, 1), ground: (x: number, z: number) => groundH(x, z), hurt: (k: number) => { if (mode === 'free' && !replayOn) freeHurt(Math.round(18 + 50 * k)) }, thunder: (d: number, big: boolean, x: number, z: number) => sound.thunder(d, evPan(x, z), d < 600, big), boom: (d: number, s: number, x: number, z: number) => sound.explosion(d, s, evPan(x, z)),
  impact: (x: number, z: number) => pilotsDodge(x, z),
  scorch: (hp: number) => { if (mode === 'free' && !replayOn) freeHurt(hp) },
  // (In a party: a strike for you and a meteor coming down near you shown on the others' machines — absolute places.)
  share: (kind: 'strike' | 'meteor', d: number[]) => {
    if (!partyFree()) return
    const a = kind === 'strike' ? [d[0] - worldShift.x, d[1] - worldShift.y] : [d[0] - worldShift.x, d[1], d[2] - worldShift.y, ...d.slice(3)]
    party!.sendEvent({ k: 'evx', kind, idx: wevents.clockIndex, d: a.map((v) => Math.round(v * 100) / 100) })
  },
  amb: (r: number, h: number) => { sound.eventAmb(r, h); sound.dust(wevents.inDust) }, whoosh: (l: number, p: number) => sound.whoosh(l, p), jolt: (k: number) => { shake(k); input.rumble(Math.min(1, k * 2), Math.min(1, k * 1.5), 90 + k * 200) } }
function eventsStep(dt: number): void {
  // (Through a FREE ROAM replay too, in its replay mode: nothing of its own set off, the recorded ones again.)
  const on = mode === 'free' && !IN_SYSTEM
  wevents.replay = replayOn
  if (!on) { if (wevents.kind) wevents.stop(); wevents.clearScorch(); sound.shimmer(0); player.extAx = player.extAz = player.extTurb = player.extDrag = 0; eventBeam.mesh.visible = false; if (eventShown) { eventShown = ''; $('#event').classList.add('hide') } return }
  evCtx.dt = dt; evCtx.me = freeAir && !replayOn ? flight.pos : player.pos; wevents.lite = tier === 'low'
  camera.getWorldDirection(evCtx.fwd)
  // Where an event is placed from: you — or, in a party, a 30 km grid point (absolute) everyone near shares, so friends
  // flying together see the same event in the same place.
  if (party && party.role !== 'none') { const G = 30000; evCtx.anchor.set(Math.round((evCtx.me.x - worldShift.x) / G) * G + worldShift.x, Math.round((evCtx.me.z - worldShift.y) / G) * G + worldShift.y) }
  else evCtx.anchor.set(evCtx.me.x, evCtx.me.z)
  { const t0 = performance.now(); wevents.update(pilotClock(), evCtx); evMs.push(performance.now() - t0); if (evMs.length > 120) evMs.shift() }
  // (Not during a replay: its wind and blasts pushed your live craft — a 10 s replay in a sandstorm carried it ~1.3 km —
  //  the code critic.)
  if (replayOn) { wevents.push.kx = 0; wevents.push.kz = 0 } else eventPush(dt)
  const k = wevents.kind
  // Under an aurora storm: its shimmer, nearer the middle the clearer (it was the one silent event).
  sound.shimmer(k === 'aurora' ? (1 - THREE.MathUtils.smoothstep(wevents.edgeDist(evCtx.me.x, evCtx.me.z), 0, 12000)) * Math.min(1, wevents.age / 12, (wevents.dur - wevents.age) / 12) : 0)
  if (!k) {
    eventBeam.mesh.visible = false
    // Between events: a quiet line saying what's coming and when (from 3 minutes out).
    const nx = wevents.next(pilotClock())
    if (nx && nx.inS < 180) {
      const sh = `next|${nx.kind}|${Math.ceil(nx.inS / 10)}`
      if (sh !== eventShown) { eventShown = sh; const el = $('#event'); const r10 = Math.ceil(nx.inS / 10) * 10, mm = Math.floor(r10 / 60), ss = r10 % 60; el.innerHTML = `<i>NEXT</i><b class="soon">${EVENT_WORD[nx.kind]}</b><i>IN ${mm}:${String(ss).padStart(2, '0')}</i>`; el.classList.remove('hide'); el.classList.add('soon'); evSoon = true }
    } else if (eventShown) { eventShown = ''; $('#event').classList.add('hide') }
    return
  }
  if (evSoon) { evSoon = false; $('#event').classList.remove('soon') }
  // Begun: said once, in the feed with a soft cue (the chip alone could appear unnoticed).
  if (evAnnounced !== wevents.serial) { evAnnounced = wevents.serial; const dd = wevents.edgeDist(evCtx.me.x, evCtx.me.z); if (dd > 0) { pop(`${EV_RISE[k]} · ${(dd / 1000).toFixed(0)} KM`); sound.beep(false) } }
  const me = evCtx.me, dx = wevents.x - me.x, dz = wevents.z - me.z, d = wevents.edgeDist(me.x, me.z)
  // Arriving: a line, once an event (the moment you're in it).
  if (d <= 0 && evArrived !== wevents.serial) { evArrived = wevents.serial; flash(EV_ARRIVE[k], 'sect') }
  // Which way, against where the camera looks.
  camera.getWorldDirection(tmp3); const rel = Math.atan2(dx, dz) - Math.atan2(tmp3.x, tmp3.z)
  const left = Math.max(0, wevents.dur - wevents.age), mm = Math.floor(left / 60), ss = Math.floor(left % 60)
  // (Built once per event, mark and inside-or-out; then only its parts — rebuilt every frame, the MARK button was replaced
  //  between press and release and mouse clicks missed — the code critic.)
  const el = $('#event'), inside = d <= 0, shape = `${k}|${wevents.marked}|${inside}`
  if (shape !== eventShown) {
    eventShown = shape
    el.innerHTML = `<b>${EVENT_WORD[k]}</b>${inside ? '<span class="here">YOU\'RE IN IT</span>' : '<span class="arr">▲</span><span class="dist"></span>'}<i class="left"></i><button data-e="mark">${wevents.marked ? 'UNMARK' : 'MARK'}<kbd>M</kbd></button>`
    el.classList.remove('hide'); evParts.arr = el.querySelector('.arr'); evParts.dist = el.querySelector('.dist'); evParts.left = el.querySelector('.left'); evParts.deg = NaN; evParts.dt = ''; evParts.lt = ''
  }
  const deg = Math.round((-rel * 180 / Math.PI) / 5) * 5
  if (evParts.arr && deg !== evParts.deg) { evParts.deg = deg; evParts.arr.style.transform = `rotate(${deg}deg)` }
  const dtx = d < 1000 ? Math.round(d / 10) * 10 + ' M' : (d / 1000).toFixed(1) + ' KM'
  if (evParts.dist && dtx !== evParts.dt) { evParts.dt = dtx; evParts.dist.textContent = dtx }
  const ltx = `${mm}:${String(ss).padStart(2, '0')} LEFT`
  if (evParts.left && ltx !== evParts.lt) { evParts.lt = ltx; evParts.left.textContent = ltx }
  eventBeam.mesh.visible = wevents.marked && d > 1500
  // (Held at a readable width however far: 60 m across, at 13 km it was a hairline nobody saw — "MARK doesn't work".)
  if (eventBeam.mesh.visible) { const bd = Math.hypot(wevents.x - camera.position.x, wevents.z - camera.position.z), bk = Math.max(1, (bd * 0.006) / 60); eventBeam.mesh.scale.set(bk, 1 + bd / 30000, bk); eventBeam.mesh.position.set(wevents.x, groundH(wevents.x, wevents.z) - 60, wevents.z); eventBeam.mat.uniforms.uT.value += dt }
}
$('#repairbtn').addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); pressR() })
$('#event').addEventListener('click', (e) => { const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.e === 'mark') { b.blur(); wevents.marked = !wevents.marked; eventShown = '' } })

/** Drawn with the field: each held pilot's craft, and its tag within ~2 km. */
function pilotsDraw(dt: number): void {
  for (const s of pslots) {
    if (!s.pilot) continue
    const v = visuals.get(s.p)!
    if (!Number.isFinite(v.lastDust.x)) v.lastDust.copy(s.p.pos)
    drawRacer(s.p, 1, dt, false)
    project(proj.set(s.p.pos.x, s.p.pos.y + 5, s.p.pos.z))
    const d = s.p.pos.distanceTo(camera.position)
    // Those after you or with you keep their tag off screen too, at its edge (an escort out of view had no sign of it; a
    // chaser behind you none either — the art critic); a chaser's tag in red.
    const keep = (s.mode === 'chase' || s.mode === 'escort') && !photo.on
    let onScr = proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1
    // (Off to a side: kept in the screen's middle band — at 10% from the top an escort's line sat on the event and pilots
    //  chips.)
    if (keep && !onScr) { let sx = proj.x, sy = proj.y; const behind = proj.z > 1; if (behind) { sx = -sx; sy = -Math.abs(sy) - 0.5 } const k = Math.max(Math.abs(sx) / 0.9, Math.abs(sy) / 0.8, 1); proj.x = sx / k; proj.y = behind ? sy / k : THREE.MathUtils.clamp(sy / k, -0.3, 0.3); onScr = true }
    const show = onScr && (keep || (d > 30 && d < 2200)) && !photo.on
    s.tag.style.display = show ? 'block' : 'none'
    s.tag.classList.toggle('hot', s.mode === 'chase')
    // Its state on its tag: after you, with you, waving, waiting at the meet — or its crew.
    const q = s.pilot, st = s.sayT > 0 ? `“${s.say}”` : s.mode === 'chase' ? 'AFTER YOU' : s.mode === 'escort' ? 'WITH YOU' : s.waveT > 0 ? 'WAVES' : s.mode !== 'run' && holding(q, pilotClock()) > 0 ? 'AT THE MEET' : crewWord(q.crew)
    const lbl = `${q.name} · ${st}`
    if (show && lbl !== s.label) { s.label = lbl; (s.tag.firstChild as HTMLElement).textContent = lbl; s.tw = s.tag.offsetWidth }
    // (Its distance written only when the shown figure changes — to 10 m, 0.1 km: a text write a frame per tag restyles
    //  the page every frame, the costly thing on Firefox.)
    if (show) { const dt2 = d < 1000 ? `${Math.round(d / 10) * 10} M` : `${(d / 1000).toFixed(1)} KM`; if (dt2 !== s.dtxt) { s.dtxt = dt2; (s.tag.children[1] as HTMLElement).textContent = dt2 }
      // (All of it on screen: centred on an escort's edge point, a line it said ran half off the side.)
      const hw = s.tw * 0.5 + 10
      moveTag(s.tag, THREE.MathUtils.clamp((proj.x * 0.5 + 0.5) * innerWidth, hw, innerWidth - hw), (-proj.y * 0.5 + 0.5) * innerHeight) }
  }
}

// Your best run's ghost (every race mode): its own craft in your ship, see-through, never simulated.
const ghostP = new Player()
/** The ghost's look: ?gfx=0 the old one (A/B), else Craft.setGhost at this opacity (its rim adds to it at the edges). */
// (0.6: at 0.42 a hull mixed with the sand behind it — a dark-red LANCE still read pale pink; its far sides are hidden
//  now, so more of it can show.)
const GHOST_OLD = params.get('gfx') === '0', GHOST_ALPHA = 0.6
{
  const craft = new Craft(env, { ...PAINTS[0] }, shipPick)
  craft.root.visible = false
  scene.add(craft.root)
  const t = trails.add(40, new THREE.Color(0.5, 0.85, 1.3), true, 0.8)
  t.width = 0.4
  visuals.set(ghostP, { craft, trail: [t], vapour: [], lastDust: new THREE.Vector3(), sus: { y: 0, vy: 0, p: 0, vp: 0, lvy: 0, lsp: 0, air: false }, heading: 0, wasDead: false, wasHidden: false })
  // (One translucent body in its hull's own colours with a cool rim, its nearest surfaces only, no shadow — Craft.setGhost;
  //  online its ship and paint change too: ghostLook. ?gfx=0: the old look, every part a plain 0.3 copy, for A/B.)
  if (!GHOST_OLD) craft.setGhost(GHOST_ALPHA)
  else craft.root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined
    if (!m || Array.isArray(m)) return
    // (Its own materials: the ship's are shared with your craft.)
    const c = m.clone(); c.transparent = true; c.opacity = 0.3; c.depthWrite = false
    ;(o as THREE.Mesh).material = c
  })
}
/** Online (src/onlineui.ts): the ghost dressed as the run it plays — `code` its runner's ship as the board keeps it
 *  ('LANCE_3_7': model, body and trim palette indices; src/online.ts shipCode); null, or a model this build doesn't know,
 *  your own ship and paint (your best's ghost). Only on a change: every ship's geometry is in memory from the boot (all
 *  seven are primed for the fields), the see-through materials follow (Craft.setGhost), and the programs are warmed at
 *  once, so the race's GO waits on nothing. No number on a runner's fins (theirs isn't kept). */
let ghostLookKey = ''
function ghostLook(code: string | null): void {
  const sp = code ? parseShip(code) : null, m = sp ? (MODELS as readonly string[]).indexOf(sp.model) : -1
  const paint: Paint = sp && m >= 0 ? { body: BODY_COLORS[sp.body] ?? BODY_COLORS[0], trim: TRIM_COLORS[sp.trim] ?? TRIM_COLORS[0], number: '' } : { ...myPaint }
  const model = m >= 0 ? m : shipPick
  const key = `${model}|${paint.body}|${paint.trim}|${paint.number}|${paint.livery ?? 0}|${paint.finish ?? 0}|${paint.flame ?? 0}`
  if (key === ghostLookKey) return
  ghostLookKey = key
  const c = visuals.get(ghostP)!.craft
  c.setModel(model); c.setPaint(paint)
  const rt = renderer.getRenderTarget()
  try { renderer.setRenderTarget(post.target); renderer.compile(c.root, camera, scene) } catch { /* drawn on first use */ } finally { renderer.setRenderTarget(rt) }
}
let ghostLookT = 0
const ghostTag = document.createElement('div')
ghostTag.className = 'tag'
ghostTag.style.setProperty('--c', '#8fd8ff')
ghostTag.innerHTML = '<span>GHOST · BEST</span><i></i>'
$('#tags').appendChild(ghostTag)

/** A big wreck of yours (src/bigwreck.ts): through the slow motion the camera swings out wide — beside the impact and
 *  above it, the fireball, the wreck cartwheeling on and the column climbing all in frame — then eases back. */
let bigCamHud = false
const _losBuf: import('./world').Obstacle[] = []
/** Nothing in the way from a to b — the ground, a spire, a tower — but for its last stretch (the wreck's own smoke and
 *  the rock it hit). */
/** The forests' canopy over the ground (m): trees aren't obstacles, and MONSOON's crowns hid a wide shot's fireball. */
const CANOPY = BIOME === 'jungle' ? 75 : BIOME === 'forest' ? 40 : 6
function losClear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  for (let i = 1; i < 22; i++) {
    const u = i / 25, x = ax + (bx - ax) * u, y = ay + (by - ay) * u, z = az + (bz - az) * u
    if (y < groundH(x, z) + (u > 0.8 ? 6 : CANOPY)) return false
    const n = world.near(x, z, y, 6, _losBuf)
    for (let k = 0; k < n; k++) { const o = _losBuf[k]; if (Math.hypot(x - o.x, z - o.z) < o.cr + 6) return false }
  }
  return true
}
/** Where a wide shot of a wreck at (x, y, z) sits, from it (into `out`): the first place with a clear view — the big
 *  wreck's camera and the replay's. (dx, dz) the way it was going, `side` which side first. */
function widePlace(x: number, y: number, z: number, dx: number, dz: number, side: number, H: number, air: boolean, out: THREE.Vector3): void {
  // The first place with a clear view of it — off to either side, behind, high above; then the same nearer. (A fixed
  // place beside the impact sat behind a ridge in CINDER and among the towers in YAKOU: the wreck out of sight.)
  // In the city the street it came down first: low behind it, between the towers.
  const D = 220 + 480 * H, lx = x, ly = y + (air ? 0 : 60 + 160 * H), lz = z
  const rx = dz * side, rz = -dx * side
  // (Higher before nearer: in CINDER's canyon the near places put the camera inside the fireball.)
  const kinds: [number, number, number][] = BIOME === 'city'
    ? [[0, 1, 0.16], [0, 1, 0.4], [1, 0.35, 0.42], [-1, 0.35, 0.42], [0, 0.4, 1.1], [0, 0.25, 1.8]]
    : [[1, 0.35, 0.42], [-1, 0.35, 0.42], [0, 1, 0.45], [1, 0.3, 1.0], [-1, 0.3, 1.0], [0, 0.4, 1.1], [0, 0.25, 1.8], [0, 0.15, 2.6]]
  let found = false
  for (const s of [1, 0.7]) {
    for (const [r, bk, up] of kinds) {
      const px = x + (rx * r - dx * bk) * D * s, pz = z + (rz * r - dz * bk) * D * s
      const py = Math.max(groundH(px, pz) + Math.max(25, CANOPY * 1.6), y + up * D * s)
      // (Both the fire at the ground and the column over it in view: one point clear, a spire still hid the blast.)
      if (losClear(px, py, pz, lx, ly, lz) && (air || losClear(px, py, pz, x, y + 25, z))) { out.set(px - x, py - y, pz - z); found = true; break }
    }
    if (found) break
  }
  if (!found) out.set(-dx * D * 0.3, D * 1.3, -dz * D * 0.3)
}
const bigWreckCam = {
  t: -1, dur: 0, H: 0, side: 1,
  at: new THREE.Vector3(), dir: new THREE.Vector3(), pos: new THREE.Vector3(), look: new THREE.Vector3(),
  q: new THREE.Quaternion(), m: new THREE.Matrix4(), up: new THREE.Vector3(0, 1, 0),
  /** Where the camera sits for this one, from the impact (m). */
  off: new THREE.Vector3(),
  /** In the air (a craft blown apart flying): no column to frame — the fire streaking on along its path. */
  air: false, vel: new THREE.Vector3(),
  start(x: number, y: number, z: number, v: THREE.Vector3, H: number, air = false): void {
    this.t = 0; this.dur = 2.6 + 1.6 * H; this.H = H; this.at.set(x, y, z); this.air = air; this.vel.copy(v)
    this.dir.set(v.x, 0, v.z); if (this.dir.lengthSq() < 1) this.dir.set(0, 0, 1)
    this.dir.normalize(); this.side = Math.random() < 0.5 ? -1 : 1
    widePlace(x, y, z, this.dir.x, this.dir.z, this.side, H, air, this.off)
  },
  stop(): void { this.t = -1; this.k = 0 },
  apply(dt: number, wreck: THREE.Vector3): void {
    if (this.t < 0) return
    this.t += dt
    if (this.t > this.dur) { this.t = -1; this.k = 0; return }
    this.pos.copy(this.at).add(this.off)
    this.pos.y = Math.max(groundH(this.pos.x, this.pos.z) + 25, this.pos.y)
    if (this.air) this.look.copy(this.at).addScaledVector(this.vel, 0.25 * Math.min(1, this.t / 1.2))
    else { this.look.copy(this.at).lerp(wreck, 0.22); this.look.y += 60 + 160 * this.H }
    this.m.lookAt(this.pos, this.look, this.up); this.q.setFromRotationMatrix(this.m)
    const k = THREE.MathUtils.smoothstep(this.t, 0, 0.35) * (1 - THREE.MathUtils.smoothstep(this.t, this.dur - 0.7, this.dur))
    camera.position.lerp(this.pos, k); camera.quaternion.slerp(this.q, k)
    this.k = k
  },
  /** How far the wide shot is in (0–1): the speed streaks and blur fade, the HUD steps aside. */
  k: 0,
}

// ── your wake over the ground (src/scatter.ts WAKE_U): low and fast, the soft growth lies flat behind you ──
const wakePts: { x: number; z: number; t: number; w: number }[] = []
/** Tests: the wake's uniforms left as a test set them. */
let wakeHold = false
// The bolder wake (src/wakefx.ts): the streak pressed into the ground and the birds put up; off VERDANT's and MONSOON's
// rivers a rooster tail (FLASH FLOOD's water plume, src/wake.ts — its own instance where the world has none).
const STREAK_TINT: Partial<Record<Biome, [number, number, number]>> = { desert: [0.22, 0.1, 0.04], forest: [0.05, 0.07, 0.03], jungle: [0.04, 0.06, 0.03], ice: [0.5, 0.58, 0.7], lava: [0.04, 0.03, 0.03] }
const wakeFx = new WakeFx(BIOME, STREAK_TINT[BIOME] ?? [0.1, 0.1, 0.1])
scene.add(wakeFx.group)
const riverPlumes = !wakes && GREEN ? new WakePlumes(scene) : null
const riverCraft = [{ pos: player.pos, fwd: player.fwd, speed: 0, water: 0, airborne: false, dead: false }]
const wakeIn = { dt: 0, time: 0, on: false, pos: player.pos, fwd: player.fwd, right: player.right, vel: player.vel, mach: 0, agl: 0, w: 0, ground: (x: number, z: number) => groundH(x, z) }
/** Tests (ablation): ?nowalls — no sand walls off your wake. */
const NO_WALLS = new URLSearchParams(location.search).has('nowalls')
const STREAKS = false
let wakeLastT = 0, fxWarmed = false, repairBtnOn = false
const myWakeCol = new THREE.Color(1, 0.55, 0.25)
function wakeStep(): void {
  if (wakeHold) { WAKE_U.uWakeBox.value.set(-1e9, -1e9, 1e9, 1e9); return }
  {
    // (The replay too: visual only — the grass pressed and the sand thrown — and most of its sense of speed.)
    const live = (mode === 'race' || (mode === 'free' && !freeAir)) && !player.crashing && !player.dead && !IN_SYSTEM
    const low = live && player.agl < 30 && player.mach > 1.5
    Object.assign(wakeIn, { dt: Math.min(0.1, Math.max(0, time - wakeLastT)), time, on: low && BIOME !== 'city', mach: player.mach, agl: player.agl,
      w: (18 + 13 * Math.min(10, player.mach)) * (1 - 0.7 * Math.min(1, player.agl / 30)) })
    wakeLastT = time
    wakeFx.update(wakeIn)
    // Streaks: yours and the nearest of the field's low and fast (racers in a race; pilots on the ground in FREE ROAM).
    wakeFx.begin()
    // (Streaks off: two critic rounds found them invisible from the chase camera or "tape" on the ground.)
    if (STREAKS && BIOME !== 'city') {
      wakeFx.feed(player, wakeIn.on, player.pos, player.right, wakeIn.w, time, groundH, myWakeCol)
      // (No arrays a frame: the field walked in place.)
      let fed = 0
      const n = mode === 'race' ? race.racers.length : mode === 'free' ? pslots.length : 0
      for (let i = mode === 'race' ? 1 : 0; i < n && fed < 5; i++) {
        const p = mode === 'race' ? race.racers[i].p : pslots[i].pilot && !pslots[i].pilot!.air ? pslots[i].p : null
        if (!p) continue
        // (In the replay too — its dust wake is most of the sense of speed: "parked at Mach 5", the art critic.)
        const on = !p.crashing && !p.dead && p.agl < 30 && p.speed > 510 && p.pos.distanceToSquared(camera.position) < 2500 * 2500
        wakeFx.feed(p, on, p.pos, p.right, (18 + 13 * Math.min(10, p.speed / 340)) * (1 - 0.7 * Math.min(1, Math.max(0, p.agl) / 30)), time, groundH, rivalCols.get(p))
        if (on) fed++
      }
    }
    wakeFx.end(time)
    if (riverPlumes) {
      const rc = riverCraft[0], d = live ? riverDepth(player.pos.x, player.pos.z) : 0
      rc.speed = player.speed; rc.water = d > 0.35 ? d * 1.4 : 0; rc.airborne = player.agl > 9; rc.dead = !live
      riverPlumes.update(time, camera.position, riverCraft)
    }
  }
  while (wakePts.length && time - wakePts[0].t > 4.5) wakePts.shift()
  const live = (mode === 'race' || (mode === 'free' && !freeAir)) && !player.crashing && !player.dead
  if (live && player.agl < 30 && player.mach > 1.5) {
    // (Wider the faster, narrower the higher.)
    const w = (18 + 13 * Math.min(10, player.mach)) * (1 - 0.7 * Math.min(1, player.agl / 30))
    const last = wakePts[wakePts.length - 1]
    // (A respawn, back to the gate: a new path, not a line drawn across the map to it.)
    if (last && Math.hypot(player.pos.x - last.x, player.pos.z - last.z) > 600) wakePts.length = 0
    // (Spaced by the swath's width: every 60 m, at Mach 10 a point a frame, the 24 covered 0.4 s and the grass stood up
    //  long before its spring-back was done.)
    const gap = Math.hypot(player.pos.x - (last?.x ?? 0), player.pos.z - (last?.z ?? 0))
    if (!last || wakePts.length === 0 || gap > Math.max(60, w * 1.6) || (time - last.t > 0.12 && gap > 8)) {
      wakePts.push({ x: player.pos.x, z: player.pos.z, t: time, w })
      if (wakePts.length > WAKE_N) wakePts.shift()
    }
  }
  const U = WAKE_U.uWakeP.value
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity
  for (let i = 0; i < wakePts.length; i++) {
    const q = wakePts[i]; U[i].set(q.x, q.z, time - q.t, q.w)
    x0 = Math.min(x0, q.x - q.w); x1 = Math.max(x1, q.x + q.w); z0 = Math.min(z0, q.z - q.w); z1 = Math.max(z1, q.z + q.w)
  }
  WAKE_U.uWakeBox.value.set(x0, z0, x1, z1)
  WAKE_U.uWakeN.value = wakePts.length
}

// ── instant replay (T in a race): the last seconds again, through cinematic cameras (src/replay.ts) ──
const rbuf = new ReplayBuffer(), rcam = new ReplayCam()
let replayOn = false, rbufPs: Player[] = [], canRep = true
/** Which mode the record is of ('race' or 'free'): a record of one never played in the other. */
let rbufMode = ''
const _rq0 = new THREE.Quaternion(), _evc = { x: 0, z: 0 }
// (The weather event's strikes, bombs and meteors, logged as they go off in FREE ROAM — set off again in its replay.)
wevents.onSpawn = (k, d) => { if (!replayOn && mode === 'free' && rbufMode === 'free') rbuf.event(0, 'wx', [k, ...d]) }
const rp = { evX: 0, evZ: 0, airWas: false, flQ: new THREE.Quaternion(), flPQ: new THREE.Quaternion(), s: 0, start: 0, end: 0, hold: false, evI: 0, endT: 0, sub: 0, cued: -1, fovWas: 70, overWas: false, live: [] as Record<string, unknown>[], rec: null as MediaRecorder | null, chunks: [] as Blob[], clipBytes: 0 }
/** Each racing step, every racer's state into the record (from the grid on, a fresh record). */
function recordStep(): void {
  if (replayOn) return
  // (Held 3 s past your finish: T on the results shows the finish, not you cruising on after it.)
  const me = race.racers[0]
  if (me.finished && race.clock - me.finishTime > 3) return
  if (race.state === 'grid' || rbufMode !== 'race' || rbufPs.length !== race.racers.length) { rbuf.reset(race.racers.length); rbufPs = race.racers.map((r) => r.p); rbufMode = 'race'; if (race.state === 'grid') return }
  rbuf.record(rbufPs)
}
/** FREE ROAM (2026-12-20 — the user picked "replay everywhere"): you, on the ground or flying (the flight's attitude — the
 *  craft is posed by it up there), and where the weather event's centre stood; its strikes, bombs and meteors are logged
 *  as they go off (wevents.onSpawn) and set off again in the replay. The pilots aren't in it (they're hidden). */
/** HUNT: you (flying — the flight's attitude) and everything combat draws, each step; every explosion logged as it goes
 *  off (fx.explosion, wrapped below) and set off again in the replay. */
function recordHunt(): void {
  if (replayOn) return
  const B = combat.blobSize
  if (rbufMode !== 'hunt' || rbufPs.length !== 1 || rbufPs[0] !== player) { rbuf.reset(1, B); rbufPs = [player]; rbufMode = 'hunt' }
  rbuf.record(rbufPs, () => (player.dead ? null : flight.quat), 0, 0, (o, k) => combat.capture(o, k))
}
/** Positions in a combat capture (9 floats each, x at 2, z at 4) moved by a rebase. */
function combatBlobShift(o: Float32Array, k: number, n: number, dx: number, dz: number): void { for (let i = 0; i < n; i += 9) { o[k + i + 2] += dx; o[k + i + 4] += dz } }
let huntLive: Float32Array | null = null
function recordFree(): void {
  if (replayOn) return
  if (rbufMode !== 'free' || rbufPs.length !== 1 || rbufPs[0] !== player) { rbuf.reset(1); rbufPs = [player]; rbufMode = 'free' }
  rbuf.record(rbufPs, (i) => (i === 0 && freeAir && freeWreckT <= 0 ? flight.quat : null), wevents.kind ? wevents.x : NaN, wevents.kind ? wevents.z : NaN)
}
/** A ground race of your own, with something to show. (Not a party's: its clock runs on for everyone.) */
function replayCan(): boolean {
  if (net || photo.on || rbuf.count <= 120) return false
  if (mode === 'race') return !race.isAir && rbufMode === 'race' && rbufPs.length === race.racers.length
  if (mode === 'hunt') return rbufMode === 'hunt' && rbufPs[0] === player
  return mode === 'free' && !system && !IN_SYSTEM && rbufMode === 'free' && rbufPs[0] === player
}
/** How fast the replay runs: slow round a crash, held when paused. */
function replayRate(): number {
  if (rp.hold) return 0
  let k = rcam.slow
  for (const e of rbuf.events) if (e.kind === 'crash') { const d = (rp.s - e.step) * STEP; if (d > -0.5 && d < 1.8) k = Math.min(k, THREE.MathUtils.lerp(0.3, 1, THREE.MathUtils.smoothstep(Math.abs(d - 0.5), 0.6, 1.3))) }
  return k
}
/** The replay from its first moment: the fire there was cleared, every crash's to come again. */
/** The spires broken in the record: standing before their crash (`at` the replay's step; −1: all hidden again). */
function replaySpires(at: number): void {
  world.finishTopples(false)
  for (const e of rbuf.events) if (e.kind === 'crash' && (e.a[11] ?? -1) >= 0) world.showBroken(e.a[11], at >= 0 && e.step > at)
}
function replayRewind(): void {
  fx.clear(); bigWrecks.clear(); wreckage.clear(); wakeFx.clear(); blasts.length = 0
  replaySpires(rp.start)
  for (let k = fires.length - 1; k >= 0; k--) if (!fires[k].pin) fires.splice(k, 1)
  wevents.clearTransient()
  rp.s = rp.start; rp.endT = 0; rp.cued = -1; rp.evI = rbuf.events.findIndex((e) => e.step >= rp.s); if (rp.evI < 0) rp.evI = rbuf.events.length
  rbufPs.forEach((p, k) => { replayApply(k, p); const v = visuals.get(p); if (v) { pieces.clear(v.craft); v.craft.setGone(0); for (const t of v.trail) t.reset(); v.wasDead = p.dead } })
  rcam.cut('chase')
}
/** Racer k to the replay's moment; in FREE ROAM, flying or not and the flight's attitude too (the craft's pose up there). */
function replayApply(k: number, p: Player): void {
  const fl = rbuf.apply(k, rp.s, p, k === 0 && rbufMode !== 'race' ? _rq0 : undefined)
  if (k === 0 && rbufMode === 'free') { freeAir = fl; if (fl) { flight.quat.copy(_rq0); flight.prevQuat.copy(_rq0) } }
  if (k === 0 && rbufMode === 'hunt') { if (fl) { flight.quat.copy(_rq0); flight.prevQuat.copy(_rq0) } rbuf.blobAt(rp.s, (o, kk) => combat.restore(o, kk)) }
}
function instantReplay(): void {
  if (replayOn || !replayCan()) return
  bigWreckCam.stop()
  // (Begun in slow motion — a crash's, the likeliest moment for it — the muffle stayed on the rest of the race.)
  if (slowmoT > 0 || hitstop > 0) sound.slowmo(0)
  rp.live = rbufPs.map((p) => snapObj(p))
  rp.airWas = freeAir; rp.flQ.copy(flight.quat); rp.flPQ.copy(flight.prevQuat); rp.evX = wevents.x; rp.evZ = wevents.z
  if (rbufMode === 'hunt') { if (!huntLive || huntLive.length !== combat.blobSize) huntLive = new Float32Array(combat.blobSize); combat.capture(huntLive, 0) }
  rp.end = rbuf.stepNo - 1; rp.start = Math.max(rbuf.oldest(), rp.end - 600)
  rp.hold = false; rp.sub = 0; rcam.auto = true
  rp.overWas = !$('#over').classList.contains('hide'); if (rp.overWas) { leaveResults(); $('#over').classList.add('hide') }
  rp.fovWas = camera.fov; camera.fov = 62; camera.updateProjectionMatrix()
  replayOn = true
  document.body.classList.add('replay'); replayBar()
  replayRewind()
}
/** Leaving the replay without going back to the race (a new race, the menu, another mode): its state dropped, nothing
 *  restored — restored, the old race's racers were copied into the new one and its results shown over the title. */
function cancelReplay(): void {
  if (!replayOn) return
  if (rp.rec) { rp.rec.stop(); rp.rec = null }
  replayOn = false
  replaySpires(-1)
  if (rbufMode === 'free') { freeAir = rp.airWas; flight.quat.copy(rp.flQ); flight.prevQuat.copy(rp.flPQ); wevents.x = rp.evX; wevents.z = rp.evZ }
  if (rbufMode === 'hunt') { flight.quat.copy(rp.flQ); flight.prevQuat.copy(rp.flPQ); if (huntLive) combat.restore(huntLive, 0) }
  combat.minSizeFrom = null
  camera.fov = rp.fovWas; camera.updateProjectionMatrix()
  document.body.classList.remove('replay'); $('#replaybar').classList.add('hide'); $('#replaytop').classList.add('hide')
}
/** Every mode's start and the menu: no replay, no wide shot, no dare or dash, no big wreck's fire left behind. */
function leaveMoment(): void {
  cancelReplay(); bigWreckCam.stop(); bigWrecks.clear(); wakeFx.clear()
  // (A new session's record from nothing: back in HUNT or FREE ROAM, T early on played the last session's tail.)
  rbufMode = ''
  warden.on = false
  if (dare.slot) dareOff()
  if (dash.slot) dashEnd(null)
}
function endInstantReplay(): void {
  if (!replayOn) return
  if (rp.rec) { rp.rec.stop(); rp.rec = null }
  replayOn = false
  rbufPs.forEach((p, k) => { restoreObj(p, rp.live[k]); const v = visuals.get(p); if (v) { for (const t of v.trail) t.reset(); v.wasDead = p.dead } })
  replaySpires(-1)
  if (rbufMode === 'free') { freeAir = rp.airWas; flight.quat.copy(rp.flQ); flight.prevQuat.copy(rp.flPQ); wevents.clearTransient(); wevents.x = rp.evX; wevents.z = rp.evZ; if (freeAir) fcam.snap() }
  if (rbufMode === 'hunt') { flight.quat.copy(rp.flQ); flight.prevQuat.copy(rp.flPQ); if (huntLive) combat.restore(huntLive, 0); fcam.snap() }
  combat.minSizeFrom = null
  camera.fov = rp.fovWas; camera.updateProjectionMatrix(); cam.snap(player.heading)
  document.body.classList.remove('replay'); $('#replaybar').classList.add('hide'); $('#replaytop').classList.add('hide')
  if (rp.overWas) $('#over').classList.remove('hide')
  input.consume()
}
/** Online, SAVE INPUTS is the replay screen's (the approved results card has R / B / Esc only): offered there when the
 *  replay came from a race's results that offered it (a finished race, not buried, its inputs recorded), I its key. */
const inputsOffered = (): boolean => !!OUI && mode === 'race' && rp.overWas && !($('#dl-inputs') as HTMLAnchorElement).hidden
/** The bar at the foot of the replay: what it is, whom it follows, and its controls as buttons (the keys beside them). */
function replayBar(): void {
  const who = rbufMode === 'race' ? (race.racers[rp.sub]?.name ?? '') : 'YOU'
  const top = $('#replaytop'), bar = $('#replaybar')
  top.classList.remove('hide'); bar.classList.remove('hide')
  // (The letterbox: the tag, whom it follows and through which camera, the time; below, the timeline and the controls —
  //  the user: "ui pieces and buttons very weird".)
  top.innerHTML = `<span class="bug${rp.rec ? ' rec' : ''}">${rp.rec ? 'REC' : 'REPLAY'}</span><span class="who">${who === 'YOU' || rp.sub === 0 ? 'YOU' : who}</span>`
    + `<span class="cam"><span class="camname">${SHOT_WORD[rcam.kind]}</span> CAM</span><span class="tt"></span>`
  const span = Math.max(1, rp.end - rp.start)
  const marks = rbuf.events.filter((e) => e.kind === 'crash' && e.step >= rp.start && e.step <= rp.end).map((e) => `<i style="left:${(((e.step - rp.start) / span) * 100).toFixed(1)}%"></i>`).join('')
  bar.innerHTML = `<div class="tl"><span class="fill"></span>${marks}<span class="head"></span></div><div class="ctl">`
    + `<div class="grp"><button data-r="back2"><span class="kc">←</span>BACK 2 S</button><button data-r="hold"><span class="kc">SPACE</span>${rp.hold ? 'PLAY' : 'PAUSE'}</button></div>`
    + `<div class="grp"><button data-r="cam"><span class="kc">C</span>CAMERA</button><button data-r="who"><span class="kc">TAB</span>NEXT SHIP</button></div>`
    + `<div class="grp">${inputsOffered() ? '<button data-r="inputs" title="This run\'s inputs as a replay file: SETTINGS · REPLAY A RUN plays it"><span class="kc ki">I</span>SAVE INPUTS<span class="rh">· RUN FILE</span></button>' : ''}<button data-r="save"${rp.rec ? ' class="rec"' : ''}><span class="kc">S</span>${rp.rec ? 'RECORDING' : 'SAVE CLIP'}</button><button data-r="back" class="pri"><span class="kc">T</span>BACK TO RACE</button></div></div>`
  replayShotShown = rcam.kind
}
const SHOT_WORD: Record<string, string> = { chase: 'CHASE', low: 'LOW', side: 'SIDE', front: 'AHEAD', drone: 'DRONE', flyby: 'FLYBY', wide: 'WIDE', boom: 'ZOOM' }
let replayShotShown = ''
/** The replay to step `s` (its record's): the racers there, the crashes before it taken as done. */
function replaySeek(s: number): void {
  // (Back: the fire and wreckage cleared as a rewind does — seeking before a crash set it off again on its own fire.)
  replaySpires(Math.max(rp.start, Math.min(rp.end, s)))
  if (s < rp.s) { wevents.clearTransient(); fx.clear(); bigWrecks.clear(); wreckage.clear(); wakeFx.clear(); blasts.length = 0; for (let k = fires.length - 1; k >= 0; k--) if (!fires[k].pin) fires.splice(k, 1) }
  rp.s = Math.max(rp.start, Math.min(rp.end, s)); rp.cued = rp.s; rp.endT = 0
  rp.evI = rbuf.events.findIndex((e) => e.step > rp.s); if (rp.evI < 0) rp.evI = rbuf.events.length
  rbufPs.forEach((p, k) => { replayApply(k, p); const v = visuals.get(p); if (v) { for (const t of v.trail) t.reset(); v.wasDead = p.dead } })
  rcam.cut(rcam.kind === 'wide' ? 'chase' : rcam.kind)
}
/** The replay's controls, by key or by its bar's buttons. */
function replayDo(what: string): void {
  if (!replayOn) return
  if (what === 'back2') replaySeek(rp.s - 120)
  else if (what === 'back') endInstantReplay()
  else if (what === 'cam') { rcam.auto = false; rcam.cut() }
  else if (what === 'who') { rp.sub = (rp.sub + 1) % Math.max(1, rbufPs.length); rcam.cut(rcam.kind); replayBar() }
  else if (what === 'hold') { rp.hold = !rp.hold; replayBar() }
  else if (what === 'save') replaySave()
  else if (what === 'inputs') { if (inputsOffered()) inputsToast(downloadRun()) }
}
$('#replaybar').addEventListener('click', (e) => {
  const tl = (e.target as HTMLElement).closest('.tl') as HTMLElement | null
  if (tl && replayOn) { const rc = tl.getBoundingClientRect(); replaySeek(rp.start + ((e.clientX - rc.left) / Math.max(1, rc.width)) * (rp.end - rp.start)); return }
  const b = (e.target as HTMLElement).closest('button'); if (b?.dataset.r) { b.blur(); replayDo(b.dataset.r) }
})
$('#replaybtn').addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); if ((mode === 'race' || mode === 'free' || mode === 'hunt') && !paused) instantReplay() })
$('#b-replay').addEventListener('click', (e) => { (e.currentTarget as HTMLElement).blur(); instantReplay() })
/** Each frame of the replay: the racers where they were, the crashes' fire at their moments. */
function replayFrame(rate: number): void {
  rp.s = Math.min(rp.end, rp.s + rate)
  {
    const bar = $('#replaybar'), u = (rp.s - rp.start) / Math.max(1, rp.end - rp.start)
    const fill = bar.querySelector('.fill') as HTMLElement | null, head = bar.querySelector('.head') as HTMLElement | null
    if (fill) fill.style.transform = `scaleX(${u.toFixed(4)})`
    if (head) head.style.left = `${(u * 100).toFixed(2)}%`
    // (The seconds into it, of how many.)
    const tt2 = $('#replaytop').querySelector('.tt') as HTMLElement | null
    if (tt2) { const tx = `${((rp.s - rp.start) * STEP).toFixed(1)} / ${((rp.end - rp.start) * STEP).toFixed(1)}`; if (tt2.dataset.t !== tx) { tt2.dataset.t = tx; tt2.innerHTML = `${tx}<small>S</small>` } }
    if (rcam.kind !== replayShotShown) { replayShotShown = rcam.kind; const cn = $('#replaytop').querySelector('.camname'); if (cn) cn.textContent = SHOT_WORD[rcam.kind] }
  }
  // The director: a crash coming (within ~0.4 s) — the wide shot of it, on the one crashing, from a place that sees it.
  // (Only the ship followed, or one crashing near it — every rival's crash took the replay off to a stranger's wreck
  //  kilometres away, and the wide shot, placed by the big-wreck rule ~1 km off, showed empty desert: the user, "EXTREMELY
  //  BAD".)
  for (const e of rbuf.events) {
    // (A camera you picked (C) is kept: the director only cuts on auto.)
    if (!rcam.auto || e.kind !== 'crash' || e.step <= rp.cued || e.step < rp.s || e.step > rp.s + 26) continue
    const a = e.a, sp0 = rbufPs[rp.sub]
    if (e.ri !== rp.sub && (!sp0 || Math.hypot(a[2] - sp0.pos.x, a[4] - sp0.pos.z) > 500)) continue
    rp.cued = e.step
    const H = hugeOf(a[10]), dl = Math.hypot(a[7], a[9]) || 1
    rp.sub = e.ri; rcam.crash(tmp.set(a[2], a[3], a[4]), a[7] / dl, a[9] / dl, H); replayBar()
    break
  }
  rbufPs.forEach((p, k) => replayApply(k, p))
  if (rbufMode === 'free' && wevents.kind) { rbuf.evAt(rp.s, _evc); if (Number.isFinite(_evc.x) && Number.isFinite(_evc.z)) { wevents.x = _evc.x; wevents.z = _evc.z } }
  const ev = rbuf.events
  while (rp.evI < ev.length && ev[rp.evI].step <= rp.s) {
    const e = ev[rp.evI++]
    if (e.kind === 'wx') {
      if (e.a[0] === 10) {
        fxExplosion(e.a[1], e.a[2], e.a[3], e.a[4], e.a[5], e.a[6], e.a[7])
        // (A kill near the one followed: the camera turns to it — HUNT's replay showed none of the hunt.)
        const sp1 = rbufPs[rp.sub]
        const db = sp1 ? Math.hypot(e.a[1] - sp1.pos.x, e.a[2] - sp1.pos.y, e.a[3] - sp1.pos.z) : 1e9
        // (Not one on the ship itself: a ZOOM on your own ship from above, no kill in it — the art critic.)
        if (rcam.auto && db > 80 && db < 1400) rcam.boom(tmp2.set(e.a[1], e.a[2], e.a[3]), camera)
      } else wevents.replaySpawn(e.a[0], e.a.slice(1), evCtx)
      continue
    }
    const r = race.racers.find((x) => x.p === rbufPs[e.ri])
    if (!r) continue
    // (Yours sized as it was live — for a camera this close: at a rival's full size it whited the whole frame out.)
    if (e.kind === 'crash') {
      const a = e.a; r.p.crashVel.set(a[7], a[8], a[9]); r.p.crashSpeed = a[10]; crashFx(r, e.ri, r.p === player, a[0], !!a[1], a[2], a[3], a[4], a[5], a[6]); if (e.ri === rp.sub) rcam.crashHit()
      // (The spire it broke: falling again — before, the replay showed the wreck hitting nothing, the spire already gone.)
      const fi = a[11] ?? -1, it = fi >= 0 ? world.fixedAt(fi) : undefined
      if (it) { const g = groundH(it.x, it.z); spireShatter(it.x, g + it.h * 0.15, it.z, a[7] * 0.4, a[9] * 0.4, 14, it.r); world.topple(fi, a[7], a[9], THREE.MathUtils.clamp(Math.hypot(a[7], a[9]) / 8000, 0.06, 0.25), (lx, ly, lz) => spireLand(lx, ly, lz, it.r, it.h)) }
    }
    else bounceFx(r, e.ri, false, e.a[0])
  }
}
/** S in the replay: from its start again, recorded (the canvas only — no HUD), saved as a video at its end. */
function replaySave(): void {
  if (rp.rec || typeof MediaRecorder === 'undefined') return
  const stream = canvas.captureStream(60)
  const mime = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'].find((t) => MediaRecorder.isTypeSupported(t)) ?? ''
  const rec = new MediaRecorder(stream, mime ? { mimeType: mime, videoBitsPerSecond: 16e6 } : undefined)
  rp.chunks = []
  rec.ondataavailable = (e) => { if (e.data.size) rp.chunks.push(e.data) }
  rec.onstop = () => {
    stream.getTracks().forEach((t) => t.stop())
    const blob = new Blob(rp.chunks, { type: mime || 'video/webm' }); rp.clipBytes = blob.size
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    const d = new Date(), two = (n: number) => String(n).padStart(2, '0')
    a.download = `dbu-${course.def.id}-${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}${two(d.getSeconds())}.${mime.includes('mp4') ? 'mp4' : 'webm'}`
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  }
  rp.hold = false
  replayRewind()
  rec.start(250); rp.rec = rec
  replayBar()
}

// ── wrecks: every racer's crash and every bounce of it ──
function wireRacer(r: Racer, i: number): void {
  const mine = r.p === player
  r.p.onCrashStart = (sev, destroyed, x, y, z, nx, nz) => {
    // (A tip about sliding or slipstreams over a wreck: gone.)
    if (!r.ai) tips.hide()
    // A spire it broke goes for everyone, seen or not (the race goes on without it).
    if (r.p.hitFixed >= 0) spireBroken(r.p.hitFixed, r.p)
    // (Instant replay: the crash kept, its fire set off again at its moment — src/replay.ts.)
    if (!replayOn) rbuf.event(i, 'crash', [sev, destroyed ? 1 : 0, x, y, z, nx, nz, r.p.crashVel.x, r.p.crashVel.y, r.p.crashVel.z, r.p.crashSpeed, r.p.hitFixed])
    crashFx(r, i, mine, sev, destroyed, x, y, z, nx, nz)
    const H = hugeOf(r.p.crashSpeed)
    if (!mine) return
    hitstop = 0.09 + H * 0.05
    slowmoT = 1.1 + H * 1.6
    repairBuild = REPAIR_BUILD; repairAuto = autoAfter(slowmoT, hitstop)
    repairLock = REPAIR_LOOK; repairReq = false; repairSince = 0; repairHinted = false
    flash(destroyed ? 'DESTROYED' : 'WRECKED')
    if (H > 0.2) bigWreckCam.start(x, y, z, r.p.vel, H)
    white = Math.max(white, H * 0.3)
    sound.slowmo(1)
    shake(1)
    damageFlash = 1
    impactPulse = 1
    input.rumble(1, 1, 700)
  }
  r.p.onBounce = (impact) => {
    if (!replayOn) rbuf.event(i, 'bounce', [impact])
    bounceFx(r, i, mine, impact)
  }
}
/** What a crash looks like and sounds like — the live one and the replay's (`mine`: yours, from the chase camera). */
function crashFx(r: Racer, i: number, mine: boolean, sev: number, destroyed: boolean, x: number, y: number, z: number, nx: number, nz: number): void {
  const paint = PAINTS[i]
  const dist = camera.position.distanceTo(r.p.pos)
  // How big (0–1, Mach 2.5 → 10): a fast one is an event seen from far off — its column, dust wall, shock bubble and
  // crater (src/bigwreck.ts), a fireball sized to it, debris flung for a kilometre, a fire trail, the boom arriving late.
  const H = hugeOf(r.p.crashSpeed)
  if (H > 0.02 && dist < 3000 + 12000 * H) {
    bigWrecks.add(x, y, z, H, r.p.crashVel.x, r.p.crashVel.z)
    if (mine && H > 0.25 && !replayOn) scavengersAt(x, z)
    if (dist > 400) { const vol = Math.min(1.5, sev) + H; setTimeout(() => sound.wreck(vol, dist), dist / 0.34) }
    if (dist < 6000) addCrater(x, z, 18 + 42 * H)
  }
  if (dist > 3000) return
  if (dist < 1500) tearHull(r.p, sev, nx, nz, destroyed)
  // Everything goes the way the wreck goes: its pieces, sparks and fire carry its velocity after the hit (they
  // carried the speed before it — a Mach 10 hit sent the debris off at Mach 10 while the wreck stopped short).
  const v = r.p.crashVel
  sparks(x, y, z, v, Math.round(40 + sev * 60), 1.4)
  wreckage.burst(r.p.pos.x, r.p.pos.y, r.p.pos.z, v.x, v.y, v.z, Math.round(12 + sev * 12 + H * 80), 60 + sev * 40 + H * 260, paint.body, paint.trim)
  fx.dust(x, y - 2, z, nx * 50 + v.x * 0.3, nz * 50 + v.z * 0.3, Math.round(18 + sev * 20), 14 + sev * 10, 40)
  // (Your own: smaller — right in front of the chase camera it whited the whole screen out.)
  // (A big one gets the wide shot — bigWreckCam — so yours can be as big as anyone's.)
  const ek = mine ? THREE.MathUtils.lerp(0.28, 0.55, Math.min(1, H * 2.5)) : 1
  fx.explosion(x, y, z, v.x * 0.5, 10, v.z * 0.5, (destroyed ? 2.4 : 1 + sev * 0.5) * ek * (1 + H * 0.8))
  fx.explosion(x + nx * 6, y + 4, z + nz * 6, v.x * 0.7, 20, v.z * 0.7, 0.8 * ek)
  // Not one blast: the fuel goes up in a few more over the next second and a half, on the wreck as it goes,
  // and where it hit keeps burning.
  for (let k = 0; k < 1 + Math.min(3, Math.round(sev)) + Math.round(H * 4); k++) blasts.push({ t: 0.22 + k * 0.38 + Math.random() * 0.2, p: r.p, k: (0.55 + Math.random() * 0.35) * (mine ? 1 : 1 + H * 1.5) })
  addFire(x, groundH(x, z), z, 6 + sev * 1.5, 0.8 + Math.min(0.6, sev * 0.15))
  // (Dimmer the bigger: a bright gold disc under the fireball read as a target — the art critic.)
  // (Not under a big one: a bright disc under the fireball read as a dinner plate on the sand — the critics, twice. The
  //  dust wall is its ground shock.)
  if (H < 0.3) shock.ground(x, z, (0.7 + sev * 0.3) * (mine ? 0.5 : 1) * (1 + H * 2), 1.2 * (1 - 0.5 * H), true)
  // (Not on a big one: carried on at the wreck's own Mach 10, it stood a stray half-dome beside the column; the shock
  //  bubble is its blast.)
  if (H < 0.12) shock.air(r.p.pos, r.p.fwd, r.p.vel, 0.8 + sev * 0.2, 1)
  if (H <= 0.02 || dist <= 400) sound.wreck(Math.min(1.5, sev) + H, mine ? 0 : dist)
}
/** A wreck's bounce: its dust, sparks and fire (the live one and the replay's). */
function bounceFx(r: Racer, i: number, mine: boolean, impact: number): void {
  const paint = PAINTS[i]
  const dist = camera.position.distanceTo(r.p.pos)
  if (dist > 2500 || impact < 8) return
  const g = groundH(r.p.pos.x, r.p.pos.z)
  fx.dust(r.p.pos.x, g, r.p.pos.z, r.p.vel.x * 0.3, r.p.vel.z * 0.3, Math.round(6 + impact / 4), 8 + impact * 0.2, 20 + impact * 0.3)
  sparks(r.p.pos.x, g + 0.5, r.p.pos.z, r.p.vel, Math.round(impact / 2), 0.8)
  if (impact > 25) wreckage.burst(r.p.pos.x, g + 1, r.p.pos.z, r.p.vel.x, 5, r.p.vel.z, 3, 35, paint.body, paint.trim)
  if (impact > 30 && r.p.crashing && dist < 1500 && Math.random() < 0.4) tearMore(r.p)
  // Each hard bounce: a fresh burst of fire and a ring in the sand.
  // (Yours smaller, as its other blasts: a fast wreck lands hard — every bounce a full-size blast in the chase camera's
  //  face whited the screen out.)
  if (impact > 18) { fx.explosion(r.p.pos.x, g + 2, r.p.pos.z, r.p.vel.x * 0.4, 6, r.p.vel.z * 0.4, Math.min(1.2, 0.35 + impact / 120) * (mine ? 0.3 : 1)); shock.ground(r.p.pos.x, r.p.pos.z, Math.min(0.8, 0.25 + impact / 200), 0.7, true) }
  sound.bounce(Math.min(1, impact / 60), mine ? 0 : dist)
  if (mine) { shake(Math.min(0.6, impact / 80)); input.rumble(0.8, 0.6, 140) }
}
race.racers.forEach(wireRacer)
const rivalCols = new Map(race.racers.map((r) => [r.p, new THREE.Color(r.color)]))
const rivalColor = (p: Player) => rivalCols.get(p)!
// Name tags over the rivals.
const enemyEls = Array.from({ length: 14 }, () => {
  const d = document.createElement('div')
  d.className = 'etag'
  d.innerHTML = '<span></span><i></i>'
  $('#tags').appendChild(d)
  return d
})
/** Where each enemy tag sits this frame, and whose it is (its text is rewritten at once for a new one). */
const enemyX = new Float32Array(enemyEls.length), enemyY = new Float32Array(enemyEls.length)
const enemyWho: unknown[] = new Array(enemyEls.length).fill(null)
const tagPlaced: { d: HTMLElement; x: number; y: number; dist: number; far: boolean; stacked?: boolean }[] = []
const tagEls: { r: Racer; d: HTMLElement }[] = []
function addTag(r: Racer): void {
  const d = document.createElement('div')
  d.className = 'tag'
  d.style.setProperty('--c', hex(r.color))
  d.innerHTML = `<em></em><span>${r.name}</span><i></i>`
  $('#tags').appendChild(d)
  tagEls.push({ r, d })
}
for (const r of race.racers) if (r.ai) addTag(r)

// Blob shadows under the rivals (the player's is drawn by the ground shader itself).
const shadowMesh = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    // (Each its own strength (instanceColor.r): none over molten rock, which shines by its own light — a rival's shadow
    //  across a lava flow read as painted yellow ground, round 8's art critic.)
    vertexShader: 'varying vec2 vUv; varying float vK; void main(){ vUv = uv; vK = instanceColor.r; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'varying vec2 vUv; varying float vK; void main(){ vec2 p = vUv * 2.0 - 1.0; float a = 1.0 - smoothstep(0.35, 1.0, length(p)); gl_FragColor = vec4(0.05, 0.02, 0.01, a * 0.5 * vK); }',
  }),
  race.racers.length + FIELD_EXTRA,
)
shadowMesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((race.racers.length + FIELD_EXTRA) * 3).fill(1), 3)
shadowMesh.frustumCulled = false
shadowMesh.renderOrder = 1
scene.add(shadowMesh)
/** The rivals' thrusters' light on the ground behind them, in each one's flame colour (yours is the ground shader's own
 *  glow): one additive draw for the field — no scene lights. */
const engGlow = new THREE.InstancedMesh(
  new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec2 vUv; varying vec3 vC; void main(){ vUv = uv; vC = instanceColor; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    // (Brightest just behind the nozzles, falling off along the plume and to the sides.)
    fragmentShader: 'varying vec2 vUv; varying vec3 vC; void main(){ vec2 p = vUv * 2.0 - 1.0; float a = exp(-p.x * p.x * 4.0) * exp(-(p.y + 0.55) * (p.y + 0.55) * 2.2) * (1.0 - smoothstep(0.7, 1.0, abs(p.y))) * (1.0 - smoothstep(0.75, 1.0, abs(p.x))); gl_FragColor = vec4(vC * a, 1.0); }',
  }),
  race.racers.length + FIELD_EXTRA,
)
engGlow.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((race.racers.length + FIELD_EXTRA) * 3), 3)
engGlow.frustumCulled = false
engGlow.renderOrder = 1
scene.add(engGlow)
const _egC = new THREE.Color(), _egC2 = new THREE.Color(), _egD = new THREE.Vector3()
const shadowM = new THREE.Matrix4()
const shadowQ = new THREE.Quaternion()
const shadowS = new THREE.Vector3()
const Y_AXIS = new THREE.Vector3(0, 1, 0)

// Hunt mode: the old combat sandbox.
bootMark('crafts')
const combat = new Combat({
  player,
  fx,
  audio: sound,
  hurt(dmg, x, y, z, kind) {
    if (player.dead) return
    player.hull -= dmg
    player.sinceHurt = 0
    damageFlash = Math.min(1, damageFlash + (kind === 'orb' ? 0.9 : 0.45))
    shake(kind === 'orb' ? 0.6 : 0.3)
    sound.hit(kind === 'orb')
    input.rumble(kind === 'orb' ? 1 : 0.5, 0.6, kind === 'orb' ? 400 : 150)
    fx.explosion(x, y, z, player.vel.x * 0.95, player.vel.y, player.vel.z * 0.95, kind === 'orb' ? 0.7 : 0.25)
    if (player.hull <= 0) die()
  },
  scored(points, label) { score += points; pop(`+${points}  ${label}`); hitstop = 0.05 },
  shake,
  waveStart(w) {
    flash(`WAVE ${w}`)
    sound.beep(true)
  },
  waveCleared(w) { flash(`WAVE ${w} CLEARED`); score += 250 * w; pop(`+${250 * w}  WAVE BONUS`) },
  runner() { warn('RUNNER', 'CHASE IT DOWN · WORTH TRIPLE'); warnT = 2 },
  escaped() { pop('RUNNER ESCAPED') },
  avoid(x, z, dx, dz, v) {
    const look = Math.max(500, v * 1.2)
    const n = world.near(x + dx * look * 0.5, z + dz * look * 0.5, 30, look * 0.6, huntObs)
    let steer = 0
    for (let i = 0; i < n; i++) {
      const o = huntObs[i]
      const ox = o.x - x, oz = o.z - z
      const ahead = ox * dx + oz * dz
      const side = ox * -dz + oz * dx // + = to the left
      if (ahead > 0 && ahead < look && Math.abs(side) < o.cr + 120) steer += side > 0 ? -1 : 1
    }
    return Math.max(-1, Math.min(1, steer))
  },
})
scene.add(combat.group)
// HUNT's flight (docs/HUNT-FLIGHT-PLAN.md): the craft, its camera, the controls.
// HUNT combat (phase 2): one pool of rounds, your cannon and missiles, the Darts.
const rounds = new Rounds()
const cannon = new Cannon()
const missiles = new Missiles()
const darts = new Darts()
scene.add(rounds.mesh, missiles.mesh, darts.mesh, darts.glow, darts.beams, darts.seekerMesh)
// Shot down (HUNT): not a puff — the dart falls burning, tumbling, trailing fire and smoke, its plates flying,
// and blows up where it hits the ground. Its own shape and material (the same program, nothing to compile).
const HULK_N = 10
const hulkMesh = new THREE.InstancedMesh(darts.mesh.geometry, darts.mesh.material, HULK_N)
hulkMesh.frustumCulled = false
hulkMesh.count = 0
scene.add(hulkMesh)
const hulks: { p: THREE.Vector3; v: THREE.Vector3; q: THREE.Quaternion; w: THREE.Vector3; s: number; t: number; fa: number; sa: number }[] = []
const _hk = new THREE.Quaternion(), _hv = new THREE.Vector3(), _hM = new THREE.Matrix4(), _hS = new THREE.Vector3()
function addHulk(d: { pos: THREE.Vector3; vel: THREE.Vector3; kind: Kind }): void {
  if (hulks.length >= HULK_N) hulks.shift()
  const q = new THREE.Quaternion().setFromUnitVectors(_hv.set(0, 0, 1), tmp3.copy(d.vel).normalize())
  const w = new THREE.Vector3(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().multiplyScalar(2 + Math.random() * 4)
  hulks.push({ p: d.pos.clone(), v: d.vel.clone().multiplyScalar(0.7).add(_hv.set(0, 15, 0)), q, w, s: KINDS[d.kind].scale, t: 0, fa: 0, sa: 0 })
}
function updateHulks(dt: number): void {
  if (mode !== 'hunt') { hulks.length = 0; hulkMesh.count = 0; return }
  let n = 0
  for (let i = hulks.length - 1; i >= 0; i--) {
    const h = hulks[i]
    h.t += dt
    h.v.y -= 32 * dt
    h.v.multiplyScalar(1 / (1 + 6e-4 * h.v.length() * dt))
    h.p.addScaledVector(h.v, dt)
    const wl = h.w.length()
    h.q.premultiply(_hk.setFromAxisAngle(_hv.copy(h.w).divideScalar(wl), wl * dt))
    const g = groundH(h.p.x, h.p.z), far = camera.position.distanceToSquared(h.p) > 6000 * 6000
    // Down: it blows up where it hits, and burns there a while.
    if (h.p.y < g + 3 || h.t > 12) {
      hulks.splice(i, 1)
      if (!far) {
        fx.explosion(h.p.x, Math.max(h.p.y, g + 2), h.p.z, h.v.x * 0.2, 12, h.v.z * 0.2, 1.3)
        if (h.p.y < g + 3) { addFire(h.p.x, g, h.p.z, 7, 0.9); shock.ground(h.p.x, h.p.z, 0.6, 0.6, true) }
        sound.explosion(camera.position.distanceTo(h.p), 0.8, 0)
      }
      continue
    }
    if (!far) {
      // Its trail: fire close behind it, dark smoke streaming off.
      h.fa += dt * 40
      while (h.fa >= 1) {
        h.fa--
        const e = resetE()
        e.x = h.p.x + (Math.random() - 0.5) * 2; e.y = h.p.y + (Math.random() - 0.5) * 2; e.z = h.p.z + (Math.random() - 0.5) * 2
        e.vx = h.v.x * 0.3; e.vy = h.v.y * 0.3 + 4; e.vz = h.v.z * 0.3
        e.life = 0.3 + Math.random() * 0.25; e.size0 = 2.2; e.size1 = 4.5
        e.r = 2.1; e.g = 0.6 + Math.random() * 0.4; e.b = 0.12; e.a = 0.85; e.r1 = 0.9; e.g1 = 0.12; e.b1 = 0.03; e.drag = 2
        fx.glow.emit(e)
      }
      h.sa += dt * 22
      while (h.sa >= 1) {
        h.sa--
        const e = resetE()
        e.x = h.p.x; e.y = h.p.y; e.z = h.p.z; e.vx = h.v.x * 0.15; e.vy = 3; e.vz = h.v.z * 0.15
        e.life = 2.4 + Math.random(); e.size0 = 2.5; e.size1 = 14 + Math.random() * 8
        e.r = 0.045; e.g = 0.04; e.b = 0.037; e.a = 0.65; e.r1 = 0.3; e.g1 = 0.29; e.b1 = 0.28; e.drag = 1.2
        fx.smoke.emit(e)
      }
    }
    hulkMesh.setMatrixAt(n++, _hM.compose(h.p, h.q, _hS.set(h.s, h.s, h.s)))
  }
  hulkMesh.count = n
  hulkMesh.instanceMatrix.needsUpdate = true
}
darts.onCharge = (d) => { sound.charge(d.pos.distanceTo(flight.pos)) }
darts.onLockOn = () => { sound.beep(false) }
darts.onLaunch = (d) => { if (d.kind === 'lancer') { sound.cannon(d.pos.distanceTo(flight.pos)); shake(0.2) } else { sound.missile(); warn('MISSILES', 'TURN HARD · AIR BRAKE TO SHAKE THEM'); warnT = 1.6 } }
darts.onPlayerHit = (dmg, from) => {
  if (player.dead || flight.ghost > 0) return
  if (dmg >= 10) chain = Math.max(1, chain / 2)
  flight.damage(dmg); damageFlash = Math.min(1, damageFlash + dmg / 30); shake(Math.min(1, dmg / 20)); sound.hit(true)
  dmgFrom(tmp3.subVectors(flight.pos, from))
}
let waveT = 3, huntWave = 0, kills = 0
cannon.onOverheat = () => { sound.beep(false); pop('OVERHEAT') }
missiles.onLock = () => sound.locked()
missiles.onLaunch = () => sound.missile()
darts.onFire = (at) => sound.bolt(at.distanceTo(flight.pos))
/** The Dart nearest the nose (within 25°, 2.6 km): the pipper's target and the cannon's assist. */
function noseTarget(): Target | null {
  let best: Target | null = null, bd = Infinity
  for (const d of pvpOn() ? [...darts.list, ...pvpTargets()] : darts.list) {
    if (!d.alive) continue
    tmp3.subVectors(d.pos, flight.pos)
    const dist = tmp3.length()
    if (dist > 2600) continue
    const ang = tmp3.normalize().angleTo(flight.fwd)
    if (ang > 0.44) continue
    const k = ang * 3000 + dist
    if (k < bd) { bd = k; best = d }
  }
  return best
}
const tmp3 = new THREE.Vector3()
/** Speed is score: ×1 at Mach 1 up to ×3.5 at Mach 6. */
const speedMul = () => THREE.MathUtils.clamp(1 + (flight.mach - 1) * 0.5, 1, 3.5)
function huntCombatStep(): void {
  // The cannon on the left mouse button or J (pad RB); F / K (pad LB) paint and fire missiles. (Space is
  // nose up now, as in FREE ROAM — readFlight.)
  const pad = navigator.getGamepads ? [...navigator.getGamepads()].find((g) => g) : null
  const fireGun = input.isDown('Mouse0') || input.isDown('KeyJ') || !!pad?.buttons[5]?.pressed || autoFire
  const fireMsl = input.isDown('KeyF') || input.isDown('KeyK') || !!pad?.buttons[4]?.pressed
  const nt = noseTarget()
  cannon.step(STEP, fireGun && !player.dead, flight, nt, rounds)
  if (cannon.fired) { if (Math.random() < 0.5) sound.pulse(); cannon.fired = 0 }
  missiles.step(STEP, fireMsl && !player.dead, flight, pvpOn() ? [...darts.list, ...pvpTargets()] : darts.list, (m, t) => { t.hit(MISSILE.dmg, tmp3.copy(m.vel).normalize()); sound.hit(true) })
  darts.step(STEP, flight, rounds, (x, z, r) => world.topAt(x, z, r))
  darts.stepSeekers(STEP, flight)
  // Being locked: a tone that quickens as the lock builds.
  lockBeepT -= STEP
  if (darts.lockWarn > 0.05 && lockBeepT <= 0) { sound.beep(darts.lockWarn > 0.7); lockBeepT = 0.32 - darts.lockWarn * 0.22 }
  rounds.step(STEP, (r) => {
    // (A round from a party friend that hit before it got here is judged on arrival: pvpEvent, 'gun'.)
    if (r.pos.y < groundH(r.pos.x, r.pos.z)) return true
    if (r.mine) {
      for (const d of darts.list) if (d.alive && segDist(r.prev, r.pos, d.pos) < d.radius) { d.hit(r.dmg, tmp3.copy(r.vel).normalize()); sound.hit(false); hitMark(false); return true }
      return false
    }
    if (!player.dead && flight.ghost <= 0 && segDist(r.prev, r.pos, flight.pos) < 9) { roundHitMe(r.from, r.dmg, r.vel); return true }
    return false
  })
  for (const d of darts.list) {
    if (!d.killed) continue
    d.killed = false
    kills++
    // The chain: kills within 3.5 s of each other build it (+0.25 each, up to ×4); a big hit halves it.
    chain = Math.min(4, chain + 0.25)
    chainT = 3.5
    const pts = Math.round(KINDS[d.kind].points * speedMul() * chain * (d.rearHit ? 1.5 : 1))
    score += pts
    pop(`+${pts}  ${d.kind.toUpperCase()}${d.rearHit ? ' · ENGINE' : ''}${chain > 1 ? ` · CHAIN ×${chain.toFixed(2)}` : ''}`)
    fx.explosion(d.pos.x, d.pos.y, d.pos.z, d.vel.x * 0.5, d.vel.y * 0.5, d.vel.z * 0.5, 1.4)
    // Its plates fly, and the hulk goes down burning.
    wreckage.burst(d.pos.x, d.pos.y, d.pos.z, d.vel.x * 0.6, d.vel.y * 0.6, d.vel.z * 0.6, 10, 45, 0x2a2d33, 0x8a2414)
    sparks(d.pos.x, d.pos.y, d.pos.z, d.vel, 30, 1.2)
    addHulk(d)
    sound.explosion(d.pos.distanceTo(flight.pos), 1, 0)
    hitstop = 0.04
    hitMark(true)
    flightPunch = 6
  }
  // The chain fades rather than snapping back: -0.25 every 2 s once its window has passed.
  chainT = Math.max(0, chainT - STEP)
  if (chainT === 0 && chain > 1) { chainDecay += STEP; if (chainDecay >= 2) { chainDecay = 0; chain = Math.max(1, chain - 0.25) } } else chainDecay = 0
  waveAge += STEP
  // Darts ripping past close: a whoosh from their side (the closer, the louder).
  for (const d of darts.list) {
    if (!d.alive) { passSide.delete(d); continue }
    tmp3.subVectors(d.pos, flight.pos)
    const ahead = tmp3.dot(flight.fwd)
    const was = passSide.get(d) ?? ahead
    passSide.set(d, ahead)
    if (was > 0 && ahead <= 0) {
      const side = tmp3.dot(flight.right), close = Math.hypot(side, tmp3.dot(flight.up))
      if (close < 300) { sound.whoosh(Math.min(1, 90 / Math.max(close, 15)), side > 0 ? 0.8 : -0.8); if (close < 60) shake(0.15) }
    }
  }
  // A wave never stalls, and never stacks: after 45 s its stragglers are called in (they leave formation
  // and run you down, fast); after 70 s any still more than 3 km out break off and are gone. Then the
  // next wave comes as usual. (After 75 s the next wave used to come on top of the survivors: alive
  // counts climbed to the pool's 16.)
  if (directorOn && waveAge > 45) {
    for (const d of darts.list) {
      if (!d.alive || d.dummy) continue
      d.commit = true
      if (waveAge > 70 && d.pos.distanceTo(flight.pos) > 3000) { d.alive = false; pop(`${d.kind.toUpperCase()} BROKE OFF`) }
    }
  }
  // The run: six waves, each a mix, sent when the last is down; after the sixth, the hunt is won.
  if (darts.alive === 0 && directorOn && !huntDone) {
    waveT -= STEP
    if (waveT <= 0) {
      if (huntWave >= HUNT_WAVES.length) { huntDone = true; const id = runId; setTimeout(() => { if (id === runId) showHuntOver(true) }, 1600); flash('HUNT COMPLETE'); sound.fanfare(true); return }
      waveAge = 0
      const w = HUNT_WAVES[huntWave++]
      const h = Math.atan2(flight.fwd.x, flight.fwd.z)
      for (const [kind, n] of w.groups) {
        // Darts and lancers come from ahead, 3–4 km out and inside the view (at 7 km and ±26° they were
        // a dot off-screen, then past you); interceptors from behind.
        const behind = kind === 'interceptor'
        darts.spawnFlight(n, flight.pos, h + (behind ? Math.PI : 0) + (Math.random() - 0.5) * (behind ? 0.9 : 0.5), behind ? 4500 : 3000 + Math.random() * 1000, flight.pos, kind)
      }
      flash(`WAVE ${huntWave} / ${HUNT_WAVES.length}`)
      if (w.note) { warn(w.note[0], w.note[1]); warnT = 2.5 }
      sound.beep(true)
      waveT = 3.5
    }
  }
}
const SPAWN_ALT = 800
const spawnAt = new THREE.Vector3()
/** The rock round a spawn candidate (World.standingAround): x, z, reach, top — reused. */
const spawnRocks: number[] = []
/**
 * HUNT's spawn, and a lost craft's respawn: airborne, 800 m over open ground, at a point with ~9 km of
 * clear air ahead (World.standingAround) and outside the world's gorge — searched outward from (x0, z0), the
 * nearest first, the given heading first. (Runs began at the race's start line 40 m up, aimed down the
 * course: on the sprint the canyon walls took a hit at t=0 and a craft ~6 s in; respawns came back 600 m
 * up, still inside the canyon's bowl.)
 *
 * (Cheap enough for the mid-fight respawn: the old search ran a whole world.update — every instance buffer
 *  rewritten — at each of up to 33 spots, then 8 headings × 31 samples × every rock in the world: ~130-250
 *  ms when nothing near was clear. Now each spot gathers the rock standing near it once, without touching
 *  what is drawn; a heading tests that short list as segments (exact, no sampling gaps), the ground and the
 *  gorge's land every 600 m. One world.update, for the spot taken. Typically 1-3 ms, capped at ~8.)
 */
function huntSpawn(x0: number, z0: number, h0: number, awayFromCourse = true): void {
  const RUN = 9000
  // (In HUNT the gorge is always there, and its land stands far higher than the ground under it says —
  //  the desert's massif is over 1 km up: asked of the land itself, ~300 m round the point.)
  const inGorge = (x: number, z: number, y: number) => !!canyon && canyon.topNear(x, z, 300) > y - 300
  const clearAhead = (x: number, z: number, h: number, y: number): boolean => {
    // 9 km: the first ten seconds flown straight at cruise. (Clutter past ~3 km is still sunk at this
    // point, so the far end mostly answers for the big mesas and the gorge.)
    const dx = Math.sin(h), dz = Math.cos(h)
    // Rock: anything over y − 300 (the only ones listed) whose reach (+250 m) comes within the 9 km run.
    for (let k = 0; k < spawnRocks.length; k += 4) {
      const rx = spawnRocks[k] - x, rz = spawnRocks[k + 1] - z
      const t = THREE.MathUtils.clamp(rx * dx + rz * dz, 0, RUN)
      const ex = rx - dx * t, ez = rz - dz * t, R = spawnRocks[k + 2] + 250
      if (ex * ex + ez * ez < R * R) return false
    }
    // The ground along it, and the gorge's land (a few lookups each: as often as the ground).
    for (let s = 600; s <= RUN; s += 600) {
      const px = x + dx * s, pz = z + dz * s
      if (groundH(px, pz) > y - 300 || inGorge(px, pz, y)) return false
    }
    return true
  }
  // (A hard cap on the work: past ~8 ms, the fallback below — the respawn lands mid-fight, in a frame.)
  const t0 = performance.now()
  for (const r of [0, 4000, 8000, 12000, 16000]) {
    for (let k = 0; k < (r ? 8 : 1); k++) {
      if (performance.now() - t0 > 8) break
      const a = h0 + (k * Math.PI) / 4
      const x = x0 + Math.sin(a) * r, z = z0 + Math.cos(a) * r
      // A run starts away from the race line too: the open world, not the course.
      if (awayFromCourse && course.distance(x, z) < 1500) continue
      const y = groundH(x, z) + SPAWN_ALT
      if (inGorge(x, z, y)) continue
      // The landforms as they would stand with the view here (they sink with distance from the view).
      world.standingAround(x, z, RUN, spawnRocks, y - 300)
      for (let j = 0; j < 8; j++) {
        const h = h0 + (j % 2 ? -1 : 1) * Math.ceil(j / 2) * (Math.PI / 4)
        if (!clearAhead(x, z, h, y)) continue
        flight.reset(x, z, h, SPAWN_ALT, FLIGHT.cruiseMach)
        // (Raised round the spot now, so the first steps there collide with what is drawn.)
        world.update(spawnAt.set(x, y, z), time)
        return
      }
    }
  }
  // Nowhere clear (never seen): high over where you were — above any wall or rim.
  flight.reset(x0, z0, h0, 1500, FLIGHT.cruiseMach)
  world.update(flight.pos, time)
}
let autoFire = false
let huntDone = false
let craftLeft = 3
/** A craft just lost (HUNT): you watch it go down (1.5 s before R works), then the next craft is yours to call —
 *  R, or Y on a pad. (It used to come by itself, at once.) Its core, followed by the camera. */
let huntLost = false, huntLook = 0, huntNextReq = false, huntHintT = 0
let huntWreck: THREE.Object3D | null = null
let chain = 1, chainT = 0, waveAge = 0, chainDecay = 0
let lockBeepT = 0
/** HUNT's waves: [kind, how many] groups, and a banner for a new arrival. */
const HUNT_WAVES: { groups: [Kind, number][]; note?: [string, string] }[] = [
  { groups: [['dart', 3]] },
  { groups: [['dart', 4]] },
  { groups: [['lancer', 1], ['dart', 3]], note: ['LANCER', 'IT GLOWS, THEN FIRES DOWN ITS NOSE · GET OUT OF ITS LINE'] },
  { groups: [['dart', 5], ['lancer', 1]] },
  { groups: [['interceptor', 1], ['dart', 3]], note: ['INTERCEPTOR', 'BEHIND YOU · IT LOCKS, THEN FIRES · TURN HARD'] },
  { groups: [['interceptor', 2], ['lancer', 2], ['dart', 4]], note: ['LAST WAVE', 'EVERYTHING THEY HAVE'] },
]
let flightPunch = 0
/** The hit marker: a white X on the nose for a hit, a bigger gold one for a kill. */
let hitT = 0
function hitMark(kill: boolean): void {
  const el = $('#hitmark')
  el.classList.toggle('kill', kill)
  el.style.opacity = '1'
  hitT = kill ? 0.35 : 0.12
}
/** A red arc at the edge toward where fire came from (screen direction of the shot's origin). */
let dmgT = 0
function dmgFrom(vel: THREE.Vector3): void {
  const back = tmp3.copy(vel).normalize().negate()
  // Its direction on screen: project a point back along the shot from the craft.
  project(proj.copy(flight.pos).addScaledVector(back, 300))
  const ang = Math.atan2(proj.x * innerWidth, proj.y * innerHeight) * (proj.z > 1 ? -1 : 1)
  const el = $('#dmgarc')
  el.style.transform = `rotate(${ang}rad)`
  el.style.opacity = '1'
  dmgT = 0.6
}
let directorOn = true
/** Trailer capture (tools/trailer): a rig that sets the camera each frame after the game's own camera, before
 *  culling, shadows, the street mirror and the render read it. (camera, real dt, the craft's drawn position, its flight attitude.) */
let capCamFn: ((c: THREE.PerspectiveCamera, dt: number, at: THREE.Vector3, q: THREE.Quaternion) => void) | null = null
/** Trailer capture: last word on the post uniforms (speed blur, streaks…) before the frame's passes. */
let capDrawFn: (() => void) | null = null
/** Trailer capture: nothing drawn into the 3D canvas over the picture (the rear-view mirror, the minimap). */
let capClean = false
/** Instanced pools that are often empty (HUNT's darts, rounds and missiles in a race; the wreckage between
 *  crashes): hidden while empty. three.js skips an empty instanced draw only after binding its program,
 *  uniforms and buffers — commands for the GPU process every frame, for nothing (9 in a race, 2026-11-29).
 *  (Only in the frame loop: the boot's warm-up render still compiles their programs.) */
const pools: THREE.InstancedMesh[] = [...combat.pools, darts.mesh, darts.glow, darts.beams, darts.seekerMesh, rounds.mesh, missiles.mesh, wreckage.mesh, homeMesh, hulkMesh]
function hideEmptyPools(): void { for (const m of pools) m.visible = m.count > 0 }

// The sandbox course: rings through the sky.
const rings = new Rings()
scene.add(rings.mesh)
// FREE ROAM's crystals (src/shards.ts) and the surface the free craft rides (rocks included).
const shards = new Shards(BIOME === 'ice' ? 0x9fe8ff : BIOME === 'forest' ? 0xc8ff7a : BIOME === 'jungle' ? 0xffe08a : BIOME === 'city' ? 0xff7ad9 : 0xffd36a)
scene.add(shards.group)
// (At the craft's own height: over BLUE HOLLOW's roof its ice is the ground, under it the floor.)
const surf = (x: number, z: number) => world.surfaceAt(x, z, freeAir ? flight.pos.y : player.pos.y)
shards.onTake = (x, y, z, n, done, kind) => {
  sound.chime(n, done)
  for (let i = 0; i < (done ? 40 : 16); i++) {
    const e = resetE()
    e.x = x; e.y = y; e.z = z
    const a = Math.random() * 6.28, u = Math.random() * 2 - 1, sp = (done ? 60 : 35) * (0.5 + Math.random())
    e.vx = Math.cos(a) * Math.sqrt(1 - u * u) * sp + player.vel.x * 0.5; e.vy = u * sp + 10; e.vz = Math.sin(a) * Math.sqrt(1 - u * u) * sp + player.vel.z * 0.5
    e.life = 0.6 + Math.random() * 0.6; e.size0 = done ? 1.6 : 1.1; e.size1 = 0.2
    e.r = 6; e.g = 4.6; e.b = 1.6; e.a = 1; e.drag = 1.2; e.grav = 10; e.streak = 1
    fx.glow.emit(e)
  }
  // (Every pickup says so: a tester collected four without noticing any.)
  if (done) { pop(`TRAIL OF FIVE · ${kind === 'sky' ? 'SKY' : kind === 'top' ? 'SUMMIT' : 'GROUND'}`); shards.saveTotal(); shake(0.15) }
  else pop(`CRYSTAL ${n}/5`)
}
rings.onPass = (_r, i) => { sound.gate(i === 9); pop(`RING ${i + 1}/10`); score += Math.round(100 * Math.max(1, flight.mach)) }
rings.onMiss = (_r, i) => { sound.missed(); pop(`MISSED RING ${i + 1}`) }
rings.onSet = () => { flash(`SET ${rings.sets} · ${rings.passed} RINGS`); sound.fanfare(true) }
const flight = new FlightCraft()
const flightQ = new THREE.Quaternion()
const fcam = new FlightCam(camera)
// (The flight camera keeps above whatever the flight flies over — its ground changes with the mode.)
fcam.ground = (x, z) => Math.max(groundH(x, z), flight.ground(x, z))
const fc: FlightControls = { pitch: 0, turn: 0, roll: 0, throttle: false, brake: false, burner: false, aim: null }
/** An ORBIT race (docs/ORBIT-RACE.md): its rings, curtains and debris (src/airtrack.ts); your craft flies it. The
 *  view reaches far: rings 36 km apart, curtains 160 km tall. */
const airTrack = course.def.air ? new AirTrack(course) : null
// RE-ENTRY: the station's pieces burning down beside the field through the burn (src/reentry.ts).
const burners = course.def.air?.model ? new Burners(course) : null
const burnEye = { i: 0, v: 0, pos: new THREE.Vector3(), pxK: 600 }
if (burners) scene.add(burners.group)
// (Its airfield: the runway's lights and its buildings — src/reentry.ts.)
const airfield = course.def.id === 'reentry' ? new Airfield() : null
if (airfield) scene.add(airfield.group)
// (And the station's hulk over the deorbit — the 9–20 s of nothing near, the art critic.)
const hulk = course.def.id === 'reentry' ? new Hulk(course, 90000) : null
if (hulk) scene.add(hulk.group)
if (hulk && airTrack) airTrack.chunks.push(...hulk.solids)
if (airTrack) {
  scene.add(airTrack.group)
  race.air = airTrack
  race.setMeFlight(flight)
  camera.far = 2.5e6; camera.updateProjectionMatrix()
}
/** An ORBIT race: each racer's flight craft by its Player (drawing: the whole attitude, the heat). */
const airFl = new Map<Player, FlightCraft>()
if (airTrack) for (const r of race.racers) if (r.fl) airFl.set(r.p, r.fl)
/** An ORBIT race: a glowing head on each rival, seen from kilometres off. */
const heads = airTrack ? makeHeads(race.racers.length, !!course.def.air?.model) : null
const discs = airTrack && course.def.air?.model ? makeDiscs(race.racers.length) : null
// CLOUD FOREST: each rival's glow in the cloud — as strong as the white between you hides it (a JS twin of the slab's
// depth, terrain.ts cfDepth): a rival 0.1 s ahead in it was ~20% seen, the field invisible in the white (the art critic).
const cfGlow = CFOREST ? makeBlobs(race.racers.length + FIELD_EXTRA) : null
// And the corridor's edges in the cloud: amber beacons either side every ~150 m, where the line's ground is in the slab —
// a strobe running on toward the next gate (round 2: the line unreadable in the white).
const cfBeacons = CFOREST ? (() => {
  const P: number[] = []
  // (Every ~120 m at 0.85 of the gate's half: every 160 m at its edge they were 3–6 px dots in the white — round 3.)
  for (let i = course.startI; i < course.finishI; i += 3) {
    const g0 = groundH(course.px[i], course.pz[i])
    if (g0 < CF.base - 60 || g0 > CF.ceil + 10) continue
    const [tx, tz] = course.tangent(i), h = course.gateHalf * 0.85
    for (const sd of [-1, 1]) { const x = course.px[i] + tz * h * sd, z = course.pz[i] - tx * h * sd; P.push(x, groundH(x, z) + 4, z, i) }
  }
  // (Billboards ≥ 6 m, ~7 px far off — as point sprites, a few px each, they were never seen in the white.)
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4))
  g.instanceCount = P.length / 4
  const mat = new THREE.ShaderMaterial({
    // (Normal-blended: additive amber on the cloud's white stayed white.)
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uTop: { value: CF.ceil }, uPI: { value: 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aP; uniform float uT, uTop, uPI; varying float vA; varying vec2 vQ;
      void main() {
        vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); float d = max(1.0, -mv.z);
        // A light running away from you to the gate: from ~240 m ahead to ~1.4 km every 0.8 s, by your own place. (By the
        // clock it ran at 1.1 km/s against your 2.6: it came at you, each beacon blinking — the art critic, round 4.)
        float ic = uPI + 6.0 + fract(uT * 1.25) * 30.0;
        // (Wider, brighter, with a short tail behind it: one dim dot among the beacons, it was lost — round 5.)
        float pulse = min(1.0, 1.4 * exp(-(aP.w - ic) * (aP.w - ic) / 16.0) + 0.5 * exp(-max(ic - aP.w, 0.0) / 6.0) * step(aP.w, ic));
        // (Off once you are out of the cloud's top: from over it they glowed up through the col's cloud and stood on the
        //  sunlit ridge as gold half-domes — round 3b.)
        // (The steady glow dimmer past ~400 m, the near ones smaller and gone under ~60 m: 3× the size, passing ~21 a second
        //  a side, they popped in and out at the screen's edges as big amber balls and drowned the running light — round 5.)
        vA = (mix(0.55, 0.35, smoothstep(300.0, 500.0, d)) + 0.9 * pulse) * exp(-d / 1600.0) * (1.0 - smoothstep(uTop - 40.0, uTop + 15.0, cameraPosition.y)) * smoothstep(60.0, 120.0, d);
        float sz = max(6.0, d * 0.009) * mix(1.6, 1.0, smoothstep(250.0, 600.0, d)) * (1.0 + 0.4 * pulse);
        // (Lifted clear of the ground by most of their size: centred 4 m up, the ground cut each into a half-dome — "golden
        //  igloos".)
        mv = viewMatrix * vec4(aP.xyz + vec3(0.0, max(0.0, 0.75 * sz - 4.0), 0.0), 1.0);
        mv.xy += position.xy * sz;
        vQ = position.xy;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec2 vQ;
      // (Its core under 1: past it, under bloom, a horizontal streak across the frame.)
      void main() { float r = dot(vQ, vQ); if (r > 1.0) discard; gl_FragColor = vec4(mix(vec3(1.0, 0.5, 0.08), vec3(1.0, 0.82, 0.45), exp(-r * 8.0)), min(1.0, vA) * exp(-r * 2.5) * (1.0 - smoothstep(0.6, 1.0, r))); }`,
  })
  const pts = new THREE.Mesh(g, mat)
  pts.frustumCulled = false; pts.renderOrder = 5
  return { pts, mat }
})() : null
if (cfBeacons) scene.add(cfBeacons.pts)
// CLOUD FOREST: where the next gate is, from anywhere — a faint column of light over it, through the cloud and over the
// moor ('a checkpoint finder… something very very subtle', the user, 2026-12-12). Unfogged, thin, soft at its edges and
// fading up; it dims as you close on the gate and is gone inside ~350 m (the gate's own lights take over there).
const cfPillar = CFOREST ? (() => {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    uniforms: { uA: { value: 0 } },
    vertexShader: /* glsl */ `varying vec2 vQ; void main() { vQ = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uA; varying vec2 vQ;
      void main() {
        float x = abs(vQ.x), y = vQ.y * 0.5 + 0.5;
        float a = exp(-x * x * 9.0) * (1.0 - smoothstep(0.15, 1.0, y)) * smoothstep(0.0, 0.04, y) * uA;
        gl_FragColor = vec4(vec3(0.55, 0.9, 1.0) * a, 1.0);
      }`,
  })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  m.frustumCulled = false; m.renderOrder = 6; m.visible = false
  scene.add(m)
  return { m, mat }
})() : null
// And wisps: ~300 soft billows of cloud, 30–120 m, wrapped in a box round the camera inside the slab, thickest where the
// moss forest's waves stand — streaming past at Mach 7 (round 2: nothing passed near in the white; the waves read as the
// horizon dimming, not walls).
const cfWisps = CFOREST || CF_FREE ? (() => {
  // (600 of 15–60 m, was 450 of 30–120: at Mach 7.8 a 288 m quad 60 m off crossed the near fade in a frame or two and
  //  washed the whole screen grey for one frame, ~6 a second — the art critic, round 3b.)
  const N = 600, g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  let sd = 9137
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
  const a = new Float32Array(N * 4)
  for (let k = 0; k < N; k++) { a[k * 4] = rnd(); a[k * 4 + 1] = rnd(); a[k * 4 + 2] = rnd(); a[k * 4 + 3] = 15 + 45 * rnd() * rnd() }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4))
  g.instanceCount = N
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uT: { value: 0 }, uTop: { value: CF.ceil }, ...WORLD_FADE, ...MOUND_U },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      attribute vec4 aS; uniform float uT, uTop; varying vec2 vQ; varying float vA; varying float vY; varying float vClr; varying float vSide;
      void main() {
        // (A tall box, 500 m, its centre 60 m under the eye, and faded toward every face: in a 150 m box, where the ground
        //  fell away below its floor the layer of wisps in front of it ended — a straight edge across the ground, and the
        //  wrapping wisps popped at the faces: the art critic, round 3.)
        vec3 box = vec3(700.0, 500.0, 1400.0);
        vec3 fr = fract(aS.xyz - (cameraPosition + vec3(0.0, -60.0, 0.0)) / box);
        vec3 c = cameraPosition + vec3(0.0, -60.0, 0.0) + (fr - 0.5) * box;
        vec3 fe = smoothstep(vec3(0.0), vec3(0.15), fr) * (1.0 - smoothstep(vec3(0.85), vec3(1.0), fr));
        // (Clear of the ground: centres down at it, the ground cut every quad along a line — straight shelves and blocks
        //  on the ground all through the cloud: the art critic, round 3b.)
        float W = aS.w;
        c.y = max(c.y, groundH(c.xz) + 0.8 * W);
        // In the slab only, and thickest in the waves' thick parts (terrain.ts cfKAt's wave by z, 600 m).
        // (Out of it as you leave its top — the wisps are for being inside the white: from just over the top, present only
        //  where the ground fell under it, they drew the top's contour on the ridge as a hard line — and thinning over
        //  ~180 m under the top, as the slab's own fog does now — round 3.)
        float inS = smoothstep(${CF.base.toFixed(1)}, ${(CF.base + 60).toFixed(1)}, c.y) * (1.0 - smoothstep(uTop - 180.0, uTop, c.y)) * (1.0 - smoothstep(uTop - 60.0, uTop - 5.0, cameraPosition.y));
        float wave = 0.5 + 0.5 * sin(c.z / 600.0);
        float band = smoothstep(46000.0, 48000.0, cameraPosition.z) * (1.0 - smoothstep(55000.0, 56500.0, cameraPosition.z));
        float d = length(c - cameraPosition);
        vA = inS * mix(0.6, 0.25 + 0.75 * wave, band) * smoothstep(25.0, 90.0, d) * (1.0 - smoothstep(450.0, 680.0, d)) * fe.x * fe.y * fe.z;
        // Never through the lens: gone as one grows past ~15–35° across, and none in the path within ~400 m ahead — they
        // stream past at the sides.
        vec3 cR = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cU = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
        vec3 cF = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), rel = c - cameraPosition;
        float ah = dot(rel, cF);
        // (A band of them close at the sides, out of the frame's middle third, stretched across the screen: they stream past
        //  in the white. Faded by size everywhere, nothing passed near at all — the art critic, round 4.)
        float side = smoothstep(40.0, 60.0, d) * (1.0 - smoothstep(150.0, 200.0, d)) * smoothstep(0.35, 0.45, abs(dot(rel, cR)) / d);
        vA *= 1.0 - smoothstep(0.25, 0.6, W * 2.4 / d) * (1.0 - side);
        vA *= mix(1.0, smoothstep(0.6, 1.4, abs(dot(rel, cR)) / (W * 2.4)), step(0.0, ah) * (1.0 - smoothstep(300.0, 400.0, ah)));
        vec2 sz = W * vec2(2.4, 0.8) * mix(vec2(1.0), vec2(3.0, 0.5), side);
        // (The side ones capped on screen and faded as they grow; every one gone past ~250 m, so the far trees keep their
        //  silhouettes: stretched 3× with no size fade, one 40–60 m off veiled the whole screen for a frame, and the far ones
        //  whitened the canopy band — the art critic, round 5.)
        sz = min(sz, vec2(0.8, 0.3) * d);
        vA *= mix(1.0, 1.0 - smoothstep(0.7, 1.1, sz.x / d), side) * (1.0 - smoothstep(220.0, 320.0, d));
        vSide = side * smoothstep(60.0, 80.0, d);
        vec3 pw = c + cR * position.x * sz.x + cU * position.y * sz.y;
        vClr = pw.y - groundH(pw.xz);
        vec4 mv = viewMatrix * vec4(c, 1.0);
        mv.xy += position.xy * sz;
        vQ = position.xy; vY = smoothstep(${CF.base.toFixed(1)}, ${CF.ceil.toFixed(1)}, c.y);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying float vA; varying float vY; varying float vClr; varying float vSide;
      void main() {
        float r = dot(vQ, vQ);
        // (To nothing at the circle, never cut by the quad: exp(−2.6 r) left ~7% at its edge and more in its corners, and
        //  the straight edges of a few hundred overlapping wisps stacked into hard-edged bands over the ground — the "fog
        //  blocks" through the cloud and the bands over the ridge out of its top: the art critic, round 3.)
        if (r > 1.0) discard;
        // (Never past 0.35, and faded out over the last ~25 m to the ground.)
        // (The near side ones with a readable core: something grey slides past at the sides.)
        float a = min(vA * exp(-r * mix(2.6, 4.0, vSide)) * (1.0 - smoothstep(0.55, 1.0, r)) * 0.6, mix(0.35, 0.4 * step(40.0, vClr), vSide)) * smoothstep(2.0, 25.0, vClr);
        if (a < 0.004) discard;
        // (A little darker than the fog low in the cloud, lighter near its top, lit from above — the fog's own 0.82 grey
        //  made them invisible; further from it they were glaring veils — round 3b.)
        gl_FragColor = vec4(mix(mix(vec3(0.58, 0.60, 0.61), vec3(0.5, 0.52, 0.53), vSide), vec3(0.95, 0.94, 0.92), smoothstep(0.0, 1.0, vY)) * (0.92 + 0.12 * (0.5 - vQ.y * 0.5)), a);
      }`,
  })
  const m = new THREE.Mesh(g, mat)
  m.frustumCulled = false; m.renderOrder = 4
  return { m, mat }
})() : null
if (cfWisps) scene.add(cfWisps.m)
// And streamers: 48 thin ribbons of cloud, 25–45 m long and 3–6 m tall, laid along the course 22–60 m to either side and
// 6–30 m up, wrapping ahead in a 320 m run round the camera — they slide past at the sides, never over the lens. (Billboard
// wisps that grow in view either veiled the screen or, capped, were gone: nothing streamed past in the white — round 6.)
const cfStreaks = CFOREST || CF_FREE ? (() => {
  const N = 48, g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  let sd = 5521
  const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
  const a = new Float32Array(N * 4)
  for (let k = 0; k < N; k++) { a[k * 4] = (k % 2) + 0.5 * rnd() * 0.999; a[k * 4 + 1] = rnd(); a[k * 4 + 2] = rnd(); a[k * 4 + 3] = rnd() }
  g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4))
  g.instanceCount = N
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uTop: { value: CF.ceil }, ...WORLD_FADE, ...MOUND_U },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      attribute vec4 aS; uniform float uTop; varying vec2 vQ; varying float vA; varying float vY;
      void main() {
        // (By world z, wrapping in a 320 m run from 20 m behind to 300 m ahead; across, by the camera.)
        float side = aS.x < 1.0 ? -1.0 : 1.0, lat = side * (22.0 + 38.0 * fract(aS.x));
        float dz = fract(aS.z - cameraPosition.z / 320.0) * 320.0 - 20.0;
        vec3 c = vec3(cameraPosition.x + lat, 0.0, cameraPosition.z + dz);
        c.y = groundH(c.xz) + 6.0 + 24.0 * aS.y;
        float L = 25.0 + 20.0 * aS.w, H = 3.0 + 3.0 * fract(aS.w * 7.3);
        vec3 w = c + vec3(0.0, 0.0, 1.0) * position.x * L * 0.5 + vec3(0.0, 1.0, 0.0) * position.y * H * 0.5;
        float inS = smoothstep(${CF.base.toFixed(1)}, ${(CF.base + 60).toFixed(1)}, c.y) * (1.0 - smoothstep(uTop - 120.0, uTop, c.y)) * (1.0 - smoothstep(uTop - 60.0, uTop - 5.0, cameraPosition.y));
        float d = length(c - cameraPosition);
        vA = inS * (1.0 - smoothstep(220.0, 300.0, dz)) * smoothstep(-15.0, 20.0, dz) * (0.22 + 0.1 * fract(aS.w * 3.1));
        vQ = position.xy; vY = smoothstep(${CF.base.toFixed(1)}, ${CF.ceil.toFixed(1)}, c.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vQ; varying float vA; varying float vY;
      void main() {
        float a = vA * exp(-4.0 * abs(vQ.x) * abs(vQ.x)) * exp(-3.0 * vQ.y * vQ.y) * (1.0 - smoothstep(0.85, 1.0, abs(vQ.x))) * (1.0 - smoothstep(0.7, 1.0, abs(vQ.y)));
        if (a < 0.004) discard;
        gl_FragColor = vec4(mix(vec3(0.52, 0.54, 0.56), vec3(0.9, 0.9, 0.88), vY), a);
      }`,
  })
  const m = new THREE.Mesh(g, mat)
  m.frustumCulled = false; m.renderOrder = 4
  return { m, mat }
})() : null
if (cfStreaks) scene.add(cfStreaks.m)
// (And its snags leaning in over the corridor in the cloud — src/cfsnags.ts.)
const cfSnagSet = CFOREST ? cfSnags(course) : null
const cfSnagMesh = cfSnagSet?.mesh ?? null
if (cfSnagMesh) scene.add(cfSnagMesh)
/** The slab's density along a ray from camera z to z1 — terrain.ts cfKAt, term for term (the lip's swell, the moss forest's
 *  waves): with a flat 1/340 the glow was ~0.24 too weak over the lip, ~0.14 too strong in the waves — the code critic. */
const cfKJS = (z: number, z1: number): number => {
  const dz = z1 - z, wv = Math.abs(dz) > 1 ? (600 * (Math.cos(z / 600) - Math.cos(z1 / 600))) / dz : Math.sin(z / 600)
  const band = THREE.MathUtils.smoothstep(z, 46000, 48000) * (1 - THREE.MathUtils.smoothstep(z, 55000, 56500))
  const lip = THREE.MathUtils.smoothstep(z, 54000, 55600) * (1 - THREE.MathUtils.smoothstep(z, 57050, 57650))
  return (THREE.MathUtils.lerp(1, 0.35 + 0.65 * (0.5 + 0.5 * wv), band) * (1 + 2.5 * lip)) / 340
}
const _glowP = new THREE.Vector3(), _glowD = new THREE.Vector3()
const cfDepthJS = (a: THREE.Vector3, b: THREE.Vector3): number => {
  const lo = Math.min(a.y, b.y), hi = Math.max(a.y, b.y), len = a.distanceTo(b)
  const top = CF.ceil + 70 * THREE.MathUtils.smoothstep(a.z, 54000, 55600) * (1 - THREE.MathUtils.smoothstep(a.z, 57050, 57650)) - 60 * THREE.MathUtils.smoothstep(a.z, 57700, 58300) * (1 - THREE.MathUtils.smoothstep(a.z, 61500, 62500))
  const inS = Math.max(0, Math.min(hi, top) - Math.max(lo, CF.base)), span = Math.max(hi - lo, 1)
  return len * inS / span + len * (1 - THREE.MathUtils.smoothstep(hi - lo, 0, 2)) * ((a.y >= CF.base && a.y <= top ? 1 : 0) - inS / span)
}
const HOT_TRAIL = new THREE.Color(2.4, 1.2, 0.5), HOT_HEAD = new THREE.Color(1.0, 0.6, 0.3), headC = new THREE.Color(), VAPOR_TRAIL = new THREE.Color(1.5, 1.5, 1.55)
/** What the chase does to whoever it reaches: the snow buries, LAST TRAIN's train runs you down. */
const caughtWord = () => (course.def.chase ? 'RUN DOWN' : 'BURIED')
/** A course's arc (m from the start line) as a street v (citylayout) — where a race's own train runs, its head level with
 *  that point of the course. (Past the line's ends, straight on.) */
const _tv = { u: 0, v: 0 }, _txz = { x: 0, z: 0 }
function streetVAt(s: number): number {
  const f = course.startI + s / 40, i0 = Math.max(0, Math.min(course.n - 2, Math.floor(f))), t = f - i0
  uvOf(course.px[i0] + (course.px[i0 + 1] - course.px[i0]) * t, course.pz[i0] + (course.pz[i0 + 1] - course.pz[i0]) * t, _tv)
  return _tv.v
}
/** YAKOU: a race's own train, set before the world draws — MIRROR BAY's maglev alongside you (race.ts pacer), LAST
 *  TRAIN's chaser on the trunk's middle track (race.aval), twice the size, its windows lit. */
function setRaceTrain(): void {
  const tr = world.cityTrain
  if (!tr) return
  tr.race = null
  if (mode !== 'race' || IN_SYSTEM) return
  const R = _rt
  if (race.pacer && course.def.train) {
    const l = course.def.train.line
    uvOf(course.px[course.startI], course.pz[course.startI], _tv)
    R.l = l; R.u = CityTrains.lineU(l, _tv.u) - TRAIN_TRACK; R.v = streetVAt(race.pacer.s); R.speed = race.pacer.v; R.y = TRAIN_Y; R.scale = 1; R.look = TRAIN_LINES[l].look
  } else if (race.aval && course.def.chase) { R.l = -1; R.u = TRUNK_I * CELL; R.v = streetVAt(race.aval.s); R.speed = race.aval.v; R.y = TRUNK_Y; R.scale = 2; R.look = 3 } else return
  tr.race = R
}
const _rt: RaceTrain = { l: 0, u: 0, v: 0, way: 1, speed: 0, y: 0, scale: 1, look: 0 }
/** AVALANCHE: the snow's cloud (src/avalanche.ts), drawn where the race says its front is. */
const avalCloud = course.def.mountain?.avalanche ? new AvalancheCloud(course) : null
if (avalCloud) scene.add(avalCloud.mesh)
/** AVALANCHE: the whiteout when the snow takes you (1 → fading). */
let buriedT = 0
/** Seconds since you were caught; the results shown for it (Esc closing them then leaves the veil to lift — pinned
 *  while the results were hidden, it held you in the whiteout: the UI critic). */
let caughtT = 0, caughtSeen = false
/** LAST TRAIN's trackside shot when it runs you down: where the camera stands, what it looks at. */
const deathCam = { set: false, pos: new THREE.Vector3(), at: new THREE.Vector3() }
/** LAST TRAIN, run down: a trackside shot — fixed beside the line where it caught you, 170 m on and out to your side,
 *  its 2.5 km blasting past your wreck as the flash fades — until the results. */
function chaseDeathCam(): void {
  if (!deathCam.set) {
    const i = Math.max(0, Math.min(course.n - 1, race.racers[0].idx)), [tx, tz] = course.tangent(i), P = player.pos
    const lat = (P.x - course.px[i]) * -tz + (P.z - course.pz[i]) * tx, sd = lat >= 0 ? 1 : -1
    const x = course.px[i] + tx * 170 - tz * sd * 150, z = course.pz[i] + tz * 170 + tx * sd * 150
    deathCam.pos.set(x, groundH(x, z) + 14, z)
    deathCam.at.set(P.x - tx * 60, groundH(P.x, P.z) + 12, P.z - tz * 60)
    deathCam.set = true
  }
  camera.position.copy(deathCam.pos); camera.up.set(0, 1, 0); camera.lookAt(deathCam.at)
  camera.fov = 58; camera.updateProjectionMatrix()
}
const HEAD_WHITE = new THREE.Color(1, 1, 1)
const _reSun = new THREE.Vector3(), _reSun2 = new THREE.Vector3()
let restT = 0
const _restP = new THREE.Vector3(), _restL = new THREE.Vector3(), _restQ = new THREE.Quaternion(), _restQ2 = new THREE.Quaternion()
if (heads) scene.add(heads.points)
if (discs) scene.add(discs.points)
if (cfGlow) scene.add(cfGlow.points)
flight.onHit = (dmg, kind) => { damageFlash = Math.min(1, damageFlash + dmg / 40); shake(Math.min(1, dmg / 30)); sound.bounce(Math.min(1, dmg / 30)); if (dmg >= 30) flash(kind === 'ground' ? 'GROUND' : 'ROCK') }
// The ice locked a control (flight.ts AIR): say which, and the way out.
flight.onFreeze = (axis) => {
  warn(axis === 1 ? 'PITCH FROZEN' : 'TURN FROZEN', 'REDUCE ALTITUDE')
  warnT = 1.6
  sound.beep(false); sound.clang(0.25)
  input.rumble(0.2, 0.5, 250)
  flightPunch -= 1.5
}
let iceWarned = false
/** After each flight step (HUNT, FREE ROAM in the air): the ICING warning as the ice builds (once, until
 *  it has mostly melted again). */
function airTick(): void {
  if (flight.ice > 0.3 && !iceWarned) { iceWarned = true; if (flight.frozen === 0) { warn('ICING', 'REDUCE ALTITUDE'); warnT = 1.6; sound.beep(false) } }
  else if (flight.ice < 0.15) iceWarned = false
}
// The frost on the glass: a pattern drawn once (ice crystals creeping in from the edges, clear in the
// middle — a CSS mask keeps it so) on one full-screen layer whose opacity is the ice — a composited fade,
// no render pass.
// (Drawn ahead, in idle time, a few crystals a slice from the start of HUNT or FREE ROAM, onto a canvas
//  that IS the layer: drawn the first frame ice showed — mid-flight — then encoded to a PNG, it took 28-40
//  ms, a dropped frame or two just as the warning came up.)
const frostEl = $('#frost')
let frostShown = -1
const frost = { cv: null as HTMLCanvasElement | null, g: null as CanvasRenderingContext2D | null, next: 0, seed: 7, queued: false }
const FROST_W = 960, FROST_H = 540, FROST_N = 46
/** Draw the frost's next crystals (all of them with no deadline): false while some are left. */
function frostDraw(deadline?: IdleDeadline): boolean {
  const W = FROST_W, H = FROST_H
  if (!frost.cv) {
    const cv = (frost.cv = document.createElement('canvas'))
    cv.width = W; cv.height = H
    cv.style.cssText = 'display:block;width:100%;height:100%'
    const g = (frost.g = cv.getContext('2d')!)
    // A rime haze thickest at the edges and corners.
    const rg = g.createRadialGradient(W / 2, H / 2, H * 0.32, W / 2, H / 2, W * 0.62)
    rg.addColorStop(0, 'rgba(225,240,255,0)'); rg.addColorStop(0.55, 'rgba(225,240,255,0.1)'); rg.addColorStop(1, 'rgba(235,246,255,0.7)')
    g.fillStyle = rg; g.fillRect(0, 0, W, H)
    g.lineCap = 'round'
  }
  const g = frost.g!
  // Fern-like crystals growing inward from points along the border (a fixed seed: the same frost each time).
  const r = () => ((frost.seed = (frost.seed * 16807) % 2147483647) / 2147483647)
  const branch = (x: number, y: number, a: number, len: number, w: number, depth: number): void => {
    const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len
    g.strokeStyle = `rgba(240,248,255,${0.25 + 0.35 * w / 3})`; g.lineWidth = w
    g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke()
    if (depth <= 0 || len < 6) return
    const n = 3 + Math.floor(r() * 3)
    for (let i = 1; i <= n; i++) {
      const t = i / (n + 1), bx = x + (x2 - x) * t, by = y + (y2 - y) * t
      const sl = len * (0.35 + r() * 0.2) * (1 - t * 0.5)
      branch(bx, by, a + 1.0, sl, w * 0.6, depth - 1)
      branch(bx, by, a - 1.0, sl, w * 0.6, depth - 1)
    }
    branch(x2, y2, a + (r() - 0.5) * 0.5, len * 0.6, w * 0.75, depth - 1)
  }
  while (frost.next < FROST_N) {
    // (One crystal is well under a millisecond: stop while the idle slice still has room.)
    if (deadline && deadline.timeRemaining() < 3) return false
    const i = frost.next++
    const side = i % 4, u = r()
    const [x, y, a] = side === 0 ? [u * W, 0, Math.PI / 2] : side === 1 ? [u * W, H, -Math.PI / 2] : side === 2 ? [0, u * H, 0] : [W, u * H, Math.PI]
    // (Longer into the corners, short mid-edge: the middle of the view stays clear.)
    const mid = side < 2 ? Math.abs(u - 0.5) * 2 : Math.abs(u - 0.5) * 2
    branch(x, y, a + (r() - 0.5) * 0.9, 28 + 70 * mid + r() * 30, 2.6, 3)
  }
  if (!frost.cv.parentNode) frostEl.append(frost.cv)
  return true
}
/** At the start of a flying mode: the frost drawn in idle slices, long before any ice. */
function frostAhead(): void {
  if (frost.queued || frost.next >= FROST_N) return
  frost.queued = true
  const slice = (d: IdleDeadline) => { if (!frostDraw(d)) requestIdleCallback(slice, { timeout: 1000 }); else frost.queued = false }
  if ('requestIdleCallback' in window) requestIdleCallback(slice, { timeout: 1000 })
  else setTimeout(() => { frostDraw(); frost.queued = false }, 1500)
}
/** Each frame: the frost layer's opacity follows the ice (the pattern finished here only if ice beat it). */
function frostFrame(play: boolean): void {
  const flying = (mode === 'hunt' || (mode === 'free' && freeAir && !system)) && !player.dead && play
  const want = flying ? Math.min(1, flight.ice * 1.15) : 0
  const q = Math.round(want * 50) / 50
  if (q === frostShown) return
  frostShown = q
  if (q > 0 && !frost.cv?.parentNode) frostDraw()
  frostEl.style.opacity = String(q)
}

// ───────────────────────── player feedback ─────────────────────────
player.onMach = (m) => {
  // (Not in the photo finish: easing down through Mach 10 at the line threw a shock dome round your craft that, slowed
  //  28×, hung over both of its shots for seconds — the recorded finishes, 2026-12-11.)
  if (photo.on) return
  // (Nor in the finish shots: easing down through Mach 1 past the line, the cone seen side-on was a hard-edged sheet across
  //  half the frame — the finish audit.)
  if (mode === 'race' && spectate && race.racers[0].finished) return
  // (Not in THUNDERHEAD's dark: the callouts printed into the gate's curtain, over the storm.)
  // (Not over GO: the launch crosses Mach 5 within the count's last beat, and the two printed together.)
  if (!STORM && countT < 0.3) flash(`MACH ${m}`)
  coneA = m === 1 ? 1.2 : m >= 7 ? 0.9 : 0.7
  shock.air(player.pos, player.fwd, player.vel, m === 1 ? 1.3 : 0.8 + m * 0.1, m === 1 ? 1.4 : 0.9)
  if (m === 1) {
    // Breaking the sound barrier off the line: the boom, a ring on the sand, the punch.
    sound.barrier('boom')
    shock.ground(player.pos.x, player.pos.z, 1.1, 1)
    fx.dust(player.pos.x, groundH(player.pos.x, player.pos.z), player.pos.z, player.vel.x * 0.3, player.vel.z * 0.3, 24, 18, 40)
    shake(0.55)
    cam.punch += 6
    impactPulse = Math.max(impactPulse, 0.6)
    input.rumble(0.8, 0.8, 300)
  } else {
    sound.machCrack(m)
    shake(0.12 + m * 0.025)
    cam.punch += 1.5
  }
}
player.onBarrier = (ph) => {
  if (ph === 'none') return
  sound.barrier(ph)
  if (ph === 'boom') {
    flash('MACH 6')
    shock.air(player.pos, player.fwd, player.vel, 1.8, 1.5)
    shock.ground(player.pos.x, player.pos.z, 1.4, 0.9)
    shake(0.6)
    coneA = 0.8
    cam.punch += 4
    input.rumble(1, 1, 500)
    fx.dust(player.pos.x, groundH(player.pos.x, player.pos.z), player.pos.z, player.vel.x * 0.4, player.vel.z * 0.4, 30, 22, 50)
  }
}
// The burner's start kick, shown as big as it was: a fresh burner the full shockwave, a quick re-press
// (almost no kick left) nothing — feathering the burner through a bend fired a bubble every flick.
player.onBoostStart = (k) => {
  if (k < 0.35) return
  // (Not on the menu: hovering START spools the ship's burner, and its kick threw a sonic bubble round it — frozen into the
  //  still as a course switch began, a glass dome over the menu: 'weird', the user.)
  if (mode === 'title') { sound.boostKick(); return }
  // (The bubble at most every 1.5 s: after a respawn the burner was pressed again and again and threw four in a second —
  //  'reads as a shield', round 12's physics critic. The kick's sound and shake still come every press.)
  const now = performance.now()
  if (now - lastKickBubble > 1500) { lastKickBubble = now; shock.air(player.pos, player.fwd, player.vel, 0.7 * k, 1.1 * k) }
  sound.boostKick(); shake(0.15 * k); cam.punch += 2 * k; input.rumble(0.6 * k, 0.3, 160)
}
let lastKickBubble = -1e9
player.onLaunch = (vy) => { sound.launch(Math.min(1, vy / 70)); cam.punch += 2 }
player.onLand = (impact, air) => {
  landDust(player, impact)
  if (impact > 40) shock.ground(player.pos.x, player.pos.z, 0.4 + impact / 150, 0.6)
  sound.land(impact)
  shake(Math.min(0.7, impact / 110))
  cam.impulse(0, -1, 0, Math.min(1.5, impact / 50))
  input.rumble(Math.min(1, impact / 80), 0.5, 180)
  if (air > 1.2) pop(`AIR ${air.toFixed(1)} S`)
}
player.onSpin = (flip) => {
  flash(flip ? 'FLIPPED' : 'SPUN OUT')
  // The moment it goes: a beat of slow motion (longer for a flip) so you see it happen.
  slowmoT = Math.max(slowmoT, flip ? 0.9 : 0.55)
  hitstop = Math.max(hitstop, 0.05)
  sound.spinOut(flip)
  sound.crash(flip)
  shake(flip ? 0.9 : 0.45)
  cam.punch -= flip ? 6 : 2
  impactPulse = Math.max(impactPulse, flip ? 1 : 0.4)
  if (flip) { damageFlash = Math.max(damageFlash, 0.6); hitstop = Math.max(hitstop, 0.06) }
  input.rumble(1, 0.8, flip ? 600 : 300)
  fx.dust(player.pos.x, groundH(player.pos.x, player.pos.z), player.pos.z, player.vel.x * 0.3, player.vel.z * 0.3, flip ? 30 : 16, 14, 30)
  if (player.hull <= 0) die()
}
player.onDriftBoost = (lvl) => {
  sound.driftRelease(lvl)
  sound.pad()
  cam.punch += lvl === 2 ? 7 : 4
  shake(0.2 + lvl * 0.1)
  input.rumble(0.5, 0.9, 200)
}
player.onCrash = (sev, big, x, y, z, nx, nz) => {
  // FREE ROAM: grinding along a face is a contact every step — one cue (sound, sparks, kick) a quarter
  // second, unless it is a real hit. (Every step, with freeRock's own on top, it rattled.)
  if (mode === 'free') { if (freeGrindCool > 0 && sev < 0.5) return; freeGrindCool = 0.25 }
  // Everything by how hard it was (amp: 0 at a touch, 1 by ~200 m/s into the face): with fixed floors — a freeze, a
  // zoom, a camera kick, a red flash — a bump at Mach 0.1 played as a Mach 100 hit (the player).
  const amp = THREE.MathUtils.smoothstep(sev, 0.015, 0.33)
  if (amp < 0.04) { sparks(x, y, z, player.vel, 4, 0.5); if (player.hull <= 0) die(); return }
  sound.crash(big)
  sparks(x, y, z, player.vel, Math.round((big ? 30 + sev * 80 : 18) * amp), 1 + sev)
  if (big) {
    // A wall: freeze a beat, zoom in, kick the camera off the rock, spray rock and sand.
    const hard = Math.min(1, sev * 1.5)
    if (amp > 0.5) hitstop = Math.max(hitstop, 0.04 + hard * 0.08)
    shake((0.35 + hard * 0.7) * amp)
    damageFlash = Math.max(damageFlash, (0.3 + hard * 0.7) * amp)
    impactPulse = Math.max(impactPulse, amp)
    cam.punch -= (3 + hard * 6) * amp
    cam.impulse(nx, 0.3, nz, (0.8 + hard * 2.5) * amp)
    input.rumble((0.6 + hard * 0.4) * amp, 1, 200 + hard * 400)
    fx.dust(x, y - 2, z, nx * 40 + player.vel.x * 0.3, nz * 40 + player.vel.z * 0.3, Math.round((10 + hard * 20) * amp), 10 + hard * 14, 25 + hard * 25)
    debris(x, y, z, nx, nz, Math.round((6 + hard * 18) * amp))
    if (hard > 0.5) fx.explosion(x, y, z, player.vel.x * 0.4, 0, player.vel.z * 0.4, 0.4)
  } else {
    shake(0.3 * amp)
    damageFlash = Math.max(damageFlash, 0.25 * amp)
    impactPulse = Math.max(impactPulse, 0.4 * amp)
    cam.impulse(nx, 0.4, nz, 0.5 * amp)
    input.rumble(0.5 * amp, 0.8, 120)
    debris(x, y, z, nx, nz, Math.round(6 * amp))
  }
  if (player.hull <= 0) die()
}

function sparks(x: number, y: number, z: number, v: THREE.Vector3, n: number, k: number): void {
  for (let i = 0; i < n; i++) {
    const e = resetE()
    e.x = x; e.y = y; e.z = z
    e.vx = v.x * 0.85 + (Math.random() - 0.5) * 160 * k; e.vy = Math.random() * 90 * k; e.vz = v.z * 0.85 + (Math.random() - 0.5) * 160 * k
    e.life = 0.3 + Math.random() * 0.5; e.size0 = 0.5; e.size1 = 0.25
    e.r = 6; e.g = 3.2; e.b = 1.2; e.a = 1; e.drag = 1.4; e.grav = 60; e.streak = 1
    fx.glow.emit(e)
  }
}
/** Chunks of rock (dark, falling) knocked off a wall. */
function debris(x: number, y: number, z: number, nx: number, nz: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const e = resetE()
    e.x = x; e.y = y + Math.random() * 2; e.z = z
    const sp = 30 + Math.random() * 70
    e.vx = nx * sp + player.vel.x * 0.5 + (Math.random() - 0.5) * 40; e.vy = 20 + Math.random() * 50; e.vz = nz * sp + player.vel.z * 0.5 + (Math.random() - 0.5) * 40
    e.life = 0.8 + Math.random() * 0.7; e.size0 = 0.8 + Math.random() * 1.4; e.size1 = e.size0
    e.r = 0.22; e.g = 0.08; e.b = 0.04; e.a = 1; e.r1 = 1; e.g1 = 1; e.b1 = 1; e.drag = 0.6; e.grav = 70
    fx.smoke.emit(e)
  }
}
/** A ring of sand thrown out on landing. */
function landDust(p: Player, impact: number): void {
  const g = groundH(p.pos.x, p.pos.z)
  const n = Math.round(8 + Math.min(30, impact / 3))
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2
    const sp = 20 + impact * 0.6
    const e = resetE()
    e.x = p.pos.x; e.y = g + 0.6; e.z = p.pos.z
    e.vx = p.vel.x * 0.35 + Math.cos(a) * sp; e.vy = 4 + Math.random() * 10; e.vz = p.vel.z * 0.35 + Math.sin(a) * sp
    e.life = 1.2 + Math.random(); e.size0 = 3; e.size1 = 12 + impact * 0.15
    e.r = DUST[0]; e.g = DUST[1]; e.b = DUST[2]; e.a = 0.45; e.drag = 2.2; e.grav = 4
    fx.smoke.emit(e)
  }
}

/** HUNT: the next craft, called (R / Y) after one was lost. */
function huntNext(): void {
  huntLost = false; huntNextReq = false
  // (The wide shot outlived the respawn — 3-4 s on the old wreck while the new craft was km away, every death.)
  bigWreckCam.stop()
  // (Back up from the loss's duck: it stayed at 40% for the rest of the hunt.)
  sound.revive()
  huntSpawn(flight.pos.x, flight.pos.z, Math.atan2(flight.fwd.x, flight.fwd.z), false)
  flight.ghost = 3
  flight.syncTo(player)
  fcam.snap()
  cam.endCrash()
  huntWreck = null
  for (const t of visuals.get(player)!.trail) t.reset()
  // (What the lost one left goes with it: the crater sinks, its fires die down.)
  if (crater.on) crater.sink = 1.5
  for (const f of fires) f.life = Math.min(f.life, f.t + 1.5)
}
/** R — or Y on a pad: in a race, back to the last gate, or after a crash the repair (not before you have seen it,
 *  1.5 s, never mid-reassembly); in HUNT, the next craft once one is lost. */
/** Kept flying past the results (Esc on the card): R races again from there (it did nothing, nothing said so — the bug hunt). */
let keptFlying = false
function pressR(): void {
  if (photo.on) return
  if (mode === 'hunt') { if (huntLost && huntLook <= 0) huntNextReq = true; return }
  if (mode === 'race' && keptFlying && race.racers[0].finished) { startRace(); return }
  if (mode !== 'race' || race.state !== 'racing') return
  const me = race.racers[0]
  if (me.finished) return
  if (player.crashing || me.waitRepair) { if (repairLock <= 0) repairReq = true; return }
  if (reassembleT >= 0) return
  // (In the next sim step, and recorded (bit 64): done here, between steps, a saved run with an R in it replayed
  //  differently from there on — the code critic.)
  backReq = true
}
/** R, back to the last gate: asked by the key, done in the sim step (backStep). */
let backReq = false
function backStep(me: import('./race').Racer, rb: boolean): void {
  if (!rb || race.state !== 'racing' || me.finished || player.crashing || me.waitRepair || reassembleT >= 0) return
  race.respawn(me)
  const v = visuals.get(player)!
  v.lastDust.copy(player.pos)
  for (const t of v.trail) t.reset()
  cam.snap(player.heading)
  if (race.isAir) fcam.snap()
}
function die(): void {
  if (player.dead) return
  player.dead = true
  player.hull = 0
  fx.explosion(player.pos.x, player.pos.y + 1, player.pos.z, player.vel.x * 0.7, 10, player.vel.z * 0.7, 2.2)
  sound.death()
  shake(1)
  slowmoT = 1.4
  if (mode === 'race') {
    race.racers[0].respawnT = 1.8
    setTimeout(() => { if (mode === 'race') sound.revive() }, 1800)
  } else { const id = runId; setTimeout(() => { if (id === runId) showHuntOver() }, 2200) }
}

// ───────────────────────── HUD ─────────────────────────
const hud = $('#hud')
// Tips (src/tips.ts): one quiet line at the moment it matters, once each.
const tips = new Tips($('#tip'))
let missedCount = 0, burnHeld = 0
const tipCtx: import('./tips').TipCtx = { mode: 'title', course: '', t: 0, km: 0, mach: 0, burning: false, burnHeld: 0, wake: 0, drifting: false, slip: 0, spin: false, airborne: false, hull: 100, missed: 0, place: 1, lap: 1, dartNear: false, darts: 0, kills: 0, overheat: false, agl: 0, water: 0 }
function updateTips(dt: number): void {
  const c = tipCtx
  // (An ORBIT race: none of the ground's tips apply — the controls card says what it needs.)
  if (mode === 'title' || mode === 'free' || (mode === 'race' && race.isAir)) { tips.hide(); return }
  if (paused || overlay || player.dead || (mode === 'race' && race.state === 'grid')) return
  sectHold = Math.max(0, sectHold - dt)
  if (sectHold > 0) return
  burnHeld = player.burning ? burnHeld + dt : 0
  const me = race.racers[0]
  // (None in a race's last ~6 km: CLOUD FOREST's second jump lands there, and its "In the air…" tip sat over FINAL GATE and
  //  the finish — the art critic, round 3.)
  if (mode === 'race' && race.toGo(me) < 6000) { tips.hide(); return }
  // (Nor while you're wrecked: a steering tip sat over the wreck and its REPAIR prompt — the UI critic, 2026-12-29.)
  if (player.crashing || me.waitRepair) { tips.hide(); return }
  const lapI = (course.finishI - course.startI) / (course.def.laps ?? 1)
  c.mode = mode; c.course = course.def.id; c.t = runTime
  c.km = mode === 'race' ? (((me.idx - course.startI) % lapI) * 40) / 1000 : 0
  c.lap = mode === 'race' ? 1 + Math.floor(Math.max(0, me.idx - course.startI) / lapI) : 1
  c.mach = player.mach; c.burning = player.burning; c.burnHeld = burnHeld; c.wake = player.wake
  c.drifting = player.drifting; c.slip = player.slip; c.spin = player.spin > 0; c.airborne = player.airborne && player.airTime > 0.3
  c.hull = player.hull; c.missed = missedCount; c.place = me.place
  c.dartNear = mode === 'hunt' && !!noseTarget(); c.darts = darts.alive; c.kills = kills; c.overheat = cannon.lockout > 0; c.agl = flight.agl
  c.water = player.water
  tips.update(dt, c)
}
const machNum = $('#mach .num')
const kmsEl = $('#mach .kms')
const barCells = Array.from(document.querySelectorAll<HTMLElement>('#bar i'))
const hullEl = $('#hull')
const hullFill = $('#hull .fill')
const machLab = $('#mach .lab')
const scoreEl = $('#score')
const scoreNum = $('#score .num')
const scoreSub = $('#score .sub')
const lockEl = $('#lock')
const arrowEl = $('#arrow'), arrowLbl = $('#arrowlbl')
const flashEl = $('#flash')
const warnEl = $('#warn')
const hintsEl = $('#hints')
const ctlHintEl = $('#ctlhint')
// The controls card: every mode's, on a pad its buttons. It shows as each mode starts (whatever the tips setting:
// "controls unknown to even me, new user won't know", 2026-11-28), and H — Back on a pad — pins it open or shut.
const rows = (a: string[]): string => a.map((h) => `<div>${h}</div>`).join('')
const HINTS = {
  // (Each a line: worded long, they wrapped in two and three — "STEERING / LOCKS".)
  race: rows(['<b>W</b>THROTTLE · OFF IT, YOU COAST', '<b>SHIFT</b>AFTERBURNER · STEERING LOCKS', '<b>A D · Q E</b>STEER · STRAFE', '<b>S + STEER</b>DRIFT · STRAIGHTEN TO BOOST', '<b>GRIP</b>PAST THE LINE YOU SLIDE · RED: STEER BACK', '<b>IN THE AIR</b>S DIVES · STEER TO LAND STRAIGHT', '<b>R</b>BACK TO THE LAST GATE · REPAIRS', '<b>T</b>INSTANT REPLAY · S SAVES A CLIP']),
  racePad: rows(['<b>RT</b>THROTTLE · OFF IT, YOU COAST', '<b>X</b>AFTERBURNER · STEERING LOCKS', '<b>STICKS</b>STEER · STRAFE', '<b>LT + STEER</b>DRIFT · STRAIGHTEN TO BOOST', '<b>GRIP</b>PAST THE LINE YOU SLIDE · RED: STEER BACK', '<b>IN THE AIR</b>LT DIVES · STEER TO LAND STRAIGHT', '<b>Y</b>BACK TO THE LAST GATE · REPAIRS']),
  hunt: rows(['<b>MOUSE · J</b>CANNON · SHORT BURSTS (IT OVERHEATS)', '<b>GOLD RING</b>AIM THERE · RED: YOUR ROUNDS WILL HIT', '<b>F (HOLD)</b>PAINT UP TO 4 LOCKS · RELEASE: MISSILES', '<b>A D</b>TURN (THE CRAFT BANKS ITSELF)', '<b>SPACE · C</b>NOSE UP · NOSE DOWN', '<b>Q E</b>ROLL', '<b>W · S</b>THROTTLE · AIR BRAKE (SHAKES A TAIL)', '<b>SHIFT</b>BURNER (SPENDS THE ENERGY BAR)', '<b>R</b>CRAFT LOST: LAUNCH THE NEXT', '<b>HIGH UP</b>THE AIR THINS AND ICES YOU · COME DOWN TO THAW']),
  huntPad: rows(['<b>RB</b>CANNON · SHORT BURSTS (IT OVERHEATS)', '<b>GOLD RING</b>AIM THERE · RED: YOUR ROUNDS WILL HIT', '<b>LB (HOLD)</b>PAINT UP TO 4 LOCKS · RELEASE: MISSILES', '<b>LEFT STICK</b>TURN · NOSE UP / DOWN (A / B TOO)', '<b>RIGHT STICK</b>ROLL', '<b>RT · LT</b>THROTTLE · AIR BRAKE (SHAKES A TAIL)', '<b>X</b>BURNER (SPENDS THE ENERGY BAR)', '<b>Y</b>CRAFT LOST: LAUNCH THE NEXT', '<b>HIGH UP</b>THE AIR THINS AND ICES YOU · COME DOWN TO THAW']),
  free: '', system: '',
  // An ORBIT race (docs/ORBIT-RACE.md): flown — and height, heat and the aurora are the race.
  // (RE-ENTRY its own rows: its heat is a band, its ground is real, and it has no curtains — it showed AURORA's: the art
  //  critic.)
  orbit: rows(['<b>W</b>THROTTLE (OFF IT, YOU COAST)', '<b>SHIFT</b>BURNER (SPENDS ENERGY)', '<b>A D</b>TURN', '<b>SPACE · C</b>NOSE UP · NOSE DOWN', '<b>Q E</b>ROLL', '<b>S</b>RETRO: SLOW DOWN BEFORE THE AIR', '<b>HEIGHT</b>DIVING GAINS SPEED, CLIMBING COSTS IT', ...(course.def.air?.model ? ['<b>HEAT</b>THE BURN ~100–35 KM · BRAKE FROM ~130 KM, BEFORE IT SHOWS · FULL: THROTTLE LOCKED TILL IT COOLS · HELD FULL WITHOUT BRAKING, YOU BURN UP', '<b>GROUND</b>BELOW 30 KM THE GROUND AND THE MESAS ARE SOLID · MEET THEM HARD, YOU WRECK'] : ['<b>HEAT</b>BELOW ~110 KM THE AIR HEATS YOU · FULL, OVERHEAT: NO BURNER, SPEED LOST', '<b>AURORA</b>FLY THROUGH A CURTAIN\'S BRIGHT FOLD: +MACH 4']), '<b>TRAILS</b>RIDE A RIVAL\'S TRAIL: SLIPSTREAM · PULLED ON, BURNER REFILLED', '<b>R</b>BACK TO THE LAST RING · AFTER A WRECK, THE REPAIR']),
  orbitPad: rows(['<b>RT</b>THROTTLE (OFF IT, YOU COAST)', '<b>X</b>BURNER (SPENDS ENERGY)', '<b>LEFT STICK</b>TURN · NOSE UP / DOWN', '<b>RIGHT STICK</b>ROLL', '<b>LT</b>RETRO: SLOW DOWN BEFORE THE AIR', '<b>HEIGHT</b>DIVING GAINS SPEED, CLIMBING COSTS IT', ...(course.def.air?.model ? ['<b>HEAT</b>THE BURN ~100–35 KM · BRAKE FROM ~130 KM, BEFORE IT SHOWS · FULL: THROTTLE LOCKED TILL IT COOLS · HELD FULL WITHOUT BRAKING, YOU BURN UP', '<b>GROUND</b>BELOW 30 KM THE GROUND AND THE MESAS ARE SOLID · MEET THEM HARD, YOU WRECK'] : ['<b>HEAT</b>BELOW ~110 KM THE AIR HEATS YOU · FULL, OVERHEAT: NO BURNER, SPEED LOST', '<b>AURORA</b>FLY THROUGH A CURTAIN\'S BRIGHT FOLD: +MACH 4']), '<b>TRAILS</b>RIDE A RIVAL\'S TRAIL: SLIPSTREAM · PULLED ON, BURNER REFILLED', '<b>Y</b>BACK TO THE LAST RING · AFTER A WRECK, THE REPAIR']),
}
let hintsKey: 'race' | 'hunt' | 'free' | 'system' | 'orbit' = 'race'
let hintsT = 0, hintsPinned = false, hintsPad = false
function hintsHtml(): string {
  const k = hintsKey, pad = input.usingPad
  const base = k === 'race' ? (pad ? HINTS.racePad : HINTS.race) : k === 'hunt' ? (pad ? HINTS.huntPad : HINTS.hunt) : k === 'orbit' ? (pad ? HINTS.orbitPad : HINTS.orbit) : HINTS[k]
  // (In a LAN party: the quick-chat keys, which nothing else on screen tells you.)
  // (On the lobby alone: the card is built as a mode starts, before the party's race state is set — a dogfight's card
  //  showed the solo R row and no quick chat.)
  if (!(party?.lobby && base)) return base
  // (The dogfight respawns you itself: R's row said "the next one" to no purpose — the UI critic.)
  const b2 = party.lobby.mode === 'hunt' ? base.replace(/<div><b>[RY]<\/b>CRAFT LOST: LAUNCH THE NEXT<\/div>/, '<div><b>SHOT DOWN</b>BACK IN 3 S IN A NEW CRAFT</div>') : base
  return b2 + rows([pad ? '<b>D-PAD</b>QUICK CHAT · ▲ GG · ▶ NICE ONE · ▼ WAIT UP · ◀ CATCH ME' : '<b>1 2 3 4</b>QUICK CHAT · GG · NICE ONE · WAIT UP · CATCH ME'])
}
/** The card for this mode, for `sec` seconds (or until H, if pinned). */
function showHints(key: typeof hintsKey, sec: number): void {
  hintsKey = key; hintsPad = input.usingPad
  hintsEl.innerHTML = hintsHtml()
  hintsT = sec
  hintsEl.style.opacity = '0.88'
}
function toggleHints(): void {
  hintsPinned = !hintsPinned
  hintsEl.innerHTML = hintsHtml(); hintsPad = input.usingPad
  hintsT = 0
  hintsEl.style.opacity = hintsPinned ? '0.88' : '0'
}
let ctlHintShown = ''
function updateHints(dt: number): void {
  const play = mode !== 'title' && !overlay
  // (Written only when it changes: a DOM write a frame restyles the page every frame — audit, 2026-11-28.)
  const want = play ? `<b>${input.usingPad ? 'BACK' : 'H'}</b> CONTROLS` : ''
  if (want !== ctlHintShown) { ctlHintShown = want; ctlHintEl.style.display = play ? 'block' : 'none'; if (play) ctlHintEl.innerHTML = want }
  if (input.takeHelp() && play) toggleHints()
  // (A pad's quick chat in a party: the d-pad, up GG, right NICE ONE, down WAIT UP, left CATCH ME.)
  // (Not on the sharp title menu: there the d-pad moves the focus — quick chat is 1–4.)
  { const dp = input.takeDpad(); if (dp >= 0 && party?.lobby && !(tmenu && mode === 'title')) netChat(dp) }
  // (A pad's TAB, watching a party race: A, the next friend.)
  if (input.takePadA() && watchTarget()) watchIdx++
  const on = hintsPinned || hintsT > 0
  if (on && hintsPad !== input.usingPad) { hintsPad = input.usingPad; hintsEl.innerHTML = hintsHtml() }
  if (hintsT > 0 && !hintsPinned) { hintsT -= dt; if (hintsT <= 0) hintsEl.style.opacity = '0' }
}
const debugEl = $('#debug')
// (EJECTA's debris is not solid: blocks strewn round every crater, the field wrecked itself on them all race — the
//  danger is the impact, and its zone the AI steers round from the throw.)
const raceEl = $('#race')
const standEl = $('#stand')
const standRows: Racer[] = []
/** The standings as shown (with hysteresis), and how long each has been ahead of the one shown above it. */
const dispOrder: Racer[] = [], upT = new Map<Racer, number>()
let posShown = 0, posShownT = -9
let gapsTop = -1
const gapsEl = document.getElementById('gaps') as HTMLElement
const standEls = Array.from({ length: 10 }, () => {
  const el = document.createElement('div'), name = document.createElement('span'), gap = document.createElement('span')
  gap.className = 'g'; el.append(name, gap); standEl.append(el)
  return { el, name, gap, who: null as Racer | null, c: -1 }
})
const countEl = $('#count')
const mini = $<HTMLCanvasElement>('#mini')
const reticle = $('#reticle')
let flashT = 0
let warnT = 0
let countT = 0

// ───────────────────────── the menu ─────────────────────────
// Mouse first (keys too): RACE / HUNT tabs, a course card per course with the whole layout drawn
// beside it, the ship picker (the ship on screen changes as you pick), START, SETTINGS.
// (Kept across a world switch — a page swap: picking a world used to drop you back to RACE.)
let menuMode: 'race' | 'hunt' | 'free' = (() => { try { const m = sessionStorage.getItem('dbu-mode'); return m === 'hunt' || m === 'free' ? m : 'race' } catch { return 'race' } })()
const SHIP_DESC = ['Classic hull, balanced lines', 'Classic hull, heavy, side pods', 'Classic hull, needle nose and canards', 'Lofted hull, twin-fin arrow', 'Lofted hull, wide and heavy', 'Lofted hull, long, one tall fin', 'Ion drive, one great ring']
function showCourse(): void {
  const title = $('#title')
  title.classList.toggle('hunt', menuMode === 'hunt')
  title.classList.toggle('free', menuMode === 'free')
  for (const b of title.querySelectorAll<HTMLButtonElement>('.tabs button')) b.classList.toggle('on', b.dataset.mode === menuMode)
  const worlds = $('#worlds')
  if (!worlds.childElementCount) for (const w of WORLDS) {
    const el = document.createElement('div')
    el.className = 'w'
    el.dataset.w = w.id
    // (Pointing at a world boots it behind the menu: clicking it is then a cross-fade, not a load.)
    el.onpointerenter = () => {
      if (w.id === pickedWorld || w.id === 'space') return
      let last: string | null = null
      try { last = localStorage.getItem('dbu-course-' + w.id) } catch { /* blocked */ }
      const c = COURSES.find((x) => x.id === last && inMenuWorld(x, w.id, menuMode)) ?? COURSES.find((x) => inMenuWorld(x, w.id, menuMode))
      if (c) prewarmSoon(c.id)
    }
    el.onpointerleave = () => clearTimeout(warmT)
    el.onclick = () => {
      // ORBIT is somewhere to fly, and to race (its ORBIT races) — not to HUNT: picking it from HUNT switches to
      // FREE ROAM.
      if (w.id === 'space' && menuMode === 'hunt') { menuMode = 'free'; showCourse() }
      if (pickedWorld === w.id) return
      pickedWorld = w.id
      // Back to the course last raced in that world, else its first.
      let last: string | null = null
      try { last = localStorage.getItem('dbu-course-' + w.id) } catch { /* blocked */ }
      const i = COURSES.findIndex((c) => c.id === last && inMenuWorld(c, w.id, menuMode))
      pickedCourse = i >= 0 ? i : COURSES.findIndex((c) => inMenuWorld(c, w.id, menuMode))
      // A world is built at load (its sky, ground and landforms compile in): the next one boots
      // behind this menu and cross-fades in (swapTo).
      // (The next world asked for first, the menu redrawn after: the other way round the frame came ~70 ms later — two menu
      //  redraws before the boot could begin.)
      swapTo(COURSES[pickedCourse].id, false)
      return
    }
    const n = COURSES.filter((c) => menuWorldOf(c) === w.id).length
    el.tabIndex = 0
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click() } }
    el.innerHTML = `<i class="sun"></i><i class="hz"></i><b>${w.name}</b><small>${w.blurb}</small><em class="wc"></em>`
    // (Each world's own view: the thumbnail, and the banner over it when picked.)
    el.style.backgroundImage = `url(./worlds/${w.id}.jpg)`
    void n
    worlds.append(el)
  }
  // The banner's ◀ ▶: the world before / after the picked one, round the row.
  if (!$('#wb-prev').onclick) for (const [id, d] of [['#wb-prev', -1], ['#wb-next', 1]] as const) $(id).onclick = () => {
    const ws = [...worlds.children] as HTMLElement[], k = ws.findIndex((e) => e.dataset.w === pickedWorld)
    ws[(k + d + ws.length) % ws.length]?.click()
  }
  for (const el of worlds.children) {
    const e = el as HTMLElement
    e.classList.toggle('on', e.dataset.w === pickedWorld)
    // How many of the world's races you have run: a world still to explore reads at a glance.
    const cs = COURSES.filter((c) => inMenuWorld(c, e.dataset.w as Biome, 'race')), done = cs.filter((c) => bestOf(c.id) !== null).length
    const wc = e.querySelector('.wc') as HTMLElement | null, t = cs.length ? `${done}/${cs.length}` : ''
    if (wc && wc.textContent !== t) { wc.textContent = t; wc.classList.toggle('all', done === cs.length) }
    e.classList.toggle('fresh', worldAllNew(e.dataset.w!))
    // The picked world's banner: its view, its name, its line — and in a race, how much of it you have raced.
    if (e.dataset.w === pickedWorld) {
      const w = WORLDS.find((x) => x.id === pickedWorld)!, bn = $('#wbanner'), img = `url("./worlds/${w.id}.jpg")`
      if (bn.style.backgroundImage !== img) bn.style.backgroundImage = img
      $('#wb-name').textContent = w.name
      const raced = menuMode === 'race' && cs.length > 0
      $('#wb-line').innerHTML = `${worldAllNew(w.id) ? '<i class="nw">NEW</i>' : ''}${w.blurb}`
      const tk = $('#wb-ticks')
      tk.innerHTML = raced ? cs.map((_c, k) => `<i class="${k < done ? 'f' : ''}"></i>`).join('') + `<em>${done} / ${cs.length} RACED</em>` : ''
      tk.classList.toggle('all', raced && done === cs.length)
    }
  }
  const cards = $('#courses')
  if (!cards.childElementCount) COURSES.forEach((_d, i) => {
    const el = document.createElement('div')
    el.className = 'c'
    el.tabIndex = 0
    el.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); el.click() } }
    el.onclick = () => { pickedCourse = i; showCourse(); if (COURSES[i] !== course.def) prewarm(COURSES[i].id, false, undefined, true) }
    // (Pointing at another course boots it behind the menu: START is then a cross-fade, not a load.)
    el.onpointerenter = () => { if (COURSES[i] !== course.def) prewarmSoon(COURSES[i].id) }
    el.onpointerleave = () => clearTimeout(warmT)
    cards.append(el)
  })
  COURSES.forEach((d, i) => {
    const el = cards.children[i] as HTMLElement, b = bestOf(d.id)
    el.classList.toggle('on', i === pickedCourse)
    el.style.display = inMenuWorld(d, pickedWorld, 'race') ? '' : 'none'
    // (Blurbs are written as tags in capitals: shown as a sentence.)
    const words = d.blurb.split(' · ').map((t) => t.toLowerCase())
    const line = words.join(', ').replace(/^./, (c) => c.toUpperCase()).replace(/\bmach\b/g, 'Mach') + '.'
    const laps = d.laps && d.laps > 1 ? ` · ${d.laps} laps` : ''
    el.innerHTML = `<b>${MEDAL_HTML[earnedMedal(d, b)]}${d.name}${courseTags(d.id, b)}</b><span class="best${b === null ? ' km' : ''}">${b !== null ? fmtLap(b) : lineKm(d) + ' km' + laps}</span><small>${line}</small>`
  })
  // (The picked course scrolled into the list's view: YAKOU's list runs past its fold, and LAST TRAIN, picked, sat
  //  under it — the UI critic.)
  ;(cards.children[pickedCourse] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' })
  // Paint swatches (built once; the picked ones ringed).
  for (const [id, list, key] of [['#sw-body', BODY_COLORS, 'body'], ['#sw-trim', TRIM_COLORS, 'trim']] as const) {
    const box = $(id)
    if (!box.childElementCount) for (const c of list) {
      const el = document.createElement('i')
      el.style.background = hex(c)
      el.title = hex(c)
      el.onclick = () => {
        myPaint[key] = c
        myCraft.setPaint(myPaint)
        savePaint()
        showCourse()
      }
      box.append(el)
    }
    list.forEach((c, i) => (box.children[i] as HTMLElement).classList.toggle('on', c === myPaint[key]))
  }
  // Your race number (00–99): − / + or type two digits. (It was always 07: the saved number was never read.)
  {
    const box = $('#sw-num'), inp = $<HTMLInputElement>('#num-in')
    const setNum = (n: number) => { myPaint.number = String(((n % 100) + 100) % 100).padStart(2, '0'); inp.value = myPaint.number; myCraft.setPaint(myPaint); savePaint() }
    if (!box.dataset.wired) {
      box.dataset.wired = '1'
      box.querySelectorAll('button').forEach((b) => { b.onclick = () => setNum(+myPaint.number + +(b.dataset.d ?? 0)) })
      inp.oninput = () => { inp.value = inp.value.replace(/\D/g, '').slice(0, 2) }
      inp.onchange = () => { if (inp.value) setNum(+inp.value); else inp.value = myPaint.number }
      // (Typed digits stay in the box: the game's keys listen on the window.)
      inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' || e.key === 'Escape') inp.blur() }
      inp.onkeyup = (e) => e.stopPropagation()
    }
    if (document.activeElement !== inp) inp.value = myPaint.number
  }
  // Livery, finish, exhaust: rows of small named buttons.
  for (const [id, names, key] of [['#sw-livery', LIVERIES, 'livery'], ['#sw-finish', FINISHES, 'finish'], ['#sw-flame', FLAMES, 'flame']] as const) {
    const box = $(id)
    if (!box.childElementCount) names.forEach((n, i) => {
      const b = document.createElement('button')
      b.type = 'button'; b.textContent = n
      b.onclick = () => { myPaint[key] = i; myCraft.setPaint(myPaint); savePaint(); showCourse() }
      box.append(b)
    })
    names.forEach((_n, i) => (box.children[i] as HTMLElement).classList.toggle('on', i === (myPaint[key] ?? 0)))
  }
  if (netStartLabel()) { /* the party's */ } else $('#start').textContent = swapPending ? `LOADING ${swapPending}…` : pickLoading ? `LOADING ${pickLoading}…` : menuMode === 'hunt' ? 'START HUNT' : menuMode === 'free' ? (IN_SYSTEM ? 'LAUNCH INTO ORBIT' : 'START FREE ROAM') : 'START RACE'
  $('#ship-name').textContent = MODELS[shipPick]
  $('#ship-desc').textContent = SHIP_DESC[shipPick]
  $('#ship-desc').title = 'Every craft handles the same: the choice is looks.'
  if (menuMode === 'hunt') {
    // The bar carries the hunt's own plan: what it is, and how it scores.
    $('#tp-name').textContent = 'HUNT'
    $('#tp-blurb').textContent = 'Six waves in the sky: darts, lancers, interceptors. Kills score more the faster you fly.'
    const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
    $('#tp-stats').innerHTML = cell(WORLDS.find((w) => w.id === BIOME)?.name ?? '', 'World') + cell('× Mach', 'Score multiplier') + cell('6 waves', 'Then it ends') + cell((() => { try { return localStorage.getItem('dbu-hunt-best') ?? '—' } catch { return '—' } })(), 'Your best')
    $('#tp-info').textContent = '' // (the keys are in the footer: they showed twice)
  } else if (menuMode === 'free' && IN_SYSTEM) {
    $('#title .free-only.huntinfo').innerHTML = '<b>HOW IT PLAYS</b><p>You start in orbit beside RED MESA. Every world is marked with its name and distance: point the nose at one and hold Shift to cruise — you slow down by yourself as you arrive.</p><p>Fly within 3,000 km of a world and you are there, coming down to its ground. Climb back out past 1,500 km to return here and pick another.</p><p>Far to go? Put a marker under the nose and press J: the jump drive spools up and throws you past light speed, out just short of it.</p>'
    $('#tp-name').textContent = 'ORBIT'
    $('#tp-blurb').textContent = 'A star and its six worlds. Hold Shift to cruise between them; fly down to any one and you are there.'
    const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
    $('#tp-stats').innerHTML = cell('5', 'Worlds') + cell('Shift', 'Cruise') + cell('3,000 km', 'Fly down below') + cell('1,500 km', 'Climb out above')
    $('#tp-info').textContent = ''
  } else if (menuMode === 'free') {
    $('#tp-name').textContent = 'FREE ROAM'
    $('#tp-blurb').textContent = 'No race, no clock. Drive up any rock, take off on Space and fly, land anywhere — gently: hard landings and rock hurt.'
    const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
    $('#tp-stats').innerHTML = cell(WORLDS.find((w) => w.id === BIOME)?.name ?? '', 'World') + cell('Hull', 'Damage') + cell('Space · C', 'Nose up · down') + cell(String(shards.total), 'Crystals found')
    $('#tp-info').textContent = ''
  } else if (!tmenu) drawTrackPreview(COURSES[pickedCourse])
  tmenu?.render(menuView())
}
/** A course's blurb (written as tags in capitals) as a sentence. */
const blurbLine = (d: CourseDef): string => d.blurb.split(' · ').map((t) => t.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase()).replace(/\bmach\b/g, 'Mach')
/** Gates for the whole race, as the race screen counts them (start and finish lines aside): the loaded course knows exactly. */
const gatesOf = (d: CourseDef): number => (d === course.def ? course.cps.length - 2 : d.gatesAt ? d.gatesAt.length : Math.round((d.km * 1000 * (d.laps ?? 1)) / d.gateEvery) - 1)
/** The old menu's key line for a mode, as [[keycaps], what] (its .keys row is the one source). */
function keysOf(sel: string): [string[], string][] {
  const out: [string[], string][] = []
  let cur: [string[], string] | null = null
  for (const n of document.querySelector(sel)?.childNodes ?? []) {
    if (n instanceof HTMLElement && n.classList.contains('kc')) { cur = [(n.textContent ?? '').split(' '), '']; out.push(cur) }
    else if (cur && n.nodeType === 3) cur[1] += n.textContent ?? ''
  }
  return out.map(([k, t]) => [k, t.trim().replace(/^./, (c) => c.toUpperCase())])
}
/** The old menu's HOW IT PLAYS list (a <dl>, or paragraphs) as [term, text] rows. */
function howRows(sel: string): [string, string][] {
  const box = document.querySelector(sel)
  if (!box) return []
  const dts = [...box.querySelectorAll('dt')]
  if (dts.length) return dts.map((dt) => [(dt.textContent ?? '').trim(), dt.nextElementSibling?.innerHTML ?? ''])
  return [...box.querySelectorAll('p')].map((p) => ['', p.innerHTML])
}
const RIVAL_VALS = [-0.7, 0, 1, 2.2, 4.5]
/** What the sharp menu shows (src/titlemenu.ts): read from the game's own state on every showCourse(). */
function menuView(): MenuView {
  const raceList = (w: string) => COURSES.filter((c) => inMenuWorld(c, w as Biome, 'race'))
  const worlds = WORLDS.map((w) => { const cs = raceList(w.id); return { id: w.id, name: w.name, blurb: w.blurb, raced: cs.filter((c) => bestOf(c.id) !== null).length, total: cs.length, fresh: worldAllNew(w.id), thumb: `url(./worlds/${w.id}.jpg)` } })
  const next = nextCourseId()
  const lobby = party?.lobby ?? null
  const courses = COURSES.map((d, i) => ({ d, i })).filter(({ d }) => inMenuWorld(d, pickedWorld, 'race')).map(({ d, i }) => {
    // (Online: one source for every number beside it — the board's time for this format, a better one waiting to post
    //  marked so, offline this device's marked so: src/onlineui.ts menuBest.)
    const mb = OUI ? OUI.menuBest(d.id, subMode) : null, b = mb ? mb.t : bestOf(d.id)
    const m = earnedMedal(d, mb?.note === 'posting' ? OUI?.onlineBest(d.id, subMode) ?? null : b), laps = d.laps ?? 1
    const flag = d.id === next ? 'Next up' : b === null && isNewCourse(d.id) && !worldAllNew(menuWorldOf(d)) ? 'New' : laps > 1 ? `${laps} laps` : ''
    return { i, name: d.name, line: blurbLine(d) + '.', km: String(lineKm(d)), laps, best: b !== null ? fmtLap(b) : null, ...(mb?.note && b !== null ? { bestNote: mb.note } : {}), medal: m ? medalSvg(m, 14) : '', gold: fmtLap(medals(d, race.aiBoost)[0]), gates: gatesOf(d), racers: d.racers ?? 10, flag }
  })
  let how: MenuHow | null = null
  // (The course slot in HUNT and FREE ROAM: what it is, one line, its numbers — as a course's distance / gates / best.)
  const label = 'How it plays'
  if (menuMode === 'hunt') {
    if (lobby?.mode === 'hunt') how = { label, value: 'Dogfight', line: 'Shoot your friends down, first to the kill count wins', cells: [['First to', String(lobby.rules.frags)], ['Pilots', String(lobby.members.length)]], none: '', sketch: 'hunt', rows: howRows('#title .pt-dog'), keys: keysOf('#title .keys .hunt-keys') }
    else {
      let best = ''
      try { best = localStorage.getItem('dbu-hunt-best') ?? '' } catch { /* blocked */ }
      how = { label, value: 'Six waves', line: 'Kills score more the faster you fly', cells: [['Waves', '6'], ['Score', 'Kills × Mach'], ['Your best', best]], none: 'No score', sketch: 'hunt', rows: howRows('#title .hunt-only.huntinfo:not(.pt-dog)'), keys: keysOf('#title .keys .hunt-keys') }
    }
  } else if (menuMode === 'free') {
    how = IN_SYSTEM
      ? { label, value: 'The system', line: 'A star and its worlds, hold Shift to cruise between them', cells: [['Worlds', '5'], ['Cruise', 'Hold Shift']], none: '', sketch: 'free', rows: howRows('#title .free-only.huntinfo'), keys: keysOf('#title .keys .free-keys') }
      : { label, value: 'Open world', line: 'Anywhere in the world, no gates, no clock', cells: [['Crystals', String(shards.total)], ['Hull', 'Hard landings cost it']], none: '', sketch: 'free', rows: howRows('#title .free-only.huntinfo'), keys: keysOf('#title .keys .free-keys') }
  }
  return {
    mode: menuMode, worlds, world: pickedWorld, here: IN_SYSTEM ? 'space' : menuWorldOf(course.def),
    courses, course: courses.findIndex((c) => c.i === pickedCourse),
    ship: MODELS[shipPick], shipLine: SHIP_DESC[shipPick], paint: { body: myPaint.body, trim: myPaint.trim, number: myPaint.number, livery: myPaint.livery ?? 0, finish: myPaint.finish ?? 0, flame: myPaint.flame ?? 0 },
    sub: subMode, rival: Math.max(0, RIVAL_VALS.indexOf(race.aiBoost)), how,
    party: lobby ? (party!.role === 'guest' ? 'guest' : 'host') : 'none',
    // (In a party the rival-skill slot shows the host's rivals rule, not a gap.)
    partyRivals: lobby?.mode === 'race' ? (lobby.rules.ai === 0 ? 'None' : `${lobby.rules.ai < 0 ? 'Fill' : lobby.rules.ai} · ${['Easy', 'Normal', 'Hard', 'Elite'][Math.max(0, AI_LEVELS.indexOf(lobby.rules.aiLevel as typeof AI_LEVELS[number]))]}`) : lobby?.mode === 'duel' ? 'None' : null,
    online: OUI && !lobby ? OUI.menuView() : null,
  }
}
/** The sharp menu's hands: the old menu's own buttons and pick functions, so saving, previews and starts are theirs. */
const menuActions: MenuActions = {
  mode: (m) => document.querySelector<HTMLButtonElement>(`#title .tabs button[data-mode="${m}"]`)?.click(),
  world: (id) => document.querySelector<HTMLElement>(`#worlds .w[data-w="${id}"]`)?.click(),
  // (Pointing at a world boots it behind the menu: the old tile's own hover, with its delay.)
  worldHover: (id) => { if (!id) { clearTimeout(warmT); return } document.querySelector(`#worlds .w[data-w="${id}"]`)?.dispatchEvent(new PointerEvent('pointerenter')) },
  course: (i, browse) => {
    if (!browse) { ($('#courses').children[i] as HTMLElement | undefined)?.click(); return }
    // (Stepped through by key: picked at once, booted behind the menu once the steps stop — a boot a step lagged.)
    pickedCourse = i; showCourse()
    clearTimeout(warmT)
    if (COURSES[i] !== course.def) warmT = window.setTimeout(() => prewarm(COURSES[i].id, false, undefined, true), 600)
  },
  courseHover: (i) => { if (i === null) { clearTimeout(warmT); return } ($('#courses').children[i] as HTMLElement | undefined)?.dispatchEvent(new PointerEvent('pointerenter')) },
  ship: (d) => pickShip(d),
  paint: (k: PaintKey, v) => {
    if (k === 'body' || k === 'trim') ($(`#sw-${k}`).children[(k === 'body' ? BODY_COLORS : TRIM_COLORS).indexOf(v as number)] as HTMLElement | undefined)?.click()
    else if (k === 'number') { const inp = $<HTMLInputElement>('#num-in'); inp.value = String(v); inp.dispatchEvent(new Event('change')); showCourse() }
    else ($(`#sw-${k}`).children[v as number] as HTMLElement | undefined)?.click()
  },
  // (The old tabs' handler doesn't redraw the menu: it only had the rivals' row to show or hide.)
  sub: (s) => { document.querySelector<HTMLButtonElement>(`#submodes button[data-sub="${s}"]`)?.click(); showCourse() },
  rival: (i) => document.querySelectorAll<HTMLButtonElement>('#rivalpick button')[i]?.click(),
  start: () => $('#start').click(),
  route: (i) => { const d = COURSES[i]; if (!d) return null; const { xs, zs } = centerline(d); return { xs, zs, loop: !!d.loop } },
  party: () => document.getElementById('pt-btn')?.click(),
  news: () => $('#open-news').click(),
  settings: () => $('#open-settings').click(),
  ghost: (d) => OUI?.ghostStep(d),
}
/** The whole course, start at the bottom, finish at the top; across exaggerated so bends read. */
/** The menu's course map: drawn once per course into an offscreen layer (true scale on a gridded
 *  sand ground, the line coloured by how hard it turns, gates, jumps, arrows, km marks, a scale
 *  bar); a dot laps it live on top (animTrackPreview). */
const trackBg = document.createElement('canvas')
let trackPath: { x: number[]; y: number[]; arc: number[]; L: number; u: number; loop: boolean } | null = null
function drawTrackPreview(d: (typeof COURSES)[number]): void {
  const cv = $<HTMLCanvasElement>('#track')
  const dpr = Math.min(2, devicePixelRatio)
  cv.width = Math.max(100, Math.round(cv.clientWidth * dpr)); cv.height = Math.max(100, Math.round(cv.clientHeight * dpr))
  trackBg.width = cv.width; trackBg.height = cv.height
  const g = trackBg.getContext('2d')!
  const W = cv.width, H = cv.height
  // Compact (the menu's flight-plan tile): thinner strokes, no labels; a tall course turned on its
  // side to fill a wide tile.
  const compact = H < 300 * dpr
  const M = (compact ? 7 : 26) * dpr, u = dpr * (compact ? 0.85 : 1)
  // The line, and the distance along it.
  const { xs, zs } = centerline(d)
  const N = xs.length, arc = [0]
  for (let i = 1; i < N; i++) arc.push(arc[i - 1] + Math.hypot(xs[i] - xs[i - 1], zs[i] - zs[i - 1]))
  const L = arc[N - 1]
  if (d.air) { drawAirPreview(d, xs, zs, arc, g, W, H, dpr, compact); return }
  if (d.mountain) { drawMountainPreview(d, xs, zs, arc, g, W, H, dpr, compact); return }
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]) }
  const rot = compact && z1 - z0 > (x1 - x0) * 1.15 && W > H
  const k = rot ? Math.min((H - 2 * M) / Math.max(1, x1 - x0), (W - 2 * M) / Math.max(1, z1 - z0)) : Math.min((W - 2 * M) / Math.max(1, x1 - x0), (H - 2 * M) / Math.max(1, z1 - z0))
  const PX = (x: number) => W / 2 + (x - (x0 + x1) / 2) * k, PY = (z: number) => H / 2 - (z - (z0 + z1) / 2) * k
  // Ground: warm sand, a 1 km grid (10 km lines stronger).
  const bg = g.createRadialGradient(W / 2, H / 2, 0, W / 2, H / 2, Math.max(W, H) * 0.7)
  // (FROSTLINE's map: snow-blue ground, not the desert's sand.)
  if (biomeOf(d.id) === 'ice') { bg.addColorStop(0, '#3a4a62'); bg.addColorStop(1, '#141c2a') } else if (biomeOf(d.id) === 'lava') { bg.addColorStop(0, '#2a1e1c'); bg.addColorStop(1, '#0e0a0a') } else if (biomeOf(d.id) === 'forest') { bg.addColorStop(0, '#2c3a22'); bg.addColorStop(1, '#121a0e') } else if (biomeOf(d.id) === 'jungle') { bg.addColorStop(0, '#1c2a20'); bg.addColorStop(1, '#0a110c') } else { bg.addColorStop(0, '#5a3a24'); bg.addColorStop(1, '#2a1a10') }
  g.fillStyle = compact ? '#17110f' : bg; g.fillRect(0, 0, W, H)
  g.setTransform(1, 0, 0, 1, 0, 0)
  if (rot) { g.translate(W / 2, H / 2); g.rotate(-Math.PI / 2); g.translate(-W / 2, -H / 2) }
  const gx0 = Math.floor(((x0 + x1) / 2 - W / 2 / k) / 1000) * 1000, gz0 = Math.floor(((z0 + z1) / 2 - H / 2 / k) / 1000) * 1000
  if (!compact) for (let gx = gx0; PX(gx) < W; gx += 1000) { const major = Math.round(gx / 1000) % 10 === 0; if (!major && k * 1000 < 6 * u) continue; g.strokeStyle = major ? 'rgba(255,220,180,0.14)' : 'rgba(255,220,180,0.05)'; g.lineWidth = u; g.beginPath(); g.moveTo(PX(gx), 0); g.lineTo(PX(gx), H); g.stroke() }
  if (!compact) for (let gz = gz0; PY(gz) > 0; gz += 1000) { const major = Math.round(gz / 1000) % 10 === 0; if (!major && k * 1000 < 6 * u) continue; g.strokeStyle = major ? 'rgba(255,220,180,0.14)' : 'rgba(255,220,180,0.05)'; g.lineWidth = u; g.beginPath(); g.moveTo(0, PY(gz)); g.lineTo(W, PY(gz)); g.stroke() }
  // Curvature at each point (three-point), for the colouring and the stats.
  const kap = new Float64Array(N)
  for (let i = 1; i < N - 1; i++) {
    const ax = xs[i] - xs[i - 1], az = zs[i] - zs[i - 1], bx = xs[i + 1] - xs[i], bz = zs[i + 1] - zs[i], cx = xs[i + 1] - xs[i - 1], cz = zs[i + 1] - zs[i - 1]
    kap[i] = (2 * Math.abs(ax * bz - az * bx)) / Math.max(1e-6, Math.hypot(ax, az) * Math.hypot(bx, bz) * Math.hypot(cx, cz))
  }
  // Spire stretches (open courses): a dim band.
  if (!d.loop) {
    g.strokeStyle = 'rgba(255,255,255,0.08)'; g.lineWidth = 22 * u; g.lineCap = 'butt'
    for (let i = 1; i < N; i++) if (zs[i] > 4000 && d.spireGap(zs[i] / 1000)) { g.beginPath(); g.moveTo(PX(xs[i - 1]), PY(zs[i - 1])); g.lineTo(PX(xs[i]), PY(zs[i])); g.stroke() }
  }
  // The line: a dark under-stroke, a glow, then coloured by turn (white straight → amber → red).
  g.lineJoin = 'round'; g.lineCap = 'round'
  const path = () => { g.beginPath(); for (let i = 0; i < N; i++) { if (i) g.lineTo(PX(xs[i]), PY(zs[i])); else g.moveTo(PX(xs[i]), PY(zs[i])) } }
  path(); g.strokeStyle = 'rgba(0,0,0,0.55)'; g.lineWidth = 8 * u; g.stroke()
  path(); g.strokeStyle = 'rgba(255,190,120,0.18)'; g.lineWidth = 14 * u; g.stroke()
  g.lineWidth = 4 * u
  for (let i = 1; i < N; i++) {
    const r = 1 / Math.max(1e-7, Math.max(kap[i], kap[i - 1]))
    g.strokeStyle = r < 1250 ? '#ff3b30' : r < 2500 ? '#ff8a3d' : r < 6000 ? '#ffd29a' : '#fff4ea'
    g.beginPath(); g.moveTo(PX(xs[i - 1]), PY(zs[i - 1])); g.lineTo(PX(xs[i]), PY(zs[i])); g.stroke()
  }
  const at = (s: number): [number, number, number] => {
    let i = 1
    while (i < N - 1 && arc[i] < s) i++
    const t = Math.min(1, Math.max(0, (s - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1])))
    const x = xs[i - 1] + (xs[i] - xs[i - 1]) * t, z = zs[i - 1] + (zs[i] - zs[i - 1]) * t
    return [PX(x), PY(z), Math.atan2(-(zs[i] - zs[i - 1]), xs[i] - xs[i - 1])]
  }
  // Direction arrows along the way.
  g.fillStyle = 'rgba(255,255,255,0.75)'
  for (let s = L * 0.08; s < L * 0.95; s += L / (d.loop ? 9 : 6)) {
    const [px, py, an] = at(s)
    g.beginPath(); g.moveTo(px + Math.cos(an) * 7 * u, py + Math.sin(an) * 7 * u); g.lineTo(px + Math.cos(an + 2.4) * 6 * u, py + Math.sin(an + 2.4) * 6 * u); g.lineTo(px + Math.cos(an - 2.4) * 6 * u, py + Math.sin(an - 2.4) * 6 * u); g.fill()
  }
  // Gates: cyan dots ringed; jumps: orange triangles.
  // (The real gates: the loaded course's own — tight bends carry three each; other courses: the
  //  same rule worked out on this line.)
  const gateAt: number[] = []
  if (d === course.def) {
    const lapI = d.loop ? Math.floor((course.finishI - course.startI) / (d.laps ?? 1)) : course.finishI - course.startI
    for (const c of course.cps) { const f = (c.i - course.startI) / lapI; if (f > 0.005 && f < 0.995) gateAt.push(f * L) }
  } else {
    for (let s = d.gateEvery; s < L - 100; s += d.gateEvery) gateAt.push(s)
    if (d.loop) {
      const tightR = d.tightR ?? 1400
      let r0 = -1
      const runs: [number, number][] = []
      for (let i = 1; i < N - 1; i++) {
        const tight = 1 / Math.max(1e-7, kap[i]) < tightR
        if (tight && r0 < 0) r0 = i
        if (!tight && r0 >= 0) { runs.push([arc[r0], arc[i - 1]]); r0 = -1 }
      }
      for (const [a0, a1] of runs) {
        if (a1 - a0 < 150) continue
        for (let k = gateAt.length - 1; k >= 0; k--) if (gateAt[k] > a0 - 1500 && gateAt[k] < a1 + 1500) gateAt.splice(k, 1)
        gateAt.push(a0 + (a1 - a0) * 0.15, (a0 + a1) / 2, a1 - (a1 - a0) * 0.15)
      }
    }
  }
  for (const s of gateAt) { const [px, py] = at(s); g.fillStyle = '#5fe6ff'; g.beginPath(); g.arc(px, py, 3.6 * u, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1.2 * u; g.stroke() }
  g.fillStyle = '#ff8a3d'
  for (const f of d.jumps) { const [px, py] = at(f * L); g.beginPath(); g.moveTo(px + 8 * u, py); g.lineTo(px + 17 * u, py - 5 * u); g.lineTo(px + 17 * u, py + 5 * u); g.fill() }
  if (compact) {
    // The start line: a bright bar across the track.
    const [sx, sy, an] = at(0)
    g.strokeStyle = '#ff6a1a'; g.lineWidth = 3 * dpr; g.beginPath()
    g.moveTo(sx + Math.sin(an) * 7 * dpr, sy - Math.cos(an) * 7 * dpr); g.lineTo(sx - Math.sin(an) * 7 * dpr, sy + Math.cos(an) * 7 * dpr); g.stroke()
  }
  if (!compact) {
  // Km marks beside the line.
  g.font = `600 ${Math.round(9 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.textBaseline = 'middle'; g.fillStyle = 'rgba(255,240,225,0.55)'
  const step = L > 150000 ? 50000 : L > 60000 ? 20000 : 10000
  for (let s = step; s < L - step * 0.4; s += step) { const [px, py] = at(s); g.fillText(`${Math.round(s / 1000)}`, px + 9 * u, py - 8 * u) }
  // Section names (open courses).
  g.font = `600 ${Math.round(10 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.fillStyle = 'rgba(255,255,255,0.85)'
  if (d.xAt) for (const [zk, name] of d.sections) g.fillText(name, Math.min(W - 100 * dpr, PX(d.xAt(zk * 1000)) + 22 * dpr), PY(zk * 1000))
  // Start (green bar + flag) and finish (chequered).
  const fx = PX(xs[N - 1]), fy = PY(zs[N - 1])
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#111' : '#fff'; g.fillRect(fx - 16 * u + i * 4 * u, fy - 8 * u, 4 * u, 3 * u); g.fillStyle = i % 2 ? '#fff' : '#111'; g.fillRect(fx - 16 * u + i * 4 * u, fy - 5 * u, 4 * u, 3 * u) }
  g.fillStyle = '#7dff3a'; g.fillRect(PX(xs[0]) - 16 * u, PY(zs[0]) + 2 * u, 32 * u, 4 * u)
  // Scale bar.
  const sb = [1000, 2000, 5000, 10000, 20000, 50000].find((m) => m * k > 60 * u) ?? 50000
  // (Top-left: at the bottom it ran into the start line.)
  const sy0 = M * 0.6
  g.fillStyle = 'rgba(255,240,225,0.8)'; g.fillRect(M * 0.5, sy0, sb * k, 2 * u)
  g.fillRect(M * 0.5, sy0 - 4 * u, 1.5 * u, 6 * u); g.fillRect(M * 0.5 + sb * k - 1.5 * u, sy0 - 4 * u, 1.5 * u, 6 * u)
  g.fillText(`${sb / 1000} KM`, M * 0.5 + sb * k + 6 * u, sy0)
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
  // For the live dot (turned with the drawing: (dx, dy) → (dy, −dx) about the centre).
  const tx = xs.map(PX), ty = zs.map(PY)
  trackPath = rot
    ? { x: ty.map((y) => W / 2 + (y - H / 2)), y: tx.map((x) => H / 2 - (x - W / 2)), arc, L, u, loop: !!d.loop }
    : { x: tx, y: ty, arc, L, u, loop: !!d.loop }
  // Header and stats.
  $('#tp-name').textContent = d.name
  $('#tp-blurb').textContent = blurbLine(d)
  let turning = 0, rmin = Infinity
  for (let i = 1; i < N - 1; i++) { const r = 1 / Math.max(1e-7, kap[i]); if (r < 6000) turning += arc[i + 1] - arc[i]; rmin = Math.min(rmin, r) }
  const spires = d.loop ? 0 : (() => { let n = 0; for (let i = 1; i < N; i++) if (zs[i] > 4000) { const gp = d.spireGap(zs[i] / 1000); if (gp) n += (arc[i] - arc[i - 1]) / ((gp[0] + gp[1]) / 2) } return Math.round(n) })()
  const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
  // (Gates for the whole race, as the race screen counts them: the loaded course knows exactly.)
  // (Counted as the race counts them, start and finish lines aside: the menu said 35 where the HUD said 33.)
  const gates = gatesOf(d)
  const ctype = d.loop ? ((d.laps ?? 1) > 1 ? `Loop, ${d.laps} laps` : 'Loop') : d.chase || d.id === 'avalanche' ? 'Chase' : d.drag ? 'Drag' : 'Sprint'
  // (?ui=c: five stats — distance captioned as such, the course type a tag by the name; 'turning 7%, tightest 2.6 km mean
  //  nothing to a player' — the menu critic.)
  if (document.body.classList.contains('ui-c')) {
    // (No tag when the name already says it — THE SPRINT · SPRINT: the critic.)
    $('#tp-name').innerHTML = d.name.toUpperCase().includes(ctype.toUpperCase()) ? d.name : `${d.name}<i class="ctype">${ctype}</i>`
    $('#tp-stats').innerHTML = cell(`${lineKm(d)} km`, 'Distance') + cell(String(gates), 'Gates') + cell(String(d.racers ?? 10), 'Racers') + cell(bestOf(d.id) !== null ? fmtLap(bestOf(d.id)!) : '—', 'Your best') + cell(`${medalSvg(3, 14)}${fmtLap(medals(d, race.aiBoost)[0])}`, 'Gold time')
  } else
  $('#tp-stats').innerHTML = cell(`${lineKm(d)} km`, ctype) + cell(String(gates), 'Gates') + cell(String(d.racers ?? 10), 'Racers') +
    cell(`${Math.round((turning / L) * 100)}%`, 'Turning') + cell(rmin > 20000 ? 'Straight' : `${(rmin / 1000).toFixed(1)} km`, 'Tightest') +
    (d.jumps.length ? cell(String(d.jumps.length), 'Jumps') : spires ? cell(`~${spires}`, 'Spires') : '') + cell(bestOf(d.id) !== null ? fmtLap(bestOf(d.id)!) : '—', 'Your best') + cell(`${medalSvg(3, 14)}${fmtLap(medals(d, race.aiBoost)[0])}`, 'Gold time')
  const best = bestOf(d.id)
  $('#tp-info').innerHTML = ''
  void best
  animTrackPreview(performance.now())
}
/** An ORBIT race's map: the oval seen from above the pole over the night side, coloured by height — violet up
 *  in the vacuum, cyan lower, amber and red where the air heats you — its curtains as green bars across it, the
 *  ice dotted beside it; under it (the large map), the height along the lap with the hot air shaded. (It was the
 *  ground map's: an ice-blue ground with a 1 km grid, a dotted oval, "0% turning".) */
function drawAirPreview(d: CourseDef, xs: number[], zs: number[], arc: number[], g: CanvasRenderingContext2D, W: number, H: number, dpr: number, compact: boolean): void {
  const air = d.air!, N = xs.length, L = arc[N - 1]
  const M = (compact ? 7 : 26) * dpr, u = dpr * (compact ? 0.85 : 1)
  // The height profile strip under the map (the large map only).
  const SH = compact ? 0 : Math.round(H * 0.24)
  let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
  for (let i = 0; i < N; i++) { x0 = Math.min(x0, xs[i]); x1 = Math.max(x1, xs[i]); z0 = Math.min(z0, zs[i]); z1 = Math.max(z1, zs[i]) }
  const MH = H - SH
  const k = Math.min((W - 2 * M) / Math.max(1, x1 - x0), (MH - 2 * M) / Math.max(1, z1 - z0))
  const PX = (x: number) => W / 2 + (x - (x0 + x1) / 2) * k, PY = (z: number) => MH / 2 - (z - (z0 + z1) / 2) * k
  const alt = (i: number) => air.alt(i / (N - 1))
  // Night: deep blue-black, the pole a faint glow at the oval's heart, a few stars.
  g.setTransform(1, 0, 0, 1, 0, 0)
  const bg = g.createRadialGradient(PX(0), PY(0), 0, PX(0), PY(0), Math.max(W, H) * 0.75)
  bg.addColorStop(0, '#16233a'); bg.addColorStop(0.55, '#0a1222'); bg.addColorStop(1, '#03060c')
  g.fillStyle = compact ? '#070b14' : bg; g.fillRect(0, 0, W, H)
  if (!compact) {
    let sd = 7
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
    for (let j = 0; j < 90; j++) { g.fillStyle = `rgba(220,230,255,${0.12 + rnd() * 0.35})`; g.fillRect(rnd() * W, rnd() * MH, u * (rnd() < 0.15 ? 1.6 : 1), u * (rnd() < 0.15 ? 1.6 : 1)) }
  }
  g.lineJoin = 'round'; g.lineCap = 'round'
  const path = () => { g.beginPath(); for (let i = 0; i < N; i++) { if (i) g.lineTo(PX(xs[i]), PY(zs[i])); else g.moveTo(PX(xs[i]), PY(zs[i])) } }
  // The auroral oval's own glow under the line.
  path(); g.strokeStyle = 'rgba(80,255,170,0.07)'; g.lineWidth = 34 * u; g.stroke()
  path(); g.strokeStyle = 'rgba(80,255,170,0.10)'; g.lineWidth = 16 * u; g.stroke()
  path(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 8 * u; g.stroke()
  // By height: 250 km violet, ~170 cyan, 110 amber, 95 red.
  const hcol = (h: number): string => {
    const t = Math.min(1, Math.max(0, (h - 95000) / 155000))
    const stops: [number, number[]][] = [[0, [255, 70, 40]], [0.1, [255, 170, 60]], [0.35, [110, 230, 255]], [1, [190, 160, 255]]]
    let a = stops[0], b = stops[stops.length - 1]
    for (let j = 1; j < stops.length; j++) if (t <= stops[j][0]) { a = stops[j - 1]; b = stops[j]; break }
    const f = (t - a[0]) / Math.max(1e-6, b[0] - a[0])
    return `rgb(${a[1].map((c, j) => Math.round(c + (b[1][j] - c) * f)).join(',')})`
  }
  g.lineWidth = 4 * u
  for (let i = 1; i < N; i++) { g.strokeStyle = hcol(alt(i)); g.beginPath(); g.moveTo(PX(xs[i - 1]), PY(zs[i - 1])); g.lineTo(PX(xs[i]), PY(zs[i])); g.stroke() }
  const at = (s: number): [number, number, number, number] => {
    let i = 1
    while (i < N - 1 && arc[i] < s) i++
    const t = Math.min(1, Math.max(0, (s - arc[i - 1]) / Math.max(1e-6, arc[i] - arc[i - 1])))
    const x = xs[i - 1] + (xs[i] - xs[i - 1]) * t, z = zs[i - 1] + (zs[i] - zs[i - 1]) * t
    return [PX(x), PY(z), Math.atan2(-(zs[i] - zs[i - 1]), xs[i] - xs[i - 1]), i]
  }
  // The ice: pale dots either side of the line.
  if (air.iceU) for (let s = air.iceU[0] * L; s < air.iceU[1] * L; s += L / 140) {
    const [px, py, an] = at(s), nx = -Math.sin(an), ny = Math.cos(an)
    g.fillStyle = 'rgba(200,225,255,0.75)'
    for (const side of [-1, 1]) { g.beginPath(); g.arc(px + nx * side * 7 * u, py + ny * side * 7 * u, 1.3 * u, 0, Math.PI * 2); g.fill() }
  }
  // The curtains: green bars across the line, one in each gap between rings in their stretches.
  for (const [a0, a1] of air.curtainU ?? []) for (let s = Math.ceil((a0 * L) / d.gateEvery - 0.5) * d.gateEvery + d.gateEvery / 2; s < a1 * L; s += d.gateEvery) {
    if (s < a0 * L) continue
    const [px, py, an] = at(s), nx = -Math.sin(an) * 11 * u, ny = Math.cos(an) * 11 * u
    g.strokeStyle = 'rgba(90,255,170,0.95)'; g.lineWidth = 3 * u
    g.beginPath(); g.moveTo(px - nx, py - ny); g.lineTo(px + nx, py + ny); g.stroke()
  }
  // The rings: cyan dots.
  const gateAt: number[] = []
  for (let s = d.gateEvery; s < L - 100; s += d.gateEvery) gateAt.push(s)
  for (const s of gateAt) { const [px, py] = at(s); g.fillStyle = '#5fe6ff'; g.beginPath(); g.arc(px, py, 3 * u, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 1.2 * u; g.stroke() }
  // Start / finish: one bar across the line, and the way round.
  {
    const [sx, sy, an] = at(0)
    g.strokeStyle = '#ffb02e'; g.lineWidth = 3 * u; g.beginPath()
    g.moveTo(sx + Math.sin(an) * 9 * u, sy - Math.cos(an) * 9 * u); g.lineTo(sx - Math.sin(an) * 9 * u, sy + Math.cos(an) * 9 * u); g.stroke()
    g.fillStyle = 'rgba(255,255,255,0.8)'
    for (const f of [0.06, 0.31, 0.56, 0.81]) { const [px, py, a] = at(f * L); g.beginPath(); g.moveTo(px + Math.cos(a) * 7 * u, py + Math.sin(a) * 7 * u); g.lineTo(px + Math.cos(a + 2.4) * 6 * u, py + Math.sin(a + 2.4) * 6 * u); g.lineTo(px + Math.cos(a - 2.4) * 6 * u, py + Math.sin(a - 2.4) * 6 * u); g.fill() }
  }
  let hMin = Infinity, hMax = -Infinity
  for (let i = 0; i < N; i++) { hMin = Math.min(hMin, alt(i)); hMax = Math.max(hMax, alt(i)) }
  if (!compact && !air.model) {
    // Section names beside the line.
    g.font = `600 ${Math.round(10 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.textBaseline = 'middle'
    const label = (f: number, name: string, col: string) => {
      const [px, py] = at(f * L), cx = PX((x0 + x1) / 2), cy = PY((z0 + z1) / 2), dx = px - cx, dy = py - cy, dl = Math.hypot(dx, dy) || 1
      g.fillStyle = col; g.textAlign = dx < 0 ? 'right' : 'left'
      g.fillText(name, px + (dx / dl) * 18 * u, py + (dy / dl) * 14 * u)
    }
    label(0.14, 'CURTAINS', 'rgba(120,255,185,0.9)'); label(0.31, 'DIVE', 'rgba(150,225,255,0.85)'); label(0.45, 'SKIM', 'rgba(255,150,80,0.95)')
    label(0.59, 'CLIMB', 'rgba(150,225,255,0.85)'); if (air.iceU) label((air.iceU[0] + air.iceU[1]) / 2, 'ICE', 'rgba(210,230,255,0.85)')
    g.textAlign = 'left'
    // The height along the lap: the strip under the map, the hot air (under 110 km) shaded.
    const y0 = MH + 4 * u, y1 = H - 12 * u, xL = M, xR = W - M
    const HY = (h: number) => y1 - ((h - 80000) / (hMax + 10000 - 80000)) * (y1 - y0)
    g.fillStyle = 'rgba(255,90,40,0.13)'; g.fillRect(xL, HY(110000), xR - xL, y1 - HY(110000))
    g.strokeStyle = 'rgba(255,120,60,0.35)'; g.lineWidth = u; g.setLineDash([3 * u, 3 * u])
    g.beginPath(); g.moveTo(xL, HY(110000)); g.lineTo(xR, HY(110000)); g.stroke(); g.setLineDash([])
    const PXs = (i: number) => xL + (arc[i] / L) * (xR - xL)
    g.beginPath(); g.moveTo(PXs(0), y1); for (let i = 0; i < N; i++) g.lineTo(PXs(i), HY(alt(i))); g.lineTo(PXs(N - 1), y1); g.closePath()
    g.fillStyle = 'rgba(120,180,255,0.08)'; g.fill()
    g.lineWidth = 2.2 * u
    for (let i = 1; i < N; i++) { g.strokeStyle = hcol(alt(i)); g.beginPath(); g.moveTo(PXs(i - 1), HY(alt(i - 1))); g.lineTo(PXs(i), HY(alt(i))); g.stroke() }
    g.font = `600 ${Math.round(9 * dpr)}px "Chakra Petch", system-ui, sans-serif`
    g.fillStyle = 'rgba(230,236,255,0.6)'
    g.fillText(`${Math.round(hMax / 1000)} KM`, xL + 3 * u, HY(hMax) - 7 * u)
    g.fillStyle = 'rgba(255,150,90,0.8)'
    g.fillText(`HOT AIR · ${Math.round(hMin / 1000)} KM`, xL + 3 * u, y1 - 6 * u)
  }
  g.setTransform(1, 0, 0, 1, 0, 0)
  trackPath = { x: xs.map(PX), y: zs.map(PY), arc, L, u, loop: true }
  // RE-ENTRY: the descent in profile instead — its top view is a straight line (the art critic).
  if (air.model) drawDescentPreview(d, arc, alt, N, hMax, g, W, H, dpr, compact)
  $('#tp-name').textContent = d.name
  $('#tp-blurb').textContent = d.blurb.split(' · ').map((t) => t.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase())
  const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
  // (A course's own gates where it places them — RE-ENTRY read "3 Rings" from another page.)
  const rings = d === course.def ? course.cps.length - 2 : d.gatesAt ? d.gatesAt.length : Math.round((d.km * 1000) / d.gateEvery) - 1
  // (RE-ENTRY: a sprint from orbit to the ground — "Orbit, 1 lap" and "0 Curtains" were AURORA's.)
  const toGround = !!air.model
  $('#tp-stats').innerHTML = cell(`${lineKm(d)} km`, toGround ? 'Sprint, orbit to ground' : 'Orbit, 1 lap') + cell(String(rings), 'Rings') + cell(String(d.racers ?? 10), 'Racers') +
    cell(toGround ? `${Math.round(hMax / 1000)} km → 0` : `${Math.round(hMin / 1000)}–${Math.round(hMax / 1000)} km`, 'Height') + (toGround ? cell('~100–35 km', 'The burn') : cell(String((air.curtainU ?? []).reduce((n, [a, b]) => n + Math.round(((b - a) * L) / d.gateEvery), 0)), 'Curtains')) +
    cell(bestOf(d.id) !== null ? fmtLap(bestOf(d.id)!) : '—', 'Your best') + cell(`${medalSvg(3, 14)}${fmtLap(medals(d, race.aiBoost)[0])}`, 'Gold time')
  $('#tp-info').innerHTML = ''
  animTrackPreview(performance.now())
}
/** RE-ENTRY's map: the descent in profile — distance across, height up on a square-root scale (so 160 km and 100 m both
 *  read), the burn shaded, the cloud deck, the sections named, the rings, the runway; the dot rides down it. */
function drawDescentPreview(d: CourseDef, arc: number[], alt: (i: number) => number, N: number, hMax: number, g: CanvasRenderingContext2D, W: number, H: number, dpr: number, compact: boolean): void {
  const L = arc[N - 1], M = (compact ? 7 : 26) * dpr, u = dpr * (compact ? 0.85 : 1)
  const xL = M, xR = W - M, yT = M + (compact ? 0 : 6 * u), yB = H - M - (compact ? 0 : 10 * u)
  const PXd = (i: number) => xL + (arc[i] / L) * (xR - xL)
  const HYd = (h: number) => yB - Math.sqrt(Math.max(0, h) / hMax) * (yB - yT)
  g.setTransform(1, 0, 0, 1, 0, 0)
  const bg = g.createLinearGradient(0, 0, 0, H)
  bg.addColorStop(0, '#03060c'); bg.addColorStop(0.55, '#0c1630'); bg.addColorStop(0.86, '#3a2a3c'); bg.addColorStop(1, '#6a3c22')
  g.fillStyle = bg; g.fillRect(0, 0, W, H)
  if (!compact) { let sd = 11; const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647); for (let j = 0; j < 70; j++) { g.fillStyle = `rgba(220,230,255,${0.12 + rnd() * 0.35})`; g.fillRect(rnd() * W, rnd() * H * 0.45, u, u) } }
  // The burn (~100–35 km) and the cloud deck (2.6 km).
  g.fillStyle = 'rgba(255,110,50,0.14)'; g.fillRect(xL, HYd(100000), xR - xL, HYd(35000) - HYd(100000))
  g.strokeStyle = 'rgba(235,240,255,0.35)'; g.lineWidth = u; g.setLineDash([4 * u, 4 * u]); g.beginPath(); g.moveTo(xL, HYd(2600)); g.lineTo(xR, HYd(2600)); g.stroke(); g.setLineDash([])
  // The ground: a band at the foot.
  g.fillStyle = 'rgba(170,80,40,0.55)'; g.fillRect(xL, yB, xR - xL, 3 * u)
  // The line, coloured by height: violet in the vacuum, orange-red through the burn, sand low down.
  const col = (h: number) => (h > 100000 ? 'rgb(190,160,255)' : h > 35000 ? `rgb(255,${Math.round(90 + 90 * ((h - 35000) / 65000))},60)` : h > 2600 ? 'rgb(140,220,255)' : 'rgb(255,200,120)')
  g.lineWidth = (compact ? 2.2 : 3) * u; g.lineCap = 'round'
  for (let i = 1; i < N; i++) { g.strokeStyle = col(alt(i)); g.beginPath(); g.moveTo(PXd(i - 1), HYd(alt(i - 1))); g.lineTo(PXd(i), HYd(alt(i))); g.stroke() }
  // The rings: cyan dots along it.
  const at = (s: number) => { let i = 1; while (i < N - 1 && arc[i] < s) i++; return i }
  for (const m of d.gatesAt ?? []) { const i = at(m); g.fillStyle = '#5fe6ff'; g.beginPath(); g.arc(PXd(i), HYd(alt(i)), (compact ? 1.8 : 2.6) * u, 0, Math.PI * 2); g.fill() }
  // The start (orange) and the runway (a pale bar on the ground at the end).
  g.fillStyle = '#ffb02e'; g.fillRect(PXd(0) - 1.5 * u, HYd(alt(0)) - 7 * u, 3 * u, 14 * u)
  g.fillStyle = 'rgba(235,235,235,0.85)'; g.fillRect(xR - 14 * u, yB - 2 * u, 14 * u, 3 * u)
  if (!compact) {
    g.font = `600 ${Math.round(10 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.textBaseline = 'bottom'; g.textAlign = 'left'
    for (const [km, name] of d.sections) {
      const i = at(km * 1000), px = PXd(i), py = HYd(alt(i))
      g.fillStyle = 'rgba(230,236,255,0.85)'; g.fillText(name, Math.min(px + 4 * u, xR - 60 * u), Math.max(yT + 10 * u, py - 6 * u))
    }
    g.font = `600 ${Math.round(9 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.fillStyle = 'rgba(255,150,90,0.85)'
    g.fillText('THE BURN · ~100–35 KM', xL + 3 * u, HYd(35000) - 3 * u)
    g.fillStyle = 'rgba(230,236,255,0.6)'; g.fillText(`${Math.round(hMax / 1000)} KM`, xL + 3 * u, HYd(hMax) + 12 * u)
  }
  trackPath = { x: Array.from({ length: N }, (_, i) => PXd(i)), y: Array.from({ length: N }, (_, i) => HYd(alt(i))), arc, L, u, loop: false }
}
/** A mountain course's map (AVALANCHE): the descent in profile — distance across, height up (exaggerated ~20× so a
 *  100 m step shows) — the ridges either side as a faint silhouette, the snow-filled floor, the sections, the serac
 *  steps (orange), the gates (cyan), the icefall's towers, and the avalanche loosed above the start. The dot rides
 *  down it. (It was the ground map's: a near-straight line, "0% turning".) */
function drawMountainPreview(d: CourseDef, xs: number[], zs: number[], arc: number[], g: CanvasRenderingContext2D, W: number, H: number, dpr: number, compact: boolean): void {
  const M = d.mountain!, N = xs.length, L = arc[N - 1], u = dpr * (compact ? 0.85 : 1)
  const floorH = (i: number) => M.top(zs[i]) + (M.floor ? M.floor(zs[i], 0, M.half(Math.max(0, zs[i]))) : 0)
  let hTop = 0
  for (let i = 0; i < N; i++) hTop = Math.max(hTop, M.top(zs[i]) + M.wall(Math.max(0, zs[i])))
  const padL = (compact ? 8 : 26) * dpr, padR = padL, padT = (compact ? 10 : 30) * dpr, padB = (compact ? 10 : 34) * dpr
  const PX = (s: number) => padL + (s / L) * (W - padL - padR), PY = (h: number) => H - padB - (h / (hTop * 1.04)) * (H - padT - padB)
  g.setTransform(1, 0, 0, 1, 0, 0)
  // A cold sky, deeper at the top.
  const sky = g.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#16233d'); sky.addColorStop(1, '#3a5174')
  g.fillStyle = sky; g.fillRect(0, 0, W, H)
  // The ridges: the walls' crests either side, a faint slate silhouette behind.
  g.beginPath(); g.moveTo(PX(0), H)
  // (With the terrain's own cols — one every 12 km — and an uneven crest: an even sine read as a heartbeat trace.)
  const crest = (z: number) => { const cz = Math.round(z / 12000) * 12000, col = 1 - 0.55 * Math.exp(-(((z - cz) / 1300) ** 2)); return (0.85 + 0.18 * Math.sin(z / 2300) + 0.1 * Math.sin(z / 870 + 1.7) + 0.08 * Math.sin(z / 4100 + 0.4)) * col }
  for (let i = 0; i < N; i++) g.lineTo(PX(arc[i]), PY(M.top(zs[i]) + M.wall(Math.max(0, zs[i])) * crest(zs[i])))
  g.lineTo(PX(L), H); g.closePath()
  g.fillStyle = 'rgba(120,140,170,0.35)'; g.fill()
  // The sections: faint bands with their names (the large map).
  const secs = d.sections
  for (let k = 0; k < secs.length; k++) {
    const s0 = secs[k][0] * 1000, s1 = k + 1 < secs.length ? secs[k + 1][0] * 1000 : L
    // (Bands only with their names: on the small card they were unlabelled stripes.)
    if (k % 2 === 1 && !compact) { g.fillStyle = 'rgba(255,255,255,0.04)'; g.fillRect(PX(s0), padT * 0.5, PX(s1) - PX(s0), H - padT * 0.5) }
    if (!compact) { g.font = `600 ${Math.round(9 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.fillStyle = 'rgba(230,238,255,0.65)'; g.textBaseline = 'top'; g.fillText(secs[k][1].replace('THE ', ''), PX(s0) + 4 * u, padT * 0.35) }
  }
  // The floor: snow-filled to the bottom, stroked white.
  const fl = g.createLinearGradient(0, PY(hTop), 0, H)
  fl.addColorStop(0, '#f2f6ff'); fl.addColorStop(1, '#9fb4cf')
  g.beginPath(); g.moveTo(PX(0), H)
  for (let i = 0; i < N; i++) g.lineTo(PX(arc[i]), PY(floorH(i)))
  g.lineTo(PX(L), H); g.closePath(); g.fillStyle = fl; g.fill()
  g.beginPath(); for (let i = 0; i < N; i++) { if (i) g.lineTo(PX(arc[i]), PY(floorH(i))); else g.moveTo(PX(arc[i]), PY(floorH(i))) }
  g.strokeStyle = '#ffffff'; g.lineWidth = 2 * u; g.stroke()
  const atZ = (z: number) => { let i = 0; while (i < N - 1 && zs[i] < z) i++; return i }
  // The icefall's towers: small pale spikes on the floor.
  for (let z = 72000 + 1700; z < 110000; z += 2800) {
    const i = atZ(z), x = PX(arc[i]), y = PY(floorH(i))
    g.fillStyle = 'rgba(190,225,255,0.95)'; g.beginPath(); g.moveTo(x - 2 * u, y); g.lineTo(x, y - 7 * u); g.lineTo(x + 2 * u, y); g.fill()
  }
  // The gates: where they stand (none in the landing zones; one before each lip) — the course's own when it is loaded.
  const gateZs = d === course.def ? course.cps.slice(1, -1).map((c) => c.z) : mountainGateZ(d)
  for (const z of gateZs) { const i = atZ(z), x = PX(arc[i]), y = PY(floorH(i)); g.fillStyle = '#5fe6ff'; g.beginPath(); g.arc(x, y - 3 * u, 2.4 * u, 0, Math.PI * 2); g.fill() }
  // The serac steps: orange ticks at each lip.
  for (const z of M.lips ?? []) { const i = atZ(z), x = PX(arc[i]); g.strokeStyle = '#ff8a3d'; g.lineWidth = 2.5 * u; g.beginPath(); g.moveTo(x, PY(floorH(i)) - 9 * u); g.lineTo(x, PY(floorH(i)) + 5 * u); g.stroke() }
  // The avalanche: a white billow above the start.
  if (M.avalanche) {
    const x = PX(0) + 2 * u, y = PY(M.top(0)) - 4 * u
    g.fillStyle = 'rgba(255,255,255,0.92)'
    for (const [dx, dy, r] of [[0, 0, 6], [5, -3, 5], [9, 1, 4.5], [-3, -5, 4], [3, -8, 3.5]] as const) { g.beginPath(); g.arc(x + dx * u, y + dy * u, r * u, 0, Math.PI * 2); g.fill() }
  }
  if (!compact) {
    g.font = `600 ${Math.round(9 * dpr)}px "Chakra Petch", system-ui, sans-serif`; g.fillStyle = 'rgba(230,238,255,0.7)'; g.textBaseline = 'alphabetic'
    g.fillText(`${Math.round(M.top(0)).toLocaleString('en')} M`, PX(0) + 14 * u, PY(M.top(0)) - 8 * u)
    g.fillText('THE SHELF', PX(L) - 60 * u, H - padB + 16 * u)
  }
  // For the live dot: it rides the floor.
  trackPath = { x: arc.map(PX), y: arc.map((_, i) => PY(floorH(i)) - 3 * u), arc, L, u, loop: false }
  $('#tp-name').textContent = d.name
  $('#tp-blurb').textContent = d.blurb.split(' · ').map((t) => t.toLowerCase()).join(', ').replace(/^./, (c) => c.toUpperCase())
  const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
  const gates = gateZs.length
  // (Its towers counted only when the course is loaded here; otherwise left out, not guessed.)
  const towers = d === course.def ? cell(String(course.rocks.length), 'Ice towers') : ''
  $('#tp-stats').innerHTML = cell(`${lineKm(d)} km`, 'Downhill') + cell(String(gates), 'Gates') + cell(String(d.racers ?? 10), 'Racers') +
    cell(`${Math.round((M.top(0) - M.top(L)) / 100) * 100} m`, 'Descent') + cell(String((M.lips ?? []).length), 'Serac jumps') + towers +
    cell(bestOf(d.id) !== null ? fmtLap(bestOf(d.id)!) : '—', 'Your best') + cell(`${medalSvg(3, 14)}${fmtLap(medals(d, race.aiBoost)[0])}`, 'Gold time')
  $('#tp-info').innerHTML = ''
  animTrackPreview(performance.now())
}
/** The live layer: a dot lapping the course with a fading tail. */
function animTrackPreview(now: number): void {
  if (!trackPath) return
  const cv = $<HTMLCanvasElement>('#track'), g = cv.getContext('2d')!
  g.drawImage(trackBg, 0, 0)
  const { x, y, arc, L, u } = trackPath
  const at = (s: number): [number, number] => {
    let lo = 0, hi = arc.length - 1
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (arc[m] < s) lo = m; else hi = m }
    const t = Math.min(1, Math.max(0, (s - arc[lo]) / Math.max(1e-6, arc[hi] - arc[lo])))
    return [x[lo] + (x[hi] - x[lo]) * t, y[lo] + (y[hi] - y[lo]) * t]
  }
  const period = 9000, s = ((now % period) / period) * L
  for (let j = 14; j >= 0; j--) {
    const sj = s - j * L * 0.004
    if (sj < 0) continue
    const [px, py] = at(sj)
    g.fillStyle = `rgba(255,${120 + j * 6},40,${(1 - j / 15) * 0.8})`
    g.beginPath(); g.arc(px, py, (5 - j * 0.25) * u, 0, Math.PI * 2); g.fill()
  }
  const [px, py] = at(s)
  g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, 3 * u, 0, Math.PI * 2); g.fill()
}
function pickShip(delta: number): void {
  shipPick = (shipPick + delta + MODELS.length) % MODELS.length
  myCraft.setModel(shipPick)
  markCasters(myCraft.root)
  try { localStorage.setItem('dbu-ship', String(shipPick)) } catch { /* blocked */ }
  party?.setMe({ ship: shipPick })
  showCourse()
}
/** A mountain course's page (AVALANCHE) holds only the race: HUNT and FREE ROAM ride the world's 72 km wrap, which
 *  the mountain (one fixed tile) can't — they go to another page of the same world. */
function offMountain(): boolean {
  if (!course.def.mountain || menuMode === 'race') return false
  const alt = COURSES.find((c) => biomeOf(c.id) === BIOME && !c.mountain && !c.air && !c.gorge)
  if (!alt) return false
  pickedCourse = COURSES.indexOf(alt); showCourse(); swapTo(alt.id, false)
  return true
}
function menuStart(): void {
  if (party?.lobby) { netMenuStart(); return }
  if (offMountain()) return
  $('#news').classList.add('hide'); $('#title').classList.remove('newsopen')
  if (menuMode === 'hunt') { if (!swapPending) startHunt(); return }
  if (menuMode === 'free') { if (!swapPending) { if (IN_SYSTEM) startSystem(); else startFree() } return }
  try { localStorage.setItem('dbu-course-' + biomeOf(COURSES[pickedCourse].id), COURSES[pickedCourse].id) } catch { /* blocked */ }
  if (swapPending) return
  if (COURSES[pickedCourse] !== course.def) { swapTo(COURSES[pickedCourse].id, true); return }
  goRace()
}
/** A race from the menu (START, Enter, a world booted to race): online, TIME TRIAL's ghost is fetched and baked first. */
function goRace(): void {
  if (!OUI || party?.lobby) { startRace(); return }
  // (After a bake the world had streamed out to its finish: the grid's own back at once, not as it comes into view.)
  OUI.beforeRace(() => { startRace(); if (onlineGhost) world.update(player.pos, 0, undefined, player.vel) })
}
/** The race's events while a ghost bakes: none (no flash, no fanfare, no results — that run is never seen). */
function quietWhileBaking<T extends object>(ev: T): T {
  const NOOP = () => {}
  return new Proxy(ev, { get: (t, k) => { const f = (t as Record<string | symbol, unknown>)[k]; return baking && typeof f === 'function' ? NOOP : f } })
}
/** An online ghost's tape (src/onlineui.ts) run through the sim, fast and unseen, as a replay of it would play: its
 *  recording for the game's ghost (ghostRec, every other step), the race clock at each gate it passed, its finish. The race
 *  that follows starts fresh (startRace). Null if it doesn't finish (another course, a tape the sim can't play). */
let bakeErr = ''
function bakeGhost(t: GhostReplay, stream = true): Baked | null {
  const r = readReplay(t)
  bakeErr = !r ? 'not a replay' : r.course !== course.def.id ? 'another course' : ''
  if (!r || r.course !== course.def.id || mode === 'race' && !overlay && race.state === 'racing') return null
  const was = mode, auto = autopilot
  baking = true; autopilot = false
  try {
    // (Without its browser: a replay from another engine warns that it may drift — not this unseen one.)
    startReplay({ ...r, engine: undefined })
    const me = race.racers[0]
    for (let i = 0; i < 60 * 900 && !me.finished && replayIn; i++) {
      simStep()
      // (The world streams round the craft as it goes, as a race's frames stream it: its rocks and props are solid, and
      //  without them a tape split from its run within seconds. Every 15 steps, as fastSim: measured the same run.)
      if (stream && i % 15 === 0) world.update(player.pos, 0, undefined, player.vel)
    }
    // (Its clock at every gate, as your run's are kept — simStep's recGates: every gate, the finish its sub-tick time.)
    const gates = gateRec.slice()
    const pose = me.finished ? validGhost(new Float32Array(ghostRec)) : null
    if (!pose) bakeErr = me.finished ? 'no recording' : `did not finish (${race.state}, ${Math.round(race.toGo(me))} m to go, ${replayAt} steps)`
    return pose ? { pose, gates, time: me.finishTime } : null
  } catch (e) { bakeErr = e instanceof Error ? e.message : String(e); return null } finally {
    baking = false; autopilot = auto
    // (The race after it starts as one from the menu would — AVALANCHE's intro whole, not a restart's.)
    mode = was
  }
}
function setPaused(on: boolean): void {
  paused = on
  // (A dash or the meet called off: its pilots run on the wall clock while you're frozen. dashStep never sees the pause —
  //  the frame returns before it — the code critic.)
  if (on && dash.slot && dash.kind !== 'style') { dashEnd(null); flash('DARE CALLED OFF', 'sect') }
  // (Its controls let go of the keyboard on resume: a dropdown kept focus, and D, S, H, A picked from it mid-race.)
  if (!on) { const a = document.activeElement as HTMLElement | null; if (a && $('#pause').contains(a)) a.blur() }
  $('#pause').classList.toggle('hide', !on)
  $('#pause').classList.remove('from-title')
  // (From the top: it opened wherever the settings drawer was last scrolled to.)
  if (on) { $('#pause').scrollTop = 0; sliderVals() }
  // Where you stand: place, time, distance to go, hull (a race in progress only).
  { const st = $('#p-status'), me = race.racers[0]
    if (on && mode === 'race' && race.state === 'racing' && me && !me.finished) {
      const c = (v: string, l: string, bad = false) => `<div><b${bad ? ' class="bad"' : ''}>${v}</b><span>${l}</span></div>`
      st.innerHTML = c(`P${placeOf(me)}<small>/${race.racers.length}</small>`, 'POSITION') + c(fmtLap(race.clock + me.penalty), 'TIME') + c(`${(race.toGo(me) / 1000).toFixed(1)}<small> KM</small>`, 'TO GO')
        + c(player.crashing || me.waitRepair ? 'WRECKED' : `${Math.round(player.hull)}%`, 'HULL', player.crashing || !!me.waitRepair || player.hull < 35)
    } else st.innerHTML = '' }
  sound.suspend(on)
  last = performance.now()
}
/** Back to the menu: everything off, the ship idling on the grid. */
function toTitle(): void {
  leaveMoment()
  OUI?.raceEnd()
  if (netWatching) { netWatching = false; document.body.classList.remove('watching'); if (forced === NO_CONTROL) forced = null }
  // (The host leaving a race for the menu takes the party back to its lobby.)
  if (party?.role === 'host' && party.lobby && party.lobby.state !== 'lobby') { netAward(); party.set({ state: 'lobby' }) }
  if (net) netEnd()
  restoreAfterReplay()
  runId++
  setPaused(false)
  if (mode === 'free') shards.saveTotal()
  freeOff()
  overlay = false
  spectate = false
  leaveResults()
  $('#over').classList.add('hide')
  mode = 'title'
  titleAirI = -1
  flight.huntRules = false
  player.raceRules = false
  world.courseOn = true; course.group.visible = true
  document.body.classList.remove('flying')
  rings.hide()
  rounds.clear(); missiles.reset(); darts.clear()
  for (const id of ['#aimring', '#velmark', '#gmark', '#foldmark']) $(id).style.display = 'none'
  combat.enabled = false
  combat.reset()
  race.reset()
  player.reset(course.cps[0].x - course.cps[0].tx * 60, course.cps[0].z - course.cps[0].tz * 60, Math.atan2(course.cps[0].tx, course.cps[0].tz), 0)
  renderPos.copy(player.pos)
  player.speed = 4 * MACH
  resetVisuals()
  hud.classList.remove('on'); raceEl.classList.remove('on'); standEl.classList.remove('on'); mini.classList.remove('on')
  scoreEl.style.display = 'none'
  reticle.style.display = 'none'
  sound.setSection('title')
  $('#title').classList.remove('hide')
  document.body.classList.remove('playing', 'racing')
  showCourse()
}
for (const b of $('#title').querySelectorAll<HTMLButtonElement>('.tabs button')) b.onclick = () => {
  menuMode = b.dataset.mode as 'race' | 'hunt' | 'free'
  try { sessionStorage.setItem('dbu-mode', menuMode) } catch { /* blocked */ }
  // HUNT from ORBIT: down to RED MESA (nothing to hunt out there). RACE there: its ORBIT races; FREE ROAM there: the
  // system — whichever the page is not, it swaps to.
  if (menuMode === 'hunt' && pickedWorld === 'space') { pickedWorld = 'desert'; pickedCourse = 0; showCourse(); swapTo(COURSES[0].id, false); return }
  if (offMountain()) return
  if (pickedWorld === 'space' && !inMenuWorld(COURSES[pickedCourse], 'space', menuMode)) {
    pickedCourse = COURSES.findIndex((c) => inMenuWorld(c, 'space', menuMode))
    showCourse(); swapTo(COURSES[pickedCourse].id, false); return
  }
  showCourse()
}
$('#ship-prev').onclick = () => pickShip(-1)
$('#ship-next').onclick = () => pickShip(1)
for (const ev of ['mouseenter', 'focus'] as const) $('#start').addEventListener(ev, () => { titleRev = true })
for (const ev of ['mouseleave', 'blur'] as const) $('#start').addEventListener(ev, () => { titleRev = false })
$('#paint-btn').onclick = () => {
  const d = $('#paint-drawer'), open = !d.classList.contains('open')
  d.classList.toggle('open', open)
  $('#paint-btn').setAttribute('aria-expanded', String(open))
}
$('#start').onclick = () => { sound.start(); menuStart() }
$('#open-settings').onclick = () => { $('#pause').classList.remove('hide'); $('#pause').classList.add('from-title'); sliderVals() }
// The menu column says when there is more of it below (a long course list at laptop heights).
{
  const menuEl = document.querySelector('#title .menu') as HTMLElement | null
  if (menuEl) {
    const more = () => menuEl.classList.toggle('more', menuEl.scrollHeight - menuEl.scrollTop - menuEl.clientHeight > 6)
    menuEl.addEventListener('scroll', more, { passive: true })
    addEventListener('resize', more)
    new ResizeObserver(more).observe($('#courses'))
  }
}
/** Each slider's value beside it (98°, 80%): set from saved settings without an input event, so refreshed on open too. */
const SLIDER_FMT: Record<string, (v: number) => string> = { vm: (v) => `${Math.round(v * 100)}%`, vmu: (v) => `${Math.round(v * 100)}%`, vs: (v) => `${Math.round(v * 100)}%`, fov: (v) => `${v}°`, 'g-scale': (v) => `${v}%`, 'g-blur': (v) => `${v}%`, 'g-sharp': (v) => `${v}%` }
function sliderVals(): void {
  for (const id in SLIDER_FMT) {
    const inp = document.getElementById(id) as HTMLInputElement | null
    if (!inp) continue
    let o = inp.previousElementSibling as HTMLOutputElement | null
    if (!o || o.tagName !== 'OUTPUT') { o = document.createElement('output'); o.className = 'sv'; inp.before(o); inp.addEventListener('input', sliderVals) }
    const t = SLIDER_FMT[id](+inp.value)
    if (o.textContent !== t) o.textContent = t
  }
}
sliderVals()
// WHAT'S NEW: the changelog (src/changelog.ts), a dot on its button until the newest entry has been opened.
{
  const seen = (): string | null => { try { return localStorage.getItem('dbu-news-seen') } catch { return null } }
  const btn = $('#open-news'), panel = $('#news')
  btn.classList.toggle('fresh', seen() !== CHANGELOG_LATEST)
  const fmt = (d: string) => new Date(d + 'T12:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' }).toUpperCase()
  $('#news .list').innerHTML = CHANGELOG.map((e) => `<article><time>${fmt(e.date)}</time><h3>${e.title}</h3><ul>${e.items.map((i) => `<li>${i}</li>`).join('')}</ul></article>`).join('')
  btn.onclick = () => {
    panel.classList.remove('hide'); $('#title').classList.add('newsopen')
    btn.classList.remove('fresh')
    try { localStorage.setItem('dbu-news-seen', CHANGELOG_LATEST) } catch { /* blocked */ }
  }
  $('#news-close').onclick = () => { panel.classList.add('hide'); $('#title').classList.remove('newsopen') }
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode === 'title' && !panel.classList.contains('hide')) { panel.classList.add('hide'); $('#title').classList.remove('newsopen'); e.stopPropagation() } }, true)
}
$('#p-close').onclick = () => {
  // (The sharp skin's pause screen: its drawer shuts, the pause stays.)
  if ($('#pause').classList.contains('set-open')) { pauseSet(false); return }
  $('#pause').classList.add('hide'); setTimeout(() => { if ($('#pause').classList.contains('hide')) $('#pause').classList.remove('from-title') }, 320)
}
$('#p-resume').onclick = () => setPaused(false)
$('#p-restart').onclick = () => { setPaused(false); if (party?.lobby) { if (party.role === 'host') netHostStart(course.def.id); return } if (mode === 'hunt') startHunt(); else if (mode === 'free') { if (IN_SYSTEM) startSystem(); else startFree() } else startRace() }
$('#p-menu').onclick = () => toTitle()
// The sharp skin's pause screen (src/screens.ts): SETTINGS opens the settings drawer; REPLAY resumes into the instant replay.
if (UI_K) {
  $('#p-settings').onclick = () => pauseSet(true)
  $('#p-replay').onclick = () => { if (!paused || !replayCan()) return; setPaused(false); instantReplay() }
}
$('#pausebtn').onclick = () => { if (mode !== 'title' && !overlay) setPaused(!paused) }
/** The results' big button: NEXT COURSE where there is one (the user, 2026-12-26), else RACE / HUNT AGAIN, REMATCH. */
function bigBtn(id: string): void { for (const b of ['#b-next', '#b-again']) $(b).classList.toggle('big', b === id) }
$('#b-again').onclick = () => { if (party?.lobby) { if (party.role === 'host') netHostStart(course.def.id) } else if (mode === 'hunt') startHunt(); else startRace() }
$('#b-next').onclick = () => { pickedCourse = nextRaceIdx(course.def); menuMode = 'race'; if (party?.lobby) { if (party.role === 'host') netHostStart(COURSES[pickedCourse].id) } else menuStart() }
$('#b-menu').onclick = () => toTitle()
// (A section's title clears any tip already up: only new ones were held back, and THE GREAT PYRAMID was drawn across a
//  slipstream tip on the race's hero moment — LOST CITY's art critic, round 2.)
function flash(text: string, cls = ''): void { flashEl.textContent = text; flashEl.className = cls + (cls === 'sect' && text.length > 24 ? ' long' : ''); flashT = 1.1; if (cls === 'sect') { sectHold = 2.5; tips.hide() } }
/** Seconds a section's title holds the screen: no new tip, no slipstream callout over it (the critics: the afterburner
 *  tip sat over the pyramids' reveal, the slipstream line on THE SPUR). */
let sectHold = 0
/** EJECTA: the last salvo called INCOMING, and when. */
let bombCallSalvo = -1, bombCallT = 0, bombCalledOnce = false
/** compact: smaller, lower, under the gate label, blinking twice then steady (EJECTA's INCOMING — big and blinking for a
 *  third of the race it ran into the top panels: the art critic, round 3). */
function warn(big: string, small: string, t = 2, compact = false): void {
  ;(warnEl.querySelector('.big') as HTMLElement).textContent = big
  ;(warnEl.querySelector('.small') as HTMLElement).textContent = small
  warnT = t; warnDur = t
  warnEl.classList.toggle('compact', compact)
}
let warnDur = 2
function showCount(t: string, sub = ''): void {
  countEl.textContent = t
  if (sub) { const s = document.createElement('small'); s.textContent = sub; countEl.appendChild(s) }
  countT = 1; countEl.classList.toggle('go', t === 'GO'); countEl.classList.toggle('word', t.length > 3)
}
function pop(text: string, cls = '', key = ''): void {
  const box = $('#pops')
  // (A keyed line replaces its last one — at Mach 10 a gate every ~1.3 s, and GATE 6/17 stacked half over a fading
  //  GATE 5/17 and the place line: garbled. And never more than three.)
  if (key) box.querySelector(`[data-k="${key}"]`)?.remove()
  const d = document.createElement('div')
  d.textContent = text
  if (cls) d.className = cls
  if (key) d.dataset.k = key
  box.prepend(d)
  while (box.children.length > 3) box.lastElementChild!.remove()
  setTimeout(() => d.remove(), 1700)
}
const fmtTime = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
// (Milliseconds: a drag-race finish is decided by hundredths.)
const fmtLap = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(3).padStart(6, '0')}`
const ord = (n: number) => `${n}${n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH'}`
// Ties (the user, 2026-12-11): finish times decide at the millisecond — the same 3 decimals is a tie, a shared place; a
// 4th decimal shows who was ahead, but the verdict stays a tie. (Times are where in the step the line was crossed:
// race.ts crossedAt.)
const fmtLap4 = (t: number) => `${Math.floor(t / 60)}:${(t % 60).toFixed(4).padStart(7, '0')}`
const msOf = (t: number) => Math.round(t * 1000)
const ranked = (r: { finished: boolean; buried?: number }) => r.finished && r.buried === undefined
/** A finisher's place with ties shared (1 + how many finished strictly faster, at the millisecond); else the race's. */
function placeOf(r: (typeof race.racers)[number]): number {
  if (!ranked(r)) return r.place
  const t = msOf(r.finishTime)
  return 1 + race.racers.filter((o) => o !== r && ranked(o) && msOf(o.finishTime) < t).length
}
/** Whether a finisher shares its millisecond with another. */
function tiedOf(r: (typeof race.racers)[number]): boolean {
  if (!ranked(r)) return false
  const t = msOf(r.finishTime)
  return race.racers.some((o) => o !== r && ranked(o) && msOf(o.finishTime) === t)
}

/** The finish table. Redrawn every HUD tick while it shows: the rest of the field is still racing
 *  (it was a snapshot — "12.4 KM TO GO" stayed frozen, and their finish times never appeared). */
let resultsOpen = false, resHtml = ''
function renderResults(): void {
  const rows = [...race.racers].sort((a, b) => a.place - b.place)
  // (A party race: what each player earned, and the evening's totals under the table — the UI critic: 4th behind two
  //  rivals quietly scored 2nd-place points, and nothing said so.)
  const pts = net && party?.lobby?.mode === 'race' ? netRacePoints() : null
  // (The winner's time, and everyone else's gap to it: who was close reads at a glance — the designer's pass. Your own
  //  time is in the strip above.)
  const win = rows[0]
  // Everyone (the player asked why not). A big field goes in two columns side by side: 1-10 | 11-20.
  const cells = (r: (typeof rows)[number] | undefined) => !r ? '<td></td><td></td><td></td>'
    : `<td class="${r === race.racers[0] ? 'me' : ''}">${placeOf(r)}${tiedOf(r) ? '=' : ''}</td><td class="${r === race.racers[0] ? 'me' : ''}"${r.pilot ? ` style="color:${hex(r.color)};font-weight:700"` : ''}>${r.name}${pts?.has(r) ? `<b class="pts">+${pts.get(r)} PTS</b>` : ''}</td><td class="${r === race.racers[0] ? 'me' : ''}">${r.buried !== undefined ? caughtWord() : r.finished ? (tiedOf(r) ? `${fmtLap4(r.finishTime)} <b class="tie">TIE</b>` : r === win || !win?.finished ? fmtLap(r.finishTime) : `<span class="gp">+${(r.finishTime - win.finishTime).toFixed(3)}</span>`) : (race.toGo(r) / 1000).toFixed(1) + ' KM TO GO'}</td>`
  let html = ''
  if (rows.length <= 10) rows.forEach((r) => { html += `<tr class="${r === race.racers[0] ? 'me' : ''}">${cells(r)}</tr>` })
  else {
    const half = Math.ceil(rows.length / 2)
    for (let i = 0; i < half; i++) html += `<tr>${cells(rows[i])}<td class="sep"></td>${cells(rows[i + half])}</tr>`
  }
  if (pts) html += netTonightRow(rows.length <= 10 ? 3 : 7, pts)
  $('#res').classList.toggle('two', rows.length > 10)
  if (html !== resHtml) { resHtml = html; $('#res').innerHTML = html }
}
/** Each run's number: a results screen timed from one run never lands in the next (a restart within 3.2 s of a
 *  finish put "8TH PLACE … 0:00.000" over the new countdown). */
let runId = 0
/** When a racer crosses the finish (game clock), by where it is and how fast it closes on the line this step. */
function lineEta(p: Player, c: { x: number; z: number; tx: number; tz: number }): number {
  const s = (p.pos.x - c.x) * c.tx + (p.pos.z - c.z) * c.tz, v = ((p.pos.x - p.prev.x) * c.tx + (p.pos.z - p.prev.z) * c.tz) / STEP
  return v > 30 ? race.clock - s / v : 1e9
}
/** The photo finish's time scale this frame (1 when off), and its trigger. */
function photoScale(realDt: number): number {
  if (mode !== 'race' || race.isAir || race.state === 'grid') { photoEnd(); return 1 }
  const me = race.racers[0], c = course.cps[race.K - 1]
  const ghostOn = !!ghostPlay && visuals.get(ghostP)!.craft.root.visible
  if (!photo.on) {
    if (photo.done || me.finished || me.next !== race.K - 1) return 1
    const myX = lineEta(me.p, c)
    if (!(myX - race.clock > 0 && myX - race.clock < 0.35)) return 1
    // (Not when you're wide of the gate: you'll miss it, and it crawled toward a line you never crossed — the bug hunt.)
    if (Math.abs((me.p.pos.x - c.x) * c.tz - (me.p.pos.z - c.z) * c.tx) > c.half + 30) return 1
    let best = PHOTO_W, who: Racer | null = null, gh = false, itsX = 0
    for (const r of race.racers) {
      if (r === me || r.buried !== undefined) continue
      const x = r.finished ? r.finishTime - r.penalty : r.next === race.K - 1 ? lineEta(r.p, c) : 1e9
      if (Math.abs(x - myX) < best) { best = Math.abs(x - myX); who = r; itsX = x }
    }
    const gb = ghostOn ? bestOf(course.def.id) : null
    if (gb !== null && Math.abs(gb - myX) < best) { who = null; gh = true; itsX = gb }
    if (!who && !gh) return 1
    Object.assign(photo, { on: true, tReal: 0, who, ghost: gh, myX, myX0: myX, itsX, outT: -1, fov0: camera.fov, asp0: camera.aspect, gap: false, shot: 1, sLead: -1e9, sTrail: -1e9, dm: 1e9, f1: -1, f2: -1, split: -1, tLead: -1e9, tTrail: -1e9, scan: [], scanX: -1, scanning: false, rowA: -1, rowB: -1, pr: -1, dip: -1, wantStill: false })
    document.body.classList.add('photo')
    $('#photo').classList.remove('dip')
    $('#photo .g').innerHTML = ''
    NEAR_FADE.value = 6
    trails.cut.value.set(4, 28)
    // (Every gate's posts out of it from the first shot: a tip glared behind a rival head-on; CIRCUIT's head-on camera
    //  stood inside the finish's own post.)
    course.gatesBare(2)
    // (The cut to the first shot: the air cleared — the speed cues hung before its lens as big soft discs, FROSTLINE's
    //  dust puffs 1-5 m across; none made while it runs.)
    fx.clear()
  }
  photo.tReal += realDt
  photo.myX = me.finished ? me.finishTime - me.penalty : lineEta(me.p, c)
  if (photo.who) photo.itsX = photo.who.finished ? photo.who.finishTime - photo.who.penalty : photo.who.buried !== undefined ? photo.myX : lineEta(photo.who.p, c)
  // (Never held: the other gone wide or down, or a long stall — out.)
  // (And you never crossing at all — wide of the gate, or R: your estimate kept moving on, and against the ghost (no `who`)
  //  nothing ended it but the 18 s timeout, slowed 0.13× and muffled — the bug hunt, round 2. By where your nose is drawn
  //  too: on the line camera the clock crawls at ~0.4%, and 0.4 s of it was minutes.)
  if (photo.tReal > 18 || (race.clock > photo.myX + 0.3 && !(photo.who?.finished ?? true)) || (!me.finished && (race.clock > photo.myX0 + 0.4 || Math.abs((me.p.pos.x - c.x) * c.tz - (me.p.pos.z - c.z) * c.tx) > c.half + 60 || (photo.tReal > 0.25 && photo.sA > -1e8 && (photo.sA > 30 || photo.sA < -1500))))) photo.outT = Math.max(photo.outT, 0)
  // The gap, known once both have crossed — shown at the second freeze (photoCam's sTrail is the drawn nose).
  if (!photo.gap && me.finished && (photo.ghost || photo.who?.finished)) {
    photo.gap = true
    const its = photo.ghost ? (bestOf(course.def.id) ?? me.finishTime) : photo.who!.finishTime, name = photo.ghost ? 'YOUR BEST' : photo.who!.name
    const d = me.finishTime - its, tie = msOf(me.finishTime) === msOf(its)
    $('#photo .g').innerHTML = tie ? `TIE<small>${name} ${d > 0 ? '+' : d < 0 ? '−' : '±'}${Math.abs(d).toFixed(4)} S</small>` : d < 0 ? `${(-d).toFixed(4)} S<small>AHEAD OF ${name}</small>` : `${d.toFixed(4)} S<small>BEHIND ${name}</small>`
  }
  // (Where the pair are is set by photoCam from where they are DRAWN, last frame: at Mach 10 a step is 59 m, and timed
  //  by the sim's places the slow motion fell 60 m early while the picture still showed them back — empty frames.)
  // The moments (the critic, rounds 4-11): the leader's nose on the line — a beat, 0.6 s, a soft flash; on at the
  // crawl until the other's nose is on it — the freeze that tells, 1 s, the shutter, the gap shown; on again until the
  // other is wholly over, and the print — every column the line's pixels showed, laid side by side by their moments:
  // both craft at the line in one picture, however far apart; developed over the darkened still, held; a dip to black;
  // the results.
  if (photo.outT < 0) {
    if (photo.f1 < 0 && photo.shot >= 2 && photo.sLead >= 0) { photo.f1 = 0; snapPhoto(true) }
    if (photo.f1 >= 0 && photo.f1 < 0.6) { photo.f1 += realDt; sound.slowmo(1); return 0 }
    if (photo.f1 >= 0.6 && photo.f2 < 0 && photo.sTrail >= 0) { photo.f2 = 0; snapPhoto(false); photo.wantStill = photo.shot === 2 }
    if (photo.f2 >= 0 && photo.f2 < 0.8) { photo.f2 += realDt; if (photo.gap) $('#photo .g').classList.add('on'); sound.slowmo(1); return 0 }
    // (Then the picture darkened while the other finishes crossing for the print — let go bright, it sped off on its
    //  own past the line before the print came: the critic.)
    if (photo.f2 >= 0.8) $('#photo').classList.add('shade')
    if (photo.pr < 0 && photo.f2 >= 0.8 && photo.tTrail > 8 && photo.gap) { photo.pr = 0; photo.scanning = false; showPrint() }
    if (photo.pr >= 0) {
      photo.pr += realDt
      if (photo.pr > 3.1 && photo.dip < 0) { photo.dip = 0; $('#photo').classList.add('dip') }
      // (The results card and its camera come up under the black, held a moment, then it lifts — lifted at once, the
      //  card faded in over the finish shot and cut to its own camera half-way: the critic.)
      if (photo.dip >= 0 && (photo.dip += realDt) > 0.35) { holdBlack(0.4); photoEnd(); resultsGo?.(); return 1 }
      sound.slowmo(1); return 0
    }
  }
  let k: number
  if (photo.outT >= 0) {
    photo.outT += realDt
    if (photo.outT > 0.8) { photoEnd(); resultsGo?.(); return 1 }
    photo.scanning = false
    k = THREE.MathUtils.lerp(0.05, 1, THREE.MathUtils.smoothstep(photo.outT, 0.0, 0.8))
  } else if (photo.shot === 1) {
    // The head-on (still cameras: the ground still too — tracking at speed it strobed): ~2 s, 0.2× far out, 0.1× nearer;
    // eased into from full speed over the first 0.35 s, still on the chase camera (a hard cut from full-speed play was
    // jarring: the critic, round 11).
    k = 0.13 + 0.12 * THREE.MathUtils.smoothstep(photo.dm, 400, 900)
    if (photo.tReal < 0.35) k = THREE.MathUtils.lerp(1, Math.min(k, 0.2), THREE.MathUtils.smoothstep(photo.tReal, 0, 0.35))
  } else {
    // On the line: by how near it is the nose that matters now (the leader's, then the other's) — the last metres at
    // ~11 m a second on screen (a craft's length in ~0.9 s, whatever its speed), 0.03× by 40 m, 0.1× by 150 m.
    const v = Math.max(300, Math.max(me.p.speed, photo.ghost ? me.p.speed : photo.who!.p.speed))
    // (A little brisker than first set — 11 m/s, 0.03×, 0.07×: a long gap ran past 14 s, the results card unseen.)
    k = THREE.MathUtils.lerp(14 / v, 0.04, THREE.MathUtils.smoothstep(photo.dm, 6, 40)) + 0.1 * THREE.MathUtils.smoothstep(photo.dm, 40, 150)
  }
  sound.slowmo(1 - THREE.MathUtils.smoothstep(k, 0.2, 1))
  return k
}
/** The still behind the print: this frame, as drawn, kept (the freeze that tells) — under the darkening and the print,
 *  while the race goes on beneath it for the other's last metres (let go, the craft drove off out of the frame: the
 *  critics, all courses). */
function photoStill(): void {
  photo.wantStill = false
  const st = $('#photo .still') as HTMLCanvasElement, src = renderer.domElement
  st.width = src.width; st.height = src.height
  st.getContext('2d')!.drawImage(src, 0, 0)
  $('#photo').classList.add('still')
}
/** The race time of what is drawn this frame (the sim's state, interpolated). */
let photoDrawT = 0
/** The print's column, this frame: the drawn line's pixels (read back once a frame while it runs; ~4 KB). */
function photoScanColumn(): void {
  const L = photo.scan
  if (L.length > 2400 || (L.length && photoDrawT <= L[L.length - 1].t + 1e-7)) return
  const gl = renderer.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight
  const px = new Uint8Array(H * 4)
  renderer.setRenderTarget(null)
  gl.readPixels(Math.max(0, Math.min(W - 1, Math.round(photo.scanX * W))), 0, 1, H, gl.RGBA, gl.UNSIGNED_BYTE, px)
  L.push({ t: photoDrawT, px })
}
/** The print: the line's columns laid side by side by their moments — the earliest at the right, so the craft face
 *  right and the first over the line is the one furthest right — cropped to the pair, a judge's line and time at each
 *  nose (drawn apart, to come in after the picture). A gap past ~45 m: broken in the middle (each craft its own
 *  panel, the time between them marked) — whole, a long gap left the craft ~40 px in a long empty strip. */
function showPrint(): void {
  const L = photo.scan, me = race.racers[0]
  if (L.length < 4) return
  const H = L[0].px.length / 4
  const tMe = me.finishTime - me.penalty, tIt = photo.ghost ? (bestOf(course.def.id) ?? tMe) : photo.who!.finishTime - photo.who!.penalty
  const tL = Math.min(tMe, tIt), tT = Math.max(tMe, tIt)
  const v = Math.max(300, me.p.speed), before = 5, after = 20
  // Rows: the pair's band (as they crossed), within the picture between the bars.
  const lo = 0.11 * H, hi = 0.89 * H
  const ra = photo.rowA >= 0 ? photo.rowA * H : H / 2, rb = photo.rowB >= 0 ? photo.rowB * H : H / 2
  // (Tall enough to read as a picture: the single camera's pair, a few metres apart up and down, made a sliver.)
  const pad = photo.stack ? 0.14 * H : Math.max(0.12 * H, (0.5 * H - Math.abs(ra - rb)) / 2)
  const y0 = Math.max(lo, Math.min(ra, rb) - pad) | 0, y1 = Math.min(hi, Math.max(ra, rb) + pad) | 0
  const Hc = Math.max(8, y1 - y0)
  // The panels: [their earliest moment, latest]; one, or broken in two.
  const broken = (tT - tL) * v > 45
  const panels: [number, number][] = broken ? [[tT - before / v, tT + after / v], [tL - before / v, tL + after / v]] : [[tL - before / v, tT + after / v]]
  // Across: as many pixels a metre as the nearer craft has up and down (undistorted), fewer for a long print.
  const near = photo.stack ? 80 : Math.max(20, Math.abs(photo.mid - photo.lc))
  const spanM = panels.reduce((a, [t0, t1]) => a + (t1 - t0) * v, 0)
  const pxm = Math.min(H / (2 * near * Math.tan(THREE.MathUtils.degToRad(photo.c2[6]) / 2)) * (photo.stack ? 0.5 : 1), 2200 / spanM)
  const pps = v * pxm, BR = broken ? Math.round(Hc * 0.18) : 0
  const widths = panels.map(([t0, t1]) => Math.max(8, Math.round((t1 - t0) * pps)))
  const Wp = widths.reduce((a, b) => a + b, 0) + BR
  const cv = $('#photo .print') as HTMLCanvasElement, lab = $('#photo .plab') as HTMLCanvasElement
  for (const k of [cv, lab]) { k.width = Wp; k.height = Hc }
  const g = cv.getContext('2d')!
  const img = g.createImageData(Wp, Hc), D = img.data
  // Each panel, right to left, the moments rising as its columns are walked.
  let xr = Wp
  const xOf: number[] = []
  for (let pi = panels.length - 1; pi >= 0; pi--) {
    const [t0] = panels[pi], w = widths[pi], x0 = xr - w
    xOf[pi] = xr - 1
    let j = 0
    for (let x = xr - 1; x >= x0; x--) {
      const t = t0 + (xr - 1 - x) / pps
      while (j < L.length - 2 && L[j + 1].t < t) j++
      const a = L[j], b = L[Math.min(L.length - 1, j + 1)], u = b.t > a.t ? THREE.MathUtils.clamp((t - a.t) / (b.t - a.t), 0, 1) : 0
      for (let y = 0; y < Hc; y++) {
        const r = (y0 + y) * 4, o = ((Hc - 1 - y) * Wp + x) * 4
        D[o] = a.px[r] + (b.px[r] - a.px[r]) * u; D[o + 1] = a.px[r + 1] + (b.px[r + 1] - a.px[r + 1]) * u; D[o + 2] = a.px[r + 2] + (b.px[r + 2] - a.px[r + 2]) * u; D[o + 3] = 255
      }
    }
    xr = x0 - (pi > 0 ? BR : 0)
  }
  for (let i = 3; i < D.length; i += 4) if (D[i] === 0) { D[i - 3] = 8; D[i - 2] = 6; D[i - 1] = 5; D[i] = 255 }
  g.putImageData(img, 0, 0)
  // The labels' layer: the judge's lines at each nose, name and time; the break and the time across it.
  const q = lab.getContext('2d')!
  q.clearRect(0, 0, Wp, Hc)
  // (A steady size on screen whatever the print's scale — the single camera's prints had them ~8 px tall.)
  const shown = Math.min((0.94 * innerWidth) / Wp, (0.58 * innerHeight) / Hc) * devicePixelRatio
  const fs = Math.max(10, Math.round(15 / Math.max(0.05, shown)))
  q.font = `600 ${fs}px ${getComputedStyle(document.body).fontFamily}`
  q.textBaseline = 'top'
  const name = photo.ghost ? 'YOUR BEST' : photo.who!.name
  // (Mirrored when the line was seen from the other side: there they flew right to left, and the print, turned round
  //  at the cut, had them flying the other way — the critic, UNDERSTORY.)
  const flip = photo.side > 0
  if (flip) { const tmpC = document.createElement('canvas'); tmpC.width = Wp; tmpC.height = Hc; tmpC.getContext('2d')!.putImageData(img, 0, 0); g.clearRect(0, 0, Wp, Hc); g.save(); g.setTransform(-1, 0, 0, 1, Wp, 0); g.drawImage(tmpC, 0, 0); g.restore() }
  const xAt = (t: number) => { const pi = broken ? (t === tT ? 0 : 1) : 0; const x = xOf[pi] - (t - panels[pi][0]) * pps; return flip ? Wp - 1 - x : x }
  // Each label by its own craft — above it in its band (stacked, in its strip: the leader's always on top crossed
  // them whenever the leader's strip was the lower — the critic).
  const rowY = (r: number) => Hc - 1 - (r * H - y0)
  const yMe = rowY(photo.rowA >= 0 ? photo.rowA : 0.5), yIt = rowY(photo.rowB >= 0 ? photo.rowB : 0.5)
  const placed: [number, number, number][] = []
  for (const [t, who, yc] of [[tL, tMe <= tIt ? 'YOU' : name, tMe <= tIt ? yMe : yIt], [tT, tMe <= tIt ? name : 'YOU', tMe <= tIt ? yIt : yMe]] as const) {
    const x = xAt(t)
    q.fillStyle = 'rgba(255, 176, 112, 0.95)'; q.fillRect(Math.round(x), 0, Math.max(2, Math.round(fs / 8)), Hc)
    const label = `${who}  ${fmtLap4(t)}`, w = q.measureText(label).width
    const lx = flip ? Math.max(8, Math.min(Wp - w - 8, x - w - 8)) : Math.min(Wp - w - 8, Math.max(8, x + 8))
    // (Well above it: at nose height a long flat nose ran under its own tag — SABLE.)
    let ly = THREE.MathUtils.clamp(yc - fs * 3.6, 6, Hc - fs - 8)
    // (Apart from the first's: at a near tie the second sat on it, a judge's line through it.)
    if (placed.some(([px, py, pw]) => lx < px + pw + 10 && px < lx + w + 10 && Math.abs(py - ly) < fs * 1.6)) ly = ly > Hc / 2 ? ly - fs * 2.2 : ly + fs * 2.2
    placed.push([lx, ly, w])
    q.fillStyle = 'rgba(0, 0, 0, 0.6)'; q.fillRect(lx - 5, ly - 4, w + 10, fs + 8)
    q.fillStyle = '#fff3e6'; q.fillText(label, lx, ly)
  }
  if (broken) {
    const bx = flip ? Wp - (widths[0] + BR / 2) : widths[0] + BR / 2
    // (The break's marks short, its figure in the clear above them: across the middle, the strips' seam struck it through.)
    q.fillStyle = 'rgba(255, 240, 220, 0.5)'
    for (const dx of [-BR * 0.18, BR * 0.18]) { q.save(); q.translate(bx + dx, Hc * 0.62); q.rotate(0.35); q.fillRect(-1, -Hc * 0.16, 2, Hc * 0.32); q.restore() }
    const txt = `${((tT - tL) * 1000).toFixed(1)} MS`, w = q.measureText(txt).width
    q.fillStyle = 'rgba(0, 0, 0, 0.78)'; q.fillRect(bx - w / 2 - 6, Hc * 0.22 - 4, w + 12, fs + 8)
    q.fillStyle = '#ffb070'; q.fillText(txt, bx - w / 2, Hc * 0.22)
  }
  $('#photo').classList.add('print')
  // (In order: the picture develops right to left, then its judge's lines and times, then the gap.)
  setTimeout(() => { if (photo.on) $('#photo').classList.add('dev') }, 950)
  setTimeout(() => { if (photo.on) $('#photo .g').classList.add('on') }, 1400)
}
/** A black over everything (the results card too) for `s` seconds, then lifting: the cut to the results' camera under it. */
function holdBlack(s: number): void {
  const el = $('#phblack')
  el.classList.add('on')
  setTimeout(() => el.classList.remove('on'), s * 1000)
}
/** One of the photo finish's clear segments (lod.ts PHOTO_CLEAR): props within r m of (ax, az)-(bx, bz) not drawn. */
function photoClear(i: number, ax: number, az: number, bx: number, bz: number, r: number): void {
  PHOTO_CLEAR.seg[i].set(ax, az, bx, bz); PHOTO_CLEAR.r.setComponent(i, r)
}
/** The shutter: a white flash over the still (soft: the leader's beat). */
function snapPhoto(soft: boolean): void { const el = $('#photo'); el.classList.remove('snap', 'soft'); void (el as HTMLElement).offsetWidth; el.classList.add('snap'); el.classList.toggle('soft', soft) }
/** The camera on the line (shot 2), standing ON the finish plane and aimed straight along it — every point of the
 *  line falls on one upright column of the frame (the hairline; the print reads it), the room on the side they come
 *  in from made by shifting the frame (a shift lens), not by turning. Two layouts (the critic, round 11):
 *  - a pair under ~40 m apart across: one camera ~110 m out, from the side of the one behind — its nose in front, not
 *    hidden under the leader's hull (LOST CITY's pair nose to tail: one craft with pink fins, from above);
 *  - farther apart: two strips stacked, each a long lens ~80 m from one lane (the nearer lane below), the line at the
 *    same place across both — each craft big (in one frame holding both, the far one was ~45 px).
 *  Framed for where each will be across the line when it gets there too. Into photo.c2 (the one, or the lower strip)
 *  and photo.c3 (the upper): place, aim, fov, the line's place across, the frame's aspect × the screen's. `now`: the
 *  cut — the gates bared, the sun's shadow held. */
function planLine(c: { x: number; z: number; tx: number; tz: number; half: number }, latA: number, latB: number, now: boolean, track = false): void {
  const nx = c.tz, nz = -c.tx, deg = THREE.MathUtils.degToRad
  const at = (s: number, l: number, out: THREE.Vector3) => out.set(c.x + c.tx * s + nx * l, 0, c.z + c.tz * s + nz * l)
  const pred = (P: THREE.Vector3, p: Player, l: number) => {
    const vt = p.vel.x * c.tx + p.vel.z * c.tz, vn = p.vel.x * nx + p.vel.z * nz, sNow = (P.x - c.x) * c.tx + (P.z - c.z) * c.tz
    return vt > 50 ? l + THREE.MathUtils.clamp((vn / vt) * -sNow, -60, 60) : l
  }
  const me = race.racers[0], pA = me.p, pB = photo.ghost ? pA : photo.who!.p
  // (Following them, once cut to: where they are now is all — the camera slides along the line after its craft.)
  const lAs = track ? [latA, latA] : [latA, pred(_phA, pA, latA)], lBs = track ? [latB, latB] : [latB, pred(_phB, pB, latB)]
  const mA = (lAs[0] + lAs[1]) / 2, mB = (lBs[0] + lBs[1]) / 2
  const all = [...lAs, ...lBs], hi = Math.max(...all), lo = Math.min(...all), lim = c.half - 30
  const stack = track ? photo.stack : Math.abs(mA - mB) >= 40
  // The side: the one behind's (one camera), else where there's room in the gate (preferring them left to right).
  const aBehind = photo.sA < photo.sLead
  const want = stack ? -1 : (aBehind ? mA : mB) > (aBehind ? mB : mA) ? 1 : -1
  let D = stack ? 80 : 110
  const fit = (sd: number) => Math.abs(sd > 0 ? hi + D : lo - D) <= lim
  let sd = fit(want) ? want : fit(-want) ? -want : 0
  if (!sd) { sd = Math.abs(lo - 70) < Math.abs(hi + 70) ? -1 : 1; D = Math.max(60, sd > 0 ? lim - hi : lo + lim) }
  if (track) { sd = photo.side; D = photo.D }
  const pLine = sd < 0 ? 0.62 : 0.38
  // One camera's place, height (up over any ground between it and its craft), and aim, for the lanes `ls` of the
  // craft at P (each: [lanes, P]).
  const shoot = (lc: number, crafts: [number[], THREE.Vector3][], vMin: number, asp: number, out: number[]) => {
    at(0, lc, _phV)
    const baseY = Math.min(...crafts.map(([, P]) => P.y)), dNear = Math.min(...crafts.flatMap(([ls]) => ls.map((l) => Math.abs(l - lc))))
    let cy = Math.max(groundH(_phV.x, _phV.z) + 6, baseY + 5 + dNear * 0.12)
    for (const [ls, P] of crafts) for (const l of ls) for (let i = 1; i < 12; i++) {
      const f = i / 12
      at(0, lc + (l - lc) * f, _phW)
      const need = groundH(_phW.x, _phW.z) + 2.5, ray = cy + (P.y + 1 - cy) * f
      if (ray < need) cy += (need - ray) / (1 - f)
    }
    let aMin = 9, aMax = -9
    for (const [ls, P] of crafts) for (const l of ls) for (const dy of [-0.5, 2.5]) { const a = Math.atan2(cy - P.y - dy, Math.max(15, Math.abs(l - lc))); aMin = Math.min(aMin, a); aMax = Math.max(aMax, a) }
    const pitch = (aMin + aMax) / 2, v = Math.max(vMin, (aMax - aMin + deg(4)) / 0.78)
    const mid = crafts.reduce((a, [ls]) => a + (ls[0] + ls[1]) / 2, 0) / crafts.length
    at(0, mid + Math.sign(mid - lc || 1) * 100, _phW)
    _phW.y = cy - Math.tan(pitch) * Math.hypot(_phW.x - _phV.x, _phW.z - _phV.z)
    out.splice(0, out.length, _phV.x, cy, _phV.z, _phW.x, _phW.y, _phW.z, THREE.MathUtils.radToDeg(v), pLine, asp)
    return baseY
  }
  let baseY: number, lcMain: number
  const nearIsA = track ? photo.nearIsA : sd < 0 ? mA <= mB : mA >= mB
  const o2 = track ? _plan2 : photo.c2, o3 = track ? _plan3 : photo.c3
  if (!stack) {
    lcMain = sd > 0 ? hi + D : lo - D
    baseY = shoot(lcMain, [[lAs, _phA], [lBs, _phB]], deg(9), 1, o2)
  } else {
    // The nearer lane below (the main camera), the farther above (the second).
    const [nL, nP, fL, fP] = nearIsA ? [lAs, _phA, lBs, _phB] : [lBs, _phB, lAs, _phA]
    lcMain = sd > 0 ? Math.max(...nL) + D : Math.min(...nL) - D
    baseY = shoot(lcMain, [[nL, nP]], deg(10), 2, o2)
    shoot(sd > 0 ? Math.max(...fL) + D : Math.min(...fL) - D, [[fL, fP]], deg(10), 2, o3)
  }
  if (track) return
  photo.stack = stack; photo.nearIsA = nearIsA
  if (!now) return
  photo.side = sd; photo.D = D; photo.lc = lcMain; photo.mid = (latA + latB) / 2; photo.baseY = baseY
  at(0, photo.mid, _phW); photo.shC.set(_phW.x, baseY, _phW.z); photo.shF.set(-sd * nx, 0, -sd * nz)
  // (Other gates' posts gone — kilometres off down the long lens they stood behind the crossing; the finish's own too
  //  when a craft crosses near or beside its edge — rivals may — or a camera is out past one.)
  // (All of them: DRAG's finish post stood on the line in front, blacking out most of the print.)
  course.gatesBare(2)
  // (Stacked: the trails off — drawn together, one craft's plume flew through the other's strip, printed as a headless
  //  flame bar; rain off — its near streaks were grey slabs in the print, FLASH FLOOD.)
  if (stack) trails.group.visible = false
  camera.layers.disable(7)
  world.city?.bare(true)
}
const _plan2: number[] = [], _plan3: number[] = []
/** Eases a line camera's plan toward a new one (place, aim, lens; the line's place across and the aspect kept). */
function easePlan(C: number[], T: number[], k: number): void { for (let i = 0; i < 7; i++) C[i] += (T[i] - C[i]) * k }
/** A camera on the line from its plan (photo.c2 or c3): placed, aimed, the frame shifted so the line sits off centre. */
function lineCam(cam: THREE.PerspectiveCamera, C2 = photo.c2): void {
  const asp = photo.asp0 * (C2[8] || 1)
  cam.position.set(C2[0], C2[1], C2[2]); cam.up.set(0, 1, 0); cam.lookAt(C2[3], C2[4], C2[5])
  cam.fov = C2[6]; cam.aspect = asp
  const W = 1000 * asp
  cam.setViewOffset(W, 1000, W * (0.5 - C2[7]), 0, W, 1000)
  cam.updateMatrixWorld()
}
/** A scratch camera: shot 2's, planned while shot 1 runs (the cut as the leader comes into it). */
const planCam = new THREE.PerspectiveCamera()
/** The photo finish's cameras (the user, 2026-12-11: "be a director … the angles better, it can be longer"; the critic,
 *  round 4). Two shots, both from still cameras — the ground holds still; tracking at Mach speed it strobed.
 *  1. Head-on: on the track ~110 m before the line, low, looking back down the run, the lens zooming to hold the pair as
 *     they come in from far out. A pair over ~44 m apart across: split, each half its own craft from the same place
 *     and lens, its distance to the line under it.
 *  2. On the line, from the side: a long lens ON the finish plane, ~140 m out beyond the nearer craft, inside the gate
 *     (its posts stand on the line — outside them, one stood across the crossing), a little above, aimed back along the
 *     line. Every point of the line falls on one upright line in the picture (the hairline), however far apart the pair
 *     are across the track: whoever is past it leads, and the long lens keeps the far one near the near one's size.
 *     (A pair within ~10 m across would stand one behind the other: overhead instead, the line level across the frame.)
 *  The race stops with the leader's nose on the line, then the other's (photoScale). */
function photoCam(): void {
  const c = course.cps[race.K - 1], me = race.racers[0]
  _phA.copy(renderPos)
  _phB.copy(photo.ghost ? visuals.get(ghostP)!.craft.root.position : visuals.get(photo.who!.p)!.craft.root.position)
  _phM.addVectors(_phA, _phB).multiplyScalar(0.5)
  const nx = c.tz, nz = -c.tx
  const latA = (_phA.x - c.x) * nx + (_phA.z - c.z) * nz, latB = (_phB.x - c.x) * nx + (_phB.z - c.z) * nz
  const sep = Math.abs(latA - latB)
  // Noses (as the finish is timed: race.ts).
  const vA = visuals.get(me.p)!.craft, vB = visuals.get(photo.ghost ? ghostP : photo.who!.p)!.craft
  const cA = (_phA.x - c.x) * c.tx + (_phA.z - c.z) * c.tz, cB = (_phB.x - c.x) * c.tx + (_phB.z - c.z) * c.tz
  const sA = cA + me.nose, sB = cB + (photo.ghost ? me.nose : photo.who!.nose), tA = cA + vA.tail(), tB = cB + vB.tail()
  photo.sA = sA
  photo.sLead = Math.max(sA, sB); photo.sTrail = Math.min(sA, sB)
  photo.tLead = sA >= sB ? tA : tB; photo.tTrail = sA >= sB ? tB : tA
  // The distance that sets the slow motion: to the line for a nose short of it, nil while a craft is across it (its
  // whole length crawls over: the print draws it), the leader's alone before the first freeze.
  const near = (n: number, t: number) => (t > 0 ? 1e9 : n >= 0 ? 0 : -n)
  // (From the leader's beat on: its timer stops at 0.6 s — keyed to 1 s, the slow motion followed the leader away and
  //  the other crossed in ~3 of the print's columns, a smear.)
  photo.dm = photo.f1 >= 0 ? Math.min(near(sA, tA), near(sB, tB)) : Math.abs(photo.sLead)
  const at = (s: number, l: number, out: THREE.Vector3) => out.set(c.x + c.tx * s + nx * l, 0, c.z + c.tz * s + nz * l)
  const asp0 = photo.asp0
  camera.up.set(0, 1, 0)
  // The cut to the line: as the leader comes into the frame the camera there would have (planned each frame) — at a
  // fixed 150 m out it held 0.7-4 s of empty ground first (the critic, round 8); 40 m out at the latest.
  if (photo.shot === 1 && photo.sLead >= -600) {
    planLine(c, latA, latB, false)
    // (The leader, through the camera that will hold it: the lower strip's or the upper's.)
    const leadIsA = sA >= sB
    planCam.near = camera.near; planCam.far = camera.far; lineCam(planCam, !photo.stack || photo.nearIsA === leadIsA ? photo.c2 : photo.c3)
    _phW.copy(leadIsA ? _phA : _phB).project(planCam)
    if (Math.abs(_phW.x) < 1.15 || photo.sLead >= -40) photo.shot = 2
  }
  if (photo.shot === 1) {
    if (photo.split < 0) {
      // Its place, once: 70 m past the line, looking back down the course (110 m before it, the leader flew into the
      // lens before the cut — FROSTLINE, round 9) — and each craft's offset from the course's middle where it is now.
      const bk: [number, number, number, number] = [c.x + c.tx * 70, c.z + c.tz * 70, c.tx, c.tz]
      const offOf = (P: THREE.Vector3, i: number) => { const [tx, tz] = course.tangent(i); return (P.x - course.px[i]) * tz - (P.z - course.pz[i]) * tx }
      const iA = me.idx, iB = photo.ghost ? me.idx : photo.who!.idx
      const oA = offOf(_phA, iA), oB = offOf(_phB, iB)
      // (Up and down counts too: DRAG's pair, one high, one low, in one frame lost both off its edges. And where they
      //  will be at the line, their ways across carried on: LANTERN's pair, together at the start, far apart there.)
      const across = (P: THREE.Vector3, p: Player) => { const vt = p.vel.x * c.tx + p.vel.z * c.tz, vn = p.vel.x * nx + p.vel.z * nz, sNow = (P.x - c.x) * c.tx + (P.z - c.z) * c.tz; return vt > 50 ? THREE.MathUtils.clamp((vn / vt) * -sNow, -80, 80) : 0 }
      const pB = photo.ghost ? me.p : photo.who!.p
      const sepLine = Math.abs(oA + across(_phA, me.p) - (oB + across(_phB, pB)))
      photo.split = Math.max(Math.hypot(oA - oB, _phA.y - _phB.y), sepLine) > 44 ? 1 : 0
      photo.h1 = [-1e9, -1e9]
      // (Which half is whose, once: decided each frame, a pair crossing over swapped halves mid-shot.)
      photo.meLeft = oA < oB
      photo.c1 = [oA, oB, (oA + oB) / 2, 0]
      photo.b1 = bk
      // (The sun's shadow held still about the camera, reaching back up the course: following the pair, its map's
      //  centre snapped texel by texel and the whole ground jumped on single frames — the critic, round 8.)
      photo.shC.set(bk[0], groundH(bk[0], bk[1]), bk[1]); photo.shF.set(-bk[2], 0, -bk[3])
      if (photo.split) {
        const nm = photo.ghost ? 'YOUR BEST' : photo.who!.name
        $('#photo .sp .a b').textContent = photo.meLeft ? 'YOU' : nm; $('#photo .sp .b b').textContent = photo.meLeft ? nm : 'YOU'
        $('#photo').classList.add('split')
        photoCam2.copy(camera, false)
        post.split = photoCam2
      }
    }
    // (Looking back down the run, left on the track is right on screen: the halves swap so each sits on its own side.)
    // (Each follows its craft's way across the course, so it stays head-on — held where it began, a craft drifting
    //  across showed in profile in one half and head-on in the other: the critic, round 8.)
    {
      const offOf = (P: THREE.Vector3, i: number) => { const [tx, tz] = course.tangent(i); return (P.x - course.px[i]) * tz - (P.z - course.pz[i]) * tx }
      const oA = offOf(_phA, me.idx), oB = offOf(_phB, photo.ghost ? me.idx : photo.who!.idx)
      photo.c1[0] += (oA - photo.c1[0]) * 0.08; photo.c1[1] += (oB - photo.c1[1]) * 0.08; photo.c1[2] = (photo.c1[0] + photo.c1[1]) / 2
    }
    const head = (cam: THREE.PerspectiveCamera, l0: number, P: THREE.Vector3, half: number, asp: number) => {
      // (A little off its craft's way — outward of the pair, split — so nothing flies at the lens.)
      // (Inside the gate: out past its edge, a canyon's camera stood in the rock.)
      const B = photo.b1, l = THREE.MathUtils.clamp(l0 + (half > 0 ? 0 : l0 >= photo.c1[2] ? 8 : -8), -(c.half - 30), c.half - 30)
      cam.position.set(B[0] + B[3] * l, 0, B[1] - B[2] * l)
      // Up over any ground between it and its craft (FROSTLINE: an ice ridge hid the craft whole), never back down.
      let y = Math.max(P.y - 4, groundH(cam.position.x, cam.position.z)) + 6
      for (let i = 1; i < 16; i++) {
        const f = i / 16, x = cam.position.x + (P.x - cam.position.x) * f, z = cam.position.z + (P.z - cam.position.z) * f
        const need = groundH(x, z) + 2, ray = y + (P.y + 0.5 - y) * f
        if (ray < need) y += (need - ray) / (1 - f)
      }
      // (Both halves from the one height — one from high above, one at craft level, they could not be compared.)
      const k = cam === photoCam2 ? 1 : 0
      photo.h1[k] = Math.max(photo.h1[k], y); cam.position.y = photo.split ? Math.max(photo.h1[0], photo.h1[1]) : photo.h1[k]
      cam.up.set(0, 1, 0); cam.lookAt(P.x, P.y + 0.8, P.z)
      const d = Math.max(20, cam.position.distanceTo(P))
      // (The zoom: the pair — or its one craft — held across about two thirds of the frame; and up and down, DRAG's
      //  pair one high, one low: framed across alone, the high one left the frame.)
      const hf = 2 * Math.atan((half + 9) / d), vh = half > 0 ? Math.abs(_phA.y - _phB.y) / 2 + 6 : 0
      cam.fov = THREE.MathUtils.clamp(Math.max(THREE.MathUtils.radToDeg(2 * Math.atan(Math.tan(hf / 2) / asp)), THREE.MathUtils.radToDeg(2 * Math.atan(vh / 0.78 / d))), 3, 58)
      cam.aspect = asp; cam.updateProjectionMatrix()
    }
    // Its sightlines clear: no prop within ~16 m of the way from each camera 160 m toward its craft (trees, stumps and
    // plants filled whole halves of the head-on — the critic, all courses).
    const clearTo = (i: number, cam: THREE.PerspectiveCamera, P: THREE.Vector3) => {
      // (Wider and further: WHITEWATER's bank rocks, CANYON's sign and pillar still stood across a craft at 16 m.)
      const dx = P.x - cam.position.x, dz = P.z - cam.position.z, d = Math.max(1, Math.hypot(dx, dz)), k = Math.min(1, 320 / d)
      photoClear(i, cam.position.x, cam.position.z, cam.position.x + dx * k, cam.position.z + dz * k, 24)
    }
    if (photo.split) {
      const asp = asp0 * 0.5
      // Screen left: the craft on the track's right (smaller offset) — looking back, the track's right is on screen left.
      const leftIsA = photo.meLeft
      head(camera, leftIsA ? photo.c1[0] : photo.c1[1], leftIsA ? _phA : _phB, 0, asp)
      head(photoCam2, leftIsA ? photo.c1[1] : photo.c1[0], leftIsA ? _phB : _phA, 0, asp)
      clearTo(0, camera, leftIsA ? _phA : _phB); clearTo(1, photoCam2, leftIsA ? _phB : _phA)
      const dL = Math.max(0, -(leftIsA ? sA : sB)), dR = Math.max(0, -(leftIsA ? sB : sA))
      // (The one ahead marked: each held the same size, nothing else said who leads — the critic, round 11.)
      $('#photo .sp .a i').textContent = `${dL.toFixed(0)} M${dL < dR - 0.5 ? ' · AHEAD' : ''}`; $('#photo .sp .b i').textContent = `${dR.toFixed(0)} M${dR < dL - 0.5 ? ' · AHEAD' : ''}`
    } else {
      // (A pair in one lane, one behind the other: from off to the side, so the one behind shows — from between them
      //  UNDERSTORY's rival sat hidden behind you the whole shot.)
      const lane = Math.abs(photo.c1[0] - photo.c1[1]) < 12
      head(camera, photo.c1[2] + (lane ? (photo.c1[0] >= photo.c1[1] ? 1 : -1) * 22 : 0), _phM, sep * 0.5 + (lane ? 10 : 0), asp0)
      if (lane) { camera.position.y += 8; camera.lookAt(_phM.x, _phM.y + 0.8, _phM.z) }
      clearTo(0, camera, _phA); clearTo(1, camera, _phB)
    }
    return
  }
  if (post.split && !photo.stack) { post.split = null; $('#photo').classList.remove('split') }
  // Shot 2: on the line — placed and aimed once, at the cut (a still camera; planned through shot 1, below).
  if (!$('#photo').classList.contains('vcut')) {
    $('#photo').classList.remove('split')
    $('#photo').classList.add('vcut')
    planLine(c, latA, latB, true)
    if (photo.stack) {
      // Two lanes, stacked: each named at its strip's left.
      const nm = photo.ghost ? 'YOUR BEST' : photo.who!.name
      $('#photo .lanes .a').textContent = photo.nearIsA ? 'YOU' : nm; $('#photo .lanes .b').textContent = photo.nearIsA ? nm : 'YOU'
      $('#photo').classList.add('stack')
      photoCam2.copy(camera, false); post.split = photoCam2; post.splitDir = 'v'
      photoLayers(true)
    } else post.split = null
  }
  // Following them: each camera slides along the line (on it still — the line's column stays the line) and re-aims,
  // eased, to hold its craft — placed once, a craft whose way across drifted after the cut crossed at the frame's foot
  // (CANYON, round 12). Each held still once its craft is wholly over (the single camera, once both are).
  {
    planLine(c, latA, latB, false, true)
    const overA = tA > 0, overB = tB > 0
    if (!photo.stack) { if (!(overA && overB)) easePlan(photo.c2, _plan2, 0.12) }
    else {
      const nearOver = photo.nearIsA ? overA : overB, farOver = photo.nearIsA ? overB : overA
      if (!nearOver) easePlan(photo.c2, _plan2, 0.12)
      if (!farOver) easePlan(photo.c3, _plan3, 0.12)
    }
  }
  lineCam(camera, photo.c2)
  if (photo.stack) lineCam(photoCam2, photo.c3)
  // The line clear between each camera and its craft (and a little past it): a pillar, a bush, leaves there stood across
  // a craft at the moment it crossed — CANYON's printed rock, not the rival (the critic, all courses).
  {
    const lineTo = (i: number, cam: THREE.PerspectiveCamera, l: number) => {
      const lc = (cam.position.x - c.x) * nx + (cam.position.z - c.z) * nz, e = l + Math.sign(l - lc) * 10
      photoClear(i, cam.position.x, cam.position.z, c.x + nx * e, c.z + nz * e, 26)
    }
    PHOTO_CLEAR.r.set(0, 0, 0, 0)
    if (photo.stack) { lineTo(0, camera, photo.nearIsA ? latA : latB); lineTo(1, photoCam2, photo.nearIsA ? latB : latA) }
    else { const far = Math.abs(latA - photo.lc) > Math.abs(latB - photo.lc) ? latA : latB; lineTo(0, camera, far) }
  }
  at(0, photo.mid, _phW); _phW.y = photo.baseY + 1; _phW.project(camera)
  ;($('#photo .vline') as HTMLElement).style.left = `${((_phW.x + 1) * 50).toFixed(2)}%`
  // The print's column: the line's own pixels, from the leader's nose ~30 m out until the other is wholly over.
  photo.scanX = (_phW.x + 1) / 2
  photo.scanning = photo.pr < 0 && photo.sLead > -30 && photo.tTrail <= 9
  // Each craft's row as it crosses (for the print's crop), through the camera holding it, as a share of the frame.
  const rowOf = (P: THREE.Vector3, isA: boolean) => {
    if (!photo.stack) { _phW.copy(P).project(camera); return (_phW.y + 1) / 2 }
    const near = photo.nearIsA === isA
    _phW.copy(P).project(near ? camera : photoCam2)
    return (near ? 0 : 0.5) + (_phW.y + 1) / 4
  }
  if (sA >= 0 && tA <= 0) photo.rowA = rowOf(_phA, true)
  if (sB >= 0 && tB <= 0) photo.rowB = rowOf(_phB, false)
}
/** The pending results card (resultsSoon's), for the photo finish to bring on the moment it ends. */
let resultsGo: (() => void) | null = null
function resultsSoon(): void {
  const id = runId
  let done = false
  // (Not while paused: Esc just past the line paused, the card then opened under the pause and the next Esc threw it away
  //  — the bug hunt. It waits for the resume.)
  const go = () => { if (id !== runId || done) return; if (photo.on || paused) { setTimeout(go, 250); return } done = true; resultsGo = null; showResults() }
  resultsGo = go
  setTimeout(go, 3200)
  // NEXT COURSE's world boots from just after the line, not 1.5 s after the card: pressed the moment the card came up
  // (3.2 s after the line), it met a cold load and its card — "clicking next race lags", the user, 2026-12-26. Held while a
  // photo finish's slow-mo plays (its stutter there would show); showResults asks again, harmlessly, if this didn't run.
  const nx = COURSES[nextRaceIdx(course.def)]
  if (nx && nx !== course.def && !course.def.air?.model) {
    const ask = () => { if (id !== runId || mode !== 'race') return; if (photo.on || paused) { setTimeout(ask, 250); return } prewarm(nx.id) }
    setTimeout(ask, 800)
  }
}
function showResults(): void {
  if (mode !== 'race') return
  overlay = true
  // (For the menu's NEXT: the course after this one.)
  if (!runIsReplay) try { localStorage.setItem('dbu-lastraced', course.def.id) } catch { /* blocked */ }
  // NEXT COURSE boots now, behind the results: pressing it is a cross-fade, not a load.
  // (RE-ENTRY: once your roll-out has stopped — booting it mid-landing stuttered the roll-out, frame gaps to ~220 ms: the
  //  code critic.)
  { const nx = COURSES[nextRaceIdx(course.def)]
    if (nx && nx !== course.def) {
      // (Once the card has settled, ~1.5 s: booted as it came up, its first frames hitched — the code critic, BLACK ICE round 3.)
      // (Where worlds can't boot behind the one on screen — Zen — it boots all the same, this world's picture behind the card
      //  held still meanwhile (as a course picked from the menu does): NEXT COURSE is then a cross-fade, not a second's load
      //  — "clicking next race lags", the user, 2026-12-26. Anything else on the card lets it go: leaveResults.)
      if (!course.def.air?.model) { const id = runId; setTimeout(() => { if (id === runId && mode === 'race' && overlay) prewarm(nx.id, false, undefined, !bgBootOk()) }, bgBootOk() ? 1500 : 700) }
      else { const id = runId, t0 = performance.now(); const go = () => { if (id !== runId || mode !== 'race') return; if (flight.speed < 5 || performance.now() - t0 > 12000) prewarm(nx.id); else setTimeout(go, 250) }; go() }
    }
  }
  // Best time per course.
  const me0 = race.racers[0]
  let newBest = false
  // (Buried by the avalanche: out of the race — no time, no best, no medal.)
  const buriedMe = me0.buried !== undefined
  if (buriedMe) caughtSeen = true
  if (me0.finished && !buriedMe && !runIsReplay) {
    const b = bestOf(course.def.id)
    if (b === null || me0.finishTime < b) { newBest = true; try { localStorage.setItem(bestKey(course.def.id), String(me0.finishTime)) } catch { /* blocked */ } }
    // Your best run is the ghost from the next race on (any mode).
    if (newBest || !loadGhost()) { saveGhost(); saveInputs() }
  }
  $('#over-h').textContent = runIsReplay ? 'REPLAY' : buriedMe ? caughtWord() : tiedOf(me0) ? `TIED FOR ${ord(placeOf(me0))}` : `${ord(placeOf(me0))} PLACE`
  const md = me0.finished && !buriedMe && !runIsReplay ? medalOf(course.def, me0.finishTime, race.aiBoost) : 0, [mg, ms, mb] = medals(course.def, race.aiBoost)
  // (Kept: the course list shows the best medal ever earned there, whatever the level.)
  if (md > 0) try { const was = +(localStorage.getItem('dbu-medal-' + course.def.id) ?? 0); if (md > was) localStorage.setItem('dbu-medal-' + course.def.id, String(md)) } catch { /* blocked */ }
  // (A stat strip, the designer's pass: TIME · TOP SPEED · MEDAL · the next medal and how far short of it — the old
  //  one-line sentence read as a paragraph.)
  const rsCell = (l: string, v: string) => `<div><small>${l}</small><b>${v}</b></div>`
  const nextT = md === 3 ? 0 : [mb, ms, mg][md], short = me0.finished ? me0.finishTime - nextT : 0
  const next = md === 3 ? '' : rsCell(`NEXT · ${['BRONZE', 'SILVER', 'GOLD'][md]}`, `${fmtLap(nextT)}${short > 0 ? `<i>${short.toFixed(3)} S SHORT</i>` : ''}`)
  $('#over-stats').innerHTML = `<div class="crs">${course.def.name} · ${lineKm(course.def)} KM</div><div class="rs">${rsCell('TIME', fmtLap(race.racers[0].finishTime) + (newBest ? '<em class="nb">NEW BEST</em>' : ''))}${rsCell('TOP SPEED', `MACH ${Math.max(runTop, player.topMach).toFixed(2)}`)}${rsCell('MEDAL', md ? medalSvg(md, 20) + ['', 'BRONZE', 'SILVER', 'GOLD'][md] : 'NONE')}${next}</div>`
  // A replay is watched, not raced: no medal line, just that it doesn't count.
  if (runIsReplay) $('#over-stats').innerHTML = `${course.def.name} · ${lineKm(course.def)} KM IN ${fmtLap(race.racers[0].finishTime)} · TOP SPEED MACH ${Math.max(runTop, player.topMach).toFixed(2)}<br/>REPLAY · NOT COUNTED`
  else if (buriedMe && course.def.chase) $('#over-stats').innerHTML = `${course.def.name} · CAUGHT AT ${fmtLap(me0.buried!)} · ${(race.toGo(me0) / 1000).toFixed(1)} KM TO GO · TOP SPEED MACH ${Math.max(runTop, player.topMach).toFixed(2)}<br/>OUTRUN THE TRAIN TO THE TERMINUS`
  else if (buriedMe) $('#over-stats').innerHTML = `${course.def.name} · THE AVALANCHE TOOK YOU ${(race.arcOf(me0) / 1000).toFixed(1)} KM DOWN, AT ${fmtLap(me0.buried!)} · TOP SPEED MACH ${Math.max(runTop, player.topMach).toFixed(2)}<br/>STAY AHEAD OF THE SNOW · ${course.def.km} KM TO THE SHELF`
  // (BULLET LINE, MIRROR BAY: who won, you or the train — and by how much.)
  else if (me0.finished && race.pacer && course.def.train) {
    const P = race.pacer, fin = (course.finishI - course.startI) * 40, name = course.def.train.pace ? 'MAGLEV' : 'EXPRESS'
    const its = race.pacerDone ?? race.clock + (fin - P.s) / Math.max(1, P.v), d = its - me0.finishTime
    $('#over-stats').innerHTML += `<div class="crs" style="margin-top:14px">${d >= 0 ? `YOU BEAT THE ${name} BY ${d.toFixed(1)} S` : `THE ${name} BEAT YOU BY ${(-d).toFixed(1)} S`}</div>`
  }
  ;($('#over-h') as HTMLElement).style.color = buriedMe && course.def.chase ? '#ff5a46' : ''
  resultsOpen = true
  renderResults()
  ;($('#dl-inputs') as HTMLAnchorElement).hidden = !me0.finished || buriedMe || inputRec.length < 3
  $('#b-again').textContent = 'RACE AGAIN'; ($('#b-next') as HTMLElement).hidden = false; $('#over').classList.remove('huntover'); bigBtn('#b-next')
  $('#b-menu').textContent = 'MENU'; delete ($('#over .btns') as HTMLElement).dataset.pt
  // (H goes to the menu where this page can't hold a hunt — a mountain's, ORBIT's, an air race's: said so.)
  $('#over .go').innerHTML = `<span class="kc">ENTER</span>NEXT <span class="kc">R</span>RACE AGAIN <span class="kc">H</span>${course.def.mountain || IN_SYSTEM || race.isAir ? 'MENU' : 'HUNT'} <span class="kc">ESC</span>${buriedMe ? 'WATCH' : 'KEEP FLYING'}`
  // (RE-ENTRY: the card docked right — the rest camera's slow arc round your craft on the runway is the payoff, and the
  //  centred card hid it completely — the art critic, round 3b.)
  $('#over').classList.toggle('side', !!course.def.air?.model)
  $('#over').classList.remove('hide')
  OUI?.results(me0.finished && !buriedMe && !net ? { id: runId, replay: runIsReplay } : null)
}
function showHuntOver(won = false): void {
  if (mode !== 'hunt') return
  overlay = true
  let best = 0
  try { best = +(localStorage.getItem('dbu-hunt-best') ?? 0) } catch { /* blocked */ }
  const newBest = score > best
  if (newBest) try { localStorage.setItem('dbu-hunt-best', String(score)) } catch { /* blocked */ }
  $('#over-h').textContent = won ? 'HUNT COMPLETE' : 'SIGNAL LOST'
  $('#over-stats').innerHTML = `SCORE ${score}${newBest ? ' · <b style="color:#ffb070">NEW BEST</b>' : ` · BEST ${Math.max(best, score)}`}<br/>WAVE ${Math.min(huntWave, HUNT_WAVES.length)} / ${HUNT_WAVES.length} · ${kills} DOWN<br/>TOP SPEED MACH ${Math.max(runTop, flight.topMach).toFixed(2)} · TIME ${fmtTime(runTime)}`
  $('#res').innerHTML = ''; resHtml = ''; resultsOpen = false
  ;($('#dl-inputs') as HTMLAnchorElement).hidden = true
  $('#over .go').innerHTML = '<span class="kc">R</span>HUNT AGAIN <span class="kc">ENTER</span>RACE'
  // (Its own buttons: RACE AGAIN restarted the hunt and NEXT COURSE left it for a race elsewhere — the bug hunt.)
  $('#b-again').textContent = 'HUNT AGAIN'; ($('#b-next') as HTMLElement).hidden = true; $('#over').classList.add('huntover'); bigBtn('#b-again')
  $('#b-menu').textContent = 'MENU'; delete ($('#over .btns') as HTMLElement).dataset.pt
  OUI?.results(null)
  $('#over').classList.remove('hide')
}

function resetVisuals(): void {
  fx.clear()
  for (const v of visuals.values()) { for (const t of [...v.trail, ...v.vapour]) t.reset(); v.craft.root.visible = true }
}

// Top speed over the whole run (player.topMach resets with each respawn after a crash).
let runTop = 0
let driftLvl = 0
let secK = 0, pinUntil = 0
// ── race sub-modes: RACE (the field), TIME TRIAL (alone, against a ghost of your best), DUEL ──
let subMode: 'race' | 'trial' | 'duel' = (() => { try { const m = localStorage.getItem('dbu-sub'); return m === 'trial' || m === 'duel' ? m : 'race' } catch { return 'race' } })()
for (const b of $('#title').querySelectorAll<HTMLButtonElement>('#submodes button')) {
  b.classList.toggle('on', b.dataset.sub === subMode)
  b.onclick = () => {
    subMode = b.dataset.sub as typeof subMode
    try { localStorage.setItem('dbu-sub', subMode) } catch { /* blocked */ }
    for (const x of $('#title').querySelectorAll<HTMLButtonElement>('#submodes button')) x.classList.toggle('on', x === b)
    syncRivals()
  }
}
// RIVALS: on the race menu, under the mode (it was buried in settings) — hidden for TIME TRIAL, which has
// none; DUEL's rival scales with it. Remembered (and carried over from where settings kept it).
{
  let v = '0'
  try {
    const own = localStorage.getItem('dbu-rivals')
    if (own !== null) v = own
    else { const old = JSON.parse(localStorage.getItem('dbu-settings') || 'null') as Record<string, string> | null; if (old?.rivals !== undefined) v = String(old.rivals) }
  } catch { /* fresh */ }
  const btns = [...$('#title').querySelectorAll<HTMLButtonElement>('#rivalpick button')]
  if (!btns.some((b) => b.dataset.v === v)) v = '0'
  const pick = (val: string) => {
    race.aiBoost = +val
    for (const b of btns) { b.classList.toggle('on', b.dataset.v === val); b.setAttribute('aria-checked', String(b.dataset.v === val)) }
  }
  // (The course card's gold time follows the level: medals scale with it.)
  for (const b of btns) b.onclick = () => { pick(b.dataset.v!); try { localStorage.setItem('dbu-rivals', b.dataset.v!) } catch { /* blocked */ } if (mode === 'title') showCourse() }
  pick(v)
}
function syncRivals(): void { for (const e of $('#title').querySelectorAll<HTMLElement>('.rivals-only')) e.style.display = subMode === 'trial' ? 'none' : ''; primeRogue() }
/** DUEL at IMPOSSIBLE races ROGUE — the no-rules optimal run (tools/rollout.mjs MODE=rogue), replayed —
 *  on courses that have one: fetched ahead, when DUEL is picked (it only counts if here by the start). */
let rogueFor = ''
function primeRogue(): void {
  if (subMode !== 'duel' || rogueFor === course.def.id) return
  const id = rogueFor = course.def.id
  race.rogue = null
  void fetch(`${import.meta.env.BASE_URL}lines/${id}-rogue.json`).then((r) => (r.ok ? r.json() : null)).then((j: { pose?: number[] } | null) => {
    if (rogueFor === id && j?.pose && j.pose.length >= 12 && j.pose.every(Number.isFinite)) race.rogue = new Float32Array(j.pose)
  }).catch(() => { /* none: the usual IMPOSSIBLE rival */ })
}
syncRivals()
/** Your best run's ghost on this course (every race mode): every other sim step (x, y, z, heading, bank, pitch). */
const GHOST_N = 6
let ghostRec: number[] = []
/** The run's inputs (3 floats a step, from the grid) — saved with your best; a replay feeds them back. */
let inputRec: number[] = []
/** Online (src/onlineui.ts): the race clock (s, penalties in) as each gate was passed — [k] at `passed` = k, [1] the start
 *  line … [K] the finish (its own sub-tick time); a gate skipped in a step shares that step's time. Recorded the same way
 *  for your run and for a ghost's bake (recGates, after each sim step), so the split under TIME, the splits posted
 *  ("where you lose time") and the results' sectors are the same numbers. Not kept offline (no OUI). */
let gateRec: number[] = []
function recGates(): void {
  if (!OUI) return
  const me = race.racers[0]
  for (let k = Math.max(1, gateRec.length); k <= me.passed; k++) gateRec[k] = k === race.K && me.finished ? me.finishTime : race.clock + me.penalty
}
/** A run's gate times (gateRec) as the splits it posts: whole ms at each gate, the start line to the finish — the finish
 *  the run's time to the ms (the board's) — or null if a gate is missing. */
function splitsOf(g: number[], timeS: number): number[] | null {
  if (g.length !== race.K + 1) return null
  const out: number[] = []
  for (let k = 1; k <= race.K; k++) { const v = g[k]; if (typeof v !== 'number' || !Number.isFinite(v)) return null; out.push(k === race.K ? Math.round(timeS * 1000) : Math.round(v * 1000)) }
  return out
}
let replayIn: Float32Array | null = null
// ── replay files: save a finished run's inputs; load any run's inputs (yours, a friend's, an optimiser's)
//    and watch it played back — the input display (bottom right) shows every press ──
/** Steps this run's recording spent on the grid (a normal start ~180; a skipped countdown 1–2). */
let gridRec = 0
/** This race is a replay (a loaded file, your best, a test): watched, not raced — it sets no best time, ghost or medal. */
let runIsReplay = false
type ReplayFile = { game?: string; v?: number; course: string; sub?: 'race' | 'trial' | 'duel'; rivals?: string; assist?: number; engine?: string; countdown?: boolean; grid?: number; time?: number | null; steps: number[][] }
/** The browser engine a run was recorded in: their maths differ in the last digits, so a run drifts in another. */
const ENGINE = /Firefox\//.test(navigator.userAgent) ? 'firefox' : /AppleWebKit/.test(navigator.userAgent) && !/Chrome\//.test(navigator.userAgent) ? 'safari' : 'chromium'
function downloadRun(): string {
  const steps: number[][] = []
  for (let i = 0; i + 2 < inputRec.length; i += 3) steps.push([inputRec[i], inputRec[i + 1], inputRec[i + 2]])
  const me = race.racers[0]
  const file: ReplayFile = { game: 'dbu-inputs', v: 1, course: course.def.id, sub: subMode, rivals: String(race.aiBoost), assist: player.assist, engine: ENGINE, countdown: gridRec > 30, grid: race.gridLen, time: me.finished ? +me.finishTime.toFixed(3) : null, steps }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([JSON.stringify(file)], { type: 'application/json' }))
  // (Online: the time as it reads — dbu-frostline-1m18.452s.json, not 78_45s.)
  a.download = OUI ? `dbu-${course.def.id}-${me.finished ? `${Math.floor(me.finishTime / 60) ? `${Math.floor(me.finishTime / 60)}m` : ''}${(me.finishTime % 60).toFixed(3).padStart(6, '0')}s` : 'run'}.json`
    : `dbu-${course.def.id}-${me.finished ? me.finishTime.toFixed(2).replace('.', '_') + 's' : 'run'}.json`
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(a.href), 4000)
  return a.download
}
/** Online: SAVE INPUTS said what it did — the file, and where it plays (it saved in silence: the critic). */
let inputsToastT = 0
function inputsToast(file: string): void {
  let t = document.getElementById('itoast')
  if (!t) { t = document.createElement('div'); t.id = 'itoast'; t.setAttribute('role', 'status'); document.body.appendChild(t) }
  t.innerHTML = `<b>Inputs saved</b><i>${file.replace(/[<>&"']/g, '')}</i><small>Settings · Replay a run · Load file plays it</small>`
  t.classList.add('on')
  clearTimeout(inputsToastT); inputsToastT = window.setTimeout(() => t!.classList.remove('on'), 3600)
}
/** A short line under the LOAD FILE button (the settings screen is where the file was picked). */
function replayNote(t: string): void { const b = $('#replayload'); b.textContent = t; setTimeout(() => { b.textContent = 'LOAD FILE' }, 2500) }
/** A file that can be played: a known course and whole steps of three finite numbers. */
function readReplay(j: unknown): ReplayFile | null {
  const r = j as ReplayFile
  if (!r || typeof r.course !== 'string' || !COURSES.some((c) => c.id === r.course) || !Array.isArray(r.steps) || r.steps.length < 2) return null
  if (!r.steps.every((q) => Array.isArray(q) && q.length === 3 && q.every(Number.isFinite))) return null
  return r
}
let replayRestore: { sub: typeof subMode; boost: number } | null = null, replayStarting = false
function restoreAfterReplay(): void { if (!replayRestore || replayStarting) return; subMode = replayRestore.sub; race.aiBoost = replayRestore.boost; replayRestore = null }
function startReplay(r: ReplayFile): void {
  if (paused) setPaused(false)
  // As it was recorded: the same mode and rivals (other racers change the race), from the grid — or, for an
  // optimiser's file (no countdown), from the start straight away.
  // (Yours back with your next race or the menu: kept, RACE AGAIN after a DUEL / IMPOSSIBLE replay ran DUEL / IMPOSSIBLE
  //  while the menu said RACE / NORMAL — the code critic.)
  replayRestore ??= { sub: subMode, boost: race.aiBoost }
  subMode = r.sub === 'race' || r.sub === 'duel' ? r.sub : 'trial'
  if (r.rivals !== undefined && Number.isFinite(+r.rivals)) race.aiBoost = +r.rivals
  replayStarting = true
  startRace()
  replayStarting = false
  // Its steering assist (it changes the physics); your own comes back with your next race.
  if (typeof r.assist === 'number' && Number.isFinite(r.assist)) { player.assist = r.assist; if ([...assistSel.options].some((o) => +o.value === r.assist)) assistSel.value = String(r.assist) }
  // (Loaded from SETTINGS: the panel closes so the replay can be watched.)
  if (!$('#pause').classList.contains('hide')) $('#p-close').click()
  replayIn = new Float32Array(r.steps.flat()); replayAt = 0; runIsReplay = true
  if (r.engine && r.engine !== ENGINE) setTimeout(() => warn('REPLAY MAY DRIFT', `RECORDED IN ${r.engine === 'firefox' ? 'FIREFOX' : r.engine === 'safari' ? 'SAFARI' : 'CHROME'}: THIS BROWSER'S MATHS DIFFERS`), 600)
  else if (r.game === 'dbu-inputs' && r.assist === undefined) setTimeout(() => warn('REPLAY MAY DRIFT', 'AN OLDER FILE: ITS STEERING ASSIST WAS NOT SAVED'), 600)
  // (The grid as long as it was: AVALANCHE's intro is shorter on a restart, and the inputs count its steps.)
  if (typeof r.grid === 'number' && r.grid > 0 && r.grid < 30) race.countdown = race.gridLen = r.grid
  if (r.countdown === false || (r.game !== 'dbu-inputs' && r.countdown === undefined)) race.countdown = 0.01
}
/** Load a replay: on this course it starts now; on another, the game switches course and starts it there. */
function playReplay(r: ReplayFile): void {
  if (r.course === course.def.id) { startReplay(r); return }
  try { sessionStorage.setItem('dbu-replay', JSON.stringify(r)) } catch { replayNote('TOO LARGE TO CARRY TO ITS COURSE'); return }
  if (paused) setPaused(false)
  swapTo(r.course, false)
}
const stepCtl: import('./player').Controls = { steer: 0, strafe: 0, boost: false, burner: false, brake: false }
let replayAt = 0
const unb64 = (s: string) => { const bin = atob(s), u8 = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i); return u8 }
// (Kept in IndexedDB — src/store.ts — and held in memory for this course from boot: loads and saves are
// synchronous for the game, the disk catches up.)
let inputsMem: Float32Array | null = null
function saveInputs(): void { inputsMem = new Float32Array(inputRec); void idbSet('inputs-' + course.def.id, inputsMem.slice().buffer) }
function loadInputs(): Float32Array | null { return inputsMem && inputsMem.length >= 3 && inputsMem.length % 3 === 0 ? inputsMem : null }
let ghostPlay: Float32Array | null = null
let ghostStep = 0
const ghostKey = () => 'dbu-ghost-' + course.def.id
let ghostMem: Float32Array | null = null
/** A recording the ghost can be drawn from: whole samples, at least two, every number finite. (A short or
 *  damaged one read past its ends: NaN positions, into the trails and the bloom — black frames, errors.) */
function validGhost(a: Float32Array | null): Float32Array | null {
  if (!a || a.length < GHOST_N * 2 || a.length % GHOST_N !== 0) return null
  for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) return null
  return a
}
function loadGhost(): Float32Array | null { return ghostMem }
function saveGhost(): void {
  const a = validGhost(new Float32Array(ghostRec))
  if (!a) return
  ghostMem = a
  void idbSet(ghostKey(), a.slice().buffer)
}
// This course's recordings into memory at boot; any left in localStorage (older builds) moved across once
// and removed — they had filled Zen's ~5 MB there, and every later save (best times too) failed.
void (async () => {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i)
      if (!k || !(k.startsWith('dbu-ghost-') || k.startsWith('dbu-inputs-'))) continue
      const v = localStorage.getItem(k)
      // (Removed only once IndexedDB has it — a private window may refuse it, and the run would be lost.)
      let saved = !v
      if (v) { try { saved = await idbSet(k.startsWith('dbu-ghost-') ? k : 'inputs-' + k.slice('dbu-inputs-'.length), unb64(v).buffer) } catch { saved = true /* undecodable: nothing to keep */ } }
      if (saved) localStorage.removeItem(k)
    }
  } catch { /* storage blocked */ }
  const g = await idbGet(ghostKey()), inp = await idbGet('inputs-' + course.def.id)
  if (!ghostMem) ghostMem = g && g.byteLength % 4 === 0 ? validGhost(new Float32Array(g)) : null
  if (!inputsMem && inp && inp.byteLength % 4 === 0) { const a = new Float32Array(inp); if (a.every(Number.isFinite)) inputsMem = a }
})()

function startRace(): void {
  leaveMoment()
  // (A fresh replay record for the new race.)
  rbuf.reset(race.racers.length); rbufPs = race.racers.map((r) => r.p)
  watchCine = null
  if (netWatching) { netWatching = false; document.body.classList.remove('watching'); if (forced === NO_CONTROL) forced = null }
  restoreAfterReplay()
  photoEnd(); photo.done = false; keptFlying = false; backReq = false
  // (Each racer's nose, from its model: the finish is timed there — race.ts.)
  for (const r of race.racers) { const v = visuals.get(r.p); r.nose = v ? v.craft.nose() : 0 }
  // (SKYWAY: its deck is the ground while you race it — terrain.ts DECK.)
  DECK.on = course.def.id === 'skyway'
  DECK.trunk = course.def.id === 'lasttrain'
  chaseHorned = false; caughtSeen = false; deathCam.set = false
  runId++
  // (A restart — from a race, not the menu: AVALANCHE's intro cut short.)
  const restart = mode === 'race'
  // Your steering assist (a replay may have flown with its own) — and the menu shows it again.
  player.assist = assistPick; assistSel.value = String(assistPick)
  ;(document.activeElement as HTMLElement | null)?.blur?.() // (see Input: a focused START restarted the run on Space)
  freeOff()
  world.courseOn = true; course.group.visible = true
  missedCount = 0
  document.body.classList.remove('flying')
  rings.hide()
  rounds.clear(); missiles.reset(); darts.clear()
  for (const id of ['#aimring', '#velmark']) $(id).style.display = 'none'
  applyPending()
  runTop = 0; secK = 0; pinUntil = 0
  player.noCollide = false
  player.announce = true
  spectate = false
  wreckage.clear()
  clearCrashMarks()
  sound.start()
  sound.revive()
  mode = 'race'
  flight.huntRules = false
  // (A race's rules: rock spares only a slow touch, a spin at speed can trip into a crash — src/player.ts.)
  for (const r of race.racers) r.p.raceRules = true
  overlay = false
  combat.enabled = false
  combat.reset()
  primeRogue()
  race.setMode(subMode)
  if (netLobby) netApply(netLobby); else if (net) netEnd()
  // The racers left out of this race: their crafts hidden (nothing draws them any more).
  for (const r of race.all) if (!race.racers.includes(r)) { const v = visuals.get(r.p)!; v.craft.root.visible = false; for (const t of v.trail) t.reset() }
  race.reset(restart)
  resetVisuals()
  // (A replay's inputs end with it: they were only cleared once used up, so restarting — or starting a new race
  //  — before then played the loaded file again from the top. Replays set their inputs after this.)
  replayIn = null; forced = null
  ghostRec = []; ghostStep = 0; inputRec = []; gateRec = []; gridRec = 0; replayAt = 0; runIsReplay = false
  ghostPlay = settings.ghost ? loadGhost() : null
  // Online, TIME TRIAL: the ghost picked off the board (baked before the start), raced in your best's place; the run gets
  // its token for the board (not a replay — set just after this returns — nor a party race, nor a ghost's bake).
  OUI?.raceEnd()
  const og = OUI && !baking && onlineGhost && onlineGhost.info.course === course.def.id && subMode === 'trial' ? onlineGhost : null
  if (og) ghostPlay = og.baked.pose
  // (Online: the ghost in its runner's ship and paint — your best's in yours.)
  if (OUI && !baking) ghostLook(og ? og.info.ship : null)
  if (OUI) { const span = ghostTag.querySelector('span'); if (span) span.textContent = og ? og.info.name.replace(/#\d{1,5}$/, '') : 'GHOST · BEST'; ghostTag.classList.toggle('og', !!og); document.body.classList.toggle('ogtt', subMode === 'trial') }
  if (OUI && !baking) { const id = runId, oui = OUI; queueMicrotask(() => { if (id === runId && !runIsReplay && mode === 'race' && !net) oui.raceStart(id, course.def.id, subMode, shipCode(MODELS[shipPick], Math.max(0, BODY_COLORS.indexOf(myPaint.body)), Math.max(0, TRIM_COLORS.indexOf(myPaint.trim))), og) }) }
  if (settings.line || settings.lineAhead) raceLine.load(course.def.id)
  { const v = visuals.get(ghostP)!; v.craft.root.visible = false; for (const t of v.trail) t.reset() }
  for (const r of race.racers) visuals.get(r.p)!.lastDust.copy(r.p.pos)
  cam.snap(player.heading)
  // An ORBIT race: your craft flies (orbit rules, nothing of FREE ROAM's or HUNT's), the flight camera.
  if (race.isAir) {
    flight.huntRules = false; flight.sandbox = false; flight.unbound = false; flight.cruise = 0; flight.orbitRules = true
    flight.invincible = false; flight.ghost = 0
    fcam.snap()
  }
  document.body.classList.toggle('orbitrace', race.isAir)
  runTime = 0
  damageFlash = 0
  slowmoT = 0; sound.slowmo(0)
  wrongT = offT = 0; heatAhead = false
  if (machDim) { machDim = false; $('#mach').classList.remove('under') }
  $('#title').classList.add('hide')
  leaveResults()
  $('#over').classList.add('hide')
  document.body.classList.toggle('world-lava', BIOME === 'lava'); document.body.classList.add('playing', 'racing')
  hud.classList.add('on')
  raceEl.classList.add('on')
  standEl.classList.add('on')
  mini.classList.add('on')
  scoreEl.style.display = 'none'
  reticle.style.display = 'none'
  showHints(race.isAir ? 'orbit' : 'race', 12)
}

function startHunt(): void {
  leaveMoment()
  runId++
  ;(document.activeElement as HTMLElement | null)?.blur?.() // (see Input: a focused START restarted the run on Space)
  freeOff()
  DECK.on = false; DECK.trunk = false
  // (The gorge's land is ground in the air too: its massif, its plateaus.)
  if (canyon) flight.ground = (x, z) => world.surfaceAt(x, z, flight.pos.y)
  applyPending()
  runTop = 0
  player.noCollide = false
  player.announce = true
  player.maxMach = CFG.speed.boostMach
  spectate = false
  wreckage.clear()
  clearCrashMarks()
  sound.start()
  sound.revive()
  mode = 'hunt'
  flight.huntRules = true
  player.raceRules = false
  overlay = false
  frostAhead()
  player.reset()
  combat.reset()
  // Phase 1 of the flight rework: free flight through rings; the drones come back as phase 2.
  combat.enabled = false
  // The open world: no course, no course-placed landforms (see World.courseRocks).
  world.courseOn = false; course.group.visible = false
  // Up in clear air, away from the start line (see huntSpawn), with a moment's grace.
  huntSpawn(player.pos.x, player.pos.z, player.heading)
  flight.ghost = 2
  flight.syncTo(player)
  fcam.snap()
  // (The rings were phase 1's sandbox; the hunt is the waves now. tools/flight.mjs still lays them.)
  rings.hide()
  rings.passed = 0; rings.missed = 0; rings.sets = 0
  rounds.clear(); cannon.reset(); missiles.reset(); darts.clear(); waveT = 3; huntWave = 0; kills = 0; huntDone = false; craftLeft = 3; chain = 1; chainT = 0; waveAge = 0; huntLost = false; huntNextReq = false; huntWreck = null; cam.endCrash()
  showHints('hunt', 14)
  document.body.classList.add('flying')
  resetVisuals()
  for (const r of race.racers) if (r.ai) visuals.get(r.p)!.craft.root.visible = false
  visuals.get(player)!.lastDust.copy(player.pos)
  cam.snap(player.heading)
  runTime = 0
  score = 0
  damageFlash = 0
  slowmoT = 0; sound.slowmo(0)
  $('#title').classList.add('hide')
  leaveResults()
  $('#over').classList.add('hide')
  document.body.classList.add('playing'); document.body.classList.remove('racing')
  hud.classList.add('on')
  raceEl.classList.remove('on')
  standEl.classList.remove('on')
  mini.classList.remove('on')
  scoreEl.style.display = ''
  reticle.style.display = ''
  player.speed = 0.6 * MACH
  shake(0.5)
  sound.boostKick()
}

// ───────────────────────── free roam ─────────────────────────
// No race, no clock: ride up the rocks (a crest only hops you), take off (Space, or off a real drop) and
// fly, touch down anywhere to drive on — a big healing hull takes the hard hits (freeGround, freeRock). The hover craft (Player) on the ground, the FlightCraft in the air; the
// handover keeps position and velocity, and the camera and the hull's attitude blend across it.
let freeAir = false, freeAirT = 0
// FREE ROAM's damage (see freeGround / freeRock): a big hull that heals, so ordinary flying never hurts
// and only a real mistake — nose straight into the ground, a mountain head-on at speed — ends in fire.
const FREE_HULL = 300
let freeHull = FREE_HULL, freeSinceHit = 9
/** Grace after a respawn: nothing hurts (s). */
let freeGhost = 0
/** Wrecked: the fireball, then a respawn when this runs out (s). */
let freeWreckT = 0
/** The worst rock contact this step (the flight reports it; handled after its step). */
let freeRockHit = 0
const freeRockN = new THREE.Vector3()
/** After an automatic handover: the nose eases into a glide until Space or C. */
let freeAuto = false
/** Just handed over from ORBIT, still coming down from space (the cruise carries you to 60 km). */
let arriving = false
const worldName = () => PLANETS.find((p) => p.biome === BIOME)?.name ?? WORLDS.find((w) => w.id === BIOME)?.name ?? ''
const FREE_GLIDE = -0.07 // (−4°)
/** Where a wreck respawns: the last place you were flying or driving clear and unhurt. */
const freeSafe = { x: 0, z: 0, h: 0, ok: false }
let freeSafeT = 0, freeCloseCool = 0, freeLow = false, freeNearRock = false
/** One grinding cue at a time along a face (s): the contact fires every step. */
let freeGrindCool = 0
/** Tests: the last impacts (what, how hard). */
const freeEvents: { t: number; k: string; v: number; g?: number; auto: boolean; air: boolean }[] = []
const freeEvent = (k: string, v: number, g?: number) => { freeEvents.push({ t: +runTime.toFixed(2), k, v: Math.round(v), g: g === undefined ? undefined : Math.round(g * 57.3), auto: freeAuto, air: freeAir }); if (freeEvents.length > 30) freeEvents.shift() }
let camBlend = 0, landBlend = 0
const camFromOff = new THREE.Vector3(), camFromQ = new THREE.Quaternion()
const landQ = new THREE.Quaternion(), landTmpQ = new THREE.Quaternion()
const FREE_HINTS = ['<b>W · SHIFT</b>THROTTLE · BURNER (GROUND AND AIR)', '<b>A D · S</b>STEER · BRAKE', '<b>SPACE · C</b>NOSE UP · NOSE DOWN (IT HOLDS WHERE YOU POINT IT)', '<b>A D · Q E</b>TURN · ROLL (THE CRAFT BANKS ITSELF)', '<b>TO SPACE</b>NOSE UP, HOLD SHIFT · CLIMB OUT TO THE STAR SYSTEM', '<b>HULL</b>ROCKS AND SOFT LANDINGS ARE SAFE · HEAD-ON AT SPEED WRECKS', '<b>BEAMS</b>CRYSTAL TRAILS · TAKE ALL FIVE'].map((h) => `<div>${h}</div>`).join('')
function camBlendStart(): void { camFromOff.subVectors(camera.position, renderPos); camFromQ.copy(camera.quaternion); camBlend = 1 }
/** AVALANCHE's intro is on (the grid, before the count): its shot, then the swing round behind you. */
let avIntro = false
/** LAST TRAIN: its horn sounded in this grid's intro. */
let chaseHorned = false
/** BULLET LINE: the express still ahead of you (its passing is flashed once). */
let expressAhead = true
/** The snow bar's last fill (%). */
let avalK = -1
const _ip = new THREE.Vector3(), _id = new THREE.Vector3(), _id2 = new THREE.Vector3(), _idC = new THREE.Vector3()
const _iCc = new THREE.Vector3(), _iQc = new THREE.Quaternion(), _iL = [0, 0, 0, 0]
const ease3 = (k: number) => k * k * (3 - 2 * k)
/** AVALANCHE's intro shot `k` (0 … 1) into it: where the camera is (_ip), the way it looks (_id), its lens (_ifov).
 *  First a long lens from 380 m in front of the grid, 70 m up, on the snow breaking away under the cornice and pouring
 *  down the headwall; then (from halfway) down over the field to your ship, nose-on, the lens widening as it comes —
 *  the snow held large behind. (It ends 28 m in front of you and 16 m outside the grid: the rival 45 m ahead in your
 *  column stood in the picture at 64 m.) */
function avalShotPose(k: number, P: THREE.Vector3, fx: number, fz: number): void {
  if (course.def.chase) { chaseShotPose(k, P, fx, fz); return }
  const b = ease3(THREE.MathUtils.smoothstep(k, 0.5, 1))
  // (Outside: on your side of the course's line.)
  const c0 = course.cps[0], out = Math.sign((P.x - c0.x) * fz - (P.z - c0.z) * fx) || 1
  const D = THREE.MathUtils.lerp(380 - 50 * k, 28, b), H = THREE.MathUtils.lerp(70, 3.5, b), S = THREE.MathUtils.lerp(-90 + 40 * k, 16, b) * out
  _ip.set(P.x + fx * D + fz * S, 0, P.z + fz * D - fx * S)
  _ip.y = Math.max(P.y + H, groundH(_ip.x, _ip.z) + H * 0.6 + 3)
  const A = race.aval!
  // (LAST TRAIN: on its headlights, coming up the trunk's middle track.)
  if (course.def.chase) { xzOf(TRUNK_I * CELL, streetVAt(A.s), _txz); _id.set(_txz.x, TRUNK_Y + 22, _txz.z).sub(_ip).normalize() } else {
    const L = lineAt(course, A.s, _iL)
    _id.set(L[0], groundH(L[0], L[1]) + 100 + 450 * THREE.MathUtils.smoothstep(A.t, 0, 3.5), L[1]).sub(_ip).normalize()
  }
  _id2.set(P.x, P.y + 1.5, P.z).sub(_ip).normalize()
  _id.lerp(_id2, 0.5 * b).normalize()
  _ifov = THREE.MathUtils.lerp(16 + 5 * k, 46, b)
}
let _ifov = 46
/** LAST TRAIN's intro shot `k` (0 … 1) into it (as avalShotPose): first at the train — low on the deck ahead of its
 *  nose, off to the side, riding with it as it pulls out and comes on, its headlights and its lit windows over you;
 *  then a cut to the grid: low over the rails in front of the field, a long lens down the line on its lights, widening
 *  onto your ship. (The snow's shot — 380 m out and 70 m up on the mountain — from the trunk's deck looked along the
 *  portals' lit beams, and the train, 11 km off, was not in it.) */
function chaseShotPose(k: number, P: THREE.Vector3, fx: number, fz: number): void {
  const A = race.aval!, L = lineAt(course, A.s, _iL), tx = L[2], tz = L[3]
  xzOf(TRUNK_I * CELL, streetVAt(A.s), _txz)
  if (k < 0.45) {
    // (Low by the rails, close in and off its axis: further out on it, its headlights' glare was the whole shot.)
    const D = 170 - 90 * (k / 0.45), S = 46
    _ip.set(_txz.x + tx * D + tz * S, TRUNK_Y + 6, _txz.z + tz * D - tx * S)
    _id.set(_txz.x - tx * 80, TRUNK_Y + 24, _txz.z - tz * 80).sub(_ip).normalize()
    _ifov = 40
    return
  }
  const b = ease3(THREE.MathUtils.smoothstep(k, 0.6, 1))
  const c0 = course.cps[0], out = Math.sign((P.x - c0.x) * fz - (P.z - c0.z) * fx) || 1
  const D = THREE.MathUtils.lerp(320, 28, b), H = THREE.MathUtils.lerp(6, 3.5, b), S = THREE.MathUtils.lerp(-30, 16, b) * out
  _ip.set(P.x + fx * D + fz * S, P.y + H, P.z + fz * D - fx * S)
  // (Aimed a little over its lights: level, the bottom half of the frame was empty deck.)
  _id.set(_txz.x, TRUNK_Y + 20 + 0.004 * Math.hypot(_txz.x - _ip.x, _txz.z - _ip.z), _txz.z).sub(_ip).normalize()
  _id2.set(P.x, P.y + 1.5, P.z).sub(_ip).normalize()
  _id.lerp(_id2, 0.5 * b).normalize()
  _ifov = THREE.MathUtils.lerp(12, 46, b)
}
/** AVALANCHE's grid camera, over the chase camera's pose (already set this frame): the shot (race.ts AVAL_GRID; a
 *  restart's shorter grid comes in late on it), then the swing round your ship to the chase camera, which has the
 *  count — its aim turning from the snow to your ship and on to the chase camera's. */
function avalIntroCam(): void {
  const c = race.countdown, shotEnd = 3 + AVAL_SETTLE, P = renderPos
  const fx = Math.sin(player.heading), fz = Math.cos(player.heading)
  if (c > shotEnd) {
    const k = THREE.MathUtils.clamp((AVAL_GRID - c) / (AVAL_GRID - shotEnd), 0, 1)
    avalShotPose(k, P, fx, fz)
    camera.position.copy(_ip); camera.up.set(0, 1, 0)
    camera.lookAt(_ip.x + _id.x, _ip.y + _id.y, _ip.z + _id.z)
    camera.fov = _ifov
    camera.updateProjectionMatrix()
    return
  }
  const j0 = THREE.MathUtils.clamp((shotEnd - c) / AVAL_SETTLE, 0, 1), j = ease3(j0)
  _iCc.copy(camera.position); _iQc.copy(camera.quaternion)
  const fovC = camera.fov
  avalShotPose(1, P, fx, fz)
  const sx = _ip.x - P.x, sz = _ip.z - P.z, cx = _iCc.x - P.x, cz = _iCc.z - P.z
  const as = Math.atan2(sx, sz)
  let da = Math.atan2(cx, cz) - as
  da = Math.atan2(Math.sin(da), Math.cos(da))
  // (Round the side the shot was on.)
  const mid = as + da / 2
  if ((Math.sin(mid) * fz - Math.cos(mid) * fx) * (sx * fz - sz * fx) < 0) da -= Math.sign(da) * 2 * Math.PI
  const a = as + da * j
  const r = THREE.MathUtils.lerp(Math.hypot(sx, sz), Math.hypot(cx, cz), j) + 30 * Math.sin(Math.PI * j)
  const px = P.x + Math.sin(a) * r, pz = P.z + Math.cos(a) * r
  const py = Math.max(P.y + THREE.MathUtils.lerp(_ip.y - P.y, _iCc.y - P.y, j) + 5 * Math.sin(Math.PI * j), groundH(px, pz) + 2)
  _id2.set(P.x - px, P.y + 1.2 - py, P.z - pz).normalize()
  _idC.set(0, 0, -1).applyQuaternion(_iQc)
  if (j0 < 0.5) _id.lerp(_id2, ease3(j0 * 2)).normalize()
  else _id.copy(_id2).lerp(_idC, ease3(j0 * 2 - 1)).normalize()
  camera.position.set(px, py, pz); camera.up.set(0, 1, 0)
  camera.lookAt(px + _id.x, py + _id.y, pz + _id.z)
  // (Exactly the chase camera at the end.)
  camera.quaternion.slerp(_iQc, THREE.MathUtils.smoothstep(j0, 0.75, 1))
  camera.position.lerp(_iCc, THREE.MathUtils.smoothstep(j0, 0.85, 1))
  camera.fov = THREE.MathUtils.lerp(46, fovC, j)
  camera.updateProjectionMatrix()
}
function freeOff(): void {
  freeAir = false
  player.ground = groundH; player.cliffs = false
  for (const r of race.racers) if (r.p !== player) r.p.ground = groundH
  flight.ground = groundH; flight.invincible = false; flight.cushionOn = true; flight.sandbox = false
  flight.onRock = null; player.onRockFree = null
  freeWreckT = 0
  shards.hide()
  document.body.classList.remove('free')
  $('#score .lab').textContent = 'SCORE'
}
function startFree(): void {
  leaveMoment()
  UP_REF.set(0, 1, 0); FLY_LEVEL.k = 1
  DECK.on = false; DECK.trunk = false
  ;(document.activeElement as HTMLElement | null)?.blur?.() // (see Input: a focused START restarted the run on Space)
  freeOff()
  applyPending()
  runTop = 0
  // Rock is solid on the ground too (the hover rides up a landform's skirt — only its faces stop you).
  player.noCollide = false
  player.announce = true
  player.maxMach = CFG.speed.boostMach
  spectate = false
  wreckage.clear()
  clearCrashMarks()
  sound.start()
  sound.revive()
  mode = 'free'
  flight.huntRules = false
  player.raceRules = false
  overlay = false
  frostAhead()
  combat.enabled = false
  combat.reset()
  rings.hide()
  rounds.clear(); missiles.reset(); darts.clear()
  for (const id of ['#aimring', '#velmark', '#gmark', '#foldmark']) $(id).style.display = 'none'
  world.courseOn = false; course.group.visible = false
  player.ground = surf; player.cliffs = true
  // (A friend's puppet stands on the same landforms you do — at its own height, under an arch or over it: src/net/remote.ts
  //  puts a grounded friend over this.)
  for (const r of race.racers) if (r.p !== player) { const q = r.p; q.ground = (x, z) => world.surfaceAt(x, z, q.pos.y) }
  // (The flight's own HUNT damage stays off — invincible — and FREE ROAM's model below takes the hits.)
  flight.ground = surf; flight.invincible = true; flight.cushionOn = false; flight.sandbox = true
  // (The small stuff — boulders, stubs — only knocks you about, as in a race: no hull. Landforms and the
  //  gorge's walls are the mountains.)
  flight.onRock = (imp, nx, nz, solid) => { if (solid && imp > freeRockHit) { freeRockHit = imp; freeRockN.set(nx, 0, nz) } }
  player.onRockFree = (imp, solid) => { if (solid) freeRock(imp, player.pos) }
  freeHull = FREE_HULL; freeSinceHit = 9; freeGhost = 0; freeWreckT = 0; freeAuto = false; freeSafe.ok = false; arriving = false
  const c = course.cps[0]
  player.reset(c.x, c.z, Math.atan2(c.tx, c.tz), 1.5)
  shards.start(player.pos.x, player.pos.z, player.heading, groundH, surf)
  resetVisuals()
  for (const r of race.racers) if (r.ai) visuals.get(r.p)!.craft.root.visible = false
  visuals.get(player)!.lastDust.copy(player.pos)
  cam.snap(player.heading)
  runTime = 0
  damageFlash = 0
  slowmoT = 0; sound.slowmo(0)
  $('#title').classList.add('hide')
  leaveResults()
  $('#over').classList.add('hide')
  document.body.classList.toggle('world-lava', BIOME === 'lava')
  document.body.classList.remove('flying', 'racing'); document.body.classList.add('playing', 'free')
  hud.classList.add('on')
  raceEl.classList.remove('on')
  standEl.classList.remove('on')
  mini.classList.remove('on')
  scoreEl.style.display = ''
  $('#score .lab').textContent = 'CRYSTALS'
  reticle.style.display = 'none'
  HINTS.free = FREE_HINTS
  showHints('free', 12)
}
/** Into the air: the hover craft becomes the flying one, the nose along the travel (pitched to the
 *  climb it left the ground with). Space at speed — or `auto`, off a real cliff: then, until you touch
 *  Space or C, the nose eases into a gentle glide and brings you back down. */
function takeOff(pitchUp: number, auto = false): void {
  if (player.spin > 0 || player.crashing) return
  freeAir = true; freeAirT = 0
  freeAuto = auto
  if (mode === 'free') freeEvent(auto ? 'auto-off' : 'off', player.agl)
  camBlendStart()
  tmp.copy(player.pos)
  const hs = Math.hypot(player.vel.x, player.vel.z)
  const h = hs > 30 ? Math.atan2(player.vel.x, player.vel.z) : player.heading
  flight.launch(tmp, h, Math.max(Math.hypot(hs, player.vy), 1.0 * MACH), pitchUp)
  flight.energy = FLIGHT.energyMax
  flight.ghost = 0
  fTurn = fPitch = 0
  fcam.snap()
  // (The ground camera's kicks don't wait in the air to play out at the landing.)
  cam.punch = 0; cam.trauma = 0
}
/** Back on the ground: the hover takes over where the craft touched, heading along the travel. */
function touchDown(): void {
  freeAir = false
  camBlendStart()
  landQ.copy(flight.quat); landBlend = 0.45
  const hs = Math.hypot(flight.vel.x, flight.vel.z)
  const h = hs > 30 ? Math.atan2(flight.vel.x, flight.vel.z) : Math.atan2(flight.fwd.x, flight.fwd.z)
  // The dive's speed turns along the ground (a steep one costs a little more), not thrown away.
  // (The velocity it came down with: the flight has already put the craft on the ground and zeroed the
  //  sink — read after that, every landing looked flat.)
  const v = flight.groundHit ? flight.impactVel : flight.vel
  const steep = Math.min(1, Math.abs(v.y) / Math.max(flight.speed, 1))
  player.reset(flight.pos.x, flight.pos.z, h, (flight.speed * (1 - 0.15 * steep)) / MACH)
  player.prev.copy(flight.prev)
  player.squash = Math.min(1, Math.max(0, -v.y) / 70)
  cam.snap(h)
  // (Its lens from where the flight camera's is: left at its pre-takeoff width, the first ground frame popped ~25°.)
  cam.syncFov(camera.fov)
  sinceLand = 0
}
let sinceLand = 9
/** The hit that started the grace (freeHurt). */
let freeGraceDmg = 0
/** A hit in FREE ROAM, off the hull; empty, it's a wreck. For 1.5 s after a hit, repeats of it (a scrape
 *  along a face, a bounce) cost nothing more — but a bigger one costs what it adds over it. (It ignored any
 *  hit in the grace: a small graze, then a Mach 6 strike a second later, did nothing.) */
function freeHurt(dmg: number): void {
  if (freeGhost > 0 || freeWreckT > 0) return
  if (freeSinceHit < 1.5) {
    if (dmg <= freeGraceDmg) return
    const extra = dmg - freeGraceDmg
    freeGraceDmg = dmg
    dmg = extra
  } else { freeGraceDmg = dmg; freeSinceHit = 0 }
  freeHull -= dmg
  damageFlash = Math.max(damageFlash, Math.min(1, 0.25 + dmg / 120))
  if (freeHull <= 0) freeCrash()
}
/** Wrecked: the explosion, the craft gone, and in two seconds a fresh one in the air where you last
 *  were safe. No lives, no game over — FREE ROAM is for trying things. */
function freeCrash(ground = false): void {
  if (freeWreckT > 0 || freeGhost > 0) return
  const v = freeAir ? flight.vel : player.vel
  // The wreck tumbles on with its momentum, the crash camera on it, until the respawn. (It used to vanish
  // where it hit and the view dropped to a still chase camera for two seconds: "the camera doesn't follow".)
  if (freeAir) { player.prev.copy(flight.prev); player.pos.copy(flight.pos); player.vel.copy(flight.vel); player.heading = Math.atan2(flight.fwd.x, flight.fwd.z) }
  const hs = Math.hypot(v.x, v.z) || 1
  player.scrapeAt.copy(player.pos)
  player.hull = Math.max(1, player.hull)
  // (The crash's own blast, sized for a camera this close, comes from onCrashStart — a second one here at
  //  full size whited the screen out for half a second.)
  player.startCrash(Math.min(4, Math.hypot(v.x, v.y, v.z) / 600), -v.x / hs, -v.z / hs)
  sound.death(); shake(1); slowmoT = Math.max(slowmoT, 1.2); hitstop = Math.max(hitstop, 0.08)
  damageFlash = 1
  flash('WRECKED')
  freeHull = 0
  freeWreckT = 3
  styleEv.length = 0; style.wreck(styleEv); for (const e of styleEv) pop(`${e.name} · ${e.pts.toLocaleString('en')}`)
  // Into the ground hard enough: a crater where it hit (gone again after the respawn).
  const sp = Math.hypot(v.x, v.y, v.z)
  if (ground && sp > 350) addCrater(player.pos.x, player.pos.z, 10 + Math.min(4, sp / 600) * 5)
}
function freeRespawn(): void {
  const x = freeSafe.ok ? freeSafe.x : player.pos.x, z = freeSafe.ok ? freeSafe.z : player.pos.z
  const h = freeSafe.ok ? freeSafe.h : player.heading
  player.reset(x, z, h, 2) // (clears the wreck: dead, spinning, crashing)
  if (crater.on) crater.sink = 1.5
  for (const f of fires) f.life = Math.min(f.life, f.t + 1.5)
  takeOff(0, true)
  // Up in the air, Mach 2, level: the glide brings you down from there.
  flight.reset(x, z, h, 0, 2)
  flight.pos.y = surf(x, z) + 300; flight.prev.copy(flight.pos)
  flight.syncTo(player)
  fcam.snap(); camBlend = 0
  for (const t of visuals.get(player)!.trail) t.reset()
  freeHull = FREE_HULL; freeSinceHit = 9; freeGhost = 2.5
  // (The wreck's sound.death() ducked the game's audio; nothing brought it back — the rest of the session
  //  played at 40%.)
  sound.revive()
}
/**
 * The flight met the ground: how hard, from the speed into the surface along its normal (v_n) and how
 * steeply the craft was diving. Under 200 m/s a landing (felt, never hurts); to 700 a hard landing
 * (hull and speed); past 700 diving more than 45°, or past 1,600 any way at all, a wreck. (Mach 2 at
 * 20° costs ~16; Mach 6 at 30° over half the hull; Mach 2 at 60° and anything straight down at speed,
 * the craft. The dive is the craft's own, below the horizon: flown level into a landform's 50° flank
 * at Mach 3 is a hard hit, not a nose-dive. A dive used to turn into the same speed on the ground at
 * full hull — even Mach 10 straight down.)
 */
function freeGround(): void {
  const v = flight.impactVel, x = flight.pos.x, z = flight.pos.z
  const e = 3, gx = (surf(x + e, z) - surf(x - e, z)) / (2 * e), gz = (surf(x, z + e) - surf(x, z - e)) / (2 * e)
  tmp3.set(-gx, 1, -gz).normalize()
  const vn = -v.dot(tmp3), sp = Math.max(1, v.length())
  if (vn <= 0) return
  const dive = Math.asin(THREE.MathUtils.clamp(-v.y / sp, -1, 1))
  // A landform's flank (steeper than ~35°) met flying, not diving: that is flying into a mountain — the
  // rock's rule (freeRock), the same as its face or a gorge wall.
  // (The automatic glide too — but it never wrecks there: arriving from ORBIT it comes down at up to
  //  ~Mach 14, and a hands-off glide into a landform's side blew up with no input at all.)
  if (tmp3.y < 0.82 && dive < Math.PI / 4) { if (vn > 100) freeRock(vn, flight.pos, freeAuto); return }
  if (vn > 100) freeEvent('ground', vn, dive)
  // (Not flying by choice — an automatic handover gliding you down — the hover catches any touch, as it
  //  does a hop: a W-only drive never hurts.)
  if (freeGhost <= 0 && !freeAuto && ((vn > 700 && dive > Math.PI / 4) || vn > 1600)) { freeCrash(true); return }
  if (vn > 200 && !freeAuto) {
    freeHurt((vn - 200) * 0.2)
    flight.speed *= 0.85
    pop('HARD LANDING', 'bad')
    shake(Math.min(0.9, 0.35 + (vn - 200) / 800)); cam.punch -= 4
    sound.crash(true)
  } else if (vn > 25) shake(Math.min(0.35, vn / 500))
  if (vn > 25) {
    landDust(player, Math.min(150, vn))
    sound.land(Math.min(150, vn))
    input.rumble(Math.min(1, vn / 300), 0.6, 200)
  }
}
/** Rock in FREE ROAM (in the air or on the ground), by the speed into it: under 300 m/s a graze —
 *  sparks and a scrape, the craft slides along; to 2,400 a strike that costs hull (Mach 6 head-on,
 *  ~2,050, about a third of it); past that (Mach 7 head-on and up — Mach 10 is ~3,400) a wreck. (At
 *  1,500 and twice the damage a W-only drive down a winding gorge blew up on its walls: Mach 5 into
 *  rock should hurt, not end you.) */
function freeRock(imp: number, at: THREE.Vector3, auto = false): void {
  if (freeWreckT > 0) return
  if (imp > 100) freeEvent('rock', imp)
  // (Hands-off — the automatic glide — never a wreck: a hit, at most half the hull that is left.)
  if (imp > 2400 && freeGhost <= 0 && !auto) { freeCrash(); return }
  // Driving, the hover's own contact (player.onCrash) has already thrown the sparks and played the crash:
  // only the hull's rule here. (Both, on every contact step, was a double rattle grinding along a wall.)
  if (freeAir) {
    sparks(at.x, at.y, at.z, flight.vel, Math.round(14 + Math.min(60, imp / 20)), 1 + imp / 600)
    if (freeGrindCool <= 0 || imp >= 300) { sound.bounce(Math.min(1, 0.3 + imp / 1000)); freeGrindCool = 0.25 }
  }
  // (Driving, a wall or rock only scrapes — no hull: a W-only run down SPRINT's winding gorge clipped a wall every
  //  ~3 s and wrecked on the sum of grazes. Flying into one costs hull; Mach 10 head-on wrecks anywhere.)
  if (imp >= 300 && freeAir) {
    const dmg = (imp - 300) * 0.06
    freeHurt(auto ? Math.min(dmg, freeHull * 0.5) : dmg)
    pop('ROCK STRIKE', 'bad')
    shake(Math.min(0.9, 0.3 + imp / 2000))
  } else shake(Math.min(0.3, imp / 1200))
}
// ── style runs (src/style.ts): tricks in FREE ROAM, chained, banked; the best chain kept per world ──
const style = new StyleRun('dbu-style-' + BIOME), styleEv: StyleEvent[] = [], styleUp = new THREE.Vector3(0, 1, 0)
function styleStep(): void {
  // (Nothing while wrecked: the frozen flight kept SKIM scoring, a ground wreck tumbling at Mach 4 scored CLOSE CALLs, and
  //  the chain banked during the respawn — the code critic.)
  if (IN_SYSTEM || player.dead || player.crashing || freeWreckT > 0) return
  const air = freeAir, c = air ? flight.pos : player.pos
  let gap = Infinity
  const n = world.near(c.x, c.z, c.y, 30, huntObs)
  for (let i = 0; i < n; i++) { const o = huntObs[i]; gap = Math.min(gap, Math.hypot(o.x - c.x, o.z - c.z) - o.cr) }
  styleEv.length = 0
  const bestWas = style.best
  style.step({ dt: STEP, air, agl: air ? flight.agl : player.agl, mach: air ? flight.mach : player.mach, vy: air ? flight.vel.y : player.vel.y, fwd: air ? flight.fwd : player.fwd, up: air ? flight.up : styleUp, hop: !air && player.airborne, hopT: player.airTime, rockGap: gap }, styleEv)
  // (The tricks are listed on the meter: popped on the left too, every trick showed twice — the art critic.)
  for (const e of styleEv) {
    // (A stunt crew's dare on: a banked chain past their best wins it.)
    if (e.kind === 'bank' && dash.slot && dash.kind === 'style') { dash.best = Math.max(dash.best, e.pts); if (e.pts >= dash.target) { dashEnd(true); continue } }
    // Heard: each trick a note up the scale as the chain grows, the bank an arpeggio, a lost chain its own low note.
    if (e.kind === 'trick') sound.chime(Math.min(7, style.tricks), false)
    if (e.kind === 'bank') { flash(style.best > bestWas && bestWas > 0 ? `NEW BEST · ${style.best.toLocaleString('en')}` : `+${e.pts.toLocaleString('en')} STYLE`, 'sect'); sound.chime(1, true) }
    else if (e.kind !== 'trick') { pop(`${e.name} · ${e.pts.toLocaleString('en')}`); sound.missed() }
  }
}
/** The chain meter (FREE ROAM): its tricks, points × multiplier, the time left; and the session's and the best. */
let styleShown = false, styleHtml = '', styleBar: HTMLElement | null = null
function styleHud(): void {
  const el = $('#style'), on = mode === 'free' && !IN_SYSTEM && !replayOn && (style.chain > 0 || style.total > 0)
  if (on !== styleShown) { styleShown = on; el.classList.toggle('hide', !on) }
  if (!on) return
  const live = style.chain > 0
  // (The markup only when it changes; the timer bar by its width alone — rebuilt every frame it was a DOM write a frame
  //  for the whole session after the first chain.)
  const html = live
    ? `<i>${style.recent.join(' · ')}</i><b>${Math.round(style.chain).toLocaleString('en')} <em>× ${style.mult.toFixed(1)}</em></b><span class="bar"><span></span></span>`
    : `<i>STYLE ${style.total.toLocaleString('en')} · BEST ${style.best.toLocaleString('en')}</i>`
  if (html !== styleHtml) { styleHtml = html; el.classList.toggle('live', live); el.innerHTML = html; styleBar = live ? el.querySelector('.bar > span') : null }
  if (styleBar) styleBar.style.transform = `scaleX(${Math.max(0, Math.min(1, style.left / 3)).toFixed(3)})`
}

/** Each FREE ROAM step: healing, the safe point, the near misses. */
function freeTick(): void {
  styleStep()
  freeSinceHit += STEP
  freeGhost = Math.max(0, freeGhost - STEP)
  freeGrindCool -= STEP
  if (freeSinceHit > 3) freeHull = Math.min(FREE_HULL, freeHull + 15 * STEP)
  // The safe point: clear of trouble, unhurt for a while, not diving.
  freeSafeT -= STEP
  if (freeSafeT <= 0 && freeSinceHit > 3 && !player.dead) {
    freeSafeT = 0.5
    const ok = freeAir ? flight.agl > 60 && flight.agl < 20000 && flight.fwd.y > -0.25 : player.spin <= 0 && !player.crashing
    if (ok) { freeSafe.x = player.pos.x; freeSafe.z = player.pos.z; freeSafe.h = player.heading; freeSafe.ok = true }
  }
  // Near misses at speed: skimming the ground, or a rock flashing past — a whoosh from that side.
  freeCloseCool -= STEP
  if (!freeAir || flight.mach < 3 || player.dead) { freeLow = freeNearRock = false; return }
  // (Skimming, not diving: a nose-down run into the ground is no near miss.)
  const low = flight.agl < 15 && flight.vel.y > -60
  let rockGap = Infinity, rockLat = 0
  const n = world.near(flight.pos.x, flight.pos.z, flight.pos.y, 40, huntObs)
  for (let i = 0; i < n; i++) {
    const o = huntObs[i], dx = o.x - flight.pos.x, dz = o.z - flight.pos.z
    const gap = Math.hypot(dx, dz) - o.cr
    if (gap < rockGap) { rockGap = gap; rockLat = dx * flight.right.x + dz * flight.right.z }
  }
  const nearRock = rockGap < 20
  if (freeCloseCool <= 0 && ((low && !freeLow) || (nearRock && !freeNearRock))) {
    freeCloseCool = 1.2
    // (Its words now style runs' — CLOSE CALL +points, SKIM: two pops for one moment read as a stutter.)
    sound.whoosh(1, nearRock ? (rockLat > 0 ? 0.9 : -0.9) : 0)
    shake(0.15); cam.punch += 2
  }
  freeLow = low; freeNearRock = nearRock
}

// ───────────────────────── quality ─────────────────────────
type Tier = 'low' | 'medium' | 'balanced' | 'high' | 'ultra'
// lod: the LodPairs' score scale (lighter shapes nearer); up: their refined close-up form; scatter: the
// ground clutter's reach (its instances go as the square); near: the scatter's refined near ring.
const TIERS: Record<Tier, { pr: number; samples: number; bloom: boolean; density: number; lod?: number; up?: boolean; scatter?: number; near?: boolean; cut?: number; speedRes?: number; fxaa?: boolean }> = {
  // (LOW's scatter reach 0.6 → 0.42: the shrubs and tumbleweeds are 150–450 triangles each and every one in reach
  //  runs the vertex shader even where the density hides it — 647k of RED MESA's 1.3M triangles a frame at 0.6.)
  // (LOW: shapes under ~34 px tall drawn as their simplified twin, under ~8 px dissolved — at lod 0.55 / cut 0.16 the
  //  full form held to ~20 px and a speck to ~2 px: MONSOON's trackside giants, full out to 10 km, were the largest
  //  thing left in its frame.)
  low: { pr: 0.75, samples: 0, bloom: false, density: 0.5, lod: 0.4, up: false, scatter: 0.42, near: false, cut: 0.28 },
  // (MEDIUM is what AUTO gives the common laptop GPUs — Iris Xe, Radeon integrated, M1: on a weak GPU it cost ~7×
  //  LOW. Its scatter's reach 0.8 → 0.65 (instances go as its square), its ground's finest layers off — setGroundDetail.)
  // (Its edges smoothed in the final pass, not by MSAA: MSAA 2× was 29% of its frame on a weak GPU.)
  medium: { pr: 1, samples: 0, fxaa: true, bloom: true, density: 0.75, lod: 0.8, up: false, scatter: 0.65, near: false, cut: 0.08 },
  // (Full Retina now: at speed the scene drops to ~0.6 of it by itself — see dynScale — so the cost
  // lands only where the detail can actually be seen.)
  // BALANCED: HIGH's detail at 1.5 drawn pixels per screen pixel (HIGH's 2 is 4× MEDIUM's pixels and halved
  // the frame rate on a Retina screen; this sits between, sharp, for a high-refresh screen).
  balanced: { pr: 1.5, samples: 2, bloom: true, density: 1 },
  high: { pr: 2, samples: 2, bloom: true, density: 1 },
  // (MSAA 4 at native Retina was the single biggest GPU cost: 12.4 → 8.4 ms without it.)
  // ULTRA, the most it can show (it was HIGH again, line for line): 4× MSAA, the detailed shapes held further
  // out (LOD 1.4), and the resolution kept nearly whole at speed (to 85%, not 60%). For a strong GPU.
  ultra: { pr: 2, samples: 4, bloom: true, density: 1, lod: 1.4, speedRes: 0.85 },
}
let tierName = ((params.get('q') as Tier | null) ?? 'auto') as Tier | 'auto'
/**
 * AUTO's first guess, before anything has been measured (the governor corrects it from there): from the
 * GPU's name and the device's memory and cores. Starting every machine on HIGH meant a weak laptop's
 * first race ran at a fraction of its frame rate until the next menu.
 */
function guessTier(): Tier {
  try {
    const gl = renderer.getContext()
    const ri = gl.getExtension('WEBGL_debug_renderer_info')
    const name = String(ri ? gl.getParameter(ri.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)).toLowerCase()
    const nav = navigator as Navigator & { deviceMemory?: number }
    const mem = nav.deviceMemory ?? 8, cores = navigator.hardwareConcurrency || 8
    if (/swiftshader|llvmpipe|software|basic render|microsoft basic/.test(name)) return 'low'
    if (mem <= 2 || cores <= 2) return 'low'
    // (Safari names every GPU "Apple GPU": on an iPhone or iPad, LOW; on a Mac — Apple silicon, or a late Intel Mac — it
    //  sent every one to LOW, an M5 Pro with the phones. BALANCED there (MEDIUM under 8 cores): the governor steps a Mac
    //  down if it can't hold it.)
    if (/apple gpu/.test(name)) return IOS ? 'low' : cores >= 8 ? 'balanced' : 'medium'
    // Phone and tablet GPUs; older integrated ones (Intel HD / UHD, not Iris Xe or Arc).
    if (/mali|adreno|powervr|videocore/.test(name)) return 'low'
    if (/intel/.test(name) && !/iris\(r\) xe|iris xe|arc/.test(name)) return mem <= 4 || cores <= 4 ? 'low' : 'medium'
    if (/iris|radeon\(tm\) graphics|radeon graphics|vega \d|apple m1(?! (pro|max|ultra))/.test(name)) return 'medium'
    if (mem <= 4 || cores <= 4) return 'medium'
    return 'high'
  } catch { return 'high' }
}
let tier: Tier = tierName === 'auto' ? 'high' : tierName
let renderScale = 1
let caveK = 0
/** For the debug overlay (\` key): what this world's load cost and what the browser offers — the player's
 *  browser (Firefox-based) is not the one the tools measure in. */
let BROWSER_INFO = ''
/**
 * Speed LOD for the pixels: at a standstill and cruising, full resolution; flat out, the scene is drawn
 * at ~0.6 of it (the radial blur and streaks hide it, and the upscale is sharpened). A frame-time trim
 * sits on top. Both change every frame for free (src/post.ts draws into part of a full-size target).
 */
let dynScale = 1, dynPerf = 1
bootMark('mid')
const post = new Post(renderer, scene, camera, TIERS[tier].samples)
// (Trial: ?r11 — the HDR image packed, src/post.ts setPacked.)
if (params.has('r11')) post.setPacked(true)
await breathe()
// Space (src/space.ts): behind everything, only once you climb in FREE ROAM.
const space = new Space()
space.addSky(world.sky)
await breathe()
// ORBIT (src/system.ts): the star system, drawn where the planet view would be; nothing of the
// flat world shows (only its lights are kept, to light the ship).
const system = IN_SYSTEM ? new StarSystem() : null
/** ORBIT: the nearest moon's ground in relief when you are within ~150 km of it (src/moonpatch.ts). */
const moonPatch = system ? new MoonPatch(false) : null
if (moonPatch) scene.add(moonPatch.mesh)
/** How much of a moon's relief is out (0 … 1): none above 150 km, all of it below 100 — and none on LOW (its vertex
 *  work was ~15 ms of a SwiftShader frame skimming a moon: LOW keeps the shaded sphere it had). */
const moonRelief = (alt: number): number => (tier === 'low' ? 0 : 1 - THREE.MathUtils.smoothstep(alt, 1e5, 1.5e5))
/** The height of moon j's ground under a point (m, over its sphere), as its relief mesh draws it. */
function moonGround(j: number, at: THREE.Vector3): number {
  const m = MOONS[j], alt = at.distanceTo(m.pos) - m.r, amp = moonRelief(alt)
  if (amp <= 0) return 0
  _mg.subVectors(at, m.pos).normalize()
  return moonHeightJS(m, _mg, MOON_LAYERS_U.uMoonLayers.value, MOON_RELIEF_CELL / m.r) * amp
}
const _mg = new THREE.Vector3(), _mgRel = new THREE.Vector3()
/** ORBIT's asteroid belt: its rocks round you when you are in it (src/belt.ts). */
const belt = system ? new Belt() : null
if (belt) scene.add(belt.group)
/** Space dust streaming past (src/spacedust.ts): in ORBIT, and above a world's air in FREE ROAM — so the climb out
 *  doesn't switch it on at the handover. */
const dust = new SpaceDust()
scene.add(dust.mesh)
/** A rock's knock (0 … 1, decaying): the view shakes. */
let beltBump = 0
/** In the belt last step (arriving in it ends the cruise). */
let wasInBelt = false
if (system) {
  space.quad.material = system.mat
  for (const o of world.group.children) if (!(o as THREE.Light).isLight) o.visible = false
}
/** The ship in the system (metres from the star); the craft itself stays at ANCHOR, the system moves. */
const sysPos = new THREE.Vector3()
const ANCHOR = new THREE.Vector3(0, 50000, 0)
const sysEye = new THREE.Vector3()
/** ORBIT: how much of the view the star fills (0 … 1), the eye's exposure for it (eased), the sunlight's own strength. */
let sysCover = 0, sysExpK = 1, sunBase = -1, glareOn = false, sysLightK = 1
const _sDir = new THREE.Vector3(), _vDir = new THREE.Vector3()
const _sv = new THREE.Vector3(), _sn = new THREE.Vector3()
/** Into ORBIT's flight from the menu: RED MESA's sunlit side, 60,000 km out, facing it. */
function startSystem(): void {
  startFree()
  // The system's own controls (the world's card talked about crystals and climbing to orbit).
  HINTS.system = rows(['<b>W · SHIFT</b>THROTTLE · CRUISE (FASTER THE FARTHER OUT, A TENTH OF LIGHT SPEED AT MOST)', '<b>S</b>BRAKE · ENDS THE CRUISE · DOWN TO A STANDSTILL', '<b>A D · Q E</b>TURN · ROLL', '<b>SPACE · C</b>NOSE UP · NOSE DOWN', '<b>MARKERS</b>EVERY WORLD · AT THE EDGE: TURN TOWARD THE ARROW', '<b>TO LAND</b>HEAD FOR A WORLD · WITHIN 3,000 KM YOU ARE THERE', '<b>MOONS</b>SKIM THEM LOW · TOUCH THE GROUND AND YOU BOUNCE OFF', '<b>THE STAR</b>ITS HEAT BUILDS AS YOU CLOSE · LINGER INSIDE 100,000 KM AND YOU BURN UP', '<b>J</b>JUMP DRIVE · A MARKER UNDER THE NOSE, J · OUT JUST SHORT OF IT (J OR S: OUT EARLY)'])
  showHints('system', 12)
  // Out here the ship is lit by the star, not by a sky: its reflections of the world's sky turned it
  // flat white.
  for (const v of visuals.values()) v.craft.root.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined; if (m && 'envMapIntensity' in m) m.envMapIntensity = Math.min(m.envMapIntensity, 0.22) })
  shards.hide()
  takeOff(0)
  flight.unbound = true
  flight.ground = () => -1e15
  const pl = PLANETS.find((p) => p.biome === 'desert')!
  const toStar = _sn.copy(pl.pos).negate().normalize()
  sysPos.copy(pl.pos).addScaledVector(toStar, PLANET_R + 6e7)
  // Facing open space, the planet ~40° off the nose to the left and a little below, wings level to the
  // system. (Nose-on to it, the first Shift cruised you straight into the world you started beside, and
  // A/D — a turn about the planet's up, the axis you were looking down — barely moved the nose.)
  const toPl = toStar.clone().negate()
  const e1 = new THREE.Vector3().crossVectors(toPl, new THREE.Vector3(0, 1, 0)).normalize()
  const e2 = new THREE.Vector3().crossVectors(e1, toPl)
  const fwd = toPl.clone().multiplyScalar(Math.cos(0.7)).addScaledVector(e1.clone().multiplyScalar(Math.cos(0.25)).addScaledVector(e2, Math.sin(0.25)), Math.sin(0.7)).normalize()
  flight.launch(ANCHOR, 0, 3 * MACH, 0)
  setAttitude(fwd, e2, 3 * MACH)
  cruiseRamp = 0
  cruiseArmed = false
  cruiseRearm = 'steady'; steadyT = 0
  cometT = 0
  system?.comet.reset()
  jumpState = 'idle'; jumpK = 0; jumpCool = 0; jumpFlash = 0
  flight.syncTo(player)
  fcam.snap()
  camBlend = 0
  runTime = 0
}
/** A world handover's state: height, speed, the nose's pitch to the local horizon, the sun in the
 *  ship's own frame (along the nose, up, to the side), the planet, the keys held. */
interface Handoff { alt: number; speed: number; pitch: number; sx: number; sy: number; sz: number; biome: string; keys: string[]; fh?: number[]; n?: number[] }
function getHandoff(): Handoff {
  let up: THREE.Vector3, sun: THREE.Vector3, alt: number, biome: string
  if (system) {
    const nb = system.nearest(sysPos), pl = PLANETS[Math.max(0, nb.i)]
    up = sysPos.clone().sub(pl.pos).normalize(); sun = sysPos.clone().negate().normalize(); alt = sysPos.distanceTo(pl.pos) - PLANET_R; biome = pl.biome
  } else {
    // (The star's true height: a world entered by night lights its ground as at −6°, but climbing out puts you back
    //  over the night side, not at the terminator.)
    up = new THREE.Vector3(0, 1, 0); sun = SPACE_U.uSpSun.value.clone(); alt = flight.agl; biome = BIOME
  }
  const f = flight.fwd
  const fh = f.clone().addScaledVector(up, -f.dot(up))
  if (fh.lengthSq() < 1e-6) fh.set(1, 0, 0).addScaledVector(up, -up.x)
  fh.normalize()
  const side = new THREE.Vector3().crossVectors(up, fh)
  // The ship's local frame in the star system's coordinates (a world's own turned by its sky
  // rotation): the next instance builds its sky — and in ORBIT the ship's place — from it.
  const M = SPACE_U.uSkyM.value
  const fhS = system ? fh.clone() : fh.clone().applyMatrix3(M), nS = system ? up.clone() : up.clone().applyMatrix3(M)
  return { alt, speed: flight.speed, pitch: Math.asin(THREE.MathUtils.clamp(f.dot(up), -1, 1)), sx: sun.dot(fh), sy: sun.dot(up), sz: sun.dot(side), biome, keys: [...input.down], fh: fhS.toArray(), n: nS.toArray() }
}
/** Take over from the other instance: the same height, speed and pitch; the heading turned so the sun
 *  stands where it stood (in ORBIT: the whole frame built so it does); wings level to the local up. */
function applyHandoff(h: Handoff): void {
  input.hold(h.keys.filter((k) => !k.startsWith('Mouse')))
  if (system) {
    startSystem()
    const pl = PLANETS.find((p) => p.biome === h.biome) ?? PLANETS[1]
    const toStar = pl.pos.clone().negate().normalize()
    const sy = THREE.MathUtils.clamp(h.sy, -0.999, 0.999)
    const q1 = new THREE.Vector3().crossVectors(toStar, new THREE.Vector3(0, 1, 0)).normalize()
    const n = toStar.clone().multiplyScalar(sy).addScaledVector(q1, Math.sqrt(1 - sy * sy)).normalize()
    const pp = toStar.clone().addScaledVector(n, -sy), pl0 = pp.length()
    const pu = pp.divideScalar(pl0), w = new THREE.Vector3().crossVectors(n, pu)
    const psi = Math.atan2(-h.sz, h.sx)
    let fh = pu.clone().multiplyScalar(Math.cos(psi)).addScaledVector(w, Math.sin(psi))
    // (The world's own frame, when it sent one: the stars overhead stay exactly where they were.)
    if (h.n && h.fh) { n.fromArray(h.n).normalize(); fh = new THREE.Vector3().fromArray(h.fh).normalize() }
    const fwd = fh.clone().multiplyScalar(Math.cos(h.pitch)).addScaledVector(n, Math.sin(h.pitch)).normalize()
    sysPos.copy(pl.pos).addScaledVector(n, PLANET_R + Math.max(h.alt, 100000))
    UP_REF.copy(n)
    setAttitude(fwd, n, h.speed)
  } else {
    startFree()
    takeOff(0)
    // Heading so the sun's bearing from the nose is the same as it was.
    const alpha = Math.atan2(SUN_DIR[0], SUN_DIR[2]), heading = alpha - Math.atan2(h.sz, h.sx)
    const fwd = new THREE.Vector3(Math.sin(heading) * Math.cos(h.pitch), Math.sin(h.pitch), Math.cos(heading) * Math.cos(h.pitch))
    flight.pos.set(player.pos.x, flight.ground(player.pos.x, player.pos.z) + THREE.MathUtils.clamp(h.alt, 60000, 4800000), player.pos.z)
    flight.prev.copy(flight.pos)
    setAttitude(fwd, new THREE.Vector3(0, 1, 0), h.speed)
    // Down from ORBIT: the cruise carries on down to 60 km, and the nose glides you in by itself until
    // you take the pitch (freeAuto: as off a cliff — down to a gentle flare, no wreck hands-off).
    // (It dropped to Mach 85 at the handover, nose −24°: ~3.5 min to the ground hands-off.)
    if (h.alt > 100000) { arriving = true; freeAuto = true; flash(`${worldName()} · HOLD SHIFT TO DESCEND`) }
    // The sky: this world's directions turned into the system's so the ship's frame matches —
    // nose-horizontal, up and side here onto the same three out there.
    if (h.n && h.fh) {
      const fhW = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading)), upW = new THREE.Vector3(0, 1, 0)
      const fhS = new THREE.Vector3().fromArray(h.fh).normalize(), nS = new THREE.Vector3().fromArray(h.n).normalize()
      setSkyM(fhW, upW, fhS, nS)
    }
  }
  flight.syncTo(player)
  fcam.snap()
  camBlend = 0
  runTime = 0
}
/** The sky rotation: a frame here (a, up) onto one in the star system (aS, upS). */
function setSkyM(a: THREE.Vector3, up: THREE.Vector3, aS: THREE.Vector3, upS: THREE.Vector3): void {
  const sW = new THREE.Vector3().crossVectors(up, a), sS = new THREE.Vector3().crossVectors(upS, aS)
  const bW = new THREE.Matrix4().makeBasis(a, up, sW), bS = new THREE.Matrix4().makeBasis(aS, upS, sS)
  SPACE_U.uSkyM.value.setFromMatrix4(bS.multiply(bW.transpose()))
}
/** A world entered from the menu: its sky turned so its sun is the system's star, as seen from a place
 *  on that planet where the star stands as high as this world's sun. */
function defaultSky(): void {
  if (system) return
  const pl = PLANETS.find((p) => p.biome === BIOME)
  if (!pl) return
  const toStar = pl.pos.clone().negate().normalize()
  const sun = new THREE.Vector3(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).normalize()
  const sy = THREE.MathUtils.clamp(sun.y, -0.999, 0.999)
  const q1 = new THREE.Vector3().crossVectors(toStar, new THREE.Vector3(0, 1, 0)).normalize()
  const n = toStar.clone().multiplyScalar(sy).addScaledVector(q1, Math.sqrt(1 - sy * sy)).normalize()
  const pu = toStar.clone().addScaledVector(n, -sy).normalize()
  const sh = new THREE.Vector3(sun.x, 0, sun.z).normalize()
  setSkyM(sh, new THREE.Vector3(0, 1, 0), pu, n)
}
defaultSky()
const _bm = new THREE.Matrix4(), _bq = new THREE.Quaternion()
/** The craft's nose along fwd, its top toward up (wings level). */
function setAttitude(fwd: THREE.Vector3, up: THREE.Vector3, speed: number): void {
  const u = up.clone().addScaledVector(fwd, -up.dot(fwd))
  if (u.lengthSq() < 1e-6) u.set(0, 0, 1).addScaledVector(fwd, -fwd.z)
  u.normalize()
  const left = new THREE.Vector3().crossVectors(u, fwd).normalize()
  _bq.setFromRotationMatrix(_bm.makeBasis(left, u, fwd))
  flight.setAttitude(_bq, speed)
}
/** ORBIT's cruise build-up (0 … 1 over ~2 s of Shift). */
let cruiseRamp = 0
/** The comet's clock (s since ORBIT began: it starts inbound each time). */
let cometT = 0
/** ORBIT's Shift cruises only once pressed here: false on arriving (a Shift held through a climb from a world is
 *  carried over with the keys, and cruised you off at once), true once it has been let go. */
let cruiseArmed = true
/** The fastest a cruise goes: a tenth of light speed (m/s). */
const C_MAX = 0.1 * 299_792_458
/** The star's heat on you (0 … 1), and its burn-up flash fading. */
let sunHeat = 0, sunFlash = 0
/** A moon's ground touched (once per touch: its pop and its thud). */
let moonScrape = false
/** How the cruise re-arms when it was cut: 'steady' — by itself once the nose has held still ~0.75 s with Shift
 *  still down (arriving from a world: you climbed out at the moon with Shift held, and it ignored you — 19 minutes
 *  to it at Mach 85); 'release' — only when Shift is let go (the belt: you stop among its rocks). */
let cruiseRearm: 'steady' | 'release' = 'steady'
let steadyT = 0
/** ORBIT's jump drive (J). The user: "have some way to maybe jump where turning is off and speed goes maybe 1-2 lightyear
 *  or more like a space jump" (the cruise stays capped at a tenth of light speed). Press J with a marker under the nose:
 *  the drive spools for JUMP_SPOOL s — the nose still yours, the stars starting to stretch — then it jumps: steering off,
 *  past light speed in a blink and on toward twelve times it, the stars streaking past, and it drops you out short of
 *  the body you aimed at (or of anything in the way: a world, a moon, the star's heat). J or S again: out early. */
let jumpState: 'idle' | 'spool' | 'jump' = 'idle'
let jumpT = 0, jumpCool = 0, jumpLeft = Infinity, jumpV = 0, jumpK = 0, jumpFlash = 0, jumpWasKey = false, jumpRun = 0
const jumpDir = new THREE.Vector3()
let jumpTo: { name: string; pos: THREE.Vector3; r: number; stand: number } | null = null
const JUMP_SPOOL = 2.2, C_LIGHT = 299_792_458
/** What a jump would take you to: the body nearest the nose within 10° (a world, a moon, the comet, the star), how far it
 *  can run along `dir` before it must drop out (short of that body, or of anything in the way). */
function jumpPlan(dir: THREE.Vector3): { to: typeof jumpTo; left: number; block: string } {
  const bodies: { name: string; pos: THREE.Vector3; r: number; stand: number }[] = [
    ...PLANETS.map((p) => ({ name: p.name, pos: p.pos, r: PLANET_R, stand: 2.5e7 })),
    ...MOONS.map((m) => ({ name: m.name, pos: m.pos, r: m.r, stand: 4e7 })),
    { name: 'THE STAR', pos: _jO, r: STAR_R, stand: STAR_HOT_JUMP },
  ]
  if (system) bodies.push({ name: 'THE COMET', pos: system.comet.pos, r: 0, stand: Math.max(4e8, system.comet.coma * 4) })
  let to: typeof jumpTo = null, best = 0.175
  for (const b of bodies) {
    _sv.subVectors(b.pos, sysPos); const d = _sv.length()
    const a = Math.acos(THREE.MathUtils.clamp(_sv.dot(dir) / Math.max(d, 1), -1, 1))
    if (a < best && d - b.r > b.stand * 1.5) { best = a; to = b }
  }
  // Along the line: stop short of the target, and of any body whose keep-out it would cross first (the comet's tails are
  // flown through — that's the show).
  // (No target: out into open space, at most 30 million km — twice across the system — before it drops you.)
  let left = 3e10, block = ''
  if (to) { left = sysPos.distanceTo(to.pos) - to.r - to.stand; block = to.name }
  for (const b of bodies) {
    if (b.name === 'THE COMET' || b === to) continue
    _sv.subVectors(b.pos, sysPos)
    const tca = _sv.dot(dir), R = b.r + b.stand * 0.7
    if (tca <= 0) continue
    const miss2 = _sv.lengthSq() - tca * tca
    if (miss2 > R * R) continue
    const enter = tca - Math.sqrt(R * R - miss2)
    if (enter < left) { left = Math.max(0, enter); block = b.name }
  }
  return { to, left, block }
}
const _jO = new THREE.Vector3(), _jX = new THREE.Vector3(1, 0, 0), _jY = new THREE.Vector3(0, 1, 0), _jE = new THREE.Vector3(), _jF = new THREE.Vector3()
/** (The star's keep-out for a jump: out where its heat starts.) */
const STAR_HOT_JUMP = 1.6e9
/** Deep enough in a body's pull that the drive won't jump: its name (or ''). */
function jumpDeep(): string {
  if (!system) return 'ORBIT'
  const nb = system.nearest(sysPos), nm = system.nearestMoon(sysPos)
  return nb.i >= 0 && nb.alt < 1.5e7 ? PLANETS[nb.i].name : nm.alt < 1e7 ? MOONS[nm.j].name : nb.i < 0 && nb.alt < STAR_HOT_JUMP ? 'THE STAR' : ''
}
/** J: start the spool, or cut a spool or a jump short. */
function jumpPress(): void {
  if (!system) return
  if (jumpState === 'spool') { jumpState = 'idle'; sound.jumpCancel(); flash('JUMP CANCELLED'); return }
  if (jumpState === 'jump') { jumpDrop(); return }
  if (jumpCool > 0) return
  const deep = jumpDeep()
  if (deep) { flash(`TOO CLOSE TO ${deep} TO JUMP`); pop(`CLIMB AWAY FROM ${deep} FIRST`); return }
  const plan = jumpPlan(flight.fwd)
  if (plan.left < 5e8) { flash(`${plan.block} IS IN THE WAY`); pop('TURN AWAY FROM IT TO JUMP'); return }
  jumpState = 'spool'; jumpT = 0; jumpTo = plan.to
  sound.jumpSpool(JUMP_SPOOL)
  flash(jumpTo ? `JUMP · ${jumpTo.name}` : 'JUMP · OPEN SPACE')
}
/** Out of the jump: a flash, a thud, down to the ship's own top speed along the way it went. */
function jumpDrop(): void {
  jumpState = 'idle'; jumpCool = 2.5; jumpFlash = 1
  const top = 85 * MACH
  flight.launch(ANCHOR, 0, top, 0)
  setAttitude(jumpDir.clone(), UP_REF.clone(), top)
  flight.cruise = 0; cruiseRamp = 0; cruiseArmed = false; cruiseRearm = 'steady'; steadyT = 0
  sound.jumpDrop(); shake(0.5)
  flash(jumpTo ? `${jumpTo.name}` : 'OUT OF THE JUMP')
  if (jumpTo) pop(`${fmtKm(Math.max(0, sysPos.distanceTo(jumpTo.pos) - jumpTo.r) / 1000)} OUT · SHIFT TO CRUISE IN`)
  fcam.snap()
}
/** A step of the jump: steering off, the speed climbing from light speed toward twelve times it, the system streaming past;
 *  out at the stop (or a step short of it). */
function jumpStep(): void {
  jumpT += STEP
  jumpV = C_LIGHT * (1 + 11 * (1 - Math.exp(-jumpT / 1.6)))
  const step = Math.min(jumpV * STEP, jumpLeft)
  sysPos.addScaledVector(jumpDir, step)
  jumpLeft -= step
  jumpRun += step
  flight.pos.copy(ANCHOR); flight.prev.copy(ANCHOR); flight.prevQuat.copy(flight.quat)
  flight.speed = jumpV; flight.vel.copy(jumpDir).multiplyScalar(jumpV); flight.cruise = 0
  // (The comet moves on; nothing rides along at this speed.)
  cometT += STEP; system!.comet.at(cometT); system!.stepFlare(STEP, sysPos)
  sunHeat = Math.max(0, sunHeat - STEP * 0.5)
  flight.syncTo(player)
  player.hull = 100; player.boost = 1
  runTime += STEP
  if (jumpLeft <= 1) jumpDrop()
}
/** ORBIT's step: flight in free space, cruise, the system moving past the anchored craft, arrival. */
function systemStep(): void {
  if (!flyForced) readFlight()
  // The jump drive: J (or the pad's Y) pressed; S cuts a spool or a jump short.
  {
    const key = input.isDown('KeyJ') || [...(navigator.getGamepads ? navigator.getGamepads() : [])].some((p) => p?.buttons[3]?.pressed)
    if (key && !jumpWasKey && !flyForced) jumpPress()
    jumpWasKey = key
    jumpCool = Math.max(0, jumpCool - STEP)
    if (fc.brake && jumpState !== 'idle') jumpPress()
    if (jumpState === 'spool') {
      jumpT += STEP
      if (jumpT >= JUMP_SPOOL) {
        // Locked on: the way to the target (or the nose's), and how far it may run.
        if (jumpTo) jumpDir.subVectors(jumpTo.pos, sysPos).normalize(); else jumpDir.copy(flight.fwd)
        const plan = jumpPlan(jumpDir)
        jumpLeft = plan.left; jumpTo = plan.to ?? jumpTo
        if (jumpLeft < 5e8) { jumpState = 'idle'; sound.jumpCancel(); flash(`${plan.block} IS IN THE WAY`) }
        else { jumpState = 'jump'; jumpT = 0; jumpV = C_LIGHT; jumpFlash = 0.8; sound.jumpGo(); shake(0.7); setAttitude(jumpDir.clone(), UP_REF.clone(), jumpV) }
      }
    }
  }
  if (jumpState === 'jump') { jumpStep(); return }
  const nb = system!.nearest(sysPos)
  // Near a planet "up" is its up (level flight, banking, the view); far out, the system's.
  if (nb.i >= 0) {
    const rn = _sn.subVectors(sysPos, PLANETS[nb.i].pos).normalize()
    // (Full within 5,000 km — a world's handover leaves you at 1,500 km, level — none past 40,000: out
    //  there no "up", A/D yaw about the craft's own top and the view rolls with it. It held the planet's
    //  up out to 400,000 km, so wings-level kept the spawn's planet dead under the nose.)
    const w = 1 - THREE.MathUtils.smoothstep(nb.alt, 5e6, 4e7)
    UP_REF.copy(rn)
    FLY_LEVEL.k = w
  } else FLY_LEVEL.k = 0
  // Near a moon, its up (full within a third of its radius, none past two): skimming one, the horizon level — it
  // stood on end, the moon off to one side.
  {
    const nm = system!.nearestMoon(sysPos), mo = MOONS[nm.j]
    if (nm.alt < 2 * mo.r && (nb.i < 0 || nm.alt < nb.alt)) {
      UP_REF.copy(_sn.subVectors(sysPos, mo.pos).normalize())
      FLY_LEVEL.k = 1 - THREE.MathUtils.smoothstep(nm.alt, mo.r / 3, 2 * mo.r)
    }
  }
  // Cruise: Shift scales the speed with the distance to the body AHEAD (half of it a second) — a
  // planet millions of km off is seconds away, and you slow by yourself as you close on it. Bodies more
  // than 60° off the nose don't count (you are not flying into them); with none ahead, the nearest.
  // (It was always the nearest: aimed away from RED MESA at VERDANT, Shift went to 19,000 km/s off RED
  //  MESA's distance before the nose came round, and you dived into RED MESA.)
  // It builds over ~2 s, by orders of magnitude (from Mach 85 to the full cruise, evenly in log), so a
  // nose still swinging onto its target doesn't carry you a million km the wrong way.
  let ahead = Infinity
  {
    const f = flight.fwd
    // (A plain loop: a closure each step for this added up.)
    for (let i = 0; i < PLANETS.length; i++) { _sv.subVectors(PLANETS[i].pos, sysPos); const d = _sv.length(); if (_sv.dot(f) > 0.5 * d) ahead = Math.min(ahead, d - PLANET_R) }
    const ds = sysPos.length()
    // (The star: its surface — you can fly in, and burn: below.)
    if (-sysPos.dot(f) > 0.5 * ds) ahead = Math.min(ahead, ds - STAR_R)
    for (let j = 0; j < MOONS.length; j++) { _sv.subVectors(MOONS[j].pos, sysPos); const d = _sv.length(); if (_sv.dot(f) > 0.5 * d) ahead = Math.min(ahead, d - MOONS[j].r - MOON_KEEP) }
    // (The belt, from outside it: you arrive 60,000 km in, where the rocks are thick.)
    if (beltDensity(sysPos) < 0.05) { const e = beltEntry(sysPos, f); if (e < Infinity) ahead = Math.min(ahead, e + 6e7) }
    // (The comet: you arrive at its coma's edge.)
    { const co = system!.comet; _sv.subVectors(co.pos, sysPos); const d = _sv.length(); if (_sv.dot(f) > 0.5 * d) ahead = Math.min(ahead, d - co.coma * 0.6) }
  }
  // (Never past a tenth of light speed — the player: "going multiple light speeds is very annoying, max should be 1/10
  //  light speed". It went to 0.5× the distance ahead per second: tens of millions of km/s far out.)
  let safe = Math.min(C_MAX, 0.5 * Math.max(ahead < Infinity ? ahead : nb.alt, 0))
  const top = 85 * MACH
  // (In the belt with the cruise ended: down to the ship's own top speed, among the rocks — the far world ahead set
  //  the slow-down, and it took minutes to come down from 37,000 km/s.)
  if (wasInBelt && !(fc.burner && cruiseArmed)) safe = 0
  // (Steering never speeds you up: while you pitch or turn the build-up waits and the cruise can't rise. The user:
  //  climbing out with Shift, then looking down at the world — "your speed in light speed and you being 5-6 million km
  //  away, even though 2-5 sec ago you were only 5000 km away": the nose swinging past open space and the star.)
  const steering = Math.abs(fc.pitch) > 0.05 || Math.abs(fc.turn) > 0.05
  steadyT = steering ? 0 : steadyT + STEP
  if (!fc.burner || (cruiseRearm === 'steady' && steadyT > 0.75)) cruiseArmed = true
  // S is the retro (the player: "in space I can never stop if I want to"): it ends the cruise — Shift again to go on —
  // sheds it in a couple of seconds, and below Mach 85 the craft's own brake takes you to a stop (flight.ts).
  if (fc.brake) { cruiseArmed = false; cruiseRearm = 'release' }
  const burn = fc.burner && cruiseArmed
  const was = flight.cruise
  cruiseRamp = burn ? (steering ? cruiseRamp : Math.min(1, cruiseRamp + STEP / 2)) : 0
  if (burn && safe > top) flight.cruise = Math.max(flight.speed > top ? Math.min(flight.speed, safe) : top, top * Math.pow(safe / top, cruiseRamp * cruiseRamp * (3 - 2 * cruiseRamp)))
  else if (flight.speed > top) {
    // Off Shift the cruise winds down by itself, S four times as fast — on the speed itself: as a cruise target re-taken
    // from the speed each step, the craft's easing toward it shed a tenth of light speed at ~15% a second.
    // (Braking, on through Mach 85 — held there as a cruise, the craft's own brake never got its turn.)
    flight.speed = fc.brake ? flight.speed * Math.exp(-4 * STEP) : Math.max(top, flight.speed * Math.exp(-1.4 * STEP))
    flight.cruise = fc.brake ? (flight.speed > top ? flight.speed : 0) : Math.min(flight.speed, Math.max(safe, top))
  } else flight.cruise = 0
  if (steering && flight.cruise > Math.max(was, top)) flight.cruise = Math.max(was, top)
  if (testSpeed > 0) flight.cruise = testSpeed
  flight.step(STEP, fc, world)
  // The system moves, not the craft (it stays where the GPU's precision is).
  _sv.subVectors(flight.pos, ANCHOR)
  sysPos.add(_sv)
  // The comet moves on; near it you ride along in its frame (all of its motion within 500,000 km, none past 2
  // million) — it crosses the system at 10,000-60,000 km/s, and at a ship's speeds you could never stay in its tail.
  {
    const co = system!.comet
    cometT += STEP
    co.at(cometT)
    // The star's flares; one going off within ~5 million km of you is news.
    if (system!.stepFlare(STEP, sysPos) && sysPos.length() - STAR_R < 5e9) { pop('A SOLAR FLARE · ITS HEAT IS COMING · TURN AWAY'); sound.thunder(sysPos.length() * 1e-6, 0, false, true) }
    const w = 1 - THREE.MathUtils.smoothstep(sysPos.distanceTo(co.pos), 5e8, 2e9)
    if (w > 0) sysPos.addScaledVector(co.delta, w)
  }
  // The belt's rocks are solid: clip one and you're shoved off its surface and lose most of your speed.
  if (belt) for (const r of belt.rocks) {
    const dx = sysPos.x - r.x, dy = sysPos.y - r.y, dz = sysPos.z - r.z, d2 = dx * dx + dy * dy + dz * dz, rr = r.r * 0.92 + 18
    if (d2 >= rr * rr) continue
    const d = Math.sqrt(d2) || 1
    sysPos.set(r.x + (dx / d) * rr, r.y + (dy / d) * rr, r.z + (dz / d) * rr)
    // (By the speed into it: a touch at a crawl slides you off; a fixed 60% and a full kick made a nudge a smash.)
    const vin = Math.max(0, -(flight.fwd.x * dx + flight.fwd.y * dy + flight.fwd.z * dz) / d) * flight.speed, amp = THREE.MathUtils.smoothstep(vin, 20, 1500)
    flight.speed *= 1 - 0.6 * amp; flight.cruise = 0
    beltBump = Math.max(beltBump, amp); flightPunch = Math.min(flightPunch, -5 * amp)
  }
  beltBump = Math.max(0, beltBump - STEP * 1.5)
  // Cruising into the belt ends the cruise, as arriving at a world does: you coast down among the rocks, and Shift
  // again takes you on. (It slowed you to the edge, then — inside, nothing ahead to slow for — sped you out the far
  // side at 1.7 million km/s.)
  {
    const inBelt = beltDensity(sysPos) > 0.05
    if (inBelt && !wasInBelt && flight.cruise > 0) { cruiseArmed = false; cruiseRearm = 'release'; flash('THE BELT · SHIFT AGAIN TO GO ON') }
    wasInBelt = inBelt
  }
  // (prev too, onto the anchor: the frame blends prev → pos, and prev one step back drew the ship up
  //  to 190 km behind the camera at cruise — it vanished.)
  flight.pos.sub(_sv); flight.prev.copy(flight.pos)
  // Never into the star: no nearer than its corona's heat lets you — the cruise eases you to it (ahead, above), and
  // there the way in is shut (it ran on at 25,000 km/s into an invisible wall, the screen white).
  // (Now no wall — "fly in and burn": its heat, from 1.5 million km over its surface — the HEAT gauge, the hull aglow,
  //  the screen reddening — and at 200,000 km you burn up and come to again 3 million km out, facing away. The wall at
  //  30,000 km stopped you with no reason you could see.)
  {
    // (The heat builds toward what this height would settle at, and sheds as you pull away: within 100,000 km it climbs
    //  past full, a few seconds' dive.)
    // (A flare's wave on the side it went off adds its heat — out to ~3.5 million km: turn away from it.)
    const alt = sysPos.length() - STAR_R, q = starHeatAt(alt) + 0.95 * system!.flareHeat(sysPos)
    sunHeat += (q - sunHeat) * (1 - Math.exp(-STEP / (q > sunHeat ? STAR_TAU_UP : STAR_TAU_DOWN)))
    if (sunHeat < 1e-4) sunHeat = 0
    if (sunHeat >= 1) {
      flash('BURNT UP'); pop('THE STAR\'S HEAT · DON\'T LINGER INSIDE 100,000 KM'); sound.explosion(0, 2); shake(1); sunFlash = 1
      _sn.copy(sysPos).normalize()
      sysPos.copy(_sn).multiplyScalar(STAR_R + STAR_RESPAWN)
      const side = new THREE.Vector3().crossVectors(_sn, new THREE.Vector3(0, 1, 0)).normalize(), up = new THREE.Vector3().crossVectors(side, _sn)
      flight.launch(ANCHOR, 0, 0, 0)
      setAttitude(_sn.clone(), up, 0)
      cruiseRamp = 0; cruiseArmed = false; cruiseRearm = 'release'
      fcam.snap(); camBlend = 0
      sunHeat = 0
    }
  }
  // Nor through a moon: skim it as low as you dare (the player: "skim low, hit = bounce"; it held you 60 km up with no
  // reason you could see) — touch its ground and you're thrown off it, your travel turned up off the surface and most
  // of your speed gone, with a jolt, as off the belt's rocks.
  {
    const nm = system!.nearestMoon(sysPos)
    // (Over its ground in relief: a crater's rim stands up to ~2 km, its floor as far down.)
    const gh = nm.alt < 2e5 ? moonGround(nm.j, sysPos) : 0
    if (nm.alt - gh < MOON_TOUCH) {
      const mo = MOONS[nm.j]
      _sn.subVectors(sysPos, mo.pos).normalize()
      sysPos.copy(mo.pos).addScaledVector(_sn, mo.r + gh + MOON_TOUCH + 300)
      const vn = flight.fwd.dot(_sn), vin = Math.max(0, -vn) * flight.speed, amp = THREE.MathUtils.smoothstep(vin, 20, 1500)
      if (vn < 0.2) {
        // (The nose turned off the ground — mirrored by how hard you came in, tipped up a little — a few degrees a
        //  step, the roll kept: set whole, a touch at a crawl flipped the craft 180° and levelled its wings in a frame.)
        _sv.copy(flight.fwd).addScaledVector(_sn, -(1 + amp) * Math.min(vn, 0) + 0.05 + 0.2 * amp).normalize()
        flight.nudgeNose(_sv, 0.03 + 0.15 * amp)
        flight.speed *= 1 - 0.65 * amp
      }
      flight.cruise = 0; cruiseArmed = false; cruiseRearm = 'release'
      beltBump = Math.max(beltBump, amp); flightPunch = Math.min(flightPunch, -5 * amp); shake(0.6 * amp)
      if (!moonScrape && amp > 0.15) { sound.explosion(0, 0.3 + 0.5 * amp); pop('SCRAPED THE SURFACE'); moonScrape = true }
    } else if (nm.alt - gh > MOON_TOUCH * 4) moonScrape = false
  }
  flight.syncTo(player)
  player.hull = 100
  // (The spool: the engines winding up with it.)
  if (jumpState === 'spool') player.boost = Math.max(player.boost, jumpT / JUMP_SPOOL)
  { const v = visuals.get(player)!; for (const t of [...v.trail, ...v.vapour]) t.reset() }
  runTime += STEP
  // Down to a planet: within 400 km of it, heading in — that world takes over, mid-descent.
  const n2 = system!.nearest(sysPos)
  if (n2.i >= 0 && !swapPending && runTime > 2) {
    const pl = PLANETS[n2.i]
    const rn = _sn.subVectors(sysPos, pl.pos).normalize()
    const radial = flight.vel.dot(rn)
    if (n2.alt < 50000) sysPos.copy(pl.pos).addScaledVector(rn, PLANET_R + 50000)
    // (Started at 3,000 km: the world boots while you keep flying in, and takes over when ready.)
    // (Booted ahead, dormant, from 20,000 km on the way in: at the handover it only wakes and cross-fades —
    // booting at 3,000 km stalled the flight 0.6-1 s right at the moment of arrival.)
    // (The star's height where you are coming down, in 4° steps — the world boots with that light; a steady descent
    //  keeps the same step, so the world booted at 20,000 km is the one woken.)
    const sunel = Math.round(Math.asin(THREE.MathUtils.clamp(-sysPos.dot(rn) / sysPos.length(), -1, 1)) * (180 / Math.PI) / 4) * 4
    if (n2.alt < 2e7 && radial < 0) prewarm(COURSES.find((c) => biomeOf(c.id) === pl.biome)!.id, 'live-arrive', sunel)
    if (n2.alt < 3000000 && radial < 0) swapTo(COURSES.find((c) => biomeOf(c.id) === pl.biome)!.id, 'live-arrive', sunel)
  }
}
// The bodies' markers (ORBIT): a diamond where each is, its name and distance beside it — placed where they don't
// overlap each other or the HUD, the one you're pointed at first; off screen (or behind you) an arrow on a ring inset
// from the screen's edge. (The user: "need better markers" — every world's label stacked in a column, pinned ones in
// dark chips piled over the speed readout, a label under the NEAREST box: names were nudged down 26 px at a time from a
// fixed margin, the HUD's real boxes never looked at.)
interface SysMark { el: HTMLElement; n: HTMLElement; d: HTMLElement; name: string; pos: THREE.Vector3; r: number; moon: boolean; cls: string; txt: string; x: number; y: number; on: boolean; ang: number; dist: number }
const sysMarks: SysMark[] = []
function newSysMark(name: string, pos: THREE.Vector3, r: number, moon: boolean): SysMark {
  const el = document.createElement('div'); el.className = moon ? 'sysmark moon' : 'sysmark'
  el.innerHTML = '<i></i><span><b></b><em></em></span>'
  document.body.append(el)
  return { el, n: el.querySelector('b')!, d: el.querySelector('em')!, name, pos, r, moon, cls: '', txt: '', x: 0, y: 0, on: false, ang: 0, dist: 0 }
}
/** The belt's marker: the nearest point on its middle circle (its distance to the ring's edge). */
const beltMark = new THREE.Vector3()
const _sm = new THREE.Vector3()
/** The HUD's boxes the markers keep out of (re-read twice a second: the NEAREST box grows and shrinks with its text). */
let hudRects: { l: number; t: number; r: number; b: number }[] = [], hudRectT = 0
const sysOrder: SysMark[] = []
const _lab: { l: number; t: number; r: number; b: number }[] = []
const hits = (l: number, t: number, r: number, b: number): boolean => {
  for (const q of hudRects) if (l < q.r && r > q.l && t < q.b && b > q.t) return true
  for (const q of _lab) if (l < q.r && r > q.l && t < q.b && b > q.t) return true
  return false
}
const fmtKm = (km: number): string => (km > 1e6 ? (km / 1e6).toFixed(1) + 'M KM' : km > 10000 ? Math.round(km / 1000) + 'K KM' : Math.round(km).toLocaleString('en') + ' KM')
function drawSysMarks(dt = 0): void {
  const show = IN_SYSTEM && mode === 'free'
  if (!sysMarks.length && system) {
    for (const p of PLANETS) sysMarks.push(newSysMark(p.name, p.pos, PLANET_R, false))
    sysMarks.push(newSysMark('THE COMET', system.comet.pos, 0, false), newSysMark('THE BELT', beltMark, (BELT_RO - BELT_RI) / 2, false))
    for (const m of MOONS) sysMarks.push(newSysMark(m.name, m.pos, m.r, true))
  }
  beltMark.set(sysEye.x, 0, sysEye.z).setLength((BELT_RI + BELT_RO) / 2)
  const W = innerWidth, H = innerHeight
  hudRectT -= dt
  if (show && hudRectT <= 0) {
    hudRectT = 0.5
    hudRects = []
    for (const id of ['#score', '#mach', '#ctlhint', '#pausebtn', '#pops', '#hints']) {
      const e = document.querySelector(id) as HTMLElement | null
      if (!e || e.style.display === 'none' || e.style.opacity === '0') continue
      const q = e.getBoundingClientRect()
      if (q.width > 0 && q.height > 0) hudRects.push({ l: q.left - 10, t: q.top - 8, r: q.right + 10, b: q.bottom + 8 })
    }
  }
  // Where each is: on screen, or off it (the direction on screen it lies toward), and how far off the view's middle.
  sysOrder.length = 0
  for (const m of sysMarks) {
    _sv.subVectors(m.pos, sysEye)
    m.dist = _sv.length() - m.r
    // (The belt's only from outside it; the moons' only within 3 million km — out there specks beside their world.)
    // (In a jump only its target's: the rest stream past too fast to mean anything.)
    // (Just out of a jump, a second of the world you came to alone — every label at once crowded its arrival. And a world
    //  or moon filling 40 px or more needs no diamond on it: you can see it, and the mark covered it.)
    const bigPx = m.r > 0 && m.pos !== beltMark ? Math.asin(Math.min(1, m.r / Math.max(m.dist + m.r, 1))) / (THREE.MathUtils.degToRad(camera.fov) / H) : 0
    const want = show && !(m.pos === beltMark && m.dist < 0) && !(m.moon && m.dist > 3e9) && (jumpState !== 'jump' || (!!jumpTo && m.name === jumpTo.name)) && !(jumpCool > 1.5 && m.name !== jumpTo?.name)
    if (!want) { if (m.cls !== 'off') { m.cls = 'off'; m.el.className = 'sysmark off' } continue }
    _sm.copy(_sv).normalize().transformDirection(camera.matrixWorldInverse) // camera space: −z ahead
    m.ang = Math.acos(THREE.MathUtils.clamp(-_sm.z, -1, 1))
    m.on = false
    if (_sm.z < 0) {
      project(_sv.normalize().multiplyScalar(1000).add(camera.position))
      m.x = (_sv.x * 0.5 + 0.5) * W; m.y = (-_sv.y * 0.5 + 0.5) * H
      m.on = m.x > 24 && m.x < W - 24 && m.y > 24 && m.y < H - 24
    }
    if (!m.on) {
      // On the ring inset from the edge, toward where it lies (behind you: the side it lies to).
      let dx = _sm.x, dy = -_sm.y
      if (Math.hypot(dx, dy) < 1e-4) dy = 1
      const hx = W / 2 - 40, hy = H / 2 - 40, k = Math.min(hx / Math.max(Math.abs(dx), 1e-6), hy / Math.max(Math.abs(dy), 1e-6))
      // (Snapped onto the ring exactly: the edge it lies on decides the arrow's way and its label's side.)
      m.x = W / 2 + dx * k; m.y = H / 2 + dy * k
    }
    // (Moons only on screen; a world or moon filling 40 px or more on screen needs no mark on it — you can see it. Unless
    //  something is in front of it: the world below the moon you skim is behind that moon's ground.)
    if ((m.moon && !m.on) || (m.on && bigPx >= 40 && !hiddenBehind(m.pos, m.r))) { if (m.cls !== 'off') { m.cls = 'off'; m.el.className = 'sysmark off' } continue }
    sysOrder.push(m)
  }
  // (May the drive jump from here?)
  const jumpOpen = show && jumpState === 'idle' && jumpCool <= 0 && !jumpDeep()
  // Placed in turn: what you're pointed at first, then worlds on screen, the comet and the belt, moons; then the arrows.
  const rank = (m: SysMark): number => (m.on ? (m.moon ? 2 : 0) + Math.min(m.ang, 3) * 0.3 : 3 + Math.log10(Math.max(1, m.dist)) * 0.05)
  sysOrder.sort((a, b) => rank(a) - rank(b))
  _lab.length = 0
  // (Every diamond on screen first: a label never covers another body's mark.)
  for (const m of sysOrder) if (m.on && !hudRects.some((q) => m.x > q.l && m.x < q.r && m.y > q.t && m.y < q.b)) _lab.push({ l: m.x - 6, t: m.y - 6, r: m.x + 6, b: m.y + 6 })
  const E = 40
  const place = (m: SysMark, x: number, y: number, opts: string[], lines: string[], lw: number, lh: number, cls0: string): void => {
    let side = ''
    for (const o of opts) {
      const l = o === 'r' ? x + 12 : o === 'l' ? x - 12 - lw : x - lw / 2, t = o === 'a' ? y - 12 - lh : o === 'b' ? y + 12 : y - lh / 2
      if (l < 4 || l + lw > W - 4 || t < 4 || t + lh > H - 4 || hits(l, t, l + lw, t + lh)) continue
      side = o; _lab.push({ l, t, r: l + lw, b: t + lh }); break
    }
    const cls = `${cls0}${side ? ' s' + side : ' bare'}`
    if (m.cls !== cls) { m.cls = cls; m.el.className = cls }
    // (A stacked label's own top: the class's offsets are for one line.)
    const top = lines.length > 1 && side ? `${side === 'a' ? -12 - lh : side === 'b' ? 12 : -lh / 2}px` : ''
    const sp = m.el.querySelector('span') as HTMLElement
    if (sp.style.top !== top) sp.style.top = top
    const txt = lines.join('|')
    if (side && m.txt !== txt) {
      m.txt = txt
      if (lines.length === 1) { const [nm, km] = lines[0].split('\t'); m.n.textContent = nm; m.d.textContent = km; if (m.n.parentElement!.childElementCount > 2) m.n.parentElement!.replaceChildren(m.n, m.d) }
      else m.n.parentElement!.innerHTML = lines.map((ln) => { const [nm, km] = ln.split('\t'); return `<b>${nm}</b><em>${km}</em>` }).join('<br>')
      if (lines.length > 1) { m.n = m.el.querySelector('b')!; m.d = m.el.querySelector('em')! }
    }
    moveTo(m.el, x, y)
  }
  // On screen: the diamond where the body is, its label beside it (right, left, above, below) where it fits; else alone.
  for (const m of sysOrder) {
    if (!m.on) continue
    // (Under a HUD box — the world below you behind the speed readout — an arrow just outside the box's nearest side,
    //  pointing in at it, its label beside: dropped, the world you orbit went unnamed.)
    const q = hudRects.find((q) => m.x > q.l && m.x < q.r && m.y > q.t && m.y < q.b)
    if (q) {
      const dl = m.x - q.l, dr = q.r - m.x, dt = m.y - q.t, db = q.b - m.y, mn = Math.min(dl, dr, dt, db)
      const ax = mn === dl ? q.l - 10 : mn === dr ? q.r + 10 : m.x, ay = mn === dt ? q.t - 10 : mn === db ? q.b + 10 : m.y
      const dir = mn === dl ? 'ar' : mn === dr ? 'al' : mn === dt ? 'ad' : 'au'
      const km = fmtKm(m.dist / 1000), cw = 7.8
      _lab.push({ l: ax - 9, t: ay - 9, r: ax + 9, b: ay + 9 })
      place(m, ax, ay, dir === 'ar' ? ['l', 'a', 'b'] : dir === 'al' ? ['r', 'a', 'b'] : dir === 'ad' ? ['a', 'l', 'r'] : ['b', 'l', 'r'], [`${m.name}\t${km}`], (m.name.length + km.length + 2) * cw + 14, 16, `sysmark edge ${dir}`)
      continue
    }
    // (The one under the nose, when the drive could take you there, says so: · J.)
    const jHere = jumpOpen && m.ang < 0.175 && m.pos !== beltMark && m.dist > 1e8
    const km = fmtKm(m.dist / 1000) + (jHere ? ' · J JUMP' : ''), cw = m.moon ? 7.6 : 8.6
    place(m, m.x, m.y, ['r', 'l', 'a', 'b'], [`${m.name}\t${km}`], (m.name.length + km.length + 2) * cw + 14, m.moon ? 14 : 16, `sysmark${m.moon ? ' moon' : ''}${m.ang < 0.12 ? ' aim' : ''}`)
  }
  // Off screen: an arrow on a ring inset from the edge toward each. Arrows within ~70 px of each other along an edge are
  // one arrow (the nearest body's) with every name in its label, stacked toward the screen's middle — never a label
  // between two arrows, never a dropped name (the critics: the parent world below you went unnamed). Slid along the
  // edge to the nearest spot clear of the HUD's boxes.
  _edge.length = 0
  for (const m of sysOrder) if (!m.on) _edge.push(m)
  const side0 = (m: SysMark): string => (m.y <= E + 0.5 ? 't' : m.y >= H - E - 0.5 ? 'b' : m.x <= E + 0.5 ? 'l' : 'r')
  const along = (m: SysMark): number => (side0(m) === 't' || side0(m) === 'b' ? m.x : m.y)
  _edge.sort((a, b) => (side0(a) < side0(b) ? -1 : side0(a) > side0(b) ? 1 : along(a) - along(b)))
  for (let i = 0; i < _edge.length;) {
    const sd = side0(_edge[i]), start = i
    let j = i + 1
    while (j < _edge.length && side0(_edge[j]) === sd && along(_edge[j]) - along(_edge[j - 1]) < 70) j++
    const group = _edge.slice(start, j)
    i = j
    // The head: the nearest body of the group; its arrow sits at the group's middle.
    group.sort((a, b) => a.dist - b.dist)
    const head = group[0]
    for (const m of group.slice(1)) if (m.cls !== 'off') { m.cls = 'off'; m.el.className = 'sysmark off' }
    const horiz = sd === 't' || sd === 'b'
    const mid = group.reduce((a, m) => a + along(m), 0) / group.length
    let x = horiz ? mid : head.x, y = horiz ? head.y : mid
    const lo = E, hi = horiz ? W - E : H - E
    let best = -1
    for (let k = 0; k < 160; k++) {
      const c = (horiz ? x : y) + (k & 1 ? 1 : -1) * Math.ceil(k / 2) * 6
      if (c < lo || c > hi) continue
      const ax = horiz ? c : x, ay = horiz ? y : c
      if (!hits(ax - 9, ay - 9, ax + 9, ay + 9)) { best = c; break }
    }
    if (best < 0) { if (head.cls !== 'off') { head.cls = 'off'; head.el.className = 'sysmark off' } continue }
    if (horiz) x = best; else y = best
    _lab.push({ l: x - 9, t: y - 9, r: x + 9, b: y + 9 })
    const lines = group.slice(0, 3).map((m) => `${m.name}\t${fmtKm(m.dist / 1000)}`)
    if (group.length > 3) lines[2] = `+${group.length - 2} MORE\t`
    const lw = Math.max(...lines.map((ln) => ln.length + 1)) * 7.8 + 14, lh = 16 * lines.length
    const opts = sd === 't' ? ['b', 'r', 'l'] : sd === 'b' ? ['a', 'r', 'l'] : sd === 'l' ? ['r', 'b', 'a'] : ['l', 'b', 'a']
    const arrow = sd === 't' ? 'au' : sd === 'b' ? 'ad' : sd === 'l' ? 'al' : 'ar'
    place(head, x, y, opts, lines, lw, lh, `sysmark edge ${arrow}`)
  }
}
const _edge: SysMark[] = []
/** Whether a body (centre, radius) is hidden from the eye behind a nearer world or moon. */
function hiddenBehind(pos: THREE.Vector3, r: number): boolean {
  const d = _hb.subVectors(pos, sysEye), L = d.length()
  d.divideScalar(L)
  const test = (c: THREE.Vector3, cr: number): boolean => {
    if (c === pos) return false
    _hb2.subVectors(c, sysEye)
    const t = _hb2.dot(d)
    return t > 0 && t < L - r && _hb2.lengthSq() - t * t < cr * cr
  }
  for (const m of MOONS) if (test(m.pos, m.r)) return true
  for (const p of PLANETS) if (test(p.pos, PLANET_R)) return true
  return false
}
const _hb = new THREE.Vector3(), _hb2 = new THREE.Vector3()
post.attachSpace(space.scene, camera)
/** This world's moons in its own sky: where each stands from where you are over the planet (its frame: the system's
 *  turned back by uSkyM), how big, its face — the ground's sky dome and the space pass both draw them. */
const WORLD_MOONS = MOONS.filter((m) => PLANETS[m.planet].biome === BIOME)
const _mUp = new THREE.Vector3(), _mRel = new THREE.Vector3(), _mInv = new THREE.Matrix3()
function updateMoonSky(alt: number): void {
  const U = SPACE_U, pl = PLANETS.find((p) => p.biome === BIOME)
  _mInv.copy(U.uSkyM.value).transpose()
  _mUp.set(0, 1, 0).applyMatrix3(U.uSkyM.value).normalize()
  for (let j = 0; j < MOONS_PER_WORLD; j++) {
    const m = WORLD_MOONS[j], D = U.uMoonD.value[j]
    if (!m || !pl) { D.w = 0; continue }
    _mRel.copy(m.pos).sub(pl.pos).addScaledVector(_mUp, -(PLANET_R + Math.max(0, alt)))
    const dist = _mRel.length()
    _mRel.divideScalar(dist).applyMatrix3(_mInv)
    D.set(_mRel.x, _mRel.y, _mRel.z, Math.asin(m.r / dist))
    U.uMoonK.value[j].set(m.kind, m.seed, 0, 0); U.uMoonC1.value[j].set(...m.c1); U.uMoonC2.value[j].set(...m.c2)
  }
  if (WORLD_MOONS[0]) U.uMoonL.value.copy(WORLD_MOONS[0].pos).negate().normalize()
}
/** Climbing: the sky dome thins, the flat world dissolves into the planet, the haze thins. */
let spaceOff = false
let spaceMusic = false
/** Tests: hold a speed (m/s; 0 = off). */
let testSpeed = 0
function updateSpace(realDt = 1 / 60): void {
  if (system) {
    post.setSpace(true)
    world.sky.visible = false; world.deck.visible = false
    const sm0 = (world.sky.material as THREE.ShaderMaterial).uniforms
    sm0.uAir.value = 0
    sysEye.copy(sysPos).add(camera.position).sub(ANCHOR)
    // The jump's look: the stars starting to stretch through the spool, streaming in the jump, gone half a second after.
    {
      // (The spool only hints at it — a fifth — so the jump itself lands as the change.)
      const jw = jumpState === 'jump' ? 1 : jumpState === 'spool' ? 0.18 * (jumpT / JUMP_SPOOL) ** 2 : 0
      jumpK += (jw - jumpK) * (1 - Math.exp(-realDt * (jw > jumpK ? (jumpState === 'jump' ? 12 : 5) : 3)))
      if (jumpK < 0.002) jumpK = 0
      // (A flash of a fifth of a second: up in a frame, gone in ~0.25 s.)
      jumpFlash = Math.max(0, jumpFlash - realDt * 4)
      system.warp = jumpK
      const U = system.mat.uniforms, wd = jumpState === 'spool' ? flight.fwd : jumpDir
      U.uWarp.value.set(wd.x, wd.y, wd.z, jumpK)
      // (The streak field turns slowly round the heart, ~8° a second.)
      _jE.crossVectors(wd, Math.abs(wd.y) > 0.9 ? _jX : _jY).normalize(); _jF.crossVectors(wd, _jE)
      const ra = time * 0.14
      ;(U.uWarpE1.value as THREE.Vector3).copy(_jE).multiplyScalar(Math.cos(ra)).addScaledVector(_jF, Math.sin(ra))
      ;(U.uWarpE2.value as THREE.Vector3).crossVectors(wd, U.uWarpE1.value as THREE.Vector3)
      const ws = jumpState === 'jump' ? THREE.MathUtils.clamp((jumpV / C_LIGHT - 1) / 9, 0, 1) : 0
      U.uWarpS.value += (ws - U.uWarpS.value) * Math.min(1, realDt * 4)
      U.uWarpT.value = (U.uWarpT.value + realDt * (0.2 + 2.4 * jumpK) * (0.7 + 0.8 * U.uWarpS.value)) % 1000
      U.uWarpF.value = jumpFlash * jumpFlash
    }
    // The nearest moon's ground in relief, close in; the pass lays only a plain tone under it.
    if (moonPatch) {
      const nm = system.nearestMoon(sysEye), mo = MOONS[nm.j], amp = moonRelief(nm.alt)
      _mgRel.subVectors(mo.pos, sysEye)
      const pxA = (THREE.MathUtils.degToRad(camera.fov) / Math.max(1, innerHeight * renderer.getPixelRatio())) * 1.0
      moonPatch.update(mo, _mgRel, camera.position, _sDir.copy(sysEye).negate().normalize(), amp, pxA)
      if (amp > 0) {
        system.skipMoon = nm.j
        system.skipN.copy(_mgRel).multiplyScalar(-1).normalize()
        system.skipCos = Math.cos((moonPatch.reach * 0.88) / mo.r)
        if (camera.far < moonPatch.reach * 1.15) { camera.far = moonPatch.reach * 1.15; camera.updateProjectionMatrix() }
      } else system.skipMoon = -1
    }
    system.update(camera, sysEye, time)
    space.quad.material = system.pass
    dust.update(realDt, flight.vel, camera.position, true)
    if (belt) {
      belt.thin = tier === 'low'
      belt.update(sysPos, ANCHOR, flight.speed)
      // (The far plane out to the big asteroids, 160 km: the world's 60 km cut them off.)
      if (camera.far < 2e5) { camera.far = 2e5; camera.updateProjectionMatrix() }
    }
    space.vac = 1
    world.hemi.intensity = world.hemiK * 0.12
    world.sunLight.position.copy(sysEye).negate().normalize() // (the star lights the ship)
    // The star's light on the ship by the square of the distance (RED MESA's orbit the measure, to 14×): close in, its
    // sunlit side blazes while the eye stops down for the star.
    const sd = sysEye.length()
    if (sunBase < 0) sunBase = world.sunLight.intensity
    // (Capped at 6×, and the eye adapts to it below: at 14× the craft blew out to pure white chasing the comet past
    //  the star.)
    sysLightK = THREE.MathUtils.clamp((4.7e9 / sd) ** 2, 1, 6)
    world.sunLight.intensity = sunBase * sysLightK
    // How much of the view the star fills: the eye adapts to it (below, with the exposure) — up close its surface, not
    // a white screen. ("stays bright even up close (camera should adjust exposure maybe?)")
    const sAng = Math.asin(Math.min(1, STAR_R / sd))
    camera.getWorldDirection(_vDir); _sDir.copy(sysEye).negate().normalize()
    const off = Math.acos(THREE.MathUtils.clamp(_vDir.dot(_sDir), -1, 1))
    const half = THREE.MathUtils.degToRad(camera.fov) * 0.5 * Math.max(1, camera.aspect)
    sysCover = off < half + sAng ? THREE.MathUtils.clamp((sAng / half) ** 2, 0, 1) * THREE.MathUtils.clamp((half + sAng - off) / (2 * sAng + 1e-6), 0, 1) + 0.04 * THREE.MathUtils.smoothstep(sAng, 0.002, 0.05) * (off < half ? 1 : 0) : 0
    WORLD_FADE.uWorldFade.value.set(0, 1, 1, 1)
    drawSysMarks(realDt)
    return
  }
  const alt = camera.position.y
  // (FREE ROAM up high, and an ORBIT race — which is all up high.)
  const upHigh = mode === 'free' || ((mode === 'race' || mode === 'title') && race.isAir)
  const on = upHigh && alt > 2500 && !spaceOff
  post.setSpace(on)
  const sm = (world.sky.material as THREE.ShaderMaterial).uniforms
  const wf = WORLD_FADE.uWorldFade.value
  world.sky.visible = !on
  // RE-ENTRY: its orbital sun over the limb up high, swung to the ground's low dawn sun through the burn (110–45 km) —
  // the space pass's and the craft's light alike (terrain.ts REENTRY_ORBIT_SUN).
  if (course.def.air?.model) {
    const k = THREE.MathUtils.smoothstep(alt, 45000, 110000)
    _reSun.set(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).normalize().lerp(_reSun2.set(REENTRY_ORBIT_SUN[0], REENTRY_ORBIT_SUN[1], REENTRY_ORBIT_SUN[2]), k).normalize()
    SPACE_U.uSpSun.value.copy(_reSun)
    if (!system) world.sunLight.position.copy(_reSun)
  }
  // The cloud layer: painted on the sky from below, a real deck from just under it upward.
  // (CLOUD FOREST: the deck is its cloud sea's top, always there — world.ts puts it at the slab's top.)
  // (RE-ENTRY: the deck only as you come down near it — from 10–25 km it lay on the planet's own clouds as a white island
  //  with dithered steps: two cloud looks at once, the art critic.)
  const deckK = CFOREST && !spaceOff ? 1 : upHigh && !spaceOff ? THREE.MathUtils.smoothstep(alt, 1700, 2500) * (course.def.air?.model ? 1 - THREE.MathUtils.smoothstep(alt, 6500, 8500) : 1) : 0
  sm.uCloudFade.value = CFOREST ? 1 : 1 - deckK
  // (The clouds' height levels: three more reads a sky pixel ×3 — not on LOW; ?slab=0 for A/Bs.)
  sm.uCloudSlab.value = slabForce !== null ? slabForce : tier === 'low' || params.get('slab') === '0' ? 0 : 1
  // (CLOUD FOREST's sea only once the camera is out of the cloud's top: under it the slab is the cloud, and the sea's
  //  vertex work — its billows and the ground under each — went for nothing most of the race.)
  world.deck.visible = deckK > 0 && (!CFOREST || alt > CF.ceil - 40)
  // BLUE HOLLOW's cave lamps: the 16 nearest the camera light the walls round them (gorgeWall).
  if (canyon && canyon.style === 'ice' && canyon.lampXYZ.length) {
    const L = canyon.lampXYZ, cx = camera.position.x, cy = camera.position.y, cz = camera.position.z, best = LAMP_BEST
    best.fill(Infinity); LAMP_IDX.fill(-1)
    for (let i = 0; i < L.length; i += 3) {
      const d = (L[i] - cx) ** 2 + (L[i + 1] - cy) ** 2 + (L[i + 2] - cz) ** 2
      if (d >= best[15]) continue
      let j = 15; while (j > 0 && best[j - 1] > d) { best[j] = best[j - 1]; LAMP_IDX[j] = LAMP_IDX[j - 1]; j-- }
      best[j] = d; LAMP_IDX[j] = i
    }
    let n = 0
    for (let j = 0; j < 16; j++) { const i = LAMP_IDX[j]; if (i < 0 || best[j] > 460 * 460 * 4) continue; LAMP_U.uLamps.value[n++].set(L[i], L[i + 1], L[i + 2], 1) }
    LAMP_U.uLampN.value = n
  }
  const du = (world.deck.material as THREE.ShaderMaterial).uniforms
  du.uDeck.value = deckK; du.uAlt.value = alt / 1000
  // CLOUD FOREST's sea in MONSOON's open world: near its region, once out of the cloud's top (docs/FREE-PLACES.md).
  if (world.cfSea) {
    world.cfSea.visible = !spaceOff && cfRegNear(camera.position.x, camera.position.z, 40000) && camera.position.y > CF.ceil - 120
    if (world.cfSea.visible) (world.cfSea.material as THREE.ShaderMaterial).uniforms.uDeck.value = 1
  }
  if (!system) { updateMoonSky(alt); if (BIOME !== 'forest') setProvFit(camera.position.x, camera.position.z) }
  // (RE-ENTRY: the far ranges keep sinking by height under the switch — they rose in one frame as the space pass went
  //  off at 2.5 km, a pop on the reveal.)
  if (!on) { sm.uAir.value = 1; sm.uDip.value = 0; wf.set(0, 0, 0, upHigh && course.def.air?.model && !spaceOff ? THREE.MathUtils.smoothstep(alt, 800, 2600) : 0); space.vac = 0; world.hemi.intensity = world.hemiK; dust.mesh.visible = false; return }
  space.update(camera, sm.uCloudOff.value, time, worldShift)
  dust.update(realDt, flight.vel, camera.position, mode === 'free' && space.vac > 0.4)
  // Above the air there is no sky to light you: the sun, and a little light back off the planet.
  world.hemi.intensity = world.hemiK * (1 - 0.8 * space.vac)
  sm.uAir.value = 1 - THREE.MathUtils.smoothstep(alt, 2500, 10000)
  // (Eased in from where the space layer takes over: at 2.5 km the full dip is 5° — a jump.)
  sm.uDip.value = Math.acos(PLANET_R / (PLANET_R + Math.max(0, alt))) * THREE.MathUtils.smoothstep(alt, 2500, 7000)
  // (From the moment the space pass is on: the ground's far ring turns into the planet behind it.)
  // (RE-ENTRY: the world — its ground and its landforms — only once you are in the deck's white, under 4.4 km: over the
  //  planet's clouds its landforms floated as brown rocks, and through 6.5–4 km it arrived in patches over them.)
  //  (From 5.8 km now, still under the deck's full cover: the deck tears open from 4.5 km, and the world must be whole
  //  under its holes.)
  wf.set(THREE.MathUtils.lerp(30000, 16000, THREE.MathUtils.smoothstep(alt, 5000, 16000)), course.def.air?.model ? THREE.MathUtils.smoothstep(alt, 4600, 5800) : THREE.MathUtils.smoothstep(alt, 12000, 26000), THREE.MathUtils.smoothstep(alt, 2500, 8000), THREE.MathUtils.smoothstep(alt, 800, 2600))
}
// Sun shadows (src/shadow.ts): mesas, trees, towers and ships cast them; off on the low tier.
const sunShadow = new SunShadow()
await breathe()
// The gorge's land, from its workers: the walls shaped on it, and it made the world's ground (on while the
// gorge stands — see the frame).
if (canyon && landJob) {
  const lw = await landJob
  // (A breath between the steps: in one go they were a 160 ms stall of the world being flown while a gorge course
  //  booted behind it — POLAR SHELF's switch.)
  canyon.attachLand(lw.tile, lw.walls)
  await breathe()
  canyonMesh = await buildCanyonMesh(canyon)
  await breathe()
  world.canyon = canyon
  world.group.add(canyonMesh)
  setLand(canyon.tile)
  await breathe()
  world.revetoAll()
}
const markAllCasters = () => { markCasters(world.group); markCasters(course.group); for (const v of visuals.values()) markCasters(v.craft.root); markCasters(darts.mesh) }
markAllCasters()
await breathe()
/**
 * Detail the governor can take away mid-race for free (no target reallocated, unlike the tier): 1 the
 * refined close-up forms, 2 also the sun's shadows and a lighter LOD and shorter clutter, 3 lighter still.
 */
let detailCut = 0
function applyDetail(): void {
  const t = TIERS[tier], d = detailCut
  LOD.bias = (t.lod ?? 1) * (d >= 3 ? 0.55 : d >= 2 ? 0.75 : 1)
  LOD.up = (t.up ?? true) && d < 1
  LOD.cut = (t.cut ?? 0) + (d >= 3 ? 0.1 : d >= 2 ? 0.05 : 0)
  scatter.rangeK = (t.scatter ?? 1) * (d >= 3 ? 0.6 : d >= 2 ? 0.8 : 1)
  // (LOW: the wrapped props drawn to 6 km — taller ones further; see world.ts PROP_REACH.)
  PROP_REACH.d = tier === 'low' ? 6000 : d >= 3 ? 9000 : Infinity
  // (LOW: the gorge's pines to 7 km, shrunk in over the last fifth — past it a speck in the haze; WHITEWATER's race on the
  //  weak-GPU stand-in 153 → 105 ms. The user chose it from side-by-side frames, 2026-12-16.)
  canyon?.setTreeReach(tier === 'low' ? 7000 : d >= 3 ? 10000 : 1e6)
  scatter.nearOn = (t.near ?? true) && d < 1
  world.setTerrainLow(tier === 'low' || d >= 3)
  avalCloud?.setLite(tier === 'low')
  world.setGroundDetail(tier === 'low' || d >= 3 ? 0 : tier === 'medium' || d >= 2 ? 0.5 : 1)
  setLodMid(tier === 'low' || d >= 3)
  scatter.setLow(tier === 'low' || d >= 3)
  // (Each detailed ship is ~12 draws: at a race start the whole field is near — 120 draws on LOW.)
  CRAFT_LOD.far = tier === 'low' || d >= 3 ? 180 : d >= 2 ? 350 : 600
}
function applyTier(): void {
  const t = TIERS[tier]
  // (Where the scene is already drawn under ~1.1 pixels per screen pixel: how far the speed LOD and the governor may
  //  still take it — LOW furthest, a weak machine's first relief.)
  post.minScale = tier === 'low' ? 0.7 : tier === 'medium' ? 0.8 : 0.85
  post.setSamples(t.samples)
  post.setFxaa(!!t.fxaa)
  post.bloom.enabled = t.bloom
  // (Space's ray-marched sky at 0.7 of the frame's size on LOW, 0.85 on MEDIUM: ~8.5 ms of a weak laptop's AURORA frame at
  //  full size, ~40% of it saved at 0.7 — tools/frameprobe.mjs AB. At 0.5 the stars went to soft blobs; at 0.7 barely
  //  softer than whole.)
  post.spaceScale = tier === 'low' ? 0.7 : tier === 'medium' ? 0.85 : 1
  fx.smoke.density = t.density
  // (A moon filling the view: its six crater scales doubled LOW's frame; four keep it to the near ground's ~1 km.)
  // (Down to ~100 m craters at HIGH: skimming at 2 km, six scales left the ground smooth as clay — the player.)
  MOON_LAYERS_U.uMoonLayers.value = tier === 'low' ? 5 : tier === 'medium' ? 7 : 9
  ENG_LIGHT.on = tier !== 'low'
  system?.setLow(tier === 'low')
  cityMirror?.setOn(tier !== 'low' && tier !== 'medium')
  world.city?.setLow(tier === 'low')
  applyDetail()
  resize()
}
function pixelRatio(): number { return Math.min(devicePixelRatio, TIERS[tier].pr) * renderScale }
function resize(): void {
  const w = innerWidth, h = innerHeight
  renderer.setPixelRatio(pixelRatio())
  renderer.setSize(w, h, false)
  post.setSize(w, h, pixelRatio())
  camera.aspect = w / h
  camera.updateProjectionMatrix()
}
addEventListener('resize', resize)
addEventListener('resize', () => { if (mode === 'title' && !tmenu) drawTrackPreview(COURSES[pickedCourse]) })
applyTier()
await breathe()

// Refreshes per frame AUTO has settled on (1 = every refresh; see frame pacing below), remembered: a slower
// machine should not re-learn it every race. (Declared up here: boot code runs before the pacing code.)
let paceN = (() => { try { return Math.min(4, Math.max(1, Math.round(+(localStorage.getItem('dbu-pace') ?? 1)) || 1)) } catch { return 1 } })()
function savePace(): void { try { localStorage.setItem('dbu-pace', String(paceN)) } catch { /* blocked */ } }
let govAcc = 0, govN = 0, govBad = 0, govGood = 0, govLast = 0, govClean = 0
let pendingScale = -1, pendingTier: Tier | null = null, partCut = 1, detailT = 0
function saveAuto(): void { try { localStorage.setItem('dbu-auto', JSON.stringify({ tier, renderScale, detail: detailCut, at: Date.now() })) } catch { /* blocked */ } }
/**
 * Dynamic resolution, with hysteresis — but never applied mid-race: a resize reallocates every render
 * target (a 194 ms stall, then a 200 ms frame, measured). It decides while you drive and applies on
 * the menu or at the next start; mid-race it only trims particles (free). The choice is remembered.
 */
function governor(frameMs: number): void {
  if (tierName !== 'auto' || params.has('fixed') || settings.scale < 1) return
  // (Not in the first seconds of a boot, a race or a mode — see paceAuto — nor on a hitch frame.)
  if (performance.now() < paceGraceUntil || frameMs > 250) return
  govAcc += frameMs; govN++
  if (govAcc < 500) return
  const avg = govAcc / govN
  govAcc = 0; govN = 0
  // Against the frame budget this screen actually has — its refresh, or the cap — not a fixed 60 Hz:
  // on a 120 Hz screen a 10 ms frame misses every other refresh, and the old thresholds (19 ms) never
  // saw it. Held frames read as exactly the budget; misses push the average over it.
  const cap = frameCap(), budget = cap > 0 ? cap : Math.max(4, Math.min(34, refreshMs || 16.7))
  const over = avg / budget
  // (The free, instant knob first: the scene's share of the target. Down at once, up only after a
  // second of clean frames — no see-saw.)
  if (over > 1.08) { dynPerf = Math.max(0.6, dynPerf - (over > 1.3 ? 0.08 : 0.04)); govClean = 0 }
  else if (over < 1.03 && ++govClean >= 2) { dynPerf = Math.min(1, dynPerf + 0.03); govClean = 0 }
  govBad = over > 1.08 && dynPerf <= 0.6 ? govBad + 1 : 0
  govGood = over < 1.03 ? govGood + 1 : 0
  const now = performance.now()
  // Mid-race detail, free to switch: once the resolution trim is spent, step the detail down (at most every
  // 1.5 s); back up only after a long run of good frames.
  if (over > 1.15 && dynPerf <= 0.6 && detailCut < 3 && now - detailT > 1500) { detailCut++; detailT = now; applyDetail(); saveAuto() }
  else if (over < 1.02 && govGood >= 12 && detailCut > 0 && dynPerf >= 1 && now - detailT > 8000) { detailCut--; detailT = now; govGood = 0; applyDetail(); saveAuto() }
  if (now - govLast < 3000) return
  let scale = pendingScale >= 0 ? pendingScale : renderScale
  if (govBad >= 3) scale = Math.max(0.6, scale - 0.1)
  else if (govGood >= 8 && scale < 1) scale = Math.min(1, scale + 0.08)
  if (scale !== (pendingScale >= 0 ? pendingScale : renderScale)) { pendingScale = scale; govLast = now; govBad = govGood = 0 }
  if (over > 1.5 && scale <= 0.6 && tier !== 'low') { pendingTier = tier === 'ultra' ? 'high' : tier === 'high' ? 'balanced' : tier === 'balanced' ? 'medium' : 'low'; govLast = now }
  // Mid-race relief that costs nothing to switch: fewer particles.
  if (over > 1.3) { partCut = Math.max(0.35, partCut * 0.8); fx.smoke.density = Math.min(TIERS[tier].density, settings.part) * partCut; fx.glow.density = settings.part * partCut }
  if (mode === 'title') applyPending()
}
/** Apply what the governor decided (between races only). */
function applyPending(): void {
  partCut = 1
  fx.smoke.density = Math.min(TIERS[tier].density, settings.part); fx.glow.density = settings.part
  let changed = false
  if (pendingTier && pendingTier !== tier) { tier = pendingTier; renderScale = 0.8; applyTier(); changed = true }
  else if (pendingScale >= 0 && Math.abs(pendingScale - renderScale) > 0.001) { renderScale = pendingScale; resize(); changed = true }
  pendingScale = -1; pendingTier = null
  if (changed) saveAuto()
}
// AUTO starts where it settled last time (a slower machine should not re-learn every session).
if (tierName === 'auto' && !params.has('fixed')) try {
  const v = autoSaved()
  if (v && TIERS[v.tier as Tier]) { tier = v.tier as Tier; renderScale = Math.min(1, Math.max(0.6, +v.renderScale || 1)); detailCut = Math.min(3, Math.max(0, +v.detail || 0)); applyTier() }
  else { tier = guessTier(); if (tier !== 'high') applyTier() }
} catch { /* fresh */ }

const qSel = $<HTMLSelectElement>('#q')
qSel.value = tierName
qSel.onchange = () => { tierName = qSel.value as Tier | 'auto'; tier = tierName === 'auto' ? guessTier() : tierName; renderScale = 1; detailCut = 0; applyTier() }
const vols = () => sound.setVolumes(+$<HTMLInputElement>('#vm').value, +$<HTMLInputElement>('#vmu').value, +$<HTMLInputElement>('#vs').value)
for (const id of ['#vm', '#vmu', '#vs']) $(id).oninput = vols
// The soundtrack: AUTO plays each course's own track (and its climax take on the final stretch).
sound.setCourse(course.def.id, course.def.air ? 'orbit' : BIOME)
$<HTMLSelectElement>('#mus').onchange = (e) => { sound.musicChoice = (e.target as HTMLSelectElement).value; sound.refreshMusic() }
$<HTMLInputElement>('#rs').onchange = (e) => { CFG.camera.reduceShake = (e.target as HTMLInputElement).checked }
$<HTMLInputElement>('#shadows').onchange = (e) => { settings.shadows = (e.target as HTMLInputElement).checked }
$<HTMLInputElement>('#invp').onchange = (e) => { invertPitch = (e.target as HTMLInputElement).checked }
$<HTMLInputElement>('#tipson').onchange = (e) => { tips.enabled = (e.target as HTMLInputElement).checked; if (!tips.enabled) tips.hide() }
$('#tipsreset').onclick = () => { tips.reset(); pop('TIPS RESET') }
// Graphics settings: applied live, remembered.
const applyGraphics = () => {
  settings.scale = +$<HTMLInputElement>('#g-scale').value / 100
  settings.dist = +$<HTMLSelectElement>('#g-dist').value
  settings.part = +$<HTMLSelectElement>('#g-part').value
  settings.bloom = $<HTMLInputElement>('#g-bloom').checked
  settings.blur = +$<HTMLInputElement>('#g-blur').value / 100
  settings.sharp = +$<HTMLInputElement>('#g-sharp').value / 100
  settings.grain = $<HTMLInputElement>('#g-grain').checked
  settings.gvision = $<HTMLInputElement>('#g-gv').checked && params.get('gv') !== '0'
  settings.cinematic = $<HTMLInputElement>('#g-cine').checked
  settings.calm = $<HTMLInputElement>('#g-calm').checked
  settings.cloud = $<HTMLInputElement>('#g-cloud').checked
  settings.map = $<HTMLInputElement>('#g-map').checked
  settings.fhud = $<HTMLInputElement>('#g-fhud').checked
  settings.fps = $<HTMLSelectElement>('#g-fps').value as typeof settings.fps
  world.setDrawDistance(settings.dist * 1000)
  fx.smoke.density = Math.min(TIERS[tier].density, settings.part)
  fx.glow.density = settings.part
  post.bloom.enabled = TIERS[tier].bloom && settings.bloom
  world.ground.uCloudShadow.value = settings.cloud ? 1 : 0
  if (settings.scale < 1) { renderScale = settings.scale; resize() }
  try { localStorage.setItem('dbu-gfx', JSON.stringify(settings)) } catch { /* storage blocked */ }
}
try {
  // (REDUCE FLASHING on by default for a player whose system asks for reduced motion.)
  $<HTMLInputElement>('#g-calm').checked = matchMedia('(prefers-reduced-motion: reduce)').matches
  const saved = JSON.parse(localStorage.getItem('dbu-gfx') || 'null')
  if (saved) {
    $<HTMLInputElement>('#g-scale').value = String(Math.round(saved.scale * 100))
    $<HTMLSelectElement>('#g-dist').value = String(saved.dist)
    $<HTMLSelectElement>('#g-part').value = String(saved.part)
    $<HTMLInputElement>('#g-bloom').checked = saved.bloom
    $<HTMLInputElement>('#g-blur').value = String(Math.round(saved.blur * 100))
    $<HTMLInputElement>('#g-sharp').value = String(Math.round(saved.sharp * 100))
    $<HTMLInputElement>('#g-grain').checked = saved.grain
    if (typeof saved.gvision === 'boolean') $<HTMLInputElement>('#g-gv').checked = saved.gvision
    if (typeof saved.cinematic === 'boolean') $<HTMLInputElement>('#g-cine').checked = saved.cinematic
    if (typeof saved.calm === 'boolean') $<HTMLInputElement>('#g-calm').checked = saved.calm
    $<HTMLInputElement>('#g-cloud').checked = saved.cloud
    $<HTMLInputElement>('#g-map').checked = saved.map
    if (typeof saved.fhud === 'boolean') $<HTMLInputElement>('#g-fhud').checked = saved.fhud
    if (saved.fps) $<HTMLSelectElement>('#g-fps').value = saved.fps
  }
} catch { /* fresh */ }
for (const id of ['#g-fps', '#g-scale', '#g-dist', '#g-part', '#g-bloom', '#g-blur', '#g-sharp', '#g-grain', '#g-gv', '#g-cine', '#g-calm', '#g-cloud', '#g-map', '#g-fhud']) $(id).addEventListener('input', applyGraphics), $(id).addEventListener('change', applyGraphics)
applyGraphics()
// STEERING ASSIST changes the physics (grip, self-align, countersteer): saved, applied at boot, and the menu
// shows the value in use (Firefox restored the menu's last pick on reload while the craft kept MEDIUM).
const assistSel = $<HTMLSelectElement>('#as')
let assistPick = 0.6
try { const v = localStorage.getItem('dbu-assist'); if (v !== null && [...assistSel.options].some((o) => o.value === v)) assistPick = +v } catch { /* blocked */ }
assistSel.value = String(assistPick); player.assist = assistPick
assistSel.onchange = () => { assistPick = +assistSel.value; player.assist = assistPick; try { localStorage.setItem('dbu-assist', assistSel.value) } catch { /* blocked */ } }

$<HTMLInputElement>('#ghoston').onchange = (e) => { settings.ghost = (e.target as HTMLInputElement).checked }
// (The box's own class is the switch: the saved settings are restored before the frame code below is set up.)
{
  // The fastest line that keeps to the track and takes every gate (tools/rollout.mjs MODE=bounded).
  const el = $<HTMLInputElement>('#lineon')
  try { el.checked = localStorage.getItem('dbu-line') === '1' } catch { /* blocked */ }
  settings.line = el.checked
  el.onchange = () => { settings.line = el.checked; if (el.checked) raceLine.load(course.def.id); try { localStorage.setItem('dbu-line', el.checked ? '1' : '0') } catch { /* blocked */ } }
  // LINE AHEAD: the racing line faint, far ahead only (on unless turned off; its box is saved with the other settings).
  const la = $<HTMLInputElement>('#lineahead')
  settings.lineAhead = la.checked
  la.addEventListener('change', () => { settings.lineAhead = la.checked; if (la.checked) raceLine.load(course.def.id) })
  // (A colour each world doesn't have: cyan on the warm and green worlds, amber on the ice, gold in YAKOU's cyan-and-magenta.)
  raceLine.setFaint(true, BIOME === 'ice' ? new THREE.Color(1.0, 0.62, 0.22) : BIOME === 'city' ? new THREE.Color(1.0, 0.78, 0.3) : new THREE.Color(0.45, 0.92, 1.0))
}
$('#dl-inputs').onclick = (e) => { e.preventDefault(); downloadRun() }
$('#replayload').onclick = () => $<HTMLInputElement>('#replayfile').click()
$<HTMLInputElement>('#replayfile').onchange = async (e) => {
  const inp = e.target as HTMLInputElement, f = inp.files?.[0]
  inp.value = ''
  if (!f) return
  let r: ReplayFile | null = null
  try { r = readReplay(JSON.parse(await f.text())) } catch { r = null }
  if (!r) { replayNote('NOT A REPLAY FILE'); return }
  playReplay(r)
}
$<HTMLInputElement>('#fpson').onchange = (e) => { $('#fpsbox').classList.toggle('on', (e.target as HTMLInputElement).checked) }
$<HTMLInputElement>('#fov').oninput = (e) => { fovMax = +(e.target as HTMLInputElement).value }
try {
  const saved = localStorage.getItem('dbu-fov')
  if (saved) { fovMax = +saved; $<HTMLInputElement>('#fov').value = saved }
  $<HTMLInputElement>('#fov').addEventListener('change', () => { try { localStorage.setItem('dbu-fov', String(fovMax)) } catch { /* private mode */ } })
} catch { /* storage blocked */ }

// Every setting is remembered (quality, volumes, assist, FOV, shake, graphics): saved on any change,
// restored at boot by setting each control and firing its own handlers. A ?q= in the URL still wins.
{
  const ctrls = [...document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#pause input, #pause select')].filter((e) => e.id)
  const save = () => {
    const o: Record<string, string | boolean> = {}
    for (const e of ctrls) o[e.id] = e instanceof HTMLInputElement && e.type === 'checkbox' ? e.checked : e.value
    try { localStorage.setItem('dbu-settings', JSON.stringify(o)) } catch { /* storage blocked */ }
  }
  try {
    const saved = JSON.parse(localStorage.getItem('dbu-settings') || 'null') as Record<string, string | boolean> | null
    if (saved) for (const e of ctrls) {
      if (!(e.id in saved) || (e.id === 'q' && params.has('q'))) continue
      if (e instanceof HTMLInputElement && e.type === 'checkbox') e.checked = !!saved[e.id]
      else e.value = String(saved[e.id])
      e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change'))
    }
  } catch { /* fresh */ }
  for (const e of ctrls) { e.addEventListener('change', save); e.addEventListener('input', save) }
}
/** Back in step with what was chosen in another world (each world is its own page, reading these only at boot). */
function resyncChoices(): void {
  try {
    const saved = JSON.parse(localStorage.getItem('dbu-settings') || 'null') as Record<string, string | boolean> | null
    if (saved) for (const e of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('#pause input, #pause select')) {
      if (!e.id || !(e.id in saved) || (e.id === 'q' && params.has('q')) || (e instanceof HTMLInputElement && e.type === 'file')) continue
      const box = e instanceof HTMLInputElement && e.type === 'checkbox', want = saved[e.id]
      if (box ? (e as HTMLInputElement).checked === !!want : e.value === String(want)) continue
      if (box) (e as HTMLInputElement).checked = !!want; else e.value = String(want)
      e.dispatchEvent(new Event('input')); e.dispatchEvent(new Event('change'))
    }
    const sub = localStorage.getItem('dbu-sub') ?? 'race'
    if (sub !== subMode) (document.querySelector(`#submodes button[data-sub="${sub}"]`) as HTMLButtonElement | null)?.click()
    const riv = localStorage.getItem('dbu-rivals')
    if (riv !== null && +riv !== race.aiBoost) (document.querySelector(`#rivalpick button[data-v="${riv}"]`) as HTMLButtonElement | null)?.click()
    const ship = Math.min(MODELS.length - 1, Math.max(0, +(localStorage.getItem('dbu-ship') ?? 0) || 0))
    if (ship !== shipPick) pickShip(ship - shipPick)
    const pv = JSON.parse(localStorage.getItem('dbu-paint') || 'null')
    if (pv && typeof pv.body === 'number' && (pv.body !== myPaint.body || pv.trim !== myPaint.trim || pv.livery !== myPaint.livery || pv.finish !== myPaint.finish || pv.flame !== myPaint.flame)) {
      Object.assign(myPaint, { body: pv.body, trim: pv.trim, livery: pv.livery ?? myPaint.livery, finish: pv.finish ?? myPaint.finish, flame: pv.flame ?? myPaint.flame })
      myCraft.setPaint(myPaint)
    }
    $('#open-news').classList.toggle('fresh', localStorage.getItem('dbu-news-seen') !== CHANGELOG_LATEST)
    // The tab too (RACE / HUNT / FREE ROAM — it woke on FREE ROAM after RACE was picked elsewhere), set, not clicked: from ORBIT
    // a click would swap worlds.
    const mm = sessionStorage.getItem('dbu-mode')
    if ((mm === 'race' || mm === 'hunt' || mm === 'free') && mm !== menuMode && !(mm === 'hunt' && pickedWorld === 'space')) {
      menuMode = mm
      for (const b of $('#title').querySelectorAll<HTMLButtonElement>('.tabs button')) b.classList.toggle('on', b.dataset.mode === mm)
    }
  } catch { /* storage blocked */ }
}

// ───────────────────────── loop ─────────────────────────
let acc = 0
/** The real time (ms) the last sim step stood for (see the step loop). */
let simReal = 0
/** This step's moment (performance.now() ms): the frame's time less what's left to simulate after it. (simReal can lag
 *  the frame by up to 250 ms when frames run slow — steps capped, a frame over 0.1 s — before it's reset.) */
let stepAt = 0
let last = performance.now()
let time = 0
let frames = 0, fpsT = 0, fps = 0, lastMs = 16
const tmp = new THREE.Vector3()
const nozzleW = new THREE.Vector3()
const proj = new THREE.Vector3()
/** The menu's ghost preview: the view's ray through its place on screen (src/onlineui.ts preview). */
const _pvDir = new THREE.Vector3()
/** The menu's ghost preview: the places it may stand (across the frame — or the view's left — in quarter-widths, and its
 *  distance ×), the one it stands at, and a look at whether a rock hides it (pvBlocked). */
const PV_SPOTS: [number, number][] = [[0, 1], [-0.22, 1], [0.22, 1], [0, 0.8], [-0.22, 0.8], [0.22, 0.8], [0, 1.25]]
let pvSpot = 0, pvLook = 0, pvTurn = 0
const _pvTry = new THREE.Vector3(), _pvObs: import('./world').Obstacle[] = []
/** Any rock within a few metres of the sight line from the camera to `at`, or of the ghost's own place there. */
function pvBlocked(at: THREE.Vector3): boolean {
  const c = camera.position, L = c.distanceTo(at), n = Math.max(4, Math.ceil(L / 5))
  for (let i = 2; i <= n; i++) {
    const t = i / n, x = c.x + (at.x - c.x) * t, y = c.y + (at.y - c.y) * t, z = c.z + (at.z - c.z) * t
    const m = world.near(x, z, y, i === n ? 7 : 3, _pvObs)
    for (let j = 0; j < m; j++) { const o = _pvObs[j]; if (Math.hypot(x - o.x, z - o.z) < o.cr + (i === n ? 7 : 3)) return true }
  }
  return false
}
const renderPos = new THREE.Vector3()
let lastPlace = 0, posHold = 0
let attractYaw = 0
let orbitYaw = -0.65, orbitPitch = 0.12, orbitKey = 0, orbitKeyP = 0
// The title's world name drawn in depth, between the land and the craft: the sharp menu's (body.ui-k), or the prototype's
// placement behind ?tname=x,y,width,lines (any skin) for tuning.
const titleName = params.has('tname') || UI_K ? new TitleName() : null
/** The name's opacity: it steps back while a sheet or a drawer is open. */
let nameFade = 1
/** Where the sharp menu's world name sits, in px of a 900-high frame (the title's field of view is vertical, so the craft's
 *  size and place scale with the height at any aspect): its centre right of the frame's centre, and its baseline from the
 *  top. Per ship (how high its hull stands on screen), then per world (which letters the hull crosses). ?nx= / ?nb= tune. */
// (Each ship's baseline 18 px above the highest its top nozzle rides on screen through the title flight's banks — probed:
//  the plume is light added over whatever it crosses, and a letter it crosses goes white ('RED MFSA' in a mockup) — which
//  leaves the hull over the letters' feet.)
// (NEEDLE 468 → 420 and the ice's centre 52 → 70: its fin hid POLAR's R — now it cuts the gap between the words. HALO
//  463 → 448: at the low point of its bank the ring hid YAKOU's K below the waist. ARROW 474 → 448: at the top of its bank its
//  hull covered the lower half of every letter, ORBIT's most. ORBIT's centre 0 → −80: LANCE's fin swallowed the thin I —
//  now it crosses the T's stem, under its bar.)
const NAME_BASE = [452, 467, 458, 448, 425, 420, 448]
const NAME_DX: Record<string, number> = { desert: 8, ice: 70, city: -48, space: -80 }
/** This page's world (the name shown): an ORBIT race's or the system's is ORBIT. */
const TITLE_WORLD = IN_SYSTEM ? 'space' : menuWorldOf(course.def)
const TITLE_NAME = WORLDS.find((w) => w.id === TITLE_WORLD)?.name ?? worldName()
const NAME_NX = params.has('nx') ? Number(params.get('nx')) : null, NAME_NB = params.has('nb') ? Number(params.get('nb')) : null
const tPauseEl = $('#pause'), tNewsEl = $('#news')
if (titleName) scene.add(titleName.mesh)
{
  // Drag on the menu background to turn the view.
  let drag = false, lx = 0, ly = 0
  // (The menu overlay covers the canvas: catch the drag on it, outside its panels.)
  $('#title').addEventListener('pointerdown', (e) => { if (mode === 'title' && !(e.target as HTMLElement).closest('.menu, .preview, .k-ui, .howpanel, #pt-drawer, #pt-card')) { drag = true; lx = e.clientX; ly = e.clientY } })
  addEventListener('pointerup', () => (drag = false))
  addEventListener('pointermove', (e) => {
    if (!drag || mode !== 'title') return
    orbitYaw -= (e.clientX - lx) * 0.006
    orbitPitch = THREE.MathUtils.clamp(orbitPitch + (e.clientY - ly) * 0.004, 0.02, 0.9)
    lx = e.clientX; ly = e.clientY
  })
  addEventListener('keyup', (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') orbitKey = 0
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') orbitKeyP = 0
  })
}
let hudT = 0
/** The HUD's changing numbers (speed, distances) are rewritten 20 times a second, not every frame: each
 *  rewrite repaints its text — on a 120 Hz screen that was 120 repaints a second of digits no one can read
 *  that fast, and the HUD's repaints cost the browser more CPU than all of the 3D drawing (2026-11-29). */
let hudTxtT = 0
/** SHOW FPS: the last 300 frame times (ms), redrawn four times a second. */
let fpsBoxT = 0, fpsHead = 0, fpsN = 0
const fpsRing = new Float32Array(300), fpsSorted = new Float32Array(300)
function fpsBox(ms: number, dt: number): void {
  fpsRing[fpsHead] = ms; fpsHead = (fpsHead + 1) % 300; if (fpsN < 300) fpsN++
  if (!fpsBoxEl.classList.contains('on') || (fpsBoxT -= dt) > 0) return
  fpsBoxT = 0.25
  const v = fpsSorted.subarray(0, fpsN); v.set(fpsRing.subarray(0, fpsN)); v.sort()
  const p99 = v[Math.min(fpsN - 1, Math.floor(fpsN * 0.99))] || ms
  setHtml(fpsBoxEl, `<b>${Math.round(fps)}</b>FPS<small>${ms.toFixed(1)} MS</small><small>1% LOW ${Math.round(1000 / p99)}</small>`)
}
const fpsBoxEl = document.getElementById('fpsbox') as HTMLElement
/** Replays: the inputs being played (stepCtl, the last step's controls), drawn bottom right. */
const inpEl = document.getElementById('inpview') as HTMLElement
const inpK = Object.fromEntries(['up', 'lt', 'rt', 'dn', 'sf', 'bn'].map((c) => [c, inpEl.querySelector('.' + c) as HTMLElement & { _v?: string }]))
let inpOn = false
function inputView(): void {
  const on = mode === 'race' && !!replayIn && !overlay
  if (on !== inpOn) { inpOn = on; inpEl.classList.toggle('on', on) }
  if (!on) return
  const c = stepCtl
  const set = (k: string, v: number) => { const el = inpK[k], t = v.toFixed(2); if (el._v !== t) { el._v = t; el.style.setProperty('--v', t) } }
  set('up', c.boost ? 1 : 0); set('dn', c.brake ? 1 : 0)
  set('lt', Math.max(0, -c.steer)); set('rt', Math.max(0, c.steer))
  set('bn', c.burner ? 1 : 0)
  set('sf', Math.abs(c.strafe)); inpK.sf.classList.toggle('neg', c.strafe < 0)
}
/** Frames drawn: the every-other-frame jobs split by its parity (the minimap even, the far shadow map odd). */
let frameNo = 0

/** Everything the 72 km wrap has shifted so far: the planet view uses unwrapped coordinates (its far
 *  textures are not 72 km periodic — at cruise they jumped with every wrap). */
const worldShift = new THREE.Vector2()
function rebase(): void {
  if (mode !== 'hunt' && mode !== 'free') return
  const dx = player.pos.x > REBASE / 2 ? -REBASE : player.pos.x < -REBASE / 2 ? REBASE : 0
  const dz = player.pos.z > REBASE / 2 ? -REBASE : player.pos.z < -REBASE / 2 ? REBASE : 0
  if (!dx && !dz) return
  worldShift.x += dx; worldShift.y += dz
  setWorldShift(worldShift.x, worldShift.y) // (VERDANT's lakes sit at the unwrapped place)
  player.shift(dx, dz)
  combat.shift(dx, dz)
  flight.shift(dx, dz)
  if (rbufMode === 'free' || rbufMode === 'hunt') rbuf.shift(dx, dz, rbufMode === 'hunt' ? combatBlobShift : undefined)
  rings.shift(dx, dz)
  shards.shift(dx, dz)
  rounds.shift(dx, dz)
  missiles.shift(dx, dz)
  remoteMsl?.shift(dx, dz)
  darts.shift(dx, dz)
  for (const h of hulks) { h.p.x += dx; h.p.z += dz }
  fx.shift(dx, dz)
  wreckage.shift(dx, dz)
  pieces.shift(dx, dz)
  for (const h of homeFrom) { h.x += dx; h.z += dz }
  if (crater.on) { crater.x += dx; crater.z += dz; for (let v = 0; v < CR_V; v++) { crater.px[v] += dx; crater.pz[v] += dz } crater.dirty = true; CRATER_U.uCrater.value.x += dx; CRATER_U.uCrater.value.y += dz }
  for (const f of fires) { f.x += dx; f.z += dz }
  shock.shift(dx, dz)
  bigWrecks.shift(dx, dz)
  wevents.shift(dx, dz)
  for (const q of wakePts) { q.x += dx; q.z += dz }
  dare.tx += dx; dare.tz += dz; dash.tx += dx; dash.tz += dz; bigWreckCam.at.x += dx; bigWreckCam.at.z += dz
  wakeFx.shift(dx, dz)
  bigWrecks.last.x += dx; bigWrecks.last.z += dz
  freeSafe.x += dx; freeSafe.z += dz
  for (const v of visuals.values()) { for (const t of [...v.trail, ...v.vapour]) t.shift(dx, dz); v.lastDust.x += dx; v.lastDust.z += dz; if (v.rep) { v.rep.pos.x += dx; v.rep.pos.z += dz } }
}

/** The menu's flight: your ship flat out down the course (the AI's line round the spires), never
 *  colliding, back to the start before the finish. */
function titleStep(): void {
  if (IN_SYSTEM) {
    // ORBIT's title: the ship drifting by RED MESA (the camera orbits it).
    player.pos.copy(ANCHOR); player.prev.copy(ANCHOR); player.speed = 0.3 * MACH
    player.prevHeading = player.heading; player.heading += STEP * 0.03
    return
  }
  const me = race.racers[0]
  if (race.isAir) {
    // An ORBIT race's title: the ship gliding the oval in orbit, the planet's night and the aurora below (it drove
    // the ice shelf's ground). Along the line from the start, 2 km/s (to the eye, at the camera's 17 m, a drift).
    titleAirI = titleAirI < 0 || titleAirI > course.finishI - 400 ? course.startI + 40 : titleAirI + (2000 * STEP) / 40
    const i = Math.floor(titleAirI), f = titleAirI - i, t = course.tangent(i), py = course.py!
    player.prev.copy(player.pos); player.prevHeading = player.heading
    player.pos.set(course.px[i] + (course.px[i + 1] - course.px[i]) * f, py[i] + (py[i + 1] - py[i]) * f + 300, course.pz[i] + (course.pz[i + 1] - course.pz[i]) * f)
    if (player.prev.distanceToSquared(player.pos) > 1e6) player.prev.copy(player.pos)
    player.heading = Math.atan2(t[0], t[1]); player.speed = 2000; player.vel.set(t[0] * 2000, 0, t[1] * 2000)
    player.airborne = true; player.pitch = 0; player.bank = 0
    me.idx = i
    return
  }
  me.idx = course.nearest(player.pos.x, player.pos.z, me.idx)
  if (me.idx > course.finishI - 150 || player.crashing || player.spin > 0) {
    const c = course.cps[1]
    player.reset(c.x - c.tx * 400, c.z - c.tz * 400, Math.atan2(c.tx, c.tz), 4)
    me.idx = course.nearest(player.pos.x, player.pos.z, -1)
    cam.snap(player.heading)
  }
  race.drive(me, STEP)
  player.noCollide = true
  player.announce = false
  // Hovering START spools the ship: afterburner lit, pulling away (the world says: ready).
  player.maxMach = titleRev ? 5.2 : 4.2
  titleCtl.burner = titleRev
  titleCtl.steer = me.controls.steer
  player.step(STEP, titleCtl, world)
}
let titleRev = false
/** An ORBIT race's title: where along the line the ship glides (−1: back to the start). */
let titleAirI = -1
const titleCtl = { steer: 0, boost: true, burner: false, brake: false, strafe: 0 }
/** An ORBIT race's step: your flight controls (the keys, a recording's, or the pilot's on autopilot) — recorded
 *  as turn, pitch and the buttons (W 1, Shift 2, S 4, R 8, E 16, Q 32) — then the race, the repair. */
function airSimStep(me: import('./race').Racer, auto: boolean): void {
  let rq = !replayIn && repairReq, rb = !replayIn && backReq
  repairReq = false; backReq = false
  if (replayIn && replayAt < replayIn.length / 3) {
    const o = replayAt++ * 3, f = replayIn[o + 2]
    fc.turn = replayIn[o]; fc.pitch = replayIn[o + 1]
    fc.throttle = !!(f & 1); fc.burner = !!(f & 2); fc.brake = !!(f & 4); fc.roll = (f & 16 ? 1 : 0) - (f & 32 ? 1 : 0); fc.aim = null
    rq = !!(f & 8); rb = !!(f & 64)
  } else {
    if (replayIn) { replayIn = null; forced = null }
    if (!flyForced) readFlight()
    // (At float32, as recorded: a replay feeds the physics the very same numbers.)
    fc.turn = Math.fround(fc.turn); fc.pitch = Math.fround(fc.pitch)
  }
  const mc = auto ? race.pilot(me) : fc
  race.meFc = mc
  if (race.state === 'grid') gridRec++
  if (race.state !== 'done' && !me.finished) inputRec.push(mc.turn, mc.pitch, (mc.throttle ? 1 : 0) | (mc.burner ? 2 : 0) | (mc.brake ? 4 : 0) | (rq ? 8 : 0) | (mc.roll > 0 ? 16 : 0) | (mc.roll < 0 ? 32 : 0) | (rb ? 64 : 0))
  backStep(me, rb)
  race.step(STEP, stepCtl, world)
  repairStep(rq)
  if (net) netSend()
  if (race.state === 'racing' && !me.finished) {
    if ((ghostStep & 1) === 0) ghostRec.push(player.pos.x, player.pos.y, player.pos.z, player.heading, player.bank, player.pitch)
    ghostStep++
  }
  if (race.state !== 'grid') runTime += STEP
}
/** Tests: called after every simulation step (tools/netlab/mpsmooth.mjs logs places with it). */
let stepHook: (() => void) | null = null
function simStep(): void {
  if (mode === 'title') { titleStep(); return }
  if (mode === 'race') {
    const me = race.racers[0]
    const auto = (autopilot || (spectate && me.finished) || (paused && !!net)) && !netWatching
    if (race.isAir) { airSimStep(me, auto); recGates(); return }
    if (auto) race.drive(me, STEP)
    // R after a crash (the repair): the keyboard's, or the recording's (bit 8) when replaying.
    let rq = !replayIn && repairReq, rb = !replayIn && backReq
    repairReq = false; backReq = false
    // Replaying a recorded run: its inputs, step by step (see recordInputs).
    if (replayIn && replayAt < replayIn.length / 3) {
      const o = replayAt++ * 3, f = replayIn[o + 2]
      forced = { steer: replayIn[o], strafe: replayIn[o + 1], boost: !!(f & 1), burner: !!(f & 2), brake: !!(f & 4) }
      rq = !!(f & 8); rb = !!(f & 64)
    } else if (replayIn) { replayIn = null; forced = null }
    // The controls this step, as the physics gets them: steer and strafe at float32 precision — exactly
    // what the recording stores, so a replay feeds the physics the very same numbers (a float64 steer
    // stored as float32 differed by 1e-8 and the run split after 9 s).
    const c0 = forced ?? (auto ? me.controls : input.c)
    stepCtl.steer = Math.fround(c0.steer); stepCtl.strafe = Math.fround(c0.strafe)
    // (autoBurn: the burner whenever the autopilot holds the throttle and isn't swerving round a spire.)
    stepCtl.boost = c0.boost; stepCtl.burner = c0.burner || (auto && autoBurn && c0.boost && Math.abs(c0.strafe) < 0.3); stepCtl.brake = c0.brake
    // Every input of the run, every step from the grid on: steer, strafe, buttons.
    if (race.state === 'grid') gridRec++
    if (race.state !== 'done' && !me.finished) inputRec.push(stepCtl.steer, stepCtl.strafe, (stepCtl.boost ? 1 : 0) | (stepCtl.burner ? 2 : 0) | (stepCtl.brake ? 4 : 0) | (rq ? 8 : 0) | (rb ? 64 : 0))
    backStep(me, rb)
    race.step(STEP, stepCtl, world)
    repairStep(rq)
    recordStep()
    if (net) netSend()
    if (race.state === 'racing' && !me.finished) {
      if ((ghostStep & 1) === 0) ghostRec.push(player.pos.x, player.pos.y, player.pos.z, player.heading, player.bank, player.pitch)
      ghostStep++
    }
    if (race.state !== 'grid') runTime += STEP
    recGates()
  } else if (mode === 'hunt') {
    // A craft just lost: you watch it go down (nothing flies, nothing can hit you); the next craft when you call
    // it. (The autopilot — the tests — calls it as soon as it may.)
    if (huntLost) {
      huntLook = Math.max(0, huntLook - STEP)
      if (huntLook <= 0) {
        huntHintT -= STEP
        if (huntHintT <= 0) { flash(`${input.usingPad ? 'Y' : 'R'} · NEXT CRAFT`); huntHintT = 2.2 }
        if (huntNextReq || autopilot || pvpOn()) huntNext()
      }
    } else {
    // Flight: the controls (keys, stick), the craft, mirrored into the Player.
    if (!flyForced) readFlight()
    if (autopilot) huntAutopilot()
    flight.step(STEP, fc, world)
    airTick()
    flight.syncTo(player)
    }
    runTop = Math.max(runTop, flight.topMach)
    rings.step(player)
    huntCombatStep()
    if (flight.hull <= 0 && !player.dead && !huntLost) {
      if (pvpOn()) pvpDied()
      // Three craft a run: losing one is a respawn up in the air (a moment of grace), not the end.
      craftLeft--
      // The craft blown apart where it was: its nose, wings, tail and core, burnt, scattering with its speed
      // and falling — the camera follows its core down for a moment (the next craft spawns kilometres off:
      // straight there, you never saw your own go).
      huntWreck = pieces.shatter(myCraft, flight.vel, 26, 7)
      // A big wreck's fireball (src/bigwreck.ts): its size from the speed, and never small — a craft blown apart in the air.
      // (High up: the fireball and bubble only; into the ground: its column and dust too.)
      {
        const Hh = Math.max(0.45, hugeOf(flight.speed)), air = flight.agl > 150
        bigWrecks.add(flight.pos.x, flight.pos.y, flight.pos.z, Hh, flight.vel.x, flight.vel.z, air ? tmp3.copy(flight.vel).multiplyScalar(0.7) : undefined)
        if (Hh > 0.25) scavengersAt(flight.pos.x, flight.pos.z)
        // (The wide shot — the camera following the core away, the fireball was left behind it, never seen.)
        bigWreckCam.start(flight.pos.x, flight.pos.y, flight.pos.z, flight.vel, Hh, air)
      }
      wreckage.burst(flight.pos.x, flight.pos.y, flight.pos.z, flight.vel.x * 0.5, flight.vel.y * 0.5, flight.vel.z * 0.5, 22, 70, PAINTS[0].body, PAINTS[0].trim)
      // Into the ground: a crater where it went in (gone with the next craft).
      if (flight.lethal?.kind === 'ground') addCrater(flight.pos.x, flight.pos.z, 12 + Math.min(4, flight.lethal.speed / 150) * 4)
      if (craftLeft > 0) {
        fx.explosion(flight.pos.x, flight.pos.y, flight.pos.z, flight.vel.x * 0.4, flight.vel.y * 0.4, flight.vel.z * 0.4, 1.4)
        sound.death(); shake(0.8)
        huntLost = true; huntLook = 1.5; huntNextReq = false; huntHintT = 0
        flight.ghost = 99
        if (!pvpOn()) flash(`CRAFT LOST · ${craftLeft} LEFT`)
        damageFlash = 1
      } else die()
    }
    rebase()
    recordHunt()
    if (!player.dead) runTime += STEP
    if (net) { netPuppets(); netSend(); pvpFlush(); remoteMslStep() }

  } else if (mode === 'free' && system) {
    systemStep()
    if (net) { netSysPuppets(); netSend() }
  } else if (mode === 'free') {
    if (freeWreckT > 0) {
      // Wrecked: nothing flies until the respawn — only the wreck, tumbling on (src/player.ts crashStep).
      freeWreckT -= STEP
      if (player.crashing) player.step(STEP, NO_CONTROL, world)
      if (freeWreckT <= 0) freeRespawn()
    } else if (freeAir) {
      if (!flyForced) readFlight()
      // Above the air, cruise as in ORBIT: Shift scales the speed with the height (half of it a second),
      // so climbing out to 1,500 km or coming down from it takes seconds, not minutes.
      {
        // (The height from the position: flight.agl is last step's — just after a handover, the launch's 0.)
        const h = flight.pos.y - flight.ground(flight.pos.x, flight.pos.z)
        const top = 85 * MACH, safe = 0.5 * Math.max(h - 60000, 0)
        // Arriving: carried down hands-off, faster on Shift — until 60 km, the brake, or the nose up.
        if (arriving && (h < 60000 || fc.brake || flight.fwd.y > 0.05)) arriving = false
        if (arriving && safe > top) flight.cruise = Math.min(C_MAX, fc.burner ? safe * 1.8 : safe)
        else if (flight.vac > 0.95 && fc.burner && !fc.brake && safe > top) flight.cruise = Math.min(C_MAX, safe)
        else if (flight.speed > top && fc.brake) { flight.speed *= Math.exp(-4 * STEP); flight.cruise = flight.speed > top ? flight.speed : 0 }
        else if (flight.speed > top) flight.cruise = Math.min(flight.speed * Math.exp(-1.4 * STEP), Math.max(safe, top))
        else flight.cruise = 0
        if (testSpeed > 0) flight.cruise = testSpeed
      }
      freeRockHit = 0
      flight.step(STEP, fc, world)
      airTick()
      flight.syncTo(player)
      freeAirT += STEP
      if (freeRockHit > 0) freeRock(freeRockHit, tmp2.copy(flight.pos).addScaledVector(freeRockN, -6), freeAuto)
      if (flight.groundHit && freeWreckT <= 0) freeGround()
      // Down on the surface (coming down, not skimming up off it): grip takes over, you drive on.
      // (Not flying by choice — an automatic handover — any touch is a landing: the hover rides on.)
      if (freeWreckT > 0) { /* wrecked */ } else if ((freeAirT > 0.8 && flight.agl < 5 && flight.vel.y <= 0) || (freeAuto && flight.groundHit)) touchDown()
      // Out of the top of the air: back to ORBIT, by this planet — pick another from up there.
      // (ORBIT booted ahead, dormant, from 300 km up on the way out.)
      if (flight.agl > 300000 && flight.vel.y > 0 && runTime > 4 && !swapPending) prewarm('orbit', 'live-sys')
      if (flight.agl > 1500000 && flight.vel.y > 0 && runTime > 4 && !swapPending) swapTo('orbit', 'live-sys')
    } else {
      player.step(STEP, forced ?? input.c, world)
      sinceLand += STEP
      const pullUp = !forced && !flyForced && (input.isDown('Space') || [...(navigator.getGamepads ? navigator.getGamepads() : [])].some((p) => p?.buttons[0]?.pressed))
      // You fly when you choose to: Space at speed (on the ground or mid-hop). Off a crest the hover
      // only hops — its own fall brings it down; only a real drop (a cliff: long in the air, or well
      // clear of the ground) hands over by itself, and then the nose glides you back down (readFlight).
      // (Every crest at speed used to hand over and the craft held the launch's climb: a W-only drive
      //  was airborne 82–94% of the time and rose to 1.1–1.4 km by itself.)
      if (player.dead) { /* wrecked on the ground (freeRock): the respawn takes it */ }
      else if (pullUp && player.mach > 0.8) takeOff(Math.max(0.25, Math.atan2(player.vy, Math.max(player.speed, 1))))
      else if (sinceLand > 0.8 && player.airborne && (player.agl > 150 || (player.airTime > 2.5 && player.agl > 40))) takeOff(Math.min(0.1, Math.atan2(player.vy, Math.max(player.speed, 1))), true)
    }
    player.hull = 100
    freeTick()
    runTop = Math.max(runTop, player.topMach)
    shards.step(player.prev, player.pos, player.heading, groundH, surf)
    rebase()
    recordFree()
    runTime += STEP
    if (net) { netPuppets(); netSend() }
  }
}

/** Every flying mode's controls — HUNT, FREE ROAM in the air and ORBIT, one set (FREE ROAM's, the same
 *  on the ground): W throttle, S air brake, Shift burner (ORBIT: cruise), A/D turn (the craft banks
 *  itself), Space nose up, C nose down, Q/E roll; arrows ↑ throttle, ↓ brake, ←/→ turn. Pad: left stick
 *  flies (stick back pulls up; "Invert flight pitch" in settings), right stick rolls, RT throttle, LT
 *  brake, X burner, A nose up, B nose down. HUNT's guns are off these: mouse / J (pad RB) the cannon,
 *  F / K (pad LB) missiles (huntCombatStep). (HUNT had its own: W/S pitch, Shift throttle, Space fire,
 *  C brake — two schemes to learn for one craft.) FREE ROAM: hands off the pitch and the nose holds;
 *  handed over by itself (off a cliff) it glides you down until you take the pitch. */
let fTurn = 0, fPitch = 0
/** The keys' last direction and how long it has been held (the precision band). */
let fTurnWant = 0, fPitchWant = 0, fTurnHeld = 0, fPitchHeld = 0
function readFlight(): void {
  const k = (c: string) => input.isDown(c)
  // (Never Ctrl: Ctrl+W closes the tab.)
  fc.throttle = k('KeyW') || k('ArrowUp'); fc.brake = k('KeyS') || k('ArrowDown'); fc.burner = k('ShiftLeft') || k('ShiftRight')
  fc.roll = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0)
  let turn = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0)
  let pitch = (k('Space') ? 1 : 0) - (k('KeyC') ? 1 : 0)
  let padTurn = false, padPitch = false
  for (const p of navigator.getGamepads ? navigator.getGamepads() : []) {
    if (!p) continue
    const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88)
    const ax = dz(p.axes[0] ?? 0), ay = dz(p.axes[1] ?? 0)
    if (ax) { turn = ax; padTurn = true }
    if (ay) { pitch = ay * (invertPitch ? -1 : 1); padPitch = true } // stick back (down on the pad's y) pulls up
    if ((p.buttons[7]?.value ?? 0) > 0.3) fc.throttle = true
    if ((p.buttons[6]?.value ?? 0) > 0.3) fc.brake = true
    if (p.buttons[2]?.pressed) fc.burner = true
    if (p.buttons[0]?.pressed) pitch = 1
    if (p.buttons[1]?.pressed) pitch = -1
    const rx = dz(p.axes[2] ?? 0)
    if (rx) fc.roll = rx
  }
  // Keys: a precision band, then the full rate — the first ~0.2 s of a press is ~0.3× (a tap nudges the
  // nose onto a target), then it ramps to full by ~0.4 s. Letting go stops at once (~20/s).
  // (It ramped in and out at 6/s: a released full-rate turn carried the nose ~10° on, and only 3% of a
  //  fight was spent inside the gun's 2°.) A stick is already proportional: no band.
  const band = (v: number, held: number) => (v === 0 ? 0 : held < 0.2 ? v * 0.3 : v * Math.min(1, 0.3 + (held - 0.2) * 3.5))
  if (!padTurn) { fTurnHeld = turn !== 0 && Math.sign(turn) === Math.sign(fTurnWant) ? fTurnHeld + STEP : 0; fTurnWant = turn; turn = band(turn, fTurnHeld) }
  if (!padPitch) { fPitchHeld = pitch !== 0 && Math.sign(pitch) === Math.sign(fPitchWant) ? fPitchHeld + STEP : 0; fPitchWant = pitch; pitch = band(pitch, fPitchHeld) }
  // FREE ROAM, handed over by itself (off a cliff): until you take the pitch, the nose eases down and
  // you come back to the ground — steeper the higher you are (−17° from 600 m), flaring to a gentle −4°
  // glide for the touch. (Held at the launch's climb, a W-only drive rose by itself to 1.1–1.4 km; a
  // flat −4° off a mesa's top glided on for 8 km.)
  if (mode !== 'hunt') {
    if (pitch !== 0) freeAuto = false
    if (freeAuto) {
      // (The flare starts higher the faster you come in — ~1.5 s ahead of the ground: down from ORBIT at
      //  Mach 12 the fixed 2 km scale left under a second to flare, and it met the ground at 930 m/s.)
      const want = -THREE.MathUtils.clamp(flight.agl / Math.max(2000, flight.speed * 1.5), -FREE_GLIDE, 0.3)
      pitch = THREE.MathUtils.clamp((want - Math.asin(THREE.MathUtils.clamp(flight.fwd.y, -1, 1))) * 4, -0.6, 0.6)
    }
  }
  const toward = (f: number, v: number) => f + THREE.MathUtils.clamp(v - f, -STEP * (Math.abs(v) < Math.abs(f) || v * f < 0 ? 20 : 8), STEP * (Math.abs(v) < Math.abs(f) || v * f < 0 ? 20 : 8))
  fTurn = toward(fTurn, turn)
  fPitch = toward(fPitch, pitch)
  // Hands off: the nose stays where you put it (attitude hold, as in other flying games). (FREE ROAM's
  // used to ease into a glide: any climb you let go of turned back down — tools/climb.mjs peaked at 7 km
  // and fell back; nobody could reach space.)
  fc.turn = fTurn; fc.pitch = fPitch
  // (Keyboard and pad only: no mouse steering — the mouse is HUNT's trigger.)
  fc.aim = null
}
const tmp2 = new THREE.Vector3()
/** HUNT autopilot (tests): fly at the next ring, throttle on. */
function huntAutopilot(): void {
  // Darts up: chase the nearest, put the nose on its lead point, fire when it is there.
  autoFire = false
  let best: (typeof darts.list)[number] | null = null, bd = Infinity
  for (const d of darts.list) if (d.alive && !d.dummy) { const dd = d.pos.distanceTo(flight.pos); if (dd < bd) { bd = dd; best = d } }
  if (best) {
    fc.throttle = true; fc.brake = false; fc.burner = false; fc.roll = 0; fc.pitch = 0; fc.turn = 0
    const r = tmp3.subVectors(best.pos, flight.pos), v = tmp2.subVectors(best.vel, flight.vel)
    const tt = interceptT(r, v, CANNON.speed)
    autoAim.copy(best.pos)
    if (Number.isFinite(tt) && tt < 2) autoAim.addScaledVector(best.vel, tt).addScaledVector(flight.vel, -tt)
    autoAim.sub(flight.pos).normalize()
    autoFire = bd < 2400 && autoAim.angleTo(flight.fwd) < 0.035
    fc.aim = autoAim
    return
  }
  const r = rings.items[rings.next]
  fc.throttle = true; fc.brake = false; fc.burner = false; fc.roll = 0; fc.pitch = 0; fc.turn = 0
  if (!r) { fc.aim = null; return }
  autoAim.set(r.x - flight.pos.x, r.y - flight.pos.y, r.z - flight.pos.z).normalize()
  // Rock ahead at this height in the next ~1.5 km: climb over it.
  for (const d of [400, 900, 1500]) {
    const x = flight.pos.x + flight.fwd.x * d, z = flight.pos.z + flight.fwd.z * d
    if (world.topAt(x, z, 120) > flight.pos.y + flight.fwd.y * d - 60) { autoAim.copy(flight.fwd).addScaledVector(UP_A, 0.8).normalize(); break }
  }
  fc.aim = autoAim
}
const autoAim = new THREE.Vector3()
const UP_A = new THREE.Vector3(0, 1, 0)
/** Tests drive the flight controls directly (tools/flight.mjs). */
let flyForced = false


/** Draw one racer's craft, flames, trails and dust. */
/** Flying this frame (HUNT, or FREE ROAM in the air — not ORBIT): the flight camera and speed cues. */
function flyingNow(): boolean { return !system && (mode === 'hunt' || (mode === 'free' && freeAir) || (mode === 'race' && race.isAir)) }
/** Tests: the flight speed cues (motes, wisps) on or off, for frame-cost A/B. */
let speedFx = true
const _upv = new THREE.Vector3()
/** Motes owed (speed cues in the air): a rate per second, carried between frames. */
let moteAcc = 0
/** How much vacuum the air's look should show: RE-ENTRY's orbit rules set the flight's vac to 1 at any height (physics), so
 *  its motes and wingtip vapour never showed, even at 60 m over the mesas at Mach 10 — the code critic, round 3. */
function vacSeen(): number { return flight.airModel ? THREE.MathUtils.smoothstep(flight.pos.y, 40000, 80000) : flight.vac }
let groundMoteAcc = 0
let wispAcc = 0
/** The air's ambient (snow, rain, spores, leaves, embers) by time, not by frame: per frame, at 120 Hz twice the 60 Hz count
 *  and the glow pool full all race (SULPHUR's code critic, round 2). `per60`: the count a 60 Hz frame had. */
let ambAcc = 0
function ambN(per60: number, dt: number): number {
  ambAcc = Math.min(ambAcc + per60 * 60 * Math.min(dt, 0.1), per60 * 3)
  const n = Math.floor(ambAcc)
  ambAcc -= n
  return n
}
const flameS = new WeakMap<Player, number>()
/** Each ship's nose last frame (world): its turn sweeps its plumes' far ends back (Craft.setFlames). */
const flameFwd = new WeakMap<Player, THREE.Vector3>()
const _ff = new THREE.Vector3(), _fx = new THREE.Vector3(), _fy = new THREE.Vector3(), _engC = new THREE.Color()
let machDim = false
/** The hull's suspension springs (drawRacer): under-damped, ~1.8 Hz — one or two settling bounces. */
function suspend(v: { sus: { y: number; vy: number; p: number; vp: number; lvy: number; lsp: number; air: boolean } }, p: Player, craft: Craft, dt: number): void {
  const S = v.sus, h = Math.min(dt, 1 / 30)
  if (h <= 0) return
  // A landing: a kick down by how hard it came down, the nose pitched a touch down.
  if (S.air && !p.airborne) { const imp = Math.max(0, -S.lvy); S.vy -= Math.min(9, imp * 0.22); S.vp += Math.min(0.6, imp * 0.012) }
  // Bumps (the ride's vertical acceleration) and the pull (along it): where the spring settles toward.
  const av = THREE.MathUtils.clamp((p.vy - S.lvy) / h, -400, 400), al = THREE.MathUtils.clamp((p.speed - S.lsp) / h, -900, 900)
  // (Bumps half as strong as first set — 0.1 m rms of shimmy over rough ground reads as twitch; landings and the squat full.)
  const ty = THREE.MathUtils.clamp(-av * 0.00025, -0.12, 0.12), tp = p.airborne ? 0 : THREE.MathUtils.clamp(-al * 0.00011, -0.07, 0.055)
  const w = 11, z = 0.42
  S.vy += (-(w * w) * (S.y - ty) - 2 * z * w * S.vy) * h; S.y = THREE.MathUtils.clamp(S.y + S.vy * h, -0.8, 0.5)
  const wp = 9
  S.vp += (-(wp * wp) * (S.p - tp) - 2 * 0.5 * wp * S.vp) * h; S.p = THREE.MathUtils.clamp(S.p + S.vp * h, -0.12, 0.12)
  S.lvy = p.vy; S.lsp = p.speed; S.air = p.airborne
  craft.root.position.y += S.y
  craft.body.rotation.x += S.p
  // At rest (the grid, a stop): a hover's slow drift — a few cm of bob and a fraction of a degree of rock on incommensurate
  // sines, each craft its own phase. (Frozen dead still on the grid, the physics critic: 'no idle bob'.)
  const rest = 1 - THREE.MathUtils.smoothstep(p.speed, 30, 300)
  if (rest > 0.01 && !p.airborne) {
    const ph = (craft.root.id % 17) * 0.73
    // (About twice the first try: 4.5 cm and half a degree were ~1 px from the chase camera — 'frozen for a second
    //  before the launch', round 9's physics critic.)
    craft.root.position.y += rest * (0.1 * Math.sin(time * 2.9 + ph) + 0.05 * Math.sin(time * 5.1 + ph * 1.7))
    craft.body.rotation.x += rest * 0.012 * Math.sin(time * 1.7 + ph * 0.6)
    craft.body.rotation.z += rest * 0.018 * Math.sin(time * 2.3 + ph * 1.3)
  }
}
function drawRacer(p: Player, alpha: number, dt: number, isMe: boolean): void {
  // (The weather in the air round you — rain, snow, pollen, embers — stays down in the air.)
  const airLow = mode !== 'free' || p.pos.y - groundH(p.pos.x, p.pos.z) < 3000
  const v = visuals.get(p)!
  const craft = v.craft
  if (!craft.root.visible) return
  // (As last drawn — where a wreck was, before a respawn moves it.)
  _lp.copy(craft.root.position); _lq.copy(craft.root.quaternion); _lb.copy(craft.body.quaternion)
  tmp.lerpVectors(p.prev, p.pos, alpha)
  let dh = p.heading - p.prevHeading
  dh = Math.atan2(Math.sin(dh), Math.cos(dh))
  const heading = p.prevHeading + dh * alpha
  v.heading = heading
  craft.root.position.copy(tmp)
  craft.root.rotation.set(0, heading, 0)
  // Its contact shadow on the ground (src/contact.ts) — not flying (HUNT, an air race) nor a wreck, nor a ghost (a dark
  //  shadow under a see-through ship: the critic).
  if (!flyingNow() && !p.crashing && !p.dead && (p !== ghostP || GHOST_OLD)) contact.add(tmp.x, tmp.y, tmp.z, heading, p.ground)
  // Another ship closer to the camera than you, within 40 m: screen-door faded (to a quarter) so it doesn't fill the
  // view — not in the finish shots or the photo mode, where it's the subject. (Not the ghost: it fades by itself near you.)
  if (!isMe && (p !== ghostP || GHOST_OLD)) {
    const dc = tmp.distanceTo(camera.position)
    const fade = dc < 40 && (mode === 'race' || mode === 'free') && !photo.on && !(mode === 'race' && spectate && race.racers[0].finished) && dc < myCraft.root.position.distanceTo(camera.position) - 2
    craft.setCut(fade ? 0.75 * (1 - THREE.MathUtils.smoothstep(dc, 14, 40)) : 0)
  }
  // Flying (HUNT): the craft's whole orientation, interpolated — loops and rolls included. (An ORBIT race: every
  // racer's, from its own flight craft; its plasma sheath as hot as it is.)
  const afl = mode === 'race' && race.isAir ? airFl.get(p) : undefined
  // (RE-ENTRY: the sheath from less flux — the field brakes for the heat, and through the burn it never glowed.)
  if (afl) {
    craft.root.quaternion.slerpQuaternions(afl.prevQuat, afl.quat, alpha)
    const ht = p.dead ? 0 : Math.max(afl.heat, afl.airModel ? THREE.MathUtils.smoothstep(afl.flux, 0.12, 0.9) : THREE.MathUtils.smoothstep(afl.flux, 0.3, 1.8))
    v.plasma?.set(ht, time)
    v.heat = ht
    // (RE-ENTRY: in the burn every trail runs fire-coloured — the field ahead a meteor shower.)
    // (And through the dive, under ~20 km, white vapour: the field ahead drawing white lines down — the art critic.)
    if (afl.airModel && v.trailBase) {
      const k = THREE.MathUtils.smoothstep(ht, 0.3, 0.8), w = (1 - THREE.MathUtils.smoothstep(afl.pos.y, 12000, 20000)) * THREE.MathUtils.smoothstep(afl.pos.y, 600, 3000) * (1 - k)
      v.trail.forEach((t, j) => t.color.copy(v.trailBase![j]).lerp(HOT_TRAIL, k).lerp(VAPOR_TRAIL, w * 0.8))
    }
  }
  else if ((mode === 'hunt' || (mode === 'free' && freeAir)) && isMe) craft.root.quaternion.slerpQuaternions(flight.prevQuat, flight.quat, alpha)
  // (A flying friend: its whole attitude from the wire — before, it was drawn level, turning only.)
  else if (!isMe && p.flyQ && p.flyPrevQ) craft.root.quaternion.slerpQuaternions(p.flyPrevQ, p.flyQ, alpha)
  // (THE SYSTEM: the star's heat on your hull.)
  if (!afl) v.plasma?.set(IN_SYSTEM && p === player ? sunHeat : 0, time)
  // Just touched down from flight: the hull eases from its flying attitude onto the hover.
  else if (isMe && landBlend > 0) {
    landBlend = Math.max(0, landBlend - dt)
    landTmpQ.copy(craft.root.quaternion)
    const k = 1 - landBlend / 0.45
    craft.root.quaternion.slerpQuaternions(landQ, landTmpQ, k * k * (3 - 2 * k))
  }
  // A flip: two full rolls (eased) on top of the bank.
  const tu = 1 - p.tumble
  const roll = p.tumble > 0 ? p.tumbleDir * Math.PI * 4 * (1 - (1 - tu) * (1 - tu)) : 0
  // A spin-out is messy: the hull shudders and rocks while it whirls.
  const mess = p.spin > 0 ? Math.min(1, p.spin) : 0
  const wob = mess * (Math.sin(time * 23 + p.pos.x) * 0.1 + Math.sin(time * 37) * 0.06)
  // A wreck: tumbling, destroyed, or yours at rest until its repair (RACE) or respawn (FREE ROAM) — it stayed a
  // wreck only while it moved, and lay there clean and white in its own fire.
  const wreck = p.crashing || p.dead || (isMe && ((mode === 'race' && !!race.racers[0].waitRepair) || (mode === 'free' && freeWreckT > 0)))
  // A rival back on the line (its respawn is instant: the race's): within sight it flies there from its wreck as
  // yours does, its pieces homing — a picture only, the race already has it on the line.
  if (!isMe && v.wasWreck && !wreck && mode === 'race' && craft.gone && camera.position.distanceToSquared(p.pos) < 1500 * 1500) {
    v.rep = { t: 0, dur: 1.2, pos: _lp.clone(), rootQ: _lq.clone(), bodyQ: _lb.clone() }
    pieces.beginHome(craft)
  }
  v.wasWreck = wreck
  if (!isMe && v.rep && (v.rep.t >= v.rep.dur || wreck)) { v.rep = undefined; pieces.clear(craft); craft.setGone(0) }
  // The repair's progress, 0–1 (−1: none): yours on the simulation's clock, a rival's on its own.
  let rt = -1
  if (v.rep) {
    if (!isMe) { v.rep.t += dt; rt = Math.min(1, v.rep.t / v.rep.dur) }
    else if (reassembleT >= 0) rt = Math.min(1, (reassembleT + alpha * STEP) / repairBuild)
  }
  const repairing = rt >= 0
  const mend = repairing ? 1 - easeIO(rt) : 0
  // Whole again (a rival's respawn, FREE ROAM's, a restart): the hull back, its pieces shrink away where they lie.
  if (craft.gone && !wreck && !repairing) { pieces.release(craft); craft.setGone(0) }
  // (Pieces gone, no sun shadow: Craft.setGone hides the ship's shadow proxy — the blob stays.)
  craft.setChar(p.crashing ? Math.min(1, p.crashT / 0.9) : wreck ? 1 : mend)
  // Torn open where its pieces came away: more the harder it hit, most when destroyed (src/craft.ts); while it
  // reassembles the holes close as its pieces come home.
  craft.setDamage(wreck ? Math.min(0.95, 0.4 + p.crashSev * 0.12 + (p.hull <= 0 ? 0.15 : 0)) : (isMe ? repairDmg : 0.6) * mend, time)
  // Where a wreck comes to rest it burns on. (Where it was last drawn: a rival's respawn has already moved it, and
  // the fire went up on the line.)
  if (v.wasCrashing && !p.crashing && camera.position.distanceTo(_lp) < 3000) addFire(_lp.x, groundH(_lp.x, _lp.z), _lp.z, 7, 0.9)
  v.wasCrashing = p.crashing
  if (isMe) craft.setFrost(mode === 'hunt' || (mode === 'free' && freeAir) ? flight.ice : 0)
  // (At rest a wreck keeps the attitude its tumble ended in — it sat back up level, hovering, its engines lit.)
  if (wreck && afl) craft.body.rotation.set(time * 2.3 + p.pos.x * 1e-3, time * 1.1, time * 3.4) // (an ORBIT wreck tumbles on along its path)
  else if (wreck) craft.body.rotation.set(p.crashRot.x, p.crashRot.y, p.crashRot.z)
  else craft.body.rotation.set(THREE.MathUtils.lerp(p.prevPitch, p.pitch, alpha) + wob * 0.6, 0, -THREE.MathUtils.lerp(p.prevBank, p.bank, alpha) + roll + wob)
  // Suspension, as seen (the user's list: "spring-damper suspension"; the physics critic: a constant ride height, no squat):
  // the hull on a spring under the hover — it dips and settles on a landing, gives over the ground's bumps, squats nose-up
  // as it pulls, dips as it brakes. Drawn only: the line and the race are the physics' own. (Not flying, not a wreck.)
  if (!wreck && !afl && !flyingNow()) suspend(v, p, craft, dt)
  else { v.sus.y = 0; v.sus.vy = 0; v.sus.p = 0; v.sus.vp = 0; v.sus.air = p.airborne }
  // The repair: the ship flies from where the wreck lay to its place on the line, over an arc, righting itself
  // on the way — eased in and out (it used to vanish there and appear here).
  if (repairing) {
    const e = easeIO(rt), R = v.rep!
    _rp.copy(craft.root.position)
    const d = Math.hypot(_rp.x - R.pos.x, _rp.z - R.pos.z)
    craft.root.position.lerpVectors(R.pos, _rp, e)
    craft.root.position.y += Math.sin(Math.PI * e) * Math.min(30, 3 + d * 0.05)
    _rq.copy(craft.root.quaternion); craft.root.quaternion.slerpQuaternions(R.rootQ, _rq, e)
    _rq.copy(craft.body.quaternion); craft.body.quaternion.slerpQuaternions(R.bodyQ, _rq, e)
  }
  // Suspension squash on landing; a slow float bob on the ground effect.
  // (Riding a hover field: a float you can see — ±0.4 m at a crawl easing to ±0.2 m at Mach 4+, and a gentle pitch and roll
  //  under a degree; at ±0.16 m on a ~10 m hull from a far camera it was 'a dead hover pinned in the centre' — the physics
  //  critic; the user, 2026-12-28: 'subtle hover bob'.)
  // (v2: ±0.42 m was still 'pinned dead centre, no hover float' on the straights from the chase camera 15–25 m back — the
  //  motion critic: ±0.75 m easing to ±0.5 m with speed, a slow sideways drift on the field, and the float's tilt with it.)
  const bobA = p.airborne || wreck ? 0 : THREE.MathUtils.lerp(0.75, 0.5, Math.min(1, p.mach / 4)), bph = p.pos.x * 0.001
  const bob = (Math.sin(time * 1.5 + bph) * 0.72 + Math.sin(time * 2.6 + bph * 1.3) * 0.28) * bobA
  craft.body.position.y = -p.squash * 0.55 + bob
  craft.body.position.x = (Math.sin(time * 0.83 + bph * 0.7) * 0.7 + Math.sin(time * 1.37 + bph) * 0.3) * bobA * 0.55
  if (bobA > 0) { craft.body.rotation.x += Math.sin(time * 1.3 + bph * 2.1) * 0.02 * bobA / 0.75; craft.body.rotation.z += Math.sin(time * 0.83 + bph * 0.7 + 0.6) * 0.03 * bobA / 0.75 }
  craft.body.scale.set(1 + p.squash * 0.04, 1 - p.squash * 0.1, 1)
  craft.root.updateMatrixWorld(true)
  // (A wreck, or one rebuilding, keeps its detailed shape at any range: the far one is whole.)
  craft.lod(camera.position, wreck || repairing)
  // Its pieces home onto it as drawn now.
  if (repairing) pieces.home(craft, rt)
  // (An air race's finisher rolled out and slowing: the engines idle — parked, it still showed a full plume streaming over the
  //  runway in the rest camera's shot.)
  const parked = mode === 'race' && race.isAir && !!race.racers.find((q) => q.p === p)?.finished
  const throttle = wreck || repairing ? 0 : parked ? 0.3 * THREE.MathUtils.smoothstep(p.speed, 0, 600) : 0.3 + 0.7 * p.throttle
  // (An air race's rivals: the burner's flame eased — on in ~0.08 s, off in ~0.35 s. Their pilots switch it on and off up to
  //  ~11 times a second as the energy crosses their line, a flame strobe on any rival near you — the critics, round 3.)
  let boost = p.boost
  if (!isMe && race.isAir) { const b0 = flameS.get(p) ?? boost; boost = b0 + (boost - b0) * (1 - Math.exp(-dt * (boost > b0 ? 12 : 3))); flameS.set(p, boost) }
  if (parked) boost = 0
  // (The turn: the nose's swing since last frame in the ship's own axes, as a rate — the plume trails toward the inside of
  //  the turn, where the ship came from — and only on the move.)
  let lagX = 0, lagY = 0
  {
    const e = craft.body.matrixWorld.elements
    _ff.set(e[8], e[9], e[10]).normalize(); _fx.set(e[0], e[1], e[2]).normalize(); _fy.set(e[4], e[5], e[6]).normalize()
    const pf = flameFwd.get(p)
    if (pf && dt > 1e-4) {
      const k = (0.07 / dt) * THREE.MathUtils.smoothstep(p.speed, 40, 400)
      lagX = (_ff.dot(_fx) - pf.dot(_fx)) * k; lagY = (_ff.dot(_fy) - pf.dot(_fy)) * k
    }
    if (pf) pf.copy(_ff); else flameFwd.set(p, _ff.clone())
  }
  // (A rival's own phase: its time is the clock alone now — the old time + x/100 ran its flicker faster the faster it went.)
  craft.setFlames(throttle, boost, time, IN_SYSTEM && isMe ? Math.min(flight.speed, 3000) : p.speed, lagX, lagY)
  // The drift charge shows in the exhaust itself (no HUD bar): blue at level one, violet-white at two.
  if (!isMe) { const rc = rivalCols.get(p); if (rc) craft.setFlameTint(rc, 0.55) }
  else if (IN_SYSTEM && jumpK > 0) craft.setDriftTint(1, jumpK * 0.85) // (the jump: the engines burn blue-white)
  else craft.setDriftTint(p.drift >= 2 ? 2 : 1, isMe && p.drift >= 0.9 && !p.burning ? Math.min(1, (p.drift - 0.9) * 4) * (0.75 + 0.25 * Math.sin(time * 30)) : 0)
  if (p.dead || repairing) return
  const near = camera.position.distanceToSquared(tmp) < 1500 * 1500
  for (let i = 0; i < v.trail.length; i++) {
    nozzleW.copy(craft.nozzles[v.trail.length === 1 ? 1 : i]).applyMatrix4(craft.body.matrixWorld)
    // (An ORBIT race: a point every 220 m for a rival, 60 for you — and brighter: they streak across the dark.)
    const airR = mode === 'race' && race.isAir
    v.trail[i].push(nozzleW, dt, airR ? (isMe ? 60 : 220) : 0)
    // (FLASH FLOOD, LOST CITY's swamp: a rival's ribbon fades while it runs in water — over the flood the coloured
    //  strips read as road paint; its wake on the water says where it is.)
    const wetK = (FLOOD || LOSTC) && !isMe ? 1 - 0.85 * THREE.MathUtils.smoothstep(p.water, 0.05, 0.4) : 1
    // (An air race's finisher slowing to a stop: its trail fades out — its newest point rides along with the craft until it has
    //  gone 60 m, so parked, a ribbon reached from the engines back to the last point laid: three orange bands over the
    //  runway in the rest camera's shot.)
    v.trail[i].strength = (isMe ? 0.2 + p.boost * 0.8 : airR ? 0.6 + p.boost * 0.4 : 0.16 + p.boost * 0.18) * wetK * (parked ? THREE.MathUtils.smoothstep(p.speed, 30, 600) : 1)
      * (replayOn && rcam.kind === 'wide' && p !== rbufPs[rp.sub] ? 0 : 1)
  }
  if (isMe) {
    // (Flying: from the nose's swing — the Player's yaw rate is the ground model's, never set in the air,
    //  so hard turns drew no more vapour than a straight line. A full-rate turn above ~Mach 1.5 pulls
    //  long wingtip trails; a gentle one none.)
    const vap = flyingNow()
      ? THREE.MathUtils.clamp((p.mach - 0.9) / 1.2, 0, 1) * THREE.MathUtils.smoothstep(flight.omega.length(), 0.3, 0.95) * 1.5 * (1 - vacSeen())
      : THREE.MathUtils.clamp((p.mach - 1.5) / 3, 0, 1) * (0.25 + Math.min(1, Math.abs(p.yawRate) * 1.4))
    for (let i = 0; i < 2; i++) {
      nozzleW.copy(craft.wingtips[i]).applyMatrix4(craft.body.matrixWorld)
      v.vapour[i].push(nozzleW, dt)
      v.vapour[i].strength = vap * 0.6
    }
  }
  // Sand thrown up behind, laid along the path since last frame. (Not by the ghost: a see-through
  // recording, never simulated — its height over the ground is never known, so it threw sand mid-air.)
  if (near && p.agl < 8 && p !== ghostP) {
    const seg = v.lastDust.distanceTo(tmp)
    const n = Math.min(isMe ? 10 : 4, Math.ceil(seg / 14)) * (0.4 + p.boost * 0.8 + p.brake * 2)
    for (let i = 0; i < n; i++) {
      const k = Math.random()
      const x = v.lastDust.x + (tmp.x - v.lastDust.x) * k, z = v.lastDust.z + (tmp.z - v.lastDust.z) * k
      const e = resetE()
      e.x = x + (Math.random() - 0.5) * 4; e.y = groundH(x, z) + 0.5; e.z = z + (Math.random() - 0.5) * 4
      const sp = 14 + p.boost * 22
      e.vx = p.vel.x * 0.08 + p.right.x * (Math.random() - 0.5) * sp * 2; e.vy = 6 + Math.random() * sp; e.vz = p.vel.z * 0.08 + p.right.z * (Math.random() - 0.5) * sp * 2
      e.life = 0.9 + Math.random() * 1.1; e.size0 = 1.5; e.size1 = 9 + p.boost * 8
      e.r = DUST[0]; e.g = DUST[1]; e.b = DUST[2]; e.a = 0.3 * (1 - p.agl / 8); e.drag = 2.4; e.grav = 6
      // (CINDER: the pack's ash, back-lit by the low sun, washed the whole lower screen grey and buried the
      // route's edges — rivals' a third as dense there.)
      if (BIOME === 'lava' && !isMe) e.a *= 0.35
      // WHITEWATER: over the river it is spray — white, thrown higher, falling faster (the rooster tail).
      if (canyon && canyon.style === 'forest' && world.canyonOn && canyon.inside(x, z)) { e.r = 0.9; e.g = 0.95; e.b = 1.0; e.a *= 0.5; e.vy *= 1.4; e.grav = 26; e.size1 *= 0.45 }
      fx.smoke.emit(e)
    }
  }
  // The wake's walls: past Mach 2.5 skimming the ground, its shock throws sand (snow, ash) up and out in two sheets, one to
  // each side — the faster, the higher and wider. (Not YAKOU's paved streets. Yours only: the pack ahead's walls, flown
  //  into at Mach 6, filled the whole view with dust.)
  if (isMe && p.agl < 7 && p.mach > 2.5 && !p.crashing && !p.dead && BIOME !== 'city' && !NO_WALLS) {
    const seg = v.lastDust.distanceTo(tmp), m = Math.min(10, p.mach), k = THREE.MathUtils.smoothstep(p.mach, 2.5, 5) * (1 - 0.5 * p.agl / 7)
    const n = Math.min(6, Math.ceil(seg / 10)) * fx.smoke.density
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) {
      const u = Math.random(), x = v.lastDust.x + (tmp.x - v.lastDust.x) * u, z = v.lastDust.z + (tmp.z - v.lastDust.z) * u
      const e = resetE(), out = (40 + 26 * m) * (0.6 + Math.random() * 0.6)
      // (Thrown from well out to the side and small at first: from under the hull, the chase camera flew through them a few
      //  metres off and the whole view went to orange fog.)
      const side = 14 + Math.random() * 8
      e.x = x + p.right.x * s * side; e.y = groundH(x, z) + 1; e.z = z + p.right.z * s * side
      // (Thrown up fast, past the camera's height: low sheets sat across the chase camera's wide view as fog.)
      e.vx = p.vel.x * 0.06 + p.right.x * s * out; e.vy = (18 + 12 * m) * (0.6 + Math.random() * 0.7); e.vz = p.vel.z * 0.06 + p.right.z * s * out
      e.life = 1.1 + Math.random() * 1.3
      e.size0 = 3; e.size1 = (16 + 8 * m) * (0.7 + Math.random() * 0.6)
      e.r = DUST[0]; e.g = DUST[1]; e.b = DUST[2]; e.a = 0.36 * k
      e.r1 = 1.08; e.g1 = 1.1; e.b1 = 1.12
      e.drag = 2.6; e.grav = 14
      fx.smoke.emit(e)
    }
  }
  // Rivals far away: a hot engine glow sized to stay a few pixels wide at any range. (Not in the photo finish: sized by
  // the distance to its cameras, a km off down a long lens, it was a 12 m pink ball over the rival — the critic.)
  if (!isMe && p !== ghostP && !photo.on) {
    const d = Math.sqrt(camera.position.distanceToSquared(tmp))
    // (Dimmed through an event's fog like light through it, and at 2× its colour, not 3×: bright, the fog's bright-light
    //  exception left it at full strength — a rival kilometres off in a storm or the ash showed as "a lamp / a second sun"
    //  in the cloud, and one ahead of you as "a white glow at your own nozzles", both critics; at 3× it blew out to white.)
    const evW = EV_U.uEvFog.value.w, tr = evW > 0 ? Math.exp(-d * evW) : 1
    if (d > 120 && tr > 0.03) {
      nozzleW.copy(craft.nozzles[1]).applyMatrix4(craft.body.matrixWorld)
      const e = resetE()
      e.x = nozzleW.x; e.y = nozzleW.y; e.z = nozzleW.z
      e.vx = p.vel.x; e.vy = p.vel.y; e.vz = p.vel.z
      const sz = Math.min(60, d * 0.012)
      e.life = 0.04; e.size0 = sz; e.size1 = sz
      const col = rivalColor(p)
      e.r = col.r * 2 * tr; e.g = col.g * 2 * tr; e.b = col.b * 2 * tr; e.a = 1
      fx.glow.emit(e, true)
    }
  }
  // Drifting: sand sprayed out sideways from under the hull, and glow sparks showing the charge.
  if (near && (p.drifting || p.spin > 0) && !p.airborne) {
    const out = p.slip > 0 ? 1 : -1
    for (let i = 0; i < (isMe ? 5 : 2); i++) {
      const e = resetE()
      e.x = tmp.x + p.right.x * out * 2 + (Math.random() - 0.5) * 3; e.y = groundH(tmp.x, tmp.z) + 0.6; e.z = tmp.z + p.right.z * out * 2 + (Math.random() - 0.5) * 3
      const sp = 40 + Math.abs(p.slip) * 90
      e.vx = p.vel.x * 0.25 + p.right.x * out * sp; e.vy = 8 + Math.random() * 18; e.vz = p.vel.z * 0.25 + p.right.z * out * sp
      e.life = 0.9 + Math.random() * 0.8; e.size0 = 2; e.size1 = 12; e.r = DUST[0]; e.g = DUST[1]; e.b = DUST[2]; e.a = 0.4; e.drag = 2.4; e.grav = 8
      fx.smoke.emit(e)
    }
    if (isMe && p.drifting) {
      const l2 = p.drift >= 2, l1 = p.drift >= 0.9
      for (const side of [0, 1]) {
        if (!l1 && Math.random() < 0.6) continue
        nozzleW.copy(craft.sidePuffs[side]).applyMatrix4(craft.body.matrixWorld)
        const e = resetE()
        e.x = nozzleW.x; e.y = nozzleW.y - 0.4; e.z = nozzleW.z
        e.vx = p.vel.x * 0.9 + (Math.random() - 0.5) * 30; e.vy = Math.random() * 20; e.vz = p.vel.z * 0.9 + (Math.random() - 0.5) * 30
        e.life = 0.25; e.size0 = 0.6; e.size1 = 0.3; e.streak = 1; e.drag = 2; e.grav = 30
        // Charging: dull orange grit; level one: blue; level two: violet-white and bigger.
        if (l2) { e.r = 6; e.g = 2.6; e.b = 7.5; e.size0 = 0.9 } else if (l1) { e.r = 1.2; e.g = 3.5; e.b = 7 } else { e.r = 2.2; e.g = 1.0; e.b = 0.35 }
        e.a = 1
        fx.glow.emit(e)
      }
    }
  }
  // FROSTLINE: snow drifting through the air around you (a few flakes a frame, small, slow, wind-blown).
  if (isMe && airLow && BIOME === 'ice') {
    // (Never right at the camera — near flakes were big soft discs — fine, many, streaking with speed.)
    for (let i = 0, nA = ambN(24, dt); i < nA; i++) {
      const e = resetE()
      const ahead = 25 + Math.random() * 235, side = (Math.random() - 0.5) * 160
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = groundH(e.x, e.z) + 1 + Math.random() * 30
      e.vx = 14 + Math.random() * 6; e.vy = -2 - Math.random() * 2; e.vz = 6
      e.life = 2.5; e.size0 = 0.1; e.size1 = 0.1; e.r = 1.6; e.g = 1.7; e.b = 1.9; e.a = 0.9; e.streak = p.mach > 1.5 ? 1 : 0
      fx.air.emit(e)
    }
  }
  // YAKOU's rain quarter: rain streaking past, as MONSOON's, teal in the haze.
  if (isMe && airLow && world.city && world.cityRain > 0.05) {
    // (Heavier than MONSOON's: the critics saw no rain at all in RAINLINE.)
    const n = ambN(70 * world.cityRain, dt)
    for (let i = 0; i < n; i++) {
      const e = resetE()
      const ahead = -20 + Math.random() * 220, side = (Math.random() - 0.5) * 180
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = tmp.y + 2 + Math.random() * 50
      e.vx = 3; e.vy = -80 - Math.random() * 25; e.vz = 1
      e.life = 0.5; e.size0 = 0.08; e.size1 = 0.08; e.r = 0.8; e.g = 1.1; e.b = 1.15; e.a = 0.6; e.streak = 1
      fx.glow.emit(e)
    }
  }
  // MONSOON: rain — streaks falling past you — and low mist drifting through the trunks.
  if (isMe && airLow && BIOME === 'jungle') {
    for (let i = 0, nA = ambN(26, dt); i < nA; i++) {
      const e = resetE()
      const ahead = -20 + Math.random() * 200, side = (Math.random() - 0.5) * 160
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = tmp.y + 4 + Math.random() * 45
      e.vx = 3; e.vy = -70 - Math.random() * 25; e.vz = 1
      e.life = 0.5; e.size0 = 0.05; e.size1 = 0.05; e.r = 0.9; e.g = 1.0; e.b = 1.05; e.a = 0.45; e.streak = 1
      fx.glow.emit(e)
    }
    if (Math.random() < 0.5) {
      const e = resetE()
      const ahead = 60 + Math.random() * 400, side = (Math.random() - 0.5) * 500
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = groundH(e.x, e.z) + 4 + Math.random() * 18
      e.vx = 2; e.vy = 0.3; e.vz = 1
      e.life = 4; e.size0 = 16; e.size1 = 34; e.r = 0.5; e.g = 0.58; e.b = 0.52; e.a = 0.09
      fx.smoke.emit(e)
    }
  }
  // VERDANT: pollen and seed fluff drifting in the sun.
  if (isMe && airLow && BIOME === 'forest') {
    for (let i = 0, nA = ambN(10, dt); i < nA; i++) {
      const e = resetE()
      const ahead = 25 + Math.random() * 235, side = (Math.random() - 0.5) * 180
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = groundH(e.x, e.z) + 1 + Math.random() * 20
      e.vx = 3 + Math.random() * 2; e.vy = 0.4 * (Math.random() - 0.3); e.vz = 1.5
      e.life = 2.6; e.size0 = 0.12; e.size1 = 0.12; e.r = 1.8; e.g = 1.75; e.b = 1.3; e.a = 0.75; e.streak = p.mach > 1.5 ? 1 : 0
      fx.smoke.emit(e)
    }
  }
  // CINDER: embers rising through the air around you, glowing, drifting with the heat.
  if (isMe && airLow && BIOME === 'lava') {
    // (700 a second: 840 at 60 Hz kept 72% of the pool before anything else was lit.)
    for (let i = 0, nA = ambN(700 / 60, dt); i < nA; i++) {
      const e = resetE()
      const ahead = 25 + Math.random() * 235, side = (Math.random() - 0.5) * 180
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = groundH(e.x, e.z) + Math.random() * 25
      e.vx = 4 * (Math.random() - 0.5); e.vy = 3 + Math.random() * 5; e.vz = 4 * (Math.random() - 0.5)
      e.life = 2.2; e.size0 = 0.14; e.size1 = 0.05; e.r = 4.5; e.g = 1.3; e.b = 0.25; e.a = 1; e.streak = p.mach > 1.5 ? 1 : 0
      fx.glow.emit(e)
    }
  }
  // Flying: speed in the air itself. Motes hanging still in the air ahead, drawn as streaks of their
  // motion past the camera (particles.ts, streak 2) — more and longer the faster you go. (At fighting
  // height there was nothing near enough to pass: Mach 3 read as a glide.) Small additive quads in the
  // glow pool: no measurable frame cost. (Cloud puffs to fly through at 1–2 km were tried — billboards
  // that far off read as a row of round blobs in the sky — and left out.)
  if (isMe && speedFx && !photo.on && !replayOn && flyingNow() && vacSeen() < 0.95) {
    const air = (1 - vacSeen()) * (1 - 0.6 * flight.thin)
    const vd = tmp2.copy(flight.vel).normalize()
    const side = tmp3.set(-vd.z, 0, vd.x)
    if (side.lengthSq() < 1e-4) side.set(1, 0, 0)
    side.normalize()
    const upv = _upv.crossVectors(side, vd)
    // (Per second × dt, not per frame — at 120 Hz it was twice the motes of 60 Hz, at 30 half: the same
    //  density as 60 Hz had, through an accumulator so low rates still come out.)
    moteAcc = Math.min(moteAcc + Math.min(16, Math.max(0, (p.mach - 0.5) * 4.5)) * air * 60 * dt, 48)
    const n = Math.floor(moteAcc)
    moteAcc -= n
    for (let i = 0; i < n; i++) {
      const e = resetE()
      // (In a hollow cylinder round the path: never through the craft or the camera's face.)
      const ahead = 40 + Math.random() * 420, a = Math.random() * 6.283, r = 7 + Math.random() * 55
      e.x = tmp.x + vd.x * ahead + side.x * Math.cos(a) * r + upv.x * Math.sin(a) * r
      e.y = tmp.y + vd.y * ahead + side.y * Math.cos(a) * r + upv.y * Math.sin(a) * r
      e.z = tmp.z + vd.z * ahead + side.z * Math.cos(a) * r + upv.z * Math.sin(a) * r
      if (e.y < groundH(e.x, e.z) + 2) continue
      e.vx = 0; e.vy = 0; e.vz = 0
      e.life = 0.7; e.size0 = 0.2; e.size1 = 0.2
      const k = 1.5 * Math.min(1, p.mach / 3)
      e.r = 1.0 * k; e.g = 1.0 * k; e.b = 1.05 * k; e.a = 1; e.streak = 2
      fx.glow.emit(e)
    }
  }
  // On the ground too, motes hanging low in the air to either side, drawn as streaks of their motion past the camera
  // (streak 2, as flying has) — perspective-true, they run outward from ahead; none in a 6 m lane round the path, so the
  // view ahead stays clear. Per second × dt, as the flying motes. (Trials 2026-12-10, kept by the user.)
  // (Not in the replay: drawn as streaks along the race camera's motion, under its cameras they were dots — "dirt on the lens".)
  if (isMe && speedFx && !photo.on && !replayOn && !flyingNow() && p.mach > 0.8 && !p.dead) {
    groundMoteAcc = Math.min(groundMoteAcc + Math.min(22, (p.mach - 0.8) * 3.5) * 60 * dt, 64)
    const n = Math.floor(groundMoteAcc)
    groundMoteAcc -= n
    for (let i = 0; i < n; i++) {
      const e = resetE()
      const ahead = 30 + Math.random() * 330, sgn = Math.random() < 0.5 ? -1 : 1, side = sgn * (6 + Math.pow(Math.random(), 0.7) * 60)
      e.x = tmp.x + p.fwd.x * ahead + p.right.x * side; e.z = tmp.z + p.fwd.z * ahead + p.right.z * side
      e.y = groundH(e.x, e.z) + 0.4 + Math.pow(Math.random(), 1.6) * 9
      e.vx = 0; e.vy = 0; e.vz = 0
      e.life = 0.6; e.size0 = 0.16 + Math.random() * 0.1; e.size1 = e.size0
      const k = 1.1 * Math.min(1, (p.mach - 0.8) / 3)
      e.r = DUST[0] * 1.6 * k + 0.25 * k; e.g = DUST[1] * 1.7 * k + 0.25 * k; e.b = DUST[2] * 1.9 * k + 0.25 * k; e.a = 1; e.streak = 2
      fx.glow.emit(e)
    }
  }
  // Speed cues: sand wisps hanging low in the air ahead, which rush past at your speed. (Not in an air race: RE-ENTRY's
  // roll-out filled with orange discs, ~3× once there were more of them — the art critic, round 3b.)
  // (Never flying: the flight's syncTo sets airborne false, and they were laid on the ground 1–160 km below every frame —
  //  ~2,000 invisible quads in the smoke pool uncapped: the code critic, round 3b. Per second, not per frame.)
  // (CLOUD FOREST inside the cloud: none — in the white they were round grey discs near the craft, dirt on the lens; its
  //  wisps do that job there — the art critic, round 3.)
  if (isMe && !photo.on && !p.airborne && p.mach > 0.8 && !flyingNow() && !(CFOREST && camera.position.y > CF.base && camera.position.y < CF.ceil)) {
    // (Twice as many as they were and nearer the lens — dust you pass through: trials 2026-12-10, kept.)
    wispAcc = Math.min(wispAcc + Math.min(14, p.mach * 2.4) * 60 * dt, 28)
    const n = Math.floor(wispAcc); wispAcc -= n
    for (let i = 0; i < n; i++) {
      const ahead = 50 + Math.random() * 220, side = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 45)
      const x = tmp.x + p.fwd.x * ahead + p.right.x * side, z = tmp.z + p.fwd.z * ahead + p.right.z * side
      const e = resetE()
      e.x = x; e.y = groundH(x, z) + 0.6 + Math.random() * 5; e.z = z
      e.vx = 0; e.vy = 0; e.vz = 0
      e.life = 0.5 + Math.random() * 0.4; e.size0 = 1 + Math.random() * 2; e.size1 = 2.5 + Math.random() * 3
      e.r = DUST[0] * 1.15; e.g = DUST[1] * 1.3; e.b = DUST[2] * 1.5; e.a = 0.35
      // (BLACK ICE: ice dust as thin pale streaks low over the ice at the sides, drawn by their motion past the camera — soft
      //  1–5 m puffs were pale snowball bokeh on the black mirror (round 3), and made small and faint nothing moved past on
      //  the open ice at all (round 4).)
      // (Nearer, a little wider, all of them: half as many, 8–40 m out and 0.14 m thin, the floor's flow stayed 2.5 against
      //  the shore's 4+ — round 5.)
      if (BLACKI) {
        const ah = 25 + Math.random() * 140, sd2 = (Math.random() < 0.5 ? -1 : 1) * (6 + Math.random() * 26)
        e.x = tmp.x + p.fwd.x * ah + p.right.x * sd2; e.z = tmp.z + p.fwd.z * ah + p.right.z * sd2; e.y = groundH(e.x, e.z) + 0.3 + Math.random() * 1.8
        e.life = 0.4; e.size0 = 0.26 + Math.random() * 0.12; e.size1 = e.size0
        const kk = Math.min(1, (p.mach - 0.8) / 3)
        e.r = 0.6 * kk; e.g = 0.8 * kk; e.b = 0.95 * kk; e.a = 0.3 + Math.random() * 0.15; e.streak = 2
        fx.glow.emit(e); continue
      }
      fx.smoke.emit(e)
    }
  }
  // Rubbing rock: a stream of sparks at the contact.
  if (p.scrape > 0.05 && near) sparks(p.scrapeAt.x, p.scrapeAt.y, p.scrapeAt.z, p.vel, Math.ceil(p.scrape * 6), 0.6)
  if (isMe && Math.abs(input.c.strafe) > 0.2) {
    const side = input.c.strafe > 0 ? 0 : 1
    nozzleW.copy(craft.sidePuffs[side]).applyMatrix4(craft.body.matrixWorld)
    const e = resetE()
    e.x = nozzleW.x; e.y = nozzleW.y; e.z = nozzleW.z
    const out = side === 0 ? -1 : 1
    e.vx = p.vel.x + p.right.x * out * 40; e.vy = 0; e.vz = p.vel.z + p.right.z * out * 40
    e.life = 0.15; e.size0 = 1.6; e.size1 = 3.5; e.r = 1.5; e.g = 3; e.b = 6; e.a = 1; e.drag = 4
    fx.glow.emit(e)
  }
  // A wreck burns as it tumbles: fire at the hull, a thick black plume behind.
  if (p.crashing && near) {
    // (The plume spread along the path covered since last frame too, more puffs the further it went: three at the hull each
    //  frame left 'evenly spaced beads' of smoke behind a fast wreck — round 12's physics critic.)
    const gapS = v.lastDust.distanceTo(tmp), ns = Math.min(9, 3 + Math.ceil(gapS / 5))
    for (let k = 0; k < ns; k++) {
      const e = resetE(), u = (k + Math.random()) / ns
      e.x = tmp.x + (v.lastDust.x - tmp.x) * u + (Math.random() - 0.5) * 3; e.y = tmp.y + (v.lastDust.y - tmp.y) * u + Math.random() * 2; e.z = tmp.z + (v.lastDust.z - tmp.z) * u + (Math.random() - 0.5) * 3
      e.vx = p.vel.x * 0.5; e.vy = 10 + Math.random() * 10; e.vz = p.vel.z * 0.5
      // (Hot smoke: it rises and spreads as it ages — buoyant −14, swelling to ~2× — so the older trail overlaps into a
      //  plume instead of lying flat in lumps along the path: round 12's critics.)
      e.life = 1.8 + Math.random(); e.size0 = 3; e.size1 = 22 + Math.random() * 12
      e.r = 0.05; e.g = 0.045; e.b = 0.04; e.a = 0.75; e.r1 = 2.5; e.g1 = 2.4; e.b1 = 2.3; e.drag = 1.8; e.grav = -14
      fx.smoke.emit(e)
    }
    // (Spread along the distance covered since last frame: a stream of fire, not a row of beads.)
    // (Along the wreck's actual path since last frame — in a crash p.vel is not what moves it, and the
    // stream came out as beads.)
    const gap = v.lastDust.distanceTo(tmp)
    const nf = Math.min(10, 3 + Math.ceil(gap / 3))
    for (let k = 0; k < nf; k++) {
      const u = k / nf
      const f = resetE()
      f.x = tmp.x + (v.lastDust.x - tmp.x) * u; f.y = tmp.y + 0.5 + (v.lastDust.y - tmp.y) * u; f.z = tmp.z + (v.lastDust.z - tmp.z) * u
      f.vx = (Math.random() - 0.5) * 8; f.vy = 6 + Math.random() * 6; f.vz = (Math.random() - 0.5) * 8
      // (Dim and red-orange: at r 7 / g 3 this stream bloomed the whole screen orange behind the crash camera.)
      f.life = 0.3 + Math.random() * 0.25; f.size0 = 2; f.size1 = 5; f.r = 2.4; f.g = 0.6 + Math.random() * 0.5; f.b = 0.15; f.a = 0.85; f.r1 = 0.8; f.g1 = 0.1; f.b1 = 0.02; f.drag = 2.5
      fx.glow.emit(f)
    }
  }
  // Smoking when badly hurt.
  if (p.hull < 35 && near) {
    const e = resetE()
    e.x = tmp.x; e.y = tmp.y + 0.8; e.z = tmp.z
    e.vx = p.vel.x * 0.7; e.vy = 6; e.vz = p.vel.z * 0.7
    e.life = 1; e.size0 = 1.5; e.size1 = 7; e.r = 0.06; e.g = 0.055; e.b = 0.05; e.a = 0.6; e.r1 = 3; e.g1 = 3; e.b1 = 3; e.drag = 3
    fx.smoke.emit(e)
  }
  v.lastDust.copy(tmp)
}

// ── frame pacing ──
// On a high-refresh screen a frame that misses the refresh is shown alternately for one refresh and two:
// judder, at a "high" frame rate. AUTO watches for that and steps down to an EVEN rate — a whole number of
// refreshes per frame (144 Hz: 72, then 48; 120 Hz: 60, then 40; 165 Hz: 82, then 55) — and never back up
// mid-race. (It used to cap at 16.7 ms: on a 144 Hz laptop that rendered every THIRD refresh, 48 fps, and it
// retried the full rate every 8–60 s, a burst of missed frames each time — "unstable 60, lag and hitches".)
// 60 / 120 / MAX are fixed (60 = the even rate nearest 60). rAF still fires every refresh; skipped ones don't render.
// Refresh interval: the median of the last 30 rAF gaps, in a fixed ring (no per-frame arrays).
const rafGaps = new Float64Array(30), rafSorted = new Float64Array(30)
let rafN = 0, rafHead = 0, refreshMs = 16.7
let lastRaf = performance.now()
let autoMisses = 0, autoFrames = 0
/** This race's frames and misses: a race held cleanly lets the next try one step faster (once a session). */
let paceRaceFrames = 0, paceRaceMiss = 0, paceTriedUp = false
/** Tests: a frame cap forced, ms (headless Chrome runs at 60 Hz: a 120 Hz screen's 60 cap can't happen there). */
let testCapMs = 0
function frameCap(): number {
  if (testCapMs > 0) return testCapMs
  const refresh = refreshMs
  if (refresh > 12) return 0 // a 60 Hz screen: every refresh
  if (settings.fps === '60') return refresh * Math.max(1, Math.round(16.67 / refresh))
  if (settings.fps === '120' || settings.fps === 'max') return 0
  return paceN > 1 ? refresh * paceN : 0
}
/** No pacing decisions until this time: a boot, a race start, a mode change — their first frames are heavy
 *  (first draws, the start burst) and said nothing about the frame rate the race will hold. (On a 120 Hz
 *  screen they tripped AUTO into a 60 cap in the first second, and it stayed there all race.) */
let paceGraceUntil = 0, paceState = ''
function paceAuto(delta: number, now: number): void {
  // A new moment (a race starts or ends, a mode): hold the judgement for 3 s. Capped, it cannot see whether
  // a faster rate would hold, so it never tries mid-race (each try was a burst of missed frames); a race
  // held cleanly lets the next one start a step faster, once a session — if that misses, it steps back.
  const st = mode + '|' + race.state
  if (st !== paceState) {
    if (paceN > 1 && !paceTriedUp && paceRaceFrames > 1800 && paceRaceMiss < paceRaceFrames * 0.004) { paceN--; paceTriedUp = true; savePace() }
    paceState = st; paceGraceUntil = now + 3000; autoFrames = 0; autoMisses = 0; paceRaceFrames = 0; paceRaceMiss = 0; govAcc = 0; govN = 0
  }
  if (now < paceGraceUntil || delta > 250) return
  if (settings.fps !== 'auto') return
  const refresh = refreshMs
  if (refresh > 12) return
  autoFrames++; paceRaceFrames++
  if (delta > refresh * paceN * 1.45) { autoMisses++; paceRaceMiss++ }
  if (autoFrames >= 120) {
    // (A step down is the last resort: first the resolution trims itself to hold the rate — governor. Never below ~38 fps.)
    if (autoMisses > 10 && refresh * (paceN + 1) <= 26 && (dynPerf <= 0.62 || tierName !== 'auto')) { paceN++; savePace() }
    autoFrames = 0; autoMisses = 0
  }
}


// ── ?prof=1: each part of a frame timed (CPU), for finding which one spikes (g.prof()) ──
const PROF = params.has('prof')
let profT = 0
const profCur: Record<string, number> = {}
const profLog: Record<string, number>[] = []
/** Per frame: how many sim steps ran and their time (ms) — a 'sim' spike is a catch-up frame or a heavy step. */
const profStepLog: [number, number][] = []
let profSteps = 0, profStepMs = 0
function pm(name: string): void {
  if (!PROF) return
  const t = performance.now()
  if (name) profCur[name] = (profCur[name] ?? 0) + (t - profT)
  profT = t
}
function profEnd(): void {
  if (!PROF) return
  profLog.push({ ...profCur }); profStepLog.push([profSteps, profStepMs]); profSteps = 0; profStepMs = 0
  if (profLog.length > 20000) { profLog.shift(); profStepLog.shift() }
  for (const k in profCur) delete profCur[k]
}
function profSummary(): string {
  const keys = [...new Set(profLog.flatMap((r) => Object.keys(r)))]
  const tot = profLog.map((r) => Object.values(r).reduce((a, b) => a + b, 0))
  const q = (a: number[], f: number) => { const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(s.length * f))] ?? 0 }
  const lines = keys.map((k) => { const a = profLog.map((r) => r[k] ?? 0); return `${k.padEnd(16)} p50 ${q(a, 0.5).toFixed(2)}  p99 ${q(a, 0.99).toFixed(2)}  p99.9 ${q(a, 0.999).toFixed(2)}  max ${Math.max(...a).toFixed(1)}` })
  const worst = profLog.map((r, i) => [tot[i], r, i] as const).sort((a, b) => b[0] - a[0]).slice(0, 6)
  return `${profLog.length} frames · total p50 ${q(tot, 0.5).toFixed(2)} p99 ${q(tot, 0.99).toFixed(2)} max ${Math.max(...tot).toFixed(1)} ms\n` + lines.join('\n') +
    '\nworst: ' + worst.map(([t, r, i]) => `#${i} ${t.toFixed(1)}ms [${Object.entries(r).filter(([, v]) => v > 1).map(([k, v]) => `${k} ${v.toFixed(1)}`).join(', ')}; ${profStepLog[i]?.[0] ?? 0} steps ${(profStepLog[i]?.[1] ?? 0).toFixed(1)} ms]`).join('\n       ')
}
function frame(now: number): void {
  if (retired || frozen) return
  requestAnimationFrame(frame)
  if (dormant) { last = now; return }
  rafGaps[rafHead] = now - lastRaf; lastRaf = now
  rafHead = (rafHead + 1) % 30; if (rafN < 30) rafN++
  if ((rafHead & 7) === 0) { const v = rafSorted.subarray(0, rafN); v.set(rafGaps.subarray(0, rafN)); v.sort(); refreshMs = v[rafN >> 1] }
  const cap = frameCap()
  if (cap > 0 && now - last < cap - refreshMs * 0.5) return
  paceAuto(now - last, now)
  const realDt = Math.min(0.1, (now - last) / 1000)
  lastMs = now - last
  last = now
  const netOn = netLive()
  if (paused && !netOn) return
  frames++; fpsT += realDt
  frameNo++
  if (fpsT >= 0.5) { fps = frames / fpsT; frames = 0; fpsT = 0 }
  governor(lastMs)
  drainSwaps() // (one finished world shape swapped in a frame: src/lod.ts)
  renderer.info.reset()
  pm('')

  let timeScale = 1
  if (hitstop > 0) { hitstop -= realDt; timeScale = 0.06 }
  else if (slowmoT > 0) { slowmoT -= realDt; timeScale = THREE.MathUtils.lerp(1, 0.22, Math.min(1, slowmoT / 0.6)); if (slowmoT <= 0) sound.slowmo(0) }
  if (slowmoT > 0) sound.slowmo(Math.min(1, slowmoT / 0.6))
  timeScale = Math.min(timeScale, photoScale(realDt))
  // (A party race: no slow motion, hit-stop or photo slow-mo — every machine's race runs on the same clock.)
  if (netOn) { timeScale = 1; hitstop = 0; slowmoT = 0 }
  // (The instant replay: the world's clock at the replay's speed — slow round a crash, still when paused.)
  if (replayOn && mode !== rbufMode) endInstantReplay()
  if (replayOn) { hitstop = 0; slowmoT = 0; timeScale = replayRate() }
  const dt = realDt * timeScale
  time += dt

  if (replayOn) replayFrame(dt / STEP)
  else {
    acc += dt
    // A party race: as many steps as the party's clock asks for (GO at the same instant everywhere).
    // (A machine more than a second behind — slow frames, a tab that was hidden — catches up faster: up to 150 steps a
    //  frame. At 40 a guest under load fell 30 s behind the party and finished in another world's time.)
    let netCap = 40
    if (netOn && net && party) {
      const simT = race.state === 'grid' ? -race.countdown : race.clock
      const behind = (party.now() - net.goAt) / 1000 - simT
      netCap = behind > 1 ? 150 : 40
      acc = Math.max(0, Math.min(STEP * netCap, behind))
    }
    let steps = 0
    // Each step's own moment in real time: the queued keys up to it apply, steering eases by one step —
    // so a press lands on the same step whatever the frame rate (deterministic runs).
    if (simReal < now - 250 || simReal > now) simReal = now - acc * 1000 / Math.max(timeScale, 1e-3)
    while (acc >= STEP && steps < (netOn ? netCap : 6)) {
      simReal += (STEP * 1000) / Math.max(timeScale, 1e-3)
      input.advance(Math.min(simReal, now))
      input.read(STEP, simReal / 1000)
      stepAt = now - ((acc - STEP) * 1000) / Math.max(timeScale, 1e-3)
      const st0 = PROF ? performance.now() : 0
      simStep(); stepHook?.(); acc -= STEP; steps++
      if (PROF) { profSteps++; profStepMs += performance.now() - st0 }
    }
    if (steps === 0) { input.advance(now); input.read(0, now / 1000) }
    if (steps >= 6 && !netOn) acc = 0
    if (netOn) acc = Math.min(acc, STEP * 0.999)
  }
  const alpha = replayOn ? 1 : acc / STEP
  photoDrawT = race.clock - (1 - alpha) * STEP

  // Your best run's ghost: placed from the recording at this step (between two samples), drawn like a racer.
  let pv: ReturnType<OnlineUI['preview']> = null
  {
    const v = visuals.get(ghostP)!, gp = ghostP
    const on = mode === 'race' && !!ghostPlay && race.state !== 'grid'
    if (on) {
      // At the DRAWN race time, between two samples (sample k was taken at race time 2k steps: the step the light goes green
      // records sample 0 before the clock moves — the code critic; at (2k + 1) it drew your best 57 m back at Mach 10): it moved once a sim step, and
      // at 120 Hz your interpolated craft beside it made it jerk to and fro — 'rubber banding', the user. And on the race
      // clock, not a step count that stopped when you finished: it froze short of the line the moment you crossed, and a
      // photo finish with it behind crawled in slow motion till its 18 s timeout ('1–2 fps for a while', the user).
      const n = ghostPlay!.length / GHOST_N, fd = Math.max(0, photoDrawT / (2 * STEP))
      // Past its last sample (its finish) it runs on along its last heading for 3 s — over the line, out of the way.
      const f = Math.min(n - 1, fd), over = Math.max(0, fd - (n - 1)), i0 = Math.floor(f), i1 = Math.min(n - 1, i0 + 1)
      const G = ghostPlay!, a = i0 * GHOST_N, b2 = i1 * GHOST_N, t = f - i0
      const L = (k: number) => G[a + k] + (G[b2 + k] - G[a + k]) * t
      gp.prev.copy(gp.pos); gp.pos.set(L(0), L(1), L(2))
      if (over > 0 && n > 1) { const z = (n - 1) * GHOST_N, y = (n - 2) * GHOST_N; gp.pos.x += (G[z] - G[y]) * over; gp.pos.y += (G[z + 1] - G[y + 1]) * over; gp.pos.z += (G[z + 2] - G[y + 2]) * over }
      gp.prevHeading = gp.heading; gp.heading = L(3); gp.prevBank = gp.bank; gp.bank = L(4); gp.prevPitch = gp.pitch; gp.pitch = L(5)
      const was = v.craft.root.visible
      // (Near your own ship it fades out — from 14 m in to gone at 4 m — rather than poke its hull through yours.)
      const near = GHOST_OLD ? 1 : THREE.MathUtils.smoothstep(gp.pos.distanceTo(player.pos), 4, 14)
      v.craft.setGhostFade(near)
      v.craft.root.visible = n > 1 && over < 90 && near > 0.02
      // (Appearing: its trail and dust start where it is, not from wherever it was last — the world's origin.)
      if (v.craft.root.visible && !was) { v.lastDust.copy(gp.pos); for (const t of v.trail) t.reset() }
      if (v.craft.root.visible) drawRacer(gp, 1, dt, false)
    } else if (OUI && mode === 'title' && (pv = OUI.preview())) {
      // (Online, on the menu: the preview twin — placed once the title's camera has moved, below: placed here, a frame
      //  behind a camera flying at Mach 4, it sat on top of your craft.)
      // (In the ship and paint of the ghost it shows.)
      ghostLook(pv.ship)
    } else {
      v.craft.root.visible = false; OUI?.previewTag(null)
      // (On the menu, out of sight: dressed as the ghost TIME TRIAL will race — ready before START. A few times a second:
      //  the choice reads the board and the picks.)
      if (OUI && mode === 'title' && now - ghostLookT > 400) { ghostLookT = now; const w = OUI.menuGhostShip(); if (w !== undefined) ghostLook(w) }
    }
  }

  contact.begin()
  for (const r of race.racers) {
    const v = visuals.get(r.p)!
    if (r.ai && mode !== 'race') { v.craft.root.visible = false; continue }
    // Wrecked: a fireball, then hidden until the respawn (visibility always follows the state).
    // Destroyed: a fireball, and what was still on it goes too — the core lies there burning until the respawn.
    // (It used to vanish in the fireball.)
    if (r.p.dead && !v.wasDead && camera.position.distanceTo(r.p.pos) < 3000) {
      fx.explosion(r.p.pos.x, r.p.pos.y + 1, r.p.pos.z, r.p.vel.x * 0.6, 8, r.p.vel.z * 0.6, r.ai ? 1.6 : 0.6)
      // (A friend shot down in the dogfight: as big a fireball as yours.)
      if (mode === 'hunt' && r.net) bigWrecks.add(r.p.pos.x, r.p.pos.y, r.p.pos.z, Math.max(0.45, hugeOf(r.p.vel.length())), r.p.vel.x, r.p.vel.z)
      sound.explosion(camera.position.distanceTo(r.p.pos), 1.5)
      addFire(r.p.pos.x, groundH(r.p.pos.x, r.p.pos.z), r.p.pos.z, 8, 1)
      if (camera.position.distanceTo(r.p.pos) < 1500) for (const m of [PIECE.NOSE, PIECE.WING_L, PIECE.WING_R, PIECE.TIP_L, PIECE.TIP_R, PIECE.ROOT_L, PIECE.ROOT_R, PIECE.TAIL]) pieces.tear(v.craft, m, r.p.vel, 22)
    }
    v.wasDead = r.p.dead
    // (HUNT's craft lost for good is blown apart — its pieces are the wreck: src/hullbreak.ts shatter.)
    v.craft.root.visible = !((r.p.dead || (huntLost && r.p === player)) && mode === 'hunt') && r.buried === undefined
    if (!r.p.dead && v.wasHidden) { v.lastDust.copy(r.p.pos); for (const t of v.trail) t.reset() }
    v.wasHidden = r.p.dead
    drawRacer(r.p, alpha, dt, r.p === player)
  }
  contact.end()
  pilotsStep(realDt); dareStep(); dashStep(realDt); pilotsDraw(dt); styleHud(); eventsStep(dt); chasersStep(); pchipStep()
  // REPAIR as a button too, while it's on offer (the art critic: the key alone).
  { const me = race.racers[0], can = mode === 'race' && race.state === 'racing' && !replayOn && !paused && !!me && !me.finished && (player.crashing || !!me.waitRepair) && repairLock <= 0
    if (can !== repairBtnOn) { repairBtnOn = can; document.body.classList.toggle('canrepair', can) } }
  // (A rival's head: gone within ~400 m — the ship shows — and while it's a wreck.)
  if (heads) {
    heads.points.visible = mode === 'race'
    // (RE-ENTRY low down, by day: the team-colour discs instead — makeDiscs.)
    const dayK = discs ? 1 - THREE.MathUtils.smoothstep(camera.position.y - groundH(camera.position.x, camera.position.z), 6000, 12000) : 0
    if (discs) discs.points.visible = mode === 'race' && dayK > 0
    race.racers.forEach((r, i) => {
      const at = visuals.get(r.p)!.craft.root.position
      const hv = visuals.get(r.p)!.heat ?? 0
      const a = r.ai && !r.p.dead ? THREE.MathUtils.smoothstep(camera.position.distanceTo(at), 250, 900) : 0
      heads.set(i, at, headC.copy(rivalCols.get(r.p) ?? HEAD_WHITE).lerp(HOT_HEAD, THREE.MathUtils.smoothstep(hv, 0.3, 0.8)), a * (1 - 0.75 * dayK))
      discs?.set(i, at, rivalCols.get(r.p) ?? HEAD_WHITE, a * dayK)
    })
    heads.done(); discs?.done()
  }
  if (cfBeacons) { cfBeacons.mat.uniforms.uT.value = time; cfBeacons.pts.visible = mode === 'race' || mode === 'title' }
  if (cfWisps) {
    // (In MONSOON's open world, only in CLOUD FOREST's region, its top by the camera's place in its own frame.)
    const loc = CF_FREE ? cfLocalPt(camera.position.x, camera.position.z) : null
    const cz = CF_FREE ? (loc ? loc[1] : -1e9) : camera.position.z, sm = THREE.MathUtils.smoothstep
    cfWisps.mat.uniforms.uTop.value = CF.ceil + 70 * sm(cz, 54000, 55600) * (1 - sm(cz, 57050, 57650)) - 60 * sm(cz, 57700, 58300) * (1 - sm(cz, 61500, 62500))
    cfWisps.m.visible = (!CF_FREE || !!loc) && camera.position.y > CF.base - 80 && camera.position.y < cfWisps.mat.uniforms.uTop.value
    if (cfStreaks) { cfStreaks.mat.uniforms.uTop.value = cfWisps.mat.uniforms.uTop.value; cfStreaks.m.visible = cfWisps.m.visible }
    if (cfBeacons) { cfBeacons.mat.uniforms.uTop.value = cfWisps.mat.uniforms.uTop.value; cfBeacons.mat.uniforms.uPI.value = race.racers[0]?.idx ?? 0 }
  }
  if (cfGlow) {
    cfGlow.points.visible = mode === 'race'
    race.racers.forEach((r, i) => {
      const at = visuals.get(r.p)!.craft.root.position, d = camera.position.distanceTo(at)
      const hid = 1 - Math.exp(-cfDepthJS(camera.position, at) * cfKJS(camera.position.z, at.z))
      // (12 m toward the eye and 6 m up: inside the hull, depth-tested, the hull hid its core; just over a crest, the crest
      //  hid it — the code critic.)
      _glowP.copy(at).addScaledVector(_glowD.subVectors(camera.position, at).normalize(), 12); _glowP.y += 6
      cfGlow.set(i, _glowP, rivalCols.get(r.p) ?? HEAD_WHITE, r.ai && !r.p.dead ? hid * THREE.MathUtils.smoothstep(d, 60, 200) * (1 - THREE.MathUtils.smoothstep(d, 2500, 4000)) : 0)
    })
    cfGlow.done()
  }
  if (mode === 'hunt') {
    darts.draw(alpha, camera.position); rounds.draw(camera.position); missiles.draw(); remoteMsl.draw()
    // Missile smoke: a puff per missile per frame.
    for (const m of [...missiles.items, ...remoteMsl.items]) {
      if (!m.on) continue
      const e = resetE()
      e.x = m.pos.x; e.y = m.pos.y; e.z = m.pos.z; e.life = 0.9; e.size0 = 1.2; e.size1 = 5; e.r = 0.9; e.g = 0.88; e.b = 0.85; e.a = 0.45
      fx.smoke.emit(e)
    }
  }
  let ns = 0
  if (mode === 'race') for (const r of race.racers) {
    if (!r.ai && !r.net) continue
    const c = visuals.get(r.p)!.craft
    if (!c.root.visible) continue
    const p = c.root.position
    const g = groundH(p.x, p.z)
    const h = Math.max(0, p.y - g)
    // Cast along the sun; wider and fainter the higher it flies.
    const k = 1 + h * 0.04
    shadowS.set(6.4 * k, 1, 10.5 * k)
    shadowQ.setFromAxisAngle(Y_AXIS, visuals.get(r.p)!.heading)
    shadowM.compose(tmp.set(p.x - (SUN_DIR[0] / SHADOW_Y) * h, g + 0.3, p.z - (SUN_DIR[2] / SHADOW_Y) * h), shadowQ, shadowS)
    if (h < 120) {
      const lk = BIOME === 'lava' ? 1 - THREE.MathUtils.smoothstep(riverDepth(tmp.x, tmp.z), 0.3, 0.72) : 1
      shadowMesh.instanceColor!.setX(ns, lk)
      shadowMesh.setMatrixAt(ns++, shadowM)
    }
  }
  shadowMesh.count = ns
  shadowMesh.instanceMatrix.needsUpdate = true
  shadowMesh.instanceColor!.needsUpdate = true
  // The rivals' thruster light on the ground: behind the nozzles, stronger with the throttle and the burner, gone by ~25 m up
  // and within sight only.
  let ne = 0
  if (mode === 'race' && !race.isAir && !IN_SYSTEM) for (const r of race.racers) {
    if (!r.ai && !r.net) continue
    const v = visuals.get(r.p)!, c = v.craft
    if (!c.root.visible || r.p.dead || r.p.crashing) continue
    const p = c.root.position
    const g = groundH(p.x, p.z), h = Math.max(0, p.y - g)
    const k = (1 - THREE.MathUtils.smoothstep(h, 4, 25)) * (1 - THREE.MathUtils.smoothstep(camera.position.distanceToSquared(p), 600 * 600, 900 * 900)) * (0.3 + 0.35 * r.p.throttle + 0.8 * (flameS.get(r.p) ?? r.p.boost))
    if (k < 0.01) continue
    _egD.set(Math.sin(v.heading), 0, Math.cos(v.heading))
    shadowS.set(5.5, 1, 16)
    shadowQ.setFromAxisAngle(Y_AXIS, v.heading)
    shadowM.compose(tmp.set(p.x - _egD.x * 9, g + 0.35, p.z - _egD.z * 9), shadowQ, shadowS)
    engGlow.setMatrixAt(ne, shadowM)
    c.flameLight(_egC)
    const rc = rivalCols.get(r.p)
    if (rc) { const mx = Math.max(rc.r, rc.g, rc.b, 1e-3); _egC.lerp(_egC2.setRGB(rc.r / mx, rc.g / mx, rc.b / mx), 0.3) }
    engGlow.setColorAt(ne++, _egC.multiplyScalar(0.3 * k))
  }
  engGlow.count = ne
  engGlow.visible = ne > 0
  engGlow.instanceMatrix.needsUpdate = true
  if (engGlow.instanceColor) engGlow.instanceColor.needsUpdate = true
  pm('sim')
  renderPos.copy(myCraft.root.position)
  const heading = visuals.get(player)!.heading
  coneA = Math.max(0, coneA - realDt * 2.2)
  const nearMach1 = Math.max(0, 1 - Math.abs(player.mach - 1) / 0.06) * 0.4
  // (No shock cone where there is no air.)
  myCraft.setCone(mode === 'title' || photo.on || (mode === 'race' && spectate && race.racers[0].finished) ? 0 : Math.max(coneA, nearMach1) * (1 - space.vac), time)

  if (titleName && mode !== 'title' && titleName.mesh.visible) { titleName.mesh.visible = false; liftCraft(myCraft.root, false) }
  if (mode === 'title') {
    // (The pad drives the menu only when nothing is over it: settings, WHAT'S NEW.)
    if (tmenu) { if (tPauseEl.classList.contains('hide') && tNewsEl.classList.contains('hide')) tmenu.poll() }
    else if (!$('#title').classList.contains('hunt') && !$('#title').classList.contains('free')) animTrackPreview(now)
    // A fixed orbit round the ship as it flies (drag turns it — and ← → ↑ ↓ in the older skins): locked to the ship,
    // so the desert streams past at Mach 4.
    void attractYaw
    orbitYaw += orbitKey * realDt * 1.6
    // (Online, the board open: the camera turns off the sun — its frame looked into it, washed out white, and the ghost in
    //  it was lost under its label. Eased round, never more than ~80° from the sun behind the camera.)
    if (OUI && tmenu?.boardOpen && SUN_DIR[1] > -0.05) {
      const da = Math.atan2(Math.sin(heading + Math.PI + orbitYaw - Math.atan2(SUN_DIR[0], SUN_DIR[2])), Math.cos(heading + Math.PI + orbitYaw - Math.atan2(SUN_DIR[0], SUN_DIR[2])))
      if (Math.abs(da) > 1.4) orbitYaw -= Math.sign(da) * Math.min(Math.abs(da) - 1.35, realDt * 1.8)
    }
    orbitPitch = THREE.MathUtils.clamp(orbitPitch + orbitKeyP * realDt * 0.8, 0.02, 0.9)
    const r = 17
    const a = heading + Math.PI + orbitYaw
    camera.position.set(renderPos.x + Math.sin(a) * Math.cos(orbitPitch) * r, renderPos.y + 1.4 + Math.sin(orbitPitch) * r, renderPos.z + Math.cos(a) * Math.cos(orbitPitch) * r)
    camera.position.y = Math.max(camera.position.y, groundH(camera.position.x, camera.position.z) + 1.5)
    tmp.set(-Math.cos(a), 0, Math.sin(a))
    // (Centred between the menu on the left and the course map on the right.)
    camera.lookAt(renderPos.x - tmp.x * 0.4, renderPos.y + 1.6, renderPos.z - tmp.z * 0.4)
    camera.fov = 42
    camera.updateProjectionMatrix()
    if (pv && OUI) {
      // Online: the ghost you'd race, a see-through twin of your craft — in the opened board's frame (through the hole in
      // its shade), or ahead of you on the left while GHOST has the focus. Placed by the screen: on the ground under a point
      // of the frame (or of the view's left), as far off as fits the frame, flying as you do.
      const v = visuals.get(ghostP)!, gp = ghostP, W = innerWidth, H = innerHeight, r = pv.rect
      camera.updateMatrixWorld()
      // (On the menu further left and a little further off: at 17 % across it flew half behind the world's name — the twin and
      //  its tag under the R of RED MESA. Lower wasn't a way out: further off on the ground is higher on the screen.)
      const sx = r ? r[0] + r[2] * 0.5 : W * 0.115, sy = r ? r[1] + r[3] * 0.66 : H * 0.58
      const cd = camera.position.distanceTo(renderPos), lift = renderPos.y - groundH(renderPos.x, renderPos.z)
      const place = (k: number, out: THREE.Vector3): THREE.Vector3 => {
        const [ox, ds] = PV_SPOTS[k]
        _pvDir.set(((sx + ox * (r ? r[2] : W * 0.25)) / W) * 2 - 1, -(sy / H) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize()
        let d = _pvDir.y < -1e-3 ? (renderPos.y - camera.position.y) / _pvDir.y : cd * 2
        d = THREE.MathUtils.clamp(d, cd * (r ? 1.6 : 2.5), cd * (r ? 2.6 : 3.4))
        // (In the frame, never bigger than fits it: a runner's ship — an ARROW side-on is ~11 m — filled a frame the card's
        //  WHERE YOU LOSE TIME had made shorter, its tag on the caption.)
        if (r) d = Math.max(d, (11 * H) / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / (0.62 * Math.min(r[2], 1.7 * r[3])))
        out.copy(camera.position).addScaledVector(_pvDir, d * ds)
        out.y = Math.max(out.y, groundH(out.x, out.z) + lift)
        return out
      }
      // (A rock between the camera and the ghost — RED MESA's hoodoos — hid it: the first clear place of a few in the frame,
      //  kept while it stays clear, looked at a few times a second.)
      if (++pvLook % 8 === 0 || pvLook === 1) {
        if (pvBlocked(place(pvSpot, _pvTry))) for (let k = 0; k < PV_SPOTS.length; k++) if (k !== pvSpot && !pvBlocked(place(k, _pvTry))) { pvSpot = k; break }
      }
      place(pvSpot, gp.pos)
      v.craft.setGhostFade(1)
      // (Turned to show a flank — at least ~32° off the line you see it along, the least turn from your heading that gives
      //  it: from straight behind, a LANCE was its grey engine pods and their plumes' rings, none of its red hull.)
      {
        const sh = Math.atan2(gp.pos.x - camera.position.x, gp.pos.z - camera.position.z), MIN = 0.56
        const rel = Math.atan2(Math.sin(heading - sh), Math.cos(heading - sh))
        const want = Math.abs(rel) >= MIN ? 0 : (rel >= 0 ? MIN : -MIN) - rel
        pvTurn += (want - pvTurn) * Math.min(1, realDt * 4)
      }
      gp.prev.copy(gp.pos); gp.heading = gp.prevHeading = heading + pvTurn; gp.bank = gp.prevBank = -0.35 * pvTurn; gp.pitch = gp.prevPitch = 0
      if (!v.craft.root.visible) v.lastDust.copy(gp.pos)
      v.craft.root.visible = true
      for (const t of v.trail) t.reset()
      drawRacer(gp, 1, realDt, false)
      project(proj.set(gp.pos.x, gp.pos.y + 2.6, gp.pos.z))
      OUI.previewTag(proj.z < 1 ? [(proj.x * 0.5 + 0.5) * W, (-proj.y * 0.5 + 0.5) * H] : null, pv.label)
    }
    if (titleName) {
      const mat = titleName.mesh.material as THREE.MeshBasicMaterial
      titleName.mesh.visible = true; liftCraft(myCraft.root, true)
      // (Its light set against the frame's exposure so the ACES curve lands it near white — 1.0 read grey — but kept under
      //  the bloom's threshold (2.4): above it the letters bloomed into a white fog over half the frame.)
      mat.color.setScalar(Math.min(2.1, Number(params.get('tlum') ?? 1.5) / Math.max(0.05, post.final.uniforms.uExposure.value)))
      if (params.has('tname')) {
        const tn = params.get('tname')!.split(',').map(Number)
        titleName.x = tn[0] || 0; titleName.y = tn[1] || 0; titleName.width = tn[2] || 0.86
        titleName.set(worldName(), params.get('tcol') ? `#${params.get('tcol')}` : '#fff5ea', (tn[3] === 2 ? 2 : 1))
        titleName.place(camera)
      } else {
        // The sharp menu's: one line, a fixed cap height (120 / 900 of the frame), no wider than 60% of it, placed so the
        // hull crosses the letters' feet and the plume runs under the baseline (NAME_BASE, NAME_DX).
        titleName.setCap(TITLE_NAME)
        const back = tmenu?.dim || !tPauseEl.classList.contains('hide') || !tNewsEl.classList.contains('hide') || !!partyUI?.drawerOpen
        // (0.12: its light is ~1.9× the frame's white — at 0.25, over the desert, the letters behind the settings and the
        //  lists still read near-white, not stepped back.)
        nameFade += ((tmenu?.boardOpen ? 0 : back ? 0.12 : 1) - nameFade) * Math.min(1, realDt * 9)
        mat.opacity = nameFade
        const cx = (NAME_NX ?? NAME_DX[TITLE_WORLD] ?? 0) / 900, base = (NAME_NB ?? NAME_BASE[shipPick] ?? 458) / 900
        tmenu?.setNameBox(titleName.placeCap(camera, cx, base, 120 / 900, 0.6, innerWidth, innerHeight))
      }
    }
  } else if (replayOn) {
    // (The replay's own cameras only (rcam, below): the race camera ran under it every frame — it framed your ship with its
    //  speed lens and shake, and the replay's eased ~10% of the way from there.)
  } else if (mode === 'race' && spectate && race.racers[0].finished && !race.isAir && !course.def.chase && !race.aval) {
    // (Not on a chase: LAST TRAIN and AVALANCHE run on at full speed past the line, and the fixed shots lost the craft or
    //  sat inside the snow — the chase camera stays on.)
    // (A party: a friend still racing is who the shots follow — you watch them come home.)
    const w = watchTarget(), wv = w ? visuals.get(w.p) : undefined
    // (Watching from outside the race: the chase camera on them — the finish shots' low trackside angles could leave
    //  the craft out of frame behind a slope, and a watcher has nothing else to look at: the UI critic, round 3.)
    if (w && wv && !(watchCine ?? !netWatching)) {
      if (watchCamFor !== w) { watchCamFor = w; cam.snap(wv.heading) }
      cam.update(realDt, time, w.p, wv.craft.root.position, wv.heading, world, fovMax)
    } else if (w && wv) { watchCamFor = null; cam.cinematic(realDt, time, w.p, wv.craft.root.position, wv.heading, world) }
    else cam.cinematic(realDt, time, player, renderPos, heading, world)
  } else if (mode === 'hunt' && huntWreck && (huntLost || player.dead)) {
    // HUNT, a craft lost: the crash camera on its core, going down.
    cam.holdCrash = true
    cam.update(realDt, time, player, huntWreck.position, heading, world, fovMax)
  } else if (((mode === 'hunt' || (mode === 'free' && freeAir && freeWreckT <= 0)) && !player.dead && !player.crashing) || (mode === 'race' && race.isAir)) {
    // (An ORBIT race: always the flight camera — a wreck carries on along its path, and the camera with it.)
    // (A FREE ROAM wreck stays on the crash camera until it respawns: once it stopped tumbling, the flight camera
    // took it back still rolled as the craft was — after an inverted dive, the wreck at rest upside down.)
    flightQ.slerpQuaternions(flight.prevQuat, flight.quat, alpha)
    flightPunch *= Math.exp(-realDt * 4)
    // Turbulence shakes the view a little (more with ice on); "reduce shake" in settings cuts it.
    fcam.shake = flight.turb * (0.6 + 0.4 * flight.ice) * (CFG.camera.reduceShake ? 0.3 : 1)
    // The burner pulls the view back; navigating to far targets (ORBIT, up in space) lifts it over the craft.
    fcam.kick = flight.burning ? 1 : 0
    fcam.lift = system ? 1 : mode === 'free' ? THREE.MathUtils.smoothstep(flight.agl, 20000, 80000) : 0
    // An ORBIT race: the view widens with orbital speed, and the air's heat buffets it.
    fcam.orbit = mode === 'race' && race.isAir
    // (RE-ENTRY: by how steep the fall is — ~10° under it, up to 20° — so through the 45–50° deorbit and dive the planet's
    //  limb comes into the top of the frame; a fixed 9° still stared down into the blur.)
    fcam.bias = fcam.orbit && flight.airModel ? THREE.MathUtils.clamp(-Math.asin(THREE.MathUtils.clamp(flight.vel.y / Math.max(1, flight.speed), -1, 1)) - 0.17, 0, 0.35) * THREE.MathUtils.smoothstep(flight.agl, 15000, 25000) : 0
    // (Climbing out of a world the lens narrows from 60 to 300 km up, so the system's handover — 1,500 km up either
    //  way — finds the same lens, and falling into a world it opens again as the air begins.)
    fcam.space = system ? 1 : mode === 'free' ? THREE.MathUtils.smoothstep(flight.agl, 60000, 300000) : 0
    fcam.warp = system && flight.cruise > 0 ? cruiseRamp : 0
    // (The jump: the lens opens with it, and the spool shakes the view as it builds.)
    // (The last 0.3 s of the spool the lens draws in a little — an inhale — then the jump throws it wide.)
    fcam.jump = system ? jumpK + (jumpState === 'spool' ? -0.3 * THREE.MathUtils.smoothstep(jumpT, JUMP_SPOOL - 0.35, JUMP_SPOOL) : 0) : 0
    if (system && jumpState === 'spool') fcam.shake = Math.max(fcam.shake, 0.35 * (jumpT / JUMP_SPOOL) ** 2)
    if (system && jumpState === 'jump') fcam.shake = Math.max(fcam.shake, 0.22)
    if (fcam.orbit) fcam.shake = Math.max(fcam.shake, Math.min(1, flight.heat * 1.2 + flight.rho * 2 + flight.wake * 0.3))
    if (beltBump > 0) fcam.shake = Math.max(fcam.shake, beltBump)
    airShake *= Math.exp(-realDt * 2.5)
    if (airShake > 0.01) fcam.shake = Math.max(fcam.shake, airShake)
    fcam.update(realDt, renderPos, flightQ, flight.vel, flight.mach, fovMax, flightPunch, flight.omega)
    // RE-ENTRY at rest: the camera eases out into a slow orbit round your craft on the runway — the results' backdrop. (It
    // stayed low behind the craft, the field a row of dots ~1 km on — the art critic; framed wide from 200 m, the craft was
    // a speck.)
    // (Only behind the results: after Esc the orbit held on, your craft a speck far off — the finish audit.)
    if (mode === 'race' && flight.airModel && race.racers[0].finished && overlay) {
      restT = flight.speed < 300 ? restT + realDt : 0
      const k = THREE.MathUtils.smoothstep(restT, 0.3, 3.5)
      if (k > 0) {
        // (A slow swing behind your craft, ±46° about straight behind, ~44 m out and 13 m up — over the neighbours parked 32 m
        //  either side, never through them (a full orbit brought one into the foreground: the art critic; at 32 m out one
        //  came 9 m from the lens: the code critic) — aimed ~24 m to its right so it sits in the left third, clear of the
        //  results card docked right.)
        const [tx, tz] = course.tangent(race.racers[0].idx), ang = Math.atan2(-tx, -tz) + 0.8 * Math.sin(restT * 0.12)
        const sx = Math.sin(ang), cz = Math.cos(ang)
        _restP.set(renderPos.x + sx * 44, renderPos.y + 13, renderPos.z + cz * 44)
        // (The view's right, looking in from the orbit (−sin, −cos): (cos, 0, −sin).)
        _restL.set(renderPos.x + cz * 24, renderPos.y + 1.5, renderPos.z - sx * 24)
        camera.position.lerp(_restP, k)
        // (Into its own quaternion first: slerpQuaternions(a, b) copies a into itself before reading b, and b was the
        //  camera's own quaternion — the slerp went from the chase view to the chase view, the lookAt was thrown away,
        //  and the orbit slid your craft off the frame — the art critic, round 3.)
        _restQ.copy(camera.quaternion); camera.up.set(0, 1, 0); camera.lookAt(_restL); _restQ2.copy(camera.quaternion)
        camera.quaternion.slerpQuaternions(_restQ, _restQ2, k)
      }
    } else restT = 0
    if (hitT > 0) { hitT -= realDt; if (hitT <= 0) $('#hitmark').style.opacity = '0' }
    if (dmgT > 0) { dmgT -= realDt; if (dmgT <= 0) $('#dmgarc').style.opacity = '0' }
    // Hit marker sits on the nose.
    project(proj.copy(flight.pos).addScaledVector(flight.fwd, 800))
    // (A kill's bigger X: the scale its class gave, now that the transform is written here.)
    const hm = $('#hitmark'); moveTo(hm, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight, hm.classList.contains('kill') ? ' scale(1.4)' : '')
    // (RE-ENTRY: the Mach readout dimmed while your craft sits on it — nosed down through the burn the chase view puts the
    //  craft at the bottom of the frame, the digits over its engines — the art critic, round 3.)
    if (course.def.air?.model) {
      project(proj.copy(renderPos))
      const sx = (proj.x * 0.5 + 0.5) * innerWidth, sy = (-proj.y * 0.5 + 0.5) * innerHeight
      const on = proj.z < 1 && Math.abs(sx - innerWidth / 2) < 170 && sy > innerHeight * 0.985 - 74 - 150
      if (machDim !== on) { machDim = on; $('#mach').classList.toggle('under', on) }
    }
  } else {
    cam.holdCrash = (mode === 'race' && !!race.racers[0].waitRepair) || (mode === 'free' && freeWreckT > 0)
    // (LOST CITY's court, 44.5–49.5 km: the speed FOV's top at 75° — ~90° with the camera's Mach and boost terms — eased:
    //  at Mach 10's 110–115° the twin pyramids were ~40 px until the last 1.5 km: the art critic, round 2.)
    if (LOSTC) { const inC = player.pos.z > 44500 && player.pos.z < 49500 ? 1 : 0; lcFovK += (inC - lcFovK) * (1 - Math.exp(-realDt / 0.25)) }
    cam.update(realDt, time, player, renderPos, heading, world, LOSTC ? THREE.MathUtils.lerp(fovMax, Math.min(fovMax, 75), lcFovK) : fovMax)
  }

  // Ground ↔ air in FREE ROAM: the camera eases from where it was (relative to the craft) to the new rig.
  if (camBlend > 0) {
    camBlend = Math.max(0, camBlend - realDt / 0.7)
    const k = camBlend * camBlend * (3 - 2 * camBlend)
    tmp.addVectors(renderPos, camFromOff)
    camera.position.lerp(tmp, k)
    camera.quaternion.slerp(camFromQ, k)
  }
  // AVALANCHE's grid: the shot of the snow breaking away and pouring down, then the swing round behind you.
  avIntro = mode === 'race' && !!race.aval && race.state === 'grid' && race.countdown > 3 && !IN_SYSTEM
  if (avIntro) avalIntroCam()
  if (mode === 'race' && course.def.chase && race.racers[0].buried !== undefined && !caughtSeen && caughtT < 3.4) chaseDeathCam()
  if ((mode === 'race' || mode === 'free' || mode === 'hunt') && !photo.on && !replayOn) bigWreckCam.apply(realDt, renderPos); else bigWreckCam.stop()
  { const on = bigWreckCam.k > 0.5; if (on !== bigCamHud) { bigCamHud = on; document.body.classList.toggle('bigwreck', on) } }
  // (The REPLAY buttons — beside pause, on the results — only where a replay can be shown.)
  { const c = !replayOn && replayCan(); if (c !== canRep) { canRep = c; document.body.classList.toggle('canreplay', c); ($('#b-replay') as HTMLElement).hidden = !c } }
  if (replayOn) {
    const sp = rbufPs[rp.sub] ?? player
    // (Where it will be ~160 m on (the flyby stands there): 0.4 s on was 700 m at Mach 5 — the ship a dot most of the shot.)
    let ak = 6
    for (; ak < 150 && rp.s + ak < rp.end; ak += 2) if (rbuf.pos(rp.sub, rp.s + ak, tmp3).distanceToSquared(sp.pos) > 260 * 260) break
    rbuf.pos(rp.sub, Math.min(rp.end, rp.s + ak), tmp3)
    // HUNT: the nearest drone in range, kept in the shot.
    rcam.focus = null
    combat.minSizeFrom = rbufMode === 'hunt' ? camera.position : null
    if (rbufMode === 'hunt') { let best = 1500 * 1500; for (const d of combat.drones) if (d.alive) { const q = d.pos.distanceToSquared(sp.pos); if (q < best) { best = q; rcam.focus = d.pos } } }
    // (Its clock held while paused: its shots cut, and the crash's wide shot came, on a paused replay.)
    rcam.update(rp.hold ? 0 : realDt, camera, sp.pos, sp.vel, tmp3, groundH, losClear)
    if (rp.s >= rp.end) { rp.endT += realDt; if (rp.endT > 1) endInstantReplay() }
  }
  if (photo.on && photo.tReal >= 0.35) photoCam()
  if (capCamFn) { capCamFn(camera, realDt, renderPos, flightQ); camera.updateMatrixWorld() }
  shock.group.visible = !photo.on
  // (LAST TRAIN: its horn as it pulls out, in the intro's first shot.)
  // (By the intro's own clock: a restart's shorter grid starts the train later on, past any window on its.)
  if (avIntro && course.def.chase && !chaseHorned && race.gridLen - race.countdown > 0.4) { chaseHorned = true; sound.horn(0.7) }
  if (race.state !== 'grid') chaseHorned = false
  document.body.classList.toggle('avintro', avIntro && race.countdown > 3 + AVAL_SETTLE * 0.4)

  const me = race.racers[0]
  // (The photo finish: no gate curtain — it swept across its shots.)
  course.curtainK = photo.on ? 0 : avIntro ? 1 - THREE.MathUtils.smoothstep(race.countdown, 3, 3 + AVAL_SETTLE) : 1
  // (The pylons near you only — the camera is never far from your ship on a course.)
  course.cullTo(me.idx)
  // (CLOUD FOREST's snags too — on the menu and racing; in FREE ROAM, off the line, all of them.)
  cfSnagSet?.cullTo(mode === 'race' || mode === 'title' ? me.idx : -1)
  course.update(mode === 'race' ? me.next : -1, time, false, camera.position)
  if (cfPillar) {
    const c = mode === 'race' && race.state !== 'done' && !me.finished ? course.cps[me.next] : undefined
    cfPillar.m.visible = !!c && !photo.on
    if (c) {
      const d = Math.hypot(c.x - camera.position.x, c.z - camera.position.z)
      // (40 m wide, 900 m tall; a faint 0.16 far off, gone inside 350 m.)
      cfPillar.mat.uniforms.uA.value = 0.16 * THREE.MathUtils.smoothstep(d, 350, 900)
      cfPillar.m.position.set(c.x, groundH(c.x, c.z) + 450, c.z)
      cfPillar.m.scale.set(20, 450, 1)
      cfPillar.m.rotation.set(0, Math.atan2(camera.position.x - c.x, camera.position.z - c.z), 0)
    }
  }
  // An ORBIT race: its rings, corridor and dust (src/airtrack.ts).
  // (RE-ENTRY: the dust tinted by the heat, not the air's drag — held at 3 under 72 km, it was burn-orange over the desert.)
  if (airTrack && mode === 'race') airTrack.update(Math.max(0, race.racers[0].next), time, flight.vel, flight.airModel ? flight.airModel.heat(flight.pos.y) * 0.17 : flight.rho, realDt, camera.position)
  // (Its eye: your camera's place on the line and your speed, for the dive's pieces; px per metre a metre off, for the far
  //  bodies' fade.)
  if (burners) { burnEye.i = race.racers[0].idx; burnEye.v = flight.speed; burnEye.pos.copy(camera.position); burnEye.pxK = innerHeight / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) }
  burners?.update(mode === 'race' ? race.clock : null, time, burners ? burnEye : undefined)
  // (The dive's pieces: dark smoke laid along the way each came this frame — spaced by distance, ~0.9 of its size apart, so
  //  a trail is one plume; drifting a little with it, billowing. Puffs by time stamped evenly spaced dark beads — the art
  //  critic, round 3b. Only the ones within ~6 km of you: the smoke pool is shared.)
  if (burners && burners.smokeAt.length && mode === 'race') {
    burners.setSun(SPACE_U.uSpSun.value)
    const S = burners.smokeAt
    for (let q = 0; q < S.length; q += 10) {
      const x = S[q], y = S[q + 1], z = S[q + 2], lx = S[q + 3], ly = S[q + 4], lz = S[q + 5], r = S[q + 6]
      // (Only ahead of you or within ~1.5 km: a piece is live 9 s and passed in ~2.4.)
      const ddx = x - camera.position.x, ddy = y - camera.position.y, ddz = z - camera.position.z, d2 = ddx * ddx + ddy * ddy + ddz * ddz
      if (d2 > 6000 * 6000 || (d2 > 1500 * 1500 && ddx * flight.vel.x + ddy * flight.vel.y + ddz * flight.vel.z < 0)) continue
      const seg = Math.hypot(x - lx, y - ly, z - lz), n = Math.min(6, Math.ceil(seg / (0.9 * r)))
      for (let k = 0; k < n; k++) {
        const u = (k + Math.random()) / n, e = resetE()
        e.x = lx + (x - lx) * u + (Math.random() - 0.5) * 0.5 * r; e.y = ly + (y - ly) * u + (Math.random() - 0.5) * 0.5 * r; e.z = lz + (z - lz) * u + (Math.random() - 0.5) * 0.5 * r
        e.vx = 0.12 * S[q + 7] + (Math.random() - 0.5) * 12; e.vy = 0.12 * S[q + 8] + (Math.random() - 0.5) * 12; e.vz = 0.12 * S[q + 9] + (Math.random() - 0.5) * 12
        e.drag = 0.6
        e.life = 2.4 + Math.random() * 0.8; e.size0 = r * (1.1 + 0.7 * Math.random()); e.size1 = r * 4
        e.r = 0.16; e.g = 0.13; e.b = 0.11; e.a = 0.8
        fx.smoke.emit(e)
      }
    }
  }

  airfield?.update(time, camera.position)
  hulk?.update(mode === 'race' ? race.clock : time, camera.position)
  // AVALANCHE: its cloud where its front is; how far behind you (the HUD's bar), the veil and the shaking as it
  // closes, and the whiteout when it takes you.
  // (LAST TRAIN: the same bar, veil and shaking for its train — no cloud, no mirror.)
  setRaceTrain()
  // THUNDERHEAD: the lightning, on the race clock (the count included) — the same flashes in a replay; on the title
  // screen and in the menus, on the page's own time.
  if (storm) {
    const i = Math.max(0, Math.min(course.n - 1, me.idx)), [tx, tz] = course.tangent(i)
    stormSee.clock = mode === 'race' ? race.clock - Math.max(0, race.countdown) : time
    stormSee.px = player.pos.x; stormSee.pz = player.pos.z; stormSee.tx = tx; stormSee.tz = tz
    storm.calm = settings.calm
    storm.update(stormSee)
  }
  // EJECTA: the bombs in flight (a trail of fire and smoke behind each), the rings, the debris; the craters' scorch and
  // glow (terrain.ts uCrat); the column over the summit.
  if (eruptView && race.bombT) {
    eruptView.update(race.bombT, race.clock, time, settings.calm)
    MOUND_U.uEjT.value = race.clock
    // The craters' scorch and glow: the nearest 32 to the camera within 8 km, nearest first (the ground loops over them
    // per pixel: every crater of the race on every pixel was ~1 ms by lap 2).
    const U = MOUND_U.uCrat.value, cx = camera.position.x, cz = camera.position.z
    ejPick.length = 0
    for (let k = 0; k < race.bombT.length; k++) {
      const t0 = race.bombT[k]
      if (t0 < 0 || race.clock < t0 + FLIGHT_S) continue
      const B = race.bombs[k], d2 = (B.x - cx) * (B.x - cx) + (B.z - cz) * (B.z - cz)
      if (d2 < 8000 * 8000) { ejD2[k] = d2; ejPick.push(k) }
    }
    ejPick.sort((a, b) => ejD2[a] - ejD2[b])
    let n = 0
    for (const k of ejPick) { if (n >= U.length) break; const B = race.bombs[k]; U[n++].set(B.x, B.z, 55, race.bombT[k] + FLIGHT_S) }
    MOUND_U.uCratN.value = n
    for (; n < U.length; n++) U[n].set(0, 0, 0, 0)
    const ek = THREE.MathUtils.smoothstep(race.clock, 2, 9)
    eruptCol?.update(time, ek)
    eruptUmb?.update(time, race.clock, ek)
    // (The sky darkening toward a red-brown ash dusk as the race goes: the light, not the exposure — an 18% dip dimmed
    //  the lava and the fire with everything else, and could not be seen.)
    // (Deeper over lap 2's second half: 0.42 by 30 s, 0.6 by 42 — round 2.)
    MOUND_U.uEjDark.value = 0.42 * THREE.MathUtils.smoothstep(race.clock, 4, 30) + 0.18 * THREE.MathUtils.smoothstep(race.clock, 30, 42)
    // Lava fountains at the vent: molten rock thrown a kilometre up, glowing (only while you can see it: ~40 km) — by
    // time, not by frame (at 144 Hz there were twice as many, and they filled the glow pool).
    if (ek > 0.2 && camera.position.distanceToSquared(EJ_VENT) < 40000 * 40000) {
      // (100 a second, not 180: with the bombs' trails and the fires they filled the glow pool from ~8 s — round 2.)
      ejFount += realDt * 100 * fx.glow.density
      for (; ejFount >= 1; ejFount--) {
        const e = resetE(), a = Math.random() * 6.283, sp = 60 + Math.random() * 160
        e.x = EJ_VENT.x + (Math.random() - 0.5) * 300; e.y = EJ_VENT.y; e.z = EJ_VENT.z + (Math.random() - 0.5) * 300
        e.vx = Math.cos(a) * sp; e.vy = (300 + Math.random() * 500) * ek; e.vz = Math.sin(a) * sp
        e.life = 2 + Math.random() * 1.5; e.size0 = 140 + Math.random() * 120; e.size1 = 50
        e.r = 5; e.g = 1.7; e.b = 0.4; e.a = 1; e.drag = 0.2; e.grav = 240
        fx.glow.emit(e)
      }
    }
    for (let k = 0; k < race.bombs.length; k++) {
      const t0 = race.bombT[k]
      if (t0 < 0 || race.clock >= t0 + FLIGHT_S) continue
      const P1 = eruptView.ballAt(k, t0, race.clock, ejA)
      const dist = P1.distanceTo(camera.position)
      // (Its head is eruption.ts's own sprite now: from the glow pool, full, half of them were refused.)
      // The trail: laid along the arc flown since it was last laid, by the race clock — so the same per metre at any frame
      // rate, nothing in a hitstop (per frame, at 144 Hz it doubled and filled the pools; in slow motion it heaped up).
      // (A later clock than now: a new race, a restore — laid again from the throw.)
      const last = ejTrail[k] ?? -1, ts = Math.max(t0, last <= race.clock ? last : -1)
      if (race.clock <= ts) continue
      ejTrail[k] = race.clock
      const P0 = eruptView.ballAt(k, t0, ts, ejB)
      const L = P0.distanceTo(P1), wide = Math.max(1, dist * 0.0006)
      // (Dashes along the arc, closer laid, white-yellow cooling to deep red: one round sprite per 45 m read as a string of
      //  beads — the art critic, round 2.)
      const nG = Math.min(24, Math.ceil((L / 18) * fx.glow.density)), nS = Math.min(5, Math.ceil((L / 140) * fx.smoke.density))
      const dl = 1 / Math.max(1, L)
      for (let q = 0; q < nG; q++) {
        const f = (q + Math.random()) / nG, e = resetE()
        e.x = P0.x + (P1.x - P0.x) * f; e.y = P0.y + (P1.y - P0.y) * f; e.z = P0.z + (P1.z - P0.z) * f
        e.vx = (P1.x - P0.x) * dl * 50; e.vy = (P1.y - P0.y) * dl * 50; e.vz = (P1.z - P0.z) * dl * 50; e.streak = 1
        e.life = 0.6; e.size0 = 45 * wide; e.size1 = 20 * wide
        e.r = 5; e.g = 3.2; e.b = 1.2; e.a = 1; e.r1 = 0.8; e.g1 = 0.25; e.b1 = 0.15
        fx.glow.emit(e)
      }
      // A pale ash trail that lingers and spreads, uneven, faded near the camera: the arcs stay painted on the sky for a few
      // seconds. (Dark on the dusk it could not be seen far off; near, its even sprites made straight-edged planks.)
      for (let q = 0; q < nS; q++) {
        const f = (q + Math.random()) / nS, e = resetE()
        const s0 = 80 + Math.random() * 120, j = (Math.random() - 0.5) * 0.6 * s0
        e.x = P0.x + (P1.x - P0.x) * f + j; e.y = P0.y + (P1.y - P0.y) * f + (Math.random() - 0.5) * 0.6 * s0; e.z = P0.z + (P1.z - P0.z) * f - j
        const dc = Math.hypot(e.x - camera.position.x, e.y - camera.position.y, e.z - camera.position.z)
        e.life = 4 + Math.random(); e.size0 = s0; e.size1 = 260 + Math.random() * 260
        e.r = 0.32; e.g = 0.28; e.b = 0.25; e.a = 0.35 * THREE.MathUtils.smoothstep(dc, 150, 500); e.drag = 0.5
        if (e.a > 0.01) fx.smoke.emit(e)
      }
    }
  }
  if (STORM) {
    const st = race.stormT
    stormView?.update(st ?? STORM_NONE, mode === 'race' ? race.clock : 0, camera, time)
    // Down: it burns where it lies — its crown and its trunk — and you feel it land if you're near.
    if (st) for (let k = 0; k < st.length; k++) {
      const down = st[k] >= 0 && race.clock - st[k] >= STORM_FALL
      if (down && !stormLanded[k]) {
        const T = race.stormTrees[k], cx = T.x + T.dx * (T.h * 0.8 + T.r * 0.3), cz = T.z + T.dz * (T.h * 0.8 + T.r * 0.3)
        addFire(cx, groundH(cx, cz) + 14, cz, 600, 1.6, true)
        addFire(T.x + T.dx * T.h * 0.42, groundH(T.x + T.dx * T.h * 0.42, T.z + T.dz * T.h * 0.42) + 7, T.z + T.dz * T.h * 0.42, 600, 1.1, true)
        // (Felt out to 8 km — they land with the leader 3–4 km off — and heard: a deep boom, late by the distance.)
        const d = Math.hypot(cx - camera.position.x, cz - camera.position.z)
        if (d < 8000) shake(0.55 * (1 - d / 8000))
        sound.treeFall(d, 0)
      }
      stormLanded[k] = down
    }
  }
  if (rain) {
    const all = tier === 'low' ? 500 : tier === 'medium' ? 900 : 1400
    // (FLASH FLOOD: the downpour builds with the river — at 0.025→0.06 it was 1–4% on a grey sky, and the speed streaks,
    //  ten times brighter, buried it: they are cut on this course, below.)
    const prog = FLOOD ? THREE.MathUtils.smoothstep(mode === 'race' ? race.clock : 0, 2, 40) : 1
    // (CLOUD FOREST: none over the cloud's top — the air there is clear and dry; it fell through the sunrise: the code critic,
    //  round 3.)
    const cfDry = CFOREST ? 1 - THREE.MathUtils.smoothstep(camera.position.y, CF.ceil - 40, CF.ceil + 60) : 1
    rain.setCount(Math.round(all * (FLOOD ? 0.35 + 0.65 * prog : 1) * cfDry))
    rain.setBase(FLOOD ? 0.06 + 0.16 * prog : 0.012)
    rain.setWide(FLOOD ? 1.6 : 1); rain.setLen(FLOOD ? 2.5 : 9, FLOOD ? 0.015 : 0.03)
    rain.setBeam(STORM ? 1 : 0)
    // (The camera's own motion: off your craft's, the streaks pointed wrong whenever it followed someone else.)
    camVel.copy(camera.position).sub(camPrev).divideScalar(Math.max(1e-3, realDt))
    if (camVel.lengthSq() > 5000 * 5000) camVel.set(0, 0, 0)
    camPrev.copy(camera.position)
    rain.update(camera.position, camVel, time)
  }
  // FLASH FLOOD: the water's level as drawn on the race clock (the sim's own: race.ts); spray off every craft in it.
  if (FLOOD) {
    // (The title flies over the flood at its height mid-race, as drawn: at t 0 the menu never showed one. Only drawn — the
    //  physics' FLOOD_T stays at 0 off a race.)
    MOUND_U.uFloodT.value = mode === 'race' ? race.clock : mode === 'title' ? 35 : 0
    if (mode !== 'race') FLOOD_T.t = 0
  }
  // FLASH FLOOD, LOST CITY's swamp: every craft in water throws its plume and leaves its wake (src/wake.ts); and a few
  // droplets, streaked, laid along its path at a rate per metre — not per drawn frame (a chain of beads 34 m apart at
  // Mach 6, and at 120 Hz the field's spray filled the smoke pool: crash smoke vanished).
  floodProps?.update(time)
  // (Not in FREE ROAM or HUNT, where the course's chimneys are gone: 258 columns poured from bare ground.)
  if (sulphurSteam) sulphurSteam.mesh.visible = world.courseOn
  sulphurSteam?.update(time)
  // DAWN BALLOONS: the balloons where the clock puts them; the valley in the ridge's shadow, the sun reaching you as you
  // climb its head (a third of it on the floor, all of it on the ridge).
  // BLACK ICE: the storm (where you are; surging on the race clock), its light on everything, the cracks running through
  // the ice now and their ringing.
  if (BLACKI) {
    const clk = mode === 'race' ? race.clock : time, cx = camera.position.x, cz = camera.position.z
    const [k, corona, surge] = stormAt(cx, cz, clk)
    MOUND_U.uBiStorm.value.set(k, world.courseOn ? corona : 0, surge, clk)
    const L = k * (1 + surge)
    MOUND_U.uBiAur.value.set(0.035 * L, 0.16 * L, 0.085 * L)
    if (!hemiBase) hemiBase = world.hemi.color.clone()
    world.hemi.color.copy(hemiBase).add(iceC.setRGB(0.05 * L, 0.3 * L, 0.15 * L))
    const racing = mode === 'race' && world.courseOn
    { const fp = race.racers[0]?.p
      latchCracks(iceCracks, racing ? race.clock : 0, racing && fp ? fp.pos.z : null, fp ? fp.speed : 0, fp ? fp.pos.x : 0) }
    syncCracks(iceCracks, racing ? race.clock : null, cx, cz)
    // A crack's running tip: a white-blue flare racing across the ice ahead (seen at a grazing angle from 7 m up, a tip in
    // the ice alone was 1–3 px on the horizon — the art critic).
    // (On the race clock, 20 a second, not per drawn frame; never within 450 m of the camera, and under 1: emitted 30 m off
    //  as an afterburner run overtook a tip, 15–30 m HDR flares bloomed the screen white — the art critic, round 4.)
    if (racing && !settings.calm && Math.floor(race.clock * 20) !== Math.floor(iceClock * 20)) for (const c of iceCracks) {
      const age = race.clock - c.t0, run = age * c.speed
      if (age < 0 || run > c.len) continue
      const tx = c.x + Math.sin(c.ang) * run, tz = c.z + Math.cos(c.ang) * run
      const dC = Math.hypot(tx - cx, tz - cz)
      if (dC > 4000 || dC < 450) continue
      const e = resetE(), sz = 8 + Math.random() * 6
      e.x = tx + (Math.random() - 0.5) * 20; e.y = BI.level + sz * 0.5; e.z = tz + (Math.random() - 0.5) * 20
      // (Streaks along the crack, not puffs: 8–14 m dots 20 a second, the crossing crack read as a point — round 5.)
      e.vy = 10 + Math.random() * 15; e.vx = Math.sin(c.ang) * 300; e.vz = Math.cos(c.ang) * 300; e.drag = 3; e.streak = 1
      e.life = 0.35 + Math.random() * 0.25; e.size0 = sz; e.size1 = sz * 0.4
      e.r = 0.55; e.g = 0.9; e.b = 1.0; e.a = 0.7
      fx.glow.emit(e)
    }
    // (Only moving forward a frame's worth: a restore or a seek rings nothing.)
    if (racing && race.clock > iceClock && race.clock - iceClock < 0.5) {
      for (const c of iceCracks) {
        if (c.t0 <= iceClock || c.t0 > race.clock) continue
        const dx = c.x - cx, dz = c.z - cz, d = Math.hypot(dx, dz)
        if (d < 9000) sound.iceSing(d, THREE.MathUtils.clamp((dx * camRight.x + dz * camRight.z) / Math.max(1, d), -1, 1), c.along)
      }
    }
    iceClock = racing ? race.clock : -1e9
  }
  if (balloonsView) {
    // (The sun's share where the camera is — the ridge's shadow over the valley, by place (terrain.ts bvLitK): the craft and
    //  the rivals take it through the directional light; the ground, the mist and each balloon their own.)
    const sk = 0.34 + 0.66 * bvLitK(camera.position.x, camera.position.y, camera.position.z)
    // (Off a race the view's own slow clock, the balloons rising and settling over ~26 minutes: at time × 0.3 the valley
    //  emptied to the 1.2 km cap in four — the code critic.)
    balloonsView.update(mode === 'race' ? race.clock : 12 + 8 * (1 - Math.cos(time * 0.004)), time, sk, camera.position, -camera.matrixWorld.elements[8], -camera.matrixWorld.elements[10])
    MOUND_U.uSunK.value = sk
    if (sunBase < 0) sunBase = world.sunLight.intensity
    world.sunLight.intensity = sunBase * sk
  }
  // GIANTS: the shafts, where they land near you (the ground's lit patches), and under the roof a third of the sun.
  if (groveShafts) {
    groveShafts.update(time)
    // (With the course only; and the vault's chunks only within ~8 km — by then the gold haze is past 95%: about 900 of
    //  1,476 boughs were drawn, ~25–37 ms of a SwiftShader LOW frame — the code critic, round 2.)
    groveSky.visible = groveShafts.mesh.visible = world.courseOn
    if (world.courseOn) for (const ch of groveSky.children) { const bs = (ch as THREE.InstancedMesh).isInstancedMesh ? (ch as THREE.InstancedMesh).boundingSphere : (ch as THREE.Mesh).geometry.boundingSphere; if (bs) ch.visible = camera.position.distanceTo(bs.center) < 8000 + bs.radius }
    const U = MOUND_U.uShaft.value, cx = camera.position.x, cz = camera.position.z, sp = groveShafts.spots
    let n = 0
    // (The nearest 16: the first 16 in z put 10 behind you.)
    // (Indices into a reused distance array, not a [d, i] pair per spot a frame: ~hundreds of arrays a frame of garbage.)
    shaftPick.length = 0
    if (shaftD.length < sp.length) shaftD = new Float32Array(sp.length)
    for (let i = 0; i < sp.length; i++) { const d = Math.abs(sp[i][1] - cz) + Math.abs(sp[i][0] - cx) * 0.5; if (d < 7000) { shaftD[i] = d; shaftPick.push(i) } }
    shaftPick.sort(shaftCmp)
    for (let q = 0; q < shaftPick.length && n < U.length; q++) { const i = shaftPick[q]; U[n++].set(sp[i][0], sp[i][1], sp[i][2], 1) }
    for (; n < U.length; n++) U[n].set(0, 0, 0, 0)
    // (In the grove only — by the line too, and with the course on: by z alone it was a 55 km band round the planet.)
    const inG = (world.courseOn ? 1 : 0) * THREE.MathUtils.smoothstep(cz, GI.span[0] - 800, GI.span[0] + 800) * (1 - THREE.MathUtils.smoothstep(cz, GI.span[1] - 800, GI.span[1] + 800)) * (1 - THREE.MathUtils.smoothstep(camera.position.y, 260, 480)) * (1 - THREE.MathUtils.smoothstep(Math.abs(cx - giLineX(cz)), 2000, 2800))
    const sk = 1 - 0.66 * inG
    MOUND_U.uSunK.value = sk
    if (sunBase < 0) sunBase = world.sunLight.intensity
    world.sunLight.intensity = sunBase * sk
  }
  // CLOUD FOREST: under the cloud the sun's direct light is shut out (a fifth of it gets through), inside it diffuses,
  // over it full — by the camera's height against the slab: what you see from under it is under it too.
  if (CFOREST) {
    const sk = 0.22 + 0.78 * THREE.MathUtils.smoothstep(camera.position.y, CF.base, CF.ceil + 30)
    MOUND_U.uSunK.value = sk
    if (sunBase < 0) sunBase = world.sunLight.intensity
    world.sunLight.intensity = sunBase * sk
    const want = envHigh && camera.position.y > CF.ceil ? envHigh : env
    if (want !== envNow) {
      const was = envNow
      scene.traverse((o) => { const ms = (o as THREE.Mesh).material; for (const m of Array.isArray(ms) ? ms : ms ? [ms] : []) if ((m as THREE.MeshStandardMaterial).envMap === was) (m as THREE.MeshStandardMaterial).envMap = want })
      envNow = want
    }
  }
  eventLight()
  if (wakes) {
    // (ROGUE and other replays: played back, not simulated — their water is never worked out; it is here, for the eye.)
    const crafts = race.racers.map((q, k) => {
      const P = q.p
      if (!q.replay) return P
      const o = (wakeAdapt[k] ??= { pos: P.pos, fwd: new THREE.Vector3(), right: new THREE.Vector3(), vel: P.vel, speed: 0, water: 0, airborne: false, dead: false })
      o.pos = P.pos; o.vel = P.vel; o.speed = P.speed; o.airborne = P.airborne; o.dead = P.dead
      o.fwd.set(Math.sin(P.heading), 0, Math.cos(P.heading)); o.right.set(Math.cos(P.heading), 0, -Math.sin(P.heading))
      o.water = floodDepth(P.pos.x, P.pos.z)
      return o
    })
    wakes.update(time, camera.position, crafts)
    for (let k = 0; k < crafts.length; k++) {
      const P = crafts[k]
      const last = dropAt[k] ?? (dropAt[k] = new THREE.Vector3().copy(P.pos))
      if (P.water < 0.05 || P.airborne || P.dead || P.speed < 60 || P.pos.distanceToSquared(camera.position) > 700 * 700) { last.copy(P.pos); continue }
      const dx = P.pos.x - last.x, dz = P.pos.z - last.z, run = Math.hypot(dx, dz)
      if (run > 400) { last.copy(P.pos); continue }
      const n = Math.min(6, Math.floor(run / 9))
      for (let i = 0; i < n; i++) {
        const f = (i + 1) / Math.max(1, n)
        fx.droplets(last.x + dx * f, P.pos.y - 1.2, last.z + dz * f, P.vel.x * 0.55, P.vel.z * 0.55, P.right.x, P.right.z, Math.min(1, P.water * 1.6))
      }
      if (n > 0) last.set(last.x + dx * (n * 9 / Math.max(run, 1e-3)), P.pos.y, last.z + dz * (n * 9 / Math.max(run, 1e-3)))
    }
  }
  if (avalCloud || course.def.chase) {
    // (On the grid too: it breaks away above it as the grid forms — race.ts avalOnGrid.)
    const on = mode === 'race' && !!race.aval
    camera.updateMatrixWorld()
    const grow = THREE.MathUtils.smoothstep(race.aval?.t ?? 0, 0, 3.5)
    // (Not in the photo finish: drawn to the camera, it hung over the head-on and the strips — the critic, AVALANCHE.)
    avalCloud?.update(race.aval?.s ?? -1e9, camera, time, on && !photo.on, grow)
    const me = race.racers[0], av = $('#aval'), veil = $('#snowveil')
    // (Its bar from the count: in the intro the picture says it.)
    const gap = on && me.buried === undefined && !me.finished && !avIntro ? race.arcOf(me) - race.aval!.s : Infinity
    av.style.display = Number.isFinite(gap) ? 'block' : 'none'
    document.body.classList.toggle('avalbar', Number.isFinite(gap))
    if (Number.isFinite(gap)) {
      const ch = !!course.def.chase, dist = gap < 1000 ? Math.max(0, Math.round(gap)) + ' M' : (gap / 1000).toFixed(1) + ' KM'
      // (LAST TRAIN: said to be behind — "LAST TRAIN 208 M" read like the gates' distances ahead: the UI critic.)
      setText(av.querySelector('span')!, ch ? `LAST TRAIN  ${dist} BEHIND` : `AVALANCHE  ${dist}`)
      // (Written only when it changes: a style write a frame restyles the HUD every frame.)
      // (LAST TRAIN's over 8 km, steepest near: a lunge to 900 m and a catch no longer read the same, full.)
      const kk = Math.round(100 * (ch ? 1 - Math.pow(THREE.MathUtils.clamp((gap - 100) / 7900, 0, 1), 0.6) : 1 - THREE.MathUtils.smoothstep(gap, 300, 6000)))
      if (kk !== avalK) { avalK = kk; (av.querySelector('b') as HTMLElement).style.setProperty('--k', `${kk}%`) }
      av.classList.toggle('near', gap < (ch ? 3500 : 2500) && gap >= (ch ? 1200 : 900))
      av.classList.toggle('close', gap < (ch ? 1200 : 900))
      av.classList.remove('express')
    }
    // (The mirror: while the snow is within 6 km — and the race and the results allow.)
    // (Not on LOW: on a weak GPU — SwiftShader — the mirror's frames cost 18% more; the bar, the veil and the rumble
    //  still tell you.)
    // (From the count: the snow has broken away by then — at GO, before the intro, it showed an empty horizon.)
    mirOn = !capClean && (mirForce || (!!avalCloud && tier !== 'low' && Number.isFinite(gap) && gap < 6000 && overEl.classList.contains('hide') && pauseEl.classList.contains('hide')))
    // (LAST TRAIN: its headlights at your back from 2.5 km.)
    const nearK = Number.isFinite(gap) ? 1 - THREE.MathUtils.smoothstep(gap, 150, course.def.chase ? 2500 : 1400) : 0
    // (Buried: the whiteout held until the results — it lifted after 0.3 s onto a sunny view of the smoking wreck.)
    const caught = race.racers[0].buried !== undefined && overEl.classList.contains('hide') && !caughtSeen
    caughtT += realDt
    buriedT = caught ? 1 : Math.max(0, buriedT - realDt * 0.25)
    document.body.classList.toggle('buried', caught)
    document.body.classList.toggle('traincaught', caught && !!course.def.chase)
    // (Buried: a near-white-out all over, not the edges' veil — at 30%, crisp ground and blue sky in the middle, the
    //  cloud read as clouds in the sky.)
    veil.classList.toggle('buried', buriedT > 0.02)
    veil.classList.toggle('train', !!course.def.chase)
    // (LAST TRAIN: its headlights' flash, gone in ~0.6 s onto the trackside shot of it passing — held, the whiteout
    //  hid the one thing to see: the critics.)
    veil.style.opacity = String(buriedT > 0.02 ? (course.def.chase ? Math.min(1, buriedT * 1.4) * (0.12 + 0.8 * Math.exp(-caughtT * 4)) : 0.95 * Math.min(1, buriedT * 1.4)) : nearK * (course.def.chase ? 0.6 : 0.45))
    document.body.classList.toggle('mirror-on', mirOn)
    if (nearK > 0.05) cam.trauma = Math.max(cam.trauma, nearK * 0.5)
    // (In the intro, its roar as the camera hears it: far off, swelling as it comes down.)
    const roar = avIntro ? 0.3 + 0.25 * THREE.MathUtils.smoothstep(race.aval!.t, 0, 6) : Number.isFinite(gap) ? 1 - THREE.MathUtils.smoothstep(gap, 200, 9000) : buriedT
    sound.avalanche(on ? roar * (course.def.chase ? 0.7 : 1) : 0)
  } else if (world.cityTrain && course.def.train?.pace !== undefined || course.def.train?.mach) {
    // BULLET LINE's express, MIRROR BAY's maglev: the same bar, cool, saying where it is — and the moment you pass the
    // express (the critics: on the left viaduct, under the minimap, nothing said it was there).
    const me = race.racers[0], av = $('#aval'), P = race.pacer
    const gap = mode === 'race' && P && race.state === 'racing' && !me.finished && me.buried === undefined ? P.s - race.arcOf(me) : NaN
    const show = Number.isFinite(gap)
    av.style.display = show ? 'block' : 'none'
    document.body.classList.toggle('avalbar', show)
    if (show) {
      const name = course.def.train?.pace ? 'MAGLEV' : 'EXPRESS', g = Math.abs(gap), dist = g < 1000 ? Math.round(g) + ' M' : (g / 1000).toFixed(1) + ' KM'
      setText(av.querySelector('span')!, `${name} ${gap >= 0 ? '▲' : '▼'} ${dist} ${gap >= 0 ? 'AHEAD' : 'BEHIND'}`)
      const kk = Math.round(100 * (1 - THREE.MathUtils.smoothstep(g, 100, 10000)))
      if (kk !== avalK) { avalK = kk; (av.querySelector('b') as HTMLElement).style.setProperty('--k', `${kk}%`) }
      av.classList.add('express'); av.classList.remove('near', 'close')
      // (The express passed: a flash and its horn behind you.)
      if (course.def.train?.mach && expressAhead && gap < 0) { flash('EXPRESS PASSED'); sound.horn(0.45) }
      expressAhead = gap >= 0
    } else expressAhead = true
  }
  course.group.visible = (mode === 'race' || mode === 'title') && !IN_SYSTEM
  if (canyonMesh) {
    const on = !!course.def.gorge || mode === 'free' || mode === 'hunt'
    // (The landforms' veto asks whether the gorge stands: asked again for every copy when that changes.)
    if (on !== world.canyonOn) { world.canyonOn = on; world.revetoAll() }
    canyonMesh.visible = world.canyonOn; landOn(world.canyonOn)
    // (Its static sets drawn only where the camera can see them: src/canyon.ts CulledSet. High up — FREE ROAM, HUNT — the
    //  ground under a steep look spreads past the cone's sides: distance only.)
    if (canyonMesh.visible) { const vc = viewCone(); canyon?.cullProps(camera.position, vc[0], vc[1], camera.position.y - groundH(camera.position.x, camera.position.z) > 150 ? -2 : vc[2]) }
  }
  else if (MOUNTAIN) landOn(true)
  // (The free mountain in the open world only: in a race it is not there — the courses were laid without it.)
  if (freeRegion && (FREE_MOUNTAIN || MOUNTAIN_PAGE)) { setLand2Region(freeRegion); freeRegion = null; land2On(LAND2.on); world.revetoAll() }
  if (FREE_MOUNTAIN) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== LAND2.on) { land2On(on); world.revetoAll() } }
  // CLOUD FOREST in MONSOON's open world, as the massif: FREE ROAM and HUNT only (the races there were laid without it).
  if (CF_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== CFR.on) { CFR.on = on; MOUND_U.uCfFree.value = on ? 1 : 0; world.revetoAll() } }
  // LOST CITY in MONSOON's open world, the same (docs/FREE-PLACES.md).
  // GIANTS' grove in VERDANT's open world, the same — its grove built the first time.
  if (GI_FREE) {
    const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM
    if (on !== GIR.on) {
      if (on) giFreeBuild()
      GIR.on = on; MOUND_U.uGiFree.value = on ? 1 : 0; world.revetoAll()
      if (giFree) giFree.own.visible = giFree.sky.visible = on
    }
    // (Its vault's chunks only within ~8 km, as on its page.)
    if (giFree && on) for (const ch of giFree.sky.children) { const bs = (ch as THREE.InstancedMesh).boundingSphere; if (bs) ch.visible = camera.position.distanceTo(bs.center) < 8000 + bs.radius }
  }
  // THE CROSSING's routes in RED MESA's open world, the same.
  if (CR_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== CRR.on) { CRR.on = on; MOUND_U.uCrFree.value = on ? 1 : 0; world.revetoAll() } }
  // DAWN BALLOONS' valley in VERDANT's open world, the same.
  if (BV_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== BVR.on) { BVR.on = on; MOUND_U.uBvFree.value = on ? 1 : 0; world.revetoAll() } }
  // SULPHUR SPRINGS' basin in CINDER's open world, the same.
  if (SU_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== SUR.on) { SUR.on = on; MOUND_U.uSuFree.value = on ? 1 : 0; world.revetoAll() } }
  // EJECTA's volcano in CINDER's open world, the same.
  if (EJ_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== EJR.on) { EJR.on = on; MOUND_U.uEjFree.value = on ? 1 : 0; world.revetoAll() } }
  // BLACK ICE's lake in POLAR SHELF's open world, the same.
  if (BI_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== BIR.on) { BIR.on = on; MOUND_U.uBiFree.value = on ? 1 : 0; world.revetoAll() } }
  // FLASH FLOOD's valley in MONSOON's open world, the same.
  if (FF_FREE) { const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM; if (on !== FFR.on) { FFR.on = on; MOUND_U.uFfFree.value = on ? 1 : 0; world.revetoAll() } }
  if (LC_FREE) {
    const on = (mode === 'free' || mode === 'hunt') && !IN_SYSTEM
    if (on !== LCR.on) {
      if (on) lcFreeBuild()
      LCR.on = on; MOUND_U.uLcFree.value = on ? 1 : 0; world.revetoAll()
      if (lcFree) for (const m of lcFree.view.meshes) m.visible = on
    }
  }
  // (No open-world place on: the ground's code for them compiled out — World.setFreeOff.)
  if (ANY_FREE) { world.setFreeOff(freeWarm.frames > 0 ? false : freeAllOff()); if (freeWarm.frames > 0 && --freeWarm.frames === 0) freeWarm.done = true }
  WATER_T.value = time
  world.ground.uTrackOn.value = mode === 'hunt' || mode === 'free' ? 0 : course.def.wear ?? 1
  if (mode === 'free') shards.draw(time)

  if (mode === 'hunt') combat.render(alpha, realDt, time)
  combat.group.visible = mode === 'hunt'
  pm('craft+cam')
  fx.camVel.copy(player.vel)
  fx.update(dt)
  wreckage.update(dt, camera.position)
  world.stepTopples(dt)
  pieces.update(dt, camera.position)
  updateHulks(dt)
  // (Watching a friend, the pad's Y switches the camera — R does nothing over the line anyway.)
  if (input.takeRepair() && !replayOn) { if (watchTarget()) watchCine = !(watchCine ?? !netWatching); else if (!paused && !overlay) pressR() }
  updateHints(realDt)
  updateFires(dt)
  updateCrater(dt, time)
  updateRepair(realDt, alpha)
  { camera.getWorldDirection(tmp3); SHOCK_VIEW.value = Math.abs(tmp3.x * player.fwd.x + tmp3.y * player.fwd.y + tmp3.z * player.fwd.z) }
  shock.update(dt)
  bigWrecks.lite = tier === 'low'
  bigWrecks.update(dt, camera.position)
  // Near a big wreck's fire and smoke (handed back at it, the repair, driving on through it): puffs at the lens faded —
  // the view after the wide shot was a full-frame orange-and-black smear (the art critic). The photo finish owns it else.
  if (!photo.on) NEAR_FADE.value = Math.max(replayOn ? 14 : 0, bigWrecks.busy() && bigWreckCam.t < 0 && !replayOn && bigWrecks.last.distanceTo(camera.position) < 900 ? 60 : 0)
  bigWrecks.warm(camera)
  // The events' and the wake's programs compiled once, early (each event's meshes first shown compiled ~6 programs
  // carrying the sky's GLSL mid-flight — the code critic).
  if (!fxWarmed && time > 3) {
    fxWarmed = true
    const vis: [THREE.Object3D, boolean][] = []
    for (const g of [wevents.group, wakeFx.group]) g.traverse((o) => { vis.push([o, o.visible]); o.visible = true })
    if (evRain) vis.push([evRain.mesh, evRain.mesh.visible]), (evRain.mesh.visible = true)
    try { renderer.compile(wevents.group, camera, scene); renderer.compile(wakeFx.group, camera, scene); if (evRain) renderer.compile(evRain.mesh, camera, scene) } catch { /* older three: drawn on first use */ }
    for (const [o, v] of vis) o.visible = v
  }
  if (evRain) {
    const ek = wevents.kind === 'lightning' && mode === 'free' && !IN_SYSTEM ? (1 - THREE.MathUtils.smoothstep(wevents.edgeDist(camera.position.x, camera.position.z), 0, 1500)) * Math.min(1, wevents.age / 12, (wevents.dur - wevents.age) / 12) : 0
    evRain.mesh.visible = ek > 0.01
    if (evRain.mesh.visible) {
      evRain.setCount(Math.round((tier === 'low' ? 220 : tier === 'medium' ? 380 : 520) * ek)); evRain.setBase(0.03 * ek)
      camVel.copy(camera.position).sub(camPrev).divideScalar(Math.max(1e-3, realDt)); if (camVel.lengthSq() > 5000 * 5000) camVel.set(0, 0, 0)
      evRain.update(camera.position, camVel, time)
      // (Each strike lights the whole downpour at once, as THUNDERHEAD's do.)
      if (evRainFlash) evRainFlash.value = wevents.flash * 3
    }
    camPrev.copy(camera.position)
  }
  wakeStep()
  trails.update()
  sound.scrape(mode === 'title' ? 0 : Math.max(player.scrape, player.drifting || player.spin > 0 ? 0.25 + Math.abs(player.slip) * 0.35 : 0))
  // (Not in an ORBIT race: the sand's scour has no place up there — the skim's roar is the wind's, sound.update.)
  if (FLOOD || LOSTC) sound.wash(mode === 'race' && !player.airborne && !player.dead ? Math.min(1, player.water * 1.2) * Math.min(1, player.speed / 900) : 0)
  if (mode === 'race' && race.isAir) sound.slide(0, 0, 0)
  else sound.slide(mode === 'title' || player.airborne ? 0 : player.drifting ? 0.4 + Math.min(0.6, Math.abs(player.slip)) : 0, player.drift / 2.6, player.spin > 0 ? player.yawRate : 0)

  pm('fx+trails')
  world.update(camera.position, time, camera, mode === 'title' ? undefined : player.vel)
  scatter.update(camera.position, !scatterForceOff && BIOME !== 'space' && WORLD_FADE.uWorldFade.value.y < 0.5 && camera.position.y - groundH(camera.position.x, camera.position.z) < 2500, mode === 'title' ? 0 : player.mach, ...viewCone())
  scatter.place(renderer)
  if (ruinClr) ruinClr.update(camera.position.x, camera.position.z)
  if (lcFree && LCR.on) lcFree.clr.update(camera.position.x, camera.position.z)
  { const vc = viewCone(); world.cullCanopy(camera.position, vc[0], vc[1], camera.position.y - groundH(camera.position.x, camera.position.z) > 150 ? -2 : vc[2]) }
  world.placeCanopy(renderer, camera.position)
  pm('world+scatter')
  updateTips(realDt)
  const G = world.ground
  G.uCraft.value.copy(renderPos)
  const agl = Math.max(0, renderPos.y - groundH(renderPos.x, renderPos.z))
  // (On the ground the shadow sits right under the hull: cast along the sun it poked out ahead of the
  // nose — the "black thing in front", user 2026-11-20. It slides off with the sun only as you climb.)
  const cast = THREE.MathUtils.smoothstep(agl, 6, 30) * agl
  G.uShadow.value.set(renderPos.x - (SUN_DIR[0] / SHADOW_Y) * cast, renderPos.z - (SUN_DIR[2] / SHADOW_Y) * cast)
  G.uShadowK.value = agl
  G.uFwd.value.set(Math.sin(heading), Math.cos(heading))
  G.uBoost.value = myCraft.root.visible ? player.boost : 0
  // (The light behind the craft in its own flame's colour: amber is the old orange, 1.4 · 0.55 · 0.18.)
  // (Stronger by day — on sunlit sand at the race camera it didn't show; the night's pool is the same as it was.)
  { const c = myCraft.flameLight(_engC), dk = 1.4 * (1 + 0.6 * THREE.MathUtils.smoothstep(SUN_DIR[1], 0.05, 0.45)); G.uEngCol.value.set(c.r * dk, c.g * dk, c.b * dk) }
  // (Not in the photo finish: its streaks lie along your heading — from the still camera overhead the ground slid about.)
  G.uSpeed.value = photo.on ? 0 : Math.min(1, player.mach / 6)

  // Post.
  const s = Math.min(1, player.mach / 6)
  const P = post.final.uniforms
  // Engine heat haze: your nozzles and the line their exhaust runs along, on screen.
  {
    const on = !player.dead && !player.crashing && myCraft.root.visible
    let k = on ? 0.35 + 0.65 * player.throttle + player.boost * 0.6 : 0
    myCraft.body.updateMatrixWorld()
    tmp.set(0, 0, 0)
    for (let i = 0; i < 3; i++) {
      nozzleW.copy(myCraft.nozzles[i]).applyMatrix4(myCraft.body.matrixWorld)
      tmp.add(nozzleW)
      project(proj.copy(nozzleW))
      const dist = camera.position.distanceTo(nozzleW)
      P.uJet.value[i].set(proj.x * 0.5 + 0.5, proj.y * 0.5 + 0.5, Math.min(0.06, (0.55 / Math.max(dist, 1)) / Math.tan((camera.fov * Math.PI) / 360) * 0.5))
      if (proj.z > 1) k = 0
    }
    tmp.multiplyScalar(1 / 3)
    project(proj.copy(tmp))
    const ax = proj.x, ay = proj.y
    project(proj.copy(tmp).addScaledVector(player.fwd, -12))
    P.uJetDir.value.set((proj.x - ax) * camera.aspect, proj.y - ay)
    if (P.uJetDir.value.lengthSq() < 1e-6) k = 0
    // (HALO's ion drive throws no hot gas, so no shimmer — its wobble sat on the glowing engine face, which the chase
    //  camera looks straight into, and every HALO critic called the face's edges 'torn paper', 'wobbly, melted')
    if (MODELS[myCraft.model] === 'HALO') k = 0
    P.uJetK.value = Math.min(1.4, k) * (1 - space.vac) // (no hot air to shimmer in vacuum)
  }
  const play = mode !== 'title'
  const cine = mode === 'race' && spectate && race.racers[0].finished
  // The flight HUD: flying anywhere but the star system (no horizon there), not behind a menu.
  if (settings.fhud && flyingCam() && !(mode === 'free' && IN_SYSTEM) && !overlay && !player.dead && !cine) {
    // (An ORBIT race flies its own craft (race.racers[0].fl), not `flight`: read from that one it showed 2,351 km up while
    //  the race said 250 — its height as the race's own readout has it, over the ground under you.)
    const af = mode === 'race' && race.isAir ? race.racers[0].fl : undefined
    const hg = af ? player.pos.y - groundH(player.pos.x, player.pos.z) : flight.agl
    ;(fhud ??= new FlightHud()).draw({ cam: camera, vel: af ? af.vel : flight.vel, alt: hg, agl: hg, dt: realDt, hdg: mode === 'race' ? null : Math.atan2(flight.fwd.x, flight.fwd.z) })
  }
  else fhud?.hide()
  if ((watchTick += realDt) > 0.2 || (!cine && watchShown)) { watchTick = 0; watchLine() }
  // (Not while caught: the word on the flash faded with it to a third — the critics.)
  // (Online: not under the replay opened from the results — SAVE INPUTS lives on its bar now, and at a third it was
  //  'washed out'; the replay hides the race's HUD itself.)
  hud.style.opacity = cine && !document.body.classList.contains('buried') && !(OUI && replayOn) ? '0.3' : ''
  // (The map and the controls card out of the finish shots: the side-on tracking shot put the craft's tail under the map.)
  document.body.classList.toggle('cine', cine)
  damageFlash = Math.max(0, damageFlash - realDt * 1.8)
  frostFrame(play)
  impactPulse = Math.max(0, impactPulse - realDt * 3)
  if (player.barrier === 'silence') white = Math.min(1, white + realDt * 1.6)
  else white = Math.max(0, white - realDt * (player.barrier === 'boom' ? 1.6 : 4))
  P.uSpeed.value = play ? s : 0
  // G-VISION (trial): what the pilot feels — speed, and the g of every change of velocity (turning, banking, braking, a kick, a
  // spin, a loop) — with the body getting used to both: a speed held settles to ~half its first punch over ~8 s ('it starts
  // to feel normal'), a steady turn's g to ~40% over ~4 s; any change spikes it fast and it ebbs back (the user, 2026-12-28:
  // 'on turning or banking or spinning out or braking or doing a loop it should go intense then lowers'). From ~Mach 1.5;
  // past full (Mach 8.5) on to ~2.2× by Mach 15+.
  {
    const gv = freeVel()
    let aG = Math.hypot(gv.x - gvV.x, gv.y - gvV.y, gv.z - gvV.z) / Math.max(realDt, 1e-3) / 9.81
    gvV.copy(gv)
    if (!Number.isFinite(aG) || aG > 400 || realDt > 0.1) aG = 0 // (a reset, a rebase, a hitch: not a g)
    gvA += (Math.min(aG, 80) - gvA) * (1 - Math.exp(-realDt * 10))
    gvAAdapt += (gvA - gvAAdapt) * (1 - Math.exp(-realDt / 4))
    const gFelt = Math.max(0, gvA - 0.6 * gvAAdapt)
    const mach = Math.hypot(gv.x, gv.y, gv.z) / MACH
    const sp = Math.pow(Math.max(0, (mach - 1.5) / 7), 1.15)
    gvSAdapt += (sp - gvSAdapt) * (1 - Math.exp(-realDt / 8))
    const sFelt = Math.max(0, sp - 0.5 * gvSAdapt)
    const want = play && settings.gvision && !cine && !photo.on && !replayOn ? Math.min(2.2, sFelt + Math.min(1.3, Math.max(0, (gFelt - 4) / 22)) * 1.1) : 0
    gvK += (want - gvK) * (1 - Math.exp(-realDt * (want > gvK ? 6 : 1.4)))
    P.uGV.value = gvK * (1 - space.vac)
    // The heartbeat: a double thump (lub-dub), quickening from ~70 to ~160 a minute as it builds.
    gvBeat += realDt * (70 + 45 * Math.min(2, gvK)) / 60
    const bp = gvBeat % 1, th = (c0: number, w: number) => Math.exp(-(((bp - c0) / w) ** 2))
    P.uGVPulse.value = Math.min(1, th(0.06, 0.05) + 0.65 * th(0.24, 0.05)) * Math.min(1, gvK)
  }
  // (CLOUD FOREST in the cloud: ×0.6 — the ferns and snags at the frame's edges are the only near detail there, and the blur
  //  smeared them to green mush: the art critic, round 3.)
  const cfBlur = CFOREST && camera.position.y > CF.base && camera.position.y < CF.ceil ? 0.6 : 1
  P.uBlur.value = play ? settings.blur * (cine ? 0.3 : 1) * CFG.post.radialBlur * (s * s * 1.2 + player.boost * 0.4 + white * 0.6 + impactPulse * 0.8) * (1 - space.vac) * CITY_BLUR * cfBlur : 0
  // (Not in vacuum: at cruise speeds it split every star into red, green and blue copies.)
  // (A quarter of it in the wide shot and the replay: slow motion held the crash's fringing until it read as 3D glasses.)
  // (YAKOU: 60% — on its thin neon edges the fringe doubled every sign in magenta and green, read as a render bug.)
  P.uAberr.value = play ? CFG.post.aberration * (s + player.boost * 0.5 + damageFlash + impactPulse * 2.5) * (1 - space.vac) * (bigWreckCam.t >= 0 || replayOn ? 0.25 : 1) * (BIOME === 'city' ? 0.6 : 1) : 0
  // (Flying, the edge streaks come in sooner — near full by Mach 3, more on the burner: the ground's
  //  rush is far below, and at 1 km Mach 3 showed only a faint trace of them.)
  // (RE-ENTRY: by your height over the ground — full low over the mesas, where there is something to rush past, faint in the
  //  dive: at 18 km with nothing near they read as warp bars — the art critic, round 3.)
  const streakK = (flyingNow() ? THREE.MathUtils.clamp((player.mach - 0.7) / 2.6 + (flight.burning ? 0.2 : 0), 0, 1.1) : THREE.MathUtils.clamp((player.mach - 0.8) / 4, 0, 1))
    // (Half strength by 2.4 km, full only where the mesas rush past: at 1500–8000 m they were full over the reveal — round 3b.)
    * (flyingNow() && flight.airModel ? 1 - 0.75 * THREE.MathUtils.smoothstep(flight.agl, 400, 4000) : 1)
  P.uStreak.value = play ? (cine ? 0.25 : 1) * (BIOME === 'ice' ? 0.45 : BIOME === 'lava' ? 0.6 : 1) * (FLOOD ? 0.4 : 1) * CFG.post.streaks * streakK * (1 - space.vac) : 0
  P.uStreakT.value += realDt * (0.4 + player.mach * 0.45)
  // (The photo finish: a still lens, not the chase's rush — the streaks gone, the blur and fringing nearly.)
  // (Still cameras: no motion blur at all — the head-on's panning ground smeared: the critic, round 11.)
  if (photo.on) { P.uStreak.value = 0; P.uBlur.value = 0; P.uSpeed.value *= 0.2; P.uAberr.value *= 0.25 }
  // (A big wreck's wide shot: a still camera — no speed streaks or radial blur on it.)
  if (bigWreckCam.k > 0) { const q = 1 - bigWreckCam.k; P.uStreak.value *= q; P.uBlur.value *= q; P.uSpeed.value *= q }
  if (replayOn) { P.uStreak.value = 0; P.uBlur.value = 0; P.uSpeed.value *= 0.3 }
  // (THUNDERHEAD: a fifth of it — at night the barrier's white edges read as milky fog and a broken lightning flash.)
  P.uWhite.value = white * (STORM ? 0.09 : 0.45)
  // (RE-ENTRY: your sheath's heat at the frame's edges.)
  if (P.uPlasma) P.uPlasma.value = course.def.air?.model && mode === 'race' ? (visuals.get(player)?.heat ?? 0) : 0
  P.uDamage.value = damageFlash
  P.uTime.value = time
  P.uGrain.value = settings.grain ? CFG.post.grain * (1 - 0.75 * space.vac) : 0
  // The cinematic moments: the shots made to be watched, not driven — the instant replay, the camera after your finish, a
  // big wreck's wide shot (all with 2.39:1 bars), the photo finish (its own bars) and the menu's ship. Grain, a lens's
  // fringe and vignette, halation; eased in and out. Racing itself stays clean. (CINEMATIC MOMENTS in the settings.)
  {
    const shot = replayOn || cine || bigWreckCam.k > 0
    const kT = !settings.cinematic ? 0 : shot ? 1 : photo.on ? 0.75 : mode === 'title' ? 0.6 : 0
    // (No bars behind the results card: it stood out over them, top and bottom — the user, 2026-12-26.)
    const bT = settings.cinematic && shot && !overlay ? 1 : 0
    cineK += (kT - cineK) * (1 - Math.exp(-realDt * 3)); barsK += (bT - barsK) * (1 - Math.exp(-realDt * 2.6))
    P.uCine.value = cineK < 0.002 ? 0 : cineK; P.uBars.value = barsK < 0.002 ? 0 : barsK
  }
  {
    const speedS = play ? 1 - (1 - (TIERS[tier].speedRes ?? 0.6)) * THREE.MathUtils.smoothstep(player.mach, 1.5, 6.5) : 1
    const want = tierName === 'auto' || settings.scale >= 1 ? speedS * dynPerf : 1
    dynScale += (want - dynScale) * Math.min(1, realDt * 2.5)
    post.setScale(dynScale)
    course.viewH.value = renderer.domElement.height * post.renderScale
  }
  // (Not on LOW: nine noise lookups a pixel on every rock and prop near you, a grain its resolution cannot show.)
  DETAIL_U.uDetail.value = tier === 'low' ? 0 : mode === 'title' ? 1 : 1 - THREE.MathUtils.smoothstep(player.mach, 1.5, 5)
  P.uSharpen.value = settings.sharp + Math.min(0.6, (1 - renderScale * dynScale) * 0.9)
  // (VERDANT a stop under: its pale grass and bright sky washed out, the craft lost in the bloom.)
  // BLUE HOLLOW: under the roof the day outside is a glow at the cave mouths, not light on everything — the
  // exposure eases down inside (the lamps, far brighter than the ice, carry the scene).
  {
    // (Only its roofed stretches: between them the gorge is open to the sky.)
    const inCave = canyon && canyon.style === 'ice' && world.canyonOn && canyon.inside(camera.position.x, camera.position.z) && camera.position.y < groundH(camera.position.x, camera.position.z) + 300 && canyon.underRoof(camera.position.x, camera.position.z, camera.position.y) ? 1 : 0
    caveK += (inCave - caveK) * Math.min(1, realDt * 2)
  }
  // (ORBIT: the eye adapts to the star in view, over ~0.7 s: blinding while it's small, then down until its face sits
  //  at a fixed gold once it fills a fifth of the view. It went on falling as the star filled more, and close in the
  //  face was dull sand.)
  // (The class only when it changes: a style write each frame costs Firefox a restyle.)
  const glare = !!system && sysCover > 0.12
  if (glare !== glareOn) { glareOn = glare; document.body.classList.toggle('glare', glare) }
  // (And inside the comet's tails: down them at its pass round the star, the two together whited out the view.)
  // (Stopped down to 0.12 at most when the star fills the view, not 0.09: up close it went a darker mustard, cooler-looking
  //  the nearer you came — the critics.)
  if (system) sysExpK += (THREE.MathUtils.lerp(1, 0.12, Math.min(1, Math.sqrt(sysCover / 0.2))) * (1 - 0.6 * system.comet.depth(sysEye)) / Math.sqrt(sysLightK) - sysExpK) * Math.min(1, realDt * 1.5)
  // (FLASH FLOOD: the day darkens as the rains set in — the sky and fog never changed, only the banners said it.)
  const floodDark = FLOOD && mode === 'race' ? 1 - 0.2 * THREE.MathUtils.smoothstep(race.clock, 6, 44) : 1
  P.uExposure.value = CFG.post.exposure * (BIOME === 'forest' ? 0.85 : 1) * (1 - 0.62 * caveK) * (system ? sysExpK : 1) * floodDark
  P.uVac.value = space.vac
  // (In vacuum the sun is a disc, not a halo; looking at it, less again — the grey veil.)
  // (ORBIT: less as the star fills the view — its surface bloomed before the exposure could stop down for it, and up
  //  close the screen was white.)
  // (GIANTS: under the roof the bloom down with the sun — what peeked through a gap bloomed over the whole frame.)
  // (The photo finish: about half — an engine's bloom hid the other's nose at the line: the critic, round 8.)
  // (Online, the board open: the bloom at half — what shows of the world is its preview, and a bright sky bloomed over the
  //  ghost in it.)
  post.bloom.strength = (OUI && mode === 'title' && tmenu?.boardOpen ? 0.5 : 1) * (photo.on ? 0.55 : 1) * CFG.post.bloom * (1 - 0.45 * space.vac) * (1 - 0.35 * space.vac * SPACE_U.uSunView.value) * (system ? 1 - 0.95 * Math.min(1, sysCover * 8) : 1) * (GIANTS ? 0.45 + 0.55 * MOUND_U.uSunK.value : 1)
  world.ground.uCloudOff.value.copy((world.sky.material as THREE.ShaderMaterial).uniforms.uCloudOff.value)
  post.bloom.threshold = CFG.post.bloomThreshold
  const onGrid = mode === 'race' && race.state === 'grid'
  // (An ORBIT race: the engine by its controls, not the dial — every pitch here tops out by Mach 12, so at Mach 30
  //  the whole race screamed at the synth's ceiling, a shrill whine for two and a half minutes. A low hum on the
  //  coast, a rise on W, the burner deeper and fuller.)
  const engineMach = mode === 'title' ? 2.5 : onGrid ? 0.3 + player.boost * 0.9 : mode === 'race' && race.isAir ? 2.8 + (fc.throttle ? 1.4 : 0) + (flight.burning ? 1.6 : 0) : player.mach
  const heat = mode === 'race' ? Math.min(1, (Math.max(0, me.passed - 1) / course.cps.length) * 1.5 * LAPS) : 0
  // Rivals' engines: the three nearest, with their closing speed (Doppler) and side (pan).
  rivalVoices.length = 0
  // FREE ROAM: the pilots out there heard the same way — their engines, near (they flew by in silence).
  if (mode === 'free' && !IN_SYSTEM && !replayOn) {
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
    const mvv = freeVel()
    for (const s of pslots) {
      if (!s.pilot || !s.craft.root.visible) continue
      tmp.subVectors(s.p.pos, camera.position)
      const dist = tmp.length()
      if (dist > 900) continue
      tmp.multiplyScalar(1 / (dist || 1))
      const closing = -((s.p.vel.x - mvv.x) * tmp.x + (s.p.vel.z - mvv.z) * tmp.z)
      pushVoice(dist, closing, tmp.dot(camRight), s.p.speed / MACH)
    }
    rivalVoices.sort((a, b) => a.dist - b.dist)
  }
  if (mode === 'race') {
    camRight.set(1, 0, 0).applyQuaternion(camera.quaternion)
    for (const r of race.racers) {
      if ((!r.ai && !r.net) || r.p.dead) continue
      tmp.subVectors(r.p.pos, camera.position)
      const dist = tmp.length()
      if (dist > 900) continue
      tmp.multiplyScalar(1 / (dist || 1))
      const closing = -((r.p.vel.x - player.vel.x) * tmp.x + (r.p.vel.z - player.vel.z) * tmp.z)
      pushVoice(dist, closing, tmp.dot(camRight), r.p.mach)
    }
    rivalVoices.sort((a, b) => a.dist - b.dist)
    // Passing things: a whoosh as a spire or a rival goes by.
    const me = race.racers[0]
    for (const rk of course.rocks) {
      // (Not THUNDERHEAD's trees: measured from a span's middle with the AI's padded radius it was wrong both ways.)
      if ((rk as { storm?: boolean; lcWall?: boolean }).storm || (rk as { lcWall?: boolean }).lcWall) continue
      if (Math.abs(rk.i - me.idx) > 6) continue
      const ahead = (rk.x - player.pos.x) * player.fwd.x + (rk.z - player.pos.z) * player.fwd.z
      const was = passSide.get(rk) ?? ahead
      passSide.set(rk, ahead)
      if (was > 0 && ahead <= 0) {
        const lat = (rk.x - player.pos.x) * player.right.x + (rk.z - player.pos.z) * player.right.z
        const close = Math.abs(lat) - rk.r
        if (close < 160) { sound.whoosh(Math.min(1, 50 / Math.max(close, 8)) * Math.min(1, player.mach / 3), lat > 0 ? 0.8 : -0.8); if (close < 40) shake(0.12) }
        closeCall(close, lat)
      }
    }
    // The trackside landmarks (ice, basalt): each one a whoosh as it rips past, fainter the further
    // off it stands; a few per second at most (a shard forest is a rush, not a machine gun).
    whooshCool -= realDt
    closeCool -= realDt
    closeChainT -= realDt
    // (Not from orbit: the landmarks 250 km down were met by their ground distance alone, a whoosh for each.)
    if (player.mach > 1.2 && !(mode === 'race' && race.isAir)) {
      for (const lm of world.landmarks) {
        const dx = lm.x - player.pos.x, dz = lm.z - player.pos.z
        if (dx * dx + dz * dz > 1200 * 1200) { passSide.delete(lm); continue }
        const ahead = dx * player.fwd.x + dz * player.fwd.z
        const was = passSide.get(lm) ?? ahead
        passSide.set(lm, ahead)
        if (was > 0 && ahead <= 0 && whooshCool <= 0) {
          const lat = dx * player.right.x + dz * player.right.z
          // (Only what stands taller than the craft counts: skimming a toppled block is no feat.)
          if (lm.h > 12 && player.pos.y < groundH(lm.x, lm.z) + lm.h * 0.8) closeCall(Math.abs(lat) - lm.r, lat)
          if (BIOME === 'desert') continue
          const close = Math.max(8, Math.abs(lat) - lm.r)
          if (close < 700) {
            const lvl = Math.min(1, 80 / close) * Math.min(1, lm.h / 60) * Math.min(1, player.mach / 4)
            if (lvl > 0.06) { sound.whoosh(lvl, lat > 0 ? 0.85 : -0.85); whooshCool = 0.09 }
          }
        }
      }
    }
    for (const r of race.racers) {
      if (!r.ai) continue
      const ahead = (r.p.pos.x - player.pos.x) * player.fwd.x + (r.p.pos.z - player.pos.z) * player.fwd.z
      const was = passSide.get(r) ?? ahead
      passSide.set(r, ahead)
      const lat = (r.p.pos.x - player.pos.x) * player.right.x + (r.p.pos.z - player.pos.z) * player.right.z
      if (Math.sign(was) !== Math.sign(ahead) && Math.abs(lat) < 60) sound.whoosh(0.7, lat > 0 ? 0.7 : -0.7)
    }
    // The music's sections.
    if (race.state === 'grid') sound.setSection('build')
    else if (me.finished) sound.setSection('outro')
    else if (player.crashing || (crashBreak > 0 && (crashBreak -= realDt) > 0)) sound.setSection('break')
    else sound.setSection(race.toGo(me) < 25000 ? 'final' : 'drop')
    // (The score moves on by thirds of the race.)
    if (race.state === 'racing' && !me.finished) sound.setRaceProgress(1 - race.toGo(me) / Math.max(1, (course.finishI - course.startI) * 40))
    if (player.crashing) crashBreak = 2
  } else if (mode === 'hunt' || mode === 'free') sound.setSection(player.crashing ? 'break' : 'drop')
  else sound.setSection('title')
  // The score: the space one above the air (with a little hysteresis) and in ORBIT.
  if (mode === 'free') sound.setSpace(IN_SYSTEM || (space.vac > 0.85 ? true : space.vac < 0.6 ? false : spaceMusic)); else sound.setSpace(false)
  spaceMusic = mode === 'free' && (IN_SYSTEM || space.vac > 0.7)
  sound.gust = (mode === 'hunt' || (mode === 'free' && freeAir)) && !player.dead ? flight.turb * (0.5 + 0.5 * flight.ice) : 0
  // (An ORBIT race is in vacuum — no wind, the engine a hum through the hull, no rival heard — but for the top of
  //  the air in the skim, where the wind comes back as the friction's roar.)
  const orbitVac = mode === 'race' && race.isAir ? 1 - Math.min(1, flight.rho * 5) : mode === 'title' && race.isAir ? 1 : -1
  if (orbitVac > 0.5) rivalVoices.length = 0
  sound.update(realDt, engineMach, player.boost, player.brake, mode === 'hunt' ? combat.lockProgress : 0, mode === 'hunt' && combat.locked, play && !player.dead && !player.crashing, heat, player.burning, rivalVoices, orbitVac >= 0 ? orbitVac : mode === 'free' ? space.vac : 0)
  // YAKOU's trains: their rumble and sonic booms, a shake you feel when one passes close.
  if (world.cityTrain) {
    const tr = world.cityTrain
    sound.trains(tr.nearest, tr.booms)
    sound.setShrine(world.cityShrine)
    turnArrows?.update(time)
    for (const d of tr.booms) shake(Math.min(0.6, 300 / (d + 200)))
    if (tr.nearest < 400) cam.trauma = Math.max(cam.trauma, 0.12 * (1 - tr.nearest / 400))
  }

  sunShadow.enabled = tier !== 'low' && settings.shadows && detailCut < 2
  // (Far map on odd frames, the minimap on even ones: both every other frame, never the same frame —
  // landing together made every second frame the heavy one.)
  pm('uniforms+sound')
  // (Space first — it can move the star's light and the space layer — then every world matrix once, for every pass.)
  if (capDrawFn) capDrawFn()
  updateSpace(realDt)
  hideEmptyPools()
  scene.updateMatrixWorld()
  // (The photo finish: about the pair, down the run — its cameras stand 100s of metres off, overhead or split.)
  if (photo.on && photo.tReal >= 0.35) sunShadow.update(renderer, scene, photo.shC, photo.shF, (frameNo & 1) === 1)
  else sunShadow.update(renderer, scene, camera.position, tmp.set(camera.matrixWorld.elements[8] * -1, 0, camera.matrixWorld.elements[10] * -1), (frameNo & 1) === 1)
  pm('shadow')
  // YAKOU's wet streets: the city mirrored first (src/cityreflect.ts; off on LOW and MEDIUM).
  // (BLACK ICE: only over its lake, and racing or roaming low over it.)
  if (FLOOD && cityMirror) cityMirror.planeY = floodLevel(camera.position.z, FLOOD_T.t)
  // (A big wreck's fire and smoke left out of YAKOU's street mirror while they hang about: mirrored, blurred and laid over
  //  the wet streets and glass, the fireball became a white veil over the whole view.)
  const bwHide = !!cityMirror && bigWrecks.busy() && !FLOOD && !BLACKI
  const bwVis = bwHide ? [fx.smoke.mesh.visible, fx.glow.mesh.visible, bigWrecks.group.visible] : null
  if (bwHide) { fx.smoke.mesh.visible = false; fx.glow.mesh.visible = false; bigWrecks.group.visible = false }
  cityMirror?.render(renderer, scene, camera, world.group, MIRROR_KEEP, mirrorActive(), FLOOD || BLACKI ? mirrorOnly() : undefined)
  if (bwVis) { fx.smoke.mesh.visible = bwVis[0]; fx.glow.mesh.visible = bwVis[1]; bigWrecks.group.visible = bwVis[2] }
  // Light shafts (Post.rays): the sun's place on screen and how strong — a low sun strongest, none under the horizon, by
  // night, in YAKOU or in space; fading as the sun leaves the frame.
  {
    _raysV.set(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).transformDirection(camera.matrixWorldInverse)
    let rk = 0
    if (_raysV.z < -0.05) {
      _raysV.set(camera.position.x + SUN_DIR[0] * 1e4, camera.position.y + SUN_DIR[1] * 1e4, camera.position.z + SUN_DIR[2] * 1e4).project(camera)
      const u = _raysV.x * 0.5 + 0.5, v = _raysV.y * 0.5 + 0.5, off = Math.max(0, -u, u - 1, -v, v - 1)
      const sst = (a0: number, a1: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a0) / (a1 - a0))); return t * t * (3 - 2 * t) }
      rk = Math.max(0, 1 - off / 0.45) * sst(-0.02, 0.06, SUN_DIR[1]) * (1 - 0.45 * sst(0.45, 0.9, SUN_DIR[1])) * SUN_DAYK * (1 - space.vac)
      // (GIANTS only: blind A/B, the shafts through the canopy 'read as real forest light' (2-0) but on open ground — CINDER,
      //  POLAR SHELF, MONSOON — they were 'streaks smeared on the ground', starbursts on the lamps (0-5). They need a roof of
      //  crowns to fall through.)
      if (!GIANTS) rk = 0
      post.rays.u = u; post.rays.v = v
    }
    post.rays.k = rk * 0.55 * (raysForce ?? RAYS_MUL)
    post.rays.col.setRGB(SUN_LIGHT.sunCol[0], SUN_LIGHT.sunCol[1], SUN_LIGHT.sunCol[2]).multiplyScalar(0.35)
  }
  // FOG BANKS (applyFog): on above LOW, drifting with the clock, their floor the ground under the camera.
  MOUND_U.uFogBank.value.set(fogbForce !== null ? fogbForce : tier === 'low' || FOGB_OFF ? 0 : 1, time, groundH(camera.position.x, camera.position.z), 0)
  // (Every shader that fogs gets the fog banks' uniform — those built with their own uniform lists, the canopy among them, stood
  //  clear and dark inside a bank, a hard line across the trunks: added to any that lack it, now and as new ones appear.)
  if ((!FOGB_OFF || fogbForce) && (fogUniT -= realDt) <= 0) { fogUniT = 2; scene.traverse((o) => { const ms = (o as THREE.Mesh).material; if (!ms) return; for (const m of Array.isArray(ms) ? ms : [ms]) { const sm = m as THREE.ShaderMaterial; if (sm.isShaderMaterial && sm.uniforms && !sm.uniforms.uFogBank && sm.fragmentShader.includes('uFogBank')) { sm.uniforms.uFogBank = MOUND_U.uFogBank; sm.needsUpdate = true } } }) }
  post.render(realDt)
  if (photo.on && photo.scanning) photoScanColumn()
  if (photo.on && photo.wantStill) photoStill()
  pm('render')
  if (freezeWanted) {
    freezeWanted = false
    const fz = $<HTMLCanvasElement>('#freeze'), src = renderer.domElement
    fz.width = src.width; fz.height = src.height
    fz.getContext('2d')!.drawImage(src, 0, 0)
    fz.classList.add('on')
    frozen = true
  }
  renderMap()
  renderMirror()
  pm('map')
  fpsBox(lastMs, realDt)
  inputView()
  // (The full line if chosen; else LINE AHEAD, faint — ground races only: an air race's line is its own ribbon.)
  raceLine.setFaint(!settings.line)
  raceLine.update((settings.line || (settings.lineAhead && !race.isAir)) && mode === 'race' && !overlay, race.racers[0].idx, time, race.isAir && flight.agl < 2000)
  hudT -= realDt; hudTxtT -= realDt
  updateHud(realDt, hudT <= 0, hudTxtT <= 0)
  pm('hud')
  profEnd()
  if (hudT <= 0) hudT = 0.1
  if (hudTxtT <= 0) hudTxtT = 0.05
  input.consume()
}

/** HUD writes that only touch the DOM when the value changes: an identical textContent still replaced
 *  the text node, and an identical class string still restyled — every frame, in every browser. */
function setText(el: Element, v: string): void { if (el.textContent !== v) el.textContent = v }
function setHtml(el: Element & { _h?: string }, v: string): void { if (el._h !== v) { el._h = v; el.innerHTML = v } }
function setCls(el: Element, v: string): void { if (el.className !== v) el.className = v }
/** A screen marker moved by transform (no layout), anchored as its CSS anchors it. */
/** FREE ROAM / HUNT together: each friend's name and distance over their ship, held at the screen's edge when they're
 *  out of view (a friend 600 m off to the side was simply gone). */
function friendTags(): void {
  for (const { r, d } of tagEls) {
    if (!r.net || !race.racers.includes(r) || r.net.stale()) { d.style.display = 'none'; continue }
    if (d.dataset.n !== r.name) { d.dataset.n = r.name; d.style.setProperty('--c', hex(r.color)); d.classList.add('pilot') }
    const dist = r.p.pos.distanceTo(camera.position)
    const down = (pvpDown.get(r) ?? 0) > performance.now()
    const label = down ? `${tagName(r)} · DOWN` : `${tagName(r)} · ${dist < 1000 ? Math.round(dist) + ' M' : (dist / 1000).toFixed(1) + ' KM'}`
    d.classList.toggle('down', down)
    const sp = d.querySelector('span')!
    if (sp.textContent !== label) sp.textContent = label
    setTagChat(d, tagChat(r))
    project(proj.set(r.p.pos.x, r.p.pos.y + 4, r.p.pos.z))
    let x = proj.x, y = proj.y
    // (Behind the camera: projected through it, so mirrored — flipped and pushed to the edge.)
    if (proj.z > 1) { x = -x; y = -y; const k = 1 / Math.max(1e-3, Math.abs(x), Math.abs(y)); x *= k; y *= k }
    // (A HUD safe area: 24 px in from the edges, never over the speed readout (bottom middle) or the boxes at the top
    //  right — a friend's tag sat on the KM/H, another clipped over the score box: the UI critic.)
    const mx = 1 - 48 / innerWidth, my = 1 - 48 / innerHeight
    // (The top keeps room for the tag itself — it hangs above its point, and a chat bubble above that: "KESHAV · DOWN" was
    //  cut in half at the top edge. Clear of the minimap (top left) and the controls card when it shows (bottom right):
    //  the UI critic, round 3.)
    x = THREE.MathUtils.clamp(x, -mx, mx); y = THREE.MathUtils.clamp(y, -my, 1 - 150 / innerHeight)
    if (Math.abs(x) < 0.3 && y < -0.5) y = -0.5
    if (x > 0.55 && y > 0.55) y = 0.55
    if (x < -0.56 && y > -0.12) x = -0.56
    if ((hintsPinned || hintsT > 0) && x > 0.34 && y < -0.28) y = -0.28
    d.style.display = 'block'
    d.classList.toggle('far', false)
    d.style.opacity = proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1 ? '1' : '0.8'
    let sx = (x * 0.5 + 0.5) * innerWidth, sy = (-y * 0.5 + 0.5) * innerHeight
    // (Off your own ship: a marker over its tail and exhaust glow could hardly be read — lifted above it. The ship's
    //  screen box from its distance, ~10 m wide.)
    {
      project(proj.set(renderPos.x, renderPos.y + 1, renderPos.z))
      if (proj.z < 1) {
        const mx2 = (proj.x * 0.5 + 0.5) * innerWidth, my2 = (-proj.y * 0.5 + 0.5) * innerHeight
        const dc = Math.max(4, renderPos.distanceTo(camera.position)), half = (innerHeight / (2 * Math.tan((camera.fov * Math.PI) / 360))) * (6 / dc)
        if (Math.abs(sx - mx2) < half * 1.3 && sy > my2 - half * 0.9 && sy < my2 + half * 0.9) sy = my2 - half * 0.9
      }
    }
    moveTag(d, sx, sy)
  }
}
function moveTag(el: HTMLElement, x: number, y: number): void { el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px) translate(-50%, -100%)` }
/** A screen marker centred by its CSS margins, moved by transform: each is its own compositor layer
 *  (will-change), so moving it repaints nothing — left/top re-laid out the page every frame. Whole pixels:
 *  a layer at a fractional offset draws its text soft. */
function moveTo(el: HTMLElement, x: number, y: number, extra = ''): void { el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)${extra}` }
/** Where a gate's diamond hangs: over the gate on the ground; at an ORBIT race's ring, its centre. */
const gateY = (c: import('./course').Checkpoint): number => (race.isAir ? c.y : groundH(c.x, c.z) + 70)
/** This frame rewrites the HUD's changing numbers (see hudTxtT); read by helpers updateHud calls. */
let hudTxt = true
function updateHud(dt: number, slow: boolean, txt: boolean): void {
  hudTxt = txt
  if (mode === 'title') return
  const m = player.mach
  // Above the air Mach means nothing: the big number becomes km/s.
  // Mach is the readout; under it the speed as a traveller reads it — km/h, then km/s past 10,000 km/h,
  // then the fraction of light speed past 10,000 km/s (and CRUISE when cruising).
  if (txt) {
    const v = player.speed, kmh = v * 3.6, kms = v / 1000
    // (In space — ORBIT, or up out of a world's air — the big number is km/s: it read MACH 8,198.)
    const inSpace = !!system || (mode === 'free' && space.vac > 0.5)
    let sub: string
    if (inSpace) {
      setText(machNum, kms < 10 ? kms.toFixed(2) : kms < 100 ? kms.toFixed(1) : kms < 1e5 ? Math.round(kms).toLocaleString('en') : kms < 1e8 ? `${(kms / 1e6).toFixed(kms < 1e7 ? 2 : 1)}M` : `${Math.round(kms / 1e6)}M`)
      if (machLab.textContent !== 'KM/S') machLab.textContent = 'KM/S'
      sub = v < 2.998e6 ? `MACH ${m < 100 ? m.toFixed(1) : Math.round(m).toLocaleString('en')}` : `${(v / 2.998e8).toFixed(v < 2.998e7 ? 3 : 2)} × LIGHT SPEED`
    } else {
      setText(machNum, m < 100 ? m.toFixed(2) : Math.round(m).toLocaleString('en'))
      if (machLab.textContent !== 'MACH') machLab.textContent = 'MACH'
      sub = kmh < 10000 ? `${Math.round(kmh).toLocaleString('en')} KM/H`
        : kms < 10000 ? `${kms < 100 ? kms.toFixed(2) : Math.round(kms).toLocaleString('en')} KM/S`
          : `${(v / 2.998e8).toFixed(v < 2.998e7 ? 3 : 2)} × LIGHT SPEED`
    }
    // (An ORBIT race: km/s, and how high — height is speed there.)
    // (RE-ENTRY low down: metres over the ground.)
    if (mode === 'race' && race.isAir) { const hg = player.pos.y - groundH(player.pos.x, player.pos.z); sub = hg < 10000 ? `${kms.toFixed(2)} KM/S · ${Math.round(hg)} M UP` : `${kms.toFixed(2)} KM/S · ${Math.round(player.pos.y / 1000)} KM UP` }
    // (A mountain course: how high you still are — the descent read off the dial.)
    else if (mode === 'race' && course.def.mountain) sub = `${sub} · ${Math.round(player.pos.y / 10) * 10} M`
    // (The jump: the big number in light speeds, and how far to the drop.)
    if (system && jumpState === 'jump') {
      setText(machNum, (jumpV / C_LIGHT).toFixed(1)); if (machLab.textContent !== '× LIGHT') machLab.textContent = '× LIGHT'
      sub = `JUMP · ${fmtKm(jumpLeft / 1000)} TO ${jumpTo ? jumpTo.name : 'THE DROP · J TO DROP OUT'}`
    } else if (system && jumpState === 'spool') sub = `JUMP DRIVE · ${Math.min(100, Math.round((jumpT / JUMP_SPOOL) * 100))}% · ${jumpTo ? jumpTo.name : 'OPEN SPACE'}`
    setText(kmsEl, mode === 'free' && flight.cruise > 0 && jumpState === 'idle' ? `CRUISE · ${sub}` : sub)
  }
  // (Ten cells: 1-6 as before, white once hypersonic; 7-10 a hot cyan as you go on past Mach 6 — the bar stopped at 6.)
  for (let i = 0; i < barCells.length; i++) {
    barCells[i].classList.toggle('on', m >= i + 0.5 || m > i + 1)
    barCells[i].classList.toggle('white', i < 6 && m >= 5.9)
    barCells[i].classList.toggle('hyper', i >= 6)
  }
  // (In the water with hysteresis — on once over 0.15 m for 0.25 s, off after 0.6 s under 0.05: the chip and the ochre Mach
  //  number flickered ~28 times a race, many for 0.1–0.3 s — the art critic, round 2.)
  if (FLOOD || LOSTC) {
    if (player.water > 0.15 && !player.airborne) { wetInT += dt; wetOutT = 0; if (wetInT > 0.25) wetOn = true }
    else if (player.water < 0.05 || player.airborne) { wetOutT += dt; wetInT = 0; if (wetOutT > 0.6) wetOn = false }
  }
  // In the air: how far the nose is from the travel — land straight or it spins.
  const al = $('#align')
  if (player.airborne && player.tumble <= 0 && player.airTime > 0.25 && Math.abs(player.slip * 57.3) > 8) {
    const deg = Math.abs(player.slip * 57.3)
    al.style.display = 'block'
    al.textContent = deg < 6 ? 'ALIGNED' : `NOSE ${deg.toFixed(0)}° OFF · ${player.slip > 0 ? 'STEER RIGHT' : 'STEER LEFT'}`
    al.className = deg > 26 ? 'bad' : 'ok'
  } else if ((FLOOD || LOSTC) && wetOn && !player.airborne && !player.dead && mode === 'race' && Math.min(0.4, 0.12 * player.water) >= 0.05) {
    // FLASH FLOOD, LOST CITY's swamp: in the water, and what it costs a second (player.ts: min(40%, 12% a metre)).
    // (Over the slipstream: the course's own rule, never shown before — the drag felt like lag.)
    al.style.display = 'block'
    al.textContent = `IN WATER · −${Math.round(Math.min(0.4, 0.12 * player.water) * 100)}% A SECOND`
    al.className = 'wet'
  } else if (player.wake > 0.3 && !player.airborne && mode === 'race' && sectHold <= 0) {
    al.style.display = 'block'
    al.textContent = `SLIPSTREAM ${'▮'.repeat(Math.ceil(player.wake * 5))}`
    al.className = 'ok'
  } else al.style.display = 'none'
  setCls($('#mach'), (FLOOD || LOSTC) && wetOn && mode === 'race' ? 'wet' : '')
  // Grip gauge: how much of the grip you are using; past the line you are sliding, red is a spin.
  const gg = $('#grip')
  const load = player.gripLoad
  if (mode === 'race' && race.isAir) {
    // An ORBIT race: the gauge is the HEAT — the top of the air; full, you burn up.
    const ht = player.dead ? 0 : flight.heat
    gg.style.opacity = '1'
    ;(gg.querySelector('i') as HTMLElement).style.transform = `scaleX(${Math.min(1, ht).toFixed(3)})`
    setCls(gg, 'heat ' + (flight.overheat ? 'danger over' : ht > 0.8 || heatAhead ? 'danger' : ht > 0.55 ? 'slide' : ht > 0.3 ? 'edge' : ''))
    // (Where it is heading: a tick ahead of the fill, while it would climb.)
    { const tk = gg.querySelector('b') as HTMLElement, show = course.def.air?.model && !player.dead && heatPk > ht + 0.03
      tk.style.left = `${(Math.min(1, heatPk) * 100).toFixed(1)}%`; tk.style.opacity = show ? '1' : '0' }
    // (Small, with the key: a banner and a bare "BRAKE" left the player burning up — the user, 2026-12-11.)
    const bk = input.usingPad ? 'LT' : 'S'
    setText(gg.querySelector('span')!, flight.overheat ? `OVERHEAT · HOLD ${bk}` : heatAhead ? (fc.brake ? 'KEEP BRAKING' : `HEAT AHEAD · HOLD ${bk}`) : ht > 0.8 ? 'HOT' : 'HEAT')
  } else if (IN_SYSTEM && sunHeat > 0.005) {
    // THE SYSTEM, near the star: the gauge is its HEAT — full, you burn up.
    gg.style.opacity = '1'
    ;(gg.querySelector('i') as HTMLElement).style.transform = `scaleX(${sunHeat.toFixed(3)})`
    // (The heat gauge's own look — the ORBIT race's — its words on a dark plate: red on the orange star they were lost.)
    setCls(gg, 'heat ' + (sunHeat > 0.8 ? 'danger' : sunHeat > 0.55 ? 'slide' : sunHeat > 0.3 ? 'edge' : ''))
    // (Where it is heading: the tick at the heat this height settles at, while it is still climbing.)
    { const sq = starHeatAt(sysPos.length() - STAR_R), tk = gg.querySelector('b') as HTMLElement
      tk.style.left = `${(Math.min(1, sq) * 100).toFixed(1)}%`; tk.style.opacity = sq > sunHeat + 0.03 ? '1' : '0' }
    setText(gg.querySelector('span')!, sunHeat > 0.8 ? 'BURNING · TURN AWAY' : starHeatAt(sysPos.length() - STAR_R) >= 1 ? 'TOO CLOSE · PULL AWAY' : sunHeat > 0.5 ? 'HOT' : 'HEAT')
  } else {
  gg.style.opacity = mode === 'race' ? (player.airborne ? '0.35' : '1') : '0'
  // (Scaled, not sized: a width change re-laid out and repainted the bar and its glow every frame.)
  ;(gg.querySelector('i') as HTMLElement).style.transform = `scaleX(${Math.min(1, load / 1.6).toFixed(3)})`
  // (With the burner's lock in the same string: set apart, it was wiped and re-added every frame.)
  setCls(gg, (player.spin > 0 || player.recover > 0 ? 'spin' : player.spinRisk > 0.55 ? 'danger' : load > 1 ? 'slide' : load > 0.8 ? 'edge' : '') + (player.burning && mode === 'race' ? ' locked' : ''))
  setText(gg.querySelector('span')!, player.spin > 0 ? 'SPIN' : player.spinRisk > 0.55 ? 'CATCH IT' : load > 1 ? 'SLIDING' : 'GRIP')
  }
  // The afterburner: say plainly that the steering is locked, and say it louder if you try to turn.
  // The star's heat on the screen: its edges reddening as it builds, a flash as you burn up.
  sunFlash = Math.max(0, sunFlash - dt * 0.8)
  { const sv = $('#sunveil'), o = IN_SYSTEM ? Math.max(Math.pow(sunHeat, 1.6) * 0.6, sunFlash) : 0; sv.style.opacity = o.toFixed(3); sv.classList.toggle('flash', sunFlash > 0.02) }
  const bn = $('#burn')
  const fighting = player.burning && Math.abs(player.steerWant) > 0.3
  // (Not in the air: HUNT's Shift is a throttle and steering stays free.)
  bn.style.display = player.burning && mode !== 'hunt' && !(mode === 'free' && freeAir) && !(mode === 'race' && race.isAir) ? 'block' : 'none'
  setCls(bn, fighting ? 'fight' : '')
  setHtml(bn, fighting ? 'RELEASE <b>SHIFT</b> TO TURN' : 'AFTERBURNER · <b>STEERING LOCKED</b>')
  // In a wake: the camera shakes with it.
  if (player.wake > 0.15) cam.trauma = Math.max(cam.trauma, player.wake * 0.45)
  // Drift charge levels: felt, not read — a thunk, a rumble and a camera nudge at each level.
  const lvl = player.drifting ? (player.drift >= 2 ? 2 : player.drift >= 0.9 ? 1 : 0) : 0
  if (lvl > driftLvl) { sound.driftLevel(lvl); input.rumble(0.35 + lvl * 0.2, 0.6, 110); cam.punch += 1.5 + lvl; shake(0.12 + lvl * 0.08) }
  driftLvl = lvl
  // (FREE ROAM's own hull, out of 300; none in ORBIT.)
  const hullPct = mode === 'free' ? (freeHull / FREE_HULL) * 100 : player.hull
  const hw = `${Math.max(0, hullPct).toFixed(1)}%`
  if (hullFill.style.width !== hw) hullFill.style.width = hw
  hullEl.classList.toggle('low', hullPct < 35)
  // (Only on a change: a style write every frame.)
  const hullDisp = mode === 'free' && system ? 'none' : ''
  if (hullEl.style.display !== hullDisp) hullEl.style.display = hullDisp
  flashT = Math.max(0, flashT - dt)
  flashEl.style.opacity = String(Math.min(1, flashT * 3))
  flashEl.style.transform = `translate(-50%, -50%) scale(${1 + (1.1 - flashT) * 0.15})`
  warnT = Math.max(0, warnT - dt)
  document.body.classList.toggle('warning', warnT > 0 || flashT > 0)
  warnEl.style.opacity = warnT > 0 ? String((warnEl.classList.contains('compact') && warnDur - warnT > 0.45 ? 1 : Math.sin(warnT * 14) > -0.3 ? 1 : 0.2) * Math.min(1, warnT)) : '0'
  // (The tip steps aside while a warning shows: they printed over each other — the critics.)
  document.body.classList.toggle('warning', warnT > 0)
  countT = Math.max(0, countT - dt)
  // (Standings and gaps wait for the green light: before it they listed 0.00 gaps in grid order.)
  document.body.classList.toggle('counting', mode === 'race' && race.countdown > 0)
  countEl.style.opacity = String(Math.min(1, countT * 2.5))
  countEl.style.transform = `translate(-50%, -50%) scale(${1 + (1 - countT) * 0.35})`

  if (mode === 'race') {
    const me = race.racers[0]
    if (slow && resultsOpen && !overEl.classList.contains('hide')) renderResults()
    if (slow) {
      // The order shown, with hysteresis: a racer moves up past the one shown above it only once it is 0.15 s ahead or has
      // held it 0.4 s (finishers at once). Side by side at Mach 25 the field is within 0.3 s, and POS read 10 → 6 → 3 in a
      // quarter of a second, the board reshuffling every frame — the art critic, round 3. (The race's places are untouched.)
      if (race.racers.some((r) => r.place < 1)) dispOrder.length = 0
      else if (dispOrder.length !== race.racers.length || race.countdown > 0) { dispOrder.length = 0; dispOrder.push(...race.racers); dispOrder.sort((a, b) => a.place - b.place); upT.clear() }
      else for (let k = 0; k < dispOrder.length - 1; k++) {
        const a = dispOrder[k], b = dispOrder[k + 1]
        if (b.place < a.place) {
          const t = (upT.get(b) ?? 0) + 0.1
          if (a.finished || b.finished || (race.progress(b) - race.progress(a)) / Math.max(800, player.speed) > 0.15 || t >= 0.4) { dispOrder[k] = b; dispOrder[k + 1] = a; upT.delete(b) } else upT.set(b, t)
        } else upT.delete(b)
      }
      // (And the POS digit held 0.6 s a change at least: at the orbit's start it still read 9 → 10 → 9 → 8 → 7 in 0.6 s.)
      const myNow = dispOrder.length ? dispOrder.indexOf(me) + 1 : me.place
      if (myNow !== posShown && (race.clock - posShownT >= 0.6 || race.clock < posShownT || race.countdown > 0 || me.finished)) { posShown = myNow; posShownT = race.clock }
      const myShown = posShown || myNow
      setHtml($('#r-pos'), `${myShown}<small>/${race.racers.length}</small>`)
      // An overtake is an event: P3 → P2 pops (held a moment, so a jostle doesn't spam it), the box flashes.
      // (Only once the new place has held 0.9 s: side by side with a rival, P2/P3 swapped every few
      // frames and the label never left the screen.)
      if (race.countdown > 0) { lastPlace = 0; posHold = 0 }
      else if (lastPlace === 0) lastPlace = myShown
      else if (me.finished || myShown === lastPlace) posHold = 0
      else {
        // (The place has moved again under its line: the line goes at once — "▲ UP TO P1" stayed up beside POS 2 after a
        //  swap back: the UI critic, round 3.)
        document.querySelectorAll('#pops .posmsg').forEach((e) => e.remove())
        if ((posHold += 0.1) >= 0.9) {
        // (Said as where you are now — "P2 → P1" read backwards at a glance beside the POS box: the UI critic.)
        // (With a subject: under a friend's chat line "▲ UP TO P1" read as theirs — the UI critic, round 2. White, only the
        //  arrow coloured: in mint it still read as a friend's line — round 3.)
        pop(myShown < lastPlace ? `▲ YOU'RE UP TO P${myShown}` : `▼ YOU'RE DOWN TO P${myShown}`, `posmsg ${myShown < lastPlace ? 'up' : 'down'}`); if (myShown < lastPlace) sound.chime(1, false)
        { const d = $('#pops').firstElementChild as HTMLElement | null; if (d) d.innerHTML = `<b>${myShown < lastPlace ? '▲' : '▼'}</b> YOU'RE ${myShown < lastPlace ? 'UP' : 'DOWN'} TO P${myShown}` }
        const box = $('#r-pos').parentElement!
        box.classList.remove('gain', 'lose'); void box.offsetWidth; box.classList.add(myShown < lastPlace ? 'gain' : 'lose')
        lastPlace = myShown; posHold = 0
        }
      }
      setHtml($('#r-lap'), `${(race.toGo(me) / 1000).toFixed(1)}<small> KM</small>`)
      setText($('#r-pen'), '')
      // Rows built once; each tick only changes text that actually changed (no innerHTML re-parse,
      // no style recalc of the whole panel).
      // (Places are 0 until the race has ticked once: nothing to list yet.)
      if (dispOrder.length) dispOrder.forEach((r, k) => (standRows[k] = r))
      else for (const r of race.racers) if (r.place >= 1) standRows[r.place - 1] = r
      const top = standRows[0], lead = top ? race.progress(top) : 0
      // Ten rows at most: with a bigger field, the top three and the six around you.
      const N = race.racers.length, myP = myShown
      let shown = 0, prevGap = 0, lastK = -1, jumps = 0
      // (Racing: five rows — the leader, the two ahead of you, you, the one behind; the top five while you're in it. The
      //  ten-row board at ~11 px said your place a fourth way — the UI critic; the user's pick, 2026-12-29. The whole
      //  field again once anyone has finished.)
      const slim = !me.finished && !(top && top.finished), pick = (k: number) => (myP <= 4 ? k < 5 : k === 0 || (k >= myP - 3 && k <= myP))
      for (let k = 0; top && k < N && shown < standEls.length; k++) {
        if (!standRows[k]) continue
        if (slim ? !pick(k) : N > standEls.length && k >= 3 && Math.abs(k + 1 - myP) > 3 && !(myP <= 7 && k < 10)) continue
        const r = standRows[k], row = standEls[shown++]
        row.el.style.display = ''
        const jump = lastK >= 0 && k > lastK + 1; lastK = k; if (jump) jumps++
        // (Never under the row above, never negative: the order shown lags the true one by its hysteresis, and against a
        //  shown top that wasn't leading the gaps read "+-0.83" and out of order — the art critic, round 3b.)
        let gs = ''
        if (!(r.buried !== undefined || r.finished || top.finished || r === top)) { prevGap = Math.max(prevGap, (lead - race.progress(r)) / Math.max(800, player.speed)); gs = `+${prevGap.toFixed(2)}` }
        const gap = r.buried !== undefined ? caughtWord() : r.finished ? (r === top ? 'WINNER ' : '') + fmtLap(r.finishTime) : top.finished ? `${(race.toGo(r) / 1000).toFixed(1)} KM` : r === top ? 'LEADER' : gs
        // (A figure space before 1-9: the names line up with rank 10's.)
        // (A finisher's own place, shared on a tie: the card said 7= / 7= while this list ranked the pair 7 and 8.)
        const pl = r.finished && r.buried === undefined && !race.isAir ? `${placeOf(r)}${tiedOf(r) ? '=' : ''}` : String(k + 1)
        const name = `${pl.padStart(2, '\u2007')}\u00a0\u00a0${r.name}`
        // (Yours highlighted — only yours: in a party every player is non-AI, and the whole board lit up.)
        if (row.who !== r || row.c !== r.color) { row.who = r; row.c = r.color; row.el.className = r === race.racers[0] ? 'me' : r.pilot ? 'pilot' : ''; row.el.style.setProperty('--c', hex(r.color)) }
        if (row.name.textContent !== name) row.name.textContent = name
        if (row.gap.textContent !== gap) row.gap.textContent = gap
        // (After the class reset above: a gap in the ranks opens a small space.)
        if (row.el.classList.contains('jump') !== jump) row.el.classList.toggle('jump', jump)
      }
      for (let k = shown; k < standEls.length; k++) standEls[k].el.style.display = 'none'
      // (The ahead/behind line just under the board, however many rows it has — at a fixed 228 px it floated ~130 px
      //  below the five-row board: the critic.)
      { const h = slim ? shown * 27 + jumps * 8 - 6 : 228; if (h !== gapsTop) { gapsTop = h; gapsEl.style.top = `calc(var(--edge-y, 4vh) + ${h}px)` } }
      // Who is just ahead and just behind, in seconds at your speed.
      const ahead = standRows[myP - 2], behind = standRows[myP]
      // (The standings' own divisor: below ~Mach 2.3 the two read the same gap up to 2.7× apart.)
      const sec = (a: Racer, b: Racer) => ((race.progress(a) - race.progress(b)) / Math.max(800, player.speed)).toFixed(2)
      // (A rival already finished: its progress is a finisher's sort key, not a distance — "+105578565.55".)
      // (In words, no signs: "▼ KESHAV −0.01" beside the board's "KESHAV +0.01" was one gap with two signs, and ▲ ▼ in
      //  salmon also mean a place won or lost — the UI critic, round 2.)
      // (Names in a friend's own colour, rivals plain: the pill's cyan made a friend look like the other friend — round 3.)
      const gn = (x: Racer) => (x.pilot ? `<b style="color:${hex(x.color)}">${x.name}</b>` : x.name)
      setHtml($('#gap-a'), ahead && !me.finished ? `<span class="up">${gn(ahead)} ${ahead.finished ? 'FINISHED' : Math.abs(+sec(ahead, me)).toFixed(2) + ' AHEAD'}</span>` : '')
      // (AVALANCHE: a buried rival behind you is out — its sort key is no distance either.)
      setHtml($('#gap-b'), behind && !me.finished && behind.buried === undefined ? `<span class="dn">${gn(behind)} ${Math.abs(+sec(me, behind)).toFixed(2)} BEHIND</span>` : '')
    }
    // Section banners as you enter each (course 2), and a warning ~3 s before a hairpin.
    const kmIn = course.pz[me.idx] / 1000
    const secs = course.def.sections
    // (Not over a wreck: WRECKED, THE RUNOUT and R · REPAIR stacked on it.)
    while (secK < secs.length && kmIn >= secs[secK][0]) { if (kmIn - secs[secK][0] < 2 && !player.dead && !player.crashing) { flash(secs[secK][1], 'sect'); if (FLOOD) sound.thunder(4500 + Math.random() * 4000, Math.random() * 2 - 1, false, secK === secs.length - 1) } secK++ }
    // (The race's top speed: the player's own record only runs with its announcer, which a race turns off — the results
    //  read "TOP SPEED MACH 0.00".)
    if (race.state === 'racing' && !me.finished) runTop = Math.max(runTop, player.mach)
    if (race.state === 'racing' && me.idx > pinUntil) {
      const look = Math.min(course.n, me.idx + Math.round((player.speed * 3 + 300) / 40))
      for (let i = me.idx; i < look; i += 3) {
        // (1.25 km: the circuit's constant sweepers are not hairpins; Dry River's ~1 km ones are.)
        if (course.curv[i] > 1 / 1250) { if (player.mach > 3.2) warn('HAIRPIN', 'BRAKE · S'); pinUntil = i + 80; break }
      }
    }
    // (The clock reads to the millisecond — new every frame, and the race panel repainted with it: at the HUD's
    //  text rate; the final time at once.)
    if (txt || me.finished) setText($('#r-time'), fmtLap(me.finished ? me.finishTime : race.clock + me.penalty))
    OUI?.hud(me.passed, me.finished ? me.finishTime : race.clock + me.penalty, me.finished, gateRec)
    const [tx, tz] = course.tangent(me.idx)
    const along = player.vel.x * tx + player.vel.z * tz
    wrongT = race.state === 'racing' && !player.crashing && player.ghost <= 0 && along < -0.3 * player.speed && player.speed > 100 ? wrongT + dt : 0
    if (wrongT > 1.2 && warnT < 0.5) warn('WRONG WAY', 'TURN AROUND · R FOR THE LAST GATE')
    // (An ORBIT race: off the line in height too, and far wider — its rings are 5 km across and a curtain's fold
    //  hangs 6 km off it; past 2.6 km the autopilot itself was told it was off course.)
    // (RE-ENTRY: by the next ring's size — six of them, 3 km at the least: low down, where the arches are 840 m across, the
    //  orbit's 12 km gave no prompt 5–10 km off — the code critic.)
    const off3 = race.isAir ? Math.hypot(player.pos.x - course.px[me.idx], player.pos.z - course.pz[me.idx], (player.pos.y - course.py![me.idx]) * 0.7) : 0
    const nh = course.cps[Math.min(course.cps.length - 1, Math.max(0, me.next))]?.half ?? 2500
    const off = race.isAir
      ? course.def.air?.ringAt ? (off3 / Math.max(6 * nh, 3000)) * 2600 : off3 / 4.6
      : Math.hypot(player.pos.x - course.px[me.idx], player.pos.z - course.pz[me.idx])
    offT = off > 2600 && race.state === 'racing' && !player.crashing ? offT + dt : 0
    if (offT > 1 && warnT < 0.5) warn('OFF COURSE', 'R TO RETURN TO THE LAST GATE')
    // RE-ENTRY: the heat ahead, before the gauge moves — the point of no return was ~30 km before it did (the code critic):
    // coasting on from here for 8 s, would you overheat? The banner once at its onset, then the gauge says BRAKE till it
    // clears. (Was "over the speed the hottest air ahead holds even at": on from 4 s in for 17–34 s of every race, the perfect
    // pilot's too, and obeying it cost 9 s — the code critic, round 3. And not gated at 140 km: holding W through orbit you
    // are past the point of no return above it, and a pilot obeying the cue still overheated ~20 s — round 3b. In cold
    // air it's the heat you have: the autopilot never sees it.)
    if (course.def.air?.model) {
      const pk = race.state === 'racing' && !me.finished && !player.crashing ? race.heatPeak(me, 8) : 0
      heatPk = pk
      const was = heatAhead
      heatAhead = heatAhead ? pk > 0.75 : pk > 0.9 && !fc.brake
      if (heatAhead && !was && warnT < 0.5) warn('HEAT AHEAD', 'BRAKE NOW · COASTING ON, YOU OVERHEAT')
    }
    for (const el of enemyEls) el.style.display = 'none'
    // Rival tags.
    tagPlaced.length = 0
    {
      const v = visuals.get(ghostP)!
      project(proj.set(ghostP.pos.x, ghostP.pos.y + 4, ghostP.pos.z))
      const dist = ghostP.pos.distanceTo(camera.position)
      // (Online: not over the GO either — the ghost's tag sat on its G at the start.)
      const on = v.craft.root.visible && proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1 && dist > 25 && dist < 4000 && !(OUI && (race.state === 'grid' || countT > 0))
      ghostTag.style.display = on ? 'block' : 'none'
      if (on) moveTag(ghostTag, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
      // (Online: the ghost off the screen — behind you, beside — an arrow at the edge toward it, with its name.)
      if (OUI) {
        // (Within 8 km: further off, the split says it — an arrow at a ghost 30 km behind points at nothing.)
        const off = v.craft.root.visible && OUI.ghostName() !== null && race.state === 'racing' && !race.racers[0].finished && dist < 8000 && !(proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1)
        if (!off) OUI.edgeArrow(null)
        else {
          // (Behind the camera the projection turns over: the direction flips.)
          let dx = proj.z > 1 ? -proj.x : proj.x, dy = proj.z > 1 ? -proj.y : proj.y
          if (proj.z > 1 && Math.hypot(dx, dy) < 0.15) { dx = dx * 0.3; dy = -1 }
          const W2 = innerWidth / 2, H2 = innerHeight / 2, sx = dx * W2, sy = -dy * H2
          const k = Math.min((W2 - 70) / Math.max(1e-3, Math.abs(sx)), (H2 - 70) / Math.max(1e-3, Math.abs(sy)))
          let ex = W2 + sx * k, ey = H2 + sy * k
          const us = Math.min(innerWidth / 1600, innerHeight / 900)
          // (Along the bottom, never over the speed readout in its middle: beside it, on the ghost's side.)
          if (ey > innerHeight - 140 * us && Math.abs(ex - W2) < 330 * us) ex = W2 + (ex < W2 || (ex === W2 && dx <= 0) ? -1 : 1) * 350 * us
          // (Clear of the next gate's arrow when both point the same way — round a bend the ghost ahead and the gate mostly
          //  do, and the name chip sat on the gate's triangle — and of the map and standings in the top corners. The arrow
          //  with its chip is about 92 × 44 px.)
          if (gateArrowAt.on) {
            const gx = gateArrowAt.x, gy = gateArrowAt.y
            if (Math.abs(ex - W2) > W2 - 80) { if (Math.abs(ex - gx) < 64 && Math.abs(ey - gy) < 42) ey = gy + (ey >= gy ? 42 : -42) }
            else if (Math.abs(ey - gy) < 42 && Math.abs(ex - gx) < 66) ex = gx + (ex >= gx ? 66 : -66)
          }
          for (const el of [mini, standEl]) { const r = rectOf(el); if (r.width && ex + 46 > r.left - 8 && ex - 46 < r.right + 8 && ey + 24 > r.top - 8 && ey - 24 < r.bottom + 8) ey = r.bottom + 32 }
          ey = Math.min(innerHeight - 30, Math.max(30, ey))
          OUI.edgeArrow({ x: ex, y: ey, angle: (Math.atan2(sy, sx) * 180) / Math.PI, behind: proj.z > 1 })
        }
      }
    }
    for (const { r, d } of tagEls) {
      // (Racers out of this race show no tag.)
      if (!race.racers.includes(r)) { d.style.display = 'none'; continue }
      // (A party borrows racers: the tag follows whoever flies it — a friend's name, bolder, and seen from further.)
      const nm = r.pilot ? tagName(r) : r.name
      // (Keyed on the colour too: a party greys the rivals, and a tag kept its old colour.)
      if (d.dataset.n !== nm || d.dataset.c !== String(r.color)) { d.dataset.n = nm; d.dataset.c = String(r.color); d.querySelector('span')!.textContent = nm; d.style.setProperty('--c', hex(r.color)); d.classList.toggle('pilot', !!r.pilot) }
      setTagChat(d, r.pilot ? tagChat(r) : '')
      const dist = r.p.pos.distanceTo(camera.position)
      project(proj.set(r.p.pos.x, r.p.pos.y + 4, r.p.pos.z))
      // (A friend's from 8 m: just ahead and chatting, KESHAV had no tag at all at 25 — round 3.)
      const on = !r.p.dead && proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1 && dist > (r.pilot ? 8 : 25) && dist < (r.pilot ? 12000 : 4000)
      d.style.display = on ? 'block' : 'none'
      if (on) {
        moveTag(d, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
        // Far ahead (you, well behind): just a small faint chevron — a row of names across the middle of
        // the view hid the spires you were about to meet. Near the centre of the screen, fainter still.
        // (The class is set once, after the overlap pass below: set here too, it flipped twice a frame.)
        const far = dist > (r.pilot ? 5000 : 1200)
        tagPlaced.push({ d, x: (proj.x * 0.5 + 0.5) * innerWidth, y: (-proj.y * 0.5 + 0.5) * innerHeight, dist, far })
        const centre = Math.hypot(proj.x, proj.y * 1.6)
        // (Over the minimap a tag is all but gone: KESTREL's sat on the map — the UI critic, round 3.)
        const overMap = proj.x < -0.6 && proj.y > -0.1 ? 0.2 : 1
        d.style.opacity = (THREE.MathUtils.clamp(1.2 - dist / 8000, 0.45, 1) * (far ? 0.6 : 1) * overMap * THREE.MathUtils.lerp(0.45, 1, THREE.MathUtils.smoothstep(centre, 0.08, 0.3))).toFixed(2)
      }
    }
    // Bunched up (at a gate, in the pack far ahead): the nearest keeps its name, any tag overlapping a
    // nearer one shrinks to its chevron — a clump of names read as nothing.
    tagPlaced.sort((a, b) => a.dist - b.dist)
    for (let i = 0; i < tagPlaced.length; i++) {
      const t = tagPlaced[i]
      let hidden = false
      for (let j = 0; j < i; j++) if (!tagPlaced[j].stacked && Math.abs(tagPlaced[j].x - t.x) < 70 && Math.abs(tagPlaced[j].y - t.y) < 18) { hidden = true; break }
      t.stacked = hidden
      const far = t.far || hidden
      if (t.d.classList.contains('far') !== far) t.d.classList.toggle('far', far)
    }
    const c = course.cps[Math.min(me.next, course.cps.length - 1)]
    // The next gate: a diamond on it when on screen (with distance), the edge arrow when not.
    project(proj.set(c.x, gateY(c), c.z))
    const gm = $('#gmark')
    const gd = Math.hypot(c.x - player.pos.x, c.z - player.pos.z)
    // (RE-ENTRY's finish inside its last 4 km: no diamond — it sat on the runway's threshold, the arch already the target.)
    const gon = !me.finished && proj.z < 1 && Math.abs(proj.x) < 0.95 && Math.abs(proj.y) < 0.95 && gd > 150 && !(course.def.air?.model && me.next === race.K - 1 && gd < 4000)
    gm.style.display = gon ? 'block' : 'none'
    // …and the gate after it, smaller and fainter: where the next turn goes.
    const c2 = course.cps[Math.min(me.next + 1, course.cps.length - 1)]
    project(proj.set(c2.x, gateY(c2), c2.z))
    const g2 = $('#gmark2')
    const g2on = !me.finished && me.next + 1 < course.cps.length && proj.z < 1 && Math.abs(proj.x) < 0.95 && Math.abs(proj.y) < 0.95
    g2.style.display = g2on ? 'block' : 'none'
    if (g2on) moveTo(g2, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
    // The next gate's own position again, for its diamond and the edge arrow: proj held the gate after it
    // by here, so since the second marker came in (5c8858a) the diamond and its label sat on the gate after
    // next, and the arrow pointed there.
    project(proj.set(c.x, gateY(c), c.z))
    if (gon) {
      moveTo(gm, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
      gm.classList.toggle('fin', me.next === 0 || me.next === race.K - 1)
      const gt = gm.querySelector('.t')!
      if (txt || !gt.textContent) setText(gt, `${me.next === 0 ? 'START' : me.next === race.K - 1 ? 'FINISH' : 'GATE ' + me.next} · ${gd < 1000 ? Math.round(gd) + ' M' : (gd / 1000).toFixed(1) + ' KM'}`)
    }
    arrowTo(proj, me.finished ? '' : `${me.next === 0 ? 'START' : me.next === race.K - 1 ? 'FINISH' : 'GATE ' + me.next} · ${(Math.hypot(c.x - player.pos.x, c.z - player.pos.z) / 1000).toFixed(1)} KM`)
    lockEl.style.display = 'none'
    // An ORBIT race: the next curtain's fold not yet taken — a pulsing bar where the line crosses it, within ~60 km
    // (the fold was a soft band on a wide sheet: nobody could tell where the boost was).
    const fm = $('#foldmark')
    let fon = false
    if (airTrack && !me.finished) for (const cu of airTrack.curtains) {
      if (cu.i <= me.idx || cu.i - me.idx > 60000 / 40 || me.foldLast === airTrack.curtains.indexOf(cu)) continue
      project(proj.set(cu.x, cu.hf, cu.z))
      fon = proj.z < 1 && Math.abs(proj.x) < 0.95 && Math.abs(proj.y) < 0.95
      if (fon) moveTo(fm, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
      break
    }
    fm.style.display = fon ? 'block' : 'none'
  } else if (mode === 'free') {
    friendTags()
    $('#gmark').style.display = 'none'
    $('#gmark2').style.display = 'none'
    lockEl.style.display = 'none'
    // The nearest crystal: an arrow at the screen's edge when it is out of view (a tester crossed three
    // worlds without finding one), gone in space and once you are close.
    if (!system && space.vac < 0.5) {
      const nc = shards.nearest(player.pos.x, player.pos.y, player.pos.z, tmp2)
      const nd = nc ? nc.distanceTo(player.pos) : 0
      // (A marked event takes the pointer while you're out of it — you asked for it — the crystal's back after.)
      const evD = wevents.marked && wevents.kind ? wevents.edgeDist(player.pos.x, player.pos.z) : 0
      if (evD > 1500) { project(proj.set(wevents.x, groundH(wevents.x, wevents.z) + 400, wevents.z)); arrowTo(proj, `${EVENT_WORD[wevents.kind!]} · ${(evD / 1000).toFixed(1)} KM`, 'event') }
      else if (nc && nd > 250) { project(proj.copy(nc)); arrowTo(proj, `CRYSTAL · ${nd < 1000 ? Math.round(nd) + ' M' : (nd / 1000).toFixed(1) + ' KM'}`, 'crystal') }
      else (arrowEl.style.display = arrowLbl.style.display = 'none')
    } else (arrowEl.style.display = arrowLbl.style.display = 'none')
    if (slow && system) {
      const nb = system.nearest(sysPos), nm = system.nearestMoon(sysPos), dc = sysPos.distanceTo(system.comet.pos)
      const comet = dc < Math.min(nb.alt, nm.alt), moon = !comet && nm.alt < nb.alt
      // (In the belt, it — unless something else is within a million km: a moon 4 million km off took the HUD.)
      const inBelt = beltDensity(sysPos) > 0.05 && Math.min(dc, nb.alt, nm.alt) > 1e9
      const name = inBelt ? 'THE BELT' : comet ? 'THE COMET' : moon ? MOONS[nm.j].name : nb.i >= 0 ? PLANETS[nb.i].name : 'THE STAR'
      const km = (comet ? dc : moon ? nm.alt - (nm.alt < 2e5 ? moonGround(nm.j, sysPos) : 0) : nb.alt) / 1000
      scoreNum.textContent = name
      if ($('#score .lab').textContent !== 'NEAREST') $('#score .lab').textContent = 'NEAREST'
      scoreSub.innerHTML = `${inBelt ? 'IN IT · ROCKS ALL ROUND, MIND THEM' : (km > 1e6 ? (km / 1e6).toFixed(2) + ' MILLION KM' : Math.round(km).toLocaleString('en') + ' KM') + ' ABOVE IT'}<br/>${jumpState === 'jump' ? '<b style="color:#9fd2ff">JUMPING</b> · STEERING LOCKED' : jumpState === 'spool' ? '<b style="color:#9fd2ff">JUMP DRIVE</b> · J OR S TO CANCEL' : flight.cruise > 0 ? '<b style="color:#9fd2ff">CRUISE</b>' : 'HOLD SHIFT TO CRUISE'} · ${comet ? (dc < 2e9 ? 'RIDING WITH IT' : 'IT CARRIES YOU WITHIN 2 MILLION KM') : moon ? `A MOON OF ${PLANETS[MOONS[nm.j].planet].name}` : nb.i >= 0 ? 'WITHIN 3,000 KM YOU ARE THERE' : `DON'T LINGER INSIDE ${(STAR_BURN / 1e6).toFixed(0)},000 KM`}<br/>${fmtTime(runTime)}`
    } else if (slow && arriving) {
      // Down from ORBIT: the world you are coming to, how high, what Shift does — not the crystal count.
      const alt = Math.max(0, player.pos.y - groundH(player.pos.x, player.pos.z)) / 1000
      setText(scoreNum, worldName())
      if ($('#score .lab').textContent !== 'ARRIVING') $('#score .lab').textContent = 'ARRIVING'
      scoreSub.innerHTML = `${Math.round(alt).toLocaleString('en')} KM ABOVE IT<br/>${flight.cruise > 0 ? '<b style="color:#9fd2ff">DESCENDING</b> · HOLD SHIFT TO DESCEND FASTER' : 'HOLD SHIFT TO DESCEND'}<br/>${fmtTime(runTime)}`
    } else if (slow) {
      if ($('#score .lab').textContent !== 'CRYSTALS') $('#score .lab').textContent = 'CRYSTALS'
      scoreNum.textContent = String(shards.taken)
      const alt = Math.max(0, Math.round(player.pos.y - groundH(player.pos.x, player.pos.z)))
      const altTxt = alt < 10000 ? `${alt} M` : `${(alt / 1000).toFixed(alt < 100000 ? 1 : 0)} KM`
      const zone = alt > 80000 ? '<b style="color:#9fd2ff">IN SPACE</b>' : alt > 25000 ? '<b style="color:#9fd2ff">EDGE OF SPACE</b>' : freeAir ? '<b>FLYING</b>' : ''
      // (How to lift off is the controls card's and a tip's, not a readout line — the designer's pass.)
      scoreSub.innerHTML = `ALL TIME ${shards.total}<br/>${zone ? zone + '<br/>' : ''}ALT ${altTxt}${freeAir ? iceTxt() : ''} · ${fmtTime(runTime)}`
    }
    // PULL UP from the time to impact (under 2 s at this sink rate), not the height — and only for a
    // descent that would hurt (sinking faster than ~150 m/s): a glide down at Mach 6 is a landing, a dive
    // from 2 km at Mach 4 is a warning already.
    if (!system && freeAir && !player.dead) {
      const sink = -flight.vel.y, al = $('#align')
      // (Not while the automatic glide flies you: it never wrecks — see freeGround — and arriving from ORBIT
      //  the warning lit up on every pass over a ridge with nothing to do about it.)
      if (sink > 150 && flight.agl / sink < 2 && freeGhost <= 0 && !freeAuto) { al.style.display = 'block'; al.textContent = 'PULL UP · SPACE'; al.className = 'bad' }
      else if (al.textContent?.startsWith('PULL UP')) al.style.display = 'none'
    }
  } else if (mode === 'hunt') {
    if (pvpOn()) friendTags(); else for (const { d } of tagEls) d.style.display = 'none'
    $('#gmark').style.display = 'none'
    $('#gmark2').style.display = 'none'
    setText(scoreNum, String(score))
    // (A party dogfight: kills and deaths, not waves.)
    if (pvpOn()) { if (txt) setHtml(scoreSub, `KILLS · DEATHS<br/>${pvpKills.get(net!.mySlot) ?? 0} · ${pvpDeaths.get(net!.mySlot) ?? 0}`) }
    else if (txt) setHtml(scoreSub, `${chain > 1 ? `<b style="color:#ffd23a">CHAIN ×${chain.toFixed(2)}</b><br/>` : ''}WAVE ${Math.min(huntWave, HUNT_WAVES.length)} / ${HUNT_WAVES.length} · ${kills} DOWN<br/>ALT ${flight.agl < 10000 ? Math.round(flight.agl) + ' M' : (flight.agl / 1000).toFixed(1) + ' KM'}${iceTxt()} · ${fmtTime(runTime)}`)
    // The HUNT HUD: bars and pips, not text.
    // (The bars scale: a width change re-laid out and repainted each with its glow every frame.)
    ;($('#hhud .en i') as HTMLElement).style.transform = `scaleX(${(flight.energy / 100).toFixed(3)})`
    const ht = $('#hhud .ht'); (ht.firstElementChild as HTMLElement).style.transform = `scaleX(${cannon.lockout > 0 ? 1 : (cannon.heat / 3).toFixed(3)})`
    ht.classList.toggle('hot', cannon.lockout > 0 || cannon.heat > 2.2); $('#hhud .vent').classList.toggle('on', cannon.lockout > 0)
    const pipBox = $('#hhud .pips')
    if (pipBox.childElementCount !== 6) pipBox.innerHTML = '<i></i>'.repeat(6)
    for (let i = 0; i < 6; i++) { const e = pipBox.children[i] as HTMLElement; e.classList.toggle('on', i < missiles.rack); e.classList.toggle('lock', i < missiles.locks.length) }
    const lives = $('#craftlives')
    if (lives.childElementCount !== 3) lives.innerHTML = '<i></i>'.repeat(3)
    for (let i = 0; i < 3; i++) (lives.children[i] as HTMLElement).classList.toggle('gone', i >= craftLeft)
    rings.draw(time)
    // Flight marks: the aim ring, the velocity cross, the next ring.
    const place = (el: HTMLElement, v: THREE.Vector3) => {
      project(proj.copy(v))
      const on = proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1 && !player.dead
      el.style.display = on ? 'block' : 'none'
      if (on) moveTo(el, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
      return on
    }
    // The aim ring: where the keys are taking the nose.
    place($('#aimring'), tmp2.copy(flight.pos).addScaledVector(flight.aim, 600))
    // (The flight HUD draws its own flight-path marker: the cross off while it shows.)
    if (flight.vel.lengthSq() > 1 && !settings.fhud) place($('#velmark'), tmp2.copy(flight.vel).normalize().multiplyScalar(600).add(flight.pos))
    else if (settings.fhud) $('#velmark').style.display = 'none'
    const nr = rings.items[rings.next]
    const gmEl = $('#gmark')
    if (nr) {
      tmp2.set(nr.x, nr.y, nr.z)
      const dist = tmp2.distanceTo(flight.pos)
      if (place(gmEl, tmp2)) { const t = gmEl.querySelector('.t')!; if (txt || !t.textContent) setText(t, `RING ${rings.next + 1} · ${(dist / 1000).toFixed(1)} KM`); (arrowEl.style.display = arrowLbl.style.display = 'none') }
      else { project(proj.copy(tmp2)); arrowTo(proj, `RING ${rings.next + 1} · ${(dist / 1000).toFixed(1)} KM`) }
    } else gmEl.style.display = 'none'
    // Enemy markers: a chevron over each on screen (gold for runners), the nearest runner off screen.
    let ei = 0
    let nearRun: THREE.Vector3 | null = null
    let nearD = Infinity
    for (const d of darts.list) {
      if (!d.alive) continue
      const dist = d.pos.distanceTo(player.pos)
      if (dist < nearD) { nearD = dist; nearRun = d.pos }
      project(proj.copy(d.pos))
      if (proj.z >= 1 || Math.abs(proj.x) > 1 || Math.abs(proj.y) > 1 || ei >= enemyEls.length) continue
      const el = enemyEls[ei]
      const wasOn = el.style.display === 'block' && enemyWho[ei] === d
      enemyWho[ei] = d
      el.style.display = 'block'
      enemyX[ei] = (proj.x * 0.5 + 0.5) * innerWidth; enemyY[ei] = (-proj.y * 0.5 + 0.5) * innerHeight - 8
      moveTag(el, enemyX[ei], enemyY[ei]); ei++
      const locked = missiles.locks.includes(d)
      el.classList.toggle('run', locked)
      // (Its distance at the HUD's text rate; a lock, or a tag just shown or now on another dart, at once.)
      if (txt || !wasOn || locked !== el.firstElementChild!.textContent!.startsWith('LOCK')) setText(el.firstElementChild!, `${locked ? 'LOCK · ' : ''}${d.kind === 'dart' ? '' : d.kind.toUpperCase() + ' '}${dist < 1000 ? Math.round(dist) + ' M' : (dist / 1000).toFixed(1) + ' KM'}`)
    }
    if (nearRun) { project(proj.copy(nearRun)); if (proj.z < 1 && Math.abs(proj.x) < 1 && Math.abs(proj.y) < 1) nearRun = null }
    // The pipper: where to put the nose so the cannon meets the target near it.
    const pip = $('#pipper'), nt = noseTarget()
    if (nt && !player.dead) {
      const r = tmp3.subVectors(nt.pos, flight.pos), v = tmp2.subVectors(nt.vel, flight.vel)
      const tt = interceptT(r, v, CANNON.speed)
      if (Number.isFinite(tt)) {
        tmp2.copy(nt.pos).addScaledVector(nt.vel, tt).addScaledVector(flight.vel, -tt)
        project(proj.copy(tmp2))
        pip.style.display = proj.z < 1 ? 'block' : 'none'
        moveTo(pip, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight)
        // Red: the nose is close enough that the cannon's assist puts the rounds on it — fire.
        pip.classList.toggle('hot', tmp2.sub(flight.pos).angleTo(flight.fwd) < (CANNON.assistDeg * Math.PI) / 180)
      } else pip.style.display = 'none'
    } else pip.style.display = 'none'
    // Low and sinking fast: PULL UP.
    const al = $('#align')
    if (flight.sinking && !player.dead) { al.style.display = 'block'; al.textContent = 'PULL UP · SPACE'; al.className = 'bad' }
    else if (al.textContent?.startsWith('PULL UP')) al.style.display = 'none'
    // Locked by an interceptor: a red bar that fills, top centre.
    const lw = $('#lockwarn')
    lw.style.display = darts.lockWarn > 0.05 && !player.dead ? 'block' : 'none'
    if (darts.lockWarn > 0.05) (lw.firstElementChild as HTMLElement).style.transform = `scaleX(${Math.min(1, darts.lockWarn).toFixed(3)})`
    // The paint box while painting.
    const pb = $('#paintbox')
    pb.style.display = missiles.painting && !player.dead ? 'block' : 'none'
    if (missiles.painting) { project(proj.copy(flight.pos).addScaledVector(flight.fwd, 1000)); moveTo(pb, (proj.x * 0.5 + 0.5) * innerWidth, (-proj.y * 0.5 + 0.5) * innerHeight) }
    // Overlapping tags: the later one hides its text (only its chevron stays).
    for (let i = 0; i < ei; i++) {
      const A = enemyEls[i]; let hide = false
      for (let j = 0; j < i; j++) if (Math.abs(enemyX[i] - enemyX[j]) < 70 && Math.abs(enemyY[i] - enemyY[j]) < 18) { hide = true; break }
      ;(A.firstElementChild as HTMLElement).style.visibility = hide ? 'hidden' : ''
    }
    for (; ei < enemyEls.length; ei++) enemyEls[ei].style.display = 'none'
    const t = combat.lockTarget
    if (t && !player.dead) {
      project(proj.copy(t.pos))
      if (proj.z < 1 && Math.abs(proj.x) < 1.1 && Math.abs(proj.y) < 1.1) {
        const wob = (1 - combat.lockProgress * 0.6) * (4 + m * 2)
        const x = (proj.x * 0.5 + 0.5) * innerWidth + Math.sin(time * 31) * wob
        const y = (-proj.y * 0.5 + 0.5) * innerHeight + Math.cos(time * 27) * wob
        lockEl.style.display = 'block'
        moveTo(lockEl, x, y)
        lockEl.style.setProperty('--s', String(1.7 - combat.lockProgress * 0.9))
        lockEl.classList.toggle('locked', combat.locked)
        const lt = lockEl.querySelector('.t')!
        if (txt || combat.locked || !lt.textContent || lt.textContent.startsWith('L') || lt.textContent.startsWith('C')) setText(lt, combat.locked ? (t.kind === 'core' ? 'CORE · LOCKED' : 'LOCKED') : `${(t.pos.distanceTo(player.pos) / 1000).toFixed(1)} KM`)
      } else lockEl.style.display = 'none'
    } else lockEl.style.display = 'none'
    if (nearRun && !player.dead) {
      project(proj.copy(nearRun))
      arrowTo(proj, `ENEMY ${nearD < 1000 ? Math.round(nearD) + ' M' : (nearD / 1000).toFixed(1) + ' KM'}`)
    } else if (!rings.items.length) (arrowEl.style.display = arrowLbl.style.display = 'none')
  }
  if (debugEl.style.display === 'block' && slow) {
    const i = renderer.info
    debugEl.textContent = `${fps.toFixed(0)} fps  ${lastMs.toFixed(1)} ms\n${BROWSER_INFO}\ncalls ${i.render.calls}  tris ${(i.render.triangles / 1000).toFixed(0)}k\ntier ${tier} (${tierName})  scale ${renderScale.toFixed(2)}  dyn ${dynScale.toFixed(2)}  pr ${pixelRatio().toFixed(2)}\ncap ${frameCap() ? Math.round(1000 / frameCap()) : 'max'}  mach ${m.toFixed(2)}  agl ${player.agl.toFixed(1)}  air ${player.airborne}\nslip ${(player.slip * 57.3).toFixed(0)}°  yaw ${player.yawRate.toFixed(2)}  drift ${player.drift.toFixed(2)}  spin ${player.spin.toFixed(1)}\nparticles ${fx.glow.count}+${fx.smoke.count}`
  }
}

/** The HUD's ice readout (flying): nothing when clear, then the percent — blue, red once it freezes. */
function iceTxt(): string {
  if (flight.ice < 0.03) return ''
  const col = flight.frozen ? '#ff6a5a' : flight.ice > 0.55 ? '#bfe6ff' : '#9fd2ff'
  return ` · <b style="color:${col}">${flight.frozen ? (flight.frozen === 1 ? 'PITCH' : 'TURN') + ' FROZEN' : 'ICE ' + Math.round(flight.ice * 100) + '%'}</b>`
}
/** The edge arrow toward a projected point when it is off screen. */
function arrowTo(p: THREE.Vector3, label: string, kind = ''): void {
  // (A kind for its colour: FREE ROAM's crystal pointer was red, which means enemy everywhere else.)
  if (arrowEl.dataset.k !== kind) { arrowEl.dataset.k = kind; arrowLbl.dataset.k = kind }
  const behind = p.z > 1
  let x = p.x, y = p.y
  if (behind) { x = -x; y = -y }
  const on = !behind && Math.abs(x) < 0.9 && Math.abs(y) < 0.9
  if (on || !label) { arrowEl.style.display = 'none'; arrowLbl.style.display = 'none'; gateArrowAt.on = false; return }
  let a = Math.atan2(y, x)
  // (Never down on the speed readout: a target below and behind clamped it to the bottom centre, over the MACH number —
  //  FREE ROAM climbing, 36 of 40 samples: the bug hunt. Pointing that way it moves out to the lower corners.)
  const lowMid = 0.32
  if (Math.sin(a) < -0.5 && Math.abs(Math.cos(a)) < lowMid) a = Math.atan2(Math.sin(a), Math.cos(a) >= 0 ? lowMid : -lowMid)
  const ex = Math.cos(a) * 0.86, ey = Math.sin(a) * 0.8
  arrowEl.style.display = 'block'
  moveTo(arrowEl, (ex * 0.5 + 0.5) * innerWidth - 14, (-ey * 0.5 + 0.5) * innerHeight - 13, ` rotate(${(Math.PI / 2 - a).toFixed(3)}rad)`)
  // The label stays level (it turned with the arrow: vertical text down the screen edges), just inside
  // the arrow toward the middle, and out of the map and standings' boxes.
  const wasOn = arrowLbl.style.display === 'block'
  arrowLbl.style.display = 'block'
  // (Measured only when the text changes: a size read after this frame's style writes forced a layout
  // every frame — cheap in Chrome, not in Firefox. Rewritten at the HUD's text rate, or at once when it
  // first shows.)
  if (arrowLbl.textContent !== label && (hudTxt || !wasOn)) { arrowLbl.textContent = label; arrowLblW = arrowLbl.offsetWidth }
  const lw = arrowLblW || 120, lh = 14
  const px = (ex * 0.5 + 0.5) * innerWidth, py = (-ey * 0.5 + 0.5) * innerHeight
  gateArrowAt.on = true; gateArrowAt.x = px; gateArrowAt.y = py
  // (Stepped in by half its own width: at the right edge it sat under its own arrow.)
  let lx = px - Math.cos(a) * (lw / 2 + 34) - lw / 2, ly = py + Math.sin(a) * 36 - lh / 2
  lx = Math.min(innerWidth - lw - 16, Math.max(16, lx)); ly = Math.min(innerHeight - lh - 16, Math.max(16, ly))
  for (const el of [mini, standEl]) {
    const r = rectOf(el)
    if (r.width && lx < r.right + 8 && lx + lw > r.left - 8 && ly < r.bottom + 8 && ly + lh > r.top - 8) ly = r.bottom + 12
  }
  // (Nor on the speed readout or the controls card down below: placed back toward the middle from a clamped arrow, it clipped
  //  the MACH number's last digit — the bug hunt, round 2. Lifted over them.)
  for (const el of [machNum.parentElement!, hintsEl]) {
    const r = rectOf(el)
    if (r.width && lx < r.right + 8 && lx + lw > r.left - 8 && ly < r.bottom + 8 && ly + lh > r.top - 8) ly = r.top - lh - 12
  }
  moveTo(arrowLbl, lx, ly)
}

// Map (top left): a wide top-down window of the course — 1.5 km behind you to 7 km ahead, the line
// running left to right — with the track as a band of its real width, every spire to scale, gate bars,
// rivals and you; along the bottom, the whole sprint as a strip with everyone on it.
// HUD boxes read every frame (the map's blit, the arrow label's dodge): cached, dropped when one resizes
// or the window does — a read each frame forced a layout after the frame's style writes.
const rectCache = new Map<Element, DOMRect>()
function rectOf(el: Element): DOMRect {
  let r = rectCache.get(el)
  if (!r) { r = el.getBoundingClientRect(); rectCache.set(el, r) }
  return r
}
let arrowLblW = 0
/** Where the gate arrow is on screen (CSS px): the online ghost's edge arrow keeps clear of it. */
const gateArrowAt = { on: false, x: 0, y: 0 }
{
  const drop = () => rectCache.clear()
  addEventListener('resize', drop)
  const ro = new ResizeObserver(drop)
  ro.observe(mini); ro.observe(standEl)
}
const MW = mini.width, MH = mini.height
const MAP_H = MH - 56
// (An ORBIT race: 50 km behind to 330 km ahead — ~35 s at its speeds, as the ground's window is.)
let WIN_BACK = course.def.air ? 50000 : 1500, WIN_AHEAD = course.def.air ? 330000 : 7000
const mk = (MAP_H - 24) / (WIN_BACK + WIN_AHEAD)
const mapView = { cx: 0, cz: 0, kk: mk, ang: 0, fx: 0, fz: 1, init: false }
/** The map's drawing — track lines, spires, gates, racers, your arrow, the panel and strip — on the GPU
 *  (src/minimap.ts): the 2D canvas it replaced was the HUD's costliest repaint. #mini stays as its box. */
const miniGL = new MiniMapGL(course, MW, MH, MAP_H, course.rocks.length + course.cps.length * 3 + 64)
const mapCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 30000)
mapCam.up.set(0, 0, 1) // screen up = +z (the way the course runs), screen right = −x (your right)
const mapRT = new THREE.WebGLRenderTarget((MW - 16) >> 1, MAP_H >> 1, { type: THREE.HalfFloatType })
// The map camera sees layer 1 only: terrain, mesas, rocks, the course's solid parts and the sun —
// no sky, particles, ships, trails or additive glow (a cheap render, not a second frame).
mapCam.layers.set(1)
let mapLayersSet = false
const mapQuad = new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: { tMap: { value: mapRT.texture } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tMap; varying vec2 vUv;
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb;
      if (any(isnan(c))) c = vec3(0.3);
      c = aces(c * 0.85);
      // A touch darker and cooler than the view, so the icons on it read.
      c = mix(c, c * vec3(0.8, 0.85, 0.95), 0.35);
      c = mix(c * 12.92, 1.055 * pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
}))
// AVALANCHE: the rear-view mirror — a camera at your view looking back up the course, drawn small under #mirror while
// the snow is within 6 km. It sees layer 3: what the map sees (terrain, mesas, the course's solid parts), the sky and
// the cloud — no ships (specks at that size, ~10 draw calls each). Drawn on odd frames (the minimap has the even
// ones), shown every frame: a cheap render, not a second frame.
const mirRT = new THREE.WebGLRenderTarget(440, 122, { type: THREE.HalfFloatType })
const mirCam = new THREE.PerspectiveCamera(30, 440 / 122, 2, 60000)
mirCam.layers.set(3)
let mirLayersSet = false
const mirQuad = new FullScreenQuad(new THREE.ShaderMaterial({
  uniforms: { tMap: { value: mirRT.texture }, uExp: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = vec2(1.0 - uv.x, uv.y); gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tMap; uniform float uExp; varying vec2 vUv;
    vec3 aces(vec3 x) { return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
    void main() {
      vec3 c = texture2D(tMap, vUv).rgb;
      if (any(isnan(c))) c = vec3(0.3);
      // (The view's own exposure, then a little more contrast: at 0.9 the snow, the sky and the cloud all clipped
      //  to one white.)
      c = aces(c * uExp);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.45);
      c = mix(c * 12.92, 1.055 * pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
      gl_FragColor = vec4(c, 1.0);
    }`,
  depthTest: false,
  depthWrite: false,
}))
let mirOn = false
/** Tests (perf): the mirror on whatever the snow's distance. */
let mirForce = false
/** The mirror this frame (after the view is drawn). (Mirrored left-right, as a mirror is.) */
function renderMirror(force = false): void {
  const el = $('#mirror')
  // (Not in the photo finish: drawn into the frame, AVALANCHE's rear view sat over its head-on and strips.)
  el.classList.toggle('on', mirOn && !photo.on)
  if (!mirOn || !avalCloud || photo.on) { mirShown = false; return }
  if (!mirLayersSet) {
    mirLayersSet = true
    scene.traverse((o) => { if (o.layers.isEnabled(1)) o.layers.enable(3) })
    // (The sky's fill light too: without it the gate posts' shaded sides drew black.)
    world.sky.layers.enable(3); avalCloud.mesh.layers.enable(3); world.hemi.layers.enable(3); world.sunLight.layers.enable(3)
  }
  if (!force && (frameNo & 1) === 0 && mirShown) { blitMirror(el); return }
  // At the snow's front (400 m up its face), zoomed in the further off it is: a wall you watch come. (Looking level
  // back along your travel, it was a band at the top of the mirror.)
  const fs = race.aval?.s ?? 0, L = lineAt(course, fs, _mirL)
  const tx = L[0], tz = L[1]
  const gapM = race.arcOf(race.racers[0]) - fs
  mirCam.fov = THREE.MathUtils.lerp(30, 18, THREE.MathUtils.smoothstep(gapM, 2500, 5000)); mirCam.updateProjectionMatrix()
  mirCam.position.set(camera.position.x, camera.position.y + 6, camera.position.z)
  mirCam.lookAt(tx, groundH(tx, tz) + 400, tz)
  mirCam.updateMatrixWorld()
  // (The cloud's billboards turned and sorted for this camera: while the mirror shows, it is what sees them.)
  avalCloud.update(race.aval?.s ?? -1e9, mirCam, time, true, THREE.MathUtils.smoothstep(race.aval?.t ?? 0, 0, 3.5))
  renderer.setRenderTarget(mirRT)
  renderer.render(scene, mirCam)
  renderer.setRenderTarget(null)
  mirShown = true
  blitMirror(el)
}
const _mirL = [0, 0, 0, 0]
/** Whether the mirror's target holds a picture yet (since it last came on). */
let mirShown = false
function blitMirror(el: HTMLElement): void {
  ;(mirQuad.material as THREE.ShaderMaterial).uniforms.uExp.value = post.final.uniforms.uExposure.value
  const r = rectOf(el)
  const x = r.left + 2, w = r.width - 4, top = r.top + 2, h = r.height - 4
  const auto = renderer.autoClear
  renderer.autoClear = false
  renderer.setViewport(x, innerHeight - top - h, w, h)
  renderer.setScissor(x, innerHeight - top - h, w, h)
  renderer.setScissorTest(true)
  mirQuad.render(renderer)
  renderer.setScissorTest(false)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  renderer.autoClear = auto
}
const overEl = $('#over'), pauseEl = $('#pause')
/** The real top-down render under the map overlay: an orthographic camera straight down. */
function renderMap(): void {
  if (capClean) return
  // (Not behind the results: it is drawn into the 3D canvas, so CSS cannot hide it.)
  // (Nor while watching a party race from outside it: centred on your own parked craft, it showed nowhere.)
  // (Nor through a big wreck's wide shot: bigWreckCam.)
  if (mode !== 'race' || !mini.classList.contains('on') || !overEl.classList.contains('hide') || !pauseEl.classList.contains('hide') || avIntro || photo.on || netWatching || bigCamHud || replayOn) return
  mapViewStep()
  // (Not in an ORBIT race: the ground at that scale, from 4 km up, is nothing.)
  if (settings.map && !race.isAir) renderMapImage()
  drawMini()
}
function renderMapImage(): void {
  if (!mapLayersSet) {
    mapLayersSet = true
    for (const o of world.group.children) {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined
      // (Not the view's terrain rings: the map has its own ground — world.mapGround, on layer 1 alone.)
      // (Nor the cloud deck: CLOUD FOREST's cloud sea covered its map white.)
      if (o === world.sky || o === world.hills || o === world.deck || m?.uniforms?.uTile || world.isRing(o) || o === world.mapGround) continue
      o.layers.enable(1)
    }
    course.group.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined
      // (No glow on the map: the gates' light pillars drew a long stray line across it.)
      if (m && m.blending === THREE.AdditiveBlending) return
      o.layers.enable(1)
    })
  }
  // Redrawn evenly every other frame (cheap now), blitted every frame.
  if ((frameNo & 1) !== 0) { blitMap(); return }
  const kk = mapView.kk
  // World extents of the panel's map area (canvas px → metres), matching the overlay's mapping.
  // Heading-up: centred on the panel's centre point, screen-up along the line's direction.
  const halfX = (MW / 2 - 8) / kk, halfZ = MAP_H / 2 / kk
  mapCam.left = -halfX; mapCam.right = halfX
  mapCam.top = halfZ; mapCam.bottom = -halfZ
  mapCam.up.set(mapView.fx, 0, mapView.fz)
  // (Above the highest ground there is: AVALANCHE's ridges stand over 5 km, and at 4 km the map was cut off black.)
  mapCam.position.set(mapView.cx, MOUNTAIN ? 9000 : 4000, mapView.cz)
  world.mapGroundAt(mapView.cx, mapView.cz)
  mapCam.lookAt(mapView.cx, 0, mapView.cz)
  mapCam.updateProjectionMatrix()
  renderer.setRenderTarget(mapRT)
  renderer.clear()
  // (THUNDERHEAD: the map drawn unlit by the lightning — in a flash its ground went pale grey and the route vanished.)
  const fl = MOUND_U.uFlash.value, fli = storm ? storm.lightK : 0
  if (storm) { MOUND_U.uFlash.value = 0; storm.setLight(0) }
  MOUND_U.uMapView.value = 1
  renderer.render(scene, mapCam)
  MOUND_U.uMapView.value = 0
  if (storm) { MOUND_U.uFlash.value = fl; storm.setLight(fli) }
  renderer.setRenderTarget(null)
  blitMap()
}
function blitMap(): void {
  const r = rectOf(mini)
  const sx = r.width / MW
  const x = r.left + 8 * sx, w = (MW - 16) * sx, top = r.top + 8 * sx, h = MAP_H * sx
  const y = innerHeight - top - h
  const auto = renderer.autoClear
  renderer.autoClear = false
  renderer.setViewport(x, y, w, h)
  renderer.setScissor(x, y, w, h)
  renderer.setScissorTest(true)
  mapQuad.render(renderer)
  renderer.setScissorTest(false)
  renderer.setViewport(0, 0, innerWidth, innerHeight)
  renderer.autoClear = auto
}

// The map's colours, as the canvas drew them.
const MC = {
  // (THUNDERHEAD: near opaque — in a flash the glass went pale grey and the route's lines vanished in it.)
  panel: STORM ? rgba(12, 16, 15, 0.88) : rgba(12, 7, 5, 0.55), frame: rgba(255, 255, 255, 0.22), rock: rgba(255, 110, 60, 0.9), ring: rgba(0, 0, 0, 0.75), tree: rgba(255, 140, 40, 0.95),
  gateNext: rgbHex(0x5fe6ff), gateAfter: rgba(95, 230, 255, 0.45), gateFin: rgbHex(0xff7a1a), gate: rgba(255, 255, 255, 0.35),
  me: rgbHex(0xff6a1a), white: rgbHex(0xffffff), strip: rgba(255, 255, 255, 0.25), stripOn: rgbHex(0xff7a1a), tick: rgba(255, 255, 255, 0.45),
}
/** Each racer colour as RGBA, made once (racers are made anew each race). */
const rgbaOf = new Map<number, ReturnType<typeof rgbHex>>()
const racerRGBA = (c: number) => { let v = rgbaOf.get(c); if (!v) rgbaOf.set(c, v = rgbHex(c)); return v }
/** Where the map looks this frame. Heading-up, true top-down: screen-up is the line's direction just ahead
 *  (eased, so the map turns smoothly through bends — any course shape, loops included); your right-hand
 *  side is right. The window runs 1.5 km behind you to 7 km ahead. */
function mapViewStep(): void {
  const me = race.racers[0]
  const [t1x, t1z] = course.tangent(me.idx), [t2x, t2z] = course.tangent(Math.min(course.n - 1, me.idx + 30))
  const want = Math.atan2(t1x + t2x, t1z + t2z)
  if (!mapView.init) { mapView.ang = want; mapView.init = true }
  mapView.ang += Math.atan2(Math.sin(want - mapView.ang), Math.cos(want - mapView.ang)) * Math.min(1, lastMs / 1000 * 2.5)
  const fx = Math.sin(mapView.ang), fz = Math.cos(mapView.ang)
  // (RE-ENTRY: the window closing in as you come down — 380 km of it over the mesas showed nothing: the code critic.)
  if (course.def.air?.model) { const k = THREE.MathUtils.smoothstep(player.pos.y - groundH(player.pos.x, player.pos.z), 3000, 60000); WIN_BACK = THREE.MathUtils.lerp(2000, 50000, k); WIN_AHEAD = THREE.MathUtils.lerp(12000, 330000, k) }
  const ahead = (WIN_AHEAD - WIN_BACK) / 2
  mapView.cx = player.pos.x + fx * ahead; mapView.cz = player.pos.z + fz * ahead
  mapView.kk = course.def.air?.model ? (MAP_H - 24) / (WIN_BACK + WIN_AHEAD) : mk; mapView.fx = fx; mapView.fz = fz
}
/** The map's drawing this frame, on the GPU (src/minimap.ts), in its old canvas's order: the panel, the
 *  track's edges and centre line, the spires (a thin ring round each: the render shows the rock, the ring
 *  makes it pop at this size), the gate bars, the rivals, you; along the bottom, the whole sprint as a strip
 *  with everyone on it. */
/** A mountain course's serac steps for the map: each lip an orange chevron across the track (±1.3 gate halves),
 *  pointing downhill — the jumps' colour, as on the menu card. (Black and as wide as the floor, they spanned most of
 *  the map and pointed back at you; the shader's own relief already draws the step.) Worked out once. */
const mapLips = (() => {
  const M = course.def.mountain
  if (!M?.lips || !course.def.xAt) return []
  return M.lips.map((z) => {
    const i = course.nearest(course.def.xAt!(z), z, -1), [tx, tz] = course.tangent(i), h = course.gateHalf * 1.3, x = course.px[i], zz = course.pz[i]
    return { i, x: x + tx * 300, z: zz + tz * 300, l: [x - tz * h, zz + tx * h], r: [x + tz * h, zz - tx * h] }
  })
})()
const MC_LIP = rgba(255, 138, 61, 0.95), MC_SNOW = rgba(240, 246, 255, 0.92)
function drawMini(): void {
  const me = race.racers[0]
  const i0 = Math.max(0, me.idx - Math.round(WIN_BACK / 40) - 10), i1 = Math.min(course.n - 1, me.idx + Math.round((WIN_AHEAD * 1.6) / 40))
  const me0 = Math.max(i0, Math.min(i1, me.idx))
  const m = miniGL, kk = mapView.kk
  m.begin(mapView, i0, i1, me0)
  m.box(MW / 2, MAP_H + 12 + (MH - MAP_H - 14) / 2, (MW - 4) / 2, (MH - MAP_H - 14) / 2, 14, MC.panel)
  m.box(MW / 2, 6 + (MAP_H + 4) / 2, (MW - 12) / 2, (MAP_H + 4) / 2, 14, NONE_RGBA, 3, MC.frame)
  // RE-ENTRY below ~30 km: a dark backing (the see-through panel's lines vanished against the bright sky) and the runway, a
  // dark bar edged white, from ~12 km out (the code critic, the art critic).
  if (course.def.id === 'reentry') {
    const agl = player.pos.y - groundH(player.pos.x, player.pos.z), lk = 1 - THREE.MathUtils.smoothstep(agl, 20000, 30000)
    // (The backing at every height — up high a ring's glow swallowed the map and through the burn its lines were thin white
    //  on the orange edge glow: the art critic, round 3.)
    m.underBox(MW / 2, 6 + (MAP_H + 4) / 2, (MW - 12) / 2, (MAP_H + 4) / 2, 14, rgba(8, 10, 16, 0.55))
    if (lk > 0.01) {
      const zA = RE.z0, zB = RE.z1, w = Math.max(2, RE.half * kk)
      m.capsule(reRunwayX(zA), zA, reRunwayX(zB), zB, w + 1.2, rgba(235, 235, 230, 0.9 * lk), true)
      m.capsule(reRunwayX(zA), zA, reRunwayX(zB), zB, w, rgba(40, 42, 46, 0.95 * lk), true)
    }
  }
  for (const rk of course.rocks) {
    if (rk.i < i0 || rk.i > i1) continue
    // (THUNDERHEAD's fallen trees: a burning bar from foot to crown — as a spire's ring, 45 m too big and no direction.)
    const st = rk as typeof rk & { storm?: boolean; lcWall?: boolean; x0?: number; z0?: number; x1?: number; z1?: number }
    if (st.storm) { m.capsule(st.x0!, st.z0!, st.x1!, st.z1!, 3, MC.tree, true, 0, NONE_RGBA, 8, MC.tree); continue }
    // (LOST CITY's root gates: the wall each side of the gate, a bar.)
    if (st.lcWall) { m.capsule(st.x0!, st.z0!, st.x1!, st.z1!, 3, MC.rock, true, 0, NONE_RGBA, 8, MC.rock); continue }
    m.capsule(rk.x, rk.z, rk.x, rk.z, Math.max(6, rk.r * 1.8 * kk) + 2, NONE_RGBA, true, 2, MC.rock)
  }
  const ringW = !!course.def.air?.ringAt
  for (let k = 0; k < course.cps.length; k++) {
    const c = course.cps[k]
    if (c.i < i0 || c.i > i1) continue
    // (RE-ENTRY: each ring its own size — every gate was 5 km wide on the map, across the 180 m runway: the code critic.)
    const gh = ringW ? c.half : course.gateHalf
    const fin = k === 0 || k === course.cps.length - 1, next = k === me.next
    m.capsule(c.x + c.tz * gh, c.z - c.tx * gh, c.x - c.tz * gh, c.z + c.tx * gh, next ? 2.5 : 1.5,
      next ? MC.gateNext : k === me.next + 1 ? MC.gateAfter : fin ? MC.gateFin : MC.gate, true, 0, NONE_RGBA, next ? 12 : 0, MC.gateNext)
  }
  // AVALANCHE: the serac steps (dark bars across the floor), and the snow's front (a white band across the valley).
  for (const L of mapLips) {
    if (L.i < i0 || L.i > i1) continue
    m.capsule(L.l[0], L.l[1], L.x, L.z, 1.8, MC_LIP, true)
    m.capsule(L.x, L.z, L.r[0], L.r[1], 1.8, MC_LIP, true)
  }
  // The snow: it trails kilometres behind the map's window, so a glow along the map's bottom edge as it closes (under
  // ~6 km), and the white band across the valley once it is in view. (Drawn only in view, it showed once it had
  // buried you.)
  if (race.aval && (race.state !== 'grid' || race.countdown <= 3) && me.buried === undefined) {
    const gap = race.arcOf(me) - race.aval.s, k = 1 - THREE.MathUtils.smoothstep(gap, 500, 6000)
    if (k > 0.02) for (let q = 0; q < 3; q++) m.box(MW / 2, MAP_H + 8 - (q + 1) * 6 * (0.5 + k), (MW - 16) / 2, 6 * (0.5 + k) * (q + 1), 0, rgba(240, 246, 255, 0.22 * k))
    const fi = Math.max(0, Math.min(course.n - 1, course.startI + Math.round(race.aval.s / 40)))
    if (fi >= i0 && fi <= i1) {
      const [tx, tz] = course.tangent(fi), h = (course.def.mountain?.half(Math.max(0, race.aval.s)) ?? (course.def.chase ? 140 : 1500)) * 1.4
      m.capsule(course.px[fi] - tz * h, course.pz[fi] + tx * h, course.px[fi] + tz * h, course.pz[fi] - tx * h, 6, MC_SNOW, true)
    }
  }
  for (const r of race.racers) {
    if (!r.ai || r.p.dead) continue
    m.capsule(r.p.pos.x, r.p.pos.z, r.p.pos.x, r.p.pos.z, 7, racerRGBA(r.color), true, 2.5, MC.ring)
  }
  // (White, outlined dark: the orange arrow on orange sand vanished — the UI critic, 2026-12-29; drawn 1.4× in the shader.)
  m.arrow(player.pos.x, player.pos.z, Math.PI - (player.heading - mapView.ang), MC.white, 3, MC.ring, 14, MC.me)
  const sy = MH - 24, sx0 = 24, sx1 = MW - 24
  const span = course.finishI - course.startI
  const xAt = (i: number) => sx0 + ((Math.max(course.startI, Math.min(course.finishI, i)) - course.startI) / span) * (sx1 - sx0)
  m.capsule(sx0, sy, sx1, sy, 2.5, MC.strip, false)
  m.capsule(sx0, sy, xAt(me.idx), sy, 2.5, MC.stripOn, false)
  for (const c of course.cps) m.box(xAt(c.i), sy, 1, 6, 0, MC.tick)
  // (The snow on the strip too: a white bar where its front is.)
  if (race.aval && race.aval.s > 0) m.capsule(sx0, sy, Math.max(sx0, xAt(course.startI + race.aval.s / 40)), sy, 3, MC_SNOW, false)
  for (const r of race.racers) if (r.buried === undefined) m.capsule(xAt(r.idx), sy, xAt(r.idx), sy, r.ai ? 5 : 7, r.ai ? racerRGBA(r.color) : MC.white, false)
  const rc = rectOf(mini)
  m.render(renderer, rc.left, innerHeight - rc.bottom, rc.width, rc.height)
}

// ───────────────────────── keys ─────────────────────────
addEventListener('keydown', (e) => {
  sound.start()
  // The instant replay's keys (the race held still meanwhile: nothing else reads them).
  if (replayOn) {
    // (Held T: the key's repeat began the replay and then left it.)
    if (e.repeat) { if (e.code === 'KeyT' || e.code === 'Space') e.preventDefault(); return }
    const what = e.code === 'KeyT' || e.code === 'Escape' ? 'back' : e.code === 'ArrowLeft' ? 'back2' : e.code === 'KeyC' ? 'cam' : e.code === 'Tab' ? 'who' : e.code === 'Space' ? 'hold' : e.code === 'KeyS' ? 'save' : e.code === 'KeyI' && inputsOffered() ? 'inputs' : ''
    if (what) { e.preventDefault(); replayDo(what) }
    return
  }
  if (e.code === 'KeyT' && !e.repeat && (mode === 'race' || mode === 'free' || mode === 'hunt') && (overlay || !paused) && replayCan()) { instantReplay(); return }
  // (Online results: RACE the next ghost on Enter, C / M / B, N and the rename picker's keys — src/onlineui.ts.)
  if (OUI && overlay && mode === 'race' && !paused && !e.repeat && OUI.resultsKey(e.code)) { e.preventDefault(); return }
  // (Online: SAVE INPUTS left the results card for the replay screen; its key, I, still saves them from the card.)
  if (OUI && overlay && mode === 'race' && !paused && !e.repeat && e.code === 'KeyI' && !$('#over').classList.contains('hide') && !($('#dl-inputs') as HTMLAnchorElement).hidden) { e.preventDefault(); inputsToast(downloadRun()); return }
  // (The sharp skin's pause screen offers REPLAY · T: it resumes into it.)
  if (UI_K && e.code === 'KeyT' && !e.repeat && paused && !overlay && (mode === 'race' || mode === 'free' || mode === 'hunt') && !$('#pause').classList.contains('hide')) { $('#p-replay').click(); return }
  // (A pilot's dare: Y to race, N to let it go; N in a dash gives it up.)
  if (dare.slot && !paused) { if (e.code === 'KeyY') { dareTake(); return } if (e.code === 'KeyN') { if (dare.slot.pilot) dare.cool.set(dare.slot.pilot.id, performance.now() + 300000); dareOff(); return } }
  if (dash.slot && e.code === 'KeyN' && !paused) { dashEnd(false); return }
  if (mode === 'free' && !paused && !e.repeat && e.code === 'KeyV') { pilotWave(); return }
  if (mode === 'free' && !paused && !e.repeat && e.code === 'KeyP') { pilotsCard(); return }
  if (e.code === 'KeyM' && mode === 'free' && wevents.kind && !paused) { wevents.marked = !wevents.marked; eventShown = ''; return }
  // LAN party quick chat: 1–4 in play or in the lobby.
  if (party?.lobby && /^Digit[1-4]$/.test(e.code) && !(e.target instanceof HTMLInputElement)) { netChat(+e.code.slice(5) - 1); return }
  if (e.code === 'Tab' && watchTarget()) { e.preventDefault(); watchIdx++; return }
  if (e.code === 'KeyC' && watchTarget()) { watchCine = !(watchCine ?? !netWatching); return }
  if (e.code === 'Backquote') debugEl.style.display = debugEl.style.display === 'block' ? 'none' : 'block'
  // (The tuning panel only with the debug overlay up or ?dev — G is beside F, the missile, and opened it mid-hunt.)
  if (e.code === 'KeyG' && (params.has('dev') || debugEl.style.display === 'block')) void import('./gui').then((g) => g.toggleGui())
  if (e.code === 'Escape' && mode !== 'title') {
    // (A lost hunt's card stays: Esc left a dead craft under a frozen HUD, and the R / Enter it offered did nothing — the bug hunt.)
    if (overlay && mode === 'hunt') return
    if (overlay) { leaveResults(); overlay = false; spectate = false; player.cooling = false; $('#over').classList.add('hide'); cam.snap(player.heading); if (mode === 'race') { keptFlying = true; pop('R  RACE AGAIN  ·  ESC  PAUSE') } return }
    // (The sharp skin's settings drawer over the pause screen: Esc shuts it first, then resumes.)
    if (paused && $('#pause').classList.contains('set-open')) { pauseSet(false); return }
    setPaused(!paused)
  }
  if (mode === 'title') {
    // Course select: ← / → on the title; a different course loads on Enter (a reload, straight into
    // the race).
    if (!$('#pause').classList.contains('hide')) { if (e.code === 'Escape') $('#p-close').click(); return }
    if (e.code === 'Escape' && $('#paint-drawer').classList.contains('open')) { $('#paint-btn').click(); return }
    // The sharp menu (body.ui-k) owns the arrows, Tab, Enter, Esc and Q / E (src/titlemenu.ts) — the view turns round the
    // ship by dragging. (Not while WHAT'S NEW is open, nor typing a name in the party's box.)
    if (tmenu) {
      if (!$('#news').classList.contains('hide') || e.target instanceof HTMLInputElement) return
      // (The party's finder drawer: Esc · Close, as the other drawers.)
      if (e.code === 'Escape' && document.getElementById('pt-drawer')?.classList.contains('on')) { (document.querySelector('#pt-drawer [data-close]') as HTMLElement | null)?.click(); return }
      if (tmenu.key(e.code, e.shiftKey, e)) return
      if (e.code === 'KeyH') (document.querySelector('.tabs button[data-mode=hunt]') as HTMLElement | null)?.click()
      return
    }
    // Arrows turn the view round the ship (the menu is for the mouse).
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') { orbitKey = e.code === 'ArrowLeft' ? 1 : -1; e.preventDefault(); return }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown') { orbitKeyP = e.code === 'ArrowUp' ? 1 : -1; e.preventDefault(); return }
    // (Not Enter on a button or in the changelog: on WHAT'S NEW or its ✕ it started the race, the panel left open behind it.)
    if (e.code === 'Enter' && !(e.target instanceof HTMLButtonElement) && !(e.target as HTMLElement | null)?.closest?.('#news')) menuStart()
    // (Through the tab, with its guards — set directly, HUNT was picked where there is none: ORBIT.)
    if (e.code === 'KeyH') (document.querySelector('.tabs button[data-mode=hunt]') as HTMLElement | null)?.click()
    return
  }
  if (overlay) {
    // (A party's results: the host's R / Enter start the next race for everyone; a guest waits for the host.)
    if (party?.lobby) { if (party.role === 'host' && (e.code === 'KeyR' || e.code === 'Enter')) netHostStart(course.def.id); return }
    if (e.code === 'KeyR') { if (mode === 'race') startRace(); else startHunt() }
    // (Not on a page that can't hold a hunt — a mountain's, ORBIT's: there it went through the menu.)
    if (e.code === 'KeyH') { if (course.def.mountain || IN_SYSTEM || race.isAir) toTitle(); else startHunt() }
    // (Enter: the big button — NEXT COURSE, or again where there's none.)
    if (e.code === 'Enter') { const n = $('#b-next') as HTMLElement; if (!n.hidden && n.classList.contains('big')) n.click(); else startRace() }
    return
  }
  // (Nothing through the pause screen: R there took you back a gate — in AVALANCHE, under the snow on resume.)
  if (paused) return
  if (e.code === 'KeyH') { toggleHints(); return }
  if (mode === 'free') return
  // (Shift+R restarted the whole run, unannounced — and Shift is the burner: crash burning, press R for the repair,
  //  and the run was gone. Restarting is the pause menu's.)
  if (e.code === 'KeyR') pressR()
})
// The first input of any kind starts the sound (browsers allow audio only after one): a key counts
// too — the menu stayed silent for anyone who never clicked.
for (const ev of ['pointerdown', 'keydown', 'touchstart'] as const) addEventListener(ev, () => sound.start(), { passive: true })
// (Back from another tab while paused: still paused, still quiet.)
document.addEventListener('visibilitychange', () => { if (document.hidden && dash.slot && dash.kind !== 'style') dashEnd(null); sound.suspend(document.hidden || paused || dormant || sleeping || retired); last = performance.now() })
let glLostT = 0
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); paused = true; clearTimeout(glLostT); glLostT = window.setTimeout(() => glFail(true), 3000) })
canvas.addEventListener('webglcontextrestored', () => { paused = false; last = performance.now(); clearTimeout(glLostT); document.getElementById('glfail')?.remove() })

// ───────────────────────── boot ─────────────────────────
race.reset()
player.reset(course.cps[0].x - course.cps[0].tx * 60, course.cps[0].z - course.cps[0].tz * 60, Math.atan2(course.cps[0].tx, course.cps[0].tz), 0)
player.speed = 4 * MACH // the menu flight
renderPos.copy(player.pos)
camera.position.set(player.pos.x + 10, player.pos.y + 2, player.pos.z + 10)
camera.lookAt(player.pos)
world.update(camera.position, 0)
loadBar.style.width = '75%'
// Warm-up: nothing may compile or upload for the first time mid-race (a 30–100 ms hitch exactly
// at your first crash, Mach break or burner). Everything hidden — shock rings, flames, the vapour
// cone, wreckage, combat — is shown for one compile + one real frame (frustum culling
// off, so every texture and buffer uploads too), the map pipeline included, then restored.
const hidden: THREE.Object3D[] = [], culled: THREE.Object3D[] = []
scene.traverse((o) => {
  if (!o.visible) { hidden.push(o); o.visible = true }
  if (o.frustumCulled) { culled.push(o); o.frustumCulled = false }
})
const wreckCount = wreckage.mesh.count
;wreckage.mesh.count = 1
// (The crash's own: a crater decal and the repair's homing pieces — linked here, not at a first crash mid-race.)
addCrater(player.pos.x, player.pos.z + 40, 20)
;crater.k = 1
updateCrater(0, 0)
;homeMesh.count = 1
bootMark('pre-compile')
/**
 * Compile every material in `root`, hidden ones too (three compiles only what is visible: the space
 * layer, the vapour cone, the ghost… then compiled on first sight — a 218 ms frame two seconds into a
 * climb), into the kind of target it is really drawn into.
 */
async function compileAll(root: THREE.Object3D, target: THREE.WebGLRenderTarget | null, label = ''): Promise<void> {
  const hidden: THREE.Object3D[] = []
  root.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true } })
  const culled: THREE.Object3D[] = []
  let autoWas: boolean | null = null
  const all: THREE.Object3D[] = []
  renderer.setRenderTarget(target)
  try {
    // (Booting behind a running world, a few objects' programs at a time, the main thread handed back between: in one call
    //  the next course's ~100 programs were 600–900 ms frames on the results card after BLACK ICE and RE-ENTRY — the code
    //  critics, round 3. A fresh boot keeps the one parallel call: nothing is being flown.)
    if (EMBED) {
      const parts: THREE.Object3D[] = []
      for (const o of root.children) { if (o.children.length > 12) parts.push(...o.children); else parts.push(o) }
      // (Each slice's programs started, the main thread handed back, the next slice started — without waiting for the GPU to
      //  finish one slice before the next: awaited slice by slice, ~90 programs compiled a few at a time, most of a world
      //  switch's 2.3 s. All of them are waited for together below.)
      for (let i = 0; i < parts.length; i += 3) {
        const grp = parts.slice(i, i + 3)
        for (const o of grp) { renderer.setRenderTarget(target); renderer.compile(o, camera, root as THREE.Scene) }
        await breathe()
      }
    }
    if (label) bootMark(label + '-issued')
    // (The textures uploaded while the GPU compiles what was issued — the main thread was idle in the wait, then busy ~80 ms
    //  with the uploads after it.)
    if (target) {
      // Every texture uploaded on its own first, the main thread handed back between: drawn with the ground,
      // its four big textures went up in one 100 ms slice.
      {
        const texs = new Set<THREE.Texture>()
        const scan = (v: unknown) => { if (v && (v as THREE.Texture).isTexture) texs.add(v as THREE.Texture) }
        root.traverse((o) => { const m = (o as THREE.Mesh).material; for (const x of m ? (Array.isArray(m) ? m : [m]) : []) { for (const v of Object.values(x)) scan(v); const u = (x as THREE.ShaderMaterial).uniforms; if (u) for (const k in u) scan(u[k]?.value) } })
        for (const t of texs) { if (t.image || (t as THREE.DataTexture).isDataTexture) { renderer.initTexture(t); await breathe() } }
      }
      if (label) bootMark(label + '-tex')
    }
    await renderer.compileAsync(root, camera)
    if (label) bootMark(label + '-ready')
    // …and drawn once (into a 4×4 target, culling off): the browser's GL layer finishes a program on its
    // first real draw — compiled ahead or not — and three reads its log then: 203 ms the first time the
    // space layer drew, two seconds into a climb.
    if (target) {
      root.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o) } })
      // (A slice at a time, the main thread handed back between them when booting behind a running
      // world — drawn in one go it was a 150 ms stall on the world being flown.)
      // (The whole scene drawn with only the slice — and the lights — shown: drawn on its own, a slice had
      // no lights, so its programs were light-less variants the real frames never use.)
      const units: THREE.Object3D[] = []
      for (const o of root.children) { if (o.children.length > 12) units.push(...o.children); else units.push(o) }
      root.traverse((o) => { if (o !== root) all.push(o) })
      const lights = all.filter((o) => (o as THREE.Light).isLight)
      autoWas = renderer.autoClear
      renderer.autoClear = false
      for (let i = 0; i < units.length; i += 2) {
        for (const o of all) o.visible = false
        for (const l of lights) for (let q: THREE.Object3D | null = l; q && q !== root; q = q.parent) q.visible = true
        for (const u of units.slice(i, i + 2)) { u.traverse((o) => { o.visible = true }); for (let q = u.parent; q && q !== root; q = q.parent) q.visible = true }
        renderer.setRenderTarget(target); renderer.render(root, camera)
        await breathe()
      }
    }
  } finally {
    for (const o of all) o.visible = true
    if (autoWas !== null) renderer.autoClear = autoWas
    for (const o of hidden) o.visible = false
    for (const o of culled) o.frustumCulled = true
    renderer.setRenderTarget(null)
  }
}
/** FREE_OFF (World.setFreeOff): the ground's other build — FREE ROAM's and HUNT's, the open world's places in it — made
 *  while the title idles, so the first switch of mode does not stall on it (made then, cold, it was 0.33 s on an M5 and
 *  5.9 s on SwiftShader). Its programs issued for every ground material in use and linked off the main thread
 *  (KHR_parallel_shader_compile); then the title's next two frames drawn with it, so the GL layer finishes them where they
 *  are really drawn (a 4×4 draw, as compileAll does, left half of SwiftShader's stall to the switch: its pipelines are
 *  built for the real frame's state). Those frames look the same: with the places' uniforms all 0 the two builds draw the
 *  same picture. three keeps every program a material has used, so the switch later finds both builds ready. */
const freeWarm = { done: !ANY_FREE, frames: 0 }
async function warmFreeBuild(): Promise<void> {
  const props = (m: THREE.Material) => renderer.properties.get(m) as { currentProgram?: unknown; programs?: Map<string, { isReady(): boolean }> }
  const mats = new Set<THREE.Material>(world.groundMats().filter((m) => props(m).currentProgram))
  const users = new Map<THREE.Material, THREE.Object3D>()
  scene.traverse((o) => { const m = (o as THREE.Mesh).material; if (m) for (const x of Array.isArray(m) ? m : [m]) if (mats.has(x) && !users.has(x)) users.set(x, o) })
  // (Compiled for the scene's target — its output space and tone mapping are in the programs' keys.)
  world.setFreeOff(false)
  try { for (const o of new Set(users.values())) { renderer.setRenderTarget(post.target); renderer.compile(o, camera, scene) } } finally { world.setFreeOff(freeAllOff()); renderer.setRenderTarget(null) }
  const progs = [...users.keys()].flatMap((m) => [...(props(m).programs?.values() ?? [])])
  for (let t = 0; t < 2400 && !progs.every((p) => p.isReady()); t++) await new Promise((r) => setTimeout(r, 50))
  freeWarm.frames = 2
}
// The ground's textures, collected here — just before they're uploaded — not before the race setup: decoded off the main
// thread since the renderer was made, asked for early the boot sat waiting on them (~90 ms in Chrome, ~130 in Zen).
// (Their uniforms only: no program depends on them.)
world.applyTextures(await texP, renderer)
bootMark('textures')
// (Not for the screen: the scene is only ever drawn into the chain's target or the map's — compiling
// it for the screen too built ~40 programs no frame used, in every world's boot.)
{
  // The scene and the space layer are drawn into the post chain's target (half float), not the screen.
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType })
  // (The weather events', the wake's and the event rain's meshes shown for it: hidden, they weren't compiled here, and
  //  the warm at 3 s compiled their ~10 programs then — in a world raced straight after its boot (NEXT COURSE, or a quick
  //  start), mid-race: THUNDERHEAD froze 1.75 s, the wake's first draw waiting behind them. Now they link with the boot.)
  const fxVis: [THREE.Object3D, boolean][] = []
  for (const g of [wevents.group, wakeFx.group]) g.traverse((o) => { fxVis.push([o, o.visible]); o.visible = true })
  if (evRain) { fxVis.push([evRain.mesh, evRain.mesh.visible]); evRain.mesh.visible = true }
  await compileAll(scene, rt, 'c-scene')
  for (const [o, v] of fxVis) o.visible = v
  fxWarmed = true
  bootMark('c-scene')
  await compileAll(space.scene, rt)
  // (ORBIT: the pass's other variants too — without the moons, and the jump's — or each compiled the first time it drew.)
  if (system) for (const m of [system.matPlain, system.matWarp]) { const was = space.quad.material; space.quad.material = m; await compileAll(space.scene, rt); space.quad.material = was }
  bootMark('c-space')
  rt.dispose()
}
// The post passes' shaders too, both ways they are drawn (into a target, to the screen): compiled on
// their first use they stalled a world switch ~200 ms.
{
  // (Not on a stand-in plane: a plane has a position attribute and the chain's full-screen pass draws without one, so all
  //  ~13 programs it built were variants no frame ever uses — compiled at every world switch for nothing. The real chain,
  //  drawn below, builds the ones it uses.)
}
// …and the real chain once, scaled below 1 and at 1: the upscale pass first runs when dynamic resolution
// kicks in (from Mach 1.5), and the variants the stand-in scene above compiled were not the ones the
// chain draws — a 518 ms stall 1.3 s into every race.
// (A breath between the two: together, every mesh's and texture's first upload in one task — up to 243 ms of the tab frozen
//  behind the results while NEXT COURSE pre-boots, tools/swapbench.mjs.)
scene.updateMatrixWorld(); post.setScale(0.8); post.render(0); await breathe(); post.setScale(1); post.render(0)
bootMark('compile')
{
  const gl = renderer.getContext()
  const ri = gl.getExtension('WEBGL_debug_renderer_info')
  const gpu = ri ? String(gl.getParameter(ri.UNMASKED_RENDERER_WEBGL)).replace(/ANGLE \(|\)$/g, '').slice(0, 48) : '?'
  setTimeout(() => {
    const b = BOOT[BOOT.length - 1][1] - BOOT[0][1]
    BROWSER_INFO = `load ${Math.round(b)} ms (from page start ${Math.round(BOOT[BOOT.length - 1][1])} ms) · ${gpu} · parallel shader compile ${gl.getExtension('KHR_parallel_shader_compile') ? 'yes' : 'NO'} · pr ${devicePixelRatio}`
  }, 0)
}
// First draws upload every buffer and texture: in a swap, a slice of the scene at a time (one full
// frame of uploads stalled the world on screen for ~300 ms).
// (First draws used to be sliced here, behind a running world, by drawing the scene to the screen — which
// compiled screen variants nothing else used. compileAll's slices above upload everything already.)
scene.updateMatrixWorld(); post.render(0.016)
bootMark('post1')
renderer.setRenderTarget(mapRT); renderer.render(scene, mapCam); renderer.setRenderTarget(null)
mapQuad.render(renderer)
bootMark('map')
for (const o of hidden) o.visible = false
for (const o of culled) o.frustumCulled = true
;wreckage.mesh.count = wreckCount
craterOff()
;homeMesh.count = 0
renderer.clear()
scene.updateMatrixWorld(); post.render(0.016)
miniGL.warm(renderer)
bootMark('warm'); loadBar.style.width = '100%'
// The fleet's hull regions (what a crash can tear off), while the page idles — not mid-race at a rival's crash.
primeHullRegions([...visuals.values()].map((v) => v.craft.model))
$('#loading').classList.add('hide')
$('#title').classList.remove('hide')
requestAnimationFrame((t) => { last = t; frame(t) })
// (The ground's FREE ROAM build, while the title idles: warmFreeBuild.)
if (ANY_FREE) setTimeout(() => { void warmFreeBuild() }, 1500)
// (The big wrecks' shock bubble, drawn unseen on the title so its first real use doesn't stall: src/bigwreck.ts warm.)
setTimeout(() => { bigWrecks.warmFrames = 3 }, 2500)
if (IN_SYSTEM) {
  menuMode = 'free'; pickedWorld = 'space'
  const pl = PLANETS.find((q) => q.biome === 'desert')!
  sysPos.copy(pl.pos).addScaledVector(_sn.copy(pl.pos).negate().normalize(), PLANET_R + 2.2e7)
}
if (UI_K) tmenu = new TitleMenu(menuActions, {
  body: BODY_COLORS, trim: TRIM_COLORS, liveries: LIVERIES, finishes: FINISHES, flames: FLAMES,
  flameCols: ['#ffad3a', '#47a8ff', '#4be08a', '#a56bff', '#f4f0ea'],
  rivals: [...document.querySelectorAll('#rivalpick button')].map((b) => b.textContent ?? ''),
})
// The online boards (src/onlineui.ts): only when the build has a server — without it nothing here is made, nothing asked.
if (tmenu && onlineEnabled()) {
  const hc = (d: CourseDef) => ({ i: COURSES.indexOf(d), id: d.id, name: d.name, km: String(lineKm(d)), world: (WORLDS.find((w) => w.id === menuWorldOf(d))?.name ?? '').toLowerCase().replace(/(^|\s)\S/g, (c) => c.toUpperCase()), wid: menuWorldOf(d) as string })
  // (Every race course of every world, world by world as the band lists them: the board's flip and its index.)
  let allRace: ReturnType<typeof hc>[] | null = null
  const tm = tmenu
  OUI = new OnlineUI({
    here: () => hc(course.def),
    picked: () => hc(COURSES[pickedCourse] ?? course.def),
    courses: () => COURSES.filter((d) => inMenuWorld(d, pickedWorld, 'race')).map(hc),
    allCourses: () => (allRace ??= WORLDS.flatMap((w) => COURSES.filter((d) => inMenuWorld(d, w.id, 'race')).map(hc))),
    // (The system — ORBIT's free roam — is no race's world: its races are flown over a planet.)
    liveWorld: (i) => !!COURSES[i] && !IN_SYSTEM && menuWorldOf(COURSES[i]) === menuWorldOf(course.def),
    sub: () => subMode,
    menuMode: () => menuMode,
    mapSvg: (i) => { const d = COURSES[i]; return d ? tm.mapFor(i, gatesOf(d), d.laps ?? 1) : '' },
    medalTimes: (id) => { const d = COURSES.find((c) => c.id === id); return d ? medals(d, 0) : [0, 0, 0] },
    medalSvg: (k, size) => medalSvg(k, size),
    fmt: (t) => fmtLap(t),
    localBest: (id) => bestOf(id),
    hasLocalGhost: () => !!loadGhost(),
    inputsSaveable: () => !($('#dl-inputs') as HTMLAnchorElement).hidden,
    ghostOn: () => !!ghostPlay,
    awake: () => woken && !dormant && !sleeping,
    onTitle: () => mode === 'title' && !$('#title').classList.contains('hide'),
    palette: { body: BODY_COLORS, trim: TRIM_COLORS },
    bake: (t) => bakeGhost(t),
    setGhost: (g) => { onlineGhost = g },
    start: () => startRace(),
    raceOn: (i, sub) => {
      if (subMode !== sub) menuActions.sub(sub)
      // (From the board in HUNT or FREE ROAM, or on another world's course: RACE, that world — the world that boots reads
      //  the mode at its wake, and would bake no ghost in FREE ROAM.)
      pickedCourse = i; menuMode = 'race'
      try { sessionStorage.setItem('dbu-mode', 'race') } catch { /* blocked */ }
      if (COURSES[i]) pickedWorld = menuWorldOf(COURSES[i])
      menuStart()
    },
    refresh: () => { if (mode === 'title') showCourse() },
    toMenu: (board) => { toTitle(); if (board) requestAnimationFrame(() => tm.toggleBoard(true)) },
    nextCourse: () => $('#b-next').click(),
    replay: () => $('#b-replay').click(),
  }, tmenu)
  $('#over').addEventListener('click', (e) => { OUI?.resultsClick(e.target as HTMLElement) })
}
showCourse()
// Picked a different course on the title: it has loaded — straight into the race.
try { if (sessionStorage.getItem('dbu-go')) { sessionStorage.removeItem('dbu-go'); goRace() } } catch { /* blocked */ }
// A replay loaded on another course: this is its course — play it.
try {
  const pend = sessionStorage.getItem('dbu-replay')
  if (pend && !WARM) { const r = readReplay(JSON.parse(pend)); if (r && r.course === course.def.id) { sessionStorage.removeItem('dbu-replay'); startReplay(r) } }
} catch { /* blocked */ }
// Booted inside a swap frame: tell the host once two frames have drawn (shaders compiled, warm).
if (window.parent !== window) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const go = params.get('go')
    if (WARM) { dormant = true; window.parent.postMessage({ type: 'dbu-ready' }, location.origin); return }
    if (go === '1') { $('#title').classList.add('instant'); goRace(); requestAnimationFrame(() => requestAnimationFrame(() => $('#title').classList.remove('instant'))) }
    // A live handover: already flying (shaders warm) at a stand-in state; the real one arrives with the
    // cross-fade (dbu-arrive).
    else if (go === 'live-arrive' || go === 'live-sys') { menuMode = 'free'; showCourse(); applyHandoff({ alt: 1500000, speed: 2e5, pitch: -0.3, sx: 1, sy: 0.3, sz: 0, biome: 'desert', keys: [] }) }
    window.parent.postMessage({ type: 'dbu-ready' }, location.origin)
    // A world loaded behind the one you were in: its music starts now (the frame may play — the page
    // was already interacted with — but nothing here had been touched yet, so the menu was silent).
    sound.start()
  }))
}

// ───────────────────────── LAN party (src/net/, src/partyui.ts) ─────────────────────────
// The party lives in the top window (worlds come and go); each world's game only reads it, lines its race up from
// the lobby, sends its craft ~30 times a second and drives everyone else's as puppets (src/net/remote.ts). A party
// race runs on the party's clock: GO at the same instant on every machine, no slow motion, no pause.
const NET_OFF = params.has('nonet')
const CALLSIGNS = ['NOVA', 'RAZOR', 'BLAZE', 'ORBIT', 'COMET', 'VOLT', 'EMBER', 'DRIFT', 'FLARE', 'ZENITH', 'APEX', 'SURGE', 'TALON', 'QUASAR', 'MIRAGE', 'VORTEX']
const myName = (() => {
  try { const n = localStorage.getItem('dbu-name'); if (n) return n } catch { /* blocked */ }
  const n = CALLSIGNS[Math.floor(Math.random() * CALLSIGNS.length)] + '-' + (10 + Math.floor(Math.random() * 90))
  try { localStorage.setItem('dbu-name', n) } catch { /* blocked */ }
  return n
})()
/** Each racer as it was before a party race borrowed it (name, colour, AI, ship, paint). */
const netOrig = new Map<Racer, { name: string; color: number; ai: boolean; model: number; paint: Paint }>()
/** Host: the last party race's players in finishing order (the next grid reverses it). */
let netLastOrder: string[] = []
let netStarted = -1, netLoadedFor = -1, netSendN = 0, netLoadingSince = 0, netWasIn = false
let netFollow = { id: '', since: 0 }
const fieldOf = (id: string) => COURSES.find((c) => c.id === id)?.racers ?? 10
const lobbyMode = (): Lobby['mode'] => (menuMode === 'race' ? (subMode === 'duel' ? 'duel' : 'race') : menuMode)
function netLive(): boolean { return !!net && mode === 'race' && !!party?.lobby }

/** The START button in a party: the host starts (with who's ready), a guest says ready. */
function netStartLabel(): boolean {
  const L = party?.lobby
  if (!L) return false
  const me = L.members.find((m) => m.id === party!.id)
  const busy = L.state === 'loading' ? (L.grid.includes(party!.id) ? 'LINING UP…' : 'RACE STARTING') : L.state === 'racing' ? (L.grid.includes(party!.id) ? 'RACE ON' : (L.mode === 'race' || L.mode === 'duel' ? `WATCH THE RACE<small class="pt">YOU'RE IN THE NEXT ONE</small>` : `RACE ON<small class="pt">YOU'RE IN THE NEXT ONE</small>`)) : ''
  const go = L.mode === 'free' ? 'FLY TOGETHER' : L.mode === 'duel' ? 'START DUEL' : L.mode === 'hunt' ? 'START DOGFIGHT' : 'START RACE'
  const waiting = L.members.filter((m) => !m.host && !m.ready).map((m) => m.name)
  const hostName = L.members.find((m) => m.host)?.name ?? 'THE HOST'
  if (party!.role === 'host') $('#start').innerHTML = busy || (L.members.length < 2 ? `${go}<small class="pt">WAITING FOR PLAYERS TO JOIN</small>` : waiting.length ? `${go}<small class="pt">${waiting.length > 1 ? waiting.length + ' NOT READY' : 'WAITING FOR ' + waiting[0]}<br>PRESS TO START ANYWAY</small>` : `${go}<small class="pt">EVERYONE READY</small>`)
  else $('#start').innerHTML = busy || (me?.ready ? `READY ✓<small class="pt">WAITING FOR ${hostName}</small>` : `READY UP<small class="pt">${hostName} STARTS THE ${L.mode === 'free' ? 'FLIGHT' : L.mode === 'hunt' ? 'DOGFIGHT' : L.mode === 'duel' ? 'DUEL' : 'RACE'}</small>`)
  return true
}
function netMenuStart(): void {
  const P = party!, L = P.lobby!
  // (Joined late: START watches the race under way — this world goes to its course first if it isn't there.)
  if (L.state === 'racing' && !L.grid.includes(P.id) && (L.mode === 'race' || L.mode === 'duel')) { netWatchWanted = true; return }
  if (L.state !== 'lobby' && L.state !== 'results') return
  // (ORBIT's races fly a separate simulation with no puppets yet: docs/MULTIPLAYER.md, open item 6.)
  if (P.role === 'host') netHostStart(COURSES[pickedCourse].id)
  else P.setMe({ ready: !L.members.find((m) => m.id === P.id)?.ready })
}
/** Host: line everyone up for a race on this course. */
const NET_POINTS = [25, 18, 15, 12, 10, 8, 6, 4, 2, 1]
let netAwarded = -1
/** Host: the race just run scores the evening (once): players only, by finishing order (finished first, then by place). */
function netAward(): void {
  const P = party, L = P?.lobby
  if (!P || !L || P.role !== 'host' || !net || mode !== 'race' || netAwarded === net.race || L.mode !== 'race') return
  netAwarded = net.race
  const pts = { ...(L.points ?? {}) }
  for (const [r, k] of netRacePoints()) { const id = r === race.racers[0] ? P.id : r.pilot!; pts[id] = (pts[id] ?? 0) + k }
  P.set({ points: pts, raced: (L.raced ?? 0) + 1, scored: net.race })
}
/** This party race's points, players only: the finishers by time, then the rest by place (provisional till all are in). */
function netRacePoints(): Map<(typeof race.racers)[number], number> {
  const order = [...race.racers].filter((r) => r === race.racers[0] || r.pilot).sort((a, b) => (a.finished !== b.finished ? (a.finished ? -1 : 1) : a.finished ? a.finishTime - b.finishTime : a.place - b.place))
  return new Map(order.map((r, i) => [r, NET_POINTS[i] ?? 0]))
}
/** The results' TONIGHT line: everyone's total with this race in (if the host hasn't banked it yet). */
function netTonightRow(cols: number, pts: Map<(typeof race.racers)[number], number>): string {
  const L = party?.lobby
  if (!L || !net) return ''
  const banked = L.scored === net.race
  const tot = L.members.map((m) => { const rr = m.id === party!.id ? race.racers[0] : race.racers.find((x) => x.pilot === m.id); return { m, t: (L.points?.[m.id] ?? 0) + (!banked && rr ? pts.get(rr) ?? 0 : 0) } }).sort((a, b) => b.t - a.t)
  const n = (L.raced ?? 0) + (banked ? 0 : 1)
  return `<tr class="tonight"><td colspan="${cols}">TONIGHT · AFTER ${n} RACE${n === 1 ? '' : 'S'} — ${tot.slice(0, 6).map((x) => `<b style="color:${partyColor(x.m.slot)}">${x.m.name}</b> ${x.t} PTS`).join(' · ')}</td></tr>`
}
function netHostStart(courseId: string): void {
  const P = party!, L = P.lobby!
  netAward()
  // (FREE ROAM and HUNT ride the world's open wrap — a mountain's, ORBIT's or the gorge's page can't hold them: the
  //  world's first open course instead, as offMountain does for a solo start.)
  const def0 = COURSES.find((c) => c.id === courseId)
  if ((lobbyMode() === 'free' || lobbyMode() === 'hunt') && def0 && (def0.mountain || def0.air || def0.gorge)) {
    const alt = COURSES.find((c) => biomeOf(c.id) === biomeOf(courseId) && !c.mountain && !c.air && !c.gorge)
    if (alt) courseId = alt.id
  }
  if (net && mode === 'race') netLastOrder = [...race.racers].sort((a, b) => a.place - b.place).map((r) => (r === race.racers[0] ? P.id : r.pilot ?? '')).filter(Boolean)
  const field = fieldOf(courseId)
  // (Grid order: the last race's finishers reversed — the winner starts at the back; newcomers at the front.)
  const prev = netLastOrder.filter((id) => L.members.some((m) => m.id === id))
  const fresh = L.members.map((m) => m.id).filter((id) => !prev.includes(id))
  const humans = [...fresh, ...prev.reverse()].slice(0, 64)
  const duel = lobbyMode() === 'duel', free = lobbyMode() === 'free' || lobbyMode() === 'hunt'
  const room = Math.max(0, field - humans.length)
  const aiN = duel || free ? 0 : Math.min(room, L.rules.ai < 0 ? room : L.rules.ai)
  const grid = [...(duel ? humans.slice(0, 2) : humans), ...Array.from({ length: aiN }, (_, i) => 'ai:' + (i + 1))]
  netLoadingSince = performance.now()
  P.set({ state: 'loading', race: L.race + 1, grid, goAt: 0, course: courseId, world: biomeOf(courseId), mode: lobbyMode() })
}
/** Host: everyone's course is up (or 15 s have passed) — the countdown starts for all. */
function hostMaybeGo(): void {
  const P = party!, L = P.lobby!
  const humans = L.grid.filter((g) => !g.startsWith('ai:'))
  if (humans.every((id) => P.loaded.has(id)) || performance.now() - netLoadingSince > 15000) P.set({ state: 'racing', goAt: P.now() + (L.mode === 'free' || L.mode === 'hunt' ? 600 : 4600) })
}
function netStartFree(L: Lobby): void {
  netStarted = L.race
  menuMode = 'free'
  setPaused(false)
  leaveResults()
  $('#over').classList.add('hide')
  if (IN_SYSTEM) startSystem(); else startFree()
  netApply(L)
  // Side by side, not inside each other (everyone starts at the same spot): 60 m apart on the ground, 500 m in space.
  const off = (net!.mySlot - (L.grid.length - 1) / 2)
  if (IN_SYSTEM && system) sysPos.addScaledVector(flight.right, off * 500)
  else { player.pos.addScaledVector(player.right, off * 60); player.prev.copy(player.pos); if (freeAir) { flight.pos.addScaledVector(flight.right, off * 60); flight.prev.copy(flight.pos) } }
}
function netStartRace(L: Lobby): void {
  if (L.mode === 'free') { netStartFree(L); return }
  if (L.mode === 'hunt') { netStartHunt(L); return }
  netStarted = L.race
  netLobby = L
  menuMode = 'race'
  subMode = L.mode === 'duel' ? 'duel' : 'race'
  race.aiBoost = L.rules.aiLevel
  setPaused(false)
  leaveResults()
  $('#over').classList.add('hide')
  $('#title').classList.add('instant')
  startRace()
  requestAnimationFrame(() => requestAnimationFrame(() => $('#title').classList.remove('instant')))
  race.countdown = Math.max(0.3, (L.goAt - party!.now()) / 1000)
  // (A party's countdown runs ~4.6 s from the start: its first second and a half said nothing before 3 — the UI critic.)
  // (Who's on it, players and rivals apart: "4 ON THE GRID" in a race set to no AI read as a bug — the UI critic.)
  const nP = race.racers.filter((r) => r === race.racers[0] || r.pilot).length, nA = race.racers.length - nP
  if (race.countdown > 3.4) showCount('GET READY', `${nP} PLAYER${nP === 1 ? '' : 'S'}${nA ? ` + ${nA} RIVAL${nA === 1 ? '' : 'S'}` : ''}`)
}
/** Line the field up from the lobby: me, the other players as puppets, the AI (puppets too on a guest). */
const PARTY_RIVAL = 0xb8aea4
function netApply(L: Lobby): void {
  netRestore()
  // (Every racer built — race.all is filled by the first setMode; before any race, e.g. straight into FREE ROAM, it's
  //  empty and race.racers itself would be emptied below.)
  if (!race.all.length) race.all.push(...race.racers)
  ensureField(L.grid.length)
  const P = party!, all = race.all
  const aiIdx = new Set(L.grid.filter((g) => g.startsWith('ai:')).map((g) => +g.slice(3)))
  const spare = all.slice(1).filter((_, i) => !aiIdx.has(i + 1))
  const bySlot = new Map<number, Racer>()
  const list: Racer[] = []
  L.grid.forEach((g, slot) => {
    const r = g === P.id ? all[0] : g.startsWith('ai:') ? all[+g.slice(3)] : spare.shift()
    if (!r) return
    const v = visuals.get(r.p)
    netOrig.set(r, { name: r.name, color: r.color, ai: r.ai, model: v?.craft.model ?? 0, paint: PAINTS[all.indexOf(r)] ?? PAINTS[0] })
    r.gridSlot = slot
    bySlot.set(slot, r)
    list.push(r)
    if (r === all[0]) return
    // (Rivals in a warm grey in a party: only the players wear colours — a friend in lime beside KESTREL in lime read as a
    //  team on the board, the tags and the trails: the UI critic, round 3. Their own colours come back with netRestore.)
    if (g.startsWith('ai:')) { r.color = PARTY_RIVAL; rivalCols.get(r.p)?.set(PARTY_RIVAL); if (P.role === 'guest') { r.ai = false; r.net = new NetTrack() } return }
    const m = L.members.find((x) => x.id === g)
    r.ai = false; r.net = new NetTrack(); r.pilot = g
    if (m) {
      r.name = m.name; r.color = new THREE.Color(partyColor(m.slot)).getHex(); rivalCols.get(r.p)?.set(r.color)
      if (v) { v.craft.setModel(m.ship); if (m.paint) v.craft.setPaint(m.paint as Paint); markCasters(v.craft.root) }
    }
  })
  race.racers.length = 0
  race.racers.push(all[0], ...list.filter((r) => r !== all[0]))
  for (const r of all) if (!race.racers.includes(r)) { r.p.reset(1e7 + all.indexOf(r) * 1e4, 1e7, 0, 0); r.finished = false }
  race.noBand = true
  race.netGhost = L.rules.contact === 'ghost'
  net = { race: L.race, goAt: L.goAt, mySlot: L.grid.indexOf(P.id), bySlot, host: P.role === 'host' }
}
/** LAN party: the field grown to `n` racers (a party bigger than the course's grid) — each new one a craft, trails,
 *  tag and wreck handling like the course's own; hidden until a party lines it up. */
function ensureField(n: number): void {
  if (!race.all.length) race.all.push(...race.racers)
  while (race.all.length < Math.min(n, race.baseN + FIELD_EXTRA)) {
    const k = race.all.length
    const r = race.addRacer('RIVAL ' + k, new THREE.Color().setHSL((k * 0.137) % 1, 0.75, 0.55).getHex())
    PAINTS[k] = { body: k % 2 ? 0x1c1e24 : 0xe6e8ec, trim: r.color, number: String(40 + k * 3), livery: (k * 3) % LIVERIES.length, finish: (k * 2) % FINISHES.length }
    makeVisual(r, k); wireRacer(r, k); addTag(r)
    rivalCols.set(r.p, new THREE.Color(r.color))
    r.p.raceRules = true
    const v = visuals.get(r.p)!; v.craft.root.visible = false
  }
}
/** Every borrowed racer back to itself. */
function netRestore(): void {
  for (const [r, o] of netOrig) {
    r.name = o.name; r.color = o.color; r.ai = o.ai; r.net = null; r.pilot = undefined; r.gridSlot = undefined; rivalCols.get(r.p)?.set(o.color)
    const v = visuals.get(r.p)
    if (v && r !== race.all[0]) { v.craft.setModel(o.model); v.craft.setPaint(o.paint); markCasters(v.craft.root) }
  }
  netOrig.clear()
  race.noBand = false
  race.netGhost = false
}
function netEnd(): void {
  netRestore()
  net = null
  netLobby = null
  // (A party dogfight turned the drone waves off: a solo HUNT after it needs them back.)
  directorOn = true
  pvpEl.style.display = 'none'
  if (mode === 'race') race.setMode(subMode)
}
/** My craft (and, hosting, the AI's) to everyone: every other step — 30 a second. */
function netSend(): void {
  if (!net || !party || net.mySlot < 0 || (netSendN++ & 1)) return
  const crafts: Racer[] = [race.racers[0]]
  if (net.host) for (const r of race.racers) if (r.ai && r.gridSlot !== undefined) crafts.push(r)
  const buf = new ArrayBuffer(crafts.length * SNAP_BYTES), dv = new DataView(buf)
  const free = mode !== 'race'
  if (mode === 'free' && system) {
    const buf = new ArrayBuffer(SNAP_BYTES)
    packSys(new DataView(buf), 0, net.mySlot, net.race, netStepTime(), sysPos.x, sysPos.y, sysPos.z, player, flight.quat)
    party.sendState(buf)
    return
  }
  const t = free ? netStepTime() : race.state === 'grid' ? -race.countdown : race.clock
  // (Flying — HUNT, FREE ROAM in the air, an ORBIT race — the whole attitude goes out.)
  const att = (r: Racer) => r === race.racers[0] && (mode === 'hunt' || (mode === 'free' && freeAir)) ? flight.quat : mode === 'race' && race.isAir ? r.fl?.quat : undefined
  crafts.forEach((r, i) => packCraft(dv, i * SNAP_BYTES, r.gridSlot ?? net!.mySlot, net!.race, t, r.p, r, free ? worldShift.x : 0, free ? worldShift.y : 0, att(r)))
  party.sendState(buf)
}
/** FREE ROAM together: seconds since the party's start (everyone's puppets carried forward to it). */
function netTime(): number { return net && party ? (party.now() - net.goAt) / 1000 : 0 }
/** The same, at this simulation step's own moment (stepAt), not the frame's: a frame that ran two steps sent two
 *  places stamped with one time, and placed each friend at one time for both — in FREE ROAM and HUNT a friend jumped
 *  a step's travel (30 m at Mach 6) every few frames, and what they saw of you did too (tools/netlab/mpsmooth.mjs MODE=hunt). */
function netStepTime(): number { return net && party ? (party.at(stepAt) - net.goAt) / 1000 : 0 }
/** FREE ROAM together: each friend's puppet to now, in this machine's shifted world. */
function netPuppets(): void {
  const t = netStepTime()
  for (const r of race.racers) if (r.net) { r.net.apply(r.p, t, STEP, worldShift.x, worldShift.y); if (r.net.stale()) r.p.pos.y = -1e5 }
}
/** The star system together: each friend at the anchor plus their place from yours (the system moves, not the craft). */
function netSysPuppets(): void {
  const t = netStepTime()
  const ox = ANCHOR.x - sysPos.x, oy = ANCHOR.y - sysPos.y, oz = ANCHOR.z - sysPos.z
  for (const r of race.racers) if (r.net) { r.net.apply(r.p, t, STEP, ox, oz, oy); if (r.net.stale()) r.p.pos.y = -1e9 }
}
function netRecv(buf: ArrayBuffer): void {
  if (!net || dormant || retired || !woken) return
  const dv = new DataView(buf)
  for (let o = 0; o + SNAP_BYTES <= buf.byteLength; o += SNAP_BYTES) {
    const kind = dv.getUint8(o)
    if (kind !== PK_CRAFT && kind !== PK_SYS) continue
    const w = kind === PK_SYS ? readSys(dv, o) : readCraft(dv, o)
    if (w.race !== (net.race & 0xffff)) continue
    const r = net.bySlot.get(w.slot)
    if (r && r.net) r.net.feed(w)
  }
}
/** React to the party: the panel, the menu following the host, a race being lined up or started. */
function netSync(): void {
  if (!party || dormant || retired || !woken) return
  const P = party, L = P.lobby
  partyUI?.update({
    role: P.role, me: P.id, name: P.me.name, lobby: L,
    joining: P.joinState ? { id: P.joinState.id, failed: P.joinState.failed, name: P.joinState.name || (P.list().find((x) => x.id === P.joinState!.id)?.name ?? 'THE HOST') } : null, notes: P.list(), links: P.finder?.up() ?? 0, error: P.error, looking: !P.finder,
    field: fieldOf(L?.course ?? course.def.id), aiNames: (race.all.length ? race.all : race.racers).slice(1).map((r) => netOrig.get(r)?.name ?? r.name),
    shipName: (n) => MODELS[n] ?? '?',
    courseName: (id) => COURSES.find((c) => c.id === id)?.name ?? id.toUpperCase(),
  })
  // (The sharp menu follows the party: in one or not, host or guest, the dogfight's numbers — its view is drawn on showCourse.)
  if (tmenu && mode === 'title') {
    const sig = L ? `${P.role}|${L.mode}|${L.members.length}|${L.rules.frags}|${L.rules.ai}|${L.rules.aiLevel}` : ''
    if (sig !== tmenuParty) { tmenuParty = sig; tmenu.render(menuView()) }
  }
  if (!L) {
    if (net) { netEnd(); if (mode === 'race') toTitle() }
    if (netWasIn && P.error) partyUI?.notice(P.error)
    if (netWasIn) { netWasIn = false; document.body.classList.remove('party-guest-run'); if (mode === 'title') showCourse() }
    return
  }
  netWasIn = true
  document.body.classList.toggle('party-guest-run', P.role === 'guest')
  if (!pvpOn() && pvpEl.style.display !== 'none') pvpEl.style.display = 'none'
  document.body.classList.toggle('pvp', pvpOn())
  if (mode === 'title') {
    // A guest's menu shows the host's pick.
    if (P.role === 'guest' && (L.state === 'lobby' || L.state === 'results')) {
      const i = COURSES.findIndex((c) => c.id === L.course)
      if (i >= 0 && i !== pickedCourse && biomeOf(L.course) === BIOME) { pickedCourse = i; showCourse() }
      // The host's pick in another world: this menu goes there too, once the pick has held 1.5 s (a host clicking through
      // the worlds would otherwise send every guest through a load a click). It stayed on its own world, "HOST PICKS"
      // over a world the host wasn't in, until the race started.
      if (i >= 0 && biomeOf(L.course) !== BIOME) {
        if (netFollow.id !== L.course) netFollow = { id: L.course, since: performance.now() }
        else if (performance.now() - netFollow.since > 1500 && !swapPending) swapTo(L.course, false)
      }
      if ((L.mode === 'duel' ? 'duel' : 'race') !== subMode && (L.mode === 'race' || L.mode === 'duel')) { subMode = L.mode === 'duel' ? 'duel' : 'race'; showCourse() }
      const tab = L.mode === 'race' || L.mode === 'duel' ? 'race' : L.mode
      if (tab !== menuMode) { menuMode = tab; showCourse() }
    }
    netStartLabel()
    // A party race's RACERS: the party's grid (players + AI), not the course's own field.
    if (L.mode === 'race' || L.mode === 'duel') {
      const field = fieldOf(L.course), n = L.mode === 'duel' ? Math.min(2, L.members.length) : Math.min(64, L.members.length) + Math.min(Math.max(0, field - L.members.length), L.rules.ai < 0 ? field : L.rules.ai)
      for (const c of $('#tp-stats').children) if ((c as HTMLElement).querySelector('small')?.textContent === 'Racers') { const b = (c as HTMLElement).querySelector('b'); if (b && b.textContent !== String(n)) b.textContent = String(n) }
    }
    // A party's HUNT is the dogfight: its card says so (it described the solo waves — "6 waves, your best").
    if (L.mode === 'hunt') {
      const cell = (v: string, l: string) => `<div><b>${v}</b><small>${l}</small></div>`
      const html = cell(`FIRST TO ${L.rules.frags}`, 'Kills') + cell(String(L.members.length), 'Pilots') + cell('3 S', 'Respawn') + cell('~25', 'Hits to down')
      if ($('#tp-stats').innerHTML !== html) { $('#tp-stats').innerHTML = html; $('#tp-name').textContent = 'DOGFIGHT'; $('#tp-blurb').textContent = 'Everyone in one sky, guns and missiles. No drones.' }
    }
  }
  if (L.race > netStarted && (L.state === 'loading' || L.state === 'racing')) {
    const here = course.def.id === L.course
    if (!here) { if (!swapPending) swapTo(L.course, false) }
    else if (L.state === 'loading' && netLoadedFor !== L.race) { netLoadedFor = L.race; ensureField(L.grid.length); P.markLoaded() }
    else if (L.state === 'racing' && L.goAt > 0 && L.grid.includes(P.id)) netStartRace(L)
    else if (L.state === 'racing' && L.goAt > 0 && netWatchWanted && mode === 'title' && (L.mode === 'race' || L.mode === 'duel')) netWatchRace(L)
  }
  // The host back in the lobby (from a race's results, FREE ROAM or a dogfight): everyone back with them — a guest still
  // racing, or on their results, was left there (the UI critic).
  if (L.state === 'lobby' && net && mode !== 'title' && P.role === 'guest') toTitle()
  // Results in a party: the buttons say they take everyone.
  if (overlay && !$('#over').classList.contains('hide')) {
    // (Plain names — "· ALL" was cryptic; the line under them says everyone comes. A guest's footer names the host,
    //  centred — "THE HOST STARTS…" sat off to the left: the UI critic, round 2. And GG is a key away.)
    const again = L.mode === 'hunt' ? 'REMATCH' : 'RACE AGAIN'
    const hostName = L.members.find((m) => m.host)?.name ?? 'THE HOST'
    const btns = $('#over .btns') as HTMLElement
    if (btns.dataset.host !== hostName) btns.dataset.host = hostName
    // (Keyed on its own mark: the party's RACE AGAIN is the solo label too, so the text can't tell them apart.)
    if (btns.dataset.pt !== again) {
      btns.dataset.pt = again
      $('#b-again').textContent = again; $('#b-next').textContent = 'NEXT COURSE'; $('#b-menu').textContent = 'BACK TO LOBBY'
      $('#over .go').innerHTML = P.role === 'host' ? `<span class="kc">R</span>${again} · EVERYONE COMES <span class="kc">1</span>GG <span class="kc">ESC</span>KEEP FLYING` : '<span class="kc">1</span>GG <span class="kc">ESC</span>KEEP FLYING'
    }
  }
  // Mid-race: a player who left — their craft goes (no frozen puppet on the line).
  if (net && mode !== 'title') for (const r of [...race.racers]) {
    if (!r.pilot || L.members.some((m) => m.id === r.pilot)) continue
    pop(`${r.name} LEFT THE PARTY`)
    race.racers.splice(race.racers.indexOf(r), 1)
    const v = visuals.get(r.p); if (v) v.craft.root.visible = false
    r.p.reset(1e7, 1e7, 0, 0)
  }
  if (P.role === 'host' && L.state === 'loading') hostMaybeGo()
}
/** Host: the menu's pick is the party's (course, world, mode) while it waits in the lobby. */
function netHostSync(): void {
  const L = party?.lobby
  if (!L || party!.role !== 'host' || (L.state !== 'lobby' && L.state !== 'results') || dormant || retired || !woken) return
  const id = COURSES[pickedCourse]?.id, m = lobbyMode()
  if (id && (L.course !== id || L.mode !== m)) party!.set({ course: id, world: biomeOf(id), mode: m })
}
// ── HUNT together = PvP (the user's pick, 2026-12-13): players dogfight with HUNT's guns and missiles ──
// Rounds: the shooter sends its rounds; every machine flies them and decides only whether one hit ITSELF (the code
// that let enemy rounds hit you) — so a hit is judged where the victim really is. Missiles: the shooter flies them
// and judges the hit (a lock is on a puppet here), and tells the victim. A death names who hit it last (8 s).
const pvpWin = () => party?.lobby?.rules.frags ?? 10
/** Player against player: HUNT's craft are built to take a drone swarm (100 hull, 1 a round — ~100 hits, several
 *  overheated bursts). Here ~25 rounds (2 s on target, inside one heat window) or three missiles bring one down. */
const PVP_GUN_DMG = 4, PVP_MSL_DMG = 40
let pvpKills = new Map<number, number>(), pvpDeaths = new Map<number, number>()
let pvpLast = { slot: -1, t: -99 }, pvpOver = false, pvpLockT = 0
const pvpGun: number[] = []
const pvpTargetsList: Target[] = []
function pvpOn(): boolean { return !!net && mode === 'hunt' && party?.lobby?.mode === 'hunt' }
/** Every other player as a missile / aim target: a hit is sent to them. */
function pvpTargets(): Target[] {
  pvpTargetsList.length = 0
  for (const r of race.racers) {
    if (!r.pilot || !r.net) continue
    const slot = r.gridSlot!
    pvpTargetsList.push({
      pos: r.p.pos, vel: r.p.vel, radius: 12, slot,
      get alive() { return !r.p.dead && !!r.net && !r.net.stale() },
      hit: (dmg: number) => { party?.sendEvent({ k: 'mhit', race: net!.race, to: slot, from: net!.mySlot, dmg }); hitMark(false) },
    } as Target & { slot: number })
  }
  return pvpTargetsList
}
function pvpHitBy(slot: number): void { pvpLast = { slot, t: runTime } }
function pvpName(slot: number): string {
  if (!net) return '?'
  if (slot === net.mySlot) return race.racers[0].name === 'YOU' ? myName : race.racers[0].name
  return net.bySlot.get(slot)?.name ?? '?'
}
/** My craft lost: the kill goes to whoever hit me last (within 8 s), for everyone. */
function pvpDied(): void {
  const killer = runTime - pvpLast.t < 8 ? pvpLast.slot : -1
  flash(killer >= 0 ? `SHOT DOWN BY ${pvpName(killer)} · BACK IN 3` : 'YOU CRASHED · BACK IN 3')
  const e = { k: 'kill', race: net!.race, victim: net!.mySlot, killer }
  party?.sendEvent(e)
  pvpKill(e.killer, e.victim)
  pvpLast = { slot: -1, t: -99 }
}
function pvpKill(killer: number, victim: number): void {
  pvpDeaths.set(victim, (pvpDeaths.get(victim) ?? 0) + 1)
  { const vr = net!.bySlot.get(victim); if (vr && victim !== net!.mySlot) pvpDown.set(vr, performance.now() + 3200) }
  if (killer >= 0 && killer !== victim) pvpKills.set(killer, (pvpKills.get(killer) ?? 0) + 1)
  const me = net!.mySlot
  const nm = (s: number) => (s === me ? 'YOU' : pvpName(s))
  pop(killer < 0 ? `${nm(victim)} CRASHED` : `${nm(killer)}  ▸  ${nm(victim)}`)
  if (killer === me) { flash('KILL'); sound.hit(true); hitMark(true); score = pvpKills.get(me) ?? 0 }
  pvpBoard()
  // The host calls the match: first to PVP_WIN.
  if (party?.role === 'host' && killer >= 0 && (pvpKills.get(killer) ?? 0) >= pvpWin() && !pvpOver) {
    party.sendEvent({ k: 'pvpend', race: net!.race, winner: killer })
    pvpEnd(killer)
  }
}
/** A round struck me (an enemy's, or a party friend's: `from` its slot). */
function roundHitMe(from: number, dmg: number, vel: THREE.Vector3): void {
  if (from >= 0) pvpHitBy(from)
  flight.damage(dmg); damageFlash = Math.min(1, damageFlash + 0.35); shake(0.25); sound.hit(true); dmgFrom(vel)
}
/** My rounds fired this step, to everyone (absolute places), stamped with the step's party time. */
function pvpFlush(): void {
  if (!pvpGun.length || !pvpOn()) { pvpGun.length = 0; return }
  party?.sendEvent({ k: 'gun', race: net!.race, s: net!.mySlot, t: Math.round(netStepTime() * 1000) / 1000, r: pvpGun.map((v) => Math.round(v * 10) / 10) })
  pvpGun.length = 0
}
rounds.onMine = (r) => { if (pvpOn()) pvpGun.push(r.pos.x - worldShift.x, r.pos.y, r.pos.z - worldShift.y, r.vel.x, r.vel.y, r.vel.z) }
missiles.onLock = (t) => { if (pvpOn()) { const slot = [...(net?.bySlot ?? [])].find(([, r]) => r.p.pos === t.pos)?.[0]; if (slot !== undefined) party?.sendEvent({ k: 'lock', race: net!.race, to: slot }) } }
/** Others' missiles, flown here for the look — homing on their target (you, if it's you); the hit is the shooter's. */
const remoteMsl = new Missiles()
remoteMsl.mesh.frustumCulled = false
scene.add(remoteMsl.mesh)
const remoteShooters = new Map<object, { pos: THREE.Vector3; vel: THREE.Vector3; fwd: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3 }>()
missiles.onLaunch = ((was) => (m: Parameters<NonNullable<typeof missiles.onLaunch>>[0]) => {
  was?.(m)
  if (!pvpOn()) return
  const to = (m.target as (Target & { slot?: number }) | null)?.slot ?? -1
  party?.sendEvent({ k: 'msl', race: net!.race, s: net!.mySlot, to, p: [m.pos.x - worldShift.x, m.pos.y, m.pos.z - worldShift.y, m.vel.x, m.vel.y, m.vel.z].map((v) => Math.round(v * 10) / 10) })
})(missiles.onLaunch)
const meTarget: Target = { pos: flight.pos, vel: flight.vel, radius: 9, get alive() { return !player.dead }, hit: () => {} } as Target
const UP = new THREE.Vector3(0, 1, 0)
function remoteMslLaunch(s: number, to: number, p: number[]): void {
  const m = remoteMsl.items.find((x) => !x.on)
  const shooter = net?.bySlot.get(s)
  if (!m || !shooter) return
  m.on = true; m.life = MISSILE.life; m.travelled = 0
  m.pos.set(p[0] + worldShift.x, p[1], p[2] + worldShift.y); m.prev.copy(m.pos); m.vel.set(p[3], p[4], p[5])
  m.target = to === net!.mySlot ? meTarget : (pvpTargets().find((t) => (t as Target & { slot: number }).slot === to) ?? null)
  remoteShooters.set(m, { pos: shooter.p.pos, vel: shooter.p.vel, fwd: shooter.p.fwd, right: shooter.p.right, up: UP })
}
function remoteMslStep(): void {
  // (Each flown from its own shooter's place — arming and top speed are reckoned from the shooter.)
  for (const m of remoteMsl.items) {
    if (!m.on) continue
    const sh = remoteShooters.get(m)
    if (!sh) { m.on = false; continue }
    const keep = remoteMsl.items.map((x) => x.on)
    remoteMsl.items.forEach((x, i) => { if (x !== m) x.on = false; else keep[i] = true })
    remoteMsl.step(STEP, false, sh, m.target ? [m.target] : [], (mm) => { fx.explosion(mm.pos.x, mm.pos.y, mm.pos.z, mm.vel.x * 0.2, mm.vel.y * 0.2, mm.vel.z * 0.2, 0.9); sound.explosion(mm.pos.distanceTo(flight.pos), 0.8, 0) })
    const still = m.on
    remoteMsl.items.forEach((x, i) => { x.on = x === m ? still : keep[i] })
  }
}
/** The party's kills board, top right (yours highlighted). */
const pvpEl = document.createElement('div')
pvpEl.id = 'pvpb'
pvpEl.style.cssText = 'position:fixed;right:var(--edge-x, 3vw);top:var(--edge-y, 4vh);z-index:6;display:none;min-width:220px;padding:8px 10px 10px;font-size:12px;letter-spacing:0.14em;pointer-events:none;background:var(--glass, rgba(8,5,4,0.66));border-top:2px solid var(--hot);border-radius:var(--r, 0)'
{ const st = document.createElement('style'); st.textContent = 'body.pvp #score, body.pvp #craftlives { display: none !important; }'; document.head.appendChild(st) }
document.body.appendChild(pvpEl)
function pvpBoard(): void {
  if (!net || !pvpOn()) { pvpEl.style.display = 'none'; return }
  const rows = [...net.bySlot.entries()].filter(([s, r]) => r.pilot || s === net!.mySlot).map(([s]) => ({ s, k: pvpKills.get(s) ?? 0, d: pvpDeaths.get(s) ?? 0 })).sort((a, b) => b.k - a.k || a.d - b.d)
  const row = (a: string, b: string, c: string, style: string) => `<div style="display:grid;grid-template-columns:1fr 26px 26px;gap:8px;padding:3px 8px;margin-bottom:1px;${style}"><span>${a}</span><span style="text-align:right">${b}</span><span style="text-align:right;opacity:.7">${c}</span></div>`
  pvpEl.innerHTML = `<div style="color:var(--hot);font-weight:700;margin-bottom:6px">DOGFIGHT · FIRST TO ${pvpWin()}</div>` + row('PILOT', 'K', 'D', 'opacity:.55;font-size:10px') + rows.slice(0, 8).map((x) => row(x.s === net!.mySlot ? 'YOU' : pvpName(x.s), String(x.k), String(x.d), `background:${x.s === net!.mySlot ? 'rgba(255,106,26,0.32);font-weight:700' : 'rgba(8,10,14,0.5)'};border-left:3px solid ${hex(net!.bySlot.get(x.s)?.color ?? 0xffffff)}`)).join('')
  pvpEl.style.display = 'block'
}
function pvpEnd(winner: number): void {
  if (pvpOver) return
  pvpOver = true
  if (party?.role === 'host' && party.lobby) party.set({ state: 'results' })
  overlay = true
  const won = winner === net!.mySlot
  $('#over-h').textContent = won ? 'YOU WIN THE DOGFIGHT' : `${pvpName(winner)} WINS`
  $('#over-stats').innerHTML = `KILLS ${pvpKills.get(net!.mySlot) ?? 0} · DEATHS ${pvpDeaths.get(net!.mySlot) ?? 0}`
  const rows = [...net!.bySlot.entries()].filter(([s, r]) => r.pilot || s === net!.mySlot).map(([s]) => ({ s, k: pvpKills.get(s) ?? 0, d: pvpDeaths.get(s) ?? 0 })).sort((a, b) => b.k - a.k || a.d - b.d)
  $('#res').innerHTML = rows.map((x, i) => `<tr${x.s === net!.mySlot ? ' class="me"' : ''}><td>${i + 1}</td><td style="color:${hex(net!.bySlot.get(x.s)?.color ?? 0xffffff)};font-weight:700">${pvpName(x.s)}</td><td>${x.k} KILLS · ${x.d} DEATHS</td></tr>`).join('')
  resultsOpen = false
  ;($('#dl-inputs') as HTMLAnchorElement).hidden = true
  OUI?.results(null)
  $('#b-again').textContent = 'REMATCH'; ($('#b-next') as HTMLElement).hidden = true; bigBtn('#b-again'); delete ($('#over .btns') as HTMLElement).dataset.pt
  $('#over').classList.add('huntover'); $('#over').classList.remove('hide')
  sound.fanfare(won)
}
function netStartHunt(L: Lobby): void {
  netStarted = L.race
  menuMode = 'hunt'
  setPaused(false)
  leaveResults()
  $('#over').classList.add('hide')
  startHunt()
  directorOn = false
  craftLeft = 999
  netApply(L)
  pvpKills = new Map(); pvpDeaths = new Map(); pvpLast = { slot: -1, t: -99 }; pvpOver = false; score = 0
  // Spread round the meeting point, each facing it (2.5 km out): the same place for everyone, whose world shift is 0
  // at the start of a hunt.
  // A head-on merge on the hunt's own checked start (huntSpawn cleared 9 km of air ahead): even slots there facing
  // ahead, odd slots 3 km down that run facing back — the fight starts at once. Each side spread 300 m. (A ring of
  // spawns each searched for clear air put players 15+ km apart; line abreast spent the first minute turning round.)
  const n = Math.max(1, L.grid.length), side = net!.mySlot % 2, inSide = Math.floor(net!.mySlot / 2), perSide = Math.ceil(n / 2) - (side && n % 2 ? 1 : 0)
  const off = (inSide - (Math.max(1, perSide) - 1) / 2) * 300
  const h0 = Math.atan2(flight.fwd.x, flight.fwd.z)
  const nx = flight.pos.x + flight.right.x * off + (side ? flight.fwd.x * 3000 : 0), nz = flight.pos.z + flight.right.z * off + (side ? flight.fwd.z * 3000 : 0)
  const alt = Math.max(400, flight.pos.y - groundH(flight.pos.x, flight.pos.z))
  flight.reset(nx, nz, side ? h0 + Math.PI : h0, alt, Math.max(2, flight.speed / MACH))
  flight.huntRules = true
  flight.ghost = 3
  flight.syncTo(player)
  fcam.snap()
  pvpBoard()
}
/** LAN party quick chat (keys 1–4): a line in everyone's feed, and on the sender's tag for 3 s. */
const CHAT = ['GG', 'NICE ONE', 'WAIT UP', 'CATCH ME']
/** A racer's tag text: its name, and a quick-chat line for 3 s. */
/** The friends still racing, once you're over the line (a party race, the finish camera on). */
function watchList(): Racer[] {
  if (!net || mode !== 'race' || !spectate || !race.racers[0].finished || race.isAir || course.def.chase || race.aval) return []
  const live = (r: Racer) => !r.finished && r.buried === undefined && !r.net?.stale() && !!visuals.get(r.p)?.craft.root.visible
  const l = race.racers.filter((r) => r.pilot && live(r))
  if (!netWatching || l.length) return l
  // (Watching from outside the race: no friend still out there — whoever is; at the end, the last one watched. Never
  //  the parked craft of your own.)
  const any = race.racers.filter((r) => r !== race.racers[0] && live(r))
  return any.length ? any : watchLast ? [watchLast] : []
}
function watchTarget(): Racer | null {
  const l = watchList()
  const w = l.length ? l[watchIdx % l.length] : null
  if (w && netWatching) watchLast = w
  return w
}
/** Joined late, START pressed: the race under way watched — lined up as a guest (not on the grid), your own craft
 *  parked out of it as if over the line, the finish camera on the field. */
function netWatchRace(L: Lobby): void {
  netWatchWanted = false
  watchCamFor = null
  netStartRace(L)
  netWatching = true
  watchLast = null
  const me = race.racers[0]
  me.p.reset(1e7, 1e7, 0, 0); me.finished = true; me.finishTime = 1e9
  forced = NO_CONTROL
  spectate = true
  race.countdown = 0
  document.body.classList.add('watching')
}
/** "WATCHING KESHAV · P3 · 12.4 KM TO GO", over the results — written only when it changes. */
function watchLine(): void {
  const l = watchList(), w = l.length ? l[watchIdx % l.length] : null
  const pl = w ? w.place - (netWatching && race.racers[0].place < w.place ? 1 : 0) : 0
  const t = w ? `WATCHING <b style="color:${hex(w.color)}">${w.name}</b> · P${pl} · ${(race.toGo(w) / 1000).toFixed(1)} KM TO GO${netWatching ? ' · YOU RACE THE NEXT ONE' : ''}${l.length > 1 ? ` <span class="kc">${input.usingPad ? 'A' : 'TAB'}</span> NEXT` : ''} <span class="kc">${input.usingPad ? 'Y' : 'C'}</span> CAMERA` : ''
  if (t === watchShown) return
  watchShown = t
  if (!watchEl) { watchEl = document.createElement('div'); watchEl.id = 'watch'; document.body.appendChild(watchEl) }
  watchEl.innerHTML = t
  watchEl.style.display = t ? 'block' : 'none'
}
function tagName(r: Racer): string {
  return r.net?.stale() ? `${r.name} · LOST SIGNAL` : r.name
}
/** A friend's quick-chat line, 3 s: its own bubble over their tag ("· GG" after the name read as a stat — the UI critic). */
function tagChat(r: Racer): string {
  const c = chatTag.get(r); return c && performance.now() < c.until ? c.text : ''
}
/** A tag's chat bubble, written only when it changes. */
function setTagChat(d: HTMLElement, t: string): void {
  if (d.dataset.ch === t) return
  d.dataset.ch = t
  d.querySelector('em')!.textContent = t
  d.classList.toggle('chat', !!t)
}
let chatAt = 0
function netChat(i: number): void {
  if (!party?.lobby || performance.now() - chatAt < 1500) return
  chatAt = performance.now()
  party.sendEvent({ k: 'chat', id: party.id, i })
  chatShow(party.id, i)
}
function chatShow(id: string, i: number): void {
  const L = party?.lobby
  const m = L?.members.find((x) => x.id === id)
  if (!m || !CHAT[i]) return
  const who = id === party!.id ? 'YOU' : m.name
  if (mode === 'title') partyUI?.notice(`${who}: ${CHAT[i]}`)
  else { pop(`${who}: ${CHAT[i]}`, 'chatmsg'); const d = $('#pops').firstElementChild as HTMLElement | null; if (d) d.style.setProperty('--c', partyColor(m.slot)) }
  // On their ship's tag, 3 s (racers borrowed for the party carry the pilot's id).
  const r = race.racers.find((x) => x.pilot === id)
  if (r) chatTag.set(r, { text: CHAT[i], until: performance.now() + 3000 })
}
/** PvP's messages: others' rounds, missile hits on me, kills, locks on me, the match's end. */
function pvpEvent(e: { k?: string; race?: number; s?: number; t?: number; r?: number[]; to?: number; from?: number; dmg?: number; killer?: number; victim?: number; winner?: number }): void {
  if (!net || e.race !== net.race || mode !== 'hunt') return
  if (e.k === 'gun' && e.r) {
    // Fired `age` ago on the shooter's machine: each round is put where it is now, not where it left the gun. (Spawned
    // late at the muzzle, a round crossing your path at Mach 5 passed ~50 m behind you per 30 ms of Wi-Fi: the shooter
    // saw a hit, you took none.) The stretch it flew meanwhile is swept against where you were over it (you, carried
    // back along your velocity): a close shot that landed before it arrived still lands.
    const age = typeof e.t === 'number' ? THREE.MathUtils.clamp(netTime() - e.t, 0, 0.3) : 0
    for (let i = 0; i + 5 < e.r.length; i += 6) {
      tmp.set(e.r[i] + worldShift.x, e.r[i + 1], e.r[i + 2] + worldShift.y); tmp2.set(e.r[i + 3], e.r[i + 4], e.r[i + 5])
      if (age > 0) {
        if (!player.dead && flight.ghost <= 0) {
          // d(s) = round(s) − me(s), s in [0, age]: me(s) = me now − my velocity · (age − s).
          tmp3.copy(tmp).sub(flight.pos).addScaledVector(flight.vel, age)
          const rx = tmp2.x - flight.vel.x, ry = tmp2.y - flight.vel.y, rz = tmp2.z - flight.vel.z, rr = rx * rx + ry * ry + rz * rz
          const s = rr > 1e-6 ? THREE.MathUtils.clamp(-(tmp3.x * rx + tmp3.y * ry + tmp3.z * rz) / rr, 0, age) : 0
          if (Math.hypot(tmp3.x + rx * s, tmp3.y + ry * s, tmp3.z + rz * s) < 9) { roundHitMe(e.s ?? -1, PVP_GUN_DMG, tmp2); continue }
        }
        tmp.addScaledVector(tmp2, age)
      }
      if (CANNON.life - age > 0) rounds.spawn(tmp, tmp2, CANNON.life - age, false, PVP_GUN_DMG, e.s ?? -1)
    }
  } else if (e.k === 'mhit' && e.to === net.mySlot && !player.dead && flight.ghost <= 0) {
    pvpHitBy(e.from ?? -1); flight.damage(PVP_MSL_DMG); damageFlash = 1; shake(0.6); sound.hit(true)
    fx.explosion(flight.pos.x, flight.pos.y, flight.pos.z, flight.vel.x * 0.5, flight.vel.y * 0.5, flight.vel.z * 0.5, 0.9)
  } else if (e.k === 'kill' && e.victim !== undefined) pvpKill(e.killer ?? -1, e.victim)
  else if (e.k === 'lock' && e.to === net.mySlot) { if (performance.now() - pvpLockT > 400) { pvpLockT = performance.now(); sound.beep(true); warn('LOCKED ON', 'BREAK TURN'); warnT = 1.2 } }
  else if (e.k === 'pvpend' && e.winner !== undefined) pvpEnd(e.winner)
  else if (e.k === 'msl' && e.r === undefined && Array.isArray((e as { p?: number[] }).p)) remoteMslLaunch(e.s ?? -1, e.to ?? -1, (e as { p: number[] }).p)
}

if (!NET_OFF) {
  try { party = getParty({ name: myName, ship: shipPick, paint: { ...myPaint } }) } catch { party = null }
}
if (party) {
  const P = party
  partyUI = new PartyUI({
    host: () => { void P.hostParty({ mode: lobbyMode(), course: course.def.id, world: biomeOf(course.def.id), rules: { ...DEFAULT_RULES } }) },
    join: (id) => { void P.join(id) },
    leave: () => { P.leave(); if (net) { netEnd(); toTitle() } },
    rules: (patch) => { if (P.lobby) P.set({ rules: { ...P.lobby.rules, ...patch } }) },
    rename: (n) => { try { localStorage.setItem('dbu-name', n) } catch { /* blocked */ } P.setMe({ name: n }) },
  })
  // (This world's ship and paint, which the party may have from another world's boot.)
  P.setMe({ ship: shipPick, paint: { ...myPaint } })
  // Crashes: the wreck's blast, tear and debris are drawn from the crash's moment — sent reliably to everyone, played on
  // the puppet; a spire it broke goes for everyone too (the world must match).
  for (const r of race.racers) {
    const was = r.p.onCrashStart
    r.p.onCrashStart = (sev, destroyed, x, y, z, nx, nz) => {
      const hf = r.p.hitFixed
      was?.(sev, destroyed, x, y, z, nx, nz)
      if (net && !r.net && (r === race.racers[0] || (net.host && r.ai)) && r.gridSlot !== undefined) P.sendEvent({ k: 'crash', race: net.race, slot: r.gridSlot, a: [sev, destroyed, x, y, z, nx, nz], hf })
    }
  }
  const onEvent = (_from: string, ev: unknown) => {
    if (dormant || retired || !woken) return
    { const c = ev as { k?: string; id?: string; i?: number }; if (c.k === 'chat' && c.id && c.i !== undefined) { chatShow(c.id, c.i); return } }
    { const c = ev as { k?: string }; if (c.k === 'pilot') { pilotHeard(ev as Parameters<typeof pilotHeard>[0]); return } if (c.k === 'chasers') { chasersHeard(ev as Parameters<typeof chasersHeard>[0]); return } if (c.k === 'scav') { scavHeard(ev as Parameters<typeof scavHeard>[0]); return } if (c.k === 'evx') { evxHeard(ev as Parameters<typeof evxHeard>[0]); return } }
    pvpEvent(ev as Parameters<typeof pvpEvent>[0])
    const e = ev as { k?: string; race?: number; slot?: number; a?: [number, boolean, number, number, number, number, number]; hf?: number }
    if (!net || dormant || retired || !woken || e.k !== 'crash' || e.race !== net.race || !e.a) return
    const r = net.bySlot.get(e.slot ?? -1)
    if (!r || !r.net) return
    // (The wreck's debris goes the way it was going, and as hard as it hit.)
    r.p.crashVel.copy(r.p.vel); r.p.crashSev = e.a[0]; r.p.crashSpeed = r.p.vel.length()
    if (e.hf !== undefined && e.hf >= 0) spireBroken(e.hf, r.p)
    r.p.onCrashStart?.(...e.a)
  }
  // (Tests: ?netsim=latency,jitter,loss — incoming craft states held back latency ± jitter ms and some % dropped, as a
  //  busy Wi-Fi would: tools/netlab/mpsmooth.mjs measures the puppets' error and snaps under it.)
  const NETSIM = (params.get('netsim') ?? '').split(',').map(Number)
  const recv = NETSIM[0] >= 0 && params.has('netsim') ? (buf: ArrayBuffer) => {
    if (Math.random() * 100 < (NETSIM[2] || 0)) return
    const copy = buf.slice(0)
    setTimeout(() => netRecv(copy), Math.max(0, NETSIM[0] + (Math.random() * 2 - 1) * (NETSIM[1] || 0)))
  } : netRecv
  const evRecv = NETSIM[0] > 0 && params.has('netsim') ? (from: string, ev: unknown) => { setTimeout(() => onEvent(from, ev), NETSIM[0]) } : onEvent
  const offs = [P.changed.on(netSync), P.notes.on(netSync), P.states.on(recv), P.events.on(evRecv)]
  window.addEventListener('pagehide', () => offs.forEach((f) => f()))
  window.setInterval(() => { netSync(); netHostSync() }, 400)
  // Start looking once the menu is up and idle (one STUN probe, two broker sockets).
  // (1 s after boot: a friend opening the page sees the party sooner; the menu's first frames are drawn by then.)
  if (!WARM) setTimeout(() => { void P.look() }, 1000)
}

// Test hooks for tools/.
// ── savestates (tests): every primitive, vector and plain sub-object of an object, copied and put back ──
type SimSnap = { p: Record<string, unknown>; race: Record<string, unknown>; racers: { r: Record<string, unknown>; p: Record<string, unknown>; c: Record<string, unknown>; fl?: Record<string, unknown> | null; buried?: number }[]; fc?: Partial<FlightControls>; aval?: { s: number; v: number } | null; pacer?: { s: number; v: number; cruise: boolean } | null; rng: number; runTime: number; missedCount: number; time: number; repair: number[] }
function snapObj(o: object): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [k, v] of Object.entries(o)) {
    if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') out[k] = v
    else if (v && typeof (v as { clone?: unknown }).clone === 'function' && ((v as THREE.Vector3).isVector3 || (v as THREE.Quaternion).isQuaternion || (v as THREE.Vector2).isVector2 || (v as THREE.Euler).isEuler)) out[k] = (v as THREE.Vector3).clone()
    else if (v instanceof Float32Array || v instanceof Float64Array) out[k] = v.slice()
    else if (Array.isArray(v) && v.every((x) => typeof x === 'number')) out[k] = v.slice()
  }
  return out
}
function restoreObj(o: object, st: Record<string, unknown>): void {
  const t = o as Record<string, unknown>
  for (const [k, v] of Object.entries(st)) {
    const cur = t[k] as { copy?: (x: unknown) => void } | undefined
    if (cur && typeof cur.copy === 'function' && v && typeof (v as { clone?: unknown }).clone === 'function') cur.copy(v)
    else if (v instanceof Float32Array || v instanceof Float64Array) t[k] = v.slice()
    else if (Array.isArray(v)) t[k] = v.slice()
    else t[k] = v
  }
}
const g = {
  /** Tests (perf A/B): the clouds' height levels forced on (1) or off (0), null back to the tier's. */
  setSlab: (k: number | null) => { slabForce = k; const u = (world.sky.material as THREE.ShaderMaterial).uniforms; if (k !== null) u.uCloudSlab.value = k },
  /** Tests (perf A/B): the light shafts' multiplier forced (0 off), null back to the URL's. */
  setRays: (k: number | null) => { raysForce = k },
  /** Tests (perf A/B): the fog banks forced on (1) or off (0), null back to the URL's choice; their uniform attached now. */
  setFogBanks: (k: number | null) => { fogbForce = k; fogUniT = 0; MOUND_U.uFogBank.value.x = k ?? 0; scene.traverse((o) => { const ms = (o as THREE.Mesh).material; if (!ms) return; for (const m of Array.isArray(ms) ? ms : [ms]) { const sm = m as THREE.ShaderMaterial; if (sm.isShaderMaterial && sm.uniforms && !sm.uniforms.uFogBank && sm.fragmentShader.includes('uFogBank')) { sm.uniforms.uFogBank = MOUND_U.uFogBank; sm.needsUpdate = true } } }) },
  ready: true,
  /** Tests: the instant replay (T), its state, its clip (S). */
  replay: () => instantReplay(), replayEnd: () => endInstantReplay(), replaySave: () => replaySave(),
  replayShot: (k: string) => { rcam.auto = false; rcam.cut(k as Parameters<typeof rcam.cut>[0]) },
  /** Tests: the scene (which objects use a program that linked late — scratchpad progprobe). */
  sceneRef: () => scene,
  /** Tests: a hash of the ground's height over an n×n grid (step m) round (x0, z0) — the same code must give the same. */
  groundHash: (x0: number, z0: number, step: number, n: number): string => { let h = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = groundH(x0 + (i - n / 2) * step, z0 + (j - n / 2) * step); h = (Math.imul(h, 31) + Math.round(v * 1e6)) | 0 } return h.toString(16) },
  /** Tests: the nearest breakable spire ahead (200 m+) broken as a hard hit would, toppling. Its distance, or −1. */
  /** Tests: the nearest breakable spire ahead (m), or −1. */
  toppleNear: (): number => { let bd = -1; for (let i = 0; ; i++) { const it = world.fixedAt(i); if (!it) break; if (!world.breakable(i)) continue; const dx = it.x - player.pos.x, dz = it.z - player.pos.z, d = Math.hypot(dx, dz); if (d > 250 && dx * player.fwd.x + dz * player.fwd.z > d * 0.75 && (bd < 0 || d < bd)) bd = d } return Math.round(bd) },
  toppleTest: (): number => {
    let best = -1, bd = 1e9
    for (let i = 0; ; i++) { const it = world.fixedAt(i); if (!it) break; if (!world.breakable(i)) continue; const dx = it.x - player.pos.x, dz = it.z - player.pos.z, d = Math.hypot(dx, dz); if (d > 250 && d < Math.min(bd, 2500) && dx * player.fwd.x + dz * player.fwd.z > d * 0.75) { bd = d; best = i } }
    if (best < 0) return -1
    world.breakFixed(best); player.crashVel.copy(player.fwd).multiplyScalar(2000); player.crashSev = 3; spireBroken(best, player)
    return Math.round(bd)
  },
  replayAt: (u: number) => replaySeek(rp.start + u * (rp.end - rp.start)),
  /** Tests: the wake's uniforms (src/scatter.ts). */
  wakeU: WAKE_U, set wakeHold(v: boolean) { wakeHold = v },
  /** Tests: put you `back` m behind the held pilot `name`, its way, at `mach` — on the ground or flying, as you are. */
  pilotMeet: (name: string, back = 250, mach = 4) => {
    const s = pslots.find((x) => x.pilot?.name === name); if (!s) return false
    const h = s.p.heading, x = s.p.pos.x - Math.sin(h) * back, z = s.p.pos.z - Math.cos(h) * back
    if (freeAir) { flight.setAttitude(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), mach * MACH); flight.pos.set(x, s.p.pos.y + 40, z); flight.prev.copy(flight.pos) }
    else player.reset(x, z, h, mach)
    return true
  },
  /** Tests: you `back` m behind the nearest out pilot of `crew`, at `mach` (its name, or null). */
  pilotGo: (crew: string, back = 300, mach = 1.2) => {
    pilotPool(); const t = pilotClock(), me = freeMe(), ax = me.x - worldShift.x, az = me.z - worldShift.y
    let best: { n: string; x: number; z: number; h: number } | null = null, bd = Infinity
    for (const q of pworld!.near(ax, az, [])) { if (q.crew !== crew) continue; pilotAt(q, t, pwhere); if (!pwhere.out) continue; const d = Math.hypot(pwhere.x - ax, pwhere.z - az); if (d < bd) { bd = d; best = { n: q.name, x: pwhere.x + worldShift.x - pwhere.hx * back, z: pwhere.z + worldShift.y - pwhere.hz * back, h: Math.atan2(pwhere.hx, pwhere.hz) } } }
    if (!best) return null
    if (freeAir) { flight.setAttitude(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), best.h), mach * MACH); flight.pos.set(best.x, groundH(best.x, best.z) + 120, best.z); flight.prev.copy(flight.pos) } else player.reset(best.x, best.z, best.h, mach)
    return best.n
  },
  /** Tests (party): the pilot clock, and where a named pilot is now in absolute coordinates (world minus shift). */
  pilotAbs: (id: string) => { pilotPool(); const t = pilotClock(), [cx, cz] = id.split(',').map(Number); for (const q of pworld!.near((cx + 0.5) * 18000, (cz + 0.5) * 18000, [])) if (q.id === id) { pilotAt(q, t, pwhere); return { t, x: Math.round(pwhere.x), z: Math.round(pwhere.z) } } return null },
  get pilotIds() { pilotPool(); const me = freeMe(); return pworld!.near(me.x - worldShift.x, me.z - worldShift.y, []).filter((q) => q.speed > 1000).map((q) => q.id) },
  /** Tests: every street meet near you starts waiting now. */
  meetNow: () => { pilotPool(); const t = pilotClock(), me = freeMe(); let n = 0; for (const q of pworld!.near(me.x - worldShift.x, me.z - worldShift.y, [])) if (q.crew === 'street') { q.at = t - 1; n++ } return n },
  /** Tests: every pilot of `crew` near you out now. */
  crewNow: (crew: string) => { pilotPool(); const t = pilotClock(), me = freeMe(); let n = 0; for (const q of pworld!.near(me.x - worldShift.x, me.z - worldShift.y, [])) if (q.crew === crew) { q.at = t - 1; n++ } return n },
  get pilotState() { return { slots: pslots.filter((s) => s.pilot).map((s) => ({ n: s.pilot!.name, c: s.pilot!.crew, m: s.mode, w: +s.w.toFixed(2), d: Math.round(s.p.pos.distanceTo(freeMe())) })), warden: { ...warden }, moment: pmoment.length, chip: $('#pchip').textContent, card: !$('#pcard').classList.contains('hide') } },
  /** Tests (party): each slotted pilot's id, mode, whose craft it follows (−1 you, else a grid slot), and how far it is from that craft. */
  get pilotSync() { return pslots.filter((s) => s.pilot).map((s) => { const tp = s.tgt >= 0 ? net?.bySlot.get(s.tgt)?.p.pos : freeMe(); return { id: s.pilot!.id, n: s.pilot!.name, c: s.pilot!.crew, m: s.mode, tgt: s.tgt, d: tp ? Math.round(s.p.pos.distanceTo(tp)) : -1 } }) },
  get scavNames() { return pmoment.filter((x) => x.q.crew === 'scavenger').map((x) => `${x.q.name}#${x.q.paint.number}`) },
  /** Tests: a big wreck's scavengers summoned at you (as a big crash would). */
  scavHere: () => { const me = freeMe(); scavengersAt(me.x, me.z) },
  /** Tests (party): the event's scheduled strikes/bombs so far (number, next moment) — equal on every machine. */
  /** Tests: how far the gorge's pines are drawn (m). */
  treeReach: (d: number) => { canyon?.setTreeReach(d) },
  /** Tests: the event's hold on you now — its push, and whose velocity it acts on. */
  get evPush() { const P = wevents.push; return { ax: +P.ax.toFixed(1), az: +P.az.toFixed(1), turb: +P.turb.toFixed(2), drag: +P.drag.toFixed(3), air: freeAir, v: freeVel().toArray().map((x) => +x.toFixed(0)), inside: +((wevents as unknown as { inside?: number }).inside ?? 0).toFixed(2), fog: +EV_U.uEvFog.value.w.toFixed(4) } },
  /** Tests: a landing meteor `ahead` m in front of the camera (big or not). */
  meteorAhead: (ahead: number, big = true) => { camera.getWorldDirection(tmp3); const x = camera.position.x + tmp3.x * ahead, z = camera.position.z + tmp3.z * ahead; wevents.testMeteor(x, z, big, evCtx) },
  get evDebug() { const w = wevents as unknown as { blasts: { t: number; x: number; z: number }[]; puffs: { n: number; mesh: THREE.Mesh }; meteors: { hit: boolean; frag: boolean; dead: number; head: THREE.Vector3 }[]; veilMat: THREE.ShaderMaterial; x: number; z: number }; return { veilA: +w.veilMat.uniforms.uA.value.toFixed(2), dc: Math.round(Math.hypot(camera.position.x - w.x, camera.position.z - w.z)), blasts: w.blasts.map((b) => [+b.t.toFixed(1), Math.round(b.x - camera.position.x), Math.round(b.z - camera.position.z)]), puffN: w.puffs.n, puffVis: w.puffs.mesh.visible, meteors: w.meteors.length, hits: w.meteors.filter((x) => x.hit && x.dead < 0).map((x) => Math.round(x.head.y - groundH(x.head.x, x.head.z))) } },
  get evSched() { const w = wevents as unknown as { sN: number; nextS: number; bN: number; nextB: number }; return { idx: wevents.clockIndex, kind: wevents.kind, age: +wevents.age.toFixed(2), sN: w.sN, nextS: +w.nextS.toFixed(3), bN: w.bN, nextB: +w.nextB.toFixed(3) } },
  get chaserNames() { return pmoment.filter((x) => x.q.crew === 'chaser').map((x) => `${x.q.name}#${x.q.paint.number}`) },
  get mySlot() { return net?.mySlot ?? -1 },
  /** Tests (party): the nearest regular pilot into chase or escort of you, as a bump or a wave would (and told to the party). */
  pilotModeNearest: (md: 'chase' | 'escort') => { const me = freeMe(); let b: PilotSlot | null = null, bd = Infinity; for (const s of pslots) if (s.pilot && !s.pilot.id.startsWith('m')) { const d = s.p.pos.distanceTo(me); if (d < bd) { bd = d; b = s } } if (b) slotMode(b, md, 20); return b?.pilot?.name ?? null },
  pilotBumpNearest: () => { const me = freeMe(); let b: PilotSlot | null = null, bd = Infinity; for (const s of pslots) if (s.pilot) { const d = s.p.pos.distanceTo(me); if (d < bd) { bd = d; b = s } } if (b) pilotBump(b, 1, 0); return b?.pilot?.name ?? null },
  /** Tests: you to (x, z) in FREE ROAM, on the ground or flying as you are. */
  freeTo: (x: number, z: number, h = 0, mach = 3) => { if (freeAir) { flight.pos.set(x, flight.pos.y, z); flight.prev.copy(flight.pos) } else player.reset(x, z, h, mach) },
  /** Tests: a living-world event now, `dist` m ahead of where the camera looks. */
  /** Tests (party): an event forced at an absolute place (world minus shift) — the same on every machine. */
  eventForceAt: (kind: import('./events').EventKind, ax: number, az: number) => { wevents.force(kind, new THREE.Vector3(ax + worldShift.x, 0, az + worldShift.y), 0, 0) },
  get impLog() { return wevents.impLog.map(([k, x, z]) => [k, Math.round(x - worldShift.x), Math.round(z - worldShift.y)]) },
  get meAbs() { const p = freeMe(); return [p.x - worldShift.x, p.z - worldShift.y] },
  eventForce: (kind: import('./events').EventKind, dist = 6000) => { camera.getWorldDirection(tmp3); wevents.force(kind, freeAir ? flight.pos : player.pos, dist, Math.atan2(tmp3.x, tmp3.z)) },
  get eventNext() { return wevents.next(pilotClock()) },
  get eventState() { return { kind: wevents.kind, x: Math.round(wevents.x), z: Math.round(wevents.z), age: wevents.age } },
  get wakeFxState() { return wakeFx.state },
  evU: EV_U,
  /** Tests (perf): ms to draw `count` seeded puffs in front of the camera, alone, GPU-synced. */
  puffBench: (count = 300, n = 4) => {
    const P = new PuffsBench(count); P.look({ dark: new THREE.Color(0.2, 0.21, 0.25), lit: new THREE.Color(1, 1, 1), warm: new THREE.Color(2, 0.7, 0.2), fog: 0.3, soft: 0.3, contrast: 0.3 })
    const sc = new THREE.Scene(); sc.add(P.mesh)
    let sd = 7; const R = () => { sd = (sd * 16807) % 2147483647; return sd / 2147483647 }
    const cp = camera.position, fw = new THREE.Vector3(); camera.getWorldDirection(fw)
    P.begin()
    for (let i = 0; i < count; i++) { const d = 1500 + R() * 4000; P.add(cp.x + fw.x * d + (R() - 0.5) * d * 0.8, cp.y + fw.y * d + (R() - 0.4) * d * 0.4, cp.z + fw.z * d + (R() - 0.5) * d * 0.8, 400 + R() * 900, 0.9, 1, R() < 0.2 ? 1 : 0, R()) }
    P.end(cp)
    const gl = renderer.getContext(), px = new Uint8Array(4)
    renderer.render(sc, camera)
    let best = 1e9
    for (let r = 0; r < 4; r++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) renderer.render(sc, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, (performance.now() - t) / n) }
    P.mesh.geometry.dispose(); (P.mesh.material as THREE.Material).dispose()
    return best
  },
  /** Tests (perf): ms to draw only the events' meshes (and the big wrecks'), GPU-synced, best of 3 batches of n. */
  fxPool: (k: string, v: boolean) => { const o = (fx as unknown as Record<string, { mesh?: THREE.Object3D }>)[k]; if (o?.mesh) o.mesh.visible = v },
  fxDrawMs: (n = 4) => {
    const gl = renderer.getContext(), px = new Uint8Array(4), sc = new THREE.Scene(), pe = wevents.group.parent!, pb = bigWrecks.group.parent!
    sc.add(wevents.group); sc.add(bigWrecks.group)
    let best = 1e9
    for (let r = 0; r < 3; r++) { gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); const t = performance.now(); for (let i = 0; i < n; i++) renderer.render(sc, camera); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); best = Math.min(best, (performance.now() - t) / n) }
    pe.add(wevents.group); pb.add(bigWrecks.group)
    return best
  },
  /** Tests (ablation): the events' meshes and the wake's streaks and birds shown or not. */
  eventsVis: (v: boolean) => { wevents.group.visible = v },
  /** One layer of the events on/off (perf tests): puffs, veil, deck, shafts, bright, glows, ribbons, aurora. */
  evPart: (k: string, v: boolean) => { const w = wevents as unknown as Record<string, unknown>; const o = w[k] as { mesh?: THREE.Object3D } | THREE.Object3D | { mesh: THREE.Object3D }[]; const objs: THREE.Object3D[] = Array.isArray(o) ? o.map((x) => ((x as { mesh?: THREE.Object3D }).mesh ?? (x as unknown as THREE.Object3D))) : [((o as { mesh?: THREE.Object3D }).mesh ?? (o as THREE.Object3D))]; for (const ob of objs) ob.layers.set(v ? 0 : 31) },
  evCull: (v: boolean) => { wevents.murkCull = v },
  evLightDbg: (env: number | null, k: number | null) => { evDbg.env = env; evDbg.k = k },
  ashBoltAhead: (d: number, side = 0) => { const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize(); const x = camera.position.x + f.x * d - f.z * side, z = camera.position.z + f.z * d + f.x * side; (wevents as unknown as { innerBolt: (x: number, z: number, top: number, c: typeof evCtx, dust?: boolean) => void }).innerBolt(x, z, groundH(x, z) + 3200, evCtx, wevents.kind === 'sandstorm') },
  strikeAhead: (d: number, side = 0) => { const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize(); wevents.remoteStrike(camera.position.x + f.x * d - f.z * side, camera.position.z + f.z * d + f.x * side, evCtx) },
  scorchTest: (d: number, r: number, side = 0) => { const f = new THREE.Vector3(); camera.getWorldDirection(f); f.y = 0; f.normalize(); const x = camera.position.x + f.x * d - f.z * side, z = camera.position.z + f.z * d + f.x * side; (wevents as unknown as { scorchAt: (x: number, y: number, z: number, r: number, c: typeof evCtx) => void }).scorchAt(x, groundH(x, z), z, r, evCtx) },
  get scorchDbg() { return { n: EV_U.uScorchN.value, p: EV_U.uScorchP.value.slice(0, EV_U.uScorchN.value).map((v) => [Math.round(v.x - camera.position.x), Math.round(v.y - camera.position.z), v.z, +v.w.toFixed(2)]), y: EV_U.uScorchY.value.slice(0, 2).map((y) => Math.round(y)), camY: Math.round(camera.position.y) } },
  get evPuffN() { return (wevents as unknown as { puffs: { n: number } }).puffs.n },
  testStreaks: (mode: number) => { const f = new THREE.Vector3(); camera.getWorldDirection(f); for (let i = 0; i < 300; i++) { const e = resetE(), d = 20 + Math.random() * 60, s = (Math.random() - 0.5) * 40; e.x = camera.position.x + f.x * d - f.z * s; e.y = camera.position.y + f.y * d + (Math.random() - 0.5) * 20; e.z = camera.position.z + f.z * d + f.x * s; e.vx = 250; e.vz = 0; e.vy = 0; e.life = 3; e.size0 = 4; e.size1 = 3; e.streak = mode; e.r = 2; e.g = 1.5; e.b = 0.8; e.a = 1; e.drag = 0; fx.smoke.emit(e) } },
  get smokeAlive() { return (fx.smoke as unknown as { alive: number }).alive },
  get evInside() { return (wevents as unknown as { inside: number }).inside },
  get evCpu() { const s = [...evMs].sort((a, b) => a - b); return { med: +(s[s.length >> 1] ?? 0).toFixed(2), p95: +(s[Math.floor(s.length * 0.95)] ?? 0).toFixed(2), n: s.length } },
  get drawInfo() { const r = renderer.info.render; return { calls: r.calls, tris: r.triangles } },
  bigWrecksVis: (v: boolean) => { bigWrecks.group.visible = v },
  pilotsVis: (v: boolean) => { for (const s of pslots) if (s.pilot) s.craft.root.visible = v },
  get pilotsShown() { return pslots.filter((s) => s.pilot && s.craft.root.visible).map((s) => Math.round(s.p.pos.distanceTo(camera.position))) },
  wakeFxVis: (v: boolean) => { wakeFx.group.visible = v },
  /** Tests: style runs' state. */
  get styleState() { return { chain: Math.round(style.chain), tricks: style.tricks, mult: style.mult, total: style.total, best: style.best, recent: [...style.recent] } },
  /** Tests: the dare on offer and the dash on. */
  get dareState() { return { kind: dash.slot ? dash.kind : dare.kind, ring: dash.ring.length, dare: dare.slot?.pilot?.name ?? null, dash: dash.slot?.pilot?.name ?? null, tx: dash.tx || dare.tx, tz: dash.tz || dare.tz, mem: pmem } },
  /** Tests: every pilot of the cells round you — out or not, how far. */
  pilotsAll: () => { pilotPool(); const ax = player.pos.x - worldShift.x, az = player.pos.z - worldShift.y, t = pilotClock(); return pworld!.near(ax, az, []).map((q) => { pilotAt(q, t, pwhere); return { name: q.name, crew: q.crew, out: pwhere.out, d: Math.round(Math.hypot(pwhere.x - ax, pwhere.z - az)) } }) },
  /** Tests: the free-roam pilots held near you (src/pilots.ts). */
  get pilots() { return pslots.filter((s) => s.pilot).map((s) => ({ name: s.pilot!.name, crew: s.pilot!.crew, air: s.pilot!.air, d: Math.round(s.p.pos.distanceTo(player.pos)), pos: s.p.pos.toArray().map(Math.round), h: s.p.heading })) },
  get replayState() { return { on: replayOn, s: rp.s, start: rp.start, end: rp.end, events: rbuf.events.length, count: rbuf.count, clipBytes: rp.clipBytes, shot: rcam.kind, rec: !!rp.rec } },
  freeWarmed: () => freeWarm.done,
  /** FLASH FLOOD's water level at z and race time t (null elsewhere): for the solver's water term. */
  floodLevel: FLOOD ? (z: number, t: number) => floodLevel(z, t) : null,
  /** YAKOU's city (null elsewhere): for the cost tools. */
  city: world.city,
  /** YAKOU's trains; the wet streets' mirror drawn (hold-mode frames don't). */
  train: world.cityTrain,
  /** Perf tests: the live LOD settings and the wrapped props' reach. */
  lod: LOD, propReach: PROP_REACH, scatterSlices: SCATTER_SLICES, storm, mound: MOUND_U, iceBand: ICE_BAND, hlKnee: HL_KNEE, spaceU: SPACE_U, riverAt: riverDepth, fire: FIRE_U, stormView: () => stormView, raceObj: () => race, party: () => party, netObj: () => net, netTime: () => netTime(), netStepTime: () => netStepTime(), setStepHook: (f: (() => void) | null) => { stepHook = f }, get worldShift() { return worldShift }, photoObj: () => photo, camObj: () => camera, photoPair: () => [_phA.toArray(), _phB.toArray()], photoScanRaw: () => { const L = photo.scan; if (!L.length) return null; const H = L[0].px.length / 4, cv = document.createElement('canvas'); cv.width = L.length; cv.height = H; const g = cv.getContext('2d')!, im = g.createImageData(L.length, H); L.forEach((c, x) => { for (let y = 0; y < H; y++) for (let k = 0; k < 4; k++) im.data[((H - 1 - y) * L.length + x) * 4 + k] = c.px[y * 4 + k] }); g.putImageData(im, 0, 0); return { n: L.length, t0: L[0].t, t1: L[L.length - 1].t, x: photo.scanX, url: cv.toDataURL('image/png') } }, photoPrint: () => ($('#photo .print') as HTMLCanvasElement).toDataURL('image/png'),
  /** YAKOU's turn markers (src/cityarrows.ts): the bends found. */
  arrows: turnArrows,
  /** CLOUD FOREST's snags (src/cfsnags.ts): their culling window (tests). */
  cfSnags: cfSnagSet,
  mirrorCity: () => cityMirror?.render(renderer, scene, camera, world.group, MIRROR_KEEP),
  /** Tests: the water/street mirror on or off (A/B frames of the same moment). */
  mirrorOn: (on: boolean) => cityMirror?.setOn(on),
  get mode() { return mode },
  start: () => startRace(),
  startHunt: () => startHunt(),
  autopilot: (on: boolean) => { autopilot = on },
  autoBurn: (on: boolean) => { autoBurn = on },
  flyForce: (on: boolean) => { flyForced = on },
  rings, darts, cannon, missiles, rounds, raceLine,
  autoFire: (on: boolean) => { autoFire = on },
  director: (on: boolean) => { directorOn = on },
  capCam: (fn: typeof capCamFn) => { capCamFn = fn },
  capDraw: (fn: typeof capDrawFn) => { capDrawFn = fn },
  capClean: (v: boolean) => { capClean = v },
  vis: (p: Player) => visuals.get(p),
  gh: (x: number, z: number) => groundH(x, z),
  setMach: (m: number) => { player.speed = m * MACH },
  skipCountdown: () => { race.countdown = 0.01 },
  /** Tests: stop the simulation (no pause UI) and draw single frames on demand, for exact A/B diffs. */
  hold: (v: boolean) => { paused = v },
  draw: () => { scene.updateMatrixWorld(); post.render(0) },
  /** Tests: a whole frame's drawing as the loop does it — the sun's shadow maps, then the scene and passes. */
  // (The minimap too, as a real frame draws it: without it a re-drawn frame showed the map's panel see-through.)
  // (The mirror too — YAKOU's streets, BLACK ICE's lake: a bench without it understated their cost by 0.7–1.9 ms — the code critic.)
  drawFrame: () => { scene.updateMatrixWorld(); if (FLOOD && cityMirror) cityMirror.planeY = floodLevel(camera.position.z, FLOOD_T.t); sunShadow.update(renderer, scene, camera.position, new THREE.Vector3(-camera.matrixWorld.elements[8], 0, -camera.matrixWorld.elements[10])); cityMirror?.render(renderer, scene, camera, world.group, MIRROR_KEEP, mirrorActive(), FLOOD || BLACKI ? mirrorOnly() : undefined); post.render(0); renderMap() },
  sunShadow, LOD,
  /** Tests (tools/rollout.mjs): a savestate of the simulation — the craft, the race and every racer, the RNG,
   *  the run clock — taken and put back, so alternatives can be tried from the same moment. */
  // (An ORBIT race's racers fly FlightCraft: theirs too, and your flight controls.)
  // (AVALANCHE: its front, and who it has buried — `buried` undefined is no number, so it is carried as −1.)
  snap: () => ({ p: snapObj(player), race: snapObj(race), racers: race.all.map((r) => ({ r: snapObj(r), p: snapObj(r.p), c: { ...r.controls }, fl: r.fl ? snapObj(r.fl) : null, buried: r.buried ?? -1 })), fc: { ...fc, aim: null }, aval: race.aval ? { ...race.aval } : null, pacer: race.pacer ? { ...race.pacer } : null, rng: rngState(), runTime, missedCount, time, repair: [repairSince, reassembleT] }),
  restore: (st: SimSnap) => { restoreObj(player, st.p); restoreObj(race, st.race); race.all.forEach((r, k) => { restoreObj(r, st.racers[k].r); restoreObj(r.p, st.racers[k].p); Object.assign(r.controls, st.racers[k].c); r.buried = (st.racers[k].buried ?? -1) >= 0 ? st.racers[k].buried : undefined; const sf = st.racers[k].fl; if (r.fl && sf) { restoreObj(r.fl, sf); r.fl.lethal = (sf.lethal as typeof r.fl.lethal) ?? null } }); if (st.fc) Object.assign(fc, st.fc); if (st.aval && race.aval) Object.assign(race.aval, st.aval); if (st.pacer && race.pacer) Object.assign(race.pacer, st.pacer); setRngState(st.rng); race.syncGround(); runTime = st.runTime; missedCount = st.missedCount; time = st.time; [repairSince, reassembleT] = st.repair; homeMesh.count = reassembleT >= 0 ? HOME_N : 0; world.update(player.pos, 0, undefined, player.vel) },
  prof: () => profSummary(), profReset: () => { profLog.length = 0; profStepLog.length = 0 },
  snapCam: () => { cam.snap(player.heading) },
  /** Tests (tools/airrogue.mjs): one simulation step (no world streaming); your flight controls are `fc`. */
  step1: () => simStep(),
  /** Tests: run the simulation `sec` seconds as fast as it goes (no frames drawn). */
  /** Tests: force a frame cap (ms; 0: none). */
  capTest: (ms: number) => { testCapMs = ms },
  fastSim: (sec: number) => {
    const n = Math.round(sec / STEP)
    for (let i = 0; i < n; i++) { simStep(); if (i % 15 === 0) world.update(player.pos, 0, undefined, player.vel) }
  },
  scatterVis: (v: boolean) => { scatter.group.visible = v; scatterForceOff = !v },
  force: (c: import('./player').Controls | null) => { forced = c },
  /** Replay your saved best run's inputs from the grid (a fresh race in the current mode). */
  /** Tests: switch course/world as the menu does (go: true starts the race there). */
  swap: (id: string, go: boolean | string) => swapTo(id, go),
  prewarm: (id: string) => prewarm(id),
  replayBest: () => { const r = loadInputs(); if (!r) return false; startRace(); replayIn = r; replayAt = 0; runIsReplay = true; return true },
  inputCount: () => inputRec.length / 3,
  /** Tests: this run's inputs so far (3 a step), and a fresh race replaying given ones (tools/rendrun.mjs). */
  inputs: () => Array.from(inputRec),
  replayWith: (a: number[]) => { startRace(); replayIn = new Float32Array(a); replayAt = 0; runIsReplay = true },
  sound,
  renderer,
  /** Put the player just before jump k, at Mach m. */
  toJump: (k: number, m = 3) => {
    const f = course.def.jumps[k] // on the line: k % 3 === 0
    const i = course.startI + Math.round(f * (course.finishI - course.startI)) - 25
    const [tx, tz] = course.tangent(i)
    player.reset(course.px[i], course.pz[i], Math.atan2(tx, tz), m)
    race.racers[0].idx = i
    cam.snap(player.heading)
  },
  boom: (x: number) => fx.explosion(player.pos.x + player.fwd.x * x, player.pos.y + 20, player.pos.z + player.fwd.z * x, player.vel.x, 0, player.vel.z, 1.5),
  debug: (on: boolean) => { debugEl.style.display = on ? 'block' : 'none' },
  stats: () => ({
    fps: Math.round(fps), ms: +lastMs.toFixed(1), bank: +player.bank.toFixed(3), calls: renderer.info.render.calls, tris: renderer.info.render.triangles, mach: +player.mach.toFixed(2),
    tier, detail: detailCut, scale: renderScale, dyn: +dynScale.toFixed(2), px: [renderer.domElement.width, renderer.domElement.height], hull: Math.round(player.hull), air: player.airborne, agl: +player.agl.toFixed(1),
    place: race.racers[0].place, crashing: player.crashing, burning: player.burning, slip: +(player.slip * 57.3).toFixed(1), spin: +player.spin.toFixed(2), drift: +player.drift.toFixed(2), yaw: +player.yawRate.toFixed(2), lap: race.lapOf(race.racers[0]), passed: race.racers[0].passed, race: race.state, particles: fx.glow.count + fx.smoke.count,
  }),
  player, race, course, combat, flight, fc, CFG, world, scene, camera, post, fx, input, wreckage, shards, scatter, myCraft, hullPieces: pieces,
  miniGL, airTrack, mountain: MOUNTAIN, land: LAND, land2: LAND2, groundH, land2On: (on: boolean) => { land2On(on); world.revetoAll() }, get freeMountain() { return FREE_MOUNTAIN }, avalCloud, mirCam, mirror: (on: boolean) => { mirForce = on }, drawMirror: () => { mirOn = true; renderMirror(true) },
  /** Tests: the crater (on, how far open 0–1, radius, the ground's hole on). */
  craterState: () => ({ on: crater.on, k: +crater.k.toFixed(3), R: Math.round(crater.R), hole: CRATER_U.uCrater.value.w }),
  spaceOff: (v: boolean) => { spaceOff = v },
  speedFx: (v: boolean) => { speedFx = v },
  setSpeed: (v: number) => { testSpeed = v },
  get craftPos() { return visuals.get(player)!.craft.root.position },
  /** Tests: the ghost's player (your best's, an online one's, the menu's preview twin). */
  get ghostP() { return ghostP },
  /** Tests: the next race's online ghost (src/onlineui.ts): its name, baked finish, gates. */
  /** Tests: a ghost's tape baked as an online ghost is (bakeGhost); then back to the menu. */
  bakeTest: (t: GhostReplay, stream = true) => { const t0 = performance.now(); const b = bakeGhost(t, stream); const ms = Math.round(performance.now() - t0); const out = b ? { time: b.time, gates: b.gates.length, n: b.pose.length, ms, splits: splitsOf(b.gates, b.time) } : { err: bakeErr, ms }; toTitle(); return out },
  /** Tests (the ghost look's A/B, perf): the ghost drawn at your ship's place + `ahead` m along it and `right` m across,
   *  flying as you do (call after the race is held still, then drawFrame). */
  ghostAt: (ahead: number, right: number) => {
    const g = ghostP, f = player.fwd, v = visuals.get(ghostP)!
    g.pos.set(player.pos.x + f.x * ahead + f.z * right, player.pos.y, player.pos.z + f.z * ahead - f.x * right)
    g.prev.copy(g.pos); g.heading = g.prevHeading = player.heading; g.bank = g.prevBank = 0; g.pitch = g.prevPitch = 0
    v.craft.root.visible = true; v.craft.setGhostFade(1); drawRacer(g, 1, 0, false)
    return { model: v.craft.model }
  },
  /** Tests: the ghost's craft (its look's materials, its depth pre-pass). */
  get ghostCraft() { return visuals.get(ghostP)!.craft },
  /** Tests: the ghost dressed as a board ship code ('LANCE_3_3'; null: yours) — as an online ghost is (ghostLook). */
  ghostShip: (code: string | null) => ghostLook(code),
  /** Tests: this run's gate times (gateRec: s by gates passed) and as the splits it would post. */
  gateRec: () => ({ gates: gateRec.slice(), K: race.K, splits: race.racers[0].finished ? splitsOf(gateRec, race.racers[0].finishTime) : null }),
  /** Tests: the online layer (src/onlineui.ts), or null in a build without one. */
  oui: () => OUI,
  get onlineGhost() { return onlineGhost ? { name: onlineGhost.info.name, runId: onlineGhost.info.runId, timeMs: onlineGhost.info.timeMs, baked: onlineGhost.baked.time, gates: onlineGhost.baked.gates.length } : null },
  free: () => startFree(), system: () => startSystem(), get sys() { return { pos: sysPos, planets: PLANETS, near: system?.nearest(sysPos), mat: system?.mat, plain: system?.matPlain, moons: MOONS, comet: system?.comet, belt, dust, space } }, cometAt: (t: number) => { cometT = t; system?.comet.at(t) }, jump: () => jumpPress(), get marks() { return sysMarks.map((m) => ({ n: m.name, cls: m.cls, on: m.on, x: Math.round(m.x), y: Math.round(m.y), d: Math.round(m.dist / 1e6) })) }, flare: (t = 0) => { if (!system) return; if (system.flareT < 0) { system.flareNext = 0; system.stepFlare(STEP, sysPos) } system.flareT = t; system.stepFlare(0, sysPos) }, moonGround: (j: number, x: number, y: number, z: number) => moonGround(j, new THREE.Vector3(x, y, z)), get jumpDbg() { return { state: jumpState, t: jumpT, left: jumpLeft, v: jumpV, k: jumpK, to: jumpTo?.name ?? null, run: jumpRun } }, get cruiseDbg() { return { armed: cruiseArmed, rearm: cruiseRearm, steadyT, cruise: flight.cruise, ramp: cruiseRamp, burner: fc.burner, pitch: fc.pitch, turn: fc.turn, forced: flyForced } }, fly: () => takeOff(0.3), get freeAir() { return freeAir },
  /** Tests: one HUNT spawn search from (x, z, heading) — how long it took, and where it put you. */
  spawnProbe: (x: number, z: number, h: number, away = true) => { const t0 = performance.now(); huntSpawn(x, z, h, away); return { ms: performance.now() - t0, x: flight.pos.x, z: flight.pos.z, y: flight.pos.y, h: Math.atan2(flight.fwd.x, flight.fwd.z) } },
  /** Tests: a FREE ROAM hit of `dmg` (freeHurt's grace rules apply). */
  freeHit: (dmg: number) => freeHurt(dmg),
  get freeDmg() { return { hull: freeHull, wreck: freeWreckT, ghost: freeGhost, auto: freeAuto, safe: { ...freeSafe }, events: freeEvents } },
}
;(window as unknown as { __g: typeof g }).__g = g
