// AVALANCHE's snow (docs/AVALANCHE.md): the powder cloud rolling down the course behind the field. A few hundred
// billboards round the front, each a clump of billows (a cauliflower: five spheres, each lump lit on its own):
//  - the head: a wall to ~1.3 km at its face, its billows born at the snow, swelling as they climb the face, rolling over
//    the top and falling back into the body — a flow you watch churn, not a row of balls;
//  - the body behind it, lower and thinner; the dense flow at its toe, dark, churning fast;
//  - the plume, lofted high and trailing ~8 km; the powder blast thrown out ahead of the face, faint and low.
// Each stands on the ground under it (groundH, the mountain's own), lit by the sun and the sky (darker deep and low in
// the cloud, a silver edge looking toward the sun), fogged with distance, and dissolving when it's right by the camera.
// Sorted back to front every frame (normal blending). The race (Race.aval) says where its front is; this only draws it.
// (Before, 2026-12-04, "make the avalanche look much better": one soft disc a puff, all lit alike — from its face a
//  300 m row of cotton balls, from above a thin line across the valley, and near the camera white smears.)
import * as THREE from 'three'
import type { Course } from './course'
import { groundH, LIGHT, SKY, SUN_DIR } from './terrain'

const N = 520
/** LOW's share of the puffs (setLite): a weak GPU pays for every one where they overlap. */
const N_LITE = 300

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
const DEPTH = 1900
/** The face's height at the valley's middle (m). */
const FACE = 1300

const VERT = /* glsl */ `
  attribute vec4 aPS;   // position (world), size (m)
  attribute vec4 aSh;   // shade (0 deep … 1 bright), alpha, roll (rad), crispness (0 soft … 1 crisp)
  uniform vec3 uRight; uniform vec3 uUp;
  varying vec2 vUv; varying vec4 vSh; varying float vD; varying float vSeed; varying float vNear;
  void main() {
    vUv = position.xy * 2.0; vSh = aSh; vSeed = fract(aPS.x * 0.00131 + aPS.z * 0.00071 + aPS.w * 0.013);
    vec3 p = aPS.xyz + (uRight * position.x + uUp * position.y) * aPS.w;
    vec4 mv = viewMatrix * vec4(p, 1.0);
    vD = -mv.z;
    // (A billow right by the camera dissolves: hundreds of metres across, filling the view, it was a white smear.)
    vNear = smoothstep(aPS.w * 0.6, aPS.w * 1.9, length(aPS.xyz - cameraPosition));
    gl_Position = projectionMatrix * mv;
  }`
const FRAG = /* glsl */ `
  uniform vec3 uSun; uniform vec3 uSunCol; uniform vec3 uSky; uniform vec3 uFog; uniform float uFogK; uniform float uT;
  uniform vec3 uRight; uniform vec3 uUp; uniform vec3 uFwd;
  varying vec2 vUv; varying vec4 vSh; varying float vD; varying float vSeed; varying float vNear;
  float h11(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h21(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  void main() {
    if (dot(vUv, vUv) > 1.0) discard;
    // Rolled: the clump turns as it churns.
    float c = cos(vSh.z), s = sin(vSh.z);
    vec2 uv = vec2(c * vUv.x - s * vUv.y, s * vUv.x + c * vUv.y);
    // A cauliflower: five spheres melted together (a smooth union — as hard spheres they were soap bubbles), a big one
    // in the middle and four on its shoulders; its surface lumpy with churning noise.
    float n = vn(uv * 3.3 + vSeed * 9.0 + vec2(0.0, -uT * 0.22)) * 0.5 + vn(uv * 7.9 - uT * 0.3 + vSeed * 3.0) * 0.3 + vn(uv * 17.0 + uT * 0.5 - vSeed * 5.0) * 0.2;
    float zt = -0.4;
    vec3 nl = vec3(0.0, 0.0, 1.0);
    for (int k = 0; k < 5; k++) {
      float fk = float(k);
      float ang = 6.2832 * h11(vSeed * 13.7 + fk * 1.618);
      float rad = k == 0 ? 0.0 : 0.34 + 0.2 * h11(vSeed * 7.1 + fk);
      vec2 o = k == 0 ? vec2(0.0, -0.05) : vec2(cos(ang), sin(ang)) * rad;
      float r = k == 0 ? 0.62 : 0.3 + 0.16 * h11(vSeed * 3.3 + fk * 2.7);
      vec2 q = (uv - o) / r;
      float d2 = dot(q, q);
      float z = (sqrt(max(0.0, 1.0 - d2)) - smoothstep(0.85, 1.6, d2) * 0.5) * r + (k == 0 ? 0.0 : 0.08);
      // (Smooth max: the lumps meet in soft creases, their normals blended across them.)
      float hb = clamp(0.5 + 0.5 * (z - zt) / 0.12, 0.0, 1.0);
      zt = mix(zt, z, hb) + 0.12 * hb * (1.0 - hb);
      nl = mix(nl, vec3(q * 0.9, sqrt(max(0.0, 1.0 - d2)) + 0.15), hb);
    }
    zt += 0.14 * (n - 0.5);
    // Its edge: soft, fraying with the noise (powder, not glass); the head's lumps a little firmer — and soft all over
    // as it dissolves by the camera (a crisp rim fading out was a ghost of a bubble).
    float a = smoothstep(0.0, mix(0.4, 0.16, vSh.w) + 0.5 * (1.0 - vNear), zt) * vSh.y * vNear;
    if (a < 0.01) discard;
    // The lump's normal in the world (un-rolled), roughed by the noise.
    float n2 = vn(uv * 11.0 - vSeed * 7.0 + uT * 0.2);
    nl = normalize(nl + vec3(n - 0.5, n2 - 0.5, 0.0) * 0.7);
    vec2 nb = vec2(c * nl.x + s * nl.y, -s * nl.x + c * nl.y);
    vec3 N = normalize(uRight * nb.x + uUp * nb.y - uFwd * nl.z);
    float sl = max(dot(N, uSun), 0.0), up = 0.5 + 0.5 * N.y;
    // In its creases and toward its edges, darker; deeper and lower in the cloud, darker.
    float ao = mix(0.62, 1.0, smoothstep(0.0, 0.55, zt));
    // Sun on its tops and sunward side, the sky's blue in its shade, a cold blue-grey where neither reaches. (Snow: at
    // half this it read from above as blue glass on the snowfield.)
    vec3 col = vec3(0.34, 0.39, 0.52) + uSky * 0.25 * up + vec3(0.26, 0.27, 0.3) * up + uSunCol * 0.45 * sl;
    col *= ao * mix(0.58, 1.0, vSh.x) * (0.9 + 0.2 * n);
    // A silver edge where you look toward the sun through a lump's thin rim.
    col += uSunCol * 0.3 * (1.0 - smoothstep(0.0, 0.3, zt)) * pow(max(dot(uFwd, uSun), 0.0), 2.0);
    col = mix(col, uFog, 1.0 - exp(-(vD * uFogK) * (vD * uFogK)));
    gl_FragColor = vec4(col, a);
  }`

/** A puff: across (−1…1), how far back (×DEPTH; the blast's ahead), how high (0…1), its phase, size and churn rate;
 *  its kind — 0 the head, 1 the dense flow at its toe, 2 the plume, 3 the powder blast ahead, 4 the body. */
interface Puff { u: number; d: number; v: number; ph: number; k: number; rate: number; kind: number }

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
  private readonly tmpS = new Float32Array(N * 4)
  private count = N

  constructor(private readonly course: Course) {
    let sd = 991
    const rnd = () => ((sd = (sd * 16807) % 2147483647) / 2147483647)
    const kinds: number[] = []
    const add = (kind: number, n: number) => { for (let i = 0; i < n; i++) kinds.push(kind) }
    add(0, 210); add(4, 130); add(1, 80); add(2, 50); add(3, 50)
    // (Shuffled, so LOW's first N_LITE are a fair share of each kind.)
    for (let i = kinds.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [kinds[i], kinds[j]] = [kinds[j], kinds[i]] }
    for (const kind of kinds) {
      const u = rnd() * 2 - 1
      const d = kind === 4 ? 0.18 + rnd() * 0.82 : kind === 1 ? rnd() * 0.6 : kind === 2 ? 1.1 + rnd() * 3.4 : rnd()
      this.puffs.push({ u, d, v: rnd(), ph: rnd(), k: 0.75 + rnd() * 0.5, rate: kind === 1 ? 0.45 + rnd() * 0.3 : kind === 3 ? 0.3 + rnd() * 0.2 : 0.11 + rnd() * 0.08, kind })
    }
    this.geo = new THREE.InstancedBufferGeometry()
    const base = new THREE.PlaneGeometry(1, 1)
    this.geo.index = base.index
    this.geo.setAttribute('position', base.attributes.position)
    this.ps = new Float32Array(N * 4); this.sh = new Float32Array(N * 4)
    this.geo.setAttribute('aPS', new THREE.InstancedBufferAttribute(this.ps, 4))
    this.geo.setAttribute('aSh', new THREE.InstancedBufferAttribute(this.sh, 4))
    this.geo.instanceCount = N
    const fog = new THREE.Color(...(SKY.haze as [number, number, number]))
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: {
        uRight: { value: new THREE.Vector3() }, uUp: { value: new THREE.Vector3() }, uFwd: { value: new THREE.Vector3() }, uT: { value: 0 },
        uSun: { value: new THREE.Vector3(...(SUN_DIR as [number, number, number])) },
        uSunCol: { value: new THREE.Vector3(...(LIGHT.sunCol as [number, number, number])) },
        uSky: { value: new THREE.Vector3(...(SKY.zenith as [number, number, number])) },
        uFog: { value: fog }, uFogK: { value: SKY.fogK },
      },
      vertexShader: VERT, fragmentShader: FRAG,
    })
    this.mesh = new THREE.Mesh(this.geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 3
    this.mesh.visible = false
  }

  /** LOW: fewer puffs (N_LITE of N). */
  setLite(lite: boolean): void { this.count = lite ? N_LITE : N; this.geo.instanceCount = this.count }

  /** Draw the cloud with its front `s` metres down the course (from the start line), seen from `cam`; `grow` 0 … 1 —
   *  loosed at GO, it erupts from the release zone over its first seconds instead of appearing whole. */
  update(s: number, cam: THREE.Camera, time: number, on: boolean, grow = 1): void {
    this.mesh.visible = on
    if (!on) return
    const c = this.course, P = this.puffs, M = this.count
    const u = this.mat.uniforms
    u.uT.value = time
    u.uRight.value.setFromMatrixColumn(cam.matrixWorld, 0)
    u.uUp.value.setFromMatrixColumn(cam.matrixWorld, 1)
    u.uFwd.value.setFromMatrixColumn(cam.matrixWorld, 2).negate()
    const half = c.def.mountain ? c.def.mountain.half(Math.max(0, s)) : 1500
    const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z
    const gs = 0.3 + 0.7 * grow
    for (let k = 0; k < M; k++) {
      const p = P[k]
      let back: number, lat = p.u * (half + 1200), h: number, size: number, shade: number, alpha: number, roll: number, crisp: number
      // The face's height across the valley: tallest in the middle, lower toward (and up) the walls, and surging — columns
      // towering up here and there and sinking back (one height all across, its top was a level band of lumps).
      const sw = Math.sin(p.u * 4.1 + time * 0.23) * 0.5 + Math.sin(p.u * 9.7 - time * 0.37 + 1.3) * 0.3 + Math.sin(p.u * 2.3 + time * 0.11 + 2.6) * 0.2
      const face = FACE * (1 - 0.4 * Math.abs(p.u)) * (0.78 + 0.42 * sw) * grow
      if (p.kind === 0) {
        // The head: a billow born at the snow, swelling as it climbs the face, rolling over the top and falling back.
        const cyc = (time * p.rate + p.ph) % 1
        back = DEPTH * (0.01 + 0.22 * cyc * cyc)
        const hf = 0.06 + 0.94 * Math.sqrt(cyc)
        size = (230 + 430 * cyc) * p.k * gs
        h = hf * face - size * 0.22
        shade = 0.4 + 0.6 * hf
        alpha = Math.min(1, cyc / 0.1) * (1 - Math.max(0, (cyc - 0.82) / 0.18))
        roll = p.ph * 6.283 + cyc * 2.6
        crisp = 0.85
        lat += 120 * Math.sin(time * 0.3 + p.ph * 6.283)
      } else if (p.kind === 4) {
        // The body: lower and thinner behind the head, slowly turning over.
        back = p.d * DEPTH
        const top = face * (1 - 0.62 * p.d)
        size = (420 + 320 * p.v) * p.k * gs
        h = p.v * top + 50 * Math.sin(time * 0.4 + p.ph * 6.283) - size * 0.2
        shade = 0.45 + 0.45 * p.v * (1 - 0.3 * p.d)
        alpha = 0.97 * (1 - 0.5 * p.d * p.d)
        roll = p.ph * 6.283 + time * 0.15
        crisp = 0.55
      } else if (p.kind === 1) {
        // The dense flow at its toe: low, dark, churning fast — no daylight under the wall.
        const cyc = (time * p.rate + p.ph) % 1
        back = p.d * DEPTH * 0.7 + 60 * Math.sin(cyc * 6.283)
        size = (170 + 170 * p.k) * gs
        h = p.v * 70 - size * 0.3
        shade = 0.28 + 0.12 * p.v
        alpha = 0.95
        roll = p.ph * 6.283 + time * 1.1
        crisp = 0.15
      } else if (p.kind === 2) {
        // The plume: lofted high, pale and thin, trailing behind.
        back = p.d * DEPTH
        size = (440 + 300 * p.k) * gs
        h = (350 + p.v * 800) * grow
        shade = 0.85
        alpha = 0.3 * (1 - (p.d - 1.1) / 3.6)
        roll = p.ph * 6.283 + time * 0.05
        crisp = 0.1
      } else {
        // The powder blast: thrown out ahead of the face, low, faint, thinning as it goes.
        const cyc = (time * p.rate + p.ph) % 1
        back = -(50 + 520 * cyc)
        size = (240 + 220 * p.k) * (0.7 + 0.6 * cyc) * gs
        h = p.v * 140 - size * 0.25
        shade = 0.9
        alpha = 0.2 * Math.min(1, cyc / 0.15) * (1 - cyc)
        roll = p.ph * 6.283
        crisp = 0
      }
      const L = lineAt(c, s - back, _ln)
      const x = L[0] - L[3] * lat, z = L[1] + L[2] * lat
      const y = groundH(x, z) + h
      const o = k * 4
      this.tmpP[o] = x; this.tmpP[o + 1] = y; this.tmpP[o + 2] = z; this.tmpP[o + 3] = size
      this.tmpS[o] = shade; this.tmpS[o + 1] = alpha * Math.min(1, grow * 1.6); this.tmpS[o + 2] = roll; this.tmpS[o + 3] = crisp
      const dx = x - cx, dy = y - cy, dz = z - cz
      this.dist[k] = dx * dx + dy * dy + dz * dz
      this.order[k] = k
    }
    // Back to front.
    const ord = Array.from(this.order.subarray(0, M)).sort((a, b) => this.dist[b] - this.dist[a])
    for (let j = 0; j < M; j++) {
      const k = ord[j]
      this.ps.set(this.tmpP.subarray(k * 4, k * 4 + 4), j * 4)
      this.sh.set(this.tmpS.subarray(k * 4, k * 4 + 4), j * 4)
    }
    this.geo.attributes.aPS.needsUpdate = true
    this.geo.attributes.aSh.needsUpdate = true
  }
}
