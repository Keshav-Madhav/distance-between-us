// ORBIT's space dust: motes in a box round the camera, fixed in space (so they stream past the way you move, with
// parallax), each drawn as a streak along your motion — short drifting sparks at a ship's speeds, long lines under
// cruise. The one thing near you out there: without it a million km/s looked exactly like sitting still, and nothing
// gave the far bodies their distance. Their apparent speed is capped (a mote can't cross the box in under a frame).
import * as THREE from 'three'

/** The box (m) and how many motes; the fastest they visibly stream (m/s). */
const S = 260, N = 700, VCAP = 900

export class SpaceDust {
  readonly mesh: THREE.LineSegments
  private readonly mat: THREE.ShaderMaterial
  /** How far the dust has streamed (m, kept within the box). */
  private readonly travel = new THREE.Vector3()
  private readonly dir = new THREE.Vector3()
  private glow = 0
  constructor() {
    const off = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2), seed = new Float32Array(N * 2)
    for (let i = 0; i < N; i++) {
      const x = Math.random() * S, y = Math.random() * S, z = Math.random() * S, s = Math.random()
      for (let k = 0; k < 2; k++) { off.set([x, y, z], (i * 2 + k) * 3); end[i * 2 + k] = k; seed[i * 2 + k] = s }
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(off, 3))
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 1))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    this.mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTravel: { value: new THREE.Vector3() }, uStreak: { value: new THREE.Vector3() }, uCam: { value: new THREE.Vector3() }, uGlow: { value: 0 } },
      vertexShader: /* glsl */ `
        uniform vec3 uTravel, uStreak, uCam;
        attribute float aEnd, aSeed;
        varying float vA;
        const float S = ${S.toFixed(1)};
        void main() {
          vec3 rel = mod(position - uTravel, S) - 0.5 * S;
          // (Fade at the box's edge, where motes wrap, and close in, where one would streak across the whole view.)
          float r = length(rel);
          vA = (1.0 - smoothstep(0.32 * S, 0.5 * S, r)) * smoothstep(4.0, 18.0, r) * (0.35 + 0.65 * aSeed) * (1.0 - 0.85 * aEnd);
          vec3 p = rel - uStreak * aEnd * (0.6 + 0.8 * aSeed);
          gl_Position = projectionMatrix * viewMatrix * vec4(uCam + p, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uGlow;
        varying float vA;
        void main() { gl_FragColor = vec4(vec3(0.62, 0.72, 0.9) * vA * uGlow, 1.0); }`,
    })
    this.mesh = new THREE.LineSegments(g, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  /** Each frame: real dt, the ship's velocity in the system (m/s), the camera (world). */
  update(dt: number, vel: THREE.Vector3, cam: THREE.Vector3, on: boolean): void {
    this.mesh.visible = on
    if (!on) return
    const speed = vel.length()
    if (speed > 1) this.dir.copy(vel).divideScalar(speed)
    // Streams past at the ship's speed, up to VCAP; the streaks lengthen with it (by orders of magnitude under cruise).
    // (Past VCAP the stream keeps quickening, by orders of magnitude — held at VCAP, 3 km/s, 334 km/s and a tenth of
    //  light speed streamed past alike: the critics.)
    const decades = Math.log10(Math.max(1, speed / VCAP))
    this.travel.addScaledVector(this.dir, Math.min(speed, VCAP * (1 + decades * 1.2)) * dt)
    this.travel.set(((this.travel.x % S) + S) % S, ((this.travel.y % S) + S) % S, ((this.travel.z % S) + S) % S)
    // (Sparks a few metres long at a ship's speeds — at Mach 3 they were already warp lines — long lines only under cruise.)
    // (Over the whole range, VCAP to a tenth of light speed — 4.5 decades — so each one looks longer than the last.)
    const len = THREE.MathUtils.clamp(Math.min(speed, VCAP) * 0.008 + Math.pow(Math.min(1, decades / 4.52), 1.3) * 0.42 * S, 0.3, 0.42 * S)
    const u = this.mat.uniforms
    u.uTravel.value.copy(this.travel)
    u.uStreak.value.copy(this.dir).multiplyScalar(len)
    u.uCam.value.copy(cam)
    // Faint at rest, brighter moving, brightest under cruise; eased.
    const want = 0.3 + 0.35 * THREE.MathUtils.smoothstep(speed, 50, 900) + 0.2 * THREE.MathUtils.smoothstep(Math.log10(Math.max(speed, 1)), 4.5, 7)
    this.glow += (want - this.glow) * Math.min(1, dt * 3)
    u.uGlow.value = this.glow
  }
}
