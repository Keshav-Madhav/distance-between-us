// A mountain course's land (docs/AVALANCHE.md): the massif round the line, as a height tile added to the world's
// ground (terrain.ts setLand — the gorges' own mechanism, without their walls or caves). Along the line the floor
// falls as the course's `top` says; across it the floor is a shallow trough `half` wide, then the valley's sides
// climb `wall` metres in rock-broken slopes to the ridges, and past them the massif's outer flanks fall to the
// shelf, so from the summit the plain lies far below. Built once at boot (no worker: ~1.5 M cells, simple noise).
import type { CourseDef } from './course'
import { fbmR, LAND_STEP, sst, vn } from './land'

export interface MountainTile { x0: number; z0: number; step: number; nx: number; nz: number; h: Float32Array }

/** The tile for a course with `mountain`. Cells off the massif are 0 (the land's "not here"). */
export function mountainTile(def: CourseDef): MountainTile {
  const M = def.mountain!, L = def.km * 1000, step = LAND_STEP
  // (From 20 km above the start: the headwall behind the grid runs 12.5 km up to its cornice.)
  const z0 = -20000, z1 = L + 22000
  // (Past the finish the valley runs on along the line's own heading there — the runoff goes that way, and a valley
  //  stopped dead at the finish put the runout's floor under its wall.)
  const dxL = (def.xAt!(L) - def.xAt!(L - 200)) / 200
  const lineX = (z: number) => (z > L ? def.xAt!(L) + (z - L) * dxL : def.xAt!(Math.max(0, z)))
  let xmin = Infinity, xmax = -Infinity
  for (let z = z0; z <= z1; z += 500) { const x = lineX(z); xmin = Math.min(xmin, x); xmax = Math.max(xmax, x) }
  // (The massif's reach either side of the line: its outer flanks reach the plain by here.)
  const REACH = 13000
  const x0 = Math.floor((xmin - REACH) / step) * step
  const nx = Math.ceil((xmax + REACH - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1
  const h = new Float32Array(nx * nz)
  for (let j = 0; j < nz; j++) {
    const z = z0 + j * step, zc = Math.min(L, Math.max(0, z))
    const cx = lineX(z), top = M.top(z), half = M.half(zc), wall = M.wall(zc), flank = M.flank ? M.flank(zc) : half + 4200
    // (Behind the release zone the massif ends: its back falls to the plain; past the finish its walls sink.)
    const endK = sst(z0, z0 + 6000, z) * (1 - sst(L + 6000, z1 - 2000, z))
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
        // Past the ridges: the outer flanks, falling to the plain.
        v *= 1 - sst(flank, Math.max(flank + 2500, REACH - 600), a)
      }
      v *= endK
      h[j * nx + i] = v > 0.5 ? v : 0
    }
  }
  return { x0, z0, step, nx, nz, h }
}
