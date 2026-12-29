import * as THREE from 'three'

/**
 * The world's name on the title screen, huge, in depth: in front of the land and behind the craft. A camera-locked plane
 * drawn in the opaque pass after the world (renderOrder, no depth test, alpha blended through CustomBlending so it stays
 * in the opaque list) and before the craft, whose opaque meshes are lifted to a later renderOrder while the name shows;
 * the exhaust is transparent and draws after both, so it streams across the letters.
 */
export const NAME_ORDER = 50, CRAFT_ORDER = 60

export class TitleName {
  readonly mesh: THREE.Mesh
  private readonly canvas = document.createElement('canvas')
  private readonly tex: THREE.CanvasTexture
  private text = ''
  private aspect = 4
  /** Where the name sits on screen: centre in NDC (−1…1) and its width as a share of the frame. */
  x = 0
  y = 0
  width = 0.9
  /** The plane's distance from the camera (any value inside the frustum; the draw order does the layering). */
  dist = 30

  constructor() {
    this.canvas.width = 2048
    this.canvas.height = 512
    this.tex = new THREE.CanvasTexture(this.canvas)
    this.tex.colorSpace = THREE.SRGBColorSpace
    this.tex.anisotropy = 4
    const mat = new THREE.MeshBasicMaterial({
      map: this.tex, transparent: false, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, premultipliedAlpha: true,
    })
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
    this.mesh.renderOrder = NAME_ORDER
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** Redraws the texture when the name changes (two-word names may stack: `lines` 1 or 2). */
  set(text: string, colour = '#fff5ea', lines: 1 | 2 = 1): void {
    const key = `${text}|${colour}|${lines}`
    if (key === this.text) return
    this.text = key
    const words = text.toUpperCase().split(/\s+/)
    const rows = lines === 2 && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [words.join(' ')]
    const g = this.canvas.getContext('2d')!
    const px = 400
    g.font = `700 ${px}px "Chakra Petch", system-ui, sans-serif`
    const w = Math.max(...rows.map((r) => g.measureText(r).width)) * 1.04
    const lh = px * 0.86
    this.canvas.width = Math.min(4096, Math.ceil(w + px * 0.2))
    this.canvas.height = Math.ceil(lh * rows.length + px * 0.3)
    g.font = `700 ${px}px "Chakra Petch", system-ui, sans-serif`
    g.textBaseline = 'alphabetic'
    g.fillStyle = colour
    rows.forEach((r, i) => g.fillText(r, px * 0.1, px * 0.15 + lh * (i + 1) - px * 0.12))
    this.aspect = this.canvas.width / this.canvas.height
    this.tex.dispose()
    this.tex.needsUpdate = true
  }

  /** The title menu's name (body.ui-k): one line, tracked out 0.04 em, a soft dark lift under it (the mockup's drop shadow,
   *  baked into the texture: it darkens the ground behind the letters through the same premultiplied blend). Measured for
   *  placeCap: the cap height, the baseline and the ink's left / right edges, in canvas pixels. */
  private cap = { px: 1, base: 0, l: 0, r: 0 }
  setCap(text: string, colour = '#f4efe8'): void {
    const key = `cap|${text}|${colour}`
    if (key === this.text) return
    this.text = key
    const row = text.toUpperCase()
    const g = this.canvas.getContext('2d')!
    const px = 320, font = `700 ${px}px "Chakra Petch", system-ui, sans-serif`
    g.font = font
    const track = px * 0.04
    const capPx = g.measureText('H').actualBoundingBoxAscent || px * 0.7
    // (Tracking: the canvas's own letterSpacing where there is one, else letter by letter — kerning lost, tracking kept.)
    const native = typeof (g as unknown as { letterSpacing?: string }).letterSpacing === 'string'
    const widths = [...row].map((ch) => g.measureText(ch).width)
    const adv = native ? (() => { (g as unknown as { letterSpacing: string }).letterSpacing = `${track}px`; const w = g.measureText(row).width; (g as unknown as { letterSpacing: string }).letterSpacing = '0px'; return w - track })() : widths.reduce((a, b) => a + b, 0) + track * (row.length - 1)
    const pad = Math.ceil(px * 0.36)
    this.canvas.width = Math.min(4096, Math.ceil(adv + pad * 2))
    this.canvas.height = Math.ceil(capPx + pad * 2)
    const base = pad + capPx
    g.font = font
    g.textBaseline = 'alphabetic'
    g.fillStyle = colour
    // (The lift: dy 10, blur 14 at a 120 px cap, #0a0712 at 34% — the mockup's, scaled to this texture's cap.)
    const k = capPx / 120
    g.shadowColor = 'rgba(10,7,18,0.34)'; g.shadowBlur = 28 * k; g.shadowOffsetY = 10 * k; g.shadowOffsetX = 0
    if (native) { (g as unknown as { letterSpacing: string }).letterSpacing = `${track}px`; g.fillText(row, pad, base); (g as unknown as { letterSpacing: string }).letterSpacing = '0px' }
    else { let x = pad; [...row].forEach((ch, i) => { g.fillText(ch, x, base); x += widths[i] + track }) }
    g.shadowColor = 'transparent'
    // (The ink's edges: the first and last glyphs' own bearings, so the name centres on what is drawn.)
    const m0 = g.measureText(row[0] ?? 'H'), m1 = g.measureText(row[row.length - 1] ?? 'H')
    const l = pad - (m0.actualBoundingBoxLeft ?? 0)
    const r = pad + adv - (widths[widths.length - 1] ?? 0) + (m1.actualBoundingBoxRight ?? widths[widths.length - 1] ?? 0)
    this.cap = { px: capPx, base, l, r }
    this.aspect = this.canvas.width / this.canvas.height
    this.tex.dispose()
    this.tex.needsUpdate = true
  }

  /** Locks the plane to the camera so the name's cap height is `cap` of the frame's height (its ink no wider than `maxW` of
   *  its width), the ink centred `cx` frame heights right of the frame's centre, the baseline `base` frame heights down from
   *  its top. (In frame heights: the craft's size and place on screen scale with the height at any aspect — the title's
   *  field of view is vertical.) Returns the ink's box in CSS pixels (left, top, width, height) for the menu's hit area. */
  private box: [number, number, number, number] = [0, 0, 0, 0]
  placeCap(camera: THREE.PerspectiveCamera, cx: number, base: number, cap: number, maxW: number, vw: number, vh: number): [number, number, number, number] {
    const h = 2 * this.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
    const fw = h * camera.aspect
    const C = this.cap
    let s = (cap * h) / C.px
    const inkW = (C.r - C.l) * s
    if (inkW > maxW * fw) s *= (maxW * fw) / inkW
    this.mesh.scale.set(this.canvas.width * s, this.canvas.height * s, 1)
    this.mesh.position.copy(camera.position)
    this.mesh.quaternion.copy(camera.quaternion)
    this.mesh.translateX(cx * h - ((C.l + C.r) / 2 - this.canvas.width / 2) * s)
    this.mesh.translateY((0.5 - base) * h + (C.base - this.canvas.height / 2) * s)
    this.mesh.translateZ(-this.dist)
    this.mesh.updateMatrixWorld()
    const k = vh / h, w = (C.r - C.l) * s * k, ch = C.px * s * k, b = this.box
    b[0] = vw / 2 + cx * vh - w / 2; b[1] = base * vh - ch; b[2] = w; b[3] = ch
    return b
  }

  /** Keeps the plane locked to the camera at the chosen screen place. */
  place(camera: THREE.PerspectiveCamera): void {
    const h = 2 * this.dist * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)
    const fw = h * camera.aspect
    const w = fw * this.width
    this.mesh.scale.set(w, w / this.aspect, 1)
    this.mesh.position.copy(camera.position)
    this.mesh.quaternion.copy(camera.quaternion)
    this.mesh.translateX(this.x * fw / 2)
    this.mesh.translateY(this.y * h / 2)
    this.mesh.translateZ(-this.dist)
    this.mesh.updateMatrixWorld()
  }
}

/** Lifts the craft's opaque meshes past the name (or puts their order back). */
export function liftCraft(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    const mat = Array.isArray(m.material) ? m.material[0] : m.material
    if (mat?.transparent) return
    if (on) { if (m.userData.order0 === undefined) m.userData.order0 = m.renderOrder; m.renderOrder = CRAFT_ORDER }
    else if (m.userData.order0 !== undefined) m.renderOrder = m.userData.order0
  })
}
