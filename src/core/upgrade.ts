/**
 * Brings a record from version 1 of the file format, and of the browser's storage, to version 2. There a behaviour
 * could only have a flag, and nothing said that an assessment was unfinished, because none could be.
 * The result is still unchecked. Anything it does not understand stays as it is, so that the check can report it.
 */
export function upgradeRecord(record: any): unknown {
  if (record?.type !== "assessment" || !Array.isArray(record.assessment?.flags)) return record;
  const { flags, ...assessment } = record.assessment;
  const behaviours = flags.map((f: any) => {
    if (!f || typeof f !== "object") return f;
    const { kind, ...behaviour } = f;
    return { ...behaviour, flag: kind };
  });
  return { ...record, assessment: { ...assessment, behaviours } };
}
