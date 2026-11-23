import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import type { Stage, Topic } from '../content/types';
import { photoUrl } from '../content';
import { back } from '../lib/router';
import { onBack } from '../lib/platform';
import { stampParts, toast, topicProgress, type StampParts } from '../lib/store';
import { t } from '../lib/i18n';
import { Icon, type IconName } from './Icon';

export const STAGE_ICON: Record<Stage, IconName> = {
  spot: 'spot',
  wonder: 'wonder',
  play: 'play',
  try: 'try',
  why: 'why',
  connect: 'connect',
  check: 'check_list',
};

/* ---------- Top bar ---------- */

export function TopBar({ title, parent, right }: { title: string; parent?: string; right?: ComponentChildren }) {
  return (
    <header class="topbar">
      {parent !== undefined ? (
        <button class="iconbtn" onClick={() => back(parent)} aria-label={t('common.back')}>
          <Icon name="back" />
        </button>
      ) : (
        <span class="topbar__gap" />
      )}
      <h1 class="topbar__title">{title}</h1>
      <div class="topbar__right">{right}</div>
    </header>
  );
}

/* ---------- Segmented control ---------- */

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div class="seg" role="group" aria-label={label} style={`--seg-count:${options.length}`}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          class={value === o.value ? 'seg__item seg__item--on' : 'seg__item'}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ label, help, on, onChange }: { label: string; help?: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" class={on ? 'switch switch--row switch--on' : 'switch switch--row'} role="switch" aria-checked={on} onClick={() => onChange(!on)}>
      <span class="switch__text">
        <span>{label}</span>
        {help && <small>{help}</small>}
      </span>
      <span class="switch__track" aria-hidden="true">
        <span class="switch__thumb" />
      </span>
    </button>
  );
}

/* ---------- Bottom sheet ---------- */

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ComponentChildren }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const off = onBack(() => {
      onClose();
      return true;
    });
    const key = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', key);
    ref.current?.focus();
    return () => {
      off();
      window.removeEventListener('keydown', key);
    };
  }, []);
  return (
    <div class="sheet-wrap">
      <div class="sheet-scrim" onClick={onClose} />
      <div class="sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div class="sheet__grip" aria-hidden="true" />
        {children}
      </div>
    </div>
  );
}

/* ---------- Confirm ---------- */

const confirmState = signal<{ text: string; action: string; resolve: (ok: boolean) => void } | null>(null);

/** Ask before doing something that cannot be undone. Resolves true if the visitor agrees. */
export function confirmAction(text: string, action: string): Promise<boolean> {
  return new Promise((resolve) => {
    confirmState.value = { text, action, resolve };
  });
}

export function ConfirmHost() {
  const state = confirmState.value;
  if (!state) return null;
  const answer = (ok: boolean) => {
    confirmState.value = null;
    state.resolve(ok);
  };
  return (
    <Sheet title={state.text} onClose={() => answer(false)}>
      <p class="sheet__text">{state.text}</p>
      <div class="sheet__actions">
        <button class="btn btn--danger" onClick={() => answer(true)}>
          {state.action}
        </button>
        <button class="btn" onClick={() => answer(false)}>
          {t('common.cancel')}
        </button>
      </div>
    </Sheet>
  );
}

/* ---------- Toast ---------- */

export function Toast() {
  const current = toast.value;
  return (
    <div class="toast-zone" role="status" aria-live="polite">
      {current && (
        <div class="toast" key={current.id}>
          {current.text}
        </div>
      )}
    </div>
  );
}

/* ---------- Sketches for the discoveries that have no photograph yet ---------- */

function Sketch({ id }: { id: string }) {
  if (id === 'kite') {
    return (
      <svg viewBox="0 0 100 100" class="sketch" aria-hidden="true">
        <rect width="100" height="100" fill="var(--sky-top)" />
        <circle cx="78" cy="24" r="9" fill="var(--sun)" />
        <path d="M18 80q32 16 64 0" fill="none" stroke="var(--ink-3)" stroke-width="1.2" stroke-dasharray="2 4" />
        <path
          d="M50 40c-6 4-20 4-36 10 14 0 26 4 32 6l-4 14 8-6 8 6-4-14c6-2 18-6 32-6-16-6-30-6-36-10Z"
          fill="var(--ink)"
        />
        <path d="M27 21c-2 1.400-7 1.400-12.600 3.500 4.900 0 9.100 1.400 11.200 2.100l-1.400 4.900 2.800-2.100 2.800 2.100-1.400-4.900c2.100-.7 6.300-2.100 11.200-2.100-5.600-2.100-10.500-2.100-12.600-3.500Z" fill="var(--ink)" opacity="0.55" />
      </svg>
    );
  }
  if (id === 'earthworm') {
    return (
      <svg viewBox="0 0 100 100" class="sketch" aria-hidden="true">
        <rect width="100" height="100" fill="var(--soil)" />
        <rect width="100" height="18" fill="var(--grass)" />
        <circle cx="20" cy="84" r="3" fill="var(--soil-deep)" />
        <circle cx="74" cy="36" r="2.500" fill="var(--soil-deep)" />
        <circle cx="86" cy="80" r="4" fill="var(--soil-deep)" />
        <path d="M14 64c12-22 24 16 38-6s26-12 34 2" fill="none" stroke="#c9806e" stroke-width="11" stroke-linecap="round" />
        <path d="M45 62c2.500-2.500 4.500-4.500 7-6" fill="none" stroke="#f1c0a8" stroke-width="11" />
      </svg>
    );
  }
  const dots = [];
  for (let row = 0; row < 9; row++) {
    for (let col = 0; col < 7; col++) {
      const x = 42 + col * 6.500 + (row % 2 ? 3.250 : 0);
      const y = 32 + row * 6.500;
      if (((x - 61) / 21) ** 2 + ((y - 58) / 29) ** 2 < 1) dots.push(<circle key={`${row}-${col}`} cx={x} cy={y} r="1.900" />);
    }
  }
  return (
    <svg viewBox="0 0 100 100" class="sketch" aria-hidden="true">
      <rect width="100" height="100" fill="var(--tree-3)" />
      <rect width="30" height="100" fill="var(--bark)" />
      <path d="M30 26c10 0 18 2 24 6" fill="none" stroke="var(--bark-deep)" stroke-width="4" stroke-linecap="round" />
      <ellipse cx="61" cy="58" rx="23" ry="31" fill="#93b04d" />
      <g fill="#6f8f35">{dots}</g>
    </svg>
  );
}

/* ---------- Loupe: a discovery seen through a hand lens, ringed by its four stamp parts ---------- */

const ARCS: [keyof StampParts, string][] = [
  ['spot', 'M50 4A46 46 0 0 1 96 50'],
  ['play', 'M96 50A46 46 0 0 1 50 96'],
  ['try', 'M50 96A46 46 0 0 1 4 50'],
  ['quiz', 'M4 50A46 46 0 0 1 50 4'],
];

export function Loupe({ topic, ring = true, class: cls }: { topic: Topic; ring?: boolean; class?: string }) {
  const parts = stampParts(topicProgress(topic.id));
  const src = photoUrl(topic.picture?.src);
  const done = parts.spot && parts.play && parts.try && parts.quiz;
  return (
    <span class={`loupe${done ? ' loupe--done' : ''}${cls ? ` ${cls}` : ''}`}>
      <span class="loupe__lens">
        {src ? (
          <img src={src} alt="" loading="lazy" decoding="async" style={topic.picture?.focus ? `object-position:${topic.picture.focus}` : undefined} />
        ) : (
          <Sketch id={topic.id} />
        )}
      </span>
      {ring && (
        <svg class="loupe__ring" viewBox="0 0 100 100" aria-hidden="true">
          {ARCS.map(([key, d]) => (
            <path key={key} d={d} class={parts[key] ? 'arc arc--on' : 'arc'} />
          ))}
        </svg>
      )}
    </span>
  );
}

/** The picture at the top of a discovery: its photograph, or the sketch when there is none. */
export function TopicPicture({ topic }: { topic: Topic }) {
  const src = photoUrl(topic.picture?.src);
  if (!src) return <Sketch id={topic.id} />;
  return <img src={src} alt={topic.picture!.alt} style={topic.picture?.focus ? `object-position:${topic.picture.focus}` : undefined} />;
}
