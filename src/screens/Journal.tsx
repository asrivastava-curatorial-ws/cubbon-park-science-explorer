import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { getTopic, topics } from '../content';
import { go, href } from '../lib/router';
import {
  deleteEntry,
  entries,
  exportJournal,
  journalReady,
  newEntry,
  photoOf,
  saveEntry,
  shrinkPhoto,
  type JournalEntry,
} from '../lib/journal';
import { getFix, shareFile, shareText } from '../lib/platform';
import { logEvent } from '../lib/research';
import { say } from '../lib/store';
import { formatDate, formatTime, t } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { confirmAction, Switch, TopBar } from '../components/ui';

const titleOf = (e: JournalEntry) => getTopic(e.topic)?.short ?? t('journal.untitled');

/* ---------- List ---------- */

export function JournalList() {
  const list = entries.value;
  const exportAll = async () => {
    const file = await exportJournal();
    const outcome = await shareFile(file.name, file.blob);
    if (outcome === 'failed') say(t('share.failed'));
    else if (outcome !== 'cancelled') say(t('journal.exported'));
  };
  return (
    <div class="journal">
      <TopBar
        title={t('journal.title')}
        right={
          list.length > 0 && (
            <button class="iconbtn" onClick={exportAll} aria-label={t('journal.exportAll')}>
              <Icon name="download" />
            </button>
          )
        }
      />
      {journalReady.value && list.length === 0 ? (
        <div class="empty pad">
          <Icon name="journal" size={44} />
          <h2>{t('journal.emptyTitle')}</h2>
          <p>{t('journal.emptyBody')}</p>
          <a class="btn btn--primary" href={href('/journal/new')}>
            <Icon name="plus" size={20} />
            {t('journal.addFirst')}
          </a>
        </div>
      ) : (
        <>
          <p class="journal__count pad">{list.length === 1 ? t('journal.countOne') : t('journal.count', { n: list.length })}</p>
          <ul class="entries pad">
            {list.map((e) => {
              const photo = photoOf(e);
              return (
                <li key={e.id}>
                  <a class="entry" href={href(`/journal/${e.id}`)}>
                    <span class="entry__thumb">{photo ? <img src={photo} alt="" loading="lazy" /> : <Icon name="edit" size={26} />}</span>
                    <span class="entry__text">
                      <span class="entry__title">{titleOf(e)}</span>
                      <span class="entry__date">
                        {formatDate(e.createdAt)}, {formatTime(e.createdAt)}
                      </span>
                      {e.note && <span class="entry__note">{e.note}</span>}
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
          <a class="fab" href={href('/journal/new')} aria-label={t('journal.add')}>
            <Icon name="plus" size={28} />
          </a>
        </>
      )}
    </div>
  );
}

/* ---------- New and edit ---------- */

export function JournalEdit({ id, topic }: { id?: string; topic?: string }) {
  const existing = id ? entries.value.find((e) => e.id === id) : undefined;
  const [draft, setDraft] = useState<JournalEntry>(() => existing ?? newEntry(getTopic(topic)?.id));
  const [busy, setBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const cameraInput = useRef<HTMLInputElement>(null);
  const libraryInput = useRef<HTMLInputElement>(null);

  // The entry list loads asynchronously; pick the entry up once it arrives.
  useEffect(() => {
    if (existing && existing.id !== draft.id) setDraft(existing);
  }, [existing?.id]);

  const preview = useMemo(
    () => (draft.photo ? URL.createObjectURL(new Blob([draft.photo], { type: draft.photoType ?? 'image/jpeg' })) : null),
    [draft.photo],
  );
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  const pickPhoto = async (e: Event) => {
    const input = e.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setBusy(true);
    try {
      const { data, type } = await shrinkPhoto(file);
      setDraft((d) => ({ ...d, photo: data, photoType: type }));
    } catch {
      say(t('journal.photoError'));
    } finally {
      setBusy(false);
    }
  };

  const setLocation = async (on: boolean) => {
    if (!on) {
      setDraft((d) => ({ ...d, lat: undefined, lon: undefined, accuracy: undefined }));
      return;
    }
    setLocating(true);
    const fix = await getFix();
    setLocating(false);
    if (typeof fix === 'string') {
      say(t('journal.locationFailed'));
      return;
    }
    setDraft((d) => ({ ...d, lat: fix.lat, lon: fix.lon, accuracy: fix.accuracy }));
    say(t('journal.locationSaved'));
  };

  const save = async () => {
    if (!draft.photo && !draft.note.trim()) {
      say(t('journal.needContent'));
      return;
    }
    setBusy(true);
    await saveEntry({ ...draft, note: draft.note.trim() });
    if (!existing) logEvent('journal_add', { topic: draft.topic, value: draft.photo ? 'photo' : 'note' });
    say(t('journal.saved'));
    go('/journal', { replace: true });
  };

  return (
    <div class="journal">
      <TopBar title={existing ? t('journal.editTitle') : t('journal.newTitle')} parent="/journal" />
      <form
        class="form pad stack"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div class="field">
          <span class="field__label">{t('journal.photo')}</span>
          {preview ? (
            <div class="photo">
              <img src={preview} alt="" />
              <button type="button" class="btn btn--quiet" onClick={() => setDraft((d) => ({ ...d, photo: undefined, photoType: undefined }))}>
                <Icon name="trash" size={18} />
                {t('journal.removePhoto')}
              </button>
            </div>
          ) : (
            <div class="photo__pick">
              <button type="button" class="btn" disabled={busy} onClick={() => cameraInput.current?.click()}>
                <Icon name="camera" size={20} />
                {t('journal.takePhoto')}
              </button>
              <button type="button" class="btn" disabled={busy} onClick={() => libraryInput.current?.click()}>
                <Icon name="image" size={20} />
                {t('journal.choosePhoto')}
              </button>
            </div>
          )}
          <input ref={cameraInput} class="visually-hidden" type="file" accept="image/*" capture="environment" tabIndex={-1} onChange={pickPhoto} data-testid="photo-camera" />
          <input ref={libraryInput} class="visually-hidden" type="file" accept="image/*" tabIndex={-1} onChange={pickPhoto} data-testid="photo-library" />
        </div>

        <label class="field">
          <span class="field__label">{t('journal.what')}</span>
          <select value={draft.topic ?? ''} onChange={(e) => setDraft({ ...draft, topic: (e.currentTarget as HTMLSelectElement).value || undefined })}>
            <option value="">{t('journal.other')}</option>
            {topics.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.short}
              </option>
            ))}
          </select>
        </label>

        <label class="field">
          <span class="field__label">{t('journal.note')}</span>
          <textarea
            rows={5}
            value={draft.note}
            placeholder={t('journal.notePlaceholder')}
            onInput={(e) => setDraft({ ...draft, note: (e.currentTarget as HTMLTextAreaElement).value })}
          />
        </label>

        <Switch
          label={locating ? t('map.locating') : t('journal.location')}
          help={t('journal.locationHelp')}
          on={draft.lat != null}
          onChange={(on) => void setLocation(on)}
        />

        <button type="submit" class="btn btn--primary btn--wide" disabled={busy}>
          {t('common.save')}
        </button>
      </form>
    </div>
  );
}

/* ---------- One entry ---------- */

export function JournalDetail({ id }: { id: string }) {
  const entry = entries.value.find((e) => e.id === id);
  if (!entry) {
    return (
      <div class="journal">
        <TopBar title={t('journal.title')} parent="/journal" />
        {journalReady.value && <p class="pad">{t('common.notFound')}</p>}
      </div>
    );
  }
  const topic = getTopic(entry.topic);
  const photo = photoOf(entry);

  const share = async () => {
    const text = [t('journal.shareText', { what: titleOf(entry) }), entry.note].filter(Boolean).join('\n\n');
    const outcome = entry.photo
      ? await shareFile(`cubbon-park-${entry.id}.jpg`, new Blob([entry.photo], { type: entry.photoType ?? 'image/jpeg' }), text)
      : await shareText(text);
    if (outcome === 'failed') say(t('share.failed'));
    else if (outcome === 'copied') say(t('share.copied'));
  };
  const remove = async () => {
    if (!(await confirmAction(t('journal.deleteConfirm'), t('common.delete')))) return;
    await deleteEntry(entry.id);
    say(t('journal.deleted'));
    go('/journal', { replace: true });
  };

  return (
    <div class="journal">
      <TopBar
        title={titleOf(entry)}
        parent="/journal"
        right={
          <a class="iconbtn" href={href(`/journal/${entry.id}/edit`)} aria-label={t('common.edit')}>
            <Icon name="edit" />
          </a>
        }
      />
      <article class="entry-full">
        {photo && <img class="entry-full__photo" src={photo} alt="" />}
        <div class="pad stack">
          <p class="entry-full__meta">
            {formatDate(entry.createdAt)}, {formatTime(entry.createdAt)}
            {entry.lat != null && (
              <span class="entry-full__loc">
                <Icon name="pin" size={16} />
                {t('journal.hasLocation')}
              </span>
            )}
          </p>
          {entry.note && <p class="entry-full__note">{entry.note}</p>}
          {topic && (
            <a class="row row--plain" href={href(`/topic/${topic.id}`)}>
              <span class="row__text">
                <span class="row__title">{topic.title}</span>
                <span class="row__sub">{topic.principle}</span>
              </span>
              <Icon name="chevron" size={20} class="row__chev" />
            </a>
          )}
          <div class="actions actions--row">
            <button class="btn" onClick={share}>
              <Icon name="share" size={20} />
              {t('common.share')}
            </button>
            <button class="btn btn--quiet" onClick={remove}>
              <Icon name="trash" size={20} />
              {t('common.delete')}
            </button>
          </div>
        </div>
      </article>
    </div>
  );
}
