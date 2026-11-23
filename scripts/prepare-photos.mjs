#!/usr/bin/env node
// Crops and compresses the photographs used in the app from the figures of the
// source dissertation PDF. Kept in the repo so the derivation is reproducible:
//
//   pdfimages -png "Science_in_Nature.pdf" figs/fig
//   node scripts/prepare-photos.mjs figs
//
// Only original field and demonstration photographs are used. Figures taken
// from journal papers and photographs with identifiable people are left out;
// where a photo contained people, the crop below keeps only the subject.
// Replace any file in src/assets/photos/ with a better original at any time:
// keep the file name and the app picks it up.
import sharp from 'sharp';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) {
  console.error('usage: node scripts/prepare-photos.mjs <dir with fig-000.png ...>');
  process.exit(1);
}
const out = new URL('../src/assets/photos/', import.meta.url).pathname;
await mkdir(out, { recursive: true });

// [output name, figure number, crop {left, top, width, height} or null, max width]
const jobs = [
  ['lotus', '021', { left: 1100, top: 770, width: 800, height: 383 }, 800],
  ['bee', '004', null, 900],
  ['fungus', '005', { left: 0, top: 400, width: 900, height: 900 }, 900],
  ['frame', '007', null, 1000],
  ['banyan', '008', { left: 100, top: 0, width: 1150, height: 570 }, 1150],
  ['gecko', '009', null, 579],
  ['comb', '010', null, 1000],
  ['honeycomb', '012', null, 582],
  ['balloon', '014', null, 1100],
  ['rays', '015', null, 810],
  ['spider', '016', { left: 121, top: 515, width: 600, height: 600 }, 600],
];

for (const [name, fig, crop, maxWidth] of jobs) {
  let img = sharp(join(src, `fig-${fig}.png`));
  if (crop) img = img.extract(crop);
  const info = await img
    .resize({ width: maxWidth, withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toFile(join(out, `${name}.jpg`));
  console.log(`${name}.jpg  ${info.width}x${info.height}  ${(info.size / 1024).toFixed(0)} kB`);
}
