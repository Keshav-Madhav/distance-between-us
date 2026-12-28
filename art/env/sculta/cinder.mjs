// CINDER's scatter in Sculta: a charred snag (charred), a vent's crusted rim (vent), a sulphur crust (sulphur), a cinder
// heap (heap). Run:
// node cinder.mjs → cinder.sculta (build.sh builds the GLB). Parts are named <prop>__<piece>; no booleans.
//
// The old ones: seven four-sided cylinders in a bundle (112 triangles), a torus (120), a squashed half-sphere (80). Every
// scatter cell's prop is paid for ~500 times a frame: a twig is a three-sided pyramid (4 triangles), the rim and crust
// remeshed lumps decimated.
import { f, P3, rng, writer, settle } from './envlib.mjs'

let px = 0
const W = writer('CINDER scatter — charred snag, vent rim, sulphur crust')
const { emit } = W
const DEFS = ['def char(p) = p | mat("char", color=(0.1, 0.09, 0.085))', 'def ash(p) = p | mat("ash", color=(0.3, 0.27, 0.25))', 'def crust(p) = p | mat("crust", color=(0.12, 0.1, 0.1))', 'def sul(p) = p | mat("sul", color=(0.74, 0.6, 0.2))', 'def clinker(p) = p | mat("clinker", color=(0.2, 0.14, 0.12))']
DEFS.push('def basalt(p) = p | mat("basalt", color=(0.2, 0.15, 0.13))')
DEFS.forEach((d) => emit(d))
emit('')
const add = (v, w) => [v[0] + w[0], v[1] + w[1], v[2] + w[2]]
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k]
const dirOf = (az, lean) => [Math.cos(az) * Math.sin(lean), Math.sin(az) * Math.sin(lean), Math.cos(lean)]
function spike(a, d, L, r0, segs = 3) {
  const lean = Math.acos(Math.max(-1, Math.min(1, d[2]))) * 180 / Math.PI, az = Math.atan2(d[1], d[0]) * 180 / Math.PI
  return `cone(${f(r0)}, 0, ${f(L)}, segs=${segs}, rot=(0, ${f(lean)}, ${f(az)}), at=${P3(add(a, mul(d, L / 2)))})`
}
const mv = () => (process.env.PREVIEW ? ` | move(${f(px++ * 2.6)}, 0, 0)` : '')

/** A charred snag: a burnt trunk leaning a little, broken off, its stubs of branches; a couple of fallen sticks at its foot,
 *  their broken ends ash-grey. (The old bundle of seven equal rods read as a sheaf, not something that was a tree.) */
function snag(name, seed) {
  const r = rng(seed), out = [], m = mv()
  const lean = 0.12 + r() * 0.12, az = r() * 6.28, H = 1.75
  const d = dirOf(az, lean)
  // (Critics, round 1: thin poles at range — the trunk half again as thick.)
  out.push(['char', `cone(0.125, 0.045, ${f(H)}, segs=4, rot=(0, ${f(lean * 57.3)}, ${f(az * 57.3)}), at=${P3(mul(d, H / 2 - 0.04))})`])
  out.push(['ash', spike(mul(d, H - 0.05), dirOf(az + 0.5, lean + 0.2), 0.12, 0.03)])
  for (let k = 0; k < 5; k++) {
    const t = 0.38 + k * 0.11 + r() * 0.05, b0 = mul(d, H * t), ba = az + k * 2.4 + (r() - 0.5) * 0.6
    out.push(['char', spike(b0, dirOf(ba, 0.7 + r() * 0.5), H * (0.18 + r() * 0.16) * (1 - t * 0.4), 0.042)])
  }
  for (let k = 0; k < 2; k++) {
    const a = r() * 6.28, L = 0.7 + r() * 0.4, s = [Math.cos(a + 1.6) * 0.25, Math.sin(a + 1.6) * 0.25, 0.02]
    out.push(['char', spike(s, dirOf(a, 1.48), L, 0.045)])
  }
  out.forEach(([mt, e], i) => emit(`${name}__${i} = ${mt}(${e}${m})`))
  emit('')
}

/** A vent's rim: crusted lumps round the mouth (the glow is its own kind, a 0.7 m disc: kept clear), a few spatter
 *  blobs flung out. (The old ring was a smooth torus — a tyre on the ground.) */
function rim(name, seed, { n = 7, faces = 10 } = {}) {
  const r = rng(seed), m = mv(), parts = []
  for (let k = 0; k < n; k++) {
    const a = (k / n) * 6.28 + (r() - 0.5) * 0.5, R = 0.98 + r() * 0.1, s = 0.3 + r() * 0.12, h = 0.16 + r() * 0.1
    const c = [Math.cos(a) * R, Math.sin(a) * R, h * 0.25]
    const sp = [0, 1].map((j) => `sphere(${f(s * (j ? 0.7 : 1))}, segs=8, at=${P3(add(c, j ? [Math.cos(a + 1.2) * s * 0.6, Math.sin(a + 1.2) * s * 0.6, 0] : [0, 0, 0]))})`)
    const e = settle(DEFS, `${name}__${k}`, (fc, kk) => `crust(${sp[0]} | add(${sp[1]}) | scale(1, 1, ${f(h / s)}) | move(0, 0, ${f(-h * 0.2)}) | remesh(voxel_size=${f(s * 0.22 * (1 + 0.1 * (kk % 3)))}) | decimate(faces=${fc})${m})`, faces)
    parts.push(e)
  }
  parts.forEach((e, i) => emit(`${name}__${i} = ${e}`))
  emit('')
}

/** A sulphur crust: a low heap of yellow blisters, one shell, about 1.8 by 1.3 m and 0.14 tall as the old one. */
function crustProp(name, seed, faces = 30) {
  const r = rng(seed), m = mv(), sp = []
  for (let k = 0; k < 6; k++) {
    const a = k * 2.39996 + r() * 0.4, d = k ? 0.32 + r() * 0.3 : 0, s = (k ? 0.36 : 0.5) + r() * 0.12
    sp.push(`sphere(${f(s)}, segs=8, at=${P3([Math.cos(a) * d * 0.9, Math.sin(a) * d * 0.65, 0])})`)
  }
  const e = settle(DEFS, `${name}__0`, (fc, kk) => `sul(${sp[0]}${sp.slice(1).map((x) => ` | add(${x})`).join('')} | scale(1, 0.75, 0.2) | remesh(voxel_size=${f(0.05 * (1 + 0.1 * (kk % 3)))}) | bisect(normal=(0, 0, 1), offset=0, clear_inner=true) | decimate(faces=${fc})${m})`, faces)
  emit(`${name}__0 = ${e}`); emit('')
}

/** A cinder heap: a slumped pile of clinker — a main mound and lobes slid off it, one shell, about 1.9 × 1.6 across and
 *  0.42 tall as the old one (an icosahedron pushed about: 80 triangles). */
function heap(name, seed, faces = 40) {
  const r = rng(seed), m = mv(), sp = []
  for (let k = 0; k < 5; k++) {
    const a = k * 2.39996 + r() * 0.5, d = k ? 0.42 + r() * 0.25 : 0, s = k ? 0.42 + r() * 0.16 : 0.72
    sp.push(`sphere(${f(s)}, segs=8, at=${P3([Math.cos(a) * d, Math.sin(a) * d * 0.85, 0])})`)
  }
  const e = settle(DEFS, `${name}__0`, (fc, kk) => `clinker(${sp[0]}${sp.slice(1).map((x) => ` | add(${x})`).join('')} | scale(0.95, 0.8, 0.55) | remesh(voxel_size=${f(0.08 * (1 + 0.1 * (kk % 3)))}) | bisect(normal=(0, 0, 1), offset=-0.02, clear_inner=true) | decimate(faces=${fc})${m})`, faces)
  emit(`${name}__0 = ${e}`); emit('')
}

snag('charred_a', 61)
rim('vent_a', 71)
crustProp('sulphur_a', 81)
heap('heap_a', 91)

/** A volcanic spire: a stack of tilted blocky lumps narrowing up ~3 m, broken off at the top into a couple of jagged
 *  shards, a chunk fallen at its foot — one faceted shell (coarse remesh). (The procedural one, a sphere pushed about,
 *  read as 'identical black cones like traffic cones', 'smooth draped blobs' — round 18's critic.) */
function spireS(name, seed, faces = 120) {
  const r = rng(seed), parts = []
  let ox = 0, oy = 0
  for (let k = 0; k < 5; k++) {
    const t = k / 4, s = 1.05 * (1 - 0.6 * t) * (0.85 + 0.3 * r())
    ox += (r() - 0.5) * 0.25; oy += (r() - 0.5) * 0.25
    parts.push(`sphere(1, segs=6) | scale(${f(s)}, ${f(s * (0.75 + 0.3 * r()))}, 0.75) | rotate(${f((r() - 0.5) * 20)}, ${f((r() - 0.5) * 20)}, ${f(r() * 180)}) | move(${f(ox)}, ${f(oy)}, ${f(t * 3.0)})`)
  }
  parts.push(spike([ox, oy, 2.9], dirOf(r() * 6.28, 0.25), 1.1, 0.35, 4))
  parts.push(spike([ox + 0.2, oy - 0.1, 2.6], dirOf(r() * 6.28, 0.45), 0.8, 0.3, 4))
  parts.push(`sphere(1, segs=5) | scale(0.6, 0.5, 0.35) | move(0.95, 0.4, 0.2)`)
  const e = settle(DEFS, `${name}__0`, (fc, kk) => `basalt(${parts[0]}${parts.slice(1).map((x) => ` | add(${x})`).join('')} | remesh(voxel_size=${f(0.12 * (1 + 0.1 * (kk % 3)))}) | decimate(faces=${fc}))`, faces)
  emit(`${name}__0 = ${e}`); emit('')
}
spireS('spire_a', 103)
W.save(new URL('./cinder.sculta', import.meta.url).pathname)
