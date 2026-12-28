// Near-field scatter: small things on the ground all around you — pebbles, grass, dry bushes, snow
// mounds, ferns, ash and glowing vents, flags — so the ground rushes past at Mach speed. Every one is
// harmless by design: too low to hit, soft (you fly through it), or a flag. None of them collides.
//
// A grid of cells follows the camera; each cell hashes its world coordinates to decide whether it holds
// a prop, where, how big and which way it faces, and the ground height comes from the GLSL terrain
// (TERRAIN_GLSL). So it is the same prop at the same spot whenever you pass, it costs no CPU per frame,
// and it is one draw call per kind. Props grow in at the edge of the grid (no popping) and stay out of
// rivers and lava.
import * as THREE from 'three'
import { refined, swapLater, PHOTO_CLEAR } from './lod'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { patchStandard } from './shaders'
import { ENV_ON, scatterGeometry } from './envmodels'
import { BIOME, CF, CFOREST, CRATER_U, DAYK, GI, GIANTS, MOUND_U, MOUNTAIN_PAGE, SU, SULPH, TERRAIN_GLSL } from './terrain'

/** A prop's shape; `low`, a lighter one for LOW (setLow); `env`, its Sculta-built successor (src/envmodels.ts — null when
 *  its set did not load), and `envLow` that one's LOW shape. */
type Build = (() => THREE.BufferGeometry) & { low?: () => THREE.BufferGeometry; env?: () => THREE.BufferGeometry | null; envLow?: () => THREE.BufferGeometry | null }
/** A procedural shape with a Sculta successor (`name` in the world's env set; `o`: its colouring — envmodels.scatterGeometry). */
const sculpted = (b: Build, name: string, o?: Parameters<typeof scatterGeometry>[1], low?: string): Build => Object.assign(b, { env: () => scatterGeometry(name, o), envLow: low ? () => scatterGeometry(low, o) : undefined })
interface Kind { name: string; build: Build; cell: number; grid: number; density: number; scale: [number, number]; glow?: boolean; tilt?: number; seed: number; where?: 'land' | 'river'; near?: number; far?: boolean; debris?: boolean }

/** The scatter's clock (s), for the few kinds that move (the flags' pennants): Scatter.update sets it. */
const SCATTER_T = { value: 0 }
const col = (g: THREE.BufferGeometry, c: [number, number, number], vary = 0): THREE.BufferGeometry => {
  const n = g.attributes.position.count, a = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) { const k = 1 - vary * ((i * 7919) % 13) / 13; a[i * 3] = c[0] * k; a[i * 3 + 1] = c[1] * k; a[i * 3 + 2] = c[2] * k }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}
const clean = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
  const q = g.index ? g.toNonIndexed() : g
  for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'color') q.deleteAttribute(k)
  q.computeVertexNormals()
  return q
}
const merge = (gs: THREE.BufferGeometry[]): THREE.BufferGeometry => mergeGeometries(gs.map(clean))

// ── prop shapes (local units ≈ metres; y up, base at 0) ──
const pebble = (c: [number, number, number]): Build => () => col(new THREE.IcosahedronGeometry(1, 0).scale(0.32, 0.16, 0.26).translate(0, 0.06, 0), c, 0.3)
const lowRock = (c: [number, number, number]): Build => () => col(new THREE.DodecahedronGeometry(1, 0).scale(0.9, 0.38, 0.7).translate(0, 0.12, 0), c, 0.35)
const tuft = (c: [number, number, number], h: number, blades = 5, w = 0.07): Build => () => {
  const gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * Math.PI * 2, lean = 0.35 + 0.25 * ((i * 37) % 5) / 5
    gs.push(col(new THREE.ConeGeometry(w, h * (0.7 + 0.3 * ((i * 13) % 7) / 7), 3).translate(0, h / 2, 0).rotateZ(lean).rotateY(a), c, 0.25))
  }
  return merge(gs)
}
const fern = (c: [number, number, number]): Build => () => {
  const gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    gs.push(col(new THREE.PlaneGeometry(0.34, 1.4, 1, 3).translate(0, 0.7, 0).rotateX(-0.9).rotateY(a), c, 0.3))
  }
  const g = merge(gs)
  // Droop the frond tips.
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const r = Math.hypot(p.getX(i), p.getZ(i)); p.setY(i, p.getY(i) - r * r * 0.35) }
  g.computeVertexNormals()
  return g
}
const bushOf = (c: [number, number, number], r: number, h: number, oct: boolean) => () => {
  // A loose clump of lumpy blobs (reads soft: something you fly straight through).
  const gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) {
    const a = i * 2.1, d = r * (0.3 + 0.25 * (i % 3) / 2), rr = r * (0.38 + 0.12 * (i % 3))
    gs.push(col((oct ? new THREE.OctahedronGeometry(rr * 1.1, 0) : new THREE.IcosahedronGeometry(rr, 0)).translate(Math.cos(a) * d, h * (0.3 + 0.12 * (i % 4)), Math.sin(a) * d), c, 0.35))
  }
  return merge(gs)
}
// (LOW: its blobs octahedra — 168 vertices, not 420: MONSOON's bushes were 164k vertices a frame on LOW.)
const bush = (c: [number, number, number], r: number, h: number): Build => Object.assign(bushOf(c, r, h, false), { low: bushOf(c, r, h, true) })
const dryBush = (): Build => () => {
  // Desert scrub: a tangle of thin grey-brown twigs.
  const gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, e = 0.4 + 0.5 * ((i * 17) % 9) / 9
    // (Sage-grey, not bleached: pale, they read as white hands against RED MESA's sand — the world critic.)
    gs.push(col(new THREE.CylinderGeometry(0.02, 0.04, 0.65, 3).translate(0, 0.32, 0).rotateZ(e).rotateY(a), [0.44, 0.4, 0.28], 0.3))
  }
  gs.push(col(new THREE.IcosahedronGeometry(0.3, 0).scale(1, 0.55, 1).translate(0, 0.2, 0), [0.4, 0.37, 0.25], 0.2))
  return merge(gs)
}
// (A dome with a soft lumpy top and some height: at h 0.56 of r the drifts read as flat paper plates.)
const mound = (c: [number, number, number], r: number, h: number): Build => () => {
  const g = new THREE.SphereGeometry(1, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 1 + 0.12 * Math.sin(x * 4.1 + z * 2.7); p.setXYZ(i, x * r * k, y * h * 1.5 * k, z * r * 0.75 * k) }
  g.computeVertexNormals()
  return col(g, c, 0.08)
}
const iceChip = (): Build => () => col(new THREE.OctahedronGeometry(1, 0).scale(0.3, 0.24, 0.26).translate(0, 0.1, 0), [0.5, 0.68, 0.86], 0.4)
const snowman = (): Build => () => merge([
  col(new THREE.SphereGeometry(0.55, 10, 7).translate(0, 0.45, 0), [0.95, 0.96, 1.0]),
  col(new THREE.SphereGeometry(0.4, 10, 7).translate(0, 1.15, 0), [0.95, 0.96, 1.0]),
  col(new THREE.SphereGeometry(0.28, 10, 7).translate(0, 1.65, 0), [0.95, 0.96, 1.0]),
  col(new THREE.ConeGeometry(0.06, 0.3, 6).rotateX(Math.PI / 2).translate(0, 1.66, 0.38), [1.0, 0.45, 0.1]),
  col(new THREE.CylinderGeometry(0.2, 0.22, 0.28, 10).translate(0, 1.98, 0), [0.12, 0.12, 0.14]),
])
const flag = (c: [number, number, number]): Build => () => {
  // A thin pole and a pennant: plainly something you fly through, not a wall.
  // (Cloth, not a plate: a strip of six panels tapering from the pole to its point, drooping a little, rippling in a wave —
  //  one flat triangle read as 'a flat yellow diamond sign on a stick', round 7's art critic.)
  const N = 6, L = 1.7, v: number[] = []
  const at = (u: number, side: number): [number, number, number] => {
    const half = 0.5 * (1 - u) + 0.04, y = 3.92 - 0.22 * u * u + side * half
    return [u * L, y, 0.14 * Math.sin(u * 5.2 + 0.4) * u]
  }
  for (let i = 0; i < N; i++) {
    const u0 = i / N, u1 = (i + 1) / N, a0 = at(u0, 1), b0 = at(u0, -1), a1 = at(u1, 1), b1 = at(u1, -1)
    v.push(...a0, ...b0, ...a1, ...a1, ...b0, ...b1)
  }
  const pen = new THREE.BufferGeometry()
  pen.setAttribute('position', new THREE.Float32BufferAttribute(v, 3))
  const back = pen.clone(), bp = back.attributes.position
  // (The back: each triangle's winding turned, so it faces the other way.)
  for (let i = 0; i < bp.count; i += 3) { const x1 = bp.getX(i + 1), y1 = bp.getY(i + 1), z1 = bp.getZ(i + 1); bp.setXYZ(i + 1, bp.getX(i + 2), bp.getY(i + 2), bp.getZ(i + 2)); bp.setXYZ(i + 2, x1, y1, z1) }
  const knob = col(new THREE.SphereGeometry(0.08, 6, 4).translate(0, 4.62, 0), [0.85, 0.85, 0.82])
  return merge([col(new THREE.CylinderGeometry(0.04, 0.05, 4.6, 5).translate(0, 2.3, 0), [0.85, 0.85, 0.82]), knob, col(pen, c), col(back, c)])
}
const vent = (): Build => () => merge([
  // A low crusted ring round a glowing mouth (the glow is a separate, emissive kind).
  col(new THREE.TorusGeometry(0.9, 0.32, 5, 12).rotateX(Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.08, 0), [0.12, 0.1, 0.1], 0.3),
])
/** A vent's glow: a ragged pool, not a disc — a cooler, wider red-orange round a smaller white-hot core, both edges warped.
 *  (One even 12-sided disc read as 'glowing yellow ellipses with black rims laid flat', round 15's art critic.) */
const ventGlow = (): Build => () => {
  const blob = (r: number, n: number, c: [number, number, number], ph: number, y: number) => {
    const g = new THREE.CircleGeometry(r, n), P = g.attributes.position
    for (let i = 1; i < P.count; i++) {
      const a = Math.atan2(P.getY(i), P.getX(i)), k = 1 + 0.24 * Math.sin(a * 3 + ph) + 0.12 * Math.sin(a * 5 + ph * 2.3) + 0.06 * Math.sin(a * 9 + ph * 0.7)
      P.setXY(i, P.getX(i) * k, P.getY(i) * k)
    }
    return col(g.rotateX(-Math.PI / 2).translate(0, y, 0), c)
  }
  return merge([blob(0.78, 18, [1.5, 0.32, 0.07], 1.3, 0.12), blob(0.4, 14, [3.4, 1.35, 0.32], 4.1, 0.125)])
}
/** An ember / spatter: an irregular splash, not a coin — a hot yellow core, two cooler red lobes off to the sides, a dark
 *  crust rim under it. (One flattened shape in one bright orange read as 'flat gold discs, like coins' — round 13.) */
const ember = (): Build => () => merge([
  col(new THREE.DodecahedronGeometry(1, 0).scale(0.38, 0.05, 0.3).translate(0.02, 0.02, 0), [0.22, 0.05, 0.02]),
  col(new THREE.DodecahedronGeometry(1, 0).scale(0.21, 0.13, 0.17).translate(0, 0.06, 0), [2.8, 0.85, 0.17]),
  col(new THREE.DodecahedronGeometry(1, 0).scale(0.17, 0.09, 0.12).rotateY(0.7).translate(0.2, 0.045, 0.07), [1.5, 0.32, 0.06]),
  col(new THREE.DodecahedronGeometry(1, 0).scale(0.14, 0.07, 0.11).rotateY(-0.4).translate(-0.16, 0.04, -0.1), [1.0, 0.2, 0.05]),
])

const tumbleweed = (): Build => () => {
  const gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 9; i++) gs.push(col(new THREE.TorusGeometry(0.55, 0.03, 3, 8).rotateX(i * 1.1).rotateY(i * 2.0).translate(0, 0.6, 0), [0.6, 0.5, 0.32], 0.3))
  // A dense tangled core (it read as a see-through wire cage): a faceted ball just inside the rings.
  gs.push(col(new THREE.IcosahedronGeometry(0.42, 0).translate(0, 0.6, 0), [0.5, 0.41, 0.26], 0.35))
  return merge(gs)
}
const charred = (): Build => () => {
  const gs: THREE.BufferGeometry[] = []
  for (let i = 0; i < 7; i++) gs.push(col(new THREE.CylinderGeometry(0.03, 0.07, 1.8, 4).translate(0, 0.9, 0).rotateZ(0.25 + 0.2 * (i % 3)).rotateY(i * 0.9), [0.13, 0.1, 0.09], 0.2))
  return merge(gs)
}
const tallGrass = (c: [number, number, number]): Build => tuft(c, 1.6, 9, 0.09)
const reeds = (c: [number, number, number]): Build => tuft(c, 3.2, 11, 0.06)
// (Shorter than they were — 6 m spikes and 7 m pillars beside the track looked dangerous and walled off
// the view; the tall ones are their own far-only kinds.)
// An ice shard: a main blade and two shorter ones leaning out from its foot, faceted and uneven, deep blue at the foot
// going pale to the tips. (One plain five-sided cone, one flat colour: 'white cone shards — placeholders', round 8's
// blind critic.)
const spike = (): Build => () => {
  const blade = (r: number, h: number, lean: number, yaw: number, ox: number, oz: number, ph: number): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(0, r, h, 5, 2).translate(0, h / 2, 0)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x)
      const k = 1 + 0.28 * Math.sin(a * 2 + ph) + 0.12 * Math.sin(a * 3 - ph * 1.7)
      p.setXYZ(i, x * k + lean * y, y, z * k * 0.72)
    }
    g.rotateY(yaw).translate(ox, 0, oz)
    const c = new Float32Array(p.count * 3)
    for (let i = 0; i < p.count; i++) {
      const t = Math.min(1, Math.max(0, p.getY(i) / h)), f = 0.92 + 0.08 * ((i * 7919) % 13) / 13
      c[i * 3] = (0.34 + 0.52 * t) * f; c[i * 3 + 1] = (0.58 + 0.36 * t) * f; c[i * 3 + 2] = (0.9 + 0.1 * t) * f
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3))
    return g
  }
  // (The side blades out to one side, and a broken slab at the foot it stands in: splayed evenly round it the blades read
  //  as a crown — 'geode crystals' — and with nothing at its foot it floated, the blind critic.)
  const foot = col(new THREE.DodecahedronGeometry(1, 0).scale(1.0, 0.22, 0.75).translate(0.1, 0.05, 0.12), [0.5, 0.68, 0.92], 0.25)
  return merge([blade(0.75, 3.5, 0.1, 0, 0, 0, 0.4), blade(0.46, 2.2, -0.42, 1.1, 0.42, 0.3, 1.9), blade(0.34, 1.5, -0.5, 1.9, 0.2, 0.5, 3.1), foot])
}
// A mountain's: blocks of ice fallen from the seracs, granite boulders down from the walls.
const iceBlock = (): Build => () => col(new THREE.DodecahedronGeometry(1, 0).scale(0.9, 0.7, 0.75).translate(0, 0.4, 0), [0.62, 0.78, 0.94], 0.35)
const boulder = (): Build => () => col(new THREE.IcosahedronGeometry(1, 0).scale(0.8, 0.55, 0.7).translate(0, 0.3, 0), [0.2, 0.21, 0.24], 0.35)
// CINDER's: a jagged spire of dark lava rock, broken and faceted, a chunk fallen at its foot — in the boulders' warm
// dark brown. (One tapered prism: 'bare tapered boxes', round 8's art critic; neat grey basalt columns read as 'stacked
// crates, a city skyline' and lost a blind A/B 0/4.)
const spire = (): Build => () => {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), k = 1 + 0.3 * Math.sin(x * 5.3 + z * 2.9 + p.getY(i) * 3.1) * Math.cos(z * 4.7 - p.getY(i) * 2.3)
    // (Cut flat at the foot into a broad base and broken off at the top: from the sphere's poles it pinched at the ground
    //  — 'unstable' — and came to a point that read as one more of the plain's black spikes, the blind critic.)
    const y = Math.min(0.62 + 0.18 * Math.sin(x * 9.1 + z * 6.7), Math.max(-0.5, p.getY(i))), t = (y + 0.5) / 1.3
    p.setXYZ(i, x * k * (1.15 - 0.55 * t) + 0.25 * t, (y + 0.5) * 3.4, z * k * (0.95 - 0.45 * t))
  }
  const chunk = new THREE.DodecahedronGeometry(0.7, 0).scale(1, 0.55, 0.8).translate(0.95, 0.25, 0.4)
  return merge([col(g, [0.2, 0.15, 0.13], 0.35), col(chunk, [0.17, 0.13, 0.11], 0.3)])
}
// RED MESA's: a little hoodoo — stacked uneven drums of banded sandstone, narrowing to a neck under a wider cap rock, as the
// big towers are. (A plain six-sided prism, one tan: 'identical tombstones', 'untextured prisms' — rounds 6 and 7.)
const hoodoo = (v = 0): Build => () => {
  const drum = (r0: number, r1: number, h: number, y: number, ox: number, oz: number, ph: number, c: [number, number, number]): THREE.BufferGeometry => {
    const g = new THREE.CylinderGeometry(r1, r0, h, 7, 1).translate(ox, y + h / 2, oz)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) - ox, z = p.getZ(i) - oz, a = Math.atan2(z, x), k = 1 + 0.16 * Math.sin(a * 3 + ph) + 0.08 * Math.sin(a * 5 - ph); p.setX(i, ox + x * k); p.setZ(i, oz + z * k) }
    return col(g, c, 0.2)
  }
  // (The towers' own reds and maroon with a paler band — in cream and beige they came out pale against the sand; the
  //  stack stepping off its axis, and the cap seated on a neck that flares into it — a disc set on top read as a lid: the
  //  blind critic.)
  const A: [number, number, number] = [0.6, 0.25, 0.13], B: [number, number, number] = [0.4, 0.15, 0.09], P: [number, number, number] = [0.78, 0.46, 0.27]
  // (Three of them — the stack, a tall thin spire with a big overhanging cap, a squat broad stump with its cap tipped: one
  //  shape everywhere read as 'one striped pillar stamped across the plain' — round 13's art critic, CIRCUIT.)
  if (v === 1) {
    // (Seated on the top drum (ends at 5.7 m): at 6.4 its underside cleared it — 'caps hover with sky under them'.)
    const capT = col(new THREE.DodecahedronGeometry(1, 0).scale(1.15, 0.5, 0.95).translate(-0.25, 5.95, 0.2), [0.34, 0.13, 0.08], 0.25)
    return merge([drum(0.95, 0.78, 1.1, 0, 0, 0, 0.8, A), drum(0.78, 0.7, 0.35, 1.1, -0.04, 0.02, 1.9, P), drum(0.7, 0.55, 1.4, 1.45, -0.08, 0.05, 2.6, B),
      drum(0.55, 0.5, 0.3, 2.85, -0.12, 0.08, 3.4, P), drum(0.5, 0.42, 1.3, 3.15, -0.17, 0.12, 4.3, A), drum(0.42, 0.36, 0.5, 4.45, -0.21, 0.15, 5.2, B),
      drum(0.36, 0.62, 0.75, 4.95, -0.24, 0.18, 5.9, A), capT])
  }
  if (v === 2) {
    const capS = col(new THREE.DodecahedronGeometry(1, 0).scale(1.3, 0.42, 1.05).rotateZ(0.22).translate(0.15, 2.7, -0.1), [0.34, 0.13, 0.08], 0.25)
    return merge([drum(1.7, 1.45, 1.05, 0, 0, 0, 0.5, A), drum(1.45, 1.3, 0.4, 1.05, 0.05, -0.03, 1.6, P), drum(1.3, 1.0, 0.9, 1.45, 0.1, -0.06, 2.4, B),
      drum(1.0, 1.15, 0.5, 2.35, 0.14, -0.08, 3.3, A), capS])
  }
  const cap = col(new THREE.DodecahedronGeometry(1, 0).scale(0.92, 0.46, 0.8).translate(0.3, 4.3, 0.12), [0.34, 0.13, 0.08], 0.25)
  return merge([drum(1.3, 1.02, 1.25, 0, 0, 0, 0.3, A), drum(1.02, 0.86, 0.45, 1.25, 0.07, 0.03, 1.4, P), drum(0.86, 0.66, 1.25, 1.7, 0.15, 0.06, 2.2, B),
    drum(0.66, 0.56, 0.4, 2.95, 0.22, 0.08, 3.0, P), drum(0.56, 0.7, 0.75, 3.35, 0.28, 0.11, 4.1, A), cap])
}
// A cinder heap: a lumpy, slumped mound of clinker (a plain cone read as an untextured pyramid).
const cinderHeap = (): Build => () => {
  const g = new THREE.IcosahedronGeometry(1, 1)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i)
    const k = 1 + 0.22 * Math.sin(x * 7.1 + z * 3.3) * Math.cos(z * 5.7 - x * 2.1)
    p.setXYZ(i, x * k * 0.95, Math.max(0, y) * 0.42 * k, z * k * 0.8)
  }
  // (Dark warm clinker: flat grey stood out of CINDER's palette.)
  return col(g.translate(0, -0.02, 0), [0.2, 0.14, 0.12], 0.45)
}
// Clods: soil torn up by the racing (what lies on a worn floor: debris, not growth). Mostly soil-coloured:
// bright green tops read as plants on the floor.
const clod = (c: [number, number, number], top: [number, number, number]): Build => () => {
  const g = new THREE.DodecahedronGeometry(1, 0).scale(0.5, 0.26, 0.42).translate(0, 0.08, 0)
  const n = g.attributes.position.count, a = new Float32Array(n * 3)
  // (The upturned grass side: the top faces green, the rest soil.)
  for (let i = 0; i < n; i++) { const t = g.attributes.position.getY(i) > 0.16 ? top : c, k = 1 - 0.3 * ((i * 7919) % 13) / 13; a[i * 3] = t[0] * k; a[i * 3 + 1] = t[1] * k; a[i * 3 + 2] = t[2] * k }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3))
  return g
}
// CINDER's verge: yellow sulphur crust, glowing cracks, glossy black glass.
const sulphur = (): Build => () => {
  // A low lumpy crust, ochre (a flat lime disc read as paper on the ground).
  const g = new THREE.SphereGeometry(1, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); const k = 0.75 + 0.3 * Math.sin(Math.atan2(z, x) * 3 + 1); p.setXYZ(i, x * 0.9 * k, y * 0.14, z * 0.65 * k) }
  g.computeVertexNormals()
  return col(g, [0.74, 0.6, 0.2], 0.35)
}
const crack = (skirt = true): Build => () => {
  // A molten seam lying on the ground: hot at its heart, dull red at its lips, tapering to nothing at both ends and at
  // its fork's tip. (An even-width strip of one colour read as yellow road paint — the art critic; irregular bends and
  // a fork: three even zig-zags read as a letter Z close up.)
  const pos: number[] = [], cl: number[] = []
  const HOT = [3.2, 1.0, 0.2], LIP = [0.5, 0.07, 0.01], EDGE = [0.03, 0.018, 0.012]
  const tri = (a: number[], b: number[], c: number[], ca: number[], cb: number[], cc: number[]) => {
    // (Facing up: a basic material draws front faces only.)
    const up = (b[0] - a[0]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[0] - a[0]) < 0
    const [q, r, cq, cr] = up ? [b, c, cb, cc] : [c, b, cc, cb]
    pos.push(...a, ...q, ...r); cl.push(...ca, ...cq, ...cr)
  }
  const seam = (pts: [number, number][], wMax: number, t0 = 0) => {
    const L = [0]
    for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
    const T = L[L.length - 1]
    const at = (i: number) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)]
      const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1
      const t = t0 + (1 - t0) * (L[i] / T), w = wMax * Math.pow(Math.sin(Math.PI * t), 0.6) + 0.003
      const [x, z] = pts[i]
      return { l: [x - (dz / l) * w, 0.03, z + (dx / l) * w], c: [x, 0.03, z], r: [x + (dz / l) * w, 0.03, z - (dx / l) * w] }
    }
    for (let i = 0; i + 1 < pts.length; i++) {
      const a = at(i), b = at(i + 1)
      tri(a.l, a.c, b.l, LIP, HOT, LIP); tri(b.l, a.c, b.c, LIP, HOT, HOT)
      tri(a.c, a.r, b.c, HOT, LIP, HOT); tri(b.c, a.r, b.r, HOT, LIP, LIP)
      // Its glow on the rock beside it: a skirt out to four times its width, from the lips' red down to the dark crust's own
      // colour, a hair under the seam. ('Stickers pasted flat, no glow spilling onto the rock' — round 19's critic.)
      // (Not on LOW: ~1.8M triangles a LOW frame across the passes with the spires and obsidian — its own shape there.)
      if (!skirt) continue
      const out = (p: number[], c: number[]) => [c[0] + (p[0] - c[0]) * 4, 0.025, c[2] + (p[2] - c[2]) * 4]
      const al = out(a.l, a.c), bl = out(b.l, b.c), ar = out(a.r, a.c), br = out(b.r, b.c)
      const lo = (p: number[]) => [p[0], 0.026, p[2]]
      tri(al, lo(a.l), bl, EDGE, LIP, EDGE); tri(bl, lo(a.l), lo(b.l), EDGE, LIP, LIP)
      tri(lo(a.r), ar, lo(b.r), LIP, EDGE, LIP); tri(lo(b.r), ar, br, LIP, EDGE, EDGE)
    }
  }
  seam([[-1.3, 0], [-1.07, 0.07], [-0.85, 0.12], [-0.58, -0.05], [-0.3, -0.19], [0.02, -0.15], [0.35, -0.14], [0.58, -0.02], [0.8, 0.08], [1.08, 0.05], [1.35, 0.0]], 0.075)
  // The fork, leaving the seam at its widest (so it starts half way along its own taper).
  seam([[-0.3, -0.19], [-0.12, 0.05], [0.0, 0.25], [0.15, 0.48]], 0.05, 0.5)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3))
  return merge([g])
}
// Obsidian: a little cluster of broken glassy shards — a leaning blade, a smaller one off it, a chip fallen at their foot.
// (One four-sided cone, scattered thick, read as 'identical black cones dotted about like traffic cones' — round 18.)
const shard = (c: [number, number, number]): Build => () => {
  const k = (m: number): [number, number, number] => [c[0] * m, c[1] * m, c[2] * m]
  const a = new THREE.ConeGeometry(0.2, 0.85, 4).translate(0, 0.38, 0).rotateZ(0.25).scale(1.3, 1, 0.7)
  const b = new THREE.ConeGeometry(0.14, 0.55, 3).translate(0, 0.25, 0).rotateZ(-0.5).rotateY(1.1).translate(0.18, 0, 0.08)
  const d = new THREE.OctahedronGeometry(0.16, 0).scale(1.4, 0.5, 0.9).translate(-0.16, 0.06, 0.1)
  return merge([col(a, c, 0.2), col(b, k(1.25), 0.2), col(d, k(0.85), 0.2)])
}
/** Lily pads: a clump of two or three round pads, each with its notch (a V to the centre), a slightly uneven edge, the rim
 *  turned up a touch, lighter green at the middle and darker at the rim. (One seven-sided disc read as 'hard-edged
 *  hexagons' — round 11's art critic.) Held 13 cm over the ground's height: the water's mesh runs a few cm over the exact
 *  height between its vertices, and lower a pad's middle sank under it, leaving its rim 'a hollow open ring'. */
const lilies = (): Build => () => {
  const pos: number[] = [], cl: number[] = []
  const pad = (cx: number, cz: number, r: number, rot: number, tone: number): void => {
    const N = 22, notch = 0.62, mid = [0.3 * tone, 0.6 * tone, 0.22 * tone], rim = [0.16 * tone, 0.36 * tone, 0.12 * tone]
    const at = (i: number): [number, number, number] => {
      const a = rot + notch / 2 + (i / N) * (Math.PI * 2 - notch)
      const rr = r * (1 + 0.05 * Math.sin(a * 5 + rot * 3) + 0.03 * Math.sin(a * 11 + cx))
      return [cx + Math.cos(a) * rr, 0.13 + 0.01, cz + Math.sin(a) * rr]
    }
    for (let i = 0; i < N; i++) {
      const p0 = at(i), p1 = at(i + 1)
      pos.push(cx, 0.13, cz, ...p1, ...p0)
      cl.push(...mid, ...rim, ...rim)
    }
  }
  pad(0, 0, 0.7, 0.4, 1)
  pad(0.95, 0.35, 0.42, 2.3, 0.92)
  pad(-0.55, 0.85, 0.33, 4.1, 1.06)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(cl, 3))
  g.computeVertexNormals()
  return g
}

/** The Sculta stones' colouring (pebble, rock, boulder): the old shape's colour, darker toward the ground, each facet its own
 *  shade. */
const stoneCol = (c: [number, number, number], warm = true) => ({ col: { stone: c }, ao: 0.35, jitter: 0.2, warm })
/** The Sculta ice chips' colouring: their pale blue, each facet its own shade (broken ice catching the light). */
const ICE_COL = { ao: 0.1, jitter: 0.2, warm: false }
/** The Sculta snow drifts' colouring: the old one's, barely darker low down (darker, critics read them as grey ice). */
const snowCol = (c: [number, number, number]) => ({ col: { snow: c }, ao: 0.06, jitter: 0.05, warm: false })
/** The Sculta scrubs' colouring: their own sage leaves and grey wood, darker low down. (The bushes' `scale` matches each
 *  old bush's reach and height: the unit model is ~1.9 across and ~0.95 tall.) */
const SCRUB_COL = { ao: 0.45 }
// ── per world (cell metres, grid cells across, chance a cell holds one, scale range) ──
// (Seeds by position: new kinds go after FLAGS, or every kind after them reshuffles its layout.)
const SEEDED = (k: Omit<Kind, 'seed'>[]): Kind[] => k.map((x, i) => ({ ...x, seed: 17.3 + i * 31.7 }))
const FLAG_COL: Record<string, [number, number, number]> = { desert: [1.0, 0.42, 0.1], ice: [1.0, 0.35, 0.1], lava: [1.0, 0.75, 0.1], forest: [0.2, 0.5, 1.0], jungle: [1.0, 0.85, 0.15] }
const FLAGS: Omit<Kind, 'seed'> = { name: 'flag', build: flag(FLAG_COL[BIOME] ?? [1, 0.4, 0.1]), cell: 60, grid: 24, density: 0.35, scale: [0.9, 1.2] }
const KINDS: Record<string, Kind[]> = {
  desert: SEEDED([
    { name: 'pebble', build: sculpted(pebble([0.66, 0.36, 0.2]), 'pebble_a', stoneCol([0.66, 0.36, 0.2])), cell: 4, grid: 66, density: 0.55, scale: [0.5, 1.6], debris: true },
    { name: 'rock', build: sculpted(lowRock([0.6, 0.34, 0.2]), 'rock_a', stoneCol([0.6, 0.34, 0.2])), cell: 11, grid: 64, density: 0.3, scale: [0.4, 0.9] },
    { name: 'scrub', build: sculpted(dryBush(), 'scrub_a', SCRUB_COL), cell: 14, grid: 56, density: 0.5, scale: [0.6, 1.0], tilt: 0.1 },
    { name: 'bigscrub', build: sculpted(dryBush(), 'scrub_b', SCRUB_COL), cell: 11, grid: 64, density: 0.55, scale: [1.8, 3.2], tilt: 0.12 },
    { name: 'tumble', build: sculpted(tumbleweed(), 'tumble', SCRUB_COL), cell: 24, grid: 30, density: 0.4, scale: [0.9, 1.8] },
    // (Half of them now the tall spire — pillarB, last in the list so no other kind's layout moves.)
    // (Sculpted: one eroded column, its bands painted by height — the drum stack read as 'turned, stacked lampshades'.)
    { name: 'pillar', build: sculpted(hoodoo(), 'hoodoo_a', { ao: 0.25, jitter: 0.1, bands: [[0.24, [0.6, 0.25, 0.13]], [0.31, [0.78, 0.46, 0.27]], [0.56, [0.4, 0.15, 0.09]], [0.62, [0.78, 0.46, 0.27]], [0.84, [0.6, 0.25, 0.13]], [1.01, [0.34, 0.13, 0.08]]] }), cell: 34, grid: 22, density: 0.2, scale: [0.6, 1.4], near: 30, tilt: 0.14 },
    FLAGS,
    // Big fly-through scrub in the 30-300 m band (what fills the frame at speed is what passes there).
    { name: 'giantscrub', build: sculpted(dryBush(), 'scrub_c', SCRUB_COL), cell: 26, grid: 26, density: 0.45, scale: [4.0, 6.5], tilt: 0.12, near: 18 },
    { name: 'tallpillar', build: sculpted(hoodoo(2), 'hoodoo_c', { ao: 0.25, jitter: 0.1, bands: [[0.24, [0.6, 0.25, 0.13]], [0.31, [0.78, 0.46, 0.27]], [0.56, [0.4, 0.15, 0.09]], [0.62, [0.78, 0.46, 0.27]], [0.84, [0.6, 0.25, 0.13]], [1.01, [0.34, 0.13, 0.08]]] }), cell: 70, grid: 16, density: 0.3, scale: [1.6, 2.8], far: true, tilt: 0.08 },
    { name: 'pillarB', build: sculpted(hoodoo(1), 'hoodoo_b', { ao: 0.25, jitter: 0.1, bands: [[0.24, [0.6, 0.25, 0.13]], [0.31, [0.78, 0.46, 0.27]], [0.56, [0.4, 0.15, 0.09]], [0.62, [0.78, 0.46, 0.27]], [0.84, [0.6, 0.25, 0.13]], [1.01, [0.34, 0.13, 0.08]]] }), cell: 34, grid: 22, density: 0.17, scale: [0.6, 1.3], near: 30, tilt: 0.12 },
  ]),
  ice: SEEDED([
    // (Half: on the worn band's darker blue, white chips read as confetti — the world critic.)
    { name: 'chip', build: sculpted(iceChip(), 'chip_a', ICE_COL), cell: 3.5, grid: 76, density: 0.25, scale: [0.6, 1.6], debris: true },
    { name: 'mound', build: sculpted(mound([0.78, 0.86, 1.0], 1.6, 0.56), 'mound_a', snowCol([0.78, 0.86, 1.0])), cell: 14, grid: 56, density: 0.6, scale: [0.6, 1.6] },
    { name: 'spike', build: spike(), cell: 30, grid: 24, density: 0.4, scale: [0.5, 1.3], near: 30, tilt: 0.25 },
    { name: 'shrub', build: sculpted(bush([0.86, 0.92, 1.0], 1.0, 1.6), 'bush_a', { col: { leaf: [0.86, 0.92, 1.0] }, scale: [1.23, 1.77, 1.23], ao: 0.2, warm: false }, 'bush_a_low'), cell: 13, grid: 44, density: 0.5, scale: [1.0, 2.2] },
    { name: 'snowman', build: sculpted(snowman(), 'snowman', { ao: 0.2, warm: false }), cell: 110, grid: 14, density: 0.4, scale: [0.9, 1.15] },
    FLAGS,
    { name: 'drift', build: sculpted(mound([0.84, 0.9, 1.0], 1.6, 0.56), 'mound_a', snowCol([0.84, 0.9, 1.0])), cell: 24, grid: 28, density: 0.42, scale: [2.4, 4.4], near: 18 },
    // (A second shape on the ice floor: one identical pyramid at even density read as sprinkles.)
    { name: 'flake', build: () => col(new THREE.OctahedronGeometry(1, 0).scale(0.5, 0.07, 0.32).translate(0, 0.05, 0), [0.62, 0.78, 0.94], 0.35), cell: 5, grid: 64, density: 0.4, scale: [0.6, 2.0], tilt: 0.5, debris: true },
    { name: 'tallspike', build: spike(), cell: 60, grid: 18, density: 0.35, scale: [1.6, 2.8], tilt: 0.2, far: true },
  ]),
  // A mountain (AVALANCHE): no shrubs, snowmen or drifts up a mountain ("sea-level dressing", the terrain critic) —
  // ice fallen from the seracs, boulders down from the walls, old snow.
  mountain: SEEDED([
    { name: 'chip', build: sculpted(iceChip(), 'chip_a', ICE_COL), cell: 3.5, grid: 76, density: 0.5, scale: [0.6, 1.6], debris: true },
    { name: 'mound', build: sculpted(mound([0.8, 0.86, 0.96], 1.6, 0.4), 'mound_flat', snowCol([0.8, 0.86, 0.96])), cell: 14, grid: 56, density: 0.5, scale: [0.6, 1.6] },
    // (Mid-grey granite: at 0.2 they read as 'pure-black boulders' beside the pale ice blocks — round 10's art critic.)
    { name: 'boulder', build: sculpted(boulder(), 'boulder_a', stoneCol([0.36, 0.37, 0.4], false)), cell: 20, grid: 36, density: 0.35, scale: [0.8, 2.6], tilt: 0.3 },
    { name: 'block', build: iceBlock(), cell: 30, grid: 26, density: 0.35, scale: [1.0, 3.2], near: 30, tilt: 0.35 },
    FLAGS,
    { name: 'flake', build: () => col(new THREE.OctahedronGeometry(1, 0).scale(0.5, 0.07, 0.32).translate(0, 0.05, 0), [0.62, 0.78, 0.94], 0.35), cell: 5, grid: 64, density: 0.4, scale: [0.6, 2.0], tilt: 0.5, debris: true },
    { name: 'tallblock', build: iceBlock(), cell: 60, grid: 18, density: 0.35, scale: [3.0, 7.0], tilt: 0.3, far: true },
  ]),
  lava: SEEDED([
    { name: 'pebble', build: sculpted(pebble([0.26, 0.19, 0.16]), 'pebble_a', stoneCol([0.26, 0.19, 0.16])), cell: 4, grid: 66, density: 0.5, scale: [0.5, 1.4], debris: true },
    { name: 'ash', build: () => col(new THREE.ConeGeometry(0.9, 0.36, 9, 1, true).translate(0, 0.16, 0), [0.24, 0.215, 0.2], 0.25), cell: 13, grid: 56, density: 0.4, scale: [0.6, 1.3] },
    { name: 'ember', build: ember(), cell: 7, grid: 60, density: 0.2, scale: [0.35, 0.9], glow: true, debris: true },
    // (Sculpted: a faceted stack broken off into shards — the pushed-about sphere read as 'traffic cones, draped blobs'.)
    { name: 'pillar', build: sculpted(spire(), 'spire_a', { col: { basalt: [0.2, 0.15, 0.13] }, ao: 0.3, warm: true }), cell: 32, grid: 24, density: 0.4, scale: [0.6, 1.4], near: 30, tilt: 0.1 },
    { name: 'spatter', build: ember(), cell: 6, grid: 90, density: 0.25, scale: [0.6, 1.6], glow: true, where: 'river', debris: true },
    { name: 'charred', build: sculpted(charred(), 'charred_a', { ao: 0.3, warm: false }), cell: 12, grid: 60, density: 0.5, scale: [1.0, 2.0], tilt: 0.15 },
    { name: 'vent', build: sculpted(vent(), 'vent_a', SCRUB_COL), cell: 20, grid: 36, density: 0.4, scale: [0.8, 1.6], near: 14 },
    { name: 'ventglow', build: ventGlow(), cell: 20, grid: 36, density: 0.4, scale: [0.8, 1.6], glow: true, near: 14 },
    FLAGS,
    { name: 'heap', build: sculpted(cinderHeap(), 'heap_a', { ao: 0.3, jitter: 0.25 }), cell: 24, grid: 28, density: 0.5, scale: [3.0, 6.0], near: 18 },
    { name: 'tallpillar', build: sculpted(spire(), 'spire_a', { col: { basalt: [0.2, 0.15, 0.13] }, ao: 0.3, warm: true }), cell: 70, grid: 16, density: 0.3, scale: [1.6, 2.6], far: true, tilt: 0.06 },
    // Contrast for a dark world (its props were black on black: 0.7-1.4% of the screen at speed):
    // (Amber, darker: the bright ochre, lifted and tone-mapped, read as lime-olive discs — 'lily pads', the art critics,
    //  rounds 3 and 4.)
    { name: 'sulphur', build: sculpted(sulphur(), 'sulphur_a', { ...SCRUB_COL, col: { sul: [0.36, 0.17, 0.03] } }), cell: 9, grid: 56, density: 0.4, scale: [0.8, 2.4] },
    // (Pumice and heat cracks are debris: they belong on a raced lava floor — CINDER's worn floor fills the view.)
    // (Warm grey, not lavender: as pale as they were they were the brightest things in the frame — the art critic.)
    // (SULPHUR SPRINGS: bleached sinter, a third as many — grey stones on its floor read as a desert's: round 2.)
    { name: 'pumice', build: lowRock(SULPH ? [0.86, 0.82, 0.7] : [0.44, 0.39, 0.34]), cell: 8, grid: 60, density: SULPH ? 0.12 : 0.35, scale: [0.4, 1.2], debris: true },
    { name: 'crack', build: Object.assign(crack(), { low: crack(false) }), cell: 9, grid: 60, density: 0.5, scale: [1.2, 3.0], glow: true, debris: true },
    { name: 'obsidian', build: shard([0.05, 0.05, 0.08]), cell: 8, grid: 60, density: 0.35, scale: [0.5, 1.4], tilt: 0.3 },
  ]),
  forest: SEEDED([
    { name: 'tuft', build: tuft([0.28, 0.46, 0.12], 0.7), cell: 5, grid: 60, density: 0.6, scale: [0.7, 1.6], tilt: 0.15 },
    { name: 'flower', build: tuft([0.95, 0.85, 0.3], 0.35, 5, 0.06), cell: 7, grid: 44, density: 0.3, scale: [0.8, 1.3] },
    { name: 'bush', build: sculpted(bush([0.4, 0.68, 0.26], 0.8, 1.0), 'bush_a', { col: { leaf: [0.4, 0.68, 0.26] }, scale: [1.0, 1.22, 1.0], ao: 0.3, warm: false }, 'bush_a_low'), cell: 12, grid: 46, density: 0.55, scale: [1.2, 2.8] },
    { name: 'reeds', build: reeds([0.42, 0.58, 0.2]), cell: 7, grid: 80, density: 0.55, scale: [0.8, 1.4], tilt: 0.12, where: 'river' },
    { name: 'lily', build: lilies(), cell: 6, grid: 80, density: 0.4, scale: [0.7, 1.6], where: 'river' },
    { name: 'tallgrass', build: tallGrass([0.36, 0.56, 0.16]), cell: 8, grid: 80, density: 0.5, scale: [0.9, 1.8], tilt: 0.15 },
    FLAGS,
    { name: 'giantbush', build: sculpted(bush([0.36, 0.62, 0.22], 0.9, 1.1), 'bush_b', { col: { leaf: [0.36, 0.62, 0.22] }, scale: [1.05, 1.5, 1.05], ao: 0.3, warm: false }, 'bush_b_low'), cell: 24, grid: 28, density: 0.45, scale: [3.2, 5.5], near: 18 },
    // (Earth, not turf: an ochre crown over darker soil. Green-topped, lifted by the fill on the dark track, they read as
    //  'mint-green peas on dirt'; olive tops still 'peas' — round 13's debris critics: 'clods should be brown or ochre'.)
    { name: 'clod', build: clod([0.3, 0.21, 0.12], [0.46, 0.34, 0.19]), cell: 5, grid: 64, density: 0.45, scale: [0.4, 1.0], debris: true },
  ]),
  jungle: SEEDED([
    { name: 'fern', build: fern([0.2, 0.32, 0.14]), cell: 6, grid: 90, density: 0.55, scale: [0.7, 1.6], tilt: 0.1 },
    { name: 'tuft', build: tuft([0.12, 0.26, 0.07], 0.6), cell: 4, grid: 70, density: 0.45, scale: [0.7, 1.5] },
    { name: 'bush', build: sculpted(bush([0.14, 0.3, 0.1], 0.9, 1.2), 'bush_c', { col: { leaf: [0.14, 0.3, 0.1] }, scale: [1.2, 1.3, 1.2], ao: 0.3, warm: false }, 'bush_c_low'), cell: 12, grid: 46, density: 0.55, scale: [1.2, 2.6] },
    { name: 'reeds', build: reeds([0.2, 0.34, 0.12]), cell: 7, grid: 80, density: 0.55, scale: [0.8, 1.5], tilt: 0.12, where: 'river' },
    { name: 'bigfern', build: fern([0.18, 0.3, 0.12]), cell: 10, grid: 64, density: 0.5, scale: [2.0, 3.5], tilt: 0.1 },
    FLAGS,
    { name: 'hugefern', build: fern([0.16, 0.28, 0.11]), cell: 22, grid: 30, density: 0.5, scale: [4.5, 7.0], tilt: 0.1, near: 18 },
    { name: 'clod', build: clod([0.17, 0.12, 0.07], [0.14, 0.16, 0.08]), cell: 5, grid: 64, density: 0.45, scale: [0.4, 1.0], debris: true },
  ]),
}
// A vent's glow sits in its vent: the same seed as the vent (seeded by its place in the list, the glow fell in other cells,
// lying alone on the ground as 'flat gold discs, like coins' — round 13's art critic, FAULTLINE).
for (const ks of Object.values(KINDS)) { const v = ks.find((k) => k.name === 'vent'), g = ks.find((k) => k.name === 'ventglow'); if (v && g) g.seed = v.seed }

/** How close to the lens a kind may come: props big enough to cover the HUD (ferns, bushes) stay
 *  14 m off; small ones 8 m (a fern over the HULL bar was the judges' note). */
const nearOf = (k: Kind): number => k.near ?? (k.name === 'flag' ? 20 : k.scale[1] >= 2 ? 14 : 8)
/** Giants (4 m+) and flags also keep further off the lens at speed: at Mach 6 a 6 m bush 20 m away
 *  was a screen-wide blurred slab. (Only those: applied to every prop over 2 m it emptied the near
 *  field — the scrub whipping past at 10-40 m is what sells the speed.) */
const BIGNEAR = (k: Kind): boolean => k.scale[1] >= 4 || k.name === 'flag'

/** Solid props drawn refined close up (thin ones — blades, fronds, twigs — gain nothing from it). */
/** CLOUD FOREST: the broadleaf kinds — none past the treeline (the cloud's top). */
const CF_BROADLEAF = new Set(['fern', 'bigfern', 'hugefern', 'bush', 'reeds'])
/** SULPHUR SPRINGS: the kinds that belong in its basin (the rest — embers, char, cinder heaps — only outside its rim). */
const SU_BASIN = new Set(['sulphur', 'pumice', 'flag'])
const SOLID = new Set(['pebble', 'rock', 'bush', 'shrub', 'mound', 'drift', 'heap', 'clod', 'pillar', 'pillarB', 'ash', 'giantbush', 'snowman', 'chip'])
/** The soft growth a fast craft's wake presses flat (rocks and the like stand). */
/** Lumps each their own proportions (a stretch per axis by the instance's hash): one rock scaled up and down read as
 *  'the same white low-poly lump cloned hundreds of times — popcorn', 'grey hex pebbles evenly sprinkled' (round 17). */
const STRETCH = new Set(['rock', 'pebble', 'boulder', 'mound', 'drift', 'chip', 'pumice', 'heap', 'charred',
  // (The desert's hoodoos and CINDER's spires too: 'dozens of identical stubby totem posts like spam', 'identical black
  //  cones dotted about like traffic cones' — round 18's critic.)
  'pillar', 'pillarB', 'tallpillar',
  // (And RED MESA's scrubs — the agaves 'same-size copies'. Not the round bushes: stretched, they went 'squashed into
  //  wide flat slabs, pancakes pressed onto the grass' — the blind critic, 4 views of 4.)
  'scrub', 'bigscrub', 'giantscrub', 'obsidian'])
const SOFT = new Set(['tallgrass', 'tuft', 'flower', 'fern', 'bigfern', 'hugefern', 'reeds', 'scrub', 'bigscrub', 'giantscrub', 'shrub', 'bush', 'giantbush', 'lily'])
// (32: with the scatter's other uniform arrays, 48 neared WebGL2's 256-vector minimum — the code critic.)
export const WAKE_N = 32
/** Your wake low over the ground (main.ts updates it each frame): the path's points (x, z, seconds since, half-width m)
 *  and how many. The soft growth in the corridor lies flat as you pass and springs back over a few seconds. (The user
 *  picked "your wake wrecks the world" from the fun slate, 2026-12-14.) */
export const WAKE_U = { uWakeP: { value: Array.from({ length: WAKE_N }, () => new THREE.Vector4()) }, uWakeN: { value: 0 }, uWakeBox: { value: new THREE.Vector4() } }
const NEAR_MAX = 70
/** Test only (`?nofoot`): the props without their contact band, for same-moment A/Bs. */
const NO_FOOT = (() => { try { return new URLSearchParams(location.search).has('nofoot') } catch { return false } })()

export class Scatter {
  readonly group = new THREE.Group()
  private readonly cam = { value: new THREE.Vector2() }
  private readonly on = { value: 1 }
  private readonly view = { value: new THREE.Vector3(0, 0, -2) }
  private readonly nearR = { value: 0 }
  private readonly nears: { g: THREE.InstancedBufferGeometry; m: number; centre: { value: THREE.Vector2 }; mesh: THREE.Mesh }[] = []
  private readonly lods: { g: THREE.InstancedBufferGeometry; n: number; R: number; cell: number; radius: { value: number }; centre: { value: THREE.Vector2 }; fine: boolean; sec: Sectors }[] = []

  /** The course's wear map (R: where races actually run): big props stay off it. */
  private readonly track: { tTrack: { value: THREE.Texture | null }; uTrackBox: { value: THREE.Vector4 }; uTrackOn: { value: number } }
  /** Extra lens clearance for big props, growing with speed (m). */
  private readonly nearAdd = { value: 0 }
  /** The placement pass (place): each cell of every kind placed once a frame into a float texture, read by the
   *  props' vertices with one fetch. (Each vertex of each prop placed its prop again — hashes, the wear map, the
   *  rivers, the terrain: a shrub's 420 vertices did it 420 times. On a weak GPU the scatter was a sixth of the frame.)
   *  Off where float targets cannot be drawn to: the vertices place themselves, as before. */
  private readonly tex: boolean
  private readonly slots: { kU: Record<string, { value: THREE.Vector4 }>; grid: number; row: number; lod: { radius: { value: number }; cell: number } }[] = []
  private readonly tScatP = { value: null as THREE.Texture | null }
  private placeRT: THREE.WebGLRenderTarget | null = null
  private placeMesh: THREE.Mesh | null = null
  private readonly placeScene = new THREE.Scene()
  private readonly placeCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  constructor(track: { tTrack: { value: THREE.Texture | null }; uTrackBox: { value: THREE.Vector4 }; uTrackOn: { value: number } }, floatTargets = false) {
    this.track = track
    this.tex = floatTargets
    // (Code ships with the same kind set per world: one material per kind keeps the shaders' seeds apart.)
    for (const k of KINDS[MOUNTAIN_PAGE ? 'mountain' : BIOME] ?? []) {
      this.group.add(this.mesh(k))
      // Solid props near you, at rest: the refined form (src/lod.ts) — the first cells of the disc.
      if (SOLID.has(k.name) && !k.glow) this.group.add(this.mesh(k, true))
    }
  }

  private mesh(k: Kind, near = false): THREE.Mesh {
    // (The near twin starts as the plain shape and is refined after boot: built here it added to every load.)
    const base = clean(k.build())
    const n = k.grid * k.grid
    const cell = new Float32Array(n * 2)
    // Centre outward (by distance), so drawing the first N cells draws a disc: the speed LOD below
    // shrinks a small prop's field by drawing fewer instances, not by hiding them in the shader.
    const order = Array.from({ length: n }, (_, i) => [(i % k.grid) - k.grid / 2 + 0.5, Math.floor(i / k.grid) - k.grid / 2 + 0.5] as const).sort((p, q) => p[0] * p[0] + p[1] * p[1] - (q[0] * q[0] + q[1] * q[1]))
    order.forEach(([x, z], i) => { cell[i * 2] = x - 0.5; cell[i * 2 + 1] = z - 0.5 })
    // One copy of the shape, drawn once per cell (instanced): the cell offset is a per-instance attribute.
    const g = new THREE.InstancedBufferGeometry()
    for (const name of ['position', 'normal', 'color']) g.setAttribute(name, base.attributes[name])
    // (LOW's lighter shape, when the kind has one: swapped in by setLow — not the near twin, refined after boot.)
    if (k.build.low && !near) { const lo = clean(k.build.low()); this.lows.push({ g, full: base, low: lo }) }
    // (Its Sculta shape, when the world's set has it: drawn unless ENV_ON is off — setEnv swaps on the same page. A near
    //  twin draws it as made: the old shape's refined form is ~16× its triangles.)
    const env = k.build.env ? k.build.env() : null
    const envE = env ? (() => { const e = clean(env), el = !near && k.build.envLow?.(); return { g, full: base, low: !near && k.build.low ? this.lows[this.lows.length - 1].low : base, env: e, envLow: el ? clean(el) : e } })() : null
    if (envE) this.envs.push(envE)
    g.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2))
    g.instanceCount = n
    if (envE && ENV_ON.on) this.applyShape(envE)
    const R = (k.cell * k.grid) / 2
    // Fine props (pebbles, chips, tufts, embers…): at speed their field shrinks to ~55% of its radius.
    const radius = { value: R }, centre = { value: new THREE.Vector2() }
    if (!near) this.lods.push({ g, n, R, cell: k.cell, radius, centre, fine: k.scale[1] < 2 && !k.near, sec: sectors(order, k.cell, g.getAttribute('aCell') as THREE.InstancedBufferAttribute) })
    // (The near twin follows the camera too: its centre was never set, so its ring was drawn round the
    // world's origin and the first 70 m beside you were empty.)
    else this.nears.push({ g, m: Math.min(n, Math.ceil(Math.PI * (NEAR_MAX / k.cell + 1.5) ** 2)), centre, mesh: null as unknown as THREE.Mesh })
    if (near) void refined(base).then((r) => swapLater(() => { if (envE) { envE.full = envE.low = r; this.applyShape(envE) } else for (const name of ['position', 'normal', 'color']) g.setAttribute(name, r.attributes[name]) }))
    const mat = k.glow
      ? new THREE.MeshBasicMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, flatShading: true, side: THREE.DoubleSide })
    if (!k.glow) patchStandard(mat as THREE.MeshStandardMaterial, { detail: true })
    // Everything per kind is a uniform (the shader text is the same for every kind): one program for all
    // the lit props and one for the glowing ones, not ~30 — each compiled at boot, a slow world switch.
    const river = k.where === 'river'
    const noEdge = river || !!k.debris
    const wornClear = !(k.debris || (river && k.name !== 'reeds'))
    const kU = {
      uScatG: { value: new THREE.Vector2(k.grid, 0) },
      uK1: { value: new THREE.Vector4(k.cell, k.seed, k.density, k.tilt ?? 0) },
      uK2: { value: new THREE.Vector4(k.scale[0], k.scale[1], k.scale[1] * 3, nearOf(k)) },
      // noEdge, wornClear, river mode (0 keep off rivers, 1 only on rivers, 2 anywhere — POLAR SHELF's are frozen), far-only
      // (z: 0 dry ground, 1 in the river, 2 ice, 3 the river's shallows by its banks — reeds: across the whole channel they
      //  grew out of the racing water, RIVERRUN — round 4's art critic.)
      uK3: { value: new THREE.Vector4(noEdge ? 1 : 0, wornClear ? 1 : 0, river ? (k.name === 'reeds' ? 3 : 1) : BIOME === 'ice' ? 2 : 0, k.far ? 1 : 0) },
      // near part (0 none, 1 the refined near ring, 2 a solid kind's main field: skips that ring), bigger lens clearance at speed
      // …, CLOUD FOREST: a broadleaf kind (none past the treeline — jungle ferns on the moor over the cloud sea)
      uK4: { value: new THREE.Vector4(near ? 1 : SOLID.has(k.name) && !k.glow ? 2 : 0, BIGNEAR(k) ? 1 : 0, CFOREST && CF_BROADLEAF.has(k.name) ? 1 : 0, (SULPH && !SU_BASIN.has(k.name)) || (GIANTS && k.name === 'lily') ? 1 : 0) },
    }
    // (Its row in the placement texture: the kind's own; a near twin shares its kind's.)
    if (!near) {
      const row = this.slots.reduce((a, q) => a + q.grid, 0)
      kU.uScatG.value.y = row
      this.slots.push({ kU: kU as unknown as Record<string, { value: THREE.Vector4 }>, grid: k.grid, row, lod: { radius, cell: k.cell } })
    } else kU.uScatG.value.y = this.slots[this.slots.length - 1].row
    const prev = mat.onBeforeCompile
    mat.onBeforeCompile = (s, r) => {
      prev.call(mat, s, r)
      if (this.tex) s.uniforms.tScatP = this.tScatP
      s.uniforms.uScatCam = this.cam
      s.uniforms.uScatR = radius
      s.uniforms.uScatC = centre
      s.uniforms.uScatView = this.view
      s.uniforms.uNearR = this.nearR
      s.uniforms.tTrack = this.track.tTrack; s.uniforms.uTrackBox = this.track.uTrackBox; s.uniforms.uTrackOn = this.track.uTrackOn; s.uniforms.uNearAdd = this.nearAdd
      s.uniforms.uScatOn = this.on
      s.uniforms.uScatT = SCATTER_T
      s.uniforms.uPhClr = { value: PHOTO_CLEAR.seg }; s.uniforms.uPhClrR = { value: PHOTO_CLEAR.r }
      Object.assign(s.uniforms, kU)
      Object.assign(s.uniforms, MOUND_U)
      s.uniforms.uCrater = CRATER_U.uCrater
      if (SOFT.has(k.name)) Object.assign(s.uniforms, WAKE_U)
      /** POLAR SHELF's drifts: laid by one wind (long, low, all one way). */
      const WIND_K = BIOME === 'ice' && k.name === 'drift'
      /** Flags flutter (a ripple running out along the pennant). */
      const FLAG_K = k.name === 'flag'
      /** VERDANT's bushes, each its own green (yellow to blue, a little lighter or darker): one pale lime for all of them read
       *  as 'every bush the same pale-green faceted ball' — round 11's art critic. */
      const TINT_K = BIOME === 'forest' && (k.name === 'bush' || k.name === 'giantbush' || k.name === 'lily')
      const head = `${TERRAIN_GLSL}
varying float vFootH;
varying float vFootB;
${TINT_K ? 'varying float vScTint;\n' : ''}${SOFT.has(k.name) ? `uniform vec4 uWakeP[${WAKE_N}];
uniform float uWakeN;
uniform vec4 uWakeBox;` : ''}
attribute vec2 aCell;
uniform vec2 uScatCam;
uniform float uScatOn;
uniform float uScatR;
uniform vec2 uScatC;
uniform vec3 uScatView;
uniform float uNearR;
uniform sampler2D tTrack;
uniform vec4 uTrackBox;
uniform float uTrackOn;
uniform float uNearAdd;
uniform vec4 uK1, uK2, uK3, uK4;
uniform float uScatT;
uniform vec2 uScatG;
uniform vec4 uCrater;
${this.tex ? 'uniform highp sampler2D tScatP;' : ''}
float scHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float scNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(scHash(i), scHash(i + vec2(1.0, 0.0)), f.x), mix(scHash(i + vec2(0.0, 1.0)), scHash(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 scPos; float scS; float scA; float scT; vec3 scStr = vec3(1.0);
uniform vec4 uPhClr[4]; uniform vec4 uPhClrR;
// (The photo finish's clear ground: lod.ts PHOTO_CLEAR.)
float scClear(vec2 p) {
  if (max(max(uPhClrR.x, uPhClrR.y), max(uPhClrR.z, uPhClrR.w)) <= 0.0) return 1.0;
  float k = 1.0;
  for (int i = 0; i < 4; i++) {
    float r = uPhClrR[i];
    if (r <= 0.0) continue;
    vec2 a = uPhClr[i].xy, ab = uPhClr[i].zw - a;
    float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
    k *= step(r, length(p - a - ab * t));
  }
  return k;
}`
      const place = `{
        float cellM = uK1.x, sd = uK1.y;
        vec2 c0 = floor(uScatC / cellM);
        vec2 c = c0 + aCell;
        float h1 = scHash(c + sd), h2 = scHash(c * 1.7 + sd + 5.1), h3 = scHash(c * 0.73 + sd + 9.7);
        vec2 xz = (c + vec2(h2, h3)) * cellM;
        float d = length(xz - uScatC);
        // The course's wear (R: the floor races have worn, B: the corridor between the gates).
        vec2 wuv = (xz - uTrackBox.xy) / uTrackBox.zw;
        vec3 wear = (uTrackOn > 0.01 && wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) ? texture2D(tTrack, wuv).rgb : vec3(0.0);
        // Nothing grows on the worn floor; the growth gathers along its shoulder (the verge) instead.
        float edge = uK3.x > 0.5 ? 0.0 : smoothstep(0.02, 0.15, wear.r) * (1.0 - smoothstep(0.25, 0.6, wear.r));
        // (Debris in drifts — wind, run-off, rockfall — not sprinkled evenly like confetti (the art critic): thin where
        //  it's bare (a third — all bare, the floor lost its speed), about twice as thick in the drifts; the same count.)
        float dens = uK3.x > 0.5 ? min(0.95, uK1.z * (0.35 + 1.3 * smoothstep(0.38, 0.62, scNoise(xz * 0.011 + sd)))) : min(0.95, uK1.z * (1.0 + 2.0 * edge));
        float keep = step(h1, dens) * (1.0 - smoothstep(uScatR * 0.72, uScatR * 0.96, d)) * uScatOn;
        if (uK4.x > 0.5) keep *= uK4.x < 1.5 ? 1.0 - step(uNearR, d) : step(uNearR, d);
        if (uK3.y > 0.5) keep *= 1.0 - smoothstep(0.25, 0.6, wear.r);
        // (Blown away round a crater: main.ts.)
        if (uCrater.w > 0.5 && length(xz - uCrater.xy) < uCrater.z * 1.4) keep = 0.0;
        if (uK3.w > 0.5) keep *= 1.0 - smoothstep(0.05, 0.4, wear.b); // (tall ones only outside the corridor)
        // View cull (see update): the instance's angular half-width widens the cone a little.
        { vec2 dv = xz - uScatC; float dl = length(dv);
          if (dl > 40.0 && dot(dv, uScatView.xy) < (uScatView.z - uK2.z / dl) * dl) keep = 0.0; }
        if (uK3.z < 0.5) keep *= 1.0 - smoothstep(0.08, 0.2, riverAt(xz));
        else if (uK3.z < 1.5) keep *= smoothstep(0.25, 0.45, riverAt(xz));
        // (Reeds: the outer part of each reach's own water — from its edge (~0.25) a third of the way to its deepest. On a
        //  fixed band, a weak reach — its deepest under 0.8 — was reeds from bank to bank: 'reeds scattered over open
        //  water', round 7's art critic.)
        else if (uK3.z > 2.5) { float rv = riverAt(xz), top = 0.31 + 0.35 * max(riverM(xz) - 0.25, 0.0); keep *= smoothstep(0.22, 0.3, rv) * (1.0 - smoothstep(top - 0.06, top, rv)); }
        scS = mix(uK2.x, uK2.y, fract(h1 * 13.7)) * keep;
        scS *= 1.0 + 0.7 * edge * (1.0 - uK3.w); // (the verge grows taller than the open ground)
        scA = h2 * 6.2832;
        scT = (h3 - 0.5) * uK1.w;
        // (An empty cell skips the terrain lookup: most cells are empty, and groundH is the costly part.)
        scPos = vec3(xz.x, keep > 0.0 ? groundH(xz) - 0.04 : -1e4, xz.y);
        // (Nor in VERDANT's lakes, nor on their wet shore: the depth that same height call left.)
        scS *= 1.0 - smoothstep(-1.5, 0.0, gLakeDepth);
        // (WHITEWATER's gorge: its river fills the floor bank to bank, at the floor + 1.4 m — the floor being where the land
        //  tile adds nothing, inside its box. Nothing grows in it: reeds stood mid-stream on the water, "grass growing out
        //  of the river", the blind critic, 2026-12-26.)
        #ifdef BIOME_FOREST
        if (uLandBox.w > 0.5) { vec2 lf = (xz - uLandBox.xy) / uLandBox.z; if (lf.x > 0.0 && lf.y > 0.0 && lf.x < uLandN.x - 1.0 && lf.y < uLandN.y - 1.0) scS *= smoothstep(1.4, 3.0, land1H(xz)); }
        #endif
        // (FLASH FLOOD, LOST CITY's swamp: nothing standing in the water — ferns and litter under the flood read as dry
        //  ground; gone as it rises, the green strip of the dry bank narrows.)
        #ifdef FLOOD
        scS *= 1.0 - smoothstep(-0.05, 0.25, floodLevelG(xz.y) - scPos.y);
        #endif
        #ifdef LOSTC
        scS *= 1.0 - smoothstep(-0.05, 0.25, lcSwampLevelG(xz) - scPos.y);
        #endif
        #ifdef LC_FREE
        scS *= 1.0 - smoothstep(-0.05, 0.25, lcSwampLevelG(lcLocalG(xz)) - scPos.y);
        #endif
        #ifdef FF_FREE
        { vec2 fl = ffLocalG(xz); if (fl.x > -1e8) scS *= 1.0 - smoothstep(-0.05, 0.25, ffLevelG(fl.y) - scPos.y); }
        #endif
        #ifdef CFOREST
        if (uK4.z > 0.5) scS *= 1.0 - smoothstep(${(CF.ceil - 60).toFixed(1)}, ${(CF.ceil + 40).toFixed(1)}, scPos.y);
        #endif
        #ifdef BLACKI
        scS *= 1.0 - step(0.02, biLakeG(xz)); // (BLACK ICE: nothing on the clear ice — it is the floor of a mirror)
        #endif
        #ifdef BI_FREE
        { vec2 bq = biLocalG(xz); if (bq.x > -1e8) scS *= 1.0 - step(0.02, biLakeG(bq)); }
        #endif
        #ifdef CROSS
        { float d0, w0; vec4 l0; crAddG(xz, d0, l0, w0); scS *= (1.0 - step(0.15, w0)) * (1.0 - step(0.3, l0.z)) * (uK3.w > 0.5 ? (1.0 - step(0.2, l0.x + l0.y)) * step(320.0, crRouteDG(xz)) : 1.0); } // (THE CROSSING: nothing on the walls, the fins or the salt; nothing tall on the routes' floors — racers flew through pillars)
        #endif
        #ifdef CR_FREE
        { float d0, w0; vec4 l0; vec2 rq = crLocalG(xz); crAddG(rq, d0, l0, w0); scS *= (1.0 - step(0.15, w0)) * (1.0 - step(0.3, l0.z)) * (uK3.w > 0.5 ? (1.0 - step(0.2, l0.x + l0.y)) * step(320.0, crRouteDG(xz)) : 1.0); } // (THE CROSSING: nothing on the walls, the fins or the salt; nothing tall on the routes' floors — racers flew through pillars)
        #endif
        #ifdef REENTRY
        scS *= 1.0 - step(0.05, reRunwayW(xz)); // (RE-ENTRY: nothing on the runway)
        #endif
        #ifdef GIANTS
        if (uK4.w > 0.5) scS *= 1.0 - step(0.05, (smoothstep(${(GI.span[0] - 1200).toFixed(1)}, ${GI.span[0].toFixed(1)}, xz.y) * (1.0 - smoothstep(${GI.span[1].toFixed(1)}, ${(GI.span[1] + 1200).toFixed(1)}, xz.y)) * (1.0 - smoothstep(2200.0, 3000.0, abs(xz.x - giLineXG(xz.y)))))); // (GIANTS: no lily pads under the grove's roof — round 2)
        #endif
        #ifdef SULPH
        // (SULPHUR SPRINGS: nothing on its lakes; in its basin only its own kinds.)
        { float t = suTG(xz); scS *= step(gSuDepth, -0.3) * (uK4.w > 0.5 ? step(1.05, t) : 1.0) * (1.0 - step(0.58, t) * step(t, 1.0) * step(xz.y, ${(SU.cz - 5000).toFixed(1)})); } // (none on the stair: rocks lay on its pools)
        #endif
        #ifdef SU_FREE
        // (SULPHUR SPRINGS' basin in CINDER's open world: none of the plain's kinds in it or on its rim — docs/FREE-PLACES.md.)
        scS *= step(1.05, suTG(suLocalG(xz)));
        #endif
        // (Not right at the lens; giants and flags further off at speed.)
        float nearD = uK2.w + uK4.y * uNearAdd;
        scS *= smoothstep(nearD, nearD + 16.0, distance(scPos, cameraPosition));
        scS *= scClear(scPos.xz);
      }`
      // The placement pass's result for this cell (place): where, and how big before the field's edge, the near
      // ring and the lens are applied — those are this mesh's own.
      const placeTex = `{
        float cellM = uK1.x, sd = uK1.y;
        vec2 c = floor(uScatC / cellM) + aCell;
        vec4 P = texelFetch(tScatP, ivec2(floor(aCell + uScatG.x * 0.5 + 0.5)) + ivec2(0, int(uScatG.y)), 0);
        float d = length(P.xz - uScatC);
        float keep = (1.0 - smoothstep(uScatR * 0.72, uScatR * 0.96, d)) * uScatOn;
        if (uK4.x > 0.5) keep *= uK4.x < 1.5 ? 1.0 - step(uNearR, d) : step(uNearR, d);
        scS = P.w * keep;
        scA = scHash(c * 1.7 + sd + 5.1) * 6.2832;
        scT = (scHash(c * 0.73 + sd + 9.7) - 0.5) * uK1.w;
        scPos = P.xyz;
        float nearD = uK2.w + uK4.y * uNearAdd;
        scS *= smoothstep(nearD, nearD + 16.0, distance(scPos, cameraPosition));
        scS *= scClear(scPos.xz);
      }`
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${head}`)
        .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${this.tex ? placeTex : place}${STRETCH.has(k.name) ? '\nscStr = vec3(0.72 + 0.56 * fract(scA * 7.13), 0.68 + 0.64 * fract(scA * 13.71), 0.72 + 0.56 * fract(scA * 23.9)); objectNormal = normalize(objectNormal / scStr);' : ''}${WIND_K ? '\nscA = 0.6 + (scA / 6.2832 - 0.5) * 0.7; objectNormal = normalize(objectNormal * vec3(1.0 / 2.2, 1.0 / 0.6, 1.0));' : ''}\n{ float ca = cos(scA), sa = sin(scA); objectNormal.xz = mat2(ca, -sa, sa, ca) * objectNormal.xz; }`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        {
          float ca = cos(scA), sa = sin(scA);${FLAG_K ? `
          // (The pennant rippling in the wind — cloth that moves, its wave running out to the tip, each its own phase.)
          if (transformed.x > 0.02 && transformed.y > 3.3) { float fu = transformed.x / 1.7; transformed.z += sin(uScatT * 7.5 - fu * 6.0 + scA * 3.0) * 0.16 * fu; transformed.y += sin(uScatT * 5.1 - fu * 4.0 + scA * 2.0) * 0.05 * fu; }` : ''}${WIND_K ? `
          // (Wind-laid: long and low, all along one wind — round, at any angle, they read as 'cauliflower popcorn', the blind
          //  critic, POLAR SHELF.)
          // (Each its own length and width — the blind critic: 'perfectly parallel, all one width: planks, surfboards'.)
          { float r = (scA - 0.6) / 0.7 + 0.5; transformed.x *= 1.7 + 1.1 * fract(r * 13.7); transformed.z *= 0.8 + 0.4 * fract(r * 29.3); transformed.y *= 0.6; }` : ''}
          transformed *= scS * scStr;
          transformed.x += transformed.y * scT;
          transformed.xz = mat2(ca, -sa, sa, ca) * transformed.xz;
          transformed += scPos;
          vFootH = transformed.y - scPos.y; vFootB = clamp(0.18 * scS, 0.05, 0.8);${TINT_K ? '\n          vScTint = scA;' : ''}
        }${SOFT.has(k.name) ? `
        // The wake: pressed flat and pushed out from the path, springing back over a few seconds.
        // (Only inside the wake's bounds, its half-width round: the loop ran on every soft prop in view through a whole
        //  ground race — the code critic.)
        if (uWakeN > 0.5 && scPos.x > uWakeBox.x && scPos.x < uWakeBox.z && scPos.z > uWakeBox.y && scPos.z < uWakeBox.w) {
          float wk = 0.0; vec2 wd = vec2(0.0);
          for (int i = 0; i < ${WAKE_N - 1}; i++) {
            if (float(i) >= uWakeN - 1.0) break;
            vec4 a = uWakeP[i], b = uWakeP[i + 1];
            vec2 ab = b.xy - a.xy, ap = scPos.xz - a.xy;
            float t = clamp(dot(ap, ab) / max(dot(ab, ab), 1.0), 0.0, 1.0);
            vec2 off = ap - ab * t;
            float d = length(off), hw = mix(a.w, b.w, t), age = mix(a.z, b.z, t);
            // (Flat close to the path, bent less and less out to the swath's edge.)
            float k = (1.0 - smoothstep(hw * 0.3, hw, d)) * smoothstep(0.0, 0.06, age) * exp(-max(0.0, age - 0.35) * 0.85);
            // (Eased in at the oldest end: a point dropping off had props there snap upright.)
            k *= min(1.0, (float(i) + t) / 3.0);
            if (k > wk) { wk = k; wd = off / max(d, 0.01); }
          }
          float hgt = transformed.y - scPos.y;
          transformed.y = scPos.y + hgt * (1.0 - 0.85 * wk);
          transformed.xz += wd * hgt * 0.9 * wk;
        }` : ''}`)
      if (k.glow) {
        // (Basic material has no beginnormal include before begin_vertex in every three version: place it here too.)
        s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${this.tex ? placeTex : place}\n#include <begin_vertex>`)
        // (Its light fades over the far part of its field: a glowing sliver 200 m off is a few pixels, and the embers and
        //  cracks there 'flickered into red, yellow and white dashes', round 10's art critic, SULPHUR.)
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vGlowD;').replace('#include <project_vertex>', '#include <project_vertex>\n  vGlowD = distance(scPos, cameraPosition);')
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vGlowD;\nuniform float uScatR;').replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= 1.0 - smoothstep(uScatR * 0.35, uScatR * 0.8, vGlowD);')
      }
    }
    if (!k.glow) {
      // A fill matched to each world's ground (which shades itself): in POLAR SHELF's dim twilight the
      // lit props came out charcoal against the bright snow, in MONSOON they vanished into the floor.
      // (Daylight's fill: by night a glimmer — POLAR SHELF's ice blocks glowed white under the stars.)
      const tintK = BIOME === 'forest' && (k.name === 'bush' || k.name === 'giantbush' || k.name === 'lily')
      const lift = (BIOME === 'ice' ? 0.5 : BIOME === 'jungle' ? 0.45 : BIOME === 'lava' ? 0.3 : 0.22) * (0.12 + 0.88 * DAYK)
      const prev2 = mat.onBeforeCompile
      mat.onBeforeCompile = (s, r) => {
        prev2.call(mat, s, r)
        s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ${lift.toFixed(2)};`)
          // Where it meets the ground, its own contact shade: a thin darker band at the foot (the props read as pasted on —
          // round 3's art critic, its third fix across every world). Only the foot: darker all over, POLAR SHELF's snow
          // read as grey ice.
          .replace('#include <common>', `#include <common>\nvarying float vFootH;\nvarying float vFootB;${tintK ? '\nvarying float vScTint;' : ''}`)
          .replace('#include <color_fragment>', `#include <color_fragment>\n  diffuseColor.rgb *= mix(${NO_FOOT ? '1.0' : '0.55'}, 1.0, smoothstep(0.0, vFootB, vFootH));${tintK ? `
  // (Each bush its own green — yellower or bluer, lighter or darker — by its instance's angle.)
  diffuseColor.rgb *= mix(vec3(1.1, 1.0, 0.72), vec3(0.78, 0.95, 1.08), fract(vScTint * 7.13)) * (0.78 + 0.3 * fract(vScTint * 3.71));` : ''}`)
      }
    }
    // (The soft kinds' program has the wake in it: its own key, or a rock's program ran it and a grass's lacked it.)
    mat.customProgramCacheKey = () => `scatter-${BIOME}-${DAYK.toFixed(2)}${k.glow ? '-glow' : ''}${this.tex ? '-tex' : ''}${SOFT.has(k.name) ? '-soft' : ''}${BIOME === 'ice' && k.name === 'drift' ? '-wind' : ''}${k.name === 'flag' ? '-flag' : ''}${BIOME === 'forest' && (k.name === 'bush' || k.name === 'giantbush' || k.name === 'lily') ? '-tint' : ''}`
    const m = new THREE.Mesh(g, mat)
    m.name = k.name + (near ? '-near' : '')
    m.frustumCulled = false
    m.renderOrder = 0
    if (near) this.nears[this.nears.length - 1].mesh = m
    return m
  }

  /**
   * The placement pass: every kind's cells round the camera placed once — whether a prop stands there, where, how
   * big, the terrain under it — into one float texture (a block of rows per kind, one draw for all of them); the
   * props' vertices read it (placeTex). Only the cells the field can reach this frame are worked (the rest of each
   * block returns at once). Call after update(), before the frame is drawn.
   */
  place(renderer: THREE.WebGLRenderer): void {
    if (!this.tex || !this.group.visible) return
    const N = this.slots.length
    // (No props at all — YAKOU's streets: nothing to place, and a zero-size array won't compile.)
    if (!N) return
    if (!this.placeRT) {
      const W = Math.max(...this.slots.map((q) => q.grid)), H = this.slots.reduce((a, q) => a + q.grid, 0)
      this.placeRT = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false })
      this.tScatP.value = this.placeRT.texture
      const arr = () => ({ value: Array.from({ length: N }, () => new THREE.Vector4()) })
      const mat = new THREE.ShaderMaterial({
        defines: { NK: N },
        uniforms: { uKA: arr(), uKB: arr(), uKC: arr(), uKD: arr(), uKG: arr(), uScatC: this.cam, uScatView: this.view, tTrack: this.track.tTrack, uTrackBox: this.track.uTrackBox, uTrackOn: this.track.uTrackOn, uCrater: CRATER_U.uCrater, ...MOUND_U },
        vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: /* glsl */ `
          precision highp float;
          ${TERRAIN_GLSL}
          uniform vec4 uKA[NK], uKB[NK], uKC[NK], uKD[NK], uKG[NK];
          uniform vec2 uScatC;
          uniform vec3 uScatView;
          uniform sampler2D tTrack;
          uniform vec4 uTrackBox;
          uniform float uTrackOn;
          uniform vec4 uCrater;
          float scHash(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float scNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(scHash(i), scHash(i + vec2(1.0, 0.0)), f.x), mix(scHash(i + vec2(0.0, 1.0)), scHash(i + vec2(1.0, 1.0)), f.x), f.y); }
          void main() {
            vec2 fc = floor(gl_FragCoord.xy);
            int k = 0;
            for (int i = 1; i < NK; i++) if (fc.y >= uKG[i].y) k = i;
            vec4 K1 = uKA[k], K2 = uKB[k], K3 = uKC[k], K4 = uKD[k], G = uKG[k];
            vec2 aCell = vec2(fc.x, fc.y - G.y) - G.x * 0.5;
            // (Past the field's reach this frame — or past the kind's own block: nothing.)
            if (fc.x >= G.x || max(abs(aCell.x + 0.5), abs(aCell.y + 0.5)) > G.z) { gl_FragColor = vec4(0.0, -1e4, 0.0, 0.0); return; }
            float cellM = K1.x, sd = K1.y;
            vec2 c = floor(uScatC / cellM) + aCell;
            float h1 = scHash(c + sd), h2 = scHash(c * 1.7 + sd + 5.1), h3 = scHash(c * 0.73 + sd + 9.7);
            vec2 xz = (c + vec2(h2, h3)) * cellM;
            vec2 wuv = (xz - uTrackBox.xy) / uTrackBox.zw;
            vec3 wear = (uTrackOn > 0.01 && wuv.x > 0.0 && wuv.y > 0.0 && wuv.x < 1.0 && wuv.y < 1.0) ? texture2D(tTrack, wuv).rgb : vec3(0.0);
            float edge = K3.x > 0.5 ? 0.0 : smoothstep(0.02, 0.15, wear.r) * (1.0 - smoothstep(0.25, 0.6, wear.r));
            float dens = K3.x > 0.5 ? min(0.95, K1.z * (0.35 + 1.3 * smoothstep(0.38, 0.62, scNoise(xz * 0.011 + sd)))) : min(0.95, K1.z * (1.0 + 2.0 * edge));
            float keep = step(h1, dens);
            if (K3.y > 0.5) keep *= 1.0 - smoothstep(0.25, 0.6, wear.r);
            if (uCrater.w > 0.5 && length(xz - uCrater.xy) < uCrater.z * 1.4) keep = 0.0;
            if (K3.w > 0.5) keep *= 1.0 - smoothstep(0.05, 0.4, wear.b);
            { vec2 dv = xz - uScatC; float dl = length(dv);
              if (dl > 40.0 && dot(dv, uScatView.xy) < (uScatView.z - K2.z / dl) * dl) keep = 0.0; }
            if (keep > 0.0) {
              if (K3.z < 0.5) keep *= 1.0 - smoothstep(0.08, 0.2, riverAt(xz));
              else if (K3.z < 1.5) keep *= smoothstep(0.25, 0.45, riverAt(xz));
              else if (K3.z > 2.5) { float rv = riverAt(xz), top = 0.31 + 0.35 * max(riverM(xz) - 0.25, 0.0); keep *= smoothstep(0.22, 0.3, rv) * (1.0 - smoothstep(top - 0.06, top, rv)); }
            }
            float gy = keep > 0.0 ? groundH(xz) - 0.04 : -1e4;
            keep *= 1.0 - smoothstep(-1.5, 0.0, gLakeDepth); // (nor in VERDANT's lakes)
            // (WHITEWATER's gorge: its river fills the floor bank to bank, at the floor + 1.4 m — the floor being where the land
            //  tile adds nothing, inside its box. Nothing grows in it: reeds stood mid-stream on the water, "grass growing out
            //  of the river", the blind critic, 2026-12-26.)
            #ifdef BIOME_FOREST
            if (uLandBox.w > 0.5) { vec2 lf = (xz - uLandBox.xy) / uLandBox.z; if (lf.x > 0.0 && lf.y > 0.0 && lf.x < uLandN.x - 1.0 && lf.y < uLandN.y - 1.0) keep *= smoothstep(1.4, 3.0, land1H(xz)); }
            #endif
            #ifdef BLACKI
            keep *= 1.0 - step(0.02, biLakeG(xz)); // (nor on BLACK ICE's clear ice)
            #endif
            #ifdef BI_FREE
            { vec2 bq = biLocalG(xz); if (bq.x > -1e8) keep *= 1.0 - step(0.02, biLakeG(bq)); }
            #endif
            #ifdef CROSS
            { float d0, w0; vec4 l0; crAddG(xz, d0, l0, w0); keep *= (1.0 - step(0.15, w0)) * (1.0 - step(0.3, l0.z)) * (K3.w > 0.5 ? (1.0 - step(0.2, l0.x + l0.y)) * step(320.0, crRouteDG(xz)) : 1.0); } // (nor on THE CROSSING's walls, fins or salt; nothing tall on its routes' floors)
            #endif
            #ifdef CR_FREE
            { float d0, w0; vec4 l0; vec2 rq = crLocalG(xz); crAddG(rq, d0, l0, w0); keep *= (1.0 - step(0.15, w0)) * (1.0 - step(0.3, l0.z)) * (K3.w > 0.5 ? (1.0 - step(0.2, l0.x + l0.y)) * step(320.0, crRouteDG(xz)) : 1.0); } // (nor on THE CROSSING's walls, fins or salt; nothing tall on its routes' floors)
            #endif
            #ifdef REENTRY
            keep *= 1.0 - step(0.05, reRunwayW(xz)); // (nor on RE-ENTRY's runway)
            #endif
            #ifdef FLOOD
            keep *= 1.0 - smoothstep(-0.05, 0.25, floodLevelG(xz.y) - gy); // (nor under the flood)
            #endif
            #ifdef LOSTC
            keep *= 1.0 - smoothstep(-0.05, 0.25, lcSwampLevelG(xz) - gy); // (nor in the swamp)
            #endif
            #ifdef LC_FREE
            keep *= 1.0 - smoothstep(-0.05, 0.25, lcSwampLevelG(lcLocalG(xz)) - gy);
            #endif
            #ifdef FF_FREE
            { vec2 fl = ffLocalG(xz); if (fl.x > -1e8) keep *= 1.0 - smoothstep(-0.05, 0.25, ffLevelG(fl.y) - gy); }
            #endif
            #ifdef CFOREST
            if (K4.z > 0.5) keep *= 1.0 - smoothstep(${(CF.ceil - 60).toFixed(1)}, ${(CF.ceil + 40).toFixed(1)}, gy); // (no ferns on the moor)
            #endif
            #ifdef GIANTS
            if (K4.w > 0.5) keep *= 1.0 - step(0.05, (smoothstep(${(GI.span[0] - 1200).toFixed(1)}, ${GI.span[0].toFixed(1)}, xz.y) * (1.0 - smoothstep(${GI.span[1].toFixed(1)}, ${(GI.span[1] + 1200).toFixed(1)}, xz.y)) * (1.0 - smoothstep(2200.0, 3000.0, abs(xz.x - giLineXG(xz.y))))));
            #endif
            #ifdef SULPH
            { float t = suTG(xz); keep *= step(gSuDepth, -0.3) * (K4.w > 0.5 ? step(1.05, t) : 1.0) * (1.0 - step(0.58, t) * step(t, 1.0) * step(xz.y, ${(SU.cz - 5000).toFixed(1)})); } // (none on the lakes or the stair; the basin's own kinds)
            #endif
            #ifdef SU_FREE
            keep *= step(1.05, suTG(suLocalG(xz)));
            #endif
            float scS = mix(K2.x, K2.y, fract(h1 * 13.7)) * keep * (1.0 + 0.7 * edge * (1.0 - K3.w));
            gl_FragColor = vec4(xz.x, keep > 0.0 ? gy : -1e4, xz.y, scS);
          }`,
      })
      this.placeMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
      this.placeMesh.frustumCulled = false
      this.placeScene.add(this.placeMesh)
    }
    const u = (this.placeMesh!.material as THREE.ShaderMaterial).uniforms
    for (let i = 0; i < N; i++) {
      const q = this.slots[i]
      u.uKA.value[i].copy(q.kU.uK1.value); u.uKB.value[i].copy(q.kU.uK2.value); u.uKC.value[i].copy(q.kU.uK3.value); u.uKD.value[i].copy(q.kU.uK4.value)
      // (Its reach this frame in cells — the field's radius or the near ring's, whichever is wider — and a margin.)
      const reach = Math.max(q.lod.radius.value, this.nearR.value) / q.lod.cell + 2
      u.uKG.value[i].set(q.grid, q.row, Math.min(q.grid / 2, reach), 0)
    }
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(this.placeRT)
    renderer.render(this.placeScene, this.placeCam)
    renderer.setRenderTarget(prev)
    renderer.autoClear = auto
  }

  /** Follow the camera; hidden in space and when the world fades out. */
  /**
   * `fx, fz`: the look direction on the ground; `cosHalf`: cos of the half view angle plus a margin.
   * Each instance outside that cone (and past ~40 m, so nothing vanishes beside you in a snap turn)
   * is collapsed in the vertex shader before the terrain lookup: per-instance view culling on the GPU.
   */
  private readonly lows: { g: THREE.InstancedBufferGeometry; full: THREE.BufferGeometry; low: THREE.BufferGeometry }[] = []
  private isLow = false
  /** LOW: the kinds that have a lighter shape draw it. */
  setLow(low: boolean): void {
    if (low === this.isLow) return
    this.isLow = low
    for (const l of this.lows) { const src = low ? l.low : l.full; for (const name of ['position', 'normal', 'color']) l.g.setAttribute(name, src.attributes[name]) }
    for (const e of this.envs) this.applyShape(e)
  }
  /** The kinds with a Sculta shape (src/envmodels.ts), and both of their shapes on each tier. */
  private readonly envs: { g: THREE.InstancedBufferGeometry; full: THREE.BufferGeometry; low: THREE.BufferGeometry; env: THREE.BufferGeometry; envLow: THREE.BufferGeometry }[] = []
  private applyShape(e: Scatter['envs'][number]): void {
    const src = ENV_ON.on ? (this.isLow ? e.envLow : e.env) : this.isLow ? e.low : e.full
    for (const name of ['position', 'normal', 'color']) e.g.setAttribute(name, src.attributes[name])
  }
  /** Tests (A/B on one page): the Sculta shapes on or off. */
  setEnv(on: boolean): void { ENV_ON.on = on; for (const e of this.envs) this.applyShape(e) }
  /** The quality tier's say: the field's reach (instances go as its square) and the refined near ring. */
  rangeK = 1
  nearOn = true
  update(cam: THREE.Vector3, visible: boolean, mach = 0, fx = 0, fz = 0, cosHalf = -2): void {
    SCATTER_T.value = performance.now() / 1000
    this.view.value.set(fx, fz, cosHalf)
    this.nearAdd.value = Math.max(0, mach - 1.5) * 4
    // The refined ring: ~70 m at rest, gone by Mach 5 (with the surface detail).
    const nr = NEAR_MAX * (1 - THREE.MathUtils.smoothstep(mach, 1.5, 5))
    this.nearR.value = nr > 4 && this.nearOn ? nr : 0
    for (const n of this.nears) { n.g.instanceCount = this.nearR.value > 0 ? n.m : 0; n.mesh.visible = this.nearR.value > 0; n.centre.value.set(cam.x, cam.z) }
    this.cam.value.set(cam.x, cam.z)
    const f = 1 - 0.45 * THREE.MathUtils.smoothstep(mach, 1.5, 6.5)
    // The view's slices (of 16 round you) it can reach, with a wide margin: see sectors() below.
    const mask = SCATTER_SLICES.on ? viewSlices(fx, fz, cosHalf) : ALL
    for (const l of this.lods) {
      const r = (l.fine ? l.R * f : l.R) * this.rangeK
      l.radius.value = r
      l.centre.value.set(cam.x, cam.z)
      // (Cells whose centres lie within r, plus a ring for the cell offset: π(r/cell + 1.5)².)
      const rc = Math.ceil(r / l.cell + 1.5)
      if (mask === ALL) { if (l.sec.mask !== ALL || l.sec.rc !== rc) { l.sec.restore(); l.sec.mask = ALL; l.sec.rc = rc } l.g.instanceCount = Math.min(l.n, Math.ceil(Math.PI * (r / l.cell + 1.5) ** 2)) }
      else if (mask !== l.sec.mask || rc !== l.sec.rc) { l.g.instanceCount = l.sec.fill(mask, rc); l.sec.mask = mask; l.sec.rc = rc }
    }
    this.on.value = visible ? 1 : 0
    this.group.visible = visible
  }
}

// ── Slices: the instances drawn only where they can be seen ──
// Each kind's grid draws every cell as an instance and its vertex shader collapses those outside the view cone
// (past ~40 m) — after running all of the prop's vertices. On a weak GPU (SwiftShader) that work, for the ~70% of cells
// behind and beside you, was most of the scatter's cost. So the cells are sorted into 16 slices round the camera (by
// distance within each) and only the slices the view can reach are drawn, plus every cell near you: exactly what the
// shader would have kept (its own test still runs on what is drawn), with a margin wider than the shader's. No
// instance that could show is left out. (aCell is a cell's offset: reordering the buffer moves nothing.)
const NS = 16, ALL = (1 << NS) - 1
/** The slices' switch (tests: off draws every cell, as before). */
export const SCATTER_SLICES = { on: true }
interface Sectors { mask: number; rc: number; fill(mask: number, rc: number): number; restore(): void }
function sectors(order: (readonly [number, number])[], cellM: number, attr: THREE.InstancedBufferAttribute): Sectors {
  const buf = attr.array as Float32Array, orig = buf.slice()
  // The ring kept whatever the view (the shader's 40 m, plus cells for the offset and a big prop's reach), and each
  // slice's cells beyond it, nearest first.
  const nearC = 40 / cellM + 2.5
  const near: number[] = [], nearD: number[] = []
  const slices: number[][] = Array.from({ length: NS }, () => []), sliceD: number[][] = Array.from({ length: NS }, () => [])
  for (const [x, z] of order) {
    const d = Math.hypot(x, z)
    if (d <= nearC) { near.push(x - 0.5, z - 0.5); nearD.push(d); continue }
    const a = Math.atan2(z, x), k = Math.min(NS - 1, Math.floor(((a + Math.PI) / (2 * Math.PI)) * NS))
    slices[k].push(x - 0.5, z - 0.5); sliceD[k].push(d)
  }
  return {
    mask: ALL, rc: -1,
    restore() { buf.set(orig); attr.needsUpdate = true },
    fill(mask: number, rc: number): number {
      let n = 0
      const put = (src: number[], ds: number[]) => { for (let i = 0; i < ds.length && ds[i] <= rc; i++) { buf[n * 2] = src[i * 2]; buf[n * 2 + 1] = src[i * 2 + 1]; n++ } }
      put(near, nearD)
      for (let k = 0; k < NS; k++) if (mask & (1 << k)) put(slices[k], sliceD[k])
      attr.needsUpdate = true
      return n
    },
  }
}
/** The slices (a bit mask of 16) the view cone (look (fx, fz), cos of its half-angle; −2: none) can reach, each widened
 *  by 15° — wider than the shader's own size margin past its 40 m ring — and its own half-width. */
function viewSlices(fx: number, fz: number, cosHalf: number): number {
  if (cosHalf <= -1) return ALL
  const half = Math.acos(Math.min(1, cosHalf)) + (15 * Math.PI) / 180 + Math.PI / NS
  if (half >= Math.PI) return ALL
  const th = Math.atan2(fz, fx)
  let m = 0
  for (let k = 0; k < NS; k++) {
    const mid = -Math.PI + ((k + 0.5) * 2 * Math.PI) / NS
    let d = mid - th
    d = Math.atan2(Math.sin(d), Math.cos(d))
    if (Math.abs(d) <= half) m |= 1 << k
  }
  return m
}
