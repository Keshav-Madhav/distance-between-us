// ORBIT: a moon's ground in relief, close in. The system's full-screen pass draws every moon as a perfect sphere with its
// craters shaded on (src/system.ts, src/moons.ts moonFace) — from far off that is all there is to see, but skimming one
// 2 km up the horizon was a ruler-straight line and the craters decals on a plain (the user: "the moon surface is flat").
// Within ~150 km of a moon's ground this mesh is drawn in the main scene over it: a ring grid round the point under the
// camera, out past the horizon, each vertex raised or lowered by the moon's relief (MOON_H_GLSL — the same craters the
// shading draws, as heights), and shaded with moonFace itself, so it is the same ground the pass draws, only with shape:
// crater rims stand on the horizon, bowls open beneath you, the near ground moves against the far. Its edge lies on the
// sphere (no relief there), where the pass's own picture carries on.
import * as THREE from 'three'
import { MOON_GLSL, MOON_H_GLSL, MOON_LAYERS_U, type MoonDef } from './moons'
import { FBMT_GLSL, NOISE_TEX } from './shaders'

/** Craters' cells up to this size (m) stand at their full depth; bigger ones shallower in proportion (a basin's floor
 *  isn't 30 km down). The game's: rims a few km tall, so the horizon has mountains on it. */
export const MOON_RELIEF_CELL = 60000
/** The grid: rings from RHO0 out to 1 (× the patch's reach), spaced in a geometric run; SEG round. */
const RINGS = 150, SEG = 128, RHO0 = 1 / 9000
/** Each ring's distance (fraction of the reach): RHO0 · g^k, with the last ring at 1. */
const G = Math.pow(1 / RHO0, 1 / (RINGS - 1))

export class MoonPatch {
  readonly mesh: THREE.Mesh
  readonly mat: THREE.ShaderMaterial
  constructor(low: boolean) {
    const rings = low ? 96 : RINGS, seg = low ? 80 : SEG
    const g = Math.pow(1 / RHO0, 1 / (rings - 1))
    // Vertices: (ρ as a fraction of the reach, angle) — the centre, then ring by ring.
    const pos = new Float32Array((1 + rings * seg) * 3)
    pos[0] = 0; pos[1] = 0; pos[2] = 0
    for (let k = 0; k < rings; k++) {
      const rho = RHO0 * Math.pow(g, k)
      for (let j = 0; j < seg; j++) {
        const i = 1 + k * seg + j, a = (j / seg) * Math.PI * 2
        pos[i * 3] = rho; pos[i * 3 + 1] = a; pos[i * 3 + 2] = (g - 1) // (the ring spacing's ratio: the vertex spacing ≈ ρ · this)
      }
    }
    const idx: number[] = []
    for (let j = 0; j < seg; j++) idx.push(0, 1 + j, 1 + ((j + 1) % seg))
    for (let k = 0; k < rings - 1; k++) for (let j = 0; j < seg; j++) {
      const a = 1 + k * seg + j, b = 1 + k * seg + ((j + 1) % seg), c = a + seg, d = b + seg
      idx.push(a, c, b, b, c, d)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    geo.setIndex(idx)
    this.mat = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: {
        ...MOON_LAYERS_U,
        tNoise: { value: NOISE_TEX },
        uNad: { value: new THREE.Vector3() }, // the point on the sphere under the camera (scene, m)
        uN0: { value: new THREE.Vector3(0, 1, 0) }, uT1: { value: new THREE.Vector3(1, 0, 0) }, uT2: { value: new THREE.Vector3(0, 0, 1) },
        uR: { value: 1e6 }, uReach: { value: 1e5 }, uAmp: { value: 0 }, uRelief: { value: 0.006 },
        uMoK: { value: new THREE.Vector4() }, uMoC1: { value: new THREE.Vector3() }, uMoC2: { value: new THREE.Vector3() },
        uSun: { value: new THREE.Vector3(0, 1, 0) }, uPxA: { value: 0.001 }, uDbg: { value: 0 },
      },
      vertexShader: /* glsl */ `
        ${FBMT_GLSL}
        // (moonFace comes along with the helpers the relief needs, and isn't called here: fwidth has no meaning in a vertex.)
        #define fwidth(x) (0.0 * (x))
        ${MOON_GLSL}
        #undef fwidth
        ${MOON_H_GLSL}
        uniform vec3 uNad, uN0, uT1, uT2;
        uniform float uR, uReach, uAmp, uRelief;
        uniform vec4 uMoK;
        varying vec3 vN;
        varying vec3 vW;
        varying float vH;
        void main() {
          float rho = position.x * uReach, ang = position.y;
          // On the sphere: arc ρ from the point under you, toward the angle's way (no subtraction of two radii — a
          // centimetre's precision where the ground is under you).
          float th = rho / uR, st = sin(th), hv = sin(th * 0.5);
          vec3 tw = uT1 * cos(ang) + uT2 * sin(ang);
          vec3 n = normalize(uN0 * cos(th) + tw * st);
          // The relief: each scale where it spans several of the grid's cells; none at the patch's edge.
          float spc = max(position.x * position.z, 1.0 / 9000.0) * uReach / uR;
          float edge = 1.0 - smoothstep(0.7, 0.95, position.x);
          float h = moonHeight(n, uMoK, spc, uRelief) * uR * uAmp * edge;
          vec3 off = tw * (st * uR) - uN0 * (2.0 * hv * hv * uR) + n * h;
          vN = n; vH = h;
          vW = uNad + off;
          gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        ${FBMT_GLSL}
        ${MOON_GLSL}
        uniform vec4 uMoK;
        uniform vec3 uMoC1, uMoC2, uSun;
        uniform float uR, uPxA, uDbg;
        varying vec3 vN;
        varying vec3 vW;
        varying float vH;
        void main() {
          // (Tests: the relief itself, metres — tools read it back to check the game's own copy of the ground.)
          if (uDbg > 0.5) { gl_FragColor = vec4(vH, 0.0, 0.0, 1.0); return; }
          vec3 n = normalize(vN);
          vec3 v = cameraPosition - vW;
          float dist = length(v);
          vec3 V = v / dist;
          // What a pixel spans of the ground (radii), as the pass reckons it — the same face, the same fades.
          float fp = dist * uPxA / uR / max(dot(n, V), 0.03);
          gl_FragColor = vec4(moonFace(n, uSun, uMoK, uMoC1, uMoC2, fp, V), 1.0);
        }`,
    })
    this.mesh = new THREE.Mesh(geo, this.mat)
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }
  /** Each frame: the moon (its centre relative to the camera, m — doubles), the camera (scene), the star's way, how much
   *  relief (0 … 1: faded in from 150 km down), one pixel's angle. Off when amp is 0. */
  update(m: MoonDef, rel: THREE.Vector3, cam: THREE.Vector3, sun: THREE.Vector3, amp: number, pxA: number): void {
    this.mesh.visible = amp > 0
    if (!this.mesh.visible) return
    const u = this.mat.uniforms
    // The point under the camera, on the sphere: camera − (rel + n0 · R) … rel is centre − camera.
    const d = rel.length()
    const n0 = (u.uN0.value as THREE.Vector3).copy(rel).multiplyScalar(-1 / d)
    const alt = d - m.r
    ;(u.uNad.value as THREE.Vector3).copy(cam).addScaledVector(n0, -alt)
    // A frame on the ground fixed to the moon's own axes (the grid turns only as you move over it).
    const t1 = (u.uT1.value as THREE.Vector3).crossVectors(n0, Math.abs(n0.y) < 0.9 ? _Y : _X).normalize()
    ;(u.uT2.value as THREE.Vector3).crossVectors(t1, n0)
    u.uR.value = m.r
    // Out past the horizon (from the camera's height), at least 60 km, at most ~a third of the way round.
    const hz = Math.sqrt(Math.max(0, 2 * m.r * alt + alt * alt))
    u.uReach.value = Math.min(m.r * 1.2, Math.max(6e4, hz * 1.7 + 3e4))
    u.uAmp.value = amp
    u.uRelief.value = MOON_RELIEF_CELL / m.r
    ;(u.uMoK.value as THREE.Vector4).set(m.kind, m.seed, 0, 0)
    ;(u.uMoC1.value as THREE.Vector3).set(...m.c1)
    ;(u.uMoC2.value as THREE.Vector3).set(...m.c2)
    ;(u.uSun.value as THREE.Vector3).copy(sun)
    u.uPxA.value = pxA
  }
  /** How far out the grid reaches (m), and the angle (rad, from the centre) inside which it covers the sphere. */
  get reach(): number { return this.mat.uniforms.uReach.value as number }
}
const _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0)
void G
