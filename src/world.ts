// The desert: sky dome (with fbm cumulus), two rings of far mountains, three terrain rings (fine near,
// coarse far, each snapped to its own grid so nothing swims), shader-wrapped pebbles, CPU-wrapped
// boulders and mesas (both collide, against their true lumpy profile), the env map.
import * as THREE from 'three'
import { REBASE, TILE } from './config'
import { ANY_FREE, BI, BI_FREE, BLACKI, BIOME, CF, CF_FREE, CFOREST, CITY, CR, FLOOD, RE, GI, LC, SULPH, CITY_TINT_U, CRATER_U, DAYK, EMBER_COOL, FILL_GROUND, SKYLIGHT_LAVA, groundBase, groundH, LAKES, LAND2, lakeDepth, LIGHT, MOUND_U, SU, SUN_DIR, STORM, SUN_EL, WORLD_FADE } from './terrain'
import { CityTrains } from './citytrain'
import { cityNear, cityStanding, citySurface, cityTop, districtAt, District } from './citylayout'
import { CityView } from './cityview'
import { CITY_REFL_U } from './cityreflect'
/** Where the painted ranges on the horizon give way to real ones (mountains()): the direction from the camera to POLAR
 *  SHELF's mountain region (xy), the cosine of its half-width as seen from here (z), on (w). */
const BACK_MASK = { value: new THREE.Vector4(0, 0, 1, 0) }
import { ICE_VARIANTS, iceGeometry } from './ice'
import { LAVA_VARIANTS, lavaGeometry } from './lava'
import { FOREST_VARIANTS, forestGeometry, type Part, type PartAt, type PartsProfile } from './forest'
import { JUNGLE_VARIANTS, jungleGeometry } from './jungle'
import { ENV_ON, envProp } from './envmodels'
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { cloudGlsl, LOOK, PLANET_R, SPACE_FN, SPACE_U } from './space'
import { MOON_GLSL, MOON_SKY_GLSL, MOON_SKY_U } from './moons'

/** The world's own landform shapes (ice or basalt) — the desert's mesas come from mesaGeometry. */
const landGeometryRaw = (kind: 'mesa' | 'butte' | 'spire', seed: number, v: number, env = ENV_ON.on) => BIOME === 'lava' ? lavaGeometry(kind, seed, v) : BIOME === 'forest' ? forestGeometry(kind, seed, v, env) : BIOME === 'jungle' ? jungleGeometry(kind, seed, v, env) : iceGeometry(kind, seed, v)
/** Built once per shape (the world, its clutter and the course's trackside all ask for the same ones:
 *  each was generated again — boot went from ~1 s to ~2.5 s with the clutter field). */
const LAND_CACHE = new Map<string, ReturnType<typeof landGeometryRaw>>()
const landGeometry = (kind: 'mesa' | 'butte' | 'spire', seed: number, v: number, env = ENV_ON.on) => {
  // (`env`: with the Sculta props or the old shapes — both kept once built, for same-page A/Bs: World.setEnvShapes.)
  const k = kind + seed + ':' + v + (env ? '' : ':old')
  let g = LAND_CACHE.get(k)
  if (!g) { LAND_CACHE.set(k, (g = landGeometryRaw(kind, seed, v, env))); g.geo.name ||= `${BIOME}:${kind}${v}` }
  return g
}
const MESA_CACHE = new Map<string, ReturnType<typeof mesaGeometry>>()
const mesaCached = (kind: Kind, seed: number, v: number) => {
  const k = kind + seed + ':' + v
  let g = MESA_CACHE.get(k)
  if (!g) { MESA_CACHE.set(k, (g = mesaGeometry(kind, seed, v))); g.geo.name = `mesa:${kind}${v}` }
  return g
}
/**
 * The world's landform shapes generated ahead of the World, one shape per step with `pause` between —
 * the same calls (and seeds) the constructor makes, so it finds them all cached. Generated inside it,
 * they were one 130 ms task: booting behind the world being flown (a planet arrival), a 130 ms freeze.
 */
export async function prebuildLand(pause: () => Promise<void>): Promise<void> {
  const ICE = BIOME === 'ice', LAVA = BIOME === 'lava', FOREST = BIOME === 'forest' || BIOME === 'jungle', JUNGLE = BIOME === 'jungle'
  const VAR = ICE ? ICE_VARIANTS : LAVA ? LAVA_VARIANTS : JUNGLE ? JUNGLE_VARIANTS : FOREST ? FOREST_VARIANTS : MESA_VARIANTS
  for (const kind of ['mesa', 'butte', 'spire'] as const) for (let v = 0; v < VAR[kind]; v++) {
    const seed = kind.length * 31 + 7 + v * 101
    if (ICE || LAVA || FOREST) landGeometry(kind, seed, v); else mesaCached(kind, seed, v)
    await pause()
  }
  for (const kind of ['butte', 'spire'] as const) for (let v = 0; v < 3; v++) { landGeometry(kind, kind.length * 31 + 7 + v * 101, v); await pause() }
}
import { FBMT_GLSL, NOISE_TEX, patchStandard, TEX, WORLD_GLSL } from './shaders'
import { SHADOW_GLSL, SHADOW_U } from './shadow'
import { LodPair, lodFade, patchLodDither, photoClears, PHOTO_CLEAR, type LodView } from './lod'
import { PlacePass, placeSupported } from './placepass'
import type { Canyon } from './canyon'
import { uploadFirst } from './upload'

export function rng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const smooth = (e0: number, e1: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)))
  return t * t * (3 - 2 * t)
}

// ───────────────────────────── sky ─────────────────────────────

/** The aurora's clock (shared: the sky, and the ice that reflects it). */
export const AUR_T = { value: 0 }

function skyMaterial(ground: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    // (Fades out as you climb to space: the space pass behind it shows through.)
    uniforms: { uTime: { value: 0 }, uAurT: AUR_T, uCloudOff: { value: new THREE.Vector2() }, tNoise: { value: NOISE_TEX }, uAir: { value: 1 }, uDip: { value: 0 }, uCloudFade: { value: 1 }, uCloudSlab: { value: 1 }, ...MOUND_U, ...MOON_SKY_U, ...(CITY ? CITY_TINT_U : {}), uSkyM: SPACE_U.uSkyM },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      uniform float uTime;
      uniform vec2 uCloudOff;
      uniform float uAir;
      uniform float uDip;
      uniform float uCloudFade;
      uniform float uCloudSlab;
      varying vec3 vDir;
      ${FBMT_GLSL}
      uniform mat3 uSkyM;
      ${MOON_GLSL}
      ${MOON_SKY_GLSL}
      // (Baked: three of these per pixel were 48 hashes — the costliest thing in the frame.)
      float fbm(vec2 p) { return fbmT(p); }
      void main() {
        vec3 d = normalize(vDir);
        // Up high the true horizon is below level (the dip): the dome's horizon follows it down.
        // (The gradient and the alpha only: shifting the sun and clouds too drew a second sun.)
        vec3 dh = normalize(vec3(d.x, d.y + uDip, d.z));
        vec3 c = skyColor(dh);
        float s = max(dot(d, SUN_DIR), 0.0);
        // This world's moons: behind the clouds, the air's light in front of them (a pale disc by day).
        vec4 moon = moonSky(d, uSkyM, length(fwidth(d)));
        #ifdef STORM
        moon = vec4(0.0); // (THUNDERHEAD: a total overcast — no moon, no stars)
        #endif
        #ifdef EJECTA
        moon.rgb *= max(0.0, 1.0 - uEjDark * 2.3); // (EJECTA: gone under the ash — round 2)
        #endif
        c += moon.rgb * smoothstep(-0.01, 0.02, d.y);
        ${ground ? `c = mix(c, ${BIOME === 'lava' ? 'vec3(0.06, 0.04, 0.035)' : BIOME === 'ice' ? 'vec3(0.6, 0.66, 0.8)' : BIOME === 'forest' ? 'vec3(0.2, 0.3, 0.12)' : BIOME === 'jungle' ? 'vec3(0.05, 0.08, 0.05)' : BIOME === 'city' ? 'vec3(0.035, 0.014, 0.05)' : 'vec3(0.62, 0.3, 0.13)'}, 1.0 - smoothstep(-0.08, 0.0, d.y));` : ''}
        // Fair-weather cumulus on a plane 2.6 km up: fbm coverage, lit tops, grey-blue bases,
        // thinned toward the horizon where they would alias.
        if (d.y > 0.015) {
          vec2 cp = d.xz / d.y * 2600.0 + uCloudOff;
          float base = fbm(cp * 0.00032);
          float cov = smoothstep(0.52, 0.78, base);
          #ifdef BIOME_ICE
          cov *= 0.08; // (a clear twilight: barely any cloud, so the aurora and stars show)
          #endif
          #ifdef BIOME_JUNGLE
          cov = smoothstep(0.28, 0.66, base); // (the rains: a low, near-total overcast)
          #endif
          #ifdef CFOREST
          cov = smoothstep(0.6, 0.82, base) * 0.55; // (CLOUD FOREST: over the cloud, a clear dawn — a few high clouds)
          #endif
          #ifdef BALLOONS
          cov *= 0.45; // (DAWN BALLOONS: a clear dawn — white cumulus swallowed the pale balloons, the art critic)
          #endif
          #ifdef BIOME_LAVA
          cov = min(1.0, cov * 1.4 + 0.1); // (an ash sky)
          #endif
          #ifdef BIOME_CITY
          cov *= 0.75; // (scattered low cloud over the city)
          #endif
          float detail = fbm(cp * 0.0016 + 3.0);
          cov *= smoothstep(0.25, 0.55, detail + cov * 0.4);
          // (Climbing to the cloud layer: the painted clouds give way to the real deck — src/world.ts.)
          cov *= uCloudFade;
          float lit = clamp(fbm(cp * 0.00032 + SUN_DIR.xz * 0.06) - base + 0.55, 0.0, 1.0);
          vec3 cc = mix(vec3(0.62, 0.68, 0.8) * mix(vec3(1.0), SUN_TINT, 0.5), vec3(1.9, 1.8, 1.65) * SUN_TINT, lit);
          cc += vec3(1.0, 0.8, 0.55) * pow(s, 6.0) * 0.6;
          // Depth: thick cores darker and cooler underneath; thin edges facing the sun silver.
          cc *= mix(1.0, 0.72, smoothstep(0.55, 0.95, cov) * (1.0 - lit));
          cc += vec3(1.2, 1.1, 0.95) * SUN_TINT * cov * (1.0 - cov) * 3.0 * pow(s, 5.0) * 0.8;
          // Far clouds take the colour of the air in front of them (they recede into the horizon).
          cc = mix(cc, skyColor(vec3(d.x, 0.03, d.z)) * 1.08, (1.0 - smoothstep(0.02, 0.22, d.y)) * 0.65);
          #ifdef BIOME_LAVA
          // Ash clouds: dark, lit from below by the lava's glow toward the horizon.
          cc = mix(vec3(0.05, 0.04, 0.045), vec3(0.5, 0.15, 0.05), (1.0 - smoothstep(0.02, 0.35, d.y)) * (0.4 + 0.6 * lit));
          #endif
          #ifdef BIOME_JUNGLE
          // Rain clouds: heavy and grey-green, barely lit, melting into the mist at the horizon.
          cc = mix(vec3(0.1, 0.12, 0.115), vec3(0.28, 0.32, 0.3), lit) * (0.85 + 0.3 * detail);
          cc = mix(cc, skyColor(vec3(d.x, 0.03, d.z)) * 0.95, (1.0 - smoothstep(0.02, 0.25, d.y)) * 0.75);
          #endif
          #ifdef CFOREST
          // Sunrise: undersides lilac-grey, the lit sides gold.
          cc = mix(vec3(0.42, 0.38, 0.45), vec3(1.4, 1.05, 0.78), lit) * (0.85 + 0.3 * detail);
          cc = mix(cc, skyColor(vec3(d.x, 0.03, d.z)) * 1.05, (1.0 - smoothstep(0.02, 0.25, d.y)) * 0.6);
          #endif
          #ifdef BIOME_CITY
          // YAKOU's clouds: dark, lit from below by the city — magenta toward the horizon, where you see their undersides.
          cc = mix(vec3(0.012, 0.007, 0.02), vec3(0.4, 0.09, 0.3) * (0.6 + 0.6 * detail), (1.0 - smoothstep(0.02, 0.45, d.y)) * (0.45 + 0.55 * (1.0 - lit)));
          #endif
          #ifdef NIGHT_SKY
          // (By night the clouds are dim shapes against the stars, not lit white.)
          cc *= mix(0.1, 1.0, smoothstep(-0.12, 0.25, SUN_DIR.y));
          #endif
          #ifdef STORM
          // The storm's deck: black-green bellies, and in a flash lit from within — the strike's side brightest, thick
          // cores glowing through, the thin places darker.
          cc = vec3(0.014, 0.018, 0.018) * (0.7 + 0.6 * detail);
          cc += vec3(0.62, 0.68, 0.9) * uFlash * (0.25 + 1.1 * smoothstep(0.35, 0.9, detail) * cov) * (0.35 + 0.65 * pow(max(dot(d, uFlashDir), 0.0), 3.0));
          #endif
          float fade = smoothstep(0.015, 0.16, d.y);
          // High cirrus, 9 km up: thin streaks drawn out along the wind, behind the cumulus.
          vec2 hp = d.xz / d.y * 9000.0 + uCloudOff * 1.7;
          float ci = fbmT(hp * vec2(0.00006, 0.00028) + 7.3) * 0.7 + fbmT(hp * 0.0011 + 2.1) * 0.3;
          float cir = smoothstep(0.5, 0.78, ci) * smoothstep(0.03, 0.25, d.y) * (1.0 - cov);
          #if defined(BIOME_ICE)
          cir *= 0.15;
          #elif (defined(BIOME_JUNGLE) && !defined(CFOREST)) || defined(BIOME_CITY)
          cir = 0.0;
          #endif
          #ifdef NIGHT_SKY
          cir *= smoothstep(-0.12, 0.25, SUN_DIR.y);
          #endif
          #ifdef EJECTA
          // (EJECTA: the cirrus gone under the ash, the cumulus darkened — bright cream cirrus stayed up under the full
          //  eruption: the dusk never came — round 2.)
          cir *= max(0.0, 1.0 - uEjDark * 2.3);
          cc *= 1.0 - uEjDark;
          #endif
          c = mix(c, vec3(1.45, 1.42, 1.38) * SUN_TINT + vec3(1.0, 0.8, 0.55) * pow(s, 8.0) * 0.5, cir * 0.42 * uCloudFade);
          float thick = 0.0;
          #if !defined(BIOME_LAVA) && !defined(BIOME_JUNGLE) && !defined(BIOME_CITY) && !defined(BIOME_ICE) && !defined(STORM) && !defined(CFOREST)
          // Their height: the same field met again 300, 600 and 900 m up (drawn top first), each a little narrower — the clouds
          // tapering into domes, brighter as they climb into the sun. Overhead a base hides its own top; toward the horizon the
          // levels part and a cloud shows its sides, and they slide over each other as you fly (one flat plane read as
          // clouds painted on the sky — the user, 2026-12-28: 'fog and clouds').
          if (uCloudSlab > 0.5) {
            // (Each level's height jittered per pixel by up to half a step, its edge softer: at a grazing angle the levels showed
            //  as 'stacks of horizontal stripes' in the low puffs — the critic after 9739c50.)
            // (The jitter smooth and tied to the sky, not per pixel: per pixel it left 'sandy speckle at the rims' that would
            //  crawl as the clouds move — the critic after it.)
            float lj = (fbm(d.xz / d.y * 2600.0 * 0.0031 + uCloudOff * 0.0031 + 11.0) - 0.5) * 1.6;
            for (int li = 3; li >= 1; li--) {
              float hk = (float(li) + lj * 0.9) / 3.0;
              vec2 cpL = d.xz / d.y * (2600.0 + 900.0 * hk) + uCloudOff;
              float bL = fbm(cpL * 0.00032);
              float covL = smoothstep(0.48 + 0.1 * hk, 0.82 + 0.05 * hk, bL) * smoothstep(0.22, 0.58, fbm(cpL * 0.0016 + 3.0) + bL * 0.4) * uCloudFade;
              thick += covL;
              #ifdef BALLOONS
              covL *= 0.45;
              #endif
              float litL = clamp(fbm(cpL * 0.00032 + SUN_DIR.xz * 0.06) - bL + 0.55 + 0.12 * hk, 0.0, 1.0);
              vec3 cL = mix(vec3(0.62, 0.68, 0.8) * mix(vec3(1.0), SUN_TINT, 0.5) * (0.85 + 0.4 * hk), vec3(1.9, 1.8, 1.65) * SUN_TINT * (0.92 + 0.16 * hk), litL);
              cL += vec3(1.0, 0.8, 0.55) * pow(s, 6.0) * 0.6;
              cL = mix(cL, skyColor(vec3(d.x, 0.03, d.z)) * 1.08, (1.0 - smoothstep(0.02, 0.22, d.y)) * 0.65);
              #ifdef NIGHT_SKY
              cL *= mix(0.1, 1.0, smoothstep(-0.12, 0.25, SUN_DIR.y));
              #endif
              c = mix(c, cL, covL * fade * 0.9);
            }
          }
          #endif
          // (Bases darker where the cloud stands tall over them — 'evenly white, no darker bases', the critic.)
          cc *= 1.0 - 0.32 * smoothstep(0.4, 2.2, thick);
          c = mix(c, cc, cov * fade * 0.92);
        }
        // A bank of distant cloud along the horizon, above the mountains: tops lit on the sun's side,
        // dissolving into the haze — the farthest thing you see, and the sense of how far that is.
        // (Not in the rains: over MONSOON's mist it drew a bright seam behind the hills.)
        #ifdef BIOME_CITY
        // The rest of the city, past the drawn blocks: a skyline all round, windows pricked in it, deep in the haze.
        if (d.y < 0.05 && d.y > -0.01) {
          float az = atan(d.x, d.z);
          float cw = 0.0045, ci = floor(az / cw);
          float hgt = 0.004 + 0.03 * pow(hash12(vec2(ci, 3.0)), 3.0) + 0.006 * hash12(vec2(ci * 0.37, 1.0));
          if (d.y < hgt) {
            vec2 wg = vec2(az / cw * 6.0, d.y * 1600.0);
            float wl = step(0.82, hash12(floor(wg))) * step(0.25, fract(wg.x)) * step(0.3, fract(wg.y));
            vec3 sil = vec3(0.02, 0.01, 0.035) + vec3(1.0, 0.6, 0.7) * wl * 0.25;
            // (Mostly the haze: darker than the hazed towers in front of it, it read as nearer than they were.)
            c = mix(c, mix(sil, skyColor(vec3(d.x, 0.0, d.z)), 0.8), smoothstep(0.0, 0.002, hgt - d.y));
          }
        }
        #endif
        #if !defined(BIOME_ICE) && !defined(BIOME_JUNGLE) && !defined(BIOME_CITY)
        if (d.y > -0.005 && d.y < 0.09) {
          float az = atan(d.z, d.x);
          float top = 0.025 + 0.03 * fbmT(vec2(az * 3.2, 1.7) + uCloudOff * 0.00002) + 0.018 * fbmT(vec2(az * 11.0, 4.1));
          float inBank = 1.0 - smoothstep(top - 0.012, top, d.y);
          float puff = fbmT(vec2(az * 26.0, d.y * 60.0) + 9.0);
          vec3 bank = mix(skyColor(vec3(d.x, 0.0, d.z)) * 1.12, vec3(1.25, 1.2, 1.12) * SUN_TINT, 0.35 + 0.4 * puff);
          bank += vec3(1.0, 0.82, 0.6) * pow(s, 4.0) * 0.5;
          #ifdef BIOME_LAVA
          bank = mix(vec3(0.12, 0.07, 0.06), vec3(0.55, 0.2, 0.08), puff);
          #endif
          #ifdef NIGHT_SKY
          bank *= mix(0.15, 1.0, smoothstep(-0.12, 0.25, SUN_DIR.y));
          #endif
          c = mix(c, bank, inBank * smoothstep(0.004, 0.02, d.y) * 0.45);
        }
        #endif
        #if (defined(BIOME_ICE) || defined(NIGHT_SKY)) && !defined(STORM)
        // Polar twilight (and any world arrived at by night): stars overhead (twinkling a little), and the aurora.
        {
          vec2 sg = vec2(atan(d.x, d.z) * 240.0, asin(clamp(d.y, -1.0, 1.0)) * 240.0);
          vec2 cell = floor(sg);
          float st = step(0.9965, hash12(cell)) * smoothstep(0.08, 0.35, d.y);
          float tw = 0.65 + 0.35 * sin(uTime * (2.0 + hash12(cell + 3.1) * 4.0) + hash12(cell) * 40.0);
          float sz = 1.0 - smoothstep(0.0, 0.35, length(fract(sg) - 0.5));
          // (Not under a high sun — AVALANCHE's alpine day: stars in a blue noon sky, its intro's long lens showed them.)
          float dark = 1.0 - smoothstep(0.12, 0.3, SUN_DIR.y);
          #ifdef BIOME_CITY
          dark = 0.7; // (the city's haze dims them)
          #endif
          c += vec3(0.85, 0.9, 1.0) * st * tw * sz * 1.6 * dark * (1.0 - moon.a);
          #ifdef BIOME_ICE
          c += aurora(d) * dark;
          #endif
        }
        #endif
        // The sun: a hot disk (past bloom's threshold) and a wide glare.
        #if defined(BIOME_LAVA)
        c += vec3(1.0, 0.4, 0.2) * (smoothstep(0.99955, 0.9998, s) * 6.0 + pow(s, 900.0) * 1.5 + pow(s, 30.0) * 0.15 + pow(s, 4.0) * 0.06);
        #elif defined(BALLOONS)
        // DAWN BALLOONS: the sun behind the ridge till you top its shadow — then up out of the horizon as you cross into the
        // light; before it, a gold crown over the ridge where it will rise. (In view from the grid, its glare washed out the
        // balloons and the gates in the middle of the frame, and the shaded valley read as a bug — the art critic.)
        {
          float rise = bvLitK(cameraPosition);
          vec3 sd = normalize(vec3(SUN_DIR.x, mix(-0.03, SUN_DIR.y, rise), SUN_DIR.z));
          float s2 = max(dot(d, sd), 0.0);
          c += vec3(1.0, 0.82, 0.6) * (smoothstep(0.99955, 0.9998, s2) * 30.0 + pow(s2, 900.0) * 3.0 + pow(s2, 30.0) * 0.25 + pow(s2, 4.0) * 0.06) * smoothstep(-0.005, 0.01, d.y);
          float az = max(dot(normalize(d.xz + vec2(1e-5, 0.0)), normalize(SUN_DIR.xz)), 0.0);
          c += vec3(1.0, 0.62, 0.3) * pow(az, 16.0) * exp(-max(d.y, 0.0) * 25.0) * 0.8 * (1.0 - rise);
        }
        #elif defined(CFOREST)
        // CLOUD FOREST: the sun just up — a hot gold disc and a wide glare (over the cloud; under it the slab below hides it).
        c += vec3(1.0, 0.72, 0.45) * (smoothstep(0.99955, 0.9998, s) * 30.0 + pow(s, 900.0) * 3.0 + pow(s, 30.0) * 0.4 + pow(s, 4.0) * 0.14);
        #elif defined(BIOME_JUNGLE) && !defined(STORM)
        // Behind the overcast: no disc, a pale bright smear where the sun is.
        c += vec3(0.9, 0.95, 0.85) * (pow(s, 60.0) * 0.35 + pow(s, 6.0) * 0.1);
        #elif defined(STORM)
        // (Night: no sun.)
        #elif defined(BIOME_CITY)
        // (YAKOU's star is under the horizon, always: nothing.)
        #elif defined(BIOME_ICE)
        c += vec3(1.0, 0.75, 0.6) * (smoothstep(0.99955, 0.9998, s) * 12.0 + pow(s, 900.0) * 2.0 + pow(s, 30.0) * 0.15 + pow(s, 4.0) * 0.05);
        #elif defined(GIANTS)
        // (GIANTS: under the roof the disc and its halo a tenth — peeking through the vault's gaps frame by frame, bloomed,
        //  it flashed the whole screen ~18 times a race; the shafts carry the sun there — the art critic, round 2.)
        c += vec3(1.0, 0.9, 0.75) * (smoothstep(0.99955, 0.9998, s) * 40.0 + pow(s, 900.0) * 4.0 + (pow(s, 30.0) * 0.4 + pow(s, 4.0) * 0.1) * 0.45) * mix(0.1, 1.0, smoothstep(0.34, 1.0, uSunK));
        #else
        c += vec3(1.0, 0.9, 0.75) * (smoothstep(0.99955, 0.9998, s) * 40.0 + pow(s, 900.0) * 4.0 + (pow(s, 30.0) * 0.4 + pow(s, 4.0) * 0.1) * ${BIOME === 'forest' ? '0.45' : '1.0'});
        #endif
        #ifdef BIOME_CITY
        // The bay's sun (your second picture): a huge striped disc low in the north, at the end of its avenues; behind
        // the city, in the haze.
        if (uCityBay > 0.01) {
          vec3 bd = normalize(vec3(0.0, 0.13, 1.0));
          float br = acos(clamp(dot(d, bd), -1.0, 1.0)), R = 0.19, by = (d.y - bd.y) / R;
          vec3 bc = mix(vec3(1.0, 0.1, 0.5), vec3(1.0, 0.78, 0.25), smoothstep(-0.9, 0.9, by)) * 2.2;
          float gap = by < 0.1 ? step(fract((by - 0.1) * 7.0), 0.18 + 0.5 * clamp(-by, 0.0, 1.0)) : 0.0;
          float disc = (1.0 - smoothstep(R - 0.003, R, br)) * (1.0 - gap) * step(-0.01, d.y);
          c = mix(c, bc, disc * uCityBay);
          c += vec3(1.0, 0.2, 0.55) * 0.5 * exp(-max(br - R, 0.0) * 8.0) * uCityBay * step(-0.01, d.y);
        }
        #endif
        #if defined(CFOREST) || defined(CF_FREE)
        // CLOUD FOREST's cloud: the slab along this ray from the camera (to the sky: as far as it goes) — from under it a
        // grey overcast, the sun gone; from above it, below the horizon, the cloud sea.
        {
          float y = cameraPosition.y, L = 0.0, top = cfCeil();
          if (d.y > 0.002) L = max(0.0, top - max(y, ${CF.base.toFixed(1)})) / d.y * step(y, top);
          else if (d.y < -0.002) L = max(0.0, min(y, top) - ${CF.base.toFixed(1)}) / -d.y * step(${CF.base.toFixed(1)}, y);
          // (Level: in the slab, all cloud; over it, cloud only on the rays dipping under the horizon — a 2 px band of it
          //  on the sky's level rays before.)
          else L = (y >= ${CF.base.toFixed(1)} && y <= top) || (y > top && d.y < 0.0) ? 1e6 : 0.0;
          vec3 cc = cfCloudCol(y, d);
          // From under it, its base a ceiling: dark bellies between its seams where the ray meets it, drifting — a uniform
          // grey read as an overcast sky, the climb toward it unfelt (the art critic).
          if (y < ${CF.base.toFixed(1)} && d.y > 0.002) {
            vec2 hp = cameraPosition.xz + d.xz * ((${CF.base.toFixed(1)} - y) / d.y);
            // (And a fine octave, lumps of 30–80 m, its contrast growing as you near it: from 50–150 m under it the 900 m bellies
            //  were bigger than what you saw — flat grey: round 2.)
            float bn = fbmT(hp * 0.0011 + vec2(uTime * 0.004, 0.0)) * 0.5 + fbmT(hp * 0.0042 + 3.7) * 0.28 + fbmT(hp * 0.016 + 5.1) * 0.22;
            float near = 1.0 - smoothstep(1500.0, 9000.0, length(hp - cameraPosition.xz));
            cc *= mix(1.0, mix(0.62, 1.0, smoothstep(0.32, 0.72, bn)), near * min(1.0, 0.6 + 0.6 * smoothstep(${(CF.base - 400).toFixed(1)}, ${(CF.base - 30).toFixed(1)}, y)));
          }
          // In it, looking up: the cloud's full depth and more near its top — no waves on those rays. (Through the thin parts of
          //  the moss forest's waves the sun's disc, the cirrus and blue sky showed 150–250 m under the top: the reveal spent
          //  before the break — round 2. The waves stay on the near-level rays: the walls.)
          float kRay = cfKAt(cfCamL().z + d.z * min(L, 60000.0));
          if (y >= ${CF.base.toFixed(1)} && y <= top && d.y > 0.05) { kRay = (1.0 + 2.5 * cfLipK()) / 340.0; L += 400.0 * (1.0 - smoothstep(top - 40.0, top, y)); }
          c = mix(c, cc, (1.0 - exp(-L * kRay)) * cfRegW(cameraPosition));
        }
        #endif
        #ifdef CF_FREE
        // Over CLOUD FOREST's cloud in MONSOON's open world, its clear dawn: above the cloud the overcast is below you —
        // warm low, blue high, the sun's glow. (On its own page its sky is this; here the world's overcast, which over a sea
        // of cloud read as a lid.)
        {
          float wSky = cfRegW(cameraPosition) * smoothstep(${(CF.ceil - 20).toFixed(1)}, ${(CF.ceil + 150).toFixed(1)}, cameraPosition.y) * smoothstep(-0.08, 0.0, d.y);
          if (wSky > 0.0) {
            vec3 clear = mix(vec3(0.95, 0.82, 0.62), vec3(0.32, 0.48, 0.78), smoothstep(-0.02, 0.45, d.y));
            float sdot = max(dot(d, normalize(SUN_DIR)), 0.0);
            clear += vec3(1.0, 0.75, 0.45) * (pow(sdot, 8.0) * 0.5 + pow(sdot, 400.0) * 3.0);
            c = mix(c, clear, wSky);
          }
        }
        #endif
        #ifdef GIANTS
        // GIANTS: inside the grove the sky is its canopy — gold haze at eye level (the gaps between the trunks show haze,
        // not white sky strobing at Mach 7), dark canopy from ~4° up, a ragged glow where the sun comes in (the shafts'
        // source). (A flat dark plane 205–240 m up stood in for it, below the crowns: a low ceiling on stumpy columns —
        // "very very weird", the user; the art critic, round 3.) By the camera's place, as the grove's haze.
        {
          float gcz = cameraPosition.z, gcx = cameraPosition.x - giLineXS(gcz);
          float cin = smoothstep(${(GI.span[0] - 800).toFixed(1)}, ${(GI.span[0] + 800).toFixed(1)}, gcz) * (1.0 - smoothstep(${(GI.span[1] - 800).toFixed(1)}, ${(GI.span[1] + 800).toFixed(1)}, gcz)) * (1.0 - smoothstep(2000.0, 2800.0, abs(gcx))) * (1.0 - smoothstep(300.0, 520.0, cameraPosition.y));
          if (cin > 0.0) {
            vec3 gh = vec3(0.98, 0.86, 0.6) * (0.6 + 0.35 * uSunK) * 0.75;
            vec3 inG = mix(gh, vec3(0.030, 0.052, 0.034), smoothstep(0.06, 0.32, d.y));
            float az = atan(d.x, d.z), sd = max(0.0, dot(d, normalize(SUN_DIR)));
            float rag = 0.6 + 0.4 * (0.5 + 0.5 * sin(az * 23.0 + 7.0 * sin(az * 5.0)));
            inG = mix(inG, gh * 1.25, smoothstep(0.80, 0.97, sd) * rag);
            c = mix(c, inG, cin);
          }
        }
        #endif
        // (In space mode only the sky above the horizon: below it the planet shows, not a painted ground.)
        gl_FragColor = vec4(c, uAir < 0.999 ? uAir * smoothstep(-0.04, 0.01, dh.y) : 1.0);
      }`,
  })
}

/** A ring of far mountains around the camera, three ranges deep (15, 23, 33 km). Not flat cut-outs:
 *  each column carries its ridge height and slope, so the faces are lit and shadowed by the sun, cut
 *  by gullies, capped with snow where it is high and cold; and every range sinks into the air — the
 *  farther the paler and bluer, the foot lost in valley haze (aerial perspective). */
function mountains(): THREE.Mesh {
  const seg = 900
  const layers = [
    // (Grand on purpose: at 33 km a 1.9 km peak is 3 degrees of sky — it read as a smudge.)
    { r: 33000, amp: 3.6, seed: 7.9, far: 1.0 },
    { r: 23000, amp: 2.2, seed: 4.2, far: 0.55 },
    { r: 15000, amp: 1.0, seed: 1.7, far: 0.15 },
  ]
  const pos: number[] = [], at: number[] = [], ah: number[] = [], idx: number[] = []
  const n1 = (x: number, s: number) => Math.sin(x * 3 + s) * 0.5 + Math.sin(x * 7.3 + s * 2) * 0.25 + Math.sin(x * 17.1 + s * 3) * 0.14 + Math.sin(x * 41 + s) * 0.07 + Math.sin(x * 97 + s * 5) * 0.03
  // Ridged: sharp crests (1 − |noise|), so peaks are peaks, not hills.
  const ridged = (x: number, s: number) => 1 - Math.abs(Math.sin(x * 5.3 + s) * 0.6 + Math.sin(x * 13.7 + s * 1.7) * 0.3 + Math.sin(x * 29 + s * 2.3) * 0.1)
  const H = (a: number, L: (typeof layers)[number]) => 150 + Math.max(0, 0.25 + n1(a, L.seed) * 0.45 + ridged(a, L.seed + 3) * 0.55 - 0.3) * 1100 * L.amp
  // (Its waves aren't whole turns, so the ring didn't close: due east the ranges stopped in a sheer cliff. The last 20°
  //  hand over to the first.)
  const height = (a: number, L: (typeof layers)[number]) => {
    const t = Math.min(1, Math.max(0, (a - (Math.PI * 2 - 0.35)) / 0.35)), w = t * t * (3 - 2 * t)
    return H(a, L) * (1 - w) + H(a - Math.PI * 2, L) * w
  }
  for (const L of layers) {
    const start = pos.length / 3
    for (let i = 0; i <= seg; i++) {
      const a = (i / seg) * Math.PI * 2
      const h = height(a, L)
      // Slope along the ring (m per m of arc): which way the face turns.
      const da = (Math.PI * 2) / seg
      const slope = (height(a + da, L) - height(a - da, L)) / (2 * da * L.r)
      const x = Math.cos(a) * L.r, z = Math.sin(a) * L.r
      pos.push(x, -400, z, x, h, z)
      at.push(L.far, 0, L.far, 1)
      ah.push(h, slope, h, slope)
    }
    for (let i = 0; i < seg; i++) {
      const v = start + i * 2
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 2))
  g.setAttribute('aH', new THREE.Float32BufferAttribute(ah, 2))
  g.setIndex(idx)
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthWrite: false,
    uniforms: { ...MOUND_U, ...WORLD_FADE, uBackMask: BACK_MASK },
    vertexShader: /* glsl */ `
      attribute vec2 aT;
      attribute vec2 aH;
      uniform vec4 uWorldFade;
      uniform vec4 uBackMask;
      varying vec2 vT;
      varying vec2 vH;
      varying vec3 vDir;
      void main() {
        vT = aT; vH = aH;
        // Climbing: the far ranges sink below the horizon (dithering them away left a pepper of holes).
        vec3 ps = position;
        ps.y = mix(ps.y, -0.02 * length(ps.xz), uWorldFade.w);
        // (Sunk where the real mountains stand, toward POLAR SHELF's region: drawn at the back of everything, the painted
        //  ranges and their tree line came out over the real ones.)
        if (uBackMask.w > 0.5) ps.y = mix(ps.y, -400.0, smoothstep(uBackMask.z - 0.08, uBackMask.z + 0.02, dot(normalize(ps.xz), uBackMask.xy)));
        vDir = ps;
        vec4 p = projectionMatrix * modelViewMatrix * vec4(ps, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      varying vec2 vT;
      varying vec2 vH;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float far = vT.x, v = vT.y;
        float hTop = vH.x, slope = vH.y;
        float h = mix(-400.0, hTop, v);                  // height of this point on the face (m)
        float az = atan(d.z, d.x);
        // The face's normal, faked: toward the camera, turned along the ring by the slope, leaning up
        // near the crest; and gullies (vertical noise) breaking it up.
        vec3 radial = normalize(vec3(d.x, 0.0, d.z)), along = vec3(-radial.z, 0.0, radial.x);
        // (Sized in metres along the face, near-square: stretched 4:1 up the face they hung down every range like a
        //  curtain — the art critic, all five worlds.)
        float arc = az * length(vDir.xz);
        float gully = vnoise(vec2(arc * 0.016, h * 0.01)) * 0.6 + vnoise(vec2(arc * 0.045, h * 0.028)) * 0.4;
        vec3 n = normalize(-radial + along * (-slope * 2.2 + (gully - 0.5) * 0.9) + vec3(0.0, 0.25 + 0.9 * smoothstep(0.55, 1.0, v), 0.0));
        float sun = clamp(dot(n, SUN_DIR) * 0.8 + 0.25, 0.0, 1.0);
        // Rock and what grows / lies on it, per world.
        vec3 lit = vec3(0.58, 0.33, 0.22), shade = vec3(0.2, 0.13, 0.13);      // red rock
        float snowLine = 1e9, green = 0.0;
        #ifdef BIOME_ICE
        lit = vec3(0.55, 0.58, 0.66); shade = vec3(0.2, 0.24, 0.34); snowLine = 700.0;
        #endif
        #ifdef BIOME_LAVA
        lit = vec3(0.14, 0.1, 0.1); shade = vec3(0.05, 0.04, 0.045);
        #endif
        #ifdef BIOME_FOREST
        lit = vec3(0.5, 0.5, 0.48); shade = vec3(0.17, 0.19, 0.22); snowLine = 2300.0; green = 1.0;
        #endif
        #ifdef BIOME_JUNGLE
        snowLine = 1e9; // (green to the summits: the rainforest's ridges, half lost in cloud)
        #endif
        vec3 c = mix(shade, lit, sun) * (0.85 + 0.3 * gully);
        #if !defined(BIOME_ICE) && !defined(BIOME_LAVA) && !defined(BIOME_FOREST) && !defined(BIOME_CITY)
        // RED MESA's ranges are the mesas' own rock: level beds, thick and thin, wandering a little (pale paper
        // scenery with streaks before, next to strata on every mesa).
        float bedH = h + 70.0 * vnoise(vec2(arc * 0.0005, 1.3));
        float bed = vnoise(vec2(arc * 0.0008, bedH * 0.011)) * 0.7 + vnoise(vec2(arc * 0.002, bedH * 0.03 + 4.0)) * 0.3;
        c *= mix(vec3(0.78, 0.72, 0.74), vec3(1.14, 1.02, 0.9), smoothstep(0.28, 0.72, bed));
        #endif
        // Forest on the lower slopes (VERDANT): dark green giving way to rock above the tree line.
        float tl = 1300.0 + 400.0 * (vnoise(vec2(az * 90.0, 3.0)) - 0.5);
        #ifdef BIOME_JUNGLE
        tl = 1e9;
        #endif
        c = mix(c, mix(vec3(0.05, 0.1, 0.05), vec3(0.16, 0.26, 0.1), sun), green * (1.0 - smoothstep(tl - 60.0, tl + 60.0, h)));
        // Snow: above the line, more on gentle (up-facing) faces, streaming down the gullies.
        float sl = snowLine + 160.0 * (gully - 0.5) - 260.0 * n.y;
        c = mix(c, mix(vec3(0.55, 0.62, 0.78), vec3(1.05, 1.05, 1.08), sun), smoothstep(sl - 40.0, sl + 40.0, h));
        #ifdef BIOME_LAVA
        // The foothills lit from below by the lava fields.
        c += vec3(0.35, 0.08, 0.02) * (1.0 - smoothstep(0.0, 0.35, v)) * (1.0 - far * 0.7);
        #endif
        #ifdef NIGHT_SKY
        // (By night, the ranges' fixed colours — lit rock, sunlit snow — dimmed: they glowed pink against the stars.)
        c *= mix(0.1, 1.0, smoothstep(-0.12, 0.25, SUN_DIR.y));
        #endif
        // The air between: the range takes the colour of the horizon sky — more with distance, and
        // most at its foot (valley haze). The sun's side glows.
        vec3 sky = skyColor(vec3(d.x, 0.02 + max(d.y, 0.0) * 0.4, d.z));
        float haze = mix(0.18, 0.6, far) + (1.0 - smoothstep(0.0, 0.45, v)) * mix(0.35, 0.25, far);
        #ifdef BIOME_JUNGLE
        haze = haze * 0.7 + 0.35 + (1.0 - smoothstep(0.0, 0.6, v)) * 0.3; // the range's foot lost in the mist
        #endif
        c = mix(c, sky, clamp(haze, 0.0, 0.96));
        // (Its foot into the colour the ground's far edge fades to — the sky's under the horizon: hazed to the sky's over it,
        //  the range stood on a pale strip, floating — round 4's art critic, RED MESA's wide view.)
        c = mix(c, skyColor(vec3(d.x, -0.03, d.z)), (1.0 - smoothstep(0.0, 0.24, v)) * 0.85);
        #if defined(CFOREST) || defined(CF_FREE)
        // Through CLOUD FOREST's cloud too: from inside it the ranges showed round the horizon, gold-hazed, through the
        // white; from over it their feet are in the cloud sea, their summits out of it.
        {
          vec3 wp = vec3(cameraPosition.x + vDir.x, vDir.y, cameraPosition.z + vDir.z);
          c = mix(c, cfCloudCol(cameraPosition.y, normalize(wp - cameraPosition)), (1.0 - exp(-cfDepth(wp) * cfKAt(cfLZ(wp)))) * cfRegW(cameraPosition));
        }
        #endif
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const m = new THREE.Mesh(g, mat)
  m.frustumCulled = false
  m.renderOrder = -9
  return m
}

// ───────────────────────────── terrain ─────────────────────────────

/** A ring's cells in square blocks of `blk` cells, each block's triangles together in the index (blockCull draws only
 *  the blocks a camera can see). `rows`: the blocks row by row (the map's top-down view sees a rectangle of them);
 *  otherwise the middle ones first, then the rest round by their bearing from the centre (a view out from the middle
 *  sees a wedge of them: one or two runs of the index). */
interface RingBlock { start: number; count: number; x0: number; z0: number; x1: number; z1: number }
function ringGeometry(spacing: number, cells: number, hole: number, blk = cells, rows = false): THREE.BufferGeometry {
  const n = cells + 1
  const half = (cells * spacing) / 2
  const pos = new Float32Array(n * n * 3)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      const k = (j * n + i) * 3
      pos[k] = -half + i * spacing
      pos[k + 2] = -half + j * spacing
    }
  const nb = Math.ceil(cells / blk), order: [number, number, number][] = []
  for (let bj = 0; bj < nb; bj++)
    for (let bi = 0; bi < nb; bi++) {
      const cx = ((bi + 0.5) * blk - cells / 2) * spacing, cz = ((bj + 0.5) * blk - cells / 2) * spacing
      const mid = Math.max(Math.abs(cx), Math.abs(cz)) < blk * spacing
      order.push([bi, bj, rows ? bj * nb + bi : mid ? -10 + Math.atan2(cz, cx) : Math.atan2(cz, cx)])
    }
  order.sort((a, b) => a[2] - b[2])
  const idx: number[] = [], blocks: RingBlock[] = []
  for (const [bi, bj] of order) {
    const start = idx.length
    for (let j = bj * blk; j < Math.min(cells, (bj + 1) * blk); j++)
      for (let i = bi * blk; i < Math.min(cells, (bi + 1) * blk); i++) {
        const cx = -half + (i + 0.5) * spacing
        const cz = -half + (j + 0.5) * spacing
        if (hole > 0 && Math.abs(cx) < hole && Math.abs(cz) < hole) continue
        const a = j * n + i
        idx.push(a, a + n, a + 1, a + 1, a + n, a + n + 1)
      }
    if (idx.length > start) blocks.push({ start, count: idx.length - start, x0: -half + bi * blk * spacing, z0: -half + bj * blk * spacing, x1: -half + Math.min(cells, (bi + 1) * blk) * spacing, z1: -half + Math.min(cells, (bj + 1) * blk) * spacing })
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
  g.userData.blocks = blocks
  return g
}
/** blockCull on (World.setRingCull: the same-page A/B). */
const RING_CULL = { on: true }
const _cullM = new THREE.Matrix4(), _cullF = new THREE.Frustum(), _cullB = new THREE.Box3()
/** A ring drawn only where a camera can see it: before each camera draws it, its blocks (ringGeometry) tested against
 *  that camera's view, tall boxes (the ground's height is the shader's: −6 to +16 km holds any of it), the runs of seen
 *  blocks drawn, at most 8 draws. (Each ring was drawn whole round the camera — every vertex running the height
 *  function three times — and on a weak GPU the half behind the camera cost as much as the half in view.) Per camera,
 *  so the map's, the photo finish's and the mirrors' views each get their own; `snap` is the ring's (its shader adds it). */
function blockCull(mesh: THREE.Mesh, snap: { value: THREE.Vector2 }): void {
  const geo = mesh.geometry, blocks = geo.userData.blocks as RingBlock[], SLOTS = 8
  if (!blocks || blocks.length < 2) return
  mesh.material = [mesh.material as THREE.Material]
  geo.clearGroups()
  for (let i = 0; i < SLOTS; i++) geo.addGroup(0, 0, 0)
  const slots = geo.groups, runs: number[] = []
  // (three's types call the draw's group a THREE.Group; it is the geometry's group.)
  mesh.onBeforeRender = (_r, _s, cam, _g, _m, group) => {
    if ((group as unknown) !== slots[0]) return
    if (!RING_CULL.on) { slots[0].start = 0; slots[0].count = geo.index!.count; for (let i = 1; i < SLOTS; i++) slots[i].count = -1; return }
    _cullM.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    _cullF.setFromProjectionMatrix(_cullM, THREE.WebGLCoordinateSystem, cam.reversedDepth)
    const sx = snap.value.x, sz = snap.value.y
    runs.length = 0
    for (const b of blocks) {
      _cullB.min.set(b.x0 + sx, -6000, b.z0 + sz)
      _cullB.max.set(b.x1 + sx, 16000, b.z1 + sz)
      if (!_cullF.intersectsBox(_cullB)) continue
      if (runs.length && runs[runs.length - 1] === b.start) runs[runs.length - 1] = b.start + b.count
      else runs.push(b.start, b.start + b.count)
    }
    // (More runs than draws: the two closest joined, the blocks between them drawn too.)
    while (runs.length > 2 * SLOTS) {
      let k = 1, gap = Infinity
      for (let i = 1; i < runs.length - 1; i += 2) if (runs[i + 1] - runs[i] < gap) { gap = runs[i + 1] - runs[i]; k = i }
      runs.splice(k, 2)
    }
    for (let i = 0; i < SLOTS; i++) {
      const s = slots[i]
      if (2 * i < runs.length) { s.start = runs[2 * i]; s.count = runs[2 * i + 1] - runs[2 * i] } else { s.start = 0; s.count = -1 }
    }
  }
}
/** The skirt round a ring's outer edge (ringGeometry's same spacing and cells): where the next, coarser ring stands
 *  lower than this one's edge — over mountains by hundreds of metres — the sky showed through a crack between them.
 *  Its top on the edge (aSkirt 1e-4), its foot dropped (aSkirt 1: uSkirt metres, as the ground there is steep), both
 *  ways round. A mesh of its own, drawn by the ground's material compiled with SKIRT — its height only, a flat colour:
 *  as part of the ring, its test in every vertex and pixel of the ground cost a weak GPU 8–15% of the frame. */
function skirtGeometry(spacing: number, cells: number): THREE.BufferGeometry {
  const n = cells + 1, half = (cells * spacing) / 2, edge: [number, number][] = []
  for (let i = 0; i < n; i++) edge.push([i, 0])
  for (let j = 1; j < n; j++) edge.push([n - 1, j])
  for (let i = n - 2; i >= 0; i--) edge.push([i, n - 1])
  for (let j = n - 2; j > 0; j--) edge.push([0, j])
  const m = edge.length, pos = new Float32Array(2 * m * 3), skirt = new Float32Array(2 * m), idx: number[] = []
  for (let k = 0; k < m; k++) {
    const x = -half + edge[k][0] * spacing, z = -half + edge[k][1] * spacing
    pos.set([x, 0, z], k * 3); skirt[k] = 1e-4
    pos.set([x, 0, z], (m + k) * 3); skirt[m + k] = 1
  }
  for (let k = 0; k < m; k++) {
    const a = k, b = (k + 1) % m, sa = m + k, sb = m + ((k + 1) % m)
    idx.push(a, b, sa, b, sb, sa, a, sa, b, b, sa, sb)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('aSkirt', new THREE.BufferAttribute(skirt, 1))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
  return g
}

export interface GroundUniforms {
  uCraft: { value: THREE.Vector3 }
  uShadow: { value: THREE.Vector2 }
  uShadowK: { value: number }
  uFwd: { value: THREE.Vector2 }
  uBoost: { value: number }
  /** The player's flame colour (its light behind the craft on the ground). */
  uEngCol: { value: THREE.Vector3 }
  uSpeed: { value: number }
  uTime: { value: number }
  tSand: { value: THREE.Texture | null }
  tClay: { value: THREE.Texture | null }
  tGravel: { value: THREE.Texture | null }
  uMeanSand: { value: THREE.Vector4 }
  uMeanClay: { value: THREE.Vector4 }
  uMeanGravel: { value: THREE.Vector4 }
  tTrack: { value: THREE.Texture | null }
  /** The lane field (Course.laneTexture): signed metres from the centreline, on uTrackBox's uv. */
  tLane: { value: THREE.Texture }
  uCloudOff: { value: THREE.Vector2 }
  uCloudShadow: { value: number }
  tNoise: { value: THREE.Texture }
  uAurT: { value: number }
  uTrackBox: { value: THREE.Vector4 }
  uTrackOn: { value: number }
  /** 1 the ground's full detail; 0.5 MEDIUM's, 0 LOW's (setGroundDetail): the fine layers a weak GPU paid for and its 0.75
   *  resolution cannot show — a uniform, so a tier change recompiles nothing. */
  uDetail: { value: number }
  uSkyBK: { value: number }
}

/** No lane field (before it is built, or a course without wear): 4 km from any line, so nothing draws from it. */
const LANE_NONE = (() => { const t = new THREE.DataTexture(new Float32Array([4000]), 1, 1, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t })()
/** The middle ring's centre. */
const RING2_C = { value: new THREE.Vector2() }
/** mode: 0 the ground; 1 a far ring — the gorge's land on it averaged to its scale (sampled sharp at its 400 m
 *  cells, the land's edges came out as staircases from the air). */
/** The planet view's province colour over its mean ground colour (src/space.ts LOOK): the provinces' tone on the ground. */
const PROV_TINT = (() => {
  const t = LOOK.g3.map((c, i) => Math.min(2.5, Math.max(0.3, c / Math.max(0.01, (LOOK.g1[i] + LOOK.g2[i]) / 2))))
  return `vec3(${t.map((x) => x.toFixed(3)).join(', ')})`
})()
/** YAKOU's streets (src/citylayout.ts's plan): wet asphalt carriageways with glowing lane dashes (a 400 m beat — at
 *  80 m they strobed at Mach 8), a double centre line, a light rail down each edge (blue / orange along the avenues
 *  that run with z, magenta / cyan across), zebra crossings into each junction, paved walks, and the blocks' own
 *  paving. The wet road's reflection is analytic (no second render, so a weak GPU pays nothing for it): the reflected
 *  ray is followed to the street wall beside it, and gets that wall's neon if it lands low enough on it, the sky's
 *  glow if it clears it. */
const CITY_GROUND = /* glsl */ `
uniform vec2 uCityVel;
// (uCraft, uFwd: the ground's own uniforms — the craft and its heading.)
uniform sampler2D tCityRefl;
uniform mat4 uCityReflM;
uniform float uCityReflOn;
// The city in the wet street (src/cityreflect.ts's mirror): smeared down the screen by the road's roughness, the sky's
// glow wherever no building is.
vec3 cityRefl(vec3 w, vec3 sky, float rough) {
  // (Without the mirror — LOW, MEDIUM — the sky's glow alone, dimmed: on a wet road at a glancing angle it was a flat
  //  glowing magenta plane.)
  if (uCityReflOn < 0.5) return sky * 0.35;
  vec4 p = uCityReflM * vec4(w, 1.0);
  vec2 uv = p.xy / p.w;
  vec4 acc = vec4(0.0);
  float ws = 0.0, lod = log2(1.0 + rough * 260.0);
  for (int i = -2; i <= 2; i++) {
    float o = float(i) * 0.35, wt = 1.0 - abs(o) * 0.6;
    acc += texture2D(tCityRefl, uv + vec2(0.0, o * rough), lod) * wt; ws += wt;
  }
  acc /= ws;
  return mix(sky, acc.rgb, clamp(acc.a, 0.0, 1.0));
}
float cAline(float d, float w) { float fw = max(fwidth(d), 1e-4); d = abs(d); return clamp((min(d + 0.5 * fw, w) - max(d - 0.5 * fw, -w)) / fw, 0.0, 1.0); }
// The road's own surface where it is near (the strongest cue to speed there is: at 4 m up its texture streams under
// you — a mirror of the far walls moved only as fast as they do, and Mach 0.9 read as 50 km/h): aggregate, sealed
// cracks, expansion joints at random spacing, lane paint (8 m dashes, 20 m apart; every 40 m across) and road studs.
// x the asphalt's brightness, y paint, z studs. (across, along): in the street's frame.
vec3 cityRoad(vec2 q, float across, float along) {
  float ag = 0.55 + 0.9 * fbmT(q * 0.9) * (0.6 + 0.8 * fbmT(q * 0.21 + 3.0));
  float crack = cAline(fbmT(q * 0.045 + 7.0) - 0.5, 0.012) * 0.6;
  float jc = floor(along / 46.0), jp = (jc + 0.15 + 0.7 * hash12(vec2(jc, 3.0))) * 46.0;
  float joint = cAline(along - jp, 0.35);
  float ln = mod(across + 20.0, 40.0) - 20.0;
  float paint = cAline(ln, 0.22) * step(fract(along / 20.0), 0.4) * step(6.0, abs(across));
  float stud = (1.0 - smoothstep(0.18, 0.4, length(vec2(ln, mod(along + 10.0, 20.0) - 10.0)))) * step(0.35, hash12(vec2(floor((across + 20.0) / 40.0), floor((along + 10.0) / 20.0))));
  return vec3(ag * (1.0 - crack) * (1.0 - joint * 0.6), paint, stud);
}
vec3 cityGround(vec3 w) {
  vec2 p = w.xz;
  float u = p.x - cityWarpX(p.y), v = p.y - cityWarpZ(p.x);
  float iu = floor(u / CITY_CELL + 0.5), iv = floor(v / CITY_CELL + 0.5);
  float du = u - iu * CITY_CELL, dv = v - iv * CITY_CELL;
  float hu = cityLineHalf(iu), hv = cityLineHalf(iv);
  // The districts here (downtown, old town, bay, rain quarter), blended at their borders.
  vec4 wD = cityDistricts(vec2(u, v) / CITY_CELL);
  // (The shrine hills: their own weight — and on them a street is a footpath 24 m wide, an avenue its torii tunnel's
  //  180 m: the woods everywhere else, up to the gates.)
  float wS = cityShrine, sK = smoothstep(0.35, 0.65, wS);
  hu = mix(hu, mod(iu, 4.0) < 0.5 ? 90.0 : 12.0, sK); hv = mix(hv, mod(iv, 4.0) < 0.5 ? 90.0 : 12.0, sK);
  float adu = abs(du), adv = abs(dv);
  bool onU = adu < hu, onV = adv < hv;
  vec3 V = normalize(cameraPosition - w);
  float dist = length(cameraPosition - w);
  float n3 = fbmT(p * 0.05);
  vec3 base = vec3(0.012, 0.012, 0.016) * (0.75 + 0.5 * n3);
  vec3 em = vec3(0.0);
  float wet = 0.0;
  vec3 refl = vec3(0.0);
  if (onU || onV) {
    // Puddles: patches where the road is a mirror; elsewhere it's wet and rough.
    float puddle = smoothstep(0.5, 0.64, fbmT(p * 0.004 + 3.1) * 0.65 + fbmT(p * 0.02) * 0.35);
    // The old town's road is wet stone; the bay's is black glass, a mirror; the rain quarter's is all puddle.
    wet = mix(0.4, 0.95, puddle) * (wD.x + wD.y * 0.8) + wD.z + wD.w * mix(0.8, 1.0, puddle);
    vec2 fl = vec2(p.x / 4.5, p.y / 4.5 + floor(p.x / 4.5) * 0.5);
    vec3 stone = vec3(0.03, 0.026, 0.022) * (0.75 + 0.5 * n3) * (0.75 + 0.25 * (1.0 - max(cAline(fract(fl.x) - 0.5, 0.02), cAline(fract(fl.y) - 0.5, 0.02))));
    base = base * (wD.x + wD.w) + stone * wD.y + vec3(0.002, 0.002, 0.006) * wD.z;
    vec3 laneC = vec3(0.35, 0.8, 1.0) * wD.x + vec3(0.2, 0.6, 1.0) * 0.4 * wD.z + vec3(0.1, 0.9, 0.8) * wD.w, centreC = vec3(1.0, 0.2, 0.7) * (1.0 - wD.y);
    // The bay: a cyan grid on the glass, a line of light down each carriageway's middle.
    // (Along the streets — their own coordinates — every 50 m: in world x/z it crossed the avenue at random angles.)
    float grid = max(cAline(mod(u + 12.5, 25.0) - 12.5, 0.4), cAline(mod(v + 12.5, 25.0) - 12.5, 0.4));
    em += vec3(0.1, 0.75, 1.0) * 1.6 * grid * wD.z * (1.0 - smoothstep(3000.0, 9000.0, dist));
    if (onU && !onV) {
      float lw = hu / 4.0;
      em += laneC * cAline(mod(du + lw * 0.5, lw) - lw * 0.5, 1.0) * step(fract(v / 400.0), 0.62) * step(lw * 0.5, adu);
      em += centreC * 0.35 * cAline(adu - 2.0, 0.35);
      em += ((du < 0.0 ? vec3(0.2, 0.32, 1.0) : vec3(1.0, 0.35, 0.08)) * wD.x + vec3(1.0, 0.45, 0.12) * 0.7 * wD.y + (du < 0.0 ? vec3(0.15, 0.85, 1.0) : vec3(1.0, 0.15, 0.75)) * wD.z + (du < 0.0 ? vec3(0.1, 0.9, 0.8) : vec3(1.0, 0.45, 0.1)) * wD.w) * 6.0 * cAline(adu - hu + 2.0, 1.6);
      em += vec3(0.25, 0.45, 1.0) * 2.2 * cAline(adu, 0.8) * wD.z;
      if (adv > hv && adv < hv + 22.5) em += vec3(0.6) * 0.14 * step(0.5, fract(du / 8.0));
      refl = cityRefl(w, skyColor(normalize(vec3(-V.x, abs(V.y), -V.z))), mix(0.03, 0.004, puddle));
    } else if (onV && !onU) {
      float lw = hv / 4.0;
      em += laneC * cAline(mod(dv + lw * 0.5, lw) - lw * 0.5, 1.0) * step(fract(u / 400.0), 0.62) * step(lw * 0.5, adv);
      em += centreC * 0.35 * cAline(adv - 2.0, 0.35);
      em += ((dv < 0.0 ? vec3(1.0, 0.15, 0.6) : vec3(0.15, 0.8, 1.0)) * (wD.x + wD.z) + vec3(1.0, 0.45, 0.12) * 0.7 * wD.y + (dv < 0.0 ? vec3(1.0, 0.3, 0.55) : vec3(0.1, 0.9, 0.8)) * wD.w) * 6.0 * cAline(adv - hv + 2.0, 1.6);
      em += vec3(0.25, 0.45, 1.0) * 2.2 * cAline(adv, 0.8) * wD.z;
      if (adu > hu && adu < hu + 22.5) em += vec3(0.6) * 0.14 * step(0.5, fract(dv / 8.0));
      refl = cityRefl(w, skyColor(normalize(vec3(-V.x, abs(V.y), -V.z))), mix(0.03, 0.004, puddle));
    } else {
      // The junction: open asphalt, the sky's glow in it.
      refl = cityRefl(w, skyColor(normalize(vec3(-V.x, abs(V.y), -V.z))), mix(0.03, 0.004, puddle));
    }
    // The shrine hills' paths: big dark flags, damp (the lanterns in them), no paint or rails. In a tunnel, pools of
    // light under the paper lanterns hung by both walls every fourth gate (60 m), a warm wash between; on a footpath,
    // under its stone lanterns either side (every 60 m).
    if (wS > 0.0) {
      bool aU = onU && mod(iu, 4.0) < 0.5, aV = onV && !onU && mod(iv, 4.0) < 0.5;
      float across2 = onU ? adu : adv, along2 = onU ? v : u;
      vec2 f2 = vec2(across2, along2) / vec2(7.5, 5.0);
      float joint = max(cAline(fract(f2.x) - 0.5, 0.02), cAline(fract(f2.y + floor(f2.x) * 0.5) - 0.5, 0.025));
      vec3 flags = vec3(0.02, 0.019, 0.018) * (0.75 + 0.35 * n3 + 0.2 * fbmT(p * 0.3)) * (1.0 - 0.45 * joint);
      base = mix(base, flags, wS);
      em *= 1.0 - wS;
      if (aU || aV) {
        float a2 = mod(along2 + 30.0, 60.0) - 30.0, c2 = across2 - 62.0;
        em += (vec3(1.0, 0.55, 0.22) * 0.16 * exp(-(c2 * c2 + a2 * a2) / 500.0) + vec3(1.0, 0.45, 0.18) * 0.012 * smoothstep(85.0, 40.0, across2)) * wS;
      } else {
        float a2 = mod(along2 + 30.0, 60.0) - 30.0, c2 = across2 - 18.0;
        em += vec3(1.0, 0.55, 0.22) * 0.1 * exp(-(c2 * c2 + a2 * a2) / 120.0) * wS;
      }
      wet = mix(wet, 0.45, wS);
    }
    // Near: the road itself, smeared along your velocity over a frame's shutter (as the eye sees it — no strobing: at
    // speed the dashes run together into lines and the aggregate into streaks), lit by your headlights.
    float nearK = (1.0 - smoothstep(250.0, 700.0, dist)) * (1.0 - wD.z) * (1.0 - wS);
    if (nearK > 0.0) {
      bool alongU = !(onV && !onU);
      float across = alongU ? du : dv, along = alongU ? v : u;
      float sp = length(uCityVel);
      vec2 sdir = sp > 1.0 ? uCityVel / sp : vec2(0.0, 1.0);
      float bl = min(sp * 0.016, 45.0);
      vec3 acc = vec3(0.0);
      // (LOW: one sample, its pattern's contrast eased with speed instead — five were a weak GPU's ground cost ×5.)
      #ifdef CITY_LOW
      // (Toward the road's own average at speed — a little paint, a little glow: 0.2 of paint turned the street flat light brown at
      //  race speed on LOW — the bug hunt, round 2.)
      acc = mix(cityRoad(p * 2.0, across * 2.0, along * 2.0), vec3(1.0, 0.03, 0.01), min(0.8, bl / 30.0));
      #else
      for (int k = 0; k < 5; k++) {
        vec2 off = sdir * bl * (float(k) * 0.25 - 0.5);
        // (In design metres — the road's paint and texture at the city's half scale.)
        acc += cityRoad((p + off) * 2.0, (across + (alongU ? off.x : off.y)) * 2.0, (along + (alongU ? off.y : off.x)) * 2.0);
      }
      acc *= 0.2;
      #endif
      // Headlights: a pool ahead of the craft, widening with distance; the hover glow under it; the city's own glow.
      vec2 rc = p - uCraft.xz;
      float fwdD = dot(rc, uFwd), latD = dot(rc, vec2(uFwd.y, -uFwd.x)), sw = 9.0 + 0.32 * max(fwdD, 0.0);
      float head = smoothstep(-6.0, 14.0, fwdD) * exp(-max(fwdD, 0.0) / 240.0) * exp(-latD * latD / (2.0 * sw * sw)) * smoothstep(60.0, 8.0, uCraft.y - w.y);
      vec3 light = vec3(0.07, 0.055, 0.08) + vec3(0.95, 0.97, 1.0) * head * 1.6;
      vec3 road = vec3(0.06, 0.058, 0.064) * acc.x * light + vec3(0.85) * acc.y * (light + 0.06) + vec3(1.0, 0.72, 0.3) * acc.z * 2.2;
      base = mix(base, road, nearK);
      // (Rougher where it's lit and near: the surface shows, the mirror less.)
      wet *= 1.0 - 0.45 * nearK * (1.0 - wD.w);
    }
  } else {
    // Walks and the blocks' paving: dark flags, a little wet (pale, they read as a daylit kerb — the art critic), the
    // shopfronts' light spilling onto them at the building line, in the district's colours.
    base = vec3(0.011, 0.01, 0.014) * (0.8 + 0.4 * n3);
    base *= 0.82 + 0.18 * (1.0 - max(cAline(fract(p.x / 6.0) - 0.5, 0.02), cAline(fract(p.y / 6.0) - 0.5, 0.02)));
    wet = 0.15;
    float dEdge = min(adu - hu, adv - hv);
    if (dEdge > 0.0 && dEdge < CITY_WALK + 30.0) {
      vec3 spill = mix(vec3(1.0, 0.55, 0.25), vec3(1.0, 0.25, 0.7) * wD.x + vec3(1.0, 0.4, 0.12) * wD.y + vec3(0.2, 0.8, 1.0) * wD.z + vec3(0.1, 0.9, 0.8) * wD.w, step(0.5, hash12(floor(p / 40.0))));
      em += spill * 0.5 * smoothstep(CITY_WALK - 10.0, CITY_WALK + 20.0, dEdge);
    }
    refl = cityRefl(w, skyColor(normalize(vec3(-V.x, abs(V.y), -V.z))), 0.04);
    // The shrine hills' woods from above: the canopy, crown on crown; the lanterns' light along the paths.
    if (wS > 0.0) {
      float cr = cityN(p / 38.0) * 0.6 + cityN(p / 13.0) * 0.4;
      base = mix(base, vec3(0.004, 0.011, 0.006) * (0.45 + 1.1 * cr), wS);
      em *= 1.0 - wS;
      wet *= 1.0 - wS;
    }
    // Plaza lamps: warm pools of light here and there.
    vec2 lc = floor(p / 80.0), lf = fract(p / 80.0) - 0.5;
    em += vec3(1.0, 0.6, 0.3) * 0.25 * step(0.7, hash12(lc)) * (1.0 - smoothstep(0.0, 0.25, length(lf))) * (1.0 - wS);
  }
  float fres = 0.04 + 0.96 * pow(1.0 - clamp(V.y, 0.0, 1.0), 5.0);
  // (Far off, the road's lines fade to nothing: thinner than a pixel they would shimmer.)
  vec3 col = base + vec3(0.35, 0.2, 0.4) * 0.02 + refl * fres * wet + em * (1.0 - smoothstep(9000.0, 20000.0, dist));
  // From high over it, the streets as their light (as the planet below draws them, src/space.ts): faded in from ~1 km
  // up, so the street itself is unchanged where you drive.
  float upK = smoothstep(800.0, 6000.0, cameraPosition.y);
  if (upK > 0.0) col = mix(col, cityAbove(p, max(2.0, dist * 0.0012)) * (1.0 - 0.85 * wS), upK * 0.85);
  // The craft's hover light on the road under it.
  vec2 dc = p - uCraft.xz;
  col += vec3(0.25, 0.8, 1.0) * 0.25 * exp(-dot(dc, dc) / 30.0) * smoothstep(40.0, 4.0, uCraft.y - w.y);
  return applyFog(col, w);
}
`

/** Every ground material YAKOU's street is drawn with. */
/** BLACK ICE (docs/BLACKICE.md): the lake's ice — the mirror, the bubbles frozen in it. (Its main block: the ground's
 *  fragment, `#ifdef BLACKI`.) */
/** FLASH FLOOD: the water's mirror (src/cityreflect.ts, the plane at the flood's level under the camera — main.ts): what stands
 *  over it — the forest walls, the gates' posts, the field — in it, shimmering with the ripples; where nothing is, the
 *  analytic sky and walls. (Its reflection a tint of a featureless grey: the flood read as a sand flat — the art critic,
 *  round 2.) Off (LOW, MEDIUM): the analytic one. */
const FLOOD_GROUND = /* glsl */ `
uniform sampler2D tCityRefl;
uniform mat4 uCityReflM;
uniform float uCityReflOn;
vec3 floodRefl(vec3 w, vec3 fallback, vec2 off) {
  if (uCityReflOn < 0.5) return fallback;
  vec4 q = uCityReflM * vec4(w, 1.0);
  vec4 m = texture2D(tCityRefl, q.xy / q.w + off, 1.0);
  return mix(fallback, m.rgb, clamp(m.a, 0.0, 1.0));
}
`
const BI_GROUND = /* glsl */ `
#ifndef BLACKI
// (In POLAR SHELF's open world the lake has no storm and no cracks (docs/FREE-PLACES.md): a steady glow in the ice for its
//  bubbles and old cracks — the polar aurora over it, stronger in the dark (at 0 the ice was a featureless dark plane).)
const vec4 uBiStorm = vec4(0.45, 0.0, 0.0, 0.0);
const vec3 uBiAur = vec3(0.012, 0.06, 0.035) * (1.0 - 0.7 * DAYK);
// (The ice sets the storm's corona share round its reflection; the polar aurora here has none: unused.)
float gCorK = 1.0;
#endif
uniform sampler2D tCityRefl;
uniform mat4 uCityReflM;
uniform float uCityReflOn;
uniform vec4 uBiCrack[8];
uniform vec4 uBiCrackB[8];
// The mirror (src/cityreflect.ts, about the ice's level; HIGH only): your craft, the rivals, the gates, the bergs, over
// the sky's own reflection.
vec3 biMirror(vec3 w, vec3 sky, float k) {
  if (uCityReflOn < 0.5) return sky;
  vec4 q = uCityReflM * vec4(w, 1.0);
  vec4 m = texture2D(tCityRefl, q.xy / q.w);
  // (Clamped: the craft's underside, its env map's pale lower hemisphere at 1.7 with clearcoat, was an HDR plate that
  //  showed even at the ~0.03 Fresnel under the craft — a flat tan trapezoid in every HIGH lake frame — round 2.)
  // (As light over the sky: what is opaque replaces it, what is additive — the gates' posts and banners, the flames, which
  //  leave alpha 0 — adds its light. Mixed by alpha alone they vanished from the ice: the art critic, round 4.)
  float a = clamp(m.a * k, 0.0, 1.0);
  return sky * (1.0 - a) + min(m.rgb, vec3(1.5)) * k;
}
// The bubbles frozen in it: columns of white discs — gas that rose as it froze — at four depths, seen through the
// surface along the view ray bent into the ice (slope: across per metre down), so each column stacks and the depths
// stream past at their own speeds; and a scatter of small single ones near the top. fp: metres a pixel.
float biBubbles(vec2 p, vec2 slope, float fp, int layers) {
  float b = 0.0;
  // (Small — 0.3–0.9 m across on 7 m cells: 16 m cells and 2 m discs read as green lily pads.)
  // (In fields and clear stretches, each a compact string 0.35–2 m deep: spread 0.9–10 m deep, the four depths stacked
  //  along the view into evenly spaced rings — road studs, coins: the art critic.)
  float cluster = smoothstep(0.45, 0.65, fbmT(p * 0.004 + 2.0));
  for (int i = 0; i < 4; i++) {
    if (i >= layers) break;
    float fi = float(i), dep = 0.35 + fi * 0.55;
    vec2 q = (p + slope * dep) / 7.0, c = floor(q), f = q - c;
    float on = step(hash12(c + 3.7), 0.75) * step(hash12(c + fi * 7.3 + 1.1), 0.85) * cluster;
    vec2 o = 0.25 + 0.5 * vec2(hash12(c + 9.1), hash12(c + 4.4)) + (vec2(hash12(c + fi * 3.1), hash12(c + fi * 5.7)) - 0.5) * 0.12;
    float r = 0.025 + 0.04 * hash12(c + fi * 13.0) * (1.0 - fi * 0.15), dd = length(f - o) / r;
    float aa = fp / (7.0 * r);
    float disc = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, dd);
    // (Milky in the middle, a bright rim.)
    float k = disc * (0.75 + 0.25 * smoothstep(0.5, 0.95, dd)) * on;
    // (Under a pixel: their share of it — not a speckle shimmering at speed.)
    b += mix(k, on * 3.14 * r * r * 0.6, smoothstep(0.3, 0.9, aa)) * exp(-dep * 0.06);
  }
  {
    vec2 q = (p + slope * 0.5) / 3.0, c = floor(q), f = q - c;
    float on = step(hash12(c + 21.7), 0.18);
    vec2 o = 0.3 + 0.4 * vec2(hash12(c + 2.9), hash12(c + 8.8));
    float r = 0.03 + 0.04 * hash12(c + 6.1), dd = length(f - o) / r, aa = fp / (3.0 * r);
    b += mix((1.0 - smoothstep(1.0 - aa, 1.0 + aa, dd)) * 0.8, 3.14 * r * r * 0.5, smoothstep(0.3, 0.9, aa)) * on;
  }
  return b;
}
`
const CITY_GROUND_MATS: THREE.ShaderMaterial[] = []
/** Every ground material (terrainMaterial): World.setFreeOff switches them together. */
const GROUND_MATS: THREE.ShaderMaterial[] = []

function terrainMaterial(shared: GroundUniforms, snap: { value: THREE.Vector2 }, drop: number, mode = 0, ultra = false, skirt = false, plain = false): THREE.ShaderMaterial {
  const defines: Record<string, number> = mode ? (ultra ? { LAND_MODE: mode, ULTRA: 1 } : { LAND_MODE: mode }) : {}
  if (skirt) defines.SKIRT = 1
  if (plain) defines.FARPLAIN = 1
  if (ANY_FREE) defines.FREE_OFF = 1
  const mat = new THREE.ShaderMaterial({
    defines,
    // (uSkirt: how far a skirt hangs — skirtGeometry. A ring's own: each spacing, its own gaps.)
    uniforms: { ...shared, ...MOUND_U, ...SHADOW_U, ...WORLD_FADE, ...SPACE_U, ...CRATER_U, ...(CITY ? { ...CITY_REFL_U, ...CITY_TINT_U, ...CITY_VEL_U } : {}), ...(BLACKI || FLOOD ? CITY_REFL_U : {}), uSnap: snap, uDrop: { value: drop }, uSkirt: { value: 0 }, tRock: TEX.tRock, tRockN: TEX.tRockN, uRockNOn: TEX.uRockNOn, tSandN: TEX.tSandN, uRing2C: RING2_C },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      uniform vec2 uSnap;
      uniform float uDrop;
      #ifdef SKIRT
      uniform float uSkirt;
      attribute float aSkirt;
      #endif
      #ifdef FARPLAIN
      varying vec3 vPlainC;
      #endif
      varying vec3 vW;
      varying vec3 vN;
      varying float vH;
      varying float vRiver;
      varying float vLakeD; // (VERDANT's lakes: how far under their water the land lies, m; −1000 off them)
      #if defined(SULPH) || defined(SU_FREE)
      varying float vSuD; // (SULPHUR SPRINGS: how deep its acid lake is here, m; ≤ 0 dry)
      #endif
      varying float vProv; // (the planet view's provinces, here on the ground)
      varying float vLand;
      #ifdef LAND2
      varying float vMtn;
      #endif
      #if defined(LAND_MODE) && LAND_MODE >= 3
      float gH(vec2 p) { return groundH(p); }
      #elif defined(ULTRA)
      // The farthest ring (60–150 km): the land at 960 m.
      float gH(vec2 p) { return groundH(p) - landH(p) + landHFF(p); }
      #elif defined(LAND_MODE)
      // The far rings: the gorge's land averaged to their own scale (see tLandF).
      float gH(vec2 p) { return groundH(p) - landH(p) + landHF(p); }
      #else
      float gH(vec2 p) { return groundH(p); }
      #endif
      void main() {
        #if defined(SULPH) || defined(SU_FREE)
        vSuD = -1000.0;
        #endif
        #if defined(LAND_MODE) && LAND_MODE >= 3
        {
          // A mesh of its own drawn as this ground (BLUE HOLLOW's glacier over its caves): its own heights
          // and normals, the ground's look.
          vec3 w = position;
          vN = normalize(normal);
          vH = w.y; vLand = 60.0; vRiver = 0.0; vLakeD = -1000.0; vProv = 0.0;
          #ifdef LAND2
          vMtn = 0.0;
          #endif
          #if LAND_MODE == 5
          // A crater's bowl (main.ts): the ground's own cover, its wear too, on the floor and the thrown-out rim —
          // the land's rock and scree only in the steep walls. (As land all over, the whole bowl read as a
          // brighter patch laid on the ground.)
          vLand = 60.0 * smoothstep(0.88, 0.68, vN.y);
          #endif
          float d = length(w.xz - cameraPosition.xz);
          w.y -= uWorldFade.z * d * d / ${(2 * PLANET_R).toFixed(1)};
          vW = w;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          return;
        }
        #endif
        vec2 xz = position.xz + uSnap;
        #ifdef FARPLAIN
        // The far plain (World.farPlain): flat, 20 m under the ground so every ring over it wins.
        {
          float dp = length(xz - cameraPosition.xz);
          vec3 wp = vec3(xz.x, -20.0, xz.y);
          wp.y -= uWorldFade.z * dp * dp / ${(2 * PLANET_R).toFixed(1)};
          vW = wp; vN = vec3(0.0, 1.0, 0.0); vH = 0.0; vRiver = 0.0; vLand = 60.0; vLakeD = -1000.0; vProv = 0.0;
          #ifdef LAND2
          vMtn = 0.0;
          #endif
          // (Its colour per vertex, not per pixel: flat, and the haze changes slowly across its 8 km cells — per pixel the
          //  fog and the sky's colour were a weak GPU's ~4% of a view across the plain.)
          #if defined(BIOME_ICE)
          vec3 pa = vec3(0.72, 0.77, 0.86);
          #elif defined(BIOME_LAVA)
          vec3 pa = vec3(0.09, 0.075, 0.07);
          #elif defined(BIOME_FOREST)
          vec3 pa = vec3(0.2, 0.22, 0.17);
          #elif defined(BIOME_CITY)
          vec3 pa = vec3(0.03, 0.02, 0.04);
          #else
          vec3 pa = vec3(0.5, 0.33, 0.2);
          #endif
          vPlainC = applyFog(pa * (SUN_COL * max(SUN_DIR.y, 0.0) * 0.8 + skyColor(vec3(0.0, 1.0, 0.0)) * 0.36), wp);
          gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
          return;
        }
        #endif
        #ifdef SKIRT
        // A skirt's vertex (skirtGeometry): its height and nothing else — no normal, no rivers; it's drawn flat.
        {
          float hs = gH(xz), ds = length(xz - cameraPosition.xz), dr = aSkirt * uSkirt;
          // (As deep as the ground here is steep: rings only part on slopes — on the flat a full-depth skirt was just
          //  more pixels, a weak GPU's 3% over a valley floor.)
          if (aSkirt > 0.5) {
            float sg = (abs(gH(xz + vec2(60.0, 0.0)) - gH(xz - vec2(60.0, 0.0))) + abs(gH(xz + vec2(0.0, 60.0)) - gH(xz - vec2(0.0, 60.0)))) / 120.0;
            dr *= clamp(sg * 1.5, 0.04, 1.0);
          }
          vec3 ws = vec3(xz.x, hs - uDrop * smoothstep(0.0, 400.0, ds) - dr, xz.y);
          ws.y -= uWorldFade.z * ds * ds / ${(2 * PLANET_R).toFixed(1)};
          vW = ws; vN = vec3(0.0, 1.0, 0.0); vH = hs; vRiver = 0.0; vLand = 60.0; vLakeD = -1000.0; vProv = 0.0;
          #ifdef LAND2
          vMtn = 0.0;
          #endif
          gl_Position = projectionMatrix * viewMatrix * vec4(ws, 1.0);
          return;
        }
        #endif
        #if defined(LAND_MODE) && LAND_MODE == 2
        // (Inside the land's tile the ground between its land too: discarded there, the gorge's floor seen from
        //  far off was a hole, and the world's distant mountains showed through it as floating shards.)
        vec2 lb = (xz - uLandBox.xy) / uLandBox.z;
        #ifdef ULTRA
        vLand = max(landHFF(xz), lb.x > 0.0 && lb.y > 0.0 && lb.x < uLandN.x - 1.0 && lb.y < uLandN.y - 1.0 && uLandBox.w > 0.5 ? 1.5 : 0.0);
        #else
        vLand = max(landHF(xz), lb.x > 0.0 && lb.y > 0.0 && lb.x < uLandN.x - 1.0 && lb.y < uLandN.y - 1.0 && uLandBox.w > 0.5 ? 1.5 : 0.0);
        #endif
        #elif defined(LAND_MODE)
        vLand = landHF(xz);
        #else
        vLand = landH(xz);
        #endif
        // How much of this is the free world's mountain (its look: granite, not the gorge's blue ice).
        #if defined(LAND2) && defined(ULTRA)
        vMtn = land2HFF(xz);
        #elif defined(LAND2) && defined(LAND_MODE)
        vMtn = land2HF(xz);
        #elif defined(LAND2)
        vMtn = land2H(xz);
        #endif
        float d = length(xz - cameraPosition.xz);
        float h = gH(xz);
        #if defined(SULPH) || defined(SU_FREE)
        vSuD = gSuDepth;
        #endif
        float lakeD = gLakeDepth; // (VERDANT's lakes: how far under their water the land lies here, before the normals' samples)
        // (Normals per vertex, not per pixel: three height samples per pixel, each looping the
        // mounds, were most of the frame on a laptop GPU.)
        float e = 3.0 + d * 0.004;
        #if defined(LAND2) && !defined(LAND_MODE) && !defined(ULTRA)
        // (On the mountain, over a whole cell of its grid: its cells are bilinear, and a slope taken over a few metres is
        //  one slope a cell — from the craft's height the snow showed every 120 m cell as a facet, a quilt. Over a cell
        //  it runs on smoothly, for the same two samples.)
        if (vMtn > 0.5) e = mix(e, max(e, 2.0 * land2Half(xz)), smoothstep(0.5, 30.0, vMtn));
        #endif
        #if defined(MOUNTAIN) && !defined(LAND_MODE)
        // (AVALANCHE's own page, the same: over a whole cell of its land's grid. Over 3 m every cell was one slope — the
        //  walls a quilt of stepped facets, "a fingerprint", both blind critics.)
        if (uLandBox.w > 0.5 && land1H(xz) > 0.5) e = max(e, uLandBox.z);
        #endif
        vN = normalize(vec3(h - gH(xz + vec2(e, 0.0)), e, h - gH(xz + vec2(0.0, e))));
        vH = h;
        // (Not up on the gorge's land: the world's rivers ran over its plateaus and down its cliffs.)
        // (Nor in its canyons and hollows: a river there was a pool of the world's water, or a spill of its lava,
        //  lying in a fold of the land. Off its land by 150 m or more, then.)
        vRiver = riverAt(xz);
        if (vRiver > 0.0) {
          // (Out to 450 m; on the ice out to 1.35 km: down a way in, the land near by is still its flat floor, and
          //  the polished ice river showed across it as a glowing seam. Not so far elsewhere: the lava and the
          //  rivers on the gorge's own floor are its own.)
          float lm = 0.0;
          for (int k = 1; k <= 3; k++) {
            #if defined(BIOME_ICE)
            float r = 150.0 * float(k * k);
            #else
            float r = 150.0 * float(k);
            #endif
            #if defined(LAND_MODE)
            lm = max(lm, max(max(landHF(xz + vec2(r, 0.0)), landHF(xz - vec2(r, 0.0))), max(landHF(xz + vec2(0.0, r)), landHF(xz - vec2(0.0, r)))));
            #else
            lm = max(lm, max(max(landH(xz + vec2(r, 0.0)), landH(xz - vec2(r, 0.0))), max(landH(xz + vec2(0.0, r)), landH(xz - vec2(0.0, r)))));
            #endif
          }
          vRiver *= (1.0 - smoothstep(1.0, 12.0, vLand)) * (1.0 - smoothstep(4.0, 30.0, lm));
        }
        // VERDANT's lakes: open water wherever the sunk land lies under their level (the rivers' water shading carries
        // it) — crisply at the waterline: a soft one left the shallows as green blots on the water.
        vRiver = max(vRiver, smoothstep(-0.15, 0.25, lakeD));
        vLakeD = lakeD;
        vProv = provAt(xz);
        vec3 w = vec3(xz.x, h - uDrop * smoothstep(0.0, 400.0, d), xz.y);
        // Climbing (src/space.ts): the ground bends away to the planet's curvature, so its edge meets
        // the planet drawn behind it. (Zero on the ground: nothing changes there.)
        w.y -= uWorldFade.z * d * d / ${(2 * PLANET_R).toFixed(1)};
        vW = w;
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      ${SHADOW_GLSL}
      uniform vec3 uCraft;
      uniform vec2 uShadow;
      uniform float uShadowK;
      uniform vec2 uFwd;
      uniform float uBoost;
      uniform vec3 uEngCol;
      uniform float uSpeed;
      uniform float uTime;
      uniform sampler2D tSand;
      uniform sampler2D tClay;
      uniform sampler2D tGravel;
      // Each texture's 1×1 mean, read back once from the same texture2D(t, vec2(0.5), 20.0) every pixel used to do
      // (World.applyTextures): ~7 ms of a LOW free-roam frame on a weak GPU, the same value.
      uniform vec4 uMeanSand, uMeanClay, uMeanGravel;
      uniform sampler2D tTrack;
      uniform sampler2D tLane;
      uniform vec2 uCloudOff;
      uniform float uCloudShadow;
      ${FBMT_GLSL}
      uniform vec4 uTrackBox;
      // Ruts along the line, in the lane field's across-track metres (tLane, Course.laneTexture): the wear map is 13–42 m a pixel
      // and its grooves can't draw ('a flat untextured plane under the craft', round 11). Each 2.6 m band its own groove —
      // placed, sized and darkened by a hash, a third of them none — with a lighter lip beside it, weaving slowly, broken
      // into lengths, gone by ~500 m and where a groove is under a pixel. Broad and soft: even grooves read as 'a ploughed
      // field', thin ones with crisp lips as 'pinstripes'. The albedo's multiplier; pack the worn line's weight.
      float laneRuts(vec2 p, vec2 tuv, float pack, float dist) {
        // (Interpolated here, in full float: the texture is read nearest at the four texel centres — the GPU's ~8-bit
        //  bilinear weights stepped it ~0.2 m a step, 'chunky staircase edges, like Lego'.)
        vec2 lts = vec2(textureSize(tLane, 0)), lst = tuv * lts - 0.5, li = floor(lst), lf = lst - li;
        float lane = mix(mix(texture2D(tLane, (li + 0.5) / lts).r, texture2D(tLane, (li + vec2(1.5, 0.5)) / lts).r, lf.x),
                         mix(texture2D(tLane, (li + vec2(0.5, 1.5)) / lts).r, texture2D(tLane, (li + 1.5) / lts).r, lf.x), lf.y);
        if (abs(lane) >= 3000.0) return 1.0;
        float q = lane + 6.0 * (fbmT(p * 0.0025 + 1.3) - 0.5), fwl = fwidth(lane);
        float cl = floor(q / 2.6), u = fract(q / 2.6);
        float h1 = fract(sin(cl * 12.9898) * 43758.5453), h2 = fract(sin(cl * 78.233 + 1.7) * 43758.5453);
        float gc = 0.3 + 0.4 * h1, gw = 0.06 + 0.1 * h2, on = step(0.3, h2);
        float g = (1.0 - smoothstep(gw * 0.3, gw, abs(u - gc))) * on;
        float lip = (1.0 - smoothstep(gw * 0.4, gw * 0.9, abs(u - gc - gw * 1.4))) * on;
        float fd = smoothstep(0.33, 0.6, fbmT(p * 0.03 + 2.7)) * (1.0 - smoothstep(0.3, 0.8, fwl)) * (1.0 - smoothstep(120.0, 500.0, dist)) * pack;
        return (1.0 - (0.22 + 0.14 * h1) * g * fd) * (1.0 + 0.16 * lip * fd);
      }
      uniform float uTrackOn;
      uniform float uDetail;
      uniform float uSkyBK;
      #if defined(LAND_MODE) && LAND_MODE >= 3 && LAND_MODE != 5
      #define uTrackOn 0.0
      #endif
      // The provinces' tone, relative to the ground's: the planet view's province colour over its mean ground colour.
      const vec3 PROV_TINT = ${PROV_TINT};
      varying vec3 vW;
      varying vec3 vN;
      varying float vH;
      varying float vRiver;
      varying float vLakeD; // (VERDANT's lakes: how far under their water the land lies, m; −1000 off them)
      #if defined(SULPH) || defined(SU_FREE)
      varying float vSuD; // (SULPHUR SPRINGS: how deep its acid lake is here, m; ≤ 0 dry)
      #endif
      varying float vProv; // (the planet view's provinces, here on the ground)
      varying float vLand;
      #ifdef LAND2
      varying float vMtn;
      #endif
      #ifdef FARPLAIN
      varying vec3 vPlainC;
      #endif
      uniform sampler2D tRock;
      uniform sampler2D tRockN;
      uniform sampler2D tSandN;
      uniform float uRockNOn;
      // The rock's normal map at uv (tools/make-normals.mjs), along the surface's world axes tu (u) and tv (v): n bent by
      // it. Its rows mirrored where the rock tiles mirrored (odd v): there the up-and-down slope turns over.
      vec3 rockNrm(vec2 uv, vec3 n, vec3 tu, vec3 tv) {
        vec3 t = texture2D(tRockN, uv).xyz * 2.0 - 1.0;
        t.y *= mod(floor(uv.y), 2.0) > 0.5 ? -1.0 : 1.0;
        vec3 U = tu - n * dot(n, tu), V = tv - n * dot(n, tv);
        float lu = length(U), lv = length(V);
        U = lu > 1e-3 ? U / lu : vec3(0.0); V = lv > 1e-3 ? V / lv : vec3(0.0);
        return normalize(U * t.x + V * t.y + n * t.z);
      }
      uniform vec2 uRing2C;
      uniform vec4 uCrater;
      ${SPACE_FN}
      ${CITY ? CITY_GROUND : ''}
      ${BLACKI || BI_FREE ? BI_GROUND : ''}
      ${FLOOD ? FLOOD_GROUND : ''}
      // The coordinate along an upright face (m), from four upright planes 45 degrees apart — the one the face
      // is most nearly in mostly, each pointed the same way along it. (From two planes, on a face turned half-way
      // between them their coordinates cancelled along it: its rock stretched into streaks.)
      /** fbmT across an upright face, its samples blended from the four planes (not their coordinates): alongFace blends
       *  coordinates — absolute, tens of km — and where the planes' weights shift on a curving wall it swung by kilometres,
       *  so a gentle curve drew dense wood-grain lines through the rock, AVALANCHE's "fingerprint" (both blind critics).
       *  One or two lookups in practice: the weights are sharp. */
      float faceFbm(vec2 p, vec3 gn, float sx, float y, vec2 off) {
        vec2 g = normalize(gn.xz + vec2(1e-5, 0.0)), tg = vec2(-g.y, g.x);
        float s = 0.0, w = 0.0;
        for (int i = 0; i < 4; i++) {
          float a = float(i) * 0.785398;
          vec2 nA = vec2(cos(a), sin(a)), pA = vec2(-nA.y, nA.x);
          float k = pow(abs(dot(g, nA)), 16.0);
          if (k < 0.004) continue;
          s += k * fbmT(vec2(sign(dot(pA, tg) + 1e-6) * dot(p, pA) * sx, y) + off); w += k;
        }
        return s / max(w, 1e-5);
      }
      float alongFace(vec2 p, vec3 gn) {
        vec2 g = normalize(gn.xz + vec2(1e-5, 0.0)), tg = vec2(-g.y, g.x);
        float s = 0.0, w = 0.0;
        for (int i = 0; i < 4; i++) {
          float a = float(i) * 0.785398;
          vec2 nA = vec2(cos(a), sin(a)), pA = vec2(-nA.y, nA.x);
          float k = pow(abs(dot(g, nA)), 16.0);
          s += k * sign(dot(pA, tg) + 1e-6) * dot(p, pA); w += k;
        }
        return s / max(w, 1e-6);
      }
      void main() {
        if (worldCutGround(vW, gl_FragCoord.xy)) discard;
        #if !defined(LAND_MODE) || LAND_MODE < 3
        // A crater (main.ts): the ground cut away under its rim, its bowl drawn there. (The shader already
        // discards, for the climb to space: no early depth test is lost by a second.)
        if (uCrater.w > 0.5) { vec2 cq = vW.xz - uCrater.xy; if (dot(cq, cq) < uCrater.z * uCrater.z) discard; }
        #endif
        vec2 p = vW.xz;
        vec3 n = normalize(vN);
        // (The surface's own normal, before any normal map bends n: the sky fill below reads the relief's tilt from it.)
        vec3 n0 = n;
        float h0 = vH;
        float river = vRiver;
        #ifdef FLOOD
        // (FLASH FLOOD: no MONSOON riverbed painted as water on the valley's floor — brown water that never dragged, read
        //  as the flood and hid the dry line. Its dip stays: the ground there is lower.)
        river *= 1.0 - (1.0 - smoothstep(600.0, 720.0, abs(p.x - floodValleyXG(p.y)))) * step(-1e8, floodLevelG(p.y));
        #endif
        #if defined(LAND_MODE) && LAND_MODE == 2
        // The far land ring (24–60 km out, only with the gorge's land): only the land's tile — past the last
        // ring the world draws no ground (the full ground over that much of the screen from high up cost a
        // tenth of the frame).
        if (vLand < 1.0) discard;
        #endif
        #ifdef FARPLAIN
        gl_FragColor = vec4(vPlainC, 1.0);
        return;
        #endif
        #ifdef SKIRT
        // A skirt (skirtGeometry): only ever seen through a crack between two rings — a flat cover in the ground's
        // colour, fogged, not its whole look.
        {
          #if defined(BIOME_ICE)
          vec3 sa = vec3(0.72, 0.77, 0.86);
          #elif defined(BIOME_LAVA)
          vec3 sa = vec3(0.09, 0.075, 0.07);
          #elif defined(BIOME_FOREST) || defined(BIOME_JUNGLE)
          vec3 sa = vec3(0.2, 0.22, 0.17);
          #elif defined(BIOME_CITY)
          vec3 sa = vec3(0.03, 0.02, 0.04);
          #else
          vec3 sa = vec3(0.5, 0.33, 0.2);
          #endif
          gl_FragColor = vec4(applyFog(sa * (SUN_COL * max(SUN_DIR.y, 0.0) * 0.8 + skyColor(vec3(0.0, 1.0, 0.0)) * 0.36), vW), 1.0);
          return;
        }
        #endif
        #ifdef ULTRA
        // The farthest land (60–150 km): its shape in the haze and little else — snow where it's gentle, rock where it's
        // steep (the mountain's own thresholds), lit as the ground is lit, fogged. (With the ground's whole look — its
        // textures, cast shadows and fine layers — drawing that ring cost a weak GPU 3–7% for what no one can see there.)
        {
          vec3 un = normalize(vN);
          float ust = smoothstep(0.85, 0.66, un.y);
          #if defined(BIOME_ICE) && defined(LAND2)
          vec3 ua = mix(mix(vec3(0.5, 0.64, 0.8), vec3(0.84, 0.89, 0.97), smoothstep(1.0, 25.0, vMtn)), vec3(0.24, 0.26, 0.31), ust);
          #elif defined(BIOME_ICE)
          vec3 ua = mix(vec3(0.5, 0.64, 0.8), vec3(0.24, 0.26, 0.31), ust);
          #elif defined(BIOME_LAVA)
          vec3 ua = mix(vec3(0.12, 0.1, 0.1), vec3(0.07, 0.06, 0.06), ust);
          #elif defined(BIOME_FOREST)
          vec3 ua = mix(vec3(0.2, 0.24, 0.15), vec3(0.4, 0.4, 0.38), ust);
          #elif defined(BIOME_CITY)
          vec3 ua = vec3(0.03, 0.02, 0.04);
          #else
          vec3 ua = mix(vec3(0.62, 0.38, 0.22), vec3(0.5, 0.27, 0.16), ust);
          #endif
          vec3 usky = skyColor(normalize(vec3(un.x, max(un.y, 0.05), un.z)));
          #ifdef BIOME_ICE
          // (The ground's own light on snow: the whole twilight sky and a cool ambient, not the low sun's warmth.)
          vec3 uc = ua * (SUN_COL * max(dot(un, SUN_DIR), 0.0) + usky * 0.86 + vec3(0.3, 0.36, 0.48) * mix(0.18, 1.0, DAYK));
          #else
          vec3 uc = ua * (SUN_COL * max(dot(un, SUN_DIR), 0.0) + usky * 0.36 + ${FILL_GROUND} * 0.2 * mix(0.2, 1.0, DAYK) + MOONFILL);
          #endif
          gl_FragColor = vec4(applyFog(uc, vW), 1.0);
          return;
        }
        #endif
        #ifdef BIOME_CITY
        // YAKOU: the streets (cityGround, below), not the desert's ground.
        gl_FragColor = vec4(cityGround(vW), 1.0);
        return;
        #endif

        // (At Mach speeds fine texture detail sweeps past faster than the frame rate and strobes —
        // the "flashing". The mip level is pushed up with speed: the ground blurs like the motion does.)
        float bias = uSpeed * 0.5;
        mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
        // (The floors' checkerboards — the tile hunt, 2026-12-12: the 26 m sand, the 9 m gravel, the 13 m clay and the 170 m
        //  far sand each repeated on a lattice you could count, ACF 0.5–0.7, 'at race speed, from the air, in the slow-mo'.)
        // Metres a pixel here: a tile under ~10 px on screen goes to its own mean colour (its blotches were the lattice).
        float mpp = max(length(dFdx(p)), length(dFdy(p)));
        // The near sand without its 26 m repeat: two offset reads of it, which one by a slow noise, blended where they
        // meet (Quilez's technique 3), the gradients shared so no mip seam marks the borders.
        vec2 sUv = p / 26.0, sDx = dFdx(sUv) * exp2(bias), sDy = dFdy(sUv) * exp2(bias);
        float sL = fbmT(sUv * 0.37) * 8.0, sF = fract(sL), sI = floor(sL);
        vec2 sOa = sin(vec2(3.0, 7.0) * sI), sOb = sin(vec2(3.0, 7.0) * (sI + 1.0));
        vec3 s1a = textureGrad(tSand, sUv + sOa, sDx, sDy).rgb, s1b = textureGrad(tSand, sUv + sOb, sDx, sDy).rgb;
        float sW = smoothstep(0.2, 0.8, sF - 0.1 * dot(s1a - s1b, vec3(1.0)));
        vec3 s1 = mix(s1a, s1b, sW);
        // Up close, bump the light from the sand texture itself (ripples and grains catch the sun).
        // (Out to ~420 m: the ripples from the sand's normal map, whose mips calm them with distance — the old bump, from raw
        //  finite differences of the colour, stopped at 260.)
        float nearB = 1.0 - smoothstep(80.0, 420.0, length(vW - cameraPosition));
        // (Gone on steep faces: mapped flat from above, the relief squeezed on a wall into fine stripes along the slope — the
        //  mountain's "fingerprint", both blind critics.)
        nearB *= smoothstep(0.6, 0.85, normalize(vN).y);
        #ifdef REENTRY
        // (Not on the runway: the sand's ripples showed through its asphalt.)
        nearB *= 1.0 - step(abs(p.x - reRunwayXG(p.y)), ${(RE.half + 1).toFixed(1)}) * step(-151.0, p.y - ${RE.z0.toFixed(1)}) * step(p.y, ${(RE.z1 + 1).toFixed(1)});
        #endif
        #ifdef CFOREST
        // (No sand ripples on the moor over the cloud — round 2.)
        nearB *= 1.0 - smoothstep(${(CF.ceil - 80).toFixed(1)}, ${(CF.ceil + 40).toFixed(1)}, vW.y);
        #endif
        // The ripples: the sand's normal map (tools/make-normals.mjs) at the same pair of reads as the colour (from the plain
        // tile it kept the 26 m repeat in the light) — two reads where the old finite differences took four, and on MEDIUM
        // too; its u along world x, v along world z.
        if (nearB > 0.0 && uDetail > 0.25) {
          vec3 sN = mix(textureGrad(tSandN, sUv + sOa, sDx, sDy).xyz, textureGrad(tSandN, sUv + sOb, sDx, sDy).xyz, sW) * 2.0 - 1.0;
          #ifdef BIOME_ICE
          float sK = 0.375;
          #else
          float sK = 1.0;
          #endif
          n = normalize(n + vec3(sN.x, 0.0, sN.y) / max(sN.z, 0.2) * sK * nearB * (1.0 - uSpeed * 0.7));
        }
        vec3 s2 = mix(texture2D(tSand, rot * p / 170.0 + 0.37, bias * 0.5).rgb, uMeanSand.rgb, smoothstep(170.0 / 40.0, 170.0 / 12.0, mpp));
        // (The fine tiling fades out with distance: from the air it made a moire grid.)
        // A third, much larger rotated scale mixed in by noise, and slow light/dark drifts: from the air
        // the 170 m tile still lined up into a diagonal grid to the horizon.
        // (LOW: the third scale, the gravel's own texture and the finest variation left out — on a weak GPU the
        //  ground's ~25 texture reads a pixel were a third of the frame; at LOW's resolution they don't show.)
        // (MEDIUM, uDetail 0.5: the gravel kept, the third scale, the finest variation, the near relief and the wind
        //  ridges left out.)
        vec3 sFar = s2;
        float gm;
        vec3 grav;
        if (uDetail > 0.75) {
          vec3 s3 = texture2D(tSand, vec2(p.y, -p.x) / 1130.0 + 0.71, bias * 0.3).rgb;
          // (Never under 35% of it: where the noise left the 170 m tile bare — half the land — it was a lattice from the air.)
          sFar = mix(s2, s3, max(0.35, smoothstep(0.32, 0.68, fbmT(p * 0.00045 + 1.7))));
          sFar *= 0.86 + 0.28 * fbmT(p * 0.00062 + 8.3);
        }
        if (uDetail > 0.25) {
          gm = smoothstep(0.58, 0.72, fbmT(p * 0.0045 + 11.0) * 0.75 + fbmT(p * 0.03) * 0.32);
          grav = mix(texture2D(tGravel, rot * p / 9.0, bias).rgb, uMeanGravel.rgb, smoothstep(9.0 / 40.0, 9.0 / 10.0, mpp));
        } else {
          gm = smoothstep(0.58, 0.72, fbmT(p * 0.0045 + 11.0) * 0.75 + 0.16);
          grav = s2 * vec3(0.62, 0.6, 0.58);
        }
        vec3 sandT = mix(s1, sFar, mix(0.4, 1.0, smoothstep(140.0, 800.0, length(vW - cameraPosition))));
        vec3 alb = mix(sandT, grav, gm * 0.85);
        #if !defined(BIOME_ICE) && !defined(BIOME_LAVA) && !defined(BIOME_FOREST) && !defined(BIOME_CITY)
        // Darker coarse patches and paler blown sand (~150 m), a finer mottle (~30 m): the floor was one flat orange
        // across 60% of every frame (the art critic).
        alb *= (0.84 + 0.32 * fbmT(p * 0.0065 + 2.9)) * (0.93 + 0.14 * fbmT(p * 0.033 + 6.1));
        #endif
        // (The clay only where a riverbed is: a texture read every pixel for the few that are.)
        if (river > 0.004) alb = mix(alb, mix(texture2D(tClay, p / 13.0, bias).rgb, uMeanClay.rgb, smoothstep(13.0 / 40.0, 13.0 / 10.0, mpp)) * vec3(1.0, 0.92, 0.85), river);
        #if !(defined(BIOME_FOREST) && !defined(BIOME_JUNGLE))
        // The planet view's darker provinces, here on the ground too (its tone, the ground's own texture kept): from
        // orbit a region read dark, and flying down into it the land was the same as anywhere. Hundreds of km across,
        // the nearest ~100 km from every course's start.
        alb *= mix(vec3(1.0), PROV_TINT, smoothstep(0.52, 0.7, vProv) * 0.85);
        #endif
        #if defined(BIOME_FOREST) && !defined(BIOME_JUNGLE)
        // A sand beach round VERDANT's lakes, up to ~4 m above their water.
        alb = mix(alb, vec3(0.62, 0.55, 0.4) * (0.85 + 0.3 * fbmT(p * 0.02)), smoothstep(-4.5, -1.0, vLakeD) * (1.0 - smoothstep(-0.15, 0.25, vLakeD)) * 0.85);
        #endif
        float big = fbmT(p * 0.0011 + 3.1) * 0.64 + fbmT(p * 0.004 + 5.7) * 0.42;
        alb *= mix(vec3(1.0), vec3(0.78, 0.55, 0.5), smoothstep(0.45, 0.75, big) * 0.7);
        alb *= mix(vec3(1.0), vec3(1.12, 1.1, 1.05), smoothstep(3.0, 12.0, h0) * 0.6);
        if (uDetail > 0.75) alb *= 0.9 + 0.21 * fbmT(p * 0.03 + 1.7);
        // Big slow patches (rotated, a much larger scale): no repeating pattern shows from the air.
        alb *= 0.84 + 0.32 * fbmT(mat2(0.8, 0.6, -0.6, 0.8) * p * 0.00025 + 13.0);
        #ifdef BIOME_ICE
        // Snow (the sand texture becomes its drift detail), dark rock where the gravel was, and the
        // dry riverbeds frozen: black-teal ice with white cracks.
        {
          float lumS = dot(sandT, vec3(0.333));
          // (Ripple contrast fades with distance: far sastrugi only made moire.)
          float rk = mix(0.15, 0.02, smoothstep(80.0, 700.0, length(vW - cameraPosition))) * (1.0 - min(0.8, uSpeed));
          // Sastrugi: long wind-carved ridges, all one way, sharp on the lee side.
          // (Only near, slow enough and not on LOW: they fade out by 900 m and at speed anyway — 7 reads a pixel.)
          float sas = 0.0;
          float sasK = (1.0 - smoothstep(150.0, 900.0, length(vW - cameraPosition))) * (1.0 - min(1.0, uSpeed * 0.9));
          if (sasK > 0.0 && uDetail > 0.75) {
            vec2 wd = vec2(0.8, 0.6);
            float along = dot(p, wd), across = dot(p, vec2(-wd.y, wd.x));
            float sg = fract(across / (7.0 + 5.0 * fbmT(p * 0.002)) + 0.4 * fbmT(vec2(along * 0.004, across * 0.01)));
            sas = smoothstep(0.0, 0.7, sg) * (1.0 - smoothstep(0.7, 0.78, sg)) * smoothstep(0.35, 0.7, fbmT(vec2(along * 0.0015, across * 0.004) + 7.0));
            // A second set crossing at an angle where the wind veered.
            vec2 wd2 = vec2(0.26, 0.97);
            float sg2 = fract(dot(p, vec2(-wd2.y, wd2.x)) / (9.0 + 6.0 * fbmT(p * 0.0017 + 3.0)) + 0.5 * fbmT(p * 0.003));
            float sas2 = smoothstep(0.0, 0.7, sg2) * (1.0 - smoothstep(0.7, 0.78, sg2)) * smoothstep(0.55, 0.8, fbmT(p * 0.0012 + 2.0));
            // (Fine ridges shimmer into stripes far off and at speed: they fade with both.)
            sas = max(sas, sas2) * sasK;
          }
          vec3 snow = vec3(0.84, 0.89, 0.97) * (1.0 - rk * 0.5 + rk * lumS) * (1.0 - 0.12 * sas) * (0.94 + 0.12 * fbmT(p * 0.0011 + 3.1));
          vec3 rockI = vec3(0.26, 0.29, 0.36) * (0.85 + 0.3 * dot(grav, vec3(0.333)));
          alb = mix(snow, rockI, gm * 0.5);
          // Wind-polished blue ice: bare patches out on the snowfield (they mirror the sky like the lakes).
          float pol = smoothstep(0.6, 0.66, fbmT(p * 0.0007 + 21.0)) * (1.0 - river);
          // (The cracks only where there is ice to crack: two reads every pixel for the few that are.)
          float cr = river + pol > 0.004 ? smoothstep(0.014, 0.0, abs(fbmT(p * 0.012) - 0.47)) + 0.6 * smoothstep(0.009, 0.0, abs(fbmT(p * 0.05 + 4.0) - 0.47)) : 0.0;
          vec3 ice = mix(vec3(0.05, 0.11, 0.16), vec3(0.72, 0.86, 0.95), min(1.0, cr));
          #ifdef MOUNTAIN
          // (Not on the massif — nor its frozen streams: up a mountain they read as blue blots and glassy lakes, and a
          //  lake reads as flat; on the map the strongest contrast there was, the gates' own colour.)
          float offM = 1.0 - smoothstep(1.0, 25.0, vLand);
          pol *= offM; river *= offM;
          #endif
          #ifdef LAND2
          { float offM2 = 1.0 - smoothstep(1.0, 25.0, vMtn); pol *= offM2; river *= offM2; }
          #endif
          alb = mix(alb, mix(vec3(0.16, 0.32, 0.48), vec3(0.6, 0.78, 0.92), min(1.0, cr * 0.7)), pol * 0.85);
          river = max(river, pol * 0.55);
          alb = mix(alb, ice, river);
        }
        #endif

        #ifdef BIOME_FOREST
        // VERDANT: meadow grass (the sand texture as its blades), drier and darker patches, rock where
        // the gravel was, wildflowers close in, wind rolling across it in bright waves; rivers below.
        {
          float lumS = dot(sandT, vec3(0.333));
          float dry = smoothstep(0.45, 0.75, fbmT(p * 0.0009 + 4.0));
          vec3 grass = mix(vec3(0.17, 0.3, 0.07), vec3(0.33, 0.36, 0.12), dry) * (0.75 + 0.5 * lumS) * (0.85 + 0.3 * fbmT(p * 0.004 + 9.0));
          vec3 rockG = vec3(0.42, 0.41, 0.38) * (0.8 + 0.4 * dot(grav, vec3(0.333)));
          alb = mix(grass, rockG, gm * 0.55);
          #ifdef BIOME_JUNGLE
          // MONSOON: the forest floor — dark wet leaf litter, moss, black mud; no meadow.
          {
            float moss = 0.75 - 0.6 * smoothstep(0.5, 0.75, fbmT(p * 0.0016 + 7.0));
            vec3 litter = mix(vec3(0.075, 0.058, 0.03), vec3(0.03, 0.07, 0.022), moss) * (0.7 + 0.6 * lumS) * (0.8 + 0.4 * fbmT(p * 0.006 + 2.0));
            alb = mix(litter, vec3(0.12, 0.13, 0.1) * (0.8 + 0.4 * dot(grav, vec3(0.333))), gm * 0.4);
          }
          // Past the drawn trees the ground reads as canopy from above: lumpy dark crowns, lit tops, the
          // rivers left open (it was a pale empty plain around one patch of forest).
          {
            float fdist = smoothstep(1400.0, 2600.0, length(vW - cameraPosition));
            if (fdist > 0.0) {
              float lump = fbmT(p * 0.012 + 3.3) * 0.6 + fbmT(p * 0.045 + 8.1) * 0.4;
              vec3 crown = mix(vec3(0.035, 0.075, 0.03), vec3(0.11, 0.19, 0.07), smoothstep(0.3, 0.75, lump));
              alb = mix(alb, crown, fdist * (1.0 - smoothstep(0.02, 0.2, river)));
            }
          }
          #endif
          // Wind waves over the grass: soft bright bands drifting across.
          float wv = sin(dot(p, vec2(0.012, 0.007)) - uTime * 1.4 + fbmT(p * 0.002) * 6.0);
          alb *= 1.0 + 0.1 * smoothstep(0.4, 1.0, wv) * (1.0 - gm);
          // Wildflowers, close in: sparse dots of white, yellow, violet.
          float fd = 1.0 - smoothstep(40.0, 220.0, length(vW - cameraPosition));
          fd = 0.0; // (the scatter's flower clumps replace these: flat discs read as litter)
          if (fd > 0.0) {
            vec2 fc = floor(p * 0.9);
            float fl = step(0.985, hash12(fc)) * (1.0 - smoothstep(0.2, 0.42, length(fract(p * 0.9) - 0.5))) * fd * (1.0 - gm);
            vec3 fcol = hash12(fc + 3.0) < 0.4 ? vec3(0.95, 0.92, 0.85) : hash12(fc + 3.0) < 0.75 ? vec3(0.95, 0.8, 0.2) : vec3(0.6, 0.4, 0.85);
            alb = mix(alb, fcol, fl);
          }
          // River beds: gravel banks under clear water (the water itself is lit below).
          #ifdef BIOME_JUNGLE
          alb = mix(alb, vec3(0.15, 0.11, 0.06), smoothstep(0.05, 0.3, river)); // mud banks
          #else
          alb = mix(alb, vec3(0.3, 0.32, 0.26), smoothstep(0.05, 0.3, river));
          #endif
        }
        #endif
        float lavaCrack = 0.0;
        #ifdef BIOME_LAVA
        // CINDER: black basalt sand, grey ash drifts where the gravel was, crusted banks to the lava.
        {
          float lumS = dot(sandT, vec3(0.333));
          vec3 basalt = vec3(0.16, 0.14, 0.14) * (0.7 + 0.6 * lumS) * (0.88 + 0.24 * fbmT(p * 0.0011 + 3.1));
          vec3 ashG = vec3(0.34, 0.31, 0.3) * (0.85 + 0.3 * dot(grav, vec3(0.333)));
          alb = mix(basalt, ashG, gm * 0.7);
          alb = mix(alb, vec3(0.04, 0.025, 0.02), smoothstep(0.1, 0.32, river));
          // (Never under ~1.5 px across, its glow scaled down by as much: a fixed width in the noise went sub-pixel a few
          //  hundred metres out and the plain's seams broke into 'red and yellow pixel confetti toward the horizon'.)
          float dC = fbmT(p * 0.006 + 2.0) - 0.5, wC = max(0.012, fwidth(dC) * 1.5);
          lavaCrack = smoothstep(wC, 0.0, abs(dC)) * (0.012 / wC) * (0.6 + 0.4 * fbmT(p * 0.03));
        }
        #endif
        #ifdef GIANTS
        // GIANTS (docs/GIANTS.md): under the grove, its floor — red-brown needle litter deep in drifts, ferns in sweeps,
        // sorrel green in the light; the meadow's grass outside it.
        {
          float inG = smoothstep(${(GI.span[0] - 1200).toFixed(1)}, ${GI.span[0].toFixed(1)}, p.y) * (1.0 - smoothstep(${GI.span[1].toFixed(1)}, ${(GI.span[1] + 1200).toFixed(1)}, p.y)) * (1.0 - smoothstep(2200.0, 3000.0, abs(p.x - giLineXG(p.y))));
          if (inG > 0.0) {
            float fa = fbmT(p * 0.006 + 2.0), fb = fbmT(p * 0.03 + 7.0), fc = fbmT(p * 0.11 + 1.0);
            vec3 needles = mix(vec3(0.32, 0.17, 0.09), vec3(0.22, 0.12, 0.07), fb) * (0.85 + 0.3 * fc);
            vec3 fern = mix(vec3(0.12, 0.22, 0.07), vec3(0.2, 0.32, 0.1), fc);
            // (A fern carpet over half the floor and more: at a fifth it read as a ploughed field.)
            vec3 floorC = mix(needles, fern, smoothstep(0.3, 0.48, fa) * 0.85);
            floorC = mix(floorC, vec3(0.3, 0.42, 0.14), smoothstep(0.62, 0.72, fb) * 0.4);
            alb = mix(alb, floorC, inG);
          }
        }
        #endif
        #if defined(SULPH) || defined(SU_FREE)
        // (In CINDER's open world, in its own frame — docs/FREE-PLACES.md; off it suP is far away and the basin's radius
        //  there huge, so all of this is off.)
        #ifdef SULPH
        vec2 suP = p;
        #else
        vec2 suP = suLocalG(p);
        #endif
        // SULPHUR SPRINGS (docs/SULPHUR.md): the basin in colour — the one colourful place in a black world. On the rim, the
        // ash streaked with yellow crust; down the near wall's stair, treads crusted sulphur yellow and salt white with
        // shallow green pools, risers of rust and orange with white salt dripping down them; on the floor, salt and
        // sulphur in patches, and round every lake rings by how far over its water the ground stands — a salt-white lip,
        // sulphur yellow, iron orange, rust; the far wall ochre and orange crust under ash.
        // (Its colour from the crest itself: from the flats over the rim the basin began where it could not be seen.)
        float suTp = suTG(suP), suIn = 1.0 - smoothstep(0.995, 1.012, suTp);
        float suPool = 0.0; // (the terraces' pools: water, lit as the lakes are below)
        if (suIn > 0.0) {
          lavaCrack *= 1.0 - suIn;
          float dzb = suP.y - ${SU.cz.toFixed(1)};
          float steep = 1.0 - smoothstep(0.88, 0.975, n.y);
          float nA = fbmT(suP * 0.0035 + 3.0), nB = fbmT(suP * 0.014 + 7.0), nC = fbmT(suP * 0.05 + 1.0);
          vec3 sul = vec3(0.93, 0.8, 0.18), salt = vec3(0.95, 0.94, 0.9), ochre = vec3(0.74, 0.43, 0.13), rust = vec3(0.4, 0.17, 0.08), algae = vec3(0.42, 0.6, 0.2);
          // The floor's crust: salt and sulphur in patches, iron stains, grain.
          vec3 flo = mix(salt, sul, smoothstep(0.42, 0.6, nA));
          flo = mix(flo, ochre, smoothstep(0.58, 0.72, nB) * 0.75);
          // (Kilometres of white salt flat between the yellow: one yellow wash from rim to rim read as a desert.)
          // (Its own fetches on the floor only: each zone pays for its own detail — 2 ms on HIGH paying for all.)
          if (suTp < 0.68) {
            float saltF = smoothstep(0.5, 0.62, fbmT(suP * 0.0009 + 11.0));
            flo = mix(flo, salt * vec3(1.04, 1.03, 1.0), saltF * 0.85);
            flo = mix(flo, rust * 1.2, smoothstep(0.64, 0.74, fbmT(suP * 0.0011 + 23.0)) * 0.7);
          }
          flo *= 0.88 + 0.24 * nC;
          // Hot springs on the dry floor: pools 30–90 m across in rings of colour — deep blue at the vent, turquoise,
          // green, sulphur yellow, orange, rust (one in a few 700 m cells).
          float spring = 0.0;
          vec3 springC = vec3(0.0);
          {
            vec2 cell = floor(suP / 700.0), fc = cell * 700.0;
            float hs = hash12(cell + 31.7);
            if (hs < 0.38 && suTp < 0.64) {
              vec2 cpos = fc + 120.0 + vec2(hash12(cell + 5.1), hash12(cell + 9.3)) * 460.0;
              float rad = 30.0 + 60.0 * hash12(cell + 2.9);
              float u = length(suP - cpos) / rad;
              if (u < 1.25) {
                vec3 c0 = vec3(0.06, 0.24, 0.5), c1 = vec3(0.16, 0.62, 0.72), c2 = vec3(0.42, 0.7, 0.3), c3 = sul, c4 = vec3(0.85, 0.42, 0.1), c5 = rust;
                springC = mix(c0, c1, smoothstep(0.15, 0.4, u));
                springC = mix(springC, c2, smoothstep(0.45, 0.6, u));
                springC = mix(springC, c3, smoothstep(0.6, 0.75, u));
                springC = mix(springC, c4, smoothstep(0.75, 0.92, u));
                springC = mix(springC, c5, smoothstep(0.92, 1.1, u));
                spring = 1.0 - smoothstep(1.05, 1.25, u);
              }
            }
          }
          // Round the lakes: rings by height over the water (vSuD < 0 dry).
          float hw = -vSuD;
          // (Back near the shore — white to 1.4 m, sulphur to 3.2, ochre to 5, rust to 6.5: out to 12 m, with the floor 0–22 m
          //  over the water, the rings painted ~70% of the line ochre and rust and hid the salt flats and the springs — the art
          //  critic, round 2.)
          vec3 ring = mix(vec3(0.97, 0.95, 0.86), sul, smoothstep(0.3, 1.4, hw));
          ring = mix(ring, ochre, smoothstep(3.2, 5.0, hw));
          ring = mix(ring, rust, smoothstep(5.0, 6.5, hw) * 0.6);
          vec3 floorC = mix(ring, flo, smoothstep(5.0, 7.5, hw + 2.0 * (nB - 0.5)));
          // The springs painted last: nothing over them (the rings replaced three of the eight).
          floorC = mix(floorC, springC, spring * (1.0 - smoothstep(-2.0, -0.5, vSuD)));
          // The big springs by the line (terrain.ts SU.springs): the same rings, 120–350 m across.
          if (suTp < 0.66) {
            float lxs = suLineXG(suP.y);
            ${SU.springs.map(([lat, z, r]) => `{ float u = length(suP - vec2(lxs + ${lat.toFixed(1)}, ${z.toFixed(1)})) / ${r.toFixed(1)}; if (u < 1.3) { vec3 sc = mix(vec3(0.05, 0.22, 0.5), vec3(0.16, 0.62, 0.74), smoothstep(0.12, 0.38, u)); sc = mix(sc, vec3(0.42, 0.72, 0.3), smoothstep(0.42, 0.58, u)); sc = mix(sc, sul, smoothstep(0.58, 0.72, u)); sc = mix(sc, vec3(0.88, 0.44, 0.1), smoothstep(0.72, 0.9, u)); sc = mix(sc, rust, smoothstep(0.9, 1.08, u)); floorC = mix(floorC, sc, 1.0 - smoothstep(1.05, 1.3, u)); } }`).join('\n            ')}
          }
          // The stair, as rimstone: each tread holds a shallow pool behind a lip of white salt at its edge, spilling
          // over the riser below — the risers cream and white, streaked rust and orange where it runs down them.
          float sd = ${SU.stair[0].toFixed(1)} - suTp * ${SU.rz.toFixed(1)}, sp = ${((SU.stair[0] - SU.stair[1] - SU.riser) / (SU.steps - 1)).toFixed(1)};
          float sk = sd / sp, sf = fract(sk), rf = ${(SU.riser / ((SU.stair[0] - SU.stair[1] - SU.riser) / (SU.steps - 1))).toFixed(3)};
          float onStair = step(0.0, sd) * step(sk, ${(SU.steps - 0.0).toFixed(1)});
          // (The lips scalloped, 70–90 m wide: thin and straight, from above they read as a running track.)
          float tu = clamp((sf - rf) / (1.0 - rf) + 0.05 * sin(suP.x * 0.011 + 3.0 * fbmT(suP * 0.002)), 0.0, 1.0);
          float drip = suTp > 0.56 && suTp < 1.03 ? smoothstep(0.5, 0.78, fbmT(vec2(suP.x * 0.03, suP.y * 0.003) + 5.0)) : 0.0;
          vec3 riser = mix(mix(salt, ochre * 1.1, drip * 0.7), rust, smoothstep(0.62, 0.8, nB) * 0.5);
          // (Azure, and in lobes across the line, not whole treads: pale mint, the lower frame swapped yellow ↔ mint six
          //  times in 3 s — the art critic, round 2.)
          vec3 pool = mix(vec3(0.18, 0.62, 0.78), vec3(0.08, 0.45, 0.72), smoothstep(0.55, 0.95, tu)) * (0.9 + 0.2 * nC);
          vec3 crustT = mix(sul, salt, smoothstep(0.45, 0.6, nB));
          float poolK = smoothstep(0.42, 0.5, tu) * (1.0 - smoothstep(0.885, 0.905, tu)) * smoothstep(0.35, 0.55, fbmT(suP * 0.003 + 9.0));
          vec3 tread = mix(crustT, pool, poolK);
          suPool = poolK * onStair * (1.0 - steep) * smoothstep(0.58, 0.66, suTp) * (1.0 - smoothstep(0.98, 1.02, suTp)) * (1.0 - smoothstep(-5000.0, 5000.0, dzb)) * suIn;
          tread = mix(tread, vec3(0.99, 0.97, 0.9), smoothstep(0.885, 0.905, tu));
          vec3 stair = mix(tread, riser, max(steep, 1.0 - smoothstep(rf * 0.8, rf, sf) * step(0.001, sf)) * onStair);
          stair = mix(mix(crustT, riser, steep), stair, onStair);
          // The far wall: ochre and orange crust, ash in patches.
          vec3 farW = mix(mix(ochre, sul, smoothstep(0.45, 0.65, nA)), vec3(0.3, 0.27, 0.25), smoothstep(0.55, 0.7, nB) * 0.6);
          // The rim: ash with yellow crust in streaks down its slopes.
          float streak = suTp > 0.96 ? smoothstep(0.5, 0.72, fbmT(vec2(atan(suP.y - ${SU.cz.toFixed(1)}, suP.x - suLineXG(suP.y)) * 40.0, suTp * 6.0) + 2.0)) : 0.0;
          vec3 rimC = mix(alb, sul * 0.8, streak * 0.75);
          float wall = smoothstep(0.58, 0.66, suTp) * (1.0 - smoothstep(0.98, 1.02, suTp));
          float far = smoothstep(-5000.0, 5000.0, dzb);
          vec3 basin = mix(floorC, mix(stair, farW, far), wall);
          basin = mix(basin, rimC, smoothstep(0.98, 1.04, suTp));
          // The crest: a band of white sinter ~150 m wide — a door into the colour as you top the rim.
          basin = mix(basin, vec3(0.95, 0.94, 0.88) * (0.9 + 0.1 * nC), (1.0 - smoothstep(0.0035, 0.0065, abs(suTp - 0.998))) * (0.8 + 0.2 * nB));
          alb = mix(alb, basin, suIn);
        }
        #endif
        #if defined(CFOREST) || (defined(CF_FREE) && !defined(FREE_OFF))
        // CLOUD FOREST: up in the cloud the litter gives way to moss; past the treeline (the cloud's top) the ridge is high
        // moor — tawny tussock, cushions of moss, grey rock where it is steep. (Jungle mud on a summit ridge over the
        // cloud sea read as a car park.) Before the racing line's wear, so the worn line runs over it (after it, the moss
        // and moor wiped the line out from the cloud to the finish — the code critic).
        {
          // (In MONSOON's open world, only in CLOUD FOREST's region, in its own frame.)
          #ifdef CF_FREE
          float cfW = cfRegW(vW); vec2 pl = cfLocalG(p);
          #else
          float cfW = 1.0; vec2 pl = p;
          #endif
          float mk = smoothstep(${(CF.base - 150).toFixed(1)}, ${(CF.base + 250).toFixed(1)}, vW.y) * cfW;
          float hk = smoothstep(${(CF.ceil - 80).toFixed(1)}, ${(CF.ceil + 140).toFixed(1)}, vW.y) * cfW;
          if (mk > 0.0) {
            // (The moss cushions soft and on the flats: hard-edged ~90 m blotches read as camouflage print from above — round 6.)
            float tu = fbmT(p * 0.045 + 3.0), cu = smoothstep(0.42, 0.82, fbmT(p * 0.011 + 9.0)) * smoothstep(0.96, 0.99, n.y);
            // (Lit cushions, brighter than round 1's: under the cloud's grey the moss read as asphalt — the art critic.)
            vec3 moss = mix(vec3(0.1, 0.17, 0.06), vec3(0.17, 0.26, 0.08), tu);
            // (Olive moor and tawny tussock in patches, lichen-grey tors breaking through: tan and sand-rippled, the ridge over the
            //  cloud read as a desert dune — round 2.)
            float pt = smoothstep(0.38, 0.62, fbmT(p * 0.0025 + 2.0));
            vec3 turf = mix(mix(vec3(0.45, 0.38, 0.18), vec3(0.3, 0.34, 0.16), pt), mix(vec3(0.34, 0.3, 0.14), vec3(0.22, 0.27, 0.12), pt), tu);
            turf = mix(turf, vec3(0.14, 0.22, 0.08), cu * 0.35);
            // Tussock gold on the slopes facing the sun: tone that follows the land's form.
            turf = mix(turf, vec3(0.50, 0.42, 0.20), 0.35 * smoothstep(0.0, 0.25, dot(n, SUN_DIR)));
            float tor = smoothstep(0.66, 0.74, fbmT(p * 0.006 + 11.0)) * smoothstep(0.995, 0.93, n.y);
            turf = mix(turf, vec3(0.5, 0.52, 0.5) * (0.8 + 0.3 * tu), max(smoothstep(0.78, 0.6, n.y), tor));
            alb = mix(alb, moss, mk * (1.0 - hk) * 0.75);
            alb = mix(alb, turf, hk);
            // The island peaks (kilometres off the line): grey-green rock in strata, a dark forest skirt where they meet the
            //  sea — not smooth tan pyramids.
            float pkK = smoothstep(2500.0, 4500.0, abs(pl.x - cfLineXG(pl.y))) * smoothstep(${(CF.ceil - 300).toFixed(1)}, ${(CF.ceil - 100).toFixed(1)}, vW.y) * cfW;
            if (pkK > 0.0) {
              float st = fract(vW.y / 85.0 + 0.3 * fbmT(p * 0.0008));
              vec3 rk = vec3(0.38, 0.4, 0.42) * (0.82 + 0.3 * fbmT(p * 0.01 + 6.0)) * (1.0 - 0.18 * smoothstep(0.55, 0.7, st) * (1.0 - smoothstep(0.8, 0.95, st)));
              rk = mix(rk, vec3(0.26, 0.31, 0.22), smoothstep(0.85, 0.97, n.y) * 0.6);
              vec3 skirt = mix(vec3(0.06, 0.12, 0.05), vec3(0.1, 0.17, 0.07), tu);
              alb = mix(alb, mix(skirt, rk, smoothstep(${(CF.ceil + 60).toFixed(1)}, ${(CF.ceil + 260).toFixed(1)}, vW.y)), pkK);
            }
          }
        }
        #endif
        // The racing line, worn: packed and darker, the ripples gone, scorched lanes down it.
        vec2 tuv = (p - uTrackBox.xy) / uTrackBox.zw;
        if (uTrackOn > 0.01 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) {
          vec2 wr = texture2D(tTrack, tuv).rg;
          float pack = smoothstep(0.05, 0.8, wr.r) * uTrackOn;
          #if defined(BIOME_ICE)
          // (Half as dark: at 0.8 the corridor — what fills every frame — read as open sea (the art critic); the
          //  grooves below keep the blue.)
          alb = mix(alb, alb * vec3(0.8, 0.86, 0.97), pack * 0.4);
          #elif defined(BIOME_LAVA)
          // (Dark crust: a grey "packed ash" road made CINDER's lower
          //  frame murky — the world critic.)
          #ifdef SULPH
          // (SULPHUR SPRINGS: in its basin the trodden crust is pale — the black road ran through all its colour.)
          // (A pale packed crust, and lighter: the trodden crust at 75% was a brown road 200 m wide down the basin — the art critic.)
          float suB = 1.0 - smoothstep(1.0, 1.12, suTp);
          alb = mix(alb, mix(vec3(0.09, 0.075, 0.07), vec3(0.86, 0.82, 0.7) * (0.9 + 0.2 * fbmT(p * 0.1 + 5.0)), suB), pack * mix(0.75, 0.35, suB));
          #else
          alb = mix(alb, vec3(0.09, 0.075, 0.07), pack * 0.75);
          #endif
          #elif defined(BIOME_JUNGLE)
          #ifdef CFOREST
          // (CLOUD FOREST: over the treeline a trodden path through the tussock, pale — the mud track ran the moor black.)
          // (Under the cloud a wet clay, not black mud — round 2.)
          alb = mix(alb, mix(vec3(0.22, 0.17, 0.11), vec3(0.36, 0.31, 0.19), smoothstep(${(CF.ceil - 80).toFixed(1)}, ${(CF.ceil + 140).toFixed(1)}, vW.y)), pack * 0.4);
          #else
          alb = mix(alb, vec3(0.13, 0.1, 0.06), pack * 0.4); // a mud track through the moss (thin: the green shows)
          #endif
          #elif defined(BALLOONS)
          // (DAWN BALLOONS: the meadow flattened pale by the field, not a dirt road — the lower half of every frame was
          //  asphalt, the art critic.)
          alb = mix(alb, vec3(0.36, 0.45, 0.22), pack * 0.5);
          #elif defined(BIOME_FOREST)
          // (Warm earth, less of the meadow under it: at 0.28/0.24/0.17 over 40% of the grass the corridor read 'green-black
          //  sludge, an olive cast' — a blind critic, who kept its darkness over a lighter road 3-0.)
          alb = mix(alb, vec3(0.3, 0.2, 0.12), pack * 0.75); // a dirt road through the grass
          #else
          alb = mix(alb, mix(s2, vec3(dot(s2, vec3(0.33))), 0.25) * vec3(0.86, 0.74, 0.68), pack * 0.7);
          #endif
          float streak = wr.g * (0.75 + 0.25 * vnoise(p * 0.05)) * uTrackOn;
          #ifdef CFOREST
          alb *= 1.0 - 0.55 * smoothstep(0.05, 0.6, streak) * (1.0 - 0.55 * smoothstep(${(CF.ceil - 80).toFixed(1)}, ${(CF.ceil + 140).toFixed(1)}, vW.y));
          #elif defined(SULPH)
          alb *= 1.0 - 0.55 * smoothstep(0.05, 0.6, streak) * mix(1.0, 0.1, 1.0 - smoothstep(1.0, 1.12, suTp));
          #elif defined(BALLOONS)
          alb *= 1.0 - 0.3 * smoothstep(0.05, 0.6, streak);
          #else
          alb *= 1.0 - 0.55 * smoothstep(0.05, 0.6, streak);
          #endif
          #if defined(BIOME_ICE)
          alb = mix(alb, vec3(0.45, 0.55, 0.7), smoothstep(0.45, 0.9, streak) * 0.35);
          #elif defined(BIOME_LAVA)
          #ifdef SULPH
          alb = mix(alb, vec3(0.03, 0.02, 0.02), smoothstep(0.45, 0.9, streak) * 0.35 * smoothstep(1.0, 1.12, suTp));
          #else
          alb = mix(alb, vec3(0.03, 0.02, 0.02), smoothstep(0.45, 0.9, streak) * 0.35);
          #endif
          #elif defined(BIOME_FOREST)
          alb = mix(alb, vec3(0.2, 0.11, 0.05), smoothstep(0.45, 0.9, streak) * 0.35);
          // (Not MONSOON's mud — BIOME_FOREST includes the jungle, and there they lost blind 1-2: 'sundial spokes drawn on the
          //  ground' across MISTRIVER's open mud.)
          #if !defined(BALLOONS) && !defined(BIOME_JUNGLE)
          // (Ruts: laneRuts. Not on LOW — uDetail 0: a weak GPU at 0.75 resolution can't show them, and pays nothing.)
          if (uDetail > 0.25) alb *= laneRuts(p, tuv, pack, length(vW - cameraPosition));
          #endif
          #else
          alb = mix(alb, vec3(0.16, 0.08, 0.05), smoothstep(0.45, 0.9, streak) * 0.35);
          // (No ruts on RED MESA's road: on the lighter, rippled sand they lost blind 0-4 — 'a comb pressed into the sand',
          //  'drawn with a ruler'. On VERDANT's smooth dark earth they read as wear.)
          #endif
        }
        #ifdef REENTRY
        // RE-ENTRY (docs/REENTRY.md): the runway — asphalt rubbered where the wheels come down, its markings as an airfield's
        // (the threshold's piano keys, its number, the aiming point, the touchdown zone's bars, the centreline dashed, the
        // edges), a blast pad of yellow chevrons before it. (A dark strip with a dashed line read as a desert highway — the
        // art critic.) Markings sized for Mach 8: read from ~3 km.
        float reRun = 0.0, reLights = 0.0;
        {
          float ru = p.x - reRunwayXG(p.y), rv = p.y - ${RE.z0.toFixed(1)}, aru = abs(ru);
          // (Its shoulders pale and graded, ±40 m: they hold contrast at a grazing glance, where the asphalt is lost.)
          if (aru > ${RE.half.toFixed(1)} && aru < ${(RE.half + 40).toFixed(1)} && rv > -150.0 && rv < ${(RE.z1 - RE.z0 + 40).toFixed(1)})
            alb = mix(vec3(0.66, 0.55, 0.41) * (0.9 + 0.2 * fbmT(p * 0.03)), alb, smoothstep(${(RE.half + 22).toFixed(1)}, ${(RE.half + 40).toFixed(1)}, aru));
          reRun = step(aru, ${RE.half.toFixed(1)}) * step(-150.0, rv) * step(rv, ${(RE.z1 - RE.z0).toFixed(1)});
          if (reRun > 0.0) {
            float fw = max(fwidth(ru), 0.01), fv = max(fwidth(rv), 0.01), w = max(fw, fv);
            #define RB(V, LO, HI, E) (smoothstep((LO) - (E), (LO) + (E), V) * (1.0 - smoothstep((HI) - (E), (HI) + (E), V)))
            // (Weathered grey, not black: at 0.09 it read as a black void in the dawn light.)
            vec3 asph = vec3(0.17, 0.165, 0.158) * (0.85 + 0.3 * fbmT(p * 0.05));
            // (Paler with distance — concrete in the haze — so the strip separates from the red dirt beyond ~2 km: at a 1–2°
            //  glance the dark asphalt was lost until ~0.6 km out — the art critic, round 3b.)
            asph = mix(asph, vec3(0.36, 0.35, 0.33), smoothstep(1500.0, 5000.0, length(p - cameraPosition.xz)));
            // The rubber: the wheels' tracks through the touchdown zone, dark and streaked along.
            float rub = RB(rv, 150.0, 1900.0, 80.0) * (RB(aru, 4.0, 15.0, 3.0) + 0.6 * RB(aru, 19.0, 31.0, 3.0));
            asph *= 1.0 - 0.6 * rub * smoothstep(0.3, 0.75, fbmT(vec2(ru * 0.09, rv * 0.0025)));
            float paint = 0.0, yel = 0.0;
            if (rv < 0.0) {
              // The blast pad: pale concrete, chevrons pointing to the threshold.
              asph = vec3(0.36, 0.35, 0.33) * (0.9 + 0.2 * fbmT(p * 0.05));
              yel = step(aru, ${(RE.half - 8).toFixed(1)}) * RB(fract((rv + aru * 0.8) / 45.0), 0.0, 0.35, max(w / 45.0, 0.01));
            } else {
              // The edges and the centreline's dashes.
              paint += RB(aru, ${(RE.half - 8).toFixed(1)}, ${(RE.half - 5).toFixed(1)}, fw);
              paint += RB(aru, -2.0, 2.0, fw) * RB(mod(rv, 100.0), 0.0, 60.0, fv) * step(620.0, rv) * step(rv, ${(RE.z1 - RE.z0 - 330).toFixed(1)});
              // The piano keys: eight a side.
              float kc = clamp(floor((aru - 14.0) / 9.0 + 0.5), 0.0, 7.0);
              paint += RB(aru - (14.0 + 9.0 * kc), -2.75, 2.75, fw) * RB(rv, 15.0, 105.0, fv);
              // The number, 36, upright to the approach: "3" on the pilot's left, "6" on the right (x is the pilot's left).
              vec2 q3 = vec2(-ru + 28.0, rv - 150.0), q6 = vec2(-ru - 28.0, rv - 150.0);
              #define SH(Q, Y0) (RB(Q.x, -20.0, 20.0, w) * RB(Q.y, Y0, (Y0) + 9.0, w))
              #define SV(Q, X0, Y0) (RB(Q.x, X0, (X0) + 9.0, w) * RB(Q.y, Y0, (Y0) + 60.0, w))
              paint += max(max(max(SH(q3, 111.0), SV(q3, 11.0, 60.0)), max(SV(q3, 11.0, 0.0), SH(q3, 0.0))), SH(q3, 55.5));
              paint += max(max(max(SH(q6, 111.0), SV(q6, 11.0, 0.0)), max(SH(q6, 0.0), SV(q6, -20.0, 0.0))), max(SV(q6, -20.0, 60.0), SH(q6, 55.5)));
              #undef SH
              #undef SV
              // The aiming point, and the touchdown zone's bars: two a side every 150 m.
              paint += RB(aru, 38.0, 54.0, fw) * RB(rv, 400.0, 550.0, fv);
              paint += RB(rv, 650.0, 1310.0, fv) * RB(mod(rv - 650.0, 150.0), 0.0, 60.0, fv) * (RB(aru, 22.0, 28.0, fw) + RB(aru, 32.0, 38.0, fw));
            }
            #undef RB
            alb = mix(mix(asph, vec3(0.85, 0.84, 0.8), clamp(paint, 0.0, 1.0)), vec3(0.85, 0.62, 0.12), clamp(yel, 0.0, 1.0));
          }
          // The edge lights every 60 m, and the approach's strobes on the centreline for 900 m before it.
          float el = step(abs(abs(ru) - ${(RE.half + 2).toFixed(1)}), 1.6) * (1.0 - smoothstep(0.0, 1.6, abs(mod(rv, 60.0) - 30.0))) * step(0.0, rv) * step(rv, ${(RE.z1 - RE.z0).toFixed(1)});
          float al = step(abs(ru), 3.0) * (1.0 - smoothstep(0.0, 1.8, abs(mod(rv, 30.0) - 15.0))) * step(-900.0, rv) * step(rv, 0.0);
          reLights = max(el, al);
        }
        #endif
        #if defined(CROSS) || defined(CR_FREE)
        // (In RED MESA's open world, in its own frame — docs/FREE-PLACES.md; off it crP is far away and nothing of the
        //  routes is there.)
        #ifdef CROSS
        vec2 crP = p;
        #else
        vec2 crP = crLocalG(p);
        #endif
        float crPan = 0.0;
        // THE CROSSING (docs/CROSSING.md): the routes' own ground — RED MESA's sandstone on every wall and fin (CANYON RUN's
        // and the mesas' own: banded flat colour read as ruled lines and aliased on LOW), the canyon's floor a dry wash in the
        // shade of its sun-side wall, buff slickrock on the mesa's top jointed and pale at its lip, the pan white salt in
        // polygons with a mirage over its far end.
        {
          float crD, crW; vec4 crL;
          crAddG(crP, crD, crL, crW);
          vec3 gn = normalize(vN);
          float zone = smoothstep(${(CR.sectors[0][0] - 600).toFixed(1)}, ${CR.sectors[0][0].toFixed(1)}, crP.y) * (1.0 - smoothstep(${(CR.sectors[CR.sectors.length - 1][0] + CR.len).toFixed(1)}, ${(CR.sectors[CR.sectors.length - 1][0] + CR.len + 600).toFixed(1)}, crP.y));
          float steep = max(max(smoothstep(0.9, 0.7, gn.y), smoothstep(0.2, 0.6, crW) * smoothstep(0.97, 0.85, gn.y)), smoothstep(0.3, 0.6, crL.w)) * zone;
          if (steep > 0.01) {
            float wyb = vH + 9.0 * fbmT(crP * 0.0025) + 30.0 * faceFbm(crP, gn, 0.0008, 1.0, vec2(0.0));
            // (Samples blended per plane — two upright, one from above for the gentle banks — not one sample at a
            //  coordinate blended between face directions: where a fin turned, alongFace's mixed coordinate smeared the
            //  rock into swirls, and on the banks its rows ran out sideways — 'stretched and smeared down the faces, like
            //  melting wax', the art critic, rounds 13 and 14.)
            // (Switched, not weighted by the normal's own components: the land's noisy normals turned the cross plane on in
            //  patches, its coordinate standing still along the fin — streaks down every bank. The fins run along the line;
            //  only a face clearly turned across takes the other plane.)
            float wzR = smoothstep(0.62, 0.82, abs(gn.z) / (abs(gn.x) + abs(gn.z) + 1e-4)), wyT = smoothstep(0.8, 0.95, gn.y);
            vec3 rk = mix(texture2D(tRock, vec2(crP.y / 140.0, wyb / 220.0)).rgb, texture2D(tRock, vec2(crP.x / 140.0, wyb / 220.0)).rgb, wzR);
            if (wyT > 0.0) rk = mix(rk, texture2D(tRock, mat2(0.8, -0.6, 0.6, 0.8) * crP / 90.0).rgb, wyT);
            // Its relief: the same three planes' normal map (the strata's ledges lit, their undercuts shaded).
            if (uRockNOn > 0.5 && uDetail > 0.25) {
              vec3 nR = normalize(mix(rockNrm(vec2(crP.y / 140.0, wyb / 220.0), n, vec3(0.0, 0.0, 1.0), vec3(0.0, 1.0, 0.0)), rockNrm(vec2(crP.x / 140.0, wyb / 220.0), n, vec3(1.0, 0.0, 0.0), vec3(0.0, 1.0, 0.0)), wzR));
              if (wyT > 0.0) nR = normalize(mix(nR, rockNrm(mat2(0.8, -0.6, 0.6, 0.8) * crP / 90.0, n, vec3(0.8, 0.0, 0.6), vec3(-0.6, 0.0, 0.8)), wyT));
              n = normalize(mix(n, nR, steep));
            }
            float band = fract(wyb / (70.0 + 40.0 * fbmT(crP * 0.0004)));
            rk *= 1.0 - 0.3 * smoothstep(0.55, 0.7, band) * (1.0 - smoothstep(0.85, 0.95, band));
            rk = mix(vec3(dot(rk, vec3(0.333))), rk, 0.6) * vec3(1.05, 0.86, 0.72) * mix(vec3(1.0), vec3(1.05, 0.92, 0.85), smoothstep(0.3, 0.7, fbmT(crP * 0.0006 + 4.0))) * 0.9;
            alb = mix(alb, rk, steep);
          }
          float flatK = 1.0 - steep;
          float lineD = crP.x - crLineXG(crP.y);
          if (crL.x > 0.01) {
            // The canyon's floor: darker red sand toward the walls, a pale dry wash meandering down its middle, and the
            // shade of its sun-side wall (the profile is known: a floor point is shaded where the wall's top hides the sun).
            float wash = 1.0 - smoothstep(22.0, 34.0, abs(lineD - 25.0 * sin(crP.y / 400.0)));
            vec3 fl = mix(vec3(0.36, 0.14, 0.07), vec3(0.86, 0.62, 0.42), wash * 0.85) * (0.85 + 0.3 * fbmT(crP * 0.02));
            alb = mix(alb, fl, smoothstep(0.3, 0.8, crL.x) * flatK);
          }
          if (crL.y > 0.01) {
            // The mesa's top: buff slickrock jointed in ~30 m blocks (in the line's frame), red sand in the joints, desert
            // varnish darker toward the rim, a pale band at the lip.
            // (Thin and staggered, as the rock splits — a heavy even grid read as a tiled floor.)
            // (Warm Navajo slickrock in cross-bedded swirls, its joints wavy along the way and its cracks across it sparse
            //  and irregular, faded where they'd strobe — a buff deck jointed every 33 m read as a runway and flickered at
            //  Mach 6.6: the art critic, round 2.)
            float lw = (lineD + 8.0 * sin(crP.y / 260.0)) / 31.0, colI = floor(lw);
            float jLen = smoothstep(0.465, 0.49, abs(fract(lw) - 0.5)) * (1.0 - smoothstep(0.0, 0.08, fwidth(lw)));
            float spc = 90.0 + 70.0 * hash12(vec2(colI, 4.1)), cy = (crP.y + hash12(vec2(colI, 7.3)) * spc) / spc;
            float jCr = smoothstep(0.47, 0.495, abs(fract(cy) - 0.5)) * (1.0 - smoothstep(0.02, 0.06, fwidth(cy)));
            vec3 slick = vec3(0.80, 0.53, 0.37) * (0.85 + 0.25 * fbmT(crP * 0.012));
            float cbd = sin((lineD * 0.8 + crP.y * 0.25) / 7.0 + 5.0 * fbmT(crP * 0.003));
            slick = mix(slick, vec3(0.68, 0.40, 0.26), smoothstep(0.6, 0.95, cbd) * 0.5);
            slick = mix(slick, vec3(0.5, 0.28, 0.16), max(jLen, jCr) * 0.7);
            float rim = smoothstep(0.5, 0.95, 1.0 - crL.y);
            slick = mix(slick, slick * 0.7, rim) + vec3(0.12, 0.1, 0.08) * smoothstep(0.85, 0.95, 1.0 - crL.y);
            alb = mix(alb, slick, smoothstep(0.3, 0.8, crL.y) * flatK);
          }
          if (crL.z > 0.02) {
            // The pan: white salt crusted in polygons (the dry beds' cracked clay, whitened), a mirage far off at a grazing
            // angle — the sky in it, the fins' feet floating.
            float far = smoothstep(200.0, 1200.0, length(vW - cameraPosition));
            float c1 = dot(texture2D(tClay, crP / 9.0).rgb, vec3(0.333)), c2 = dot(texture2D(tClay, crP / 47.0).rgb, vec3(0.333));
            float ridge = smoothstep(0.42, 0.22, mix(c1, c2, far));
            // (A little under white, warm: at 0.95 it clipped under the noon sun — 'blown out almost to pure white, the white
            //  craft vanishes into it, no contrast, no depth', rounds 18–20.)
            // (The polygons edged by RAISED white ridges, a sliver of shadow beside each, the plates a shade darker — as a real
            //  pan is: dark grooves read 'marble veins, dried mud', the critic after 0df8922.)
            float c1s = dot(texture2D(tClay, (crP + vec2(0.3, 0.18)) / 9.0).rgb, vec3(0.333));
            float ridgeS = smoothstep(0.42, 0.22, mix(c1s, c2, far));
            vec3 salt = mix(vec3(0.74, 0.71, 0.66), vec3(0.93, 0.92, 0.88), ridge) * (1.0 - 0.3 * max(0.0, ridgeS - ridge) * (1.0 - far));
            alb = mix(alb, salt, smoothstep(0.3, 0.8, crL.z) * flatK);
            crPan = smoothstep(0.3, 0.8, crL.z) * flatK;
          }
        }
        #endif
        // Fine grain right under you: a fifth-scale octave of the ground texture, close in only — the
        // speed blur has something to smear, and the ground reads as rushing past.
        float nearG = (1.0 - smoothstep(25.0, 150.0, length(vW - cameraPosition))) * smoothstep(0.6, 0.85, normalize(vN).y); // (not on walls: see nearB)
        if (nearG > 0.0 && uDetail > 0.75) alb *= 1.0 + (dot(texture2D(tSand, p / 5.0, bias).rgb, vec3(0.333)) - 0.45) * 0.4 * nearG;
        // The gorge's land (src/land.ts) is this ground: on its steep faces, its own rock — never the ground's
        // sand or snow or grass stretched up a cliff; on its moderate slopes scree (rounded slopes in strata
        // read as zebra stripes); gentle land keeps the ground's own cover.
        if (vLand > 1.0) {
          vec3 gn = normalize(vN);
          float onL = smoothstep(1.0, 25.0, vLand);
          #if defined(BIOME_LAVA)
          // The plateau's flats in the flows' own dark crust, rusty where it has oxidised: in the plain's ash
          // the land read as more plain — from the air no rim at all.
          float rust = smoothstep(0.55, 0.8, fbmT(p * 0.0019 + 2.0));
          alb = mix(alb, mix(vec3(0.15, 0.12, 0.11), vec3(0.3, 0.15, 0.08), rust * 0.6) * (0.8 + 0.4 * fbmT(p * 0.011)), 0.75 * onL);
          #endif
          #if defined(BIOME_ICE) && defined(MOUNTAIN)
          // (A mountain: bare rock from ~25° — the valley's walls, its ridges and the serac steps drawn in dark rock,
          //  snow only where the slope can hold it. All snow, it read as a white sheet, and on the map as nothing.)
          float steep = smoothstep(0.96, 0.82, gn.y) * onL;
          #elif defined(BIOME_ICE)
          // (The ice's faces graded in over a wide band of slope: switched on at one, on the land's 60 m cells
          //  its steep blue came and went triangle by triangle — stair-steps along every slope from the air.)
          float steep = smoothstep(0.8, 0.35, gn.y) * onL;
          #else
          float steep = smoothstep(0.66, 0.48, gn.y) * onL;
          #endif
          #if defined(MOUNTAIN)
          float scree = smoothstep(0.97, 0.9, gn.y) * onL * (1.0 - steep);
          #else
          float scree = smoothstep(0.9, 0.7, gn.y) * onL * (1.0 - steep);
          #endif
          #ifdef LAND2
          // The free world's mountain: AVALANCHE's rock and scree (see MOUNTAIN above).
          float mtnK = smoothstep(1.0, 25.0, vMtn);
          // (Snowier than the race's: rock from ~32°, not ~16° — a landmark in a snowfield, seen kilometres off at
          //  twilight; at 16° it was one dark mass.)
          if (mtnK > 0.0) {
            steep = mix(steep, smoothstep(0.85, 0.66, gn.y) * onL, mtnK);
            scree = mix(scree, smoothstep(0.9, 0.8, gn.y) * onL * (1.0 - steep), mtnK);
          }
          #endif
          #if defined(LAND_MODE) && LAND_MODE == 4
          // An arch: rock all over (its top too — the plateau's cover on it read as a rug laid across the gorge).
          vec3 cover = alb;
          steep = 1.0; scree = 0.0;
          #endif
          if (steep + scree > 0.0) {
            float wy = vW.y + 7.0 * fbmT(p * 0.003);
            float fa = alongFace(p, gn);
            // Turned down (an arch's underside, an overhang): the rock seen from below, mapped flat — mapped on the
            // upright planes it was smeared along them into a plaid of lines and a wood-grain swirl.
            float dn = smoothstep(-0.3, -0.65, gn.y);
            // Seen from below: joints and cracks across it, darker in the shoulders where it curves up into the wall.
            float jnt = 1.0 - 0.3 * smoothstep(0.02, 0.0, abs(fbmT(p * 0.0045 + 2.0) - 0.5)) - 0.15 * smoothstep(0.015, 0.0, abs(fbmT(p * 0.011 + 6.0) - 0.5));
            float ao = 1.0 - 0.35 * smoothstep(-0.85, -0.45, gn.y) * dn;
            #if defined(BIOME_ICE) && defined(MOUNTAIN)
            // The mountain's rock: dark granite, warmer bands through it, snow caught in its gullies and on its ledges.
            vec3 rk = vec3(0.11, 0.12, 0.14) * (0.75 + 0.5 * faceFbm(p, gn, 0.02, wy * 0.004, vec2(0.0)));
            rk = mix(rk, vec3(0.24, 0.21, 0.19), smoothstep(0.55, 0.8, fbmT(p * 0.003 + 5.0)) * 0.4);
            // Snow in the gullies, down the fall line (stretched along the face's height, not across it).
            rk = mix(rk, vec3(0.86, 0.9, 0.98), smoothstep(0.62, 0.82, faceFbm(p, gn, 0.05, wy * 0.004, vec2(2.0))) * 0.3);
            rk = mix(rk, rk * jnt * ao, dn);
            // Scree: grey rubble with old snow through it.
            vec3 sc = mix(alb, vec3(0.44, 0.45, 0.48) * (0.8 + 0.4 * fbmT(p * 0.02)), 0.5);
            #elif defined(BIOME_ICE)
            vec3 rk = vec3(0.0), sc = alb;
            #ifdef LAND2
            // (Not on the free mountain: its granite instead, below — both shaded and blended there, every rock
            //  pixel of it paid twice.)
            if (mtnK < 0.99) {
            #endif
            // Blue glacier ice: dense ice in the faces, paler and darker by noise, streaks running down.
            rk = mix(vec3(0.16, 0.36, 0.62), vec3(0.42, 0.66, 0.88), 0.5 + 0.5 * faceFbm(p, gn, 0.01, wy * 0.004, vec2(0.0)));
            // (Under an ice bridge: dense blue ice, darker and paler in long bands across it, mottled — a pale even
            //  blue there read as more sky, and glowing veins as the cave's ceiling.)
            rk = mix(rk, mix(vec3(0.08, 0.2, 0.38), vec3(0.22, 0.42, 0.64), smoothstep(0.3, 0.7, fbmT(vec2(p.x + p.y, wy * 4.0) * 0.0015 + 3.0))) * (0.8 + 0.35 * fbmT(p * 0.025)) * jnt * ao, dn);
            #if defined(LAND_MODE) && LAND_MODE == 4
            // An ice bridge: dirty, matte, rock showing through it (glassy even blue read as a pipe).
            rk = mix(rk, vec3(0.3, 0.31, 0.34) * (0.7 + 0.5 * fbmT(p * 0.02)), smoothstep(0.45, 0.7, fbmT(vec2(fa, wy) * 0.004 + 9.0)) * 0.7);
            rk = mix(rk, vec3(0.75, 0.8, 0.88), 0.25 * smoothstep(0.5, 0.8, faceFbm(p, gn, 0.02, wy * 0.08, vec2(0.0))));
            #endif
            sc = alb * vec3(0.9, 0.95, 1.05);
            #ifdef LAND2
            }
            if (mtnK > 0.01) {
              // (The race's granite, as on AVALANCHE's page.)
              vec3 rkM = vec3(0.11, 0.12, 0.14) * (0.75 + 0.5 * faceFbm(p, gn, 0.02, wy * 0.004, vec2(0.0)));
              rkM = mix(rkM, vec3(0.24, 0.21, 0.19), smoothstep(0.55, 0.8, fbmT(p * 0.003 + 5.0)) * 0.4);
              rkM = mix(rkM, vec3(0.86, 0.9, 0.98), smoothstep(0.62, 0.82, faceFbm(p, gn, 0.05, wy * 0.004, vec2(2.0))) * 0.3);
              rkM = mix(rkM, rkM * jnt * ao, dn);
              vec3 scM = mix(alb, vec3(0.44, 0.45, 0.48) * (0.8 + 0.4 * fbmT(p * 0.02)), 0.5);
              rk = mix(rk, rkM, mtnK); sc = mix(sc, scM, mtnK);
            }
            #endif
            #elif defined(BIOME_LAVA)
            // Basalt: dark, jointed in columns (vertical streaks), rust here and there.
            float colj = faceFbm(p, gn, 0.09, wy * 0.002, vec2(0.0));
            vec3 rk = vec3(0.17, 0.14, 0.13) * (0.8 + 0.45 * colj);
            // (From below, the columns' ends: a net of joints.)
            float hexj = smoothstep(0.03, 0.0, abs(fbmT(p * 0.018) - 0.5)) + smoothstep(0.03, 0.0, abs(fbmT(p.yx * 0.018 + 4.0) - 0.5));
            rk = mix(rk, vec3(0.17, 0.14, 0.13) * (0.75 + 0.5 * fbmT(p * 0.02)) * (1.0 - 0.4 * min(1.0, hexj)) * jnt * ao, dn);
            rk = mix(rk, vec3(0.34, 0.16, 0.08), smoothstep(0.62, 0.8, fbmT(p * 0.0021 + 3.0)) * 0.4);
            vec3 sc = vec3(0.2, 0.17, 0.15) * (0.8 + 0.4 * fbmT(p * 0.02));
            #elif defined(BIOME_FOREST)
            // Granite: grey, streaked, lichen on it.
            vec3 rk = vec3(0.46, 0.45, 0.42) * (0.78 + 0.35 * faceFbm(p, gn, 0.03, wy * 0.006, vec2(0.0)));
            rk = mix(rk, vec3(0.3, 0.34, 0.2), smoothstep(0.55, 0.8, fbmT(p * 0.004 + 6.0)) * 0.35 * (1.0 - dn));
            rk = mix(rk, vec3(0.46, 0.46, 0.44) * (0.75 + 0.4 * fbmT(p * 0.015 + 2.0)) * jnt * ao, dn);
            vec3 sc = alb;
            #else
            // Sandstone, the mesas' own rock on the two vertical planes, its beds level to the world: the
            // texture's beds spread to the walls' own scale (it repeated every 110 m: fine candy stripes),
            // beds thicker and thinner (the level wanders through them), and a few duller ones.
            float wyb = wy + 30.0 * faceFbm(p, gn, 0.0008, 1.0, vec2(0.0));
            vec3 rk = texture2D(tRock, vec2(fa / 140.0, wyb / 220.0)).rgb;
            // Its relief: the rock's normal map on the upright faces (not the undersides: mapped flat there).
            if (uRockNOn > 0.5 && uDetail > 0.25) n = normalize(mix(n, rockNrm(vec2(fa / 140.0, wyb / 220.0), n, normalize(cross(vec3(0.0, 1.0, 0.0), gn) + vec3(1e-5, 0.0, 0.0)), vec3(0.0, 1.0, 0.0)), steep * (1.0 - dn)));
            float band = fract(wyb / (70.0 + 40.0 * fbmT(p * 0.0004)));
            rk *= 1.0 - 0.3 * smoothstep(0.55, 0.7, band) * (1.0 - smoothstep(0.85, 0.95, band));
            rk = mix(vec3(dot(rk, vec3(0.333))), rk, 0.6) * vec3(1.05, 0.86, 0.72) * mix(vec3(1.0), vec3(1.05, 0.92, 0.85), smoothstep(0.3, 0.7, fbmT(p * 0.0006 + 4.0)));
            rk *= 0.9;
            // From below, the same beds: level in the world, they cross its vaulted underside in curved bands.
            // (Its colour only — the texture at a coarse mip, mottled: read from above at full detail, its fine strata lay across
            //  the vault as contour lines, 'busy wood-grain contour stripes', the blind critic. The beds stay, from the height.)
            vec3 ub = texture2D(tRock, p / 160.0, 4.0).rgb * (0.85 + 0.3 * fbmT(p * 0.012 + 3.0));
            ub *= 1.0 - 0.3 * smoothstep(0.55, 0.7, band) * (1.0 - smoothstep(0.85, 0.95, band));
            ub = mix(vec3(dot(ub, vec3(0.333))), ub, 0.6) * vec3(1.05, 0.86, 0.72) * 0.85;
            rk = mix(rk, ub * jnt * ao, dn);
            // Scree: the sand darkened with fallen rock, streaked down the slope.
            // (The sand's own colour, its ripples blurred out — the texture read at a coarse mip: the ripples ran on
            //  up every slope; a colour of its own read as a pale lilac cloth.)
            vec3 sAvg = texture2D(tSand, p / 26.0, 7.0).rgb;
            vec3 sc = mix(sAvg, vec3(dot(sAvg, vec3(0.333))) * vec3(0.95, 0.75, 0.6), 0.35) * (0.82 + 0.25 * fbmT(p * 0.03)) * (0.9 + 0.2 * fbmT(p * 0.004 + 3.0));
            #endif
            alb = mix(alb, sc, scree);
            alb = mix(alb, rk, steep);
            #if defined(LAND_MODE) && LAND_MODE == 4
            // Its top: bare rock mapped flat (slickrock, basalt) — snow lying on the ice, moss and grass on the
            // granite — with the rock showing at its edges.
            float upF = smoothstep(0.55, 0.85, gn.y);
            #if defined(BIOME_ICE)
            vec3 tc = cover;
            #elif defined(BIOME_FOREST)
            vec3 tc = mix(cover, vec3(0.2, 0.3, 0.12) * (0.8 + 0.3 * fbmT(p * 0.02)), 0.4);
            #elif defined(BIOME_LAVA)
            vec3 tc = vec3(0.16, 0.13, 0.12) * (0.75 + 0.45 * fbmT(p * 0.012)) + vec3(0.12, 0.05, 0.02) * smoothstep(0.6, 0.8, fbmT(p * 0.003 + 5.0));
            #else
            vec3 tc = texture2D(tSand, p / 26.0, 7.0).rgb * vec3(1.0, 0.82, 0.7) * mix(0.85, 1.05, smoothstep(0.3, 0.7, fbmT(p * 0.004 + 2.0))) * (0.8 + 0.3 * fbmT(p * 0.03));
            tc *= 1.0 - 0.3 * smoothstep(0.02, 0.0, abs(fbmT(p * 0.009 + 4.0) - 0.5)); // (joints in the slickrock)
            #endif
            alb = mix(alb, tc, upF * smoothstep(0.7, 0.9, gn.y + 0.12 * fbmT(p * 0.01)));
            #endif
          }
          #if defined(BIOME_ICE) && defined(MOUNTAIN)
          // The icefall's crevasses (70–112 km): slots across its floor every ~150 m, arcing and broken, deep blue
          // inside, paler down their walls, the lips bright. Gone where they would be finer than a pixel (far off, and
          // on the map). (The icefall was a snowfield with towers: "it needs real ice", the terrain critic.)
          {
            vec2 mq = vW.xz;
            float inF = smoothstep(70300.0, 71500.0, mq.y) * (1.0 - smoothstep(110500.0, 111800.0, mq.y)) * smoothstep(0.95, 0.985, gn.y) * onL;
            if (inF > 0.0) {
              float cz = mq.y + 260.0 * fbmT(mq * 0.0007 + 7.0) + 90.0 * fbmT(mq * 0.0031 + 2.0);
              float bnd = cz / 150.0, f = fract(bnd) - 0.5, aa = fwidth(bnd);
              float w = (4.0 + 9.0 * fbmT(mq * 0.0045 + vec2(floor(bnd) * 3.7, 1.0))) / 150.0;
              // (Broken into runs of ~60–250 m, en échelon: unbroken, a crack the width of the floor read as a painted line.)
              float seg = smoothstep(0.5, 0.6, fbmT(vec2(mq.x * 0.0065, floor(bnd) * 2.3 + 5.0)));
              float vis = inF * seg * (1.0 - smoothstep(w * 0.6, w * 1.6, aa));
              float slot = smoothstep(w + aa, max(0.0, w - aa), abs(f)) * vis;
              float lip = smoothstep(w * 2.2 + aa, w, abs(f)) * (1.0 - slot) * vis;
              // (Blue all the way down, lit from inside as ice is, and lighter with distance: from a racer's height you see only the
              //  slot's core, and near-black there every crack read as a thin black slash across the snow — both blind critics,
              //  rounds 1 and 2.)
              float far = smoothstep(150.0, 900.0, length(vW - cameraPosition));
              vec3 deep = mix(mix(vec3(0.05, 0.16, 0.34), vec3(0.16, 0.34, 0.56), far), vec3(0.42, 0.62, 0.8), smoothstep(w * 0.35, w, abs(f)));
              alb = mix(alb, vec3(0.92, 0.96, 1.0), lip * 0.35);
              alb = mix(alb, deep, slot);
            }
          }
          #endif
        }
        alb *= 0.72;
        #ifdef EJECTA
        // EJECTA: the craters scorched black.
        vec2 ejC = ejCrater(p);
        alb *= 1.0 - 0.8 * ejC.x;
        #endif
        #if defined(LOSTC) || defined(LC_FREE)
        // LOST CITY's paving (terrain.ts lcPaveG): limestone in long courses along the way, two to each 24 m band (8–16 m),
        // their joints jogging a few metres every 40–120 m so no line runs on for kilometres; the joints moss-green, not
        // dark (thin dark lines a few metres apart, running with you, read as a wooden deck — the art critic). Along each
        // course its slabs 30–60 m long, told by tone (a tone step survives the ground's 45 m a frame; a thin line across
        // strobes) — their joints across drawn only far off; the dark from irregular wet and lichen blotches; now and
        // then a slab gone to moss. In the outskirts' verges, broken fragments of it, thickening toward the causeway.
        // (In MONSOON's open world, in its own frame: docs/FREE-PLACES.md.)
        #ifdef LOSTC
        vec2 lcP = p;
        #else
        vec2 lcP = lcLocalG(p);
        #endif
        if (lcP.x > -1e8)
        {
          float pv = lcPaveG(lcP);
          // (The outskirts: patches 20–80 m off the line's edge, from ~6 km, more toward the causeway.)
          if (lcP.y > 5500.0 && lcP.y < ${LC.cw0.toFixed(1)} && abs(lcP.x) > 70.0 && abs(lcP.x) < 460.0) {
            float pr = smoothstep(5500.0, ${LC.cw0.toFixed(1)}, lcP.y);
            pv = max(pv, 0.95 * smoothstep(0.7 - 0.14 * pr, 0.74 - 0.14 * pr, fbmT(lcP * 0.012 + 41.0)));
          }
          if (pv > 0.0) {
            float dist = length(vW - cameraPosition);
            float fx = fwidth(lcP.x), fz = fwidth(lcP.y);
            float bnd = floor(lcP.x / 24.0);
            // (Each course boundary jogs ±1.5 m per stretch of 40–120 m.)
            float sL = 40.0 + 80.0 * hash12(vec2(bnd, 2.2)), sI = floor(lcP.y / sL);
            float bx = lcP.x - bnd * 24.0 + (hash12(vec2(bnd, sI)) - 0.5) * 3.0;
            float sa = 8.0 + 8.0 * hash12(vec2(bnd, 5.7));
            float u = min(min(abs(bx), abs(24.0 - bx)), abs(bx - sa));
            float crs = bnd * 2.0 + step(sa, bx);
            float jA = (1.0 - smoothstep(0.2, 0.2 + fx * 1.5, u)) * (1.0 - smoothstep(1.2, 3.0, fx));
            // (The long joints faded near the camera at speed, as the cross joints are, and softer: streaming past they
            //  read as lane lines and floorboards — the art critic, round 2.)
            jA *= 0.8 * mix(1.0, smoothstep(60.0, 300.0, dist), uSpeed);
            float L = 30.0 + 30.0 * hash12(vec2(crs, 7.3)), off = hash12(vec2(crs, 1.9)) * L;
            float sl = floor((lcP.y + off) / L), v = fract((lcP.y + off) / L) * L;
            float far = mix(1.0, smoothstep(150.0, 600.0, dist), uSpeed) * (1.0 - smoothstep(0.3, 0.8, fz));
            float jX = (1.0 - smoothstep(0.2, 0.2 + fz * 1.5, min(v, L - v))) * far;
            float joint = max(jA, jX);
            // (Each slab's tone, easing off from ~250 m: from the air the world-aligned bands read as a patchwork.)
            vec3 stone = vec3(0.28, 0.27, 0.23) * (0.86 + 0.24 * (0.5 + (hash12(vec2(crs, sl)) - 0.5) * (1.0 - 0.7 * smoothstep(250.0, 900.0, dist))));
            // Wet and lichen: irregular blotches 5–30 m, non-periodic (no strobe).
            stone *= 1.0 - 0.32 * smoothstep(0.52, 0.74, fbmT(lcP * 0.05 + 4.0)) - 0.12 * smoothstep(0.5, 0.8, fbmT(lcP * 0.15 + 9.0));
            float edge = smoothstep(150.0, 450.0, abs(lcP.x));
            float moss = smoothstep(0.6, 0.72, fbmT(lcP * 0.009 + 11.0) + 0.1 * edge);
            vec3 mossC = vec3(0.09, 0.13, 0.05);
            // (A slab in twenty gone to moss.)
            moss = max(moss, step(0.95, hash12(vec2(crs, sl) + 3.3)) * 0.85);
            stone = mix(stone, vec3(0.13, 0.17, 0.08), joint * 0.7);
            // Repairs: every ~270 m a patch two or three courses across, its own tone and its outline (the long strips unbroken
            // read as planks).
            {
              float pc = floor(lcP.y / 270.0);
              float pz0 = pc * 270.0 + 40.0 + 180.0 * hash12(vec2(pc, 8.1)), pxc = (hash12(vec2(pc, 3.7)) - 0.5) * 260.0;
              vec2 pd = abs(vec2(lcP.x - pxc, lcP.y - pz0)) - vec2(18.0 + 14.0 * hash12(vec2(pc, 6.1)), 6.0 + 5.0 * hash12(vec2(pc, 2.9)));
              float pe = max(pd.x, pd.y);
              float onW = step(0.9, pv);
              stone = mix(stone, vec3(0.31, 0.29, 0.24) * (0.78 + 0.3 * hash12(vec2(pc, 4.4))), (1.0 - smoothstep(-0.3, 0.3, pe)) * onW);
              stone *= 1.0 - 0.3 * onW * (1.0 - smoothstep(0.0, 0.4 + fx * 1.5, abs(pe))) * (1.0 - smoothstep(1.2, 3.0, fx));
            }
            stone = mix(stone, mossC, moss * 0.8);
            // The causeway's revetted sides: rougher, darker, more overgrown.
            stone = mix(stone * 0.7, stone, step(0.9, pv));
            // Mud and litter over it in patches — smaller, ragged, kept off the line itself (it swallowed whole courts).
            // (In the pyramids' court the mud only past ±300 m: the field runs at x ≈ 100–120 there, and brown filled the view.)
            float crt = smoothstep(44300.0, 44700.0, lcP.y) * (1.0 - smoothstep(49300.0, 49700.0, lcP.y));
            float mud = smoothstep(0.62, 0.72, fbmT(lcP * 0.0135 + 21.0) + 0.1 * fbmT(lcP * 0.06 + 2.0)) * smoothstep(mix(120.0, 300.0, crt), mix(220.0, 400.0, crt), abs(lcP.x)) * 0.6;
            alb = mix(alb, stone, pv * (1.0 - mud));
          }
        }
        #endif
        #ifdef MOUNTAIN
        // The map (the only orthographic view of the ground: the shadow pass draws with its own material): the
        // mountain as relief — hill-shaded by the sun, its slopes greyed, its steps dark, faint 100 m contours. Lit
        // as the view is, snow on snow came out one white: the floor, the sunlit wall and the shaded one within 5%.
        if (isOrthographic) {
          // (Soft: at sun/0.45 the lit faces clipped white and the shaded ones went black — white flecks on black
          //  walls; the shade a slate blue, not black.)
          float hs = clamp(dot(n, SUN_DIR) / max(SUN_DIR.y, 0.2), 0.0, 1.3);
          float sl = smoothstep(0.985, 0.75, n.y);
          float cliff = smoothstep(0.55, 0.35, n.y);
          // (Flat snow evened out: the ground's fine texture read as grey speckle on the map.)
          vec3 base = mix(alb, vec3(0.84, 0.87, 0.93) * 0.72, smoothstep(0.9, 0.975, n.y) * 0.7);
          vec3 mc = base * (0.55 + 0.55 * hs) * (1.0 - 0.25 * sl) * (1.0 - 0.35 * cliff);
          mc = mix(mc, mc * vec3(0.72, 0.8, 0.96), (1.0 - hs / 1.3) * 0.55);
          // A faint tint by height: the high snow cooler, the low warmer.
          mc *= mix(vec3(1.02, 0.99, 0.95), vec3(0.95, 0.98, 1.04), smoothstep(200.0, 3200.0, vW.y));
          // Contours, as close as the map's scale allows (25, 50 or 100 m) — the terraces fall 170 m in 11 km, and at a
          // fixed 100 m their lines stood 6 km apart — with every 500 m darker.
          float iv = fwidth(vW.y / 25.0) < 0.15 ? 25.0 : fwidth(vW.y / 50.0) < 0.15 ? 50.0 : 100.0;
          float hc = vW.y / iv, fw = fwidth(hc);
          float ln = (1.0 - smoothstep(0.0, 1.2 * fw, abs(fract(hc + 0.5) - 0.5))) * (1.0 - smoothstep(0.25, 0.5, fw));
          float hm = vW.y / 500.0, fm = fwidth(hm);
          float mj = (1.0 - smoothstep(0.0, 1.5 * fm, abs(fract(hm + 0.5) - 0.5))) * (1.0 - smoothstep(0.25, 0.5, fm));
          mc *= 1.0 - 0.14 * ln - 0.24 * mj;
          gl_FragColor = vec4(mc, 1.0);
          return;
        }
        #endif
        float sun = max(dot(n, SUN_DIR), 0.0);
        #if defined(CFOREST) || defined(GIANTS) || defined(BALLOONS)
        sun *= SUNK;
        #ifdef GIANTS
        // (GIANTS: under the roof a third of the sun — the full of it where a shaft lands.)
        // (Only under the roof: its 16-spot loop ran on every ground pixel, the meadow and FREE ROAM too — 17 ms of a weak
        //  GPU's frame: round 2.)
        if (SUNK < 0.999) sun = max(sun, max(dot(n, SUN_DIR), 0.0) * giShaftG(p) * (1.0 - SUNK) * 1.1);
        #endif
        #endif
        // Cloud shadows: the same coverage the sky draws, projected down along the sun, drifting.
        if (uCloudShadow > 0.5) {
          vec2 cp = p + SUN_DIR.xz / SUN_DIR.y * 2600.0 + uCloudOff;
          float b = fbmT(cp * 0.00032) * 0.93;
          sun *= 1.0 - 0.6 * smoothstep(0.46, 0.68, b);
        }
        // Cast shadows (mesas, trees, gate towers, the craft): sun light only, the sky fill stays.
        float shd = sunShadow(vW);
        sun *= shd;
        // The relief in the shade too: where a normal map tilts the surface up (a ledge's lip) it sees more sky, tilted down
        // (its undercut) less — in shade the sun term is gone and the ledges went flat.
        float skyB = clamp(1.0 + uSkyBK * (n.y - n0.y), 0.55, 1.45);
        #if defined(LAND_MODE) && LAND_MODE == 4
        // (The sky's fill from above the horizon only: an arch's underside lit by the sky below it took its
        //  blue-violet and smeared it along the edges. And light thrown up from the gorge under it — sand, ice,
        //  grass, glowing lava — on its sides and underside: lit by the sky alone they were navy slabs.)
        #if defined(BIOME_ICE)
        vec3 bounce = vec3(0.45, 0.55, 0.72);
        #elif defined(BIOME_LAVA)
        vec3 bounce = vec3(0.8, 0.38, 0.16);
        #elif defined(BIOME_FOREST)
        vec3 bounce = vec3(0.55, 0.58, 0.45);
        #else
        vec3 bounce = vec3(0.5, 0.31, 0.2);
        #endif
        // (Daylight's bounce, so by night a glimmer — CINDER's is its lava's glow, there all night.)
        #ifndef BIOME_LAVA
        bounce *= mix(0.2, 1.0, DAYK);
        #endif
        vec3 col = alb * (SUN_COL * sun + (skyColor(normalize(vec3(n.x, max(n.y, 0.05), n.z))) * 0.36 + ${FILL_GROUND} * 0.2 * mix(0.2, 1.0, DAYK)) * skyB + bounce * 0.55 * smoothstep(0.3, -0.7, n.y) + MOONFILL * (0.6 + 0.4 * n.y));
        #else
        vec3 col = alb * (SUN_COL * sun + (skyColor(n) * 0.36 + ${FILL_GROUND} * 0.2 * mix(0.2, 1.0, DAYK)) * skyB + MOONFILL * (0.6 + 0.4 * n.y));
        #endif
        #ifdef GIANTS
        // (Under the roof a warm fill from the gold haze: the floor at the line was near black, no ground to read speed by —
        //  the art critic, round 2.)
        col += alb * vec3(0.98, 0.86, 0.6) * 0.12 * (1.0 - SUNK) / 0.66;
        #endif
        // In a cast shadow the sunlit ground around it and the open sky still light it: ~35% of the sun as
        // bounce (a mesa's shadow fell to flat black: the track and craft read as a void — the art review).
        // (× the sun's share: under CLOUD FOREST's cloud the bounce outshone the light — the shade 1.3–1.5× brighter than
        //  the sunlit ground beside it.)
        col += alb * (SUN_COL * max(dot(n, SUN_DIR), 0.0) * 0.35 * SUNK + skyColor(n) * 0.2) * (1.0 - shd);
        #ifdef BALLOONS
        // (DAWN BALLOONS: in the ridge's shadow the floor takes the bright dawn sky's light — with a third of the sun and
        //  nothing for the rest, the meadows read as asphalt.)
        // (The sky's light on grass, green-cool: the lilac dawn sky alone turned the shaded meadow grey.)
        // (Brighter in the shade — the shaded meadow was L 62–75, a murky pond: the art critic, round 2.)
        col += alb * mix(skyColor(vec3(n.x, max(n.y, 0.2), n.z)), vec3(0.62, 0.78, 0.6), 0.45) * 1.1 * (1.0 - SUNK);
        {
          // Dew: in the shade the wet meadow takes the bright sky at a glancing angle (silvery, not dark).
          vec3 Vd = normalize(cameraPosition - vW);
          col += skyColor(reflect(-Vd, n)) * 0.22 * pow(1.0 - max(dot(Vd, n), 0.0), 4.0) * (1.0 - SUNK);
          // In the sun: the low light on the grass blades (they stand up toward it — flat ground took the 7° sun at
          // n·l ≈ 0.13 and the lit meadow read as mud).
          vec3 ng = normalize(n + 0.8 * vec3(SUN_DIR.x, 0.0, SUN_DIR.z));
          vec3 albL = mix(alb, vec3(0.30, 0.44, 0.12), 0.5 * SUNK);
          col += albL * SUN_COL * max(dot(ng, SUN_DIR) - max(dot(n, SUN_DIR), 0.0), 0.0) * 0.6 * SUNK;
          // Backlit blades: the sun ahead the whole race, the grass glows gold toward it (it was the dullest thing in
          // the frame, olive-mustard — round 2).
          col += albL * SUN_COL * pow(max(dot(-Vd, SUN_DIR), 0.0), 3.0) * 0.55 * SUNK;
        }
        #endif
        #ifdef CFOREST
        // Under the cloud the light is the overcast's, from the whole sky: what the sun loses, the sky gives back in part
        // (with the sun cut to a fifth and nothing in its place the floor read as asphalt — the art critic).
        // (In the cloud itself the light is the cloud's own, bright and from everywhere — under it, its grey base.)
        // (×1.2: still near-black asphalt under and in the cloud, luminance 33–39 — round 2.)
        col += alb * mix(skyColor(vec3(n.x, max(n.y, 0.1), n.z)), cfCloudCol(vW.y, vec3(0.0, 1.0, 0.0)), 0.6) * 1.2 * (1.0 - SUNK);
        // Over the cloud, the sea's light thrown back up: the low sun on a white floor to every horizon (lit by the sun
        // alone, 9° up, the moor read black).
        // (By the sea's own top there — 60 m lower over the col: by the cloud's level top the landing ridge got none, and read
        //  as a black ink blot in the white, median 67 against the sea's 200 — the art critic, round 5.) And brightest at the
        //  waterline, fading up the slope: a sunlit cloud sea lights the land standing in it from below.
        { float sTop = ${CF.ceil.toFixed(1)} - 60.0 * cfDropK(vW.z);
          // (An albedo floor: LOW skips the albedo's brightening, and the same light lifted its darker ground half as much —
          //  the ridge a dark lens there still, median 50 against HIGH's 97: round 6.)
          vec3 albB = max(alb, vec3(0.17, 0.18, 0.10));
          col += albB * vec3(0.95, 0.86, 0.74) * 0.32 * smoothstep(sTop - 20.0, sTop + 120.0, vW.y) * (0.75 + 0.25 * (1.0 - n.y));
          // (From the real waterline: within ~500 m of the line, outside the col, the sea is held under any ground within ~45 m
          //  of it (cfCloudSea), so there the land comes out ~35 m under the sea's mean top — measured from the mean, neither
          //  this light nor the tongues reached the landing ridge at all.)
          float klW = (1.0 - smoothstep(300.0, 500.0, abs(vW.x - cfLineXG(vW.z)))) * (1.0 - smoothstep(57300.0, 57700.0, vW.z) * (1.0 - smoothstep(59300.0, 59700.0, vW.z)));
          float wl = sTop - 35.0 * klW;
          float kb = smoothstep(wl - 30.0, wl + 5.0, vW.y) * (1.0 - smoothstep(wl, wl + 450.0, vW.y));
          col += albB * vec3(0.95, 0.91, 0.93) * (0.55 + 0.45 * (1.0 - n.y)) * kb;
          // Round the landing ridge, cloud lapping up its lower flank in tongues, painted on the land per pixel: most of the
          // waterline covered, only the noise's peaks reaching ~45 m up, thinner over the racing line. (A clean-cut shore was a
          // dark puck on a bright sea and, at 2.6 km/s, a slam; draped as a skin of the sea's own mesh, its 35–110 m triangles
          // cut through the flank in a stair-stepped pale ring — round 6.)
          float ovr = vW.y - wl, zKt = smoothstep(58600.0, 58900.0, vW.z) * (1.0 - smoothstep(60500.0, 61000.0, vW.z));
          if (zKt > 0.0 && ovr > -15.0 && ovr < 45.0) {
            float tq = fbmT(vW.xz * 0.0055 + 2.1) * 0.7 + fbmT(vW.xz * 0.021 + 5.3) * 0.3;
            float thr = mix(0.78, 0.30, 1.0 - smoothstep(0.0, 45.0, ovr));
            float tg = smoothstep(thr - 0.05, thr + 0.05, tq) * zKt * mix(0.7, 1.0, smoothstep(10.0, 25.0, abs(vW.x - cfLineXG(vW.z))));
            col = mix(col, vec3(0.92, 0.87, 0.78), tg);
          } }
        #endif
        #ifdef BIOME_ICE
        // Snow is lit by the whole sky more than by the low sun; the ice mirrors the sky and aurora.
        // (Snow: bright under an open twilight sky — the old sand bounce removed, a cool ambient added.)
        col -= alb * ${FILL_GROUND} * 0.2 * mix(0.2, 1.0, DAYK);
        col += alb * (skyColor(n) * 0.5 + vec3(0.3, 0.36, 0.48) * mix(0.18, 1.0, DAYK));
        // The low sun's path across the snow: a broad glare leading off to the horizon toward it (depth, and the
        // speed reads in its shimmer — the world critic). One reflect, one pow; nothing on the ice (it mirrors).
        {
          vec3 Vg = normalize(cameraPosition - vW);
          col += SUN_COL * pow(max(dot(reflect(-Vg, n), SUN_DIR), 0.0), 8.0) * 0.12 * (1.0 - river) * DAYK;
        }
        // (Only where there is ice: the reflection — sky and aurora — cost every snow pixel 5 ms.)
        if (river > 0.01) {
          vec3 Vw = normalize(cameraPosition - vW), Rw = reflect(-Vw, n);
          float fr = pow(1.0 - max(dot(Vw, n), 0.0), 4.0);
          vec3 refl = skyColor(Rw) * 0.9 + aurora(Rw) * 0.9;
          col = mix(col, refl, river * (0.35 + 0.6 * fr));
        }
        #endif
        #if defined(CROSS) || defined(CR_FREE)
        // The pan's mirage: far off at a grazing angle the salt takes the sky — water that isn't there, the fins' feet afloat.
        if (crPan > 0.0) {
          vec3 Vm = normalize(vW - cameraPosition);
          float graz = smoothstep(0.045, 0.012, (cameraPosition.y - vW.y) / max(length(vW.xz - cameraPosition.xz), 1.0));
          col = mix(col, skyColor(vec3(Vm.x, abs(Vm.y) + 0.02, Vm.z)), graz * crPan * 0.85);
        }
        #endif
        #ifdef REENTRY
        col += vec3(3.0, 2.2, 1.1) * reLights * (1.0 - smoothstep(4000.0, 12000.0, length(vW - cameraPosition)));
        #endif
        #if defined(BLACKI) || defined(BI_FREE)
        // (In POLAR SHELF's open world, the lake in its own frame — docs/FREE-PLACES.md.)
        #ifdef BLACKI
        vec2 biP = p;
        #else
        vec2 biP = biLocalG(p);
        #endif
        if (biP.x > -1e8)
        {
          // BLACK ICE (docs/BLACKICE.md): the aurora's light on everything here — the snow green under it.
          col += alb * uBiAur * (0.3 + 0.7 * max(n.y, 0.0));
          // The narrows' banks: dark granite where it is steep, snow caught in streaks down it.
          { float st = smoothstep(0.95, 0.78, n.y) * (1.0 - smoothstep(0.55, 0.72, fbmT(vec2(biP.x + biP.y, vH * 7.0) * 0.004 + 3.0)));
            col *= 1.0 - 0.86 * st; }
          // The lake: clear black ice — a window under you, a mirror toward the horizon (Fresnel), bubbles frozen at every
          // depth, old cracks slanting down into it, the ringing cracks running through it now, the field's scratches.
          // (The ridges are ice too — shoved up into plates; shaded as snow they read as pale causeways: the art critic.)
          // (Only near a ridge: on every pixel of the lake its exps cost LOW ~0.1 ms.)
          float rdg = ${BI.ridges.map(([rz]) => `abs(biP.y - ${rz.toFixed(1)}) < 1300.0`).join(' || ')} ? biRidgesG(biP) : 0.0;
          float latL = biP.x - biLineXG(biP.y);
          float lk = biLakeG(biP) * (1.0 - smoothstep(${(BI.level + 0.4).toFixed(2)}, ${(BI.level + 2.5).toFixed(2)}, vH - max(rdg, 0.0)));
          if (lk > 0.002) {
            vec3 toP = vW - cameraPosition;
            float dist = length(toP);
            vec3 V = toP / max(dist, 1e-3);
            float cosI = clamp(-V.y, 0.0, 1.0);
            // (Not a perfect plane: frozen as the wind left it, long low swells — the mirror wavers with them, and the
            //  aurora in it breaks into streaks; a perfect mirror read as green glass.)
            vec2 sw = vec2(fbmT(biP * 0.0045 + 1.7), fbmT(biP * 0.0045 + 6.1)) - 0.5 + (vec2(fbmT(biP * 0.031 + 3.3), fbmT(biP * 0.031 + 8.4)) - 0.5) * 0.4;
            vec3 Ns = normalize(vec3(sw.x * 0.05, 1.0, sw.y * 0.05));
            // On a ridge: upended plates, each its own tilt (18 m cells), seams between them.
            float rk = smoothstep(2.0, 8.0, rdg);
            // (Shoved plates in a Voronoi mosaic, their seams dim — 18 m squares with bright seams were a cyan Tron grid on every
            //  tier — the art critic, round 2.)
            vec2 pc = vec2(0.0); float seam = 0.0, seamUp = 1.0;
            if (rk > 0.0) {
              vec2 g0 = floor(biP / 24.0), f0 = fract(biP / 24.0); float d1 = 9.0, d2 = 9.0; pc = g0;
              vec2 rv1 = vec2(0.0), rv2 = vec2(0.0);
              for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
                vec2 o = vec2(float(i), float(j)), cc = g0 + o, rv = o + vec2(hash12(cc), hash12(cc + 5.3)) - f0;
                float dd = dot(rv, rv); if (dd < d1) { d2 = d1; rv2 = rv1; d1 = dd; rv1 = rv; pc = cc; } else if (dd < d2) { d2 = dd; rv2 = rv; }
              }
              float e = sqrt(d2) - sqrt(d1);
              seam = (1.0 - smoothstep(0.0, fwidth(e) * 1.5 + 0.015, e)) * (1.0 - smoothstep(250.0, 800.0, dist));
              // (Tilted harder, so neighbours mirror different parts of the sky; each seam one-sided — the plate's lifted edge
              //  lit, its dipped one dark: still a flat tabletop — the art critic, round 4.)
              vec2 td = vec2(hash12(pc) - 0.5, hash12(pc + 7.7) - 0.5);
              seamUp = step(0.0, dot(normalize(rv2 - rv1 + 1e-5), td));
              Ns = normalize(mix(Ns, normalize(vec3(td.x, 0.75, td.y)), rk));
            }
            float fr = 0.02 + 0.98 * pow(1.0 - cosI, 5.0) * 0.8;
            vec3 R = reflect(V, Ns); R.y = abs(R.y);
            // (LOW: the aurora in it a soft glow by height and bearing — its curtains a second time on half the screen cost
            //  LOW twice FROSTLINE's frame.)
            bool full = uDetail > 0.25;
            // (With the curtains' rays, black between: an even teal gradient read as green glass — the art critic.)
            float azR = atan(R.x, R.z);
            gCorK = 0.25;
            vec3 auR = full ? aurora(R) : vec3(0.1, 0.75, 0.38) * uBiStorm.x * (1.0 + uBiStorm.z) * smoothstep(0.03, 0.12, R.y) * exp(-max(R.y - 0.12, 0.0) * 4.0) * (0.5 + 0.45 * sin(azR * 3.0 + uBiStorm.w * 0.05)) * (0.25 + 0.75 * smoothstep(0.35, 0.95, 0.5 + 0.5 * sin(azR * 17.0 + 2.0 * sin(azR * 6.0) + uBiStorm.w * 0.1)));
            gCorK = 1.0;
            // (The mirror only where the ice reflects — at a grazing angle: looking steeply down under the craft its image showed
            //  through the night's exposure as a tan trapezoid; the gates and bergs, far and grazing, keep theirs.)
            vec3 sky = biMirror(vW + vec3(Ns.x, 0.0, Ns.z) * 40.0, skyColor(R) + auR * 0.8, smoothstep(0.1, 0.3, fr));
            vec3 T = refract(V, vec3(0.0, 1.0, 0.0), 0.763);
            vec2 slope = T.xz / max(-T.y, 0.08);
            float fp = max(length(fwidth(biP)), 0.01);
            // (Past a ridge, its lead: open black water — no bubbles, no cracks.)
            float open = smoothstep(${(BI.level - 0.6).toFixed(2)}, ${(BI.level - 3.0).toFixed(2)}, vH);
            // What lights a bubble or a crack: the aurora, and the faint cold night.
            // (White, as what they are lit by is the whole sky — the aurora's green only tinting it: lit by it alone, the bubbles
            //  read as green discs.)
            vec3 lit = vec3(0.32, 0.4, 0.44) * (uBiStorm.x * (1.0 + uBiStorm.z)) * 0.5 + uBiAur * 0.6 + vec3(0.03, 0.04, 0.06);
            vec3 under = vec3(0.003, 0.009, 0.011) + uBiAur * 0.04;
            // (Near ones faded at speed: at 50–100 m a frame no disc survives from one frame to the next — sparkle.)
            under += lit * biBubbles(biP, slope, fp, full ? 4 : 1) * 0.6 * (1.0 - open) * (1.0 - rk) * mix(1.0, smoothstep(50.0, 180.0, dist), uSpeed);
            // The old cracks: white sheets slanting into the ice — where the view ray crosses the crack's plane between the
            // surface and 5 m down (the sign of the same field at the two depths flips), a translucent sheet as wide as the
            // parallax; its edge at the surface brighter. (Two depths drawn as lines were a faint double line.)
            // (1.5 m down, antialiased, the near ones faded at speed: 5 m, near the camera they were 30–60 px white ribbons with
            //  staircase edges — roads, plastic strips — round 2.)
            vec2 q0 = biP + slope * 0.3, q1 = biP + slope * 1.5 + vec2(0.8, 0.0);
            float s0 = fbmT(q0 * 0.0016 + 3.0) - 0.5, w0 = max(fwidth(s0), 1e-5);
            float cmask = smoothstep(0.42, 0.58, fbmT(q0 * 0.00045 + 9.0));
            float edge = 1.0 - smoothstep(w0 * 0.6, w0 * 1.6, abs(s0));
            float sheet = 0.0;
            // (HIGH and MEDIUM: straight fractures — ~40% of the edges of a ~380 m Voronoi net, an open branching network —
            //  not the fbm field's contour, which meandered and closed into loops: rivers from the air, chalk hairpins under the
            //  craft at luma 143–188, the brightest lines on the floor — the art critic, round 5. Its sheet went with it.)
            if (full) {
              vec2 qv = q0 / 380.0, gv = floor(qv), fv = fract(qv); float e1 = 9.0, e2 = 9.0; vec2 c1 = gv, c2 = gv;
              for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
                vec2 o = vec2(float(i), float(j)), cc = gv + o, rv = o + vec2(hash12(cc), hash12(cc + 5.3)) - fv; float dd = dot(rv, rv);
                if (dd < e1) { e2 = e1; c2 = c1; e1 = dd; c1 = cc; } else if (dd < e2) { e2 = dd; c2 = cc; }
              }
              float ev = (sqrt(e2) - sqrt(e1)) * 380.0;
              edge = (1.0 - smoothstep(0.0, fwidth(ev) * 1.5 + 0.05, ev)) * step(0.6, hash12((c1 + c2) * 0.5 + 17.0));
            }
            // (Near the camera a faint seam: 0.8 at every distance, a 1–2 px white line right under the craft.)
            float nearO = smoothstep(80.0, 600.0, dist);
            under += lit * (sheet * 0.35 + edge * mix(0.05, 0.3, nearO)) * cmask * (1.0 - smoothstep(1500.0, 4000.0, dist)) * (1.0 - open) * (1.0 - rk);
            // The ringing cracks (src/blackice.ts): each runs out from where it broke, its tip a point of light.
            float ring = 0.0, crDark = 0.0;
            for (int i = 0; i < 8; i++) {
              vec4 a = uBiCrack[i], b = uBiCrackB[i];
              if (b.x <= 0.0) continue;
              float age = uBiStorm.w - a.w;
              if (age < 0.0) continue;
              vec2 dir = vec2(sin(a.z), cos(a.z)), rel = biP - a.xy;
              float u = dot(rel, dir), run = age * b.y, front = min(run, b.x);
              if (u < -120.0 || u > front + 300.0) continue;
              // (Straight runs that kink every ~170 m, a little jitter — sines meandered: rivers and roads, the art critic. The
              //  jitter eased between its 21 m steps: stepped, near the camera it notched 20–40 px sideways — lane markings:
              //  round 4.)
              float sg = u / 170.0, i0 = floor(sg), sj = u / 21.0, j0 = floor(sj);
              float wob = (mix(hash12(vec2(i0, b.z)), hash12(vec2(i0 + 1.0, b.z)), fract(sg)) - 0.5) * 80.0 + (mix(hash12(vec2(j0, b.z + 3.0)), hash12(vec2(j0 + 1.0, b.z + 3.0)), smoothstep(0.0, 1.0, fract(sj))) - 0.5) * 2.5;
              float dv = abs(dot(rel, vec2(dir.y, -dir.x)) - wob);
              // (A hairline: under a pixel its share of the pixel, never widened — widened, kilometres off it was a white road.)
              // (Its own footprint across it, fwidth(dv), not the pixel's isotropic one: at a grazing angle that is stretched tens
              //  of metres along the view, and a crack running along the view was drawn that wide, in 2×2 blocks — a blocky
              //  neon-cyan band across the lake: the art critic, round 3.)
              float fw = max(fwidth(dv), 1e-3);
              float cov = min(1.0, 0.6 / fw), ww = max(fw * 0.5, 0.15);
              float inRun = step(0.0, u) * step(u, front);
              // (A far one's leading stretch drawn as a fine line racing across while it runs — at 0.5–1.5 km, under a pixel's
              //  share, the race's signature was a 2–4 px dot: round 5.)
              cov = max(cov, 0.8 * smoothstep(400.0, 900.0, dist) * exp(-max(front - u, 0.0) / 250.0) * step(run, b.x));
              float line = (1.0 - smoothstep(ww, ww + fw, dv)) * inRun * cov;
              // Near the camera a dark seam with a glint, not a white line, and no sheen round it (a white line, a grey
              // road beside it: a motorway at night — the art critic, round 4); the glow on the leading stretch only.
              float nearK = smoothstep(60.0, 350.0, dist);
              float fresh = exp(-max(front - u, 0.0) / 150.0) * (run < b.x ? 1.0 : exp(-(run - b.x) / b.y * 1.2));
              float halo = exp(-dv / max(4.0, fw)) * inRun * fresh * 0.3 * min(1.0, 4.0 / fw) * nearK;
              // The tip: a point of light of about constant size on screen, never near the camera. (A fixed 70 × 30 m blob, at
              // 50–90 m — overtaken on any afterburner run — it washed the lower half white, 56 → 132.)
              float tr = clamp(dist * 0.012, 4.0, 35.0);
              float tip = run < b.x ? exp(-((u - front) * (u - front) + dv * dv) / (tr * tr)) * smoothstep(150.0, 450.0, dist) : 0.0;
              ring += min(line * (0.2 + 1.8 * fresh) * mix(0.08, 1.0, nearK) + halo, 1.0) + min(tip * 2.2, 1.0);
              crDark = max(crDark, line * (1.0 - nearK));
            }
            under *= 1.0 - 0.6 * crDark;
            // (The seam breaks the reflection too: within ~150 m most of the pixel is the mirrored sky, and darkening only the
            //  window term left near cracks pale lines, 60–110 — round 5.)
            sky *= 1.0 - 0.7 * crDark;
            // (Never past 1 — past it, under bloom, a crack burned white — and dimmer far off.)
            ring = min(ring, 1.0) * (1.0 - 0.5 * smoothstep(1000.0, 3000.0, dist));
            // The worn line: the field's wash scours pale scratches along it.
            vec2 tuvB = (biP - uTrackBox.xy) / uTrackBox.zw;
            float wrB = (uTrackOn > 0.01 && tuvB.x > 0.0 && tuvB.y > 0.0 && tuvB.x < 1.0 && tuvB.y < 1.0) ? texture2D(tTrack, tuvB).r : 0.0;
            // (Few, thin, near and dim: dozens of 2–4 m lanes out to 1.5 km made radial warp-speed bars over two-thirds of the
            //  lake frames and buried the mirror — round 2.)
            float scr = smoothstep(0.76, 0.84, fbmT(vec2(latL * 1.2, biP.y * 0.0025) + 7.0)) * smoothstep(0.3, 0.8, wrB) * (1.0 - smoothstep(100.0, 600.0, dist)) * clamp(0.6 / max(fwidth(latL * 1.2) * 3.0, 1e-3), 0.0, 1.0);
            vec3 ice = under * (1.0 - fr) + sky * fr + vec3(0.55, 0.95, 1.0) * ring + lit * scr * 0.12;
            // A ridge's plates: thick blue ice, its seams snow-dusted and dim.
            // (Dark glassy plates whose look is their own mirror, seams white fractures: lit flat pale blue under the storm the
            //  crests were a swimming-pool floor, and the frame's brightness jumped 52 → 98 there — the art critic, round 3.)
            // (One tone per plate: by a 26 m square grid, straight tone edges crossed the plates — round 4.)
            { float pk = hash12(pc + 3.1);
              vec3 plate = vec3(0.01, 0.03, 0.05) + vec3(0.08, 0.2, 0.32) * lit * 0.35 + sky * (0.25 + 0.75 * fr) * mix(0.35, 1.1, pk);
              ice = mix(ice, mix(plate, mix(vec3(0.02, 0.04, 0.06), vec3(0.8, 0.88, 0.96) * lit * 0.55, seamUp), seam * 0.6), rk); }
            // Wind-blown snow over it in thin streaks across the wind, off the line (the field's wash has swept it): matte, lit
            // as snow. (Blobs 300–900 m across, teal in the aurora's light, filled the whole lower screen as the line crossed one.)
            float sn = smoothstep(0.66, 0.74, fbmT(vec2(biP.x * 0.0011 + biP.y * 0.0004, (biP.y * 0.0035 - biP.x * 0.0009) * 6.0) + 4.0)) * (1.0 - open) * mix(0.3, 1.0, smoothstep(150.0, 450.0, abs(latL))) * (1.0 - rk); // (a few across the line too: on the swept ice nothing near moved past — round 5)
            ice = mix(ice, vec3(0.8, 0.85, 0.95) * (MOONFILL + skyColor(vec3(0.0, 1.0, 0.0)) * 0.5 + uBiAur * 0.7), sn * 0.6);
            col = mix(col, ice, lk);
          }
        }
        #endif
        #ifdef BIOME_FOREST
        // Clear rivers: the sky and clouds mirrored, a little teal in the deep (only where there is water).
        if (river > 0.25) {
          vec3 Vw = normalize(cameraPosition - vW), Rw = reflect(-Vw, n);
          float fr = pow(1.0 - max(dot(Vw, n), 0.0), 3.0);
          float w = smoothstep(0.25, 0.55, river);
          // (Darker and less mirror-like than first drawn: at a racer's grazing angle the full sky
          //  turned every river into a pale sheet.)
          vec3 water = mix(vec3(0.03, 0.1, 0.12) * mix(0.15, 1.0, DAYK), skyColor(Rw) * 0.75 * mix(0.5, 1.0, DAYK), 0.15 + 0.4 * fr);
          #ifdef BIOME_JUNGLE
          water = mix(vec3(0.12, 0.085, 0.045) * mix(0.15, 1.0, DAYK), skyColor(Rw) * 0.45, 0.05 + 0.3 * fr); // a brown, silted river
          #endif
          water *= 0.85 + 0.15 * fbmT(p * 0.01 + vec2(uTime * 0.03, 0.0));
          water += vec3(0.9, 0.85, 0.7) * pow(max(dot(Rw, SUN_DIR), 0.0), 160.0) * 1.2 * SUNK;
          #ifdef GIANTS
          // (Under the grove: dark teal-brown with the roof's green in it, gold only where a shaft lands — bright blue sky
          //  under a black roof, the brightest thing low in the frame — the art critic, round 2.)
          {
            float gW = smoothstep(${(GI.span[0] - 1200).toFixed(1)}, ${GI.span[0].toFixed(1)}, p.y) * (1.0 - smoothstep(${GI.span[1].toFixed(1)}, ${(GI.span[1] + 1200).toFixed(1)}, p.y)) * (1.0 - smoothstep(2200.0, 3000.0, abs(p.x - giLineXG(p.y))));
            vec3 gw = mix(vec3(0.04, 0.07, 0.06), vec3(0.05, 0.08, 0.05), fr) * mix(0.5, 1.0, DAYK);
            gw += vec3(0.9, 0.7, 0.35) * giShaftG(p) * (0.25 + 0.5 * fr);
            water = mix(water, gw, gW);
          }
          #endif
          col = mix(col, water, w);
        }
        #ifdef BIOME_JUNGLE
        // MONSOON's floor is wet: the mud and litter take the grey sky at a grazing angle, and standing water in the
        // hollows mirrors it (the track read as flat brown felt). Off the rivers (they have their own water above).
        {
          vec3 Vw = normalize(cameraPosition - vW), Rw = reflect(-Vw, n);
          float fr = pow(1.0 - max(dot(Vw, n), 0.0), 5.0);
          float dryK = 1.0 - smoothstep(0.05, 0.3, river);
          // (Puddles: ~1 in 6 of the floor, crisp-edged pools some tens of metres long — at 1 in 3 it read as flooded.)
          float pf = fbmT(p * 0.018 + 5.0);
          #ifdef FLOOD
          // (FLASH FLOOD: the puddles shrink as the river comes up — they had spread toward 1 in 3, and mirroring the dark
          //  walls as the flood did, the dry bank read as flooded; none where the flood already covers.)
          float pud = smoothstep(0.585 + 0.05 * smoothstep(10.0, 40.0, uFloodT), 0.62 + 0.05 * smoothstep(10.0, 40.0, uFloodT), pf) * dryK * step(floodLevelG(vW.z) - vH, 0.0);
          #elif defined(CFOREST)
          // (CLOUD FOREST: rare on the ridge, none over the cloud — 1 in 6 up there, the rain-stir sub-pixel past 60 m,
          //  read as shimmering gravel and grey smears, and over the cloud as black lakes across the moor.)
          // (None from 50 m under the cloud's top: one lay just past THE BREAK's landing — round 2.)
          float cfR = smoothstep(${(CF.base - 300).toFixed(1)}, ${CF.base.toFixed(1)}, vW.y), cfHi = smoothstep(${(CF.ceil - 120).toFixed(1)}, ${(CF.ceil - 50).toFixed(1)}, vW.y);
          float pud = smoothstep(0.585 + 0.115 * cfR, 0.62 + 0.1 * cfR, pf) * dryK * (1.0 - cfHi);
          #else
          float pud = smoothstep(0.585, 0.62, pf) * dryK;
          #endif
          vec3 sk = skyColor(vec3(Rw.x, abs(Rw.y), Rw.z)) * mix(0.3, 1.0, DAYK);
          col += sk * fr * 0.07 * dryK;
          // The mud darkens in a rim round each pool (soaked).
          col *= 1.0 - 0.35 * (smoothstep(0.55, 0.585, pf) - pud) * dryK;
          // Still water: its own flat face (the ground's ripples made it read as wet sand), stirred by rain; at a
          // racer's grazing angle it mirrors the forest wall — near black — and the overcast only higher up.
          vec2 rr = vec2(vnoise(p * 1.7 + uTime * 1.3), vnoise(p * 1.7 - uTime * 1.1 + 9.0)) - 0.5;
          // (Stilled past ~200 m on every course: the 0.6 m stir went sub-pixel and shimmered — CLOUD FOREST's 'gravel', and
          //  round 5's critic of MONSOON's: 'the puddles are grey gravel noise, not water'.)
          rr *= 1.0 - smoothstep(40.0, 220.0, length(vW - cameraPosition));
          #ifdef CFOREST
          rr *= 1.0 - cfHi;
          #endif
          vec3 Rp = reflect(-Vw, normalize(vec3(rr.x * 0.06, 1.0, rr.y * 0.06)));
          float fp = pow(1.0 - max(Vw.y, 0.0), 5.0);
          #ifdef FLOOD
          // (FLASH FLOOD: the puddles mirror the sky — dark, they read as oil slicks on the grid, and as more flood.)
          vec3 mir = skyColor(vec3(Rp.x, abs(Rp.y), Rp.z)) * 0.55 * mix(0.3, 1.0, DAYK);
          #else
          // (The forest wall it mirrors at a racer's grazing angle half lost in the mist — the horizon's haze in it: near
          //  black, the pools were 'far too dark for that grazing angle, no sky in them', the blind critics.)
          vec3 mir = mix(mix(vec3(0.02, 0.035, 0.022), skyColor(vec3(Rp.x, 0.03, Rp.z)) * 0.5, 0.5), skyColor(Rp) * 0.6, smoothstep(0.04, 0.3, Rp.y)) * mix(0.3, 1.0, DAYK);
          #endif
          #ifdef CFOREST
          mir = mix(mir, skyColor(vec3(Rp.x, abs(Rp.y), Rp.z)) * 0.8, cfHi);
          #endif
          col = mix(col, mix(vec3(0.03, 0.028, 0.02) * mix(0.3, 1.0, DAYK), mir, 0.25 + 0.75 * fp), pud * 0.85);
        }
        #endif
        // Sunlit grass glows a little (it scatters light): a warm fill so the meadow is never dull.
        #ifndef BIOME_JUNGLE
        // (Not on rock turned down — an arch's underside: there it tinted the granite khaki.)
        col += alb * vec3(0.12, 0.14, 0.06) * smoothstep(-0.6, -0.2, n.y) * DAYK;
        #endif
        #endif
        #ifdef BIOME_LAVA
        // Hot cracks across the basalt off the road (the race showed brown ground, lava only on the map):
        // glowing seams, faded far off (no shimmer) and kept off the course.
        {
          vec2 tl2 = (p - uTrackBox.xy) / uTrackBox.zw;
          float road = (uTrackOn > 0.01 && tl2.x > 0.0 && tl2.y > 0.0 && tl2.x < 1.0 && tl2.y < 1.0) ? smoothstep(0.2, 0.6, texture2D(tTrack, tl2, 1.5).b) : 0.0;
          // (Not up on the gorge's land: on its slopes the seams ran along the mesh's edges.)
          col += vec3(3.0, 0.8, 0.12) * lavaCrack * (1.0 - road) * (1.0 - smoothstep(600.0, 3500.0, length(vW - cameraPosition))) * (1.0 - smoothstep(1.0, 10.0, vLand));
        }
        // The lava: flowing, glowing, crusting over in plates; and its glow on the sand beside it.
        #if defined(SULPH) || defined(SU_FREE)
        // (In the basin a little of it: the orange turned sulphur and acid green to rust.)
        col += (alb * vec3(0.16, 0.12, 0.12) + alb * vec3(0.35, 0.12, 0.04) * 0.6) * (1.0 - 0.75 * (1.0 - smoothstep(1.0, 1.16, suTp)));
        #else
        col += alb * ${SKYLIGHT_LAVA}; // the sky's light on the ground (the orange sky's; under the dusk's indigo, cool)
        #endif
        // Basalt and cinder glass take the orange sky at a grazing angle: a dull sheen deepening toward the horizon,
        // broken by the grain — dark, the crust had no form at all (the lower frame a flat black).
        {
          vec3 Vs = normalize(cameraPosition - vW);
          float fres = pow(1.0 - max(dot(n, Vs), 0.0), 5.0);
          col += vec3(0.5, 0.22, 0.09) * fres * 0.09 * (0.55 + 0.9 * vnoise(p * 0.11)) * (1.0 - river);
        }
        if (river > 0.01) {
          float fl = fbmT(p * 0.0035 + vec2(uTime * 0.012, uTime * 0.008));
          float crust = smoothstep(0.5, 0.62, fbmT(p * 0.018 + vec2(uTime * 0.03, uTime * 0.01)));
          // Where the course crosses, the flow has cooled to a black crust with glowing cracks (a wide
          // blur of the course's wear map marks the corridor): you race over it, not through fire.
          vec2 tl = (p - uTrackBox.xy) / uTrackBox.zw;
          float lane = (uTrackOn > 0.01 && tl.x > 0.0 && tl.y > 0.0 && tl.x < 1.0 && tl.y < 1.0) ? smoothstep(0.25, 0.75, texture2D(tTrack, tl, 1.5).b) : 0.0;
          // (Every thin seam here at least ~1.5 px across, its strength scaled down by as much — a fixed width in the noise
          //  went sub-pixel far off: 'red and yellow pixel confetti toward the horizon'.)
          float dK1 = fbmT(p * 0.02) - 0.5, wK1 = max(0.03, fwidth(dK1) * 1.5), dK2 = fbmT(p * 0.06 + 3.0) - 0.5, wK2 = max(0.02, fwidth(dK2) * 1.5);
          float cracks = smoothstep(wK1, 0.0, abs(dK1)) * (0.03 / wK1) + 0.5 * smoothstep(wK2, 0.0, abs(dK2)) * (0.02 / wK2);
          crust = mix(crust, 1.0 - min(1.0, cracks) * 0.3, lane);
          // CINDER's lava lakes (its hot fields): mostly a dark crust of plates with glowing seams between and a few
          // open pools — warped, as the rivers' crust repeats every 444 m and across a lake it tiled into plaid.
          float lakeK = smoothstep(0.2, 2.0, vLakeD);
          if (lakeK > 0.0) {
            vec2 pw = p + (vec2(fbmT(p * 0.0006 + 1.0), fbmT(p * 0.0006 + 7.0)) - 0.5) * 1800.0;
            float plates = fbmT(pw * 0.0045 + 2.0) * 0.6 + fbmT(pw * 0.018 + vec2(uTime * 0.03, uTime * 0.01)) * 0.4;
            // (Thin seams: the noise sits near 0.5 so often that wide ones lit most of the lake.)
            float dS1 = fbmT(pw * 0.007 + 9.0) - 0.5, wS1 = max(0.01, fwidth(dS1) * 1.5), dS2 = fbmT(pw * 0.025 + 4.0) - 0.5, wS2 = max(0.006, fwidth(dS2) * 1.5);
            float seams = smoothstep(wS1, 0.0, abs(dS1)) * (0.01 / wS1) + 0.6 * smoothstep(wS2, 0.0, abs(dS2)) * (0.006 / wS2);
            float pool = smoothstep(0.68, 0.76, fbmT(pw * 0.0012 + 13.0));
            float crustL = clamp(smoothstep(0.28, 0.42, plates) - min(1.0, seams) * 0.9, 0.0, 1.0) * (1.0 - pool);
            crust = mix(crust, crustL, lakeK);
            fl = mix(fl, fbmT(pw * 0.0011 + vec2(uTime * 0.004, 0.0)), lakeK);
          }
          // (Near you always a dark crust with glowing seams, far off it still glows: a line leaving the worn corridor flew over
          //  raw lava, a saturated yellow ribbon filling the lower third — EJECTA's art critic, round 3. CINDER-wide.)
          { float nearC = 1.0 - smoothstep(150.0, 500.0, length(vW - cameraPosition));
            crust = mix(crust, 1.0 - min(1.0, cracks) * 0.3, nearC); lane = max(lane, nearC); }
          // (A ramp, banks to core: deep red where it cools at its edges, orange in its body, white-yellow where it runs
          //  hottest — one orange-yellow everywhere, the big flows clipped to a flat yellow sheet: the blind palette critic.)
          float coreK = smoothstep(0.62, 0.95, river) * (0.45 + 0.55 * fl);
          vec3 hot = mix(mix(vec3(1.5, 0.22, 0.035), vec3(3.4, 0.78, 0.1), smoothstep(0.3, 0.62, river)), vec3(5.2, 2.5, 0.75), coreK) * (1.0 - mix(mix(0.93, 0.97, lakeK), 0.985, lane) * crust);
          col = mix(col, hot, smoothstep(0.3, 0.72, river));
          col += vec3(0.5, 0.13, 0.03) * 0.5 * smoothstep(0.12, 0.32, river) * (1.0 - smoothstep(0.32, 0.72, river)) * (1.0 - lane);
        }
        #endif
        #if defined(SULPH) || defined(SU_FREE)
        // The acid lakes: milky water, green in the shallows going turquoise deep, lit through; a skin of ripples, the
        // sky in it at a grazing angle, the low sun glittering; steam-white along the shore.
        if (vSuD > -0.5 || suPool > 0.01) {
          // (The terraces' pools: a hand's depth of water — green, the light on it, the sky in it.)
          float wd = max(smoothstep(-0.3, 0.6, vSuD), suPool * 0.9), deep = smoothstep(1.0, 14.0, vSuD) * (1.0 - suPool);
          vec3 Vw = normalize(cameraPosition - vW);
          float fr = pow(1.0 - max(Vw.y, 0.0), 4.0);
          vec3 milk = mix(mix(vec3(0.5, 0.86, 0.38), vec3(0.16, 0.7, 0.66), deep), vec3(0.22, 0.68, 0.8), suPool);
          vec3 wc = milk * (SUN_COL * max(SUN_DIR.y, 0.0) * 0.8 + skyColor(vec3(0.0, 1.0, 0.0)) * 0.5 + 0.26);
          vec2 rp = vec2(fbmT(p * 0.03 + uTime * 0.02), fbmT(p * 0.03 + 5.0 - uTime * 0.02)) - 0.5;
          vec3 Rw = reflect(-Vw, normalize(vec3(rp.x * 0.08, 1.0, rp.y * 0.08)));
          // (The terraces' pools mirror less: at 0.55 they took the beige sky and read as khaki — the art critic.)
          wc = mix(wc, skyColor(vec3(Rw.x, abs(Rw.y), Rw.z)) * 0.8, fr * mix(0.55, 0.2, suPool));
          wc += SUN_COL * pow(max(dot(Rw, SUN_DIR), 0.0), 120.0) * 0.8;
          wc = mix(wc, vec3(0.86, 0.88, 0.84), (1.0 - smoothstep(0.0, 2.5, vSuD)) * 0.3 * (1.0 - suPool));
          col = mix(col, wc, wd);
        }
        #endif
        // Sand glints: a few grains in each patch catch the sun toward you (near the camera, in sun,
        // fading out with speed so they never strobe).
        float gd = (1.0 - smoothstep(30.0, 200.0, length(vW - cameraPosition))) * (1.0 - min(1.0, uSpeed * 1.2));
        if (gd > 0.0) {
          vec2 cell = floor(p * 4.0);
          vec3 gn = normalize(n + vec3(hash12(cell + 1.3) - 0.5, 0.0, hash12(cell + 7.1) - 0.5) * 1.4);
          float sp = pow(max(dot(reflect(-SUN_DIR, gn), normalize(cameraPosition - vW)), 0.0), 80.0);
          // (Kept under bloom's threshold mostly: at 4× they bloomed into blobs, not twinkles.)
          col += vec3(1.7, 1.5, 1.2) * sp * step(0.93, hash12(cell)) * gd * sun * 1.4;
        }

        // The craft's shadow, cast along the sun (fainter and wider the higher it flies).
        vec2 side = vec2(uFwd.y, -uFwd.x);
        vec2 ds = p - uShadow;
        // A delta-shaped soft shadow (nose +5.6 m, tail −4.2 m, 3.1 m half-span at the tail),
        // blurring and fading as the craft climbs.
        float spread = 1.0 + uShadowK * 0.05;
        float sa = dot(ds, uFwd) / spread, ss = abs(dot(ds, side)) / spread;
        float halfw = 3.1 * clamp((5.6 - sa) / 9.8, 0.0, 1.0);
        float soft = 0.9 + uShadowK * 0.08;
        float inside = (1.0 - smoothstep(halfw - soft, halfw + soft, ss)) * smoothstep(-4.2 - soft, -4.2 + soft, sa) * (1.0 - smoothstep(5.6 - soft, 5.6 + soft, sa));
        // (The painted-on shadow, now only a soft contact darkening: the shadow map draws the real one.)
        #ifdef BIOME_LAVA
        // (Not on molten rock: it shines by its own light — a shadow across it read as painted yellow ground, round 8's critic.)
        inside *= 1.0 - smoothstep(0.3, 0.72, river);
        #endif
        col *= 1.0 - (0.3 / (spread * spread)) * inside * (1.0 - uShOn * 0.7);
        vec2 dc = p - uCraft.xz;
        float near = exp(-uShadowK * 0.25);
        float hov = exp(-dot(dc, dc) / 22.0) * near;
        // (Light on the ground, so by its colour, and faint by day — added raw it was a warm brown blob under the craft on
        //  dark ground, round 4's art critic, three worlds; as the exhaust's light.)
        float HOV_K = mix(3.0, 1.1, DAYK);
        #ifdef EJECTA
        // ...and their rims glowing, the floor molten as it lands, cooling (light of their own: they light the dusk).
        // (In fissures through a black crust, not a lit plane.)
        float ejF = min(abs(fbmT(p * 0.035) - 0.5), abs(fbmT(p * 0.11 + 7.0) - 0.5) * 1.6);
        col += vec3(1.8, 0.45, 0.08) * ejC.y * mix(0.12, 1.0, smoothstep(0.06, 0.0, ejF));
        #endif
        #if defined(FLOOD) || defined(LOSTC) || defined(LC_FREE) || defined(FF_FREE)
        // FLASH FLOOD's water (terrain.ts floodLevel): brown, darker the deeper, the sky in it at a grazing angle, a sheet
        // drawn downstream and stirred by the rain; foam at its edge, the mud soaked dark just above it. (Drawn at the
        // ground's own height: a few metres of flood at a racer's distance show no parallax.)
        {
          // (vH: the ground's own height — vW.y carries each far ring's built-in drop, metres of false water past 1.5 km:
          //  the far valley looked drowned and the shoreline jumped at the ring's edge — the FLASH FLOOD critic.)
          // (The page's own water, and in MONSOON's open world LOST CITY's swamp and FLASH FLOOD's valley, each in its own
          //  frame: −1e9 off them. silt: FLASH FLOOD's brown floodwater, else the swamp's still dark water.)
          float lvl = -1e9;
          bool silt = false;
          #ifdef FLOOD
          lvl = floodLevelG(vW.z); silt = true;
          #endif
          #ifdef LOSTC
          lvl = max(lvl, lcSwampLevelG(vW.xz));
          #endif
          #ifdef LC_FREE
          lvl = max(lvl, lcSwampLevelG(lcLocalG(vW.xz)));
          #endif
          #ifdef FF_FREE
          { vec2 fl = ffLocalG(vW.xz); if (fl.x > -1e8) { float fv = ffLevelG(fl.y); if (fv > lvl) { lvl = fv; silt = true; } } }
          #endif
          float dep = lvl - vH;
          if (dep > -0.6) {
            vec3 Vf = normalize(cameraPosition - vW);
            float dist = length(vW - cameraPosition);
            // (The fine ripples and rain rings only within ~80 m: further out they read as asphalt grain.)
            float nearK = 1.0 - smoothstep(40.0, 80.0, dist);
            // (1:2, not 1:6: streaked along the flow, in perspective the ripples were radial lines once the reflection was strong.)
            vec2 fq = silt ? p * vec2(0.6, 0.3) + vec2(0.0, -uTime * 7.0) : p * 0.5;
            vec2 rr = (vec2(vnoise(fq), vnoise(fq + vec2(4.1, 2.7))) - 0.5) * nearK;
            vec3 nf = normalize(vec3(rr.x * 0.1, 1.0, rr.y * 0.1));
            vec3 Rf = reflect(-Vf, nf);
            float frf = pow(1.0 - max(dot(Vf, nf), 0.0), 5.0);
            // Low reflections by direction: along the valley the haze (a pale sheen), only toward its sides the dark walls.
            float sideR = abs(Rf.x) / (abs(Rf.x) + abs(Rf.z) + 1e-3);
            vec3 skyR = skyColor(vec3(Rf.x, abs(Rf.y), Rf.z));
            vec3 wallR = vec3(0.03, 0.045, 0.03) * (0.6 + 0.4 * DAYK);
            vec3 refl = mix(mix(skyR * 0.85, wallR, smoothstep(0.45, 0.85, sideR)), skyR * 0.75, smoothstep(0.02, 0.16, Rf.y));
            vec3 water;
            if (silt) {
            // FLASH FLOOD: silt-laden water — ochre-brown and lighter than the soaked bank (it read as wet asphalt, the same
            // value as the floor and green-grey far off), streaked along the flow, darker only where deep; the reflection
            // tinted by the silt and capped (most of it had been the near-black wall).
            // (Streaks ≤ 1:4 and their contrast gone past ~300–900 m: stretched 1:6–1:12 at a grazing angle they terraced and
            //  mip-smeared into a bow-tie at the frame's focus — round 2.)
            float farF = 1.0 - smoothstep(300.0, 900.0, dist);
            float silt = 0.82 + 0.36 * mix(0.5, fbmT(vec2(p.x * 0.02, p.y * 0.006) + vec2(0.0, -uTime * 0.02)), farF);
            vec3 mud = vec3(0.27, 0.17, 0.08) * silt * mix(1.0, 0.72, smoothstep(0.5, 3.0, dep)) * mix(0.25, 1.0, DAYK);
            // (The reflection barely tinted: tinted by the silt, far water was the same tan as the mud — a dirt road; the
            //  sky's grey sheen far off against the brown near is what says water.)
            // (The mirror where it reaches, shimmering with the ripples; and more of it at a grazing angle — the far third goes
            //  silver-grey while the near water stays brown: a flooded plain.)
            #ifdef FLOOD
            refl = floodRefl(vW, refl, rr * 0.03);
            #endif
            water = mix(mud, refl * vec3(1.0, 0.94, 0.86), 0.08 + frf * mix(0.3, 0.75, smoothstep(40.0, 220.0, dist)));
            // Sheen: long slicks of the sky along the flow (water, not a mud flat: flat ochre read as sand late on).
            float sheen = smoothstep(0.55, 0.8, fbmT(vec2(p.x * 0.03, p.y * 0.0075) + vec2(0.0, -uTime * 0.04))) * farF;
            water = mix(water, skyR * 0.8, sheen * 0.32 * (0.3 + 0.7 * frf));
            // Scum streaks drawn out along the flow (1:10, tens of metres), drifting downstream.
            float scum = smoothstep(0.62, 0.72, fbmT(vec2(p.x * 0.05, p.y * 0.0125) + vec2(0.0, -uTime * 0.05))) * farF;
            water = mix(water, mud * 1.5, scum * 0.15 * smoothstep(0.15, 0.4, dep));
            } else {
            // LOST CITY's swamp: still, peaty and dark, the sky and the forest in it — the reflection capped and dimmed (at
            // 85% of the sky it was the fog's own grey: a flat plain, not water).
            water = mix(vec3(0.03, 0.035, 0.025) * mix(0.3, 1.0, DAYK), refl * 0.7, 0.15 + 0.4 * frf);
            }
            // (The waterline wanders a little — ±5 cm of depth, a few metres on the floor's gentle slope: drawn from the
            //  ground's height as each vertex has it, it followed the mesh's triangles, straight runs and steps, 'a hard
            //  stair-stepped seam in the water', round 8's critic.)
            float depE = dep + ((vnoise(p * 0.35) - 0.5) * 0.08 + (vnoise(p * 1.3 + 3.0) - 0.5) * 0.03) * uShoreJ;
            // The mud soaked dark just above the waterline (gentler: dark mud against dark water lost the edge).
            col *= 1.0 - 0.2 * smoothstep(-0.6, 0.0, depE) * (1.0 - step(0.0, depE));
            // (Shallow, the ground shows through it.)
            col = mix(col, water, smoothstep(0.0, 0.06, depE) * (0.6 + 0.4 * smoothstep(0.05, 0.9, dep)));
            // On the minimap: the water flat brown, its edge a line, the dry ground just above it green — the dry
            // line's switch to the other bank seen seconds before you are on it.
            if (uMapView > 0.5) {
              float edgeW = max(0.08, fwidth(dep) * 1.5);
              col = mix(col, vec3(0.42, 0.26, 0.11), smoothstep(0.0, 0.05, dep));
              col = mix(col, vec3(0.16, 0.5, 0.2), (1.0 - smoothstep(0.0, edgeW * 4.0, -dep)) * step(dep, 0.0));
              col = mix(col, vec3(0.85, 0.8, 0.65), (1.0 - smoothstep(0.0, edgeW, abs(dep))));
            }
            // The crafts' wakes: a V of foam behind each, a churned paler trail down its middle (the rivals' ribbons
            // read as road paint over the water; these say who is in it, and where).
            {
              float trailK;
              float wk = wakeFoam(p, trailK);
              float wl = 0.55 + 0.45 * vnoise(p * vec2(0.25, 0.08) + uTime * 0.6);
              float wet = smoothstep(0.0, 0.1, dep);
              // (Soft: at 0.8 your own wake fanned out under the camera as bright white rays.)
              col = mix(col, col * 1.25 + vec3(0.04, 0.036, 0.028) * mix(0.3, 1.0, DAYK), trailK * 0.35 * wet);
              col = mix(col, vec3(0.7, 0.67, 0.58) * mix(0.3, 1.0, DAYK), wk * wl * 0.45 * wet);
            }
            if (silt) {
            // Foam at the edge: a lacy band ~6–10 m wide on the floor's 1.5% (≥ 2 px out to ~1.5 km: widened by the
            // pixel's own depth span), stretched along the flow; a fainter second line ~20 m out. Mixed in, not added
            // (+0.15 grey vanished in every frame).
            float fwD = fwidth(dep);
            // (Soft and broken, near-isotropic lace, gone by ~500 m, and no second line: the dashed white edge and foam2's
            //  contour across the floor's bumps read as road markings — the art critic, round 2.)
            float lace = smoothstep(0.3, 0.75, fbmT(p * 0.06 + vec2(0.0, -uTime * 0.25)));
            float w1 = max(0.07, fwD * 1.6);
            float foam = smoothstep(0.0, 0.02, dep) * (1.0 - smoothstep(w1 * 0.6, w1, dep)) * lace * (1.0 - smoothstep(250.0, 500.0, dist));
            col = mix(col, vec3(0.6, 0.57, 0.48) * mix(0.3, 1.0, DAYK), clamp(foam * 0.45, 0.0, 1.0));
            } else {
            col += vec3(0.42, 0.44, 0.42) * smoothstep(0.0, 0.04, dep) * (1.0 - smoothstep(0.04, 0.3, dep)) * (0.5 + 0.5 * vnoise(p * 0.35 + uTime * 1.5)) * 0.35 * nearK;
            }
          }
        }
        #endif
        #ifdef STORM
        // THUNDERHEAD: the lightning lights the forest floor with the sky; between the flashes only the headlights do —
        // a long beam ahead of the craft widening with distance (YAKOU's pool, reaching further: at Mach 6 a 250 m pool
        // was a tenth of a second of warning).
        // (The dark mud and litter need it strong: a flash shows the whole floor, blue-white, for a breath.)
        col += alb * flashLight(n) * 3.2 + flashLight(n) * 0.02;
        // (The burning trees light the forest floor round them — seen from kilometres off in the dark.)
        col += (alb + 0.03) * fireLight(vW) * 1.6;
        {
          // (A beam, not a floodlight: twice as wide as this, the lower frame read as lit sand.)
          float fwdD = dot(dc, uFwd), latD = dot(dc, vec2(uFwd.y, -uFwd.x)), sw = 6.0 + 0.11 * max(fwdD, 0.0);
          float head = smoothstep(-6.0, 14.0, fwdD) * exp(-max(fwdD, 0.0) / 420.0) * exp(-latD * latD / (2.0 * sw * sw)) * smoothstep(80.0, 10.0, uCraft.y - vW.y);
          // (Cool and strong — at 1.5× on the black mud the beam didn't show at all, only the warm glow behind you.)
          col += (alb * 4.5 + 0.01) * vec3(0.82, 0.9, 1.0) * head;
        }
        #endif
        // The hover's glow on the ground: the thrusters' own warm light, on every world. (A cold blue on the ice and
        // a teal on VERDANT and MONSOON read as a stain on the mud and the snow — the art critic, the user's pick.)
        #if defined(BLACKI)
        // (BLACK ICE: night and a mirror — the craft's own reflection carries the flame; at 0.26 the pool was five times the
        //  ice beside it, a floodlit carpet under the Mach digits — the art critic, round 3.)
        col += (alb * HOV_K + 0.01) * vec3(1.0, 0.5, 0.2) * hov * 0.04;
        #elif defined(BIOME_ICE)
        col += (alb * HOV_K + 0.01) * vec3(1.0, 0.5, 0.2) * hov * 0.26;
        #elif defined(STORM)
        // (A third at night: full, it was an orange campfire under and behind you that read as sand.)
        col += (alb * HOV_K + 0.01) * vec3(1.0, 0.5, 0.2) * hov * 0.11;
        #else
        col += (alb * HOV_K + 0.01) * vec3(1.0, 0.5, 0.2) * hov * 0.32;
        #endif
        float ba = dot(dc, uFwd);
        float sd = dot(dc, side) / 3.5;
        // (x·x, never pow(x, 2.0): pow of a negative is NaN in GLSL — black pixels around the craft.)
        // (exp(min(ba, 0)): ahead of the craft ba runs to kilometres, exp overflowed to infinity, and
        //  infinity × 0 is NaN — a black line on the ground straight ahead, a "post" on the horizon.)
        float behind = exp(-sd * sd) * (1.0 - smoothstep(-4.0, 0.0, ba)) * exp(min(ba, 0.0) / 26.0) * near;
        // (Gone with the speed: parked after RE-ENTRY's roll-out, the rest camera found a 250 px orange streak behind the craft.)
        // (In the flame's own colour — the user: "have thruster actually give off light in the same color as it is";
        //  amber is the old orange exactly.)
        // (Light, so lit by the ground's own colour, and a lamp in daylight is a glimmer: added raw, by day it painted VERDANT's
        //  grass a mustard cone behind you — round 3's art critic. By night as strong as it was, on its albedo.)
        col += (alb * mix(3.0, 1.1, DAYK) + 0.01) * uEngCol * behind * (0.1 + 0.6 * uBoost) * smoothstep(0.0, 0.08, uSpeed)${BLACKI ? ' * 0.15 * exp(-sd * sd * 2.0)' : ''};
        // The ground within ~200 m streaked along your travel by speed — what motion blur makes of it (at Mach 10 the
        // near ground mip-blurred to a still smooth plane, no flow to read). (Trials 2026-12-10, kept by the user.)
        // (Only near — within ~140 m, where a streak is many pixels wide — and its change along the way stretched to ~800 m:
        //  out to 220 m the fine streaks averaged away and their 250 m change along the way was left, drawn as hard-edged
        //  bands across the ground — CLOUD FOREST's "fog blocks": the art critic, round 3. No fwidth fade: per 2×2 quad,
        //  on a grazing slope it drew blocks of its own.)
        { float dC = length(vW.xz - cameraPosition.xz); vec2 sdv = vec2(-uFwd.y, uFwd.x); float acr = dot(p, sdv) * 0.35;
          float nk = (1.0 - smoothstep(30.0, 140.0, dC)) * uSpeed;
          float stk = fbmT(vec2(acr, dot(p, uFwd) * 0.0012));
          col *= 1.0 + (stk - 0.5) * 0.38 * nk; }

        col = applyFog(col, vW);
        // Climbing: over the outer part of the flat world the ground turns into exactly what the space
        // pass draws behind it along this ray — so where it dissolves, both sides are the same pixels.
        if (uWorldFade.x > 0.0) {
          float rr = length(vW.xz - cameraPosition.xz);
          float k = smoothstep(uWorldFade.x * 0.35, uWorldFade.x * 0.85, rr);
          #ifdef REENTRY
          // (From high up the planet's own cloud shell, 2.6 km up, lies over the world too: where it is cloudy the pixel is the
          //  space pass's — the world arrived under a dive as a clear red disc, a hole in the clouds round it (the art critic).
          //  The deck takes over through 8.5–6.5 km, the same band: one cloud look at a time.)
          if (cameraPosition.y > 6500.0 && k < 0.998) {
            float tc = (cameraPosition.y - 2600.0) / max(1.0, cameraPosition.y - vW.y);
            k = max(k, cloudAt(mix(cameraPosition.xz, vW.xz, tc)) * 0.95 * smoothstep(6500.0, 8500.0, cameraPosition.y));
          }
          #endif
          if (k > 0.002) col = mix(col, spacePixel(normalize(vW - cameraPosition)), k);
        }
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
  // (YAKOU's street: switched to its LOW build with the rest of the ground — World.setTerrainLow.)
  if (CITY) CITY_GROUND_MATS.push(mat)
  GROUND_MATS.push(mat)
  return mat
}

// ───────────────────────────── pebbles (shader-wrapped) ─────────────────────────────

function pebbles(count: number, tile: number): THREE.InstancedMesh {
  const geo = new THREE.IcosahedronGeometry(1, 0)
  const p = geo.attributes.position as THREE.BufferAttribute
  const r = rng(77)
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.8 + r() * 0.5), p.getY(i) * (0.55 + r() * 0.3), p.getZ(i) * (0.8 + r() * 0.5))
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTile: { value: tile }, ...MOUND_U, ...WORLD_FADE },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      uniform float uTile;
      varying vec3 vW;
      varying float vTint;
      void main() {
        vec3 o = instanceMatrix[3].xyz;
        o.xz += uTile * floor((cameraPosition.xz - o.xz) / uTile + 0.5);
        mat3 m = mat3(instanceMatrix);
        float s = length(m[0]);
        // Shrink into the sand with distance: sub-pixel rocks only shimmer.
        float k = 1.0 - smoothstep(220.0, 520.0, length(o.xz - cameraPosition.xz));
        // (Past 520 m: gone — and no terrain lookup, the costly part, for the ~60% of the tile that is. On a weak
        //  GPU the pebbles were an eighth of the frame.)
        if (k <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vW = vec3(0.0); vTint = 0.0; return; }
        o.y = groundH(o.xz) - 0.2 * s - (1.0 - k) * s;
        #if defined(SULPH) || defined(SU_FREE)
        // (Not on SULPHUR SPRINGS' acid lakes: they floated on the water.)
        if (gSuDepth > -0.3) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vW = vec3(0.0); vTint = 0.0; return; }
        #endif
        vec3 w = o + m * position * max(k, 0.001);
        vW = w;
        vTint = hash12(instanceMatrix[3].xz);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      varying vec3 vW;
      varying float vTint;
      void main() {
        if (worldCut(vW, gl_FragCoord.xy)) discard;
        vec3 cr = cross(dFdx(vW), dFdy(vW));
        vec3 n = dot(cr, cr) > 1e-12 ? normalize(cr) : vec3(0.0, 1.0, 0.0);
        if (n.y < 0.0) n = -n;
        vec3 alb = mix(vec3(0.3, 0.07, 0.03), vec3(0.55, 0.28, 0.14), vTint);
        #ifdef BIOME_ICE
        alb = mix(vec3(0.42, 0.48, 0.6), vec3(0.75, 0.82, 0.94), vTint);
        #endif
        #ifdef BIOME_FOREST
        alb = mix(vec3(0.3, 0.3, 0.28), vec3(0.55, 0.54, 0.5), vTint);
        #endif
        #ifdef BIOME_JUNGLE
        alb = mix(vec3(0.08, 0.11, 0.06), vec3(0.2, 0.22, 0.14), vTint); // (mossy stones, leaf litter)
        #endif
        #ifdef BIOME_LAVA
        alb = mix(vec3(0.05, 0.045, 0.045), vec3(0.2, 0.17, 0.16), vTint);
        #endif
        float sun = max(dot(n, SUN_DIR), 0.0) * SUNK;
        // (The sky's light over the half of it a stone sees — the zenith and the horizon both — and the ground's own fills: by
        //  the zenith alone, under FROSTLINE's near-black twilight zenith every stone facing up went pure black on the lilac
        //  snow, "unlit black flakes" — round 3's art critic.)
        vec3 skyL = 0.5 * (skyColor(n) + skyColor(normalize(vec3(n.x, 0.15, n.z) + vec3(1e-4, 0.0, 0.0))));
        #ifdef BIOME_ICE
        // (Ice chunks in snow: lit as the snow is, by the whole sky — darker than it they read as holes.)
        float skyK = 1.5;
        #else
        float skyK = 0.35 + 0.65 * (1.0 - SUNK);
        #endif
        vec3 col = alb * (SUN_COL * sun + skyL * skyK + ${FILL_GROUND} * 0.2 * mix(0.2, 1.0, DAYK) + MOONFILL * (0.6 + 0.4 * n.y));
        gl_FragColor = vec4(applyFog(col, vW), 1.0);
      }`,
  })
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const v = new THREE.Vector3()
  const s = new THREE.Vector3()
  for (let i = 0; i < count; i++) {
    v.set(r() * tile, 0, r() * tile)
    const k = 0.2 + Math.pow(r(), 3) * 0.8
    s.set(k, k, k)
    q.setFromEuler(e.set(r() * 0.5, r() * 6.28, r() * 0.5))
    mesh.setMatrixAt(i, m.compose(v, q, s))
  }
  mesh.frustumCulled = false
  return mesh
}

/**
 * MONSOON's canopy: a carpet of tree crowns over every bit of ground off the course — domes of leaves
 * from the ground up (no trunks to see), each a cluster of lumps, tiled round the camera like the
 * pebbles. Off the course corridor (the track texture's blue) and out of the rivers; sunk into the
 * ground toward the tile's edge so the wrap never pops. The stands, emergents and karst towers rise
 * out of it.
 */
function canopy(count: number, tile: number, shared: GroundUniforms, wind: { value: number }): THREE.InstancedMesh {
  const r = rng(91)
  // One crown: seven lumps — a broad spreading base and a domed top (a few trunks carry wide crowns). (The same
  // random sequence for both shapes: LOW's lumps are octahedra — 168 vertices, not 420; their normals point out
  // from each lump's centre either way, so the mass shades as round. MONSOON's canopy was 0.9 M vertices a frame.)
  const lumps: [number, number, number, number, number][] = []
  for (let k = 0; k < 7; k++) {
    const ring = k >= 1 && k <= 5
    const a = (k / 5) * 6.28 + r() * 0.5, d = ring ? 0.55 + r() * 0.2 : 0
    const sc = k === 0 ? 0.7 : ring ? 0.45 + r() * 0.12 : 0.5
    lumps.push([sc, ring ? 0.6 : 0.8, Math.cos(a) * d, k === 0 ? 0.1 : ring ? 0.0 + r() * 0.15 : 0.45, Math.sin(a) * d])
  }
  const crown = (oct: boolean): THREE.BufferGeometry => {
    const parts: THREE.BufferGeometry[] = []
    for (const [sc, sy, x, y, z] of lumps) {
      // (LOW's octahedra flatter and wider: as tall as the icosahedra they read as diamonds — a pointed, coniferous
      //  canopy, not MONSOON's broad round crowns.)
      const g = oct ? new THREE.OctahedronGeometry(1, 0) : new THREE.IcosahedronGeometry(1, 0)
      if (oct) g.scale(1.25, 0.72, 1.25).rotateY(0.785)
      g.scale(sc, sc * sy, sc)
      g.translate(x, y, z)
      parts.push(g.toNonIndexed())
    }
    const geo = new THREE.BufferGeometry()
    const pos: number[] = [], nrm: number[] = []
    // Each lump's normals point out from its own centre (a soft round mass, not crystal facets).
    for (let k = 0; k < parts.length; k++) {
      const pa = parts[k].attributes.position.array as Float32Array
      let cx = 0, cy = 0, cz = 0
      for (let i = 0; i < pa.length; i += 3) { cx += pa[i]; cy += pa[i + 1]; cz += pa[i + 2] }
      const nv = pa.length / 3; cx /= nv; cy /= nv; cz /= nv
      for (let i = 0; i < pa.length; i += 3) {
        pos.push(pa[i], pa[i + 1], pa[i + 2])
        const dx = pa[i] - cx, dy = pa[i + 1] - cy, dz = pa[i + 2] - cz, l = Math.hypot(dx, dy, dz) || 1
        nrm.push(dx / l, dy / l, dz / l)
      }
    }
    const trunkFlag: number[] = new Array(pos.length / 3).fill(0)
    // The trunk: a thin column, y 0…1 (the shader stretches it from the ground to the crown's base).
    {
      const t = new THREE.CylinderGeometry(0.7, 1, 1, 6, 1, true).toNonIndexed()
      t.translate(0, 0.5, 0)
      const ta = t.attributes.position.array as Float32Array, tn = t.attributes.normal.array as Float32Array
      for (let i = 0; i < ta.length; i++) { pos.push(ta[i]); nrm.push(tn[i]) }
      for (let i = 0; i < ta.length / 3; i++) trunkFlag.push(1)
    }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
    geo.setAttribute('aTrunk', new THREE.Float32BufferAttribute(trunkFlag, 1))
    return geo
  }
  // The Sculta crown (art/env/sculta/canopy.mjs): the same seven lumps merged into one shell (no faces buried inside one
  // another), welded — each vertex shaded once, where the old crown's 420 (LOW 168) were each their own — and each vertex
  // given its own lump's round normal, as the old lumps had. With the same trunk, welded too.
  // The clustered crown's own lumps (crown2, art/env/sculta/canopy.mjs, PRINT=1): an irregular cluster — the seven above
  // (the fallback crown's and CLOUD FOREST's, and the placements' seeded sequence) were an even ring under a cap: 'stacked
  // pagoda discs'. (CLOUD FOREST keeps those: squat and wide in its cloud, the cluster went to 'boxy hedge blocks'.)
  const ENV_LUMPS: [number, number, number, number, number][] = [[0.66,0.85,0,0.05,0],[0.3634,0.9266,-0.3461,0.1875,0.6571],[0.5567,0.7184,-0.4602,0.064,0.0498],[0.3611,0.7887,-0.404,-0.0212,-0.7137],[0.3322,0.6691,0.1178,0.131,-0.5507],[0.464,0.8803,0.701,-0.1104,-0.2578],[0.3947,0.6718,0.3621,0.0013,0.208],[0.5434,0.9351,-0.0245,-0.0104,0.6433],[0.4399,0.8,0.3639,0.4543,0.0643],[0.4471,0.8,-0.0328,0.4434,-0.2042],[0.462,0.7,0.0261,-0.22,0.0939]]
  const sculpted = (name: string, LUMPS: [number, number, number, number, number][], low = false): THREE.BufferGeometry | null => {
    const p = envProp(name)
    if (!p) return null
    const raw = new THREE.BufferGeometry()
    raw.setAttribute('position', new THREE.BufferAttribute(p.pos.slice(), 3))
    const c = mergeVertices(raw, 1e-4), P = c.attributes.position as THREE.BufferAttribute, cn = new Float32Array(P.count * 3)
    for (let i = 0; i < P.count; i++) {
      const x = P.getX(i), y = P.getY(i), z = P.getZ(i)
      // (Its lump: the one whose surface it lies nearest; the normal, that ellipsoid's gradient there.)
      let best = Infinity, nx = 0, ny = 1, nz = 0
      for (const [sc, sy, lx, ly, lz] of LUMPS) {
        const ex = (x - lx) / sc, ey = (y - ly) / (sc * sy), ez = (z - lz) / sc, e = Math.abs(Math.sqrt(ex * ex + ey * ey + ez * ez) - 1)
        if (e < best) { best = e; nx = ex / sc; ny = ey / (sc * sy); nz = ez / sc }
      }
      const l = Math.hypot(nx, ny, nz) || 1
      cn[i * 3] = nx / l; cn[i * 3 + 1] = ny / l; cn[i * 3 + 2] = nz / l
    }
    // (Its rings packed toward the foot for the buttress flare the vertex shader gives it — one ring top and bottom, the
    //  trunks were 'bare poles', the blind critic. Four on HIGH, two on LOW, packed harder: eight added ~4M triangles a
    //  LOW frame across the passes.)
    const t = new THREE.CylinderGeometry(0.7, 1, 1, 6, low ? 2 : 4, true).translate(0, 0.5, 0)
    { const tp0 = t.attributes.position as THREE.BufferAttribute; for (let i = 0; i < tp0.count; i++) tp0.setY(i, tp0.getY(i) ** (low ? 3 : 2)) }
    const cp = P.array as Float32Array, tp = t.attributes.position.array as Float32Array, tn = t.attributes.normal.array as Float32Array
    const nc = P.count, nt = tp.length / 3
    const geo = new THREE.BufferGeometry()
    const pos = new Float32Array((nc + nt) * 3), nrm = new Float32Array((nc + nt) * 3), trunk = new Float32Array(nc + nt)
    pos.set(cp, 0); pos.set(tp, nc * 3); nrm.set(cn, 0); nrm.set(tn, nc * 3); trunk.fill(1, nc)
    const ci = Array.from(c.index!.array as ArrayLike<number>), ti = Array.from(t.index!.array as ArrayLike<number>, (v) => v + nc)
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3))
    geo.setAttribute('aTrunk', new THREE.BufferAttribute(trunk, 1))
    geo.setIndex(ci.concat(ti))
    return geo
  }
  const oldFull = crown(false), oldLow = crown(true), newFull = CFOREST ? sculpted('crown_hi', lumps) : sculpted('crown2_hi', ENV_LUMPS), newLow = CFOREST ? sculpted('crown_lo', lumps, true) : sculpted('crown2_lo', ENV_LUMPS, true)
  const env = !!(newFull && newLow)
  const geo = env && ENV_ON.on ? newFull! : oldFull
  const mat = new THREE.ShaderMaterial({
    uniforms: { uPhClr: { value: PHOTO_CLEAR.seg }, uPhClrR: { value: PHOTO_CLEAR.r }, uTile: { value: tile }, tTrack: shared.tTrack, uTrackBox: shared.uTrackBox, uTrackOn: shared.uTrackOn, uWind: wind, uLeaf: { value: 1 }, ...MOUND_U, ...WORLD_FADE },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      uniform float uTile;
      uniform sampler2D tTrack;
      uniform vec4 uTrackBox;
      uniform float uTrackOn;
      uniform float uWind;
      uniform vec4 uPhClr[4]; uniform vec4 uPhClrR;
      // (The photo finish's clear ground — lod.ts PHOTO_CLEAR: WHITEWATER's trees filled a head-on half.)
      float canClear(vec2 p) {
        if (max(max(uPhClrR.x, uPhClrR.y), max(uPhClrR.z, uPhClrR.w)) <= 0.0) return 1.0;
        float k = 1.0;
        for (int i = 0; i < 4; i++) {
          float r = uPhClrR[i];
          if (r <= 0.0) continue;
          vec2 a = uPhClr[i].xy, ab = uPhClr[i].zw - a;
          float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-3), 0.0, 1.0);
          k *= step(r + 12.0, length(p - a - ab * t));
        }
        return k;
      }
      attribute float aTrunk;
      varying vec3 vW;
      varying vec3 vNw;
      varying float vTint;
      varying float vUp;
      varying float vTrunk;
      #ifdef CAN_TEX
      uniform highp sampler2D tCanP;
      #endif
      attribute float aCanI;
      void main() {
        #ifdef CAN_TEX
        // Placed once this frame (World.placeCanopy): where the crown stands, the ground under it (already sunk
        // when it is being dropped out), how much of it is kept. Out of reach: nothing at all.
        // (Its own texel: aCanI, the crown's index — the frame draws only the crowns in view, packed: World.cullCanopy.)
        int ci = int(aCanI + 0.5);
        vec4 P = texelFetch(tCanP, ivec2(ci % 64, ci / 64), 0);
        float k = P.w * canClear(P.xz);
        if (k <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vW = vec3(0.0); vNw = vec3(0.0, 1.0, 0.0); vTint = 0.0; vUp = 0.0; vTrunk = 0.0; return; }
        vec3 o = vec3(P.x, 0.0, P.z);
        mat3 m = mat3(instanceMatrix);
        float h = length(m[1]);
        float lift = 48.0 + 26.0 * hash12(instanceMatrix[3].xz + 3.7);
        float g = P.y;
        #else
        vec3 o = instanceMatrix[3].xyz;
        o.xz += uTile * floor((cameraPosition.xz - o.xz) / uTile + 0.5);
        mat3 m = mat3(instanceMatrix);
        float k = (1.0 - smoothstep(uTile * 0.36, uTile * 0.48, length(o.xz - cameraPosition.xz))) * canClear(o.xz);
        // Off the racing line (the wear's second band, ~±200 m: the trees crowd the gates) and out of
        // the rivers.
        vec2 tuv = (o.xz - uTrackBox.xy) / uTrackBox.zw;
        float road = (uTrackOn > 0.01 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) ? texture2D(tTrack, tuv).r : 0.0;
        k *= 1.0 - smoothstep(0.16, 0.3, road);
        #ifdef STORM
        // (THUNDERHEAD: none in the corridor, its gates' width and 60 m each side — the trees are drawn, not solid, and from
        //  ~200 m off the line, inside the 340 m gates, a wide line flew through their trunks: "going through trees" — the user,
        //  2026-12-11. What stands in the corridor is solid: the storm trees.)
        { float cor = (uTrackOn > 0.01 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) ? texture2D(tTrack, tuv).b : 0.0;
          k *= 1.0 - smoothstep(0.3, 0.6, cor); }
        #endif
        #ifdef LOSTC
        k *= lcClear(o.xz) * (lcInSwampG(o.xz) ? 0.0 : 1.0) * (1.0 - smoothstep(0.3, 0.6, lcPaveG(o.xz)));
        #endif
        #ifdef LC_FREE
        { vec2 lq = lcLocalG(o.xz); if (lq.x > -1e8) k *= lcClear(o.xz) * (lcInSwampG(lq) ? 0.0 : 1.0) * (1.0 - smoothstep(0.3, 0.6, lcPaveG(lq))); }
        #endif
        #ifdef FF_FREE
        // (FLASH FLOOD's valley in MONSOON's open world: its floor open to the forest walls, ±~700 m — docs/FREE-PLACES.md.)
        { vec2 fl = ffLocalG(o.xz); if (fl.x > -1e8) k *= 1.0 - (1.0 - smoothstep(640.0, 760.0, abs(fl.x - ffValleyXG(fl.y)))) * smoothstep(-30000.0, -15000.0, fl.y) * (1.0 - smoothstep(118000.0, 133000.0, fl.y)); }
        #endif
        #ifdef CFOREST
        k *= 1.0 - cfClearG(o.xz);
        #endif
        k *= 1.0 - smoothstep(0.08, 0.3, riverAt(o.xz));
        // (Nor in VERDANT's lakes, nor on their wet shore: the depth the height call leaves.)
        float g0 = groundH(o.xz);
        k *= 1.0 - smoothstep(-1.5, 0.0, gLakeDepth);
        float h = length(m[1]);
        // Tall trees: an open forest — few trunks, each holding a huge crown 48-74 m above the floor (you see in under it).
        float lift = 48.0 + 26.0 * hash12(instanceMatrix[3].xz + 3.7);
        float g = g0 - (1.0 - k) * (lift + h * 1.5);
        #endif
        #ifndef CFOREST
        // (One in ten an emergent, on both placements: its crown ~40 m over the rest and a fifth wider — all at one height they
        //  were a level ceiling — 'every tree the same height, no tall trees rising above the canopy', the blind critic.)
        if (hash12(instanceMatrix[3].xz + 41.7) < 0.1) { lift += 40.0; m *= 1.2; h *= 1.2; }
        #endif
        #if defined(CFOREST) || defined(CF_FREE)
        // CLOUD FOREST: the forest dwarfs as the ridge climbs — an elfin forest up in the cloud (half the height by 1 km).
        // (And none past the cloud's top — the treeline: over it the flanks are bare and the cloud sea shows below; the
        //  crowns there hid everything under the horizon.)
        // In the cloud the crowns come down to a few metres over the floor — squat, wide, the trunks leaning and forked
        // — so they loom at you out of the white (at 24–52 m up they passed overhead unseen — the art critic). At the
        // treeline thinned, each tree whole or gone (crowns shrinking on full trunks read as posts).
        float cfEl = 1.0;
        vec2 cfLean = vec2(0.0);
        {
          // (In MONSOON's open world, only in CLOUD FOREST's region — its own frame for the ridge's clearing and the col:
          //  docs/FREE-PLACES.md. On its own page cfW is 1, cfO the tree's place.)
          #ifdef CF_FREE
          vec2 cfO = cfLocalG(o.xz);
          float cfW = uCfFree > 0.5 && cfO.x > -1e8 ? 1.0 : 0.0;
          k *= 1.0 - cfClearG(cfO) * cfW;
          #else
          vec2 cfO = o.xz;
          float cfW = 1.0;
          #endif
          float el = mix(1.0, (1.0 - 0.5 * smoothstep(250.0, ${CF.ceil.toFixed(1)}, g)) * (1.0 - smoothstep(${(CF.ceil - 20).toFixed(1)}, ${(CF.ceil + 90).toFixed(1)}, g)), cfW);
          float inC = smoothstep(${(CF.base - 150).toFixed(1)}, ${(CF.base + 100).toFixed(1)}, g) * cfW;
          lift *= el * mix(1.0, 0.22, inC); h *= el; m *= el; m[0] *= mix(1.0, 1.35, inC); m[2] *= mix(1.0, 1.35, inC);
          k *= mix(1.0, step(0.3, el) * step(hash12(instanceMatrix[3].xz + 5.3), el * 1.6), cfW);
          float la = hash12(instanceMatrix[3].xz + 2.2) * 6.2832;
          cfLean = vec2(cos(la), sin(la)) * mix(0.18, 0.45, hash12(instanceMatrix[3].xz + 8.4)) * inC;
          cfEl = el;
          // (Out of the cloud, no tree standing in the sea with its crown at the sea's top: dark crowns poked through the
          //  white as beetles, the darkest thing at THE BREAK — the art critic, round 4. On the shore over it they stay.)
          float sTop = ${CF.ceil.toFixed(1)} - 60.0 * cfDropK(cfO.y), cTop = g + lift + h * 1.1;
          k *= 1.0 - smoothstep(sTop - 25.0, sTop - 10.0, cTop) * (1.0 - smoothstep(sTop - 5.0, sTop + 10.0, g)) * smoothstep(cfCeil() - 80.0, cfCeil() + 20.0, cameraPosition.y) * cfW;
        }
        #endif
        o.y = g + lift + h * 0.55;
        vec3 lp = position;
        vec3 w;
        vTrunk = aTrunk;
        if (aTrunk > 0.5) {
          // Stretched from the floor to inside the crown; a fixed girth (not the crown's scale).
          float tr = 2.4 + 1.8 * hash12(instanceMatrix[3].xz + 9.1);
          #if defined(CFOREST) || defined(CF_FREE)
          tr *= max(cfEl, 0.45);
          #endif
          #ifndef CFOREST
          // A buttressed foot (flared over its first few metres) and a gentle bend of its own — straight, even poles read as
          // 'crowns on bare poles', the blind critic. (CLOUD FOREST's lean and fork are its own.)
          // (Each its own: the flares were 'all the same smooth bell'.)
          tr *= 1.0 + mix(0.8, 2.0, hash12(instanceMatrix[3].xz + 59.3)) * exp(-lp.y * mix(18.0, 34.0, hash12(instanceMatrix[3].xz + 61.7)));
          #endif
          w = vec3(o.x + lp.x * tr * k, g + lp.y * (lift + h * 0.5), o.z + lp.z * tr * k);
          #ifndef CFOREST
          { float ba = hash12(instanceMatrix[3].xz + 47.1) * 6.2832; w.xz += vec2(cos(ba), sin(ba)) * (2.0 + 3.0 * hash12(instanceMatrix[3].xz + 53.9)) * sin(lp.y * 3.1416) * k; }
          #endif
        } else {
          #ifndef CFOREST
          // Each crown its own shape: a lobed, sometimes oval outline, flat to domed, a little tilted — one disc on every
          // trunk read as 'identical umbrella trees' (round 16's critic, LOST CITY). CLOUD FOREST's are its own (squat, leaning).
          {
            vec2 hs = instanceMatrix[3].xz;
            float c1 = hash12(hs + 11.3), c2 = hash12(hs + 17.9), c3 = hash12(hs + 23.1), c4 = hash12(hs + 29.7) * 6.2832;
            float cr = length(lp.xz), ca = cr > 1e-4 ? atan(lp.z, lp.x) : 0.0; // (atan(0, 0) is undefined)
            lp.xz *= 1.0 + 0.2 * sin(2.0 * ca + c1 * 6.2832) + 0.12 * sin(3.0 * ca + c2 * 6.2832);
            lp.y += mix(-0.1, 0.3, c3) * max(1.0 - cr * cr, 0.0) + (lp.x * cos(c4) + lp.z * sin(c4)) * 0.1;
          }
          #endif
          // A slow sway in the tops.
          lp.xz += vec2(0.6, 0.3) * sin(uWind * 1.1 + o.x * 0.013 + o.z * 0.017) * 0.03 * max(lp.y + 0.6, 0.0);
          w = o + m * lp * max(k, 0.001);
        }
        #if defined(CFOREST) || defined(CF_FREE)
        w.xz += cfLean * (w.y - g);
        #endif
        vW = w;
        vec3 sc = vec3(dot(m[0], m[0]), dot(m[1], m[1]), dot(m[2], m[2]));
        vNw = aTrunk > 0.5 ? normalize(vec3(normal.x, 0.0, normal.z)) : normalize(m * (normal / sc));
        vUp = lp.y;
        vTint = hash12(instanceMatrix[3].xz);
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      varying vec3 vW;
      varying vec3 vNw;
      varying float vTint;
      varying float vUp;
      varying float vTrunk;
      uniform float uLeaf;
      float cvn(vec3 p) {
        vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        float a = mix(hash12(i.xz + i.y * 17.0), hash12(i.xz + vec2(1.0, 0.0) + i.y * 17.0), f.x);
        float b = mix(hash12(i.xz + vec2(0.0, 1.0) + i.y * 17.0), hash12(i.xz + vec2(1.0) + i.y * 17.0), f.x);
        float c = mix(hash12(i.xz + (i.y + 1.0) * 17.0), hash12(i.xz + vec2(1.0, 0.0) + (i.y + 1.0) * 17.0), f.x);
        float d = mix(hash12(i.xz + vec2(0.0, 1.0) + (i.y + 1.0) * 17.0), hash12(i.xz + vec2(1.0) + (i.y + 1.0) * 17.0), f.x);
        return mix(mix(a, b, f.z), mix(c, d, f.z), f.y);
      }
      void main() {
        if (worldCut(vW, gl_FragCoord.xy)) discard;
        // Leaves: clumps of foliage as bumps on the round mass, fading out with distance.
        float dist = length(vW - cameraPosition);
        // (Dithered out at the lens: the trunks are drawn, not solid, off the corridor — a chase camera following a craft
        //  off the line passed through one and the frame went black, THUNDERHEAD — the blind motion critic.)
        if (dist < 9.0 && hash12(gl_FragCoord.xy) > smoothstep(3.0, 9.0, dist)) discard;
        float near = 1.0 - smoothstep(300.0, 1400.0, dist);
        float l1 = 0.5, l2 = 0.5;
        // (Not on LOW: sixteen hashes a pixel over most of MONSOON's screen, a fifth of a weak GPU's frame.)
        near *= uLeaf;
        if (near > 0.0) { l1 = cvn(vW * 0.16); l2 = cvn(vW * 0.55 + 7.0); }
        vec3 n = normalize(vNw + near * vec3(l1 - 0.5, 0.0, l2 - 0.5) * 1.1);
        vec3 alb = mix(vec3(0.02, 0.065, 0.025), vec3(0.085, 0.17, 0.045), vTint);
        alb *= 0.75 + 0.45 * mix(0.5, l1 * 0.6 + l2 * 0.4, near);
        // Deep gaps between the leaf clumps.
        alb *= 1.0 - near * 0.45 * smoothstep(0.55, 0.2, l1 * 0.7 + l2 * 0.3);
        // Darker down in the crown (self-shade), paler new growth on top.
        alb *= mix(0.55, 1.15, smoothstep(-0.6, 0.7, vUp));
        if (vTrunk > 0.5) {
          // Dark wet bark, mossy toward the foot, in the crown's shade.
          n = vNw;
          alb = mix(vec3(0.03, 0.06, 0.025), vec3(0.075, 0.06, 0.045), smoothstep(0.0, 25.0, vW.y)) * (0.7 + 0.5 * hash12(floor(vW.xz) + floor(vW.y * 0.3)));
        }
        #if defined(CFOREST) || defined(CF_FREE)
        // CLOUD FOREST: in and near the cloud the crowns paler and greyer, hung with moss — beard-lichen in streaks down
        // their undersides — and the trunks wrapped in it.
        {
          float mk = smoothstep(${(CF.base - 250).toFixed(1)}, ${(CF.base + 150).toFixed(1)}, vW.y);
          #ifdef CF_FREE
          mk *= cfRegW(vW);
          #endif
          if (mk > 0.0) {
            float beard = smoothstep(0.5, 0.8, hash12(floor(vW.xz * 0.7))) * smoothstep(0.25, -0.5, vUp);
            vec3 pale = alb * 1.35 + vec3(0.03, 0.04, 0.02);
            alb = mix(alb, mix(pale, vec3(0.17, 0.21, 0.13), beard * 0.85), mk);
            if (vTrunk > 0.5) alb = mix(alb, vec3(0.12, 0.16, 0.075) * (0.8 + 0.4 * hash12(floor(vW.xz * 2.0) + floor(vW.y))), mk * 0.85);
          }
        }
        #endif
        float sun = max(dot(n, SUN_DIR), 0.0) * (vTrunk > 0.5 ? 0.35 : 1.0);
        #ifdef CFOREST
        sun *= SUNK;
        #endif
        vec3 col = alb * (SUN_COL * sun * 0.8 + skyColor(n) * (0.5 + 0.5 * (1.0 - SUNK)) + vec3(0.04, 0.07, 0.03));
        // Under the canopy the mist is thicker: far trunks dissolve into it (only the near ones read). (Before the fog:
        // after it, in CLOUD FOREST's cloud the far trunks were dark poles on the white — the code critic.)
        if (vTrunk > 0.5) {
          vec3 dv = vW - cameraPosition;
          // (Out of CLOUD FOREST's cloud, gentler and farther: dissolved that hard, MONSOON's far trunks went paler than
          //  the forest round them, rows of pale posts under the canopy — "a barcode", the blind critic, round 2.)
          vec3 mistC = skyColor(normalize(vec3(dv.x, 0.02, dv.z)));
          float dd = length(dv.xz), soft = smoothstep(600.0, 2200.0, dd) * 0.3, hard = smoothstep(200.0, 900.0, dd) * 0.92;
          #if defined(CFOREST)
          col = mix(col, mistC * 0.3, hard);
          #elif defined(CF_FREE)
          // (MONSOON's open world: CLOUD FOREST's hard mist only in its region — every jungle page has CF_FREE.)
          { float cw = cfRegW(vW); col = mix(col, mistC * mix(0.15, 0.3, cw), mix(soft, hard, cw)); }
          #else
          col = mix(col, mistC * 0.15, soft);
          #endif
        }
        col = applyFog(col, vW);
        gl_FragColor = vec4(col, 1.0);
      }`,
  })
  const mesh = new THREE.InstancedMesh(geo, mat, count)
  const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sv = new THREE.Vector3()
  // A jittered grid: even cover, no clumping bare patches.
  const n = Math.ceil(Math.sqrt(count)), cell = tile / n
  let i = 0
  for (let gx = 0; gx < n && i < count; gx++) for (let gz = 0; gz < n && i < count; gz++) {
    v.set((gx + 0.15 + r() * 0.7) * cell, 0, (gz + 0.15 + r() * 0.7) * cell)
    const rad = cell * (0.62 + r() * 0.3), h = 42 + r() * 22 + (r() < 0.12 ? 18 : 0)
    sv.set(rad, h, rad)
    q.setFromEuler(e.set(0, r() * 6.28, 0))
    mesh.setMatrixAt(i++, mm.compose(v, q, sv))
  }
  mesh.count = i
  mesh.frustumCulled = false
  mesh.userData.full = geo
  mesh.userData.low = env && ENV_ON.on ? newLow! : oldLow
  // (Both crowns kept: World.setEnvCanopy swaps them on the same page — A/B tests.)
  if (env) mesh.userData.env = { oldFull, oldLow, newFull, newLow }
  // Each crown's index (its placement texel), on every shape: World.cullCanopy packs the crowns in view to the front.
  const ci = new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, j) => j), 1).setUsage(THREE.DynamicDrawUsage)
  for (const g of [oldFull, oldLow, newFull, newLow]) g?.setAttribute('aCanI', ci)
  mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
  mesh.userData.cull = { all: (mesh.instanceMatrix.array as Float32Array).slice(0, i * 16), n: i, tile, ci }
  if (placeSupported()) {
    // The crowns' own places (unwrapped) and heights, for the placement pass.
    const H = Math.ceil(i / 64), d = new Float32Array(64 * H * 4)
    for (let j = 0; j < i; j++) { mesh.getMatrixAt(j, mm); mm.decompose(v, q, sv); d[j * 4] = v.x; d[j * 4 + 1] = v.z; d[j * 4 + 2] = sv.y }
    const inst = new THREE.DataTexture(d, 64, H, THREE.RGBAFormat, THREE.FloatType)
    inst.needsUpdate = true
    const pass = new PlacePass(64, H, /* glsl */ `
      precision highp float;
      ${WORLD_GLSL}
      uniform highp sampler2D tInst;
      uniform float uTile;
      uniform vec3 uCam;
      uniform sampler2D tTrack;
      uniform vec4 uTrackBox;
      uniform float uTrackOn;
      void main() {
        ivec2 ti = ivec2(gl_FragCoord.xy);
        vec4 I = texelFetch(tInst, ti, 0);
        vec2 o = I.xy;
        o += uTile * floor((uCam.xz - o) / uTile + 0.5);
        float k = 1.0 - smoothstep(uTile * 0.36, uTile * 0.48, length(o - uCam.xz));
        vec2 tuv = (o - uTrackBox.xy) / uTrackBox.zw;
        float road = (uTrackOn > 0.01 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) ? texture2D(tTrack, tuv).r : 0.0;
        k *= 1.0 - smoothstep(0.16, 0.3, road);
        #ifdef STORM
        // (THUNDERHEAD: none in the corridor, its gates' width and 60 m each side — the trees are drawn, not solid, and from
        //  ~200 m off the line, inside the 340 m gates, a wide line flew through their trunks: "going through trees" — the user,
        //  2026-12-11. What stands in the corridor is solid: the storm trees.)
        { float cor = (uTrackOn > 0.01 && tuv.x > 0.0 && tuv.y > 0.0 && tuv.x < 1.0 && tuv.y < 1.0) ? texture2D(tTrack, tuv).b : 0.0;
          k *= 1.0 - smoothstep(0.3, 0.6, cor); }
        #endif
        #ifdef LOSTC
        // (LOST CITY: none in the ruins' clearings, nor out in the swamp — open water to the forest's edge.)
        if (k > 0.0) k *= lcClear(o) * (lcInSwampG(o) ? 0.0 : 1.0) * (1.0 - smoothstep(0.3, 0.6, lcPaveG(o)));
        #endif
        #ifdef LC_FREE
        if (k > 0.0) { vec2 lq = lcLocalG(o); if (lq.x > -1e8) k *= lcClear(o) * (lcInSwampG(lq) ? 0.0 : 1.0) * (1.0 - smoothstep(0.3, 0.6, lcPaveG(lq))); }
        #endif
        #ifdef FF_FREE
        if (k > 0.0) { vec2 fl = ffLocalG(o); if (fl.x > -1e8) k *= 1.0 - (1.0 - smoothstep(640.0, 760.0, abs(fl.x - ffValleyXG(fl.y)))) * smoothstep(-30000.0, -15000.0, fl.y) * (1.0 - smoothstep(118000.0, 133000.0, fl.y)); }
        #endif
        #ifdef CFOREST
        // (CLOUD FOREST: none on the ridge's open top — you look out over the flanks' crowns, falling away.)
        if (k > 0.0) k *= 1.0 - cfClearG(o);
        #endif
        if (k > 0.0) k *= 1.0 - smoothstep(0.08, 0.3, riverAt(o));
        float g0 = k > 0.0 ? groundH(o) : 0.0;
        k *= 1.0 - smoothstep(-1.5, 0.0, gLakeDepth); // (nor in VERDANT's lakes)
        float lift = 48.0 + 26.0 * hash12(I.xy + 3.7);
        float g = k > 0.0 ? g0 - (1.0 - k) * (lift + I.z * 1.5) : 0.0;
        gl_FragColor = vec4(o.x, g, o.y, I.z > 0.0 ? k : 0.0);
      }`, { tInst: { value: inst }, uTile: mat.uniforms.uTile, uCam: { value: new THREE.Vector3() }, tTrack: shared.tTrack, uTrackBox: shared.uTrackBox, uTrackOn: shared.uTrackOn, ...MOUND_U, ...WORLD_FADE })
    mat.defines = { CAN_TEX: 1 }
    mat.uniforms.tCanP = { value: pass.texture }
    mesh.userData.place = pass
  }
  return mesh
}

/**
 * CLOUD FOREST's cloud sea (docs/CLOUDFOREST.md): the slab's top as seen from over it — billows round the camera,
 * heaped here and there into cumulus away from the ridge, lit by the low sun: gold on their sun side, lilac in their
 * shade; a soft shore where it laps the ridge's flanks and the peaks. Drawn only once the camera is out of the top.
 * (A flat ring with a texture until round 1: from 10–100 m over it a lake, a salt flat, a hard waterline round every
 * island — the art critic.)
 */
function cfCloudSea(cloudOff: { value: THREE.Vector2 }, detail?: { value: number }): THREE.Mesh {
  // A polar grid round the camera, its rings closer in near the middle (r ∝ i²): ~110 m apart at 2 km, ~500 at 20 km.
  const NR = 160, NA = 288, pos: number[] = [], idx: number[] = []
  for (let i = 0; i <= NR; i++) {
    const r = 40000 * (i / NR) * (i / NR)
    for (let a = 0; a < NA; a++) { const t = (a / NA) * Math.PI * 2; pos.push(Math.cos(t) * r, 0, Math.sin(t) * r) }
  }
  for (let i = 0; i < NR; i++) for (let a = 0; a < NA; a++) {
    const a1 = (a + 1) % NA, v00 = i * NA + a, v01 = i * NA + a1, v10 = (i + 1) * NA + a, v11 = (i + 1) * NA + a1
    // (Facing up: wound v00 v10 v01 its faces pointed down, and front-faced, seen from above every one was culled — the
    //  sea had never been drawn from over it, only the undersides of heaps over the eye: the "cream floor" was the slab's
    //  fog on the ground, the round-3 blink a heap's underside — the art critic, round 3b. From inside a heap its faces
    //  are culled, so no ceiling.)
    idx.push(v00, v01, v10, v01, v11, v10)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 41000)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { uCloudOff: cloudOff, tNoise: { value: NOISE_TEX }, uAlt: { value: 0 }, uDeck: { value: 0 }, uSeaQ: detail ?? { value: 1 }, ...WORLD_FADE, ...MOUND_U },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      ${FBMT_GLSL}
      uniform vec2 uCloudOff;
      varying vec3 vW;
      varying vec3 vN;
      varying float vShore;
      varying float vSh;
      varying vec2 vL;
      // The sea's height over the slab's top (m) at q: billows ~1 km across fading out past ~12 km (the grid there too
      // coarse to hold them — they would swim), cumulus heaps ~4 km across. Near the line low billows, 15–35 m (a heap there
      // would bury the track), level only within ~150 m of it; over the col past the lip (no track to bury) billows in full.
      // (Level within ~2 km of the line, the sea round THE BREAK was a blank cream floor: round 2.) Past the lip, ~60 m lower
      // (terrain.ts cfDropK).
      float seaH(vec2 q, float r) {
        vec2 m = q + uCloudOff * 0.3;
        float b = fbmT(m * 0.00085 + 3.0) * 0.65 + fbmT(m * 0.0019 + 7.0) * 0.35;
        float bil = smoothstep(0.36, 0.64, b) * (1.0 - smoothstep(9000.0, 15000.0, r));
        float dl = abs(q.x - cfLineXG(q.y)), col = smoothstep(57500.0, 57800.0, q.y) * (1.0 - smoothstep(59600.0, 60000.0, q.y)) * smoothstep(300.0, 600.0, dl);
        float nearK = max(smoothstep(1300.0, 3200.0, dl), col);
        float h = bil * mix(38.0 * smoothstep(150.0, 400.0, dl), 110.0, nearK);
        // (Round the col the heaps come within ~0.7–2 km of the line: the reveal's sea is almost all within 2.5 km, and its
        //  horizon had no towers in it — round 5.)
        float colH = smoothstep(57500.0, 57800.0, q.y) * (1.0 - smoothstep(59600.0, 60000.0, q.y));
        // (Lumped by heap-sized domes: one smooth swell, close up the col's heaps read as sand dunes — round 6.)
        h += 380.0 * smoothstep(0.52, 0.7, fbmT(q * 0.00021 + 5.0)) * mix(smoothstep(1300.0, 3200.0, dl), smoothstep(700.0, 2000.0, dl), colH) * (0.8 + 0.4 * fbmT(q * 0.0018 + 9.0));
        float drop = smoothstep(57700.0, 58300.0, q.y) * (1.0 - smoothstep(61500.0, 62500.0, q.y));
        return h - 60.0 * drop;
      }
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        float r = length(w.xz - cameraPosition.xz);
        // (In MONSOON's open world, in CLOUD FOREST's own frame: its ridge, its col, its line — docs/FREE-PLACES.md.)
        #ifdef CF_FREE
        vec2 wl = cfLocalG(w.xz);
        #else
        vec2 wl = w.xz;
        #endif
        vL = wl;
        float h = seaH(wl, r);
        float e = 60.0 + r * 0.01;
        vN = normalize(vec3(h - seaH(wl + vec2(e, 0.0), r), e, h - seaH(wl + vec2(0.0, e), r)));
        w.y += h;
        // (Never over the camera: kept 30 m under it within ~900 m round it, a smooth minimum so no crease shows — jumping out
        //  over the col, at ~1,320 m, its full billows reached the camera and for 3–4 frames the sky was a cream ceiling: the
        //  art critic, round 3.)
        { float cap = cameraPosition.y - 30.0, kc = 1.0 - smoothstep(300.0, 900.0, r), hh = max(15.0 - abs(w.y - cap), 0.0) / 15.0;
          w.y = mix(w.y, min(w.y, cap) - hh * hh * 15.0 * 0.25, kc); }
        float gh = groundH(w.xz);
        // (Within ~500 m of the line, where the ground comes within ~40 m of it, under the ground: drawn at last, the sea
        //  buried the summit ridge's foot where the field comes down — round 3b.)
        // (Not over the col: its ground is 1,190–1,240 m against a sea at 1,240, all of it "within 45 m", and the clamp dug a
        //  crater and a trench along the line at THE BREAK — the art critic, round 4.)
        { float kl = 1.0 - smoothstep(300.0, 500.0, abs(wl.x - cfLineXG(wl.y)));
          float cz = smoothstep(57300.0, 57700.0, wl.y) * (1.0 - smoothstep(59300.0, 59700.0, wl.y));
          w.y = mix(w.y, min(w.y, gh - 6.0), kl * (1.0 - cz) * (1.0 - smoothstep(25.0, 45.0, w.y - gh))); }
        // The shore: thin where the ground comes up to it (the sea laps the flanks, never a cut line).
        // (Over 6–16 m, broken by noise: over 25–55 m, on a 6% ridge, a 400–900 m grey ramp — the crater's wall: round 4.
        //  Over 110 m the sea never filled the col: round 2.)
        // (Over 2–4 m, and a lit collar where it meets the land (fragment): thinned over 6–16 m, on the ridge's 6% slope it was
        //  a 100–270 m grey smudge round a dark lens — round 5.)
        vShore = smoothstep(0.0, 2.0 + 2.0 * fbmT(w.xz * 0.004 + 1.3), w.y - gh);
        vSh = w.y - gh;

        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      ${FBMT_GLSL}
      uniform vec2 uCloudOff;
      uniform float uDeck;
      uniform float uSeaQ;
      varying vec3 vW;
      varying vec3 vN;
      varying float vShore;
      varying float vSh;
      varying vec2 vL;
      // The sea's height over the slab's top (m) at q: billows ~1 km across fading out past ~12 km (the grid there too
      // coarse to hold them — they would swim), cumulus heaps ~4 km across. Near the line low billows, 15–35 m (a heap there
      // would bury the track), level only within ~150 m of it; over the col past the lip (no track to bury) billows in full.
      // (Level within ~2 km of the line, the sea round THE BREAK was a blank cream floor: round 2.) Past the lip, ~60 m lower
      // (terrain.ts cfDropK).
      float seaH(vec2 q, float r) {
        vec2 m = q + uCloudOff * 0.3;
        float b = fbmT(m * 0.00085 + 3.0) * 0.65 + fbmT(m * 0.0019 + 7.0) * 0.35;
        float bil = smoothstep(0.36, 0.64, b) * (1.0 - smoothstep(9000.0, 15000.0, r));
        float dl = abs(q.x - cfLineXG(q.y)), col = smoothstep(57500.0, 57800.0, q.y) * (1.0 - smoothstep(59600.0, 60000.0, q.y)) * smoothstep(300.0, 600.0, dl);
        float nearK = max(smoothstep(1300.0, 3200.0, dl), col);
        float h = bil * mix(38.0 * smoothstep(150.0, 400.0, dl), 110.0, nearK);
        // (Round the col the heaps come within ~0.7–2 km of the line: the reveal's sea is almost all within 2.5 km, and its
        //  horizon had no towers in it — round 5.)
        float colH = smoothstep(57500.0, 57800.0, q.y) * (1.0 - smoothstep(59600.0, 60000.0, q.y));
        // (Lumped by heap-sized domes: one smooth swell, close up the col's heaps read as sand dunes — round 6.)
        h += 380.0 * smoothstep(0.52, 0.7, fbmT(q * 0.00021 + 5.0)) * mix(smoothstep(1300.0, 3200.0, dl), smoothstep(700.0, 2000.0, dl), colH) * (0.8 + 0.4 * fbmT(q * 0.0018 + 9.0));
        float drop = smoothstep(57700.0, 58300.0, q.y) * (1.0 - smoothstep(61500.0, 62500.0, q.y));
        return h - 60.0 * drop;
      }
      void main() {
        if (worldCut(vW, gl_FragCoord.xy)) discard;
        float r = length(vW.xz - cameraPosition.xz);
        vec2 m = vW.xz + uCloudOff * 0.3;
        // Small lumps in the light (too small for the grid): the noise's slope tips the normal.
        // Cloud tops: soft rounded heaps, a sum of smooth bumps on ~140 m jittered cells (2× on LOW) and a third-size layer
        // over them (HIGH) — each heap shading from its sun side round to a lilac lee, dim hollows between. (A noise-tilted
        // normal flipped the light across its contours into flat two-tone patches — camouflage, a snowfield; on LOW, with no
        // tilt, a blank white floor — the art critic, round 4. Spheres' maximum made flat facets with straight creases.)
        // Gone as a cell falls under a few px.
        vec3 n = vN;
        float ao = 1.0;
        {
          float cs = uSeaQ > 0.25 ? 140.0 : 280.0;
          vec2 sgG = vec2(0.0); float sgH = 0.0, sgK = 0.0;
          // (Clustered: heaped bands, calm lanes — one size and height everywhere read as popcorn from 300 m: round 5.)
          float clus = smoothstep(0.3, 0.7, fbmT(m * 0.0005 + 11.0));
          for (int so = 0; so < 2; so++) {
            if (so == 1 && uSeaQ <= 0.25) break;
            float sSc = so == 0 ? cs : cs * 0.34, sAm = (so == 0 ? 0.75 : 0.35) * mix(0.2, 1.0, clus);
            vec2 pc = m / sSc + float(so) * 19.7, ip = floor(pc);
            float sK = 1.0 - smoothstep(0.15, 0.4, length(fwidth(pc)));
            if (so == 0) sgK = sK;
            if (sK <= 0.0) continue;
            for (int sj = -1; sj <= 1; sj++) for (int si = -1; si <= 1; si++) {
              vec2 c = ip + vec2(float(si), float(sj));
              vec2 d = pc - (c + 0.15 + 0.7 * vec2(hash12(c), hash12(c + 17.3)));
              float Rr = (0.65 + 0.35 * hash12(c + 41.7)) * mix(0.8, 1.15, clus), x2 = dot(d, d) / (Rr * Rr);
              if (x2 >= 1.0) continue;
              float q = 1.0 - x2;
              sgH += sAm * sK * Rr * q * q;
              sgG += sAm * sK * (-4.0 * q / Rr) * d;
            }
          }
          if (sgK > 0.0) {
            n = normalize(vN + vec3(-sgG.x, 0.0, -sgG.y) * 0.9);
            ao = mix(1.0, 0.5 + 0.5 * smoothstep(0.05, 0.7, sgH), sgK) * mix(0.92, 1.0, clus);
          }
        }
        vec3 vd = normalize(vW - cameraPosition);
        // Lit by the low sun: gold where a billow faces it, lilac in the shade behind (wrapped — the cloud is lit
        // through, never black), the sky's blue-white on the tops.
        // (A harder terminator, a lilac-blue shade and a gold lit side, and long shadows: the sun 9° up, each heap's cast
        //  across the sea — 4 steps toward the sun through seaH. Washed to cream, luminance 195–224 over the whole lower half
        //  — round 2.)
        // (Softer, and every term under 1: drawn at last it was two-tone camouflage, its lit side past 1 under bloom — round 3b.)
        float lit = smoothstep(-0.2, 0.6, dot(n, SUN_DIR));
        // (Not on LOW: drawn at last, the march runs over a third of the screen.)
        if (r < 12000.0 && uSeaQ > 0.25) {
          vec2 sd = normalize(SUN_DIR.xz); float tn = SUN_DIR.y / max(length(SUN_DIR.xz), 1e-3), h0 = vW.y - ${CF.ceil.toFixed(1)};
          for (int k = 1; k <= 4; k++) { float dd = 120.0 * float(k * k); if (seaH(vL + sd * dd, r) - h0 > dd * tn + 6.0) { lit *= 0.6; break; } }
        }
        // (Under 1 before the light: toward the sun the top's colour is ~1.4, and every heap clipped to the same white.)
        vec3 base = min(cfCloudCol(${(CF.ceil + 100).toFixed(1)}, vd), vec3(1.0));
        // (Warm only in the far field, where the domes have gone: the gold and lilac heaps of round 3 on the horizon — white on
        //  white after round 3b; warm on the near sea it read as yellow camouflage.)
        // (Warm at every distance, in the mid-tones — the reveal's sea is almost all within 2.5 km, and warm only past it the
        //  horizon stayed white on white; on the smooth heaps a warm lit side reads as dawn-lit cloud tops, not the "yellow
        //  camouflage" it was on the noise-tilted normal — the art critic, round 5, proven at run time.)
        vec3 litC = mix(vec3(0.93, 0.83, 0.66), vec3(0.88, 0.70, 0.46), smoothstep(2000.0, 5000.0, r));
        vec3 shC = mix(vec3(0.50, 0.52, 0.72), vec3(0.42, 0.43, 0.64), smoothstep(2000.0, 5000.0, r));
        vec3 col = base * mix(shC, litC, lit) * mix(0.72, 1.0, ao);
        col += vec3(0.55, 0.28, 0.08) * pow(max(dot(n, SUN_DIR), 0.0), 2.0) * 0.25 * lit;
        // (Fine turrets on the near sea, gold-tipped.)
        col *= 0.9 + 0.16 * fbmT(m * 0.0009 + 7.0) + (uSeaQ > 0.25 ? 0.1 * (fbmT(m * 0.011 + 4.0) - 0.5) * (1.0 - smoothstep(800.0, 4000.0, r)) : 0.0);
        // A silver-gold rim on the faces grazing toward the sun: a heap's outline is what sells it as cloud.
        col += vec3(0.20, 0.15, 0.08) * pow(1.0 - max(dot(n, -vd), 0.0), 3.0) * smoothstep(0.0, 0.5, dot(vd, SUN_DIR)) * lit;
        // The collar: cloud piled bright against the land.
        col = mix(col, vec3(0.97, 0.93, 0.86), 0.3 * (1.0 - smoothstep(2.0, 25.0, vSh)));

        col = min(col, vec3(1.0));
        col = mix(col, applyFog(col, vW), 0.08 + 0.72 * smoothstep(12000.0, 40000.0, r));
        // (Only once you are out of its top: from inside or under it the slab's own fog is the cloud.)
        float a = 0.96 * uDeck * vShore * (1.0 - smoothstep(30000.0, 40000.0, r)) * smoothstep(cfCeil() - 80.0, cfCeil() + 20.0, cameraPosition.y);
        #ifdef CF_FREE
        a *= cfRegW(vW);
        #endif
        // (Only in the cap's window round the camera: everywhere, every heap over eye height out to the horizon was gone at
        //  the reveal, and the far ranges stood over a flat sea as a pale skyline — the art critic, round 3b.)
        a *= 1.0 - smoothstep(cameraPosition.y - 25.0, cameraPosition.y - 5.0, vW.y) * (1.0 - smoothstep(300.0, 900.0, r));
        gl_FragColor = vec4(col, a);
      }`,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 2
  mesh.visible = false
  return mesh
}

/**
 * The cloud deck: the same cloud layer the sky paints, as a real sheet 2.6 km up that you fly through
 * and look down on (FREE ROAM, climbing). A disc round the camera, bent to the planet's curvature,
 * dissolving at its rim into the planet's own clouds drawn by the space pass (the same cover there).
 */
export function cloudDeck(cloudOff: { value: THREE.Vector2 }): THREE.Mesh {
  // (Rings of vertices out to the rim, so the curvature bends it.)
  const ring = new THREE.RingGeometry(1, 40000, 160, 48)
  ring.rotateX(-Math.PI / 2)
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: { uCloudOff: cloudOff, tNoise: { value: NOISE_TEX }, uAlt: { value: 0 }, uDeck: { value: 0 }, ...WORLD_FADE, ...MOUND_U },
    vertexShader: /* glsl */ `
      ${WORLD_GLSL}
      varying vec3 vW;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        float d = length(w.xz - cameraPosition.xz);
        w.y -= uWorldFade.z * d * d / ${(2 * PLANET_R).toFixed(1)};
        vW = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${WORLD_GLSL}
      ${FBMT_GLSL}
      uniform vec2 uCloudOff;
      uniform float uAlt;
      uniform float uDeck;
      varying vec3 vW;
      ${cloudGlsl('uAlt')}
      void main() {
        // (RE-ENTRY: no cut — it fades by uDeck alone, a continuous layer over the world's arrival; cut by the world's band it
        //  came in as halftone-dotted patches — the art critic.)
        #ifndef REENTRY
        if (worldCut(vW, gl_FragCoord.xy)) discard;
        #endif
        float cov = cloudAt(vW.xz);
        if (cov < 0.01) discard;
        float r = length(vW.xz - cameraPosition.xz);
        bool above = cameraPosition.y > vW.y;
        // Tops: lit by the sun, a little relief from the cover itself; bases: grey.
        float relief = fbmT((vW.xz + uCloudOff) * 0.0012 + 7.0);
        vec3 top = vec3(${LOOK.cloud.map((x) => x.toFixed(3)).join(', ')}) * (SUN_COL * (0.5 + 0.35 * relief) * 0.55 + skyColor(vec3(0.0, 1.0, 0.0)) * 0.35);
        vec3 base = vec3(${LOOK.cloud.map((x) => x.toFixed(3)).join(', ')}) * (skyColor(vec3(0.0, -0.2, 0.0)) * 0.45 + SUN_COL * 0.12);
        vec3 col = applyFog(above ? top : base, vW);
        float a = smoothstep(0.0, 0.6, cov) * uDeck * (1.0 - smoothstep(30000.0, 40000.0, r));
        #ifdef REENTRY
        // RE-ENTRY: diving at it the deck tears open — ragged holes, kilometres across, widening from 4.5 km down to the
        // sheet (2.6 km), so the desert shows through gaps before you are out of the cloud; and the sheet itself thins
        // within ~350 m of the eye. (It was a flat white floor for ~2 s and then gone in one frame as you crossed the
        // sheet: the reveal arrived as a cut — the art critic, round 3.)
        // (Evenly with height, and the noise's contrast stretched: fbm sits mostly in 0.4–0.6, and the deck tore open all at
        //  once, ~0.1 s at 3.6 km.)
        float open = 1.05 * clamp((4500.0 - cameraPosition.y) / 1850.0, 0.0, 1.0);
        float hole = clamp((fbmT((vW.xz + uCloudOff) * 0.00032 + 3.0) * 0.65 + fbmT((vW.xz + uCloudOff) * 0.0015 + 9.0) * 0.35 - 0.5) * 2.6 + 0.5, 0.0, 1.0);
        a *= smoothstep(open - 0.12, open + 0.12, hole);
        a *= smoothstep(40.0, 350.0, abs(cameraPosition.y - vW.y));
        // (A sheet seen grazing dissolves into the haze, and under 5 km its far fade comes in: its 30–40 km rim, edge-on from
        //  a kilometre over it, was a hard, stair-stepped line across the reveal — the art critic, round 3b.)
        a *= smoothstep(0.015, 0.08, abs(normalize(vW - cameraPosition).y));
        a *= 1.0 - smoothstep(mix(14000.0, 30000.0, smoothstep(3000.0, 5000.0, cameraPosition.y)), mix(26000.0, 40000.0, smoothstep(3000.0, 5000.0, cameraPosition.y)), r);
        if (a < 0.004) discard;
        #endif
        gl_FragColor = vec4(col, a);
      }`,
  })
  const m = new THREE.Mesh(ring, mat)
  m.frustumCulled = false
  m.renderOrder = 2
  m.visible = false
  return m
}

// ───────────────────────────── mesas + boulders (CPU-wrapped) ─────────────────────────────

type Kind = 'mesa' | 'butte' | 'spire'
type Profile = (th: number, t: number) => number
const PART: PartAt = { x: 0, z: 0, r: 0 }

/** Shape archetypes per kind, so no two neighbours read as the same rock. */
export const MESA_VARIANTS: Record<Kind, number> = { mesa: 6, butte: 4, spire: 3 }

/** Angular distance, wrapped to [0, π]. */
const angGap = (a: number, b: number) => { const d = Math.abs(((a - b) % 6.2832 + 6.2832) % 6.2832); return Math.min(d, 6.2832 - d) }

function mesaGeometry(kind: Kind, seed: number, v = 0): { geo: THREE.BufferGeometry; prof: Profile } {
  const r = rng(seed)
  const radial = kind === 'spire' ? 16 : 28
  const g = new THREE.CylinderGeometry(1, 1, 1.08, radial, kind === 'spire' ? 14 : 26, false)
  g.translate(0, 0.46, 0)
  // Ruggedness: how much the outline wanders (eroded variants are rougher).
  const rough = kind === 'mesa' ? [1.3, 1.0, 0.7, 1.1, 1.9, 1.0][v] : kind === 'butte' ? [1, 1.4, 0.9, 1.2][v] : [1, 0.8, 1.2][v]
  const harm: [number, number][] = []
  for (let i = 2; i <= 9; i++) harm.push([((0.16 / i) * (0.4 + r())) * rough, r() * 6.28])
  // Elongation: a strong second harmonic stretches the outline into a ridge or a peanut.
  const elong = kind === 'mesa' ? [0, 0, 0.34, 0.06, 0.08, 0.26][v] : kind === 'butte' ? [0, 0, 0.12, 0.2][v] : 0
  const eph = r() * 6.28
  const ledge = 0.45 + r() * 0.3
  const phi = r() * 6.28 // facing of a notch / low shoulder
  const t1 = 0.3 + r() * 0.12, t2 = 0.6 + r() * 0.12 // tier heights
  const f: Profile = (th, t) => {
    let k = 1 + elong * Math.cos(2 * th + eph)
    for (let i = 0; i < harm.length; i++) k += harm[i][0] * Math.sin((i + 2) * th + harm[i][1])
    k *= 1 + 0.04 * Math.sin(17 * th + 3 * t)
    if (kind === 'spire') {
      const tal = 1 - smooth(0, 0.2, t)
      k *= 1 + 0.7 * tal * tal
      if (v === 0) { // hoodoo: neck, capstone
        k *= 1 - 0.38 * smooth(0.1, 0.85, t)
        k *= 1 + 0.45 * smooth(0.86, 0.9, t)
      } else if (v === 1) { // needle: tapers to a point-ish crown
        k *= 1 - 0.62 * smooth(0.05, 1, t)
      } else { // stacked: two necks, two caps
        k *= 1 - 0.32 * smooth(0.08, 0.42, t)
        k *= 1 + 0.3 * smooth(0.44, 0.48, t)
        k *= 1 - 0.36 * smooth(0.5, 0.84, t)
        k *= 1 + 0.38 * smooth(0.86, 0.9, t)
      }
      return k
    }
    const skirt = kind === 'mesa' ? [0.55, 0.45, 0.5, 0.55, 0.95, 0.5][v] : [0.55, 0.4, 0.6, 0.5][v]
    const tal = 1 - smooth(0, kind === 'mesa' && v === 4 ? 0.5 : 0.34, t)
    k *= 1 + skirt * tal * tal
    const step = (at: number, d: number) => { k *= 1 - d * smooth(at - 0.015, at + 0.015, t) }
    if (kind === 'mesa') {
      if (v === 0) { step(ledge, 0.08); step(0.95, 0.05) }
      else if (v === 1) { step(t1, 0.2); step(t2, 0.24); step(0.95, 0.06) } // wedding cake
      else if (v === 2) { step(ledge, 0.05); step(0.95, 0.04) } // long ridge
      else if (v === 3) { // horseshoe: a deep bay bitten out of one side
        k *= 1 - 0.5 * Math.exp(-Math.pow(angGap(th, phi) / 0.55, 2)) * (0.7 + 0.3 * smooth(0.2, 0.6, t))
        step(ledge, 0.06); step(0.95, 0.05)
      } else if (v === 4) { // eroded: tapering walls to a small crown
        k *= 1 - 0.3 * smooth(0.25, 1, t)
        step(0.95, 0.08)
      } else { // split level: one half drops away at mid height
        const side = 0.5 + 0.5 * Math.cos(th - phi)
        k *= 1 - 0.55 * smooth(0.5, 0.56, t) * smooth(0.35, 0.75, side)
        step(0.95, 0.05)
      }
    } else {
      if (v === 0) { step(ledge, 0.08); step(0.95, 0.05) }
      else if (v === 1) { // chimney with an overhanging caprock
        k *= 1 - 0.22 * smooth(0.15, 0.8, t)
        k *= 1 + 0.22 * smooth(0.84, 0.88, t)
      } else if (v === 2) { step(t1 + 0.05, 0.28); step(0.95, 0.05) } // two tiers
      else { // shoulder: a low bench on one side
        const side = 0.5 + 0.5 * Math.cos(th - phi)
        k *= 1 - 0.45 * smooth(0.38, 0.44, t) * smooth(0.4, 0.8, side)
        step(0.95, 0.05)
      }
    }
    return k
  }
  const p = g.attributes.position as THREE.BufferAttribute
  // A gently uneven crown: tilt + a dip, so flat tops are not all billiard tables.
  const tilt = kind === 'spire' ? 0 : 0.03 + r() * 0.05, tph = r() * 6.28
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    let y = p.getY(i)
    if (y > 0.99 && tilt) y += tilt * (x * Math.cos(tph) + z * Math.sin(tph)) - 0.02 * Math.cos(3 * Math.atan2(z, x) + tph)
    if (Math.hypot(x, z) < 1e-4) { p.setY(i, y); continue }
    const k = f(Math.atan2(z, x), Math.max(0, p.getY(i)))
    p.setXYZ(i, x * k, y, z * k)
  }
  const geo = g.toNonIndexed()
  geo.computeVertexNormals()
  return { geo, prof: f }
}

interface Placed {
  ox: number
  oz: number
  r: number
  h: number
  yaw: number
  /** The wrapped world centre this frame, its base height, and how grown (0 sunk … 1). */
  x: number
  z: number
  by: number
  grow: number
  /** Where the veto was last asked, and its answer (boulders off the race line). */
  vx?: number
  vz?: number
  vetoed?: boolean
  /** Small, and standing in (or at the edge of) VERDANT's lakes: not drawn. (Hills there stand as islands.) */
  wet?: boolean
  /** Extra sink (× h): half-buried blocks. And where `by` was last computed (it only changes on a wrap). */
  sink?: number
  bx?: number
  bz?: number
  /** Unscaled height and radius (heightK scales these per wrapped copy). */
  h0?: number
  r0?: number
}
/** A placed item with every field there from the start, numbers as numbers. (Fields added later, at different
 *  moments — vx, bx, h0… — gave the items of one set different hidden shapes: the per-frame stores of x, z and
 *  grow went generic and boxed a number each, ~136 KB of garbage a frame. Audit, 2026-11-28.) NaN where the code
 *  asks "not yet". */
function newPlaced(ox: number, oz: number, r: number, h: number, yaw: number, sink = 0): Placed {
  return { ox, oz, r, h, yaw, x: 0, z: 0, by: 0, grow: 1, vx: NaN, vz: NaN, vetoed: false, sink, bx: NaN, bz: NaN, h0: h, r0: r }
}

const TMP_DIR = new THREE.Vector3()
const LV: LodView = { cx: 0, cz: 0, vx: 0, vz: 0 }

/**
 * Things the course places once and never moves (trackside rocks, shards, trees, spires): one set per
 * shape, its full and simplified forms, rewritten each frame with only what is in view (or close
 * enough to cast a shadow into it), near ones full detail. (They were batched in 5 km cells, culled
 * whole: nearly every cell touched the view, so ~2M triangles of trackside trees were drawn in MONSOON.)
 */
const _tq = new THREE.Quaternion(), _tm = new THREE.Matrix4(), _tm2 = new THREE.Matrix4(), _ts = new THREE.Vector3(), _tv = new THREE.Vector3()
class StaticSet {
  readonly node: THREE.Group
  private readonly pair: LodPair
  private readonly mats: Float32Array
  /** x, z, reach (horizontal radius, generous), height per item. */
  private readonly at: Float32Array
  /** 1 = not drawn (a spire broken by a crash, until the race restarts). */
  readonly hidden: Uint8Array
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], at: number[], noRefine = false) {
    const n = mats.length
    this.hidden = new Uint8Array(n)
    this.mats = new Float32Array(n * 16)
    mats.forEach((m, i) => this.mats.set(m.elements, i * 16))
    this.at = Float32Array.from(at)
    this.pair = new LodPair(geo, mat, n, noRefine)
    this.node = this.pair.node
  }
  /** Item i's matrix (into `out`), and set — a toppling spire is drawn from it as it falls. */
  matrixOf(i: number, out: THREE.Matrix4): THREE.Matrix4 { return out.fromArray(this.mats, i * 16) }
  setMatrix(i: number, m: THREE.Matrix4): void { this.mats.set(m.elements, i * 16) }
  /** Tests: its shape swapped for `f`'s answer (null: kept). */
  reshape(f: (g: THREE.BufferGeometry) => THREE.BufferGeometry | null): Promise<void> { const g = f(this.pair.shapeGeo); return g ? this.pair.setShape(g) : Promise.resolve() }
  update(v: LodView, fx: number, fz: number, cosHalf: number): void {
    const n = this.at.length / 4, A = this.at
    this.pair.begin()
    for (let i = 0; i < n; i++) {
      if (this.hidden[i]) continue
      const dx = A[i * 4] - v.cx, dz = A[i * 4 + 1] - v.cz, reach = A[i * 4 + 2]
      // (sqrt, not Math.hypot: hypot allocated on every call here — once per item per frame.)
      const d = Math.sqrt(dx * dx + dz * dz)
      // (Close enough that its shadow may fall into view: kept, seen or not.)
      if (d > Math.min(1000, 150 + A[i * 4 + 3] * 5) + reach && (dx * fx + dz * fz) / d < cosHalf - reach / d) continue
      if (photoClears(A[i * 4], A[i * 4 + 1], reach)) continue
      this.pair.put(this.mats, i * 16, lodFade(dx, dz, reach, v))
    }
    this.pair.end()
  }
}

const TMP_M = new Float32Array(16)
/** How far the wrapped props (stands, groves, rocks, clutter) are drawn (m, the view's square): LOW's is short. */
export const PROP_REACH = { d: Infinity }

/** A veto every landform and clutter set also asks, per copy (main.ts: where the free world's mountain stands —
 *  a mesa there poked out of its slopes, or stood buried in them). */
export const LAND_VETO: { f: ((x: number, z: number, r: number) => boolean) | null } = { f: null }

class Wrapped {
  readonly items: Placed[] = []
  private pair: LodPair | null = null
  node = new THREE.Group()
  constructor(
    private readonly geo: THREE.BufferGeometry,
    private readonly mat: THREE.Material,
    readonly tile: number,
    public sinkFrom: number,
    readonly bury: number,
    readonly prof: Profile,
    readonly big: boolean,
    readonly veto: ((x: number, z: number, r: number) => boolean) | null = null,
    /** Fully sunk (and not drawn) past this distance. */
    public sinkTo = tile / 2,
    /** × height (radius × its root) for a copy at (x, z): set once per wrap with the veto. */
    readonly heightK: ((x: number, z: number) => number) | null = null,
  ) {}
  /** After the items are dealt: the full shape and its simplified twin (src/lod.ts), both in `node`. */
  finish(): void {
    this.pair = new LodPair(this.geo, this.mat, this.items.length)
    this.node = this.pair.node
  }
  /** Tests: its shape swapped for `f`'s answer (null: kept). */
  reshape(f: (g: THREE.BufferGeometry) => THREE.BufferGeometry | null): Promise<void> { if (!this.pair) return Promise.resolve(); const g = f(this.pair.shapeGeo); return g ? this.pair.setShape(g) : Promise.resolve() }

  // near()'s index. Every copy update() makes of an item stands at its place in the tile (ox, oz) plus whole
  // tiles, so bucketed by that place modulo the tile, an item never changes cell: built once. A query looks
  // in the cells round its point (modulo the tile too) and gets every item that can be within reach, in index
  // order — near() then tests them exactly as it tested all of them, so it finds the same, in the same order
  // (the simulation stays deterministic). near() had scanned every item of every set for each of ~30 calls a
  // step: the game's costliest function (0.17 ms a frame, 2026-11-29).
  private gridG = 0
  private gridCell = 0
  private cellStart: Int32Array | null = null
  private cellItems: Int32Array | null = null
  /** The largest radius an item has (heightK only ever shrinks one). */
  maxR = 0
  private buildGrid(): void {
    const T = this.tile, n = this.items.length
    const G = Math.max(1, Math.min(256, Math.floor(T / 150))), cell = T / G
    const cellOf = new Int32Array(n), start = new Int32Array(G * G + 1)
    let maxR = 0
    for (let i = 0; i < n; i++) {
      const it = this.items[i]
      const gx = Math.min(G - 1, Math.floor((((it.ox % T) + T) % T) / cell))
      const gz = Math.min(G - 1, Math.floor((((it.oz % T) + T) % T) / cell))
      cellOf[i] = gx + gz * G
      start[cellOf[i] + 1]++
      maxR = Math.max(maxR, it.r, it.r0 ?? 0)
    }
    for (let c = 0; c < G * G; c++) start[c + 1] += start[c]
    const items = new Int32Array(n), fill = start.slice(0, G * G)
    for (let i = 0; i < n; i++) items[fill[cellOf[i]]++] = i
    this.gridG = G; this.gridCell = cell; this.cellStart = start; this.cellItems = items; this.maxR = maxR
  }
  /** The indices of the items that can stand within `R` of (x, z), ascending, into `out`; −1: look at all. */
  candidates(x: number, z: number, R: number, out: Int32Array): number {
    if (!this.cellStart || this.cellItems!.length !== this.items.length) this.buildGrid()
    const G = this.gridG, cell = this.gridCell, start = this.cellStart!, items = this.cellItems!
    const gx0 = Math.floor((x - R) / cell), gx1 = Math.floor((x + R) / cell)
    const gz0 = Math.floor((z - R) / cell), gz1 = Math.floor((z + R) / cell)
    // (A set of a few big formations, or a wide query: the cells would outnumber its items — scan them all.)
    const nx = gx1 - gx0 + 1, nz = gz1 - gz0 + 1
    if (nx >= G || nz >= G || nx * nz * 4 > this.items.length) return -1
    let k = 0
    for (let gz = gz0; gz <= gz1; gz++) {
      const row = (((gz % G) + G) % G) * G
      for (let gx = gx0; gx <= gx1; gx++) {
        const c = row + (((gx % G) + G) % G)
        for (let j = start[c]; j < start[c + 1]; j++) out[k++] = items[j]
      }
    }
    // Back into index order (a few at most: insertion sort, in place — a subarray view a call was garbage).
    for (let i = 1; i < k; i++) { const v = out[i]; let j = i - 1; while (j >= 0 && out[j] > v) { out[j + 1] = out[j]; j-- } out[j + 1] = v }
    return k
  }
  update(v: LodView, fx = 0, fz = 0, cosHalf = -2): void {
    const pair = this.pair!, cx = v.cx, cz = v.cz, m = TMP_M
    const T = this.tile
    pair.begin()
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]
      const x = it.ox + T * Math.floor((cx - it.ox) / T + 0.5)
      const z = it.oz + T * Math.floor((cz - it.oz) / T + 0.5)
      it.x = x
      it.z = z
      const cheb = Math.max(Math.abs(x - cx), Math.abs(z - cz))
      // (LOW: not past a reach, the tall ones further — a mesa, an emergent — and sunk into the ground over its last
      //  fifth, not popped: a software GPU pays per instance drawn, a speck as much as a giant. MONSOON on LOW: 1,014
      //  props → 682, 194 → 163 ms a frame on SwiftShader.)
      const reachD = PROP_REACH.d * Math.max(1, it.h / 90)
      if (cheb > reachD) continue
      const grow = (1 - smooth(this.sinkFrom, this.sinkTo, cheb)) * (reachD < Infinity ? 1 - smooth(reachD * 0.8, reachD, cheb) : 1)
      if ((this.veto || LAND_VETO.f) && (it.vx !== x || it.vz !== z)) {
        it.vx = x; it.vz = z
        // Height by distance from the course (this copy's place): short near the track, full far out.
        if (this.heightK) { it.h0 ??= it.h; it.r0 ??= it.r; const k = this.heightK(x, z); it.h = it.h0 * k; it.r = it.r0 * Math.sqrt(k) }
        it.vetoed = (this.veto ? this.veto(x, z, it.r) : false) || (LAND_VETO.f ? LAND_VETO.f(x, z, it.r) : false)
      }
      it.grow = it.vetoed ? 0 : grow
      if (it.grow < 0.03) continue
      if (photoClears(x, z, it.r)) continue
      // (Cached until it wraps: thousands of clutter items, one terrain lookup each per frame, added up.)
      if (it.bx !== x || it.bz !== z) { it.bx = x; it.bz = z; it.by = groundH(x, z) - (this.bury + (it.sink ?? 0)) * it.h - 3; it.wet = LAKES && lakeDepth > -2 && it.r < 150 }
      if (it.wet) continue // (small things not in VERDANT's lakes; a hill standing in one is an island)
      // Out of view and past shadow reach (a tall grove's shadow falls far, a block's not): not drawn.
      // (MONSOON drew 6M triangles of forest, half of it behind the camera.)
      const dx = x - cx, dz = z - cz, reach = it.r * 1.8 + it.h * 0.5
      if (cheb > Math.min(1000, 150 + it.h * 5) + it.r) {
        const d = Math.sqrt(dx * dx + dz * dz)
        if ((dx * fx + dz * fz) / d < cosHalf - (it.r * 1.8 + it.h) / d) continue
      }
      const sy = it.h * it.grow
      const c = Math.cos(it.yaw)
      const s = Math.sin(it.yaw)
      m[0] = c * it.r; m[1] = 0; m[2] = -s * it.r; m[3] = 0
      m[4] = 0; m[5] = sy; m[6] = 0; m[7] = 0
      m[8] = s * it.r; m[9] = 0; m[10] = c * it.r; m[11] = 0
      m[12] = x; m[13] = it.by; m[14] = z; m[15] = 1
      pair.put(m, 0, lodFade(dx, dz, reach, v))
    }
    pair.end()
  }
  /** Each item standing within `range` (+ its reach) of (cx, cz), as update() would raise it with the view
   *  there — the same copy, the same sink, the same veto — but nothing drawn is touched: x, z, reach, top
   *  appended to `out` (4 a rock), those whose top is over minTop. (HUNT's spawn search ran a whole
   *  update per candidate spot for this.) */
  standing(cx: number, cz: number, range: number, out: number[], minTop = -Infinity): void {
    const T = this.tile
    for (let i = 0; i < this.items.length; i++) {
      const it = this.items[i]
      const x = it.ox + T * Math.floor((cx - it.ox) / T + 0.5)
      const z = it.oz + T * Math.floor((cz - it.oz) / T + 0.5)
      const cheb = Math.max(Math.abs(x - cx), Math.abs(z - cz))
      if (cheb > range + it.r * 1.8) continue
      const grow = 1 - smooth(this.sinkFrom, this.sinkTo, cheb)
      if (grow < 0.03) continue
      // (The veto and height are cached per copy, keyed on its place: asked here for this copy, the next
      //  update() redoes them for its own.)
      if ((this.veto || LAND_VETO.f) && (it.vx !== x || it.vz !== z)) {
        it.vx = x; it.vz = z
        if (this.heightK) { it.h0 ??= it.h; it.r0 ??= it.r; const k = this.heightK(x, z); it.h = it.h0 * k; it.r = it.r0 * Math.sqrt(k) }
        it.vetoed = (this.veto ? this.veto(x, z, it.r) : false) || (LAND_VETO.f ? LAND_VETO.f(x, z, it.r) : false)
      }
      if (it.vetoed) continue
      if (it.bx !== x || it.bz !== z) { it.bx = x; it.bz = z; it.by = groundH(x, z) - (this.bury + (it.sink ?? 0)) * it.h - 3; it.wet = LAKES && lakeDepth > -2 && it.r < 150 }
      if (it.wet) continue // (small things not in VERDANT's lakes; a hill standing in one is an island)
      const top = it.by + it.h * grow
      if (top > minTop) out.push(x, z, it.r * 1.8, top)
    }
  }
}

export interface Obstacle {
  x: number
  z: number
  /** True surface radius toward the query point, at the query height. */
  cr: number
  big: boolean
  /** A gorge wall (src/canyon.ts): not `big` (a race glances along it), but a mountain all the same. */
  wall?: boolean
  /** Glanced off, never a wreck (GIANTS' hollow: at 2° into it at Mach 9.6 a wall's 110 m/s limit wrecked whoever brushed it). */
  soft?: boolean
  /** A course rock's index in World's fixed list (≥ 0), so a crash can break it; −1 for anything else. */
  fixedI?: number
}

/** YAKOU's districts' haze, × (1 + this) per channel: downtown its own, the old town warm, the bay pink, the rain
 *  quarter teal. */
const CITY_TINTS: [number, number, number][] = [[0, 0, 0], [0.4, 0.7, -0.6], [1.3, -0.25, 0.55], [-0.75, 1.5, -0.35], [-0.6, -0.2, -0.35]]
const CITY_DA = { d1: 0 as District, d2: 0 as District, t: 1 }
/** YAKOU: the camera's velocity (m/s, xz) — the road's motion blur (cityRoad). */
const CITY_VEL_U = { uCityVel: { value: new THREE.Vector2() } }
const CITY_PREV = new THREE.Vector3(), CITY_V2 = new THREE.Vector2()
const CITY_TMP = new THREE.Vector3()

/** A texture's 1×1 mean exactly as the ground's shader samples it — texture2D(t, vec2(0.5), 20.0) — drawn once into a
 *  float target and read back (the same texture, so the same sampler and mips: the same value). Into `out`. */
function texMean(renderer: THREE.WebGLRenderer, tex: THREE.Texture, out: THREE.Vector4): void {
  const float = renderer.extensions.has('EXT_color_buffer_float')
  const rt = new THREE.WebGLRenderTarget(1, 1, { type: float ? THREE.FloatType : THREE.UnsignedByteType, depthBuffer: false })
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: tex } }, depthTest: false, depthWrite: false, toneMapped: false,
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; void main() { gl_FragColor = texture2D(t, vec2(0.5), 20.0); }',
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat), scene = new THREE.Scene(), was = renderer.getRenderTarget()
  quad.frustumCulled = false; scene.add(quad)
  try {
    renderer.setRenderTarget(rt); renderer.render(scene, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)) // (a real camera: three updates its projection under reversed depth)
    if (float) { const px = new Float32Array(4); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); out.set(px[0], px[1], px[2], px[3]) }
    else { const px = new Uint8Array(4); renderer.readRenderTargetPixels(rt, 0, 0, 1, 1, px); out.set(px[0] / 255, px[1] / 255, px[2] / 255, px[3] / 255) }
  } finally { renderer.setRenderTarget(was); rt.dispose(); mat.dispose(); quad.geometry.dispose() }
}

/** A landform's radius at height t (0 foot … 1 top) in direction th, with its skirt — World.surfaceAt's test. */
function skirtRad(prof: (th: number, t: number) => number, th: number, t: number, r: number, sk: number): number { return r * prof(th, t) * 0.97 + sk * (1 - t) }

export class World {
  readonly group = new THREE.Group()
  readonly sky: THREE.Mesh
  readonly hills: THREE.Mesh
  readonly ground: GroundUniforms = {
    uCraft: { value: new THREE.Vector3() },
    uShadow: { value: new THREE.Vector2() },
    uShadowK: { value: 0 },
    uFwd: { value: new THREE.Vector2(0, 1) },
    uBoost: { value: 0 },
    uEngCol: { value: new THREE.Vector3(1.4, 0.55, 0.18) },
    uSpeed: { value: 0 },
    uTime: { value: 0 },
    tSand: { value: null },
    tClay: { value: null },
    tGravel: { value: null },
    // (Black till the textures are in: what the empty texture three binds in their place read.)
    uMeanSand: { value: new THREE.Vector4(0, 0, 0, 1) },
    uMeanClay: { value: new THREE.Vector4(0, 0, 0, 1) },
    uMeanGravel: { value: new THREE.Vector4(0, 0, 0, 1) },
    tTrack: { value: null },
    tLane: { value: LANE_NONE },
    uCloudOff: { value: new THREE.Vector2() },
    uCloudShadow: { value: 1 },
    tNoise: { value: NOISE_TEX },
    uAurT: AUR_T,
    uTrackBox: { value: new THREE.Vector4(0, 0, 1, 1) },
    uTrackOn: { value: 0 },
    uDetail: { value: 1 },
    /** How strongly a normal map's tilt bends the sky fill (tests: 0). */
    uSkyBK: { value: 2 },
  }
  private readonly rings: { mesh: THREE.Mesh; snap: { value: THREE.Vector2 }; step: number }[] = []
  private readonly wrapped: Wrapped[] = []
  /** near()'s candidate list (Wrapped.candidates). */
  private nearBuf = new Int32Array(0)
  private populateFn: ((pause: () => Promise<void>) => Promise<void>) | null = null
  /** Place the world's shapes (see the constructor): once, straight after it, before anything else asks. */
  async populate(pause: () => Promise<void> = () => Promise.resolve()): Promise<void> {
    const f = this.populateFn
    this.populateFn = null
    if (f) await f(pause)
  }
  /** Fixed rocks (the course's spires): not wrapped, always there. */
  private readonly fixed: { x: number; z: number; r: number; h: number; yaw: number; by: number; prof: Profile; big?: boolean; gone?: boolean; set?: StaticSet; si?: number; solidAlways?: boolean; own?: THREE.Object3D }[] = []
  spikeMat: THREE.MeshStandardMaterial | null = null
  private fixedProf: Profile = () => 1
  private pebbles: THREE.InstancedMesh | null = null
  canopy: THREE.InstancedMesh | null = null
  /** YAKOU's buildings (src/cityview.ts), drawn round the camera; solid through near/topAt/surfaceAt. */
  readonly city: CityView | null = CITY ? new CityView() : null
  /** YAKOU's trains (src/citytrain.ts). */
  readonly cityTrain: CityTrains | null = CITY ? new CityTrains() : null
  /** THUNDERHEAD: its fallen trees' collisions (main.ts sets it). */
  stormNear: ((x: number, z: number, y: number, range: number, out: Obstacle[], n: number) => number) | null = null
  /** LOST CITY: its ruins' collisions (main.ts sets it). */
  ruinsNear: ((x: number, z: number, y: number, range: number, out: Obstacle[], n: number) => number) | null = null
  /** EJECTA's bombs' debris (src/eruption.ts — hooked by main.ts). */
  /** YAKOU: how much of the rain quarter the camera is in (0…1, eased): its rain (main.ts). */
  cityRain = 0
  /** How far into a shrine hill the camera is (0…1, eased): its sound. */
  cityShrine = 0
  private cityT = -1
  private cityVt: number | undefined
  /**
   * MONSOON's canopy: only the crowns the camera can see drawn — each crown's wrapped place within the field's reach and
   * inside the view cone (`fx, fz, cosHalf`: main.ts viewCone; −2, no cone), all within 300 m, packed to the front with
   * their placement texels (aCanI). All 2,000 were drawn every frame, the ~70% behind and beside the camera too: on the
   * weak-GPU stand-in 408k vertices a frame on LOW (the coordinator's profile). (Not a shadow caster: no shadow pass to keep.)
   */
  cullCanopy(cam: THREE.Vector3, fx: number, fz: number, cosHalf: number): void {
    const c = this.canopy, C = c?.userData.cull as { all: Float32Array; n: number; tile: number; ci: THREE.InstancedBufferAttribute } | undefined
    if (!c || !C || !c.visible) return
    const M = c.instanceMatrix.array as Float32Array, I = C.ci.array as Float32Array, all = C.all, T = C.tile, R = T * 0.48
    let k = 0
    for (let i = 0; i < C.n; i++) {
      const o = i * 16, ox = all[o + 12], oz = all[o + 14]
      const x = ox + T * Math.floor((cam.x - ox) / T + 0.5), z = oz + T * Math.floor((cam.z - oz) / T + 0.5)
      const dx = x - cam.x, dz = z - cam.z, d2 = dx * dx + dz * dz
      // (Its reach: the crown's lumps spread ~1.3 × its radius.)
      const r = Math.sqrt(all[o] * all[o] + all[o + 2] * all[o + 2]) * 1.3
      if (d2 > (R + r) * (R + r)) continue
      const d = Math.sqrt(d2)
      if (d > 300 + r && dx * fx + dz * fz < cosHalf * d - r) continue
      if (k !== i) M.set(all.subarray(o, o + 16), k * 16)
      I[k++] = i
    }
    c.count = k
    uploadFirst(c.instanceMatrix, k * 16)
    uploadFirst(C.ci, k)
  }
  /** Tests (same-page A/Bs): MONSOON's canopy drawing the Sculta crown or the old one, on the tier it is on. */
  setEnvCanopy(on: boolean): void {
    const c = this.canopy, E = c?.userData.env as { oldFull: THREE.BufferGeometry; oldLow: THREE.BufferGeometry; newFull: THREE.BufferGeometry; newLow: THREE.BufferGeometry } | undefined
    if (!c || !E) return
    const low = c.geometry === c.userData.low
    c.userData.full = on ? E.newFull : E.oldFull; c.userData.low = on ? E.newLow : E.oldLow
    c.geometry = low ? c.userData.low : c.userData.full
  }
  /** MONSOON's canopy placed for this frame's camera (see placepass.ts). Before the frame is drawn. */
  placeCanopy(renderer: THREE.WebGLRenderer, cam: THREE.Vector3): void {
    const c = this.canopy, pass = c?.userData.place as PlacePass | undefined
    if (!c || !pass || !c.visible || !this.group.visible) return
    ;(pass.mat.uniforms.uCam.value as THREE.Vector3).copy(cam)
    pass.render(renderer)
  }
  private ringNear: THREE.Mesh | null = null
  private ringNearLow: THREE.Mesh | null = null
  /** The map's ground (see the constructor) and its centre. */
  mapGround: THREE.Mesh | null = null
  private readonly mapSnap = { value: new THREE.Vector2() }
  /** Centre the map's ground on (x, z) — snapped to two of its cells, as the rings are, so it does not swim. */
  mapGroundAt(x: number, z: number): void { this.mapSnap.value.set(Math.round(x / 160) * 160, Math.round(z / 160) * 160) }
  /** The view's terrain rings (not the map's). */
  isRing(o: THREE.Object3D): boolean { return this.rings.some((r) => r.mesh === o) }
  /** A ring's skirt (skirtGeometry), `depth` m at most: its child, so shown and hidden with it, off the map's layer. */
  private skirt(ring: THREE.Mesh, step: number, cells: number, snap: { value: THREE.Vector2 }, drop: number, mode: number, depth: number): void {
    const m = new THREE.Mesh(skirtGeometry(step, cells), terrainMaterial(this.ground, snap, drop, mode, false, true))
    ;(m.material as THREE.ShaderMaterial).uniforms.uSkirt.value = depth
    m.frustumCulled = false
    ring.add(m)
  }
  private seracM: THREE.MeshStandardMaterial | null = null
  /** A mountain's seracs' ice (src/icefall.ts): the glaciers' own, paler, snow-capped. */
  /** SULPHUR SPRINGS' chimneys (src/fumarole.ts): their crust in their own vertex colours, the world's light and fog. */
  chimneyMat(both = false): THREE.MeshStandardMaterial {
    const k = both ? 1 : 0
    if (!this.chimneyM[k]) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: true, side: both ? THREE.DoubleSide : THREE.FrontSide })
      patchStandard(m, { shadow: true, detail: true })
      patchLodDither(m)
      this.chimneyM[k] = m
    }
    return this.chimneyM[k]!
  }
  private chimneyM: (THREE.MeshStandardMaterial | null)[] = [null, null]
  /** SULPHUR SPRINGS' chimneys: smooth crust (faceted, they read as obelisks), a fill of the bright floor's light in their
   *  shade (passed at 36 m, their shade side was near black — the art critic). */
  crustMat(): THREE.MeshStandardMaterial {
    if (!this.crustM) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0, flatShading: false })
      patchStandard(m, { shadow: true, detail: true })
      patchLodDither(m)
      const prev = m.onBeforeCompile
      m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * ' + (SULPH ? '0.08' : '0.15') + ';') }
      m.customProgramCacheKey = () => 'sulphur-crust'
      this.crustM = m
    }
    return this.crustM
  }
  private crustM: THREE.MeshStandardMaterial | null = null
  /** GIANTS' hollow giant: its wood glowing a little of its own (the mouth's pale cut face, the heartwood, the ember
   *  band) — inside, out of the sun and under the roof, any colour read as pure black (the art critic, round 2). */
  hollowMat(): THREE.MeshStandardMaterial {
    if (!this.hollowM) {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, flatShading: false, side: THREE.DoubleSide })
      patchStandard(m, { shadow: true, detail: true })
      patchLodDither(m)
      const prev = m.onBeforeCompile
      m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * 0.35;') }
      m.customProgramCacheKey = () => 'giants-hollow'
      this.hollowM = m
    }
    return this.hollowM
  }
  private hollowM: THREE.MeshStandardMaterial | null = null
  seracMat(): THREE.MeshStandardMaterial {
    if (!this.seracM) {
      const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3, metalness: 0, flatShading: true })
      patchStandard(m, { ice: true, serac: true, shadow: true, detail: true })
      patchLodDither(m)
      this.seracM = m
    }
    return this.seracM
  }
  private spireGeo: THREE.BufferGeometry | null = null
  mesaMat: THREE.Material | null = null
  /** The landforms' material, made the same way each time: a twin of mesaMat for plain meshes (the gorge's walls) —
   *  one material drawn on both instanced and plain meshes swaps its program twice every frame (three re-derives and
   *  re-keys it each swap). The twin shares the compiled programs (same key), so nothing new compiles. */
  static landformMat(): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92, metalness: 0, flatShading: true })
    if (BIOME === 'ice') { m.roughness = 0.3; patchStandard(m, { ice: true, shadow: true, detail: true }) }
    else if (BIOME === 'lava') { m.roughness = 0.85; patchStandard(m, { lava: true, shadow: true, detail: true }) }
    else if (BIOME === 'forest' || BIOME === 'jungle') { m.roughness = 0.8; m.flatShading = true; patchStandard(m, { forest: true, aur: AUR_T, shadow: true, detail: true }) }
    else patchStandard(m, { strata: true, shadow: true, detail: true })
    return m
  }
  /** A twin of mesaMat (patched the same, lod dither included) for plain meshes. */
  mesaTwin(): THREE.Material { const m = World.landformMat(); patchLodDither(m); return m }
  readonly sunLight: THREE.DirectionalLight
  /** The far ring for the gorge's land (on only with it). */
  private farLand: THREE.Mesh | null = null
  private ultraLand: THREE.Mesh | null = null
  private farPlain: THREE.Mesh | null = null
  /** The middle ring (60 m cells out to 12 km, 315k triangles in one draw) and its LOW stand-in: 120 m cells, a
   *  quarter of the triangles. Out there a 120 m cell still follows every dune and mesa shoulder you can see. */
  private ringMid: THREE.Mesh | null = null
  private ringMidLow: THREE.Mesh | null = null
  /** A material that draws a mesh of its own as this world's ground (its look; the mesh's own heights). */
  groundLook(): THREE.ShaderMaterial { return terrainMaterial(this.ground, { value: new THREE.Vector2() }, 0, 3) }
  /** A crater's bowl (main.ts): its own mesh drawn as the ground, worn track and all; rock in its steep walls. */
  craterLook(): THREE.ShaderMaterial { return terrainMaterial(this.ground, { value: new THREE.Vector2() }, 0, 5) }
  /** The ground's look for the gorge's arches: rock all over, the world's cap on top. */
  archLook(): THREE.ShaderMaterial { return terrainMaterial(this.ground, { value: new THREE.Vector2() }, 0, 4) }
  /** Ask every wrapped item's veto again (the gorge's land has arrived: what may stand where has changed). */
  /** Every copy's veto and base height asked again (the land under them changed). */
  revetoAll(): void { for (const w of this.wrapped) for (const it of w.items) { (it as { vx?: number }).vx = NaN; it.bx = NaN } }
  envTexture: THREE.Texture | null = null

  /**
   * clear(x, z, r): false where a mesa of radius r must not stand (the race course corridor).
   * keepOff(x, z, r): true where a boulder must not be (the racing line itself).
   */
  constructor(clear: (x: number, z: number, r: number) => boolean = () => true, keepOff: ((x: number, z: number, r: number) => boolean) | null = null, clutterOff: ((x: number, z: number, r: number) => boolean) | null = null, clutterHeight: ((x: number, z: number) => number) | null = null) {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), skyMaterial(false))
    this.sky.renderOrder = -10
    this.sky.frustumCulled = false
    this.group.add(this.sky)
    this.hills = mountains()
    this.group.add(this.hills)

    const specs: [number, number, number, number][] = [
      [12.5, 256, 0, 0],
      [60, 400, 1500, 1.2],
      [400, 120, 11600, 6],
    ]
    for (const [step, cells, hole, drop] of specs) {
      const snap = step === 60 ? RING2_C : { value: new THREE.Vector2() }
      const mesh = new THREE.Mesh(ringGeometry(step, cells, hole, step === 12.5 ? 32 : step === 60 ? 40 : 15), terrainMaterial(this.ground, snap, drop, step === 400 ? 1 : 0))
      blockCull(mesh, snap)
      this.skirt(mesh, step, cells, snap, drop, step === 400 ? 1 : 0, step === 400 ? 1800 : step === 60 ? 900 : 250)
      mesh.frustumCulled = false
      this.rings.push({ mesh, snap, step: step * 2 })
      this.group.add(mesh)
      if (step === 60) this.ringMid = mesh
      if (step === 12.5) this.ringNear = mesh
    }
    {
      // LOW's near ring: the same 1.6 km at 25 m, a quarter of the vertices. (The ground's shortest wave is 444 m:
      // across 25 m the mesh strays under 0.1 m from it, ~1 m on the steepest jump mound; each vertex runs the
      // whole height function three times, and the 12.5 m ring was a third of a weak GPU's frame.)
      const snap = { value: new THREE.Vector2() }
      const mesh = new THREE.Mesh(ringGeometry(25, 128, 0, 16), terrainMaterial(this.ground, snap, 0, 0))
      blockCull(mesh, snap)
      this.skirt(mesh, 25, 128, snap, 0, 0, 300)
      mesh.frustumCulled = false
      mesh.visible = false
      this.ringNearLow = mesh
      this.rings.push({ mesh, snap, step: 50 })
      this.group.add(mesh)
    }
    {
      // (Its own snap: snapped to its own 240 m, and sunk 3 m, not 1.2: its coarser cells must stay under the
      //  near ring where the two overlap, 1.5–1.6 km out.)
      const snap = { value: new THREE.Vector2() }
      const mesh = new THREE.Mesh(ringGeometry(120, 200, 1500, 20), terrainMaterial(this.ground, snap, 3, 0))
      blockCull(mesh, snap)
      this.skirt(mesh, 120, 200, snap, 3, 0, 1000)
      mesh.frustumCulled = false
      mesh.visible = false
      this.ringMidLow = mesh
      this.rings.push({ mesh, snap, step: 240 })
      this.group.add(mesh)
    }

    // A far ring for the gorge's land (src/land.ts), only while it is on: the land reaches past the last ring,
    // and from high up it was cut off along a square.
    {
      const snap = { value: new THREE.Vector2() }
      const mesh = new THREE.Mesh(ringGeometry(1200, 100, 22200, 10), terrainMaterial(this.ground, snap, 12, 2))
      blockCull(mesh, snap)
      // (No skirt on the far rings: at 60 km the ground ends where no land goes on, and the painted ranges' foot shows
      //  past it — a skirt there hung a pale wall across the horizon that stopped dead where the land did.)
      mesh.frustumCulled = false
      this.farLand = mesh
      mesh.visible = false
      this.rings.push({ mesh, snap, step: 2400 })
      this.group.add(mesh)
    }
    // Under them all, out to the horizon, the plain: flat, in the ground's colour under the haze — 8 km cells from
    // ±16 km (under the 400 m ring's edge, whatever the two snaps) to ±160 km, ~3,200 triangles of a shader that is all
    // fog. (The rings past 24 km draw only land; where the land didn't go on — out of a valley's
    // mouth, past the region's edge — the ground stopped there and the painted ranges' hazy foot showed as a flat bright
    // band under them.) Only with the free mountain on: the other worlds' horizons are theirs.
    {
      const snap = { value: new THREE.Vector2() }
      const mesh = new THREE.Mesh(ringGeometry(8000, 40, 17000, 5), terrainMaterial(this.ground, snap, 0, 0, false, false, true))
      blockCull(mesh, snap)
      mesh.frustumCulled = false
      mesh.visible = false
      this.farPlain = mesh
      this.rings.push({ mesh, snap, step: 8000 })
      this.group.add(mesh)
    }
    // …and past it, 60–150 km, the land at 960 m: a mountain range stands on the horizon from the gorge. Only where
    // there is land (the rest discarded): one draw, while a land is on.
    {
      const snap = { value: new THREE.Vector2() }
      const mesh = new THREE.Mesh(ringGeometry(3600, 84, 60000, 12), terrainMaterial(this.ground, snap, 30, 2, true))
      blockCull(mesh, snap)
      mesh.frustumCulled = false
      this.ultraLand = mesh
      mesh.visible = false
      this.rings.push({ mesh, snap, step: 7200 })
      this.group.add(mesh)
    }
    this.pebbles = pebbles(1800, 1500)
    this.pebbles.name = 'pebbles'
    this.group.add(this.pebbles)
    // The map's own ground (main.ts renderMap: layer 1 only): one 10 km grid at 80 m round the map's centre. (It drew
    // the view's rings — the 12.5 m one's 66k vertices among them — every other frame for a 212 × 322 px panel.)
    {
      const mesh = new THREE.Mesh(ringGeometry(80, 128, 0, 16, true), terrainMaterial(this.ground, this.mapSnap, 0, 0))
      blockCull(mesh, this.mapSnap)
      mesh.frustumCulled = false
      mesh.layers.set(1)
      this.mapGround = mesh
      this.group.add(mesh)
    }
    this.deck = CFOREST ? cfCloudSea((this.sky.material as THREE.ShaderMaterial).uniforms.uCloudOff as { value: THREE.Vector2 }, this.ground.uDetail) : cloudDeck((this.sky.material as THREE.ShaderMaterial).uniforms.uCloudOff as { value: THREE.Vector2 })
    this.group.add(this.deck)
    // CLOUD FOREST's sea in MONSOON's open world (its other pages: FREE ROAM, HUNT — main.ts shows it near the region).
    if (CF_FREE) { this.cfSea = cfCloudSea((this.sky.material as THREE.ShaderMaterial).uniforms.uCloudOff as { value: THREE.Vector2 }, this.ground.uDetail); this.cfSea.visible = false; this.group.add(this.cfSea) }
    if (BIOME === 'jungle') { this.canopy = canopy(2000, 4400, this.ground, AUR_T); this.canopy.name = 'canopy'; this.group.add(this.canopy) }
    // YAKOU: the city stands instead of the painted ranges and the pebbles.
    if (this.cityTrain) this.group.add(this.cityTrain.group)
    if (this.city) { this.group.add(this.city.group); this.hills.visible = false; this.pebbles.visible = false }

    const mesaMat = World.landformMat()
    const ICE = BIOME === 'ice', LAVA = BIOME === 'lava', FOREST = BIOME === 'forest' || BIOME === 'jungle', JUNGLE = BIOME === 'jungle'
    const spikeMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18, metalness: 0, flatShading: true })
    patchStandard(spikeMat, { ice: true, spike: true, aur: AUR_T, shadow: true, detail: true })
    this.spikeMat = spikeMat
    patchLodDither(mesaMat); patchLodDither(spikeMat)
    const r = rng(1234)
    const kinds: [Kind, number, number][] = BIOME === 'lava'
      // CINDER: cinder cones first, a few basalt massifs (the column fields read as a city skyline).
      ? [['mesa', 160, 2200], ['butte', 520, 1000], ['spire', 70, 900]]
      : JUNGLE
      // MONSOON: the canopy nearly everywhere, emergents standing over it, karst towers now and then.
      ? [['mesa', 240, 1700], ['butte', 1300, 320], ['spire', 900, 340]]
      : BIOME === 'forest'
      // VERDANT is a forest: groves everywhere, giant trees often, granite domes now and then.
      ? [['mesa', 360, 1500], ['butte', 1000, 380], ['spire', 520, 420]]
      : [
          // (×4: the world now wraps every 72 km, so the 130 km sprint overlaps itself less.)
          ['mesa', 680, 1300],
          ['butte', 240, 900],
          ['spire', 200, 600],
        ]
    // (The placing — thousands of shapes checked against the course and each other, their LOD pairs built
    // — runs in populate(), in steps: done here it was one long task, a freeze of the world being flown
    // when this one boots behind it. Same random sequence, same world.)
    this.populateFn = async (pause: () => Promise<void>) => {
      // (YAKOU has no landforms or clutter: its buildings are the city's own, src/citylayout.ts.)
      if (CITY) return
      const all: Placed[] = []
      const GN = 16, GC = TILE / GN, grid = new Map<number, Placed[]>()
      let maxR = 0
      this.mesaMat = mesaMat
      for (const [kind, count, spacing] of kinds) {
        // One instanced mesh per shape archetype; items are dealt across them at random.
        const ws: Wrapped[] = []
        for (let v = 0; v < (ICE ? ICE_VARIANTS : LAVA ? LAVA_VARIANTS : JUNGLE ? JUNGLE_VARIANTS : FOREST ? FOREST_VARIANTS : MESA_VARIANTS)[kind]; v++) {
          const seed = kind.length * 31 + 7 + v * 101
          const { geo, prof } = ICE || LAVA || FOREST ? landGeometry(kind, seed, v) : mesaCached(kind, seed, v)
          if (kind === 'spire' && v === 0) { this.spireGeo = geo; this.fixedProf = prof }
          ws.push(new Wrapped(geo, ICE && kind === 'spire' ? spikeMat : mesaMat, TILE, 16500, 0.06, prof, true, null, 20000))
        }
        let placed = 0, tries = 0
        while (placed < count && tries++ < count * 80) {
          // (A pause every 2,048 tries: a gorge's land covers much of its world, most tries there fail fast, and
          //  pausing every 512 was most of the world's boot.)
          if ((tries & 511) === 0) await pause()
          const ox = r() * TILE
          const oz = r() * TILE
          const sx = ((ox + TILE / 2) % TILE) - TILE / 2
          const sz = ((oz + TILE / 2) % TILE) - TILE / 2
          const v = Math.floor(r() * ws.length)
          let rad: number, h: number
          if (kind === 'mesa') {
            rad = 160 + r() * 520; h = 110 + r() * 260
            if (v === 1) h *= 1.25 // tiers need height to read
            if (v === 2) rad *= 1.15
            if (v === 4) h *= 0.8
          } else if (kind === 'butte') { rad = 90 + r() * 160; h = 160 + r() * 140; if (v === 1) { rad *= 0.8; h *= 1.2 } }
          else { rad = 35 + r() * 50; h = 140 + r() * 170; if (v === 2) h *= 1.15 }
          if (ICE) {
            if (kind === 'mesa') { rad *= 1.15; h *= 0.75 }
            else if (kind === 'spire') { rad *= 0.8; h *= 1.25 }
            else { rad *= 1.35; h *= 0.55 } // seracs: squat blocks, not towers
            // Ice comes in every size: small bergs to giants (skewed small, a few huge).
            const sc = 0.45 + 2.0 * Math.pow(r(), 2.2)
            rad *= sc; h *= 0.6 + 0.4 * sc
          }
          if (JUNGLE) {
            // Karst towers tall and narrow; the canopy a few hundred metres across, 70-120 m; emergents over it.
            if (kind === 'mesa') { rad *= 0.5; h *= 1.25 }
            else if (kind === 'butte') { rad *= 1.15; h = 85 + r() * 50 }
            else { rad *= 0.85; h = 120 + r() * 70 }
            const sc = 0.6 + 1.2 * Math.pow(r(), 2)
            rad *= sc; h *= 0.75 + 0.25 * sc
          } else if (FOREST) {
            // Domes broad and rounded; groves a few hundred metres across and 60-120 m tall; giant trees.
            if (kind === 'mesa') { rad *= 1.0; h *= 0.75 }
            else if (kind === 'butte') { rad *= 0.7; h = 80 + r() * 80 }
            else { rad *= 0.55; h *= 0.75 }
            const sc = 0.55 + 1.5 * Math.pow(r(), 2)
            rad *= sc; h *= 0.7 + 0.3 * sc
          }
          if (LAVA) {
            // Massifs wide and low; cones broad (their slopes flare); stacks tall. Any size.
            if (kind === 'mesa') { rad *= 1.7; h *= 1.3 } // big volcanoes, broad slopes
            else if (kind === 'butte') { rad *= 1.8; h *= 0.9 }
            else { rad *= 1.0; h *= 0.28 } // stacks: squat crags (tall hex towers read as skyscrapers)
            const sc = 0.5 + 1.8 * Math.pow(r(), 2)
            rad *= sc; h *= 0.6 + 0.4 * sc
          }
          if (!clear(sx, sz, rad * (ICE && kind === 'spire' ? 2.4 : 1.6))) continue
          // (Against the ones placed nearby only — a grid on the wrapped plane, searched as far as the
          // largest gap any of them could need — not against every one: the same answers, ~1,100 shapes
          // each checked against all the others was most of the world's build.)
          let ok = true
          const reach = spacing + (maxR + rad) * 1.2, kc = Math.ceil(reach / GC) + 1
          const gx = Math.floor(ox / GC), gz = Math.floor(oz / GC)
          // (Wider than the grid: every cell once.)
          const lo = 2 * kc + 1 >= GN ? -(GN >> 1) : -kc, hi = 2 * kc + 1 >= GN ? lo + GN - 1 : kc
          for (let ix = lo; ix <= hi && ok; ix++) for (let iz = lo; iz <= hi && ok; iz++) {
            const cell = grid.get(((gx + ix) % GN + GN) % GN * GN + ((gz + iz) % GN + GN) % GN)
            if (cell) for (const o of cell) {
              let dx = Math.abs(o.ox - ox); dx = Math.min(dx, TILE - dx)
              let dz = Math.abs(o.oz - oz); dz = Math.min(dz, TILE - dz)
              if (Math.hypot(dx, dz) < spacing + (o.r + rad) * 1.2) { ok = false; break }
            }
          }
          if (!ok) continue
          const it: Placed = newPlaced(ox, oz, rad, h, r() * 6.28)
          ws[v].items.push(it)
          all.push(it)
          maxR = Math.max(maxR, rad)
          { const key = gx * GN + gz; let cell = grid.get(key); if (!cell) grid.set(key, (cell = [])); cell.push(it) }
          placed++
        }
        for (const w of ws) {
          w.finish()
          this.wrapped.push(w)
          this.group.add(w.node)
          await pause()
        }
      }

      // Boulders: knee-to-roof high.
      const bGeo = new THREE.IcosahedronGeometry(1, 1)
      {
        const p = bGeo.attributes.position as THREE.BufferAttribute
        for (let i = 0; i < p.count; i++) {
          const k = 1 + 0.25 * Math.sin(p.getX(i) * 5 + p.getZ(i) * 3)
          p.setXYZ(i, p.getX(i) * k, p.getY(i) * 0.75 * k, p.getZ(i) * k)
        }
      }
      const bg = bGeo.toNonIndexed()
      bg.computeVertexNormals()
      bg.name = 'boulder'
      // (Each world's own stone: RED MESA's red sandstone with its strata everywhere, under POLAR SHELF's twilight it was a
      //  black lump on the snow — round 5's art critic, 'pure-black flakes'.)
      const bCol = ICE ? 0x9aa4b8 : LAVA ? 0x302826 : JUNGLE ? 0x5d6457 : FOREST ? 0x7a776e : 0x8a3a1c
      const bMat = new THREE.MeshStandardMaterial({ color: bCol, roughness: 0.95, flatShading: true })
      // (A fill matched to each world's ground, as the scattered props have: under POLAR SHELF's twilight a boulder's only
      //  light was the weak sky, and it read as a black lump on the bright snow.)
      bMat.emissive.set(bCol).multiplyScalar((ICE ? 0.5 : JUNGLE ? 0.4 : LAVA ? 0.25 : 0.18) * (0.12 + 0.88 * DAYK))
      patchStandard(bMat, BIOME === 'desert' || BIOME === 'space' ? { strata: true, shadow: true, detail: true } : { shadow: true, detail: true })
      patchLodDither(bMat)
      const bw = new Wrapped(bg, bMat, 6000, 2400, 0.12, () => 0.92, false, keepOff, 3000)
      let bt = 0
      while (bw.items.length < 80 && bt++ < 4000) {
        const ox = r() * 6000
        const oz = r() * 6000
        const rad = 3 + Math.pow(r(), 2) * 9
        bw.items.push(newPlaced(ox, oz, rad, rad, r() * 6.28))
      }
      bw.finish()
      this.wrapped.push(bw)
      this.group.add(bw.node)
      await pause()

      // The near field everywhere, not only along the course: the same clumps of shards, lone blocks and
      // stands of trees that line the track (src/main.ts, the course's near field), dealt across a 12 km
      // tile that repeats, kept off the racing corridor. Full shapes near, simplified twins far.
      if (clutterOff) {
        const TILE = 12000
        const ws: Wrapped[] = []
        for (const kind of ['butte', 'spire'] as const) for (let v = 0; v < 3; v++) {
          const { geo, prof } = landGeometry(kind, kind.length * 31 + 7 + v * 101, v)
          // (MONSOON's mist hides it past ~3 km; elsewhere it rises from the haze by 4.5 km.)
          const far = JUNGLE ? 3200 : 4600
          ws.push(new Wrapped(geo, ICE && kind === 'spire' ? spikeMat : mesaMat, TILE, far * 0.7, 0.06, prof, false, clutterOff, far, clutterHeight))
        }
        const GREEN = FOREST
        // (~8 items a km²: at ~25 a km² the solid things you can hit were everywhere — the player: "too
        // much, keep more than before but way less". The fly-through scatter carries the fullness.)
        const N = JUNGLE || BIOME === 'forest' ? 290 : 230
        for (let c = 0; c < N; c++) {
          const cx = r() * TILE, cz = r() * TILE
          const zr = r()
          const zone = GREEN ? (zr < 0.75 ? 'forest' : zr < 0.9 ? 'glacier' : 'open') : zr < 0.35 ? 'forest' : zr < 0.65 ? 'glacier' : 'open'
          const n = zone === 'forest' ? 2 + Math.floor(r() * 6) : zone === 'glacier' ? 1 + Math.floor(r() * 3) : 1 + Math.floor(r() * 2)
          const spread = 50 + r() * (zone === 'forest' ? 260 : 180)
          for (let q = 0; q < n; q++) {
            const a = r() * 6.28, d = Math.sqrt(r()) * spread
            // (In the green worlds a 'block' is a whole grove, 5-7k triangles: mostly single trees instead.)
            const pSpike = GREEN ? 0.88 : zone === 'forest' ? 0.75 : zone === 'glacier' ? 0.35 : 0.3
            const roll = r(), spike = roll < pSpike, sentinel = zone === 'forest' && roll > 0.94
            const sc = 0.4 + 1.6 * r()
            let rad = sentinel ? 30 + r() * 15 : spike ? 6 + r() * 8 : (12 + r() * 12) * sc
            let h = sentinel ? 120 + r() * 80 : spike ? (JUNGLE ? 110 + r() * 80 : zone === 'forest' ? 45 + r() * 95 : 20 + r() * 40) * (q === 0 ? 1 : 0.55 + r() * 0.45) : GREEN ? rad * (1.3 + r() * 0.8) : (10 + r() * 16) * sc
            if (LAVA && (spike || sentinel)) { h *= 0.3; rad *= 1.5 }
            const kind = spike || sentinel ? 1 : 0
            const wi = kind * 3 + Math.floor(r() * 2.999), ox = (cx + Math.cos(a) * d + TILE) % TILE, oz = (cz + Math.sin(a) * d + TILE) % TILE, yaw = r() * 6.28
            ws[wi].items.push(newPlaced(ox, oz, rad, h, yaw, spike || sentinel ? 0 : r() * 0.35))
          }
        }
        for (const w of ws) { w.finish(); this.wrapped.push(w); this.group.add(w.node); await pause() }
      }
    }
    // (The course's hour: the sun's colour and strength, from the same light as the sky.)
    this.sunLight = new THREE.DirectionalLight(new THREE.Color(LIGHT.sunCol[0], LIGHT.sunCol[1], LIGHT.sunCol[2]).multiplyScalar(1 / 2.4), 3.0 * (LIGHT.sunCol[0] + LIGHT.sunCol[1] + LIGHT.sunCol[2]) / 6.43)
    this.sunLight.position.set(SUN_DIR[0], SUN_DIR[1], SUN_DIR[2])
    // Arrived by night (src/terrain.ts SUN_EL): the sun under the horizon lights nothing, and the ground's bounce is
    // a glimmer — the craft shone as if by day. (Only arrivals: AURORA's pre-dawn sun lights the craft on purpose.)
    const nightK = SUN_EL === null && !STORM && !BLACKI ? 1 : THREE.MathUtils.smoothstep(SUN_DIR[1], -0.1, 0.2)
    this.sunLight.intensity *= nightK
    this.group.add(this.sunLight)
    this.group.add(this.sunLight.target)
    // (On every layer: each pass — the shadow camera sees only casters, the minimap only its layer — gathers the
    //  lights its camera can see, and a different set from the last pass made every lit material look its program
    //  up again: ~15 lookups a frame. Audit, 2026-11-29.)
    this.sunLight.layers.enableAll()
    // Fill: the sky from above, the ground's bounce from below — shaded rock was pitch black with the
    // sun the only light (a mesa's far face read as a hole cut in the view).
    {
      const sky = new THREE.Color(LIGHT.zenith[0], LIGHT.zenith[1], LIGHT.zenith[2]).lerp(new THREE.Color(LIGHT.horizon[0], LIGHT.horizon[1], LIGHT.horizon[2]), EMBER_COOL ? 0.3 : 0.55)
      // (By night the moon's cold light too, as the ground has it: src/terrain.ts MOONFILL.)
      if (SUN_EL !== null || STORM || BLACKI) sky.add(new THREE.Color(0.06, 0.075, 0.12).multiplyScalar(1 - nightK))
      const ground = BIOME === 'ice' ? new THREE.Color(0.55, 0.6, 0.72) : BIOME === 'lava' ? new THREE.Color(0.3, 0.09, 0.03) : BIOME === 'forest' ? new THREE.Color(0.2, 0.28, 0.1) : BIOME === 'jungle' ? new THREE.Color(0.06, 0.1, 0.04) : BIOME === 'city' ? new THREE.Color(0.3, 0.12, 0.35) : new THREE.Color(0.6, 0.32, 0.16)
      const k = BIOME === 'ice' ? 0.45 : BIOME === 'lava' ? 0.6 : BIOME === 'forest' ? 0.75 : BIOME === 'jungle' ? 0.8 : 0.9
      this.hemi = new THREE.HemisphereLight(sky, ground.multiplyScalar(THREE.MathUtils.lerp(0.3, 1, nightK)), k)
      this.hemiK = k
      this.group.add(this.hemi)
      this.hemi.layers.enableAll()
    }
  }

  /** Tests (same-page A/Bs): every landform set drawing a shape with Sculta props (VERDANT's trees, MONSOON's crowns) rebuilt
   *  with them on or off. The collision is the same either way (the profiles come from the same tree lists). */
  setEnvShapes(on: boolean): Promise<void> {
    ENV_ON.on = on
    const f = (g: THREE.BufferGeometry) => { const m = /^(?:forest|jungle):(mesa|butte|spire)(\d)$/.exec(g.name); return m ? landGeometry(m[1] as Kind, m[1].length * 31 + 7 + +m[2] * 101, +m[2], on).geo : null }
    return Promise.all([...this.wrapped.map((w) => w.reshape(f)), ...this.statics.map((s) => s.reshape(f))]).then(() => undefined)
  }

  /** The real cloud layer (FREE ROAM, climbing). */
  deck!: THREE.Mesh
  /** CLOUD FOREST's sea in MONSOON's open world (CF_FREE pages). */
  cfSea: THREE.Mesh | null = null
  /** The sky's fill light (dims in space: src/space.ts). */
  hemi!: THREE.HemisphereLight
  hemiK = 1
  /** Rocks that stand where they are put (the course's spires). */
  /** Everything the course placed (spires, trackside landforms): hidden in HUNT, where you fly the
   *  open world — from the air they were rows along a course you are not on, and they did not wrap
   *  with the world (a jump every 72 km that looked like a reset). */
  readonly courseRocks = new THREE.Group()
  /** CANYON RUN's walls, when the course has them (main.ts sets it). */
  canyon: Canyon | null = null
  /** Whether it stands now (CANYON RUN's race, or the open world; not other RED MESA races). */
  canyonOn = false
  private readonly statics: StaticSet[] = []
  get courseOn(): boolean { return this.courseRocks.visible }
  set courseOn(v: boolean) { this.courseRocks.visible = v }
  /** The course's own obstacles (its spires — `look` another shape: AVALANCHE's seracs, src/icefall.ts). */
  addFixed(list: { x: number; z: number; r: number; h: number }[], look?: { geo: THREE.BufferGeometry; prof: Profile; sink?: number; serac?: boolean; mat?: THREE.Material; unbreakable?: boolean; own?: THREE.Object3D; noRefine?: boolean }): void {
    if (!this.courseRocks.parent) this.group.add(this.courseRocks)
    // (None on a course without spires — YAKOU's: its world has no rock shapes built at all.)
    if (!list.length) return
    const q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3()
    const mats: THREE.Matrix4[] = [], at: number[] = []
    const f0 = this.fixed.length, prof = look?.prof ?? this.fixedProf
    list.forEach((o, i) => {
      const yaw = (i * 2.399) % 6.283
      const by = groundH(o.x, o.z) - (look?.sink ?? 0.06) * o.h - 3
      this.fixed.push({ ...o, yaw, by, prof, solidAlways: !!look?.unbreakable, own: look?.own })
      mats.push(new THREE.Matrix4().compose(v.set(o.x, by, o.z), q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), sc.set(o.r, o.h, o.r)))
      at.push(o.x, o.z, o.r * 1.8 + o.h * 0.5, o.h)
    })
    const set = new StaticSet(look?.geo ?? this.spireGeo!, look?.mat ?? (look?.serac ? this.seracMat() : this.mesaMat!), mats, at, !!look?.noRefine)
    for (let k = 0; k < list.length; k++) { this.fixed[f0 + k].set = set; this.fixed[f0 + k].si = k }
    this.statics.push(set)
    ;(look?.own ?? this.courseRocks).add(set.node)
  }

  /** Shapes that stand with the course and are not solid (AVALANCHE's serac fields): the landforms' material, culled
   *  and faded with distance as the course's obstacles are. */
  addDecor(geo: THREE.BufferGeometry, mats: THREE.Matrix4[], at: number[], mat?: THREE.Material, noRefine = false, own?: THREE.Object3D): void {
    if (!this.courseRocks.parent) this.group.add(this.courseRocks)
    const set = new StaticSet(geo, mat ?? this.seracMat(), mats, at, noRefine)
    this.statics.push(set)
    ;(own ?? this.courseRocks).add(set.node)
  }

  /** A place's own group of shapes (addFixed/addDecor `own`): drawn and solid while it is shown, whatever the course's
   *  (GIANTS' grove: on its page in FREE ROAM too; in VERDANT's open world, with its region — docs/FREE-PLACES.md). */
  placeGroup(): THREE.Group {
    const g = new THREE.Group()
    this.group.add(g)
    return g
  }

  /** A cluster's pieces near (x, z) as obstacles, each a circle at its own place (the item at (ix, iz), radius ir, turned by
   *  yaw — c, s its cosine and sine, as near() turns into its frame). */
  private partsNear(parts: Part[], ix: number, iz: number, ir: number, c: number, s: number, x: number, z: number, range: number, t: number, big: boolean, fi: number, out: { x: number; z: number; cr: number; big: boolean; wall?: boolean; soft?: boolean; fixedI?: number }[], n: number): number {
    for (const part of parts) {
      part(t, PART)
      if (PART.r <= 0) continue
      const px = PART.x * ir, pz = PART.z * ir
      const ox = ix + px * c + pz * s, oz = iz - px * s + pz * c
      const cr = ir * PART.r * 0.97, reach = range + cr
      if ((x - ox) * (x - ox) + (z - oz) * (z - oz) > reach * reach) continue
      let o = out[n]
      if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
      o.x = ox; o.z = oz; o.cr = cr; o.big = big; o.wall = false; o.soft = false; o.fixedI = fi
      n++
    }
    return n
  }

  /**
   * FREE ROAM rides over the landforms: the height of whatever is under (x, z) — the ground, or the
   * rock there at its true profile, with a skirt at the foot (wide at the bottom, gone at the top) so
   * a wall is a steep ramp you can drive up, not a cliff you stop against.
   */
  surfaceAt(x: number, z: number, y = Infinity): number {
    // (With the gorge's land on, the world's own ground under it: the land's cliffs are not ramps — the
    //  gorge's surface below gives them their feet.)
    let top = this.canyon && this.canyonOn ? groundBase(x, z) : groundH(x, z)
    // The gorge's land (src/canyon.ts): its own ground — a cliff's foot, not a ramp; `y` the asker's height
    // (BLUE HOLLOW: over its roof, the roof's ice is ground).
    if (this.canyon && this.canyonOn) top = Math.max(top, this.canyon.surface(x, z, y))
    if (this.city) top = Math.max(top, citySurface(x, z, y))
    for (let wi = 0; wi < this.wrapped.length; wi++) {
      const w = this.wrapped[wi], items = w.items
      for (let ii = 0; ii < items.length; ii++) {
        const it = items[ii]
        if (it.grow < 0.5) continue
        // (Not up a tree: a grove's skirt was a ramp up to 320 m out — FREE ROAM drove up the forest's crowns. Trees are
        //  trunks to steer round, World.near's.)
        if ((w.prof as PartsProfile).tree) break
        const hh = it.h * it.grow
        // (Linear, ~1:1.1: a curved skirt was gentle at the foot and a wall at the lip — 90 m in one step.)
        const sk = Math.min(320, hh * 0.9)
        const dx = x - it.x, dz = z - it.z
        const reach = it.r * 2.3 + sk
        const d2 = dx * dx + dz * dz
        if (d2 > reach * reach) continue
        const c = Math.cos(it.yaw), s = Math.sin(it.yaw)
        const th = Math.atan2(dx * s + dz * c, dx * c - dz * s)
        const d = Math.sqrt(d2)
        // (The profile's radius at height t through skirtRad, not a closure here: a closure in this loop gave every
        //  landform tested — thousands a call, several calls a frame per pilot — a context of its own, ~50 MB/s of garbage
        //  in FREE ROAM.)
        const pr = w.prof, ir = it.r
        if (d >= skirtRad(pr, th, 0, ir, sk)) continue
        let t = 1
        if (d >= skirtRad(pr, th, 1, ir, sk)) {
          // The highest t the point is still inside (profiles narrow upward): bisect.
          let lo = 0, hi = 1
          for (let k = 0; k < 9; k++) { const m = (lo + hi) / 2; if (d < skirtRad(pr, th, m, ir, sk)) lo = m; else hi = m }
          t = lo
        }
        top = Math.max(top, it.by + hh * t)
      }
    }
    return top
  }

  /** The highest rock top within r of (x, z) (the ground if none): rings and flight clear it. */
  topAt(x: number, z: number, r: number): number {
    let top = groundH(x, z)
    if (this.canyon && this.canyonOn) top = Math.max(top, this.canyon.topNear(x, z, r))
    if (this.city) top = Math.max(top, cityTop(x, z, r))
    // (Indexed loops in these per-step queries: a for…of made an iterator object per set per call — garbage
    //  that added up to a GC every few frames. Audit, 2026-11-28.)
    for (let wi = 0; wi < this.wrapped.length; wi++) {
      const items = this.wrapped[wi].items
      for (let i = 0; i < items.length; i++) {
        const it = items[i]
        if (it.grow < 0.03) continue
        const reach = r + it.r * 1.8
        const dx = it.x - x, dz = it.z - z
        if (dx * dx + dz * dz < reach * reach) top = Math.max(top, it.by + it.h * it.grow)
      }
    }
    for (let fi = 0; fi < this.fixed.length; fi++) {
      const it = this.fixed[fi]
      // (Each with its group: the course's, shown in a race; a place's own, shown with it — GIANTS' grove.)
      if (it.gone || !(it.own ?? this.courseRocks).visible) continue
      const reach = r + it.r * 2
      const dx = it.x - x, dz = it.z - z
      if (dx * dx + dz * dz < reach * reach) top = Math.max(top, it.by + it.h)
    }
    return top
  }

  /** The rock standing round (cx, cz) as topAt would see it with the view there (see Wrapped.standing),
   *  without a world update: x, z, reach, top, 4 a rock, into `out` (cleared first) — only those whose
   *  top is over minTop. */
  standingAround(cx: number, cz: number, range: number, out: number[], minTop = -Infinity): void {
    out.length = 0
    for (let wi = 0; wi < this.wrapped.length; wi++) this.wrapped[wi].standing(cx, cz, range, out, minTop)
    if (this.city) cityStanding(cx, cz, range, out, minTop)
    for (let fi = 0; fi < this.fixed.length; fi++) {
      const it = this.fixed[fi]
      // (Each with its group: the course's, shown in a race; a place's own, shown with it — GIANTS' grove.)
      if (it.gone || !(it.own ?? this.courseRocks).visible) continue
      if (it.by + it.h > minTop && Math.max(Math.abs(it.x - cx), Math.abs(it.z - cz)) < range + it.r * 2) out.push(it.x, it.z, it.r * 2, it.by + it.h)
    }
  }

  /** Course rock i as placed (x, z, radius, height, base height). */
  fixedAt(i: number): { x: number; z: number; r: number; h: number; by: number } | undefined { return this.fixed[i] }
  /** A course spire — not a mesa or a butte — that a hard enough crash can break. */
  breakable(i: number): boolean { const it = this.fixed[i]; return !!it && !it.gone && it.r < 50 && !it.solidAlways }
  /** Break course spire i: gone from the scene and from every collision until restoreFixed(). */
  breakFixed(i: number): { x: number; z: number; r: number; h: number; by: number } | null {
    const it = this.fixed[i]
    if (!it || it.gone) return null
    it.gone = true
    if (it.set && it.si !== undefined) it.set.hidden[it.si] = 1
    return it
  }
  /** Every broken spire back (a race starts). */
  restoreFixed(): void {
    this.finishTopples(false)
    for (const it of this.fixed) if (it.gone) { it.gone = false; if (it.set && it.si !== undefined) it.set.hidden[it.si] = 0 }
  }
  /** Spires falling: each its item, the matrix it stood with, the axis it tips about (through its foot), its angle and
   *  spin, and what to do where its top comes down. (The fun slate's wish: "spire toppling on a wreck" — it vanished in a
   *  burst of shards.) */
  private topples: { fi: number; base: THREE.Matrix4; ax: THREE.Vector3; foot: THREE.Vector3; th: number; w: number; h: number; land: ((x: number, y: number, z: number) => void) | null }[] = []
  /** Broken spire `fi` tips over the way (dx, dz) and falls, drawn from its own instance (collisions already gone:
   *  breakFixed), shattering where its top comes down (`land`). `kick`: its first spin (rad/s). */
  topple(fi: number, dx: number, dz: number, kick: number, land: ((x: number, y: number, z: number) => void) | null): boolean {
    const it = this.fixed[fi]
    if (!it || !it.set || it.si === undefined || this.topples.some((t) => t.fi === fi)) return false
    const dl = Math.hypot(dx, dz) || 1
    const base = it.set.matrixOf(it.si, new THREE.Matrix4())
    it.set.hidden[it.si] = 0
    this.topples.push({ fi, base, ax: new THREE.Vector3(dz / dl, 0, -dx / dl), foot: new THREE.Vector3(it.x, it.by, it.z), th: 0.03, w: kick, h: Math.max(20, it.h), land })
    return true
  }
  /** Each frame: the falling spires on (a rod about its foot: θ'' = 1.5 g / h · sin θ, quickened), each hidden where it
   *  lands. */
  stepTopples(dt: number): void {
    for (let k = this.topples.length - 1; k >= 0; k--) {
      const t = this.topples[k], it = this.fixed[t.fi]
      t.w += (1.5 * 9.8 / t.h) * Math.sin(t.th) * dt * 1.6; t.th += t.w * dt
      const R = _tq.setFromAxisAngle(t.ax, Math.min(t.th, 1.5))
      _tm.compose(t.foot, R, _ts.set(1, 1, 1)).multiply(_tm2.makeTranslation(-t.foot.x, -t.foot.y, -t.foot.z)).multiply(t.base)
      if (it.set && it.si !== undefined) it.set.setMatrix(it.si, _tm)
      if (t.th >= 1.3) {
        _tv.set(0, t.h, 0).applyQuaternion(R).add(t.foot)
        if (it.set && it.si !== undefined) { it.set.hidden[it.si] = 1; it.set.setMatrix(it.si, t.base) }
        this.topples.splice(k, 1)
        t.land?.(_tv.x, _tv.y, _tv.z)
      }
    }
  }
  /** Every fall ended at once: hidden where broken (or stood again, `shown`) — a replay leaving, a race restarting. */
  finishTopples(shown: boolean): void {
    for (const t of this.topples) { const it = this.fixed[t.fi]; if (it.set && it.si !== undefined) { it.set.setMatrix(it.si, t.base); it.set.hidden[it.si] = shown ? 0 : 1 } }
    this.topples.length = 0
  }
  /** Broken spire `fi` drawn standing again (a replay before its crash; collisions stay gone) — or hidden (`false`). */
  showBroken(fi: number, shown: boolean): void { const it = this.fixed[fi]; if (it?.gone && it.set && it.si !== undefined) it.set.hidden[it.si] = shown ? 0 : 1 }

  /** Everything standing at a fixed place (course spires, trackside landmarks): for pass-by sounds. */
  get landmarks(): readonly { x: number; z: number; r: number; h: number }[] { return this.fixed }

  /** Ice landmarks placed by the course itself, close beside the line (the polar world's set pieces). */
  addHeroes(list: { x: number; z: number; r: number; h: number; kind: 'mesa' | 'butte' | 'spire'; v: number; yaw: number; tilt?: number; sink?: number }[]): void {
    if (!this.courseRocks.parent) this.group.add(this.courseRocks)
    const groups = new Map<string, typeof list>()
    // One set per shape (see StaticSet: culled and LOD'd per item each frame).
    for (const o of list) { const k = `${o.kind}${o.v}`; if (!groups.has(k)) groups.set(k, []); groups.get(k)!.push(o) }
    const shapes = new Map<string, ReturnType<typeof landGeometry>>()
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), sc = new THREE.Vector3(), e = new THREE.Euler()
    for (const g of groups.values()) {
      const sk = g[0].kind + g[0].v
      if (!shapes.has(sk)) shapes.set(sk, landGeometry(g[0].kind, g[0].kind.length * 31 + 7 + g[0].v * 101, g[0].v))
      const { geo, prof } = shapes.get(sk)!
      const mats: THREE.Matrix4[] = [], at: number[] = []
      const f0 = this.fixed.length
      g.forEach((o) => {
        // (Small blocks may lie tilted or half sunk: toppled pieces, not a row of identical boxes.)
        const by = groundH(o.x, o.z) - (0.06 + (o.sink ?? 0)) * o.h - 3
        // (Trackside shards and blocks glance you off, no crash: a wide drift must not end a race.)
        this.fixed.push({ x: o.x, z: o.z, r: o.r, h: o.h, yaw: o.yaw, by, prof, big: o.r >= 60 })
        q.setFromEuler(e.set(o.tilt ?? 0, o.yaw, (o.tilt ?? 0) * 0.6, 'YXZ'))
        mats.push(m.compose(v.set(o.x, by, o.z), q, sc.set(o.r, o.h, o.r)).clone())
        at.push(o.x, o.z, o.r * 1.8 + o.h * 0.5, o.h)
      })
      const set = new StaticSet(geo, g[0].kind === 'spire' && BIOME === 'ice' ? this.spikeMat! : this.mesaMat!, mats, at)
      for (let k = 0; k < g.length; k++) { this.fixed[f0 + k].set = set; this.fixed[f0 + k].si = k }
      this.statics.push(set)
      this.courseRocks.add(set.node)
    }
  }

  /** How far the mesas are drawn (m): they rise from the haze between 62% and 100% of it (a narrow band read as one ring of props). */
  setDrawDistance(d: number): void {
    for (const w of this.wrapped) if (w.big) { w.sinkTo = d; w.sinkFrom = d * 0.62 }
  }

  applyTextures(t: { sand: THREE.Texture; clay: THREE.Texture; gravel: THREE.Texture }, renderer?: THREE.WebGLRenderer): void {
    this.ground.tSand.value = t.sand
    this.ground.tClay.value = t.clay
    this.ground.tGravel.value = t.gravel
    if (renderer) { texMean(renderer, t.sand, this.ground.uMeanSand.value); texMean(renderer, t.clay, this.ground.uMeanClay.value); texMean(renderer, t.gravel, this.ground.uMeanGravel.value) }
  }

  /** The sky as the craft's reflections, seen from height `y` (CLOUD FOREST: one from under the cloud, one from over
   *  it — from the ground only, the craft mirrored a grey overcast over the sunlit sea, the code critic). */
  makeEnv(renderer: THREE.WebGLRenderer, y = 0): THREE.Texture {
    const pm = new THREE.PMREMGenerator(renderer)
    const s = new THREE.Scene()
    const sky = new THREE.Mesh(new THREE.SphereGeometry(100, 48, 24), skyMaterial(true))
    sky.position.y = y
    s.add(sky)
    // The ground in it too, and the city's light. (The sky alone left the craft's lower half reflecting a sky it can't see
    // and, in YAKOU, a matte purple shell that took none of the neon around it — both critics.) A lower hemisphere in the
    // world's ground colour as the sun lights it; for the city, a ring of signs round the horizon and the street's glow.
    if (y === 0) {
      const GROUND: Record<string, [number, number, number]> = { desert: [0.5, 0.26, 0.14], ice: [0.72, 0.78, 0.9], lava: [0.1, 0.05, 0.035], forest: [0.16, 0.24, 0.1], jungle: [0.1, 0.15, 0.09], city: [0.035, 0.03, 0.06] }
      const gc = GROUND[BIOME]
      if (gc) {
        const floor = new THREE.Mesh(new THREE.SphereGeometry(95, 32, 12, 0, Math.PI * 2, Math.PI / 2 + 0.04, Math.PI / 2 - 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(gc[0], gc[1], gc[2]), side: THREE.BackSide, toneMapped: false }))
        s.add(floor)
      }
      if (BIOME === 'city') {
        const cols = [[3.2, 0.4, 2.2], [0.3, 2.6, 3.2], [3.0, 1.4, 0.25], [1.6, 0.5, 3.4], [0.4, 3.0, 1.2]]
        for (let i = 0; i < 26; i++) {
          const a = (i / 26) * Math.PI * 2 + Math.sin(i * 7.3) * 0.08, c = cols[i % cols.length], h = 6 + (i * 37 % 11) * 2.2, w = 4 + (i * 13 % 7)
          const sign = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c[0], c[1], c[2]), side: THREE.DoubleSide, toneMapped: false }))
          sign.position.set(Math.cos(a) * 80, 4 + (i * 29 % 9) * 2.5, Math.sin(a) * 80); sign.lookAt(0, sign.position.y, 0)
          s.add(sign)
        }
        // The wet street: a band of reflected colour just under the horizon.
        const street = new THREE.Mesh(new THREE.CylinderGeometry(90, 90, 6, 48, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.18, 0.55), side: THREE.BackSide, toneMapped: false }))
        street.position.y = -5; s.add(street)
      }
    }
    // (CINDER's dusk: its indigo upper sky half greyed in the craft's mirror — reflected whole, the white hull read lilac,
    //  the blind palette critic. The warm band at the horizon kept.)
    if (EMBER_COOL) {
      const veil = new THREE.Mesh(new THREE.SphereGeometry(98, 32, 12, 0, Math.PI * 2, 0, Math.PI / 2 - 0.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.075, 0.07, 0.075), side: THREE.BackSide, transparent: true, opacity: 0.55, depthWrite: false }))
      veil.position.y = y; s.add(veil)
    }
    const rt = pm.fromScene(s, 0.02, 0.1, 1000, { position: new THREE.Vector3(0, y, 0) })
    pm.dispose()
    if (y === 0) this.envTexture = rt.texture
    return rt.texture
  }

  /** `vel`: the camera's velocity (motion-aware LOD, src/lod.ts). */
  /** LOW: the middle terrain ring at a quarter of its triangles. */
  /** The ground's fine layers: 1 all, 0.5 MEDIUM's, 0 LOW's (a uniform: nothing recompiles). */
  setGroundDetail(v: number): void { this.ground.uDetail.value = v }
  /** The ground with the open world's places compiled out (FREE_OFF) while none is on — a race, the menu: their uniforms
   *  become constants 0 and their code folds away. (Gated by the uniforms alone, a weak GPU paid for them everywhere: ~9–11
   *  ms of MONSOON's ~160 ms frames on LOW, SwiftShader.) A define, so the first switch into FREE ROAM or HUNT compiles the
   *  other build; after that switching is free. */
  setFreeOff(off: boolean): void {
    for (const m of GROUND_MATS) if (off !== !!m.defines.FREE_OFF) { if (off) m.defines.FREE_OFF = 1; else delete m.defines.FREE_OFF; m.needsUpdate = true }
  }
  /** The rings' block culling (blockCull) on or off: the same-page A/B. */
  setRingCull(on: boolean): boolean { const was = RING_CULL.on; RING_CULL.on = on; return was }
  /** Every ground material (terrainMaterial): main.ts warms their other build (warmFreeBuild). */
  groundMats(): readonly THREE.ShaderMaterial[] { return GROUND_MATS }
  setTerrainLow(low: boolean): void {
    // (YAKOU's street on LOW: a cheaper near road — a define, so the low build carries none of the full one's code.)
    if (CITY) for (const m of CITY_GROUND_MATS) if (low !== !!m.defines.CITY_LOW) { if (low) m.defines.CITY_LOW = 1; else delete m.defines.CITY_LOW; m.needsUpdate = true }
    // (LOW: a third of the pebbles — they are placed at random, so the first third are a third as dense.)
    if (this.pebbles) this.pebbles.count = low ? 600 : 1800
    if (this.canopy) { (this.canopy.material as THREE.ShaderMaterial).uniforms.uLeaf.value = low ? 0 : 1; this.canopy.geometry = low ? this.canopy.userData.low : this.canopy.userData.full }
    if (this.ringMid) this.ringMid.visible = !low
    if (this.ringNear) this.ringNear.visible = !low
    if (this.ringNearLow) this.ringNearLow.visible = low
    if (this.ringMidLow) this.ringMidLow.visible = low
  }
  update(cam: THREE.Vector3, time: number, view?: THREE.PerspectiveCamera, vel?: THREE.Vector3): void {
    this.sky.position.copy(cam)
    this.hills.position.set(cam.x, 0, cam.z)
    {
      // The painted ranges give way to the real ones (BACK_MASK): toward the mountain's region (its nearest copy in the
      // world's wrap), over its whole width as seen from here — all round, once you're inside it.
      // Only once they're near enough to see through the haze (the region's box within ~45 km): farther, the painted
      // ones stand in for them (masked from the spawn, ~80 km off, that horizon was empty).
      const R = LAND2.r ?? (LAND2.h ? LAND2 : null), M = BACK_MASK.value
      M.w = 0
      if (LAND2.on && R) {
        const w = (R.nx - 1) * R.step, h = (R.nz - 1) * R.step
        // (Its mountains, not its whole box: the land stands in roughly its middle 80%.)
        let cx = R.x0 + w / 2 - cam.x, cz = R.z0 + h / 2 - cam.z
        cx -= REBASE * Math.round(cx / REBASE); cz -= REBASE * Math.round(cz / REBASE)
        const hx = 0.4 * w, hz = 0.4 * h, ex = Math.max(0, Math.abs(cx) - hx), ez = Math.max(0, Math.abs(cz) - hz), edge = Math.hypot(ex, ez)
        if (edge < 45000) {
          const D = Math.hypot(cx, cz), rad = Math.hypot(hx, hz)
          M.set(cx / Math.max(1, D), cz / Math.max(1, D), D > rad ? Math.cos(Math.asin(rad / D)) : -1.2, 1)
        }
      }
    }
    // (CLOUD FOREST: its cloud sea's top.)
    this.deck.position.set(cam.x, CFOREST ? CF.ceil : 2600, cam.z)
    this.cfSea?.position.set(cam.x, CF.ceil, cam.z)
    const sm = this.sky.material as THREE.ShaderMaterial
    sm.uniforms.uTime.value = time
    sm.uniforms.uCloudOff.value.set(time * 14, time * 5)
    for (let i = 0; i < this.rings.length; i++) { const r = this.rings[i]; r.snap.value.set(Math.round(cam.x / r.step) * r.step, Math.round(cam.z / r.step) * r.step) }
    if (this.farLand) this.farLand.visible = MOUND_U.uLandBox.value.w > 0.5 || MOUND_U.uLand2Box.value.w > 0.5
    if (this.ultraLand) this.ultraLand.visible = this.farLand?.visible ?? false
    if (this.farPlain) this.farPlain.visible = MOUND_U.uLand2Box.value.w > 0.5
    // (The view reaches the ultra ring's land while it's drawn. At the camera's own 60 km the far plane cut that ring
    //  off whole: past 60 km no mountain was ever drawn, the painted ranges showed where they stood — "the horizon
    //  renders in front of the mountains" — and the ground stopped short of them. Not an ORBIT race's far view.)
    if (view instanceof THREE.PerspectiveCamera && view.far < 2e5) {
      const want = this.ultraLand?.visible ? 156000 : 60000
      if (view.far !== want) { view.far = want; view.updateProjectionMatrix() }
    }

    let fx = 0, fz = 0, cosHalf = -2
    if (view) {
      // A horizontal cone round the look direction: half the horizontal FOV plus a margin (camera shake, banking).
      view.getWorldDirection(TMP_DIR)
      const h = Math.hypot(TMP_DIR.x, TMP_DIR.z)
      if (h > 0.3) {
        fx = TMP_DIR.x / h; fz = TMP_DIR.z / h
        const half = Math.atan(Math.tan((view.fov * Math.PI) / 360) * view.aspect)
        cosHalf = Math.cos(Math.min(Math.PI, half + 0.35))
      }
    }
    const lv = LV
    lv.cx = cam.x; lv.cz = cam.z; lv.vx = vel?.x ?? 0; lv.vz = vel?.z ?? 0
    for (let i = 0; i < this.wrapped.length; i++) this.wrapped[i].update(lv, fx, fz, cosHalf)
    // (Each with its group: the course's in a race, a place's while it is shown — placeGroup; checked by the course's alone,
    //  a place's sets were never placed in FREE ROAM.)
    for (let i = 0; i < this.statics.length; i++) { const st = this.statics[i]; if ((st.node.parent ?? this.courseRocks).visible) st.update(lv, fx, fz, cosHalf) }
    this.ground.uTime.value = time
    AUR_T.value = time
    if (this.city) {
      this.city.update(cam, time, fx, fz, cosHalf)
      this.cityTrain?.update(cam, time)
      // The haze takes the colour of the district you are in, easing across its border.
      districtAt(cam.x, cam.z, CITY_DA)
      const a = 0.5 + 0.5 * CITY_DA.t, T1 = CITY_TINTS[CITY_DA.d1], T2 = CITY_TINTS[CITY_DA.d2]
      CITY_TMP.set(T1[0] * a + T2[0] * (1 - a), T1[1] * a + T2[1] * (1 - a), T1[2] * a + T2[2] * (1 - a))
      const rain = (CITY_DA.d1 === District.Rain ? a : 0) + (CITY_DA.d2 === District.Rain ? 1 - a : 0)
      const k = this.cityT < 0 ? 1 : 1 - Math.exp(-Math.max(0, time - this.cityT) * 1.5)
      this.cityT = time
      CITY_TINT_U.uCityTint.value.lerp(CITY_TMP, k)
      // The camera's own velocity (any mode: racing, flying, free roam), eased over a few frames.
      const dt = Math.max(1e-3, time - (this.cityVt ?? time - 0.016))
      this.cityVt = time
      if (CITY_PREV.lengthSq() > 0) { const vx = (cam.x - CITY_PREV.x) / dt, vz = (cam.z - CITY_PREV.z) / dt; if (Math.abs(vx) + Math.abs(vz) < 2e4) CITY_VEL_U.uCityVel.value.lerp(CITY_V2.set(vx, vz), 0.5) }
      CITY_PREV.copy(cam)
      this.cityRain += (rain - this.cityRain) * k
      const shr = (CITY_DA.d1 === District.Shrine ? a : 0) + (CITY_DA.d2 === District.Shrine ? 1 - a : 0)
      this.cityShrine += (shr - this.cityShrine) * k
      const bay = (CITY_DA.d1 === District.Bay ? a : 0) + (CITY_DA.d2 === District.Bay ? 1 - a : 0)
      CITY_TINT_U.uCityBay.value += (bay - CITY_TINT_U.uCityBay.value) * k
    }
  }

  /**
   * Every obstacle within `range` of (x, z), into `out` (reused). Each one's radius is its true
   * surface toward (x, z) at height y — the lumpy profile, not a cylinder, so no clipping into rock
   * and no bouncing off air.
   */
  near(x: number, z: number, y: number, range: number, out: Obstacle[]): number {
    let n = 0
    for (let wi = 0; wi < this.wrapped.length; wi++) {
      const w = this.wrapped[wi], items = w.items
      if (this.nearBuf.length < items.length) this.nearBuf = new Int32Array(items.length)
      // (Only the items the set's grid says can reach: +1 m against rounding at a cell's edge.)
      const buf = this.nearBuf, k = w.candidates(x, z, range + w.maxR * 2.3 + 1, buf), all = k < 0
      for (let ci = 0, cn = all ? items.length : k; ci < cn; ci++) {
        const it = items[all ? ci : buf[ci]]
        if (it.grow < 0.5) continue
        const dx = x - it.x
        const dz = z - it.z
        const reach = range + it.r * 2.3
        if (dx * dx + dz * dz > reach * reach) continue
        const hh = it.h * it.grow
        const t = (y - it.by) / hh
        if (t > (w.big ? 0.98 : 0.8)) continue
        // Into the instance's own frame (rotation about Y by yaw).
        const c = Math.cos(it.yaw), s = Math.sin(it.yaw)
        // A cluster (a grove, a stand, shards, columns): each piece its own circle — the gaps between them open.
        const parts = (w.prof as PartsProfile).parts
        if (parts) { n = this.partsNear(parts, it.x, it.z, it.r, c, s, x, z, range, Math.max(0, t), w.big, -1, out, n); continue }
        const lx = dx * c - dz * s
        const lz = dx * s + dz * c
        const cr = it.r * w.prof(Math.atan2(lz, lx), Math.max(0, t)) * 0.97
        let o = out[n]
        if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
        o.x = it.x; o.z = it.z; o.cr = cr; o.big = w.big; o.wall = false; o.soft = false; o.fixedI = -1
        n++
      }
    }
    // YAKOU's buildings: every face a wall.
    if (this.city) n = cityNear(x, z, y, range, out, n)
    // Its trains: their cars walls too, moving at Mach 2.5.
    if (this.cityTrain) n = this.cityTrain.near(x, z, y, range, out, n)
    // THUNDERHEAD's fallen trees (src/stormtrees.ts — hooked by main.ts).
    if (this.stormNear) n = this.stormNear(x, z, y, range, out, n)
    // LOST CITY's ruins (src/lostcity.ts — hooked by main.ts).
    if (this.ruinsNear) n = this.ruinsNear(x, z, y, range, out, n)
    // CANYON RUN's walls (src/canyon.ts): solid the whole way round.
    if (this.canyon && this.canyonOn) { const n0 = n; n = this.canyon.wallsNear(x, z, y, out, n); for (let k = n0; k < n; k++) out[k].fixedI = -1 }
    for (let fi = 0; fi < this.fixed.length; fi++) {
      const it = this.fixed[fi]
      // (Each with its group: the course's, shown in a race; a place's own, shown with it — GIANTS' grove.)
      if (it.gone || !(it.own ?? this.courseRocks).visible) continue
      const dx = x - it.x, dz = z - it.z
      const reach = range + it.r * 2.3
      if (dx * dx + dz * dz > reach * reach) continue
      const t = (y - it.by) / it.h
      if (t > 0.98) continue
      const c = Math.cos(it.yaw), s = Math.sin(it.yaw)
      const parts = (it.prof as PartsProfile).parts
      if (parts) { n = this.partsNear(parts, it.x, it.z, it.r, c, s, x, z, range, Math.max(0, t), it.big ?? true, fi, out, n); continue }
      const cr = it.r * it.prof(Math.atan2(dx * s + dz * c, dx * c - dz * s), Math.max(0, t)) * 0.97
      let o = out[n]
      if (!o) out[n] = o = { x: 0, z: 0, cr: 0, big: false }
      o.x = it.x; o.z = it.z; o.cr = cr; o.big = it.big ?? true; o.wall = false; o.soft = false; o.fixedI = fi
      n++
    }
    return n
  }
}
