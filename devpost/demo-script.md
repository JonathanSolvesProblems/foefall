# Foefall demo video: script (v2, 2 December 2026)

The event caps the video at one minute. This is about 144 spoken words, which fits in 55 to 57 seconds at a normal pace.
Record the narration first; the shots are cut to fit it afterwards. v1 (the 57.5 s cut in `broll/outs/foefall-demo.mp4`)
is in git history.

What changed from v1: the middle now tells what happened after launch. Players on r/IntoTheBreach asked for things and
each one shipped the same day. That is the strongest Reddit-y evidence the entry has, and v1 was cut before any of it.
Nations and the long first-finder beat are shortened to make room.

| Time | Shot | Narration | Criterion |
|---|---|---|---|
| 0:00 | Orvandel: the Duskfield Wolf's attack marked on the ground before it lands (reuse `broll/01-orvandel.mp4`) | Orvandel is an MMO I'm building. Big attacks show on the ground before they land. Foefall turns that into a daily puzzle on Reddit. | Port |
| 0:08 | r/Foefall: today's post pinned at the top, a week of posts with moon and difficulty flair (reuse `02-reddit.mp4`, `03-week.mp4`) | New one every day, easy Monday, harder through the week. | Daily Content |
| 0:12 | Play: hold a monster (its strike lights up), hold a ringed target (dashed gold preview), tap it, the forecast turns gold, Strike, all fall (new capture, plus `04-play.mp4`) | Every monster shows where it'll hit. I move them so they hit each other. Hold anything to see what it does, and the bar up top shows who falls before I strike. | Delightful UX |
| 0:23 | The hunt grid with first finders' names (reuse `06-hunt.mp4`) | Whoever finds each way to win first gets their name on it. | Reddit-y |
| 0:27 | Player comments, one after another, each followed by half a second of the change: u/HitcherUK "Hover tips would be a great addition", u/megaglacial on wanting ITB's challenge, u/Cloudy_Customer on the subtle rock and chasm tiles (`broll/evidence/`) | I shared it on r/IntoTheBreach, and players told me what was missing: hover tips, a harder mode, a clearer board. Each one shipped the same day. | Reddit-y, Polish |
| 0:38 | The Gauntlet: floor track 1 to 6, the "No forecast" line, a floor cleared (new capture) | The harder mode is the Gauntlet: six boards, three lives, no forecast. | Daily Content |
| 0:42 | Build a trial: place monsters, Check, post it (reuse `07-build.mp4`) | You can also build trials for each other. | Reddit-y |
| 0:45 | Final shot, desktop browser: Leave a chalk mark, the reply appears in the day's thread (reuse `10-chalk.mp4`, `11-thread.mp4`), the "Shaped by players" credit in the help sheet under the last line | And one tap posts your result in the thread, no spoilers. Thanks to everyone who played. New one tomorrow. | Reddit-y, Daily Content |

The final shot is the result landing in Reddit itself, not a number on a card.

## v3 narration (6 December): same shots and timing, said the way I'd say it

About 145 words, the same as v2, so the shots and the edit plan stay as they are. The changes: "you" while playing (the
viewer is the player), "I" for what I did, shorter spoken sentences, nothing that sounds read.

| Time | Narration |
|---|---|
| 0:00 | I've been building an MMO, Orvandel, where big attacks show on the ground before they hit. Foefall flips that into a daily puzzle on Reddit. |
| 0:08 | New one every day. Easy on Monday, harder through the week. |
| 0:12 | Every monster shows where it's going to hit, and you make them hit each other. Hold anything to see what it does, and the bar up top shows who falls before you strike. |
| 0:23 | Whoever finds a way to win first gets their name on it. |
| 0:27 | I posted it on r/IntoTheBreach, and players told me what was missing: hover tips, a harder mode, a clearer board. I shipped each one the same day. |
| 0:38 | The harder mode is the Gauntlet. Six boards, three lives, no forecast. |
| 0:42 | You can build trials for each other too. |
| 0:45 | And one tap posts your result in the thread, no spoilers. Thanks to everyone who played. New one tomorrow. |

Another way to get there, often more natural than any script: talk through the game unscripted for two or three
minutes, as if showing a friend, using the beats above as a loose order. Then the best phrases get cut to 59 seconds
from the transcript, and the shots are fitted to them as before.

## Filming notes

- Most shots reuse v1's clips in `broll/`. Two are new: the hold and preview on a real board, and the Gauntlet. Capture
  both in the Reddit app on r/forewarned_daily_dev, the test subreddit (install the latest version there first), so nothing touches the real
  r/Foefall boards, your daily try or your Gauntlet run.
- The player comments are real screenshots, already saved: `2026-11-30-thread-hitcheruk-full.png`,
  `2026-12-01-megaglacial-feedback.png`, `2026-11-30-cloudy-customer-ux-feedback.png`, and the shipped changes in
  `2026-11-30-preview-with-description-and-clear-terrain.png` and `tools/shots/gauntlet/3b-no-forecast.png`. Usernames
  only, as Reddit shows them.
- Every claim is checked: hover tips (asked 30 Nov, shipped v0.0.12 that night), harder mode (asked 1 Dec, Gauntlet
  without forecast v0.0.19 the same day), clearer board (asked 30 Nov, v0.0.16 the same day).
