import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { initialState } from '../../shared/engine/rules';
import { trialFor, type SeasonDay } from '../../shared/game';
import type { GauntletDay } from '../../shared/gauntlet';
import { type InputState, tapInput, view } from './input';
import { previewAction } from './preview';

const season = JSON.parse(readFileSync('src/server/season.json', 'utf8')) as SeasonDay[];
const gauntlet = JSON.parse(readFileSync('src/server/gauntlet.json', 'utf8')) as GauntletDay[];
const puzzles = [...season.map((d) => trialFor(season, d.day).puzzle), ...gauntlet.slice(0, 28).flatMap((g) => g.floors.map((f) => f.puzzle))];

describe('ability preview', () => {
  it('previews exactly the board a tap would make, for every ringed target of every hero, before and after a walk', () => {
    let previews = 0;
    for (const p of puzzles) {
      const base = initialState(p);
      for (const h of p.heroes) {
        const starts: InputState[] = [{ actions: [], selected: h.id, pending: null }];
        // Also from the first tile the hero can walk to, so a half-made walk is previewed with the walk in it.
        const first = view(base, starts[0]!).moveTiles[0];
        if (first) starts.push(tapInput(base, starts[0]!, first[0], first[1]).next);
        for (const i of starts) {
          for (const [x, y] of view(base, i).targetTiles) {
            const pv = previewAction(base, i, x, y);
            expect(pv, `${p.id} ${h.id} at ${x},${y}`).not.toBeNull();
            const tapped = tapInput(base, i, x, y);
            expect(tapped.kind).toBe('act');
            expect(pv!.display).toEqual(view(base, tapped.next).display);
            // The label shares the 80 px forecast box with the forecast line: two lines of 14 px text at most.
            expect(pv!.label.length, pv!.label).toBeLessThanOrEqual(80);
            expect(pv!.label).not.toMatch(/undefined|the tile/);
            previews++;
          }
        }
      }
    }
    expect(previews).toBeGreaterThan(500);
  }, 120_000);

  it('previews nothing where a tap would not use the ability', () => {
    const p = trialFor(season, 15).puzzle;
    const base = initialState(p);
    const i: InputState = { actions: [], selected: p.heroes[0]!.id, pending: null };
    const [mx, my] = view(base, i).moveTiles[0]!;
    expect(previewAction(base, i, mx, my)).toBeNull();
    expect(previewAction(base, i, p.heroes[0]!.x, p.heroes[0]!.y)).toBeNull();
  });
});
