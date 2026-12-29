import { parseRecords, upgradeRecord, type RecordStore } from "../core/index.ts";

const records = "records";

/** Keeps records in this browser, in IndexedDB. Every record is one entry under its id. */
export function browserStore(): RecordStore {
  let opening: Promise<IDBDatabase> | undefined;

  function open(): Promise<IDBDatabase> {
    opening ??= new Promise<IDBDatabase>((resolve, reject) => {
      // Raise the version when saved records need converting to a new shape, and convert them in onupgradeneeded.
      const request = indexedDB.open("superarc", 2);
      request.onupgradeneeded = ({ oldVersion }) => {
        if (oldVersion < 1) return void request.result.createObjectStore(records, { keyPath: "id" });
        const saved = request.transaction!.objectStore(records);
        const all = saved.getAll();
        all.onsuccess = () => all.result.forEach((record) => saved.put(upgradeRecord(record)));
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        // Makes way for a newer version of the app in another tab. The next call opens it again.
        db.onversionchange = () => {
          db.close();
          opening = undefined;
        };
        db.onclose = () => (opening = undefined);
        resolve(db);
      };
    }).catch((error) => {
      opening = undefined; // so the next call tries again
      throw error;
    });
    return opening;
  }

  async function run<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    const db = await open();
    return new Promise((resolve, reject) => {
      // "strict" waits until the data is on disk, not only with the operating system.
      const transaction = db.transaction(records, mode, { durability: "strict" });
      const request = work(transaction.objectStore(records));
      // At once, and not only when the answers are back: the page may be gone by then.
      transaction.commit();
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onabort = () => reject(transaction.error);
    });
  }

  return {
    // Checked like a file, because an older version of the app may have saved it.
    list: async () => parseRecords(await run("readonly", (store) => store.getAll())),
    save: async (changed) => {
      // One transaction: if one record fails, none is saved.
      await run("readwrite", (store) => changed.forEach((record) => store.put(record)));
    },
    remove: async (id) => {
      await run("readwrite", (store) => store.delete(id));
    },
  };
}
