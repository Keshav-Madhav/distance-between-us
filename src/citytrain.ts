// YAKOU's trains (docs/YAKOU.md): the city's first things that move on their own. Trains at Mach 2.5 on the railways'
// viaducts (src/citylayout.ts TRAIN_LINES), both ways round the whole world (a line closes on itself through the 288 km
// wrap). At the city's scale — 22 m tall, 1.3 km long — racing flat out you overtake one; slow, it overtakes you. Each
// line its own look (the player: "all 3, different areas have different"): a pearl-white long nose with a lit belt line;
// a maglev in a glass tube whose rings light as it comes; a black night express run with neon lines. Built and shaded
// in design metres (twice the world's: citylayout CITY_K), as the city is.
import * as THREE from 'three'
import { B, CELL, CITY_K, type CityObstacle, NC, partsNear, TRAIN_LINES, TRAIN_OFF, TRAIN_TRACK, TRAIN_Y, uvOf, xzOf } from './citylayout'
import { CITY_TINT_U, MOUND_U, WORLD_FADE } from './terrain'
import { WORLD_GLSL } from './shaders'
import { CITY_LAYER } from './cityreflect'

/** Mach 2.5 at sea level (m/s). */
export const TRAIN_SPEED = 2.5 * 340.3
const WRAP = NC * CELL
/** Cars a train: two noses and the middle ones. Lengths (m): a nose car (its straight part, then its taper), a middle
 *  car, the gap between. Half-width and height of the body. */
const CARS = 10, NOSE_L = 330, STRAIGHT = 120, CAR_L = 230, GAP = 4, HALF_W = 18, BODY_H = 44
const TAPER = NOSE_L - STRAIGHT
/** Trains each way on a line, evenly round the loop (the two ways offset by half a spacing). */
const PER_DIR = 3
/** Drawn within this far along a line (m). */
const REACH = 30000
const K = CITY_K
const LINES = TRAIN_LINES.length

/** A section of the body: a superellipse, half-width a, from yb up to yt. */
function ring(a: number, yb: number, yt: number, z: number, out: number[], N: number): void {
  const b = (yt - yb) / 2, yc = (yb + yt) / 2, e = 2 / 4.5
  for (let k = 0; k < N; k++) {
    const t = (k / N) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t)
    out.push(a * Math.sign(c) * Math.pow(Math.abs(c), e), yc + b * Math.sign(s) * Math.pow(Math.abs(s), e), z)
  }
}
/** A lofted body through the given sections (each N points), its ends capped. */
function loft(rings: number[], N: number): THREE.BufferGeometry {
  const R = rings.length / (3 * N), idx: number[] = []
  for (let r = 0; r + 1 < R; r++) for (let k = 0; k < N; k++) {
    const a = r * N + k, b = r * N + ((k + 1) % N), c = (r + 1) * N + k, d = (r + 1) * N + ((k + 1) % N)
    idx.push(a, c, b, b, c, d)
  }
  const pos = [...rings]
  // Caps: a centre point fanned to each end ring (their own vertices: flat).
  for (const [r, flip] of [[0, true], [R - 1, false]] as [number, boolean][]) {
    let cx = 0, cy = 0, cz = 0
    for (let k = 0; k < N; k++) { cx += rings[(r * N + k) * 3]; cy += rings[(r * N + k) * 3 + 1]; cz += rings[(r * N + k) * 3 + 2] }
    const c0 = pos.length / 3
    pos.push(cx / N, cy / N, cz / N)
    for (let k = 0; k < N; k++) pos.push(rings[(r * N + k) * 3], rings[(r * N + k) * 3 + 1], rings[(r * N + k) * 3 + 2])
    for (let k = 0; k < N; k++) { const a = c0 + 1 + k, b = c0 + 1 + ((k + 1) % N); if (flip) idx.push(c0, b, a); else idx.push(c0, a, b) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
function bodyGeometry(): THREE.BufferGeometry {
  const r: number[] = []
  ring(HALF_W, 3, BODY_H, -CAR_L / 2, r, 28); ring(HALF_W, 3, BODY_H, CAR_L / 2, r, 28)
  return loft(r, 28)
}
/** A nose car: the straight body from −NOSE_L/2, then the taper to the tip at +NOSE_L/2 — wide most of its length,
 *  rounded in plan at the tip, its top sloping down the whole way (a long nose, no particular train's). */
function noseGeometry(): THREE.BufferGeometry {
  const r: number[] = [], z0 = -NOSE_L / 2
  ring(HALF_W, 3, BODY_H, z0, r, 28)
  const M = 22
  for (let k = 0; k <= M; k++) {
    const t = k / M, yb = 3 + 7 * t * t
    const yt = Math.max(yb + 1.5, BODY_H - (BODY_H - 9) * Math.pow(t, 1.15))
    const a = Math.max(0.8, HALF_W * Math.sqrt(Math.max(0, 1 - Math.pow(t, 2.4))))
    ring(a, yb, yt, z0 + STRAIGHT + t * TAPER, r, 28)
  }
  return loft(r, 28)
}

const VS = /* glsl */ `
${WORLD_GLSL}
attribute vec3 iPos; attribute float iYaw; attribute vec4 iMeta; attribute float iLook;
varying vec3 vW; varying vec3 vN; varying vec3 vLp; varying vec3 vLn; varying vec4 vMeta; varying float vLook;
void main() {
  float c = cos(iYaw), s = sin(iYaw);
  vec3 lp = position * ${K.toFixed(4)};
  vLook = iLook;
  vec3 w = iPos + vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z);
  vLp = position; vLn = normal; vW = w; vMeta = iMeta;
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`

const FS = /* glsl */ `
${WORLD_GLSL}
varying vec3 vW; varying vec3 vN; varying vec3 vLp; varying vec3 vLn; varying vec4 vMeta; varying float vLook;
float tl(float d, float w) { float fw = max(fwidth(d), 1e-4); d = abs(d); return clamp((min(d + 0.5 * fw, w) - max(d - 0.5 * fw, -w)) / fw, 0.0, 1.0); }
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  // meta: x the car (0 the lead), y the train's seed, z 0 a middle car / 1 the lead nose / 2 the tail nose, w the blur
  // (m: how far it moves past you in a frame — its windows run together past ~10 m).
  float kind = vMeta.z, blur = vMeta.w;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float t = kind > 0.5 ? clamp((vLp.z - (${(-NOSE_L / 2 + STRAIGHT).toFixed(1)})) / ${TAPER.toFixed(1)}, 0.0, 1.0) : 0.0;
  float y = vLp.y, ax = abs(vLp.x);
  vec3 Rf = reflect(-V, N);
  vec3 env = skyColor(normalize(vec3(Rf.x, abs(Rf.y) + 0.02, Rf.z)));
  float fres = 0.06 + 0.94 * pow(1.0 - max(dot(N, V), 0.0), 5.0);
  // The city's light on it — signs and street all round: a pale glow, a little brighter from above and the sides.
  vec3 amb = vec3(0.24, 0.235, 0.26) * (0.75 + 0.25 * N.y) + skyColor(normalize(vec3(N.x, 0.15, N.z))) * 0.12;
  float wk = 1.0 - smoothstep(4.0, 12.0, blur);
  float lead = step(0.5, kind) * step(kind, 1.5), tail = step(1.5, kind);
  // Windows along the side, on the straight (not the taper): lit, a few dark; their mean once they run together.
  float winY = step(26.0, y) * step(y, 32.0) * step(0.6, abs(vLn.x)) * step(t, 0.001);
  float wid = floor(vLp.z / 8.0);
  float lit = step(0.15, fract(sin(wid * 12.9898 + vMeta.y * 78.233 + vMeta.x * 4.1) * 43758.5453));
  float win = mix(0.62, tl(mod(vLp.z, 8.0) - 4.0, 2.6) * lit, wk) * winY;
  vec3 col;
  if (vLook < 0.5) {
    // Pearl: white, glossy; a belt line of electric blue under the windows; dark glass on the nose.
    vec3 alb = vec3(0.86, 0.87, 0.9);
    col = alb * amb + env * fres * 0.6;
    col += vec3(0.2, 0.5, 1.0) * 2.6 * step(19.0, y) * step(y, 21.5) * step(0.4, abs(vLn.x)) * (1.0 - t * 0.6);
    col = mix(col, vec3(1.0, 0.85, 0.6) * 1.7, win);
    col = mix(col, vec3(0.04) * amb + env * fres * 0.4, step(y, 7.0) * step(t, 0.95) * 0.85);
    float shield = step(0.22, t) * step(t, 0.46) * step(0.3, vLn.y);
    col = mix(col, vec3(0.005) + env * (0.15 + fres), shield);
  } else if (vLook < 1.5) {
    // The maglev: dark chrome, one wide strip of light down its side (its windows).
    col = vec3(0.02) * amb + env * fres * 1.1 + env * 0.08;
    float strip = step(20.0, y) * step(y, 27.0) * step(0.5, abs(vLn.x)) * (1.0 - smoothstep(0.1, 0.3, t));
    col = mix(col, vec3(0.75, 0.95, 1.0) * 2.4, strip);
    col += vec3(0.3, 0.9, 1.0) * 1.8 * tl(y - 4.0, 0.6) * (1.0 - t);
  } else {
    // The night express: black, gloss only; a magenta line high and a cyan line low, round the nose too; windows dim.
    col = vec3(0.008) + env * fres * 1.0;
    float hi = (t > 0.0 ? (${BODY_H.toFixed(1)} - (${BODY_H.toFixed(1)} - 9.0) * pow(t, 1.15)) : ${BODY_H.toFixed(1)}) - 7.0;
    col += vec3(1.0, 0.15, 0.7) * 3.4 * tl(y - hi, 0.8) * step(0.2, abs(vLn.x) + abs(vLn.z));
    col += vec3(0.15, 0.85, 1.0) * 3.4 * tl(y - 10.0 - 7.0 * t * t, 0.7);
    col = mix(col, vec3(0.4, 0.6, 1.0) * 0.5, win);
    col += vec3(1.0) * 4.0 * step(0.9, t) * step(t, 0.95) * step(abs(y - 11.0), 2.0) * lead;
  }
  // Headlights (the lead) / tail lights (the tail): two, low on the taper.
  vec2 hd = vec2((ax - 6.5) / 3.2, (t - 0.86) * ${TAPER.toFixed(1)} / 9.0);
  float lamp = (1.0 - smoothstep(0.7, 1.0, length(hd))) * step(abs(y - 12.0), 4.5) * step(0.5, kind) * step(vLook, 1.5);
  col = mix(col, lead > 0.5 ? vec3(1.0, 0.97, 0.9) * 9.0 : vec3(1.0, 0.05, 0.03) * 5.0, lamp);
  // The gangway between cars: dark, the end's middle.
  col = mix(col, vec3(0.006), step(0.9, abs(vLn.z)) * step(t, 0.001) * step(ax, 7.0) * step(abs(y - 20.0), 14.0));
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`

/** The maglev's glass tube (look 1): segments along each track near you, a ring at each joint lit as a train comes. */
const TUBE_VS = /* glsl */ `
${WORLD_GLSL}
attribute vec3 iPos; attribute float iYaw; attribute float iGlow;
varying vec3 vW; varying vec3 vN; varying vec3 vLp; varying float vGlow;
void main() {
  float c = cos(iYaw), s = sin(iYaw);
  vec3 lp = position * ${K.toFixed(4)};
  vec3 w = iPos + vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z);
  vLp = position; vW = w; vGlow = iGlow;
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const TUBE_FS = /* glsl */ `
${WORLD_GLSL}
varying vec3 vW; varying vec3 vN; varying vec3 vLp; varying float vGlow;
float tl(float d, float w) { float fw = max(fwidth(d), 1e-4); d = abs(d); return clamp((min(d + 0.5 * fw, w) - max(d - 0.5 * fw, -w)) / fw, 0.0, 1.0); }
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  vec3 N = normalize(vN), V = normalize(cameraPosition - vW);
  float rim = pow(1.0 - abs(dot(N, V)), 3.0);
  float ringL = tl(abs(vLp.z) - 99.0, 2.0);
  vec3 c = vec3(0.35, 0.7, 1.0) * (0.03 + rim * 0.35) + vec3(0.3, 0.9, 1.0) * ringL * (0.25 + 3.5 * vGlow);
  c += vec3(0.6, 0.95, 1.0) * 0.5 * vGlow * rim;
  float k = length(vW - cameraPosition) * 0.00007;
  gl_FragColor = vec4(c * exp(-k * k), 1.0);
}`

class Cars {
  readonly mesh: THREE.Mesh
  private readonly g = new THREE.InstancedBufferGeometry()
  private readonly pos: Float32Array; private readonly yaw: Float32Array; private readonly meta: Float32Array; private readonly look: Float32Array
  n = 0
  constructor(readonly max: number, geo: THREE.BufferGeometry, mat: THREE.ShaderMaterial) {
    const g = this.g
    g.index = geo.index; g.setAttribute('position', geo.attributes.position); g.setAttribute('normal', geo.attributes.normal)
    this.pos = new Float32Array(max * 3); this.yaw = new Float32Array(max); this.meta = new Float32Array(max * 4); this.look = new Float32Array(max)
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iYaw', new THREE.InstancedBufferAttribute(this.yaw, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iMeta', new THREE.InstancedBufferAttribute(this.meta, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iLook', new THREE.InstancedBufferAttribute(this.look, 1).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
  }
  push(x: number, y: number, z: number, yaw: number, a: number, b: number, c: number, d: number, look: number): void {
    if (this.n >= this.max) return
    const k = this.n++
    this.pos[k * 3] = x; this.pos[k * 3 + 1] = y; this.pos[k * 3 + 2] = z; this.yaw[k] = yaw; this.look[k] = look
    this.meta[k * 4] = a; this.meta[k * 4 + 1] = b; this.meta[k * 4 + 2] = c; this.meta[k * 4 + 3] = d
  }
  commit(): void {
    for (const n of ['iPos', 'iYaw', 'iMeta', 'iLook']) (this.g.getAttribute(n) as THREE.InstancedBufferAttribute).needsUpdate = true
    this.g.instanceCount = this.n
  }
}

export class CityTrains {
  readonly group = new THREE.Group()
  private readonly body: Cars
  private readonly nose: Cars
  private readonly tube: THREE.Mesh
  private readonly tubeG = new THREE.InstancedBufferGeometry()
  private readonly tubeA: { pos: Float32Array; yaw: Float32Array; glow: Float32Array }
  private readonly uv = { u: 0, v: 0 }
  private readonly p = { x: 0, z: 0 }
  private readonly q = { x: 0, z: 0 }
  private prevV = NaN
  private prevT = 0
  /** The heads (v along the line) of the maglev line's trains drawn this frame, and their ways — its tube's rings light
   *  by them. */
  private heads: number[] = []
  /** The cars drawn this frame as boxes (citylayout's part layout, stride B): solid (World.near). */
  readonly boxes = new Float32Array(LINES * PER_DIR * 2 * CARS * B)
  boxN = 0
  /** For the sound: the nearest train's distance from the camera (m), and each boom this frame (its distance) — the
   *  shock cone off a Mach 2.5 nose reaches you once the nose is ~2.3× your distance from its track past you. */
  nearest = 1e9
  readonly booms: number[] = []
  private readonly shockA = new Map<number, number>()
  /** Seconds added to the clock (tests: put a train where it can be seen). */
  offset = 0
  constructor() {
    const mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U } })
    this.body = new Cars(LINES * PER_DIR * 2 * (CARS - 2), bodyGeometry(), mat)
    this.nose = new Cars(LINES * PER_DIR * 2 * 2, noseGeometry(), mat)
    const cyl = new THREE.CylinderGeometry(40, 40, 200, 32, 1, true).rotateX(Math.PI / 2).translate(0, 24, 0)
    const g = this.tubeG, MAXT = 400
    g.index = cyl.index; g.setAttribute('position', cyl.attributes.position); g.setAttribute('normal', cyl.attributes.normal)
    this.tubeA = { pos: new Float32Array(MAXT * 3), yaw: new Float32Array(MAXT), glow: new Float32Array(MAXT) }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.tubeA.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iYaw', new THREE.InstancedBufferAttribute(this.tubeA.yaw, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iGlow', new THREE.InstancedBufferAttribute(this.tubeA.glow, 1).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.tube = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: TUBE_VS, fragmentShader: TUBE_FS, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U }, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.tube.frustumCulled = false
    this.tube.renderOrder = 3
    this.group.add(this.body.mesh, this.nose.mesh, this.tube)
    for (const m of [this.body.mesh, this.nose.mesh]) m.layers.enable(CITY_LAYER)
    this.group.name = 'trains'
  }
  /** Where a train's head is along its line (v, m, in 0…WRAP) at time t: way +1 toward +v, −1 back. (Each line's
   *  trains a third of a spacing on from the last's.) */
  static headAt(t: number, k: number, way: number, line = 0): number {
    const s = way * TRAIN_SPEED * t + ((k + line / 3) * WRAP) / PER_DIR + (way < 0 ? WRAP / (2 * PER_DIR) : 0)
    return ((s % WRAP) + WRAP) % WRAP
  }
  /** Line l's nearest copy to street coordinate u (its middle, m). */
  private static lineU(l: number, u: number): number { const L0 = TRAIN_LINES[l].i * CELL + TRAIN_OFF; return L0 + WRAP * Math.round((u - L0) / WRAP) }
  update(cam: THREE.Vector3, time: number): void {
    const t = time + this.offset
    uvOf(cam.x, cam.z, this.uv)
    // The camera's speed along the lines (each train's blur is how fast it passes you).
    const dt = Math.max(1e-3, time - this.prevT)
    const camV = Number.isFinite(this.prevV) && dt < 0.5 ? (this.uv.v - this.prevV) / dt : 0
    this.prevV = this.uv.v; this.prevT = time
    this.body.n = 0; this.nose.n = 0; this.heads.length = 0; this.boxN = 0; this.booms.length = 0
    this.nearest = 1e9
    const len = (2 * NOSE_L + (CARS - 2) * (CAR_L + GAP) + 2 * GAP) * K
    let tubeU = NaN
    for (let l = 0; l < LINES; l++) {
      const U = CityTrains.lineU(l, this.uv.u), look = TRAIN_LINES[l].look
      if (Math.abs(this.uv.u - U) > 40000) continue
      if (look === 1) tubeU = U
      for (const way of [1, -1]) {
        // (Toward +v on the track nearer the avenue: most races run that way, and from the street the far track's train
        //  shows less over the deck's edge.)
        const Ut = U - way * TRAIN_TRACK
        // (In design metres a frame: its windows run together past ~10.)
        const blur = Math.abs(way * TRAIN_SPEED - camV) / 60 / K
        for (let k = 0; k < PER_DIR; k++) {
          let sh = CityTrains.headAt(t, k, way, l)
          sh += WRAP * Math.round((this.uv.v - sh) / WRAP)
          if (Math.abs(sh - this.uv.v) > REACH) continue
          if (look === 1) this.heads.push(sh, way)
          // Its sound: how near it is (to the segment it spans), and its shock cone reaching you.
          const lat = Math.hypot(this.uv.u - Ut, cam.y - TRAIN_Y - 11), along = (this.uv.v - sh) * way
          const alongD = along > 0 ? along : along < -len ? -len - along : 0
          this.nearest = Math.min(this.nearest, Math.hypot(lat, alongD))
          const key = l * 100 + k * 2 + (way > 0 ? 0 : 1), cone = -2.29 * lat, prev = this.shockA.get(key)
          if (prev !== undefined && prev > cone && along <= cone && lat < 5000 && along > cone - 2000) this.booms.push(Math.hypot(lat, cone))
          this.shockA.set(key, along)
          const seed = k * 7 + (way > 0 ? 0 : 3) + l * 31
          const put = (cars: Cars, s: number, back: boolean, car: number, kind: number, half: number) => {
            xzOf(Ut, s, this.p); xzOf(Ut, s + way * 4, this.q)
            const yaw = Math.atan2(this.q.x - this.p.x, this.q.z - this.p.z) + (back ? Math.PI : 0)
            cars.push(this.p.x, TRAIN_Y, this.p.z, yaw, car, seed, kind, blur, look)
            const o = this.boxN++ * B, bx = this.boxes
            bx[o] = this.p.x; bx[o + 1] = this.p.z; bx[o + 2] = HALF_W * K; bx[o + 3] = half; bx[o + 4] = yaw; bx[o + 5] = TRAIN_Y; bx[o + 6] = TRAIN_Y + BODY_H * K
          }
          put(this.nose, sh - way * (NOSE_L / 2) * K, false, 0, 1, (NOSE_L / 2) * K)
          let off = (NOSE_L + GAP) * K
          for (let c = 1; c < CARS - 1; c++) { put(this.body, sh - way * (off + (CAR_L / 2) * K), false, c, 0, (CAR_L / 2) * K); off += (CAR_L + GAP) * K }
          put(this.nose, sh - way * (off + (NOSE_L / 2) * K), true, CARS - 1, 2, (NOSE_L / 2) * K)
        }
      }
    }
    this.body.commit(); this.nose.commit()
    // The maglev line's tube: every 100 m of both tracks within 8 km, its rings lit near a train.
    let n = 0
    if (Number.isFinite(tubeU)) {
      const A = this.tubeA, S = 200 * K, v0 = Math.floor((this.uv.v - 8000) / S) * S
      for (const way of [1, -1]) {
        const Ut = tubeU - way * TRAIN_TRACK
        for (let v = v0; v < this.uv.v + 8000 && n < 400; v += S) {
          xzOf(Ut, v, this.p); xzOf(Ut, v + 4, this.q)
          let glow = 0
          for (let h = 0; h < this.heads.length; h += 2) {
            if (this.heads[h + 1] !== way) continue
            // (Ahead of the head the rings warm as it comes; along its length they're lit; behind, they fade.)
            const d = (v - this.heads[h]) * way
            glow = Math.max(glow, d > 0 ? Math.exp(-d / 1250) : d > -len ? 1 : Math.exp((d + len) / 750))
          }
          A.pos[n * 3] = this.p.x; A.pos[n * 3 + 1] = TRAIN_Y; A.pos[n * 3 + 2] = this.p.z
          A.yaw[n] = Math.atan2(this.q.x - this.p.x, this.q.z - this.p.z); A.glow[n] = glow
          n++
        }
      }
      for (const a of ['iPos', 'iYaw', 'iGlow']) (this.tubeG.getAttribute(a) as THREE.InstancedBufferAttribute).needsUpdate = true
    }
    this.tubeG.instanceCount = n
    this.tube.visible = n > 0
  }
  /** The cars as walls (World.near): as the city's buildings are (citylayout partsNear). */
  near(x: number, z: number, y: number, range: number, out: CityObstacle[], n: number): number {
    return this.boxN ? partsNear(this.boxes, this.boxN * B, x, z, y, range, out, n) : n
  }
  /** Moves every train so line l's train (k, way) has its head at v (street coordinates) at time `at` (the clock's
   *  offset: all the lines move with it). */
  place(l: number, k: number, way: number, v: number, at: number): void {
    const h = CityTrains.headAt(at + this.offset, k, way, l)
    let d = v - h
    d -= WRAP * Math.round(d / WRAP)
    this.offset += (d * way) / TRAIN_SPEED
  }
  /** Where line l's train (k, way) has its head now, in the world nearest (x, z) — tests and the review's camera. */
  headNear(x: number, z: number, time: number, k: number, way: number, l = 0): { x: number; z: number; v: number } {
    uvOf(x, z, this.uv)
    const U = CityTrains.lineU(l, this.uv.u)
    let sh = CityTrains.headAt(time + this.offset, k, way, l)
    sh += WRAP * Math.round((this.uv.v - sh) / WRAP)
    xzOf(U - way * TRAIN_TRACK, sh, this.p)
    return { x: this.p.x, z: this.p.z, v: sh }
  }
}
