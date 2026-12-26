"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import AddClientModal from "./AddClientModal";
import ImportExistingModal from "./ImportExistingModal";
import { useVaultChanged } from "./useVaultClients";

/** Ventanas «Nuevo cliente» y «Agregar existente», iguales en la lista y en la barra lateral. */
export function useAddClient(onNavigate?: () => void) {
  const router = useRouter();
  const vaultChanged = useVaultChanged();
  const [open, setOpen] = useState<"new" | "existing" | null>(null);

  function added(client: { id: string }) {
    setOpen(null);
    onNavigate?.();
    router.push(`/boveda/${client.id}`);
    vaultChanged();
  }

  const dialogs = (
    <>
      {open === "new" && <AddClientModal onSuccess={added} onClose={() => setOpen(null)} />}
      {open === "existing" && <ImportExistingModal onSuccess={added} onClose={() => setOpen(null)} />}
    </>
  );
  return { openNew: () => setOpen("new"), openExisting: () => setOpen("existing"), dialogs };
}
