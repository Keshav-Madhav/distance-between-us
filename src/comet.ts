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
        // (LOW — PLANET_LOW — draws fewer streamers and dust pieces: the comet filling the view cost LOW ~7% more with the
        //  streamers in.)
        #ifdef PLANET_LOW
        #define CO_STR 9
        #define CO_DUST 4
        #else
        #define CO_STR 20
        #define CO_DUST 6
        #endif
        // The nearest the ray (t ≥ 0) comes to the segment a + u s (s in [0, L]): (distance, s, t, the sine between them).
        // The two lines' nearest points when they lie on both; else the nearest of the edges' — the segment's two ends, and
        // the ray's start (the camera) — so the distance is continuous everywhere. (A clamp, then a switch where the
        // nearest point fell behind the camera, jumped: a hard rim round the dust tail seen from beside its axis.) Looking
        // almost straight along the axis the nearest point is ill-defined, and it takes the axis' point beside you —
        // where you are along it.
        vec4 co_line(vec3 d, vec3 a, vec3 u, float L) {
          float b = dot(d, u), den = max(1.0 - b * b, 1e-6), da = dot(d, a), ua = dot(u, a);
          float sc = clamp(-ua, 0.0, L), par = smoothstep(0.02, 0.15, sqrt(den));
          float s = (b * da - ua) / den, t = da + b * s;
          // (The distance always the true nearest; only the place along the tail — its width, its fade — eased to the
          //  camera's own place when the ray runs along it: easing the point itself made the distance jump at the edges.)
          if (t >= 0.0 && s >= 0.0 && s <= L) return vec4(length(d * t - a - u * s), mix(sc, s, par), t, sqrt(den));
          // The edges: the near end, the far end, the camera.
          vec3 pL = a + u * L;
          float t0 = max(da, 0.0), tL = max(dot(d, pL), 0.0);
          float e0 = length(d * t0 - a), eL = length(d * tL - pL), eC = length(a + u * sc);
          vec4 r = e0 < eL ? vec4(e0, 0.0, t0, 0.0) : vec4(eL, L, tL, 0.0);
          if (eC < r.x) r = vec4(eC, sc, 0.0, 0.0);
          r.y = mix(sc, r.y, par); r.w = sqrt(den);
          return r;
        }
        // A glowing tube's column along the ray: the more nearly the ray runs along it, the more of it you look
        // through (capped low: looking along a tail from afar, or down it from inside, it whited out the screen).
        // (A soft cap — min(1/sin, 3) put a kink round the cone where it bit, and the eye made it a hard rim round the dust
        //  tail seen from near its axis.)
        float co_tube(vec4 r, float sig) { return exp(-r.x * r.x / (2.0 * sig * sig)) * inversesqrt(r.w * r.w + 0.25); }
        vec3 cometLight(vec3 d, float best, float pxa) {
          // (Rays that miss its bounding sphere: nothing to add.)
          float bb = dot(uCoB.xyz, d);
          if (dot(uCoB.xyz, uCoB.xyz) > uCoB.w * uCoB.w && (bb < 0.0 || dot(uCoB.xyz, uCoB.xyz) - bb * bb > uCoB.w * uCoB.w)) return vec3(0.0);
          float act = uCo.w;
          vec3 a = uCo.xyz, col = vec3(0.0);
          // The ion tail: blue, straight, a soft glow threaded with thin streamers running out along it.
          vec4 ri = co_line(d, a, uCoIon.xyz, uCoIon.w);
          float fi = ri.y / uCoIon.w, si = mix(1.5e5, 7e5, fi);
          if (ri.x < 5.0 * si && ri.z < best) {
            vec3 u = uCoIon.xyz, e1 = normalize(cross(u, abs(u.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0))), e2 = cross(u, e1);
            // Streamers: lines along the tail at fixed places in its cross-section (a sunflower of them, in units of its
            // width there). Every line parallel to the axis that this ray can meet lies in the plane through the eye and
            // the axis' direction: in the cross-section that plane is the 2D line from the eye's place E along the ray's
            // way w — so a streamer shows where it lies near that line. From far off that is the ray's signed offset from
            // the axis (one smooth number across the tail); from inside, the way you look round the axis (they run
            // together to the point ahead). (It took the angle round the axis of the nearest point: from outside that
            // flips across the axis — a seam down the middle — and barely changes across the tail, so the noise it read
            // was magnified past the texture's sub-texel steps: a stair-stepped, banded edge. The user: "the tail is
            // weird".)
            // (Lines along the axis run on forever: they start at the nucleus — faded in over the first ~1.5 widths from where
            //  this ray passes the axis, its unclamped place along it. They ran on through the head and out the sunward side.)
            float bu = dot(d, u), denu = max(1.0 - bu * bu, 1e-6), ua0 = dot(u, a);
            float sun0 = mix(-ua0, (bu * dot(d, a) - ua0) / denu, smoothstep(0.02, 0.15, sqrt(denu)));
            float start = smoothstep(-0.2 * 1.5e5, 1.6 * 1.5e5, sun0);
            vec2 E = -vec2(dot(a, e1), dot(a, e2)), w2 = vec2(dot(d, e1), dot(d, e2));
            float wl = max(length(w2), 1e-4);
            vec2 w = w2 / wl;
            float off = E.x * w.y - E.y * w.x, along = dot(E, w);
            // (A streamer's own width, at least a pixel where it is: thinner ones fade, so far off they don't shimmer.)
            float rs = si * 0.018, pxW = pxa * max(ri.z, 1.0) * 0.8;
            float wd = max(rs, pxW);
            float str = 0.0;
            vec2 dir = vec2(1.0, 0.0);
            // (The golden angle's turn, a constant: no sin per streamer.)
            const mat2 GOLD = mat2(-0.7374, 0.6755, -0.6755, -0.7374);
            // Each brightens and fades along its length in knots that run outward — a smoothed triangle wave of its own
            // pitch and phase (a texture read each was ~0.3 ms of a frame with the tail in view).
            float run = fi * 6.0 - uTime * 0.03;
            for (int k = 0; k < CO_STR; k++) {
              float fk = float(k);
              float rad = sqrt((fk + 0.5) / float(CO_STR)) * 1.7;
              vec2 c = dir * rad * si;
              dir = GOLD * dir;
              // (Widths of their own, 0.6–2.5×, the wide ones fainter; dimmer toward the tail's edge: a gas, not wire.)
              float wk = 0.6 + 1.9 * fract(fk * 0.7548), wdk = max(rs * wk, pxW);
              float dl = (c.x * w.y - c.y * w.x) - off;
              if (dl * dl > 16.0 * wdk * wdk) continue;
              // (In front of you only: from inside, the ones behind don't show ahead. And one close by — seen wide, a
              //  degree or more — fades to the glow: from inside the tail they were searchlight beams.)
              float tc = dot(c, w) - along;
              float tf = smoothstep(-wdk, wdk, tc) / (1.0 + 160.0 * wdk * wl / max(tc, wdk));
              float kn = abs(fract(run * (0.7 + fract(fk * 0.618) * 0.9) + fk * 0.37) * 2.0 - 1.0);
              kn = kn * kn * (3.0 - 2.0 * kn);
              str += exp(-dl * dl / (2.0 * wdk * wdk)) * tf * (0.3 + 1.1 * kn) * (rs * wk / wdk) * inversesqrt(wk) * (1.0 - 0.17 * rad * rad);
            }
            float k = co_tube(ri, si) * pow(1.0 - fi, 1.4) * smoothstep(0.0, 0.015, fi + 0.004) * (0.3 + 1.7 * str * start * (20.0 / float(CO_STR)));
            col += vec3(0.15, 0.42, 1.0) * k * 0.9 * pow(act, 0.4);
          }
          // The dust tail: warm white, broad, fanning out along a curve (six straight pieces — at four each bend showed as a
          // crease; LOW keeps four).
          float dk = 0.0;
          vec3 p0 = a;
          for (int i = 1; i <= CO_DUST; i++) {
            float f = float(i) / float(CO_DUST);
            vec3 p1 = mix(mix(a, uCoD1, f), mix(uCoD1, uCoD2, f), f);
            vec3 seg = p1 - p0; float L = length(seg);
            vec4 rd = co_line(d, p0, seg / L, L);
            float fg = (float(i - 1) + rd.y / L) / float(CO_DUST), sd = mix(2.5e5, 1.4e6, fg);
            if (rd.x < 5.0 * sd && rd.z < best) dk = max(dk, co_tube(rd, sd) * pow(1.0 - fg, 1.2) * smoothstep(0.0, 0.05, fg + 0.008));
            p0 = p1;
          }
          col += vec3(1.0, 0.84, 0.6) * dk * 0.34 * pow(act, 0.5);
          // The coma: green (its carbon glows that colour), with a white-hot heart round the nucleus.
          float tN = max(dot(a, d), 0.0);
          if (tN < best) {
            float bN = length(d * tN - a);
            // (A soft ball that falls away fast past its radius: an exponential's long tail filled the view with green.)
            float x = bN / uCoR;
            // (Fuller: the head a soft green ball the tails stream out of — the tails' start read as a hard cut beside it.)
            col += vec3(0.3, 1.0, 0.5) * 0.3 * (0.4 + 0.6 * act) / pow(1.0 + x * x * 0.6, 1.5);
            col += vec3(1.0, 1.0, 0.95) * 1.6 / (1.0 + pow(bN / (uCoR * 0.03), 2.0));
            // Its head as a point of light at any distance (a planet does as much; from afar the coma was smaller than
            // a pixel).
            float angN = bN / max(tN, 1.0);
            col += vec3(0.8, 1.0, 0.85) * exp(-pow(angN / (1.6 * pxa), 2.0)) * (0.8 + 0.8 * act);
          }
          return col;
        }
`
