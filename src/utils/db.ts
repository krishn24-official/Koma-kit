/**
 * Tiny IndexedDB wrapper. Stores:
 *  - `templates`: My templates (keyed by `id`)
 *  - `kv`: single values, e.g. the card sheet (out-of-line keys)
 */
const DB_NAME = 'koma-kit';
const VERSION = 2;
export type StoreName = 'templates' | 'kv';

let dbPromise: Promise<IDBDatabase> | null = null;
/** Set while everything is being erased: nothing may be written (or read) again. */
let shutDown = false;

function openDb(): Promise<IDBDatabase> {
  if (shutDown) return Promise.reject(new Error('Storage was erased'));
  dbPromise ??= new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('templates')) {
        db.createObjectStore('templates', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    request.onsuccess = () => {
      const db = request.result;
      // A newer version of the app opened in another tab: let it upgrade instead of
      // keeping it waiting, and open again next time.
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    // An older version of the app in another tab holds the storage open. Keep waiting
    // (giving up would let the empty start screen be saved over the user's work), and say
    // why: it carries on by itself once that tab is closed.
    request.onblocked = () => {
      void import('@/store/useUiStore').then(({ useUiStore }) =>
        useUiStore
          .getState()
          .showToast('Close other Koma Kit tabs to finish loading your saved work', 'info'),
      );
    };
    request.onerror = () => {
      dbPromise = null;
      reject(request.error ?? new Error('Could not open storage'));
    };
  });
  return dbPromise;
}

export async function runDb<T>(
  name: StoreName,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    const request = action(tx.objectStore(name));
    tx.oncomplete = () => resolve(request.result);
    tx.onerror = () => reject(tx.error ?? request.error ?? new Error('Storage error'));
    tx.onabort = () => reject(tx.error ?? new Error('Storage error'));
  });
}

/**
 * Runs several requests in one transaction: all of them happen, or none.
 * `action` queues the requests (and may queue more from their callbacks).
 */
export async function runTx(
  name: StoreName,
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => void,
): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(name, mode);
    action(tx.objectStore(name));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('Storage error'));
    tx.onabort = () => reject(tx.error ?? new Error('Storage error'));
  });
}

/** Asks the browser not to clear saved work when the device runs low on space. */
export const requestPersistence = (): void => {
  void navigator.storage?.persist?.().catch(() => undefined);
};

export const isQuotaError = (e: unknown): boolean =>
  e instanceof DOMException && (e.name === 'QuotaExceededError' || e.code === 22);

/**
 * Deletes this app's database for good (Erase everything). Saves still pending, such as
 * autosave when the page is hidden, fail from now on instead of writing it back.
 */
export async function deleteDatabase(onBlocked: () => void): Promise<void> {
  shutDown = true;
  const open = dbPromise;
  dbPromise = null;
  if (open) (await open.catch(() => null))?.close();
  await new Promise<void>((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(request.error ?? new Error('Could not erase storage'));
    // Another tab has it open: it's deleted once that tab is closed.
    request.onblocked = onBlocked;
  });
}
