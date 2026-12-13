// The party finder: hosts leave a note ("a party is here: who, which course, how many") in their network's room on
// free public brokers; everyone on the same network sees the notes at once. Joining = one sealed offer to the host's
// inbox and one answer back; after that the brokers are out of the loop. (Two brokers, every note to both: one being
// down or blocked must not stop a party. Notes are sealed with the room's key — see lanid.ts.)
import { Mqtt } from './mqtt'
import { open, seal, type Room } from './lanid'

export const BROKERS = ['wss://broker.hivemq.com:8884/mqtt', 'wss://broker.emqx.io:8084/mqtt']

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
  private links: Mqtt[]
  private mine: Note | null = null
  private beat = 0
  private seenMid = new Set<string>()

  constructor(readonly room: Room, readonly me: string) {
    const noteTopic = `${room.topic}/p/${me}`
    this.links = BROKERS.map((url) => new Mqtt({
      url,
      // (Dropped without a goodbye — tab closed, laptop asleep: the broker clears this machine's note itself.)
      will: { topic: noteTopic, payload: EMPTY, retain: true },
      onMessage: (t, p) => { void this.message(t, p) },
      onUp: () => { this.onLink(this.up()); if (this.mine) void this.publishNote() },
      onDown: () => this.onLink(this.up()),
    }))
    for (const l of this.links) { l.subscribe(`${room.topic}/p/+`); l.subscribe(`${room.topic}/s/${me}`) }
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

  private async message(topic: string, payload: Uint8Array): Promise<void> {
    const parts = topic.split('/')
    const kind = parts[2], id = parts[3]
    if (kind === 'p') {
      if (id === this.me) return
      if (!payload.length) { if (this.notes.delete(id)) this.onNotes(); return }
      const n = await open<Note>(this.room, payload)
      if (!n || n.id !== id) return
      // (A retained note can be old: its host vanished and the will never fired. Clocks differ a little.)
      if (Math.abs(Date.now() - n.t) > 60000) return
      this.notes.set(id, { ...n, seen: Date.now() })
      this.onNotes()
    } else if (kind === 's') {
      const s = await open<Signal>(this.room, payload)
      if (!s || this.seenMid.has(s.mid)) return
      this.seenMid.add(s.mid)
      if (this.seenMid.size > 500) this.seenMid.clear()
      this.onSignal(s)
    }
  }

  private async publishNote(): Promise<void> {
    if (!this.mine) return
    this.mine.t = Date.now()
    const p = await seal(this.room, this.mine)
    for (const l of this.links) l.publish(`${this.room.topic}/p/${this.me}`, p, true)
  }
  /** Host: leave (or update) this machine's note; null takes it down. */
  note(n: Omit<Note, 'id' | 't'> | null): void {
    if (n) { this.mine = { ...n, id: this.me, t: Date.now() }; void this.publishNote() }
    else if (this.mine) { this.mine = null; for (const l of this.links) l.publish(`${this.room.topic}/p/${this.me}`, EMPTY, true) }
  }
  async signal(to: string, kind: Signal['kind'], data: string): Promise<void> {
    const p = await seal(this.room, { from: this.me, kind, data, mid: Math.random().toString(36).slice(2) } satisfies Signal)
    for (const l of this.links) l.publish(`${this.room.topic}/s/${to}`, p)
  }
  close(): void {
    this.note(null)
    clearInterval(this.beat)
    // (Give the goodbye note a moment to leave before the sockets close.)
    setTimeout(() => { for (const l of this.links) l.close() }, 300)
  }
}
