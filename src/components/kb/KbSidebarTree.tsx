"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { ChevronRight, ChevronDown, Plus, Trash2 } from "lucide-react";
import { HugeiconsIcon } from "@hugeicons/react";
import { FileAddIcon, FolderAddIcon } from "@hugeicons/core-free-icons";
import PageIcon from "@/src/components/kb/PageIcon";
import { useKbContext, type KbNode } from "@/src/context/KbContext";
import { fromDroppableId, toDroppableId } from "@/src/lib/kb-tree-dnd";
import { rowClass } from "@/src/components/sidebar-parts";

const ICON_SIZE = 16;

function DeleteModal({
  name,
  onConfirm,
  onCancel,
}: {
  name: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center" onClick={onCancel}>
      <div className="absolute inset-0 bg-brand-obsidian/35" />
      <div className="relative bg-white rounded-lg p-6 w-72 mx-4" onClick={(e) => e.stopPropagation()}>
        <p className="text-sm font-semibold text-text-primary mb-1">¿Eliminar página?</p>
        <p className="text-xs text-text-secondary mb-1 truncate font-medium">&quot;{name}&quot;</p>
        <p className="text-xs text-text-secondary mb-5">Las subpáginas se conservarán pero perderán su padre.</p>
        <div className="flex gap-2">
          <button
            onClick={onCancel}
            className="flex-1 py-2 text-sm text-text-primary rounded-control hover:bg-surface-sidebar transition-colors"
          >
            Cancelar
          </button>
          <button
            onClick={onConfirm}
            className="flex-1 py-2 text-sm bg-red-600 hover:bg-red-700 text-white rounded-lg font-medium transition-colors"
          >
            Eliminar
          </button>
        </div>
      </div>
    </div>
  );
}

function KbCollapsedDropSlot({
  parentId,
  depth,
  isDragging,
  draggingId,
}: {
  parentId: string;
  depth: number;
  isDragging: boolean;
  draggingId: string | null;
}) {
  const dropDisabled = !isDragging || parentId === draggingId;

  return (
    <Droppable droppableId={toDroppableId(parentId)} isDropDisabled={dropDisabled}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.droppableProps}
          style={{ paddingLeft: `${28 + depth * 16}px` }}
          className={`mx-1 flex items-center rounded text-xs text-text-secondary transition-all ${
            dropDisabled
              ? "pointer-events-none h-0 overflow-hidden"
              : snapshot.isDraggingOver
                ? "mb-0.5 h-7 bg-nav-active"
                : "mb-0.5 min-h-7 border border-dashed border-border-subtle bg-nav-hover/50"
          }`}
        >
          {!dropDisabled && <span className="px-2">Soltar en carpeta</span>}
          {provided.placeholder}
        </div>
      )}
    </Droppable>
  );
}

function KbTreeNode({
  page,
  index,
  depth,
  parentId,
  draggingId,
  onNavigate,
}: {
  page: KbNode;
  index: number;
  depth: number;
  parentId: string | null;
  draggingId: string | null;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const kb = useKbContext();
  const rowRef = useRef<HTMLDivElement>(null);
  const isActive = pathname === `/kb/${page.id}`;
  const expanded = kb.isExpanded(page.id);
  const children = kb.getChildren(page.id);
  const loaded = children !== null;
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const hasChildren = page._count.children > 0 || (loaded && (children?.length ?? 0) > 0);
  const isDragging = draggingId !== null;

  useEffect(() => {
    kb.registerActiveNode(page.id, isActive ? rowRef.current : null);
  }, [kb, page.id, isActive]);

  useEffect(() => {
    if (expanded && !loaded) {
      kb.loadChildren(page.id);
    }
  }, [expanded, loaded, page.id, kb]);

  const handleToggle = async (e: React.MouseEvent) => {
    e.preventDefault();
    await kb.toggleExpand(page.id);
  };

  const createChild = async (isFolder = false) => {
    const res = await fetch("/api/kb", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: isFolder ? "Nueva carpeta" : "Sin título", parentId: page.id, isFolder }),
    });
    if (res.ok) {
      const child = await res.json();
      await kb.syncTree({ type: "create", parentId: page.id });
      await kb.ensureExpanded([page.id]);
      if (!isFolder) {
        onNavigate?.();
        router.push(`/kb/${child.id}`);
      }
    }
  };

  const deletePage = async () => {
    await fetch(`/api/kb/${page.id}`, { method: "DELETE" });
    setDeleteConfirm(false);
    await kb.syncTree({ type: "delete", id: page.id, parentId });
    if (pathname === `/kb/${page.id}`) {
      onNavigate?.();
      router.push("/kb");
    }
  };

  // Sangría estilo Craft: la flecha va al borde y cada nivel entra 16 px.
  const rowPad = 6 + depth * 16;

  return (
    <>
      {deleteConfirm && (
        <DeleteModal
          name={page.title || "Sin título"}
          onConfirm={deletePage}
          onCancel={() => setDeleteConfirm(false)}
        />
      )}

      <Draggable draggableId={page.id} index={index}>
        {(provided, snapshot) => (
          <div
            ref={provided.innerRef}
            {...provided.draggableProps}
            className={snapshot.isDragging ? "relative z-50" : undefined}
          >
            <div
              ref={rowRef}
              {...provided.dragHandleProps}
              // Misma fila que el resto de la barra (caja de 44 px, pastilla de 36 px, texto y activo iguales); solo cambia la sangría por nivel.
              className={`${rowClass(isActive)} group cursor-pointer ${snapshot.isDragging ? "rounded-control bg-surface-elevated shadow-md ring-1 ring-border-subtle" : ""}`}
              style={{ paddingLeft: `${rowPad}px`, paddingRight: "8px", gap: "2px" }}
            >
              <button
                onClick={handleToggle}
                aria-label={expanded ? "Contraer" : "Expandir"}
                className={`size-5 min-h-0! min-w-0! flex items-center justify-center shrink-0 rounded-[6px] text-text-secondary transition-colors hover:bg-nav-hover hover:text-text-primary ${
                  !hasChildren ? "opacity-0 pointer-events-none" : ""
                }`}
              >
                {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
              </button>

              <Link href={`/kb/${page.id}`} onClick={onNavigate} className="flex min-w-0 flex-1 items-center gap-2">
                {/* Icono suelto en su color, sin círculo: el árbol se lee por los títulos, no por las insignias. */}
                <span className="flex size-5 shrink-0 items-center justify-center">
                  <PageIcon
                    emoji={page.emoji}
                    iconColor={page.iconColor}
                    iconBg={page.iconBg}
                    isFolder={page.isFolder}
                    size={ICON_SIZE}
                  />
                </span>
                <span className="truncate">{page.title || "Sin título"}</span>
              </Link>

              <div
                className="absolute right-1 top-1/2 flex -translate-y-1/2 items-center gap-0.5 rounded-control bg-surface-sidebar pl-1 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100"
              >
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    createChild(false);
                  }}
                  className="w-5 h-5 min-h-0! min-w-0! flex items-center justify-center rounded text-text-secondary hover:text-text-primary hover:bg-nav-hover"
                  title="Nueva página"
                >
                  <Plus size={11} />
                </button>
                {page.isFolder && (
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      createChild(true);
                    }}
                    className="w-5 h-5 min-h-0! min-w-0! flex items-center justify-center rounded text-text-secondary hover:text-text-primary hover:bg-nav-hover"
                    title="Nueva carpeta"
                  >
                    <HugeiconsIcon icon={FolderAddIcon} size={11} color="currentColor" />
                  </button>
                )}
                <button
                  onClick={(e) => {
                    e.preventDefault();
                    setDeleteConfirm(true);
                  }}
                  className="w-5 h-5 min-h-0! min-w-0! flex items-center justify-center rounded text-text-secondary hover:text-red-600 hover:bg-red-50"
                  title="Eliminar"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>
          </div>
        )}
      </Draggable>

      {!expanded && page.isFolder && (
        <KbCollapsedDropSlot
          parentId={page.id}
          depth={depth}
          isDragging={isDragging}
          draggingId={draggingId}
        />
      )}

      {expanded && (
        <KbDroppableList
          parentId={page.id}
          items={loaded ? (children ?? []) : []}
          depth={depth + 1}
          draggingId={draggingId}
          isLoading={!loaded}
          onNavigate={onNavigate}
        />
      )}
    </>
  );
}

function KbDroppableList({
  parentId,
  items,
  depth,
  draggingId,
  isLoading,
  onNavigate,
}: {
  parentId: string | null;
  items: KbNode[];
  depth: number;
  draggingId: string | null;
  isLoading?: boolean;
  onNavigate?: () => void;
}) {
  const droppableId = toDroppableId(parentId);
  const emptyPad = 34 + depth * 16;

  return (
    <Droppable droppableId={droppableId}>
      {(provided, snapshot) => (
        <div
          ref={provided.innerRef}
          {...provided.droppableProps}
          className={`min-h-[2px] transition-colors ${
            snapshot.isDraggingOver ? "rounded-lg bg-nav-hover/60" : ""
          }`}
        >
          {isLoading ? (
            <div
              className="mx-3 h-9 rounded-control bg-nav-hover animate-pulse"
              style={{ marginLeft: `${6 + depth * 16}px` }}
            />
          ) : items.length === 0 && !snapshot.isDraggingOver ? (
            <p className="py-2 text-xs italic text-text-secondary" style={{ paddingLeft: `${emptyPad}px` }}>
              Vacío
            </p>
          ) : (
            items.map((page, index) => (
              <KbTreeNode
                key={page.id}
                page={page}
                index={index}
                depth={depth}
                parentId={parentId}
                draggingId={draggingId}
                onNavigate={onNavigate}
              />
            ))
          )}
          {provided.placeholder}
        </div>
      )}
    </Droppable>
  );
}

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

export default function KbSidebarTree({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const kb = useKbContext();
  const [draggingId, setDraggingId] = useState<string | null>(null);

  const createRoot = async (isFolder = false) => {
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

  const onDragEnd = useCallback(
    (result: DropResult) => {
      const { destination, source, draggableId } = result;

      const clearDrag = () => setDraggingId(null);

      if (!destination) {
        clearDrag();
        return;
      }
      if (source.droppableId === destination.droppableId && source.index === destination.index) {
        clearDrag();
        return;
      }

      // Defer tree updates until @hello-pangea/dnd finishes its drag lifecycle.
      requestAnimationFrame(() => {
        clearDrag();
        requestAnimationFrame(() => {
          void kb.movePage({
            id: draggableId,
            fromParentId: fromDroppableId(source.droppableId),
            toParentId: fromDroppableId(destination.droppableId),
            fromIndex: source.index,
            toIndex: destination.index,
          });
        });
      });
    },
    [kb]
  );

  return (
    <div className="flex flex-col">
      <div className="max-h-[60dvh] overflow-y-auto py-1">
        {kb.rootLoading && kb.rootPages.length === 0 ? (
          <div className="flex flex-col gap-1 px-3 pt-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-9 rounded-control bg-nav-hover animate-pulse" />
            ))}
          </div>
        ) : kb.rootPages.length === 0 ? (
          <div className="text-center py-8">
            <p className="text-xs text-text-secondary mb-2">Sin páginas</p>
            <button
              onClick={() => createRoot(false)}
              className="text-xs text-action-ink font-medium underline"
            >
              Crear primera página
            </button>
          </div>
        ) : (
          <DragDropContext
            onDragStart={(start) => setDraggingId(start.draggableId)}
            onDragEnd={onDragEnd}
          >
            <KbDroppableList
              parentId={null}
              items={kb.rootPages}
              depth={0}
              draggingId={draggingId}
              onNavigate={onNavigate}
            />
          </DragDropContext>
        )}
      </div>
    </div>
  );
}
