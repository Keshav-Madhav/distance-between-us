// The first n values of a buffer uploaded this frame, with no garbage.
// (three empties an attribute's updateRanges after each upload, and addUpdateRange pushed a new { start, count } every
//  call: every instanced set, particle pool and line every frame — the LOD sets alone ~0.75 MB/s of garbage racing on LOW,
//  tools/allocprobe.mjs. Each buffer keeps one range object here and pushes that.)
const RANGE = Symbol('range')
type Ranged = { updateRanges: { start: number; count: number }[]; needsUpdate: boolean; [RANGE]?: { start: number; count: number } }
export function uploadFirst(a: object, count: number): void {
  const b = a as Ranged
  let r = b[RANGE]
  if (!r) { r = { start: 0, count: 0 }; b[RANGE] = r }
  r.start = 0; r.count = count
  b.updateRanges.length = 0
  b.updateRanges.push(r)
  b.needsUpdate = true
}
