// A minimal MQTT 3.1.1 client over WebSocket — only what the party finder needs: QoS 0 publish (retained or not),
// subscribe, a last will, keep-alive, reconnect. (A free public broker carries the "a party is here" notes and the
// connection offers; the race itself never goes through it — that is peer to peer, src/net/peer.ts.)

const enc = new TextEncoder(), dec = new TextDecoder()

function varint(n: number): number[] {
  const o: number[] = []
  do { let d = n % 128; n = Math.floor(n / 128); if (n) d |= 128; o.push(d) } while (n)
  return o
}
function str(s: string | Uint8Array): number[] {
  const b = typeof s === 'string' ? enc.encode(s) : s
  return [b.length >> 8, b.length & 255, ...b]
}
function packet(head: number, body: number[]): Uint8Array<ArrayBuffer> {
  return new Uint8Array([head, ...varint(body.length), ...body])
}

export interface MqttOpts {
  url: string
  /** Published (retained, empty or not) by the broker if this client drops without saying goodbye. */
  will?: { topic: string; payload: Uint8Array; retain: boolean }
  onMessage(topic: string, payload: Uint8Array): void
  onUp?(): void
  onDown?(): void
}

/** A topic bus (MQTT broker or Nostr relay): what the party finder needs from either. */
export interface Bus {
  up: boolean
  subscribe(topic: string): void
  unsubscribe(topic: string): void
  publish(topic: string, payload: Uint8Array, retain?: boolean): boolean
  close(): void
}

export class Mqtt implements Bus {
  private ws: WebSocket | null = null
  private buf = new Uint8Array(0)
  private subs = new Set<string>()
  private pid = 1
  private ping = 0
  private retry = 0
  private closed = false
  up = false

  constructor(private o: MqttOpts) { this.open() }

  private open(): void {
    if (this.closed) return
    let ws: WebSocket
    try { ws = new WebSocket(this.o.url, 'mqtt') } catch { this.later(); return }
    ws.binaryType = 'arraybuffer'
    this.ws = ws
    ws.onopen = () => {
      const id = 'dbu' + Math.random().toString(36).slice(2, 12)
      const w = this.o.will
      const flags = 0x02 | (w ? 0x04 | (w.retain ? 0x20 : 0) : 0)
      const body = [...str('MQTT'), 4, flags, 0, 30, ...str(id)]
      if (w) body.push(...str(w.topic), ...str(w.payload))
      ws.send(packet(0x10, body))
    }
    ws.onmessage = (e) => this.feed(new Uint8Array(e.data as ArrayBuffer))
    ws.onclose = ws.onerror = () => {
      if (this.ws !== ws) return
      this.ws = null
      clearInterval(this.ping)
      if (this.up) { this.up = false; this.o.onDown?.() }
      this.later()
    }
  }

  private later(): void {
    if (this.closed) return
    const wait = Math.min(15000, 800 * 2 ** this.retry++)
    setTimeout(() => this.open(), wait)
  }

  private feed(chunk: Uint8Array): void {
    const b = new Uint8Array(this.buf.length + chunk.length)
    b.set(this.buf); b.set(chunk, this.buf.length)
    let at = 0
    for (;;) {
      if (b.length - at < 2) break
      let len = 0, mul = 1, i = at + 1, ok = false
      for (; i < b.length && i < at + 5; i++) { len += (b[i] & 127) * mul; mul *= 128; if (!(b[i] & 128)) { ok = true; i++; break } }
      if (!ok || i + len > b.length) break
      this.packet(b[at], b.subarray(i, i + len))
      at = i + len
    }
    this.buf = b.slice(at)
  }

  private packet(head: number, body: Uint8Array): void {
    const type = head >> 4
    if (type === 2) { // CONNACK
      if (body[1] !== 0) return
      this.up = true; this.retry = 0
      clearInterval(this.ping)
      this.ping = window.setInterval(() => this.send(new Uint8Array([0xc0, 0])), 20000)
      for (const t of this.subs) this.sendSub(t)
      this.o.onUp?.()
    } else if (type === 3) { // PUBLISH
      const tl = (body[0] << 8) | body[1]
      const topic = dec.decode(body.subarray(2, 2 + tl))
      const q = (head >> 1) & 3
      this.o.onMessage(topic, body.slice(2 + tl + (q ? 2 : 0)))
    }
  }

  private send(p: Uint8Array<ArrayBuffer>): boolean {
    if (!this.ws || this.ws.readyState !== 1) return false
    this.ws.send(p)
    return true
  }
  private sendSub(t: string): void {
    const id = this.pid = (this.pid % 65535) + 1
    this.send(packet(0x82, [id >> 8, id & 255, ...str(t), 0]))
  }

  subscribe(topic: string): void {
    this.subs.add(topic)
    if (this.up) this.sendSub(topic)
  }
  unsubscribe(topic: string): void {
    if (!this.subs.delete(topic) || !this.up) return
    const id = this.pid = (this.pid % 65535) + 1
    this.send(packet(0xa2, [id >> 8, id & 255, ...str(topic)]))
  }
  /** QoS 0. An empty retained payload clears what the topic kept. */
  publish(topic: string, payload: Uint8Array, retain = false): boolean {
    return this.up && this.send(packet(0x30 | (retain ? 1 : 0), [...str(topic), ...payload]))
  }
  close(): void {
    this.closed = true
    clearInterval(this.ping)
    if (this.ws) { try { this.send(new Uint8Array([0xe0, 0])); this.ws.close() } catch { /* gone */ } }
    this.ws = null
    this.up = false
  }
}
