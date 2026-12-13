// Which network am I on? Machines on the same Wi-Fi / LAN leave through the same router, so the internet sees them
// at one public address. A free STUN server tells a page that address (WebRTC's own way of finding it); hashed, it
// names the party room nobody outside that network can guess or read — no codes to type. (Safari's WebRTC may not
// report it; a free what's-my-address service is the fallback.)

export const STUN: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]

/** Network addresses, as keys: the public IPv4 (one for every machine behind the router) and the IPv6 /64 prefix (the
 *  LAN's: each machine's own IPv6 address differs). STUN for ~2 s, and Cloudflare's trace page alongside — on some
 *  networks only one of them answers, and only over one of the two. */
function stunKeys(wait = 5000): Promise<string[]> {
  return new Promise((resolve) => {
    let pc: RTCPeerConnection
    try { pc = new RTCPeerConnection({ iceServers: STUN }) } catch { resolve([]); return }
    const keys = new Set<string>()
    let done = false
    const finish = () => { if (done) return; done = true; try { pc.close() } catch { /* closed */ } ; resolve([...keys]) }
    setTimeout(finish, wait)
    pc.onicecandidate = (e) => {
      const c = e.candidate
      if (!c) { finish(); return }
      if (c.type !== 'srflx') return
      const k = keyOf(c.address ?? c.candidate.split(' ')[4] ?? '')
      if (k && !keys.has(k)) {
        keys.add(k)
        // (Both kinds in: done. One in: a moment more for the other — a slow STUN reply took 3 s on one network.)
        if ([...keys].some((x) => x.startsWith('4:')) && [...keys].some((x) => x.startsWith('6:'))) finish()
        else if (keys.size === 1) setTimeout(finish, 1200)
      }
    }
    pc.createDataChannel('probe')
    pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(finish)
  })
}
function keyOf(ip: string): string | null {
  ip = ip.replace(/^\[|\]$/g, '')
  if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return '4:' + ip
  if (ip.includes(':')) {
    // (A /64 from a full or ::-shortened address.)
    const [head, tail] = ip.split('::')
    const h = head ? head.split(':') : [], t = tail !== undefined ? (tail ? tail.split(':') : []) : []
    const full = tail !== undefined ? [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t] : h
    return '6:' + full.slice(0, 4).map((x) => (parseInt(x || '0', 16) || 0).toString(16)).join(':')
  }
  return null
}
async function echoKey(): Promise<string | null> {
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 4500)
    const r = await fetch('https://www.cloudflare.com/cdn-cgi/trace', { cache: 'no-store', signal: ctl.signal })
    clearTimeout(t)
    const m = /(?:^|\n)ip=([^\n]+)/.exec(await r.text())
    return m ? keyOf(m[1].trim()) : null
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

let lanP: Promise<Room[]> | null = null
/** This network's rooms (one per address key found; cached for the page). Empty when offline. */
export function lanRooms(): Promise<Room[]> {
  return lanP ??= (async () => {
    const [st, ec] = await Promise.all([stunKeys(), echoKey()])
    const keys = new Set([...st, ...(ec ? [ec] : [])])
    // (Nothing found — offline, or both lookups timed out: not cached; the next call tries again.)
    if (!keys.size) lanP = null
    return Promise.all([...keys].map((k) => roomOf('lan' + k, 'lan')))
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
