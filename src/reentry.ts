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
  private readonly bodyDir: THREE.InstancedBufferAttribute
  private readonly fire: THREE.InstancedBufferGeometry
  private readonly fireMat: THREE.ShaderMaterial
  private readonly glow: THREE.BufferGeometry
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly e = new THREE.Euler()
  private readonly v = new THREE.Vector3()
  private readonly s = new THREE.Vector3()
  private readonly d = new THREE.Vector3()
  private readonly t0: number
  private readonly t1: number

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
    const N = this.pieces.length
    this.t0 = Math.min(...this.pieces.map((P) => P.t0)); this.t1 = Math.max(...this.pieces.map((P) => P.t0))
    const rock = new THREE.IcosahedronGeometry(1, 1)
    const p = rock.attributes.position as THREE.BufferAttribute
    for (let j = 0; j < p.count; j++) { const kk = 0.7 + 0.5 * Math.abs((Math.sin(j * 12.9898) * 43758.5453) % 1); p.setXYZ(j, p.getX(j) * kk, p.getY(j) * kk * 0.7, p.getZ(j) * kk) }
    rock.computeVertexNormals()
    // The body: charred, white-hot on the face it meets the air with (its travel), dark on its lee. (Flat bright, unlit, it
    // read as a pale paper polygon.)
    this.bodyDir = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)
    rock.setAttribute('aDir', this.bodyDir)
    this.body = new THREE.InstancedMesh(rock, new THREE.ShaderMaterial({
      vertexShader: /* glsl */ `
        attribute vec3 aDir; varying float vHot;
        void main() {
          vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vHot = dot(n, aDir);
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vHot;
        void main() {
          float h = smoothstep(-0.35, 0.85, vHot);
          gl_FragColor = vec4(mix(vec3(0.09, 0.035, 0.02), vec3(2.6, 1.15, 0.4), h * h), 1.0);
        }`,
    }), N)
    // Its fire: a soft ribbon turned to the eye, streaming back along its travel ~26× its size — white-yellow at its head,
    // orange, a dark red tail — flickering. (A solid cone seen from the side was a flat yellow wedge.)
    const fg = new THREE.InstancedBufferGeometry()
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3))
    fg.setIndex([0, 1, 2, 2, 1, 3])
    fg.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3))
    fg.setAttribute('aDir', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3))
    fg.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(N), 1))
    fg.instanceCount = 0
    this.fire = fg
    this.fireMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform float uT; attribute vec3 aPos, aDir; attribute float aR; varying vec2 vQ; varying float vS;
        void main() {
          vec3 c = (viewMatrix * vec4(aPos, 1.0)).xyz, d = normalize(mat3(viewMatrix) * -aDir);
          float dist = length(c);
          vec3 side = normalize(cross(d, c / max(dist, 1e-3)) + vec3(1e-4));
          vS = fract(aR * 7.31);
          float len = aR * 26.0 * (0.88 + 0.12 * sin(uT * 7.0 + vS * 40.0));
          float w = max(aR * 2.4 * (1.0 - 0.5 * position.y), dist * 0.0018);
          vQ = position.xy;
          gl_Position = projectionMatrix * vec4(c + d * (position.y * len - aR * 0.5) + side * (position.x * w), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec2 vQ; varying float vS;
        void main() {
          float y = vQ.y;
          float across = exp(-vQ.x * vQ.x * 12.0 * (1.0 + 2.5 * y));
          float along = smoothstep(0.0, 0.05, y) * pow(1.0 - y, 1.4);
          float flick = 0.7 + 0.3 * sin(y * 22.0 - uT * 26.0 + vS * 31.0) * sin(y * 9.0 - uT * 11.0 + vS * 17.0);
          vec3 col = mix(vec3(2.6, 2.1, 1.4), vec3(2.2, 0.75, 0.18), smoothstep(0.0, 0.22, y));
          col = mix(col, vec3(0.55, 0.07, 0.03), smoothstep(0.3, 1.0, y));
          gl_FragColor = vec4(col * across * along * flick, 1.0);
        }`,
    })
    const fm = new THREE.Mesh(fg, this.fireMat)
    // Round its head, the fire's glow: a soft orange sprite, larger the nearer.
    this.glow = new THREE.BufferGeometry()
    this.glow.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    this.glow.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(N), 1))
    const gm = new THREE.Points(this.glow, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
      vertexShader: /* glsl */ `
        attribute float aR; uniform float uPx;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uPx * clamp(aR * 2600.0 / max(1.0, -mv.z), 4.0, 160.0); }`,
      fragmentShader: /* glsl */ `
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = exp(-r * 5.0) * 0.85; gl_FragColor = vec4(vec3(2.2, 0.95, 0.3) * a, 1.0); }`,
    }))
    for (const o of [this.body, fm, gm]) { o.frustumCulled = false; this.group.add(o) }
    fm.renderOrder = 5; gm.renderOrder = 5
    this.group.visible = false
  }

  /** Where each is at the race clock (none off a race). */
  update(clock: number | null, time = 0): void {
    this.group.visible = clock !== null && clock > this.t0 - 6 && clock < this.t1 + 8
    if (clock === null || !this.group.visible) return
    const c = this.course, py = c.py!
    const fp = this.fire.attributes.aPos.array as Float32Array, fd = this.fire.attributes.aDir.array as Float32Array, fr = this.fire.attributes.aR.array as Float32Array
    const gp = this.glow.attributes.position.array as Float32Array, gr = this.glow.attributes.aR.array as Float32Array
    const bd = this.bodyDir.array as Float32Array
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
      const dd = this.d.set(tx, slope, tz).normalize()
      bd[k * 3] = dd.x; bd[k * 3 + 1] = dd.y; bd[k * 3 + 2] = dd.z
      fp[k * 3] = x; fp[k * 3 + 1] = y; fp[k * 3 + 2] = z
      fd[k * 3] = dd.x; fd[k * 3 + 1] = dd.y; fd[k * 3 + 2] = dd.z
      fr[k] = P.r
      gp[k * 3] = x + dd.x * P.r * 0.6; gp[k * 3 + 1] = y + dd.y * P.r * 0.6; gp[k * 3 + 2] = z + dd.z * P.r * 0.6
      gr[k] = P.r
      k++
    }
    this.body.count = k; this.body.instanceMatrix.needsUpdate = true; this.bodyDir.needsUpdate = true
    this.fire.instanceCount = k
    for (const a of ['aPos', 'aDir', 'aR']) this.fire.attributes[a].needsUpdate = true
    this.glow.setDrawRange(0, k)
    this.glow.attributes.position.needsUpdate = true; this.glow.attributes.aR.needsUpdate = true
    this.fireMat.uniforms.uT.value = time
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

// ── The station (docs/REENTRY.md): its wreckage in orbit — lattice truss, solar wings, pressurised modules — in place of
//    AURORA's ice (pale-blue lumps said nothing of a station — the art critic), and its hulk over the deorbit. ──

/** Vertex-coloured, merged: each part from boxes and cylinders. */
function paint(g: THREE.BufferGeometry, c: THREE.Color): THREE.BufferGeometry {
  const gg = g.index ? g.toNonIndexed() : g
  const n = gg.attributes.position.count, cc = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { cc[i * 3] = c.r; cc[i * 3 + 1] = c.g; cc[i * 3 + 2] = c.b }
  gg.setAttribute('color', new THREE.BufferAttribute(cc, 3))
  if (gg.attributes.uv) gg.deleteAttribute('uv')
  if (gg.attributes.normal) gg.deleteAttribute('normal')
  return gg
}
const METAL = new THREE.Color(0.62, 0.64, 0.68), DARKM = new THREE.Color(0.28, 0.3, 0.33), WHITE = new THREE.Color(0.9, 0.89, 0.86), GOLD = new THREE.Color(0.85, 0.62, 0.18)
/** A length of square lattice truss along z: four longerons, a frame every `bay`, a diagonal in each bay's faces. */
function truss(len: number, w: number, bay: number, bar: number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = []
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) out.push(paint(new THREE.BoxGeometry(bar, bar, len).translate((sx * w) / 2, (sy * w) / 2, 0), METAL))
  const nb = Math.max(1, Math.round(len / bay))
  for (let k = 0; k <= nb; k++) {
    const z = -len / 2 + (k * len) / nb
    out.push(paint(new THREE.BoxGeometry(w, bar * 0.8, bar * 0.8).translate(0, w / 2, z), DARKM), paint(new THREE.BoxGeometry(w, bar * 0.8, bar * 0.8).translate(0, -w / 2, z), DARKM))
    out.push(paint(new THREE.BoxGeometry(bar * 0.8, w, bar * 0.8).translate(w / 2, 0, z), DARKM), paint(new THREE.BoxGeometry(bar * 0.8, w, bar * 0.8).translate(-w / 2, 0, z), DARKM))
    if (k < nb) {
      const d = Math.hypot(w, len / nb), a = Math.atan2(w, len / nb)
      for (const sx of [-1, 1]) out.push(paint(new THREE.BoxGeometry(bar * 0.6, bar * 0.6, d).rotateY(sx * a).translate(0, (sx * w) / 2, z + len / nb / 2), DARKM))
    }
  }
  return out
}
/** A pressurised module along z: a white drum, gold foil bands, dark ends. */
function moduleGeo(len: number, r: number): THREE.BufferGeometry[] {
  const out = [paint(new THREE.CylinderGeometry(r, r, len, 16).rotateX(Math.PI / 2), WHITE)]
  for (const z of [-len * 0.28, len * 0.18]) out.push(paint(new THREE.CylinderGeometry(r * 1.04, r * 1.04, len * 0.14, 16).rotateX(Math.PI / 2).translate(0, 0, z), GOLD))
  for (const s of [-1, 1]) out.push(paint(new THREE.CylinderGeometry(r * 0.55, r * 0.8, len * 0.08, 16).rotateX(Math.PI / 2).translate(0, 0, (s * len) / 2 + s * len * 0.04), DARKM))
  return out
}
let wingTex: THREE.CanvasTexture | null = null
/** The solar wings' cells: dark blue panels in a pale grid (the panel's own glint, emissive a little so it reads in shade). */
function wingMaterial(): THREE.MeshStandardMaterial {
  if (!wingTex) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64
    const x = cv.getContext('2d')!
    x.fillStyle = '#b8c0cc'; x.fillRect(0, 0, 64, 64)
    for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { x.fillStyle = (i + j) % 3 ? '#14254a' : '#1a2f5c'; x.fillRect(i * 16 + 1.5, j * 16 + 1.5, 13, 13) }
    wingTex = new THREE.CanvasTexture(cv)
    wingTex.wrapS = wingTex.wrapT = THREE.RepeatWrapping
    wingTex.colorSpace = THREE.SRGBColorSpace
    wingTex.anisotropy = 4
  }
  return new THREE.MeshStandardMaterial({ map: wingTex, emissiveMap: wingTex, emissive: new THREE.Color(0.18, 0.24, 0.4), roughness: 0.35, metalness: 0.4, side: THREE.DoubleSide })
}
/** A solar wing in its frame: `w` across (y), `len` along (z), its cells repeated `rep` times along. */
function wingGeo(len: number, w: number, rep: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w * 0.02, w, len)
  const uv = g.attributes.uv as THREE.BufferAttribute
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * rep)
  return g
}
// (A little light of its own: in the planet's shade the parts were black cut-outs against it.)
const partMat = () => new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, emissive: new THREE.Color(0.16, 0.16, 0.17) })

/** The wreckage's three kinds, each fit within a unit radius (a chunk's r scales it — its hit radius unchanged). */
export function wreckageMeshes(n: [number, number, number]): [THREE.InstancedMesh, THREE.InstancedMesh, THREE.InstancedMesh] {
  const tg = mergeGeometries(truss(1.9, 0.26, 0.24, 0.035)); tg.computeVertexNormals()
  const mg = mergeGeometries(moduleGeo(1.6, 0.36)); mg.computeVertexNormals()
  const wg = wingGeo(1.8, 0.75, 6)
  // (A wing with its root's stub of truss: a wing alone read as a pane of glass.)
  return [new THREE.InstancedMesh(tg, partMat(), n[0]), new THREE.InstancedMesh(wg, wingMaterial(), n[1]), new THREE.InstancedMesh(mg, partMat(), n[2])]
}

/** The station's hulk: what's left of its spine, ~1.8 km of truss, modules still on it and two torn off beside it, a pair
 *  of wings at one end and a broken one, tumbling slowly — over the deorbit, beside the rings' tube (the field passes it
 *  ~2.5 km off, outside the tube's 1.85 km). Not solid: no pilot's aim goes there. */
export class Hulk {
  readonly group = new THREE.Group()
  constructor(course: Course, z: number) {
    const c = course
    let i = c.startI
    while (i < c.finishI && c.pz[i] < z) i++
    const [tx, tz] = c.tangent(i)
    const parts: THREE.BufferGeometry[] = []
    parts.push(...truss(1800, 46, 60, 3.2))
    for (const [zz, side, tilt] of [[-520, 1, 0], [-120, -1, 0.05], [300, 1, -0.04], [610, -1, 0]] as [number, number, number][]) {
      for (const g of moduleGeo(150, 24)) parts.push(g.rotateY(Math.PI / 2 + tilt).translate(side * 100, 0, zz))
    }
    const hull = mergeGeometries(parts); hull.computeVertexNormals()
    const body = new THREE.Mesh(hull, partMat())
    const wm = wingMaterial()
    const wings = new THREE.Group()
    for (const [zz, side, a, broken] of [[820, 1, 0, 0], [820, -1, 0.06, 0], [-860, 1, 0.5, 1]] as [number, number, number, number][]) {
      const L = broken ? 170 : 360
      const w = new THREE.Mesh(wingGeo(L, 70, broken ? 5 : 10), wm)
      w.rotation.set(a, Math.PI / 2, broken ? 0.35 : 0)
      w.position.set(side * (60 + L / 2), 0, zz)
      wings.add(w)
    }
    const st = new THREE.Group()
    st.add(body, wings)
    // Two modules torn off, drifting beside it.
    for (const [x, y, zz, r] of [[260, -140, -300, 0.7], [-220, 160, 420, 1.9]] as [number, number, number, number][]) {
      const mm = mergeGeometries(moduleGeo(150, 24)); mm.computeVertexNormals()
      const m = new THREE.Mesh(mm, partMat()); m.position.set(x, y, zz); m.rotation.set(r, r * 1.7, r * 0.4)
      st.add(m)
    }
    st.scale.setScalar(1.35)
    st.rotation.set(0.25, 0, 0.18)
    this.spin = st
    this.group.add(st)
    // Beside the rings' tube, a little over the line, near along it: 3.4 km to the right (x is the pilot's left), 700 m up,
    // ~17° off the way. (2.6 km over the line it passed overhead unseen — the camera looks down through the fall.)
    this.group.position.set(c.px[i] + tz * 3400, c.py![i] + 700, c.pz[i] - tx * 3400)
    this.group.rotation.y = Math.atan2(tx, tz) + 0.3
  }
  private readonly spin: THREE.Group
  /** Its slow tumble by the race clock (a replay's the same); drawn only within ~80 km of the eye. */
  update(clock: number, eye: THREE.Vector3): void {
    this.group.visible = eye.distanceToSquared(this.group.position) < 8e4 * 8e4
    if (!this.group.visible) return
    this.spin.rotation.x = 0.25 + clock * 0.012; this.spin.rotation.z = 0.18 + clock * 0.007
  }
}
