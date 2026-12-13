// Helpers for the environment props' Sculta generators (art/env/sculta/<set>.mjs → <set>.sculta → build.sh → GLB).
// Models are written in Sculta's Z-up frame (x, y ground, z up; base on z = 0); the glTF export turns them Y-up, as the
// game wants. Each prop is a named part; its material names are the game's material keys (src/envmodels.ts: leaf, wood,
// bark, rock…), so one GLB carries a world's whole set.
import fs from 'node:fs'

export const f = (v) => { const s = (+v).toFixed(4).replace(/0+$/, '').replace(/\.$/, ''); return s === '-0' ? '0' : s }
export const P3 = (p) => `(${f(p[0])}, ${f(p[1])}, ${f(p[2])})`
/** A seeded random stream (mulberry32): the same props every build. */
export function rng(seed) {
  let a = seed >>> 0
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** A Sculta source being written: emit lines, then save. */
export function writer(title) {
  const out = [`# ${title} (generated: edit the .mjs, not this file)`, '']
  return {
    emit: (s = '') => out.push(s),
    save: (file) => fs.writeFileSync(file, out.join('\n') + '\n'),
  }
}
/** Union of a list of Sculta expressions (left to right). */
export const union = (xs) => xs.length === 1 ? xs[0] : `${xs[0]} | ${xs.slice(1).map((x) => `add(${x})`).join(' | ')}`
/** A tapered three-sided stick from a to b (a cone turned onto the segment): 8 triangles. */
export function stick(a, b, r0, r1, segs = 3) {
  const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], L = Math.hypot(...d)
  const lean = Math.acos(Math.max(-1, Math.min(1, d[2] / L))) * 180 / Math.PI, az = Math.atan2(d[1], d[0]) * 180 / Math.PI
  return `cone(${f(r0)}, ${f(r1)}, ${f(L)}, segs=${segs}, rot=(0, ${f(lean)}, ${f(az)}), at=${P3([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2])})`
}
/** Sculta's decimation can leave a shell passing through itself, which --strict refuses: try face targets from `faces`
 *  up (and voxel sizes) until the part builds clean on its own, and return that expression. `make(faces)` → expression. */
import { execFileSync } from 'node:child_process'
import os from 'node:os'
import path from 'node:path'
export function settle(defs, name, make, faces, tries = 12) {
  const tmp = path.join(os.tmpdir(), `envsettle-${process.pid}.sculta`)
  for (let k = 0; k < tries; k++) {
    const fc = faces + k * 3
    const src = `${defs.join('\n')}\n${name} = ${make(fc, k)}\n`
    fs.writeFileSync(tmp, src)
    let out = ''
    try { out = execFileSync('sculta', ['eval', '--strict', '--out', tmp.replace('.sculta', '.glb'), tmp], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }) } catch (e) { out = String(e.stdout ?? '') + String(e.stderr ?? '') }
    if (/^OK/m.test(out) && !/^ERR/m.test(out)) return make(fc, k)
  }
  throw new Error(`${name}: no clean decimation near ${faces} faces`)
}
