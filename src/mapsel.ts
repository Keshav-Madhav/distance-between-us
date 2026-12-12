// The menu's map of a world's courses (the user's pick, 2026-12-12: "map-first"): every course of the picked world drawn as
// its own track — its true shape, fitted to its place on a contoured chart of the world, a dotted route joining them in the
// list's order — hover to highlight, click to pick. Drawn only when something changes (a pick, a hover, a resize), never per
// frame: a canvas the browser composites as a still.

export interface MapCourse {
  /** Index into COURSES (what a pick reports). */
  i: number
  id: string
  name: string
  km: string
  /** The line, in metres (any frame: fitted here). */
  xs: ArrayLike<number>
  zs: ArrayLike<number>
  loop: boolean
  /** 0 none … 3 gold. */
  medal: number
  best: string | null
  tag: '' | 'new' | 'next' | 'nt'
}

const PALETTE: Record<string, [string, string, string]> = {
  // [ground centre, ground edge, contour ink]
  desert: ['#3a2416', '#140c08', 'rgba(255,214,170,0.07)'],
  ice: ['#22324a', '#0b111c', 'rgba(200,230,255,0.08)'],
  lava: ['#2c1814', '#0c0707', 'rgba(255,150,90,0.07)'],
  forest: ['#1d2d18', '#0a1008', 'rgba(200,240,170,0.07)'],
  jungle: ['#16261d', '#070e0a', 'rgba(170,230,190,0.07)'],
  city: ['#1d1430', '#08060f', 'rgba(220,170,255,0.08)'],
  space: ['#0f1730', '#04060d', 'rgba(170,200,255,0.07)'],
}
const MEDAL_C = ['', '#c27a3e', '#c9cdd4', '#e8b33a']
const FONT = '"Chakra Petch", system-ui, sans-serif'

const hash = (s: string): number => { let h = 2166136261; for (let k = 0; k < s.length; k++) h = Math.imul(h ^ s.charCodeAt(k), 16777619); return ((h >>> 0) % 10000) / 10000 }

interface Slot { cx: number; cy: number; w: number; h: number; c: MapCourse; pts: Float32Array; /** The drawn line's lowest point (its label hangs under it). */ yBot: number }

export class MapSel {
  private list: MapCourse[] = []
  private world = 'desert'
  private picked = -1
  private hover = -1
  private slots: Slot[] = []
  /** Simplified lines, kept per course (a line is thousands of points: drawn as a few hundred). */
  private readonly lines = new Map<string, Float32Array>()
  private raf = 0

  constructor(private readonly cv: HTMLCanvasElement, private readonly onHover: (i: number) => void, private readonly onPick: (i: number) => void) {
    cv.addEventListener('pointermove', (e) => this.setHover(this.hit(e)))
    cv.addEventListener('pointerleave', () => this.setHover(-1))
    cv.addEventListener('click', (e) => { const i = this.hit(e); if (i >= 0) this.onPick(i) })
    addEventListener('resize', () => this.draw())
    void document.fonts?.ready?.then(() => this.draw())
  }

  set(world: string, list: MapCourse[], picked: number): void {
    this.world = world; this.list = list; this.picked = picked
    this.draw()
  }
  /** From the list: a row pointed at lights its track. */
  setHover(i: number, fromMap = true): void {
    if (i === this.hover) return
    this.hover = i
    this.cv.style.cursor = i >= 0 ? 'pointer' : ''
    if (fromMap) this.onHover(i)
    this.draw()
  }

  private hit(e: PointerEvent | MouseEvent): number {
    const r = this.cv.getBoundingClientRect(), dpr = this.cv.width / Math.max(1, r.width)
    const x = (e.clientX - r.left) * dpr, y = (e.clientY - r.top) * dpr
    let best = -1, bd = Infinity
    // (The line's box down to its label: pointing at a name picks it too.)
    for (const s of this.slots) {
      const top = s.cy - s.h * 0.55, bot = s.yBot + 44 * dpr
      if (x < s.cx - s.w * 0.55 || x > s.cx + s.w * 0.55 || y < top || y > bot) continue
      const d = Math.hypot(x - s.cx, y - (top + bot) / 2)
      if (d < bd) { bd = d; best = s.c.i }
    }
    return best
  }

  private line(c: MapCourse): Float32Array {
    let p = this.lines.get(c.id)
    if (p) return p
    const n = c.xs.length, step = Math.max(1, Math.floor(n / 360)), out: number[] = []
    for (let k = 0; k < n; k += step) out.push(c.xs[k], c.zs[k])
    if ((n - 1) % step) out.push(c.xs[n - 1], c.zs[n - 1])
    p = Float32Array.from(out)
    this.lines.set(c.id, p)
    return p
  }

  /** Coalesced to one draw a frame (a hover sweep asked many times). */
  draw(): void {
    if (this.raf) return
    this.raf = requestAnimationFrame(() => { this.raf = 0; this.paint() })
  }

  private paint(): void {
    const cv = this.cv, cw = cv.clientWidth, ch = cv.clientHeight
    if (!cw || !ch) return
    const dpr = Math.min(2, devicePixelRatio || 1)
    const W = Math.round(cw * dpr), H = Math.round(ch * dpr)
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H }
    const g = cv.getContext('2d')!
    const [c0, c1, ink] = PALETTE[this.world] ?? PALETTE.desert
    // The ground: a vignette of the world's own tone, contours, a faint survey grid.
    const bg = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75)
    bg.addColorStop(0, c0); bg.addColorStop(1, c1)
    g.fillStyle = bg; g.fillRect(0, 0, W, H)
    g.strokeStyle = 'rgba(255,255,255,0.025)'; g.lineWidth = 1
    const gs = 48 * dpr
    g.beginPath()
    for (let x = gs; x < W; x += gs) { g.moveTo(x, 0); g.lineTo(x, H) }
    for (let y = gs; y < H; y += gs) { g.moveTo(0, y); g.lineTo(W, y) }
    g.stroke()
    const seed = hash(this.world)
    g.strokeStyle = ink; g.lineWidth = 1 * dpr
    for (let hill = 0; hill < 3; hill++) {
      const hx = W * (0.18 + 0.64 * ((seed * 7.3 + hill * 0.37) % 1)), hy = H * (0.2 + 0.6 * ((seed * 3.1 + hill * 0.61) % 1))
      for (let ring = 1; ring <= 7; ring++) {
        const r = ring * Math.min(W, H) * 0.06, ph = hill * 1.7 + ring * 0.3
        g.beginPath()
        for (let k = 0; k <= 64; k++) {
          const a = (k / 64) * Math.PI * 2, rr = r * (1 + 0.12 * Math.sin(3 * a + ph) + 0.07 * Math.sin(5 * a + ph * 2))
          const x = hx + Math.cos(a) * rr * 1.25, y = hy + Math.sin(a) * rr
          if (k) g.lineTo(x, y); else g.moveTo(x, y)
        }
        g.stroke()
      }
    }
    // The places: rows of up to three, every other row half a place across, each nudged by its own name.
    const N = this.list.length
    this.slots = []
    if (!N) return
    const cols = N <= 2 ? N : N === 4 ? 2 : 3, rows = Math.ceil(N / cols)
    const padX = 22 * dpr, padTop = 18 * dpr, padBot = 10 * dpr
    const cellW = (W - padX * 2) / cols, cellH = (H - padTop - padBot) / rows
    this.list.forEach((c, k) => {
      const row = Math.floor(k / cols), col = k % cols, inRow = Math.min(cols, N - row * cols)
      const shift = (cols - inRow) * cellW * 0.5 + (row % 2 && inRow === cols && cols > 1 ? cellW * 0.08 : 0)
      const j = hash(c.id)
      const cx = padX + shift + cellW * (col + 0.5) + (j - 0.5) * cellW * 0.1
      const cy = padTop + cellH * (row + 0.4) + (hash(c.id + 'y') - 0.5) * cellH * 0.06
      this.slots.push({ cx, cy, w: cellW * 0.84, h: cellH * 0.6, c, pts: this.line(c), yBot: cy })
    })
    // The route between them, in the list's order: dotted, faint.
    g.save()
    g.setLineDash([2 * dpr, 7 * dpr]); g.strokeStyle = 'rgba(255,240,225,0.16)'; g.lineWidth = 1.5 * dpr
    g.beginPath()
    this.slots.forEach((s, k) => { if (k) g.lineTo(s.cx, s.cy); else g.moveTo(s.cx, s.cy) })
    g.stroke()
    g.restore()
    // Each track: fitted to its place (turned a quarter if that fits it bigger), drawn dark under, then in its state.
    for (const s of this.slots) this.track(g, s, dpr)
    for (const s of this.slots) this.label(g, s, dpr, cellH)
  }

  private track(g: CanvasRenderingContext2D, s: Slot, dpr: number): void {
    const p = s.pts, n = p.length / 2
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity
    for (let k = 0; k < n; k++) { const x = p[k * 2], z = p[k * 2 + 1]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (z < z0) z0 = z; if (z > z1) z1 = z }
    const dx = Math.max(1, x1 - x0), dz = Math.max(1, z1 - z0)
    const kA = Math.min(s.w / dx, s.h / dz), kB = Math.min(s.w / dz, s.h / dx)
    const turn = kB > kA * 1.15
    const k = turn ? kB : kA, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2
    const P = (i: number): [number, number] => {
      const x = (p[i * 2] - mx) * k, z = (p[i * 2 + 1] - mz) * k
      return turn ? [s.cx + z, s.cy + x] : [s.cx + x, s.cy - z]
    }
    const isP = s.c.i === this.picked, isH = s.c.i === this.hover
    let yb = -Infinity
    for (let i = 0; i < n; i++) yb = Math.max(yb, P(i)[1])
    s.yBot = yb
    const path = () => { g.beginPath(); for (let i = 0; i < n; i++) { const [x, y] = P(i); if (i) g.lineTo(x, y); else g.moveTo(x, y) } if (s.c.loop) g.closePath() }
    g.lineJoin = 'round'; g.lineCap = 'round'
    path(); g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = (isP ? 9 : 6) * dpr; g.stroke()
    if (isP || isH) { path(); g.strokeStyle = isP ? 'rgba(255,106,26,0.28)' : 'rgba(127,216,255,0.22)'; g.lineWidth = 14 * dpr; g.stroke() }
    path(); g.strokeStyle = isP ? '#ff6a1a' : isH ? '#9fe3ff' : 'rgba(255,244,234,0.62)'; g.lineWidth = (isP ? 3.2 : isH ? 2.6 : 1.8) * dpr; g.stroke()
    // Start (a light dot) and, on an open course, the finish (a small chequer).
    const [sx, sy] = P(0)
    g.fillStyle = isP ? '#fff4ea' : 'rgba(255,244,234,0.8)'; g.beginPath(); g.arc(sx, sy, (isP ? 3.6 : 2.6) * dpr, 0, Math.PI * 2); g.fill()
    if (!s.c.loop) {
      const [fx, fy] = P(n - 1), q = 2.2 * dpr
      for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) { g.fillStyle = (a + b) % 2 ? '#111' : '#f4efe8'; g.fillRect(fx - q + a * q, fy - q + b * q, q, q) }
    }
  }

  private label(g: CanvasRenderingContext2D, s: Slot, dpr: number, cellH: number): void {
    const c = s.c, isP = c.i === this.picked, isH = c.i === this.hover
    // (Under the line itself: a straight course is a thin stroke, and under its slot the name hung far below it.)
    const y = s.yBot + Math.min(24 * dpr, cellH * 0.18)
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'
    g.font = `700 ${11.5 * dpr}px ${FONT}`
    // (Letter-spaced by hand where the canvas has no letterSpacing.)
    const name = c.name
    const ls = 1.6 * dpr
    const ctx = g as CanvasRenderingContext2D & { letterSpacing?: string }
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${ls}px`
    g.fillStyle = 'rgba(0,0,0,0.65)'; g.fillText(name, s.cx + 1 * dpr, y + 1 * dpr)
    g.fillStyle = isP ? '#ffb07a' : isH ? '#bfeeff' : '#f4ece4'
    g.fillText(name, s.cx, y)
    // The second line: the medal and best, else the length; the marker after it.
    g.font = `600 ${10 * dpr}px ${FONT}`
    if ('letterSpacing' in ctx) ctx.letterSpacing = `${1 * dpr}px`
    const sub = c.best ?? c.km
    const tag = c.tag === 'new' ? 'NEW' : c.tag === 'next' ? '▸ NEXT' : c.tag === 'nt' ? 'NOT TRIED' : ''
    const subW = g.measureText(sub).width, tagW = tag ? g.measureText(tag).width + 10 * dpr : 0
    const medalW = c.medal ? 12 * dpr : 0
    const total = medalW + subW + (tag ? 8 * dpr + tagW : 0)
    let x = s.cx - total / 2
    const y2 = y + 15 * dpr
    if (c.medal) { g.fillStyle = MEDAL_C[c.medal]; g.beginPath(); g.arc(x + 4 * dpr, y2 - 3.5 * dpr, 4 * dpr, 0, Math.PI * 2); g.fill(); x += medalW }
    g.textAlign = 'left'
    g.fillStyle = 'rgba(244,236,228,0.62)'; g.fillText(sub, x, y2); x += subW + 8 * dpr
    if (tag) {
      const h = 13 * dpr, ty = y2 - 10 * dpr
      if (c.tag === 'new') { g.fillStyle = '#ff6a1a'; g.fillRect(x, ty, tagW, h); g.fillStyle = '#160a04' }
      else if (c.tag === 'next') { g.strokeStyle = '#7fd8ff'; g.lineWidth = 1 * dpr; g.strokeRect(x + 0.5, ty + 0.5, tagW - 1, h - 1); g.fillStyle = '#7fd8ff' }
      else g.fillStyle = 'rgba(244,236,228,0.4)'
      g.fillText(tag, x + 5 * dpr, y2)
    }
    if ('letterSpacing' in ctx) ctx.letterSpacing = '0px'
  }
}
