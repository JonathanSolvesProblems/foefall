// Render r/Foefall's community icon (512 x 512, safe inside Reddit's circle crop) and banner (1920 x 576, the 10:3 the
// Reddit app asks for, with the key art in the middle 80% so any crop still shows it), from the game's own icons.
// Usage: npx tsx tools/make-community-art.ts   (writes tools/shots/community/)
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';
import { ICONS } from '../src/client/icons';

const OUT = 'tools/shots/community';

const defs = `
  <radialGradient id="bg" cx="50%" cy="20%" r="90%"><stop offset="0%" stop-color="#3a2850"/><stop offset="65%" stop-color="#140e19"/></radialGradient>
  <radialGradient id="moon" cx="42%" cy="38%" r="65%"><stop offset="0%" stop-color="#fbf6e8"/><stop offset="70%" stop-color="#e3d9c0"/><stop offset="100%" stop-color="#b8ab8d"/></radialGradient>
  <radialGradient id="glow" cx="50%" cy="50%" r="50%"><stop offset="55%" stop-color="#f6e9c788"/><stop offset="100%" stop-color="#f6e9c700"/></radialGradient>
  <pattern id="hatch" width="36" height="36" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
    <rect width="36" height="36" fill="#c8443a" fill-opacity="0.35"/><rect width="15" height="36" fill="#ff6a50" fill-opacity="0.7"/>
  </pattern>`;

/** The broken moon, centred on (cx, cy) with radius r (drawn at the app icon's proportions). */
const moon = (cx: number, cy: number, r: number) => {
  const k = r / 200;
  return `<g transform="translate(${cx} ${cy}) scale(${k}) translate(-512 -360)">
    <circle cx="512" cy="360" r="300" fill="url(#glow)"/>
    <circle cx="512" cy="360" r="200" fill="url(#moon)"/>
    <circle cx="440" cy="300" r="26" fill="#c9bc9e" opacity="0.6"/>
    <circle cx="575" cy="430" r="38" fill="#c9bc9e" opacity="0.5"/>
    <path d="M580 160 L540 250 L575 300 L510 380 L545 440 L490 560" fill="none" stroke="#2a1f30" stroke-width="16" stroke-linejoin="round"/>
    <path d="M760 210 l34 -12 l12 26 l-34 12 z" fill="#d8ccb0"/><path d="M800 300 l20 -6 l6 18 l-20 6 z" fill="#cfc2a5"/>
  </g>`;
};

/** A token on a tile: monsters ring red, heroes ring gold; `face` adds the monster's facing triangle. */
const token = (cx: number, cy: number, r: number, glyph: string, kind: 'monster' | 'hero', face?: 'r' | 'l') => {
  const ring = kind === 'monster' ? '#d1543f' : '#d9b45a';
  const s = (r * 1.25) / 512;
  const tri = face === 'r' ? `<path d="M${cx + r + 4} ${cy} l-${r * 0.32} -${r * 0.26} v${r * 0.52} z" fill="${ring}"/>` : face === 'l' ? `<path d="M${cx - r - 4} ${cy} l${r * 0.32} -${r * 0.26} v${r * 0.52} z" fill="${ring}"/>` : '';
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#1b1420" stroke="${ring}" stroke-width="${r * 0.13}"/>${tri}
    <path d="${glyph}" fill="#efe6d2" transform="translate(${cx - (r * 1.25) / 2} ${cy - (r * 1.25) / 2}) scale(${s})"/>`;
};

const tile = (x: number, y: number, w: number, struck: boolean) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${w}" rx="${w * 0.1}" fill="${struck ? 'url(#hatch)' : '#2a2132'}" stroke="${struck ? '#ff7a5c' : '#3b3045'}" stroke-width="${struck ? 4 : 2}"/>`;

// Community icon: the app icon's art without its square frame, shrunk to sit inside the circle crop.
const iconSvg = `<svg width="512" height="512" viewBox="0 0 1024 1024" xmlns="http://www.w3.org/2000/svg"><defs>${defs}</defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <g transform="translate(512 512) scale(0.84) translate(-512 -512)">
    ${moon(512, 360, 200)}
    <rect x="262" y="600" width="500" height="340" rx="40" fill="url(#hatch)" stroke="#ff7a5c" stroke-width="10"/>
    ${token(512, 770, 190, ICONS.wolfHead, 'monster', 'r')}
  </g></svg>`;

// Banner: the moon, then one row of the board where every strike lands on another monster.
const T = 132; // tile size
const G = 12; // gap
const row: { struck: boolean; tok?: [string, 'monster' | 'hero', ('r' | 'l')?] }[] = [
  { struck: false, tok: [ICONS.shieldBash, 'hero'] },
  { struck: true, tok: [ICONS.wolfHead, 'monster', 'r'] },
  { struck: true, tok: [ICONS.boar, 'monster'] },
  { struck: true },
  { struck: true, tok: [ICONS.hoodedAssassin, 'monster', 'l'] },
  { struck: false, tok: [ICONS.lanternFlame, 'hero'] },
  { struck: true, tok: [ICONS.cultist, 'monster'] },
  { struck: false, tok: [ICONS.fallingStar, 'hero'] },
];
const rowW = row.length * T + (row.length - 1) * G;
const moonR = 112;
const groupW = moonR * 2 + 90 + rowW;
const x0 = (1920 - groupW) / 2;
const rowX = x0 + moonR * 2 + 90;
const BH = 576; // banner height (10:3)
const rowY = (BH - T) / 2;
const bannerSvg = `<svg width="1920" height="${BH}" viewBox="0 0 1920 ${BH}" xmlns="http://www.w3.org/2000/svg"><defs>${defs}
    <radialGradient id="bbg" cx="35%" cy="0%" r="85%"><stop offset="0%" stop-color="#3a2850"/><stop offset="70%" stop-color="#140e19"/></radialGradient></defs>
  <rect width="1920" height="${BH}" fill="url(#bbg)"/>
  ${moon(x0 + moonR, BH / 2, moonR)}
  ${row
    .map((c, i) => {
      const x = rowX + i * (T + G);
      const t = c.tok;
      const lamp = t && t[0] === ICONS.lanternFlame;
      return (
        tile(x, rowY, T, c.struck) +
        (t
          ? lamp
            ? `<circle cx="${x + T / 2}" cy="${rowY + T / 2}" r="${T * 0.42}" fill="#f6d27a" opacity="0.18"/><path d="${t[0]}" fill="#f2cf74" transform="translate(${x + T * 0.22} ${rowY + T * 0.22}) scale(${(T * 0.56) / 512})"/>`
            : token(x + T / 2, rowY + T / 2, T * 0.36, t[0], t[1], t[2])
          : '')
      );
    })
    .join('')}
</svg>`;

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
for (const [name, svg, w, h] of [
  ['community-icon.png', iconSvg, 512, 512],
  ['community-banner.png', bannerSvg, 1920, BH],
] as const) {
  const page = await browser.newPage({ viewport: { width: w, height: h } });
  await page.setContent(`<!doctype html><html><body style="margin:0;background:#110c14">${svg}</body></html>`);
  await page.screenshot({ path: `${OUT}/${name}`, clip: { x: 0, y: 0, width: w, height: h } });
  await page.close();
  console.log(`wrote ${OUT}/${name}`);
}
await browser.close();
