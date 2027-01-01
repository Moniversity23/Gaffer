# The Gaffer

A 3D football management game for your phone. It runs in the browser, installs like an app and works with no connection.

Every match is a real simulation: 22 players and a ball with spin, drag and bounce, stepped 60 times a second (the ball 120). Nothing is scripted. Change your tactics and the players react on the next step.

## Play

- **Online:** https://moniversity23.github.io/Gaffer/ (see *Publishing* if this shows a 404)
- **On your computer:** `npm install`, then `npm run dev`

On Android, open the link in Chrome and choose *Install app*. On iPhone, use Safari's *Add to Home Screen*. The first visit downloads about 18 MB, then the game no longer needs the network.

## What is in it

- **Matches.** Full 3D with broadcast, tactical, sideline, behind-goal, ball and player cameras, automatic replays, VAR, extra time and penalties. Watch everything, extended highlights, key moments, a 2D pitch with written commentary, or skip to the result. All of them play the same match, at 1x, 2x, 3x or 4x. Changes you make on the touchline last for that match only.
- **Tactics.** Twenty formations with four versions each (classic, attack, control, solid). Tap a player to say what he does with the ball and without it, or drag him to the place you want him in. A coach says in plain words what a set-up does well and what it risks. During a match two players can trade places on the pitch.
- **Commentary.** Two recorded voices that name players and clubs and only talk about what is in the event log.
- **Players.** About 7,300 people with 36 attributes. Each has one face, built from their background, age and build, and used on the pitch, on the card and in every list. Names come from about 3,000 first names and surnames, and pairs that belong to well-known footballers are never used.
- **Career.** 256 clubs in 8 countries, two divisions each, cups, two continental competitions, a Nations Cup, transfers, loans, clauses, agents, rival bids, scouting with incomplete information, five regional academies, training, buildings, staff, a board that can sack you, job offers, awards and a Hall of Fame.
- **Contracts.** One page, beside the letters, for everybody whose deal ends this season: first team, youth team and men on loan. Talk to each one yourself or hand him, or all of them, to your assistant. Nobody under 20 leaves for nothing, and your assistant names every boy who would go a season ahead. A man who grew up with you and has no club can come home with no fee.
- **A youth team.** It has its own coach, a league of eight clubs, a page with goals, assists and ratings for every boy and for the whole league, and four prizes of its own after the final.
- **Award nights.** The Golden Crown and the Young Player of the Year, each with five nominees, a vote, questions from the press, a stage and a speech by the winner.
- **One balance.** Fees, wages, buildings and everything else come out of the same money. The Money page shows a season ahead, line by line, and what you can spend without running dry.
- **Business.** Sponsors for the shirt, the kit and the ground who each pay in their own way, ticket prices, a club shop and marketing campaigns that work better at the right moment.
- **Your own players cost less.** A man you found or developed asks for less than a stranger would. A bargain sells for his full price only after he has played for you.
- **An assistant.** Says what matters most today, judges the letters, suggests changes before and during a match, and takes over whole jobs if you let him.
- **Deadline day.** The last day of each window, hour by hour, with calls for your men, late chances and rival bids.
- **The rescue of the day.** Every day another team in trouble, with half an hour left. It is the same match for everybody, there are three stars to win and three tries to do it, and seven days in a row bring a talent to your academy.
- **A rival coach.** One coach in your league takes it personally. He remembers what you said about him, prepares for you, wants the players you want, and follows you when you move.
- **Clubs that think.** The others buy for the places where they are weak, sell what they do not need, respect their own books and learn how you play.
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
npx tsx tools/money.ts own 5 busy          # where the money comes from and goes over 5 seasons
npx tsx tools/director.ts extended 3       # 3 matches through the highlights director
python3 tools/music.py OUT_DIR award        # play the award-night sounds again into wav files (needs numpy)
```

## Publishing

Every push to `main` tests the game, builds it and puts the result on the `gh-pages` branch. If the site shows a 404, open **Settings → Pages**, choose **Deploy from a branch**, then `gh-pages` and `/ (root)`.

## Credits

- Body shapes, faces and skins: [MakeHuman / MPFB](https://static.makehumancommunity.org/) and HumanForge, CC0
- Face detail: three heads of invented people made with [Tripo AI](https://www.tripo3d.ai/), refitted to the game's own model
- Movement: The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.
- Commentary voices: Kokoro-82M, Apache 2.0
- Songs in the menus (`s1`, `s2`) and the front page picture: brought in by the owner of this repository. Award-night sounds (`roll`, `fan`): written for this game in `tools/music.py`, which plays every note itself
- Typefaces: Barlow and Kaushan Script, SIL Open Font License
