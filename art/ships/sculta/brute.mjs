// BRUTE, ported from art/ships/brute.py (Blender) to Sculta. Run: node brute.mjs -> brute.sculta + brute-hooks.json
// Same design numbers as brute.py, same game frame (x right, y up, z forward), same material names, same hooks.
// Comments marked [fix] are deliberate departures from brute.py (flaws of the Blender model); [look] keep the old look
// where Sculta would otherwise change it; [cut] geometry the Blender model spent triangles on that no camera can see.
import fs from 'node:fs'
import { petalCollar, lightKit } from './shiplib.mjs'
import { f, P2, P3, stationFns, monoCubic, cosSteps, revolve, ringMeridian, torusRing, rotGame, sheetLoft, capPlate,
  adaptiveRows, hullF, hullRows, topFirst, symLoft, thin, superellipse, uniq } from './shiplib.mjs'

const out = []
const emit = (s = '') => out.push(s)
const smoothOp = (smooth, flat, weighted = false) => (flat ? ' | flat()' : smooth !== null ? ` | smooth(angle=${smooth}${weighted ? '' : ', weighted=false'})` : '')
const part = (name, mat, expr, { mirror = false, smooth = null, flat = false, weighted, note = '' } = {}) => {
  if (note) emit(`# ${note}`)
  const tail = [mirror ? '  | mirror(x)' : null, '  | rot(90, 0, 0)'].filter(Boolean).join('\n')
  emit(`${name} = ${mat}(\n  ${expr.replace(/\n/g, '\n  ')}\n${tail})${smoothOp(smooth, flat, weighted)}`)
  emit('')
}
const partRaw = (name, expr, { mirror = false, smooth = null, weighted, note = '' } = {}) => {
  if (note) emit(`# ${note}`)
  emit(`${name} = ${expr}${mirror ? ' | mirror(x)' : ''} | rot(90, 0, 0)${smoothOp(smooth, false, weighted)}`)
  emit('')
}
const sheetPart = (sec, zs) => `${sheetLoft(sec, zs, 0.003)}\n  | add(${capPlate(sec(zs[0] + 0.0015), zs[0] + 0.0015)})\n  | add(${capPlate(sec(zs[zs.length - 1] - 0.0015), zs[zs.length - 1] - 0.0015)})`
/** A conforming patch: a thin sheet over a grid of surface points (t thick, centred on the grid). */
const patch = (grid, t) => `sheet([${grid.map((r) => `[${r.map(P3).join(', ')}]`).join(', ')}], t=${f(t)})`
/** lib.py box(): size (w, h, d), centre, game-frame rotation; Blender's 2-segment bevel as a one-step chamfer (crisp: smooth
 * shading across a chamfer pinches at its corners). */
const boxAt = (s, at, rot = [0, 0, 0], bev = 0) => `box(${s.map(f).join(', ')})${bev ? ` | bevel(all, ${f(bev)})` : ''}${rotGame(...rot)} | move(${at.map(f).join(', ')})`
/** A solid of revolution about a game-z axis through (cx, cy): profile [(z, r)] (closed to the axis at both ends). */
const solidRev = (prof, segs, cx, cy) => revolve([[prof[0][0], 0], ...prof, [prof[prof.length - 1][0], 0]], segs, cx, cy)
/** The same about a vertical (game-y) axis through (cx, y0, cz): profile [(h, r)], h up from y0. */
const vert = (expr, cx, y0, cz) => `${expr} | rot(-90, 0, 0) | move(${f(cx)}, ${f(y0)}, ${f(cz)})`
/** A tube along game-frame points (lib.py tube()). */
const tubeAt = (pts, r, segs = 8) => `tube([${pts.map(P3).join(', ')}], r=${f(r)}, segs=${segs})`
/** A ring with a triangular section seated on a surface of revolution: apex at radius rA (z), base at radius rB (z ± w). */
const triRing = (z, rA, rB, w, segs, cx, cy) => ringMeridian([[z, rA], [z + w, rB], [z - w, rB]], segs, cx, cy)

/** A closed polygon resampled to N points evenly spaced by arc length, starting at its first point (what loft() does
 * itself: giving it exactly that keeps every point where it is). */
const arcRes = (pts, N) => {
  const L = [0]; for (let i = 1; i <= pts.length; i++) { const a = pts[i - 1], b = pts[i % pts.length]; L.push(L[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1])) }
  const tot = L[pts.length], o = []; let j = 0
  for (let k = 0; k < N; k++) { const s = tot * k / N; while (L[j + 1] < s) j++; const u = (s - L[j]) / (L[j + 1] - L[j]), a = pts[j], b = pts[(j + 1) % pts.length]; o.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]) }
  return o
}
/** brute.py rsq(n): a rounded-square (superellipse) section, dense, from the outboard side point, counter-clockwise. */
const squircle = (cx, cy, a, t, b, n, M = 720) => { const o = []; for (let i = 0; i < M; i++) { const th = 2 * Math.PI * i / M, c = Math.cos(th), s = Math.sin(th), u = Math.sign(c) * Math.abs(c) ** (2 / n), v = Math.sign(s) * Math.abs(s) ** (2 / n); o.push([cx + a * u, cy + (v >= 0 ? t * v : b * v)]) } return o }
const circle = (cx, cy, r, M = 720) => { const o = []; for (let i = 0; i < M; i++) { const th = 2 * Math.PI * i / M; o.push([cx + r * Math.cos(th), cy + r * Math.sin(th)]) } return o }
const loftOf = (rows, segs) => `loft([\n    ${rows.map(([z, S]) => `(${f(z)}, [${S.map(P2).join(', ')}])`).join(',\n    ')}], segs=${segs})`

// ── Parameters (brute.py) ──────────────────────────────────────────────────────────────────────────
const FX = 2.0, FY = 0.95, FH = 0.84          // front engine centre, half size
const RX = 2.05, RY = 1.1, RH = 0.92          // rear module centre, half size
const F0 = 4.0, F1 = 2.1, R0 = 0.9, R1 = -1.95, NZ = -2.45
const MX = 2.0, MY = 0.98                     // engine bay core axis
const SEG_F = +(process.env.SEG_F || 36), SEG_R = +(process.env.SEG_R || 44), TOL = +(process.env.TOL || 0.003)

const enc = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
const MATS = {
  paint: [[0.86, 0.87, 0.88], 0.1, 0.35], trim: [[0.95, 0.42, 0.1], 0.2, 0.4], carbon: [[0.16, 0.17, 0.19], 0.4, 0.5],
  metal: [[0.62, 0.64, 0.68], 1.0, 0.3], glass: [[0.06, 0.08, 0.11], 0.3, 0.08], gun: [[0.23, 0.25, 0.28], 0.8, 0.34],
  brass: [[0.72, 0.53, 0.23], 0.9, 0.3], glow: [[0.4, 0.85, 1.0], 0, 0.3, true], hot: [[1.0, 0.55, 0.2], 0, 0.3, true], neon: [[0.95, 0.42, 0.1], 0, 0.3, true],
  helmet: [[0.96, 0.96, 0.95], 0.1, 0.25],
}
emit('# BRUTE — Sculta port of art/ships/brute.py (generated by brute.mjs; edit that, not this file).')
emit('# Every part is modelled in the GAME frame (x right, y up, z forward = nose) and ends in rot(90, 0, 0),')
emit("# which maps it to Sculta's Z-up frame; the glTF export maps Z-up back to Y-up, so the GLB is in the game frame.")
emit('# Material names are the game material keys (src/glbship.ts merges primitives per material name).')
emit('# Build: sculta eval --scene --strict --out brute.glb brute.sculta   (then add the hook empties: hooks.mjs)')
emit('')
for (const [k, [c, m, r, em]] of Object.entries(MATS)) {
  const col = c.map((v) => f(enc(v))).join(', ')
  emit(`def ${k}(p) = p | mat("${k}", color=(${col}), metallic=${f(m)}, roughness=${f(r)}${em ? `, emissive=(${col}), emissive_strength=3` : ''}, double_sided=true)`)
}
emit('')

// ── Front engines: rounded-square housing, orange rim and band, the intake duct, fan, spinner.
{ // The housing, rim and band are one solid (rim and band stand proud of the housing as before) with the intake cut in.
  // [fix] brute.py's duct lip (r 0.78) poked out through the rim at the top, bottom and sides, and the corners between
  // the round duct and the rounded-square rim were open into the hollow housing (its white inside showed there). Now the
  // rim has a 1 cm lip, the housing a white front face 3 cm behind it (the same white corners), and the round duct
  // (0.72 → 0.66; brute.py's from 0.70 at 8 cm in) goes in from that face to the fan's back plate (brute.py's fan_back, now its floor).
  const HF = stationFns([[F0, FX, FY, FH * 0.9, FH * 0.86, FH * 0.86], [F0 - 0.15, FX, FY, FH, FH * 0.95, FH * 0.93], [F1 + 0.4, FX, FY, FH, FH * 0.95, FH * 0.93], [F1, FX, FY, FH * 0.86, FH * 0.82, FH * 0.8]])
  const sec = (F) => (z) => { const [cx, cy, a, t, b] = F.at(z); return arcRes(squircle(cx, cy, a, t, b, 3.2), SEG_F) }
  const RF = stationFns([[F0 + 0.03, FX, FY, FH * 0.91, FH * 0.87, FH * 0.87], [F0 - 0.1, FX, FY, FH * 1.012, FH * 0.962, FH * 0.942], [F0 - 0.35, FX, FY, FH * 1.012, FH * 0.962, FH * 0.942]])
  const zR = adaptiveRows(cosSteps(F0 - 0.35, F0 + 0.03, 12), sec(RF), 0.004)
  const BF = stationFns([[F1 + 0.75, FX, FY, FH * 1.008, FH * 0.958, FH * 0.938], [F1 + 0.5, FX, FY, FH * 1.008, FH * 0.958, FH * 0.938]])
  // (Pieces along z on shared rings, united: the union merges their identical end discs, so the rim and band stand proud
  // with a 1 mm step down to the housing at their ends; the housing's front taper, inside the rim, is left out.)
  const step = 0.001, at = (F) => (z) => [z, sec(F)(z)]
  const zB = adaptiveRows(cosSteps(F1 + 0.751, F0 - 0.351, 30), sec(HF), TOL), zD = adaptiveRows(cosSteps(F1, F1 + 0.499, 20), sec(HF), 0.004)
  emit(`_frim = trim(${loftOf([[F0 - 0.35 - step, sec(HF)(F0 - 0.35 - step)], ...zR.map(at(RF))], SEG_F)})`)
  emit(`_fmid = paint(${loftOf(zB.map(at(HF)), SEG_F)})`)
  emit(`_fband = trim(${loftOf([[F1 + 0.5 - step, sec(HF)(F1 + 0.5 - step)], ...[F1 + 0.5, F1 + 0.75].map(at(BF)), [F1 + 0.75 + step, sec(HF)(F1 + 0.75 + step)]], SEG_F)})`)
  emit(`_frear = paint(${loftOf(zD.map(at(HF)), SEG_F)})`)
  const lip = arcRes(squircle(FX, FY, FH * 0.91 - 0.01, FH * 0.87 - 0.01, FH * 0.87 - 0.01, 3.2), SEG_F)
  emit(`_inset = paint(${loftOf([[F0, lip], [F0 + 0.2, lip]], SEG_F)})`)
  emit(`_duct = carbon(${solidRev([[F0 + 0.01, 0.718], [F0 - 0.08, 0.7], [F0 - 0.3, 0.67], [F0 - 0.61, 0.66]], 40, FX, FY)})`)
  partRaw('front_house', '_frim | add(_fmid) | add(_fband) | add(_frear) | cut(_inset) | cut(_duct)', { mirror: true, smooth: 50, note: `Front housing ${zR.length + zB.length + zD.length + 4} rows × ${SEG_F} (Blender 21 × 32 + rim 7 + band 4), rim, band and intake duct in one solid.` })
}
{ // Fan (16 twisted blades, one part each: they overlap), its shroud ring, the spinner.
  const zf = F0 - 0.4, r0 = 0.27, r1 = 0.65, twist = 0.85, chord = 0.34, steps = 5
  const rows = [0, 2.5, 5].map((k) => { const r = r0 + (r1 - r0) * k / steps, tw = twist * (1.0 - 0.5 * k / steps), w = chord * (0.75 + 0.35 * k / steps) / r
    return [-1, 1].map((side) => { const aa = side * w * Math.cos(tw); return [r * Math.cos(aa), r * Math.sin(aa), zf + side * chord * Math.sin(tw) * 0.5] }) })
  emit(`_fan_blade = sheet([${rows.map((row) => `[${row.map(P3).join(', ')}]`).join(', ')}], t=0.006)`)
  for (let i = 0; i < 16; i++) part(`front_fan_${i + 1}`, 'gun', `_fan_blade | rot(0, 0, ${f(i * 22.5)}) | move(${f(FX)}, ${f(FY)}, 0)`, { mirror: true, smooth: 80, note: i ? '' : 'Fan: 16 blades, one part each (3 rows; Blender 6).' })
  // [fix] shroud: a torus half sunk in the round duct; now a 3-sided ring on the duct wall, its inner edge where the
  // torus's was (r 0.63).
  part('front_shroud', 'carbon', triRing(F0 - 0.38, 0.63, 0.69, 0.035, 36, FX, FY), { mirror: true, smooth: 60 })
  part('front_spinner', 'gun', solidRev([[F0, 0.006], [F0 - 0.03, 0.07], [F0 - 0.1, 0.14], [F0 - 0.2, 0.21], [F0 - 0.28, 0.27], [F0 - 0.32, 0.3], [F0 - 0.615, 0.3]], 24, FX, FY), { mirror: true, smooth: 89, note: 'Spinner 24 around (Blender 48), ending on the duct floor (its buried tail dropped).' })
}
{ // [fix] marker: its lower edge stood 1 cm off the housing's curved flank; louvres just touched it at their tops. Both
  // now reach 1-2 cm into the flank (same faces, same proud).
  part('marker', 'trim', boxAt([0.06, 0.24, 0.14], [FX + FH - 0.005, FY - 0.2, F0 - 0.6]), { mirror: true, flat: true })
  ;[0.0, 0.2, 0.4].forEach((dz, i) => part(`louvre_${i + 1}`, 'gun', boxAt([0.07, 0.42, 0.09], [FX + FH - 0.01, FY + 0.18, F1 + 1.3 - dz], [0.35, 0, 0]), { mirror: true, flat: true }))
}

// ── Rear modules: boxy, taller, a lift fan on top, the exhaust at the back.
// (SQ, 2026-12-29 — the fleet critic: 'VANGUARD, BULWARK and BRUTE all show big-small-big round nozzles; the rear is all
//  the player sees': BRUTE's boxy modules end in square-cornered exhausts — squircle nozzle, liner, rings, band and rim.)
const SQ = process.env.SQ !== '0'   // (won blind 2-0-1: 'heavy industrial hardware, a rear view no other racer has'; SQ=0 the round ones)
const sqr = (z, h, n = 4) => [z, arcRes(squircle(RX, RY, h, h, h, n), SEG_R)]
const sqRing = (z0, z1, ho, hi) => `${loftOf([sqr(z0, ho), sqr(z1, ho)], SEG_R)} | cut(${loftOf([sqr(z0 - 0.01, hi), sqr(z1 + 0.01, hi)], SEG_R)})`
const LT = RY + RH, LZ = (R0 + R1) / 2 - 0.15, CH = 0.2
{ // Housing, rim and nozzle are one solid; the nozzle's dark liner and the lift fan's well are cut into it.
  // [fix] brute.py left the housing open at its front (the bay side: one looked into the hollow module round the core)
  // and closed at its back, where the house's white end wall filled the nozzle (the hot core sat behind it, never seen).
  // Now the front is closed and the liner (carbon) runs from the lip into the house to the hot core.
  // [fix] the lift fan's dark floor sat 10 cm under the housing's top (buried): the fan stood on a white lid. The well is
  // now cut down to that floor (brute.py's lift_floor), so the blades turn over a dark recess as designed.
  const HR = stationFns([[R0, RX, RY, RH * 0.86, RH * 0.86, RH * 0.84], [R0 - 0.22, RX, RY, RH, RH, RH * 0.97], [R1 + 0.3, RX, RY, RH, RH, RH * 0.97], [R1, RX, RY, RH * 0.88, RH * 0.88, RH * 0.85]])
  const sec = (F) => (z) => { const [cx, cy, a, t, b] = F.at(z); return arcRes(squircle(cx, cy, a, t, b, 5.0), SEG_R) }
  // (Pieces along z on shared rings, united, as the front housing; the rim's front end now steps down to the housing
  // instead of leaving brute.py's open sleeve edge.)
  const step = 0.001, at = (F) => (z) => [z, sec(F)(z)]
  const RR = stationFns([[R0 - 0.12, RX, RY, RH * 1.01, RH * 1.01, RH * 0.98], [R0 - 0.45, RX, RY, RH * 1.01, RH * 1.01, RH * 0.98]])
  const zA = adaptiveRows(cosSteps(R0 - 0.119, R0, 16), sec(HR), TOL), zC = uniq([...adaptiveRows(cosSteps(R1, R0 - 0.451, 40), sec(HR), TOL), LZ + 0.72, LZ - 0.72])   // (two rows either side of the well: shorter faces for its cut)
  emit(`_rfront = paint(${loftOf(zA.map(at(HR)), SEG_R)})`)
  emit(`_rrim = trim(${loftOf([[R0 - 0.45 - step, sec(HR)(R0 - 0.45 - step)], ...[R0 - 0.45, R0 - 0.12].map(at(RR)), [R0 - 0.119, sec(HR)(R0 - 0.119)]], SEG_R)})`)
  emit(`_rback = paint(${loftOf(zC.map(at(HR)), SEG_R)})`)
  const k = (0.46 - 0.5) / ((R1 - 0.1) - (NZ + 0.05))   // liner wall slope, through brute.py's (NZ + 0.05, 0.5) and (R1 − 0.1, 0.46)
  if (SQ) {
    emit(`_nozzle = metal(${loftOf([sqr(NZ, 0.56), sqr(NZ + 0.12, 0.62), sqr(R1 - 0.1, 0.64), sqr(R1 + 0.08, 0.605)], SEG_R)})`)
    emit(`_liner = carbon(${loftOf([sqr(NZ - 0.1, 0.5 - k * 0.15), sqr(R1 - 0.1, 0.46), sqr(R1 + 0.05, 0.415)], SEG_R)})`)
  } else {
    emit(`_nozzle = metal(${solidRev([[R1 + 0.08, 0.605], [R1 - 0.1, 0.64], [NZ + 0.12, 0.62], [NZ, 0.56], [NZ + 0.05, 0.51]], 36, RX, RY)})`)
    emit(`_liner = carbon(${solidRev([[NZ - 0.1, 0.5 - k * 0.15], [R1 - 0.1, 0.46], [R1 + 0.05, 0.415]], 36, RX, RY)})`)
  }
  emit(`_well = carbon(${vert(`${solidRev([[-0.1, 0.64], [0.3, 0.64]], 36, 0, 0)} | rot(0, 0, 5)`, RX, LT, LZ)})`)   // (turned half a step: no vertex on the housing's top centre line)
  partRaw('rear_house', '_rfront | add(_rrim) | add(_rback) | add(_nozzle) | cut(_liner) | cut(_well)', { mirror: true, smooth: 50, note: `Rear housing ${zA.length + zC.length + 4} rows × ${SEG_R} (Blender 21 × 32 + rim 4), rim and nozzle in one solid; liner and lift-fan well cut in.` })
  // [fix] turbine rings: tori floating 1.4 cm and 2.6 cm inside the liner; now 3-sided rings on its wall (same inner edge).
  const wall = (z) => (z <= R1 - 0.1 ? 0.5 + k * (z - (NZ + 0.05)) : 0.46 + (0.415 - 0.46) * (z - (R1 - 0.1)) / 0.15)
  if (SQ) {
    ;[[NZ + 0.3, 0.41], [NZ + 0.48, 0.35]].forEach(([z, rA], i) => part(`turbine_${i + 1}`, 'gun', sqRing(z - 0.03, z + 0.03, wall(z) + 0.01, rA), { mirror: true, smooth: 40 }))
    part('hot', 'hot', loftOf([sqr(R1 + 0.035, 0.425), sqr(R1 + 0.06, 0.425)], SEG_R), { mirror: true, smooth: 40 })
  } else {
  ;[[NZ + 0.3, 0.41], [NZ + 0.48, 0.35]].forEach(([z, rA], i) => part(`turbine_${i + 1}`, 'gun', ringMeridian([[z, rA], [z + 0.03, wall(z + 0.03) + 0.01], [z - 0.03, wall(z - 0.03) + 0.01]], 28, RX, RY), { mirror: true, smooth: 60 }))
  part('hot', 'hot', solidRev([[R1 + 0.035, 0.425], [R1 + 0.06, 0.425]], 32, RX, RY), { mirror: true, smooth: 50, note: 'Hot core: the liner\'s floor (it was behind the housing\'s end wall).' })
  }
  // [fix] band: a 32-sided torus half sunk in the 40-sided nozzle; now a 3-sided ring on the nozzle, as proud as before.
  if (SQ) part('nozzle_band', 'trim', sqRing(R1 - 0.15, R1 - 0.09, 0.665, 0.6), { mirror: true, smooth: 40 })
  else part('nozzle_band', 'trim', triRing(R1 - 0.12, 0.685, 0.63, 0.03, 36, RX, RY), { mirror: true, smooth: 60 })
  // Nozzle petals (as VANGUARD's): 16 flaps lying flush on the nozzle between the band and the lip's curl (v1 hugged the
  // curl itself, 26° in: side flaps 'step past the rim'; flush-before-the-lip won 4-0 on LANCE and BULWARK).
  if (!SQ) petalCollar(part, { name: 'petal', cx: RX, cy: RY, z: -2.215, r: 0.636, n: 16, len: 0.18, t: 0.014, tilt: -4, mirror: true })
}
{ // Lift fan on top. [fix] collar: the housing's top rounds off toward its sides, so the collar's foot hung 3 cm over it
  // there; its walls now reach 12 cm into the housing all round. Rim: brute.py's torus (32 around, Blender 40).
  part('lift_collar', 'paint', vert(ringMeridian([[-0.12, 0.74], [CH * 0.8, 0.74], [CH, 0.71], [CH, 0.64], [CH * 0.75, 0.62], [-0.12, 0.62]], 36, 0, 0), RX, LT, LZ), { mirror: true, smooth: 50 })
  part('lift_rim', 'trim', vert(torusRing(0.685, 0.04, CH, 32, 5, 0, 0), RX, LT, LZ), { mirror: true, smooth: 60 })
  for (let i = 0; i < 16; i++) { const a = 2 * Math.PI * i / 16
    part(`lift_blade_${i + 1}`, 'gun', boxAt([0.06, 0.02, 0.42], [RX + 0.33 * Math.cos(a), LT + 0.02, LZ + 0.33 * Math.sin(a)], [0.35, -a + Math.PI / 2, 0]), { mirror: true, flat: true, note: i ? '' : 'Lift fan: 16 blades on the hub, over the dark well floor.' }) }
  part('lift_hub', 'metal', vert(solidRev([[-0.13, 0.13], [0.01, 0.13]], 20, 0, 0), RX, LT, LZ), { mirror: true, smooth: 50 })
}
{ // Outer flank: access panel with two bolts, a grille with slats (brute.py: all seated already).
  const SX = RX + RH
  part('access_panel', 'gun', boxAt([0.06, 0.6, 0.9], [SX - 0.01, RY + 0.15, R0 - 1.0], [0, 0, 0], 0.02), { mirror: true, smooth: 30 })
  ;[-0.3, 0.3].forEach((dz, i) => part(`panel_bolt_${i + 1}`, 'metal', boxAt([0.05, 0.06, 0.06], [SX + 0.02, RY + 0.4, R0 - 1.0 + dz]), { mirror: true, flat: true }))
  part('grille', 'carbon', boxAt([0.08, 0.42, 0.62], [SX - 0.01, RY - 0.4, R1 + 0.6], [0, 0, 0], 0.02), { mirror: true, smooth: 30 })
  ;[-0.2, -0.07, 0.06, 0.19].forEach((dz, i) => part(`grille_slat_${i + 1}`, 'gun', boxAt([0.07, 0.4, 0.04], [SX + 0.01, RY - 0.4, R1 + 0.6 + dz]), { mirror: true, flat: true }))
}

// ── Engine bay between front and rear: short and crammed.
{
  part('core', 'gun', solidRev([[F1 + 0.05, 0.56], [F1 - 0.05, 0.6], [R0 + 0.05, 0.6], [R0 - 0.05, 0.56]], 28, MX, MY), { mirror: true, smooth: 40 })
  const flange3 = (R, t, z) => ringMeridian([[z, R + t], [z + 0.866 * t, R - 0.5 * t], [z - 0.866 * t, R - 0.5 * t]], 24, MX, MY)
  ;[[F1 - 0.1, F1 - 0.4, 0.74, 'brass'], [F1 - 0.55, F1 - 0.75, 0.7, 'gun']].forEach(([z0, z1, r, m], i) => {
    part(`stage_${i + 1}`, m, solidRev([[z0, r * 0.94], [z0 - 0.03, r], [z1 + 0.03, r], [z1, r * 0.94]], 28, MX, MY), { mirror: true, smooth: 40 })
    part(`flange_${i + 1}`, 'metal', `${flange3(r + 0.01, 0.025, z0 - 0.02)}\n  | add(${flange3(r + 0.01, 0.025, z1 + 0.02)})`, { mirror: true, smooth: 60, note: i ? '' : 'Flanges: 3-sided rings (Blender: 4-sided tori).' })
  })
  const zc = (F1 + R0) / 2
  part('pump', 'gun', boxAt([0.34, 0.5, 0.7], [MX + 0.72, MY + 0.05, zc], [0, 0, 0], 0.04), { mirror: true, smooth: 30 })
  part('pump_motor', 'metal', solidRev([[zc + 0.25, 0.14], [zc - 0.25, 0.14]], 14, MX + 0.92, MY + 0.05), { mirror: true, smooth: 50 })
  ;[[0.62, -0.4, 0.16], [-0.62, 0.3, 0.14], [0.55, 0.45, 0.12]].forEach(([dx, dy, r], i) => {
    const h = (F1 - R0 - 0.1) / 2
    part(`tank_${i + 1}`, 'metal', solidRev([[zc + h, r], [zc - h, r]], 16, MX + dx, MY + dy), { mirror: true, smooth: 50 })
    part(`tank_band_${i + 1}`, 'trim', `${solidRev([[F1 - 0.15 + 0.035, r * 1.08], [F1 - 0.15 - 0.035, r * 1.08]], 16, MX + dx, MY + dy)}\n  | add(${solidRev([[R0 + 0.15 + 0.035, r * 1.08], [R0 + 0.15 - 0.035, r * 1.08]], 16, MX + dx, MY + dy)})`, { mirror: true, smooth: 50 })
  })
  part('compressor', 'gun', boxAt([0.5, 0.32, 0.6], [MX - 0.15, MY + 0.72, zc], [0, 0, 0], 0.04), { mirror: true, smooth: 30 })
  for (let k = 0; k < 3; k++) part(`bundle_${k + 1}`, k === 1 ? 'brass' : 'trim', tubeAt([[MX - 0.7, MY - 0.2 + k * 0.1, F1 + 0.1], [MX - 0.74, MY - 0.2 + k * 0.1, zc], [MX - 0.7, MY - 0.2 + k * 0.1, R0 - 0.1]], 0.035), { mirror: true, smooth: 60 })
  part('valve', 'gun', boxAt([0.18, 0.2, 0.2], [MX + 0.78, MY + 0.05, zc - 0.3], [0, 0, 0], 0.02), { mirror: true, smooth: 30 })
  // [fix] manifold: hung 1 cm under the core; 2 cm taller (its underside where it was) so its top meets the core.
  part('manifold', 'carbon', boxAt([0.6, 0.2, 0.9], [MX, MY - 0.69, zc], [0, 0, 0], 0.03), { mirror: true, smooth: 30 })
  ;[[2.3, 'trim'], [3.4, 'brass'], [4.6, 'trim']].forEach(([a, col], i) => {
    const px = MX + 0.66 * Math.cos(a), py = MY + 0.66 * Math.sin(a)
    part(`pipe_${i + 1}`, col, tubeAt([[px, py, F1 + 0.05], [px, py, zc], [px, py, R0 - 0.05]], 0.05), { mirror: true, smooth: 60 })
    part(`clamp_${i + 1}`, 'gun', `${solidRev([[F1 - 0.02 + 0.035, 0.08], [F1 - 0.02 - 0.035, 0.08]], 10, px, py)}\n  | add(${solidRev([[R0 + 0.02 + 0.035, 0.08], [R0 + 0.02 - 0.035, 0.08]], 10, px, py)})`, { mirror: true, smooth: 50 })
  })
}

// ── Thick box beams from the cabin to the modules, the shoulders over the bay.
;[[(F1 + R0) / 2, 0.92, 0.5], [R1 + 1.2, 1.0, 0.9]].forEach(([z, y, d], i) => part(`beam_${i + 1}`, 'gun', boxAt([1.0, 0.42, d], [1.35, y, z], [0, 0, 0], 0.05), { mirror: true, smooth: 30 }))
{ // Shoulders: the hull's upper flank reaching out to the modules (brute.py's 5-sided section, exact as a sheet; a
  // midpoint on its long straight inner side keeps Sculta's strict check happy).
  const F = stationFns([[3.95, 1.15, 1.4, 0.05, 0.05, 0.05], [3.6, 1.18, 1.46, 0.3, 0.12, 0.2], [-1.2, 1.18, 1.5, 0.3, 0.12, 0.2], [-1.8, 1.15, 1.46, 0.05, 0.05, 0.05]])
  const PR = [[1, 0], [0.6, 1], [-1, 1], [-1, 0], [-1, -1], [0.6, -0.6]]
  const s = (z) => { const [cx, cy, a, t, b] = F.at(z); return PR.map(([u, v]) => [cx + u * a, cy + (v >= 0 ? v * t : v * b)]) }
  const zs = adaptiveRows(cosSteps(F.z0, F.z1, 30), s, 0.004)
  part('shoulder', 'paint', sheetPart(s, zs), { mirror: true, smooth: 50, note: `Shoulders ${zs.length} rows (Blender 31).` })
}

// ── Cabin: a tall faceted wedge, as tall as the modules, pressed against them (brute.py's 12-sided section, exact as a
// thin sheet). [fix] its nose tip, open in brute.py, is capped; its tail is bored for the recessed thruster (below).
const HEX = [[1.0, 0.0], [0.86, 0.6], [0.5, 0.95], [0.0, 1.0], [-0.5, 0.95], [-0.86, 0.6], [-1.0, 0.0], [-0.8, -0.6], [-0.4, -0.95], [0.0, -1.0], [0.4, -0.95], [0.8, -0.6]]
const CAB = [[4.92, 0, 0.62, 0.05, 0.02, 0.03], [4.86, 0, 0.62, 0.2, 0.07, 0.09], [4.76, 0, 0.63, 0.35, 0.12, 0.16], [4.6, 0, 0.64, 0.46, 0.16, 0.22], [3.9, 0, 0.86, 0.94, 0.66, 0.4], [2.6, 0, 1.02, 1.12, 1.08, 0.5], [0.6, 0, 1.06, 1.14, 1.18, 0.52],
  [-0.9, 0, 1.04, 1.12, 1.08, 0.52], [-1.9, 0, 0.98, 0.94, 0.86, 0.46], [-2.4, 0, 0.94, 0.64, 0.56, 0.4]]
const FC = stationFns(CAB), cabSec = (z) => { const [cx, cy, a, t, b] = FC.at(z); return HEX.map(([u, v]) => [cx + u * a, cy + (v >= 0 ? v * t : v * b)]) }
const zCab = adaptiveRows(cosSteps(FC.z0, FC.z1, 64), cabSec, 0.005)
const zsC = CAB.map((c) => c[0]).sort((a, b) => a - b), top = monoCubic(zsC, zsC.map((z) => { const c = CAB.find((q) => q[0] === z); return c[2] + c[4] }))
/** The cabin's upper (up) or lower surface height at (x, z): piecewise linear across the 12-sided section. */
const cabY = (x, z, up = true) => { const S = cabSec(z), half = up ? [0, 1, 2, 3] : [0, 11, 10, 9], ax = Math.abs(x)
  for (let k = 0; k < 3; k++) { const A = S[half[k]], B = S[half[k + 1]]; if (ax <= A[0] && ax >= B[0]) return A[1] + (B[1] - A[1]) * (A[0] - ax) / (A[0] - B[0]) } return S[half[3]][1] }
emit(`_tailbore = carbon(${solidRev([[-2.3, 0.31], [-2.5, 0.31]], 40, 0, 0.94)})`)
part('cabin', 'paint', `${sheetPart(cabSec, zCab)}\n  | cut(_tailbore)`, { smooth: 52, note: `Cabin ${zCab.length} rows (Blender 49).` })
{ // [fix] stripe: a flat plank on the cabin's peaked top, its centre cubic through only 4 heights: its edges floated
  // 2.8 cm over the roof and the ridge broke through it near its back end (a white diamond, plain from the chase cam).
  // Now it lies on the roof's two facets, as thick and as proud (1.8 cm) at the ridge as before.
  const zs = adaptiveRows(cosSteps(-2.3, -0.2, 24), (z) => [-0.22, 0, 0.22].map((x) => [x, cabY(x, z)]), 0.001)
  part('stripe', 'trim', patch(zs.map((z) => [-0.22, 0, 0.22].map((x) => [x, cabY(x, z) + 0.006, z])).reverse(), 0.024), { smooth: 80 })
}
// ── Canopy: a raised faceted glass house with a frame.
const TOP = top(1.6)
{ // [fix] brute.py set the glass and its frame on one level (TOP − 5/6 cm) while the roof falls away toward the nose: the
  // frame's front hung up to 14 cm over the roof, the glass's sides up to 19 cm (a gap under the canopy's front half). Both
  // now stand on the roof: the frame keeps its own height and sits down on the roof; the glass keeps its top line and
  // reaches down into the frame.
  const base = (a, z) => Math.min(TOP - 0.06, cabY(a, z) - 0.01)
  const FR = hullF([[3.0, 0, TOP - 0.06, 0.1, 0.12, 0.03, 2.4], [2.5, 0, TOP - 0.06, 0.46, 0.13, 0.03, 2.4], [1.6, 0, TOP - 0.06, 0.58, 0.14, 0.03, 2.4], [0.5, 0, TOP - 0.06, 0.54, 0.13, 0.03, 2.4], [0.0, 0, TOP - 0.06, 0.1, 0.12, 0.03, 2.4]])
  const FRb = { ...FR, at: (z) => { const [cx, , rx, ryt, ryb, n] = FR.at(z); return [cx, base(rx, z), rx, ryt, ryb, n] } }
  const frSec = (z) => { const [cx, cy, rx, ryt, ryb, n] = FRb.at(z); return superellipse(cx, cy, rx, ryt, ryb, n, 20) }
  part('canopy_frame', 'gun', symLoft(topFirst(FRb, 20), hullRows(FRb, frSec, 24, 0.003), 20, 0.58, 0.14), { smooth: 50, note: 'Canopy frame (Blender 24 × 25).' })
  const GL = stationFns([[2.9, 0, TOP - 0.05, 0.08, 0.04, 0.02], [2.5, 0, TOP - 0.05, 0.48, 0.34, 0.02], [1.6, 0, TOP - 0.05, 0.6, 0.56, 0.02], [0.5, 0, TOP - 0.05, 0.56, 0.5, 0.02], [0.1, 0, TOP - 0.05, 0.08, 0.04, 0.02]])
  const PRF = [...Array.from({ length: 15 }, (_, i) => { const t = i * Math.PI / 14; return [Math.cos(t), Math.sin(t) ** 0.8] }), [0, -1]]
  const gSec = (z) => { const [cx, cy0, a, t, b] = GL.at(z), cy = Math.min(cy0, cabY(a, z) - 0.01), tt = t + (cy0 - cy); return PRF.map(([u, v]) => [cx + u * a, cy + (v >= 0 ? v * tt : v * b)]) }
  const zG = adaptiveRows(cosSteps(0.1, 2.9, 28), gSec, 0.003)
  part('canopy', 'glass', symLoft(gSec, zG, 24, 0.6, 0.56), { smooth: 70, note: `Canopy glass ${zG.length} rows (Blender 29).` })
}
{ // Pilot: lib.py pilot(M, 0, TOP + 0.24, 1.3, 0.17), as ported for NEEDLE.
  const x = 0, y = TOP + 0.24, z = 1.3, r = 0.17 * 1.2, R = 2 * r
  const sph = (rr) => `sphere(${f(rr)}, segs=12) | rot(90, 0, 0)`
  const place = ` | scale(0.95, 1.08, 1.0) | move(${f(x)}, ${f(y)}, ${f(z)})`
  const t30 = Math.tan(Math.PI / 6), t15 = Math.tan(Math.PI / 12)
  emit(`_band30 = revolve([${[[0, -0.0005], [R, -R * t30], [R, R * t30], [0, 0.0005]].map(P2).join(', ')}], segs=16) | rot(-90, 0, 0)`)
  emit(`_front75 = extrude2d([${[[0, 0], [R, -R * t15], [R, -R], [-R, -R], [-R, -R * t15]].map(P2).join(', ')}], ${f(-R)}, ${f(R)}) | rot(-90, 0, 0)`)
  emit(`_visor_zone = _band30 | intersect(_front75)`)
  const w0 = 0.02 * r
  emit(`_crest_zone = extrude2d([${[[w0, 0], [w0 + R * t15, R], [-w0 - R * t15, R], [-w0, 0], [-w0 - R * t15, -R], [w0 + R * t15, -R]].map(P2).join(', ')}], 0, ${f(R)}) | rot(-90, 0, 0)`)
  part('helmet', 'helmet', sph(r) + place, { smooth: 80, note: 'Pilot (lib.py pilot(), as ported for NEEDLE).' })
  part('visor', 'carbon', `${sph(r * 1.03)} | intersect(_visor_zone)${place}`, { smooth: 80 })
  part('crest', 'trim', `${sph(r * 1.02)} | intersect(_crest_zone) | cut(_visor_zone)${place}`, { smooth: 80 })
  part('shoulders', 'gun', `sphere(1, segs=12) | scale(${f(r * 2.2)}, ${f(r * 0.9)}, ${f(r * 1.0)}) | move(${f(x)}, ${f(y - r * 1.35)}, ${f(z - r * 0.3)}) | bisect(normal=(0, 1, 0), offset=${f(TOP + 0.05)}, clear_inner=true)`, { smooth: 80, note: '[cut] shoulders: only the part above the frame (the rest was buried).' })
}
emit('# [cut] cab_vent ×6: between the cabin\'s side and the rear module\'s inner wall (a few pixels from 218 views): left out.')
emit('')
// ── Tail: a centre exhaust housing, the recessed thruster.
{ // [fix] the cabin's end wall closed the thruster 5 cm inside its metal rim: from behind one saw a white disc in a ring,
  // the liner and hot core hidden. The cabin is bored (above); the rim's liner now leads 11 cm in to the hot core.
  part('tail_housing', 'gun', solidRev([[-2.0, 0.48], [-2.25, 0.46], [-2.3, 0.4]], 40, 0, 0.94), { smooth: 40 })
  emit(`_tail_liner = carbon(${solidRev([[NZ - 0.1, 0.3 + 0.04 / 0.09 * 0.1], [-2.36, 0.26], [-2.33, 0.248]], 32, 0, 0.94)})`)   // (brute.py's liner line, through (NZ, 0.3))
  part('tail_nozzle', 'metal', `${solidRev([[-2.3, 0.32], [-2.4, 0.34], [NZ, 0.32]], 40, 0, 0.94)}\n  | cut(_tail_liner)`, { smooth: 40 })
  part('tail_hot', 'hot', solidRev([[-2.34, 0.256], [-2.325, 0.256]], 24, 0, 0.94), { smooth: 50 })
}
// ── Bumper: a U-frame from under each front housing, round the nose.
{
  const catmull = (ps, n = 10) => { const o = [], P = [ps[0], ...ps, ps[ps.length - 1]]
    for (let i = 1; i < P.length - 2; i++) { const [p0, p1, p2, p3] = [P[i - 1], P[i], P[i + 1], P[i + 2]]
      for (let k = 0; k < n; k++) { const t = k / n; o.push([0, 1, 2].map((j) => 0.5 * (2 * p1[j] + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t ** 3))) } }
    o.push(ps[ps.length - 1]); return o }
  part('bumper_mount', 'gun', tubeAt([[FX - 0.4, FY - FH + 0.05, F1 + 0.6], [FX - 0.5, 0.2, F0 + 0.2]], 0.08), { mirror: true, smooth: 60 })
  const path = catmull([[FX - 0.5, 0.2, F0 + 0.2], [FX - 0.6, 0.18, F0 + 0.75], [1.0, 0.18, F0 + 0.95], [-1.0, 0.18, F0 + 0.95], [-FX + 0.6, 0.18, F0 + 0.75], [-FX + 0.5, 0.2, F0 + 0.2]])
  const keep = [0]; for (let i = 1; i < path.length - 1; i++) { const a = path[keep[keep.length - 1]], b = path[i + 1], p = path[i]
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], ap = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], L = Math.hypot(...ab), u = Math.max(0, Math.min(1, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (L * L)))
    if (Math.hypot(ap[0] - u * ab[0], ap[1] - u * ab[1], ap[2] - u * ab[2]) > 0.002) keep.push(i) }
  keep.push(path.length - 1)
  part('bumper', 'gun', tubeAt(keep.map((i) => path[i]), 0.09, 12), { smooth: 60, note: `Bumper ${keep.length} path points (Blender 51).` })
  // [fix] post mounts: buried 10 cm inside the cabin's nose (the posts end inside it); now pads on the nose's underside
  // where each post enters.
  const p0 = [0.6, 0.18, F0 + 0.95], p1 = [0.38, 0.6, 4.3]
  part('bumper_post', 'gun', tubeAt([p0, p1], 0.08), { mirror: true, smooth: 60 })
  const inside = ([x, y, z]) => z <= FC.z1 && z >= FC.z0 && Math.abs(x) <= FC.at(z)[2] && y >= cabY(x, z, false) && y <= cabY(x, z, true)
  let lo = 0, hi = 1; for (let it = 0; it < 40; it++) { const m = (lo + hi) / 2, q = p0.map((v, j) => v + (p1[j] - v) * m); if (!inside(q)) lo = m; else hi = m }
  const q = p0.map((v, j) => v + (p1[j] - v) * lo)
  part('post_mount', 'gun', boxAt([0.2, 0.08, 0.2], [q[0], q[1], q[2]]), { mirror: true, flat: true })
  // [fix] glow strip: its underside sat within a millimetre of the bumper's bottom facet; now 6 mm below it.
  part('bumper_glow', 'glow', boxAt([1.8, 0.012, 0.06], [0, 0.09, F0 + 0.95]), { flat: true })
}
// ── Light accents (the user's pick, 2026-12-29; VANGUARD's kit): team-colour rims on the nozzle lips (no tip lenses).
lightKit(part, { rims: [...(SQ ? [] : [{ x: RX, y: RY, z: NZ + 0.012, r: 0.555, mirror: true }]), { x: 0, y: 0.94, z: NZ + 0.01, r: 0.32 }] })
if (SQ) part('rim_light_sq', 'neon', sqRing(NZ + 0.004, NZ + 0.022, 0.578, 0.538), { mirror: true, smooth: 40 })

// ── Game hooks (empties; added by hooks.mjs). Names as brute.py.
// [fix] number: brute.py's spot put the upper third of the digits behind the access panel (2 cm proud of the flank):
// 62% of them showed. Moved 15 cm down under the panel (the digits' top 3 cm below it), same station along the module.
// The flank curves in toward the bottom there, so numtilt@3.4 leans the plane with it (src/glbship.ts; + tips the face
// down-out on both sides): 3 mm off the flank at its closest, 1.3 cm at most (upright it would be 2.7 cm at the foot).
const numFit = (() => { const xs = (y) => { const v = (y - RY) / (y < RY ? RH * 0.97 : RH); return RX + RH * (1 - Math.abs(v) ** 5) ** 0.2 }
  const Py = RY - 0.4, t = 3.4 * Math.PI / 180, vs = Array.from({ length: 101 }, (_, k) => -0.1875 + 0.40625 * k / 100)   // the 0.8 m number's digits, plane v
  return [+Math.max(...vs.map((v) => xs(Py + v * Math.cos(t)) + 0.003 - v * Math.sin(t))).toFixed(4), Py, R0 - 1.0] })()
const hooks = [['nozzle_0', [-RX, RY, NZ]], ['nozzle_1@0.5', [0, 0.94, NZ]], ['nozzle_2', [RX, RY, NZ]], ...(SQ ? [['sqjet_0', [-RX, RY, NZ]], ['sqjet_2', [RX, RY, NZ]]] : []), ['wingtip', [RX + RH, RY + 0.3, R1 + 0.3]],
  ['number', numFit], ['numtilt@3.4', numFit]]
emit('# Game hooks (empty nodes, added after export by hooks.mjs from brute-hooks.json):')
for (const [nm, p] of hooks) emit(`#   ${nm.padEnd(14)} ${P3(p)}`)

fs.writeFileSync(new URL('./brute.sculta', import.meta.url), out.join('\n') + '\n')
fs.writeFileSync(new URL('./brute-hooks.json', import.meta.url), JSON.stringify(hooks.map(([name, pos]) => ({ name, pos })), null, 1))
console.log('wrote brute.sculta', out.length, 'lines; cabin rows', zCab.length)
