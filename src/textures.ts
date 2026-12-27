// The generated textures (tools/generate-asset.mjs → tools/process-textures.mjs → public/tex).
import * as THREE from 'three'
import { TEX } from './shaders'

export interface Textures { sand: THREE.Texture; rock: THREE.Texture; clay: THREE.Texture; gravel: THREE.Texture }

/** aniso: the boot tier's filtering (16 on the big GPUs: the ground is seen at a grazing angle in every frame).
 *  half: LOW's half-size set (a quarter of the pixels). AVIF first (a third smaller than the JPEGs at the same SSIM:
 *  2.36 → ~1.6 MB the first visit), the JPEG where the browser can't decode it. */
export async function loadTextures(renderer: THREE.WebGLRenderer, maxAniso = 8, half = false): Promise<Textures> {
  const loader = new THREE.TextureLoader()
  // (Decoded off the main thread where the browser can: an <img> is decoded as it uploads, on the main thread — the two 2048²
  //  ground textures were 50–60 ms each of a world switch, stalling the world being flown. Flipped as three would.)
  const bmp = typeof createImageBitmap === 'function' ? new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none' }) : null
  const aniso = Math.min(maxAniso, renderer.capabilities.getMaxAnisotropy())
  const load = async (name: string, mirrorV = false) => {
    let t: THREE.Texture
    const base = `./tex/${name}${half ? '-half' : ''}`
    try {
      if (!bmp) throw new Error('no ImageBitmap')
      let img: ImageBitmap
      try { img = await bmp.loadAsync(`${base}.avif`) as ImageBitmap } catch { img = await bmp.loadAsync(`${base}.jpg`) as ImageBitmap }
      t = new THREE.Texture(img)
      t.flipY = false
      t.needsUpdate = true
    } catch { t = await loader.loadAsync(`${base}.jpg`) }
    t.colorSpace = THREE.SRGBColorSpace
    t.wrapS = THREE.RepeatWrapping
    t.wrapT = mirrorV ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping
    t.anisotropy = aniso
    t.generateMipmaps = true
    t.minFilter = THREE.LinearMipmapLinearFilter
    return t
  }
  const [sand, rock, clay, gravel] = await Promise.all([load('sand'), load('rock', true), load('clay'), load('gravel')])
  TEX.tRock.value = rock
  // The rock's normal map (its strata's ledges and cracks: tools/make-normals.mjs) — linear, mirrored up and down as the
  // rock is; not on LOW (half), where the walls keep their flat shading.
  if (!half) {
    // (The sand's ripples the same way: repeat both ways, as the sand.)
    try {
      const img = bmp ? await bmp.loadAsync('./tex/sand-n.webp') : null
      const n = img ? new THREE.Texture(img as ImageBitmap) : await loader.loadAsync('./tex/sand-n.webp')
      if (img) { n.flipY = false; n.needsUpdate = true }
      n.colorSpace = THREE.NoColorSpace
      n.wrapS = n.wrapT = THREE.RepeatWrapping
      n.anisotropy = aniso; n.generateMipmaps = true; n.minFilter = THREE.LinearMipmapLinearFilter
      TEX.tSandN.value = n
    } catch { /* flat */ }
    try {
      const img = bmp ? await bmp.loadAsync('./tex/rock-n.webp') : null
      const n = img ? new THREE.Texture(img as ImageBitmap) : await loader.loadAsync('./tex/rock-n.webp')
      if (img) { n.flipY = false; n.needsUpdate = true }
      n.colorSpace = THREE.NoColorSpace
      n.wrapS = THREE.RepeatWrapping; n.wrapT = THREE.MirroredRepeatWrapping
      n.anisotropy = aniso; n.generateMipmaps = true; n.minFilter = THREE.LinearMipmapLinearFilter
      TEX.tRockN.value = n
      TEX.uRockNOn.value = 1
    } catch { /* flat: the walls as before */ }
  }
  TEX.tSand.value = sand
  return { sand, rock, clay, gravel }
}
