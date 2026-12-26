"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { announceVaultChange } from "@/src/lib/vault-ui";
import AddClientModal from "./AddClientModal";
import ImportExistingModal from "./ImportExistingModal";

/** Ventanas «Nuevo cliente» y «Agregar existente», iguales en la lista y en la barra lateral. */
export function useAddClient(onNavigate?: () => void) {
  const router = useRouter();
  const [open, setOpen] = useState<"new" | "existing" | null>(null);

  function added(client: { id: string }) {
    setOpen(null);
    announceVaultChange();
    onNavigate?.();
    router.push(`/boveda/${client.id}`);
  }

  const dialogs = (
    <>
      {open === "new" && <AddClientModal onSuccess={added} onClose={() => setOpen(null)} />}
      {open === "existing" && <ImportExistingModal onSuccess={added} onClose={() => setOpen(null)} />}
    </>
  );
  return { openNew: () => setOpen("new"), openExisting: () => setOpen("existing"), dialogs };
}
