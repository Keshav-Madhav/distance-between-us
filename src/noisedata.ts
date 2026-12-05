// The baked fbm noise every shader samples as fbmT (src/shaders.ts NOISE_TEX), as plain data — so the game's own code
// can read it too, as the GPU does (VERDANT's lakes: src/terrain.ts lakeAt, the same provinces the planet view draws).
/** 256² tiling fbm: four octaves of value noise, lattices 8/16/32/64 per tile. */
export const NOISE_S = 256
export const NOISE_DATA: Uint8Array = (() => {
  const S = NOISE_S, data = new Uint8Array(S * S)
  const h = (x: number, y: number, o: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + o * 74.7) * 43758.5453; return v - Math.floor(v) }
  const sm = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let v = 0, a = 0.5
    for (let o = 0; o < 4; o++) {
      const L = 8 << o, fx = (x / S) * L, fy = (y / S) * L
      const ix = Math.floor(fx), iy = Math.floor(fy), ux = sm(fx - ix), uy = sm(fy - iy)
      const x0 = ix % L, x1 = (ix + 1) % L, y0 = iy % L, y1 = (iy + 1) % L
      const n0 = h(x0, y0, o) + (h(x1, y0, o) - h(x0, y0, o)) * ux, n1 = h(x0, y1, o) + (h(x1, y1, o) - h(x0, y1, o)) * ux
      v += a * (n0 + (n1 - n0) * uy); a *= 0.5
    }
    data[y * S + x] = Math.round(Math.min(1, v) * 255)
  }
  return data
})()
/** fbmT(x, y) as the GPU reads it at full detail: bilinear between texel centres, repeating every 8. */
export function fbmTJS(x: number, y: number): number {
  const S = NOISE_S, D = NOISE_DATA
  const u = x * 0.125 * S - 0.5, v = y * 0.125 * S - 0.5
  const x0 = Math.floor(u), y0 = Math.floor(v), fx = u - x0, fy = v - y0
  const i0 = ((x0 % S) + S) % S, i1 = (i0 + 1) % S, j0 = ((y0 % S) + S) % S, j1 = (j0 + 1) % S
  const a = D[j0 * S + i0], b = D[j0 * S + i1], c = D[j1 * S + i0], d = D[j1 * S + i1]
  return ((a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy) / 255
}
