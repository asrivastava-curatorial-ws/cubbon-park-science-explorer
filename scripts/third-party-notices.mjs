#!/usr/bin/env node
// Collects the licence texts of every library that ships inside the app into
// one file, public/THIRD-PARTY-NOTICES.txt. The MIT, BSD and OFL licences ask
// that their notices travel with copies. Because the file sits in public/ it is
// part of every build, and the About screen shows it under "Open-source licences".
// Run this again whenever the dependencies in package.json change.
//
//   npm run notices
//
// It walks the "dependencies" of package.json (not devDependencies) and
// everything those depend on, reading only what is already in node_modules.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJSON = (file) => JSON.parse(readFileSync(file, 'utf8'));

/** Finds a package the way Node does: nearest node_modules first, then upward. */
function locate(name, from) {
  for (let dir = from; ; dir = dirname(dir)) {
    const candidate = join(dir, 'node_modules', name);
    if (existsSync(join(candidate, 'package.json'))) return candidate;
    if (dir === dirname(dir)) return null;
  }
}

const seen = new Map();
const missing = [];
const queue = Object.keys(readJSON(join(root, 'package.json')).dependencies ?? {}).map((name) => [name, root]);
// The service worker of the web build contains Workbox, pulled in by a build tool.
for (const name of ['workbox-core', 'workbox-precaching', 'workbox-routing', 'workbox-strategies', 'workbox-window']) {
  queue.push([name, root]);
}

while (queue.length) {
  const [name, from] = queue.shift();
  const dir = locate(name, from);
  if (!dir) {
    missing.push(name);
    continue;
  }
  const pkg = readJSON(join(dir, 'package.json'));
  const key = `${pkg.name}@${pkg.version}`;
  if (seen.has(key)) continue;
  const file = readdirSync(dir).find((f) => /^(licen[sc]e|copying|ofl)(\.|$)/i.test(f));
  seen.set(key, {
    name: pkg.name,
    version: pkg.version,
    licence: typeof pkg.license === 'string' ? pkg.license : 'see text',
    homepage: pkg.homepage ?? pkg.repository?.url ?? '',
    text: file ? readFileSync(join(dir, file), 'utf8').trim() : null,
  });
  // Optional dependencies are platform-specific binaries of build tools; none ship in the app.
  for (const dep of Object.keys(pkg.dependencies ?? {})) queue.push([dep, dir]);
}

const list = [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
const rule = '='.repeat(78);
const out = [
  'Third-party notices for Science in Cubbon Park',
  '',
  'This app includes the following open-source components.',
  '',
  ...list.map((p) => `  ${p.name} ${p.version}  (${p.licence})`),
  '',
  ...list.flatMap((p) => [
    rule,
    `${p.name} ${p.version}`,
    `Licence: ${p.licence}`,
    ...(p.homepage ? [p.homepage] : []),
    rule,
    '',
    p.text ?? `No licence file is included in this package. See its homepage for the text of the ${p.licence} licence.`,
    '',
  ]),
].join('\n');

writeFileSync(join(root, 'public', 'THIRD-PARTY-NOTICES.txt'), out + '\n');
const noText = list.filter((p) => !p.text).map((p) => p.name);
console.log(`Wrote public/THIRD-PARTY-NOTICES.txt: ${list.length} components.`);
if (noText.length) console.log(`No licence file found in: ${noText.join(', ')}`);
if (missing.length) console.log(`Not installed (run npm ci first): ${[...new Set(missing)].join(', ')}`);
