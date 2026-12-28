// YAKOU's buildings, drawn: the blocks round the camera (src/citylayout.ts) as instanced boxes — the near ones with
// their whole facades (lit windows in floor bands, neon trims, screens, crowns), the far ones in a cheap shader — rebuilt
// only when the camera crosses into another block (at Mach 8, about once a second: a few thousand floats).
import * as THREE from 'three'
import { B, blockAll, CELL, CITY_K, GS, hasBlock, LS, S, TRAIN_TRACK, TRUNK_TRACK, uvOf } from './citylayout'
import { CITY_TINT_U, MOUND_U, WORLD_FADE } from './terrain'
import { WORLD_GLSL } from './shaders'
import { CITY_LAYER } from './cityreflect'
import { uploadFirst } from './upload'

/** Blocks drawn with their whole facades (± cells round the camera), and in all (past that the haze has them). (At the
 *  half scale, 2026-12-06: blocks a quarter of the ground they were, more of them — 9 km near, 22 km in all.) */
const NEAR = 5, FAR = 12
/** Design metres a world metre (1 / citylayout's K): the shaders draw facades, signs and lanterns at design size. */
const DS = (1 / CITY_K).toFixed(4)
const MAX_TREE = 12000, MAX_NEAR = 14000, MAX_FAR = 9000, MAX_SIGNS = 12000, MAX_ROOF = 3000, MAX_LAMP = 16000, MAX_HOLO = 600

const VS = /* glsl */ `
${WORLD_GLSL}
attribute vec3 iPos; attribute vec3 iSize; attribute float iYaw; attribute vec4 iMeta;
varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec4 vMeta; varying vec3 vSize; varying vec3 vLp; varying vec3 vLn;
void main() {
  vec3 lp = position * iSize;
  vLn = normal;
  float c = cos(iYaw), s = sin(iYaw);
  vec3 w = iPos + vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z);
  // (Its size and coordinates in design metres: ×${DS}.)
  vW = w; vMeta = iMeta; vSize = iSize * ${DS}; vLp = lp * ${DS};
  bool sx = abs(normal.x) > 0.5;
  // The face's own coordinates: across it (m, centred), up it (m from the part's foot), its width, roof/floor.
  vF = vec4((sx ? lp.z : lp.x) * ${DS}, lp.y * ${DS}, (sx ? iSize.z : iSize.x) * ${DS}, normal.y);
  // (Climbing to space: the city sinks with the ground's curvature, as the ground's own rings do.)
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`

const FS_HEAD = /* glsl */ `
${WORLD_GLSL}
// (A height in design metres.)
#define WY (vW.y * ${DS})
uniform float uT;
varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec4 vMeta; varying vec3 vSize; varying vec3 vLp; varying vec3 vLn;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// Box-filtered coverage of a strip |d| < w by a pixel (no shimmer when the strip is thinner than a pixel).
float aline(float d, float w) { float fw = max(fwidth(d), 1e-4); d = abs(d); return clamp((min(d + 0.5 * fw, w) - max(d - 0.5 * fw, -w)) / fw, 0.0, 1.0); }
// The part's district (src/citylayout.ts: 0 downtown, 1 the old town, 2 the bay, 3 the rain quarter), set first in main:
// each has its own neon and its own windows.
float gD = 0.0;
vec3 neonOf(float h) {
  int i = int(mod(floor(h * 4.0), 4.0));
  if (gD < 0.5) return i == 0 ? vec3(1.0, 0.15, 0.75) * 3.0 : i == 1 ? vec3(0.15, 0.85, 1.0) * 3.0 : i == 2 ? vec3(0.2, 0.32, 1.0) * 3.5 : vec3(1.0, 0.42, 0.08) * 3.0;
  if (gD < 1.5) return i == 0 ? vec3(1.0, 0.12, 0.06) * 3.2 : i == 1 ? vec3(1.0, 0.55, 0.15) * 3.0 : i == 2 ? vec3(0.1, 0.9, 0.75) * 3.0 : vec3(1.0, 0.85, 0.6) * 2.6;
  if (gD < 2.5) return i == 0 ? vec3(0.15, 0.85, 1.0) * 3.2 : i == 1 ? vec3(0.9, 0.95, 1.0) * 2.6 : i == 2 ? vec3(1.0, 0.15, 0.75) * 3.0 : vec3(0.3, 0.45, 1.0) * 3.2;
  return i == 0 ? vec3(0.1, 0.9, 0.8) * 3.2 : i == 1 ? vec3(1.0, 0.45, 0.1) * 3.2 : i == 2 ? vec3(1.0, 0.3, 0.55) * 3.0 : vec3(0.15, 0.85, 1.0) * 3.0;
}
vec3 winOf(float ci) {
  vec3 w0 = vec3(1.0, 0.6, 0.3) * 1.5, w1 = vec3(0.55, 0.75, 1.0) * 1.4, w2 = vec3(0.15, 0.85, 1.0) * 2.2, w3 = vec3(1.0, 0.15, 0.75) * 2.2;
  if (gD > 2.5) { w0 = vec3(1.0, 0.6, 0.3) * 1.2; w1 = vec3(0.1, 0.9, 0.8) * 1.8; w2 = vec3(1.0, 0.45, 0.1) * 2.0; w3 = vec3(1.0, 0.3, 0.55) * 2.0; }
  else if (gD > 1.5) { w0 = vec3(0.85, 0.92, 1.0) * 1.7; w1 = vec3(0.15, 0.85, 1.0) * 1.8; w2 = vec3(1.0) * 1.8; w3 = vec3(1.0, 0.15, 0.75) * 2.2; }
  else if (gD > 0.5) { w0 = vec3(1.0, 0.55, 0.25) * 1.6; w1 = vec3(1.0, 0.7, 0.4) * 1.3; w2 = vec3(0.1, 0.9, 0.75) * 2.0; w3 = vec3(1.0, 0.12, 0.06) * 2.0; }
  return ci < 0.6 ? w0 : ci < 0.85 ? w1 : ci < 0.95 ? w2 : w3;
}
vec3 winAvg() { return winOf(0.3) * 0.6 + winOf(0.7) * 0.25 + winOf(0.9) * 0.1 + winOf(0.97) * 0.05; }

// The street's own light, on the lower facades.
const vec3 STREET = vec3(0.55, 0.3, 0.6);
`

/** The whole facade. */
const FS_NEAR = /* glsl */ `
${FS_HEAD}
// (Here, not in FS_HEAD: the signs' shaders share the head and don't carry these varyings.)
// The old town's fronts: dark wood frames, glowing paper screens, a lit shop floor.
vec3 woodFront(float seed, bool pagoda, bool toStreet) {
  vec3 wood = pagoda ? vec3(0.05, 0.008, 0.004) : vec3(0.022, 0.012, 0.007);
  vec2 uv = vec2(vF.x + 0.5 * vF.z, vF.y) / vec2(14.0, 20.0);
  vec2 id = floor(uv), f = fract(uv), fw = fwidth(uv);
  vec2 m = smoothstep(vec2(0.1) - fw, vec2(0.1) + fw, f) * (1.0 - smoothstep(vec2(0.9) - fw, vec2(0.9) + fw, f));
  float lat = max(aline(fract(f.x * 3.0) - 0.5, 0.04), aline(fract(f.y * 4.0) - 0.5, 0.03));
  float lit = step(h21(id + seed * 9.0), pagoda ? 0.3 : 0.45);
  vec3 pc = vec3(1.0, 0.55, 0.24) * (0.4 + 0.7 * h21(id * 3.1 + seed)) * 0.9;
  float lod = smoothstep(0.3, 0.9, max(fw.x, fw.y));
  vec3 c = wood + mix(m.x * m.y * lit * pc * (1.0 - lat * 0.7), pc * 0.11, lod);
  if (vF.y < 26.0 && toStreet && !pagoda) c = mix(c, vec3(1.0, 0.7, 0.4) * (0.7 + 0.6 * h21(vec2(floor(vF.x / 24.0), seed))), 0.55);
  // The eaves' lanterns lighting the wall under them — and the lanterns themselves, a row of them under the eaves and
  // a few at the door (drawn on the wall, round, ribbed: no geometry).
  c += vec3(1.0, 0.3, 0.1) * exp(-max(vSize.y - vF.y, 0.0) / 30.0) * 0.12;
  if (!pagoda) {
    float lx = vF.x + 0.5 * vF.z, ci = floor(lx / 30.0), red = step(0.25, h21(vec2(ci, seed)));
    vec2 q = vec2(lx - (ci + 0.5) * 30.0, vF.y - (vSize.y - 16.0)) / vec2(9.0, 12.0);
    vec2 q2 = vec2(lx - (ci + 0.5) * 30.0 - 9.0, vF.y - 30.0) / vec2(5.0, 7.0);
    float l1 = 1.0 - smoothstep(0.85, 1.0, length(q)), l2 = (1.0 - smoothstep(0.85, 1.0, length(q2))) * step(0.5, h21(vec2(ci, seed + 3.0)));
    vec3 lc = mix(vec3(1.0, 0.5, 0.14), vec3(1.0, 0.1, 0.04), red) * 3.0;
    c = mix(c, lc * (0.8 + 0.2 * cos(q.y * 9.0)) * (1.0 - 0.4 * length(q)), l1 * step(abs(q.y), 0.7));
    c = mix(c, lc * (1.0 - 0.4 * length(q2)), l2 * step(abs(q2.y), 0.7));
  }
  return c;
}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  float seed = vMeta.x, style = vMeta.y, flags = vMeta.z;
  gD = floor(flags / 2.0);
  float scr = mod(flags, 2.0);
  vec3 N = normalize(vN);
  vec3 col;
  float edgeD = min(vF.x + 0.5 * vF.z, 0.5 * vF.z - vF.x);
  if (style > 16.5) {
    // A shrine path's stone lantern: weathered granite, its firebox lit.
    col = vec3(0.045, 0.043, 0.04) * (0.75 + 0.25 * h21(floor(vLp.xy / 1.5) + seed));
    if (abs(vF.w) < 0.5 && vF.y > vSize.y * 0.6 && vF.y < vSize.y * 0.8 && abs(vF.x) < vF.z * 0.32) col = vec3(1.0, 0.55, 0.2) * 2.2;
    col += vec3(1.0, 0.5, 0.18) * 0.25 * smoothstep(vSize.y * 0.85, vSize.y * 0.6, vF.y) * step(vSize.y * 0.8, vF.y + 6.0);
  } else if (style > 15.5) {
    // A cedar: a dark trunk, its crown in tiers of needles, the paths' lanterns warming it from below.
    float hy = vLp.y / max(vSize.y, 1.0);
    if (hy < 0.13) col = vec3(0.008, 0.005, 0.004);
    else {
      float tier = aline(mod(vLp.y, 22.0) - 2.0, 2.5);
      col = vec3(0.006, 0.016, 0.01) * (0.7 + 0.6 * h11(seed * 7.0)) * (0.8 + 0.4 * tier);
      col *= 0.8 + 0.4 * h21(floor(vec2(atan(vLp.z, vLp.x) * 6.0, vLp.y / 8.0)) + seed);
    }
    col += vec3(1.0, 0.45, 0.15) * 0.025 * exp(-vLp.y / 50.0) * step(0.13, hy);
  } else if (style > 14.5) {
    // A railway's catenary masts and their arms: dark steel.
    col = vec3(0.025, 0.026, 0.03);
  } else if (style > 13.5) {
    // A railway's viaduct: a concrete deck, its two tracks on top (rails catching the light, sleepers), a row of lamps
    // along each side; over a cross street a steel girder bridge (flag).
    float aax = abs(vLp.x);
    if (vF.w > 0.5) {
      col = vec3(0.02, 0.019, 0.022);
      float tr = abs(aax - ${(TRAIN_TRACK / CITY_K).toFixed(1)});
      col += vec3(0.5, 0.52, 0.6) * 0.35 * aline(abs(tr - 7.0), 0.5);
      col += vec3(0.04) * step(tr, 11.0) * aline(mod(vLp.z, 4.0) - 2.0, 0.6);
    } else if (vF.w < -0.5) col = vec3(0.012) + vec3(1.0, 0.8, 0.5) * 0.8 * aline(mod(vLp.z, 60.0) - 30.0, 2.0) * aline(aax - vSize.x * 0.3, 2.0);
    else if (scr > 0.5) col = vec3(0.016, 0.024, 0.022) * (0.7 + 0.3 * aline(mod(vF.x, 12.0) - 6.0, 0.6)) + vec3(0.06) * aline(vF.y - 3.0, 0.5) + vec3(0.06) * aline(vF.y - vSize.y + 3.0, 0.5);
    else col = vec3(0.022, 0.021, 0.024) + vec3(1.0, 0.92, 0.8) * 2.2 * aline(vF.y - vSize.y + 3.0, 0.7) * step(0.5, fract(vF.x / 20.0));
  } else if (style > 12.5) {
    // LAST TRAIN's trunk line: a dark concrete deck, nine tracks across it — ballast a shade lighter, sleepers, the rails
    // catching the light — a white line inside each parapet; lit underneath in cold white; its sides a line of light.
    float ax = vLp.x, aax = abs(ax);
    if (vF.w > 0.5) {
      // (Every edge soft by its own pixel size, and far off the sleepers their average: hard-edged, the far tracks'
      //  ballast and sleeper ends ran in waves at a grazing angle — the critics.)
      float T = ${(TRUNK_TRACK / CITY_K).toFixed(1)}, tr = abs(ax - T * clamp(floor(ax / T + 0.5), -4.0, 4.0)), fw = fwidth(tr);
      float far = smoothstep(0.25, 0.8, fwidth(vLp.z) / 4.0);
      col = vec3(0.016, 0.016, 0.019) + vec3(0.012, 0.011, 0.01) * (1.0 - smoothstep(16.0 - fw, 16.0 + fw, tr));
      col += vec3(0.55, 0.58, 0.68) * 0.4 * aline(abs(tr - 7.0), 0.5) * (1.0 - 0.5 * far);
      col += vec3(0.035) * (1.0 - smoothstep(11.0 - fw, 11.0 + fw, tr)) * mix(aline(mod(vLp.z, 4.0) - 2.0, 0.6), 0.3, far);
      col += vec3(1.0) * 0.5 * aline(aax - vSize.x * 0.5 + 12.0, 0.8);
    } else if (vF.w < -0.5) col = vec3(0.012) + vec3(0.6, 0.8, 1.0) * 1.2 * aline(mod(vLp.z, 60.0) - 30.0, 2.0) * aline(aax - vSize.x * 0.3, 3.0);
    else col = vec3(0.022, 0.021, 0.024) + vec3(0.6, 0.85, 1.0) * 1.4 * aline(vF.y - vSize.y + 3.0, 0.8);
  } else if (style > 11.5) {
    // A gantry over the road: dark steel, a row of white lights along its underside, an edge line of colour.
    col = vec3(0.02, 0.02, 0.024);
    if (vF.w < -0.5) col += vec3(1.0, 0.95, 0.9) * 3.0 * aline(mod(vLp.x, 24.0) - 12.0, 1.2) * aline(vLp.z, 1.0);
    else if (abs(vF.w) < 0.5) col += neonOf(h11(seed * 9.0)) * 1.6 * (aline(vF.y - 1.0, 0.5) + aline(vF.y - vSize.y + 1.0, 0.5));
  } else if (style > 10.5) {
    // The expressway's lamp heads: sodium, bright underneath.
    col = vec3(1.0, 0.5, 0.13) * (vF.w < -0.5 ? 5.0 : 1.2);
  } else if (style > 9.5) {
    // Posts and pillars: dark concrete, the street's light on their feet.
    col = vec3(0.02, 0.019, 0.022) + STREET * exp(-WY / 200.0) * 0.05;
  } else if (style > 8.5) {
    // A tiled roof: dark tiles in rows down the slope, the eaves' lanterns lighting its edge.
    col = vec3(0.012, 0.012, 0.016) * (0.7 + 0.3 * aline(fract(vLp.y / 3.0) - 0.5, 0.2));
    col += vec3(1.0, 0.35, 0.1) * 0.3 * exp(-max(vLp.y, 0.0) / 6.0);
  } else if (style > 7.5) {
    // The expressway's barriers: concrete, a strip of orange light along the face to the road.
    col = vec3(0.03, 0.028, 0.032) + vec3(1.0, 0.45, 0.12) * 2.4 * aline(vF.y - 4.0, 0.6);
  } else if (style > 6.5) {
    // The expressway's deck: asphalt with its lanes on top (dashes on a 400 m beat, a double line on the median, white
    // edges), its concrete side with a line of light, lit underneath.
    if (vF.w > 0.5) {
      float along = dot(vW.xz, vec2(sin(vMeta.w), cos(vMeta.w))) * ${DS}, aax = abs(vLp.x);
      col = vec3(0.018, 0.018, 0.022) * (0.8 + 0.4 * mix(cityN(vW.xz / 3.0), 0.5, smoothstep(150.0, 700.0, length(vW - cameraPosition))));
      col += vec3(0.85) * 0.55 * aline(mod(vLp.x + 30.0, 60.0) - 30.0, 0.6) * step(fract(along / 400.0), 0.6) * step(40.0, aax) * step(aax, vSize.x * 0.5 - 30.0);
      col += vec3(0.85) * 0.5 * aline(aax, 0.6) * step(fract(along / 400.0 + 0.5), 0.6);
      col += vec3(1.0) * 0.7 * aline(aax - vSize.x * 0.5 + 15.0, 0.8);
      // (The edge lamps' light, pooled on the lanes under their arms.)
      col += vec3(1.0, 0.5, 0.15) * 0.05 * exp(-(vSize.x * 0.5 - aax) / 50.0);
    } else if (vF.w < -0.5) col = vec3(0.012) + vec3(1.0, 0.6, 0.25) * 1.5 * aline(mod(vLp.z, 50.0) - 25.0, 2.0) * aline(abs(vLp.x) - vSize.x * 0.3, 3.0);
    else col = vec3(0.022, 0.022, 0.026) + vec3(1.0, 0.95, 0.85) * 1.6 * aline(vF.y - vSize.y + 4.0, 1.0);
  } else if (style > 5.5) {
    // The bay's slabs: dark glass, a grid of LED dots lit in runs, a line of light at some floors.
    if (abs(vF.w) > 0.5) col = vec3(0.006, 0.008, 0.014);
    else {
      vec2 uv = vec2(vF.x + 0.5 * vF.z, vF.y) / 14.0;
      vec2 id = floor(uv), f = fract(uv) - 0.5, fw = fwidth(uv);
      float dt = 1.0 - smoothstep(0.17 - fw.x, 0.17 + fw.x, length(f));
      float lit = step(h21(id + seed * 31.0), 0.25 + 0.5 * step(0.72, h21(vec2(id.y, seed * 7.0))));
      float lod = smoothstep(0.3, 0.9, max(fw.x, fw.y));
      col = vec3(0.006, 0.009, 0.018) + mix(winOf(h21(vec2(id.y, seed))) * dt * lit * 1.3, winAvg() * 0.05, lod);
      if (h11(seed * 29.0) < 0.6) col += neonOf(h11(seed * 53.0)) * aline(vF.y - vSize.y * (0.2 + 0.6 * h11(seed * 41.0)), 1.6);
      if (h11(seed * 17.0) < 0.6) col += neonOf(h11(seed * 19.0)) * aline(edgeD - 2.0, 1.1) * 1.3;
    }
  } else if (style > 4.5) {
    col = abs(vF.w) > 0.5 ? vec3(0.03, 0.006, 0.004) : woodFront(seed, true, false);
    // A shrine's hall (flag): vermilion posts in a row, between them screens lit softly from within, a dark sill.
    if (scr > 0.5 && abs(vF.w) < 0.5) {
      float x = vF.x + 0.5 * vF.z, post = aline(mod(x, 24.0) - 12.0, 2.2);
      vec3 verm = vec3(0.8, 0.07, 0.015) * (0.08 + 0.55 * exp(-vF.y / 50.0));
      vec3 screen = vec3(1.0, 0.68, 0.38) * (0.18 + 0.1 * h21(vec2(floor(x / 24.0), seed))) * (1.0 - 0.6 * aline(mod(vF.y, 9.0) - 4.5, 0.35)) * step(12.0, vF.y) * step(vF.y, vSize.y - 10.0);
      col = mix(screen + vec3(0.01, 0.005, 0.004), verm, max(post, step(vSize.y - 10.0, vF.y)));
      col = mix(col, vec3(0.006), step(vF.y, 12.0) * (1.0 - post));
    }
  } else if (style > 3.5) {
    col = abs(vF.w) > 0.5 ? vec3(0.01, 0.006, 0.004) : woodFront(seed, false, true);
  } else if (style > 2.5) {
    // A torii: lacquered vermilion, floodlit from below; its top beam black.
    vec3 verm = vec3(0.8, 0.07, 0.015);
    col = verm * (0.12 + 1.1 * exp(-WY / 300.0) + 0.25 * smoothstep(380.0, 520.0, WY)) * (0.75 + 0.25 * dot(N, normalize(vec3(0.3, 0.5, 0.8))));
    // The shrine hills' tunnels: lit from the path's lamps below — bright low, dark high — the pillars' feet black
    // (as Fushimi's are), each face a little its own.
    if (gD > 3.5) {
      // (The beams are parts of their own, their feet 120 m up: lit as that high.)
      col = verm * (0.05 + 0.75 * exp(-(vF.y + (vSize.y < 100.0 ? 120.0 : 0.0)) / 70.0)) * (0.7 + 0.3 * h11(seed * 13.0)) * (0.7 + 0.3 * abs(N.x + N.z));
      if (vSize.y > 100.0) col = mix(col, vec3(0.006), step(vF.y, 18.0));
    }
    if (scr > 0.5) col = vF.w > 0.5 ? vec3(0.006) : mix(vec3(0.008), verm * 0.5, step(vLp.y, vSize.y * 0.35));
  } else if (style > 1.5) {
    // A crown: bands of light.
    col = vec3(0.01) + neonOf(h11(seed * 7.0)) * (0.4 + 1.2 * aline(mod(vF.y, 12.0) - 6.0, 1.5));
  } else if (vF.w > 0.5) {
    col = vec3(0.007, 0.008, 0.012);
    float ed = min(min(vLp.x + vSize.x * 0.5, vSize.x * 0.5 - vLp.x), min(vLp.z + vSize.z * 0.5, vSize.z * 0.5 - vLp.z));
    col += neonOf(h11(seed * 9.0)) * aline(ed - 3.0, 1.2) * step(0.5, h11(seed * 31.0));
    // Aircraft lights on the tall ones.
    col += vec3(1.0, 0.05, 0.03) * 3.0 * step(0.75, fract(uT * 0.5 + seed * 5.0)) * (1.0 - smoothstep(4.0, 6.0, length(vLp.xz))) * step(600.0, WY);
  } else if (vF.w < -0.5) {
    col = vec3(0.01) + STREET * 0.1;
  } else {
    // Three facades: punched windows, ribbon windows, dark curtain glass lit a floor at a time; podiums (style 1)
    // lower and warmer, shopfronts at the foot.
    float ft = floor(h11(seed * 61.0) * 3.0);
    vec2 cellS = style > 0.5 ? vec2(14.0, 9.0) : ft > 1.5 ? vec2(6.3, 6.5) : vec2(9.0, 6.5);
    vec2 uv = vec2(vF.x + 0.5 * vF.z, vF.y) / cellS;
    vec2 id = floor(uv), f = fract(uv), fw = fwidth(uv);
    vec2 lo = ft < 0.5 ? vec2(0.14, 0.2) : ft < 1.5 ? vec2(0.02, 0.28) : vec2(0.04, 0.06);
    vec2 m = smoothstep(lo - fw, lo + fw, f) * (1.0 - smoothstep(vec2(1.0) - lo - fw, vec2(1.0) - lo + fw, f));
    float win = m.x * m.y;
    float band = floor(id.y / (3.0 + floor(h11(seed * 5.0) * 7.0)));
    float pb = h21(vec2(band, seed * 13.1 + N.x * 3.0 + N.z * 7.0));
    // (Darker than they were — the signs carry the light, as in the reference; lit floors in clusters, most dark.)
    float pLit = 0.2 * (pb < 0.35 ? 0.08 : pb > 0.85 ? 2.4 : 1.0);
    vec2 lid = ft < 0.5 ? id : ft < 1.5 ? vec2(floor(id.x / 4.0), id.y) : vec2(floor(id.x / 12.0), id.y);
    // Floors lit or dark as wholes (an office's lights are on or off), a few windows the other way: calm bands, not
    // a speckle of random windows (the user: "less noisy").
    float floorLit = step(h21(vec2(id.y, seed * 71.3 + N.x * 5.0 + N.z * 9.0)), ft > 1.5 ? pLit * 0.7 : pLit * 1.2);
    float lit = step(h21(lid + seed * 71.3), mix(0.05, 0.88, floorLit));
    float ci = h21(vec2(band, seed * 3.7 + id.x * 0.05));
    vec3 wc = winOf(ci);
    wc *= 0.3 + 0.2 * h21(id * 1.7 + seed);
    float lod = smoothstep(0.3, 0.9, max(fw.x, fw.y));
    // (Far, the floor bands' contrast halved: they read as grey stripes on every tower at the vanishing point.)
    vec3 avg = winAvg() * mix(min(pLit, 1.0), 0.2, 0.5) * 0.12;
    vec3 fac = ft > 1.5 ? vec3(0.008, 0.012, 0.022) : vec3(0.006, 0.007, 0.012);
    col = fac + mix(wc * lit * win, avg * (ft > 1.5 ? 0.6 : 1.0), lod);
    col += STREET * exp(-WY / 260.0) * 0.07;
    // (LOW: no panel seams, neon bands or screens — the near facades fill most of its frame.)
    #ifndef CITY_LOW
    col += vec3(0.01, 0.012, 0.02) * aline(mod(vF.x + 0.5 * vF.z, 36.0) - 18.0, 1.0);
    #endif
    if (h11(seed * 17.0) < 0.2) col += neonOf(h11(seed * 19.0)) * aline(edgeD - 2.0, 1.1) * 1.3;
    #ifndef CITY_LOW
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      if (h11(seed * 29.0 + fi * 3.1) < 0.45) {
        float y = vSize.y * (0.06 + 0.86 * h11(seed * 41.0 + fi * 7.0));
        col += neonOf(h11(seed * 53.0 + fi)) * aline(vF.y - y, 1.6) * 1.1;
      }
    }
    #endif
    // Shopfronts: the foot of every building lit, warm or in its district's neon.
    // (Each a shop, not a block of flat colour: a pilaster each side, a glass front 2.5–14 m up with mullions ~5 m apart and
    //  brighter low down where the light is, its lit fascia over it — 30 × 22 m of one colour on every building read as 'a
    //  strip of magenta, cyan and orange squares, like debug colour swatches', round 15's art critic. The mullions fade
    //  where they would alias.)
    if (vF.y < 22.0) {
      float sx = vF.x + 0.5 * vF.z, fx = fract(sx / 30.0) * 30.0;
      float sh = h21(vec2(floor(sx / 30.0), seed));
      vec3 lit = (sh < 0.55 ? winOf(0.3) * 0.45 : neonOf(sh * 3.7) * 0.32) * step(0.3, sh);
      float pil = step(1.8, fx) * step(fx, 28.2);
      float glass = step(2.5, vF.y) * step(vF.y, 14.0), fascia = step(14.8, vF.y) * step(vF.y, 19.6);
      float mq = fx / 5.2, mull = mix(1.0, 1.0 - 0.85 * smoothstep(0.44, 0.47, abs(fract(mq) - 0.5)), 1.0 - smoothstep(0.25, 0.7, fwidth(mq)));
      // Inside: each pane its own brightness (one in eight dark), shelves every 3 m — the glass one flat colour read as
      // 'nothing inside the shop', the blind critic.
      float pv = h21(vec2(floor(sx / 5.2), seed + 7.0)), pane = pv < 0.12 ? 0.18 : mix(0.6, 1.25, pv);
      float shq = (vF.y - 2.5) / 3.0, shelf = 1.0 - 0.35 * step(fract(shq), 0.09) * (1.0 - smoothstep(0.2, 0.6, fwidth(shq)));
      vec3 shop = lit * glass * mull * pane * shelf * mix(1.15, 0.7, clamp((vF.y - 2.5) / 11.5, 0.0, 1.0)) + lit * 1.35 * fascia;
      col = mix(col, shop, 0.6 * pil * max(glass, fascia));
    }
    // A giant screen on one face of a tower.
    #ifndef CITY_LOW
    if (scr > 0.5 && style < 0.5) {
      float h0 = min(120.0 + vSize.y * 0.08, 400.0), h1 = h0 + min(vSize.y * 0.35, 760.0), hw = vF.z * 0.38;
      float fs = h11(seed * 3.3);
      bool face = fs < 0.25 ? vLn.x > 0.5 : fs < 0.5 ? vLn.x < -0.5 : fs < 0.75 ? vLn.z > 0.5 : vLn.z < -0.5;
      if (face && vF.y > h0 && vF.y < h1 && abs(vF.x) < hw) {
        vec2 s = vec2((vF.x + hw) / (2.0 * hw), (vF.y - h0) / (h1 - h0));
        float t = uT * 0.35 + seed * 10.0;
        vec3 a = neonOf(fract(seed * 3.0)), b = neonOf(fract(seed * 3.0 + 0.5));
        float wave = 0.5 + 0.5 * sin(s.y * 6.0 + t * 3.0 + sin(s.x * 4.0 + t) * 2.0);
        vec3 sc = mix(a, b, wave) * 0.34 * (0.75 + 0.25 * sin(vF.y * 3.0) * (1.0 - smoothstep(0.4, 1.5, fwidth(vF.y * 3.0))));
        // An advert, not noise: a bright logo round the upper middle and two rows of blocky 'text' low down, the ad changing
        // every ~7 s. (Random scrolling blocks read as 'pastel squares of pixel noise, missing textures' — round 11's and round
        // 13's art critics.)
        float ad = floor(uT / 7.0 + seed * 5.0), ah = h21(vec2(ad, seed));
        vec2 lc = vec2(0.5 + (ah - 0.5) * 0.3, 0.62), ld = (s - lc) * vec2(2.0 * hw / (h1 - h0), 1.0);
        float logo = 1.0 - smoothstep(0.17, 0.19, length(ld));
        logo *= ah < 0.5 ? 1.0 : step(0.06, abs(ld.x + ld.y * 0.6)) ; // (half the ads a split mark)
        sc = mix(sc, neonOf(fract(ah * 7.0)) * 0.7 + 0.12, logo);
        for (int r = 0; r < 2; r++) {
          float y0 = 0.14 + float(r) * 0.11, gx = s.x * 13.0 + float(r) * 3.7;
          float row = step(y0, s.y) * step(s.y, y0 + 0.06) * step(0.12, s.x) * step(s.x, 0.88 - float(r) * 0.2);
          float gl = step(0.3, h21(vec2(floor(gx), ad * 3.1 + float(r)))) * step(fract(gx), 0.78);
          sc = mix(sc, vec3(0.95, 0.96, 1.0) * 0.6, row * gl);
        }
        col = sc + vec3(1.0) * aline(min(min(s.x, 1.0 - s.x) * 2.0 * hw, min(s.y, 1.0 - s.y) * (h1 - h0)), 2.0) * 0.6;
      }
    }
    #endif
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`

/** Far: the facade's average — its glow, an edge light, the crowns — and nothing per window. */
const FS_FAR = /* glsl */ `
${FS_HEAD}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  float seed = vMeta.x, style = vMeta.y;
  gD = floor(vMeta.z / 2.0);
  vec3 col;
  if (style > 13.5) col = vec3(0.022);
  else if (style > 12.5) col = vec3(0.02);
  else if (style > 11.5) col = vec3(0.02) + neonOf(h11(seed * 9.0)) * 0.5;
  else if (style > 10.5) col = vec3(1.0, 0.5, 0.13) * 4.0;
  else if (style > 9.5) col = vec3(0.02);
  else if (style > 8.5) col = vec3(0.012, 0.011, 0.014);
  else if (style > 7.5) col = vec3(1.0, 0.45, 0.12) * 0.8;
  else if (style > 6.5) col = vF.w > 0.5 ? vec3(0.02) : vec3(0.022) + vec3(1.0, 0.95, 0.85) * 1.6 * aline(vF.y - vSize.y + 4.0, 1.0);
  else if (style > 3.5 && style < 5.5) col = abs(vF.w) > 0.5 ? vec3(0.01) : vec3(0.02, 0.01, 0.006) + vec3(1.0, 0.55, 0.24) * 0.06;
  else if (style > 2.5 && style < 3.5) col = vec3(0.8, 0.07, 0.015) * 0.5;
  else if (style > 1.5 && style < 2.5) col = neonOf(h11(seed * 7.0)) * 0.9;
  else if (abs(vF.w) > 0.5) col = vec3(0.008);
  else {
    // (The near facade's floor bands, hashed the same way — the swap at the near set's edge kept changing the pattern.)
    vec3 Nf = normalize(vN);
    float ft = floor(h11(seed * 61.0) * 3.0);
    float band = floor(floor(vF.y / (style > 0.5 ? 9.0 : 6.5)) / (3.0 + floor(h11(seed * 5.0) * 7.0)));
    float pb = h21(vec2(band, seed * 13.1 + Nf.x * 3.0 + Nf.z * 7.0));
    float pLit = 0.2 * (pb < 0.35 ? 0.08 : pb > 0.85 ? 2.4 : 1.0);
    col = vec3(0.006, 0.007, 0.012) + winAvg() * mix(min(pLit, 1.0), 0.2, 0.5) * 0.12 * (ft > 1.5 ? 0.6 : 1.0);
    float edgeD = min(vF.x + 0.5 * vF.z, 0.5 * vF.z - vF.x);
    if (h11(seed * 17.0) < 0.2) col += neonOf(h11(seed * 19.0)) * aline(edgeD - 2.0, 1.1) * 1.3;
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`

const SIGN_VS = /* glsl */ `
${WORLD_GLSL}
uniform float uSignCull;
attribute vec3 iPos; attribute vec2 iSize; attribute vec2 iRight; attribute vec4 iMeta;
varying vec2 vUv; varying vec3 vW; varying vec4 vS; varying vec2 vSz; varying float vFade;
void main() {
  // (Dissolving over the last quarter of its reach — cut whole at the limit, a 500 m sign popped in and out.)
  vFade = 1.0 - smoothstep(uSignCull * 0.72, uSignCull, length(iPos - cameraPosition));
  // (Signs past 8 km: a few pixels each in the haze — gone.)
  if (length(iPos - cameraPosition) > uSignCull) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vW = vec3(0.0); vS = vec4(0.0); vSz = vec2(0.0); vFade = 0.0; return; }
  vec3 w = iPos + vec3(iRight.x, 0.0, iRight.y) * position.x * iSize.x + vec3(0.0, position.y * iSize.y, 0.0);
  vUv = uv; vW = w; vS = iMeta; vSz = iSize * ${DS};
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`

/** A sign: its word from signs.png (tools/bake-signs.mjs), lit three ways — neon letters on a dark panel with a tube
 *  round its edge, a lightbox (dark letters on a glowing panel), or a screen (scrolling colour, white letters). */
const SIGN_FS = /* glsl */ `
${FS_HEAD}
uniform sampler2D tSigns;
varying vec2 vUv; varying vec4 vS; varying vec2 vSz; varying float vFade;
vec3 signCol(float i) {
  return i < 0.5 ? vec3(1.0, 0.15, 0.75) : i < 1.5 ? vec3(0.15, 0.85, 1.0) : i < 2.5 ? vec3(0.2, 0.32, 1.0) : i < 3.5 ? vec3(1.0, 0.42, 0.08) : i < 4.5 ? vec3(1.0, 0.3, 0.55) : i < 5.5 ? vec3(1.0, 0.85, 0.25) : i < 6.5 ? vec3(0.3, 1.0, 0.45) : i < 7.5 ? vec3(1.0) : vec3(1.0, 0.12, 0.08);
}
float glyph(vec2 uv) {
  float cell = vS.x; vec2 a;
  if (cell < 15.5) a = vec2((cell + uv.x) / 16.0, 0.5 + uv.y * 0.5);
  else { float j = cell - 16.0, cx = mod(j, 2.0), row = floor(j / 2.0); a = vec2((cx + uv.x) * 0.5, 0.5 - (row + 1.0) * 0.125 + uv.y * 0.125); }
  return texture2D(tSigns, a).r;
}
void main() {
  if (worldCut(vW, gl_FragCoord.xy) || ign(gl_FragCoord.xy) > vFade) discard;
  float style = vS.y, seed = vS.z;
  vec3 col = signCol(vS.w);
  vec2 uv = vUv;
  // (Both faces read the right way round.)
  if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
  vec2 guv = (uv - 0.5) * 1.12 + 0.5;
  float a = (guv.x > 0.0 && guv.x < 1.0 && guv.y > 0.0 && guv.y < 1.0) ? glyph(guv) : 0.0;
  float ed = min(min(uv.x, 1.0 - uv.x) * vSz.x, min(uv.y, 1.0 - uv.y) * vSz.y);
  float tube = aline(ed - 3.0, 1.2);
  vec3 c;
  if (style < 0.5) c = col * 0.025 + col * a * 3.4 + col * tube * 2.2;
  else if (style < 1.5) {
    c = mix(vec3(1.0), col, 0.55) * 1.5 * (1.0 - a * 0.93) + vec3(0.8) * tube * 0.5;
    c *= 0.85 + 0.15 * smoothstep(0.0, 0.5, min(uv.y, 1.0 - uv.y));
  } else {
    float t = uT * 1.6 + seed * 20.0;
    vec3 bg = col * (0.35 + 0.35 * sin(uv.y * 18.0 - t * 2.0) + 0.3 * step(0.7, fract(uv.x * 3.0 + t * 0.2)));
    vec2 g2 = vec2(guv.x, fract(guv.y + floor(t * 0.5) * 0.25));
    c = bg * (0.82 + 0.18 * sin(WY * 2.2) * (1.0 - smoothstep(0.4, 1.5, fwidth(WY * 2.2)))) + vec3(1.0) * glyph(g2) * 2.0 + col * tube * 1.5;
  }
  // A few flicker, as old tubes do.
  if (h11(seed * 77.0) < 0.06) c *= step(0.25, h11(floor(uT * 14.0) + seed * 100.0));
  gl_FragColor = vec4(applyFog(c, vW), 1.0);
}`

/** A paper lantern (the old town's): a quad turned to the camera, the lantern drawn in it — a ribbed glowing body,
 *  black caps; its glow is the bloom's. Cheap: ~10,000 of them cost what a few hundred meshes would. */
const LAMP_VS = /* glsl */ `
${WORLD_GLSL}
uniform float uLampCull;
attribute vec4 iLamp; attribute vec2 iLamp2;
varying vec2 vUv; varying float vCol; varying vec3 vW;
void main() {
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  float s = iLamp.w;
  // (Past 5 km a lantern is under a pixel: gone, not drawn as a speck — 10,000 of them were a third of LOW's frame.)
  // (LOW: every other one too.)
  if (length(iLamp.xyz - cameraPosition) > uLampCull || (uLampCull < 2000.0 && gl_InstanceID % 2 == 1)) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = vec2(0.0); vCol = 0.0; vW = vec3(0.0); return; }
  vec3 w = iLamp.xyz + right * position.x * s * 1.2 + up * position.y * s * 1.6;
  vUv = position.xy * vec2(1.2, 1.6); vCol = iLamp2.x; vW = w;
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const LAMP_FS = /* glsl */ `
${WORLD_GLSL}
varying vec2 vUv; varying float vCol; varying vec3 vW;
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  float e = length(vUv / vec2(0.5, 0.7));
  if (e > 1.0) discard;
  vec3 lc = vCol < 0.5 ? vec3(1.0, 0.1, 0.04) : vCol < 1.5 ? vec3(1.0, 0.5, 0.14) : vec3(1.0, 0.88, 0.72);
  vec3 c = lc * 3.0 * (0.8 + 0.2 * cos(vUv.y * 40.0)) * (1.0 - 0.45 * e);
  c = mix(c, vec3(0.01), step(0.58, abs(vUv.y)));
  gl_FragColor = vec4(applyFog(c, vW), 1.0);
}`

/** The rain quarter's holograms: words hung in the air over the avenues, see-through and scanlined, glitching now
 *  and then (additive: they light what is behind them). */
const HOLO_FS = /* glsl */ `
${FS_HEAD}
uniform sampler2D tSigns;
varying vec2 vUv; varying vec4 vS; varying vec2 vSz; varying float vFade;
float glyphH(vec2 uv) {
  float cell = vS.x; vec2 a;
  if (cell < 15.5) a = vec2((cell + uv.x) / 16.0, 0.5 + uv.y * 0.5);
  else { float j = cell - 16.0, cx = mod(j, 2.0), row = floor(j / 2.0); a = vec2((cx + uv.x) * 0.5, 0.5 - (row + 1.0) * 0.125 + uv.y * 0.125); }
  return texture2D(tSigns, a).r;
}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  vec2 uv = vUv;
  if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
  float seed = vS.z;
  float gl = step(0.92, h11(floor(uT * 9.0) + seed * 50.0));
  float a = max(glyphH(uv), glyphH(uv + vec2(gl * 0.03 * sin(WY * 0.2), 0.0)) * gl);
  float ed = min(min(uv.x, 1.0 - uv.x) * vSz.x, min(uv.y, 1.0 - uv.y) * vSz.y);
  vec3 col = vS.w < 0.5 ? vec3(0.2, 0.95, 1.0) : vS.w < 1.5 ? vec3(1.0, 0.45, 0.1) : vec3(1.0, 0.3, 0.6);
  vec3 c = col * (a * 2.4 * (0.6 + 0.4 * sin(WY * 0.9 - uT * 30.0) * (1.0 - smoothstep(0.4, 1.5, fwidth(WY * 0.9)))) + aline(ed - 4.0, 1.0) * 0.6 + 0.04);
  c *= 0.85 + 0.15 * sin(uT * 7.0 + seed * 30.0);
  // (Additive: fade with the haze, don't tint toward it.)
  float k = length(vW - cameraPosition) * 0.00007;
  gl_FragColor = vec4(c * exp(-k * k), 1.0);
}`

/** Upload only the instances in use (the arrays are sized for the most there can be: whole, they were ~1.6 MB a block
 *  crossing — about once a second at Mach 8 — and Firefox stuttered on it). */
function upload(a: THREE.InstancedBufferAttribute, n: number): void {
  uploadFirst(a, Math.max(1, n) * a.itemSize)
}

// ---------- torii gates and stone lanterns, drawn whole (citylayout's gate / toro: stride GS) ----------

/** Pieces merged into one geometry (non-indexed), each vertex tagged with its piece's part (aPart). */
function mergeParts(parts: [THREE.BufferGeometry, number][]): THREE.BufferGeometry {
  const pos: number[] = [], nrm: number[] = [], part: number[] = []
  for (const [g0, k] of parts) {
    // (Each piece's own smooth normals, taken before it is unwelded: computed after, the pillars came out faceted.)
    g0.computeVertexNormals()
    const g = g0.index ? g0.toNonIndexed() : g0
    const p = g.attributes.position.array as Float32Array, n = g.attributes.normal.array as Float32Array
    for (let i = 0; i < p.length; i++) { pos.push(p[i]); nrm.push(n[i]) }
    for (let i = 0; i < p.length / 3; i++) part.push(k)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1))
  return g
}
/** A torii in design metres (a tunnel's gate; the old town's great ones scaled up): two round pillars a little
 *  tapered (part 0), the nuki tie beam and the gakuzuka strut (1), the shimaki (2), the kasagi on top, its ends swept
 *  up (3). Beams along x. */
function toriiGeometry(): THREE.BufferGeometry {
  const parts: [THREE.BufferGeometry, number][] = []
  // (Leaning in a little, as torii pillars do.)
  for (const sd of [-1, 1]) parts.push([new THREE.CylinderGeometry(7, 8.5, 150, 28, 1, false).translate(0, 75, 0).rotateZ(sd * 0.022).translate(sd * 160, 0, 0), 0])
  parts.push([new THREE.BoxGeometry(368, 9, 10).translate(0, 122.5, 0), 1])
  parts.push([new THREE.BoxGeometry(10, 14, 8).translate(0, 134, 0), 1])
  parts.push([new THREE.BoxGeometry(384, 6, 14).translate(0, 143, 0), 2])
  const kasagi = new THREE.BoxGeometry(412, 12, 20, 32, 1, 1).translate(0, 152, 0)
  const a = kasagi.attributes.position as THREE.BufferAttribute
  for (let i = 0; i < a.count; i++) {
    const x = a.getX(i), t = Math.abs(x) / 206
    a.setY(i, a.getY(i) + 20 * t * t * t + (a.getY(i) > 152 ? 4 * t * t : 0))
  }
  parts.push([kasagi, 3])
  return mergeParts(parts)
}
/** A stone lantern (tōrō) in design metres, 33 tall: a base, a post, a platform, the firebox (part 1), a four-sided
 *  roof and its finial. */
function toroGeometry(): THREE.BufferGeometry {
  return mergeParts([
    [new THREE.BoxGeometry(13, 4, 13).translate(0, 2, 0), 0],
    [new THREE.CylinderGeometry(3.2, 3.8, 10, 10).translate(0, 9, 0), 0],
    [new THREE.BoxGeometry(14, 3, 14).translate(0, 15.5, 0), 0],
    [new THREE.BoxGeometry(10, 8, 10).translate(0, 21, 0), 1],
    [new THREE.ConeGeometry(11, 6, 4).rotateY(Math.PI / 4).translate(0, 28, 0), 0],
    [new THREE.SphereGeometry(1.8, 8, 6).translate(0, 32, 0), 0],
  ])
}
const MODEL_VS = /* glsl */ `
${WORLD_GLSL}
attribute vec4 iA; attribute vec3 iB; attribute float aPart;
varying vec3 vW; varying vec3 vN; varying vec3 vLp; varying vec3 vLn; varying float vPart; varying float vSeed;
void main() {
  float c = cos(iA.w), s = sin(iA.w);
  vec3 lp = position * vec3(iB.x, iB.x * iB.z, iB.x);
  vec3 w = iA.xyz + vec3(c * lp.x + s * lp.z, lp.y, -s * lp.x + c * lp.z);
  vN = vec3(c * normal.x + s * normal.z, normal.y, -s * normal.x + c * normal.z);
  vLp = position; vLn = normal; vW = w; vPart = aPart; vSeed = iB.y;
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const MODEL_HEAD = /* glsl */ `
${WORLD_GLSL}
varying vec3 vW; varying vec3 vN; varying vec3 vLp; varying vec3 vLn; varying float vPart; varying float vSeed;
float mh(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`
/** A torii: lacquered vermilion lit from the path below (bright low, dark high; the faces into the tunnel brighter), the
 *  pillars' feet black, the kasagi black on top (as Fushimi's are). */
const TORII_FS = /* glsl */ `
${MODEL_HEAD}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  vec3 verm = vec3(0.8, 0.07, 0.015);
  float inward = vPart < 0.5 ? -sign(vLp.x) * vLn.x : 0.0;
  // Lit from below (the path's lanterns): warm amber-red at the foot, crimson, near-black under the beams; some bays
  // lit brighter than the next (a lantern under them), the faces into the tunnel brightest.
  float lit = 0.7 + 0.5 * step(0.65, mh(vec2(vSeed * 37.0, 1.0)));
  float hk = exp(-vLp.y / 55.0);
  vec3 col = mix(verm * vec3(0.35, 0.2, 0.3), verm * vec3(1.15, 1.6, 1.0), hk) * (0.03 + 0.75 * hk * lit) * (0.5 + 0.4 * inward + 0.25 * max(-vLn.y, 0.0)) * (0.85 + 0.15 * mh(vec2(vSeed * 91.0, vPart)));
  // (Up close, the pillars' inscriptions: a column of black characters down the face into the path.)
  if (vPart < 0.5 && inward > 0.6 && vLp.y > 28.0 && vLp.y < 120.0) {
    float row = floor(vLp.y / 5.5), fy = fract(vLp.y / 5.5);
    col = mix(col, vec3(0.004), step(0.35, mh(vec2(row, vSeed * 13.0))) * step(abs(vLp.z), 2.4) * step(0.15, fy) * step(fy, 0.85));
  }
  // (A glint of the lacquer: the sky's glow off the faces turned to it.)
  vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
  // (A round post: the lacquer darker as its curve turns away, toward the silhouette — lit the same all across, the
  //  pillars read as 'flat red and black', round 16's critic.)
  // (Centred on the old brightness, not just darker — the far gates lost as 'less bright, less crisp'; and the lacquer's own
  //  glint, a narrow warm streak down each post where it faces you — 'no highlight streak, plastic', the critic after.)
  float nv = max(dot(N, V), 0.0);
  // (The glint broad and soft: at pow 22 it was 'a narrow neon tube, a comb of stripes down the tunnel'.)
  if (vPart < 0.5) col = col * mix(0.62, 1.18, pow(nv, 0.6)) + vec3(1.0, 0.62, 0.4) * 0.09 * pow(nv, 6.0) * (0.35 + hk);
  col += vec3(0.5, 0.2, 0.3) * 0.04 * pow(1.0 - max(dot(N, V), 0.0), 3.0);
  // The pillars' black feet: lacquered, the lanterns' light catching their curve (not a hole).
  // (Round too, and the lanterns' glint down them: an even black, they were 'black cardboard tubes'.)
  // (Black lacquer, not a hole: a little of the path's warm light on it — 'feet still near black', the critic.)
  if (vPart < 0.5 && vLp.y < 17.0) col = vec3(0.016, 0.012, 0.011) * (0.6 + 0.6 * max(inward, 0.0)) * mix(0.6, 1.25, pow(nv, 0.6)) + vec3(0.6, 0.25, 0.1) * 0.05 * pow(1.0 - nv, 2.0) + vec3(1.0, 0.7, 0.45) * 0.04 * pow(nv, 6.0);
  if (vPart > 2.5) col = vLn.y > 0.5 ? vec3(0.012, 0.011, 0.013) : mix(col * 0.6, vec3(0.008), step(150.0, vLp.y + 3.0 * step(0.5, -vLn.y)));
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`
/** A stone lantern: weathered granite (lichen in the joints), its firebox's windows lit. */
const TORO_FS = /* glsl */ `
${MODEL_HEAD}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  vec3 col = vec3(0.05, 0.048, 0.044) * (0.7 + 0.3 * mh(floor(vLp.xy * 1.5) + vSeed * 7.0)) * (0.6 + 0.4 * max(vLn.y, 0.0) + 0.2 * abs(vLn.x));
  col = mix(col, vec3(0.012, 0.02, 0.01), 0.35 * mh(floor(vLp.xz * 0.7) + vSeed));
  if (vPart > 0.5) {
    vec2 f = abs(vLn.x) > 0.5 ? vec2(vLp.z, vLp.y - 21.0) : vec2(vLp.x, vLp.y - 21.0);
    float win = step(abs(f.x), 3.2) * step(abs(f.y), 2.6) * step(abs(vLn.y), 0.5);
    col = mix(col, vec3(1.0, 0.55, 0.2) * 2.6, win);
  }
  col += vec3(1.0, 0.5, 0.18) * 0.05 * exp(-abs(vLp.y - 21.0) / 4.0);
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`
class ModelSet {
  readonly mesh: THREE.Mesh
  private readonly g = new THREE.InstancedBufferGeometry()
  private readonly a: Float32Array
  private readonly b: Float32Array
  n = 0
  constructor(readonly max: number, geo: THREE.BufferGeometry, fs: string) {
    const g = this.g
    for (const k of ['position', 'normal', 'aPart']) g.setAttribute(k, geo.attributes[k])
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 3)
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(this.b, 3).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: MODEL_VS, fragmentShader: fs, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U } }))
    this.mesh.frustumCulled = false
  }
  push(m: Float32Array, o: number): void {
    if (this.n >= this.max) return
    const k = this.n++
    this.a[k * 4] = m[o]; this.a[k * 4 + 1] = m[o + 1]; this.a[k * 4 + 2] = m[o + 2]; this.a[k * 4 + 3] = m[o + 3]
    this.b[k * 3] = m[o + 4]; this.b[k * 3 + 1] = m[o + 5]; this.b[k * 3 + 2] = m[o + 6]
  }
  commit(): void {
    for (const n of ['iA', 'iB']) upload(this.g.getAttribute(n) as THREE.InstancedBufferAttribute, this.n)
    this.g.instanceCount = this.n
  }
}

/** The lantern strings' wires: dark ribbons turned to the camera, never thinner than about a pixel (as GL lines, one
 *  pixel wide at any distance, they all but vanished). */
class WireSet {
  readonly mesh: THREE.Mesh
  private readonly pos: Float32Array
  private readonly ib: THREE.InstancedInterleavedBuffer
  private readonly g = new THREE.InstancedBufferGeometry()
  n = 0
  constructor(readonly max: number) {
    this.pos = new Float32Array(max * 6)
    const g = this.g
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 0, 1, 0, 1, 1, 0], 3))
    g.setIndex([0, 1, 2, 2, 1, 3])
    this.ib = new THREE.InstancedInterleavedBuffer(this.pos, 6).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.ib, 3, 0))
    g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.ib, 3, 3))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U },
      vertexShader: `${WORLD_GLSL}
attribute vec3 iA; attribute vec3 iB;
varying vec3 vW;
void main() {
  vec3 p = mix(iA, iB, position.x);
  vec3 side = normalize(cross(normalize(iB - iA), normalize(cameraPosition - p)));
  p += side * position.y * max(0.3, length(cameraPosition - p) * 0.0011);
  vW = p;
  float d = length(p.xz - cameraPosition.xz);
  p.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`,
      fragmentShader: `${WORLD_GLSL}\nvarying vec3 vW;\nvoid main() { if (worldCut(vW, gl_FragCoord.xy)) discard; gl_FragColor = vec4(applyFog(vec3(0.05, 0.03, 0.025), vW), 1.0); }`,
      side: THREE.DoubleSide,
    }))
    this.mesh.frustumCulled = false
  }
  push(w: Float32Array): void {
    const k = Math.min(w.length / 6, this.max - this.n)
    if (k <= 0) return
    this.pos.set(w.subarray(0, k * 6), this.n * 6)
    this.n += k
  }
  commit(): void {
    uploadFirst(this.ib, Math.max(1, this.n) * 6)
    this.g.instanceCount = this.n
  }
}

class LampSet {
  readonly mesh: THREE.Mesh
  private readonly g = new THREE.InstancedBufferGeometry()
  private readonly a: Float32Array
  private readonly b: Float32Array
  n = 0
  constructor(readonly max: number, mat: THREE.ShaderMaterial) {
    const pl = new THREE.PlaneGeometry(1, 1), g = this.g
    g.index = pl.index; g.setAttribute('position', pl.attributes.position)
    this.a = new Float32Array(max * 4); this.b = new Float32Array(max * 2)
    g.setAttribute('iLamp', new THREE.InstancedBufferAttribute(this.a, 4).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iLamp2', new THREE.InstancedBufferAttribute(this.b, 2).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
  }
  push(l: Float32Array, o: number): void {
    if (this.n >= this.max) return
    const k = this.n++
    this.a[k * 4] = l[o]; this.a[k * 4 + 1] = l[o + 1]; this.a[k * 4 + 2] = l[o + 2]; this.a[k * 4 + 3] = l[o + 3]
    this.b[k * 2] = l[o + 4]; this.b[k * 2 + 1] = l[o + 5]
  }
  commit(): void {
    for (const n of ['iLamp', 'iLamp2']) upload(this.g.getAttribute(n) as THREE.InstancedBufferAttribute, this.n)
    this.g.instanceCount = this.n
  }
}

class SignSet {
  readonly mesh: THREE.Mesh
  private readonly g = new THREE.InstancedBufferGeometry()
  private readonly a: { pos: Float32Array; size: Float32Array; right: Float32Array; meta: Float32Array }
  n = 0
  constructor(readonly max: number, mat: THREE.ShaderMaterial) {
    const pl = new THREE.PlaneGeometry(1, 1), g = this.g
    g.index = pl.index; g.setAttribute('position', pl.attributes.position); g.setAttribute('uv', pl.attributes.uv)
    this.a = { pos: new Float32Array(max * 3), size: new Float32Array(max * 2), right: new Float32Array(max * 2), meta: new Float32Array(max * 4) }
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.a.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(this.a.size, 2).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iRight', new THREE.InstancedBufferAttribute(this.a.right, 2).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iMeta', new THREE.InstancedBufferAttribute(this.a.meta, 4).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
  }
  push(s: Float32Array, o: number): void {
    if (this.n >= this.max) return
    const k = this.n++, A = this.a
    A.pos[k * 3] = s[o]; A.pos[k * 3 + 1] = s[o + 1]; A.pos[k * 3 + 2] = s[o + 2]
    A.size[k * 2] = s[o + 3]; A.size[k * 2 + 1] = s[o + 4]
    A.right[k * 2] = s[o + 5]; A.right[k * 2 + 1] = s[o + 6]
    A.meta[k * 4] = s[o + 7]; A.meta[k * 4 + 1] = s[o + 8]; A.meta[k * 4 + 2] = s[o + 9]; A.meta[k * 4 + 3] = s[o + 10]
  }
  commit(): void {
    for (const n of ['iPos', 'iSize', 'iRight', 'iMeta']) upload(this.g.getAttribute(n) as THREE.InstancedBufferAttribute, this.n)
    this.g.instanceCount = this.n
  }
}

class Set {
  readonly mesh: THREE.Mesh
  readonly pos: Float32Array; readonly size: Float32Array; readonly yaw: Float32Array; readonly meta: Float32Array
  private readonly g: THREE.InstancedBufferGeometry
  n = 0
  constructor(readonly max: number, mat: THREE.ShaderMaterial, box: THREE.BufferGeometry) {
    const g = (this.g = new THREE.InstancedBufferGeometry())
    g.index = box.index; g.setAttribute('position', box.attributes.position); g.setAttribute('normal', box.attributes.normal)
    this.pos = new Float32Array(max * 3); this.size = new Float32Array(max * 3); this.yaw = new Float32Array(max); this.meta = new Float32Array(max * 4)
    g.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iSize', new THREE.InstancedBufferAttribute(this.size, 3).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iYaw', new THREE.InstancedBufferAttribute(this.yaw, 1).setUsage(THREE.DynamicDrawUsage))
    g.setAttribute('iMeta', new THREE.InstancedBufferAttribute(this.meta, 4).setUsage(THREE.DynamicDrawUsage))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
  }
  push(b: Float32Array, o: number): void {
    if (this.n >= this.max) return
    const k = this.n++
    this.pos[k * 3] = b[o]; this.pos[k * 3 + 1] = b[o + 5]; this.pos[k * 3 + 2] = b[o + 1]
    this.size[k * 3] = 2 * b[o + 2]; this.size[k * 3 + 1] = b[o + 6] - b[o + 5]; this.size[k * 3 + 2] = 2 * b[o + 3]
    this.yaw[k] = b[o + 4]
    this.meta[k * 4] = b[o + 7]; this.meta[k * 4 + 1] = b[o + 8]; this.meta[k * 4 + 2] = b[o + 9]; this.meta[k * 4 + 3] = b[o + 4]
  }
  commit(): void {
    for (const a of ['iPos', 'iSize', 'iYaw', 'iMeta']) upload(this.g.getAttribute(a) as THREE.InstancedBufferAttribute, this.n)
    this.g.instanceCount = this.n
  }
}

export class CityView {
  readonly group = new THREE.Group()
  private readonly near: Set
  private readonly far: Set
  private readonly signs: SignSet
  private readonly roofNear: Set
  private readonly roofFar: Set
  private readonly lamps: LampSet
  private readonly holos: SignSet
  /** The shrine hills' cedars (style Cedar): a trunk and tiers of cones. */
  private readonly trees: Set
  /** Torii (the shrine hills' tunnels, the old town's great ones) and stone lanterns, drawn whole. */
  private readonly gates = new ModelSet(14000, toriiGeometry(), TORII_FS)
  /** The photo finish's camera on the line: the torii and lanterns gone — orange pillars down a long lens, the finish's
   *  hairline was lost among them (RAINLINE, BULLET: the critic). */
  bare(on: boolean): void { this.gates.mesh.visible = !on; this.toros.mesh.visible = !on }
  private readonly toros = new ModelSet(9000, toroGeometry(), TORO_FS)
  private readonly wires = new WireSet(40000)
  private readonly uT = { value: 0 }
  private readonly uLampCull = { value: 3000 }
  private readonly uSignCull = { value: 5000 }
  /** Blocks drawn in all (± cells): fewer on LOW. */
  private farR = FAR
  private low = false
  private nearMat!: THREE.ShaderMaterial
  private farDue = false
  private scan = 0
  private ci = 1e9
  private cj = 1e9
  private readonly uv = { u: 0, v: 0 }
  constructor() {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const mk = (fs: string) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U, uT: this.uT } })
    const nearMat = mk(FS_NEAR), farMat = mk(FS_FAR)
    this.nearMat = nearMat
    this.near = new Set(MAX_NEAR, nearMat, box)
    this.far = new Set(MAX_FAR, farMat, box)
    // The old town's roofs: a gabled prism, its ridge along its own z, the eaves at y 0 and the ridge at 1.
    const roof = new THREE.BufferGeometry()
    {
      const P = [[-0.5, 0, -0.5], [0.5, 0, -0.5], [0, 1, -0.5], [-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5]]
      const tri = (a: number, b: number, c: number) => [P[a], P[b], P[c]].flat()
      roof.setAttribute('position', new THREE.Float32BufferAttribute([...tri(0, 2, 1), ...tri(3, 4, 5), ...tri(0, 3, 5), ...tri(0, 5, 2), ...tri(1, 2, 5), ...tri(1, 5, 4)], 3))
      roof.computeVertexNormals()
    }
    this.roofNear = new Set(MAX_ROOF, nearMat, roof)
    {
      // (A sugi's silhouette: tall, narrow, in tiers.)
      const parts = [new THREE.CylinderGeometry(0.06, 0.09, 0.3, 6, 1, true).translate(0, 0.15, 0), new THREE.ConeGeometry(0.5, 0.38, 9, 1, true).translate(0, 0.33, 0), new THREE.ConeGeometry(0.42, 0.36, 9, 1, true).translate(0, 0.5, 0), new THREE.ConeGeometry(0.33, 0.33, 9, 1, true).translate(0, 0.67, 0), new THREE.ConeGeometry(0.22, 0.32, 8, 1, true).translate(0, 0.84, 0)].map((g) => g.toNonIndexed())
      const pos: number[] = [], nrm: number[] = []
      for (const g of parts) { pos.push(...(g.attributes.position.array as Float32Array)); nrm.push(...(g.attributes.normal.array as Float32Array)) }
      const tree = new THREE.BufferGeometry()
      tree.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tree.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
      tree.setIndex([...Array(pos.length / 3).keys()])
      this.trees = new Set(MAX_TREE, nearMat, tree)
    }
    this.roofFar = new Set(MAX_ROOF, farMat, roof)
    this.lamps = new LampSet(MAX_LAMP, new THREE.ShaderMaterial({ vertexShader: LAMP_VS, fragmentShader: LAMP_FS, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U, uLampCull: this.uLampCull } }))
    const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/signs.png`)
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8
    this.signs = new SignSet(MAX_SIGNS, new THREE.ShaderMaterial({ vertexShader: SIGN_VS, fragmentShader: SIGN_FS, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U, uT: this.uT, tSigns: { value: tex }, uSignCull: this.uSignCull }, side: THREE.DoubleSide }))
    this.holos = new SignSet(MAX_HOLO, new THREE.ShaderMaterial({ vertexShader: SIGN_VS, fragmentShader: HOLO_FS, uniforms: { ...MOUND_U, ...WORLD_FADE, ...CITY_TINT_U, uT: this.uT, tSigns: { value: tex }, uSignCull: { value: 1e7 } }, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.holos.mesh.renderOrder = 3
    this.group.add(this.gates.mesh, this.toros.mesh, this.trees.mesh, this.near.mesh, this.far.mesh, this.signs.mesh, this.roofNear.mesh, this.roofFar.mesh, this.lamps.mesh, this.holos.mesh, this.wires.mesh)
    // (Also on the mirror's layer: the wet streets reflect them — src/cityreflect.ts.)
    for (const m of [this.gates.mesh, this.toros.mesh, this.trees.mesh, this.near.mesh, this.far.mesh, this.signs.mesh, this.roofNear.mesh, this.roofFar.mesh, this.lamps.mesh, this.holos.mesh]) m.layers.enable(CITY_LAYER)
    this.group.name = 'city'
  }
  /** LOW: the city drawn to ±5 cells, not 8 (past ~18 km it is most of the way into the haze), whole blocks two round,
   *  a simpler facade near, lanterns and signs from fewer blocks. */
  setLow(low: boolean): void {
    this.farR = low ? 8 : FAR
    // (A define, not a uniform: a branch the shader still carries costs a software renderer all the same.)
    if (low !== !!this.nearMat.defines.CITY_LOW) { if (low) this.nearMat.defines.CITY_LOW = 1; else delete this.nearMat.defines.CITY_LOW; this.nearMat.needsUpdate = true }
    this.uLampCull.value = low ? 1200 : 3000
    this.low = low
    this.uSignCull.value = low ? 3000 : 5000
    this.ci = 1e9
  }
  /** The view's horizontal cone (world.ts: look direction, cos of half the FOV plus a margin; cosHalf < −1 = none): blocks
   *  two rings out and beyond are built only where they reach into it — the city drew every block all round, the ones
   *  behind you too (LOW, SwiftShader: near buildings 80 ms, skyline 36, signs 21 of a ~193 ms frame). */
  private vfx = 0; private vfz = 0; private vcos = -2; private bfx = 0; private bfz = 0
  update(cam: THREE.Vector3, time: number, fx = 0, fz = 0, cosHalf = -2): void {
    this.uT.value = time
    uvOf(cam.x, cam.z, this.uv)
    this.vfx = fx; this.vfz = fz; this.vcos = cosHalf
    const ci = Math.floor(this.uv.u / CELL), cj = Math.floor(this.uv.v / CELL)
    // (Turned 20° since the blocks were chosen: chosen again — the near ones now, the far the next frame.)
    const turned = cosHalf > -1 && fx * this.bfx + fz * this.bfz < 0.94
    if (ci !== this.ci || cj !== this.cj || turned) {
      // Into another block: the near blocks now; the far ones the next frame (a block stale at 12+ km for one frame
      // shows nothing) — a crossing's work split over two frames.
      this.ci = ci; this.cj = cj
      this.rebuildNear()
      this.farDue = true
      return
    }
    if (this.farDue) { this.farDue = false; this.rebuildFar(); return }
    // A spare frame: make a couple of the blocks just past the drawn square (where you're headed or not), so a
    // crossing finds them made.
    const R = this.farR + 1, side = 2 * R + 1
    for (let made = 0, tries = 0; made < 2 && tries < 24; tries++) {
      const q = this.scan++ % (side * side), i = ci - R + (q % side), j = cj - R + Math.floor(q / side)
      if (!hasBlock(i, j)) { blockAll(i, j); made++ }
    }
  }
  /** Block (i, j) reaches into the view cone (its own angular size counted), or is close. */
  private inView(i: number, j: number): boolean {
    if (this.vcos < -1) return true
    const du = (i + 0.5) * CELL - this.uv.u, dv = (j + 0.5) * CELL - this.uv.v, d = Math.hypot(du, dv)
    if (d < CELL * 1.6) return true
    const ang = Math.acos(Math.max(-1, Math.min(1, (du * this.vfx + dv * this.vfz) / d)))
    return ang - Math.asin(Math.min(1, (CELL * 0.75) / d)) < Math.acos(this.vcos)
  }
  private rebuildNear(): void {
    const ci = this.ci, cj = this.cj
    this.bfx = this.vfx; this.bfz = this.vfz
    this.gates.n = 0; this.toros.n = 0; this.trees.n = 0; this.near.n = 0; this.signs.n = 0; this.roofNear.n = 0; this.lamps.n = 0; this.holos.n = 0; this.wires.n = 0
    // (LOW: whole blocks only two round — full blocks doubled LOW's frame; the third ring is drawn as skyline.)
    const N = this.low ? NEAR - 1 : NEAR
    // (Nearest blocks first: if the set ever fills, what's left out is the farthest.)
    for (let d = 0; d <= N; d++) for (let i = ci - d; i <= ci + d; i++) for (let j = cj - d; j <= cj + d; j++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) !== d) continue
      if (d >= 2 && !this.inView(i, j)) continue
      const m = blockAll(i, j)
      // (LOW: whole blocks only those touching yours; the next ring its 16 tallest — narrower streets left room for a
      //  third more lots, and LOW's frame rose with them.)
      // (Cedars, style 16, to the trees — within three blocks: past that the hill's own ground is its woods.)
      // (Hidden parts, style 18 — the torii's and lanterns' collision — not drawn.)
      if (this.low && d >= 3) { for (let o = 0; o < m.b.length; o += B) if (m.b[o + 6] >= m.farMin && m.b[o + 8] < 16) this.near.push(m.b, o) }
      else for (let o = 0; o < m.b.length; o += B) { const st = m.b[o + 8]; if (st < 16 || st === 17) this.near.push(m.b, o); else if (st === 16 && d <= (this.low ? 1 : 3)) this.trees.push(m.b, o) }
      // Torii: a tunnel's within three blocks (two on LOW), the great ones everywhere near; lanterns within two.
      for (let o = 0; o < m.gate.length; o += GS) if (d <= (this.low ? 2 : 3) || m.gate[o + 4] > 1.5) this.gates.push(m.gate, o)
      if (d <= (this.low ? 1 : 2)) for (let o = 0; o < m.toro.length; o += GS) this.toros.push(m.toro, o)
      // (LOW: roofs only within two blocks — from up on the expressway the old town's thousand roofs were a seventh of
      //  the frame; signs from two blocks round, lanterns from the one you're in and those touching it — a software
      //  renderer pays per instance drawn, culled or not.)
      if (!this.low || d <= 4) for (let o = 0; o < m.roof.length; o += B) this.roofNear.push(m.roof, o)
      if (!this.low || d <= 2) for (let o = 0; o < m.s.length; o += S) this.signs.push(m.s, o)
      if (!this.low || d <= 2) { for (let o = 0; o < m.lamp.length; o += LS) this.lamps.push(m.lamp, o); this.wires.push(m.wire) }
      for (let o = 0; o < m.holo.length; o += S) this.holos.push(m.holo, o)
    }
    this.gates.commit(); this.toros.commit(); this.trees.commit(); this.near.commit(); this.signs.commit(); this.roofNear.commit(); this.lamps.commit(); this.holos.commit(); this.wires.commit()
  }
  private rebuildFar(): void {
    const ci = this.ci, cj = this.cj
    this.far.n = 0; this.roofFar.n = 0
    for (let i = ci - this.farR; i <= ci + this.farR; i++) for (let j = cj - this.farR; j <= cj + this.farR; j++) {
      if (Math.max(Math.abs(i - ci), Math.abs(j - cj)) <= (this.low ? NEAR - 1 : NEAR)) continue
      if (!this.inView(i, j)) continue
      // (Far, only each block's skyline — its tallest, src/citylayout.ts farMin: the rest is behind them or in the haze.)
      const m = blockAll(i, j)
      const cut = this.low ? m.farMinLow : m.farMin
      for (let o = 0; o < m.b.length; o += B) if (m.b[o + 6] >= cut && m.b[o + 8] < 16) this.far.push(m.b, o)
    }
    this.far.commit(); this.roofFar.commit()
  }
}
