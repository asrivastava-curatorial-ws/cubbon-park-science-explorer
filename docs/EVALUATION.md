# The evaluation toolkit

The app can collect the data a study of it needs, with the participant's
consent, without a server. This document describes what it asks, what it
records, what the exported files contain and how to analyse them.

## Design in one paragraph

Research mode is off by default. A participant opens *More > Take part in
research*, reads what is and is not recorded, ticks two boxes and joins. The
app gives them a random six-character code. They answer a knowledge test,
explore the app, answer the same test again, and rate the app. Everything
stays on the phone until they press *Share my data file*, which hands a zip
to the system share sheet (WhatsApp, email, Bluetooth, Files) or downloads it
in a browser. They can leave the study at any time, which deletes the
research data from the phone.

## Before you collect data

The toolkit does the mechanics. The study design is yours. Check these with
your mentor first:

- **Ethics and consent.** The consent text is in `src/content/en/ui.json`
  under `research`. Reword it to match your institution's requirements. The
  age line reads "I am 18 or older, or my parent or guardian is with me and
  agrees"; a study involving children may need signed parental consent that
  an app checkbox cannot replace.
- **The instruments.** The knowledge items and experience statements in
  `src/content/en/evaluation.json` are drafts. Pilot them, and fix them before
  the first real participant: changing an item's `id` starts a new column.
- **Guessing.** Each knowledge item has four options plus "I don't know",
  which is scored as incorrect and recorded as `dont-know`, so you can tell a
  guess from an honest blank.
- **Same items before and after.** Simple and standard, but participants may
  remember the questions. Option order is shuffled differently in the two
  sittings to reduce this.

## What a participant does

| Step | Content | When available |
| --- | --- | --- |
| About you | Age group, how often they visit, whether they have joined the walk. All optional | Any time |
| Before you explore | 11 knowledge items, one per discovery | At once; cannot be retaken |
| Explore the app | Free use | |
| After you explore | The same 11 items | After the first test and after opening 3 discoveries (`minTopicsBeforePost`) |
| Your experience | SUS (10 items), 5 experience statements, optional comment | After the second test |
| Share your data | One zip file | Any time |

## What is recorded

| Recorded | Never recorded |
| --- | --- |
| Questionnaire answers | Name, phone number, any account or device identifier |
| Which screens, steps and simulations were opened, with timestamps | Location |
| Time spent in each simulation and number of touches | Journal notes or photos |
| Predictions, quiz answers, discoveries found | Anything before the participant joins |

Event types in the log: `join`, `session_start`, `session_end` (with
`seconds`), `view` (with `path`), `stage` (topic and step), `sim_open`,
`sim_close` (with `seconds` and touch count in `value`), `discover`, `predict`,
`quiz_answer`, `quiz_done`, `found`, `tried`, `journal_add`, `map_locate`,
`why_depth`, `profile_saved`, `test_saved`, `feedback_saved`.

## The export

`cubbon-science-<CODE>.zip` contains:

| File | Contents |
| --- | --- |
| `summary.csv` | One row for this participant. The main analysis file |
| `events.csv` | One row per recorded action, in time order |
| `data.json` | Everything, losslessly |
| `README.txt` | A short description |

CSV files are UTF-8, comma-separated, RFC 4180 quoting, no byte-order mark.

`events.csv` has the columns `participant`, `time` (ISO 8601 UTC), `t_ms`
(the same instant in milliseconds), `type`, and then whichever of `topic`,
`stage`, `sim`, `item`, `choice`, `correct`, `value`, `score`, `seconds` and
`path` apply to that type of event.

### Columns of `summary.csv`

| Column | Meaning |
| --- | --- |
| `participant` | Random code |
| `app_version`, `joined_at`, `exported_at` | Bookkeeping, ISO 8601 UTC |
| `age_group`, `park_visits`, `joined_walk` | Optional profile answers |
| `pre_score`, `post_score`, `test_total` | Knowledge test, items correct out of 11 |
| `gain` | `post_score − pre_score` |
| `normalised_gain` | `(post − pre) / (total − pre)`; blank if `pre` was already full marks |
| `pre_at`, `post_at` | When each test was completed |
| `pre_<item>`, `post_<item>` | Option chosen for each item (`a`–`d` or `dont-know`) |
| `sus1` … `sus10` | Raw SUS answers, 1 (strongly disagree) to 5 (strongly agree) |
| `sus_score` | 0–100; blank unless all ten are answered |
| `exp-*` | Experience statements, 1–5 |
| `comment` | Free text |
| `topics_opened`, `topics_found` | Discoveries opened; discoveries marked "I found it" |
| `predictions_made`, `predictions_correct` | |
| `sim_discoveries` | "Things to find out" earned, out of 33 |
| `activities_tried`, `quizzes_done`, `quiz_correct`, `quiz_questions` | |
| `journal_entries` | Count only |
| `sessions`, `active_seconds`, `sim_seconds`, `events` | Usage totals from the log |

### Scoring

- **SUS** (Brooke, 1996): odd-numbered items score `answer − 1`, even-numbered
  items score `5 − answer`; the sum is multiplied by 2.5. A score of 68 is the
  commonly quoted average. Report the mean and spread across participants; a
  single participant's score means little.
- **Normalised gain** (Hake, 1998): the fraction of the possible improvement
  that was achieved. It compensates for participants who start high.

## Combining participants

Put every zip you receive in one folder:

```bash
node scripts/merge-exports.mjs ~/study/exports ~/study
```

This writes `merged-summary.csv` (one row per participant) and
`merged-events.csv`. Open them in LibreOffice Calc, R or pandas:

```python
import pandas as pd
df = pd.read_csv("merged-summary.csv")
print(df[["pre_score", "post_score", "normalised_gain", "sus_score"]].describe())
```

```r
df <- read.csv("merged-summary.csv")
t.test(df$post_score, df$pre_score, paired = TRUE)
```

With a small sample a Wilcoxon signed-rank test
(`wilcox.test(..., paired = TRUE)`) is the safer choice.

## Running sessions on one shared phone

Hand the phone over at *More > Take part in research*. When the participant
has finished, press *Share my data file* and send it to yourself, then
*Finish and reset for the next participant* (under "For the researcher").
That clears the research data, progress and journal so the next person
starts clean.

## Changing the instruments

Edit `src/content/en/evaluation.json`:

- `knowledge`: `id`, `topic`, `question`, four `choices`, `answer`.
- `sus`: leave as is if you want a standard, comparable SUS score.
- `experience`: any number of agree/disagree statements.
- `minTopicsBeforePost`: how many discoveries must be opened before the
  second test unlocks.

`npm run check` verifies that every answer is one of its choices and that
there is one knowledge item per discovery.

## References

- Brooke, J. (1996). SUS: a "quick and dirty" usability scale. In *Usability Evaluation in Industry*. Taylor & Francis.
- Hake, R. R. (1998). Interactive-engagement versus traditional methods: a six-thousand-student survey of mechanics test data for introductory physics courses. *American Journal of Physics*, 66(1), 64–74.
