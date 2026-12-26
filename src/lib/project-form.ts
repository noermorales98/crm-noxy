/** Datos de un proyecto en su formulario. Vacío = sin vínculo. */
export type ProjectForm = { name: string; description: string; icon: string; companyId: string; clientId: string; contactId: string; emailAccountCompanyId: string };

type Linked = { id: string } | null | undefined;
export type ClientOption = { id: string; name: string; company?: Linked; contact?: Linked };

/**
 * Elegir un cliente rellena su empresa y su contacto si estaban vacíos o venían del cliente anterior.
 * Lo que la persona eligió a mano no se toca, y quitar el cliente no borra nada.
 * `previousId` es el último cliente elegido: tras quitarlo, lo que rellenó sigue siendo suyo y el siguiente lo sustituye.
 */
export function pickClient(form: ProjectForm, clientId: string, clients: readonly ClientOption[], previousId = form.clientId): ProjectForm {
  const before = clients.find((client) => client.id === previousId);
  const next = clients.find((client) => client.id === clientId);
  const fill = (current: string, old: Linked, value: Linked) => (next && (!current || current === old?.id) ? (value?.id ?? "") : current);
  return { ...form, clientId, companyId: fill(form.companyId, before?.company, next?.company), contactId: fill(form.contactId, before?.contact, next?.contact) };
}

const FIELDS = ["name", "description", "icon", "companyId", "contactId", "clientId", "emailAccountCompanyId"] as const;
export type ProjectFields = Partial<Record<(typeof FIELDS)[number], string | null>>;

/** Lee en el servidor lo que llega de un proyecto: solo campos conocidos, sin espacios sobrantes y con nombre válido si viene. */
export function readProjectFields(raw: unknown): { ok: true; data: ProjectFields } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Faltan los datos del proyecto." };
  const source = raw as Record<string, unknown>;
  const data: ProjectFields = {};
  for (const key of FIELDS) {
    const value = source[key];
    if (value === undefined) continue;
    if (value !== null && typeof value !== "string") return { ok: false, error: "Uno de los datos no es válido." };
    data[key] = value?.trim() || null;
  }
  if ("name" in data && !data.name) return { ok: false, error: "Escribe el nombre." };
  if (data.name && data.name.length > 190) return { ok: false, error: "El nombre es demasiado largo." };
  return { ok: true, data };
}
