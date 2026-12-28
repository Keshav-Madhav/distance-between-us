// SULPHUR SPRINGS (docs/SULPHUR.md): the fumaroles — chimneys of sulphur crust on the basin's floor, steam pouring from
// their throats. The ones near the line are the course's towers (course.rocks: solid, World.near; the rivals steer round
// them); a field of smaller ones stands off it (decoration). Their steam: a column over each, billowing up and drifting
// downwind — one instanced mesh, its look all in the shader (no particles: a pool full of steam starves the wrecks').
import * as THREE from 'three'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { groundH, MOUND_U, SKY_GLSL, suT, WORLD_FADE } from './terrain'
import { FBMT_GLSL, NOISE_GLSL, NOISE_TEX } from './shaders'

/** A chimney of unit foot radius and unit height (y 0…1; its foot sunk below 0 by the caller): an irregular cone of
 *  crust, lumpy, its lip a ragged crater round a throat. Coloured by height in vertex colours — rust and iron orange at
 *  its foot, sulphur yellow banded with white salt up its sides, a pale crust at the lip, the throat burnt orange. */
export function chimneyGeometry(seed: number): THREE.BufferGeometry {
  let s = seed * 7919 + 17
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const SIDES = 18, ROWS = 12
  const ph = [rnd() * 6.28, rnd() * 6.28, rnd() * 6.28], lean = [(rnd() - 0.5) * 0.25, (rnd() - 0.5) * 0.25]
  const band = [0.2 + rnd() * 0.15, 0.48 + rnd() * 0.15, 0.7 + rnd() * 0.1]
  const C = {
    rust: [0.42, 0.17, 0.07], ochre: [0.74, 0.42, 0.12], sul: [0.95, 0.82, 0.2], salt: [0.95, 0.92, 0.8], lip: [1.0, 0.93, 0.36], throat: [0.42, 0.16, 0.05],
  }
  const mix = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
  const colAt = (t: number, k: number): number[] => {
    // (Sulphur yellow all over but its very foot: rust and ochre to a third of its height, the obelisks read as stone.)
    // (Rust to ochre over its foot's seventh, then sulphur by 0.3 — the rust was under the 8% sink; salt bands wide enough
    //  to read; ochre run-off down from the lip on a third of its sides — the art critic, round 2.)
    let c = mix(C.rust, C.ochre, sm(0.0, 0.14, t))
    c = mix(c, C.sul, sm(0.14, 0.3, t))
    for (const b of band) c = mix(c, C.salt, Math.max(0, 1 - Math.abs(t - b) / 0.06) * 0.95)
    if ((Math.sin(k * 12.9898 + ph[2] * 7.1) * 43758.5 % 1 + 1) % 1 < 0.33) c = mix(c, C.ochre, sm(0.55, 0.9, t) * 0.7)
    c = mix(c, C.lip, sm(0.86, 0.98, t))
    const g = 0.88 + 0.24 * Math.sin(k * 2.1 + t * 13 + ph[0]) * Math.sin(k * 0.7 + ph[1])
    return [c[0] * g, c[1] * g, c[2] * g]
  }
  const ring: number[][][] = []
  for (let j = 0; j <= ROWS; j++) {
    const t = j / ROWS, r: number[][] = []
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2
      // Lumps of crust (bigger low down), the cone narrowing to a third at its lip.
      const lump = 1 + 0.16 * Math.sin(a * 3 + ph[0] + t * 4) * Math.sin(a * 2 + ph[1] + t * 7) * (1 - 0.5 * t) + (rnd() - 0.5) * 0.08
      // (Bulges stacked up it and a flared lip — a crust grown in layers, not a faceted obelisk.)
      const rr = (1 - 0.64 * Math.pow(t, 0.85)) * lump + 0.1 * Math.pow(Math.sin(t * Math.PI * 4.5 + ph[2]), 2) * (1 - t) + 0.16 * sm(0.86, 1, t)
      r.push([Math.cos(a) * rr + lean[0] * t, j === 0 ? 0 : t + (rnd() - 0.5) * 0.02, Math.sin(a) * rr + lean[1] * t])
    }
    ring.push(r)
  }
  const pos: number[] = [], col: number[] = []
  const tri = (a: number[], b: number[], c: number[], ca: number[], cb: number[], cc: number[]) => { pos.push(...a, ...b, ...c); col.push(...ca, ...cb, ...cc) }
  for (let j = 0; j < ROWS; j++)
    for (let k = 0; k < SIDES; k++) {
      const k2 = (k + 1) % SIDES, a = ring[j][k], b = ring[j][k2], c = ring[j + 1][k], d = ring[j + 1][k2]
      const ca = colAt(j / ROWS, k), cb = colAt(j / ROWS, k2), cc = colAt((j + 1) / ROWS, k), cd = colAt((j + 1) / ROWS, k2)
      tri(a, c, b, ca, cc, cb); tri(b, c, d, cb, cc, cd)
    }
  // The lip: a ragged rim folding in to a throat that drops into the dark.
  const top = ring[ROWS], cx = lean[0], cz = lean[1]
  // (Ragged, not alternating: every other vertex up read as a crown.)
  const inner = top.map((v) => [cx + (v[0] - cx) * 0.55, 1 + 0.03 + rnd() * 0.04, cz + (v[2] - cz) * 0.55])
  const throat = top.map((v) => [cx + (v[0] - cx) * 0.4, 0.86, cz + (v[2] - cz) * 0.4])
  for (let k = 0; k < SIDES; k++) {
    const k2 = (k + 1) % SIDES
    tri(top[k], inner[k], top[k2], C.lip, C.lip, C.lip); tri(top[k2], inner[k], inner[k2], C.lip, C.lip, C.lip)
    tri(inner[k], throat[k], inner[k2], C.ochre, C.throat, C.ochre); tri(inner[k2], throat[k], throat[k2], C.ochre, C.throat, C.throat)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  // (Its vertices shared, so its normals smooth: unindexed, every triangle had its own face normal — lemon facets. The
  //  lip keeps its crease: its colours differ there.)
  const m = mergeVertices(g, 1e-4)
  m.computeVertexNormals()
  m.computeBoundingSphere()
  return m
}

/** A chimney's radius across it at height fraction `t`, in its own radii (collisions; the rivals keep 1.8 clear). */
export const chimneyProf = (_th: number, t: number): number => 1.1 * (1 - 0.64 * Math.pow(Math.max(0, t), 0.85))

/** The field of small chimneys off the line on the basin's floor (decoration): instance matrices and their
 *  [x, z, reach, height] for culling. Deterministic from the seed; none within `clear` m of the line. */
export function chimneyField(lineX: (z: number) => number, seed: number, clear: number): { mats: THREE.Matrix4[]; at: number[]; tops: [number, number, number, number][] } {
  let s = seed * 48271 + 7
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  const mats: THREE.Matrix4[] = [], at: number[] = [], tops: [number, number, number, number][] = []
  const q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  // Clusters on the floor (the fumarole field 44–54 km most), a few on the terraces' treads.
  for (let c = 0; c < 70; c++) {
    const z = c < 44 ? 44000 + rnd() * 10000 : 26000 + rnd() * 18000
    const lat = (rnd() < 0.5 ? -1 : 1) * (clear + rnd() * (c < 44 ? 3200 : 6500))
    const n = 2 + Math.floor(rnd() * 5)
    for (let k = 0; k < n; k++) {
      const x = lineX(z) + lat + (rnd() - 0.5) * 260, zz = z + (rnd() - 0.5) * 260
      if (Math.abs(x - lineX(zz)) < clear || suT(x, zz) > 0.6) continue
      const r = 7 + rnd() * 16, h = r * (2.2 + rnd() * 2.2)
      const gy = groundH(x, zz)
      mats.push(new THREE.Matrix4().compose(v.set(x, gy - 0.1 * h, zz), q.setFromAxisAngle(up, rnd() * 6.28), sc.set(r, h, r)))
      at.push(x, zz, r * 1.8 + h * 0.5, h)
      tops.push([x, gy + 0.9 * h, zz, r * 0.4])
    }
  }
  return { mats, at, tops }
}

/** Steam over the chimneys: a column from each throat (x, top y, z, throat radius), billowing up, widening and leaning
 *  downwind, fading as it rises — one instanced open cylinder; its look in the shader. Drawn after the world, unlit. */
export class SteamColumns {
  readonly mesh: THREE.InstancedMesh
  private readonly mat: THREE.ShaderMaterial
  /** `size`: each top's [radius, height] (default: tall columns); `v` 0.5–2.5 varies them. */
  constructor(scene: THREE.Scene, tops: [number, number, number, number][], size?: (i: number, r: number, v: number) => [number, number]) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 14, 10, true)
    g.translate(0, 0.5, 0)
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, tNoise: { value: NOISE_TEX }, ...MOUND_U, ...WORLD_FADE },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vW;
        varying float vT;
        varying vec3 vN;
        varying float vSeed;
        varying vec3 vO;
        varying float vR;
        varying vec3 vNt;
        varying float vK;
        varying float vH;
        varying float vIso;
        float sSeed, sR0, sH, sK;
        vec3 sO, sWind;
        // The column at height t (0–1) round the unit direction p: widening as it rises (×6 at the top, spreading flat
        // downwind), its outline torn ±15% by billows rising with time, leaning hard downwind. (Smooth sine bands, it read
        // as a tube — a cotton swab — the art critic. A gentler wobble, no twist round it: the helical folds read as torn
        // paper; each its own wind and lean — one lean and one curve over ~200 read as a planted row of feathers — round 2.)
        // sK: how tall for its width. A spring's low blanket (60–120 m high, hundreds wide) took the same ×6 flare — a
        // steam table kilometres across floating 60–90 m up, its 14-sided rim kilometre-long straight edges the camera
        // flew under: 'a flat steam slab with a ruler-straight edge cutting through the sky', round 20's worst bug. Low and
        // wide, it is now a mound — widest on the water, thinning as it rises, nothing overhanging to fly under.
        vec3 colW(float t, vec3 p) {
          float wob = 1.0 + 0.15 * (sin(t * 7.0 - uTime * 1.1 + sSeed * 6.3) * 0.6 + sin(t * 17.0 - uTime * 2.3 + sSeed * 3.0) * 0.4);
          float rr = sR0 * mix(1.9 - 1.1 * pow(t, 1.4), 1.0 + 5.0 * pow(t, 0.8), sK) * wob;
          vec3 w = sO + vec3(p.x * rr, t * sH, p.z * rr) + sWind * sH * t * t * (0.35 + 0.6 * fract(sSeed * 3.7));
          // (Its top spread a little downwind.)
          return w + sWind * sR0 * 0.8 * sK * smoothstep(0.6, 1.0, t) * max(0.0, dot(p, normalize(sWind)));
        }
        void main() {
          sO = instanceMatrix[3].xyz;
          sR0 = length(instanceMatrix[0].xyz); sH = length(instanceMatrix[1].xyz);
          sK = smoothstep(0.6, 3.0, sH / sR0);
          sSeed = fract(sin(dot(sO.xz, vec2(12.9898, 78.233))) * 43758.5453);
          sWind = vec3(0.55 + 0.4 * (sSeed - 0.5), 0.0, 0.25 + 0.8 * (fract(sSeed * 7.1) - 0.5));
          float t = position.y;
          vec3 p0 = normalize(vec3(position.x, 0.0, position.z));
          vec3 w = colW(t, p0);
          vSeed = sSeed; vW = w; vT = t; vN = p0; vO = sO; vR = sR0; vK = sK; vH = sH;
          vIso = sH / (6.2832 * sR0 * mix(1.9 - 1.1 * pow(0.7, 1.4), 1.0 + 5.0 * pow(0.7, 0.8), sK));
          // The surface's own normal, as it widens and leans (by differences along and round it), for its soft outline —
          // the upright cylinder's flat normal said 'facing you' where a leaning, widened top turns edge-on.
          vec3 p1 = vec3(p0.x * 0.9950 - p0.z * 0.0998, 0.0, p0.x * 0.0998 + p0.z * 0.9950);
          vec3 n = cross(colW(t, p1) - w, colW(t + 0.02, p0) - w);
          vNt = normalize(n * sign(dot(n, p0)) + p0 * 1e-4);
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vO;
        varying float vR;
        ${SKY_GLSL}
        ${NOISE_GLSL}
        ${FBMT_GLSL}
        varying vec3 vW;
        varying float vT;
        varying vec3 vN;
        varying float vSeed;
        varying vec3 vNt;
        varying float vK;
        varying float vH;
        varying float vIso;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          float rim = abs(dot(V, normalize(vNt)));
          // Eaten away by noise scrolling up it — soft at its edges, torn into wisps at its top, dissolving there; its
          // silhouette soft, its lumps shaded (crisp folded edges and flat tops read as paper — round 2).
          // (Billows as tall as they are wide: round the column the noise was 3.4× as fine as up it — vertical streaks, 'stiff
          //  white bristles, feather dusters', every critic since round 2 — and its angle wrapped at 13.9 of the noise's
          //  8-unit tile, a seam down every plume. Now once round = one tile, up it scaled by the height over the girth at
          //  70% of the way up, where a plume is widest in view.)
          float ang = atan(vN.z, vN.x) / 6.2832 + 0.5;
          float b = fbmT(vec2(ang * 8.0 + vSeed * 37.0, vT * 8.0 * vIso - uTime * 0.42 + vSeed * 11.0));
          float a = pow(smoothstep(0.0, 0.9, rim), 1.5) * smoothstep(0.0, 0.06, vT) * smoothstep(0.15 + 0.55 * vT, 0.65 + 0.35 * vT, b + 0.3);
          // (A spring's low mound dissolves at a height that wanders round it and drifts with time — billows, not a level cut:
          //  'an opaque pale slab with a ruler-straight flat top, like a table', the critic after a03aa29. Columns as before.)
          float bb = fbmT(vec2(ang * 8.0 + vSeed * 7.0, uTime * 0.056 + vSeed * 1.4));
          float top0 = mix(0.2 + 0.6 * bb, 0.6, vK);
          a *= 1.0 - smoothstep(top0, top0 + mix(0.22, 0.4, vK), vT);
          // Lit by the low sun on its sun side, the sky's grey in its shade; looking toward the sun through it, it glows.
          vec3 nN = normalize(vN + 0.6 * vec3(b - 0.5, 0.4, fract(b * 7.0) - 0.5));
          float lit = 0.5 + 0.5 * dot(nN, SUN_DIR);
          vec3 c = mix(vec3(0.44, 0.44, 0.48), vec3(1.0, 0.94, 0.84), lit) * (0.85 + 0.15 * vSeed);
          c += SUN_COL * pow(max(dot(-V, SUN_DIR), 0.0), 6.0) * 0.35;
          // (Only what would cross the lens dissolves — by the fragment's own distance: faded by the column's foot, the whole
          //  column was gone within ~200 m and you never passed a steaming chimney.)
          a *= smoothstep(20.0, 140.0, length(cameraPosition - vW));
          // (Inside one — flying through a spring's mound — its walls all but gone: a hollow see-through shell seen from within,
          //  leaning over you and cut by the near fade, was 'a huge pale wedge with a ruler-straight diagonal edge'. Mist from
          //  inside is a thin haze, not walls. The camera against the column's own axis and radius at its height.)
          {
            float tc = (cameraPosition.y - vO.y) / vH;
            if (tc > -0.3 && tc < 1.0) {
              float tq = clamp(tc, 0.0, 1.0);
              vec3 wind = vec3(0.55 + 0.4 * (vSeed - 0.5), 0.0, 0.25 + 0.8 * (fract(vSeed * 7.1) - 0.5));
              vec2 axc = vO.xz + wind.xz * vH * tq * tq * (0.35 + 0.6 * fract(vSeed * 3.7));
              float rc = vR * mix(1.9 - 1.1 * pow(tq, 1.4), 1.0 + 5.0 * pow(tq, 0.8), vK);
              float ins = (1.0 - smoothstep(0.75, 1.05, length(cameraPosition.xz - axc) / rc)) * (1.0 - smoothstep(0.75, 1.0, tc));
              a *= 1.0 - 0.85 * ins;
            }
          }
          c = applyFog(c, vW);
          gl_FragColor = vec4(c, a * 0.7);
        }`,
    })
    this.mesh = new THREE.InstancedMesh(g, this.mat, Math.max(1, tops.length))
    const m = new THREE.Matrix4()
    // (Tall: 160 m columns over a 50 km basin were wisps on the horizon.)
    // (Sizes varied ×0.5–2.5: one size everywhere read as a planted row.)
    tops.forEach(([x, y, z, r], i) => { const v = 0.5 + 2 * Math.abs(Math.sin(x * 0.0137 + z * 0.0091)); const [R, H] = size ? size(i, r, v) : [Math.max(5, r * 1.3 * Math.sqrt(v)), (320 + r * 26) * (0.6 + 0.4 * v)]; m.makeScale(R, H, R); m.setPosition(x, y, z); this.mesh.setMatrixAt(i, m) })
    this.mesh.count = tops.length
    this.mesh.frustumCulled = false
    // (Under the particles' order: drawn after them, it was blended over the crash smoke and fireballs.)
    this.mesh.renderOrder = 1
    scene.add(this.mesh)
  }
  update(time: number): void { this.mat.uniforms.uTime.value = time }
  private readonly saved = new Map<number, THREE.Matrix4>()
  /** A chimney broken through: its column gone with it (the first instances are the course's chimneys, in order). */
  hide(i: number): void {
    if (i < 0 || i >= this.mesh.count || this.saved.has(i)) return
    const m = new THREE.Matrix4()
    this.mesh.getMatrixAt(i, m)
    this.saved.set(i, m)
    this.mesh.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0))
    this.mesh.instanceMatrix.needsUpdate = true
  }
  /** A new race: every column back. */
  restore(): void {
    for (const [i, m] of this.saved) this.mesh.setMatrixAt(i, m)
    if (this.saved.size) this.mesh.instanceMatrix.needsUpdate = true
    this.saved.clear()
  }
}
