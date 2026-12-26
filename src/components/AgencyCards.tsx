"use client";

import { useState } from "react";
import { useSession } from "next-auth/react";
import SearchField from "@/src/components/vault/SearchField";
import { Button, Chip, EmptyState } from "@/src/components/ui";
import { monthLabel, type AgencyCard } from "@/src/lib/agency-panel";
import { formatByCurrency } from "@/src/lib/deal-sales";
import { matchesText, vaultRequest } from "@/src/lib/vault-ui";

/** Con pocas marcas se ven todas de un vistazo: el buscador solo estorbaría. */
const SEARCH_FROM = 7;

/** Tarjetas de las marcas. Abrir una, o una de sus cifras, cambia de cuenta y entra en la pantalla que toca. */
export default function AgencyCards({ cards }: { cards: AgencyCard[] }) {
  const { update } = useSession();
  const [query, setQuery] = useState("");
  /** `organizationId` y destino que se están abriendo: solo ese botón muestra la espera. */
  const [opening, setOpening] = useState<{ id: string; path: string } | null>(null);
  const [failure, setFailure] = useState<{ id: string; text: string } | null>(null);

  const open = async (card: AgencyCard, path: string) => {
    if (opening) return;
    setFailure(null);
    if (card.current) return window.location.assign(path);
    setOpening({ id: card.organizationId, path });
    const result = await vaultRequest<unknown>(`abrir ${card.name}`, "/api/organizations/switch", "POST", { organizationId: card.organizationId });
    let text = result.ok ? "" : result.error;
    if (result.ok) {
      try {
        await update({ currentOrganizationId: card.organizationId });
        window.location.assign(path); // recarga completa: ninguna pantalla se queda con datos de la cuenta anterior
        return;
      } catch {
        text = `No se pudo abrir ${card.name}. Inténtalo de nuevo.`;
      }
    }
    setFailure({ id: card.organizationId, text });
    setOpening(null);
  };

  const visible = cards.filter((card) => matchesText(query, card.name));

  return (
    <div className="flex flex-col gap-3">
      {cards.length >= SEARCH_FROM && (
        <div className="sm:max-w-xs">
          <SearchField value={query} onChange={setQuery} label="Buscar marcas" placeholder="Buscar una marca" />
        </div>
      )}
      <p role="status" className="sr-only">{query.trim() ? `${visible.length} de ${cards.length} marcas` : ""}</p>
      {visible.length === 0 ? (
        <section className="overflow-hidden rounded-surface border border-line bg-surface-elevated">
          <EmptyState title="Sin resultados" body={`Ninguna marca coincide con «${query.trim()}».`} action={<Button variant="secondary" onClick={() => setQuery("")}>Borrar búsqueda</Button>} />
        </section>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((card) => {
            const busy = (path: string) => opening?.id === card.organizationId && opening.path === path;
            const metric = { disabled: opening !== null, onOpen: (path: string) => void open(card, path), busy, brand: card.name };
            return (
              <li key={card.organizationId} className="flex min-w-0 flex-col gap-2.5 rounded-surface border border-line bg-surface-elevated p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
                    <h2 className="min-w-0 break-words text-base font-semibold text-text-primary">{card.name}</h2>
                    {card.current && <Chip>Cuenta activa</Chip>}
                  </div>
                  <Button variant="outline" loading={busy("/pipeline")} disabled={opening !== null} onClick={() => void open(card, "/pipeline")} aria-label={`Abrir ${card.name}`}>
                    Abrir
                  </Button>
                </div>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm">
                  <Metric {...metric} label="Deals abiertos" value={card.openDeals} path="/pipeline" />
                  <Metric {...metric} label="Ganados este mes" value={card.wonThisMonth.count} path="/pipeline/historial" hint={card.wonThisMonth.count ? formatByCurrency(card.wonThisMonth.byCurrency) : undefined} />
                  <Metric {...metric} label="Tareas vencidas" value={card.overdueTasks} path="/tasks" tone={card.overdueTasks > 0 ? "text-danger" : undefined} />
                  {/* Sin destino: suma cobros de suscripciones y de deals, que viven en pantallas distintas. */}
                  <Metric {...metric} label="Cobros pendientes" value={card.pendingPayments} tone={card.pendingPayments > 0 ? "text-warning" : undefined} />
                </dl>
                {failure?.id === card.organizationId && <p role="alert" className="rounded-control bg-danger-soft px-3 py-2 text-sm text-danger">{failure.text}</p>}
                <p className="mt-auto border-t border-line pt-2 text-xs text-text-secondary">{closeText(card)}</p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function closeText({ lastClose }: AgencyCard): string {
  if (!lastClose) return "Aún sin cierre mensual.";
  const parts = [`${lastClose.wonCount} ${lastClose.wonCount === 1 ? "ganado" : "ganados"}`];
  if (lastClose.wonCount) parts.push(formatByCurrency(lastClose.won));
  if (lastClose.closingRate !== null) parts.push(`tasa de cierre ${lastClose.closingRate}%`);
  return `Último cierre (${monthLabel(lastClose.month)}): ${parts.join(" · ")}`;
}

type MetricProps = {
  label: string;
  value: number;
  brand: string;
  hint?: string;
  tone?: string;
  path?: string;
  disabled: boolean;
  busy: (path: string) => boolean;
  onOpen: (path: string) => void;
};

/** Una cifra. Con destino y algo que ver, es un botón que abre esa marca en esa pantalla. */
function Metric({ label, value, brand, hint, tone = "text-text-primary", path, disabled, busy, onOpen }: MetricProps) {
  const number = <span className={`text-base font-semibold tabular-nums ${tone}`}>{value}</span>;
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-secondary">{label}</dt>
      <dd>
        {path && value > 0 ? (
          <button
            type="button"
            disabled={disabled}
            aria-busy={busy(path) || undefined}
            onClick={() => onOpen(path)}
            aria-label={`${label} de ${brand}: ${value}. Ver`}
            className="-mx-2 inline-flex min-h-11 min-w-11 items-center rounded-control px-2 underline decoration-text-secondary/50 underline-offset-4 hover:bg-nav-hover disabled:opacity-60 lg:min-h-8"
          >
            {number}
          </button>
        ) : (
          <span className="inline-flex min-h-11 items-center lg:min-h-8">{number}</span>
        )}
        {hint && <span className="block break-words text-xs text-text-secondary">{hint}</span>}
      </dd>
    </div>
  );
}
