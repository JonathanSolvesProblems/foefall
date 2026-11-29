// Play a solver line in the browser the way a player taps it, using the game's own input rules (src/client/lib/input.ts).
import type { Page } from 'playwright';
import { tapsFor } from '../src/client/lib/input';
import { type Action, applyAction, initialState, type Puzzle } from '../src/shared/engine/rules';

/** The hero the game has selected, read from the highlighted hero card (cards follow the puzzle's hero order). */
export async function selectedHero(page: Page, p: Puzzle): Promise<string | null> {
  const idx = await page.locator('.hero-card').evaluateAll((els) => els.findIndex((e) => e.classList.contains('selected')));
  return idx >= 0 ? (p.heroes[idx]?.id ?? null) : null;
}

export async function playLine(page: Page, p: Puzzle, line: Action[], tap: (x: number, y: number) => Promise<void>) {
  let s = initialState(p);
  for (const a of line) {
    for (const [x, y] of tapsFor(s, await selectedHero(page, p), a)) await tap(x, y);
    s = applyAction(s, a)!;
  }
}
