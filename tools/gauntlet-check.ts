// End-to-end check of the daily Gauntlet in the local preview, with touch input on a phone-sized screen: the feed
// card's Gauntlet button, the intro, a failed Strike that costs a life, every floor cleared by tapping a solver line,
// the summary, the chalk mark, and a reload that resumes the finished run. Also a logged-out run.
// Needs `npm run local`. Usage: npx tsx tools/gauntlet-check.ts
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { playLine } from './play';
import { dayNumber } from '../src/shared/engine/generator';
import type { Puzzle } from '../src/shared/engine/rules';
import { solve } from '../src/shared/engine/solver';
import { gauntletFor, type GauntletDay } from '../src/shared/gauntlet';

const BASE = 'http://127.0.0.1:5199';
const OUT = 'tools/shots/gauntlet';
mkdirSync(OUT, { recursive: true });
const all = JSON.parse(readFileSync('src/server/gauntlet.json', 'utf8')) as GauntletDay[];
const g = gauntletFor(all, dayNumber(Date.now()));
const findings: string[] = [];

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
  return (await page.locator('.sheet h2').textContent()) ?? '';
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const errors: string[] = [];
page.on('pageerror', (e) => errors.push(e.message));
const user = `run${Date.now() % 100000}`;

// The feed card offers the Gauntlet beside the day's trial, and it opens the Gauntlet entry.
await page.goto(`${BASE}/splash.html?user=${user}`);
await page.waitForSelector('.splash-gauntlet');
await page.screenshot({ path: `${OUT}/1-feed-card.png` });
const cta = await page.locator('.splash-actions').boundingBox();
if (!cta || cta.x + cta.width > 390.5) findings.push('the feed card buttons overflow the card');
await tapButton(page, /Gauntlet/);
await page.waitForURL(/gauntlet\.html/);
await page.waitForSelector('.gauntlet-card');
await page.screenshot({ path: `${OUT}/2-intro.png` });
if (!(await page.getByRole('button', { name: 'Begin the run' }).count())) findings.push('the intro has no Begin button');
await tapButton(page, 'Begin the run');
await page.waitForSelector('.board-wrap svg');
await fits(page, 'floor 1');
const sub = (await page.locator('.topbar .sub').textContent()) ?? '';
if (!sub.includes('floor 1 of 6')) findings.push(`the top bar does not say floor 1 of 6 ("${sub}")`);

// A Strike with nothing moved loses, costs a life, and keeps the floor.
const lostTitle = await strikeAndWait(page);
if (lostTitle !== 'A life lost') findings.push(`a failed Strike showed "${lostTitle}", not "A life lost"`);
await page.screenshot({ path: `${OUT}/3-life-lost.png` });
await tapButton(page, 'Start over');
const pill = (await page.locator('.ways-pill').textContent()) ?? '';
if (!pill.startsWith('2 lives')) findings.push(`after a lost life the pill reads "${pill}"`);

// Clear every floor by tapping a winning line, the way a player would.
for (let f = 0; f < g.floors.length; f++) {
  const p = g.floors[f]!.puzzle;
  await page.waitForSelector('.board-wrap svg');
  const now = (await page.locator('.topbar .sub').textContent()) ?? '';
  if (!now.includes(`floor ${f + 1} of 6`)) findings.push(`expected floor ${f + 1}, top bar says "${now}"`);
  await playLine(page, p, solve(p).ways[0]!.line, (x, y) => tapTile(page, p, x, y));
  // The Gauntlet gives no forecast: with a winning line on the board, nothing may say so before Strike.
  if (f === 0) {
    const fc = (await page.locator('.forecast').textContent()) ?? '';
    if (!fc.includes('No forecast')) findings.push(`the Gauntlet shows a forecast ("${fc}")`);
    if (await page.locator('.btn.primary.ready').count()) findings.push('the Strike button glows ready in the Gauntlet');
    if (await page.locator('.forecast.perfect').count()) findings.push('the Gauntlet says every strike lands true');
    await page.screenshot({ path: `${OUT}/3b-no-forecast.png` });
  }
  const title = await strikeAndWait(page);
  const want = f === g.floors.length - 1 ? 'The Gauntlet falls' : `Floor ${f + 1} cleared`;
  if (title !== want) findings.push(`floor ${f + 1}: sheet says "${title}", expected "${want}"`);
  if (f === 1) await page.screenshot({ path: `${OUT}/4-floor-cleared.png` });
  await tapButton(page, f === g.floors.length - 1 ? 'See your run' : 'Next floor');
}

await page.waitForSelector('.gauntlet-card');
await page.screenshot({ path: `${OUT}/5-summary.png` });
const lede = (await page.locator('.gauntlet-card .lede').textContent()) ?? '';
if (!lede.includes('All 6 floors cleared with 2 lives left')) findings.push(`the summary says "${lede}"`);
await tapButton(page, 'Leave a chalk mark');
if (!(await page.getByRole('button', { name: 'Chalk mark left' }).count())) findings.push('the chalk mark button did not confirm');
if (!(await page.locator('.board-list li').count())) findings.push('the summary board is empty');

// Reopening the Gauntlet the same day shows the finished run, not a new one.
await page.reload();
await page.waitForSelector('.gauntlet-card');
const again = (await page.locator('.gauntlet-card h2').textContent()) ?? '';
if (again !== 'The Gauntlet falls') findings.push(`after a reload the Gauntlet shows "${again}"`);

// A logged-out player can run it too; nothing is kept.
const guest = await ctx.newPage();
guest.on('pageerror', (e) => errors.push(e.message));
await guest.goto(`${BASE}/gauntlet.html`);
await guest.waitForSelector('.gauntlet-card');
if (!(await guest.getByText('Log in to keep your run').count())) findings.push('the logged-out intro does not say the run is not kept');
await guest.getByRole('button', { name: 'Begin the run' }).click();
await guest.waitForSelector('.board-wrap svg');
const p0 = g.floors[0]!.puzzle;
await playLine(guest, p0, solve(p0).ways[0]!.line, async (x, y) => {
  const box = (await guest.locator('.board-wrap svg').boundingBox())!;
  const scale = box.width / (p0.w * 100 + 8);
  await guest.mouse.click(box.x + (4 + x * 100 + 50) * scale, box.y + (4 + y * 100 + 50) * scale);
  await guest.waitForTimeout(150);
});
await guest.getByRole('button', { name: 'Strike' }).click();
await guest.waitForSelector('.sheet h2', { timeout: 10_000 });
const gt = (await guest.locator('.sheet h2').textContent()) ?? '';
if (gt !== 'Floor 1 cleared') findings.push(`logged out, floor 1 shows "${gt}"`);

await browser.close();
for (const e of errors) findings.push(`page error: ${e}`);
console.log(findings.length ? `FINDINGS:\n- ${findings.join('\n- ')}` : 'no findings');
