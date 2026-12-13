// Dev only (?relay=dev): the party finder's notes over the Vite dev server's own socket (vite.config.ts relays them to
// every page) — tests of the LAN party without the public brokers and relays.
import type { Bus } from './mqtt'

const b64 = (b: Uint8Array) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s) }
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
const match = (sub: string, t: string) => sub === t || (sub.endsWith('/+') && t.startsWith(sub.slice(0, -1)) && !t.slice(sub.length - 1).includes('/'))

export const devBusOk = () => !!import.meta.hot

export class DevBus implements Bus {
  up = false
  private subs = new Set<string>()
  private self = Math.random().toString(36).slice(2)
  constructor(private o: { onMessage(topic: string, payload: Uint8Array): void; onUp?(): void }) {
    const hot = import.meta.hot
    if (!hot) return
    hot.on('dbu:bus', (d: { topic: string; p: string; from: string }) => {
      if (d.from === this.self) return
      for (const s of this.subs) if (match(s, d.topic)) { this.o.onMessage(d.topic, unb64(d.p)); return }
    })
    setTimeout(() => { this.up = true; this.o.onUp?.() }, 0)
  }
  subscribe(topic: string): void { this.subs.add(topic) }
  unsubscribe(topic: string): void { this.subs.delete(topic) }
  publish(topic: string, payload: Uint8Array): boolean {
    import.meta.hot?.send('dbu:bus', { topic, p: b64(payload), from: this.self })
    return !!import.meta.hot
  }
  close(): void { this.up = false; this.subs.clear() }
}
