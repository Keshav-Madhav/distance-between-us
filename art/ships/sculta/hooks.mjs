// Add the game's hook empties (nodes with a name and a translation, no mesh) to a Sculta GLB.
// Sculta exports only mesh nodes; src/glbship.ts reads empties as hooks ("nozzle_1@0.95" = hook + value).
// Usage: node hooks.mjs in.glb hooks.json out.glb
import fs from 'node:fs'

const [inPath, hooksPath, outPath] = process.argv.slice(2)
const buf = fs.readFileSync(inPath)
if (buf.readUInt32LE(0) !== 0x46546c67) throw new Error('not a glb')
let off = 12, json = null, bin = null
while (off < buf.length) {
  const len = buf.readUInt32LE(off), type = buf.readUInt32LE(off + 4)
  if (type === 0x4e4f534a) json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8'))
  else if (type === 0x004e4942) bin = buf.subarray(off + 8, off + 8 + len)
  off += 8 + len
}
const hooks = JSON.parse(fs.readFileSync(hooksPath, 'utf8'))
const scene = json.scenes[json.scene ?? 0]
for (const h of hooks) {
  const old = json.nodes.findIndex((n) => n.name === h.name && n.mesh === undefined)
  if (old >= 0) { json.nodes[old].translation = h.pos; continue }
  json.nodes.push({ name: h.name, translation: h.pos })
  scene.nodes.push(json.nodes.length - 1)
}
const pad = (b, c) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4, c)])
const jb = pad(Buffer.from(JSON.stringify(json), 'utf8'), 0x20), bb = pad(bin, 0)
const head = Buffer.alloc(12), jh = Buffer.alloc(8), bh = Buffer.alloc(8)
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jb.length + 8 + bb.length, 8)
jh.writeUInt32LE(jb.length, 0); jh.writeUInt32LE(0x4e4f534a, 4)
bh.writeUInt32LE(bb.length, 0); bh.writeUInt32LE(0x004e4942, 4)
fs.writeFileSync(outPath, Buffer.concat([head, jh, jb, bh, bb]))
console.log(`${outPath}: +${hooks.length} hooks, ${fs.statSync(outPath).size} bytes`)
