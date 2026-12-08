Every monster shows where it will strike. You get one turn to make those strikes land on each other.

**Try it:** open [r/Foefall](https://www.reddit.com/r/Foefall/) and tap Begin on the pinned post. It plays inside the post on phone or desktop, a trial takes a couple of minutes, and no account is needed to play.

Foefall is a port of Orvandel, my browser MMORPG ([play.jonathansolvesproblems.com](https://play.jonathansolvesproblems.com)): its world, nations, hero classes, creatures and its mechanic of attacks marked before they land, rebuilt for Reddit as a daily game. I own Orvandel and all of its IP, and I built the Devvit app on my own, new for this hackathon, from 15 November 2026.

## Inspiration

In Orvandel, the MMO I have been building, the big attacks are marked on the ground before they land. You see the circle, the cone, the line, and you step out. Foefall turns that around: you get a single turn on a small board where every strike is already marked, and the only way to win is to make the monsters hit each other.

## What it does

A new trial goes up in the subreddit every day and is pinned to the top. Each monster shows the tiles it will strike: the Duskfield Wolf bites the tile it faces, the Thornback Boar shakes thorns on all four sides, the Shardrunner Thief throws a knife at the first thing in its path, the Cinder Acolyte calls fire down in a cross two tiles ahead. Some boards have lamps, which must not be struck. Your heroes each move once and use one ability: shove, hurl, drag, swap, or drop a falling star. Then you press Strike and every monster strikes at the same moment. Clear the board with every hero standing and every lamp lit.

A forecast above the board updates on every tap, so you always see who will fall before you commit. Hold a finger on any monster (or point at it with a mouse) to light up its strike, and hold a target to preview what your hero's ability will do. Undo is free; only Strike counts as a try. First-time players get a one-move warm-up with hints, and after three failed tries you can ask for a first step: one hero's opening move from a way you have not found yet, marked on the board.

Most trials can be won more than one way, so the subreddit hunts them together. The post shows how many ways the subreddit has found, and the first redditor to find each way gets their name and avatar on it. After a clear you can leave a chalk mark in the day's thread (your name, try count and ways found, with no spoiler), pick one of Orvandel's four nations for your flair, and build a trial of your own: place the monsters, check it with the solver, clear it yourself to prove it, and post it for everyone to hunt. Every Sunday the week's best-liked player trial goes up again as the community pick.

For players who want more, the daily Gauntlet runs six trials in a row with three lives, one run a day and no forecast, so you read the board yourself. Everyone gets the same six floors, and the deepest runs go on the day's board.

And the Vigil is one long night on one board. Each wave is a turn on the board the last one left: monsters that live walk and take new aim at a hero or a lamp, more come out of the dark as the night goes on, and a lamp that goes out is gone. It ends when a hero falls or the last lamp goes out, and the score is how many monsters fell, so every wave is a trade: fell two now and lose a lamp, or keep the lamps and leave a Boar for the next wave. Every wave is checked before you see it, so there is always a way to keep every hero standing.

The week follows the moon: gentle under the New Moon on Monday, hardest under the Broken Moon on Saturday, and many paths on Sunday.

On 29 November, the day I shared it on r/IntoTheBreach, that day's trial had 7 players: 6 cleared it and together they found all 5 of its ways, leaving 8 chalk marks in the thread. One of them, u/HitcherUK, cleared it on try 5, came back to find a second way, and replied: "I'm hooked as you can probably tell. :)" Seventeen redditors have played that trial by now.

Some of them keep coming back. u/HitcherUK has not missed a day since: on 7 December they cleared #23 on the first try, a 9-day streak. u/SurprisingJack cleared seven days in a row. Of the 20 redditors besides me who have cleared a trial, four came back for later days' trials, and three have worked through 15 or more of the 23. By 7 December r/Foefall had logged 89 plays, mine included, and 87 ended in a clear (tries are unlimited). Players had found 42 of the 45 ways and left 34 chalk marks. The first trial from the in-game builder is mine; another redditor cleared and chalked it the next day, and it became the first Sunday community pick.

## Built from player feedback

The r/IntoTheBreach post on 29 November reached 2.7K views and 16 comments. These requests, there and on r/Devvit and in r/Foefall itself, shipped between 30 November and 8 December (the commits are in the public repo):

- **u/HitcherUK:** "Hover tips would be a great addition to show enemies attack area, info about the terrain, etc." Point at anything, or tap or hold it on a phone, and the info line says what it is and who strikes that tile, while that monster's strike lights up and the rest dim.
- **u/SurprisingJack**, who had played every trial: "I wish there was also a progression mode. I just love rogue likes so much." That became the Gauntlet.
- **u/Taek-D**, another hackathon builder, played #16 and called the live preview line before Strike "the best part: it turns guessing into planning", then asked for "a ghost preview of where both pieces end up" for the Hexweaver's swap. Holding a ringed target now shows the board and the forecast after the ability, before you use it.
- **u/Cloudy_Customer** said it "didn't feel very intuitive" and said where: the preview hid a monster's description, "Falls when you press Strike" read as if the monster fell on its own, and the rock and chasm tiles looked like decoration. The preview moved above the board, a falling monster now names the strike that fells it ("Struck by the Boar and the Acolyte, so it falls."), and rocks became boulders and chasms glowing pits.
- **u/megaglacial**, an Into the Breach player, missed that game's punishing edge. The daily stays readable, and the Gauntlet became the hard mode: it shows every strike, but no forecast.
- **u/SurprisingJack** came back a week later, on a 7-day streak, and was honest: once they had the hang of it, it was "becoming a bit boring ... because it's a puzzle, there is also no choice, and thus, no tactics", and they wondered about "a more endless approach". u/star75legacy had asked for more than one turn on launch day. That became the Vigil the same day.
- **u/Same_Wave_2593**, another builder, cleared #23 and said the one-move warm-up "makes complete sense without Help", then named two snags: the hero card said "Unwrite" without saying what it does, and the danger hatching hid the rocks under it. Every hero card now says what its ability does on desktop too, the hint says hover or hold, and rocks are drawn above the danger tint.
- **u/saurabh42** played #24 on a phone: "the warm-up made it click. i hit Strike too early and the '2 still stand' card told me what to fix so i never needed the help screen." Then two snags: the gold button said "Hunt another way" beside "1 of 1 ways found", and the Gauntlet and the Vigil sat far down the win card on a phone. The card now counts the way just won, so it offers Play it again once every way is yours, and the Gauntlet and the Vigil sit right under its buttons.

Each of them is thanked by name in the game's help sheet.

## How I built it

Devvit Web: an inline launch screen in the feed and an expanded game view, both React and SVG, over a Hono server with Redis. The scheduler posts each day's trial at 00:01 UTC, flairs it by difficulty and pins it. Chalk marks are user-action comments, replies under one stickied comment per post, which is the pattern Reddit's user-actions guide asks for. Until the app is approved, Reddit posts them from the app account for everyone but me, so each one names its player in the text. The app sets user flair for nation and streak, and a player-built trial becomes its own interactive post with its own hunt.

Every trial is generated backwards so it can be won: monsters placed so their strikes land on each other, then each hero's ability undone once, then the heroes scattered. An exhaustive solver then plays every order of heroes, every tile and every target, and keeps a trial only if it can be won, cannot be won by doing nothing, needs every hero, and has the number of ways its weekday calls for. The server replays every claimed turn with the same rules before recording it, in the daily trial and on every Gauntlet floor, so a client cannot claim a win it did not play. In the Vigil the server builds every next wave itself, from a seed of the day and the wave, and checks it with the solver before anyone sees it.

Following the Devvit Rules, every key that holds a username or avatar expires 30 days after its last write, and deleting a trial's post deletes what the app stored about it.

I wrote up the build in more detail, with the demo and the Short, on [my blog](https://jonathansolvesproblems.com/blog/foefall-daily-tactics-puzzle-reddit-devvit/).

## Challenges I ran into

The first rules had monsters strike one after another. Before writing a test I worked out that the last monster to strike could then never be hit, so a full clear through strikes was impossible. Making every monster strike at the same moment fixed it and made the board easier to read.

A playtest on a real phone showed that tapping your second hero, with the first selected, used an ability on it instead of selecting it, and two of one Sunday's five ways could not be entered by tapping at all. All input now goes through one set of rules, and a test plays every way of all 120 trials by taps alone. A later playtest caught a hero's walk being dropped when Strike was pressed before ending the turn; a test now walks every hero to every tile of all 120 trials and checks the forecast against the result.

## Accomplishments that I'm proud of

- 120 days of trials, each checked by the solver, with `npm test` re-solving every one and playing every way by taps.
- Played end to end on a real Galaxy S24 in the Reddit app, from the feed card to a win and a chalk mark in the thread.
- On the day I first shared it, the subreddit found all five ways through that day's trial.
- A redditor who found it on r/IntoTheBreach has cleared every day's trial since, nine in a row.

## What I learned

Players read a board faster when every threat is on screen at once. The forecast line, which counts who falls before you commit, did more for first-time players than any tutorial text. And the players who left a comment told me exactly where they got stuck, which no test of mine had caught.

## What's next for Foefall

More monsters and heroes so the boards keep changing, and more kinds of night in the Vigil once players have had a few. Turn on discovery for r/Foefall once judging ends, and invite the r/IntoTheBreach players who tried it back for the daily streak. The season file already runs to 14 March 2027, and the generator and solver make the next season with no hand work.

## Why it fits Best Ported Daily Game

The prize is for "the best daily game that leverages a developer's existing IP or is ported from another platform." Foefall takes Orvandel's world, its four nations, its hero classes, its creatures and the mechanic it is built on (attacks marked before they land) and rebuilds them as a one-turn daily puzzle that lives in a subreddit.

- **Delightful UX:** a one-move warm-up, a live forecast on every tap, hold to see any monster's strike or preview an ability, free undo, and a nudge after three misses. It fits the post on phone and desktop.
- **Polish:** played end to end on a real phone in the Reddit app, 120 solver-checked days, server-replayed turns, WCAG AA contrast checked, data retention and post-deletion cleanup per the Devvit Rules, and eight player requests shipped.
- **Reddit-y:** the subreddit hunts every way together, first finders are credited by name, chalk marks put each player's result in the day's thread, nations and streaks become flair, and players build trials for each other.
- **Daily Content:** a new trial every day, pinned and flaired by difficulty, a weekly moon curve, a daily six-floor Gauntlet, a nightly Vigil of endless waves, and a Sunday community pick of the best player-built trial. Players come back for it: one is on a 9-day streak, another cleared seven days in a row.

Icons from game-icons.net by Lorc, Delapouite, Caro Asercion and DarkZaitzev (CC BY 3.0). Fonts: Cormorant Unicase and Alegreya Sans (SIL Open Font License). The board, moon, terrain and app icon are drawn in code.
