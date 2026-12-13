#!/bin/sh
# Build a ship from its Sculta port (the Blender scripts' successor; `npm i -g sculta-3d`):
#   sh art/ships/sculta/build.sh needle      → public/ships/needle.glb
# <ship>.mjs (hull maths, shiplib.mjs) writes <ship>.sculta; Sculta evaluates it (strict: watertight); hooks.mjs adds
# the game's hook empties (glbship.ts reads them); quantize.mjs packs it (KHR_mesh_quantization).
set -e
cd "$(dirname "$0")"
SHIP=${1:-needle}
node "$SHIP.mjs"
nice -n 19 sculta eval --scene --strict --out "/tmp/$SHIP-raw.glb" "$SHIP.sculta" > "/tmp/$SHIP-sculta.log"
grep -E "^(OK|ERR)|WARN" "/tmp/$SHIP-sculta.log" || true
node hooks.mjs "/tmp/$SHIP-raw.glb" "$SHIP-hooks.json" "/tmp/$SHIP-hooked.glb"
# Quantized for the wire (int16 positions, int8 normals: ~30% smaller) — src/glbship.ts reads it back.
node quantize.mjs "/tmp/$SHIP-hooked.glb" "../../../public/ships/$SHIP.glb"
