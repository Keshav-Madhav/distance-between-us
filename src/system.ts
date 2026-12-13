// ORBIT: the star system — a star and the five worlds as planets you can fly between and down to.
// One full-screen pass (it replaces the space pass's planet view while you are out here): every
// planet raytraced with its own world's colours, clouds and atmosphere (src/space.ts LOOKS), the star,
// the stars behind. Positions are in metres (doubles) on the CPU and handed to the shader relative to
// the camera in km, so a planet ten million km away and the ship beside you both stay precise.
import * as THREE from 'three'
import { BIOME } from './terrain'
import { FBMT_GLSL, NOISE_GLSL, NOISE_TEX } from './shaders'
import { LOOKS, PLANET_R, STAR_R, type PlanetBiome } from './space'
import { SKY_GLSL_SHARED } from './sky'
import { MOON_DEFS, MOON_GLSL, MOON_LAYERS_U, type MoonDef } from './moons'
import { Comet, COMET_GLSL, COMET_U } from './comet'
import { BELT_GLSL } from './belt'

export interface Planet { biome: PlanetBiome; name: string; pos: THREE.Vector3 }

/** The star at the origin (its radius lives in src/space.ts, which each world's sky shares); the worlds round it (m). */
export { STAR_R }
/** The star's heat (m over its surface): the HEAT gauge starts at STAR_HOT; at STAR_BURN the heat settles at full, and
 *  nearer it climbs past full — but it takes time to build (STAR_TAU_UP s) and sheds again as you pull away
 *  (STAR_TAU_DOWN s), so a dive deeper than STAR_BURN is a few seconds' dare, not an instant death. Full heat burns you
 *  up and you come to again STAR_RESPAWN out. No wall. (The player first: "fly in and burn, but not 30k, way higher";
 *  then, 2026-12-13: "need to allow getting closer to sun, heat threshold kept but more leaner" — it burnt you the
 *  instant you crossed 200,000 km.) */
export const STAR_HOT = 1.5e9, STAR_BURN = 1.0e8, STAR_RESPAWN = 3.0e9, STAR_TAU_UP = 3, STAR_TAU_DOWN = 2
/** The heat the star would settle you at, this far over its surface (m): 0 at STAR_HOT, 1 at STAR_BURN, ~1.7 at its
 *  surface (its light by the inverse cube of the distance from its centre — steeper than the square, so the gauge stays
 *  low out where the star is still a disc, and climbs fast in the last few hundred thousand km). */
export function starHeatAt(alt: number): number {
  const f = ((STAR_R + STAR_BURN) / (STAR_R + Math.max(0, alt))) ** 3, f0 = ((STAR_R + STAR_BURN) / (STAR_R + STAR_HOT)) ** 3
  return Math.max(0, (f - f0) / (1 - f0))
}
const at = (dist: number, ang: number, y: number) => new THREE.Vector3(Math.sin(ang) * dist, y, Math.cos(ang) * dist)
export const PLANETS: Planet[] = [
  { biome: 'lava', name: 'CINDER', pos: at(3.1e9, 4.0, 1.2e8) },
  { biome: 'desert', name: 'RED MESA', pos: at(4.7e9, 0.4, -0.6e8) },
  { biome: 'forest', name: 'VERDANT', pos: at(6.4e9, 1.35, 2.0e8) },
  { biome: 'jungle', name: 'MONSOON', pos: at(8.1e9, 5.35, -1.5e8) },
  { biome: 'ice', name: 'POLAR SHELF', pos: at(10.8e9, 2.45, 0.9e8) },
  // YAKOU (docs/YAKOU.md): the farthest out — its star a bright point, so night always; a world of city light.
  { biome: 'city', name: 'YAKOU', pos: at(13.9e9, 3.75, -1.1e8) },
]

/** The moons, each placed round its world (m): `ph` along the orbital plane from the star's direction toward the side
 *  a world's default sky stands on, `th` out of the plane — so from any course there it stands ~25-40° up (each
 *  world's sky is the system's turned to a place where the star is as high as that course's sun: src/main.ts). */
export interface MoonBody extends MoonDef { planet: number; pos: THREE.Vector3 }
export const MOONS: MoonBody[] = MOON_DEFS.map((m) => {
  const planet = PLANETS.findIndex((p) => p.biome === m.world), pl = PLANETS[planet].pos
  const toStar = pl.clone().negate().normalize()
  const q1 = new THREE.Vector3().crossVectors(toStar, new THREE.Vector3(0, 1, 0)).normalize()
  const b = new THREE.Vector3().crossVectors(q1, toStar).normalize()
  const ph = THREE.MathUtils.degToRad(m.ph), th = THREE.MathUtils.degToRad(m.th)
  const dir = toStar.multiplyScalar(Math.cos(ph)).addScaledVector(q1, Math.sin(ph)).multiplyScalar(Math.cos(th)).addScaledVector(b, Math.sin(th))
  return { ...m, planet, pos: pl.clone().addScaledVector(dir, m.dist) }
})

const v4 = () => Array.from({ length: PLANETS.length }, () => new THREE.Vector4())

export class StarSystem {
  readonly mat: THREE.ShaderMaterial
  /** The same pass without the moons' code (NO_MOONS), sharing its uniforms: drawn whenever no moon is on screen
   *  (`pass`). With moonFace merely in the shader, LOW paid ~7% of every frame out here for moons no one could see. */
  readonly matPlain: THREE.ShaderMaterial
  private moonsInView = false
  /** The jump drive's light-speed streaks (WARP, no moons — at a hundred light-seconds a second no moon is a thing you see):
   *  drawn while `warp` is above 0. A variant of its own: code merely present in this full-screen pass costs every frame. */
  readonly matWarp: THREE.ShaderMaterial
  warp = 0
  get pass(): THREE.ShaderMaterial { return this.warp > 0 || (this.mat.uniforms.uWarpF.value as number) > 0 ? this.matWarp : this.moonsInView ? this.mat : this.matPlain }
  /** LOW: the worlds without their close-in detail (a define, both passes recompiled — a tier change only). */
  setLow(low: boolean): void {
    if (!!this.mat.defines.PLANET_LOW === low) return
    for (const m of [this.mat, this.matPlain, this.matWarp]) { if (low) m.defines.PLANET_LOW = ''; else delete m.defines.PLANET_LOW; m.needsUpdate = true }
  }
  /** The comet (src/comet.ts): the game steps it (src/main.ts), this draws it. */
  readonly comet = new Comet()
  private readonly rel = new THREE.Vector3()
  private readonly fwd = new THREE.Vector3()
  /** A moon whose ground near you is drawn in relief by src/moonpatch.ts (its index, -1 none): within `skipCos` of the
   *  point under you (skipN), this pass only lays a plain tone under the mesh — moonFace there was paid twice. */
  skipMoon = -1
  readonly skipN = new THREE.Vector3()
  skipCos = 1
  constructor() {
    const g1 = v4(), g2 = v4(), atm = v4(), cl = v4()
    PLANETS.forEach((p, i) => {
      const L = LOOKS[p.biome]
      g1[i].set(L.g1[0], L.g1[1], L.g1[2], p.biome === 'lava' ? 1 : 0)
      g2[i].set(L.g2[0], L.g2[1], L.g2[2], i * 1.7 + 0.4)
      // The limb's colour from the air's scattering (blue for Rayleigh air, ochre for CINDER's dust),
      // tinted by its haze.
      const m = Math.max(...L.br)
      const lim = L.br.map((b, k) => (b / m) * 0.75 + L.mieTint[k] * 0.25)
      atm[i].set(lim[0], lim[1], lim[2], p.biome === 'jungle' ? 1.4 : p.biome === 'lava' ? 1.3 : 1)
      cl[i].set(L.cloud[0], L.cloud[1], L.cloud[2], L.cov[0])
    })
    this.mat = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        uInvProj: { value: new THREE.Matrix4() },
        uCamRot: { value: new THREE.Matrix3() },
        uPl: { value: v4() },
        uG1: { value: g1 }, uG2: { value: g2 }, uAtm: { value: atm }, uCl: { value: cl },
        // (Each world's kind — 1 lava, 2 forest, else 0 — for the looks only it has: CINDER's lava fields, VERDANT's lakes.)
        uKind: { value: PLANETS.map((p) => (p.biome === 'lava' ? 1 : p.biome === 'forest' ? 2 : p.biome === 'city' ? 3 : 0)) },
        uStar: { value: new THREE.Vector3() },
        ...MOON_LAYERS_U,
        ...COMET_U,
        uMoN: { value: 0 },
        uMoSkipI: { value: -1 },
        uMoSkip: { value: new THREE.Vector4(0, 1, 0, 2) },
        uMo: { value: MOONS.map(() => new THREE.Vector4()) },
        uMoK: { value: MOONS.map((m) => new THREE.Vector4(m.kind, m.seed, 0, 0)) },
        uMoC1: { value: MOONS.map((m) => new THREE.Vector3(...m.c1)) },
        uMoC2: { value: MOONS.map((m) => new THREE.Vector3(...m.c2)) },
        uTime: { value: 0 },
        tNoise: { value: NOISE_TEX },
        // The jump: its way (system frame) and strength (w, 0 … 1), two axes square to it, and how far its streaks have run.
        uWarp: { value: new THREE.Vector4(0, 0, 1, 0) },
        uWarpE1: { value: new THREE.Vector3(1, 0, 0) },
        uWarpE2: { value: new THREE.Vector3(0, 1, 0) },
        uWarpT: { value: 0 },
        // A solar flare: where on the star (unit, from its centre) and how far through it (0 … 1; −1: none).
        uFlare: { value: new THREE.Vector4(0, 1, 0, -1) },
        uWarpS: { value: 0 },
        uWarpF: { value: 0 },
        uCamUp: { value: new THREE.Vector3(0, 1, 0) },
      },
      vertexShader: /* glsl */ `
        uniform mat4 uInvProj;
        uniform mat3 uCamRot;
        varying vec3 vDir;
        void main() {
          vec4 v = uInvProj * vec4(position.xy, 1.0, 1.0);
          vDir = uCamRot * (v.xyz / v.w);
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${NOISE_GLSL}
        ${FBMT_GLSL}
        #define NP ${PLANETS.length}
        uniform vec4 uPl[NP];   // centre relative to the camera (km), radius (km)
        uniform vec4 uG1[NP];   // ground colour 1, w: lava world
        uniform vec4 uG2[NP];   // ground colour 2, w: a seed
        uniform vec4 uAtm[NP];  // limb colour, w: haze
        uniform vec4 uCl[NP];   // cloud colour, w: cover threshold
        uniform float uKind[NP]; // 1 lava, 2 forest, 3 city
        uniform vec3 uStar;     // the star (km, relative)
        #define NM ${MOONS.length}
        uniform int uMoN;       // the moons big enough to see from here (first in the arrays)
        uniform int uMoSkipI;   // the one drawn in relief near you (src/moonpatch.ts), and where (the way, cos of the reach)
        uniform vec4 uMoSkip;
        uniform vec4 uMo[NM];   // each moon: centre relative to the camera (km), radius (km)
        uniform vec4 uMoK[NM];  // kind, seed
        uniform vec3 uMoC1[NM], uMoC2[NM];
        uniform float uTime;
        uniform vec4 uWarp;
        uniform vec3 uWarpE1, uWarpE2, uCamUp;
        uniform float uWarpT, uWarpS, uWarpF;
        uniform vec4 uFlare;
        varying vec3 vDir;
        const float STAR_R = ${(STAR_R / 1000).toFixed(1)};
        // Noise on a sphere: three projections, blended by the normal.
        float tri(vec3 n, float s, float o) {
          vec3 w = abs(n); w /= (w.x + w.y + w.z);
          float v = fbmT(n.yz * s + o) * w.x + fbmT(n.zx * s + o * 1.7) * w.y + fbmT(n.xy * s + o * 2.3) * w.z;
          // (Blending three projections averages the noise toward 0.5: the contrast restored, or the cloud
          //  cover never reached its threshold and the planets read as smooth balls.)
          return clamp((v - 0.5) * 1.9 + 0.5, 0.0, 1.0);
        }
        ${SKY_GLSL_SHARED}
        // Ray (from the camera, along d) to a sphere at c, radius r: the near distance, or −1.
        // (Closest-approach form: no |c|² − r² cancellation at ten million km.)
        float hitSphere(vec3 c, float r, vec3 d, out float miss) {
          float b = dot(c, d);
          vec3 perp = c - d * b;
          float pp = dot(perp, perp);
          miss = sqrt(pp) - r; // how far the ray passes above the surface (km), < 0 = it hits
          if (b < 0.0 || pp > r * r) return -1.0;
          return b - sqrt(r * r - pp);
        }
        vec3 planetShade(int i, vec3 d, float t, vec3 c, float r, float pxA) {
          vec3 p = d * t - c;              // from the centre (km)
          vec3 n = normalize(p);
          vec3 L = normalize(uStar - d * t);
          float sd = uG2[i].w;
          // Spin (slow), and the cloud layer drifting on its own.
          float a = uTime * 0.004 + sd, ca = cos(a), sa = sin(a);
          vec3 ns = vec3(n.x * ca - n.z * sa, n.y, n.x * sa + n.z * ca);
          float b2 = uTime * 0.007 + sd * 2.0, cb = cos(b2), sb = sin(b2);
          vec3 nc = vec3(n.x * cb - n.z * sb, n.y, n.x * sb + n.z * cb);
          float h1 = tri(ns, 3.4, sd), h2 = tri(ns, 13.0, sd + 3.0), h3 = tri(ns, 46.0, sd + 7.0);
          vec3 alb = mix(uG1[i].rgb, uG2[i].rgb, smoothstep(0.35, 0.65, h1 * 0.6 + h2 * 0.4)) * (0.78 + 0.44 * h3);
          // Finer ground as you close in (each scale once it spans a few pixels — far off they were glitter), and dark
          // winding channels, as each world's own view of itself from orbit has: close in, the worlds were soft balls
          // of blobs, and the handover jumped from that to the world's richer picture.
          float fp = t * pxA / r / max(dot(n, -d), 0.2);
          float f4 = smoothstep(2.0, 6.0, (1.0 / 140.0) / fp), f5 = smoothstep(2.0, 6.0, (1.0 / 420.0) / fp);
          // (Not on LOW — PLANET_LOW, a define: with a world filling the view it was 4 ms of LOW's 33, and a runtime
          //  test saved none of it in software rendering.)
          #ifndef PLANET_LOW
          if (f4 > 0.0) alb *= 1.0 + (tri(ns, 140.0, sd + 11.0) - 0.5) * 0.34 * f4;
          if (f5 > 0.0) alb *= 1.0 + (tri(ns, 420.0, sd + 13.0) - 0.5) * 0.24 * f5;
          float vw = 0.012 + 0.5 * fp * 9.0;
          float vein = (1.0 - smoothstep(0.0, vw, abs(tri(ns, 9.0, sd + 21.0) - 0.5))) * smoothstep(0.45, 0.62, tri(ns, 2.5, sd + 19.0)) * min(1.0, 0.012 / vw * 2.0);
          alb *= 1.0 - 0.42 * vein * step(uG1[i].w, 0.5);
          #endif
          // VERDANT's lakes and CINDER's dark basalt, as each world's own view of itself from orbit has them (the
          // handover turned a green-and-white ball into blue lakes, and a tan one into black rock and lava).
          float kind = uKind[i], lake = 0.0;
          if (kind > 2.5) {} else if (kind > 1.5) { lake = smoothstep(0.6, 0.63, tri(ns, 4.5, sd + 51.0) * 0.75 + h2 * 0.25); alb = mix(alb, vec3(0.045, 0.12, 0.155), lake); }
          else if (kind > 0.5) alb *= 0.62;
          // Polar caps on the temperate worlds; the ice world is ice all over.
          alb = mix(alb, vec3(0.86, 0.9, 0.96), smoothstep(0.82, 0.9, abs(ns.y) + 0.08 * h2) * step(uG1[i].w, 0.5) * step(kind, 2.5));
          float lit = max(dot(n, L), 0.0);
          float term = smoothstep(-0.08, 0.18, dot(n, L));
          // (A little less light, and less air over the disc and the clouds off their glare, below: RED MESA read pale
          //  lavender-pink from afar, its red under a blue veil and white blobs.)
          vec3 col = alb * (lit * 1.2 + 0.006);
          // Clouds: their own layer, lit, casting nothing (a planet's worth of weather).
          // (Swirled — the cover's field bent by itself — and a finer edge close in: round cotton blobs before.)
          vec3 nw = nc;
          #ifndef PLANET_LOW
          nw += 0.06 * vec3(tri(nc, 3.0, sd + 31.0) - 0.5, tri(nc, 3.0, sd + 37.0) - 0.5, tri(nc, 3.0, sd + 41.0) - 0.5);
          #endif
          float cv = tri(nw, 5.5, sd + 5.0) * 0.55 + tri(nw, 21.0, sd + 9.0) * 0.3 + tri(nw, 70.0, sd + 2.0) * 0.15;
          #ifndef PLANET_LOW
          float cf = smoothstep(2.0, 6.0, (1.0 / 220.0) / fp);
          if (cf > 0.0) cv += (tri(nw, 220.0, sd + 17.0) - 0.5) * 0.12 * cf;
          #endif
          float cov = smoothstep(uCl[i].w - 0.06, uCl[i].w + 0.16, cv);
          // (The sun's glint on VERDANT's lakes.)
          col += vec3(1.0, 0.95, 0.85) * pow(max(dot(reflect(d, n), L), 0.0), 60.0) * lake * 0.8;
          // (CINDER's ash thinner: from orbit its lava showed through, and under the whole veil it read tan.)
          col = mix(col, uCl[i].rgb * (lit * 1.22 + 0.008), cov * (kind > 0.5 && kind < 1.5 ? 0.6 : 0.92));
          // CINDER: lava glowing through the dark side (and faintly by day).
          if (uG1[i].w > 0.5) {
            float thr = smoothstep(0.02, 0.0, abs(tri(ns, 7.0, sd + 1.0) - 0.5)) * smoothstep(0.42, 0.62, tri(ns, 2.0, sd + 4.0));
            // Hot fields too — the glowing patches the world's own view shows — and bright by day as well as by night.
            float hot = smoothstep(0.62, 0.74, tri(ns, 2.6, sd + 61.0)) * smoothstep(0.45, 0.7, tri(ns, 17.0, sd + 63.0));
            col += (vec3(2.0, 0.5, 0.06) * thr + vec3(2.4, 0.6, 0.08) * hot * 0.9) * (1.0 - cov * 0.6) * mix(1.0, 0.7, term);
          }
          // YAKOU: a net of city light over the whole world, lit by itself — its avenues' lines, districts brighter.
          if (kind > 2.5) {
            float net = (1.0 - smoothstep(0.0, 0.02 + fp * 6.0, abs(tri(ns, 11.0, sd + 71.0) - 0.5))) * 0.8 + (1.0 - smoothstep(0.0, 0.015 + fp * 14.0, abs(tri(ns, 37.0, sd + 73.0) - 0.5))) * 0.5;
            float dens = smoothstep(0.35, 0.7, tri(ns, 3.0, sd + 75.0) * 0.7 + h2 * 0.3);
            vec3 lc = mix(vec3(1.0, 0.5, 0.2), mix(vec3(1.0, 0.18, 0.7), vec3(0.15, 0.8, 1.0), step(0.5, tri(ns, 5.0, sd + 79.0))), smoothstep(0.4, 0.6, tri(ns, 2.2, sd + 77.0)));
            col += lc * (0.05 + net * 0.35) * (0.3 + dens) * (1.0 - cov * 0.5);
          }
          // The air over the disc: thicker toward the limb, lit on the day side.
          float graze = 1.0 - max(dot(n, -d), 0.0);
          // (Some of the air over the whole disc, as a world's own view of itself from orbit shows it — the
          //  handover then morphs between two pictures of the same planet, not two planets.)
          // (The veil thins as you close on it: within a few thousand km the world's own view of itself is
          //  saturated ground under thin air, and the handover cross-faded from a pale lilac disc to it.)
          float far = smoothstep(1500.0, 15000.0, t);
          col = mix(col, uAtm[i].rgb * (term * 1.2 + 0.01), (0.04 + 0.08 * far + pow(graze, 4.0) * 0.45) * uAtm[i].w);
          return col;
        }
        ${MOON_GLSL}
        ${COMET_GLSL}
        ${BELT_GLSL}
        // ── the star ──
        float ang0(vec3 d, vec3 c) { return acos(clamp(dot(d, normalize(c)), -1.0, 1.0)); }
        // Convection cells (Worley: the gap to the second-nearest point — 0 on a lane, larger inside a cell), churning.
        // (The noise texture repeats every 8: at granule scale it tiled the star into fabric.)
        vec2 wh(vec2 p) { return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453); }
        float cellEdge(vec2 p, float t) {
          vec2 i = floor(p), f = fract(p);
          float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y)), o = wh(i + g);
            o = 0.5 + 0.42 * sin(t + 6.2831 * o);
            float dd = length(g + o - f);
            if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
          }
          // (Bright at a cell's heart, dimming toward its edge, into a soft lane — sharp thin lanes were cracked mud.)
          return (1.0 - smoothstep(0.0, 0.85, d1)) * 0.55 + smoothstep(0.0, 0.42, d2 - d1) * 0.45;
        }
        float cells3(vec3 n, float s, float t) {
          vec3 w = abs(n); w = w * w * w; w /= (w.x + w.y + w.z);
          return cellEdge(n.yz * s, t) * w.x + cellEdge(n.zx * s + 7.1, t) * w.y + cellEdge(n.xy * s + 3.7, t) * w.z;
        }
        // The same cells finer — a hash with no sin() (at these scales sin's argument runs to 10^6 and its randomness
        // falls apart into stripes), and one projection where it dominates (they're only drawn up close).
        vec2 whF(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.103, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
        float cellEdgeF(vec2 p, float t) {
          vec2 i = floor(p), f = fract(p);
          float d1 = 8.0, d2 = 8.0;
          for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
            vec2 g = vec2(float(x), float(y)), o = whF(i + g);
            o = 0.5 + 0.42 * sin(t + 6.2831 * o);
            float dd = length(g + o - f);
            if (dd < d1) { d2 = d1; d1 = dd; } else if (dd < d2) d2 = dd;
          }
          return (1.0 - smoothstep(0.0, 0.85, d1)) * 0.55 + smoothstep(0.0, 0.42, d2 - d1) * 0.45;
        }
        float cells3F(vec3 n, float s, float t) {
          vec3 a = abs(n);
          return a.x > max(a.y, a.z) ? cellEdgeF(n.yz * s, t) : a.y > a.z ? cellEdgeF(n.zx * s + 7.1, t) : cellEdgeF(n.xy * s + 3.7, t);
        }
        // Its surface (the ray meets it at t): granulation boiling on two scales, sunspots, limb darkening and reddening.
        // Detail fades where it would be finer than a pixel.
        vec3 starSurface(vec3 d, float t, vec3 c) {
          vec3 p = d * t - c, n = normalize(p);
          float mu = clamp(dot(n, -d), 0.0, 1.0);
          float a = uTime * 0.0015, ca = cos(a), sa = sin(a);
          vec3 ns = vec3(n.x * ca - n.z * sa, n.y, n.x * sa + n.z * ca);
          // How many pixels a cell spans (cell km / distance / the pixel's angle): each layer fades in once it spans a few.
          float px = max(fwidth(ang0(d, c)), 1e-6);
          float f90 = smoothstep(1.0, 4.0, (STAR_R / 90.0 / t) / px);
          float fB = smoothstep(1.5, 5.0, (2.0 * STAR_R / 300.0 / t) / px);
          float g90 = tri(ns, 90.0, uTime * 0.01), g3 = tri(ns, 4.0, 11.0), g14 = tri(ns, 14.0, 31.0);
          // Granules: bright cells in darker lanes (~1,500 km), riding on the supergranulation's gentle swell.
          // (One coarse layer up close was camouflage blobs the size of worlds; a second, coarser layer of cells drew a
          //  net of lines across the disc.) A gentle boil (±10-20%), and how strongly it shows varies over the disc: an
          //  even, hard net of cells everywhere read as a reptile's skin.
          // (Granules a little larger than the sun's: the hero of a close look — at 250,000 km they were a few pixels.)
          float cB = fB > 0.0 ? cells3(ns, 300.0, uTime * 0.12) : 0.6;
          float cv = 0.4 + 0.9 * g14;
          // (Nearer, the granules stronger: from 1.5 million km in, their contrast doubles as you close.)
          float closeK = smoothstep(1.6e6, 2.5e5, t);
          float gran = mix(1.0, 0.9 + 0.2 * g90, f90) * (1.0 + (cB - 0.6) * 0.4 * cv * fB * (1.0 + closeK)) * (0.86 + 0.28 * g3);
          // The supergranules' network — bright lanes ~12,000 km apart — and dark filaments snaking over the quiet
          // regions: what a closer look resolves, each faded in by what a pixel spans.
          float fN = smoothstep(1.5, 5.0, (2.0 * STAR_R / 60.0 / t) / px) * (0.4 + 0.6 * closeK);
          // (A gentle swell, not lines: drawn as bright 1-px lanes it read as crazed glaze — the critics.)
          if (fN > 0.0) { float net = cells3F(ns, 60.0, uTime * 0.02); gran *= 1.0 + (net - 0.55) * 0.1 * fN; }
          float fil = abs(tri(ns, 9.0, 41.0) - 0.5), wf = 0.006 + fwidth(fil);
          gran *= 1.0 - 0.4 * smoothstep(wf, 0.0, fil) * min(1.0, 0.006 / wf) * smoothstep(0.55, 0.7, tri(ns, 3.0, 55.0)) * (0.3 + 0.7 * closeK);
          float lanes = max(0.0, 0.6 - cB) * fB * cv * 0.8;
          // Closer, the granules resolve into finer cells boiling faster, and in the lanes between them the bright
          // points of the magnetic network — each faded in by what a pixel spans (the player: "the closer we get, the
          // surface gets more realistic looking").
          float fF = smoothstep(1.5, 5.0, (2.0 * STAR_R / 1600.0 / t) / px);
          if (fF > 0.0) {
            float cF = cells3F(ns, 1600.0, uTime * 0.35);
            gran *= 1.0 + (cF - 0.6) * 0.32 * fF;
            lanes += max(0.0, 0.5 - cF) * fF * 0.45;
            float fP = smoothstep(1.5, 5.0, (2.0 * STAR_R / 5200.0 / t) / px);
            if (fP > 0.0) { float bp = cells3F(ns, 5200.0, uTime * 0.9); gran *= 1.0 + (bp - 0.62) * 0.2 * fP + smoothstep(0.12, 0.0, bp) * 0.25 * fP * max(0.0, 0.5 - cF); }
          }
          // Sunspots: a few dark umbrae in grey penumbrae, drifting with the surface, in bright faculae that
          // show most toward the limb.
          float sp = tri(ns, 5.5, 23.0 + uTime * 0.0004);
          float spot = smoothstep(0.78, 0.86, sp);
          float umbra = smoothstep(0.86, 0.9, sp);
          float fac = smoothstep(0.62, 0.77, sp) * (1.0 - spot);
          gran *= mix(1.0, 0.38, spot) * mix(1.0, 0.25, umbra) * (1.0 + fac * (0.12 + 0.5 * (1.0 - mu)));
          // Limb darkening (quadratic) and the limb's red; gold in the cells, orange in the lanes and the spots.
          float limb = 1.0 - 0.62 * (1.0 - mu) - 0.22 * (1.0 - mu) * (1.0 - mu);
          // (Linear light: the screen's sRGB lifts these a lot — a milder gold came out cream at any exposure.)
          vec3 tint = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.5, 0.13), pow(mu, 0.45));
          tint = mix(tint, vec3(0.9, 0.2, 0.025), clamp(lanes + spot * 0.7, 0.0, 1.0));
          // A flare's foot on the disc: a white-hot point as it goes off, a bright active patch while it lasts.
          if (uFlare.w >= 0.0) {
            vec3 df = n - uFlare.xyz; float fd = dot(df, df), ph = uFlare.w;
            gran += (exp(-fd / 0.002) * 8.0 * exp(-ph * 10.0) + exp(-fd / 0.012) * 0.6 * (1.0 - smoothstep(0.5, 1.0, ph))) * smoothstep(0.0, 0.015, ph);
            // (And the whole disc brightens a fifth for the burst.)
            gran *= 1.0 + 0.2 * exp(-ph * 14.0) * smoothstep(0.0, 0.012, ph);
          }
          return tint * 14.0 * limb * gran;
        }
        // Off the disc: m = how far above the surface the ray passes (km).
        vec3 starHalo(vec3 d, vec3 c, float m, float ang, float sAng) {
          float h = max(m, 0.0) / STAR_R;
          // A tight glare round it (the eye's, the lens's): steep, so the sky stays black a few diameters off.
          float k = sAng / max(ang, sAng);
          vec3 col = vec3(1.0, 0.88, 0.72) * (k * k * k * k * 0.5 + k * k * 0.015);
          // The corona: pearly, close in, with a few broad streamers reaching out and fine rays along them. (A
          // smooth wide glow made the sky beside the star a grey fog.)
          float corona = exp(-h / 0.022) * 0.55 + pow(1.0 / (1.0 + h), 4.0) * 0.025;
          // (Close to it, a broad glow round it — the sky beside its limb was the darkest thing on screen, the star
          //  sitting in a black moat: the critics.)
          //  (Strong enough to read against the disc's exposure: at a quarter of it, it still sat black beside it.)
          corona += (0.08 + 1.3 * smoothstep(0.1, 0.6, sAng)) * exp(-h / 0.3);
          // (Its noise only within three radii, where the streamers still show: every pixel of the sky paid for it.)
          if (h < 3.0) {
            vec3 cd = normalize(c);
            // The way round the limb, as a point on a circle (an angle wraps, and its seam showed in the noise).
            vec3 q = d - cd * dot(d, cd);
            vec3 ax = normalize(cross(cd, abs(cd.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), ay = cross(ax, cd);
            vec2 e = normalize(vec2(dot(q, ax), dot(q, ay)) + 1e-9);
            float S = smoothstep(0.38, 0.72, fbmT(e * 2.2 + vec2(3.0, uTime * 0.002)));
            float rays = 0.5 + 0.5 * fbmT(e * (26.0 + h * 1.5));
            corona += exp(-h / (0.1 + 0.7 * S)) * (0.05 + 0.3 * S) * rays * smoothstep(3.0, 2.0, h);
            // Prominences: flames of red gas standing off the limb where it's active, slowly rising; a low fringe of
            // spicules elsewhere. (Narrow and tall: the noise is stretched along the radius — round puffs read as
            // pink cotton.)
            if (h < 0.1 && m >= 0.0) {
              float act = smoothstep(0.58, 0.76, fbmT(e * 3.1 + vec2(7.0, uTime * 0.0015)));
              float H = 0.008 + 0.09 * act * smoothstep(0.3, 0.8, fbmT(e * 14.0 + 2.0));
              float fl = fbmT(e * (64.0 + h * 5.0 - uTime * 0.04)) * 0.7 + fbmT(e * (150.0 + h * 20.0)) * 0.3;
              // (Close in, finer strands through them, once the limb spans enough of the screen to hold them.)
              float near = smoothstep(0.12, 0.5, sAng);
              if (near > 0.0) fl = mix(fl, fl * 0.75 + fbmT(e * (520.0 + h * 90.0) + vec2(0.0, uTime * 0.01)) * 0.4, near);
              // (The spicules' fringe fainter where there's no prominence: everywhere at full it was brown fur.)
              col += vec3(1.0, 0.3, 0.12) * 3.5 * (0.35 + 0.65 * act) * smoothstep(0.4, 0.62, fl) * (1.0 - smoothstep(0.15 * H, H, h));
            }
            // A solar flare going off on the limb: a white-hot burst at its foot, a loop of glowing plasma rising off it and
            // swelling, and a faint shell of the ejection racing out in a cone — over ~24 s (src/system.ts stepFlare).
            if (uFlare.w >= 0.0 && m >= 0.0) {
              float ph = uFlare.w;
              vec3 qf = uFlare.xyz - cd * dot(uFlare.xyz, cd);
              float ql = length(qf);
              float dphi = acos(clamp(dot(e, vec2(dot(qf, ax), dot(qf, ay)) / max(ql, 1e-4)), -1.0, 1.0));
              // (Facing you or away it shows less above the limb: on the disc instead.)
              float vis = smoothstep(0.08, 0.45, ql);
              float rise = smoothstep(0.0, 0.4, ph), fade = 1.0 - smoothstep(0.65, 1.0, ph);
              float span = 0.22 + 0.12 * rise, u = dphi / span;
              // (Three strands, each its own height and wobble, a white-yellow core in an orange-red glow, brightest at their
              //  feet; after its rise the top drains first, the feet last: one clean arc read as a ring, then a croissant.)
              float loop = 0.0, glow = 0.0, sq = sqrt(max(0.0, 1.0 - u * u));
              for (int k = 0; k < 3; k++) {
                float fk = float(k);
                float archH = (0.05 + 0.6 * rise) * (0.8 + 0.15 * fk) * sq + 0.01 * (fbmT(vec2(u * 3.0 + fk * 5.1, uTime * 0.05 + fk)) - 0.5) * (1.0 + 4.0 * rise);
                float wd = (0.008 + 0.02 * rise) * (1.2 - 0.25 * fk);
                float x2 = (h - archH) * (h - archH);
                float n = 0.45 + 0.55 * fbmT(vec2(u * 9.0 + fk * 3.7, h * 20.0 - uTime * 0.3));
                loop += exp(-x2 / (wd * wd * 0.35)) * n;
                glow += exp(-x2 / (wd * wd * 4.0)) * n;
              }
              float drain = 1.0 - smoothstep(0.45, 0.95, ph) * (1.0 - smoothstep(0.55, 1.0, u));
              float lk = step(u, 1.0) * (0.7 + 0.8 * smoothstep(0.5, 1.0, u)) * vis * fade * drain * smoothstep(0.0, 0.06, ph);
              col += (vec3(2.6, 1.7, 0.75) * loop * 2.2 + vec3(1.6, 0.42, 0.14) * glow * 1.4) * lk;
              col += vec3(1.0, 0.92, 0.82) * 5.0 * exp(-ph * 12.0) * smoothstep(0.0, 0.015, ph) * exp(-dphi * dphi / 0.012 - h * h / 0.003) * vis;
              float Rc = 0.12 + 2.5 * smoothstep(0.06, 1.0, ph);
              float shell = exp(-(h - Rc) * (h - Rc) / ((0.07 + 0.25 * ph) * (0.07 + 0.25 * ph))) * exp(-dphi * dphi / (0.25 + 0.5 * ph)) * (1.0 - ph) * smoothstep(0.04, 0.14, ph);
              // (Strong enough to see while it races out — at 0.4 it took a 16× boosted difference to find; a wispy, broken
              //  leading edge.)
              col += vec3(1.0, 0.85, 0.7) * 1.5 * shell * smoothstep(0.55, 0.3, ph * 0.5 + 0.2) * vis * (0.35 + 0.65 * smoothstep(0.3, 0.75, fbmT(e * 14.0 + vec2(h * 3.0, uTime * 0.02))));
            }
          }
          // (A flare's burst lights the whole corona for a moment.)
          float fburst = uFlare.w >= 0.0 ? exp(-uFlare.w * 14.0) * smoothstep(0.0, 0.012, uFlare.w) : 0.0;
          col += vec3(1.0, 0.96, 0.92) * corona * 1.6 * (1.0 + 1.2 * fburst);
          // The chromosphere: a thin red rim.
          col += vec3(2.4, 0.42, 0.3) * exp(-h / 0.005) * step(0.0, m);
          return col;
        }
        void main() {
          vec3 d = normalize(vDir);
          float pxA = length(fwidth(d)); // (one pixel's angle: taken here, outside any branch)
          vec3 col = vec3(0.0);
          float best = 1e30; int hit = -1;
          float misses[NP];
          for (int i = 0; i < NP; i++) {
            float m;
            float t = hitSphere(uPl[i].xyz, uPl[i].w, d, m);
            misses[i] = m;
            if (t > 0.0 && t < best) { best = t; hit = i; }
          }
          // The moons (nearer than any world they hit in front of).
          int mhit = -1;
          #ifndef NO_MOONS
          for (int j = 0; j < NM; j++) {
            if (j >= uMoN) break;
            float m;
            float t = hitSphere(uMo[j].xyz, uMo[j].w, d, m);
            if (t > 0.0 && t < best) { best = t; mhit = j; hit = -1; }
          }
          #endif
          bool body = hit >= 0 || mhit >= 0;
          // The star.
          float sm;
          float ts = hitSphere(uStar, STAR_R, d, sm);
          float sDist = length(uStar);
          vec3 sDir = uStar / sDist;
          // (A ray away from the star passes nearest it where it starts, here: the closest-approach miss is the same
          //  for a ray and its reverse, and the corona drew a second star straight behind you.)
          if (dot(d, sDir) < 0.0) sm = sDist - STAR_R;
          float ang = acos(clamp(dot(d, sDir), -1.0, 1.0));
          float sAng = asin(clamp(STAR_R / sDist, 0.0, 1.0));
          bool starFirst = ts > 0.0 && ts < best;
          if (hit >= 0 && !starFirst) {
            for (int i = 0; i < NP; i++) if (i == hit) col = planetShade(i, d, best, uPl[i].xyz, uPl[i].w, pxA);
          } else if (mhit >= 0 && !starFirst) {
            // (Its uniforms picked out first: moonFace written out once, not once per moon.)
            vec4 mo = vec4(0.0), mk = vec4(0.0); vec3 m1 = vec3(0.0), m2 = vec3(0.0);
            for (int j = 0; j < NM; j++) if (j == mhit) { mo = uMo[j]; mk = uMoK[j]; m1 = uMoC1[j]; m2 = uMoC2[j]; }
            vec3 n = normalize(d * best - mo.xyz);
            if (mhit == uMoSkipI && dot(n, uMoSkip.xyz) > uMoSkip.w) {
              // (Under the relief mesh: its average ground, lit — only seen through a sliver, if ever.)
              vec3 L = normalize(uStar - d * best);
              col = mix(m1, m2, 0.3) * (max(dot(n, L), 0.0) * 1.25 + 0.004);
            } else {
            // What one pixel spans on its surface (radii), wider where the ground is seen edge-on.
            // (Down to a grazing 0.03: at 0.15 the horizon's detail never faded and shimmered in a band — the critics.)
            float fp = best * pxA / mo.w / max(dot(n, -d), 0.03);
            col = moonFace(n, normalize(uStar - d * best), mk, m1, m2, fp, -d);
            }
          } else if (starFirst) {
            col = starSurface(d, ts, uStar);
          } else {
            // Stars, hidden when the star is near the view (it sets the exposure).
            float glareK = smoothstep(0.6, 0.15, ang - sAng);
            col = skyBack(d) * (1.0 - 0.95 * glareK);
          }
          // The corona, the chromosphere's rim, the prominences (where the ray passes just off the disc, not behind a
          // world), and a tight glare — the star's own light, not a halo laid over the screen.
          if (!starFirst && !(body && best < length(uStar))) col += starHalo(d, uStar, sm, ang, sAng);
          // (The star's limb anti-aliased: a pixel straddling it mixes the disc and the halo by how much of it the disc
          //  covers — up close the limb was a stair-step against the corona, the critics.)
          {
            float pxKm = sDist * pxA;
            if (!body && abs(sm) < pxKm * 1.5 && dot(d, sDir) > 0.0) {
              float cov = clamp(0.5 - sm / pxKm, 0.0, 1.0);
              vec3 cS = starSurface(d, ts > 0.0 ? ts : dot(uStar, d), uStar);
              vec3 cH = skyBack(d) * 0.05 + starHalo(d, uStar, max(sm, 0.0), ang, sAng);
              col = mix(cH, cS, cov);
            }
          }
          // The comet's coma and tails, glowing in front of whatever the ray meets beyond them.
          col += cometLight(d, starFirst ? ts : body ? best : 1e30, pxA);
          // The asteroid belt's faint band (the star at the origin: the camera is at −uStar).
          col += beltGlow(d, -uStar, starFirst ? ts : body ? best : 1e30);
          // Each planet's thin limb, where the ray passes just above it (not behind a nearer body).
          for (int i = 0; i < NP; i++) {
            float r = uPl[i].w, m = misses[i];
            float b = dot(uPl[i].xyz, d);
            if (m <= 0.0 || b <= 0.0 || (body && b > best)) continue;
            vec3 q = d * b - uPl[i].xyz;
            vec3 rn = normalize(q);
            vec3 L = normalize(uStar - d * b);
            float lit = smoothstep(-0.25, 0.3, dot(rn, L));
            float px = max(fwidth(m), 0.5);
            col += uAtm[i].rgb * exp(-m / max(r * 0.008, px * 0.6)) * lit * 0.9 * uAtm[i].w;
          }
          #ifdef WARP
          {
            // The jump: the stars run out into streaks racing past from the point you are headed for — a lane every 1.2°
            // round it, a third to two thirds of them lit as the drive builds, each a dash bright at its head and fading
            // to its tail, in three tiers (most dim and thin, a few bright); longer and faster the faster you go (uWarpS);
            // violet-blue near the heart, white, faint amber at the edges (the light shifted). (Dashes evenly spaced in the
            // log of the angle off the heart: they open out as they come past, as a perspective would.)
            vec3 wv = uWarp.xyz; float wk = uWarp.w, ws = uWarpS;
            float ca = clamp(dot(d, wv), -1.0, 1.0), th = acos(ca);
            vec3 pr = d - wv * ca;
            float lf = (atan(dot(pr, uWarpE2), dot(pr, uWarpE1)) / 6.2831853 + 0.5) * 300.0, lane = floor(lf);
            vec2 h = whF(vec2(lane, 17.0)), h2 = whF(vec2(lane, 41.0));
            // (At least ~1.5 px wide, its light spread over that: near the heart the lanes crowd and would shimmer — and
            //  they fade out there anyway.)
            float lw = max(0.75, fwidth(lf));
            float thin = (1.0 - smoothstep(0.0, lw, abs(fract(lf) - 0.5) * 2.0)) * min(1.0, 0.75 / lw);
            float run = fract(log(th + 0.015) * (1.1 + h.x) - uWarpT * (0.7 + h.y * 1.3) + h2.x * 9.0);
            float len = (0.16 + 0.3 * h2.y) * (0.55 + 0.8 * ws);
            // (Its head the outer end — the way it travels — bright, fading back to its tail.)
            float dash = smoothstep(0.0, len, run) * (1.0 - smoothstep(len, len + 0.03, run));
            float on = step(0.92 - 0.45 * wk, h.y);
            float tier = h2.x < 0.7 ? 0.35 : h2.x < 0.95 ? 0.8 : 2.0;
            float sk = thin * dash * dash * on * smoothstep(0.07, 0.3, th) * tier;
            vec3 sc = mix(mix(vec3(0.62, 0.62, 1.25), vec3(1.0, 1.0, 1.05), smoothstep(0.15, 0.6, th)), vec3(1.1, 0.85, 0.62), smoothstep(0.8, 1.5, th));
            // (Below the middle a little dimmer: the speed readout sits there — read over full streaks it was lost.)
            float low = 1.0 - 0.45 * smoothstep(0.1, 0.6, max(0.0, -dot(pr, uCamUp)) / max(sin(th), 1e-3) * smoothstep(0.3, 0.9, th));
            col = col * (1.0 - 0.6 * wk) + sc * sk * (0.3 + 1.2 * wk) * wk * low;
            // The tunnel's heart: a glow that grows with the speed, and the white point at its centre.
            col += vec3(0.3, 0.45, 1.0) * wk * wk * (0.25 + 0.35 * ws) * exp(-th * th * mix(9.0, 4.0, ws)) + vec3(0.9, 0.95, 1.0) * wk * wk * exp(-th * th * 120.0);
          }
          // The drop out (and the kick in): a flash of blue-white light over everything, a fifth of a second.
          col += vec3(0.75, 0.85, 1.0) * uWarpF * 3.0;
          #endif
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
    this.mat.defines = {}
    this.matPlain = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.mat.uniforms, vertexShader: this.mat.vertexShader, fragmentShader: this.mat.fragmentShader, defines: { NO_MOONS: '' } })
    this.matWarp = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: this.mat.uniforms, vertexShader: this.mat.vertexShader, fragmentShader: this.mat.fragmentShader, defines: { NO_MOONS: '', WARP: '' } })
  }

  /** Before rendering: the bodies relative to the camera, which is at ship (metres) + camera offset. */
  update(camera: THREE.PerspectiveCamera, eye: THREE.Vector3, time: number): void {
    const u = this.mat.uniforms
    camera.updateMatrixWorld()
    u.uInvProj.value.copy(camera.projectionMatrixInverse)
    u.uCamRot.value.setFromMatrix4(camera.matrixWorld)
    ;(u.uCamUp.value as THREE.Vector3).setFromMatrixColumn(camera.matrixWorld, 1).normalize()
    PLANETS.forEach((p, i) => {
      this.rel.subVectors(p.pos, eye).multiplyScalar(0.001)
      ;(u.uPl.value as THREE.Vector4[])[i].set(this.rel.x, this.rel.y, this.rel.z, PLANET_R / 1000)
    })
    u.uStar.value.copy(eye).multiplyScalar(-0.001)
    // Only the moons more than ~a fifth of a pixel across are tested (packed first): far off, seven sphere tests on
    // every pixel for specks no one can see were ~9% of the frame on LOW.
    const px = (THREE.MathUtils.degToRad(camera.fov) / Math.max(1, innerHeight)) * 0.2
    let n = 0
    u.uMoSkipI.value = -1
    ;(u.uMoSkip.value as THREE.Vector4).set(this.skipN.x, this.skipN.y, this.skipN.z, this.skipCos)
    // (On screen: within the view's half-diagonal of the camera's axis, plus its own angular radius.)
    const half = Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2) * Math.sqrt(1 + camera.aspect * camera.aspect))
    camera.getWorldDirection(this.fwd)
    this.moonsInView = false
    for (let j = 0; j < MOONS.length; j++) {
      const m = MOONS[j]
      this.rel.subVectors(m.pos, eye)
      const dist = this.rel.length()
      if (m.r / dist < px) continue
      if (Math.acos(THREE.MathUtils.clamp(this.rel.dot(this.fwd) / dist, -1, 1)) < half + Math.asin(Math.min(1, m.r / dist)) + 0.02) this.moonsInView = true
      this.rel.multiplyScalar(0.001)
      ;(u.uMo.value as THREE.Vector4[])[n].set(this.rel.x, this.rel.y, this.rel.z, m.r / 1000)
      ;(u.uMoK.value as THREE.Vector4[])[n].set(m.kind, m.seed, 0, 0)
      ;(u.uMoC1.value as THREE.Vector3[])[n].set(...m.c1)
      ;(u.uMoC2.value as THREE.Vector3[])[n].set(...m.c2)
      if (j === this.skipMoon) u.uMoSkipI.value = n
      n++
    }
    u.uMoN.value = n
    const c = this.comet
    this.rel.subVectors(c.pos, eye).multiplyScalar(0.001); u.uCo.value.set(this.rel.x, this.rel.y, this.rel.z, c.act)
    u.uCoIon.value.set(c.ionDir.x, c.ionDir.y, c.ionDir.z, c.ionLen / 1000)
    u.uCoD1.value.subVectors(c.dust1, eye).multiplyScalar(0.001)
    u.uCoD2.value.subVectors(c.dust2, eye).multiplyScalar(0.001)
    u.uCoR.value = c.coma / 1000
    this.rel.subVectors(c.bound, eye).multiplyScalar(0.001); u.uCoB.value.set(this.rel.x, this.rel.y, this.rel.z, c.boundR / 1000)
    u.uTime.value = time
  }

  /** The star's flares: one going off every 50–100 s (the first ~20 s in), each ~24 s from burst to fade, on the limb as
   *  you see it from where you are when it starts. `flareAt` is where (unit, from the star's centre), `flareT` how far
   *  through (0 … 1, −1 none). Returns true the step one starts. */
  readonly flareAt = new THREE.Vector3(0, 1, 0)
  flareT = -1
  flareNext = 20
  static readonly FLARE_DUR = 24
  stepFlare(dt: number, eye: THREE.Vector3): boolean {
    let started = false
    if (this.flareT >= 0) { this.flareT += dt / StarSystem.FLARE_DUR; if (this.flareT > 1) { this.flareT = -1; this.flareNext = 50 + Math.random() * 50 } }
    else if ((this.flareNext -= dt) <= 0) {
      // (On the limb from here: a random way, mostly square to the line from the star to you — so you see it stand off
      //  the edge, not face-on.)
      const to = this.fwd.copy(eye).normalize()
      this.flareAt.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize().addScaledVector(to, 0.25 - 0.85 * this.flareAt.dot(to)).normalize()
      this.flareT = 0; started = true
    }
    ;(this.mat.uniforms.uFlare.value as THREE.Vector4).set(this.flareAt.x, this.flareAt.y, this.flareAt.z, this.flareT)
    return started
  }
  /** A flare's heat on a point (m from the star's centre): its wave, out to ~3.5 million km on the side it went off. */
  flareHeat(at: THREE.Vector3): number {
    if (this.flareT < 0) return 0
    const p = this.flareT, d = at.length()
    const k = THREE.MathUtils.smoothstep(p, 0.08, 0.22) * (1 - THREE.MathUtils.smoothstep(p, 0.5, 0.9))
    const cone = THREE.MathUtils.smoothstep(at.dot(this.flareAt) / Math.max(d, 1), 0.3, 0.8)
    return k * cone * (1 - THREE.MathUtils.smoothstep(d - STAR_R, 1.5e9, 3.5e9))
  }
  /** The nearest moon to a point (m): which, how far above its surface. */
  nearestMoon(at: THREE.Vector3): { j: number; alt: number } {
    let j = 0, alt = Infinity
    for (let k = 0; k < MOONS.length; k++) { const a = at.distanceTo(MOONS[k].pos) - MOONS[k].r; if (a < alt) { alt = a; j = k } }
    return { j, alt }
  }
  /** The nearest body to a point (metres): which, how far above its surface. */
  nearest(at: THREE.Vector3): { i: number; alt: number } {
    let i = -1, alt = at.length() - STAR_R
    PLANETS.forEach((p, k) => { const a = at.distanceTo(p.pos) - PLANET_R; if (a < alt) { alt = a; i = k } })
    return { i, alt }
  }
}
void BIOME
