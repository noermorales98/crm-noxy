import { Skeleton } from "@/src/components/ui";

export default function ClientesLoading() {
  return (
    <main className="crm-mobile-bottom-clearance flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto bg-surface-app px-4 py-5 sm:px-6 sm:py-6">
      <h1 className="text-xl font-semibold leading-tight tracking-[-0.02em] text-text-primary sm:text-2xl">Marcas</h1>
      <Skeleton shape="stats" label="Cargando marcas" />
    </main>
  );
}
