// All sound is synthesised (Web Audio, no downloads).
//
//   space    — one generated convolution reverb (a 2.6 s stereo tail) that everything big sends to
//   engine   — rumble, roar, a driven saw tone, a turbine whine, and an afterburner layer (sub, crackle,
//              a blowtorch hiss) that only lives while Shift is held
//   rivals   — three engine voices for the three nearest rivals: Doppler-shifted, panned, louder near
//   world    — wind, breathing past Mach 4, whooshes as spires and rivals rip past
//   music    — 170 BPM drum & bass in sections that follow the race: a count-in riser, the drop at GO,
//              a break when you wreck, a heavier final stretch, a fanfare and an outro at the finish
//   impacts  — layered: sub thud, mid crunch, metal ring, debris clatter; panned and delayed by distance
//
// Distant sounds arrive late (343 m/s) — you can outrun an explosion's sound.

import { genAudio, type AudioData } from './audiogen'
import { BIOME } from './terrain'
const BPM = 170
const STEP = 60 / BPM / 4
const ROOTS = [45, 41, 48, 43, 45, 41, 38, 40]
const CHORDS: number[][] = [
  [57, 60, 64, 69], [53, 57, 60, 65], [55, 60, 64, 67], [55, 59, 62, 67],
  [57, 60, 64, 69], [53, 57, 60, 65], [50, 53, 57, 62], [52, 56, 59, 64],
]
// The lead: a 2-bar hook over the progression (scale degrees as MIDI).
const LEAD = [81, 0, 79, 81, 0, 84, 83, 0, 81, 0, 79, 76, 0, 79, 77, 76]
const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

export type Section = 'title' | 'build' | 'drop' | 'break' | 'final' | 'outro'

/** Recorded music (CC0, OpenGameArt — see CREDITS.md): a race track and its faster 'climax' take. */
export const TRACKS: Record<string, { name: string; file: string; climax?: string }> = {
  'neon-circuit': { name: 'NEON SIGN CIRCUIT', file: 'neon-circuit', climax: 'neon-circuit-climax' },
  'hot-roadway': { name: 'HOT ROADWAY', file: 'hot-roadway', climax: 'hot-roadway-climax' },
  'cool-highway': { name: 'COOL HIGHWAY', file: 'cool-highway', climax: 'cool-highway-climax' },
  drive: { name: 'DRIVE', file: 'drive' },
  hyperflight: { name: 'HYPERFLIGHT', file: 'hyperflight' },
  'sky-blue-street': { name: 'SKY BLUE STREET', file: 'sky-blue-street', climax: 'sky-blue-street-climax' },
  'fever-stadium': { name: 'FEVER STADIUM', file: 'fever-stadium', climax: 'fever-stadium-climax' },
  'darkness-road': { name: 'DARKNESS ROAD', file: 'darkness-road', climax: 'darkness-road-climax' },
  'cool-city': { name: 'COOL CITY', file: 'cool-city' },
  'sky-trance': { name: 'SKY TRANCE', file: 'sky-trance' },
  'space-adventure': { name: 'SPACE ADVENTURE', file: 'space-adventure' },
  'space-battle': { name: 'SPACE BATTLE', file: 'space-battle' },
}
/** Above the air (FREE ROAM) and in ORBIT the score becomes this. */
const SPACE_TRACK = 'space-adventure'
/** Each course's own track (AUTO). */
export const COURSE_TRACK: Record<string, string> = { avalanche: 'hyperflight', sprint: 'neon-circuit', 'dry-river': 'hot-roadway', drag: 'cool-highway', circuit: 'drive', oval: 'fever-stadium', canyon: 'hyperflight', crossing: 'hot-roadway', reentry: 'space-adventure', frostline: 'drive', icefall: 'sky-blue-street', caldera: 'hot-roadway', ejecta: 'fever-stadium', sulphur: 'cool-city', faultline: 'darkness-road', greenway: 'cool-city', riverrun: 'sky-blue-street', timberline: 'hyperflight', obsidian: 'fever-stadium', whiteout: 'cool-highway', mistriver: 'darkness-road', understory: 'sky-trance', thunderhead: 'darkness-road', flashflood: 'hyperflight', lostcity: 'sky-trance', cloudforest: 'sky-blue-street', icecave: 'sky-trance', magma: 'darkness-road', whitewater: 'sky-blue-street', giants: 'sky-trance', balloons: 'sky-blue-street', blackice: 'sky-trance', orbit: 'space-adventure' }
/** Each world's menu music, rotating: a fresh one (not heard lately) each time you come to the menu or back to the world,
 *  and the next every ~2.5 min while you stay. (It was one of three tracks for every world, picked once a page load —
 *  the player, 2026-12-06: "it always played the same one… even in menu music should be map specific but also
 *  rotate".) */
const MENU_LIST: Record<string, string[]> = {
  desert: ['empty-stretch', 'drive', 'cool-highway', 'hot-roadway'],
  ice: ['sky-trance', 'sky-blue-street', 'empty-stretch', 'cool-highway'],
  lava: ['darkness-road', 'empty-stretch', 'hot-roadway', 'fever-stadium'],
  forest: ['cool-city', 'sky-blue-street', 'empty-stretch', 'drive'],
  jungle: ['sky-trance', 'darkness-road', 'cool-city', 'empty-stretch'],
  city: ['cool-city', 'neon-circuit', 'sky-trance', 'darkness-road'],
  orbit: ['space-adventure', 'sky-trance', 'space-battle'],
}
/** The tracks heard lately (newest first, kept across sessions): a race, the menu and free roam each pick one not
 *  among them where they can. */
const RECENT_KEY = 'dbu-music-recent'
/** The recorded water's level in the wash (matched to the noise it mostly replaces, recorded off the output: takes swing ±3 dB with where in the stream the loop starts). */
const WASH_REC_GAIN = 8.5
/** The recorded metal's level in the wall scrape (matched to the noise it mostly replaces, off the output). */
const SCRAPE_REC_GAIN = 2.5
/** The drift's recorded gravel against the synth slide's own level (audiorec 'slide'). */
const SLIDE_REC_GAIN = 1
const readRecent = (): string[] => { try { return JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]') as string[] } catch { return [] } }
function noteRecent(id: string): void {
  const r = readRecent().filter((x) => x !== id)
  r.unshift(id)
  try { localStorage.setItem(RECENT_KEY, JSON.stringify(r.slice(0, 8))) } catch { /* private mode */ }
}
/** One of pool, not among the last few heard (the least recently heard if all are); random among the fresh. */
function pickFresh(pool: string[], avoid = 3): string {
  const recent = readRecent(), fresh = pool.filter((t) => !recent.slice(0, avoid).includes(t))
  if (fresh.length) return fresh[Math.floor(Math.random() * fresh.length)]
  return [...pool].sort((a, b) => recent.indexOf(b) - recent.indexOf(a))[0]
}
const shuffle = <T,>(a: T[]): T[] => { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]] } return b }
/** Each world's race playlist: a race starts on its course's track and moves through these by thirds. */
const WORLD_LIST: Record<string, string[]> = {
  desert: ['neon-circuit', 'hot-roadway', 'fever-stadium', 'hyperflight', 'cool-highway', 'drive'],
  ice: ['drive', 'sky-blue-street', 'cool-highway', 'sky-trance', 'hyperflight'],
  lava: ['hot-roadway', 'darkness-road', 'fever-stadium', 'hyperflight', 'neon-circuit'],
  forest: ['cool-city', 'sky-blue-street', 'hyperflight', 'drive', 'cool-highway'],
  jungle: ['darkness-road', 'sky-trance', 'cool-city', 'hyperflight', 'neon-circuit'],
  city: ['neon-circuit', 'cool-city', 'hyperflight', 'darkness-road', 'sky-trance'],
  // (An ORBIT race: its own score, changing by thirds like the ground's — it was SPACE ADVENTURE start to finish.)
  orbit: ['space-battle', 'space-adventure', 'hyperflight', 'sky-trance'],
}

export interface RivalVoice { dist: number; closing: number; pan: number; mach: number }

/** setTargetAtTime, skipped when the target is (within 0.2%) the one already set. The update re-aims ~45
 *  params a frame, nearly all at the value of the frame before: each was a call here and an automation
 *  event for the audio thread to insert and walk. (Only for params nothing else schedules.) */
const aimed = new WeakMap<AudioParam, number>()
/** (A non-finite value thrown from setTargetAtTime stopped the whole frame — the game froze: found recording the photo
 *  finish, 2026-12-11. Skipped, and said once.) */
let aimBad = false
function aim(p: AudioParam, v: number, t: number, tc: number): void {
  if (!Number.isFinite(v) || !Number.isFinite(t)) { if (!aimBad) { aimBad = true; console.warn('audio: a non-finite value skipped', new Error().stack) } return }
  const o = aimed.get(p)
  if (o !== undefined && Math.abs(v - o) <= Math.max(1e-5, Math.abs(o) * 0.002)) return
  aimed.set(p, v); p.setTargetAtTime(v, t, tc)
}

/** A voice taken out of the graph while it is silent. A playing source costs the audio thread its whole
 *  chain every render quantum at gain 0 too — and in a race the afterburner, slide, sizzle, brake, lock,
 *  scrape and breath voices, the generated bass and pads (silent under a recorded score) and rival engines
 *  out of earshot are silent most or all of the time: the sound took ~8% of a core (measured 2026-11-29).
 *  `out` is the voice's last node before the shared bus: cut there, nothing upstream of it is pulled. Its
 *  gain is told every level it is set to (`level`, before setting it): anything audible joins it again
 *  first, and it is cut only once asked for silence and gone quiet — it leaves at silence and comes back
 *  from silence, so there is no click. */
class Gate {
  private on = true
  private want = false
  /** Audio time until which it was asked to sound (a scheduled note's tail). */
  private until = 0
  /** Audio time it was first asked for silence (−1: it is asked to sound). */
  private quietSince = -1
  constructor(private readonly gain: GainNode, private readonly out: AudioNode, private readonly to: (AudioNode | AudioParam)[]) {}
  /** Its gain is about to be set to `v` (at audio time `at`, sounding at least `hold` s). */
  level(v: number, at = 0, hold = 0): void {
    if (v > 1e-4) {
      this.want = true; this.until = Math.max(this.until, at + hold)
      if (!this.on) { this.on = true; for (const d of this.to) this.out.connect(d as AudioNode) }
    } else this.want = false
  }
  /** Once a frame: cut it once it has been asked for silence for 3 s and reads quiet. (The wait as well as
   *  the reading: a browser whose gain reading jumped to the target would otherwise cut a fade short.) */
  check(now: number): void {
    if (this.want) { this.quietSince = -1; return }
    if (this.quietSince < 0) this.quietSince = now
    if (this.on && now > this.until && now - this.quietSince > 3 && Math.abs(this.gain.gain.value) < 1e-4) { this.on = false; this.out.disconnect() }
  }
}

type Loop = { src: AudioBufferSourceNode; g: GainNode }

export class Sound {
  private ctx: AudioContext | null = null
  /** The voices cut out while silent (Gate). */
  private readonly gates: Gate[] = []
  private gBurn!: Gate; private gSlide!: Gate; private gSizzle!: Gate; private gBreath!: Gate; private gBrake!: Gate
  private washG!: GainNode; private washF!: BiquadFilterNode; private hullG!: GainNode; private gWash!: Gate; private gRumble!: Gate
  private washN: GainNode | null = null
  /** AVALANCHE: the snow's roar at your back — the deep rumble and the powder's hiss. */
  private gAval!: Gate; private gAvalH!: Gate; private avalG!: GainNode; private avalHG!: GainNode
  private gLock!: Gate; private gBass!: Gate; private gPad!: Gate; private gScrape: Gate | null = null; private gBurnS: Gate | null = null
  private readonly gRival: Gate[] = []
  private gated(gain: GainNode, out: AudioNode, ...to: (AudioNode | AudioParam)[]): Gate { const g = new Gate(gain, out, to); this.gates.push(g); return g }
  private master!: GainNode
  private duck!: GainNode
  private lowpass!: BiquadFilterNode
  private music!: GainNode
  private musicF!: BiquadFilterNode
  private sfx!: GainNode
  private eng!: GainNode
  private verb!: ConvolverNode
  /** The generated reverb's level (lowered a little once the world's measured space joins it — placeVerb). */
  private verbOut!: GainNode
  private verbIn!: GainNode
  private noise!: AudioBuffer
  private brown!: AudioBuffer
  // engine
  private rumbleF!: BiquadFilterNode
  private rumbleG!: GainNode
  private roarF!: BiquadFilterNode
  private roarG!: GainNode
  private toneA!: OscillatorNode
  private toneB!: OscillatorNode
  private toneG!: GainNode
  private toneF!: BiquadFilterNode
  private whine!: OscillatorNode
  private whine2!: OscillatorNode
  private whineG!: GainNode
  private burnSub!: OscillatorNode
  private burnG!: GainNode
  private burnRoarF!: BiquadFilterNode
  private crackleG!: GainNode
  private crackle!: AudioBuffer
  private smooth!: AudioBuffer
  // slide (drift / spin): sand under the hull, a rising sizzle with the charge
  private slideG!: GainNode
  private slideF!: BiquadFilterNode
  /** The slide's synth grit (turned down once the recorded gravel joins) and the point the recording joins at. */
  private slideN!: GainNode
  private slideAM!: GainNode
  private slideRec: AudioBufferSourceNode | null = null
  private sizzleG!: GainNode
  private sizzleF!: BiquadFilterNode
  private toneWob!: GainNode
  private windF!: BiquadFilterNode
  private windG!: GainNode
  private breathF!: BiquadFilterNode
  private breathG!: GainNode
  private brakeG!: GainNode
  private lockOsc!: OscillatorNode
  private lockG!: GainNode
  private rivalV: { o: OscillatorNode; o2: OscillatorNode; f: BiquadFilterNode; g: GainNode; p: StereoPannerNode; sg: GainNode; rf: BiquadFilterNode; rec?: AudioBufferSourceNode }[] = []
  // music
  private nextStep = 0
  private stepI = 0
  private bassG!: GainNode
  private bassF!: BiquadFilterNode
  private bassOsc: OscillatorNode[] = []
  private arpF!: BiquadFilterNode
  private padG!: GainNode
  private padOsc: OscillatorNode[] = []
  private section: Section = 'title'
  private sectionT = 0
  private intensity = 0
  volume = { master: 0.8, music: 0.7, sfx: 1 }
  started = false
  private breathT = 0
  private lockBeepT = 0
  private scrapeG: GainNode | null = null
  private scrapeN: { f: BiquadFilterNode; nG: GainNode } | null = null
  private scrapeRec = false
  // Recorded layers (loaded after start): engine roar, wind, one-shots; and the music tracks.
  private bufs = new Map<string, AudioBuffer | null>()
  private engS: { src: AudioBufferSourceNode; g: GainNode } | null = null
  private burnS: { src: AudioBufferSourceNode; g: GainNode } | null = null
  private windS: { src: AudioBufferSourceNode; g: GainNode } | null = null
  /** Recorded layers (public/sfx/rec, 2026-12-26 — "very computer generated, nothing natural", the user): a J79
   *  turbojet's run, a small turbine's idle, an F-4's afterburner, a soft and a hard wind. They lead; the synth sits
   *  under them for weight. Undefined until loaded (or if a load failed: then the synth carries on as before). */
  private rec: { core?: Loop; idle?: Loop; burn?: Loop; windS?: Loop; windH?: Loop } = {}
  /** The synthesised ambience bed: turned down once the world's recorded bed plays. */
  private synAmb: GainNode | null = null
  private trackBus!: GainNode
  private playing: { id: string; src: AudioBufferSourceNode; g: GainNode } | null = null
  /** 'auto' (the course's track), 'synth' (the old generated score), or a TRACKS id. */
  musicChoice = 'auto'
  private courseTrack = 'neon-circuit'
  private inSpace = false
  /** Out of the air (FREE ROAM, ORBIT): the space score; back down, the world's own. */
  setSpace(on: boolean): void { if (on === this.inSpace) return; this.inSpace = on; this.refreshMusic() }

  private pre: AudioData | null = null
  /** At boot: the generated buffers built in a worker, at this device's sample rate (a suspended
   *  context made only to read it), ready before the sound starts. */
  prepare(): void {
    try {
      // (The device's rate from the last start when known: a context made just to read it cost ~90 ms of every world switch,
      //  on the thread the world being flown shares.)
      let sr = 0
      try { sr = +(localStorage.getItem('dbu-sr') ?? 0) } catch { /* blocked */ }
      if (!(sr > 8000 && sr < 400000)) { const probe = new AudioContext(); sr = probe.sampleRate; void probe.close() }
      const w = new Worker(new URL('./audioworker.ts', import.meta.url), { type: 'module' })
      w.onmessage = (e: MessageEvent<AudioData>) => { if (!this.ctx) this.pre = e.data; w.terminate() }
      w.onerror = () => w.terminate()
      w.postMessage(sr)
    } catch { /* built in start, then */ }
  }
  start(): void {
    if (this.ctx) { void this.ctx.resume(); return }
    const ctx = new AudioContext({ latencyHint: 'interactive' })
    this.ctx = ctx
    try { localStorage.setItem('dbu-sr', String(ctx.sampleRate)) } catch { /* blocked */ }
    this.started = true
    const comp = ctx.createDynamicsCompressor()
    comp.threshold.value = -12; comp.knee.value = 10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.22
    this.master = ctx.createGain(); this.master.gain.value = this.volume.master
    this.duck = ctx.createGain()
    this.lowpass = ctx.createBiquadFilter(); this.lowpass.type = 'lowpass'; this.lowpass.frequency.value = 20000
    // (In a sandstorm's dust: everything through a second lowpass of its own — slow-mo owns the first.)
    this.dustF = ctx.createBiquadFilter(); this.dustF.type = 'lowpass'; this.dustF.frequency.value = 20000
    // (A last limiter before the speakers: the mix — and the barrier's boom, sent straight to the master — peaked up to
    //  +3.6 dB over full scale in a burn, recorded off the output (tools/audiorec.mjs): clipped, a harsh crackle.)
    const lim = ctx.createDynamicsCompressor()
    lim.threshold.value = -2; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.12
    this.duck.connect(this.lowpass).connect(this.dustF).connect(comp).connect(this.master).connect(lim).connect(ctx.destination)

    // The generated buffers: from the worker started at boot (prepare), else built here.
    const sr = ctx.sampleRate
    const A = this.pre && this.pre.sr === sr ? this.pre : genAudio(sr)
    this.pre = null
    const buf = (chans: Float32Array[]) => { const b = ctx.createBuffer(chans.length, chans[0].length, sr); chans.forEach((c, k) => b.copyToChannel(c as Float32Array<ArrayBuffer>, k)); return b }
    const ir = buf(A.ir)
    this.verb = ctx.createConvolver(); this.verb.buffer = ir
    this.verbIn = ctx.createGain(); this.verbIn.gain.value = 0.55
    this.verbOut = ctx.createGain()
    this.verbIn.connect(this.verb).connect(this.verbOut).connect(this.duck)

    this.music = ctx.createGain(); this.music.gain.value = this.volume.music * 0.5
    this.musicF = ctx.createBiquadFilter(); this.musicF.type = 'lowpass'; this.musicF.frequency.value = 20000
    this.music.connect(this.musicF).connect(this.duck)
    this.sfx = ctx.createGain(); this.sfx.gain.value = this.volume.sfx
    this.eng = ctx.createGain(); this.eng.gain.value = 0.85
    this.sfx.connect(this.duck)
    this.eng.connect(this.duck)

    this.noise = buf([A.noise])
    this.brown = buf([A.brown])
    this.smooth = buf([A.smooth])
    this.crackle = buf(A.crackle)
    const loop = (buf: AudioBuffer) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random() * Math.min(1, buf.duration); s.start(); return s }
    /** A slow random modulator (rate: new values per second ≈ 8·rate) scaled to ±depth, into a param. */
    const wob = (param: AudioParam, rate: number, depth: number) => {
      const src = ctx.createBufferSource(); src.buffer = this.smooth; src.loop = true; src.playbackRate.value = rate
      const g = ctx.createGain(); g.gain.value = depth
      src.connect(g).connect(param); src.start(0, Math.random() * 8)
      return g
    }
    const drive = (k: number) => { const w = ctx.createWaveShaper(); const c = new Float32Array(1024); for (let i = 0; i < 1024; i++) c[i] = Math.tanh(((i / 1023) * 2 - 1) * k); w.curve = c; return w }

    // ── engine ──
    this.rumbleF = ctx.createBiquadFilter(); this.rumbleF.type = 'lowpass'; this.rumbleF.frequency.value = 160
    this.rumbleG = ctx.createGain(); this.rumbleG.gain.value = 0
    loop(this.brown).connect(this.rumbleF).connect(this.rumbleG).connect(this.eng)
    this.roarF = ctx.createBiquadFilter(); this.roarF.type = 'bandpass'; this.roarF.Q.value = 0.7
    this.roarG = ctx.createGain(); this.roarG.gain.value = 0
    loop(this.noise).connect(this.roarF).connect(this.roarG).connect(this.eng)
    // Turbulence: the roar's level and colour breathe; the rumble wanders.
    const roarAM = ctx.createGain(); roarAM.gain.value = 1
    this.roarG.disconnect(); this.roarG.connect(roarAM).connect(this.eng)
    wob(roarAM.gain, 1.6, 0.35)
    wob(this.roarF.frequency, 0.7, 180)
    wob(this.rumbleF.frequency, 0.5, 40)
    this.toneA = ctx.createOscillator(); this.toneA.type = 'sawtooth'
    this.toneB = ctx.createOscillator(); this.toneB.type = 'sawtooth'; this.toneB.detune.value = 14
    this.toneF = ctx.createBiquadFilter(); this.toneF.type = 'lowpass'; this.toneF.Q.value = 2.5
    this.toneG = ctx.createGain(); this.toneG.gain.value = 0
    this.toneA.connect(this.toneF); this.toneB.connect(this.toneF)
    this.toneF.connect(drive(3)).connect(this.toneG).connect(this.eng)
    this.toneA.start(); this.toneB.start()
    // A little pitch wander (a machine under load, not an oscillator); the spin-out wobble rides it.
    this.toneWob = wob(this.toneA.detune, 0.9, 9)
    wob(this.toneB.detune, 1.1, 11)
    this.whine = ctx.createOscillator(); this.whine.type = 'sine'
    this.whine2 = ctx.createOscillator(); this.whine2.type = 'triangle'
    this.whineG = ctx.createGain(); this.whineG.gain.value = 0
    // A slow vibrato makes it a turbine, not a test tone.
    const vib = ctx.createOscillator(); vib.frequency.value = 5.3
    const vibG = ctx.createGain(); vibG.gain.value = 12
    vib.connect(vibG); vibG.connect(this.whine.frequency); vibG.connect(this.whine2.frequency); vib.start()
    this.whine.connect(this.whineG); this.whine2.connect(this.whineG); this.whineG.connect(this.eng)
    this.whine.start(); this.whine2.start()
    // Afterburner: a thick turbulent roar (brown noise, saturated, wide), a combustion rumble that
    // surges, real crackle, and a sub — all breathing with random turbulence. (Was: a square sub, a
    // 27 Hz chopped bandpass and a 2.5 kHz hiss: "just noise and bad".)
    this.burnG = ctx.createGain(); this.burnG.gain.value = 0
    const burnAM = ctx.createGain(); burnAM.gain.value = 1
    wob(burnAM.gain, 3, 0.22) // fast flutter: a flame, not a fan
    this.burnG.connect(burnAM).connect(this.eng)
    this.gBurn = this.gated(this.burnG, burnAM, this.eng)
    this.burnRoarF = ctx.createBiquadFilter(); this.burnRoarF.type = 'lowpass'; this.burnRoarF.frequency.value = 900; this.burnRoarF.Q.value = 0.5
    wob(this.burnRoarF.frequency, 1.2, 260)
    const sat = drive(2.4)
    const roarL = ctx.createStereoPanner(); roarL.pan.value = -0.55
    const roarR = ctx.createStereoPanner(); roarR.pan.value = 0.55
    const roarMix = ctx.createGain(); roarMix.gain.value = 0.5
    loop(this.brown).connect(roarL).connect(this.burnRoarF)
    loop(this.brown).connect(roarR).connect(this.burnRoarF)
    this.burnRoarF.connect(sat).connect(roarMix).connect(this.burnG)
    const comb = ctx.createBiquadFilter(); comb.type = 'bandpass'; comb.frequency.value = 95; comb.Q.value = 1.4
    const surge = ctx.createGain(); surge.gain.value = 1.4
    wob(surge.gain, 0.8, 0.9)
    loop(this.brown).connect(comb).connect(surge).connect(this.burnG)
    this.burnSub = ctx.createOscillator(); this.burnSub.type = 'sine'; this.burnSub.frequency.value = 38
    const subG = ctx.createGain(); subG.gain.value = 0.35
    this.burnSub.connect(subG).connect(this.burnG); this.burnSub.start()
    const crHP = ctx.createBiquadFilter(); crHP.type = 'highpass'; crHP.frequency.value = 350
    const crLP = ctx.createBiquadFilter(); crLP.type = 'lowpass'; crLP.frequency.value = 5200
    this.crackleG = ctx.createGain(); this.crackleG.gain.value = 0
    const cr = ctx.createBufferSource(); cr.buffer = this.crackle; cr.loop = true; cr.start(0, Math.random() * 3)
    cr.connect(crHP).connect(crLP).connect(this.crackleG).connect(this.eng)
    this.crackleG.connect(this.verbIn)
    // Slide: the hull scouring sand (low, gritty, surging) and a sizzle that rises with the charge.
    this.slideF = ctx.createBiquadFilter(); this.slideF.type = 'bandpass'; this.slideF.frequency.value = 700; this.slideF.Q.value = 0.9
    this.slideG = ctx.createGain(); this.slideG.gain.value = 0
    const slideAM = ctx.createGain(); slideAM.gain.value = 1
    wob(slideAM.gain, 2.5, 0.45)
    this.slideN = ctx.createGain(); this.slideN.gain.value = 1; this.slideAM = slideAM
    loop(this.brown).connect(this.slideN).connect(this.slideF).connect(slideAM).connect(this.slideG).connect(this.sfx)
    this.gSlide = this.gated(this.slideG, this.slideG, this.sfx)
    this.sizzleF = ctx.createBiquadFilter(); this.sizzleF.type = 'bandpass'; this.sizzleF.frequency.value = 2000; this.sizzleF.Q.value = 2.2
    this.sizzleG = ctx.createGain(); this.sizzleG.gain.value = 0
    const cr2 = ctx.createBufferSource(); cr2.buffer = this.crackle; cr2.loop = true; cr2.playbackRate.value = 1.7; cr2.start(0, Math.random() * 3)
    cr2.connect(this.sizzleF).connect(this.sizzleG).connect(this.sfx)
    this.gSizzle = this.gated(this.sizzleG, this.sizzleG, this.sfx)
    // Water (FLASH FLOOD, LOST CITY's swamp): the hiss of the spray thrown off the hull, rising with how deep and how
    // fast it runs, and the hull's low rumble. (Losing 12–40% of your speed a second in silence felt like lag.)
    this.washF = ctx.createBiquadFilter(); this.washF.type = 'bandpass'; this.washF.frequency.value = 1600; this.washF.Q.value = 0.7
    this.washG = ctx.createGain(); this.washG.gain.value = 0
    const washAM = ctx.createGain(); washAM.gain.value = 1
    wob(washAM.gain, 6.5, 0.25)
    this.washN = ctx.createGain(); this.washN.gain.value = 1
    loop(this.noise).connect(this.washN).connect(this.washF).connect(washAM).connect(this.washG).connect(this.sfx)
    this.gWash = this.gated(this.washG, this.washG, this.sfx)
    const rumF = ctx.createBiquadFilter(); rumF.type = 'lowpass'; rumF.frequency.value = 140
    this.hullG = ctx.createGain(); this.hullG.gain.value = 0
    loop(this.brown).connect(rumF).connect(this.hullG).connect(this.sfx)
    this.gRumble = this.gated(this.hullG, this.hullG, this.sfx)
    // World.
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'lowpass'; this.windF.frequency.value = 600
    const windH = ctx.createBiquadFilter(); windH.type = 'highpass'; windH.frequency.value = 160
    this.windG = ctx.createGain(); this.windG.gain.value = 0
    const gust = ctx.createGain(); gust.gain.value = 1
    wob(gust.gain, 0.6, 0.4)
    wob(this.windF.frequency, 0.5, 300)
    loop(this.noise).connect(windH).connect(this.windF).connect(gust).connect(this.windG).connect(this.eng)
    {
      // AVALANCHE: a rumble (the ground shaking, churning) and a hiss (the powder) that swell as it closes.
      const lf = ctx.createBiquadFilter(); lf.type = 'lowpass'; lf.frequency.value = 95
      const churn = ctx.createGain(); churn.gain.value = 1
      wob(churn.gain, 0.9, 0.35)
      this.avalG = ctx.createGain(); this.avalG.gain.value = 0
      loop(this.noise).connect(lf).connect(churn).connect(this.avalG).connect(this.sfx)
      this.gAval = this.gated(this.avalG, this.avalG, this.sfx)
      const hf = ctx.createBiquadFilter(); hf.type = 'bandpass'; hf.frequency.value = 1700; hf.Q.value = 0.7
      this.avalHG = ctx.createGain(); this.avalHG.gain.value = 0
      loop(this.noise).connect(hf).connect(this.avalHG).connect(this.sfx)
      this.gAvalH = this.gated(this.avalHG, this.avalHG, this.sfx)
    }
    this.breathF = ctx.createBiquadFilter(); this.breathF.type = 'bandpass'; this.breathF.frequency.value = 1300; this.breathF.Q.value = 1.4
    this.breathG = ctx.createGain(); this.breathG.gain.value = 0
    loop(this.noise).connect(this.breathF).connect(this.breathG).connect(this.sfx)
    this.gBreath = this.gated(this.breathG, this.breathG, this.sfx)
    const brakeF = ctx.createBiquadFilter(); brakeF.type = 'bandpass'; brakeF.frequency.value = 2400; brakeF.Q.value = 6
    this.brakeG = ctx.createGain(); this.brakeG.gain.value = 0
    loop(this.noise).connect(brakeF).connect(this.brakeG).connect(this.eng)
    this.gBrake = this.gated(this.brakeG, this.brakeG, this.eng)
    this.lockOsc = ctx.createOscillator(); this.lockOsc.type = 'square'; this.lockOsc.frequency.value = 1760
    this.lockG = ctx.createGain(); this.lockG.gain.value = 0
    const lockF = ctx.createBiquadFilter(); lockF.type = 'lowpass'; lockF.frequency.value = 3500
    this.lockOsc.connect(lockF).connect(this.lockG).connect(this.sfx); this.lockOsc.start()
    this.gLock = this.gated(this.lockG, this.lockG, this.sfx)
    // Rivals: three voices.
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'
      const o2 = ctx.createOscillator(); o2.type = 'sawtooth'; o2.detune.value = 9
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 3
      const g = ctx.createGain(); g.gain.value = 0
      const p = ctx.createStereoPanner()
      const nz = loop(this.noise)
      const nf = ctx.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = 900; nf.Q.value = 0.8
      const ng = ctx.createGain(); ng.gain.value = 0.5
      // (The synth through its own gain, the recorded engine — rivalRec — beside it through its own distance filter.)
      const sg = ctx.createGain()
      const rf = ctx.createBiquadFilter(); rf.type = 'lowpass'; rf.Q.value = 0.7; rf.frequency.value = 2000
      nz.connect(nf).connect(ng).connect(sg)
      o.connect(f); o2.connect(f); f.connect(sg).connect(g).connect(p).connect(this.eng)
      rf.connect(g)
      o.start(); o2.start()
      this.rivalV.push({ o, o2, f, g, p, sg, rf })
      this.gRival.push(this.gated(g, p, this.eng))
    }

    // ── music ──
    this.bassF = ctx.createBiquadFilter(); this.bassF.type = 'lowpass'; this.bassF.frequency.value = 300; this.bassF.Q.value = 4
    this.bassG = ctx.createGain(); this.bassG.gain.value = 0
    for (const det of [-16, 0, 15]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.frequency.value = mtof(ROOTS[0] - 12)
      o.connect(this.bassF); o.start(); this.bassOsc.push(o)
    }
    const bassLfo = ctx.createOscillator(); bassLfo.frequency.value = BPM / 60 / 2
    const bassLfoG = ctx.createGain(); bassLfoG.gain.value = 220
    bassLfo.connect(bassLfoG).connect(this.bassF.frequency); bassLfo.start()
    this.bassF.connect(drive(2.2)).connect(this.bassG).connect(this.music)
    this.gBass = this.gated(this.bassG, this.bassG, this.music)
    this.arpF = ctx.createBiquadFilter(); this.arpF.type = 'lowpass'; this.arpF.frequency.value = 1200; this.arpF.Q.value = 5
    // Ping-pong delay on the arp.
    const dl = ctx.createDelay(1); dl.delayTime.value = STEP * 3
    const dr = ctx.createDelay(1); dr.delayTime.value = STEP * 3
    const pl = ctx.createStereoPanner(); pl.pan.value = -0.7
    const pr = ctx.createStereoPanner(); pr.pan.value = 0.7
    const fb = ctx.createGain(); fb.gain.value = 0.38
    this.arpF.connect(this.music)
    this.arpF.connect(dl); dl.connect(pl).connect(this.music); dl.connect(dr); dr.connect(pr).connect(this.music); dr.connect(fb).connect(dl)
    this.padG = ctx.createGain(); this.padG.gain.value = 0.04
    const padF = ctx.createBiquadFilter(); padF.type = 'lowpass'; padF.frequency.value = 1600
    for (let i = 0; i < 4; i++) for (const det of [-11, 0, 11]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = det; o.frequency.value = mtof(CHORDS[0][i])
      o.connect(padF); o.start(); this.padOsc.push(o)
    }
    padF.connect(this.padG)
    this.padG.connect(this.music)
    this.padG.connect(this.verbIn)
    this.gPad = this.gated(this.padG, this.padG, this.music, this.verbIn)
    this.nextStep = ctx.currentTime + 0.1
    this.trackBus = ctx.createGain(); this.trackBus.gain.value = 0.9
    this.trackBus.connect(this.music)
    void this.loadLayers()
    this.startAmbience()
  }

  // ── the world's own air ──
  // POLAR SHELF: a cold howl (two narrow bands of wind, slowly wandering) and ice creaking now and
  // then. CINDER: a deep rumble under everything, the fizz of lava, the odd distant bloop. Quiet:
  // a bed under the engine, louder when you slow down.
  private ambG: GainNode | null = null
  private ambT = 0
  /** YAKOU: its city layers and its shrine hills' woods, crossfaded by how far onto a hill you are. */
  private cityG: GainNode | null = null
  private shrineG: GainNode | null = null
  private shrineK = 0
  setShrine(k: number): void {
    this.shrineK = k
    if (!this.ctx || !this.cityG || !this.shrineG) return
    const t = this.ctx.currentTime
    this.cityG.gain.setTargetAtTime(1 - 0.85 * k, t, 0.4)
    this.shrineG.gain.setTargetAtTime(k, t, 0.4)
  }
  private startAmbience(): void {
    if (BIOME === 'space' || !this.ctx) return
    const ctx = this.ctx
    const amb = ctx.createGain(); amb.gain.value = 0
    amb.connect(this.sfx); amb.connect(this.verbIn)
    this.ambG = amb
    // (The synthesised layers through their own gain: the recorded bed — recBeds — turns them down when it plays.
    //  The desert had no bed: it has the recorded one only.)
    const g = ctx.createGain(); g.connect(amb); this.synAmb = g
    if (BIOME === 'desert') return
    const src = (buf: AudioBuffer, rate = 1) => { const s = ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(0, Math.random() * buf.duration); return s }
    const lfo = (param: AudioParam, hz: number, depth: number) => { const o = ctx.createOscillator(); o.frequency.value = hz; const d = ctx.createGain(); d.gain.value = depth; o.connect(d).connect(param); o.start() }
    if (BIOME === 'jungle') {
      // Rain on the leaves: a broad hiss with a softer patter under it, swelling slowly…
      const hp = ctx.createBiquadFilter(); hp.type = 'bandpass'; hp.frequency.value = 3800; hp.Q.value = 0.35
      const rg = ctx.createGain(); rg.gain.value = 0.55
      lfo(rg.gain, 0.05, 0.15)
      src(this.noise).connect(hp).connect(rg).connect(g)
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 700
      const pg = ctx.createGain(); pg.gain.value = 0.5
      src(this.crackle, 0.8).connect(lp).connect(pg).connect(g)
      // …and the insects: a high trill, pulsing.
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 4700
      const ig = ctx.createGain(); ig.gain.value = 0.012
      lfo(ig.gain, 23, 0.012)
      o.connect(ig).connect(g); o.start()
    } else if (BIOME === 'forest') {
      // Leaves in the wind: a soft high rustle, gusting.
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 2600; bp.Q.value = 0.6
      const vg = ctx.createGain(); vg.gain.value = 0.35
      lfo(vg.gain, 0.12, 0.25)
      src(this.noise).connect(bp).connect(vg).connect(g)
    } else if (BIOME === 'city') {
      // (The shrine hills: the city's layers fade out on one, the woods' fade in — setShrine.)
      const cg = ctx.createGain(); cg.connect(amb); this.cityG = cg
      const sg = ctx.createGain(); sg.gain.value = 0; sg.connect(amb); this.shrineG = sg
      // The woods: wind through the cedars — a soft rush, gusting — and crickets, a high pulsing trill.
      const wb = ctx.createBiquadFilter(); wb.type = 'bandpass'; wb.frequency.value = 1100; wb.Q.value = 0.45
      const wg = ctx.createGain(); wg.gain.value = 0.9
      lfo(wg.gain, 0.07, 0.55); lfo(wb.frequency, 0.05, 400)
      src(this.noise).connect(wb).connect(wg).connect(sg)
      for (const [f, hz] of [[4300, 17], [5100, 23]] as const) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f
        const ig = ctx.createGain(); ig.gain.value = 0.008
        lfo(ig.gain, hz, 0.008)
        o.connect(ig).connect(sg); o.start()
      }
      // YAKOU: the city's far roar (traffic, air, machines) low and slow, and the neon's hum — mains and its harmonic,
      // with a faint buzz riding on it.
      // (Into the city layers' own gain.)
      // (Through cs, the synth's own: the recorded city bed turns it down.)
      const cs = ctx.createGain(); cs.connect(cg); this.synAmb = cs
      { const g = cs
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 160
      const rg = ctx.createGain(); rg.gain.value = 1.1
      lfo(rg.gain, 0.06, 0.35)
      src(this.brown).connect(lp).connect(rg).connect(g)
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 900; bp.Q.value = 0.5
      const tg = ctx.createGain(); tg.gain.value = 0.08
      lfo(tg.gain, 0.17, 0.05)
      src(this.noise).connect(bp).connect(tg).connect(g)
      for (const [f, v] of [[100, 0.02], [200, 0.008]] as const) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f
        const og = ctx.createGain(); og.gain.value = v
        o.connect(og).connect(g); o.start()
      }
      const bz = ctx.createOscillator(); bz.type = 'sawtooth'; bz.frequency.value = 100
      const bf = ctx.createBiquadFilter(); bf.type = 'bandpass'; bf.frequency.value = 2400; bf.Q.value = 3
      const bg = ctx.createGain(); bg.gain.value = 0.004
      lfo(bg.gain, 0.3, 0.003)
      bz.connect(bf).connect(bg).connect(g); bz.start()
      }
    } else if (BIOME === 'ice') {
      for (const [f, q, v, hz] of [[520, 9, 0.5, 0.07], [880, 12, 0.3, 0.11]] as const) {
        const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q
        const vg = ctx.createGain(); vg.gain.value = v
        lfo(bp.frequency, hz, f * 0.35); lfo(vg.gain, hz * 0.7, v * 0.6)
        src(this.noise).connect(bp).connect(vg).connect(g)
      }
    } else {
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 95
      const rg = ctx.createGain(); rg.gain.value = 1.4
      lfo(rg.gain, 0.09, 0.6)
      src(this.brown).connect(lp).connect(rg).connect(g)
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2200
      const fz = ctx.createGain(); fz.gain.value = 0.12
      src(this.crackle, 0.6).connect(hp).connect(fz).connect(g)
    }
  }
  /** Ambient events and level: called from update. */
  private ambience(dt: number, s: number): void {
    if (!this.ambG || !this.ctx) return
    const t = this.ctx.currentTime
    this.ambG.gain.setTargetAtTime(0.11 * (1 - 0.6 * Math.min(1, s)), t, 0.5)
    if (BIOME === 'desert') return
    this.ambT -= dt
    if (this.ambT > 0) return
    this.ambT = 1.5 + Math.random() * 3.5
    const pan = this.ctx.createStereoPanner(); pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(this.ambG)
    if (BIOME === 'jungle') {
      if (Math.random() < 0.18) {
        // Thunder, far off: a long low roll.
        this.burst(t, 3.2, 'lowpass', 220, 60, 1.4, 2.6, pan, 0.4)
      } else {
        // A call through the trees: a long falling whistle, sometimes answered.
        const n = Math.random() < 0.4 ? 2 : 1, base = 1300 + Math.random() * 900
        for (let i = 0; i < n; i++) {
          const t0 = t + i * 0.55
          const o = this.ctx.createOscillator(); o.type = 'sine'
          o.frequency.setValueAtTime(base, t0); o.frequency.exponentialRampToValueAtTime(base * 0.55, t0 + 0.4)
          const gg = this.ctx.createGain(); gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(0.12, t0 + 0.04); gg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.45)
          o.connect(gg).connect(pan); o.start(t0); o.stop(t0 + 0.5)
        }
      }
    } else if (BIOME === 'forest') {
      // A bird: a little phrase of 2-5 chirps, each a quick sine sweep.
      const n = 2 + Math.floor(Math.random() * 4), base = 2600 + Math.random() * 2200
      for (let i = 0; i < n; i++) {
        const t0 = t + i * (0.09 + Math.random() * 0.05)
        const o = this.ctx.createOscillator(); o.type = 'sine'
        o.frequency.setValueAtTime(base * (1 + Math.random() * 0.2), t0); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.3), t0 + 0.05)
        const gg = this.ctx.createGain(); gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(0.18, t0 + 0.01); gg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.07)
        o.connect(gg).connect(pan); o.start(t0); o.stop(t0 + 0.08)
      }
    } else if (BIOME === 'city' && this.shrineK > 0.5) {
      // On a shrine hill: now and then the temple bell (a bonshō's deep inharmonic strike, ringing for seconds), else
      // a gust through the cedars or a crow's call far off.
      const r = Math.random()
      if (r < 0.22) {
        for (const [m, v, d] of [[1, 0.2, 9], [2.0, 0.08, 6], [2.76, 0.07, 5], [5.4, 0.03, 3], [8.9, 0.015, 2]] as const) {
          const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 92 * m * (1 + (Math.random() - 0.5) * 0.004)
          const gg = this.ctx.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(v, t + 0.02); gg.gain.exponentialRampToValueAtTime(0.0005, t + d)
          o.connect(gg).connect(pan); o.start(t); o.stop(t + d + 0.1)
        }
        this.burst(t, 0.15, 'lowpass', 600, 200, 0.5, 0.7, pan)
        this.ambT = 9 + Math.random() * 12
      } else if (r < 0.7) this.burst(t, 3.5, 'bandpass', 900 + Math.random() * 600, 500, 0.9, 0.6, pan, 1.2)
      else for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
        const t0 = t + i * 0.45, o = this.ctx.createOscillator(); o.type = 'sawtooth'
        o.frequency.setValueAtTime(720, t0); o.frequency.exponentialRampToValueAtTime(560, t0 + 0.3)
        const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 2
        const gg = this.ctx.createGain(); gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(0.03, t0 + 0.04); gg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.34)
        o.connect(bp).connect(gg).connect(pan); o.start(t0); o.stop(t0 + 0.36)
      }
    } else if (BIOME === 'city') {
      const r = Math.random()
      if (r < 0.35) {
        // A crossing's signal somewhere below: two bright electronic chirps, repeated.
        const base = 2200 + Math.random() * 600
        for (let i = 0; i < 4; i++) {
          const t0 = t + i * 0.16, f = i % 2 ? base * 0.8 : base
          const o = this.ctx.createOscillator(); o.type = 'square'
          o.frequency.setValueAtTime(f, t0)
          const gg = this.ctx.createGain(); gg.gain.setValueAtTime(0, t0); gg.gain.linearRampToValueAtTime(0.035, t0 + 0.005); gg.gain.exponentialRampToValueAtTime(0.001, t0 + 0.1)
          const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500
          o.connect(lp).connect(gg).connect(pan); o.start(t0); o.stop(t0 + 0.12)
        }
      } else if (r < 0.7) {
        // A train passing far off: a long swell of rumble and rattle.
        this.burst(t, 3.5, 'bandpass', 420 + Math.random() * 200, 180, 1.2, 1.8, pan, 0.35)
      } else {
        // A tube buzzing as it flickers.
        const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 100
        const bp = this.ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3000; bp.Q.value = 4
        const gg = this.ctx.createGain(); gg.gain.setValueAtTime(0, t)
        for (let k = 0; k < 6; k++) gg.gain.setValueAtTime(Math.random() < 0.5 ? 0.025 : 0, t + k * 0.06)
        gg.gain.setValueAtTime(0, t + 0.4)
        o.connect(bp).connect(gg).connect(pan); o.start(t); o.stop(t + 0.42)
      }
    } else if (BIOME === 'ice') {
      // A creak: a low groan sliding down, then a sharp crack.
      this.burst(t, 0.6, 'bandpass', 160 + Math.random() * 80, 70, 0.9, 6, pan, 0.08)
      if (Math.random() < 0.5) this.burst(t + 0.5, 0.12, 'highpass', 2500, 1500, 0.6, 0.7, pan)
    } else {
      // A bloop: a slow low pop of gas through the lava.
      this.burst(t, 0.45, 'lowpass', 260 + Math.random() * 120, 60, 1.1, 3, pan, 0.03)
    }
  }

  // ───────────────────────── recorded audio ─────────────────────────

  /** Fetch + decode (cached; null if it failed — the synth carries on alone). */
  private async load(name: string, dir = 'sfx'): Promise<AudioBuffer | null> {
    const key = dir + '/' + name
    if (this.bufs.has(key)) return this.bufs.get(key)!
    this.bufs.set(key, null)
    try {
      const r = await fetch(`${import.meta.env.BASE_URL}${dir}/${name}.mp3`)
      const b = await this.ctx!.decodeAudioData(await r.arrayBuffer())
      this.bufs.set(key, b)
      return b
    } catch { return null }
  }

  /** Loop points inside the encoder's padding (leading/trailing near-silence): seamless loops. */
  private bounds(b: AudioBuffer): [number, number] {
    const d = b.getChannelData(0), th = 0.002
    let a = 0, e = d.length - 1
    while (a < d.length && Math.abs(d[a]) < th) a++
    while (e > a && Math.abs(d[e]) < th) e--
    return [a / b.sampleRate, (e + 1) / b.sampleRate]
  }

  private loopSrc(b: AudioBuffer, dest: AudioNode, gain: number): { src: AudioBufferSourceNode; g: GainNode } {
    const ctx = this.ctx!
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true
    const [l0, l1] = this.bounds(b); src.loopStart = l0; src.loopEnd = l1
    const g = ctx.createGain(); g.gain.value = gain
    src.connect(g).connect(dest); src.start(ctx.currentTime, l0)
    return { src, g }
  }

  /** A recorded loop, whole (its seam is made seamless offline — tools/audio/proc.py — and the MP3 decodes gapless:
   *  no trimming), from a random point. */
  private recLoop(b: AudioBuffer, dest: AudioNode, gain: number): Loop {
    const ctx = this.ctx!
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0; src.loopEnd = b.duration
    const g = ctx.createGain(); g.gain.value = gain
    src.connect(g).connect(dest); src.start(ctx.currentTime, Math.random() * b.duration)
    return { src, g }
  }

  /** The world's recorded bed (one to three loops), into the ambience; the synth's bed turned down under it. */
  private async recBeds(): Promise<void> {
    const ctx = this.ctx!
    if (!this.ambG) return
    // (Levels matched to the synth beds they replace, recorded off the output: first set, the menus came out 3–6 dB
    //  quieter — tools/audiorec.mjs.)
    const beds: [string, number][] = BIOME === 'desert' ? [['bed_desert', 3.5]] : BIOME === 'ice' ? [['bed_ice', 5.5]]
      : BIOME === 'lava' ? [['bed_lava', 4.6]] : BIOME === 'forest' ? [['bed_forest', 2.6], ['bed_stream', 2.4]]
      : BIOME === 'jungle' ? [['bed_jungle', 3.5], ['bed_jrain', 4.5]] : BIOME === 'city' ? [['bed_city', 3.8], ['bed_rain', 3.5], ['bed_neon', 1.0]] : []
    const dest = BIOME === 'city' && this.cityG ? this.cityG : this.ambG
    let any = false
    for (const [n, v] of beds) { const b = await this.load('rec/' + n); if (b) { this.recLoop(b, dest, v); any = true } }
    // (The jungle's rain recorded too now — a thunder-free stretch of a rain recording — its synth hiss down with the rest.)
    if (any && this.synAmb) this.synAmb.gain.setTargetAtTime(0.12, ctx.currentTime, 2)
  }

  /** The world's own space, measured (OpenAIR, CC BY 4.0, University of York; a CC0 street): its early reflections — a
   *  limestone gorge's slap for the canyons, mesas and lava fields, a snowy forest for the ice and the jungle, a street
   *  between five-storey buildings for YAKOU — beside the generated tail (kept for the long rolls after a blast), which
   *  steps down a little. Direct sound removed offline (tools/audio/irs.py): only what the place sends back. */
  private async placeVerb(): Promise<void> {
    const name = BIOME === 'city' ? 'ir_street' : BIOME === 'ice' || BIOME === 'jungle' ? 'ir_forest' : BIOME === 'space' ? '' : 'ir_canyon'
    if (!name) return
    const b = await this.load('rec/' + name)
    if (!b || !this.ctx) return
    const ctx = this.ctx, t = ctx.currentTime
    const c = ctx.createConvolver(); c.buffer = b
    const g = ctx.createGain(); g.gain.value = 0
    this.verbIn.connect(c).connect(g).connect(this.duck)
    g.gain.setTargetAtTime(0.6, t, 0.8)
    this.verbOut.gain.setTargetAtTime(0.75, t, 0.8)
  }

  private async loadLayers(): Promise<void> {
    const ctx = this.ctx!
    const R = (n: string) => this.load('rec/' + n)
    const [core, idle, burnR, ws, wh] = await Promise.all(['eng_core', 'eng_idle', 'burner', 'wind_soft', 'wind_hard'].map(R))
    if (core) this.rec.core = this.recLoop(core, this.eng, 0)
    // The rivals' engines recorded too (each its own copy of the turbojet's run, from its own point, through its own
    // distance filter), their pitch the Doppler's and their speed's; the synth saws a quarter under them.
    if (core) for (const v of this.rivalV) {
      const src = ctx.createBufferSource(); src.buffer = core; src.loop = true; src.loopEnd = core.duration
      src.connect(v.rf); src.start(ctx.currentTime, Math.random() * core.duration); v.rec = src
      v.sg.gain.value = 0.25
    }
    if (idle) this.rec.idle = this.recLoop(idle, this.eng, 0)
    if (burnR) this.rec.burn = this.recLoop(burnR, this.eng, 0)
    if (ws) this.rec.windS = this.recLoop(ws, this.eng, 0)
    if (wh) this.rec.windH = this.recLoop(wh, this.eng, 0)
    // The spray off the hull in water: a recorded stream run fast through the wash's band (rushing water, not hiss); a
    // quarter of the noise kept under it for the fine spray. (Loaded on water courses only.)
    if (this.washN && (BIOME === 'forest' || BIOME === 'jungle')) {
      const st = await R('bed_stream')
      if (st) {
        const src = ctx.createBufferSource(); src.buffer = st; src.loop = true; src.loopEnd = st.duration; src.playbackRate.value = 1.7
        const g = ctx.createGain(); g.gain.value = WASH_REC_GAIN
        src.connect(g).connect(this.washF); src.start(ctx.currentTime, Math.random() * st.duration)
        this.washN.gain.value = 0.25
      }
    }
    for (const n of ['x_large', 'x_med', 'x_far', 'crash', 'debris', 'gravel', 'dirt', 'splash', 'ice_break', 'thunder', 'flyby', 'missile', 'gun', 'zap', 'drag']) void R(n)
    void this.recBeds()
    void this.placeVerb()
    const eng = await this.load('engine-loop')
    if (eng) {
      // The recorded roar under the synth engine; a second, slower and darker copy is the burner.
      this.engS = this.loopSrc(eng, this.eng, 0)
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400
      lp.connect(this.eng)
      this.burnS = this.loopSrc(eng, lp, 0)
      this.gBurnS = this.gated(this.burnS.g, this.burnS.g, lp)
    }
    const wind = await this.load('wind-loop')
    if (wind) this.windS = this.loopSrc(wind, this.eng, 0)
    void this.load('whoosh'); void this.load('explosion')
    this.refreshMusic()
  }

  /** A recorded one-shot (rate ±, panned). */
  private sample(name: string, t: number, v: number, rate: number, out: AudioNode, offset = 0): void {
    const b = this.bufs.get('sfx/' + name)
    if (!b || !this.ctx) return
    const src = this.ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate
    const g = this.ctx.createGain(); g.gain.value = v
    src.connect(g).connect(out); g.connect(this.verbIn)
    src.start(Math.max(t, this.ctx.currentTime), offset)
  }
  /** A sample is loaded and decoded (else its synth stands in, at full strength). */
  private has(name: string): boolean { return !!this.bufs.get('sfx/' + name) }
  /** A slice of a recording: from `offset`, `dur` s long (a short fade out), through an optional high/low-pass — the
   *  recorded layer of a one-shot whose synth was the whole of it ("very computer generated" — the user). */
  private cut(name: string, t: number, v: number, rate: number, offset: number, dur: number, out: AudioNode = this.sfx, hp = 0, lp = 0, verb = 0.6): void {
    const b = this.bufs.get('sfx/' + name)
    if (!b || !this.ctx) return
    const ctx = this.ctx, t0 = Math.max(t, ctx.currentTime)
    const src = ctx.createBufferSource(); src.buffer = b; src.playbackRate.value = rate
    let node: AudioNode = src
    if (hp > 0) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp; node.connect(f); node = f }
    if (lp > 0) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; node.connect(f); node = f }
    const g = ctx.createGain(), fade = Math.min(0.25, dur * 0.4)
    g.gain.setValueAtTime(v, t0); g.gain.setValueAtTime(v, t0 + dur - fade); g.gain.linearRampToValueAtTime(0, t0 + dur)
    node.connect(g).connect(out)
    if (verb > 0) { const gv = ctx.createGain(); gv.gain.value = verb; g.connect(gv).connect(this.verbIn) }
    src.start(t0, offset); src.stop(t0 + dur + 0.05)
  }

  /** Which course is loaded (its AUTO track). */
  setCourse(id: string, world = 'desert'): void {
    this.courseTrack = COURSE_TRACK[id] ?? (world === 'orbit' ? 'space-battle' : 'neon-circuit')
    this.orbitRace = world === 'orbit'
    this.world = world
    this.shufflePlaylist()
    this.pickMenu()
    this.refreshMusic()
  }
  private world = 'desert'
  /** The menu's track now (MENU_LIST). */
  private menuTrack = 'empty-stretch'
  private pickMenu(): void { this.menuTrack = pickFresh(MENU_LIST[this.world] ?? MENU_LIST.desert, 2); this.trackT = 0 }
  /** A fresh order for the next race (or roam): the course's track and its world's, shuffled, starting on one not
   *  heard lately. (It was always the course's own track, then the same order — the same music every time.) */
  private shufflePlaylist(): void {
    const list = WORLD_LIST[this.world] ?? WORLD_LIST.desert
    const pool = [this.courseTrack, ...list.filter((t) => t !== this.courseTrack)]
    const first = pickFresh(pool)
    this.playlist = [first, ...shuffle(pool.filter((t) => t !== first))]
    this.plIdx = 0
  }
  private playlist: string[] = ['neon-circuit']
  /** The loaded course is an ORBIT race: up there the whole time, its playlist is its score (not SPACE_TRACK). */
  private orbitRace = false
  private plIdx = 0
  /** Seconds the current track has played; since a race last reported its progress. */
  private trackT = 0
  private progT = 99
  /** How far through the race (0 … 1): the score moves to the next track at each third. */
  setRaceProgress(f: number): void {
    this.progT = 0
    const i = Math.max(0, Math.min(2, Math.floor(f * 3)))
    if (i === this.plIdx || this.section !== 'drop') return
    this.plIdx = i
    if (this.ctx && this.musicChoice === 'auto') {
      // A riser into the change, so it lands as a moment, not a cut.
      const t = this.ctx.currentTime
      this.burst(t, 1.6, 'highpass', 300, 7000, 0.1, 0.7, this.music, 1.4)
    }
    this.refreshMusic()
  }

  /** The track the current section wants, faded in (1.6 s crossfade from whatever was playing). */
  refreshMusic(): void {
    if (!this.ctx || !this.trackBus) return
    if (this.musicChoice === 'synth') { this.fadeTrack(null); return }
    const id = this.musicChoice === 'auto' ? (this.playlist[this.plIdx % this.playlist.length] ?? this.courseTrack) : this.musicChoice
    const tr = TRACKS[id] ?? TRACKS['neon-circuit']
    const sec = this.section
    // A track picked in SETTINGS plays everywhere: the menu, space and every race (its climax for the final stretch).
    // (Only AUTO chooses by place: the menu had its own track and space its own, so a pick was only ever heard in a
    //  ground race — from the menu, or in ORBIT, every pick played the very same music.)
    const picked = this.musicChoice !== 'auto'
    const want = sec === 'build' ? null
      : picked ? (sec === 'final' && tr.climax ? tr.climax : tr.file)
        : this.inSpace && !this.orbitRace && sec !== 'title' && sec !== 'outro' ? SPACE_TRACK : sec === 'title' || sec === 'outro' ? this.menuTrack : sec === 'final' && tr.climax ? tr.climax : tr.file
    void this.playFile(want)
  }

  private wantFile: string | null = null
  /** Decoded music tracks kept at once (each ~40 MB of samples): all of them by default, the one playing on a device short
   *  of memory (main.ts LITE_MEM) — the others decoded again when wanted, under the fade in. */
  musicKeep = Infinity
  private async playFile(file: string | null): Promise<void> {
    this.wantFile = file
    if (file === (this.playing?.id ?? null)) return
    if (!file) { this.fadeTrack(null); return }
    const b = await this.load(file, 'music')
    if (!b || !this.ctx) return
    // (Only if still wanted: a slow load finishing after the section moved on used to win.)
    if (this.wantFile !== file || this.playing?.id === file) return
    this.fadeTrack({ id: file, ...this.loopSrc(b, this.trackBus, 0) })
    this.trackT = 0
    if (Number.isFinite(this.musicKeep)) {
      // (Insertion order is recency here: the one just played is moved to the end.)
      const key = 'music/' + file; this.bufs.delete(key); this.bufs.set(key, b)
      const ms = [...this.bufs.keys()].filter((k) => k.startsWith('music/'))
      for (const k of ms.slice(0, Math.max(0, ms.length - this.musicKeep))) this.bufs.delete(k)
    }
    noteRecent(file.replace(/-climax$/, ''))
  }

  private fadeTrack(next: { id: string; src: AudioBufferSourceNode; g: GainNode } | null): void {
    const t = this.ctx!.currentTime
    if (this.playing) {
      const old = this.playing
      old.g.gain.cancelScheduledValues(t); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + 1.6)
      old.src.stop(t + 1.7)
    }
    this.playing = next
    if (next) { next.g.gain.setValueAtTime(0, t); next.g.gain.linearRampToValueAtTime(1, t + 1.6) }
  }

  /** Is a recorded track the score (the generated one stays silent)? */
  private get tracksOn(): boolean { return this.musicChoice !== 'synth' }

  setVolumes(master: number, music: number, sfx: number): void {
    this.volume = { master, music, sfx }
    if (!this.ctx) return
    this.master.gain.value = master
    this.music.gain.value = music * 0.5 * (this.section === 'drop' || this.section === 'final' || this.section === 'break' ? 2.1 : 1)
    this.sfx.gain.value = sfx
  }

  /** YAKOU's trains (src/citytrain.ts): the nearest one's rumble (m away), and a sonic boom for each shock cone that
   *  reaches you this frame (its distance) — the double crack of an N-wave, a thud under each, a rolling tail. */
  private rumble: { src: AudioBufferSourceNode; g: GainNode; f: BiquadFilterNode } | null = null
  trains(nearest: number, booms: number[]): void {
    const ctx = this.ctx
    if (!ctx || !this.noise) return
    const t = ctx.currentTime
    if (!this.rumble && nearest < 3000) {
      const src = ctx.createBufferSource(); src.buffer = this.noise; src.loop = true
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 120; f.Q.value = 0.7
      const g = ctx.createGain(); g.gain.value = 0
      src.connect(f).connect(g).connect(this.sfx); src.start()
      this.rumble = { src, g, f }
    }
    if (this.rumble) {
      this.rumble.g.gain.setTargetAtTime(nearest < 3000 ? 0.9 * Math.exp(-nearest / 450) : 0, t, 0.15)
      this.rumble.f.frequency.setTargetAtTime(80 + 280 * Math.exp(-nearest / 250), t, 0.2)
    }
    for (const d of booms) {
      const v = Math.min(1.2, 900 / (d + 300))
      this.burst(t, 0.09, 'lowpass', 2400, 400, v * 0.9, 0.7)
      this.thump(t, 75, 28, 0.45, v * 0.8)
      this.burst(t + 0.11, 0.09, 'lowpass', 2000, 350, v * 0.8, 0.7)
      this.thump(t + 0.11, 65, 25, 0.5, v * 0.7)
      this.burst(t + 0.15, 1.4, 'lowpass', 500, 60, v * 0.35, 0.6)
    }
  }

  /** LAST TRAIN's horn: a three-note chord held a second and more — as it comes for you. `v` its loudness (0…1). */
  /** THUNDERHEAD's thunder (src/storm.ts) for a strike dist m away: close, a splitting crack then the sky falling in;
   *  far, a long low roll. Late by the distance (capped, as every sound here). */
  thunder(dist: number, pan = 0, close = false, big = false): void {
    if (!this.ctx) return
    // (close: the crack whatever the distance — a strike in view; big: a storm tree, the loudest of all.)
    const t = this.late(dist), k = this.fall(dist * (big ? 0.1 : 0.35)) * (big ? 1.25 : 1)
    const pn = this.ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan)); pn.connect(this.sfx)
    // (Recorded: a real thunder crack and its roll — near, whole; far, slowed and darker.)
    if (this.has('rec/thunder')) this.sample('rec/thunder', t, (dist < 1800 || close ? 1.1 : 0.7) * k, dist < 1800 || close ? 0.95 + Math.random() * 0.1 : 0.7 + Math.random() * 0.1, pn)
    if (dist < 1800 || close) {
      this.burst(t, 0.3, 'highpass', 5200, 1400, 1.1 * k, 0.7, pn, 0.002)
      this.burst(t + 0.02, 0.9, 'bandpass', 900, 160, 1.0 * k, 0.6, pn, 0.004)
      this.thump(t + 0.03, 70, 28, 1.3, 1.0 * k, pn)
    }
    this.burst(t + (dist < 1800 || close ? 0.15 : 0.0), 3.6 + Math.min(2, dist / 4000), 'lowpass', dist < 1800 || close ? 420 : 260, 42, (dist < 1800 || close ? 1.2 : 0.75) * k, 1.2, pn, 0.08)
  }

  /** BLACK ICE (src/blackice.ts): the ice ringing as a crack runs through it dist m away — the sound of clear lake ice: a
   *  falling "pew" (the high frequencies through the ice first, then the low: a dispersive chirp), a ping as it breaks, and
   *  the lake's long ring after it. (Not late by the distance: through the ice it arrives almost at once.) */
  iceSing(dist: number, pan = 0, big = false): void {
    if (!this.ctx) return
    const ctx = this.ctx, t = ctx.currentTime + 0.02, k = (1 / (1 + dist / 2600)) * (big ? 1.2 : 1)
    const pn = ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan)); pn.connect(this.sfx)
    // The ping: a sharp glassy tick.
    this.burst(t, 0.05, 'highpass', 6500, 3000, 0.35 * k, 0.9, pn, 0.001)
    // The chirp: two or three falls, each a little later and lower (the echoes off the lake's bed and shores).
    const falls = big ? 3 : 2
    for (let i = 0; i < falls; i++) {
      const t0 = t + i * (0.09 + 0.05 * Math.random()), f0 = (4200 + Math.random() * 1800) / (1 + i * 0.5), dur = 0.35 + 0.25 * Math.random() + i * 0.15
      const o = ctx.createOscillator(); o.type = 'sine'
      o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f0 * 0.06, t0 + dur)
      const g = ctx.createGain(); this.env(g, t0, (0.22 / (1 + i * 0.6)) * k, 0.004, dur)
      o.connect(g); g.connect(pn); g.connect(this.verbIn)
      o.start(t0); o.stop(t0 + dur + 0.05)
    }
    // A low thrum under it: the sheet itself.
    this.thump(t + 0.01, 120, 55, 0.7, 0.25 * k, pn)
  }

  /** THUNDERHEAD: a storm tree hitting the ground dist m away — a deep boom and the crash of its crown. */
  treeFall(dist: number, pan = 0): void {
    if (!this.ctx) return
    const t = this.late(dist), k = this.fall(dist * 0.15) * 1.2
    const pn = this.ctx.createStereoPanner(); pn.pan.value = Math.max(-1, Math.min(1, pan)); pn.connect(this.sfx)
    this.thump(t, 48, 22, 1.6, 1.1 * k, pn)
    this.burst(t + 0.02, 1.4, 'lowpass', 900, 70, 0.9 * k, 0.9, pn, 0.01)
    this.burst(t + 0.05, 0.6, 'bandpass', 2400, 500, 0.45 * k, 0.6, pn, 0.005)
  }

  horn(v: number): void {
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime, out = ctx.createGain()
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(0.3 * v, t + 0.06); out.gain.setValueAtTime(0.3 * v, t + 1.3); out.gain.linearRampToValueAtTime(0, t + 1.8)
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 1600; f.Q.value = 0.8
    f.connect(out).connect(this.sfx)
    for (const hz of [277, 330, 415]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = (Math.random() - 0.5) * 12; o.connect(f); o.start(t); o.stop(t + 1.9) }
  }

  /** Everything down to silence over s seconds (an instance handing over to the next). */
  fadeOut(s: number): void {
    if (!this.ctx) return
    const g = this.master.gain, t = this.ctx.currentTime
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(0, t + s)
  }

  /** Back from sleep (a world kept loaded behind another): the master level restored, sound running. */
  fadeIn(s: number): void {
    if (!this.ctx) return
    void this.ctx.resume()
    // (Back to this world in the menu: a fresh one of its tracks, not the one it was left on.)
    if (this.section === 'title') { this.pickMenu(); this.refreshMusic() }
    const g = this.master.gain, t = this.ctx.currentTime
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(this.volume.master, t + s)
  }

  suspend(on: boolean): void {
    if (!this.ctx) return
    if (on) void this.ctx.suspend(); else void this.ctx.resume()
  }

  /** The music's section (see the header). */
  setSection(s: Section): void {
    if (s === this.section) return
    if (s === 'build') this.shufflePlaylist()
    // (Back to the menu from a race or a roam: a fresh menu track.)
    if ((s === 'title' || s === 'outro') && this.section !== 'title' && this.section !== 'outro') this.pickMenu()
    this.section = s
    this.sectionT = 0
    if (!this.ctx) return
    // Racing, the score sits forward (it was under the engine and wind at Mach 6: "music while racing").
    // (×2.1 racing, up from 1.6: the player wanted it louder, "even in races, for effect".)
    this.music.gain.setTargetAtTime(this.volume.music * 0.5 * (s === 'drop' || s === 'final' || s === 'break' ? 2.1 : 1), this.ctx.currentTime, 0.4)
    this.refreshMusic()
    const t = this.ctx.currentTime
    if (s === 'drop') {
      // The drop lands: a crash cymbal, a sub hit, the filter wide open.
      this.cymbal(t, 0.5)
      this.thump(t, 60, 30, 1, 1)
      this.musicF.frequency.cancelScheduledValues(t)
      this.musicF.frequency.setTargetAtTime(20000, t, 0.05)
    } else if (s === 'break') {
      this.musicF.frequency.setTargetAtTime(600, t, 0.15)
    } else if (s === 'final') {
      this.cymbal(t, 0.4)
      this.musicF.frequency.setTargetAtTime(20000, t, 0.05)
    } else if (s === 'outro' || s === 'title') {
      this.musicF.frequency.setTargetAtTime(2400, t, 0.6)
    } else if (s === 'build') {
      this.musicF.frequency.setValueAtTime(500, t)
      this.musicF.frequency.exponentialRampToValueAtTime(9000, t + 3.4)
      // A riser into the drop.
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'
      o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(880, t + 3.4)
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2
      f.frequency.setValueAtTime(400, t); f.frequency.exponentialRampToValueAtTime(5000, t + 3.4)
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 3.3); g.gain.linearRampToValueAtTime(0, t + 3.45)
      o.connect(f).connect(g).connect(this.music); o.start(t); o.stop(t + 3.5)
      this.burst(t, 3.4, 'highpass', 300, 9000, 0.08, 0.7, this.music, 3.2)
    }
  }

  /** Per frame: engine, wind, rivals and music follow the race. */
  /** High-altitude turbulence (0 … 1, set by the game): gusts in the wind layer. */
  gust = 0
  update(dt: number, machIn: number, boost: number, brake: number, lockProg: number, locked: boolean, alive: boolean, heat: number, burning = false, rivals: RivalVoice[] = [], vac = 0): void {
    // Free roam and hunt (no race reporting its thirds): a new track every ~2.5 min, a riser into it.
    this.trackT += dt; this.progT += dt
    if (this.section === 'drop' && this.progT > 3 && this.trackT > 150 && this.musicChoice === 'auto' && this.ctx && !this.inSpace) {
      this.plIdx++
      this.trackT = 0
      this.burst(this.ctx.currentTime, 1.6, 'highpass', 300, 7000, 0.1, 0.7, this.music, 1.4)
      this.refreshMusic()
    }
    // The menu: the next of its world's tracks every ~2.5 min (crossfaded; no riser).
    if ((this.section === 'title' || this.section === 'outro') && this.trackT > 150 && this.musicChoice === 'auto' && this.ctx) {
      this.pickMenu()
      this.refreshMusic()
    }
    // (Every pitch and level here was tuned for Mach 1-10: in ORBIT, at Mach 60,000, the burner's sub was
    //  asked for 130 kHz and the wind kept growing — "very weird whooshing". Capped; and in vacuum there
    //  is no air: no wind, the engines a quieter hum through the hull.)
    const mach = Math.min(machIn, 12)
    const air = 1 - vac
    const ctx = this.ctx
    if (!ctx) return
    const t = ctx.currentTime
    const s = Math.min(mach / 6, 1.2)
    this.ambience(dt, s)
    const k = 0.06
    const live = alive ? 1 : 0
    const burn = burning && alive ? 1 : 0
    // With the recordings playing, the synth's tonal layers (the saw pair, the whine, the noise roar — what read as
    // "computer generated") drop under them; its sub rumble stays for weight.
    const R = this.rec, syn = R.core ? 0.3 : 1
    aim(this.rumbleG.gain, live * (0.32 + 0.35 * boost + 0.3 * burn), t, k)
    aim(this.rumbleF.frequency, 110 + 150 * s + 120 * boost, t, k)
    aim(this.roarG.gain, live * (0.1 + 0.32 * s + 0.25 * boost) * (0.35 + 0.65 * air) * (R.core ? 0.5 : 1), t, k)
    aim(this.roarF.frequency, 240 + 1400 * s + 500 * boost, t, k)
    const f0 = 36 + 72 * s + 22 * boost
    aim(this.toneA.frequency, f0, t, k)
    aim(this.toneB.frequency, f0 * 1.006, t, k)
    aim(this.toneF.frequency, 240 + 900 * s + 800 * boost, t, k)
    // (The synthesized layers at a quarter of what they were: under the recorded turbojet they 'sound computer-made' — the
    //  user, 2026-12-28: 'lower it a lot'.)
    aim(this.toneG.gain, live * (0.06 + 0.07 * boost) * syn * 0.25, t, k)
    aim(this.whine.frequency, 560 + 2700 * s * s, t, k)
    aim(this.whine2.frequency, 1130 + 5200 * s * s, t, k)
    // (The turbine's whine is the air's: in vacuum a third of it.)
    aim(this.whineG.gain, live * (0.004 + 0.042 * Math.min(1, s * s * s)) * (0.33 + 0.67 * air) * syn * 0.25, t, k)
    this.gBurn.level(burn * 0.7)
    aim(this.burnG.gain, burn * 0.7 * (R.burn ? 0.55 : 1), t, burn ? 0.06 : 0.18)
    aim(this.burnSub.frequency, 32 + mach * 2, t, 0.1)
    aim(this.burnRoarF.frequency, 600 + 140 * Math.min(10, mach), t, 0.2)
    aim(this.crackleG.gain, (burn * 3.2 + live * boost * 0.4) * (0.25 + 0.75 * air), t, 0.04)
    // (Quieter: "the wind passing noise is too much" — 2026-11-21.)
    // (+ the gusts of high-altitude turbulence: the wind layer swells and ebbs with it — flight icing, flight.ts AIR.)
    const gust = this.gust * (0.6 + 0.4 * Math.sin(t * 1.7) * Math.sin(t * 0.63 + 1))
    aim(this.windG.gain, (0.03 + 0.22 * Math.pow(Math.min(1, s), 1.5) + 0.18 * gust) * air * (R.windS ? 0.45 : 1), t, k)
    // Recorded layers: the roar's pitch rides the speed; the burner is the same roar, deeper and fat.
    if (this.engS) {
      aim(this.engS.src.playbackRate, 0.62 + 0.09 * Math.min(10, mach) + 0.08 * boost, t, 0.08)
      // (Leads the engine now: at 0.22 it sat 7-10 dB under the synth tone, inaudible.)
      aim(this.engS.g.gain, live * (0.55 + 0.6 * boost + 0.25 * Math.min(1, s)) * (R.core ? 0.4 : 1), t, 0.08)
    }
    if (this.burnS) {
      aim(this.burnS.src.playbackRate, 0.45 + 0.04 * Math.min(10, mach), t, 0.1)
      this.gBurnS?.level(burn * 1.4)
      aim(this.burnS.g.gain, burn * 1.4 * (R.burn ? 0.5 : 1), t, burn ? 0.05 : 0.2)
    }
    if (this.windS) {
      aim(this.windS.src.playbackRate, 0.75 + 0.5 * Math.min(1, s), t, 0.2)
      aim(this.windS.g.gain, live * 0.16 * Math.pow(Math.min(1.2, s), 1.4) * air * (R.windS ? 0.5 : 1), t, 0.15)
    }
    // The recordings. The turbojet's run is the engine: its pitch rides the speed (0.72× at rest → 1.32× at Mach 10),
    // louder with the boost; the small turbine's idle whine carries it at low speed and fades by ~Mach 4; the F-4's
    // afterburner is the burner; the soft wind grows with speed, the hard one joins above ~Mach 3.
    const s1 = Math.min(1, s), m10 = Math.min(10, mach)
    if (R.core) {
      aim(R.core.src.playbackRate, 0.72 + 0.06 * m10 + 0.07 * boost, t, 0.08)
      aim(R.core.g.gain, live * (0.8 + 0.42 * s1 + 0.45 * boost) * (0.45 + 0.55 * air), t, 0.08)
    }
    if (R.idle) {
      aim(R.idle.src.playbackRate, 0.92 + 0.25 * s1 + 0.05 * boost, t, 0.1)
      aim(R.idle.g.gain, live * 0.85 * Math.max(0, 1 - s1 * 1.5) * (0.5 + 0.5 * air), t, 0.12)
    }
    if (R.burn) {
      aim(R.burn.src.playbackRate, 0.86 + 0.025 * m10, t, 0.1)
      aim(R.burn.g.gain, burn * 1.25 * (0.4 + 0.6 * air), t, burn ? 0.05 : 0.2)
    }
    if (R.windS) {
      aim(R.windS.src.playbackRate, 0.8 + 0.4 * s1, t, 0.2)
      aim(R.windS.g.gain, live * (0.012 + 0.08 * Math.pow(s1, 1.3) + 0.05 * gust) * air, t, 0.15)
    }
    if (R.windH) {
      aim(R.windH.src.playbackRate, 0.85 + 0.3 * s1, t, 0.2)
      aim(R.windH.g.gain, live * 0.06 * Math.pow(Math.max(0, (s - 0.5) / 0.7), 1.4) * air, t, 0.15)
    }
    aim(this.windF.frequency, 500 + 8500 * Math.min(1, s * s), t, k)
    this.gBrake.level(live * brake * 0.26)
    aim(this.brakeG.gain, live * brake * 0.26, t, 0.03)
    this.breathT += dt * (0.75 + 0.6 * Math.min(1, s))
    const br = Math.max(0, Math.sin(this.breathT * Math.PI)) ** 2
    const bv = live * Math.max(0, (mach - 3.7) / 2) * br * 0.08 * air
    this.gBreath.level(bv)
    aim(this.breathG.gain, bv, t, 0.05)
    aim(this.breathF.frequency, this.breathT % 2 < 1 ? 1400 : 900, t, 0.1)
    // Rivals: Doppler (closing speed against sound), distance, pan.
    for (let i = 0; i < 3; i++) {
      const v = this.rivalV[i]
      const r = rivals[i]
      if (!r || !alive) { this.gRival[i].level(0); aim(v.g.gain, 0, t, 0.1); continue }
      const dop = Math.min(2.2, Math.max(0.45, 343 / Math.max(80, 343 - Math.max(-600, Math.min(260, r.closing)))))
      const base = (40 + 60 * Math.min(1, r.mach / 6)) * dop
      aim(v.o.frequency, base, t, 0.05)
      aim(v.o2.frequency, base * 1.5, t, 0.05)
      aim(v.f.frequency, 500 + 2500 * Math.min(1, 120 / Math.max(r.dist, 20)), t, 0.05)
      if (v.rec) {
        // (Its pitch the speed's, as yours is, times the Doppler — rising as it closes, falling as it pulls away; far off,
        //  muffled to a rumble by the distance.)
        aim(v.rec.playbackRate, Math.min(2.4, Math.max(0.35, (0.72 + 0.06 * Math.min(10, r.mach)) * dop)), t, 0.05)
        aim(v.rf.frequency, 350 + 5200 * Math.min(1, (90 / Math.max(r.dist, 15)) ** 1.2), t, 0.05)
      }
      const rv = 0.32 / (1 + (r.dist / 60) ** 1.5) * (v.rec ? 1.5 : 1)
      this.gRival[i].level(rv)
      aim(v.g.gain, rv, t, 0.04)
      aim(v.p.pan, Math.max(-1, Math.min(1, r.pan)), t, 0.04)
    }
    if (locked) {
      this.gLock.level(0.045)
      this.lockOsc.frequency.setTargetAtTime(1980, t, 0.01)
      this.lockG.gain.setTargetAtTime(0.045, t, 0.01)
    } else if (lockProg > 0) {
      this.lockBeepT -= dt
      if (this.lockBeepT <= 0) {
        this.lockBeepT = 0.16 - lockProg * 0.11
        this.gLock.level(0.05, t, 0.1)
        this.lockOsc.frequency.setValueAtTime(900 + lockProg * 900, t)
        this.lockG.gain.cancelScheduledValues(t)
        this.lockG.gain.setValueAtTime(0.05, t)
        this.lockG.gain.setTargetAtTime(0, t + 0.04, 0.01)
      }
    } else { this.gLock.level(0); this.lockG.gain.setTargetAtTime(0, t, 0.02) }
    this.sectionT += dt
    this.intensity += ((this.section === 'title' || this.section === 'outro' ? 0.2 : Math.max(Math.min(1, mach / 5), heat)) - this.intensity) * Math.min(1, dt * 0.8)
    aim(this.arpF.frequency, 600 + 5200 * this.intensity, t, 0.2)
    const pv = this.tracksOn ? 0 : this.section === 'break' || this.section === 'outro' || this.section === 'title' ? 0.07 : 0.035
    this.gPad.level(pv)
    aim(this.padG.gain, pv, t, 0.5)
    // The recorded track: quieter in a wreck (the filter does the rest), softer on the menu.
    if (this.trackBus) aim(this.trackBus.gain, this.section === 'break' ? 0.55 : this.section === 'title' || this.section === 'outro' ? 0.7 : 0.9, t, 0.3)
    this.schedule()
    for (const g of this.gates) g.check(t)
  }

  // ───────────────────────── music ─────────────────────────

  private schedule(): void {
    const ctx = this.ctx!
    while (this.nextStep < ctx.currentTime + 0.12) {
      this.playStep(this.stepI, this.nextStep)
      this.nextStep += STEP
      this.stepI++
    }
    if (this.nextStep < ctx.currentTime - 0.2) this.nextStep = ctx.currentTime + 0.05
  }

  private playStep(i: number, t: number): void {
    if (this.tracksOn && this.section !== 'build') { this.gBass.level(0); this.bassG.gain.setTargetAtTime(0, t, 0.1); return }
    const s = i % 16
    const bar = Math.floor(i / 16) % 8
    const sec = this.section
    const I = this.intensity
    const full = sec === 'drop' || sec === 'final'
    const ch = CHORDS[bar]
    if (s === 0) {
      for (const o of this.bassOsc) o.frequency.setTargetAtTime(mtof(ROOTS[bar] - 12), t, 0.02)
      for (let k = 0; k < this.padOsc.length; k++) this.padOsc[k].frequency.setTargetAtTime(mtof(ch[Math.floor(k / 3)]), t, 0.08)
    }
    if (sec === 'title' || sec === 'outro') {
      // Sparse: a soft kick on one, a ticking hat, the pad.
      if (s === 0 && bar % 2 === 0) this.kick(t, 0.5)
      if (s % 4 === 2) this.hat(t, 0.05, 0.03)
      if (sec === 'outro' && s % 2 === 0) this.pluck(t, mtof(ch[(s / 2) % 4] + 12), 0.04)
      this.gBass.level(0); this.bassG.gain.setTargetAtTime(0, t, 0.2)
      return
    }
    if (sec === 'build') {
      // The count-in: a kick on every beat, a snare roll that doubles.
      if (s % 4 === 0) this.kick(t, 0.8)
      const roll = this.sectionT < 1.7 ? 4 : this.sectionT < 2.6 ? 2 : 1
      if (s % roll === 0) this.snare(t, 0.25 + Math.min(0.6, this.sectionT * 0.18))
      this.gBass.level(0); this.bassG.gain.setTargetAtTime(0, t, 0.1)
      return
    }
    if (sec === 'break') {
      if (s === 0) this.kick(t, 0.6)
      if (s % 2 === 0) this.hat(t, 0.04, 0.03)
      this.gBass.level(0.12, t, 0.5); this.bassG.gain.setTargetAtTime(0.12, t, 0.1)
      if (s % 4 === 0) this.pluck(t, mtof(ch[(s / 4) % 4] + 12), 0.05)
      return
    }
    // The groove. Two-step kick, snare on 2 and 4, ghost notes, shuffled hats, a ride when it's on.
    if (s === 0 || s === 10 || (I > 0.5 && s === 7 && bar % 2 === 1)) this.kick(t, 1)
    if (s === 4 || s === 12) this.snare(t, 1)
    if ((s === 9 || s === 15) && Math.random() < 0.55) this.snare(t, 0.22)
    if (s % 2 === 0) this.hat(t, s % 4 === 2 ? 0.16 : 0.09, 0.03)
    else if (I > 0.25) this.hat(t, 0.05, 0.02)
    if (sec === 'final' && s % 4 === 2) this.hat(t, 0.07, 0.25)
    if (s === 0 && bar === 0 && full) this.cymbal(t, 0.25)
    const gate = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 0, 1][s]
    this.gBass.level(0.3, t, 0.5); this.bassG.gain.setTargetAtTime(gate ? 0.3 : 0.1, t, 0.01)
    const order = [0, 1, 2, 3, 2, 1, 3, 2]
    this.pluck(t, mtof(ch[order[s % 8]] + (s >= 8 ? 12 : 0)), 0.06 * Math.min(1, I * 1.4 + 0.2))
    // The lead hook, in the drop and the final stretch.
    if (full) {
      const n = LEAD[(i % 32) >> 1]
      if (n && i % 2 === 0) this.lead(t, mtof(n - (bar >= 6 ? 2 : 0)), sec === 'final' ? 0.07 : 0.05)
    }
  }

  private env(g: GainNode, t: number, peak: number, attack: number, decay: number): void {
    g.gain.setValueAtTime(0, t)
    g.gain.linearRampToValueAtTime(peak, t + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay)
  }

  private kick(t: number, v: number): void {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.frequency.setValueAtTime(170, t)
    o.frequency.exponentialRampToValueAtTime(44, t + 0.1)
    this.env(g, t, 0.95 * v, 0.002, 0.34)
    o.connect(g).connect(this.music)
    o.start(t); o.stop(t + 0.4)
    // The click on top.
    this.burst(t, 0.015, 'highpass', 3000, 2000, 0.25 * v, 0.5, this.music)
    this.gBass.level(0.28, t, 0.5)
    this.bassG.gain.setValueAtTime(0.04, t)
    this.bassG.gain.setTargetAtTime(0.28, t + 0.05, 0.06)
  }

  private snare(t: number, v: number): void {
    const ctx = this.ctx!
    const n = ctx.createBufferSource(); n.buffer = this.noise
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.6
    const g = ctx.createGain(); this.env(g, t, 0.5 * v, 0.001, 0.18)
    n.connect(f).connect(g); g.connect(this.music); g.connect(this.verbIn)
    n.start(t, Math.random()); n.stop(t + 0.25)
    const o = ctx.createOscillator(); o.type = 'triangle'
    o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(170, t + 0.07)
    const og = ctx.createGain(); this.env(og, t, 0.32 * v, 0.001, 0.09)
    o.connect(og).connect(this.music); o.start(t); o.stop(t + 0.15)
  }

  /** Metallic hats: square partials at inharmonic ratios, highpassed (the 808 recipe). */
  private hat(t: number, v: number, len: number): void {
    const ctx = this.ctx!
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 7000
    const g = ctx.createGain(); this.env(g, t, v, 0.001, len)
    for (const r of [2, 3, 4.16, 5.43, 6.79, 8.21]) {
      const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = 40 * r * 4.1
      o.connect(f); o.start(t); o.stop(t + len + 0.05)
    }
    f.connect(g).connect(this.music)
  }

  private cymbal(t: number, v: number): void {
    this.burst(t, 1.8, 'highpass', 5000, 4000, v, 0.4, this.music)
    this.burst(t, 1.6, 'bandpass', 8000, 6000, v * 0.5, 1, this.verbIn)
  }

  private pluck(t: number, hz: number, v: number): void {
    const ctx = this.ctx!
    const o = ctx.createOscillator(); o.type = 'square'; o.frequency.value = hz
    const g = ctx.createGain(); this.env(g, t, v, 0.002, 0.12)
    o.connect(g).connect(this.arpF); o.start(t); o.stop(t + 0.16)
  }

  private lead(t: number, hz: number, v: number): void {
    const ctx = this.ctx!
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 6
    f.frequency.setValueAtTime(5500, t); f.frequency.exponentialRampToValueAtTime(900, t + 0.25)
    const g = ctx.createGain(); this.env(g, t, v, 0.004, 0.28)
    for (const d of [-9, 9]) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.detune.value = d
      o.connect(f); o.start(t); o.stop(t + 0.35)
    }
    f.connect(g); g.connect(this.music); g.connect(this.verbIn)
  }

  // ───────────────────────── one-shots ─────────────────────────

  private burst(t: number, dur: number, type: BiquadFilterType, f0: number, f1: number, v: number, q = 0.8, dest: AudioNode = this.sfx, attack = 0.004): void {
    const ctx = this.ctx!
    const n = ctx.createBufferSource(); n.buffer = this.noise; n.loop = dur > 1.8
    const f = ctx.createBiquadFilter(); f.type = type; f.Q.value = q
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
    const g = ctx.createGain(); this.env(g, t, v, attack, dur)
    n.connect(f).connect(g).connect(dest)
    n.start(t, Math.random()); n.stop(t + dur + attack + 0.1)
  }

  private thump(t: number, f0: number, f1: number, dur: number, v: number, dest: AudioNode = this.sfx): void {
    const ctx = this.ctx!
    const o = ctx.createOscillator()
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur)
    const g = ctx.createGain(); this.env(g, t, v, 0.003, dur)
    o.connect(g).connect(dest); o.start(t); o.stop(t + dur + 0.05)
  }

  /** A panned bus for one sound (pan −1 … 1). */
  private panned(pan: number): AudioNode {
    if (!pan) return this.sfx
    const p = this.ctx!.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan))
    p.connect(this.sfx)
    return p
  }

  private late(dist: number): number { return this.ctx!.currentTime + Math.min(dist / 343, 1.4) }
  private fall(dist: number): number { return 1 / (1 + dist / 700) }

  explosion(dist: number, size: number, pan = 0): void {
    if (!this.ctx) return
    const t = this.late(dist)
    const v = this.fall(dist) * Math.min(1.4, 0.6 + size * 0.3)
    const out = this.panned(pan)
    // (Recorded first — a large or medium blast, a far one's dull roll past 1.5 km — the synth's bursts under it.)
    const rx = this.has('rec/x_med'), sy = rx ? 0.4 : 1
    if (rx) this.sample(dist > 1500 ? 'rec/x_far' : size > 1.2 ? 'rec/x_large' : 'rec/x_med', t, 1.1 * v, 0.9 + Math.random() * 0.18, out)
    this.sample('explosion', t, 0.9 * v * (rx ? 0.35 : 1), 0.8 + Math.random() * 0.25, out)
    this.thump(t, 90, 26, 1 + size * 0.2, 0.9 * v * (rx ? 0.6 : 1), out)
    this.burst(t, 1.3 + size * 0.3, 'lowpass', 2400, 110, 0.7 * v * sy, 0.8, out)
    this.burst(t + 0.02, 0.45, 'bandpass', 3000, 800, 0.25 * v * sy, 0.5, out)
    this.burst(t, 1.6, 'lowpass', 1500, 200, 0.35 * v, 0.7, this.verbIn)
  }

  /**
   * A wreck: a sub thud, a mid crunch sweeping down, a metal ring (detuned, fast-decaying partials),
   * then debris clattering for a second; a long tail in the reverb.
   */
  wreck(sev: number, dist = 0, pan = 0): void {
    if (!this.ctx) return
    const t = this.late(dist)
    const v = this.fall(dist) * (0.7 + sev * 0.4)
    const out = this.panned(pan)
    // (Recorded: a car dropped onto steel plates, its debris clattering after, under a medium blast; the synth's ring
    //  and clatter — the "computer" metal — a quarter as loud under them.)
    const rc = this.has('rec/crash'), sy = rc ? 0.25 : 1
    if (rc) {
      this.sample('rec/crash', t, 1.0 * v, 0.88 + Math.random() * 0.2, out)
      this.sample('rec/debris', t + 0.1, 0.7 * v, 0.9 + Math.random() * 0.2, out)
      this.sample('rec/x_med', t, 0.6 * v * Math.min(1, 0.5 + sev * 0.4), 0.85 + Math.random() * 0.15, out)
    }
    this.sample('explosion', t, 0.75 * v * (rc ? 0.3 : 1), 0.9 + Math.random() * 0.2, out)
    this.thump(t, 110, 24, 1.3, 1.2 * v * (rc ? 0.6 : 1), out)
    this.burst(t, 0.7, 'bandpass', 2600, 300, 1.0 * v * sy, 1.2, out)
    this.burst(t, 1.4, 'lowpass', 5000, 150, 0.8 * v * sy, 0.7, out)
    for (const hz of [287, 431, 683, 1093, 1617]) {
      const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = hz * (0.97 + Math.random() * 0.06)
      const g = this.ctx.createGain(); this.env(g, t, 0.07 * v * sy, 0.001, 0.6 + Math.random() * 0.5)
      o.connect(g); g.connect(out); g.connect(this.verbIn)
      o.start(t); o.stop(t + 1.3)
    }
    for (let i = 0; i < 10; i++) {
      const at = t + 0.12 + Math.random() * 1.2
      this.burst(at, 0.05 + Math.random() * 0.06, 'bandpass', 1500 + Math.random() * 3000, 800, 0.18 * v * (1 - i / 12) * sy, 3, out)
    }
    this.burst(t, 2.2, 'lowpass', 2000, 120, 0.5 * v, 0.6, this.verbIn)
  }

  /** A wreck hitting the ground again. */
  bounce(level: number, dist = 0, pan = 0): void {
    if (!this.ctx) return
    const t = this.late(dist)
    const v = this.fall(dist) * level
    const out = this.panned(pan)
    // (Recorded: rock into gravel; the synth's crack under it.)
    const rg = this.has('rec/gravel')
    if (rg) this.sample('rec/gravel', t, 1.1 * v, 0.8 + Math.random() * 0.35, out)
    this.thump(t, 140, 40, 0.35, 0.8 * v, out)
    this.burst(t, 0.3, 'bandpass', 1800, 500, 0.6 * v * (rg ? 0.4 : 1), 1.6, out)
    this.burst(t + 0.05, 0.25, 'highpass', 3000, 2000, 0.2 * v * (rg ? 0.4 : 1), 0.6, out)
  }

  /** A spire or a rival ripping past (pan: side). */
  whoosh(level: number, pan: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    // Doppler: the pitch falls as it passes, and it crosses from front-side to behind.
    const p = this.ctx.createStereoPanner()
    p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan * 0.4)), t); p.pan.linearRampToValueAtTime(Math.max(-1, Math.min(1, pan)), t + 0.25)
    p.connect(this.sfx)
    // (Recorded: a jet's pass-by, its own Doppler, from just before its peak — the synth's hiss and growl under it.)
    const rf = this.has('rec/flyby'), sy = rf ? 0.45 : 1
    if (rf) this.sample('rec/flyby', t, 0.42 * level, 1.15 + Math.random() * 0.35, p, 1.45)
    this.burst(t, 0.5, 'bandpass', 2600, 300, 0.3 * level * sy, 1.6, p, 0.05)
    this.sample('whoosh', t, 0.22 * level * sy, 1.1 + Math.random() * 0.4, p)
    this.dirty(t, 0.45, 300, 900, 120, 0.25 * level * sy, p)
  }

  missile(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    // (Recorded: a rocket's launch; the synth's thump and hiss under it.)
    const rm = this.has('rec/missile')
    if (rm) this.sample('rec/missile', t, 0.5, 1.05 + Math.random() * 0.15, this.sfx)
    this.thump(t, 140, 60, 0.12, 0.4)
    this.burst(t, 0.7, 'bandpass', 3800, 500, 0.45 * (rm ? 0.4 : 1), 1.2)
  }

  locked(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    for (let i = 0; i < 2; i++) {
      const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = 2200
      const g = this.ctx.createGain(); this.env(g, t + i * 0.07, 0.06, 0.002, 0.05)
      o.connect(g).connect(this.sfx); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 0.08)
    }
  }

  /** FREE ROAM: a crystal taken — a bell note that climbs with each one in a trail; a chord for all five. */
  chime(n: number, done: boolean): void {
    if (!this.ctx) return
    const ctx = this.ctx, t = ctx.currentTime
    const scale = [0, 2, 4, 7, 9, 12, 14]
    const notes = done ? [0, 4, 7, 12] : [scale[Math.min(scale.length - 1, n - 1)]]
    notes.forEach((st, i) => {
      const f = 660 * 2 ** (st / 12)
      for (const [mul, gain] of [[1, 0.13], [2.01, 0.04]] as const) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f * mul
        const g = ctx.createGain(); this.env(g, t + i * 0.07, gain, 0.004, done ? 0.9 : 0.5)
        o.connect(g).connect(this.sfx); o.start(t + i * 0.07); o.stop(t + i * 0.07 + 1)
      }
    })
  }

  /** Your pulse cannon: a short bright tick with a little body (12 a second — kept light). */
  pulse(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.burst(t, 0.06, 'bandpass', 2400, 900, 0.16, 2.2)
    const o = this.ctx.createOscillator(); o.type = 'square'
    o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(110, t + 0.05)
    const g = this.ctx.createGain(); this.env(g, t, 0.05, 0.001, 0.05)
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.07)
  }

  bolt(dist: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'
    o.frequency.setValueAtTime(1800, t); o.frequency.exponentialRampToValueAtTime(300, t + 0.15)
    const g = this.ctx.createGain(); this.env(g, t, 0.08 * this.fall(dist * 0.5), 0.002, 0.15)
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.2)
  }

  hit(heavy: boolean): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, heavy ? 120 : 220, 50, heavy ? 0.5 : 0.18, heavy ? 1 : 0.5)
    // (Recorded metal torn and struck, not a noise burst ringing two sine tones.)
    if (this.has('rec/debris')) {
      this.cut('rec/debris', t, heavy ? 0.5 : 0.4, heavy ? 0.85 : 1.2, Math.random() * 0.4, heavy ? 0.8 : 0.35, this.sfx, heavy ? 150 : 350, 6000)
      if (heavy && this.has('rec/crash')) this.cut('rec/crash', t, 0.32, 1.05, 0, 0.6, this.sfx, 120)
      return
    }
    this.burst(t, heavy ? 0.6 : 0.25, 'bandpass', 2500, 400, heavy ? 0.9 : 0.6, 2)
    const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = heavy ? 310 : 620
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = heavy ? 457 : 913
    const g = this.ctx.createGain(); this.env(g, t, 0.18, 0.001, 0.5)
    o.connect(g); o2.connect(g); g.connect(this.sfx)
    o.start(t); o2.start(t); o.stop(t + 0.6); o2.stop(t + 0.6)
  }

  crash(big: boolean): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    if (this.has('rec/crash')) this.sample('rec/crash', t, big ? 1.0 : 0.45, (big ? 0.85 : 1.1) + Math.random() * 0.2, this.sfx)
    if (big) {
      this.sample('explosion', t, 0.8, 0.85 + Math.random() * 0.2, this.sfx)
      this.thump(t, 80, 25, 1.0, 1.1)
      this.dirty(t, 1.2, 3000, 1200, 150, 0.8)
      this.burst(t, 0.5, 'highpass', 3000, 2000, 0.3)
      this.pops(t + 0.05, 0.8, 18, 0.4)
    } else {
      this.burst(t, 0.22, 'bandpass', 1800, 600, 0.55, 1.5)
      this.thump(t, 160, 60, 0.15, 0.5)
    }
  }

  flyby(v: number): void { this.whoosh(v, 0) }

  /** The afterburner lighting: a suck of air, then a hollow WHOOMP as it catches, a burst of pops. */
  boostKick(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.burst(t, 0.09, 'bandpass', 600, 2400, 0.25, 1.2, this.sfx, 0.06)
    this.thump(t + 0.07, 62, 28, 0.7, 1.0)
    // (The burner lighting: a recorded blast's first whump, slowed and muffled, under the synth's fire.)
    if (this.has('rec/x_med')) this.cut('rec/x_med', t + 0.06, 0.4, 0.72, 0, 0.9, this.sfx, 40, 900, 0.4)
    this.dirty(t + 0.07, 0.9, 180, 1600, 260, this.has('rec/x_med') ? 0.4 : 0.6)
    this.pops(t + 0.08, 0.5, 14, 0.5)
    this.burst(t + 0.07, 1.4, 'lowpass', 900, 150, 0.35, 0.6, this.verbIn)
  }

  /** Saturated brown noise swept lo → hi → down: fire, body, mass (where plain noise sounds thin). */
  private dirty(t: number, dur: number, f0: number, f1: number, f2: number, v: number, dest: AudioNode = this.sfx): void {
    const ctx = this.ctx!
    const n = ctx.createBufferSource(); n.buffer = this.brown
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.9
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.2); f.frequency.exponentialRampToValueAtTime(f2, t + dur)
    const w = ctx.createWaveShaper(); const c = new Float32Array(512); for (let i = 0; i < 512; i++) c[i] = Math.tanh(((i / 511) * 2 - 1) * 3); w.curve = c
    const g = ctx.createGain(); this.env(g, t, v, 0.01, dur)
    n.connect(f).connect(w).connect(g).connect(dest)
    n.start(t, Math.random()); n.stop(t + dur + 0.1)
  }

  /** A run of crackle pops (n over dur seconds). */
  private pops(t: number, dur: number, n: number, v: number, dest: AudioNode = this.sfx): void {
    const ctx = this.ctx!
    for (let i = 0; i < n; i++) {
      const at = t + Math.random() * dur
      const s = ctx.createBufferSource(); s.buffer = this.crackle
      const g = ctx.createGain(); g.gain.value = v * (1 - (at - t) / dur * 0.6)
      s.connect(g).connect(dest)
      s.start(at, Math.random() * 2.9, 0.04)
    }
  }

  /** Continuous: sand under a sliding hull (level 0…1), the drift charge (0…1), spin yaw rate. */
  /** AVALANCHE: how close the snow is (0 far or none … 1 on you). */
  avalanche(k: number): void {
    if (!this.ctx || !this.gAval) return
    const t = this.ctx.currentTime, rum = 1.6 * Math.pow(Math.max(0, k), 1.4), hiss = 0.32 * Math.max(0, (k - 0.55) / 0.45)
    this.gAval.level(rum); aim(this.avalG.gain, rum, t, 0.2)
    this.gAvalH.level(hiss); aim(this.avalHG.gain, hiss, t, 0.15)
  }

  /** A living-world event round you (FREE ROAM): a low roar (`rum`) and a hiss (`hiss`), 0–1 each — the avalanche's
   *  own two voices, which nothing else uses outside its course: a sandstorm's roar and sand, an eruption's rumble, rain. */
  eventAmb(rum: number, hiss: number): void {
    if (!this.ctx || !this.gAval) return
    const t = this.ctx.currentTime, r = 1.3 * Math.pow(Math.max(0, rum), 1.3), h = 0.28 * Math.max(0, hiss)
    this.gAval.level(r); aim(this.avalG.gain, r, t, 0.5)
    this.gAvalH.level(h); aim(this.avalHG.gain, h, t, 0.4)
  }

  slide(level: number, charge: number, spinYaw: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.gSlide.level(level * 1.4)
    aim(this.slideG.gain, level * 1.4, t, 0.05)
    aim(this.slideF.frequency, 500 + level * 900, t, 0.08)
    // Recorded gravel under the hull (a drag along a farm lane, looped, evened out, 120 Hz–5.5 kHz), quickening as the slide
    // deepens; a third of the brown noise kept under it. (The noise alone: 'very computer generated'.)
    if (!this.slideRec) {
      const b = this.bufs.get('sfx/rec/drag')
      if (b) {
        const src = this.ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopEnd = b.duration
        const g = this.ctx.createGain(); g.gain.value = SLIDE_REC_GAIN
        const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3000; lp.Q.value = 0.5
        src.connect(g).connect(lp).connect(this.slideAM); src.start(t, Math.random() * b.duration)
        this.slideN.gain.value = 0.33; this.slideRec = src
      }
    }
    if (this.slideRec) aim(this.slideRec.playbackRate, 0.85 + level * 0.45, t, 0.1)
    const sz = level > 0 && charge > 0.1 ? 0.8 + charge * 3 : 0
    this.gSizzle.level(sz)
    aim(this.sizzleG.gain, sz, t, 0.06)
    aim(this.sizzleF.frequency, 1400 + charge * 4200, t, 0.1)
    // Spinning: the engine note wows with the rotation (the exhaust swings toward and away from you).
    this.toneWob.gain.setTargetAtTime(spinYaw ? 9 + Math.min(220, Math.abs(spinYaw) * 40) : 9, t, 0.05)
  }

  /** Running in water: `level` 0–1 (its depth and speed). */
  wash(level: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.gWash.level(level * 0.8); aim(this.washG.gain, level * 0.8, t, 0.08)
    aim(this.washF.frequency, 1100 + level * 1500, t, 0.1)
    this.gRumble.level(level * 1.1); aim(this.hullG.gain, level * 1.1, t, 0.12)
  }

  /** The drift charge reaching a level: a heavy thunk and a bright ring rising with the level. */
  driftLevel(lvl: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, 140, 55, 0.22, 0.55)
    const hz = lvl >= 2 ? 1320 : 880
    for (const r of [1, 2.01, 2.76]) {
      const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = hz * r
      const g = this.ctx.createGain(); this.env(g, t, 0.05 / r, 0.002, 0.35)
      o.connect(g); g.connect(this.sfx); g.connect(this.verbIn); o.start(t); o.stop(t + 0.4)
    }
    this.pops(t, 0.15, lvl >= 2 ? 10 : 5, 0.35)
  }

  /** Letting a charged drift go: the stored energy kicks through the exhaust. */
  driftRelease(lvl: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, 90, 36, 0.5, 0.8)
    this.dirty(t, 0.7, 300, 2600, 300, 0.45 + lvl * 0.15)
    this.pops(t, 0.4, 8 + lvl * 6, 0.45)
  }

  /** Grip lets go: a lurch (the hull biting sideways) and the sand roaring up. */
  spinOut(flip: boolean): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, flip ? 70 : 110, 30, flip ? 0.9 : 0.5, flip ? 1.1 : 0.7)
    this.dirty(t, flip ? 1.4 : 0.9, 220, 1200, 160, flip ? 0.7 : 0.5)
    this.burst(t, 0.6, 'bandpass', 900, 3200, 0.3, 1.5, this.sfx, 0.08)
  }

  /** A sonic boom is an N-wave: two sharp cracks ~0.1 s apart, a bass push, a long rolling tail. */
  machCrack(n: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const v = 0.4 + n * 0.05
    this.thump(t, 85, 30, 0.45, 0.55)
    // (Recorded: a far blast's double crack — a sonic boom's N-wave is two — its rumble filtered off; it rolls on in the
    //  reverb. Two noise ticks were the whole of it before.)
    if (this.has('rec/x_far')) { this.cut('rec/x_far', t, v * 1.6, 1.15 + Math.random() * 0.1, 0, 1.3, this.sfx, 240, 0, 1.0); return }
    this.burst(t, 0.06, 'highpass', 1800, 900, v, 0.7, this.sfx, 0.001)
    this.burst(t + 0.1, 0.07, 'highpass', 1500, 700, v * 0.85, 0.7, this.sfx, 0.001)
    this.dirty(t, 1.6, 900, 400, 60, 0.3, this.verbIn)
  }

  barrier(phase: 'silence' | 'boom'): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const d = this.duck.gain
    d.cancelScheduledValues(t)
    if (phase === 'silence') {
      d.setValueAtTime(d.value, t)
      d.linearRampToValueAtTime(0.02, t + 0.07)
      const o = this.ctx.createOscillator(); o.frequency.value = 7040
      const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.025, t + 0.3); g.gain.linearRampToValueAtTime(0, t + 0.5)
      o.connect(g).connect(this.master); o.start(t); o.stop(t + 0.55)
    } else {
      d.setValueAtTime(1, t)
      const ctx = this.ctx
      const boom = (at: number, v: number) => {
        const n = ctx.createBufferSource(); n.buffer = this.noise
        const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(5000, at); f.frequency.exponentialRampToValueAtTime(90, at + 1.4)
        const g = ctx.createGain(); this.env(g, at, v, 0.002, 1.6)
        n.connect(f).connect(g).connect(this.master); n.start(at, Math.random()); n.stop(at + 1.8)
        const o = ctx.createOscillator(); o.frequency.setValueAtTime(70, at); o.frequency.exponentialRampToValueAtTime(22, at + 1.2)
        const og = ctx.createGain(); this.env(og, at, v * 1.1, 0.002, 1.3)
        o.connect(og).connect(this.master); o.start(at); o.stop(at + 1.4)
      }
      boom(t, 0.9)
      boom(t + 0.11, 0.7)
    }
  }

  charge(dist: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'
    o.frequency.setValueAtTime(80, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.8)
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2000
    const g = this.ctx.createGain(); const v = 0.12 / (1 + dist / 5000)
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.75); g.gain.linearRampToValueAtTime(0, t + 0.85)
    o.connect(f).connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.9)
  }

  cannon(dist: number): void {
    if (!this.ctx) return
    const t = this.late(dist * 0.5)
    const v = 1 / (1 + dist / 4000)
    this.thump(t, 60, 25, 1.2, 1.1 * v)
    this.burst(t, 1.0, 'lowpass', 1800, 100, 0.8 * v)
  }

  /** ORBIT's jump drive: its spool (a whine rising over `dur` s on a building rumble — cut short by jumpCancel), the kick
   *  into the jump, and the drop back out. */
  private spoolSrc: AudioScheduledSourceNode[] = []
  jumpSpool(dur: number): void {
    if (!this.ctx) return
    const ctx = this.ctx, t = ctx.currentTime
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 7
    f.frequency.setValueAtTime(260, t); f.frequency.exponentialRampToValueAtTime(5200, t + dur)
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.08, t + dur * 0.92); g.gain.linearRampToValueAtTime(0, t + dur + 0.1)
    f.connect(g).connect(this.sfx)
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(48, t); o.frequency.exponentialRampToValueAtTime(760, t + dur)
    const o2 = ctx.createOscillator(); o2.type = 'triangle'; o2.frequency.setValueAtTime(97, t); o2.frequency.exponentialRampToValueAtTime(1530, t + dur)
    o.connect(f); o2.connect(f)
    const n = ctx.createBufferSource(); n.buffer = this.brown; n.loop = true
    const nf = ctx.createBiquadFilter(); nf.type = 'lowpass'; nf.frequency.setValueAtTime(90, t); nf.frequency.exponentialRampToValueAtTime(700, t + dur)
    const ng = ctx.createGain(); ng.gain.setValueAtTime(0, t); ng.gain.linearRampToValueAtTime(0.55, t + dur); ng.gain.linearRampToValueAtTime(0, t + dur + 0.12)
    n.connect(nf).connect(ng).connect(this.sfx)
    for (const sNode of [o, o2, n]) { sNode.start(t); sNode.stop(t + dur + 0.2) }
    this.spoolSrc = [o, o2, n]
  }
  jumpCancel(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    for (const sNode of this.spoolSrc) { try { sNode.stop(t + 0.06) } catch { /* already stopped */ } }
    this.spoolSrc = []
    // (A falling chirp: the drive winding down.)
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.45)
    const g = this.ctx.createGain(); this.env(g, t, 0.05, 0.01, 0.45)
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.5)
  }
  jumpGo(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, 70, 20, 1.6, 1.2)
    this.burst(t, 0.25, 'bandpass', 900, 5000, 0.35, 1.4)
    this.burst(t + 0.02, 2.6, 'lowpass', 2600, 70, 0.9)
    this.dirty(t, 1.4, 160, 1400, 90, 0.5)
  }
  jumpDrop(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.burst(t, 0.5, 'bandpass', 4000, 300, 0.3, 1.2)
    this.thump(t + 0.04, 55, 24, 1.1, 0.9)
    this.burst(t + 0.04, 1.4, 'lowpass', 1500, 80, 0.5, 0.8, this.verbIn)
  }

  shockwave(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, 50, 18, 2.2, 1.4)
    this.burst(t, 2.4, 'lowpass', 3000, 60, 1.1)
  }

  /** Under an aurora storm (0…1): a faint high shimmer — three sines of a minor chord, each breathing slowly. Made on
   *  arrival and stopped a few seconds after you leave (nothing running the rest of the time). */
  shimmer(k: number): void {
    if (!this.ctx) return
    k = Math.max(0, Math.min(1, k))
    if (Math.abs(k - this.shimK) < 0.02 && !(k === 0 && this.shimK !== 0)) return
    this.shimK = k
    const ctx = this.ctx, t = ctx.currentTime
    if (!this.shimG) {
      if (k <= 0) return
      const g = ctx.createGain(); g.gain.value = 0
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3200
      g.connect(lp).connect(this.sfx)
      for (const [f, rate] of [[1318.5, 0.13], [1567.98, 0.17], [1975.5, 0.21]] as const) {
        const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = f; o.detune.value = (Math.random() - 0.5) * 8
        const amp = ctx.createGain(); amp.gain.value = 0.5
        const lfo = ctx.createOscillator(); lfo.frequency.value = rate; const depth = ctx.createGain(); depth.gain.value = 0.5
        lfo.connect(depth).connect(amp.gain); o.connect(amp).connect(g); o.start(t); lfo.start(t)
        this.shimOsc.push(o, lfo)
      }
      this.shimG = g
    }
    clearTimeout(this.shimOff)
    this.shimG.gain.setTargetAtTime(0.022 * k, t, 1.6)
    // (Back in within the fade: the stop is cancelled above and the same voices carry on.)
    if (k <= 0) {
      const g = this.shimG
      this.shimOff = window.setTimeout(() => { if (this.shimG !== g) return; for (const o of this.shimOsc) { try { o.stop() } catch { /* stopped */ } } this.shimOsc.length = 0; g.disconnect(); this.shimG = null }, 6000)
    }
  }
  private shimG: GainNode | null = null
  private shimOsc: OscillatorNode[] = []
  private shimK = 0
  private shimOff = 0
  /** A pilot's horn, dist m off at pan: two quick bright notes (waving back). */
  toot(dist: number, pan = 0): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime + 0.12, v = 0.07 * this.fall(dist * 0.5), out = this.panned(pan)
    for (const [dt, f] of [[0, 587], [0.16, 740]] as const) {
      for (const mul of [1, 1.005]) {
        const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = f * mul
        const g = this.ctx.createGain(); this.env(g, t + dt, v, 0.01, 0.13)
        o.connect(g).connect(out); o.start(t + dt); o.stop(t + dt + 0.2)
      }
    }
  }
  /** Deep in a sandstorm's dust (0…1): the world heard through it, muffled. */
  dust(k: number): void {
    if (!this.ctx || !this.dustF || Math.abs(k - this.dustK) < 0.02) return
    this.dustK = k
    // (~3.5 kHz at the thickest: at 2 kHz the storm's own hiss went dull with everything else.)
    this.dustF.frequency.setTargetAtTime(20000 * Math.pow(0.1, 0.75 * Math.min(1, Math.max(0, k))), this.ctx.currentTime, 0.25)
  }
  private dustF: BiquadFilterNode | null = null
  private dustK = 0

  slowmo(amount: number): void {
    if (!this.ctx) return
    this.lowpass.frequency.setTargetAtTime(20000 - amount * 18800, this.ctx.currentTime, 0.08)
  }

  beep(high: boolean): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator(); o.type = 'square'; o.frequency.value = high ? 1320 : 660
    const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 3000
    const g = this.ctx.createGain(); this.env(g, t, 0.16, 0.004, high ? 0.7 : 0.28)
    o.connect(f).connect(g); g.connect(this.sfx); g.connect(this.verbIn)
    o.start(t); o.stop(t + 0.8)
  }

  gate(big: boolean): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    // Through the curtain: a field hum you punch through (a phasey rush), then a soft bell pair.
    this.burst(t, 0.35, 'bandpass', 5000, 900, 0.3, 3, this.sfx, 0.01)
    this.thump(t, 70, 45, 0.25, 0.35)
    const notes = big ? [659.3, 987.8, 1318.5] : [783.99, 1174.7]
    notes.forEach((hz, i) => {
      for (const [r, a] of [[1, 1], [2.76, 0.3], [5.4, 0.12]] as const) {
        const o = this.ctx!.createOscillator(); o.type = 'sine'; o.frequency.value = hz * r
        const g = this.ctx!.createGain(); this.env(g, t + 0.05 + i * 0.08, 0.07 * a, 0.002, 0.7 / r + 0.2)
        o.connect(g); g.connect(this.sfx); g.connect(this.verbIn)
        o.start(t + 0.05 + i * 0.08); o.stop(t + 1.2)
      }
    })
  }

  /** The finish: a brass-ish chord stab and a rising arpeggio, into the reverb. */
  fanfare(win: boolean): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const root = win ? 57 : 52
    const chord = win ? [0, 4, 7, 12, 16] : [0, 3, 7, 12]
    for (const n of chord) for (const d of [-7, 7]) {
      const o = this.ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = mtof(root + n); o.detune.value = d
      const f = this.ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(3500, t + 0.15); f.frequency.exponentialRampToValueAtTime(800, t + 1.6)
      const g = this.ctx.createGain(); this.env(g, t, 0.05, 0.02, 1.8)
      o.connect(f).connect(g); g.connect(this.music); g.connect(this.verbIn)
      o.start(t); o.stop(t + 2)
    }
    chord.forEach((n, i) => this.pluck(t + 0.3 + i * 0.09, mtof(root + 12 + n), 0.09))
    this.cymbal(t, 0.4)
  }

  missed(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const o = this.ctx.createOscillator(); o.type = 'sawtooth'
    o.frequency.setValueAtTime(320, t); o.frequency.exponentialRampToValueAtTime(140, t + 0.4)
    const g = this.ctx.createGain(); this.env(g, t, 0.12, 0.005, 0.4)
    o.connect(g).connect(this.sfx); o.start(t); o.stop(t + 0.5)
  }

  pad(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.thump(t, 95, 40, 0.35, 0.6)
    // (Recorded: a jet's pass at its peak, quickened and cut short — the rush of the kick; the synth's fire under it.)
    const rf = this.has('rec/flyby')
    if (rf) this.cut('rec/flyby', t, 0.45, 1.4, 1.45, 0.75, this.sfx, 120, 7000, 0.5)
    this.dirty(t, 0.6, 400, 3000, 500, rf ? 0.2 : 0.35)
    this.burst(t + 0.05, 0.5, 'highpass', 2000, 6000, rf ? 0.06 : 0.12, 0.7, this.verbIn)
  }

  launch(v: number): void {
    if (!this.ctx) return
    // (Off the lip, the air rushing: the recorded pass's peak, slower than the pad's, under a halved sweep.)
    const rf = this.has('rec/flyby'), t = this.ctx.currentTime
    if (rf) this.cut('rec/flyby', t, 0.14 + v * 0.18, 1.15, 1.3, 0.9, this.sfx, 150, 6000, 0.5)
    this.burst(t, 0.8, 'bandpass', 600, 2400, (0.25 + v * 0.3) * (rf ? 0.5 : 1), 0.8)
  }

  land(impact: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    const v = Math.min(1.2, impact / 60)
    this.thump(t, 120, 35, 0.4 + v * 0.3, 0.5 + v * 0.6)
    // (Recorded: a slump of earth and the grit of gravel under the hull — the noise sweep over them was the whole of it.)
    if (this.has('rec/dirt')) {
      this.cut('rec/dirt', t, 0.45 + v * 0.5, 1.15 + Math.random() * 0.15, 0.3, 0.45 + v * 0.45, this.sfx, 70, 3000)
      this.cut('rec/gravel', t + 0.01, 0.15 + v * 0.3, 0.85 + Math.random() * 0.2, 0.06, 0.5, this.sfx, 250, 2500)
    } else {
      this.dirty(t, 0.5 + v * 0.5, 1500, 700, 120, 0.25 + v * 0.45)
      this.burst(t + 0.02, 0.3, 'highpass', 2500, 5000, 0.08 * v, 0.6)
    }
  }

  clang(v: number): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    // (Recorded metal, not two sine bells over a noise burst.)
    if (this.has('rec/debris')) { this.cut('rec/debris', t, 0.36 * v + 0.16, 1.2 + Math.random() * 0.15, 0.05 + Math.random() * 0.3, 0.35, this.sfx, 400, 4200); return }
    this.burst(t, 0.3, 'bandpass', 2200, 700, 0.5 * v + 0.2, 2.5)
    const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 410
    const o2 = this.ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 647
    const g = this.ctx.createGain(); this.env(g, t, 0.14 * v + 0.05, 0.001, 0.4)
    o.connect(g); o2.connect(g); g.connect(this.sfx); g.connect(this.verbIn)
    o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.5)
  }

  scrape(level: number): void {
    if (!this.ctx) return
    if (!this.scrapeG) {
      const f = this.ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 1700; f.Q.value = 3
      const am = this.ctx.createGain(); am.gain.value = 0.6
      const lfo = this.ctx.createOscillator(); lfo.type = 'sawtooth'; lfo.frequency.value = 37
      const lg = this.ctx.createGain(); lg.gain.value = 0.4
      lfo.connect(lg).connect(am.gain); lfo.start()
      this.scrapeG = this.ctx.createGain(); this.scrapeG.gain.value = 0
      const n = this.ctx.createBufferSource(); n.buffer = this.noise; n.loop = true; n.start()
      // (Recorded metal ground along a wall — the debris cut, run fast, looped — through the same band; a quarter of the
      //  sawtooth-chopped noise kept for its rasp. The noise alone was the whole of it: 'very computer generated'.)
      const nG = this.ctx.createGain(); nG.gain.value = 1
      n.connect(nG).connect(f)
      this.scrapeN = { f, nG }
      f.connect(am).connect(this.scrapeG).connect(this.sfx)
      this.gScrape = this.gated(this.scrapeG, this.scrapeG, this.sfx)
    }
    // (Built on the first call — every frame from boot, before the recordings load: the metal joins when it has.)
    if (this.scrapeN && !this.scrapeRec) {
      const deb = this.bufs.get('sfx/rec/debris')
      if (deb) {
        const { f, nG } = this.scrapeN
        const src = this.ctx.createBufferSource(); src.buffer = deb; src.loop = true; src.loopEnd = deb.duration; src.playbackRate.value = 1.35
        const g = this.ctx.createGain(); g.gain.value = SCRAPE_REC_GAIN
        src.connect(g).connect(f); src.start(this.ctx.currentTime, Math.random() * deb.duration)
        f.Q.value = 1.2; nG.gain.value = 0.25
        this.scrapeRec = true
      }
    }
    this.gScrape!.level(Math.min(1, level) * 0.45)
    aim(this.scrapeG.gain, Math.min(1, level) * 0.45, this.ctx.currentTime, 0.03)
  }

  death(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.explosion(0, 3)
    this.duck.gain.cancelScheduledValues(t)
    this.duck.gain.setTargetAtTime(0.4, t + 0.4, 1.2)
  }

  revive(): void {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.duck.gain.cancelScheduledValues(t)
    this.duck.gain.setTargetAtTime(1, t, 0.2)
    this.lowpass.frequency.setTargetAtTime(20000, t, 0.1)
  }
}
