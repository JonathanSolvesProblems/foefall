import { describe, expect, it } from 'vitest';
import { solve } from './engine/solver';
import { initialState, type Puzzle, type State } from './engine/rules';
import { memoryKV, type Who } from './game';
import {
  arrivals,
  holdable,
  holds,
  loadVigil,
  recordVigilStrike,
  VIGIL_DAWN,
  VIGIL_HEROES,
  VIGIL_LAMPS,
  vigilChalkText,
  type VigilRun,
  vigilStart,
  vigilStrike,
} from './vigil';

const ana: Who = { userId: 't2_ana', username: 'ana', avatar: undefined };
const bo: Who = { userId: 't2_bo', username: 'bo', avatar: undefined };
const guest: Who = { userId: undefined, username: undefined, avatar: undefined };

const fallen = (k: string) => (k ? k.split('|').length : 0);
/** A good player's line: fell the most while every hero stands and at most one lamp goes. */
const bestLine = (p: Puzzle) => {
  const ways = solve(p, { accept: holds, budget: 150_000 }).ways;
  return [...ways].sort((a, b) => fallen(b.key) - fallen(a.key))[0]?.line ?? [];
};

/** Every unit and lamp on its own floor tile, inside the board. */
function sound(p: Puzzle): string | null {
  const s: State = initialState(p);
  const seen = new Set<string>();
  for (const t of [...s.units, ...s.lamps]) {
    const k = `${t.x},${t.y}`;
    if (t.x < 0 || t.y < 0 || t.x >= p.w || t.y >= p.h) return `${t.id} off the board`;
    if ((p.rows[t.y] ?? '')[t.x] !== '.') return `${t.id} on ${(p.rows[t.y] ?? '')[t.x]}`;
    if (seen.has(k)) return `two things on ${k}`;
    seen.add(k);
  }
  return null;
}

describe('the Vigil', () => {
  it('opens the same night for everyone on a day: three heroes guarding three lamps, three monsters taking aim', () => {
    for (let day = 1; day <= 40; day++) {
      const a = vigilStart(day);
      expect(vigilStart(day)).toEqual(a);
      expect(a.puzzle.heroes).toHaveLength(VIGIL_HEROES);
      expect(a.puzzle.lamps).toHaveLength(VIGIL_LAMPS);
      expect(a.puzzle.enemies).toHaveLength(3);
      expect(new Set(a.puzzle.heroes.map((h) => h.cls)).size).toBe(VIGIL_HEROES);
      expect(sound(a.puzzle), `day ${day}`).toBeNull();
      expect(holdable(a.puzzle), `day ${day}`).toBe(true);
    }
    expect(vigilStart(41).puzzle).not.toEqual(vigilStart(40).puzzle);
  });

  it('carries the board on: every wave a good player meets is sound, can be held, and the night gets busier', () => {
    for (const day of [22, 23, 24, 25]) {
      let run: VigilRun = vigilStart(day);
      const ids = new Set(run.puzzle.enemies.map((e) => e.id));
      for (let i = 0; i < 12 && !run.over; i++) {
        const r = vigilStrike(run, bestLine(run.puzzle));
        if (r.type === 'error') throw new Error(r.message);
        expect(r.run.felled).toBe(run.felled + r.result.felled);
        if (r.run.over) break;
        const next = r.run;
        expect(next.wave).toBe(run.wave + 1);
        expect(sound(next.puzzle), `day ${day} wave ${next.wave}`).toBeNull();
        expect(holdable(next.puzzle), `day ${day} wave ${next.wave}`).toBe(true);
        expect(next.puzzle.enemies.length).toBeLessThanOrEqual(8);
        expect(next.puzzle.lamps.every((l) => l.lit)).toBe(true);
        expect(r.result.arriving).toBeLessThanOrEqual(arrivals(next.wave));
        // A new monster never takes an old one's name.
        for (const e of next.puzzle.enemies.filter((e) => !run.puzzle.enemies.some((o) => o.id === e.id))) {
          expect(ids.has(e.id), `${e.id} reused`).toBe(false);
          ids.add(e.id);
        }
        run = next;
      }
    }
    expect(arrivals(2)).toBeLessThan(arrivals(12));
  }, 120_000);

  it('keeps its promise when the survivors alone would leave no way through: some fall back into the dark', () => {
    // A player who fells as little as possible lets survivors pile up; on day 35 that leaves a board no line can hold.
    const fewest = (p: Puzzle) => [...solve(p, { accept: holds, budget: 150_000 }).ways].sort((a, b) => fallen(a.key) - fallen(b.key))[0]?.line ?? [];
    let run: VigilRun = vigilStart(35);
    let retreats = 0;
    for (let i = 0; i < 8 && !run.over; i++) {
      const r = vigilStrike(run, fewest(run.puzzle));
      if (r.type === 'error') throw new Error(r.message);
      if (r.run.over) break;
      if (r.result.retreated > 0) {
        retreats++;
        expect(r.result.arriving).toBe(0);
        expect(r.run.puzzle.enemies.length).toBe(run.puzzle.enemies.length - r.result.felled - r.result.retreated);
      }
      expect(holdable(r.run.puzzle), `wave ${r.run.wave}`).toBe(true);
      run = r.run;
    }
    expect(retreats).toBeGreaterThan(0);
  }, 60_000);

  it('replays exactly: the same board and the same turn always make the same next wave', () => {
    const run = vigilStart(30);
    const line = bestLine(run.puzzle);
    expect(vigilStrike(run, line)).toEqual(vigilStrike(structuredClone(run), structuredClone(line)));
  });

  it('ends when a hero falls, when the last lamp goes out, or at dawn', () => {
    const run = vigilStart(22);
    // Doing nothing leaves the heroes where the monsters aim (the opening always threatens a hero or a lamp).
    const idle = vigilStrike(run, []);
    if (idle.type === 'error') throw new Error(idle.message);
    expect(idle.result.heroLost || idle.result.lampsOut > 0).toBe(true);
    if (idle.result.heroLost) expect(idle.run.over).toBe('hero');

    // The last lamp: a board with one lamp, struck by a wolf that nothing stops.
    const one: VigilRun = {
      ...run,
      puzzle: {
        ...run.puzzle,
        rows: ['......', '......', '......', '......', '......', '......'],
        heroes: [{ id: 'h1', side: 'hero', cls: 'vanguard', x: 5, y: 5, hp: 1 }],
        enemies: [{ id: 'e1', side: 'enemy', mob: 'wolf', x: 0, y: 0, hp: 1, dir: 'E' }],
        lamps: [{ id: 'l1', x: 1, y: 0, lit: true }],
      },
    };
    const dark = vigilStrike(one, []);
    expect(dark.type === 'ok' && dark.run.over).toBe('lamps');

    // Dawn: hold the last wave and the night is over.
    const lastWave = vigilStrike({ ...one, wave: VIGIL_DAWN, puzzle: { ...one.puzzle, enemies: [{ ...one.puzzle.enemies[0]!, dir: 'S' }] } }, []);
    expect(lastWave.type === 'ok' && lastWave.run.over).toBe('dawn');
    expect(vigilStrike({ ...run, over: 'lamps' }, []).type).toBe('error');
    // An impossible turn is refused, not played.
    expect(vigilStrike(run, [{ hero: 'h1', to: [99, 99], target: null }]).type).toBe('error');
  });

  it('saves a signed-in run wave by wave, ranks it, and refuses stale or doubled strikes', async () => {
    const kv = memoryKV();
    const v0 = await loadVigil(kv, { day: 22, who: ana });
    expect(v0).toMatchObject({ saved: true, runs: 0, board: [] });
    expect(v0.run).toEqual(vigilStart(22));
    const line = bestLine(v0.run.puzzle);
    const s1 = await recordVigilStrike(kv, { day: 22, who: ana, actions: line, wave: 1, nowMs: 1000 });
    if (s1.type === 'error') throw new Error(s1.message);
    expect(s1.view.run.wave).toBe(2);
    expect(s1.view.runs).toBe(1);
    expect(s1.view.board[0]).toEqual({ name: 'ana', felled: s1.view.run.felled, wave: 2 });
    // The same wave again (a double tap, a second tab) is refused.
    expect((await recordVigilStrike(kv, { day: 22, who: ana, actions: line, wave: 1, nowMs: 2000 })).type).toBe('error');
    // A run opened before midnight UTC and struck after it is refused.
    expect((await recordVigilStrike(kv, { day: 23, who: ana, actions: line, wave: 1, clientDay: 22, nowMs: 3000 })).type).toBe('error');
    // Read back after a reload.
    expect((await loadVigil(kv, { day: 22, who: ana })).run).toEqual(s1.view.run);
    // A logged-out player plays on the device; the server keeps nothing for them.
    expect((await recordVigilStrike(kv, { day: 22, who: guest, actions: line, wave: 1, nowMs: 4000 })).type).toBe('error');
    expect((await loadVigil(kv, { day: 22, who: guest })).saved).toBe(false);
    // Signed in but with no name to put on the board: plays on the device too, instead of every strike being refused.
    expect((await loadVigil(kv, { day: 22, who: { userId: 't2_anon', username: undefined, avatar: undefined } })).saved).toBe(false);
    // A second player starts fresh and is ranked against the first.
    const b = await recordVigilStrike(kv, { day: 22, who: bo, actions: [], wave: 1, nowMs: 5000 });
    if (b.type === 'error') throw new Error(b.message);
    expect(b.view.runs).toBe(2);
    expect(b.view.board.map((r) => r.name)).toContain('bo');
  });

  it('writes the chalk mark from the finished run', () => {
    const run = { ...vigilStart(22), wave: 9, felled: 23, over: 'lamps' as const };
    expect(vigilChalkText('ana', run)).toBe("**u/ana** held tonight's Vigil to wave 9 and felled 23 monsters.");
    expect(vigilChalkText('ana', { ...run, over: 'dawn', felled: 1 })).toBe("**u/ana** held tonight's Vigil until dawn and felled 1 monster.");
  });
});
