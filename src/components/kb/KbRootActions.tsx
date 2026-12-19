"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { HugeiconsIcon } from "@hugeicons/react";
import { FileAddIcon, FolderAddIcon } from "@hugeicons/core-free-icons";
import { useKbContext } from "@/src/context/KbContext";

/** Botones «Nueva página» y «Nueva carpeta»: van en la misma línea que el elemento Docs del sidebar. */
export function KbRootActions({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const kb = useKbContext();
  const create = async (isFolder: boolean) => {
    const res = await fetch("/api/kb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: isFolder ? "Nueva carpeta" : "Sin título", isFolder }),
    });
    if (res.ok) {
      const page = await res.json();
      await kb.syncTree({ type: "create", parentId: null });
      if (!isFolder) {
        onNavigate?.();
        router.push(`/kb/${page.id}`);
      }
    }
  };
  // Un solo «+»: aparece al pasar el cursor sobre «Docs» (siempre en táctil) y abre «Nueva página» / «Nueva carpeta».
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  const choose = (isFolder: boolean) => {
    setOpen(false);
    void create(isFolder);
  };
  const item =
    "flex min-h-11 w-full items-center gap-2.5 rounded-control px-2.5 text-left text-sm text-text-primary outline-none transition-colors duration-150 hover:bg-nav-hover focus-visible:bg-nav-hover lg:min-h-9";
  return (
    <div
      ref={rootRef}
      className={`relative transition-opacity duration-150 motion-reduce:transition-none ${open ? "opacity-100" : "opacity-0 focus-within:opacity-100 group-hover/kb:opacity-100 [@media(pointer:coarse)]:opacity-100"}`}
    >
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Crear en Docs"
        title="Crear en Docs"
        className={`flex size-11 items-center justify-center rounded-[8px] text-text-secondary-strong outline-none transition-colors duration-150 hover:bg-surface-elevated hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:size-7 lg:!min-h-7 lg:!min-w-7 ${open ? "bg-surface-elevated text-text-primary" : ""}`}
      >
        <Plus size={15} strokeWidth={2} />
      </button>
      {open && (
        <div role="menu" aria-label="Crear en Docs" className="crm-floating-menu crm-menu-enter absolute right-0 top-full z-[80] mt-1 w-48 rounded-surface border border-line bg-surface-elevated p-1">
          <button type="button" role="menuitem" autoFocus onClick={() => choose(false)} className={item}>
            <HugeiconsIcon icon={FileAddIcon} size={16} aria-hidden="true" className="text-text-secondary" />
            Nueva página
          </button>
          <button type="button" role="menuitem" onClick={() => choose(true)} className={item}>
            <HugeiconsIcon icon={FolderAddIcon} size={16} aria-hidden="true" className="text-text-secondary" />
            Nueva carpeta
          </button>
        </div>
      )}
    </div>
  );
}
