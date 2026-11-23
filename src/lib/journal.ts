import { signal } from '@preact/signals';
import { strToU8, zipSync } from 'fflate';
import { dbAll, dbClear, dbDelete, dbPut, requestPersistence } from './db';
import { uid } from './persist';
import { journalCount } from './store';

/**
 * The field journal. Entries and their photos are stored in IndexedDB on the
 * device and nowhere else. Photos are kept as ArrayBuffers (not Blobs), which
 * every WebView stores reliably.
 */
export interface JournalEntry {
  id: string;
  createdAt: number;
  updatedAt: number;
  /** Topic id, or undefined for "something else" */
  topic?: string;
  note: string;
  photo?: ArrayBuffer;
  photoType?: string;
  lat?: number;
  lon?: number;
  accuracy?: number;
}

export const entries = signal<JournalEntry[]>([]);
export const journalReady = signal(false);

const urls = new Map<string, { stamp: number; url: string }>();

export async function loadJournal() {
  const all = await dbAll<JournalEntry>('journal');
  entries.value = all.sort((a, b) => b.createdAt - a.createdAt);
  journalCount.value = all.length;
  journalReady.value = true;
}

export function newEntry(topic?: string): JournalEntry {
  const now = Date.now();
  return { id: uid(12), createdAt: now, updatedAt: now, topic, note: '' };
}

export async function saveEntry(entry: JournalEntry) {
  const saved = { ...entry, updatedAt: Date.now() };
  await dbPut('journal', saved);
  if (entries.value.length === 0) void requestPersistence();
  const rest = entries.value.filter((e) => e.id !== saved.id);
  entries.value = [saved, ...rest].sort((a, b) => b.createdAt - a.createdAt);
  journalCount.value = entries.value.length;
}

export async function deleteEntry(id: string) {
  await dbDelete('journal', id);
  const cached = urls.get(id);
  if (cached) {
    URL.revokeObjectURL(cached.url);
    urls.delete(id);
  }
  entries.value = entries.value.filter((e) => e.id !== id);
  journalCount.value = entries.value.length;
}

export async function clearJournal() {
  await dbClear('journal');
  for (const { url } of urls.values()) URL.revokeObjectURL(url);
  urls.clear();
  entries.value = [];
  journalCount.value = 0;
}

/** An object URL for an entry's photo, cached until the entry changes. */
export function photoOf(entry: JournalEntry): string | undefined {
  if (!entry.photo) return undefined;
  const cached = urls.get(entry.id);
  if (cached && cached.stamp === entry.updatedAt) return cached.url;
  if (cached) URL.revokeObjectURL(cached.url);
  const url = URL.createObjectURL(new Blob([entry.photo], { type: entry.photoType ?? 'image/jpeg' }));
  urls.set(entry.id, { stamp: entry.updatedAt, url });
  return url;
}

/** Shrinks a camera photo to at most `max` pixels on its long side and re-encodes it as JPEG. */
export async function shrinkPhoto(file: Blob, max = 1600, quality = 0.82): Promise<{ data: ArrayBuffer; type: string }> {
  const source = await decode(file);
  const scale = Math.min(1, max / Math.max(source.width, source.height));
  const w = Math.max(1, Math.round(source.width * scale));
  const h = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.drawImage(source.image, 0, 0, w, h);
  source.release();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
  if (!blob) throw new Error('encode failed');
  return { data: await blob.arrayBuffer(), type: 'image/jpeg' };
}

async function decode(file: Blob): Promise<{ image: CanvasImageSource; width: number; height: number; release: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return { image: bitmap, width: bitmap.width, height: bitmap.height, release: () => bitmap.close() };
    } catch {
      /* fall back to an <img> below */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = 'async';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('decode failed'));
      img.src = url;
    });
    return { image: img, width: img.naturalWidth, height: img.naturalHeight, release: () => URL.revokeObjectURL(url) };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

/** Everything in the journal as one zip: entries.json plus the photos. */
export async function exportJournal(): Promise<{ name: string; blob: Blob }> {
  const files: Record<string, Uint8Array> = {};
  const list = entries.value.map((e) => {
    const photoFile = e.photo ? `photos/${e.id}.jpg` : undefined;
    if (e.photo && photoFile) files[photoFile] = new Uint8Array(e.photo);
    return {
      id: e.id,
      created: new Date(e.createdAt).toISOString(),
      topic: e.topic ?? null,
      note: e.note,
      photo: photoFile ?? null,
      lat: e.lat ?? null,
      lon: e.lon ?? null,
      accuracy_m: e.accuracy ?? null,
    };
  });
  files['entries.json'] = strToU8(JSON.stringify(list, null, 2));
  const zipped = zipSync(files, { level: 0 }); // JPEGs are already compressed
  const day = new Date().toISOString().slice(0, 10);
  return { name: `cubbon-journal-${day}.zip`, blob: new Blob([zipped as BlobPart], { type: 'application/zip' }) };
}
