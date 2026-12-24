// GIANTS (docs/GIANTS.md): VERDANT's grove of giant trees — the trunks (the course's towers in the nave, solid; the grove
// either side of it, decoration), their crowns a roof high over the line, the fallen giants lying across it (ramps: the
// ground under them is terrain.ts giLogs), the hollow giant lying along it (a tunnel: its walls solid through the
// World.near hook here), and shafts of sun slanting down through gaps in the roof.
import * as THREE from 'three'
import { GI, giLineX, groundH, MOUND_U, SKY_GLSL, SUN_DIR, WORLD_FADE } from './terrain'
import { FBMT_GLSL, NOISE_TEX } from './shaders'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Obstacle } from './world'

const rngOf = (seed: number) => { let s = seed * 48271 + 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }

/** The vault's backing: a dark leaf-roof over the nave just above the boughs' tips, so the sky shows only through a
 *  few big ragged windows — where the shafts come down through it on the line, and over each fallen giant — not through
 *  hundreds of slivers between the boughs' facets, which swept across the top of the frame like breaking glass (the art
 *  critic, round 2). In 4 km chunks, culled whole. `first`: the first rank (the boughs' trunks). */
export function vaultBacking(scene: THREE.Object3D, first: Giant[], spots: [number, number, number][]): void {
  const sun = new THREE.Vector3(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).normalize()
  const STEP = 200, HW = 560, CH = 4000, NL = 8
  const roofY = (z: number): number => {
    let mh = Infinity
    for (const t of first) if (Math.abs(t.z - z) < 700) mh = Math.min(mh, t.h)
    return groundH(giLineX(z), z) + (mh === Infinity ? 300 : 0.75 * mh) + 40
  }
  // The windows: [x, z, half along, half across] — where each shaft on the line meets the roof, and over each log.
  const wins: THREE.Vector4[] = []
  for (const [x, z, w] of spots) {
    if (Math.abs(x - giLineX(z)) > 320) continue
    const Y = roofY(z) - groundH(x, z)
    wins.push(new THREE.Vector4(x + (sun.x / sun.y) * Y, z + (sun.z / sun.y) * Y, 90 + w * 0.8, 60 + w * 0.5))
  }
  for (const [lz] of GI.logs) wins.push(new THREE.Vector4(giLineX(lz), lz, 130, 110))
  for (let z0 = GI.span[0]; z0 < GI.span[1]; z0 += CH) {
    const z1 = Math.min(GI.span[1], z0 + CH), nz = Math.max(1, Math.round((z1 - z0) / STEP))
    const pos: number[] = [], uv: number[] = [], idx: number[] = []
    for (let j = 0; j <= nz; j++) {
      const z = z0 + ((z1 - z0) * j) / nz, cx = giLineX(z), y = roofY(z)
      for (let k = 0; k <= NL; k++) {
        const u = k / NL, lat = (u * 2 - 1) * HW
        // (Sagging a little toward the middle — no flat ceiling.)
        pos.push(cx + lat, y - 25 * (1 - (u * 2 - 1) ** 2), z); uv.push(u, j / nz)
      }
    }
    for (let j = 0; j < nz; j++) for (let k = 0; k < NL; k++) { const a = j * (NL + 1) + k, b = a + NL + 1; idx.push(a, b, a + 1, a + 1, b, b + 1) }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx)
    g.computeBoundingSphere()
    const mine = wins.filter((w) => w.y > z0 - 400 && w.y < z1 + 400).slice(0, 16)
    while (mine.length < 16) mine.push(new THREE.Vector4(0, -1e9, 1, 1))
    const mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uWin: { value: mine }, tNoise: { value: NOISE_TEX }, ...MOUND_U, ...WORLD_FADE },
      vertexShader: /* glsl */ `
        varying vec2 vUv; varying vec3 vW;
        void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        ${FBMT_GLSL}
        uniform vec4 uWin[16];
        varying vec2 vUv; varying vec3 vW;
        void main() {
          // Ragged leafy edges in world space (no screen dither to shimmer): the windows, and its sides under the crowns.
          float n = fbmT(vW.xz * 0.012 + 3.0);
          float open = 0.0;
          for (int i = 0; i < 16; i++) { vec2 d = (vW.xz - uWin[i].xy) / uWin[i].zw; open = max(open, 1.0 - smoothstep(0.7, 1.0, length(d) + 0.35 * (n - 0.5))); }
          float side = smoothstep(0.82, 1.0, abs(vUv.x * 2.0 - 1.0) + 0.25 * (n - 0.5));
          if (max(open, side) > 0.5) discard;
          vec3 c = vec3(0.035, 0.06, 0.04) * (0.8 + 0.4 * fbmT(vW.xz * 0.004 + 9.0));
          gl_FragColor = vec4(applyFog(c, vW), 1.0);
        }`,
    })
    const m = new THREE.Mesh(g, mat)
    scene.add(m)
  }
}

/** A giant's trunk of unit foot radius and unit height (y 0…1; its foot sunk by the caller): a column tapering to
 *  0.45, its foot flared into buttresses, deep vertical furrows in its bark. Red-brown bark, the furrows dark, moss
 *  green low on one side. Vertex colours, flat-shaded. */
export function trunkGeometry(seed: number): THREE.BufferGeometry {
  const r = rngOf(seed), SIDES = 14, ROWS = 8
  const ph = r() * 6.28, buttress = 3 + Math.floor(r() * 3)
  const ring: number[][][] = [], cols: number[][][] = []
  for (let j = 0; j <= ROWS; j++) {
    const t = Math.pow(j / ROWS, 1.6), row: number[][] = [], cr: number[][] = []
    for (let k = 0; k < SIDES; k++) {
      const a = (k / SIDES) * Math.PI * 2
      // (5.5 a turn, not 7: at 14 sides sin(7a) took the same value at every vertex — no furrows at all.)
      const furrow = 0.08 * Math.abs(Math.sin(a * 5.5 + ph + t * 2.0))
      const flare = 0.9 * Math.exp(-t * 14) * (0.6 + 0.4 * Math.abs(Math.cos(a * buttress * 0.5 + ph)))
      // (A redwood's column: barely tapering — at 0.55 it went to a point like a carrot — the art critic.)
      const rr = (1 - 0.3 * t) * (1 - furrow) + flare
      row.push([Math.cos(a) * rr, t, Math.sin(a) * rr])
      const groove = furrow / 0.08
      const moss = sm(0.16, 0.02, t) * sm(-0.2, 0.6, Math.sin(a + ph))
      let c = [0.46 - 0.26 * groove, 0.22 - 0.12 * groove, 0.13 - 0.07 * groove]
      c = [c[0] + (0.16 - c[0]) * moss, c[1] + (0.26 - c[1]) * moss, c[2] + (0.1 - c[2]) * moss]
      // (The foot dark where it meets the litter: a bright ring of bark on the ground read as a pot it stood in.)
      const g = (0.9 + 0.2 * r()) * (1 - 0.45 * sm(0.03, 0, t))
      cr.push([c[0] * g, c[1] * g, c[2] * g])
    }
    ring.push(row); cols.push(cr)
  }
  const pos: number[] = [], col: number[] = []
  for (let j = 0; j < ROWS; j++)
    for (let k = 0; k < SIDES; k++) {
      const k2 = (k + 1) % SIDES
      const q = [[j, k], [j + 1, k], [j, k2], [j, k2], [j + 1, k], [j + 1, k2]]
      for (const [a, b] of q) { pos.push(...ring[a][b]); col.push(...cols[a][b]) }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}
/** A trunk's radius across it at height fraction `t`, in its foot radii (collisions; the AI keeps 1.8 clear). */
export const trunkProf = (_th: number, t: number): number => (1 - 0.3 * Math.pow(Math.max(0, t), 1.6)) * 0.95 + 0.85 * Math.exp(-Math.max(0, t) * 14)

/** A crown, a redwood's: foliage in clumps up the top of the trunk, a narrow spire (unit height, the trunk's axis at
 *  x = z = 0, y 0 the crown's foot, 1 its tip): wider below, a few masses off to each side on short limbs, dark
 *  blue-green, lighter on their tops. (Broad flat masses read as umbrella acacias — savanna, not a redwood grove.) */
/** A redwood's crown, unit height (0 its base, 1 its tip), radius ~0.34 at its base: 18–21 lumps in whorls of three, each
 *  whorl turned ~2.4 rad, packed so it reads as one ragged mass; smooth normals (each lump's own centre, 70%), dark
 *  undersides and lit tops, each lump its own shade and hue. `spike`: a bare dead top. (Nine flattened clumps stacked up a
 *  pole read as a pagoda, a stack of plates — the art critic, round 3.) */
export function crownGeometry(seed: number, spike = false): THREE.BufferGeometry {
  const r = rngOf(seed + 7), pos: number[] = [], col: number[] = [], nrm: number[] = []
  const W = 6 + Math.floor(r() * 2)
  const Rad = (y: number) => 0.3 * Math.pow(1 - y, 0.8) + 0.04
  let rot = r() * 6.283
  const b = new THREE.IcosahedronGeometry(1, 0).toNonIndexed(), P = b.attributes.position as THREE.BufferAttribute
  const lump = (cx: number, cy: number, cz: number, sx: number, sy: number, shade: number, hue: number) => {
    for (let v = 0; v < P.count; v += 3) {
      // the face normal, for the 30% share
      const ax = P.getX(v), ay = P.getY(v), az = P.getZ(v), bx = P.getX(v + 1), by = P.getY(v + 1), bz = P.getZ(v + 1), qx = P.getX(v + 2), qy = P.getY(v + 2), qz = P.getZ(v + 2)
      let fx = (by - ay) * (qz - az) - (bz - az) * (qy - ay), fy = (bz - az) * (qx - ax) - (bx - ax) * (qz - az), fz = (bx - ax) * (qy - ay) - (by - ay) * (qx - ax)
      const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl
      for (let k = 0; k < 3; k++) {
        const px = P.getX(v + k), py = P.getY(v + k), pz = P.getZ(v + k)
        const jit = 0.85 + 0.25 * Math.sin(px * 6 + pz * 5 + cy * 13)
        pos.push(cx + px * sx * jit, cy + py * sy * jit, cz + pz * sx * jit)
        let nx = px * 0.7 + fx * 0.3, ny = py * 0.7 + fy * 0.3, nz = pz * 0.7 + fz * 0.3
        const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl
        nrm.push(nx, ny, nz)
        const top = sm(-0.4, 0.6, ny)
        col.push((0.035 + 0.065 * top) * shade * (1 + hue), (0.075 + 0.095 * top) * shade, (0.05 + 0.03 * top) * shade * (1 - hue))
      }
    }
  }
  const top = spike ? 0.88 : 0.97
  for (let w = 0; w < W; w++) {
    const y = 0.06 + (top - 0.12) * (w / (W - 1))
    const R = Rad(y)
    rot += 2.4 + (r() - 0.5) * 0.8
    for (let k = 0; k < 3; k++) {
      const a = rot + (k * 6.283) / 3 + (r() - 0.5) * 0.5, out = R * (0.6 + 0.4 * r())
      const sx = R * (0.55 + 0.25 * r()), sy = sx * (0.75 + 0.15 * r())
      // (The lower two whorls drooping.)
      const droop = w < 2 ? -sx * 0.25 : 0
      lump(Math.cos(a) * out, y + droop, Math.sin(a) * out, sx, sy, 0.88 + 0.24 * r(), (r() - 0.5) * 0.2)
    }
  }
  // The leader at the top, or a bare dead spike.
  if (spike) {
    const H0 = 0.82, H1 = 1.0, rr = 0.025
    for (let k = 0; k < 4; k++) {
      const a0 = (k / 4) * 6.283, a1 = ((k + 1) / 4) * 6.283
      const v = [[Math.cos(a0) * rr, H0, Math.sin(a0) * rr], [Math.cos(a1) * rr, H0, Math.sin(a1) * rr], [0, H1, 0]]
      for (const p of v) { pos.push(p[0], p[1], p[2]); nrm.push(Math.cos((a0 + a1) / 2), 0.3, Math.sin((a0 + a1) / 2)); col.push(0.45, 0.38, 0.3) }
    }
  } else lump(0, top - 0.04, 0, 0.06, 0.07, 1.05, 0)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeBoundingSphere()
  return g
}

/** A fallen giant lying across the line: unit half-length along x (−1…1), its cross-section the ground's ridge under it
 *  (terrain.ts giLogs: height e^(−v²) over v = z/r, v ±1.8 — scaled by its height and r), so its top is the ground you
 *  ride; bark furrowed along it, moss on its crest, its cut ends pale wood. (A round log on a ridge of another shape
 *  floated beside it — the code critic.) */
export function logGeometry(): THREE.BufferGeometry {
  const N = 30, LEN = 14
  const pos: number[] = [], col: number[] = []
  const prof = (k: number) => { const v = -1.8 + (3.6 * k) / N; return [v, Math.exp(-v * v)] }
  const bark = (k: number, i: number, y: number) => {
    // (Broad, low-contrast bark — fine furrows across the way strobed at Mach 7 — under a bright moss crest, a green bar
    //  across the dark floor: the old dark crest read as maroon clay — the art critic, round 2.)
    const g = 0.5 + 0.5 * Math.sin(k * 0.6 + i * 0.35)
    const moss = sm(0.75, 0.95, y)
    const c = [0.36 - 0.08 * g, 0.18 - 0.04 * g, 0.1 - 0.02 * g]
    return [c[0] + (0.3 - c[0]) * moss, c[1] + (0.45 - c[1]) * moss, c[2] + (0.12 - c[2]) * moss]
  }
  for (let i = 0; i < LEN; i++)
    for (let k = 0; k < N; k++) {
      const u0 = -1 + (2 * i) / LEN, u1 = -1 + (2 * (i + 1)) / LEN
      const [v0, y0] = prof(k), [v1, y1] = prof(k + 1)
      const v = [[u0, y0, v0], [u1, y0, v0], [u0, y1, v1], [u1, y1, v1]]
      const c = [bark(k, i, y0), bark(k, i + 1, y0), bark(k + 1, i, y1), bark(k + 1, i + 1, y1)]
      for (const q of [0, 2, 1, 1, 2, 3]) { pos.push(...v[q]); col.push(...c[q]) }
    }
  // Its cut ends: pale wood in rings.
  for (const u of [-1, 1]) for (let k = 0; k < N; k++) {
    const [v0, y0] = prof(k), [v1, y1] = prof(k + 1)
    const ring = 0.85 + 0.15 * Math.sin(k * 1.7)
    const cc = [0.66 * ring, 0.46 * ring, 0.28 * ring]
    const tri = u > 0 ? [[u, 0, v0], [u, y0, v0], [u, y1, v1]] : [[u, 0, v0], [u, y1, v1], [u, y0, v0]]
    const tri2 = u > 0 ? [[u, 0, v0], [u, y1, v1], [u, 0, v1]] : [[u, 0, v0], [u, 0, v1], [u, y1, v1]]
    for (const t of [tri, tri2]) for (const p of t) { pos.push(...p); col.push(...cc) }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** A fallen giant's trunk beyond the ridge it is half-buried in where it crosses the line: a true cylinder (radius `r`)
 *  running out `len` m along +x from x 0, ending in its root plate (`root`) or its snapped top — so the berm reads as
 *  a tree from kilometres off (the art critic, round 2: the logs were clay ramps, no end ever seen). Non-solid: past the
 *  nave's solid giants. */
export function fallenEndGeometry(len: number, r: number, root: boolean, seed: number): THREE.BufferGeometry {
  const rnd = rngOf(seed)
  const parts: THREE.BufferGeometry[] = []
  const paint = (g: THREE.BufferGeometry, f: (x: number, y: number, z: number, ny: number) => [number, number, number]) => {
    const n = g.index ? g.toNonIndexed() : g
    n.computeVertexNormals()
    const P = n.attributes.position, N = n.attributes.normal, C: number[] = []
    for (let i = 0; i < P.count; i++) C.push(...f(P.getX(i), P.getY(i), P.getZ(i), N.getY(i)))
    n.setAttribute('color', new THREE.Float32BufferAttribute(C, 3))
    if (n.attributes.uv) n.deleteAttribute('uv')
    parts.push(n)
  }
  const bark = (x: number, _y: number, _z: number, ny: number): [number, number, number] => {
    const m = sm(0.45, 0.85, ny), g = 0.5 + 0.5 * Math.sin(x * 0.02)
    return [0.34 - 0.06 * g + (0.3 - 0.34) * m, 0.17 - 0.03 * g + (0.45 - 0.17) * m, 0.1 + (0.12 - 0.1) * m]
  }
  const trunk = new THREE.CylinderGeometry(r * (root ? 1.05 : 0.8), r, len, 16, 6, true)
  trunk.rotateZ(-Math.PI / 2).translate(len / 2, r * 0.75, 0)
  paint(trunk, bark)
  if (root) {
    // The root plate: a wall of earth and roots torn up with it, and roots splaying from its rim.
    const rp = r * 3.6
    const plate = new THREE.CylinderGeometry(rp, rp * 0.85, 10, 18, 1, false)
    plate.rotateZ(-Math.PI / 2).translate(len + 5, rp * 0.55, 0)
    paint(plate, (_x, y) => { const t = 0.85 + 0.15 * Math.sin(y * 0.3); return [0.25 * t, 0.17 * t, 0.1 * t] })
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2 + rnd() * 0.4, L = rp * (0.6 + rnd() * 0.5)
      const rt = new THREE.ConeGeometry(r * 0.28, L, 6)
      rt.rotateZ(-Math.PI / 2).rotateX(a).translate(len + 10 + L * 0.35, rp * 0.55 + Math.sin(a) * rp * 0.9, Math.cos(a) * rp * 0.9)
      paint(rt, () => [0.3, 0.2, 0.12])
    }
  } else {
    // The snapped top: pale splinters, jagged.
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * Math.PI * 2, L = r * (1.2 + rnd() * 2.2)
      const sp = new THREE.ConeGeometry(r * 0.32, L, 4)
      sp.rotateZ(-Math.PI / 2).translate(len + L / 2 - 2, r * 0.75 + Math.sin(a) * r * 0.55, Math.cos(a) * r * 0.55)
      paint(sp, () => [0.75, 0.6, 0.4])
    }
  }
  const g = mergeGeometries(parts)!
  g.computeBoundingSphere()
  return g
}

/** The hollow giant: a 3/4 shell of unit radius along x (−1…1), open below, its bark outside, its inside charred black
 *  and dark heartwood, smooth. */
export function hollowGeometry(): THREE.BufferGeometry {
  const SIDES = 40, LEN = 32
  const pos: number[] = [], col: number[] = []
  const [hz0, hz1] = GI.hollow, HL = hz1 - hz0
  const mixC = (a: number[], b: number[], t: number) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]
  const a0 = -0.25 * Math.PI, a1 = 1.25 * Math.PI
  const pt = (a: number, u: number, rr: number) => [u, Math.sin(a) * rr, Math.cos(a) * rr]
  for (let i = 0; i < LEN; i++)
    for (let k = 0; k < SIDES; k++) {
      const u0 = -1 + (2 * i) / LEN, u1 = -1 + (2 * (i + 1)) / LEN
      const b0 = a0 + ((a1 - a0) * k) / SIDES, b1 = a0 + ((a1 - a0) * (k + 1)) / SIDES
      const v = [pt(b0, u0, 1), pt(b0, u1, 1), pt(b1, u0, 1), pt(b1, u1, 1)]
      const g = 0.5 + 0.5 * Math.abs(Math.sin(k * 3.3 + i * 0.9))
      const c = [0.42 - 0.16 * g, 0.21 - 0.08 * g, 0.12 - 0.04 * g]
      for (const q of [0, 2, 1, 1, 2, 3]) { pos.push(...v[q]); col.push(...c) }
      // Inside: charred, ember-dark wood (a fire hollowed it), in streaks along it — but unburnt heartwood for its first
      // ~150 m from each mouth, an ember band where the burn begins, char by ~300 m: dark, then glowing, then black (charred
      // from the rim, the mouth read as a solid dome with a mouse-hole — the art critic, round 2).
      // (A burned-out log, not a machined pipe: the inner wall's radius uneven by ±6%; its char in broad, low-contrast
      //  patches — a step every segment, 0.07–0.17 across 40 faces, was a radial warp tunnel: the art critic, round 3.)
      const rIn = (b: number, u: number) => 0.88 * (1 + 0.06 * Math.sin(b * 3 + 2 * Math.sin(u * 4 + b)) * Math.sin(u * 4.3 + 1.1))
      const w = [pt(b0, u0, rIn(b0, u0)), pt(b0, u1, rIn(b0, u1)), pt(b1, u0, rIn(b1, u0)), pt(b1, u1, rIn(b1, u1))]
      const ch = 0.5 + 0.5 * Math.sin(k * 0.45 + 1.3 * Math.sin(i * 0.23))
      const char = [0.08 + 0.04 * ch, 0.055 + 0.025 * ch, 0.045 + 0.015 * ch]
      // (The ember band ragged, ±40 m by angle — a ring read as a portal.)
      const eo = 40 * Math.sin(k * 1.7 + Math.sin(k * 0.6) * 2)
      const cIn = (u: number) => {
        const dEnd = (1 - Math.abs(u)) * HL / 2
        const heart = [0.45 * (0.85 + 0.15 * ch), 0.28 * (0.85 + 0.15 * ch), 0.16]
        const ember = [0.55, 0.2, 0.06]
        return dEnd < 150 + eo ? mixC(heart, ember, sm(100 + eo, 150 + eo, dEnd)) : mixC(ember, char, sm(150 + eo, 300 + eo, dEnd))
      }
      const c0 = cIn(u0), c1 = cIn(u1)
      const cw = [c0, c1, c0, c1]
      for (const q of [0, 1, 2, 1, 3, 2]) { pos.push(...w[q]); col.push(...cw[q]) }
    }
  // The cut faces at each mouth: pale sapwood, banded in growth rings, so the opening is outlined in a bright ring.
  for (const u of [-1, 1]) for (let k = 0; k < SIDES; k++) {
    const b0 = a0 + ((a1 - a0) * k) / SIDES, b1 = a0 + ((a1 - a0) * (k + 1)) / SIDES
    for (let j = 0; j < 4; j++) {
      const r0 = 0.88 + (0.12 * j) / 4, r1 = 0.88 + (0.12 * (j + 1)) / 4
      const tone = 0.85 + 0.15 * Math.sin(((r0 + r1) / 2) * 90)
      const c = j === 3 ? [0.4, 0.22, 0.12] : [0.66 * tone, 0.46 * tone, 0.28 * tone]
      const v = [pt(b0, u, r0), pt(b0, u, r1), pt(b1, u, r0), pt(b1, u, r1)]
      for (const q of u > 0 ? [0, 1, 2, 1, 3, 2] : [0, 2, 1, 1, 2, 3]) { pos.push(...v[q]); col.push(...c) }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  // Smooth: each vertex's normal radial (out on the bark, in on the inner wall), the cut faces flat — faceted, every one of
  // the 40-gon's faces caught the glow its own way: more spokes.
  {
    const n = new Float32Array(pos.length)
    for (let t = 0; t < pos.length; t += 9) {
      const ax = pos[t], ay = pos[t + 1], az = pos[t + 2], bx = pos[t + 3], by = pos[t + 4], bz = pos[t + 5], cx = pos[t + 6], cy = pos[t + 7], cz = pos[t + 8]
      let fx = (by - ay) * (cz - az) - (bz - az) * (cy - ay), fy = (bz - az) * (cx - ax) - (bx - ax) * (cz - az), fz = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
      const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl
      for (let v = 0; v < 3; v++) {
        const o = t + v * 3, y = pos[o + 1], z = pos[o + 2], rl = Math.hypot(y, z) || 1
        if (Math.abs(fx) > 0.9) { n[o] = fx; n[o + 1] = fy; n[o + 2] = fz; continue }
        const sgn = fy * y + fz * z >= 0 ? 1 : -1
        n[o] = 0; n[o + 1] = (y / rl) * sgn; n[o + 2] = (z / rl) * sgn
      }
    }
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3))
  }
  g.computeBoundingSphere()
  return g
}

export interface Giant { x: number; z: number; r: number; h: number; crown: number; solid: boolean }
/** The grove: a colonnade lining the nave both sides (its first rank from `nave` m, giants every 110–170 m; a second
 *  rank behind), then the grove thinning out to 2.4 km; the oldest biggest in the deep grove. Within 650 m of the line
 *  they are solid (the rivals' lanes are kept inside the nave: course.ts `lanes`). Deterministic from the seed. (Set
 *  back 430 m, the nave was an open field with a far treeline at Mach 8 — no grove at all.) */
export function layoutGrove(seed: number, nave: number): Giant[] {
  const r = rngOf(seed), out: Giant[] = []
  const add = (zz: number, ll: number, scale: number) => {
    if (zz < GI.span[0] || zz > GI.span[1]) return
    // (The hollow giant lies along the line there: none in its way.)
    if (zz > GI.hollow[0] - 300 && zz < GI.hollow[1] + 300 && Math.abs(ll) < GI.hollow[2] * 3) return
    // (Nor on a fallen giant.)
    for (const [lz, , half, lr] of GI.logs) if (Math.abs(zz - lz) < lr * 2.2 && Math.abs(ll) < half * 1.1) return
    const deep = sm(38000, 44000, zz) * (1 - sm(58000, 61000, zz))
    const rad = (14 + r() * 12) * (1 + 0.45 * deep) * scale
    // (15–19 times as tall as wide: at 4–6× they were stubby conifers.)
    const h = rad * (15 + r() * 4)
    // 70% slender redwoods (26–32 times as tall as wide), the rest the stout giants: a row of identical pillars was the
    // colonnade's look (the art critic, round 3). By a hash of the place, so the layout's random stream is unchanged.
    const hs = Math.abs(Math.sin(zz * 0.0131 + ll * 0.0173) * 43758.5) % 1
    const rr = hs < 0.7 ? h / (26 + ((hs * 13.7) % 1) * 6) : rad
    out.push({ x: giLineX(zz) + ll, z: zz, r: rr, h, crown: 0, solid: Math.abs(ll) < 650 })
  }
  for (const side of [-1, 1]) {
    for (let z = GI.span[0]; z < GI.span[1]; z += 110 + r() * 60) add(z, side * (nave + 30 + r() * 70), 1)
    for (let z = GI.span[0] + 60; z < GI.span[1]; z += 150 + r() * 90) add(z, side * (nave + 180 + r() * 120), 1.1)
  }
  const CELL = 230
  for (let z = GI.span[0]; z < GI.span[1]; z += CELL)
    for (const side of [-1, 1])
      for (let lat = nave + 360; lat < 1800; lat += CELL) {
        if (r() > 0.55 - 0.25 * sm(1200, 1800, lat)) continue
        add(z + (r() - 0.5) * CELL * 0.8, side * (lat + r() * CELL * 0.8), 1)
      }
  // The titans: the oldest, 0.9–1.4 km tall, well off the line — at the grove's mouth, through the deep grove, round the
  // clearing — the scale's peak (the deep grove read as the nave; the logs outsized every standing tree — the art critic).
  for (const [z, lat] of [[9800, -900], [10600, 1100], [24000, -1300], [39000, 950], [44500, -1050], [49000, 1250], [57500, -900], [62500, 1000], [66000, -1150]]) {
    const rad = 60 + r() * 30
    out.push({ x: giLineX(z) + lat, z, r: rad, h: rad * (14 + r() * 2), crown: 0, solid: false })
  }
  return out
}

/** Boughs: from each giant of the colonnade's first rank, a long mass of foliage reaching in over the nave at two thirds
 *  of its height — the vault (with gaps where the shafts fall). Unit length along +x from the trunk, flattened. */
export function boughGeometry(seed: number): THREE.BufferGeometry {
  const r = rngOf(seed + 31), pos: number[] = [], col: number[] = []
  for (let i = 0; i < 7; i++) {
    const t = i / 6, w = 0.16 * (1 - 0.55 * t) + 0.04
    const b = new THREE.IcosahedronGeometry(1, 0).toNonIndexed()
    const P = b.attributes.position as THREE.BufferAttribute
    for (let v = 0; v < P.count; v++) {
      pos.push(t + P.getX(v) * w * 1.3, (P.getY(v) * 0.4 - t * 0.15) * w + (r() - 0.5) * 0.01, P.getZ(v) * w * 2.2 + (r() - 0.5) * 0.04)
      const top = sm(-0.4, 0.6, P.getY(v))
      col.push(0.04 + 0.06 * top, 0.1 + 0.08 * top, 0.07 + 0.04 * top)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/** The hollow giant's shell as obstacles (World.near): a solid ring round the line from its inner radius to its outer
 *  (1/0.88 of it). Inside it, its inner face each side; beside it, outside, its outer face — a circle just beyond the
 *  face either way, so a craft glances along it. (One wall circle covering everything past the inner face pulled in
 *  and wrecked whoever flew beside the log.) */
export function hollowNear(x: number, z: number, y: number, range: number, out: Obstacle[], n: number, on = true, org: readonly [number, number] = [0, 0]): number {
  const [z0, z1, R] = GI.hollow, Ro = R / 0.88, big = 400
  // (org: the grove's frame in the world — its page 0, 0; VERDANT's open world GI_AT, through the wrap.)
  const zl = z - org[1]
  // (Not with the grove gone — nor over its top.)
  if (!on || zl < z0 - 2 || zl > z1 + 2 || y > groundH(x, z) + Ro) return n
  const lx = giLineX(zl) + org[0], d = x - lx, ad = Math.abs(d), side = d >= 0 ? 1 : -1
  const put = (cx: number) => {
    let o = out[n]
    if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
    o.x = cx; o.z = z; o.cr = big; o.big = false; o.wall = true; o.soft = true; o.fixedI = -1
    n++
  }
  // Inside: both inner faces within reach.
  if (ad < (R + Ro) / 2) { for (const sd of [-1, 1]) if (Math.abs(sd * R - d) < range + 10) put(lx + sd * (R + big)) }
  // Outside, beside it: the outer face on this side.
  else if (ad - Ro < range + 10) put(lx + side * (Ro - big))
  return n
}

/** Shafts of sun slanting down through gaps in the roof: soft beams from ~260 m up along the sun's direction to the
 *  floor, each a quad turned to you about its own axis, additive, faint in the haze — and the patches where they land
 *  (`spots`, for the ground's light: main.ts feeds the nearest to terrain uniforms). */
export class Shafts {
  readonly mesh: THREE.InstancedMesh
  readonly spots: [number, number, number][] = []
  private readonly mat: THREE.ShaderMaterial
  /** `extra`: beams placed on purpose (x, z) — one on each fallen giant's crossing. */
  constructor(scene: THREE.Scene, seed: number, extra: [number, number][] = []) {
    const r = rngOf(seed + 101)
    // (An open cone, wider at the floor, not a plane turned to face you: near its axis the turn swung it from a rod to a
    //  slab within metres, and overhead it read as a solid tan plank — the art critic, round 2.)
    const g = new THREE.CylinderGeometry(0.75, 1.0, 1, 10, 8, true)
    g.translate(0, 0.5, 0)
    const list: THREE.Matrix4[] = []
    const sun = new THREE.Vector3(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2]).normalize()
    // (Every ~1 km, half of them on the line, 60–140 m wide: faint and mostly in the colonnade, they were not seen —
    //  the art critic.)
    for (let z = GI.span[0] + 1500; z < GI.span[1] - 1000; z += 700 + r() * 600) {
      const lat = r() < 0.5 ? (r() - 0.5) * 300 : (r() - 0.5) * 900
      const x = giLineX(z) + lat, gy = groundH(x, z)
      const w = 60 + r() * 80, top = 260 + r() * 100
      // The beam: from where it lands up along the sun to the roof.
      const len = top / sun.y
      const m = new THREE.Matrix4()
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sun)
      m.compose(new THREE.Vector3(x, gy, z), q, new THREE.Vector3(w * 0.5, len, w * 0.5))
      list.push(m)
      this.spots.push([x, z, w * 0.9])
    }
    for (const [x, z] of extra) {
      const gy = groundH(x, z), w = 120, len = 330 / sun.y
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x, gy, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sun), new THREE.Vector3(w * 0.5, len, w * 0.5))
      list.push(m)
      this.spots.push([x, z, w * 0.9])
    }
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      uniforms: { uTime: { value: 0 }, ...MOUND_U, ...WORLD_FADE },
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vAx;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz;
          vN = normalize(mat3(modelMatrix * instanceMatrix) * vec3(position.x, 0.0, position.z));
          // The camera's distance from its axis, in its widths: faded as you pass through it.
          vec3 o = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
          vec3 ax = mat3(modelMatrix * instanceMatrix) * vec3(0.0, 1.0, 0.0);
          float len = length(ax); ax /= len;
          float wid = length(mat3(modelMatrix * instanceMatrix) * vec3(1.0, 0.0, 0.0));
          vec3 c = cameraPosition - o; float t = clamp(dot(c, ax), 0.0, len);
          vAx = length(c - ax * t) / max(1.0, wid);
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        ${SKY_GLSL}
        uniform float uTime;
        varying vec2 vUv; varying vec3 vW; varying vec3 vN; varying float vAx;
        void main() {
          vec3 V = normalize(cameraPosition - vW);
          // A soft core from any side (its faces seen face-on, its rim gone to nothing).
          // (Rim at pow 1.5, a beam passed within a few widths read as a solid tan plank with a hard edge across half the
          //  sky — the trailer's cold viewer: "the worst frame". pow 3 keeps the core and loses the edge; the near fade
          //  now runs out to 7 widths: within that a beam fills the sky as a slab, beyond it reads as a shaft.)
          float a = pow(abs(dot(normalize(vN), V)), 3.0) * smoothstep(0.0, 0.08, vUv.y) * (1.0 - smoothstep(0.55, 1.0, vUv.y));
          a *= 0.8 + 0.2 * sin(vUv.y * 9.0 + uTime * 0.4 + vW.x * 0.01);
          float far = length(vW - cameraPosition);
          a *= smoothstep(2.0, 7.0, vAx) * smoothstep(60.0, 320.0, far) * exp(-far * 0.00018);
          gl_FragColor = vec4(SUN_COL * vec3(1.0, 0.92, 0.72) * a * 0.2, 1.0);
        }`,
    })
    this.mesh = new THREE.InstancedMesh(g, this.mat, Math.max(1, list.length))
    list.forEach((m, i) => this.mesh.setMatrixAt(i, m))
    this.mesh.count = list.length
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    scene.add(this.mesh)
  }
  update(time: number): void { this.mat.uniforms.uTime.value = time }
}
