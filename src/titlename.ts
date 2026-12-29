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
