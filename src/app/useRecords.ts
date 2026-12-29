import { useCallback, useEffect, useRef, useState } from "react";
import {
  assessmentRecord,
  focusRecord,
  importFile,
  InvalidDataError,
  parseRecords,
  type ImportResult,
  type Profile,
  type SavedRecord,
} from "../core/index.ts";
import { focusDraftKey } from "./review.ts";
import { browserStore } from "./browserStore.ts";

// The only line to change when a server takes over.
const store = browserStore();
/** What was still on its way when a page was closed. A page that closes may only finish work that takes no time. */
const unsavedKey = "superarc:unsaved";

export interface Records {
  /** Undefined until they are read */
  all: SavedRecord[] | undefined;
  /** What went wrong with saving or reading, one line each */
  problems: string[];
  /** Shows the change at once and saves it a moment later, so that typing does not write on every key. */
  keep(record: SavedRecord, profile: Profile): void;
  remove(id: string): Promise<void>;
  importText(text: string): Promise<ImportResult>;
}

/** Everything saved in this browser, and the only way for a page to change it. */
export function useRecords(): Records {
  const [all, setAll] = useState<SavedRecord[]>();
  const [problems, setProblems] = useState<string[]>([]);
  /** Changes that are on the screen, but not saved yet */
  const waiting = useRef(new Map<string, () => SavedRecord>());
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const read = useCallback(async () => {
    try {
      const unsaved = localStorage.getItem(unsavedKey);
      if (unsaved) {
        try {
          await store.save(parseRecords(JSON.parse(unsaved)));
        } finally {
          localStorage.removeItem(unsavedKey);
        }
      }
      const saved = await store.list();
      if (waiting.current.size === 0) setAll(saved);
    } catch (error) {
      setAll((before) => before ?? []);
      setProblems(problemsOf(error));
    }
  }, []);

  const save = useCallback(async () => {
    clearTimeout(timer.current);
    const changed = [...waiting.current];
    if (changed.length === 0) return;
    try {
      await store.save(changed.map(([, record]) => record()));
      // Unless they have changed again meanwhile
      for (const [id, record] of changed) if (waiting.current.get(id) === record) waiting.current.delete(id);
      localStorage.removeItem(unsavedKey);
      setProblems((before) => (before.length > 0 ? [] : before));
    } catch (error) {
      setProblems(["Your last change is not saved.", ...problemsOf(error)]);
    }
  }, []);

  useEffect(() => {
    void read();
    // Another tab may have changed something. And a phone may close a page in the background without a warning.
    const onVisibility = () => void (document.visibilityState === "visible" ? read() : save());
    const onHide = () => {
      if (waiting.current.size === 0) return;
      localStorage.setItem(unsavedKey, JSON.stringify([...waiting.current.values()].map((record) => record())));
      void save();
    };
    document.addEventListener("visibilitychange", onVisibility);
    addEventListener("pagehide", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      removeEventListener("pagehide", onHide);
    };
  }, [read, save]);

  return {
    all,
    problems,
    keep: useCallback((record, profile) => {
      setAll((before = []) => {
        const at = before.findIndex((r) => r.id === record.id);
        return at < 0 ? [...before, record] : before.with(at, record);
      });
      // Checked and trimmed only here. On the screen, a space at the end of a note stays while someone types.
      waiting.current.set(record.id, () =>
        record.type === "focus"
          ? focusRecord(record.id, record.focus, profile)
          : assessmentRecord(record.id, record.assessment, profile, record.draft && "draft"),
      );
      clearTimeout(timer.current);
      timer.current = setTimeout(save, 300);
    }, [save]),
    remove: useCallback(async (id) => {
      waiting.current.delete(id);
      localStorage.removeItem(focusDraftKey(id));
      await store.remove(id);
      await read();
    }, [read]),
    importText: useCallback(async (text) => {
      await save();
      const result = await importFile(text, store);
      await read();
      return result;
    }, [read, save]),
  };
}

export function problemsOf(error: unknown): string[] {
  return error instanceof InvalidDataError ? error.problems : [String(error)];
}

/** Asks the browser to keep the data. Some browsers put the question to the person, so ask only once there is something to keep. */
export function askToKeep(): void {
  void navigator.storage?.persist?.();
}
