#!/usr/bin/env node
// Replaces the placeholder sketch of the park with real OpenStreetMap geometry,
// bundled into the app so the map works with no signal.
//
//   npm run osm                      fetch from the Overpass API and convert
//   node scripts/fetch-osm.mjs x.json   convert a response you downloaded yourself:
//
//   curl -o overpass.json --data-urlencode "data=$(node scripts/fetch-osm.mjs --query)" \
//        https://overpass-api.de/api/interpreter
//
// Writes src/assets/map/park-base.json and sets "sketch": false in src/content/park.json.
// Map data © OpenStreetMap contributors, ODbL: the app shows this credit once sketch is false.
import { readFile, writeFile } from 'node:fs/promises';

const root = new URL('..', import.meta.url);
const parkFile = new URL('src/content/park.json', root);
const outFile = new URL('src/assets/map/park-base.json', root);
const park = JSON.parse(await readFile(parkFile, 'utf8'));
const [[south, west], [north, east]] = park.bounds;
const box = `${south},${west},${north},${east}`;

const query = `[out:json][timeout:90];
(
  way["leisure"~"^(park|garden)$"](${box});
  relation["leisure"="park"](${box});
  way["natural"~"^(water|wood)$"](${box});
  way["landuse"~"^(grass|forest)$"](${box});
  way["building"](${box});
  way["highway"](${box});
  node["tourism"~"^(museum|attraction|artwork)$"]["name"](${box});
  node["historic"]["name"](${box});
  node["amenity"~"^(library|fountain)$"]["name"](${box});
);
out geom;`;

const arg = process.argv[2];
if (arg === '--query') {
  process.stdout.write(query);
  process.exit(0);
}

let data;
if (arg) {
  data = JSON.parse(await readFile(arg, 'utf8'));
} else {
  console.log('Asking the Overpass API for the park...');
  const res = await fetch('https://overpass-api.de/api/interpreter', {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'science-in-cubbon-park build script' },
    body: `data=${encodeURIComponent(query)}`,
  });
  if (!res.ok) throw new Error(`Overpass answered ${res.status} ${res.statusText}`);
  data = await res.json();
}

const round = (n) => Math.round(n * 1e6) / 1e6;
const ring = (geometry) => geometry.map((p) => [round(p.lon), round(p.lat)]);
const closed = (c) => c.length > 3 && c[0][0] === c[c.length - 1][0] && c[0][1] === c[c.length - 1][1];
const centre = (c) => {
  const xs = c.map((p) => p[0]);
  const ys = c.map((p) => p[1]);
  return [round((Math.min(...xs) + Math.max(...xs)) / 2), round((Math.min(...ys) + Math.max(...ys)) / 2)];
};

const WALKING = new Set(['footway', 'path', 'pedestrian', 'steps', 'cycleway', 'track', 'bridleway']);
const SKIP_ROADS = new Set(['proposed', 'construction', 'platform', 'corridor', 'elevator']);

function kindOf(tags) {
  if (tags.leisure === 'park' || tags.leisure === 'garden') return 'park';
  if (tags.natural === 'water') return 'water';
  if (tags.natural === 'wood' || tags.landuse === 'grass' || tags.landuse === 'forest') return 'grass';
  if (tags.building) return 'building';
  if (tags.highway) {
    if (SKIP_ROADS.has(tags.highway)) return null;
    return WALKING.has(tags.highway) ? 'path' : 'road';
  }
  return null;
}

/** Join the outer ways of a multipolygon into closed rings. */
function stitch(parts) {
  const rings = [];
  const open = parts.map((p) => [...p]);
  while (open.length) {
    let current = open.shift();
    let grew = true;
    while (!closed(current) && grew) {
      grew = false;
      for (let i = 0; i < open.length; i++) {
        const next = open[i];
        const end = current[current.length - 1];
        const same = (a, b) => a[0] === b[0] && a[1] === b[1];
        if (same(next[0], end)) current = current.concat(next.slice(1));
        else if (same(next[next.length - 1], end)) current = current.concat([...next].reverse().slice(1));
        else continue;
        open.splice(i, 1);
        grew = true;
        break;
      }
    }
    if (closed(current)) rings.push(current);
  }
  return rings;
}

const ORDER = ['park', 'grass', 'water', 'building', 'road', 'path', 'label'];
const features = [];
const labels = [];
const seenLabel = new Set();
const label = (name, at) => {
  if (!name || seenLabel.has(name)) return;
  seenLabel.add(name);
  labels.push({ type: 'Feature', properties: { kind: 'label', name }, geometry: { type: 'Point', coordinates: at } });
};

for (const el of data.elements ?? []) {
  const tags = el.tags ?? {};
  if (el.type === 'node') {
    label(tags.name, [round(el.lon), round(el.lat)]);
    continue;
  }
  const kind = kindOf(tags);
  if (!kind) continue;
  if (el.type === 'relation') {
    const outers = (el.members ?? []).filter((m) => m.type === 'way' && m.role !== 'inner' && m.geometry).map((m) => ring(m.geometry));
    for (const r of stitch(outers)) {
      features.push({ type: 'Feature', properties: { kind, ...(tags.name ? { name: tags.name } : {}) }, geometry: { type: 'Polygon', coordinates: [r] } });
    }
    continue;
  }
  if (!el.geometry) continue;
  const coords = ring(el.geometry);
  const area = kind !== 'road' && kind !== 'path';
  if (area && !closed(coords)) continue;
  features.push({
    type: 'Feature',
    properties: { kind, ...(tags.name ? { name: tags.name } : {}) },
    geometry: area ? { type: 'Polygon', coordinates: [coords] } : { type: 'LineString', coordinates: coords },
  });
  // name the places a visitor would navigate by
  if (tags.name && (kind === 'water' || (kind === 'building' && (tags.tourism || tags.amenity || tags.historic || tags.office === 'government')))) {
    label(tags.name, centre(coords));
  }
}

features.sort((a, b) => ORDER.indexOf(a.properties.kind) - ORDER.indexOf(b.properties.kind));
const out = {
  type: 'FeatureCollection',
  _note: `Generated by scripts/fetch-osm.mjs on ${new Date().toISOString().slice(0, 10)}. Map data © OpenStreetMap contributors, ODbL 1.0.`,
  features: [...features, ...labels.slice(0, 40)],
};
await writeFile(outFile, JSON.stringify(out));
park.sketch = false;
await writeFile(parkFile, `${JSON.stringify(park, null, 2)}\n`);

const count = (k) => features.filter((f) => f.properties.kind === k).length;
console.log(
  `Wrote ${features.length} shapes and ${Math.min(labels.length, 40)} labels ` +
    `(${count('park')} park, ${count('path')} paths, ${count('road')} roads, ${count('building')} buildings, ${count('water')} water).`,
);
console.log('src/content/park.json: sketch is now false. Rebuild the app to see the map.');
