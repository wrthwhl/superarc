import type { Profile } from "../core/index.ts";

// Every generated profile becomes part of the build, so a new one needs no change here. The build checks them and
// leaves out what no screen shows. See vite.catalogue.ts.
const files = import.meta.glob<{ profile: Profile }>("../../docs/profiles/*.json", { eager: true, import: "default" });

export const profiles: Profile[] = Object.values(files).map((file) => file.profile);
