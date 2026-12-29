// The other screens in the sharp menu's language (body.ui-k only — ?ui=old and ?ui=classic keep theirs; the tokens are
// src/titlemenu.ts's: strip colour, hairlines, the orange --go, Chakra Petch uppercase with tracking, the 3 px orange bar,
// 45°-cut corners on the one solid block and on sheets, sharp outlined square keycaps, square corners elsewhere, 13 px up).
//   PAUSE (in a run) — the status strip, RESUME (the only solid block, cut like START RACE) · RESTART · MENU, and under
//         them SETTINGS and REPLAY. The settings list no longer stacks under the buttons: SETTINGS opens it in the same
//         right-hand drawer the title's SETTINGS opens. Esc closes the drawer first, then resumes; REPLAY (T) resumes into
//         the instant replay.
//   RESULTS — the same card, a sheet: NEXT COURSE the cut orange block with its key, the rest outlined squares; YOU a tint
//         and a 3 px orange bar (one strong orange: the block); the key line as the menu's hints.
//   SETTINGS / WHAT'S NEW drawers — a 64 px header (the top strip's height), Esc · Close, the menu's labels, sharp toggles,
//         selects and sliders (a 1 px track, the value a 3 px orange bar).
// It holds no game state: main.ts wires SETTINGS / REPLAY (pauseSet, replay) and Esc.

const CSS = /* css */ `
body.ui-k { --kgo: #ff6a1a; --ktext: #f4efe8; --ksoft: rgba(244,239,232,.86); --kmuted: rgba(244,239,232,.72); --kfaint: rgba(244,239,232,.48);
  --khair: rgba(244,239,232,.16); --krow: rgba(244,239,232,.08); --kline: rgba(244,239,232,.32); --kpanel: rgb(13,12,21); --kstrip: rgba(9,8,16,.93);
  --kc: 12px; --kease: cubic-bezier(.2,.8,.2,1); }
/* keycaps: sharp outlined squares (the menu's .k-key) */
body.ui-k .kk { display: inline-flex; align-items: center; justify-content: center; flex: none; box-sizing: border-box; min-width: 22px; height: 22px; padding: 0 5px;
  border: 1px solid rgba(244,239,232,.46); border-radius: 0; font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 1; text-transform: uppercase; color: var(--ksoft); white-space: nowrap; }

/* ── pause, in a run ── */
body.ui-k #pause:not(.from-title) { background: rgba(9,8,16,.74); justify-content: safe center; overflow: hidden; padding: 40px 0; }
body.ui-k #pause:not(.from-title) > :not(#p-set) { transition: opacity .25s, filter .25s; }
body.ui-k #pause h1.paused { margin: 0 0 26px; font-size: 36px; font-weight: 700; letter-spacing: .3em; text-indent: .3em; line-height: 1; color: var(--ktext); }
/* where you stand: one strip, a hairline between its cells, the label over the value as in the menu's bottom strip */
body.ui-k #p-status { width: 620px; gap: 0; margin: 0 0 14px; background: var(--kstrip); box-shadow: inset 0 1px 0 var(--khair), inset 0 -1px 0 var(--khair); }
body.ui-k #p-status div { display: flex; flex-direction: column-reverse; align-items: flex-start; justify-content: flex-end; gap: 7px; padding: 15px 20px 16px; background: none; text-align: left; box-shadow: inset 1px 0 0 var(--khair); }
body.ui-k #p-status div:first-child { box-shadow: none; }
body.ui-k #p-status span { font-size: 13px; font-weight: 600; letter-spacing: .1em; line-height: 18px; opacity: 1; color: var(--kmuted); }
body.ui-k #p-status b { font-size: 26px; font-weight: 600; letter-spacing: .02em; line-height: 1; color: var(--ktext); }
body.ui-k #p-status b small { font-size: 15px; font-weight: 500; opacity: 1; color: var(--kmuted); letter-spacing: .04em; }
body.ui-k #p-status b.bad { color: var(--red); }
/* RESUME · RESTART · MENU: the cut orange block, then outlined squares (flex: a hidden one leaves no hole) */
body.ui-k #pause:not(.from-title) #pause-btns { display: flex; gap: 10px; width: 620px; margin: 0 0 8px; }
body.ui-k #pause-btns button { flex: 1 1 0; min-width: 0; height: 58px; margin: 0; padding: 0 16px; border: 1px solid var(--kline); border-radius: 0; background: rgba(13,12,21,.62);
  font-size: 15px; font-weight: 600; letter-spacing: .12em; line-height: 1; text-transform: uppercase; color: var(--ksoft); transition: color .15s, border-color .15s, background-color .15s, filter .15s; }
body.ui-k #pause-btns button:hover { border-color: var(--ktext); color: var(--ktext); background: rgba(244,239,232,.06); }
body.ui-k #pause-btns #p-resume { flex-grow: 1.55; display: flex; align-items: center; justify-content: space-between; padding: 0 14px 0 24px; border: 0; background: var(--kgo); color: #130803;
  font-size: 20px; font-weight: 700; letter-spacing: .12em; clip-path: polygon(var(--kc) 0,100% 0,100% calc(100% - var(--kc)),calc(100% - var(--kc)) 100%,0 100%,0 var(--kc)); }
body.ui-k #pause-btns #p-resume:hover { background: var(--kgo); filter: brightness(1.07); }
body.ui-k #pause-btns #p-resume::after { content: 'Esc'; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 22px; height: 22px; padding: 0 5px;
  border: 1px solid rgba(19,8,3,.6); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 1; text-transform: uppercase; }
/* SETTINGS and REPLAY: quiet, as the top strip's SETTINGS is */
body.ui-k #p-more { display: flex; justify-content: center; gap: 40px; width: 620px; height: 44px; }
body.ui-k #pause.from-title #p-more { display: none; }
body.ui-k #p-more button { display: inline-flex; align-items: center; gap: 9px; height: 44px; margin: 0; padding: 0 2px; border: 0; border-radius: 0; background: none;
  font-size: 13px; font-weight: 600; letter-spacing: .1em; line-height: 1; text-transform: uppercase; color: var(--kmuted); transition: color .15s; }
body.ui-k #p-more button:hover { color: var(--ktext); background: none; }
body.ui-k #p-more button:hover .kk { color: var(--ktext); border-color: var(--ktext); }
body.ui-k #p-more svg { width: 15px; height: 15px; stroke: currentColor; fill: none; stroke-width: 1.4; stroke-linecap: square; }
body.ui-k:not(.canreplay) #p-replay { display: none; }
/* (Paused, the floating REPLAY chip steps aside: its twin is on the pause screen — and the chip did nothing while paused.) */
body.ui-k.k-paused #replaybtn { visibility: hidden; }
/* (Nor the pause button and the gaps — faded out while paused, they still took clicks, and over the drawer's last rows
   G-VISION's toggle was the invisible pause button: a click there resumed the race.) */
body.ui-k.k-paused #pausebtn, body.ui-k.k-paused #gaps { visibility: hidden; }
/* the drawer open: the rest steps back, a click on it closes the drawer */
body.ui-k #pause.set-open > :not(#p-set) { opacity: .3; filter: blur(1.5px); pointer-events: none; }
body.ui-k #pause .go { display: none; }
body.ui-k #pause button:focus-visible, body.ui-k #pause select:focus-visible, body.ui-k #pause input:focus-visible { outline: 2px solid rgba(250,246,240,.94); outline-offset: 2px; }
body.ui-k #pause-btns #p-resume:focus-visible { outline: none; box-shadow: inset 0 0 0 2px #130803; }

/* ── the settings drawer: the title's (#pause.from-title) and the pause screen's are one sheet ── */
body.ui-k #pause.from-title { width: min(440px, 100vw); padding: 0; overflow: hidden; background: var(--kpanel); border-left: 1px solid var(--kline); box-shadow: -30px 0 60px rgba(0,0,0,.4); }
body.ui-k #pause.from-title::after { content: none; }
body.ui-k #pause.from-title #p-set { position: absolute; inset: 0; }
body.ui-k #pause:not(.from-title) #p-set { position: fixed; top: 0; right: 0; bottom: 0; width: min(440px, 100vw); background: var(--kpanel); border-left: 1px solid var(--kline); box-shadow: -30px 0 60px rgba(0,0,0,.4);
  transform: translateX(48px); opacity: 0; visibility: hidden; transition: transform .3s var(--kease), opacity .25s, visibility 0s .3s; }
body.ui-k #pause.set-open #p-set { transform: none; opacity: 1; visibility: visible; transition: transform .3s var(--kease), opacity .25s, visibility 0s 0s; }
body.ui-k #p-set { display: flex; flex-direction: column; text-align: left; outline: none; z-index: 2; }
body.ui-k #p-set .k-dbody { flex: 1 1 auto; min-height: 0; overflow-y: auto; padding: 0 28px 28px; scrollbar-width: thin; scrollbar-color: rgba(244,239,232,.28) transparent; }
/* header: the top strip's height, a hairline under it; Esc · Close as the menu's sheets close */
body.ui-k .k-dhead, body.ui-k #news header { flex: none; display: flex; align-items: center; justify-content: space-between; height: 64px; margin: 0; padding: 0 22px 0 28px; background: var(--kpanel); border-bottom: 1px solid var(--khair); box-shadow: none; }
body.ui-k #news header { position: sticky; top: 0; z-index: 2; margin: 0 -28px 0; }
body.ui-k #pause .k-dhead h2, body.ui-k #pause.from-title .k-dhead h2, body.ui-k #news h2 { position: static; height: auto; margin: 0; padding: 0; border: 0; background: none; box-shadow: none; opacity: 1; line-height: 1; text-indent: 0;
  font-size: 14px; font-weight: 700; letter-spacing: .14em; color: var(--ktext); }
body.ui-k #pause #p-close, body.ui-k #pause.from-title #p-close, body.ui-k #news-close { position: static; display: inline-flex; align-items: center; gap: 8px; height: 36px; margin: 0; padding: 0 6px; border: 0; border-radius: 0; background: none;
  font-size: 14px; font-weight: 500; letter-spacing: 0; line-height: 1; text-transform: none; color: var(--ksoft); transition: color .15s; }
body.ui-k #pause #p-close:hover, body.ui-k #news-close:hover { background: none; color: var(--ktext); }
body.ui-k #pause #p-close:hover .kk, body.ui-k #news-close:hover .kk { color: var(--ktext); border-color: var(--ktext); }
/* section labels: the menu's labels, a hairline above */
body.ui-k #p-set .sub { width: auto; margin: 10px 0 0; padding: 22px 0 8px; border-top: 1px solid var(--khair); opacity: 1; text-align: left;
  font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--kmuted); }
body.ui-k #p-set .sub::before { content: none; }
body.ui-k #p-set .k-dbody > .sub:first-child { margin-top: 0; border-top: 0; }
/* rows */
body.ui-k #pause #p-set label { width: auto; min-height: 44px; margin: 0; padding: 5px 0; gap: 18px; border-bottom: 1px solid var(--krow); text-align: left;
  font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--ksoft); }
body.ui-k #pause output.sv { margin-left: auto; margin-right: 10px; min-width: 44px; font-size: 13px; font-weight: 500; letter-spacing: .02em; color: var(--kmuted); }
/* toggles: sharp, the menu's orange when on */
body.ui-k #pause input[type=checkbox] { width: 36px; height: 18px; border-radius: 0; background: transparent; box-shadow: inset 0 0 0 1px rgba(244,239,232,.46); }
body.ui-k #pause input[type=checkbox]::before { left: 4px; top: 4px; width: 10px; height: 10px; border-radius: 0; background: rgba(244,239,232,.62); }
body.ui-k #pause input[type=checkbox]:hover { box-shadow: inset 0 0 0 1px var(--ktext); }
body.ui-k #pause input[type=checkbox]:checked { background: var(--kgo); box-shadow: none; }
body.ui-k #pause input[type=checkbox]:checked::before { transform: translateX(18px); background: #130803; }
/* selects: square, a hairline, the menu's caret */
body.ui-k #pause select, body.ui-k #pause.from-title select { width: 168px; height: 32px; padding: 0 30px 0 11px; border: 1px solid var(--kline); border-radius: 0; color: var(--ktext);
  background: transparent url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='7' viewBox='0 0 12 7'%3E%3Cpath d='M1 1l5 5 5-5' fill='none' stroke='%23f4efe8' stroke-opacity='.75' stroke-width='1.8' stroke-linecap='square'/%3E%3C/svg%3E") no-repeat right 11px center;
  font-size: 13px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; }
body.ui-k #pause select#mus { width: 214px; }
body.ui-k #pause select:hover { border-color: var(--ktext); }
body.ui-k #pause select option { background: var(--kpanel); color: var(--ktext); }
/* row buttons (LOAD FILE, RESET): outlined squares */
body.ui-k #pause label button { height: 32px; margin: 0; padding: 0 14px; border: 1px solid var(--kline); border-radius: 0; background: transparent; font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--ksoft); }
body.ui-k #pause label button:hover { border-color: var(--ktext); color: var(--ktext); background: rgba(244,239,232,.06); }
/* sliders: a 1 px track, the value a 3 px orange bar, a sharp 4 px handle (--p set by src/screens.ts) */
body.ui-k #pause input[type=range] { -webkit-appearance: none; appearance: none; width: 150px; height: 22px; margin: 0; background: transparent; cursor: pointer; }
body.ui-k #pause input[type=range]::-webkit-slider-runnable-track { height: 3px; border: 0; background: linear-gradient(var(--kgo), var(--kgo)) 0 50% / var(--p, 50%) 3px no-repeat, linear-gradient(var(--kline), var(--kline)) 0 50% / 100% 1px no-repeat; }
body.ui-k #pause input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 4px; height: 16px; margin-top: -6.5px; border: 0; border-radius: 0; background: var(--ktext); }
body.ui-k #pause input[type=range]::-moz-range-track { height: 1px; border: 0; background: var(--kline); }
body.ui-k #pause input[type=range]::-moz-range-progress { height: 3px; background: var(--kgo); }
body.ui-k #pause input[type=range]::-moz-range-thumb { width: 4px; height: 16px; border: 0; border-radius: 0; background: var(--ktext); }
body.ui-k #pause input[type=range]:hover::-webkit-slider-thumb { background: #fff; box-shadow: 0 0 0 3px rgba(244,239,232,.16); }

/* ── WHAT'S NEW ── */
body.ui-k #news { width: min(440px, 100vw); padding: 0 28px 28px; background: var(--kpanel); border-left: 1px solid var(--kline); scrollbar-width: thin; scrollbar-color: rgba(244,239,232,.28) transparent; }
body.ui-k #news article { padding: 20px 0 12px; border: 0; border-bottom: 1px solid var(--khair); }
body.ui-k #news time { display: block; font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--kmuted); }
body.ui-k #news h3 { margin: 6px 0 10px; font-size: 16px; font-weight: 600; letter-spacing: .03em; line-height: 1.35; color: var(--ktext); }
body.ui-k #news ul { padding-left: 16px; list-style: square; }
body.ui-k #news li { font-size: 14px; letter-spacing: 0; line-height: 1.5; color: var(--ksoft); margin: 0 0 7px; }
body.ui-k #news li::marker { color: var(--kfaint); }
body.ui-k #news button:focus-visible { outline: 2px solid rgba(250,246,240,.94); outline-offset: 2px; }

/* ── results ── */
body.ui-k #over { background: linear-gradient(180deg, rgba(9,8,16,.25), rgba(9,8,16,.6)); }
/* the card a sheet: a 1 px rule, its top corners cut (the rule drawn by the layer under the panel) */
body.ui-k #over .card { isolation: isolate; min-width: 620px; padding: 34px 48px 26px; background: none; border: 0; border-radius: 0;
  clip-path: polygon(var(--kc) 0,calc(100% - var(--kc)) 0,100% var(--kc),100% 100%,0 100%,0 var(--kc)); }
body.ui-k #over .card::before, body.ui-k #over .card::after { content: ''; position: absolute; z-index: -1; pointer-events: none; }
body.ui-k #over .card::before { inset: 0; background: var(--kline); }
body.ui-k #over .card::after { inset: 1px 1px 1px; background: var(--kpanel); clip-path: polygon(11.41px 0,calc(100% - 11.41px) 0,100% 11.41px,100% 100%,0 100%,0 11.41px); }
body.ui-k #over h2 { font-size: 44px; font-weight: 700; letter-spacing: .14em; text-indent: .14em; line-height: 1.05; color: var(--ktext); }
body.ui-k #over .stats { margin-top: 12px; font-size: 14px; letter-spacing: .06em; line-height: 1.7; color: var(--ksoft); }
body.ui-k #over .crs { font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--kmuted); }
body.ui-k #over .rs { margin-top: 22px; }
body.ui-k #over .rs > div { padding: 0 24px; border-left: 1px solid var(--khair); }
body.ui-k #over .rs > div:first-child { border-left: 0; padding-left: 0; }
body.ui-k #over .rs > div:last-child { padding-right: 0; }
body.ui-k #over .rs small { font-size: 13px; font-weight: 600; letter-spacing: .1em; line-height: 18px; color: var(--kmuted); }
body.ui-k #over .rs b { margin-top: 6px; font-size: 22px; font-weight: 600; letter-spacing: .04em; color: var(--ktext); }
body.ui-k #over .rs i { font-size: 13px; font-weight: 500; letter-spacing: .04em; color: var(--kmuted); }
/* NEW BEST: the menu's outlined tag, in orange */
body.ui-k #over .rs .nb { display: inline-flex; align-items: center; height: 20px; margin-left: 10px; padding: 0 6px; vertical-align: 3px; border: 1px solid var(--kgo); background: none; color: var(--kgo); font-size: 13px; font-weight: 600; letter-spacing: .08em; line-height: 1; }
/* the board: YOU a tint between hairlines and a 3 px orange bar */
body.ui-k #res { margin-top: 24px; min-width: 440px; font-size: 15px; font-weight: 600; letter-spacing: .06em; }
body.ui-k #res td { padding: 6px 14px; border-bottom: 1px solid var(--krow); color: var(--ksoft); }
body.ui-k #res td:first-child, body.ui-k #res td:nth-child(5) { color: var(--kfaint); font-weight: 500; }
body.ui-k #res .gp { color: var(--kmuted); font-weight: 500; }
body.ui-k #res tr.me td, body.ui-k #res td.me { background: rgba(244,239,232,.08); color: var(--ktext); font-weight: 700; text-shadow: none; box-shadow: inset 0 1px 0 var(--khair), inset 0 -1px 0 var(--khair); }
body.ui-k #res tr.me td:first-child, body.ui-k #res td.me:first-child, body.ui-k #res td.sep + td.me { box-shadow: inset 3px 0 0 var(--kgo), inset 0 1px 0 var(--khair), inset 0 -1px 0 var(--khair); color: var(--ktext); }
body.ui-k #res .me .gp { color: var(--ktext); }
body.ui-k #res b.pts { font-size: 13px; letter-spacing: .08em; color: var(--kmuted); opacity: 1; font-weight: 500; }
body.ui-k #res tr.me b.pts, body.ui-k #res td.me b.pts { color: var(--ksoft); }
body.ui-k #res tr.tonight td { font-size: 13px; letter-spacing: .1em; color: var(--kmuted); }
body.ui-k #res b.tie { font-size: 13px; letter-spacing: .08em; padding: 0 6px; border: 1px solid var(--kline); border-radius: 0; background: none; color: var(--ksoft); }
/* buttons: NEXT COURSE the cut orange block with its key; the rest outlined squares */
body.ui-k #over .btns { gap: 10px; max-width: 560px; margin-top: 26px; }
body.ui-k #over .btns button { height: 46px; padding: 0 14px; border: 1px solid var(--kline); border-radius: 0; background: transparent; font-size: 14px; font-weight: 600; letter-spacing: .12em; line-height: 1; text-transform: uppercase; color: var(--ksoft); transition: color .15s, border-color .15s, background-color .15s, filter .15s; }
body.ui-k #over .btns button:hover { border-color: var(--ktext); color: var(--ktext); background: rgba(244,239,232,.06); }
body.ui-k #over .btns button .kk { margin: -3px 10px 0 0; vertical-align: middle; }
body.ui-k #over .btns button:hover .kk { color: var(--ktext); border-color: var(--ktext); }
body.ui-k #over .btns .big { position: relative; height: 58px; border: 0; background: var(--kgo); color: #130803; font-size: 20px; font-weight: 700; letter-spacing: .12em;
  clip-path: polygon(var(--kc) 0,100% 0,100% calc(100% - var(--kc)),calc(100% - var(--kc)) 100%,0 100%,0 var(--kc)); }
body.ui-k #over .btns .big:hover { background: var(--kgo); color: #130803; filter: brightness(1.07); }
body.ui-k #over .btns .big[data-key]::after { content: attr(data-key); position: absolute; right: 16px; top: 50%; transform: translateY(-50%); display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 22px; height: 22px; padding: 0 5px;
  border: 1px solid rgba(19,8,3,.6); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 1; text-transform: uppercase; color: #130803; }
body.ui-k #over .btns [hidden] { display: none; }
body.ui-k #over button:focus-visible { outline: 2px solid rgba(250,246,240,.94); outline-offset: 2px; }
body.ui-k #over .btns .big:focus-visible { outline: none; box-shadow: inset 0 0 0 2px #130803; }
body.ui-k.party-guest-run #over .btns::before { font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--kmuted); opacity: 1; }
/* the key line: the menu's hints (keycap, then what it does); the big block's own key is on the block */
body.ui-k #over .go { display: flex; justify-content: center; flex-wrap: wrap; gap: 8px 22px; margin-top: 18px; animation: none; opacity: 1; font-size: 14px; font-weight: 500; letter-spacing: 0; color: var(--kmuted); }
body.ui-k #over .go .kp { display: inline-flex; align-items: center; gap: 8px; white-space: nowrap; }
body.ui-k #over .go .kp.onbtn { display: none; }
body.ui-k #over .go .kk { color: var(--kmuted); border-color: rgba(244,239,232,.34); }
body.ui-k #dl-inputs { right: 16px; bottom: 12px; font-size: 13px; font-weight: 500; letter-spacing: .04em; color: var(--kmuted); opacity: 1; }
body.ui-k #dl-inputs:hover, body.ui-k #dl-inputs:focus-visible { color: var(--ktext); opacity: 1; }
@media (max-height: 820px) {
  body.ui-k #over .card { padding: 24px 40px 18px; }
  body.ui-k #over h2 { font-size: 34px; }
  body.ui-k #over .rs { margin-top: 14px; } body.ui-k #over .rs b { font-size: 19px; }
  body.ui-k #res { margin-top: 14px; font-size: 14px; } body.ui-k #res td { padding: 4px 12px; }
  body.ui-k #over .btns { margin-top: 16px; } body.ui-k #over .btns button { height: 40px; } body.ui-k #over .btns .big { height: 50px; }
  body.ui-k #over .go { margin-top: 12px; }
}
@media (prefers-reduced-motion: reduce) { body.ui-k #p-set, body.ui-k #pause > * { transition: none !important; } }

/* ── party panels (src/partyui.ts; the finder drawer's and grid's frames are in src/titlemenu.ts) ── */
/* the finder's close: Esc · Close, as the other drawers (Esc closes it: main.ts) */
body.ui-k #pt-drawer .pt-head button[data-close] { display: inline-flex; align-items: center; gap: 0; height: 30px !important; padding: 0 2px !important; border: 0; background: none; font-size: 0 !important; letter-spacing: 0; color: var(--ksoft); }
body.ui-k #pt-drawer .pt-head button[data-close]::before { content: 'Esc'; display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box; min-width: 22px; height: 22px; padding: 0 5px; border: 1px solid rgba(244,239,232,.46); font-size: 12px; font-weight: 600; letter-spacing: .06em; line-height: 1; text-transform: uppercase; }
body.ui-k #pt-drawer .pt-head button[data-close]::after { content: 'Close'; margin-left: 8px; font-size: 14px; font-weight: 500; letter-spacing: 0; text-transform: none; }
body.ui-k #pt-drawer .pt-head button[data-close]:hover::before { border-color: var(--ktext); }
body.ui-k #pt-drawer .pt-head button[data-close]:hover { color: var(--ktext); background: none; }
/* buttons: outlined squares; the one to press (JOIN, HOST) a bright outline — START RACE stays the only solid orange */
body.ui-k #pt-card button, body.ui-k #pt-drawer button, body.ui-k #pt-grid-box button { height: 32px; padding: 0 14px; border: 1px solid var(--kline); border-radius: 0; background: transparent; font-size: 13px; font-weight: 600; letter-spacing: .1em; color: var(--ksoft); }
body.ui-k #pt-card button:hover, body.ui-k #pt-drawer button:hover, body.ui-k #pt-grid-box button:hover { border-color: var(--ktext); color: var(--ktext); background: rgba(244,239,232,.06); }
body.ui-k .pt-go { background: rgba(244,239,232,.06) !important; border-color: var(--ktext) !important; color: var(--ktext) !important; }
body.ui-k .pt-go:hover { background: rgba(244,239,232,.14) !important; }
body.ui-k .pt-head button, body.ui-k .pt-showas button { height: 28px !important; padding: 0 10px !important; font-size: 13px !important; }
body.ui-k #pt-drawer .row { padding: 10px 12px; background: none; box-shadow: inset 0 0 0 1px var(--khair); font-size: 14px; font-weight: 600; letter-spacing: .08em; }
body.ui-k #pt-drawer .row small { font-size: 13px; font-weight: 500; letter-spacing: .02em; color: var(--kmuted); opacity: 1; }
body.ui-k .pt-showas b { color: var(--ktext); }
body.ui-k #pt-drawer .err { color: #ff8a6a; }
body.ui-k .pt-searching::before { width: 5px; height: 5px; border-radius: 0; background: var(--kgo); }
/* the card that pops up when someone hosts: a panel with the menu's 3 px bar */
body.ui-k #pt-card { padding: 14px 16px; background: var(--kpanel); border: 1px solid var(--kline); border-left: 3px solid var(--kgo); }
body.ui-k #pt-card b { font-size: 14px; font-weight: 700; letter-spacing: .1em; }
body.ui-k #pt-card span { font-size: 13px; letter-spacing: .04em; opacity: 1; color: var(--kmuted); }
body.ui-k #pt-card .pulse { width: 6px; height: 6px; border-radius: 0; box-shadow: none; background: var(--kgo); animation: kptpulse 1.6s ease-in-out infinite; }
body.ui-k #pt-card .warn { width: 6px; height: 6px; border-radius: 0; box-shadow: none; }
@keyframes kptpulse { 50% { opacity: .25; } }
/* the grid: slots with room for 12–13 px text; yours a bright outline, not orange; rules as the menu's scale */
body.ui-k .pt-grid { padding: 8px 8px 34px; background: rgba(9,8,16,.6); scrollbar-width: none; }
/* (the side and bottom rules only: the top one is the player's own colour) */
body.ui-k .pt-slot { height: 50px; padding: 6px 9px; border-left-color: var(--khair); border-right-color: var(--khair); border-bottom-color: var(--khair); border-radius: 0; background: rgba(244,239,232,.03); }
body.ui-k .pt-slot b { letter-spacing: .06em; max-width: calc(100% - 26px); }
body.ui-k .pt-slot small { letter-spacing: .04em; max-width: calc(100% - 4px); }
body.ui-k .pt-slot:has(> .tg) small { max-width: calc(100% - 84px); }
body.ui-k .pt-slot:nth-child(even) { transform: translateY(25px); }
body.ui-k .pt-slot .k { font-size: 12px; letter-spacing: .06em; opacity: 1; color: var(--kfaint); }
body.ui-k .pt-slot .hst { font-size: 12px; letter-spacing: .08em; }
body.ui-k .pt-slot .hst.you { color: var(--kmuted); opacity: 1; }
body.ui-k .pt-slot .tg { font-size: 12px; letter-spacing: .06em; padding: 0 4px; }
body.ui-k .pt-slot.me { background: rgba(244,239,232,.08); box-shadow: inset 0 0 0 1px rgba(244,239,232,.55); }
body.ui-k .pt-slot.open { border-style: dashed; opacity: .5; }
body.ui-k .pt-slot input { border-color: var(--ktext); border-radius: 0; font-size: 13px; }
body.ui-k .pt-seg { background: none; box-shadow: inset 0 -1px 0 var(--khair); }
body.ui-k .pt-rule { grid-template-columns: 108px 1fr; letter-spacing: .06em; }
/* (each option as wide as its words: FILL GRID broke over two lines in quarters) */
body.ui-k .pt-seg button { flex: 1 1 auto; white-space: nowrap; padding: 0 6px !important; height: 30px !important; border: 0 !important; background: none !important; font-size: 13px !important; letter-spacing: .06em !important; color: var(--kmuted) !important; }
body.ui-k .pt-seg button:hover { color: var(--ktext) !important; }
body.ui-k .pt-seg button.on { color: var(--ktext) !important; font-weight: 700; box-shadow: inset 0 -3px 0 var(--kgo); }
body.ui-k .pt-rule.hint { font-size: 13px; letter-spacing: .02em; opacity: 1; color: var(--kmuted); }
body.ui-k .pt-roster { font-size: 13px; letter-spacing: .08em; background: rgba(9,8,16,.6); }
`

const GEAR = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M3.4 12.6l1.4-1.4M11.2 4.8l1.4-1.4"/></svg>'
const KK = (s: string) => `<span class="kk">${s}</span>`
const norm = (s: string) => s.toUpperCase().replace(/[^A-Z0-9]/g, '')
const sentence = (s: string) => { const t = s.trim().replace(/\s+/g, ' ').toLowerCase(); return t.charAt(0).toUpperCase() + t.slice(1) }

/** The pause screen's settings drawer open or shut (in a run; the title's drawer is the whole #pause). */
export function pauseSet(open: boolean): void {
  const pause = document.getElementById('pause'), set = document.getElementById('p-set')
  if (!pause || !set) return
  if (open === pause.classList.contains('set-open')) return
  pause.classList.toggle('set-open', open)
  if (open) { set.querySelector('.k-dbody')?.scrollTo(0, 0); fillRanges(); set.focus({ preventScroll: true }) }
  else if (set.contains(document.activeElement)) (document.getElementById('p-settings') as HTMLElement | null)?.focus({ preventScroll: true })
}

/** Each slider's value as its orange bar (--p). */
function fillRanges(): void {
  for (const r of document.querySelectorAll<HTMLInputElement>('#pause input[type=range]')) {
    const lo = +r.min || 0, hi = +r.max || 100, p = ((+r.value - lo) / ((hi - lo) || 1)) * 100
    r.style.setProperty('--p', `${Math.max(0, Math.min(100, p))}%`)
  }
}

/** The results' key line as the menu's hints — [key] What — and the big block's own key on the block. */
function hints(): void {
  const over = document.getElementById('over')
  const go = over?.querySelector<HTMLElement>('.go')
  if (!over || !go) return
  if (!go.querySelector('.kp') && go.querySelector('.kc')) {
    const pairs: { key: string; label: string }[] = []
    for (const n of [...go.childNodes]) {
      if (n instanceof HTMLElement && n.classList.contains('kc')) pairs.push({ key: n.textContent ?? '', label: '' })
      else if (pairs.length) pairs[pairs.length - 1].label += n.textContent ?? ''
    }
    go.innerHTML = pairs.map((p) => `<span class="kp" data-k="${norm(p.key)}" data-l="${norm(p.label)}">${KK(p.key === 'ESC' ? 'Esc' : p.key === 'ENTER' ? 'Enter' : p.key)}${sentence(p.label.replace(/\s*·\s*$/, ''))}</span>`).join('')
  }
  // (The block's key: the hint whose words are the block's — ENTER NEXT for NEXT COURSE, R HUNT AGAIN for HUNT AGAIN; a
  //  party host's NEXT COURSE has none, Enter there races the same course again.)
  const big = over.querySelector<HTMLElement>('.btns .big:not([hidden])')
  const bt = big ? norm(big.textContent ?? '') : ''
  let hit: HTMLElement | null = null
  for (const kp of go.querySelectorAll<HTMLElement>('.kp')) {
    const l = kp.dataset.l ?? ''
    const on = !hit && !!bt && !!l && (bt.startsWith(l) || l.startsWith(bt))
    if (on) hit = kp
    kp.classList.toggle('onbtn', on)
  }
  for (const b of over.querySelectorAll<HTMLElement>('.btns button')) {
    const k = b === big && hit ? (hit.dataset.k === 'ENTER' ? 'Enter' : hit.dataset.k === 'ESC' ? 'Esc' : hit.dataset.k ?? '') : ''
    if (k) { if (b.dataset.key !== k) b.dataset.key = k } else if (b.dataset.key !== undefined) delete b.dataset.key
  }
}

/** Build the sharp skin's pause screen and drawers (body.ui-k only: call once, before main.ts wires the buttons). */
export function skinScreens(): void {
  const style = document.createElement('style'); style.textContent = CSS; document.head.appendChild(style)
  const pause = document.getElementById('pause')!
  // The settings list into a drawer: a header (SETTINGS · Esc Close), then the list, scrolling under it.
  const h2 = pause.querySelector<HTMLElement>(':scope > h2')
  const close = document.getElementById('p-close')
  if (h2 && close) {
    const set = document.createElement('div')
    set.id = 'p-set'; set.tabIndex = -1; set.setAttribute('role', 'dialog'); set.setAttribute('aria-label', 'Settings')
    const head = document.createElement('header'); head.className = 'k-dhead'
    const body = document.createElement('div'); body.className = 'k-dbody'
    const rest: Node[] = []
    for (let n = h2.nextSibling; n; n = n.nextSibling) rest.push(n)
    close.classList.remove('big'); close.innerHTML = `${KK('Esc')}Close`; close.setAttribute('aria-label', 'Close settings')
    head.append(h2, close)
    body.append(...rest)
    set.append(head, body)
    pause.append(set)
  }
  // RESUME's key on the block (CSS); SETTINGS and REPLAY under the three.
  const btns = document.getElementById('pause-btns')
  if (btns) {
    const more = document.createElement('div'); more.id = 'p-more'
    more.innerHTML = `<button id="p-settings" type="button" aria-haspopup="dialog">${GEAR}Settings</button><button id="p-replay" type="button" title="Instant replay (T)">${KK('T')}Replay</button>`
    btns.after(more)
  }
  // A click on the pause screen beside the open drawer closes it.
  // (Not the click that opened it: it bubbles up here once SETTINGS has opened the drawer.)
  pause.addEventListener('click', (e) => { if (pause.classList.contains('set-open') && !(e.target as HTMLElement).closest('#p-set, #p-settings')) pauseSet(false) })
  // WHAT'S NEW: Esc · Close.
  const nc = document.getElementById('news-close')
  if (nc) nc.innerHTML = `${KK('Esc')}Close`
  // Sliders: their bars follow them; a body class while paused (the floating REPLAY chip steps aside).
  for (const r of pause.querySelectorAll<HTMLInputElement>('input[type=range]')) r.addEventListener('input', fillRanges)
  const sync = () => {
    const open = !pause.classList.contains('hide')
    document.body.classList.toggle('k-paused', open && !pause.classList.contains('from-title'))
    if (open) fillRanges()
    // (Only when it's there: classList.remove rewrites the attribute even unchanged — a mutation, this observer again.)
    if ((!open || pause.classList.contains('from-title')) && pause.classList.contains('set-open')) pause.classList.remove('set-open')
  }
  new MutationObserver(sync).observe(pause, { attributes: true, attributeFilter: ['class'] })
  sync()
  // Results: REPLAY's key on it; the key line as hints, kept so whenever main.ts rewrites it or the buttons.
  const rb = document.getElementById('b-replay')
  if (rb) rb.innerHTML = `${KK('T')}Replay`
  const over = document.getElementById('over')
  if (over) {
    const go = over.querySelector('.go'), ob = over.querySelector('.btns')
    if (go) new MutationObserver(hints).observe(go, { childList: true, characterData: true, subtree: true })
    if (ob) new MutationObserver(hints).observe(ob, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] })
    hints()
  }
}
