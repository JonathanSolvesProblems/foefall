// End-to-end check of the Vigil in the local preview, with touch input on a phone-sized screen: the feed card's Vigil
// button, the intro, waves played by tapping a good line (each next board checked against the shared rules), a wave
// that ends the night, the summary, the chalk mark, a reload that keeps the finished run, and a logged-out vigil.
// Needs `npm run local`. Usage: npx tsx tools/vigil-check.ts
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { playLine } from './play';
import { dayNumber } from '../src/shared/engine/generator';
import type { Puzzle } from '../src/shared/engine/rules';
import { solve } from '../src/shared/engine/solver';
import { holds, type VigilRun, vigilStart, vigilStrike } from '../src/shared/vigil';

const BASE = 'http://127.0.0.1:5199';
const OUT = 'tools/shots/vigil';
mkdirSync(OUT, { recursive: true });
const findings: string[] = [];
const fallen = (k: string) => (k ? k.split('|').length : 0);
const bestLine = (p: Puzzle) => [...solve(p, { accept: holds, budget: 150_000 }).ways].sort((a, b) => fallen(b.key) - fallen(a.key))[0]?.line ?? [];

async function tapTile(page: Page, p: Puzzle, x: number, y: number) {
  const box = await page.locator('.board-wrap svg').boundingBox();
  if (!box) throw new Error('no board');
  const scale = box.width / (p.w * 100 + 8);
  await page.touchscreen.tap(box.x + (4 + x * 100 + 50) * scale, box.y + (4 + y * 100 + 50) * scale);
  await page.waitForTimeout(200);
}
async function tapButton(page: Page, name: string | RegExp) {
  const box = await page.getByRole('button', { name }).first().boundingBox();
  if (!box) throw new Error(`no button ${name}`);
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(250);
}
async function fits(page: Page, label: string) {
  const r = await page.evaluate(() => ({ sh: (document.scrollingElement ?? document.documentElement).scrollHeight, vh: window.innerHeight }));
  if (r.sh > r.vh + 1) findings.push(`${label}: page scrolls (${r.sh} > ${r.vh})`);
}
async function strikeAndWait(page: Page) {
  await tapButton(page, 'Strike');
  await page.waitForSelector('.sheet h2', { timeout: 10_000 });
  await page.waitForTimeout(250);
  return { title: (await page.locator('.sheet h2').textContent()) ?? '', text: (await page.locator('.sheet .lede').textContent()) ?? '' };
}
const sub = async (page: Page) => (await page.locator('.topbar .sub').textContent()) ?? '';

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const errors: string[] = [];
const day = dayNumber(Date.now());

for (const width of [360, 390]) {
  const ctx = await browser.newContext({ viewport: { width, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${BASE}/splash.html?user=feed${width}`);
  await page.waitForSelector('.splash-gauntlet');
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${OUT}/1-feed-card-${width}.png` });
  const row = await page.locator('.splash-actions').boundingBox();
  if (!row || row.x + row.width > width + 0.5) findings.push(`${width}px: the feed card buttons overflow the card`);
  for (const b of await page.locator('.splash-actions button').all()) {
    const fit = await b.evaluate((el) => el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().height < 60);
    if (!fit) findings.push(`${width}px: feed card button "${await b.textContent()}" does not fit on one line`);
  }
  await ctx.close();
}

const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
page.on('pageerror', (e) => errors.push(e.message));
const user = `vig${Date.now() % 100000}`;

await page.goto(`${BASE}/splash.html?user=${user}`);
await page.waitForSelector('.splash-gauntlet');
await tapButton(page, /Vigil/);
await page.waitForURL(/vigil\.html/);
await page.waitForSelector('.gauntlet-card');
await page.screenshot({ path: `${OUT}/2-intro.png` });
await fits(page, 'intro');
await tapButton(page, 'Begin the vigil');
await page.waitForSelector('.board-wrap svg');
await fits(page, 'wave 1');
await page.screenshot({ path: `${OUT}/3-wave-1.png` });
if ((await sub(page)) !== 'Vigil · wave 1 · 0 felled') findings.push(`wave 1 top bar reads "${await sub(page)}"`);
if (!((await page.locator('.ways-pill').textContent()) ?? '').startsWith('3 lamps')) findings.push('wave 1 does not show 3 lamps');
if (!((await page.locator('.coach').textContent()) ?? '').startsWith('Wave 1.')) findings.push('wave 1 has no opening line');

let run: VigilRun = vigilStart(day);
for (let i = 0; i < 5 && !run.over; i++) {
  const line = bestLine(run.puzzle);
  await playLine(page, run.puzzle, line, (x, y) => tapTile(page, run.puzzle, x, y));
  if (i === 1) await page.screenshot({ path: `${OUT}/4-planned.png` });
  const r = vigilStrike(run, line);
  if (r.type === 'error') throw new Error(r.message);
  const sheet = await strikeAndWait(page);
  if (i === 0) await page.screenshot({ path: `${OUT}/5-wave-held.png` });
  if (r.run.over) break;
  if (sheet.title !== `Wave ${run.wave} held`) findings.push(`wave ${run.wave}: the sheet reads "${sheet.title}"`);
  if (!sheet.text.includes(`(${r.run.felled} in all)`)) findings.push(`wave ${run.wave}: the sheet does not say ${r.run.felled} in all ("${sheet.text}")`);
  await tapButton(page, 'Next wave');
  await page.waitForSelector('.board-wrap svg');
  run = r.run;
  const want = `Vigil · wave ${run.wave} · ${run.felled} felled`;
  if ((await sub(page)) !== want) findings.push(`after the strike the top bar reads "${await sub(page)}", not "${want}"`);
  await fits(page, `wave ${run.wave}`);
}
await page.screenshot({ path: `${OUT}/6-later-wave.png` });

// Doing nothing, wave after wave, lets the night close in.
for (let i = 0; i < 40 && !run.over; i++) {
  const r = vigilStrike(run, []);
  if (r.type === 'error') throw new Error(r.message);
  const sheet = await strikeAndWait(page);
  if (r.run.over) {
    const want = { hero: 'A hero falls', lamps: 'The last lamp goes out', dawn: 'Dawn breaks' }[r.run.over];
    if (sheet.title !== want) findings.push(`the last wave's sheet reads "${sheet.title}", not "${want}"`);
    await page.screenshot({ path: `${OUT}/7-night-ends.png` });
    await tapButton(page, 'See your vigil');
  } else await tapButton(page, 'Next wave');
  run = r.run;
}
await page.waitForSelector('.gauntlet-card');
await page.screenshot({ path: `${OUT}/8-summary.png` });
const lede = (await page.locator('.gauntlet-card .lede').textContent()) ?? '';
if (!lede.includes(`felled ${run.felled} `)) findings.push(`the summary does not say felled ${run.felled} ("${lede}")`);
if (!((await page.locator('.board-list').textContent()) ?? '').includes(`u/${user}`)) findings.push('the summary board does not list the player');
await tapButton(page, 'Leave a chalk mark');
await page.waitForTimeout(300);
if (!(await page.getByRole('button', { name: 'Chalk mark left' }).count())) findings.push('the chalk mark button did not change');
await page.reload();
await page.waitForSelector('.gauntlet-card');
if (!((await page.locator('.gauntlet-card h2').textContent()) ?? '').match(/falls|goes out|Dawn/)) findings.push('a reload did not keep the finished vigil');

// Logged out: the vigil plays on the device.
const guest = await ctx.newPage();
guest.on('pageerror', (e) => errors.push(e.message));
await guest.goto(`${BASE}/vigil.html`);
await guest.waitForSelector('.gauntlet-card');
if (!((await guest.locator('.gauntlet-card').textContent()) ?? '').includes('Log in to keep your vigil')) findings.push('logged out: no log-in line');
await tapButton(guest, 'Begin the vigil');
await guest.waitForSelector('.board-wrap svg');
let g: VigilRun = vigilStart(day);
const gl = bestLine(g.puzzle);
await playLine(guest, g.puzzle, gl, (x, y) => tapTile(guest, g.puzzle, x, y));
const gr = vigilStrike(g, gl);
if (gr.type === 'error') throw new Error(gr.message);
g = gr.run;
const gs = await strikeAndWait(guest);
if (gs.title !== 'Wave 1 held') findings.push(`logged out: wave 1 sheet reads "${gs.title}"`);
await tapButton(guest, 'Next wave');
await guest.waitForSelector('.board-wrap svg');
if ((await sub(guest)) !== `Vigil · wave 2 · ${g.felled} felled`) findings.push(`logged out: wave 2 top bar reads "${await sub(guest)}"`);

await browser.close();
for (const e of errors) findings.push(`page error: ${e}`);
console.log(findings.length ? findings.map((f) => `- ${f}`).join('\n') : 'vigil-check: no findings');
process.exit(findings.length ? 1 : 0);
