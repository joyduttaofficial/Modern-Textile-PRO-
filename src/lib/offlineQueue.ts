import type { OfflineQueuedSale } from './types.ts';

const DB_NAME = 'fabricos_offline_v1';
const DB_VERSION = 1;
const STORE_QUEUE = 'pos_queue';
const STORE_CACHE = 'catalog_cache';

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_QUEUE)) {
        db.createObjectStore(STORE_QUEUE, { keyPath: 'idempotencyKey' });
      }
      if (!db.objectStoreNames.contains(STORE_CACHE)) {
        db.createObjectStore(STORE_CACHE, { keyPath: 'tenantId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function enqueueOfflineSale(item: OfflineQueuedSale): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to persist offline sale in IndexedDB:', err);
  }
}

export async function listOfflineSales(tenantId: string): Promise<OfflineQueuedSale[]> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readonly');
      const req = tx.objectStore(STORE_QUEUE).getAll();
      req.onsuccess = () => {
        const all = (req.result as OfflineQueuedSale[]) || [];
        resolve(all.filter((s) => s.tenantId === tenantId));
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function updateOfflineSale(item: OfflineQueuedSale): Promise<void> {
  await enqueueOfflineSale(item);
}

export async function removeOfflineSale(idempotencyKey: string): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_QUEUE, 'readwrite');
      tx.objectStore(STORE_QUEUE).delete(idempotencyKey);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch (err) {
    console.error('Failed to remove offline sale:', err);
  }
}

export async function saveCatalogSnapshot(
  tenantId: string,
  snapshot: Record<string, unknown>
): Promise<void> {
  try {
    const db = await openOfflineDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_CACHE, 'readwrite');
      tx.objectStore(STORE_CACHE).put({
        tenantId,
        savedAt: new Date().toISOString(),
        snapshot,
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Non-fatal offline cache failure
  }
}

export async function loadCatalogSnapshot<T>(tenantId: string): Promise<T | null> {
  try {
    const db = await openOfflineDb();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_CACHE, 'readonly');
      const req = tx.objectStore(STORE_CACHE).get(tenantId);
      req.onsuccess = () => resolve(req.result?.snapshot ?? null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}
