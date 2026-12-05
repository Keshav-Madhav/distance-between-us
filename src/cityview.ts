// YAKOU's buildings, drawn: the blocks round the camera (src/citylayout.ts) as instanced boxes — the near ones with
// their whole facades (lit windows in floor bands, neon trims, screens, crowns), the far ones in a cheap shader — rebuilt
// only when the camera crosses into another block (at Mach 8, about once a second: a few thousand floats).
import * as THREE from 'three'
import { B, block, blockSigns, CELL, S, uvOf } from './citylayout'
import { MOUND_U, WORLD_FADE } from './terrain'
import { WORLD_GLSL } from './shaders'
import { CITY_LAYER } from './cityreflect'

/** Blocks drawn with their whole facades (± cells round the camera), and in all (past that the haze has them). */
const NEAR = 3, FAR = 8
const MAX_NEAR = 1400, MAX_FAR = 7000, MAX_SIGNS = 6000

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
  vW = w; vMeta = iMeta; vSize = iSize; vLp = lp;
  bool sx = abs(normal.x) > 0.5;
  // The face's own coordinates: across it (m, centred), up it (m from the part's foot), its width, roof/floor.
  vF = vec4(sx ? lp.z : lp.x, lp.y, sx ? iSize.z : iSize.x, normal.y);
  // (Climbing to space: the city sinks with the ground's curvature, as the ground's own rings do.)
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`

const FS_HEAD = /* glsl */ `
${WORLD_GLSL}
uniform float uT;
varying vec3 vW; varying vec3 vN; varying vec4 vF; varying vec4 vMeta; varying vec3 vSize; varying vec3 vLp; varying vec3 vLn;
float h11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float h21(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// Box-filtered coverage of a strip |d| < w by a pixel (no shimmer when the strip is thinner than a pixel).
float aline(float d, float w) { float fw = max(fwidth(d), 1e-4); d = abs(d); return clamp((min(d + 0.5 * fw, w) - max(d - 0.5 * fw, -w)) / fw, 0.0, 1.0); }
// The district's palette (downtown for now): windows warm, cool, cyan, magenta; neon magenta, cyan, blue, orange.
const vec3 WIN0 = vec3(1.0, 0.6, 0.3) * 1.5, WIN1 = vec3(0.55, 0.75, 1.0) * 1.4, WIN2 = vec3(0.15, 0.85, 1.0) * 2.2, WIN3 = vec3(1.0, 0.15, 0.75) * 2.2;
vec3 neonOf(float h) { int i = int(mod(floor(h * 4.0), 4.0)); return i == 0 ? vec3(1.0, 0.15, 0.75) * 3.0 : i == 1 ? vec3(0.15, 0.85, 1.0) * 3.0 : i == 2 ? vec3(0.2, 0.32, 1.0) * 3.5 : vec3(1.0, 0.42, 0.08) * 3.0; }
// The street's own light, on the lower facades.
const vec3 STREET = vec3(0.55, 0.3, 0.6);
`

/** The whole facade. */
const FS_NEAR = /* glsl */ `
${FS_HEAD}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  float seed = vMeta.x, style = vMeta.y, flags = vMeta.z;
  vec3 N = normalize(vN);
  vec3 col;
  float edgeD = min(vF.x + 0.5 * vF.z, 0.5 * vF.z - vF.x);
  if (style > 1.5) {
    // A crown: bands of light.
    col = vec3(0.01) + neonOf(h11(seed * 7.0)) * (0.4 + 1.2 * aline(mod(vF.y, 12.0) - 6.0, 1.5));
  } else if (vF.w > 0.5) {
    col = vec3(0.007, 0.008, 0.012);
    float ed = min(min(vLp.x + vSize.x * 0.5, vSize.x * 0.5 - vLp.x), min(vLp.z + vSize.z * 0.5, vSize.z * 0.5 - vLp.z));
    col += neonOf(h11(seed * 9.0)) * aline(ed - 3.0, 1.2) * step(0.5, h11(seed * 31.0));
    // Aircraft lights on the tall ones.
    col += vec3(1.0, 0.05, 0.03) * 3.0 * step(0.75, fract(uT * 0.5 + seed * 5.0)) * (1.0 - smoothstep(4.0, 6.0, length(vLp.xz))) * step(600.0, vW.y);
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
    float pLit = 0.3 * (pb < 0.3 ? 0.12 : pb > 0.82 ? 2.1 : 1.0);
    vec2 lid = ft < 0.5 ? id : ft < 1.5 ? vec2(floor(id.x / 4.0), id.y) : vec2(floor(id.x / 12.0), id.y);
    // Floors lit or dark as wholes (an office's lights are on or off), a few windows the other way: calm bands, not
    // a speckle of random windows (the user: "less noisy").
    float floorLit = step(h21(vec2(id.y, seed * 71.3 + N.x * 5.0 + N.z * 9.0)), ft > 1.5 ? pLit * 0.7 : pLit * 1.2);
    float lit = step(h21(lid + seed * 71.3), mix(0.05, 0.88, floorLit));
    float ci = h21(vec2(band, seed * 3.7 + id.x * 0.05));
    vec3 wc = ci < 0.6 ? WIN0 : ci < 0.85 ? WIN1 : ci < 0.95 ? WIN2 : WIN3;
    wc *= 0.5 + 0.25 * h21(id * 1.7 + seed);
    float lod = smoothstep(0.3, 0.9, max(fw.x, fw.y));
    vec3 avg = (WIN0 * 0.6 + WIN1 * 0.25 + WIN2 * 0.1 + WIN3 * 0.05) * min(pLit, 1.0) * 0.21;
    vec3 fac = ft > 1.5 ? vec3(0.008, 0.012, 0.022) : vec3(0.006, 0.007, 0.012);
    col = fac + mix(wc * lit * win, avg * (ft > 1.5 ? 0.6 : 1.0), lod);
    col += STREET * exp(-vW.y / 260.0) * 0.07;
    col += vec3(0.01, 0.012, 0.02) * aline(mod(vF.x + 0.5 * vF.z, 36.0) - 18.0, 1.0);
    if (h11(seed * 17.0) < 0.5) col += neonOf(h11(seed * 19.0)) * aline(edgeD - 2.0, 1.1) * 1.3;
    for (int i = 0; i < 3; i++) {
      float fi = float(i);
      if (h11(seed * 29.0 + fi * 3.1) < 0.45) {
        float y = vSize.y * (0.06 + 0.86 * h11(seed * 41.0 + fi * 7.0));
        col += neonOf(h11(seed * 53.0 + fi)) * aline(vF.y - y, 1.6) * 1.1;
      }
    }
    // Shopfronts: the foot of a podium lit warm.
    if (style > 0.5 && vF.y < 24.0) col = mix(col, vec3(1.0, 0.7, 0.45) * (0.6 + 0.8 * h21(vec2(floor(vF.x / 30.0), seed))), 0.55);
    // A giant screen on one face of a tower.
    if (flags > 0.5 && style < 0.5) {
      float h0 = min(120.0 + vSize.y * 0.08, 400.0), h1 = h0 + min(vSize.y * 0.35, 760.0), hw = vF.z * 0.38;
      float fs = h11(seed * 3.3);
      bool face = fs < 0.25 ? vLn.x > 0.5 : fs < 0.5 ? vLn.x < -0.5 : fs < 0.75 ? vLn.z > 0.5 : vLn.z < -0.5;
      if (face && vF.y > h0 && vF.y < h1 && abs(vF.x) < hw) {
        vec2 s = vec2((vF.x + hw) / (2.0 * hw), (vF.y - h0) / (h1 - h0));
        float t = uT * 0.35 + seed * 10.0;
        vec3 a = neonOf(fract(seed * 3.0)), b = neonOf(fract(seed * 3.0 + 0.5));
        float wave = 0.5 + 0.5 * sin(s.y * 6.0 + t * 3.0 + sin(s.x * 4.0 + t) * 2.0);
        vec3 sc = mix(a, b, wave) * 0.55 * (0.75 + 0.25 * sin(vF.y * 3.0));
        sc += mix(a, b, 0.5) * step(0.5, h21(floor(vec2(s.x * 6.0, s.y * 10.0 - t * 2.0)))) * 0.25;
        col = sc + vec3(1.0) * aline(min(min(s.x, 1.0 - s.x) * 2.0 * hw, min(s.y, 1.0 - s.y) * (h1 - h0)), 2.0) * 0.6;
      }
    }
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`

/** Far: the facade's average — its glow, an edge light, the crowns — and nothing per window. */
const FS_FAR = /* glsl */ `
${FS_HEAD}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  float seed = vMeta.x, style = vMeta.y;
  vec3 col;
  if (style > 1.5) col = neonOf(h11(seed * 7.0)) * 0.9;
  else if (abs(vF.w) > 0.5) col = vec3(0.008);
  else {
    float band = floor(vF.y / 40.0);
    float pb = h21(vec2(band, seed * 13.1));
    col = vec3(0.007) + (WIN0 * 0.6 + WIN1 * 0.3 + WIN2 * 0.1) * 0.063 * (pb < 0.3 ? 0.2 : pb > 0.82 ? 2.0 : 1.0);
    float edgeD = min(vF.x + 0.5 * vF.z, 0.5 * vF.z - vF.x);
    if (h11(seed * 17.0) < 0.5) col += neonOf(h11(seed * 19.0)) * aline(edgeD - 2.0, 1.1) * 1.3;
  }
  gl_FragColor = vec4(applyFog(col, vW), 1.0);
}`

const SIGN_VS = /* glsl */ `
${WORLD_GLSL}
attribute vec3 iPos; attribute vec2 iSize; attribute vec2 iRight; attribute vec4 iMeta;
varying vec2 vUv; varying vec3 vW; varying vec4 vS; varying vec2 vSz;
void main() {
  vec3 w = iPos + vec3(iRight.x, 0.0, iRight.y) * position.x * iSize.x + vec3(0.0, position.y * iSize.y, 0.0);
  vUv = uv; vW = w; vS = iMeta; vSz = iSize;
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`

/** A sign: its word from signs.png (tools/bake-signs.mjs), lit three ways — neon letters on a dark panel with a tube
 *  round its edge, a lightbox (dark letters on a glowing panel), or a screen (scrolling colour, white letters). */
const SIGN_FS = /* glsl */ `
${FS_HEAD}
uniform sampler2D tSigns;
varying vec2 vUv; varying vec4 vS; varying vec2 vSz;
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
  if (worldCut(vW, gl_FragCoord.xy)) discard;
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
    c = bg * (0.82 + 0.18 * sin(vW.y * 2.2)) + vec3(1.0) * glyph(g2) * 2.0 + col * tube * 1.5;
  }
  // A few flicker, as old tubes do.
  if (h11(seed * 77.0) < 0.06) c *= step(0.25, h11(floor(uT * 14.0) + seed * 100.0));
  gl_FragColor = vec4(applyFog(c, vW), 1.0);
}`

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
    for (const n of ['iPos', 'iSize', 'iRight', 'iMeta']) (this.g.getAttribute(n) as THREE.InstancedBufferAttribute).needsUpdate = true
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
    for (const a of ['iPos', 'iSize', 'iYaw', 'iMeta']) (this.g.getAttribute(a) as THREE.InstancedBufferAttribute).needsUpdate = true
    this.g.instanceCount = this.n
  }
}

export class CityView {
  readonly group = new THREE.Group()
  private readonly near: Set
  private readonly far: Set
  private readonly signs: SignSet
  private readonly uT = { value: 0 }
  private ci = 1e9
  private cj = 1e9
  private readonly uv = { u: 0, v: 0 }
  constructor() {
    const box = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0)
    const mk = (fs: string) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: { ...MOUND_U, ...WORLD_FADE, uT: this.uT } })
    this.near = new Set(MAX_NEAR, mk(FS_NEAR), box)
    this.far = new Set(MAX_FAR, mk(FS_FAR), box)
    const tex = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}tex/signs.png`)
    tex.colorSpace = THREE.NoColorSpace; tex.anisotropy = 8
    this.signs = new SignSet(MAX_SIGNS, new THREE.ShaderMaterial({ vertexShader: SIGN_VS, fragmentShader: SIGN_FS, uniforms: { ...MOUND_U, ...WORLD_FADE, uT: this.uT, tSigns: { value: tex } }, side: THREE.DoubleSide }))
    this.group.add(this.near.mesh, this.far.mesh, this.signs.mesh)
    // (Also on the mirror's layer: the wet streets reflect them — src/cityreflect.ts.)
    for (const m of [this.near.mesh, this.far.mesh, this.signs.mesh]) m.layers.enable(CITY_LAYER)
    this.group.name = 'city'
  }
  update(cam: THREE.Vector3, time: number): void {
    this.uT.value = time
    uvOf(cam.x, cam.z, this.uv)
    const ci = Math.floor(this.uv.u / CELL), cj = Math.floor(this.uv.v / CELL)
    if (ci === this.ci && cj === this.cj) return
    this.ci = ci; this.cj = cj
    this.near.n = 0; this.far.n = 0; this.signs.n = 0
    for (let i = ci - FAR; i <= ci + FAR; i++) for (let j = cj - FAR; j <= cj + FAR; j++) {
      const b = block(i, j), s = Math.max(Math.abs(i - ci), Math.abs(j - cj)) <= NEAR ? this.near : this.far
      for (let o = 0; o < b.length; o += B) s.push(b, o)
      if (s === this.near) { const g = blockSigns(i, j); for (let o = 0; o < g.length; o += S) this.signs.push(g, o) }
    }
    this.near.commit(); this.far.commit(); this.signs.commit()
  }
}
