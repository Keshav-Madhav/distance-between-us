#!/usr/bin/env node
// Moderation helper: fetch a run's ghost and write it as the game's replay file, to watch in the game
// (SETTINGS → LOAD FILE). Usage: node scripts/ghost2json.mjs <api url> <run id> [out.json]
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const [api, runId, out] = process.argv.slice(2)
if (!api || !/^\d+$/.test(runId ?? '')) { console.error('usage: node scripts/ghost2json.mjs <api url> <run id> [out.json]'); process.exit(2) }
const { decodeReplay } = await import(join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'src', 'online.ts'))
const res = await fetch(`${api.replace(/\/+$/, '')}/v1/ghosts/${runId}`)
if (!res.ok) { console.error(`no ghost for run ${runId} (HTTP ${res.status})`); process.exit(1) }
const r = await decodeReplay(new Uint8Array(await res.arrayBuffer()))
if (!r) { console.error('the ghost could not be decoded'); process.exit(1) }
const { flat: _flat, ...file } = r
const path = out ?? `dbu-ghost-${runId}-${r.course}.json`
writeFileSync(path, JSON.stringify(file))
console.log(`${path}: ${r.course} / ${r.sub ?? 'race'}, ${r.steps.length} steps, claimed ${res.headers.get('X-DBU-Time-Ms')} ms by ${res.headers.get('X-DBU-Player')}`)
