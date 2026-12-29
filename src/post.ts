// Post: scene (HDR, multisampled) → bloom (half res) → one final pass that does the speed:
// radial motion blur that leaves the centre sharp, chromatic fringing at the edges, speed streaks,
// tunnel-vision vignette, the Mach 6 white-out, damage flash, heat haze, ACES, a hot desert grade,
// grain. One full-screen read for all of it.
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FullScreenQuad, Pass } from 'three/addons/postprocessing/Pass.js'
import { CFG } from './config'
import { NOISE_TEX } from './shaders'
import { BIOME, BLACKI, EMBER_COOL, STORM } from './terrain'

/** A grade per world: shadow tint, highlight tint, saturation, black lift. */
const GRADE = BIOME === 'ice'
  ? { sh: 'vec3(0.9, 0.95, 1.08)', hi: 'vec3(1.02, 0.98, 1.04)', sat: '1.15', lift: '0.0' }
  : BIOME === 'jungle'
    // MONSOON: deep, cool, a touch of green in the shadows, muted, the blacks lifted by the mist.
    // (A little less muted and lifted: it read as mud — the world critic; still dark and misty.)
    ? { sh: 'vec3(0.86, 1.0, 0.95)', hi: 'vec3(0.97, 1.03, 0.94)', sat: '0.97', lift: '0.008' }
  : BIOME === 'forest'
    ? { sh: 'vec3(0.9, 0.98, 1.06)', hi: 'vec3(1.05, 1.02, 0.93)', sat: '1.1', lift: '0.0' }
  : BIOME === 'city'
    // YAKOU: neon at night — saturated, the shadows violet, the blacks kept black.
    ? { sh: 'vec3(0.95, 0.88, 1.1)', hi: 'vec3(1.04, 0.98, 1.02)', sat: '1.22', lift: '0.0' }
  : BIOME === 'lava' && EMBER_COOL
    // (CINDER's dusk: the highlights only a little warmer, less saturated — the warm gain and 1.2× saturation took the blue out
    //  of every lit face, the cliffs (120, 48, 8), the basalt maroon: the blind palette critic. The lava and the sun's warmth
    //  are the light's own now.)
    ? { sh: 'vec3(0.92, 0.9, 1.0)', hi: 'vec3(1.05, 0.98, 0.92)', sat: '1.08', lift: '0.0' }
  : BIOME === 'lava'
    // (Blacks black, the shadows less blue: the lava's glow stands out of real dark.)
    ? { sh: 'vec3(0.9, 0.86, 0.93)', hi: 'vec3(1.12, 0.95, 0.8)', sat: '1.2', lift: '0.0' }
    : { sh: 'vec3(0.92, 0.98, 1.1)', hi: 'vec3(1.05, 1.0, 0.94)', sat: '1.12', lift: '0.0' }

/** The light shafts' mask threshold (linear luminance after exposure), per world. */
const RAYS_THR: [number, number] = BIOME === 'forest' ? [0.06, 0.5] : BIOME === 'jungle' ? [0.08, 0.6] : BIOME === 'ice' ? [0.2, 1.0] : BIOME === 'lava' ? [0.25, 1.2] : [0.35, 1.4]
const FINAL = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uSpeed: { value: 0 },
    uBlur: { value: 0 },
    uAberr: { value: 0 },
    uStreak: { value: 0 },
    uStreakT: { value: 0 },
    uWhite: { value: 0 },
    // RE-ENTRY: your sheath's heat (0 … 1) — the frame's edges glowing with the plasma round you.
    uPlasma: { value: 0 },
    uDamage: { value: 0 },
    uTime: { value: 0 },
    uAspect: { value: 1 },
    uExposure: { value: 1 },
    uVac: { value: 0 },
    uGrain: { value: 0.03 },
    // The cinematic moments (replay, the camera after your finish, a big wreck's wide shot, the photo finish, the menu):
    // film grain, a lens's fringe and vignette, halation round the highlights (0 … 1); and 2.39:1 bars (0 … 1).
    uCine: { value: 0 },
    // Light shafts (src/post.ts Post.rays): the radial smear of the bright sky round the sun, its strength and colour.
    tRays: { value: null as THREE.Texture | null },
    uRaysK: { value: 0 },
    uRaysCol: { value: new THREE.Color(1, 0.9, 0.7) },
    // G-VISION (trial, the user 2026-12-28): the edges going grey, dark, smeared and split as speed and g build — 'the
    // faster you go the more g you feel the more your sight becomes bad'. 0 … 1, on top of the speed blur, never instead.
    uGV: { value: 0 },
    // …past 1 (to ~2.2, Mach 15+) it goes on: the pulse (0 … 1) a heartbeat quickening with it — the edges throb red-black.
    uGVPulse: { value: 0 },
    uBars: { value: 0 },
    uCenter: { value: new THREE.Vector2(0.5, 0.52) },
    uSharpen: { value: 0.35 },
    /** 1: smooth the edges here (FXAA-like) — MEDIUM's anti-aliasing instead of MSAA (Post.setFxaa). */
    uFxaa: { value: 0 },
    uTexel: { value: new THREE.Vector2(1 / 1280, 1 / 720) },
    // Engine heat: three nozzles in screen uv (xy) with a plume radius (z), the exhaust's screen
    // direction, and a strength (0 off).
    uJet: { value: [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()] },
    uJetDir: { value: new THREE.Vector2(0, -1) },
    uJetK: { value: 0 },
    tNoise: { value: NOISE_TEX },
    // The scene drawn into the lower-left uScl of its target at speed (dynamic resolution): read through
    // min(uv · uScl, uMaxS) — the stretch the old full-screen pass did, done in every read here.
    uScl: { value: new THREE.Vector2(1, 1) },
    uMaxS: { value: new THREE.Vector2(1, 1) },
    // The bloom (half resolution), added here — its own full-screen blend over the scene saved.
    tBloom: { value: null as THREE.Texture | null },
    uBloomK: { value: 0 },
  },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uSpeed, uBlur, uAberr, uStreak, uStreakT, uWhite, uDamage, uTime, uAspect, uExposure, uGrain, uSharpen, uVac, uFxaa, uPlasma, uCine, uBars, uGV, uGVPulse;
    uniform vec2 uTexel;
    uniform vec2 uCenter;
    uniform vec3 uJet[3];
    uniform vec2 uJetDir;
    uniform float uJetK;
    uniform sampler2D tNoise;
    uniform vec2 uScl, uMaxS;
    uniform sampler2D tBloom;
    uniform sampler2D tRays;
    uniform float uRaysK;
    uniform vec3 uRaysCol;
    uniform float uBloomK;
    varying vec2 vUv;
    vec4 tex(vec2 x) { return texture2D(tDiffuse, min(x * uScl, uMaxS)); }
    float hash(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
    vec3 aces(vec3 x) {
      const float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
      return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
    }
    // Edge smoothing (after Lottes' FXAA): the edge's direction from the corners' luma, two reads along it, the wider
    // pair kept where it stays in the local range. On tone-compressed luma (the input is HDR).
    float fxL(vec3 c) { return dot(c / (1.0 + c), vec3(0.299, 0.587, 0.114)); }
    vec3 fxaa(vec2 uv) {
      vec2 t = uTexel;
      vec3 cM = tex(uv).rgb;
      float lNW = fxL(tex(uv + vec2(-t.x, -t.y)).rgb), lNE = fxL(tex(uv + vec2(t.x, -t.y)).rgb);
      float lSW = fxL(tex(uv + vec2(-t.x, t.y)).rgb), lSE = fxL(tex(uv + vec2(t.x, t.y)).rgb);
      float lM = fxL(cM);
      float lMin = min(lM, min(min(lNW, lNE), min(lSW, lSE))), lMax = max(lM, max(max(lNW, lNE), max(lSW, lSE)));
      // (Flat: no edge to smooth — one read.)
      if (lMax - lMin < max(0.04, lMax * 0.125)) return cM;
      vec2 dir = vec2(-((lNW + lNE) - (lSW + lSE)), (lNW + lSW) - (lNE + lSE));
      float red = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
      dir = clamp(dir / (min(abs(dir.x), abs(dir.y)) + red), -8.0, 8.0) * t;
      vec3 a = 0.5 * (tex(uv - dir * 0.1667).rgb + tex(uv + dir * 0.1667).rgb);
      vec3 b = 0.5 * a + 0.25 * (tex(uv - dir * 0.5).rgb + tex(uv + dir * 0.5).rgb);
      float lB = fxL(b);
      return lB < lMin || lB > lMax ? a : b;
    }
    vec3 toSrgb(vec3 c) { return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
    void main() {
      vec2 d = vUv - uCenter;
      vec2 da = d; da.x *= uAspect;
      float r = length(da);
      // [lens] (Post's constructor splits the pass here and at [grade]: see there.)
      // Heat haze: a shimmer low in the frame (the hot ground), calmer at speed.
      vec2 uv = vUv;
      float haze = (1.0 - smoothstep(0.0, 0.42, vUv.y)) * (1.0 - 0.6 * uSpeed)${BIOME === 'city' ? ' * 0.0' : ''};
      uv.x += haze * 0.0016 * sin(vUv.y * 160.0 + uTime * 9.0) * sin(vUv.x * 40.0 - uTime * 3.0);
      // Engine heat: the air behind each nozzle wobbles (a plume that widens and fades with length).
      if (uJetK > 0.0) {
        float acc = 0.0;
        vec2 dir = normalize(uJetDir), perp = vec2(-dir.y, dir.x);
        for (int i = 0; i < 3; i++) {
          vec2 q = vUv - uJet[i].xy; q.x *= uAspect;
          float R = uJet[i].z, L = R * 9.0;
          float al = dot(q, dir), ac = dot(q, perp);
          if (al > -R && al < L) {
            float w = R * (1.0 + max(al, 0.0) / L * 2.5);
            // (From a little behind the nozzle: the flame's root stays crisp — wobbled from the lip, it read as smeared. From
            //  0.4 R past it, not 0.5 R before it: screen-space, it bent the hull round the nozzles too — rims 'serrated,
            //  torn into a sawtooth', the '07' warped into a '3' — blind A/B 3-1-2, 2026-12-29.)
            acc += (1.0 - smoothstep(0.0, L, al)) * smoothstep(R * 0.4, R * 3.0, al) * exp(-(ac * ac) / (w * w));
          }
        }
        if (acc > 0.001) {
          vec2 nq = vUv * vec2(uAspect, 1.0) * 26.0 - dir * uTime * 9.0;
          vec2 wob = vec2(texture2D(tNoise, nq * 0.125).r, texture2D(tNoise, nq * 0.125 + 0.37).r) - 0.47;
          uv += wob * 0.008 * min(acc, 1.5) * uJetK; // (0.012 bent the plumes themselves into wiggles)
        }
      }

      // Radial blur: strength grows with r², so the middle (where you aim) stays sharp.
      // (A little more toward the edges only, never the middle: blur where you look lowers the speed felt.)
      float amt = uBlur * smoothstep(${BIOME === 'city' ? '0.1, 0.6' : '0.16, 0.85'}, r) * r * (1.0 + 0.6 * smoothstep(0.45, 0.9, r));
      amt += uGV * 0.065 * smoothstep(0.4 - 0.05 * max(uGV - 1.0, 0.0), 1.0, r); // (G-VISION: the edges smear, the middle stays sharp)
      // (Cost: the old loop read 36 texels a pixel at full Retina resolution. Now the middle, where
      // there is no blur, reads 3; the edges read 6, the fringe riding in them.)
      // (The cinematic moments add a lens's fringe: nothing in the middle, a few pixels at the corners.)
      vec2 ca = d * (uAberr * r * 2.0 + uCine * 0.0036 * r * r + uGV * 0.022 * smoothstep(0.3, 1.0, r));
      vec3 c;
      if (amt < 0.0012) {
        // (No fringe to speak of — under a quarter texel, the middle of the frame at rest: one read.)
        // (MEDIUM: the edges smoothed here, its MSAA off — on a weak GPU MSAA was 29% of MEDIUM's frame. Where the
        //  motion blur works the edges need nothing.)
        if (uFxaa > 0.5) c = fxaa(uv);
        else if (dot(ca, ca) < dot(uTexel, uTexel) * 0.03) c = tex(uv).rgb;
        else c = vec3(tex(uv + ca).r, tex(uv).g, tex(uv - ca).b);
      } else {
        c = vec3(0.0);
        float wsum = 0.0;
        float j = hash(gl_FragCoord.xy + fract(uTime) * 61.0);
        // (Six jittered reads, not eight: at Mach 6 this loop covered most of the frame at Retina size and
        // was the pass's whole cost; the per-pixel jitter hides the step. A NaN read poisons the sum and
        // the guard below swaps in an unblurred neighbour, as one tap's NaN did before.)
        // The fringe rides in the blur's own taps: every other one pulled out by +ca (red takes those), the rest by -ca
        // (blue), green all six — so it smears with the motion. (Two sharp extra reads at the blur's middle put crisp red
        // and blue copies of every edge tree beside its blurred self, 'harsh colour fringing, looks like a bug' — a blind
        // critic; and they were two more reads a pixel.)
        vec3 cP = vec3(0.0);
        float wP = 0.0;
        // (The fringe no longer than 30% of the blur's own length, along which it runs: longer, red and blue landed as
        //  separate copies beside detailed shapes — 'yellow on one side, cyan on the other, a misaligned lens' — instead of
        //  merging into the smear. Blind 4-0.)
        vec2 caB = d * (min(uAberr * r * 2.0 + uCine * 0.0036 * r * r, amt * 0.3) + uGV * 0.022 * smoothstep(0.3, 1.0, r));
        for (int i = 0; i < 6; i++) {
          float t = (float(i) + j) / 6.0;
          float w = 1.0 - t * 0.5;
          float pk = 1.0 - mod(float(i), 2.0);
          vec3 sm = tex(uv - d * amt * t + caB * (2.0 * pk - 1.0)).rgb * w;
          c += sm; cP += sm * pk;
          wsum += w; wP += w * pk;
        }
        vec3 cM = (c - cP) / max(wsum - wP, 1e-4);
        cP /= max(wP, 1e-4);
        c /= max(wsum, 1e-4);
        c.r = mix(c.r, cP.r, 0.6); c.b = mix(c.b, cM.b, 0.6);
      }
      // Sharpen (contrast-adaptive, in a reversible tone curve so HDR highlights don't ring), weakest
      // where the motion blur is working — the centre stays crisp, the edges stay smooth.
      // (Its weight is zero where the motion blur works: the four reads skipped there, not just multiplied out.)
      float shW = uSharpen * (1.0 - smoothstep(0.0, 0.03, amt));
      if (shW > 0.001) {
        vec3 e = c / (1.0 + c);
        vec3 nb = tex(uv + vec2(0.0, -uTexel.y)).rgb; nb /= 1.0 + nb;
        vec3 nd = tex(uv + vec2(-uTexel.x, 0.0)).rgb; nd /= 1.0 + nd;
        vec3 nf = tex(uv + vec2(uTexel.x, 0.0)).rgb; nf /= 1.0 + nf;
        vec3 nh = tex(uv + vec2(0.0, uTexel.y)).rgb; nh /= 1.0 + nh;
        vec3 mn = min(min(nb, nd), min(nf, nh)), mx = max(max(nb, nd), max(nf, nh));
        vec3 amp = clamp(min(mn, 1.0 - mx) / max(mx, 1e-4), 0.0, 1.0);
        float w = -0.2 * shW * dot(sqrt(amp), vec3(0.333));
        vec3 sh = clamp((e + (nb + nd + nf + nh) * w) / (1.0 + 4.0 * w), 0.0, 0.999);
        c = sh / (1.0 - sh);
      }
      // (A NaN anywhere upstream must never show as black: take an unblurred neighbour instead.)
      if (any(isnan(c)) || any(isinf(c))) {
        c = tex(vUv + uTexel * 3.0).rgb;
        if (any(isnan(c)) || any(isinf(c))) c = tex(vUv - uTexel * 3.0).rgb;
        if (any(isnan(c)) || any(isinf(c))) c = vec3(0.4, 0.3, 0.25);
      }

      // [grade]
      // The bloom, over the scene (it was blended into the image every read above took: added once here instead —
      // it is smooth, so the blur and sharpen above leave it as it was).
      // (Cinematic: halation — film's warm bleed round the highlights, from the bloom already at hand.)
      if (uBloomK > 0.0) { vec3 bl = texture2D(tBloom, uv).rgb; c += bl * (1.0 + vec3(0.45, 0.1, 0.02) * uCine); }
      // Light shafts: the sun's light through the gaps — between trunks and crowns, arches, towers and cloud — in the air.
      if (uRaysK > 0.0) c += uRaysCol * texture2D(tRays, uv).r * uRaysK;

      // Speed streaks: pale spokes flowing outward at the edges of the view.
      // (Not inside the radius where their edge mask starts: zero there — the middle of the frame skips the work.)
      if (uStreak > 0.004 && r > mix(0.6, 0.47, uStreak)) {
        float sa = atan(da.y, da.x);
        // (More of them, thinner, ~3× as fast as they were: trials 2026-12-10, the user — faster, more speed cues.)
        float lanes = 260.0;
        float lane = floor((sa / 6.2831853 + 0.5) * lanes);
        float lh = fract(sin(lane * 91.17) * 4373.13);
        float across = abs(fract((sa / 6.2831853 + 0.5) * lanes) - 0.5) * 2.0;
        float thin = 1.0 - smoothstep(0.0, mix(0.2, 0.5, uStreak) * 0.75, across);
        float run = fract(r * (1.2 + lh * 1.8) * 1.6 - uStreakT * (0.7 + lh) * 3.2 + lh * 7.0);
        // (Dashes long enough not to strobe at this speed — a short dash jumping more than half its length a frame
        //  flickers — but a little shorter than the trial's, the user's pick.)
        float dash = smoothstep(0.0, 0.06, run) * (1.0 - smoothstep(0.24 + 0.25 * lh, 0.6 + 0.22 * lh, run));
        float on = step(1.0 - mix(0.15, 0.6, uStreak) * 1.4, lh);
        // (Starting a little farther from the centre than they did: the user, 2026-12-10.)
        float edge = smoothstep(mix(0.6, 0.47, uStreak), 1.0, r);
        // (Mostly below the horizon, where the ground rushes: across the sky they were clutter.)
        edge *= mix(0.35, 1.0, smoothstep(-0.1, 0.15, -da.y));
        float sk = thin * dash * on * edge * uStreak;
        ${BLACKI
          // (BLACK ICE: gentler still — brightening the green ice's reflection they laid wide teal bars over the lower half.)
          ? 'c = mix(c, c * 1.3, clamp(sk * 0.5, 0.0, 0.18));'
          : STORM
          // (THUNDERHEAD's night: brightening what's there, nothing added — the fixed lift made the streaks the brightest
          //  thing in the frame, a grey haze over 40% of it, and the rain was lost among them.)
          ? 'c = mix(c, c * 1.5, clamp(sk * 0.6, 0.0, 0.3));'
          : 'c = mix(c, c * 1.6 + vec3(0.25, 0.27, 0.3), clamp(sk, 0.0, 0.45));'}
      }

      c *= uExposure;
      // White-hot: the barrier. Floods from the centre outward.
      // (Edges only, the middle kept: a full-screen white-out was a flash-bang.)
      // (CINDER: a heat flash, not a grey veil — white lifted over the dark lava plains read as fog: EJECTA's art critic.)
      // (The white follows the scene's own light: over dark ground — YAKOU's torii tunnel, its night streets — a flat white
      //  lift turned the blacks milky grey and read as fog, not a flash: the trailer's cold viewer. Bright pixels still
      //  flash white; dark ones only brighten.)
      ${BIOME === 'lava' ? 'c = mix(c, c * 1.35 + vec3(0.7, 0.4, 0.18), uWhite * 0.6 * smoothstep(0.12, 0.85, r));' : 'c = mix(c, c * 1.6 + vec3(1.2, 1.1, 1.0) * smoothstep(0.015, 0.3, dot(c, vec3(0.299, 0.587, 0.114))), uWhite * smoothstep(0.12, 0.85, r));'}
      c = mix(c, c * 1.3 + vec3(1.0, 0.38, 0.15), uPlasma * smoothstep(0.35, 1.0, r) * (0.5 + 0.1 * sin(uTime * 23.0 + r * 30.0)));
      c = aces(c);
      // Grade: punchy, saturated, warm highlights, a cool lift in the shadows.
      float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
      c = mix(vec3(l), c, ${GRADE.sat});
      c *= mix(${GRADE.sh}, ${GRADE.hi}, smoothstep(0.1, 0.8, l));
      c += ${GRADE.lift} * (1.0 - uVac); // (not in space: lifted blacks turned the void grey)
      c = clamp(c, 0.0, 1.0);
      c = mix(c, c * c * (3.0 - 2.0 * c), 0.25);
      // Tunnel vision: the vignette closes in with speed.
      c *= 1.0 - mix(0.2, 0.42, uSpeed * uSpeed) * smoothstep(mix(0.55, 0.32, uSpeed), 1.1, r);
      // G-VISION: the sight closing in — the edges greying out, then going dark, the ring tightening as it builds.
      //  Past full (Mach 8.5 → 15+) it goes on: the ring closes further, the edges going red, then black — 'at Mach 17 it felt
      //  not too intense', the user. (The heartbeat only a faint swell in the red and the dark now: 'THE PULSING IS TOO MUCH…
      //  subtle it by a shit ton', the user — the ring and the blur no longer throb at all.)
      { float g1 = min(uGV, 1.0), g2 = clamp(uGV - 1.0, 0.0, 1.2);
        // (Lighter and hardly red now: 'way less red, it should be light black so it's less conscious and more subconscious,
        //  still there for sure', the user 2026-12-30 — the ring starts further out, the grey-out and the dark are about
        //  half, and the red is a faint warmth in the dark (a fifth of its old strength), not red painted over the edges.)
        float ring = smoothstep(mix(0.95, 0.42, g1) - 0.08 * g2, 1.25, r);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, vec3(l) * vec3(0.92, 0.95, 1.0), min(1.0, g1 * ring * 0.35));
        float red = ring * clamp(0.12 * smoothstep(0.3, 1.0, g1) + 0.16 * g2, 0.0, 0.3) * (0.94 + 0.06 * uGVPulse);
        c = mix(c, c * vec3(0.95, 0.55, 0.5), min(1.0, red));
        c *= 1.0 - min(0.55, ring * (0.38 * g1 + 0.12 * g2 + 0.02 * uGVPulse * (0.5 * g1 + g2))); }
      // Cinematic: a lens's own vignette, soft, at rest too (the speed's tunnel above is something else).
      c *= 1.0 - uCine * 0.3 * smoothstep(0.42, 1.25, r);
      // Hurt: red at the edges.
      c = mix(c, vec3(0.9, 0.05, 0.02), uDamage * smoothstep(0.3, 0.95, r) * 0.75);
      c = toSrgb(clamp(c, 0.0, 1.0));
      // Grain. In play, fine and even (the FILM GRAIN setting); in the cinematic moments, film's: a little coarser, at 24
      // frames a second, mostly in the mid-tones (film's grain sits there, not in the blacks or the whites).
      {
        float gs = 1.0 + 0.7 * uCine;
        float gt = mix(floor(fract(uTime * 7.13) * 97.0), floor(uTime * 24.0), step(0.01, uCine));
        float gn = hash(floor(gl_FragCoord.xy / gs) + gt * 17.31) - 0.5;
        float gl = dot(c, vec3(0.299, 0.587, 0.114));
        c += gn * (uGrain + uCine * 0.035 * (0.35 + 2.6 * gl * (1.0 - gl)));
      }
      // Dither: a step of the 8-bit output, always — smooth gradients (the lava sky, fog, the sea of cloud) banded into
      // rings with the grain off (the rendering critic).
      c += (hash(gl_FragCoord.xy * 1.37 + 11.3) - 0.5) / 255.0;
      // Cinematic: 2.39:1 bars (eased in — they slide, they don't snap).
      float bh = uBars * max(0.0, 0.5 - 0.5 * uAspect / 2.39);
      if (vUv.y < bh || vUv.y > 1.0 - bh) c = vec3(0.0);
      gl_FragColor = vec4(c, 1.0);
    }`,
}

/** UnrealBloomPass's insides, as Post.render drives them (three r187). */
interface BloomInternals {
  render: (r: THREE.WebGLRenderer, w: THREE.WebGLRenderTarget, rb: THREE.WebGLRenderTarget) => void
  _oldClearColor: THREE.Color; _oldClearAlpha: number; clearColor: THREE.Color
  highPassUniforms: Record<string, THREE.IUniform>; threshold: number; strength: number; radius: number; nMips: number
  _fsQuad: { material: THREE.Material; render(r: THREE.WebGLRenderer): void }
  materialHighPassFilter: THREE.ShaderMaterial; compositeMaterial: THREE.ShaderMaterial; separableBlurMaterials: THREE.ShaderMaterial[]
  renderTargetBright: THREE.WebGLRenderTarget; renderTargetsHorizontal: THREE.WebGLRenderTarget[]; renderTargetsVertical: THREE.WebGLRenderTarget[]
  bloomTintColors: THREE.Vector3[]
}
const BLUR_X = new THREE.Vector2(1, 0), BLUR_Y = new THREE.Vector2(0, 1), ONE2 = new THREE.Vector2(1, 1)

/** Space (src/space.ts) drawn first — at a fraction of the frame's size on the weak tiers, then stretched over it: its
 *  sky is a ray march per pixel (the planet, its air and clouds, ORBIT's curtains, the night sky's star layers), ~8.5 ms
 *  of a weak laptop's AURORA frame at full size (tools/frameprobe.mjs OFF). Into the read buffer's own viewport (the
 *  scene's corner). */
class SpacePass extends Pass {
  /** Its size as a share of the frame's (1: drawn straight in, as a plain render pass did). */
  k = 1
  private readonly rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private readonly quad = new FullScreenQuad(new THREE.ShaderMaterial({
    uniforms: { tSp: { value: null as THREE.Texture | null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform sampler2D tSp; varying vec2 vUv; void main() { gl_FragColor = texture2D(tSp, vUv); }',
    depthTest: false, depthWrite: false,
  }))
  constructor(readonly scene: THREE.Scene, readonly camera: THREE.Camera) { super(); this.needsSwap = false }
  render(renderer: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget): void {
    if (this.k >= 0.999) { renderer.setRenderTarget(readBuffer); renderer.clear(); renderer.render(this.scene, this.camera); return }
    const v = readBuffer.viewport, w = Math.max(1, Math.round(v.z * this.k)), h = Math.max(1, Math.round(v.w * this.k))
    if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h)
    renderer.setRenderTarget(this.rt); renderer.clear(); renderer.render(this.scene, this.camera)
    ;(this.quad.material as THREE.ShaderMaterial).uniforms.tSp.value = this.rt.texture
    renderer.setRenderTarget(readBuffer); this.quad.render(renderer)
  }
}

export class Post {
  readonly composer: EffectComposer
  readonly bloom: UnrealBloomPass
  readonly final: ShaderPass
  /** Light shafts (crepuscular rays, the user 2026-12-28 'volumetric lighting'): the sun's place on screen (uv), the
   *  strength (0 off) and its colour — main.ts sets them each frame. Built at a quarter of the frame inside the bloom's own
   *  render (so never on LOW, which has no bloom): the bright pixels near the sun (gaps in the canopy, sky past a tower),
   *  then smeared toward the sun in 40 steps with decay — light shafting through whatever stands in front of it. */
  readonly rays = { u: 0.5, v: 0.5, k: 0, col: new THREE.Color(1, 0.9, 0.7) }
  private readonly raysMask = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private readonly raysRT = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType })
  private readonly raysMaskMat = new THREE.ShaderMaterial({
    uniforms: { tDiffuse: { value: null as THREE.Texture | null }, uScl: { value: new THREE.Vector2(1, 1) }, uMaxS: { value: new THREE.Vector2(1, 1) }, uSun: { value: new THREE.Vector2(0.5, 0.5) }, uAspect: { value: 1 }, uExpo: { value: 1 } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse; uniform vec2 uScl, uMaxS, uSun; uniform float uAspect, uExpo; varying vec2 vUv;
      void main() {
        vec3 c = texture2D(tDiffuse, min(vUv * uScl, uMaxS)).rgb;
        if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
        // (After the frame's exposure: the scene's linear light runs ~0.3 for GIANTS' sky and 2+ for a desert sun — a fixed
        //  threshold found nothing in the grove.)
        float l = dot(min(c, vec3(16.0)), vec3(0.2126, 0.7152, 0.0722)) * uExpo;
        vec2 dv = (vUv - uSun) * vec2(uAspect, 1.0);
        // (Each world's own threshold, in its own light: GIANTS' grove is ~0.1–0.4 linear under its roof, a desert noon sun 2+.)
        gl_FragColor = vec4(vec3(smoothstep(${RAYS_THR[0].toFixed(2)}, ${RAYS_THR[1].toFixed(2)}, l) * exp(-dot(dv, dv) * 2.2)), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  })
  private readonly raysBlurMat = new THREE.ShaderMaterial({
    uniforms: { tMask: { value: null as THREE.Texture | null }, uSun: { value: new THREE.Vector2(0.5, 0.5) } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `
      uniform sampler2D tMask; uniform vec2 uSun; varying vec2 vUv;
      void main() {
        vec2 st = (uSun - vUv) * (0.92 / 40.0);
        vec2 p = vUv + st * fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
        float acc = 0.0, dec = 1.0;
        for (int i = 0; i < 40; i++) { acc += texture2D(tMask, p).r * dec; dec *= 0.95; p += st; }
        gl_FragColor = vec4(vec3(acc / 12.0), 1.0);
      }`,
    depthTest: false, depthWrite: false,
  })
  /** The final pass's first half (see the constructor): the lens, before the grade. */
  readonly lens: ShaderPass
  /** The lens's own size this frame (the scene's, scaled), or null: full. */
  private lensAt: [number, number] | null = null
  /** Tests: the lens at full size always (as before it followed the scene's scale). */
  lensFull = false
  /** The scene's target (half float, the tier's samples): main.ts warmFreeBuild compiles for it. */
  readonly target: THREE.WebGLRenderTarget
  private readonly main: RenderPass
  private space: SpacePass | null = null
  /** The space pass's share of the frame's size (tiers: main.ts applyTier). */
  set spaceScale(k: number) { if (this.space) this.space.k = k; this.spaceK = k }
  private spaceK = 1
  /**
   * Dynamic resolution without a stall: the targets are allocated once at full size; the scene is
   * drawn into the lower-left `scale` of it and one cheap pass stretches that to the whole frame.
   * Bloom, grading and sharpening then run at full resolution. (Resizing the targets mid-race cost
   * a 194 ms stall; this changes every frame for free.)
   */
  private readonly up: ShaderPass
  /** The photo finish's split screen: this camera's view in the frame's right half, the main camera's in the left
   *  (null: one view). */
  split: THREE.Camera | null = null
  /** 'h' halves side by side, 'v' stacked (the second camera's above). */
  splitDir: 'h' | 'v' = 'h'
  private scale = 1
  private full = new THREE.Vector2(1, 1)
  /** Tests: the old chain (the stretch pass, bloom blending over the scene) for same-frame A/Bs. */
  legacy = false
  private bloomRender0: BloomInternals['render'] | null = null
  private bloomRender1: BloomInternals['render'] | null = null
  /** The scene's scale in its target, shared by the bloom's bright pass and the final pass. */
  private readonly final0 = { uScl: { value: new THREE.Vector2(1, 1) }, uMaxS: { value: new THREE.Vector2(1, 1) } }
  /** Space (src/space.ts): drawn first, the game's scene over it without clearing. */
  attachSpace(scene: THREE.Scene, camera: THREE.Camera): void {
    this.space = new SpacePass(scene, camera)
    this.space.k = this.spaceK
    this.space.enabled = false
    this.composer.insertPass(this.space, 0)
  }
  setSpace(on: boolean): void {
    if (!this.space || this.space.enabled === on) return
    this.space.enabled = on
    this.main.clear = !on
    this.main.clearDepth = on
  }

  constructor(readonly renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, samples: number) {
    this.target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples })
    this.composer = new EffectComposer(renderer, this.target)
    this.main = new RenderPass(scene, camera)
    this.composer.addPass(this.main)
    // The photo finish's split screen: the scene drawn twice, each camera into its half of the frame (scissored — the
    // clear too), the passes after it over the whole as ever.
    const one = this.main.render.bind(this.main)
    this.main.render = (r, wb, rb, dt, mask) => {
      const cam2 = this.split
      if (!cam2) { one(r, wb, rb, dt, mask); return }
      const v = rb.viewport, x = v.x, y = v.y, w = v.z, h = v.w, hw = Math.floor(w / 2), hh = Math.floor(h / 2), cam = this.main.camera
      rb.scissorTest = true
      // (Side by side: the main camera left, the second right. Stacked: the main camera below, the second above.)
      if (this.splitDir === 'h') { v.set(x, y, hw, h); rb.scissor.set(x, y, hw, h) } else { v.set(x, y, w, hh); rb.scissor.set(x, y, w, hh) }
      one(r, wb, rb, dt, mask)
      this.main.camera = cam2
      if (this.splitDir === 'h') { v.set(x + hw, y, w - hw, h); rb.scissor.set(x + hw, y, w - hw, h) } else { v.set(x, y + hh, w, h - hh); rb.scissor.set(x, y + hh, w, h - hh) }
      one(r, wb, rb, dt, mask)
      this.main.camera = cam
      v.set(x, y, w, h); rb.scissor.set(0, 0, rb.width, rb.height); rb.scissorTest = false
    }
    this.up = new ShaderPass({
      uniforms: { tDiffuse: { value: null }, uScale: { value: new THREE.Vector2(1, 1) }, uMax: { value: new THREE.Vector2(1, 1) } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      // (Clamped half a texel inside the drawn region: past it the target holds last frame's pixels.)
      fragmentShader: 'uniform sampler2D tDiffuse; uniform vec2 uScale; uniform vec2 uMax; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, min(vUv * uScale, uMax)); }',
    })
    this.up.enabled = false
    this.composer.addPass(this.up)
    // (VERDANT's bright sky bloomed the sun over the ship and HUD: a higher threshold there.)
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), CFG.post.bloom, 0.55, BIOME === 'forest' || BIOME === 'jungle' ? 3.0 : CFG.post.bloomThreshold)
    // (Bloom's blur spreads one NaN/inf pixel over the whole frame — a black screen. Its bright-pass
    // input is sanitised and clamped, which also tames fireflies.)
    const hp = this.bloom.materialHighPassFilter
    hp.fragmentShader = hp.fragmentShader.replace(
      'vec4 texel = texture2D( tDiffuse, vUv );',
      'vec4 texel = texture2D( tDiffuse, vUv ); if (any(isnan(texel)) || any(isinf(texel))) texel = vec4(0.0); texel.rgb = min(texel.rgb, vec3(40.0));',
    )
    // (And through the scene's own scale — see FINAL's uScl.)
    hp.uniforms.uScl = this.final0.uScl; hp.uniforms.uMaxS = this.final0.uMaxS
    hp.fragmentShader = hp.fragmentShader.replace('uniform sampler2D tDiffuse;', 'uniform sampler2D tDiffuse; uniform vec2 uScl, uMaxS;').replace('texture2D( tDiffuse, vUv )', 'texture2D( tDiffuse, min( vUv * uScl, uMaxS ) )')
    hp.needsUpdate = true
    // Bloom without its last step: its blend over the scene (a full-screen read and write, at full Retina size ~0.3 ms) is
    // the final pass's single read of the result.
    const bl = this.bloom as unknown as BloomInternals
    // eslint-disable-next-line @typescript-eslint/no-this-alias
    const self = this
    this.bloomRender0 = bl.render.bind(bl)
    bl.render = function (renderer: THREE.WebGLRenderer, _w: THREE.WebGLRenderTarget, readBuffer: THREE.WebGLRenderTarget) {
      renderer.getClearColor(bl._oldClearColor); bl._oldClearAlpha = renderer.getClearAlpha()
      const auto = renderer.autoClear
      renderer.autoClear = false
      renderer.setClearColor(bl.clearColor, 0)
      bl.highPassUniforms.tDiffuse.value = readBuffer.texture
      bl.highPassUniforms.luminosityThreshold.value = bl.threshold
      bl._fsQuad.material = bl.materialHighPassFilter
      renderer.setRenderTarget(bl.renderTargetBright); renderer.clear(); bl._fsQuad.render(renderer)
      let input = bl.renderTargetBright
      for (let i = 0; i < bl.nMips; i++) {
        const m = bl.separableBlurMaterials[i]
        bl._fsQuad.material = m
        m.uniforms.colorTexture.value = input.texture; m.uniforms.direction.value = BLUR_X
        renderer.setRenderTarget(bl.renderTargetsHorizontal[i]); renderer.clear(); bl._fsQuad.render(renderer)
        m.uniforms.colorTexture.value = bl.renderTargetsHorizontal[i].texture; m.uniforms.direction.value = BLUR_Y
        renderer.setRenderTarget(bl.renderTargetsVertical[i]); renderer.clear(); bl._fsQuad.render(renderer)
        input = bl.renderTargetsVertical[i]
      }
      bl._fsQuad.material = bl.compositeMaterial
      bl.compositeMaterial.uniforms.bloomStrength.value = bl.strength
      bl.compositeMaterial.uniforms.bloomRadius.value = bl.radius
      bl.compositeMaterial.uniforms.bloomTintColors.value = bl.bloomTintColors
      renderer.setRenderTarget(bl.renderTargetsHorizontal[0]); renderer.clear(); bl._fsQuad.render(renderer)
      if (self.rays.k > 0.003) {
        const mm = self.raysMaskMat, bm = self.raysBlurMat
        mm.uniforms.tDiffuse.value = readBuffer.texture; mm.uniforms.uScl.value.copy(self.final0.uScl.value); mm.uniforms.uMaxS.value.copy(self.final0.uMaxS.value)
        mm.uniforms.uSun.value.set(self.rays.u, self.rays.v); mm.uniforms.uAspect.value = self.raysMask.width / Math.max(1, self.raysMask.height); mm.uniforms.uExpo.value = self.final.uniforms.uExposure.value
        bl._fsQuad.material = mm; renderer.setRenderTarget(self.raysMask); renderer.clear(); bl._fsQuad.render(renderer)
        bm.uniforms.tMask.value = self.raysMask.texture; bm.uniforms.uSun.value.set(self.rays.u, self.rays.v)
        bl._fsQuad.material = bm; renderer.setRenderTarget(self.raysRT); renderer.clear(); bl._fsQuad.render(renderer)
      }
      renderer.setClearColor(bl._oldClearColor, bl._oldClearAlpha)
      renderer.autoClear = auto
    }
    this.bloomRender1 = bl.render
    this.composer.addPass(this.bloom)
    this.final = new ShaderPass(FINAL)
    this.final.uniforms.uScl.value = this.final0.uScl.value; this.final.uniforms.uMaxS.value = this.final0.uMaxS.value
    // The final pass drawn in two (2026-12-26): the lens — heat haze, engine heat, the radial blur and its fringe, the
    // sharpen, the NaN guard — writes the HDR image; the grade — bloom, streaks, flash, tone, grade, vignette, grain,
    // dither, bars — reads it once. The same picture (to the packed target's precision: 0.01/255 on average), and ~2 ms
    // less a frame at 5K on the M5's GPU — the stand-in for a weak laptop's at 1080p — 8.3 → 6.2 ms SPRINT, 6.0 → 4.0
    // YAKOU, a quarter to a third of the whole frame: in one shader the blur's and the sharpen's reads and registers
    // together slowed every pixel (either alone cost little). tools/splitprobe.mjs. (The bloom is read unbent by the
    // heat haze now — a blurred image, moved by under a percent of the frame.)
    const F = this.final.material.fragmentShader, S0 = F.indexOf('      // [lens]'), S1 = F.indexOf('      // [grade]')
    if (S0 < 0 || S1 < 0) throw new Error('post: the final pass lost its [lens] / [grade] marks')
    this.lens = new ShaderPass(new THREE.ShaderMaterial({ uniforms: this.final.uniforms, defines: { ...this.final.material.defines }, vertexShader: this.final.material.vertexShader, fragmentShader: F.slice(0, S1) + '      gl_FragColor = vec4(c, 1.0);\n    }' }))
    this.final.material.fragmentShader = F.slice(0, S0).replace('uniform vec2 uScl, uMaxS;', 'uniform vec2 uScl, uMaxS, uSclG, uMaxSG;') + '      vec2 uv = vUv; vec3 c = texture2D(tDiffuse, min(vUv * uSclG, uMaxSG)).rgb;\n' + F.slice(S1)
    // (The grade's own read of the lens's output: its corner when the lens drew at the scene's size, else the whole.)
    this.final.uniforms.uSclG = { value: new THREE.Vector2(1, 1) }; this.final.uniforms.uMaxSG = { value: new THREE.Vector2(1, 1) }
    // (The lens drawn at the scene's own size when dynamic resolution has it below 1 — into the same corner of its target the
    //  scene is in, so the grade reads it through the same uScl / uMaxS and upscales it: at 0.7 half its pixels, on a weak
    //  GPU the half of the final pass that costs (the blur's and sharpen's reads). Its neighbour reads one scene texel apart.)
    const lensRender = this.lens.render.bind(this.lens)
    this.lens.render = (r, wb, rb, dt, mask) => {
      const ls = this.lensAt
      if (ls) (wb as THREE.WebGLRenderTarget).viewport.set(0, 0, ls[0], ls[1])
      lensRender(r, wb, rb, dt, mask)
      if (ls) (wb as THREE.WebGLRenderTarget).viewport.set(0, 0, this.full.x, this.full.y)
    }
    this.composer.addPass(this.lens)
    this.composer.addPass(this.final)
  }

  setSize(w: number, h: number, pixelRatio: number): void {
    this.composer.setPixelRatio(pixelRatio)
    this.composer.setSize(w, h)
    // Bloom is soft by nature: computed at half resolution (a quarter of the pixels).
    this.bloom.setSize(Math.max(1, Math.round((w * pixelRatio) / 2)), Math.max(1, Math.round((h * pixelRatio) / 2)))
    // (The light shafts at a quarter: soft by nature, 40 reads a pixel.)
    for (const rt of [this.raysMask, this.raysRT]) rt.setSize(Math.max(1, Math.round((w * pixelRatio) / 4)), Math.max(1, Math.round((h * pixelRatio) / 4)))
    this.final.uniforms.uAspect.value = w / h
    this.final.uniforms.uTexel.value.set(1 / (w * pixelRatio), 1 / (h * pixelRatio))
    this.full.set(Math.max(1, Math.floor(w * pixelRatio)), Math.max(1, Math.floor(h * pixelRatio)))
    // (Below ~1.1 drawn pixels per screen pixel — a 1x screen on any tier, or LOW anywhere — the floor was 1: the
    //  speed LOD and the governor's trim were off on exactly the weak machines. There, down to `minScale`.)
    this.floor = 1.1 / pixelRatio > 1 ? this.minScale : Math.max(0.55, 1.1 / pixelRatio)
  }
  /** The floor on a screen already drawn under ~1.1 pixels per pixel (main.ts, by tier). */
  minScale = 0.85

  /** Fraction of the full resolution the scene is drawn at this frame (floor … 1). */
  setScale(s: number): void { this.scale = Math.min(1, Math.max(this.floor, s)) }
  /** Never under ~1.1 drawn pixels per screen pixel: below that the ship's edges stair-step. */
  private floor = 0.55
  get renderScale(): number { return this.scale }

  // (A changed sample count needs the target rebuilt: three set up its framebuffers for the old one. It used to come
  //  with a resize, which rebuilds it anyway — MEDIUM (0, now) to BALANCED (2) at the same size on a 1× screen did not,
  //  and every frame after threw.)
  setSamples(n: number): void { if (this.target.samples !== n) { this.target.samples = n; this.target.dispose() } }
  /** The scene's HDR image as packed floats (R11F_G11F_B10F, 4 bytes a pixel) instead of RGBA16F (8): half the memory
   *  traffic of every pass that writes or reads it — the scene and its MSAA, the resolve, bloom's first read, the final
   *  pass. No alpha (nothing reads it). Needs float render targets (EXT_color_buffer_float). */
  setPacked(on: boolean): void {
    if (on && !this.renderer.extensions.has('EXT_color_buffer_float')) on = false
    for (const rt of [this.composer.renderTarget1, this.composer.renderTarget2]) {
      const t = rt.texture, f = on ? THREE.RGBFormat : THREE.RGBAFormat, i = on ? 'R11F_G11F_B10F' : null
      if (t.format === f && t.internalFormat === i) continue
      t.format = f; t.internalFormat = i as THREE.PixelFormatGPU | null; rt.dispose()
    }
  }
  /** Edge smoothing in the final pass (MEDIUM's, instead of MSAA). */
  setFxaa(on: boolean): void { this.final.uniforms.uFxaa.value = on ? 1 : 0 }

  render(dt: number): void {
    const c = this.composer, W = this.full.x, H = this.full.y
    // (Whole pixels: a fractional viewport smeared the stretch by a texel.)
    const w = Math.max(1, Math.round(W * this.scale)), h = Math.max(1, Math.round(H * this.scale))
    const on = w < W - 1 || h < H - 1
    // (No stretch pass: the bloom's bright pass and the final pass read the scene's corner through uScl / uMaxS —
    //  a full-screen pass saved, ~0.55 ms at Retina size at speed.)
    const L = this.legacy
    this.up.enabled = L && on
    ;(this.bloom as unknown as BloomInternals).render = (L ? this.bloomRender0 : this.bloomRender1)!
    c.readBuffer.viewport.set(0, 0, on ? w : W, on ? h : H)
    c.writeBuffer.viewport.set(0, 0, W, H)
    if (on && !L) { this.final0.uScl.value.set(w / W, h / H); this.final0.uMaxS.value.set((w - 0.5) / W, (h - 0.5) / H) }
    else { this.final0.uScl.value.set(1, 1); this.final0.uMaxS.value.set(1, 1) }
    this.lensAt = on && !L && !this.lensFull ? [w, h] : null
    this.final.uniforms.uSclG.value.copy(this.lensAt ? this.final0.uScl.value : ONE2); this.final.uniforms.uMaxSG.value.copy(this.lensAt ? this.final0.uMaxS.value : ONE2)
    this.final.uniforms.uTexel.value.set(1 / (this.lensAt ? w : W), 1 / (this.lensAt ? h : H))
    if (L && on) { this.up.uniforms.uScale.value.set(w / W, h / H); this.up.uniforms.uMax.value.set((w - 0.5) / W, (h - 0.5) / H) }
    const fu = this.final.uniforms
    fu.uBloomK.value = this.bloom.enabled && !L ? 1 : 0
    fu.tBloom.value = this.bloom.enabled ? (this.bloom as unknown as BloomInternals).renderTargetsHorizontal[0].texture : null
    fu.uRaysK.value = this.bloom.enabled && !L && this.rays.k > 0.003 ? this.rays.k : 0
    fu.tRays.value = this.raysRT.texture
    fu.uRaysCol.value.copy(this.rays.col)
    c.render(dt)
    // (Leave both full-size: anything else drawing into them between frames expects the whole target.)
    c.readBuffer.viewport.set(0, 0, W, H)
    c.writeBuffer.viewport.set(0, 0, W, H)
  }
  /** Every material the passes use (for compiling them ahead of the first frame, off the hitch). */
  materials(): THREE.Material[] {
    const out = new Set<THREE.Material>()
    const take = (v: unknown) => { if (v instanceof THREE.Material) out.add(v); else if (Array.isArray(v)) for (const x of v) if (x instanceof THREE.Material) out.add(x) }
    for (const pass of this.composer.passes) for (const v of Object.values(pass)) take(v)
    return [...out]
  }
}
