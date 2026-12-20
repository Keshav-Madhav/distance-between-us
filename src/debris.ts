// Wreckage: real pieces of hull (plates, fins, nacelle chunks) thrown off in a crash — pooled, one
// instanced draw, simple physics (gravity, drag, tumbling, bouncing and skidding on the sand).
import * as THREE from 'three'
import { groundH } from './terrain'
import { patchStandard } from './shaders'

const N = 240 // (90 before the big wrecks: one at Mach 10 throws ~100 pieces)

interface Piece {
  on: boolean
  /** Its heat at the start (0–1): glowing orange, cooling to its scorched colour over ~1.2 s. */
  hot: number
  age: number
  p: THREE.Vector3
  v: THREE.Vector3
  q: THREE.Quaternion
  w: THREE.Vector3
  s: THREE.Vector3
  life: number
  smoke: boolean
  col: THREE.Color
}

const _q = new THREE.Quaternion()
const _e = new THREE.Euler()
const _m = new THREE.Matrix4()
const _c = new THREE.Color()
const _s = new THREE.Vector3()
const _char = new THREE.Color(0x261a13)

export class Debris {
  readonly mesh: THREE.InstancedMesh
  private readonly heatA: THREE.InstancedBufferAttribute
  private readonly pieces: Piece[] = []
  /** Called for burning pieces each frame (the caller adds smoke). */
  onSmoke: ((x: number, y: number, z: number, vx: number, vz: number) => void) | null = null

  constructor(env: THREE.Texture) {
    // (Rougher, less of a mirror, and the pieces crumpled, thick and scorched: thin flat plates in clean paint, glinting,
    //  read as "dozens of flat white, orange and black cards, like confetti" — the art critic, the replay, 2026-12-17.)
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78, metalness: 0.22, envMap: env, flatShading: true })
    patchStandard(mat)
    // (Hot, it glows from its edges — emissive, so it blooms — cooling over ~0.9 s: orange in its colour read as "orange
    //  paint, foam" — the art critic. aHeat per instance; the rim term is where the faces turn away from you.)
    const prevC = mat.onBeforeCompile
    mat.onBeforeCompile = (sh, r) => {
      prevC.call(mat, sh, r)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aHeat;\nvarying float vHeat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHeat = aHeat;')
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vHeat;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nif (vHeat > 0.0) { float rim = pow(1.0 - abs(dot(normalize(normal), normalize(vViewPosition))), 1.4); totalEmissiveRadiance += vec3(2.8, 0.8, 0.13) * vHeat * (0.2 + 1.8 * rim); }')
    }
    // A crumpled, torn chunk of hull: a thick plate, one end folded, every vertex knocked about (the same for each — one
    // geometry — but tumbling and scaled differently it never reads twice).
    const g = new THREE.BoxGeometry(1, 0.34, 1, 3, 1, 3)
    const pos = g.attributes.position as THREE.BufferAttribute
    const h = (i: number, k: number): number => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v) - 0.5 }
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), key = Math.round(x * 6) * 31 + Math.round(z * 6) * 7 + (y > 0 ? 3 : 0)
      pos.setXYZ(i, x + h(key, 1) * 0.22, y + (x > 0.15 ? (x - 0.15) * 0.7 : 0) + h(key, 2) * 0.2, z + h(key, 3) * 0.22)
    }
    g.computeVertexNormals()
    this.heatA = new THREE.InstancedBufferAttribute(new Float32Array(N), 1).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aHeat', this.heatA)
    this.mesh = new THREE.InstancedMesh(g, mat, N)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < N; i++) {
      this.pieces.push({ on: false, hot: 0, age: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), q: new THREE.Quaternion(), w: new THREE.Vector3(), s: new THREE.Vector3(), life: 0, smoke: false, col: new THREE.Color() })
      this.mesh.setColorAt(i, _c.set(0xffffff))
    }
  }

  /** Throw n pieces from (x, y, z) carried by (vx, vy, vz), in the craft's paint colours. */
  burst(x: number, y: number, z: number, vx: number, vy: number, vz: number, n: number, spread: number, body: number, trim: number): void {
    const R = Math.random
    // (Fewer and bigger: a cloud of small ones read as confetti.)
    n = Math.ceil(n * 0.6)
    for (let k = 0; k < n; k++) {
      let i = this.pieces.findIndex((p) => !p.on)
      if (i < 0) i = Math.floor(R() * N)
      const p = this.pieces[i]
      p.on = true
      p.life = 3 + R() * 3
      // (Glowing hot when thrown, cooling: clean chunks read as "toy blocks, styrofoam" — the art critic, the replay.)
      p.age = 0; p.hot = R() < 0.7 ? 0.6 + R() * 0.4 : 0
      p.smoke = R() < 0.6
      p.p.set(x + (R() - 0.5) * 3, y + R() * 1.5, z + (R() - 0.5) * 3)
      p.v.set(vx * (0.55 + R() * 0.35) + (R() - 0.5) * spread, vy + 10 + R() * spread * 0.6, vz * (0.55 + R() * 0.35) + (R() - 0.5) * spread)
      p.q.setFromEuler(_e.set(R() * 6, R() * 6, R() * 6))
      p.w.set((R() - 0.5) * 30, (R() - 0.5) * 30, (R() - 0.5) * 30)
      const big = R() < 0.32
      p.s.set(big ? 1.6 + R() * 1.6 : 0.5 + R() * 0.8, 0.8 + R() * 0.7, big ? 1 + R() * 1.4 : 0.4 + R() * 0.7)
      // Scorched: its paint mixed toward char, some burnt nearly black.
      p.col.set(R() < 0.55 ? body : R() < 0.5 ? 0x16181c : trim).lerp(_char, R() < 0.5 ? 0.78 + R() * 0.17 : 0.45 + R() * 0.3)
    }
  }

  clear(): void { for (const p of this.pieces) p.on = false; this.mesh.count = 0 }

  shift(dx: number, dz: number): void { for (const p of this.pieces) { p.p.x += dx; p.p.z += dz } }

  update(dt: number, cam?: THREE.Vector3): void {
    let n = 0
    for (let i = 0; i < N; i++) {
      const p = this.pieces[i]
      if (!p.on) continue
      p.life -= dt
      if (p.life <= 0) { p.on = false; continue }
      p.v.y -= 30 * dt
      p.v.multiplyScalar(Math.exp(-0.35 * dt))
      p.p.addScaledVector(p.v, dt)
      const g = groundH(p.p.x, p.p.z) + 0.2 * p.s.y
      if (p.p.y < g) {
        p.p.y = g
        if (p.v.y < -4) { p.v.y *= -0.3; p.w.multiplyScalar(0.6) } else p.v.y = 0
        // Skidding to a stop.
        const f = Math.exp(-3 * dt)
        p.v.x *= f; p.v.z *= f
        p.w.multiplyScalar(Math.exp(-4 * dt))
      }
      _q.setFromEuler(_e.set(p.w.x * dt, p.w.y * dt, p.w.z * dt))
      p.q.multiply(_q)
      p.age += dt
      // (Smaller right at the lens: a chunk a metre off filled a quarter of the frame.)
      const near = cam ? 0.25 + 0.75 * Math.min(1, p.p.distanceTo(cam) / 25) : 1
      const shrink = Math.min(1, p.life * 2) * near
      _m.compose(p.p, p.q, _s.copy(p.s).multiplyScalar(shrink))
      this.mesh.setMatrixAt(n, _m)
      ;(this.heatA.array as Float32Array)[n] = p.hot * Math.max(0, 1 - p.age / 0.9)
      this.mesh.setColorAt(n, p.col)
      if (p.smoke && this.onSmoke) this.onSmoke(p.p.x, p.p.y, p.p.z, p.v.x, p.v.z)
      n++
    }
    this.mesh.count = n
    this.heatA.needsUpdate = true
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
