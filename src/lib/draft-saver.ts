// Guardado automático de un correo a medias: reglas puras (sin red ni React), una instancia por redactor abierto.
// Los guardados van en fila: nunca hay dos a la vez, así que no se crean dos borradores del mismo correo.

export type DraftSnapshot<F = File> = { to: string; cc: string; subject: string; bodyHtml: string; companyId: string; files: readonly F[] };

export type DraftRequests<F = File> = {
  create: (snapshot: DraftSnapshot<F>) => Promise<string>;
  /** `withFiles` solo cuando cambiaron: volver a subirlos en cada pausa sería lento. Devuelve false si el borrador ya no existe. */
  update: (id: string, snapshot: DraftSnapshot<F>, withFiles: boolean) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
};

export type DraftStatus = "idle" | "saving" | "saved" | "error";

const TEXT = ["to", "cc", "subject", "bodyHtml", "companyId"] as const;
const sameFiles = <F>(a: readonly F[], b: readonly F[]) => a.length === b.length && a.every((file, i) => file === b[i]);
const same = <F>(a: DraftSnapshot<F>, b: DraftSnapshot<F>) => TEXT.every((key) => a[key].trim() === b[key].trim()) && sameFiles(a.files, b.files);
/** Cambiar solo la cuenta de envío no es haber escrito algo. */
const untouched = <F>(a: DraftSnapshot<F>, b: DraftSnapshot<F>) => same({ ...a, companyId: "" }, { ...b, companyId: "" });

export function createDraftSaver<F = File>(start: DraftSnapshot<F>, existingId: string | null, requests: DraftRequests<F>, onStatus: (status: DraftStatus) => void = () => {}) {
  let original = start;
  let current = start;
  let saved = start;
  let id = existingId;
  /** Lo creó este redactor (y no la persona antes): descartar lo borra. */
  let created = false;
  let loadingFiles = false;
  let closed = false;
  let tail: Promise<boolean> = Promise.resolve(true);

  const needsSave = () => !closed && !same(current, saved) && (id !== null || !untouched(current, original));

  const run = async (): Promise<boolean> => {
    if (!needsSave()) return true;
    // Sin cuenta no hay dónde guardarlo, y a medio cargar los adjuntos se perderían.
    if (!current.companyId || loadingFiles) return false;
    const snapshot = current;
    onStatus("saving");
    try {
      if (id && !(await requests.update(id, snapshot, !sameFiles(snapshot.files, saved.files)))) id = null;
      if (!id) {
        id = await requests.create(snapshot);
        created = true;
      }
      saved = snapshot;
      onStatus("saved");
      return true;
    } catch {
      onStatus("error");
      return false;
    }
  };
  const save = () => (tail = tail.then(run));

  return {
    /** Lo que hay ahora en pantalla. */
    update: (snapshot: DraftSnapshot<F>) => {
      current = snapshot;
    },
    setLoadingFiles: (value: boolean) => {
      loadingFiles = value;
    },
    /** Adjuntos del original ya cargados: forman parte del punto de partida, no son un cambio. */
    filesLoaded: (files: readonly F[]) => {
      loadingFiles = false;
      original = { ...original, files };
      saved = { ...saved, files };
      current = { ...current, files: [...files, ...current.files] };
    },
    needsSave,
    save,
    /** Espera al guardado en curso y deja de guardar: para enviar sin que un guardado tardío reviva el borrador. */
    pause: async (): Promise<string | null> => {
      closed = true;
      await tail;
      return id;
    },
    resume: () => {
      closed = false;
    },
    /** Cerrar conservando lo escrito. */
    finish: async (): Promise<"untouched" | "saved" | "failed"> => {
      await tail;
      if (untouched(current, original)) {
        // Se escribió y se borró todo: no queda un borrador vacío.
        if (created && id) await requests.remove(id).catch(() => {});
        else if (id) await save();
        closed = true;
        return "untouched";
      }
      if (!(await save())) return "failed";
      closed = true;
      return "saved";
    },
    /** Cerrar sin conservar: borra lo que se guardó solo, o devuelve el borrador a como estaba al abrirlo. */
    discard: async (): Promise<boolean> => {
      closed = true;
      await tail;
      try {
        if (created && id) await requests.remove(id);
        else if (id && !same(saved, original)) await requests.update(id, original, !sameFiles(saved.files, original.files));
        return true;
      } catch {
        return false;
      }
    },
    hasChanges: () => !untouched(current, original),
    get draftId() {
      return id;
    },
  };
}

export type DraftSaver = ReturnType<typeof createDraftSaver<File>>;
