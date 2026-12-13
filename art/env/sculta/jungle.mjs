// MONSOON's foliage lumps in Sculta: the knobbly masses src/jungle.ts builds its canopy trees' and emergents' crowns from,
// in place of the round icosahedra (80 triangles; the 20-triangle ones, undergrowth and ledges, are kept). Each is
// three spheres remeshed into one irregular mass and decimated; unit radius round the origin, as the icosahedra were, so
// they slot into the same places and sizes. Run: node jungle.mjs → jungle.sculta (build.sh builds the GLB).
import { f, P3, rng, writer, settle } from './envlib.mjs'

let px = 0
const W = writer('MONSOON foliage lumps')
const { emit } = W
const DEFS = ['def leaf(p) = p | mat("leaf", color=(0.08, 0.18, 0.06))']
DEFS.forEach((d) => emit(d))
emit('')

function lump(name, seed, faces) {
  const r = rng(seed), mv = process.env.PREVIEW ? ` | move(${f(px++ * 2.6)}, 0, 0)` : ''
  const sp = [`sphere(0.9, segs=10, at=(0, 0, 0))`]
  // (Knobs only round the sides and the top: a knob below the middle, squashed flat as an emergent's crown lumps are, hung
  //  under the canopy as a thin dark plank — the critic, round 1.)
  // (Round 1: decimated to 24 faces they came out angular, and squashed flat — as crowns and undergrowth squash them — they
  //  read as slate slabs with lens tips. Now one dominant round mass with low knobs, 40 faces: still half the round
  //  icosahedron's 80.)
  for (let j = 0; j < 3; j++) { const a = r() * 6.28, e = r() * 0.6, d = 0.34 + r() * 0.08; sp.push(`sphere(${f(0.42 + r() * 0.08)}, segs=8, at=${P3([Math.cos(a) * Math.cos(e) * d, Math.sin(a) * Math.cos(e) * d, Math.sin(e) * d * 0.7])})`) }
  const e = settle(DEFS, name + '__0', (fc, k) => `leaf(${sp[0]}${sp.slice(1).map((x) => ` | add(${x})`).join('')} | remesh(voxel_size=${f(0.09 * (1 + 0.1 * (k % 3)))}) | decimate(faces=${fc})${mv})`, faces)
  emit(`${name}__0 = ${e}`); emit('')
}
for (let i = 0; i < 4; i++) lump(`jlump_${'abcd'[i]}`, 31 + i * 17, 40)
W.save(new URL('./jungle.sculta', import.meta.url).pathname)
