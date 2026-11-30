// A placement pass: per-instance work a vertex shader would otherwise redo in every vertex — where a thing
// stands, the terrain under it, whether it is kept — done once a frame for each instance into a small float
// texture (one texel each), which the instances' vertices then read with one fetch. (A canopy crown's 456
// vertices each placed their crown again: on a weak GPU MONSOON's canopy was 0.9 M terrain lookups a frame.)
// Needs float render targets (WebGL2 + EXT_color_buffer_float); `supported` says whether this GPU has them.
import * as THREE from 'three'

let floatTargets = false
/** main.ts, once the renderer is up: whether float targets can be drawn to here. */
export function setFloatTargets(v: boolean): void { floatTargets = v }
export function placeSupported(): boolean { return floatTargets }

export class PlacePass {
  readonly rt: THREE.WebGLRenderTarget
  readonly mat: THREE.ShaderMaterial
  private readonly scene = new THREE.Scene()
  private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  /** `w × h` texels (RGBA, float); `frag` writes gl_FragColor for the texel at gl_FragCoord. */
  constructor(w: number, h: number, frag: string, uniforms: Record<string, THREE.IUniform>) {
    this.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false })
    this.mat = new THREE.ShaderMaterial({ uniforms, vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: frag })
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat)
    m.frustumCulled = false
    this.scene.add(m)
  }
  get texture(): THREE.Texture { return this.rt.texture }
  render(renderer: THREE.WebGLRenderer): void {
    const prev = renderer.getRenderTarget(), auto = renderer.autoClear
    renderer.autoClear = false
    renderer.setRenderTarget(this.rt)
    renderer.render(this.scene, this.cam)
    renderer.setRenderTarget(prev)
    renderer.autoClear = auto
  }
}
