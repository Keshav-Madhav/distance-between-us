// ROGUE for an ORBIT race (docs/ORBIT-RACE.md): the no-rules fastest run the search can find, on the exact
// physics. A pilot of a few numbers — how far ahead it aims, how high it rides through each section's rings,
// the heat it lets build, how far ahead it judges the heat before it lights the burner or brakes, whether it
// chases the curtains' folds — and a search over those numbers (coordinate descent, each try a whole race from
// GO, put back from a savestate). Rings may be missed or skipped if that is faster: only the finish counts.
//   node tools/airrogue.mjs 5417 aurora          (ROUNDS=8; SEED=<json> to start from a run's params)
// MODE=ideal: IDEAL's rules instead — every ring flown through, no wreck, and no key changed sooner than 6 steps (0.1 s) after
// it last changed (a human's press). Output: tools/optruns/<course>-airideal.json and public/lines/<course>.json (RACING
// LINE: x, y, z, action, 0, course index every 4 steps; air: 1 — drawn at its height, not on the ground).
// Output: tools/optruns/<course>-airrogue.json (params, time, the run's inputs) and public/lines/<course>-rogue.json
// (the pose every 2 steps from GO: x, y, z, heading, bank, pitch — DUEL at IMPOSSIBLE replays it).
import { chromium } from 'playwright-core'
import fs from 'node:fs'
const port = process.argv[2] ?? '5417', course = process.argv[3] ?? 'aurora'
const ROUNDS = +(process.env.ROUNDS ?? 8), IDEAL = process.env.MODE === 'ideal'
// HOLD=1: a ROGUE search with IDEAL's 6-step key hold too — any inputs are the ROGUE's, and on RE-ENTRY (2026-12-11) the
// held keys flew the same pilot 0.25 s faster: without it the ROGUE came out slower than the IDEAL.
const HOLD = IDEAL || process.env.HOLD === '1'
let seed = null
if (process.env.SEED && fs.existsSync(process.env.SEED)) seed = JSON.parse(fs.readFileSync(process.env.SEED, 'utf8')).params
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle'] })
const p = await (await b.newContext({ viewport: { width: 320, height: 180 } })).newPage()
const errs = []; p.on('pageerror', (e) => errs.push(String(e).slice(0, 300)))
await p.goto(`http://localhost:${port}/?course=${course}&fixed=1&q=low`)
await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 120000 })
await p.evaluate(() => { localStorage.setItem('dbu-sub', 'trial'); document.querySelector('#submodes button[data-sub=trial]').click() })
const res = await p.evaluate(async ([ROUNDS, seed, IDEAL, HOLD]) => {
  const g = window.__g, c = g.course, A = g.airTrack, me = g.race.racers[0], f = g.flight, fc = g.fc
  const py = c.py, n = c.n, STEP = 1 / 60
  const K = 343, O = { heatK: 2.0e-12, cool: 0.16 }
  // (The race's own air where it has one — RE-ENTRY's heat band — else the orbit's.)
  const rho = (h) => (f.airModel ? f.airModel.heat(h) : h > 140000 ? 0 : Math.exp(-(h - 80000) / 7000))
  const U = (i) => (i - c.startI) / (c.finishI - c.startI)
  // Sections: AURORA's by lap fraction; another course's by its own (CourseDef.sections, km), six at most.
  const secKm = c.def.sections.map(([km]) => km * 1000), Lc = c.def.km * 1000
  const secOf = c.def.id === 'aurora' ? (u) => (u < 0.25 ? 0 : u < 0.38 ? 1 : u < 0.52 ? 2 : u < 0.66 ? 3 : u < 0.87 ? 4 : 5) : (u) => { let s = 0; for (let k = 1; k < Math.min(6, secKm.length); k++) if (u * Lc >= secKm[k]) s = k; return s }
  // Each point's ring (its next one): its radius — one for all on AURORA, each its own on RE-ENTRY — and the height over the
  // ground there (low down the ride is kept over it).
  const perRing = !!c.def.air.ringAt
  const ringAt = (i) => { if (!perRing) return c.ringR; for (const cp of c.cps) if (cp.i >= i) return cp.half; return c.cps[c.cps.length - 1].half }
  const aglAt = (i) => py[i] - g.groundH(c.px[i], c.pz[i])
  // (Never under 0: R − 300 on the finish arch, ~170 m, was −130 — the clamp then held the pilot 130 m off the line and it
  //  flew past the arch, round and round the line's end.)
  const rideClamp = (i, v) => { const R = ringAt(i), m = perRing ? Math.min(Math.max(R - 300, 0.3 * R), 0.45 * R) : R - 300; return Math.max(Math.max(-m, -(aglAt(i) - 40)), Math.min(m, v)) }
  // The pilot. P: look (s), ride[6] (m above the line at the rings, per section), heatMax, horizon (s), burnHz (s),
  // fold (1: chase), eMin (energy to light the burner).
  const v3 = (x, y, z) => ({ x, y, z })
  function control(P) {
    const i = me.idx, sp = f.speed
    // (Low down — RE-ENTRY over the mesas — nearer: ~1 s, as the race's pilot; 4 km+ ahead cut the S-bends past the arches.)
    const low = perRing && aglAt(i) < 20000
    const j = Math.min(n - 1, i + Math.round((low ? Math.min(8000, Math.max(1500, sp * P.lookLow)) : Math.min(22000, Math.max(4000, sp * P.look))) / 40))
    const sec = secOf(U(j))
    let ty = py[j] + rideClamp(j, P.ride[sec])
    if (P.fold > 0.5) for (const cu of A.curtains) if (cu.i > i && cu.i - i < P.foldReach / 40) { ty = cu.hf; break }
    let ax = c.px[j], ay = ty, az = c.pz[j]
    // The ice: round the first chunk the path would meet.
    const ex = ax - f.pos.x, ey = ay - f.pos.y, ez = az - f.pos.z, L = ex * ex + ey * ey + ez * ez
    let hit = null, hu = Infinity, sx = 0, sy = 0, sz = 0
    for (const h of A.chunks) {
      if (h.i < i - 3 || h.i > i + (sp * 4) / 40) continue
      const u = ((h.x - f.pos.x) * ex + (h.y - f.pos.y) * ey + (h.z - f.pos.z) * ez) / L
      if (u <= 0 || u >= hu) continue
      const dx = f.pos.x + ex * u - h.x, dy = f.pos.y + ey * u - h.y, dz = f.pos.z + ez * u - h.z
      if (dx * dx + dy * dy + dz * dz < (h.r + P.chunkClear) ** 2) { hit = h; hu = u; sx = dx; sy = dy; sz = dz }
    }
    let gain = 1
    if (hit) {
      let sl = Math.hypot(sx, sy, sz); if (sl < 1) { sx = 0; sy = 1; sz = 0; sl = 1 }
      const off = hit.r + P.chunkClear + 150, Ls = Math.sqrt(L)
      ax = hit.x + (sx / sl) * off + (ex / Ls) * 1500; ay = hit.y + (sy / sl) * off + (ey / Ls) * 1500; az = hit.z + (sz / sl) * off + (ez / Ls) * 1500
      gain = 4
    }
    const dx = ax - f.pos.x, dy = ay - f.pos.y, dz = az - f.pos.z, dl = Math.hypot(dx, dy, dz)
    let qx = dx / dl, qy = dy / dl, qz = dz / dl
    if (gain > 1) {
      const vl = f.vel.length(), vx = f.vel.x / vl, vy = f.vel.y / vl, vz = f.vel.z / vl, k = qx * vx + qy * vy + qz * vz
      qx += (qx - vx * k) * (gain - 1); qy += (qy - vy * k) * (gain - 1); qz += (qz - vz * k) * (gain - 1)
      const ql = Math.hypot(qx, qy, qz); qx /= ql; qy /= ql; qz /= ql
    }
    // As turn and pitch (the flight model's own reading of an aim, flight.ts step) — so the run is plain inputs,
    // recorded and replayed like a player's.
    let dh = Math.atan2(f.fwd.x, f.fwd.z) - Math.atan2(qx, qz); dh = Math.atan2(Math.sin(dh), Math.cos(dh))
    fc.aim = null; fc.roll = 0
    fc.turn = Math.max(-1, Math.min(1, dh * 3))
    fc.pitch = Math.max(-1, Math.min(1, (Math.asin(Math.max(-1, Math.min(1, qy))) - Math.asin(Math.max(-1, Math.min(1, f.fwd.y)))) * 3))
    // The heat this speed would build along the line ahead (each ride height counted), the peak over the horizon.
    const peak = (v, hz) => {
      let h = f.heat, pk = h
      const dI = Math.max(1, Math.round((v * 0.25) / 40))
      for (let k = i, t = 0; k < n && t < hz; k += dI, t += 0.25) {
        const hh = py[k] + rideClamp(k, P.ride[secOf(U(k))])
        h = Math.max(0, h + (O.heatK * rho(hh) * v * v * v - O.cool) * 0.25)
        pk = Math.max(pk, h)
      }
      return pk
    }
    const hot = peak(sp, P.horizon) > P.heatMax
    fc.brake = hot
    fc.throttle = !hot && peak(sp + 220 * 2, P.horizon) <= P.heatMax
    fc.burner = !hot && f.energy > P.eMin && peak(sp + 330 * P.burnHz, P.burnHz + P.horizon) <= P.heatMax
  }
  // From the grid to GO (the countdown skipped, as a replay starts): the throttle held — the perfect start.
  g.autopilot(false); g.flyForce(true)
  g.start(); g.hold(true); g.skipCountdown()
  fc.throttle = true; fc.burner = false; fc.brake = false; fc.aim = null; fc.turn = 0; fc.pitch = 0; fc.roll = 0
  let grid = 0
  while (g.race.state === 'grid') { g.step1(); grid++ }
  const s0 = g.snap()
  const wreckLog = []
  const run = (P, rec) => {
    g.restore(s0)
    let st = 0, steps = 0
    const pose = [], inputs = [], line = []
    // (IDEAL: each key held at least 6 steps once changed.)
    const held = [true, false, false], since = [99, 99, 99]
    const push = () => {
      const fw = f.fwd, up = f.up, rt = f.right
      pose.push(f.pos.x, f.pos.y, f.pos.z, Math.atan2(fw.x, fw.z), Math.atan2(-rt.y, up.y), Math.asin(Math.max(-1, Math.min(1, fw.y))))
    }
    if (rec) push()
    let wrecks = 0
    while (!me.finished && steps < 60 * 400) {
      // (A wreck — RE-ENTRY's burn-up or the ground — repaired as the race does: back at the last ring. Without it a run
      //  that wrecked never finished, and the search could not start.)
      if (f.lethal || me.p.dead) { wrecks++; if (rec) wreckLog.push(`${f.lethal ? f.lethal.kind : 'dead'} z${(f.pos.z / 1000).toFixed(1)} y${Math.round(f.pos.y)}`); g.race.respawnAir(me); f.lethal = null }
      control(P)
      if (HOLD) {
        const want = [fc.throttle, fc.burner, fc.brake]
        for (let q = 0; q < 3; q++) { if (want[q] !== held[q] && since[q] >= 6) { held[q] = want[q]; since[q] = 0 } since[q]++ }
        fc.throttle = held[0]; fc.burner = held[1]; fc.brake = held[2]
      }
      if (rec && IDEAL && steps % 4 === 0) line.push(f.pos.x, f.pos.y, f.pos.z, fc.brake ? 0 : fc.burner ? 3 : fc.throttle ? 2 : 1, 0, me.idx)
      if (rec) inputs.push([Math.fround(fc.turn), Math.fround(fc.pitch), +fc.throttle | (+fc.burner << 1) | (+fc.brake << 2)])
      g.step1(); steps++
      if (rec && !me.finished && (++st & 1) === 0) push()
      if (rec && steps % 1200 === 0) wreckLog.push(`t${steps / 60} z${(f.pos.z / 1000).toFixed(1)} agl${Math.round(f.pos.y - g.groundH(f.pos.x, f.pos.z))} v${Math.round(f.speed)} h${f.heat.toFixed(2)}${f.overheat ? ' OH' : ''} i${me.idx} nx${me.next}${me.waitRepair ? ' WR' : ''}${me.p.dead ? ' D' : ''}`)
    }
    // (IDEAL: a ring missed, or a wreck, and the run does not count.)
    const missed = IDEAL ? g.snap().missedCount : 0
    return { time: me.finished && (!IDEAL || (missed === 0 && wrecks === 0)) ? me.finishTime : Infinity, pose, inputs, wrecks, line }
  }
  const P0 = { lookLow: 1.0, ...(seed ?? { look: 1.2, ride: [0, 0, 1800, 0, 0, 0], heatMax: 0.92, horizon: 10, burnHz: 6, fold: 1, foldReach: 24000, eMin: 5, chunkClear: 300 }) }
  const steps = { look: 0.3, lookLow: 0.2, ride: perRing ? 300 : 800, heatMax: 0.04, horizon: 3, burnHz: 3, foldReach: 6000, eMin: 15, chunkClear: 100 }
  const keys = ['look', ...(perRing ? ['lookLow'] : []), 'ride0', 'ride1', 'ride2', 'ride3', 'ride4', 'ride5', 'heatMax', 'horizon', 'burnHz', ...(A.curtains.length ? ['foldReach'] : []), 'eMin', 'chunkClear', ...(A.curtains.length ? ['fold'] : [])]
  const get = (P, k) => (k.startsWith('ride') ? P.ride[+k[4]] : P[k])
  const set = (P, k, v) => { const Q = { ...P, ride: P.ride.slice() }; if (k.startsWith('ride')) Q.ride[+k[4]] = v; else Q[k] = v; return Q }
  const lim = { heatMax: [0.5, 0.995], look: [0.4, 3], lookLow: [0.5, 2.5], horizon: [2, 30], burnHz: [0, 30], eMin: [0, 90], chunkClear: [150, 900], foldReach: [8000, 40000] }
  const r0 = run(P0, true)
  let best = P0, bestT = r0.time
  const log = [`start ${bestT.toFixed(3)} wrecks ${r0.wrecks} ${wreckLog.slice(0, 40).join('\n')}`]
  const scale = Object.fromEntries(keys.map((k) => [k, 1]))
  for (let rd = 0; rd < ROUNDS; rd++) {
    let improved = false
    for (const k of keys) {
      const cands = k === 'fold' ? [1 - best.fold] : [1, -1].map((s) => get(best, k) + s * (k.startsWith('ride') ? steps.ride : steps[k]) * scale[k])
      let hit = false
      for (let v of cands) {
        const l = lim[k]; if (l) v = Math.max(l[0], Math.min(l[1], v))
        if (k.startsWith('ride') && !perRing) v = Math.max(-c.ringR + 300, Math.min(c.ringR - 300, v))
        if (v === get(best, k)) continue
        const Q = set(best, k, v), t = run(Q, false).time
        if (t < bestT - 1e-6) { best = Q; bestT = t; hit = improved = true; log.push(`r${rd} ${k}=${typeof v === 'number' ? +v.toFixed(3) : v} → ${t.toFixed(3)}`); break }
      }
      if (!hit && k !== 'fold') scale[k] *= 0.6
      await new Promise((r) => setTimeout(r, 0))
    }
    if (!improved && Object.values(scale).every((s) => s < 0.05)) break
  }
  const fin = run(best, true)
  // (The grid's steps first, as the race records them: the throttle held.)
  return { time: fin.time, params: best, log, pose: fin.pose, line: fin.line, inputs: Array.from({ length: grid }, () => [0, 0, 1]).concat(fin.inputs), missed: g.snap().missedCount }
}, [ROUNDS, seed, IDEAL, HOLD])
console.log(res.log.join('\n'))
console.log(IDEAL ? 'IDEAL' : 'ROGUE', res.time.toFixed(3), 's', JSON.stringify(res.params), 'samples', res.pose.length / 6, 'missed', res.missed, errs.slice(0, 3).join(' | '))
fs.mkdirSync('tools/optruns', { recursive: true })
if (IDEAL) {
  fs.writeFileSync(`tools/optruns/${course}-airideal.json`, JSON.stringify({ course, time: res.time, params: res.params, log: res.log }))
  fs.writeFileSync(`tools/optruns/${course}-airideal-inputs.json`, JSON.stringify({ time: res.time, steps: res.inputs }))
  if (Number.isFinite(res.time)) fs.writeFileSync(`public/lines/${course}.json`, JSON.stringify({ time: +res.time.toFixed(3), air: 1, s: res.line.map((v, k) => (k % 6 === 3 || k % 6 === 4 || k % 6 === 5 ? v : Math.round(v))) }))
  await b.close()
  process.exit(0)
}
fs.writeFileSync(`tools/optruns/${course}-airrogue.json`, JSON.stringify({ course, time: res.time, params: res.params, log: res.log }))
// (tools/rendrun.mjs INPUTS= plays these back: a rendered video of the run.)
fs.writeFileSync(`tools/optruns/${course}-airrogue-inputs.json`, JSON.stringify({ time: res.time, steps: res.inputs }))
if (Number.isFinite(res.time)) fs.writeFileSync(`public/lines/${course}-rogue.json`, JSON.stringify({ course, time: +res.time.toFixed(3), mode: 'rogue', pose: res.pose.map((v) => +v.toFixed(3)) }))
await b.close()
