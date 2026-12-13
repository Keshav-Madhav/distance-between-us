// Party bots for load tests (dev server, ?relay=dev): N guests in one page, each its own Party over real WebRTC links,
// joining the first party found. In a race they fly in formation around the host — the worst case for the host's
// drawing (every puppet near the camera) — sending 64-byte states at 30 Hz like a real player.
//   http://localhost:5417/tools/netlab/bots.html?relay=dev&n=24
import { Party } from '../../src/net/party'
import { packCraft, PK_CRAFT, readCraft, SNAP_BYTES, type CraftWire } from '../../src/net/remote'
import { Player } from '../../src/player'

const q = new URLSearchParams(location.search)
const N = +(q.get('n') ?? 8)
const log = (s: string) => { document.getElementById('log')!.textContent += s + '\n' }
const bots: { P: Party; host: CraftWire | null; p: Player; i: number }[] = []
for (let i = 0; i < N; i++) {
  const P = new Party({ name: 'BOT' + String(i + 1).padStart(2, '0'), ship: i % 6, paint: null })
  const b = { P, host: null as CraftWire | null, p: new Player(), i }
  P.states.on((buf) => { const dv = new DataView(buf); for (let o = 0; o + SNAP_BYTES <= buf.byteLength; o += SNAP_BYTES) if (dv.getUint8(o) === PK_CRAFT && dv.getUint8(o + 1) === 0) b.host = readCraft(dv, o) })
  bots.push(b)
}
;(window as unknown as { bots: typeof bots }).bots = bots
// Join the first party seen (one bot looks; all join it).
await bots[0].P.look()
const found = await new Promise<string>((res) => { const t = setInterval(() => { const n = bots[0].P.list()[0]; if (n) { clearInterval(t); res(n.id) } }, 200) })
log(`party ${found}; ${N} bots joining`)
for (const b of bots) { await b.P.look(); void b.P.join(found).then((ok) => log(`${b.P.me.name} ${ok ? 'in' : 'FAILED ' + b.P.error}`)) ; await new Promise((r) => setTimeout(r, 150)) }
// Each tick: loaded when asked, then fly around the host.
const loadedFor = new Map<Party, number>()
setInterval(() => {
  for (const b of bots) {
    const L = b.P.lobby
    if (!L) continue
    // (Each bot answers for its own lobby copy — one bot's update can arrive before another's.)
    if (L.state === 'loading' && loadedFor.get(b.P) !== L.race) { b.P.markLoaded(); loadedFor.set(b.P, L.race) }
    if (L.state !== 'racing' || !b.host) continue
    const slot = L.grid.indexOf(b.P.id)
    if (slot < 0) continue
    const h = b.host, t = (b.P.now() - L.goAt) / 1000
    // Formation: rows of four ahead of and beside the host, 40 m apart (carried to now along the host's velocity) —
    // ahead: in the camera's view, the drawing's worst case.
    const ahead = Math.max(0, t - h.t), fx = Math.sin(h.heading), fz = Math.cos(h.heading)
    const row = -(Math.floor(b.i / 4) + 2), col = (b.i % 4) - 1.5
    const p = b.p
    p.pos.set(h.x + h.vx * ahead - fx * row * 40 + fz * col * 40, h.y, h.z + h.vz * ahead - fz * row * 40 - fx * col * 40)
    p.vel.set(h.vx, h.vy, h.vz); p.heading = h.heading; p.bank = h.bank; p.pitch = h.pitch; p.speed = h.speed
    p.throttle = h.throttle; p.boost = h.boost; p.burning = !!(h.flags & 1)
    const buf = new ArrayBuffer(SNAP_BYTES)
    packCraft(new DataView(buf), 0, slot, L.race, t, p, { passed: h.passed, next: h.next, idx: h.idx, finished: !!(h.flags & 64), finishTime: h.finishTime + 0.5 + b.i * 0.25 })
    b.P.sendState(buf)
  }
}, 33)
