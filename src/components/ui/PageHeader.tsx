"use client";

import type { ReactNode } from "react";
import PageControls, { BackLink } from "@/src/components/PageControls";
import { useOptionalHeader } from "@/src/context/HeaderContext";

type PageHeaderProps = {
  title: string;
  /** Título corto para el móvil (<640px) cuando el completo ocupa dos líneas. */
  mobileTitle?: string;
  /** Línea de contexto: dónde está la persona y las cifras clave. */
  subtitle?: ReactNode;
  /** Como máximo una acción primaria; el resto, secundarias. */
  actions?: ReactNode;
  /** Elemento a la izquierda del título (p. ej. el avatar del Inicio). */
  leading?: ReactNode;
  /** Sin separación inferior en móvil (los dos dashboards); desde `sm` es igual que siempre. */
  denseOnMobile?: boolean;
  /**
   * En el móvil el subtítulo se oculta (encabezado de una sola fila). Las pantallas cuyo subtítulo da
   * información que no está en otro sitio (pendientes, avisos, datos de la ficha, saludo) lo mantienen con esto.
   */
  subtitleOnMobile?: boolean;
  /**
   * En el móvil el subtítulo se recorta a dos líneas. Si trae varias frases (el saludo de Inicio: fecha y pendientes),
   * el recorte partía la segunda a la mitad; con esto se muestra entero.
   */
  fullSubtitleOnMobile?: boolean;
};

/** Cuerpo del encabezado: lleva también volver, insignia y controles que la pantalla declara en HeaderContext. */
function Controls({ actions }: { actions?: ReactNode }) {
  return (
    <>
      <PageControls />
      {actions}
    </>
  );
}

export function PageHeader({ title, mobileTitle, subtitle, actions, leading, denseOnMobile = false, subtitleOnMobile = false, fullSubtitleOnMobile = false }: PageHeaderProps) {
  const header = useOptionalHeader();
  const badge = header?.config.titleBadge;
  const hasBadge = badge || badge === 0;
  const hasControls = Boolean(
    header?.config.sortOptions?.length || header?.config.filterGroups?.length || header?.config.addButton || header?.config.actions?.length,
  );
  return (
    // En móvil el título y los botones comparten fila (los botones a la derecha); solo bajan si no caben.
    <header className={`flex flex-wrap items-center gap-x-3 sm:items-end sm:gap-x-6 sm:gap-y-3 sm:pb-5 ${denseOnMobile ? "gap-y-0 pb-0" : "gap-y-2 pb-3"}`}>
      <div className="flex min-w-[5.5rem] flex-1 items-center gap-3 max-sm:min-w-min sm:min-w-[9rem]">
        {header?.config.backHref && <BackLink />}
        {leading}
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h1 className="min-w-0 text-xl max-sm:line-clamp-2 sm:truncate font-semibold sm:text-2xl leading-tight tracking-[-0.02em] text-text-primary">
              {mobileTitle ? (
                <>
                  <span className="sm:hidden">{mobileTitle}</span>
                  <span className="max-sm:hidden">{title}</span>
                </>
              ) : (
                title
              )}
            </h1>
            {hasBadge && (
              <span className={`shrink-0 rounded-full bg-surface-elevated px-2 py-0.5 text-xs font-semibold tabular-nums text-text-secondary ${typeof badge === "string" ? "max-sm:hidden" : ""}`}>{badge}</span>
            )}
          </div>
          {subtitle && (
            <p className={`mt-0.5 text-sm text-text-secondary ${fullSubtitleOnMobile ? "" : "max-sm:line-clamp-2"} ${subtitleOnMobile || fullSubtitleOnMobile ? "" : "max-sm:hidden"}`}>{subtitle}</p>
          )}
        </div>
      </div>
      {(actions || hasControls) && (
        <div className="crm-header-actions flex shrink-0 items-center gap-1.5 sm:flex-wrap sm:gap-2 [&>*]:flex-none">
          {header ? <Controls actions={actions} /> : actions}
        </div>
      )}
    </header>
  );
}
