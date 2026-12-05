// YAKOU's shop signs (src/cityview.ts): their words drawn once into public/tex/signs.png — white on black, one
// channel. Top half: 16 vertical signs (128 × 1024 px each, the characters stacked, read top to bottom); bottom half:
// 8 horizontal ones (1024 × 256, two columns, four rows).
//   FONT=/path/NotoSansJP-800-subset.woff2 node tools/bake-signs.mjs
// The font: Noto Sans JP ExtraBold (SIL Open Font License), subset to these characters by the Google Fonts API —
//   https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@800&text=<the characters> — not committed; the
//   texture is.
import { chromium } from 'playwright-core'
import fs from 'node:fs'

export const VERT = ['ラーメン', '居酒屋', 'カラオケ', '夜光', '薬局', '珈琲', '寿司', '電脳', 'ホテル', '酒場', '未来', '焼鳥', '喫茶', '麻雀', '本屋', '劇場']
export const HORZ = ['ゲームセンター', '夜光 YAKOU', '24時間営業', 'ネオン横丁', '夜光カフェ', '電気街', '光速ラーメン', '宇宙タクシー']
const font = fs.readFileSync(process.env.FONT).toString('base64')
const b = await chromium.launch({ channel: 'chrome', headless: true })
const p = await b.newPage()
await p.setContent(`<style>@font-face { font-family: S; src: url(data:font/woff2;base64,${font}) format('woff2'); font-weight: 800; }</style><canvas id=c width=2048 height=2048></canvas>`)
const png = await p.evaluate(async ({ VERT, HORZ }) => {
  await document.fonts.load('800 100px S', VERT.join('') + HORZ.join(''))
  const c = document.getElementById('c'), g = c.getContext('2d')
  g.fillStyle = '#000'; g.fillRect(0, 0, 2048, 2048); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'
  const f = (px) => `800 ${px}px S`
  VERT.forEach((w, i) => {
    const ch = [...w], n = ch.length, step = Math.min(124, 940 / n)
    g.font = f(Math.min(112, step * 0.9))
    ch.forEach((x, j) => {
      const cx = i * 128 + 64, cy = 512 + (j - (n - 1) / 2) * step
      // (Written down the sign, the long-vowel bar turns upright, as on every real one.)
      if (x === 'ー') { g.save(); g.translate(cx, cy); g.rotate(Math.PI / 2); g.fillText(x, 0, 0); g.restore() } else g.fillText(x, cx, cy)
    })
  })
  HORZ.forEach((w, i) => {
    const x0 = (i % 2) * 1024, y0 = 1024 + (i >> 1) * 256
    let px = 180; g.font = f(px); const wd = g.measureText(w).width; if (wd > 930) { px *= 930 / wd; g.font = f(px) }
    g.fillText(w, x0 + 512, y0 + 132)
  })
  return c.toDataURL('image/png')
}, { VERT, HORZ })
await b.close()
// (One channel: the shader reads .r.)
const sharp = (await import('sharp')).default
await sharp(Buffer.from(png.split(',')[1], 'base64')).removeAlpha().toColourspace('b-w').png({ compressionLevel: 9 }).toFile('public/tex/signs.png')
console.log('wrote public/tex/signs.png')
