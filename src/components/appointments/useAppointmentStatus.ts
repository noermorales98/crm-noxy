"use client";

import { useCallback } from "react";
import { useConfirm } from "@/src/context/ConfirmContext";
import { useToast } from "@/src/context/ToastContext";
import { hasEmail } from "@/src/lib/appointment-cancel-email";

type StatusTarget = { id: string; guestName: string; guestEmail?: string | null };

/**
 * Acciones de estado de una cita, iguales en la lista y en el detalle: cambiar estado, cancelar (con aviso opcional
 * al invitado) y eliminar. `onChanged` se llama cuando el servidor aceptó el cambio; `remove` devuelve si se eliminó.
 */
export function useAppointmentStatus(onChanged: () => void) {
  const { addToast } = useToast();
  const { confirm, confirmDetailed } = useConfirm();

  const setStatus = useCallback(
    async (id: string, status: string, done: string, extra: Record<string, unknown> = {}) => {
      try {
        const res = await fetch(`/api/appointments/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ status, ...extra }),
        });
        const data = await res.json().catch(() => null);
        if (!res.ok) {
          addToast(data?.error ? `No se pudo actualizar la cita: ${data.error}` : "No se pudo actualizar la cita. Inténtalo de nuevo.", "error");
          return false;
        }
        const problems = [
          extra.notifyGuest && data?.guestNotified === false ? "No se pudo enviar el aviso por correo." : "",
          data?.googleRemoved === false ? "No se pudo quitar el evento de Google Calendar: bórralo allí a mano." : "",
        ].filter(Boolean);
        addToast(problems.length ? `${done} ${problems.join(" ")}` : done, problems.length ? "warning" : "success");
      } catch {
        addToast("Sin conexión. Revisa tu internet y vuelve a intentarlo.", "error");
        return false;
      }
      onChanged();
      return true;
    },
    [addToast, onChanged],
  );

  const cancel = useCallback(
    async (appt: StatusTarget) => {
      const canNotify = hasEmail(appt.guestEmail);
      const { confirmed, checked } = await confirmDetailed({
        title: "Cancelar cita",
        description: `La cita con ${appt.guestName} quedará como cancelada, se libera su horario y se quita de tu Google Calendar si estaba allí. ${canNotify ? "Si no marcas el aviso, el invitado no se entera." : "No hay correo del invitado: tendrás que avisarle por otro medio."} Podrás reactivarla después.`,
        confirmText: "Cancelar cita",
        cancelText: "Conservar",
        variant: "warning",
        checkbox: canNotify ? { label: `Avisar a ${appt.guestName} por correo` } : undefined,
      });
      if (!confirmed) return false;
      return setStatus(appt.id, "CANCELLED", "Cita cancelada y horario liberado.", { notifyGuest: canNotify && checked });
    },
    [confirmDetailed, setStatus],
  );

  const remove = useCallback(
    async (appt: StatusTarget) => {
      const ok = await confirm({
        title: "Eliminar cita",
        description: "¿Eliminar esta cita permanentemente? No se puede deshacer; se libera el horario y se quita de tu Google Calendar.",
        confirmText: "Eliminar",
        cancelText: "Conservar",
        variant: "danger",
      });
      if (!ok) return false;
      try {
        const res = await fetch(`/api/appointments/${appt.id}`, { method: "DELETE" });
        if (!res.ok) {
          addToast("No se pudo eliminar la cita. Inténtalo de nuevo.", "error");
          return false;
        }
        addToast("Cita eliminada y horario liberado.", "success");
        return true;
      } catch {
        addToast("Sin conexión. Revisa tu internet y vuelve a intentarlo.", "error");
        return false;
      }
    },
    [addToast, confirm],
  );

  return { setStatus, cancel, remove };
}
