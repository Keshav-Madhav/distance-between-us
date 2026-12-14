// The flight HUD, minimal (the user, 2026-12-14: "a flight level and angle reticle like flight games … and altitude
// minimum", then "too big, way too big", then "still too much, make a really minimal one" — and the altitude jumped,
// and the marks shook): a thin horizon line with a gap for the marker, faint ±10° ticks, a small flight-path marker
// where the craft is really going, and the height as one small number beside them (amber MIN under MIN_ALT over the
// ground). Steady: the marks are drawn from a smoothed copy of the camera's axes (the view's shake and turbulence are
// left out of them), and the height (over the ground, as the score box gives it) is smoothed and shown to 10 m — raw,
// it jumped with every mesa and canyon passed over. One 2D canvas while flying; SETTINGS → FLIGHT HUD turns it off.
import * as THREE from 'three'

export interface FlightHudIn {
  cam: THREE.PerspectiveCamera
  vel: THREE.Vector3
  /** The height shown (m) and the height over the ground under the craft (for MIN). */
  alt: number
  agl: number
  dt: number
  /** The craft's heading (radians, from +z toward +x); null hides the readout (a race: its top bar is there). */
  hdg: number | null
}

const UP = new THREE.Vector3(0, 1, 0)
const GREEN = 'rgba(150,255,180,0.7)', DIM = 'rgba(150,255,180,0.58)', AMBER = '#ffc24a'
/** Under this height over the ground (m) the readout turns amber and says MIN. */
export const MIN_ALT = 120

export class FlightHud {
  private readonly cv: HTMLCanvasElement
  private readonly g: CanvasRenderingContext2D
  private w = 0; private h = 0; private dpr = 1
  private shown = false
  private ff = ''
  // The smoothed camera axes the marks are drawn from, and the smoothed readouts.
  private readonly f = new THREE.Vector3(0, 0, -1); private readonly u = new THREE.Vector3(0, 1, 0); private readonly r = new THREE.Vector3(1, 0, 0)
  private readonly tf = new THREE.Vector3(); private readonly tu = new THREE.Vector3(); private readonly d = new THREE.Vector3()
  private readonly fh = new THREE.Vector3(); private readonly rh = new THREE.Vector3()
  private alt = NaN; private agl = NaN; private vy = 0; private fresh = true

  constructor() {
    this.cv = document.createElement('canvas')
    this.cv.id = 'fhud'
    this.cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:3'
    document.body.appendChild(this.cv)
    this.g = this.cv.getContext('2d')!
  }

  hide(): void { if (this.shown) { this.shown = false; this.fresh = true; this.cv.style.display = 'none' } }

  /** Screen px of a world direction, through the smoothed camera; false behind it. */
  private P(dir: THREE.Vector3, k: number, out: [number, number]): boolean {
    const z = dir.dot(this.f)
    if (z < 0.05) return false
    out[0] = this.w / 2 + (dir.dot(this.r) / z) * k
    out[1] = this.h / 2 - (dir.dot(this.u) / z) * k
    return true
  }

  draw(i: FlightHudIn): void {
    const dpr = Math.min(2, devicePixelRatio || 1)
    if (innerWidth !== this.w || innerHeight !== this.h || dpr !== this.dpr) {
      this.w = innerWidth; this.h = innerHeight; this.dpr = dpr
      this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr)
    }
    if (!this.shown) { this.shown = true; this.cv.style.display = 'block' }
    if (!this.ff) this.ff = getComputedStyle(document.body).fontFamily
    // The camera's axes, smoothed (~60 ms): the shake's quick wobble left out, the view's real turns followed.
    i.cam.getWorldDirection(this.tf)
    this.tu.set(0, 1, 0).applyQuaternion(i.cam.quaternion)
    const k = this.fresh ? 1 : 1 - Math.exp(-Math.min(0.1, i.dt) * 16)
    this.f.lerp(this.tf, k).normalize()
    this.u.lerp(this.tu, k)
    this.r.crossVectors(this.f, this.u).normalize()
    this.u.crossVectors(this.r, this.f).normalize()
    // The readouts, smoothed (~0.4 s).
    const ka = this.fresh ? 1 : 1 - Math.exp(-Math.min(0.1, i.dt) * 2.5)
    this.alt = this.fresh || !isFinite(this.alt) ? i.alt : this.alt + (i.alt - this.alt) * ka
    this.agl = this.fresh || !isFinite(this.agl) ? i.agl : this.agl + (i.agl - this.agl) * ka
    this.vy = this.fresh ? i.vel.y : this.vy + (i.vel.y - this.vy) * ka
    this.fresh = false

    const g = this.g, W = this.w, H = this.h, cx = W / 2, cy = H / 2
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    const kp = (H / 2) / Math.tan((i.cam.fov * Math.PI) / 360)
    this.fh.set(this.f.x, 0, this.f.z)
    if (this.fh.lengthSq() < 1e-6) this.fh.set(0, 0, 1)
    this.fh.normalize()
    this.rh.crossVectors(this.fh, UP).normalize()
    g.lineWidth = 1; g.lineCap = 'round'
    const a: [number, number] = [0, 0], b: [number, number] = [0, 0]
    const seg = (th: number, wOut: number, wIn: number, col: string) => {
      const rad = th * THREE.MathUtils.DEG2RAD, cs = Math.cos(rad), sn = Math.sin(rad)
      g.strokeStyle = col
      for (const s of [-1, 1]) {
        this.d.copy(this.fh).multiplyScalar(cs).addScaledVector(UP, sn).addScaledVector(this.rh, s * wOut)
        if (!this.P(this.d, kp, a)) continue
        this.d.copy(this.fh).multiplyScalar(cs).addScaledVector(UP, sn).addScaledVector(this.rh, s * wIn)
        if (!this.P(this.d, kp, b)) continue
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke()
      }
    }
    // The horizon, and faint ticks 10° and 20° above and below it, numbered small at their right ends.
    // (A little back after "make a really minimal one": "need a little more back … angle and some small stuff".)
    seg(0, 0.16, 0.035, GREEN)
    g.font = `600 8px ${this.ff}`; g.fillStyle = DIM; g.textAlign = 'left'; g.textBaseline = 'middle'
    for (const th of [10, -10, 20, -20]) {
      seg(th, Math.abs(th) === 10 ? 0.045 : 0.032, 0.02, DIM)
      const rad = th * THREE.MathUtils.DEG2RAD
      this.d.copy(this.fh).multiplyScalar(Math.cos(rad)).addScaledVector(UP, Math.sin(rad)).addScaledVector(this.rh, (Math.abs(th) === 10 ? 0.045 : 0.032) + 0.012)
      if (this.P(this.d, kp, a)) g.fillText(String(Math.abs(th)), a[0], a[1])
    }

    // The bank: a short arc over the centre (±45°), ticks at 15°, a pointer square to the horizon as it lies on screen.
    {
      const rb = Math.min(W, H) * 0.12
      let bank = 0
      this.d.copy(this.fh).addScaledVector(this.rh, -0.1); const okL = this.P(this.d, kp, a)
      this.d.copy(this.fh).addScaledVector(this.rh, 0.1); const okR = this.P(this.d, kp, b)
      if (okL && okR) { bank = Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.abs(bank) > Math.PI / 2) bank -= Math.sign(bank) * Math.PI }
      g.strokeStyle = DIM
      g.beginPath(); g.arc(cx, cy, rb, -Math.PI / 2 - Math.PI / 4, -Math.PI / 2 + Math.PI / 4); g.stroke()
      for (const deg of [-45, -30, -15, 0, 15, 30, 45]) {
        const an = -Math.PI / 2 + deg * THREE.MathUtils.DEG2RAD, len = deg === 0 ? 5 : 3
        g.beginPath(); g.moveTo(cx + Math.cos(an) * rb, cy + Math.sin(an) * rb); g.lineTo(cx + Math.cos(an) * (rb + len), cy + Math.sin(an) * (rb + len)); g.stroke()
      }
      const an = -Math.PI / 2 + THREE.MathUtils.clamp(bank, -Math.PI / 4 - 0.15, Math.PI / 4 + 0.15)
      const px = cx + Math.cos(an) * (rb - 2), py = cy + Math.sin(an) * (rb - 2), tx = Math.cos(an), ty = Math.sin(an)
      g.fillStyle = GREEN
      g.beginPath(); g.moveTo(px, py); g.lineTo(px - tx * 5 - ty * 3, py - ty * 5 + tx * 3); g.lineTo(px - tx * 5 + ty * 3, py - ty * 5 - tx * 3); g.closePath(); g.fill()
      const bd = Math.round(Math.abs(bank) * THREE.MathUtils.RAD2DEG)
      if (bd >= 5) { g.font = `600 8px ${this.ff}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(`${bd}°`, px - tx * 12, py - ty * 12) }
      // The heading, small, over the arc (not in a race).
      if (i.hdg !== null) {
        const hd = ((i.hdg * THREE.MathUtils.RAD2DEG) % 360 + 360) % 360
        g.font = `600 9px ${this.ff}`; g.fillStyle = DIM; g.textAlign = 'center'; g.textBaseline = 'bottom'
        g.fillText(String(Math.round(hd) % 360).padStart(3, '0'), cx, cy - rb - 7)
      }
    }

    // Where the craft is really going.
    const sp = i.vel.length()
    if (sp > 20) {
      this.d.copy(i.vel).divideScalar(sp)
      if (this.P(this.d, kp, a)) {
        const [x, y] = a
        g.strokeStyle = GREEN
        g.beginPath(); g.arc(x, y, 3.5, 0, Math.PI * 2); g.stroke()
        g.beginPath(); g.moveTo(x - 3.5, y); g.lineTo(x - 9, y); g.moveTo(x + 3.5, y); g.lineTo(x + 9, y); g.moveTo(x, y - 3.5); g.lineTo(x, y - 7); g.stroke()
      }
    }

    // The height: one small number right of centre; amber with MIN close over the ground.
    const low = this.agl < MIN_ALT
    g.font = `600 10px ${this.ff}`
    g.textAlign = 'left'; g.textBaseline = 'middle'
    g.fillStyle = low ? AMBER : GREEN
    const al = Math.max(0, this.alt)
    g.fillText(al >= 10000 ? `${(al / 1000).toFixed(1)} KM` : `${Math.round(al / 10) * 10} M`, cx + Math.min(W, H) * 0.14, cy)
    // The climb, small, under it.
    g.font = `600 8px ${this.ff}`; g.fillStyle = DIM
    g.fillText(`${this.vy >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(this.vy))}`, cx + Math.min(W, H) * 0.14, cy + 11)
    if (low) { g.font = `700 9px ${this.ff}`; g.fillStyle = AMBER; g.fillText('MIN', cx + Math.min(W, H) * 0.14, cy + 22) }
  }
}
