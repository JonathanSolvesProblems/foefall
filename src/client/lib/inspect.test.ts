import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { forecast, initialState, resolveStrikes, type State } from '../../shared/engine/rules';
import { trialFor, type SeasonDay } from '../../shared/game';
import { inspectTile } from './inspect';

/** Monsters the forecast says fall, as the game passes them in. */
const doomedOf = (s: State) => new Set(resolveStrikes(s).state.fallen.map((f) => f.id));

const season = JSON.parse(readFileSync('src/server/season.json', 'utf8')) as SeasonDay[];

describe('inspect a tile', () => {
  it('describes every piece and every terrain tile of every trial, short enough for the two-line hint row', () => {
    let described = 0;
    for (let day = 1; day <= season.length; day++) {
      const s = initialState(trialFor(season, day).puzzle);
      const strikes = forecast(s);
      for (let y = 0; y < s.h; y++) {
        for (let x = 0; x < s.w; x++) {
          const info = inspectTile(s, strikes, x, y, doomedOf(s));
          const piece = s.units.some((u) => u.x === x && u.y === y) || s.lamps.some((l) => l.x === x && l.y === y);
          const terrain = s.tiles[y * s.w + x] !== 'floor';
          if (piece || terrain) expect(info, `day ${day} ${x},${y} has no description`).not.toBeNull();
          if (info) {
            // The hint row holds two lines of 13 px text at 360 px wide: about 110 characters.
            expect(info.text.length, `day ${day} ${x},${y}: "${info.text}"`).toBeLessThanOrEqual(110);
            expect(info.text).not.toMatch(/undefined|NaN|\s\s/);
            described++;
          }
        }
      }
    }
    expect(described).toBeGreaterThan(1000);
  });

  it('points the board at a monster’s own strike, and says who strikes a tile', () => {
    const s = initialState(trialFor(season, 15).puzzle);
    const strikes = forecast(s);
    const wolf = s.units.find((u) => u.side === 'enemy' && u.mob === 'wolf')!;
    const info = inspectTile(s, strikes, wolf.x, wolf.y)!;
    expect(info.focus).toBe(wolf.id);
    expect(info.text).toMatch(/^Wolf: Bites the tile it faces\. Faces (up|right|down|left)\./);
    // Day 15's Boars shake thorns onto open tiles: each such tile names a Boar as its striker.
    const boar = s.units.find((u) => u.side === 'enemy' && u.mob === 'boar')!;
    const open = strikes.find((e) => e.attacker === boar.id)!.tiles.find(([x, y]) => !s.units.some((u) => u.x === x && u.y === y))!;
    expect(inspectTile(s, strikes, open[0], open[1])?.text).toMatch(/^Struck by (the Boar|2 Boars)/);
  });

  it('says a monster falls when the forecast says so', () => {
    const s = initialState(trialFor(season, 15).puzzle);
    const boar = s.units.find((u) => u.side === 'enemy' && u.mob === 'boar')!;
    const text = inspectTile(s, forecast(s), boar.x, boar.y, new Set([boar.id]))?.text ?? '';
    // It names the cause, so it never reads as the monster falling by itself.
    expect(text).toMatch(/(Struck by .+, so it falls|Another strike fells it)\.$/);
    expect(text).not.toMatch(/Falls when you press Strike/);
  });
});
