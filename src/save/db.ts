// Persistent saves in IndexedDB: one versioned object per slot, written after changes and when the
// app is hidden, so closing or switching away never loses progress.

const DB = 'yomichi', STORE = 'saves', VERSION = 1;

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, VERSION);
    req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSlot<T>(slot: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(slot);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch { return undefined; }
}

export async function saveSlot<T>(slot: string, value: T): Promise<boolean> {
  try {
    const db = await open();
    return await new Promise<boolean>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(value, slot);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  } catch { return false; }
}

/** Ask the browser not to evict our data under storage pressure (iOS honours this for Home Screen apps). */
export function requestPersistence() { try { void navigator.storage?.persist?.(); } catch { /* not supported */ } }
