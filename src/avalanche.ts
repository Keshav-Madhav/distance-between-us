// AVALANCHE's snow (docs/AVALANCHE.md): the powder cloud rolling down the course behind the field. A few hundred
// soft billboards round the front — tallest at its face (~400 m), thinning behind it, spilling up the valley's
// walls — each standing on the ground under it (groundH, the mountain's own), churning as it rolls (rising at the
// face, falling back behind), lit by the sun from a sphere's normal and fogged with distance. Sorted back to front
// every frame (normal blending). The race (Race.aval) says where its front is; this only draws it.
import * as THREE from 'three'
import type { Course } from './course'
import { groundH, SKY, SUN_DIR } from './terrain'

const N = 360

/** The course's line `m` metres down from the start line, into `out` as [x, z, tx, tz] (its point and heading). Above
 *  the course's first point (its run-up is 3 km; the snow breaks away 9.5 km up) the line runs on straight back along
 *  its first heading, as the valley does. */
export function lineAt(c: Course, m: number, out: number[]): number[] {
  const f = c.startI + m / 40
  if (f >= 0) {
    const i = Math.min(c.n - 1, Math.round(f)), t = c.tangent(i)
    out[0] = c.px[i]; out[1] = c.pz[i]; out[2] = t[0]; out[3] = t[1]
    return out
  }
  const t = c.tangent(0)
  out[0] = c.px[0] + t[0] * f * 40; out[1] = c.pz[0] + t[1] * f * 40; out[2] = t[0]; out[3] = t[1]
  return out
}
const _ln = [0, 0, 0, 0]
/** How far the cloud's body reaches behind its front (m); its plume trails on to ~8 km. */
const DEPTH = 1700

const VERT = /* glsl */ `
  attribute vec4 aPS;   // position (world), size (m)
  attribute vec2 aSh;   // shade (0 deep … 1 bright), alpha
  uniform vec3 uRight; uniform vec3 uUp; uniform float uT;
  varying vec2 vUv; varying vec2 vSh; varying float vD; varying vec3 vWr; varying vec3 vWu; varying float vSeed;
  void main() {
    vUv = position.xy * 2.0; vSh = aSh; vSeed = aPS.x * 0.013 + aPS.z * 0.007;
    vec3 p = aPS.xyz + (uRight * position.x + uUp * position.y) * aPS.w;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vD = -mv.z; vWr = uRight; vWu = uUp;
    gl_Position = projectionMatrix * mv;
  }`
const FRAG = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uFog; uniform float uFogK; uniform float uT; uniform vec3 uFwd;
  varying vec2 vUv; varying vec2 vSh; varying float vD; varying vec3 vWr; varying vec3 vWu; varying float vSeed;
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    float r2 = dot(vUv, vUv);
    if (r2 > 1.0) discard;
    // Cauliflower: the disc's edge broken by churning noise.
    vec2 q = vUv * 2.2 + vec2(vSeed * 3.1, vSeed * 1.7);
    float n = vn(q + vec2(0.0, -uT * 0.35)) * 0.55 + vn(q * 2.3 - uT * 0.2) * 0.3 + vn(q * 5.1 + uT * 0.5) * 0.15;
    float edge = 1.0 - smoothstep(0.35 + 0.45 * n, 1.0, sqrt(r2));
    float a = edge * vSh.y;
    if (a < 0.01) discard;
    // A sphere's normal, in the world: lit by the sun, a bluish shadow side, brighter rims against the light.
    vec3 nrm = normalize(vWr * vUv.x + vWu * vUv.y - uFwd * sqrt(max(0.0, 1.0 - r2)));
    float lit = max(0.0, dot(nrm, uSun));
    // (Its shadowed side a cold grey-blue, deeper in the body: white on a white snowfield, it barely read.)
    vec3 snow = mix(vec3(0.4, 0.47, 0.6), vec3(1.05, 1.04, 1.0), 0.15 + 0.85 * lit) * mix(0.6, 1.0, vSh.x) * (0.88 + 0.24 * n);
    // (The world's fog: 1 − exp(−(d·k)²).)
    vec3 col = mix(snow, uFog, 1.0 - exp(-(vD * uFogK) * (vD * uFogK)));
    gl_FragColor = vec4(col, a);
  }`

/** A puff: across (−1…1), how far back (×DEPTH), how high (0…1), its phase and size; its kind — 0 the body, 1 the
 *  base (solid, dark, at the snow: no gaps under the wall), 2 the plume trailing high behind. */
interface Puff { u: number; d: number; v: number; ph: number; k: number; kind: number }

export class AvalancheCloud {
  readonly mesh: THREE.Mesh
  private readonly ps: Float32Array
  private readonly sh: Float32Array
  private readonly geo: THREE.InstancedBufferGeometry
  private readonly mat: THREE.ShaderMaterial
  private readonly puffs: Puff[] = []
  private readonly order = new Int32Array(N)
  private readonly dist = new Float32Array(N)
  private readonly tmpP = new Float32Array(N * 4)
  private readonly tmpS = new Float32Array(N * 2)

  constructor(private readonly course: Course) {
    let sd = 991
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
    for (let k = 0; k < N; k++) {
      // Most at the face (depth near 0), fewer behind; the face's puffs stacked up its height.
      const kind = k < 250 ? 0 : k < 310 ? 1 : 2
      const d = kind === 0 ? rnd() ** 1.6 : kind === 1 ? rnd() * 0.35 : 1.3 + rnd() * 3.4
      this.puffs.push({ u: rnd() * 2 - 1, d, v: kind === 1 ? rnd() * 0.12 : kind === 2 ? 0.4 + rnd() * 0.6 : rnd(), ph: rnd() * 6.283, k: 0.75 + rnd() * 0.5, kind })
    }
    this.geo = new THREE.InstancedBufferGeometry()
    const base = new THREE.PlaneGeometry(1, 1)
    this.geo.index = base.index
    this.geo.setAttribute('position', base.attributes.position)
    this.ps = new Float32Array(N * 4); this.sh = new Float32Array(N * 2)
    this.geo.setAttribute('aPS', new THREE.InstancedBufferAttribute(this.ps, 4))
    this.geo.setAttribute('aSh', new THREE.InstancedBufferAttribute(this.sh, 2))
    this.geo.instanceCount = N
    const fog = new THREE.Color(...(SKY.haze as [number, number, number]))
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uT: { value: 0 },
        uSun: { value: new THREE.Vector3(...(SUN_DIR as [number, number, number])) }, uFog: { value: fog }, uFogK: { value: SKY.fogK } },
      vertexShader: VERT, fragmentShader: FRAG,
    })
    this.mesh = new THREE.Mesh(this.geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.visible = false
  }

  /** Draw the cloud with its front `s` metres down the course (from the start line), seen from `cam`; `grow` 0 … 1 —
   *  loosed at GO, it erupts from the release zone over its first seconds instead of appearing whole. */
  update(s: number, cam: THREE.Camera, time: number, on: boolean, grow = 1): void {
    this.mesh.visible = on
    if (!on) return
    const c = this.course, P = this.puffs
    const u = this.mat.uniforms
    u.uT.value = time
    u.uRight.value.setFromMatrixColumn(cam.matrixWorld, 0)
    u.uUp.value.setFromMatrixColumn(cam.matrixWorld, 1)
    u.uFwd.value.setFromMatrixColumn(cam.matrixWorld, 2).negate()
    const half = c.def.mountain ? c.def.mountain.half(Math.max(0, s)) : 1500
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z
    for (let k = 0; k < N; k++) {
      const p = P[k]
      // Churning: the face's puffs rise and roll forward, then sink back into the body behind.
      const cyc = (time * 0.22 + p.ph / 6.283) % 1
      const back = p.d * DEPTH - 90 * Math.sin(cyc * 6.283) * (1 - p.d)
      const L = lineAt(c, s - back, _ln)
      const lat = p.u * (half + 1100)
      const x = L[0] - L[3] * lat, z = L[1] + L[2] * lat
      // A wall: tallest at the face (~1,100 m just behind it), lower behind and toward the walls; the base solid down to
      // the snow, the plume high and thin behind. (At 420 m with its bases floating, it was a band of separate puffs
      // in the mirror, gaps of sky and snow under it.)
      const pd = Math.min(1, p.d)
      const top = 1100 * (0.35 + 0.65 * Math.min(1, pd * 6)) * (1 - 0.55 * pd) * (1 - 0.35 * Math.abs(p.u)) * grow
      const size = (p.kind === 1 ? 150 + 130 * p.k : p.kind === 2 ? 420 + 280 * p.k : (220 + 300 * p.v) * p.k * (1 - 0.3 * pd)) * (1 + 0.12 * Math.sin(time * 0.9 + p.ph)) * (0.3 + 0.7 * grow)
      const y = groundH(x, z) + (p.kind === 2 ? 300 + p.v * 700 * grow : p.v * top) - size * 0.3 + 60 * Math.sin(cyc * 6.283) * (1 - pd)
      const o = k * 4
      this.tmpP[o] = x; this.tmpP[o + 1] = y; this.tmpP[o + 2] = z; this.tmpP[o + 3] = size
      // (Deeper in the body, and lower: darker; the base darkest and solid; the plume pale and thin.)
      this.tmpS[k * 2] = p.kind === 1 ? 0.22 : p.kind === 2 ? 0.8 : 0.35 + 0.65 * p.v * (1 - 0.5 * pd)
      this.tmpS[k * 2 + 1] = (p.kind === 1 ? 1 : p.kind === 2 ? 0.3 * (1 - (p.d - 1.3) / 3.6) : 0.92 * (1 - pd * pd * 0.85)) * Math.min(1, grow * 1.6)
      const dx = x - cx, dy = y - cy, dz = z - cz
      this.dist[k] = dx * dx + dy * dy + dz * dz
      this.order[k] = k
    }
    // Back to front.
    const ord = Array.from(this.order).sort((a, b) => this.dist[b] - this.dist[a])
    for (let j = 0; j < N; j++) {
      const k = ord[j]
      this.ps.set(this.tmpP.subarray(k * 4, k * 4 + 4), j * 4)
      this.sh.set(this.tmpS.subarray(k * 2, k * 2 + 2), j * 2)
    }
    this.geo.attributes.aPS.needsUpdate = true
    this.geo.attributes.aSh.needsUpdate = true
  }
}
