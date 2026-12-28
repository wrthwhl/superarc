import type { SavedRecord } from "./record.ts";

/**
 * Where records are kept. The browser's storage is the first implementation, and a server can be another.
 * Every method is asynchronous for that reason, and rejects when it fails.
 */
export interface RecordStore {
  list(): Promise<SavedRecord[]>;
  /** Adds new records and replaces those with the same id. Saves all of them or none. */
  save(records: SavedRecord[]): Promise<void>;
  remove(id: string): Promise<void>;
}
