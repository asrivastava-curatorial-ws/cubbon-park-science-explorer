import { useMemo, useState } from 'preact/hooks';
import { evaluation, topics, type LikertItem } from '../content';
import { go, href } from '../lib/router';
import {
  buildExport,
  eventCount,
  joinStudy,
  research,
  saveFeedback,
  saveProfile,
  saveTest,
  susScore,
  withdraw,
  type Profile,
} from '../lib/research';
import { clearJournal } from '../lib/journal';
import { shareFile } from '../lib/platform';
import { resetProgress, say, totals } from '../lib/store';
import { rng } from '../sims/draw';
import { t, tList } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { confirmAction, TopBar } from '../components/ui';

declare const __APP_VERSION__: string;

export function Research({ step }: { step?: string }) {
  const state = research.value;
  if (!state.enrolled) return <Consent />;
  if (step === 'profile') return <ProfileForm />;
  if (step === 'pre' && !state.pre) return <KnowledgeTest which="pre" />;
  if (step === 'post' && state.pre && !state.post) return <KnowledgeTest which="post" />;
  if (step === 'feedback') return <Feedback />;
  return <Dashboard />;
}

/* ---------- Joining ---------- */

function Consent() {
  const [age, setAge] = useState(false);
  const [agree, setAgree] = useState(false);
  const list = (title: string, items: string[]) => (
    <section class="stack-sm">
      <h2>{title}</h2>
      <ul class="bullets">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </section>
  );
  return (
    <div class="more">
      <TopBar title={t('research.title')} parent="/more" />
      <div class="pad stack-lg">
        <section class="stack">
          <p class="lead">{t('research.introLead')}</p>
          <p>{t('research.introBody')}</p>
        </section>
        {list(t('research.whatTitle'), tList('research.what'))}
        {list(t('research.notTitle'), tList('research.not'))}
        <section class="stack-sm">
          <h2>{t('research.howTitle')}</h2>
          <p>{t('research.how')}</p>
        </section>
        <div class="stack-sm">
          <label class="check check--box">
            <input type="checkbox" checked={age} onChange={() => setAge(!age)} />
            <span>{t('research.consentAge')}</span>
          </label>
          <label class="check check--box">
            <input type="checkbox" checked={agree} onChange={() => setAgree(!agree)} />
            <span>{t('research.consentAgree')}</span>
          </label>
        </div>
        <div class="actions">
          <button class="btn btn--primary btn--wide" disabled={!age || !agree} onClick={joinStudy}>
            {t('research.join')}
          </button>
          <a class="btn btn--quiet btn--wide" href={href('/more')}>
            {t('research.notNow')}
          </a>
        </div>
      </div>
    </div>
  );
}

/* ---------- Overview ---------- */

function Dashboard() {
  const state = research.value;
  const opened = totals.value.opened;
  const canPost = !!state.pre && opened >= evaluation.minTopicsBeforePost;

  const share = async () => {
    const file = await buildExport(__APP_VERSION__);
    const outcome = await shareFile(file.name, file.blob);
    if (outcome === 'failed') say(t('share.failed'));
    else if (outcome !== 'cancelled') say(t('research.shared'));
  };
  const leave = async () => {
    if (!(await confirmAction(t('research.withdrawConfirm'), t('research.withdraw')))) return;
    await withdraw();
    say(t('research.withdrawn'));
    go('/more', { replace: true });
  };
  const nextParticipant = async () => {
    if (!(await confirmAction(t('research.nextConfirm'), t('research.nextParticipant')))) return;
    await withdraw();
    await clearJournal();
    resetProgress();
    say(t('research.nextDone'));
    go('/', { replace: true });
  };

  const steps: { key: string; title: string; done: boolean; to?: string; note?: string }[] = [
    { key: 'profile', title: t('research.steps.profile'), done: !!state.profile, to: '/more/research/profile' },
    { key: 'pre', title: t('research.steps.pre'), done: !!state.pre, to: state.pre ? undefined : '/more/research/pre' },
    {
      key: 'explore',
      title: t('research.steps.explore'),
      done: opened >= evaluation.minTopicsBeforePost,
      note: `${t('research.exploreHelp')} ${t('research.exploreCount', { n: opened, total: topics.length })}`,
    },
    {
      key: 'post',
      title: t('research.steps.post'),
      done: !!state.post,
      to: state.post || !canPost ? undefined : '/more/research/post',
      note: state.post ? undefined : !state.pre ? t('research.stepLocked') : canPost ? undefined : t('research.postLocked', { n: evaluation.minTopicsBeforePost }),
    },
    {
      key: 'feedback',
      title: t('research.steps.feedback'),
      done: !!state.feedbackAt,
      to: state.post ? '/more/research/feedback' : undefined,
      note: state.post ? undefined : t('research.stepLocked'),
    },
  ];

  return (
    <div class="more">
      <TopBar title={t('research.title')} parent="/more" />
      <div class="pad stack-lg">
        <section class="code">
          <span class="code__label">{t('research.code')}</span>
          <strong class="code__value">{state.code}</strong>
          <span class="hint">{t('research.codeHelp')}</span>
        </section>

        <ol class="plan">
          {steps.map((s) => (
            <li key={s.key} class={s.done ? 'plan__step plan__step--done' : 'plan__step'}>
              <span class="plan__mark">{s.done && <Icon name="check" size={18} />}</span>
              <span class="plan__text">
                <span class="plan__title">{s.title}</span>
                {s.note && <span class="plan__note">{s.note}</span>}
              </span>
              {s.to ? (
                <a class="btn btn--small" href={href(s.to)}>
                  {s.done ? t('common.edit') : t('research.stepStart')}
                </a>
              ) : s.done ? (
                <span class="plan__state">{t('research.stepDone')}</span>
              ) : null}
            </li>
          ))}
        </ol>

        <section class="stack-sm">
          <h2>{t('research.steps.share')}</h2>
          <p class="hint">{t('research.shareHelp')}</p>
          <button class="btn btn--primary btn--wide" onClick={share}>
            <Icon name="share" size={20} />
            {t('research.shareButton')}
          </button>
          <p class="hint">{t('research.events', { n: eventCount.value })}</p>
        </section>

        <section class="stack-sm">
          <button class="btn btn--quiet" onClick={leave}>
            <Icon name="trash" size={20} />
            {t('research.withdraw')}
          </button>
        </section>

        <section class="stack-sm facilitator">
          <h2>{t('research.facilitatorTitle')}</h2>
          <button class="btn" onClick={nextParticipant}>
            <Icon name="refresh" size={20} />
            {t('research.nextParticipant')}
          </button>
        </section>
      </div>
    </div>
  );
}

/* ---------- About you ---------- */

function Options({ label, options, value, onChange }: { label: string; options: string[]; value?: string; onChange: (v?: string) => void }) {
  return (
    <fieldset class="stack-sm">
      <legend>{label}</legend>
      <div class="options" role="radiogroup" aria-label={label}>
        {[...options, t('research.skip')].map((o, i) => {
          const v = i < options.length ? o : undefined;
          const on = value === v;
          return (
            <button key={o} type="button" role="radio" aria-checked={on} class={on ? 'choice choice--on' : 'choice'} onClick={() => onChange(v)}>
              <span class="choice__dot" aria-hidden="true" />
              {o}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

function ProfileForm() {
  const [p, setP] = useState<Profile>(research.value.profile ?? {});
  return (
    <div class="more">
      <TopBar title={t('research.profileTitle')} parent="/more/research" />
      <div class="pad stack-lg">
        <p class="hint">{t('research.profileHelp')}</p>
        <Options label={t('research.age')} options={tList('research.ages')} value={p.age} onChange={(age) => setP({ ...p, age })} />
        <Options label={t('research.visits')} options={tList('research.visitOptions')} value={p.visits} onChange={(visits) => setP({ ...p, visits })} />
        <Options label={t('research.walked')} options={[t('common.yes'), t('common.no')]} value={p.walked} onChange={(walked) => setP({ ...p, walked })} />
        <button
          class="btn btn--primary btn--wide"
          onClick={() => {
            saveProfile(p);
            go('/more/research', { replace: true });
          }}
        >
          {t('research.submit')}
        </button>
      </div>
    </div>
  );
}

/* ---------- Knowledge test ---------- */

function seedFrom(text: string): number {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Shuffle that is stable for one participant and one sitting, so a reload does not reorder the options. */
function shuffled<T>(items: T[], seed: string): T[] {
  const random = rng(seedFrom(seed));
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function KnowledgeTest({ which }: { which: 'pre' | 'post' }) {
  const code = research.value.code;
  const items = useMemo(() => shuffled(evaluation.knowledge, `${code}-${which}`), [code, which]);
  const [index, setIndex] = useState(-1);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const item = items[index];
  const options = useMemo(() => (item ? shuffled(item.choices, `${code}-${which}-${item.id}`) : []), [item?.id]);

  if (!item) {
    return (
      <div class="more">
        <TopBar title={t(`research.steps.${which}`)} parent="/more/research" />
        <div class="pad stack-lg">
          <p class="lead">{which === 'pre' ? t('research.testIntroPre') : t('research.testIntroPost')}</p>
          <button class="btn btn--primary btn--wide" onClick={() => setIndex(0)}>
            {t('research.stepStart')}
          </button>
        </div>
      </div>
    );
  }

  const choose = (choice: string) => {
    const next = { ...answers, [item.id]: choice };
    setAnswers(next);
    if (index + 1 < items.length) setIndex(index + 1);
    else {
      saveTest(which, next);
      say(t('research.thanks'));
      go('/more/research', { replace: true });
    }
  };

  return (
    <div class="more">
      <TopBar title={t(`research.steps.${which}`)} parent="/more/research" />
      <div class="pad stack">
        <p class="hint">{t('research.question', { a: index + 1, b: items.length })}</p>
        <progress class="meter" max={items.length} value={index} />
        <h2 class="question">{item.question}</h2>
        <div class="choices" key={item.id}>
          {options.map((c) => (
            <button key={c.id} class="choice" onClick={() => choose(c.id)}>
              <span class="choice__dot" aria-hidden="true" />
              {c.text}
            </button>
          ))}
          <button class="choice choice--plain" onClick={() => choose('dont-know')}>
            <span class="choice__dot" aria-hidden="true" />
            {t('research.dontKnow')}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------- Usability and experience ---------- */

function Likert({ item, value, onChange }: { item: LikertItem; value?: number; onChange: (v: number) => void }) {
  const scale = tList('research.scale');
  return (
    <fieldset class="likert">
      <legend>{item.text}</legend>
      <div class="likert__scale" role="radiogroup" aria-label={item.text}>
        {scale.map((label, i) => (
          <button
            key={label}
            type="button"
            role="radio"
            aria-checked={value === i + 1}
            aria-label={label}
            class={value === i + 1 ? 'likert__dot likert__dot--on' : 'likert__dot'}
            onClick={() => onChange(i + 1)}
          >
            {i + 1}
          </button>
        ))}
      </div>
      <div class="likert__ends" aria-hidden="true">
        <span>{scale[0]}</span>
        <span>{scale[scale.length - 1]}</span>
      </div>
    </fieldset>
  );
}

function Feedback() {
  const state = research.value;
  const [sus, setSus] = useState<Record<string, number>>(state.sus ?? {});
  const [exp, setExp] = useState<Record<string, number>>(state.experience ?? {});
  const [comment, setComment] = useState(state.comment ?? '');
  const complete = susScore(sus) != null && evaluation.experience.every((e) => exp[e.id]);
  return (
    <div class="more">
      <TopBar title={t('research.steps.feedback')} parent="/more/research" />
      <div class="pad stack-lg">
        <section class="stack">
          <p class="hint">{t('research.susIntro')}</p>
          {evaluation.sus.map((item) => (
            <Likert key={item.id} item={item} value={sus[item.id]} onChange={(v) => setSus({ ...sus, [item.id]: v })} />
          ))}
        </section>
        <section class="stack">
          <p class="hint">{t('research.expIntro')}</p>
          {evaluation.experience.map((item) => (
            <Likert key={item.id} item={item} value={exp[item.id]} onChange={(v) => setExp({ ...exp, [item.id]: v })} />
          ))}
        </section>
        <label class="field">
          <span class="field__label">
            {t('research.comment')} ({t('common.optional')})
          </span>
          <textarea rows={4} value={comment} placeholder={t('research.commentPlaceholder')} onInput={(e) => setComment((e.currentTarget as HTMLTextAreaElement).value)} />
        </label>
        <button
          class="btn btn--primary btn--wide"
          disabled={!complete}
          onClick={() => {
            saveFeedback(sus, exp, comment);
            say(t('research.thanks'));
            go('/more/research', { replace: true });
          }}
        >
          {t('research.submit')}
        </button>
      </div>
    </div>
  );
}
