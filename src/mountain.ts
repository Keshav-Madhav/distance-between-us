// A mountain course's land (docs/AVALANCHE.md): the massif round the line, as a height tile added to the world's
// ground (terrain.ts setLand — the gorges' own mechanism, without their walls or caves). Along the line the floor
// falls as the course's `top` says; across it the floor is a shallow trough `half` wide, then the valley's sides
// climb `wall` metres in rock-broken slopes to the ridges, and past them the massif's outer flanks fall to the
// shelf, so from the summit the plain lies far below. Built once at boot (no worker: ~1.5 M cells, simple noise).
import type { CourseDef } from './course'
import { fbmR, LAND_STEP, sst, vn } from './land'

/** The free world's summits: [z along the course, metres off its line, height, radius]. */
const FREE_PEAKS: [number, number, number, number][] = [[-12500, 3000, 1600, 2600], [-6000, 3600, 1200, 2200], [-15000, 1500, 1400, 2800], [1000, 3400, 900, 2000]]

export interface MountainTile { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array }

/** The tile for a course with `mountain`. Cells off the massif are 0 (the land's "not here"). `crop`: only part of it
 *  — the free world's mountain (POLAR SHELF's other pages): z0 … z1 along the course, `reach` either side of its line,
 *  the massif ending in a fall to the plain from `front` metres on. */
export function mountainTile(def: CourseDef, crop?: { z0: number; z1: number; reach: number; front: number }): MountainTile {
  const M = def.mountain!, L = def.km * 1000, step = LAND_STEP
  // (From 20 km above the start: the headwall behind the grid runs 12.5 km up to its cornice.)
  const z0 = crop?.z0 ?? -20000, z1 = crop?.z1 ?? L + 22000
  // (Past the finish the valley runs on along the line's own heading there — the runoff goes that way, and a valley
  //  stopped dead at the finish put the runout's floor under its wall.)
  const dxL = (def.xAt!(L) - def.xAt!(L - 200)) / 200
  const lineX = (z: number) => (z > L ? def.xAt!(L) + (z - L) * dxL : def.xAt!(Math.max(0, z)))
  let xmin = Infinity, xmax = -Infinity
  for (let z = z0; z <= z1; z += 500) { const x = lineX(z); xmin = Math.min(xmin, x); xmax = Math.max(xmax, x) }
  // (The massif's reach either side of the line: its outer flanks reach the plain by here.)
  const REACH = crop?.reach ?? 13000
  const x0 = Math.floor((xmin - REACH) / step) * step
  const nx = Math.ceil((xmax + REACH - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1
  const h = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * step, zc = Math.min(L, Math.max(0, z))
    const cx = lineX(z), top = M.top(z), half = M.half(zc), wall = M.wall(zc), flank = M.flank ? M.flank(zc) : half + 4200
    // (Behind the release zone the massif ends: its back falls to the plain; past the finish its walls sink.)
    const endK = sst(z0, z0 + 6000, z) * (1 - (crop ? sst(crop.front, z1 - 600, z) : sst(L + 6000, z1 - 2000, z)))
    const wallK = 1 - 0.75 * sst(L, L + 14000, z)
    for (let i = 0; i < nx; i++) {
      const x = x0 + i * step, side = x >= cx ? 1 : -1, a = Math.abs(x - cx)
      // The floor: a shallow trough (its middle lowest), rolling a few metres — snow, not moguls — and its own steps.
      let v = top + 36 * Math.min(1, (a / half) ** 2) + 4 * vn(x / 520, z / 520, 7) + (M.floor ? M.floor(z, a, half) : 0)
      if (a > half * 0.8) {
        const n = fbmR(x / 1700, z / 1700, 3, 31) * 0.5 + 0.5
        const up = sst(half * 0.8, half + 2400 + 900 * n, a)
        // A col every ~12 km, one side then the other: the ridge dips to a third — a window down to the plain.
        const zc2 = z + (side > 0 ? 6000 : 0), cz = Math.round(zc2 / 12000) * 12000, col = 1 - 0.65 * Math.exp(-(((zc2 - cz) / 1300) ** 2))
        // Ribs and gullies running down the walls (across the valley's axis); a jagged crest, peaks every few km.
        const rib = 1 - Math.abs(2 * (vn(a / 1800 + side * 31, z / 520, 41) * 0.5 + 0.5) - 1)
        const crest = Math.max(0, fbmR(z / 2600 + side * 17, 3.7, 2, 59)) * sst(half + 1100, half + 2600, a) * (1 - sst(flank - 300, flank + 900, a))
        v += (wall * wallK * up * (0.7 + 0.6 * n) * (1 + 0.22 * rib) + 650 * crest * wallK) * col + 160 * fbmR(x / 420, z / 420, 2, 53) * up
        // Past the ridges: the outer flanks, falling to the plain. (The free world's: spurs and gullies down them —
        //  falling evenly, from the air its sides were one smooth dark wall.)
        const spur = crop ? 1400 * (vn(z / 2200 + side * 7, a / 3000, 73) * 0.5 + 0.5) + 700 * fbmR(x / 1300, z / 1300, 2, 79) : 0
        v *= 1 - sst(flank + spur * 0.4, Math.max(flank + 2500, REACH - 600) + spur, a)
      }
      if (crop) {
        // The free world's massif, a mountain and not a cut of the race's valley: domed over the cirque (the race's
        // ridges hold a level crest — cropped, a plateau that ended in walls: from the air a loaf), its edge broken,
        // summits standing out of its ridges, spurs down its flanks.
        const zm = -9000, hl = z < zm ? zm - z0 + 1500 : crop.front - zm + 4000
        const u = (z - zm) / hl, w = a / (REACH - 300), ang = Math.atan2(w, u)
        const r = Math.hypot(u, w) * (1 + 0.18 * fbmR(Math.cos(ang) * 2.1 + 4.0, Math.sin(ang) * 2.1 + side, 3, 83))
        // Summits on the ridges round the cirque, and one over the cornice.
        let peaks = 0
        for (const [pz, pa, ph, pr] of FREE_PEAKS) { const dz = z - pz, da = a - pa; peaks += ph * Math.exp(-(dz * dz + da * da) / (pr * pr)) * (side > 0 ? 1 : 0.8) }
        v = (v + peaks * sst(half * 0.9, half + 1500, a)) * (1 - sst(0.25, 1.0, r)) ** 0.8
        // Spurs and gullies down the outer slopes.
        if (a > half + 1500) v *= 0.82 + 0.36 * (1 - Math.abs(2 * (vn(Math.atan2(z - zm, a) * 5.0 + side * 3, r * 4.0, 89) * 0.5 + 0.5) - 1))
      }
      v *= endK
      h[j * nx + i] = v > 0.5 ? v : 0
    }
  }
  return { x0, z0, step, nx, nz, h }
}
