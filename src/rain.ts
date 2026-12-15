// THUNDERHEAD's rain (docs/THUNDERHEAD.md): streaks in a box that travels with the camera, each drawn out along the
// rain's motion relative to you — a slant at a crawl, long lines raking past at Mach. Faint between the flashes (the
// headlights catch the near ones), and in a flash the whole downpour stands out at once.
import * as THREE from 'three'
import { MOUND_U } from './terrain'

const BOX = new THREE.Vector3(90, 60, 90)

export class Rain {
  readonly mesh: THREE.Mesh
  private readonly u: { uCam: { value: THREE.Vector3 }; uVel: { value: THREE.Vector3 }; uTime: { value: number }; uBox: { value: THREE.Vector3 }; uFlash: { value: number }; uBase: { value: number }; uBeam: { value: number }; uWide: { value: number }; uMaxLen: { value: number }; uNearK: { value: number } }

  constructor(scene: THREE.Scene, count: number) {
    // Each streak a quad: (offset in the box, which end, which side) — the shader does the rest.
    const off = new Float32Array(count * 4 * 3), end = new Float32Array(count * 4 * 2), idx: number[] = []
    let s = 12345
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
    for (let i = 0; i < count; i++) {
      const ox = rnd() * BOX.x, oy = rnd() * BOX.y, oz = rnd() * BOX.z
      for (let k = 0; k < 4; k++) {
        off.set([ox, oy, oz], (i * 4 + k) * 3)
        end.set([k < 2 ? 0 : 1, k % 2 === 0 ? -1 : 1], (i * 4 + k) * 2)
      }
      const b = i * 4
      idx.push(b, b + 1, b + 2, b + 2, b + 1, b + 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(off, 3))
    g.setAttribute('aEnd', new THREE.BufferAttribute(end, 2))
    g.setIndex(idx)
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9)
    this.u = { uCam: { value: new THREE.Vector3() }, uVel: { value: new THREE.Vector3() }, uTime: { value: 0 }, uBox: { value: BOX.clone() }, uFlash: MOUND_U.uFlash, uBase: { value: 0.012 }, uBeam: { value: 0 }, uWide: { value: 1 }, uMaxLen: { value: 9 }, uNearK: { value: 0.03 } }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.u,
      vertexShader: /* glsl */ `
        attribute vec2 aEnd;
        uniform vec3 uCam, uVel, uBox;
        uniform float uTime;
        uniform float uBeam;
        uniform float uWide;
        uniform float uMaxLen;
        varying float vA;
        varying float vNear;
        varying float vBeam;
        void main() {
          // The rain falls at 9 m/s with a gusting wind; what you see is that minus your own motion.
          vec3 fall = vec3(3.0 + 2.0 * sin(uTime * 0.7), -9.0, 1.5);
          vec3 rel = fall - uVel;
          // Where this drop is: its place in a box that wraps round the camera, drifting with the rain itself.
          vec3 p = mod(position + fall * uTime * 6.0 - uCam, uBox) - uBox * 0.5 + uCam;
          // Drawn out along its motion over ~1/40 s (capped: at Mach 7 they'd be kilometres long), and a little wider
          // far off so they don't shimmer into nothing.
          float len = min(length(rel) * 0.02, uMaxLen) + 0.5;
          vec3 dir = normalize(rel);
          vec3 a = p + dir * len * aEnd.x;
          vec3 view = normalize(a - cameraPosition);
          vec3 side = normalize(cross(dir, view)) * (0.014 + 0.0006 * length(a - cameraPosition)) * uWide;
          a += side * aEnd.y;
          vNear = 1.0 - smoothstep(10.0, 45.0, length(p - uCam));
          // In your headlights: ahead of the camera, in a narrow cone, near (THUNDERHEAD — the drops glinting in the beam).
          vec3 fw = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
          vec3 dp = p - uCam;
          vBeam = uBeam * smoothstep(0.9, 0.985, dot(normalize(dp), fw)) * (1.0 - smoothstep(20.0, 80.0, length(dp)));
          // Thinner toward the box's edges (no hard wall of rain where it wraps).
          vec3 e = abs(p - uCam) / (uBox * 0.5);
          vA = (1.0 - smoothstep(0.65, 1.0, max(max(e.x, e.y), e.z))) * (0.35 + 0.65 * aEnd.x);
          gl_Position = projectionMatrix * viewMatrix * vec4(a, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform float uFlash;
        uniform float uBase;
        uniform float uNearK;
        varying float vA;
        varying float vNear;
        varying float vBeam;
        void main() {
          // Barely there in the dark (the nearest catch your own lights), the downpour shown in a flash — a texture over the
          // scene, never a curtain (at 0.9 a flash at Mach 7 drew warp-speed lines over the whole frame).
          float k = uBase + uNearK * vNear + 0.2 * min(uFlash, 1.2) + 0.35 * vBeam;
          gl_FragColor = vec4(vec3(0.55, 0.62, 0.72) * k * vA, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    })
    this.total = count
    this.mesh = new THREE.Mesh(g, mat)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 4
    scene.add(this.mesh)
  }

  private readonly total: number = 0
  /** How bright a streak is with no flash and nothing near (THUNDERHEAD's night: barely; FLASH FLOOD's day: more). */
  setBase(k: number): void { this.u.uBase.value = k }
  /** Lit by a flash other than THUNDERHEAD's (an event's strikes): its own value from here on. */
  ownFlash(): { value: number } { const f = { value: 0 }; this.u.uFlash = f; (this.mesh.material as THREE.ShaderMaterial).uniforms.uFlash = f; return f }
  /** The streaks' width (×): FLASH FLOOD's downpour heavier than the storm's rain. */
  setWide(k: number): void { this.u.uWide.value = k }
  /** How much the rain in your headlights' cone shows (THUNDERHEAD's night: 1). */
  setBeam(k: number): void { this.u.uBeam.value = k }
  /** Its streaks' longest (m) and the near ones' brightness — FLASH FLOOD shorter and fainter: 9 m streaks crossing the
   *  frame read as the speed lines every course has (the art critic, round 2). */
  setLen(maxLen: number, nearK: number): void { this.u.uMaxLen.value = maxLen; this.u.uNearK.value = nearK }
  /** How many streaks to draw (LOW draws fewer). */
  setCount(n: number): void { this.mesh.geometry.setDrawRange(0, Math.min(n, this.total) * 6) }

  update(cam: THREE.Vector3, vel: THREE.Vector3, time: number): void {
    this.u.uCam.value.copy(cam)
    this.u.uVel.value.copy(vel)
    this.u.uTime.value = time
  }
}
