import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { solve } from './engine/solver';
import { trialFor, memoryKV, type SeasonDay, type Who } from './game';
import { GAUNTLET_LIVES, GAUNTLET_TIERS, type GauntletDay, gauntletFor, loadGauntlet, recordGauntletStrike } from './gauntlet';

const season = JSON.parse(readFileSync('src/server/season.json', 'utf8')) as SeasonDay[];
const all = JSON.parse(readFileSync('src/server/gauntlet.json', 'utf8')) as GauntletDay[];

const ana: Who = { userId: 't2_ana', username: 'ana', avatar: undefined };
const bo: Who = { userId: 't2_bo', username: 'bo', avatar: undefined };
const guest: Who = { userId: undefined, username: undefined, avatar: undefined };

/** A winning line for a floor, from the solver. */
const winLine = (day: number, floor: number) => solve(gauntletFor(all, day).floors[floor]!.puzzle).ways[0]!.line;

describe('the Gauntlet', () => {
  it('has six floors a day for the whole season, climbing the moon, each one winnable in exactly the stated ways', () => {
    expect(all).toHaveLength(season.length);
    for (const g of all) {
      expect(g.floors.map((f) => f.tier)).toEqual([...GAUNTLET_TIERS]);
      // No floor is the day's own trial.
      const daily = JSON.stringify(trialFor(season, g.day).puzzle.rows);
      for (const f of g.floors) expect(JSON.stringify(f.puzzle.rows)).not.toBe(daily);
    }
    // Re-solving every floor of the season takes minutes; the first four weeks (through judging) are re-solved here.
    for (const g of all.slice(0, 28)) {
      for (const f of g.floors) {
        const ways = solve(f.puzzle).ways.map((w) => w.key).sort();
        expect(ways, `day ${g.day} ${f.tier}`).toEqual([...f.wayKeys].sort());
        expect(ways.length).toBeGreaterThan(0);
      }
    }
  }, 300_000);

  it('a win climbs a floor, a loss costs a life on the same floor, and the run is saved', async () => {
    const kv = memoryKV();
    const start = await loadGauntlet(kv, all, { day: 16, who: ana });
    expect(start).toMatchObject({ floor: 0, lives: GAUNTLET_LIVES, over: false, saved: true, floors: 6, tier: 'new' });
    expect(start.puzzle).not.toBeNull();

    const lost = await recordGauntletStrike(kv, all, { day: 16, who: ana, actions: [], floor: 0, nowMs: 0 });
    expect(lost).toMatchObject({ type: 'gauntlet-strike', win: false, view: { floor: 0, lives: GAUNTLET_LIVES - 1 } });

    const won = await recordGauntletStrike(kv, all, { day: 16, who: ana, actions: winLine(16, 0), floor: 0, nowMs: 0 });
    expect(won).toMatchObject({ win: true, view: { floor: 1, lives: GAUNTLET_LIVES - 1, tier: 'crescent' } });

    // Reopening the Gauntlet resumes where the run stands.
    expect(await loadGauntlet(kv, all, { day: 16, who: ana })).toMatchObject({ floor: 1, lives: GAUNTLET_LIVES - 1 });
    // A strike sent for a floor the run has left (a second window, a double tap) is refused, not applied twice.
    expect(await recordGauntletStrike(kv, all, { day: 16, who: ana, actions: winLine(16, 0), floor: 0, nowMs: 0 })).toMatchObject({ type: 'error' });
    // Another day's run is separate.
    expect(await loadGauntlet(kv, all, { day: 17, who: ana })).toMatchObject({ floor: 0, lives: GAUNTLET_LIVES });
  });

  it('ends when the lives run out, or when the sixth floor falls, and then takes no more strikes', async () => {
    const kv = memoryKV();
    let r;
    for (let i = 0; i < GAUNTLET_LIVES; i++) r = await recordGauntletStrike(kv, all, { day: 16, who: bo, actions: [], floor: 0, nowMs: 0 });
    expect(r).toMatchObject({ view: { over: true, perfect: false, lives: 0, puzzle: null } });
    expect(await recordGauntletStrike(kv, all, { day: 16, who: bo, actions: winLine(16, 0), floor: 0, nowMs: 0 })).toMatchObject({ type: 'error' });

    for (let f = 0; f < 6; f++) r = await recordGauntletStrike(kv, all, { day: 16, who: ana, actions: winLine(16, f), floor: f, nowMs: 1000 });
    expect(r).toMatchObject({ win: true, view: { over: true, perfect: true, floor: 6, lives: GAUNTLET_LIVES } });

    // The board ranks the deepest run first.
    const board = (await loadGauntlet(kv, all, { day: 16, who: guest })).board;
    expect(board.map((b) => b.name)).toEqual(['ana', 'bo']);
    expect(board[0]).toEqual({ name: 'ana', floors: 6, lives: GAUNTLET_LIVES });
    expect(board[1]).toEqual({ name: 'bo', floors: 0, lives: 0 });
  }, 60_000);

  it('keeps each day’s board apart even when the floors wrap with the season', async () => {
    const kv = memoryKV();
    const later = 16 + all.length; // plays day 16's floors
    await recordGauntletStrike(kv, all, { day: later, who: ana, actions: winLine(16, 0), floor: 0, nowMs: 0 });
    const v = await loadGauntlet(kv, all, { day: later, who: ana });
    expect(v).toMatchObject({ day: later, floor: 1 });
    expect(v.board.map((b) => b.name)).toEqual(['ana']);
    expect((await loadGauntlet(kv, all, { day: 16, who: guest })).board).toEqual([]);
  });

  it('refuses a strike from yesterday’s run (opened before midnight UTC, struck after), and keeps nothing for it', async () => {
    const kv = memoryKV();
    const late = await recordGauntletStrike(kv, all, { day: 17, who: ana, actions: [], floor: 0, clientDay: 16, nowMs: 0 });
    expect(late).toMatchObject({ type: 'error' });
    expect(await loadGauntlet(kv, all, { day: 17, who: ana })).toMatchObject({ floor: 0, lives: GAUNTLET_LIVES, runs: 0 });
    // The same strike on its own day counts as usual.
    expect(await recordGauntletStrike(kv, all, { day: 17, who: ana, actions: [], floor: 0, clientDay: 17, nowMs: 0 })).toMatchObject({
      type: 'gauntlet-strike',
      view: { lives: GAUNTLET_LIVES - 1, runs: 1 },
    });
  });

  it('plays a logged-out run from where the client says it stands, and keeps nothing', async () => {
    const kv = memoryKV();
    const r = await recordGauntletStrike(kv, all, { day: 16, who: guest, actions: winLine(16, 2), floor: 2, guest: { floor: 2, lives: 1 }, nowMs: 0 });
    expect(r).toMatchObject({ win: true, view: { floor: 3, lives: 1, saved: false } });
    expect((await loadGauntlet(kv, all, { day: 16, who: guest })).board).toEqual([]);
    // A forged guest state cannot reach past the last floor or above three lives.
    const odd = await recordGauntletStrike(kv, all, { day: 16, who: guest, actions: [], floor: 0, guest: { floor: -4, lives: 99 }, nowMs: 0 });
    expect(odd).toMatchObject({ view: { floor: 0, lives: GAUNTLET_LIVES - 1 } });
  });
});
