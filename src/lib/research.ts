import { signal } from '@preact/signals';
import { strToU8, zipSync } from 'fflate';
import { readJSON, removeKey, uid, writeJSON } from './persist';
import { dbAdd, dbAll, dbClear } from './db';
import { evaluation, topics, type KnowledgeItem } from '../content';
import { journalCount, progress, type TopicProgress } from './store';

/**
 * Evaluation toolkit. Nothing here runs unless the visitor has joined the study
 * on the Research screen. Data stays on the device until they press Share.
 * See docs/EVALUATION.md for the instruments and the exported columns.
 */

export interface TestResult {
  answers: Record<string, string>;
  score: number;
  total: number;
  at: number;
}

export interface Profile {
  age?: string;
  visits?: string;
  walked?: string;
}

export interface ResearchState {
  enrolled: boolean;
  code: string;
  joinedAt?: number;
  profile?: Profile;
  profileAt?: number;
  pre?: TestResult;
  post?: TestResult;
  sus?: Record<string, number>;
  experience?: Record<string, number>;
  comment?: string;
  feedbackAt?: number;
  sharedAt?: number;
}

const NOT_ENROLLED: ResearchState = { enrolled: false, code: '' };

export const research = signal<ResearchState>(readJSON('research', NOT_ENROLLED));
export const eventCount = signal(0);

function commit(next: ResearchState) {
  research.value = next;
  writeJSON('research', next);
}

export function joinStudy() {
  commit({ enrolled: true, code: uid(6), joinedAt: Date.now() });
  logEvent('join');
}

export function saveProfile(profile: Profile) {
  commit({ ...research.value, profile, profileAt: Date.now() });
  logEvent('profile_saved');
}

export function saveTest(which: 'pre' | 'post', answers: Record<string, string>) {
  const { score, total } = scoreTest(answers);
  commit({ ...research.value, [which]: { answers, score, total, at: Date.now() } });
  logEvent('test_saved', { value: which, score });
}

export function saveFeedback(sus: Record<string, number>, experience: Record<string, number>, comment: string) {
  commit({ ...research.value, sus, experience, comment: comment.trim(), feedbackAt: Date.now() });
  logEvent('feedback_saved');
}

export async function withdraw() {
  await dbClear('events');
  eventCount.value = 0;
  removeKey('research');
  research.value = NOT_ENROLLED;
}

/* ---------- Usage log ---------- */

export interface LogEvent {
  t: number;
  type: string;
  topic?: string;
  stage?: string;
  sim?: string;
  item?: string;
  choice?: string;
  correct?: boolean;
  value?: string | number;
  score?: number;
  seconds?: number;
  path?: string;
}

/** Records one action. Does nothing unless the visitor has joined the study. Never records location or journal content. */
export function logEvent(type: string, data: Omit<LogEvent, 't' | 'type'> = {}) {
  // peek(): logging is called from inside effects and must never subscribe them to these signals.
  if (!research.peek().enrolled) return;
  eventCount.value = eventCount.peek() + 1;
  void dbAdd('events', { t: Date.now(), type, ...data }).catch(() => undefined);
}

export async function loadEventCount() {
  if (!research.value.enrolled) return;
  eventCount.value = (await dbAll<LogEvent>('events')).length;
}

/* ---------- Scoring ---------- */

export function scoreTest(answers: Record<string, string>, items: KnowledgeItem[] = evaluation.knowledge) {
  let score = 0;
  for (const item of items) if (answers[item.id] === item.answer) score++;
  return { score, total: items.length };
}

/**
 * System Usability Scale (Brooke, 1996). Answers are 1..5. Odd items score (x - 1),
 * even items score (5 - x); the sum is multiplied by 2.5 to give 0..100.
 * Returns null unless all ten items are answered.
 */
export function susScore(answers: Record<string, number> | undefined): number | null {
  if (!answers) return null;
  let sum = 0;
  for (let i = 0; i < evaluation.sus.length; i++) {
    const x = answers[evaluation.sus[i]!.id];
    if (typeof x !== 'number' || x < 1 || x > 5) return null;
    sum += i % 2 === 0 ? x - 1 : 5 - x;
  }
  return sum * 2.5;
}

/** Hake's normalised gain: the share of the possible improvement that was achieved. */
export function normalisedGain(pre: number, post: number, total: number): number | null {
  if (pre >= total) return null;
  return (post - pre) / (total - pre);
}

/* ---------- Export ---------- */

function cell(v: unknown): string {
  if (v == null) return '';
  const s = typeof v === 'string' ? v : typeof v === 'object' ? JSON.stringify(v) : String(v);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** RFC 4180 CSV. Columns are the union of keys, in first-seen order, unless given. */
export function toCSV(rows: Record<string, unknown>[], columns?: string[]): string {
  const cols = columns ?? [...rows.reduce((set, r) => (Object.keys(r).forEach((k) => set.add(k)), set), new Set<string>())];
  const lines = [cols.map(cell).join(',')];
  for (const row of rows) lines.push(cols.map((c) => cell(row[c])).join(','));
  return lines.join('\r\n') + '\r\n';
}

const iso = (ms: number | undefined) => (ms ? new Date(ms).toISOString() : '');
const round = (n: number | null, digits = 3) => (n == null ? '' : Number(n.toFixed(digits)));

/** One row per participant: the main file for analysis. Pure, so it can be unit-tested. */
export function summaryRow(
  state: ResearchState,
  prog: Record<string, TopicProgress>,
  events: LogEvent[],
  journalEntries: number,
  appVersion: string,
): Record<string, unknown> {
  const row: Record<string, unknown> = {
    participant: state.code,
    app_version: appVersion,
    joined_at: iso(state.joinedAt),
    exported_at: new Date().toISOString(),
    age_group: state.profile?.age ?? '',
    park_visits: state.profile?.visits ?? '',
    joined_walk: state.profile?.walked ?? '',
  };

  const total = evaluation.knowledge.length;
  row.pre_score = state.pre?.score ?? '';
  row.post_score = state.post?.score ?? '';
  row.test_total = total;
  row.gain = state.pre && state.post ? state.post.score - state.pre.score : '';
  row.normalised_gain = state.pre && state.post ? round(normalisedGain(state.pre.score, state.post.score, total)) : '';
  row.pre_at = iso(state.pre?.at);
  row.post_at = iso(state.post?.at);
  for (const item of evaluation.knowledge) {
    row[`pre_${item.id}`] = state.pre?.answers[item.id] ?? '';
    row[`post_${item.id}`] = state.post?.answers[item.id] ?? '';
  }

  for (const item of evaluation.sus) row[item.id] = state.sus?.[item.id] ?? '';
  row.sus_score = susScore(state.sus) ?? '';
  for (const item of evaluation.experience) row[item.id] = state.experience?.[item.id] ?? '';
  row.comment = state.comment ?? '';

  let opened = 0;
  let found = 0;
  let predictions = 0;
  let predictionsRight = 0;
  let discoveries = 0;
  let tried = 0;
  let quizzes = 0;
  let quizScore = 0;
  let quizTotal = 0;
  for (const t of topics) {
    const p = prog[t.id];
    if (!p) continue;
    if (p.stages.length) opened++;
    if (p.found != null) found++;
    if (p.prediction) predictions++;
    if (p.prediction?.correct) predictionsRight++;
    discoveries += p.discoveries.length;
    tried += p.tried.length;
    if (p.quiz) {
      quizzes++;
      quizScore += p.quiz.score;
      quizTotal += p.quiz.total;
    }
  }
  row.topics_opened = opened;
  row.topics_found = found;
  row.predictions_made = predictions;
  row.predictions_correct = predictionsRight;
  row.sim_discoveries = discoveries;
  row.activities_tried = tried;
  row.quizzes_done = quizzes;
  row.quiz_correct = quizScore;
  row.quiz_questions = quizTotal;
  row.journal_entries = journalEntries;

  row.sessions = events.filter((e) => e.type === 'session_start').length;
  row.active_seconds = Math.round(events.reduce((s, e) => s + (e.type === 'session_end' ? (e.seconds ?? 0) : 0), 0));
  row.sim_seconds = Math.round(events.reduce((s, e) => s + (e.type === 'sim_close' ? (e.seconds ?? 0) : 0), 0));
  row.events = events.length;
  return row;
}

const EVENT_COLUMNS = ['participant', 'time', 't_ms', 'type', 'topic', 'stage', 'sim', 'item', 'choice', 'correct', 'value', 'score', 'seconds', 'path'];

export async function buildExport(appVersion: string): Promise<{ name: string; blob: Blob }> {
  const state = research.value;
  const events = (await dbAll<LogEvent>('events')).sort((a, b) => a.t - b.t);
  const summary = summaryRow(state, progress.value, events, journalCount.value, appVersion);
  const eventRows = events.map((e) => ({ participant: state.code, time: iso(e.t), t_ms: e.t, ...e }));
  const files = {
    'summary.csv': strToU8(toCSV([summary])),
    'events.csv': strToU8(toCSV(eventRows, EVENT_COLUMNS)),
    'data.json': strToU8(
      JSON.stringify({ format: 'science-in-cubbon-park/research/1', appVersion, state, progress: progress.value, events }, null, 2),
    ),
    'README.txt': strToU8(
      [
        'Science in Cubbon Park: research export',
        `Participant ${state.code}`,
        '',
        'summary.csv  one row for this participant: questionnaire answers, scores and usage totals',
        'events.csv   one row per recorded action, in time order',
        'data.json    everything above in one lossless file',
        '',
        'No name, contact detail, location, journal text or photograph is included.',
        'Combine many exports into one table with: node scripts/merge-exports.mjs <folder of zips>',
        '',
      ].join('\r\n'),
    ),
  };
  const zipped = zipSync(files, { level: 6 });
  commit({ ...state, sharedAt: Date.now() });
  return {
    name: `cubbon-science-${state.code}.zip`,
    blob: new Blob([zipped as BlobPart], { type: 'application/zip' }),
  };
}
