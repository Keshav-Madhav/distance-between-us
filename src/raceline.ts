// RACING LINE (settings, off by default): the fastest line found for this course (tools/rollout.mjs, then
// tools/raceline.mjs → public/lines/<course>.json), laid on the ground ahead of you like a racing game's
// line, coloured by what the fastest run was doing there: blue burner, green throttle, yellow lift,
// red brake, violet airborne (its shadow on the ground). It shows the next ~5 km and fades either end.
// An air race's line (tools/airrogue.mjs MODE=ideal, `air: 1`): a wider ribbon at the line's own height, turned to face the
// eye about its own direction (level across, it was edge-on whenever you flew at its height — most of the low course),
// shown ~28 km ahead — at Mach 10–25 the ground line's 5 km was gone in a fraction of a second.
import * as THREE from 'three'
import { groundH } from './terrain'

const COLS = [0xff4a3d, 0xffd23a, 0x3ee07a, 0x3aa0ff].map((c) => new THREE.Color(c)), AIR = new THREE.Color(0xc58bff)
const HALF = 15, STEP_M = 8, LIFT = 1.5
const AHEAD = 120, BEHIND = 3 // course indices (40 m each): ~4.8 km ahead, 120 m behind
const AIR_HALF = 45, AIR_STEP = 60, AIR_AHEAD = 700

export class RaceLine {
  readonly mesh: THREE.Mesh
  private mat: THREE.ShaderMaterial
  private id = ''
  private want = ''
  /** The fastest time the line was driven in (null: the driver's own line, not optimised). */
  time: number | null = null

  constructor() {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uCur: { value: 0 }, uT: { value: 0 }, uAhead: { value: AHEAD }, uAir: { value: 0 }, uFaint: { value: 0 }, uFaintC: { value: new THREE.Color(0.45, 0.9, 1.0) } },
      vertexShader: /* glsl */ `
        attribute vec3 col; attribute float ci; attribute float side; attribute vec3 tng;
        uniform float uAir;
        varying vec3 vCol; varying float vCi; varying float vSide; varying float vEye;
        void main() {
          vCol = col; vCi = ci; vSide = side;
          vec3 p = position;
          vEye = length((modelMatrix * vec4(p, 1.0)).xyz - cameraPosition);
          // (Air: the centreline, widened across its direction as seen from the eye.)
          // (A constant ~5 px on screen, 1.5–45 m: at a fixed 45 m it fanned into searchlight beams near and a picket fence low
          //  down — the art critic, round 3b.)
          if (uAir > 0.5) { vec3 w = (modelMatrix * vec4(p, 1.0)).xyz; vec3 sd = normalize(cross(tng, normalize(w - cameraPosition)) + vec3(1e-5)); p += sd * side * clamp(length(w - cameraPosition) * 0.004, 1.5, ${AIR_HALF.toFixed(1)}); }
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uCur; uniform float uT; uniform float uAhead;
        varying vec3 vCol; varying float vCi; varying float vSide; varying float vEye;
        uniform float uAir; uniform float uFaint; uniform vec3 uFaintC;
        void main() {
          float d = vCi - uCur;
          // LINE AHEAD (the default, 2026-12-26 — the user's pick after both blind critics found the course unreadable): the
          // same line, faint — its middle strip only (±4 m), one colour, soft pulses running forward along it — out of nothing
          // ~40 m ahead (nothing under you) and gone into the haze past ~2.5 km, converging on the gates. (Dashes from 300 m out, as
          // first tried, were invisible: from the chase camera ground 650 m off is seen at half a degree, a 50 m dash one
          // pixel tall. A continuous line converging reads, as CINDER's edge lines do.)
          if (uFaint > 0.5) {
            // (Wider, stronger, nearer — "I don't see the line ahead at all", the user, 2026-12-26: a ±4 m strip at 0.7 was lost
            //  in the speed blur and, in YAKOU, among the cyan neon.)
            float pulse = 0.75 + 0.25 * sin(vCi * 0.9 - uT * 4.0);
            // (Narrow near, its full width far off — where it's needed: full width from ~20 m it lay beside the craft as a
            //  wide cyan slab, round 4's art critic; far off at full width it reads, the user.)
            float wk = mix(0.12, 0.5, smoothstep(40.0, 450.0, vEye));
            float k = smoothstep(30.0, 120.0, vEye) * (1.0 - smoothstep(2200.0, 4000.0, vEye)) * (1.0 - smoothstep(wk * 0.6, wk, abs(vSide)));
            float fa = pulse * k * 0.9;
            if (fa < 0.01) discard;
            gl_FragColor = vec4(uFaintC * 1.6, fa);
            return;
          }
          float a = smoothstep(${(-BEHIND).toFixed(1)}, 1.0, d) * (1.0 - smoothstep(uAhead * 0.55, uAhead, d));
          // Soft edges across, and chevrons running along it (every 40 m, drifting forward).
          float edge = 1.0 - smoothstep(0.55, 1.0, abs(vSide));
          float chev = fract(vCi - abs(vSide) * 0.12 - uT * 0.6);
          float stripe = 0.55 + 0.45 * smoothstep(0.0, 0.08, chev) * (1.0 - smoothstep(0.42, 0.5, chev));
          a *= edge * stripe * 0.85;
          // (Air: faded within ~1 km of the eye — the line where you are is hundreds of metres off you, and that near stretch
          //  swept across the screen as a huge band.)
          if (uAir > 0.5) a *= smoothstep(150.0, 600.0, vEye);
          if (a < 0.01) discard;
          gl_FragColor = vec4(vCol * 1.25, a);
        }`,
      // (Both faces: turned to the eye, the air's ribbon came out wound backwards and was culled.)
      transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    })
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), this.mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 2
    this.mesh.visible = false
  }

  /** The line for this course (fetched once per course; nothing is drawn if it has none). */
  load(id: string): void {
    if (id === this.id || id === this.want) return
    this.want = id
    this.mesh.visible = false
    void fetch(`${import.meta.env.BASE_URL}lines/${id}.json`).then((r) => (r.ok ? r.json() : null)).then((j: { time: number | null; s: number[]; air?: number } | null) => {
      if (this.want !== id) return
      this.id = id; this.want = ''
      this.mesh.geometry.dispose()
      this.mesh.geometry = j ? this.build(j.s, !!j.air) : new THREE.BufferGeometry()
      this.mat.uniforms.uAhead.value = j?.air ? AIR_AHEAD : AHEAD
      this.mat.uniforms.uAir.value = j?.air ? 1 : 0
      this.time = j?.time ?? null
    }).catch(() => { if (this.want === id) { this.id = id; this.want = '' } })
  }

  /** Samples (x, ground y, z, action, air, course index) → a ribbon draped on the ground every 8 m (an air race's: at the
   *  samples' height, every 60 m). */
  private build(s: number[], air = false): THREE.BufferGeometry {
    const half = air ? AIR_HALF : HALF, stepM = air ? AIR_STEP : STEP_M
    const N = 6, n = s.length / N
    const pos: number[] = [], col: number[] = [], ci: number[] = [], side: number[] = [], idx: number[] = [], tng: number[] = []
    let v = 0, fresh = true
    for (let k = 0; k < n - 1; k++) {
      const a = k * N, b = a + N
      const ax = s[a], az = s[a + 2], bx = s[b], bz = s[b + 2]
      const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz)
      if (len < 0.5 || len > 2000) { if (len > 2000) fresh = true; continue } // (a respawn: no ribbon across it)
      const nx = -dz / len, nz = dx / len, c = s[b + 4] ? AIR : COLS[s[b + 3]]
      const m = Math.max(1, Math.ceil(len / stepM))
      for (let j = fresh ? 0 : 1; j <= m; j++) {
        const u = j / m, x = ax + dx * u, z = az + dz * u, i = s[a + 5] + (s[b + 5] - s[a + 5]) * u, y = s[a + 1] + (s[b + 1] - s[a + 1]) * u
        const dy = s[b + 1] - s[a + 1], tl = Math.hypot(dx, dy, dz) || 1
        for (const sd of [-1, 1]) {
          // (Air: both edges on the centreline — the shader widens it to face the eye.)
          const px = air ? x : x + nx * half * sd, pz = air ? z : z + nz * half * sd
          pos.push(px, air ? y : groundH(px, pz) + LIFT, pz); col.push(c.r, c.g, c.b); ci.push(i); side.push(sd); tng.push(dx / tl, dy / tl, dz / tl)
        }
        if (j > 0) { const p = v - 2; idx.push(p, p + 1, v, p + 1, v + 1, v) }
        v += 2
      }
      fresh = false
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('col', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('ci', new THREE.Float32BufferAttribute(ci, 1))
    g.setAttribute('side', new THREE.Float32BufferAttribute(side, 1))
    g.setAttribute('tng', new THREE.Float32BufferAttribute(tng, 3))
    g.setIndex(idx)
    return g
  }

  /** Each frame: shown (racing, switched on, this course has a line) at the player's place on the course. (`low`: an air
   *  race low down — ~12 km ahead, not 28: at a grazing view 28 km compressed into a fence.) */
  /** LINE AHEAD: drawn faint (see the shader), in a world's colour; else the full racing line. */
  setFaint(on: boolean, col?: THREE.Color): void { this.mat.uniforms.uFaint.value = on ? 1 : 0; if (col) this.mat.uniforms.uFaintC.value.copy(col) }
  update(on: boolean, courseIdx: number, t: number, low = false): void {
    if (this.mat.uniforms.uAir.value > 0.5) this.mat.uniforms.uAhead.value = low ? 300 : AIR_AHEAD
    this.mesh.visible = on && this.id !== '' && this.want === '' && !!this.mesh.geometry.index
    this.mat.uniforms.uCur.value = courseIdx
    this.mat.uniforms.uT.value = t
  }
}
