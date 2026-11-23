import type { ComponentChildren } from 'preact';
import { useLayoutEffect, useRef } from 'preact/hooks';
import { getTopic } from './content';
import { go, href, route } from './lib/router';
import { settings, updateSettings } from './lib/store';
import { t } from './lib/i18n';
import { Icon, type IconName } from './components/Icon';
import { ConfirmHost, Sheet, Toast } from './components/ui';
import { Explore } from './screens/Explore';
import { TopicScreen } from './screens/Topic';
import { MapScreen } from './screens/MapScreen';
import { JournalDetail, JournalEdit, JournalList } from './screens/Journal';
import { Passport } from './screens/Passport';
import { About, Curator, More, Settings, Walk } from './screens/More';
import { Research } from './screens/Research';

type TabId = 'explore' | 'map' | 'journal' | 'passport' | 'more';

const TABS: { id: TabId; to: string; icon: IconName }[] = [
  { id: 'explore', to: '/', icon: 'explore' },
  { id: 'map', to: '/map', icon: 'map' },
  { id: 'journal', to: '/journal', icon: 'journal' },
  { id: 'passport', to: '/passport', icon: 'passport' },
  { id: 'more', to: '/more', icon: 'more' },
];

function NotFound() {
  return (
    <div class="empty pad">
      <h2>{t('common.notFound')}</h2>
      <a class="btn btn--primary" href={href('/')}>
        {t('common.goHome')}
      </a>
    </div>
  );
}

function Welcome() {
  const done = () => updateSettings({ welcomed: true });
  return (
    <Sheet title={t('welcome.title')} onClose={done}>
      <div class="welcome">
        <h2>{t('welcome.title')}</h2>
        <ol>
          <li>{t('welcome.one')}</li>
          <li>{t('welcome.two')}</li>
          <li>{t('welcome.three')}</li>
        </ol>
        <p class="hint">{t('welcome.note')}</p>
        <div class="sheet__actions">
          <button class="btn btn--primary btn--wide" onClick={done}>
            {t('welcome.start')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}

/** Remembers how far each screen was scrolled, so going back lands where you were. */
const scrollMemory = new Map<string, number>();

export function App() {
  const r = route.value;
  const [a, b, c] = r.parts;
  const main = useRef<HTMLElement>(null);
  const lastPath = useRef(r.path);

  useLayoutEffect(() => {
    const el = main.current;
    if (!el) return;
    el.scrollTop = scrollMemory.get(r.path) ?? 0;
    lastPath.current = r.path;
  }, [r.path]);

  let tab: TabId = 'explore';
  let screen: ComponentChildren;
  if (!a) screen = <Explore />;
  else if (a === 'topic') {
    const topic = getTopic(b);
    screen = topic ? <TopicScreen key={topic.id} topic={topic} stage={r.query.stage} /> : <NotFound />;
  } else if (a === 'map') {
    tab = 'map';
    screen = <MapScreen spot={r.query.spot} />;
  } else if (a === 'journal') {
    tab = 'journal';
    if (!b) screen = <JournalList />;
    else if (b === 'new') screen = <JournalEdit key="new" topic={r.query.topic} />;
    else if (c === 'edit') screen = <JournalEdit key={b} id={b} />;
    else screen = <JournalDetail id={b} />;
  } else if (a === 'passport') {
    tab = 'passport';
    screen = <Passport />;
  } else if (a === 'more') {
    tab = 'more';
    if (!b) screen = <More />;
    else if (b === 'walk') screen = <Walk />;
    else if (b === 'settings') screen = <Settings />;
    else if (b === 'about') screen = <About />;
    else if (b === 'curator') screen = <Curator />;
    else if (b === 'research') screen = <Research step={c} />;
    else screen = <NotFound />;
  } else screen = <NotFound />;

  return (
    <div class="app">
      <main class="screen" ref={main} onScroll={(e) => scrollMemory.set(lastPath.current, (e.currentTarget as HTMLElement).scrollTop)}>
        {screen}
      </main>
      <nav class="tabbar" aria-label={t('app.name')}>
        {TABS.map((item) => (
          <a
            key={item.id}
            class={item.id === tab ? 'tab tab--on' : 'tab'}
            href={href(item.to)}
            aria-current={item.id === tab ? 'page' : undefined}
            onClick={(e) => {
              e.preventDefault();
              if (r.path !== item.to) go(item.to, { replace: true });
            }}
          >
            <Icon name={item.icon} />
            {t(`tabs.${item.id}`)}
          </a>
        ))}
      </nav>
      {!settings.value.welcomed && <Welcome />}
      <ConfirmHost />
      <Toast />
    </div>
  );
}
