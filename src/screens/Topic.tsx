import { useEffect, useRef, useState } from 'preact/hooks';
import { STAGES, type Experiment, type Stage, type Topic } from '../content/types';
import { photoUrl, topics } from '../content';
import { getSim } from '../sims';
import { back, go, href } from '../lib/router';
import { patchProgress, say, settings, stampCount, topicProgress, updateSettings } from '../lib/store';
import { logEvent } from '../lib/research';
import { formatDate, t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { SimStage } from '../components/SimStage';
import { Segmented, STAGE_ICON, TopicPicture } from '../components/ui';

function isStage(s: string | undefined): s is Stage {
  return !!s && (STAGES as readonly string[]).includes(s);
}

export function TopicScreen({ topic, stage: wanted }: { topic: Topic; stage?: string }) {
  const stage: Stage = isStage(wanted) ? wanted : 'spot';
  const p = topicProgress(topic.id);
  const index = STAGES.indexOf(stage);
  const nextStage = STAGES[index + 1];
  const nextTopic = topics[(topics.indexOf(topic) + 1) % topics.length]!;
  const open = (s: Stage) => go(`/topic/${topic.id}?stage=${s}`, { replace: true });

  const arrived = useRef(true);
  useEffect(() => {
    patchProgress(topic.id, (cur) => (cur.stages.includes(stage) ? cur : { ...cur, stages: [...cur.stages, stage] }));
    logEvent('stage', { topic: topic.id, stage });
    // Arriving at a discovery shows its picture. Moving between steps keeps the
    // step bar at the top, so the new step starts right under it.
    const hero = document.querySelector<HTMLElement>('.hero');
    const top = arrived.current && stage === 'spot' ? 0 : (hero?.offsetHeight ?? 0);
    arrived.current = false;
    document.querySelector('.screen')?.scrollTo({ top });
    const rail = document.querySelector<HTMLElement>('.rail');
    const on = rail?.querySelector<HTMLElement>('.rail__item--on');
    if (rail && on) rail.scrollLeft = on.offsetLeft - (rail.clientWidth - on.offsetWidth) / 2;
  }, [topic.id, stage]);

  return (
    <article class="topic">
      <header class="hero">
        <div class="hero__img">
          <TopicPicture topic={topic} />
          {topic.picture?.credit && <span class="hero__credit">{t('common.photoBy', { name: topic.picture.credit })}</span>}
        </div>
        <button class="iconbtn hero__back" onClick={() => back('/')} aria-label={t('common.back')}>
          <Icon name="back" />
        </button>
        <div class="hero__text pad">
          <h1>{topic.title}</h1>
          <p class="hero__subject">
            {topic.subject.name}
            {topic.subject.scientific && <span class="sci"> {topic.subject.scientific}</span>}
            {topic.subject.kannada && <span class="hero__local"> ({topic.subject.kannada})</span>}
          </p>
          <p class="hero__principle">{topic.principle}</p>
        </div>
      </header>

      <nav class="rail" aria-label={t('topic.stageNav')}>
        {STAGES.map((s) => (
          <button
            key={s}
            class={`rail__item${s === stage ? ' rail__item--on' : ''}${p.stages.includes(s) ? ' rail__item--seen' : ''}`}
            aria-current={s === stage ? 'step' : undefined}
            onClick={() => open(s)}
          >
            <Icon name={STAGE_ICON[s]} size={20} />
            {t(`stages.${s}`)}
          </button>
        ))}
      </nav>

      <div class="stage pad">
        {stage === 'spot' && <Spot topic={topic} />}
        {stage === 'wonder' && <Wonder topic={topic} onPlay={() => open('play')} />}
        {stage === 'play' && <Play topic={topic} />}
        {stage === 'try' && <TryIt topic={topic} />}
        {stage === 'why' && <Why topic={topic} onPredict={() => open('wonder')} />}
        {stage === 'connect' && <Connect topic={topic} />}
        {stage === 'check' && <Check topic={topic} />}

        <footer class="stage__next">
          {nextStage ? (
            <button class="btn btn--primary btn--wide" onClick={() => open(nextStage)}>
              {t('topic.nextStage', { stage: t(`stages.${nextStage}`) })}
            </button>
          ) : (
            <>
              {stampCount(p) === 4 && <p class="stage__done">{t('topic.allDone')}</p>}
              <a class="btn btn--primary btn--wide" href={href(`/topic/${nextTopic.id}`)}>
                {t('topic.nextTopic')}: {nextTopic.short}
              </a>
            </>
          )}
        </footer>
      </div>
    </article>
  );
}

/* ---------- Spot ---------- */

function Spot({ topic }: { topic: Topic }) {
  const p = topicProgress(topic.id);
  const found = p.found != null;
  const toggle = () => {
    if (found) {
      patchProgress(topic.id, (cur) => ({ ...cur, found: undefined }));
    } else {
      patchProgress(topic.id, (cur) => ({ ...cur, found: Date.now() }));
      logEvent('found', { topic: topic.id });
    }
  };
  return (
    <div class="stack">
      <section>
        <h2>{t('topic.lookFor')}</h2>
        <p class="lead">{topic.spot.lookFor}</p>
      </section>
      <dl class="facts">
        <div>
          <dt>{t('topic.where')}</dt>
          <dd>{topic.spot.where}</dd>
        </div>
        <div>
          <dt>{t('topic.when')}</dt>
          <dd>{topic.spot.when}</dd>
        </div>
      </dl>
      {topic.spot.tips.length > 0 && (
        <section>
          <h3>{t('topic.tips')}</h3>
          <ul class="bullets">
            {topic.spot.tips.map((tip) => (
              <li key={tip}>{tip}</li>
            ))}
          </ul>
        </section>
      )}
      <p class="note note--care">
        <Icon name="leaf" size={22} />
        <span>
          <strong>{t('topic.care')}.</strong> {topic.spot.care}
        </span>
      </p>
      <div class="actions">
        <button class={found ? 'btn btn--done btn--wide' : 'btn btn--earth btn--wide'} onClick={toggle} aria-pressed={found}>
          <Icon name={found ? 'check' : 'spot'} size={20} />
          {found ? t('topic.foundOn', { date: formatDate(p.found!) }) : t('topic.found')}
        </button>
        <a class="btn" href={href(`/journal/new?topic=${topic.id}`)}>
          <Icon name="camera" size={20} />
          {t('topic.addJournal')}
        </a>
        <a class="btn" href={href(`/map?spot=${topic.id}`)}>
          <Icon name="pin" size={20} />
          {t('topic.showMap')}
        </a>
      </div>
    </div>
  );
}

/* ---------- Predict ---------- */

function Wonder({ topic, onPlay }: { topic: Topic; onPlay: () => void }) {
  const made = topicProgress(topic.id).prediction;
  const [pick, setPick] = useState<string | null>(null);
  const lock = () => {
    if (!pick) return;
    const correct = pick === topic.wonder.answer;
    patchProgress(topic.id, (cur) => ({ ...cur, prediction: { choice: pick, correct, at: Date.now() } }));
    logEvent('predict', { topic: topic.id, choice: pick, correct });
  };
  return (
    <div class="stack">
      <section>
        <h2>{t('topic.predictPrompt')}</h2>
        <p class="lead">{topic.wonder.question}</p>
      </section>
      <div class="choices" role="radiogroup" aria-label={topic.wonder.question}>
        {topic.wonder.choices.map((c) => {
          const chosen = made ? made.choice === c.id : pick === c.id;
          return (
            <button
              key={c.id}
              role="radio"
              aria-checked={chosen}
              disabled={!!made}
              class={chosen ? 'choice choice--on' : 'choice'}
              onClick={() => setPick(c.id)}
            >
              <span class="choice__dot" aria-hidden="true" />
              {c.text}
            </button>
          );
        })}
      </div>
      {made ? (
        <>
          <p class="note">
            <Icon name="lock" size={22} />
            <span>
              <strong>{t('topic.predictYours')}.</strong> {t('topic.predictChange')}
            </span>
          </p>
          <p>{topic.wonder.after}</p>
          <button class="btn btn--wide" onClick={onPlay}>
            <Icon name="play" size={20} />
            {t('topic.goPlay')}
          </button>
        </>
      ) : (
        <>
          <p class="hint">{t('topic.predictHelp')}</p>
          <button class="btn btn--earth btn--wide" disabled={!pick} onClick={lock}>
            {t('topic.predictLock')}
          </button>
        </>
      )}
    </div>
  );
}

/* ---------- Play ---------- */

function Play({ topic }: { topic: Topic }) {
  const def = getSim(topic.play.sim);
  return (
    <div class="stack">
      <p class="lead">{topic.play.intro}</p>
      {def && <SimStage def={def} topicId={topic.id} intro={topic.play.intro} />}
    </div>
  );
}

/* ---------- Try it ---------- */

function Activity({ topic, activity }: { topic: Topic; activity: Experiment }) {
  const tried = topicProgress(topic.id).tried.includes(activity.id);
  const [have, setHave] = useState<Record<number, boolean>>({});
  const src = photoUrl(activity.picture?.src);
  const toggle = () => {
    patchProgress(topic.id, (cur) => ({
      ...cur,
      tried: tried ? cur.tried.filter((x) => x !== activity.id) : [...cur.tried, activity.id],
    }));
    if (!tried) logEvent('tried', { topic: topic.id, item: activity.id });
  };
  return (
    <section class="activity stack">
      <header class="activity__head">
        <h2>{activity.title}</h2>
        <span class="activity__time">{t('common.minutes', { n: activity.minutes })}</span>
      </header>
      {src && activity.picture && (
        <figure class="figure">
          <img src={src} alt={activity.picture.alt} loading="lazy" />
          {activity.picture.credit && <figcaption>{t('common.photoBy', { name: activity.picture.credit })}</figcaption>}
        </figure>
      )}
      <div>
        <h3>{t('topic.materials')}</h3>
        <ul class="checks">
          {activity.materials.map((m, i) => (
            <li key={m}>
              <label class="check">
                <input type="checkbox" checked={!!have[i]} onChange={() => setHave({ ...have, [i]: !have[i] })} />
                <span>{m}</span>
              </label>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <h3>{t('topic.steps')}</h3>
        <ol class="steps">
          {activity.steps.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>
      <p class="note note--watch">
        <Icon name="spot" size={22} />
        <span>
          <strong>{t('topic.notice')}.</strong> {activity.notice}
        </span>
      </p>
      {activity.safety?.map((s) => (
        <p class="note note--safety" key={s}>
          <Icon name="alert" size={22} />
          <span>
            <strong>{t('topic.safety')}.</strong> {s}
          </span>
        </p>
      ))}
      <button class={tried ? 'btn btn--done btn--wide' : 'btn btn--wide'} onClick={toggle} aria-pressed={tried}>
        <Icon name={tried ? 'check' : 'try'} size={20} />
        {tried ? t('topic.triedDone') : t('topic.tried')}
      </button>
    </section>
  );
}

function TryIt({ topic }: { topic: Topic }) {
  return (
    <div class="stack-lg">
      {topic.tryIt.map((a) => (
        <Activity key={a.id} topic={topic} activity={a} />
      ))}
    </div>
  );
}

/* ---------- Why ---------- */

function Why({ topic, onPredict }: { topic: Topic; onPredict: () => void }) {
  const depth = settings.value.whyDepth;
  const made = topicProgress(topic.id).prediction;
  const text = (id: string) => topic.wonder.choices.find((c) => c.id === id)?.text ?? '';
  return (
    <div class="stack">
      <aside class={`recap${made ? (made.correct ? ' recap--right' : ' recap--wrong') : ''}`}>
        <h3>{t('topic.recapTitle')}</h3>
        {made ? (
          <p>{made.correct ? t('topic.recapRight') : t('topic.recapWrong', { yours: text(made.choice), answer: text(topic.wonder.answer) })}</p>
        ) : (
          <p>
            {t('topic.recapNone')}{' '}
            <button class="linkbtn" onClick={onPredict}>
              {t('topic.recapMake')}
            </button>
          </p>
        )}
      </aside>
      <Segmented
        label={t('topic.whyDepth')}
        value={depth}
        options={[
          { value: 'short', label: t('topic.whyShort') },
          { value: 'deep', label: t('topic.whyDeep') },
        ]}
        onChange={(v) => {
          updateSettings({ whyDepth: v });
          logEvent('why_depth', { topic: topic.id, value: v });
        }}
      />
      <div class="prose">
        {(depth === 'short' ? topic.why.short : topic.why.deep).map((para) => (
          <p key={para}>{para}</p>
        ))}
      </div>
      {topic.why.terms.length > 0 && (
        <details class="fold">
          <summary>{t('topic.terms')}</summary>
          <dl class="terms">
            {topic.why.terms.map((term) => (
              <div key={term.term}>
                <dt>{term.term}</dt>
                <dd>{term.meaning}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
      <details class="fold">
        <summary>{t('topic.sources')}</summary>
        <ul class="sources">
          {topic.sources.map((s) => (
            <li key={s.cite}>
              {s.cite}{' '}
              {s.url && (
                <a class="linkbtn" href={s.url} target="_blank" rel="noopener noreferrer">
                  {new URL(s.url).hostname.replace(/^www\./, '')}
                </a>
              )}
            </li>
          ))}
          <li>{t('topic.sourceBase')}</li>
        </ul>
      </details>
    </div>
  );
}

/* ---------- Uses ---------- */

function Connect({ topic }: { topic: Topic }) {
  return (
    <div class="stack">
      <p class="lead">{topic.connect.lead}</p>
      <ul class="uses">
        {topic.connect.examples.map((e) => (
          <li key={e.name}>
            <h3>{e.name}</h3>
            <p>{e.text}</p>
          </li>
        ))}
      </ul>
      <a class="row row--plain" href={href('/more/walk')}>
        <span class="row__icon">
          <Icon name="try" />
        </span>
        <span class="row__text">
          <span class="row__title">{t('topic.ideaLab')}</span>
          <span class="row__sub">{t('topic.ideaLabBody')}</span>
        </span>
        <Icon name="chevron" size={20} class="row__chev" />
      </a>
    </div>
  );
}

/* ---------- Quiz ---------- */

function Check({ topic }: { topic: Topic }) {
  const saved = topicProgress(topic.id).quiz;
  const [answers, setAnswers] = useState<Record<string, string>>(saved?.answers ?? {});
  const total = topic.quiz.length;
  const answered = Object.keys(answers).length;
  const score = topic.quiz.filter((q) => answers[q.id] === q.answer).length;

  const answer = (item: string, choice: string, correct: boolean) => {
    if (answers[item]) return;
    const next = { ...answers, [item]: choice };
    setAnswers(next);
    logEvent('quiz_answer', { topic: topic.id, item, choice, correct });
    if (Object.keys(next).length === total) {
      const finalScore = topic.quiz.filter((q) => next[q.id] === q.answer).length;
      patchProgress(topic.id, (cur) => ({ ...cur, quiz: { answers: next, score: finalScore, total, at: Date.now() } }));
      logEvent('quiz_done', { topic: topic.id, score: finalScore });
      if (stampCount(topicProgress(topic.id)) === 4) say(t('topic.stampEarned'));
    }
  };
  const again = () => {
    setAnswers({});
    patchProgress(topic.id, (cur) => ({ ...cur, quiz: undefined }));
  };

  return (
    <div class="stack-lg">
      <p class="hint">{t('topic.quizIntro')}</p>
      {topic.quiz.map((q, n) => {
        const mine = answers[q.id];
        return (
          <section key={q.id} class="quiz">
            <h2>
              <span class="quiz__n">{n + 1}</span>
              {q.question}
            </h2>
            <div class="choices">
              {q.choices.map((c) => {
                const state = !mine ? '' : c.id === q.answer ? ' choice--right' : c.id === mine ? ' choice--wrong' : ' choice--dim';
                return (
                  <button key={c.id} class={`choice${state}`} disabled={!!mine} onClick={() => answer(q.id, c.id, c.id === q.answer)}>
                    <span class="choice__dot" aria-hidden="true">
                      {mine && c.id === q.answer && <Icon name="check" size={16} />}
                      {mine && c.id === mine && c.id !== q.answer && <Icon name="close" size={16} />}
                    </span>
                    {c.text}
                  </button>
                );
              })}
            </div>
            {mine && (
              <p class="quiz__why" role="status">
                <strong>{mine === q.answer ? t('topic.quizCorrect') : t('topic.quizWrong')}</strong> {q.why}
              </p>
            )}
          </section>
        );
      })}
      {answered === total && (
        <div class="quiz__result">
          <p class="lead">{t('topic.quizScore', { a: score, b: total })}</p>
          <button class="btn btn--quiet" onClick={again}>
            <Icon name="undo" size={18} />
            {t('topic.quizAgain')}
          </button>
        </div>
      )}
    </div>
  );
}
