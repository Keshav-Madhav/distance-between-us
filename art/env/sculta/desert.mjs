// RED MESA's foliage in Sculta: three dry scrubs (scrub, bigscrub, giantscrub each draw their own) — a tussock of stiff
// stems, a spiky rosette (agave), an ocotillo's whips; and a
// tumbleweed. Run: node desert.mjs → desert.sculta (build.sh builds the GLB). Parts are
// named <prop>__<piece>; each piece carries its material (src/envmodels.ts merges a prop's pieces per material).
//
// Triangle budget: the scatter draws every cell of its grid, so a prop's triangles are paid ~500 times a frame. The old
// scrub was 11 three-sided cylinders and a ball, 152 triangles. Here a twig is a three-sided pyramid (4 triangles) and a
// more stems for fewer triangles. (No booleans: each piece is its own part.)
import { f, P3, rng, writer, settle } from './envlib.mjs'

// PREVIEW=1: each prop moved along x (a row to look at); the game's build has every prop at the origin.
let px = 0
const W = writer('RED MESA foliage — three scrubs')
const { emit } = W
emit('def wood(p) = p | mat("wood", color=(0.52, 0.46, 0.33))')
emit('def leaf(p) = p | mat("leaf", color=(0.45, 0.47, 0.31))')
emit('def straw(p) = p | mat("straw", color=(0.6, 0.5, 0.32))')
// (Critics, round 1: the teal was the coldest, darkest value in the frame — warmer sage-olive, the outer leaves drying
//  to ochre as an agave's do; the ocotillo's pale straw was lost against the haze — olive stems.)
emit('def blade(p) = p | mat("blade", color=(0.47, 0.52, 0.33))')
emit('def dry(p) = p | mat("dry", color=(0.62, 0.5, 0.28))')
emit('def stem(p) = p | mat("stem", color=(0.42, 0.42, 0.28))')
// (The tumbleweed's tangled core: darker than any straw — pale, it read as 'a cabbage, a boulder' — the blind critic.)
emit('def tcore(p) = p | mat("tcore", color=(0.34, 0.26, 0.15))')
emit('')

const add = (v, w) => [v[0] + w[0], v[1] + w[1], v[2] + w[2]]
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k]
const dirOf = (az, lean) => [Math.cos(az) * Math.sin(lean), Math.sin(az) * Math.sin(lean), Math.cos(lean)]
/** A pyramid from a (base radius r0) to its point at a + d·L: Sculta's cone, centred, turned onto the segment. */
function spike(a, d, L, r0) {
  const lean = Math.acos(Math.max(-1, Math.min(1, d[2]))) * 180 / Math.PI, az = Math.atan2(d[1], d[0]) * 180 / Math.PI
  return `cone(${f(r0)}, 0, ${f(L)}, segs=3, rot=(0, ${f(lean)}, ${f(az)}), at=${P3(add(a, mul(d, L / 2)))})`
}

function emitProp(name, pieces) {
  const mv = process.env.PREVIEW ? ` | move(${f(px++ * 1.8)}, 0, 0)` : ''
  pieces.forEach(([m, e], i) => emit(`${name}__${i} = ${m}(${e}${mv})`))
  emit('')
}

/** A tussock (brittlebush, desert grass): many thin stiff stems fanning up from one root, short inside, long outside —
 *  straw and sage mixed. */
function tussock(name, seed, { n = 22, h = 0.62 } = {}) {
  const r = rng(seed), out = []
  for (let i = 0; i < n; i++) {
    const u = r()
    const az = i * 2.39996 + (r() - 0.5) * 0.5
    const ln = 0.08 + u * 0.75, L = h * (0.55 + 0.6 * (1 - u * 0.5)) * (0.8 + r() * 0.4)
    const root = [(r() - 0.5) * 0.08, (r() - 0.5) * 0.08, -0.03]
    out.push([r() < 0.4 ? 'wood' : 'leaf', spike(root, dirOf(az, ln), L, 0.018 + r() * 0.01)])
  }
  emitProp(name, out)
}

/** An ocotillo: long whip stems from a tight crown, splaying upward, a few forking near the top. */
function whips(name, seed, { n = 13, h = 0.66 } = {}) {
  const r = rng(seed), out = []
  for (let i = 0; i < n; i++) {
    const az = i * 2.39996 + (r() - 0.5) * 0.4, ln = 0.12 + r() * 0.42, L = h * (0.7 + r() * 0.45)
    const root = [(r() - 0.5) * 0.06, (r() - 0.5) * 0.06, -0.03], d = dirOf(az, ln)
    out.push(['stem', spike(root, d, L, 0.022 + r() * 0.008)])
    if (r() < 0.35) { const t = 0.55 + r() * 0.2, b0 = add(root, mul(d, L * t)); out.push(['stem', spike(b0, dirOf(az + (r() - 0.5) * 1.4, ln + 0.25), L * (0.3 + r() * 0.15), 0.014)]) }
  }
  emitProp(name, out)
}

/** A rosette (agave, yucca): stiff blade leaves from one crown, upright in the middle, splayed toward the ground outside. */
function rosette(name, seed, { n = 17, h = 0.6 } = {}) {
  const r = rng(seed), out = []
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1)
    const az = i * 2.39996 + (r() - 0.5) * 0.3
    const ln = 0.18 + u * 1.05 + (r() - 0.5) * 0.12, L = h * (0.75 + 0.35 * u) * (0.85 + r() * 0.3)
    out.push([u > 0.72 && r() < 0.7 ? 'dry' : 'blade', spike([0, 0, 0.02], dirOf(az, ln), L, 0.05 + 0.02 * u)])
  }
  emitProp(name, out)
}

/** A tumbleweed: a ball of thin twigs, each a chord between two points of its sphere (most pass near the middle, so the
 *  ball is dense inside — a few rings of wire read as a cage). 0.6 m across round (0, 0, 0.6), as the old one. */
// (Critics, round 1: chords anywhere across the ball read as a flat splay of planks — most of these stay in its outer
//  shell, 50–100° of arc apart, so the ball's round outline is drawn by them; thinner; a few cross the middle.)
function tumbleweed(name, seed, { n = 46, R = 0.58 } = {}) {
  const r = rng(seed), out = []
  const onSphere = () => { const z = r() * 2 - 1, a = r() * 6.28, q = Math.sqrt(1 - z * z); return [Math.cos(a) * q, Math.sin(a) * q, z] }
  for (let i = 0; i < n; i++) {
    const p = onSphere(), q = onSphere(), cos = p[0] * q[0] + p[1] * q[1] + p[2] * q[2]
    const inner = i % 6 === 0
    if (!inner && (cos > 0.64 || cos < -0.17)) { i--; continue }
    const a = [p[0] * R, p[1] * R, 0.6 + p[2] * R * 0.9], b = [q[0] * R, q[1] * R, 0.6 + q[2] * R * 0.9]
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d)
    out.push(['straw', spike(a, mul(d, 1 / L), L, 0.024 + r() * 0.012)])
  }
  // (A tangled core, darker, and twigs twice as thick: 46 of 1.3–2 cm went under a pixel at racing distance and crawled as
  //  'wire scribbles', 'see-through stand-ins' — rounds 6 and 7. A tumbleweed reads as a ball you can partly see into.)
  out.push(['tcore', `sphere(${f(R * 0.5)}, segs=6, at=${P3([0.04, -0.03, 0.6])})`])
  out.push(['tcore', `sphere(${f(R * 0.4)}, segs=6, at=${P3([-0.13, 0.1, 0.66])})`])
  emitProp(name, out)
}

tussock('scrub_a', 11, { n: 22 })
rosette('scrub_b', 23, { n: 17 })
whips('scrub_c', 37, { n: 14 })
tumbleweed('tumble', 53, { n: 30 })

// RED MESA's little hoodoo, sculpted: one eroded column — stacked lumps that narrow up it and wander off its axis, a neck
// pinched under a flat cap rock — merged into one shell (remesh) and decimated. Its bands are painted by height in the
// game (src/envmodels.ts scatterGeometry `bands`). (The procedural one stacked lathe-turned drums, each rim out of line
// with the next: 'turned, stacked lampshades', 'chess rooks' — round 18's critics.)
const DEFS_H = ['def sand(p) = p | mat("sand", color=(0.6, 0.25, 0.13))']
DEFS_H.forEach((d) => emit(d))
function hoodooS(name, seed, { H = 4.1, r0 = 1.25, faces = 160, cap = 0.92, capY = 0.78, capH = 0.4, tip = 0 } = {}) {
  const r = rng(seed), lumps = []
  const N = 7
  let ox = 0, oz = 0
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1)
    const rad = r0 * (1 - 0.5 * t) * (0.86 + 0.28 * r()) * (i === N - 1 ? 0.62 : 1)
    ox += (r() - 0.5) * 0.2; oz += (r() - 0.5) * 0.2
    // (Game (x, y, z) is Sculta (x, -z, y).)
    lumps.push(`sphere(1, segs=12) | scale(${f(rad)}, ${f(rad * (0.88 + 0.24 * r()))}, ${f((H / N) * 0.9)}) | move(${f(ox)}, ${f(-oz)}, ${f(t * H * 0.92)})`)
  }
  lumps.push(`sphere(1, segs=12) | scale(${f(r0 * cap)}, ${f(r0 * capY)}, ${f(capH)})${tip ? ` | rotate(${f(tip)}, 0, 0)` : ''} | move(${f(ox + 0.18)}, ${f(-oz + 0.05)}, ${f(H + 0.15)})`)
  const make = (fc, k) => `sand((${lumps[0]})${lumps.slice(1).map((q) => ` | add(${q})`).join('')} | remesh(voxel_size=${f(0.07 * (1 + 0.08 * (k % 3)))}) | decimate(faces=${fc}))`
  emit(`${name}__0 = ${settle(DEFS_H, name + '__0', make, faces)}`)
}
hoodooS('hoodoo_a', 71)
// (The other two, as the procedural ones were: a tall slim spire under a big overhanging cap, a squat broad stump with its
//  cap tipped — one shape everywhere read as 'one striped pillar stamped across the plain', round 13.)
hoodooS('hoodoo_b', 83, { H: 5.6, r0: 0.9, cap: 1.35, capY: 1.15, capH: 0.45 })
hoodooS('hoodoo_c', 97, { H: 2.4, r0: 1.7, cap: 0.85, capY: 0.72, capH: 0.38, tip: 12 })
W.save(new URL('./desert.sculta', import.meta.url).pathname)
