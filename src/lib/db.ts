/**
 * IndexedDB for the things that are too big or too many for localStorage:
 * journal entries (with photos as Blobs) and the research event log.
 * Falls back to memory if IndexedDB is unavailable, so the app still works.
 */
export type StoreName = 'journal' | 'events';

const DB_NAME = 'science-in-cubbon-park';
const DB_VERSION = 1;

let dbPromise: Promise<IDBDatabase | null> | null = null;
const mem: Record<StoreName, Map<IDBValidKey, unknown>> = { journal: new Map(), events: new Map() };
let memSeq = 0;

function open(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      if (typeof indexedDB === 'undefined') return resolve(null);
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains('journal')) db.createObjectStore('journal', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('events')) db.createObjectStore('events', { autoIncrement: true });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function run<T>(store: StoreName, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  return open().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        if (!db) return resolve(undefined);
        try {
          const tx = db.transaction(store, mode);
          const req = fn(tx.objectStore(store));
          let result: T | undefined;
          req.onsuccess = () => {
            result = req.result;
          };
          tx.oncomplete = () => resolve(result);
          tx.onerror = () => reject(tx.error);
          tx.onabort = () => reject(tx.error);
        } catch (err) {
          reject(err);
        }
      }),
  );
}

async function usingMemory(): Promise<boolean> {
  return (await open()) === null;
}

export async function dbPut<T extends { id: string }>(store: StoreName, value: T): Promise<void> {
  if (await usingMemory()) {
    mem[store].set(value.id, value);
    return;
  }
  await run(store, 'readwrite', (s) => s.put(value));
}

export async function dbAdd(store: StoreName, value: unknown): Promise<void> {
  if (await usingMemory()) {
    mem[store].set(++memSeq, value);
    return;
  }
  await run(store, 'readwrite', (s) => s.add(value));
}

export async function dbGet<T>(store: StoreName, key: IDBValidKey): Promise<T | undefined> {
  if (await usingMemory()) return mem[store].get(key) as T | undefined;
  return (await run(store, 'readonly', (s) => s.get(key))) as T | undefined;
}

export async function dbAll<T>(store: StoreName): Promise<T[]> {
  if (await usingMemory()) return [...mem[store].values()] as T[];
  return ((await run(store, 'readonly', (s) => s.getAll())) ?? []) as T[];
}

export async function dbDelete(store: StoreName, key: IDBValidKey): Promise<void> {
  if (await usingMemory()) {
    mem[store].delete(key);
    return;
  }
  await run(store, 'readwrite', (s) => s.delete(key));
}

export async function dbClear(store: StoreName): Promise<void> {
  mem[store].clear();
  if (await usingMemory()) return;
  await run(store, 'readwrite', (s) => s.clear());
}

/** Ask the browser not to evict our data under storage pressure. Best effort. */
export async function requestPersistence(): Promise<boolean> {
  try {
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}
