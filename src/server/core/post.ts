import { context, reddit, redis } from '@devvit/web/server';
import { TIERS, type TierId } from '../../shared/engine/generator';
import { trialFor } from '../../shared/game';
import { chalkThread } from './chalkthread';
import { claimPost, isPending } from './claims';
import { season, today } from './context';

type Flair = { text: string; backgroundColor: string; textColor: 'light' | 'dark' };

/** Post flair colours by difficulty, gentle green through fiendish red, with violet for Sunday's many-paths day. */
const TIER_FLAIR: Record<TierId, Pick<Flair, 'backgroundColor' | 'textColor'>> = {
  new: { backgroundColor: '#8cc98a', textColor: 'dark' },
  crescent: { backgroundColor: '#b5cf73', textColor: 'dark' },
  quarter: { backgroundColor: '#d9b66b', textColor: 'dark' },
  gibbous: { backgroundColor: '#e39a5c', textColor: 'dark' },
  full: { backgroundColor: '#d9694f', textColor: 'light' },
  broken: { backgroundColor: '#a8344b', textColor: 'light' },
  waning: { backgroundColor: '#7c6fc4', textColor: 'light' },
};

export function dayFlair(day: number): Flair {
  const tier = trialFor(season, day).tier;
  return { text: `Daily · ${TIERS[tier].feel}`, ...TIER_FLAIR[tier] };
}

export const PLAYER_FLAIR: Flair = { text: 'Built by a player', backgroundColor: '#3b3352', textColor: 'light' };

/**
 * Flair a post so the subreddit can filter daily trials by difficulty and tell them from player-built ones. The app is a
 * moderator, so free-text flair needs no template. Best effort: a post without flair still plays.
 */
export async function flairPost(postId: string, flair: Flair): Promise<boolean> {
  try {
    await reddit.setPostFlair({ subredditName: context.subredditName, postId: postId as `t3_${string}`, ...flair });
    return true;
  } catch (e) {
    console.warn('post flair failed', e);
    return false;
  }
}

/**
 * Post the trial for a day, once. Returns the post id, existing or new; the id is '' when another caller is posting it
 * at this moment.
 */
export async function postDay(day: number = today(), force = false): Promise<{ id: string; created: boolean }> {
  const claimKey = 'fw:dayposts';
  const existing = await redis.hGet(claimKey, String(day));
  if (existing && !isPending(existing) && !force) return { id: existing, created: false };
  if (!force) {
    const held = await claimPost(claimKey, String(day));
    if (held !== null) return { id: held, created: false };
  }
  const s = trialFor(season, day);
  const tier = TIERS[s.tier];
  const post = await reddit.submitCustomPost({
    subredditName: context.subredditName,
    title: `Foefall #${day} · ${tier.moon} · ${tier.feel}`,
    entry: 'default',
    postData: { day },
    textFallback: {
      text: `Foefall #${day} is a daily tactics puzzle that plays inside this post. If you only see this text, your Reddit app is too old to show it: update the app, or open the post on reddit.com in a browser.`,
    },
  });
  await redis.set(`fw:post:${post.id}`, String(day));
  await redis.hSet(claimKey, { [String(day)]: post.id });
  await flairPost(post.id, dayFlair(day));
  await chalkThread(post.id); // the stickied comment chalk marks reply to
  if (!force) await pinDay(day);
  return { id: post.id, created: true };
}

/**
 * Pin a day's trial to the top of the subreddit and unpin the day before, so anyone opening the subreddit (a judge with
 * the demo link, a player from a crosspost) sees today's trial first. Idempotent; best effort, since a trial that is not
 * pinned still plays.
 */
export async function pinDay(day: number = today()): Promise<boolean> {
  try {
    const id = await redis.hGet('fw:dayposts', String(day));
    if (!id || isPending(id)) return false;
    const prev = await redis.hGet('fw:dayposts', String(day - 1));
    if (prev && !isPending(prev)) {
      const p = await reddit.getPostById(prev as `t3_${string}`);
      if (p.stickied) await p.unsticky();
    }
    const post = await reddit.getPostById(id as `t3_${string}`);
    if (!post.stickied) await post.sticky(1);
    return true;
  } catch (e) {
    console.warn('pin failed', e);
    return false;
  }
}
