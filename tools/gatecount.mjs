// Gates per course (the race screen's count), straight from each built course.
//   COURSES=all node tools/gatecount.mjs --json server/scripts/gates.json   every board's course → the server's gate counts
//   (each course's gates, the start line and the finish included: course.cps.length — the splits a finish carries;
//   server/scripts/floors.mjs folds them into server/src/floors.json). PORT=5418 for another dev server.
import { chromium } from 'playwright-core'
import { readFileSync, writeFileSync } from 'node:fs'
const port = process.env.PORT ?? '5417'
const jsonAt = process.argv.indexOf('--json'), jsonFile = jsonAt > 0 ? process.argv[jsonAt + 1] : null
const want = process.env.COURSES ?? 'sprint,dry-river,drag,circuit,oval,canyon,frostline,icefall,caldera,faultline'
const list = want === 'all' ? Object.keys(JSON.parse(readFileSync(new URL('../server/src/floors.json', import.meta.url), 'utf8')).courses) : want.split(',')
const b = await chromium.launch({ channel: 'chrome', headless: true, args: ['--mute-audio', '--use-gl=angle'] })
const p = await (await b.newContext({ viewport: { width: 800, height: 500 } })).newPage()
const out = {}
for (const c of list) {
  await p.goto(`http://localhost:${port}/?course=${c}`); await p.waitForFunction('window.__g && window.__g.ready', null, { timeout: 120000 })
  const got = await p.evaluate(() => ({ id: window.__g.course.def.id, n: window.__g.course.cps.length }))
  if (got.id !== c) { console.log(c, 'booted', got.id, '— skipped'); continue }
  out[c] = got.n
  console.log(c, got.n)
}
await b.close()
if (jsonFile) writeFileSync(jsonFile, JSON.stringify({ note: 'Gates per course, the start line and the finish included (course.cps.length): tools/gatecount.mjs', generated: new Date().toISOString().slice(0, 10), gates: out }, null, 1) + '\n')
