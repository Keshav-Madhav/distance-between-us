// The course's wear (course.ts wearTexture): the packed ground, the fresh grooves, the corridor — drawn on any 2D canvas, so a
// worker can draw it on an OffscreenCanvas (src/wearworker.ts) off the main thread: in a booting world it was ~50 ms of strokes
// and a big canvas's upload on the thread the world being flown shares.
export interface WearIn {
  px: Float32Array; pz: Float32Array; tx: Float32Array; tz: Float32Array
  n: number; gateHalf: number; W: number; H: number; x0: number; z0: number; kx: number; kz: number
}
const STEP = 40
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
type G = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
export function drawWear(g: G, d: WearIn): void {
  const { W, H, x0, z0, kx, kz } = d
  const tan = (i: number): [number, number] => { const k = Math.max(0, Math.min(d.n - 1, i)); return [d.tx[k], d.tz[k]] }
  g.fillStyle = '#000'
  g.fillRect(0, 0, W, H)
  g.globalCompositeOperation = 'lighter'
  g.lineJoin = 'round'
  g.lineCap = 'round'
  const path = (off: number) => {
    g.beginPath()
    for (let i = 0; i < d.n; i++) {
      const k = i
      const [tx, tz] = tan(k)
      const x = d.px[k] - tz * off, z = d.pz[k] + tx * off
      if (i === 0) g.moveTo((x - x0) * kx, (z - z0) * kz); else g.lineTo((x - x0) * kx, (z - z0) * kz)
    }
  }
  for (const [w, a] of [[520, 0.05], [300, 0.05]] as const) {
    g.strokeStyle = `rgba(255,0,0,${a})`
    g.lineWidth = w * kx
    path(0)
    g.stroke()
  }
  // Blue: the whole corridor, edge to edge (shaders that need "is this the course", e.g. CINDER's
  // lava crusting over where the course crosses it).
  g.strokeStyle = 'rgba(0,0,255,1)'
  g.lineWidth = (d.gateHalf * 2 + 120) * kx
  path(0)
  g.stroke()
  // ── The wear of thousands of races (the AI's lines, simulated) ──
  // Each line: the racing line (out-in-out — it cuts the inside of every bend, by how tight the
  // bend is) followed with that racer's own skill, a lateral bias and a slow wander. Stacked, the
  // packed ground darkens where most lines run (red), and the freshest grooves (green) braid
  // through it — worn by racing, not paved.
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const n = d.n
  // Curvature (signed) per point, smoothed: the racing line's offset toward the inside.
  const curv = new Float32Array(n)
  for (let i = 2; i < n - 2; i++) {
    const [ax, az] = tan(i - 2), [bx, bz] = tan(i + 2)
    curv[i] = (ax * bz - az * bx) / (4 * STEP)
  }
  const ideal = new Float32Array(n)
  const R = 18 // smoothing half-window (points): the line anticipates the apex
  for (let i = 0; i < n; i++) {
    let s2 = 0, w2 = 0
    for (let j = Math.max(0, i - R); j <= Math.min(n - 1, i + R); j++) { const w = 1 - Math.abs(j - i) / (R + 1); s2 += curv[j] * w; w2 += w }
    const c = s2 / w2
    ideal[i] = clamp(-Math.sign(c) * Math.min(1, Math.abs(c) * 900), -1, 1) * (d.gateHalf * 0.62)
  }
  const offs = new Float32Array(n)
  const line = (skill: number, bias: number, wander: number, ph: number) => {
    let w = 0, v = 0
    for (let i = 0; i < n; i++) {
      // A slow random wander (velocity-damped), so lines drift and cross rather than stay parallel.
      v = v * 0.96 + (rnd() - 0.5) * wander; w = w * 0.985 + v
      offs[i] = ideal[i] * skill + bias + w + Math.sin(i * 0.013 + ph) * 18
    }
  }
  const pathO = () => {
    g.beginPath()
    for (let i = 0; i < n; i++) {
      const [tx, tz] = tan(i)
      const x = d.px[i] - tz * offs[i], z = d.pz[i] + tx * offs[i]
      if (i === 0) g.moveTo((x - x0) * kx, (z - z0) * kz); else g.lineTo((x - x0) * kx, (z - z0) * kz)
    }
  }
  // Packing: many soft wide wakes.
  const LINES = Math.round(clamp(140000 / n, 120, 900))
  for (let l = 0; l < LINES; l++) {
    const skill = 0.55 + rnd() * 0.5
    line(skill, (rnd() + rnd() + rnd() - 1.5) * 90, 1.2 + rnd() * 2.5, rnd() * 6.28)
    g.strokeStyle = `rgba(255,0,0,${(1.3 / Math.sqrt(LINES)) * (0.6 + rnd() * 0.6)})`
    g.lineWidth = (26 + rnd() * 40) * kx
    pathO(); g.stroke()
  }
  // Fresh grooves: thin, sharper, broken (lifted where a craft skipped a crest).
  for (let l = 0; l < 150; l++) {
    line(0.6 + rnd() * 0.45, (rnd() + rnd() - 1) * 80, 0.8 + rnd() * 2.0, rnd() * 6.28)
    g.strokeStyle = `rgba(0,255,0,${0.14 + rnd() * 0.3})`
    g.lineWidth = Math.max(1, (2 + rnd() * 5) * kx)
    g.setLineDash([(300 + rnd() * 2500) * kx, (60 + rnd() * 500) * kx])
    g.lineDashOffset = rnd() * 3000
    pathO(); g.stroke()
  }
  g.setLineDash([])
}
