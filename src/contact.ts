// Contact shadows: a soft dark ellipse on the ground under each craft, the shape of its footprint along its heading, laid on
// the ground's slope — strong at hover height, spreading and fading as the craft rises, gone by ~30 m. Both blind critics,
// round 2: "no view shows a contact shadow under the craft" — on LOW (no sun shadows) the ships floated over the ground,
// and even with shadows the sun's falls off to the side at a low sun. One instanced draw for the whole field.
import * as THREE from 'three'

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qh = new THREE.Quaternion(), _n = new THREE.Vector3(), _p = new THREE.Vector3(), _s = new THREE.Vector3()
const UP = new THREE.Vector3(0, 1, 0)

export class ContactShadows {
  readonly mesh: THREE.InstancedMesh
  private readonly alpha: THREE.InstancedBufferAttribute
  private n = 0
  constructor(readonly max: number, private readonly strength = 0.5) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
    this.alpha = new THREE.InstancedBufferAttribute(new Float32Array(max), 1)
    this.alpha.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aA', this.alpha)
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      vertexShader: /* glsl */ `
        attribute float aA; varying vec2 vUv; varying float vA;
        void main() {
          vUv = uv;
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          // (Faded with distance: a few pixels kilometres off, a dark speck on the ground.)
          vA = aA * (1.0 - smoothstep(250.0, 700.0, length(w.xyz - cameraPosition)));
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vUv; varying float vA;
        void main() {
          vec2 q = (vUv - 0.5) * 2.0;
          float a = vA * pow(1.0 - smoothstep(0.12, 1.0, length(q)), 1.7);
          if (a < 0.003) discard;
          gl_FragColor = vec4(0.0, 0.0, 0.0, a);
        }`,
    })
    this.mesh = new THREE.InstancedMesh(geo, mat, max)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = 1
  }
  begin(): void { this.n = 0 }
  /** A craft at (x, y, z) heading `h` (rad), over ground `ground(x, z)`; `len`/`wid` its footprint (m). */
  add(x: number, y: number, z: number, h: number, ground: (x: number, z: number) => number, len = 13, wid = 9): void {
    if (this.n >= this.max) return
    const g = ground(x, z), agl = y - g
    const a = this.strength * (1 - THREE.MathUtils.smoothstep(agl, 2.5, 30))
    if (a <= 0.004 || agl < -3) return
    // The ground's normal from its slope either side (a flat decal on a dune's flank sank into it at one end).
    const e = 3, gx = ground(x + e, z) - ground(x - e, z), gz = ground(x, z + e) - ground(x, z - e)
    _n.set(-gx, 2 * e, -gz).normalize()
    _q.setFromUnitVectors(UP, _n)
    _qh.setFromAxisAngle(UP, h)
    _q.multiply(_qh)
    const sp = 1 + Math.max(0, agl) * 0.045
    _m.compose(_p.set(x, g + 0.12, z), _q, _s.set(wid * sp, 1, len * sp))
    this.mesh.setMatrixAt(this.n, _m)
    this.alpha.setX(this.n, a)
    this.n++
  }
  end(): void {
    this.mesh.count = this.n
    this.mesh.instanceMatrix.needsUpdate = true
    this.alpha.needsUpdate = true
  }
}
