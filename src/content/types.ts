/**
 * Content model. Everything a visitor reads lives in JSON under src/content/en/
 * and is checked against these types by `validateTopic` (see tests/unit/content.test.ts).
 * To change wording or add a phenomenon you edit JSON, not screens. See docs/CONTENT.md.
 */

/** Where in the park's vertical section the phenomenon lives. Drives the Explore screen. */
export type Stratum = 'sky' | 'canopy' | 'trunk' | 'ground' | 'soil';

export const STRATA: Stratum[] = ['sky', 'canopy', 'trunk', 'ground', 'soil'];

export interface Choice {
  id: string;
  text: string;
}

export interface Picture {
  /** File name inside src/assets/photos/ */
  src: string;
  alt: string;
  credit?: string;
  /** CSS object-position, e.g. "50% 30%", to keep the subject in a circular crop */
  focus?: string;
}

/** Asked before any explanation; the simulation lets the visitor test it. */
export interface Prediction {
  question: string;
  choices: Choice[];
  answer: string;
  /** Shown once a choice is locked in. Says what to try, not who was right. */
  after: string;
}

export interface QuizItem {
  id: string;
  question: string;
  choices: Choice[];
  answer: string;
  why: string;
}

export interface Experiment {
  id: string;
  title: string;
  minutes: number;
  materials: string[];
  steps: string[];
  /** What to watch for while doing it */
  notice: string;
  safety?: string[];
  picture?: Picture;
}

export interface Term {
  term: string;
  meaning: string;
}

export interface Source {
  cite: string;
  url?: string;
}

export interface Topic {
  id: string;
  order: number;
  stratum: Stratum;
  /** Two or three words, used in lists, the map and the passport */
  short: string;
  title: string;
  hook: string;
  principle: string;
  subject: { name: string; scientific?: string; kannada?: string };
  picture?: Picture;
  spot: { lookFor: string; where: string; when: string; tips: string[]; care: string };
  wonder: Prediction;
  play: { sim: string; intro: string };
  tryIt: Experiment[];
  why: { short: string[]; deep: string[]; terms: Term[] };
  connect: { lead: string; examples: { name: string; text: string }[] };
  quiz: QuizItem[];
  sources: Source[];
}

export const STAGES = ['spot', 'wonder', 'play', 'try', 'why', 'connect', 'check'] as const;
export type Stage = (typeof STAGES)[number];

function fail(id: string, msg: string): never {
  throw new Error(`Content error in topic "${id}": ${msg}`);
}

function isText(v: unknown): v is string {
  return typeof v === 'string' && v.trim().length > 0;
}

function checkChoices(id: string, where: string, choices: unknown, answer: unknown) {
  if (!Array.isArray(choices) || choices.length < 2) fail(id, `${where} needs at least two choices`);
  const ids = new Set<string>();
  for (const c of choices as Choice[]) {
    if (!isText(c?.id) || !isText(c?.text)) fail(id, `${where} has a choice without id or text`);
    if (ids.has(c.id)) fail(id, `${where} repeats choice id "${c.id}"`);
    ids.add(c.id);
  }
  if (!isText(answer) || !ids.has(answer)) fail(id, `${where} answer "${String(answer)}" is not one of its choices`);
}

/** Throws a readable error if a topic file is malformed; returns it typed if it is fine. */
export function validateTopic(raw: unknown): Topic {
  const t = raw as Topic;
  const id = isText(t?.id) ? t.id : '(missing id)';
  if (!isText(t?.id) || !/^[a-z][a-z0-9-]*$/.test(t.id)) fail(id, 'id must be lowercase letters, digits or hyphens');
  if (typeof t.order !== 'number') fail(id, 'order must be a number');
  if (!STRATA.includes(t.stratum)) fail(id, `stratum must be one of ${STRATA.join(', ')}`);
  for (const key of ['short', 'title', 'hook', 'principle'] as const) {
    if (!isText(t[key])) fail(id, `${key} is missing`);
  }
  if (!isText(t.subject?.name)) fail(id, 'subject.name is missing');
  if (t.picture && (!isText(t.picture.src) || !isText(t.picture.alt))) fail(id, 'picture needs src and alt');
  for (const key of ['lookFor', 'where', 'when', 'care'] as const) {
    if (!isText(t.spot?.[key])) fail(id, `spot.${key} is missing`);
  }
  if (!Array.isArray(t.spot.tips)) fail(id, 'spot.tips must be a list');
  if (!isText(t.wonder?.question) || !isText(t.wonder?.after)) fail(id, 'wonder needs question and after');
  checkChoices(id, 'wonder', t.wonder.choices, t.wonder.answer);
  if (!isText(t.play?.sim) || !isText(t.play?.intro)) fail(id, 'play needs sim and intro');
  if (!Array.isArray(t.tryIt) || t.tryIt.length === 0) fail(id, 'tryIt needs at least one activity');
  for (const e of t.tryIt) {
    if (!isText(e.id) || !isText(e.title) || !isText(e.notice)) fail(id, 'each activity needs id, title and notice');
    if (!Array.isArray(e.materials) || !Array.isArray(e.steps) || e.steps.length === 0) {
      fail(id, `activity "${e.id}" needs materials and steps`);
    }
  }
  if (!t.why?.short?.length || !t.why?.deep?.length) fail(id, 'why needs short and deep paragraphs');
  if (!Array.isArray(t.why.terms)) fail(id, 'why.terms must be a list');
  if (!isText(t.connect?.lead) || !Array.isArray(t.connect.examples)) fail(id, 'connect needs lead and examples');
  if (!Array.isArray(t.quiz) || t.quiz.length === 0) fail(id, 'quiz needs at least one question');
  const quizIds = new Set<string>();
  for (const q of t.quiz) {
    if (!isText(q.id) || !isText(q.question) || !isText(q.why)) fail(id, 'each quiz item needs id, question and why');
    if (quizIds.has(q.id)) fail(id, `quiz repeats id "${q.id}"`);
    quizIds.add(q.id);
    checkChoices(id, `quiz "${q.id}"`, q.choices, q.answer);
  }
  // May be empty: the screen always adds a line crediting the source study.
  if (!Array.isArray(t.sources)) fail(id, 'sources must be a list');
  for (const s of t.sources) if (!isText(s?.cite)) fail(id, 'each source needs a cite');
  return t;
}
