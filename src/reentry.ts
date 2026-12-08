// RE-ENTRY (docs/REENTRY.md): what falls with you through the burn — the station's pieces re-entering beside the field,
// glowing, trailing fire, a little slower than you so you overtake them — and its hulk over the deorbit. Where each piece is
// is a function of the race clock (the same in a replay and a savestate). Not solid: they keep 150 m and more off the line.
// (Through the burn and the dive, 10–52 s, there was nothing near: one view for 42 s — the art critic.)
import * as THREE from 'three'
import type { Course } from './course'

interface Piece { i: number; lat: number; up: number; v: number; t0: number; r: number; spin: number }

/** About when the field passes z (race clock, s) — measured on the pack. */
const fieldAt = (z: number) => 18 + (z - 105000) / 3900

export class Burners {
  readonly group = new THREE.Group()
  private readonly pieces: Piece[] = []
  private readonly body: THREE.InstancedMesh
  private readonly tail: THREE.InstancedMesh
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly e = new THREE.Euler()
  private readonly v = new THREE.Vector3()
  private readonly s = new THREE.Vector3()

  constructor(private readonly course: Course) {
    const c = course
    let seed = 4401
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    // 56 pieces over the burn (95–200 km): most 150–800 m beside or below the line, a few above it.
    for (let k = 0; k < 56; k++) {
      const z = 95000 + rnd() * 105000
      let i = c.startI
      while (i < c.n - 1 && c.pz[i] < z) i++
      const side = rnd() < 0.5 ? -1 : 1
      this.pieces.push({ i, lat: side * (150 + rnd() * 650), up: -600 + rnd() * 850, v: 2600 + rnd() * 900, t0: fieldAt(z), r: 14 + rnd() * 36, spin: rnd() * 6.283 })
    }
    const rock = new THREE.IcosahedronGeometry(1, 0)
    const p = rock.attributes.position as THREE.BufferAttribute
    for (let j = 0; j < p.count; j++) { const kk = 0.7 + 0.5 * Math.abs((Math.sin(j * 12.9898) * 43758.5453) % 1); p.setXYZ(j, p.getX(j) * kk, p.getY(j) * kk * 0.7, p.getZ(j) * kk) }
    rock.computeVertexNormals()
    // Glowing white-hot to orange: past bloom's threshold, unlit (the plasma's own light).
    this.body = new THREE.InstancedMesh(rock, new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 0.9, 0.3) }), this.pieces.length)
    // Its fire: a long additive flame behind it, along its travel.
    const flame = new THREE.ConeGeometry(1, 1, 10, 1, true)
    flame.translate(0, -0.5, 0)
    flame.rotateX(Math.PI / 2)
    const fm = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying float vT; void main() { vT = -position.z; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying float vT; void main() { float a = (1.0 - vT) * (1.0 - vT); gl_FragColor = vec4(mix(vec3(2.6, 1.2, 0.45), vec3(1.2, 0.25, 0.08), vT) * a, 1.0); }',
    })
    this.tail = new THREE.InstancedMesh(flame, fm, this.pieces.length)
    for (const im of [this.body, this.tail]) { im.frustumCulled = false; this.group.add(im) }
    this.group.visible = false
  }

  /** Where each is at the race clock (none off a race). */
  update(clock: number | null): void {
    this.group.visible = clock !== null
    if (clock === null) return
    const c = this.course, py = c.py!
    let k = 0
    for (const P of this.pieces) {
      const s = (clock - P.t0) * P.v
      // (Only round the field's time with it: before, it hasn't broken up yet; long after, it has burnt away.)
      if (clock < P.t0 - 6 || clock > P.t0 + 8) continue
      const j = Math.max(0, Math.min(c.n - 2, P.i + Math.round(s / 40)))
      const [tx, tz] = c.tangent(j), slope = (py[j + 1] - py[j]) / 40
      const x = c.px[j] - tz * P.lat, z = c.pz[j] + tx * P.lat, y = py[j] + P.up
      this.e.set(clock * 1.7 + P.spin, clock * 1.1 + P.spin * 2, 0)
      this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(P.r, P.r, P.r))
      this.body.setMatrixAt(k, this.m)
      // The flame streams back along its travel (the line's way, down its slope), ~20× its size.
      const fl = new THREE.Vector3(tx, slope, tz).normalize()
      this.q.setFromUnitVectors(new THREE.Vector3(0, 0, -1), fl.negate())
      this.m.compose(this.v, this.q, this.s.set(P.r * 1.3, P.r * 1.3, P.r * 22))
      this.tail.setMatrixAt(k, this.m)
      k++
    }
    for (const im of [this.body, this.tail]) { im.count = k; im.instanceMatrix.needsUpdate = true }
  }
}
