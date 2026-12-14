// The LAN party session. One per tab, living in the TOP window (worlds are iframes that come and go; the party must
// survive every world switch — frames reach it through window.top, see getParty()). Star topology: the host keeps one
// link per guest and relays craft states between them, so joining is one handshake whatever the party's size.
import { Finder, type Note } from './finder'
import { codeRoom, lanRooms, type Room } from './lanid'
import { Peer } from './peer'
import { devBusOk } from './devbus'

export const NET_VER = 1

export interface Member {
  id: string
  slot: number
  name: string
  ship: number
  paint: unknown
  ready: boolean
  ping: number
  host: boolean
}
export interface Rules {
  /** Players touching: shove like the AI, or pass through as ghosts. */
  contact: 'bump' | 'ghost'
  /** AI rivals filling the grid (0 = none). */
  ai: number
  /** The AI's level: EASY … IMPOSSIBLE (the RIVALS row's values). */
  aiLevel: number
  /** Most players the host lets in. */
  max: number
  /** Steering help for everyone: off, or each player's own setting. */
  assist: 'own' | 'off'
  /** HUNT (the dogfight): kills to win. */
  frags: number
}
export interface Lobby {
  mode: 'race' | 'duel' | 'hunt' | 'free'
  course: string
  world: string
  rules: Rules
  members: Member[]
  state: 'lobby' | 'loading' | 'racing' | 'results'
  /** Counts races: a late message about an earlier race is ignored. */
  race: number
  /** Host clock (ms) when the countdown ends — everyone launches together. */
  goAt: number
  /** Grid order (member ids, then AI) for this race. */
  grid: string[]
  /** The evening's points (member id → points), the host's: 25-18-15-12-10-8-6-4-2-1 among the players each race. */
  points?: Record<string, number>
  /** How many races have scored tonight. */
  raced?: number
  /** The race (Net.race) last banked into `points` — the results add the current one only if it isn't yet. */
  scored?: number
}
export type Ctl =
  | { t: 'hello'; name: string; ship: number; paint: unknown; ver: number }
  | { t: 'welcome'; you: string; lobby: Lobby }
  | { t: 'full'; why: string }
  | { t: 'lobby'; lobby: Lobby }
  | { t: 'me'; patch: Partial<Pick<Member, 'name' | 'ship' | 'paint' | 'ready' | 'ping'>> }
  | { t: 'ping'; a: number }
  | { t: 'pong'; a: number; h: number }
  | { t: 'loaded'; race: number }
  | { t: 'fin'; race: number; id: string; time: number }
  | { t: 'ev'; from: string; ev: unknown }
  /** The host ended the party on purpose (END PARTY): guests leave, no one hosts on. */
  | { t: 'end' }

export const DEFAULT_RULES: Rules = { contact: 'bump', ai: 0, aiLevel: 0, max: 16, assist: 'own', frags: 10 }
const now = () => performance.timeOrigin + performance.now()
const rid = () => Math.random().toString(36).slice(2, 10)

type Fn<A extends unknown[]> = (...a: A) => void
class Hook<A extends unknown[]> {
  private fns = new Set<Fn<A>>()
  on(fn: Fn<A>): () => void { this.fns.add(fn); return () => { this.fns.delete(fn) } }
  // (A listener from a world frame that has since gone throws — drop it rather than break the party.)
  emit(...a: A): void { for (const f of this.fns) { try { f(...a) } catch { this.fns.delete(f) } } }
}

export interface Me { name: string; ship: number; paint: unknown }

export class Party {
  readonly id = rid()
  role: 'none' | 'host' | 'guest' = 'none'
  rooms: Room[] = []
  finder: Finder | null = null
  lobby: Lobby | null = null
  /** Host clock − my clock (ms), from the fastest of the recent pings — as applied: it glides to `offTarget` (below). */
  offset = 0
  /** The newest estimate. (Set straight, a new best ping moved a guest's party clock a few ms at once — its race,
   *  which runs to that clock, then took an extra step in a frame or none: its own ship hitched.) */
  private offTarget = 0
  private slewAt = 0
  rtt = 0
  error = ''
  /** A join under way (or just failed): the menu says so — a failed join used to show nothing at all. */
  joinState: { id: string; failed: boolean; name: string } | null = null
  readonly changed = new Hook<[]>()
  readonly notes = new Hook<[Note[]]>()
  readonly states = new Hook<[ArrayBuffer]>()
  readonly events = new Hook<[string, unknown]>()
  readonly finished = new Hook<[string, number]>()
  /** Host: who has this race's course loaded (ready to line up). */
  readonly loaded = new Set<string>()
  private pingSent = 0
  /** Host migration under way: whom the party moves to, until when to wait for its note. */
  migrating: { to: string; name: string; until: number } | null = null
  /** When each link was last heard from (ms): 6 s of silence is a link gone — a closed tab took WebRTC 18 s to notice. */
  private heard = new Map<string, number>()
  /** Host: each craft's newest state (by grid slot), for the batched relay. */
  private latest = new Map<number, { b: Uint8Array; x: number; z: number; at: number }>()
  private relayT = 0
  private relayN = 0
  private relayAt = 0
  /** Relay when states arrive (at most every 33 ms), the timer only a backstop: a background tab's timers slow to one a
   *  second, and a host that switched tabs mid-race had every guest seeing the others once a second. */
  private relaySoon(): void {
    const t = performance.now()
    if (t - this.relayAt >= 33) this.relay()
  }
  private keep(d: ArrayBuffer | Uint8Array): void {
    const u = d instanceof Uint8Array ? d : new Uint8Array(d), dv = new DataView(u.buffer, u.byteOffset, u.byteLength)
    for (let o = 0; o + 64 <= u.byteLength; o += 64) {
      const slot = u[o + 1], e = this.latest.get(slot)
      const b = e?.b ?? new Uint8Array(64)
      b.set(u.subarray(o, o + 64))
      const rec = e ?? { b, x: 0, z: 0, at: 0 }
      // (A star-system state carries float64 places from the star — kilometres apart there are all 'near'.)
      if (u[o] === 1) { rec.x = dv.getFloat32(o + 8, true); rec.z = dv.getFloat32(o + 16, true) } else { rec.x = 0; rec.z = 0 }
      rec.at = performance.now()
      if (!e) this.latest.set(slot, rec)
    }
  }
  /** Host: every 33 ms, each guest one packet of everyone else's newest state — near craft every tick, far ones less
   *  often (≤ 3 km every tick, ≤ 15 km every 3rd, past that every 8th). Forwarding each state to each guest as it came
   *  was 63 × 30 messages a second per guest at 64 players: ~60 Mbit/s up from the host. */
  private relay(): void {
    const L = this.lobby
    if (!L) return
    const n = ++this.relayN, now = performance.now()
    this.relayAt = now
    for (const [slot, e] of this.latest) if (now - e.at > 2000) this.latest.delete(slot)
    for (const [id, p] of this.peers) {
      if (!p.open) continue
      const mine = L.grid.indexOf(id), me = this.latest.get(mine)
      let out: Uint8Array | null = null, k = 0
      const flush = () => { if (out && k) p.sendState(out.subarray(0, k * 64)); k = 0 }
      for (const [slot, e] of this.latest) {
        if (slot === mine || now - e.at > 1000) continue
        const d = me ? Math.hypot(e.x - me.x, e.z - me.z) : 0
        const every = d < 3000 ? 1 : d < 15000 ? 3 : 8
        if ((n + slot) % every) continue
        out ??= new Uint8Array(17 * 64)
        out.set(e.b, k * 64)
        // (17 states, 1088 bytes: one datagram — WebRTC splits bigger messages.)
        if (++k === 17) { flush(); out = new Uint8Array(17 * 64) }
      }
      flush()
    }
  }
  private watchT = 0
  private watch(): void {
    clearInterval(this.watchT)
    this.watchT = window.setInterval(() => {
      const t = now()
      // (In the lobby a minute: a tab in the background has its timers slowed to one a minute after 5 minutes.)
      const lim = this.lobby && (this.lobby.state === 'racing' || this.lobby.state === 'loading') ? 6000 : 75000
      if (this.role === 'host') { for (const [id, p] of this.peers) if (p.open && t - (this.heard.get(id) ?? t) > lim) p.close() }
      else if (this.role === 'guest' && this.host?.open && t - (this.heard.get(this.host.id) ?? t) > lim) { this.error = 'Lost the host'; this.host.close() }
    }, 1000)
  }
  private peers = new Map<string, Peer>()
  private host: Peer | null = null
  private pingT = 0
  private samples: { rtt: number; off: number }[] = []
  private finderP: Promise<Finder | null> | null = null

  constructor(public me: Me) {}

  // ── finding ──
  /** Start looking for parties on this network (cheap: one STUN probe, two broker sockets). */
  look(code?: string): Promise<Finder | null> {
    if (this.finderP && !code) return this.finderP
    this.finder?.close()
    return this.finderP = (async () => {
      // (Dev tests: ?relay=dev — one room on the dev server's own socket, no STUN, no public brokers.)
      const dev = new URLSearchParams(location.search).get('relay') === 'dev' && devBusOk()
      const rooms = dev ? [await codeRoom('DEV-RELAY')] : code ? [await codeRoom(code)] : await lanRooms()
      if (!rooms.length) {
        // (Try again shortly: a slow network's lookups time out now and answer a minute later.)
        this.error = 'Still looking for your network…'; this.changed.emit()
        this.finderP = null
        setTimeout(() => { if (!this.finder) void this.look() }, 6000)
        return null
      }
      this.error = ''
      this.rooms = rooms
      const f = this.finder = new Finder(rooms, this.id, dev)
      f.onNotes = () => {
        this.notes.emit(this.list())
        // (Host migration: the new host's note — rejoin it.)
        const mg = this.migrating
        if (mg && this.role === 'none' && mg.to !== this.id) {
          if (Date.now() > mg.until) this.migrating = null
          else if (f.notes.has(mg.to)) { this.migrating = null; void this.join(mg.to) }
        }
      }
      f.onSignal = (s) => { void this.signal(s.from, s.kind, s.data) }
      f.onLink = () => this.changed.emit()
      return f
    })()
  }
  list(): Note[] { return this.finder ? [...this.finder.notes.values()] : [] }
  /** The party's clock at a given moment of this machine's (performance.now() ms) — a simulation step's own moment. */
  at(perfMs: number): number { this.now(); return performance.timeOrigin + perfMs + (this.role === 'guest' ? this.offset : 0) }
  now(): number {
    if (this.role !== 'guest') return now()
    const t = now(), d = this.offTarget - this.offset
    // (Up to 5% fast or slow while it closes — 1 ms in each 20: unseen; a gap over 250 ms is a new host, jumped.)
    const m = (t - this.slewAt) * 0.05
    if (d) this.offset = Math.abs(d) > 250 ? this.offTarget : this.offset + Math.max(-m, Math.min(m, d))
    this.slewAt = t
    return t + this.offset
  }

  // ── hosting ──
  async hostParty(base: Omit<Lobby, 'members' | 'state' | 'race' | 'goAt' | 'grid'>): Promise<void> {
    this.leave()
    this.error = ''
    const f = await this.look()
    this.role = 'host'
    this.lobby = { ...base, members: [this.member(this.id, 0, true)], state: 'lobby', race: 0, goAt: 0, grid: [] }
    this.watch()
    clearInterval(this.relayT)
    this.relayT = window.setInterval(() => this.relay(), 33)
    this.publishNote()
    this.changed.emit()
    void f
  }
  private member(id: string, slot: number, host: boolean, info: Me = this.me): Member {
    return { id, slot, name: info.name, ship: info.ship, paint: info.paint, ready: host, ping: 0, host }
  }
  private publishNote(): void {
    const L = this.lobby
    if (this.role !== 'host' || !L || !this.finder) return
    const hostName = L.members.find((m) => m.host)?.name ?? '?'
    this.finder.note({ name: hostName, mode: L.mode, course: L.course, world: L.world, players: L.members.length, max: L.rules.max, state: L.state === 'lobby' || L.state === 'results' ? 'lobby' : 'racing', ver: NET_VER })
  }
  /** Host: change the lobby (course, mode, rules, state…) and tell everyone. */
  set(patch: Partial<Lobby>): void {
    if (this.role !== 'host' || !this.lobby) return
    if (patch.race !== undefined && patch.race !== this.lobby.race) this.loaded.clear()
    Object.assign(this.lobby, patch)
    this.broadcast({ t: 'lobby', lobby: this.lobby })
    this.publishNote()
    this.changed.emit()
  }
  private broadcast(msg: Ctl, except?: string): void {
    for (const [id, p] of this.peers) if (id !== except) p.send(msg)
  }

  private async signal(from: string, kind: string, data: string): Promise<void> {
    if (kind === 'offer' && this.role === 'host') {
      this.peers.get(from)?.close()
      const p = new Peer(from)
      this.peers.set(from, p)
      this.wireGuest(p)
      const ans = await p.answer(data)
      await this.finder?.signal(from, 'answer', ans)
      setTimeout(() => { if (!p.open) p.close() }, 20000)
    } else if (kind === 'answer' && this.host && this.host.id === from && !this.host.open) {
      await this.host.accept(data)
    }
  }

  /** Host side of one guest's link. */
  private wireGuest(p: Peer): void {
    p.onCtl = (raw) => {
      this.heard.set(p.id, now())
      const m = raw as Ctl, L = this.lobby
      if (!L) return
      if (m.t === 'hello') {
        if (m.ver !== NET_VER) { p.send({ t: 'full', why: 'Different game version — reload the page' }); setTimeout(() => p.close(), 500); return }
        if (L.members.length >= L.rules.max) { p.send({ t: 'full', why: 'The party is full' }); setTimeout(() => p.close(), 500); return }
        const used = new Set(L.members.map((x) => x.slot))
        let slot = 1
        while (used.has(slot)) slot++
        L.members.push(this.member(p.id, slot, false, m))
        p.send({ t: 'welcome', you: p.id, lobby: L })
        this.set({})
      } else if (m.t === 'me') {
        const mem = L.members.find((x) => x.id === p.id)
        if (mem) { Object.assign(mem, m.patch); this.set({}) }
      } else if (m.t === 'ping') {
        p.send({ t: 'pong', a: m.a, h: now() })
      } else if (m.t === 'fin') {
        if (m.race === L.race) { this.broadcast(m, p.id); this.finished.emit(p.id, m.time) }
      } else if (m.t === 'ev') {
        this.broadcast(m, p.id); this.events.emit(p.id, m.ev)
      } else if (m.t === 'loaded') {
        if (m.race === L.race) { this.loaded.add(p.id); this.changed.emit() }
      }
    }
    // Relay: a guest's craft state is kept for the batched relay (relay()) and goes to the host's own game at once.
    p.onState = (d) => {
      this.heard.set(p.id, now())
      this.keep(d)
      this.states.emit(d)
      this.relaySoon()
    }
    p.onClose = () => {
      this.peers.delete(p.id)
      const L = this.lobby
      if (L && L.members.some((x) => x.id === p.id)) this.set({ members: L.members.filter((x) => x.id !== p.id) })
    }
  }

  // ── joining ──
  async join(hostId: string): Promise<boolean> {
    // (Whose party, from its note before leaving clears anything: the card names them, not "the host".)
    const hostName = this.list().find((x) => x.id === hostId)?.name ?? ''
    this.leave()
    const f = await this.look()
    if (!f) return false
    this.role = 'guest'
    this.error = ''
    this.joinState = { id: hostId, failed: false, name: hostName }
    const p = this.host = new Peer(hostId)
    this.changed.emit()
    const ok = new Promise<boolean>((resolve) => {
      // (12 s: on the same Wi-Fi a join takes about one; past that it isn't coming — some networks keep devices apart.)
      const t = setTimeout(() => { if (!p.open) { this.error = 'Could not reach the host'; this.joinState = { id: hostId, failed: true, name: hostName }; resolve(false); p.close(); this.changed.emit() } }, 12000)
      p.onOpen = () => { clearTimeout(t); p.send({ t: 'hello', name: this.me.name, ship: this.me.ship, paint: this.me.paint, ver: NET_VER }); resolve(true) }
    })
    p.onCtl = (raw) => {
      this.heard.set(p.id, now())
      const m = raw as Ctl
      if (m.t === 'welcome' || m.t === 'lobby') { this.lobby = m.lobby; this.joinState = null; this.changed.emit() }
      else if (m.t === 'full') { this.error = m.why; this.changed.emit() }
      else if (m.t === 'end') { const h = this.lobby?.members.find((x) => x.host)?.name; this.error = `${h ?? 'The host'} ended the party`; this.leave() }
      else if (m.t === 'pong') this.clock(m.a, m.h)
      else if (m.t === 'fin') this.finished.emit(m.id, m.time)
      else if (m.t === 'ev') this.events.emit(m.from, m.ev)
    }
    p.onState = (d) => { this.heard.set(p.id, now()); this.states.emit(d) }
    p.onClose = () => {
      if (this.host !== p) return
      this.host = null
      clearInterval(this.pingT)
      if (this.role === 'guest') {
        // Host migration: the next player by slot hosts the party on (its course and rules); the others rejoin it when
        // its note appears. The host leaving ended the party for everyone.
        const L = this.lobby
        const next = L ? L.members.filter((m) => m.id !== p.id).sort((a, b) => a.slot - b.slot)[0] : undefined
        this.role = 'none'; this.lobby = null
        if (L && next) {
          this.migrating = { to: next.id, name: next.name, until: Date.now() + 25000 }
          this.error = next.id === this.id ? 'The host left · you host the party now' : `The host left · ${next.name} hosts now`
          // (Only if it's still wanted then: leaving in the meantime hosted a party anyway — seen on the VM test.)
          if (next.id === this.id) setTimeout(() => { if (this.migrating?.to !== this.id || this.role !== 'none') return; void this.hostParty({ mode: L.mode, course: L.course, world: L.world, rules: L.rules }).then(() => { this.migrating = null }) }, 800)
        } else this.error ||= 'The host left'
        this.changed.emit()
      }
    }
    const offer = await p.offer()
    await f.signal(hostId, 'offer', offer)
    const joined = await ok
    if (joined) {
      this.heard.set(p.id, now())
      this.watch()
      this.pingT = window.setInterval(() => p.send({ t: 'ping', a: now() }), 1000)
      for (let i = 0; i < 4; i++) setTimeout(() => p.send({ t: 'ping', a: now() }), 100 + i * 120)
    }
    return joined
  }
  /** Clock sync: of the last 10 pings, trust the fastest round trip (its offset error is at most rtt/2). */
  private clock(a: number, h: number): void {
    const b = now(), rtt = b - a
    this.samples.push({ rtt, off: h - (a + b) / 2 })
    if (this.samples.length > 10) this.samples.shift()
    const best = this.samples.reduce((x, y) => (y.rtt < x.rtt ? y : x))
    this.offTarget = best.off
    if (this.samples.length === 1) { this.offset = best.off; this.slewAt = now() }
    this.rtt = rtt
    // (Tell the host now and then: it shows everyone's ping on the grid.)
    const me = this.lobby?.members.find((m) => m.id === this.id)
    if (me && Math.abs(me.ping - rtt) > 2 && b - this.pingSent > 4000) { this.pingSent = b; this.host?.send({ t: 'me', patch: { ping: Math.round(rtt * 10) / 10 } }) }
  }

  // ── both ──
  /** Update my own name / ship / paint / ready. */
  setMe(patch: Partial<Pick<Member, 'name' | 'ship' | 'paint' | 'ready'>>): void {
    Object.assign(this.me, patch)
    if (this.role === 'host' && this.lobby) {
      const mem = this.lobby.members.find((m) => m.id === this.id)
      if (mem) { Object.assign(mem, patch); this.set({}) }
    } else if (this.role === 'guest') this.host?.send({ t: 'me', patch })
  }
  /** My craft state (binary) to everyone: a guest sends it to the host, who relays it. */
  sendState(d: ArrayBuffer | Uint8Array): void {
    if (this.role === 'host') this.keep(d)
    else this.host?.sendState(d)
  }
  sendEvent(ev: unknown): void {
    const m: Ctl = { t: 'ev', from: this.id, ev }
    if (this.role === 'host') this.broadcast(m)
    else this.host?.send(m)
  }
  sendFinish(time: number): void {
    const L = this.lobby
    if (!L) return
    const m: Ctl = { t: 'fin', race: L.race, id: this.id, time }
    if (this.role === 'host') this.broadcast(m)
    else this.host?.send(m)
  }
  /** This machine has the race's course up and is ready to line up. */
  markLoaded(): void {
    if (!this.lobby) return
    if (this.role === 'host') { this.loaded.add(this.id); this.changed.emit() }
    else this.host?.send({ t: 'loaded', race: this.lobby.race })
  }
  peerCount(): number { return this.peers.size }
  leave(): void {
    this.migrating = null
    this.joinState = null
    // (A host ending the party says so first — without it every guest's host link just dropped, and the next player
    //  hosted on: END PARTY never ended anything. The links close a moment later, so the word gets out.)
    if (this.role === 'host' && this.lobby) {
      const ps = [...this.peers.values()]
      for (const p of ps) p.send({ t: 'end' } satisfies Ctl)
      this.peers.clear()
      setTimeout(() => ps.forEach((p) => p.close()), 250)
    }
    clearInterval(this.pingT)
    clearInterval(this.watchT)
    clearInterval(this.relayT)
    this.latest.clear()
    this.heard.clear()
    for (const p of this.peers.values()) p.close()
    this.peers.clear()
    // (Unhooked before it's closed: its close handler took a guest's own LEAVE — or the host's END PARTY reaching it — for
    //  the host dropping out, and started a host migration: a two-player party's guest hosted a party of its own.)
    { const h = this.host; this.host = null; h?.close() }
    if (this.role === 'host') this.finder?.note(null)
    this.role = 'none'
    this.lobby = null
    this.samples = []
    this.changed.emit()
  }
}

/** The tab's party: created by the top window's game (a frame's objects die with the frame). */
export function getParty(me?: Me): Party {
  const top = window.top as (Window & { __dbuParty?: Party }) | null
  const w = (top ?? window) as Window & { __dbuParty?: Party }
  if (!w.__dbuParty) {
    if (w !== window) throw new Error('party: the top window has none')
    w.__dbuParty = new Party(me ?? { name: 'PILOT', ship: 0, paint: null })
  }
  return w.__dbuParty
}
