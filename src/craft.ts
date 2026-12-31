// The craft: a low, sleek hover-racer built in code. Forward is local +Z.
//
// Detailed model, merged per material (paint, trim, carbon, metal, glass, glow, hot) so a full ship
// is ~10 draws: a stepped three-layer hull, side intakes, a framed canopy, panel seams, strakes, canted
// fins with racing numbers, nacelles with petal rings, a rear diffuser, hover emitters, wingtip side
// thrusters. A low-detail version (hull, nacelles, fin) is shown past LOD_DIST.
// Flames: one draw for the three outer plumes, one for the cores; length and width set in the shader.
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { NOISE_TEX, patchStandard } from './shaders'
import { EV_U } from './terrain'
import { CASTER_LAYER } from './shadow'
import { buildModelArrays, type ModelArrays } from './shipbuild'
import { GLB_MODELS, loadShipGlb } from './glbship'

/** The ships: three classics (the first model, refined) and three lofted. */
export const MODELS = ['VANGUARD', 'BULWARK', 'LANCE', 'ARROW', 'BRUTE', 'NEEDLE', 'HALO'] as const

const LOD_DIST = 260
/** Past this the whole ship is two draws (lit, glowing), its colours baked in: ~9 px tall here. */
const FAR_DIST = 600
/** Beyond this the merged far ship is drawn (one lit + one glowing draw, not ~12). LOW brings it in (applyDetail). */
export const CRAFT_LOD = { far: FAR_DIST }
/** The engines' light on each hull (engPatch): off on LOW — ~2% of a SwiftShader frame for the ships in view. */
export const ENG_LIGHT = { on: true }
/** The throat heat's strength × the engines' light colour (engPatch); ?heat=K for A/B (0 off). */
const THROAT_HEAT = (() => { const v = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('heat') : null; return v !== null && Number.isFinite(+v) ? +v : 0.4 })()
const GLOW_KEYS = new Set(['glow', 'hot', 'neon', 'ion', 'ionc'])
const FAR_CACHE = new Map<number, { geo: THREE.BufferGeometry; spans: [string, number, number][]; glowing: boolean }[]>()
const NOZZLE_Z = -4.45

export interface Paint {
  body: number
  trim: number
  number: string
  /** Pattern in the trim colour (LIVERIES), paint finish (FINISHES), exhaust colour (FLAMES). */
  livery?: number
  finish?: number
  flame?: number
}
export const LIVERIES = ['SOLID', 'STRIPES', 'SPLIT', 'CHEVRON', 'NOSE', 'CAMO', 'PINSTRIPE', 'RACE'] as const
export const FINISHES = ['GLOSS', 'MATTE', 'METALLIC', 'CHROME', 'PEARL'] as const
export const FLAMES = ['AMBER', 'BLUE', 'GREEN', 'VIOLET', 'WHITE'] as const
const FLAME_COLS: [[number, number, number], [number, number, number]][] = [
  [[2.2, 1.5, 0.8], [2.0, 0.5, 0.1]],
  [[1.3, 1.9, 2.6], [0.25, 0.6, 2.4]],
  [[1.6, 2.4, 1.2], [0.3, 1.6, 0.35]],
  [[2.2, 1.4, 2.6], [1.3, 0.3, 2.2]],
  [[2.4, 2.4, 2.4], [1.1, 1.15, 1.4]],
]
/** Each flame's light (its hue, brightest channel 1): on the hull round the nozzles, and on the ground behind (amber is
 *  the ground's old orange glow exactly, 1.4 · 0.55 · 0.18 — the user liked it). */
const FLAME_LIGHT: [number, number, number][] = [[1, 0.393, 0.129], [0.3, 0.6, 1], [0.38, 1, 0.42], [0.78, 0.32, 1], [0.92, 0.94, 1]]
/** HALO's ion core ramp per flame: [gain, the middle's colour (0 = the flame's core colour, 1 = its edge colour), the rim's
 *  brightness, the middle's own gain, the white centre's gain, the spike's gain (aft of the core face)]. Amber: a dark rim reads as heat in a throat; blue with a navy rim and a pale middle read as 'an eyeball'
 *  (cyan-white centre, electric-blue middle, a lit rim). */
/** …and where its bands fall (radius 0…1): white→middle, middle→edge colour, edge→dark rim. Amber's glow lives in the middle
 *  40%, its outer 60% falling to near-dark ('flood-lit edge to edge, a flat yellow plate'); blue's wider spread is the one
 *  the HALO critic called 'yes — the best this craft has looked'. */
const ION_STOPS: [number, number, number, number, number, number][] = [[0.04, 0.2, 0.15, 0.48, 0.45, 0.95], [0.06, 0.26, 0.22, 0.56, 0.52, 0.98], [0.1, 0.4, 0.3, 0.7, 0.65, 1], [0.1, 0.4, 0.3, 0.7, 0.65, 1], [0.1, 0.4, 0.3, 0.7, 0.65, 1]]   // (pass 2: amber and blue glow out to the rim — the ion grid in front breaks it into lit holes; without it, a wide glow read 'a flat yellow plate')   // (pass 3: white only in the very centre, soft to amber, dimming outward — the grid's opening showed 'a hard-edged flat white disc')
const ION_RAMP: [number, number, number, number, number, number][] = [[1, 0, 0.1, 0.85, 1.5, 1], [1.1, 1, 0.18, 0.6, 1.7, 0.55], [1, 0.6, 0.25, 0.7, 1.5, 0.7], [1, 0.6, 0.25, 0.7, 1.5, 0.7], [0.8, 0, 0.3, 0.85, 1.5, 0.6]]   // (+ the white centre's gain, + the spike's: in the ramp, blue's spike 'blew out into a white blob at the exit')   // (+ the middle's gain: blue's bright middle tone-mapped to 'pastel, one value rim to centre')   // (blue v2: amber's structure, white → saturated blue → dark rim; a lit rim + pale middle stayed 'an eyeball')
const HOT_COLS: [number, number, number][] = [[1.5, 0.42, 0.1], [0.3, 0.7, 1.8], [0.4, 1.5, 0.4], [1.2, 0.35, 1.6], [1.6, 1.6, 1.7]]

/** Crash damage, in the ship's own space: torn holes where pieces came away (value noise over the hull, cut
 *  at a threshold set by uDmg), scorched round them, the torn rims glowing and flickering. Every lit part of the
 *  detailed ship carries it from the start (compiled at boot with the rest — a first crash links nothing);
 *  at uDmg 0 it is one branch. */
type DmgU = { uDmg: { value: number }; uDmgSeed: { value: THREE.Vector3 }; uDmgT: { value: number }; uGone: { value: number } }
const DMG_GLSL = `
uniform float uDmg; uniform vec3 uDmgSeed; uniform float uDmgT;
varying vec3 vDmgP;
float dmgHash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dmgNoise(vec3 x) {
  vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dmgHash(i), dmgHash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(dmgHash(i + vec3(0.0, 1.0, 0.0)), dmgHash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(dmgHash(i + vec3(0.0, 0.0, 1.0)), dmgHash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(dmgHash(i + vec3(0.0, 1.0, 1.0)), dmgHash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}`
/** The hull's regions torn away (src/hullbreak.ts): every triangle carries its region (aReg.x; a flying piece's
 *  own copy 8 + region), the region across the nearest cut and how far that cut is (aReg.y, aReg.z). A region
 *  gone (a bit of uGone) collapses to a point — the silhouette loses it, at no cost; the hull along the cut, and
 *  the piece along its own, is torn: ragged, charred, the edge glowing. */
const GONE_VERT = `
      {
        int gm = int(uGone + 0.5), own = int(aReg.x + 0.5);
        if (own < 8 && ((gm >> own) & 1) == 1) transformed = vec3(0.0);
        vTorn = 0.0;
        if (gm > 0 && aReg.y > -0.5) {
          bool nbGone = ((gm >> int(aReg.y + 0.5)) & 1) == 1;
          if (own < 8 ? nbGone : !nbGone) vTorn = 1.0 - smoothstep(0.0, 0.6, aReg.z);
        }
      }`
function damagePatch(m: THREE.Material, u: DmgU): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'dmg-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vDmgP;\nattribute vec3 aReg;\nuniform float uGone;\nvarying float vTorn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDmgP = position;' + GONE_VERT)
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + DMG_GLSL + '\nvarying float vTorn;').replace('#include <dithering_fragment>', `#include <dithering_fragment>
      if (vTorn > 0.001) {
        // Torn off here: a ragged edge (cut by noise, not along the triangles), charred back from it, glowing.
        float tn = dmgNoise(vDmgP * 7.0 + uDmgSeed) * 0.75 + dmgNoise(vDmgP * 19.0 + uDmgSeed.yzx) * 0.25;
        float tt = vTorn * (0.55 + 0.75 * tn);
        if (tt > 0.92) discard;
        gl_FragColor.rgb *= 1.0 - 0.92 * smoothstep(0.15, 0.6, tt);
        gl_FragColor.rgb += vec3(2.4, 0.62, 0.1) * smoothstep(0.72, 0.92, tt) * (0.65 + 0.35 * sin(uDmgT * 19.0 + tn * 41.0));
      }
      if (uDmg > 0.001) {
        float n = dmgNoise(vDmgP * 3.5 + uDmgSeed) * 0.68 + dmgNoise(vDmgP * 9.0 + uDmgSeed.zxy) * 0.32;
        float cut = n - (1.0 - 0.48 * uDmg);
        if (cut > 0.0) discard;
        float edge = smoothstep(-0.05, 0.0, cut);
        float scorch = smoothstep(-0.24, 0.0, cut) * min(1.0, uDmg * 1.4);
        gl_FragColor.rgb *= 1.0 - 0.88 * scorch;
        gl_FragColor.rgb += vec3(2.4, 0.62, 0.1) * edge * (0.65 + 0.35 * sin(uDmgT * 21.0 + n * 47.0)) * min(1.0, uDmg * 2.0);
      }
      // (Through a hole, the shell's inside: charred dark — lit as the outside, a burning wreck read as 'a paper-thin
      //  shell', round 10's art critic.)
      if (!gl_FrontFacing && (uDmg > 0.001 || vTorn > 0.001)) gl_FragColor.rgb *= 0.12;`)
  }
}

/** Panel seams (the user, 2026-12-28: 'more details, better micro details'): the white skin parted into panels in the ship's
 *  own space (vDmgP: after damagePatch) — frames across the hull every ~1.15 m, seams along it every ~0.6 m (across the top
 *  and belly) or ~0.55 m (down the sides, chosen by the surface's own normal from the derivatives) — thin dark lines
 *  anti-aliased by fwidth and gone before they could shimmer far off; each panel a shade and a sheen of its own. */
/** ?gl=0: the old clear canopy glass (A/B). */
const GLASS_OLD = typeof location !== 'undefined' && new URLSearchParams(location.search).get('gl') === '0'
/** ?pnv=1: the v1 panel grid; ?pnv=2: v2 without the wear (A/B). */
const PANEL_PV = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('pnv') : null
const PANEL_V1 = PANEL_PV === '1', PANEL_WEAR = PANEL_PV !== '2'
function panelPatch(m: THREE.Material): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'panel-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    const PANEL = PANEL_V1 ? `
      float pnTint = 0.5;
      {
        vec3 pp = vDmgP, nl = normalize(cross(dFdx(pp), dFdy(pp))), an = abs(nl);
        vec2 q = vec2(pp.z / 1.15, an.y > an.x ? pp.x / 0.62 : pp.y / 0.55);
        vec2 fw = fwidth(q), dq = abs(fract(q + 0.5) - 0.5);
        vec2 sl = 1.0 - smoothstep(fw * 0.7, fw * 1.7 + 0.004, dq);
        float near = 1.0 - smoothstep(0.06, 0.2, max(fw.x, fw.y));
        float seam = max(sl.x, sl.y) * near;
        vec2 cell = floor(q + 0.5);
        pnTint = fract(sin(dot(cell, vec2(12.9898, 78.233))) * 43758.5453);
        diffuseColor.rgb *= mix(1.0, 0.965 + 0.07 * pnTint, near) * (1.0 - 0.42 * seam);
      }` : `
      float pnTint = 0.5;
      {
        // v2 (the fleet critic, 2026-12-28: 'glossy white plastic with an even square grid on everything — graph paper';
        // 'lay out panels that follow the shape: hatches, vents, recessed seams; vary the roughness; soot behind the
        // exhausts, dust on the lower hull'): 2.3 m panels, some split along at a hashed point, some across, one in five
        // with a small access hatch; stronger per-panel tint and roughness; heat soot round each nozzle (uNozP, engPatch);
        // a faint grime on the faces that look down (vShipN, engPatch).
        vec3 pp = vDmgP, nl = normalize(cross(dFdx(pp), dFdy(pp))), an = abs(nl);
        vec2 sc = vec2(2.3, an.y > an.x ? 1.24 : 1.1);
        vec2 Q = vec2(pp.z, an.y > an.x ? pp.x : pp.y) / sc, C = floor(Q), fq = fract(Q);
        float h1 = fract(sin(dot(C, vec2(12.9898, 78.233))) * 43758.5453), h2 = fract(sin(dot(C + 17.3, vec2(12.9898, 78.233))) * 43758.5453), h3 = fract(sin(dot(C + 41.7, vec2(12.9898, 78.233))) * 43758.5453);
        float sz = h1 < 0.55 ? mix(0.32, 0.68, h2) : -1.0, sx = h3 < 0.35 ? 0.5 : -1.0;
        vec2 dB = min(fq, 1.0 - fq) * sc;
        float d = min(dB.x, dB.y);
        if (sz > 0.0) d = min(d, abs(fq.x - sz) * sc.x);
        if (sx > 0.0) d = min(d, abs(fq.y - sx) * sc.y);
        float hz = 0.0;
        if (h2 > 0.8) { vec2 hc = vec2(mix(0.28, 0.72, h3), mix(0.32, 0.68, h1)), hd = abs(fq - hc) * sc; float e = max(hd.x - 0.2, hd.y - 0.12); d = min(d, abs(e)); hz = step(e, 0.0); }
        float fwm = length(fwidth(pp)), near = 1.0 - smoothstep(0.05, 0.16, fwm);
        float seam = (1.0 - smoothstep(fwm * 0.7, fwm * 1.7 + 0.004, d)) * near;
        vec2 sub = vec2(sz > 0.0 ? step(sz, fq.x) : 0.0, sx > 0.0 ? step(sx, fq.y) : 0.0);
        pnTint = fract(sin(dot(C + sub * 3.1 + hz * 7.7, vec2(39.346, 11.135))) * 43758.5453);
        diffuseColor.rgb *= mix(1.0, 0.95 + 0.1 * pnTint, near) * (1.0 - 0.42 * seam);
        float soot = 0.0;
        for (int i = 0; i < 3; i++) {
          vec3 dn = pp - uNozP[i]; float rr = length(dn.xy), ang = atan(dn.y, dn.x);
          float st = 0.55 + 0.45 * sin(ang * 11.0 + float(i) * 2.3) * sin(ang * 5.0 + 1.7);
          soot = max(soot, step(-0.05, dn.z) * (1.0 - smoothstep(0.1, ${PANEL_WEAR ? '1.6' : '1.1'}, dn.z)) * (1.0 - smoothstep(0.45, ${PANEL_WEAR ? '1.4' : '1.25'}, rr)) * st);
        }
        diffuseColor.rgb *= 1.0 - ${PANEL_WEAR ? '0.6' : '0.45'} * soot;${PANEL_WEAR ? `
        // Wear (v2's critic: 'neither shows real wear — still clean white plastic'): fine dirt streaks trailing aft from each
        // panel's front seam (the air drags dust back over the hull), and grime on the faces that meet the air.
        {
          float lat = an.y > an.x ? pp.x : pp.y;
          float lane = floor(lat * 16.0), lh = fract(sin(lane * 91.7 + C.x * 13.1) * 43758.5453);
          float stk = step(0.62, lh) * smoothstep(0.45, 1.0, fq.x) * (0.6 + 0.4 * sin(lat * 100.0 + lh * 6.0));
          float edge = smoothstep(0.35, 0.85, normalize(vShipN).z);
          diffuseColor.rgb *= (1.0 - 0.1 * stk * near) * mix(vec3(1.0), vec3(0.9, 0.88, 0.84), edge * 0.7);
          pnTint = clamp(pnTint + 0.3 * stk + 0.3 * edge, 0.0, 1.0);
        }` : ''}
        float grime = smoothstep(-0.15, -0.7, normalize(vShipN).y);
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.88, 0.85, 0.8), grime);
        pnTint = clamp(pnTint + 0.6 * soot + 0.4 * grime, 0.0, 1.0);
      }`
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n' + PANEL)
      .replace('#include <roughnessmap_fragment>', PANEL_V1 ? '#include <roughnessmap_fragment>\n      roughnessFactor *= 0.85 + 0.3 * pnTint;' : '#include <roughnessmap_fragment>\n      roughnessFactor *= 0.75 + 0.6 * pnTint;')
  }
}

/** Carbon fibre: a twill check of ~5 cm tows in the ship's own space (vDmgP: after damagePatch), each square's tows
 *  running its own way, a sheen across them; faded out where it would shimmer. */
function carbonPatch(m: THREE.Material): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'cf-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    sh.fragmentShader = sh.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
    {
      // A 2/2 twill — the weave steps diagonally in pairs on any axis-facing panel — gently, the tows' own lines in each:
      // an alternating 3D check at 0.72/1.26 read as 'a fine blue/grey checkerboard, a missing-texture placeholder'
      // (round 17's critic, the worst bug of the round).
      vec3 cg = vDmgP / 0.05;
      float ck = step(mod(floor(cg.x) - floor(cg.z) + floor(cg.y), 4.0), 1.5);
      float tow = 0.5 + 0.5 * sin((ck > 0.5 ? cg.x + cg.y : cg.z - cg.y) * 12.566);
      float wv = mix(0.86, 1.14, ck) * (0.9 + 0.1 * tow);
      diffuseColor.rgb *= mix(1.0, wv, 1.0 - smoothstep(0.25, 0.7, length(fwidth(cg))));
    }`)
  }
}

/** The unlit parts (lights, hot metal, neon): the gone regions only. */
/** HALO's ion core: one disc whose colour falls off radially from its centre — white-hot, the flame's core colour, its
 *  deep edge colour, then dark at the rim — instead of flat bands (the HALO critics, rounds 11-18: 'flat bands with hard
 *  edges', 'a fried egg', 'a bullseye'). uIonG: the core's centre (x, y) and half-axes in ship space (halo.mjs CORE·RX,
 *  CORE·RY). */
const _ionE = new THREE.Color()
const _navy = new THREE.Color(0x34465f)
type IonU = { uIonA: { value: THREE.Color }; uIonB: { value: THREE.Color }; uIonC: { value: THREE.Color }; uIonG: { value: THREE.Vector4 }; uIonRim: { value: number }; uIonS: { value: THREE.Vector4 }; uIonS2: { value: THREE.Vector2 }; uIonSpk: { value: THREE.Vector2 } }
function ionPatch(m: THREE.MeshBasicMaterial, u: IonU): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'ion-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vIonP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvIonP = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vIonP;\nuniform vec2 uIonSpk;\nuniform vec3 uIonA, uIonB, uIonC;\nuniform vec4 uIonG, uIonS;\nuniform vec2 uIonS2;\nuniform float uIonRim;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `float ir = length((vIonP.xy - uIonG.xy) / uIonG.zw);
  vec3 ic = mix(uIonA, uIonB, smoothstep(uIonS.x, uIonS.y, ir));
  ic = mix(ic, uIonC, smoothstep(uIonS.z, uIonS.w, ir));
  ic = mix(ic, uIonC * uIonRim, smoothstep(uIonS2.x, uIonS2.y, ir));
  ic *= vIonP.z < uIonSpk.x ? uIonSpk.y : 1.0;   // the spike, aft of the core face: its own gain per flame
  vec4 diffuseColor = vec4( ic, opacity );`)
  }
}

/** HALO's ion grid: lit dark metal up close; as its cells shrink on screen (metres a pixel from fwidth) it takes the core's
 *  own radial ramp as its light and loses its own colour, so at race distance the grid melts into the glow behind it —
 *  the HALO critic, pass 3: twelve-dozen hex holes 'turn to orange speckle at 60 px, will shimmer in motion'. */
function gridPatch(m: THREE.MeshStandardMaterial, u: IonU): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'grid-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGrP = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGrP;\nuniform vec3 uIonA, uIonB, uIonC;\nuniform vec4 uIonG, uIonS;\nuniform vec2 uIonS2;\nuniform float uIonRim;\nfloat gridK;')
      .replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );
  // (a cell is ~18 cm: whole at 10+ px, gone at 4)
  gridK = smoothstep(0.018, 0.045, length(fwidth(vGrP)) * 0.6);
  diffuseColor.rgb *= 1.0 - gridK;`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float ir = length((vGrP.xy - uIonG.xy) / uIonG.zw);
    vec3 ic = mix(uIonA, uIonB, smoothstep(uIonS.x, uIonS.y, ir));
    ic = mix(ic, uIonC, smoothstep(uIonS.z, uIonS.w, ir));
    ic = mix(ic, uIonC * uIonRim, smoothstep(uIonS2.x, uIonS2.y, ir));
    totalEmissiveRadiance += ic * gridK;
    // (the core's heat on the bars round the spike's opening — hottest at its edge, gone ~15 cm out, the bars beyond left
    //  dark: the opening read as 'a hard-edged disc, a keyhole'; a wider spill lit every bar into 'lit slats')
    { float sr = ir * 0.55, rr = length(vGrP.xy - uIonG.xy);
      vec3 sc = mix(uIonA, uIonB, smoothstep(uIonS.x, uIonS.y, sr));
      sc = mix(sc, uIonC, smoothstep(uIonS.z, uIonS.w, sr));
      totalEmissiveRadiance += sc * (1.0 - gridK) * 1.2 * exp(-pow(max(rr - 0.2, 0.0) / 0.08, 2.0)); } }`)
  }
}

function gonePatch(m: THREE.Material, u: DmgU): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'gone-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aReg;\nuniform float uGone;\nvarying float vTorn;').replace('#include <begin_vertex>', '#include <begin_vertex>' + GONE_VERT)
  }
}

/** The engines' own light on the hull round them (the user: "have thruster actually give off light in the same color
 *  as it is"): one point light per ship at its nozzles, in the flame's colour, as strong as the throttle — a uniform of
 *  this ship's own materials, so every ship has it and no scene light is added (a three light costs every lit pixel of
 *  the frame, at any range). Lit physically (the material's own diffuse and specular), so the metal nozzle lips catch it. */
/** The hull's highlight knee (× white): above it, highlights compress logarithmically. Shared; tests flip it. */
// (1.5: at 3 a glint off the nose's leading edge, seen close from beside it, still bloomed into a haze a third of the frame
//  wide — 'the nose blown out', round 6's art critic. Frames alternating 3 / 1.5: the halo goes, the hull stays white;
//  same-frame chase views unchanged — nothing in VERDANT's, a few highlight pixels in RED MESA's.)
export const HL_KNEE = { value: 1.5 }
function engPatch(m: THREE.Material, u: EngU): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'eng-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uEngP;\nvarying vec3 vEngL;\nvarying vec3 vShipP;\nvarying vec3 vShipN;').replace('#include <project_vertex>', '#include <project_vertex>\nvEngL = (modelViewMatrix * vec4(uEngP, 1.0)).xyz - mvPosition.xyz;\nvShipP = transformed;\nvShipN = objectNormal;')
    // (uCut: another ship between the camera and you, screen-door faded — noise dither, which the temporal pass smooths:
    //  a friend's ship filled a third of the view from behind you — the UI critic, round 2.)
    sh.uniforms.uHlK = HL_KNEE
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uEngC;\nuniform float uCut;\nuniform float uHlK;\nuniform vec3 uNozP[3];\nuniform float uHeatK;\nvarying vec3 vEngL;\nvarying vec3 vShipP;\nvarying vec3 vShipN;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
      // The throat's heat (the liner critics: 'clean but flat; needs a hotter inner gradient'): faces inside a nozzle, facing
      // its axis, glow in the flame's colour, hotter the deeper in (ship space: +z forward, the exits at uNozP).
      if (uHeatK > 0.0 && uEngC.r + uEngC.g + uEngC.b > 0.0) {
        float hq = 0.0;
        for (int i = 0; i < 3; i++) {
          vec3 d = vShipP - uNozP[i];
          float rr = length(d.xy), nl = length(vShipN.xy);
          float inw = nl > 1e-3 && rr > 1e-3 ? dot(vShipN.xy / nl, -d.xy / rr) : 0.0;
          hq = max(hq, smoothstep(-0.02, 0.8, d.z) * (1.0 - smoothstep(1.0, 1.5, d.z)) * (1.0 - smoothstep(0.66, 0.78, rr)) * smoothstep(0.5, 0.9, inw) * smoothstep(0.3, 0.7, nl));
        }
        totalEmissiveRadiance += uEngC * uHeatK * hq * hq;
      }`).replace('void main() {', 'void main() {\n  if (uCut > 0.0 && fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) < uCut) discard;').replace('#include <lights_fragment_end>', `
      #if defined( RE_Direct )
      if (uEngC.r + uEngC.g + uEngC.b > 0.0) {
        float ed = length(vEngL);
        if (ed < 7.0) {
          IncidentLight el;
          el.direction = vEngL / max(ed, 1e-3);
          el.color = uEngC * smoothstep(7.0, 2.5, ed) / (1.0 + ed * ed * 0.5);
          el.visible = true;
          RE_Direct(el, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
        }
      }
      #endif
      // (The world's ambient and reflections half-grey on the hull: taken whole, the white hull read lime under VERDANT's
      //  green bounce, flat magenta under YAKOU's neon, lilac under CINDER's dusk — the art critics, rounds 3–4, 'keep the
      //  hull white'. The sun's own colour untouched: a dusk still warms it.)
      #if defined( RE_IndirectDiffuse )
      irradiance = mix(vec3(dot(irradiance, vec3(0.2126, 0.7152, 0.0722))), irradiance, 0.5);
      #endif
      #if defined( RE_IndirectSpecular )
      radiance = mix(vec3(dot(radiance, vec3(0.2126, 0.7152, 0.0722))), radiance, 0.65);
      #endif
      #if defined( USE_CLEARCOAT ) && defined( RE_IndirectSpecular )
      clearcoatRadiance = mix(vec3(dot(clearcoatRadiance, vec3(0.2126, 0.7152, 0.0722))), clearcoatRadiance, 0.5);
      #endif
      #include <lights_fragment_end>`).replace('#include <opaque_fragment>', `
      // (Highlights soft-capped — a log knee over HL_KNEE: a flat wing at the sun's mirror angle threw its clearcoat's glint at
      //  dozens of times white, and the bloom spread it into a halo bigger than the wing — "the hull blows out to a white
      //  blob", the blind critic, round 2. The shine stays; the blowout goes.)
      { float hl = dot(outgoingLight, vec3(0.2126, 0.7152, 0.0722)); if (hl > uHlK) outgoingLight *= (uHlK + log(1.0 + hl - uHlK)) / hl; }
      #include <opaque_fragment>`)
  }
}
type EngU = { uEngP: { value: THREE.Vector3 }; uEngC: { value: THREE.Color }; uCut: { value: number }; uNozP: { value: THREE.Vector3[] }; uHeatK: { value: number } }

/** Liveries drawn on the paint in the ship's own space (x across, y up, z nose-forward). */
function liveryPatch(m: THREE.MeshPhysicalMaterial, u: { uLiv: { value: number }; uLivC: { value: THREE.Color }; uLivC2: { value: THREE.Color } }): void {
  const prev = m.onBeforeCompile.bind(m), prevKey = m.customProgramCacheKey.bind(m)
  m.customProgramCacheKey = () => 'livery-' + prevKey()
  m.onBeforeCompile = (sh, r) => {
    prev(sh, r)
    Object.assign(sh.uniforms, u)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLivP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLivP = position;')
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLivP;\nuniform float uLiv;\nuniform vec3 uLivC;\nuniform vec3 uLivC2;').replace('#include <color_fragment>', `#include <color_fragment>
      float livMatte = 0.0;
      {
        vec3 q = vLivP; float ax = abs(q.x); float mk = 0.0; vec3 lc = uLivC;
        int L = int(uLiv + 0.5);
        if (L == 1) mk = (1.0 - smoothstep(0.1, 0.13, abs(ax - 0.34))) * smoothstep(0.15, 0.35, q.y);
        else if (L == 2) { mk = 1.0 - smoothstep(0.08, 0.14, q.y); lc = uLivC2; }
        else if (L == 3) mk = step(0.72, fract(q.z * 0.32 + ax * 0.42)) * step(-3.6, q.z);
        else if (L == 4) mk = max(smoothstep(1.6, 1.75, q.z), smoothstep(2.9, 3.05, ax));
        else if (L == 5) { vec3 c = floor(q * vec3(1.4, 2.2, 1.1)); float h = fract(sin(dot(c, vec3(12.9898, 78.233, 37.719))) * 43758.5453); mk = step(0.5, h); lc = uLivC2; }
        else if (L == 6) mk = max(1.0 - smoothstep(0.03, 0.05, abs(q.y - 0.28)), (1.0 - smoothstep(0.025, 0.045, ax)) * smoothstep(0.3, 0.45, q.y));
        else if (L == 7) {
          // RACE (the user, 2026-12-29: 'bolder liveries' — what the chase camera sees): the spine's top a dark carbon
          // deck edged by a team-colour pinstripe, a big swept team-colour chevron across each wing.
          // (v4: round 2 — the dark deck lost from the side, ahead and above to the plain twin stripes ('make the craft look
          //  longer'), whose fault was 'the wings bare white'. So: the twin nose-to-tail stripes, crisp and matte (no salmon
          //  wash), plus the bold wing chevrons on the flat panels; no deck.)
          float fq = length(fwidth(q)) * 0.75;
          float stripe = (1.0 - smoothstep(0.115 - fq, 0.115 + fq, abs(ax - 0.34))) * smoothstep(0.25 - fq * 2.0, 0.25 + fq * 2.0, q.y);   // (v5: a taped bottom edge, not an airbrushed fade)
          vec3 nS = normalize(vShipN);
          float flatP = smoothstep(0.8, 0.9, abs(nS.y));
          float cz = q.z + 0.85 * ax - 0.55, wing = smoothstep(0.66, 0.8, ax) * (1.0 - smoothstep(2.95, 3.05, ax)) * flatP;
          float chev = max(1.0 - smoothstep(0.28 - fq, 0.28 + fq, abs(cz)), 1.0 - smoothstep(0.1 - fq, 0.1 + fq, abs(cz - 0.62))) * wing;
          livMatte = max(stripe, chev) * 0.8;
          mk = max(stripe, chev);
        }
        diffuseColor.rgb = mix(diffuseColor.rgb, lc, mk);
      }`).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n      #ifdef USE_CLEARCOAT\n      material.clearcoat *= 1.0 - 0.85 * livMatte;\n      #endif\n      material.roughness = mix(material.roughness, 0.5, livMatte);')
  }
}

const _soot = new THREE.Color(0x17110d)
const _rime = new THREE.Color(0xdcecf7)


/** Each model's merged geometry, built once and shared by every craft flying it (ten racers rebuilt
 *  the same lofts: 760 ms of a world switch). Built in a worker (primeModels) so the page keeps
 *  drawing; built here if it is asked for first. Materials stay per craft (paint). */
interface ModelGeo { hi: [string, THREE.BufferGeometry][]; lo: [string, THREE.BufferGeometry][]; spec: ModelArrays['spec']; cut: HullCut; pieces: HullPiece[]; regions: boolean }
const MODEL_CACHE = new Map<number, ModelGeo>()

// ── the hull's regions: what a crash can tear off ──
// Every ship is cut the same way, by its own size: the nose (front fifth), each wing's outer part (past 60% of
// the half-span) and inner part (33–60%: with the side engine where it has one), the tail (the back sixth, in
// the middle), the core. A crash takes whole regions — the silhouette changes — and each comes away as a piece
// of the very same triangles (main.ts flies it, src/hullbreak.ts).
export const REGION = { NOSE: 0, TIP_L: 1, TIP_R: 2, WING_L: 3, WING_R: 4, TAIL: 5, CORE: 7 } as const
/** The pieces a crash can tear off, as region masks (x < 0 is _L). A wing is its tip and its inner part. */
export const PIECE = { NOSE: 1 << 0, TIP_L: 1 << 1, TIP_R: 1 << 2, WING_L: (1 << 1) | (1 << 3), WING_R: (1 << 2) | (1 << 4), TAIL: 1 << 5, ROOT_L: 1 << 3, ROOT_R: 1 << 4, CORE: 1 << 7 } as const
/** (ROOT_*: a wing's inner part alone, for a second hit after its tip has gone. CORE: only when a ship is blown
 *  apart whole — HUNT's craft lost — never torn off a hull that stays.) */
export const PIECES = [PIECE.NOSE, PIECE.TIP_L, PIECE.TIP_R, PIECE.WING_L, PIECE.WING_R, PIECE.TAIL, PIECE.ROOT_L, PIECE.ROOT_R, PIECE.CORE]
interface HullCut { noseZ: number; rearZ: number; outX: number; inX: number }
interface HullPiece { mask: number; pivot: THREE.Vector3; parts: [string, THREE.BufferGeometry][]; radius: number }
/** A torn line wanders: each cut zig-zags along its length (−1…1; a ship's cuts are its own, the same each time).
 *  (A table, linearly read: three sines a call, ~20 calls a vertex, ~150k vertices a fleet were +146 ms of boot.) */
const JAG_R = 48, JAG_N = 4096
const JAG = Float32Array.from({ length: JAG_N + 1 }, (_, i) => { const t = (i / JAG_N) * 2 * JAG_R - JAG_R; return 0.55 * Math.sin(t) + 0.3 * Math.sin(2.7 * t + 1.3) + 0.15 * Math.sin(6.1 * t + 0.4) })
const jag = (t: number): number => {
  const u = Math.min(JAG_N - 1e-6, Math.max(0, ((t + JAG_R) / (2 * JAG_R)) * JAG_N)), i = u | 0
  return JAG[i] + (JAG[i + 1] - JAG[i]) * (u - i)
}
/** The four cuts where they pass a point: nose and tail across the ship (by x), the wing cuts along it (by z, each
 *  side its own). */
const _cuts = new Float32Array(4)
function cutsAt(c: HullCut, x: number, z: number): Float32Array {
  _cuts[0] = c.noseZ + 0.5 * jag(x * 1.7)
  _cuts[1] = c.rearZ + 0.4 * jag(x * 2.1 + 4)
  _cuts[2] = c.outX + 0.34 * jag(z * 1.9 + (x < 0 ? 5 : 0))
  _cuts[3] = c.inX + 0.26 * jag(z * 2.3 + (x < 0 ? 9 : 2))
  return _cuts
}
function classify(x: number, z: number, k: Float32Array): number {
  if (z > k[0]) return REGION.NOSE
  const ax = Math.abs(x)
  if (ax > k[2]) return x < 0 ? REGION.TIP_L : REGION.TIP_R
  if (ax > k[3]) return x < 0 ? REGION.WING_L : REGION.WING_R
  if (z < k[1]) return REGION.TAIL
  return REGION.CORE
}
function regionOf(c: HullCut, x: number, z: number): number { return classify(x, z, cutsAt(c, x, z)) }
/** Where a hull is cut: by its own size (its bounds). */
function hullCut(hi: [string, THREE.BufferGeometry][]): HullCut {
  let hx = 0, z0 = 1e9, z1 = -1e9
  for (const [, g] of hi) {
    const p = g.attributes.position.array as Float32Array
    for (let i = 0; i < p.length; i += 3) { hx = Math.max(hx, Math.abs(p[i])); z0 = Math.min(z0, p[i + 2]); z1 = Math.max(z1, p[i + 2]) }
  }
  const len = z1 - z0
  return { noseZ: z1 - 0.2 * len, rearZ: z0 + 0.17 * len, outX: 0.6 * hx, inX: 0.33 * hx }
}
/** Each vertex: its triangle's region, and the nearest cut to another region — which, and how far (m). Done for a
 *  model the first time one of its ships loses a piece (~5 ms, in the crash's hit-stop): until then the hull's
 *  shader reads the attribute's default, which changes nothing — at boot it was 25–150 ms for the fleet. The pieces
 *  themselves are built when first torn off (buildPiece): most never are. */
function ensureRegions(G: ModelGeo): void {
  if (G.regions) return
  G.regions = true
  for (const [, g] of G.hi) regionPart(G, g)
}
/** One part's regions (skipped if done — primeHullRegions does them a part at a time while the page idles). */
function regionPart(G: ModelGeo, g: THREE.BufferGeometry): void {
  if (g.attributes.aReg) return
  const cut = G.cut
  {
    const p = g.attributes.position.array as Float32Array, n = p.length / 3
    const a = new Float32Array(n * 3)
    for (let t = 0; t < n; t += 3) {
      const o = t * 3
      const cx = (p[o] + p[o + 3] + p[o + 6]) / 3, cz = (p[o + 2] + p[o + 5] + p[o + 8]) / 3
      const r = classify(cx, cz, cutsAt(cut, cx, cz))
      for (let v = t; v < t + 3; v++) {
        const x = p[v * 3], z = p[v * 3 + 2]
        const k = cutsAt(cut, x, z)
        let nb = -1, nd = 0.6
        const rv = classify(x, z, k)
        if (rv !== r) { nb = rv; nd = 0 }
        else {
          // Each cut's distance, and what lies just across it (the same cuts: a hair's step changes them nothing).
          const ax = Math.abs(x), sx = x < 0 ? -1 : 1
          const dN = Math.abs(z - k[0]), dR = Math.abs(z - k[1]), dO = Math.abs(ax - k[2]), dI = Math.abs(ax - k[3])
          if (dN < nd) { const r2 = classify(x, z < k[0] ? k[0] + 0.01 : k[0] - 0.01, k); if (r2 !== r) { nb = r2; nd = dN } }
          if (dR < nd) { const r2 = classify(x, z < k[1] ? k[1] + 0.01 : k[1] - 0.01, k); if (r2 !== r) { nb = r2; nd = dR } }
          if (dO < nd) { const r2 = classify(sx * (ax < k[2] ? k[2] + 0.01 : k[2] - 0.01), z, k); if (r2 !== r) { nb = r2; nd = dO } }
          if (dI < nd) { const r2 = classify(sx * (ax < k[3] ? k[3] + 0.01 : k[3] - 0.01), z, k); if (r2 !== r) { nb = r2; nd = dI } }
        }
        a[v * 3] = r; a[v * 3 + 1] = nb; a[v * 3 + 2] = nd
      }
    }
    g.setAttribute('aReg', new THREE.BufferAttribute(a, 3))
  }
}
/** The fleet's hull regions, a part at a time while the page is idle (after boot): so a rival's first crash in a
 *  race does not stop the frame to compute them (a 12.7 ms step, measured — audit, 2026-11-28). A crash before
 *  this is done still gets them, on the spot (ensureRegions). */
export function primeHullRegions(models: number[]): void {
  const jobs: [ModelGeo, THREE.BufferGeometry][] = []
  for (const m of new Set(models)) { const G = MODEL_CACHE.get(m); if (G && !G.regions) for (const [, g] of G.hi) jobs.push([G, g]) }
  const idle: (f: () => void) => void = typeof requestIdleCallback === 'function' ? (f) => requestIdleCallback(f, { timeout: 3000 }) : (f) => setTimeout(f, 60)
  const next = (): void => {
    const job = jobs.shift()
    if (!job) return
    regionPart(job[0], job[1])
    if (job[0].hi.every(([, g]) => g.attributes.aReg)) job[0].regions = true
    idle(next)
  }
  idle(next)
}
/** A piece (a PIECE mask): its triangles out of every part, about its own centre — built the first time any ship
 *  of this model loses it, then kept. */
function buildPiece(G: ModelGeo, mask: number): HullPiece {
  const hit = G.pieces.find((q) => q.mask === mask)
  if (hit) return hit
  ensureRegions(G)
  const parts: [string, Float32Array, Float32Array, Float32Array][] = []
  const c = new THREE.Vector3()
  let cn = 0
  for (const [key, g] of G.hi) {
    const p = g.attributes.position.array as Float32Array, nm = g.attributes.normal.array as Float32Array, a = g.attributes.aReg.array as Float32Array
    const keep: number[] = []
    for (let t = 0; t < p.length / 3; t += 3) if (mask & (1 << a[t * 3])) keep.push(t)
    if (!keep.length) continue
    const P = new Float32Array(keep.length * 9), N = new Float32Array(keep.length * 9), A = new Float32Array(keep.length * 9)
    // (Copied by index: three subarray views a triangle — tens of thousands of objects — and a bounding sphere walked
    //  again below made a rival's crash a 4–7 ms frame, with no hit-stop to hide it — sectionprof + a CPU profile.)
    for (let k = 0; k < keep.length; k++) {
      const o = keep[k] * 3, d = k * 9
      for (let j = 0; j < 9; j++) { P[d + j] = p[o + j]; N[d + j] = nm[o + j]; A[d + j] = a[o + j] }
      for (let v = 0; v < 3; v++) { A[d + v * 3] += 8; c.x += P[d + v * 3]; c.y += P[d + v * 3 + 1]; c.z += P[d + v * 3 + 2]; cn++ }
    }
    parts.push([key, P, N, A])
  }
  c.divideScalar(Math.max(1, cn))
  let radius = 0.5
  let r2 = 0.25
  const geos = parts.map(([key, P, N, A]): [string, THREE.BufferGeometry] => {
    for (let i = 0; i < P.length; i += 3) { const x = (P[i] -= c.x), y = (P[i + 1] -= c.y), z = (P[i + 2] -= c.z), q = x * x + y * y + z * z; if (q > r2) r2 = q }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(P, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(N, 3))
    g.setAttribute('aReg', new THREE.BufferAttribute(A, 3))
    return [key, g]
  })
  radius = Math.sqrt(r2)
  // (Every part about the same centre: one sphere round them all serves each.)
  for (const [, g] of geos) g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius)
  const piece = { mask, pivot: c, parts: geos, radius }
  G.pieces.push(piece)
  return piece
}
function fromArrays(m: ModelArrays): ModelGeo {
  const geo = ([key, p, n]: [string, Float32Array, Float32Array]): [string, THREE.BufferGeometry] => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(p, 3))
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3))
    g.computeBoundingSphere()
    return [key, g]
  }
  const hi = m.hi.map(geo)
  return { hi, lo: m.lo.map(geo), spec: m.spec, cut: hullCut(hi), pieces: [], regions: false }
}
function modelGeo(model: number): ModelGeo {
  let m = MODEL_CACHE.get(model)
  if (!m) { m = fromArrays(buildModelArrays(model)); MODEL_CACHE.set(model, m) }
  return m
}
/** Build these models' geometry in a worker; resolves when they are all cached (or built here if a
 *  worker cannot start). */
export async function primeModels(models: number[]): Promise<void> {
  // Blender-built ships: fetched and read here (a few hundred KB, no maths); the rest in the worker.
  await Promise.all(models.filter((m) => GLB_MODELS[m] && !MODEL_CACHE.has(m)).map((m) => loadShipGlb(m).then((a) => { MODEL_CACHE.set(m, fromArrays(a)) }).catch((e) => console.warn('ship glb', m, e))))
  return primeProcedural(models)
}
function primeProcedural(models: number[]): Promise<void> {
  const want = models.filter((m) => !MODEL_CACHE.has(m))
  if (!want.length) return Promise.resolve()
  return new Promise((done) => {
    let w: Worker
    try { w = new Worker(new URL('./shipworker.ts', import.meta.url), { type: 'module' }) } catch { for (const m of want) modelGeo(m); done(); return }
    let left = want.length
    const finish = () => { w.terminate(); done() }
    w.onmessage = (e: MessageEvent<ModelArrays>) => { if (!MODEL_CACHE.has(e.data.model)) MODEL_CACHE.set(e.data.model, fromArrays(e.data)); if (--left === 0) finish() }
    w.onerror = () => { for (const m of want) modelGeo(m); finish() }
    w.postMessage(want)
  })
}

const NUM_OUTLINE = !(typeof location !== 'undefined' && new URLSearchParams(location.search).get('numo') === '0')
function numberTexture(text: string, color: string): THREE.Texture {
  const c = document.createElement('canvas')
  c.width = 128; c.height = 128
  const x = c.getContext('2d')!
  x.font = 'bold 92px "Chakra Petch", system-ui, sans-serif'
  x.textAlign = 'center'
  x.textBaseline = 'middle'
  // A contrasting outline (the colour critic, 2026-12-29: VANGUARD's pink '11' vanished on its own pink CHEVRON panel):
  // dark round a bright trim, light round a dark one, so the number reads on any livery. ?numo=0: no outline (A/B).
  if (NUM_OUTLINE) {
    const k = new THREE.Color(color), lum = 0.2126 * k.r + 0.7152 * k.g + 0.0722 * k.b
    x.lineJoin = 'round'; x.lineWidth = 9
    x.strokeStyle = lum > 0.25 ? 'rgba(12,14,18,0.92)' : 'rgba(238,240,244,0.92)'
    x.strokeText(text, 64, 70)
  }
  x.fillStyle = color
  x.fillText(text, 64, 70)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 4
  return t
}

/** The exhaust (two draws for all three nozzles: a soft outer sheath, a hot core). Each plume is a tube shaped in the
 *  vertex shader — a gentle swell off the nozzle, then a taper — stretched by throttle, burner and speed (uLen: "it gets
 *  longer with speed like it's getting left behind as well as it's pushing more power", the user), its far end swept back
 *  by the craft's turning (uLag: the plume trails where the ship was). Shading: a white-hot throat, shock diamonds down
 *  the core under power, the gas flowing back along it (noise carried downstream at a rate set by the speed, not a
 *  strobe), breaking up toward the tip. (2026-12-13: it was a pair of plain cones, a sin() flicker, the diamonds a sine
 *  band.) */
function flameMaterial(core: THREE.Color, edge: THREE.Color, inner: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, // (additive, alpha left alone: as AdditiveBlending it wrote alpha 1 into BLACK ICE's mirror target and drew a black box there — the art critic, round 3)
    side: THREE.DoubleSide,
    defines: inner ? { FLAME_CORE: '' } : {},
    uniforms: {
      uThrottle: { value: 0 }, uBoost: { value: 0 }, uTime: { value: 0 }, uFlow: { value: 0 },
      uLen: { value: 1 }, uWid: { value: 1 }, uNz: { value: NOZZLE_Z }, uLag: { value: new THREE.Vector2() },
      uCore: { value: core }, uEdge: { value: edge }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uTintA: { value: 0 },
      tNoise: { value: NOISE_TEX }, uEvFog: EV_U.uEvFog,
    },
    vertexShader: /* glsl */ `
      attribute vec2 aCenter;
      attribute float aR;
      attribute float aDz;
      attribute vec4 aSoft;
      uniform float uLen, uWid, uNz;
      uniform vec2 uLag;
      varying vec4 vSoft;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vAx;
      varying float vDepth;
      void main() {
        vUv = uv;
        vSoft = aSoft;
        float t = uv.y;
        vAx = normalize(normalMatrix * vec3(0.0, 0.0, 1.0));
        // A plume's outline: out a little off the nozzle, then in to a point (a straight cone read as a traffic cone).
        float prof = pow(1.0 - t, 0.62) * (1.0 + 0.7 * t * (1.0 - t));
        vec3 p = vec3(aCenter + position.xy * aR * uWid * prof, uNz + aDz - t * uLen);
        // Swept back by the turn: the far end lags where the ship was.
        p.xy += uLag * t * t * uLen;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        // (The tube's normal from its own outline: round, tipped back by the taper.)
        vec3 n = normalize(vec3(position.xy, aR * uWid * 0.7 / max(uLen, 0.3)));
        vN = normalize(normalMatrix * n);
        vV = normalize(-mv.xyz);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uThrottle, uBoost, uTime, uFlow, uLen;
      varying float vDepth;
      uniform vec3 uCore, uEdge, uTint;
      uniform float uTintA;
      uniform sampler2D tNoise;
      uniform vec4 uEvFog;
      varying vec2 vUv;
      varying vec3 vN;
      varying vec3 vV;
      varying vec3 vAx;
      varying vec4 vSoft;
      void main() {
        float t = vUv.y;
        // How squarely the tube's side faces you — and, looked at from behind (or ahead), down its length: a gas is
        // brightest where you look through the most of it, so end-on it is a full glowing disc, not a dark-centred ring.
        float endOn = abs(dot(normalize(vAx), vV));
        #ifdef FLAME_CORE
        float facing = max(clamp(abs(dot(vN, vV)), 0.0, 1.0), endOn * endOn * (1.0 - 0.5 * t));
        #else
        float facing = max(clamp(abs(dot(vN, vV)), 0.0, 1.0), endOn * endOn * 0.25 * (1.0 - t));
        #endif
        // The gas flowing back: noise carried down the plume (uFlow: metres travelled), finer toward the nozzle.
        // (Round the tube a whole number of the noise's tiles: no seam where its texture coordinate wraps.)
        float n1 = texture2D(tNoise, vec2(vUv.x, (t * uLen * 0.9 - uFlow) * 0.07)).r;
        float n2 = texture2D(tNoise, vec2(vUv.x * 2.0 + 0.5, (t * uLen * 2.3 - uFlow * 1.7) * 0.07)).r;
        float turb = n1 * 0.65 + n2 * 0.35;
        float power = 0.3 + 0.7 * uThrottle;
        #ifdef FLAME_CORE
          // The core: white-hot at the throat, cooling to the flame's colour; shock diamonds under power (spaced ~1.1 m,
          // drifting a little), gone toward the tip.
          float body = pow(facing, 1.1);
          float throat = exp(-t * 9.0);
          float fade = pow(clamp(1.0 - t, 0.0, 1.0), 1.4);
          // (Diamonds on the burner only, few and soft, in the first part of the core — at every throttle, every 1.1 m down
          //  the whole plume, they read as stacked discs: the critic.)
          float dp = fract(t * uLen / 1.3 - uTime * 0.6);
          float dia = exp(-(dp - 0.5) * (dp - 0.5) * 40.0) * smoothstep(0.45, 0.05, t) * 0.4 * uBoost;
          float br = fade * (0.5 + 0.35 * turb) + throat * 0.6 + dia * 0.5;
          // (White only at the throat and in the axis of the core; its own colour elsewhere — the blue blew out to white.)
          vec3 c = mix(uEdge, uCore, clamp(throat * 1.1 + dia + (1.0 - t) * 0.15, 0.0, 1.0) * facing) * br * body * 0.62;
        #else
          // The sheath: soft at its edges, its gas breaking up toward the tip.
          float body = pow(facing, 1.8);
          float fade = pow(clamp(1.0 - t, 0.0, 1.0), 1.6);
          float brk = smoothstep(0.25 + 0.5 * turb, 1.0, t);
          float br = fade * (0.4 + 0.7 * turb) * (1.0 - 0.6 * brk) + exp(-t * 10.0) * 0.2;
          // (Its own colour, saturated: the core carries the white.)
          // (Bright enough that its bloom still lays the warm glow round and behind the ship the user liked — at 0.6 the
          //  race start's orange pool was gone.)
          vec3 c = mix(uEdge, uCore, clamp(0.1 + (1.0 - t) * 0.3 * body, 0.0, 1.0) * (1.0 - vSoft.w)) * br * body * 1.0;
        #endif
        // A tint: a rival's colour, or the drift charge's, brighter at the core.
        c = mix(c, uTint * br * body * 1.1, uTintA);
        // (Per nozzle: a fade-in over its first vSoft.x metres and a gain — HALO's wide ion sheath, a glow round the spike, not
        //  a hard-edged white tube out of the exit.)
        c *= (vSoft.x > 0.0 ? smoothstep(0.0, vSoft.x, t * uLen) : 1.0) * vSoft.y;
        // (…and pulse rings travelling back along it, 1.6 m apart at 5 m/s — about 3 a second past any point, soft, gone
        //  toward the tip: HALO's ion beat, the critic's 'pulse rings, subtle, not strobing'. vSoft.w: its colour pulled
        //  toward the flame's deep edge colour — a coloured sheath round the white core.)
        if (vSoft.z > 0.0) { float q = fract((t * uLen - uTime * 5.0) / 1.6) - 0.5; c *= 1.0 + vSoft.z * exp(-q * q * 60.0) * smoothstep(0.0, 0.06, t) * (1.0 - t); }
        // (Faded out within a few metres of the camera: a low view behind a long plume looked along its shell — flat
        //  see-through sheets across the frame, the critic.)
        // (Dimmed by an event's fog like light through it: a rival kilometres off in a storm or the ash had its hull fogged
        //  away and its flame left at full strength — bloomed into "a lamp / a second sun" in the cloud, both critics.)
        gl_FragColor = vec4(c * power * smoothstep(1.5, 5.0, vDepth) * (uEvFog.w > 0.0 ? exp(-vDepth * uEvFog.w) : 1.0), 1.0);
      }`,
  })
}

/** Unit tubes (radius 1, 12 rings along the length, uv.y 0 at the nozzle → 1 at the tip), one per nozzle: shaped and
 *  stretched in the vertex shader. dz: each plume's start ahead of nz; soft: its fade-in (metres), gain, pulse rings and
 *  pull toward the edge colour; a nozzle whose
 *  scale is 0 gets no tube. */
function flameGeometry(radius: number, nozzles: [number, number][], nz: number, scale?: number[], square?: number[], dz?: number[], soft?: [number, number, number, number][]): THREE.BufferGeometry {
  const list: THREE.BufferGeometry[] = []
  for (const [i, [x, y]] of nozzles.entries()) {
    if (scale?.[i] === 0) continue
    const g = new THREE.CylinderGeometry(1, 1, 1, 18, 12, true)
    // (Cylinder: y up, uv.y 1 at the top. Laid along z, the top at the nozzle — uv.y flipped so 0 is the nozzle.)
    g.rotateX(-Math.PI / 2)
    const uv = g.attributes.uv as THREE.BufferAttribute, pos = g.attributes.position as THREE.BufferAttribute
    const n = pos.count
    const c = new Float32Array(n * 2), r = new Float32Array(n)
    g.setAttribute('aDz', new THREE.BufferAttribute(new Float32Array(n).fill(dz?.[i] ?? 0), 1))
    { const sv = soft?.[i] ?? [0, 1, 0, 0], a = new Float32Array(n * 4); for (let k = 0; k < n; k++) a.set(sv, k * 4); g.setAttribute('aSoft', new THREE.BufferAttribute(a, 4)) }
    for (let k = 0; k < n; k++) {
      uv.setY(k, 1 - uv.getY(k))
      // (A squared plume from a square-cornered exhaust: the circle remapped to a squircle, n = 4 — a round flame out of
      //  BRUTE's square throats read as 'a placeholder', the critic.)
      //  (A value above 1 widens it into a slot: VANGUARD's centre exhaust.)
      if (square?.[i]) { const px = pos.getX(k), py = pos.getY(k); pos.setXY(k, Math.sign(px) * Math.sqrt(Math.abs(px)) * square[i], Math.sign(py) * Math.sqrt(Math.abs(py))) }
      // (x, y: the unit circle; the vertex shader puts z along the plume itself.)
      c[k * 2] = x; c[k * 2 + 1] = y; r[k] = radius * (scale?.[i] ?? 1)
    }
    g.setAttribute('aCenter', new THREE.BufferAttribute(c, 2))
    g.setAttribute('aR', new THREE.BufferAttribute(r, 1))
    g.deleteAttribute('normal')
    list.push(g)
  }
  void nz
  return mergeGeometries(list)
}

/** A ghost's parts are drawn after every other translucent thing (its depth pre-pass first, then its body, then its
 *  flames), so what's behind it shows through and its pre-pass hides nothing drawn after it. */
const GHOST_ORDER = 20
/** A ghost's flames at this share of their light (full, they bloomed in the board's preview). */
const GHOST_FLAME = 0.45
/** A ghost's fresnel rim (Craft.setGhost): a cool light at its silhouette, and a touch more opacity there, so every ship's
 *  ghost reads as one — its hull keeps its own colour inside it. */
function ghostRim(u: { uRimC: { value: THREE.Color }; uRimK: { value: number } }): (s: THREE.WebGLProgramParametersWithUniforms) => void {
  return (s) => {
    s.uniforms.uRimC = u.uRimC; s.uniforms.uRimK = u.uRimK
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRimC;\nuniform float uRimK;')
      .replace('#include <opaque_fragment>', `{ float rimF = pow(1.0 - clamp(abs(dot(normal, normalize(vViewPosition))), 0.0, 1.0), 3.0);
        outgoingLight += uRimC * rimF * uRimK;
        diffuseColor.a = clamp(diffuseColor.a + rimF * 0.3 * uRimK, 0.0, 1.0); }
      #include <opaque_fragment>`)
  }
}

export class Craft {
  readonly root = new THREE.Group()
  /** Banks and pitches; root carries position + heading. */
  readonly body = new THREE.Group()
  private readonly hi = new THREE.Group()
  private readonly lo = new THREE.Group()
  readonly nozzles: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]
  readonly wingtips: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3()]
  readonly sidePuffs: THREE.Vector3[] = [new THREE.Vector3(), new THREE.Vector3()]
  private mats!: Record<string, THREE.Material>
  private numMat!: THREE.MeshBasicMaterial
  private flames: THREE.Mesh[] = []
  model = -1
  private readonly flameMat: THREE.ShaderMaterial
  private readonly innerMat: THREE.ShaderMaterial
  private readonly glow: THREE.MeshBasicMaterial
  private readonly ionU: IonU = { uIonA: { value: new THREE.Color() }, uIonB: { value: new THREE.Color() }, uIonC: { value: new THREE.Color() }, uIonG: { value: new THREE.Vector4(0, 1.05, 0.741, 0.530) }, uIonRim: { value: 0.18 }, uIonS: { value: new THREE.Vector4(0.12, 0.5, 0.38, 0.82) }, uIonS2: { value: new THREE.Vector2(0.8, 1) }, uIonSpk: { value: new THREE.Vector2(-2.32, 1) } }
  readonly cone: THREE.Mesh
  private readonly coneMat: THREE.ShaderMaterial

  private noseM = new Map<number, [number, number]>()
  /** How far the nose is ahead of the root (m, z forward): the hull's furthest point, flames aside (per model). */
  nose(): number { return this.ends()[0] }
  /** How far the tail is behind the root (m, negative): the hull's rearmost point, flames aside (per model). */
  tail(): number { return this.ends()[1] }
  private ends(): [number, number] {
    const got = this.noseM.get(this.model)
    if (got !== undefined) return got
    this.root.updateMatrixWorld(true)
    const inv = new THREE.Matrix4().copy(this.body.matrixWorld).invert(), m = new THREE.Matrix4(), v = new THREE.Vector3()
    let z = 0, z0 = 0
    this.hi.traverse((o) => {
      const me = o as THREE.Mesh
      if (!me.isMesh || this.flames.includes(me) || !me.geometry) return
      const g = me.geometry; if (!g.boundingBox) g.computeBoundingBox()
      const b = g.boundingBox!; m.multiplyMatrices(inv, me.matrixWorld)
      for (let i = 0; i < 8; i++) { v.set(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z).applyMatrix4(m); z = Math.max(z, v.z); z0 = Math.min(z0, v.z) }
    })
    const e: [number, number] = [z + this.body.position.z, z0 + this.body.position.z]
    this.noseM.set(this.model, e)
    return e
  }

  /** model: an index into MODELS. */
  constructor(env: THREE.Texture, paint: Paint = { body: 0xeef1f4, trim: 0xff5a14, number: '07' }, model = 0) {
    this.root.add(this.body)
    this.body.add(this.hi, this.lo)
    const mats: Record<string, THREE.Material> = {
      // (Shell surfaces double-sided: an open loft end can never show as a see-through hole.)
      paint: new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: paint.body, roughness: 0.16, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.04, envMap: env, envMapIntensity: 1.7 }),
      trim: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: paint.trim, roughness: 0.2, metalness: 0.45, emissive: paint.trim, emissiveIntensity: 0.18, envMap: env, envMapIntensity: 1.5 }),
      // (Lifted from 0x15171b, with a weave (carbonPatch): near-black mirror metal, it took a dark sky at dusk and in space
      //  and read side-on as 'a flat black square — a hole, a missing texture', the critics of rounds 14 and 15; the user
      //  picked a lighter carbon with a weave, 2026-12-28.)
      // (Lacquered weave, not metal: at 0.75 metalness it was all mirror — the lighter colour and the weave never showed.)
      // (0x4e535c: hex is sRGB — 0x262a31 came to 0.02 linear, still black.)
      carbon: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x4e535c, roughness: 0.34, metalness: 0.25, envMap: env, envMapIntensity: 1.3 }),
      metal: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x9aa0a8, roughness: 0.12, metalness: 1, envMap: env, envMapIntensity: 1.5 }),
      // (Brushed steel for machined casings: 'metal' is a mirror, and the steel compressor ribs in it read 'too shiny, a bottle
      //  grip, a spring' — the casing critics, 2026-12-28.)
      steel: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x8b9199, roughness: 0.42, metalness: 1, envMap: env, envMapIntensity: 1.3 }),
      // (Tinted and see-through: the pilot shows inside.)
      // (Smoked: a pale see-through canopy read as clear plastic on the white ships.)
      // (See-through: the pilot's helmet shows inside — a tinted, glossy, mostly clear canopy.)
      // (Tinted and reflective, the pilot a shape behind it: at 0.38 the clear bowl read 'a ping-pong-ball pilot under a
      //  goldfish-bowl canopy' — the fleet critic, 2026-12-28. ?gl=0 for the old glass.)
      glass: GLASS_OLD ? new THREE.MeshPhysicalMaterial({ color: 0x2a3b4c, roughness: 0.12, metalness: 0.2, clearcoat: 1, envMap: env, envMapIntensity: 1.2, transparent: true, opacity: 0.38, depthWrite: false })
        : new THREE.MeshPhysicalMaterial({ color: 0x1a2733, roughness: 0.05, metalness: 0.35, clearcoat: 1, clearcoatRoughness: 0.02, envMap: env, envMapIntensity: 1.9, transparent: true, opacity: 0.64, depthWrite: false }),
      brass: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0xb8863b, roughness: 0.3, metalness: 0.9, envMap: env, envMapIntensity: 1.4 }),
      helmet: new THREE.MeshPhysicalMaterial({ color: 0xf4f4f2, roughness: 0.25, metalness: 0.1, clearcoat: 1, envMap: env, envMapIntensity: 1.3 }),
      gun: new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x3b4048, roughness: 0.34, metalness: 0.8, envMap: env, envMapIntensity: 1.3 }),
    }
    // 'bare': the hull paint without the livery pattern (the paint's own colour and finish, panel seams, wear) — for parts
    // a position-painted stripe would cross like ribbon (HALO's ring: 'the crosswise ring stripes read as gift ribbon').
    mats.bare = (mats.paint as THREE.MeshPhysicalMaterial).clone()
    // 'belly': HALO's underside and leading edges — the body colour darkened toward navy (setPaint), its finish, no livery:
    // the light breaks at the chine (the HALO critic, pass 2: 'a thin ink line, the same light above and below').
    mats.belly = (mats.paint as THREE.MeshPhysicalMaterial).clone()
    // 'grid': HALO's ion grid (gridPatch) — dark lit metal, melting into the core's glow as it gets small on screen.
    mats.grid = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, color: 0x1a2230, roughness: 0.75, metalness: 0.2, envMap: env, envMapIntensity: 0.4 })   // (dull: its holes' walls caught the sky as bright slivers)
    for (const m of Object.values(mats)) patchStandard(m as THREE.MeshStandardMaterial)
    liveryPatch(mats.paint as THREE.MeshPhysicalMaterial, this.livU)
    for (const m of Object.values(mats)) damagePatch(m, this.dmgU)
    for (const m of Object.values(mats)) engPatch(m, this.engU)
    gridPatch(mats.grid as THREE.MeshStandardMaterial, this.ionU)
    carbonPatch(mats.carbon)
    panelPatch(mats.paint)
    panelPatch(mats.bare)
    panelPatch(mats.belly)
    this.charMats = [mats.paint, mats.bare, mats.belly, mats.trim, mats.metal, mats.steel].map((m) => ({ m: m as THREE.MeshStandardMaterial, base: (m as THREE.MeshStandardMaterial).color.clone() }))
    this.glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1.6, 3.2) })
    mats.glow = this.glow
    mats.hot = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 0.42, 0.1) })
    // HALO's ion face: a saturated electric blue (glow's 0.3/1.6/3.2 tone-maps to 'a pale ice-white disc' — the HALO critic)
    // HALO's ion core takes the exhaust's colours (set in setPaint): 'ion' the flame's deep edge colour, 'ionc' its
    // white-hot core — a fixed blue core over the default amber plume read as 'a painted bullseye' (the HALO critic).
    mats.ion = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.0, 0.5, 0.1) })
    mats.ionc = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 1.5, 0.8) })
    ionPatch(mats.ionc as THREE.MeshBasicMaterial, this.ionU)
    // (×3.2, not ×2.4: the light strips bloom from the chase camera in daylight; at ×4.5 the orange blew out to 'mustard'.)
    mats.neon = new THREE.MeshBasicMaterial({ color: new THREE.Color(paint.trim).multiplyScalar(3.2) })
    for (const k of ['glow', 'hot', 'neon', 'ion', 'ionc']) gonePatch(mats[k], this.dmgU)

    this.mats = mats
    this.farLit.envMap = env
    patchStandard(this.farLit)
    this.numMat = new THREE.MeshBasicMaterial({ map: numberTexture(paint.number, '#' + new THREE.Color(paint.trim).getHexString()), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })
    this.flameMat = flameMaterial(new THREE.Color(2.2, 1.5, 0.8), new THREE.Color(2.0, 0.5, 0.1), false)
    this.innerMat = flameMaterial(new THREE.Color(2.6, 2.3, 2.0), new THREE.Color(1.3, 1.1, 1.6), true)
    this.setModel(model)
    this.lo.visible = false
    this.setPaint(paint)

    // The vapour cone: a pale shell, flashed as each Mach number breaks.
    this.coneMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: { uA: { value: 0 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vD;
        void main() { vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); vD = -mv.z; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `
        uniform float uA; uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vD;
        void main() {
          float rim = 1.0 - abs(dot(vN, vV));
          float wisp = 0.6 + 0.4 * sin(vUv.x * 40.0 + uTime * 30.0) * sin(vUv.y * 9.0 - uTime * 20.0);
          float a = uA * rim * rim * wisp * smoothstep(0.0, 0.3, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));
          // (Soft at its silhouette, and faded close to the lens: from a camera beside the craft the shell's edge-on
          //  sides drew as two hard white wedges, one down over the sand, one up into the sky — "broken geometry", the
          //  blind critic.)
          a *= (1.0 - smoothstep(0.8, 1.0, rim)) * smoothstep(5.0, 16.0, vD);
          gl_FragColor = vec4(vec3(1.4, 1.45, 1.5), a * 0.6);
        }`,
    })
    const coneGeo = new THREE.ConeGeometry(4.6, 7, 40, 1, true)
    coneGeo.rotateX(Math.PI / 2) // apex forward
    this.cone = new THREE.Mesh(coneGeo, this.coneMat)
    this.cone.position.set(0, 0.4, -1.4)
    this.cone.visible = false
    this.body.add(this.cone)
  }

  /** The engines' light on the hull (engPatch): where (the nozzles' middle, just behind them), its colour × strength. */
  private readonly engU: EngU = { uEngP: { value: new THREE.Vector3(0, 0.4, NOZZLE_Z - 0.7) }, uEngC: { value: new THREE.Color(0, 0, 0) }, uCut: { value: 0 },
    uNozP: { value: [new THREE.Vector3(0, 0, -99), new THREE.Vector3(0, 0, -99), new THREE.Vector3(0, 0, -99)] }, uHeatK: { value: THROAT_HEAT } }
  /** How much of this ship is screen-door cut away (0 none … 1 all): another ship close in front of the camera. */
  setCut(v: number): void { this.engU.uCut.value = v }
  /** This ship's flame light colour (the palette's), the nozzle cores' own colour, and the gas's travel down the plume. */
  private readonly engCol = new THREE.Color(1, 0.42, 0.12)
  private readonly hotBase = new THREE.Color(1.5, 0.42, 0.1)
  private flow = 0
  private flowT = -1
  private readonly phase = Math.random() * 100
  private tintC = new THREE.Color(); private tintA = 0
  /** Repaint live: body, team colour (trim, neon, number). */
  private readonly livU = { uLiv: { value: 0 }, uLivC: { value: new THREE.Color() }, uLivC2: { value: new THREE.Color() } }
  setPaint(p: Paint): void {
    const m = this.mats
    // Livery: the trim colour (split and camo use a darker body tone).
    this.livU.uLiv.value = p.livery ?? 0
    this.livU.uLivC.value.set(p.trim)
    this.livU.uLivC2.value.set(p.body).multiplyScalar(0.45).lerp(new THREE.Color(0x15171b), 0.3)
    if ((p.livery ?? 0) === 2) this.livU.uLivC2.value.set(p.trim).multiplyScalar(0.85)
    // Finish.
    const pm = m.paint as THREE.MeshPhysicalMaterial
    const F = [
      { r: 0.16, mt: 0.35, cc: 1, ccr: 0.04, env: 1.7, ir: 0 },
      { r: 0.6, mt: 0.05, cc: 0, ccr: 0.5, env: 0.7, ir: 0 },
      { r: 0.28, mt: 0.85, cc: 0.6, ccr: 0.1, env: 1.6, ir: 0 },
      { r: 0.05, mt: 1, cc: 1, ccr: 0.02, env: 2.3, ir: 0 },
      { r: 0.2, mt: 0.3, cc: 1, ccr: 0.05, env: 1.8, ir: 1 },
    ][p.finish ?? 0] ?? { r: 0.16, mt: 0.35, cc: 1, ccr: 0.04, env: 1.7, ir: 0 }
    const irChanged = (pm.iridescence > 0) !== (F.ir > 0)
    pm.roughness = F.r; pm.metalness = F.mt; pm.clearcoat = F.cc; pm.clearcoatRoughness = F.ccr; pm.envMapIntensity = F.env
    pm.iridescence = F.ir; pm.iridescenceIOR = 1.6; pm.iridescenceThicknessRange = [200, 600]
    if (irChanged) pm.needsUpdate = true
    for (const bm of [m.bare, m.belly] as (THREE.MeshPhysicalMaterial | undefined)[]) {
      if (bm) { bm.roughness = F.r; bm.metalness = F.mt; bm.clearcoat = F.cc; bm.clearcoatRoughness = F.ccr; bm.envMapIntensity = F.env; bm.iridescence = F.ir; bm.iridescenceIOR = 1.6; bm.iridescenceThicknessRange = [200, 600]; if (irChanged) bm.needsUpdate = true } }
    // Exhaust.
    const fl = FLAME_COLS[p.flame ?? 0] ?? FLAME_COLS[0]
    this.flameMat.uniforms.uCore.value.setRGB(...fl[0]); this.flameMat.uniforms.uEdge.value.setRGB(...fl[1])
    this.innerMat.uniforms.uCore.value.setRGB(...fl[0]).multiplyScalar(1.15); this.innerMat.uniforms.uEdge.value.setRGB(fl[0][0] * 0.6, fl[0][1] * 0.6, fl[0][2] * 0.7)
    ;(m.hot as THREE.MeshBasicMaterial).color.setRGB(...(HOT_COLS[p.flame ?? 0] ?? HOT_COLS[0]))
    ;(m.ion as THREE.MeshBasicMaterial | undefined)?.color.setRGB(...fl[1]); (m.ionc as THREE.MeshBasicMaterial | undefined)?.color.setRGB(...fl[0])
    { // the ion core's ramp, scaled per flame so each reads equally bright (blue at amber's gain was 'a milky veil')
      const [k, mid, rim, mg, cg, sg] = ION_RAMP[p.flame ?? 0] ?? ION_RAMP[0]
      this.ionU.uIonSpk.value.y = sg
      this.ionU.uIonA.value.setRGB(...fl[0]).multiplyScalar(cg * k)
      this.ionU.uIonB.value.setRGB(...fl[0]).lerp(_ionE.setRGB(...fl[1]), mid).multiplyScalar(mg * k)
      this.ionU.uIonC.value.setRGB(...fl[1]).multiplyScalar(0.8 * k); this.ionU.uIonRim.value = rim
      const st = ION_STOPS[p.flame ?? 0] ?? ION_STOPS[0]; this.ionU.uIonS.value.set(st[0], st[1], st[2], st[3]); this.ionU.uIonS2.value.set(st[4], st[5]) }   // (the old flat disc: ×2.2 'a 100 W lightbulb'; ×1: at ×1 the core measured 253/240/212 — the hull's white, no bloom: 'just white paint')
    this.hotBase.setRGB(...(HOT_COLS[p.flame ?? 0] ?? HOT_COLS[0]))
    this.engCol.setRGB(...(FLAME_LIGHT[p.flame ?? 0] ?? FLAME_LIGHT[0]))
    ;(m.paint as THREE.MeshStandardMaterial).color.set(p.body)
    ;(m.bare as THREE.MeshStandardMaterial | undefined)?.color.set(p.body)
    // (The belly darker and duller than the paint's finish: glossy, it mirrored the sky and read light grey — the light has
    //  to break at the chine.)
    { const b = m.belly as THREE.MeshPhysicalMaterial | undefined
      if (b) { b.color.set(p.body).multiplyScalar(0.25).lerp(_navy, 0.65); b.roughness = Math.max(F.r, 0.4); b.metalness = Math.min(F.mt, 0.3); b.clearcoat = F.cc * 0.5; b.envMapIntensity = F.env * 0.6 } }   // (pass 3: charcoal-blue, not near-black — 'it will merge with dark and night tracks')
    ;(m.trim as THREE.MeshStandardMaterial).color.set(p.trim)
    ;(m.trim as THREE.MeshStandardMaterial).emissive.set(p.trim)
    ;(m.neon as THREE.MeshBasicMaterial).color.set(p.trim).multiplyScalar(3.2)
    for (const c of this.charMats) c.base.copy(c.m.color)
    this.char = -1
    if (this.burnt) { for (const m of Object.values(this.burnt)) m.dispose(); this.burnt = null }
    this.numMat.map?.dispose()
    this.numMat.map = numberTexture(p.number, '#' + new THREE.Color(p.trim).getHexString())
    this.numMat.needsUpdate = true
    this.farColours()
    this.reghost()
  }

  /** A see-through stand-in — a ghost (main.ts): one translucent body in its hull's own colours, a cool rim at its edges.
   *  Every part gets its own copy of its material (the copies follow setModel and setPaint — refreshed from the ship's own
   *  materials, the same copy objects each time, so a ghost changing ship or paint builds no new shader programs):
   *  translucent at `alpha`, its sky reflections and clearcoat turned down (at a third of the light they washed every hull
   *  lilac-white — a dark-red LANCE read pale violet: the critic), its glows and flames dimmed (they bloomed it opaque), and
   *  a fresnel rim (ghostRim) that gives every ship the same ghost look. A depth pre-pass — the hull merged, depth only,
   *  drawn just before it — keeps only its nearest surfaces: drawn without it every far side showed through and an ARROW
   *  read as a pile of glass rings. It's drawn after everything else that's translucent, and casts no sun shadow. For
   *  good: a ghost is never turned back into a ship. */
  setGhost(alpha: number): void { this.ghostA = alpha; this.reghost() }
  /** The ghost faded (0…1) — near your own ship it fades out rather than poke through your hull (main.ts). */
  setGhostFade(k: number): void {
    if (!this.ghostA || Math.abs(k - this.ghostK) < 0.004) return
    this.ghostK = k
    for (const [c, base] of this.ghostBase) c.opacity = base * k
    this.ghostU.uRimK.value = this.ghostRimB * k
    for (const f of this.ghostFlames) { f.c.uniforms.uCore.value.copy(f.core).multiplyScalar(GHOST_FLAME * k); f.c.uniforms.uEdge.value.copy(f.edge).multiplyScalar(GHOST_FLAME * k) }
  }
  private ghostA = 0
  private ghostK = 1
  /** The rim's strength for this hull: less on a bright one (HALO's gold read white over the snow, lifted at every edge). */
  private ghostRimB = 1
  private readonly ghostU = { uRimC: { value: new THREE.Color(0.26, 0.6, 0.95) }, uRimK: { value: 1 } }
  /** The ship's own materials → their see-through copies, and back; each copy's full opacity; the flames' own colours. */
  private readonly ghostOf = new Map<THREE.Material, THREE.Material>()
  private readonly ghostSrc = new WeakMap<THREE.Material, THREE.Material>()
  private readonly ghostBase = new Map<THREE.Material, number>()
  private ghostFlames: { c: THREE.ShaderMaterial; core: THREE.Color; edge: THREE.Color }[] = []
  private ghostDepth: THREE.Mesh | null = null
  private reghost(): void {
    if (!this.ghostA) return
    const done = new Set<THREE.Material>(), A = this.ghostA
    this.ghostFlames = []
    { const c = (this.mats.paint as THREE.MeshStandardMaterial).color, lum = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b
      this.ghostRimB = 1 - 0.75 * THREE.MathUtils.smoothstep(lum, 0.12, 0.6); this.ghostU.uRimK.value = this.ghostRimB * this.ghostK }
    // The depth pre-pass: the merged hull (the sun-shadow proxy's geometry — the same vertices as the parts, so their
    // nearest surfaces pass it exactly), depth only, just before the parts; the proxy itself off (no ghost shadow).
    if (this.shadow) {
      this.shadow.visible = false
      if (!this.ghostDepth) {
        this.ghostDepth = new THREE.Mesh(this.shadow.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: true, transparent: true, side: THREE.DoubleSide }))
        this.ghostDepth.renderOrder = GHOST_ORDER
        this.body.add(this.ghostDepth)
      } else this.ghostDepth.geometry = this.shadow.geometry
    }
    this.root.traverse((o) => {
      const mesh = o as THREE.Mesh, m = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (!m || Array.isArray(m) || o === this.ghostDepth || o === this.shadow) return
      const src = this.ghostSrc.get(m) ?? m
      let c = this.ghostOf.get(src)
      if (!c) {
        c = src.clone(); this.ghostOf.set(src, c); this.ghostSrc.set(c, src)
        // (The ship's own shader patches kept — its livery, seams, the world's light on it: a plain copy, lit by three's
        //  defaults alone, read every hull bluish-white — then the rim on top.)
        const sob = src.onBeforeCompile, key = src.customProgramCacheKey.bind(src), rim = (c as THREE.MeshStandardMaterial).isMeshStandardMaterial ? ghostRim(this.ghostU) : null
        c.onBeforeCompile = (sh, r) => { sob.call(src, sh, r); rim?.(sh) }
        c.customProgramCacheKey = () => `${key()}|ghost${rim ? '-rim' : ''}`
      }
      if (!done.has(c)) {
        done.add(c); c.copy(src); c.transparent = true; c.depthWrite = false
        let op = A
        if ((c as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const st = c as THREE.MeshPhysicalMaterial
          st.envMapIntensity = (src as THREE.MeshStandardMaterial).envMapIntensity * 0.5
          st.roughness = Math.max(st.roughness, 0.45); st.metalness = Math.min(st.metalness, 0.25)
          if (st.isMeshPhysicalMaterial) { st.clearcoat = 0; st.iridescence = 0; st.sheen = 0; st.transmission = 0 }
          if (src === this.mats.glass) op = A * 0.7
          // (Its bare metal — pods, nozzles, frames — tinted toward the hull: seen through, silver mirrored the sky, and a
          //  dark-red LANCE's engine pods read lilac-white beside its swatch.)
          if (src === this.mats.metal || src === this.mats.steel || src === this.mats.carbon || src === this.mats.gun || src === this.mats.brass) {
            st.color.lerp((this.mats.paint as THREE.MeshStandardMaterial).color, 0.5); st.envMapIntensity *= 0.6
          }
        } else if ((c as THREE.MeshBasicMaterial).isMeshBasicMaterial) {
          // (Glows dimmed: at full HDR strength they bloomed through the translucency — HALO's ion core read solid.)
          if (src !== this.numMat) (c as THREE.MeshBasicMaterial).color.multiplyScalar(0.5)
        } else if ((c as THREE.ShaderMaterial).isShaderMaterial && (src === this.flameMat || src === this.innerMat)) {
          const sh = c as THREE.ShaderMaterial, su = (src as THREE.ShaderMaterial).uniforms
          // (Its live values — throttle, length, time — shared with the ship's own flames, which setFlames drives: a copy's
          //  stayed as they were when it was made, a frozen burner plume that bloomed white in the board's preview. Its
          //  colours are its own, dimmed.)
          for (const k of Object.keys(su)) if (k !== 'uCore' && k !== 'uEdge' && k !== 'uTint' && k !== 'uTintA') sh.uniforms[k] = su[k]
          this.ghostFlames.push({ c: sh, core: sh.uniforms.uCore.value.clone(), edge: sh.uniforms.uEdge.value.clone() })
        }
        this.ghostBase.set(c, op)
        c.opacity = op * this.ghostK
        c.needsUpdate = true
      }
      mesh.material = c
      mesh.renderOrder = this.flames.includes(mesh) ? GHOST_ORDER + 2 : GHOST_ORDER + 1
    })
    for (const f of this.ghostFlames) { f.c.uniforms.uCore.value.copy(f.core).multiplyScalar(GHOST_FLAME * this.ghostK); f.c.uniforms.uEdge.value.copy(f.edge).multiplyScalar(GHOST_FLAME * this.ghostK) }
  }

  /** Build (or rebuild, swapping ship live) the shape: hull, numbers, low detail, flames. */
  setModel(model: number): void {
    if (model === this.model) return
    this.model = model
    // (Geometry is shared through MODEL_CACHE: removed, never disposed; the number planes are ours.)
    for (const grp of [this.hi, this.lo]) {
      for (const c of [...grp.children]) { grp.remove(c); if ((c as THREE.Mesh).geometry instanceof THREE.PlaneGeometry) (c as THREE.Mesh).geometry.dispose() }
    }
    for (const f of this.flames) { this.body.remove(f); f.geometry.dispose() }
    this.numbers = []
    this.numGone = []
    this.gone = 0
    this.dmgU.uGone.value = 0
    this.flames = []
    const G = modelGeo(model)
    const spec = G.spec
    // (The detailed parts cast no sun shadow themselves: the ship's one merged shadow proxy does — buildFar.)
    for (const [key, g] of G.hi) { const m = new THREE.Mesh(g, this.mats[key]); m.userData.noCast = true; this.hi.add(m) }
    spec.nozzles.forEach(([x, y], i) => this.nozzles[i].set(x, y, spec.nozzleZ - 0.1))
    spec.nozzles.forEach(([x, y], i) => this.engU.uNozP.value[i].set(x, y, spec.nozzleZ))
    // (The engines' light: the nozzles' middle, weighted by their flames' size, 0.7 m behind them.)
    { let wx = 0, wy = 0, ws = 0; spec.nozzles.forEach(([x, y], i) => { const w = spec.nozzleR?.[i] ?? 1; wx += x * w; wy += y * w; ws += w }); this.engU.uEngP.value.set(wx / ws, wy / ws, spec.nozzleZ - 0.7) }
    const [wx, wy, wz] = spec.wingtip
    this.wingtips[0].set(-wx, wy, wz); this.wingtips[1].set(wx, wy, wz)
    this.sidePuffs[0].set(-wx + 0.6, wy + 0.1, wz + 1.2); this.sidePuffs[1].set(wx - 0.6, wy + 0.1, wz + 1.2)
    // Racing numbers on the fins' outer faces.
    const N = spec.number
    for (const sgn of [-1, 1]) {
      const plane = new THREE.Mesh(new THREE.PlaneGeometry(N.size, N.size), this.numMat)
      plane.position.set(sgn * N.pos[0], N.pos[1], N.pos[2])
      plane.rotation.set(0, sgn * N.rotY, 0, 'YXZ')
      // (tilt = the fin's outward lean; the same sign both sides — sgn·tilt sank the right one into its fin.)
      plane.rotateX(N.tilt)
      this.hi.add(plane)
      this.numbers.push(plane)
    }
    this.buildFar(G.hi)
    // Flames: two draws for all three nozzles.
    // (The sheath 0.40 — at 0.48 the long plume filled a third of a close view; the core 0.26.)
    // (The core takes its own sizes where a ship gives them — HALO's wide sheath has none.)
    for (const [r, m, sc] of [[0.4, this.flameMat, spec.nozzleR], [0.26, this.innerMat, spec.nozzleCoreR ?? spec.nozzleR]] as const) {
      const f = new THREE.Mesh(flameGeometry(r, spec.nozzles, spec.nozzleZ, sc, spec.nozzleSq, spec.nozzleDz, spec.nozzleSoft), m)
      m.uniforms.uNz.value = spec.nozzleZ
      f.frustumCulled = false
      f.renderOrder = 5
      this.body.add(f)
      this.flames.push(f)
    }
    this.reghost()
  }

  private numbers: THREE.Mesh[] = []
  private farLit = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.3, metalness: 0.5, envMapIntensity: 1.3 })
  private farGlow = new THREE.MeshBasicMaterial({ vertexColors: true })
  private farParts: { geo: THREE.BufferGeometry; spans: [string, number, number][] }[] = []
  /** The ship's sun-shadow caster (see buildFar). */
  private shadow: THREE.Mesh | null = null
  /** The far ship: every part merged into one lit and one glowing mesh, each part's colour per vertex. The
   *  merged shape is built once per model and shared (11 ships merged their own copies at every boot,
   *  ~24 ms on the main thread); each ship adds only its colours. */
  private buildFar(parts: [string, THREE.BufferGeometry][]): void {
    for (const f of this.farParts) f.geo.dispose()
    this.farParts = []
    let shared = FAR_CACHE.get(this.model)
    if (!shared) {
      shared = []
      for (const glowing of [false, true]) {
        const list: THREE.BufferGeometry[] = [], spans: [string, number, number][] = []
        let at = 0
        for (const [key, g] of parts) {
          if (GLOW_KEYS.has(key) !== glowing) continue
          const c = new THREE.BufferGeometry()
          c.setAttribute('position', g.attributes.position)
          if (g.attributes.normal) c.setAttribute('normal', g.attributes.normal)
          else c.computeVertexNormals()
          const n = g.attributes.position.count
          c.setIndex(g.index ?? Array.from({ length: n }, (_, i) => i))
          list.push(c); spans.push([key, at, n]); at += n
        }
        if (list.length) shared.push({ geo: mergeGeometries(list), spans, glowing })
      }
      FAR_CACHE.set(this.model, shared)
    }
    for (const { geo: base, spans, glowing } of shared) {
      // (Its own geometry over the shared buffers — disposing it frees nothing the others use.)
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', base.attributes.position)
      geo.setAttribute('normal', base.attributes.normal)
      geo.setIndex(base.index)
      geo.boundingSphere = base.boundingSphere ?? (base.computeBoundingSphere(), base.boundingSphere)
      geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(base.attributes.position.count * 3), 3))
      const lm = new THREE.Mesh(geo, glowing ? this.farGlow : this.farLit)
      lm.userData.noCast = true
      this.lo.add(lm)
      this.farParts.push({ geo, spans })
      // The sun-shadow proxy: the whole hull merged, one draw on the casters' layer only (never in the view). Each
      // detailed part cast on its own — ~13 shadow draws a ship near you, 132 at a race's start; and the glowing
      // bits cast too. (Audit, 2026-11-29.)
      if (!glowing) {
        if (this.shadow) this.body.remove(this.shadow)
        this.shadow = new THREE.Mesh(geo, this.farLit)
        this.shadow.layers.set(CASTER_LAYER)
        this.shadow.visible = !this.gone
        this.body.add(this.shadow)
      }
    }
    this.farColours()
  }
  private farColours(): void {
    const glass = new THREE.Color(0x2a3b4c)
    for (const { geo, spans } of this.farParts) {
      const col = geo.attributes.color as THREE.BufferAttribute
      for (const [key, at, n] of spans) {
        const m = this.mats[key] as THREE.MeshStandardMaterial | undefined
        const c = key === 'glass' ? glass : key === 'grid' ? (this.mats.ionc as THREE.MeshBasicMaterial).color : m?.color ?? glass
        for (let i = at; i < at + n; i++) col.setXYZ(i, c.r, c.g, c.b)
      }
      col.needsUpdate = true
    }
  }

  private readonly charMats: { m: THREE.MeshStandardMaterial; base: THREE.Color }[] = []
  private char = 0
  private frost = 0
  private readonly dmgU: DmgU = { uDmg: { value: 0 }, uDmgSeed: { value: new THREE.Vector3() }, uDmgT: { value: 0 }, uGone: { value: 0 } }
  /** The regions torn off (bits of REGION): gone from the hull — the silhouette with them — and a racing
   *  number on one goes too. */
  gone = 0
  private numGone: boolean[] = []
  setGone(mask: number): void {
    if (mask === this.gone) return
    if (mask) ensureRegions(modelGeo(this.model))
    this.gone = mask
    this.dmgU.uGone.value = mask
    // (A hull with parts torn off casts no sun shadow — the proxy is the whole ship; the blob stays.)
    if (this.shadow) this.shadow.visible = mask === 0
    const cut = modelGeo(this.model).cut
    this.numGone = this.numbers.map((n) => !!(mask & (1 << regionOf(cut, n.position.x, n.position.z))))
  }
  /** A torn-off piece as an object of its own: the hull's very triangles and materials, about the piece's
   *  centre (`pivot`, in the ship's frame). */
  makePiece(mask: number, burnt = false): { group: THREE.Group; pivot: THREE.Vector3; radius: number } | null {
    const P = buildPiece(modelGeo(this.model), mask)
    if (!P.parts.length) return null
    const mats = burnt ? this.burntMats() : this.mats
    const group = new THREE.Group()
    for (const [key, g] of P.parts) group.add(new THREE.Mesh(g, mats[key]))
    return { group, pivot: P.pivot, radius: P.radius }
  }
  /** Charred, holed copies of this ship's materials, for pieces cut loose from it for good (HUNT's craft lost:
   *  the ship flies on whole, its wreck falls burnt). Copies with the same patches: the same programs, nothing to
   *  compile — only their own uniforms. */
  private burnt: Record<string, THREE.Material> | null = null
  private readonly burntU: DmgU = { uDmg: { value: 0.62 }, uDmgSeed: { value: new THREE.Vector3(7, 19, 31) }, uDmgT: { value: 0 }, uGone: { value: 0 } }
  private burntMats(): Record<string, THREE.Material> {
    if (!this.burnt) {
      const set: Record<string, THREE.Material> = {}
      for (const [k, m] of Object.entries(this.mats)) {
        const c = m.clone()
        if (GLOW_KEYS.has(k)) { (c as THREE.MeshBasicMaterial).color.multiplyScalar(0.08); gonePatch(c, this.burntU) }
        else {
          patchStandard(c as THREE.MeshStandardMaterial)
          if (k === 'paint') liveryPatch(c as THREE.MeshPhysicalMaterial, this.livU)
          damagePatch(c, this.burntU)
          if (k === 'paint' || k === 'bare' || k === 'belly' || k === 'trim' || k === 'metal' || k === 'steel') (c as THREE.MeshStandardMaterial).color.lerp(_soot, 0.85)
        }
        set[k] = c
      }
      this.burnt = set
    }
    return this.burnt
  }
  /** Crash damage 0–1 (torn holes, scorch, glowing rims); a fresh crash gets a fresh pattern. */
  setDamage(d: number, t: number): void {
    if (d > 0 && this.dmgU.uDmg.value === 0) this.dmgU.uDmgSeed.value.set(Math.random() * 50, Math.random() * 50, Math.random() * 50)
    this.dmgU.uDmg.value = d
    this.dmgU.uDmgT.value = t
    this.burntU.uDmgT.value = t
  }
  /** Scorch the paint toward soot (0 clean … 1 burnt). */
  setChar(a: number): void {
    if (Math.abs(a - this.char) < 0.01) return
    this.char = a
    this.tintPaint()
  }
  /** Rime on the paint (flight icing, 0 … 1): toward a pale ice blue — the same colour lerp as the
   *  scorch, no new material or pass. */
  setFrost(a: number): void {
    if (Math.abs(a - this.frost) < 0.02 && !(a === 0 && this.frost > 0)) return
    this.frost = a
    this.tintPaint()
  }
  private tintPaint(): void {
    for (const { m, base } of this.charMats) m.color.copy(base).lerp(_soot, this.char * 0.85).lerp(_rime, this.frost * 0.55)
    this.farLit.color.setScalar(1 - this.char * 0.8)
  }

  /** Detail by distance from the camera. */
  /** `keepHi`: a wreck keeps the detailed ship a little further out (the far one has no damage, no torn-off parts)
   *  — 1.6× the usual range, not any range: a wreck 1.7 km off is ~9 px, and its full detail was 80k triangles
   *  and 14 draws of nothing (audit, 2026-11-28). */
  lod(cam: THREE.Vector3, keepHi = false): void {
    const d2 = this.root.position.distanceToSquared(cam)
    const reach = CRAFT_LOD.far * (keepHi ? 1.6 : 1)
    const far = d2 > reach * reach
    // (Each part its own draw — ~12 a ship, 120 of a frame's ~230 — even kilometres out, a pixel tall.)
    this.hi.visible = !far
    this.numbers.forEach((n, i) => { n.visible = d2 < LOD_DIST * LOD_DIST && !this.numGone[i] })
    this.lo.visible = far
    // (Far off, no flame meshes — two draws a ship for a few pixels; the engine glints carry the engines there.)
    for (const f of this.flames) f.visible = !far
  }

  /** The exhaust: throttle 0…1, burner 0…1, the game clock, the ship's speed (m/s — the plume stretches with it), and its
   *  turn (lagX/Y, the plume's far end swept back per metre of its length, in the ship's own axes). */
  setFlames(throttle: number, boost: number, time: number, speed = 0, lagX = 0, lagY = 0): void {
    // (Shorter and cooler than they were: the plumes ran down over the Mach readout, blown white.)
    // (Long again on the burner, as it was before the ship rework: the user missed the long plume —
    // "a real drag". The short one read as an idle engine at Mach 7.)
    // (And longer with speed — left behind as it goes: +4.6 m at Mach 6, +3 at Mach 3, a little less off the throttle; its
    //  far part a fading tail, so the long plume never blows out over the Mach readout below the ship.)
    const stretch = 6 * (1 - Math.exp(-Math.max(0, speed) / 1400)) * (0.55 + 0.45 * throttle)
    const len = 1.0 + throttle * 1.4 + boost * 4.2 + stretch
    const wid = 0.85 + boost * 0.3
    // (A slow breath in the length, not the old 23/41 Hz shake.)
    const tt = time + this.phase
    const j = 1 + Math.sin(tt * 13.0) * 0.025 + Math.sin(tt * 21.7) * 0.018
    // The gas runs back down the plume: faster with the throttle and the speed (metres of noise a second).
    const dt = this.flowT < 0 ? 0 : THREE.MathUtils.clamp(time - this.flowT, 0, 0.1)
    this.flowT = time
    this.flow += dt * (5 + throttle * 9 + boost * 10 + Math.min(speed, 3000) * 0.006)
    const lx = THREE.MathUtils.clamp(lagX, -0.45, 0.45), ly = THREE.MathUtils.clamp(lagY, -0.35, 0.35)
    for (const [m, k] of [[this.flameMat, 1], [this.innerMat, 0.55]] as const) {
      m.uniforms.uThrottle.value = throttle
      m.uniforms.uBoost.value = boost
      m.uniforms.uTime.value = tt
      m.uniforms.uFlow.value = this.flow
      m.uniforms.uLen.value = len * k * j
      m.uniforms.uWid.value = wid
      m.uniforms.uLag.value.set(lx, ly)
    }
    this.glow.color.setRGB(0.3 + boost * 0.4, 1.6, 3.2)
    // The nozzle cores glow hotter with the throttle; the engines' light on the hull round them, in the flame's colour.
    ;(this.mats.hot as THREE.MeshBasicMaterial).color.copy(this.hotBase).multiplyScalar(0.55 + 0.55 * throttle + 0.5 * boost)
    const lk = (0.35 + 1.1 * throttle + 1.6 * boost) * 3.2 * (this.flames[0]?.visible === false || !ENG_LIGHT.on ? 0 : 1)
    this.engU.uEngC.value.copy(this.engCol).lerp(this.tintC, this.tintA).multiplyScalar(lk)
  }

  /** The flame's light colour (its hue, brightest channel 1). */
  flameLight(out: THREE.Color): THREE.Color { return out.copy(this.engCol) }

  /** A rival's exhaust edged in its own colour (its leaderboard colour): told apart at a glance. */
  setFlameTint(c: THREE.Color, a: number): void {
    this.flameMat.uniforms.uTint.value.set(c.r * 2.2, c.g * 2.2, c.b * 2.2)
    this.flameMat.uniforms.uTintA.value = a
    this.innerMat.uniforms.uTintA.value = 0
    // (Its light takes the tint too, half as much: the sheath carries it, the core stays the flame's.)
    { const mx = Math.max(c.r, c.g, c.b, 1e-3); this.tintC.setRGB(c.r / mx, c.g / mx, c.b / mx); this.tintA = a * 0.5 }
  }

  /** Drift charge in the exhaust: 0 none, 1 first level (electric blue), 2 second (violet-white). */
  setDriftTint(level: number, a: number): void {
    for (const m of [this.flameMat, this.innerMat]) {
      m.uniforms.uTintA.value = a
      // (Kept under the bloom's white-out: at 2–3× these read as blue / violet, at 6× as white.)
      if (level >= 2) m.uniforms.uTint.value.set(2.0, 0.7, 2.6)
      else m.uniforms.uTint.value.set(0.35, 1.1, 2.8)
    }
  }

  setCone(a: number, time: number): void {
    this.cone.visible = a > 0.01
    this.coneMat.uniforms.uA.value = a
    this.coneMat.uniforms.uTime.value = time
  }
}
