# Editing content

Everything a visitor reads is data. You change the app's words, photos, quiz
questions and trail without touching a screen.

| What | Where |
| --- | --- |
| A discovery (all seven steps) | `src/content/en/topics/<id>.json` |
| Buttons, labels, messages | `src/content/en/ui.json` |
| Credits, links | `src/content/en/app.json` |
| Research questionnaires | `src/content/en/evaluation.json` |
| Trail stops | `src/content/park.json` |
| Photographs | `src/assets/photos/` |
| Base map | `src/assets/map/park-base.json` |
| Simulation labels and hints | the `S` block at the top of each file in `src/sims/` |

After any edit:

```bash
npm run check     # the content tests will name the file and field if something is wrong
```

## Changing a discovery

Open its JSON file. The fields follow the seven steps:

```jsonc
{
  "id": "lotus",                 // lowercase, used in links and saved progress: do not rename after release
  "order": 1,                    // position on the trail and in lists
  "stratum": "ground",           // sky | canopy | trunk | ground | soil: where it appears on Explore
  "short": "Lotus leaf",         // two or three words
  "title": "The leaf that never gets wet",
  "hook": "...",                 // one sentence on Explore
  "principle": "...",            // the physics, one line
  "subject": { "name": "...", "scientific": "...", "kannada": "..." },
  "picture": { "src": "lotus.jpg", "alt": "...", "credit": "...", "focus": "50% 60%" },
  "spot":   { "lookFor": "...", "where": "...", "when": "...", "tips": ["..."], "care": "..." },
  "wonder": { "question": "...", "choices": [{ "id": "a", "text": "..." }], "answer": "a", "after": "..." },
  "play":   { "sim": "lotus", "intro": "..." },
  "tryIt":  [{ "id": "leaves", "title": "...", "minutes": 10, "materials": ["..."], "steps": ["..."], "notice": "...", "safety": ["..."] }],
  "why":    { "short": ["paragraph"], "deep": ["paragraph"], "terms": [{ "term": "...", "meaning": "..." }] },
  "connect":{ "lead": "...", "examples": [{ "name": "...", "text": "..." }] },
  "quiz":   [{ "id": "q1", "question": "...", "choices": [...], "answer": "...", "why": "..." }],
  "sources":[{ "cite": "...", "url": "https://doi.org/..." }]
}
```

Rules the checker enforces: every `answer` must be the `id` of one of its
choices; ids must be unique; `play.sim` must name an existing simulation;
every photo named must exist.

Writing style used throughout: second person, present tense, short
sentences, one idea per sentence, no exclamation marks. The "short"
explanation should make sense to a ten-year-old; the "deep" one may use the
terms defined underneath it.

## Adding a discovery

1. Copy an existing topic file to `src/content/en/topics/<new-id>.json` and edit it.
2. Give it the next `order` number and a `stratum`.
3. Point `play.sim` at an existing simulation, or write a new one (below).
4. Add a stop for it in `src/content/park.json`.
5. Add one question for it to the knowledge test in `evaluation.json`.
6. `npm run check`. It appears on Explore, the map and the passport automatically.

## Photographs

Drop a JPEG in `src/assets/photos/` and name it in the topic's `picture.src`.
Around 1200 px on the long side and under 200 kB is plenty. `focus` is a CSS
`object-position` that keeps the subject in view when the picture is cropped
to a circle on Explore (`"50% 30%"` means centre, a third of the way down).

A discovery without a picture gets a drawn sketch if one exists for its id in
`Sketch` (`src/components/ui.tsx`); otherwise add a photo.

The current photos were cropped from the source study with
`scripts/prepare-photos.mjs`. Replace any of them with a full-resolution
original by keeping the file name. Photos showing identifiable people were
deliberately left out.

## The trail and the map

`src/content/park.json` lists one stop per discovery:

```json
{ "topic": "banyan", "lat": 12.9775, "lon": 77.5922, "radius": 40, "verified": false, "hint": "A big banyan with hanging roots." }
```

- `verified: false` draws a dashed "look around here" circle of `radius` metres.
- `verified: true` draws a solid numbered pin.

**To record the real positions**, install the app on a phone and open
*More > About and credits > Curator tools*. Walk the route. At each stop wait
for the accuracy to settle, choose the discovery and press *Record this spot*.
*Export positions* shares a JSON file whose `spots` array is ready to paste
over the one in `park.json`.

**To replace the sketch base map with real data:**

```bash
npm run osm
```

This asks the OpenStreetMap Overpass API for the park's boundary, paths,
roads, water and named buildings, writes them to
`src/assets/map/park-base.json`, and sets `"sketch": false`. The app then
shows the OpenStreetMap credit in place of the "sketch" notice. If your
network blocks the script, download the data yourself:

```bash
curl -o overpass.json --data-urlencode "data=$(node scripts/fetch-osm.mjs --query)" https://overpass-api.de/api/interpreter
node scripts/fetch-osm.mjs overpass.json
```

## Adding a simulation

Create `src/sims/<name>.ts` exporting a `SimDef` (see `src/sims/engine.ts`
for the contract and `src/sims/comb.ts` for a short, complete example):

```ts
export const mySim: SimDef = {
  id: 'mysim',
  aspect: 0.9,                                  // canvas height / width
  params: [{ key: 'speed', kind: 'range', label: 'Speed', min: 0, max: 10, step: 1, value: 5 }],
  discoveries: [{ id: 'fast', label: 'What they found out', hint: 'A nudge towards it' }],
  create(host) {
    return {
      frame(ctx, dt, t) { /* draw using host.w, host.h, host.palette */ },
      param(key, value) { /* a control changed */ },
    };
  },
};
```

Register it in `src/sims/index.ts`. Keep the physics in exported pure
functions and test them in `tests/unit/models.test.ts`. Read colours from
`host.palette` so the simulation follows the theme. Call `host.readout(text)`
with a plain-language description of the current state: it is what a screen
reader user gets.

## Translating

The structure is ready; no translation ships yet.

1. Copy `src/content/en/` to `src/content/kn/` (or `hi/`) and translate the JSON values. Leave keys and ids alone.
2. Register the dictionary in `src/lib/i18n.ts` and load the matching topic folder in `src/content/index.ts`.
3. Add the matching font: `npm i @fontsource-variable/anek-kannada` and import it in `src/main.tsx`. Anek Kannada and Anek Devanagari are designed to sit with Anek Latin.
4. Move each simulation's `S` strings block into the dictionary.

Have a native speaker with a science background review the "Why" text before
release; machine translation of physics terms is unreliable.
