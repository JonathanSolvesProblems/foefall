import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { initialState, outcomeOf, playTurn, resolveStrikes, type Puzzle } from '../../shared/engine/rules';
import { solve } from '../../shared/engine/solver';
import { trialFor, type SeasonDay } from '../../shared/game';
import { committedOf, type InputState, strikeInput, tapInput, tapsFor, view, waitInput } from './input';

const season = JSON.parse(readFileSync('src/server/season.json', 'utf8')) as SeasonDay[];

/** Play a line the way a player taps it, from a fresh board with the first hero selected (as the game opens). */
function playByTaps(p: Puzzle, line: ReturnType<typeof solve>['ways'][number]['line']) {
  const base = initialState(p);
  let i: InputState = { actions: [], selected: p.heroes[0]?.id ?? null, pending: null };
  for (const a of line) {
    const before = i.actions.length;
    for (const [x, y] of tapsFor(committedOf(base, i.actions), i.selected, a)) i = tapInput(base, i, x, y).next;
    expect(i.actions.length, `the taps for ${a.hero} did not commit an action`).toBe(before + 1);
    expect(i.actions[before]).toEqual(a);
  }
  return outcomeOf(resolveStrikes(committedOf(base, i.actions)).state);
}

describe('board input', () => {
  it('every way to win every trial of the season can be entered by tapping the board', () => {
    for (let day = 1; day <= season.length; day++) {
      const p = trialFor(season, day).puzzle;
      for (const w of solve(p).ways) expect(playByTaps(p, w.line).win, `day ${day}, way ${w.key}`).toBe(true);
    }
  }, 120_000);

  it('Strike plays the turn the forecast shows, even when a hero has walked but not ended its turn', () => {
    // Every first walk of every hero on every trial: the forecast (drawn from the board with the walk on it) and the
    // turn Strike plays must end the same way. Before the fix, Strike dropped the walk and struck the hero where it
    // had stood, so the loss card said "A hero fell" under a forecast that read "Heroes safe".
    let walks = 0;
    for (let day = 1; day <= season.length; day++) {
      const p = trialFor(season, day).puzzle;
      const base = initialState(p);
      for (const h of p.heroes) {
        const start: InputState = { actions: [], selected: h.id, pending: null };
        for (const [x, y] of view(base, start).moveTiles) {
          const walked = tapInput(base, start, x, y).next;
          expect(walked.pending).toEqual([x, y]);
          const forecast = outcomeOf(resolveStrikes(view(base, walked).display).state);
          const struck = playTurn(p, strikeInput(base, walked).actions);
          expect(struck, `day ${day}: ${h.id} walking to ${x},${y} is not a legal turn`).not.toBeNull();
          expect(struck!.outcome, `day ${day}: ${h.id} walked to ${x},${y}`).toEqual(forecast);
          walks++;
        }
      }
    }
    expect(walks).toBeGreaterThan(1000);
  }, 120_000);

  it('a turn with no half-made walk is played as it stands', () => {
    const p = trialFor(season, 15).puzzle;
    const i: InputState = { actions: [], selected: p.heroes[0]!.id, pending: null };
    expect(strikeInput(initialState(p), i)).toBe(i);
  });

  // Day 15: a Hexweaver at (1,0), a Reaver at (2,1) within its swap range.
  const p = trialFor(season, 15).puzzle;
  const base = initialState(p);
  const fresh: InputState = { actions: [], selected: 'h1', pending: null };

  it('tapping another hero who has not acted switches to them, never uses an ability on them', () => {
    const r = tapInput(base, fresh, 2, 1);
    expect(r.kind).toBe('select');
    expect(r.next.selected).toBe('h2');
    expect(r.next.actions).toHaveLength(0);
  });

  it('tapping your own hero first stays put, then other heroes are targets', () => {
    expect(view(base, fresh).targetTiles).not.toContainEqual([2, 1]);
    expect(view(base, fresh).allyTargetsHidden).toBe(true);
    const stay = tapInput(base, fresh, 1, 0);
    expect(stay.kind).toBe('stay');
    expect(view(base, stay.next).targetTiles).toContainEqual([2, 1]);
    const swap = tapInput(base, stay.next, 2, 1);
    expect(swap.kind).toBe('act');
    expect(swap.next.actions[0]).toEqual({ hero: 'h1', to: [1, 0], target: [2, 1] });
  });

  it('a first tap on your own hero never ends its turn; a second does', () => {
    const one = tapInput(base, fresh, 1, 0);
    expect(one.next.actions).toHaveLength(0);
    const two = tapInput(base, one.next, 1, 0);
    expect(two.kind).toBe('wait');
    expect(two.next.actions[0]).toEqual({ hero: 'h1', to: [1, 0], target: null });
  });

  it('Wait ends the turn where the hero stands or is about to stand', () => {
    expect(waitInput(base, fresh).actions[0]).toEqual({ hero: 'h1', to: [1, 0], target: null });
  });
});
