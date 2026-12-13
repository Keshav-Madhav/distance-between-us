// The worlds' moons: what each one is (here), where it is (src/system.ts places it round its world), and how its
// face is drawn (MOON_GLSL, shared by ORBIT's pass and each world's own sky, so a moon is the same moon from both).
// They give each world's sky its scale: from the ground the big ones hang ~4-4.5° across (eight or nine of our Moons — at
// 2° they were specks in a racing camera's wide view), the small ones ~2.5°; in ORBIT each world flies with its moon
// 7-12 world-radii off (at 3-7 the pair read as a desk model — the user: "scale feels less"), and they are places to
// fly to — cratered down to ~1 km, so a pass 60 km over one holds up.
import * as THREE from 'three'
import { fbmTJS } from './noisedata'
import type { PlanetBiome } from './space'

/** 0 rock (grey highlands, dark seas, craters), 1 sulphur (young volcanic: yellows, frost, black vents), 2 ice
 *  (cracked white shell, few craters), 3 rust (red dust over craters). */
export type MoonKind = 0 | 1 | 2 | 3
export interface MoonDef {
  name: string
  world: PlanetBiome
  /** Radius and distance from its world's centre (m). */
  r: number
  dist: number
  /** Where round its world (deg): `ph` along the orbital plane from the star's direction toward the plane's side,
   *  `th` out of it. Chosen so every course on that world sees it ~25-40° up, about a quarter-turn from its sun. */
  ph: number
  th: number
  kind: MoonKind
  /** Albedo (linear): highlands / seas, or the kind's two colours. */
  c1: [number, number, number]
  c2: [number, number, number]
  seed: number
}
export const MOON_DEFS: MoonDef[] = [
  { name: 'BRIMSTONE', world: 'lava', r: 2.25e+06, dist: 5.76e+07, ph: 80, th: 50, kind: 1, c1: [0.68, 0.55, 0.2], c2: [0.42, 0.12, 0.025], seed: 3.1 },
  { name: 'ASH', world: 'desert', r: 2.5e+06, dist: 6.4e+07, ph: 80, th: 50, kind: 0, c1: [0.3, 0.29, 0.28], c2: [0.1, 0.1, 0.11], seed: 7.7 },
  { name: 'FLINT', world: 'desert', r: 5.62e+05, dist: 2.56e+07, ph: 40, th: -30, kind: 0, c1: [0.17, 0.155, 0.14], c2: [0.08, 0.075, 0.07], seed: 12.4 },
  { name: 'GLASS', world: 'forest', r: 1.88e+06, dist: 4.8e+07, ph: 80, th: 50, kind: 2, c1: [0.7, 0.76, 0.82], c2: [0.3, 0.16, 0.07], seed: 5.3 },
  { name: 'TIDE', world: 'jungle', r: 3.25e+06, dist: 6.72e+07, ph: 80, th: 45, kind: 0, c1: [0.34, 0.33, 0.31], c2: [0.085, 0.085, 0.095], seed: 9.2 },
  { name: 'RUST', world: 'ice', r: 1.88e+06, dist: 5.12e+07, ph: 80, th: 50, kind: 3, c1: [0.36, 0.2, 0.1], c2: [0.13, 0.055, 0.03], seed: 2.6 },
  // YAKOU's moon: big and pale, low over its bay (the mirror grid's disc on the horizon).
  { name: 'PEARL', world: 'city', r: 3.0e+06, dist: 6.2e+07, ph: 80, th: 40, kind: 0, c1: [0.62, 0.6, 0.66], c2: [0.3, 0.28, 0.34], seed: 4.4 },
  { name: 'SHARD', world: 'ice', r: 6.25e+05, dist: 2.72e+07, ph: 40, th: -30, kind: 0, c1: [0.2, 0.2, 0.21], c2: [0.1, 0.1, 0.11], seed: 14.8 },
]
/** The most moons any one world has (its sky's uniforms). */
export const MOONS_PER_WORLD = 2
/** The cruise eases you down to this over a moon's ground (m) — below it, W and Shift are yours. */
export const MOON_KEEP = 2_000
/** Lower and you've touched it (m): thrown off, most of your speed gone (src/main.ts). */
export const MOON_TOUCH = 120

/** GLSL: a moon's face. moonFace(n, L, k, c1, c2, fp): n = the surface normal in the system's frame (moons don't
 *  turn), L = toward the star, k = (kind, seed, -, -), fp = the surface (in moon radii) one pixel spans. Needs fbmT. */
export const MOON_GLSL = /* glsl */ `
        uniform float uMoonLayers; // crater scales drawn (LOW 4, else 6)
        // Four randoms per cell, no sin() (SwiftShader pays dearly for it: three sin-hashes a cell were most of a
        // moon's cost on LOW). In integers (a PCG-style mix of the cell's two coordinates): exact, so the game's own
        // copy of a moon's ground (src/moons.ts moonHeightJS — what you touch) lands the craters where they're drawn.
        // (The float hash it replaced kept ~3e-4 of precision: a big crater sat a km off from the CPU's.)
        vec4 mo_h4(vec2 p) {
          uvec4 v = uvec4(uint(int(p.x)), uint(int(p.y)), 0u, 0u);
          v.z = v.x ^ v.y; v.w = v.x + v.y;
          v = v * 1664525u + 1013904223u;
          v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
          v ^= v >> 16u;
          v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
          return vec4(v >> 8u) * (1.0 / 16777216.0);
        }
        // Noise on the sphere (three projections blended by the normal), contrast restored.
        float mo_tri(vec3 n, float s, float o) {
          vec3 w = abs(n); w /= (w.x + w.y + w.z);
          float v = fbmT(n.yz * s + o) * w.x + fbmT(n.zx * s + o * 1.7) * w.y + fbmT(n.xy * s + o * 2.3) * w.z;
          return clamp((v - 0.5) * 1.9 + 0.5, 0.0, 1.0);
        }
        // One layer of craters on a plane, cells of 1 (a crater in a cell with chance dens): the slope the light sees
        // (xy), fresh ejecta's brightness (z), the floors' (w). A bowl, a raised rim, a skirt. Each crater's centre
        // sits in the middle half of its cell and reaches at most 0.42, so only the four cells round the pixel's
        // nearest corner can touch it (exact, and 4 cells instead of 9).
        // ls: the sun's way across this plane (unit); tanE: how high it stands over the ground (tan of its elevation);
        // shade: the light left after the craters' rims have cast their shadows (min over them).
        vec4 mo_craters(vec2 p, float dens, vec2 ls, float tanE, inout float shade) {
          vec2 i = floor(p), f = fract(p), o = step(0.5, f) - 1.0, g2 = vec2(0.0);
          float ej = 0.0, fl = 0.0;
          for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
            vec2 g = o + vec2(float(x), float(y));
            vec4 h = mo_h4(i + g);
            if (h.z > dens) continue;
            float rr = 0.08 + 0.22 * h.x * h.x;
            vec2 v = f - g - (0.25 + 0.5 * fract(h.yx * 7.13 + h.w));
            float d = length(v), r = d / rr;
            if (r > 1.4) continue;
            // Its age (h.w): old ones worn shallow with soft rims, fresh ones deep and sharp, a bright splash round them.
            float age = h.w, sharp = mix(7.0, 18.0, age);
            float e = r - 1.0, ge = exp(-e * e * sharp);
            // A flat floor and a wall steepening into the rim, smoothly — a bowl sloped all the way across, cut off
            // at the rim, put a hard-edged black half-moon in every big crater at a low sun (the critics).
            float wall = 2.2 * smoothstep(0.45, 0.93, r) * (1.0 - smoothstep(0.93, 1.03, r));
            // Its shadow: the rim between this point and the sun stands higher than the sun's ray has climbed by the
            // time it gets there — the far wall's foot and the floor go dark at a low sun (lit only by tipping the
            // walls' light, the craters read as dimples).
            if (r < 1.0) {
              vec2 u = v / rr;
              float b = dot(u, ls), t = -b + sqrt(max(b * b - r * r + 1.0, 0.0));
              float depthB = 0.36 * mix(0.3, 1.0, age) * (1.0 - smoothstep(0.45, 0.93, r));
              shade = min(shade, 1.0 - 0.88 * smoothstep(0.0, 0.05, depthB - t * tanE));
            }
            // (The rim's outer skirt eased to nothing by the cell's reach, r 1.4: cut there, an old crater's skirt left a
            //  faint hard ring round it — the critics, far off.)
            float dH = (wall - 0.6 * sharp * e * ge * (1.0 - smoothstep(1.15, 1.4, r))) * mix(0.3, 1.0, age);
            g2 += dH * v / max(d, 1e-4);
            fl += smoothstep(0.85, 0.5, r) * (1.0 - age);
            // Fresh ones' bright splash: soft off the rim, thinning outward, broken into rays.
            // (The rays only from a little out past the rim, faded in: broken right at the rim they read as a cog's teeth.)
            if (age > 0.82 && r > 0.9) {
              float a = atan(v.y, v.x) * 1.5915 + h.y * 7.0;
              float ray = 0.35 + 0.65 * smoothstep(0.25, 0.85, abs(fract(a) * 2.0 - 1.0));
              ej += smoothstep(0.95, 1.06, r) * (1.0 / (r * r * r)) * mix(1.0, ray, smoothstep(1.06, 1.3, r));
            }
          }
          return vec4(g2, ej, fl);
        }
        // Over the sphere: each projection where its weight counts (sharp blends: most pixels use one).
        vec4 mo_crater3(vec3 n, float s, float dens, float o, out vec3 G, vec3 Lt, float tanE, inout float shade) {
          vec3 w = abs(n); w *= w; w *= w; w *= w; w /= (w.x + w.y + w.z);
          vec4 acc = vec4(0.0); G = vec3(0.0);
          // (Each projection's shadows by its weight: a seam between them would show the switch.)
          float sx = 1.0, sy = 1.0, sz = 1.0;
          if (w.x > 0.05) { vec4 c = mo_craters(n.yz * s + o, dens, normalize(Lt.yz + 1e-6), tanE, sx); G += vec3(0.0, c.x, c.y) * w.x; acc += c * w.x; }
          if (w.y > 0.05) { vec4 c = mo_craters(n.zx * s + o + 3.3, dens, normalize(Lt.zx + 1e-6), tanE, sy); G += vec3(c.y, 0.0, c.x) * w.y; acc += c * w.y; }
          if (w.z > 0.05) { vec4 c = mo_craters(n.xy * s + o + 6.6, dens, normalize(Lt.xy + 1e-6), tanE, sz); G += vec3(c.x, c.y, 0.0) * w.z; acc += c * w.z; }
          shade = min(shade, 1.0 - (1.0 - sx) * w.x - (1.0 - sy) * w.y - (1.0 - sz) * w.z);
          return acc;
        }
        // A fixed turn of the sphere (by k): each noise layer turned its own way, so the noise texture's lattice — it
        // repeats every 8 — doesn't line up layer on layer into a weave (the critics).
        vec3 mo_rot(vec3 n, float k) {
          float c = cos(k), s = sin(k), c2 = cos(k * 1.7), s2 = sin(k * 1.7);
          vec3 r = vec3(c * n.x - s * n.z, n.y, s * n.x + c * n.z);
          return vec3(r.x, c2 * r.y - s2 * r.z, s2 * r.y + c2 * r.z);
        }
        vec3 moonFace(vec3 n, vec3 L, vec4 k, vec3 c1, vec3 c2, float fp, vec3 V) {
          int kind = int(k.x + 0.5);
          float sd = k.y;
          // (The seas first: fewer craters on them, from the third scale down — evenly everywhere read as a golf ball.)
          float sea0 = kind == 0 || kind == 3 ? smoothstep(0.5, 0.64, mo_tri(n, 2.2, sd) * 0.75 + mo_tri(n, 7.0, sd + 2.0) * 0.25) : 0.0;
          // Craters on four scales (a cell spans 1/s of a radius), each only once it spans a few pixels.
          float dens = kind == 0 ? 0.8 : kind == 3 ? 0.65 : kind == 2 ? 0.18 : 0.1;
          vec3 G = vec3(0.0), Gi;
          float ej = 0.0, fl = 0.0;
          // The sun along the ground here, and how high: for the craters' cast shadows.
          vec3 Lt = L - n * dot(L, n);
          float tanE = max(dot(L, n), 0.0) / max(length(Lt), 1e-3), shadeC = 1.0;
          // (Nine scales at HIGH, down to ~100 m craters on the big moons — each only once it spans a few pixels, so far
          //  off it costs nothing: skimming at 2 km, six left the ground smooth as clay — the player: "moons' surfaces
          //  look very weird".)
          float s = 3.0;
          for (int l = 0; l < 9; l++) {
            if (float(l) >= uMoonLayers) break;
            float fd = smoothstep(2.0, 6.0, (1.0 / s) / fp);
            if (fd <= 0.0) break;
            // (Young surfaces — ice, sulphur — keep a few big ones and very few small: peppered, they were shot full of holes.)
            float shL = 1.0;
            vec4 c = mo_crater3(n, s, dens * (l == 0 ? 0.7 : 1.0) * (kind == 1 || kind == 2 ? 1.0 / (1.0 + float(l) * 1.5) : 1.0) * (l >= 2 ? mix(1.0, 0.35, sea0) : 1.0), sd + float(l) * 11.0, Gi, Lt, tanE, shL);
            // (Each scale's shadows faded in with it, and the first — 300 km bowls — kept soft.)
            shadeC = min(shadeC, mix(1.0, shL, fd * (l == 0 ? 0.5 : 1.0)));
            // (RUST: the small ones filled with dust — half as deep: the same crater field as ASH in orange, otherwise.)
            if (kind == 3 && l >= 4) Gi *= 0.5;
            // (The biggest bowls' slopes softened: tipped full, a crater 300 km across threw a hard-edged black smear
            //  over the ground beside you.)
            G += Gi * fd * (l == 0 ? 0.35 : l == 1 ? 0.6 : 1.0); ej += c.z * fd; fl += c.w * fd * 0.25;
            s *= 3.0;
          }
          // Close in, the regolith: rolling ground and small rocks' grain on three scales below the craters (~800 m,
          // ~100 m, ~12 m on a big moon), each faded in by what a pixel spans — its bumps tip the light too.
          // (LOW: the first only.)
          float hi = step(6.5, uMoonLayers);
          float r1 = smoothstep(2.0, 6.0, (1.0 / 2700.0) / fp), r2 = smoothstep(2.0, 6.0, (1.0 / 19300.0) / fp) * hi, r3 = smoothstep(2.0, 6.0, (1.0 / 151000.0) / fp) * hi;
          vec3 n1 = mo_rot(n, 0.7), n2 = mo_rot(n, 1.9), n3 = mo_rot(n, 2.8);
          vec3 tg = normalize(cross(n, abs(n.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0))), bg = cross(n, tg);
          float rough = 0.0;
          vec3 tg1 = mo_rot(tg, 0.7), bg1 = mo_rot(bg, 0.7), tg2 = mo_rot(tg, 1.9), bg2 = mo_rot(bg, 1.9);
          if (r1 > 0.0) { float a = mo_tri(n1, 2700.0, sd + 21.0), b = mo_tri(n1 + tg1 * 0.00013, 2700.0, sd + 21.0), c = mo_tri(n1 + bg1 * 0.00013, 2700.0, sd + 21.0); G += (tg * (b - a) + bg * (c - a)) * 2.2 * r1; rough += (a - 0.5) * 0.25 * r1; }
          if (r2 > 0.0) { float a = mo_tri(n2, 19300.0, sd + 27.0), b = mo_tri(n2 + tg2 * 0.000018, 19300.0, sd + 27.0), c = mo_tri(n2 + bg2 * 0.000018, 19300.0, sd + 27.0); G += (tg * (b - a) + bg * (c - a)) * 1.6 * r2; rough += (a - 0.5) * 0.3 * r2; }
          if (r3 > 0.0) { float a = mo_tri(n3, 151000.0, sd + 33.0); rough += (a - 0.5) * 0.35 * r3; }
          // The light on the cratered ground: the normal tipped by the slopes (along the surface only).
          vec3 nb = normalize(n - (G - n * dot(G, n)) * 0.4);
          // Lit as a dusty airless surface is (lunar-Lambert: bright right to its edge, toward the sun's side), not as
          // plaster (plain Lambert: the craters read as dimples in plastic — the critics).
          float muL = max(dot(nb, L), 0.0), muV = max(dot(nb, V), 0.05);
          float lit = mix(muL, 2.0 * muL / (muL + muV), 0.7) * smoothstep(-0.02, 0.06, dot(n, L)) * shadeC;
          vec3 alb;
          if (kind == 1) {
            // Sulphur: yellows and oranges, white frost, black vents ringed in red.
            float t1 = mo_tri(n, 3.0, sd), t2 = mo_tri(n, 9.0, sd + 1.0), t3 = mo_tri(n, 26.0, sd + 3.0);
            alb = mix(c1, c2, smoothstep(0.42, 0.72, t1 * 0.7 + t2 * 0.3));
            alb = mix(alb, vec3(0.78, 0.76, 0.62), smoothstep(0.66, 0.78, t2) * 0.7);
            float vent = smoothstep(0.8, 0.86, t3) * smoothstep(0.55, 0.4, t2);
            alb = mix(alb, vec3(0.45, 0.07, 0.02), smoothstep(0.72, 0.8, t3) * smoothstep(0.55, 0.4, t2) * 0.8);
            alb = mix(alb, vec3(0.03, 0.025, 0.02), vent);
            // Close in: lava flows' lobes and crusted plains — flat yellow paint, up close, before.
            float t4 = mo_tri(mo_rot(n, 1.3), 83.0, sd + 5.0), t5 = mo_tri(mo_rot(n, 2.2), 611.0, sd + 9.0);
            alb *= 0.75 + 0.5 * mix(0.5, t4, smoothstep(2.0, 6.0, (1.0 / 83.0) / fp)) * mix(0.6, 0.4 + t5, smoothstep(2.0, 6.0, (1.0 / 611.0) / fp));
            alb = mix(alb, c2 * 0.6, smoothstep(0.62, 0.7, t4) * smoothstep(2.0, 6.0, (1.0 / 83.0) / fp) * 0.6);
            // (Frost on the flows' high ground.)
            alb = mix(alb, vec3(0.85, 0.84, 0.76), smoothstep(0.7, 0.8, t5) * smoothstep(2.0, 6.0, (1.0 / 611.0) / fp) * 0.5);
          } else if (kind == 2) {
            // Ice: a white shell, cracked across by long brown bands (each fades where it is finer than a pixel).
            alb = c1 * (0.88 + 0.16 * mo_tri(n, 4.0, sd));
            float a = abs(mo_tri(n, 3.0, sd + 2.0) - 0.5), b = abs(mo_tri(n, 8.0, sd + 4.0) - 0.5);
            float wa = 0.012 + fwidth(a), wb = 0.01 + fwidth(b);
            float lin = max(smoothstep(wa, 0.0, a) * min(1.0, 0.012 / wa), smoothstep(wb, 0.0, b) * min(1.0, 0.01 / wb) * 0.7);
            // (Faint now — the great-circle ridges below carry the shell; at full these contours read as a map's.)
            alb = mix(alb, c2, lin * 0.3);
            // Close in: finer cracks (each faded in when it's a few pixels wide) and the frost's grain.
            float cc = abs(mo_tri(mo_rot(n, 1.1), 37.0, sd + 6.0) - 0.5), wc = 0.008 + fwidth(cc);
            alb = mix(alb, c2 * 1.2, smoothstep(wc, 0.0, cc) * min(1.0, 0.008 / wc) * 0.55 * smoothstep(2.0, 6.0, (1.0 / 37.0) / fp));
            alb *= 0.92 + 0.16 * mo_tri(mo_rot(n, 2.4), 353.0, sd + 7.0) * smoothstep(2.0, 6.0, (1.0 / 353.0) / fp);
            // Long ridges along great circles across the shell — a bright crest between dark flanks (the old lines
            // alone were noise's contours: closed loops, a contour map).
            for (int q = 0; q < 5; q++) {
              vec3 ax = normalize(vec3(fract(sd * (1.7 + float(q) * 0.37)) - 0.5, fract(sd * (2.3 + float(q) * 0.53)) - 0.5, fract(sd * (3.1 + float(q) * 0.71)) - 0.5));
              float g = abs(dot(n, ax) + (mo_tri(n, 5.0, sd + float(q)) - 0.5) * 0.02), wg = 0.0035 + fwidth(g);
              alb = mix(alb, c2 * 0.8, smoothstep(wg * 2.2, wg, g) * (1.0 - smoothstep(wg, 0.0, g)) * 0.8);
              alb = mix(alb, c1 * 1.08, smoothstep(wg * 0.7, 0.0, g) * 0.5);
            }
          } else {
            // Rock and rust: bright highlands and dark seas (fewer craters on the seas), mottled.
            float sea = sea0 * (kind == 0 ? 1.0 : 0.6);
            alb = mix(c1, c2, sea) * (0.82 + 0.3 * mo_tri(n, 12.0, sd + 5.0));
            fl *= 1.0 - 0.6 * sea;
          }
          // Fresh craters' bright splash, older floors a little darker; and the dust's mottle, fine where you are close.
          alb *= (1.0 + min(ej, 1.0) * 0.55) * (1.0 - min(fl, 1.0) * 0.18);
          // (Two fixed octaves faded in by what a pixel spans — a scale following the distance made the dust swim.)
          float d1 = smoothstep(2.0, 6.0, (1.0 / 600.0) / fp), d2 = smoothstep(2.0, 6.0, (1.0 / 5000.0) / fp);
          if (d1 > 0.0) alb *= 1.0 + (mo_tri(mo_rot(n, 0.4), 540.0, sd + 8.0) - 0.5) * 0.22 * d1;
          if (d2 > 0.0) alb *= 1.0 + (mo_tri(mo_rot(n, 1.6), 4100.0, sd + 4.0) - 0.5) * 0.2 * d2;
          // (Its grain darkens and lightens the ground a little; and a little darker overall up close: lit full, the
          //  grey highlands read as plastic.)
          alb *= 1.0 + rough;
          // (A little fill — its world's light off the dark side and the shadows, planetshine: at 0.004 the shadows were
          //  ink, flat black blots with no shape in them — the critics.)
          return alb * (lit * 1.25 + 0.011);
        }
`

/** GLSL: a moon's relief — moonHeight(n, k, spc, relief) in moon radii at the surface direction n: the same craters as
 *  moonFace (same cells, same hash, same density over the seas) as heights, so the shading's slopes and the ground's shape
 *  agree; each scale only where it spans several of the mesh's vertices (spc: their spacing, radii). The biggest bowls
 *  are shallower than their shading's slopes say (`relief`: the cell size, radii, from which they're scaled down — a
 *  650 km basin is a few km deep, not thirty). Needs MOON_GLSL. */
export const MOON_H_GLSL = /* glsl */ `
        float mo_craterH(vec2 p, float dens) {
          vec2 i = floor(p), f = fract(p), o = step(0.5, f) - 1.0;
          float hs = 0.0;
          for (int y = 0; y <= 1; y++) for (int x = 0; x <= 1; x++) {
            vec2 g = o + vec2(float(x), float(y));
            vec4 h = mo_h4(i + g);
            if (h.z > dens) continue;
            float rr = 0.08 + 0.22 * h.x * h.x;
            vec2 v = f - g - (0.25 + 0.5 * fract(h.yx * 7.13 + h.w));
            float r = length(v) / rr;
            if (r > 1.4) continue;
            float age = h.w, sharp = mix(7.0, 18.0, age), e = r - 1.0;
            // (The bowl rising through the wall to the rim — the integral of moonFace's wall slope — and the rim's crest,
            //  gone by the cell's reach.)
            float H = -0.64 * (1.0 - smoothstep(0.42, 1.0, r)) + 0.3 * exp(-e * e * sharp) * (1.0 - smoothstep(1.15, 1.4, r));
            hs += H * rr * mix(0.3, 1.0, age);
          }
          return hs;
        }
        float moonHeight(vec3 n, vec4 k, float spc, float relief) {
          int kind = int(k.x + 0.5);
          float sd = k.y;
          float sea0 = kind == 0 || kind == 3 ? smoothstep(0.5, 0.64, mo_tri(n, 2.2, sd) * 0.75 + mo_tri(n, 7.0, sd + 2.0) * 0.25) : 0.0;
          float dens = kind == 0 ? 0.8 : kind == 3 ? 0.65 : kind == 2 ? 0.18 : 0.1;
          vec3 w = abs(n); w *= w; w *= w; w *= w; w /= (w.x + w.y + w.z);
          float s = 3.0, h = 0.0;
          for (int l = 0; l < 9; l++) {
            if (float(l) >= uMoonLayers) break;
            float fd = smoothstep(4.0, 9.0, (1.0 / s) / spc);
            if (fd <= 0.0) break;
            float dl = dens * (l == 0 ? 0.7 : 1.0) * (kind == 1 || kind == 2 ? 1.0 / (1.0 + float(l) * 1.5) : 1.0) * (l >= 2 ? mix(1.0, 0.35, sea0) : 1.0);
            float o = sd + float(l) * 11.0, c = 0.0;
            if (w.x > 0.05) c += mo_craterH(n.yz * s + o, dl) * w.x;
            if (w.y > 0.05) c += mo_craterH(n.zx * s + o + 3.3, dl) * w.y;
            if (w.z > 0.05) c += mo_craterH(n.xy * s + o + 6.6, dl) * w.z;
            float lk = (l == 0 ? 0.35 : l == 1 ? 0.6 : 1.0) * (kind == 3 && l >= 4 ? 0.5 : 1.0);
            h += c * 0.4 / s * lk * clamp(relief * s, 0.08, 1.0) * fd;
            s *= 3.0;
          }
          // The seas lie low; the highlands roll in hills a few tens of km across, a km or two high (shape only: their
          // slopes are gentle enough that the shading doesn't miss them) — so the horizon has mountains on it.
          float hills = (mo_tri(mo_rot(n, 0.9), 60.0, sd + 91.0) - 0.5) * 0.0015 + (mo_tri(mo_rot(n, 2.1), 230.0, sd + 97.0) - 0.5) * 0.0004 * smoothstep(3.0, 8.0, (1.0 / 230.0) / spc);
          return h - sea0 * 0.0003 + hills * (1.0 - 0.6 * sea0);
        }
`

/** A world's sky: its moons as the game sets them each frame (src/main.ts) — direction in this world's frame and
 *  angular radius (w, 0 = none), kind and seed, colours, and the star's direction in the system's frame. */
/** How many crater scales a moon's face draws (set by the quality: src/main.ts). Every material with MOON_GLSL needs it. */
export const MOON_LAYERS_U = { uMoonLayers: { value: 6 } }
export const MOON_SKY_U = {
  ...MOON_LAYERS_U,
  uMoonD: { value: Array.from({ length: MOONS_PER_WORLD }, () => new THREE.Vector4()) },
  uMoonK: { value: Array.from({ length: MOONS_PER_WORLD }, () => new THREE.Vector4()) },
  uMoonC1: { value: Array.from({ length: MOONS_PER_WORLD }, () => new THREE.Vector3()) },
  uMoonC2: { value: Array.from({ length: MOONS_PER_WORLD }, () => new THREE.Vector3()) },
  uMoonL: { value: new THREE.Vector3(0, 1, 0) },
}
/** GLSL: moonSky(d, skyM, pxA) — this world's moons over direction d (its frame): their light (rgb) and how much of
 *  what is behind them they hide (a). The face is turned into the system's frame (skyM), so its craters are the ones
 *  ORBIT draws. pxA: one pixel's angle. Needs MOON_GLSL. */
export const MOON_SKY_GLSL = /* glsl */ `
        uniform vec4 uMoonD[${MOONS_PER_WORLD}], uMoonK[${MOONS_PER_WORLD}];
        uniform vec3 uMoonC1[${MOONS_PER_WORLD}], uMoonC2[${MOONS_PER_WORLD}];
        uniform vec3 uMoonL;
        vec4 moonSky(vec3 d, mat3 skyM, float pxA) {
          vec4 acc = vec4(0.0);
          for (int j = 0; j < ${MOONS_PER_WORLD}; j++) {
            vec4 md = uMoonD[j];
            if (md.w <= 0.0) continue;
            float a = sin(md.w), b = dot(d, md.xyz), pp = 1.0 - b * b;
            if (b <= 0.0 || pp > (a + pxA) * (a + pxA)) continue;
            float edge = 1.0 - smoothstep(a - pxA, a + pxA * 0.5, sqrt(pp));
            float t = b - sqrt(max(a * a - pp, 0.0));
            vec3 nS = normalize(skyM * ((d * t - md.xyz) / a));
            vec3 c = moonFace(nS, uMoonL, uMoonK[j], uMoonC1[j], uMoonC2[j], pxA / a, normalize(skyM * -d));
            acc = vec4(mix(acc.rgb, c, edge), max(acc.a, edge));
          }
          return acc;
        }
`

// ── The relief on the CPU (src/main.ts: where the ground is under you — touch, the cruise's floor, the height read out) ──
// The same sums as MOON_H_GLSL in single precision where the hash needs it (Math.fround), so the craters land where the GPU
// draws them.
const F = Math.fround
const fract = (x: number) => x - Math.floor(x)
/** mo_h4: the same integer mix, uint32 arithmetic (Math.imul, >>> 0) — bit for bit the GPU's. */
function h4(px: number, py: number): [number, number, number, number] {
  let x = px | 0, y = py | 0
  let z = (x ^ y) >>> 0, w = (x + y) >>> 0
  x = (Math.imul(x >>> 0, 1664525) + 1013904223) >>> 0; y = (Math.imul(y >>> 0, 1664525) + 1013904223) >>> 0
  z = (Math.imul(z, 1664525) + 1013904223) >>> 0; w = (Math.imul(w, 1664525) + 1013904223) >>> 0
  x = (x + Math.imul(y, w)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0; w = (w + Math.imul(y, z)) >>> 0
  x = (x ^ (x >>> 16)) >>> 0; y = (y ^ (y >>> 16)) >>> 0; z = (z ^ (z >>> 16)) >>> 0; w = (w ^ (w >>> 16)) >>> 0
  x = (x + Math.imul(y, w)) >>> 0; y = (y + Math.imul(z, x)) >>> 0; z = (z + Math.imul(x, y)) >>> 0; w = (w + Math.imul(y, z)) >>> 0
  const k = 1 / 16777216
  return [(x >>> 8) * k, (y >>> 8) * k, (z >>> 8) * k, (w >>> 8) * k]
}
function triJS(nx: number, ny: number, nz: number, s: number, o: number): number {
  let wx = Math.abs(nx), wy = Math.abs(ny), wz = Math.abs(nz); const ws = wx + wy + wz; wx /= ws; wy /= ws; wz /= ws
  const v = fbmTJS(ny * s + o, nz * s + o) * wx + fbmTJS(nz * s + o * 1.7, nx * s + o * 1.7) * wy + fbmTJS(nx * s + o * 2.3, ny * s + o * 2.3) * wz
  return Math.min(1, Math.max(0, (v - 0.5) * 1.9 + 0.5))
}
const sstep = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
function craterHJS(px: number, py: number, dens: number): number {
  const ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, ox = fx >= 0.5 ? 0 : -1, oy = fy >= 0.5 ? 0 : -1
  let hs = 0
  for (let y = 0; y <= 1; y++) for (let x = 0; x <= 1; x++) {
    const gx = ox + x, gy = oy + y
    const h = h4(ix + gx, iy + gy)
    if (h[2] > dens) continue
    const rr = 0.08 + 0.22 * h[0] * h[0]
    const vx = fx - gx - (0.25 + 0.5 * fract(h[1] * 7.13 + h[3])), vy = fy - gy - (0.25 + 0.5 * fract(h[0] * 7.13 + h[3]))
    const r = Math.hypot(vx, vy) / rr
    if (r > 1.4) continue
    const age = h[3], sharp = 7 + 11 * age, e = r - 1
    const H = -0.64 * (1 - sstep(0.42, 1.0, r)) + 0.3 * Math.exp(-e * e * sharp) * (1 - sstep(1.15, 1.4, r))
    hs += H * rr * (0.3 + 0.7 * age)
  }
  return hs
}
/** A moon's relief at the surface direction n (unit), in metres — MOON_H_GLSL's, with every scale down to `minCell` m. */
export function moonHeightJS(m: MoonDef, n: THREE.Vector3, layers: number, relief: number, minCell = 300): number {
  const kind = m.kind, sd = m.seed, nx = n.x, ny = n.y, nz = n.z
  const sea0 = kind === 0 || kind === 3 ? sstep(0.5, 0.64, triJS(nx, ny, nz, 2.2, sd) * 0.75 + triJS(nx, ny, nz, 7.0, sd + 2) * 0.25) : 0
  const dens = kind === 0 ? 0.8 : kind === 3 ? 0.65 : kind === 2 ? 0.18 : 0.1
  let wx = Math.abs(nx), wy = Math.abs(ny), wz = Math.abs(nz)
  wx = wx ** 8; wy = wy ** 8; wz = wz ** 8; const ws = wx + wy + wz; wx /= ws; wy /= ws; wz /= ws
  let s = 3, h = 0
  for (let l = 0; l < 9 && l < layers; l++) {
    if (m.r / s < minCell) break
    const dl = dens * (l === 0 ? 0.7 : 1) * (kind === 1 || kind === 2 ? 1 / (1 + l * 1.5) : 1) * (l >= 2 ? 1 - 0.65 * sea0 : 1)
    const o = sd + l * 11
    let c = 0
    // (The GPU's float32 products for the cell coordinates: the cells must be the same ones.)
    if (wx > 0.05) c += craterHJS(F(F(ny * s) + o), F(F(nz * s) + o), dl) * wx
    if (wy > 0.05) c += craterHJS(F(F(F(nz * s) + o) + F(3.3)), F(F(F(nx * s) + o) + F(3.3)), dl) * wy
    if (wz > 0.05) c += craterHJS(F(F(F(nx * s) + o) + F(6.6)), F(F(F(ny * s) + o) + F(6.6)), dl) * wz
    const lk = (l === 0 ? 0.35 : l === 1 ? 0.6 : 1) * (kind === 3 && l >= 4 ? 0.5 : 1)
    h += (c * 0.4) / s * lk * Math.min(1, Math.max(0.08, relief * s))
    s *= 3
  }
  const n1 = rotJS(nx, ny, nz, 0.9), n2 = rotJS(nx, ny, nz, 2.1)
  const hills = (triJS(n1[0], n1[1], n1[2], 60, sd + 91) - 0.5) * 0.0015 + (m.r / 230 >= minCell ? (triJS(n2[0], n2[1], n2[2], 230, sd + 97) - 0.5) * 0.0004 : 0)
  return (h - sea0 * 0.0003 + hills * (1 - 0.6 * sea0)) * m.r
}
/** mo_rot: a fixed turn of the sphere by k. */
function rotJS(x: number, y: number, z: number, k: number): [number, number, number] {
  const c = Math.cos(k), s = Math.sin(k), c2 = Math.cos(k * 1.7), s2 = Math.sin(k * 1.7)
  const rx = c * x - s * z, ry = y, rz = s * x + c * z
  return [rx, c2 * ry - s2 * rz, s2 * ry + c2 * rz]
}
