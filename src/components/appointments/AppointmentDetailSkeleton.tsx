/**
 * Esqueletos del detalle de cita: misma forma que las tarjetas reales (datos · nota · siguientes pasos), para que al
 * cargar no salte nada de sitio. Barras grises con pulso suave; sin pulso si la persona pidió menos movimiento.
 * Solo forma: los textos de carga van en `sr-only` dentro de un `role="status"`.
 */

const bar = "rounded-control bg-surface-sidebar motion-safe:animate-pulse";

function Bar({ className }: { className: string }) {
  return <div aria-hidden="true" className={`${bar} ${className}`} />;
}

function Status({ label, children, className = "" }: { label: string; children: React.ReactNode; className?: string }) {
  // Sin texto no hay nada que anunciar: solo la forma (cuando va dentro del esqueleto de la página).
  if (!label) return <div className={className}>{children}</div>;
  return (
    <div role="status" aria-busy="true" aria-live="polite" className={className}>
      <span className="sr-only">{label}</span>
      {children}
    </div>
  );
}

/** Cabecera: volver, título y las dos acciones. En móvil el título va en la barra superior, aquí solo las acciones. */
export function AppointmentHeaderSkeleton({ container }: { container: string }) {
  return (
    <div aria-hidden="true" className="crm-safe-top shrink-0 border-b border-line bg-surface-elevated">
      <div className={`${container} flex items-center gap-3 py-2 lg:py-2.5`}>
        <Bar className="size-9 rounded-full max-lg:hidden" />
        <Bar className="h-5 w-72 max-lg:hidden" />
        <div className="ml-auto flex items-center gap-2">
          <Bar className="h-11 w-44 rounded-full lg:h-10" />
          <Bar className="h-11 w-20 rounded-full lg:h-10" />
        </div>
      </div>
    </div>
  );
}

/** Columna de datos: estado, con, cuándo, correo y las dos acciones. */
export function InfoCardSkeleton() {
  return (
    <div aria-hidden="true" className="rounded-surface border border-line bg-surface-elevated p-4 sm:p-5">
      <Bar className="h-6 w-24 rounded-full" />
      {["w-3/4", "w-2/3", "w-1/2"].map((w, i) => (
        <div key={i} className="mt-4 space-y-1.5">
          <Bar className="h-3 w-12" />
          <Bar className={`h-4 ${w}`} />
        </div>
      ))}
      <div className="mt-5 space-y-3 border-t border-line pt-4">
        <Bar className="h-4 w-36" />
        <Bar className="h-4 w-32" />
      </div>
    </div>
  );
}

/** Nota: título, fuente, chips de secciones, la primera sección abierta y las demás plegadas. */
export function NoteSkeleton({ label = "Cargando la nota" }: { label?: string }) {
  return (
    <Status label={label}>
      <div aria-hidden="true" className="space-y-4 rounded-surface border border-line bg-surface-elevated p-4 sm:p-6">
        <Bar className="h-6 w-3/4" />
        <Bar className="-mt-1 h-3 w-32" />
        <div className="-mx-4 flex flex-wrap gap-1.5 border-b border-line px-4 pb-4 sm:-mx-6 sm:px-6">
          {["w-28", "w-20", "w-16", "w-16", "w-20", "w-32", "w-24"].map((w, i) => (
            <Bar key={i} className={`h-8 ${w} rounded-full`} />
          ))}
        </div>
        <Bar className="h-4 w-40" />
        <div className="space-y-3 pl-8">
          <Bar className="h-4 w-11/12" />
          <Bar className="h-4 w-4/5" />
          <Bar className="h-4 w-2/3" />
          <Bar className="ml-6 h-4 w-3/5" />
        </div>
        <div className="divide-y divide-line">
          {["w-28", "w-52", "w-48", "w-56"].map((w, i) => (
            <div key={i} className="flex items-center gap-2 py-3.5">
              <Bar className="size-3" />
              <Bar className={`h-4 ${w}`} />
            </div>
          ))}
        </div>
      </div>
    </Status>
  );
}

/** Filas de pasos: título y, debajo, la fecha con «Descartar» y «Agregar». Va dentro de la tarjeta real. */
export function StepRowsSkeleton({ count = 4, label = "Cargando los pasos" }: { count?: number; label?: string }) {
  return (
    <Status label={label}>
      <div aria-hidden="true">
        <div className="flex items-center justify-between px-4 pb-1 pt-3">
          <Bar className="h-3 w-16" />
          <Bar className="h-3 w-28" />
        </div>
        <ul>
          {Array.from({ length: count }, (_, i) => (
            <li key={i} className="border-t border-line px-4 py-3 first:border-t-0">
              <Bar className={`h-4 ${i % 2 ? "w-3/5" : "w-4/5"}`} />
              <div className="mt-2.5 flex items-center gap-2">
                <Bar className="h-3 w-14" />
                <Bar className="ml-auto h-8 w-20 rounded-full" />
                <Bar className="h-8 w-20 rounded-full" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </Status>
  );
}

/** Columna de pasos completa (mientras carga la cita todavía no existe la tarjeta real). */
export function NextStepsSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col rounded-surface border border-line bg-surface-elevated lg:h-full">
      <div className="space-y-1.5 border-b border-line px-4 py-3">
        <Bar className="h-5 w-40" />
        <Bar className="h-3 w-32" />
      </div>
      <StepRowsSkeleton />
    </div>
  );
}

/** Toda la página mientras carga la cita: las tres columnas con su forma real. */
export function AppointmentPageSkeleton({ container }: { container: string }) {
  return (
    <Status
      label="Cargando la cita"
      className={`${container} grid gap-4 pb-24 pt-4 lg:h-full lg:grid-cols-[15rem_minmax(0,1fr)_20rem] lg:gap-5 lg:pb-5 lg:pt-5 xl:grid-cols-[16rem_minmax(0,1fr)_22rem]`}
    >
      <div className="lg:min-h-0">
        <InfoCardSkeleton />
      </div>
      <div aria-hidden="true" className="lg:min-h-0 lg:overflow-hidden">
        <NoteSkeleton label="" />
      </div>
      <div aria-hidden="true" className="lg:min-h-0">
        <NextStepsSkeleton />
      </div>
    </Status>
  );
}
