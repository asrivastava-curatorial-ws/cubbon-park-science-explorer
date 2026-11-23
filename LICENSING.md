# Licensing

This repository holds four kinds of material with four different owners.
Two of them still need a decision before the app is published.

| Material | Where | Owner | Status |
| --- | --- | --- | --- |
| Application code, simulations, icon, UI artwork, placeholder map | `src/` (except `content/` and `assets/photos/`), `scripts/`, `tests/`, `android/`, `ios/` | Abhisht Srivastava | **No licence chosen yet** |
| Science text | `src/content/en/topics/`, `src/content/en/evaluation.json` | Adapted from a study by Christina Shalom R | **Needs her written permission** |
| Photographs | `src/assets/photos/` | Their photographers | **Needs their written permission** |
| Libraries and typefaces | `node_modules/`, bundled into the build | Their authors | Open-source; listed below |

## 1. The code: choose a licence

Until a `LICENSE` file is added, the code is "all rights reserved" by
default, and nobody else may legally copy or modify it. Every library the app
depends on is permissively licensed (MIT, BSD, Apache-2.0, OFL), so any of
the common choices is compatible:

| Licence | In one line |
| --- | --- |
| GPL-3.0-or-later | Anyone may use and change it; changed versions that are distributed must stay open under the same licence |
| MPL-2.0 | Changes to these files must stay open; they may be combined with closed code |
| Apache-2.0 | Anyone may do nearly anything, with attribution; includes a patent grant |
| MIT | Anyone may do nearly anything, with attribution |

A dissertation built at a government institution may also be subject to the
institution's own policy on software it funds. Check with NCSM before
choosing. To apply a choice:

```bash
# one of (texts from the SPDX licence list):
wget -O LICENSE https://raw.githubusercontent.com/spdx/license-list-data/main/text/GPL-3.0-or-later.txt
wget -O LICENSE https://raw.githubusercontent.com/spdx/license-list-data/main/text/MPL-2.0.txt
wget -O LICENSE https://raw.githubusercontent.com/spdx/license-list-data/main/text/Apache-2.0.txt
wget -O LICENSE https://raw.githubusercontent.com/spdx/license-list-data/main/text/MIT.txt   # then fill in year and name

# record it (use the matching SPDX identifier)
sed -i 's/"license": "SEE LICENSE IN LICENSING.md"/"license": "GPL-3.0-or-later"/' package.json
```

Then replace this section with one sentence naming the licence.

## 2. The science text

The eleven discoveries, their experiments and their explanations are adapted
from:

> Christina Shalom R (2026). *Science in Nature: Research, Experimentation,
> and Documentation of Science in Cubbon Park.* M.Tech Science Communication
> project, National Council of Science Museums. Mentor: Smt. Jyoti Mehra,
> Senior Curator, VITM Bengaluru.

The app credits the study on its About screen and at the foot of every "Why"
page. Credit is not permission. Before the app is distributed outside an
examination or a supervised study:

- obtain the author's written agreement to this use of her work, and
- agree a licence for the adapted text. CC BY 4.0 or CC BY-SA 4.0 are the
  usual choices for educational text; either keeps her name attached.

[docs/CONTENT-REVIEW.md](docs/CONTENT-REVIEW.md) lists what was changed and
what was added, which is what she will want to see first.

## 3. The photographs

All eleven photographs in `src/assets/photos/` were taken from the study.
The study credits two of them by name:

| File | Subject | Credit in the study |
| --- | --- | --- |
| `bee.jpg` | Slender-scaped carpenter bee | © Litralson Eluvathingal |
| `spider.jpg` | Two-tailed spider (*Hersilia*) | © Litralson Eluvathingal |
| `honeycomb.jpg` | Honeycomb sample | Sample collected by The Naturalist School |
| the other eight | Lotus, bracket fungus, banyan, gecko, mist, and three experiment set-ups | No individual credit |

Each needs its photographer's permission and preferred credit line. Edit the
credits in `src/content/en/app.json`.

Left out on purpose: every photograph showing identifiable people, and the
four figures the study reproduces from published papers and from AskNature.

## 4. The map

`src/assets/map/park-base.json` is at present a hand-drawn sketch made for
this project, and the app labels it as a sketch.

`npm run osm` replaces it with OpenStreetMap data. From then on the file is
© OpenStreetMap contributors, available under the Open Database License
(ODbL) 1.0, and the app shows that credit on the map automatically.
<https://www.openstreetmap.org/copyright>

## 5. Libraries and typefaces shipped inside the app

| Component | Version | Licence |
| --- | --- | --- |
| Preact | 11.2.0 | MIT |
| @preact/signals | 2.11.4 | MIT |
| Capacitor (core, android, ios) | 8.6.2 | MIT |
| @capacitor/app, filesystem, geolocation, share | 8.x | MIT |
| Leaflet | 1.9.4 | BSD-2-Clause |
| fflate | 0.8.3 | MIT |
| Workbox (in the PWA service worker) | 7.4.1 | MIT |
| Anek Latin, Ek Type | 5.3.0 (Fontsource) | SIL OFL 1.1 |
| Source Serif 4, Adobe | 5.3.1 (Fontsource) | SIL OFL 1.1 |
| JetBrains Mono, JetBrains | 5.3.0 (Fontsource) | SIL OFL 1.1 |

Build and test tools, not shipped: Vite and vite-plugin-pwa (MIT), Vitest
(MIT), TypeScript (Apache-2.0), Playwright (Apache-2.0), sharp (Apache-2.0),
happy-dom (MIT), fake-indexeddb (Apache-2.0), Capacitor CLI (MIT).

Pulled in by the above and also shipped: @preact/signals-core (MIT),
@capacitor/synapse (ISC), tslib (0BSD).

These licences ask that their notices travel with copies. The full texts
are collected in `public/THIRD-PARTY-NOTICES.txt`, which is part of every
build and is shown in the app under *More > About and credits > Open-source
licences*. Regenerate it whenever the dependencies change:

```bash
npm run notices
```

A unit test fails if the file falls out of step with `package.json`.

## 6. The questionnaires

The System Usability Scale is by John Brooke (1996) and may be used freely
provided the source is acknowledged in any published report. The knowledge
test and the experience statements were written for this app and follow the
licence chosen for the science text.

## 7. Names and logos

The app uses the names of VITM, NCSM and The Naturalist School in running
text only. No institutional logo is included. Adding one needs that
institution's permission.
