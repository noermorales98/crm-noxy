"use client";

import { useState } from "react";
import DeleteClientVaultDialog from "@/src/components/DeleteClientVaultDialog";
import { useToast } from "@/src/context/ToastContext";
import { vaultRequest, type VaultClient } from "@/src/lib/vault-ui";
import { useVaultChanged } from "./useVaultClients";

type Counts = { entries: number; payments: number };

/**
 * Baja de un cliente, desde la Bóveda y desde Suscripciones. Manda los recuentos que se ven; si el servidor tiene más,
 * no borra: la ventana muestra los nuevos y pide confirmar otra vez.
 */
export default function DeleteVaultClient({
  client,
  onClose,
  onDone,
}: {
  client: Pick<VaultClient, "id" | "name" | "entries" | "payments" | "listed">;
  onClose: () => void;
  onDone: (result: "keep" | "delete") => void;
}) {
  const { addToast } = useToast();
  const vaultChanged = useVaultChanged();
  const [counts, setCounts] = useState<Counts>({ entries: client.entries, payments: client.payments ?? 0 });
  const [busy, setBusy] = useState<"keep" | "delete" | null>(null);
  const [error, setError] = useState("");

  async function run(vault: "keep" | "delete") {
    if (busy) return;
    setBusy(vault);
    setError("");
    const url = `/api/clients/${client.id}?vault=${vault}&entries=${counts.entries}&payments=${counts.payments}`;
    const result = await vaultRequest(vault === "keep" ? "quitar al cliente de Suscripciones" : "eliminar al cliente", url, "DELETE");
    setBusy(null);
    if (!result.ok) {
      if (result.status === 409) setCounts(result.data as Counts);
      return setError(result.error);
    }
    addToast(vault === "keep" ? `«${client.name}» ya no está en Suscripciones. Sus accesos siguen en la Bóveda.` : `«${client.name}» eliminado`, "success");
    onClose();
    onDone(vault);
    vaultChanged();
  }

  return (
    <DeleteClientVaultDialog
      name={client.name}
      entries={counts.entries}
      payments={counts.payments}
      listed={client.listed}
      busy={busy}
      error={error}
      onCancel={onClose}
      onKeepVault={() => run("keep")}
      onDeleteVault={() => run("delete")}
    />
  );
}
