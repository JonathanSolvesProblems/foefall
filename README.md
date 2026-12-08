# Foefall

**Every monster shows where it will strike. Make them strike each other.**

Foefall is a daily tactics puzzle for Reddit, set in the world of [Orvandel](https://play.jonathansolvesproblems.com), my browser MMORPG. Each day a new trial goes up in the subreddit: a small board, a few monsters whose strikes are marked on the ground, and one to three heroes who can shove, hurl, drag, swap or drop a star. You get one turn. When you press Strike, every monster strikes at the same moment. Clear the board with every hero standing and every lamp lit.

Most trials can be won more than one way, and the subreddit hunts for all of them together. The first redditor to find each way gets their name on it.

**Play it:** [r/Foefall](https://www.reddit.com/r/Foefall/). Today's trial is the pinned post at the top: open it and tap Begin. It plays inside the post, on mobile or desktop, with no account needed to play (an account saves your streak and puts your name on the ways you find).

**Watch it:** the [59-second demo](https://www.youtube.com/watch?v=JVedK9vvRl8), the [Short](https://www.youtube.com/shorts/lOWL17hr1gk), and the full build write-up on [my blog](https://jonathansolvesproblems.com/blog/foefall-daily-tactics-puzzle-reddit-devvit/).

| | |
|---|---|
| [![Foefall demo video, 59 seconds](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/video-demo.jpg)](https://www.youtube.com/watch?v=JVedK9vvRl8) | [![Foefall Short: MMO turned daily puzzle](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/video-short.jpg)](https://www.youtube.com/shorts/lOWL17hr1gk) |
| The demo: a trial played on Reddit, the player requests that shaped it, the Gauntlet and the Vigil. | The Short: from Orvandel to a daily Reddit puzzle. |

It is a port: Foefall takes Orvandel's world, its four nations, its hero classes, its creatures and the mechanic it is built on (big attacks marked on the ground before they land) and turns them into a bite-sized daily game built for Reddit.

| | |
|---|---|
| ![Every monster shows where it will strike](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/01-every-monster-shows-where-it-will-strike.png) | ![The forecast reads every tap](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/03-the-forecast-reads-every-tap.png) |
| Today's trial, pinned at the top of r/Foefall. It plays inside the post. | Every red tile is a strike that will land, and the forecast updates on each tap. |
| ![The subreddit hunts every way](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/07-the-subreddit-hunts-every-way.png) | ![Built with its players](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/09-built-with-its-players.png) |
| After a clear: the hunt for every way, with each way's first finder by name. | Players on r/IntoTheBreach asked for hover tips and a harder mode. Both shipped the same day. |
| ![The Gauntlet: six in a row](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/10-the-gauntlet-six-in-a-row.png) | ![Build one for the subreddit](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/13-build-one-for-the-subreddit.png) |
| The Gauntlet: six floors, three lives, one run a day, no forecast. | Build a trial for the subreddit. The solver checks it, and you clear it yourself to post it. |
| ![The Vigil: one long night](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/11-the-vigil-one-long-night.png) | ![Stuck? One first step](https://raw.githubusercontent.com/JonathanSolvesProblems/foefall/main/preview/12-stuck-one-first-step.png) |
| The Vigil: one long night on one board. Survivors re-aim, more arrive, lamps go out. | After three misses, a nudge marks one hero's first move toward a way not found yet. |

<sub>All 14 in [`preview/`](https://github.com/JonathanSolvesProblems/foefall/tree/main/preview). Regenerate with `npx tsx tools/gallery.ts` while `npm run local` is running.</sub>

## How to run it

Requires Node 24 or newer and a Reddit account with [Devvit](https://developers.reddit.com) access.

```bash
npm install
npm test              # rules, solver, every scheduled trial, and the game state
npm run local         # local preview at http://127.0.0.1:5199/splash.html?user=you (mock Reddit, real game logic)
npx tsx tools/device-check.ts   # touch play at three phone sizes and a laptop window, plus a logged-out player (needs npm run local)
npx tsx tools/forge-check.ts    # build, prove, post and play a player-built trial (needs npm run local)
npx tsx tools/a11y-check.ts     # axe (WCAG 2.1 AA) on every screen, plus contrast sampled behind the glyphs where axe cannot measure (needs npm run local)
npx devvit login
npm run dev           # devvit playtest in your test subreddit
npm run deploy        # type-check, test, devvit upload
```

In the subreddit, a moderator can use the menu item **Foefall: post today's trial**. After that, the scheduler posts each day's trial at 00:01 UTC.

## How to play

1. **Read the board.** Red hatched tiles are where the monsters will strike. Every monster strikes when you press Strike, all at once.
   - **Duskfield Wolf** bites the tile it faces (the small triangle on its ring).
   - **Thornback Boar** shakes thorns onto all four sides.
   - **Shardrunner Thief** throws a knife that hits the first thing in its path (the dashed line).
   - **Cinder Acolyte** calls fire down in a cross two tiles ahead.
2. **Move your heroes.** Tap a hero, tap a gold dot to walk, then tap a ringed target to use its ability. To use it without walking, tap a ringed target straight away, or tap the hero itself first if the target is another hero. Tapping the hero again (or Wait) ends its turn without one. Tapping another hero who has not acted switches to them. Hold a finger on anything (or point at it with a mouse), or tap a monster, lamp, rock or chasm you cannot act on, and the line under the board says what it is and who strikes that tile, and a monster's own strike lights up while the rest dim. Hold or point at a ringed target and the board previews the ability: where both pieces end up and the new forecast, in a dashed gold frame, until you tap to do it. Players asked for both on 30 November.
   - **Vanguard** (Shield Bash): shove an adjacent creature one tile.
   - **Reaver** (Hurl): throw an adjacent creature over your head to the far side.
   - **Gloamhunter** (Tetherline): hook the first creature in a line and drag it to you.
   - **Hexweaver** (Unwrite): swap places with anyone within 3 tiles.
   - **Shardcaller** (Starfall): drop a star on a creature 2 or 3 tiles away.
3. **Watch the forecast.** The line above the board updates on every tap: how many monsters will fall, whether a hero will be struck, whether the lamp stays lit. A crossed-swords badge marks each monster that will fall. When the forecast turns gold, press **Strike**.
4. **Small print.** A creature shoved into rock, a lamp or another creature takes 1. Shoved or dragged onto a chasm, it falls. Monsters with two red pips need two hits. A hero struck by anything falls. Undo is free; only Strike counts as a try.

First-time players get a one-move warm-up with hints before the day's trial.

### The week follows the moon

| Day | Moon | Feel |
|---|---|---|
| Monday | New Moon | Gentle: one hero, two monsters |
| Tuesday | Waxing Crescent | Easy: one hero, three monsters |
| Wednesday | First Quarter | Steady: two heroes |
| Thursday | Waxing Gibbous | Tricky |
| Friday | Full Moon | Hard |
| Saturday | Broken Moon | Fiendish: three heroes, up to five monsters |
| Sunday | Waning Moon | Many paths: three to six ways to win |

## What makes it a Reddit game

- **Build a trial.** After a clear, any redditor can build their own trial: place monsters (tap again to turn them), rock, chasms, lamps and up to three heroes, and the forecast shows every strike as you build. The solver checks it can be won and counts its ways. Then the maker has to clear it themselves before it can be posted, so no impossible trial ever reaches the feed. It goes up as its own post, with its own hunt for every way and its own first clears. Three trials per player per day.
- **The Gauntlet.** A daily run for players who want more than one trial, and a harder one: six trials in a row, climbing from the New Moon to the Broken Moon, with three lives and no forecast. The strike tiles still show, but not how they play out, so you read the board yourself (players who love Into the Breach asked for something more punishing). A failed Strike costs a life and that floor is tried again; the run ends when the lives run out or the sixth floor falls. Everyone gets the same six floors that day and one run each, saved as they go, with a board of the day's deepest runs and a chalk mark for the result in the day's thread. Open it from the feed card's Gauntlet button or the win card. A player asked for "a progression mode" the day after launch. The floors (`src/server/gauntlet.json`, from `tools/gen-gauntlet.ts`) are solver-checked like the season, and the server replays every Strike before a run moves on.
- **The Vigil.** One long night on one board, for players who want choices that carry over. Each wave is an ordinary turn, but the board the last wave left is the board you play next: monsters that live walk up to two tiles and take new aim at a hero or a lamp, new ones come in from the edge (more as the night goes on), and a lamp that goes out is gone. The vigil ends when a hero falls, when the last lamp goes out, or at dawn after 30 waves, and the score is how many monsters fell. So a wave has no single answer: fell two now and lose a lamp, or keep every lamp lit and leave a Boar standing into the next wave. Every wave is checked before it is shown, so there is always a way to keep every hero standing and lose at most one lamp; the night can close in, but never all at once. Everyone starts the same night, one vigil each, saved wave by wave, with a board of the longest vigils and a chalk mark for the result in the day's thread. The server builds every next wave itself from a seed of the day and the wave (`src/shared/vigil.ts`), so a score can only come from real play. A player on a 7-day streak said the daily had become "a bit boring ... because it's a puzzle, there is also no choice, and thus, no tactics" and asked about "a more endless approach"; another had asked for more than one turn on launch day. `tools/vigil-sim.ts` plays it with three bots to set the pace: over ten nights, one that only dodges usually lasts 3 to 6 waves, a random safe line 5 to 10, and a greedy one that fells the most while keeping its lamps 9 to 25.
- **Community pick.** Every Sunday the scheduler posts the week's best-liked player-built trial again as the community pick, with its own flair, so the subreddit's best work reaches everyone who missed it. It needs at least one upvote beyond the maker's own, and no trial is picked twice. Mods can also post it from the subreddit menu.
- **A nudge when stuck.** After three failed tries, the loss card offers to show a first step: one hero's opening move from a way you have not found yet, marked on the board and named in words. It is worked out by the same solver in your browser, and it disappears once that hero has acted.
- **The hunt.** Each trial has a known number of ways to win. The post shows how many the subreddit has found, and each found way carries the name and avatar of the first redditor who found it. Unfound ways stay locked.
- **Chalk marks.** After a clear, one button leaves your result in the day's thread (your name, try count, ways found, streak, nation) as a reply under the post's one stickied comment, which is the pattern Reddit's user-actions guide asks for. The comment is a user action: once the app is approved it posts from your account, and until then Reddit posts it from the app account for everyone but the app's owner, so the text always names you. One per post, plus one more each time you find another way. The way itself is never spelled out, so the thread stays spoiler-free.
- **Nations and flair.** Pick one of Orvandel's four nations after your first clear. Your nation and streak become your user flair, and every clear adds to your nation's tally for the day.
- **Streaks.** A streak counts consecutive days you cleared that day's trial.
- **First to clear.** Each post has a leaderboard of the day's first clears, by tries.
- **Daily posts.** The scheduler posts the new trial every day at 00:01 UTC and pins it to the top of the subreddit, unpinning the day before; old posts stay playable but do not count toward streaks. Each post gets flair: "Daily · Gentle" through "Daily · Fiendish", coloured by difficulty, or "Built by a player", so the subreddit can filter by either.
- **Journeys.** The game reports Devvit Journeys events: app ready, journey start on the first action, progress per hero action, interactions (undo, help, chalk mark), and journey end with the win and try count.

## How the trials are made

Trials are generated backwards, so every one can be won:

1. Place monsters so that, striking at once, every one of them is hit.
2. For each hero, undo one use of its ability (un-shove, un-hurl, un-pull, un-swap, or add the health a falling star will take).
3. Scatter the heroes within walking distance and set lamps where doing nothing would put them out.

Then an exhaustive solver (`src/shared/engine/solver.ts`) plays every order of heroes, every reachable tile and every target. A trial is kept only if it can be won, cannot be won by doing nothing, needs every hero, and has the number of ways its weekday calls for. Difficulty bands come from the share of distinct endings that win, measured with `tools/calibrate.ts`. The season (`src/server/season.json`, 120 days from 15 November 2026) is checked again by `npm test`, which re-solves every day and asserts its ways.

The server replays every claimed turn with the same rules engine before recording it, so the client's verdict is never trusted.

## Data

Foefall stores, per player, a try count, the ways they found, a streak and a nation, and per day the first finder of each way and the first clears. Following the Devvit Rules, every key that holds a username, user id or avatar expires 30 days after its last write, and deleting a trial's post removes what the app stored about that post. No data leaves Reddit.

On a test subreddit (name ending in `_dev`), every upload runs a self-check on Reddit: it plays a known winning line for today's trial as a throwaway player on a scratch day, through the real Devvit Redis, and logs `[selftest] ok` or `[selftest] FAIL` with the reason. It also plays the Gauntlet's first floor and the Vigil's first wave there, and reads both runs back.

## Layout

| Path | What it is |
|---|---|
| `src/shared/engine/` | Rules, solver, generator, seeded RNG |
| `src/shared/game.ts` | Tries, ways, first finders, streaks, nations, leaderboard, player-built trials, over a small key-value interface |
| `src/shared/forge.ts` | Validation for player-built trials: limits, the maker's proof, and the solver check |
| `src/shared/gauntlet.ts`, `src/shared/vigil.ts` | The Gauntlet's saved runs, and the Vigil: how monsters walk and aim, how waves arrive and are checked, saved runs and the board |
| `src/server/` | Devvit Web server (Hono): API, Journeys endpoints, scheduler, menu, install trigger |
| `src/client/` | The splash (inline in the feed) and the game (expanded), React and SVG |
| `tools/` | Season generator, calibration, local preview, screenshot harness, icon renderer |
| `preview/` | The 14 gallery slides, in story order (written by `tools/gallery.ts`), and the two video thumbnails |

## What's next

- **More monsters and heroes.** Each new strike shape or ability multiplies the boards the generator can make, so the daily trials keep changing without leaving the one-turn format.
- **More kinds of night.** The Vigil's monsters walk and aim by one simple rule; tougher monsters with two health, and nights with their own twists, are the next step once players have had a few nights with it.
- **Chalk marks from each player's own account.** That switches on once the app is approved; until then each comment names its player.
- **Discovery for r/Foefall** after the hackathon, and streak reminders if the game qualifies for Reddit's notification program.

## Credits

- World, nations, classes and creatures: Orvandel, by Jonathan Andrei.
- Shaped by players in its first days: u/HitcherUK (hover tips), u/SurprisingJack (the Gauntlet and the Vigil), u/Taek-D (the ability preview), u/Cloudy_Customer (a clearer board and terrain), u/megaglacial (the Gauntlet's hard mode), u/star75legacy (more than one turn, now the Vigil), u/Same_Wave_2593 (each ability explained on its hero card, rocks drawn above the danger tint) and u/saurabh42 (a win card that stops offering "Hunt another way" once every way is yours, with the Gauntlet and the Vigil moved up under its buttons).
- Icons: [game-icons.net](https://game-icons.net) by Lorc, Delapouite, Caro Asercion and DarkZaitzev, CC BY 3.0.
- Fonts: Cormorant Unicase and Alegreya Sans, SIL Open Font License.
- The board, moon, terrain and app icon are drawn in code.
