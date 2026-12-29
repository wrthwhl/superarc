// The two export files. They share one format and differ in who they are for:
// a backup holds everything and is for oneself, a hand-over holds what the sender chose and is for the other person.
import * as z from "zod/mini";
import { InvalidDataError, parse, reportDuplicates, rule } from "./parse.ts";
import { savedRecord, type SavedRecord } from "./record.ts";
import type { RecordStore } from "./store.ts";
import { upgradeRecord } from "./upgrade.ts";

const format = "superarc";
/** Raise it when an older app could no longer read the file, and keep reading the older versions. */
const version = 2;

const exportFile = z
  .strictObject({
    format: z.literal(format),
    version: z.literal(version),
    kind: z.enum(["backup", "hand-over"]),
    exportedAt: z.iso.datetime(),
    records: z.array(savedRecord),
  })
  .check(
    rule((f, report) => {
      reportDuplicates(report, f.records.map((r) => r.id), (i) => ["records", i, "id"]);
      if (f.kind !== "hand-over") return;
      f.records.forEach((r, i) => {
        if (r.type === "assessment" && r.draft) report(["records", i], "an unfinished assessment cannot be handed over");
      });
    }),
  );

export type ExportFile = z.infer<typeof exportFile>;

/** The text of an export file, indented so that a person can read it too. */
export function writeFile(kind: ExportFile["kind"], records: SavedRecord[], exportedAt: Date): string {
  const file: ExportFile = { format, version, kind, exportedAt: exportedAt.toISOString(), records };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Reads the text of an export file. Throws an InvalidDataError that says what is wrong with it. */
export function readFile(text: string): ExportFile {
  const refuse = (problem: string) => new InvalidDataError("Superarc file", [problem]);

  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw refuse("The file is damaged, incomplete or not from Superarc.");
  }
  // The format and version come first. Without them, a list of problems would only confuse.
  const header = z.object({ format: z.literal(format), version: z.int().check(z.gte(1)) }).safeParse(data);
  if (!header.success) throw refuse("The file is not from Superarc.");
  if (header.data.version > version) throw refuse("The file comes from a newer version of Superarc.");

  return parse(exportFile, header.data.version === 1 ? fromVersion1(data) : data, "Superarc file");
}

function fromVersion1(data: unknown): unknown {
  const { records, ...file } = data as { records: unknown };
  return { ...file, version, records: Array.isArray(records) ? records.map(upgradeRecord) : records };
}

export interface ImportResult {
  kind: ExportFile["kind"];
  added: SavedRecord[];
  /** Already saved with the same content. */
  unchanged: SavedRecord[];
  /** Already saved with other content. The saved ones stay as they are. */
  different: SavedRecord[];
}

/**
 * Adds the records of a file to a store and never replaces a saved one. A hand-over may hold fewer notes than
 * its sender has, so taking it over blindly could delete some. A file with any problem changes nothing.
 * What a hand-over adds is marked as received. A backup keeps the marking its records had.
 */
export async function importFile(text: string, store: RecordStore): Promise<ImportResult> {
  const { kind, records } = readFile(text);
  const saved = new Map((await store.list()).map((r) => [r.id, r]));
  const result: ImportResult = { kind, added: [], unchanged: [], different: [] };
  for (const incoming of records) {
    const record: SavedRecord = kind === "hand-over" ? { ...incoming, received: true } : incoming;
    const existing = saved.get(record.id);
    const outcome = !existing ? "added" : content(existing) === content(record) ? "unchanged" : "different";
    result[outcome].push(record);
  }
  if (result.added.length > 0) await store.save(result.added);
  return result;
}

/** For comparing two parsed records. Parsing puts their fields in the same order. Who sent it is not content. */
function content({ received: _, ...record }: SavedRecord): string {
  return JSON.stringify(record);
}
