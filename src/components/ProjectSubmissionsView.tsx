"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Link from "next/link";
import SearchField from "@/src/components/vault/SearchField";
import { Button, Chip, EmptyState, ErrorState, LocalDate, Skeleton } from "@/src/components/ui";
import { useLoad } from "@/src/hooks/useLoad";
import { input as inputCls } from "@/src/lib/crm-ui";
import { readExtraFields, type ProjectSubmission } from "@/src/lib/project-submission-types";
import { projectSection } from "@/src/lib/project-ui";
import { matchesText, plural } from "@/src/lib/vault-ui";

type Submissions = { forms: { id: string; name: string }[]; submissions: ProjectSubmission[] };

const PAGE = 50;
const PANEL = "overflow-hidden rounded-surface border border-line bg-surface-elevated";
const REACH = "inline-flex min-h-11 min-w-0 items-center break-all hover:text-text-primary hover:underline lg:min-h-6";

/** Personas registradas en los formularios. La usan la ficha privada y el enlace público (que no trae enlaces a fichas). */
export default function ProjectSubmissionsView({ fetchUrl, initialFormId }: { fetchUrl: string; initialFormId?: string }) {
  const [formId, setFormId] = useState(initialFormId ?? "");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const [forms, setForms] = useState<Submissions["forms"]>([]);
  const { data, error, loading, retry, reload } = useLoad<Submissions>("cargar los registrados", formId ? `${fetchUrl}?formId=${encodeURIComponent(formId)}` : fetchUrl);
  // El filtro se queda en su sitio mientras carga la lista del formulario elegido.
  if (data && data.forms !== forms) setForms(data.forms);

  const query = useDeferredValue(search);
  const found = useMemo(
    () => (data?.submissions ?? []).filter((person) => matchesText(query, `${person.firstName} ${person.lastName ?? ""}`, person.email, person.phone, person.sourceForm?.name, person.extraFields)),
    [data, query],
  );
  const total = data?.submissions.length ?? 0;
  const hidden = Math.max(0, found.length - shown);

  return (
    <div className={projectSection}>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="sm:max-w-sm sm:flex-1">
          <SearchField
            value={search}
            onChange={(value) => {
              setSearch(value);
              setShown(PAGE);
            }}
            label="Buscar registrados"
            placeholder="Buscar por nombre, correo o respuesta"
          />
        </div>
        {(forms.length > 1 || formId) && (
          <select
            aria-label="Formulario"
            value={formId}
            onChange={(event) => {
              setFormId(event.target.value);
              setShown(PAGE);
            }}
            className={`${inputCls} sm:w-auto sm:max-w-64`}
          >
            <option value="">Todos los formularios</option>
            {forms.map((form) => (
              <option key={form.id} value={form.id}>{form.name}</option>
            ))}
          </select>
        )}
        <p role="status" className="text-sm text-text-secondary sm:ml-auto">
          {data ? (query.trim() ? `${found.length} de ${total}` : plural(total, "registro", "registros")) : ""}
        </p>
      </div>

      {data && error && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-warning-soft px-3 py-2 text-sm text-warning">
          <span>Esta lista puede no estar al día. {error}</span>
          <Button size="sm" variant="outline" onClick={() => void reload()}>Reintentar</Button>
        </div>
      )}

      {loading ? (
        <div className={PANEL}><Skeleton shape="rows" count={5} label="Cargando registrados" /></div>
      ) : !data ? (
        <div className={PANEL}><ErrorState title={error} onRetry={retry} /></div>
      ) : found.length === 0 ? (
        <section className={PANEL}>
          {total > 0 ? (
            <EmptyState title="Sin resultados" body={`Nadie coincide con «${query.trim()}».`} action={<Button variant="secondary" onClick={() => setSearch("")}>Borrar búsqueda</Button>} />
          ) : (
            <EmptyState title="Sin registros todavía" body={forms.length ? "Quien llene el formulario saldrá aquí con sus respuestas." : "Este proyecto no tiene formularios. Cuando tenga uno, quien lo llene saldrá aquí."} />
          )}
        </section>
      ) : (
        <ul aria-label="Registrados" className={`${PANEL} divide-y divide-line`}>
          {found.slice(0, shown).map((person) => {
            const name = `${person.firstName} ${person.lastName ?? ""}`.trim();
            const { variant, answers } = readExtraFields(person.extraFields);
            const variantName = person.sourceVariant?.name ?? variant;
            return (
              <li key={person.id} className="px-3.5 py-2.5 sm:px-5">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  {person.href ? (
                    <Link href={person.href} className="inline-flex min-h-11 min-w-0 items-center break-words font-semibold text-text-primary hover:underline lg:min-h-7">{name}</Link>
                  ) : (
                    <span className="min-w-0 break-words font-semibold text-text-primary">{name}</span>
                  )}
                  {person.sourceForm && <Chip>{person.sourceForm.name}</Chip>}
                  {variantName && <Chip>{variantName}</Chip>}
                  <span className="ml-auto text-xs text-text-secondary"><LocalDate iso={person.createdAt} /></span>
                </div>
                {(person.email || person.phone) && (
                  <div className="flex flex-wrap items-center gap-x-4 text-sm text-text-secondary-strong">
                    {person.email && <a href={`mailto:${person.email}`} className={REACH}>{person.email}</a>}
                    {person.phone && <a href={`tel:${person.phone.replace(/[^\d+]/g, "")}`} className={REACH}>{person.phone}</a>}
                  </div>
                )}
                {answers && <p className="mt-1 whitespace-pre-line break-words text-sm text-text-secondary">{answers}</p>}
              </li>
            );
          })}
        </ul>
      )}
      {hidden > 0 && (
        <Button variant="secondary" className="self-center" onClick={() => setShown((count) => count + PAGE)}>Ver más ({hidden})</Button>
      )}
    </div>
  );
}
