// The Vigil: one long night on one board.
//
// Asked for by u/SurprisingJack (6 December 2026, on a 7-day streak): "once I understood the hang of it ... it's
// becoming a bit boring ... because it's a puzzle, there is also no choice, and thus, no tactics ... I imagine you have
// tried a more endless approach? of foes spawning and attacking the candles, attacking the PCs". u/star75legacy asked
// for more than one turn on 30 November.
//
// Every wave is an ordinary Foefall turn: plan, Strike, and every monster strikes at once. The board carries on. A
// monster that lives through a wave walks and takes new aim at a hero or a lamp, and new ones come out of the dark,
// more as the night goes on. A lamp that goes out is gone. The vigil ends when a hero falls, when the last lamp goes
// out, or at dawn. The score is how many monsters fell, so a wave has no single answer: fell two now and lose a lamp,
// or keep every lamp lit and leave a Boar standing into the next wave.
//
// Fair by construction: every wave is checked to leave at least one line that keeps every hero standing and loses at
// most one lamp, so the night can close in, but never all at once. Fewer arrive when a full wave would break that, and
// if the survivors alone would, the most dangerous fall back into the dark. Everyone starts the same night on a given
// day; the waves after that follow from each player's own choices and a seed of the day and the wave, so the server
// can replay any run exactly.

import { makeRng, type Rng } from './engine/rng';
import {
  type Action,
  applyAction,
  type ClassId,
  DIR_LIST,
  DIR_VEC,
  type Dir,
  type Enemy,
  enemies,
  forecast,
  type Hero,
  heroes,
  HERO_HP,
  initialState,
  isOpen,
  knifePath,
  lampAt,
  type Lamp,
  manhattan,
  type MobId,
  playTurn,
  type Puzzle,
  reachable,
  resolveStrikes,
  type State,
  strikeTiles,
  unitAt,
  unitById,
} from './engine/rules';
import { solve } from './engine/solver';
import { type KV, RETENTION_SECONDS, type Who } from './game';

export const VIGIL_SIZE = 6;
export const VIGIL_LAMPS = 3;
export const VIGIL_HEROES = 3;
/** Hold through this wave and dawn breaks. */
export const VIGIL_DAWN = 30;
const OPENING = 3;
/** The most monsters on the board at once, so a crowded board still leaves room to move. */
const MAX_MONSTERS = 8;
/** How far a monster walks before it takes aim. */
const MOB_STEPS = 2;
const CLASS_LIST: readonly ClassId[] = ['vanguard', 'reaver', 'gloamhunter', 'hexweaver', 'shardcaller'];

export type VigilEnd = 'hero' | 'lamps' | 'dawn';

/** Where a vigil stands. `puzzle` is the board for wave `wave`, with every lamp on it still lit. */
export type VigilRun = { day: number; wave: number; felled: number; nextId: number; puzzle: Puzzle; over: VigilEnd | null };

/** What one wave did. `retreated` survivors fell back into the dark so the next wave could still be held. */
export type WaveResult = { felled: number; lampsOut: number; heroLost: boolean; clean: boolean; arriving: number; retreated: number };

/** New monsters for wave `w` (the opening board has three). The night gets busier as it goes on. */
export function arrivals(w: number): number {
  return Math.min(4, 1 + Math.floor(w / 3));
}

function seed(day: number, wave: number, attempt: number): number {
  return (day * 104_729 + wave * 7_919 + attempt * 31 + 0x51ed) >>> 0;
}

const key = (x: number, y: number) => `${x},${y}`;

function mobsFor(wave: number): readonly MobId[] {
  return wave < 3 ? ['wolf', 'boar', 'thief'] : ['wolf', 'boar', 'thief', 'acolyte'];
}

function puzzleOf(day: number, s: Pick<State, 'units' | 'lamps'>, rows: string[]): Puzzle {
  return {
    id: `vigil-${day}`,
    w: VIGIL_SIZE,
    h: VIGIL_SIZE,
    rows,
    heroes: s.units.filter((u): u is Hero => u.side === 'hero').map((h) => ({ ...h })).sort((a, b) => a.id.localeCompare(b.id)),
    enemies: s.units
      .filter((u): u is Enemy => u.side === 'enemy')
      .map((e) => ({ ...e }))
      .sort((a, b) => Number(a.id.slice(1)) - Number(b.id.slice(1))),
    lamps: s.lamps.filter((l) => l.lit).map((l) => ({ ...l })),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// How the monsters choose

/** A strike on a hero is worth most, then a lamp; a monster avoids striking its own kind. */
function aimScore(s: State, e: Enemy): number {
  let score = 0;
  for (const [x, y] of strikeTiles(s, e)) {
    const u = unitAt(s, x, y);
    if (u?.side === 'hero') score += 3;
    else if (u?.side === 'enemy') score -= 2;
    if (lampAt(s, x, y)?.lit) score += 2;
  }
  return score;
}

/** Open tiles a monster can walk to in `steps` or fewer, with the steps each takes. */
function walkable(s: State, e: Enemy, steps: number): { x: number; y: number; d: number }[] {
  const out = [{ x: e.x, y: e.y, d: 0 }];
  const seen = new Set([key(e.x, e.y)]);
  let frontier = [{ x: e.x, y: e.y }];
  for (let d = 1; d <= steps; d++) {
    const next: { x: number; y: number }[] = [];
    for (const p of frontier) {
      for (const dir of DIR_LIST) {
        const [dx, dy] = DIR_VEC[dir];
        const nx = p.x + dx;
        const ny = p.y + dy;
        if (seen.has(key(nx, ny)) || !isOpen(s, nx, ny)) continue;
        seen.add(key(nx, ny));
        next.push({ x: nx, y: ny });
        out.push({ x: nx, y: ny, d });
      }
    }
    frontier = next;
  }
  return out;
}

/**
 * Walk (up to `steps`) and turn to the best aim: the most heroes and lamps in its strike. With nothing in reach it
 * closes on the nearest hero or lamp. Ties are broken by the wave's seed, so the same board always plays the same.
 */
function aim(rng: Rng, s: State, e: Enemy, steps: number): void {
  const targets = [...heroes(s).map((h) => [h.x, h.y] as const), ...s.lamps.filter((l) => l.lit).map((l) => [l.x, l.y] as const)];
  const dirs: readonly Dir[] = e.mob === 'boar' ? [e.dir] : DIR_LIST;
  const spots = rng.shuffle(walkable(s, e, steps));
  const from = { x: e.x, y: e.y, dir: e.dir };
  let best = { ...from, score: -Infinity };
  for (const p of spots) {
    const near = targets.length ? Math.min(...targets.map(([tx, ty]) => manhattan(p.x, p.y, tx, ty))) : 0;
    for (const dir of rng.shuffle(dirs)) {
      e.x = p.x;
      e.y = p.y;
      e.dir = dir;
      // Last tie-break: face into the board (a Thief aimed off the edge throws at nothing).
      const score = aimScore(s, e) - 0.1 * p.d - 0.01 * near + 0.001 * strikeTiles(s, e).length;
      if (score > best.score) best = { x: p.x, y: p.y, dir, score };
    }
  }
  e.x = best.x;
  e.y = best.y;
  e.dir = best.dir;
}

/** Tiles a new monster may come in on: open floor, not next to a hero, the board's edge first. */
function arrivalTiles(s: State): [number, number][] {
  const hs = heroes(s);
  const out: [number, number][] = [];
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      if (!isOpen(s, x, y)) continue;
      if (hs.some((h) => manhattan(h.x, h.y, x, y) < 2)) continue;
      out.push([x, y]);
    }
  const edge = (x: number, y: number) => x === 0 || y === 0 || x === s.w - 1 || y === s.h - 1;
  const outer = out.filter(([x, y]) => edge(x, y));
  return outer.length > 0 ? outer : out;
}

// ---------------------------------------------------------------------------------------------------------------------
// Fairness: a line that keeps every hero standing

/** Fast check first: each hero walks off every struck tile (heroes lifted off the board, so knives fly their full path). */
function holdByWalking(p: Puzzle): boolean {
  const s0 = initialState(p);
  const lifted: State = { ...s0, units: s0.units.filter((u) => u.side === 'enemy') };
  const danger = new Set<string>();
  for (const e of enemies(lifted)) {
    const tiles = e.mob === 'thief' ? knifePath(lifted, e) : strikeTiles(lifted, e);
    for (const [x, y] of tiles) danger.add(key(x, y));
  }
  const ids = heroes(s0).map((h) => h.id);
  for (const order of permutations(ids)) {
    let s: State | null = s0;
    for (const id of order) {
      const h = unitById(s, id) as Hero | undefined;
      if (!h) break;
      const spot: [number, number] | undefined = reachable(s, h).find(([x, y]) => !danger.has(key(x, y)));
      s = spot ? applyAction(s, { hero: id, to: spot, target: null }) : null;
      if (!s) break;
    }
    if (s && s.acted.length === ids.length && holds(resolveStrikes(s).state)) return true;
  }
  return false;
}

/** A wave played well ends like this: every hero standing, and at most one lamp lost. */
export const holds = (end: State) => end.lost.length === 0 && end.lamps.filter((l) => !l.lit).length <= 1;

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [[...xs]];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((rest) => [x, ...rest]));
}

/**
 * At least one line keeps every hero standing and loses at most one lamp. Walking away is tried first; then any line at
 * all, on a budget (a miss there only makes the night a little kinder).
 */
export function holdable(p: Puzzle): boolean {
  if (holdByWalking(p)) return true;
  const res = solve(p, { accept: holds, stopAtWays: 1, budget: 60_000 });
  return res.ways.length > 0;
}

// ---------------------------------------------------------------------------------------------------------------------
// The night

/** Everyone's first wave today: terrain, three lamps, three heroes guarding them, three monsters coming in. */
export function vigilStart(day: number): VigilRun {
  for (let attempt = 0; attempt < 400; attempt++) {
    const rng = makeRng(seed(day, 0, attempt));
    const rows = terrain(rng);
    const blank: State = initialState({ id: 'v', w: VIGIL_SIZE, h: VIGIL_SIZE, rows, heroes: [], enemies: [], lamps: [] });
    const lamps: Lamp[] = [];
    const inner = rng.shuffle(
      Array.from({ length: (VIGIL_SIZE - 2) ** 2 }, (_, i) => [1 + (i % (VIGIL_SIZE - 2)), 1 + Math.floor(i / (VIGIL_SIZE - 2))] as [number, number])
    );
    for (const [x, y] of inner) {
      if (lamps.length >= VIGIL_LAMPS) break;
      if (!isOpen(blank, x, y) || lamps.some((l) => manhattan(l.x, l.y, x, y) < 2)) continue;
      lamps.push({ id: `l${lamps.length + 1}`, x, y, lit: true });
    }
    if (lamps.length < VIGIL_LAMPS) continue;
    const s: State = { ...blank, lamps };
    const classes = rng.shuffle(CLASS_LIST).slice(0, VIGIL_HEROES);
    let placed = true;
    classes.forEach((cls, i) => {
      const l = lamps[i % lamps.length]!;
      const spots = rng.shuffle(
        Array.from({ length: VIGIL_SIZE * VIGIL_SIZE }, (_, k) => [k % VIGIL_SIZE, Math.floor(k / VIGIL_SIZE)] as [number, number]).filter(
          ([x, y]) => isOpen(s, x, y) && manhattan(x, y, l.x, l.y) <= 2
        )
      );
      const spot = spots[0];
      if (!spot) {
        placed = false;
        return;
      }
      s.units.push({ id: `h${i + 1}`, side: 'hero', cls, x: spot[0], y: spot[1], hp: HERO_HP });
    });
    if (!placed) continue;
    const opening = wave(rng, s, OPENING, 1, 1, false);
    if (!opening) continue;
    const puzzle = puzzleOf(day, opening.state, rows);
    if (!holdable(puzzle)) continue;
    // A first wave with nothing aimed at a hero or a lamp reads as flat.
    if (!forecast(initialState(puzzle)).some((ev) => ev.hits.some((id) => id.startsWith('h')) || ev.lampsOut.length > 0)) continue;
    return { day, wave: 1, felled: 0, nextId: opening.nextId, puzzle, over: null };
  }
  throw new Error(`no vigil for day ${day}`);
}

function terrain(rng: Rng): string[] {
  const grid = Array.from({ length: VIGIL_SIZE }, () => Array.from({ length: VIGIL_SIZE }, () => '.'));
  const place = (c: string, n: number) => {
    for (let i = 0; i < n; i++)
      for (let t = 0; t < 30; t++) {
        const x = rng.int(0, VIGIL_SIZE - 1);
        const y = rng.int(0, VIGIL_SIZE - 1);
        if (grid[y]![x] === '.') {
          grid[y]![x] = c;
          break;
        }
      }
  };
  place('#', rng.int(2, 3));
  place('~', rng.int(2, 3));
  return grid.map((r) => r.join(''));
}

/** The survivors walk and take aim, then `count` new monsters come in and take aim where they stand. */
function wave(rng: Rng, s0: State, count: number, w: number, nextId: number, survivorsWalk: boolean): { state: State; nextId: number } | null {
  const s: State = { ...s0, units: s0.units.map((u) => ({ ...u })), lamps: s0.lamps.map((l) => ({ ...l })) };
  if (survivorsWalk) for (const e of enemies(s)) aim(rng, s, e, MOB_STEPS);
  const room = Math.max(0, MAX_MONSTERS - enemies(s).length);
  const pool = mobsFor(w);
  let id = nextId;
  for (let i = 0; i < Math.min(count, room); i++) {
    const tiles = arrivalTiles(s);
    if (tiles.length === 0) return i === 0 && count > 0 && !survivorsWalk ? null : { state: s, nextId: id };
    const [x, y] = rng.pick(tiles);
    const e: Enemy = { id: `e${id++}`, side: 'enemy', mob: rng.pick(pool), x, y, hp: 1, dir: rng.pick(DIR_LIST) };
    s.units.push(e);
    aim(rng, s, e, 0);
  }
  return { state: s, nextId: id };
}

/**
 * The next wave, from the board the last one left. Each arrival count is tried a few times with a fresh roll; if no
 * roll leaves a line that keeps every hero standing, fewer come. If even nobody new leaves no such line, survivors fall
 * back into the dark until one does (`retreated`). Deterministic for a day, a wave and a board.
 */
function nextWave(day: number, w: number, end: State, nextId: number, rows: string[]): { puzzle: Puzzle; nextId: number; retreated: number } {
  const base: State = { ...end, units: end.units.map((u) => ({ ...u })), lamps: end.lamps.filter((l) => l.lit), acted: [], fallen: [], lost: [] };
  let last: { state: State; nextId: number } = { state: base, nextId };
  for (let count = arrivals(w); count >= 0; count--) {
    for (let attempt = 0; attempt < 4; attempt++) {
      const rng = makeRng(seed(day, w, count * 10 + attempt));
      const made = wave(rng, base, count, w, nextId, true);
      if (!made) continue;
      const puzzle = puzzleOf(day, made.state, rows);
      if (holdable(puzzle)) return { puzzle, nextId: made.nextId, retreated: 0 };
      last = made;
    }
  }
  // Nobody new, and the survivors still leave no line that keeps every hero standing. Every wave can be held, so the
  // survivors that threaten most fall back: the first whose leaving is enough, or else the worst one, and look again.
  let s = last.state;
  let retreated = 0;
  while (enemies(s).length > 0) {
    const cur = s;
    const without = (id: string): State => ({ ...cur, units: cur.units.filter((u) => u.id !== id) });
    const byThreat = [...enemies(cur)].sort((a, b) => aimScore(cur, b) - aimScore(cur, a) || Number(a.id.slice(1)) - Number(b.id.slice(1)));
    retreated++;
    const enough = byThreat.find((e) => holdable(puzzleOf(day, without(e.id), rows)));
    if (enough) return { puzzle: puzzleOf(day, without(enough.id), rows), nextId: last.nextId, retreated };
    s = without(byThreat[0]!.id);
  }
  return { puzzle: puzzleOf(day, s, rows), nextId: last.nextId, retreated };
}

/** One Strike in the vigil. The same function runs on the client (for the animation) and the server (to keep score). */
export function vigilStrike(run: VigilRun, actions: readonly Action[]): { type: 'error'; message: string } | { type: 'ok'; run: VigilRun; result: WaveResult } {
  if (run.over) return { type: 'error', message: 'This vigil is over. A new night falls with tomorrow’s moon.' };
  const played = playTurn(run.puzzle, actions);
  if (!played) return { type: 'error', message: 'That turn is not possible on this board.' };
  const end = played.end;
  const felled = end.fallen.length;
  const lampsOut = end.lamps.filter((l) => !l.lit).length;
  const lampsLeft = end.lamps.length - lampsOut;
  const heroLost = end.lost.length > 0;
  const over: VigilEnd | null = heroLost ? 'hero' : lampsLeft === 0 ? 'lamps' : run.wave >= VIGIL_DAWN ? 'dawn' : null;
  const result: WaveResult = { felled, lampsOut, heroLost, clean: played.outcome.win, arriving: 0, retreated: 0 };
  if (over) return { type: 'ok', run: { ...run, felled: run.felled + felled, over }, result };
  const next = nextWave(run.day, run.wave + 1, end, run.nextId, run.puzzle.rows);
  result.arriving = next.nextId - run.nextId;
  result.retreated = next.retreated;
  return {
    type: 'ok',
    run: { day: run.day, wave: run.wave + 1, felled: run.felled + felled, nextId: next.nextId, puzzle: next.puzzle, over: null },
    result,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Saved runs and the board (server side; the local preview passes an in-memory store)

export type VigilRow = { name: string; felled: number; wave: number };

export type VigilView = {
  type: 'vigil';
  day: number;
  /** The run as it stands: the board to play, or the last one played once it is over. */
  run: VigilRun;
  lampsTotal: number;
  dawn: number;
  /** Logged in: the run is saved and ranked. Logged out: it is played on this device and not kept. */
  saved: boolean;
  board: VigilRow[];
  runs: number;
};

/** `day` is the day the client's run belongs to, so a strike sent after midnight UTC is not applied to the new night. */
export type VigilStrikeRequest = { actions: Action[]; wave: number; day?: number | undefined };
export type VigilStrikeResponse = { type: 'vigil-strike'; result: WaveResult; view: VigilView };

const K = {
  run: (day: number, userId: string) => `fv:${day}:run:${userId}`,
  board: (day: number) => `fv:${day}:board`,
  stats: (day: number) => `fv:${day}:stats`,
  chalk: (day: number) => `fv:${day}:chalk`,
};

export const vigilKeys = K;

/** Lower is better, so the best vigils come first from zRange: monsters felled, then waves held, then who was first. */
function boardScore(r: VigilRun, secondsIntoDay: number): number {
  return (100_000 - (Math.min(r.felled, 999) * 100 + Math.min(r.wave, 99))) * 100_000 + secondsIntoDay;
}

const startCache = new Map<number, VigilRun>();
/** Today's opening board is the same for everyone; it takes a few milliseconds, so it is kept per day. */
export function vigilOpening(day: number): VigilRun {
  let r = startCache.get(day);
  if (!r) {
    r = vigilStart(day);
    startCache.set(day, r);
    if (startCache.size > 4) startCache.delete(startCache.keys().next().value!);
  }
  return structuredClone(r);
}

async function loadRun(kv: KV, day: number, userId: string): Promise<VigilRun> {
  const raw = await kv.get(K.run(day, userId));
  if (raw) {
    try {
      const r = JSON.parse(raw) as VigilRun;
      if (r.day === day && r.puzzle && typeof r.wave === 'number') return r;
    } catch {
      /* a damaged record starts the night over */
    }
  }
  return vigilOpening(day);
}

async function view(kv: KV, day: number, run: VigilRun, saved: boolean): Promise<VigilView> {
  const [top, stats] = await Promise.all([kv.zRange(K.board(day), 0, 9, { by: 'rank' }), kv.hGetAll(K.stats(day))]);
  return {
    type: 'vigil',
    day,
    run,
    lampsTotal: VIGIL_LAMPS,
    dawn: VIGIL_DAWN,
    saved,
    board: top.map(({ member, score }) => {
      const v = 100_000 - Math.floor(score / 100_000);
      return { name: member, felled: Math.floor(v / 100), wave: v % 100 };
    }),
    runs: Number(stats.runs ?? 0),
  };
}

/** Tonight's vigil for this player, or a fresh one. A logged-out player always starts fresh (nothing is kept). */
export async function loadVigil(kv: KV, opts: { day: number; who: Who }): Promise<VigilView> {
  // Saving needs a name for the board too; without one the vigil plays on the device, like a logged-out one.
  const userId = opts.who.username ? opts.who.userId : undefined;
  const run = userId ? await loadRun(kv, opts.day, userId) : vigilOpening(opts.day);
  return view(kv, opts.day, run, !!userId);
}

/**
 * One Strike in a saved vigil. The server replays the wave with the same rules as the client and builds the next one
 * itself, so a score can only come from real play. `wave` is the wave the client was showing: a mismatch (two tabs, a
 * double tap) is refused rather than applied twice.
 */
export async function recordVigilStrike(
  kv: KV,
  opts: { day: number; who: Who; actions: Action[]; wave: number; clientDay?: number | undefined; nowMs: number }
): Promise<VigilStrikeResponse | { type: 'error'; message: string }> {
  if (opts.clientDay !== undefined && opts.clientDay !== opts.day) {
    return { type: 'error', message: 'A new night has fallen. Reopen the Vigil to start it.' };
  }
  const userId = opts.who.userId;
  if (!userId || !opts.who.username) return { type: 'error', message: 'Log in to keep a vigil.' };
  const run = await loadRun(kv, opts.day, userId);
  if (run.over) return { type: 'error', message: 'Tonight’s vigil is over. A new night falls with tomorrow’s moon.' };
  if (opts.wave !== run.wave) return { type: 'error', message: 'This vigil moved on in another window. Reopen the Vigil.' };
  const r = vigilStrike(run, opts.actions);
  if (r.type === 'error') return r;
  const fresh = run.wave === 1;
  await kv.set(K.run(opts.day, userId), JSON.stringify(r.run));
  await kv.expire(K.run(opts.day, userId), RETENTION_SECONDS);
  if (fresh) {
    await kv.hIncrBy(K.stats(opts.day), 'runs', 1);
    await kv.expire(K.stats(opts.day), RETENTION_SECONDS);
  }
  if (r.run.over === 'dawn') await kv.hIncrBy(K.stats(opts.day), 'dawn', 1);
  const secondsIntoDay = Math.floor((opts.nowMs % 86_400_000) / 1000);
  await kv.zAdd(K.board(opts.day), { member: opts.who.username, score: boardScore(r.run, secondsIntoDay) });
  await kv.expire(K.board(opts.day), RETENTION_SECONDS);
  return { type: 'vigil-strike', result: r.result, view: await view(kv, opts.day, r.run, true) };
}

/** The chalk mark's words for a finished vigil. */
export function vigilChalkText(username: string, run: VigilRun): string {
  const n = `${run.felled} ${run.felled === 1 ? 'monster' : 'monsters'}`;
  return run.over === 'dawn'
    ? `**u/${username}** held tonight's Vigil until dawn and felled ${n}.`
    : `**u/${username}** held tonight's Vigil to wave ${run.wave} and felled ${n}.`;
}
