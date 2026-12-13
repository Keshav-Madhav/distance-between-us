// One WebRTC link between two machines: a reliable ordered channel (lobby, events, results) and an unreliable
// unordered one (craft states — a late state is worthless, a fresh one replaces it). On the same Wi-Fi the link goes
// machine to machine directly; across networks STUN finds a way through most routers.
import { STUN } from './lanid'

/** The offer/answer after ICE gathering finishes (or ~2.5 s): one signal each way, no trickle. */
async function gathered(pc: RTCPeerConnection): Promise<string> {
  if (pc.iceGatheringState !== 'complete') {
    await new Promise<void>((r) => {
      const t = setTimeout(r, 2500)
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { clearTimeout(t); r() } })
    })
  }
  return JSON.stringify(pc.localDescription)
}

export class Peer {
  readonly pc: RTCPeerConnection
  readonly ctl: RTCDataChannel
  readonly st: RTCDataChannel
  open = false
  onOpen: () => void = () => {}
  onClose: () => void = () => {}
  onCtl: (msg: unknown) => void = () => {}
  onState: (data: ArrayBuffer) => void = () => {}
  private closed = false

  constructor(readonly id: string) {
    this.pc = new RTCPeerConnection({ iceServers: STUN })
    // (Negotiated channels: both ends make them by id — no waiting for the other side to announce them.)
    this.ctl = this.pc.createDataChannel('ctl', { negotiated: true, id: 0, ordered: true })
    this.st = this.pc.createDataChannel('st', { negotiated: true, id: 1, ordered: false, maxRetransmits: 0 })
    this.st.binaryType = 'arraybuffer'
    this.ctl.onopen = () => { if (!this.open) { this.open = true; this.onOpen() } }
    this.ctl.onmessage = (e) => { try { this.onCtl(JSON.parse(e.data as string)) } catch { /* not ours */ } }
    this.st.onmessage = (e) => this.onState(e.data as ArrayBuffer)
    this.ctl.onclose = () => this.close()
    this.pc.onconnectionstatechange = () => {
      const s = this.pc.connectionState
      if (s === 'failed' || s === 'closed') this.close()
    }
  }

  async offer(): Promise<string> {
    await this.pc.setLocalDescription(await this.pc.createOffer())
    return gathered(this.pc)
  }
  async answer(offer: string): Promise<string> {
    await this.pc.setRemoteDescription(JSON.parse(offer) as RTCSessionDescriptionInit)
    await this.pc.setLocalDescription(await this.pc.createAnswer())
    return gathered(this.pc)
  }
  async accept(answer: string): Promise<void> {
    await this.pc.setRemoteDescription(JSON.parse(answer) as RTCSessionDescriptionInit)
  }

  send(msg: unknown): void {
    if (this.ctl.readyState === 'open') this.ctl.send(JSON.stringify(msg))
  }
  /** Dropped (not queued) when the link is backed up: the next state supersedes it anyway. */
  sendState(data: ArrayBuffer | Uint8Array): void {
    if (this.st.readyState === 'open' && this.st.bufferedAmount < 64 * 1024) this.st.send(data as ArrayBuffer)
  }
  close(): void {
    if (this.closed) return
    this.closed = true
    this.open = false
    try { this.pc.close() } catch { /* closed */ }
    this.onClose()
  }
}
