"use client";

import { useEffect, useState } from "react";
import { Button } from "@/src/components/ui";
import { useKbActions, type KbTarget } from "@/src/hooks/useKbActions";
import { kbRequest } from "@/src/lib/kb-client";

const KEY = "kb-folder-hint:";
/** Con menos texto no se sabe de qué trata. */
const MIN_CHARS = 200;

function wasDismissed(id: string): boolean {
  try {
    return localStorage.getItem(KEY + id) === "1";
  } catch {
    return false;
  }
}

/** Propone una carpeta para un documento suelto en el inicio. No mueve nada sola, y si se descarta no insiste. */
export function KbFolderHint({ page, content, saved }: { page: KbTarget; content: string; saved: boolean }) {
  const { move } = useKbActions();
  const [found, setFound] = useState<{ folderId: string; title: string; reason: string } | null>(null);
  const [dismissed, setDismissed] = useState(() => wasDismissed(page.id));
  const [moving, setMoving] = useState(false);
  const ready = saved && !dismissed && content.trim().length >= MIN_CHARS;

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    void kbRequest<Array<typeof found>>("/api/kb/suggest-folder", "", { method: "POST", body: { pageId: page.id } }).then((result) => {
      // Es una ayuda: si falla, no se dice nada.
      if (!stale && result.ok) setFound(result.data[0] ?? null);
    });
    return () => {
      stale = true;
    };
  }, [ready, page.id]);

  if (!ready || !found) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(KEY + page.id, "1");
    } catch {
      /* sin almacenamiento, volverá a salir */
    }
    setDismissed(true);
  };
  return (
    <div role="status" className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-line bg-surface-sidebar px-4 py-2.5 text-sm text-text-primary">
      <p className="min-w-0 flex-1 basis-72">
        <span className="font-medium">¿Lo guardas en «{found.title || "Sin título"}»?</span> {found.reason}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" loading={moving} onClick={async () => { setMoving(true); await move(page, found.folderId); setMoving(false); }}>Mover</Button>
        <Button size="sm" variant="ghost" onClick={dismiss}>Ahora no</Button>
      </div>
    </div>
  );
}
