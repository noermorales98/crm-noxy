import type { Metadata } from "next";
import { LegalPageView } from "@/src/components/legal/LegalPageView";
import { LEGAL_PAGES } from "@/src/lib/social/legal-content";
import { metaCallbacks } from "@/src/lib/social/server";

export const metadata: Metadata = { title: "Eliminación de datos · Noxy Digital" };
export const dynamic = "force-dynamic";

export default async function Page({ searchParams }: { searchParams: Promise<{ code?: string | string[] }> }) {
  const raw = (await searchParams).code;
  const code = typeof raw === "string" ? raw : "";
  const status = code ? await metaCallbacks().status(code).catch(() => null) : undefined;
  return (
    <>
      {code ? (
        <div className="bg-surface-app px-4 pt-10 sm:px-6">
          <section role="status" aria-live="polite" className="mx-auto max-w-3xl rounded-lg border border-line bg-surface-panel px-4 py-3 text-sm">
            {status === null ? (
              <p>No pudimos consultar el estado ahora. Intenta de nuevo en unos minutos.</p>
            ) : status && status.found ? (
              <p>
                Solicitud recibida el {status.requestedAt}.{" "}
                {status.status === "COMPLETED" ? `Eliminación completada el ${status.completedAt ?? status.requestedAt}.` : "Estamos eliminando tus datos; el plazo máximo es de 30 días."}
              </p>
            ) : (
              <p>No encontramos una solicitud con ese código. Revisa que esté completo o escríbenos.</p>
            )}
          </section>
        </div>
      ) : null}
      <LegalPageView page={LEGAL_PAGES.eliminacion} />
    </>
  );
}
