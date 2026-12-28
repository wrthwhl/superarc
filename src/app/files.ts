import { InvalidDataError } from "../core/index.ts";

// In Chrome and Edge only, and not yet in TypeScript's browser types.
declare global {
  interface Window {
    showSaveFilePicker?(options: {
      suggestedName: string;
      types: { description: string; accept: Record<string, string[]> }[];
    }): Promise<FileSystemFileHandle>;
  }
}

/**
 * Lets the person save a text file. "saved" means it was written. "started" means the browser took over the
 * download, and only the person can tell whether it arrived. "cancelled" means they chose not to save.
 */
export async function saveFile(name: string, text: string): Promise<"saved" | "started" | "cancelled"> {
  if (window.showSaveFilePicker) {
    let handle: FileSystemFileHandle;
    try {
      handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: "Superarc file", accept: { "application/json": [".json"] } }],
      });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return "cancelled";
      throw error;
    }
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    return "saved";
  }

  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Some browsers read the address only after the click has returned.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return "started";
}

/** The text of a chosen file. Refuses damaged text, which `file.text()` would silently patch up. */
export async function readText(file: File): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new InvalidDataError("Superarc file", ["The file is damaged or not from Superarc."]);
  }
}
