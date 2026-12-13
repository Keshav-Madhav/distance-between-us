// The scatter's decorative stones in Sculta (pure decoration — the scatter never collides): pebble (RED MESA, CINDER),
// rock (RED MESA's low rocks, CINDER's pumice) and boulder (a mountain's fallen boulders). Run: node rocks.mjs →
// rocks.sculta (build.sh builds the GLB).
//
// Each is two or three overlapping stones remeshed into one, cut flat underneath so it sits on the ground instead of
// burying half of itself, and decimated: pebble 14 triangles (the old icosahedron 20), rock 24 (the old dodecahedron 36),
// boulder 28 (an icosahedron, 20 — it was a plain one; now a cut, chunkier stone). Modelled at the old ones' sizes, in
// the game's frame: x across, y up, z along — game (x, y, z) is Sculta (x, −z, y).
import { f, rng, writer, settle } from './envlib.mjs'

let px = 0
const W = writer('Scatter stones — pebble, rock, boulder')
const { emit } = W
const DEFS = ['def stone(p) = p | mat("stone", color=(0.6, 0.6, 0.6))']
DEFS.forEach((d) => emit(d))
emit('')
const mv = () => (process.env.PREVIEW ? ` | move(${f(px++ * 2.4)}, 0, 0)` : '')

/** A stone of `n` lumps inside an ellipsoid sx × sz (across) × sy (up), its base cut flat at y = cut. */
function stone(name, seed, { sx, sy, sz, y0, cut, n = 3, faces }) {
  const r = rng(seed), m = mv(), sp = []
  for (let k = 0; k < n; k++) {
    const a = r() * 6.28, d = k ? 0.35 + r() * 0.2 : 0, s = k ? 0.62 + r() * 0.15 : 0.85
    sp.push(`sphere(${f(s)}, segs=8, at=(${f(Math.cos(a) * d)}, ${f(Math.sin(a) * d)}, ${f(k ? (r() - 0.5) * 0.3 : 0)}))`)
  }
  const e = settle(DEFS, `${name}__0`, (fc, kk) => `stone(${sp[0]}${sp.slice(1).map((x) => ` | add(${x})`).join('')} | scale(${f(sx)}, ${f(sz)}, ${f(sy)}) | move(0, 0, ${f(y0)}) | remesh(voxel_size=${f(Math.min(sx, sy, sz) * 0.16 * (1 + 0.1 * (kk % 3)))}) | bisect(normal=(0, 0, 1), offset=${f(cut)}, clear_inner=true) | decimate(faces=${fc})${m})`, faces)
  emit(`${name}__0 = ${e}`); emit('')
}
// (The old pebble: an icosahedron 0.64 × 0.52 across, −0.1 to 0.22 up; the rock a dodecahedron 1.8 × 1.4, −0.26 to 0.5;
//  the boulder 1.6 × 1.4, −0.25 to 0.85.)
stone('pebble_a', 11, { sx: 0.3, sy: 0.17, sz: 0.25, y0: 0.05, cut: -0.04, n: 2, faces: 14 })
stone('rock_a', 23, { sx: 0.82, sy: 0.4, sz: 0.66, y0: 0.1, cut: -0.08, n: 3, faces: 24 })
stone('boulder_a', 37, { sx: 0.74, sy: 0.6, sz: 0.66, y0: 0.28, cut: -0.1, n: 3, faces: 28 })
W.save(new URL('./rocks.sculta', import.meta.url).pathname)
