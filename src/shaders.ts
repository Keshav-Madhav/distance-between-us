// Shared shader helpers: fog patching for three's standard materials, and small noise functions.
import * as THREE from 'three'
import { DAYK, EV_U, FILL_LAVA, MOUND_U, SKY_GLSL, STORM, TERRAIN_GLSL, WORLD_FADE } from './terrain'
import { NOISE_DATA, NOISE_S } from './noisedata'
/** Daylight's fills, by night a glimmer (arriving by night: src/terrain.ts DAYK; 1 on every course). */
const NIGHT_F = (lo: number) => (lo + (1 - lo) * DAYK).toFixed(3)
import { SHADOW_GLSL, SHADOW_U } from './shadow'

export const NOISE_GLSL = /* glsl */ `
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p); vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i), b = hash12(i + vec2(1.0, 0.0)), c = hash12(i + vec2(0.0, 1.0)), d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}
`

/**
 * Baked noise: a 256² tiling fbm (four octaves of value noise, lattices 8/16/32/64 per tile), so a
 * shader reads one texel instead of hashing 16 lattice points per call. The sky did three of these
 * per pixel (48 hashes) — the single biggest cost in the frame (~1.3 ms at Retina).
 */
export const NOISE_TEX = (() => {
  // (The data lives in src/noisedata.ts: the game's own code reads it too — VERDANT's lakes.)
  const t = new THREE.DataTexture(NOISE_DATA, NOISE_S, NOISE_S, THREE.RedFormat, THREE.UnsignedByteType)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
})()
// (The ground's lakes sample it too, at full detail: src/terrain.ts.)
MOUND_U.tLakeNoise.value = NOISE_TEX
/** GLSL: fbmT(p) ≈ a 4-octave fbm of unit-lattice value noise (needs uniform tNoise = NOISE_TEX). */
export const FBMT_GLSL = /* glsl */ `
uniform sampler2D tNoise;
float fbmT(vec2 p) { return texture2D(tNoise, p * 0.125).r; }
`

/** The generated textures, shared by every patched material (set before shaders compile). */
export const TEX = {
  tRock: { value: null as THREE.Texture | null },
  /** The sand's normal map (its ripples; tools/make-normals.mjs): flat until loaded, never on LOW. */
  tSandN: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t })() as THREE.Texture },
  /** 1 once the rock's normal map is loaded (never on LOW): the strata's relief reads it only then. */
  uRockNOn: { value: 0 },
  /** The rock's normal map (tools/make-normals.mjs; not loaded on LOW): flat until it is. */
  tRockN: { value: (() => { const t = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); t.needsUpdate = true; return t })() as THREE.Texture },
  tSand: { value: null as THREE.Texture | null },
}

/** THUNDERHEAD: the nearest burning tree's light on every patched material (src/stormtrees.ts sets it) — the point
 *  light's own physical response (three's RE_Direct, its falloff), but only within its 900 m reach. (A three PointLight
 *  is evaluated on every lit pixel at any range, even at intensity 0: 2.4 ms of a 7.6 ms frame at 12 s — perf pass,
 *  2026-12-11.) Off the course nothing is added. */
export const FIRE_U = { uFireP: { value: new THREE.Vector3() }, uFireC: { value: new THREE.Vector3() } }
const FIRE_GLSL = /* glsl */ `
#if defined( RE_Direct )
if (uFireC.r > 0.0) {
  vec3 fW = uFireP - vFogW;
  float fd = length(fW);
  if (fd < 900.0) {
    IncidentLight fl;
    fl.direction = normalize((viewMatrix * vec4(fW, 0.0)).xyz);
    fl.color = uFireC * getDistanceAttenuation(fd, 900.0, 1.2);
    fl.visible = true;
    RE_Direct(fl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
  }
}
#endif
#include <lights_fragment_end>`

export interface PatchOpts {
  /** Close-up surface detail (DETAIL_*): world shapes and scatter props only — never the ships. */
  detail?: boolean
  /** Red-rock strata coloured by world height (mesas). */
  strata?: boolean
  /** Glacial ice (FROSTLINE's glaciers, seracs and spikes): blue, layered, snow-capped, lit from within. */
  ice?: boolean
  /** Basalt (CINDER's columns, cones and stacks): dark rock, ash on the tops, glowing splits. */
  lava?: boolean
  /** Receives the sun shadow maps (src/shadow.ts). */
  shadow?: boolean
  /** VERDANT: granite, bark and foliage by the aCrev mask; foliage sways (needs `aur` as the clock). */
  forest?: boolean
  /** With ice: the shards (spikes) — no snow cap, glowing tips that breathe with the aurora clock. */
  spike?: boolean
  /** With ice: a mountain's seracs (AVALANCHE's icefall) — paler, greyer glacier ice under a thick snow cap. */
  serac?: boolean
  /** The aurora clock uniform (world.ts AUR_T), for the spike tips. */
  aur?: { value: number }
}

/**
 * Our fog on a three material (the sky-matched, direction-coloured haze), plus optional strata.
 * The material's own fog stays off.
 */
/**
 * Close-up detail on every patched surface (rocks, ice, basalt, groves, trackside shapes, scatter
 * props): a world-space triplanar noise as albedo grain and a bump on the lighting normal. Full within
 * ~60 m, gone by ~260 m — and gone at speed (uDetail: 1 at rest, 0 by Mach 5): close and slow, the
 * shapes have a surface; flat out they are the plain faceted forms.
 */
export const DETAIL_U = { uDetail: { value: 1 } }
const DETAIL_FN = /* glsl */ `
uniform float uDetail;
float dnH(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
float dnN(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(dnH(i), dnH(i + vec2(1.0, 0.0)), f.x), mix(dnH(i + vec2(0.0, 1.0)), dnH(i + 1.0), f.x), f.y); }
float dnTri(vec3 p, vec3 w, float k) { return dnN(p.zy * k) * w.x + dnN(p.xz * k) * w.y + dnN(p.xy * k) * w.z; }`
const DETAIL_APPLY = /* glsl */ `
{
  float dDist = length(vFogW - cameraPosition);
  float dAmt = uDetail * (1.0 - smoothstep(60.0, 260.0, dDist));
  if (dAmt > 0.01) {
    vec3 w = abs(vWN); w /= (w.x + w.y + w.z + 1e-4);
    // Two octaves (grain ~1 m and ~0.25 m) plus a coarse blotch: stone, bark, crust — the colour
    // the shape already has, given a surface.
    // (Broad and calm: a fine 0.25 m octave at high contrast read as speckle noise on the striped
    // spires — "cheap up close". Now ~2 m and ~0.6 m grain, gentler.)
    float h = dnTri(vFogW, w, 0.45) * 0.6 + dnTri(vFogW, w, 1.6) * 0.3 + dnTri(vFogW, w, 0.12) * 0.1;
    diffuseColor.rgb *= mix(1.0, 0.86 + 0.26 * h, dAmt);
    vec3 sp = -vViewPosition, dX = dFdx(sp), dY = dFdy(sp);
    vec2 dH = vec2(dFdx(h), dFdy(h)) * 2.2 * dAmt;
    vec3 sX = cross(dY, normal), sY = cross(normal, dX);
    float det = dot(dX, sX) * faceDirection;
    normal = normalize(abs(det) * normal - sign(det) * (dH.x * sX + dH.y * sY));
  }
}`

/** Adds DETAIL_* to a material that patchStandard has already patched (needs vFogW/vWN). */
function withDetail(mat: THREE.MeshStandardMaterial): void {
  const base = mat.onBeforeCompile
  mat.onBeforeCompile = (s, r) => {
    base.call(mat, s, r)
    s.uniforms.uDetail = DETAIL_U.uDetail
    s.fragmentShader = s.fragmentShader
      .replace('void main() {', `${DETAIL_FN}\nvoid main() {`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${DETAIL_APPLY}`)
  }
  const key = mat.customProgramCacheKey.bind(mat)
  mat.customProgramCacheKey = () => key() + '|det'
}

export function patchStandard(mat: THREE.MeshStandardMaterial, opts: PatchOpts = {}): void {
  patchStandardBase(mat, opts)
  if (opts.detail) withDetail(mat)
}
function patchStandardBase(mat: THREE.MeshStandardMaterial, opts: PatchOpts = {}): void {
  mat.fog = false
  // (three caches programs by onBeforeCompile's source text, the same for every patch: key it.)
  mat.customProgramCacheKey = () => `patched-${opts.shadow ? 'sh-' : ''}${opts.strata ? 'strata' : opts.lava ? 'lava' : opts.forest ? 'forest' : opts.ice ? (opts.spike ? 'spike' : opts.serac ? 'serac' : 'ice') : 'plain'}`
  mat.onBeforeCompile = (s) => {
    // (The map's own view and CLOUD FOREST's sun share: without them the minimap drew every patched thing — landforms,
    //  boulders, trees, towers — under the slab's fog and MONSOON's mist, the code critic.)
    s.uniforms.uMapView = MOUND_U.uMapView
    s.uniforms.uFogBank = MOUND_U.uFogBank // (the fog banks on props too: a mesa in a bank stood clear of it)
    if ('uSunK' in MOUND_U) (s.uniforms as Record<string, unknown>).uSunK = (MOUND_U as Record<string, unknown>).uSunK
    // (CLOUD FOREST's region in MONSOON's open world: its cloud's fog on every patched thing in it.)
    ;(s.uniforms as Record<string, unknown>).uCfFree = MOUND_U.uCfFree
    // (LOST CITY's region in MONSOON's open world: its ruins' limestone there.)
    ;(s.uniforms as Record<string, unknown>).uLcFree = MOUND_U.uLcFree
    ;(s.uniforms as Record<string, unknown>).uEjDark = MOUND_U.uEjDark
    if (STORM) {
      Object.assign(s.uniforms, FIRE_U)
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uFireP;\nuniform vec3 uFireC;').replace('#include <lights_fragment_end>', FIRE_GLSL)
    }
    // (The living-world events' touch: every patched prop, rock and tree shaded with the ground.)
    Object.assign(s.uniforms, EV_U)
    if (opts.strata) { s.uniforms.tRock = TEX.tRock; s.uniforms.tSand = TEX.tSand; s.uniforms.tRockN = TEX.tRockN; s.uniforms.uRockNOn = TEX.uRockNOn }
    if (opts.aur) s.uniforms.uAurT = opts.aur
    if (opts.shadow) {
      Object.assign(s.uniforms, SHADOW_U)
      Object.assign(s.uniforms, WORLD_FADE)
      // Climbing: rocks and trees sink into the ground over the band where it turns into the planet
      // (dithering them away showed as a checker).
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform vec4 uWorldFade;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        #ifdef USE_INSTANCING
        {
          float rr = length(instanceMatrix[3].xz - cameraPosition.xz);
          float sk = max(uWorldFade.y, uWorldFade.x > 0.0 ? smoothstep(uWorldFade.x * 0.3, uWorldFade.x * 0.72, rr) : 0.0);
          // (Sink and shrink: above ~20 km the ground they sank into is gone, and sunk rocks showed as debris.)
          transformed.y = mix(transformed.y, -0.7, sk);
          transformed.xz *= 1.0 - smoothstep(0.6, 1.0, sk);
        }
        #endif`)
      // (After the full patch below has declared vFogW: appended at the end of this callback.)
    }
    if (opts.forest && opts.aur) s.uniforms.uWindT = opts.aur
    if (opts.ice || opts.lava || opts.forest) {
      // The crevasse depth (a geometry attribute) and the instance's own origin (a per-glacier seed).
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aCrev;\nvarying float vCrev;\nvarying vec2 vOrg;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
        vCrev = aCrev;
        #ifdef USE_INSTANCING
          vOrg = instanceMatrix[3].xz;
        #else
          vOrg = vec2(0.0);
        #endif`)
    }
    if (opts.forest) {
      // Foliage sways: more toward the top, each tree out of step (its position), a slow gust.
      s.vertexShader = s.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uWindT;')
        .replace('vOrg = vec2(0.0);\n        #endif', `vOrg = vec2(0.0);
        #endif
        {
          float sw = smoothstep(0.75, 1.0, aCrev) * max(transformed.y, 0.0);
          float ph = uWindT * 1.3 + vOrg.x * 0.011 + vOrg.y * 0.017 + transformed.y * 2.5;
          transformed.xz += vec2(0.85, 0.45) * (sin(ph) * 0.7 + sin(ph * 2.3) * 0.3) * 0.014 * sw * sw;
        }`)
    }
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vFogW;\nvarying vec3 vWN;\nvarying float vBaseY;\nvarying float vHt;')
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        vec4 fw = vec4(transformed, 1.0);
        vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          fw = instanceMatrix * fw;
          // Non-uniform instance scale: normals take the inverse scale (tall thin shards stay steep).
          mat3 iMx = mat3(instanceMatrix);
          wn = iMx * (wn / vec3(dot(iMx[0], iMx[0]), dot(iMx[1], iMx[1]), dot(iMx[2], iMx[2])));
        #endif
        vFogW = (modelMatrix * fw).xyz;
        vWN = normalize(mat3(modelMatrix) * wn);
        #ifdef USE_INSTANCING
          vBaseY = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;
          vHt = max(1.0, length(instanceMatrix[1].xyz));
        #else
          vHt = 1.0;
          vBaseY = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).y;
        #endif`,
      )
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vFogW;\nvarying vec3 vWN;\nvarying float vBaseY;\nvarying float vHt;\nfloat gIceSnow = 0.0;
float gIceFoot = 0.0;\n${opts.strata ? 'uniform sampler2D tRock;\nuniform sampler2D tSand;\nuniform sampler2D tRockN;\nuniform float uRockNOn;\nvec3 rockNrmV(vec2 uv, vec3 n, vec3 tu, vec3 tv) { vec3 t = texture2D(tRockN, uv).xyz * 2.0 - 1.0; t.y *= mod(floor(uv.y), 2.0) > 0.5 ? -1.0 : 1.0; vec3 U = tu - n * dot(n, tu), V = tv - n * dot(n, tv); float lu = length(U), lv = length(V); U = lu > 1e-3 ? U / lu : vec3(0.0); V = lv > 1e-3 ? V / lv : vec3(0.0); return normalize(U * t.x + V * t.y + n * t.z); }' : ''}\n${SKY_GLSL}\n${NOISE_GLSL}`)
      .replace('#include <fog_fragment>', 'gl_FragColor.rgb = applyFog(gl_FragColor.rgb, vFogW);')
      // (Climbing, rocks and trees sink into the ground in the vertex shader instead: see WORLD_FADE above.)
    if (opts.forest) {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCrev;\nvarying vec2 vOrg;`)
        // A dome's granite (forest.ts ROCK_SMOOTH): its own smooth normal, not the material's flat facet.
        .replace('#include <normal_fragment_begin>', `#include <normal_fragment_begin>
        if (abs(vCrev - 0.1) < 0.05) normal = normalize(mat3(viewMatrix) * vWN);`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float hy = vFogW.y - vBaseY;
          float t = hy / vHt;
          float sd = hash12(floor(mod(vOrg, 72000.0) / 37.0));
          float fh = hash12(floor(vWN.xz * 5.0 + 40.0) + floor(vFogW.xz / 7.0) + sd * 51.0);
          vec3 c;
          if (vCrev < 0.25) {
            // Granite: pale grey, streaked, moss and grass on every gentle slope (a crisp line where it gives way: the
            // wide blend, wobbled by 33 m blobs, read as a grey smudge across a dome's flanks).
            // (Its grain smooth, not hashed by 7 m cells: across a gorge's km-long faces those read as square pixels.)
            c = vec3(0.52, 0.5, 0.47) * (0.8 + 0.3 * mix(fh, vnoise(vFogW.xz / 9.0 + vFogW.y / 13.0), 0.8));
            c *= 0.85 + 0.15 * vnoise(vec2((vFogW.x + vFogW.z) * 0.02, vFogW.y * 0.004));
            c = mix(c, vec3(0.16, 0.28, 0.08), smoothstep(0.6, 0.68, vWN.y + 0.1 * vnoise(vFogW.xz * 0.06)));
          } else if (vCrev < 0.75) {
            c = vec3(0.26, 0.17, 0.11) * (0.8 + 0.3 * fh); // bark
          } else {
            // Foliage: each tree its own green (deep pine to bright leaf), facets catching light, the
            // top paler where the new growth is.
            vec3 g0 = mix(vec3(0.06, 0.16, 0.07), vec3(0.2, 0.33, 0.08), sd);
            c = g0 * (0.8 + 0.4 * fh);
            c = mix(c, c * vec3(1.35, 1.3, 0.9), smoothstep(0.6, 1.0, fract(t * 3.0)) * 0.4);
          }
          #ifdef BIOME_JUNGLE
          // MONSOON: limestone streaked dark with wet and furred with moss; black-wet bark; deep greens.
          // (LOST CITY's page: lcIn; in MONSOON's open world, its ruins in its region — docs/FREE-PLACES.md.)
          #if defined(LOSTC)
          bool lcIn = true;
          #elif defined(LC_FREE)
          bool lcIn = lcLocalG(vFogW.xz).x > -1e8;
          #endif
          if (vCrev < 0.25) {
            #if defined(LOSTC) || defined(LC_FREE)
            if (lcIn) {
            // LOST CITY's ruins: limestone laid in courses — a joint every 3.5 m up, blocks ~6 m along, each its own tone;
            // paler high up on the pyramids (their tops were the fog's value at a kilometre), treads lighter than risers, streaked dark with wet low
            // down. (7 m hashed cells read as a pixel mosaic on the pyramids — the art critic, round 2.)
            float cy = vFogW.y / 3.5, fcy = fwidth(cy);
            float blk = hash12(vec2(floor(cy), floor((vFogW.x + vFogW.z) / 6.0 + floor(cy) * 0.5)));
            c = vec3(0.36, 0.35, 0.30) * (0.82 + 0.26 * blk);
            // (Paler only high up — the pyramids' upper tiers over the canopy: a whole temple pale was the haze's own value at
            //  800 m in the open.)
            c = mix(c, vec3(0.47, 0.45, 0.38) * (0.85 + 0.2 * blk), smoothstep(90.0, 230.0, hy));
            c *= 1.0 - 0.28 * (1.0 - smoothstep(0.0, 0.07 + fcy, min(fract(cy), 1.0 - fract(cy)))) * (1.0 - smoothstep(0.4, 0.9, fcy));
            c *= mix(1.0, 1.2, smoothstep(0.7, 0.9, vWN.y));
            c *= 0.72 + 0.28 * mix(1.0, vnoise(vec2((vFogW.x - vFogW.z) * 0.05, vFogW.y * 0.02)), 1.0 - smoothstep(20.0, 90.0, hy));
            float mossy = smoothstep(0.35, 0.75, vWN.y + 0.5 * vnoise(vFogW.xz * 0.02 + vFogW.y * 0.01)) * (1.0 - 0.6 * smoothstep(40.0, 160.0, hy));
            c = mix(c, vec3(0.08, 0.15, 0.05) * (0.8 + 0.4 * blk), mossy);
            } else {
            c = vec3(0.34, 0.35, 0.31) * (0.75 + 0.3 * fh) * (0.7 + 0.3 * vnoise(vec2((vFogW.x - vFogW.z) * 0.05, vFogW.y * 0.02)));
            float mossy = smoothstep(0.25, 0.65, vWN.y + 0.5 * vnoise(vFogW.xz * 0.02 + vFogW.y * 0.01));
            c = mix(c, vec3(0.05, 0.12, 0.04) * (0.8 + 0.4 * fh), mossy);
            }
            #else
            c = vec3(0.34, 0.35, 0.31) * (0.75 + 0.3 * fh) * (0.7 + 0.3 * vnoise(vec2((vFogW.x - vFogW.z) * 0.05, vFogW.y * 0.02)));
            float mossy = smoothstep(0.25, 0.65, vWN.y + 0.5 * vnoise(vFogW.xz * 0.02 + vFogW.y * 0.01));
            c = mix(c, vec3(0.05, 0.12, 0.04) * (0.8 + 0.4 * fh), mossy);
            #endif
          }
          #if defined(LOSTC) || defined(LC_FREE)
          // (The figs' roots pale — black-wet, on grey stone they read as planks: round 2.)
          else if (lcIn && vCrev > 0.55 && vCrev < 0.75) c = vec3(0.35, 0.32, 0.27) * (0.8 + 0.3 * fh) * (0.75 + 0.25 * vnoise(vFogW.xz * 0.2 + vFogW.y * 0.1));
          #endif
          else if (vCrev < 0.75) c = vec3(0.1, 0.08, 0.06) * (0.8 + 0.3 * fh);
          #if defined(LOSTC) || defined(LC_FREE)
          // (Its creepers and moss mats the jungle's leaf green, not near-black windows.)
          else if (lcIn && vCrev < 0.8) c = mix(vec3(0.07, 0.15, 0.05), vec3(0.13, 0.24, 0.07), sd) * (0.8 + 0.4 * fh);
          #endif
          else {
            vec3 g0 = mix(vec3(0.02, 0.07, 0.03), vec3(0.09, 0.19, 0.05), sd);
            c = g0 * (0.75 + 0.5 * fh);
            c = mix(c, c * vec3(1.4, 1.35, 0.85), smoothstep(0.55, 1.0, fh) * 0.35);
          }
          #endif
          c *= mix(0.7, 1.0, smoothstep(1.0, 18.0, hy));
          diffuseColor.rgb = c;
        }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // Sun through the leaves at grazing angles; a little sky fill so shade is green, not black.
          float rim = 1.0 - abs(dot(normalize(vViewPosition), normal));
          float leaf = smoothstep(0.75, 1.0, vCrev);
          #ifdef BIOME_JUNGLE
          totalEmissiveRadiance += diffuseColor.rgb * (0.16 + leaf * 0.18 * rim * rim) * ${NIGHT_F(0.12)};
          #else
          totalEmissiveRadiance += diffuseColor.rgb * (0.22 + leaf * 0.25 * rim * rim) * ${NIGHT_F(0.12)};
          #endif
        }`)
    }
    if (opts.lava) {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCrev;\nvarying vec2 vOrg;`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          float hy = vFogW.y - vBaseY;
          float t = hy / vHt;
          float sd = hash12(floor(mod(vOrg, 72000.0) / 37.0));
          // Basalt: near-black, each column face its own shade, faint cooling bands across it.
          float fh = hash12(floor(vWN.xz * 5.0 + 40.0) + floor(vFogW.xz / 9.0) + sd * 51.0);
          // (On a cone's slope the 9 m cells read as crusty scoria while a few pixels across, but bigger each was a flat
          //  block — 'a blocky checkerboard, like a low-res texture blown up', round 14's art critic. Close in, granular
          //  mottling instead; the columns' steep faces keep their shade by cell. Soft mottling everywhere lost 1-3: 'a pale
          //  even wash'.)
          float stp = smoothstep(0.72, 0.4, vWN.y);
          // (By the cells' size on screen, not distance: the broad volcanoes are so big that 700 m off a cell was 17 px.)
          float cellPx = 1.0 / max(length(fwidth(vFogW.xz / 9.0)), 1e-4);
          float cellW = max(stp, 1.0 - smoothstep(2.5, 7.0, cellPx)), shd = fh;
          // (The mottling's three lookups only where it shows: far off the cells have it all — on a weak GPU every lava rock
          //  pixel paid for them.)
          if (cellW < 1.0) shd = mix(0.2 + 0.6 * (0.45 * vnoise(vFogW.xz * 0.05 + sd * 13.0) + 0.35 * vnoise(vFogW.xz * 0.23 + 7.0) + 0.2 * vnoise(vFogW.xz * 0.9 + 3.0)), fh, cellW);
          vec3 c = vec3(0.2, 0.18, 0.18) * (0.7 + 0.6 * shd);
          // Cooling bands across the columns only — anti-aliased: on the cones' slopes they drew wood grain close in and
          // 1-px pinstripes far off.
          // (Their derivative taken outside the branch — fwidth in a per-pixel branch is undefined at its edges; the height
          //  term is all but the whole of it.)
          float cbW = 0.0, cbF = fwidth(vFogW.y) * 0.9;
          if (stp > 0.0) cbW = sin(vFogW.y * 0.9 + vnoise(vFogW.xz * 0.05) * 6.0) * stp * (1.0 - smoothstep(0.4, 1.4, cbF));
          c *= 0.9 + 0.1 * cbW;
          // Rust and sulphur streaks on some faces.
          c = mix(c, vec3(0.32, 0.14, 0.06), smoothstep(0.7, 0.9, vnoise(vec2((vFogW.x + vFogW.z) * 0.03, vFogW.y * 0.01))) * 0.5);
          // Ash settles on every top and ledge.
          // (Only flat tops and ledges: on a cinder cone's gentle slope ash covered the whole cone, and
          // under the orange sky the cones read pale pink, untextured.)
          float ash = smoothstep(0.86, 0.97, vWN.y + 0.08 * vnoise(vFogW.xz * 0.04));
          c = mix(c, vec3(0.3, 0.27, 0.26), ash * (1.0 - vCrev) * 0.8);
          c *= mix(0.65, 1.0, smoothstep(1.0, 20.0, hy));
          diffuseColor.rgb = c;
        }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        {
          // Molten where the rock splits (vCrev), breathing; and the lava's red light from below.
          float pulse = 0.8 + 0.2 * sin(vFogW.x * 0.01 + vFogW.z * 0.013 + vFogW.y * 0.05);
          totalEmissiveRadiance += vec3(3.2, 0.9, 0.18) * smoothstep(0.72, 1.0, vCrev) * pulse;
          float hy2 = vFogW.y - vBaseY;
          totalEmissiveRadiance += vec3(0.3, 0.08, 0.02) * (1.0 - smoothstep(0.0, 60.0, hy2)) * (0.4 + 0.6 * (1.0 - max(vWN.y, 0.0)));
          // Fill: the glowing sky and the lava fields light the shadow side warm (no black cut-outs).
          float rim2 = 1.0 - abs(dot(normalize(vViewPosition), normal));
          totalEmissiveRadiance += diffuseColor.rgb * ${FILL_LAVA} + vec3(0.12, 0.04, 0.02) * rim2 * rim2;
        }`)
    }
    if (opts.ice) {
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vCrev;\nvarying vec2 vOrg;\n${opts.spike ? '#define ICE_SPIKE' : ''}${opts.serac ? '#define ICE_SERAC' : ''}`)
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          float hy = vFogW.y - vBaseY;
          float t = hy / vHt;
          // Each glacier its own: a seed from where it stands sets its layers' period and dip.
          float sd = hash12(floor(mod(vOrg, 72000.0) / 37.0));
          float sd2 = hash12(floor(mod(vOrg, 72000.0) / 37.0) + 17.3);
          vec2 dipDir = vec2(cos(sd * 6.28), sin(sd * 6.28));
          float yL = vFogW.y + 30.0 * vnoise(vFogW.xz * 0.006 + sd * 40.0) + dot(vFogW.xz - vOrg, dipDir) * (0.05 + 0.2 * sd2);
          vec3 deep = vec3(0.02, 0.1, 0.27), pale = vec3(0.5, 0.78, 0.96);
          float n1 = vnoise(vec2((vFogW.x + vFogW.z) * 0.015, vFogW.y * 0.012));
          vec3 c = mix(deep, pale, clamp(0.05 + 0.65 * t + 0.35 * n1 + 0.15 * (sd2 - 0.5), 0.0, 1.0));
          // Annual layers: pale bands and darker dusty ones, folded and dipping per glacier.
          float per = 8.0 + 12.0 * sd;
          float lay = fract((yL + per * 0.3 * (vnoise(vFogW.xz * 0.04 + vFogW.y * 0.02) - 0.5) * 2.0) / per);
          c = mix(c, vec3(0.86, 0.95, 1.0), smoothstep(0.82, 0.88, lay) * (1.0 - smoothstep(0.92, 0.98, lay)) * 0.6);
          c *= 1.0 - 0.3 * smoothstep(0.4, 0.45, lay) * (1.0 - smoothstep(0.49, 0.54, lay)) * (0.5 + sd2);
          // Meltwater streaks running down the faces.
          float st = vnoise(vec2((vFogW.x - vFogW.z) * 0.05, vFogW.y * 0.0025));
          c = mix(c, deep * 0.7, smoothstep(0.6, 0.86, st) * 0.55);
          c = mix(c, vec3(0.75, 0.92, 1.0), (1.0 - smoothstep(0.0, 0.1, st)) * 0.35);
          // Each facet a little lighter or darker (broken faces, not a painted tin).
          c *= 0.92 + 0.16 * hash12(floor(vWN.xz * 6.0 + 50.0) + sd * 91.0);
          // Vertical fracture planes: tall darker bands down the faces.
          float fb = vnoise(vec2((vFogW.x * 0.7 + vFogW.z) * 0.012 + sd * 13.0, vFogW.y * 0.0015));
          c *= 1.0 - 0.3 * smoothstep(0.62, 0.8, fb);
          // Crevasse slots: dark, deep blue.
          c = mix(c, deep * 0.45, smoothstep(0.15, 0.7, vCrev));
          float wob = vnoise(vFogW.xz * 0.03 + vFogW.y * 0.02);
          float snow = smoothstep(0.42, 0.68, vWN.y + 0.12 * wob);
          #ifdef ICE_SPIKE
          // Shards: snow only banked at the foot; paler, glassier toward the tips.
          // Shards: deep blue at the root to pale glassy tips, snow on up-facing ledges and banked
          // at the foot.
          // Each cluster its own ice: white-blue, grey-teal or deep cyan.
          vec3 pa = sd < 0.34 ? vec3(0.55, 0.7, 0.86) : sd < 0.67 ? vec3(0.32, 0.5, 0.56) : vec3(0.1, 0.42, 0.62);
          vec3 pb = sd < 0.34 ? vec3(0.86, 0.94, 1.0) : sd < 0.67 ? vec3(0.62, 0.78, 0.8) : vec3(0.45, 0.85, 0.98);
          c = mix(pa * 0.55, pb, smoothstep(0.05, 0.95, t)) * (0.9 + 0.2 * hash12(floor(vWN.xz * 6.0 + 50.0) + sd * 91.0));
          // Frost-white tips.
          c = mix(c, vec3(0.95, 0.98, 1.0), smoothstep(0.82, 0.98, t) * 0.8);
          snow = max(smoothstep(0.55, 0.8, vWN.y), (1.0 - smoothstep(0.03, 0.08 + 0.05 * clamp(wob, 0.0, 1.0), t)) * 0.9);
          #else
          // A cornice over the rim (dripping down the streaks), drifts banked against the foot.
          float e0 = 0.8 - 0.1 * clamp(st, 0.0, 1.0) - 0.05 * clamp(wob, 0.0, 1.0);
          #ifdef ICE_SERAC
          // (A serac: old glacier ice, pale and grey-blue — the deep cobalt read as painted blue chimneys against
          //  the mountain's granite — under a thick cap of snow.)
          c = mix(c, vec3(0.72, 0.8, 0.86), 0.62);
          e0 += 0.04;
          #else
          // (The glaciers' walls paler too, toward glacier blue-white — the deep cobalt with its crevasse stripes read as 'boxes
          //  with a stretched striped blue texture', round 13's art critic, ICEFALL.)
          c = mix(c, vec3(0.6, 0.75, 0.88), 0.4);
          #endif
          // (The cornice whole over the slots: broken by them, each crevasse ran dark blue up through the rim onto the cap —
          //  'dark-blue smudges on the cap's front', round 5's art critic.)
          snow = max(snow, smoothstep(e0, e0 + 0.06, t));
          snow = max(snow, (1.0 - smoothstep(0.05, 0.12 + 0.08 * clamp(wob, 0.0, 1.0), t)) * 0.95);
          #endif
          c *= mix(0.6, 1.0, smoothstep(2.0, 30.0, hy));
          // Pulled toward grey, so the ice sits in the lilac air instead of shouting cobalt.
          c = mix(vec3(dot(c, vec3(0.3, 0.45, 0.25))), c, 0.6);
          c = mix(c, vec3(1.15, 1.18, 1.25), snow);
          #if !defined(ICE_SPIKE) && !defined(ICE_SERAC)
          // (The skirt at the foot — sloped, not snow by its normal, darkened as rock meeting sand — in the ground snow's own
          //  colour: grey-blue, it met the snow round it as a pale slab with an edge, round 5's art critic. Sampled from a
          //  fixed shot: skirt (108, 119, 150), the ground beside it (117, 141, 188).)
          { float footK = 1.0 - smoothstep(0.05, 0.13, t); c = mix(c, vec3(0.78, 0.9, 1.15), footK); snow = max(snow, footK); gIceFoot = footK; }
          #endif
          gIceSnow = snow;
          diffuseColor.rgb = c;
        }`,
      ).replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        {
          // Light through the ice: walls glow faintly blue, strongest at grazing angles.
          float sn = gIceSnow;
          float rim = 1.0 - abs(dot(normalize(vViewPosition), normal));
          #ifdef ICE_SERAC
          // (A serac's ice glows a little: lit from within like the glaciers' it shouted cobalt.)
          totalEmissiveRadiance += ((1.0 - sn) * vec3(0.03, 0.1, 0.17) * (0.6 + 0.9 * rim * rim) * ${NIGHT_F(0.35)} + sn * vec3(0.16, 0.17, 0.2) * ${NIGHT_F(0.15)});
          #else
          // (Greyer at the same brightness as it was (0.03, 0.14, 0.28): in the twilight it is most of the walls' colour, and the
          //  cobalt boxes were 'a stretched striped blue texture' — round 13.)
          // (The caps lit nearer the ground's own snow, (0.16, 0.17, 0.2) → (0.27, 0.28, 0.33): at twilight they came out a flat
          //  grey — 'its flat grey cap looks like rock', round 13's glacier critic.)
          totalEmissiveRadiance += ((1.0 - sn) * vec3(0.08, 0.17, 0.27) * (0.6 + 0.9 * rim * rim) * ${NIGHT_F(0.35)} + sn * vec3(0.27, 0.28, 0.33) * ${NIGHT_F(0.15)});
          // (The skirt lit as the ground snow round it is — the ground's own shader lights its snow brighter and bluer than a
          //  landform's material does, and the skirt met it a shade darker, an edge.)
          totalEmissiveRadiance += gIceFoot * vec3(0.04, 0.1, 0.25) * ${NIGHT_F(1.0)};
          #endif
          #ifdef ICE_SPIKE
          {
            // Tips lit from within, breathing slowly with the aurora (each cluster out of step).
            float tt = (vFogW.y - vBaseY) / vHt;
            float br = 0.65 + 0.35 * sin(uAurT * 0.6 + hash12(floor(mod(vOrg, 72000.0) / 37.0)) * 6.28);
            totalEmissiveRadiance += vec3(0.3, 0.9, 0.85) * smoothstep(0.75, 1.05, tt) * br * (0.4 + 0.8 * rim);
            // Light inside the shard, and a few facets catching it as a bright vertical streak.
            totalEmissiveRadiance += (1.0 - sn) * vec3(0.02, 0.06, 0.08) * (1.0 + rim);
            float fh = hash12(floor(vWN.xz * 6.0 + 50.0) + floor(mod(vOrg, 72000.0) / 37.0));
            totalEmissiveRadiance += (1.0 - sn) * vec3(0.55, 0.85, 1.0) * pow(fh, 8.0) * 0.9 * (0.4 + 0.6 * tt);
          }
          #endif
        }`,
      )
    }
    if (opts.strata) {
      s.fragmentShader = s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          // Generated sandstone (docs/ART_STYLE.md), mapped on the two vertical planes so the strata
          // stay level on every face; one tile is 110 m tall (mirror-wrapped vertically).
          vec3 an = abs(vWN);
          vec2 wxz = an.xz / max(an.x + an.z, 1e-3);
          float wy0 = vFogW.y + 9.0 * vnoise(vFogW.xz * 0.004);
          vec3 tx = texture2D(tRock, vec2(vFogW.z / 140.0, wy0 / 110.0)).rgb;
          vec3 tz = texture2D(tRock, vec2(vFogW.x / 140.0, wy0 / 110.0)).rgb;
          vec3 c = tx * wxz.x + tz * wxz.y;
          // A slow large-scale shift so neighbouring mesas are not the same rock.
          c *= mix(vec3(1.0), vec3(1.08, 0.86, 0.8), vnoise(vFogW.xz * 0.0007));
          // Variety along a long wall (the player: the canyon walls read as one texture repeated): the
          // formations change colour over a few km — cream sandstone, deep red, a grey-violet shale band —
          // their thickness wanders, desert varnish streaks run down the faces, and slabs have fallen
          // (blocky lighter scars).
          {
            float fz = vnoise(vFogW.xz * 0.00045 + 11.0), fz2 = vnoise(vFogW.xz * 0.0011 + 4.0);
            float band = fract((wy0 + 40.0 * fz2) / (60.0 + 50.0 * fz));
            vec3 cream = vec3(1.18, 1.05, 0.86), deep = vec3(0.86, 0.6, 0.5), shale = vec3(0.78, 0.74, 0.82);
            vec3 tint = mix(cream, deep, smoothstep(0.3, 0.7, fz));
            tint = mix(tint, shale, smoothstep(0.82, 0.9, band) * (1.0 - smoothstep(0.95, 1.0, band)) * 0.8);
            c *= mix(vec3(1.0), tint, 0.55);
            float along = (vFogW.x * wxz.y + vFogW.z * wxz.x);
            float varnish = smoothstep(0.55, 0.85, vnoise(vec2(along * 0.045, vFogW.y * 0.0025))) * smoothstep(0.4, 0.0, abs(vWN.y));
            c *= 1.0 - 0.38 * varnish;
            float slab = step(0.78, vnoise(floor(vec2(along / 38.0, vFogW.y / 26.0)) + 7.0)) * smoothstep(0.4, 0.0, abs(vWN.y));
            c = mix(c, c * vec3(1.22, 1.12, 1.0), slab * 0.6);
          }
          // Flat tops: sand-covered cap rock.
          vec3 top = texture2D(tSand, vFogW.xz / 30.0).rgb * vec3(0.95, 0.9, 0.85);
          c = mix(c, top, smoothstep(0.7, 0.92, vWN.y));
          #ifdef BIOME_ICE
          // Ice cliffs: blue-grey rock, icy bands, snow on every flat and gentle face.
          c = vec3(dot(c, vec3(0.333))) * vec3(0.68, 0.78, 0.92) * 1.25;
          c = mix(c, vec3(0.45, 0.78, 0.95), smoothstep(0.5, 0.58, fract(wy0 / 23.0)) * (1.0 - smoothstep(0.62, 0.7, fract(wy0 / 23.0))) * 0.7);
          // Frozen runs down the faces: vertical streaks of blue ice.
          c = mix(c, vec3(0.55, 0.82, 0.98), smoothstep(0.62, 0.8, vnoise(vec2((vFogW.x + vFogW.z) * 0.08, vFogW.y * 0.004))) * 0.5);
          c = mix(c, vec3(0.9, 0.93, 1.0), smoothstep(0.35, 0.75, vWN.y));
          #endif
          // Crevices darker, ledges lighter (the texture's own light and dark, pushed), and the foot
          // of the rock in its own shade where it meets the sand.
          float lum = dot(tx * wxz.x + tz * wxz.y, vec3(0.33));
          #ifdef BIOME_ICE
          c *= 0.88 + 0.3 * smoothstep(0.08, 0.5, lum);
          #else
          c *= 0.78 + 0.5 * smoothstep(0.08, 0.5, lum);
          #endif
          c *= mix(0.55, 1.0, smoothstep(2.0, 45.0, vFogW.y - vBaseY - 4.0));
          diffuseColor.rgb = c;
        }`,
      )
      // The strata's relief: the rock's normal map on the same two upright planes (its ledges lit, their undercuts in
      // shade), bent from the facet's own normal (the low-poly facets kept); not on the sand caps; off on LOW.
      s.fragmentShader = s.fragmentShader.replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        if (uRockNOn > 0.5) {
          vec3 rnA = abs(vWN);
          vec2 rnW = rnA.xz / max(rnA.x + rnA.z, 1e-3);
          float rnY = vFogW.y + 9.0 * vnoise(vFogW.xz * 0.004);
          float rnK = 1.0 - smoothstep(0.7, 0.92, vWN.y);
          if (rnK > 0.0) {
            mat3 rvm = mat3(viewMatrix);
            vec3 rnX = rockNrmV(vec2(vFogW.z / 140.0, rnY / 110.0), normal, rvm * vec3(0.0, 0.0, 1.0), rvm * vec3(0.0, 1.0, 0.0));
            vec3 rnZ = rockNrmV(vec2(vFogW.x / 140.0, rnY / 110.0), normal, rvm * vec3(1.0, 0.0, 0.0), rvm * vec3(0.0, 1.0, 0.0));
            normal = normalize(mix(normal, normalize(rnX * rnW.x + rnZ * rnW.y), rnK));
          }
        }`,
      )
    }
    if (opts.shadow) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\n${SHADOW_GLSL}`)
        .replace('#include <aomap_fragment>', `{ float shd = mix(0.25, 1.0, sunShadow(vFogW)); reflectedLight.directDiffuse *= shd; reflectedLight.directSpecular *= shd; }\n#include <aomap_fragment>`)
    }
  }
}

/** Ground + sky GLSL bundle, for custom ShaderMaterials. */
export const WORLD_GLSL = `${TERRAIN_GLSL}\n${SKY_GLSL}\n${NOISE_GLSL}`

/** Just the fog amount (for additive effects that must fade, not tint, with distance). */
export const SKY_FOG_ONLY = /* glsl */ `
float fogAmount(vec3 wpos) {
  float k = length(wpos - cameraPosition) * 0.000062;
  return clamp(1.0 - exp(-k * k), 0.0, 1.0);
}
`
