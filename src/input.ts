// Keyboard + gamepad, read at the top of every sim step (no extra latency).
import type { Controls } from './player'

const THREE_clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

export class Input {
  readonly down = new Set<string>()
  private readonly queue: [number, string, boolean][] = []
  /** Apply every queued key event up to real time tMs (performance.now() clock). */
  advance(tMs: number): void {
    let k = 0
    while (k < this.queue.length && this.queue[k][0] <= tMs) {
      const [, code, dn] = this.queue[k++]
      if (dn) this.down.add(code); else this.down.delete(code)
    }
    if (k) this.queue.splice(0, k)
  }
  /** Everything queued, now (menus, pauses: no sim steps to carry it). */
  flush(): void { this.advance(Infinity) }
  /** Keys held over a world handover (the new instance never saw them pressed). */
  hold(codes: string[]): void { for (const c of codes) this.down.add(c) }
  private readonly pressed = new Set<string>()
  readonly c: Controls = { steer: 0, boost: false, burner: false, brake: false, strafe: 0 }
  fire = false
  private steerS = 0
  usingPad = false
  /** Y / △ on a pad: the repair after a crash, the next craft in HUNT — R's job (latched until taken). */
  private padY = false
  private padYWas = false
  /** The d-pad (LAN party quick chat): the direction last pressed (0 up, 1 right, 2 down, 3 left), taken once. */
  private dpad = -1
  private dpadWas = [false, false, false, false]
  takeDpad(): number { const d = this.dpad; this.dpad = -1; return d }
  /** The pad's A, pressed (taken once): watching a party race, the next friend. */
  private padA = false
  private padAWas = false
  takePadA(): boolean { const a = this.padA; this.padA = false; return a }
  takeRepair(): boolean { const y = this.padY; this.padY = false; return y }
  /** Back / View on a pad: the controls card (H's job). */
  private padBack = false
  private padBackWas = false
  takeHelp(): boolean { const b = this.padBack; this.padBack = false; return b }
  /** The cursor (HUNT steers toward it): position in px, and when it last moved (s). */
  mouseX = 0
  mouseY = 0
  mouseAt = -99

  constructor() {
    // In play, the game owns Space, Enter and the arrows — on press, on every auto-repeat and on release.
    // (A menu button clicked to start kept the focus, and a browser clicks a focused button when Space is
    //  RELEASED: letting go of Space restarted the run at the spawn — "the reset", in HUNT and FREE ROAM.)
    const owned = (e: KeyboardEvent) => ['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code) || (e.code === 'Enter' && document.body.classList.contains('playing') && !document.querySelector('#pause:not(.hide), #over:not(.hide)'))
    // Keys are queued with their timestamps and applied at the first sim step that reaches them (advance):
    // the same press at the same race time lands on the same step at any frame rate — runs reproduce.
    addEventListener('keydown', (e) => {
      if (owned(e)) e.preventDefault()
      if (e.repeat) return
      this.queue.push([e.timeStamp, e.code, true])
      this.pressed.add(e.code)
    })
    addEventListener('keyup', (e) => { if (owned(e)) e.preventDefault(); this.queue.push([e.timeStamp, e.code, false]) })
    addEventListener('blur', () => { this.queue.length = 0; this.down.clear() })
    addEventListener('mousedown', (e) => { if (e.button === 0) this.down.add('Mouse0'); if (e.button === 2) this.down.add('Mouse2') })
    addEventListener('mouseup', (e) => { if (e.button === 0) this.down.delete('Mouse0'); if (e.button === 2) this.down.delete('Mouse2') })
    addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement)?.id === 'game' || document.body.classList.contains('flying')) e.preventDefault() })
    addEventListener('mousemove', (e) => { this.mouseX = e.clientX; this.mouseY = e.clientY; this.mouseAt = performance.now() / 1000 })
  }

  /** Was this key pressed since the last call to consume()? */
  hit(code: string): boolean { return this.pressed.has(code) }
  consume(): void { this.pressed.clear() }
  isDown(code: string): boolean { return this.down.has(code) }

  read(dt: number, _now: number): void {
    const k = (a: string) => this.down.has(a)
    let steer = (k('KeyD') || k('ArrowRight') ? 1 : 0) - (k('KeyA') || k('ArrowLeft') ? 1 : 0)
    let strafe = (k('KeyE') ? 1 : 0) - (k('KeyQ') ? 1 : 0)
    let boost = k('KeyW') || k('ArrowUp')
    let burner = k('ShiftLeft') || k('ShiftRight')
    let brake = k('KeyS') || k('ArrowDown')
    let fire = k('Space') || k('Mouse0') || k('KeyJ')
    // Keyboard steering ramps in over ~0.4 s (a tap is part-lock, a hold is full lock) and lets go
    // fast — so steering can be modulated against the grip gauge.
    const rate = steer === 0 || Math.sign(steer) !== Math.sign(this.steerS) ? 9 : 3.6
    this.steerS += THREE_clamp(steer - this.steerS, -rate * dt, rate * dt)
    steer = this.steerS

    const pads = navigator.getGamepads ? navigator.getGamepads() : []
    for (const p of pads) {
      if (!p) continue
      const ax = p.axes[0] ?? 0
      const dz = (v: number) => (Math.abs(v) < 0.12 ? 0 : (v - Math.sign(v) * 0.12) / 0.88)
      const sx = dz(ax)
      if (sx !== 0) { steer = Math.sign(sx) * sx * sx; this.usingPad = true }
      const rt = p.buttons[7]?.value ?? 0
      const lt = p.buttons[6]?.value ?? 0
      if (rt > 0.3) boost = true
      if (p.buttons[2]?.pressed) burner = true // X: afterburner
      if (lt > 0.3) brake = true
      if (p.buttons[0]?.pressed || p.buttons[5]?.pressed) fire = true
      const y = !!p.buttons[3]?.pressed
      if (y && !this.padYWas) this.padY = true
      this.padYWas = y
      // (Standard mapping: 12 up, 15 right, 13 down, 14 left.)
      ;[12, 15, 13, 14].forEach((b, i) => { const on = !!p.buttons[b]?.pressed; if (on && !this.dpadWas[i]) this.dpad = i; this.dpadWas[i] = on })
      { const a = !!p.buttons[0]?.pressed; if (a && !this.padAWas) this.padA = true; this.padAWas = a }
      const bk = !!p.buttons[8]?.pressed
      if (bk && !this.padBackWas) this.padBack = true
      this.padBackWas = bk
      const rx = dz(p.axes[2] ?? 0)
      if (rx !== 0) strafe = rx
    }
    this.c.steer = steer
    this.c.strafe = strafe
    this.c.boost = boost
    this.c.burner = burner
    this.c.brake = brake
    this.fire = fire
  }

  rumble(strong: number, weak: number, ms: number): void {
    const pads = navigator.getGamepads ? navigator.getGamepads() : []
    for (const p of pads) {
      const h = (p as unknown as { vibrationActuator?: { playEffect(t: string, o: object): Promise<unknown> } } | null)?.vibrationActuator
      if (h) void h.playEffect('dual-rumble', { duration: ms, strongMagnitude: Math.min(1, strong), weakMagnitude: Math.min(1, weak) }).catch(() => {})
    }
  }
}
