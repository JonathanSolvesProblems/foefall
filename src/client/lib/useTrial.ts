import { useCallback, useMemo, useState } from 'react';
import { forecast, initialState, outcomeOf, type Puzzle, resolveStrikes } from '../../shared/engine/rules';
import { type InputState, strikeInput, tapInput, view, waitInput } from './input';

/** The trial being planned: the actions so far, the selected hero and where it is about to stand. Rules in input.ts. */
export function useTrial(puzzle: Puzzle) {
  const base = useMemo(() => initialState(puzzle), [puzzle]);
  const [input, setInput] = useState<InputState>({ actions: [], selected: null, pending: null });

  const v = useMemo(() => view(base, input), [base, input]);
  const { committed, display, moveTiles, targetTiles, allyTargetsHidden } = v;
  const strikes = useMemo(() => forecast(display), [display]);
  const predicted = useMemo(() => resolveStrikes(display).state, [display]);
  const outcome = useMemo(() => outcomeOf(predicted), [predicted]);

  const doomed = useMemo(() => {
    const already = new Set(display.fallen.map((f) => f.id));
    return new Set(predicted.fallen.map((f) => f.id).filter((id) => !already.has(id)));
  }, [display, predicted]);
  const danger = useMemo(() => {
    const d = new Set<string>();
    for (const ev of strikes) {
      for (const id of ev.hits) if (display.units.find((u) => u.id === id)?.side === 'hero') d.add(id);
      for (const id of ev.lampsOut) d.add(id);
    }
    return d;
  }, [strikes, display]);

  /** Tap a tile: select a hero, choose where it walks, stay, or use its ability on a ringed target. */
  const tap = useCallback(
    (x: number, y: number) => {
      const r = tapInput(base, input, x, y);
      setInput(r.next);
      return r.kind;
    },
    [base, input]
  );

  // Picking a hero (its card, or a nudge) drops any half-made move, which belonged to the hero picked before.
  const setSelected = useCallback((id: string | null) => setInput((i) => ({ ...i, selected: id, pending: null })), []);
  const wait = useCallback(() => setInput((i) => waitInput(base, i)), [base]);
  // What Strike plays: the actions plus a half-made walk, ended where the hero stands (the forecast already shows it).
  const turn = useMemo(() => strikeInput(base, input).actions, [base, input]);
  const commitTurn = useCallback(() => setInput((i) => strikeInput(base, i)), [base]);
  const undo = useCallback(
    () =>
      setInput((i) => {
        if (i.pending) return { ...i, pending: null };
        const last = i.actions[i.actions.length - 1];
        if (!last) return i;
        return { actions: i.actions.slice(0, -1), selected: last.hero, pending: null };
      }),
    []
  );
  const reset = useCallback(() => setInput({ actions: [], selected: puzzle.heroes[0]?.id ?? null, pending: null }), [puzzle]);

  return {
    base,
    actions: input.actions,
    turn,
    commitTurn,
    committed,
    display,
    strikes,
    predicted,
    outcome,
    doomed,
    danger,
    selected: input.selected,
    setSelected,
    pending: input.pending,
    moveTiles,
    targetTiles,
    allyTargetsHidden,
    tap,
    wait,
    undo,
    reset,
  };
}
