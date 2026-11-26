# Content review notes

The science in this app is adapted from *Science in Nature: Research,
Experimentation, and Documentation of Science in Cubbon Park* (Christina
Shalom R, 2026). "Adapted" means three things happened to it:

1. It was reworded for a phone screen and for a reader with no science
   background.
2. Material the study does not contain was added: predictions, quizzes,
   simulations, identification tips, safety lines and technology examples.
3. In a few places the app says something different from the study.

This file lists every instance of 2 and 3, so that the study's author, her
mentor and the naturalists of The Naturalist School can check them before the
app reaches the public. Nothing here has been reviewed by them yet.

All of this text lives in `src/content/en/topics/*.json` and is edited there
(see [CONTENT.md](CONTENT.md)).

## 1. Where the app departs from the study

These three matter most. Each changes a claim a visitor could repeat.

### 1.1 The Mysore day gecko and sticky toes

| | |
| --- | --- |
| **Study** | Section 3.2.6 is titled "Gecko's grip: Mysore Day Gecko (*Cnemaspis mysoriensis*)" and explains adhesion by setae, spatulae and van der Waals forces. |
| **App** | Keeps the whole explanation, but attributes it to "wall-climbing geckos" such as house geckos. A closing note says the Mysore day gecko belongs to a group described as having slim, clawed toes with no wide pads. A Spot tip invites the visitor to compare its toes with a house gecko's. |
| **Why** | *Cnemaspis* is characterised by slender, clawed digits that are rarely dilated; the expanded adhesive pads the explanation describes belong to other geckos. Telling visitors that the animal in front of them sticks by van der Waals forces would probably be wrong. |
| **To check** | Ask a herpetologist or TNS to confirm that *C. mysoriensis* has no functional adhesive pads, and whether the foam-comb demonstration should be introduced with a house gecko (*Hemidactylus*). |
| **Sources** | Giri, Agarwal & Bauer (2009), the redescription of the species. For which gecko lineages have pads at all: Gamble et al. (2012), *PLoS ONE* 7(6): e39429. |

### 1.2 What colours a carpenter bee's wing

| | |
| --- | --- |
| **Study** | Section 3.2.3 shows the carpenter bee, then explains structural colour through soap films and through butterfly wing scales (Stavenga, 2023). It does not say how the bee's own wing produces colour. |
| **App** | Keeps the soap film and the butterfly scale, and adds one sentence: in carpenter bees the dark wing contains thin, melanin-rich layers that reflect light this way, citing Stavenga, Kats & Leertouwer (2023). |
| **Why** | A visitor looking at a bee is owed a statement about the bee. The cited paper studies *Xylocopa latipes*; the bee photographed in the park is *X. tenuiscapa*, and the app says the study was on "a close relative". |
| **To check** | Whether the mentor is content to extend the *X. latipes* result to *X. tenuiscapa* in a sentence, or prefers "probably". |

### 1.3 Which spiders balloon

| | |
| --- | --- |
| **Study** | Section 3.2.11, "Flight of two-tailed spiders", shows *Hersilia* and explains ballooning by charged silk in the atmospheric electric field (AskNature). |
| **App** | Keeps the explanation and adds that ballooning is for the very small: mostly spiderlings and spiders a few millimetres long. The two-tailed spider on the trunk is presented as "the park resident that introduces its small, airborne relatives". Adds Morley & Robert (2018), the experiment showing that an electric field alone can trigger and sustain lift-off. |
| **Why** | A visitor could otherwise leave believing that the large spider on the trunk flies. The app does not claim to know whether young *Hersilia* balloon. |
| **To check** | With TNS: is ballooning recorded for *Hersilia* spiderlings? If so the sentence can be made specific. |

## 2. Slips in the study that the app corrects

| Where | Study | App |
| --- | --- | --- |
| 3.2.9.3 Jackfruit | "…protect the **eggs** better." | The experiment uses tomatoes throughout. |
| 3.2.9.3 Jackfruit | "The middle layer is compressed last, and then the spiky outer layer and hollow layer." The order is unclear. | The order reported in the abstract of Lazarus et al. (2023): the tubes deform first, then the thorny exterior, and last the layer between them. The text and the simulation both follow it. |
| 3.2.3.2.2 Nail polish | Lists black paper under materials, then says to lay *white* paper on the film. | "A piece of paper (colours show best on black)." |
| 3.2.3.2.3 Hair and laser | "This would break the light beam… This is called as interference." | Light bends around both sides of the hair (diffraction), the two parts overlap, and bright and dark bands appear (interference). |
| 3.2.10 Title | "Evaporation of the morning dew" | "Seeing a beam of light". The section is about scattering by mist; evaporation is why the beams fade. |
| 3.2.10.2 Tyndall | "In a dark room…" for a park demonstration | Kept as a home activity; the app does not suggest it can be done in daylight. |
| Reference 23 | URL ends in `?utm_source=chatgpt.com` | Tracking parameter removed. |
| 3.2.2 Kites | "a kite or eagle" | The Spot screen describes the black kite (*Milvus migrans*). **TNS to confirm** that this is the species the walk points out. |

## 3. What the app adds, by discovery

Every prediction question ("Predict"), every quiz, and all simulation text
was written for the app. Beyond those:

| Discovery | Added | Basis |
| --- | --- | --- |
| Lotus | Lotus versus water-lily tip; "use a fallen leaf or nasturtium" | General botany; the study lists nasturtium among its test leaves |
| Kite | "From mid-morning on sunny days"; counting seconds between wingbeats; lift also described as the wing turning air downward; gliders | Thermals need heated ground; standard aerodynamics. The Bernoulli account and the three flight styles are the study's |
| Bee | Identification, nesting in dead wood, "females can sting when handled"; lens coatings, banknote ink | General natural history; standard optics |
| Fungus | "The launching drop condenses out of moist air, so the catapult only works when it is humid"; "the shot is just enough to clear the wall"; jumping droplets, lab-on-a-chip | The standard account of ballistospory. **Check the wording against Money (2015)**, the study's own source |
| Banyan | "Top leaves can be 20 metres up"; capillary rise in vessel-sized tubes is "a metre or so at most"; chromatography named; test strips, wicks | Jurin's law, h = 4γ/(ρgd); see the simulation notes below |
| Gecko | Tail-dropping warning; gecko tape, climbing robots | General |
| Honeycomb | **The whole "Try it" activity** (coins on a table). The study has no demonstration for this topic | Circle packing: six equal circles fit around one |
| Honeycomb | Combs "of rock bees" under high branches; "wax is costly for bees"; only three regular polygons tile the plane; catalytic converters, aircraft floors | General. **TNS to confirm** the rock bee (*Apis dorsata*) as the species to name |
| Earthworm | Worm casts as the sign to look for; bristles that anchor the fat segments; "peristalsis"; soft robots, hydraulics, the tongue | General zoology |
| Jackfruit | Kannada name *halasu*; "summer and into the rains"; helmets, crumple zones | General |
| Mist | "You never see a beam itself, only light scattered towards you"; smoke alarms, turbidity meters, stage haze | Standard optics |
| Spider | "The tails are spinnerets"; "not dangerous to people"; photocopiers, electrostatic filters, spray painting | General |
| All | "When" and "Where" hints on every Spot screen; a "care" line for each organism; safety lines on experiments with lasers, blades, balloons and nail polish | Written for the app. **A naturalist should read every Spot screen** |

One physics caveat worth a sentence in the dissertation: mist droplets are
micrometres across, far larger than the 5 to 200 nanometre colloid particles
of the soap demonstration. Both scatter light and both make a beam visible,
which is the point the app makes, but the detailed scattering physics differs.

## 4. The simulations are models, not measurements

Each simulation is built on a real relationship, simplified until it runs
at 60 frames a second and can be read by a ten-year-old. Every simulation
screen carries the line "This is a simplified model. It shows the idea, not
exact numbers." The models, so an examiner can judge them:

| Simulation | Relationship used | Invented or tuned |
| --- | --- | --- |
| Lotus leaf | Wenzel, cos θ* = r·cos θ; Cassie–Baxter, cos θ* = f(cos θ + 1) − 1; the drop rides on trapped air only when cos θ < (f − 1)/(r − f) | How one "bumps" slider maps to r and f; roll-off angles; dust pick-up |
| Kite | A bird climbs when the updraft exceeds its sink rate | Thermal shape and strength (5.5 m/s at the core in full sun); sink rates 0.9 and 1.2 m/s; the energy bar |
| Bee wing and bubble | Airy formula for the reflectance of one thin film, summed over the spectrum with the CIE colour-matching functions (Wyman, Sloan & Shirley approximation) | The wing is drawn as a **single** chitin film (n = 1.56) whose thickness varies across it. The real wing is a multilayer |
| Spore launch | Energy released on merging scales with drop area, so launch speed scales with drop size; drag stops the spore within a distance proportional to that speed | The "just right" window (16% to 90% of the pore width) |
| Xylem | Jurin's law with γ = 0.0728 N/m. A 0.02 mm tube lifts water about 1.5 m, against a 20 m tree | The "sun" switch shows transpiration pull as an on/off effect, with no numbers |
| Gecko toe | Grip grows with the fraction of hairs engaged, and with the square root of the number of tips per hair (contact splitting: Arzt, Gorb & Spolenak, 2003) | The scale that turns this into "times body weight" |
| Honeycomb | Exact geometry: wall per unit-area cell is 1.861 (hexagon), 2.000 (square), 2.280 (triangle), 3.545 (circle, walls not shared) | Nothing |
| Earthworm | Each ring keeps its volume, so width falls as 1/√length; the fattest ring anchors | Ring count, squeeze speed, the 6 cm distance to the leaf |
| Jackfruit box | Energy balance: drop energy m·g·h is spent crushing three stages in turn (tubes, cones, pad); peak force decides the tomato's fate | **All numbers**: stage forces and strokes, the 60 N bruise and 140 N burst thresholds. They were chosen so that the layered box protects at 1 m and the random box does not, which is the study's prediction, not a measured result |
| Tyndall beaker | Beer–Lambert attenuation: scattered light is lost from the beam | The scattering strength of one "drop of soap" |
| Spider | Lift proportional to number of threads × field strength | The scale: about 20 threads lift off near 2.5 kV/m. The fair-weather field is roughly 0.1 kV/m; fields of kilovolts per metre occur near pointed objects and under charged clouds (Morley & Robert, 2018) |

The exported functions behind each model are unit-tested in
`tests/unit/models.test.ts`.

## 5. For the naturalists

- Read the eleven Spot screens for identification, season and behaviour.
- Confirm the three species points above: black kite, rock bee, and the
  gecko's toes.
- The eleven trail positions on the map are **placeholders**. They are drawn
  as dashed "look around here" circles until someone records the real stops
  with the curator tool (*More > About and credits > Curator tools*).
- The app says the walk has spotted the Mysore day gecko "at the banyan
  stop", and that the lotus demonstration happens at the pond in the museum
  grounds beside the aircraft. Both come from photographs in the study.
- The carpenter bee photograph shows the bee resting on someone's fingers,
  while the app tells visitors never to catch or hold one. A caption from
  the photographer explaining the circumstances would settle that.
- Tell us what else a visitor should be warned about at each stop.

## 6. For the research instruments

The eleven knowledge-test items, and the five "experience" statements, were
written for the app (`src/content/en/evaluation.json`). They have not been
piloted. See [EVALUATION.md](EVALUATION.md).

## References the app adds to the study's list

- Arzt, E., Gorb, S., & Spolenak, R. (2003). From micro to nano contacts in biological attachment devices. *Proceedings of the National Academy of Sciences*, 100(19), 10603–10606.
- Gamble, T., Greenbaum, E., Jackman, T. R., Russell, A. P., & Bauer, A. M. (2012). Repeated origin and loss of adhesive toepads in geckos. *PLoS ONE*, 7(6), e39429.
- Giri, V. B., Agarwal, I., & Bauer, A. M. (2009). Designation of a neotype for *Cnemaspis mysoriensis* (Jerdon 1853), with a redescription and notes on its distribution and habitat. *Russian Journal of Herpetology*, 16(4), 256–264.
- Morley, E. L., & Robert, D. (2018). Electric fields elicit ballooning in spiders. *Current Biology*, 28(14), 2324–2330.
- Stavenga, D. G., Kats, K., & Leertouwer, H. L. (2023). Polarized iridescence of the tropical carpenter bee, *Xylocopa latipes*. *Journal of Comparative Physiology A* (online November 2022). https://doi.org/10.1007/s00359-022-01592-9
- Wyman, C., Sloan, P.-P., & Shirley, P. (2013). Simple analytic approximations to the CIE XYZ color matching functions. *Journal of Computer Graphics Techniques*, 2(2), 1–11.

Check each of these against the publisher's page before citing it in the
dissertation; the app shows only the ones attached to a discovery.
