// A craft through water (FLASH FLOOD's flood, LOST CITY's swamp): its spray and its wake.
// - The plume: a mesh riding each craft — two wings of spray thrown out from the hull's sides and back (a chase camera
//   sees them flare past it, as off a powerboat), and a rooster tail behind for a rival seen from afar. Translucent
//   streaks drawn along the throw, scrolling; gone within a few metres of the lens. (The first spray was smoke puffs
//   emitted behind the craft — where the chase camera is: grey cotton balls and blobs on the lens, a dotted chain at
//   Mach 6, and enough of them to fill the smoke pool.)
// - The wake: each craft's V of foam on the water behind it (the ground shader, terrain.ts uWake: the nearest 10).
import * as THREE from 'three'
import { MOUND_U, SKY_GLSL } from './terrain'

/** Most plumes drawn at once (the field and the ghost). */
const MAX = 12
/** Its local frame: x right, y up, z forward; 1 unit of z is the plume's length (scaled per craft by its speed), 1 of
 *  y its height (by how deep it runs). Wings from the hull's sides, splayed ~16° out and leaning out as they rise. */
function plumeGeometry(): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], kind: number[] = []
  const NU = 14, NV = 4
  const sheet = (at: (u: number, v: number) => [number, number, number], k: number) => {
    const base = pos.length / 3
    for (let i = 0; i <= NU; i++) for (let j = 0; j <= NV; j++) {
      const u = i / NU, v = j / NV
      pos.push(...at(u, v)); uv.push(u, v); kind.push(k)
    }
    const idx: number[] = []
    for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) {
      const a = base + i * (NV + 1) + j, b = a + NV + 1
      idx.push(a, b, a + 1, b, b + 1, a + 1)
    }
    return idx
  }
  // (Heights in units of the plume's height: the wings rise fast off the hull and fall over their length.)
  const wingH = (u: number) => Math.sin(Math.PI * Math.pow(u, 0.55)) * (1 - 0.3 * u)
  const idx: number[] = []
  for (const sx of [-1, 1]) idx.push(...sheet((u, v) => {
    const h = wingH(u) * v
    // (x in metres: the hull's half-width, the splay over the length — 0.29 of it — and the lean as it rises.)
    return [sx * (3.2 + u * 0.29 * 60 + h * 6), h, 0.08 - u]
  }, sx))
  // The rooster tail: a trough of two sheets tilted ±25° behind the craft, higher, further.
  for (const sx of [-1, 1]) idx.push(...sheet((u, v) => {
    const h = Math.sin(Math.PI * Math.pow(u, 0.7)) * 1.25 * v
    return [sx * (0.6 + h * 0.45 * 8 + u * 6), h, -0.06 - u * 1.15]
  }, 0))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
  g.setIndex(idx)
  return g
}

export class WakePlumes {
  readonly mesh: THREE.InstancedMesh
  private readonly str: THREE.InstancedBufferAttribute
  private readonly mat: THREE.ShaderMaterial
  private readonly m = new THREE.Matrix4()
  private readonly q = new THREE.Quaternion()
  private readonly s = new THREE.Vector3()
  private readonly p = new THREE.Vector3()
  private readonly up = new THREE.Vector3(0, 1, 0)
  private n = 0
  private wakes: { x: number; z: number; fx: number; fz: number; s: number; d: number }[] = []

  constructor(scene: THREE.Scene) {
    const g = plumeGeometry()
    this.str = new THREE.InstancedBufferAttribute(new Float32Array(MAX), 1)
    g.setAttribute('aStr', this.str)
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        ${SKY_GLSL}
        attribute float aKind;
        attribute float aStr;
        varying vec2 vUv;
        varying float vStr;
        varying float vKind;
        varying vec3 vW;
        void main() {
          vUv = uv; vStr = aStr; vKind = aKind;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vW = w.xyz;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uTime;
        varying vec2 vUv;
        varying float vStr;
        varying float vKind;
        varying vec3 vW;
        float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
        float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.0), f * f * (3.0 - 2.0 * f)); }
        void main() {
          if (vStr <= 0.001) discard;
          float u = vUv.x, v = vUv.y;
          // Streaks along the throw (fine across, long along), scrolling out from the hull; ragged at the top.
          // (Clumps of spray, not fine lines: made visible close up, the fine streaks along the throw read as radial speed
          //  lines spreading from the hull across the water — round 2. Densest at the hull, thinning out along the throw.)
          float across = v * 3.2 + (vKind == 0.0 ? 17.0 : 3.0 * vKind);
          float st = n1(across * 1.6) * 0.5 + n1(u * 11.0 - uTime * 8.0 + across * 2.0) * 0.5;
          // (Broken along the throw too, into soft clumps: continuous, a few strong streaks ran out from the hull as long
          //  straight-edged wedges — 'flat translucent cards with hard triangle edges, plainly visible', round 17's critic.)
          st = smoothstep(0.3, 0.9, st) * smoothstep(0.2, 0.75, n1(u * 7.0 - uTime * 6.0 + across * 5.3));
          float a = st * smoothstep(0.0, 0.08, u) * (1.0 - smoothstep(0.2, 0.85, u)) * (1.0 - smoothstep(0.3, 1.0, v));
          // (Gone near the lens, and faint: in a pack running the channel the camera sat among a dozen sheets — at 0.6
          //  a white veil over the screen.)
          float dc = length(vW - cameraPosition);
          // (Faded only right at the lens, 4–12 m: over 10–45 m the chase camera, ~12 m back, never saw its own craft throw a
          //  drop in 5 m of water — the art critic, round 2.)
          a *= smoothstep(4.0, 12.0, dc) * vStr * (vKind == 0.0 ? 0.42 : 0.3);
          if (a < 0.004) discard;
          // (Lighter at its top edge, darker at its base.)
          vec3 c = mix(vec3(0.62, 0.58, 0.5), vec3(0.95, 0.94, 0.91), smoothstep(0.1, 0.7, v)) * mix(0.35, 1.0, DAYK);
          gl_FragColor = vec4(applyFog(c, vW), a);
        }`,
    })
    this.mesh = new THREE.InstancedMesh(g, this.mat, MAX)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = 3
    scene.add(this.mesh)
  }

  /** Each frame, before the draw: a plume and a wake for every craft running in water. `water` its depth under the
   *  craft (m); the plume's length by its speed, its height by the depth. */
  update(time: number, cam: THREE.Vector3, crafts: { pos: THREE.Vector3; fwd: THREE.Vector3; speed: number; water: number; airborne: boolean; dead: boolean }[]): void {
    this.mat.uniforms.uTime.value = time
    this.n = 0
    this.wakes.length = 0
    for (const P of crafts) {
      if (this.n >= MAX) break
      if (P.water < 0.05 || P.airborne || P.dead || P.speed < 60) continue
      const k = Math.min(1, P.water * 1.6) * Math.min(1, P.speed / 900)
      const d2 = P.pos.distanceToSquared(cam)
      this.wakes.push({ x: P.pos.x, z: P.pos.z, fx: P.fwd.x, fz: P.fwd.z, s: k, d: d2 })
      if (d2 > 4000 * 4000) continue
      const L = 25 + Math.min(45, P.speed * 0.02), H = 2 + 6 * Math.min(1, P.water * 0.8)
      // (From mid-hull, a few metres forward: flaring beside the craft in the chase view.)
      this.p.set(P.pos.x + P.fwd.x * 3, P.pos.y - 1.6, P.pos.z + P.fwd.z * 3)
      this.q.setFromAxisAngle(this.up, Math.atan2(P.fwd.x, P.fwd.z))
      this.s.set(1, H, L)
      this.m.compose(this.p, this.q, this.s)
      this.mesh.setMatrixAt(this.n, this.m)
      this.str.array[this.n] = k
      this.n++
    }
    this.mesh.count = this.n
    this.mesh.instanceMatrix.needsUpdate = true
    this.str.needsUpdate = true
    // The wakes: the 10 nearest the camera (x, z, forward × strength).
    this.wakes.sort((a, b) => a.d - b.d)
    const U = MOUND_U.uWake.value
    for (let i = 0; i < U.length; i++) {
      const w = this.wakes[i]
      if (w) U[i].set(w.x, w.z, w.fx * w.s, w.fz * w.s); else U[i].set(0, 0, 0, 0)
    }
  }
}
