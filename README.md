# The Gaffer

A 3D football management game for your phone. It runs in the browser, installs like an app and works with no connection.

Every match is a real simulation: 22 players and a ball with spin, drag and bounce, stepped 60 times a second (the ball 120). Nothing is scripted. Change your tactics and the players react on the next step.

## Play

- **Online:** https://moniversity23.github.io/Gaffer/ (see *Publishing* if this shows a 404)
- **On your computer:** `npm install`, then `npm run dev`

On Android, open the link in Chrome and choose *Install app*. On iPhone, use Safari's *Add to Home Screen*. The first visit downloads about 15 MB, then the game no longer needs the network.

## What is in it

- **Matches.** Full 3D with broadcast, tactical, sideline, behind-goal, ball and player cameras, automatic replays, VAR, extra time and penalties. Watch everything, extended highlights, key moments, a 2D pitch with written commentary, or skip to the result. All of them play the same match, at 1x, 2x, 3x or 4x. Changes you make on the touchline last for that match only.
- **Commentary.** Two recorded voices that name players and clubs and only talk about what is in the event log.
- **Players.** About 7,300 people with 36 attributes. Each has one face, built from their background, age and build, and used on the pitch, on the card and in every list. Names come from about 3,000 first names and surnames, and pairs that belong to well-known footballers are never used.
- **Career.** 256 clubs in 8 countries, two divisions each, cups, two continental competitions, a Nations Cup, transfers, loans, clauses, agents, rival bids, scouting with incomplete information, five regional academies, training, finances, buildings, staff, a board that can sack you, job offers, awards and a Hall of Fame.
- **Your own club.** Name it, design the kits and the badge, create your coach, and start with a poor club at the bottom of the lowest division. Or take over any of the 256.
- **Home page.** Your star players in a floodlit ground, the next match with your chance to win and a tip on the opponent, board objectives, manager level, a daily challenge, squad cards, academy and scouting.
- **Difficulty.** Harder levels give you better opposing coaches. They never touch a player's ability.
- **Saves.** Automatic, after every change and when you leave the app, including halfway through a match. Export a career to a file in Settings.

Every club, player and competition is invented.

## How it is built

TypeScript, Three.js (WebGL 2), React, Vite.

| Folder | What it does |
| --- | --- |
| `src/engine` | Ball physics, player movement, decisions, laws of the game, AI coaches. No rendering, fully deterministic |
| `src/match` | The director: runs the engine ahead, rewinds to the start of each key moment, and hands it to the cameras |
| `src/render` | Stadium, crowd, footballers, animation, cameras, portraits |
| `src/audio` | Crowd layers, the commentary box and the menu music |
| `src/world` | Everything between matches |
| `src/state` | IndexedDB saves, migrations, autosave |
| `src/ui` | Screens |
| `tools` | Calibration, headless seasons, screenshot scripts, asset pipeline |

Useful commands:

```
npm test                                   # physics, engine, director, career and save tests
npm run build                              # production build in dist/
npx tsx tools/calibrate.ts 20 74 74        # 20 matches, average numbers
npx tsx tools/career.ts 5 20               # 5 seasons in charge of club 20
npx tsx tools/director.ts extended 3       # 3 matches through the highlights director
python3 tools/music.py OUT_DIR              # play the music again into wav files (needs numpy)
```

## Publishing

Every push to `main` tests the game, builds it and puts the result on the `gh-pages` branch. If the site shows a 404, open **Settings → Pages**, choose **Deploy from a branch**, then `gh-pages` and `/ (root)`.

## Credits

- Body shapes, faces and skins: [MakeHuman / MPFB](https://static.makehumancommunity.org/) and HumanForge, CC0
- Face detail: three heads of invented people made with [Tripo AI](https://www.tripo3d.ai/), refitted to the game's own model
- Movement: The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
- Commentary voices: Kokoro-82M, Apache 2.0
- Music: written for this game in `tools/music.py`, which plays every note itself. No samples and no outside recordings, so there is nothing to license
- Typefaces: Barlow and Kaushan Script, SIL Open Font License
