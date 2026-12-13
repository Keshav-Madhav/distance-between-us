#!/bin/sh
# Build a world's prop set from its Sculta generator (`npm i -g sculta-3d`):
#   sh art/env/sculta/build.sh desert      → public/env/desert.glb
# <set>.mjs (seeded maths, envlib.mjs) writes <set>.sculta; Sculta evaluates it strictly (watertight). src/envmodels.ts
# reads the GLB: a prop is its nodes named <prop>__<material> (pack.mjs merges Sculta's pieces).
set -e
cd "$(dirname "$0")"
SET=${1:-desert}
node "$SET.mjs"
mkdir -p ../../../public/env
nice -n 19 sculta eval --scene --strict --out "/tmp/env-$SET-raw.glb" "$SET.sculta" > "/tmp/env-$SET-sculta.log"
grep -E "^(OK|ERR)|WARN" "/tmp/env-$SET-sculta.log" || true
# (One mesh per prop and material, positions only: pack.mjs.)
node pack.mjs "/tmp/env-$SET-raw.glb" "../../../public/env/$SET.glb"
