import { useEffect, useRef, useState } from 'preact/hooks';
import { app, park, topics } from '../content';
import { href } from '../lib/router';
import { shareFile, watchFix, type Fix } from '../lib/platform';
import { research } from '../lib/research';
import { resetProgress, say, settings, updateSettings, type ThemeChoice } from '../lib/store';
import { isSameDay, nextWalk } from '../lib/time';
import { readJSON, writeJSON } from '../lib/persist';
import { formatDay, t, tList } from '../lib/i18n';
import { Icon, type IconName } from '../components/Icon';
import { confirmAction, Segmented, Switch, TopBar } from '../components/ui';

declare const __APP_VERSION__: string;
declare const __BUILD_DATE__: string;

function MenuRow({ to, icon, title, sub }: { to: string; icon: IconName; title: string; sub: string }) {
  return (
    <li>
      <a class="row" href={href(to)}>
        <span class="row__icon">
          <Icon name={icon} />
        </span>
        <span class="row__text">
          <span class="row__title">{title}</span>
          <span class="row__sub">{sub}</span>
        </span>
        <Icon name="chevron" size={20} class="row__chev" />
      </a>
    </li>
  );
}

export function More() {
  return (
    <div class="more">
      <TopBar title={t('more.title')} />
      <ul class="rows pad">
        <MenuRow to="/more/walk" icon="walk" title={t('more.walk')} sub={t('more.walkSub')} />
        <MenuRow
          to="/more/research"
          icon="research"
          title={t('more.research')}
          sub={research.value.enrolled ? t('more.researchOn') : t('more.researchSub')}
        />
        <MenuRow to="/more/settings" icon="play" title={t('more.settings')} sub={t('more.settingsSub')} />
        <MenuRow to="/more/about" icon="info" title={t('more.about')} sub={t('more.aboutSub')} />
      </ul>
    </div>
  );
}

/* ---------- The walk ---------- */

export function Walk() {
  const today = new Date();
  const next = nextWalk(today);
  return (
    <div class="more">
      <TopBar title={t('walk.title')} parent="/more" />
      <div class="pad stack-lg">
        <section class="stack">
          <p class="lead">{t('walk.lead')}</p>
          <p>{t('walk.body1')}</p>
          <p>{t('walk.body2')}</p>
        </section>
        <dl class="facts">
          <div>
            <dt>{t('walk.whenTitle')}</dt>
            <dd>
              {t('walk.when')}
              <strong class="facts__strong">{isSameDay(next, today) ? t('walk.today') : t('walk.next', { date: formatDay(next) })}</strong>
            </dd>
          </div>
          <div>
            <dt>{t('walk.whereTitle')}</dt>
            <dd>{t('walk.where')}</dd>
          </div>
          <div>
            <dt>{t('walk.joinTitle')}</dt>
            <dd>{t('walk.join')}</dd>
          </div>
          <div>
            <dt>{t('walk.whoTitle')}</dt>
            <dd>{t('walk.who')}</dd>
          </div>
        </dl>
        <div class="actions">
          <a class="btn btn--primary" href={href('/map')}>
            <Icon name="map" size={20} />
            {t('walk.mapLink')}
          </a>
          <a class="btn" href={app.links.vitm} target="_blank" rel="noopener noreferrer">
            <Icon name="external" size={20} />
            {t('walk.site')}
          </a>
        </div>
      </div>
    </div>
  );
}

/* ---------- Settings ---------- */

export function Settings() {
  const s = settings.value;
  const sizes = tList('settings.textSizes');
  const clear = async () => {
    if (!(await confirmAction(t('settings.resetConfirm'), t('settings.resetProgress')))) return;
    resetProgress();
    say(t('settings.resetDone'));
  };
  return (
    <div class="more">
      <TopBar title={t('settings.title')} parent="/more" />
      <div class="pad stack-lg">
        <section class="stack-sm">
          <h2>{t('settings.theme')}</h2>
          <div class="options" role="radiogroup" aria-label={t('settings.theme')}>
            {(
              [
                ['auto', t('settings.themeAuto')],
                ['park', t('settings.themePark')],
                ['night', t('settings.themeNight')],
                ['github', t('settings.themeGithub')],
              ] as [ThemeChoice, string][]
            ).map(([value, label]) => (
              <button
                key={value}
                role="radio"
                aria-checked={s.theme === value}
                class={s.theme === value ? 'choice choice--on' : 'choice'}
                onClick={() => updateSettings({ theme: value })}
              >
                <span class="choice__dot" aria-hidden="true" />
                {label}
              </button>
            ))}
          </div>
        </section>

        <section class="stack-sm">
          <h2>{t('settings.textSize')}</h2>
          <Segmented
            label={t('settings.textSize')}
            value={String(s.textSize)}
            options={sizes.map((label, i) => ({ value: String(i), label }))}
            onChange={(v) => updateSettings({ textSize: Number(v) })}
          />
        </section>

        <Switch label={t('settings.motion')} help={t('settings.motionHelp')} on={s.reduceMotion} onChange={(on) => updateSettings({ reduceMotion: on })} />

        <section class="stack-sm">
          <h2>{t('settings.data')}</h2>
          <p class="hint">{t('settings.dataBody')}</p>
          <div class="actions">
            <button class="btn" onClick={() => updateSettings({ welcomed: false })}>
              {t('settings.replayWelcome')}
            </button>
            <button class="btn btn--quiet" onClick={clear}>
              <Icon name="trash" size={20} />
              {t('settings.resetProgress')}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}

/* ---------- About ---------- */

/** The full licence texts of the bundled libraries, read from the app's own files the first time the fold is opened. */
function Licences() {
  const [text, setText] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const load = (open: boolean) => {
    if (!open || text !== null) return;
    setFailed(false);
    fetch('./THIRD-PARTY-NOTICES.txt')
      .then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))))
      .then(setText)
      .catch(() => setFailed(true));
  };
  return (
    <details class="fold" onToggle={(e) => load((e.currentTarget as HTMLDetailsElement).open)}>
      <summary>{t('about.licences')}</summary>
      {failed ? (
        <p class="hint notices__state">{t('about.licencesFailed')}</p>
      ) : text === null ? (
        <p class="hint notices__state">{t('about.licencesLoading')}</p>
      ) : (
        <pre class="notices" tabIndex={0}>
          {text}
        </pre>
      )}
    </details>
  );
}

export function About() {
  return (
    <div class="more">
      <TopBar title={t('about.title')} parent="/more" />
      <div class="pad stack-lg">
        <section class="stack">
          <p class="lead">{t('about.lead')}</p>
          <p>{t('about.body')}</p>
        </section>

        <section class="stack-sm">
          <h2>{t('about.contentTitle')}</h2>
          <p>
            <cite>{app.source.title}</cite>, {app.source.author}. {app.source.detail}. {app.source.mentor}.
          </p>
          <p class="hint">{app.source.note}</p>
        </section>

        <section class="stack-sm">
          <dl class="credits">
            {app.credits.map((c) => (
              <div key={c.role}>
                <dt>{c.role}</dt>
                <dd>{c.name}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section class="stack-sm">
          <h2>{t('about.photosTitle')}</h2>
          <dl class="credits">
            {app.photos.map((c) => (
              <div key={c.what}>
                <dt>{c.what}</dt>
                <dd>{c.who}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section class="stack-sm">
          <h2>{t('about.privacyTitle')}</h2>
          <p>{t('about.privacy')}</p>
        </section>

        <section class="stack-sm">
          <h2>{t('about.builtTitle')}</h2>
          <ul class="plain">
            {app.built.map((b) => (
              <li key={b.name}>
                {b.name} <span class="hint">({b.licence})</span>
              </li>
            ))}
            {!park.sketch && <li>{t('map.attribution')}</li>}
          </ul>
          <Licences />
        </section>

        <p class="hint">{t('about.version', { v: __APP_VERSION__, date: __BUILD_DATE__ })}</p>
        <a class="row row--plain" href={href('/more/curator')}>
          <span class="row__icon">
            <Icon name="pin" />
          </span>
          <span class="row__text">
            <span class="row__title">{t('more.curator')}</span>
            <span class="row__sub">{t('more.curatorSub')}</span>
          </span>
          <Icon name="chevron" size={20} class="row__chev" />
        </a>
      </div>
    </div>
  );
}

/* ---------- Curator tools: record real positions for the trail ---------- */

interface Recording {
  topic: string;
  lat: number;
  lon: number;
  accuracy: number;
  at: string;
}

export function Curator() {
  const [fix, setFix] = useState<Fix | null>(null);
  const [watching, setWatching] = useState(false);
  const [topic, setTopic] = useState(topics[0]!.id);
  const [list, setList] = useState<Recording[]>(() => readJSON<Recording[]>('curator', []));
  const stop = useRef<(() => void) | null>(null);

  useEffect(() => () => stop.current?.(), []);
  useEffect(() => writeJSON('curator', list), [list]);

  const start = async () => {
    setWatching(true);
    stop.current = await watchFix(setFix, () => {
      setWatching(false);
      say(t('map.unavailable'));
    });
  };
  const record = () => {
    if (!fix) return;
    const entry: Recording = {
      topic,
      lat: Number(fix.lat.toFixed(6)),
      lon: Number(fix.lon.toFixed(6)),
      accuracy: Math.round(fix.accuracy),
      at: new Date().toISOString(),
    };
    setList([...list.filter((r) => r.topic !== topic), entry]);
    say(t('curator.recorded', { n: topics.find((x) => x.id === topic)?.short ?? topic }));
  };
  const exportList = async () => {
    // Same shape as src/content/park.json "spots", ready to paste in.
    const spots = park.spots.map((s) => {
      const r = list.find((x) => x.topic === s.topic);
      return r ? { ...s, lat: r.lat, lon: r.lon, verified: true } : s;
    });
    const blob = new Blob([JSON.stringify({ recorded: list, spots }, null, 2)], { type: 'application/json' });
    const outcome = await shareFile('cubbon-park-spots.json', blob);
    if (outcome === 'failed') say(t('share.failed'));
  };

  return (
    <div class="more">
      <TopBar title={t('curator.title')} parent="/more/about" />
      <div class="pad stack-lg">
        <section class="stack-sm">
          <p class="lead">{t('curator.lead')}</p>
          <p class="hint">{t('curator.how')}</p>
        </section>

        <section class="stack-sm">
          <h2>{t('curator.position')}</h2>
          {fix ? (
            <p class="mono">
              {fix.lat.toFixed(6)}, {fix.lon.toFixed(6)}
              <br />
              {t('map.accuracy', { m: Math.round(fix.accuracy) })}
            </p>
          ) : watching ? (
            <p class="hint">{t('curator.waiting')}</p>
          ) : (
            <button class="btn btn--primary" onClick={start}>
              <Icon name="locate" size={20} />
              {t('curator.start')}
            </button>
          )}
        </section>

        <label class="field">
          <span class="field__label">{t('curator.choose')}</span>
          <select value={topic} onChange={(e) => setTopic((e.currentTarget as HTMLSelectElement).value)}>
            {topics.map((tp, i) => (
              <option key={tp.id} value={tp.id}>
                {i + 1}. {tp.short}
              </option>
            ))}
          </select>
        </label>
        <button class="btn btn--earth btn--wide" disabled={!fix} onClick={record}>
          <Icon name="pin" size={20} />
          {t('curator.record')}
        </button>

        <section class="stack-sm">
          <h2>{t('curator.list')}</h2>
          {list.length === 0 ? (
            <p class="hint">{t('curator.none')}</p>
          ) : (
            <ul class="plain mono">
              {list.map((r) => (
                <li key={r.topic}>
                  {r.topic}: {r.lat}, {r.lon} (±{r.accuracy} m)
                </li>
              ))}
            </ul>
          )}
          <div class="actions actions--row">
            <button class="btn" disabled={list.length === 0} onClick={exportList}>
              <Icon name="share" size={20} />
              {t('curator.export')}
            </button>
            <button class="btn btn--quiet" disabled={list.length === 0} onClick={() => setList([])}>
              {t('curator.clear')}
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
