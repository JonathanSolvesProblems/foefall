import { CLASSES, type ClassId, forecast, outcomeOf, resolveStrikes, type State } from '../../shared/engine/rules';
import { type InputState, tapInput, view } from './input';
import { SHORT } from './inspect';

/** Everything the board and the forecast line show for a planned board: the strikes, who falls, who is in danger. */
export function forecastOf(display: State) {
  const strikes = forecast(display);
  const predicted = resolveStrikes(display).state;
  const outcome = outcomeOf(predicted);
  const already = new Set(display.fallen.map((f) => f.id));
  const doomed = new Set(predicted.fallen.map((f) => f.id).filter((id) => !already.has(id)));
  const danger = new Set<string>();
  for (const ev of strikes) {
    for (const id of ev.hits) if (display.units.find((u) => u.id === id)?.side === 'hero') danger.add(id);
    for (const id of ev.lampsOut) danger.add(id);
  }
  return { strikes, predicted, outcome, doomed, danger };
}

const EFFECT: Record<ClassId, (target: string) => string> = {
  vanguard: (t) => `Shield Bash shoves the ${t} one tile.`,
  reaver: (t) => `Hurl throws the ${t} over the Reaver.`,
  gloamhunter: (t) => `Tetherline drags the ${t} to the Gloamhunter.`,
  hexweaver: (t) => `Unwrite swaps the Hexweaver and the ${t}.`,
  shardcaller: (t) => `Starfall drops a star on the ${t}.`,
};

/**
 * What using the selected hero's ability on a ringed tile would do, without doing it: the board after it, its
 * forecast, and one line for the hint row. Null when a tap on that tile would not use the ability. Asked for by a
 * player (u/Taek-D, 30 November 2026): "a ghost preview of where both pieces end up would make it obvious."
 */
export function previewAction(base: State, i: InputState, x: number, y: number) {
  const r = tapInput(base, i, x, y);
  if (r.kind !== 'act') return null;
  const before = view(base, i);
  const hero = before.selHero;
  if (!hero || hero.side !== 'hero') return null;
  const u = before.display.units.find((v) => v.x === x && v.y === y);
  const target = !u ? 'tile' : u.side === 'enemy' ? SHORT[u.mob] : CLASSES[u.cls].name;
  const display = view(base, r.next).display;
  // The label goes in the forecast box, above what it changes; the hint row keeps describing the target itself (a
  // player could not read a monster's description while the preview spoke over it, 30 November).
  return { display, ...forecastOf(display), label: `${EFFECT[hero.cls](target)} Tap it to do it.` };
}
