import { parseProfile, type Profile } from "../core/index.ts";

// Every generated profile becomes part of the build, so a new one needs no change here.
const files = import.meta.glob("../../docs/profiles/*.json", { eager: true, import: "default" });

export const profiles: Profile[] = Object.values(files).map(parseProfile);
