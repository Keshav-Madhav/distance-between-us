// Ship-building helpers that EMIT Sculta-Pipe code (art/ships/lib.py, ported). Everything is modelled in
// the GAME frame (x right, y up, z forward, nose +z) and each part ends in `| G()` = rot(90,0,0), which
// maps it to Sculta's Z-up frame; Sculta's glTF export maps Z-up back to Y-up, so the GLB comes out in
// the game frame exactly like the Blender export (lib.py's G() + export_yup).
//
// Sculta facts this works around (sculta 0.4.6):
//  * loft() resamples every section uniformly by arc length (segs points, starting at the first point),
//    so a creased section keeps only corners that land on a sample. A section that is symmetric in arc
//    length (a "lens": one half + its mirror) keeps its two end corners exactly. The chined hulls are
//    built as two lenses (upper half + mirror, lower half + mirror) each intersected with the half-space
//    above / below the chine line (an extrude2d whose edge runs exactly through the chine vertices).
//  * Every primitive is a closed solid (no open surfaces): open lathes become closed meridians.
//  * sheet() keeps every point exactly (but is a thin two-sided shell): used where a section has many
//    creases (the gondola).
import fs from 'node:fs'

export const D = 180 / Math.PI
export const f = (v) => { const s = (+v).toFixed(5).replace(/0+$/, '').replace(/\.$/, ''); return s === '-0' ? '0' : s }
export const P2 = (p) => `(${f(p[0])}, ${f(p[1])})`
export const P3 = (p) => `(${f(p[0])}, ${f(p[1])}, ${f(p[2])})`
const list = (items, per = 6, ind = '    ') => {
  const rows = []
  for (let i = 0; i < items.length; i += per) rows.push(items.slice(i, i + per).join(', '))
  return rows.length <= 1 ? `[${rows[0] ?? ''}]` : `[\n${rows.map((r) => ind + r).join(',\n')}\n${ind.slice(2)}]`
}

/** Fritsch–Carlson monotone cubic through (xs, ys) — exact port of lib.py _mono_cubic. */
export function monoCubic(xs, ys) {
  const n = xs.length
  const d = []; for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]))
  const m = [d[0]]; for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2); m.push(d[n - 2])
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = m[i + 1] = 0; continue }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i] }
  }
  return (x) => {
    let i = 0
    while (i < n - 2 && x > xs[i + 1]) i++
    const h = xs[i + 1] - xs[i], u = (x - xs[i]) / h
    const h00 = 2 * u ** 3 - 3 * u ** 2 + 1, h10 = u ** 3 - 2 * u ** 2 + u, h01 = -2 * u ** 3 + 3 * u ** 2, h11 = u ** 3 - u ** 2
    return h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]
  }
}

/** Per-parameter monotone cubics along z through station tuples (z, p1, p2, ...) (as lib.py does). */
export function stationFns(stations) {
  const rs = [...stations].sort((a, b) => a[0] - b[0]), zs = rs.map((r) => r[0])
  const fs = []; for (let k = 1; k < rs[0].length; k++) fs.push(monoCubic(zs, rs.map((r) => r[k])))
  return { z0: zs[0], z1: zs[zs.length - 1], at: (z) => fs.map((F) => F(z)) }
}

/** Blender's ring positions: lib.py samples steps+1 rings, cosine-spaced between the end stations. */
export const cosSteps = (z0, z1, steps) => { const o = []; for (let i = 0; i <= steps; i++) o.push(z0 + (z1 - z0) * (0.5 - 0.5 * Math.cos(Math.PI * i / steps))); return o }

/** Decimate the Blender rings: keep as few of lib.py's own ring positions (`steps`) as hold the
 * piecewise-linear loft within `tol` (m) of the OLD mesh (which is piecewise linear through all of them,
 * so checking at the dropped rings is exact). sec(z) -> array of 2D section points. Returns z ascending. */
export function adaptiveZ(z0, z1, sec, tol, steps) {
  const zs = cosSteps(z0, z1, steps)
  const S = zs.map(sec)
  const err = (i, j, k) => { const u = (zs[k] - zs[i]) / (zs[j] - zs[i]); let e = 0; S[k].forEach((p, q) => { const a = S[i][q], b = S[j][q]; e = Math.max(e, Math.hypot(a[0] + (b[0] - a[0]) * u - p[0], a[1] + (b[1] - a[1]) * u - p[1])) }); return e }
  const keep = new Set([0, steps])
  const split = (i, j) => { let worst = -1, wk = -1; for (let k = i + 1; k < j; k++) { const e = err(i, j, k); if (e > worst) { worst = e; wk = k } } if (worst > tol) { keep.add(wk); split(i, wk); split(wk, j) } }
  split(0, steps)
  return [...keep].sort((a, b) => a - b).map((i) => zs[i])
}

/** Superellipse ring points (lib.py ring_loft's section), `around` samples, starting at +x. */
export function superellipse(cx, cy, rx, ryt, ryb, n, around) {
  const e = 2 / n, out = []
  for (let j = 0; j < around; j++) {
    const th = 2 * Math.PI * j / around, c = Math.cos(th), s = Math.sin(th)
    out.push([cx + rx * Math.sign(c) * Math.abs(c) ** e, cy + (s >= 0 ? ryt : ryb) * Math.sign(s) * Math.abs(s) ** e])
  }
  return out
}

/** A smooth superellipse loft (lib.py smooth_loft): rings (z, cx, cy, rx, ryt, ryb, n). Each section is
 * Blender's own ring (`around` points). Sculta resamples it to `segs` points uniformly by arc length, which
 * starves the tight ends of a flat section; so the loft is built in a space scaled to make the sections
 * roughly round (there arc-length ≈ angle-uniform, like Blender's rings) and scaled back afterwards. */
export function smoothLoft(rings, { around, steps, segs, tol = 0.0025 }) {
  const F = stationFns(rings)
  const sec = (z) => { const [cx, cy, rx, ryt, ryb, n] = F.at(z); return superellipse(cx, cy, rx, ryt, ryb, n, around) }
  const zs = adaptiveZ(F.z0, F.z1, sec, tol, steps)
  const sx = Math.max(...rings.map((r) => r[3])), sy = Math.max(...rings.map((r) => Math.max(r[4], r[5])))
  return { zs, expr: `loft(${list(zs.map((z) => `(${f(z)}, ${list(sec(z).map(([x, y]) => P2([x / sx, y / sy])), 64)})`), 1)}, segs=${segs}) | scale(${f(sx)}, ${f(sy)}, 1)` }
}

const r5 = (v) => Math.round(v * 1e5) / 1e5

/** A loft split at its "chine" (the section's side points, both at y = cy): each half is lofted as a lens
 * (the half + its mirror about y = cy, so the arc-length resampling keeps both side points exactly) and cut
 * by the half-space above/below the chine line (an extrude2d through exactly those points).
 * F.at(z) -> [cx, cy, ...]; halves(z) -> { up, lo }: real points from the right side point to the left one,
 * over the top / under the bottom. `segs` = points per lens (half of them on the visible half).
 * Returns { zs, defs, upper, lower } (Sculta expressions in the game frame).
 * (Caveats found on VANGUARD: the half-spaces span x = ±3 m only, and on big lofts `upper | add(lower)` kept both cut
 * faces inside the solid: two shells, unshared normals. For smooth hulls symLoft() below needs no boolean.) */
export function splitLoft(name, F, zs, halves, segs) {
  const sg = typeof segs === 'number' ? { up: segs, lo: segs } : segs
  // (Rounded to the printed 5 decimals BEFORE mirroring, so the two halves of a lens stay exactly equal.)
  const lens = (key) => (z) => {
    const cyR = r5(F.at(z)[1]), h = halves(z)[key].map(([x, y], i, a) => [r5(x), i === 0 || i === a.length - 1 ? cyR : r5(y)])
    const inner = h.slice(1, -1), mir = inner.map(([x, y]) => [x, r5(2 * cyR - y)])
    // CCW: the upper lens runs over the real top then back under its mirror; the lower lens over the mirror
    // of the bottom then back along the real bottom.
    return key === 'up' ? [...h, ...mir.reverse()] : [h[0], ...mir, h[h.length - 1], ...inner.reverse()]
  }
  // Lofted in a space stretched in y by a power of two (so the resampled points spread like the section's own,
  // and the chine heights survive the stretch and the scale back bit-exactly: ×2^k commutes with binary rounding).
  const ext = (key) => { let ax = 0, ay = 0; for (const z of zs) { const cy = F.at(z)[1]; for (const [x, y] of halves(z)[key]) { ax = Math.max(ax, Math.abs(x - F.at(z)[0])); ay = Math.max(ay, Math.abs(y - cy)) } } return 2 ** Math.round(Math.log2(ay / ax)) }
  const loft = (L, sy, n) => `loft(${list(zs.map((z) => `(${f(z)}, ${list(L(z).map(([x, y]) => P2([x, y / sy])), 16)})`), 1)}, segs=${n})${sy !== 1 ? ` | scale(1, ${f(sy)}, 1)` : ''}`
  // Half-spaces: extrude2d in the (−z, y) plane through the chine points, extruded along x.
  const zA = Math.max(...zs) + 1, zB = Math.min(...zs) - 1
  const chine = [[zA, r5(F.at(Math.max(...zs))[1])], ...[...zs].reverse().map((z) => [z, r5(F.at(z)[1])]), [zB, r5(F.at(Math.min(...zs))[1])]]
  const half = (Y) => `extrude2d(${list([...chine.map(([z, y]) => P2([-z, y])), P2([-zB, Y]), P2([-zA, Y])], 8)}, -3, 3) | rot(0, 90, 0)`
  return {
    zs,
    defs: [`_${name}_above = ${half(9)}`, `_${name}_below = ${half(-9)}`],
    upper: `${loft(lens('up'), ext('up'), sg.up)}\n  | intersect(_${name}_above)`,
    lower: `${loft(lens('lo'), ext('lo'), sg.lo)}\n  | intersect(_${name}_below)`,
  }
}

/** lib.py poly_loft with a chined profile: [(u, v)] in −1..1, (1, 0) first and (−1, 0) at the half-way index;
 * v>0 scales by t, v<0 by b; stations (z, cx, cy, a, t, b). The chines ((±1, 0)) stay exact. */
export function chinedLoft(name, stations, profile, { segs = 12, steps, tol = 0.0015 }) {
  const F = stationFns(stations)
  const h = profile.findIndex(([u, v]) => u === -1 && v === 0)
  const P = (z, pts) => { const [cx, cy, a, t, b] = F.at(z); return pts.map(([u, v]) => [cx + u * a, cy + (v >= 0 ? v * t : v * b)]) }
  const up = profile.slice(0, h + 1), lo = [profile[0], ...profile.slice(h + 1).reverse(), profile[h]]
  const zs = adaptiveZ(F.z0, F.z1, (z) => P(z, profile), tol, steps)
  return splitLoft(name, F, zs, (z) => ({ up: P(z, up), lo: P(z, lo) }), segs)
}

/** lib.py smooth_loft with ryt != ryb, split at the side tips (θ = 0, π) so both stay exact. Each half keeps
 * Blender's own ring points (`around`, even) and is resampled to segs/2 points. */
export function smoothSplitLoft(name, rings, { around, steps, segs, tol = 0.0025 }) {
  const F = stationFns(rings)
  const sec = (z) => { const [cx, cy, rx, ryt, ryb, n] = F.at(z); return superellipse(cx, cy, rx, ryt, ryb, n, around) }
  const zs = adaptiveZ(F.z0, F.z1, sec, tol, steps), m = around / 2
  return splitLoft(name, F, zs, (z) => { const s = sec(z); return { up: s.slice(0, m + 1), lo: [s[0], ...s.slice(m + 1).reverse(), s[m]] } }, segs)
}

/** Constant-section polygon swept along a mono-cubic path through knots (z, cx, cy): exact profile.
 * profile [(u, v)] scaled by (a across x, s up y). */
export function sweepAlong(knots, profile, a, s, { steps, tol = 0.001 }) {
  const F = stationFns(knots)
  const zs = adaptiveZ(F.z0, F.z1, (z) => { const [cx, cy] = F.at(z); return [[cx, cy]] }, tol, steps)
  const path = zs.map((z) => { const [cx, cy] = F.at(z); return [cx, cy, z] })
  // sweep() maps profile (p, q) to (local y, −local x) for a path along +z.
  const prof = profile.map(([u, v]) => [v * s, -u * a])
  return { zs, expr: `sweep(${list(prof.map(P2), 8)}, ${list(path.map(P3), 4)})` }
}

/** Revolve about the game z axis through (cx, cy): profile [(z, r)] (lib.py lathe order) -> Sculta (r, z). */
export const revolve = (profile, segs, cx = 0, cy = 0) => `revolve(${list(profile.map(([z, r]) => P2([r, z])), 8)}, segs=${segs})${cx || cy ? ` | move(${f(cx)}, ${f(cy)}, 0)` : ''}`

/** A ring around the game z axis with a closed meridian [(z, r)] (first point repeated to close). */
export const ringMeridian = (mer, segs, cx = 0, cy = 0) => revolve([...mer, mer[0]], segs, cx, cy)

/** lib.py ring(): a torus (major r, minor thick, `minor` sides) as a closed-meridian ring. */
export function torusRing(R, thick, z, segs, minor = 5, cx = 0, cy = 0) {
  const mer = []; for (let i = 0; i < minor; i++) { const a = 2 * Math.PI * i / minor; mer.push([z + thick * Math.sin(a), R + thick * Math.cos(a)]) }
  return ringMeridian(mer, segs, cx, cy)
}

/** lib.py plate(): an extruded outline; axis 'x': (u, v) = (z, y) at x = at; axis 'y': (u, v) = (x, z) at y = at. */
export function plate(outline, thick, axis, at, bevel) {
  const bev = bevel ? ` | bevel("sharp:30", ${f(bevel)})` : ''
  if (axis === 'x') return `extrude2d(${list(outline.map(([u, v]) => P2([-u, v])), 8)}, ${f(at - thick / 2)}, ${f(at + thick / 2)})${bev} | rot(0, 90, 0)`
  return `extrude2d(${list(outline.map(([u, v]) => P2([u, -v])), 8)}, ${f(at - thick / 2)}, ${f(at + thick / 2)})${bev} | rot(-90, 0, 0)`
}

/** Game-frame rotation as lib.py place()/box() apply it (Blender XYZ euler of (rx, −rz, ry)):
 * R = Ry(ry)·Rz(rz)·Rx(rx), i.e. x first, then z, then y. */
export function rotGame(rx, ry, rz) {
  const ops = []
  if (rx) ops.push(`rot(${f(rx * D)}, 0, 0)`)
  if (rz) ops.push(`rot(0, 0, ${f(rz * D)})`)
  if (ry) ops.push(`rot(0, ${f(ry * D)}, 0)`)
  return ops.map((o) => ` | ${o}`).join('')
}

export function writeIfChanged(path, text) { if (!fs.existsSync(path) || fs.readFileSync(path, 'utf8') !== text) fs.writeFileSync(path, text) }

// ── v2 helpers ───────────────────────────────────────────────────────────────────────────────────

/** An exact loft as a thin two-sided sheet (sheet() keeps every point; a loft would resample them).
 * sec(z) -> 2D section points (closed), zs ascending. Outer surface sits t/2 outside the points. */
export const sheetLoft = (sec, zs, t = 0.003) =>
  `sheet([\n  ${[...zs].reverse().map((z) => `[${sec(z).map(([x, y]) => P3([x, y, z])).join(', ')}]`).join(',\n  ')}], t=${f(t)}, wrap_u=true)`

/** A thin cap plate closing a sheet loft's open end (section at z, thickness t centred on z). */
export const capPlate = (pts, z, t = 0.003) => `extrude2d([${pts.map(P2).join(', ')}], ${f(z - t / 2)}, ${f(z + t / 2)})`

/** lib.py plate() with its BEVEL emulated: the rims (face-to-side edges) rounded in `segs` steps; the
 * outline corners stay sharp (Sculta rounds only prism rims). axis 'x': (u, v) = (z, y); 'y': (u, v) = (x, z). */
export function plateRound(outline, thick, axis, at, w, segs = 3) {
  const bev = ` | bevel(outer_rim, ${f(w)}, segs=${segs})`
  if (axis === 'x') return `extrude2d(${list(outline.map(([u, v]) => P2([-u, v])), 8)}, ${f(at - thick / 2)}, ${f(at + thick / 2)})${bev} | rot(0, 90, 0)`
  return `extrude2d(${list(outline.map(([u, v]) => P2([u, -v])), 8)}, ${f(at - thick / 2)}, ${f(at + thick / 2)})${bev} | rot(-90, 0, 0)`
}

/** Sweep a 2D profile, given in the section plane as real (dx, dy) offsets, along a 3D path running
 * roughly along +z (sweep() maps its profile (p, q) to (local y, −local x) for such a path). */
export const sweepXY = (profXY, path) => `sweep(${list(profXY.map(([dx, dy]) => P2([dy, -dx])), 8)}, ${list(path.map(P3), 4)})`

// ── v3 helpers (VANGUARD) ────────────────────────────────────────────────────────────────────────

export const norm2 = ([x, y]) => { const l = Math.hypot(x, y); return [x / l, y / l] }
/** Round an outline's corners (radius r, quadratic arc in 2 steps): Blender's 2-segment bevel rounded them. */
export const fillet = (pts, r) => pts.flatMap((v, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length], ua = norm2([a[0] - v[0], a[1] - v[1]]), ub = norm2([b[0] - v[0], b[1] - v[1]]), p1 = [v[0] + ua[0] * r, v[1] + ua[1] * r], p2 = [v[0] + ub[0] * r, v[1] + ub[1] * r]; return [p1, [0.25 * p1[0] + 0.5 * v[0] + 0.25 * p2[0], 0.25 * p1[1] + 0.5 * v[1] + 0.25 * p2[1]], p2] })
export const uniq = (zs) => [...new Set(zs.map((z) => +z.toFixed(6)))].sort((a, b) => a - b)
/** Drop path points [x, y, z] a straight run between their neighbours covers within `tol` (m). */
export const thin = (path, tol = 0.001) => { const keep = new Set([0, path.length - 1]); const rec = (i, j) => { let w = -1, wk = -1; for (let k = i + 1; k < j; k++) { const u = (path[k][2] - path[i][2]) / (path[j][2] - path[i][2]), e = Math.hypot(path[i][0] + (path[j][0] - path[i][0]) * u - path[k][0], path[i][1] + (path[j][1] - path[i][1]) * u - path[k][1]); if (e > w) { w = e; wk = k } } if (w > tol) { keep.add(wk); rec(i, wk); rec(wk, j) } }; rec(0, path.length - 1); return [...keep].sort((a, b) => a - b).map((i) => path[i]) }

/** adaptiveZ over a given candidate row list (ascending; e.g. Blender's rings plus extra rows): keep as few as hold the
 * piecewise-linear loft within `tol` (m) of the loft through all of them. `force` rows are always kept. */
export function adaptiveRows(zs, sec, tol, force = []) {
  const S = zs.map(sec), keep = new Set([0, zs.length - 1, ...force.map((z) => zs.findIndex((q) => Math.abs(q - z) < 1e-9)).filter((i) => i >= 0)])
  const err = (i, j, k) => { const u = (zs[k] - zs[i]) / (zs[j] - zs[i]); let e = 0; S[k].forEach((p, q) => { const a = S[i][q], b = S[j][q]; e = Math.max(e, Math.hypot(a[0] + (b[0] - a[0]) * u - p[0], a[1] + (b[1] - a[1]) * u - p[1])) }); return e }
  const split = (i, j) => { let w = -1, wk = -1; for (let k = i + 1; k < j; k++) { const e = err(i, j, k); if (e > w) { w = e; wk = k } } if (w > tol) { keep.add(wk); split(i, wk); split(wk, j) } }
  const ks = [...keep].sort((a, b) => a - b); for (let i = 0; i < ks.length - 1; i++) split(ks[i], ks[i + 1])
  return [...keep].sort((a, b) => a - b).map((i) => zs[i])
}

/** lib.py smooth_loft stations (z, cx, cy, rx, ryt, ryb, n) as functions of z; `nose` > 0 closes the front `nose` metres
 * in a quarter ellipse (Blender's smooth_loft left the front ring open: a hole in the tip). at(z) -> [cx, cy, rx, ryt, ryb, n]. */
export function hullF(rings, nose = 0) {
  const F = stationFns(rings), zr = F.z1 - nose
  return { z0: F.z0, z1: F.z1, zr, nose, at: (z) => { const p = F.at(z); if (!nose || z <= zr) return p; const u = Math.min(1, (z - zr) / nose), k = Math.sqrt(Math.max(0, 1 - u * u)); return [p[0], p[1], p[2] * k, p[3] * k, p[4] * k, p[5]] } }
}
/** Rows for a hullF: Blender's own ring positions (`steps`+1, cosine-spaced) decimated within `tol`, plus the nose rows. */
export function hullRows(F, sec, steps, tol) {
  const cand = cosSteps(F.z0, F.z1, steps).filter((z) => !F.nose || z < F.zr - 1e-6)
  if (F.nose) cand.push(F.zr)
  const zs = adaptiveRows(cand, sec, tol)
  if (F.nose) for (const a of [25, 45, 62, 76, 86]) zs.push(F.zr + F.nose * Math.sin(a * Math.PI / 180))
  return uniq(zs)
}
/** A superellipse section of a hullF starting at the TOP CENTRE (around divisible by 4), counter-clockwise. Where
 * hidden(z), the lower half (buried in another hull) is replaced by a chord between the points `cut` degrees up the
 * flanks (0 = the side points), so the loft spends no samples there. */
export const topFirst = (F, around, hidden = () => false, cut = 0) => (z) => {
  const [cx, cy, rx, ryt, ryb, n] = F.at(z), s = superellipse(cx, cy, rx, ryt, ryb, n, around), q = around / 4
  if (!hidden(z)) return [...s.slice(q), ...s.slice(0, q)]
  if (!cut) return [...s.slice(q, 2 * q + 1), ...s.slice(0, q)]
  const e = 2 / n, c = Math.cos(cut * Math.PI / 180) ** e, sn = Math.sin(cut * Math.PI / 180) ** e, R = [cx + rx * c, cy + ryt * sn], L = [cx - rx * c, cy + ryt * sn]
  const keep = (p) => p[1] > R[1] + 1e-9
  return [...s.slice(q, 2 * q + 1).filter(keep), L, R, ...s.slice(0, q).filter(keep)]
}
/** A smooth hull as ONE loft, no booleans. loft() resamples each section to `segs` points evenly by arc length from its
 * first point; with sections that start at the top centre and are mirror-symmetric in x (topFirst), the samples are
 * symmetric too and the bottom centre is one. Lofted in a space scaled by (1/sx, 1/sy) where the sections are about
 * round (arc-length steps ≈ Blender's angle steps), scaled back after. The side points may fall up to half a step
 * between samples: fine where the old surface is smooth there (VANGUARD: ≤ 3 mm). */
export const symLoft = (sec, zs, segs, sx, sy) => `loft(${list(zs.map((z) => `(${f(z)}, ${list(sec(z).map(([x, y]) => P2([x / sx, y / sy])), 64)})`), 1)}, segs=${segs}) | scale(${f(sx)}, ${f(sy)}, 1)`
/** Offset an open meridian [(z, r)] by d to the left of its direction of travel (a thin shell's other side). */
export const shellOffset = (pl, d) => { const left = (a, b) => norm2([-(b[1] - a[1]), b[0] - a[0]]); return pl.map((p, i) => { const n1 = i > 0 ? left(pl[i - 1], p) : null, n2 = i < pl.length - 1 ? left(p, pl[i + 1]) : null, n = norm2([(n1?.[0] ?? 0) + (n2?.[0] ?? 0), (n1?.[1] ?? 0) + (n2?.[1] ?? 0)]); return [p[0] + n[0] * d, p[1] + n[1] * d] }) }

/** Nozzle petals (the user, 2026-12-28: 'better models, micro details'): n flat flaps round an exit at radius r about
 *  (cx, cy), centred at z, each `len` long and `t` thick, tilted `tilt`° (+ flares out toward the back, − converges),
 *  ~92% of the circumference covered. `part` and `f` are the ship script's own. (VANGUARD's won blind A/B 4-0-4 and 4-0.) */
export function petalRing(part, { name, cx, cy, z, r, n, len, t = 0.014, tilt = 6, mat = 'gun', mirror = false, cover = 0.92 }) {
  const w = 2 * Math.PI * r / n * cover
  for (let i = 0; i < n; i++) {
    const a = (i + 0.5) * 2 * Math.PI / n
    part(`${name}_${i + 1}`, mat, `box(${f(w)}, ${f(t)}, ${f(len)}) | rot(${f(tilt)}, 0, 0) | rot(0, 0, ${f(a * 180 / Math.PI - 90)}) | move(${f(cx + r * Math.cos(a))}, ${f(cy + r * Math.sin(a))}, ${f(z)})`, { mirror, flat: true })
  }
}

/** Petal collar: the petals as ONE sealed n-faceted ring (flat-shaded, so each facet reads as a plate) — critics kept
 *  calling separate petals 'flat tiles stuck on, with a stepped edge'; a collar's outline stays a clean n-gon. Same
 *  arguments as petalRing (r = the facets' mid radius, tangent; tilt + flares out toward the back). */
export function petalCollar(part, { name, cx, cy, z, r, n, len, t = 0.014, tilt = 6, mat = 'gun', mirror = false }) {
  const k = 1 / Math.cos(Math.PI / n), d = len / 2 * Math.tan(tilt * Math.PI / 180)
  const z0 = z + len / 2, z1 = z - len / 2, r0 = (r - d) * k, r1 = (r + d) * k
  part(name, mat, ringMeridian([[z0, r0 - t / 2], [z0, r0 + t / 2], [z1, r1 + t / 2], [z1, r1 - t / 2]], n, cx, cy), { mirror, flat: true })
}

/** Canopy frame (VANGUARD's, won 6-0 twice): bows = the canopy grown `grow`, sliced 2w wide at each z in `bows`, with the
 *  canopy cut out (flush on the glass by construction); a sill rail each side along the line where the glass meets the
 *  hull (`top(z)`), from z0 to z1. C = the canopy's hullF stations, F = hullF(C). */
export function canopyFrame(part, { C, F, top, bows, z0, z1, grow = 0.009, w = 0.022, sx = 0.4, sy = 0.34, mat = 'gun' }) {
  // (The grown section's bottom half as deep as the glass's: with the same bottom the cut left coincident faces — non-manifold.)
  const FB = hullF(C.map(([z, cx, cy, rx, ryt, ryb, n]) => [z, cx, cy, rx + grow, ryt + grow, ryb * 0.5, n]))
  // (Each bow clipped at the sill's height: its feet 'poked below the sill' — the cockpit critic after 93ef634.)
  bows.forEach((zb, i) => part(`canopy_bow_${i + 1}`, mat, `${symLoft(topFirst(FB, 28), [zb - w, zb + w], 28, sx, sy)}\n  | cut(${symLoft(topFirst(F, 28), [zb - 2 * w, zb + 2 * w], 28, sx, sy)})\n  | bisect(normal=(0, 1, 0), offset=${f(top(zb) + 0.002)}, clear_inner=true)`, { smooth: 50 }))
  const SILL = [[0.012, 0], [0, 0.012], [-0.012, 0], [0, -0.012]], sill = []
  // (48 samples, kept to q 0.995: at 24 and 0.97 'the front sills stop short'.)
  for (let k = 0; k <= 48; k++) {
    const z = z0 + (z1 - z0) * k / 48, [cx, cy, rx, ryt, , n] = F.at(z), q = (top(z) + 0.006 - cy) / ryt
    if (q <= 0 || q >= 0.995) continue
    const sn = q ** (n / 2), cs = Math.sqrt(1 - sn * sn)
    sill.push([cx + rx * cs ** (2 / n) + 0.008, top(z) + 0.006, z])
  }
  if (sill.length > 1) part('canopy_sill', mat, sweepXY(SILL, sill), { mirror: true, smooth: 60 })
}

/** The pilot seated (VANGUARD's): shoulders raised out of the hull (cut 3 cm under its top) and a dark headrest behind
 *  the helmet (x, y, z, radius r). */
export function pilotSeat(part, { x, y, z, r, top, mat = 'gun' }) {
  const sy = top(z - r * 0.3) - 0.03
  part('shoulders', mat, `sphere(1, segs=14) | scale(${f(r * 2.4)}, ${f(r * 1.0)}, ${f(r * 1.05)}) | move(${f(x)}, ${f(y - r * 1.1)}, ${f(z - r * 0.25)}) | bisect(normal=(0, 1, 0), offset=${f(sy)}, clear_inner=true)`, { smooth: 80 })
  const hy0 = top(z - r * 1.3) - 0.03, hy1 = y + 0.06
  part('headrest', mat, `box(${f(r * 1.5)}, ${f(hy1 - hy0)}, 0.07) | move(${f(x)}, ${f((hy0 + hy1) / 2)}, ${f(z - r * 1.3)})`, { smooth: 30 })
}

/** Light kit (VANGUARD's, four blind rounds, 5-0 twice): team-colour 'neon' — thin unbroken rims seated on nozzle lips
 *  and nav lenses at the wingtips. rims: [{ x, y, z, r, mirror }]; tip: [x, y, z] (right side, mirrored). */
// (No tip lenses by default: on every ship they read 'flat orange lollipops', floating or clipping — the rollout critics.
//  Rims 18 mm: at 12 they were '1px, aliased' and invisible on two ships.)
export function lightKit(part, { rims = [], tip = null, w = 0.018 }) {
  rims.forEach((m, i) => part(`rim_light_${i + 1}`, 'neon', torusRing(m.r, w, m.z, 48, 5, m.x, m.y), { mirror: !!m.mirror, smooth: 60 }))
  if (tip) part('tip_light', 'neon', `sphere(0.085, segs=14) | scale(0.8, 0.8, 1.7) | move(${f(tip[0])}, ${f(tip[1])}, ${f(tip[2])})`, { mirror: true, smooth: 60 })
}

/** The top-deck spine vent (VANGUARD's, the user's greebles pick 2026-12-29, won 3-0-2 twice): a dark carbon floor laid on
 *  the hull inside a raised gunmetal lip, n carbon slats raked back 28°, centred between the RACE livery stripes (the
 *  lip is 31 cm wide; the stripes' inner edges sit at |x| 0.225). z0 is the front slat; top(z) the deck height there. */
export function spineVent(part, top, { z0, n = 5, st = 0.19, x = 0, drop = 0 }) {
  // drop: how far a peaked deck falls away under the lip's edges — floor and lip grow down by it so neither floats there
  const z1 = z0 - (n - 1) * st, vc = (z0 + z1) / 2, L = z0 - z1 + 0.24
  part('vent_floor', 'carbon', `box(0.25, ${f(0.012 + drop)}, ${f(L - 0.01)}) | move(${f(x)}, ${f(top(vc) + 0.003 - drop / 2)}, ${f(vc)})`, { flat: true })
  part('vent_lip', 'gun', `box(0.31, ${f(0.034 + drop)}, ${f(L + 0.05)}) | cut(box(0.25, 0.2, ${f(L - 0.01)})) | move(${f(x)}, ${f(top(vc) + 0.004 - drop / 2)}, ${f(vc)})`, { flat: true })
  for (let i = 0; i < n; i++) { const z = z0 - i * st; part(`vent_${i + 1}`, 'carbon', `box(0.235, 0.026, 0.075) | rot(-28, 0, 0) | move(${f(x)}, ${f(top(z) + 0.016)}, ${f(z)})`, { flat: true }) }
}
