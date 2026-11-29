// An ORBIT race's course as seen and touched (docs/ORBIT-RACE.md): the gate rings, the aurora's curtains (the
// boosts), the ice debris of the climb, and the plasma sheath a hot craft wears. The line itself — ground
// track and height — is src/course.ts's; the flight is src/flight.ts's (orbitRules).
import * as THREE from 'three'
import type { Course } from './course'
import { SPACE_U } from './space'

/** A curtain of the aurora hung across the course: a tall wavy sheet, its bright fold the boost. */
export interface Curtain {
  /** Where it crosses the line (world m) and the line's direction there (its normal). */
  x: number; z: number; nx: number; nz: number
  /** Its foot and top (m up), and the fold: its height and half-thickness (m). */
  h0: number; h1: number; hf: number; fh: number
  /** Half its length across the course (m); its wave (amplitude m, wavelength m, phase). */
  half: number; amp: number; wave: number; ph: number
  /** The polyline index where it crosses. */
  i: number
}
/** A chunk of the broken station's ice. */
export interface Chunk { x: number; y: number; z: number; r: number; i: number }

const MAX_CURTAINS = 8
/** How much a curtain's fold throws you on (m/s), over how long (s). */
export const FOLD_BOOST = 4 * 343, FOLD_TIME = 0.45

export class AirTrack {
  readonly group = new THREE.Group()
  readonly curtains: Curtain[] = []
  readonly chunks: Chunk[] = []
  private readonly rings: THREE.InstancedMesh
  private readonly col = new THREE.Color()

  constructor(readonly course: Course) {
    const c = course, py = c.py!, R = c.ringR, K = c.cps.length
    // ── the gates: rings standing across the line (their axis along it, level) ──
    const tor = new THREE.TorusGeometry(1, 0.022, 10, 180)
    this.rings = new THREE.InstancedMesh(tor, new THREE.MeshBasicMaterial({ color: 0xffffff }), K)
    this.rings.frustumCulled = false
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(R, R, R), p = new THREE.Vector3()
    for (let k = 0; k < K; k++) {
      const g = c.cps[k]
      q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.atan2(g.tx, g.tz))
      this.rings.setMatrixAt(k, m.compose(p.set(g.x, g.y, g.z), q, s))
      this.rings.setColorAt(k, this.col.setRGB(1, 1, 1))
    }
    this.group.add(this.rings)

    // ── the curtains: between the gates of the curtain section (u 0.04–0.24), one every other gap ──
    const u0 = (i: number) => (i - c.startI) / (c.finishI - c.startI)
    let k = 0
    for (let g = 0; g < K - 1 && this.curtains.length < MAX_CURTAINS; g++) {
      const i = Math.round((c.cps[g].i + c.cps[g + 1].i) / 2), u = u0(i)
      if (u < 0.04 || u > 0.24 || g % 2 === 1) continue
      const [tx, tz] = c.tangent(i)
      // The fold sits above the line or below it, in turn: you climb or dip to catch it.
      const hf = py[i] + (k % 2 === 0 ? -6000 : 6000)
      this.curtains.push({ x: c.px[i], z: c.pz[i], nx: tx, nz: tz, h0: py[i] - 75000, h1: py[i] + 85000, hf, fh: 3500, half: 70000, amp: 5000, wave: 26000, ph: k * 1.7, i })
      k++
    }
    // To the space pass (src/space.ts), which draws them; the world's own drifting aurora dimmed behind them.
    const U = SPACE_U
    U.uCurtN.value = this.curtains.length
    U.uAurBg.value = 0.3
    this.curtains.forEach((t, j) => {
      // (km: the space pass works in kilometres.)
      U.uCurtA.value[j].set(t.x / 1000, t.z / 1000, t.nx, t.nz)
      U.uCurtB.value[j].set(t.h0 / 1000, t.h1 / 1000, t.hf / 1000, t.fh / 1000)
      U.uCurtC.value[j].set(t.half / 1000, t.amp / 1000, t.wave / 1000, t.ph)
    })

    // ── the debris: a broken station's ice strewn along the climb (u 0.80–0.92) ──
    let seed = 99173
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    for (let i = c.startI + Math.round(0.8 * (c.finishI - c.startI)); i < c.startI + 0.92 * (c.finishI - c.startI); i += 30) {
      for (let n = rnd() < 0.5 ? 1 : 2; n > 0; n--) {
        const [tx, tz] = c.tangent(i)
        // Most well off the line (scenery that rushes past); some across it (to dodge).
        const close = rnd() < 0.3
        const lat = (rnd() * 2 - 1) * (close ? 900 : 5200), up = (rnd() * 2 - 1) * (close ? 700 : 3800)
        this.chunks.push({ x: c.px[i] - tz * lat, y: py[i] + up, z: c.pz[i] + tx * lat, r: close ? 60 + rnd() * 140 : 80 + rnd() * 320, i })
      }
    }
    const ice = new THREE.IcosahedronGeometry(1, 1)
    const pos = ice.attributes.position as THREE.BufferAttribute
    // (Lumpy, not a ball: each vertex out or in a little, the same for every chunk — they turn, so it reads.)
    for (let v = 0; v < pos.count; v++) { const kk = 0.78 + 0.44 * Math.abs(Math.sin(v * 12.9898) * 43758.5453 % 1); pos.setXYZ(v, pos.getX(v) * kk, pos.getY(v) * kk * 0.8, pos.getZ(v) * kk) }
    ice.computeVertexNormals()
    const chunkMesh = new THREE.InstancedMesh(ice, new THREE.MeshStandardMaterial({ color: 0xb9d4ee, roughness: 0.35, metalness: 0.05, emissive: 0x2a4a66, flatShading: true }), this.chunks.length)
    this.chunks.forEach((h, j) => {
      q.setFromEuler(new THREE.Euler(h.x * 0.0013, h.z * 0.0017, h.y * 0.0011))
      chunkMesh.setMatrixAt(j, m.compose(p.set(h.x, h.y, h.z), q, s.set(h.r, h.r, h.r)))
    })
    chunkMesh.frustumCulled = false
    this.group.add(chunkMesh)
  }

  /** Light the rings: the next bright and pulsing, the one after dimmer, the finish gold, passed ones faint. */
  update(next: number, time: number): void {
    const K = this.course.cps.length, pulse = 0.75 + 0.25 * Math.sin(time * 6)
    for (let k = 0; k < K; k++) {
      if (k === K - 1) this.col.setRGB(6, 3.2, 0.6).multiplyScalar(k === next ? pulse * 1.3 : 0.6)
      else if (k === next) this.col.setRGB(0.6, 3.6, 5.5).multiplyScalar(pulse)
      else if (k === next + 1) this.col.setRGB(0.4, 1.6, 2.6)
      else if (k < next) this.col.setRGB(0.25, 0.32, 0.4)
      else this.col.setRGB(0.9, 1.0, 1.2)
      this.rings.setColorAt(k, this.col)
    }
    if (this.rings.instanceColor) this.rings.instanceColor.needsUpdate = true
  }

  /** The fold of a curtain crossed between `a` and `b` this step (its index), or −1. */
  foldCrossed(a: THREE.Vector3, b: THREE.Vector3): number {
    for (let j = 0; j < this.curtains.length; j++) {
      const t = this.curtains[j]
      const sa = this.side(t, a.x, a.z), sb = this.side(t, b.x, b.z)
      if ((sa < 0) === (sb < 0)) continue
      // Where it crossed: across the course, and up.
      const f = sa / (sa - sb), x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f, z = a.z + (b.z - a.z) * f
      const across = (x - t.x) * t.nz - (z - t.z) * t.nx
      if (Math.abs(across) < t.half && Math.abs(y - t.hf) < t.fh) return j
    }
    return -1
  }
  /** Signed distance (m) through curtain t's wavy sheet at (x, z). */
  private side(t: Curtain, x: number, z: number): number {
    const dx = x - t.x, dz = z - t.z
    const s = dx * t.nz - dz * t.nx
    return dx * t.nx + dz * t.nz - t.amp * Math.sin(s / t.wave + t.ph)
  }

  /** A chunk met between `a` and `b` (craft radius `cr`), near polyline index `idx`: true if hit. */
  chunkHit(a: THREE.Vector3, b: THREE.Vector3, idx: number, cr: number): boolean {
    const span = 12 + Math.hypot(b.x - a.x, b.z - a.z) / 40
    for (const h of this.chunks) {
      if (Math.abs(h.i - idx) > span + 12) continue
      // The closest point of the step's segment to the chunk.
      const ex = b.x - a.x, ey = b.y - a.y, ez = b.z - a.z, L = ex * ex + ey * ey + ez * ez
      const u = L > 0 ? Math.min(1, Math.max(0, ((h.x - a.x) * ex + (h.y - a.y) * ey + (h.z - a.z) * ez) / L)) : 0
      const dx = a.x + ex * u - h.x, dy = a.y + ey * u - h.y, dz = a.z + ez * u - h.z
      const rr = h.r * 0.85 + cr
      if (dx * dx + dy * dy + dz * dz < rr * rr) return true
    }
    return false
  }
}

/** The plasma sheath: a bow shock round a craft's nose, flaring back past its wings, as the air heats it (0 … 1):
 *  a thin rim of light (the shock seen edge-on), orange to white with the heat, streaming and flickering. */
export function makePlasma(): { mesh: THREE.Mesh; set: (heat: number, time: number) => void } {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uHeat: { value: 0 }, uT: { value: 0 } },
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV; varying float vZ;
      void main() {
        // A sphere flared into a shock: narrow at the nose (+z), widening and stretched behind.
        vec3 p = position;
        float back = clamp(0.5 - 0.5 * p.z, 0.0, 1.0);
        p.xy *= mix(0.35, 1.1, sqrt(back));
        p.z = p.z > 0.0 ? p.z * 0.45 : p.z * 1.05;
        vZ = position.z;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uHeat, uT; varying vec3 vN; varying vec3 vV; varying float vZ;
      void main() {
        float rim = pow(1.0 - abs(dot(vN, vV)), 3.5);
        // Brightest at the nose, fading down the trailing shock; flickering, streaming.
        float nose = smoothstep(-0.45, 0.75, vZ);
        float fl = 0.75 + 0.25 * sin(uT * 41.0 + vZ * 11.0) * sin(uT * 27.0 - vZ * 5.0);
        float h = uHeat;
        vec3 c = mix(vec3(1.4, 0.42, 0.12), vec3(2.0, 1.6, 1.3), smoothstep(0.6, 1.0, h));
        gl_FragColor = vec4(c * rim * nose * fl * smoothstep(0.15, 0.85, h) * 0.55, 1.0);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat)
  mesh.scale.set(4.2, 2.4, 9)
  mesh.position.set(0, 0.3, 2.2)
  mesh.frustumCulled = false
  mesh.visible = false
  return {
    mesh,
    set(heat, time) {
      mesh.visible = heat > 0.15
      mat.uniforms.uHeat.value = heat
      mat.uniforms.uT.value = time
    },
  }
}
