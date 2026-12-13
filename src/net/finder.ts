// The party finder: hosts leave a note ("a party is here: who, which course, how many") in their network's room on
// free public brokers; everyone on the same network sees the notes at once. Joining = one sealed offer to the host's
// inbox and one answer back; after that the brokers are out of the loop. (Two brokers, every note to both: one being
// down or blocked must not stop a party. Notes are sealed with the room's key — see lanid.ts.)
import { Mqtt, type Bus } from './mqtt'
import { NostrBus } from './nostr'
import { DevBus } from './devbus'
import { open, seal, type Room } from './lanid'

export const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']
/** Public Nostr relays that forward ephemeral events (tested 2026-12-13: 6 of 12 did; these three were quickest). */
export const RELAYS = ['wss://relay.primal.net', 'wss://relay.snort.social', 'wss://nostr.mom']

export interface Note {
  id: string
  name: string
  mode: string
  course: string
  world: string
  players: number
  max: number
  state: 'lobby' | 'racing'
  ver: number
  t: number
}
export interface Signal { from: string; kind: 'offer' | 'answer' | 'bye'; data: string; mid: string }

const EMPTY = new Uint8Array(0)

export class Finder {
  readonly notes = new Map<string, Note & { seen: number }>()
  onNotes: () => void = () => {}
  onSignal: (s: Signal) => void = () => {}
  onLink: (up: number) => void = () => {}
  private links: Bus[]
  private askedAt = 0
  private mine: Note | null = null
  private beat = 0
  private seenMid = new Set<string>()

  /** (One room per network key — the public IPv4, the IPv6 prefix: a machine joins every one it found, so two on the
   *  same LAN meet in at least one. A note goes to all; a party seen in two rooms is one party.) */
  constructor(readonly rooms: Room[], readonly me: string, dev = false) {
    const hooks = {
      onMessage: (t: string, p: Uint8Array) => { void this.message(t, p) },
      onUp: () => { this.onLink(this.up()); if (this.mine) void this.publishNote(); else this.ask() },
      onDown: () => this.onLink(this.up()),
    }
    this.links = dev ? [new DevBus(hooks)] : [
      ...BROKERS.map((url) => new Mqtt({
        url, ...hooks,
        // (Dropped without a goodbye — tab closed, laptop asleep: the broker clears this machine's note itself. A will
        //  holds one topic: the first room's — the 35 s expiry clears the others.)
        will: { topic: `${rooms[0].topic}/p/${me}`, payload: EMPTY, retain: true },
      })),
      ...RELAYS.map((url) => new NostrBus({ url, ...hooks })),
    ]
    for (const l of this.links) for (const r of rooms) { l.subscribe(`${r.topic}/p/+`); l.subscribe(`${r.topic}/s/${me}`); l.subscribe(`${r.topic}/q`) }
    // Notes are refreshed every 10 s; one not refreshed for 35 s is gone (its host's will may have been lost).
    this.beat = window.setInterval(() => {
      if (this.mine) void this.publishNote()
      const now = Date.now()
      let gone = false
      for (const [id, n] of this.notes) if (now - n.seen > 35000) { this.notes.delete(id); gone = true }
      if (gone) this.onNotes()
    }, 10000)
  }

  up(): number { return this.links.filter((l) => l.up).length }
  private answeredAt = 0
  /** "Who's hosting here?" — on every link that comes up, at most once a second. */
  private askPending = false
  private ask(): void {
    if (this.askPending) return
    if (Date.now() - this.askedAt < 1000) { this.askPending = true; setTimeout(() => { this.askPending = false; this.ask() }, 1100); return }
    this.askedAt = Date.now()
    for (const l of this.links) if (l.up) for (const r of this.rooms) l.publish(`${r.topic}/q`, new Uint8Array([1]))
  }

  private async message(topic: string, payload: Uint8Array): Promise<void> {
    const parts = topic.split('/')
    const kind = parts[2], id = parts[3]
    const room = this.rooms.find((r) => r.topic === parts[0] + '/' + parts[1])
    if (!room) return
    if (kind === 'q') {
      // Someone started looking: a host answers with its note at once (relays keep nothing to replay).
      if (this.mine && Date.now() - this.answeredAt > 800) { this.answeredAt = Date.now(); void this.publishNote() }
      return
    }
    if (kind === 'p') {
      if (id === this.me) return
      if (!payload.length) { if (this.notes.delete(id)) this.onNotes(); return }
      const n = await open<Note>(room, payload)
      if (!n || n.id !== id) return
      // (A retained note can be old: its host vanished and the will never fired. Clocks differ a little.)
      if (Math.abs(Date.now() - n.t) > 60000) return
      this.notes.set(id, { ...n, seen: Date.now() })
      this.onNotes()
    } else if (kind === 's') {
      const s = await open<Signal>(room, payload)
      if (!s || this.seenMid.has(s.mid)) return
      this.seenMid.add(s.mid)
      if (this.seenMid.size > 500) this.seenMid.clear()
      this.onSignal(s)
    }
  }

  private async publishNote(): Promise<void> {
    if (!this.mine) return
    this.mine.t = Date.now()
    for (const r of this.rooms) {
      const p = await seal(r, this.mine)
      for (const l of this.links) l.publish(`${r.topic}/p/${this.me}`, p, true)
    }
  }
  /** Host: leave (or update) this machine's note; null takes it down. */
  note(n: Omit<Note, 'id' | 't'> | null): void {
    if (n) { this.mine = { ...n, id: this.me, t: Date.now() }; void this.publishNote() }
    else if (this.mine) { this.mine = null; for (const l of this.links) for (const r of this.rooms) l.publish(`${r.topic}/p/${this.me}`, EMPTY, true) }
  }
  async signal(to: string, kind: Signal['kind'], data: string): Promise<void> {
    const mid = Math.random().toString(36).slice(2)
    for (const r of this.rooms) {
      const p = await seal(r, { from: this.me, kind, data, mid } satisfies Signal)
      for (const l of this.links) l.publish(`${r.topic}/s/${to}`, p)
    }
  }
  close(): void {
    this.note(null)
    clearInterval(this.beat)
    // (Give the goodbye note a moment to leave before the sockets close.)
    setTimeout(() => { for (const l of this.links) l.close() }, 300)
  }
}
