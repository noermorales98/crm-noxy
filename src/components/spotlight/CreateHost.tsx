"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import CompanyDialog, { type CompanyRow } from "@/src/components/companies/CompanyDialog";
import ContactDialog, { type ContactRow } from "@/src/components/contacts/ContactDialog";
import { ManualAppointmentDialog, appointmentPrefill } from "@/src/components/ManualAppointmentDialog";
import EmailComposeDialog from "@/src/components/email/EmailComposeDialog";
import DealDialog from "@/src/components/pipeline/DealDialog";
import ProjectDialog from "@/src/components/ProjectDialog";
import TaskDialog from "@/src/components/tasks/TaskDialog";
import { useCompanyIcons } from "@/src/components/ui/EntityIcon";
import { useToast } from "@/src/context/ToastContext";
import type { CreatePrefill } from "@/src/hooks/useCreateIntent";
import { vaultRequest } from "@/src/lib/vault-ui";

export type CreateRequest = { kind: "tarea" | "contacto" | "empresa" | "cita" | "correo" | "deal" | "proyecto"; prefill?: CreatePrefill };

/** Las ventanas de crear de siempre, abiertas encima de la pantalla en la que estás: crear algo no te saca de ella. */
export default function CreateHost({ request, onClose }: { request: CreateRequest; onClose: () => void }) {
  const { kind, prefill } = request;
  const router = useRouter();
  const { addToast } = useToast();
  const { setIcon } = useCompanyIcons();
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [companies, setCompanies] = useState<CompanyRow[]>([]);

  // Para avisar de un repetido. Si no carga, la ventana funciona igual, sin ese aviso.
  useEffect(() => {
    let cancelled = false;
    if (kind === "contacto") void vaultRequest<ContactRow[]>("cargar los contactos", "/api/contacts").then((result) => !cancelled && result.ok && Array.isArray(result.data) && setContacts(result.data));
    if (kind === "empresa") void vaultRequest<CompanyRow[]>("cargar las empresas", "/api/companies").then((result) => !cancelled && result.ok && Array.isArray(result.data) && setCompanies(result.data));
    return () => {
      cancelled = true;
    };
  }, [kind]);

  const saved = (message: string, href: string) => {
    onClose();
    addToast(message, "success", { label: "Abrir", onClick: () => router.push(href) });
  };

  if (kind === "tarea") return <TaskDialog prefill={prefill} onClose={onClose} onSaved={(task) => saved("Tarea creada.", `/tasks?task=${encodeURIComponent(task.id)}`)} />;
  if (kind === "contacto") return <ContactDialog prefill={prefill} others={contacts} onClose={onClose} onSaved={(contact) => saved("Contacto creado.", `/contacts/${contact.id}`)} />;
  if (kind === "correo") return <EmailComposeDialog to={prefill?.to} onClose={onClose} />;
  if (kind === "deal") return <DealDialog prefill={prefill} onClose={onClose} onSaved={(deal) => saved("Deal creado.", `/pipeline/${deal.id}`)} />;
  if (kind === "proyecto") return <ProjectDialog name={prefill?.title} onClose={onClose} onCreated={(project) => saved("Proyecto creado.", `/projects/${project.id}`)} />;
  if (kind === "empresa")
    return (
      <CompanyDialog
        prefillName={prefill?.name}
        others={companies}
        icon="building"
        onClose={onClose}
        onSaved={(company, icon) => {
          setIcon(company.id, icon);
          saved("Empresa creada.", `/companies/${company.id}`);
        }}
      />
    );
  // La ventana de cita ya avisa al guardar.
  return <ManualAppointmentDialog open prefill={appointmentPrefill(prefill)} onClose={onClose} onCreated={() => {}} />;
}
