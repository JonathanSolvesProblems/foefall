import { CLASSES, MOBS, type Dir, type State, type StrikeEvent } from '../../shared/engine/rules';

/**
 * What a tile holds, in one line for the hint row: hovered with a mouse, or tapped on a phone when the tap has nothing
 * to do. Asked for by a player (u/HitcherUK, 29 November 2026): "Hover tips would be a great addition to show enemies
 * attack area, info about the terrain". `focus` is the monster whose strike tiles the board should pick out.
 */
export type Inspect = { text: string; focus: string | null };

const FACING: Record<Dir, string> = { N: 'up', E: 'right', S: 'down', W: 'left' };

/** The short name the result card uses too: "the Wolf", "2 Boars". */
export const SHORT = { wolf: 'Wolf', boar: 'Boar', thief: 'Thief', acolyte: 'Acolyte' } as const;

/** What each monster does, short enough to share the two-line hint row with its facing and fate (the help sheet has
 *  the full sentences). */
const DOES = {
  wolf: 'Bites the tile it faces.',
  boar: 'Thorns hit all four sides.',
  thief: 'Throws a knife down its line.',
  acolyte: 'Calls fire in a cross 2 tiles ahead.',
} as const;

function struckBy(s: State, strikes: readonly StrikeEvent[], x: number, y: number): string {
  const counts = new Map<string, number>();
  for (const ev of strikes) {
    if (!ev.tiles.some(([tx, ty]) => tx === x && ty === y)) continue;
    const u = s.units.find((v) => v.id === ev.attacker);
    if (u?.side !== 'enemy') continue;
    counts.set(SHORT[u.mob], (counts.get(SHORT[u.mob]) ?? 0) + 1);
  }
  if (counts.size === 0) return '';
  const parts = [...counts].map(([name, n]) => (n > 1 ? `${n} ${name}s` : `the ${name}`));
  return `Struck by ${parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}` : parts[0]}.`;
}

export function inspectTile(
  s: State,
  strikes: readonly StrikeEvent[],
  x: number,
  y: number,
  doomed: ReadonlySet<string> = new Set()
): Inspect | null {
  const hit = struckBy(s, strikes, x, y);
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
  const u = s.units.find((v) => v.x === x && v.y === y);
  if (u?.side === 'enemy') {
    const m = MOBS[u.mob];
    // Say why it falls: "Falls when you press Strike" alone read as the monster falling by itself (a player, 30 November).
    const fate = doomed.has(u.id) ? (hit ? `${hit.slice(0, -1)}, so it falls.` : 'Another strike fells it.') : hit;
    return {
      text: join(`${SHORT[u.mob]}: ${DOES[u.mob]}`, m.directional ? `Faces ${FACING[u.dir]}.` : '', u.hp > 1 ? `Takes ${u.hp} hits.` : '', fate),
      focus: u.id,
    };
  }
  if (u?.side === 'hero') {
    const c = CLASSES[u.cls];
    return { text: join(`${c.name}: ${c.blurb}`, s.acted.includes(u.id) ? 'Done this turn.' : '', hit), focus: null };
  }
  const lamp = s.lamps.find((l) => l.x === x && l.y === y);
  if (lamp) return { text: lamp.lit ? join('Lamp: keep it out of the red, or the trial is lost.', hit) : 'Lamp: it has gone out.', focus: null };
  const tile = s.tiles[y * s.w + x];
  if (tile === 'rock') return { text: 'Rock: nothing can stand here. A creature shoved into it takes 1.', focus: null };
  if (tile === 'chasm') return { text: 'Chasm: anything shoved or dragged onto it falls.', focus: null };
  return hit ? { text: `${hit} Keep your heroes off it.`, focus: null } : null;
}
