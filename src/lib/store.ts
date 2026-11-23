import { computed, effect, signal } from '@preact/signals';
import { readJSON, removeKey, writeJSON } from './persist';
import { topics } from '../content';

/* ---------- Settings ---------- */

export type ThemeChoice = 'auto' | 'park' | 'night' | 'github';
export type ThemeName = Exclude<ThemeChoice, 'auto'>;

export interface Settings {
  theme: ThemeChoice;
  /** Index into TEXT_SCALES */
  textSize: number;
  reduceMotion: boolean;
  exploreView: 'section' | 'list';
  whyDepth: 'short' | 'deep';
  welcomed: boolean;
}

export const TEXT_SCALES = [0.9, 1, 1.15, 1.3];

const SETTINGS_DEFAULT: Settings = {
  theme: 'auto',
  textSize: 1,
  reduceMotion: false,
  exploreView: 'section',
  whyDepth: 'short',
  welcomed: false,
};

export const settings = signal<Settings>({ ...SETTINGS_DEFAULT, ...readJSON<Partial<Settings>>('settings', {}) });

export function updateSettings(patch: Partial<Settings>) {
  settings.value = { ...settings.value, ...patch };
}

const systemDark = signal(typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);
if (typeof matchMedia !== 'undefined') {
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', (e) => {
    systemDark.value = e.matches;
  });
}

export const theme = computed<ThemeName>(() => {
  const choice = settings.value.theme;
  if (choice === 'auto') return systemDark.value ? 'night' : 'park';
  return choice;
});

export const reducedMotion = computed(
  () =>
    settings.value.reduceMotion ||
    (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches),
);

/* ---------- Progress ---------- */

export interface TopicProgress {
  /** When the visitor tapped "I found it" */
  found?: number;
  prediction?: { choice: string; correct: boolean; at: number };
  /** Discovery ids earned in the simulation */
  discoveries: string[];
  /** Ids of the hands-on activities marked as tried */
  tried: string[];
  quiz?: { answers: Record<string, string>; score: number; total: number; at: number };
  /** Stages opened at least once */
  stages: string[];
}

const EMPTY: TopicProgress = { discoveries: [], tried: [], stages: [] };

export const progress = signal<Record<string, TopicProgress>>(readJSON('progress', {}));

export function topicProgress(id: string): TopicProgress {
  return progress.value[id] ?? EMPTY;
}

export function patchProgress(id: string, fn: (p: TopicProgress) => TopicProgress) {
  const current = progress.value[id] ?? EMPTY;
  progress.value = { ...progress.value, [id]: fn({ ...current }) };
}

export interface StampParts {
  spot: boolean;
  play: boolean;
  try: boolean;
  quiz: boolean;
}

export function stampParts(p: TopicProgress): StampParts {
  return {
    spot: p.found != null,
    play: p.discoveries.length > 0,
    try: p.tried.length > 0,
    quiz: p.quiz != null,
  };
}

export function stampCount(p: TopicProgress): number {
  const parts = stampParts(p);
  return Number(parts.spot) + Number(parts.play) + Number(parts.try) + Number(parts.quiz);
}

/** Set by the journal module so badges can react to it. */
export const journalCount = signal(0);

export const totals = computed(() => {
  let spotted = 0;
  let discoveries = 0;
  let tried = 0;
  let quizzes = 0;
  let predictionsRight = 0;
  let predictions = 0;
  let complete = 0;
  let opened = 0;
  for (const t of topics) {
    const p = progress.value[t.id];
    if (!p) continue;
    if (p.stages.length) opened++;
    if (p.found != null) spotted++;
    discoveries += p.discoveries.length;
    tried += p.tried.length;
    if (p.quiz) quizzes++;
    if (p.prediction) predictions++;
    if (p.prediction?.correct) predictionsRight++;
    if (stampCount(p) === 4) complete++;
  }
  return { spotted, discoveries, tried, quizzes, predictions, predictionsRight, complete, opened };
});

export type BadgeId = 'first' | 'half' | 'trail' | 'hands' | 'curious' | 'notes' | 'sharp' | 'oracle';

export const badges = computed<{ id: BadgeId; earned: boolean }[]>(() => {
  const s = totals.value;
  return [
    { id: 'first', earned: s.spotted >= 1 },
    { id: 'half', earned: s.spotted >= 6 },
    { id: 'trail', earned: s.spotted >= topics.length },
    { id: 'hands', earned: s.tried >= 3 },
    { id: 'curious', earned: s.discoveries >= 10 },
    { id: 'notes', earned: journalCount.value >= 3 },
    { id: 'sharp', earned: s.quizzes >= topics.length },
    { id: 'oracle', earned: s.predictionsRight >= 5 },
  ];
});

export function resetProgress() {
  progress.value = {};
  removeKey('progress');
}

/* ---------- Toast ---------- */

export const toast = signal<{ id: number; text: string } | null>(null);
let toastSeq = 0;
let toastTimer: ReturnType<typeof setTimeout> | undefined;

export function say(text: string, ms = 2600) {
  toast.value = { id: ++toastSeq, text };
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = null;
  }, ms);
}

/* ---------- Persistence and document side effects ---------- */

const THEME_COLOR: Record<ThemeName, string> = { park: '#f3f6f1', night: '#0e1a14', github: '#0d1117' };

let githubFontLoaded = false;

export function startStoreEffects() {
  effect(() => writeJSON('settings', settings.value));
  effect(() => writeJSON('progress', progress.value));
  effect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme.value;
    root.dataset.motion = settings.value.reduceMotion ? 'reduce' : 'auto';
    root.style.setProperty('--text-scale', String(TEXT_SCALES[settings.value.textSize] ?? 1));
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[theme.value]);
    if (theme.value === 'github' && !githubFontLoaded) {
      githubFontLoaded = true;
      // Only fetched when someone picks the GitHub theme.
      void import('@fontsource-variable/jetbrains-mono/wght.css');
    }
  });
}
