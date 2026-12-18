"use client";

import { DragDropContext, Droppable, Draggable, type DragStart, type DragUpdate, type DropResult, type ResponderProvided } from "@hello-pangea/dnd";
import { HugeiconsIcon } from "@hugeicons/react";
import { Cancel01Icon, DragDropVerticalIcon } from "@hugeicons/core-free-icons";
import { EmptyState, StatStrip, type StatItem } from "@/src/components/ui";
import { WIDGET_MAP, widgetSizeClass } from "@/src/lib/dashboardWidgets";
import { reorderInGroup, splitWidgets, type WidgetGroup } from "@/src/lib/dashboard-layout";
import type { DashboardData } from "@/src/lib/dashboardData";
import { DRAG_INSTRUCTIONS, endMessage, startMessage, updateMessage } from "@/src/lib/dashboard-drag-messages";

interface DashboardGridProps {
  widgetIds: string[];
  data: DashboardData;
  editMode: boolean;
  onReorder: (nextIds: string[]) => void;
  onRemove: (id: string) => void;
}

export function DashboardGrid({ widgetIds, data, editMode, onReorder, onRemove }: DashboardGridProps) {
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

  if (!editMode) {
    if (stats.length === 0 && others.length === 0) {
      return (
        <div className="rounded-surface border border-line bg-surface-elevated">
          <EmptyState title="No hay widgets en tu dashboard" body="Pulsa «Personalizar» para agregar los que necesites." />
        </div>
      );
    }
    const statItems = stats.flatMap((id) => {
      const item = WIDGET_MAP[id].stat?.(data);
      return item ? [item satisfies StatItem] : [];
    });
    return (
      <div className="space-y-3 sm:space-y-4">
        {statItems.length > 0 && <StatStrip items={statItems} />}
        {others.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {others.map((id) => {
              const w = WIDGET_MAP[id];
              return (
                <div key={w.id} className={widgetSizeClass(w.size)}>
                  {w.render(data)}
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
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
          empty="Aún no tienes cifras: añádelas desde el panel"
        />
        <EditGroup
          group="others"
          title="Widgets"
          ids={others}
          data={data}
          onRemove={onRemove}
          empty="Aún no tienes widgets: añádelos desde el panel"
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
  empty,
}: {
  group: WidgetGroup;
  title: string;
  ids: string[];
  data: DashboardData;
  onRemove: (id: string) => void;
  empty: string;
}) {
  const headingId = `dashboard-edit-${group}`;
  return (
    <section aria-labelledby={headingId} className="space-y-2">
      <h2 id={headingId} className="text-sm font-semibold text-text-primary">
        {title}
      </h2>
      {ids.length === 0 ? (
        <p className="rounded-surface border border-dashed border-line px-4 py-3 text-sm text-text-secondary">{empty}</p>
      ) : (
        <Droppable droppableId={group} direction="horizontal">
          {(provided) => (
            <div ref={provided.innerRef} {...provided.droppableProps} className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
              {ids.map((id, index) => {
                const w = WIDGET_MAP[id];
                return (
                  <Draggable key={w.id} draggableId={w.id} index={index}>
                    {(dragProvided, dragSnapshot) => (
                      <div
                        ref={dragProvided.innerRef}
                        {...dragProvided.draggableProps}
                        className={`${widgetSizeClass(w.size)} relative group ${dragSnapshot.isDragging ? "z-10" : ""}`}
                      >
                        <div className="absolute inset-0 rounded-surface ring-2 ring-action-ink/20 pointer-events-none" />
                        <div
                          {...dragProvided.dragHandleProps}
                          className="absolute left-2 top-2 z-20 flex size-8 cursor-grab items-center justify-center rounded-[8px] border border-line bg-surface-elevated text-text-secondary hover:text-text-primary active:cursor-grabbing"
                          aria-label={`Mover ${w.label}`}
                        >
                          <HugeiconsIcon icon={DragDropVerticalIcon} size={14} />
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemove(w.id)}
                          className="absolute right-2 top-2 z-20 flex size-8 items-center justify-center rounded-[8px] border border-line bg-surface-elevated text-text-secondary hover:border-danger/40 hover:text-danger"
                          aria-label={`Quitar ${w.label}`}
                        >
                          <HugeiconsIcon icon={Cancel01Icon} size={14} />
                        </button>
                        <div inert className="opacity-90 pointer-events-none h-full">{w.render(data)}</div>
                      </div>
                    )}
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
