// Shockwaves: pooled expanding rings.
//   air    — a pale ring standing across the direction of travel (a Mach break, the afterburner
//            lighting): thin, bright-edged, gone in half a second; it rides with the craft's speed
//   ground — a flat ring on the sand, dust-coloured and wide (a crash, a hard landing, Mach 1 low down)
import * as THREE from 'three'
import { groundH } from './terrain'

const N = 16

interface Ring {
  on: boolean
  mesh: THREE.Mesh
  mat: THREE.ShaderMaterial
  t: number
  life: number
  r0: number
  r1: number
  vel: THREE.Vector3
  ground: boolean
}

const vert = 'varying vec2 vUv; varying vec3 vW; varying float vFace; void main(){ vUv = uv; vW = (modelMatrix * vec4(position, 1.0)).xyz; vFace = abs(dot(normalize(modelMatrix[3].xyz - cameraPosition), normalize(mat3(modelMatrix) * vec3(0.0, 0.0, 1.0)))); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'
const frag = /* glsl */ `
  uniform float uA; uniform vec3 uColor; uniform float uEdge; uniform vec2 uNear; uniform float uFloor; uniform float uFace; uniform float uViewK; varying float vFace; varying vec2 vUv; varying vec3 vW;
  void main() {
    // RingGeometry uv: radial from the inside (x) — a bright leading edge, a soft wake inside.
    float r = vUv.y;
    float edge = smoothstep(uEdge, 1.0, r) * (1.0 - smoothstep(0.96, 1.0, r));
    float wake = smoothstep(0.0, 1.0, r) * 0.25;
    // A ground ring fades where it is near the camera: seen from just above (a wreck carried on through its own
    // blast, the camera with it) its band filled the screen as a sheet of gold. The far side still reads as a ring.
    // (An air ring too, closer in: the camera trailing through one's plane swept its arc across the screen as a glass
    //  bubble — round 3's art critic, two worlds. The ring round the craft, metres further, still reads.)
    float near = smoothstep(uNear.x, uNear.y, distance(cameraPosition, vW));
    // An air ring dissolves into the ground where it meets it: cut off hard by the ground it stood on the track as a glass
    // half-dome ("what is the dome?" — both of the trailer's cold viewers; a "weird glass dome" — the user, on the menu).
    float floorFade = uFloor > -1e8 ? smoothstep(uFloor + 1.0, uFloor + 14.0, vW.y) : 1.0;
    // An air ring read face-on — from behind the craft, as the chase camera sees it; turned edge-on and cut by the floor, from
    // the side (a replay's, a cinematic camera's) it was a glass dome over the track — round 3's art critic, two worlds.
    // (By the line to its centre, not each pixel's: a ring 40 m across seen from 20 m behind meets the eye at its rim at 60°.)
    float face = mix(1.0, smoothstep(0.62, 0.9, vFace) * smoothstep(0.45, 0.8, uViewK), uFace);
    gl_FragColor = vec4(uColor * (edge + wake) * uA * near * floorFade * face, 1.0);
  }`

/** How nearly the camera looks along your travel (|camera's forward · yours|): a chase camera ~1, a side one ~0 — air rings
 *  read only from behind. (A ring falls behind as it spreads: from beside the craft, one 100 m back met the eye face-on
 *  and swept past as a wedge — round 6's art critic, two worlds' side views. main.ts sets it each frame.) */
export const SHOCK_VIEW = { value: 1 }
export class Shock {
  readonly group = new THREE.Group()
  private readonly rings: Ring[] = []
  private readonly q = new THREE.Quaternion()
  private readonly z = new THREE.Vector3(0, 0, 1)
  private readonly d = new THREE.Vector3()
  private tick = 0

  constructor() {
    for (let i = 0; i < N; i++) {
      const mat = new THREE.ShaderMaterial({
        transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
        uniforms: { uA: { value: 0 }, uColor: { value: new THREE.Color() }, uEdge: { value: 0.75 }, uNear: { value: new THREE.Vector2(4, 18) }, uFace: { value: 0 }, uViewK: SHOCK_VIEW, uFloor: { value: -1e9 } },
        vertexShader: vert, fragmentShader: frag,
      })
      const g = new THREE.RingGeometry(0.6, 1, 64, 1)
      // Map uv.y to "radius fraction" for the shader.
      const uv = g.attributes.uv as THREE.BufferAttribute
      const pos = g.attributes.position as THREE.BufferAttribute
      for (let k = 0; k < uv.count; k++) uv.setY(k, (Math.hypot(pos.getX(k), pos.getY(k)) - 0.6) / 0.4)
      const mesh = new THREE.Mesh(g, mat)
      mesh.visible = false
      mesh.frustumCulled = false
      mesh.renderOrder = 7
      this.group.add(mesh)
      this.rings.push({ on: false, mesh, mat, t: 0, life: 1, r0: 1, r1: 10, vel: new THREE.Vector3(), ground: false })
    }
  }

  private take(): Ring {
    let r = this.rings.find((q) => !q.on)
    if (!r) r = this.rings.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b))
    return r
  }

  /** A ring standing across `dir` at `at`, carried by `vel`. */
  air(at: THREE.Vector3, dir: THREE.Vector3, vel: THREE.Vector3, size: number, strength: number): void {
    const r = this.take()
    // (Flat again: a ring last laid over the ground kept that relief as a warp along its way.)
    if (r.ground) { const pos = r.mesh.geometry.attributes.position as THREE.BufferAttribute; for (let k = 0; k < pos.count; k++) pos.setZ(k, 0); pos.needsUpdate = true }
    r.on = true; r.t = 0; r.life = 0.55; r.r0 = 4 * size; r.r1 = 46 * size; r.ground = false // (46: at 70 it spread across the whole track — a dome over it — not a shock off the craft)
    r.vel.copy(vel).multiplyScalar(0.92)
    r.mesh.position.copy(at)
    this.d.copy(dir).normalize()
    r.mesh.quaternion.copy(this.q.setFromUnitVectors(this.z, this.d))
    // (A thin bright line and a faint wake — a ripple through the air, not a glass shell: 60% of what it was, the band a
    //  third narrower.)
    r.mat.uniforms.uColor.value.setRGB(1.6, 1.7, 1.9).multiplyScalar(strength * 0.6)
    r.mat.uniforms.uEdge.value = 0.87
    r.mat.uniforms.uNear.value.set(4, 18)
    r.mat.uniforms.uFace.value = 1
    r.mat.uniforms.uFloor.value = groundH(at.x, at.z)
    r.mesh.visible = true
  }

  /** A flat ring on the ground at (x, z). */
  ground(x: number, z: number, size: number, strength: number, hot = false): void {
    const r = this.take()
    r.on = true; r.t = 0; r.life = 0.9 + size * 0.15; r.r0 = 6; r.r1 = 90 * size; r.ground = true
    r.vel.set(0, 0, 0)
    r.mesh.position.set(x, groundH(x, z) + 1.2, z)
    r.mesh.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)
    if (hot) r.mat.uniforms.uColor.value.setRGB(3, 1.4, 0.5).multiplyScalar(strength)
    else r.mat.uniforms.uColor.value.setRGB(1.4, 0.95, 0.6).multiplyScalar(strength)
    r.mat.uniforms.uEdge.value = 0.55
    r.mat.uniforms.uNear.value.set(12, 70)
    r.mat.uniforms.uFace.value = 0
    r.mat.uniforms.uFloor.value = -1e9
    r.mesh.visible = true
  }

  update(dt: number): void {
    for (const r of this.rings) {
      if (!r.on) continue
      r.t += dt
      const u = r.t / r.life
      if (u >= 1) { r.on = false; r.mesh.visible = false; continue }
      // Fast out, easing: a blast, not a ripple.
      const e = 1 - (1 - u) * (1 - u) * (1 - u)
      r.mesh.scale.setScalar(r.r0 + (r.r1 - r.r0) * e)
      r.mesh.position.addScaledVector(r.vel, dt)
      r.mat.uniforms.uA.value = (1 - u) * (1 - u)
      // (Every other frame: 130 ground reads a ring.)
      if (r.ground && (this.tick++ & 1) === 0) this.conform(r)
    }
  }
  /** A ground ring laid over the ground under it, not flat at its centre's height: on dunes the ground came up through
   *  a flat one and cut it — a wedge out of a bright disc (the art critic's "Pac-Man"). */
  private conform(r: Ring): void {
    const g = r.mesh.geometry, pos = g.attributes.position as THREE.BufferAttribute, sc = r.mesh.scale.x, m = r.mesh.position
    for (let k = 0; k < pos.count; k++) {
      // (Laid flat by a −90° turn about x: local (x, y, z) is world (x, z, −y).)
      const lx = pos.getX(k), ly = pos.getY(k), wx = m.x + lx * sc, wz = m.z - ly * sc
      pos.setZ(k, (groundH(wx, wz) + 1.2 - m.y) / sc)
    }
    pos.needsUpdate = true
  }

  shift(dx: number, dz: number): void { for (const r of this.rings) { r.mesh.position.x += dx; r.mesh.position.z += dz } }
}
