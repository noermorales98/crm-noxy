import { uploadIgnored, type UploadSource } from "./kb-upload.ts";

const fileOf = (entry: FileSystemFileEntry) => new Promise<File>((resolve, reject) => entry.file(resolve, reject));

async function childrenOf(entry: FileSystemDirectoryEntry): Promise<FileSystemEntry[]> {
  const reader = entry.createReader();
  const all: FileSystemEntry[] = [];
  // El navegador entrega la carpeta por tandas; la última llega vacía.
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) => reader.readEntries(resolve, reject));
    if (batch.length === 0) return all;
    all.push(...batch);
  }
}

async function walk(entry: FileSystemEntry, parent: string): Promise<UploadSource[]> {
  if (parent && uploadIgnored(entry.name)) return [];
  const path = parent ? `${parent}/${entry.name}` : entry.name;
  if (entry.isFile) return [{ file: await fileOf(entry as FileSystemFileEntry), path }];
  const found: UploadSource[] = [];
  for (const child of await childrenOf(entry as FileSystemDirectoryEntry)) found.push(...(await walk(child, path)));
  return found;
}

/** Lo que se soltó, con las carpetas abiertas. Hay que llamarla dentro del propio evento: después, el navegador vacía los datos. */
export function droppedSources(data: DataTransfer): Promise<UploadSource[]> {
  const loose = [...data.files].map((file) => ({ file, path: file.name }));
  const entries = [...data.items].filter((item) => item.kind === "file").map((item) => item.webkitGetAsEntry?.() ?? null);
  if (!entries.some((entry) => entry?.isDirectory)) return Promise.resolve(loose);
  return Promise.all(entries.map((entry) => (entry ? walk(entry, "") : []))).then((found) => found.flat());
}
