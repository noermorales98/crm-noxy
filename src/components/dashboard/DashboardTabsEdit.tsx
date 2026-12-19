"use client";

import { useState } from "react";
import { DragDropContext, Droppable, Draggable, type DragStart, type DragUpdate, type DropResult, type ResponderProvided } from "@hello-pangea/dnd";
import { HugeiconsIcon } from "@hugeicons/react";
import { ArrowLeft01Icon, ArrowRight01Icon, Cancel01Icon, DragDropVerticalIcon } from "@hugeicons/core-free-icons";
import { iconButtonClass } from "@/src/components/ui";
import { TAB_MAP } from "@/src/lib/dashboardTabs";
import { moveId } from "@/src/lib/dashboard-layout";
import { TAB_DRAG_INSTRUCTIONS, endMessage, moveMessage, startMessage, updateMessage } from "@/src/lib/dashboard-drag-messages";

// Reordenar y quitar pestañas en modo «Personalizar». Vive aparte para que la librería de arrastre solo se descargue al editar.
interface DashboardTabsEditProps {
  tabIds: string[];
  onReorder: (nextIds: string[]) => void;
  onRemove: (id: string) => void;
}

export default function DashboardTabsEdit({ tabIds, onReorder, onRemove }: DashboardTabsEditProps) {
  const tabs = tabIds.map((id) => TAB_MAP[id]).filter(Boolean);
  const labelAt = (index: number) => tabs[index]?.label ?? "Pestaña";
  // Anuncio para lector de pantalla tras mover con los botones: al cambiar de sitio no hay otro aviso.
  const [announcement, setAnnouncement] = useState("");

  function handleDragStart(start: DragStart, provided: ResponderProvided) {
    provided.announce(startMessage(labelAt(start.source.index), start.source.index, tabs.length));
  }

  function handleDragUpdate(update: DragUpdate, provided: ResponderProvided) {
    provided.announce(updateMessage(labelAt(update.source.index), update.destination?.index ?? null, tabs.length));
  }

  function handleDragEnd(result: DropResult, provided: ResponderProvided) {
    const { source, destination } = result;
    const to = destination ? destination.index : null;
    provided.announce(endMessage({ label: labelAt(source.index), from: source.index, to, total: tabs.length, reason: result.reason }));
    if (to === null || to === source.index) return;
    const next = Array.from(tabIds);
    const [moved] = next.splice(source.index, 1);
    next.splice(to, 0, moved);
    onReorder(next);
  }

  function move(index: number, delta: -1 | 1) {
    const to = index + delta;
    if (to < 0 || to >= tabs.length) return; // en los extremos no hay nada que mover ni que guardar
    onReorder(moveId(tabIds, index, delta));
    setAnnouncement(moveMessage(labelAt(index), to, tabs.length));
  }

  return (
    <DragDropContext
      dragHandleUsageInstructions={TAB_DRAG_INSTRUCTIONS}
      onDragStart={handleDragStart}
      onDragUpdate={handleDragUpdate}
      onDragEnd={handleDragEnd}
    >
      <p role="status" aria-live="polite" className="sr-only">
        {announcement}
      </p>
      <Droppable droppableId="dashboard-tabs" direction="horizontal">
        {(provided) => (
          <div ref={provided.innerRef} {...provided.droppableProps} className="flex items-center">
            {tabs.map((tab, index) => (
              <Draggable key={tab.id} draggableId={tab.id} index={index}>
                {(dragProvided) => (
                  <div
                    ref={dragProvided.innerRef}
                    {...dragProvided.draggableProps}
                    className="flex items-center gap-1 whitespace-nowrap border-b-2 border-transparent px-2 py-2 text-sm font-medium text-text-secondary"
                  >
                    {/* El asa es solo el icono: los botones de al lado ya no quedan dentro de un control de arrastre. */}
                    <div
                      {...dragProvided.dragHandleProps}
                      aria-label={`Arrastrar pestaña ${tab.label}`}
                      className={iconButtonClass({ variant: "plain", className: "cursor-grab active:cursor-grabbing max-sm:hidden" })}
                    >
                      <HugeiconsIcon icon={DragDropVerticalIcon} size={14} />
                    </div>
                    <HugeiconsIcon icon={tab.icon} size={14} />
                    {tab.label}
                    <button
                      type="button"
                      onClick={() => move(index, -1)}
                      aria-disabled={index === 0}
                      className={iconButtonClass({ variant: "ghost" })}
                      aria-label={`Mover pestaña ${tab.label} a la izquierda`}
                    >
                      <HugeiconsIcon icon={ArrowLeft01Icon} size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => move(index, 1)}
                      aria-disabled={index === tabs.length - 1}
                      className={iconButtonClass({ variant: "ghost" })}
                      aria-label={`Mover pestaña ${tab.label} a la derecha`}
                    >
                      <HugeiconsIcon icon={ArrowRight01Icon} size={12} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(tab.id)}
                      className={iconButtonClass({ variant: "ghost", tone: "danger" })}
                      aria-label={`Quitar pestaña ${tab.label}`}
                    >
                      <HugeiconsIcon icon={Cancel01Icon} size={12} />
                    </button>
                  </div>
                )}
              </Draggable>
            ))}
            {provided.placeholder}
          </div>
        )}
      </Droppable>
    </DragDropContext>
  );
}
