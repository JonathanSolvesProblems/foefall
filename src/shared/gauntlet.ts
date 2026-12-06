// The Gauntlet: a daily run of six floors that climb the moon from New to Broken, with three lives. A failed Strike
// costs a life and the floor is tried again; the run ends when the lives run out or the sixth floor falls. Everyone
// gets the same six floors on a given day, and each player gets one run a day, saved as they go.
// Asked for by a player (u/SurprisingJack, 30 November 2026): "I wish there was also a progression mode. I just love
// rogue likes so much."
import { TIERS, type TierId } from './engine/generator';
import { type Action, playTurn, type Puzzle } from './engine/rules';
import { type KV, RETENTION_SECONDS, type Who } from './game';

export const GAUNTLET_TIERS: readonly TierId[] = ['new', 'crescent', 'quarter', 'gibbous', 'full', 'broken'];
export const GAUNTLET_LIVES = 3;

export type GauntletDay = { day: number; floors: { tier: TierId; puzzle: Puzzle; wayKeys: string[] }[] };

/** Where a run stands. `floor` is both the floor being played (0-based) and the number of floors cleared. */
export type Run = { floor: number; lives: number };

export type GauntletRow = { name: string; floors: number; lives: number };

export type GauntletView = {
  type: 'gauntlet';
  day: number;
  floors: number;
  floor: number;
  lives: number;
  /** The run is finished: out of lives, or every floor cleared. */
  over: boolean;
  perfect: boolean;
  /** The floor being played (or the last one reached, once the run is over). */
  tier: TierId;
  moon: string;
  feel: string;
  /** The floor to play; null once the run is over. */
  puzzle: Puzzle | null;
  /** Logged in: the run is saved and ranked. Logged out: it is played but not kept. */
  saved: boolean;
  board: GauntletRow[];
  runs: number;
};

/** `day` is the day the client's run belongs to, so a strike sent after midnight UTC is not applied to the new day. */
export type GauntletStrikeRequest = { actions: Action[]; floor: number; day?: number | undefined; guest?: Run | undefined };
export type GauntletStrikeResponse = { type: 'gauntlet-strike'; win: boolean; wayKey: string; view: GauntletView };

const K = {
  run: (day: number, userId: string) => `fg:${day}:run:${userId}`,
  board: (day: number) => `fg:${day}:board`,
  stats: (day: number) => `fg:${day}:stats`,
};

export function gauntletFor(all: readonly GauntletDay[], day: number): GauntletDay {
  const n = all.length;
  const g = all[(((day - 1) % n) + n) % n];
  if (!g) throw new Error('empty gauntlet');
  return g;
}

/** Lower is better, so the deepest runs come first from zRange: floors, then lives left, then who got there first. */
function boardScore(r: Run, secondsIntoDay: number): number {
  return (100 - (r.floor * 10 + r.lives)) * 100_000 + secondsIntoDay;
}

function isOver(g: GauntletDay, r: Run): boolean {
  return r.lives <= 0 || r.floor >= g.floors.length;
}

function cleanRun(g: GauntletDay, r: Partial<Run> | undefined): Run {
  const floor = Math.max(0, Math.min(g.floors.length, Math.floor(Number(r?.floor ?? 0)) || 0));
  const lives = Math.max(0, Math.min(GAUNTLET_LIVES, Math.floor(Number(r?.lives ?? GAUNTLET_LIVES))));
  return { floor, lives: Number.isFinite(lives) ? lives : GAUNTLET_LIVES };
}

async function loadRun(kv: KV, g: GauntletDay, day: number, userId: string): Promise<Run> {
  const raw = await kv.hGetAll(K.run(day, userId));
  if (!raw.floor && !raw.lives) return { floor: 0, lives: GAUNTLET_LIVES };
  return cleanRun(g, { floor: Number(raw.floor), lives: Number(raw.lives) });
}

/** `day` is the real day: the floors wrap with the season (day 121 plays day 1's), but each day keeps its own board. */
async function view(kv: KV, g: GauntletDay, day: number, r: Run, saved: boolean): Promise<GauntletView> {
  const [top, stats] = await Promise.all([kv.zRange(K.board(day), 0, 9, { by: 'rank' }), kv.hGetAll(K.stats(day))]);
  const over = isOver(g, r);
  const at = g.floors[Math.min(r.floor, g.floors.length - 1)]!;
  return {
    type: 'gauntlet',
    day,
    floors: g.floors.length,
    floor: r.floor,
    lives: r.lives,
    over,
    perfect: r.floor >= g.floors.length,
    tier: at.tier,
    moon: TIERS[at.tier].moon,
    feel: TIERS[at.tier].feel,
    puzzle: over ? null : g.floors[r.floor]!.puzzle,
    saved,
    board: top.map(({ member, score }) => {
      const v = 100 - Math.floor(score / 100_000);
      return { name: member, floors: Math.floor(v / 10), lives: v % 10 };
    }),
    runs: Number(stats.runs ?? 0),
  };
}

/** Today's run for this player, or a fresh one. A logged-out player always starts fresh (nothing is kept). */
export async function loadGauntlet(kv: KV, all: readonly GauntletDay[], opts: { day: number; who: Who }): Promise<GauntletView> {
  const g = gauntletFor(all, opts.day);
  const r = opts.who.userId ? await loadRun(kv, g, opts.day, opts.who.userId) : { floor: 0, lives: GAUNTLET_LIVES };
  return view(kv, g, opts.day, r, !!opts.who.userId);
}

/**
 * One Strike on the current floor. The server replays the turn with the same rules as the client, so a run can only
 * advance on a real win. `floor` is the floor the client was showing: a mismatch (two tabs, a double tap) is refused
 * rather than applied twice.
 */
export async function recordGauntletStrike(
  kv: KV,
  all: readonly GauntletDay[],
  opts: { day: number; who: Who; actions: Action[]; floor: number; clientDay?: number | undefined; guest?: Run | undefined; nowMs: number }
): Promise<GauntletStrikeResponse | { type: 'error'; message: string }> {
  // A run opened before midnight UTC and struck after it: refuse, rather than play its moves on the new day's floors.
  if (opts.clientDay !== undefined && opts.clientDay !== opts.day) {
    return { type: 'error', message: 'A new day’s Gauntlet has opened. Reopen the Gauntlet to start it.' };
  }
  const g = gauntletFor(all, opts.day);
  const userId = opts.who.userId;
  const r = userId ? await loadRun(kv, g, opts.day, userId) : cleanRun(g, opts.guest);
  if (isOver(g, r)) return { type: 'error', message: 'Today’s run is over. A new Gauntlet opens with tomorrow’s moon.' };
  if (opts.floor !== r.floor) return { type: 'error', message: 'This run moved on in another window. Reopen the Gauntlet.' };
  const played = playTurn(g.floors[r.floor]!.puzzle, opts.actions);
  if (!played) return { type: 'error', message: 'That turn is not possible on this floor.' };
  const next: Run = played.outcome.win ? { floor: r.floor + 1, lives: r.lives } : { floor: r.floor, lives: r.lives - 1 };
  if (userId && opts.who.username) {
    const key = K.run(opts.day, userId);
    const fresh = r.floor === 0 && r.lives === GAUNTLET_LIVES;
    await kv.hSet(key, { floor: String(next.floor), lives: String(next.lives) });
    await kv.expire(key, RETENTION_SECONDS);
    if (fresh) await kv.hIncrBy(K.stats(opts.day), 'runs', 1);
    const secondsIntoDay = Math.floor((opts.nowMs % 86_400_000) / 1000);
    await kv.zAdd(K.board(opts.day), { member: opts.who.username, score: boardScore(next, secondsIntoDay) });
    await kv.expire(K.board(opts.day), RETENTION_SECONDS);
    if (next.floor >= g.floors.length) await kv.hIncrBy(K.stats(opts.day), 'perfect', 1);
    if (fresh || next.floor >= g.floors.length) await kv.expire(K.stats(opts.day), RETENTION_SECONDS);
  }
  return { type: 'gauntlet-strike', win: played.outcome.win, wayKey: played.outcome.wayKey, view: await view(kv, g, opts.day, next, !!userId) };
}
