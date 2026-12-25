"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DragDropContext, Droppable, Draggable, type DropResult } from "@hello-pangea/dnd";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { KbItemMenu } from "@/src/components/kb/KbItemMenu";
import PageIcon from "@/src/components/kb/PageIcon";
import { useKbContext, type KbNode } from "@/src/context/KbContext";
import { fromDroppableId, toDroppableId } from "@/src/lib/kb-tree-dnd";
import { useKbActions } from "@/src/hooks/useKbActions";
import { useToast } from "@/src/context/ToastContext";
import { rowClass } from "@/src/components/sidebar-parts";

const ICON_SIZE = 16;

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
  const kb = useKbContext();
  const rowRef = useRef<HTMLDivElement>(null);
  const isActive = pathname === `/kb/${page.id}`;
  const expanded = kb.isExpanded(page.id);
  const children = kb.getChildren(page.id);
  const loaded = children !== null;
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

  // Sangría estilo Craft: la flecha va al borde y cada nivel entra 16 px.
  const rowPad = 6 + depth * 16;

  return (
    <>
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
              {hasChildren ? (
                <button
                  type="button"
                  onClick={handleToggle}
                  aria-label={`${expanded ? "Contraer" : "Expandir"} ${page.title || "Sin título"}`}
                  aria-expanded={expanded}
                  className="-ml-1.5 flex h-11 w-8 min-h-0! min-w-0! shrink-0 items-center justify-center rounded-[6px] text-text-secondary outline-none transition-colors hover:text-text-primary focus-visible:ring-2 focus-visible:ring-focus lg:ml-0 lg:size-5"
                >
                  <HugeiconsIcon icon={expanded ? ArrowDown01Icon : ArrowRight01Icon} size={13} aria-hidden="true" />
                </button>
              ) : (
                <span aria-hidden="true" className="size-5 shrink-0" />
              )}

              <Link href={`/kb/${page.id}`} onClick={onNavigate} aria-current={isActive ? "page" : undefined} title={page.title || "Sin título"} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 outline-none lg:min-h-0">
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

              {/* Con ratón aparece al pasar o al enfocar; en táctil siempre está a la vista. */}
              <div className="shrink-0 transition-opacity lg:absolute lg:right-0.5 lg:top-1/2 lg:-translate-y-1/2 lg:rounded-control lg:bg-surface-sidebar lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100 lg:has-[[aria-expanded=true]]:opacity-100">
                <KbItemMenu withCreate onNavigate={onNavigate} page={{ id: page.id, title: page.title, parentId, isFolder: page.isFolder, childCount: page._count.children }} />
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

export default function KbSidebarTree({ onNavigate }: { onNavigate?: () => void }) {
  const kb = useKbContext();
  const { create, allowExposure } = useKbActions({ onNavigate });
  const { addToast } = useToast();
  const [draggingId, setDraggingId] = useState<string | null>(null);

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
          const params = {
            id: draggableId,
            fromParentId: fromDroppableId(source.droppableId),
            toParentId: fromDroppableId(destination.droppableId),
            fromIndex: source.index,
            toIndex: destination.index,
          };
          const attempt = async () => {
            if (params.fromParentId !== params.toParentId) {
              const allowed = await allowExposure(params.id, params.toParentId);
              if (allowed === "failed") addToast("No se movió: no se pudo comprobar quién la verá", "error", { label: "Reintentar", onClick: () => void attempt() });
              if (allowed !== "yes") return;
            }
            if (!(await kb.movePage(params))) addToast("No se movió. Todo sigue donde estaba", "error", { label: "Reintentar", onClick: () => void attempt() });
          };
          void attempt();
        });
      });
    },
    [kb, addToast, allowExposure]
  );

  return (
    <div data-kb className="flex flex-col">
      {/* Sin alto propio: se desplaza con el resto de la barra lateral, no dentro de ella. */}
      <div className="py-1">
        {kb.rootLoading && kb.rootPages.length === 0 ? (
          <div className="flex flex-col gap-1 px-3 pt-1">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-9 rounded-control bg-nav-hover animate-pulse" />
            ))}
          </div>
        ) : kb.rootPages.length === 0 ? (
          <div className="px-3 py-3 text-sm text-text-secondary">
            {kb.rootError ? "No se pudo leer Docs." : "Aún no hay páginas."}
            <button
              type="button"
              onClick={() => (kb.rootError ? void kb.refreshRoot() : void create(false))}
              className="flex min-h-11 items-center font-medium text-text-primary underline underline-offset-2 outline-none focus-visible:ring-2 focus-visible:ring-focus lg:min-h-8"
            >
              {kb.rootError ? "Reintentar" : "Crear la primera"}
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
