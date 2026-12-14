# Internet play — ideas (2026-12-14, not built)

The user asked "if i wanted to do real multiplayer over net, how possibly would i", then "ideate but dont build yet".
This is the ideation. Nothing here is implemented beyond what the LAN party already has.

## Where the LAN party already stands
- Signalling already crosses the internet: notes and WebRTC offers go through public MQTT brokers and Nostr relays,
  sealed with AES-GCM per room (`src/net/lanid.ts`, `finder.ts`, `mqtt.ts`, `nostr.ts`).
- Rooms are keyed by the network's public address (`lanRooms()`), which is why only the same network sees a party.
  A second kind already exists: `codeRoom(code)` — the same machinery with a code as the secret — and
  `Party.look(code)` accepts one. No UI uses it (only `?relay=dev`).
- Connections use STUN only (Google, Cloudflare). No TURN.
- Topology: a star through the host; states batched every 33 ms, distance-rated (≤ 3 km every tick, ≤ 15 km every 3rd,
  beyond every 8th).
- Netcode measured at up to 90 ± 50 ms and 3% loss (`tools/netlab/mpsmooth.mjs`, `?netsim=`): friends extrapolated
  and sprung, attitude sent, rounds time-stamped and swept. Finishes are owner-timed (fair at any latency). Race start:
  `goAt` 4.6 s ahead (0.6 s in FREE ROAM / HUNT), plenty for any internet round trip.
- Rules default `max: 16`.

## The three gaps

### 1. Finding a party from another network
- **Invite link** (the base). The host's drawer gets COPY INVITE LINK: `…/#p=<random 128-bit secret, base64url>`. The
  secret seeds `codeRoom`; the host posts its note in its LAN rooms and the link room; opening the link calls
  `look(secret)` and goes straight into the existing join flow (joining card, 12 s timeout). Fragment, not query: it
  never reaches GitHub Pages' logs. Valid while the party lives. Fits the user's dislike of codes: nothing to type.
- **Remembered friends** (the nice one). After you've raced someone once, both machines keep a shared pair secret
  (made during that party, stored in localStorage). Each machine listens in its friends' pair rooms too, so next time
  "RAJ is hosting — JOIN" appears from anywhere, no link. Cheap: one more broker topic per friend. A FRIENDS list in
  the drawer to rename / forget. Privacy: a friend can see when you host — say so, and make it switchable.
- **Public party browser** (later, maybe never): open parties listed in a public room. Strangers bring griefing and
  cheating questions the friends-only design doesn't have to answer.

### 2. Getting through routers
- STUN works for most home routers. It fails when both sides sit behind strict NATs: many mobile carriers
  (carrier-grade NAT), some offices and campuses. Those pairs need a **TURN** relay.
- Options: self-hosted coturn on a small VPS (a free-tier VM where one exists), or a hosted TURN service with a free
  tier (Cloudflare, Metered — check their current limits before relying on them).
- Credentials: static TURN credentials in a public client get found and abused. Better: a tiny serverless endpoint
  (a Cloudflare Worker on the free plan) that mints short-lived credentials. That would be the project's first
  server-side piece — GitHub Pages stays the host.
- Show the link type per member in the roster: DIRECT / RELAYED (from the selected ICE candidate pair), so a slow
  friend can be explained.
- Option "hide my address" (`iceTransportPolicy: 'relay'`): WebRTC shows peers each other's IP. Fine among friends;
  worth a switch if public parties ever happen.

### 3. Distance, bandwidth, the host's line
- Through the host, guest → guest is two hops plus the host's frame. Over the internet that doubles what LAN hid.
  - **Mesh for small parties** (≤ 6–8): states go peer to peer (one hop), lobby and events stay through the host.
    Each player's upload is tiny (7 peers × 64 B × 30 Hz ≈ 13 KB/s). Costs more connections and more pairs that might
    need TURN.
  - **Best host**: suggest whoever has the lowest worst ping to the others (pings are already measured and shown).
    Host migration exists.
- Host upload in the star (states 64 B, 30 Hz):

  | players | host upload |
  |---|---|
  | 8 | ~0.75 Mbit/s |
  | 16 | ~3.5 Mbit/s |
  | 32 | ~15 Mbit/s |
  | 64 | ~60 Mbit/s |

  For internet parties keep the 16 cap; for more, slim the packet (positions need float32 or keyframe deltas; velocity
  int16 at 0.25 m/s covers ±8 km/s; heading/bank/pitch int16; ~30 B is realistic) and keep rating far ships down.

## Game rules that feel different over the internet
- **Bumps** are resolved on each screen separately; at 100 ms+ the two screens disagree about who hit whom. Default
  internet parties to GHOST contact above ~80 ms worst ping (the host can still pick BUMP).
- **Dogfight**: the victim judges guns from time-stamped rounds (rewind capped at 0.3 s). Past ~150 ms, "hit behind
  cover" complaints start — the usual favour-the-shooter trade. Missiles are shooter-judged already.
- **Far apart** (other continents, 150 ms+): friends drawn tens of metres off at Mach 6. Say so on the grid ("HIGH
  PING") rather than pretend.
- **Trust**: owner-timed finishes could be faked from devtools. Fine among friends; a reason not to do public ranked
  play without a server.

## Testing
- `?netsim=` presets: same city (25 ± 10 ms, 0.5%), same country (60 ± 20, 1%), another continent (180 ± 40, 2%);
  `mpsmooth.mjs` and `mphunt.mjs CROSS=1` under each.
- Real: one machine on a phone hotspot (carrier NAT: the TURN test), one on home Wi-Fi; the Windows VM on its own NAT;
  then a friend in another city.

## A possible order (when it's built)
1. Invite link (reuses `codeRoom` / `look(code)`), DIRECT / RELAYED chip, netsim presets. Most pairs work.
2. TURN fallback with short-lived credentials (one Worker).
3. Remembered friends — no links after the first time.
4. Internet defaults: GHOST above ~80 ms, HIGH PING note, best-host suggestion; mesh states for ≤ 8; slimmer packets.
5. Maybe: a public party browser.

## Decisions for the user
- Remembered friends: wanted? (Friends can see when you host.)
- TURN: self-hosted or a hosted free tier; is a Cloudflare Worker for credentials acceptable?
- Internet contact default (GHOST above a ping threshold?) and the party cap.
- Public parties with strangers: ever?
