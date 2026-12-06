// YAKOU's turn markers (the player, 2026-12-06: "big neon obvious turn arrows floating for turns, like in SCRAMBLE and
// the other turn-containing maps"): wherever a course's line bends hard, neon chevron boards float along the outside of
// the bend, their lights chasing the way it turns; and before it, a bent arrow hung over the road at 1.6 km and 0.9 km.
// Holograms: additive, not solid; the wet streets mirror them.
import * as THREE from 'three'
import type { Course } from './course'
import { MOUND_U, WORLD_FADE } from './terrain'
import { WORLD_GLSL } from './shaders'

const VS = /* glsl */ `
${WORLD_GLSL}
attribute vec4 iA; attribute vec4 iB; attribute vec2 iC;
varying vec2 vUv; varying vec3 vW; varying vec4 vB; varying vec2 vN;
void main() {
  // iA: centre xyz, the facing's yaw; iB: width, height, kind (0 chevrons, 1 a bent arrow), the turn's way (±1); iC: seed.
  vec3 right = vec3(cos(iA.w), 0.0, -sin(iA.w));
  vec3 w = iA.xyz + right * position.x * iB.x + vec3(0.0, position.y * iB.y, 0.0);
  vUv = uv; vW = w; vB = vec4(iB.zw, iC);
  // (Its dots: one every 4 m.)
  vN = floor(iB.xy / 4.0);
  float d = length(w.xz - cameraPosition.xz);
  w.y -= uWorldFade.z * d * d / 12742000.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
}`
const FS = /* glsl */ `
${WORLD_GLSL}
uniform float uT;
varying vec2 vUv; varying vec3 vW; varying vec4 vB; varying vec2 vN;
float band(float d, float w) { return step(abs(d), w); }
// The sign's picture at a point (its dot's centre): x along the turn's way. Chevrons, or a bent arrow; 0 off, 1 lit.
float shape(vec2 c, float x, float kind) {
  if (kind < 0.5) {
    float q = abs(c.y - 0.5), on = 0.0;
    for (int k = 0; k < 3; k++) { float cx = 0.2 + 0.3 * float(k); on = max(on, band((x - cx) - (0.11 - 0.6 * q), 0.07) * step(q, 0.4)); }
    return on;
  }
  float st = band(x - 0.32, 0.07) * step(0.12, c.y) * step(c.y, 0.72);
  float bar = band(c.y - 0.72, 0.07) * step(0.25, x) * step(x, 0.74);
  float hx = x - 0.74, head = step(0.0, hx) * step(abs(c.y - 0.72), 0.22 - hx * 1.15) * step(hx, 0.19);
  return max(max(st, bar), head);
}
void main() {
  if (worldCut(vW, gl_FragCoord.xy)) discard;
  // A dot-matrix sign: a grid of round LEDs, those under the picture lit, its border lit, the rest dim. (Far, where a
  // dot is under a pixel or two, their average — no moiré.)
  vec2 g = vUv * vN, cell = floor(g), f = fract(g) - 0.5, c = (cell + 0.5) / vN;
  float way = vB.y * (gl_FrontFacing ? 1.0 : -1.0), x = way > 0.0 ? c.x : 1.0 - c.x;
  float pw = max(fwidth(g.x), fwidth(g.y)), lod = smoothstep(0.35, 0.9, pw);
  float dotm = mix(1.0 - smoothstep(0.34 - pw, 0.34 + pw, length(f)), 0.42, lod);
  float on = shape(c, x, vB.x);
  float edge = step(min(min(cell.x, vN.x - 1.0 - cell.x), min(cell.y, vN.y - 1.0 - cell.y)), 0.5);
  vec3 col;
  if (vB.x < 0.5) {
    // (A slow, soft chase toward the turn — fast and full-contrast it flickered.)
    float k3 = floor(clamp((c.x - 0.05) / 0.3, 0.0, 2.0));
    float lit = 0.8 + 0.2 * smoothstep(0.6, 0.0, fract(k3 / 3.0 - uT * 0.5));
    col = vec3(1.0, 0.7, 0.12) * on * lit * 1.5;
  } else col = vec3(0.2, 0.85, 1.0) * on * (0.88 + 0.12 * sin(uT * 2.0 + vB.z * 10.0)) * 1.5;
  col += vec3(1.0, 0.25, 0.6) * edge * (1.0 - on) * 0.9;
  col += vec3(0.5, 0.3, 0.6) * 0.035 * (1.0 - on) * (1.0 - edge);
  col *= dotm;
  float k = length(vW - cameraPosition) * 0.00007;
  gl_FragColor = vec4(col * exp(-k * k), 1.0);
}`

export class TurnArrows {
  readonly mesh: THREE.Mesh
  private readonly uT = { value: 0 }
  /** Bends found (for tests): polyline index of each apex, its way (+1 left… see below), its angle. */
  readonly bends: { i: number; way: number; ang: number }[] = []
  constructor(course: Course, groundAt: (x: number, z: number) => number, half: number) {
    const n = course.n, items: number[] = []
    // The line's turn over ±0.8 km at each point (signed: + turning toward +x of its heading's right… the cross).
    const turn = new Float64Array(n)
    for (let i = 20; i < n - 20; i++) {
      const a = course.tangent(i - 20), b = course.tangent(i + 20)
      turn[i] = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1])
    }
    // Bends: runs turning more than ~30° over that window; each run's apex the sharpest point. (A loop's laps repeat
    // the same corners: one set of markers for each place.)
    const seen: number[] = []
    for (let i = 20; i < n - 20; i++) {
      if (Math.abs(turn[i]) < 0.5) continue
      let j = i
      while (j < n - 20 && Math.abs(turn[j]) >= 0.5 && Math.sign(turn[j]) === Math.sign(turn[i])) j++
      let ap = i
      for (let k = i; k < j; k++) if (Math.abs(turn[k]) > Math.abs(turn[ap])) ap = k
      const ax = course.px[ap], az = course.pz[ap]
      if (!seen.some((s, q) => q % 2 === 0 && Math.hypot(s - ax, seen[q + 1] - az) < 600)) {
        seen.push(ax, az)
        const way = Math.sign(turn[ap])
        this.bends.push({ i: ap, way, ang: Math.abs(turn[ap]) })
        // The turn's inside (way > 0: the racer's right, (−tz, tx) — the course's lane convention).
        const side = (k: number) => { const t = course.tangent(k); return [-t[1] * way, t[0] * way] as const }
        // A board faces (fx, fz); its texture's +u runs along (cos yaw, −sin yaw) — which on a racer's screen (heading t)
        // is right or left: the chevrons drawn to point at the inside either way.
        const put = (x: number, y: number, z: number, fx: number, fz: number, w: number, h: number, kind: number, k: number) => {
          const yaw = Math.atan2(fx, fz), t = course.tangent(k)
          const shown = way * (Math.sign(Math.cos(yaw) * -t[1] + -Math.sin(yaw) * t[0]) || 1)
          items.push(x, y, z, yaw, w, h, kind, shown, k * 0.37)
        }
        // The arc itself: where the line turns faster than a 4 km radius, either side of the apex. (The window above
        // starts 0.8 km early: markers from it began too soon and ran on too long — the player.)
        const lt = (k: number) => { const a = course.tangent(k - 3), b = course.tangent(k + 3); return Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1])) }
        let arcA = ap, arcB = ap
        while (arcA > 4 && lt(arcA - 1) > 0.06) arcA--
        while (arcB < n - 5 && lt(arcB + 1) > 0.06) arcB++
        // Chevrons along the outside of the arc, every 120 m, facing back toward who's coming and in toward the turn.
        // (Big: at Mach 6 a corner comes up in a second or two, and at 80 m wide they hid behind the signs.)
        for (let k = arcA; k <= arcB; k += 3) {
          const t = course.tangent(k), s = side(k), off = half + 150
          const x = course.px[k] - s[0] * off, z = course.pz[k] - s[1] * off
          const fx = -t[0] * 0.8 + s[0] * 0.6, fz = -t[1] * 0.8 + s[1] * 0.6
          put(x, groundAt(x, z) + 30 + 50, z, fx, fz, 160, 100, 0, k)
        }
        // Before it, a bent arrow hung low over the road, facing who's coming: 1.2 and 0.55 km before the arc.
        for (const back of [30, 14]) {
          const k = Math.max(1, arcA - back), t = course.tangent(k), x = course.px[k], z = course.pz[k]
          put(x, groundAt(x, z) + 22 + 65, z, -t[0], -t[1], 260, 130, 1, k)
        }
      }
      i = j
    }
    const N = items.length / 9
    const g = new THREE.InstancedBufferGeometry()
    const pl = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0)
    g.index = pl.index; g.setAttribute('position', pl.attributes.position); g.setAttribute('uv', pl.attributes.uv)
    const A = new Float32Array(N * 4), Bv = new Float32Array(N * 4), Cv = new Float32Array(N * 2)
    for (let q = 0; q < N; q++) {
      const o = q * 9
      A.set([items[o], items[o + 1] - items[o + 5] / 2, items[o + 2], items[o + 3]], q * 4)
      Bv.set([items[o + 4], items[o + 5], items[o + 6], items[o + 7]], q * 4)
      Cv.set([items[o + 8], 0], q * 2)
    }
    g.setAttribute('iA', new THREE.InstancedBufferAttribute(A, 4))
    g.setAttribute('iB', new THREE.InstancedBufferAttribute(Bv, 4))
    g.setAttribute('iC', new THREE.InstancedBufferAttribute(Cv, 2))
    g.instanceCount = N
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { ...MOUND_U, ...WORLD_FADE, uT: this.uT }, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    this.mesh.visible = N > 0
    this.mesh.name = 'turn arrows'
  }
  update(time: number): void { this.uT.value = time }
}
