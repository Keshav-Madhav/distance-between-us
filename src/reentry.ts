// RE-ENTRY (docs/REENTRY.md): what falls with you through the burn — the station's pieces re-entering beside the field,
// glowing, trailing fire, a little slower than you so you overtake them — and its hulk over the deorbit. Where each piece is
// is a function of the race clock (the same in a replay and a savestate). Not solid: they keep 150 m and more off the line.
// (Through the burn and the dive, 10–52 s, there was nothing near: one view for 42 s — the art critic.)
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Course } from './course'
import { groundH, RE, reRunwayX } from './terrain'
import { patchStandard } from './shaders'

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

/** The airfield at the end of the run: its lights — the edges, the threshold's green bar, the approach's line and crossbar,
 *  the sequenced "rabbit" running to the threshold at 2 Hz, the four PAPI lights (red or white by how high you come in) —
 *  as sprites never under 3 px (painted on the ground they were sub-pixel dots by day — the art critic); and a tower, three
 *  hangars and a windsock beside it, ~300 m to its left (lit by the low sun, facing the runway). One draw each. */
export class Airfield {
  readonly group = new THREE.Group()
  private readonly pos: Float32Array
  private readonly col: Float32Array
  private readonly geo = new THREE.BufferGeometry()
  private readonly mat: THREE.ShaderMaterial
  private readonly rabbit0: number
  private readonly papi0: number
  private readonly papiAt = new THREE.Vector3()

  constructor() {
    const P: number[] = [], C: number[] = []
    const z0 = RE.z0, L = RE.z1 - RE.z0, hw = RE.half
    const at = (ru: number, rv: number, r: number, g: number, b: number) => { const z = z0 + rv; P.push(reRunwayX(z) + ru, RE.level + 1.5, z); C.push(r, g, b) }
    // The edges every 60 m, warm white; the last 600 m amber; the far end red across it.
    for (let v = 0; v <= L; v += 60) for (const s of [-1, 1]) { const amb = v > L - 600; at(s * (hw + 2), v, 1.0, amb ? 0.6 : 0.85, amb ? 0.15 : 0.55) }
    for (let u = -hw + 6; u <= hw - 6; u += 12) at(u, L + 2, 1.0, 0.08, 0.05)
    // The threshold: a green bar across, and wing bars past the edges.
    for (let u = -hw - 30; u <= hw + 30; u += 8) at(u, -3, 0.2, 1.0, 0.35)
    // The approach: the centreline for 900 m, three abreast, and a crossbar at 300 m.
    for (let v = -900; v < -10; v += 30) for (const u of [-4, 0, 4]) at(u, v, 1.0, 0.92, 0.8)
    for (let u = -36; u <= 36; u += 6) at(u, -300, 1.0, 0.92, 0.8)
    // The rabbit: 15 flashers down the approach (one lit at a time, running in).
    this.rabbit0 = P.length / 3
    for (let v = -900; v <= -60; v += 60) at(0, v, 1, 1, 1)
    // PAPI: four abreast left of the runway (x is the pilot's left) at the aiming point.
    this.papi0 = P.length / 3
    for (let k = 0; k < 4; k++) at(hw + 30 + k * 12, 470, 1, 1, 1)
    this.papiAt.set(reRunwayX(z0 + 470) + hw + 48, RE.level + 1.5, z0 + 470)
    this.pos = new Float32Array(P); this.col = new Float32Array(C)
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3))
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) }, uA: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; uniform float uPx, uA; varying vec3 vCol;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(1.0, -mv.z);
          // (Never under 3 px; fading out past ~9 km so the airfield isn't a bright speck seen from the sky.)
          vCol = aCol * 2.5 * uA * (1.0 - smoothstep(6000.0, 12000.0, d));
          gl_PointSize = uPx * clamp(4200.0 / d, 3.0, 11.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
          if (r > 1.0) discard;
          gl_FragColor = vec4(vCol * (exp(-r * 6.0) + 0.25 * exp(-r * 2.0)), 1.0);
        }`,
    })
    const pts = new THREE.Points(this.geo, this.mat)
    pts.frustumCulled = false
    pts.renderOrder = 5
    this.group.add(pts)
    this.group.add(this.buildings())
  }

  /** The tower, the hangars and the windsock: merged, vertex-coloured, lit by the world. */
  private buildings(): THREE.Mesh {
    const parts: THREE.BufferGeometry[] = []
    // (Where the final and the roll-out pass them, ~170 m off the runway's edge: 300 m off and 3 km down it, at Mach 8 they
    //  were grey specks gone in a tenth of a second.)
    const zc = RE.z0 + 2000, side = RE.half + 170
    const put = (g: THREE.BufferGeometry, x: number, y: number, z: number, c: THREE.Color, ry = 0) => {
      const gg = g.index ? g.toNonIndexed() : g
      gg.rotateY(ry); gg.translate(x, y, z)
      const n = gg.attributes.position.count, cc = new Float32Array(n * 3)
      for (let i = 0; i < n; i++) { cc[i * 3] = c.r; cc[i * 3 + 1] = c.g; cc[i * 3 + 2] = c.b }
      gg.setAttribute('color', new THREE.BufferAttribute(cc, 3))
      gg.deleteAttribute('uv')
      parts.push(gg)
    }
    const gAt = (x: number, z: number, r: number) => Math.min(groundH(x - r, z - r), groundH(x + r, z - r), groundH(x - r, z + r), groundH(x + r, z + r), groundH(x, z)) - 1
    // The tower: a concrete shaft, a dark glass cab, its roof and a red beacon's mast.
    {
      const z = zc - 400, x = reRunwayX(z) + side + 30, y = gAt(x, z, 12)
      put(new THREE.CylinderGeometry(7, 9.5, 62, 14), x, y + 31, z, new THREE.Color(0.78, 0.74, 0.68))
      put(new THREE.CylinderGeometry(15, 12, 10, 14), x, y + 67, z, new THREE.Color(0.05, 0.09, 0.12))
      put(new THREE.CylinderGeometry(17, 17, 2.4, 14), x, y + 73, z, new THREE.Color(0.6, 0.57, 0.52))
      put(new THREE.CylinderGeometry(0.5, 0.5, 10, 6), x, y + 79, z, new THREE.Color(0.85, 0.2, 0.15))
    }
    // Three hangars: half-cylinders, their doors to the runway, an apron of concrete before them.
    for (let k = 0; k < 3; k++) {
      const z = zc + k * 150, x = reRunwayX(z) + side + 60, y = gAt(x, z, 60)
      const h = new THREE.CylinderGeometry(44, 44, 120, 20, 1, false, 0, Math.PI)
      h.rotateZ(Math.PI / 2); h.rotateY(Math.PI / 2)
      put(h, x, y, z, k === 1 ? new THREE.Color(0.66, 0.64, 0.6) : new THREE.Color(0.76, 0.72, 0.66), Math.PI / 2)
      put(new THREE.BoxGeometry(84, 34, 2), x - 61, y + 17, z, new THREE.Color(0.28, 0.3, 0.33), Math.PI / 2)
    }
    {
      const z = zc + 150, x = reRunwayX(z) + RE.half + 115, y = gAt(x, z, 140)
      put(new THREE.BoxGeometry(110, 1.4, 520), x, y + 0.7, z, new THREE.Color(0.55, 0.53, 0.5))
    }
    // The windsock: a mast and an orange sock streaming off the runway's far side.
    {
      const z = RE.z0 + 350, x = reRunwayX(z) - RE.half - 60, y = gAt(x, z, 3)
      put(new THREE.CylinderGeometry(0.6, 0.8, 14, 6), x, y + 7, z, new THREE.Color(0.8, 0.8, 0.8))
      const sock = new THREE.CylinderGeometry(2.2, 1.2, 12, 8, 1, true)
      sock.rotateZ(-Math.PI / 2 + 0.2)
      put(sock, x - 6, y + 12.5, z, new THREE.Color(1.0, 0.42, 0.08), 0.5)
    }
    const g = mergeGeometries(parts)
    g.computeVertexNormals()
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.05, side: THREE.DoubleSide })
    patchStandard(m, { shadow: true })
    const mesh = new THREE.Mesh(g, m)
    mesh.frustumCulled = true
    return mesh
  }

  /** The lights by the clock (the rabbit runs; the PAPI reads how high the camera comes in), shown low down only. */
  update(time: number, cam: THREE.Vector3): void {
    const agl = cam.y - RE.level
    const a = 1 - THREE.MathUtils.smoothstep(agl, 6000, 15000)
    this.group.visible = a > 0
    if (!this.group.visible) return
    this.mat.uniforms.uA.value = a
    const n = 15, lit = Math.floor((time * 2 % 1) * n)
    for (let k = 0; k < n; k++) { const i = (this.rabbit0 + k) * 3, on = k === lit ? 1.6 : 0; this.col[i] = on; this.col[i + 1] = on; this.col[i + 2] = on }
    // PAPI: from the inner light out, white above 3.5°, 3.17°, 2.83°, 2.5° — on the slope two red, two white.
    const ang = (Math.atan2(cam.y - this.papiAt.y, Math.max(1, this.papiAt.z - cam.z)) * 180) / Math.PI
    const th = [3.5, 3.17, 2.83, 2.5]
    for (let k = 0; k < 4; k++) {
      const i = (this.papi0 + k) * 3, white = cam.z < this.papiAt.z && ang > th[k]
      this.col[i] = 1; this.col[i + 1] = white ? 1 : 0.06; this.col[i + 2] = white ? 1 : 0.04
    }
    this.geo.attributes.aCol.needsUpdate = true
  }
}
