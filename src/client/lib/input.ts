// How taps on the board become a turn, as pure functions: the game (useTrial) and every test harness run the same rules.
//
// A tap on a ringed target uses the selected hero's ability; on a gold dot, walks there; on your own hero, first means
// "stay here" and a second time ends its turn there; on another hero who has not acted, switches to that hero. Other
// heroes are ringed as targets only once you have chosen to stay or walk, so tapping your other hero to pick it never
// turns into, say, a swap with it.
import { abilityTargets, type Action, applyAction, cloneState, type Hero, reachable, type State } from '../../shared/engine/rules';

export type XY = readonly [number, number];
export type InputState = { actions: Action[]; selected: string | null; pending: XY | null };
export type TapKind = 'select' | 'move' | 'stay' | 'act' | 'wait' | 'none';

const same = (a: XY, x: number, y: number) => a[0] === x && a[1] === y;

export function committedOf(base: State, actions: Action[]): State {
  return actions.reduce<State>((s, a) => applyAction(s, a) ?? s, base);
}

/** The board with a hero standing on a tile it has not committed to yet. */
export function withMove(s: State, heroId: string, to: XY): State {
  const n = cloneState(s);
  const h = n.units.find((u) => u.id === heroId);
  if (h) {
    h.x = to[0];
    h.y = to[1];
  }
  return n;
}

const heroIn = (s: State, id: string | null): Hero | undefined =>
  id ? s.units.find((u): u is Hero => u.id === id && u.side === 'hero') : undefined;

/** What the board shows and offers for the selected hero. */
export function view(base: State, i: InputState) {
  const committed = committedOf(base, i.actions);
  const display = i.selected && i.pending ? withMove(committed, i.selected, i.pending) : committed;
  const selHero = heroIn(committed, i.selected);
  const canAct = !!selHero && !committed.acted.includes(selHero.id);
  const moveTiles: XY[] = canAct && selHero ? reachable(committed, selHero) : [];
  const shown = heroIn(display, i.selected);
  const all: XY[] = canAct && shown ? abilityTargets(display, shown) : [];
  // Before the hero stays or walks, a hero who has not acted yet is something to switch to, not a target.
  const switchable = (x: number, y: number) =>
    committed.units.some((u) => u.side === 'hero' && u.x === x && u.y === y && u.id !== i.selected && !committed.acted.includes(u.id));
  const targetTiles = i.pending ? all : all.filter(([x, y]) => !switchable(x, y));
  const allyTargetsHidden = all.length > targetTiles.length;
  return { committed, display, selHero, canAct, moveTiles, targetTiles, allyTargetsHidden };
}

/** Commit an action: the next hero who has not acted is selected. */
function commit(base: State, i: InputState, a: Action): InputState | null {
  const next = applyAction(committedOf(base, i.actions), a);
  if (!next) return null;
  const nextHero = next.units.find((u) => u.side === 'hero' && !next.acted.includes(u.id));
  return { actions: [...i.actions, a], selected: nextHero?.id ?? null, pending: null };
}

export function tapInput(base: State, i: InputState, x: number, y: number): { next: InputState; kind: TapKind } {
  const v = view(base, i);
  const unit = v.display.units.find((u) => u.x === x && u.y === y);
  if (v.selHero && v.canAct) {
    const at: XY = i.pending ?? [v.selHero.x, v.selHero.y];
    if (v.targetTiles.some((t) => same(t, x, y))) {
      const n = commit(base, i, { hero: v.selHero.id, to: at, target: [x, y] });
      return n ? { next: n, kind: 'act' } : { next: i, kind: 'none' };
    }
    if (unit?.id === v.selHero.id) {
      // First tap on your own hero: stay here (its ability can now reach other heroes too). Second tap: end its turn.
      if (!i.pending) return { next: { ...i, pending: [v.selHero.x, v.selHero.y] }, kind: 'stay' };
      const n = commit(base, i, { hero: v.selHero.id, to: at, target: null });
      return n ? { next: n, kind: 'wait' } : { next: i, kind: 'none' };
    }
    if (v.moveTiles.some((t) => same(t, x, y))) {
      return { next: { ...i, pending: same([v.selHero.x, v.selHero.y], x, y) ? null : [x, y] }, kind: 'move' };
    }
  }
  if (unit?.side === 'hero' && !v.committed.acted.includes(unit.id)) {
    return { next: { ...i, selected: unit.id, pending: null }, kind: 'select' };
  }
  return { next: { ...i, pending: null }, kind: 'none' };
}

export function waitInput(base: State, i: InputState): InputState {
  const v = view(base, i);
  if (!v.selHero || !v.canAct) return i;
  return commit(base, i, { hero: v.selHero.id, to: i.pending ?? [v.selHero.x, v.selHero.y], target: null }) ?? i;
}

/**
 * The input as Strike plays it: a hero who has walked but not ended its turn ends it where it stands. The forecast is
 * drawn from that walk, so Strike must play it too; dropping it struck the hero on the tile it walked away from.
 */
export function strikeInput(base: State, i: InputState): InputState {
  return i.pending ? waitInput(base, i) : i;
}

/**
 * The taps a player makes for one action, given who is selected now: pick the hero if needed, walk if it walks, and
 * use the ability (staying first when the target is another hero who has not acted) or end its turn. Test harnesses
 * play winning lines with this, so a way the controls cannot enter fails a test instead of going unnoticed.
 */
export function tapsFor(committed: State, selected: string | null, a: Action): XY[] {
  const h = heroIn(committed, a.hero);
  if (!h) return [];
  const taps: XY[] = [];
  if (selected !== a.hero) taps.push([h.x, h.y]);
  const moves = !same(a.to, h.x, h.y);
  if (moves) taps.push(a.to);
  if (a.target) {
    const t = committed.units.find((u) => same(a.target!, u.x, u.y));
    const unactedHero = t?.side === 'hero' && t.id !== a.hero && !committed.acted.includes(t.id);
    if (!moves && unactedHero) taps.push([h.x, h.y]);
    taps.push(a.target);
  } else if (moves) {
    taps.push(a.to);
  } else {
    taps.push([h.x, h.y], [h.x, h.y]);
  }
  return taps;
}
