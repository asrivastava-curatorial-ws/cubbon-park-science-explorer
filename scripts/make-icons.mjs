#!/usr/bin/env node
// Draws the app icon (a lotus leaf carrying a bead of water) and writes every
// size the web app, Android and iOS need. Run it again after changing the artwork:
//
//   npm run icons
//
// Android and iOS files are only written if those projects exist (after `npx cap add ...`).
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const GREEN = '#1b6b43';
const MIST = '#f3f6f1';

/** The mark on its own, drawn in a 1024 box. `scale` shrinks it about the centre. */
function mark(scale = 1) {
  const veins = Array.from({ length: 14 }, (_, i) => {
    const a = (i / 14) * Math.PI * 2 + 0.2;
    return `<line x1="512" y1="540" x2="${512 + Math.cos(a) * 318}" y2="${540 + Math.sin(a) * 318}" />`;
  }).join('');
  return `
  <g transform="translate(512 512) scale(${scale}) translate(-512 -512)">
    <circle cx="512" cy="540" r="336" fill="#0f4a2d" opacity="0.55"/>
    <circle cx="512" cy="528" r="330" fill="#3fa36b"/>
    <path d="M512 528 L842 528 A330 330 0 0 0 798 363 Z" fill="#2f8f5a"/>
    <g stroke="#1b6b43" stroke-width="9" stroke-linecap="round" opacity="0.5">${veins}</g>
    <circle cx="512" cy="540" r="22" fill="#1b6b43" opacity="0.6"/>
    <ellipse cx="612" cy="552" rx="104" ry="30" fill="#0f4a2d" opacity="0.35"/>
    <circle cx="604" cy="452" r="112" fill="url(#bead)"/>
    <ellipse cx="566" cy="408" rx="34" ry="22" fill="#ffffff" opacity="0.9" transform="rotate(-32 566 408)"/>
  </g>`;
}

const defs = `
  <defs>
    <radialGradient id="bead" cx="38%" cy="32%" r="75%">
      <stop offset="0" stop-color="#ffffff"/>
      <stop offset="0.35" stop-color="#d6eef5"/>
      <stop offset="1" stop-color="#4fa9c6"/>
    </radialGradient>
  </defs>`;

const svg = (body, bg) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}${bg ? `<rect width="1024" height="1024" fill="${bg}"/>` : ''}${body}</svg>`;

const full = svg(mark(1.22), GREEN); // square, full bleed
const maskable = svg(mark(0.9), GREEN); // keeps the mark inside the safe zone when the OS crops it
const foreground = svg(mark(0.78), null); // Android adaptive icon foreground, transparent
const rounded = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}<rect width="1024" height="1024" rx="224" fill="${GREEN}"/>${mark(1.22)}</svg>`;
const circle = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024">${defs}<circle cx="512" cy="512" r="512" fill="${GREEN}"/>${mark(1.02)}</svg>`;

const png = (source, size, file) => sharp(Buffer.from(source)).resize(size, size).png().toFile(file);

async function splash(width, height, file) {
  const side = Math.round(Math.min(width, height) * 0.34);
  const icon = await sharp(Buffer.from(rounded)).resize(side, side).png().toBuffer();
  await sharp({ create: { width, height, channels: 4, background: MIST } })
    .composite([{ input: icon, gravity: 'centre' }])
    .png()
    .toFile(file);
}

// ---- web
const web = join(root, 'public/icons');
await mkdir(web, { recursive: true });
await writeFile(join(web, 'icon.svg'), rounded);
await png(rounded, 192, join(web, 'pwa-192.png'));
await png(rounded, 512, join(web, 'pwa-512.png'));
await png(maskable, 512, join(web, 'pwa-maskable-512.png'));
await png(full, 180, join(web, 'apple-touch-icon.png'));
console.log('web icons written');

// ---- Android
const res = join(root, 'android/app/src/main/res');
if (existsSync(res)) {
  const densities = { mdpi: 1, hdpi: 1.5, xhdpi: 2, xxhdpi: 3, xxxhdpi: 4 };
  for (const [name, k] of Object.entries(densities)) {
    const dir = join(res, `mipmap-${name}`);
    await mkdir(dir, { recursive: true });
    await png(rounded, Math.round(48 * k), join(dir, 'ic_launcher.png'));
    await png(circle, Math.round(48 * k), join(dir, 'ic_launcher_round.png'));
    await png(foreground, Math.round(108 * k), join(dir, 'ic_launcher_foreground.png'));
  }
  await writeFile(
    join(res, 'values/ic_launcher_background.xml'),
    `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${GREEN}</color>\n</resources>\n`,
  );
  // Replace every launch image the template ships, keeping each file's own size.
  for (const dir of await readdir(res)) {
    const file = join(res, dir, 'splash.png');
    if (!dir.startsWith('drawable') || !existsSync(file)) continue;
    const meta = await sharp(file).metadata();
    await splash(meta.width, meta.height, `${file}.tmp`);
    await sharp(`${file}.tmp`).toFile(file);
    await import('node:fs/promises').then((fs) => fs.rm(`${file}.tmp`));
  }
  console.log('Android icons and launch images written');
}

// ---- iOS
const assets = join(root, 'ios/App/App/Assets.xcassets');
if (existsSync(assets)) {
  const iconSet = join(assets, 'AppIcon.appiconset');
  if (existsSync(iconSet)) {
    // the App Store rejects icons with transparency, so flatten
    await sharp(Buffer.from(full)).resize(1024, 1024).flatten({ background: GREEN }).png().toFile(join(iconSet, 'AppIcon-512@2x.png'));
  }
  const splashSet = join(assets, 'Splash.imageset');
  if (existsSync(splashSet)) {
    for (const file of await readdir(splashSet)) {
      if (file.endsWith('.png')) await splash(2732, 2732, join(splashSet, file));
    }
  }
  console.log('iOS icon and launch image written');
}
