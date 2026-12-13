// A second way to leave notes: public Nostr relays (many independent free servers). The same little bus as mqtt.ts —
// subscribe to topics, publish payloads — over ephemeral events (forwarded to whoever listens, never stored), signed
// with a throwaway key per page. Nothing persists, so "retained" is emulated by the finder: notes are re-sent every
// few seconds and on request (a query when someone starts looking).
import type { Bus } from './mqtt'

const KIND = 21717
const enc = new TextEncoder()
const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
/** 'a/b/+' listens on 'a/b'; a note to 'a/b/id' is tagged with both 'a/b/id' and 'a/b'. */
const parent = (t: string) => t.slice(0, t.lastIndexOf('/'))

type Schnorr = { sign(msg: Uint8Array, sk: Uint8Array): Uint8Array; getPublicKey(sk: Uint8Array): Uint8Array }
let libP: Promise<Schnorr> | null = null
const lib = () => libP ??= import('@noble/curves/secp256k1.js').then((m) => m.schnorr as unknown as Schnorr)

export interface NostrOpts { url: string; onMessage(topic: string, payload: Uint8Array): void; onUp?(): void; onDown?(): void }

export class NostrBus implements Bus {
  up = false
  private ws: WebSocket | null = null
  private topics = new Set<string>()
  private sk = crypto.getRandomValues(new Uint8Array(32))
  private pk = ''
  private S: Schnorr | null = null
  private retry = 0
  private closed = false

  constructor(private o: NostrOpts) { void this.start() }

  private async start(): Promise<void> {
    try { this.S = await lib(); this.pk = hex(this.S.getPublicKey(this.sk)) } catch { return }
    this.open()
  }
  private open(): void {
    if (this.closed) return
    let ws: WebSocket
    try { ws = new WebSocket(this.o.url) } catch { this.later(); return }
    this.ws = ws
    ws.onopen = () => { this.up = true; this.retry = 0; this.req(); this.o.onUp?.() }
    ws.onmessage = (e) => {
      let d: unknown
      try { d = JSON.parse(e.data as string) } catch { return }
      if (!Array.isArray(d) || d[0] !== 'EVENT') return
      const ev = d[2] as { kind?: number; pubkey?: string; tags?: string[][]; content?: string }
      if (!ev || ev.kind !== KIND || ev.pubkey === this.pk) return
      const k = ev.tags?.find((t) => t[0] === 'k')?.[1]
      if (!k) return
      try { this.o.onMessage(k, ev.content ? unb64(ev.content) : new Uint8Array(0)) } catch { /* bad payload */ }
    }
    ws.onclose = ws.onerror = () => {
      if (this.ws !== ws) return
      this.ws = null
      if (this.up) { this.up = false; this.o.onDown?.() }
      this.later()
    }
  }
  private later(): void {
    if (this.closed) return
    setTimeout(() => this.open(), Math.min(20000, 1000 * 2 ** this.retry++))
  }
  private req(): void {
    if (!this.ws || this.ws.readyState !== 1 || !this.topics.size) return
    const tags = [...this.topics].map((t) => (t.endsWith('/+') ? parent(t) : t))
    this.ws.send(JSON.stringify(['REQ', 'dbu', { kinds: [KIND], '#t': tags, since: Math.floor(Date.now() / 1000) - 10 }]))
  }

  subscribe(topic: string): void { this.topics.add(topic); this.req() }
  unsubscribe(topic: string): void { if (this.topics.delete(topic)) this.req() }
  publish(topic: string, payload: Uint8Array): boolean {
    if (!this.up || !this.S) return false
    void this.send(topic, payload)
    return true
  }
  private async send(topic: string, payload: Uint8Array): Promise<void> {
    const S = this.S!
    const ev = { pubkey: this.pk, created_at: Math.floor(Date.now() / 1000), kind: KIND, tags: [['t', topic], ['t', parent(topic)], ['k', topic]], content: payload.length ? b64(payload) : '' }
    const id = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(JSON.stringify([0, ev.pubkey, ev.created_at, ev.kind, ev.tags, ev.content]))))
    const sig = S.sign(id, this.sk)
    if (this.ws && this.ws.readyState === 1) this.ws.send(JSON.stringify(['EVENT', { ...ev, id: hex(id), sig: hex(sig) }]))
  }
  close(): void {
    this.closed = true
    try { this.ws?.close() } catch { /* gone */ }
    this.ws = null
    this.up = false
  }
}
