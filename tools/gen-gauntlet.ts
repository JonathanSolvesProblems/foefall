// Generate the Gauntlet: for each day of the season, six solver-checked floors that climb the moon from New to Broken.
// Writes src/server/gauntlet.json, which only the server reads (the floors are sent one at a time, as they are reached).
// Seeds never overlap the daily trial's, so a floor is never the day's own trial.
// Usage: npx tsx tools/gen-gauntlet.ts [days=120]
import { writeFileSync } from 'node:fs';
import { generateTrial, TIERS, type TierId } from '../src/shared/engine/generator';
import { makeRng } from '../src/shared/engine/rng';
import { GAUNTLET_TIERS, type GauntletDay } from '../src/shared/gauntlet';

const days = Number(process.argv[2] ?? 120);
const out: GauntletDay[] = [];
const t0 = Date.now();
for (let day = 1; day <= days; day++) {
  const floors: GauntletDay['floors'] = [];
  GAUNTLET_TIERS.forEach((tier: TierId, i: number) => {
    let g = null;
    for (let salt = 0; salt < 50 && !g; salt++) {
      g = generateTrial(makeRng(700_000_007 + day * 1_000_033 + i * 97_003 + salt * 7), TIERS[tier], `g${day}f${i + 1}`, 400);
    }
    if (!g) throw new Error(`No floor ${i + 1} (${tier}) for day ${day}`);
    floors.push({ tier, puzzle: g.puzzle, wayKeys: g.wayKeys });
  });
  out.push({ day, floors });
  process.stdout.write(`day ${day}: ${floors.map((f) => `${f.tier}:${f.wayKeys.length}`).join(' ')}\n`);
}
writeFileSync('src/server/gauntlet.json', JSON.stringify(out));
console.log(`wrote ${out.length} days in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
