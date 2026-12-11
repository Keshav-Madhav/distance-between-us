// YAKOU's wet streets mirror the city: its towers and signs drawn a second time from a camera mirrored under the
// street (y = 0), small, into a texture the street's shader reads where it is wet (src/world.ts cityGround) — the
// Reflector's way (three/addons/objects/Reflector.js), for the city's own meshes only (layer CITY_LAYER). Off on LOW
// and MEDIUM: there the street shows the sky's glow alone. (BLACK ICE's lake mirrors the same way, about its level:
// the craft, the rivals, the gates, the bergs — src/world.ts BI_GROUND.)
import * as THREE from 'three'

/** The layer the city's meshes are on (as well as the default): the mirror camera draws only it. */
export const CITY_LAYER = 6
/** The street's shader reads these (src/world.ts). */
export const CITY_REFL_U = {
  tCityRefl: { value: null as THREE.Texture | null },
  uCityReflM: { value: new THREE.Matrix4() },
  uCityReflOn: { value: 0 },
}

const N = new THREE.Vector3(0, 1, 0)
const view = new THREE.Vector3(), target = new THREE.Vector3(), look = new THREE.Vector3(), camPos = new THREE.Vector3()
const rot = new THREE.Matrix4()
const CLEAR_C = new THREE.Color()
const HID: THREE.Object3D[] = []

export class CityMirror {
  readonly cam = new THREE.PerspectiveCamera()
  private rt: THREE.WebGLRenderTarget | null = null
  on = false

  /** planeY: the mirror's height (the street's 0; BLACK ICE's lake level; FLASH FLOOD's water under the camera, each frame). */
  /** samples: multisampled (BLACK ICE: the gates' posts mirrored were notched columns, the brightest thing in the ice). */
  constructor(public planeY = 0, private readonly samples = 0) { this.cam.layers.set(CITY_LAYER); this.cam.layers.enable(0) }

  setOn(on: boolean): void {
    this.on = on
    CITY_REFL_U.uCityReflOn.value = on ? 1 : 0
    if (!on && this.rt) { this.rt.dispose(); this.rt = null; CITY_REFL_U.tCityRefl.value = null }
  }

  /** world: its group's own things (the ground, the sky, the clouds) are hidden while the mirror draws — keep (the city, its trains)
   *  stays; everything else in the scene (your craft, the rivals, the gates, the trails) is mirrored too. */
  /** only: if given, the scene's other top-level things are hidden too (FLASH FLOOD: the speed cues round the camera,
   *  mirrored, were radial grey lines across the water). */
  render(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, world?: THREE.Object3D, keep: THREE.Object3D[] = [], active = true, only?: THREE.Object3D[]): void {
    if (!this.on) return
    camPos.setFromMatrixPosition(camera.matrixWorld)
    // (Under the street — a crater's floor: nothing to mirror. Away from it — BLACK ICE off its lake: none drawn.)
    if (camPos.y <= this.planeY + 0.5 || !active) { CITY_REFL_U.uCityReflOn.value = 0; return }
    CITY_REFL_U.uCityReflOn.value = 1
    const buf = renderer.getDrawingBufferSize(new THREE.Vector2())
    // (Half the screen's pixels across, at most 1280: blurred by the street's roughness anyway.)
    const w = Math.max(64, Math.min(1280, Math.round(buf.x * 0.5))), h = Math.max(36, Math.round((w * buf.y) / Math.max(1, buf.x)))
    if (!this.rt || this.rt.width !== w || this.rt.height !== h) {
      this.rt?.dispose()
      // (Mipmapped: the street's roughness reads it blurred by a level — five taps alone showed stacked copies.)
      this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: this.samples })
      CITY_REFL_U.tCityRefl.value = this.rt.texture
    }
    // The camera mirrored in the plane y = planeY.
    const Y2 = 2 * this.planeY
    view.set(camPos.x, Y2 - camPos.y, camPos.z)
    rot.extractRotation(camera.matrixWorld)
    look.set(0, 0, -1).applyMatrix4(rot).add(camPos)
    target.set(look.x, Y2 - look.y, look.z)
    const c = this.cam
    c.position.copy(view)
    c.up.set(0, 1, 0).applyMatrix4(rot).reflect(N)
    c.lookAt(target)
    c.far = camera.far
    c.updateMatrixWorld()
    c.projectionMatrix.copy(camera.projectionMatrix)
    // World → the mirror texture's coordinates.
    CITY_REFL_U.uCityReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(c.projectionMatrix).multiply(c.matrixWorldInverse)
    // (No oblique near plane, as the Reflector has: nothing on the city's layer stands under the street, and the
    //  renderer's reversed depth would need its own form of it.)
    const prevRT = renderer.getRenderTarget(), prevClear = renderer.getClearAlpha(), prevAuto = renderer.autoClear
    const prevBg = scene.background
    scene.background = null
    renderer.setRenderTarget(this.rt)
    // (Black as well as clear: additive light — BLACK ICE's gates and flames — adds to it and leaves alpha 0, and the ice
    //  composites the mirror as light over the sky, world.ts biMirror.)
    renderer.getClearColor(CLEAR_C)
    renderer.setClearColor(0x000000, 0)
    renderer.autoClear = true
    renderer.clear()
    const hid: THREE.Object3D[] = HID
    hid.length = 0
    if (world) for (const o of world.children) if (!keep.includes(o) && o.visible) { o.visible = false; hid.push(o) }
    if (only) for (const o of scene.children) if (o !== world && !only.includes(o) && !(o as THREE.Light).isLight && o.visible) { o.visible = false; hid.push(o) }
    renderer.render(scene, c)
    for (const o of hid) o.visible = true
    renderer.setRenderTarget(prevRT)
    renderer.setClearColor(CLEAR_C, prevClear)
    renderer.autoClear = prevAuto
    scene.background = prevBg
  }
}
