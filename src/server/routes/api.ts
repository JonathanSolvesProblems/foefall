import { Hono } from 'hono';
import { context, reddit } from '@devvit/web/server';
import {
  type AttemptRequest,
  type ErrorResponse,
  type ForgeRequest,
  type ForgeResponse,
  type InitResponse,
  type Me,
  NATIONS,
  type NationRequest,
  NATION_LIST,
  type OkResponse,
} from '../../shared/api';
import { cleanTitle, verifyForge } from '../../shared/forge';
import { claimChalk, flairText, loadInit, markSeen, releaseChalk, setForgePost, recordAttempt, saveForge, setNation } from '../../shared/game';
import { currentWho, gauntlets, kv, season, today, trialForPost } from '../core/context';
import { type GauntletStrikeRequest, GAUNTLET_TIERS, loadGauntlet, recordGauntletStrike } from '../../shared/gauntlet';
import { TIERS } from '../../shared/engine/generator';
import { loadVigil, recordVigilStrike, vigilChalkText, vigilKeys, type VigilStrikeRequest } from '../../shared/vigil';
import { chalkThread } from '../core/chalkthread';
import { recordForgePost } from '../core/picks';
import { flairPost, PLAYER_FLAIR } from '../core/post';

export const api = new Hono();

const fail = (message: string): ErrorResponse => ({ type: 'error', message });

async function init(): Promise<InitResponse> {
  const { day, forge } = await trialForPost();
  const res = await loadInit(kv, season, { day, forge, today: today(), who: await currentWho(), subreddit: context.subredditName, postId: context.postId });
  // A community pick post plays the same trial as the original; the splash says it was picked.
  if (res.forge && context.postData?.pick === true) res.forge = { ...res.forge, pick: true };
  // Anywhere but today's own post, point at today's trial.
  if (!res.isToday) {
    const id = await kv.hGet('fw:dayposts', String(res.today));
    if (id && id.startsWith('t3_') && id !== context.postId) {
      res.todayUrl = `https://www.reddit.com/r/${context.subredditName}/comments/${id.slice(3)}/`;
    }
  }
  return res;
}

/** Keep the player's flair in step with their nation and streak. Flair is decoration: a failure never breaks play. */
async function syncFlair(me: Me): Promise<void> {
  if (!me.username || !me.nation) return;
  const n = NATIONS[me.nation];
  try {
    await reddit.setUserFlair({
      subredditName: context.subredditName,
      username: me.username,
      text: flairText(me, n.sigil, n.short),
      backgroundColor: n.color,
      textColor: 'dark',
    });
  } catch (e) {
    console.warn('flair update failed', e);
  }
}

api.get('/init', async (c) => {
  try {
    return c.json<InitResponse>(await init());
  } catch (e) {
    console.error('init failed', e);
    return c.json<ErrorResponse>(fail('Could not load today’s trial.'), 500);
  }
});

api.post('/attempt', async (c) => {
  const body = await c.req.json<AttemptRequest>().catch(() => null);
  if (!body || !Array.isArray(body.actions)) return c.json<ErrorResponse>(fail('Missing actions.'), 400);
  const { day, forge } = await trialForPost();
  const res = await recordAttempt(kv, season, {
    day,
    forge,
    today: today(),
    who: await currentWho(),
    actions: body.actions,
    nowMs: Date.now(),
    postId: context.postId,
  });
  if (res.type === 'error') return c.json<ErrorResponse>(res, 400);
  if (res.win && res.saved) await syncFlair(res.me);
  return c.json(res);
});

api.post('/nation', async (c) => {
  const body = await c.req.json<NationRequest>().catch(() => null);
  const who = await currentWho();
  if (!who.userId) return c.json<ErrorResponse>(fail('Log in to choose a nation.'), 401);
  if (!body || !NATION_LIST.includes(body.nation)) return c.json<ErrorResponse>(fail('Unknown nation.'), 400);
  await setNation(kv, who.userId, body.nation);
  const fresh = await init();
  await syncFlair(fresh.me);
  return c.json<InitResponse>(fresh);
});

api.post('/seen', async (c) => {
  const who = await currentWho();
  if (who.userId) await markSeen(kv, who.userId);
  return c.json<OkResponse>({ type: 'ok', message: 'seen' });
});

/**
 * Leave a chalk mark: the player's result as a comment on the day's post, from a button they press. Until the app is
 * approved, Reddit posts user-action comments from the app account for everyone but the app owner, so the text names
 * the player. The way itself is behind a spoiler tag.
 */
/** The moon each Gauntlet floor sits under, for the chalk mark ("floor 4 of 6, Waxing Gibbous"). */
const FLOOR_MOON = GAUNTLET_TIERS.map((t) => TIERS[t].moon);

/** The daily Gauntlet: today's run for this player (any post opens the same run). */
api.get('/gauntlet', async (c) => {
  try {
    return c.json(await loadGauntlet(kv, gauntlets, { day: today(), who: await currentWho() }));
  } catch (e) {
    console.error('gauntlet load failed', e);
    return c.json<ErrorResponse>(fail('Could not open the Gauntlet.'), 500);
  }
});

api.post('/gauntlet/strike', async (c) => {
  const body = await c.req.json<GauntletStrikeRequest>().catch(() => null);
  if (!body || !Array.isArray(body.actions) || typeof body.floor !== 'number') return c.json<ErrorResponse>(fail('Missing actions.'), 400);
  try {
    const res = await recordGauntletStrike(kv, gauntlets, {
      day: today(),
      who: await currentWho(),
      actions: body.actions,
      floor: body.floor,
      clientDay: typeof body.day === 'number' ? body.day : undefined,
      guest: body.guest,
      nowMs: Date.now(),
    });
    return c.json(res, res.type === 'error' ? 400 : 200);
  } catch (e) {
    console.error('gauntlet strike failed', e);
    return c.json<ErrorResponse>(fail('Could not record that strike.'), 500);
  }
});

/** A finished run's chalk mark, in today's trial thread: one per player per day, from a button they press. */
api.post('/gauntlet/chalk', async (c) => {
  const who = await currentWho();
  if (!who.userId || !who.username) return c.json<ErrorResponse>(fail('Log in to leave a chalk mark.'), 401);
  const day = today();
  const run = await loadGauntlet(kv, gauntlets, { day, who });
  if (!run.over) return c.json<ErrorResponse>(fail('Finish the run first.'), 400);
  const postId = await kv.hGet('fw:dayposts', String(day));
  if (!postId || !postId.startsWith('t3_')) return c.json<ErrorResponse>(fail('Today’s trial is not posted yet.'), 409);
  if (!(await kv.hSetNX(`fg:${day}:chalk`, who.userId, '1'))) return c.json<ErrorResponse>(fail('Your run is already in the thread.'), 409);
  await kv.expire(`fg:${day}:chalk`, 30 * 24 * 60 * 60);
  const reached = run.perfect
    ? `cleared all ${run.floors} floors of today's Gauntlet with ${run.lives} ${run.lives === 1 ? 'life' : 'lives'} left`
    : `reached floor ${run.floor + 1} of ${run.floors} in today's Gauntlet under the ${FLOOR_MOON[run.floor] ?? 'moon'}`;
  try {
    const thread = await chalkThread(postId);
    if (!thread) throw new Error('no chalk thread');
    await reddit.submitComment({ id: thread as `t1_${string}`, text: `**u/${who.username}** ${reached}.`, runAs: 'USER' });
    return c.json<OkResponse>({ type: 'ok', message: 'Your run is in today’s thread.' });
  } catch (e) {
    console.error('gauntlet chalk failed', e);
    await kv.hDel(`fg:${day}:chalk`, [who.userId]);
    return c.json<ErrorResponse>(fail('Could not post the comment.'), 500);
  }
});


/** The Vigil: tonight's endless run for this player (any post opens the same night). */
api.get('/vigil', async (c) => {
  try {
    return c.json(await loadVigil(kv, { day: today(), who: await currentWho() }));
  } catch (e) {
    console.error('vigil load failed', e);
    return c.json<ErrorResponse>(fail('Could not open the Vigil.'), 500);
  }
});

api.post('/vigil/strike', async (c) => {
  const body = await c.req.json<VigilStrikeRequest>().catch(() => null);
  if (!body || !Array.isArray(body.actions) || typeof body.wave !== 'number') return c.json<ErrorResponse>(fail('Missing actions.'), 400);
  try {
    const res = await recordVigilStrike(kv, {
      day: today(),
      who: await currentWho(),
      actions: body.actions,
      wave: body.wave,
      clientDay: typeof body.day === 'number' ? body.day : undefined,
      nowMs: Date.now(),
    });
    return c.json(res, res.type === 'error' ? 400 : 200);
  } catch (e) {
    console.error('vigil strike failed', e);
    return c.json<ErrorResponse>(fail('Could not record that wave.'), 500);
  }
});

/** A finished vigil's chalk mark, in today's trial thread: one per player per night, from a button they press. */
api.post('/vigil/chalk', async (c) => {
  const who = await currentWho();
  if (!who.userId || !who.username) return c.json<ErrorResponse>(fail('Log in to leave a chalk mark.'), 401);
  const day = today();
  const { run } = await loadVigil(kv, { day, who });
  if (!run.over) return c.json<ErrorResponse>(fail('Finish the vigil first.'), 400);
  const postId = await kv.hGet('fw:dayposts', String(day));
  if (!postId || !postId.startsWith('t3_')) return c.json<ErrorResponse>(fail('Today’s trial is not posted yet.'), 409);
  if (!(await kv.hSetNX(vigilKeys.chalk(day), who.userId, '1'))) return c.json<ErrorResponse>(fail('Your vigil is already in the thread.'), 409);
  await kv.expire(vigilKeys.chalk(day), 30 * 24 * 60 * 60);
  try {
    const thread = await chalkThread(postId);
    if (!thread) throw new Error('no chalk thread');
    await reddit.submitComment({ id: thread as `t1_${string}`, text: vigilChalkText(who.username, run), runAs: 'USER' });
    return c.json<OkResponse>({ type: 'ok', message: 'Your vigil is in today’s thread.' });
  } catch (e) {
    console.error('vigil chalk failed', e);
    await kv.hDel(vigilKeys.chalk(day), [who.userId]);
    return c.json<ErrorResponse>(fail('Could not post the comment.'), 500);
  }
});

api.post('/chalk', async (c) => {
  const who = await currentWho();
  if (!who.userId || !context.postId) return c.json<ErrorResponse>(fail('Log in to leave a chalk mark.'), 401);
  const data = await init();
  const me = data.me;
  if (!me.solved) return c.json<ErrorResponse>(fail('Clear the trial first.'), 400);
  const already = () => c.json<ErrorResponse>(fail('Your chalk mark is already in the thread. Find another way to leave a new one.'), 409);
  if (me.chalked >= me.ways.length) return already();
  // Claimed before posting, atomically, so two taps or two tabs cannot both post the same result.
  if (!(await claimChalk(kv, data.day, who.userId, context.postId, me.ways.length))) return already();
  const nation = me.nation ? `${NATIONS[me.nation].sigil} ${NATIONS[me.nation].short}` : '';
  const streak = me.streak > 1 && !data.forge ? ` · ${me.streak}-day streak` : '';
  // A player-built trial's title is user text, and its maker already hears about comments on their own post, so the
  // chalk mark neither quotes the title (no markdown or links from it) nor mentions the maker.
  const what = data.forge ? 'this trial' : `Foefall #${data.day} (${data.moon})`;
  const lines = [
    `**u/${me.username}** cleared ${what} on try ${me.clearTry || me.tries}${streak}${nation ? ` · ${nation}` : ''}.`,
    '',
    `Found ${me.ways.length} of ${data.community.waysTotal} ways. The subreddit has found ${data.community.ways.length}.`,
  ];
  try {
    // Reddit's pattern for results posted as the player: a reply under the post's one stickied comment, not a
    // top-level comment, so the discussion stays readable and each player can delete their own.
    const thread = await chalkThread(context.postId);
    if (!thread) throw new Error('no chalk thread');
    await reddit.submitComment({ id: thread as `t1_${string}`, text: lines.join('\n'), runAs: 'USER' });
    return c.json<OkResponse>({ type: 'ok', message: 'Chalk mark left in the comments.' });
  } catch (e) {
    console.error('chalk failed', e);
    await releaseChalk(kv, data.day, who.userId, context.postId, me.ways.length, me.chalked);
    return c.json<ErrorResponse>(fail('Could not post the comment.'), 500);
  }
});

api.post('/subscribe', async (c) => {
  const who = await currentWho();
  if (!who.userId) return c.json<ErrorResponse>(fail('Log in to join.'), 401);
  try {
    await reddit.subscribeToCurrentSubreddit();
    return c.json<OkResponse>({ type: 'ok', message: `Joined r/${context.subredditName}.` });
  } catch (e) {
    console.error('subscribe failed', e);
    return c.json<ErrorResponse>(fail('Could not join right now.'), 500);
  }
});

/**
 * Post a forged trial. The maker must have cleared it (the proof), the server re-checks the board with the solver, and
 * the post goes up as a new interactive post that plays the forged board. Three posts per player per day, and twelve
 * tries at posting (each runs the solver), so a client cannot make the server solve boards without limit.
 */
api.post('/forge', async (c) => {
  const who = await currentWho();
  if (!who.userId || !who.username) return c.json<ErrorResponse>(fail('Log in to forge a trial.'), 401);
  const body = await c.req.json<ForgeRequest>().catch(() => null);
  if (!body) return c.json<ErrorResponse>(fail('Missing trial.'), 400);
  const postsKey = `fw:forgequota:${today()}:${who.userId}`;
  const triesKey = `fw:forgetries:${today()}:${who.userId}`;
  if (Number((await kv.get(postsKey)) ?? 0) >= 3) return c.json<ErrorResponse>(fail('Three trials a day is the limit. Come back tomorrow.'), 429);
  const tries = await kv.incrBy(triesKey, 1);
  await kv.expire(triesKey, 2 * 86_400);
  if (tries > 12) return c.json<ErrorResponse>(fail('That is a lot of tries for one day. Come back tomorrow.'), 429);
  const verdict = verifyForge(body.puzzle, body.proof);
  if ('error' in verdict) return c.json<ErrorResponse>(fail(verdict.error), 400);
  if (!verdict.check.ok) return c.json<ErrorResponse>(fail(verdict.check.reason), 400);
  const title = cleanTitle(body.title);
  const id = await saveForge(kv, { title, author: who.username, puzzle: verdict.puzzle, wayKeys: verdict.check.wayKeys });
  try {
    const ways = verdict.check.ways;
    const post = await reddit.submitCustomPost({
      subredditName: context.subredditName,
      title: `Foefall trial by u/${who.username}: ${title || 'Untitled'} · ${ways} ${ways === 1 ? 'way' : 'ways'}`,
      entry: 'default',
      postData: { forge: id },
      runAs: 'USER',
      userGeneratedContent: { text: title || 'Untitled trial' },
      textFallback: {
        text: `A Foefall trial built by u/${who.username}. It plays inside this post. If you only see this text, update the Reddit app or open the post on reddit.com in a browser.`,
      },
    });
    await kv.set(`fw:post:${post.id}`, `forge:${id}`);
    await setForgePost(kv, id, post.id);
    await recordForgePost(post.id);
    await kv.incrBy(postsKey, 1);
    await kv.expire(postsKey, 2 * 86_400);
    await flairPost(post.id, PLAYER_FLAIR);
    return c.json<ForgeResponse>({ type: 'forge', id, postId: post.id, url: `https://reddit.com/r/${context.subredditName}/comments/${post.id.replace(/^t3_/, '')}` });
  } catch (e) {
    console.error('forge post failed', e);
    return c.json<ErrorResponse>(fail('The trial is saved, but the post could not be created.'), 500);
  }
});
