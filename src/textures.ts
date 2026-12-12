// The generated textures (tools/generate-asset.mjs → tools/process-textures.mjs → public/tex).
import * as THREE from 'three'
import { TEX } from './shaders'

export interface Textures { sand: THREE.Texture; rock: THREE.Texture; clay: THREE.Texture; gravel: THREE.Texture }

/** aniso: the boot tier's filtering (16 on the big GPUs: the ground is seen at a grazing angle in every frame). */
export async function loadTextures(renderer: THREE.WebGLRenderer, maxAniso = 8): Promise<Textures> {
  const loader = new THREE.TextureLoader()
  // (Decoded off the main thread where the browser can: an <img> is decoded as it uploads, on the main thread — the two 2048²
  //  ground textures were 50–60 ms each of a world switch, stalling the world being flown. Flipped as three would.)
  const bmp = typeof createImageBitmap === 'function' ? new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' }) : null
  const aniso = Math.min(maxAniso, renderer.capabilities.getMaxAnisotropy())
  const load = async (name: string, mirrorV = false) => {
    let t: THREE.Texture
    try {
      if (!bmp) throw new Error('no ImageBitmap')
      t = new THREE.Texture(await bmp.loadAsync(`./tex/${name}.jpg`) as ImageBitmap)
      t.flipY = false
      t.needsUpdate = true
    } catch { t = await loader.loadAsync(`./tex/${name}.jpg`) }
    const wrapT = mirrorV ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping
    try { return srgbOnGpu(renderer, t, wrapT, aniso) } catch { /* below: as before */ }
    t.magFilter = THREE.LinearFilter
    t.needsUpdate = true
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = wrapT
    t.anisotropy = aniso
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    return t
  }
  const [sand, rock, clay, gravel] = await Promise.all([load('sand'), load('rock', true), load('clay'), load('gravel')])
  TEX.tRock.value = rock
  TEX.tSand.value = sand
  return { sand, rock, clay, gravel }
}

// sRGB texels by way of the GPU. An sRGB texture's upload is converted on the CPU by ANGLE on Metal: 35–50 ms for each 2048²
// ground texture, every world and course switch (the same pixels as plain RGBA8: 4 ms). So each is uploaded plain and copied
// into an sRGB target in one draw — decoded to linear here, encoded back by the target: the same bytes — and its mipmaps made
// there, filtered in linear light as before.
let copy: { scene: THREE.Scene; cam: THREE.Camera; mat: THREE.ShaderMaterial } | null = null
function srgbOnGpu(renderer: THREE.WebGLRenderer, src: THREE.Texture, wrapT: THREE.Wrapping, aniso: number): THREE.Texture {
  const img = src.image as { width: number; height: number }
  src.colorSpace = THREE.NoColorSpace
  src.generateMipmaps = false
  src.minFilter = THREE.NearestFilter; src.magFilter = THREE.NearestFilter
  if (!copy) {
    const mat = new THREE.ShaderMaterial({
      // (three's own GLSL 3 prelude, gl_FragColor and all: with glslVersion GLSL3 the shader declares its output itself.)
      uniforms: { t: { value: null } },
      vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: `precision highp float;
uniform sampler2D t;
void main() {
  vec4 c = texelFetch(t, ivec2(gl_FragCoord.xy), 0);
  gl_FragColor = vec4(mix(c.rgb / 12.92, pow((c.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, c.rgb)), c.a);
}`,
      depthTest: false, depthWrite: false,
    })
    const scene = new THREE.Scene()
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
    quad.frustumCulled = false
    scene.add(quad)
    copy = { scene, cam: new THREE.Camera(), mat }
  }
  const rt = new THREE.WebGLRenderTarget(img.width, img.height, {
    colorSpace: THREE.SRGBColorSpace, depthBuffer: false, stencilBuffer: false, generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT, anisotropy: aniso,
  })
  copy.mat.uniforms.t.value = src
  const prev = renderer.getRenderTarget(), auto = renderer.autoClear
  renderer.autoClear = false
  renderer.setRenderTarget(rt)
  renderer.render(copy.scene, copy.cam)
  renderer.setRenderTarget(prev)
  renderer.autoClear = auto
  copy.mat.uniforms.t.value = null
  // (Its shader failed: the plain texture as it was — kept, not disposed.)
  const prog = (renderer.properties.get(copy.mat) as { currentProgram?: { diagnostics?: { runnable: boolean } } }).currentProgram
  if (!prog || (prog.diagnostics && !prog.diagnostics.runnable)) { rt.dispose(); throw new Error('sRGB copy failed') }
  src.dispose()
  if (src.image && typeof (src.image as ImageBitmap).close === 'function') (src.image as ImageBitmap).close()
  return rt.texture
}
