// Ribbon trails: glowing exhaust streaks from the thrusters, vapour from the wingtips.
// A ring of the last N points per trail; drawn as a camera-facing strip. At Mach 5 the points are ~30 m
// apart and the ribbon runs a kilometre back.
// On the GPU (2026-11-29): every trail's ring of points is a row of one float texture (the point and the
// moment it was laid); the vertex shader turns the strip to the camera, ages it, widens and fades it —
// what the CPU did for every point of every trail each frame, before uploading two buffers a trail. All
// the trails are two draws (additive, and the vapour's normal blend) instead of one each; a frame uploads
// one small texture. Same strip, same formulas as before.
import * as THREE from 'three'

/** Points a trail can hold; a row of the texture is those, then the trail's own four texels. */
const MAXN = 64, W = MAXN + 4

const VERT = /* glsl */ `
  uniform highp sampler2D uPts;
  uniform vec2 uCut;
  varying float vFade; varying vec4 vCol;
  vec3 at(float i, int k) { return texelFetch(uPts, ivec2(int(i), k), 0).xyz; }
  void main() {
    // position: (trail, point i, side ±1).
    int k = int(position.x + 0.5);
    float i = position.y;
    // The trail's own texels: (head, len, n, clock), (colour, strength), (width, max age, near fade from, to),
    // (its least width per metre away).
    vec4 A = texelFetch(uPts, ivec2(${MAXN}, k), 0);
    vec4 C = texelFetch(uPts, ivec2(${MAXN + 2}, k), 0);
    vec4 D = texelFetch(uPts, ivec2(${MAXN + 3}, k), 0);
    float wMin = D.x;
    float head = A.x, len = A.y, n = A.z, clock = A.w;
    vCol = texelFetch(uPts, ivec2(${MAXN + 1}, k), 0);
    if (vCol.a <= 0.01 || len <= 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vFade = 0.0; return; }
    float j = i < len ? i : len - 1.0;
    float idx = mod(head - j + n, n);
    float nidx = mod(head - min(j + 1.0, len - 1.0) + n, n);
    float pidx = mod(head - max(j - 1.0, 0.0) + n, n);
    vec4 a = texelFetch(uPts, ivec2(int(idx), k), 0);
    vec3 t = at(pidx, k) - at(nidx, k);
    if (dot(t, t) < 1e-6) t = vec3(0.0, 0.0, 1.0);
    vec3 side = normalize(cross(cameraPosition - a.xyz, t));
    float age = (clock - a.w) / C.y;
    float u = i / (n - 1.0);
    float w = max(C.x * (1.0 + u * 2.5), wMin * length(a.xyz - cameraPosition));
    float f = i < len ? max(0.0, 1.0 - max(age, u)) : 0.0;
    // Cut short, tapering out from uCut.x to uCut.y m behind the craft (the photo finish: slowed, the full ribbons hung
    // as kilometre-long bands — a weaving one's history a loop down a long lens, a plank across the line).
    f *= 1.0 - smoothstep(uCut.x, uCut.y, length(a.xyz - at(head, k)));
    vec3 p = a.xyz + side * (w * position.z);
    // Seen end-on from the chase camera a ribbon would cover the whole lower screen: it fades out close
    // to the eye and reads as a streak only further back. (An ORBIT race's rivals: from 300 m to 3 km — their
    // ribbons, wide to be seen from far off, swept the screen as green and white wedges at the launch.)
    vFade = f * smoothstep(C.z, C.w, length(p - cameraPosition));
    if (D.z > 0.0) vFade *= 1.0 - smoothstep(D.y, D.z, length(p - cameraPosition));
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
  }`
const frag = (additive: boolean) => /* glsl */ `
  varying float vFade; varying vec4 vCol;
  void main() {
    float f = vFade * vFade * vCol.a;
    ${additive ? 'gl_FragColor = vec4(vCol.rgb * f, 1.0);' : 'gl_FragColor = vec4(vCol.rgb, f);'}
  }`

/** One trail: a row of the set's texture. */
export class Trail {
  /** Intensity this frame (0 hides it). */
  strength = 1
  width = 0.6
  /** Near the eye it fades out: fully gone at `near[0]` m, whole from `near[1]`. */
  readonly near: [number, number] = [14, 70]
  /** Never narrower than this per metre away (0: no floor) — a ribbon still seen kilometres off. */
  minW = 0
  /** Far off it fades out too: whole to `far[0]` m, gone by `far[1]` (0: never). */
  readonly far: [number, number] = [0, 0]
  head = 0
  len = 0
  /** Its own clock: the sum of the steps it was pushed with (a point's age is the clock since it was laid). */
  clock = 0
  constructor(private readonly set: Trails, readonly k: number, readonly n: number, readonly color: THREE.Color, readonly additive: boolean, readonly maxAge: number) {}

  reset(): void { this.len = 0 }

  /** A new point at p. With `gap` (m): a point only every `gap` of travel — the newest rides along with the
   *  craft until then (an ORBIT race: 64 points a frame apart drew 5 km of a 9 km/s craft's trail; spaced, 14). */
  push(p: THREE.Vector3, dt: number, gap = 0): void {
    this.clock += dt
    const d = this.set.data
    if (gap > 0 && this.len > 1) {
      const q = (this.k * W + ((this.head - 1 + this.n) % this.n)) * 4
      const dx = p.x - d[q], dy = p.y - d[q + 1], dz = p.z - d[q + 2]
      if (dx * dx + dy * dy + dz * dz < gap * gap) {
        const o = (this.k * W + this.head) * 4
        d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = this.clock
        this.set.dirty = true
        return
      }
    }
    this.head = (this.head + 1) % this.n
    const o = (this.k * W + this.head) * 4
    d[o] = p.x; d[o + 1] = p.y; d[o + 2] = p.z; d[o + 3] = this.clock
    this.len = Math.min(this.n, this.len + 1)
    this.set.dirty = true
  }

  shift(dx: number, dz: number): void {
    const d = this.set.data
    for (let i = 0; i < this.n; i++) { const o = (this.k * W + i) * 4; d[o] += dx; d[o + 2] += dz }
    this.set.dirty = true
  }
}

/** Every trail: two meshes (additive; normal blend), one texture of their points. */
export class Trails {
  readonly group = new THREE.Group()
  /** (Trail writes its points here.) */
  readonly data: Float32Array
  dirty = true
  /** Every trail cut short: fading out between these distances behind its craft (m; far off: whole). */
  readonly cut = { value: new THREE.Vector2(1e9, 2e9) }
  private readonly tex: THREE.DataTexture
  private readonly list: Trail[] = []
  private readonly meshes: THREE.Mesh[]

  /** Room for `max` trails (one texture row each). */
  constructor(readonly max: number) {
    this.data = new Float32Array(W * max * 4)
    this.tex = new THREE.DataTexture(this.data, W, max, THREE.RGBAFormat, THREE.FloatType)
    this.tex.minFilter = this.tex.magFilter = THREE.NearestFilter
    this.tex.generateMipmaps = false
    this.tex.needsUpdate = true
    const uniforms = { uPts: { value: this.tex }, uCut: this.cut }
    this.meshes = [true, false].map((additive) => {
      const m = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide,
        blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
        uniforms, vertexShader: VERT, fragmentShader: frag(additive),
      }))
      m.frustumCulled = false
      m.renderOrder = 4
      this.group.add(m)
      return m
    })
  }

  /** A new trail of `n` points (≤ 64). */
  add(n: number, color: THREE.Color, additive: boolean, maxAge: number): Trail {
    if (n > MAXN || this.list.length >= this.max) throw new Error(`trails: ${n > MAXN ? `${n} points (max ${MAXN})` : `more than ${this.max}`}`)
    const t = new Trail(this, this.list.length, n, color, additive, maxAge)
    this.list.push(t)
    this.rebuild(additive)
    return t
  }

  /** A blend group's strip: each trail's points in pairs (the two sides), quads between neighbours. */
  private rebuild(additive: boolean): void {
    const pos: number[] = [], idx: number[] = []
    for (const t of this.list) {
      if (t.additive !== additive) continue
      const base = pos.length / 3
      for (let i = 0; i < t.n; i++) pos.push(t.k, i, 1, t.k, i, -1)
      for (let i = 0; i < t.n - 1; i++) { const a = base + i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) }
    }
    const mesh = this.meshes[additive ? 0 : 1]
    mesh.geometry.dispose()
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setIndex(idx)
    mesh.geometry = g
  }

  /** Once a frame, after the pushes: every trail's state into its row, and the texture up. */
  update(): void {
    const d = this.data
    for (const t of this.list) {
      const o = (t.k * W + MAXN) * 4
      d[o] = t.head; d[o + 1] = t.len; d[o + 2] = t.n; d[o + 3] = t.clock
      d[o + 4] = t.color.r; d[o + 5] = t.color.g; d[o + 6] = t.color.b; d[o + 7] = t.strength
      d[o + 8] = t.width; d[o + 9] = t.maxAge; d[o + 10] = t.near[0]; d[o + 11] = t.near[1]
      d[o + 12] = t.minW; d[o + 13] = t.far[0]; d[o + 14] = t.far[1]
    }
    this.tex.needsUpdate = true
    this.dirty = false
  }
}
