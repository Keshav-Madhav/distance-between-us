// GitHub Pages kept 0-byte copies of files from a deploy that stalled mid-sync ("syncing_files" timeout), and later
// deploys don't re-upload a file whose bytes are unchanged — so they stayed empty. This changes each named public/ file's
// bytes in a way its format ignores, so the next deploy uploads it again:
//   json: a trailing newline · mp3: an ID3v1 tag at the end · jpg: bytes after the end-of-image marker ·
//   avif: an empty 'free' box at the end · glb: asset.extras.rev in the JSON chunk (lengths rebuilt).
//   node tools/repair-pages.mjs public/ships/arrow.glb public/lines/sprint.json …
import fs from 'node:fs'
const rev = Date.now()
for (const f of process.argv.slice(2)) {
  const b = fs.readFileSync(f)
  let out
  if (f.endsWith('.json')) out = Buffer.concat([b, Buffer.from('\n')])
  else if (f.endsWith('.mp3')) { const tag = Buffer.alloc(128); tag.write('TAG', 0); tag.write('DBU ' + rev, 3); out = Buffer.concat([b, tag]) }
  else if (f.endsWith('.jpg') || f.endsWith('.jpeg')) out = Buffer.concat([b, Buffer.from([0, 0])])
  else if (f.endsWith('.avif')) out = Buffer.concat([b, Buffer.from([0, 0, 0, 8, 0x66, 0x72, 0x65, 0x65])])
  else if (f.endsWith('.glb')) {
    if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(f + ': not a GLB')
    const jl = b.readUInt32LE(12)
    const json = JSON.parse(b.subarray(20, 20 + jl).toString('utf8'))
    json.asset = { ...(json.asset ?? {}), extras: { ...(json.asset?.extras ?? {}), rev } }
    let js = Buffer.from(JSON.stringify(json), 'utf8')
    if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)])
    const rest = b.subarray(20 + jl)
    const head = Buffer.alloc(20)
    head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + rest.length, 8)
    head.writeUInt32LE(js.length, 12); head.writeUInt32LE(0x4e4f534a, 16)
    out = Buffer.concat([head, js, rest])
  } else { console.log('skip', f); continue }
  fs.writeFileSync(f, out)
  console.log(f, b.length, '→', out.length)
}
