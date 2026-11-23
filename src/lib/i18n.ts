import en from '../content/en/ui.json';

/**
 * Every string on screen comes from src/content/<locale>/ui.json, so wording can be
 * reviewed and translated without touching the screens. Keys are type-checked:
 * `t('map.locate')` fails to compile if the key is missing.
 *
 * To add a language: copy src/content/en/ to src/content/<code>/, translate it,
 * register it in `dictionaries` below and in src/content/index.ts.
 */
type Dict = typeof en;

type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends readonly unknown[]
      ? never
      : Leaves<T[K], `${P}${K}.`>;
}[keyof T & string];

type Lists<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends readonly string[]
    ? `${P}${K}`
    : T[K] extends string
      ? never
      : Lists<T[K], `${P}${K}.`>;
}[keyof T & string];

export type UiKey = Leaves<Dict>;
export type UiListKey = Lists<Dict>;

const dictionaries: Record<string, Dict> = { en };
let active: Dict = en;

export function setLocale(code: string) {
  active = dictionaries[code] ?? en;
}

function lookup(key: string): unknown {
  let node: unknown = active;
  for (const part of key.split('.')) {
    if (node == null || typeof node !== 'object') return undefined;
    node = (node as Record<string, unknown>)[part];
  }
  return node;
}

export function t(key: UiKey, vars?: Record<string, string | number>): string {
  const value = lookup(key);
  if (typeof value !== 'string') return key;
  if (!vars) return value;
  return value.replace(/\{(\w+)\}/g, (_, name: string) => (name in vars ? String(vars[name]) : `{${name}}`));
}

export function tList(key: UiListKey): string[] {
  const value = lookup(key);
  return Array.isArray(value) ? (value as string[]) : [];
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const dayFmt = new Intl.DateTimeFormat('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit' });

export const formatDate = (ms: number) => dateFmt.format(new Date(ms));
export const formatDay = (d: Date) => dayFmt.format(d);
export const formatTime = (ms: number) => timeFmt.format(new Date(ms));
