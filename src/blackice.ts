// BLACK ICE (docs/BLACKICE.md): the storm overhead, the cracks that ring through the ice as the field crosses it, the
// bergs frozen into it, the slabs heaped on its pressure ridges, the islets of THE NARROWS. Everything that moves is a
// function of the race clock (the cracks, the storm's surges) — the same in a replay, a savestate, the solver.
import * as THREE from 'three'
import { BI, biHalf, biLineX, biRidgeZ, groundH, MOUND_U } from './terrain'
import { seracGeometry } from './icefall'

const rngOf = (seed: number) => { let s = seed * 69621 + 3; return () => ((s = (s * 16807) % 2147483647) / 2147483647) }
const smooth = (e0: number, e1: number, x: number) => { const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t) }
/** About when the pack passes z (race clock, s). (Measured on the pack, not the leader: on the leader's time, and a second
 *  or two early besides, the cracks broke 4–6 km ahead of the camera — 1–3 px on the horizon: the art critic.) */
// (2220 m/s, the pack's pace since the AI's retune: at 2980 every crack broke earlier and earlier ahead of the field —
//  2.8–8.4 km out from ~12 s, 1–3 px on the horizon: the art critic, round 2.)
const pass = (z: number) => 3.3 + z / 2220
/** The line's heading at z (radians from +z toward +x). */
const headAt = (z: number) => Math.atan2((biLineX(z + 50) - biLineX(z - 50)) / 100, 1)

// ───────────────────────────── the storm ─────────────────────────────

/** The storm by where you are (z) and the race clock: how bright (building from the shore to its peak through THE
 *  CORONA), the corona overhead, a surge now and then (a few seconds each). */
export function stormAt(x: number, z: number, clock: number): [number, number, number] {
  // (By the lake only — by z alone it was a band round the planet: DAWN BALLOONS' code critic.)
  const near = lakeNear(x, z)
  // (From thin arcs at the grid to the full storm by 20 km and its peak through THE CORONA: from 0.7 the sky was a wall of
  //  curtains at the grid and built nothing — the art critic.)
  const k = 0.35 + near * (0.65 * smooth(2000, 20000, z) + 0.5 * smooth(34000, 39000, z) * (1 - smooth(49000, 54000, z)))
  const corona = near * smooth(35500, 40000, z) * (1 - smooth(48500, 52500, z))
  const surge = 0.5 * Math.max(0, Math.sin(clock * 0.9 + 1.3)) ** 6 + 0.4 * Math.max(0, Math.sin(clock * 0.37 + 0.2)) ** 8
  return [k, corona, surge]
}

// ───────────────────────────── the ringing cracks ─────────────────────────────

/** A crack that runs through the ice: from (x, z) at `ang`, starting at race clock t0, `speed` m/s to `len` m. */
export interface IceCrack { t0: number; x: number; z: number; ang: number; len: number; speed: number; seed: number; along: boolean; trig: number }

/** The cracks, keyed to the race clock: as the leader comes, one breaks near the line every ~1–2 km and shoots across
 *  the ice — out toward the shore, or across the line ahead of you; through THE NARROWS most run alongside the field, as
 *  fast as it goes. */
export function layoutCracks(seed: number): IceCrack[] {
  const r = rngOf(seed + 7), out: IceCrack[] = []
  // (THE NARROWS: a third alongside, on alternate sides — 60% made two or three parallel white lanes: round 4.)
  let lastAlong = 0
  for (let z = 9000; z < 60000; z += 900 + r() * 1300) {
    const along = r() < (z > 50000 ? 0.35 : 0.2)
    let side = r() < 0.5 ? -1 : 1
    if (along) { if (lastAlong) side = -lastAlong; lastAlong = side }
    const lx = biLineX(z), head = headAt(z)
    if (along) {
      // (Alongside: 150–500 m off the line, the way the field goes, about as fast — a white line keeping pace.)
      const lat = side * (150 + r() * 350)
      const t0 = pass(z) - 0.3 - r() * 0.6
      out.push({ t0, x: lx + lat * Math.cos(head), z: z - lat * Math.sin(head), ang: head + side * 0.04 * r(), len: 6000 + r() * 5000, speed: 2600 + r() * 900, seed: r() * 100, along, trig: z - 200 - 400 * ((t0 * 7.13) % 1) })
    } else {
      // (Across: breaking 0.9–2 km ahead of you, off to one side, and shooting across the line in front of you to the far
      //  side. Run outward from the line, none ever crossed it — the art critic, round 4.)
      const lat = side * (250 + r() * 200)
      const t0 = pass(z) - 0.3 - r() * 0.4
      out.push({ t0, x: lx + lat * Math.cos(head), z: z - lat * Math.sin(head), ang: head - side * (Math.PI / 2) + (r() - 0.5) * 0.6, len: 2000 + r() * 5000, speed: 1800 + r() * 1500, seed: r() * 100, along, trig: z - 900 - 1100 * ((t0 * 7.13) % 1) })
    }
  }
  return out
}

/** Break each crack by the followed racer's own progress (z, at speed v m/s): an across crack when it comes within its
 *  0.9–2 km lead of it, an alongside one ~200–600 m short of it. (On the pack's pace, 0 of 31 broke in front of anyone
 *  faster than NORMAL's winner — the spectacle rang behind every medal run: both critics, round 3.) Re-derived from the
 *  same place every frame, so a restore or a seek gives the same times; null (off a race) keeps the pack's schedule. */
const T0_BASE = new WeakMap<IceCrack, number>()
export function latchCracks(list: IceCrack[], clock: number, z: number | null, v: number, x = 0): void {
  for (const c of list) {
    if (!T0_BASE.has(c)) T0_BASE.set(c, c.t0)
    if (z === null) { c.t0 = T0_BASE.get(c)!; continue }
    const l = c as IceCrack & { _l?: boolean; _s?: boolean }
    if (z < c.trig) { c.t0 = 1e9; l._l = false; l._s = false; continue }
    if (l._s || (l._l && c.t0 <= clock)) continue
    // (An alongside one never under or beside you: placed off the race line, it broke 0–75 m from a racer off that line —
    //  a white line under the craft: round 4. Skipped by your own place, as the trigger is.)
    if (!l._l && c.along) { const h = headAt(c.z), lat = (c.x - x) * Math.cos(h) - (c.z - z) * Math.sin(h); if (Math.abs(lat) < 250) { c.t0 = 1e9; l._s = true; continue } }
    c.t0 = clock - (z - c.trig) / Math.max(v, 100); l._l = true
  }
}

/** How long a crack stays drawn after it stops (s). (30: stale ones crowded out fresh ones for a trailing racer.) */
const KEEP = 12
const pickD: number[] = [], pickI: number[] = []
/** The ≤8 cracks to draw now (racing): those running or lately stopped, nearest the camera first, into the uniforms;
 *  off a race (clock null) none. */
export function syncCracks(list: IceCrack[], clock: number | null, cx: number, cz: number): void {
  const A = MOUND_U.uBiCrack.value, B = MOUND_U.uBiCrackB.value
  pickD.length = 0; pickI.length = 0
  if (clock !== null) {
    for (let i = 0; i < list.length; i++) {
      const c = list[i], age = clock - c.t0
      if (age < -0.5 || age > c.len / c.speed + KEEP) continue
      const f = Math.min(Math.max(age, 0) * c.speed, c.len) * 0.5
      const d = Math.hypot(c.x + Math.sin(c.ang) * f - cx, c.z + Math.cos(c.ang) * f - cz)
      let k = pickD.length
      while (k > 0 && pickD[k - 1] > d) k--
      pickD.splice(k, 0, d); pickI.splice(k, 0, i)
    }
  }
  for (let j = 0; j < 8; j++) {
    const i = pickI[j]
    if (i === undefined) { B[j].set(0, 0, 0, 0); continue }
    const c = list[i]
    A[j].set(c.x, c.z, c.ang, c.t0)
    B[j].set(c.len, c.speed, c.seed, 0)
  }
}

// ───────────────────────────── the bergs, the slabs, the islets ─────────────────────────────

export interface Berg { x: number; z: number; r: number; h: number; solid: boolean }

/** The bergs frozen into the lake: through THE CORONA the big ones, 650 m and more off the line both sides (solid
 *  within 1.6 km, as GIANTS' grove: the field swings ±300–400 m); smaller ones scattered far off along the rest. */
export function layoutBergs(seed: number): Berg[] {
  const r = rngOf(seed + 31), out: Berg[] = []
  for (let z = 37500; z < 50500; z += 700 + r() * 900) {
    const side = r() < 0.5 ? -1 : 1, hw = biHalf(z)
    const lat = side * (650 + r() ** 1.5 * (hw - 900))
    out.push({ x: biLineX(z) + lat, z, r: 60 + r() * 90, h: 140 + r() * 260, solid: Math.abs(lat) < 1600 })
  }
  for (let i = 0; i < 80; i++) {
    const z = 9000 + r() * 41000, side = r() < 0.5 ? -1 : 1, hw = biHalf(z)
    const lat = side * (1000 + r() * (hw - 1200))
    const big = z > 37000 && z < 50000
    out.push({ x: biLineX(z) + lat, z, r: (big ? 40 : 22) + r() * (big ? 70 : 50), h: (big ? 70 : 28) + r() * (big ? 180 : 90), solid: Math.abs(lat) < 1600 })
  }
  return out
}

/** THE NARROWS' islets: knobs of black rock and snow in the ice either side, 700–1100 m off the line. */
export function layoutIslets(seed: number): Berg[] {
  const r = rngOf(seed + 53), out: Berg[] = []
  // (Big — 120–300 m tall: at 60–170 m they were lumps on the horizon. Their edges ≥ 490 m off the line: the field swings to
  //  ±370 m here.)
  for (let z = 51000; z < 60500; z += 800 + r() * 900) {
    const side = r() < 0.5 ? -1 : 1, rad = 80 + r() * 80
    out.push({ x: biLineX(z) + side * (650 + r() * 300), z, r: rad, h: 120 + r() * 180, solid: true })
  }
  return out
}

/** The ice slabs heaped on the pressure ridges off the line (430 m out: the field flies the ridge near the line) — a
 *  jumble of tilted blocks, as instance matrices and their [x, z, reach, height] for culling. */
export function ridgeSlabs(seed: number): { mats: THREE.Matrix4[]; at: number[] } {
  const r = rngOf(seed + 71), mats: THREE.Matrix4[] = [], at: number[] = []
  const q = new THREE.Quaternion(), qt = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), ax = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
  for (const [rz, H, half] of BI.ridges) {
    const lx = biLineX(rz)
    for (const side of [-1, 1])
      for (let d = 430; d < half * 0.96; d += (d < 1200 ? 11 : 22) + r() * (d < 1200 ? 11 : 22)) {
        // (Taller toward the line, where the ridge is: the heap follows the berm's height; denser and bigger near it — at 430 m
        //  and 110° they were small.)
        const k = 1 - smooth(half * 0.6, half, d), nearK = d < 1200 ? 1.4 : 1
        for (let n = r() < 0.55 ? 2 : 1; n > 0; n--) {
          const x = lx + side * (d + (r() - 0.5) * 20), z = biRidgeZ(rz, d) + (r() - 0.5) * 110
          const rad = (8 + r() * 18) * (0.5 + 0.5 * k) * nearK, h = rad * (0.7 + r() * 1.2)
          ax.set(r() - 0.5, 0, r() - 0.5).normalize()
          // (Broken plates on edge: tilted 0.6–1.3 rad — at 0.3–1.1 they read as crystals.)
          q.setFromAxisAngle(up, r() * 6.283).premultiply(qt.setFromAxisAngle(ax, 0.6 + r() * 0.7))
          mats.push(new THREE.Matrix4().compose(v.set(x, groundH(x, z) - 0.3 * h + H * 0.15 * k, z), q, sc.set(rad, h, rad * (0.35 + r() * 0.4))))
          at.push(x, z, rad * 1.6 + h * 0.5, h)
        }
      }
  }
  return { mats, at }
}

/** An islet: a serac's broken block in black granite, snow on whatever faces up (vertex colours). */
export function isletGeometry(seed: number): THREE.BufferGeometry {
  const g = seracGeometry(seed).toNonIndexed()
  const pos = g.getAttribute('position'), col: number[] = []
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  let s = seed * 31 + 7
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < pos.count; i += 3) {
    a.fromBufferAttribute(pos, i); b.fromBufferAttribute(pos, i + 1); c.fromBufferAttribute(pos, i + 2)
    const ny = b.sub(a).cross(c.sub(a)).normalize().y
    const snow = ny > 0.35 || (ny > 0.15 && rnd() < 0.5)
    const t = 0.85 + rnd() * 0.3
    const rgb = snow ? [0.82 * t, 0.86 * t, 0.94 * t] : [0.07 * t, 0.075 * t, 0.085 * t]
    for (let k = 0; k < 3; k++) col.push(rgb[0], rgb[1], rgb[2])
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Where the lake is, for the world's own landforms (main.ts inRuin): none on the ice or its shores. */
export function onLake(x: number, z: number, r: number): boolean {
  if (z < BI.span[0] - BI.shoreZ - r || z > BI.span[1] + BI.shoreZ + r) return false
  return Math.abs(x - biLineX(z)) < biHalf(z) + BI.shoreW + r
}

/** How near the lake a point is (1 on it and a few km round it … 0 well away): the storm's peak is over the lake. */
export function lakeNear(x: number, z: number): number {
  const along = smooth(BI.span[0] - 12000, BI.span[0], z) * (1 - smooth(BI.span[1], BI.span[1] + 12000, z))
  if (along <= 0) return 0
  const hw = biHalf(z)
  return along * (1 - smooth(hw + 3000, hw + 12000, Math.abs(x - biLineX(z))))
}
