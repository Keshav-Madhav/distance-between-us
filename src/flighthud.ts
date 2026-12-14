// The flight HUD (the user, 2026-12-14: "a flight level and angle reticle like flight games … and altitude minimum"):
// a pitch ladder drawn from the real camera (so it rolls and pitches with the view: 10° lines, solid above the horizon,
// dashed below), a bank arc with its pointer, the nose's waterline mark, a flight-path marker where the craft is really
// going, a heading readout, and an altitude tape with the minimum altitude marked — MIN ALT under it (the game's own
// PULL UP · SPACE warns of the ground). One 2D canvas over the view, drawn only while flying; SETTINGS → FLIGHT HUD turns it off.
import * as THREE from 'three'

export interface FlightHudIn {
  cam: THREE.PerspectiveCamera
  /** The craft's axes (world). */
  fwd: THREE.Vector3; right: THREE.Vector3; up: THREE.Vector3
  vel: THREE.Vector3
  /** Height over the ground under the craft, m. */
  agl: number
  /** The flight-path marker (off where another mark already shows the velocity). */
  fpm: boolean
  /** The heading readout above the bank arc (not in a race: the race's top bar sits there). */
  heading: boolean
}

const UP = new THREE.Vector3(0, 1, 0)
const GREEN = 'rgba(140,255,170,0.72)', AMBER = '#ffc24a', RED = '#ff5a4a'
/** Under this height (m) the tape is red and the readout says MIN ALT. */
export const MIN_ALT = 120

export class FlightHud {
  private readonly cv: HTMLCanvasElement
  private readonly g: CanvasRenderingContext2D
  private w = 0; private h = 0; private dpr = 1
  private shown = false
  /** The page's font, read once (getComputedStyle a frame can force a style recalc). */
  private ff = ''
  private readonly cf = new THREE.Vector3(); private readonly fh = new THREE.Vector3(); private readonly rh = new THREE.Vector3()
  private readonly t = new THREE.Vector3(); private readonly d = new THREE.Vector3()

  constructor() {
    this.cv = document.createElement('canvas')
    this.cv.id = 'fhud'
    this.cv.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;display:none;z-index:3'
    document.body.appendChild(this.cv)
    this.g = this.cv.getContext('2d')!
  }

  hide(): void { if (this.shown) { this.shown = false; this.cv.style.display = 'none' } }

  /** Screen px of a world direction from the camera; null behind it. */
  private P(dir: THREE.Vector3, out: [number, number]): boolean {
    if (dir.dot(this.cf) < 0.05) return false
    this.t.copy(this.cfPos).addScaledVector(dir, 1000).project(this.camRef!)
    out[0] = (this.t.x * 0.5 + 0.5) * this.w; out[1] = (-this.t.y * 0.5 + 0.5) * this.h
    return true
  }
  private camRef: THREE.PerspectiveCamera | null = null
  private readonly cfPos = new THREE.Vector3()

  draw(i: FlightHudIn): void {
    const dpr = Math.min(2, devicePixelRatio || 1)
    if (innerWidth !== this.w || innerHeight !== this.h || dpr !== this.dpr) {
      this.w = innerWidth; this.h = innerHeight; this.dpr = dpr
      this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr)
    }
    if (!this.shown) { this.shown = true; this.cv.style.display = 'block' }
    if (!this.ff) this.ff = getComputedStyle(document.body).fontFamily
    const g = this.g, W = this.w, H = this.h
    g.setTransform(dpr, 0, 0, dpr, 0, 0)
    g.clearRect(0, 0, W, H)
    this.camRef = i.cam
    i.cam.getWorldDirection(this.cf)
    this.cfPos.setFromMatrixPosition(i.cam.matrixWorld)
    this.fh.set(this.cf.x, 0, this.cf.z)
    if (this.fh.lengthSq() < 1e-6) this.fh.set(i.fwd.x, 0, i.fwd.z)
    this.fh.normalize()
    this.rh.crossVectors(this.fh, UP).normalize()
    g.lineWidth = 1.1; g.lineCap = 'round'
    g.font = `600 9px ${this.ff}`
    g.shadowColor = 'rgba(0,0,0,0.55)'; g.shadowBlur = 3
    g.strokeStyle = GREEN; g.fillStyle = GREEN

    // ── pitch ladder: inside a circle just within the bank arc (over the whole screen it ran across the HUD's text) ──
    // (Small and quiet: at 0.36 of the screen the user found it "way too big".)
    const cx = W / 2, cy = H / 2, R = Math.min(W, H) * 0.2
    // (And stopping above the speed readout at the bottom of the screen.)
    g.save(); g.beginPath(); g.arc(cx, cy, R * 0.9, 0, Math.PI * 2); g.clip(); g.beginPath(); g.rect(0, 0, W, cy + R * 0.7); g.clip()
    const camPitch = Math.asin(THREE.MathUtils.clamp(this.cf.y, -1, 1)) * THREE.MathUtils.RAD2DEG
    const a: [number, number] = [0, 0], b: [number, number] = [0, 0], c: [number, number] = [0, 0], e: [number, number] = [0, 0]
    for (let th = -90; th <= 90; th += 5) {
      if (Math.abs(th - camPitch) > 22) continue
      const major = th % 10 === 0, rad = th * THREE.MathUtils.DEG2RAD
      const cos = Math.cos(rad), sin = Math.sin(rad)
      const wOut = th === 0 ? 0.2 : major ? 0.075 : 0.035, wIn = th === 0 ? 0.035 : 0.026
      // Two halves, a gap in the middle for the markers.
      let drawn = false
      for (const s of [-1, 1]) {
        this.d.copy(this.fh).multiplyScalar(cos).addScaledVector(UP, sin).addScaledVector(this.rh, s * wOut)
        const okA = this.P(this.d, a)
        this.d.copy(this.fh).multiplyScalar(cos).addScaledVector(UP, sin).addScaledVector(this.rh, s * wIn)
        const okB = this.P(this.d, b)
        if (!okA || !okB) continue
        drawn = true
        g.setLineDash(th < 0 ? [7, 5] : [])
        g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); g.stroke()
        if (th !== 0 && major) {
          // An end tick toward the horizon, and the number outside.
          const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1
          let nx = -dy / L, ny = dx / L
          // (Toward the horizon: down the screen for a line above it, up for one below.)
          this.d.copy(this.fh).multiplyScalar(Math.cos(rad - Math.sign(th) * 0.02)).addScaledVector(UP, Math.sin(rad - Math.sign(th) * 0.02)).addScaledVector(this.rh, s * wOut)
          if (this.P(this.d, c)) { const tx = c[0] - a[0], ty = c[1] - a[1]; if (tx * nx + ty * ny < 0) { nx = -nx; ny = -ny } }
          g.setLineDash([])
          g.beginPath(); g.moveTo(a[0], a[1]); g.lineTo(a[0] + nx * 4, a[1] + ny * 4); g.stroke()
          const lx = a[0] + (dx / L) * -10, ly = a[1] + (dy / L) * -10
          g.textAlign = 'center'; g.textBaseline = 'middle'
          g.fillText(String(Math.abs(th)), lx, ly)
        }
      }
      if (th === 0 && drawn) {
        // (The horizon's own label, small, at its right end.)
        this.d.copy(this.fh).addScaledVector(this.rh, wOut + 0.03)
        if (this.P(this.d, e)) { g.textAlign = 'left'; g.textBaseline = 'middle'; g.fillText('0', e[0], e[1]) }
      }
    }
    g.setLineDash([])
    g.restore()

    // ── bank arc: the pointer points at the sky, square to the horizon as it lies on the screen ──
    let bank = 0
    this.d.copy(this.fh).addScaledVector(this.rh, -0.2); const okL = this.P(this.d, a)
    this.d.copy(this.fh).addScaledVector(this.rh, 0.2); const okR = this.P(this.d, b)
    if (okL && okR) { bank = Math.atan2(b[1] - a[1], b[0] - a[0]); if (Math.abs(bank) > Math.PI / 2) bank -= Math.sign(bank) * Math.PI }
    g.beginPath(); g.arc(cx, cy, R, -Math.PI / 2 - 1.05, -Math.PI / 2 + 1.05); g.stroke()
    for (const deg of [0, 10, 20, 30, 45, 60, -10, -20, -30, -45, -60]) {
      const an = -Math.PI / 2 + deg * THREE.MathUtils.DEG2RAD, len = deg === 0 ? 8 : deg % 30 === 0 || deg === 45 || deg === -45 ? 6 : 3.5
      g.beginPath(); g.moveTo(cx + Math.cos(an) * R, cy + Math.sin(an) * R); g.lineTo(cx + Math.cos(an) * (R + len), cy + Math.sin(an) * (R + len)); g.stroke()
    }
    // The pointer: the craft's bank, a small triangle inside the arc.
    {
      const an = -Math.PI / 2 + THREE.MathUtils.clamp(bank, -1.6, 1.6)
      const px = cx + Math.cos(an) * (R - 3), py = cy + Math.sin(an) * (R - 3)
      const tx = Math.cos(an), ty = Math.sin(an), qx = -ty, qy = tx
      g.beginPath(); g.moveTo(px, py); g.lineTo(px - tx * 7 + qx * 4, py - ty * 7 + qy * 4); g.lineTo(px - tx * 7 - qx * 4, py - ty * 7 - qy * 4); g.closePath(); g.fill()
      g.textAlign = 'center'; g.textBaseline = 'bottom'
      g.fillText(`${Math.round(Math.abs(bank * THREE.MathUtils.RAD2DEG))}°`, px - tx * 16, py - ty * 16 + 3)
    }
    // ── heading ──
    if (i.heading) {
      const hd = ((Math.atan2(i.fwd.x, i.fwd.z) * THREE.MathUtils.RAD2DEG) % 360 + 360) % 360
      g.font = `700 10px ${this.ff}`
      g.textAlign = 'center'; g.textBaseline = 'bottom'
      g.fillText(`HDG ${String(Math.round(hd) % 360).padStart(3, '0')}°`, cx, cy - R - 11)
      g.font = `600 9px ${this.ff}`
    }

    // ── the nose (waterline) and the flight-path marker ──
    if (this.P(i.fwd, a)) {
      const [x, y] = a
      g.beginPath(); g.moveTo(x - 14, y); g.lineTo(x - 7, y); g.lineTo(x - 3.5, y + 4); g.lineTo(x, y); g.lineTo(x + 3.5, y + 4); g.lineTo(x + 7, y); g.lineTo(x + 14, y); g.stroke()
    }
    const sp = i.vel.length()
    if (i.fpm && sp > 20) {
      this.d.copy(i.vel).divideScalar(sp)
      if (this.P(this.d, a)) {
        const [x, y] = a
        g.beginPath(); g.arc(x, y, 4, 0, Math.PI * 2); g.stroke()
        g.beginPath(); g.moveTo(x - 4, y); g.lineTo(x - 10, y); g.moveTo(x + 4, y); g.lineTo(x + 10, y); g.moveTo(x, y - 4); g.lineTo(x, y - 8); g.stroke()
      }
    }

    // ── altitude tape (right of the centre): scrolls with the height, red under MIN_ALT ──
    {
      const agl = Math.max(0, i.agl), vy = i.vel.y
      const step = agl < 1500 ? 100 : agl < 15000 ? 1000 : 10000, pxPer = 18
      const x0 = cx + R * 1.12, top = cy - pxPer * 3.3, bot = cy + pxPer * 3.3
      const yOf = (alt: number) => cy - ((alt - agl) / step) * pxPer
      g.save()
      g.beginPath(); g.rect(x0 - 4, top, 50, bot - top); g.clip()
      // The minimum: a red band from the ground up to it.
      const yMin = yOf(MIN_ALT), yGround = yOf(0)
      if (yMin < bot) { g.fillStyle = 'rgba(255,90,74,0.35)'; g.fillRect(x0, Math.max(top, yMin), 4, Math.min(bot, yGround) - Math.max(top, yMin)) }
      g.strokeStyle = GREEN; g.fillStyle = GREEN
      g.beginPath(); g.moveTo(x0, top); g.lineTo(x0, bot); g.stroke()
      const first = Math.floor((agl - step * 4.5) / step) * step
      g.textAlign = 'left'; g.textBaseline = 'middle'
      for (let al = Math.max(0, first); al <= agl + step * 4.5; al += step) {
        const y = yOf(al)
        g.beginPath(); g.moveTo(x0, y); g.lineTo(x0 + 5, y); g.stroke()
        if ((al / step) % 2 === 0) g.fillText(al >= 10000 ? `${al / 1000}K` : String(al), x0 + 8, y)
      }
      // The minimum's own tick, red.
      if (yMin > top && yMin < bot) { g.strokeStyle = RED; g.beginPath(); g.moveTo(x0 - 4, yMin); g.lineTo(x0 + 9, yMin); g.stroke() }
      g.restore()
      // The readout: height and the climb, in a box at the tape's middle.
      const low = agl < MIN_ALT
      const col = low ? AMBER : GREEN
      g.strokeStyle = col; g.fillStyle = 'rgba(6,10,8,0.6)'
      const bx = x0 - 2, by = cy - 8
      g.fillRect(bx - 50, by, 46, 16); g.strokeRect(bx - 50, by, 46, 16)
      g.fillStyle = col; g.textAlign = 'right'; g.textBaseline = 'middle'
      g.font = `700 10px ${this.ff}`
      g.fillText(agl >= 10000 ? `${(agl / 1000).toFixed(1)}K` : String(Math.round(agl)), bx - 8, by + 8)
      g.font = `600 8px ${this.ff}`
      g.textAlign = 'right'; g.fillStyle = GREEN
      g.fillText(`${vy >= 0 ? '▲' : '▼'} ${Math.abs(Math.round(vy))} M/S`, bx - 6, by + 26)
      g.fillText('ALT M', bx - 6, by - 7)
      if (low) { g.fillStyle = AMBER; g.font = `700 9px ${this.ff}`; g.fillText('MIN ALT', bx - 6, by + 38) }
      // (No PULL UP of its own: the game's terrain warning already says PULL UP · SPACE at the top — two read as noise.)
    }
    g.shadowBlur = 0
  }
}
