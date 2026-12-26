"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ProjectBasics, ProjectLinks, useProjectForm } from "@/src/components/ProjectFields";
import FormError from "@/src/components/vault/FormError";
import { Button, PageHeader } from "@/src/components/ui";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useHeader } from "@/src/context/HeaderContext";
import { useToast } from "@/src/context/ToastContext";
import { vaultRequest } from "@/src/lib/vault-ui";

const HEADING = "text-base font-semibold text-text-primary";

export default function CreateProjectPage() {
  const router = useRouter();
  const { confirm } = useConfirm();
  const { addToast } = useToast();
  const { setConfig, resetState } = useHeader();
  const fields = useProjectForm(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const dirty = Object.keys(fields.changes).length > 0;

  useEffect(() => {
    resetState();
    setConfig({ title: "Nueva entrega", backHref: "/projects", pageHeader: true });
    return () => setConfig({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Cerrar o recargar la pestaña con algo escrito: el navegador pregunta antes.
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  async function cancel() {
    if (dirty && !(await confirm({ title: "¿Descartar lo escrito?", description: "La entrega no se ha creado.", confirmText: "Descartar", cancelText: "Seguir editando", variant: "warning" }))) return;
    router.push("/projects");
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (saving || !fields.check()) return;
    setError("");
    setSaving(true);
    const result = await vaultRequest<{ id: string }>("crear la entrega", "/api/projects", "POST", fields.form);
    if (!result.ok) {
      setSaving(false);
      return setError(result.error);
    }
    // Sigue bloqueado mientras se abre la ficha: un segundo clic crearía otra igual.
    addToast("Entrega creada.", "success");
    router.push(`/projects/${result.data.id}`);
  }

  return (
    <main className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden px-4 pt-5 sm:px-6 sm:pt-6 lg:pb-6">
      <PageHeader title="Nueva entrega" subtitle="Solo el nombre es obligatorio. Lo demás se puede añadir después." subtitleOnMobile />
      <form onSubmit={submit} noValidate className="max-w-5xl rounded-surface border border-line bg-surface-elevated max-lg:rounded-b-none">
        <div className="grid lg:grid-cols-2">
          <section aria-labelledby="project-what" className="flex min-w-0 flex-col gap-4 p-4 sm:p-5">
            <h2 id="project-what" className={HEADING}>Qué es</h2>
            <ProjectBasics fields={fields} />
          </section>
          <section aria-labelledby="project-who" className="flex min-w-0 flex-col gap-4 border-t border-line p-4 sm:p-5 lg:border-l lg:border-t-0">
            <h2 id="project-who" className={HEADING}>Para quién es</h2>
            <ProjectLinks fields={fields} className="sm:grid-cols-2" />
          </section>
        </div>
        {/* En móvil y tableta no hay barra de navegación en esta pantalla: «Crear entrega» queda siempre a la vista. */}
        <div className="flex flex-col gap-3 border-t border-line bg-surface-elevated px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 max-lg:sticky max-lg:bottom-0 max-lg:z-10 sm:px-5 lg:rounded-b-surface lg:pb-3">
          <FormError>{error}</FormError>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" disabled={saving} onClick={() => void cancel()}>Cancelar</Button>
            <Button type="submit" loading={saving}>Crear entrega</Button>
          </div>
        </div>
      </form>
    </main>
  );
}
