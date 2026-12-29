import type { Plugin } from "vite";
import { parseProfile } from "./src/core/index.ts";

/**
 * Checks the catalogue's profiles while building, so that no browser has to, and leaves out what no screen shows:
 * the sources and the note about them. They stay in docs/profiles. A screen that shows them must change this first.
 */
export const catalogue: Plugin = {
  name: "catalogue",
  enforce: "pre",
  transform: {
    filter: { id: /\/docs\/profiles\/[^/]+\.json$/ },
    handler(text) {
      const { note: _, requirements, ...profile } = parseProfile(JSON.parse(text));
      const short = requirements.map(({ skill, targets }) => ({ skill: { ...skill, sources: [] }, targets }));
      return { code: JSON.stringify({ profile: { ...profile, requirements: short } }), map: null };
    },
  },
};
