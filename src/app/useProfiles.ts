import { useMemo, useSyncExternalStore } from "react";
import { localizeProfile, type Profile } from "../core/index.ts";
import { profiles } from "./catalogue.ts";

/** Every profile in the words for this reader. Follows a change of the browser's language. */
export function useProfiles(): Profile[] {
  // Without a browser there is no reader yet, so a page written at build time gets the default names.
  const language = useSyncExternalStore(subscribe, () => navigator.language, () => undefined);
  return useMemo(() => profiles.map((p) => localizeProfile(p, language)), [language]);
}

function subscribe(onChange: () => void): () => void {
  addEventListener("languagechange", onChange);
  return () => removeEventListener("languagechange", onChange);
}
