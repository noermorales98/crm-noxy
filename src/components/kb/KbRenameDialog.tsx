"use client";

import { useId, useState } from "react";
import { Button } from "@/src/components/ui";
import { KbDialog } from "@/src/components/kb/KbDialog";
import type { KbTarget } from "@/src/hooks/useKbActions";

export function KbRenameDialog({ page, onRename, onClose }: { page: KbTarget; onRename: (title: string) => Promise<boolean>; onClose: () => void }) {
  const id = useId();
  const [title, setTitle] = useState(page.title);
  const [saving, setSaving] = useState(false);
  const next = title.trim();

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!next || saving) return;
    if (next === page.title) return onClose();
    setSaving(true);
    const ok = await onRename(next);
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <KbDialog
      open
      onClose={onClose}
      title={page.isFolder ? "Renombrar carpeta" : "Renombrar página"}
      className="sm:max-w-md"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
          <Button type="submit" form={id} loading={saving} disabled={!next}>Guardar</Button>
        </>
      }
    >
      <form id={id} onSubmit={(event) => void submit(event)}>
        <label htmlFor={`${id}-title`} className="mb-1 block text-sm font-medium text-text-primary">Nombre</label>
        <input id={`${id}-title`} value={title} onChange={(event) => setTitle(event.target.value)} onFocus={(event) => event.target.select()} className="crm-input w-full" />
      </form>
    </KbDialog>
  );
}
