import { topics } from '../content';
import { href } from '../lib/router';
import { badges, stampCount, topicProgress, totals } from '../lib/store';
import { t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { Loupe, TopBar } from '../components/ui';

const PARTS = ['spot', 'play', 'try', 'quiz'] as const;

export function Passport() {
  const sum = totals.value;
  return (
    <div class="passport">
      <TopBar title={t('passport.title')} />
      <div class="pad stack-lg">
        <section class="stack-sm">
          <p class="passport__sum">{t('passport.summary', { n: sum.spotted, total: topics.length })}</p>
          <p class="hint">{t('passport.explain')}</p>
          <div class="partkey" aria-hidden="true">
            <svg viewBox="0 0 100 100" class="partkey__ring">
              <path d="M50 4A46 46 0 0 1 96 50" class="arc arc--on" />
              <path d="M96 50A46 46 0 0 1 50 96" class="arc arc--on" />
              <path d="M50 96A46 46 0 0 1 4 50" class="arc arc--on" />
              <path d="M4 50A46 46 0 0 1 50 4" class="arc arc--on" />
            </svg>
            {PARTS.map((part) => (
              <span key={part} class={`partkey__label partkey__label--${part}`}>
                {t(`passport.parts.${part}`)}
              </span>
            ))}
          </div>
        </section>

        <ul class="stamps">
          {topics.map((topic) => {
            const n = stampCount(topicProgress(topic.id));
            return (
              <li key={topic.id}>
                <a class="stamp" href={href(`/topic/${topic.id}`)} aria-label={t('passport.stampLabel', { name: topic.short, n })}>
                  <Loupe topic={topic} class="stamp__loupe" />
                  <span class="stamp__name">{topic.short}</span>
                </a>
              </li>
            );
          })}
        </ul>

        <section class="stack">
          <h2>{t('passport.badges')}</h2>
          <ul class="badges">
            {badges.value.map((b) => (
              <li key={b.id} class={b.earned ? 'badge badge--earned' : 'badge'}>
                <span class="badge__seal">
                  <Icon name={b.earned ? 'passport' : 'lock'} size={26} />
                </span>
                <span class="badge__text">
                  <span class="badge__name">{t(`passport.badge.${b.id}.name`)}</span>
                  <span class="badge__how">{t(`passport.badge.${b.id}.how`)}</span>
                  {!b.earned && <span class="visually-hidden">{t('passport.locked')}</span>}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
