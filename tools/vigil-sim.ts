// Plays the Vigil with three bots to tune the night: `strong` takes the line that fells the most while keeping every
// lamp (else a lamp), `fair` takes a random line that keeps every hero and a lamp, `dodge` fells as few as it can.
// Usage: npx tsx tools/vigil-sim.ts [firstDay] [days]
import { solve } from '../src/shared/engine/solver';
import { type Action, type State } from '../src/shared/engine/rules';
import { type VigilRun, vigilStart, vigilStrike } from '../src/shared/vigil';
import { makeRng } from '../src/shared/engine/rng';

const first = Number(process.argv[2] ?? 22);
const days = Number(process.argv[3] ?? 6);
const fallenCount = (k: string) => (k ? k.split('|').length : 0);
import { holds } from '../src/shared/vigil';
const ways = (run: VigilRun, accept: (e: State) => boolean) => solve(run.puzzle, { accept, budget: 150_000 }).ways;

const all: number[] = [];
type Bot = (run: VigilRun, day: number) => Action[];

const strong: Bot = (run) => {
  let pool = ways(run, (e) => holds(e) && e.lamps.every((l) => l.lit));
  if (!pool.length) pool = ways(run, holds);
  if (!pool.length) return [];
  return [...pool].sort((a, b) => fallenCount(b.key) - fallenCount(a.key))[0]!.line;
};
const fair: Bot = (run, day) => {
  const pool = ways(run, holds);
  return pool.length ? makeRng(day * 13 + run.wave).pick(pool).line : [];
};
const dodge: Bot = (run) => {
  const pool = ways(run, holds);
  return pool.length ? [...pool].sort((a, b) => fallenCount(a.key) - fallenCount(b.key))[0]!.line : [];
};

for (const [name, bot] of [['strong', strong], ['fair', fair], ['dodge', dodge]] as const) {
  const rows: string[] = [];
  const felled: number[] = [];
  for (let d = first; d < first + days; d++) {
    let run = vigilStart(d);
    const waveMs: number[] = [];
    const lost: number[] = [];
    const ms: number[] = [];
    while (!run.over) {
      const line = bot(run, d);
      const t = Date.now();
      const r = vigilStrike(run, line);
      waveMs.push(Date.now() - t);
      all.push(Date.now() - t);
      if (r.type === 'error') throw new Error(r.message);
      lost.push(r.result.lampsOut);
      run = r.run;
    }
    felled.push(run.felled);
    rows.push(`  day ${d}: ${run.over} at wave ${run.wave}, felled ${run.felled}, lamps lost by wave ${lost.join('')}, wave max ${Math.max(...waveMs)} ms`);
  }
  console.log(`${name} (median felled ${[...felled].sort((a, b) => a - b)[Math.floor(felled.length / 2)]})`);
  console.log(rows.join('\n'));
}
all.sort((a, b) => a - b); console.log(`wave ms p50 ${all[Math.floor(all.length / 2)]} p95 ${all[Math.floor(all.length * 0.95)]} max ${all[all.length - 1]} over ${all.length} waves`);
