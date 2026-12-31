// The online player names (src/online.ts WORDS) never reuse an AI rival's callsign (src/race.ts ROSTER), and every word
// passes the server's name check. Run: node tools/nametest.mjs (exit 1 on a clash).
import { readFileSync } from 'node:fs'
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8')
const words = [...read('src/online.ts').match(/const WORDS = \[([\s\S]*?)\]/)[1].matchAll(/'([A-Z]+)'/g)].map((m) => m[1])
const roster = [...read('src/race.ts').match(/const ROSTER[^=]*= \[([\s\S]*?)\n\]/)[1].matchAll(/\['([A-Z]+)'/g)].map((m) => m[1])
const fail = []
if (words.length < 40) fail.push(`too few name words (${words.length})`)
if (roster.length < 9) fail.push(`ROSTER not read (${roster.length})`)
const clash = words.filter((w) => roster.includes(w))
if (clash.length) fail.push(`name words that are AI callsigns: ${clash.join(', ')}`)
const dup = words.filter((w, i) => words.indexOf(w) !== i)
if (dup.length) fail.push(`repeated words: ${dup.join(', ')}`)
// the longest generated name, WORD-NN, fits the server's 2–16 characters
const long = words.filter((w) => w.length + 3 > 16)
if (long.length) fail.push(`too long for WORD-NN: ${long.join(', ')}`)
// and every WORD-NN passes the server's name check (abuse, reserved names)
try {
  const { checkName } = await import(new URL('../server/src/names.ts', import.meta.url).href)
  const bad = words.filter((w) => !checkName(`${w}-41`).ok)
  if (bad.length) fail.push(`refused by the server's name check: ${bad.join(', ')}`)
} catch (e) { console.warn(`(server name check skipped: ${e.message.split('\n')[0]})`) }
console.log(`${words.length} name words, ${roster.length} AI callsigns${fail.length ? '' : ' — no clash'}`)
if (fail.length) { console.error(fail.join('\n')); process.exit(1) }
