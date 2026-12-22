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

// Mirror in localStorage: if IndexedDB is unavailable, evicted or errors, progress still survives.
const mirrorKey = (slot: string) => `yomichi.save.${slot}`;
type Stamped<T> = T & { savedAt?: number };
function readMirror<T>(slot: string): Stamped<T> | undefined {
  try { const s = localStorage.getItem(mirrorKey(slot)); return s ? JSON.parse(s) : undefined; } catch { return undefined; }
}
function writeMirror(slot: string, value: unknown): boolean {
  try { localStorage.setItem(mirrorKey(slot), JSON.stringify(value)); return true; } catch { return false; }
}

/** Loads the newer of the IndexedDB copy and the localStorage mirror. */
export async function loadSlot<T>(slot: string): Promise<T | undefined> {
  const [db, mirror] = [await loadIdb<Stamped<T>>(slot), readMirror<T>(slot)];
  if (!db) return mirror;
  if (!mirror) return db;
  return (mirror.savedAt ?? 0) > (db.savedAt ?? 0) ? mirror : db;
}

async function loadIdb<T>(slot: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, 'readonly').objectStore(STORE).get(slot);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch { return undefined; }
}

export async function saveSlot<T extends object>(slot: string, value: T): Promise<boolean> {
  const stamped = { ...value, savedAt: Date.now() };
  const mirrored = writeMirror(slot, stamped);
  return (await saveIdb(slot, stamped)) || mirrored;
}

async function saveIdb<T>(slot: string, value: T): Promise<boolean> {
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
