// The small edition of Zod: the same checks as functions, so that the build keeps only the ones in use.
import * as z from "zod/mini";
import { config } from "zod/mini";
import en from "zod/v4/locales/en.js";

// The small edition has no wording for problems of its own.
config(en());

/** Data from outside does not have the expected shape. `problems` has one line per problem. */
export class InvalidDataError extends Error {
  readonly problems: string[];

  constructor(what: string, problems: string[]) {
    super(`Invalid ${what}:\n${problems.join("\n")}`);
    this.name = "InvalidDataError";
    this.problems = problems;
  }
}

export function parse<T extends z.ZodMiniType>(schema: T, data: unknown, what: string): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new InvalidDataError(
    what,
    result.error.issues.map((i) => (i.path.length > 0 ? `${i.path.join(".")}: ${i.message}` : i.message)),
  );
}

export type Report = (path: PropertyKey[], message: string) => void;

/** A check that looks at the whole value and may report several problems. */
export function rule<T>(look: (value: T, report: Report) => void) {
  return z.check<T>(({ value, issues }) =>
    look(value, (path, message) => issues.push({ code: "custom", input: value, path, message })),
  );
}

/** For any text that a person wrote. Spaces around it are dropped. */
export const filledIn = () => z.string().check(z.trim(), z.minLength(1));

export function reportDuplicates(
  report: Report,
  values: string[],
  pathOf: (index: number) => PropertyKey[],
): void {
  values.forEach((value, i) => {
    if (values.indexOf(value) < i) report(pathOf(i), `${value} appears twice`);
  });
}
