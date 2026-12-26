"use client";

import { DragDropContext, Droppable, Draggable, type DraggableProvidedDragHandleProps, type DragStart, type DragUpdate, type DropResult, type ResponderProvided } from "@hello-pangea/dnd";
import { useState } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, DragDropVerticalIcon } from "@hugeicons/core-free-icons";
import { cn, iconButtonClass, StatCell, statGridClass, statSpanClass } from "@/src/components/ui";
import { statLayout } from "@/src/lib/stat-layout";
import { WIDGET_MAP, widgetSpanClass, WIDGET_GRID, type WidgetDefinition } from "@/src/lib/dashboardWidgets";
import { companionWidget, moveInGroup, reorderInGroup, splitWidgets, widgetSpans, type WidgetGroup } from "@/src/lib/dashboard-layout";
import type { DashboardData } from "@/src/lib/dashboardData";
import { DRAG_INSTRUCTIONS, endMessage, moveMessage, startMessage, updateMessage } from "@/src/lib/dashboard-drag-messages";

// Modo «Personalizar» de la cuadrícula. Vive aparte para que la librería de arrastre solo se descargue al editar.
interface DashboardGridEditProps {
  widgetIds: string[];
  data: DashboardData;
  onReorder: (nextIds: string[]) => void;
  onRemove: (id: string) => void;
}

export default function DashboardGridEdit({ widgetIds, data, onReorder, onRemove }: DashboardGridEditProps) {
  const { stats, others } = splitWidgets(widgetIds, WIDGET_MAP);

  // Cada grupo se reordena por separado: una cifra no puede acabar entre los widgets ni al revés.
  const listFor = (droppableId: string) => (droppableId === "stats" ? stats : others);
  const labelAt = (droppableId: string, index: number) => WIDGET_MAP[listFor(droppableId)[index]]?.label ?? "Widget";
  // Posición de destino dentro del mismo grupo; null si el widget está fuera de su grupo o sin destino.
  const sameGroupIndex = (source: DragStart["source"], destination: DragUpdate["destination"]) =>
    destination && destination.droppableId === source.droppableId ? destination.index : null;

  // Los anuncios de la librería vienen en inglés: `announce` los sustituye por los nuestros.
  function handleDragStart(start: DragStart, provided: ResponderProvided) {
    const { source } = start;
    provided.announce(startMessage(labelAt(source.droppableId, source.index), source.index, listFor(source.droppableId).length));
  }

  function handleDragUpdate(update: DragUpdate, provided: ResponderProvided) {
    const { source, destination } = update;
    provided.announce(updateMessage(labelAt(source.droppableId, source.index), sameGroupIndex(source, destination), listFor(source.droppableId).length));
  }

  function handleDragEnd(result: DropResult, provided: ResponderProvided) {
    const { source, destination } = result;
    const to = sameGroupIndex(source, destination);
    provided.announce(
      endMessage({
        label: labelAt(source.droppableId, source.index),
        from: source.index,
        to,
        total: listFor(source.droppableId).length,
        reason: result.reason,
      }),
    );
    if (to === null || to === source.index) return;
    onReorder(reorderInGroup(widgetIds, WIDGET_MAP, source.droppableId as WidgetGroup, source.index, to));
  }

  return (
    <DragDropContext
      dragHandleUsageInstructions={DRAG_INSTRUCTIONS}
      onDragStart={handleDragStart}
      onDragUpdate={handleDragUpdate}
      onDragEnd={handleDragEnd}
    >
      <div className="space-y-5">
        <EditGroup
          group="stats"
          title="Cifras"
          ids={stats}
          data={data}
          onRemove={onRemove}
          onMove={(index, delta) => onReorder(moveInGroup(widgetIds, WIDGET_MAP, "stats", index, delta))}
          empty="Aún no tienes cifras: añádelas desde el panel"
        />
        <EditGroup
          group="others"
          title="Widgets"
          ids={others}
          data={data}
          onRemove={onRemove}
          onMove={(index, delta) => onReorder(moveInGroup(widgetIds, WIDGET_MAP, "others", index, delta))}
          empty="Aún no tienes widgets: añádelos desde el panel"
          hint={companionWidget(widgetIds, WIDGET_MAP) ? "El primero se muestra junto a «Hoy»." : undefined}
        />
      </div>
    </DragDropContext>
  );
}

function EditGroup({
  group,
  title,
  ids,
  data,
  onRemove,
  onMove,
  empty,
  hint,
}: {
  group: WidgetGroup;
  title: string;
  ids: string[];
  data: DashboardData;
  onRemove: (id: string) => void;
  /** Alternativa a arrastrar (táctil, teclado): mueve un puesto antes o después dentro del grupo. */
  onMove: (index: number, delta: -1 | 1) => void;
  empty: string;
  hint?: string;
}) {
  const headingId = `dashboard-edit-${group}`;
  const statsLayout = statLayout(ids.length);
  const spans = widgetSpans(ids.map((id) => WIDGET_MAP[id].size));
  // Anuncio para lector de pantalla tras mover antes/después: al moverse la tarjeta, el botón cambia de sitio y no hay otro aviso.
  const [announcement, setAnnouncement] = useState("");
  function move(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= ids.length) return; // en los extremos no hay nada que mover ni que guardar
    onMove(index, delta);
    setAnnouncement(moveMessage(WIDGET_MAP[ids[index]]?.label ?? "Widget", to, ids.length));
  }
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-sm font-semibold text-text-primary">
        {title}
      </h2>
      {hint && <p className="text-xs text-text-secondary">{hint}</p>}
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      {ids.length === 0 ? (
        <p className="rounded-surface border border-dashed border-line px-4 py-3 text-sm text-text-secondary">{empty}</p>
      ) : (
        <Droppable droppableId={group} direction="horizontal">
          {(provided) => (
            <div
              ref={provided.innerRef}
              {...provided.droppableProps}
              className={group === "stats" ? statGridClass(statsLayout.lgCols) : WIDGET_GRID}
            >
              {ids.map((id, index) => {
                const w = WIDGET_MAP[id];
                return (
                  <Draggable key={w.id} draggableId={w.id} index={index}>
                    {(dragProvided, dragSnapshot) =>
                      group === "stats" ? (
                        // F13: las cifras se editan sobre la misma rejilla y la misma celda que se leen, con los controles dentro.
                        <div
                          ref={dragProvided.innerRef}
                          {...dragProvided.draggableProps}
                          className={cn("relative bg-surface-elevated", statSpanClass(statsLayout.baseSpans[index], statsLayout.lgSpans[index]), dragSnapshot.isDragging && "z-10")}
                        >
                          <div className="pointer-events-none absolute inset-0 ring-1 ring-inset ring-action-ink/30" />
                          <EditControls w={w} index={index} ids={ids} move={move} onRemove={onRemove} handleProps={dragProvided.dragHandleProps} className="relative z-20 px-2 pt-2" />
                          <div inert className="pointer-events-none opacity-90">
                            <dl>
                              <StatCell item={{ ...(w.stat?.(data) ?? { label: w.label, value: "—" }), icon: w.icon }} plain />
                            </dl>
                          </div>
                        </div>
                      ) : (
                        <div
                          ref={dragProvided.innerRef}
                          {...dragProvided.draggableProps}
                          className={`${widgetSpanClass(spans.base[index], spans.xl[index])} relative group ${dragSnapshot.isDragging ? "z-10" : ""}`}
                        >
                          <div className="absolute inset-0 rounded-surface ring-2 ring-action-ink/20 pointer-events-none" />
                          <EditControls w={w} index={index} ids={ids} move={move} onRemove={onRemove} handleProps={dragProvided.dragHandleProps} className="absolute inset-x-2 top-2 z-20" />
                          <div inert className="pointer-events-none h-full pt-12 opacity-90">{w.render(data)}</div>
                        </div>
                      )
                    }
                  </Draggable>
                );
              })}
              {provided.placeholder}
            </div>
          )}
        </Droppable>
      )}
    </section>
  );
}

/**
 * Una sola fila de controles por tarjeta o celda. En móvil el asa se oculta (los botones miden 44 px por la regla táctil global):
 * «antes» y «después» ya reordenan y, con ella, la fila no cabe en una tarjeta de ~160 px.
 */
function EditControls({
  w,
  index,
  ids,
  move,
  onRemove,
  handleProps,
  className,
}: {
  w: WidgetDefinition;
  index: number;
  ids: string[];
  move: (index: number, delta: -1 | 1) => void;
  onRemove: (id: string) => void;
  handleProps: DraggableProvidedDragHandleProps | null | undefined;
  className: string;
}) {
  return (
    <div className={cn("flex items-center justify-between gap-1", className)}>
      <div
        {...handleProps}
        className={iconButtonClass({ variant: "outlined", className: "cursor-grab active:cursor-grabbing max-sm:hidden" })}
        aria-label={`Mover ${w.label}`}
      >
        <HugeiconsIcon icon={DragDropVerticalIcon} size={14} />
      </div>
      <div className="flex gap-1">
        <button
          type="button"
          onClick={() => move(index, -1)}
          aria-disabled={index === 0}
          className={iconButtonClass({ variant: "outlined" })}
          aria-label={`Mover ${w.label} antes`}
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} size={14} />
        </button>
        <button
          type="button"
          onClick={() => move(index, 1)}
          aria-disabled={index === ids.length - 1}
          className={iconButtonClass({ variant: "outlined" })}
          aria-label={`Mover ${w.label} después`}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} size={14} />
        </button>
      </div>
      <button
        type="button"
        onClick={() => onRemove(w.id)}
        className={iconButtonClass({ variant: "outlined", tone: "danger" })}
        aria-label={`Quitar ${w.label}`}
      >
        <HugeiconsIcon icon={Cancel01Icon} size={14} />
      </button>
    </div>
  );
}
