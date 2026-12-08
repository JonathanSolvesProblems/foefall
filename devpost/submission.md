# Foefall: Devpost submission

Draft on Devpost: submission 1331470, steps 1 to 3 filled on 2 December 2026 (name, pitch, thumbnail, story, 11 tags,
5 links, 13 gallery images with captions, prize opt-ins, port answer). On 6 December the revised story and pitch below
were pasted in and read back after a reload. Not submitted. Still open: the video link (Jonathan uploads to YouTube),
the terms box and Submit. DEADLINE: 8 December 2026, 6:00 PM PST (9:00 PM ET), read off Devpost's dates page on
7 December; the "extended to 9 December" noted earlier was wrong. Final values go in the fenced blocks only.
On 7 December the name became "Foefall | Daily tactics puzzle" (saved; 30 characters, so it shows in full on the
gallery card) and every field was read back: pitch, 11 tags, 5 links, 13 captions and the Additional info answers
match this file. On the evening of 7 December (Edge tab 1, devpost-submission skill), everything was brought up to date
and saved: the story re-pasted from `devpost/story.md` (12,420 characters, read back MATCH, with the blog line), the
video link, the blog in place of the MMO as the fifth "Try it out" link, and the gallery replaced (13 old slides deleted,
the 14 from `tools/shots/gallery/` uploaded in order, every caption read back MATCH, order checked by image match and in
Preview). Additional info unchanged and matching. Left for Jonathan: the terms box and Submit.

## Project name

```
Foefall | Daily tactics puzzle
```

## Elevator pitch (200 characters max)

```
Every monster shows where it will strike. Make them strike each other. One turn, a new board daily, and the subreddit races to find every way to win. Ported from my MMO, Orvandel.
```

## Port note (the form asks ports to say so)

```
This is a port. Foefall brings the world, nations, hero classes, creatures and signature combat mechanic of Orvandel, my browser MMORPG (play.jonathansolvesproblems.com), to Reddit as a daily game. I own Orvandel and all of its IP. The Devvit app was built new for this hackathon from 15 November 2026.
```

## About the project (the story)

The full story is in `devpost/story.md`, revised on 6 December after a cold judge read (opening, numbers, dates),
and pasted into Devpost the same day (`tmp/dp/story-new.js`, generated from the file). A voice pass later that day
changed two sentences, re-pasted and read back the same evening. On 7 December the file changed again (not yet on
Devpost): a "Some of them keep coming back" paragraph, the u/Same_Wave_2593 bullet, a streak line in Accomplishments
and Daily Content, and "seven player requests". Numbers are from the lines the app logs on install of v0.0.26,
7 December (`broll/evidence/2026-12-07-v0.0.26-stats-and-players-log.txt`): `[stats]` 89 plays, 87 clears, 42 of 45
ways, 34 chalk marks, 1 builder trial, across #1 to #23, #15 at 17 players; `[players]` 21 redditors cleared a trial
(20 besides Competitive_Good900), HitcherUK 9 days on the day with a 9-day streak (#15 to #23), SurprisingJack 7 (best
streak 7), radad 3, Cloudy_Customer 2; 15+ trials cleared: HitcherUK 15, Cloudy_Customer 17, SurprisingJack 19.
On 8 December the file gained a u/saurabh42 bullet (v0.0.27, the win card fix; their comment is
`broll/evidence/2026-12-08-saurabh42-feedback.png`), "30 November and 8 December", and "eight player requests". Pasted
into Devpost at 3:56 PM ET on 8 December (12,900 characters, read back MATCH), saved, and checked logged out:
validate_page.py PASS, the new text on the public page.

## Player quote (for the story, once confirmed)

```
"I'm hooked as you can probably tell. :)" u/HitcherUK, r/IntoTheBreach, 29 November 2026, after clearing trial #15 on try 5 and returning to find a second way. https://www.reddit.com/r/IntoTheBreach/comments/1y8egnu/
```

## Why it fits Best Ported Daily Game

```
The prize is for "the best daily game that leverages a developer's existing IP or is ported from another platform." Foefall takes Orvandel's world, its four nations, its hero classes, its creatures and the mechanic it is built on (attacks marked before they land) and rebuilds them as a one-turn daily puzzle that lives in a subreddit.
Delightful UX: a one-move warm-up, a live forecast on every tap, hold to see any monster's strike or preview an ability, free undo, and a nudge after three misses; it fits the post on phone and desktop.
Polish: played end to end on a real phone in the Reddit app, 120 solver-checked days, server-replayed turns, WCAG AA contrast checked, data retention and post-deletion cleanup per the Devvit Rules, and eight player requests shipped.
Reddit-y: the subreddit hunts every way together, first finders are credited by name, chalk marks put each player's result in the day's thread, nations and streaks become flair, and players build trials for each other.
Daily Content: a new trial every day, pinned and flaired by difficulty, a weekly moon curve, a daily six-floor Gauntlet run, a nightly Vigil of endless waves, and a Sunday community pick of the best player-built trial. Players come back for it: one is on a 9-day streak, another cleared seven days in a row.
```

## Built with

```
devvit, reddit, react, typescript, hono, redis, vite, vitest, playwright, svg, node.js
```

## Links

```
App listing: https://developers.reddit.com/apps/foefall
Demo post: https://www.reddit.com/r/Foefall/comments/1y80ddm/
Subreddit: https://www.reddit.com/r/Foefall/
Repo: https://github.com/JonathanSolvesProblems/foefall
Video: https://www.youtube.com/watch?v=JVedK9vvRl8
Blog: https://jonathansolvesproblems.com/blog/foefall-daily-tactics-puzzle-reddit-devvit/
```

On 7 December the blog replaced play.jonathansolvesproblems.com (the MMO) as the fifth "Try it out" link: Jonathan
said the MMO is not where you try Foefall. The MMO link stays in Additional info as the original game the port asks for.

## Video demo link

```
https://www.youtube.com/watch?v=JVedK9vvRl8
```

## Try it out: blog

```
https://jonathansolvesproblems.com/blog/foefall-daily-tactics-puzzle-reddit-devvit/
```

The Short (channel only, not in the form): https://www.youtube.com/shorts/lOWL17hr1gk

## Gallery

Thirteen slides in `tools/shots/gallery/` (1-feed to 13-week), captions in `tools/shots/gallery/captions.md`, uploaded
in number order on 2 December. Thumbnail: today's feed card at 3:2 (`tmp/dp/thumb.mjs`).

## Credits (also in the app's help sheet and the README)

Icons from game-icons.net by Lorc, Delapouite, Caro Asercion and DarkZaitzev (CC BY 3.0). Fonts: Cormorant Unicase and Alegreya Sans (SIL Open Font License). The board, moon, terrain and app icon are drawn in code.

## Additional info (as entered)

```
Sponsor / special prizes: Devvit Helper Award, Feedback Awards
Reddit username: Competitive_Good900
developers.reddit.com app page: https://developers.reddit.com/apps/foefall
Link to test post: https://www.reddit.com/r/Foefall/comments/1y80ddm/
Nominate a most helpful user: (blank)
Ported game: Yes, this submission is a port of a game I built for another platform
Original game: https://play.jonathansolvesproblems.com
```
