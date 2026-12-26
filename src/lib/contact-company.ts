import { foldText } from "./vault-ui.ts";

type WithCompany = { companyId?: string | null; company?: { id?: string; name: string } | null; companyName?: string | null };

/** Nombre de la empresa de un contacto: la de su ficha o, si no tiene, la escrita a mano. */
export function contactCompany(contact: WithCompany): string | null {
  return contact.company?.name || contact.companyName?.trim() || null;
}

/** Empresa cuya ficha se llama igual que lo escrito, sin mirar tildes ni mayúsculas. */
export function matchCompany<T extends { name: string }>(companies: T[], text: string): T | null {
  const wanted = foldText(text);
  return wanted ? (companies.find((company) => foldText(company.name) === wanted) ?? null) : null;
}

/** Todas las palabras de la búsqueda aparecen en algún campo: «ana acme» encuentra a Ana, de Acme. */
export function matchesWords(query: string, ...fields: (string | null | undefined)[]): boolean {
  const text = foldText(fields.filter(Boolean).join(" "));
  return foldText(query).split(/\s+/).every((word) => text.includes(word));
}

export type CompanyGroup<T> = { key: string; name: string | null; items: T[] };

/** Contactos por empresa, en orden alfabético y con «sin empresa» al final. Dos fichas con el mismo nombre no se mezclan. */
export function groupByCompany<T extends WithCompany>(contacts: T[]): CompanyGroup<T>[] {
  const groups = new Map<string, CompanyGroup<T>>();
  for (const contact of contacts) {
    const name = contactCompany(contact);
    const key = contact.company ? `id:${contact.company.id ?? contact.companyId}` : name ? `texto:${foldText(name)}` : "sin";
    const group = groups.get(key);
    if (group) group.items.push(contact);
    else groups.set(key, { key, name, items: [contact] });
  }
  return [...groups.values()].sort((a, b) => (a.name === null ? 1 : b.name === null ? -1 : a.name.localeCompare(b.name, "es")));
}

/** ¿La base aún no tiene la columna `companyName`? (Prisma P2022) */
export function isMissingColumn(error: unknown): boolean {
  return typeof error === "object" && error !== null && (error as { code?: unknown }).code === "P2022";
}

/**
 * Consulta de contactos que también trae `companyName`. Si la base todavía no tiene la columna, repite sin ella:
 * la pantalla funciona igual, solo que sin nombres escritos a mano. `stored` dice si se pudo pedir.
 */
export async function withCompanyName<T>(run: (omit: { companyName: boolean }) => Promise<T>): Promise<{ data: T; stored: boolean }> {
  try {
    return { data: await run({ companyName: false }), stored: true };
  } catch (error) {
    if (!isMissingColumn(error)) throw error;
    return { data: await run({ companyName: true }), stored: false };
  }
}

const text = (value: unknown) => (typeof value === "string" ? value.trim() || null : value === null ? null : undefined);

export type ContactInput = { firstName?: string; lastName?: string | null; email?: string | null; phone?: string | null; companyId?: string | null; companyName?: string | null; createCompany: boolean };

/** Cuerpo de crear o editar un contacto, limpio. `undefined` = no se toca. Devuelve el texto del fallo si algo no vale. */
export function readContactInput(body: unknown): { ok: true; data: ContactInput } | { ok: false; error: string } {
  const raw = (body && typeof body === "object" ? body : {}) as Record<string, unknown>;
  const firstName = text(raw.firstName);
  if (!firstName) return { ok: false, error: "Escribe el nombre del contacto." };
  const data: ContactInput = {
    firstName,
    lastName: text(raw.lastName),
    email: text(raw.email),
    phone: text(raw.phone),
    companyId: text(raw.companyId),
    companyName: text(raw.companyName),
    createCompany: raw.createCompany === true,
  };
  if ([data.firstName, data.lastName, data.email, data.phone, data.companyName].some((value) => (value?.length ?? 0) > 190)) return { ok: false, error: "Hay un dato demasiado largo: el máximo es 190 letras." };
  // Una ficha manda sobre el nombre escrito: nunca se guardan los dos.
  if (data.companyId) data.companyName = null;
  return { ok: true, data };
}
