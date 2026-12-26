import { parseLeadPersonFromNotes } from "./lead-person.ts";

export type ProjectSubmission = {
  id: string;
  firstName: string;
  lastName: string | null;
  email: string | null;
  phone: string | null;
  createdAt: string;
  sourceForm: { id: string; name: string } | null;
  sourceVariant: { id: string; name: string } | null;
  extraFields: string | null;
  /** Ficha de la persona. Solo en la pantalla privada: el enlace público no la lleva. */
  href?: string;
};

/** Tarea que crea un formulario al recibir un envío: hoy el envío abre un deal, no un contacto. */
export type LeadTask = {
  id: string;
  createdAt: Date;
  description: string | null;
  form: { id: string; name: string } | null;
  deal: { id: string; title: string; notes: string | null; contactId: string | null; contact?: { sourceFormId: string | null; createdAt: Date } | null } | null;
};

/** ¿Ya sale en la lista como contacto? Solo si la ficha nació de este envío: quien ya era contacto y vuelve a escribir es un registro más. */
export const isListedAsContact = (task: LeadTask, formIds: string[]) => {
  const contact = task.deal?.contact;
  return Boolean(contact?.sourceFormId && formIds.includes(contact.sourceFormId) && contact.createdAt >= task.createdAt);
};

/**
 * Lista final. Sin `includeLeads` (enlace público) salen solo los contactos, sin enlaces a fichas, aunque lleguen envíos nuevos:
 * esos llevan datos personales que un enlace ya repartido no enseñaba.
 */
export function mergeSubmissions(contacts: ProjectSubmission[], leads: LeadTask[], opts: { formIds: string[]; includeLeads?: boolean; take?: number }): ProjectSubmission[] {
  if (!opts.includeLeads) return contacts.map(({ href: _href, ...row }) => row);
  const fromLeads = leads.filter((task) => !isListedAsContact(task, opts.formIds)).flatMap((task) => submissionFromLead(task) ?? []);
  const rows = [...contacts, ...fromLeads].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return opts.take ? rows.slice(0, opts.take) : rows;
}

/** Envío nuevo como registro. Los datos de la persona están en las notas de su deal. */
export function submissionFromLead(task: LeadTask): ProjectSubmission | null {
  if (!task.deal) return null;
  const person = parseLeadPersonFromNotes(task.deal.notes, task.deal.title);
  return {
    id: task.id,
    firstName: person?.firstName ?? task.deal.title,
    lastName: person?.lastName ?? null,
    email: person?.email ?? null,
    phone: person?.phone ?? null,
    createdAt: task.createdAt.toISOString(),
    sourceForm: task.form,
    sourceVariant: null,
    extraFields: task.description,
    href: task.deal.contactId ? `/contacts/${task.deal.contactId}` : `/pipeline/${task.deal.id}`,
  };
}

/** Separa la variante de las respuestas y quita los rótulos internos que escribe el formulario. */
export function readExtraFields(value: string | null | undefined): { variant: string | null; answers: string | null } {
  let text = (value ?? "").trim();
  const variant = text.match(/^Variante:[ \t]*(.+)(?:\r?\n|$)/);
  if (variant) text = text.slice(variant[0].length).trim();
  text = text.replace(/^Form Details:\s*/, "").trim();
  return { variant: variant?.[1].trim() || null, answers: isPlaceholderExtraFields(text) ? null : text };
}

export function isPlaceholderExtraFields(value: string | null | undefined): boolean {
  return !value || value === "No additional fields provided.";
}
