// Environment props built with Sculta (art/env/sculta/<set>.mjs → <set>.sculta → `sh art/env/sculta/build.sh <set>` →
// public/env/<set>.glb). One GLB per world's set: each prop is a group of nodes named `<prop>__<piece>`, every piece
// carrying its material (wood, leaf, bark, rock…: the game's keys, as the ships' are). Loaded once at boot (main.ts
// awaits it before the world is built), then turned into the BufferGeometry each consumer wants — the scatter's
// position + normal + colour, the landforms' position + normal + aCrev mask.
//
// `ENV_ON.on` is the switch for A/B tests (?env=0 boots the old procedural shapes; consumers that can swap on the same
// page read it again through their own setters).
import * as THREE from 'three'

interface Gltf {
  nodes: { mesh?: number; name?: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }[]
  scenes: { nodes: number[] }[]; scene?: number
  meshes: { primitives: { attributes: Record<string, number>; indices?: number; material?: number }[] }[]
  materials?: { name?: string; pbrMetallicRoughness?: { baseColorFactor?: number[] } }[]
  accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[]
  bufferViews: { byteOffset?: number; byteLength: number }[]
}
const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }

/** One prop: its triangles (non-indexed, in the game's frame: y up, base at 0), the material of each triangle, and each
 *  material's authored colour (sRGB values, as the game's own vertex colours are written). */
export interface EnvProp { pos: Float32Array; mat: Uint8Array; mats: string[]; colors: [number, number, number][] }

const PROPS = new Map<string, EnvProp>()
/** Whether the Sculta props are drawn (tests flip it; ?env=0 starts with the old shapes). */
export const ENV_ON = { on: typeof location === 'undefined' || new URLSearchParams(location.search).get('env') !== '0' }

const toSrgb = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055)

export function parseEnvGlb(buf: ArrayBuffer): Map<string, EnvProp> {
  const dv = new DataView(buf)
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a glb')
  let off = 12, json: Gltf | null = null, bin: ArrayBuffer | null = null
  while (off < buf.byteLength) {
    const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true)
    if (type === 0x4e4f534a) json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, off + 8, len)))
    else if (type === 0x004e4942) bin = buf.slice(off + 8, off + 8 + len)
    off += 8 + len
  }
  if (!json || !bin) throw new Error('glb without json/bin')
  const g = json
  const read = (i: number): ArrayLike<number> => {
    const a = g.accessors[i], v = g.bufferViews[a.bufferView], n = a.count * SIZE[a.type]
    const start = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
    if (a.componentType === 5126) return new Float32Array(bin!, start, n)
    if (a.componentType === 5125) return new Uint32Array(bin!, start, n)
    if (a.componentType === 5123) return new Uint16Array(bin!, start, n)
    return new Uint8Array(bin!, start, n)
  }
  const acc = new Map<string, { p: number[]; m: number[]; mats: string[]; colors: [number, number, number][] }>()
  const v = new THREE.Vector3()
  const walk = (ni: number, parent: THREE.Matrix4) => {
    const node = g.nodes[ni], local = new THREE.Matrix4()
    if (node.matrix) local.fromArray(node.matrix)
    else local.compose(new THREE.Vector3(...(node.translation ?? [0, 0, 0])), new THREE.Quaternion(...(node.rotation ?? [0, 0, 0, 1])), new THREE.Vector3(...(node.scale ?? [1, 1, 1])))
    const world = parent.clone().multiply(local)
    if (node.mesh !== undefined && node.name) {
      const prop = node.name.split('__')[0]
      const e = acc.get(prop) ?? { p: [], m: [], mats: [], colors: [] }; acc.set(prop, e)
      for (const pr of g.meshes[node.mesh].primitives) {
        const M = pr.material !== undefined ? g.materials?.[pr.material] : undefined
        const key = (M?.name ?? 'leaf').replace(/\.\d+$/, '')
        let mi = e.mats.indexOf(key)
        if (mi < 0) { mi = e.mats.length; e.mats.push(key); const c = M?.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1]; e.colors.push([toSrgb(c[0]), toSrgb(c[1]), toSrgb(c[2])]) }
        const P = read(pr.attributes.POSITION), I = pr.indices !== undefined ? read(pr.indices) : null
        const cnt = I ? I.length : P.length / 3
        for (let k = 0; k < cnt; k++) {
          const i = I ? I[k] : k
          v.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).applyMatrix4(world); e.p.push(v.x, v.y, v.z)
          if (k % 3 === 0) e.m.push(mi)
        }
      }
    }
    for (const c of node.children ?? []) walk(c, world)
  }
  for (const ni of g.scenes[g.scene ?? 0].nodes) walk(ni, new THREE.Matrix4())
  const out = new Map<string, EnvProp>()
  for (const [k, e] of acc) out.set(k, { pos: new Float32Array(e.p), mat: Uint8Array.from(e.m), mats: e.mats, colors: e.colors })
  return out
}

/** Fetch and parse the world's prop sets (their names: public/env/<set>.glb). A set that fails to load leaves its props
 *  missing — every consumer then draws its old procedural shape. */
export async function loadEnvSets(sets: string[]): Promise<void> {
  await Promise.all(sets.map(async (s) => {
    try {
      const r = await fetch(import.meta.env.BASE_URL + `env/${s}.glb`)
      if (!r.ok) return
      for (const [k, p] of parseEnvGlb(await r.arrayBuffer())) PROPS.set(k, p)
    } catch { /* (old shapes) */ }
  }))
}
export function envProp(name: string): EnvProp | null { return PROPS.get(name) ?? null }

/**
 * A prop as the scatter draws it: position, flat normals and a colour per triangle — its material's colour, darker
 * toward the root and the underside (the light a bush's own mass keeps off its lower leaves), each facet a little
 * lighter or darker. `tint`: × per material key. `ao`: how dark the bottom is (0 none).
 */
/** `bands`: colour by height instead of material — [top of the band as a fraction of the prop's height, colour], bottom up
 *  (RED MESA's sculpted hoodoo: its sandstone's layers, wandering a little round it). */
export function scatterGeometry(name: string, o: { tint?: Record<string, [number, number, number]>; col?: Record<string, [number, number, number]>; scale?: [number, number, number]; ao?: number; jitter?: number; warm?: boolean; bands?: [number, [number, number, number]][] } = {}): THREE.BufferGeometry | null {
  const p = envProp(name)
  if (!p) return null
  const n = p.pos.length / 3, col = new Float32Array(n * 3)
  let y0 = Infinity, y1 = -Infinity
  for (let i = 0; i < n; i++) { y0 = Math.min(y0, p.pos[i * 3 + 1]); y1 = Math.max(y1, p.pos[i * 3 + 1]) }
  const H = Math.max(1e-3, y1 - Math.max(0, y0)), ao = o.ao ?? 0.4, jit = o.jitter ?? 0.14
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3()
  for (let t = 0; t < n / 3; t++) {
    a.fromArray(p.pos, t * 9); b.fromArray(p.pos, t * 9 + 3); c.fromArray(p.pos, t * 9 + 6)
    const cy = (a.y + b.y + c.y) / 3
    const ny = b.clone().sub(a).cross(c.clone().sub(a)).normalize().y
    const key = p.mats[p.mat[t]], tn = o.tint?.[key] ?? [1, 1, 1]
    let base = o.col?.[key] ?? p.colors[p.mat[t]]
    if (o.bands) {
      const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3, hq = cy / H + 0.035 * Math.sin(cx * 2.3 + cz * 1.7)
      base = (o.bands.find((q) => hq < q[0]) ?? o.bands[o.bands.length - 1])[1]
    }
    // (Height in the prop and how much the facet faces up: both darken the inner, lower leaves.)
    const k = (1 - ao + ao * THREE.MathUtils.smoothstep(cy, 0, H)) * (0.88 + 0.12 * ny), j0 = 1 - jit + 2 * jit * (((t * 7919) % 13) / 13)
    // (The dark end warm — brown, not grey: ART_STYLE, and the critics' "near-black green in shadow".)
    const r0 = base[0] * tn[0], g0 = base[1] * tn[1], b0 = base[2] * tn[2]
    // (`warm: false` — green leaves: a plain darker shade; the warm shift yellowed them.)
    const w = o.warm === false ? 0 : 1
    const dr = (r0 * 0.62 + g0 * 0.3) * (1 - k) * w, dg = g0 * 0.62 * (1 - k) * w, db = b0 * 0.4 * (1 - k) * w
    for (let j = 0; j < 3; j++) { const q = (t * 3 + j) * 3; col[q] = (r0 * k + dr) * j0; col[q + 1] = (g0 * k + dg) * j0; col[q + 2] = (b0 * k + db) * j0 }
  }
  const g = new THREE.BufferGeometry()
  const pos = p.pos.slice()
  // (`scale`: the kind's own size, × the unit model — the old shape's radius and height.)
  if (o.scale) for (let i = 0; i < pos.length; i++) pos[i] *= o.scale[i % 3]
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.computeVertexNormals()
  return g
}

/** Each world's prop sets (public/env/<set>.glb). */
export const ENV_SETS: Partial<Record<string, string[]>> = { desert: ['desert', 'rocks'], forest: ['forest', 'bushes'], jungle: ['bushes', 'jungle', 'canopy'], ice: ['bushes', 'polar', 'rocks', 'ice'], lava: ['cinder', 'rocks'] }
