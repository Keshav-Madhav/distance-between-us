// Living-world events (free roam): things happen in a world whether or not you go and see — a sandstorm front rolling
// across RED MESA, a meteor shower anywhere, a lightning storm over VERDANT and MONSOON, an eruption in CINDER, an
// aurora storm over POLAR SHELF. One at a time, on the wall clock (a few minutes of every seven), somewhere 14–26 km off;
// a chip says what and how far (src/main.ts eventsStep). From the user's fun slate (2026-12-14).
//
// Seen from kilometres off, so drawn as meshes of their own — the particle pools fade with distance (smoke into the
// fog, glow into the haze), and a first cut built from them showed nothing past ~3 km. Each takes the world's haze only
// in part (FOG_K), so it sits in the air without vanishing into it. Particles are kept for up close.
import * as THREE from 'three'
import { type Fx, resetE } from './particles'
import type { BigWrecks } from './bigwreck'
import { EV_U, NIGHT_SKY, SKY_GLSL, WORLD_FADE, type Biome } from './terrain'
import { Puffs } from './puffs'
import { NOISE_TEX } from './shaders'

export type EventKind = 'sandstorm' | 'meteors' | 'lightning' | 'eruption' | 'aurora'
const KINDS: Record<Biome, EventKind[]> = {
  desert: ['sandstorm', 'meteors'], ice: ['aurora', 'meteors'], lava: ['eruption', 'meteors'], forest: ['lightning', 'meteors'],
  jungle: ['lightning', 'lightning', 'meteors'], city: ['meteors'], space: [],
}
export const EVENT_WORD: Record<EventKind, string> = { sandstorm: 'SANDSTORM', meteors: 'METEOR SHOWER', lightning: 'LIGHTNING STORM', eruption: 'ERUPTION', aurora: 'AURORA STORM' }
const PERIOD = 420, LEN = 170
/** How much of the world's haze an event takes (0–1). */
const FOG_K = '0.45'

export interface EventCtx {
  dt: number
  cam: THREE.Vector3
  /** You (what they can hit). */
  me: THREE.Vector3
  /** Where an event is placed from (you; in a party, a grid point all share). */
  anchor: THREE.Vector2
  ground: (x: number, z: number) => number
  /** Where the camera looks (horizontal). */
  fwd: THREE.Vector3
  /** A strike or a bomb near you: how hard (0–1). */
  hurt: (k: number) => void
  /** Heard from where it is (x, z: the stereo pan from it). */
  thunder: (dist: number, big: boolean, x: number, z: number) => void
  boom: (dist: number, size: number, x: number, z: number) => void
  /** The event's sound round you: roar and hiss (0–1). */
  amb: (rum: number, hiss: number) => void
  /** A jolt felt (camera shake, the pad's rumble), 0–1. */
  jolt: (k: number) => void
  /** Something rushing past (level 0–1, pan −1…1). */
  whoosh: (level: number, pan: number) => void
  /** A strike or a landing at (x, z): the pilots near it react. */
  impact: (x: number, z: number) => void
  /** A little hull damage (hp) — the vent's heat. */
  scorch?: (hp: number) => void
  /** In a party: something of this machine's own (a strike for you, a meteor coming down near you) told to the others. */
  share?: (kind: 'strike' | 'meteor', data: number[]) => void
}

const hashI = (n: number) => { let x = Math.imul(n ^ 0x9e3779b9, 0x85ebca6b); x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); return ((x ^ (x >>> 16)) >>> 0) / 4294967296 }

// (Perf, 2026-12-15: the noise from the baked fbm texture, one lookup, not a 4-octave hash fbm per pixel; and the world's
//  fog worked out at the vertices — applyFog is affine in the colour (col·A + B) — not per pixel of these big
//  see-through sheets.)
const TN = /* glsl */ `uniform sampler2D tNoise; float tN(vec2 p){ return texture2D(tNoise, p * 0.125).r; }`
/** Vertex: the fog's A and B at world point w (varyings vFA, vFB). Needs SKY_GLSL. */
const FOG_VS = /* glsl */ `varying vec3 vFA; varying vec3 vFB; void evFogAt(vec3 w){ vFB = applyFog(vec3(0.0), w); vFA = applyFog(vec3(1.0), w) - vFB; }`
/** Fragment header: the noise, the fog (from the vertices, in part), the haze for added light. Needs varying vW. */
const FRAG_HEAD = /* glsl */ `${TN}
varying vec3 vW; varying vec3 vFA; varying vec3 vFB;
vec3 evFog(vec3 c) { return mix(c, vFA * c + vFB, ${FOG_K}); }
float evHaze() { float d = length(vW - cameraPosition) * 0.00002; return exp(-d * d); }`
/** A plane turned about the vertical to face the camera, standing on uBase, uSize wide × tall (geometry x −0.5…0.5, y 0…1). */
const BILLBOARD_VS = /* glsl */ `${SKY_GLSL}
${FOG_VS}
uniform vec3 uBase; uniform vec2 uSize; varying vec2 vUv; varying vec3 vW;
void main(){ vUv = uv; vec2 d = cameraPosition.xz - uBase.xz; d = length(d) > 1.0 ? normalize(d) : vec2(0.0, 1.0);
  vec3 w = uBase + vec3(d.y, 0.0, -d.x) * position.x * uSize.x + vec3(0.0, position.y * uSize.y, 0.0); vW = w; evFogAt(w);
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`

type V3 = THREE.Vector3
/** Ribbons: strips of points, each laid square to the camera and to its own way, a width and a colour (rgba) per
 *  point — rebuilt each frame (a few hundred points). Soft across their width. */
class Ribbons {
  readonly mesh: THREE.Mesh
  private P: Float32Array; private C: Float32Array; private I: Uint32Array
  private pa: THREE.BufferAttribute; private ca: THREE.BufferAttribute; private ia: THREE.BufferAttribute
  private v = 0; private i = 0
  private t = new THREE.Vector3(); private s = new THREE.Vector3(); private w = new THREE.Vector3()
  private a = new THREE.Vector3(); private b = new THREE.Vector3(); private q = new THREE.Vector3()
  private col: [number, number, number, number] = [0, 0, 0, 0]
  constructor(private max: number, additive: boolean) {
    const g = new THREE.BufferGeometry()
    this.P = new Float32Array(max * 2 * 3); this.C = new Float32Array(max * 2 * 4); this.I = new Uint32Array(max * 6)
    const S = new Float32Array(max * 2); for (let k = 0; k < max * 2; k++) S[k] = k & 1 ? 1 : -1
    this.pa = new THREE.BufferAttribute(this.P, 3).setUsage(THREE.DynamicDrawUsage)
    this.ca = new THREE.BufferAttribute(this.C, 4).setUsage(THREE.DynamicDrawUsage)
    this.ia = new THREE.BufferAttribute(this.I, 1).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', this.pa); g.setAttribute('aCol', this.ca); g.setAttribute('aSide', new THREE.BufferAttribute(S, 1)); g.setIndex(this.ia)
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { ...WORLD_FADE, tNoise: { value: NOISE_TEX } },
      vertexShader: additive ? 'attribute vec4 aCol; attribute float aSide; varying vec4 vCol; varying float vS; varying vec3 vW; varying vec3 vFA; varying vec3 vFB; void main(){ vCol = aCol; vS = aSide; vW = position; vFA = vec3(1.0); vFB = vec3(0.0); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }'
        : `${SKY_GLSL}\n${FOG_VS}\nattribute vec4 aCol; attribute float aSide; varying vec4 vCol; varying float vS; varying vec3 vW; void main(){ vCol = aCol; vS = aSide; vW = position; evFogAt(position); gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `${FRAG_HEAD}
        varying vec4 vCol; varying float vS;
        void main(){ float e = 1.0 - vS * vS; ${additive ? 'float a = vCol.a * e * evHaze(); gl_FragColor = vec4(vCol.rgb * a, a);' : 'gl_FragColor = vec4(evFog(vCol.rgb), vCol.a * e);'} }` })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  begin(): void { this.v = 0; this.i = 0 }
  /** A strip of n points read from a flat xyz array; half-width and colour per point (col writes into the array given). */
  strip(n: number, cam: V3, A: Float32Array, wid: (k: number, d: number) => number, col: (k: number, out: [number, number, number, number]) => void): void {
    if (n < 2 || this.v + n > this.max) return
    const base = this.v, P = this.P, C = this.C, a = this.a, b = this.b, q = this.q, c = this.col
    for (let k = 0; k < n; k++) {
      const k0 = Math.max(0, k - 1) * 3, k1 = Math.min(n - 1, k + 1) * 3
      q.set(A[k * 3], A[k * 3 + 1], A[k * 3 + 2]); a.set(A[k0], A[k0 + 1], A[k0 + 2]); b.set(A[k1], A[k1 + 1], A[k1 + 2])
      this.t.subVectors(b, a); this.w.subVectors(cam, q)
      const d = this.w.length()
      this.s.crossVectors(this.t, this.w); const sl = this.s.length()
      if (sl < 1e-6) this.s.set(1, 0, 0); else this.s.multiplyScalar(1 / sl)
      const h = wid(k, d), o = (base + k) * 6
      P[o] = q.x - this.s.x * h; P[o + 1] = q.y - this.s.y * h; P[o + 2] = q.z - this.s.z * h
      P[o + 3] = q.x + this.s.x * h; P[o + 4] = q.y + this.s.y * h; P[o + 5] = q.z + this.s.z * h
      col(k, c); const oc = (base + k) * 8
      C[oc] = C[oc + 4] = c[0]; C[oc + 1] = C[oc + 5] = c[1]; C[oc + 2] = C[oc + 6] = c[2]; C[oc + 3] = C[oc + 7] = c[3]
      if (k < n - 1) { const v0 = (base + k) * 2, I = this.I, ii = this.i; I[ii] = v0; I[ii + 1] = v0 + 1; I[ii + 2] = v0 + 2; I[ii + 3] = v0 + 1; I[ii + 4] = v0 + 3; I[ii + 5] = v0 + 2; this.i += 6 }
    }
    this.v += n
  }
  end(): void {
    this.mesh.visible = this.i > 0
    if (!this.i) return
    this.pa.clearUpdateRanges(); this.pa.addUpdateRange(0, this.v * 6); this.pa.needsUpdate = true
    this.ca.clearUpdateRanges(); this.ca.addUpdateRange(0, this.v * 8); this.ca.needsUpdate = true
    this.ia.clearUpdateRanges(); this.ia.addUpdateRange(0, this.i); this.ia.needsUpdate = true
    this.mesh.geometry.setDrawRange(0, this.i)
  }
}

/** Glows: camera-facing soft discs (additive), a centre, a size, a colour each — rebuilt each frame. */
class Glows {
  readonly mesh: THREE.Mesh
  private A: Float32Array; private aa: THREE.InstancedBufferAttribute; private n = 0
  private B: Float32Array; private ba: THREE.InstancedBufferAttribute
  constructor(private max: number) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.A = new Float32Array(max * 4); this.B = new Float32Array(max * 4)
    this.aa = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.ba = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aC', this.aa); g.setAttribute('aK', this.ba)
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...WORLD_FADE, tNoise: { value: NOISE_TEX } },
      vertexShader: 'attribute vec4 aC; attribute vec4 aK; varying vec2 vP; varying vec4 vK; varying vec3 vW; varying vec3 vFA; varying vec3 vFB; void main(){ vP = position.xy; vK = aK; vW = aC.xyz; vFA = vec3(1.0); vFB = vec3(0.0); vec4 mv = viewMatrix * vec4(aC.xyz, 1.0); mv.xy += position.xy * aC.w; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `${FRAG_HEAD}
        varying vec2 vP; varying vec4 vK;
        void main(){ float r = dot(vP, vP); if (r > 1.0) discard; float a = (vK.a < 0.0 ? exp(-r * 3.5) : exp(-r * 5.0) + 0.6 * exp(-r * 40.0)) * (1.0 - smoothstep(0.7, 1.0, r)) * abs(vK.a) * evHaze(); gl_FragColor = vec4(vK.rgb * a, a); }` })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  begin(): void { this.n = 0 }
  add(x: number, y: number, z: number, size: number, r: number, g: number, b: number, a = 1): void {
    if (this.n >= this.max) return
    const o = this.n++ * 4
    this.A[o] = x; this.A[o + 1] = y; this.A[o + 2] = z; this.A[o + 3] = size
    this.B[o] = r; this.B[o + 1] = g; this.B[o + 2] = b; this.B[o + 3] = a
  }
  end(): void {
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry
    g.instanceCount = this.n; this.mesh.visible = this.n > 0
    if (this.n) {
      this.aa.clearUpdateRanges(); this.aa.addUpdateRange(0, this.n * 4); this.aa.needsUpdate = true
      this.ba.clearUpdateRanges(); this.ba.addUpdateRange(0, this.n * 4); this.ba.needsUpdate = true
    }
  }
}

interface Meteor { gyL?: number; pts: Float32Array; n: number; ages: Float32Array; head: V3; v: V3; hit: boolean; dead: number; burn: number; sample: number; big: boolean; frag: boolean; col: [number, number, number]; seed: number; heard?: boolean; age?: number }
/** A meteor's impact, playing out: where (ground), its age (s), big or not, a seed for its shape. */
interface Blast { x: number; y: number; z: number; t: number; big: boolean; seed: number; deb: Float32Array; kicked?: boolean; dAcc: number }
interface Bolt { pts: Float32Array; fork: Float32Array; fork2: Float32Array; t: number; dust?: boolean }
/** A bolt's 19-point path → 37: a midpoint on each stretch knocked aside — ~130 m straight stretches read as "mostly long
 *  straight segments with few small kinks", a first viewer. */
const BOLT_N = 73
/** 19 → 37 → 73: twice, the second finer. */
function boltSubdiv(p: Float32Array, jit: number): Float32Array { return subdivOnce(subdivOnce(p, 19, jit), 37, jit * 0.45) }
function subdivOnce(p: Float32Array, n: number, jit: number): Float32Array {
  const o = new Float32Array((2 * n - 1) * 3)
  // (Less knocked aside over the last stretches, and each midpoint kept between its ends' heights: the last stretch ran
  //  sideways into the hillside and one ended in an upward hook — the art critic.)
  for (let i = 0; i < n - 1; i++) {
    const jk = jit * (1 - THREE.MathUtils.smoothstep(i / (n - 1), 0.72, 0.95) * 0.55), y0 = p[i * 3 + 1], y1 = p[i * 3 + 4]
    o.set([p[i * 3], y0, p[i * 3 + 2]], i * 6)
    o.set([(p[i * 3] + p[i * 3 + 3]) * 0.5 + (Math.random() - 0.5) * jk, THREE.MathUtils.clamp((y0 + y1) * 0.5 + (Math.random() - 0.5) * jk * 0.3, Math.min(y0, y1), Math.max(y0, y1)), (p[i * 3 + 2] + p[i * 3 + 5]) * 0.5 + (Math.random() - 0.5) * jk], i * 6 + 3)
  }
  o.set([p[(n - 1) * 3], p[(n - 1) * 3 + 1], p[(n - 1) * 3 + 2]], (2 * n - 2) * 3)
  return o
}
/** A branch's 7 points → 13, midpoints knocked aside (a straight thin wire — the art critic). */
function forkSubdiv(p: Float32Array, jit: number): Float32Array { return subdivOnce(subdivOnce(p, 7, jit), 13, jit * 0.8) }
const FORK_N = 25
/** Every 4th point of a path into `out` (73 → 19, 25 → 7): wide glows follow this — on the full jagged path a glow far
 *  wider than its ~33 m segments folded over itself at every zig-zag, "barbed wire" and "a broken glyph" (the art critic). */
function decim(p: Float32Array, n: number, out: Float32Array): number {
  let m = 0
  for (let k = 0; k < n; k += 4) { out[m * 3] = p[k * 3]; out[m * 3 + 1] = p[k * 3 + 1]; out[m * 3 + 2] = p[k * 3 + 2]; m++ }
  if ((n - 1) % 4) { out[m * 3] = p[(n - 1) * 3]; out[m * 3 + 1] = p[(n - 1) * 3 + 1]; out[m * 3 + 2] = p[(n - 1) * 3 + 2]; m++ }
  return m
}
const GDEC = new Float32Array(20 * 3)
interface LavaBomb { p: V3; v: V3; acc: number; pts: Float32Array; n: number; sample: number; clot?: boolean }
const TRAIL = 40
/** The n-th scheduled thing of an event (stream 1 strikes, 2 lava bombs): draw k, in [0, 1) — a hash of the event's clock
 *  slot, so every machine of a party has the same strikes and bombs at the same moments in the same places. */
const sched = (idx: number, stream: number, n: number, k: number): number => hashI(((idx + 64) * 7919 + stream * 104729 + n * 31 + k) | 0)
/** Gaps (s) between scheduled strikes and bombs. (Strikes: the old rate's 82% — the rest, one for you now and then, is
 *  yours alone; bombs: ~2.2 a second, what the old 40 cap let fly — never skipped now, or machines would differ.) */
const strikeGap = (idx: number, n: number): number => (0.22 + sched(idx, 1, n, 0) * 0.8) / 0.82
const bombGap = (idx: number, n: number): number => 0.25 + sched(idx, 2, n, 0) * 0.4

export class WorldEvents {
  readonly group = new THREE.Group()
  /** The event on: what, where (this machine's frame), how long it's been on, until when. */
  kind: EventKind | null = null
  x = 0; z = 0; age = 0; dur = 0
  /** Marked (the beam at it). */
  marked = false
  /** Tests: forced on (its own clock), or −1. */
  forced = -1
  private index = -1
  private kinds: EventKind[]
  private ribbons = new Ribbons(2600, false)
  private bright = new Ribbons(4000, true)
  /** The bolts inside an eruption's ash or a sandstorm's dust: drawn after the puffs (drawn before, the ash's puffs covered
   *  them in pieces — "a dotted blue-violet scratch", the art critic). */
  private boltR = new Ribbons(1800, true)
  private glows = new Glows(140)
  // The plume, the storm cloud and the dust wall: puffs in 3D (src/puffs.ts); the storm's rain shafts; the aurora's curtains.
  // (640: the sandstorm's continuous skirt puts it at ~530 — past the cap, the last added drop silently, frame by frame.)
  private puffs = new Puffs(640)
  private ash: { x: number; y: number; z: number; vx: number; vy: number; vz: number; s0: number; age: number; life: number; seed: number }[] = []
  private cloudP: { ox: number; oy: number; oz: number; s: number; sh: number; a: number; seed: number; ph: number; rag?: boolean }[] = []
  private wallP: { along: number; across: number; h: number; s: number; sh: number; a: number; seed: number; ph: number; gy: number }[] = []
  private wallDir = new THREE.Vector2(1, 0)
  private dust: THREE.Color
  private shafts: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; ox: number; oz: number }[] = []
  private aurora: THREE.Mesh[] = []; private auroraMat: THREE.ShaderMaterial
  private puffT = 0; private tick = 0
  /** Round the camera inside a sandstorm's dust or under a storm: a veil muting the sky and the sun (the sky stayed clear
   *  blue — the wall "shrank to a lone blob" as you flew in, the storm was "a small cloud in a clear sky"). Drawn before
   *  the events' own puffs, 2.4 km out: only the sky and the far land go behind it. */
  private veil: THREE.Mesh; private veilMat: THREE.ShaderMaterial
  private bolts: Bolt[] = []
  private meteors: Meteor[] = []
  private bombs: LavaBomb[] = []
  private spawnT = 0; private ashAcc = 0; private dustAcc = 0; private cloudBase = 0; private ashSpawn = 0; private ashWarm = true; private ashFall = 0; private clotT = 0; private inside = 0; private buffT = 0
  private after: { x: number; y: number; z: number; s: number; t: number }[] = []; private ashLean = new THREE.Vector2(1, 0)

  /** LOW: ~60% of the puffs (measured on SwiftShader: crossing the dust wall cost +17% with all of them). */
  lite = false
  constructor(biome: Biome, private fx: Fx, private bw: BigWrecks, dust: [number, number, number]) {
    this.kinds = KINDS[biome] ?? []
    this.group.add(this.ribbons.mesh, this.bright.mesh, this.glows.mesh)
    this.dust = new THREE.Color(dust[0], dust[1], dust[2])
    this.group.add(this.puffs.mesh)
    this.boltR.mesh.renderOrder = 2; this.group.add(this.boltR.mesh)
    this.veilMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide,
      uniforms: { uC: { value: new THREE.Color() }, uA: { value: 0 }, uT: { value: 0 }, uIn: { value: new THREE.Vector3() }, uSky: { value: 0 }, uNz: { value: 0.3 }, tNoise: { value: NOISE_TEX } },
      vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform vec3 uC, uIn; uniform float uA, uT, uSky, uNz; varying vec3 vD; ${TN}
        void main(){ float h = vD.y, n = tN(vec2(atan(vD.z, vD.x) * 3.0 + uT * 0.08, h * 4.0 - uT * 0.05));
          // Denser low down, a little thinner straight up; drifting sheets. (At full strength it closes the sky: at 0.47 up
          //  and 0.8 at the horizon, the brown-out showed a lavender sky and the far mountains through it.)
          float a = min(1.0, uA * (0.86 + 0.14 * n) * mix(1.0, 0.86, smoothstep(0.1, 0.9, h)));
          // Toward its heart it stays closed wherever you are in it (uIn: the direction, xz, and how much): near the
          // edge, looking in, a strip of blue sky showed under the deck — the user. Looking out it opens up.
          vec2 hz = vD.xz / max(length(vD.xz), 1e-3);
          a = max(a, min(1.0, uIn.z * smoothstep(-0.35, 0.6, dot(hz, uIn.xy)) * (1.0 - smoothstep(0.35, 0.95, h))));
          // (Its own shade at the horizon — 0.83 of it before, so the fogged ground nearer than it ended in a crisp edge
          //  against it: "the dune crest stays a crisp edge" — the art critic. uNz: how strongly it drifts in sheets.)
          vec3 col = uC * (1.0 - 0.5 * uNz + uNz * n) * (0.96 + 0.1 * smoothstep(0.0, 0.8, h));
          // Night under an aurora (uSky): the sky navy to near-black overhead, a twilight band low down, and stars — an
          // aurora in a bright day sky read as a decal on it (the art critic and a first-time viewer, 2026-12-16).
          if (uSky > 0.001) {
            // (Closed down to the horizon — the twilight a colour, not the day sky left showing: a bright lavender band and
            //  sunlit far peaks under the night read as "a dark filter over everything but the horizon".)
            float sk = uSky * smoothstep(-0.12, -0.01, h);
            // (Its horizon the night fog's own shade, brightening a little just above it and darkening up: a lighter strip
            //  at the horizon read as "a dead-straight seam" — the art critic.)
            vec3 night = mix(mix(vec3(0.022, 0.033, 0.058), vec3(0.04, 0.051, 0.085), smoothstep(-0.02, 0.16, h)), vec3(0.004, 0.008, 0.02), smoothstep(0.1, 0.55, h));
            vec3 q = vD * 110.0, ce = floor(q), f = fract(q) - 0.5;
            float hs = fract(sin(dot(ce, vec3(127.1, 311.7, 74.7))) * 43758.5453);
            // (Only once it's dark: at dusk from outside stars showed in a day sky — a first viewer.)
            float st = step(0.988, hs) * smoothstep(0.24, 0.04, length(f)) * (0.55 + 0.45 * sin(uT * 2.3 + hs * 90.0)) * (0.4 + 50.0 * (hs - 0.988)) * smoothstep(0.4, 0.85, uSky);
            night += vec3(0.8, 0.85, 1.0) * st * smoothstep(0.04, 0.25, h);
            col = mix(col, night, sk / max(max(a, sk), 1e-4));
            a = max(a, sk);
          }
          gl_FragColor = vec4(col, a); }` })
    // A storm's cloud base: one unbroken dark ceiling under its puffs (between them you saw blue sky and fair-weather
    // clouds overhead — "a hole in the ceiling", the art critic), mottled, fading out at its rim; seen from below only.
    {
      const g = new THREE.CircleGeometry(1, 64); g.rotateX(Math.PI / 2)
      this.deckMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: { uA: { value: 0 }, uT: { value: 0 }, tNoise: { value: NOISE_TEX } },
        vertexShader: 'varying vec2 vP; varying vec3 vW; void main(){ vP = position.xz; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
        fragmentShader: `uniform float uA, uT; varying vec2 vP; varying vec3 vW; ${TN}
          void main(){ float r = length(vP), n = tN(vW.xz * 0.00035 + uT * 0.004) * 0.6 + tN(vW.xz * 0.0011 - uT * 0.007) * 0.4;
            float a = uA * (1.0 - smoothstep(0.72 + 0.14 * n, 1.0, r));
            gl_FragColor = vec4(vec3(0.11, 0.12, 0.14) * (0.75 + 0.5 * n), a); }` })
      this.deck = new THREE.Mesh(g, this.deckMat); this.deck.visible = false; this.deck.frustumCulled = false; this.group.add(this.deck)
    }
    this.veil = new THREE.Mesh(new THREE.SphereGeometry(2400, 32, 16), this.veilMat)
    this.veil.visible = false; this.veil.frustumCulled = false; this.veil.renderOrder = -10; this.group.add(this.veil)
    // Rain: narrow shafts of grey streaks under the storm cloud, each turned to face you — several at different depths.
    const bb = new THREE.PlaneGeometry(1, 1, 1, 1); bb.translate(0, 0.5, 0)
    const rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { ...WORLD_FADE, uT: { value: 0 }, uA: { value: 0 }, uBase: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(1000, 2600) }, tNoise: { value: NOISE_TEX } },
      vertexShader: BILLBOARD_VS,
      fragmentShader: `${FRAG_HEAD}
        uniform float uT, uA; varying vec2 vUv;
        void main(){ float y = vUv.y, x = vUv.x + (y - 0.5) * 0.18;
          // (Soft broken veils, slanting, with mist where they meet the ground — fine stripes read as a barcode.)
          float n = tN(vec2(x * 5.0 + uT * 0.03, y * 1.5 - uT * 0.1)), streak = tN(vec2(x * 36.0, y * 2.5 + uT * 1.6) + 17.0);
          float edge = smoothstep(0.0, 0.35 + 0.2 * n, x) * smoothstep(1.0, 0.65 - 0.2 * n, x);
          float a = (0.55 + 0.45 * streak) * (0.45 + 0.55 * n) * edge * smoothstep(1.0, 0.82, y) * uA * 0.4;
          a += smoothstep(0.18, 0.0, y) * (0.6 + 0.4 * n) * smoothstep(-0.1, 0.4, x) * smoothstep(1.1, 0.6, x) * uA * 0.3;
          a *= smoothstep(300.0, 1800.0, length(cameraPosition.xz - vW.xz));
          gl_FragColor = vec4(evFog(vec3(0.24, 0.26, 0.3) * (0.85 + 0.3 * n)), a); }` })
    for (let i = 0; i < 8; i++) {
      const mat = rainMat.clone(); mat.uniforms = { ...WORLD_FADE, uT: rainMat.uniforms.uT, uA: rainMat.uniforms.uA, uBase: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2(1300 + Math.random() * 1400, 2600) }, tNoise: { value: NOISE_TEX } }
      const mesh = new THREE.Mesh(bb, mat); mesh.visible = false; mesh.frustumCulled = false; this.group.add(mesh)
      this.shafts.push({ mesh, mat, ox: 0, oz: 0 })
    }
    // The aurora: three curtains, 100 km long, 14 km tall, far up — green to magenta, rippling.
    this.auroraMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      uniforms: { uT: { value: 0 }, uA: { value: 0 }, tNoise: { value: NOISE_TEX } },
      vertexShader: `uniform float uT; varying vec2 vUv; void main(){ vUv = uv; vec3 p = position; p.z += sin(p.x * 0.00012 + uT * 0.15) * 4000.0 + sin(p.x * 0.00041 - uT * 0.3) * 1200.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
      fragmentShader: `uniform float uT, uA; varying vec2 vUv; ${TN}
        // A bright crisp lower hem fading up into rays, green to a magenta top (brightest at the top, dripping down, it ran
        // the wrong way — the critic).
        // (Two octaves, the spacing warped and drifting: one regular octave read as a barcode — the art critic.)
        void main(){ float wx = vUv.x + 0.012 * tN(vec2(vUv.x * 9.0 + uT * 0.03, 3.0)), rays = tN(vec2(wx * 160.0 + uT * 0.4, uT * 0.05)) * 0.6 + tN(vec2(wx * 61.0 - uT * 0.25, 7.0 + uT * 0.03)) * 0.4, band = smoothstep(0.0, 0.04, vUv.y) * (0.35 + 0.65 * (1.0 - smoothstep(0.02, 0.6, vUv.y))) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
          vec3 col = mix(vec3(0.2, 1.15, 0.5), vec3(0.95, 0.3, 0.85), smoothstep(0.3, 0.85, vUv.y));
          float a = band * (0.35 + 0.9 * rays) * smoothstep(0.0, 0.2, vUv.x) * smoothstep(1.0, 0.8, vUv.x) * uA; gl_FragColor = vec4(col * a * 1.4, a); }` })
    for (let i = 0; i < 5; i++) {
      // (32 km, over the event: 70 km long they filled the sky the same from 8 km outside as from under them.)
      const g = new THREE.PlaneGeometry(32000, 10000, 64, 1); g.translate(0, 5000, 0)
      const m = new THREE.Mesh(g, this.auroraMat); m.visible = false; m.frustumCulled = false; this.aurora.push(m); this.group.add(m)
    }
  }

  /** Tests: an event of `kind` now, `dist` m off in direction `ang` from you, held for its length. */
  force(kind: EventKind, me: V3, dist: number, ang: number): void {
    this.stop(); if (!this.kinds.includes(kind)) this.kinds = [...this.kinds, kind]
    this.index = -2; this.forced = 0
    this.begin(kind, me.x + Math.sin(ang) * dist, me.z + Math.cos(ang) * dist, ang + Math.PI)
  }
  /** Each frame in FREE ROAM. `t`: the wall clock (s). */
  private ctxAmb: ((r: number, h: number) => void) | null = null
  update(t: number, c: EventCtx): void {
    this.ctxAmb = c.amb
    EV_U.uEvGlow.value.w = 0
    this.scorchStep(Math.min(0.1, Math.max(0, t - this.lastT))); this.lastT = t
    if (!this.kinds.length) return
    let i = Math.floor(t / PERIOD), into = t - i * PERIOD
    // (Forced: its own clock, from 20 s in — past the fade-in.)
    if (this.forced >= 0) { this.forced += c.dt; i = -2; into = 20 + this.forced; if (into >= LEN) { this.forced = -1; this.stop(); return } }
    const on = into < LEN
    // (Back in FREE ROAM mid-event: picked up again, not lost till the next.)
    if (on && (i !== this.index || !this.kind)) {
      this.index = i
      const a = hashI(i * 13 + 1) * Math.PI * 2, d = 14000 + hashI(i * 17 + 5) * 12000
      this.begin(this.kinds[Math.floor(hashI(i * 7 + 3) * this.kinds.length)], c.anchor.x + Math.sin(a) * d, c.anchor.y + Math.cos(a) * d, a + Math.PI + (hashI(i) - 0.5) * 0.8)
    }
    if (!on && this.kind) this.stop()
    if (!this.kind) return
    this.age = into; this.dur = LEN
    // (A new event, or picked up mid-way — joined late, back from a race: the schedules run on to now without effects.)
    if (this.schedOf !== this.index) {
      this.schedOf = this.index; this.sN = 0; this.nextS = strikeGap(this.index, 0); this.bN = 0; this.nextB = bombGap(this.index, 0); this.mineT = 3
      while (this.nextS < into) this.nextS += strikeGap(this.index, ++this.sN)
      while (this.nextB < into) this.nextB += bombGap(this.index, ++this.bN)
    }
    const fade = Math.min(1, into / 12) * Math.min(1, (LEN - into) / 12), dt = c.dt
    { const P = this.push; P.ax = 0; P.az = 0; P.turb = 0; P.drag = 0; P.wx = 0; P.wz = 0; this.light.sun = 1; this.light.k = 0; this.light.env = 1; this.light.flash = 0 }
    this.ribbons.begin(); this.bright.begin(); this.boltR.begin(); this.glows.begin(); this.puffs.begin()
    this.puffT += dt; this.tick++; this.puffs.u.uT.value = this.puffT
    const fl = this.puffs.u.uPuffFlash.value; fl.w = Math.max(0, fl.w - dt * 4)
    if (this.kind === 'meteors' || this.kind === 'aurora') c.amb(0, 0)
    if (this.kind === 'sandstorm') this.sandstorm(dt, fade, c)
    else if (this.kind === 'meteors') this.meteorShower(dt, c)
    else if (this.kind === 'lightning') this.lightning(dt, fade, c)
    else if (this.kind === 'eruption') this.eruption(dt, fade, c)
    else this.auroraStorm(dt, fade, c)
    this.ribbons.end(); this.bright.end(); this.boltR.end(); this.glows.end(); this.puffs.end(c.cam)
    this.veilMat.uniforms.uT.value = this.puffT
    this.veil.visible = this.veilMat.uniforms.uA.value > 0.01 || this.veilMat.uniforms.uIn.value.z > 0.01 || this.veilMat.uniforms.uSky.value > 0.01
    if (this.veil.visible) this.veil.position.copy(c.cam)
  }
  /** A party member's strike for them, here too (it can hurt you if you're by them). */
  remoteStrike(x: number, z: number, c: EventCtx): void { if (this.kind === 'lightning') this.strike(x, z, c) }
  /** The instant replay (src/main.ts): while set, nothing of the event's own is set off — no strike, bomb or meteor — and a
   *  sandstorm's front stands where the replay puts it; the recorded ones come back through replaySpawn. */
  replay = false
  /** Each strike (1), lava bomb (2) and meteor (3) as it's set off, for the replay's record. */
  onSpawn: ((k: number, d: number[]) => void) | null = null
  /** A recorded strike, bomb or meteor set off again (the replay). */
  replaySpawn(k: number, d: number[], c: EventCtx): void {
    if (k === 1 && this.kind === 'lightning') this.strike(d[0], d[1], c)
    else if (k === 2 && this.kind === 'eruption') this.bombs.push({ p: new THREE.Vector3(d[0], d[1], d[2]), v: new THREE.Vector3(d[3], d[4], d[5]), acc: 0, pts: new Float32Array(10 * 3), n: 0, sample: 0 })
    else if (k === 3 && this.kind === 'meteors' && d.length >= 12) {
      const cols: [number, number, number][] = NIGHT_SKY ? [[2.6, 4.6, 2.2], [4.6, 2.8, 1.2], [3.6, 3.8, 4.8]] : [[5.4, 3.2, 1.5]]
      this.meteors.push({ pts: new Float32Array(TRAIL * 3), ages: new Float32Array(TRAIL), n: 0, head: new THREE.Vector3(d[0], d[1], d[2]), v: new THREE.Vector3(d[3], d[4], d[5]), hit: d[10] > 0.5, dead: -1, burn: d[6], sample: 0, big: d[7] > 0.5, frag: d[11] > 0.5, col: cols[Math.min(cols.length - 1, d[8] | 0)], seed: d[9] })
    }
  }
  /** The replay from its start: what's in the air or going off now cleared (its own come again from the record). */
  clearTransient(): void { this.meteors.length = 0; this.blasts.length = 0; this.bolts.length = 0; this.bombs.length = 0 }
  /** Tests: a meteor that will land at (x, z), from ~7 km up along the shower's radiant. */
  testMeteor(x: number, z: number, big: boolean, c: EventCtx): void {
    if (this.kind !== 'meteors') return
    const v = this.radiant.clone().multiplyScalar(2800), gy = c.ground(x, z), y0 = gy + 7000, T = (y0 - gy) / -v.y
    this.remoteMeteor([x - v.x * T, y0, z - v.z * T, v.x, v.y, v.z, gy + 1500, big ? 1 : 0, 0, Math.random() * 6.28], c)
  }
  /** A party member's landing meteor, falling here too. */
  remoteMeteor(d: number[], c: EventCtx): void {
    if (this.kind !== 'meteors' || d.length < 10 || this.meteors.length > 60) return
    const night = NIGHT_SKY, cols: [number, number, number][] = night ? [[2.6, 4.6, 2.2], [4.6, 2.8, 1.2], [3.6, 3.8, 4.8]] : [[5.4, 3.2, 1.5]]
    this.meteors.push({ pts: new Float32Array(TRAIL * 3), ages: new Float32Array(TRAIL), n: 0, head: new THREE.Vector3(d[0], d[1], d[2]), v: new THREE.Vector3(d[3], d[4], d[5]), hit: true, dead: -1, burn: d[6], sample: 0, big: d[7] > 0.5, frag: false, col: cols[Math.min(cols.length - 1, d[8] | 0)], seed: d[9] })
    void c
  }
  /** The running event's slot on the wall clock (the same on every machine of a party — its identity there). */
  get clockIndex(): number { return this.index }
  /** How deep in the sandstorm's dust you are (0 outside … 1): everything heard through it, muffled. */
  get inDust(): number { return this.kind === 'sandstorm' ? this.veilMat.uniforms.uA.value / 0.9 : 0 }
  /** A strike's flash now (0 between them): the lens rain lit by it. */
  get flash(): number { return this.puffs.u.uPuffFlash.value.w }
  /** Between events: the next one's kind and the seconds till it (the schedule is the clock's — known ahead). */
  next(t: number): { kind: EventKind; inS: number } | null {
    if (!this.kinds.length || this.forced >= 0) return null
    // (Asked every frame between events: one object, reused.)
    const n = Math.floor(t / PERIOD) + 1
    this.nx.kind = this.kinds[Math.floor(hashI(n * 7 + 3) * this.kinds.length)]; this.nx.inS = n * PERIOD - t
    return this.nx
  }
  private readonly nx: { kind: EventKind; inS: number } = { kind: 'sandstorm', inS: 0 }
  /** The schedules: the next strike's and bomb's number and moment (event age, s), and whose event they are for. */
  private sN = 0; private nextS = 0; private bN = 0; private nextB = 0; private schedOf = -1e9
  /** Tests: the last impacts — [kind (1 strike, 2 bomb, 3 meteor), x, z] in this world's coordinates. */
  readonly impLog: number[][] = []
  private logImp(k: number, x: number, z: number): void { this.impLog.push([k, x, z]); if (this.impLog.length > 60) this.impLog.shift() }
  /** What it does to your craft this frame (FREE ROAM, main.ts applies it): a steady push (m/s², world x/z), turbulence
   *  (0–1, the buffeting a rival's wake gives), drag (/s — a headwind); and a kick (m/s, once) from a blast near you. */
  readonly push = { ax: 0, az: 0, turb: 0, drag: 0, kx: 0, kz: 0, wx: 0, wz: 0 }
  /** Its light on things (main.ts eventLight): the sun's share (1 full), and the ambient's tint (colour, 0–1 amount) —
   *  in the dust or under the deck the craft stayed sunlit, pasted over the fog (the art critic). */
  readonly light = { sun: 1, r: 1, g: 1, b: 1, k: 0, env: 1, flash: 0 }
  /** A blast at (x, z) within reach R of you: its shockwave kicks your craft away from it and shakes the view. */
  private shock(x: number, z: number, R: number, v: number, c: EventCtx): void {
    // (In three dimensions: 4 km up over an impact you felt the whole blow — the code critic; a strike's hurt the same.)
    const dx = c.me.x - x, dz = c.me.z - z, dy = Math.max(0, c.me.y - c.ground(x, z) - 60), d = Math.hypot(dx, dy, dz)
    if (d > R || d < 1) return
    const k = (1 - d / R) * (1 - d / R) * v
    this.push.kx += (dx / d) * k; this.push.kz += (dz / d) * k
    c.jolt(Math.min(0.6, 0.15 + 0.5 * (1 - d / R)))
  }
  /** Strikes for you: this machine's own timer. */
  private mineT = 0
  private wasUnder = false
  /** Scorch marks (the terrain's uScorchP / uScorchY): the last eight impacts' burns, hot at first, fading. */
  private readonly scorch: { x: number; y: number; z: number; r: number; w: number }[] = []
  // (Only within ~12 km of the lens, and when full the farthest goes: a shower landing 25–31 km off filled all eight and
  //  pushed out the one you'd watched land 1.6 km ahead.)
  private scorchAt(x: number, y: number, z: number, r: number, c: EventCtx, w0 = 1.6): void {
    const dc = Math.hypot(x - c.cam.x, z - c.cam.z); if (dc > 12000) return
    if (this.scorch.length >= 8) { let wk = 0, wd = -1; for (let i = 0; i < this.scorch.length; i++) { const q = this.scorch[i], d = Math.hypot(q.x - c.cam.x, q.z - c.cam.z); if (d > wd) { wd = d; wk = i } } if (wd < dc) return; this.scorch.splice(wk, 1) }
    this.scorch.push({ x, y, z, r, w: w0 })
  }
  /** Off free roam: no marks left on the land (their places are free roam's — a race's course could run over them). */
  clearScorch(): void { if (this.scorch.length) { this.scorch.length = 0; EV_U.uScorchN.value = 0 } }
  private scorchStep(dt: number): void {
    // (Hot for ~13 s — past the dust over it; at 6 s it had cooled before anything could be seen through the cloud.)
    for (let i = this.scorch.length - 1; i >= 0; i--) { const q = this.scorch[i]; q.w -= q.w > 1 ? dt / 22 : dt / 110; if (q.w <= 0) this.scorch.splice(i, 1) }
    const n = this.scorch.length; EV_U.uScorchN.value = n
    for (let i = 0; i < n; i++) { const q = this.scorch[i]; EV_U.uScorchP.value[i].set(q.x, q.z, q.r, q.w); EV_U.uScorchY.value[i] = q.y }
  }
  private boltFlash = 0
  private icT = 1
  /** Tests: off to compare the storm's look with nothing culled in its murk. */
  murkCull = true
  private readonly mWind = new THREE.Vector2(9, 5)
  private deck!: THREE.Mesh
  private deckMat!: THREE.ShaderMaterial

  private readonly ssPts = new Float32Array(6)
  private ssK = 0; private ssLt = 1; private ssA = 1
  private readonly ssW = (_q: number, d: number): number => Math.max(0.15, d * 0.0032)
  private readonly ashW = (_q: number, d: number): number => Math.max(0.18, d * 0.005)
  private readonly rainW = (_q: number, d: number): number => Math.max(0.05, d * 0.0022)
  private readonly rainC = (q: number, o: [number, number, number, number]): void => { o[0] = 0.62; o[1] = 0.67; o[2] = 0.76; o[3] = this.ssA * this.ssK * (q === 0 ? 0.9 : 0.25) }
  private readonly ashC = (q: number, o: [number, number, number, number]): void => { o[0] = 0.085 * this.ssLt; o[1] = 0.07 * this.ssLt; o[2] = 0.06 * this.ssLt; o[3] = this.ssA * this.ssK * (q === 0 ? 1 : 0.7) }
  private readonly ssC = (q: number, o: [number, number, number, number]): void => { const u = this.dust; o[0] = u.r * this.ssLt * 1.05; o[1] = u.g * this.ssLt; o[2] = u.b * this.ssLt * 0.9; o[3] = this.ssA * this.ssK * (q === 0 ? 1 : 0) }
  /** Meteor impacts playing out (fireball, column, shockwave, debris). */
  private blasts: Blast[] = []
  private heatT = 0
  /** Counts the events begun (one's identity: the sandstorm's front moves). */
  serial = 0
  private begin(kind: EventKind, x: number, z: number, dirAng: number): void {
    this.stop()
    this.serial++
    this.kind = kind; this.x = x; this.z = z; this.marked = false; this.spawnT = 0
    const R = Math.random
    if (kind === 'sandstorm') {
      this.wallDir.set(Math.sin(dirAng), Math.cos(dirAng))
      // The front: 60 km, bowed, a dark ragged foot, a churning body, billows over the top of all sizes, and low dust
      // racing ahead of it; its ends thin out low. (30 km and straight it was a short block; the critic.)
      this.wallP.length = 0
      const add = (n: number, acr0: number, acr1: number, h0: number, h1: number, s0: number, s1: number, sh: number, a: number) => {
        n = Math.round(n * (this.lite ? 0.6 : 1))
        for (let i = 0; i < n; i++) this.wallP.push({ along: ((i + R()) / n - 0.5) * 60000, across: -(acr0 + R() * (acr1 - acr0)), h: h0 + R() * (h1 - h0), s: s0 * Math.pow(s1 / s0, R()), sh: sh * (0.9 + R() * 0.2), a, seed: R(), ph: R() * 6.283, gy: NaN })
      }
      add(70, -900, -100, 20, 160, 350, 750, 0.95, 0.5)
      // Its skirt: dense dark dust hugging the ground along the front, swallowing what stands in front of it (from far
      // off it was lit domes sitting behind the mesas, its foot hidden — the art critic).
      // (Many and big, overlapping: 90 of 300–1400 m read as a row of dark round domes — the art critic, a first viewer.)
      add(150, -450, 300, -60, 380, 600, 2200, 0.12, 0.97)
      add(84, 0, 450, 60, 500, 500, 2000, 0.55, 0.95)
      add(64, 150, 850, 650, 1700, 1000, 2000, 0.85, 0.9)
      add(48, 350, 1150, 1700, 3200, 600, 3000, 1.15, 0.75)
      // A fill of big faint ones behind and among the columns (close up blue sky showed between them) and a low-contrast
      // layer rolling over the tops (from above they were a row of near-identical domes).
      add(56, 300, 1800, 200, 1700, 1600, 2800, 0.8, 0.45)
      add(34, 400, 1600, 1600, 2500, 2400, 4000, 1.05, 0.32)
      this.puffs.look({ dark: this.dust.clone().multiplyScalar(0.36), lit: this.dust.clone().multiplyScalar(1.3), warm: new THREE.Color(0, 0, 0), fog: 0.3, soft: 0.55, contrast: 0.7, near: 1.6 })
    }
    if (kind === 'lightning') {
      // The storm: a cumulonimbus taller than it is wide — a flat dark base (cut flat: round puffs gave a round bottom),
      // a tower boiling up 10 km with small cauliflower heads on its big ones, a wide anvil blown downwind on top;
      // shaded by height, the base a fifth as bright as the top.
      this.cloudP.length = 0
      const B = 2400
      const add = (n: number, rIn: number, rOut: number, y0: number, y1: number, s0: number, s1: number, a: number, dx = 0, dz = 0) => {
        n = Math.round(n * (this.lite ? 0.6 : 1))
        for (let i = 0; i < n; i++) {
          const u = R(), an = R() * 6.283, rr = rIn + Math.sqrt(R()) * (rOut - rIn) * (1 - 0.25 * u), y = y0 + u * (y1 - y0)
          this.cloudP.push({ ox: Math.cos(an) * rr + dx * u, oy: y, oz: Math.sin(an) * rr + dz * u, s: s0 * Math.pow(s1 / s0, R()), sh: 0.28 + 0.8 * THREE.MathUtils.clamp((y - B) / 9000, 0, 1), a, seed: R(), ph: R() * 6.283 })
        }
      }
      add(110, 0, 6000, B + 250, B + 900, 1500, 2800, 0.92)
      // An overcast deck round it, so under it is under cover (it was a small cloud in a clear sky — the critic).
      add(40, 4500, 9500, B + 300, B + 700, 2600, 4200, 0.6)
      add(70, 0, 2500, B + 800, B + 10500, 1500, 3200, 0.95, 1200, 600)
      // Cauliflower heads: small ones on the tower's outside, more on the sun's side and up top.
      const tower = this.cloudP.slice(-Math.round(70 * (this.lite ? 0.6 : 1)))
      for (let i = 0; i < Math.round(60 * (this.lite ? 0.6 : 1)); i++) {
        const p = tower[Math.floor(R() * tower.length)], an = R() * 6.283, up = 0.2 + R() * 0.8
        this.cloudP.push({ ox: p.ox + Math.cos(an) * p.s * 0.7, oy: p.oy + up * p.s * 0.6, oz: p.oz + Math.sin(an) * p.s * 0.7, s: 450 + R() * 650, sh: Math.min(1.12, p.sh + 0.1), a: 0.95, seed: R(), ph: R() * 6.283 })
      }
      add(50, 1500, 11000, B + 10100, B + 11300, 2000, 3800, 0.85, 5500, 2500)
      // The base given relief: lobes sagging below it and ragged scud under them, darker toward the core (a dead-flat lid
      // read as a disc from below). Not cut by the floor (warm −1 in the draw).
      // (Fewer, larger, in clusters with flat stretches of base between, most ragged: spread evenly they read as "bubble
      //  wrap" — the art critic.)
      const clu: [number, number][] = []; for (let q = 0; q < 7; q++) { const a = R() * 6.283, rr = Math.sqrt(R()) * 4600; clu.push([Math.cos(a) * rr, Math.sin(a) * rr]) }
      for (let i = 0; i < Math.round(44 * (this.lite ? 0.6 : 1)); i++) {
        const cc = clu[i % 7], an0 = R() * 6.283, rc = Math.sqrt(R()) * 1400, an = Math.atan2(cc[1] + Math.sin(an0) * rc, cc[0] + Math.cos(an0) * rc), rr = Math.min(5200, Math.hypot(cc[0] + Math.cos(an0) * rc, cc[1] + Math.sin(an0) * rc)), core = 1 - rr / 5200, dy = -(150 + R() * 900) * (0.4 + 0.6 * core)
        // (Sizes far apart, and half of them ragged beneath — scud: of a size and all round, from far off they read as "a
        //  row of identical round lobes", a first viewer.)
        this.cloudP.push({ ox: Math.cos(an) * rr, oy: B + 200 + dy, oz: Math.sin(an) * rr, s: (400 + Math.pow(R(), 1.3) * 1700) * (0.6 + 0.6 * core), sh: 0.2 + 0.12 * (1 - core), a: 0.82, seed: -1 - R(), ph: R() * 6.283, rag: R() < 0.7 })
      }
      this.puffs.look({ dark: new THREE.Color(0.2, 0.21, 0.25), lit: new THREE.Color(1.05, 1.05, 1.08), warm: new THREE.Color(0, 0, 0), fog: 0.3, soft: 0.22, contrast: 0.1, near: 1.2, flat: 0.35 })
      // (LOW: 5 shafts of the 8.)
      this.shafts.forEach((sh, k) => { const an = R() * 6.283, rr = Math.sqrt(R()) * 3800; sh.ox = Math.cos(an) * rr; sh.oz = Math.sin(an) * rr; sh.mesh.visible = !this.lite || k < 5 })
    }
    if (kind === 'eruption') {
      this.ash.length = 0
      // (Dark ash: lit paler it read as a white tornado.)
      // (Lit a little warm: cool blue-grey from far it took nothing of the lava or the low sun — a first viewer.)
      // (Softer edges: hard-edged they read as "a chain of round balls", the art critic, three rounds.)
      // (Lit darker and warmer: softened, from far it went "cool white-grey, like steam" — a first viewer.)
      // (Darker than the murk it stands in, and shaded as a heap: fogged by distance its lit side came out lavender-grey,
      //  lighter than the ash round it, with ring-edged bubbles — the art critic.)
      // (No share of the day's bright haze (uFog 0) and the ash's full fog: its 12% of the haze lifted it above the murk.)
      // (Clearly darker than the murk, brown-black, half fogged: matched to the murk it vanished into the ash — the art
      //  critic, 'about 25–35% darker'.)
      this.puffs.look({ dark: new THREE.Color(0.01, 0.0075, 0.006), lit: new THREE.Color(0.032, 0.024, 0.019), warm: new THREE.Color(2.8, 0.8, 0.18), fog: 0.0, soft: 0.5, contrast: 0.3, flat: 0.7 })
      this.puffs.u.uEvPF.value = 0.32
      this.ashLean.set(Math.random() - 0.5, Math.random() - 0.5).normalize()
      this.ashWarm = false
    }
    if (kind === 'meteors') {
      const b = R() * 6.283; this.radiant.set(Math.cos(b) * 0.7, -0.7, Math.sin(b) * 0.7).normalize()
      // (Its impacts' fire and smoke: puffs lit from inside, going to brown-grey smoke.)
      // (A deep orange, not the pale yellow it burnt out to at first: a balloon of light, not fire.)
      // (A brighter sunlit side and a harder turn into shadow: the column read flat clay-grey.)
      // (Warm greys, softer edges: uniform light grey on the red desert read as cotton — the art critic.)
      // (Tan dust, not grey: with the heap shading the landed clouds came out "white cumulus on the desert".)
      this.puffs.look({ dark: new THREE.Color(0.07, 0.054, 0.04), lit: new THREE.Color(0.52, 0.44, 0.34), warm: new THREE.Color(2.3, 0.62, 0.12), fog: 0.12, soft: 0.72, contrast: 0.3, flat: 0.85 })
      this.blasts.length = 0
    }
    // (LOW: 3 curtains of the 5 — big additive sheets across the sky.)
    if (kind === 'aurora') this.aurora.forEach((m, k) => { m.visible = !this.lite || k % 2 === 0 })
  }
  stop(): void {
    this.kind = null
    { const P = this.push; P.ax = P.az = P.turb = P.drag = P.kx = P.kz = P.wx = P.wz = 0; this.light.sun = 1; this.light.k = 0; this.light.env = 1; this.light.flash = 0 }
    this.puffs.hide(); this.ash.length = 0; this.cloudP.length = 0; this.wallP.length = 0; this.puffs.u.uEvPF.value = 0
    EV_U.uEvShade.value.w = 0; EV_U.uEvLine.value.w = 0; EV_U.uEvFog.value.w = 0; EV_U.uEvTint.value.w = 0; EV_U.uEvGlow.value.w = 0; this.after.length = 0
    this.veilMat.uniforms.uA.value = 0; this.veilMat.uniforms.uIn.value.z = 0; this.veilMat.uniforms.uSky.value = 0; this.veilMat.uniforms.uNz.value = 0.3; this.veil.visible = false; this.deck.visible = false
    this.ctxAmb?.(0, 0)
    for (const sh of this.shafts) sh.mesh.visible = false
    for (const m of this.aurora) m.visible = false
    this.ribbons.mesh.visible = false; this.bright.mesh.visible = false; this.glows.mesh.visible = false
    this.meteors.length = 0; this.bombs.length = 0; this.bolts.length = 0
  }

  /** A bolt inside a sandstorm's wall or an eruption's ash: from up in it down to the ground under it. */
  private innerT = 0
  private innerBolt(x: number, z: number, top: number, c: EventCtx, dust = false): void {
    if (this.bolts.length >= 4) this.bolts.shift()
    // (At least ~700 m off across the ground: from under one nearer, seen end-on, its quads stacked into a boxy glyph.)
    { const dx = x - c.cam.x, dz = z - c.cam.z, dl = Math.hypot(dx, dz) || 1; if (dl < 700) { x = c.cam.x + (dx / dl) * 700; z = c.cam.z + (dz / dl) * 700 } }
    const gy = c.ground(x, z), pts = new Float32Array(19 * 3), fork = new Float32Array(7 * 3), fork2 = new Float32Array(7 * 3)
    // (The storm bolt's path — small kinks and three big jogs — and two jogging branches: two straight even segments read
    //  as "a laser beam", the art critic.)
    let px = x, pz = z
    const j1 = 3 + Math.floor(Math.random() * 3), j2 = 8 + Math.floor(Math.random() * 3), j3 = 12 + Math.floor(Math.random() * 3)
    for (let k = 0; k <= 18; k++) { const u = k / 18; if (k > 0) { const big = k === j1 || k === j2 || k === j3 ? 2.2 : 1; px += (Math.random() - 0.5) * 220 * big; pz += (Math.random() - 0.5) * 220 * big } pts.set([px, top + (gy - top) * u, pz], k * 3) }
    const br = (out: Float32Array, at: number, len: number): void => { const fa = Math.random() * 6.283; let fx = pts[at * 3], fy = pts[at * 3 + 1], fz = pts[at * 3 + 2]; for (let k = 0; k < 7; k++) { out.set([fx, fy, fz], k * 3); const kk = k % 2 ? 1 : -1, jg = (40 + Math.random() * 90) * len; fx += Math.cos(fa) * 70 * len + kk * jg * Math.sin(fa); fz += Math.sin(fa) * 70 * len - kk * jg * Math.cos(fa); fy -= (90 + Math.random() * 80) * len } }
    br(fork, 4 + Math.floor(Math.random() * 4), 1); br(fork2, 9 + Math.floor(Math.random() * 4), 0.7)
    const pts37 = boltSubdiv(pts, 190)
    this.bolts.push({ pts: pts37, fork: forkSubdiv(fork, 110), fork2: forkSubdiv(fork2, 90), t: 0.55, dust })
    // (Half a storm strike's in the ash: at 1.2 it lit the whole plume lavender for a frame — read as the picture
    //  flickering. In the dust stronger, lighting the wall round it: "lights none of the dust", a first viewer.)
    // (A patch ~650 m round it in the dust — reaching 3.5 km it turned the whole wall pale cream, "fair-weather cumulus",
    //  the art critic.)
    // (In the ash a local flash ~1.2 km round it, stronger than the old plume-wide one that read as flicker.)
    // (In the ash gentler again: at 1.0 it lit the plume pale lavender with ring arcs from 8 km — the art critic.)
    // (In the ash broad and dim: at 700 m it lit one puff into "a lavender glowing orb", the art critic.)
    this.puffs.u.uPuffFlash.value.set(x, (top + gy) * 0.5, z, dust ? 1.5 : 0.2); this.puffs.u.uPuffFlashR.value = dust ? 1000 : 1600
    const d = Math.hypot(x - c.cam.x, z - c.cam.z); c.thunder(d, d < 1500, x, z)
  }
  private bolts2(dt: number, c: EventCtx): void {
    for (let k = this.bolts.length - 1; k >= 0; k--) {
      const b = this.bolts[k]
      b.t -= dt
      if (b.t <= 0) { this.bolts.splice(k, 1); continue }
      const ph = (0.55 - b.t) / 0.55, pulse = ph < 0.25 ? 1 : ph < 0.4 ? 0.15 : ph < 0.55 ? 1 : ph < 0.7 ? 0.2 : 0.8 * (1 - (ph - 0.7) / 0.3)
      const fl = Math.max(0, pulse) * (0.75 + 0.25 * Math.random())
      // (A white-violet core with a wide glow: thin and purple it read as "a stray scratch", the art critic.)
      // (In the dust: drawn before its puffs, so the wall hides it where it's inside, faded by distance through the dust and
      //  in at its top — crisp and unfogged at 7 km, cut flat at the top, it "hung in front of the dust wall", the art
      //  critic. In the ash: after the puffs, as before.)
      // (In the ash veiled by distance too: crisp and full-contrast at 700 m it read as drawn on top — the art critic.)
      const RB = b.dust ? this.bright : this.boltR, fd = Math.exp(-Math.hypot(b.pts[108] - c.cam.x, b.pts[110] - c.cam.z) / (b.dust ? 5000 : 2600))
      // (Tapered toward its foot, the glow narrower, the branches drawn too.)
      RB.strip(BOLT_N, c.cam, b.pts, (q, d) => Math.max(1.2, d * 0.0055) * (1 - 0.45 * q / 72), (q, o) => { const tk = fd * Math.min(1, q / 16); o[0] = 3.6 * tk; o[1] = 3.3 * tk; o[2] = 4.3 * tk; o[3] = fl * tk })
      const gn = decim(b.pts, BOLT_N, GDEC)
      RB.strip(gn, c.cam, GDEC, (q, d) => Math.max(4, d * 0.028) * (1 - 0.4 * q / 18), (q, o) => { const tk = fd * Math.min(1, q / 4); o[0] = 0.85 * tk; o[1] = 0.68 * tk; o[2] = 1.35 * tk; o[3] = fl * 0.6 * tk })
      RB.strip(FORK_N, c.cam, b.fork, (q, d) => Math.max(1.4, d * 0.0068) * (1 - 0.6 * q / 24), (q, o) => { o[0] = 2.6 * fd; o[1] = 2.4 * fd; o[2] = 3.4 * fd; o[3] = fl * 0.85 * fd * (1 - THREE.MathUtils.smoothstep(q, 12, 24)) })
      RB.strip(FORK_N, c.cam, b.fork2, (q, d) => Math.max(0.9, d * 0.0046) * (1 - 0.6 * q / 24), (q, o) => { o[0] = 2.4 * fd; o[1] = 2.2 * fd; o[2] = 3.2 * fd; o[3] = fl * 0.75 * fd * (1 - THREE.MathUtils.smoothstep(q, 12, 24)) })
      // (A glow at its middle and a flash on the ash round it.)
      { const mx = b.pts[108], my = b.pts[109], mz = b.pts[110], dd = Math.hypot(mx - c.cam.x, my - c.cam.y, mz - c.cam.z); this.glows.add(mx, my, mz, Math.max(600, dd * 0.14), 0.7, 0.62, 1.1, -fl * 0.42) }
      // (Soft — negative alpha, no tight core: its core read as "a lamp or lens flare" floating on the bolt, both critics.)
    }
  }

  // ── each kind ──
  private sandstorm(dt: number, fade: number, c: EventCtx): void {
    // The front advances (130 m/s) — toward where you were when it rose; its foot follows the ground along its length.
    if (!this.replay) { this.x += this.wallDir.x * 130 * dt; this.z += this.wallDir.y * 130 * dt }
    const L = 60000, px = -this.wallDir.y, pz = this.wallDir.x, t = this.puffT
    // The ground behind its front darkened (its shadow sweeping on with it); inside it, everything goes to dust.
    const gy0 = c.ground(this.x, this.z)
    EV_U.uEvLine.value.set(this.wallDir.x, this.wallDir.y, this.x * this.wallDir.x + this.z * this.wallDir.y - 300, 0.55 * fade); EV_U.uEvBase.value = gy0 + 4000
    {
      const dx = c.cam.x - this.x, dz = c.cam.z - this.z, acr = dx * this.wallDir.x + dz * this.wallDir.y, alg = Math.abs(-dx * this.wallDir.y + dz * this.wallDir.x)
      // (Only in the dust itself — the band a few km behind its front; the desert it has passed clears again.)
      const bowAt = -(alg * alg) / 450000, depth = -(acr - bowAt), inside = THREE.MathUtils.smoothstep(depth, -1000, 400) * (1 - THREE.MathUtils.smoothstep(depth, 2500, 4500)) * (1 - THREE.MathUtils.smoothstep(alg, 24000, 30000)) * (1 - THREE.MathUtils.smoothstep(c.cam.y - c.ground(c.cam.x, c.cam.z), 2400, 3400))
      // (A brown-out deep in: ~150–200 m to see at the thickest, thickening from the front — at 0.004 it was a haze you
      //  flew through seeing a kilometre: "it doesn't hinder visibility", the user.)
      // (Breathing with the gusts — denser as each one comes through, then easing: one flat colour inside read as a filter,
      //  "no gusts or thicker and thinner patches", a first viewer.)
      const gq = this.puffT, gust = 0.5 + 0.5 * Math.sin(gq * 0.9 + 1.3) * Math.sin(gq * 0.37), thick = (0.004 + 0.008 * THREE.MathUtils.smoothstep(depth, 0, 1500)) * (0.72 + 0.5 * gust)
      const f = EV_U.uEvFog.value; f.set(this.dust.r * 0.85, this.dust.g * 0.78, this.dust.b * 0.7, thick * inside * fade)
      // And it pushes: the wind it rides on, across you the way it travels; buffeting; a headwind's drag.
      { const P = this.push, k = inside * fade, gst = 0.6 + 0.4 * Math.sin(t * 1.3) * Math.sin(t * 0.47 + 1.1); P.ax += this.wallDir.x * 34 * k * gst; P.az += this.wallDir.y * 34 * k * gst; P.wx += this.wallDir.x * 75 * k * gst; P.wz += this.wallDir.y * 75 * k * gst; P.turb = Math.max(P.turb, k); P.drag += 0.14 * k
        // (The sun dimmed less and the dust's own light brighter: at a quarter of the sun with no reflection the hull went
        //  a flat dark-brown silhouette, darker than the dust — the art critic.)
        const Lt = this.light; Lt.sun = 1 - 0.5 * k; Lt.r = this.dust.r * 1.45; Lt.g = this.dust.g * 1.3; Lt.b = this.dust.b * 1.05; Lt.k = 0.82 * k; Lt.env = Math.max(0, 1 - 1.05 * k) }
        // (To nothing deep in: the sky's map is HDR and the clearcoat a mirror — at 8% it still read lavender; deep in a
        //  brown-out there is no sky to reflect.)
      this.veilMat.uniforms.uC.value.setRGB(this.dust.r * 0.85, this.dust.g * 0.78, this.dust.b * 0.7)
      // (Drifting sheets of thicker and thinner dust — one flat colour inside, a first viewer, three rounds.)
      this.veilMat.uniforms.uNz.value = 0.75
      // (The sky dims to dust from ~1.5 km out, so clear blue never sits right beside the wall.)
      const near = THREE.MathUtils.smoothstep(depth, -1800, 300) * (1 - THREE.MathUtils.smoothstep(depth, 2500, 4500)) * (1 - THREE.MathUtils.smoothstep(alg, 24000, 30000))
      this.veilMat.uniforms.uA.value = 1.12 * Math.max(inside, near * 0.7) * fade
      this.inside = inside * fade
      // Its roar building as you close (from ~6 km), the sand's hiss in it; buffeting in the dust.
      const closeK = (1 - THREE.MathUtils.smoothstep(Math.max(0, -depth), 0, 6000)) * (1 - THREE.MathUtils.smoothstep(alg, 26000, 34000))
      c.amb(Math.max(closeK * 0.75, inside) * fade, Math.max(closeK * closeK * 0.5, inside) * fade)
      this.buffT -= dt
      if (this.buffT <= 0 && inside > 0.3) { this.buffT = 0.25 + Math.random() * 0.5; c.jolt(0.1 * inside) }
    }
    // Deep in the dust, what's past the veil can't be seen: not drawn (SwiftShader LOW: crossing the wall cost 14%, most
    // of it puffs kilometres off drawn under the haze).
    const cut = this.inside > 0.4 ? 2600 + 6000 * (1 - this.inside) : Infinity, cut2 = cut * cut
    for (let k = 0; k < this.wallP.length; k++) {
      const w = this.wallP[k], out = w.across > 0
      // (The low dust ahead runs out and back on a faster beat.)
      const along = w.along + Math.sin(t * 0.05 + w.ph) * 120, bow = -(along * along) / 450000
      const across = w.across + bow + (out ? Math.sin(t * 0.35 + w.ph) * 260 : Math.sin(t * 0.09 + w.ph) * 140)
      const x = this.x + px * along + this.wallDir.x * across, z = this.z + pz * along + this.wallDir.y * across
      // (Its ground read now and then, not every frame.)
      if (!Number.isFinite(w.gy) || (this.tick + k) % 10 === 0) w.gy = c.ground(x, z)
      const taper = 1 - THREE.MathUtils.smoothstep(Math.abs(w.along), 18000, 30000)
      // Rolling: each rises and sinks a little on its own beat; the ends thin out low.
      const h = w.h * (0.3 + 0.7 * taper) + Math.sin(t * 0.13 + w.ph * 2) * 120 * taper
      if (cut2 < Infinity) { const ddx = x - c.cam.x, ddz = z - c.cam.z; if (ddx * ddx + ddz * ddz > cut2) continue }
      // (The dark skirt's sunk into the ground, its lower part faded (seed + 2): round-bottomed, it stood on the desert as
      //  "a row of same-size round dark domes" — the art critic, a first viewer, three rounds.)
      // (Soft at the top as well (seed ≥ 4): its round tops against the lit wall still read as a scalloped row of domes.)
      this.puffs.add(x, w.gy + h - (w.sh < 0.2 ? w.s * 0.35 : 0), z, w.s * (0.6 + 0.4 * taper), w.a * fade * (0.3 + 0.7 * taper), w.sh, 0, w.sh < 0.2 ? 4 + w.seed : w.seed)
    }
    // Lightning inside the dust now and then.
    this.innerT -= dt
    if (this.innerT <= 0 && fade > 0.5) {
      this.innerT = 1.5 + Math.random() * 3.5
      const s = (Math.random() - 0.5) * L * 0.7, bx = this.x + px * s - this.wallDir.x * 150, bz = this.z + pz * s - this.wallDir.y * 150
      this.innerBolt(bx, bz, c.ground(bx, bz) + 2200 + Math.random() * 600, c, true)
    }
    this.bolts2(dt, c)
    // Through it: dust all round you for the moment you're in it.
    const dx = c.me.x - this.x, dz = c.me.z - this.z, across = dx * this.wallDir.x + dz * this.wallDir.y, along = Math.abs(-dx * this.wallDir.y + dz * this.wallDir.x)
    if (across < 150 && across > -900 && along < L * 0.45 && c.me.y < c.ground(c.me.x, c.me.z) + 3000) {
      const u = this.dust
      this.dustAcc += dt * (this.lite ? 140 : 260) * this.fx.smoke.density
      for (; this.dustAcc >= 1; this.dustAcc--) {
        const e = resetE(), a = Math.random() * 6.283, r = 40 + Math.random() * 160
        e.x = c.cam.x + Math.cos(a) * r; e.y = c.cam.y + (Math.random() - 0.3) * 80; e.z = c.cam.z + Math.sin(a) * r
        e.vx = this.wallDir.x * 60; e.vz = this.wallDir.y * 60; e.vy = 6
        e.life = 1.2 + Math.random(); e.size0 = 40; e.size1 = 110
        e.r = u.r * 0.8; e.g = u.g * 0.8; e.b = u.b * 0.8; e.a = 0.35; e.drag = 0.6
        this.fx.smoke.emit(e)
      }
    }
    // Deep in it (the front's own puffs end ~1 km in): sand streaking past on the wind, and banks of dust drifting by at
    // different depths — the brown-out moves and has depth (a flat ochre fill was the "video playing" again).
    if (this.inside > 0.05) {
      const k = this.inside
      // Sand streaking past on the wind: short lines in a box round you, carried at the wind's speed and wrapping, half
      // lighter and half darker than the dust. (As streak particles they drew as near-invisible hairlines — "a colour
      // filter, not moving air", a first viewer; "streaks still invisible", the critic, three rounds.)
      {
        // (Many, thin, near the dust's own shade and faded close to the lens: pale-gold and bright they read as warp-speed
        //  tracers; one near the lens was a solid dark stick — the art critic, a first viewer.)
        const SB = 260, wv = this.puffT * 240, nS = this.lite ? 100 : 220
        this.ssK = k * k
        for (let i = 0; i < nS; i++) {
          const h1 = hashI(i * 11 + 3), h2 = hashI(i * 19 + 7), h3 = hashI(i * 23 + 11), h4 = hashI(i * 29 + 13)
          const sx = c.cam.x + ((((h1 * SB + this.wallDir.x * wv * (0.8 + 0.4 * h4) - c.cam.x) % SB) + SB) % SB) - SB / 2
          const sz = c.cam.z + ((((h2 * SB + this.wallDir.y * wv * (0.8 + 0.4 * h4) - c.cam.z) % SB) + SB) % SB) - SB / 2
          const ex = Math.min(1, (SB / 2 - Math.abs(sx - c.cam.x)) / 40) * Math.min(1, (SB / 2 - Math.abs(sz - c.cam.z)) / 40)
          if (ex <= 0) continue
          const sy = c.cam.y + (h3 - 0.45) * 70, L = 8 + 14 * h4, P2 = this.ssPts, dn = Math.hypot(sx - c.cam.x, sy - c.cam.y, sz - c.cam.z)
          P2[0] = sx; P2[1] = sy; P2[2] = sz; P2[3] = sx - this.wallDir.x * L; P2[4] = sy - 0.6; P2[5] = sz - this.wallDir.y * L
          this.ssLt = i % 2 === 0 ? 1.28 : 0.78; this.ssA = 0.7 * ex * THREE.MathUtils.smoothstep(dn, 14, 45)
          this.ribbons.strip(2, c.cam, P2, this.ssW, this.ssC)
        }
      }
      const B = 1500, w = this.puffT * 150
      for (let i = 0; i < (this.lite ? 9 : 18); i++) {
        const h1 = hashI(i * 7 + 1), h2 = hashI(i * 13 + 5), h3 = hashI(i * 17 + 9)
        const bx = c.cam.x + ((((h1 * B + this.wallDir.x * w - c.cam.x) % B) + B) % B) - B / 2, bz = c.cam.z + ((((h2 * B + this.wallDir.y * w - c.cam.z) % B) + B) % B) - B / 2
        // (Faded in and out at the box's edges, so none pops as it wraps.)
        const ex = Math.min(1, (B / 2 - Math.abs(bx - c.cam.x)) / 200) * Math.min(1, (B / 2 - Math.abs(bz - c.cam.z)) / 200)
        // (Each its own shade — darker cores, paler edges of the gusts — so they read against the fog, not into it; 50–140 m:
        //  bigger ones were mostly discarded by the near fade, and full-screen on LOW — the code critic.)
        // (Faint, many, close to the fog's own shade: fewer and stronger they read as balls floating in it — the critic.)
        this.puffs.add(bx, c.cam.y + (h3 - 0.5) * 260, bz, 140 + h3 * 160, 0.2 * k * Math.max(0, ex), 0.62 + 0.3 * h2, 0, h1)
      }
    }
  }
  /** The shower's radiant: every meteor comes in along much the same way. */
  private radiant = new THREE.Vector3(0.6, -0.7, 0.4).normalize()
  private stub = new Float32Array(6)
  private meteorShower(dt: number, c: EventCtx): void {
    // From one point in the sky, 2-4 a second over the event — on its side toward you, so you see them; now and then a
    // big fireball that breaks apart and lights the ground. By night their trails glow (green, orange, white) and linger,
    // drifting; by day a hot head and a dark smoke trail that hangs ten seconds. (Thin white lines read as the speed
    // lines — the critic.)
    // The shower's night (the fun slate's wish, built 2026-12-20: "a dark night sky for meteors"): from ~12 km out a dusk,
    // full night ~3 km inside its rim — the aurora's sky (navy, stars), the sun down, the land into the dark — and its
    // trails then glow and linger as by night. (Worlds already at night keep theirs.)
    const fadeN = Math.min(1, this.age / 12) * Math.min(1, (LEN - this.age) / 12), edN = this.edgeDist(c.cam.x, c.cam.z)
    const dk = NIGHT_SKY ? 0 : (1 - THREE.MathUtils.smoothstep(edN, 0, 4000)) * fadeN, dkW = NIGHT_SKY ? 0 : (1 - THREE.MathUtils.smoothstep(edN, 0, 12000)) * fadeN
    if (!NIGHT_SKY) {
      this.veilMat.uniforms.uC.value.setRGB(0.03, 0.042, 0.07); this.veilMat.uniforms.uA.value = 0; this.veilMat.uniforms.uIn.value.z = 0
      this.veilMat.uniforms.uSky.value = Math.max(0.92 * dk, 0.6 * dkW)
      // (The land into the dark with it: at 0.55 the desert stood sunlit orange under a navy sky.)
      EV_U.uEvShade.value.set(this.x, this.z, 40000, 0.78 * Math.max(dk, 0.6 * dkW)); EV_U.uEvBase.value = 1e9
      EV_U.uEvFog.value.set(0.03, 0.042, 0.07, 0.00012 * dk)
      const Lt = this.light; Lt.sun = 1 - 0.86 * Math.max(dk, 0.55 * dkW); Lt.r = 0.45; Lt.g = 0.55; Lt.b = 0.9; Lt.k = 0.55 * dk; Lt.env = 1 - 0.7 * dk
    }
    const night = NIGHT_SKY || dk > 0.45
    this.spawnT -= dt
    if (!this.replay && this.spawnT <= 0 && this.age < LEN - 8 && this.meteors.length < (this.lite ? 28 : 46)) {
      // (LOW: ~60% as many.)
      this.spawnT = (0.35 + Math.random() * 0.6) * (this.lite ? 1.6 : 1)
      const R = Math.random, tmx = c.cam.x - this.x, tmz = c.cam.z - this.z, tl = Math.hypot(tmx, tmz) || 1
      // Where it comes down: near the shower, in a cone ahead of you, 10-20 km out (overhead they fell above the view's
      // top edge — the critic saw 2 of 12 frames); far from it, over it on your side.
      let tx: number, tz: number
      // (Inside it, half come down 2.5–8 km ahead — landings you see: all 10–20 km out, from inside it looked "exactly
      //  like outside: nothing comes near, nothing lands", a first viewer.)
      const nearK = tl < 15000 && R() < 0.6
      if (tl < 15000) { const h = Math.atan2(c.fwd.x, c.fwd.z) + (R() - 0.5) * (nearK ? 1.0 : 1.4), dd = nearK ? 2500 + R() * 5500 : 10000 + R() * 10000; tx = c.cam.x + Math.sin(h) * dd; tz = c.cam.z + Math.cos(h) * dd }
      else { const a = R() * 6.283, rr = 2000 + R() * 14000; tx = this.x + Math.cos(a) * rr * 0.6 + (tmx / tl) * rr * 0.5; tz = this.z + Math.sin(a) * rr * 0.6 + (tmz / tl) * rr * 0.5 }
      const big = R() < 0.12, sp = 2200 + R() * 2000
      // (Lit lower, some inside the view — up at 6.5–9 km every one lit above the frame's top: "no proper starting", the
      //  user — and spread wider about the radiant: all exactly parallel read as hatching.)
      const v = this.radiant.clone(); v.x += (R() - 0.5) * 0.45; v.z += (R() - 0.5) * 0.45; v.normalize().multiplyScalar(sp)
      const gy = c.ground(tx, tz), y0 = gy + 3800 + R() * 5000, T = (y0 - gy) / -v.y
      const cols: [number, number, number][] = night ? [[2.6, 4.6, 2.2], [4.6, 2.8, 1.2], [3.6, 3.8, 4.8]] : [[5.4, 3.2, 1.5]]
      // (None to come down in its last half-minute: a fireball still rising when it ended was cut off — the code critic.)
      const ci = Math.floor(R() * cols.length), mt: Meteor = { pts: new Float32Array(TRAIL * 3), ages: new Float32Array(TRAIL), n: 0, head: new THREE.Vector3(tx - v.x * T, y0, tz - v.z * T), v, hit: this.age < LEN - 35 && (big ? R() < 0.6 : R() < (nearK ? 0.36 : 0.15)), dead: -1, burn: gy + 900 + R() * 2200, sample: 0, big, frag: false, col: cols[ci], seed: R() * 6.283 }
      this.meteors.push(mt)
      this.onSpawn?.(3, [mt.head.x, mt.head.y, mt.head.z, v.x, v.y, v.z, mt.burn, big ? 1 : 0, ci, mt.seed, mt.hit ? 1 : 0, 0])
      // (One that will come down: in a party the others see it fall and land too.)
      if (mt.hit) c.share?.('meteor', [mt.head.x, mt.head.y, mt.head.z, v.x, v.y, v.z, mt.burn, big ? 1 : 0, ci, mt.seed])
    }
    for (let k = this.meteors.length - 1; k >= 0; k--) {
      const m = this.meteors[k]
      // (Its smoke drifting on the wind as it ages — dead straight and parallel they read as a looping sky layer.)
      for (let q = 0; q < m.n; q++) { m.ages[q] += dt; if (q > 0) { m.pts[q * 3] += this.mWind.x * dt; m.pts[q * 3 + 2] += this.mWind.y * dt } }
      if (m.dead < 0) {
        m.head.addScaledVector(m.v, dt)
        m.sample -= dt
        if (m.sample <= 0) {
          m.sample = m.frag ? 0.04 : 0.06
          m.pts.copyWithin(3, 0, (TRAIL - 1) * 3); m.ages.copyWithin(1, 0, TRAIL - 1)
          m.n = Math.min(m.frag ? 10 : TRAIL, m.n + 1)
        }
        m.pts[0] = m.head.x; m.pts[1] = m.head.y; m.pts[2] = m.head.z; m.ages[0] = 0
        const gy = c.ground(m.head.x, m.head.z), d = m.head.distanceTo(c.cam); m.gyL = gy
        // One rushing close overhead: heard, from its side.
        if (!m.heard && !m.frag && d < 2600) { m.heard = true; const rx = m.head.x - c.cam.x, rz = m.head.z - c.cam.z, rl = Math.hypot(rx, rz) || 1; c.whoosh(Math.min(1, (2600 - d) / 1800) * (m.big ? 1 : 0.7), (rx * -c.fwd.z + rz * c.fwd.x) / rl) }
        // (Smaller by night: big soft heads read as discs.) Ignition: it lights up high — a flash, then the head brightening
        // over its first moments as it bites into the air (it was simply there, already burning).
        m.age = (m.age ?? 0) + dt
        const ig = m.frag ? 1 : THREE.MathUtils.smoothstep(m.age, 0, 0.9), fl = m.frag ? 0 : Math.max(0, 1 - m.age / 0.22)
        // (A bright one low over the land lights it as it passes — "the falls add no light", a first viewer.)
        if (!m.frag) { const alt = m.head.y - gy, w = (m.big ? 1.1 : 0.4) * ig * (1 - THREE.MathUtils.smoothstep(alt, 1500, 4500)) * (1 - THREE.MathUtils.smoothstep(d, 4000, 14000)); if (w > EV_U.uEvGlow.value.w) { EV_U.uEvGlow.value.set(m.head.x, m.head.y, m.head.z, w); EV_U.uEvGlowC.value.set(1.0, 0.82, 0.6, 5000) } }
        // (Never wider than a few % of its distance: passing a few hundred metres off, a 160 m floor filled the view.)
        this.glows.add(m.head.x, m.head.y, m.head.z, Math.min(d * 0.1, Math.max(m.frag ? 60 : night ? 90 : 160, d * (m.big ? 0.04 : m.frag ? 0.01 : night ? 0.013 : 0.024))) * (0.35 + 0.65 * ig), m.col[0], m.col[1], m.col[2], (0.25 + 0.75 * ig) * THREE.MathUtils.smoothstep(d, 40, 160))
        // (Half the size, 0.22 s: ~900 m across at 20 km before its tail grew, it read as "a second sun" — the art critic.)
        if (fl > 0) this.glows.add(m.head.x, m.head.y, m.head.z, Math.max(140, d * (m.big ? 0.035 : 0.022)) * (1.2 - fl * 0.4), m.col[0] * 1.6, m.col[1] * 1.6, m.col[2] * 1.6, fl * 0.9)
        if (m.hit && !m.frag && m.head.y <= gy + 5) {
          // (Back to where it met the ground — the head steps past it by a frame: 60–400 m off by frame rate, the code critic.)
          if (m.v.y < -1) m.head.addScaledVector(m.v, Math.min(dt, (m.head.y - gy - 5) / m.v.y))
          // (Near: a small blast; far: its flash — the smoke pool is shared with your own crash.)
          // (Not the wreck's particle fireball on top of this one's: low on the ground it read as a black mouth with an
          //  orange lip under the ball — the art critic, twice.)
          c.boom(d, m.big ? 2.2 : 1.6, m.head.x, m.head.z); c.impact(m.head.x, m.head.z); this.logImp(3, m.head.x, m.head.z)
          // An explosion to see from far off — puffs, not particles (those fade with distance: far impacts were a flash).
          if (this.blasts.length >= 8) this.blasts.shift()
          { const deb = new Float32Array(12 * 4); for (let q = 0; q < 12; q++) { const a = (q / 12) * 6.283 + Math.random() * 0.5, sp = (m.big ? 380 : 260) * (0.35 + Math.random() * 0.9); deb.set([Math.cos(a) * sp, 110 + Math.random() * 230, Math.sin(a) * sp, Math.random()], q * 4) }
            this.scorchAt(m.head.x, gy, m.head.z, m.big ? 380 : 260, c)
            this.blasts.push({ x: m.head.x, y: gy, z: m.head.z, t: 0, big: m.big, seed: Math.random(), deb, dAcc: 0 }) }
          if (Math.hypot(m.head.x - c.me.x, gy - c.me.y, m.head.z - c.me.z) < 260) c.hurt(0.6)
          m.dead = 0
        } else if ((!m.hit || m.frag) && m.head.y < m.burn) {
          // Burnt out: a last flash — and a fireball breaks apart. (Not one that is to come down: its burn height, 0.9–3 km
          //  up, came before the ground, so not one meteor ever landed.)
          this.glows.add(m.head.x, m.head.y, m.head.z, Math.max(200, d * (m.big ? 0.06 : 0.03)), m.col[0] * 1.2, m.col[1] * 1.2, m.col[2] * 1.2, 1)
          if (!m.frag) for (let f = 0; f < (m.big ? 4 : 2) && this.meteors.length < 60; f++) {
            const v = m.v.clone(); v.x += (Math.random() - 0.5) * 700; v.z += (Math.random() - 0.5) * 700; v.y *= 0.85
            this.meteors.push({ pts: new Float32Array(TRAIL * 3), ages: new Float32Array(TRAIL), n: 0, head: m.head.clone(), v, hit: false, dead: -1, burn: m.head.y - 500 - Math.random() * 1200, sample: 0, big: false, frag: true, col: m.col, seed: Math.random() * 6.283 })
          }
          m.dead = 0
        }
      } else m.dead += dt
      const linger = m.frag ? 2 : night ? 7 : 8
      if (m.dead > linger) { this.meteors.splice(k, 1); continue }
      const n = m.n, live = m.dead < 0, fadeAll = live ? 1 : Math.max(0, 1 - m.dead / linger)
      if (night) {
        // A glowing train in its colour, tapering, lingering and twisting as it drifts.
        for (let q = 1; q < n; q++) { const ag = m.ages[q]; m.pts[q * 3] += Math.sin(ag * 1.1 + m.seed + q * 0.35) * 14 * dt; m.pts[q * 3 + 2] += Math.cos(ag * 0.9 + m.seed + q * 0.3) * 14 * dt }
        // (Capped by distance and faded near the lens, as its smoke: a 9 m additive floor flooded the frame passing close.)
        this.bright.strip(n, c.cam, m.pts, (q, d) => Math.min(d * 0.03, Math.max(m.frag ? 5 : 9, d * (m.big ? 0.005 : 0.0032))) * (1 - 0.6 * q / Math.max(1, n - 1)) * (1 + m.ages[q] * 0.5),
          (q, o) => { const u = 1 - q / Math.max(1, n - 1), dq = Math.hypot(m.pts[q * 3] - c.cam.x, m.pts[q * 3 + 1] - c.cam.y, m.pts[q * 3 + 2] - c.cam.z), k2 = u * u * fadeAll * THREE.MathUtils.smoothstep(dq, 40, 180); o[0] = m.col[0] * 0.5 * k2; o[1] = m.col[1] * 0.5 * k2; o[2] = m.col[2] * 0.5 * k2; o[3] = k2 })
      } else {
        // A hot head, then dark smoke widening and hanging.
        // (Drifting sideways as it ages, widening: straight even ribbons read as hatching.)
        for (let q = 1; q < n; q++) { const ag = m.ages[q]; m.pts[q * 3] += Math.sin(m.seed + q * 0.2) * 6 * dt * Math.min(1, ag); m.pts[q * 3 + 2] += Math.cos(m.seed + q * 0.17) * 6 * dt * Math.min(1, ag) }
        // (Thin and faded near the lens: one coming down past you laid a 26 m-wide grey veil over the whole picture — "a near
        //  landing bleaches the frame", the art critic.)
        this.ribbons.strip(n, c.cam, m.pts, (q, d) => Math.min(d * 0.12, Math.max(m.frag ? 12 : 26, d * (m.big ? 0.012 : 0.008))) * (1 + m.ages[q] * 1.6),
          (q, o) => { const hot = live ? Math.max(0, 1 - m.ages[q] * 1.6) : 0, a = Math.min(1, (n - 1 - q) / 3 + 0.2) * fadeAll * 0.62, tn = 0.9 + 0.2 * Math.sin(m.seed * 3.1)
            const dq = Math.hypot(m.pts[q * 3] - c.cam.x, m.pts[q * 3 + 1] - c.cam.y, m.pts[q * 3 + 2] - c.cam.z)
            // (And out near the ground: its wide last quads, cut by the ground, drew a pale patch with square corners.)
            const gk = THREE.MathUtils.smoothstep(m.pts[q * 3 + 1] - (m.gyL ?? -1e9), 30, 260)
            o[0] = (0.3 + hot * 3.8) * tn; o[1] = 0.27 + hot * 2.3; o[2] = (0.25 + hot * 1.0) / tn; o[3] = a * (0.65 + 0.35 * hot) * THREE.MathUtils.smoothstep(dq, 50, 220) * gk })
      }
      // Always a short glowing streak behind the head, even coming at you (bare discs read as "circles in the sky").
      if (live) {
        const st = this.stub, sl = Math.max(250, m.v.length() * 0.14)
        st[0] = m.head.x; st[1] = m.head.y; st[2] = m.head.z
        const vl = m.v.length() || 1; st[3] = m.head.x - (m.v.x / vl) * sl; st[4] = m.head.y - (m.v.y / vl) * sl; st[5] = m.head.z - (m.v.z / vl) * sl
        this.bright.strip(2, c.cam, st, (q, d) => Math.max(14, d * (m.big ? 0.007 : 0.0045)) * (1 - q * 0.7), (q, o) => { o[0] = m.col[0]; o[1] = m.col[1]; o[2] = m.col[2]; o[3] = 1 - q * 0.8 })
      }
      if (live && n > 1) {
        const hn = Math.min(n, 6)
        this.bright.strip(hn, c.cam, m.pts, (q, d) => Math.min(d * 0.03, Math.max(10, d * (m.big ? 0.005 : 0.003))) * (1 - (q / hn) * 0.6), (q, o) => { const dq = Math.hypot(m.pts[q * 3] - c.cam.x, m.pts[q * 3 + 1] - c.cam.y, m.pts[q * 3 + 2] - c.cam.z), nk = THREE.MathUtils.smoothstep(dq, 40, 180); o[0] = m.col[0] * 0.8 * nk; o[1] = m.col[1] * 0.8 * nk; o[2] = m.col[2] * 0.8 * nk; o[3] = (1 - q / hn) * nk })
      }
    }
    for (let k = this.after.length - 1; k >= 0; k--) { const g = this.after[k]; g.t -= dt; if (g.t <= 0) { this.after.splice(k, 1); continue } this.glows.add(g.x, g.y, g.z, g.s, 3.6, 1.4, 0.4, Math.min(1, g.t / 1.5)) }
    this.blastStep(dt, c)
  }
  /** The impacts: a flash, a fireball rising and darkening into a column with a cap, a shockwave racing out along the
   *  ground, glowing debris arcing out — puffs and lines, readable from 20 km. */
  private blastStep(dt: number, c: EventCtx): void {
    let gw = EV_U.uEvGlow.value.w
    for (let k = this.blasts.length - 1; k >= 0; k--) {
      const b = this.blasts[k]; b.t += dt
      if (b.t > 26) { this.blasts.splice(k, 1); continue }
      const t = b.t, S = b.big ? 1.5 : 1, lite = this.lite
      // Its light on the land round it: the flash, then the fireball's orange for ~2.5 s.
      // (Its glow on the land past the flash kept low: at 1.4 it lit the desert round it as bright as the ball — "a pale
      //  peach blob barely brighter than the desert", the art critic.)
      { const w = (t < 0.5 ? 1.6 * (1 - t / 0.5) + 0.6 : Math.max(0, 0.6 * (1 - (t - 0.5) / 2.2))) * (0.2 + 0.8 * THREE.MathUtils.smoothstep(Math.hypot(b.x - c.cam.x, b.z - c.cam.z), 400, 2500)); if (w > gw) { gw = w; EV_U.uEvGlow.value.set(b.x, b.y + 150, b.z, w); EV_U.uEvGlowC.value.set(1.0, 0.72, 0.42, 1400 * S) } }
      // Fireball → smoke: rising, swelling, its fire dying into brown-grey.
      // (A lumpy ball: a hot core and smaller lumps round it, each its own size; the fire dies from the outside in, in ~2 s.)
      const nF = lite ? 4 : 7
      // (From ~2 s the lumps spread into the cap's rolling ring — darker beneath, the core riding on top: a dozen balls
      //  overlapping into one mass read as "flat clay-grey, no sunlit side and no shadowed side", the critics.)
      const ring = THREE.MathUtils.smoothstep(t, 2, 5.5)
      for (let i = 0; i < nF; i++) {
        const a = i * 2.4 + b.seed * 6.28 + t * 0.05, out = i ? 0.55 + 0.45 * ((i * 0.37 + b.seed) % 1) : 0, rr = ((40 + 110 * Math.min(1, t / 0.8)) * out * (1 - ring) + (i ? 190 + 34 * t : 0) * ring) * S
        // (Still climbing after 6 s and shearing off downwind: from 7.5 s on they held their size, shape and place —
        //  "a placed billboard", the art critic.)
        const rise = Math.min(t, 6) * 70 * S + Math.max(0, t - 6) * 28 * S
        const y = b.y + 60 * S + rise + (i % 3) * 45 * S * Math.min(1, t), size = (80 + 190 * Math.min(1, t / 2.5) + 22 * t) * S * (i ? 0.6 + 0.3 * ((i * 0.53) % 1) : 1)
        // (A fireball first — held bright orange ~1.5 s — then brown, black, grey: it went straight to a grey cotton ball.)
        // (A white-hot heart and an orange rim — pale peach the same as the desert before.)
        // (Once the fire's gone a little warm stays on its underside — the desert's dust in it, not clean grey cotton.)
        // (The lumps hot too at first: cooler lumps in front covered the white core — "a hollow ring", the art critic.)
        // (The lumps cool on the core's own curve, a little below it: cooling faster, two in front of the still-hot core
        //  read as dark eye sockets in a pale ball — "a skull", the art critic.)
        // (At or a touch above the core's own tone while the ball is round: even a little below, the two in front still
        //  read as eye sockets — the art critic, three rounds.)
        // (Dying sooner after its first second: still hot at +2 s, the whole near ball glowed "bright peach, a flash, not
        //  sand that settled" — the art critic.)
        // (The lumps orange early — all at the core's 1.9 the ball went to "a soft white sun-flare with no body" — and never
        //  below the core once it cools (the skull); a near landing's heat capped by its distance — its bloom swallowed the
        //  craft in front, the art critic.)
        // (And less far off too: past ~4 km the young ball read as white glare with no fire shape — the art critic.)
        const dcb = Math.hypot(b.x - c.cam.x, b.z - c.cam.z), nearH = (0.68 + 0.32 * THREE.MathUtils.smoothstep(dcb, 500, 2200)) * (1 - 0.24 * THREE.MathUtils.smoothstep(dcb, 3500, 9000))
        const wc = (t < 1.2 ? 1.9 : Math.max(0, 1.9 - (t - 1.2) / 0.75)) * nearH, warm = Math.max(0.09, i ? Math.min(wc, 1.22) : wc), al = Math.min(1, t / 0.12) * Math.min(1, (26 - t) / 10) * 0.96
        // (Lobes of all sizes: even ones read as round balls — "cotton wool", both critics.)
        // (Its lobes no darker than its core and none small: darker ones at 0.88× read as eyes in a face on a far cap, small
        //  ones as a stack of clean discs on a near one — the art critic, round 27.)
        const yr = y + (i ? -0.18 * size * ring : 0.22 * size * ring), sz = size * (i ? (1 - 0.3 * ring) * (0.75 + 0.8 * ((i * 0.61 + b.seed * 3.1) % 1)) : 1 + 0.1 * ring)
        // (Leaning off on the wind as it climbs.)
        const dw = Math.max(0, t - 2) * 2.4
        const sunk = yr - sz * 0.45 < b.y ? 2 : 0
        this.puffs.add(b.x + Math.cos(a) * rr + this.mWind.x * dw, yr, b.z + Math.sin(a) * rr + this.mWind.y * dw, sz, al, (0.5 + 0.45 * Math.min(1, t / 3)) * (1 + 0.12 * ring), warm, sunk + (b.seed + i * 0.17) % 1)
      }
      // Small billows boiling on the cooling ball's outline (a smooth heart-shaped pillow — the art critic).
      // (From 0.25 s, not 0.9: the young near ball was "a soft round disc behind the craft, no fire shape poking out" — the
      //  art critic; its outline billows are what poke out.)
      if (t > 0.25 && t < 6) { const ry = b.y + 60 * S + Math.min(t, 6) * 70 * S, rb = (80 + 190 * Math.min(1, t / 2.5)) * S, ab = Math.min(1, (t - 0.25) / 0.35) * Math.min(1, (6 - t) / 1.5) * 0.85, nb = lite ? 4 : 8,
          // (Half of them on its silhouette — the ring square to your line of sight, over its sides and top — so they break
          //  its outline from wherever you look: placed round the ball, most sat in front or behind and the 2 s ball kept "a
          //  smooth, almost circular outline", the art critic.)
          vx = c.cam.x - b.x, vy = c.cam.y - ry, vz = c.cam.z - b.z, vl = Math.hypot(vx, vy, vz) || 1, ul = Math.hypot(vx, vz) || 1, ux = -vz / ul, uz = vx / ul, qx = -uz * vy / vl, qy = (uz * vx - ux * vz) / vl, qz = ux * vy / vl
        for (let i = 0; i < nb; i++) { const th = i * 2.4 + b.seed * 9 + t * 0.15, ph = (i * 0.37 + b.seed) % 1 * 2.2 - 0.6, sr = rb * (0.85 + 0.15 * Math.sin(t * 1.3 + i)), sil = i % 2 === 0, f = (i / 2) / Math.max(1, nb / 2 - 1) * 3.4 - 0.25 + 0.2 * Math.sin(t * 0.7 + i), bx = sil ? b.x + (ux * Math.cos(f) + qx * Math.sin(f)) * sr * 0.95 : b.x + Math.cos(th) * Math.cos(ph) * sr, by = sil ? ry + qy * Math.sin(f) * sr * 0.95 : ry + Math.sin(ph) * sr, bz = sil ? b.z + (uz * Math.cos(f) + qz * Math.sin(f)) * sr * 0.95 : b.z + Math.sin(th) * Math.cos(ph) * sr, bs = rb * (sil ? 0.38 + 0.2 * ((i * 0.53 + b.seed * 2) % 1) : 0.32 + 0.22 * ((i * 0.53 + b.seed * 2) % 1)); this.puffs.add(bx, by, bz, bs, ab, 0.55 + 0.4 * Math.min(1, t / 3), Math.max(0.09, Math.min(1.12, (t < 1.2 ? 1.9 : Math.max(0, 1.9 - (t - 1.2) / 0.75)))), (by - bs * 0.45 < b.y ? 2 : 0) + (b.seed + i * 0.29) % 1) } }
      // The dust left lying round its foot once the surge has passed: low, sunk, fading in.
      if (t > 3) { const nb = lite ? 3 : 5, ab = Math.min(1, (t - 3) / 2) * Math.min(1, (26 - t) / 10) * 0.7
        for (let i = 0; i < nb; i++) { const a = i * 2.513 + b.seed * 4, rb = (160 + 60 * i) * S, x = b.x + Math.cos(a) * rb, z = b.z + Math.sin(a) * rb, sb = (230 + 40 * i + 6 * t) * S; this.puffs.add(x, c.ground(x, z) + sb * 0.25, z, sb, ab, 0.75, 0, 2 + ((b.seed + i * 0.23) % 1)) } }
      // The column under it, from ~1 s: a stalk of smoke from the ground to the cap.
      if (t > 1.6) {
        const top = b.y + 50 * S + Math.min(t, 6) * 70 * S + Math.max(0, t - 6) * 18 * S, nC = lite ? 3 : 5
        for (let i = 0; i < nC; i++) { const u = (i + 0.5) / nC, y = b.y + 20 + (top - b.y) * u * 0.85; const dwc = Math.max(0, t - 2) * 2.4 * u; this.puffs.add(b.x + Math.sin(t * 0.3 + i) * 30 + this.mWind.x * dwc, y, b.z + Math.cos(t * 0.27 + i) * 30 + this.mWind.y * dwc, (110 + 80 * u + 7 * t) * S, Math.min(1, (t - 1.6) / 1.4) * Math.min(1, (26 - t) / 10) * 0.8, 0.95, 0.09, (i === 0 ? 2 : 0) + (b.seed + 0.5 + i * 0.11) % 1) }
      }
      // The flash — lighting the land round it — and the crater left glowing, cooling. (Dimmer near: within ~1.5 km the
      //  whole screen went white — the code critic.)
      // (Near, far dimmer and never as wide as its distance — the glow sprite round a landing within ~700 m covered the
      //  lens: "a near landing bleaches the whole frame, the craft a white silhouette" — the art critic, a first viewer.)
      const dc = Math.hypot(b.x - c.cam.x, b.z - c.cam.z), nearDim = 0.08 + 0.92 * THREE.MathUtils.smoothstep(dc, 500, 4000)
      // (Its colour lower: at 1–2 km behind the craft its bloom spread white over the hull — the art critic.)
      if (t < 0.6) { this.glows.add(b.x, b.y + 80, b.z, Math.min((b.big ? 2200 : 1500) * (1 - t * 0.8) * nearDim, dc * 0.45), 4.0, 2.7, 1.4, (1 - t / 0.6) * nearDim * (1 - 0.35 * THREE.MathUtils.smoothstep(dc, 3500, 9000))); if (t < 0.15) this.puffs.u.uPuffFlash.value.set(b.x, b.y + 300, b.z, 1.3 * nearDim) }
      // (The crater's glow only once the fireball has lifted off it — under the ball it read as a dark mouth.)
      // (Once the dust over it has thinned: at 2 s it shone through the near dust as a white dot.)
      if (t > 5) this.glows.add(b.x, b.y + 10, b.z, (b.big ? 150 : 100), 3.2, 1.1, 0.25, Math.max(0, 1 - t / 22) * Math.min(1, (t - 5) / 2))
      // The shockwave: a ragged wall of dust thrown up and racing out along the ground at ~500 m/s, a bright edge at
      // first (it was a thin line at 4 km/s); its blow lands on you when it reaches you.
      const R = 500 * t
      if (t < 4.5) {
        // (Overlapping into one wall — each puff about as wide as the gap to the next: separate grey balls before.)
        // A dense base hugging the ground — sunk into it, its lower part faded (seed + 2) so the terrain doesn't cut it in a
        // flat line — sizes ~3× apart and overlapping; and a billowing band rolling up on top of it. (Lifted clear of the
        // ground, even-sized and even-spaced, it was "a floating necklace" — the art critic.)
        const n = this.lite ? 18 : 30, al = (1 - t / 4.5), ps = Math.max(45 * S, (R * 6.283 / n) * 0.8), sd = Math.floor(b.seed * 1000)
        for (let q = 0; q < n; q++) { const a = (q / n + 0.4 * (hashI(q * 13 + sd) - 0.5) / n) * 6.283 + b.seed * 2, rr = R * (0.9 + 0.16 * hashI(q * 31 + sd)), x = b.x + Math.cos(a) * rr, z = b.z + Math.sin(a) * rr
          // (No small ones: at 0.55× they sat on the outline as "cotton balls glued to a heap", each a full circle — the art critic.)
          const sz = ps * (0.85 + 0.8 * hashI(q * 7 + 3 + sd))
          this.puffs.add(x, c.ground(x, z) + sz * 0.3, z, sz, al * 0.85 * THREE.MathUtils.smoothstep(t, 0.35, 1.0), 0.9, 0.22 + (t < 0.8 ? (0.8 - t) * 0.8 : 0), 2 + (q * 0.13 + b.seed) % 1)
          if (q % 2 === 0 && t > 0.9) { const sz2 = ps * (0.9 + 0.8 * hashI(q * 17 + 5 + sd)), rr2 = rr * 0.96, gy2 = c.ground(x, z), y2 = gy2 + sz * 0.45 + sz2 * 0.35 + t * 25; this.puffs.add(b.x + Math.cos(a + 0.5 / n * 6.283) * rr2, y2, b.z + Math.sin(a + 0.5 / n * 6.283) * rr2, sz2, al * 0.5, 1.05, 0.1, (y2 - sz2 * 0.45 < gy2 ? 2 : 0) + (q * 0.29 + b.seed) % 1) } }
        if (t < 0.7) {
          const ring = this.ringPts, nn = 24
          for (let q = 0; q <= nn; q++) { const a = (q / nn) * 6.283, x = b.x + Math.cos(a) * R, z = b.z + Math.sin(a) * R; ring[q * 3] = x; ring[q * 3 + 1] = c.ground(x, z) + 8; ring[q * 3 + 2] = z }
          this.bS = S; this.bA = 0.45 * (1 - t / 0.7)
          this.bright.strip(nn + 1, c.cam, ring, this.ringW, this.ringC)
        }
      }
      if (!b.kicked) { const dm = Math.hypot(c.me.x - b.x, c.me.z - b.z); if (dm <= R) { b.kicked = true; this.shock(b.x, b.z, b.big ? 2600 : 1700, b.big ? 260 : 170, c) } else if (R > (b.big ? 2600 : 1700)) b.kicked = true }
      // Debris: glowing pieces arcing out and falling, trailing.
      // Debris: rocks thrown out on arcs — a small glowing core each, trailing dark smoke (bright strips read as "white
      // sticks and paper arrowheads" — the art critic).
      if (t > 0.35 && t < 4.2) {
        const dd = Math.hypot(b.x - c.cam.x, b.z - c.cam.z), nq = this.lite ? 6 : 12
        b.dAcc += Math.min(dt, 0.05) * (dd < 9000 ? 22 : 0) * this.fx.smoke.density
        const emit = b.dAcc >= 1; if (emit) b.dAcc -= Math.floor(b.dAcc)
        for (let q = 0; q < nq; q++) {
          // (Arcs that come back down in ~1.5–3.5 s: thrown 220–540 m/s up they climbed straight for all 4 s — a sea urchin
          //  of dark spikes round the ball.)
          const vx = b.deb[q * 4], vy = b.deb[q * 4 + 1], vz = b.deb[q * 4 + 2], hx = b.x + vx * t, hz = b.z + vz * t, hy = b.y + 20 + vy * t - 95 * t * t
          if (hy < c.ground(hx, hz)) continue
          const cool = Math.max(0, 1 - t / 3.2), dr = Math.hypot(hx - c.cam.x, hy - c.cam.y, hz - c.cam.z)
          const inBall = Math.hypot(hx - b.x, hy - (b.y + 60 * S + Math.min(t, 6) * 70 * S), hz - b.z) < (80 + 190 * Math.min(1, t / 2.5)) * S * 1.15
          // (Sized by its own distance and faded near the lens: by the blast's, one flying past the lens drew a 7 m
          //  white-hot sprite over the craft — "a near landing turns the craft into a white silhouette".)
          if (!inBall) this.glows.add(hx, hy, hz, Math.max(1.5, dr * 0.0035) * S, 3.6 * cool, 1.4 * cool, 0.35 * cool, cool * THREE.MathUtils.smoothstep(dr, 25, 90))
          // (No smoke while it's still in the fireball: dark trails across the hot core read as a dark asterisk in it.)
          const rf = (80 + 190 * Math.min(1, t / 2.5)) * S * 1.15, fcy = b.y + 60 * S + Math.min(t, 6) * 70 * S
          if (emit && dr > 450 && Math.hypot(hx - b.x, hy - fcy, hz - b.z) > rf) { const e = resetE(); e.x = hx; e.y = hy; e.z = hz; e.vx = vx * 0.05; e.vy = 6; e.vz = vz * 0.05; e.life = 0.5 + Math.random() * 0.4; e.size0 = 24 * S; e.size1 = 170 * S; e.r = 0.42; e.g = 0.36; e.b = 0.29; e.a = 0.14; e.drag = 1.5; e.grav = -3; this.fx.smoke.emit(e) }
        }
      }
    }
  }
  private readonly ringPts = new Float32Array(25 * 3)
  /** The impacts' strips' width and colour, made once (closures per strip per frame were garbage — the code critic). */
  private bS = 1; private bA = 1
  private readonly ringW = (_q: number, d: number): number => Math.max(14, d * 0.007) * this.bS
  private readonly ringC = (_q: number, o: [number, number, number, number]): void => { o[0] = 3.4; o[1] = 2.6; o[2] = 1.8; o[3] = this.bA }
  private lightning(dt: number, fade: number, c: EventCtx): void {
    const gy = c.ground(this.x, this.z), t = this.puffT
    const bf = this.boltFlash; this.boltFlash = 0
    this.cloudBase = gy + 2400
    this.puffs.u.uFloor.value = this.cloudBase
    // Deep under it, what the murk hides isn't drawn: puffs and rain shafts past the distance its fog closes (~97% at
    // 2.6 km), faded out over the last quarter — as the sandstorm's wall. (Perf, 2026-12-16: on LOW the storm's puffs
    // ~8 ms and its shafts ~4 ms of a SwiftShader frame, much of it out in murk nothing shows through.)
    // Flashes inside the cloud now and then, between the strikes — lit from within, seen from far off ("no distant
    // flash" — the art critic).
    this.icT -= dt
    if (this.icT <= 0 && fade > 0.5) { this.icT = 0.7 + Math.random() * 2.2; const a = Math.random() * 6.283, rr = Math.sqrt(Math.random()) * 4500; // (Wide and gentle: lit by their centres' distance, one small puff in front stayed dark against its glowing neighbours —
    //  "a dark ring with a light rim, like a hole", the art critic.)
    if (this.puffs.u.uPuffFlash.value.w < 0.3) { this.puffs.u.uPuffFlash.value.set(this.x + Math.cos(a) * rr, this.cloudBase + 1500 + Math.random() * 4000, this.z + Math.sin(a) * rr, 0.5 + Math.random() * 0.3); this.puffs.u.uPuffFlashR.value = 6500 } }
    const dC = Math.hypot(c.cam.x - this.x, c.cam.z - this.z), ukP = 1 - THREE.MathUtils.smoothstep(dC, 5000, 6300)
    const cutL = this.murkCull && c.cam.y < this.cloudBase && ukP > 0.4 ? 2600 + 6000 * (1 - ukP) : Infinity
    for (const p of this.cloudP) {
      const hang = p.seed < 0, px = this.x + p.ox + Math.sin(t * 0.03 + p.ph) * 90, py = gy + p.oy + Math.sin(t * 0.05 + p.ph * 1.7) * 70, pz = this.z + p.oz + Math.cos(t * 0.025 + p.ph) * 90
      let a = p.a * fade
      if (cutL < Infinity) { const dd = Math.hypot(px - c.cam.x, py - c.cam.y, pz - c.cam.z) - p.s * 0.5; if (dd > cutL) continue; a *= 1 - THREE.MathUtils.smoothstep(dd, cutL * 0.75, cutL) }
      this.puffs.add(px, py, pz, p.s, a, p.sh, hang ? -1 : 0, hang ? -p.seed - 1 + (p.rag ? 2 : 0) : p.seed)
    }
    // Under it the ground darkens (a storm's shade, not sunlit neon grass — the critic).
    // (Out to the deck's edge: at 6.2 km the hills under its rim stayed in bright sun — the art critic, a first viewer.)
    EV_U.uEvShade.value.set(this.x, this.z, 7400, 0.66 * fade); EV_U.uEvBase.value = this.cloudBase - 100
    this.deck.visible = true; this.deck.position.set(this.x, this.cloudBase + 30, this.z); this.deck.scale.setScalar(9000); this.deckMat.uniforms.uA.value = 0.97 * fade; this.deckMat.uniforms.uT.value = this.puffT
    // Under it, a blue-grey murk closing in to a few km (flying under it looked like a sunny day — the critic).
    {
      // (Full out to its edge, thinning over the last kilometre: from 3.6 km it faded, and in its outer ring — "you're in
      //  it" — it was a sunny day under a few dark clouds, blue sky ahead — the user.)
      const uk = 1 - THREE.MathUtils.smoothstep(Math.hypot(c.cam.x - this.x, c.cam.z - this.z), 5000, 6300)
      // (Dark slate, not pale grey: pale it bleached the ground to fog or snow — the critic.)
      // (Under it: a kilometre or two to see in the rain and the dark, not the sunny-day haze it was.)
      const above = THREE.MathUtils.smoothstep(c.cam.y - this.cloudBase, 0, 5000)
      EV_U.uEvFog.value.set(0.13, 0.16, 0.16, 0.0014 * uk * fade * (c.cam.y < this.cloudBase ? 1 : 0.3 * (1 - above)))
      // Gusts under it, wandering in direction and strength; some buffeting.
      { const P = this.push, k = uk * fade * (1 - above), a = this.puffT * 0.21 + Math.sin(this.puffT * 0.37) * 2.2, gg = 0.5 + 0.5 * Math.sin(this.puffT * 0.9) * Math.sin(this.puffT * 0.31 + 2), g = 22 * k * gg; P.ax += Math.cos(a) * g; P.az += Math.sin(a) * g; P.wx += Math.cos(a) * 40 * k * gg; P.wz += Math.sin(a) * 40 * k * gg; P.turb = Math.max(P.turb, 0.45 * k); P.drag += 0.03 * k
        const deckK = (1 - THREE.MathUtils.smoothstep(Math.hypot(c.cam.x - this.x, c.cam.z - this.z), 6000, 7600)) * fade * (1 - above)
        const Lt = this.light, kb = Math.max(k, deckK) * (c.cam.y < this.cloudBase ? 1 : 0.2); Lt.sun = 1 - 0.72 * kb; Lt.r = 0.3; Lt.g = 0.34; Lt.b = 0.42; Lt.k = 0.5 * kb; Lt.env = 1 - 0.8 * kb }
      // (A neutral dark slate, opaque under it: at 0.88 and bluish, blue sky still showed through the murk — the user.)
      // (A strike lights the rain round you: the murk flashes with the bolt — bright near, faint far.)
      const pf = this.puffs.u.uPuffFlash.value, fk = 1 + 4 * bf
      // (And the land round it lit blue-white for the flash.)
      // (Further and brighter: 'the strike lights nothing — the hills and the craft as dark as the frames either side'.)
      if (bf > 0.01) { EV_U.uEvGlow.value.set(pf.x, c.ground(pf.x, pf.z) + 300, pf.z, bf * 2.5); EV_U.uEvGlowC.value.set(0.75, 0.82, 1.0, 3000) }
      this.light.flash = bf * (c.cam.y < this.cloudBase ? 1 : 0.4)
      this.veilMat.uniforms.uC.value.setRGB(0.15 * fk, 0.16 * fk, 0.175 * fk); this.veilMat.uniforms.uNz.value = 0.3
      this.veilMat.uniforms.uA.value = 1.15 * uk * fade * (c.cam.y < this.cloudBase ? 1 : 0)
      { const dx = this.x - c.cam.x, dz = this.z - c.cam.z, dl = Math.max(1, Math.hypot(dx, dz)), inK = (1 - THREE.MathUtils.smoothstep(dl, 6000, 6600)) * fade * (c.cam.y < this.cloudBase ? 1 : 0)
        this.veilMat.uniforms.uIn.value.set(dx / dl, dz / dl, 1.1 * inK * THREE.MathUtils.smoothstep(dl, 400, 1500)) }
    }
    // Rain round the camera when it's under the cloud: streaks falling past — and heard.
    const underK = 1 - THREE.MathUtils.smoothstep(Math.hypot(c.cam.x - this.x, c.cam.z - this.z), 4800, 6200)
    c.amb(underK * 0.25 * fade, underK * 0.9 * fade * (c.cam.y < this.cloudBase ? 1 : 0.4))
    if (underK > 0 && c.cam.y < this.cloudBase) {
      // (Its dt capped: after a hitch a frame's worth of rain at once came as a burst, a cluster of warp lines.)
      // Rain: near-vertical lines falling on the wind in a box round you, wrapping. (As particles stretched by their speed
      // past the lens, at 300 m/s every one pointed away from where you fly — "warp-speed lines", both critics.)
      const RB = 220, RH = 170, nR = this.lite ? 90 : 190, tt = this.puffT, wa = this.puffT * 0.21
      const rwx = Math.cos(wa) * 14, rwz = Math.sin(wa) * 14
      this.ssK = underK
      for (let i = 0; i < nR; i++) {
        const h1 = hashI(i * 11 + 17), h2 = hashI(i * 19 + 23), h3 = hashI(i * 23 + 29), h4 = hashI(i * 31 + 37), fall = 55 + 20 * h4
        const rx = c.cam.x + ((((h1 * RB + rwx * tt - c.cam.x) % RB) + RB) % RB) - RB / 2
        const rz = c.cam.z + ((((h2 * RB + rwz * tt - c.cam.z) % RB) + RB) % RB) - RB / 2
        const ry = c.cam.y + ((((h3 * RH - fall * tt - c.cam.y) % RH) + RH) % RH) - RH / 2
        const ex = Math.min(1, (RB / 2 - Math.abs(rx - c.cam.x)) / 30) * Math.min(1, (RB / 2 - Math.abs(rz - c.cam.z)) / 30) * Math.min(1, (RH / 2 - Math.abs(ry - c.cam.y)) / 25)
        if (ex <= 0) continue
        const dn = Math.hypot(rx - c.cam.x, ry - c.cam.y, rz - c.cam.z), Lr = 9 + 8 * h1, P2 = this.ssPts
        P2[0] = rx; P2[1] = ry; P2[2] = rz; P2[3] = rx - rwx / fall * Lr; P2[4] = ry + Lr; P2[5] = rz - rwz / fall * Lr
        this.ssA = 0.45 * ex * THREE.MathUtils.smoothstep(dn, 8, 25)
        this.ribbons.strip(2, c.cam, P2, this.rainW, this.rainC)
      }
    }
    for (let k = this.after.length - 1; k >= 0; k--) { const g = this.after[k]; g.t -= dt; if (g.t <= 0) { this.after.splice(k, 1); continue } this.glows.add(g.x, g.y, g.z, g.s, 1.6, 1.7, 2.4, g.t / 0.9) }
    const su = this.shafts[0].mat.uniforms; su.uT.value += dt; su.uA.value = fade
    for (let k = 0; k < this.shafts.length; k++) { const sh = this.shafts[k], sx = this.x + sh.ox, sz = this.z + sh.oz, sg = c.ground(sx, sz); (sh.mat.uniforms.uBase.value as THREE.Vector3).set(sx, sg - 60, sz); (sh.mat.uniforms.uSize.value as THREE.Vector2).y = this.cloudBase - sg + 300
      sh.mesh.visible = fade > 0 && (!this.lite || k < 5) && (cutL === Infinity || Math.hypot(sx - c.cam.x, sz - c.cam.z) - (sh.mat.uniforms.uSize.value as THREE.Vector2).x * 0.5 < cutL) }
    // Its strikes, on the schedule (the same on every machine of a party).
    while (this.age >= this.nextS) {
      const n = this.sN, a = sched(this.index, 1, n, 1) * 6.283, r = Math.sqrt(sched(this.index, 1, n, 2)) * 3800
      this.nextS += strikeGap(this.index, ++this.sN)
      if (fade > 0.5 && !this.replay) this.strike(this.x + Math.cos(a) * r, this.z + Math.sin(a) * r, c)
    }
    // And now and then one comes for you, if you're under it — yours (in a party the others see it land by you).
    // (Mostly ahead of you, in view, 0.4–2 km off; a third right by you. The storm's own land anywhere in it, and a bolt
    //  ~3 px wide caught in one view in five: "a lightning storm with no lightning" — the art critic, three rounds; "a
    //  flash with no bolt reads as the screen brightness pulsed" — a first-time viewer. The first within ~1.5 s of
    //  coming under it.)
    const under = Math.hypot(c.me.x - this.x, c.me.z - this.z) < 5800
    if (under && !this.wasUnder) this.mineT = Math.min(this.mineT, 0.8 + Math.random() * 0.7)
    this.wasUnder = under
    this.mineT -= dt
    if (this.mineT <= 0 && fade > 0.5 && !this.replay) {
      this.mineT = 1.6 + Math.random() * 2.6
      if (under) {
        let x: number, z: number
        if (Math.random() < 0.67) { const h = Math.atan2(c.fwd.x, c.fwd.z) + (Math.random() - 0.5) * 1.1, dd = 400 + Math.random() * 1600; x = c.cam.x + Math.sin(h) * dd; z = c.cam.z + Math.cos(h) * dd }
        // (Close ones off to a side or ahead, 150–350 m — at ±110 m round the craft one landed between the lens and it,
        //  "passing through the craft, drawn on top" — a first viewer.)
        else { const sd = Math.random() < 0.5 ? -1 : 1, fx2 = c.fwd.x, fz2 = c.fwd.z, fl2 = Math.hypot(fx2, fz2) || 1, off = 150 + Math.random() * 200, ah = 80 + Math.random() * 250; x = c.me.x + (fx2 / fl2) * ah - (fz2 / fl2) * off * sd; z = c.me.z + (fz2 / fl2) * ah + (fx2 / fl2) * off * sd }
        this.strike(x, z, c); c.share?.('strike', [x, z])
      }
    }
    for (let k = this.bolts.length - 1; k >= 0; k--) {
      const b = this.bolts[k]
      b.t -= dt
      if (b.t <= 0) { this.bolts.splice(k, 1); continue }
      // (Restrikes: two or three pulses over half a second, not one frame — the art critic; and 3-4 px wide far off.)
      const ph = (0.55 - b.t) / 0.55, pulse = ph < 0.25 ? 1 : ph < 0.4 ? 0.15 : ph < 0.55 ? 1 : ph < 0.7 ? 0.2 : 0.8 * (1 - (ph - 0.7) / 0.3)
      const fl = Math.max(0, pulse) * (0.75 + 0.25 * Math.random())
      // (The murk's flash rides the bolt's own pulses, nearer the brighter: a decaying flash missed the frames the bolt
      //  showed in — "the frame with the bolt is no brighter", the art critic.)
      // (Any strike in the storm lights its base and murk somewhat, the near ones most: "the frames with a bolt are no brighter
      //  than the one without", both critics, every round.)
      { const bd = Math.hypot(b.pts[216] - c.cam.x, b.pts[218] - c.cam.z); this.boltFlash = Math.max(this.boltFlash, fl * (0.45 + 0.55 * Math.exp(-bd / 3000))) }
      // (~6 px core and a wide glow at any range: at ~3 px it was no thicker than a rain streak. No metre floor on the
      //  glow: at 45 m a close one was a straight pillar of light — the art critic.)
      // (Its width dims with it: at full width and low brightness a fading stroke drew as grey scratches.)
      this.bright.strip(BOLT_N, c.cam, b.pts, (q, d) => Math.max(1.2, d * 0.0062) * (0.35 + 0.65 * fl) * THREE.MathUtils.smoothstep(q, 0, 5), (_q, o) => { o[0] = 3.4; o[1] = 3.6; o[2] = 4.4; o[3] = fl })
      // (The wide glow fading out over the stroke's last stretch: cut by a ridge it ended in a hard edge.)
      const gn = decim(b.pts, BOLT_N, GDEC)
      this.bright.strip(gn, c.cam, GDEC, (_q, d) => Math.max(5, d * 0.04), (q, o) => { const ft = (1 - THREE.MathUtils.smoothstep(q, 12, 18)) * THREE.MathUtils.smoothstep(q, 0, 2.5); o[0] = 0.7 * ft; o[1] = 0.8 * ft; o[2] = 1.35 * ft; o[3] = fl * 0.75 * ft })
      // (Thicker, with a thin glow: a 1-px straight wire before — the art critic.)
      this.bright.strip(FORK_N, c.cam, b.fork, (q, d) => Math.max(0.9, d * 0.0048) * (1 - 0.6 * q / 24), (q, o) => { o[0] = 2.6; o[1] = 2.8; o[2] = 3.6; o[3] = fl * 0.9 * (1 - THREE.MathUtils.smoothstep(q, 12, 24)) })
      { const fn = decim(b.fork, FORK_N, GDEC); this.bright.strip(fn, c.cam, GDEC, (q, d) => Math.max(3, d * 0.02) * Math.max(0, 1 - q / 5.5), (_q, o) => { o[0] = 0.5; o[1] = 0.6; o[2] = 1; o[3] = fl * 0.45 }) }
      this.bright.strip(FORK_N, c.cam, b.fork2, (q, d) => Math.max(0.8, d * 0.0042) * (1 - 0.6 * q / 24), (q, o) => { o[0] = 2.4; o[1] = 2.6; o[2] = 3.4; o[3] = fl * 0.8 * (1 - THREE.MathUtils.smoothstep(q, 12, 24)) })
      { const fn = decim(b.fork2, FORK_N, GDEC); this.bright.strip(fn, c.cam, GDEC, (q, d) => Math.max(3, d * 0.018) * Math.max(0, 1 - q / 5.5), (_q, o) => { o[0] = 0.5; o[1] = 0.6; o[2] = 1; o[3] = fl * 0.4 }) }
      // (No glow sprite where it leaves the cloud — an orb at a branch tip; the murk's flash lights the base.)
    }
  }
  private strike(x: number, z: number, c: EventCtx): void {
    if (!this.replay) this.onSpawn?.(1, [x, z])
    if (this.bolts.length >= 4) this.bolts.shift()
    const gy = c.ground(x, z), top = this.cloudBase
    const pts = new Float32Array(19 * 3), fork = new Float32Array(7 * 3)
    // A jagged way down: wandering sideways more in the middle; a fork off its upper half.
    // (And three big jogs at the large scale: small kinks alone read as "a smooth, gently curved rope" — the art critic.)
    let px = x + (Math.random() - 0.5) * 900, pz = z + (Math.random() - 0.5) * 900
    const j1 = 3 + Math.floor(Math.random() * 3), j2 = 8 + Math.floor(Math.random() * 3), j3 = 12 + Math.floor(Math.random() * 3)
    for (let k = 0; k <= 18; k++) {
      const u = k / 18, y = top + (gy - top) * u
      if (k > 0 && k < 18) { const big = k === j1 || k === j2 || k === j3 ? 2.4 : 1; px += (Math.random() - 0.5) * 260 * big; pz += (Math.random() - 0.5) * 260 * big } else if (k === 18) { px = x; pz = z }
      // (Plus kinks of its own that the pull to the strike point doesn't shrink: by u² the last fifth straightened into
      //  "one smooth, straight diagonal — a laser beam" from 800 m, both critics.)
      const kj = k > 0 && k < 18 ? 150 * (1 - 0.5 * u) : 0
      pts.set([px + (x - px) * u * u + (Math.random() - 0.5) * kj, y, pz + (z - pz) * u * u + (Math.random() - 0.5) * kj], k * 3)
    }
    const f0 = 4 + Math.floor(Math.random() * 5), fa = Math.random() * 6.283
    let fx = pts[f0 * 3], fy = pts[f0 * 3 + 1], fz = pts[f0 * 3 + 2]
    // (Jogging side to side as it goes, as the main stroke: "a long, straight, thin wire" — the art critic.)
    for (let k = 0; k < 7; k++) { fork.set([fx, fy, fz], k * 3); const kk = k % 2 ? 1 : -1, jg = 60 + Math.random() * 120; fx += Math.cos(fa) * 80 + kk * jg * Math.sin(fa); fz += Math.sin(fa) * 80 - kk * jg * Math.cos(fa); fy -= 80 + Math.random() * 70 }
    // A second, shorter branch lower down (one fork read as "no branches" — the art critic).
    const fork2 = new Float32Array(7 * 3), f1 = 9 + Math.floor(Math.random() * 5), fa2 = fa + 2 + Math.random() * 2.3
    fx = pts[f1 * 3]; fy = pts[f1 * 3 + 1]; fz = pts[f1 * 3 + 2]
    // (Jagged and short — a long thin dead-straight wire before.)
    for (let k = 0; k < 7; k++) { fork2.set([fx, fy, fz], k * 3); const kk = k % 2 ? -1 : 1, jg = 60 + Math.random() * 110; fx += Math.cos(fa2) * 40 + kk * jg * Math.sin(fa2); fz += Math.sin(fa2) * 40 - kk * jg * Math.cos(fa2); fy -= 50 + Math.random() * 60 }
    this.bolts.push({ pts: boltSubdiv(pts, 150), fork: forkSubdiv(fork, 140), fork2: forkSubdiv(fork2, 110), t: 0.55 }); this.logImp(1, x, z); this.scorchAt(x, gy, z, 32, c, 1.0)
    // (Higher in the cloud, softer and wider: at the base and 1.4 it lit the nearest puff into "a hard white orb".)
    this.puffs.u.uPuffFlash.value.set(x, top + 1300, z, 0.75); this.puffs.u.uPuffFlashR.value = 6000
    // Where it lands: a burst of light and an afterglow, the thunder after it.
    // (Small and on the ground: big round bursts read as "white orbs floating in mid-air" — the art critic.)
    // (No burst sprite: even small it read as "a round white ball floating beside the strike point", a first viewer, three
    //  rounds — the land's flash and the scorch's brief heat mark the contact.)
    // (Small and brief: a big lasting one read as a round soft disc on the ground.)
    // (No lingering glow sprite at the foot: it hung as a stray orb beside the contact — the art critic. The burst, the
    //  scorch's brief heat and the land's flash mark it.)
    const d = Math.hypot(x - c.cam.x, z - c.cam.z); c.thunder(d, d < 1500, x, z)
    if (d < 1800) c.jolt(0.35 * (1 - d / 1800))
    c.impact(x, z)
    // (In three dimensions: 1.5 km up over a strike, the old flat test hurt you.)
    if (Math.hypot(x - c.me.x, Math.max(0, c.me.y - gy - 60), z - c.me.z) < 120) c.hurt(0.45)
  }
  private eruption(dt: number, fade: number, c: EventCtx): void {
    const gy = c.ground(this.x, this.z)
    const dv = Math.hypot(c.cam.x - this.x, c.cam.z - this.z)
    // Near it, in the ashfall: dark, close, rough air (it was clear air next to a volcano).
    { const ashK = (1 - THREE.MathUtils.smoothstep(dv, 1500, 6500)) * fade * (1 - THREE.MathUtils.smoothstep(c.cam.y - gy, 9000, 14000))
      // (The veil closes in the ashfall itself — within ~2.5 km: at 0.6 the sky showed blue over it, the user.)
      // (At least as thick as its own fog at the veil's 2.4 km: thinner, the day sky through it lit a haze paler than the
      //  fogged cliffs in front — "the brown cloud's lower edge traces the cliff outlines like a cut-out", a first viewer,
      //  every round.)
      const vk = Math.max((0.55 + 0.5 * (1 - THREE.MathUtils.smoothstep(dv, 2000, 3500))) * ashK, 1 - Math.exp(-2400 * 0.0028 * ashK))
      // (Brown-black ash, the veil the fog's own shade: neutral grey, and the near cliffs paler than the smoke behind
      //  them, it read as a cut-out backdrop — the art critic, a first viewer.)
      if (ashK > 0.001) { EV_U.uEvFog.value.set(0.075, 0.06, 0.05, 0.0028 * ashK); this.veilMat.uniforms.uC.value.setRGB(0.078, 0.0625, 0.052); this.veilMat.uniforms.uA.value = vk
        // (Toward the vent the ash stays thick out to the ashfall's rim; the column's puffs draw over the veil.)
        const dl = Math.max(1, dv); this.veilMat.uniforms.uIn.value.set((this.x - c.cam.x) / dl, (this.z - c.cam.z) / dl, 0.9 * fade * (1 - THREE.MathUtils.smoothstep(dv, 2200, 3000)) * (1 - THREE.MathUtils.smoothstep(c.cam.y - gy, 9000, 14000))) }
      else { EV_U.uEvFog.value.w = 0; this.veilMat.uniforms.uA.value = 0; this.veilMat.uniforms.uIn.value.z = 0 }
      const P = this.push; P.turb = Math.max(P.turb, 0.5 * ashK); P.drag += 0.05 * ashK
      { const Lt = this.light; Lt.sun = 1 - 0.6 * ashK; Lt.r = 0.42; Lt.g = 0.28; Lt.b = 0.2; Lt.k = 0.45 * ashK; Lt.env = 1 - 0.8 * ashK }
      // Over the vent: the heat — your hull takes it.
      // (A few hull points a second, nearer the hotter — through c.hurt it was 18 a tick: dead in ~22 s, the code critic.)
      { const dm = Math.hypot(c.me.x - this.x, c.me.z - this.z); if (dm < 700 && c.me.y - gy < 1500 && fade > 0.3) { this.heatT -= dt; if (this.heatT <= 0) { this.heatT = 1; c.scorch?.(Math.round(2 + 4 * (1 - dm / 700))) } } } }
    // The vent's light on the land round it, flickering (the ridges were flat grey cardboard — the art critic).
    { const fl = 0.85 + 0.15 * Math.sin(this.puffT * 7.3) * Math.sin(this.puffT * 2.1 + 1); EV_U.uEvGlow.value.set(this.x, gy + 250, this.z, 1.3 * fade * fl); EV_U.uEvGlowC.value.set(1.0, 0.45, 0.16, 1900) }
    // (Already standing when it's found: the column simulated on for a minute and a half, from its ground.)
    if (!this.ashWarm) { this.ashWarm = true; for (let k = 0; k < 180; k++) this.ashStep(0.5, 1, this.x, this.z, gy) }
    this.ashStep(dt, fade, this.x, this.z, gy)
    // A skirt of ash hugging the ground round the vent, lit from below, flickering (the column hovered over a fleck).
    // (Smaller and more, sunk into the ground with soft bottoms: one 1.1 km puff read as "a giant soft disc with a flat
    //  bottom edge" — the art critic.)
    for (let k = 0; k < (this.lite ? 10 : 18); k++) {
      const an = k * 2.399 + this.puffT * 0.02, rr = 420 + (k % 5) * 210, fl = 0.8 + 0.2 * Math.sin(this.puffT * 5 + k * 1.7)
      // (Dark ash, warm only on the inner ring's underside: lit orange at full it merged from ~2 km into a glowing wall
      //  half the view wide — "bright orange glow, not dark ashfall", the art critic; the user's blue-sky frames.)
      this.puffs.add(this.x + Math.cos(an) * rr, gy + 60 + (k % 3) * 70, this.z + Math.sin(an) * rr, 420 + (k % 5) * 110, 0.85 * fade, 0.5, (k % 4 === 0 ? 0.45 : 0.08) * fl, 2 + (k * 0.137) % 1)
    }
    for (const p of this.ash) {
      const u = p.age / p.life, a = Math.min(1, p.age / 4) * Math.min(1, (p.life - p.age) / 14) * fade * 0.92
      // (Lit from the vent only, fading within ~500 m: the whole column glowing read as a fog wall lit from inside.)
      const hy = p.y - gy, warm = Math.exp(-hy / 300) * 0.9
      // (A column of near-even width with a big cap: growing steadily with age it was a smooth funnel — a tornado.)
      this.puffs.add(p.x, p.y, p.z, p.s0 + 650 * (1 - Math.exp(-p.age / 18)) + 2400 * THREE.MathUtils.smoothstep(hy, 7000, 10500), a, 0.8 + p.seed * 0.4, warm, p.seed)
      void u
    }
    // Its rumble, felt from ~10 km.
    c.amb((1 - THREE.MathUtils.smoothstep(dv, 1200, 10000)) * 0.85 * fade, 0)
    // The vent's glow and a lava fountain, seen from far off — flickering clots thrown up out of it. (Gone within ~2 km: at
    // 800 m the old glow flooded the screen orange.)
    // (Dimmed in the ashfall itself: inside it read as bright orange glow, not dark ash — the art critic.)
    const nf = fade * Math.min(1, Math.max(0, (dv - 900) / 1800)) * (0.35 + 0.65 * THREE.MathUtils.smoothstep(dv, 3000, 7000))
    this.glows.add(this.x, gy + 120, this.z, Math.max(260, dv * 0.025), 3.4, 1.0, 0.25, nf)
    this.glows.add(this.x, gy + 220, this.z, Math.max(160, dv * 0.016), 4.6, 1.6, 0.3, nf * 0.8)
    // The fountain: glowing clots thrown up out of the vent on arcs, falling back (vertical hairlines read as nothing).
    this.clotT -= dt
    if (this.clotT <= 0 && fade > 0.3 && dv < 14000 && this.bombs.length < 52) {
      // (Fewer, bigger, brighter: many small ones read as a dotted line of beads.)
      this.clotT = 0.2 + Math.random() * 0.25
      const a = Math.random() * 6.283, sp = 160 + Math.random() * 200
      this.bombs.push({ p: new THREE.Vector3(this.x + Math.cos(a) * 60, gy + 120, this.z + Math.sin(a) * 60), v: new THREE.Vector3(Math.cos(a) * sp * 0.3, sp, Math.sin(a) * sp * 0.3), acc: 0, pts: new Float32Array(10 * 3), n: 0, sample: 0, clot: true })
    }
    // Ash falling past you: flakes as short lines on the wind and their fall, in a box round you, wrapping — catching the
    // light (as dark specks on the dark haze nothing fell — "no ash falls past the camera", the art critic).
    if (dv < 6500 && fade > 0.05) {
      // (A tighter box, more of them: two specks in a frame — "nearly invisible now".)
      const ak = (1 - THREE.MathUtils.smoothstep(dv, 1500, 6500)) * fade, AB = 120, AH = 90, nA = this.lite ? 90 : 190, tt = this.puffT
      this.ssK = ak
      for (let i = 0; i < nA; i++) {
        const h1 = hashI(i * 11 + 5), h2 = hashI(i * 19 + 9), h3 = hashI(i * 23 + 2), h4 = hashI(i * 31 + 7), fall = 18 + 14 * h4
        const ax = c.cam.x + ((((h1 * AB + this.ashLean.x * 16 * tt - c.cam.x) % AB) + AB) % AB) - AB / 2
        const az = c.cam.z + ((((h2 * AB + this.ashLean.y * 16 * tt - c.cam.z) % AB) + AB) % AB) - AB / 2
        const ay = c.cam.y + ((((h3 * AH - fall * tt - c.cam.y) % AH) + AH) % AH) - AH / 2
        const ex = Math.min(1, (AB / 2 - Math.abs(ax - c.cam.x)) / 30) * Math.min(1, (AB / 2 - Math.abs(az - c.cam.z)) / 30) * Math.min(1, (AH / 2 - Math.abs(ay - c.cam.y)) / 25)
        if (ex <= 0) continue
        const dn = Math.hypot(ax - c.cam.x, ay - c.cam.y, az - c.cam.z), Ls = 2.5 + 3 * h1, P2 = this.ssPts
        P2[0] = ax; P2[1] = ay; P2[2] = az; P2[3] = ax - this.ashLean.x * 16 / fall * Ls; P2[4] = ay + Ls; P2[5] = az - this.ashLean.y * 16 / fall * Ls
        // (Dark, small and short — pale grey sticks read as sleet, the art critic — and every ninth an ember.)
        if (i % 9 === 0) { this.glows.add(ax, ay, az, Math.max(0.5, dn * 0.005), 3.2, 1.1, 0.25, 0.7 * ex * ak * THREE.MathUtils.smoothstep(dn, 12, 35)); continue }
        P2[3] = ax + (P2[3] - ax) * 0.45; P2[4] = ay + (P2[4] - ay) * 0.45; P2[5] = az + (P2[5] - az) * 0.45
        this.ssLt = i % 3 === 0 ? 0.55 : 0.8; this.ssA = 0.85 * ex * THREE.MathUtils.smoothstep(dn, 8, 22)
        this.ribbons.strip(2, c.cam, P2, this.ashW, this.ashC)
      }
    }
    if (dv < 6500) {
      this.ashFall += dt * 140 * (1 - dv / 6500) * this.fx.smoke.density
      for (; this.ashFall >= 1; this.ashFall--) {
        const e = resetE(), a = Math.random() * 6.283, r = 20 + Math.random() * 160
        e.x = c.cam.x + Math.cos(a) * r; e.y = c.cam.y + 30 + Math.random() * 80; e.z = c.cam.z + Math.sin(a) * r
        e.vx = 6; e.vy = -22; e.vz = 3; e.life = 2.5; e.size0 = 1.5; e.size1 = 2.5; e.r = 0.06; e.g = 0.055; e.b = 0.05; e.a = 0.7; e.drag = 0
        this.fx.smoke.emit(e)
      }
    }
    // Up close: ash puffs climbing round you (the plume's a picture; near, it wants volume).
    if (dv < 7000) {
      this.ashAcc += dt * 9 * fade * this.fx.smoke.density
      while (this.ashAcc >= 1) {
        this.ashAcc--
        // (Spread wider and overlapping: in a narrow stream they stacked into "beads on a string".)
        const e = resetE(), a = Math.random() * 6.283, r = Math.random() * 440
        // (Born higher: low, the biggest cut into the ground in a flat bottom edge — "the smooth wall with a flat bottom".)
        e.x = this.x + Math.cos(a) * r; e.y = gy + 220 + Math.random() * 500; e.z = this.z + Math.sin(a) * r
        e.vx = Math.cos(a) * 25; e.vz = Math.sin(a) * 25; e.vy = 180 + Math.random() * 140
        // (Smaller and more: at up to 1.4 km one read as "one smooth orange-brown mass over the left half".)
        e.life = 12 + Math.random() * 8; e.size0 = 120 + Math.random() * 140; e.size1 = 520 + Math.random() * 380
        const k = 0.022 + Math.random() * 0.016; e.r = k * 1.4; e.g = k; e.b = k * 0.8; e.a = 0.8; e.drag = 0.2; e.grav = -2
        // (Darker and browner: at k 0.05–0.09, grey, they stood as "pale grey bubbles over the dark brown" — the art critic.)
        this.fx.smoke.emit(e)
      }
    }
    // Lightning in the ash.
    this.innerT -= dt
    if (this.innerT <= 0 && fade > 0.5) {
      this.innerT = 0.8 + Math.random() * 2.2
      const h = 3000 + Math.random() * 6000, a = Math.random() * 6.283, r = 300 + Math.random() * 900 * (h / 6000)
      this.innerBolt(this.x + Math.cos(a) * r, this.z + Math.sin(a) * r, gy + h, c)
      // (A short one in the cloud, not to the ground: its foot raised.)
      const b = this.bolts[this.bolts.length - 1]; for (let k = 0; k < BOLT_N; k++) b.pts[k * 3 + 1] = gy + h - (k / (BOLT_N - 1)) * Math.min(h - 400, 1800 + Math.random() * 1200)
    }
    this.bolts2(dt, c)
    // Lava bombs flung out: glowing heads with dark smoke behind, landing as blasts.
    // On the schedule (the same bombs on every machine of a party), each set off at its own moment within the frame.
    while (this.age >= this.nextB) {
      const n = this.bN, t0 = this.nextB, a = sched(this.index, 2, n, 1) * 6.283, sp = 300 + sched(this.index, 2, n, 2) * 500
      this.nextB += bombGap(this.index, ++this.bN)
      if (fade <= 0.3 || this.replay) continue
      const b: LavaBomb = { p: new THREE.Vector3(this.x, gy + 150, this.z), v: new THREE.Vector3(Math.cos(a) * sp * 0.5, sp, Math.sin(a) * sp * 0.5), acc: 0, pts: new Float32Array(10 * 3), n: 0, sample: 0 }
      const late = this.age - t0; b.p.addScaledVector(b.v, late); b.p.y -= 30 * late * late; b.v.y -= 60 * late
      this.bombs.push(b); this.onSpawn?.(2, [b.p.x, b.p.y, b.p.z, b.v.x, b.v.y, b.v.z])
    }
    for (let k = this.bombs.length - 1; k >= 0; k--) {
      const b = this.bombs[k]
      b.v.y -= 60 * dt; b.p.addScaledVector(b.v, dt)
      const d = b.p.distanceTo(c.cam)
      // (A floor of a few metres, faded near the lens: a 30–45 m floor made one passing close a white-hot blob.)
      // (Dimmer: passing a few hundred metres off, a bright round glow bloomed into a white spot by the craft.)
      this.glows.add(b.p.x, b.p.y, b.p.z, Math.max(2, d * (b.clot ? 0.013 : 0.009)), 2.6, 0.95, 0.22, THREE.MathUtils.smoothstep(d, 200, 700))
      // Its streak: a glowing trail along its arc (round dots alone hovered like fireflies — the critic).
      b.sample -= dt
      if (b.sample <= 0) { b.sample = 0.07; b.pts.copyWithin(3, 0, 27); b.n = Math.min(10, b.n + 1) }
      b.pts[0] = b.p.x; b.pts[1] = b.p.y; b.pts[2] = b.p.z
      if (b.n > 1) this.bright.strip(b.n, c.cam, b.pts, (q, dd) => Math.max(6, dd * 0.004) * (1 - 0.7 * q / (b.n - 1)), (q, o) => { const u = 1 - q / (b.n - 1); o[0] = 4.2 * u; o[1] = 1.4 * u; o[2] = 0.3 * u; o[3] = u })
      // Its smoke: by the distance it flies, overlapping along its path, so a trail, not beads (18 a second at 300–800 m/s
      // fell 20–40 m apart: "evenly spaced dots on straight diagonals, like tracer dashes" — the art critic).
      if (d < 5000 && !b.clot) {
        // (22 m apart with puffs 40 m across and growing: overlapping, and about as many as the old beads — ~29 bombs fly.)
        const sp = b.v.length(), gap = (this.lite ? 36 : 22) / Math.max(0.35, this.fx.smoke.density)
        b.acc += sp * dt / gap
        let q = 0
        while (b.acc >= 1 && q < 40) {
          b.acc--; q++
          const back = b.acc * gap / Math.max(1, sp)
          const e = resetE(); e.x = b.p.x - b.v.x * back; e.y = b.p.y - b.v.y * back; e.z = b.p.z - b.v.z * back; e.life = 1.6 + Math.random() * 0.8; e.size0 = 40; e.size1 = 150
          e.r = 0.06; e.g = 0.045; e.b = 0.036; e.a = 0.32; e.drag = 1; e.grav = -4
          this.fx.smoke.emit(e)
        }
        b.acc = Math.min(b.acc, 1)
      }
      const g = c.ground(b.p.x, b.p.z)
      if (b.p.y <= g + 3 && b.clot) { this.bombs.splice(k, 1); continue }
      if (b.p.y <= g + 3) {
        if (b.v.y < -1) b.p.addScaledVector(b.v, Math.min(dt, (b.p.y - g - 3) / b.v.y))
        if (d < 6000) this.bw.blast(b.p.x, g + 2, b.p.z, 0.25 + Math.random() * 0.15, b.v.x, b.v.z)
        c.boom(d, 1.2, b.p.x, b.p.z); c.impact(b.p.x, b.p.z); this.logImp(2, b.p.x, b.p.z)  // (No scorch for lava bombs: landing every ~0.45 s by the vent they kept all eight slots full, and every ground pixel
        //  then ran the full mark loop — the eruption's LOW frame 260 → 412 ms. The lava field is burnt ground already.)
        this.shock(b.p.x, b.p.z, 500, 90, c)
        if (Math.hypot(b.p.x - c.me.x, g - c.me.y, b.p.z - c.me.z) < 200) c.hurt(0.5)
        this.bombs.splice(k, 1)
      }
    }
  }
  /** The eruption's column: puffs born at the vent, climbing fast then slower (to ~11 km), growing, spreading into an
   *  umbrella at the top and drifting on the wind. */
  private ashStep(dt: number, fade: number, cx: number, cz: number, gy: number): void {
    this.ashSpawn += dt * 2.6 * Math.max(0.2, fade)
    while (this.ashSpawn >= 1 && this.ash.length < (this.lite ? 180 : 300)) {
      this.ashSpawn--
      const R = Math.random, a = R() * 6.283
      // (Uneven: some burst up faster and wider, some lag — a smooth even stream read as a vortex.)
      const burst = R() < 0.25 ? 1.35 : 1
      // (Thrown out sideways as well as up, and of all sizes: even births stacked into a column of beads.)
      // (From a vent ~40% of the column's width: births from a point narrowed it to a funnel's tip — the critic.)
      const side = 20 + 90 * R() * R()
      this.ash.push({ x: cx + Math.cos(a) * 550 * Math.sqrt(R()), y: gy + 120 + R() * 400, z: cz + Math.sin(a) * 550 * Math.sqrt(R()), vx: Math.cos(a) * side, vy: (170 + R() * 190) * burst, vz: Math.sin(a) * side, s0: (330 + Math.pow(R(), 0.8) * 1500) * burst, age: 0, life: 80 + R() * 30, seed: R() })
    }
    const k = Math.exp(-0.022 * dt)
    for (let i = this.ash.length - 1; i >= 0; i--) {
      const p = this.ash[i]
      p.age += dt
      if (p.age > p.life) { this.ash.splice(i, 1); continue }
      p.vy *= k
      // The umbrella: out from the column once it's high, slowing.
      const hy = p.y - gy, spread = THREE.MathUtils.smoothstep(hy, 7000, 10000)
      const ox = p.x - cx, oz = p.z - cz, ol = Math.hypot(ox, oz) || 1
      // The wind leans it more the higher it goes.
      const wind = 45 * (hy / 10000)
      p.vx += ((ox / ol) * 150 * spread + this.ashLean.x * wind - p.vx) * Math.min(1, dt * 0.3)
      p.vz += ((oz / ol) * 150 * spread + this.ashLean.y * wind - p.vz) * Math.min(1, dt * 0.3)
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt
    }
  }
  private auroraStorm(dt: number, fade: number, c: EventCtx): void {
    this.auroraMat.uniforms.uT.value += dt; this.auroraMat.uniforms.uA.value = fade
    // Under it, night: the sky to navy and stars, the sun gone, the far snow into the dark — from ~4 km outside its rim
    // to full ~3 km in. (A daytime sky over it, from inside the same as from 8 km out: "a sky decal".)
    const ed = this.edgeDist(c.cam.x, c.cam.z), dk = (1 - THREE.MathUtils.smoothstep(ed, 0, 4000)) * fade
    // (Dusk toward it from ~12 km out, and its curtains faint where the sky behind is day: hanging in a bright day sky from
    //  8 km off — "aurora can't be seen in daylight", the art critic.)
    const dkW = (1 - THREE.MathUtils.smoothstep(ed, 0, 12000)) * fade
    this.auroraMat.uniforms.uA.value = fade * (0.1 + 0.9 * Math.max(dk, dkW * dkW))
    this.veilMat.uniforms.uC.value.setRGB(0.03, 0.045, 0.075); this.veilMat.uniforms.uA.value = 0; this.veilMat.uniforms.uIn.value.z = 0
    this.veilMat.uniforms.uSky.value = Math.max(0.98 * dk, 0.7 * dkW); this.veilMat.uniforms.uT.value = this.auroraMat.uniforms.uT.value
    EV_U.uEvFog.value.set(0.03, 0.042, 0.07, 0.00016 * dk)
    // The land under it in its night (the terrain takes no sun scale outside three worlds; its event shade does): full to
    // ~16 km from its middle, gone by 30 — from far off a dark country under the curtains.
    EV_U.uEvShade.value.set(this.x, this.z, 30000, 0.62 * fade); EV_U.uEvBase.value = 1e9
    // Its green on the snow and ice, pulsing with it (nothing on the ground showed it was lit — the critic).
    EV_U.uEvTint.value.set(0.25, 1.0, 0.55, (0.14 + 0.3 * dk) * fade * (0.8 + 0.2 * Math.sin(this.auroraMat.uniforms.uT.value * 0.7)))
    // Its green on the craft too (the hull stayed white under a sky-filling aurora — the art critic); the sun down.
    // (Not a black silhouette: at a seventh of the sun and a dim green the craft went near black — its light the curtains'.)
    { const Lt = this.light; Lt.sun = 1 - 0.72 * dk; Lt.r = 0.3; Lt.g = 0.9; Lt.b = 0.62; Lt.k = 0.35 * fade + 0.55 * dk; Lt.env = 1 - 0.65 * dk }
    // (Inside the far plane: at 60-74 km up the camera's 60 km far plane clipped all of it at a level view — the code
    //  critic; POLAR SHELF's own sky aurora had hidden it.)
    // (Drifting and turning slowly, each on its own beat — fixed they read as a backdrop painted on the sky.)
    const tA = this.auroraMat.uniforms.uT.value
    // (Spread over it, ~14 km about its middle, so from anywhere in it some hang in view, not all straight overhead.)
    // (Hems lower, 5–8 km, spread wider: from inside every curtain hung above the frame — "inside shows the least aurora".)
    EV_U.uEvAurT.value = tA
    this.aurora.forEach((m, k) => { m.position.set(this.x + (k - 2) * 8500 + Math.sin(tA * 0.021 + k * 1.7) * 2000, 5000 + (k % 3) * 1500 + Math.sin(tA * 0.033 + k) * 400, this.z + ((k * 3) % 5 - 2) * 8500 + Math.cos(tA * 0.017 + k * 2.3) * 1800); m.rotation.y = 0.3 + k * 0.28 + Math.sin(tA * 0.012 + k) * 0.25
      // (Its line on the land for the terrain's green: under it brightest — x 1e9 when hidden on LOW.)
      const ry = m.rotation.y; EV_U.uEvAurL.value[k].set(m.visible ? m.position.x : 1e9, m.position.z, Math.cos(ry), -Math.sin(ry)) })
  }

  /** How far from `p` to the event's edge (m): the sandstorm's front line, a storm's or a shower's rim; 0 inside. (To its
   *  centre, the chip read 2 km while you were in it — the art critic.) */
  edgeDist(px: number, pz: number): number {
    const dx = px - this.x, dz = pz - this.z
    if (this.kind === 'sandstorm') {
      // Ahead of the front: to it; in the dust band behind it: in it; past that, back to its dust.
      const across = dx * this.wallDir.x + dz * this.wallDir.y, along = Math.abs(-dx * this.wallDir.y + dz * this.wallDir.x), rel = across + (along * along) / 450000
      const a = rel > 0 ? rel : rel < -3500 ? -rel - 3500 : 0
      return Math.max(0, Math.hypot(a, Math.max(0, along - 30000)))
    }
    // (An eruption's: its ashfall — at the vent's 600 m you were in thick dark ash and the chip read 1.2 km away.)
    const R = this.kind === 'lightning' ? 6000 : this.kind === 'meteors' ? 12000 : this.kind === 'eruption' ? 2200 : 20000
    return Math.max(0, Math.hypot(dx, dz) - R)
  }
  private lastT = 0
  /** FREE ROAM's world shift. */
  shift(dx: number, dz: number): void {
    this.x += dx; this.z += dz
    for (const q of this.scorch) { q.x += dx; q.z += dz }
    for (const m of this.meteors) { m.head.x += dx; m.head.z += dz; for (let q = 0; q < TRAIL; q++) { m.pts[q * 3] += dx; m.pts[q * 3 + 2] += dz } }
    for (const b of this.bombs) { b.p.x += dx; b.p.z += dz; for (let q = 0; q < b.pts.length; q += 3) { b.pts[q] += dx; b.pts[q + 2] += dz } }
    for (const b of this.blasts) { b.x += dx; b.z += dz }
    for (const a of this.after) { a.x += dx; a.z += dz }
    for (const p of this.ash) { p.x += dx; p.z += dz }
    for (const b of this.bolts) for (const A of [b.pts, b.fork]) for (let q = 0; q < A.length; q += 3) { A[q] += dx; A[q + 2] += dz }
  }
}
