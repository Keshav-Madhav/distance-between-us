// POLAR SHELF's (and a mountain's) ice chips in Sculta — scatter, pure decoration (never collided with). The old chip
// was a regular octahedron (8 triangles) half sunk: above the ground, the same upright pyramid in its thousands. This one
// is a chunkier four-sided pyramid, its point leaning off-centre and its base longer one way (6 triangles: the buried
// lower half is gone). (Round 1 tried two thin shards a chip — the critics read paper fins and sharks, 0–21: back to a
// pyramid's volume.) Game (x, y, z) is Sculta (x, −z, y). Run: node ice.mjs → ice.sculta (build.sh builds the GLB).
import { writer } from './envlib.mjs'

const W = writer('Ice chips')
const { emit } = W
emit('def ice(p) = p | mat("ice", color=(0.5, 0.68, 0.86))')
emit('')
// (The old chip above the ground: 0.6 × 0.52 across, its point 0.34 up.) Leaning 16° and turned, the base 0.62 × 0.5.
emit('chip_a__0 = ice(cone(0.31, 0, 0.36, segs=4) | scale(1.05, 0.85, 1) | rot(16, -8, 0) | move(0.02, 0, 0.13))')
emit('')
W.save(new URL('./ice.sculta', import.meta.url).pathname)
