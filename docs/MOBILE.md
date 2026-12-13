# Mobile — where it stands, what a port needs

The user (2026-12-12): "maybe think even about porting to mobile soon". Nothing is built for phones yet; this is the
groundwork, measured 2026-12-13.

## Today, on an emulated phone (Playwright Pixel 7 / iPhone 15 Pro, Chrome engine)
- It boots with no errors and reaches the menu in ~10 s (production build, desktop CPU — a real phone is slower).
- **Portrait layout is broken**: the mode/rivals panel sits over the world banner, the course list runs under the ship,
  the plan card's text wraps one word a line, START is half off-screen.
- **No touch controls**: keyboard / mouse / gamepad only.
- The tier guess sees the desktop GPU under emulation; on a real phone `guessTier` reads Mali / Adreno / PowerVR /
  "Apple GPU" + iOS → LOW, as intended.

## What already helps a phone
- First load at LOW: **2.46 MB** before the menu (was 4.48): half-size AVIF ground, quantized ships, ~780 KB of JS.
- LOW tier: half-size textures, LITE_MEM (one world kept warm at most), the governor (steps down; once a day back up),
  speed LOD and resolution floor, the music cap.
- WebGL context loss is restored (tested). The LAN party runs on mobile browsers' WebRTC (untested on a real phone).

## A port, in order
1. **Landscape-first**: lock / ask for landscape in the menu and races; a compact menu layout for short screens
   (world banner + course list one column, plan card condensed, START always visible).
2. **Touch controls**: left thumb steer (drag), right thumb throttle / burner / brake buttons, tilt steering as an
   option; HUNT: virtual stick + fire. Haptics via `navigator.vibrate` where present.
3. **Performance budget**: a phone GPU at LOW. SwiftShader LOW 960×540 frames are 130–250 ms by world (a software
   stand-in; real phone GPUs are many times faster, but fill rate is the limit). Heaviest left: MONSOON's props
   (~170 ms SW), YAKOU's city (~130 after view culling), RED MESA's props + scatter (~90). A "PHONE" tier below LOW:
   render scale 0.5–0.6, no bloom, props at half reach.
4. **Thermals and battery**: cap at 30 or 60 fps by setting; pause rendering when hidden (already: rAF stops).
5. **Audio**: a tap to start (autoplay rules), already handled for desktop.
6. Test on real devices (an Android mid-range phone and an iPhone) — emulation can't show GPU cost or thermals.
