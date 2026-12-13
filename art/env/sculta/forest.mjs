// VERDANT's trees in Sculta: pines, broadleaf trees and redwoods, each in seeded variants with two lighter forms (_mid:
// LOW's near form, _lo: the far one). src/forest.ts builds its groves, giants and the domes' crowns from them (the same
// places, sizes and collision as before). Run: node forest.mjs → forest.sculta (build.sh builds the GLB).
//
// Each tree is modelled at unit size, as forest.ts's tree() sizes its trees: base at 0, height 1, radius 1 (a pine's
// lowest tier, a broadleaf's crown, a redwood's crown is 0.55 of it as before). Pieces carry `bark` or `leaf` (the
// shader's aCrev mask: 0.5 bark, 1 foliage). No booleans: each piece is its own part (a union splits faces).
//
// Triangles: the old pine was 84 (a 7-sided trunk and four 7-sided cones, each with a fanned base), and close up it was
// drawn refined at 16× (src/lod.ts). These are 56-84 at full detail, drawn as they are close up, with hand-made
// lighter forms instead of the simplifier's.
import { f, P3, rng, writer, settle } from './envlib.mjs'

let px = 0
const W = writer('VERDANT trees — pines, broadleaf, redwoods (+ _mid, _lo forms)')
const { emit } = W
const DEFS = ['def bark(p) = p | mat("bark", color=(0.3, 0.2, 0.13))', 'def leaf(p) = p | mat("leaf", color=(0.16, 0.3, 0.1))']
DEFS.forEach((d) => emit(d))
emit('')

const deg = (a) => a * 180 / Math.PI
/** A cone standing on z0 (base radius r0, top r1, height h, `segs` sides), turned `rz`° and tipped by (tx, ty)°. */
const cone = (r0, r1, h, segs, z0, { x = 0, y = 0, rz = 0, tx = 0, ty = 0 } = {}) => `cone(${f(r0)}, ${f(r1)}, ${f(h)}, segs=${segs}, rot=(${f(tx)}, ${f(ty)}, ${f(rz)}), at=${P3([x, y, z0 + h / 2])})`
const spikeTo = (a, b, r0) => {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d)
  return `cone(${f(r0)}, 0, ${f(L)}, segs=3, rot=(0, ${f(deg(Math.acos(d[2] / L)))}, ${f(deg(Math.atan2(d[1], d[0])))}), at=${P3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])})`
}
function emitProp(name, pieces) {
  const mv = process.env.PREVIEW ? ` | move(${f((px % 9) * 2.6)}, ${f(Math.floor(px / 9) * 2.6)}, 0)` : ''
  px++
  pieces.forEach(([m, e], i) => emit(`${name}__${i} = ${m}(${e}${mv})`))
  emit('')
}

/** A conifer: tiers of six-sided pyramids, each turned half a side from the last (the hems interleave, a fir's ragged
 *  outline), narrowing faster toward a leader spike; a short tapered trunk under them. */
function pine(name, seed, { tiers = 5, segs = 6, base = 0.16, top = 0.7, width = 1, taper = 0.55, th = 0.32, trunk = 0.085 } = {}) {
  const r = rng(seed), out = []
  out.push(['bark', cone(trunk, trunk * 0.35, base + th * 0.8, 4, -0.04, { rz: r() * 90 })])
  for (let k = 0; k < tiers; k++) {
    const u = k / (tiers - 1)
    // (Critics, round 1: tiers like stacked lampshades — uneven widths and gaps now.)
    const rr = width * (1 - taper * Math.pow(u, 0.85)) * (0.86 + r() * 0.24)
    const z = base + (top - base) * Math.min(1, Math.max(0, u + (k && k < tiers - 1 ? (r() - 0.5) * 0.12 : 0)))
    out.push(['leaf', cone(rr, 0, th * (1 - 0.15 * u) * (0.95 + r() * 0.1), segs, z, { rz: (k * 180) / segs + r() * 12, x: (r() - 0.5) * 0.05, y: (r() - 0.5) * 0.05, tx: (r() - 0.5) * 6, ty: (r() - 0.5) * 6 })])
  }
  out.push(['leaf', cone(width * 0.11, 0, 0.2, 4, top + th * 0.62, { rz: r() * 90 })])
  emitProp(name, out)
  // LOW's near form: three five-sided tiers; the far form two four-sided ones (no trunk: under the crown it is a sliver).
  emitProp(name + '_mid', [['bark', cone(trunk, 0, base + th, 3, -0.04)], ...[0, 1, 2].map((k) => ['leaf', cone(width * (1 - taper * 0.9 * (k / 2)), 0, th * 1.25, 5, base + (top - base + 0.05) * (k / 2) * 0.95, { rz: k * 36 })])])
  emitProp(name + '_lo', [0, 1].map((k) => ['leaf', cone(width * (1 - taper * 0.75 * k) * 0.95, 0, (th + (top - base) * 0.55) * 1.02, 4, base + (top - base) * 0.62 * k, { rz: k * 45 })]))
}

/** A broadleaf: a crown of knobbly lumps on a trunk that forks into two or three limbs. */
function broad(name, seed, { lumps = 4, faces = 18, crownZ = 0.66, crownH = 0.36, spread = 1, trunk = 0.1 } = {}) {
  const r = rng(seed), out = []
  out.push(['bark', cone(trunk, trunk * 0.62, crownZ - 0.06, 5, -0.04, { rz: r() * 72 })])
  // (The random draws of round 1's free limbs, kept — its crowns won and are drawn from the same sequence; the limbs
  //  themselves now go to the lumps, below.)
  const limbs = 2 + Math.floor(r() * 2), a0 = r() * 6.28
  for (let k = 0; k < limbs; k++) { r(); r(); r() }
  // The crown: four or five separate lumps in loose storeys, each three spheres remeshed into one knobbly mass and
  // decimated. (Merged into one shell they read as a smooth green egg wherever a tall item stretched it — VERDANT's
  // trackside giants are 45–140 m tall on a 6–14 m radius; separate lumps stay a lumpy crown at any stretch.)
  const mvp = process.env.PREVIEW ? ` | move(${f((px % 9) * 2.6)}, ${f(Math.floor(px / 9) * 2.6)}, 0)` : ''
  const L = [], Lm = [], Ll = []
  for (let k = 0; k < lumps; k++) {
    // (Critics, round 1: a side lump with no branch under it floated — each is held by a limb from the trunk's fork.
    //  Round 2 tried them rounder and overlapping: they read as crystals and boulders, 2–7 — back to apart and flatter.)
    const u = k / (lumps - 1), a = a0 + k * 2.39996, d = spread * (k === lumps - 1 ? 0.06 : 0.36 - 0.14 * u + r() * 0.1)
    const rr = spread * (0.5 - 0.18 * u) * (0.9 + r() * 0.2), c = [Math.cos(a) * d, Math.sin(a) * d, crownZ - crownH * 0.12 + crownH * 0.9 * u]
    if (k < lumps - 1) out.push(['bark', spikeTo([0, 0, crownZ - 0.24], [c[0] * 0.8, c[1] * 0.8, c[2] - rr * 0.2], trunk * 0.62)])
    const sp = [0, 1, 2].map((j) => { const b = r() * 6.28; return `sphere(${f(rr * (j ? 0.72 : 0.86))}, segs=8, at=${P3([c[0] + (j ? Math.cos(b) * rr * 0.32 : 0), c[1] + (j ? Math.sin(b) * rr * 0.32 : 0), c[2] + (j ? (r() - 0.4) * rr * 0.3 : 0)])})` })
    const lump = (fc, kk) => `leaf(${sp[0]} | add(${sp[1]}) | add(${sp[2]}) | scale(1, 1, ${f(crownH / 0.7)}) | move(0, 0, ${f(c[2] * (1 - crownH / 0.7))}) | remesh(voxel_size=${f(rr * 0.16 * (1 + 0.1 * (kk % 3)))}) | decimate(faces=${fc})${mvp})`
    L.push(settle(DEFS, `${name}__l${k}`, lump, faces))
    if (k % 2 === 0 || k === lumps - 1) Lm.push(settle(DEFS, `${name}_mid__l${k}`, lump, Math.max(8, Math.round(faces * 0.45))))
    if (k === 0 || k === lumps - 1) Ll.push(settle(DEFS, `${name}_lo__l${k}`, (fc, kk) => lump(fc, kk).replace(/sphere\(([0-9.]+)/, (m0, v) => `sphere(${f(+v * 1.25)}`), 8))
  }
  const at = px
  emitProp(name, out); L.forEach((e, k) => emit(`${name}__l${k} = ${e}`)); emit('')
  px = at; emitProp(name + '_mid', [['bark', cone(trunk, 0, crownZ, 3, -0.04)]]); Lm.forEach((e, k) => emit(`${name}_mid__l${k} = ${e}`)); emit('')
  px = at; emitProp(name + '_lo', []); Ll.forEach((e, k) => emit(`${name}_lo__l${k} = ${e}`)); emit('')
  px = at + 1
}

/** A redwood: a tall flared trunk, the crown bold tiers high up. (Critics, round 2: a slim spire of many small tiers read
 *  as a bottlebrush, 0–2 against the old — four bold tiers it is, as in round 1.) */
function redwood(name, seed, { tiers = 4, base = 0.42, top = 0.86, width = 0.55, trunk = 0.12 } = {}) {
  const r = rng(seed), out = []
  out.push(['bark', cone(trunk, trunk * 0.3, 0.92, 5, -0.04, { rz: r() * 72 })])
  out.push(['bark', cone(trunk * 1.7, trunk * 0.95, 0.07, 5, -0.04, { rz: r() * 72 })])
  for (let k = 0; k < tiers; k++) {
    const u = k / (tiers - 1)
    out.push(['leaf', cone(width * (1 - 0.5 * u) * (0.92 + r() * 0.12), 0, 0.24 * (1 - 0.15 * u), 6, base + (top - base) * u, { rz: k * 30 + r() * 10, x: (r() - 0.5) * 0.04, y: (r() - 0.5) * 0.04 })])
  }
  emitProp(name, out)
  emitProp(name + '_mid', [['bark', cone(trunk, 0, 0.9, 3, -0.04)], ['leaf', cone(width, 0, 0.36, 5, base)], ['leaf', cone(width * 0.65, 0, 0.36, 5, base + 0.28, { rz: 36 })]])
  emitProp(name + '_lo', [['bark', cone(trunk, 0, 0.6, 3, -0.04)], ['leaf', cone(width * 0.95, 0, 0.62, 4, base)]])
}

pine('pine_a', 101)
pine('pine_b', 202, { tiers: 6, segs: 5, width: 0.82, taper: 0.62, th: 0.28, top: 0.74 })
pine('pine_c', 303, { tiers: 4, width: 1.05, taper: 0.5, th: 0.36, base: 0.18, top: 0.66 })
pine('pine_d', 404, { tiers: 5, segs: 6, width: 0.92, taper: 0.6, th: 0.3, base: 0.2, top: 0.72 })
broad('broad_a', 404)
broad('broad_b', 505, { lumps: 4, crownZ: 0.68, crownH: 0.4, spread: 0.9 })
broad('broad_c', 606, { lumps: 5, crownZ: 0.62, crownH: 0.32, spread: 1.05, faces: 16 })
redwood('red_a', 707)
redwood('red_b', 808, { tiers: 5, base: 0.4, top: 0.9, width: 0.5 })
W.save(new URL('./forest.sculta', import.meta.url).pathname)
