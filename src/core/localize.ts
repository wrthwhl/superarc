// Names that depend on the reader's locale. Only for reading: ids decide everything else.
import type { Profile } from "./profile.ts";

/**
 * The profile as one reader sees it, with each name chosen for their language, such as "en-GB".
 * Show this one and save records with it, so that a record holds the words the person read.
 *
 * Pass only the reader's first language. The catalogue's own name is a good answer, not a missing translation, so
 * someone with Dutch first and American English second should get that name and not the American one.
 */
export function localizeProfile(profile: Profile, language: string | undefined): Profile {
  return {
    ...profile,
    levels: profile.levels.map(({ nameByLocale, ...level }) => ({
      ...level,
      name: pick(level.name, nameByLocale, language),
    })),
  };
}

/** The text for the language and region, else for the language alone, else the default. */
function pick(text: string, byLocale: Record<string, string> | undefined, tag: string | undefined): string {
  if (!byLocale || !tag) return text;
  let locale: Intl.Locale;
  try {
    // Adds the most likely region when there is none, so that plain "en" counts as "en-US".
    locale = new Intl.Locale(tag).maximize();
  } catch {
    return text; // Some systems report a language that is not a valid tag, such as "en-US@posix".
  }
  return byLocale[`${locale.language}-${locale.region}`] ?? byLocale[locale.language] ?? text;
}
