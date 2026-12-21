// The trailers' shots (trailer 2, NIGHT SHIFT, and trailer 3: the `t3-` and `o-` shots). See README.md here; cap.mjs for the fields.
import fs from 'node:fs'
const HERE = new URL('.', import.meta.url).pathname

const HUNT = `g.startHunt(); g.autopilot(true); g.autoFire(true)`
// Every frame in HUNT: invulnerable (the run stays the same), and the darts attack (the game's own straggler run-down).
const HEACH = `g.flight.ghost = 5; g.flight.hull = 100; for (const d of g.darts.list) if (d.alive && !d.dummy) d.commit = true`
// The hero ship's key light in YAKOU: one over the nose, one off each flank (craft frame: x right?, y up, z forward).
const KEYL = { lights: [[0, 4, 6, 26], [5, 2, 0, 12], [-5, 2, 0, 12]], dist: 30 }
const AUTO = `g.start(); g.autopilot(true); g.autoBurn(true); g.skipCountdown()`
const GRID = `g.start(); g.autopilot(true); g.autoBurn(true)`

// A camera in the player ship's frame (right r, up u, forward f, metres), looking at a point in the same frame.
// Any value can be an expression of S.t (output seconds). The heading is smoothed (kh per second) so steering
// twitches don't shake the frame; the camera never goes under the ground.
const ship = ({ r = 0, u = 2, f = -10, lr = 0, lu = 0.8, lf = 0, fov = 50, kh = 5, minUp = 1.2, roll = 0, who = 'g.player' }) => `
  const pl = ${who}, v = g.vis(pl), hRaw = v ? v.heading : pl.heading
  const AT = ${who === 'g.player' ? 'at' : 'v.craft.root.position'}
  if (S.hs === undefined) S.hs = hRaw; else { let d = hRaw - S.hs; d = Math.atan2(Math.sin(d), Math.cos(d)); S.hs += d * (1 - Math.exp(-${kh} * dt)) }
  R.shipPt(R.c, AT, S.hs, ${r}, ${u}, ${f})
  const gy = g.gh(R.c.x, R.c.z); if (R.c.y < gy + ${minUp}) R.c.y = gy + ${minUp}
  R.shipPt(R.d, AT, S.hs, ${lr}, ${lu}, ${lf})
  R.look(c, R.c, R.d, ${fov}, ${roll})
`
// A fixed (trackside) camera placed from the scouted path: at the point the ship reaches at race clock `clock`,
// `lat` m to its right, `up` m over the ground, `ahead` m further on; it pans to keep the ship (smoothed, k/s).
const pathOf = (course) => JSON.parse(fs.readFileSync(`${HERE}scout/${course}.path.json`, 'utf8'))
const fixed = ({ course, clock, lat = 30, up = 3, ahead = 0, fov = 30, fov1, k = 10, lu = 1, lead = 0 }) => {
  const P = pathOf(course), p = P.find((q) => q.c >= clock) ?? P[P.length - 1]
  const fx = Math.sin(p.h), fz = Math.cos(p.h)
  const x = p.x + fx * ahead - fz * lat, z = p.z + fz * ahead + fx * lat
  return `
    const gy = g.gh(${x}, ${z}); R.c.set(${x}, gy + ${up}, ${z})
    const pl = g.player; R.a.copy(at); R.a.y += ${lu}
    R.a.x += Math.sin(pl.heading) * ${lead}; R.a.z += Math.cos(pl.heading) * ${lead}
    if (!S.tg) S.tg = R.v().copy(R.a); else S.tg.lerp(R.a, 1 - Math.exp(-${k} * dt))
    R.look(c, R.c, S.tg, ${fov1 === undefined ? fov : `R.lerp(${fov}, ${fov1}, R.ss(S.t / S.dur))`})
  `
}
// Orbit round the ship (bullet time): angle a (degrees from straight behind, + to the right) eased a0 → a1 over
// output seconds t0 → t1, at distance d, height u, looking at the ship's centre + lu.
const orbit = ({ a0, a1, t0, t1, d = 14, u = 2, lu = 0.6, fov = 42, kh = 3, air = false }) => `
  const pl = g.player, v = g.vis(pl)
  const k = R.ease((S.t - ${t0}) / (${t1} - ${t0})), a = (${a0} + (${a1} - ${a0}) * k) * Math.PI / 180
  ${air ? `
  if (!S.qs) S.qs = q.clone(); else S.qs.slerp(q, 1 - Math.exp(-${kh} * dt))
  R.airPt(R.c, at, S.qs, Math.sin(a) * ${d}, ${u}, -Math.cos(a) * ${d})
  R.airPt(R.d, at, S.qs, 0, ${lu}, 0)` : `
  const hRaw = v ? v.heading : pl.heading
  if (S.hs === undefined) S.hs = hRaw; else { let dd = hRaw - S.hs; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); S.hs += dd * (1 - Math.exp(-${kh} * dt)) }
  R.shipPt(R.c, at, S.hs, Math.sin(a) * ${d}, ${u}, -Math.cos(a) * ${d})
  const gy = g.gh(R.c.x, R.c.z); if (R.c.y < gy + 1) R.c.y = gy + 1
  R.shipPt(R.d, at, S.hs, 0, ${lu}, 0)`}
  R.look(c, R.c, R.d, ${fov})
`
const pack = `
  let n = 0, best = -1e9; R.a.set(0, 0, 0)
  for (const r of g.race.racers) { const v = g.vis(r.p); if (!v) continue; const p = v.craft.root.position; R.a.add(p); n++; if (p.z > best) { best = p.z; R.b.copy(p) } }
  if (n) R.a.multiplyScalar(1 / n)
`

// A camera by a race train's head (BULLET LINE's express, LAST TRAIN): side s m to its right, u over its roof line,
// a m ahead of its nose; looking at the nose + la m along the line. The line's direction comes from the head's motion.
const train = ({ s = 70, u = 25, a = 140, la = -30, lu = 12, fov = 40, k = 4 }) => `
  const T = g.train && g.train.raceHead, RT = g.train && g.train.race
  if (!T || !T.on || !RT) return
  const H = R.v(T.x, RT.y + ${lu}, T.z)
  if (!S.ph) { S.ph = H.clone(); S.dir = R.v(0, 0, 1) }
  else { const d = R.v(H.x - S.ph.x, 0, H.z - S.ph.z); if (d.lengthSq() > 1e-4) S.dir.lerp(d.normalize(), 1 - Math.exp(-${k} * dt)).normalize(); S.ph.copy(H) }
  const fx = S.dir.x, fz = S.dir.z
  R.c.set(H.x + fx * (${a}) - fz * (${s}), H.y + (${u}), H.z + fz * (${a}) + fx * (${s}))
  R.d.set(H.x + fx * (${la}), H.y, H.z + fz * (${la}))
  R.look(c, R.c, R.d, ${fov})
`


// Over the shoulder in the air: behind and above the ship, looking at the nearest live dart.
const OTS = `
  if (!S.qs) S.qs = q.clone(); else S.qs.slerp(q, 1 - Math.exp(-4 * dt))
  R.airPt(R.c, at, S.qs, 3.5, 3, -18)
  let best = 1e12, tp = null
  for (const d of g.darts.list) if (d.alive) { const dd = d.pos.distanceToSquared(at); if (dd < best) { best = dd; tp = d.pos } }
  if (tp) R.a.copy(tp); else R.airPt(R.a, at, S.qs, 0, 0, 400)
  R.b.copy(at).lerp(R.a, 0.35)
  if (!S.tg) S.tg = R.v().copy(R.b); else S.tg.lerp(R.b, 1 - Math.exp(-4 * dt))
  R.look(c, R.c, S.tg, 52)
`


// The ship and the nearest dart in one frame: the camera off the line between them (side s, up u, scaled by their
// distance), looking at their midpoint, swinging a0 → a1 degrees round it. The dart's position is interpolated
// between its physics steps (it only moves once a step: at 3% speed that is a jump every ~28 frames).
const pair = ({ a0 = 0, a1 = 0, t0 = 0, t1 = 1, s = 0.8, u = 0.25, min = 34, fov = 56, bias = 0.5 }) => `
  let best = 1e12, dd = null
  for (const d of g.darts.list) if (d.alive) { const q2 = d.pos.distanceToSquared(at); if (q2 < best) { best = q2; dd = d } }
  if (!dd) return
  if (S.dref !== dd) { S.dref = dd; S.dp = dd.pos.clone(); S.dprev = dd.pos.clone(); S.dt0 = S.gt }
  if (!S.dp.equals(dd.pos)) { S.dprev.copy(S.dp); S.dp.copy(dd.pos); S.dt0 = S.gt }
  const al = Math.min(1, (S.gt - S.dt0) * 60)
  const D = R.v().copy(S.dprev).lerp(S.dp, al)
  const mid = R.v().copy(at).lerp(D, ${bias}), sep = Math.max(${min}, at.distanceTo(D))
  const line = R.v().subVectors(D, at).normalize(), up = R.v(0, 1, 0)
  const side = R.v().crossVectors(line, up).normalize()
  const k = R.ease((S.t - ${t0}) / (${t1} - ${t0})), a = (${a0} + (${a1} - ${a0}) * k) * Math.PI / 180
  const off = R.v().copy(side).multiplyScalar(Math.cos(a)).addScaledVector(line, Math.sin(a)).multiplyScalar(sep * ${s}).addScaledVector(up, sep * ${u})
  if (!S.cm) { S.cm = mid.clone(); S.co = off.clone() } else { const e = 1 - Math.exp(-6 * dt); S.cm.lerp(mid, e); S.co.lerp(off, e) }
  R.c.copy(S.cm).add(S.co)
  R.look(c, R.c, S.cm, ${fov})
`


// Bullet time on a pass: the camera rides in the ship's frame (angle a round it, distance d, height u), aimed at a
// point between the ship and the nearest dart (interpolated between its physics steps), so both stay in frame.
const pair2 = ({ a0 = 0, a1 = 0, t0 = 0, t1 = 1, d = 22, u = 3, bias = 0.38, fov = 58, kh = 3 }) => `
  if (!S.qs) S.qs = q.clone(); else S.qs.slerp(q, 1 - Math.exp(-${kh} * dt))
  let best = 1e12, dd = null
  for (const x of g.darts.list) if (x.alive) { const q2 = x.pos.distanceToSquared(at); if (q2 < best) { best = q2; dd = x } }
  const tt = S.btT !== undefined ? S.t - S.btT : -1
  const k = R.ease((tt - ${t0}) / (${t1} - ${t0})), a = (${a0} + (${a1} - ${a0}) * k) * Math.PI / 180
  R.airPt(R.c, at, S.qs, Math.sin(a) * ${d}, ${u}, -Math.cos(a) * ${d})
  let T = R.v().copy(at)
  if (dd) {
    if (S.dref !== dd) { S.dref = dd; S.dp = dd.pos.clone(); S.dprev = dd.pos.clone(); S.dt0 = S.gt }
    if (!S.dp.equals(dd.pos)) { S.dprev.copy(S.dp); S.dp.copy(dd.pos); S.dt0 = S.gt }
    const D = R.v().copy(S.dprev).lerp(S.dp, Math.min(1, (S.gt - S.dt0) * 60))
    if (D.distanceTo(at) < 260) T.lerp(D, ${bias})
  }
  if (!S.tg) S.tg = T.clone(); else S.tg.lerp(T, 1 - Math.exp(-8 * dt))
  R.look(c, R.c, S.tg, ${fov})
`


// Bullet time on the next pass: when a dart closes inside 600 m, ramp to 3% (0.3 s), hold 3.6 s, ramp back (0.5 s).
const BTPASS = `
  let best = 1e12; for (const d of g.darts.list) if (d.alive) best = Math.min(best, d.pos.distanceTo(g.flight.pos))
  if (S.btState === undefined) { S.btState = 0; S.prevBest = best }
  const closing = best < S.prevBest; S.prevBest = best
  if (S.btState === 0 && best < 600 && closing && S.t > 0.4) { S.btState = 1; S.btT = S.t }
  if (S.btState === 1) { const u = S.t - S.btT; if (u < 0.3) return 1 - 0.97 * u / 0.3; if (u < 3.9) return 0.03; if (u < 4.4) return 0.03 + 0.97 * (u - 3.9) / 0.5; S.btState = 2 }
  return 1
`


// ── Fly-bys: a trackside camera (placed from the scouted path) and a speed ramp keyed to the pass ──────────
// The camera stands where the ship will be at race clock `clock`, `lat` m to its side, `up` m over the ground,
// `ahead` m further on, and tracks the ship with an operator's lag in OUTPUT time (game time all but stops).
// FLY: when the ship comes within `near` m, ramp to `slow` in 0.15 s, hold `hold` s, snap back in 0.3 s.
const flyCam = ({ lead = 0.35, lat = 18, up = 2.5, fov = 34, k = 22, lu = 0.8 }) => `
  if (S.t < 0) return
  if (!S.camAt) {
    // Walk the course's centre line ahead of the ship (it bends: a straight lead missed by ~190 m), keep the ship's
    // offset from it, and stand lat m further out.
    const pl = g.player, v = g.vis(pl), h = v ? v.heading : pl.heading, fx = Math.sin(h), fz = Math.cos(h)
    const C = g.course, n = C.px.length
    let bi = 0, bd = 1e18
    for (let i = 0; i < n; i++) { const dx = C.px[i] - at.x, dz = C.pz[i] - at.z, d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i } }
    const nx0 = C.px[(bi + 1) % n] - C.px[bi], nz0 = C.pz[(bi + 1) % n] - C.pz[bi]
    const dir = nx0 * fx + nz0 * fz >= 0 ? 1 : -1
    const tan = (i) => { const a = (i + n) % n, b2 = (i + dir + n) % n; let ux = C.px[b2] - C.px[a], uz = C.pz[b2] - C.pz[a]; const l = Math.hypot(ux, uz) || 1; return [ux / l, uz / l] }
    const [u0x, u0z] = tan(bi), off = (at.x - C.px[bi]) * -u0z + (at.z - C.pz[bi]) * u0x
    const ahead = Math.max(250, pl.speed * ${lead})
    let j = bi, acc = 0
    for (let s2 = 0; s2 < n && acc < ahead; s2++) { const a = (j + n) % n, b2 = (j + dir + n) % n; acc += Math.hypot(C.px[b2] - C.px[a], C.pz[b2] - C.pz[a]); j = b2 }
    const [ux, uz] = tan(j), o = off + (${lat})
    const x = C.px[j] - uz * o, z = C.pz[j] + ux * o
    S.camAt = R.v(x, Math.max(g.gh(x, z), at.y - 3) + ${up}, z)
  }
  R.a.copy(at); R.a.y += ${lu}
  const odt = S.pt === undefined ? 0 : Math.max(0, S.t - S.pt); S.pt = S.t
  if (!S.tg) S.tg = R.v().copy(R.a); else S.tg.lerp(R.a, 1 - Math.exp(-${k} * odt))
  R.look(c, S.camAt, S.tg, ${fov})
`
const FLY = ({ slow = 0.04, ref = 1100, after = 0.45, pw = 1.1 } = {}) => `
  if (!S.camAt) return 1
  const d = S.camAt.distanceTo(g.player.pos)
  if (S.fs === undefined) { S.fs = 0; S.pd = d }
  const closing = d <= S.pd + 0.5; S.pd = Math.min(S.pd, d)
  if (S.fs === 0) { if (closing && d < ${ref}) S.fs = 1; else return 1 }
  if (S.fs === 1) { if (closing) return Math.max(${slow}, Math.min(1, Math.pow(d / ${ref}, ${pw}))); S.fs = 2; S.btT = S.t }
  if (S.fs === 2) { const u = S.t - S.btT; if (u < ${after}) return ${slow}; if (u < ${after} + 0.35) return ${slow} + (1 - ${slow}) * (u - ${after}) / 0.35; S.fs = 3 }
  return 1
`
const flyby = (name, course, clock, cam, opts = {}) => ({ name, key: opts.key, q: 'course=' + course, setup: AUTO, warm: clock, dur: opts.dur ?? 3.0, clean: true, speedFn: FLY(opts), rig: flyCam(cam) })


// A camera on the rival nearest you at the start of the shot: beside it, looking across at you as you go by.
const RIVAL = `
  if (S.t < 0) return
  if (!S.riv) { let best = 1e12; for (const r of g.race.racers) { if (!r.ai) continue; const v = g.vis(r.p); if (!v) continue; const d = v.craft.root.position.distanceToSquared(at); if (d < best) { best = d; S.riv = r } } }
  const v = g.vis(S.riv.p); if (!v) return
  const P = v.craft.root.position, h = v.heading
  if (S.hs === undefined) S.hs = h; else { let dd = h - S.hs; dd = Math.atan2(Math.sin(dd), Math.cos(dd)); S.hs += dd * (1 - Math.exp(-4 * dt)) }
  const side = ((at.x - P.x) * -Math.cos(h) + (at.z - P.z) * Math.sin(h)) > 0 ? -1 : 1
  R.shipPt(R.c, P, S.hs, 7 * side, 1.6, -9)
  R.b.copy(P).lerp(at, 0.55); R.b.y += 0.8
  if (!S.tg) S.tg = R.b.clone(); else S.tg.lerp(R.b, 1 - Math.exp(-6 * dt))
  R.look(c, R.c, S.tg, 44)
`
// The takedown: when your ship starts to wreck, ramp to 8% (0.2 s), hold 1.8 s, ramp back (0.4 s).
const CRASH = `
  if (S.cs === undefined) S.cs = 0
  if (S.cs === 0 && g.player.crashing && S.t > 0.2) { S.cs = 1; S.btT = S.t }
  if (S.cs === 1) { const u = S.t - S.btT; if (u < 0.2) return 1 - 0.92 * u / 0.2; if (u < 2.0) return 0.08; if (u < 2.4) return 0.08 + 0.92 * (u - 2.0) / 0.4; S.cs = 2 }
  return 1
`



// Ship looks (model + paint), rotated between shots as in the first trailer: bright bodies in YAKOU's night, dark
// ones against snow and salt.
const paint = (body, trim) => JSON.stringify({ body, trim, livery: 1, finish: 0, flame: 0 })
const LOOK = {
  W: { 'dbu-ship': '0', 'dbu-paint': paint(0xeef1f4, 0xff5a14) },
  Y: { 'dbu-ship': '1', 'dbu-paint': paint(0xf2d24a, 0x1a1a1a) },
  P: { 'dbu-ship': '2', 'dbu-paint': paint(0x1b1d24, 0xff3fa4) },
  G: { 'dbu-ship': '3', 'dbu-paint': paint(0xf2f2ea, 0x5fe02a) },
  C: { 'dbu-ship': '4', 'dbu-paint': paint(0x16324a, 0x29d3ff) },
  R: { 'dbu-ship': '5', 'dbu-paint': paint(0xd8dde2, 0xff3b30) },
  O: { 'dbu-ship': '3', 'dbu-paint': paint(0xe9e2d6, 0xff8a3d) },
  // More finishes (CHROME 3, PEARL 4, METALLIC 2) and liveries, so no two neighbouring shots share a look.
  K: { 'dbu-ship': '2', 'dbu-paint': JSON.stringify({ body: 0x121418, trim: 0xffc23a, livery: 3, finish: 3, flame: 0 }) },
  N: { 'dbu-ship': '0', 'dbu-paint': JSON.stringify({ body: 0xf4f6fb, trim: 0x18c8ff, livery: 2, finish: 4, flame: 0 }) },
  M: { 'dbu-ship': '4', 'dbu-paint': JSON.stringify({ body: 0xc41e2a, trim: 0xf2f2f2, livery: 4, finish: 2, flame: 0 }) },
}
const SIDE = (r) => ship({ r, u: 1.3, f: 1, lu: 0.8, lf: 2.5, fov: 46 })

export default [
  // ── ACT 0 · RED MESA, THE LONG DRAG ─────────────────────────────────────────
  {
    // Behind the grid, craning up over all twenty as the count runs (sun behind the camera).
    name: 'drag-crane', q: 'course=drag', setup: GRID, warm: 0.3, dur: 3.4, clean: true,
    rig: `
      const k = R.ease(S.t / 3.4), gy = g.gh(10, -400)
      R.c.set(10 + k * 8, gy + 4 + k * 30, -400 + k * 30)
      R.look(c, R.c, R.d.set(17, 10 + k * 2, -150), R.lerp(17, 22, k))
    `,
  },
  {
    name: 'drag-nozzle', q: 'course=drag', setup: GRID, warm: 1.4, dur: 2.2, clean: true,
    rig: ship({ r: '-4.6 + S.t * 0.5', u: 1.1, f: '-9.6 + S.t * 0.7', lr: 0.3, lu: 0.7, lf: -1.5, fov: 36 }),
  },
  {
    // THE pull-away: from behind the last row, the field launches and fans out into a V towards the mesas.
    name: 'drag-go', q: 'course=drag', setup: GRID, warm: 3.6, dur: 5.4, clean: true,
    speed: [[0, 1], [0.78, 1], [0.95, 0.32], [2.3, 0.32], [2.8, 1], [5.4, 1]],
    rig: `
      const gy = g.gh(4, -352)
      R.c.set(4, gy + 9 + S.t * 1.2, -352 + S.t * 4)
      R.look(c, R.c, R.d.set(4, gy + 3, 420), R.lerp(40, 26, R.ss((S.t - 2.4) / 2.6)))
    `,
  },
  {
    // In the field's path: they split round the lens in slow motion; the camera turns to watch them go.
    name: 'drag-split', q: 'course=drag', setup: GRID, warm: 3.9, dur: 4.4, clean: true,
    speed: [[0, 1], [0.6, 1], [0.8, 0.22], [2.9, 0.22], [3.3, 1], [4.4, 1]],
    rig: `
      ${pack}
      const gy = g.gh(22, 240)
      R.c.set(22, gy + 5.5, 240)
      if (!S.tg) S.tg = R.v().copy(R.a); else S.tg.lerp(R.a, 1 - Math.exp(-7 * dt))
      R.look(c, R.c, S.tg, 40)
    `,
  },
  {
    name: 'drag-away', q: 'course=drag', setup: GRID, warm: 4.6, dur: 3.0, clean: true,
    rig: `
      ${pack}
      const gy = g.gh(0, 40)
      R.c.set(0, gy + 40 + S.t * 6, 40)
      if (!S.tg) S.tg = R.v().copy(R.a); else S.tg.lerp(R.a, 1 - Math.exp(-6 * dt))
      R.look(c, R.c, S.tg, R.lerp(46, 16, R.ss(S.t / 3)))
    `,
  },

  // ── ACT 1 · YAKOU ───────────────────────────────────────────────────────────
  { name: 'neon-chase', key: KEYL, q: 'course=neon', setup: AUTO, warm: 15, dur: 3.6 },
  { name: 'neon-front', key: KEYL, q: 'course=neon', setup: AUTO, warm: 19, dur: 3.2, clean: true,
    rig: ship({ r: 1.8, u: 2.4, f: 11, lu: 1.0, lf: -1, fov: 42 }) },
  { name: 'neon-side', key: KEYL, q: 'course=neon', setup: AUTO, warm: 22, dur: 2.8, clean: true,
    rig: ship({ r: -7, u: 1.6, f: '3 - S.t * 2', lu: 0.9, lf: 1, fov: 50 }) },
  { name: 'rain-chase', key: KEYL, q: 'course=rainline', setup: AUTO, warm: 29.5, dur: 3.2 },
  { name: 'rain-corner', q: 'course=rainline', setup: AUTO, warm: 14.6, dur: 3.2, clean: true,
    rig: fixed({ course: 'rainline', clock: 16.4, lat: -70, up: 9, ahead: 40, fov: 46, k: 7 }) },
  { name: 'lantern-side', key: KEYL, q: 'course=lantern', setup: AUTO, warm: 11, dur: 3.0, clean: true,
    rig: ship({ r: -13, u: 2.6, f: 1, lu: 1.5, lf: 3, fov: 44, kh: 4 }) },
  { name: 'mirror-low', key: KEYL, q: 'course=mirror', setup: AUTO, warm: 9, dur: 3.0, clean: true,
    rig: ship({ r: -5, u: 1.1, f: -13, lu: 1, lf: 12, fov: 62 }) },
  { name: 'bullet-express', q: 'course=bullet', setup: GRID, warm: 1.0, dur: 5.5, clean: true,
    rig: train({ s: 60, u: 6, a: '220 - S.gt * 60', la: -60, lu: 14, fov: 44 }) },
  { name: 'skyway-wreck', q: 'course=skyway', setup: AUTO, warm: 10.5, dur: 4.5 },
  { name: 'scramble-corner', q: 'course=scramble', setup: AUTO, warm: 8.6, dur: 3.2, clean: true,
    rig: fixed({ course: 'scramble', clock: 10.3, lat: 70, up: 12, ahead: 50, fov: 48, k: 7 }) },
  { name: 'lasttrain-train', q: 'course=lasttrain', setup: AUTO, warm: 6, dur: 4.0, clean: true,
    rig: train({ s: 80, u: 18, a: '150 - S.t * 30', la: -60, lu: 16, fov: 42 }) },
  { name: 'lasttrain-nose', q: 'course=lasttrain', setup: AUTO, warm: 10, dur: 3.5, clean: true,
    rig: train({ s: 0, u: 30, a: 10, la: 3000, lu: 0, fov: 22 }) },

  // ── ACT 2 · SIX WORLDS, SPECIAL RACES ─────────────────────────────────────────
  { name: 'thunder-chase', q: 'course=thunderhead', setup: AUTO, warm: 12, dur: 5.0 },
  { name: 'thunder-low', q: 'course=thunderhead', setup: AUTO, warm: 17, dur: 3.2, clean: true,
    rig: ship({ r: 3, u: 1.6, f: 15, lu: 1.2, lf: -2, fov: 50 }) },
  { name: 'blackice-side', q: 'course=blackice', setup: AUTO, warm: 18, dur: 3.2, clean: true,
    rig: ship({ r: -10, u: 1.4, f: '1 - S.t', lu: 2.5, lf: 8, fov: 56 }) },
  { name: 'blackice-chase', q: 'course=blackice', setup: AUTO, warm: 21, dur: 3.0 },
  { name: 'ejecta-chase', q: 'course=ejecta', setup: AUTO, warm: 14, dur: 4.5 },
  { name: 'ejecta-wide', q: 'course=ejecta', setup: AUTO, warm: 24, dur: 3.2, clean: true,
    rig: ship({ r: -70, u: 45, f: 30, lu: 0, lf: 260, fov: 48, kh: 2 }) },
  { name: 'aval-intro', q: 'course=avalanche', setup: GRID, warm: 0.3, dur: 6.5 },
  { name: 'aval-back', q: 'course=avalanche', setup: AUTO, warm: 34, dur: 3.2, clean: true,
    rig: ship({ r: 3, u: 4, f: 26, lu: 3, lf: -300, fov: 42 }) },
  { name: 'cloud-break', q: 'course=cloudforest', setup: AUTO, warm: 20.5, dur: 4.5 },
  { name: 'cloud-side', q: 'course=cloudforest', setup: AUTO, warm: 24, dur: 3.4, clean: true,
    rig: ship({ r: -14, u: 3, f: '5 - S.t * 2', lu: 1.5, lf: 12, fov: 50, kh: 3 }) },
  { name: 'giants-chase', q: 'course=giants', setup: AUTO, warm: 14, dur: 4.0 },
  { name: 'giants-low', q: 'course=giants', setup: AUTO, warm: 18, dur: 3.2, clean: true,
    rig: ship({ r: 2.5, u: 1.5, f: 14, lu: 2.5, lf: -2, fov: 56 }) },
  { name: 'lost-pyramid', q: 'course=lostcity', setup: AUTO, warm: 24.5, dur: 3.5, clean: true,
    rig: ship({ r: -9, u: 2.2, f: 12, lu: 6, lf: -4, fov: 62, kh: 3 }) },
  { name: 'balloons-low', q: 'course=balloons', setup: AUTO, warm: 13.5, dur: 3.4, clean: true,
    rig: ship({ r: 0, u: 1.6, f: 16, lu: 10, lf: -6, fov: 60 }) },
  { name: 'balloons-chase', q: 'course=balloons', setup: AUTO, warm: 14.5, dur: 3.0 },
  { name: 'sulphur-chase', q: 'course=sulphur', setup: AUTO, warm: 15, dur: 3.0 },
  { name: 'crossing-chase', q: 'course=crossing', setup: AUTO, warm: 10, dur: 3.0 },

  // ── BULLET TIME 2 · MIRROR BAY, side by side ─────────────────────────────────
  // Time all but stops (3%) while the camera swings from behind round to the front of the pair.
  { name: 'bt-mirror', q: 'course=mirror', setup: AUTO, warm: 5.2, dur: 5.6, clean: true,
    speed: [[0, 1], [0.7, 1], [1.2, 0.03], [4.3, 0.03], [4.8, 1], [5.6, 1]],
    rig: orbit({ a0: -10, a1: 190, t0: 0.9, t1: 4.6, d: 22, u: 3.5, lu: 1.0, fov: 46 }) },
  { name: 'mirror-pack', key: KEYL, q: 'course=mirror', setup: AUTO, warm: 4, dur: 3.2, clean: true,
    rig: ship({ r: -16, u: 6, f: -26, lu: 1, lf: 30, fov: 50 }) },

  // ── ACT 4 · SPACE ────────────────────────────────────────────────────────────
  // Take off from YAKOU at night and climb straight up out of the air (no handover: it stays on the world page).
  { name: 'climb-up', q: 'course=neon', warm: 6.5, dur: 4.0,
    setup: `g.free(); g.force({ steer: 0, boost: true, burner: true, brake: false, strafe: 0, dodgeL: false, dodgeR: false })`,
    each: `if (S.gt > 4.5 && !S.fl) { S.fl = 1; g.force(null); g.fly(); g.flyForce(true); Object.assign(g.fc, { aim: null, pitch: 0.85, turn: 0, roll: 0, burner: true, throttle: true, brake: false }) }
           if (S.fl && g.flight.fwd.y > 0.8) g.fc.pitch = 0.05` },
  { name: 'climb-high', q: 'course=neon', warm: 20, dur: 4.0,
    setup: `g.free(); g.force({ steer: 0, boost: true, burner: true, brake: false, strafe: 0, dodgeL: false, dodgeR: false })`,
    each: `if (S.gt > 4.5 && !S.fl) { S.fl = 1; g.force(null); g.fly(); g.flyForce(true); Object.assign(g.fc, { aim: null, pitch: 0.85, turn: 0, roll: 0, burner: true, throttle: true, brake: false }) }
           if (S.fl && g.flight.fwd.y > 0.8) g.fc.pitch = 0.05` },
  { name: 'system', q: 'course=orbit', warm: 3, dur: 4.0,
    setup: `g.system(); g.flyForce(true); Object.assign(g.fc, { aim: null, pitch: 0, turn: 0.15, roll: 0, throttle: true, brake: false, burner: false })` },
  { name: 'aurora-chase', q: 'course=aurora', setup: AUTO, warm: 18, dur: 4.0 },
  { name: 'aurora-side', q: 'course=aurora', setup: AUTO, warm: 25, dur: 3.6, clean: true,
    rig: orbit({ a0: 70, a1: 110, t0: 0, t1: 3.6, d: 30, u: 4, lu: 0, fov: 50, air: true }) },
  { name: 'reentry-orbit', q: 'course=reentry', setup: AUTO, warm: 5, dur: 3.6 },
  { name: 'reentry-burn', q: 'course=reentry', setup: AUTO, warm: 13, dur: 4.0 },
  { name: 'reentry-dive', q: 'course=reentry', setup: AUTO, warm: 44, dur: 3.6 },
  { name: 'reentry-mesas', q: 'course=reentry', setup: AUTO, warm: 59, dur: 3.6 },

  // ── ACT 3 · HUNT over YAKOU (deterministic: the same run every time; darts attacking) ─────────
  { name: 'hunt-kill', key: KEYL, q: 'course=neon', setup: HUNT, each: HEACH, warm: 3.0, dur: 2.8 },
  { name: 'hunt-ots', q: 'course=neon', setup: HUNT, each: HEACH, warm: 10.4, dur: 2.6, clean: true, rig: OTS },
  // BULLET TIME 1: the head-on pass at 11.8 s (62 m) — time all but stops, the camera swings round the ship as the dart goes by.
  { name: 'bt-hunt', q: 'course=neon', setup: HUNT, each: HEACH, warm: 10.9, dur: 5.6, clean: true,
    speed: [[0, 1], [0.5, 1], [0.8, 0.035], [4.4, 0.035], [4.9, 1], [5.6, 1]],
    rig: orbit({ a0: 160, a1: -40, t0: 0.6, t1: 4.7, d: 18, u: 3, lu: 0.5, fov: 52, air: true }) },
  { name: 'bt-pass', q: 'course=neon', setup: HUNT, each: HEACH, warm: 8.0, dur: 11.0, clean: true, speedFn: BTPASS,
    rig: pair2({ a0: 150, a1: 20, t0: 0.0, t1: 4.4, d: 24, u: 4, bias: 0.4, fov: 60 }) },
  { name: 'hunt-pass', key: KEYL, q: 'course=neon', setup: HUNT, each: HEACH, warm: 17.8, dur: 2.4, clean: true,
    rig: orbit({ a0: 80, a1: 120, t0: 0, t1: 2.4, d: 22, u: 5, lu: 0, fov: 56, air: true }) },
  { name: 'hunt-chase2', key: KEYL, q: 'course=neon', setup: HUNT, each: HEACH, warm: 22.8, dur: 2.6 },

  // The end card's ground: the ship cruising through the system, slow and dark enough for the title (6.5 s).
  { name: 'endcard', q: 'course=orbit', warm: 3, dur: 6.6,
    setup: `g.system(); g.flyForce(true); Object.assign(g.fc, { aim: null, pitch: 0, turn: 0.08, roll: 0, throttle: true, brake: false, burner: false })` },

  // ── v3 ─────────────────────────────────────────────────────────────────────
  // grid macros and a lens-skim launch (RED MESA)
  { name: 'drag-macro', q: 'course=drag', setup: GRID, warm: 1.0, dur: 2.0, clean: true,
    rig: ship({ r: '-1.7 + S.t * 0.15', u: 0.45, f: '-5.8 + S.t * 0.5', lr: 0.4, lu: 0.5, lf: -2.2, fov: 15 }) },
  { name: 'drag-pads', q: 'course=drag', setup: GRID, warm: 2.0, dur: 1.6, clean: true,
    rig: ship({ r: '-4.2 + S.t * 0.4', u: 0.35, f: 1.5, lr: 0, lu: 0.1, lf: 0, fov: 24, minUp: 0.25 }) },
  { name: 'drag-lens', q: 'course=drag', setup: GRID, warm: 3.6, dur: 3.0, clean: true, speedFn: FLY({ ref: 260, slow: 0.05, after: 0.5 }),
    rig: flyCam({ lead: 0.35, lat: 0, up: 0.45, fov: 46, lu: 0.4 }) },
  // speed-ramped fly-bys, every world
  flyby('fly-neon', 'neon', 16.5, { lat: 10, up: 2.2, fov: 30 }),
  flyby('fly-lantern', 'lantern', 14.0, { lat: -10, up: 3, fov: 30 }, { key: KEYL }),
  flyby('fly-mirror', 'mirror', 12.0, { lat: 9, up: 1.2, fov: 32 }),
  flyby('fly-giants', 'giants', 16.0, { lat: -10, up: 1.8, fov: 30 }),
  flyby('fly-blackice', 'blackice', 20.0, { lat: 9, up: 0.9, fov: 32 }),
  flyby('fly-balloons', 'balloons', 15.0, { lat: -10, up: 1.5, fov: 32, lu: 1.5 }),
  flyby('fly-crossing', 'crossing', 11.0, { lat: 11, up: 2, fov: 30 }),
  flyby('fly-ejecta', 'ejecta', 16.0, { lat: -12, up: 2.5, fov: 30 }),
  flyby('fly-cloud', 'cloudforest', 24.0, { lat: 10, up: 2, fov: 32 }),
  // lens-skimming low passes: the ship crosses right over the camera
  flyby('low-neon', 'neon', 22.0, { lat: 0, up: 0.35, fov: 44, lu: 0.2 }, { slow: 0.05, key: KEYL }),
  flyby('low-blackice', 'blackice', 22.5, { lat: 0, up: 0.3, fov: 44, lu: 0.2 }, { slow: 0.05 }),
  // an overtake: a camera on the rival beside you as you go by (MIRROR BAY's tight pack)
  { name: 'pass-mirror', key: KEYL, q: 'course=mirror', setup: AUTO, warm: 4.6, dur: 2.6, clean: true, rig: RIVAL },
  // the threat behind, long lens
  { name: 'aval-tele', q: 'course=avalanche', setup: AUTO, warm: 34, dur: 2.6, clean: true,
    rig: ship({ r: 3, u: 4, f: 95, lu: 25, lf: -500, fov: 13 }) },
  // the eruption revealed: the drone rises off the ship
  { name: 'ejecta-reveal', q: 'course=ejecta', setup: AUTO, warm: 14, dur: 3.0, clean: true,
    rig: ship({ r: '-12 - S.t * 25', u: '4 + S.t * 75', f: '-14 - S.t * 30', lu: 0, lf: 420, fov: 56, kh: 2 }) },
  // the takedown: SKYWAY at the first wreck, slowed to 8% from a camera off its flank
  { name: 'skyway-takedown', key: KEYL, q: 'course=skyway', setup: AUTO, warm: 9.5, dur: 6.0, clean: true, speedFn: CRASH,
    rig: ship({ r: -26, u: 6, f: 8, lu: 1, lf: 0, fov: 40, kh: 3 }) },
  // HUNT in daylight over RED MESA's canyon country
  { name: 'hunt-mesa', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 3.5, dur: 2.6 },
  { name: 'hunt-mesa-orbit', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 7, dur: 2.6, clean: true,
    rig: orbit({ a0: 110, a1: 40, t0: 0, t1: 2.6, d: 16, u: 3, lu: 0, fov: 54, air: true }) },
  { name: 'hunt-mesa-low', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 11, dur: 2.4, clean: true,
    rig: orbit({ a0: -160, a1: -175, t0: 0, t1: 2.4, d: 14, u: -2, lu: 1, fov: 60, air: true }) },
  // BULLET TIME 2, closer: three ships side by side, then the snap back as they blast away from a camera left behind
  { name: 'bt-mirror2', key: KEYL, q: 'course=mirror', setup: AUTO, warm: 5.4, dur: 4.6, clean: true,
    speed: [[0, 1], [0.35, 1], [0.7, 0.03], [2.9, 0.03], [3.15, 1], [4.6, 1]],
    rig: `
      if (S.t < 3.0 || !S.hold) {
        ${orbit({ a0: -30, a1: 95, t0: 0.5, t1: 3.0, d: 13, u: 2.2, lu: 0.8, fov: 48 })}
        if (S.t >= 3.0) S.hold = c.position.clone()
      } else { R.look(c, S.hold, R.a.copy(at).setY(at.y + 1), 48) }
    ` },
  // the end card: the sunlit limb from low orbit
  { name: 'endcard2', q: 'course=reentry', setup: AUTO, warm: 3.6, dur: 7.0 },

  // fly-bys, closer and slower (the ship read as a light streak at 10 m and 4%)
  flyby('fly2-neon', 'neon', 16.5, { lat: 6, up: 1.8, fov: 26 }, { slow: 0.025, after: 0.55 }),
  flyby('fly2-mirror', 'mirror', 12.0, { lat: 5.5, up: 1.1, fov: 28 }, { slow: 0.025, after: 0.55, key: KEYL }),
  flyby('fly2-ejecta', 'ejecta', 16.0, { lat: -7, up: 2.0, fov: 26 }, { slow: 0.025, after: 0.55 }),
  flyby('fly2-blackice', 'blackice', 20.0, { lat: 6, up: 0.9, fov: 28 }, { slow: 0.025, after: 0.55 }),

  // ── v4: readability (round-2 critics) ─────────────────────────────────────────
  // the grid as a compressed wall, long lens from ahead-left
  { name: 'drag-tele', q: 'course=drag', setup: GRID, warm: 0.3, dur: 3.0, clean: true,
    rig: `
      const gy = g.gh(-260, 300)
      R.c.set(-260 + S.t * 6, gy + 3.5, 300)
      R.look(c, R.c, R.d.set(15, 10.5, -150), 7.5)
    ` },
  // telephoto pans: 150 m out, the ship a third of the frame, ramped to 8% through the pass
  flyby('tele-neon', 'neon', 16.5, { lat: 150, up: 8, fov: 8, k: 30, lead: 0.3 }, { slow: 0.08, ref: 900, after: 0.6 }),
  flyby('tele-ejecta', 'ejecta', 16.0, { lat: -140, up: 10, fov: 8, k: 30, lead: 0.3 }, { slow: 0.08, ref: 900, after: 0.6 }),
  flyby('tele-blackice', 'blackice', 20.0, { lat: 140, up: 5, fov: 8, k: 30, lead: 0.3 }, { slow: 0.08, ref: 900, after: 0.6 }),
  flyby('tele-giants', 'giants', 16.0, { lat: -120, up: 6, fov: 9, k: 30, lead: 0.3 }, { slow: 0.08, ref: 900, after: 0.6 }),
  flyby('tele-balloons', 'balloons', 15.0, { lat: -150, up: 6, fov: 8, k: 30, lead: 0.3 }, { slow: 0.08, ref: 900, after: 0.6 }),
  flyby('tele-crossing', 'crossing', 11.0, { lat: 150, up: 8, fov: 8, k: 30, lead: 0.3 }, { slow: 0.08, ref: 900, after: 0.6 }),
  // close side-tracking, ship large, one per world (the montage)
  { name: 'side-giants', q: 'course=giants', setup: AUTO, warm: 15, dur: 1.6, clean: true, rig: ship({ r: -6.5, u: 1.4, f: 1, lu: 0.8, lf: 2, fov: 46 }) },
  { name: 'side-balloons', q: 'course=balloons', setup: AUTO, warm: 14, dur: 1.6, clean: true, rig: ship({ r: 6.5, u: 1.0, f: 1, lu: 2.5, lf: 2, fov: 50 }) },
  { name: 'side-ejecta', q: 'course=ejecta', setup: AUTO, warm: 15, dur: 1.6, clean: true, rig: ship({ r: -6.5, u: 1.6, f: 1, lu: 1.5, lf: 3, fov: 46 }) },
  { name: 'side-crossing', q: 'course=crossing', setup: AUTO, warm: 10, dur: 1.6, clean: true, rig: ship({ r: 6.5, u: 1.4, f: 1, lu: 1.2, lf: 2, fov: 46 }) },
  { name: 'side-aval', q: 'course=avalanche', setup: AUTO, warm: 33, dur: 1.6, clean: true, rig: ship({ r: -6.5, u: 1.5, f: 1, lu: 2, lf: 3, fov: 48 }) },
  { name: 'side-sulphur', q: 'course=sulphur', setup: AUTO, warm: 15, dur: 1.6, clean: true, rig: ship({ r: 6.5, u: 1.2, f: 1, lu: 1, lf: 2, fov: 46 }) },
  // space, from the front: the glowing nose in the re-entry burn; the aurora behind
  { name: 'reentry-front', q: 'course=reentry', setup: AUTO, warm: 13, dur: 2.4, clean: true,
    rig: orbit({ a0: 172, a1: 160, t0: 0, t1: 2.4, d: 13, u: 2.2, lu: 0, fov: 50, air: true }) },
  { name: 'aurora-front', q: 'course=aurora', setup: AUTO, warm: 20, dur: 2.4, clean: true,
    rig: orbit({ a0: 165, a1: 150, t0: 0, t1: 2.4, d: 15, u: 3, lu: 0, fov: 50, air: true }) },
  // BULLET TIME 1 in daylight: a close orbit over RED MESA's canyon country in HUNT
  { name: 'bt-mesa', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 8, dur: 4.4, clean: true,
    speed: [[0, 1], [0.3, 1], [0.6, 0.03], [3.6, 0.03], [3.9, 1], [4.4, 1]],
    rig: orbit({ a0: 120, a1: -60, t0: 0.4, t1: 3.8, d: 11, u: 2, lu: 0.4, fov: 50, air: true }) },

  // key-light tests (YAKOU)
  { name: 'kt-front', q: 'course=neon', setup: AUTO, warm: 19, dur: 1.6, clean: true, key: KEYL,
    rig: ship({ r: 1.8, u: 2.4, f: 11, lu: 1.0, lf: -1, fov: 42 }) },
  { name: 'kt-side', q: 'course=lantern', setup: AUTO, warm: 11, dur: 1.6, clean: true, key: KEYL,
    rig: ship({ r: -13, u: 2.6, f: 1, lu: 1.5, lf: 3, fov: 44, kh: 4 }) },

  // ── v6: framings the film doesn't have yet (round-4 variety critic) ───────────
  { name: 'top-blackice', q: 'course=blackice', setup: AUTO, warm: 19, dur: 2.0, clean: true,
    rig: ship({ r: 0, u: '46 - S.t * 6', f: 2, lu: 0, lf: 4, fov: 50, kh: 3 }) },
  { name: 'reveal-crossing', q: 'course=crossing', setup: AUTO, warm: 9, dur: 2.4, clean: true,
    rig: ship({ r: '9 - 7 * R.ease(S.t / 2.4)', u: '16 - 14.5 * R.ease(S.t / 2.4)', f: '-30 + 48 * R.ease(S.t / 2.4)', lu: 0.8, lf: 0, fov: 46, kh: 3 }) },
  { name: 'low-third-neon', q: 'course=neon', setup: AUTO, warm: 17, dur: 2.0, clean: true, key: KEYL,
    rig: ship({ r: -4.5, u: 0.7, f: -9, lr: 1.5, lu: 0.9, lf: 10, fov: 56 }) },
  { name: 'reveal-giants', q: 'course=giants', setup: AUTO, warm: 17, dur: 2.4, clean: true,
    rig: ship({ r: '-7 + 5 * R.ease(S.t / 2.4)', u: '9 - 7.5 * R.ease(S.t / 2.4)', f: '-24 + 40 * R.ease(S.t / 2.4)', lu: 0.8, lf: 0, fov: 48, kh: 3 }) },

  // more daylight HUNT over the canyon (one location), and a warm end card
  { name: 'hunt-mesa-b', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 14, dur: 3.0 },
  { name: 'hunt-mesa-c', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 22, dur: 3.0 },
  { name: 'hunt-mesa-side', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 18, dur: 2.4, clean: true,
    rig: orbit({ a0: 95, a1: 80, t0: 0, t1: 2.4, d: 9, u: 1.2, lu: 0, fov: 50, air: true }) },
  { name: 'hunt-mesa-top', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 26, dur: 2.4, clean: true,
    rig: `
      if (!S.qs) S.qs = q.clone(); else S.qs.slerp(q, 1 - Math.exp(-3 * dt))
      R.airPt(R.c, at, S.qs, 0, 30, -8)
      R.look(c, R.c, R.d.copy(at), 46)
    ` },
  { name: 'endcard-cinder', q: 'course=ejecta', setup: AUTO, warm: 20, dur: 4.4, clean: true,
    rig: ship({ r: -70, u: '95 + S.t * 6', f: '120 + S.t * 40', lu: -40, lf: 900, fov: 50, kh: 1 }) },

  // the launch, readable: a camera locked low behind and beside the hero on the line; slow motion as it leaves;
  // bloom held down so the hull survives the burn
  { name: 'drag-launch', q: 'course=drag', setup: GRID, warm: 3.3, dur: 3.2, clean: true,
    speedFn: `
      if (S.ls === undefined) S.ls = 0
      if (S.ls === 0 && g.player.speed > 6) { S.ls = 1; S.btT = S.t }
      if (S.ls === 1) { const u = S.t - S.btT; if (u < 0.06) return 1 - 0.94 * u / 0.06; if (u < 1.5) return 0.06; if (u < 1.9) return 0.06 + 0.94 * (u - 1.5) / 0.4; S.ls = 2 }
      return 1
    `,
    each: `if (g.post && g.post.bloom) g.post.bloom.strength = Math.min(g.post.bloom.strength, 0.35)`,
    rig: `
      if (!S.cam0) { const v = g.vis(g.player), h = v ? v.heading : g.player.heading; S.cam0 = R.shipPt(R.v(), at, h, -5.5, 1.3, -10); S.h0 = h }
      R.a.copy(at); R.a.y += 0.6
      R.look(c, S.cam0, R.a, 40)
    ` },

  // ── v8: back to the first trailer's speed — the game's own cameras and speed effects on, the Mach number on screen,
  //    a different ship and paint from shot to shot, close low angles, no panning orbits outside bullet time ─────────
  { name: 'v8-neon-hud', q: 'course=neon', setup: AUTO, warm: 15, dur: 3.0, hud: 'mach', key: KEYL, ls: LOOK.G },
  { name: 'v8-neon-front', q: 'course=neon', setup: AUTO, warm: 19, dur: 2.2, key: KEYL, ls: LOOK.Y, rig: ship({ r: 1.8, u: 2.0, f: 10, lu: 0.9, lf: -1, fov: 44 }) },
  { name: 'v8-lantern-side', q: 'course=lantern', setup: AUTO, warm: 11, dur: 2.2, key: KEYL, ls: LOOK.W, rig: SIDE(-8) },
  { ...flyby('v8-fly-mirror', 'mirror', 12.0, { lat: 5.5, up: 1.1, fov: 28 }, { slow: 0.025, after: 0.55, key: KEYL }), ls: LOOK.R },
  { name: 'v8-takedown', q: 'course=skyway', setup: AUTO, warm: 9.5, dur: 6.0, speedFn: CRASH, key: KEYL, ls: LOOK.O,
    rig: ship({ r: -22, u: 5, f: 8, lu: 1, lf: 0, fov: 40, kh: 3 }) },
  { name: 'v8-rain-hud', q: 'course=rainline', setup: AUTO, warm: 30, dur: 2.4, hud: 'mach', key: KEYL, ls: LOOK.R },
  { name: 'v8-aval-chase', q: 'course=avalanche', setup: AUTO, warm: 34, dur: 2.4, ls: LOOK.C },
  { name: 'v8-blackice-chase', q: 'course=blackice', setup: AUTO, warm: 21, dur: 2.4, ls: LOOK.G },
  { name: 'v8-blackice-side', q: 'course=blackice', setup: AUTO, warm: 18, dur: 1.8, ls: LOOK.G, rig: SIDE(-9) },
  { name: 'v8-ejecta-hud', q: 'course=ejecta', setup: AUTO, warm: 14, dur: 2.4, hud: 'mach', ls: LOOK.W },
  { name: 'v8-ejecta-side', q: 'course=ejecta', setup: AUTO, warm: 15.5, dur: 1.8, ls: LOOK.W, rig: SIDE(-7) },
  { name: 'v8-giants-chase', q: 'course=giants', setup: AUTO, warm: 14, dur: 2.4, ls: LOOK.Y },
  { name: 'v8-giants-low', q: 'course=giants', setup: AUTO, warm: 18, dur: 1.8, ls: LOOK.Y, rig: ship({ r: 2.5, u: 1.4, f: 13, lu: 2.2, lf: -2, fov: 56 }) },
  { name: 'v8-balloons-chase', q: 'course=balloons', setup: AUTO, warm: 14.5, dur: 2.4, ls: LOOK.C },
  { name: 'v8-balloons-low', q: 'course=balloons', setup: AUTO, warm: 13.5, dur: 1.8, ls: LOOK.C, rig: ship({ r: 0, u: 1.5, f: 15, lu: 9, lf: -6, fov: 60 }) },
  { name: 'v8-cloud', q: 'course=cloudforest', setup: AUTO, warm: 21.5, dur: 3.0, ls: LOOK.R },
  { name: 'v8-crossing-side', q: 'course=crossing', setup: AUTO, warm: 10, dur: 1.8, ls: LOOK.P, rig: SIDE(7) },
  { name: 'v8-crossing-chase', q: 'course=crossing', setup: AUTO, warm: 11, dur: 2.4, ls: LOOK.P },
  { name: 'v8-sulphur-chase', q: 'course=sulphur', setup: AUTO, warm: 15, dur: 2.4, ls: LOOK.O },
  { name: 'v8-thunder-chase', q: 'course=thunderhead', setup: AUTO, warm: 14, dur: 2.4, ls: LOOK.W },
  { name: 'v8-hunt-chase', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 4, dur: 2.4, ls: LOOK.R },
  { name: 'v8-hunt-side', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 18, dur: 2.0, ls: LOOK.R,
    rig: orbit({ a0: 92, a1: 92, t0: 0, t1: 2, d: 9, u: 1.2, lu: 0, fov: 50, air: true }) },
  { name: 'v8-hunt-chase2', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 14, dur: 2.4, ls: LOOK.R },
  { name: 'v8-mirror-hud', q: 'course=mirror', setup: AUTO, warm: 8, dur: 2.4, hud: 'mach', key: KEYL, ls: LOOK.Y },

  // ── v10 opening (the user's own design from trailer 1, captured properly) ────────────────────────────────────
  // A far telephoto across the empty drag strip at dawn, scrub in front; long quiet; the pack blasts across in
  // slow motion (10%, only while it crosses), then gone.
  { name: 'o-tele', q: 'course=drag', setup: GRID, warm: 0.4, dur: 9.0, clean: true, ls: LOOK.W,
    speedFn: `
      let lead = -1e9; for (const r of g.race.racers) { const v = g.vis(r.p); if (v) lead = Math.max(lead, v.craft.root.position.z) }
      if (S.ts === undefined) S.ts = 0
      if (S.ts === 0 && lead > 700) { S.ts = 1; S.btT = S.t }
      if (S.ts === 1) { const u = S.t - S.btT; if (u < 0.08) return 1 - 0.92 * u / 0.08; if (u < 2.4) return 0.08; if (u < 2.8) return 0.08 + 0.92 * (u - 2.4) / 0.4; S.ts = 2 }
      return 1
    `,
    rig: `
      const gy = g.gh(-640, 900)
      R.c.set(-640 + S.t * 1.5, gy + 3.2, 900)
      R.look(c, R.c, R.d.set(20, gy + 4.5, 900), 6.5)
    ` },
  // The glint: macro on a chrome VANGUARD as it launches, at 3%.
  { name: 'o-glint', q: 'course=drag', setup: GRID, warm: 3.3, dur: 4.0, clean: true,
    ls: { 'dbu-ship': '0', 'dbu-paint': JSON.stringify({ body: 0xd8dde4, trim: 0xff5a14, livery: 1, finish: 3, flame: 0 }) },
    speedFn: `
      if (S.ls === undefined) S.ls = 0
      if (S.ls === 0 && g.player.speed > 4) { S.ls = 1; S.btT = S.t }
      if (S.ls === 1) { const u = S.t - S.btT; if (u < 0.05) return 1 - 0.97 * u / 0.05; if (u < 2.6) return 0.03; if (u < 2.9) return 0.03 + 0.97 * (u - 2.6) / 0.3; S.ls = 2 }
      return 1
    `,
    rig: ship({ r: '-4.8 + S.t * 0.1', u: 1.1, f: '-8.5 + S.t * 0.4', lr: 0.4, lu: 0.6, lf: -1.5, fov: 26 }) },
  // The exit: low on the strip as the field blasts over the lens at full speed.
  { name: 'o-exit', q: 'course=drag', setup: GRID, warm: 2.2, dur: 6.2, ls: LOOK.W,
    rig: `
      if (S.t < 0) return
      if (!S.cam0) { S.cam0 = R.v(at.x, g.gh(at.x, at.z + 160) + 0.5, at.z + 160) }
      R.a.copy(at); R.a.y += 0.5
      R.look(c, S.cam0, R.a, 50)
    ` },

  // ── trailer 3 (from scratch, after the README trailer): steady game chase cams in close geometry, held long
  //    enough to read, the Mach number up; short close-up bursts; slow motion only as accents ───────────────────
  { name: 't3-neon-hud', q: 'course=neon', setup: AUTO, warm: 15, dur: 3.6, hud: 'mach', key: KEYL, ls: LOOK.K },
  { name: 't3-senbon', q: 'course=senbon', setup: AUTO, warm: 9, dur: 3.6, hud: 'mach', key: KEYL, ls: LOOK.W },
  { name: 't3-senbon-b', q: 'course=senbon', setup: AUTO, warm: 16, dur: 3.6, key: KEYL, ls: LOOK.P },
  { name: 't3-lantern', q: 'course=lantern', setup: AUTO, warm: 8, dur: 3.6, key: KEYL, ls: LOOK.Y },
  { name: 't3-rain', q: 'course=rainline', setup: AUTO, warm: 22, dur: 3.6, key: KEYL, ls: LOOK.N },
  { name: 't3-skyway', q: 'course=skyway', setup: AUTO, warm: 6, dur: 3.6, hud: 'mach', key: KEYL, ls: LOOK.R },
  { name: 't3-bullet', q: 'course=bullet', setup: AUTO, warm: 8, dur: 3.6, key: KEYL, ls: LOOK.G },
  { name: 't3-bullet-b', q: 'course=bullet', setup: AUTO, warm: 16, dur: 3.6, key: KEYL, ls: LOOK.G },
  { name: 't3-lasttrain', q: 'course=lasttrain', setup: AUTO, warm: 8, dur: 3.6, key: KEYL, ls: LOOK.M },
  { name: 't3-mirror', q: 'course=mirror', setup: AUTO, warm: 6, dur: 3.6, key: KEYL, ls: LOOK.C },
  { name: 't3-scramble', q: 'course=scramble', setup: AUTO, warm: 12, dur: 3.6, key: KEYL, ls: LOOK.O },
  { name: 't3-canyon', q: 'course=canyon', setup: AUTO, warm: 10, dur: 3.6, hud: 'mach', ls: LOOK.W },
  { name: 't3-canyon-b', q: 'course=canyon', setup: AUTO, warm: 20, dur: 3.6, ls: LOOK.P },
  { name: 't3-whitewater', q: 'course=whitewater', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.Y },
  { name: 't3-icecave', q: 'course=icecave', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.R },
  { name: 't3-understory', q: 'course=understory', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.N },
  { name: 't3-mistriver', q: 'course=mistriver', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.O },
  { name: 't3-lostcity', q: 'course=lostcity', setup: AUTO, warm: 22, dur: 3.6, ls: LOOK.C },
  { name: 't3-flashflood', q: 'course=flashflood', setup: AUTO, warm: 14, dur: 3.6, ls: LOOK.M },
  { name: 't3-avalanche', q: 'course=avalanche', setup: AUTO, warm: 30, dur: 3.6, ls: LOOK.K },
  { name: 't3-blackice', q: 'course=blackice', setup: AUTO, warm: 16, dur: 3.6, ls: LOOK.G },
  { name: 't3-ejecta', q: 'course=ejecta', setup: AUTO, warm: 12, dur: 3.6, hud: 'mach', ls: LOOK.W },
  { name: 't3-giants', q: 'course=giants', setup: AUTO, warm: 14, dur: 3.6, ls: LOOK.Y },
  { name: 't3-thunder', q: 'course=thunderhead', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.R },
  { name: 't3-icefall', q: 'course=icefall', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.P },
  { name: 't3-magma', q: 'course=magma', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.N },
  { name: 't3-aurora', q: 'course=aurora', setup: AUTO, warm: 16, dur: 3.6, hud: 'mach', ls: LOOK.W },
  { name: 't3-reentry', q: 'course=reentry', setup: AUTO, warm: 12, dur: 3.6, ls: LOOK.O },
  { name: 't3-hunt', q: 'course=canyon', setup: HUNT, each: HEACH, warm: 5, dur: 3.6, ls: LOOK.R },
  { name: 't3-hunt-neon', q: 'course=neon', setup: HUNT, each: HEACH, warm: 3, dur: 3.6, key: KEYL, ls: LOOK.K },
  // Close-up bursts: riding at the flank, low, the world streaking behind (used 0.2–0.5 s each).
  { name: 't3-cu-neon', q: 'course=neon', setup: AUTO, warm: 18, dur: 1.4, key: KEYL, ls: LOOK.R, rig: ship({ r: -3.4, u: 0.8, f: 1.2, lu: 0.5, lf: -0.5, fov: 44 }) },
  { name: 't3-cu-senbon', q: 'course=senbon', setup: AUTO, warm: 12, dur: 1.4, key: KEYL, ls: LOOK.Y, rig: ship({ r: 3.4, u: 0.9, f: -2.5, lu: 0.6, lf: 1.5, fov: 44 }) },
  { name: 't3-cu-canyon', q: 'course=canyon', setup: AUTO, warm: 14, dur: 1.4, ls: LOOK.C, rig: ship({ r: -3.6, u: 0.7, f: -3, lu: 0.6, lf: 1, fov: 42 }) },
  { name: 't3-cu-ice', q: 'course=blackice', setup: AUTO, warm: 18, dur: 1.4, ls: LOOK.M, rig: ship({ r: 3.6, u: 0.8, f: 1.5, lu: 0.5, lf: -1, fov: 44 }) },
  { name: 't3-cu-lava', q: 'course=ejecta', setup: AUTO, warm: 15, dur: 1.4, ls: LOOK.N, rig: ship({ r: -3.4, u: 0.9, f: -2.5, lu: 0.6, lf: 1.5, fov: 44 }) },
  { name: 't3-cu-forest', q: 'course=understory', setup: AUTO, warm: 15, dur: 1.4, ls: LOOK.W, rig: ship({ r: 3.4, u: 0.8, f: 1.2, lu: 0.5, lf: -0.5, fov: 44 }) },
  { name: 't3-cu-water', q: 'course=whitewater', setup: AUTO, warm: 15, dur: 1.4, ls: LOOK.K, rig: ship({ r: -3.6, u: 0.7, f: -3, lu: 0.6, lf: 1, fov: 42 }) },
  { name: 't3-cu-rain', q: 'course=rainline', setup: AUTO, warm: 26, dur: 1.4, key: KEYL, ls: LOOK.G, rig: ship({ r: 3.4, u: 0.9, f: -2.5, lu: 0.6, lf: 1.5, fov: 44 }) },

  // The break's bullet time: beside the Mach 5.5 express, time at 3% while the camera swings from behind the hero,
  // round its flank to the front (the express filling the frame behind), then the snap back.
  { name: 't3-bt-bullet', q: 'course=bullet', setup: AUTO, warm: 8, dur: 6.6, clean: true, key: KEYL, ls: LOOK.W,
    speed: [[0, 1], [0.3, 1], [0.6, 0.03], [5.7, 0.03], [6.0, 1], [6.6, 1]],
    rig: orbit({ a0: -25, a1: 200, t0: 0.4, t1: 5.8, d: 13, u: 2.4, lu: 0.8, fov: 46 }) },
  // The last shot, under the pad: close beside the ship at 5%, then it lets go and rockets away from a camera left behind.
  { name: 't3-away', q: 'course=neon', setup: AUTO, warm: 19, dur: 7.4, clean: true, key: KEYL, ls: LOOK.K,
    speed: [[0, 0.05], [2.6, 0.05], [2.9, 1], [7.4, 1]],
    rig: `
      if (S.t < 2.6 || !S.hold) {
        ${ship({ r: -4.2, u: 1.0, f: '-1 - S.t * 0.8', lu: 0.6, lf: 2, fov: 42 })}
        if (S.t >= 2.6) S.hold = c.position.clone()
      } else {
        // left behind: the camera stays put, and its aim eases from the ship's nose to the empty street it leaves
        if (!S.aim) S.aim = R.shipPt(R.v(), at, S.hs, 0, 0.6, 2)
        R.shipPt(R.d, at, S.hs, 0, 0.6, 2); S.aim.lerp(R.d, 1 - Math.exp(-2.5 * dt))
        R.look(c, S.hold, S.aim, 42)
      }
    ` },
  { name: 't3-takedown', q: 'course=skyway', setup: AUTO, warm: 9.5, dur: 6.0, speedFn: CRASH, key: KEYL, ls: LOOK.N,
    rig: ship({ r: -20, u: 4.5, f: 9, lu: 1, lf: 0, fov: 40, kh: 3 }) },
  { name: 't3-climb', q: 'course=neon', warm: 6.5, dur: 4.0, key: KEYL, ls: LOOK.M,
    setup: `g.free(); g.force({ steer: 0, boost: true, burner: true, brake: false, strafe: 0, dodgeL: false, dodgeR: false })`,
    each: `if (S.gt > 4.5 && !S.fl) { S.fl = 1; g.force(null); g.fly(); g.flyForce(true); Object.assign(g.fc, { aim: null, pitch: 0.85, turn: 0, roll: 0, burner: true, throttle: true, brake: false }) }
           if (S.fl && g.flight.fwd.y > 0.8) g.fc.pitch = 0.05` },
  // The end card's ground: high over YAKOU at night, a slow push across the towers.
  { name: 't3-endbg', q: 'course=neon', setup: AUTO, warm: 20, dur: 5.0, clean: true,
    rig: ship({ r: -60, u: '120 + S.t * 4', f: '60 + S.t * 30', lu: -30, lf: 700, fov: 50, kh: 1 }) },

  { name: 't3-skyway2', q: 'course=skyway', setup: AUTO, warm: 22, dur: 3.6, hud: 'mach', key: KEYL, ls: LOOK.R },
  { name: 't3-senbon2', q: 'course=senbon', setup: AUTO, warm: 4.5, dur: 3.6, hud: 'mach', key: KEYL, ls: LOOK.W },
  // ahead of the ship, looking back: the ship and, behind it, the avalanche coming down
  { name: 't3-aval-back', q: 'course=avalanche', setup: AUTO, warm: 32, dur: 3.0, ls: LOOK.K,
    rig: ship({ r: 2.2, u: 2.6, f: 15, lu: 3, lf: -60, fov: 58, kh: 3 }) },
  { name: 't3-cu-mirror', q: 'course=mirror', setup: AUTO, warm: 8, dur: 1.4, key: KEYL, ls: LOOK.Y, rig: ship({ r: 3.4, u: 0.9, f: 1.5, lu: 0.5, lf: -1, fov: 44 }) },
  { name: 't3-cu-aurora', q: 'course=aurora', setup: AUTO, warm: 20, dur: 1.4, ls: LOOK.N, rig: ship({ r: -3.6, u: 0.9, f: 1.2, lu: 0.5, lf: -0.5, fov: 46 }) },

  // The break's bullet time, with the express: the hero catches the Mach 5.5 express (it runs 236 m to the left, 72 m up);
  // as it draws level, time drops to 3% and the camera, off the hero's right flank, swings forward round it with the
  // train lit up beyond.
  { name: 't3-bt-express', q: 'course=bullet', setup: AUTO, warm: 12.4, dur: 7.8, clean: true, key: KEYL, ls: LOOK.W,
    each: `if (S.t > 0) g.autoBurn(false)`,
    speedFn: `
      const T = g.train && g.train.raceHead; if (!T || !T.on) return 1
      const p = g.player.pos, h = g.player.heading, fwd = (T.x - p.x) * Math.sin(h) + (T.z - p.z) * Math.cos(h)
      if (S.ts === undefined) { S.ts = 0; S.pf = fwd }
      const closing = fwd < S.pf; S.pf = fwd
      if (S.ts === 0 && S.t > 0.3 && fwd < 380 && closing) { S.ts = 1; S.btT = S.t }
      if (S.ts === 1) { const u = S.t - S.btT; if (u < 0.25) return 1 - 0.97 * u / 0.25; if (u < 5.3) return 0.03; if (u < 5.7) return 0.03 + 0.97 * (u - 5.3) / 0.4; S.ts = 2 }
      return 1
    `,
    rig: `
      const pl = g.player, v = g.vis(pl), hRaw = v ? v.heading : pl.heading
      if (S.hs === undefined) S.hs = hRaw; else { let d = hRaw - S.hs; d = Math.atan2(Math.sin(d), Math.cos(d)); S.hs += d * (1 - Math.exp(-4 * dt)) }
      const u = S.btT === undefined ? 0 : R.ease((S.t - S.btT - 0.1) / 5.4)
      const a = (112 - 62 * u) * Math.PI / 180, D = 11
      R.shipPt(R.c, at, S.hs, Math.sin(a) * D, 1.6 + u * 0.6, -Math.cos(a) * D)
      const gy = g.gh(R.c.x, R.c.z); if (R.c.y < gy + 1) R.c.y = gy + 1
      R.shipPt(R.d, at, S.hs, -110, 13, 10 + 20 * u)
      R.look(c, R.c, R.d, 48)
    ` },

  // ── trailer 3, v11: after the critics — the angle changes, a closer telephoto, a HUNT bullet time ─────────────────
  // The telephoto, closer (240 m, 8°): the pack crossing reads as ships, not a smear. Slow (8%) only while it crosses.
  { name: 'o-tele2', q: 'course=drag', setup: GRID, warm: 0.4, dur: 9.0, clean: true, ls: LOOK.W,
    speedFn: `
      let lead = -1e9; for (const r of g.race.racers) { const v = g.vis(r.p); if (v) lead = Math.max(lead, v.craft.root.position.z) }
      if (S.ts === undefined) S.ts = 0
      if (S.ts === 0 && lead > 845) { S.ts = 1; S.btT = S.t }
      if (S.ts === 1) { const u = S.t - S.btT; if (u < 0.08) return 1 - 0.92 * u / 0.08; if (u < 2.5) return 0.08; if (u < 2.9) return 0.08 + 0.92 * (u - 2.5) / 0.4; S.ts = 2 }
      return 1
    `,
    rig: `
      const gy = g.gh(-240, 900)
      R.c.set(-240 + S.t * 0.6, gy + 2.2, 900)
      R.look(c, R.c, R.d.set(20, gy + 3.2, 900), 8)
    ` },
  // Low side-tracking: beside the ship at the flank, a touch behind, the world streaking past (speed effects on).
  { name: 't3-side-canyon', q: 'course=canyon', setup: AUTO, warm: 11, dur: 2.4, ls: LOOK.Y, rig: ship({ r: -7, u: 1.0, f: -1, lu: 0.7, lf: 3, fov: 50 }) },
  { name: 't3-side-water', q: 'course=whitewater', setup: AUTO, warm: 13, dur: 2.4, ls: LOOK.R, rig: ship({ r: 7, u: 1.0, f: -1, lu: 0.7, lf: 3, fov: 50 }) },
  { name: 't3-side-neon', q: 'course=neon', setup: AUTO, warm: 17, dur: 2.4, key: KEYL, ls: LOOK.G, rig: ship({ r: 7, u: 1.0, f: -1, lu: 0.7, lf: 3, fov: 50 }) },
  { name: 't3-side-senbon', q: 'course=senbon', setup: AUTO, warm: 6.5, dur: 2.4, key: KEYL, ls: LOOK.Y, rig: ship({ r: -6, u: 1.0, f: -1, lu: 0.7, lf: 3, fov: 50 }) },
  { name: 't3-side-rain', q: 'course=rainline', setup: AUTO, warm: 24, dur: 2.4, key: KEYL, ls: LOOK.C, rig: ship({ r: -7, u: 1.0, f: -1, lu: 0.7, lf: 3, fov: 50 }) },
  // HUNT: over the shoulder at the nearest dart
  { name: 't3-hunt-ots', key: KEYL, q: 'course=neon', setup: HUNT, each: HEACH, warm: 10.4, dur: 2.4, ls: LOOK.R, rig: OTS },
  // The break's bullet time: HUNT's head-on pass (62 m) over YAKOU — 3.5% for 2 bars while the camera swings round the
  // ship, then the ramp back to full speed a bar before the climax.
  { name: 't3-bt-hunt', key: KEYL, q: 'course=neon', setup: HUNT, each: HEACH, warm: 10.9, dur: 6.6, clean: true, ls: LOOK.W,
    speed: [[0, 1], [0.5, 1], [0.8, 0.035], [3.7, 0.035], [4.5, 1], [6.6, 1]],
    rig: orbit({ a0: 160, a1: -40, t0: 0.6, t1: 4.2, d: 16, u: 2.6, lu: 0.5, fov: 52, air: true }) },
  // one fly-past, like the first trailer's: trackside, slow only as it passes
  { ...flyby('t3-fly-lantern', 'lantern', 10.0, { lat: 5.5, up: 1.1, fov: 30 }, { slow: 0.05, ref: 500, after: 0.4, key: KEYL }), ls: LOOK.M },
  // the last shot, wider: the whole ship beside the camera, then it lets go down the empty street
  { name: 't3-away2', q: 'course=neon', setup: AUTO, warm: 19, dur: 7.4, clean: true, key: KEYL, ls: LOOK.W,
    speed: [[0, 0.05], [2.6, 0.05], [2.9, 1], [7.4, 1]],
    rig: `
      if (S.t < 2.6 || !S.hold) {
        ${ship({ r: -6.5, u: 1.5, f: '-2 - S.t * 0.8', lu: 0.7, lf: 1.5, fov: 46 })}
        if (S.t >= 2.6) S.hold = c.position.clone()
      } else {
        if (!S.aim) S.aim = R.shipPt(R.v(), at, S.hs, 0, 0.7, 1.5)
        R.shipPt(R.d, at, S.hs, 0, 0.7, 1.5); S.aim.lerp(R.d, 1 - Math.exp(-2.5 * dt))
        R.look(c, S.hold, S.aim, 46)
      }
    ` },

  // THE pull-away (kept from the first trailer, at full speed now): from behind the last row as the field launches and
  // fans out towards the mesas; it lands on the track's first boom.
  { name: 't3-pull', q: 'course=drag', setup: GRID, warm: 3.6, dur: 4.0, clean: true, ls: LOOK.W,
    speed: [[0, 1], [0.78, 1], [0.92, 0.3], [2.1, 0.3], [2.5, 1], [4, 1]],
    rig: `
      const gy = g.gh(17, -352)
      R.c.set(17, gy + 8 + S.t * 1.2, -352 + S.t * 4)
      R.look(c, R.c, R.d.set(17, gy + 3, 420), R.lerp(40, 30, R.ss((S.t - 1.0) / 2.6)))
    ` },

  // v12: lower and wider side shots (the ground streaks show), and ORBIT with the Mach number climbing
  { name: 't3-side-canyon2', q: 'course=canyon', setup: AUTO, warm: 11, dur: 2.4, ls: LOOK.Y, rig: ship({ r: -6, u: 0.55, f: -2, lu: 0.6, lf: 4, fov: 62, minUp: 0.4 }) },
  { name: 't3-aurora-climb', q: 'course=aurora', setup: AUTO, warm: 7, dur: 3.0, hud: 'mach', ls: LOOK.C },
  { name: 't3-side-aurora', q: 'course=aurora', setup: AUTO, warm: 14, dur: 2.4, ls: LOOK.N, rig: ship({ r: 7, u: 1.2, f: -1, lu: 0.4, lf: 3, fov: 54 }) },

  // v12b: fresh takes for the climax (no footage repeated from the first section)
  { name: 't3-neon-hud2', q: 'course=neon', setup: AUTO, warm: 24, dur: 2.4, hud: 'mach', key: KEYL, ls: LOOK.Y },
  { name: 't3-mirror2', q: 'course=mirror', setup: AUTO, warm: 11, dur: 2.4, key: KEYL, ls: LOOK.P },
  { name: 't3-side-neon2', q: 'course=neon', setup: AUTO, warm: 26, dur: 2.0, key: KEYL, ls: LOOK.O, rig: ship({ r: -7, u: 0.9, f: -1, lu: 0.7, lf: 3, fov: 52 }) },
]
