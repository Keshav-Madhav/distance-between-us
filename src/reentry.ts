// RE-ENTRY (docs/REENTRY.md): what falls with you through the burn — the station's pieces re-entering beside the field,
// glowing, trailing fire, a little slower than you so you overtake them — and its hulk over the deorbit. Where each piece is
// is a function of the race clock (the same in a replay and a savestate). Not solid: they keep 150 m and more off the line.
// (Through the burn and the dive, 10–52 s, there was nothing near: one view for 42 s — the art critic.)
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Course } from './course'
import type { Chunk } from './airtrack'
import { groundH, RE, reRunwayX } from './terrain'
import { patchStandard } from './shaders'

interface Piece { i: number; lat: number; up: number; v: number; t0: number; r: number; spin: number; fall: number; smoke: boolean; live?: number; pv?: number; dl?: number; lx?: number; ly?: number; lz?: number }

/** About when the field passes z (race clock, s) — measured on the pack. */
const fieldAt = (z: number) => 18 + (z - 105000) / 3900

export class Burners {
  readonly group = new THREE.Group()
  private readonly pieces: Piece[] = []
  private readonly body: THREE.InstancedMesh
  private readonly bodyDir: THREE.InstancedBufferAttribute
  private readonly bodyK: THREE.InstancedBufferAttribute
  private readonly fire: THREE.InstancedBufferGeometry
  private readonly fireMat: THREE.ShaderMaterial
  private readonly smokeMat: THREE.ShaderMaterial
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
    const at = (z: number) => { let i = c.startI; while (i < c.n - 1 && c.pz[i] < z) i++; return i }
    // 56 pieces over the burn (95–200 km): most 150–800 m beside or below the line, a few above it.
    for (let k = 0; k < 56; k++) {
      const z = 95000 + rnd() * 105000, side = rnd() < 0.5 ? -1 : 1
      this.pieces.push({ i: at(z), lat: side * (150 + rnd() * 650), up: -600 + rnd() * 850, v: 2600 + rnd() * 900, t0: fieldAt(z), r: 14 + rnd() * 36, spin: rnd() * 6.283, fall: 0, smoke: false })
    }
    // And through the dive (200–235 km): ~20 cooled, trailing dark smoke, falling with you — each set going as you come
    // within ~5 km of it, at about half your speed, 150–450 m beside the line and 50–300 m under it, so it slides past in
    // ~2–3 s. (On the field's clock they were 5–17 km ahead the whole dive, 1–6 px black specks at the vanishing point —
    // the art critic, round 3; 45–57 s was one view with nothing near, round 2.)
    for (let k = 0; k < 20; k++) {
      const z = 200000 + rnd() * 35000, side = rnd() < 0.5 ? -1 : 1
      // (Drifting across under your path as they fall — their smoke seen side-on: along your way it trailed straight back at
      //  the camera, end-on, a dark dot.)
      //  (Set going ~6 km ahead, you reach each in ~2.4 s: starting ~0.6–1.1 km over the line, falling 300–500 m/s, they pass
      //  your height as you reach them — falling past you. Falling from under the line they were kilometres below you by
      //  then, 4–8 km off.)
      const fall = 300 + rnd() * 200
      this.pieces.push({ i: at(z), lat: side * (500 + rnd() * 500), up: fall * 2.3 - 80, v: 0, t0: fieldAt(z), r: 16 + rnd() * 30, spin: rnd() * 6.283, fall, smoke: true, dl: -side * (150 + rnd() * 200) })
    }
    const N = this.pieces.length
    this.t0 = Math.min(...this.pieces.map((P) => P.t0)); this.t1 = Math.max(...this.pieces.map((P) => P.t0))
    // The bodies: the station's modules, charred (round 2: a rock scaled per vertex index tore its faces apart — black
    // and cream shards up close; and what burns should be the station).
    const mod = mergeGeometries(moduleGeo(1.6, 0.36)); mod.computeVertexNormals()
    this.bodyDir = new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3)
    this.bodyK = new THREE.InstancedBufferAttribute(new Float32Array(N), 1)
    mod.setAttribute('aDir', this.bodyDir); mod.setAttribute('aK', this.bodyK)
    // White-hot on the face it meets the air with (its travel), as hot as the air there; dark and charred on its lee,
    // and all of it cold out of the air.
    this.body = new THREE.InstancedMesh(mod, new THREE.ShaderMaterial({
      uniforms: { uSun: this.sunU },
      vertexShader: /* glsl */ `
        attribute vec3 aDir; attribute float aK; varying float vHot; varying float vK; varying vec3 vC; varying vec3 vW; varying vec3 vNw;
        void main() {
          vec3 n = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * normal);
          vHot = dot(n, aDir); vK = aK; vC = color; vNw = n;
          vW = (modelMatrix * instanceMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform vec3 uSun;
        varying float vHot; varying float vK; varying vec3 vC; varying vec3 vW; varying vec3 vNw;
        void main() {
          float h = smoothstep(-0.35, 0.85, vHot) * vK;
          // (Lit by the sun, as the AirTrack wreckage beside them is: unlit, the same station showed as solid black specks
          //  round the rings — the art critic, round 3b.)
          vec3 cold = vC * (0.1 + 0.85 * max(dot(normalize(vNw), uSun), 0.0)) + vec3(0.03, 0.028, 0.025);
          // (Burning, an ember on every face: the lee side the chase camera sees showed as solid black dots round the ring
          //  — the art critic, round 3.)
          vec3 lee = mix(cold, vec3(0.09, 0.035, 0.02), vK) + vec3(0.9, 0.25, 0.06) * vK * 0.45;
          // (Into the air's haze with distance — the desert's beige: at 15 km through air a cold body drew pure black.)
          vec3 col = mix(lee, vec3(2.6, 1.15, 0.4), h * h);
          col = mix(col, vec3(0.52, 0.42, 0.34), (1.0 - exp(-length(vW - cameraPosition) / 5000.0)) * 0.85 * (1.0 - vK));
          gl_FragColor = vec4(col, 1.0);
        }`,
      vertexColors: true,
    }), N)
    // Its fire: a soft ribbon turned to the eye, streaming back along its travel ~26× its size — white-yellow at its head,
    // orange, a dark red tail — flickering; its smoke (the dive's pieces): the same ribbon, grey, normal-blended.
    const fg = new THREE.InstancedBufferGeometry()
    fg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, -0.5, 1, 0, 0.5, 1, 0]), 3))
    fg.setIndex([0, 1, 2, 2, 1, 3])
    fg.setAttribute('aPos', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3))
    fg.setAttribute('aDir', new THREE.InstancedBufferAttribute(new Float32Array(N * 3), 3))
    fg.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(N), 1))
    fg.setAttribute('aK', new THREE.InstancedBufferAttribute(new Float32Array(N), 1))
    fg.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(N), 1))
    fg.instanceCount = 0
    this.fire = fg
    const ribbonVert = (lenK: number, wK: number) => /* glsl */ `
        uniform float uT; attribute vec3 aPos, aDir; attribute float aR, aK, aS; varying vec2 vQ; varying float vS; varying float vK; varying float vSm; varying float vFar;
        void main() {
          vec3 c = (viewMatrix * vec4(aPos, 1.0)).xyz, d = normalize(mat3(viewMatrix) * -aDir);
          float dist = length(c);
          vFar = exp(-dist / 7000.0);
          vec3 side = normalize(cross(d, c / max(dist, 1e-3)) + vec3(1e-4));
          vS = fract(aR * 7.31); vK = aK; vSm = aS;
          float len = aR * ${lenK.toFixed(1)} * (0.88 + 0.12 * sin(uT * 7.0 + vS * 40.0));
          float w = max(aR * ${wK.toFixed(2)} * (1.0 - 0.5 * position.y), dist * 0.0018);
          vQ = position.xy;
          gl_Position = projectionMatrix * vec4(c + d * (position.y * len - aR * 0.5) + side * (position.x * w), 1.0);
        }`
    this.fireMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: ribbonVert(26, 2.4),
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec2 vQ; varying float vS; varying float vK; varying float vSm;
        void main() {
          if (vK < 0.01) discard;
          float y = vQ.y;
          float across = exp(-vQ.x * vQ.x * 12.0 * (1.0 + 2.5 * y));
          float along = smoothstep(0.0, 0.05, y) * pow(1.0 - y, 1.4);
          float flick = 0.7 + 0.3 * sin(y * 22.0 - uT * 26.0 + vS * 31.0) * sin(y * 9.0 - uT * 11.0 + vS * 17.0);
          vec3 col = mix(vec3(2.6, 2.1, 1.4), vec3(2.2, 0.75, 0.18), smoothstep(0.0, 0.22, y));
          col = mix(col, vec3(0.55, 0.07, 0.03), smoothstep(0.3, 1.0, y));
          gl_FragColor = vec4(col * across * along * flick * vK, 1.0);
        }`,
    })
    this.smokeMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 } },
      vertexShader: ribbonVert(34, 6.0),
      fragmentShader: /* glsl */ `
        uniform float uT; varying vec2 vQ; varying float vS; varying float vK; varying float vSm; varying float vFar;
        void main() {
          if (vSm < 0.01) discard;
          float y = vQ.y;
          float across = exp(-vQ.x * vQ.x * 7.0 * (1.0 + 1.5 * y));
          float along = smoothstep(0.0, 0.08, y) * pow(1.0 - y, 1.2);
          float puff = 0.75 + 0.25 * sin(y * 17.0 - uT * 6.0 + vS * 23.0);
          // (Dark at its head, greying back: pale grey was lost on the beige planet below — the art critic, round 3.)
          gl_FragColor = vec4(mix(vec3(0.22, 0.2, 0.19), vec3(0.55, 0.52, 0.5), smoothstep(0.0, 0.8, y)), across * along * puff * 0.75 * vSm * vFar);
        }`,
    })
    const fm = new THREE.Mesh(fg, this.fireMat), sm = new THREE.Mesh(fg, this.smokeMat)
    // Round its head, the fire's glow: a soft orange sprite, larger the nearer.
    this.glow = new THREE.BufferGeometry()
    this.glow.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3))
    this.glow.setAttribute('aR', new THREE.BufferAttribute(new Float32Array(N), 1))
    const gm = new THREE.Points(this.glow, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
      vertexShader: /* glsl */ `
        attribute float aR; uniform float uPx; varying float vR;
        void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vR = aR; gl_Position = projectionMatrix * mv; gl_PointSize = uPx * clamp(aR * 2600.0 / max(1.0, -mv.z), 4.0, 160.0) * step(0.5, aR); }`,
      fragmentShader: /* glsl */ `
        void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q); if (r > 1.0) discard; float a = exp(-r * 5.0) * 0.85; gl_FragColor = vec4(vec3(2.2, 0.95, 0.3) * a, 1.0); }`,
    }))
    for (const o of [this.body, fm, sm, gm]) { o.frustumCulled = false; this.group.add(o) }
    sm.renderOrder = 4; fm.renderOrder = 5; gm.renderOrder = 5
    this.group.visible = false
  }

  private lastClock = -1
  /** The dive's live smoking pieces this frame (x, y, z, last x, y, z, r, vx, vy, vz each): main.ts lays dark smoke along the
   *  way each came this frame. (A ribbon streaming back along their way was seen end-on from the chase view — short, wide
   *  boxes; puffs read from any side and you fly past them.) */
  readonly smokeAt: number[] = []
  private readonly sunU = { value: new THREE.Vector3(0, 1, 0) }
  /** The sun's direction (the space pass's, swung from the orbit's to the dawn's): the bodies lit by it. */
  setSun(d: THREE.Vector3): void { this.sunU.value.copy(d) }
  /** Where each is at the race clock (none off a race); `eye` your camera (its place on the line, its speed, where it is). */
  update(clock: number | null, time = 0, eye?: { i: number; v: number; pos: THREE.Vector3; pxK: number }): void {
    // (A new race: the dive's pieces wait for you again.)
    if (clock !== null && clock < this.lastClock - 1) for (const P of this.pieces) P.live = undefined
    if (clock !== null) this.lastClock = clock
    this.smokeAt.length = 0
    this.group.visible = clock !== null && clock > this.t0 - 6 && clock < this.t1 + 12
    if (clock === null || !this.group.visible) return
    const c = this.course, py = c.py!, heat = c.def.air?.model?.heat
    const fp = this.fire.attributes.aPos.array as Float32Array, fd = this.fire.attributes.aDir.array as Float32Array, fr = this.fire.attributes.aR.array as Float32Array
    const fk = this.fire.attributes.aK.array as Float32Array, fs = this.fire.attributes.aS.array as Float32Array
    const gp = this.glow.attributes.position.array as Float32Array, gr = this.glow.attributes.aR.array as Float32Array
    const bd = this.bodyDir.array as Float32Array, bk = this.bodyK.array as Float32Array
    let k = 0
    for (const P of this.pieces) {
      // (Only round the field's time with it: before, it hasn't broken up yet; long after, it has burnt away.)
      let dt: number, s: number
      if (P.smoke) {
        if (P.live === undefined) {
          // (A third of your speed and falling steeply: at half your speed, nearly along your way, their smoke pointed at the
          //  camera — seen end-on, a dark dot under the craft.)
          if (!eye || eye.i < P.i - 150 || eye.i >= P.i) continue
          P.live = clock; P.pv = 0.33 * eye.v
        }
        dt = clock - P.live; s = dt * P.pv!
        if (dt > 9) continue
      } else {
        if (clock < P.t0 - 6 || clock > P.t0 + 8) continue
        dt = clock - P.t0; s = dt * P.v
      }
      const j = Math.max(0, Math.min(c.n - 2, P.i + Math.round(s / 40)))
      const [tx, tz] = c.tangent(j), slope = (py[j + 1] - py[j]) / 40 - P.fall / Math.max(1, P.smoke ? P.pv! : P.v)
      const lat = P.lat + (P.dl ?? 0) * dt
      const x = c.px[j] - tz * lat, z = c.pz[j] + tx * lat, y = py[j] + P.up - P.fall * dt
      this.e.set(clock * 1.7 + P.spin, clock * 1.1 + P.spin * 2, 0)
      // (A body under ~3 px shrinks away — its fire and glow carry it: at 15 km a dark body was a dead pixel — the art critic.)
      const px = eye ? (P.r * eye.pxK) / Math.max(1, eye.pos.distanceTo(this.v.set(x, y, z))) : 99
      const rs = P.r * THREE.MathUtils.smoothstep(px, 1.5, 4)
      this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e), this.s.set(rs, rs, rs))
      this.body.setMatrixAt(k, this.m)
      // (Burning only as hot as the air at its height: up in vacuum they trailed full fire while your own craft had no
      //  heat — the art critic.)
      const hk = P.smoke ? 0 : heat ? THREE.MathUtils.smoothstep(heat(y), 0.03, 0.5) : 1
      // (Its way through the air: along the line, falling, and — the dive's pieces — across it.)
      const sv = P.smoke ? P.pv! : P.v, dlr = (P.dl ?? 0) / Math.max(1, sv)
      const dd = this.d.set(tx - tz * dlr, slope, tz + tx * dlr).normalize()
      bd[k * 3] = dd.x; bd[k * 3 + 1] = dd.y; bd[k * 3 + 2] = dd.z; bk[k] = hk
      fp[k * 3] = x; fp[k * 3 + 1] = y; fp[k * 3 + 2] = z
      fd[k * 3] = dd.x; fd[k * 3 + 1] = dd.y; fd[k * 3 + 2] = dd.z
      fr[k] = P.r; fk[k] = hk; fs[k] = 0
      if (P.smoke) {
        if (P.lx === undefined || dt < 0.02) { P.lx = x; P.ly = y; P.lz = z }
        this.smokeAt.push(x, y, z, P.lx, P.ly!, P.lz!, P.r, dd.x * sv, dd.y * sv - P.fall, dd.z * sv)
        P.lx = x; P.ly = y; P.lz = z
      }
      gp[k * 3] = x + dd.x * P.r * 0.6; gp[k * 3 + 1] = y + dd.y * P.r * 0.6; gp[k * 3 + 2] = z + dd.z * P.r * 0.6
      // (The dive's pieces an ember at the head of their smoke: what's falling reads, and the trail has a source.)
      gr[k] = hk > 0.05 ? P.r * hk : P.smoke ? P.r * 0.4 : 0
      k++
    }
    this.body.count = k; this.body.instanceMatrix.needsUpdate = true; this.bodyDir.needsUpdate = true; this.bodyK.needsUpdate = true
    this.fire.instanceCount = k
    for (const a of ['aPos', 'aDir', 'aR', 'aK', 'aS']) this.fire.attributes[a].needsUpdate = true
    this.glow.setDrawRange(0, k)
    this.glow.attributes.position.needsUpdate = true; this.glow.attributes.aR.needsUpdate = true
    this.fireMat.uniforms.uT.value = time; this.smokeMat.uniforms.uT.value = time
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
    const P: number[] = [], C: number[] = [], K: number[] = []
    const z0 = RE.z0, L = RE.z1 - RE.z0, hw = RE.half
    let kind = 0
    // (3.5 m up: at a 1° glance from 7 km the terrain's rise hid sprites at 1.5 — the art critic, round 3b.)
    const at = (ru: number, rv: number, r: number, g: number, b: number) => { const z = z0 + rv; P.push(reRunwayX(z) + ru, RE.level + 3.5, z); C.push(r, g, b); K.push(kind) }
    // The edges every 60 m, warm white; the last 600 m amber; the far end red across it.
    for (let v = 0; v <= L; v += 60) for (const s of [-1, 1]) { const amb = v > L - 600; at(s * (hw + 2), v, 1.0, amb ? 0.6 : 0.85, amb ? 0.15 : 0.55) }
    for (let u = -hw + 6; u <= hw - 6; u += 12) at(u, L + 2, 1.0, 0.08, 0.05)
    // The threshold: a green bar across, and wing bars past the edges.
    kind = 2
    for (let u = -hw - 30; u <= hw + 30; u += 8) at(u, -3, 0.2, 1.0, 0.35)
    kind = 1
    // The approach: the centreline for 900 m, three abreast, and a crossbar at 300 m.
    for (let v = -900; v < -10; v += 30) for (const u of [-4, 0, 4]) at(u, v, 1.0, 0.92, 0.8)
    for (let u = -36; u <= 36; u += 6) at(u, -300, 1.0, 0.92, 0.8)
    // The rabbit: 15 flashers down the approach (one lit at a time, running in).
    this.rabbit0 = P.length / 3
    kind = 3
    for (let v = -900; v <= -60; v += 60) at(0, v, 1, 1, 1)
    // PAPI: four abreast left of the runway (x is the pilot's left) at the aiming point.
    this.papi0 = P.length / 3
    kind = 0
    // (At the glide's aiming point — course.ts: 2.5° onto 25 m over 282 km, so the ground at ~281.43 km, by the finish — not
    //  470 m past the threshold: the runway now starts 5 km before the finish, and from there the glide read all white.)
    const aimZ = 282000 - 25 / Math.tan((2.5 * Math.PI) / 180)
    for (let k = 0; k < 4; k++) at(hw + 30 + k * 12, aimZ - z0, 1, 1, 1)
    this.papiAt.set(reRunwayX(aimZ) + hw + 48, RE.level + 1.5, aimZ)
    this.pos = new Float32Array(P); this.col = new Float32Array(C)
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3))
    this.geo.setAttribute('aCol', new THREE.BufferAttribute(this.col, 3))
    this.geo.setAttribute('aKind', new THREE.BufferAttribute(new Float32Array(K), 1))
    this.mat = new THREE.ShaderMaterial({
      // (Max, not additive: at a 1–2° glance ~150 edge lights land on a few dozen pixels, and summed they were one white
      //  bloom ball in the finish arch from 7 km to 1 km — the art critic, round 3. Taking the brighter, the two edge
      //  lines stay two lines converging on the arch.)
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation,
      uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) }, uA: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec3 aCol; attribute float aKind; uniform float uPx, uA; varying vec3 vCol; varying float vFar;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(1.0, -mv.z);
          // (Never under 4 px, brighter with distance — the edges' two lines draw the runway from ~8 km (at a 2° glance the
          //  asphalt is lost in the haze, and it showed only ~1 km out: the art critic); gone past ~12 km so the airfield
          //  isn't a speck seen from the sky. The approach's lights held back at range: bunched, they were one white blob.)
          // (Past ~2 km each light held under the bloom threshold (2.4) — the 4 px floor, not HDR, keeps them seen; only the
          //  green threshold bar (kind 2) and the rabbit (3) run hot at range, to draw the eye down the runway.)
          float acc = step(1.5, aKind), appr = step(0.5, aKind) * (1.0 - acc);
          // (At 0.42 far off they sat under the bright haze near the horizon — max-blended, invisible; at 0.7 they're over it and,
          //  never summed, bloom only as two soft lines.)
          float gain = 2.5 * min(1.0 + d / 2000.0, 1.8) * mix(1.0, mix(0.7, 1.25, acc), smoothstep(1500.0, 4500.0, d));
          vCol = aCol * gain * uA * (1.0 - smoothstep(9000.0, 14000.0, d)) * mix(1.0, 1.0 - 0.8 * smoothstep(1500.0, 4000.0, d), appr);
          gl_PointSize = uPx * clamp(4200.0 / d, 5.0, 11.0);
          vFar = smoothstep(1500.0, 4000.0, d);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vCol; varying float vFar;
        void main() {
          vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
          if (r > 1.0) discard;
          // (Far off a fuller disc: max-blended over the bright haze, the soft glow's core was one pixel over the background and
          //  the edge lines didn't show from 4 km — the art critic, round 3b.)
          gl_FragColor = vec4(vCol * mix(exp(-r * 6.0) + 0.25 * exp(-r * 2.0), 1.0 - smoothstep(0.35, 1.0, r), vFar), 1.0);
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
    // (Lit a little more than the wreckage: against the planet it was a dark silhouette — the art critic.)
    const hm = partMat(); hm.emissive.setRGB(0.3, 0.3, 0.31)
    const body = new THREE.Mesh(hull, hm)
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
    const torn: THREE.Mesh[] = []
    for (const [x, y, zz, r] of [[260, -140, -300, 0.7], [-220, 160, 420, 1.9]] as [number, number, number, number][]) {
      const mm = mergeGeometries(moduleGeo(150, 24)); mm.computeVertexNormals()
      const m = new THREE.Mesh(mm, partMat()); m.position.set(x, y, zz); m.rotation.set(r, r * 1.7, r * 0.4)
      st.add(m); torn.push(m)
    }
    st.scale.setScalar(1.35)
    st.rotation.set(0.25, 0, 0.18)
    this.group.add(st)
    // Beside the line and under it, turned ~55° across the way: its spine spans the lower part of the down-looking frame as
    // you pass, a wreck you skim, its near end ~600 m off the line. (Along the way, ~17° off, it showed end-on as a thin
    // pylon for ~1.5 s — the art critic, round 3. 2.6 km over the line it passed overhead unseen; 3.4 km off, a dark
    // silhouette for ~1.5 s.) Still, not tumbling, so what's solid is where it's drawn.
    this.group.position.set(c.px[i] + tz * 1600, c.py![i] - 450, c.pz[i] - tx * 1600)
    this.group.rotation.y = Math.atan2(tx, tz) + 0.96
    this.group.updateMatrixWorld(true)
    const near = (x: number, zz: number) => { let k = c.startI, best = Infinity, bi = k; for (; k < c.finishI; k += 5) { const d = (c.px[k] - x) ** 2 + (c.pz[k] - zz) ** 2; if (d < best) { best = d; bi = k } } return bi }
    // Solid as drawn: oriented boxes (AirTrack.chunkHit's `ob`) round each part — the truss in five lengths, each module,
    // each wing plate, the two torn-off modules. (Capsules of 165 m round a 62 m truss wrecked 509 lanes with nothing drawn
    // within 7 m, some 80–160 m off, and 14 lanes flew through drawn parts unharmed — the code critic, round 3.)
    const _c = new THREE.Vector3(), _ax = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
    const box = (M: THREE.Matrix4, hx: number, hy: number, hz: number, drum = false) => {
      _c.setFromMatrixPosition(M)
      M.extractBasis(_ax[0], _ax[1], _ax[2])
      const h: [number, number, number] = [hx * _ax[0].length(), hy * _ax[1].length(), hz * _ax[2].length()]
      for (const v of _ax) v.normalize()
      const r = Math.hypot(h[0], h[1], h[2])
      this.solids.push({ x: _c.x, y: _c.y, z: _c.z, r, i: near(_c.x, _c.z), ob: { a: [_ax[0].x, _ax[0].y, _ax[0].z, _ax[1].x, _ax[1].y, _ax[1].z, _ax[2].x, _ax[2].y, _ax[2].z], h, ...(drum ? { drum: true, dl: [h[2], Math.max(h[0], h[1])] as [number, number] } : {}) } })
    }
    const L = new THREE.Matrix4(), M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), pv = new THREE.Vector3()
    const local = (x: number, y: number, z: number, e: THREE.Euler) => M.multiplyMatrices(st.matrixWorld, L.compose(pv.set(x, y, z), q.setFromEuler(e), one))
    for (let k = 0; k < 5; k++) box(local(0, 0, -720 + k * 360, new THREE.Euler()), 24.6, 24.6, 180)
    for (const [zz, side, tilt] of [[-520, 1, 0], [-120, -1, 0.05], [300, 1, -0.04], [610, -1, 0]] as [number, number, number][]) box(local(side * 100, 0, zz, new THREE.Euler(0, Math.PI / 2 + tilt, 0)), 25, 25, 84, true)
    for (const w of wings.children) { (w as THREE.Mesh).geometry.computeBoundingBox(); const bb = (w as THREE.Mesh).geometry.boundingBox!; box(w.matrixWorld, (bb.max.x - bb.min.x) / 2, (bb.max.y - bb.min.y) / 2, (bb.max.z - bb.min.z) / 2) }
    for (const m of torn) box(m.matrixWorld, 25, 25, 84, true)
  }
  /** Its solid parts, for AirTrack.chunks (main.ts). */
  readonly solids: Chunk[] = []
  /** Drawn only within ~80 km of the eye. */
  update(_clock: number, eye: THREE.Vector3): void {
    this.group.visible = eye.distanceToSquared(this.group.position) < 8e4 * 8e4
  }
}
