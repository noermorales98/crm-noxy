"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { HugeiconsIcon } from "@hugeicons/react";
import { Calendar03Icon, CheckListIcon, UserAdd01Icon, UserIcon } from "@hugeicons/core-free-icons";
import { Button } from "@/src/components/ui";
import { useToast } from "@/src/context/ToastContext";
import { nameParts } from "@/src/lib/email-people";
import { toLocalInput } from "@/src/lib/email-compose";
import { formatWhen, type EmailDetail } from "./types";

type MailPerson = {
  address: string | null;
  canCreate: boolean;
  contact: { id: string; name: string; company: string | null } | null;
  deal: { id: string; title: string; stage: string } | null;
  appointment: { id: string; startTime: string } | null;
};

const LINK = "inline-flex min-h-11 min-w-0 max-w-full items-center gap-1.5 rounded-control text-text-primary underline decoration-line underline-offset-4 hover:decoration-current lg:min-h-7";

/** Quién es esta persona en el CRM, sin salir del correo. Sin permiso de Ventas, o si falla, no ocupa sitio. */
export function MailContextBar({ email, className = "" }: { email: EmailDetail; className?: string }) {
  const { addToast } = useToast();
  const router = useRouter();
  const [person, setPerson] = useState<MailPerson | "loading" | "hidden">("loading");
  const [busy, setBusy] = useState<"contact" | "task" | null>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/emails/${encodeURIComponent(email.id)}/context`)
      .then((res) => (res.ok ? res.json() : "hidden"))
      .catch(() => "hidden")
      .then((data) => {
        if (alive) setPerson(data);
      });
    return () => {
      alive = false;
    };
  }, [email.id]);

  if (person === "hidden" || (person !== "loading" && !person.address)) return null;

  const post = async (url: string, body: object) => {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    if (!res.ok) throw new Error(String(res.status));
    return res.json();
  };
  const createContact = async (found: MailPerson) => {
    setBusy("contact");
    try {
      const { firstName, lastName } = nameParts(email.type === "RECEIVED" ? email.fromName : null, found.address!);
      const created = await post("/api/contacts", { firstName, lastName, email: found.address });
      setPerson({ ...found, canCreate: false, contact: { id: created.id, name: [firstName, lastName].filter(Boolean).join(" "), company: null } });
      addToast("Contacto creado.", "success", { label: "Abrir", onClick: () => router.push(`/contacts/${created.id}`) });
    } catch {
      addToast("No se pudo crear el contacto. Vuelve a intentarlo.", "error");
    } finally {
      setBusy(null);
    }
  };
  const createTask = async (found: MailPerson) => {
    setBusy("task");
    try {
      const task = await post("/api/tasks", {
        title: `Dar seguimiento: ${email.subject || "correo sin asunto"}`,
        dueDate: toLocalInput(new Date()).slice(0, 10),
        contactId: found.contact?.id,
        dealId: found.deal?.id,
      });
      addToast("Tarea creada para hoy.", "success", { label: "Abrir", onClick: () => router.push(`/tasks?task=${task.id}`) });
    } catch {
      addToast("No se pudo crear la tarea. Vuelve a intentarlo.", "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-label="En el CRM" className={`flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 border-b border-line bg-surface-elevated px-4 py-1 text-xs text-text-secondary lg:gap-y-1 lg:px-6 lg:py-2 ${className}`}>
      {person === "loading" ? (
        <span role="status" aria-busy="true" className="h-3 w-48 rounded-control bg-nav-active motion-safe:animate-pulse">
          <span className="sr-only">Buscando a esta persona en el CRM</span>
        </span>
      ) : (
        <>
          {person.contact ? (
            <Link href={`/contacts/${person.contact.id}`} className={LINK}>
              <HugeiconsIcon icon={UserIcon} size={14} aria-hidden="true" className="shrink-0 text-text-secondary" />
              <span className="truncate">{[person.contact.name, person.contact.company].filter(Boolean).join(" · ")}</span>
            </Link>
          ) : (
            <span className="py-1.5">No está en tus contactos</span>
          )}
          {person.deal && (
            <span className="flex min-w-0 max-w-full items-center gap-1">
              Deal:
              <Link href={`/pipeline/${person.deal.id}`} className={LINK}>
                <span className="truncate">{person.deal.title}</span>
              </Link>
              <span className="shrink-0">({person.deal.stage})</span>
            </span>
          )}
          {person.appointment && (
            <Link href={`/appointments/${person.appointment.id}`} className={LINK}>
              <HugeiconsIcon icon={Calendar03Icon} size={14} aria-hidden="true" className="shrink-0 text-text-secondary" />
              <span className="truncate">Cita: {formatWhen(person.appointment.startTime)}</span>
            </Link>
          )}
          <span className="flex items-center gap-1 max-sm:-ml-3 sm:ml-auto">
            {person.canCreate && (
              <Button size="sm" variant="ghost" loading={busy === "contact"} disabled={busy !== null} onClick={() => void createContact(person)}>
                {busy !== "contact" && <HugeiconsIcon icon={UserAdd01Icon} size={14} aria-hidden="true" />}
                Crear contacto
              </Button>
            )}
            <Button size="sm" variant="ghost" loading={busy === "task"} disabled={busy !== null} onClick={() => void createTask(person)}>
              {busy !== "task" && <HugeiconsIcon icon={CheckListIcon} size={14} aria-hidden="true" />}
              Crear tarea
            </Button>
          </span>
        </>
      )}
    </section>
  );
}
