// public/tex/<name>.jpg → public/tex/<name>-n.webp: a normal map from the texture's own light and dark, read as height.
//
// The height is the texture's luminance, blurred first (sigma, in texels at OUT size) so the relief follows its forms —
// ledges, ripples, cracks — not its grain: derived per pixel at run time, the grain gave crawling noise and stitched seams
// along every rim (the blind critics, 2026-12-28). Slopes by central differences, wrapped as the texture tiles (rock: across
// in repeat, up and down mirrored — its slope flips sign at the mirror, so its rows are read mirrored there). Stored as a
// tangent-space normal: x = −dh/du, y = −dh/dv (u right, v up the image), z up; strength scales the slopes.
//   node tools/make-normals.mjs
import sharp from 'sharp'

const JOBS = [
  // (rock: the strata — mirrored vertically in game, see src/textures.ts; its ledges want a soft blur.)
  { name: 'rock', out: 1024, sigma: 1.6, strength: 16, mirrorV: true },
  // (sand: its ripples — the slope matched to the old bump's: luminance over 0.35 m (14 texels here) × 0.8.)
  { name: 'sand', out: 1024, sigma: 3, strength: 10, mirrorV: false },
  // (clay: the dry beds' and the salt pan's polygons — a light blur, the cracks' edges kept.)
  { name: 'clay', out: 1024, sigma: 1.2, strength: 12, mirrorV: false },
]

// (node tools/make-normals.mjs [name…]: only those, the rest left as they are.)
const ONLY = process.argv.slice(2)
for (const job of JOBS.filter((j) => !ONLY.length || ONLY.includes(j.name))) {
  const { data, info } = await sharp(`public/tex/${job.name}.jpg`).resize(job.out, job.out).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const W = info.width, H = info.height, C = info.channels
  // Height: luminance (Rec. 709 on the sRGB values — only its shape matters), 0..1.
  let h = new Float32Array(W * H)
  for (let i = 0; i < W * H; i++) h[i] = (0.2126 * data[i * C] + 0.7152 * data[i * C + 1] + 0.0722 * data[i * C + 2]) / 255
  // Separable Gaussian blur, wrapped across, wrapped or mirrored up and down as the texture is.
  const r = Math.ceil(job.sigma * 3), k = new Float32Array(2 * r + 1)
  let ks = 0
  for (let i = -r; i <= r; i++) { k[i + r] = Math.exp(-(i * i) / (2 * job.sigma * job.sigma)); ks += k[i + r] }
  for (let i = 0; i < k.length; i++) k[i] /= ks
  const wrapX = (x) => ((x % W) + W) % W
  const wrapY = (y) => {
    if (!job.mirrorV) return ((y % H) + H) % H
    const p = 2 * H, m = ((y % p) + p) % p
    return m < H ? m : p - 1 - m
  }
  const tmp = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += h[y * W + wrapX(x + i)] * k[i + r]; tmp[y * W + x] = s }
  const hb = new Float32Array(W * H)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let s = 0; for (let i = -r; i <= r; i++) s += tmp[wrapY(y + i) * W + x] * k[i + r]; hb[y * W + x] = s }
  h = hb
  // Slopes (per texel, × strength) → a unit normal, encoded 0..255. Image rows run top→bottom; v runs up, so dv = −dy.
  const out = Buffer.alloc(W * H * 3)
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const du = (h[y * W + wrapX(x + 1)] - h[y * W + wrapX(x - 1)]) * 0.5 * job.strength
    const dv = -(h[wrapY(y + 1) * W + x] - h[wrapY(y - 1) * W + x]) * 0.5 * job.strength
    let nx = -du, ny = -dv, nz = 1 / W * W // (z = 1: the slopes are per texel times strength)
    const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l
    const o = (y * W + x) * 3
    out[o] = Math.round((nx * 0.5 + 0.5) * 255); out[o + 1] = Math.round((ny * 0.5 + 0.5) * 255); out[o + 2] = Math.round((nz * 0.5 + 0.5) * 255)
  }
  // (WebP at q90: 150 KB against the PNG's 1 MB — the map is blurred smooth, the loss invisible.)
  await sharp(out, { raw: { width: W, height: H, channels: 3 } }).webp({ quality: 90 }).toFile(`public/tex/${job.name}-n.webp`)
  // A check image: the normal map lit from the upper left, to eyeball.
  const lit = Buffer.alloc(W * H)
  const L = [-0.5, 0.5, 0.707]
  for (let i = 0; i < W * H; i++) { const nx = out[i * 3] / 127.5 - 1, ny = out[i * 3 + 1] / 127.5 - 1, nz = out[i * 3 + 2] / 127.5 - 1; lit[i] = Math.max(0, Math.min(255, Math.round((nx * L[0] + ny * L[1] + nz * L[2]) * 255))) }
  await sharp(lit, { raw: { width: W, height: H, channels: 1 } }).png().toFile(`assets/check/${job.name}-n-lit.png`)
  console.log(`${job.name}-n.webp ${W}×${H}`)
}
