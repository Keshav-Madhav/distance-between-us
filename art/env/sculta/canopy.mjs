// MONSOON's canopy crown in Sculta: the same seven lumps as src/world.ts canopy() lays out (the same seeded sequence),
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

// world.ts canopy(): rng(91), seven lumps [scale, vertical squash, x, y, z] in the game's frame (y up).
const r = rng(91), lumps = []
for (let k = 0; k < 7; k++) {
  const ring = k >= 1 && k <= 5
  const a = (k / 5) * 6.28 + r() * 0.5, d = ring ? 0.55 + r() * 0.2 : 0
  const sc = k === 0 ? 0.7 : ring ? 0.45 + r() * 0.12 : 0.5
  lumps.push([sc, ring ? 0.6 : 0.8, Math.cos(a) * d, k === 0 ? 0.1 : ring ? 0.0 + r() * 0.15 : 0.45, Math.sin(a) * d])
}
// (Game (x, y, z) is Sculta (x, -z, y): its glTF export turns Z-up back into Y-up.)
const sph = lumps.map(([sc, sy, x, y, z]) => `sphere(1, segs=12) | scale(${f(sc)}, ${f(sc)}, ${f(sc * sy)}) | move(${f(x)}, ${f(-z)}, ${f(y)})`)
const crown = (fc, k) => `leaf((${sph[0]})${sph.slice(1).map((s) => ` | add(${s})`).join('')} | remesh(voxel_size=${f(0.045 * (1 + 0.08 * (k % 3)))}) | decimate(faces=${fc}))`
emit(`crown_hi__0 = ${settle(DEFS, 'crown_hi__0', crown, +(process.env.HI ?? 100))}`)
emit(`crown_lo__0 = ${settle(DEFS, 'crown_lo__0', crown, +(process.env.LO ?? 40))}`)
W.save(new URL('./canopy.sculta', import.meta.url).pathname)
// The lumps, for the game's normals (src/world.ts): printed to paste if the layout ever changes.
if (process.env.PRINT) console.log(JSON.stringify(lumps))
