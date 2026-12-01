# Foefall: Devpost submission

Updated 29 November 2026 with the first real numbers from r/Foefall and the first player quote (evidence:
`broll/evidence/`). One thing is still open and marked `[X]`: the YouTube link for the video. Numbers are refreshed from the `[stats]` line
(`npx devvit logs r/Foefall foefall --since 1h` after an upload) on 5 December. Final values go in the fenced blocks only.

## Project name

```
Foefall
```

## Elevator pitch (200 characters max)

```
Every monster shows where it will strike. Make them strike each other. A daily tactics puzzle ported from my MMO Orvandel, where the subreddit hunts every way to win.
```

## Port note (the form asks ports to say so)

```
This is a port. Foefall brings the world, nations, hero classes, creatures and signature combat mechanic of Orvandel, my browser MMORPG (play.jonathansolvesproblems.com), to Reddit as a daily game. I own Orvandel and all of its IP. The Devvit app was built new for this hackathon from 15 November 2026.
```

## Story

### Inspiration

In Orvandel, the MMO I have been building, the big attacks are marked on the ground before they land. You see the circle, the cone, the line, and you step out. Foefall turns that around: one board, one turn, every strike marked in advance, and the only way to win is to make the monsters hit each other.

### What it does

A new trial goes up in the subreddit every day and is pinned to the top. Each monster shows the tiles it will strike: the Duskfield Wolf bites the tile it faces, the Thornback Boar shakes thorns on all four sides, the Shardrunner Thief throws a knife at the first thing in its path, the Cinder Acolyte calls fire two tiles ahead. Your heroes each move once and use one ability: shove, hurl, drag, swap, or drop a falling star. Then you press Strike and every monster strikes at the same moment. Clear the board with every hero standing and every lamp lit.

A forecast above the board updates on every tap, so you always see who will fall before you commit. Undo is free; only Strike counts as a try. First-time players get a one-move warm-up with hints, and after three failed tries you can ask for a first step: one hero's opening move from a way you have not found yet, marked on the board.

Most trials can be won more than one way, and that is the Reddit part. The post shows how many ways the subreddit has found, and the first redditor to find each way gets their name and avatar on it. After a clear you can leave a chalk mark in the day's thread (your name, try count and ways found, with no spoiler), pick one of Orvandel's four nations for your flair, and build a trial of your own: place the monsters, check it with the solver, clear it yourself to prove it, and post it for everyone to hunt. Every Sunday the week's best-liked player trial goes up again as the community pick.

The week follows the moon: gentle under the New Moon on Monday, hardest under the Broken Moon on Saturday, and many paths on Sunday.

On 29 November, the day I shared it on r/IntoTheBreach, today's trial had 7 players: 6 cleared it and together they found all 5 of its ways, leaving 8 chalk marks in the thread. One of them, u/HitcherUK, cleared it on try 5, came back to find a second way, and replied: "I'm hooked as you can probably tell. :)" By that evening players had gone back through the archive too: r/Foefall logged 42 plays, 40 clears, 27 of the 32 ways found across the first 16 trials, 21 chalk marks and the first player-built trial, which another redditor cleared and chalked the next day. [X: refresh on 5 December]

### How I built it

Devvit Web: an inline launch screen in the feed and an expanded game view, both React and SVG, over a Hono server with Redis. The scheduler posts each day's trial at 00:01 UTC, flairs it by difficulty and pins it. Chalk marks are user-action comments, replies under one stickied comment per post, which is the pattern Reddit's user-actions guide asks for. Until the app is approved, Reddit posts them from the app account for everyone but me, so each one names its player in the text. The app sets user flair for nation and streak, and a player-built trial becomes its own interactive post with its own hunt.

Every trial is generated backwards so it can be won: monsters placed so their strikes land on each other, then each hero's ability undone once, then the heroes scattered. An exhaustive solver then plays every order of heroes, every tile and every target, and keeps a trial only if it can be won, cannot be won by doing nothing, needs every hero, and has the number of ways its weekday calls for. The server replays every claimed turn with the same rules before recording it, so a client cannot claim a win it did not play.

Following the Devvit Rules, every key that holds a username or avatar expires 30 days after its last write, and deleting a trial's post deletes what the app stored about it.

### Challenges I ran into

The first rules had monsters strike one after another. Before writing a test I worked out that the last monster to strike could then never be hit, so a full clear through strikes was impossible. Making every monster strike at the same moment fixed it and made the board easier to read.

A playtest on a real phone showed that tapping your second hero, with the first selected, used an ability on it instead of selecting it, and two of one Sunday's five ways could not be entered by tapping at all. All input now goes through one set of rules, and a test plays every way of all 120 trials by taps alone.

### Accomplishments that I'm proud of

- 120 days of trials, each checked by the solver, with `npm test` re-solving every one and playing every way by taps.
- Played end to end on a real Galaxy S24 in the Reddit app, from the feed card to a win and a chalk mark in the thread.
- On its first shared day, the subreddit found every way through the trial within hours.

### Built from player feedback

The day after launch u/HitcherUK asked: "Hover tips would be a great addition to show enemies attack area, info about the terrain, etc." It shipped that night. Point at anything with a mouse, or tap a monster, lamp or rock on a phone, and the line under the board says what it is, which way it faces and who strikes that tile, while that monster's own strike lights up and the others dim. The next morning u/SurprisingJack, who had played every trial so far, wrote: "I wish there was also a progression mode. I just love rogue likes so much." That became the Gauntlet the same day: a daily run of six trials climbing from the New Moon to the Broken Moon, three lives, one run each, with a board of the deepest runs and a chalk mark for the result. That afternoon u/Taek-D, another hackathon builder, played #16 and wrote that the live forecast line "is the best part: it turns guessing into planning", and asked for two things: a clearer way to read a monster's strike, and "a ghost preview of where both pieces end up" for the Hexweaver's swap. Both shipped that day: hold a finger on any monster to light up its strike, and hold a ringed target to see the board and the forecast after the ability, before you use it. Later that day u/Cloudy_Customer found it not intuitive enough and said exactly where: the Hexweaver's preview hid a monster's description, "Falls when you press Strike" read as if the monster fell by itself, and the rock and chasm tiles looked like decoration. All three changed the same day: the preview's explanation moved above the board so the description stays below it, a falling monster now names the strike that fells it, and rocks became boulders and chasms glowing pits. On 1 December u/megaglacial, an Into the Breach player, liked throwing monsters into holes but missed that game's punishing edge, since the daily's forecast and free undo let you check a plan before committing. So the daily stays readable and the Gauntlet became the hard mode: it still shows every strike, but no forecast. A playtest the same evening also caught a hero's walk being dropped when Strike was pressed before ending the turn; that was fixed, with a test that walks every hero to every tile of all 120 trials and checks the forecast against the result.

### What I learned

Players read a board faster when every threat is on screen at once. The forecast line, which counts who falls before you commit, did more for first-time players than any tutorial text.

### What's next for Foefall

Add monsters and heroes so the boards keep changing, and try a longer multi-turn mode a player suggested. Turn on discovery for r/Foefall once judging ends, and invite the r/IntoTheBreach players who tried it back for the daily streak. The season file already runs to 14 March 2027.

## Player quote (for the story, once confirmed)

```
"I'm hooked as you can probably tell. :)" u/HitcherUK, r/IntoTheBreach, 29 November 2026, after clearing trial #15 on try 5 and returning to find a second way. https://www.reddit.com/r/IntoTheBreach/comments/1y8egnu/
```

## Why it fits Best Ported Daily Game

```
The prize asks for the best daily game built on a developer's existing IP. Foefall takes Orvandel's world, its four nations, its hero classes, its creatures and its signature mechanic (attacks marked before they land) and rebuilds them as a one-turn daily puzzle native to Reddit.
Delightful UX: a one-move warm-up, a live forecast on every tap, free undo, and a nudge after three misses; it fits the post on phone and desktop.
Polish: 120 solver-checked days, server-replayed turns, WCAG AA contrast checked, data retention and post-deletion cleanup per the Devvit Rules.
Reddit-y: the subreddit hunts every way together, first finders are credited by name, chalk marks put each player's result in the day's thread, nations and streaks become flair, and players build trials for each other.
Daily Content: a new trial every day, pinned and flaired by difficulty, a weekly moon curve, a daily six-floor Gauntlet run, and a Sunday community pick of the best player-built trial.
```

## Built with

```
devvit, react, typescript, hono, redis, vite, vitest, playwright
```

## Links

```
App listing: https://developers.reddit.com/apps/foefall
Demo post: https://www.reddit.com/r/Foefall/comments/1y80ddm/
Subreddit: https://www.reddit.com/r/Foefall/
Repo: https://github.com/JonathanSolvesProblems/foefall
Video: [X: YouTube link once uploaded]
Orvandel: https://play.jonathansolvesproblems.com
```

## Gallery

Ten slides in `tools/shots/gallery/` (1-feed to 10-week), captions in `tools/shots/gallery/captions.md`. Upload in number order.

## Credits (also in the app's help sheet and the README)

Icons from game-icons.net by Lorc, Delapouite, Caro Asercion and DarkZaitzev (CC BY 3.0). Fonts: Cormorant Unicase and Alegreya Sans (SIL Open Font License). The board, moon and app icon are drawn in code.
