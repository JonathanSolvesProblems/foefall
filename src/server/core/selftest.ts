// A self-check that runs on Reddit after each upload to a test subreddit (the onAppUpgrade trigger). It plays a known
// winning line for today's trial as a throwaway player on a scratch day number, through the same code and the real
// Devvit Redis, and logs one line: "[selftest] ok ..." or "[selftest] FAIL ...". Scratch keys expire within the hour.
import { context, reddit, redis } from '@devvit/web/server';
import { solve } from '../../shared/engine/solver';
import { verifyForge } from '../../shared/forge';
import { claimChalk, forgetForge, loadForge, loadInit, recordAttempt, releaseChalk, saveForge, setForgePost, trialFor } from '../../shared/game';
import { gauntlets, kv, season, today } from './context';
import { gauntletFor, loadGauntlet, recordGauntletStrike } from '../../shared/gauntlet';
import { holds, loadVigil, recordVigilStrike, vigilKeys } from '../../shared/vigil';
import { postCommunityPick } from './picks';
import { chalkThread } from './chalkthread';
import { isPending } from './claims';
import { dayFlair, flairPost } from './post';

export async function selfTest(): Promise<string> {
  const t0 = Date.now();
  const day = today();
  // A far-off day that maps to the same trial (the season wraps), so its keys never touch a real day's.
  const scratch = day + season.length * 10_000;
  const s = trialFor(season, day);
  const res = solve(s.puzzle, { budget: 400_000 });
  const line = res.ways[0]?.line;
  if (!line) return `[selftest] FAIL day ${day}: solver found no line in budget`;
  const who = { userId: 't2_fwselftest', username: 'fw-selftest', avatar: undefined };
  const opts = { day: scratch, today: scratch, who, nowMs: Date.now() };
  const r = await recordAttempt(kv, season, { ...opts, actions: line });
  if (r.type !== 'attempt') return `[selftest] FAIL attempt: ${r.message}`;
  const init = await loadInit(kv, season, { day: scratch, today: scratch, who, subreddit: context.subredditName });
  const problems: string[] = [];
  if (!r.win) problems.push('replayed line did not win');
  if (init.me.tries < 1) problems.push('tries not recorded');
  if (!init.me.solved) problems.push('solve not recorded');
  if (init.me.streak < 1) problems.push('streak not started');
  if (!init.community.ways.some((w) => w.key === r.wayKey)) problems.push('way not credited');
  if (init.community.board.length < 1) problems.push('leaderboard empty');
  // Chalk-mark claims (the comment itself needs a real player): one per post and ways count, released on failure.
  // A post id of its own each run: the scratch records live an hour, so a fixed one would still be claimed next run.
  const scratchPost = `t3_selftest${t0}`;
  const c1 = await claimChalk(kv, scratch, who.userId, scratchPost, 1);
  const c2 = await claimChalk(kv, scratch, who.userId, scratchPost, 1);
  await releaseChalk(kv, scratch, who.userId, scratchPost, 1, 0);
  const c3 = await claimChalk(kv, scratch, who.userId, scratchPost, 1);
  await releaseChalk(kv, scratch, who.userId, scratchPost, 1, 0);
  if (!c1 || c2 || !c3) problems.push(`chalk claims went ${c1}/${c2}/${c3}, expected true/false/true`);
  // Clean up the scratch day quickly; the throwaway player's own record too.
  const keys = ['stats', 'ways', 'waycount', 'nations', 'board', 'boardinfo'].map((k) => `fw:d${scratch}:${k}`);
  keys.push(`fw:d${scratch}:u:${who.userId}`, `fw:u:${who.userId}`);
  await Promise.all(keys.map((k) => redis.expire(k, 3600)));
  // Forging, minus the post: verify a small board with its proof, save it, load it back, and win it as a player.
  const board = {
    rows: ['......', '......', '......', '......', '......', '......'],
    heroes: [{ cls: 'vanguard', x: 0, y: 4 }],
    enemies: [
      { mob: 'wolf', x: 1, y: 2, dir: 'E', hp: 1 },
      { mob: 'boar', x: 3, y: 2, dir: 'S', hp: 1 },
    ],
    lamps: [],
  };
  const proof = [{ hero: 'h1', to: [0, 2] as const, target: [1, 2] as const }];
  const v = verifyForge(board, proof);
  if ('error' in v || !v.check.ok) {
    problems.push(`forge verify failed: ${'error' in v ? v.error : 'check'}`);
  } else {
    const fid = await saveForge(kv, { title: 'selftest', author: who.username, puzzle: v.puzzle, wayKeys: v.check.wayKeys });
    const forge = await loadForge(kv, fid);
    if (!forge) problems.push('forge did not load back');
    else {
      const lastBefore = await redis.hGet(`fw:u:${who.userId}`, 'last');
      const fr = await recordAttempt(kv, season, { day: -fid, today: day, who, nowMs: Date.now(), actions: proof, forge });
      const lastAfter = await redis.hGet(`fw:u:${who.userId}`, 'last');
      if (fr.type !== 'attempt' || !fr.win) problems.push('forged trial could not be won');
      else if (lastBefore !== lastAfter) problems.push('a forged trial moved the streak');
      // Deleting the post a trial went up in deletes the trial; deleting another post that plays it does not.
      await setForgePost(kv, fid, 't3_selftestorig');
      if (await forgetForge(kv, fid, 't3_selftestrepost')) problems.push('deleting a repost deleted the trial');
      else if (!(await forgetForge(kv, fid, 't3_selftestorig')) || (await loadForge(kv, fid))) problems.push('deleting the original post kept the trial');
    }
    const fkeys = [`fw:forge:${fid}`, `fw:forge:${fid}:author`, ...['stats', 'ways', 'waycount', 'nations', 'board', 'boardinfo'].map((k) => `fw:d-${fid}:${k}`), `fw:d-${fid}:u:${who.userId}`];
    await Promise.all(fkeys.map((k) => redis.expire(k, 3600)));
  }
  // The Gauntlet, on the scratch day: a failed Strike costs a life, today's first floor won by its solver line climbs
  // to floor 2, and the run reads back from Redis. The scratch day maps to today's floors (they wrap like the season).
  const gfloor = gauntletFor(gauntlets, scratch).floors[0]!.puzzle;
  const gline = solve(gfloor, { budget: 400_000 }).ways[0]?.line;
  if (!gline) problems.push('no line for the Gauntlet’s first floor');
  else {
    // A fresh run each time: the last check's scratch run lives for an hour and would start this one on floor 2.
    await redis.del(`fg:${scratch}:run:${who.userId}`, `fg:${scratch}:board`, `fg:${scratch}:stats`);
    const lost = await recordGauntletStrike(kv, gauntlets, { day: scratch, who, actions: [], floor: 0, nowMs: Date.now() });
    const won = await recordGauntletStrike(kv, gauntlets, { day: scratch, who, actions: gline, floor: 0, nowMs: Date.now() });
    const back = await loadGauntlet(kv, gauntlets, { day: scratch, who });
    if (lost.type !== 'gauntlet-strike' || lost.win || lost.view.lives !== 2) problems.push('a failed Gauntlet strike did not cost a life');
    else if (won.type !== 'gauntlet-strike' || !won.win) problems.push('the Gauntlet’s first floor could not be won');
    else if (back.floor !== 1 || back.lives !== 2 || back.board[0]?.name !== who.username) problems.push(`the Gauntlet run read back as floor ${back.floor}, ${back.lives} lives`);
  }
  await Promise.all([`fg:${scratch}:run:${who.userId}`, `fg:${scratch}:board`, `fg:${scratch}:stats`].map((k) => redis.expire(k, 3600)));
  // The Vigil, on the scratch day: wave 1 held by a line that keeps every hero standing, wave 2 built by the server,
  // the run and the board read back from Redis, and how long the server took to build the next wave.
  const vkeys = [vigilKeys.run(scratch, who.userId), vigilKeys.board(scratch), vigilKeys.stats(scratch)];
  await redis.del(...vkeys);
  const v0 = await loadVigil(kv, { day: scratch, who });
  const vline = solve(v0.run.puzzle, { accept: holds, stopAtWays: 1, budget: 400_000 }).ways[0]?.line;
  let vigil = 'Vigil not run';
  if (!vline) problems.push('no line holds the Vigil’s first wave');
  else {
    const tv = Date.now();
    const v1 = await recordVigilStrike(kv, { day: scratch, who, actions: vline, wave: 1, nowMs: Date.now() });
    const vms = Date.now() - tv;
    const vback = await loadVigil(kv, { day: scratch, who });
    if (v1.type !== 'vigil-strike') problems.push(`the Vigil’s first wave was refused: ${v1.message}`);
    else if (v1.view.run.over) problems.push(`a holding line ended the Vigil (${v1.view.run.over})`);
    else if (vback.run.wave !== 2 || vback.board[0]?.name !== who.username) problems.push(`the Vigil read back as wave ${vback.run.wave}`);
    else vigil = `Vigil wave 2 saved (${v1.view.run.puzzle.enemies.length} monsters, built in ${vms} ms)`;
  }
  await Promise.all(vkeys.map((k) => redis.expire(k, 3600)));

  const postId = await redis.hGet('fw:dayposts', String(day));
  let post = 'no post recorded for today';
  if (postId && !isPending(postId)) {
    try {
      // Re-apply today's flair (the same text every time) and read it back, so each upload proves post flair works.
      const want = dayFlair(day).text;
      const flaired = await flairPost(postId, dayFlair(day));
      const p = await reddit.getPostById(postId as `t3_${string}`);
      const got = p.flair?.text ?? '';
      if (!flaired) problems.push('post flair could not be set');
      else if (got !== want) problems.push(`post flair reads "${got}", expected "${want}"`);
      post = `post ${p.id} "${p.title}" flaired "${got}"`;
      // Today's trial is pinned to the top of the subreddit (the upgrade trigger pins it just before this runs).
      if (!p.stickied) problems.push(`today’s post ${p.id} is not pinned`);
      else post += ', pinned';
      // The stickied comment chalk marks reply to: made if missing, then read back from Reddit.
      const thread = await chalkThread(postId);
      if (!thread) problems.push('today’s post has no chalk thread');
      else {
        const tc = await reddit.getCommentById(thread as `t1_${string}`);
        if (!tc.stickied) problems.push(`chalk thread ${thread} is not stickied`);
        // A thread Reddit's filter removed is invisible to everyone but mods: that would hide every chalk mark.
        else if (tc.removed || tc.spam) problems.push(`chalk thread ${thread} was removed by Reddit (removed ${tc.removed}, spam ${tc.spam})`);
        else post += `, chalk thread ${thread} stickied and visible`;
      }
      // How Reddit holds today's comments: removed or spam would hide chalk marks from everyone but mods. No names logged.
      const all = await reddit.getComments({ postId: postId as `t3_${string}`, limit: 50 }).all();
      const hidden = all.filter((c) => c.removed || c.spam).length;
      if (hidden) problems.push(`${hidden} of ${all.length} comments on today’s post were removed by Reddit`);
      else post += `, ${all.length} comments all visible`;
    } catch (e) {
      problems.push(`today's post ${postId} could not be read: ${(e as Error).message}`);
    }
  }
  // Judges must be able to open the demo post: report the community type and size on every run.
  let community: string;
  try {
    const sub = await reddit.getCurrentSubreddit();
    community = `r/${sub.name} is ${sub.type} with ${sub.numberOfSubscribers} members`;
  } catch (e) {
    community = `community type unreadable: ${(e as Error).message}`;
  }
  // The community pick, chosen but not posted, so the Reddit reads behind it are proven before the first Sunday.
  let pick: string;
  try {
    pick = (await postCommunityPick(day, { force: true, dryRun: true })).reason;
  } catch (e) {
    problems.push(`community pick dry run failed: ${(e as Error).message}`);
    pick = 'failed';
  }
  const ms = Date.now() - t0;
  return problems.length
    ? `[selftest] FAIL day ${day}: ${problems.join('; ')} (${ms} ms)`
    : `[selftest] ok day ${day} (${s.tier}): won way ${r.wayKey} on scratch day, ${res.ways.length} ways, forge round trip won and deleted with its post, Gauntlet run saved, ${vigil}, chalk claims hold, ${post}, pick: ${pick}, ${community} (${ms} ms)`;
}
