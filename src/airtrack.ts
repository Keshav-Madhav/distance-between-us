// An ORBIT race's course as seen and touched (docs/ORBIT-RACE.md): the gate rings, the aurora's curtains (the
// boosts), the ice debris of the climb, and the plasma sheath a hot craft wears. The line itself — ground
// track and height — is src/course.ts's; the flight is src/flight.ts's (orbitRules).
import * as THREE from 'three'
import { cpDir, type Course } from './course'
import { SPACE_U } from './space'
import { groundH } from './terrain'
import { wreckageMeshes } from './reentry'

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
/** A chunk of the broken station's ice — or (RE-ENTRY) one of its parts: solid as an oriented box `ob` (its three axes
 *  flat in a, half extents h, metres — a capsule round a flat wing killed on empty space, 45% of wing wrecks: the code
 *  critic), or a capsule along `ax` (half-length ha × r, radius hr × r: the hulk's spine and wings). */
export interface Chunk { x: number; y: number; z: number; r: number; i: number; ax?: [number, number, number]; ha?: number; hr?: number; ob?: { a: number[]; h: [number, number, number]; drum?: boolean; dl?: [number, number] } }

const MAX_CURTAINS = 8

/** A gate: a thick ring of light. Dashes chase round it (fast on the next one), four strobes at its quarters
 *  blink, its tube's edges glow. Kind: 0 ahead, 1 the next, 2 the one after, 3 the finish, 4 passed, 5 the
 *  finish when it is next. */
const RING_VERT = /* glsl */ `
  attribute float aKind;
  varying vec2 vUv; varying float vK; varying vec3 vN; varying vec3 vV; varying float vD;
  void main() {
    vUv = uv; vK = aKind;
    mat4 m = modelMatrix * instanceMatrix;
    vec4 mv = viewMatrix * m * vec4(position, 1.0);
    vN = normalize(mat3(viewMatrix) * mat3(m) * normal); vV = normalize(-mv.xyz); vD = length(mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`
const RING_FRAG = /* glsl */ `
  uniform float uT;
  varying vec2 vUv; varying float vK; varying vec3 vN; varying vec3 vV; varying float vD;
  void main() {
    float k = vK;
    vec3 col = k > 4.5 ? vec3(6.0, 3.0, 0.5) : k > 3.5 ? vec3(0.22, 0.3, 0.38) : k > 2.5 ? vec3(3.2, 1.6, 0.35) : k > 1.5 ? vec3(0.5, 1.7, 2.7) : k > 0.5 ? vec3(0.7, 3.4, 5.6) : vec3(0.75, 0.9, 1.15);
    bool hot = k > 0.5 && k < 1.5 || k > 4.5;
    // Dashes chasing round the ring.
    float d = fract(vUv.x * 48.0 - uT * (hot ? 2.2 : 0.35));
    float dash = smoothstep(0.0, 0.06, d) * smoothstep(0.62, 0.5, d);
    // The tube's edges (seen edge-on, a ring of light). (Clamped: a far ring's tube is under a pixel, its varyings
    // read off the triangle, and pow() of a hair under zero is NaN — every far ring drew as a black dotted circle.)
    float rim = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.6);
    // Four strobes at its quarters.
    float q = fract(vUv.x * 4.0 + 0.002), qd = min(q, 1.0 - q);
    float strobe = smoothstep(0.012, 0.0, qd) * (hot ? step(0.45, fract(uT * 1.6)) : 0.35);
    vec3 c = col * (0.22 + 0.5 * rim + 0.85 * dash * (0.5 + 0.5 * rim)) + vec3(3.5, 4.0, 4.5) * strobe;
    // (Faded close to the eye: flown past near its rim, the tube filled the view in a cyan blaze.)
    gl_FragColor = vec4(c * smoothstep(150.0, 2200.0, vD), 1.0);
  }`
/** The next ring's membrane: a faint field across it — ripples running inward, spokes, brighter to its rim. */
const MEMB_FRAG = /* glsl */ `
  uniform float uT; uniform vec3 uCol; uniform float uA; varying vec2 vP;
  void main() {
    float r = length(vP), an = atan(vP.y, vP.x);
    // (A field, not a target: crisp concentric rings and twelve spokes read as 'a HUD reticle, not an object' — round 15's
    //  art critic. Softer ripples, warped round the ring, no spokes.)
    float ripple = pow(0.5 + 0.5 * sin(r * 18.0 + uT * 5.0 + 1.4 * sin(an * 3.0 + uT * 0.7) + 0.8 * sin(an * 5.0 - uT * 0.4)), 3.0);
    // (Clearer in the middle, gathered to the rim, a crisp bright inner edge: even, it was 'hazy, low-contrast murk
    //  washing over the planet — wants a defined edge falloff', the blind critic.)
    float edge = exp(-pow((r - 0.94) / 0.02, 2.0));
    float a = ((0.02 + 0.09 * ripple) * (0.12 + 0.88 * smoothstep(0.5, 1.0, r)) + 0.12 * edge) * smoothstep(1.0, 0.97, r);
    gl_FragColor = vec4(uCol * a * uA, 1.0);
  }`
/** Streaks: a quad stretched along a direction by uLen (m), a set width, glowing across, faded at its ends.
 *  The corridor's beacons (along the line, pulses racing on ahead) and the dust round you (along your travel). */
const STREAK_VERT = /* glsl */ `
  attribute vec3 aPos; attribute vec3 aDir; attribute float aPh;
  uniform float uLen, uT, uDust, uBox, uMinW; uniform vec3 uVel;
  varying vec2 vQ; varying float vA;
  void main() {
    vec3 wp = aPos, dir = aDir;
    float fade = 1.0;
    if (uDust > 0.5) {
      // Dust: a box of it round the camera, wrapped as you fly — always round you.
      vec3 rel = (fract(aPos - cameraPosition / uBox) - 0.5) * uBox;
      wp = cameraPosition + rel;
      dir = -normalize(uVel + vec3(0.0, 1e-3, 0.0));
      fade = smoothstep(uBox * 0.5, uBox * 0.3, length(rel)) * smoothstep(40.0, 130.0, length(rel));
    }
    vec4 c4 = viewMatrix * vec4(wp, 1.0);
    vec3 c = c4.xyz, d = normalize(mat3(viewMatrix) * dir);
    float dist = length(c);
    vec3 side = normalize(cross(d, c / max(dist, 1e-3)) + vec3(1e-4));
    float w = uDust > 0.5 ? max(0.6, dist * 0.0024) : max(uMinW, dist * 0.0022);
    vec3 p = c + d * (position.y * uLen) + side * (position.x * w);
    vQ = position.xy;
    // Beacons: pulses racing on along the course, far ones faded out.
    float pulse = uDust > 0.5 ? 1.0 : 0.35 + 0.65 * pow(0.5 + 0.5 * sin(aPh * 0.55 - uT * 10.0), 10.0);
    vA = fade * pulse * (uDust > 0.5 ? 1.0 : smoothstep(90000.0, 20000.0, dist));
    gl_Position = projectionMatrix * vec4(p, 1.0);
  }`
const STREAK_FRAG = /* glsl */ `
  uniform vec3 uCol; uniform float uA;
  varying vec2 vQ; varying float vA;
  void main() {
    float across = exp(-vQ.x * vQ.x * 9.0), along = smoothstep(0.5, 0.15, abs(vQ.y));
    float a = across * along * vA * uA;
    if (a < 0.003) discard;
    gl_FragColor = vec4(uCol * a, 1.0);
  }`
function streakMesh(n: number, setup: (pos: Float32Array, dir: Float32Array, ph: Float32Array) => void, dust: boolean): { mesh: THREE.Mesh; mat: THREE.ShaderMaterial } {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0]), 3))
  g.setIndex([0, 1, 2, 2, 1, 3])
  const pos = new Float32Array(n * 3), dir = new Float32Array(n * 3), ph = new Float32Array(n)
  setup(pos, dir, ph)
  g.setAttribute('aPos', new THREE.InstancedBufferAttribute(pos, 3))
  g.setAttribute('aDir', new THREE.InstancedBufferAttribute(dir, 3))
  g.setAttribute('aPh', new THREE.InstancedBufferAttribute(ph, 1))
  g.instanceCount = n
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uLen: { value: 200 }, uT: { value: 0 }, uMinW: { value: 45 }, uDust: { value: dust ? 1 : 0 }, uBox: { value: 900 }, uVel: { value: new THREE.Vector3(0, 0, 1) }, uCol: { value: new THREE.Color(1, 1, 1) }, uA: { value: 1 } },
    vertexShader: STREAK_VERT, fragmentShader: STREAK_FRAG,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 5
  return { mesh, mat }
}
/** How much a curtain's fold throws you on (m/s), over how long (s). */
export const FOLD_BOOST = 4 * 343, FOLD_TIME = 0.45

const _Z = new THREE.Vector3(0, 0, 1), _cdv = new THREE.Vector3(), _cd: [number, number, number] = [0, 0, 0]
export class AirTrack {
  readonly group = new THREE.Group()
  readonly curtains: Curtain[] = []
  readonly chunks: Chunk[] = []
  private readonly rings: THREE.InstancedMesh
  private readonly kinds: THREE.InstancedBufferAttribute
  private readonly ringMat: THREE.ShaderMaterial
  private readonly membrane: THREE.Mesh
  private readonly membMat: THREE.ShaderMaterial
  /** A ring flown through: a ring of light thrown out from it, fading. */
  private readonly flashRing: THREE.Mesh
  private flashT = -1
  private readonly corridor: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }
  private perRing = false
  private flashR = 2500
  private readonly dust: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial }

  constructor(readonly course: Course) {
    const c = course, py = c.py!, R = c.ringR, K = c.cps.length
    // ── the gates: rings of light standing across the line (their axis along it, level) ──
    const tor = new THREE.TorusGeometry(1, 0.03, 12, 240)
    this.kinds = new THREE.InstancedBufferAttribute(new Float32Array(K), 1)
    tor.setAttribute('aKind', this.kinds)
    // (Light, added — never a solid tube: opaque, the far rings' dim gaps between dashes drew dark dashed
    //  circles over the aurora.)
    this.ringMat = new THREE.ShaderMaterial({ uniforms: { uT: { value: 0 } }, vertexShader: RING_VERT, fragmentShader: RING_FRAG, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    this.rings = new THREE.InstancedMesh(tor, this.ringMat, K)
    this.rings.frustumCulled = false
    // (RE-ENTRY: each ring its own size — low down they stand on the ground as arches.)
    const perRing = !!c.def.air?.ringAt
    this.perRing = perRing
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(R, R, R), p = new THREE.Vector3()
    for (let k = 0; k < K; k++) {
      const g = c.cps[k]
      // (Facing along the line in 3D: RE-ENTRY's dive crosses them at 30–60°.)
      cpDir(g, _cd); q.setFromUnitVectors(_Z, _cdv.set(_cd[0], _cd[1], _cd[2]))
      if (perRing) s.setScalar(g.half)
      this.rings.setMatrixAt(k, m.compose(p.set(g.x, g.y, g.z), q, s))
    }
    this.group.add(this.rings)
    // The next ring's membrane, and the flash a ring gives as you go through.
    this.membMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uT: { value: 0 }, uA: { value: 1 }, uCol: { value: new THREE.Color(0.5, 2.2, 3.4) } },
      vertexShader: 'varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: MEMB_FRAG,
    })
    this.membrane = new THREE.Mesh(new THREE.CircleGeometry(1, 96), this.membMat)
    this.membrane.scale.setScalar(R); this.membrane.frustumCulled = false; this.membrane.renderOrder = 6
    this.flashRing = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 160), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 4, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.flashRing.visible = false; this.flashRing.frustumCulled = false
    this.group.add(this.membrane, this.flashRing)

    // ── the corridor: beacons on four rails at the rings' rim (top, bottom, either side), every 800 m — the
    //    rings' strobes carried on between them; streaked by your speed, pulses racing on ahead ──
    {
      const every = 20, n0 = Math.floor((c.finishI - c.startI) / every), N = n0 * 4
      let kk = 0
      this.corridor = streakMesh(N, (pos, dir, ph) => {
        for (let j = 0; j < n0; j++) {
          const i = c.startI + j * every, t = c.tangent(i), i2 = Math.min(c.n - 1, i + 1)
          const slope = (py[i2] - py[i]) / 40
          const L = Math.hypot(1, slope)
          // (Per ring: the next ring's size.)
          while (perRing && kk < K - 1 && c.cps[kk].i < i) kk++
          const Rr = perRing ? c.cps[kk].half : R
          // (RE-ENTRY: the rails round the line square to it in 3D, as its rings now are — "up" tipped forward on the dive.)
          const uy = perRing ? 1 / L : 1, uf = perRing ? -slope / L : 0
          for (let r = 0; r < 4; r++) {
            const o = (j * 4 + r), a = (r * Math.PI) / 2
            const lat = Math.cos(a) * Rr, up = Math.sin(a) * Rr
            pos[o * 3] = c.px[i] - t[1] * lat + t[0] * uf * up; pos[o * 3 + 1] = py[i] + up * uy; pos[o * 3 + 2] = c.pz[i] + t[0] * lat + t[1] * uf * up
            // (Under the ground — the low arches' bottom rail: none.)
            if (perRing && pos[o * 3 + 1] < groundH(pos[o * 3], pos[o * 3 + 2]) + 4) pos[o * 3 + 1] = -1e7
            dir[o * 3] = t[0] / L; dir[o * 3 + 1] = slope / L; dir[o * 3 + 2] = t[1] / L
            ph[o] = j
          }
        }
      }, false)
      this.corridor.mat.uniforms.uCol.value.setRGB(1.0, 2.8, 3.8)
      this.group.add(this.corridor.mesh)
    }
    // ── the dust: streaks round you, along your travel — the near field that shows the speed ──
    {
      let ds = 4242
      const dr = () => ((ds = (ds * 16807) % 2147483647) / 2147483647)
      this.dust = streakMesh(600, (pos) => { for (let j = 0; j < pos.length; j++) pos[j] = dr() }, true)
      this.group.add(this.dust.mesh)
    }

    // ── the curtains: one in each gap between the gates of the course's curtain sections ──
    const u0 = (i: number) => (i - c.startI) / (c.finishI - c.startI)
    let k = 0
    for (let g = 0; g < K - 1 && this.curtains.length < MAX_CURTAINS; g++) {
      const i = Math.round((c.cps[g].i + c.cps[g + 1].i) / 2), u = u0(i)
      if (!(c.def.air?.curtainU ?? []).some(([a, b]) => u >= a && u <= b)) continue
      const [tx, tz] = c.tangent(i)
      // The fold runs along the top of the rings' tube or its floor, in turn: you rise or dip to catch it — inside
      // the track. (It hung 6 km off the line, outside the rings: the rivals chasing it flew up and down off the
      // course — "weird paths, going up and down randomly off the track", 2026-11-30.)
      const hf = py[i] + (k % 2 === 0 ? -1700 : 1700)
      this.curtains.push({ x: c.px[i], z: c.pz[i], nx: tx, nz: tz, h0: py[i] - 75000, h1: py[i] + 85000, hf, fh: 1000, half: 70000, amp: 5000, wave: 26000, ph: k * 1.7, i })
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

    // ── the debris: a broken station's ice strewn along the course's ice section ──
    let seed = 99173
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
    const [iu0, iu1] = c.def.air?.iceU ?? [2, 2]
    for (let i = c.startI + Math.round(iu0 * (c.finishI - c.startI)); i < c.startI + iu1 * (c.finishI - c.startI); i += 30) {
      for (let n = rnd() < 0.5 ? 1 : 2; n > 0; n--) {
        const [tx, tz] = c.tangent(i)
        // Most well off the line (scenery that rushes past); some across it (to dodge).
        const close = rnd() < 0.3
        const lat = (rnd() * 2 - 1) * (close ? 900 : 5200), up = (rnd() * 2 - 1) * (close ? 700 : 3800)
        this.chunks.push({ x: c.px[i] - tz * lat, y: py[i] + up, z: c.pz[i] + tx * lat, r: close ? 60 + rnd() * 140 : 80 + rnd() * 320, i })
      }
    }
    // (RE-ENTRY: the station's own wreckage — truss, wings, modules — src/reentry.ts; AURORA keeps its ice.)
    if (c.def.air?.model) {
      const kindOf = (j: number) => { const h = Math.abs(Math.sin(j * 91.7) * 43758.5453) % 1; return h < 0.4 ? 0 : h < 0.7 ? 1 : 2 }
      const nk: [number, number, number] = [0, 0, 0]
      this.chunks.forEach((_, j) => nk[kindOf(j)]++)
      const meshes = wreckageMeshes(nk), at: [number, number, number] = [0, 0, 0]
      this.chunks.forEach((h, j) => {
        const k = kindOf(j)
        q.setFromEuler(new THREE.Euler(h.x * 0.0013, h.z * 0.0017, h.y * 0.0011))
        meshes[k].setMatrixAt(at[k]++, m.compose(p.set(h.x, h.y, h.z), q, s.set(h.r, h.r, h.r)))
        const X = new THREE.Vector3(1, 0, 0).applyQuaternion(q), Y = new THREE.Vector3(0, 1, 0).applyQuaternion(q), Z = new THREE.Vector3(0, 0, 1).applyQuaternion(q)
        const e = k === 0 ? [0.15, 0.15, 0.96] : k === 1 ? [0.03, 0.38, 0.91] : [0.37, 0.37, 0.94]
        h.ob = { a: [X.x, X.y, X.z, Y.x, Y.y, Y.z, Z.x, Z.y, Z.z], h: [e[0] * h.r, e[1] * h.r, e[2] * h.r], drum: k === 2 }
      })
      for (const im of meshes) { im.computeBoundingSphere(); this.group.add(im) }
    } else {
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
  }

  /** Light the rings: the next bright and pulsing, the one after dimmer, the finish gold, passed ones faint. */
  /** Each frame: the rings lit (the next, the one after, the finish, passed), the next one's membrane, a pass's
   *  flash; the corridor's streaks as long as your speed draws them; the dust along your travel (orange in the air). */
  update(next: number, time: number, vel: THREE.Vector3, rho: number, dt: number, eye?: THREE.Vector3): void {
    const c = this.course, K = c.cps.length, kd = this.kinds.array as Float32Array
    let dirty = false
    for (let k = 0; k < K; k++) {
      const v = k === K - 1 ? (k === next ? 5 : 3) : k === next ? 1 : k === next + 1 ? 2 : k < next ? 4 : 0
      if (kd[k] !== v) { kd[k] = v; dirty = true }
    }
    if (dirty) this.kinds.needsUpdate = true
    this.ringMat.uniforms.uT.value = time
    const g = c.cps[next]
    this.membrane.visible = !!g
    if (g) {
      this.membrane.position.set(g.x, g.y, g.z)
      this.membrane.scale.setScalar(this.perRing ? g.half : c.ringR)
      cpDir(g, _cd); this.membrane.quaternion.setFromUnitVectors(_Z, _cdv.set(_cd[0], _cd[1], _cd[2]))
      this.membMat.uniforms.uT.value = time
      // (Faded out as the eye nears its plane: going through, the disc filled the screen for a frame — a cyan
      //  flash at every ring.)
      const dp = eye ? Math.abs((eye.x - g.x) * g.tx + (eye.z - g.z) * g.tz) : 1e9
      // (…and dimmed as it grows on screen: big in the view it 'floods the whole interior deep blue up close', the blind
      //  critic — the ring's own light carries it from there.)
      const rr = this.perRing ? g.half : c.ringR, de = eye ? Math.max(1, Math.hypot(eye.x - g.x, eye.y - g.y, eye.z - g.z)) : 1e9
      this.membMat.uniforms.uA.value = THREE.MathUtils.smoothstep(dp, 200, 3000) * (1 - 0.6 * THREE.MathUtils.smoothstep(rr / de, 0.25, 0.8))
      this.membMat.uniforms.uCol.value.setRGB(...((next === K - 1 ? [3.4, 1.7, 0.3] : [0.5, 2.2, 3.4]) as [number, number, number]))
    }
    if (this.flashT >= 0) {
      this.flashT += dt
      const u = this.flashT / 0.7
      if (u >= 1) { this.flashT = -1; this.flashRing.visible = false }
      else { this.flashRing.scale.setScalar(this.flashR * (1 + 0.9 * u)); (this.flashRing.material as THREE.MeshBasicMaterial).opacity = (1 - u) * (1 - u) }
    }
    const sp = vel.length()
    this.corridor.mat.uniforms.uT.value = time
    this.corridor.mat.uniforms.uLen.value = Math.min(900, Math.max(80, sp * 0.045))
    // (RE-ENTRY low down: the beacons thinned and faded below ~5 km over the ground — by day, 45 m wide at the least, they hung
    //  over the desert as pale glass slabs; the arches carry the line there — the art critic.)
    if (this.perRing && eye) {
      // (From ~28 km down: through the dive the pills were the only near things, floating lozenges — round 2.)
      const k = THREE.MathUtils.smoothstep(eye.y - groundH(eye.x, eye.z), 6000, 28000)
      this.corridor.mat.uniforms.uA.value = k
      this.corridor.mat.uniforms.uMinW.value = 8 + 37 * k
      this.corridor.mat.uniforms.uLen.value *= 0.4 + 0.6 * k
      this.corridor.mesh.visible = k > 0.001
    }
    const dm = this.dust.mat.uniforms
    dm.uVel.value.copy(vel); dm.uLen.value = Math.min(160, Math.max(15, sp * 0.011))
    const hotK = Math.min(1, rho * 6)
    dm.uCol.value.setRGB(0.7 + 2.3 * hotK, 0.85 + 0.25 * hotK, 1.15 - 0.85 * hotK)
    // (Faded as you slow: stopped on the runway its streaks hung down the sky like rain — the art critic.)
    dm.uA.value = (0.28 + 0.22 * Math.min(1, sp / 12000) + 0.5 * hotK) * THREE.MathUtils.smoothstep(sp, 300, 1500)
  }
  /** Flown through ring k: its flash. */
  flash(k: number): void {
    const g = this.course.cps[k]
    if (!g) return
    this.flashRing.position.set(g.x, g.y, g.z)
    cpDir(g, _cd); this.flashRing.quaternion.setFromUnitVectors(_Z, _cdv.set(_cd[0], _cd[1], _cd[2]))
    this.flashRing.visible = true
    this.flashR = this.perRing ? g.half : this.course.ringR
    this.flashT = 0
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
      if (h.ob?.drum) {
        // (A module: a drum along its z — its round body to 0.8 r, its narrower ends to 0.93 — sampled along the step every
        //  ~15 m: a box round it caught the corners, a third of module wrecks on empty space.)
        const A = h.ob.a, n = Math.min(16, 1 + Math.ceil(Math.sqrt(L) / 15))
        for (let k = 0; k <= n; k++) {
          const t = k / n, qx = a.x + ex * t - h.x, qy = a.y + ey * t - h.y, qz = a.z + ez * t - h.z
          const lx = qx * A[0] + qy * A[1] + qz * A[2], ly = qx * A[3] + qy * A[4] + qz * A[5], lz = Math.abs(qx * A[6] + qy * A[7] + qz * A[8]), rr = Math.hypot(lx, ly)
          // (Its own half-length and radius where given — the hulk's modules: as boxes their corners stood ~15 m clear.)
          const D = h.ob.dl
          if (D ? lz <= D[0] + cr && rr <= D[1] + cr : (lz <= 0.8 * h.r + cr && rr <= 0.374 * h.r + cr) || (lz <= 0.93 * h.r + cr && rr <= 0.29 * h.r + cr)) return true
        }
        continue
      }
      if (h.ob) {
        // (A part: the step's segment against its box, grown by the craft's radius — a slab test.)
        let t0 = 0, t1 = 1, out = false
        for (let k = 0; k < 3 && !out; k++) {
          const A = h.ob.a, X = A[k * 3], Y = A[k * 3 + 1], Z = A[k * 3 + 2], hk = h.ob.h[k] + cr
          const o = (a.x - h.x) * X + (a.y - h.y) * Y + (a.z - h.z) * Z, d = ex * X + ey * Y + ez * Z
          if (Math.abs(d) < 1e-9) { if (Math.abs(o) > hk) out = true; continue }
          let ta = (-hk - o) / d, tb = (hk - o) / d
          if (ta > tb) { const t = ta; ta = tb; tb = t }
          t0 = Math.max(t0, ta); t1 = Math.min(t1, tb)
          if (t0 > t1) out = true
        }
        if (!out) return true
        continue
      }
      if (h.ax) {
        // (A capsule: the closest distance between the step's segment and its axis's — both ends clamped.)
        const hl = h.ha! * h.r, px = h.x - h.ax[0] * hl, py = h.y - h.ax[1] * hl, pz = h.z - h.ax[2] * hl
        const d2x = h.ax[0] * 2 * hl, d2y = h.ax[1] * 2 * hl, d2z = h.ax[2] * 2 * hl
        const rx = a.x - px, ry = a.y - py, rz = a.z - pz
        const A1 = L, E = d2x * d2x + d2y * d2y + d2z * d2z, F = d2x * rx + d2y * ry + d2z * rz
        let sp = 0, tp = 0
        if (A1 <= 1e-9) tp = Math.max(0, Math.min(1, F / E))
        else {
          const C = ex * rx + ey * ry + ez * rz, B = ex * d2x + ey * d2y + ez * d2z, den = A1 * E - B * B
          sp = den > 1e-9 ? Math.max(0, Math.min(1, (B * F - C * E) / den)) : 0
          tp = (B * sp + F) / E
          if (tp < 0) { tp = 0; sp = Math.max(0, Math.min(1, -C / A1)) } else if (tp > 1) { tp = 1; sp = Math.max(0, Math.min(1, (B - C) / A1)) }
        }
        const qx = a.x + ex * sp - (px + d2x * tp), qy = a.y + ey * sp - (py + d2y * tp), qz = a.z + ez * sp - (pz + d2z * tp)
        const rp = h.hr! * h.r + cr
        if (qx * qx + qy * qy + qz * qz < rp * rp) return true
        continue
      }
      const dx = a.x + ex * u - h.x, dy = a.y + ey * u - h.y, dz = a.z + ez * u - h.z
      const rr = h.r * 0.85 + cr
      if (dx * dx + dy * dy + dz * dz < rr * rr) return true
    }
    return false
  }
}

/** The plasma sheath: a bow shock round a craft's nose, flaring back past its wings, as the air heats it (0 … 1):
 *  a thin rim of light (the shock seen edge-on), orange to white with the heat, streaming and flickering. */
/** strong (RE-ENTRY: the burn is the race's signature) — a long fiery tail, the body glowing, orange → rose → white-violet
 *  (as AURORA's, its full heat went to white: a pale soap-bubble rim, nothing seen from behind — the art critic). */
export function makePlasma(strong = false): { mesh: THREE.Mesh; set: (heat: number, time: number) => void } {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { uHeat: { value: 0 }, uT: { value: 0 }, uStrong: { value: strong ? 1 : 0 } },
    vertexShader: /* glsl */ `
      uniform float uStrong, uT;
      varying vec3 vN; varying vec3 vV; varying float vZ; varying float vA; varying float vD;
      float vH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float vNz(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(vH(i), vH(i + vec2(1.0, 0.0)), f.x), mix(vH(i + vec2(0.0, 1.0)), vH(i + 1.0), f.x), f.y); }
      void main() {
        vA = atan(position.y, position.x);
        // A sphere flared into a shock: narrow at the nose (+z), widening and stretched behind.
        vec3 p = position;
        // (RE-ENTRY: a ragged silhouette — pushed out and in along the normal by noise running aft, more toward the tail:
        //  alpha alone can't break a crisp outline, and it still read as a glass dome — the art critic, round 3b.)
        if (uStrong > 0.5) { float sl = position.z * 2.5 + uT * 9.0; float n2 = 0.5 * (vNz(vec2(cos(vA) * 2.6 + 11.0, sl)) + vNz(vec2(sin(vA) * 2.6 + 5.0, sl * 1.3 + 2.0))); p += normal * (n2 - 0.5) * 0.5 * (1.0 - 0.5 * (position.z + 1.0) * 0.6); }
        float back = clamp(0.5 - 0.5 * p.z, 0.0, 1.0);
        p.xy *= mix(0.35, 1.1, sqrt(back));
        p.z = p.z > 0.0 ? p.z * 0.45 : p.z * mix(1.05, 1.8, uStrong);
        vZ = position.z;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = length(mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uHeat, uT, uStrong; varying vec3 vN; varying vec3 vV; varying float vZ; varying float vA; varying float vD;
      float pH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
      float pN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pH(i), pH(i + vec2(1.0, 0.0)), f.x), mix(pH(i + vec2(0.0, 1.0)), pH(i + 1.0), f.x), f.y); }
      void main() {
        float rim = pow(clamp(1.0 - abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 3.5);
        // Brightest at the nose, fading down the trailing shock; flickering, streaming.
        float nose = smoothstep(-0.45, 0.75, vZ);
        float fl = 0.75 + 0.25 * sin(uT * 41.0 + vZ * 11.0) * sin(uT * 27.0 - vZ * 5.0);
        float h = uHeat;
        vec3 c = mix(vec3(1.4, 0.42, 0.12), vec3(2.0, 1.6, 1.3), smoothstep(0.6, 1.0, h));
        float a = rim * nose * fl * smoothstep(0.15, 0.85, h) * 0.55;
        if (uStrong > 0.5) {
          // (RE-ENTRY: a burning shock, not a glass capsule — no even fill over the shell (it whitened the planet under the
          //  craft, a milky dome), saturated orange-red at its edge, a hot cap at the nose, deep red down the tail, streaming
          //  back in bands and soft at its end; no white-violet top — the art critic, round 2.)
          float e = 1.0 - abs(dot(normalize(vN), normalize(vV)));
          float cap = 0.4 * (1.0 - e) * smoothstep(0.55, 1.0, vZ);
          float flow = 0.5 + 0.5 * sin(vA * 6.0 + vZ * 9.0 - uT * 18.0) * sin(vA * 3.0 - vZ * 5.0 + uT * 11.0);
          vec3 rimC = mix(vec3(2.4, 0.75, 0.22), vec3(0.9, 0.12, 0.05), smoothstep(0.0, -1.0, vZ));
          // (Behind the nose the shell breaks into flame tongues streaming back, with gaps — noise round it (in cos/sin of the
          //  angle: no seam) and along it, running aft: a smooth shell with a crisp, even outline read as a glass capsule —
          //  the art critic, round 3.)
          float sl = vZ * 2.5 + uT * 9.0;
          float n = 0.5 * (pN(vec2(cos(vA) * 2.6 + 7.0, sl)) + pN(vec2(sin(vA) * 2.6 + 3.0, sl * 1.3 + 5.0)));
          // (Tongues everywhere but the nose cap, their gaps to nothing, and a softer rim: on the aft shell alone they were
          //  faded near the camera, and the forward shell — the outline you see — stayed a dome — the art critic, round 3b.)
          float ee = pow(e, 3.0) * 0.7;
          c = (rimC * ee + vec3(2.8, 1.7, 0.9) * cap) / max(ee + cap, 1e-3);
          a = (ee + cap) * (0.5 + 0.5 * flow) * smoothstep(-1.0, -0.55, vZ) * fl * smoothstep(0.1, 0.7, h) * 1.5;
          a *= mix(1.0, smoothstep(0.38, 0.62, n) * 1.3, 1.0 - smoothstep(0.6, 0.85, vZ));
          // (Nosed down through the burn its tail rises round the chase camera: from inside, the shell's near side was a
          //  cream hood over the bottom of the frame. Faded within ~6–16 m of the eye.)
          a *= smoothstep(6.0, 16.0, vD);
        }
        gl_FragColor = vec4(c * a, 1.0);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 18), mat)
  // (Strong: streaming past the wings, where the chase camera sees it.)
  // (Strong: its outer faces only — nosed down through the burn the chase camera is inside the shell, and its inner surface,
  //  all seen at a grazing angle, lit as rim: a cream hood over the bottom of the frame.)
  if (strong) mat.side = THREE.FrontSide
  if (strong) mesh.scale.set(5, 3, 11)
  else mesh.scale.set(4.2, 2.4, 9)
  mesh.position.set(0, 0.3, 2.2)
  mesh.frustumCulled = false
  mesh.visible = false
  // (Eased in over ~0.3 s, out at once: after a repair it appeared in one frame, +23 in the frame's brightness.)
  let cur = 0, lastT = -1
  return {
    mesh,
    set(heat, time) {
      const dt = lastT < 0 ? 0 : Math.min(0.1, Math.max(0, time - lastT)); lastT = time
      cur = heat > cur ? cur + (heat - cur) * Math.min(1, dt / 0.3) : heat
      mesh.visible = cur > 0.15
      mat.uniforms.uHeat.value = cur
      mat.uniforms.uT.value = time
    },
  }
}

/** An ORBIT race's rivals seen from afar: a glowing head on each, a few pixels across at any range — at 10 km/s
 *  half a second's gap is 5 km, where a ship is less than a pixel ("no rival ever appears on screen"). Faded
 *  out within a kilometre or so, where the ship itself shows. */
/** CLOUD FOREST in the white: each rival a soft blob of its own colour, saturated, normal-blended, growing (20–40 px) as
 *  the cloud hides it (a additive white glow on white was an 8 px smudge — the art critic, round 2). */
export function makeBlobs(n: number): { points: THREE.Points; set(i: number, p: THREE.Vector3, col: THREE.Color, a: number): void; done(): void } {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; uniform float uPx; varying vec4 vCol;
      void main() { vCol = aCol; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uPx * (20.0 + 20.0 * aCol.a); }`,
    fragmentShader: /* glsl */ `
      varying vec4 vCol;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
        if (r > 1.0 || vCol.a < 0.004) discard;
        gl_FragColor = vec4(vCol.rgb, vCol.a * exp(-r * 3.2) * 0.9);
      }`,
  })
  const points = new THREE.Points(g, mat)
  points.frustumCulled = false
  points.renderOrder = 6
  const tmp = new THREE.Color(), hsl = { h: 0, s: 0, l: 0 }
  return {
    points,
    set(i, p, c, a) {
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z
      c.getHSL(hsl); tmp.setHSL(hsl.h, Math.min(1, hsl.s + 0.7 * (1 - hsl.s)), Math.min(0.55, Math.max(0.4, hsl.l)))
      col[i * 4] = tmp.r; col[i * 4 + 1] = tmp.g; col[i * 4 + 2] = tmp.b; col[i * 4 + 3] = a
    },
    done() { g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true },
  }
}
/** RE-ENTRY low down: each rival a team-colour disc with a dark rim, normal-blended, never under 8 px — by day the additive
 *  white heads vanished against the bright haze, a rival 300 m–1.5 km off a faint dot (the art critic). */
export function makeDiscs(n: number): { points: THREE.Points; set(i: number, p: THREE.Vector3, col: THREE.Color, a: number): void; done(): void } {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; uniform float uPx; varying vec4 vCol;
      void main() {
        vCol = aCol;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * clamp(7000.0 / max(1.0, -mv.z), 8.0, 13.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vCol;
      void main() {
        float r = length(gl_PointCoord * 2.0 - 1.0);
        if (r > 1.0 || vCol.a < 0.004) discard;
        vec3 c = mix(vCol.rgb, vec3(0.03, 0.03, 0.04), smoothstep(0.58, 0.72, r));
        gl_FragColor = vec4(c, vCol.a * (1.0 - smoothstep(0.88, 1.0, r)));
      }`,
  })
  const points = new THREE.Points(g, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  return {
    points,
    set(i, p, c, a) {
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z
      col[i * 4] = c.r; col[i * 4 + 1] = c.g; col[i * 4 + 2] = c.b; col[i * 4 + 3] = a
    },
    done() { g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true },
  }
}
export function makeHeads(n: number, big = false): { points: THREE.Points; set(i: number, p: THREE.Vector3, col: THREE.Color, a: number): void; done(): void } {
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 4)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aCol', new THREE.BufferAttribute(col, 4))
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uPx: { value: Math.min(2, window.devicePixelRatio || 1) }, uBig: { value: big ? 1 : 0 } },
    vertexShader: /* glsl */ `
      attribute vec4 aCol; uniform float uPx, uBig; varying vec4 vCol;
      void main() {
        vCol = aCol;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        // (Larger close by, never under 7 px.)
        // (RE-ENTRY: bigger — a meteor shower ahead through the burn, not specks.)
        gl_PointSize = uPx * (uBig > 0.5 ? clamp(12000.0 / max(1.0, -mv.z), 9.0, 22.0) : clamp(9000.0 / max(1.0, -mv.z), 7.0, 16.0));
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vCol;
      void main() {
        vec2 q = gl_PointCoord * 2.0 - 1.0; float r = dot(q, q);
        if (r > 1.0) discard;
        float core = exp(-r * 9.0), halo = exp(-r * 2.6) * 0.45;
        gl_FragColor = vec4((vCol.rgb * halo + vec3(1.0) * core) * vCol.a, 1.0);
      }`,
  })
  const points = new THREE.Points(g, mat)
  points.frustumCulled = false
  points.renderOrder = 5
  return {
    points,
    set(i, p, c, a) {
      pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z
      col[i * 4] = c.r * 1.6; col[i * 4 + 1] = c.g * 1.6; col[i * 4 + 2] = c.b * 1.6; col[i * 4 + 3] = a
    },
    done() { g.attributes.position.needsUpdate = true; g.attributes.aCol.needsUpdate = true },
  }
}
