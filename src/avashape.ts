// AVALANCHE's ground (docs/AVALANCHE.md): its line, the floor's fall and steps, the valley's widths — what its race
// (course.ts AVALANCHE) and its massif (mountain.ts) are built from. No imports: the massif is built in workers
// (landworker.ts), and these are all they need of the course.
const ramp8 = (z: number) => (z <= 0 ? 0 : z >= 8000 ? 1 : (z / 8000) ** 2 * (3 - (2 * z) / 8000))
export const AVA_L = 150000
/** The terraces' serac steps: each lip's z (m) on the line — a 170 m drop in the floor just past it (curving downhill
 *  toward the sides, a little kicker before it). */
export const AVA_LIPS = [34000, 45000, 56000, 67000]
const AVA_DROP = 170
const sm = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
/** The rollovers: [start z, length, drop] — the descent concentrated where you can see it: the ground breaks away
 *  sharply at the top (steepest there, 12–34%) and eases out at the foot, so over each one the valley opens below you.
 *  (Spread as 1–5% grades and short pitches it read as level ground — "the altitude falls 3,220 → 280 m but nothing in
 *  the picture does", the terrain critic, round 2.) One right after GO, into the couloir, into the icefall, the runout. */
const AVA_ROLL: [number, number, number][] = [[2000, 3500, 600], [12000, 4000, 500], [70000, 4000, 450], [112000, 4000, 250]]
export const AVALANCHE_TOP = (z: number): number => {
  // Behind the grid, the headwall the snow comes down (the intro, race.ts avalOnGrid): from a bench 1.2 km deep, up
  // 1,800 m in 9.8 km, steepening to a cornice — over the grid's heads, so you watch it pour down. (A 7% slope behind,
  // it broke away on the horizon and never read as coming down.)
  if (z < -1200) return 3240 + 1800 * Math.min(1, (-z - 1200) / 9800) ** 1.5 + 60 * Math.min(1, Math.max(0, (-z - 11000) / 1500))
  // The benches (what is not rollover): nearly level, the terraces' 900 m in their line (the steps cut it into the floor).
  const seg: [number, number][] = [[-1200, 3240], [0, 3200], [2000, 3180], [5500, 3180], [12000, 3120], [16000, 3120], [26000, 3050], [70000, 2150], [74000, 2150], [112000, 1900], [116000, 1900], [AVA_L, 1800], [AVA_L + 30000, 1800]]
  let h = seg[0][1]
  for (let k = 1; k < seg.length; k++) {
    const [z0, h0] = seg[k - 1], [z1, h1] = seg[k]
    if (z >= z0 && z <= z1) { h = h0 + ((h1 - h0) * (z - z0)) / (z1 - z0); break }
    if (z > z1) h = h1
  }
  for (const [z0, len, d] of AVA_ROLL) { const t = Math.min(1, Math.max(0, (z - z0) / len)); h -= d * (1 - (1 - t) * (1 - t)) }
  return h
}
/** The ridges' crest: level, ~4.2 km, so the valley deepens as you go down (walls shrinking with the floor read as
 *  climbing out); past 100 km it falls away and the valley opens onto the shelf. */
export const AVA_CREST = (z: number): number => 4200 - (4200 - AVALANCHE_TOP(z) - 300) * sm(100000, 125000, z)
/** The terraces' floor against the smooth line: it runs on a little above it and falls 170 m at each lip — over
 *  110 m, two cells of the land's grid (in one, the curved lip drew as a row of black teeth; still steep enough to
 *  fly off) — with a 12 m kicker before. Off the line the lip runs downhill (z + 400·(a/half)²) and the step fades
 *  into the walls. Zero at both ends of the terraces. */
export const AVA_FLOOR = (z: number, a: number, half: number): number => {
  const zz = z - 400 * Math.min(1, a / half) ** 2
  if (zz < 26000 || zz > 70000) return 0
  let g = (AVA_DROP * AVA_LIPS.length * (zz - 26000)) / 44000
  for (const L of AVA_LIPS) g += 12 * sm(L - 350, L - 40, zz) * (1 - sm(L, L + 110, zz)) - AVA_DROP * sm(L, L + 110, zz)
  return g * (1 - sm(half * 0.9, half * 1.5, a))
}
export const AVA_XAT = (z: number): number => {
  // The valley's own sweep: long bends, none tighter than ~6 km round — at Mach 10 there is no hairpin to take. Straight
  // down the terraces: off their steps you fly 5–9 km hands-off, and where the line bent under the flight every rival
  // came down beside the next gate and missed it.
  const wander = (q: number) => 2200 * Math.sin((2 * Math.PI * q) / 62000 + 0.6) - 2200 * Math.sin(0.6)
  const T = sm(26000, 30000, z) * (1 - sm(73000, 77000, z)), flat = (wander(28000) + wander(75000)) / 2
  const sweep = 900 * Math.sin((2 * Math.PI * z) / 23000 + 1.3) * sm(70000, 80000, z) * (1 - sm(105000, 112000, z))
  return ramp8(z) * (wander(z) * (1 - T) + flat * T + sweep)
}
// The floor: an open shoulder on the cornice, a chute in the couloir, wide terraces, the icefall, the shelf.
export const AVA_HALF = (z: number): number => 650 + 50 * sm(6000, 10000, z) + 1100 * sm(24000, 28000, z) - 400 * sm(68000, 72000, z) + 1600 * sm(110000, 130000, z)
// The walls: up to the level crest — deeper the further down you are, until the valley opens at the runout.
export const AVA_WALL = (z: number): number => Math.max(250, AVA_CREST(z) - AVALANCHE_TOP(z))
// (On the shoulder the massif falls away close by: the plain is in sight from the grid.)
export const AVA_FLANK = (z: number): number => 2300 + 3300 * sm(4000, 9000, z)
/** What mountain.ts builds the massif from. */
export const AVA_SHAPE = { id: 'avalanche', km: AVA_L / 1000, xAt: AVA_XAT, mountain: { top: AVALANCHE_TOP, floor: AVA_FLOOR, half: AVA_HALF, wall: AVA_WALL, flank: AVA_FLANK } }
