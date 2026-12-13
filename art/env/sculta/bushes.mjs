// The scatter's bushes in Sculta (VERDANT's bush and giantbush, MONSOON's bush, POLAR SHELF's shrub): knobbly lumps —
// each three spheres remeshed into one mass and decimated — gathered into a rounded clump, with a lighter LOW form.
// Unit size (about 1 across, 1 tall, base at 0); src/scatter.ts scales and colours each world's own.
// Run: node bushes.mjs → bushes.sculta (build.sh builds the GLB).
//
// The old bush was seven icosahedra (140 triangles; LOW seven octahedra, 56), passing through one another; close up, at
// rest, a refined twin at 16× (src/lod.ts). These are ~90 (LOW ~30), drawn as made close up.
import { f, P3, rng, writer, settle } from './envlib.mjs'

let px = 0
const W = writer('Scatter bushes (+ _low forms)')
const { emit } = W
const DEFS = ['def leaf(p) = p | mat("leaf", color=(0.4, 0.62, 0.26))']
DEFS.forEach((d) => emit(d))
emit('')

function bush(name, seed, { lumps = 4, faces = 22, R = 0.5, H = 1, spread = 0.42 } = {}) {
  const r = rng(seed)
  const mv = process.env.PREVIEW ? ` | move(${f(px++ * 2.4)}, 0, 0)` : ''
  const parts = [], low = []
  const a0 = r() * 6.28
  for (let k = 0; k < lumps; k++) {
    const top = k === lumps - 1
    const a = a0 + k * 2.39996, d = top ? 0.05 : spread * (0.75 + r() * 0.35)
    const rr = R * (top ? 0.95 : 0.78 + r() * 0.2)
    const c = [Math.cos(a) * d, Math.sin(a) * d, top ? H * 0.55 : H * (0.28 + r() * 0.12)]
    const sp = [0, 1, 2].map((j) => { const b = r() * 6.28; return `sphere(${f(rr * (j ? 0.7 : 0.85))}, segs=8, at=${P3([c[0] + (j ? Math.cos(b) * rr * 0.34 : 0), c[1] + (j ? Math.sin(b) * rr * 0.34 : 0), c[2] + (j ? (r() - 0.45) * rr * 0.3 : 0)])})` })
    const lump = (fc, kk) => `leaf(${sp[0]} | add(${sp[1]}) | add(${sp[2]}) | scale(1, 1, 0.82) | move(0, 0, ${f(c[2] * 0.18)}) | remesh(voxel_size=${f(rr * 0.13 * (1 + 0.1 * (kk % 3)))}) | decimate(faces=${fc})${mv})`
    parts.push(settle(DEFS, `${name}__l${k}`, lump, faces))
    if (k % 2 === 1 || top) low.push(settle(DEFS, `${name}_low__l${k}`, (fc, kk) => lump(fc, kk).replace(/sphere\(([0-9.]+)/, (m0, v) => `sphere(${f(+v * 1.2)}`), 14))
  }
  parts.forEach((e, k) => emit(`${name}__l${k} = ${e}`)); emit('')
  low.forEach((e, k) => emit(`${name}_low__l${k} = ${e}`)); emit('')
}

bush('bush_a', 11, { lumps: 4 })
bush('bush_b', 23, { lumps: 4, faces: 22, R: 0.5, spread: 0.5, H: 0.9 })
bush('bush_c', 37, { lumps: 4, faces: 22, R: 0.48, spread: 0.36, H: 1.15 })
W.save(new URL('./bushes.sculta', import.meta.url).pathname)
