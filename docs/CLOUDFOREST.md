# CLOUD FOREST (design, 2026-12-08)

MONSOON's sixth race, from the approved slate. From the river floor up a ridge into the cloud: moss-hung trees looming
out of the white, in and out of the fog, and out of its top into sunrise, the cloud sea below to the horizon, peaks
standing out of it as islands. As with THUNDERHEAD, FLASH FLOOD and LOST CITY it is built around a place and something
happening in it, driven normally.

## The run: a point-to-point climb, ~80 km, dawn

| km | Section | What |
|---|---|---|
| 0–12 | THE RIVER FLOOR | The misty valley floor under the cloud's base: dim, grey-green, the forest close. |
| 13–35 | THE SPUR | The line climbs onto a spur: the ground rises in long ramps and benches, the valleys fall away to either side, the cloud's base (700 m) overhead coming down to meet you. |
| 35–46 | INTO THE CLOUD | Into the cloud: the white closes in, a few hundred metres of sight; the trees loom out of it and are gone; the gates' light is the line. |
| 46–58 | THE MOSS FOREST | Inside it, near its top: dwarfed, gnarled trees hung with moss; the fog thins and thickens in waves — glimpses of sky, then white again. |
| 58–68 | THE BREAK | Out of the cloud's top (1,300 m) into the sunrise, off a jump: the cloud sea to the horizon, gold where the low sun catches it, other peaks standing out of it. |
| 68–80 | THE SUMMIT RIDGE | Up the ridge's last steep ramps above the cloud — the sea falling away below, a second jump — to the finish on the summit (~2,300 m), the sun ahead. |

## How it's built

- **The ridge: a course term in `groundH`** (terrain.ts `CF`), JS and GLSL from the same constants: the line's height
  `R(z)` — six smooth ramps of 230 m over 6 km up to the cloud's top, three of 320 m over 7 km above it (≤ 6.9%; the
  hover only lets go where the grade changes ~5% inside 40 m, so these never launch: two placed jumps do, at the break
  and on the summit ridge). Across it a top ±550 m (narrowing to ±400 over the summit ridge), crowned over the cloud
  (k·d², 40 m at 400 m), then concave flanks — 60% off the top's edge, easing to the plain. A flat top hid the cloud
  sea from a camera 10 m over it (its edge covered everything more than 1.4° under the horizon); crowned, the ground
  curves away and the sea shows from ~6° down. Peaks off the line (1.8–3.2 km) stand out of the cloud. All over the
  span z −20…135 km only (FLASH FLOOD's rule).
- **The cloud: a slab 700–1,300 m.** Its fog is the optical depth of each view ray inside it (terrain.ts `cfDepth`,
  `applyFog` and the sky's own ray): inside, a few hundred metres of sight, thinning and thickening in waves through
  the moss forest; from above, the ground under it goes white; from below, the sky above goes grey. Its top a sheet
  (world.ts's cloud deck at 1,300 m, near-total cover, billowing, gold on its sun side and lilac in its hollows). Not on
  the minimap.
- **The light: sunrise** (terrain.ts `sunrise`), the sun ~9° up, ahead of the line. Under the cloud its direct light is
  shut out — `uSunK` (ground and canopy shaders) and the scene's sun light, by the camera's height against the slab:
  a fifth under it, full over it. The sky over the cloud: a clear dawn, a few high clouds and cirrus, gold.
- **The forest by height:** the canopy dwarfs as the ridge climbs (half height by the cloud's top — an elfin forest)
  and stops at the treeline, the cloud's top: past it the flanks are bare and the sea shows below (crowns there hid
  everything under the horizon). Nothing tall on the ridge's top (terrain.ts `cfTop`: canopy, landforms, track-lining
  trees, clutter, boulders).
- **The field's corridor, measured** (fixed-step races, default and hard+boost): 0 wrecks, the widest swing ~310 m —
  inside the ±400 m top.

## Risks to watch

- **Mach 6–11 and the grade:** a crest sharper than ~5% in 40 m launches the field; the ramps must stay smooth. Benches
  long enough that the field is settled before the next ramp.
- **Fog and the field:** in the cloud the rivals and the line must stay readable — gates' light, rivals' glow and
  ribbons have to cut through it (the fog on them is the same slab fog).
- **Performance:** the slab fog is a few multiplies per fragment; the cloud-top sheet one more transparent layer.
- **Shared GLSL:** every new term behind a define and shader-checked on every biome.
