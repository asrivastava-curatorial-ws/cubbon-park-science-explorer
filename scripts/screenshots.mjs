#!/usr/bin/env node
// Captures every screen and every simulation at phone size into docs/screenshots/.
// Useful as figures for a report, and as a quick visual regression check.
//
//   npm run build && npm run preview &     (serves dist/ on http://localhost:4173)
//   npm run shots
//
// Options (environment):
//   SHOTS_URL    base URL            default http://localhost:4173
//   SHOTS_THEME  park|night|github   default park
//   SHOTS_ONLY   comma-separated shot names to capture
//   CHROME_BIN   path to a Chrome/Chromium binary, if Playwright's own is not installed
import { chromium } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import sharp from 'sharp';

const base = process.env.SHOTS_URL ?? 'http://localhost:4173';
const theme = process.env.SHOTS_THEME ?? 'park';
const only = process.env.SHOTS_ONLY?.split(',');
const outDir = new URL(`../docs/screenshots/${theme === 'park' ? '' : `${theme}/`}`, import.meta.url).pathname;
await mkdir(outDir, { recursive: true });

const TOPICS = ['lotus', 'kite', 'bee', 'mushroom', 'banyan', 'gecko', 'honeycomb', 'earthworm', 'jackfruit', 'mist', 'spider'];

/** [file name, route, optional setup run in the page before the picture is taken] */
const shots = [
  ['explore', '/'],
  ['explore-full', '/', null, { fullPage: true }],
  ['explore-list', '/', async (page) => page.getByRole('button', { name: 'List' }).click()],
  ['topic-spot', '/topic/bee'],
  ['topic-predict', '/topic/lotus?stage=wonder'],
  ['topic-try', '/topic/mushroom?stage=try', null, { fullPage: true }],
  ['topic-why', '/topic/gecko?stage=why', null, { fullPage: true }],
  ['topic-uses', '/topic/honeycomb?stage=connect'],
  ['topic-quiz', '/topic/kite?stage=check', async (page) => page.getByRole('button', { name: 'A rising column of warm air' }).click()],
  ...TOPICS.map((id) => [`sim-${id}`, `/topic/${id}?stage=play`, null, { fullPage: true }]),
  ['map', '/map?spot=banyan'],
  ['journal-empty', '/journal'],
  ['journal-new', '/journal/new?topic=bee'],
  ['passport', '/passport', null, { fullPage: true }],
  ['more', '/more'],
  ['walk', '/more/walk'],
  ['settings', '/more/settings'],
  ['about', '/more/about', null, { fullPage: true }],
  ['research-consent', '/more/research', null, { fullPage: true }],
];

const browser = await chromium.launch(process.env.CHROME_BIN ? { executablePath: process.env.CHROME_BIN } : {});
const context = await browser.newContext({
  viewport: { width: 390, height: 844 },
  deviceScaleFactor: 2,
  isMobile: true,
  hasTouch: true,
  locale: 'en-IN',
  timezoneId: 'Asia/Kolkata',
  serviceWorkers: 'block',
});
await context.addInitScript((themeName) => {
  localStorage.setItem('scp.v1.settings', JSON.stringify({ welcomed: true, theme: themeName }));
}, theme);

const problems = [];
const page = await context.newPage();
page.on('pageerror', (err) => problems.push(`${page.url()}: ${err.message}`));
page.on('console', (msg) => {
  if (msg.type() === 'error') problems.push(`${page.url()}: console: ${msg.text()}`);
});

for (const [name, route, setup, opts] of shots) {
  if (only && !only.includes(name)) continue;
  await page.goto(`${base}/#${route}`);
  await page.reload(); // a hash-only change does not remount; reload gives each shot a clean start
  await page.waitForSelector('.app');
  await page.evaluate(() => document.fonts.ready);
  if (setup) await setup(page);
  await page.waitForTimeout(700);
  if (opts?.fullPage) {
    // The app scrolls inside .screen, so grow the viewport to the content height for a full-length picture.
    const height = await page.evaluate(() => {
      const s = document.querySelector('.screen');
      return Math.ceil((s?.scrollHeight ?? 0) + (document.querySelector('.tabbar')?.clientHeight ?? 0));
    });
    await page.setViewportSize({ width: 390, height: Math.min(Math.max(height, 844), 6000) });
    await page.waitForTimeout(400);
  }
  // Chrome packs PNGs loosely; a lossless re-encode roughly halves each file.
  await sharp(await page.screenshot())
    .png({ compressionLevel: 9, effort: 10, adaptiveFiltering: true })
    .toFile(`${outDir}${name}.png`);
  if (opts?.fullPage) await page.setViewportSize({ width: 390, height: 844 });
  console.log(`saved ${name}.png`);
}

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s) reported by the page:`);
  for (const p of [...new Set(problems)]) console.error(`  ${p}`);
  process.exit(1);
}
