// DAWN BALLOONS (docs/BALLOONS.md): the valley's hot-air balloons — envelopes 60–110 m tall in bright dyes, baskets,
// burners — standing on the meadows at the start and lifting through the race. Where each is is a function of the race
// clock (its launch time, its rise, its drift), so savestates, replays and the solver agree. The ones standing near the
// line are solid until they have lifted clear (a World.near hook) and known to the AI (course.rocks, race.ts).
import * as THREE from 'three'
import { bvLineX, groundH, MOUND_U, SKY_GLSL, WORLD_FADE } from './terrain'
import type { Obstacle } from './world'

const rngOf = (seed: number) => { let s = seed * 69621 + 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }

export interface Balloon {
  x: number; z: number
  /** Envelope height (m) and its widest radius. */
  h: number; r: number
  /** When it lifts (race clock, s), how fast (m/s at first), its drift (m/s). */
  t0: number; rise: number; vx: number; vz: number
  /** Its dye (instance colour). */
  col: [number, number, number]
  /** Standing near the line: solid until lifted clear. */
  near: boolean
}

/** Its basket's height over the ground at `clock` (m): on the ground till it lifts, then rising, faster as it climbs,
 *  to 1.2 km at most. */
export function liftAt(b: Balloon, clock: number): number { const t = Math.max(0, clock - b.t0); return Math.min(1200, b.rise * t + 0.22 * t * t) }
/** When its basket is ~9 m up — clear of a craft riding under it (s). */
export function clearAt(b: Balloon): number { const a = 0.22, c = -9; return b.t0 + (-b.rise + Math.sqrt(b.rise * b.rise - 4 * a * c)) / (2 * a) }

const DYES: [number, number, number][] = [[0.92, 0.16, 0.1], [1, 0.52, 0.1], [1, 0.86, 0.16], [0.16, 0.42, 0.92], [0.56, 0.22, 0.78], [0.22, 0.72, 0.32], [0.95, 0.25, 0.6], [0.12, 0.7, 0.72], [0.96, 0.94, 0.9]]

/** The field: ~15 standing near the line through the launch field (12–30 km, 420–650 m off it, ~1.2 km apart, lifting
 *  as the field comes — some still down as it passes, some just up), and ~250 off it across the valley (up already as
 *  the field comes: higher the further along). Deterministic from the seed. */
export function layoutBalloons(seed: number): Balloon[] {
  const r = rngOf(seed), out: Balloon[] = []
  const pick = () => DYES[Math.floor(r() * DYES.length)]
  const size = () => { const h = 80 + r() * 70; return { h, r: h * 0.5 } }
  // (The leader passes z at about z / 2.8 km/s + 2 s.)
  const pass = (z: number) => 2 + z / 2800
  for (let z = 12500; z < 30000; z += 1000 + r() * 500) {
    // (420–650 m off the line, beside the field: at 150–450 the rivals flew into one and piled up behind it, six wrecks.)
    const lat = (r() < 0.5 ? -1 : 1) * (420 + r() * 230)
    out.push({ x: bvLineX(z) + lat, z, ...size(), t0: pass(z) - 0.6 + r() * 2.4, rise: 3 + r() * 2, vx: 0, vz: 0, col: pick(), near: true })
  }
  // Over the line and across the valley: up already as the field comes — their baskets 90 m and more over it, so you race
  // under them — higher the further along. (Only beside and far off, ~250 of them were specks on the horizon, dark
  // against the dawn: nothing of a valley full of balloons — so most over and ahead of the line, where you look.)
  for (let i = 0; i < 420; i++) {
    const z = 3000 + r() * 62000, wide = r()
    const lat = (r() < 0.5 ? -1 : 1) * (wide < 0.55 ? r() * 700 : 700 + r() * 2800)
    // How high when the leader passes: 40–260 m over the line early, up to ~700 m by the climb.
    // (At least 90 m over the line: lower, one passing right over the lens was smeared by the speed blur into a bar.)
    const want = (lat * lat < 700 * 700 ? 90 : 10) + r() * 220 + 450 * Math.max(0, (z - 30000) / 32000)
    const rise = 2.5 + r() * 3, t = (-rise + Math.sqrt(rise * rise + 4 * 0.22 * want)) / (2 * 0.22)
    out.push({ x: bvLineX(z) + lat, z, ...size(), t0: pass(z) - t, rise, vx: 2 + r() * 3, vz: 1 + r() * 2, col: pick(), near: false })
  }
  return out
}

/** An envelope of unit height (y 0 its mouth … 1 its crown), its widest radius 0.5: 16 gores, alternate ones a shade
 *  darker, a pale band round its widest — tones in vertex colours, its dye the instance's. */
function envelopeGeometry(): THREE.BufferGeometry {
  const G = 16, ROWS = 12
  const prof: [number, number][] = [[0, 0.13], [0.15, 0.22], [0.35, 0.38], [0.55, 0.47], [0.7, 0.5], [0.82, 0.47], [0.92, 0.35], [0.98, 0.18], [1, 0.02]]
  const rad = (t: number) => { for (let i = 1; i < prof.length; i++) if (t <= prof[i][0]) { const [t0, r0] = prof[i - 1], [t1, r1] = prof[i]; return r0 + ((r1 - r0) * (t - t0)) / (t1 - t0) } return 0.02 }
  const pos: number[] = [], col: number[] = []
  for (let j = 0; j < ROWS; j++)
    for (let g = 0; g < G; g++) {
      const t0 = j / ROWS, t1 = (j + 1) / ROWS, a0 = (g / G) * Math.PI * 2, a1 = ((g + 1) / G) * Math.PI * 2
      // (Each gore bulges a little between its seams.)
      const p = (t: number, a: number, mid: number) => { const rr = rad(t) * (1 + 0.04 * mid); return [Math.cos(a) * rr, t, Math.sin(a) * rr] }
      const v = [p(t0, a0, 0), p(t1, a0, 0), p(t0, a1, 0), p(t1, a1, 0)]
      const band = Math.abs((t0 + t1) / 2 - 0.62) < 0.06 ? 1.25 : 1
      const shade = (g % 2 ? 0.66 : 1) * band
      const c = [shade, shade, shade]
      for (const q of [0, 1, 2, 2, 1, 3]) { pos.push(...v[q]); col.push(...c) }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** The balloons as drawn: envelopes (lit, their dyes), baskets, burner flames (glowing at dawn, flaring now and then). */
export class BalloonsView {
  private readonly env: THREE.InstancedMesh
  private readonly bask: THREE.InstancedMesh
  private readonly flame: THREE.InstancedMesh
  private readonly fmat: THREE.ShaderMaterial
  private readonly m = new THREE.Matrix4()
  constructor(scene: THREE.Scene, readonly list: Balloon[], envMat: THREE.Material, baskMat: THREE.Material) {
    const N = list.length
    this.env = new THREE.InstancedMesh(envelopeGeometry(), envMat, N)
    const c = new THREE.Color()
    list.forEach((b, i) => this.env.setColorAt(i, c.setRGB(...b.col)))
    const bg = new THREE.BoxGeometry(1, 1, 1)
    bg.translate(0, 0.5, 0)
    this.bask = new THREE.InstancedMesh(bg, baskMat, N)
    const fg = new THREE.PlaneGeometry(1, 1)
    this.fmat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uTime: { value: 0 }, ...MOUND_U, ...WORLD_FADE },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv; varying vec3 vW; varying float vK;
        void main() {
          vUv = uv;
          vec3 o = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          float s = length(instanceMatrix[0].xyz);
          float seed = fract(sin(dot(o.xz, vec2(12.9898, 78.233))) * 43758.5453);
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
          float far = length(vW - cameraPosition);
          gl_FragColor = vec4(vec3(3.0, 1.6, 0.5) * a * exp(-far * 0.00012), 1.0);
        }`,
    })
    this.flame = new THREE.InstancedMesh(fg, this.fmat, N)
    for (const im of [this.env, this.bask, this.flame]) { im.frustumCulled = false; scene.add(im) }
    this.flame.renderOrder = 4
  }
  /** Where each is at `clock` — the same in a replay and a savestate. */
  update(clock: number, time: number): void {
    this.fmat.uniforms.uTime.value = time
    const m = this.m
    for (let i = 0; i < this.list.length; i++) {
      const b = this.list[i], up = liftAt(b, clock), t = Math.max(0, clock - b.t0)
      const x = b.x + b.vx * t, z = b.z + b.vz * t, gy = groundH(x, z)
      // (A slow sway as it lifts.)
      const sway = up > 0 ? 0.03 * Math.sin(clock * 0.6 + i) : 0
      const by = gy + up, ey = by + b.h * 0.05
      m.makeRotationZ(sway).scale(new THREE.Vector3(b.r * 2, b.h, b.r * 2)).setPosition(x, ey, z)
      this.env.setMatrixAt(i, m)
      m.makeScale(b.h * 0.07, b.h * 0.06, b.h * 0.07).setPosition(x, by, z)
      this.bask.setMatrixAt(i, m)
      m.makeScale(b.h * 0.06, b.h * 0.06, 1).setPosition(x, ey + b.h * 0.02, z)
      this.flame.setMatrixAt(i, m)
    }
    for (const im of [this.env, this.bask, this.flame]) im.instanceMatrix.needsUpdate = true
  }
}

/** The balloons standing near the line as obstacles (World.near): while each is still below ~9 m, its envelope's foot. */
export function balloonsNear(list: Balloon[], clock: () => number, x: number, z: number, _y: number, range: number, out: Obstacle[], n: number): number {
  const c = clock()
  for (const b of list) {
    if (!b.near || c > clearAt(b)) continue
    const dx = x - b.x, dz = z - b.z, reach = range + b.r
    if (dx * dx + dz * dz > reach * reach) continue
    let o = out[n]
    if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
    o.x = b.x; o.z = b.z; o.cr = b.r * 0.55; o.big = true; o.wall = false; o.soft = false; o.fixedI = -1
    n++
  }
  return n
}
