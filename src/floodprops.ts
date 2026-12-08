// FLASH FLOOD: what the water rises against (the art critic: painted on the ground, the flood had no parallax and
// nothing went under). Dead stumps and drowned snags along the valley's banks — out past the field's widest swing
// (~500 m), so never in its way — each darkened where it has been wet and ringed with foam where the water stands
// now; and drift logs on the low ground that float up as the river comes over them. Decoration: nothing solid.
import * as THREE from 'three'
import type { Course } from './course'
import { rng } from './forest'
import { groundH, MOUND_U, SKY_GLSL, TERRAIN_GLSL, WORLD_FADE } from './terrain'

/** A stump or snag: a tapering trunk, broken off; a few stubs of branch on the taller ones. Foot at y 0. */
function snagGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = []
  const t = new THREE.CylinderGeometry(0.55, 1, 1, 7, 4)
  t.translate(0, 0.5, 0)
  parts.push(t)
  for (const [y, a, l] of [[0.62, 0.6, 0.32], [0.78, 2.6, 0.26], [0.9, 4.3, 0.2]] as const) {
    const b = new THREE.CylinderGeometry(0.12, 0.22, l, 5)
    b.translate(0, l / 2, 0); b.rotateZ(1.0); b.rotateY(a); b.translate(0, y, 0)
    parts.push(b)
  }
  const pos: number[] = [], nrm: number[] = []
  for (const g of parts) {
    const n = g.index ? g.toNonIndexed() : g
    n.computeVertexNormals()
    pos.push(...(n.attributes.position.array as Float32Array)); nrm.push(...(n.attributes.normal.array as Float32Array))
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3))
  return g
}

/** A log lying along x, 1 long, radius 1 (scaled per instance). */
function logGeometry(): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(1, 0.85, 1, 7, 1).toNonIndexed()
  g.rotateZ(Math.PI / 2)
  g.computeVertexNormals()
  return g
}

function material(log: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    // (The terrain's shared uniforms — its height, the flood's clock — and the fog's.)
    uniforms: { ...MOUND_U, ...WORLD_FADE, uTime: { value: 0 } },
    vertexShader: /* glsl */ `
      ${TERRAIN_GLSL}
      uniform float uTime;
      varying vec3 vW;
      varying vec3 vN;
      void main() {
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        ${log ? `
        // A log: lies on the ground, or floats at the water where the water is over it, bobbing a little.
        vec3 o = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        float lv = floodLevelG(o.z), g = groundH(o.xz);
        float lift = max(0.0, lv - g) > 0.15 ? lv - g - 0.25 + 0.15 * sin(uTime * 1.3 + o.x * 0.1) : 0.0;
        w.y += lift;` : ''}
        vW = w.xyz;
        vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      ${TERRAIN_GLSL}
      ${SKY_GLSL}
      varying vec3 vW;
      varying vec3 vN;
      void main() {
        vec3 n = normalize(vN);
        // Grey, dead wood; dark and soaked below the waterline and a band above it (where it has been); foam round it
        // where it stands in the water now.
        vec3 c = vec3(0.2, 0.18, 0.15) * (0.8 + 0.3 * fract(sin(dot(floor(vW.xz * 0.5), vec2(12.9, 78.2))) * 437.5));
        float lv = floodLevelG(vW.z);
        float wetUp = smoothstep(0.0, 1.6, vW.y - lv);
        c *= mix(0.45, 1.0, wetUp);
        float wetHere = step(groundH(vW.xz), lv - 0.05);
        float collar = (1.0 - smoothstep(0.0, 0.35, abs(vW.y - lv - 0.1))) * wetHere;
        float lit = 0.32 + 0.68 * max(dot(n, SUN_DIR), 0.0);
        vec3 col = c * lit * mix(0.35, 1.0, DAYK);
        col = mix(col, vec3(0.62, 0.59, 0.5) * mix(0.3, 1.0, DAYK), collar * 0.8);
        gl_FragColor = vec4(applyFog(col, vW), 1.0);
      }`,
  })
}

export class FloodProps {
  private readonly mats: THREE.ShaderMaterial[] = []
  constructor(scene: THREE.Scene, c: Course, seed: number) {
    const r = rng(seed * 31 + 7)
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), p = new THREE.Vector3(), s = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    const at = (i: number, lat: number): [number, number] => { const [tx, tz] = c.tangent(i); return [c.px[i] + tz * lat, c.pz[i] - tx * lat] }
    const snags: THREE.Matrix4[] = [], logs: THREE.Matrix4[] = []
    // (Every 300–900 m along the course, one bank or the other: 560–610 m out, on the floor's lowest margin — the low
    //  bank's go under first; the high bank's stay dry.)
    for (let i = c.startI + 20; i < c.finishI; i += Math.round((300 + r() * 600) / 40)) {
      const sd = r() < 0.5 ? -1 : 1, lat = sd * (560 + r() * 50)
      const [x, z] = at(i, lat)
      const tall = r() < 0.3, h = tall ? 18 + r() * 14 : 4 + r() * 7, rad = tall ? 1.4 + r() * 0.8 : 1.2 + r() * 1.4
      p.set(x, groundH(x, z) - 0.4, z); q.setFromAxisAngle(up, r() * 6.28); s.set(rad, h, rad)
      snags.push(m.compose(p, q, s).clone())
    }
    // Drift logs: 380–560 m out (past the field's lanes), lying across the flow; they float as the water reaches them.
    for (let i = c.startI + 40; i < c.finishI; i += Math.round((500 + r() * 900) / 40)) {
      const sd = r() < 0.5 ? -1 : 1, lat = sd * (400 + r() * 150)
      const [x, z] = at(i, lat)
      const L = 5 + r() * 7, rad = 0.4 + r() * 0.4
      p.set(x, groundH(x, z) + rad * 0.6, z); q.setFromAxisAngle(up, r() * 6.28); s.set(L, rad, rad)
      logs.push(m.compose(p, q, s).clone())
    }
    for (const [geo, list, log] of [[snagGeometry(), snags, false], [logGeometry(), logs, true]] as const) {
      const mat = material(log)
      const im = new THREE.InstancedMesh(geo, mat, list.length)
      list.forEach((M, k) => im.setMatrixAt(k, M))
      im.frustumCulled = false
      scene.add(im)
      this.mats.push(mat)
    }
  }
  update(time: number): void { for (const m of this.mats) m.uniforms.uTime.value = time }
}
