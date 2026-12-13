// Which network am I on? Machines on the same Wi-Fi / LAN leave through the same router, so the internet sees them
// at one public address. A free STUN server tells a page that address (WebRTC's own way of finding it); hashed, it
// names the party room nobody outside that network can guess or read — no codes to type. (Safari's WebRTC may not
// report it; a free what's-my-address service is the fallback.)

export const STUN: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]

function stunAddress(timeout = 4000): Promise<string | null> {
  return new Promise((resolve) => {
    let pc: RTCPeerConnection
    try { pc = new RTCPeerConnection({ iceServers: STUN }) } catch { resolve(null); return }
    let v6: string | null = null, done = false
    const finish = (ip: string | null) => { if (done) return; done = true; clearTimeout(t); try { pc.close() } catch { /* closed */ } ; resolve(ip) }
    const t = setTimeout(() => finish(v6), timeout)
    pc.onicecandidate = (e) => {
      const c = e.candidate
      if (!c) { finish(v6); return }
      if (c.type !== 'srflx') return
      const ip = c.address ?? c.candidate.split(' ')[4]
      if (!ip) return
      // IPv4 first: one address for the whole network. (IPv6 is per device — its /64 prefix is the network's.)
      if (ip.includes(':')) v6 ??= 'v6:' + ip.split(':').slice(0, 4).join(':')
      else finish(ip)
    }
    pc.createDataChannel('probe')
    pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => finish(null))
  })
}

async function echoAddress(): Promise<string | null> {
  try {
    const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' })
    const j = await r.json() as { ip?: string }
    return typeof j.ip === 'string' ? j.ip : null
  } catch { return null }
}

async function sha(s: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
}
const hex = (b: Uint8Array, n: number) => Array.from(b.subarray(0, n), (x) => x.toString(16).padStart(2, '0')).join('')

export interface Room {
  /** The broker topic prefix for this network (or invite code). */
  topic: string
  /** AES-GCM key: only machines that know the network's address (or the code) can read its notes. */
  key: CryptoKey
  /** 'lan' — found by address; 'code' — joined by an invite code. */
  kind: 'lan' | 'code'
}

async function roomOf(secret: string, kind: Room['kind']): Promise<Room> {
  const t = await sha('dbu-room:' + secret)
  const k = await sha('dbu-key:' + secret)
  const key = await crypto.subtle.importKey('raw', k as BufferSource, 'AES-GCM', false, ['encrypt', 'decrypt'])
  return { topic: 'dbu1/' + hex(t, 12), key, kind }
}

let lanP: Promise<Room | null> | null = null
/** This network's room (cached for the page). Null when no address could be found (offline). */
export function lanRoom(): Promise<Room | null> {
  return lanP ??= (async () => {
    const ip = (await stunAddress()) ?? (await echoAddress())
    return ip ? roomOf('lan:' + ip, 'lan') : null
  })()
}
/** A room by invite code (other networks): the same machinery, the code as the secret. */
export function codeRoom(code: string): Promise<Room> {
  return roomOf('code:' + code.trim().toUpperCase(), 'code')
}

export async function seal(room: Room, msg: unknown): Promise<Uint8Array> {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, room.key, new TextEncoder().encode(JSON.stringify(msg))))
  const out = new Uint8Array(12 + ct.length)
  out.set(iv); out.set(ct, 12)
  return out
}
export async function open<T>(room: Room, data: Uint8Array): Promise<T | null> {
  if (data.length < 13) return null
  try {
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: data.subarray(0, 12) as BufferSource }, room.key, data.subarray(12) as BufferSource)
    return JSON.parse(new TextDecoder().decode(pt)) as T
  } catch { return null }
}
