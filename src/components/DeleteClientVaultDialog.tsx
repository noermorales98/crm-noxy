"use client";

import { useRef, useState } from "react";
import { Button, Dialog } from "@/src/components/ui";
import { plural } from "@/src/lib/vault-ui";
import FormError from "@/src/components/vault/FormError";

/**
 * Baja de un cliente. La salida que no pierde nada va primero; borrar dice todo lo que se lleva y, si hay algo que
 * perder, pide marcar una casilla. La usan la Bóveda y Suscripciones.
 */
export default function DeleteClientVaultDialog({
  name,
  entries,
  payments,
  listed,
  busy,
  error,
  onCancel,
  onKeepVault,
  onDeleteVault,
}: {
  name: string;
  entries: number;
  payments: number;
  /** Está en Suscripciones: se puede quitar de ahí sin borrar nada. */
  listed: boolean;
  /** Acción en curso, para mostrar el avance en su botón. */
  busy: "keep" | "delete" | null;
  error: string;
  onCancel: () => void;
  onKeepVault: () => void;
  onDeleteVault: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  const losses = [entries > 0 && plural(entries, "acceso", "accesos"), payments > 0 && plural(payments, "cobro", "cobros")].filter(Boolean).join(" y ");
  // Se guarda qué se aceptó perder: si el recuento cambia, hay que volver a marcar la casilla.
  const [accepted, setAccepted] = useState("");
  const understood = accepted === losses;

  return (
    <Dialog
      title={`Eliminar a «${name}»`}
      onClose={onCancel}
      busy={busy !== null}
      initialFocus={cancelRef}
      footer={<Button ref={cancelRef} variant="secondary" onClick={onCancel} disabled={busy !== null}>Cancelar</Button>}
    >
      <div className="flex flex-col gap-5">
        <FormError>{error}</FormError>
        {listed && (
          <section className="flex flex-col items-start gap-3 border-b border-line pb-5">
            <div>
              <h3 className="text-sm font-semibold">Quitar solo de Suscripciones</h3>
              <p className="mt-1 text-sm text-text-secondary">Queda inactivo y deja de salir en Suscripciones. Sus accesos y cobros se conservan, y sigue en la Bóveda. Desde el CRM no se puede volver a poner en Suscripciones.</p>
            </div>
            <Button variant="secondary" onClick={onKeepVault} loading={busy === "keep"} disabled={busy !== null}>Quitar y conservar todo</Button>
          </section>
        )}
        <section className="flex flex-col items-start gap-3">
          <div>
            <h3 className="text-sm font-semibold">Eliminar para siempre</h3>
            <p className="mt-1 text-sm text-text-secondary">
              {losses ? `Se borra el cliente con ${losses}.` : "Se borra el cliente. No tiene accesos ni cobros guardados."}
              {" "}Sus proyectos, deals y videos se conservan, sin cliente. No se puede deshacer.
            </p>
          </div>
          {losses && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input type="checkbox" checked={understood} onChange={(event) => setAccepted(event.target.checked ? losses : "")} disabled={busy !== null} className="size-4 shrink-0" />
              Entiendo que se pierden {losses}
            </label>
          )}
          <Button variant="danger" onClick={onDeleteVault} loading={busy === "delete"} disabled={busy !== null || !understood}>
            Eliminar para siempre
          </Button>
        </section>
      </div>
    </Dialog>
  );
}
