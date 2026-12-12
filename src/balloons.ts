// DAWN BALLOONS (docs/BALLOONS.md): the valley's hot-air balloons — envelopes 80–150 m tall in bright dyes and patterns,
// baskets on cables under them, burners — standing on the meadows at the start and lifting through the race, in flights.
// Where each is is a function of the race clock (its launch time, its rise, its drift), so savestates, replays and the
// solver agree. The ones standing near the line are solid until they have lifted clear (a World.near hook, racing only)
// and known to the AI (course.rocks, race.ts).
import * as THREE from 'three'
import { bvLineX, bvLitK, bvRise, groundH, MOUND_U, SKY_GLSL, SUN_DIR, WORLD_FADE } from './terrain'
import { patchStandard } from './shaders'
import type { Obstacle } from './world'

const rngOf = (seed: number) => { let s = seed * 69621 + 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }

export interface Balloon {
  x: number; z: number
  /** Envelope height (m) and its widest radius. */
  h: number; r: number
  /** When it lifts (race clock, s), how fast (m/s at first), its drift (m/s). */
  t0: number; rise: number; vx: number; vz: number
  /** Its dyes (the second the pattern's) and its pattern (0 gores, 1 crown and band, 2 stripes, 3 zigzag). */
  col: [number, number, number]; col2: [number, number, number]; pat: number
  /** Standing near the line: solid until lifted clear. */
  near: boolean
}

/** Its basket's height over the ground at `clock` (m): on the ground till it lifts, then rising, faster as it climbs,
 *  to 1.2 km at most. */
export function liftAt(b: Balloon, clock: number): number { const t = Math.max(0, clock - b.t0); return Math.min(1200, b.rise * t + 0.22 * t * t) }
/** When its basket is ~9 m up — clear of a craft riding under it (s). */
export function clearAt(b: Balloon): number { const a = 0.22, c = -9; return b.t0 + (-b.rise + Math.sqrt(b.rise * b.rise - 4 * a * c)) / (2 * a) }

// (Saturated: the white read as dull grey against the cloud, the red as salmon — crimson and gold for them; white rare.)
const DYES: [number, number, number][] = [[0.82, 0.07, 0.1], [1, 0.48, 0.06], [1, 0.8, 0.1], [0.12, 0.36, 0.9], [0.5, 0.16, 0.74], [0.16, 0.66, 0.28], [0.95, 0.2, 0.55], [0.08, 0.62, 0.68], [0.78, 0.06, 0.12], [1, 0.7, 0.08]]
const WHITE: [number, number, number] = [0.96, 0.94, 0.9]

/** Where the envelope sits over its basket (×h): a gap for the burner and the cables (flush, the basket read as a black
 *  dot jammed against the mouth — the art critic). */
const MOUTH = 0.16
/** The envelope's radius at height fraction t (0 its mouth … 1 its crown), its widest 0.5 — envelopeGeometry's profile. */
const ENV_PROF: [number, number][] = [[0, 0.13], [0.15, 0.22], [0.35, 0.38], [0.55, 0.47], [0.7, 0.5], [0.82, 0.47], [0.92, 0.35], [0.98, 0.18], [1, 0.02]]
function envR(t: number): number {
  if (t <= 0) return ENV_PROF[0][1]
  for (let i = 1; i < ENV_PROF.length; i++) if (t <= ENV_PROF[i][0]) { const [t0, r0] = ENV_PROF[i - 1], [t1, r1] = ENV_PROF[i]; return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0) }
  return 0.02
}

/** The field, deterministic from the seed:
 *  - at the grid, eight on the meadows 450–1,500 m off the line — half lifting in the count and the first seconds (the
 *    only time the field is slow enough to see it), the rest standing, burners pulsing;
 *  - through the launch field (12–30 km) pairs standing either side of the line, 420–650 m out, so the line threads
 *    between two envelopes (at 150–450 m the rivals flew into one and six piled up behind it);
 *  - over the line and across the valley, flights of 6–14 sharing a drift, stepped up a rising diagonal — the lowest in
 *    the mist, the highest in the light (an even scatter read as wallpaper); their baskets ≥90 m over the line (lower, one
 *    passing over the lens was smeared into a bar by the speed blur). Up the climb at heights above the plain, so you
 *    climb past them — beside and below you by the crest;
 *  - past the crest a flight of ~40 in the light, level with it and below: the valley beyond full of balloons. */
export function layoutBalloons(seed: number): Balloon[] {
  const r = rngOf(seed), out: Balloon[] = []
  const pick = (): [number, number, number] => (r() < 0.06 ? WHITE : DYES[Math.floor(r() * DYES.length)])
  const look = () => { const col = pick(); let col2 = pick(); if (col2 === col) col2 = r() < 0.5 ? WHITE : DYES[(DYES.indexOf(col) + 3) % DYES.length]; return { col, col2, pat: Math.floor(r() * 4) } }
  // (Fewer and bigger — the user, 2026-12-12: "too many and too small balloons": ~510 of 80–150 m read as confetti.
  //  The flights' at twice the size and a third the number, their spacing grown with them; the ones standing by the
  //  line a third bigger, set out by what they grew, so the gaps the field weaves through stay as they were.)
  const size = (k = 1) => { const h = (80 + r() * 70) * k; return { h, r: h * 0.5 } }
  const NEAR_K = 1.35, FAR_K = 2.4, SP = 2
  // Out by the radius it grew (a standing one's near edge stays where it was).
  const out_ = (lat: number, sz: { r: number }) => lat + Math.sign(lat) * (sz.r - sz.r / NEAR_K)
  // (The leader passes z at about z / 2.8 km/s + 2 s.)
  const pass = (z: number) => 2 + z / 2800
  const riseFor = (want: number, rise: number) => (-rise + Math.sqrt(rise * rise + 4 * 0.22 * Math.max(0, want))) / (2 * 0.22)
  // The grid's launch field.
  for (let i = 0; i < 8; i++) {
    const z = 600 + i * 700 + r() * 400, lat0 = (i % 2 ? -1 : 1) * (450 + r() * 1050), sz = size(NEAR_K), lat = out_(lat0, sz)
    out.push({ x: bvLineX(z) + lat, z, ...sz, t0: i % 3 === 0 ? -4 + r() * 6 : 8 + r() * 30, rise: 1.5 + r() * 1.5, vx: 0.5, vz: 0.3, ...look(), near: Math.abs(lat0) < 700 })
  }
  // The launch field's pairs.
  // (Every other pair in to 230–300 m, inside reach of the field's lanes: at 420–650 m there was nothing to weave — the
  //  nearest any racer came to a solid balloon was 346 m — the code critic, round 2.)
  let pi = 0
  for (let z = 12500; z < 30000; z += 2000 + r() * 800) {
    const close = pi++ % 2 === 1
    for (const side of [-1, 1]) {
      const zz = z + (r() - 0.5) * 300, sz0 = side * (close ? 230 + r() * 70 : 420 + r() * 230), sz = size(NEAR_K), lat = out_(sz0, sz)
      out.push({ x: bvLineX(zz) + lat, z: zz, ...sz, t0: pass(zz) - 0.6 + r() * 2.4, rise: 3 + r() * 2, vx: 0, vz: 0, ...look(), near: true })
    }
  }
  // The flights.
  let count = 0
  while (count < 120) {
    const zc = 3000 + r() * 58000, wide = r(), side = r() < 0.5 ? -1 : 1
    const latc = side * (wide < 0.5 ? r() * 450 : 700 + r() * 2400)
    const n = 6 + Math.floor(r() * 9), vx = 2 + r() * 3, vz = 1 + r() * 2, diag = r() < 0.5 ? -1 : 1, stepH = (25 + r() * 35) * SP
    const base = (10 + r() * 120) * 1.5
    for (let k = 0; k < n; k++) {
      const z = zc + (k - n / 2) * (90 + r() * 70) * SP, lat = latc + diag * (k - n / 2) * (60 + r() * 80) * SP
      const over = Math.abs(lat) < 400
      // How high its basket is (over the ground) when the leader passes.
      let want = base + k * stepH + r() * 20
      if (z > 44000) want = (over ? 0 : -bvRise(z)) + 150 + r() * 370 // (up the climb: by the plain, so you climb past them)
      want = Math.max(want, over ? 150 : 40)
      const rise = 2.5 + r() * 3
      out.push({ x: bvLineX(z) + lat, z, ...size(FAR_K), t0: pass(z) - riseFor(want, rise), rise, vx, vz, ...look(), near: false })
    }
    count += n
  }
  // The payoff past the crest: in the light, level with the crest and below it.
  // (Below the crest's eye line — baskets 20–110 m over the plain beyond, ~150 m under the crest — and more of them:
  //  level with it, the payoff was a thin row on the horizon — the art critic, round 2.)
  for (let i = 0; i < 18; i++) {
    const z = 61000 + r() * 11000, lat = (r() < 0.5 ? -1 : 1) * (500 + r() * 3500), x = bvLineX(z) + lat
    const want = 20 + r() * 90, rise = 1.5 + r() * 1.5
    out.push({ x, z, ...size(FAR_K), t0: pass(z) - riseFor(want, rise), rise, vx: 2, vz: 1.5, ...look(), near: false })
  }
  for (let i = 0; i < 10; i++) {
    const z = 61000 + r() * 9000, lat = (r() < 0.5 ? -1 : 1) * (300 + r() * 2700), x = bvLineX(z) + lat
    const want = 20 + r() * 90, rise = 1.5 + r() * 1.5
    out.push({ x, z, ...size(FAR_K), t0: pass(z) - riseFor(want, rise), rise, vx: 2, vz: 1.5, ...look(), near: false })
  }
  // Up the climb a flight beside you (52–60 km, 250–900 m out — in the race's view, outside the field's lanes), baskets
  // 20–160 m over the slope as you pass: you rise past them, level with you and then below by the crest (ahead and above
  // the whole climb, they were only seen by turning 60°).
  for (let i = 0; i < 20; i++) {
    const z = 52000 + r() * 8000, lat = (r() < 0.5 ? -1 : 1) * (330 + r() * 650), x = bvLineX(z) + lat
    const want = 20 + r() * 140, rise = 1.5 + r() * 2
    out.push({ x, z, ...size(1.6), t0: pass(z) - riseFor(want, rise), rise, vx: 1.5, vz: 1, ...look(), near: false })
  }
  return out
}

/** An envelope of unit height (y 0 its mouth … 1 its crown), its widest radius 0.5: 16 gores, smooth (normals of the
 *  surface of revolution — face normals faceted it), more rows round the shoulder and the crown. Per vertex: aGore (the
 *  gore's index) and aU (across it, 0 … 1) for the patterns. */
function envelopeGeometry(): THREE.BufferGeometry {
  const G = 16
  // (14 rows, one quad a gore: 18 rows of two a gore were 500k triangles over the field — LOW +0.2 ms.)
  const T = [0, 0.1, 0.22, 0.34, 0.46, 0.58, 0.68, 0.76, 0.83, 0.88, 0.92, 0.95, 0.98, 1]
  const prof: [number, number][] = [[0, 0.13], [0.15, 0.22], [0.35, 0.38], [0.55, 0.47], [0.7, 0.5], [0.82, 0.47], [0.92, 0.35], [0.98, 0.18], [1, 0.02]]
  const lin = (t: number) => { for (let i = 1; i < prof.length; i++) if (t <= prof[i][0]) { const [t0, r0] = prof[i - 1], [t1, r1] = prof[i]; return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0) } return 0.02 }
  // (Smoothed: the polyline's corners showed as rings.)
  const rad = (t: number) => (lin(t - 0.03) + 2 * lin(t) + lin(t + 0.03)) / 4
  const drad = (t: number) => (rad(Math.min(1, t + 0.005)) - rad(Math.max(0, t - 0.005))) / (Math.min(1, t + 0.005) - Math.max(0, t - 0.005))
  const pos: number[] = [], nrm: number[] = [], gore: number[] = [], uu: number[] = []
  for (let j = 0; j < T.length - 1; j++)
    for (let g = 0; g < G; g++) {
      const t0 = T[j], t1 = T[j + 1], a0 = (g / G) * Math.PI * 2, a1 = ((g + 1) / G) * Math.PI * 2
      const v = (t: number, a: number, u: number) => {
        const rr = rad(t), aa = a
        return { p: [Math.cos(aa) * rr, t, Math.sin(aa) * rr], n: new THREE.Vector3(Math.cos(aa), -drad(t), Math.sin(aa)).normalize(), u }
      }
      const q = [v(t0, a0, 0), v(t1, a0, 0), v(t0, a1, 1), v(t1, a1, 1)]
      for (const k of [0, 1, 2, 2, 1, 3]) { pos.push(...q[k].p); nrm.push(q[k].n.x, q[k].n.y, q[k].n.z); gore.push(g); uu.push(q[k].u) }
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  geo.setAttribute('aGore', new THREE.Float32BufferAttribute(gore, 1))
  geo.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1))
  geo.computeBoundingSphere()
  return geo
}

/** The cables: four lines (each two crossed thin quads, seen from any side) from the basket's top corners to the mouth's
 *  rim, in the balloon's unit frame (×h; its basket's floor at 0). */
function cableGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], W = 0.0025
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const a = new THREE.Vector3(sx * 0.03, 0.08, sz * 0.03), b = new THREE.Vector3(sx * 0.092, MOUTH, sz * 0.092)
    for (const side of [new THREE.Vector3(W, 0, 0), new THREE.Vector3(0, 0, W)]) {
      const p = [a.clone().sub(side), a.clone().add(side), b.clone().sub(side), b.clone().add(side)]
      for (const k of [0, 1, 2, 2, 1, 3]) pos.push(p[k].x, p[k].y, p[k].z)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.computeVertexNormals()
  return g
}

/** The envelopes' material: the world's light, their dyes and patterns (the gores' contrast fading with distance — far,
 *  they shimmered), and what makes a balloon at dawn: the low sun glowing through the fabric when it's behind it (lit, by
 *  where the balloon is: the ridge's shadow), the burner's glow in its throat (each its own blasts), a little of its own
 *  colour in its shade. */
export function envelopeMaterial(uTime: { value: number }, uCamK: { value: number }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75, metalness: 0, side: THREE.DoubleSide })
  patchStandard(m, { shadow: true })
  const prev = m.onBeforeCompile
  const sd = new THREE.Vector3(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).normalize()
  m.onBeforeCompile = (sh, rd) => {
    prev.call(m, sh, rd)
    sh.uniforms.uBvT = uTime
    sh.uniforms.uBvCamK = uCamK
    sh.uniforms.uBvSun = { value: sd }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float aGore; attribute float aU; attribute vec3 aDye2; attribute float aPat; attribute float aLit; attribute float aSeed;
varying float vGore; varying float vU; varying float vLy; varying vec3 vDye2; varying float vPat; varying float vLit; varying float vSeed;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
vGore = aGore; vU = aU; vLy = position.y; vDye2 = aDye2; vPat = aPat; vLit = aLit; vSeed = aSeed;`)
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform float uBvT; uniform float uBvCamK; uniform vec3 uBvSun;
varying float vGore; varying float vU; varying float vLy; varying vec3 vDye2; varying float vPat; varying float vLit; varying float vSeed;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
{
  float m = 0.0;
  if (vPat < 0.5) m = mod(vGore, 2.0);
  else if (vPat < 1.5) m = max(step(0.86, vLy), step(abs(vLy - 0.62), 0.05));
  else if (vPat < 2.5) m = step(0.5, fract(vLy * 4.0)) * step(0.25, vLy);
  else m = step(abs(vLy - 0.6 - 0.12 * (abs(vU - 0.5) * 2.0 - 0.5)), 0.07);
  float far = smoothstep(2500.0, 7000.0, length(vViewPosition));
  m = mix(m, 0.4, far);
  diffuseColor.rgb = mix(diffuseColor.rgb, vDye2, m);
  // (Seams: a shade darker where the gores meet.)
  // (Clamped: vU strays past 0–1 at the seam, and the sixth power of it made colours far past 1 — white blobs bloomed
  //  near the sun and single-pixel sparkles over every distant flight on HIGH — the art critic, round 2.)
  diffuseColor.rgb *= 1.0 - 0.18 * (1.0 - far) * pow(min(abs(vU - 0.5) * 2.0, 1.0), 6.0);
}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
// (The sun as it is where the balloon is: the directional light carries the camera's share.)
{ float k = (0.34 + 0.66 * vLit) / max(uBvCamK, 0.05); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
{
  // A little of its own dye in its shade (fabric in a bright sky), the sun through it from behind, the burner's glow.
  totalEmissiveRadiance += diffuseColor.rgb * 0.15;
  vec3 sunV = normalize((viewMatrix * vec4(uBvSun, 0.0)).xyz);
  // (0.35, a tighter cone: at 0.8 the backlit ones bloomed into white bulbs.)
  float bl = pow(max(dot(normalize(-vViewPosition), sunV), 0.0), 6.0);
  totalEmissiveRadiance += diffuseColor.rgb * diffuseColor.rgb * vec3(2.4, 1.75, 1.15) * bl * 0.35 * vLit;
  float burn = 0.25 + 0.75 * smoothstep(0.82, 0.95, sin(uBvT * (0.7 + vSeed) + vSeed * 40.0));
  totalEmissiveRadiance += vec3(1.0, 0.55, 0.18) * diffuseColor.rgb * 2.0 * burn * (1.0 - smoothstep(0.0, 0.55, vLy)) * (0.5 + 0.5 * (1.0 - vLit));
}`)
  }
  m.customProgramCacheKey = () => 'balloon-envelope-2'
  return m
}

const _s = new THREE.Vector3()

/** The balloons as drawn: envelopes (lit, their dyes and patterns), baskets, cables, burner flames (glowing at dawn,
 *  flaring now and then). */
export class BalloonsView {
  private readonly env: THREE.InstancedMesh
  private readonly bask: THREE.InstancedMesh
  private readonly cab: THREE.InstancedMesh
  private readonly flame: THREE.InstancedMesh
  private readonly fmat: THREE.ShaderMaterial
  private readonly lit: THREE.InstancedBufferAttribute
  private readonly dye2: THREE.InstancedBufferAttribute
  private readonly pat: THREE.InstancedBufferAttribute
  private readonly seed: THREE.InstancedBufferAttribute
  private readonly m = new THREE.Matrix4()
  readonly uTime = { value: 0 }
  readonly uCamK = { value: 1 }
  constructor(scene: THREE.Scene, readonly list: Balloon[], baskMat: THREE.Material) {
    const N = list.length
    const eg = envelopeGeometry()
    // (Per instance, and rewritten each frame: only those near enough and not behind you are drawn, packed to the front.)
    const dyn = (k: number) => { const at = new THREE.InstancedBufferAttribute(new Float32Array(N * k), k); at.setUsage(THREE.DynamicDrawUsage); return at }
    this.dye2 = dyn(3); this.pat = dyn(1); this.lit = dyn(1); this.seed = dyn(1)
    eg.setAttribute('aDye2', this.dye2)
    eg.setAttribute('aPat', this.pat)
    eg.setAttribute('aLit', this.lit)
    eg.setAttribute('aSeed', this.seed)
    this.env = new THREE.InstancedMesh(eg, envelopeMaterial(this.uTime, this.uCamK), N)
    this.env.setColorAt(0, new THREE.Color(1, 1, 1))
    this.env.instanceColor!.setUsage(THREE.DynamicDrawUsage)
    const bg = new THREE.BoxGeometry(1, 1, 1)
    bg.translate(0, 0.5, 0)
    this.bask = new THREE.InstancedMesh(bg, baskMat, N)
    this.cab = new THREE.InstancedMesh(cableGeometry(), baskMat, N)
    const fg = new THREE.PlaneGeometry(1, 1)
    fg.setAttribute('aSeed', this.seed)
    this.fmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: this.uTime, ...MOUND_U, ...WORLD_FADE },
      vertexShader: /* glsl */ `
        uniform float uTime;
        attribute float aSeed;
        varying vec2 vUv; varying vec3 vW; varying float vK;
        void main() {
          vUv = uv;
          vec3 o = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float s = length(instanceMatrix[0].xyz);
          // (Each its own, from its balloon: seeded by the drifting instance's position, the sine's phase moved ~3 rad a
          //  frame — every burner strobed at the frame rate. The code critic.)
          float seed = aSeed;
          // A burner's blast now and then: the flame tall and bright for a moment.
          vK = 0.35 + 0.65 * smoothstep(0.82, 0.95, sin(uTime * (0.7 + seed) + seed * 40.0));
          vec3 r = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 w = o + r * position.x * s + vec3(0.0, 1.0, 0.0) * (position.y + 0.5) * s * (1.2 + 2.0 * vK);
          vW = w;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        varying vec2 vUv; varying vec3 vW; varying float vK;
        void main() {
          float a = (1.0 - abs(vUv.x - 0.5) * 2.0) * (1.0 - vUv.y);
          a = a * a * vK;
          // (Through the mist and the haze as their envelopes are: undimmed, they glowed through the mist that hid them.)
          // (Dimmer, and gone by ~4 km: far off, each bloomed into a ball of light on the horizon.)
          vec3 c = vec3(1.8, 0.95, 0.3) * a * (1.0 - smoothstep(1500.0, 4000.0, length(vW - cameraPosition)));
          vec3 fogged = applyFog(c, vW);
          float keep = clamp(dot(fogged, vec3(0.33)) / max(dot(c, vec3(0.33)), 1e-4), 0.0, 1.0);
          gl_FragColor = vec4(c * keep * keep, 1.0);
        }`,
    })
    this.flame = new THREE.InstancedMesh(fg, this.fmat, N)
    for (const im of [this.env, this.bask, this.cab, this.flame]) { im.frustumCulled = false; scene.add(im) }
    this.flame.renderOrder = 4
  }
  /** Where each is at `clock` — the same in a replay and a savestate; `camK` the sun's share where the camera is (the
   *  directional light carries it). Only those within 16 km and not behind the camera are drawn (all 435, ~1,000
   *  triangles each, cost LOW +0.2 ms). */
  update(clock: number, time: number, camK: number, cam: THREE.Vector3, fx: number, fz: number): void {
    this.uTime.value = time
    this.uCamK.value = camK
    const m = this.m, L = this.lit.array as Float32Array, D = this.dye2.array as Float32Array, P = this.pat.array as Float32Array, S = this.seed.array as Float32Array
    const C = this.env.instanceColor!.array as Float32Array
    const fl = Math.hypot(fx, fz) || 1, ux = fx / fl, uz = fz / fl
    let k = 0
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i], up = liftAt(b, clock), t = Math.max(0, clock - b.t0)
      const x = b.x + b.vx * t, z = b.z + b.vz * t, dx = x - cam.x, dz = z - cam.z, d = Math.hypot(dx, dz)
      if (d > 16000 || (d > 1500 && dx * ux + dz * uz < -0.25 * d)) continue
      const gy = groundH(x, z)
      // (A slow sway as it lifts.)
      const sway = up > 0 ? 0.03 * Math.sin(clock * 0.6 + i) : 0
      const by = gy + up, ey = by + b.h * MOUTH
      m.makeRotationZ(sway).scale(_s.set(b.r * 2, b.h, b.r * 2)).setPosition(x, ey, z)
      this.env.setMatrixAt(k, m)
      m.makeRotationZ(sway).scale(_s.set(b.h, b.h, b.h)).setPosition(x, by, z)
      this.cab.setMatrixAt(k, m)
      m.makeScale(b.h * 0.07, b.h * 0.08, b.h * 0.07).setPosition(x, by, z)
      this.bask.setMatrixAt(k, m)
      m.makeScale(b.h * 0.04, b.h * 0.04, 1).setPosition(x, by + b.h * 0.08, z)
      this.flame.setMatrixAt(k, m)
      // (Lit as where it is: over the ridge's shadow or in it.)
      L[k] = bvLitK(x, ey + b.h * 0.6, z)
      C[k * 3] = b.col[0]; C[k * 3 + 1] = b.col[1]; C[k * 3 + 2] = b.col[2]
      D[k * 3] = b.col2[0]; D[k * 3 + 1] = b.col2[1]; D[k * 3 + 2] = b.col2[2]
      P[k] = b.pat; S[k] = (i * 0.6180339 + 0.31) % 1
      k++
    }
    for (const a of [this.lit, this.dye2, this.pat, this.seed, this.env.instanceColor!]) a.needsUpdate = true
    for (const im of [this.env, this.bask, this.cab, this.flame]) { im.count = k; im.instanceMatrix.needsUpdate = true }
  }
}

/** The balloons standing near the line as obstacles (World.near): while each is still below ~9 m, its envelope's foot —
 *  only racing with the course on (off a race the view's clock is not the race's: invisible pillars in FREE ROAM and
 *  HUNT — the code critic), and only for whoever is below its envelope's top. */
export function balloonsNear(list: Balloon[], clock: () => number, on: () => boolean, x: number, z: number, y: number, range: number, out: Obstacle[], n: number): number {
  if (!on()) return n
  const c = clock()
  for (const b of list) {
    if (!b.near || c > clearAt(b)) continue
    const dx = x - b.x, dz = z - b.z, reach = range + b.r
    if (dx * dx + dz * dz > reach * reach) continue
    const hy = y - groundH(b.x, b.z) - liftAt(b, c)
    if (hy > b.h * (MOUTH + 1)) continue
    // (Its radius by height, as drawn: the basket, the cables, then the envelope's own profile — one 0.55·r circle at any
    //  height wrecked you 39.5 m from a standing balloon's centre where only a 6.6 m basket stands — the code critic,
    //  round 2.)
    const cr = hy < b.h * 0.08 ? b.h * 0.05 : hy < b.h * MOUTH ? b.h * 0.1 : envR((hy - b.h * MOUTH) / b.h) * 2 * b.r * 0.9
    if (dx * dx + dz * dz > (range + cr) * (range + cr)) continue
    let o = out[n]
    if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
    o.x = b.x; o.z = b.z; o.cr = cr; o.big = true; o.wall = false; o.soft = false; o.fixedI = -1
    n++
  }
  return n
}
