"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { Add01Icon } from "@hugeicons/core-free-icons";
import { Button, EmptyState, ErrorState, Skeleton } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { matchesText, vaultRequest } from "@/src/lib/vault-ui";
import VaultPasswordRow from "./VaultPasswordRow";
import SocialRow from "./SocialRow";
import { useVaultChanged } from "./useVaultClients";
import SearchField from "./SearchField";
import VaultEntryForm from "./VaultEntryForm";
import type { VaultEntry, VaultFields } from "./constants";

/** Con pocas contraseñas el filtro estorba más de lo que ayuda. */
const FILTER_FROM = 8;

type Kind = "credential" | "social";

function Section({ title, count, addLabel, addRef, onAdd, adding, children }: {
  title: string;
  count: number;
  addLabel: string;
  addRef: RefObject<HTMLButtonElement | null>;
  onAdd: () => void;
  adding: boolean;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-text-primary">
          {title}
          {count > 0 && <span className="ml-2 text-sm font-medium tabular-nums text-text-secondary">{count}</span>}
        </h2>
        <button
          ref={addRef}
          type="button"
          onClick={onAdd}
          disabled={adding}
          className="flex min-h-11 items-center gap-1.5 rounded-control px-3 text-sm font-semibold text-action-ink hover:bg-nav-hover disabled:opacity-50 lg:min-h-9"
        >
          <HugeiconsIcon icon={Add01Icon} size={14} aria-hidden="true" />
          {addLabel}
        </button>
      </div>
      {children}
    </section>
  );
}

const listCls = "divide-y divide-line overflow-hidden rounded-surface border border-line bg-surface-elevated";

/** Accesos de un cliente. Va con `key={clientId}`: al cambiar de cliente no queda nada del anterior a la vista. */
export default function VaultPanel({ clientId }: { clientId: string }) {
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const vaultChanged = useVaultChanged();
  const [entries, setEntries] = useState<VaultEntry[] | null>(null);
  const [loadError, setLoadError] = useState("");
  const [adding, setAdding] = useState<Kind | null>(null);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<string[]>([]);
  const addSocialRef = useRef<HTMLButtonElement>(null);
  const addCredentialRef = useRef<HTMLButtonElement>(null);
  const endpoint = `/api/clients/${clientId}/vault`;

  const load = useCallback(async () => {
    const result = await vaultRequest<VaultEntry[]>("cargar la lista de accesos", endpoint);
    if (result.ok) setEntries(result.data);
    setLoadError(result.ok ? "" : result.error);
  }, [endpoint]);

  useEffect(() => {
    void (async () => { await load(); })();
  }, [load]);

  const focusAdd = (kind: Kind) => requestAnimationFrame(() => (kind === "social" ? addSocialRef : addCredentialRef).current?.focus());

  function closeAdd(kind: Kind) {
    setAdding(null);
    focusAdd(kind);
  }

  async function add(kind: Kind, values: Partial<VaultFields>): Promise<string | null> {
    const body = kind === "social" ? { type: kind, label: values.label, url: values.url } : { type: kind, ...values };
    const result = await vaultRequest<VaultEntry>("guardar el acceso", endpoint, "POST", body);
    if (!result.ok) return result.error;
    setEntries((current) => (kind === "social" ? [...(current ?? []), result.data] : [result.data, ...(current ?? [])]));
    setQuery("");
    closeAdd(kind);
    addToast("Acceso guardado", "success");
    vaultChanged();
    return null;
  }

  async function update(entryId: string, values: Partial<VaultFields>): Promise<string | null> {
    const result = await vaultRequest<VaultEntry>("guardar el cambio", endpoint, "PATCH", { entryId, ...values });
    if (!result.ok) return result.error;
    setEntries((current) => current?.map((entry) => (entry.id === entryId ? result.data : entry)) ?? null);
    addToast("Cambios guardados", "success");
    vaultChanged();
    return null;
  }

  async function remove(entry: VaultEntry, name: string) {
    const result = await vaultRequest(`eliminar «${name}»`, endpoint, "DELETE", { entryId: entry.id });
    // 404: otra persona ya lo borró; el resultado es el mismo.
    if (!result.ok && result.status !== 404) {
      addToast(result.error, "error", { label: "Reintentar", onClick: () => void remove(entry, name) });
      return;
    }
    setEntries((current) => current?.filter((item) => item.id !== entry.id) ?? null);
    focusAdd(entry.type === "social" ? "social" : "credential");
    addToast(`«${name}» eliminado`, "success");
    vaultChanged();
  }

  async function askRemove(entry: VaultEntry, name: string) {
    const what = entry.type === "social" ? "el enlace guardado" : "el usuario, la contraseña y las notas guardadas";
    const yes = await confirm({
      title: `¿Eliminar «${name}»?`,
      description: `Se borra ${what}. No se puede deshacer.`,
      confirmText: "Eliminar",
      variant: "danger",
    });
    if (yes) await remove(entry, name);
  }

  if (loadError) {
    return (
      <div className="rounded-surface border border-line bg-surface-elevated">
        <ErrorState title={loadError} onRetry={() => { setLoadError(""); setEntries(null); void load(); }} />
      </div>
    );
  }
  if (!entries) return <Skeleton shape="rows" count={5} label="Cargando accesos" />;

  // Las notas sueltas antiguas también son accesos: se ven aquí, no solo se cuentan.
  const credentials = entries.filter((entry) => entry.type !== "social");
  const socials = entries.filter((entry) => entry.type === "social");
  // Una fila en edición no se filtra: se perdería lo escrito.
  const canFilter = credentials.length >= FILTER_FROM;
  const visible = canFilter ? credentials.filter((entry) => editing.includes(entry.id) || matchesText(query, entry.label, entry.username, entry.url)) : credentials;

  return (
    <div className="flex flex-col gap-8">
      <Section title="Contraseñas" count={credentials.length} addLabel="Agregar contraseña" addRef={addCredentialRef} onAdd={() => setAdding("credential")} adding={adding !== null}>
        {canFilter && (
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <div className="w-full sm:max-w-sm"><SearchField value={query} onChange={setQuery} label="Filtrar contraseñas por nombre, usuario o página" placeholder="Filtrar contraseñas…" /></div>
            <p role="status" className="text-sm text-text-secondary">{query.trim() ? `${visible.length} de ${credentials.length}` : ""}</p>
          </div>
        )}
        {adding === "credential" && (
          <div className={`${listCls} mb-3`}>
            <VaultEntryForm kind="credential" onCancel={() => closeAdd("credential")} onSubmit={(values) => add("credential", values)} />
          </div>
        )}
        {visible.length > 0 ? (
          <ul className={listCls}>
            {visible.map((entry) => (
              <VaultPasswordRow key={entry.id} entry={entry} onEditing={(on) => setEditing((ids) => (on ? [...ids, entry.id] : ids.filter((id) => id !== entry.id)))} onUpdate={update} onDelete={askRemove} />
            ))}
          </ul>
        ) : credentials.length > 0 ? (
          <div className={listCls}>
            <EmptyState title="Ninguna contraseña coincide" action={<Button variant="secondary" onClick={() => setQuery("")}>Quitar el filtro</Button>} />
          </div>
        ) : adding !== "credential" && (
          <div className={listCls}>
            <EmptyState title="Sin contraseñas guardadas" body="Se guardan cifradas. Las puede ver el equipo con permiso de Bóveda." />
          </div>
        )}
      </Section>

      <Section title="Redes sociales" count={socials.length} addLabel="Agregar red" addRef={addSocialRef} onAdd={() => setAdding("social")} adding={adding !== null}>
        {adding === "social" && (
          <div className={`${listCls} mb-3`}>
            <VaultEntryForm kind="social" onCancel={() => closeAdd("social")} onSubmit={(values) => add("social", values)} />
          </div>
        )}
        {socials.length > 0 ? (
          <ul className={listCls}>
            {socials.map((entry) => (
              <SocialRow key={entry.id} entry={entry} onUpdate={update} onDelete={askRemove} />
            ))}
          </ul>
        ) : adding !== "social" && (
          <p className="rounded-surface border border-line bg-surface-elevated px-4 py-5 text-center text-sm text-text-secondary">Sin redes sociales guardadas.</p>
        )}
      </Section>
    </div>
  );
}
