// Puffs: big soft lit cloud-balls placed in 3D — what a living-world event's plume, storm cloud and dust wall are built
// of. Each is a camera-facing disc shaded as a sphere (its normal from where on the disc a pixel is, turned into the world:
// lit on the sun's side, dark beneath, a glow from below for fire), its edge eaten by noise so the outline billows; many
// at different depths give the parallax a single picture can't (the user, 2026-12-15, of the first plume and storm: "a
// very flat billboard… the sky is just a circle"). Drawn back to front (sorted each frame), faded near the lens.
import * as THREE from 'three'
import { SKY_GLSL, WORLD_FADE } from './terrain'

export interface PuffLook {
  /** The shadowed colour, the sunlit colour, the glow from below (fire), and how much of the world's haze it takes. */
  dark: THREE.Color; lit: THREE.Color; warm: THREE.Color; fog: number
  /** How soft its edge (0 crisp cauliflower, 1 a soft haze); and how hard the light turns from dark to lit (1 soft). */
  soft: number; contrast: number
  /** Where it's cut flat beneath (a storm's base), or none; how far out it starts fading as the lens nears (× its size). */
  floor?: number; near?: number
}

export class Puffs {
  readonly mesh: THREE.Mesh
  private A: Float32Array; private B: Float32Array; private aa: THREE.InstancedBufferAttribute; private ba: THREE.InstancedBufferAttribute
  // CPU side, before sorting: x y z size | alpha shade warm seed
  private P: Float32Array; private K: Float32Array; private n = 0
  private order: number[] = []; private dist: Float32Array
  readonly u: { uDark: { value: THREE.Color }; uLit: { value: THREE.Color }; uWarm: { value: THREE.Color }; uFlash: { value: THREE.Vector4 }; uT: { value: number }; uFog: { value: number }; uSoft: { value: number }; uCon: { value: number }; uFloor: { value: number }; uNear: { value: number } }
  constructor(private max: number) {
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.A = new Float32Array(max * 4); this.B = new Float32Array(max * 4); this.P = new Float32Array(max * 4); this.K = new Float32Array(max * 4); this.dist = new Float32Array(max)
    this.aa = new THREE.InstancedBufferAttribute(this.A, 4).setUsage(THREE.DynamicDrawUsage); this.ba = new THREE.InstancedBufferAttribute(this.B, 4).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('aP', this.aa); g.setAttribute('aK', this.ba)
    this.u = { uDark: { value: new THREE.Color() }, uLit: { value: new THREE.Color() }, uWarm: { value: new THREE.Color() }, uFlash: { value: new THREE.Vector4(0, -1e9, 0, 0) }, uT: { value: 0 }, uFog: { value: 0.4 }, uSoft: { value: 0.5 }, uCon: { value: 0.5 }, uFloor: { value: -1e9 }, uNear: { value: 1 } }
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...WORLD_FADE, ...this.u },
      vertexShader: /* glsl */ `attribute vec4 aP; attribute vec4 aK; uniform float uNear; varying vec2 vQ; varying vec4 vK; varying vec3 vW; varying vec3 vWp; varying float vNear;
        void main(){ vQ = position.xy; vK = aK; vW = aP.xyz;
          vec4 mv = viewMatrix * vec4(aP.xyz, 1.0); float depth = -mv.z;
          // (Faded as the lens comes into it: flown through, a cloud is not a wall of grey on the screen — nor one giant circle.)
          vNear = smoothstep(0.55 * uNear, 1.6 * uNear, depth / aP.w);
          // Where this corner is in the world (the camera's right and up): for the flat floor.
          vec3 cr = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cu = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vWp = aP.xyz + (cr * position.x + cu * position.y) * aP.w;
          mv.xy += position.xy * aP.w; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: /* glsl */ `${SKY_GLSL}
        uniform vec3 uDark, uLit, uWarm; uniform vec4 uFlash; uniform float uT, uFog, uSoft, uCon, uFloor;
        varying vec2 vQ; varying vec4 vK; varying vec3 vW; varying vec3 vWp; varying float vNear;
        float pH(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float pN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(pH(i), pH(i + vec2(1.0, 0.0)), f.x), mix(pH(i + vec2(0.0, 1.0)), pH(i + vec2(1.0, 1.0)), f.x), f.y); }
        void main(){
          float r2 = dot(vQ, vQ); if (r2 > 1.0) discard;
          vec2 s = vQ * 2.3 + vK.w * 31.7 + vec2(uT * 0.015, -uT * 0.02);
          float n = pN(s) * 0.55 + pN(s * 2.1 + 3.7) * 0.3 + pN(s * 4.3 - 1.3) * 0.15;
          // Its edge eaten by the noise: a billowing outline, not a disc.
          float r = sqrt(r2), e0 = mix(0.62 + 0.26 * n, 0.42 + 0.38 * n, uSoft), e1 = mix(0.8 + 0.16 * n, 0.98, uSoft);
          float a = (1.0 - smoothstep(e0, e1, r)) * vK.x * vNear;
          // Cut flat beneath (a storm's base: round puffs gave it a round bottom — a fair-weather cloud).
          // (A puff with warm < 0 hangs below it — the base's lobes and scud.)
          if (vK.z > -0.5) a *= smoothstep(uFloor - 20.0, uFloor + 140.0, vWp.y + (n - 0.5) * 120.0);
          if (a < 0.004) discard;
          // Shaded as a ball: its normal from where on the disc, into the world.
          vec3 nv = vec3(vQ, sqrt(max(0.0, 1.0 - r2)));
          vec3 nw = normalize(transpose(mat3(viewMatrix)) * nv);
          float lit = clamp(dot(nw, SUN_DIR) * 0.6 + 0.4, 0.0, 1.0);
          float lk = mix(smoothstep(0.2, 0.75, lit), lit * lit, uCon);
          vec3 col = mix(uDark, uLit, lk) * vK.y * (0.82 + 0.36 * n);
          // A brighter rim where the sun grazes its edge.
          col += uLit * vK.y * 0.35 * pow(r, 4.0) * smoothstep(0.55, 0.95, lit);
          // A glow from below (fire, lava): on the undersides.
          col += uWarm * max(vK.z, 0.0) * (0.55 + 0.45 * n) * clamp(0.6 - nw.y * 0.6, 0.0, 1.0);
          // A flash (lightning) lighting the nearby ones from inside.
          col += vec3(0.85, 0.88, 1.0) * uFlash.w * exp(-distance(vW, uFlash.xyz) / 2600.0) * (0.4 + 0.6 * n);
          gl_FragColor = vec4(mix(col, applyFog(col, vW), uFog), a);
        }` })
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.visible = false
  }
  look(l: PuffLook): void { this.u.uDark.value.copy(l.dark); this.u.uLit.value.copy(l.lit); this.u.uWarm.value.copy(l.warm); this.u.uFog.value = l.fog; this.u.uSoft.value = l.soft; this.u.uCon.value = l.contrast; this.u.uFloor.value = l.floor ?? -1e9; this.u.uNear.value = l.near ?? 1 }
  begin(): void { this.n = 0 }
  add(x: number, y: number, z: number, size: number, alpha: number, shade = 1, warm = 0, seed = 0): void {
    if (this.n >= this.max || alpha <= 0.003) return
    const o = this.n++ * 4
    this.P[o] = x; this.P[o + 1] = y; this.P[o + 2] = z; this.P[o + 3] = size
    this.K[o] = alpha; this.K[o + 1] = shade; this.K[o + 2] = warm; this.K[o + 3] = seed
  }
  /** Sorted back to front from `cam`, uploaded. */
  end(cam: THREE.Vector3): void {
    const n = this.n, P = this.P, D = this.dist, ord = this.order
    ord.length = n
    for (let i = 0; i < n; i++) { const o = i * 4, dx = P[o] - cam.x, dy = P[o + 1] - cam.y, dz = P[o + 2] - cam.z; D[i] = dx * dx + dy * dy + dz * dz; ord[i] = i }
    ord.sort((a, b) => D[b] - D[a])
    for (let j = 0; j < n; j++) { const i = ord[j] * 4, o = j * 4; for (let k = 0; k < 4; k++) { this.A[o + k] = P[i + k]; this.B[o + k] = this.K[i + k] } }
    const g = this.mesh.geometry as THREE.InstancedBufferGeometry
    g.instanceCount = n; this.mesh.visible = n > 0
    if (n) { this.aa.clearUpdateRanges(); this.aa.addUpdateRange(0, n * 4); this.aa.needsUpdate = true; this.ba.clearUpdateRanges(); this.ba.addUpdateRange(0, n * 4); this.ba.needsUpdate = true }
  }
  hide(): void { this.n = 0; this.mesh.visible = false; (this.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = 0 }
}
