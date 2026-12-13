// POLAR SHELF's snowman in Sculta: three rolled balls (decimated, a little lumpy, the joints sunk into each other), coal
// eyes and buttons, a carrot nose, stick arms and a hat. Run: node polar.mjs → polar.sculta (build.sh builds the GLB).
//
// The old one was three smooth 10×7 spheres, a cone and a 10-sided hat: 412 triangles, and no face but a nose.
import { f, P3, rng, writer, settle } from './envlib.mjs'

const W = writer('POLAR SHELF snowman')
const { emit } = W
const DEFS = ['def snow(p) = p | mat("snow", color=(0.95, 0.96, 1.0))', 'def carrot(p) = p | mat("carrot", color=(1.0, 0.45, 0.1))', 'def coal(p) = p | mat("coal", color=(0.12, 0.12, 0.14))', 'def wood(p) = p | mat("wood", color=(0.36, 0.26, 0.16))']
DEFS.forEach((d) => emit(d))
emit('')
const add = (v, w) => [v[0] + w[0], v[1] + w[1], v[2] + w[2]]
const mul = (v, k) => [v[0] * k, v[1] * k, v[2] * k]
function spike(a, d, L, r0, segs = 3) {
  const n = Math.hypot(...d), u = mul(d, 1 / n)
  const lean = Math.acos(Math.max(-1, Math.min(1, u[2]))) * 180 / Math.PI, az = Math.atan2(u[1], u[0]) * 180 / Math.PI
  return `cone(${f(r0)}, 0, ${f(L)}, segs=${segs}, rot=(0, ${f(lean)}, ${f(az)}), at=${P3(add(a, mul(u, L / 2)))})`
}
// Sculta is Z-up; the game's front (+z) is Sculta's −y (the glTF export turns Z-up into Y-up).
const r = rng(91), parts = []
const balls = [[0.55, 0.45], [0.4, 1.12], [0.28, 1.6]]
balls.forEach(([R, z], k) => parts.push(['snow', settle(DEFS, `snowman__b${k}`, (fc, kk) => `snow(sphere(${f(R)}, segs=10, at=(0, 0, ${f(z)})) | add(sphere(${f(R * 0.55)}, segs=8, at=${P3([R * 0.35, R * 0.2, z + R * 0.2])})) | remesh(voxel_size=${f(R * 0.14 * (1 + 0.1 * (kk % 3)))}) | decimate(faces=${fc}))`, [40, 34, 28][k])]))
// The face looks out along the game's +z (Sculta −y).
parts.push(['carrot', spike([0, -0.25, 1.62], [0, -1, -0.08], 0.3, 0.055, 4)])
// (Critics: eyes and buttons stood out of the outline in profile, like thorns — set half into the snow.)
for (const s of [-1, 1]) parts.push(['coal', spike([s * 0.1, -0.215, 1.71], [0, -1, 0], 0.045, 0.03, 3)])
for (const z of [1.02, 1.16, 1.3]) parts.push(['coal', spike([0, -0.335 - (z - 1.16) ** 2, z], [0, -1, 0], 0.045, 0.035, 3)])
// Stick arms out of the middle ball, each with a twig.
for (const s of [-1, 1]) {
  // (Out to the sides and only a little up: rising, an arm crossed the face from three-quarters — the critics.)
  const a = [s * 0.32, 0, 1.2], d = [s, 0.1 * r(), 0.22 + r() * 0.12]
  parts.push(['wood', spike(a, d, 0.62, 0.035)])
  const n = Math.hypot(...d), tip = add(a, mul(d, 0.42 / n))
  parts.push(['wood', spike(tip, [s * 0.6, -0.2, 0.9], 0.2, 0.02)])
}
// A battered hat: crown and brim.
parts.push(['coal', `cone(0.21, 0.19, 0.3, segs=7, at=(0, 0, ${f(1.98)}))`])
parts.push(['coal', `cone(0.3, 0.3, 0.035, segs=7, at=(0, 0, ${f(1.84)}))`])
parts.forEach(([mt, e], i) => emit(`snowman__${i} = ${e.startsWith(mt + '(') ? e : `${mt}(${e})`}`))
emit('')

/** Snow mounds and drifts: wind-laid heaps — a long back, a rounder head where the snow piled against something, one shell.
 *  1.6 × 1.2 across and 0.84 tall as the old one (a lumpy half-sphere, 132 triangles); the mountain's flatter. */
function drift(name, seed, { h = 0.84, faces = 100 } = {}) {
  const sp = [], r = rng(seed)
  for (let k = 0; k < 4; k++) {
    const x = -0.75 + k * 0.5 + (r() - 0.5) * 0.15, s = [0.62, 0.78, 0.86, 0.7][k] * (0.92 + r() * 0.16)
    sp.push(`sphere(${f(s)}, segs=10, at=(${f(x)}, ${f((r() - 0.5) * 0.3)}, 0))`)
  }
  const e = settle(DEFS, `${name}__0`, (fc, kk) => `snow(${sp[0]}${sp.slice(1).map((x) => ` | add(${x})`).join('')} | scale(1.05, 1.05, ${f(h / 0.86)}) | remesh(voxel_size=${f(0.05 * (1 + 0.1 * (kk % 3)))}) | bisect(normal=(0, 0, 1), offset=0, clear_inner=true) | decimate(faces=${fc}))`, faces)
  emit(`${name}__0 = ${e}`); emit('')
}
drift('mound_a', 31)
drift('mound_flat', 43, { h: 0.6 })
W.save(new URL('./polar.sculta', import.meta.url).pathname)
