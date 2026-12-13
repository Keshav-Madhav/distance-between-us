// Packs Sculta's GLB for the game: every prop's pieces merged into one mesh per material (nodes `<prop>__<material>`),
// positions only (the game makes its own normals and colours) — Sculta writes a node, mesh and three accessors per piece,
// most of a set's bytes in JSON.   node pack.mjs in.glb out.glb
import fs from 'node:fs'
const [inp, out] = process.argv.slice(2)
const buf = fs.readFileSync(inp)
let off = 12, json = null, bin = null
while (off < buf.length) {
  const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4)
  if (type === 0x4e4f534a) json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString())
  else if (type === 0x004e4942) bin = buf.subarray(off + 8, off + 8 + len)
  off += 8 + len
}
const acc = (i) => {
  const a = json.accessors[i], v = json.bufferViews[a.bufferView], n = a.count * ({ SCALAR: 1, VEC3: 3 })[a.type], o = (v.byteOffset ?? 0) + (a.byteOffset ?? 0)
  const ab = bin.buffer.slice(bin.byteOffset + o, bin.byteOffset + o + n * (a.componentType === 5126 || a.componentType === 5125 ? 4 : 2))
  return a.componentType === 5126 ? new Float32Array(ab) : a.componentType === 5125 ? new Uint32Array(ab) : new Uint16Array(ab)
}
const groups = new Map()
for (const ni of json.scenes[json.scene ?? 0].nodes) {
  const node = json.nodes[ni]
  if (node.mesh === undefined) continue
  // (Sculta shares one mesh between identical pieces and places each copy with its node's transform.)
  if (node.matrix) throw new Error(`${node.name}: node matrices not handled`)
  const [tx, ty, tz] = node.translation ?? [0, 0, 0], [qx, qy, qz, qw] = node.rotation ?? [0, 0, 0, 1], [sx, sy, sz] = node.scale ?? [1, 1, 1]
  const xf = (x, y, z) => {
    x *= sx; y *= sy; z *= sz
    // (q · v · q⁻¹, expanded.)
    const ix = qw * x + qy * z - qz * y, iy = qw * y + qz * x - qx * z, iz = qw * z + qx * y - qy * x, iw = -qx * x - qy * y - qz * z
    return [ix * qw + iw * -qx + iy * -qz - iz * -qy + tx, iy * qw + iw * -qy + iz * -qx - ix * -qz + ty, iz * qw + iw * -qz + ix * -qy - iy * -qx + tz]
  }
  const prop = node.name.split('__')[0]
  for (const pr of json.meshes[node.mesh].primitives) {
    const m = json.materials[pr.material], key = `${prop}__${m.name}`
    const g = groups.get(key) ?? { mat: pr.material, p: [] }; groups.set(key, g)
    const P = acc(pr.attributes.POSITION), I = pr.indices !== undefined ? acc(pr.indices) : null
    const cnt = I ? I.length : P.length / 3
    for (let k = 0; k < cnt; k++) { const i = I ? I[k] : k; g.p.push(...xf(P[i * 3], P[i * 3 + 1], P[i * 3 + 2])) }
  }
}
const nodes = [], meshes = [], accessors = [], views = [], chunks = []
let bo = 0
for (const [name, g] of groups) {
  const a = Float32Array.from(g.p), mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (let i = 0; i < a.length; i++) { mn[i % 3] = Math.min(mn[i % 3], a[i]); mx[i % 3] = Math.max(mx[i % 3], a[i]) }
  views.push({ buffer: 0, byteOffset: bo, byteLength: a.byteLength }); chunks.push(Buffer.from(a.buffer)); bo += a.byteLength
  accessors.push({ bufferView: views.length - 1, componentType: 5126, count: a.length / 3, type: 'VEC3', min: mn, max: mx })
  meshes.push({ name, primitives: [{ attributes: { POSITION: accessors.length - 1 }, material: g.mat, mode: 4 }] })
  nodes.push({ name, mesh: meshes.length - 1 })
}
const J = { asset: { version: '2.0', generator: 'sculta + art/env/sculta/pack.mjs' }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews: views, buffers: [{ byteLength: bo }], materials: json.materials.map((m) => ({ name: m.name, pbrMetallicRoughness: { baseColorFactor: m.pbrMetallicRoughness?.baseColorFactor ?? [1, 1, 1, 1] } })) }
let js = Buffer.from(JSON.stringify(J)); js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)])
const bb = Buffer.concat(chunks)
const hdr = Buffer.alloc(12); hdr.writeUInt32LE(0x46546c67, 0); hdr.writeUInt32LE(2, 4); hdr.writeUInt32LE(12 + 8 + js.length + 8 + bb.length, 8)
const ch = (b, t) => { const h = Buffer.alloc(8); h.writeUInt32LE(b.length, 0); h.writeUInt32LE(t, 4); return Buffer.concat([h, b]) }
fs.writeFileSync(out, Buffer.concat([hdr, ch(js, 0x4e4f534a), ch(bb, 0x004e4942)]))
console.log(`${out}: ${groups.size} meshes, ${(fs.statSync(out).size / 1024).toFixed(1)} KB`)
