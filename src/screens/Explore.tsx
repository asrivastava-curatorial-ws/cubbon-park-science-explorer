import { STRATA, type Stratum, type Topic } from '../content/types';
import { topics } from '../content';
import { href } from '../lib/router';
import { settings, stampCount, topicProgress, updateSettings } from '../lib/store';
import { dayPart, type DayPart } from '../lib/time';
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { Loupe, Segmented } from '../components/ui';

/** What the "right now" line points at, for each part of the day. */
const NOW: Record<DayPart, string> = {
  dawn: 'mist',
  morning: 'gecko',
  midday: 'kite',
  afternoon: 'bee',
  evening: 'lotus',
};

function progressText(topic: Topic): string {
  const n = stampCount(topicProgress(topic.id));
  if (n === 0) return t('explore.progressNone');
  if (n === 4) return t('explore.progressAll');
  return t('explore.progressSome', { n });
}

function Bird({ class: cls }: { class: string }) {
  return (
    <svg class={cls} viewBox="0 0 72 36" aria-hidden="true">
      <path d="M36 4c-6 4-20 4-36 10 14 0 26 4 32 6l-4 14 8-6 8 6-4-14c6-2 18-6 32-6C56 8 42 8 36 4Z" fill="currentColor" />
    </svg>
  );
}

/** Scalloped edge between two bands, like the outline of a tree line. */
function Scallops({ class: cls }: { class: string }) {
  return (
    <svg class={cls} viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
      <path d="M0 40V22c14-16 40-18 56-4 12-16 44-20 62-2 14-18 50-18 66 0 16-14 44-14 58 2 16-18 52-16 66 4 14-14 40-14 52 0 12-12 30-12 40-2v20Z" />
    </svg>
  );
}

function Specimen({ topic }: { topic: Topic }) {
  return (
    <li class="specimen">
      <a class="specimen__link" href={href(`/topic/${topic.id}`)}>
        <Loupe topic={topic} class="specimen__loupe" />
        <span class="specimen__tag">
          <span class="specimen__name">{topic.short}</span>
          <span class="specimen__hook">{topic.hook}</span>
          <span class="visually-hidden">{progressText(topic)}</span>
        </span>
      </a>
    </li>
  );
}

function StratumBand({ name }: { name: Stratum }) {
  const here = topics.filter((x) => x.stratum === name);
  return (
    <section class={`stratum stratum--${name}`} aria-labelledby={`stratum-${name}`}>
      {name === 'sky' && (
        <>
          <span class="sky__sun" aria-hidden="true" />
          <Bird class="sky__bird sky__bird--a" />
          <Bird class="sky__bird sky__bird--b" />
          <svg class="sky__rays" viewBox="0 0 400 200" preserveAspectRatio="none" aria-hidden="true">
            <path d="M330 0 120 200h70L350 0Z" />
            <path d="M360 0 230 200h50L374 0Z" />
            <path d="M300 0 30 200h50L316 0Z" />
          </svg>
        </>
      )}
      {name === 'canopy' && <Scallops class="edge edge--canopy" />}
      {name === 'trunk' && <Scallops class="edge edge--under" />}
      {name === 'ground' && <span class="ground__pond" aria-hidden="true" />}
      <header class="stratum__label">
        <h2 id={`stratum-${name}`}>{t(`explore.strata.${name}`)}</h2>
        <span>{t(`explore.heights.${name}`)}</span>
      </header>
      <ul class="specimens">
        {here.map((topic) => (
          <Specimen key={topic.id} topic={topic} />
        ))}
      </ul>
    </section>
  );
}

function TopicRow({ topic }: { topic: Topic }) {
  return (
    <li>
      <a class="row" href={href(`/topic/${topic.id}`)}>
        <Loupe topic={topic} class="row__loupe" />
        <span class="row__text">
          <span class="row__title">{topic.short}</span>
          <span class="row__sub">{topic.principle}</span>
        </span>
        <span class="row__meta">{progressText(topic)}</span>
        <Icon name="chevron" size={20} class="row__chev" />
      </a>
    </li>
  );
}

export function Explore() {
  const view = settings.value.exploreView;
  const part = dayPart();
  return (
    <div class="explore">
      <header class="explore__head pad">
        <h1 class="display">{t('app.name')}</h1>
        <p class="explore__now">
          {t(`explore.now.${part}`)}{' '}
          <a href={href(`/topic/${NOW[part]}`)}>{t('explore.now.see')}</a>
        </p>
        <Segmented
          label={t('explore.viewLabel')}
          value={view}
          options={[
            { value: 'section', label: t('explore.viewSection') },
            { value: 'list', label: t('explore.viewList') },
          ]}
          onChange={(v) => updateSettings({ exploreView: v })}
        />
      </header>

      {view === 'section' ? (
        <div class="section" aria-label={t('explore.sectionAlt')}>
          {STRATA.map((name) => (
            <StratumBand key={name} name={name} />
          ))}
        </div>
      ) : (
        <ul class="rows pad">
          {topics.map((topic) => (
            <TopicRow key={topic.id} topic={topic} />
          ))}
        </ul>
      )}

      <nav class="explore__more pad" aria-label={t('tabs.more')}>
        <a class="row" href={href('/map')}>
          <span class="row__icon">
            <Icon name="map" />
          </span>
          <span class="row__text">
            <span class="row__title">{t('explore.trailTitle')}</span>
            <span class="row__sub">{t('explore.trailBody')}</span>
          </span>
          <Icon name="chevron" size={20} class="row__chev" />
        </a>
        <a class="row" href={href('/more/walk')}>
          <span class="row__icon">
            <Icon name="walk" />
          </span>
          <span class="row__text">
            <span class="row__title">{t('explore.walkTitle')}</span>
            <span class="row__sub">{t('explore.walkBody')}</span>
          </span>
          <Icon name="chevron" size={20} class="row__chev" />
        </a>
      </nav>
    </div>
  );
}
