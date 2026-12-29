// LAN party on the menu (the user's pick, 2026-12-13: B, the starting grid): a PARTY button in the top bar, a card
// that pops up when someone on the same network hosts, a finder drawer, and — in a party — the starting grid in the
// right panel (players in their staggered slots, AI and open slots after them) with the rules folded into one line.
import type { Note } from './net/finder'
import type { Lobby, Rules } from './net/party'

// (No orange: it is the interface's accent and "you" — a host in it read as the accent: the UI critic, round 2.)
export const PARTY_COLS = ['#3fd0ff', '#b6ff3a', '#c77dff', '#ffd23f', '#ff4d8d', '#4dffd2', '#7aa8ff', '#f4ece4', '#e6ff6b', '#ff7ad9', '#62f0a8', '#a0ffe9', '#d9b3ff', '#ffe9a0', '#9df2ff', '#ff9ec4']
export const partyColor = (slot: number) => PARTY_COLS[slot % PARTY_COLS.length]

/** The evening so far, one line that fits any party size: "TONIGHT · 2 RACES · MAYA LEADS" (or "… · MAYA AND KESHAV TIED"). */
export function tonight(L: Lobby): string {
  const P = L.points
  if (!P || !L.raced) return ''
  const ms = L.members.filter((m) => P[m.id]).sort((a, b) => (P[b.id] ?? 0) - (P[a.id] ?? 0))
  if (!ms.length) return ''
  const top = P[ms[0].id], tied = ms.filter((m) => P[m.id] === top)
  const nm = (m: { name: string; slot: number }) => `<b style="color:${partyColor(m.slot)}">${esc(m.name)}</b>`
  const who = tied.length === 1 ? `${nm(ms[0])} LEADS` : tied.length === 2 ? `${nm(tied[0])} AND ${nm(tied[1])} TIED` : `${tied.length} TIED`
  return `<span>TONIGHT · ${L.raced} RACE${L.raced === 1 ? '' : 'S'} ·</span> ${who}`
}

const CSS = `
#pt-btn { position: relative; }
#pt-btn.live { border-color: var(--hot); color: #fff; background: rgba(255,106,26,0.18); }
#pt-btn i { display: none; min-width: 16px; margin-left: 8px; padding: 1px 4px; background: var(--hot); color: #1b0f08; font-style: normal; font-weight: 700; letter-spacing: 0; }
#pt-btn.live i { display: inline-block; }
#pt-card { position: absolute; left: 616px; top: 84px; transform: translate(-50%, -8px); opacity: 0; pointer-events: none; transition: opacity .25s, transform .25s; width: 452px; box-sizing: border-box; display: grid; grid-template-columns: 12px 1fr; align-items: center; gap: 4px 12px; padding: 12px 14px; background: rgba(8,5,4,0.86); border: 1px solid var(--line); border-left: 3px solid var(--hot); z-index: 30; }
#pt-card.on { opacity: 1; transform: translate(-50%, 0); pointer-events: auto; }
#pt-card .pulse { width: 9px; height: 9px; border-radius: 50%; background: var(--hot); box-shadow: 0 0 0 4px rgba(255,106,26,0.25), 0 0 14px var(--hot); animation: ptpulse 1.6s ease-in-out infinite; }
@keyframes ptpulse { 50% { box-shadow: 0 0 0 7px rgba(255,106,26,0.08), 0 0 18px var(--hot); } }
#pt-card .warn { align-self: start; margin-top: 3px; width: 9px; height: 9px; border-radius: 50%; background: #ffc24a; box-shadow: 0 0 10px rgba(255,194,74,0.6); }
#pt-card b { font-size: 12.5px; letter-spacing: 0.16em; } #pt-card span { font-size: 10px; letter-spacing: 0.14em; opacity: 0.7; }
#pt-card .bt, #pt-drawer .bt { grid-column: 2; display: flex; align-items: center; gap: 6px; margin-top: 8px; }
#pt-card button, #pt-drawer button, #pt-grid-box button { height: 30px; min-height: 0; padding: 0 14px; font-size: 10.5px; margin: 0; letter-spacing: 0.2em; }
#pt-card .x { margin-left: auto; }
.pt-go { background: var(--hot) !important; color: #1b0f08 !important; font-weight: 700; border-color: var(--hot) !important; }
#pt-drawer { position: absolute; top: 72px; right: 32px; width: 384px; z-index: 31; padding: 14px 16px; background: rgb(14,10,8); border: 1px solid var(--line); display: none; flex-direction: column; gap: 8px; }
#pt-drawer.on { display: flex; }
#pt-drawer .row { display: flex; justify-content: space-between; align-items: center; gap: 10px; padding: 8px 10px; background: rgba(255,255,255,0.04); font-size: 12px; letter-spacing: 0.14em; }
#pt-drawer .row small { display: block; font-size: 9.5px; opacity: 0.65; margin-top: 3px; }
#pt-drawer .msg { font-size: 11px; letter-spacing: 0.14em; opacity: 0.7; line-height: 1.6; }
#pt-drawer .err { color: #ff8a6a; }
#pt-grid-box { display: none; }
#title.inparty #pt-grid-box { display: block; }
/* (In a party the side panel shows on every tab: the grid, the rules — FREE ROAM and HUNT had no roster at all.) */
#title.inparty .howpanel { display: flex !important; }
#title.inparty .hunt-only.huntinfo:not(.pt-dog) { display: none !important; }
.pt-dog { display: none !important; }
#title.inparty.hunt .pt-dog { display: block !important; }
#pt-btn.near i { min-width: 8px; width: 8px; height: 8px; padding: 0; border-radius: 50%; font-size: 0; vertical-align: middle; animation: ptpulse 1.6s ease-in-out infinite; }
.pt-slot .tg { position: absolute; right: 6px; bottom: 5px; font-size: 8.5px; letter-spacing: 0.16em; font-weight: 700; font-style: normal; color: #7dff9a; background: rgba(125,255,154,0.13); padding: 1px 5px; }
.pt-slot .tg.no { color: #ffc24a; background: rgba(255,194,74,0.14); }
.pt-slot .tg.race { color: #ffb070; background: rgba(255,176,112,0.12); }
.pt-slot .hst.you { color: #f4ece4; opacity: 0.6; }
.pt-slot .hst { margin-left: 6px; font-size: 8.5px; letter-spacing: 0.18em; color: var(--hot); font-weight: 700; vertical-align: 1px; }
.pt-rule.off { opacity: 0.35; pointer-events: none; }
.pt-rule.hint { display: block; font-size: 9.5px; letter-spacing: 0.12em; opacity: 0.6; line-height: 1.5; margin-top: 2px; }
.pt-searching::before { content: ''; display: inline-block; width: 7px; height: 7px; margin-right: 8px; border-radius: 50%; background: var(--hot); animation: ptpulse 1.6s ease-in-out infinite; vertical-align: 1px; }
#title.inparty .rivals-only, #title.inparty #submodes [data-sub=trial] { display: none !important; }
#title.party-guest #worlds, #title.party-guest #wbanner, #title.party-guest #courses, #title.party-guest .tabs, #title.party-guest #submodes { pointer-events: none; opacity: 0.55; }
#title.party-guest .menu .sec:first-child::after { content: '  ·  HOST PICKS'; color: var(--hot); opacity: 1; }
.pt-head { display: flex; justify-content: space-between; align-items: center; margin: 12px 0 7px; }
.pt-head .sec { margin: 0 !important; }
.pt-head button { height: 24px !important; padding: 0 10px !important; font-size: 9.5px !important; }
.pt-grid { display: grid; grid-template-columns: 1fr 1fr; column-gap: 12px; row-gap: 6px; padding: 8px 8px 30px; background: rgba(8,5,4,0.5); max-height: 262px; overflow-y: auto; scrollbar-width: none; }
.pt-slot { position: relative; height: 44px; border: 1px solid rgba(255,255,255,0.16); border-top: 3px solid var(--c, rgba(255,255,255,0.2)); padding: 5px 8px; box-sizing: border-box; background: rgba(255,255,255,0.03); }
.pt-slot:nth-child(even) { transform: translateY(22px); }
.pt-slot .k { position: absolute; right: 7px; top: 5px; font-size: 9px; opacity: 0.5; letter-spacing: 0.1em; }
.pt-slot b { display: flex; align-items: baseline; font-size: 12px; letter-spacing: 0.14em; white-space: nowrap; max-width: calc(100% - 44px); }
.pt-slot b .nm { min-width: 0; overflow: hidden; text-overflow: ellipsis; } .pt-slot b .hst { flex: none; } /* (the name gives way, not the HOST tag: "MACHOST HO…" on the VM test) */
.pt-slot small { display: block; max-width: calc(100% - 76px); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; font-size: 9px; letter-spacing: 0.16em; opacity: 0.65; }
.pt-slot.open small, .pt-slot.ai small { max-width: none; }
.pt-slot .lt { position: absolute; right: 8px; bottom: 7px; width: 8px; height: 8px; border-radius: 50%; background: #7dff9a; box-shadow: 0 0 8px #7dff9a; }
.pt-slot .lt.no { background: #555; box-shadow: none; }
.pt-slot.open { border-style: dashed; border-top-width: 1px; opacity: 0.45; }
.pt-slot.ai { opacity: 0.6; }
.pt-slot.me { background: rgba(255,106,26,0.13); box-shadow: inset 0 0 0 1px rgba(255,106,26,0.55); cursor: text; } /* (yours, outlined in the accent like your row on the board: a YOU tag didn't fit beside HOST) */
.pt-slot input { width: 110px; background: rgba(0,0,0,0.5); border: 1px solid var(--hot); color: var(--ink); font: inherit; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; padding: 1px 4px; }
.pt-sum { margin-top: 8px; display: flex; justify-content: space-between; align-items: center; font-size: 10px; letter-spacing: 0.2em; opacity: 0.85; }
.pt-rules { display: none; flex-direction: column; gap: 4px; margin-top: 8px; }
.pt-rules.on { display: flex; }
.pt-rule { display: grid; grid-template-columns: 88px 1fr; align-items: center; gap: 10px; font-size: 10px; letter-spacing: 0.2em; }
.pt-rule > span { opacity: 0.65; }
.pt-seg { display: flex; background: rgba(8,5,4,0.5); }
.pt-seg button { flex: 1; height: 26px !important; padding: 0 2px !important; border: 0 !important; background: transparent; font-size: 10.5px !important; letter-spacing: 0.12em !important; }
.pt-seg button.on { background: var(--hot); color: #1b0f08; font-weight: 700; }
#title.party-guest .pt-seg { pointer-events: none; }
/* A friend's tag: their own colour on a plate (white with a glow, it vanished on a white hull, and the rivals were the
   coloured ones — the UI critic, round 2); chat a bubble above it. */
#tags .tag.pilot span { font-weight: 700; font-size: 10px; color: var(--c); background: rgba(8,5,4,0.72); padding: 2px 7px; text-shadow: none; }
#tags .tag em { display: none; }
#tags .tag.down span { color: #9a918a; } #tags .tag.down i { border-top-color: #6d6560; filter: none; }
#tags .tag.chat em { display: table; margin: 0 auto 4px; padding: 3px 9px; font-style: normal; font-size: 15px; font-weight: 800; letter-spacing: 0.14em; color: #0b0d10; background: var(--c); animation: ptchat 0.25s ease-out; }
@keyframes ptchat { from { transform: scale(0.6); opacity: 0; } }
.pt-rules.on ~ .pt-grid, #pt-grid-box.rules .pt-grid, #pt-grid-box.rules .pt-session { display: none; }
.pt-roster { display: none; padding: 8px 10px; background: rgba(8,5,4,0.5); font-size: 10px; letter-spacing: 0.18em; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#pt-grid-box.rules .pt-roster { display: block; }
body.party-guest-run #b-again, body.party-guest-run #b-next, body.party-guest-run #p-restart { display: none; }
body.party-guest-run #over .btns { display: flex; justify-content: center; align-items: center; gap: 16px; }
body.party-guest-run #over .btns::before { content: attr(data-host) ' PICKS WHAT’S NEXT'; font-size: 11px; letter-spacing: 0.22em; opacity: 0.75; }
#stand > div.pilot span:first-child { color: var(--c); font-weight: 700; }
.pt-session { display: flex; flex-wrap: wrap; gap: 4px 12px; margin: -2px 0 7px; font-size: 9.5px; letter-spacing: 0.16em; font-weight: 700; }
.pt-showas { display: flex; align-items: center; gap: 8px; }
.pt-showas b { color: var(--hot); letter-spacing: 0.14em; }
.pt-showas button { height: 22px !important; padding: 0 8px !important; font-size: 9px !important; margin-left: auto !important; }
.pt-showas input { width: 110px; background: rgba(0,0,0,0.5); border: 1px solid var(--hot); color: var(--ink); font: inherit; font-size: 12px; letter-spacing: 0.14em; text-transform: uppercase; padding: 1px 4px; }
.pt-session span { opacity: 0.55; font-weight: 400; }
#start small.pt { display: block; font-size: 10px; letter-spacing: 0.2em; font-weight: 400; margin-top: 6px; opacity: 0.85; }
`

export const AI_COUNTS = [0, 2, 4, -1] as const // (−1: fill the grid)
export const AI_LEVELS = [-0.7, 0, 1, 2.2] as const
export const MAXES = [4, 8, 16, 32, 64] as const

export interface PartyView {
  role: 'none' | 'host' | 'guest'
  me: string
  /** The name friends see. */
  name: string
  /** A join under way, or failed: whose party. */
  joining: { id: string; name: string; failed: boolean } | null
  lobby: Lobby | null
  notes: Note[]
  links: number
  error: string
  looking: boolean
  /** The grid's size for this course (racers it holds). */
  field: number
  aiNames: string[]
  shipName(n: number): string
  courseName(id: string): string
}
export interface PartyActions {
  host(): void
  join(id: string): void
  leave(): void
  rules(patch: Partial<Rules>): void
  rename(name: string): void
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
const modeName = (m: string) => (m === 'hunt' ? 'DOGFIGHT' : m === 'free' ? 'FREE ROAM' : m === 'duel' ? 'DUEL' : 'RACE')

export class PartyUI {
  private btn: HTMLButtonElement
  private card: HTMLElement
  private drawer: HTMLElement
  private box: HTMLElement
  private dismissed = new Set<string>()
  private cardFor = ''
  private rulesOpen = false
  private editing = false
  private v: PartyView | null = null

  constructor(private a: PartyActions) {
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st)
    const title = document.getElementById('title')!
    this.btn = document.createElement('button')
    this.btn.id = 'pt-btn'; this.btn.innerHTML = 'PARTY<i></i>'; this.btn.setAttribute('aria-label', 'LAN party')
    title.querySelector('.topbtns')!.prepend(this.btn)
    this.card = document.createElement('div'); this.card.id = 'pt-card'; this.card.setAttribute('role', 'status')
    this.drawer = document.createElement('aside'); this.drawer.id = 'pt-drawer'; this.drawer.setAttribute('aria-label', 'LAN party')
    this.box = document.createElement('div'); this.box.id = 'pt-grid-box'
    title.append(this.card, this.drawer)
    title.querySelector('.howpanel')!.appendChild(this.box)
    const dog = document.createElement('div')
    dog.className = 'hunt-only huntinfo pt-dog'
    dog.innerHTML = '<b>HOW THE DOGFIGHT PLAYS</b><dl><dt>GUNS</dt><dd>Mouse or J. About 25 hits bring a craft down; the gun overheats after 3 s.</dd><dt>MISSILES</dt><dd>Hold F with a pilot in the box to lock, release to fire. Three bring one down.</dd><dt>DOWN</dt><dd>Back in the air in 3 s, with a moment\'s grace.</dd><dt>WIN</dt><dd>First to the host\'s kill count.</dd></dl>'
    title.querySelector('.menu .hunt-only.huntinfo')?.after(dog)
    this.btn.onclick = () => { this.drawer.classList.toggle('on'); this.render() }
    this.card.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button'); if (!b) return
      // (Waved off: that party's own card doesn't pop straight back.)
      if (b.dataset.cancel) { this.dismissed.add(b.dataset.cancel); a.leave(); this.card.classList.remove('on'); return }
      if (b.dataset.j) a.join(b.dataset.j)
      else if (b.dataset.h) a.host()
      else this.dismissed.add(this.cardFor)
      this.card.classList.remove('on')
    }
    this.drawer.onclick = (e) => {
      const b = (e.target as HTMLElement).closest('button'); if (!b) return
      if (b.dataset.j) { a.join(b.dataset.j); this.drawer.classList.remove('on') }
      else if (b.dataset.h) { a.host(); this.drawer.classList.remove('on') }
      else if (b.dataset.close) this.drawer.classList.remove('on')
      else if (b.dataset.rename) { const sp = this.drawer.querySelector('.pt-myname'); if (sp && !this.editing) this.editName(sp as HTMLElement) }
    }
    this.box.onclick = (e) => {
      const t = e.target as HTMLElement
      const b = t.closest('button')
      if (b?.dataset.leave) { a.leave(); return }
      if (b?.dataset.rules) { this.rulesOpen = !this.rulesOpen; this.render(); return }
      if (b?.dataset.k) {
        const k = b.dataset.k as keyof Rules, val = b.dataset.v!
        a.rules({ [k]: k === 'contact' || k === 'assist' ? val : +val } as Partial<Rules>)
        return
      }
      const me = t.closest('.pt-slot.me')
      if (me && !this.editing) this.editName(me as HTMLElement)
    }
  }

  /** The finder drawer is open (the title's 3D name steps back). */
  get drawerOpen(): boolean { return this.drawer.classList.contains('on') }

  private editName(slot: HTMLElement): void {
    this.editing = true
    const b = slot.querySelector('b')!
    const inp = document.createElement('input')
    inp.maxLength = 12; inp.value = (b.querySelector('.nm') ?? b).textContent ?? ''
    b.replaceWith(inp); inp.focus(); inp.select()
    const done = (save: boolean) => {
      if (!this.editing) return
      this.editing = false
      const n = inp.value.trim().toUpperCase().replace(/[^A-Z0-9 _-]/g, '').slice(0, 12)
      if (save && n) this.a.rename(n)
      this.render()
    }
    inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') done(true); else if (e.key === 'Escape') done(false) }
    inp.onblur = () => done(true)
  }

  /** A one-line notice in the card's place (the host left, the party was full…), dismissed by OK. */
  notice(msg: string): void {
    this.cardFor = '!notice'
    this.card.innerHTML = `<i class="pulse"></i><div><b>${esc(msg.toUpperCase())}</b></div><div class="bt"><button class="x" aria-label="OK">OK</button></div>`
    this.card.classList.add('on')
    setTimeout(() => { if (this.cardFor === '!notice') this.card.classList.remove('on') }, 8000)
  }

  /** Redraw from the party's state (on every change — cheap: a few dozen elements). */
  update(v: PartyView): void {
    // (Only on a real change: rebuilt every tick, a button could be swapped out between press and release.)
    const sig = JSON.stringify([v.role, v.lobby, v.notes.map((n) => [n.id, n.name, n.course, n.players, n.state]), v.links > 0, v.error, v.looking, v.field, v.joining, v.name])
    this.v = v
    if (sig === this.sig) return
    this.sig = sig
    this.render()
  }
  private sig = ''

  private render(): void {
    const v = this.v
    if (!v) return
    const title = document.getElementById('title')!
    const L = v.lobby
    title.classList.toggle('inparty', !!L)
    title.classList.toggle('party-guest', v.role === 'guest' && !!L)
    this.btn.classList.toggle('live', !!L || v.notes.length > 0)
    // (A number is the party's size; a pulsing dot, a party found nearby — one badge meant both.)
    this.btn.classList.toggle('near', !L && v.notes.length > 0)
    this.btn.querySelector('i')!.textContent = L ? String(L.members.length) : '•'
    // The card: the newest party on this network that I'm not in and haven't waved away.
    const n = !L ? v.notes.find((x) => !this.dismissed.has(x.id) && x.state === 'lobby') : undefined
    const J = !L ? v.joining : null
    if (J) {
      // Joining: say so (and, failed, why it may be — and what to try).
      const key = '!join' + J.id + J.failed
      if (this.cardFor !== key || !this.card.classList.contains('on')) {
        this.cardFor = key
        this.card.innerHTML = J.failed
          ? `<i class="warn"></i><div><b>COULDN’T REACH ${esc(J.name)}</b><br><span>SOME WI-FI (SCHOOL, OFFICE, HOTEL) KEEPS DEVICES APART.<br>TRY HOME WI-FI OR A PHONE HOTSPOT.</span></div><div class="bt"><button class="pt-go" data-j="${esc(J.id)}">TRY AGAIN</button><button data-cancel="${esc(J.id)}">✕</button></div>`
          : `<i class="pulse"></i><div><b>JOINING ${esc(J.name)}’S PARTY…</b><br><span>CONNECTING ACROSS YOUR WI-FI</span></div><div class="bt"><button data-cancel="${esc(J.id)}">CANCEL</button></div>`
        this.card.classList.add('on')
      }
    } else if (n) {
      if (this.cardFor === '!notice' && this.card.classList.contains('on')) { /* the notice first */ }
      else if (this.cardFor !== n.id || !this.card.classList.contains('on')) {
        this.cardFor = n.id
        this.card.innerHTML = `<i class="pulse"></i><div><b>${esc(n.name)} IS HOSTING A PARTY</b><br><span>${esc(modeName(n.mode))} · ${esc(v.courseName(n.course))} · ${n.players} PLAYER${n.players === 1 ? '' : 'S'} · ON YOUR WI-FI</span></div><div class="bt"><button class="pt-go" data-j="${esc(n.id)}">JOIN</button><button data-h="1">HOST MY OWN</button><button class="x" aria-label="Dismiss">✕</button></div>`
        this.card.classList.add('on')
      }
    } else if (this.cardFor !== '!notice') this.card.classList.remove('on')
    // The drawer: parties here, or host one.
    if (this.drawer.classList.contains('on') && !this.editing) {
      let h = `<div class="pt-head" style="margin-top:0"><span class="sec">Parties on your network</span><button data-close="1">✕</button></div>`
      if (L) h += `<div class="msg">You're in ${esc(L.members.find((m) => m.host)?.name ?? '')}'s party — ${L.members.length} player${L.members.length === 1 ? '' : 's'}. It's on the right.<br/>Quick chat any time: 1 GG · 2 NICE ONE · 3 WAIT UP · 4 CATCH ME.</div>`
      else {
        for (const x of v.notes) h += `<div class="row"><div>${esc(x.name)}<small>${esc(modeName(x.mode))} · ${esc(v.courseName(x.course))} · ${x.players}/${x.max}${x.state === 'racing' ? ' · IN PLAY' : ''}</small></div><button class="pt-go" data-j="${esc(x.id)}">JOIN</button></div>`
        if (!v.notes.length) h += `<div class="msg${v.looking || !v.links ? ' pt-searching' : ''}">${v.looking || !v.links ? 'Searching your Wi-Fi for parties…' : 'No one is hosting on this Wi-Fi yet. Host one and anyone on the same network sees it here, and joins with one click.'}</div>`
        // (Who you'll be to the others, before you host or join — the UI critic, round 2.)
        h += `<div class="msg pt-showas">Friends see you as <span class="pt-myname"><b>${esc(v.name)}</b></span><button data-rename="1">CHANGE</button></div>`
        h += `<div class="bt" style="grid-column:auto"><button class="pt-go" data-h="1">HOST A PARTY</button></div>`
      }
      if (v.error) h += `<div class="msg err">${esc(v.error)}</div>`
      this.drawer.innerHTML = h
    }
    // The grid.
    if (!L) { this.box.innerHTML = ''; return }
    if (this.editing) return
    const R = L.rules
    const aiN = L.grid.length ? L.grid.filter((g) => g.startsWith('ai:')).length : Math.max(0, Math.min(R.ai < 0 ? v.field - L.members.length : R.ai, v.field - L.members.length))
    const slots: string[] = []
    // (Grid positions only mean something on a grid: free roam and the dogfight have none — the UI critic.)
    const gridded = L.mode === 'race' || L.mode === 'duel'
    L.members.forEach((m, i) => {
      const mine = m.id === v.me
      const st = L.state === 'racing' && L.grid.includes(m.id) ? '<i class="tg race">IN PLAY</i>' : m.host ? '' : m.ready ? '<i class="tg">READY</i>' : '<i class="tg no">NOT READY</i>'
      const pts = L.points?.[m.id]
      slots.push(`<div class="pt-slot${mine ? ' me' : ''}" style="--c:${partyColor(m.slot)}" ${mine ? 'title="Click to rename"' : ''}><span class="k">${pts ? pts + ' PTS' : gridded ? 'P' + (i + 1) : ''}</span><b><span class="nm">${esc(m.name)}</span>${m.host ? '<span class="hst">HOST</span>' : ''}</b><small>${esc(v.shipName(m.ship))}${!mine && m.ping && m.ping > 80 ? ` · ${Math.round(m.ping)} MS` : ''}</small>${st}</div>`)
    })
    const racing = L.mode === 'race'
    for (let i = 0; i < (racing ? aiN : 0); i++) slots.push(`<div class="pt-slot ai"><span class="k">P${slots.length + 1}</span><b>AI · ${esc(v.aiNames[i] ?? 'RIVAL')}</b><small>${['EASY', 'NORMAL', 'HARD', 'ELITE'][Math.max(0, AI_LEVELS.indexOf(R.aiLevel as typeof AI_LEVELS[number]))]}</small></div>`)
    const open = Math.max(0, Math.min(v.field, R.max) - slots.length)
    for (let i = 0; i < Math.min(open, slots.length % 2 ? 3 : 2); i++) slots.push(`<div class="pt-slot open"><span class="k">${gridded ? 'P' + (slots.length + 1) : ''}</span><b>OPEN</b></div>`)
    const seg = (k: keyof Rules, opts: readonly (string | number)[], labels: string[]) => `<div class="pt-seg">${opts.map((o, i) => `<button data-k="${k}" data-v="${o}" class="${R[k] === o ? 'on' : ''}">${labels[i]}</button>`).join('')}</div>`
    const lv = ['EASY', 'NORMAL', 'HARD', 'ELITE'][Math.max(0, AI_LEVELS.indexOf(R.aiLevel as typeof AI_LEVELS[number]))]
    // (Open, the rules fold the grid to a line: under it the panel ran into the ship picker's ▶ and PAINT — the UI critic.)
    this.box.classList.toggle('rules', this.rulesOpen)
    const head = L.mode === 'race' || L.mode === 'duel' ? 'Starting grid' : L.mode === 'hunt' ? 'Dogfight pilots' : 'Flying together'
    this.box.innerHTML = `<div class="pt-head"><span class="sec">${head} · ${L.members.length} / ${R.max}</span><button data-leave="1">${v.role === 'host' ? 'END PARTY' : 'LEAVE'}</button></div>
      ${tonight(L) ? `<div class="pt-session">${tonight(L)}</div>` : ''}
      <div class="pt-grid">${slots.join('')}</div>
      <div class="pt-roster">${L.members.map((m) => `<span style="color:${partyColor(m.slot)}">${esc(m.name)}</span>`).join(' · ')}${racing && aiN ? ` · ${aiN} RIVAL${aiN === 1 ? '' : 'S'}` : ''}${(() => { const n = L.members.filter((m) => !m.host && !m.ready).length; return n ? ` · <span style="color:#ffc24a">${n} NOT READY</span>` : '' })()}</div>
      <div class="pt-sum"><span>${this.rulesOpen ? (v.role === 'host' ? 'YOUR RULES' : 'THE HOST’S RULES') : L.mode === 'hunt' ? `DOGFIGHT · FIRST TO ${R.frags}` : L.mode === 'free' ? `FREE ROAM` : `${R.contact === 'bump' ? 'CONTACT ON' : 'NO CONTACT'} · ${R.ai === 0 ? 'NO RIVALS' : R.ai < 0 ? 'RIVALS FILL' : R.ai + ' RIVALS'}${R.ai !== 0 ? ' · ' + lv : ''}`}</span><button data-rules="1">${this.rulesOpen ? 'DONE' : 'RULES'}</button></div>
      <div class="pt-rules${this.rulesOpen ? ' on' : ''}">
        ${racing || L.mode === 'duel' ? `<div class="pt-rule"><span>CONTACT</span>${seg('contact', ['bump', 'ghost'], ['ON · BUMP', 'OFF · GHOSTS'])}</div>
        <div class="pt-rule hint">${R.contact === 'bump' ? 'Players shove each other like the AI does — and can wreck.' : 'Players pass through each other; the AI still shoves.'}</div>` : ''}
        ${racing ? `<div class="pt-rule"><span>RIVALS</span>${seg('ai', AI_COUNTS, ['NONE', '2', '4', 'FILL GRID'])}</div>
        <div class="pt-rule${R.ai === 0 ? ' off' : ''}"><span>RIVAL LEVEL</span>${seg('aiLevel', AI_LEVELS, ['EASY', 'NORMAL', 'HARD', 'ELITE'])}</div>` : ''}
        ${L.mode === 'hunt' ? `<div class="pt-rule"><span>FIRST TO</span>${seg('frags', [5, 10, 20], ['5 KILLS', '10', '20'])}</div>` : ''}
        <div class="pt-rule"><span>MAX PLAYERS</span>${seg('max', MAXES, MAXES.map(String))}</div>
      </div>`
  }
}
