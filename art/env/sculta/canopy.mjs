// MONSOON's canopy crowns in Sculta (the clustered crown2's layout pasted into src/world.ts as ENV_LUMPS, for the normals),
// merged into one shell by remeshing — no faces buried inside one another — and decimated twice: crown_hi (HIGH and up)
// and crown_lo (LOW). The game welds it (indexed: each vertex shaded once, not once per face that uses it) and gives
// each vertex its lump's own round normal, as the old crown's were. Run: node canopy.mjs → canopy.sculta.
//
// The old crown: seven icosahedra (420 vertices) or, on LOW, seven octahedra (168), plus a 36-vertex trunk — 2,000 of
// them drawn a frame, the largest cost of MONSOON's frame on a weak GPU.
import { f, P3, rng, writer, settle } from './envlib.mjs'

const W = writer('MONSOON canopy crown (crown_hi, crown_lo)')
const { emit } = W
const DEFS = ['def leaf(p) = p | mat("leaf", color=(0.1, 0.22, 0.07))']
DEFS.forEach((d) => emit(d))
emit('')

// Two crowns, lumps [scale, vertical squash, x, y, z] in the game's frame (y up).
// crown_hi / crown_lo: world.ts canopy()'s own seven (rng(91), the same seeded sequence) — CLOUD FOREST keeps these
// (squat and wide in the cloud, the clustered crown went to 'boxy hedge blocks and broccoli', the blind critic).
const r = rng(91), lumps = []
for (let k = 0; k < 7; k++) {
  const ring = k >= 1 && k <= 5
  const a = (k / 5) * 6.28 + r() * 0.5, d = ring ? 0.55 + r() * 0.2 : 0
  const sc = k === 0 ? 0.7 : ring ? 0.45 + r() * 0.12 : 0.5
  lumps.push([sc, ring ? 0.6 : 0.8, Math.cos(a) * d, k === 0 ? 0.1 : ring ? 0.0 + r() * 0.15 : 0.45, Math.sin(a) * d])
}
// crown2_hi / crown2_lo: an irregular cluster (pasted into world.ts as ENV_LUMPS, PRINT=1) — a core, seven masses at
// uneven angles, distances and heights, two tops off the middle and one hung under it for a rounded belly. (The seven
// above, a centre, an even ring of five squashed ones and a cap, read as 'stacked pagoda discs with flat bottoms and
// beak-like rims, flat-bottomed tiered umbrellas', round 16's critic.)
const r2 = rng(207), lumps2 = [[0.6, 0.85, 0, 0.05, 0]]
let ang = r2() * 6.28
for (let k = 0; k < 7; k++) {
  ang += 0.6 + r2() * 0.8
  const d = 0.3 + r2() * 0.45, y = -0.15 + r2() * 0.45, sc = 0.3 + r2() * 0.22, sy = 0.65 + r2() * 0.3
  lumps2.push([sc, sy, Math.cos(ang) * d, y, Math.sin(ang) * d])
}
for (let k = 0; k < 2; k++) { const b = r2() * 6.28, d = 0.15 + r2() * 0.25; lumps2.push([0.32 + r2() * 0.1, 0.8, Math.cos(b) * d, 0.38 + r2() * 0.12, Math.sin(b) * d]) }
lumps2.push([0.42, 0.7, (r2() - 0.5) * 0.2, -0.22, (r2() - 0.5) * 0.2])
// (×1.1 out: the old crown's ~1.3 reach, the canopy as closed as it was.)
for (const L of lumps2) { L[0] *= 1.1; L[2] *= 1.1; L[4] *= 1.1 }
// (Game (x, y, z) is Sculta (x, -z, y): its glTF export turns Z-up back into Y-up.)
const sphOf = (ls) => ls.map(([sc, sy, x, y, z]) => `sphere(1, segs=12) | scale(${f(sc)}, ${f(sc)}, ${f(sc * sy)}) | move(${f(x)}, ${f(-z)}, ${f(y)})`)
const crownOf = (ls) => { const sph = sphOf(ls); return (fc, k) => `leaf((${sph[0]})${sph.slice(1).map((s) => ` | add(${s})`).join('')} | remesh(voxel_size=${f(0.045 * (1 + 0.08 * (k % 3)))}) | decimate(faces=${fc}))` }
emit(`crown_hi__0 = ${settle(DEFS, 'crown_hi__0', crownOf(lumps), +(process.env.HI ?? 100))}`)
emit(`crown_lo__0 = ${settle(DEFS, 'crown_lo__0', crownOf(lumps), +(process.env.LO ?? 40))}`)
emit(`crown2_hi__0 = ${settle(DEFS, 'crown2_hi__0', crownOf(lumps2), +(process.env.HI ?? 100))}`)
emit(`crown2_lo__0 = ${settle(DEFS, 'crown2_lo__0', crownOf(lumps2), +(process.env.LO ?? 40))}`)
W.save(new URL('./canopy.sculta', import.meta.url).pathname)
// The lumps, for the game's normals (src/world.ts): printed to paste if the layout ever changes.
if (process.env.PRINT) console.log(JSON.stringify(lumps2.map((L) => L.map((v) => +v.toFixed(4)))))
