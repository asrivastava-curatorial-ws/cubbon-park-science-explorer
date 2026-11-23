#!/usr/bin/env node
// Combines the research exports of many participants into two tables for analysis.
//
//   node scripts/merge-exports.mjs <folder with cubbon-science-*.zip files> [output folder]
//
// Writes merged-summary.csv (one row per participant) and merged-events.csv
// (every recorded action, all participants). Open them in LibreOffice, R or pandas.
import { unzipSync, strFromU8 } from 'fflate';
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [inDir, outDir = inDir] = process.argv.slice(2);
if (!inDir) {
  console.error('usage: node scripts/merge-exports.mjs <folder of zips> [output folder]');
  process.exit(1);
}

/** RFC 4180 parser: quoted cells may contain commas, quotes and line breaks. */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else cell += ch;
  }
  if (cell !== '' || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

const quote = (v) => (/[",\r\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/** Stacks tables whose columns may differ (e.g. exports from two app versions). */
function stack(tables) {
  const columns = [];
  const records = [];
  for (const rows of tables) {
    const [header, ...body] = rows;
    if (!header) continue;
    for (const c of header) if (!columns.includes(c)) columns.push(c);
    for (const r of body) records.push(Object.fromEntries(header.map((c, i) => [c, r[i] ?? ''])));
  }
  const lines = [columns.map(quote).join(',')];
  for (const rec of records) lines.push(columns.map((c) => quote(rec[c] ?? '')).join(','));
  return { text: `${lines.join('\r\n')}\r\n`, count: records.length };
}

const summaries = [];
const events = [];
const seen = new Set();
for (const name of (await readdir(inDir)).sort()) {
  if (!name.toLowerCase().endsWith('.zip')) continue;
  let zip;
  try {
    zip = unzipSync(new Uint8Array(await readFile(join(inDir, name))));
  } catch {
    console.warn(`skipped ${name}: not a readable zip`);
    continue;
  }
  if (!zip['summary.csv'] || !zip['events.csv']) {
    console.warn(`skipped ${name}: not a Science in Cubbon Park export`);
    continue;
  }
  const summary = parseCsv(strFromU8(zip['summary.csv']));
  const who = summary[1]?.[summary[0].indexOf('participant')] ?? name;
  if (seen.has(who)) console.warn(`note: participant ${who} appears more than once (${name}); keeping every copy`);
  seen.add(who);
  summaries.push(summary);
  events.push(parseCsv(strFromU8(zip['events.csv'])));
}

if (!summaries.length) {
  console.error(`No exports found in ${inDir}`);
  process.exit(1);
}

await mkdir(outDir, { recursive: true });
const s = stack(summaries);
const e = stack(events);
await writeFile(join(outDir, 'merged-summary.csv'), s.text);
await writeFile(join(outDir, 'merged-events.csv'), e.text);
console.log(`${s.count} participants, ${e.count} events`);
console.log(`wrote ${join(outDir, 'merged-summary.csv')} and ${join(outDir, 'merged-events.csv')}`);
