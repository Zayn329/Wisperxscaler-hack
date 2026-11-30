import type { KOTTicket, QueuedOfflineRecord } from '../types/ops';

const DB_NAME = 'countervoice_ops_db';
const DB_VERSION = 1;
const STORE_NAME = 'offline_kot_queue';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function enqueueOfflineTicket(ticket: KOTTicket): Promise<QueuedOfflineRecord> {
  const record: QueuedOfflineRecord = {
    id: ticket.id,
    ticket,
    queuedAt: new Date().toISOString(),
    synced: false,
  };

  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Graceful fallback if IndexedDB is restricted in private mode
  }

  return record;
}

export async function getQueuedOfflineTickets(): Promise<QueuedOfflineRecord[]> {
  try {
    const db = await openDb();
    const records = await new Promise<QueuedOfflineRecord[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () => resolve((req.result as QueuedOfflineRecord[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return records;
  } catch {
    return [];
  }
}

export async function markOfflineTicketsSynced(ticketIds: string[]): Promise<void> {
  if (ticketIds.length === 0) return;
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const id of ticketIds) {
        const getReq = store.get(id);
        getReq.onsuccess = () => {
          const rec = getReq.result as QueuedOfflineRecord | undefined;
          if (rec) {
            store.put({
              ...rec,
              synced: true,
              syncedAt: new Date().toISOString(),
              ticket: { ...rec.ticket, syncStatus: 'SYNCED' },
            });
          }
        };
      }
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore storage restriction
  }
}

export async function clearOfflineQueue(): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore
  }
}
