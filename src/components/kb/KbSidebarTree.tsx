"use client";

import { useState, useEffect, useMemo, useRef } from "react";
import { flushSync } from "react-dom";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DragDropContext, Droppable, Draggable, type DragUpdate, type DropResult, type ResponderProvided } from "@hello-pangea/dnd";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowDown01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { KbItemMenu } from "@/src/components/kb/KbItemMenu";
import PageIcon from "@/src/components/kb/PageIcon";
import { useKbContext } from "@/src/context/KbContext";
import { kbTreeDrop, kbTreeRows, type KbTreeRow } from "@/src/lib/kb-tree-dnd";
import { useKbActions } from "@/src/hooks/useKbActions";
import { useToast } from "@/src/context/ToastContext";
import { rowClass } from "@/src/components/sidebar-parts";

const ICON_SIZE = 16;

const DRAG_INSTRUCTIONS =
  "Pulsa espacio para coger la página. Con las flechas la mueves arriba o abajo; cuando se anuncie «dentro de» una carpeta, espacio la suelta en ella. Escape cancela.";

const nameOf = (title: string) => `«${title || "Sin título"}»`;

function KbTreeRowItem({ row, position, movingTo, onNavigate }: {
  row: KbTreeRow;
  position: number;
  /** Solo en la fila que se arrastra, si va a cambiar de carpeta: tapa la de debajo, así que lo dice ella. */
  movingTo: string | null;
  onNavigate?: () => void;
}) {
  const { page, depth, parentId } = row;
  const pathname = usePathname();
  const kb = useKbContext();
  const rowRef = useRef<HTMLDivElement>(null);
  const isActive = pathname === `/kb/${page.id}`;
  const expanded = kb.isExpanded(page.id);
  const children = kb.getChildren(page.id);
  const loaded = children !== null;
  const hasChildren = page._count.children > 0 || (loaded && (children?.length ?? 0) > 0);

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
    <Draggable draggableId={page.id} index={position}>
      {(provided, snapshot) => {
        const under = Boolean(snapshot.combineTargetFor);
        return (
          <div
            ref={provided.innerRef}
            {...provided.draggableProps}
            // Sobre otra fila la librería la vuelve translúcida y los dos nombres se mezclan.
            style={snapshot.isDragging ? { ...provided.draggableProps.style, opacity: 1 } : provided.draggableProps.style}
            className={snapshot.isDragging ? "relative z-50" : undefined}
          >
            <div
              ref={rowRef}
              {...provided.dragHandleProps}
              // Misma fila que el resto de la barra (caja de 44 px, pastilla de 36 px, texto y activo iguales); solo cambia la sangría por nivel.
              // Soltar aquí: sobre una carpeta se ilumina entera (entra); sobre una página, una línea debajo (queda a su lado).
              className={`${rowClass(isActive)} group cursor-pointer ${snapshot.isDragging ? "rounded-control bg-surface-elevated shadow-md ring-1 ring-border-subtle" : ""} ${under ? (page.isFolder ? "bg-nav-active! ring-2 ring-inset ring-focus" : "shadow-[inset_0_-2px_0_var(--color-focus)]") : ""}`}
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
                <span className="truncate">{movingTo ? `A ${movingTo}` : page.title || "Sin título"}</span>
              </Link>

              {/* Con ratón aparece al pasar o al enfocar; en táctil siempre está a la vista. */}
              <div className="shrink-0 transition-opacity lg:absolute lg:right-0.5 lg:top-1/2 lg:-translate-y-1/2 lg:rounded-control lg:bg-surface-sidebar lg:opacity-0 lg:focus-within:opacity-100 lg:group-hover:opacity-100 lg:has-[[aria-expanded=true]]:opacity-100">
                <KbItemMenu withCreate onNavigate={onNavigate} page={{ id: page.id, title: page.title, parentId, isFolder: page.isFolder, childCount: page._count.children }} />
              </div>
            </div>
            {expanded && !snapshot.isDragging && !(loaded && children.length > 0) && (
              loaded ? (
                <p className="py-2 text-xs italic text-text-secondary" style={{ paddingLeft: `${50 + depth * 16}px` }}>Vacío</p>
              ) : (
                <div className="mx-3 h-9 animate-pulse rounded-control bg-nav-hover" style={{ marginLeft: `${22 + depth * 16}px` }} />
              )
            )}
          </div>
        );
      }}
    </Draggable>
  );
}

export default function KbSidebarTree({ onNavigate }: { onNavigate?: () => void }) {
  const kb = useKbContext();
  const { create, allowExposure } = useKbActions({ onNavigate });
  const { addToast } = useToast();
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [movingTo, setMovingTo] = useState<string | null>(null);

  const { rootPages, getChildren, isExpanded } = kb;
  const rows = useMemo(() => kbTreeRows(rootPages, getChildren, isExpanded, draggingId), [rootPages, getChildren, isExpanded, draggingId]);

  const dropOf = ({ draggableId, destination, combine }: Pick<DragUpdate, "draggableId" | "destination" | "combine">) =>
    combine ? kbTreeDrop(rows, draggableId, { onto: combine.draggableId }, getChildren) : destination ? kbTreeDrop(rows, draggableId, { at: destination.index }, getChildren) : null;

  // Los anuncios de la librería vienen en inglés.
  const placeOf = (update: Pick<DragUpdate, "draggableId" | "destination" | "combine">) => {
    const drop = dropOf(update);
    if (!drop) return "Se queda donde está";
    const parent = rows.find((row) => row.page.id === drop.parentId);
    return `${parent ? `Dentro de ${nameOf(parent.page.title)}` : "En el inicio de Docs"}, posición ${drop.index + 1}`;
  };

  const onDragUpdate = (update: DragUpdate, provided: ResponderProvided) => {
    provided.announce(placeOf(update));
    const drop = dropOf(update);
    const from = rows.find((row) => row.page.id === update.draggableId)?.parentId;
    const parent = rows.find((row) => row.page.id === drop?.parentId);
    setMovingTo(!drop || drop.parentId === from ? null : parent ? nameOf(parent.page.title) : "Inicio de Docs");
  };

  const onDragEnd = (result: DropResult, provided: ResponderProvided) => {
    const source = rows.find((row) => row.page.id === result.draggableId);
    const drop = result.reason === "DROP" ? dropOf(result) : null;
    provided.announce(drop ? placeOf(result) : "Sin cambios");
    setDraggingId(null);
    setMovingTo(null);
    if (!source || !drop) return;
    const params = { id: result.draggableId, fromParentId: source.parentId, toParentId: drop.parentId, toIndex: drop.index };
    const attempt = async () => {
      if (params.fromParentId !== params.toParentId) {
        const allowed = await allowExposure(params.id, params.toParentId);
        if (allowed === "failed") addToast("No se movió: no se pudo comprobar quién la verá", "error", { label: "Reintentar", onClick: () => void attempt() });
        if (allowed !== "yes") return;
      }
      if (!(await kb.movePage(params))) addToast("No se movió. Todo sigue donde estaba", "error", { label: "Reintentar", onClick: () => void attempt() });
    };
    // La librería termina su arrastre antes de que cambie el árbol.
    requestAnimationFrame(() => requestAnimationFrame(() => void attempt()));
  };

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
            dragHandleUsageInstructions={DRAG_INSTRUCTIONS}
            // Lo de dentro de una carpeta se recoge antes de medir las filas: viaja con ella y no puede ser su destino.
            onBeforeCapture={(start) => flushSync(() => setDraggingId(start.draggableId))}
            onDragStart={(start, provided) => provided.announce(`Has cogido ${nameOf(rows.find((row) => row.page.id === start.draggableId)?.page.title ?? "")}`)}
            onDragUpdate={onDragUpdate}
            onDragEnd={onDragEnd}
          >
            <Droppable droppableId="kb-tree" isCombineEnabled>
              {(provided) => (
                <div ref={provided.innerRef} {...provided.droppableProps}>
                  {rows.map((row, position) => (
                    <KbTreeRowItem key={row.page.id} row={row} position={position} movingTo={row.page.id === draggingId ? movingTo : null} onNavigate={onNavigate} />
                  ))}
                  {provided.placeholder}
                </div>
              )}
            </Droppable>
          </DragDropContext>
        )}
      </div>
    </div>
  );
}
