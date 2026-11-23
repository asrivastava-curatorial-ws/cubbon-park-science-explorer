# Architecture and design rationale

This document explains what the app is built from and why. It is written so
that the reasoning can be lifted into a dissertation's design chapter.

## 1. What the app has to do

The source study shows that people learn science in Cubbon Park when a
naturalist points something out and a demonstrator then shows the physics
behind it. That walk happens once a month, for a limited group. The app's job
is to offer the same sequence to anyone in the park on any day, at their own
pace: **notice, wonder, test, try, understand.**

That gives five requirements:

| Requirement | Consequence in the design |
| --- | --- |
| Used outdoors, in sunlight, one-handed | Light theme by default, large type (17 px base), 48 px touch targets, high contrast |
| Patchy signal under tree cover | Everything is bundled; no request is ever made |
| All ages, no science background assumed | Two depths of explanation; plain-language glossary; no jargon in controls |
| The visitor chooses the route | No forced order: any discovery, any step, any time |
| A public body's app | No accounts, adverts or trackers; data stays on the phone |

## 2. Learning design

### Exploratory learning

The learner, not the app, decides what to investigate. The Explore screen is
a scene to browse, not a syllabus. Each discovery opens on what to look for
in the park, and every step after that is reachable directly from the step
bar. This follows the free-choice learning framework the source study builds
on (Falk, Storksdieck & Dierking, 2007).

### Predict, observe, explain

Each discovery asks for a prediction before it explains anything, lets the
visitor test that prediction in a simulation, and only then gives the
explanation. This is the predict-observe-explain sequence (White & Gunstone,
1992). Two details make it work:

- **Predictions lock.** Once made, a prediction cannot be changed, so the
  "Why" step can report honestly whether it matched.
- **The simulation answers the prediction.** Every prediction question is one
  that the Play step can settle.

### The seven steps

| Step | Purpose | Source |
| --- | --- | --- |
| Spot | What to look for, where, when; care for the organism | Field observation in the source study |
| Predict | One multiple-choice question | Written for the app |
| Play | Touch simulation with three "things to find out" | Written for the app, modelling the study's demonstration |
| Try it | The hands-on experiment: materials, steps, what to watch | The study's procedures |
| Why | Explanation at two depths, glossary, references | The study's explanations |
| Uses | Where the idea appears in technology | The study, plus common examples |
| Quiz | Three questions with immediate feedback | Written for the app |

### Motivation without pressure

A stamp per discovery has four parts (spotted, played, tried, quiz). There is
no score to lose, no timer and no streak. Badges reward breadth (try three
experiments, add three journal entries) as much as correctness.

## 3. Technology choices

| Layer | Choice | Why |
| --- | --- | --- |
| Shell | Capacitor 8 | One web codebase becomes an Android app, an iOS app and a PWA. Open source (MIT). The PWA route puts the app on iPhones without a Mac or a developer account. |
| UI | Preact 11 + Signals, TypeScript | Small and fast on budget phones: about 142 kB of JavaScript gzipped for the whole app. |
| Build | Vite 8 | Fast builds; relative asset paths so one `dist/` serves every target. |
| Map | Leaflet 1.9 with bundled GeoJSON | No tile server, no network, no usage limits. Shapes are styled with CSS, so the map follows the theme. |
| Simulations | Canvas 2D, no library | Each simulation is a plain TypeScript module; the physics is in pure functions that are unit-tested. |
| Storage | localStorage (settings, progress), IndexedDB (journal photos, research log) | Both are on-device; neither needs a permission. |
| Tests | Vitest (unit), Playwright (end-to-end) | The end-to-end suite operates every simulation and the full research flow in a phone-sized browser. |

Every dependency is free and open-source software. Nothing is loaded from a
CDN at run time.

Alternatives considered: **Flutter** (native rendering, but a separate
language and no browser-based PWA of equal quality); **Tauri 2 mobile** (same
web front-end, but a heavier mobile toolchain and a younger mobile plugin
set); **React Native** (no PWA target).

## 4. How the code is organised

```
content (JSON)  ->  screens  ->  components  ->  lib (storage, platform)
                       |
                    SimStage  ->  sims/*  (canvas, pure physics)
```

- **Content is data.** Every word a visitor reads is JSON under
  `src/content/en/`. `validateTopic` rejects a malformed file with a readable
  message, at build time (unit tests) and at start-up.
- **Simulations are independent of the UI.** A simulation exports a `SimDef`
  (parameters, discoveries, a `create` function). `SimStage` supplies the
  canvas, the frame loop, input and the controls. Adding a simulation means
  writing one file and registering it.
- **Platform differences are in one file.** `src/lib/platform.ts` wraps
  location, file sharing and the Android back button. Screens never call a
  Capacitor plugin directly, so the same screens run in a browser.
- **State is small and explicit.** Three persisted objects: settings, progress,
  research answers. Signals make the passport and badges update themselves.

### The simulations

| Discovery | Model | Key relation |
| --- | --- | --- |
| Lotus leaf | Wenzel and Cassie–Baxter wetting | cos θ* = r cos θ (Wenzel); cos θ* = f(cos θ + 1) − 1 (Cassie–Baxter) |
| Kites | Glider in thermals | climb = updraft − sink rate |
| Bee wing | Thin-film interference, CIE colour matching | 2nd cos θ = (m + ½)λ |
| Spore | Surface-energy launch with air drag | range ∝ drop size |
| Banyan | Jurin's law, plus transpiration pull | h = 4γ / (ρ g d) |
| Gecko | Contact splitting, directional engagement | grip ∝ contact × √n |
| Honeycomb | Wall length per unit-area cell | hexagon 1.861, square 2, triangle 2.280, circle 3.545 |
| Earthworm | Constant-volume segments, moving anchor | length × width² = constant |
| Jackfruit | Staged crush, energy balance | m g h = ∫F dx |
| Morning rays | Beer–Lambert attenuation | I = I₀ e^(−kc) |
| Spider | Electrostatic lift against weight | lift ∝ threads × field |

Each is labelled in the app as a simplified model. The numbers in the
honeycomb, capillary and thin-film models are exact; the others are scaled to
give the right behaviour, not measured values.

The iridescent ring on a completed stamp is not a designer's gradient: it is
computed from the same thin-film model as the bee-wing simulation
(`wingSweep()` in `src/sims/color.ts`).

## 5. Visual design

The palette is taken from the park: morning mist for the page, banyan shade
for text, canopy green for actions, the red laterite earth for the trail and
"you are here", tabebuia yellow for highlights, pond teal for water and links.

The Explore screen is the park in vertical section, the way a field guide
draws a habitat: sky, canopy, trunk, ground, soil. Each discovery is a
specimen seen through a hand lens, placed at the height where it lives. This
replaces the usual grid of cards with something that is itself information.

Type is Anek Latin (Ek Type, India), a variable family with sibling designs
for Kannada and Devanagari, so translations will match. Its width axis is used
on purpose: expanded for headlines, condensed where space is tight. Species
names are set in an italic serif, as botanical convention requires.

Three themes ship: Park (light, default), Park at night, and GitHub dark with
JetBrains Mono.

## 6. Accessibility

- Text can be scaled in four steps; layouts use relative units throughout.
- Contrast meets WCAG AA for body text in all three themes.
- Every simulation reports its state in a text status line that screen
  readers announce, and every pointer gesture has a button or slider
  alternative.
- "Reduce motion" (the system setting or the in-app switch) removes
  transitions and shortens animations.
- All controls are native buttons, inputs and links with visible focus.

## 7. Privacy

- No network requests. No analytics. No third-party code at run time.
- Location is read only when the visitor asks, and stored only if they attach
  it to a journal entry.
- The research toolkit is off until the visitor reads what is recorded and
  ticks two consent boxes. It never records location, journal text or photos.
  Data leaves the phone only when the visitor presses Share.
- On Android, app data is excluded from cloud backup and device transfer.

## 8. What has and has not been verified

Verified in an automated phone-sized browser: every screen renders in all
three themes; all eleven simulations respond to input and award their
discoveries; a full discovery can be completed to a stamp; journal entries
with photos persist across a restart; the research flow runs from consent to
an export whose contents are checked; location works when granted and
explains itself when refused.

Not yet verified on physical devices: camera capture through the system
camera, the native share sheet, the Android back button, and safe-area insets
on notched phones. These go through `src/lib/platform.ts` and standard
Capacitor plugins, and should be the first things tested on a real phone.

## References

- Arzt, E., Gorb, S., & Spolenak, R. (2003). From micro to nano contacts in biological attachment devices. *PNAS*, 100(19), 10603–10606.
- Brooke, J. (1996). SUS: a "quick and dirty" usability scale. In *Usability Evaluation in Industry*. Taylor & Francis.
- Cassie, A. B. D., & Baxter, S. (1944). Wettability of porous surfaces. *Transactions of the Faraday Society*, 40, 546–551.
- Falk, J. H., Storksdieck, M., & Dierking, L. D. (2007). Investigating public science interest and understanding: evidence for the importance of free-choice learning. *Public Understanding of Science*, 16(4), 455–469.
- Hake, R. R. (1998). Interactive-engagement versus traditional methods. *American Journal of Physics*, 66(1), 64–74.
- Wenzel, R. N. (1936). Resistance of solid surfaces to wetting by water. *Industrial & Engineering Chemistry*, 28(8), 988–994.
- White, R., & Gunstone, R. (1992). *Probing Understanding*. Falmer Press.
- Wyman, C., Sloan, P.-P., & Shirley, P. (2013). Simple analytic approximations to the CIE XYZ color matching functions. *Journal of Computer Graphics Techniques*, 2(2), 1–11.
