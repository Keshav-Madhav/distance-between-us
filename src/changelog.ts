// WHAT'S NEW: the game's changes as a player would want to hear them, newest first (the menu's changelog panel).
// Add an entry at the top for each change worth telling; `date` (YYYY-MM-DD) is also what "seen" is keyed on — the
// menu's button wears a dot until the newest entry has been opened.

export interface ChangeEntry { date: string; title: string; items: string[] }

export const CHANGELOG: ChangeEntry[] = [
  {
    date: '2026-12-15',
    title: 'Huge wrecks, instant replay, and a world that lives without you',
    items: [
      'Crash at Mach 5 and up and it\u2019s an event: a rolling fireball, a column of smoke, a dust wall and a shock bubble, filmed in slow motion from a camera that can see it. Repair with R, the new REPAIR button, or wait \u2014 it repairs itself after 5 seconds.',
      'Instant replay in a race: T or the REPLAY button. The last 10 seconds through chase, trackside, drone, side and wide cameras, a timeline with your crashes marked (click to jump), PAUSE, \u23ea 2 S, and SAVE CLIP to keep a video.',
      'FREE ROAM has pilots now \u2014 couriers, wanderers, convoys, scouts, stunt crews, street racers, YAKOU\u2019s wardens and, rarely, the golden Legend \u2014 going about their routes whether you\u2019re there or not.',
      'Fly alongside one and they dare you: race to a beam, beat a stunt crew\u2019s best chain, or pull up at a street meet and race the whole ring. RACE / IGNORE as buttons or Y / N.',
      'Wave (V or WAVE) and a wanderer rides with you. Bump a convoy and its outriders come after you. Speed through YAKOU\u2019s streets and the wardens give chase \u2014 outrun them past Mach 5. PILOTS (P) lists who you\u2019ve met and how they feel about you; catch the Legend for a trophy that stays.',
      'Living-world events: sandstorm fronts, eruptions, lightning storms, meteor showers and aurora storms happen somewhere in the world. A chip says what, which way and how long; MARK (M) puts a beam on it. Storm chasers race there; scavengers circle big wrecks.',
      'Style runs in FREE ROAM: skims, close calls, rolls, loops, inverted runs and big air chain into a multiplier up to \u00d78. Your best is kept per world.',
      'Your wake: low and fast, the grass lies flat behind you, a streak is pressed into the ground, birds go up ahead, and rivers throw a rooster tail.',
      'Between events a quiet chip says what\u2019s next and when (NEXT \u00b7 SANDSTORM \u00b7 IN 3:00); a new one is announced as it starts, and a line marks the moment you\u2019re in it.',
      'Under a storm it rains on you, every strike lighting the downpour; inside a sandstorm everything sounds muffled; thunder and blasts are heard from where they are.',
      'Pilots are heard (their engines, a whoosh as one passes close), talk now and then as you ride together, react to your crashes and to strikes landing near them, waggle back when you wave and toot.',
    ],
  },
  {
    date: '2026-12-14',
    title: 'A flight HUD, and smoother parties',
    items: [
      'Flying now has a small flight HUD: the horizon with faint 10\u00b0 and 20\u00b0 lines, a bank scale, your heading, where you\u2019re really going, and your height and climb (amber with MIN close to the ground). SETTINGS \u2192 FLIGHT HUD turns it off.',
      'A roll now holds: let go of Q or E and you stay banked until you turn, instead of being rolled back level.',
      'Party: friends\u2019 ships move smoothly \u2014 no more rubber-banding when an update arrives \u2014 turn and roll on time, and hug the ground over crests and dips.',
      'Party, flying: you now see friends loop and roll (they were drawn level), and in FREE ROAM and HUNT they no longer stutter.',
      'Dogfight: shots that hit on the shooter\u2019s screen now land over Wi-Fi too.',
      'END PARTY ends the party for everyone; leaving no longer leaves you hosting one of your own.',
      'A browser that can\u2019t draw 3D now says so, instead of a white screen.',
      'MONSOON\u2019s day courses under their own darker, greener sky.',
    ],
  },
  {
    date: '2026-12-13',
    title: 'LAN party: race your friends on the same Wi-Fi',
    items: [
      'Host from the PARTY button: anyone on the same network sees a card and joins with one click. No codes, nothing to install.',
      'Race, duel, fly together in FREE ROAM — in the star system too — or dogfight in HUNT, first to 5, 10 or 20 kills.',
      'The host picks the course and the rules: bumping or ghosts, AI rivals to fill the grid, how many players. Everyone launches at the same instant.',
      'Results the same on every screen, the winner starts the next race at the back, and points add up over the evening.',
      'Over the line first? The finish camera follows a friend still racing — TAB for the next one. Joined while a race is on? WATCH THE RACE, and you\u2019re on the grid for the next.',
      'Quick chat on 1–4. If the host leaves, the next player hosts on and everyone rejoins.',
    ],
  },
  {
    date: '2026-12-13',
    title: 'Space, ships and speed',
    items: [
      'A jump drive: put a world under your nose in the star system and press J.',
      'Thrusters reworked: longer the faster you go, lighting your ship in their colour. Moons have real relief up close, the comet’s tail is smooth, and you can get closer to the star (watch for flares).',
      'Every ship rebuilt cleaner: holes closed, floating parts fixed, race numbers where you can read them.',
      'Plants and rocks redrawn: RED MESA\u2019s scrub, tumbleweeds and stones, VERDANT\u2019s pines and broadleaves, the bushes, MONSOON\u2019s crowns, CINDER\u2019s burnt snags and vents, POLAR SHELF\u2019s drifts, ice chips and its snowman — better looking and lighter to draw.',
      'Lighter to load and to run: about a megabyte less to download on the first visit, CINDER and YAKOU much lighter on modest graphics, and AUTO quality steps back up after a slow session.',
    ],
  },
  {
    date: '2026-12-12',
    title: 'A new world picker, and clean forests',
    items: [
      'The menu shows the world you picked as a banner, its own view, its name and how much of it you have raced, with every world as a thumbnail under it.',
      'Trees collide where they stand: no more invisible walls between trunks in VERDANT and MONSOON, or round YAKOU’s cedars, and FREE ROAM no longer drives you up hidden ramps into the forest.',
      'YAKOU’s shrine paths: the stone lanterns line the path instead of standing in it.',
      'DAWN BALLOONS: fewer balloons, and much bigger.',
      'Medals redrawn: a ribbon, a rim and a star, big enough to read.',
      'Faster everywhere: picking a course starts loading it at once, so START is near instant; worlds and courses load quicker; Safari on a Mac no longer starts at LOW; smoother at 120 Hz on high quality.',
    ],
  },
  {
    date: '2026-12-12',
    title: 'Playtest fixes',
    items: [
      'No more top speed: held flat out, the afterburner keeps climbing, slower and slower, past Mach 12 and on.',
      'ELITE and IMPOSSIBLE rivals race honestly — no catching up, no easing off — and THE CROSSING’s best rivals know the fast way.',
      'Your ghost runs smooth and on time, and on past the line; a photo finish against it no longer crawls.',
      'THUNDERHEAD: the fallen giants and their fire no longer fill the screen as you pass them.',
      'CLOUD FOREST: a faint column of light over the next gate.',
      'The floors no longer show a checkerboard: from the air, at speed and in the slow motion.',
      'And many smaller fixes: the menu, the results card, settings that now follow you between worlds.',
    ],
  },
  {
    date: '2026-12-12',
    title: 'Photo finish',
    items: [
      'Finish within a tenth of a second of another racer and the race slows down: a head-on shot as you come in, then a camera standing on the finish line itself.',
      'A real photo-finish print: the line’s own pixels laid out over time, both noses at the line, each with its time.',
      'Finish times are now taken at your craft’s nose.',
    ],
  },
  {
    date: '2026-12-11',
    title: 'Ties, and the new places to explore',
    items: [
      'Ties: finishers in the same millisecond share the place; a fourth decimal shows who was really ahead.',
      'Every new race’s place is now in its world’s FREE ROAM and HUNT: LOST CITY, CLOUD FOREST, FLASH FLOOD, BLACK ICE, EJECTA, SULPHUR SPRINGS, DAWN BALLOONS, THE CROSSING and GIANTS.',
      'Multi-lap courses show only the gates of the lap you are on.',
    ],
  },
  {
    date: '2026-12-10',
    title: 'Speed, and RE-ENTRY',
    items: [
      'More feel of speed: the camera pulls back as you go faster, quicker speed lines, streaks on the ground.',
      'RE-ENTRY (ORBIT): from 160 km up, through a derelict station’s wreckage and the burn, down to a runway.',
    ],
  },
  {
    date: '2026-12-08',
    title: 'Nine new races',
    items: [
      'MONSOON: LOST CITY, CLOUD FOREST and FLASH FLOOD.',
      'CINDER: EJECTA and SULPHUR SPRINGS. VERDANT: GIANTS and DAWN BALLOONS.',
      'POLAR SHELF: BLACK ICE. RED MESA: THE CROSSING.',
    ],
  },
  {
    date: '2026-12-06',
    title: 'YAKOU',
    items: [
      'A sixth world: one neon Japanese city, always night — the old town, the bay, the rain quarter and the shrine hills.',
      'Its races: SKYWAY, BULLET LINE, LAST TRAIN, MIRROR BAY, SENBON through a thousand torii, and more.',
      'Each world has its own menu music.',
    ],
  },
  {
    date: '2026-12-05',
    title: 'Space',
    items: ['A star you can see the face of, seven moons, a comet and an asteroid belt to fly through.'],
  },
  {
    date: '2026-11-30',
    title: 'AVALANCHE',
    items: ['A POLAR SHELF downhill: outrun the avalanche loosed behind the grid.'],
  },
  {
    date: '2026-11-29',
    title: 'AURORA',
    items: ['The first ORBIT race: one lap of POLAR SHELF’s auroral oval, flown in low orbit.'],
  },
]

/** The newest entry's date: the menu's dot shows until it has been opened. */
// (Date and title: two entries on one day — the dot came back only for a new date.)
export const CHANGELOG_LATEST = CHANGELOG[0].date + ' ' + CHANGELOG[0].title
