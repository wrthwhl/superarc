import { z } from "zod";

/** Data from outside does not have the expected shape. `problems` has one line per problem. */
export class InvalidDataError extends Error {
  readonly problems: string[];

  constructor(what: string, problems: string[]) {
    super(`Invalid ${what}:\n${problems.join("\n")}`);
    this.name = "InvalidDataError";
    this.problems = problems;
  }
}

export function parse<T extends z.ZodType>(schema: T, data: unknown, what: string): z.infer<T> {
  const result = schema.safeParse(data);
  if (result.success) return result.data;
  throw new InvalidDataError(
    what,
    result.error.issues.map((i) => (i.path.length > 0 ? `${i.path.join(".")}: ${i.message}` : i.message)),
  );
}

export function reportDuplicates(
  ctx: z.RefinementCtx,
  values: string[],
  pathOf: (index: number) => PropertyKey[],
): void {
  values.forEach((value, i) => {
    if (values.indexOf(value) < i) ctx.addIssue({ code: "custom", path: pathOf(i), message: `${value} appears twice` });
  });
}
