// The race map's drawing (top left) on the GPU: the track's edges and centre line, the spires, the gates,
// the rivals, your arrow, the panel and the progress strip along the bottom. It was a 2D canvas redrawn
// every frame (stroked paths, a dash, two blurred glows), and in Chrome that canvas cost about 0.4 ms of
// the GPU process's CPU a frame, more than half of all the HUD's painting (measured 2026-11-29). Here the
// course's lines are built once as ribbons and placed by the shader each frame; everything else is one
// instanced draw of shapes (capsules, rounded boxes, the arrow) filled, outlined and glowing in the shader.
// It keeps the canvas's look: its colours, widths, dash, glows and order. It is drawn into the 3D canvas
// at the screen's own resolution: sharper than the 1× canvas on a Retina screen.
// Coordinates are the panel's canvas pixels (MW × MH, y down), as the 2D canvas's were; a world point
// maps to them as the canvas's SX/SY did (see MapView).
import * as THREE from 'three'
import type { Course } from './course'

/** Where the map looks: its centre (cx, cz), scale (px a metre), and screen-up (fx, fz) in the world. */
export interface MapView { cx: number; cz: number; kk: number; fx: number; fz: number }
export type RGBA = readonly [number, number, number, number]
/** An RGBA from a CSS-style 0–255 colour and an alpha. */
export const rgba = (r: number, g: number, b: number, a = 1): RGBA => [r / 255, g / 255, b / 255, a]
export const rgbHex = (c: number, a = 1): RGBA => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255, a]
export const NONE_RGBA: RGBA = [0, 0, 0, 0]
const NONE = NONE_RGBA

const VERT_COMMON = /* glsl */ `
  uniform vec2 uC, uX, uY, uO, uPanel; uniform float uK;
  vec2 toPx(vec2 q) { vec2 d = q - uC; return uO + uK * vec2(dot(d, uX), -dot(d, uY)); }
  vec4 clipOf(vec2 p) { return vec4(p.x / uPanel.x * 2.0 - 1.0, 1.0 - p.y / uPanel.y * 2.0, 0.0, 1.0); }
`
const FRAG_COMMON = /* glsl */ `
  uniform vec4 uClip; uniform float uClipR;
  float sdRBox(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
  bool outside(vec2 px) { return sdRBox(px - uClip.xy, uClip.zw, uClipR) > 0.0; }
`
/** A line of the course: extruded across by its half width (+ room to smooth its edge), clipped to the
 *  map's rounded box; behind `uSplit` (px along) one colour, ahead another; dashed 10 on, 9 off from uDash0. */
const LINE_VERT = /* glsl */ `
  attribute vec2 aP; attribute vec2 aN; attribute float aSide; attribute float aAlong;
  uniform float uHalf;
  varying float vCross; varying float vAlong; varying vec2 vPx;
  ${VERT_COMMON}
  void main() {
    float w = uHalf + 1.5;
    vec2 n = vec2(dot(aN, uX), -dot(aN, uY));
    vec2 p = toPx(aP) + n * aSide * w;
    vCross = aSide * w; vAlong = aAlong * uK; vPx = p;
    gl_Position = clipOf(p);
  }`
const LINE_FRAG = /* glsl */ `
  uniform float uHalf, uSplit, uDash, uDash0; uniform vec4 uCol, uCol2;
  varying float vCross; varying float vAlong; varying vec2 vPx;
  ${FRAG_COMMON}
  void main() {
    if (outside(vPx)) discard;
    if (uDash > 0.5 && mod(vAlong - uDash0, 19.0) >= 10.0) discard;
    float aa = max(fwidth(vCross), 1e-3);
    float cov = clamp((uHalf - abs(vCross)) / aa + 0.5, 0.0, 1.0);
    vec4 c = vAlong < uSplit ? uCol : uCol2;
    if (cov * c.a <= 0.002) discard;
    gl_FragColor = vec4(c.rgb, c.a * cov);
  }`
/** A shape: type 0 a capsule a→b (a circle when a = b), radius r; 1 a rounded box at a, half size b,
 *  corner r; 2 the player's arrow at a, turned b.x. Filled, then outlined (the stroke centred on the edge,
 *  as a canvas stroke is), over a glow (a canvas shadowBlur: the shape's edge blurred, σ = glow / 2).
 *  World shapes (iG.w = 0: a in metres) are clipped to the map; panel ones (1: a in px) are not. */
const PRIM_VERT = /* glsl */ `
  attribute vec4 iA, iS, iF, iK, iG;
  varying vec2 vPx; varying vec4 vAB, vS, vF, vK, vG;
  ${VERT_COMMON}
  void main() {
    bool world = iG.w < 0.5;
    float type = iS.x;
    vec2 a = world ? toPx(iA.xy) : iA.xy;
    vec2 b = type < 0.5 && world ? toPx(iA.zw) : iA.zw;
    float ext = iS.y + iS.z * 0.5 + iS.w * 1.6 + 2.0;
    vec2 lo, hi;
    if (type < 0.5) { lo = min(a, b) - ext; hi = max(a, b) + ext; }
    else if (type < 1.5) { lo = a - b - ext; hi = a + b + ext; }
    else { lo = a - 16.0 - ext; hi = a + 16.0 + ext; }
    vec2 p = mix(lo, hi, position.xy * 0.5 + 0.5);
    vPx = p; vAB = vec4(a, b); vS = iS; vF = iF; vK = iK; vG = iG;
    gl_Position = clipOf(p);
  }`
const PRIM_FRAG = /* glsl */ `
  varying vec2 vPx; varying vec4 vAB, vS, vF, vK, vG;
  ${FRAG_COMMON}
  float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0); return length(pa - ba * h); }
  // The arrow the canvas drew: (0, 15) (9, −10) (0, −5) (−9, −10). (Signed distance to a polygon: iq.)
  float sdArrow(vec2 p) {
    vec2 v[4]; v[0] = vec2(0.0, 15.0); v[1] = vec2(9.0, -10.0); v[2] = vec2(0.0, -5.0); v[3] = vec2(-9.0, -10.0);
    float d = dot(p - v[0], p - v[0]); float s = 1.0;
    for (int i = 0; i < 4; i++) {
      int j = i == 0 ? 3 : i - 1;
      vec2 e = v[j] - v[i]; vec2 w = p - v[i];
      vec2 q = w - e * clamp(dot(w, e) / dot(e, e), 0.0, 1.0);
      d = min(d, dot(q, q));
      bvec3 c = bvec3(p.y >= v[i].y, p.y < v[j].y, e.x * w.y > e.y * w.x);
      if (all(c) || all(not(c))) s = -s;
    }
    return s * sqrt(d);
  }
  vec4 over(vec4 s, vec4 d) { float a = s.a + d.a * (1.0 - s.a); return a <= 0.0 ? vec4(0.0) : vec4((s.rgb * s.a + d.rgb * d.a * (1.0 - s.a)) / a, a); }
  void main() {
    if (vG.w < 0.5 && outside(vPx)) discard;
    float type = vS.x, r = vS.y, sw = vS.z, glow = vS.w;
    float d;
    if (type < 0.5) d = sdSeg(vPx, vAB.xy, vAB.zw) - r;
    else if (type < 1.5) d = sdRBox(vPx - vAB.xy, vAB.zw, r);
    else { float c = cos(vAB.z), s = sin(vAB.z); vec2 q = vPx - vAB.xy; d = sdArrow(vec2(c * q.x + s * q.y, -s * q.x + c * q.y)); }
    float aa = max(fwidth(d), 1e-3);
    vec4 col = vec4(0.0);
    // (A band of the shape's own thickness, blurred across: for a line exactly what a canvas shadow of it
    //  is, away from its ends; the arrow as a band ~16 px thick. tanh(1.128 x) ≈ erf(x).)
    if (glow > 0.0) {
      float k = 1.0 / (glow * 0.5 * 1.4142), R = type < 0.5 ? r + sw * 0.5 : 8.0, dc = d + R;
      col = vec4(vG.rgb, 0.5 * (tanh(1.1284 * (dc + R) * k) - tanh(1.1284 * (dc - R) * k)));
    }
    col = over(vec4(vF.rgb, vF.a * clamp(0.5 - d / aa, 0.0, 1.0)), col);
    if (sw > 0.0) col = over(vec4(vK.rgb, vK.a * clamp((sw * 0.5 - abs(d)) / aa + 0.5, 0.0, 1.0)), col);
    if (col.a <= 0.002) discard;
    gl_FragColor = col;
  }`

const STRIDE = 20

export class MiniMapGL {
  private readonly scene = new THREE.Scene()
  private readonly cam = new THREE.OrthographicCamera()
  private readonly U = {
    uC: { value: new THREE.Vector2() }, uX: { value: new THREE.Vector2() }, uY: { value: new THREE.Vector2() },
    uO: { value: new THREE.Vector2() }, uPanel: { value: new THREE.Vector2() }, uK: { value: 1 },
    uClip: { value: new THREE.Vector4() }, uClipR: { value: 14 },
  }
  private readonly edges: THREE.BufferGeometry
  private readonly centre: THREE.BufferGeometry
  private readonly light: THREE.ShaderMaterial
  private readonly dash: THREE.ShaderMaterial
  /** Each point's distance along the course (m). */
  private readonly along: Float32Array
  private readonly buf: THREE.InstancedInterleavedBuffer
  private readonly prims: THREE.InstancedBufferGeometry
  private readonly data: Float32Array
  private readonly cap: number
  private count = 0
  /** Under the course's lines: a backing (RE-ENTRY low down: the panel see-through against a bright sky). */
  private readonly udata = new Float32Array(4 * STRIDE)
  private readonly scratch = new Float32Array(STRIDE)
  private readonly ubuf: THREE.InstancedInterleavedBuffer
  private readonly under: THREE.InstancedBufferGeometry
  private ucount = 0
  private readonly size = new THREE.Vector2()

  constructor(course: Course, MW: number, MH: number, MAP_H: number, cap: number) {
    const n = course.n, gh = course.gateHalf
    // Per course point six vertices: the right edge's two sides, the left edge's, the centre's — each at
    // the point with the line's perpendicular (the course's tangent turned right), for the shader to
    // push out by the line's width in pixels.
    const P = new Float32Array(n * 12), N = new Float32Array(n * 12), S = new Float32Array(n * 6), A = new Float32Array(n * 6)
    this.along = new Float32Array(n)
    let al = 0
    for (let i = 0; i < n; i++) {
      if (i > 0) { const dx = course.px[i] - course.px[i - 1], dz = course.pz[i] - course.pz[i - 1]; al += Math.sqrt(dx * dx + dz * dz) }
      this.along[i] = al
      const t = course.tangent(i), nx = t[1], nz = -t[0]
      for (let k = 0; k < 6; k++) {
        const v = i * 6 + k, o = k < 2 ? gh : k < 4 ? -gh : 0
        P[v * 2] = course.px[i] + nx * o; P[v * 2 + 1] = course.pz[i] + nz * o
        N[v * 2] = nx; N[v * 2 + 1] = nz
        S[v] = k & 1 ? 1 : -1
        A[v] = al
      }
    }
    // Index: every segment's two edge quads first, then every segment's centre quad — so a window of the
    // course is one contiguous range of each.
    const ie = new Uint32Array(Math.max(0, n - 1) * 12), ic = new Uint32Array(Math.max(0, n - 1) * 6)
    const quad = (arr: Uint32Array, at: number, a: number, b: number) => { arr[at] = a; arr[at + 1] = a + 1; arr[at + 2] = b; arr[at + 3] = a + 1; arr[at + 4] = b + 1; arr[at + 5] = b }
    for (let i = 0; i < n - 1; i++) {
      quad(ie, i * 12, i * 6, (i + 1) * 6)
      quad(ie, i * 12 + 6, i * 6 + 2, (i + 1) * 6 + 2)
      quad(ic, i * 6, i * 6 + 4, (i + 1) * 6 + 4)
    }
    const aP = new THREE.BufferAttribute(P, 2), aN = new THREE.BufferAttribute(N, 2), aS = new THREE.BufferAttribute(S, 1), aA = new THREE.BufferAttribute(A, 1)
    const lineGeo = (idx: Uint32Array) => {
      const g = new THREE.BufferGeometry()
      // (The same attributes in both: uploaded once.) A position for three's bookkeeping; the shader reads aP.
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3))
      g.setAttribute('aP', aP); g.setAttribute('aN', aN); g.setAttribute('aSide', aS); g.setAttribute('aAlong', aA)
      g.setIndex(new THREE.BufferAttribute(idx, 1))
      return g
    }
    this.edges = lineGeo(ie); this.centre = lineGeo(ic)
    const lineMat = (half: number, col: RGBA, col2: RGBA, dash: boolean) => new THREE.ShaderMaterial({
      uniforms: { ...this.U, uHalf: { value: half }, uCol: { value: new THREE.Vector4(...col) }, uCol2: { value: new THREE.Vector4(...col2) }, uSplit: { value: 0 }, uDash: { value: dash ? 1 : 0 }, uDash0: { value: 0 } },
      vertexShader: LINE_VERT, fragmentShader: LINE_FRAG, transparent: true, depthTest: false, depthWrite: false,
      // (Both faces, one pass: the panel's y runs down, so which way a triangle winds says nothing here.)
      side: THREE.DoubleSide, forceSinglePass: true,
    })
    // The canvas's three strokes: a dark outline under both edges, the edges dim behind you and bright
    // ahead, and the centre line dashed ahead of you.
    const outline = lineMat(1.75, rgba(0, 0, 0, 0.5), rgba(0, 0, 0, 0.5), false)
    this.light = lineMat(0.75, rgba(255, 240, 225, 0.3), rgba(255, 240, 225, 0.75), false)
    this.dash = lineMat(0.8, rgba(255, 170, 90, 0.95), rgba(255, 170, 90, 0.95), true)
    const add = (geo: THREE.BufferGeometry, mat: THREE.Material, order: number) => {
      const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = order; this.scene.add(m)
    }
    add(this.edges, outline, 0); add(this.edges, this.light, 1); add(this.centre, this.dash, 2)

    this.cap = cap
    this.data = new Float32Array(cap * STRIDE)
    this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
    this.buf.setUsage(THREE.DynamicDrawUsage)
    this.prims = new THREE.InstancedBufferGeometry()
    this.prims.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, -1, 1, 0, 1, 1, 0]), 3))
    this.prims.setIndex([0, 1, 2, 2, 1, 3])
    ;(['iA', 'iS', 'iF', 'iK', 'iG'] as const).forEach((k, j) => this.prims.setAttribute(k, new THREE.InterleavedBufferAttribute(this.buf, 4, j * 4)))
    this.prims.instanceCount = 0
    const primMat = new THREE.ShaderMaterial({ uniforms: this.U, vertexShader: PRIM_VERT, fragmentShader: PRIM_FRAG, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true })
    add(this.prims, primMat, 3)
    this.ubuf = new THREE.InstancedInterleavedBuffer(this.udata, STRIDE)
    this.ubuf.setUsage(THREE.DynamicDrawUsage)
    this.under = new THREE.InstancedBufferGeometry()
    this.under.setAttribute('position', this.prims.attributes.position)
    this.under.setIndex(this.prims.index)
    ;(['iA', 'iS', 'iF', 'iK', 'iG'] as const).forEach((k, j) => this.under.setAttribute(k, new THREE.InterleavedBufferAttribute(this.ubuf, 4, j * 4)))
    this.under.instanceCount = 0
    add(this.under, primMat, -1)

    this.U.uPanel.value.set(MW, MH)
    this.U.uO.value.set(MW / 2, 8 + MAP_H / 2)
    // The map's own box (the canvas clipped its drawing to it): 8 px in, rounded 14.
    this.U.uClip.value.set(8 + (MW - 16) / 2, 8 + MAP_H / 2, (MW - 16) / 2, MAP_H / 2)
  }

  /** A new frame of the map: where it looks; the course drawn from point i0 to i1, you at me0. */
  begin(v: MapView, i0: number, i1: number, me0: number): void {
    const U = this.U
    U.uC.value.set(v.cx, v.cz); U.uX.value.set(-v.fz, v.fx); U.uY.value.set(v.fx, v.fz); U.uK.value = v.kk
    this.edges.setDrawRange(i0 * 12, Math.max(0, i1 - i0) * 12)
    this.centre.setDrawRange(me0 * 6, Math.max(0, i1 - me0) * 6)
    const split = this.along[me0] * v.kk
    this.light.uniforms.uSplit.value = split
    this.dash.uniforms.uSplit.value = -1e9; this.dash.uniforms.uDash0.value = split
    this.count = 0; this.ucount = 0
  }

  private push(type: number, ax: number, ay: number, bx: number, by: number, r: number, sw: number, glow: number, fill: RGBA, stroke: RGBA, glowCol: RGBA, world: boolean): void {
    if (this.count >= this.cap) return
    const d = this.data, o = this.count++ * STRIDE
    d[o] = ax; d[o + 1] = ay; d[o + 2] = bx; d[o + 3] = by
    d[o + 4] = type; d[o + 5] = r; d[o + 6] = sw; d[o + 7] = glow
    d[o + 8] = fill[0]; d[o + 9] = fill[1]; d[o + 10] = fill[2]; d[o + 11] = fill[3]
    d[o + 12] = stroke[0]; d[o + 13] = stroke[1]; d[o + 14] = stroke[2]; d[o + 15] = stroke[3]
    d[o + 16] = glowCol[0]; d[o + 17] = glowCol[1]; d[o + 18] = glowCol[2]; d[o + 19] = world ? 0 : 1
  }
  /** A line a→b of width 2r with round ends (or a dot, a = b): world metres, or panel px (`world` false). */
  capsule(ax: number, ay: number, bx: number, by: number, r: number, fill: RGBA, world: boolean, sw = 0, stroke: RGBA = NONE, glow = 0, glowCol: RGBA = NONE): void {
    this.push(0, ax, ay, bx, by, r, sw, glow, fill, stroke, glowCol, world)
  }
  /** A box under the course's lines (a backing), at (x, y) px, half size (hx, hy), corners rounded r. */
  underBox(x: number, y: number, hx: number, hy: number, r: number, fill: RGBA): void {
    if (this.ucount >= 4) return
    const c0 = this.count, d0 = this.scratch
    // (Written as a box would be, then moved to the under-buffer; the slot it borrowed put back.)
    d0.set(this.data.subarray(0, STRIDE))
    this.count = 0; this.push(1, x, y, hx, hy, r, 0, 0, fill, NONE, NONE, false)
    this.udata.set(this.data.subarray(0, STRIDE), this.ucount++ * STRIDE)
    this.data.set(d0, 0); this.count = c0
  }
  /** A box at (x, y) px, half size (hx, hy), corners rounded r. */
  box(x: number, y: number, hx: number, hy: number, r: number, fill: RGBA, sw = 0, stroke: RGBA = NONE): void {
    this.push(1, x, y, hx, hy, r, sw, 0, fill, stroke, NONE, false)
  }
  /** The player's arrow at world (x, z), turned `rot` (the canvas's rotate, in the panel). */
  arrow(x: number, z: number, rot: number, fill: RGBA, sw: number, stroke: RGBA, glow: number, glowCol: RGBA): void {
    this.push(2, x, z, rot, 0, 0, sw, glow, fill, stroke, glowCol, true)
  }

  /** Its two shader programs compiled now (boot), not on the first race frame. */
  warm(renderer: THREE.WebGLRenderer): void { renderer.compile(this.scene, this.cam) }

  /** Draws it into the 3D canvas over the panel's box (CSS px from the window's bottom left). */
  render(renderer: THREE.WebGLRenderer, x: number, y: number, w: number, h: number): void {
    this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.count * STRIDE); this.buf.needsUpdate = true
    this.prims.instanceCount = this.count
    this.ubuf.clearUpdateRanges(); this.ubuf.addUpdateRange(0, this.ucount * STRIDE); this.ubuf.needsUpdate = true
    this.under.instanceCount = this.ucount
    renderer.getSize(this.size)
    const auto = renderer.autoClear
    renderer.autoClear = false
    renderer.setViewport(x, y, w, h); renderer.setScissor(x, y, w, h); renderer.setScissorTest(true)
    renderer.render(this.scene, this.cam)
    renderer.setScissorTest(false)
    renderer.setViewport(0, 0, this.size.x, this.size.y)
    renderer.autoClear = auto
  }
}
