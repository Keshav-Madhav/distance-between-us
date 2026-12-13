// A ship GLB, quantized (KHR_mesh_quantization): positions int16 and normals int8, ~30% smaller on the wire (all six:
// 1,189 → ~834 KB gzipped). Each mesh's positions are stored in [-1, 1] about its box's centre with ONE scale (its
// largest half-extent) carried by its node — a uniform scale leaves normals untouched; a per-axis one would bend int8
// normals on thin parts by tens of degrees. Precision: 16 bits over ≤ 7 m, ~0.2 mm. Indices as they were.
//   node quantize.mjs in.glb out.glb
import fs from 'node:fs'

const [inPath, outPath] = process.argv.slice(2)
const buf = fs.readFileSync(inPath)
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb')
let off = 12, json = null, bin = null
while (off < buf.length) {
  const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4)
  if (type === 0x4e4f534a) json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8'))
  else if (type === 0x004e4942) bin = buf.subarray(off + 8, off + 8 + len)
  off += 8 + len
}
const acc = json.accessors, views = json.bufferViews
const floats = (i) => { const a = acc[i], v = views[a.bufferView]; if (a.componentType !== 5126 || v.byteStride) throw new Error('expected tight float32'); const s = (v.byteOffset ?? 0) + (a.byteOffset ?? 0); return new Float32Array(bin.buffer.slice(bin.byteOffset + s, bin.byteOffset + s + a.count * 12)) }
const raw = (i) => { const a = acc[i], v = views[a.bufferView], s = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.count * ({ SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[a.type]) * ({ 5121: 1, 5123: 2, 5125: 4 }[a.componentType] ?? 4); return bin.subarray(s, s + n) }

const chunks = [], newViews = [], newAcc = []
let at = 0
const push = (b, target, stride) => {
  const pad = (4 - (at % 4)) % 4
  if (pad) { chunks.push(Buffer.alloc(pad)); at += pad }
  const view = { buffer: 0, byteOffset: at, byteLength: b.length }
  if (target) view.target = target
  if (stride) view.byteStride = stride
  chunks.push(b); at += b.length
  newViews.push(view)
  return newViews.length - 1
}
// The dequantization rides on a child node of each node that draws a mesh (a mesh can be drawn by several nodes, some
// placed by rotations — fan blades): parent transform × (centre, uniform scale) × quantized positions.
const deq = new Map() // mesh → { c, s }
json.meshes.forEach((m, mi) => {
  let mn = [Infinity, Infinity, Infinity], mx = [-Infinity, -Infinity, -Infinity]
  for (const p of m.primitives) { const P = floats(p.attributes.POSITION); for (let i = 0; i < P.length; i++) { mn[i % 3] = Math.min(mn[i % 3], P[i]); mx[i % 3] = Math.max(mx[i % 3], P[i]) } }
  const c = [0, 1, 2].map((k) => (mn[k] + mx[k]) / 2)
  const s = Math.max(1e-6, ...[0, 1, 2].map((k) => (mx[k] - mn[k]) / 2))
  deq.set(mi, { c, s })
  for (const p of m.primitives) {
    const P = floats(p.attributes.POSITION), N = floats(p.attributes.NORMAL), n = P.length / 3
    const qp = Buffer.alloc(n * 8), qn = Buffer.alloc(n * 4)
    const pmin = [32767, 32767, 32767], pmax = [-32767, -32767, -32767]
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
      const v = Math.max(-32767, Math.min(32767, Math.round(((P[i * 3 + k] - c[k]) / s) * 32767)))
      qp.writeInt16LE(v, i * 8 + k * 2); pmin[k] = Math.min(pmin[k], v); pmax[k] = Math.max(pmax[k], v)
      qn.writeInt8(Math.max(-127, Math.min(127, Math.round(N[i * 3 + k] * 127))), i * 4 + k)
    }
    const pv = push(qp, 34962, 8), nv = push(qn, 34962, 4)
    newAcc.push({ bufferView: pv, componentType: 5122, normalized: true, count: n, type: 'VEC3', min: pmin.map((v) => v / 32767), max: pmax.map((v) => v / 32767) })
    const pa = newAcc.length - 1
    newAcc.push({ bufferView: nv, componentType: 5120, normalized: true, count: n, type: 'VEC3' })
    const na = newAcc.length - 1
    const ia = acc[p.indices], iv = push(Buffer.from(raw(p.indices)), 34963)
    newAcc.push({ bufferView: iv, componentType: ia.componentType, count: ia.count, type: 'SCALAR' })
    p.attributes = { POSITION: pa, NORMAL: na }
    p.indices = newAcc.length - 1
  }
})
for (const n of [...json.nodes]) {
  if (n.mesh === undefined) continue
  const { c, s } = deq.get(n.mesh)
  json.nodes.push({ mesh: n.mesh, translation: c, scale: [s, s, s] })
  n.children = [...(n.children ?? []), json.nodes.length - 1]
  delete n.mesh
}
json.accessors = newAcc
json.bufferViews = newViews
json.buffers = [{ byteLength: at }]
json.extensionsUsed = [...new Set([...(json.extensionsUsed ?? []), 'KHR_mesh_quantization'])]
json.extensionsRequired = [...new Set([...(json.extensionsRequired ?? []), 'KHR_mesh_quantization'])]
const outBin = Buffer.concat(chunks)
const binPad = Buffer.concat([outBin, Buffer.alloc((4 - (outBin.length % 4)) % 4)])
let js = Buffer.from(JSON.stringify(json), 'utf8')
js = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)])
const total = 12 + 8 + js.length + 8 + binPad.length
const head = Buffer.alloc(12); head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(total, 8)
const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4)
const bh = Buffer.alloc(8); bh.writeUInt32LE(binPad.length, 0); bh.writeUInt32LE(0x004e4942, 4)
fs.writeFileSync(outPath, Buffer.concat([head, jh, js, bh, binPad]))
console.log(`${outPath}: quantized, ${total} bytes (was ${buf.length})`)
