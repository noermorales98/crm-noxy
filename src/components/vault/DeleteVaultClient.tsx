"use client";

import { useState } from "react";
import DeleteClientVaultDialog from "@/src/components/DeleteClientVaultDialog";
import { useToast } from "@/src/context/ToastContext";
import { announceVaultChange, vaultRequest, type VaultClient } from "@/src/lib/vault-ui";

/** Baja de un cliente desde la Bóveda (barra lateral y ficha). `onDeleted` solo se llama si se borró del todo. */
export default function DeleteVaultClient({ client, onClose, onDeleted }: { client: VaultClient; onClose: () => void; onDeleted: () => void }) {
  const { addToast } = useToast();
  const [busy, setBusy] = useState<"keep" | "delete" | null>(null);
  const [error, setError] = useState("");

  async function run(vault: "keep" | "delete") {
    if (busy) return;
    setBusy(vault);
    setError("");
    const result = await vaultRequest(vault === "keep" ? "quitar al cliente de Suscripciones" : "eliminar al cliente", `/api/clients/${client.id}?vault=${vault}`, "DELETE");
    setBusy(null);
    if (!result.ok) return setError(result.error);
    addToast(vault === "keep" ? `«${client.name}» ya no está en Suscripciones. Sus accesos siguen aquí.` : `«${client.name}» eliminado`, "success");
    onClose();
    announceVaultChange();
    if (vault === "delete") onDeleted();
  }

  return (
    <DeleteClientVaultDialog
      name={client.name}
      entries={client.entries}
      payments={client.payments ?? 0}
      listed={client.listed}
      busy={busy}
      error={error}
      onCancel={onClose}
      onKeepVault={() => run("keep")}
      onDeleteVault={() => run("delete")}
    />
  );
}
