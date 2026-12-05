// ORBIT's comet: an icy nucleus on a long ellipse through the system — in past CINDER, out past POLAR SHELF — with
// a green coma, a straight blue ion tail streaming straight away from the star and a broad, curved dust tail lagging
// behind it; both grow and brighten as it falls toward the star. Entering ORBIT it is always inbound (a few minutes
// from its pass round the star). Near it you ride along in its frame (src/main.ts), so you can chase it down and fly
// in its tails at ordinary speeds. Drawn in ORBIT's one full-screen pass (src/system.ts) as glowing tubes: for each
// pixel, the nearest the ray comes to each tail's axis.
import * as THREE from 'three'

/** The orbit (m, s of game time): perihelion, aphelion, its plane's tilt and turn, the perihelion's place in it, the
 *  period, and where it starts (mean anomaly, rad: −0.32 is 5 million km out, its tails already long, ~2 min before
 *  its pass round the star — it began 9.7 million km out, a faint smudge). */
const Q_PERI = 2.4e9, Q_APH = 1.6e10, TILT = 0.38, NODE = 2.2, ARGP = 0.9, PERIOD = 2400, M0 = -0.32
const A = (Q_PERI + Q_APH) / 2, E = (Q_APH - Q_PERI) / (Q_APH + Q_PERI), N = (2 * Math.PI) / PERIOD
/** The orbit's plane: in-plane x (toward perihelion), y. */
const PX = new THREE.Vector3(), PY = new THREE.Vector3()
{
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(TILT, NODE, 0, 'YXZ'))
  PX.set(Math.cos(ARGP), 0, Math.sin(ARGP)).applyQuaternion(q)
  PY.set(-Math.sin(ARGP), 0, Math.cos(ARGP)).applyQuaternion(q)
}

export class Comet {
  /** The nucleus (m) and its velocity (m/s). */
  readonly pos = new THREE.Vector3()
  readonly vel = new THREE.Vector3()
  /** Its motion over the last update (m): what riding along with it carries you by. */
  readonly delta = new THREE.Vector3()
  /** How active (1 at its pass round the star, ~0.06 out at the far end): its tails' length and light. */
  act = 0
  /** The tails (m): the ion tail's length; the dust tail's two control points beyond the nucleus. */
  ionLen = 0
  readonly ionDir = new THREE.Vector3()
  readonly dust1 = new THREE.Vector3()
  readonly dust2 = new THREE.Vector3()
  /** The coma's radius (m). */
  coma = 0
  /** A sphere round all of its light (m): pixels whose rays miss it skip the comet (most of the sky, most of the time:
   *  without it every pixel paid ~2 ms on LOW). */
  readonly bound = new THREE.Vector3()
  boundR = 0
  private readonly last = new THREE.Vector3()
  private started = false
  constructor() { this.at(0) }
  /** Its state at game time t (s since ORBIT began). */
  at(t: number): void {
    const M = M0 + N * t
    // Kepler: Ea − e sin Ea = M (Newton, from M).
    let Ea = M
    for (let i = 0; i < 8; i++) Ea -= (Ea - E * Math.sin(Ea) - M) / (1 - E * Math.cos(Ea))
    const b = A * Math.sqrt(1 - E * E), c = Math.cos(Ea), s = Math.sin(Ea), dE = N / (1 - E * c)
    this.last.copy(this.pos)
    this.pos.copy(PX).multiplyScalar(A * (c - E)).addScaledVector(PY, b * s)
    this.vel.copy(PX).multiplyScalar(-A * s * dE).addScaledVector(PY, b * c * dE)
    if (this.started) this.delta.subVectors(this.pos, this.last); else { this.delta.set(0, 0, 0); this.started = true }
    const r = this.pos.length()
    this.act = Math.min(1, Math.pow(Q_PERI / r, 1.5))
    // The ion tail straight away from the star; the dust tail bending back along the way it came.
    this.ionDir.copy(this.pos).normalize()
    this.ionLen = Math.max(1.5e9, 2.5e10 * this.act)
    // (Module temps, not clones: this runs every step.)
    const dl = this.ionLen * 0.6, v = _f.copy(this.vel).normalize()
    this.dust1.copy(this.pos).addScaledVector(this.ionDir, dl * 0.5)
    this.dust2.copy(this.pos).addScaledVector(_d.copy(this.ionDir).multiplyScalar(0.85).addScaledVector(v, -0.5).normalize(), dl)
    this.coma = 8e7 * (0.5 + this.act)
    const tip = _e.copy(this.pos).addScaledVector(this.ionDir, this.ionLen)
    this.bound.copy(this.pos).add(tip).add(this.dust2).divideScalar(3)
    this.boundR = Math.max(this.bound.distanceTo(this.pos), this.bound.distanceTo(tip), this.bound.distanceTo(this.dust2)) + 4 * 1.4e9 + 6 * this.coma
  }
  /** How deep in its tails a point is (0 … 1): the eye adapts to their light (src/main.ts). */
  depth(p: THREE.Vector3): number {
    const rel = _d.subVectors(p, this.pos)
    const si = THREE.MathUtils.clamp(rel.dot(this.ionDir), 0, this.ionLen), fi = si / this.ionLen
    const di = _e.copy(rel).addScaledVector(this.ionDir, -si).length(), sgi = THREE.MathUtils.lerp(1.5e8, 7e8, fi)
    const ion = Math.exp(-(di * di) / (2 * sgi * sgi)) * Math.pow(1 - fi, 1.4) * Math.pow(this.act, 0.4)
    _f.subVectors(this.dust2, this.pos); const dl = _f.length(); _f.divideScalar(dl)
    const sd = THREE.MathUtils.clamp(rel.dot(_f), 0, dl), fd = sd / dl
    const dd = _e.copy(rel).addScaledVector(_f, -sd).length(), sgd = THREE.MathUtils.lerp(2.5e8, 1.4e9, fd)
    const dust = Math.exp(-(dd * dd) / (2 * sgd * sgd)) * Math.pow(1 - fd, 1.2) * Math.pow(this.act, 0.5)
    return Math.min(1, ion + dust * 0.6)
  }
  /** Restart it at the start of its loop (entering ORBIT). */
  reset(): void { this.started = false; this.at(0) }
}

const _d = new THREE.Vector3(), _e = new THREE.Vector3(), _f = new THREE.Vector3()
/** GLSL uniforms for it, relative to the camera (km), set each frame by src/system.ts. */
export const COMET_U = {
  uCo: { value: new THREE.Vector4() }, // nucleus (km, relative), activity
  uCoIon: { value: new THREE.Vector4() }, // ion tail: direction, length (km)
  uCoD1: { value: new THREE.Vector3() }, // dust tail's control points (km, relative)
  uCoD2: { value: new THREE.Vector3() },
  uCoR: { value: 0 }, // coma radius (km)
  uCoB: { value: new THREE.Vector4() }, // bounding sphere (km, relative), radius
}
/** GLSL: cometLight(d, best, pxa) — the comet's light along a ray (from the camera along d), in front of whatever the
 *  ray hits at distance best (km; 1e30 = nothing); pxa is one pixel's angle (taken outside any branch). Needs fbmT,
 *  uTime. */
export const COMET_GLSL = /* glsl */ `
        uniform vec4 uCo, uCoIon;
        uniform vec3 uCoD1, uCoD2;
        uniform float uCoR;
        uniform vec4 uCoB;
        // The nearest the ray (t ≥ 0) comes to the segment a + u s (s in [0, L]): (distance, s, t, the sine between them).
        // (Where that is behind you, or the ray runs nearly along the axis — the nearest point is then ill-defined, and
        //  it took the nucleus behind you: a dark hole down the middle of the tail — it is where you are along it.)
        vec4 co_line(vec3 d, vec3 a, vec3 u, float L) {
          float b = dot(d, u), den = max(1.0 - b * b, 1e-6), da = dot(d, a), ua = dot(u, a);
          float s = clamp((b * da - ua) / den, 0.0, L);
          float t = dot(a + u * s, d);
          float sc = clamp(-ua, 0.0, L), k = t < 0.0 ? 0.0 : smoothstep(0.05, 0.4, sqrt(den));
          s = mix(sc, s, k); t = max(t, 0.0) * k;
          return vec4(length(d * t - a - u * s), s, t, sqrt(den));
        }
        // A glowing tube's column along the ray: the more nearly the ray runs along it, the more of it you look
        // through (capped low: looking along a tail from afar, or down it from inside, it whited out the screen).
        float co_tube(vec4 r, float sig) { return exp(-r.x * r.x / (2.0 * sig * sig)) * min(1.0 / max(r.w, 1e-3), 3.0); }
        vec3 cometLight(vec3 d, float best, float pxa) {
          // (Rays that miss its bounding sphere: nothing to add.)
          float bb = dot(uCoB.xyz, d);
          if (dot(uCoB.xyz, uCoB.xyz) > uCoB.w * uCoB.w && (bb < 0.0 || dot(uCoB.xyz, uCoB.xyz) - bb * bb > uCoB.w * uCoB.w)) return vec3(0.0);
          float act = uCo.w;
          vec3 a = uCo.xyz, col = vec3(0.0);
          // The ion tail: blue, straight, streaming in rays that run outward.
          vec4 ri = co_line(d, a, uCoIon.xyz, uCoIon.w);
          float fi = ri.y / uCoIon.w, si = mix(1.5e5, 7e5, fi);
          if (ri.x < 4.0 * si && ri.z < best) {
            vec3 u = uCoIon.xyz, e1 = normalize(cross(u, abs(u.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), e2 = cross(u, e1);
            // Which ray you see: round the axis where this ray crosses it, from outside; from inside, the way you
            // look (the rays then run together to the point ahead, with no seam where the two meet).
            vec3 o = d * ri.z - a - u * ri.y;
            float sc = clamp(-dot(u, a), 0.0, uCoIon.w), inside = 1.0 - smoothstep(1.0, 2.5, length(a + u * sc) / mix(1.5e5, 7e5, sc / uCoIon.w));
            vec2 ang = normalize(mix(normalize(vec2(dot(o, e1), dot(o, e2)) + 1e-9), normalize(vec2(dot(d, e1), dot(d, e2)) + 1e-9), inside) + 1e-9);
            // (Many fine rays: from inside, looking down it, they run together to a point ahead — a few broad ones were a
            //  flat blue fog.)
            float str = fbmT(ang * 5.0 + vec2(fi * 9.0 - uTime * 0.03, 0.0)) * 0.6 + fbmT(ang * 14.0 + vec2(fi * 23.0 - uTime * 0.05, 3.0)) * 0.4;
            float k = co_tube(ri, si) * pow(1.0 - fi, 1.4) * smoothstep(0.0, 0.015, fi) * (0.05 + 3.0 * str * str * str * str);
            // (Brighter seen from outside: from millions of km its rays average out, and it was a faint smudge.)
            col += vec3(0.15, 0.42, 1.0) * k * 0.9 * pow(act, 0.4) * mix(2.4, 1.0, inside);
          }
          // The dust tail: warm white, broad, fanning out along a curve (four straight pieces).
          float dk = 0.0;
          vec3 p0 = a;
          for (int i = 1; i <= 4; i++) {
            float f = float(i) / 4.0;
            vec3 p1 = mix(mix(a, uCoD1, f), mix(uCoD1, uCoD2, f), f);
            vec3 seg = p1 - p0; float L = length(seg);
            vec4 rd = co_line(d, p0, seg / L, L);
            float fg = (float(i - 1) + rd.y / L) / 4.0, sd = mix(2.5e5, 1.4e6, fg);
            if (rd.x < 4.0 * sd && rd.z < best) dk = max(dk, co_tube(rd, sd) * pow(1.0 - fg, 1.2) * smoothstep(0.0, 0.02, fg));
            p0 = p1;
          }
          col += vec3(1.0, 0.84, 0.6) * dk * 0.34 * pow(act, 0.5);
          // The coma: green (its carbon glows that colour), with a white-hot heart round the nucleus.
          float tN = max(dot(a, d), 0.0);
          if (tN < best) {
            float bN = length(d * tN - a);
            // (A soft ball that falls away fast past its radius: an exponential's long tail filled the view with green.)
            float x = bN / uCoR;
            col += vec3(0.3, 1.0, 0.5) * 0.22 * (0.4 + 0.6 * act) / pow(1.0 + x * x, 1.5);
            col += vec3(1.0, 1.0, 0.95) * 1.6 / (1.0 + pow(bN / (uCoR * 0.03), 2.0));
            // Its head as a point of light at any distance (a planet does as much; from afar the coma was smaller than
            // a pixel).
            float angN = bN / max(tN, 1.0);
            col += vec3(0.8, 1.0, 0.85) * exp(-pow(angN / (1.6 * pxa), 2.0)) * (0.8 + 0.8 * act);
          }
          return col;
        }
`
