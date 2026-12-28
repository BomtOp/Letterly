/** Changes that couldn't reach the server wait here, on this computer, until they do. */

const DB_NAME = "letterly-offline-v1";
const STORE = "drafts";

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === "undefined") return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveOfflineDraft(id: string, patch: Record<string, unknown>): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put({ patch, at: Date.now() }, id);
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); resolve(); };
    } catch {
      resolve();
    }
  });
}

export async function loadOfflineDraft(id: string): Promise<{ patch: Record<string, unknown>; at: number } | null> {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE, "readonly");
      const req = tx.objectStore(STORE).get(id);
      tx.oncomplete = tx.onabort = () => db.close();
      req.onsuccess = () => resolve((req.result as { patch: Record<string, unknown>; at: number } | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function clearOfflineDraft(id: string): Promise<void> {
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).delete(id);
      tx.oncomplete = tx.onerror = tx.onabort = () => { db.close(); resolve(); };
    } catch {
      resolve();
    }
  });
}
